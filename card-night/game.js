// Card Night: Crazy Eights, Go Fish and Hearts for family nights. Join by code/link; bots fill empty seats.
// The host's browser runs the rules (rules.js) and sends each player only their own view of the table.
import { GAMES, rng, suit, rank, SUITS, RANKS, RANK_NAMES, label } from './rules.js';
import { lobby } from '/lootrush-lobby.js';
import { playerId, playerName } from '/lootrush-room.js';

const $ = (s) => document.getElementById(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };
const BOT_NAMES = ['Robo Rita', 'Chip', 'Professor Bot', 'Beep', 'Sir Shuffle'];
const BOT_COLOR = '#8a9a94';

// ------------------------------------------------------------------ host engine (also used for solo play)
let T = null;          // host only: { gameId, seats:[{pid,name,bot}], st, seed, phase }
let V = null;          // what this device shows: { gameId, seats, seat, v, legal, actors, phase }
let L = null;          // lobby/room, null when playing solo with bots
let opts = store.get('cn_opts', { game: 'crazy8', bots: 1 });
const offlineSince = {}; let botTimer = 0;
const isHost = () => !L || L.isHost;
const G = () => GAMES[T ? T.gameId : V.gameId];

function hostNewTable(gameId, humans, botsWanted) {
  const g = GAMES[gameId]; let seats = humans.slice(0, g.max).map((p) => ({ pid: p.pid, name: p.name, bot: false }));
  let want = g.min === g.max ? g.max : Math.min(g.max, Math.max(g.min, seats.length + botsWanted));
  let k = 0; while (seats.length < want) seats.push({ pid: null, name: BOT_NAMES[k++ % BOT_NAMES.length], bot: true });
  const seed = (Math.random() * 2 ** 31) | 0;
  T = { gameId, seats, seed, phase: 'play', st: g.init(seats.map((s) => s.name), rng(seed)) };
  hostChanged();
}
function hostNextRound() { const g = GAMES[T.gameId]; T.seed++; T.st = g.init(T.seats.map((s) => s.name), rng(T.seed), T.st.gameOver ? null : T.st); hostChanged(); }
function pack(seat) { const g = GAMES[T.gameId];
  return { gameId: T.gameId, phase: T.phase, seats: T.seats.map((s) => ({ name: s.name, bot: s.bot, pid: s.pid })), seat, v: g.view(T.st, seat), legal: seat >= 0 ? g.legal(T.st, seat) : [], actors: g.actors(T.st), opts }; }
function hostChanged() {
  if (L) { saveHost(); const seated = new Set();
    T.seats.forEach((s, i) => { if (s.pid && s.pid !== playerId) { L.room.send('view', pack(i), s.pid); seated.add(s.pid); } });
    L.players().forEach((p) => { if (p.pid !== playerId && !seated.has(p.pid)) L.room.send('view', pack(-1), p.pid); }); }
  V = pack(T.seats.findIndex((s) => s.pid === playerId || (!L && !s.bot))); render(); scheduleBots();
}
function hostMove(seat, m) { if (!T || T.phase !== 'play') return false; const ok = GAMES[T.gameId].apply(T.st, seat, m); if (ok) hostChanged(); return ok; }
function scheduleBots() {
  clearTimeout(botTimer); if (!T || T.phase !== 'play') return; const g = GAMES[T.gameId]; if (g.over(T.st)) return;
  const now = Date.now(); const online = new Set(L ? L.players().map((p) => p.pid) : [playerId]);
  const auto = g.actors(T.st).filter((i) => { const s = T.seats[i]; if (s.bot) return true; if (!s.pid || online.has(s.pid)) { delete offlineSince[s.pid]; return false; }
    offlineSince[s.pid] = offlineSince[s.pid] || now; return now - offlineSince[s.pid] > 12000; });   // a player who dropped off gets a stand-in bot after 12 s
  if (!auto.length) { if (g.actors(T.st).some((i) => offlineSince[T.seats[i].pid])) botTimer = setTimeout(scheduleBots, 2000); return; }
  botTimer = setTimeout(() => { const r = rng(Date.now()); const i = auto[0]; if (g.actors(T.st).includes(i)) hostMove(i, g.bot(T.st, i, r)); }, T.st.passing ? 400 : 700 + Math.random() * 500);
}
const hostKey = () => `cn_host_${L.code}`;
function saveHost() { store.set(hostKey(), { T, opts, t: Date.now() }); }

