// Card Night rules: Crazy Eights, Go Fish, Hearts. Pure functions, no DOM, so they run on the host
// browser and in Node simulations alike. Cards are ints 0..51: suit = c/13|0 (0♣ 1♦ 2♠ 3♥), rank = c%13 (0='2' … 12='A').
// Every game exposes: title, min, max, rules (text), init(names, rnd, prev), actors(st), legal(st, seat), apply(st, seat, move),
// view(st, seat), bot(st, seat, rnd), over(st).
export const SUITS = ['♣', '♦', '♠', '♥'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const suit = (c) => (c / 13) | 0, rank = (c) => c % 13, label = (c) => RANKS[rank(c)] + SUITS[suit(c)];
export const RANK_NAMES = ['2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'Jacks', 'Queens', 'Kings', 'Aces'];
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const deck = (r) => shuffle([...Array(52).keys()], r);
const sortHand = (h) => h.sort((a, b) => suit(a) - suit(b) || rank(a) - rank(b));
const log = (st, text) => { st.log.push(text); if (st.log.length > 30) st.log.shift(); };
const pick = (a, r) => a[(r() * a.length) | 0];

// ============================================================ CRAZY EIGHTS
// Match the top card's suit or rank. 8s are wild: play one any time and pick the next suit.
// Can't play? Draw one card. If it fits you may play it, otherwise your turn passes.
// First to empty their hand wins the round and scores the cards left in everyone else's hand
// (8 = 50, J/Q/K = 10, A = 1, others face value). First to 100 wins the game.
const c8pts = (c) => (rank(c) === 6 ? 50 : rank(c) >= 9 && rank(c) <= 11 ? 10 : rank(c) === 12 ? 1 : rank(c) + 2);
export const crazy8 = {
  id: 'crazy8', title: 'Crazy Eights', min: 2, max: 6,
  rules: ['Match the top card by suit or by number.', '8s are wild: play one any time and choose the next suit.', "Can't go? Draw one. If it fits you can play it, or pass.", 'Empty your hand first to win the round. You score the cards left in everyone else\'s hand (8 = 50, J Q K = 10, A = 1). First to 100 wins.'],
  init(names, r, prev) {
    const d = deck(r), n = names.length, per = n === 2 ? 7 : 5;
    const hands = names.map(() => sortHand(d.splice(0, per)));
    let top = d.findIndex((c) => rank(c) !== 6); const first = d.splice(top, 1)[0];
    const dealer = prev ? (prev.dealer + 1) % n : 0;
    return { game: 'crazy8', names, hands, stock: d, pile: [first], suit: suit(first), turn: (dealer + 1) % n, dealer, drew: false, winner: null, scores: prev ? prev.scores.slice() : names.map(() => 0), round: prev ? prev.round + 1 : 1, gameOver: false, log: [`Round ${prev ? prev.round + 1 : 1}. ${names[(dealer + 1) % n]} goes first.`] };
  },
  actors: (st) => (st.winner === null ? [st.turn] : []),
  fits: (st, c) => rank(c) === 6 || suit(c) === st.suit || rank(c) === rank(st.pile[st.pile.length - 1]),
  legal(st, seat) {
    if (st.winner !== null || seat !== st.turn) return [];
    const h = st.hands[seat]; const cands = st.drew ? [h[h.length - 1]] : h; const out = [];
    for (const c of new Set(cands)) if (crazy8.fits(st, c)) { if (rank(c) === 6) for (let s = 0; s < 4; s++) out.push({ t: 'play', c, s }); else out.push({ t: 'play', c }); }
    if (!st.drew) out.push({ t: 'draw' }); else out.push({ t: 'pass' });
    return out;
  },
  apply(st, seat, m) {
    if (!crazy8.legal(st, seat).some((x) => x.t === m.t && x.c === m.c && (x.s === undefined || x.s === m.s))) return false;
    const n = st.names.length, me = st.names[seat];
    if (m.t === 'draw') {
      if (!st.stock.length && st.pile.length > 1) { const top = st.pile.pop(); st.stock = shuffle(st.pile, Math.random); st.pile = [top]; log(st, 'Shuffled the pile into a new deck.'); }
      if (st.stock.length) { st.hands[seat].push(st.stock.pop()); st.drew = true; log(st, `${me} drew a card.`); }
      else { st.turn = (seat + 1) % n; log(st, `${me} couldn't draw and passed.`); }
      return true;
    }
    if (m.t === 'pass') { st.drew = false; st.turn = (seat + 1) % n; log(st, `${me} passed.`); return true; }
    const h = st.hands[seat]; h.splice(h.indexOf(m.c), 1); st.pile.push(m.c); st.drew = false;
    st.suit = rank(m.c) === 6 ? m.s : suit(m.c);
    log(st, rank(m.c) === 6 ? `${me} played ${label(m.c)} and picked ${SUITS[m.s]}.` : `${me} played ${label(m.c)}.`);
    if (!h.length) { st.winner = seat; const pts = st.hands.reduce((a, hh) => a + hh.reduce((b, c) => b + c8pts(c), 0), 0); st.scores[seat] += pts; st.roundPts = pts;
      st.gameOver = st.scores[seat] >= 100; log(st, `${me} went out and scored ${pts}!`); return true; }
    st.turn = (seat + 1) % n; return true;
  },
  view(st, seat) { return { ...st, hands: st.hands.map((h, i) => (i === seat || st.winner !== null ? h : h.length)), stock: st.stock.length, pile: st.pile.slice(-4) }; },
  bot(st, seat, r) {
    const L = crazy8.legal(st, seat); const plays = L.filter((m) => m.t === 'play');
    if (!plays.length) return L[0];
    const h = st.hands[seat]; const bySuit = [0, 0, 0, 0]; h.forEach((c) => rank(c) !== 6 && bySuit[suit(c)]++);
    const normal = plays.filter((m) => rank(m.c) !== 6); if (normal.length) return normal.sort((a, b) => c8pts(b.c) - c8pts(a.c) + (bySuit[suit(b.c)] - bySuit[suit(a.c)]) * 0.1)[0];
    const best = bySuit.indexOf(Math.max(...bySuit)); return plays.find((m) => m.s === best) || plays[0];
  },
  over: (st) => st.winner !== null,
};

// ============================================================ GO FISH
// Ask any player for a rank you already hold. If they have any, they hand them all over and you go again.
// If not: "Go fish!" Draw one. If it's the rank you asked for, show it and go again; otherwise your turn ends.
// Four of a kind makes a book. Run out of cards? Draw one. Most books when all 13 are made wins.
export const gofish = {
  id: 'gofish', title: 'Go Fish', min: 2, max: 6,
  rules: ['On your turn, ask any player for a number you already have.', 'If they have it, they hand over every card of that number and you go again.', 'If not: Go fish! Draw a card. Drew what you asked for? Go again.', 'Collect all four of a number to make a book. Most books wins.'],
  init(names, r, prev) {
    const d = deck(r), n = names.length, per = n <= 3 ? 7 : 5;
    const st = { game: 'gofish', names, hands: names.map(() => sortHand(d.splice(0, per))), stock: d, books: names.map(() => []), turn: prev ? (prev.first + 1) % n : 0, first: prev ? (prev.first + 1) % n : 0, winner: null, last: null, round: prev ? prev.round + 1 : 1,
      scores: prev ? prev.scores.slice() : names.map(() => 0), gameOver: false, log: [] };
    names.forEach((_, i) => gofish.books_(st, i)); log(st, `${names[st.turn]} goes first.`); gofish.refill(st); return st;
  },
  books_(st, i) { const h = st.hands[i]; for (let k = 0; k < 13; k++) if (h.filter((c) => rank(c) === k).length === 4) { st.hands[i] = h.filter((c) => rank(c) !== k); st.books[i].push(k); log(st, `${st.names[i]} made a book of ${RANK_NAMES[k]}!`); return gofish.books_(st, i); } },
  refill(st) { // players with empty hands draw one; skip players who can't play; detect the end
    const n = st.names.length;
    st.hands.forEach((h, i) => { if (!h.length && st.stock.length) { h.push(st.stock.pop()); gofish.books_(st, i); } });
    const made = st.books.reduce((a, b) => a + b.length, 0);
    if (made === 13) { const best = Math.max(...st.books.map((b) => b.length)); st.winner = st.books.map((b, i) => (b.length === best ? i : -1)).filter((i) => i >= 0);
      st.winner.forEach((i) => st.scores[i]++); st.gameOver = true; log(st, `${st.winner.map((i) => st.names[i]).join(' & ')} won with ${best} books!`); return; }
    for (let k = 0; k < n && !st.hands[st.turn].length; k++) st.turn = (st.turn + 1) % n;
  },
  actors: (st) => (st.winner === null ? [st.turn] : []),
  legal(st, seat) {
    if (st.winner !== null || seat !== st.turn) return [];
    const ranks = [...new Set(st.hands[seat].map(rank))]; const out = [];
    st.names.forEach((_, j) => { if (j !== seat && st.hands[j].length) ranks.forEach((k) => out.push({ t: 'ask', to: j, k })); });
    if (!out.length) out.push({ t: 'fish' });
    return out;
  },
  apply(st, seat, m) {
    if (!gofish.legal(st, seat).some((x) => x.t === m.t && x.to === m.to && x.k === m.k)) return false;
    const me = st.names[seat];
    if (m.t === 'fish') { if (st.stock.length) st.hands[seat].push(st.stock.pop()); sortHand(st.hands[seat]); gofish.books_(st, seat); st.turn = (seat + 1) % st.names.length; gofish.refill(st); return true; }
    const got = st.hands[m.to].filter((c) => rank(c) === m.k);
    st.last = { from: seat, to: m.to, k: m.k, got: got.length };
    if (got.length) { st.hands[m.to] = st.hands[m.to].filter((c) => rank(c) !== m.k); st.hands[seat].push(...got); sortHand(st.hands[seat]);
      log(st, `${me} asked ${st.names[m.to]} for ${RANK_NAMES[m.k]} and got ${got.length}!`); gofish.books_(st, seat); gofish.refill(st); return true; }
    log(st, `${me} asked ${st.names[m.to]} for ${RANK_NAMES[m.k]}. Go fish!`);
    if (st.stock.length) { const c = st.stock.pop(); st.hands[seat].push(c); sortHand(st.hands[seat]); st.last.fished = rank(c) === m.k ? c : -1;
      if (rank(c) === m.k) { log(st, `${me} fished a ${RANKS[m.k]} and goes again!`); gofish.books_(st, seat); gofish.refill(st); return true; } gofish.books_(st, seat); }
    st.turn = (seat + 1) % st.names.length; gofish.refill(st); return true;
  },
  view(st, seat) { return { ...st, hands: st.hands.map((h, i) => (i === seat || st.winner !== null ? h : h.length)), stock: st.stock.length }; },
  bot(st, seat, r) {
    const L = gofish.legal(st, seat); if (L[0].t === 'fish') return L[0];
    const h = st.hands[seat]; const cnt = {}; h.forEach((c) => (cnt[rank(c)] = (cnt[rank(c)] || 0) + 1));
    // remember who just asked for what: they must hold that rank
    if (st.last && st.last.from !== seat && cnt[st.last.k] && st.hands[st.last.from].length) { const m = L.find((x) => x.to === st.last.from && x.k === st.last.k); if (m) return m; }
    const k = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || r() - 0.5)[0]; return pick(L.filter((x) => x.k === k), r);
  },
  over: (st) => st.winner !== null,
};

// ============================================================ HEARTS (4 players; bots fill empty seats)
// Pass 3 cards (left, right, across, then no pass). Whoever has 2♣ leads it. Follow suit if you can.
// Each heart = 1 point, Q♠ = 13. No points on the first trick. Hearts can't be led until one has been played.
// Take all 26 points ("shoot the moon") and everyone else gets 26 instead. At 100, lowest score wins.
const hpts = (c) => (suit(c) === 3 ? 1 : c === 2 * 13 + 10 ? 13 : 0); const QS = 2 * 13 + 10, C2 = 0;
export const hearts = {
  id: 'hearts', title: 'Hearts', min: 4, max: 4,
  rules: ['Pass 3 cards (left, right, across, then no pass).', 'Whoever has the 2♣ leads it. Follow suit if you can, and the highest card of the led suit takes the trick.', 'Avoid points: each ♥ is 1 point and the Q♠ is 13. Hearts can\'t be led until one has been played.', 'Take every point ("shoot the moon") and everyone else gets 26. When someone hits 100, the lowest score wins.'],
  init(names, r, prev) {
    const d = deck(r); const round = prev ? prev.round + 1 : 1; const passDir = [1, 3, 2, 0][(round - 1) % 4];
    const st = { game: 'hearts', names, hands: names.map((_, i) => sortHand(d.slice(i * 13, i * 13 + 13))), round, passDir, passing: passDir ? names.map(() => null) : null,
      trick: [], leader: 0, turn: 0, taken: names.map(() => []), broken: false, first: true, scores: prev ? prev.scores.slice() : names.map(() => 0), roundPts: null, winner: null, gameOver: false, log: [], lastTrick: null };
    if (!passDir) hearts.startPlay(st); else log(st, `Round ${round}: pass 3 cards ${['', 'left', 'across', 'right'][passDir]}.`);
    return st;
  },
  startPlay(st) { st.passing = null; st.leader = st.turn = st.hands.findIndex((h) => h.includes(C2)); log(st, `${st.names[st.turn]} has the 2♣ and leads.`); },
  actors: (st) => (st.winner !== null ? [] : st.passing ? st.passing.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0) : [st.turn]),
  legal(st, seat) {
    if (st.winner !== null) return [];
    if (st.passing) return st.passing[seat] ? [] : [{ t: 'pass3' }];
    if (seat !== st.turn) return [];
    const h = st.hands[seat]; let ok;
    if (!st.trick.length) {
      if (st.first) ok = [C2];
      else { ok = st.broken ? h : h.filter((c) => suit(c) !== 3); if (!ok.length) ok = h; }
    } else {
      const led = suit(st.trick[0].c); ok = h.filter((c) => suit(c) === led);
      if (!ok.length) { ok = h; if (st.first) { const safe = h.filter((c) => !hpts(c)); if (safe.length) ok = safe; } }
    }
    return ok.map((c) => ({ t: 'play', c }));
  },
  apply(st, seat, m) {
    if (m.t === 'pass3') {
      if (!st.passing || st.passing[seat] || !Array.isArray(m.cs) || m.cs.length !== 3 || new Set(m.cs).size !== 3 || !m.cs.every((c) => st.hands[seat].includes(c))) return false;
      st.passing[seat] = m.cs.slice(); log(st, `${st.names[seat]} picked 3 cards to pass.`);
      if (st.passing.every(Boolean)) { const n = 4; st.passing.forEach((cs, i) => { st.hands[i] = st.hands[i].filter((c) => !cs.includes(c)); });
        st.passing.forEach((cs, i) => { const to = (i + st.passDir) % n; st.hands[to].push(...cs); }); st.received = st.passing.map((_, i) => st.passing[(i - st.passDir + 4) % 4]); st.hands.forEach(sortHand); hearts.startPlay(st); }
      return true;
    }
    if (!hearts.legal(st, seat).some((x) => x.c === m.c)) return false;
    const h = st.hands[seat]; h.splice(h.indexOf(m.c), 1); st.trick.push({ s: seat, c: m.c }); if (suit(m.c) === 3) st.broken = true;
    if (st.trick.length < 4) { st.turn = (seat + 1) % 4; return true; }
    const led = suit(st.trick[0].c); const win = st.trick.filter((p) => suit(p.c) === led).sort((a, b) => rank(b.c) - rank(a.c))[0].s;
    st.taken[win].push(...st.trick.map((p) => p.c)); const p = st.trick.reduce((a, x) => a + hpts(x.c), 0);
    st.lastTrick = { cards: st.trick, winner: win }; log(st, `${st.names[win]} took the trick${p ? ` (+${p})` : ''}.`);
    st.trick = []; st.first = false; st.leader = st.turn = win;
    if (st.hands.every((hh) => !hh.length)) {
      let pts = st.taken.map((t) => t.reduce((a, c) => a + hpts(c), 0)); const moon = pts.indexOf(26);
      if (moon >= 0) { pts = pts.map((_, i) => (i === moon ? 0 : 26)); log(st, `${st.names[moon]} shot the moon! 🌙`); }
      st.roundPts = pts; st.scores = st.scores.map((s, i) => s + pts[i]);
      if (Math.max(...st.scores) >= 100) { const lo = Math.min(...st.scores); st.gameOver = true; st.winner = st.scores.map((s, i) => (s === lo ? i : -1)).filter((i) => i >= 0); log(st, `Game over! ${st.winner.map((i) => st.names[i]).join(' & ')} wins.`); }
      else st.winner = 'round';
    }
    return true;
  },
  view(st, seat) { return { ...st, hands: st.hands.map((h, i) => (i === seat ? h : h.length)), passing: st.passing ? st.passing.map((p, i) => (i === seat ? p : !!p)) : null, received: st.received ? st.received[seat] : null }; },
  bot(st, seat, r) {
    if (st.passing) { const h = st.hands[seat].slice(); const danger = (c) => (c === QS ? 100 : c === 2 * 13 + 12 || c === 2 * 13 + 11 ? 60 : suit(c) === 3 ? 20 + rank(c) : rank(c));
      return { t: 'pass3', cs: h.sort((a, b) => danger(b) - danger(a)).slice(0, 3) }; }
    const L = hearts.legal(st, seat).map((m) => m.c); const by = (f) => L.slice().sort(f);
    if (!st.trick.length) { const nonH = L.filter((c) => suit(c) !== 3 && c !== QS); return { t: 'play', c: (nonH.length ? nonH : L).sort((a, b) => rank(a) - rank(b))[0] }; }
    const led = suit(st.trick[0].c); const hi = Math.max(...st.trick.filter((p) => suit(p.c) === led).map((p) => rank(p.c)));
    if (suit(L[0]) === led) { const under = L.filter((c) => rank(c) < hi && suit(c) === led);
      if (under.length) return { t: 'play', c: under.sort((a, b) => rank(b) - rank(a))[0] };
      const last = st.trick.length === 3 && !st.trick.some((p) => hpts(p.c)); return { t: 'play', c: by((a, b) => (last ? rank(b) - rank(a) : rank(a) - rank(b))).find((c) => c !== QS) ?? L[0] }; }
    if (L.includes(QS)) return { t: 'play', c: QS };
    return { t: 'play', c: by((a, b) => hpts(b) - hpts(a) || rank(b) - rank(a))[0] };
  },
  over: (st) => st.winner !== null,
};

export const GAMES = { crazy8, gofish, hearts };