// ------------------------------------------------------------------ moves from this device
let selected = [];   // hearts passing: cards; go fish: chosen rank
function myMove(m) {
  if (!V || V.seat < 0) return;
  if (isHost()) hostMove(V.seat, m); else L.room.send('move', { m });
  selected = [];
}

// ------------------------------------------------------------------ rendering
const cardHTML = (c, cls = '') => { if (c === null || c === undefined) return `<div class="card back ${cls}"></div>`;
  const r = RANKS[rank(c)], s = SUITS[suit(c)], red = suit(c) % 2 === 1, face = rank(c) >= 9 && rank(c) <= 11;
  return `<div class="card ${red ? 'red' : ''} ${face ? 'face' : ''} ${cls}" data-c="${c}" aria-label="${label(c)}"><span class="tl">${r}<small>${s}</small></span><span class="mid">${face ? r + s : s}</span><span class="br">${r}<small>${s}</small></span></div>`; };
const color = (i) => (V.seats[i].bot ? BOT_COLOR : L ? L.color(V.seats[i].pid) : '#e0503d');
const nameOf = (i) => (i === V.seat ? 'You' : V.seats[i].name);

function render() {
  if (!V || V.phase !== 'play') return;
  $('table').hidden = false; const g = GAMES[V.gameId], v = V.v, me = V.seat, n = V.seats.length;
  $('game-name').textContent = g.title; $('sub').textContent = `${L ? 'Room ' + L.code + ' · ' : ''}Round ${v.round || 1}${me < 0 ? ' · watching' : ''}`;
  // opponents, in seat order starting after me
  const order = []; for (let k = 1; k <= n; k++) { const i = ((me < 0 ? -1 : me) + k + n) % n; if (i !== me) order.push(i); }
  const online = new Set(L ? L.players().map((p) => p.pid) : []);
  const askable = V.gameId === 'gofish' && V.actors.includes(me) && selected.length === 1;
  $('opps').innerHTML = order.map((i) => { const cnt = Array.isArray(v.hands[i]) ? v.hands[i].length : v.hands[i]; const off = L && !V.seats[i].bot && !online.has(V.seats[i].pid);
    const meta = V.gameId === 'gofish' ? `${v.books[i].length} book${v.books[i].length === 1 ? '' : 's'}` : `${v.scores[i]} pts`;
    const pick = askable && cnt > 0 && V.legal.some((m) => m.to === i);
    return `<div class="opp ${V.actors.includes(i) ? 'turn' : ''} ${off ? 'off' : ''} ${pick ? 'pickable' : ''}" data-seat="${i}"><div class="nm"><span class="dot" style="background:${color(i)}"></span>${esc(V.seats[i].name)}${V.seats[i].bot ? ' 🤖' : ''}</div>
      <div class="backs">${'<i></i>'.repeat(Math.min(cnt, 7))}</div><div class="meta">${cnt} card${cnt === 1 ? '' : 's'} · ${meta}${off ? ' · away' : ''}</div></div>`; }).join('');
  $('opps').querySelectorAll('.opp.pickable').forEach((el) => (el.onclick = () => myMove({ t: 'ask', to: +el.dataset.seat, k: selected[0] })));
  // status line
  const myTurn = V.actors.includes(me); const st = $('status'); st.classList.toggle('me', myTurn);
  if (g.over(v)) st.textContent = 'Round over';
  else if (V.gameId === 'hearts' && v.passing) st.textContent = myTurn ? `Pick 3 cards to pass ${['', 'left', 'across', 'right'][v.passDir]}` : 'Waiting for everyone to pass…';
  else if (myTurn) st.textContent = V.gameId === 'gofish' ? (selected.length ? `Now tap who to ask for ${RANK_NAMES[selected[0]]}` : 'Your turn: tap a card to ask for that number') : V.gameId === 'crazy8' ? (v.drew ? 'Play the card you drew, or pass' : 'Your turn: play a matching card or draw') : 'Your turn';
  else st.textContent = `${esc(V.seats[V.actors[0]]?.name || '')} is thinking…`;
  renderCenter(g, v, me); $('log').textContent = v.log.slice(-2).join(' ');
  renderHand(v, me, myTurn); renderActions(v, me, myTurn);
  if (g.over(v)) showRoundOver(); else if ($('sheet').dataset.kind === 'round') closeSheet();
}
function renderCenter(g, v, me) {
  const c = $('center');
  if (V.gameId === 'crazy8') { const top = v.pile[v.pile.length - 1]; const canDraw = V.legal.some((m) => m.t === 'draw');
    c.innerHTML = `<div class="pile"><div class="stack" id="stock" style="cursor:${canDraw ? 'pointer' : 'default'}">${v.stock ? cardHTML(null) : '<div class="card ghost"></div>'}</div>${v.stock} left${canDraw ? ' · tap to draw' : ''}</div>
      <div class="pile"><div class="stack">${cardHTML(top)}${rank(top) === 6 ? `<span class="suitbadge" style="color:${v.suit % 2 ? '#d22f3a' : '#1b1d24'}">${SUITS[v.suit]}</span>` : ''}</div>${rank(top) === 6 ? 'Suit: ' + SUITS[v.suit] : 'Match this'}</div>`;
    if (canDraw) $('stock').onclick = () => myMove({ t: 'draw' }); }
  else if (V.gameId === 'gofish') { const mine = me >= 0 ? v.books[me] : [];
    c.innerHTML = `<div class="pile"><div class="stack">${v.stock ? cardHTML(null) : '<div class="card ghost"></div>'}</div>${v.stock} in the pond</div>
      <div class="pile">Your books<div class="books">${mine.length ? mine.map((k) => `<span>${RANKS[k]}</span>`).join('') : '<span>none yet</span>'}</div></div>`; }
  else { // hearts trick: seats placed relative to me (me at the bottom)
    const rel = (i) => ((i - (me < 0 ? 0 : me)) + 4) % 4; const showLast = !v.trick.length && v.lastTrick && !v.passing;
    const plays = showLast ? v.lastTrick.cards : v.trick;
    c.innerHTML = `<div class="trick">${[0, 1, 2, 3].map((s) => { const i = (s + (me < 0 ? 0 : me)) % 4; const p = plays.find((x) => x.s === i);
      return `<div class="slot s${s} ${showLast && v.lastTrick.winner === i ? 'win' : ''}">${p ? cardHTML(p.c) : '<div class="card ghost"></div>'}<span class="nm">${esc(nameOf(i))}</span></div>`; }).join('')}</div>`;
    void rel;
    // short phones: a diamond won't fit, so lay the four plays out in one row (you, left, across, right)
    const t = c.firstChild, fit = () => Math.min(1, (c.clientHeight - 6) / t.offsetHeight, (c.clientWidth - 6) / t.offsetWidth);
    if (fit() < 0.85) t.classList.add('row'); const z = fit(); if (z < 1) t.style.zoom = Math.max(0.6, z).toFixed(3); }
}
function renderHand(v, me, myTurn) {
  const h = me >= 0 && Array.isArray(v.hands[me]) ? v.hands[me] : [];
  const legalCards = new Set(V.legal.filter((m) => m.c !== undefined).map((m) => m.c)); const passing = V.gameId === 'hearts' && v.passing && myTurn;
  const gofishRanks = new Set(V.legal.filter((m) => m.t === 'ask').map((m) => m.k));
  $('hand').classList.toggle('waiting', !myTurn);
  { // overlap cards more as the hand grows so a 13-card hand fits a small phone without scrolling
    const cw = $('hand').querySelector('.card')?.offsetWidth || Math.min(innerWidth * 0.17, 84), room = Math.min(innerWidth, 620) - 50;
    const step = h.length > 1 ? Math.min(cw * 0.58, (room - cw) / (h.length - 1)) : cw; $('hand').style.setProperty('--ov', Math.max(0.3, Math.min(0.7, 1 - step / cw)).toFixed(3)); }
  $('hand').innerHTML = h.map((c) => { const ok = passing || (V.gameId === 'gofish' ? gofishRanks.has(rank(c)) : legalCards.has(c));
    const sel = passing ? selected.includes(c) : V.gameId === 'gofish' && selected[0] === rank(c);
    return cardHTML(c, `${myTurn ? (ok ? 'ok' : 'no') : ''} ${sel ? 'sel' : ''}`); }).join('');
  $('hand').querySelectorAll('.card.ok').forEach((el) => (el.onclick = () => tapCard(+el.dataset.c)));
}
function tapCard(c) {
  const v = V.v;
  if (V.gameId === 'hearts' && v.passing) { selected = selected.includes(c) ? selected.filter((x) => x !== c) : selected.length < 3 ? [...selected, c] : selected; return render(); }
  if (V.gameId === 'gofish') { selected = selected[0] === rank(c) ? [] : [rank(c)];
    const targets = [...new Set(V.legal.filter((m) => m.k === rank(c)).map((m) => m.to))]; if (selected.length && targets.length === 1) return myMove({ t: 'ask', to: targets[0], k: rank(c) }); return render(); }
  if (V.gameId === 'crazy8' && rank(c) === 6) return pickSuit(c);
  myMove({ t: 'play', c });
}
function renderActions(v, me, myTurn) {
  const a = $('actions'); a.innerHTML = '';
  const add = (label, fn, ghost, dis) => { const b = document.createElement('button'); b.textContent = label; if (ghost) b.className = 'ghost'; b.disabled = !!dis; b.onclick = fn; a.appendChild(b); };
  if (!myTurn) return;
  if (V.gameId === 'crazy8' && V.legal.some((m) => m.t === 'pass')) add('Pass', () => myMove({ t: 'pass' }), true);
  if (V.gameId === 'hearts' && v.passing) add(`Pass ${selected.length}/3 cards`, () => myMove({ t: 'pass3', cs: selected }), false, selected.length !== 3);
  if (V.gameId === 'gofish' && V.legal[0]?.t === 'fish') add('Go fish', () => myMove({ t: 'fish' }));
  if (V.gameId === 'gofish' && selected.length) { const ts = [...new Set(V.legal.filter((m) => m.k === selected[0]).map((m) => m.to))]; ts.forEach((i) => add(`Ask ${V.seats[i].name}`, () => myMove({ t: 'ask', to: i, k: selected[0] }))); }
}

// ------------------------------------------------------------------ sheets
function sheet(html, kind = '') { $('sheet-card').innerHTML = html; $('sheet').dataset.kind = kind; $('sheet').hidden = false; return $('sheet-card'); }
function closeSheet() { $('sheet').hidden = true; $('sheet').dataset.kind = ''; }
$('sheet').onclick = (e) => { if (e.target.id === 'sheet' && $('sheet').dataset.kind !== 'round') closeSheet(); };
function btn(el, label, fn, ghost) { const b = document.createElement('button'); b.className = 'btn' + (ghost ? ' ghost' : ''); b.textContent = label; b.onclick = fn; el.appendChild(b); return b; }
function pickSuit(c) { const el = sheet(`<h2>Pick the next suit</h2><div class="suits">${[0, 1, 2, 3].map((s) => `<button data-s="${s}" style="color:${s % 2 ? '#d22f3a' : '#1b1d24'}">${SUITS[s]}</button>`).join('')}</div>`);
  el.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { closeSheet(); myMove({ t: 'play', c, s: +b.dataset.s }); })); btn(el, 'Cancel', closeSheet, true); }
function showRoundOver() {
  if ($('sheet').dataset.kind === 'round' && $('sheet').dataset.key === roundKey()) return;
  const v = V.v, g = GAMES[V.gameId], n = V.seats.length; let title, rows;
  if (V.gameId === 'gofish') { const w = v.winner.map(nameOf).join(' & '); title = `${w} ${v.winner.length > 1 || v.winner[0] !== V.seat ? 'won' : 'win'}! 🐟`;
    rows = [...Array(n).keys()].sort((a, b) => v.books[b].length - v.books[a].length).map((i) => `<tr><td>${esc(nameOf(i))}</td><td>${v.books[i].length} books</td></tr>`).join(''); }
  else if (V.gameId === 'crazy8') { title = v.gameOver ? `${nameOf(v.winner)} won the game! 🏆` : `${nameOf(v.winner)} went out! +${v.roundPts}`;
    rows = `<tr><th>Player</th><th>Total</th></tr>` + [...Array(n).keys()].sort((a, b) => v.scores[b] - v.scores[a]).map((i) => `<tr><td>${esc(nameOf(i))}</td><td>${v.scores[i]}</td></tr>`).join(''); }
  else { title = v.gameOver ? `${v.winner.map(nameOf).join(' & ')} won! 🏆` : `Round ${v.round} done`;
    rows = `<tr><th>Player</th><th>Round</th><th>Total</th></tr>` + [...Array(n).keys()].sort((a, b) => v.scores[a] - v.scores[b]).map((i) => `<tr><td>${esc(nameOf(i))}</td><td>+${v.roundPts[i]}</td><td>${v.scores[i]}</td></tr>`).join(''); }
  const el = sheet(`<h2>${esc(title)}</h2>${v.gameOver ? '' : `<p style="text-align:center">${V.gameId === 'hearts' ? 'Lowest score wins at 100.' : 'First to 100 wins.'}</p>`}<table>${rows}</table>`, 'round'); $('sheet').dataset.key = roundKey();
  if (isHost()) { if (!v.gameOver && V.gameId !== 'gofish') btn(el, 'Next round', () => { closeSheet(); hostNextRound(); });
    btn(el, v.gameOver || V.gameId === 'gofish' ? 'Play again' : 'Restart game', () => { closeSheet(); T.st = null; hostNewTable(T.gameId, T.seats.filter((s) => !s.bot).map((s) => ({ pid: s.pid, name: s.name })), T.seats.filter((s) => s.bot).length); }, !v.gameOver && V.gameId !== 'gofish');
    btn(el, 'Choose another game', backToLobby, true); }
  else el.insertAdjacentHTML('beforeend', `<p style="text-align:center">Waiting for ${esc(V.seats.find((s) => L && s.pid === L.hostPid())?.name || 'the host')} to deal again…</p>`);
}
const roundKey = () => `${V.gameId}-${V.v.round}-${V.v.scores?.join()}-${V.v.books?.map((b) => b.length).join()}`;
function backToLobby() { closeSheet(); clearTimeout(botTimer); if (!L) { T = null; V = null; $('table').hidden = true; L0.show(); return; }
  T.phase = 'lobby'; saveHost(); L.room.send('view', { phase: 'lobby', opts }); V = null; $('table').hidden = true; L.started = false; L.show(); }
function showHelp() { const g = GAMES[V ? V.gameId : opts.game]; const el = sheet(`<h2>How to play ${g.title}</h2><ul>${g.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`); btn(el, 'Got it', closeSheet); }
$('help').onclick = showHelp;
$('menu').onclick = () => { const el = sheet('<h2>Card Night</h2>');
  if (L) btn(el, 'Invite family (share link)', () => { closeSheet(); L.share(); });
  if (isHost()) btn(el, 'Choose another game', backToLobby);
  btn(el, L ? 'Leave room' : 'Quit to menu', () => { closeSheet(); clearTimeout(botTimer); if (L) { L.leave(); L = null; } T = null; V = null; $('table').hidden = true; L0.show(); }, true);
  btn(el, 'Close', closeSheet, true); };

// ------------------------------------------------------------------ lobby + room wiring
function lobbyOptions(el, host) {
  const g = GAMES[opts.game]; const humans = L ? L.players().length : 1;
  if (!host) { el.innerHTML = `<div class="note">Next game: <b>${g.title}</b>. ${esc(g.rules[0])}</div>`; return; }
  const fixed = g.min === g.max; const maxBots = Math.max(0, g.max - humans);
  if (!fixed) opts.bots = Math.min(Math.max(opts.bots, Math.max(0, g.min - humans)), maxBots);
  el.innerHTML = `<label>Game</label><div class="seg" id="o-game">${Object.values(GAMES).map((x) => `<button data-v="${x.id}">${x.title}</button>`).join('')}</div>
    ${fixed ? `<div class="note">${humans > g.max ? `<b>${g.title} seats ${g.max}.</b> ${esc(L.players().slice(g.max).map((p) => p.name).join(', '))} will watch this one. Pick Crazy Eights or Go Fish so everyone plays.` : `${g.title} is for ${g.max} players. Computer players fill any empty seats.`}</div>` : `<label>Computer players</label><div class="seg" id="o-bots">${[0, 1, 2, 3].filter((k) => k <= maxBots).map((k) => `<button data-v="${k}" ${humans + k < g.min ? 'disabled' : ''}>${k}</button>`).join('')}</div>`}
    <div class="note">${esc(g.rules[0])}</div>`;
  el.querySelectorAll('#o-game button').forEach((b) => { b.classList.toggle('on', b.dataset.v === opts.game); b.onclick = () => { opts.game = b.dataset.v; store.set('cn_opts', opts); L && L.room.send('view', { phase: 'lobby', opts }); lobbyOptions(el, true); }; });
  el.querySelectorAll('#o-bots button').forEach((b) => { b.classList.toggle('on', +b.dataset.v === opts.bots); b.onclick = () => { opts.bots = +b.dataset.v; store.set('cn_opts', opts); lobbyOptions(el, true); }; });
}
const L0 = lobby({
  slug: 'card-night', title: 'Card Night', tagline: 'Crazy Eights, Go Fish and Hearts with the family. Computer players fill empty seats.', min: 1, max: 6,
  solo: { label: 'Play with computer players', run: () => { const el = sheet('<h2>Play with computer players</h2><p>Pick a game. Computer players take the other seats.</p>');
    for (const g of Object.values(GAMES)) btn(el, g.title, () => { closeSheet(); opts.game = g.id; store.set('cn_opts', opts); L = null;
      hostNewTable(g.id, [{ pid: playerId, name: playerName() || 'You' }], g.min === g.max ? g.max - 1 : Math.max(2, Math.min(opts.bots, g.max - 1))); });
    btn(el, 'Cancel', closeSheet, true); } },
  options: lobbyOptions, startLabel: 'Deal the cards',
  onReady: (lb) => {
    L = lb; const r = lb.room;
    r.on('msg:view', (p) => { if (lb.isHost) return; if (p.phase !== 'play') { opts = p.opts || opts; V = null; $('table').hidden = true; closeSheet(); lb.show(); return; }
      const fresh = !V || V.gameId !== p.gameId; V = p; if (fresh) selected = []; lb.hide(); render(); });
    r.on('msg:move', ({ m }, from) => { if (!lb.isHost || !T) return; const seat = T.seats.findIndex((s) => s.pid === from); if (seat >= 0) hostMove(seat, m); });
    r.on('msg:hello', (_, from) => { if (!lb.isHost) return; if (T && T.phase === 'play') { const i = T.seats.findIndex((s) => s.pid === from); r.send('view', pack(i), from); } else r.send('view', { phase: 'lobby', opts }, from); });
    if (lb.isHost) { const sv = store.get(hostKey()); if (sv && sv.T && sv.T.phase === 'play' && Date.now() - sv.t < 6 * 3600e3) { T = sv.T; opts = sv.opts || opts; lb.started = true; lb.hide(); hostChanged(); } }
    else { r.send('hello', {}); let hostOn = true; r.on('peers', (ps) => { const h = ps.find((p) => p.host); const on = !!(h && h.online); if (on && !hostOn) r.send('hello', {}); if (!on && V) lb.toast('Waiting for the host to come back…', 3000); hostOn = on; });
      setTimeout(() => { if (!V) r.send('hello', {}); }, 2500); }
  },
  onPeers: (lb) => { if (lb.isHost && T && T.phase === 'play') hostChanged(); else if (V) render(); },
  onStart: (lb) => { hostNewTable(opts.game, lb.players().map((p) => ({ pid: p.pid, name: p.name })), opts.bots); lb.hide(); },
});
window.__cn = { get V() { return V; }, get T() { return T; }, myMove, tapCard };
