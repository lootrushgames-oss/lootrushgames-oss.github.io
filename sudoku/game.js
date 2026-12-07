// Sudoku Squad: solo daily/practice, or a family room (code/link) where everyone solves one grid
// together (co-op) or races on the same puzzle. The host's browser is the referee.
import { generate, dailySeed, LEVELS, PEERS } from './engine.js';
import { lobby, COLORS } from '/lootrush-lobby.js';
import { playerId, playerName } from '/lootrush-room.js';

const $ = (s) => document.getElementById(s);
const store = { get: (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };
const fmt = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------------ state
let S = null;          // { mode, seed, level, puzzle, solution, vals, by, notes, startedAt, doneAt, mistakes, hints, daily }
let sel = -1, notesMode = false, undo = [];
let L = null;          // lobby/room (null in solo)
let opts = store.get('sq_opts', { mode: 'coop', level: 'easy' });
const cursors = {};    // pid -> cell index (co-op)
let progress = {};     // pid -> { n, done, mistakes } (race)

function newGame({ mode, seed, level, startedAt = Date.now(), daily = false }) {
  const { puzzle, solution } = generate(seed, level);
  S = { mode, seed, level, puzzle, solution, vals: puzzle.slice(), by: new Array(81).fill(null), notes: new Array(81).fill(0), startedAt, doneAt: null, mistakes: 0, hints: 0, daily };
  sel = puzzle.findIndex((v) => !v); undo = []; progress = {}; $('done').hidden = true; $('app').hidden = false; render();
}

// ------------------------------------------------------------------ board UI (built once)
const board = $('board'), cells = [];
for (let i = 0; i < 81; i++) { const c = document.createElement('div'); c.className = 'c'; const col = i % 9, row = (i / 9) | 0;
  if (col === 2 || col === 5) c.classList.add('br'); if (row === 2 || row === 5) c.classList.add('bb'); c.setAttribute('role', 'gridcell');
  c.onpointerdown = (e) => { e.preventDefault(); select(i); }; board.appendChild(c); cells.push(c); }
const pad = $('pad');
for (let d = 1; d <= 9; d++) { const b = document.createElement('button'); b.innerHTML = `${d}<small></small>`; b.onclick = () => input(d); b.setAttribute('aria-label', 'Number ' + d); pad.appendChild(b); }
$('notes').onclick = () => { notesMode = !notesMode; $('notes').setAttribute('aria-pressed', notesMode); };
$('erase').onclick = () => input(0);
$('undo').onclick = () => { const u = undo.pop(); if (!u || !S) return; if (u.notes !== undefined) S.notes[u.i] = u.notes; else write(u.i, u.v, true); render(); };
$('hint').onclick = hint;
$('menu').onclick = openMenu;
addEventListener('keydown', (e) => {
  if (!S || $('app').hidden || document.querySelector('.lb:not([hidden])')) return;
  if (e.key >= '1' && e.key <= '9') input(+e.key); else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') input(0);
  else if (e.key === 'n' || e.key === 'N') $('notes').click();
  else if (e.key.startsWith('Arrow')) { const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]; select(Math.max(0, Math.min(80, (sel < 0 ? 40 : sel) + d))); e.preventDefault(); }
});

function select(i) { sel = i; if (S?.mode === 'coop' && L) L.room.send('cur', { i }); render(); }

function input(d) {
  if (!S || sel < 0 || S.puzzle[sel] || S.doneAt) return;
  if (notesMode && d) { if (S.vals[sel]) return; undo.push({ i: sel, notes: S.notes[sel] }); S.notes[sel] ^= 1 << d; render(); return; }
  if (S.vals[sel] === d) return;
  undo.push({ i: sel, v: S.vals[sel] }); write(sel, d, false);
}

// apply a digit locally (+ to the room). `quiet` = undo, don't count mistakes.
function write(i, v, quiet) {
  if (S.puzzle[i]) return;
  S.vals[i] = v; S.by[i] = v ? playerId : null; if (v) { S.notes[i] = 0; for (const j of PEERS[i]) S.notes[j] &= ~(1 << v); }
  if (v && v !== S.solution[i] && !quiet) S.mistakes++;
  cells[i].classList.remove('pop'); void cells[i].offsetWidth; if (v) cells[i].classList.add('pop');
  if (S.mode === 'coop' && L) { if (L.isHost) { hostCell(i, v, playerId); return; } L.room.send('set', { i, v }); }
  afterChange();
}
function hint() {
  if (!S || S.doneAt || S.mode === 'race') return;
  let i = sel >= 0 && !S.puzzle[sel] && S.vals[sel] !== S.solution[sel] ? sel : -1;
  if (i < 0) { const open = S.vals.map((v, k) => (v !== S.solution[k] ? k : -1)).filter((k) => k >= 0); if (!open.length) return; i = open[(Math.random() * open.length) | 0]; }
  sel = i; S.hints++; undo.push({ i, v: S.vals[i] }); write(i, S.solution[i], true);
}
const solved = () => S.vals.every((v, i) => v === S.solution[i]);
const correctCount = () => S.vals.reduce((n, v, i) => n + (!S.puzzle[i] && v === S.solution[i] ? 1 : 0), 0);
const toFill = () => S.puzzle.filter((v) => !v).length;

function afterChange() {
  if (S.mode === 'solo') { store.set('sq_solo', S); if (solved() && !S.doneAt) finishSolo(); }
  if (S.mode === 'race' && L) {
    store.set(`sq_race_${L.code}_${S.seed}`, { vals: S.vals, notes: S.notes, mistakes: S.mistakes });
    const done = solved() ? (S.doneAt = S.doneAt || Date.now()) - S.startedAt : null;
    progress[playerId] = { n: correctCount(), done, mistakes: S.mistakes }; L.room.send('prog', progress[playerId]);
    if (L.isHost) saveHost();
    if (done !== null) showRaceResults();
  }
  render();
}

// ------------------------------------------------------------------ render
function render() {
  if (!S) return;
  const selV = sel >= 0 ? S.vals[sel] : 0, peers = sel >= 0 ? new Set(PEERS[sel]) : new Set(), counts = new Array(10).fill(0);
  for (let i = 0; i < 81; i++) if (S.vals[i] && S.vals[i] === S.solution[i]) counts[S.vals[i]]++;
  for (let i = 0; i < 81; i++) {
    const c = cells[i], v = S.vals[i], given = !!S.puzzle[i];
    c.className = 'c' + (i % 9 === 2 || i % 9 === 5 ? ' br' : '') + (((i / 9) | 0) === 2 || ((i / 9) | 0) === 5 ? ' bb' : '') + (given ? ' g' : '') + (i === sel ? ' sel' : selV && v === selV ? ' same' : peers.has(i) ? ' hl' : '') + (v && !given && v !== S.solution[i] ? ' bad' : '');
    let h = v ? String(v) : S.notes[i] ? `<div class="notes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<i>${S.notes[i] & (1 << d) ? d : ''}</i>`).join('')}</div>` : '';
    if (S.mode === 'coop' && L) {
      if (v && !given && S.by[i] && S.by[i] !== playerId) h += `<span class="who" style="background:${L.color(S.by[i])}"></span>`;
      for (const [pid, ci] of Object.entries(cursors)) if (ci === i && pid !== playerId && L.players().some((p) => p.pid === pid)) h += `<span class="cur" style="border-color:${L.color(pid)}"></span>`;
    }
    if (c._h !== h) { c.innerHTML = h; c._h = h; }
  }
  [...pad.children].forEach((b, k) => { const d = k + 1, left = 9 - counts[d]; b.disabled = left <= 0; b.querySelector('small').textContent = left > 0 ? left : ''; });
  $('hint').disabled = S.mode === 'race' || !!S.doneAt; $('undo').disabled = !undo.length;
  $('mode-name').textContent = S.mode === 'solo' ? (S.daily ? 'Daily Sudoku' : 'Practice') : S.mode === 'coop' ? 'Solve together' : 'Race';
  $('sub').textContent = `${LEVELS[S.level].label}${L ? ' · room ' + L.code : ''}${S.mistakes ? ` · ${S.mistakes} mistake${S.mistakes > 1 ? 's' : ''}` : ''}`;
  renderPlayers();
}
function renderPlayers() {
  const el = $('players'); if (!L) { el.innerHTML = ''; return; }
  const tot = toFill();
  el.innerHTML = L.allPlayers().map((p) => { const pr = progress[p.pid]; const col = L.color(p.pid);
    const bar = S.mode === 'race' ? `<span class="bar" style="width:${pr ? (pr.done !== null && pr.done !== undefined ? 100 : Math.round((pr.n / tot) * 100)) : 0}%;color:${col}"></span>` : '';
    return `<div class="chip ${p.online ? '' : 'off'} ${S.mode === 'race' && pr && pr.done != null ? 'won' : ''}"><span class="av" style="background:${col}">${esc(p.name[0] || '?').toUpperCase()}</span>${esc(p.name)}${bar}</div>`; }).join('');
}
setInterval(() => { if (S) $('timer').textContent = fmt((S.doneAt || Date.now()) - S.startedAt); }, 250);

// ------------------------------------------------------------------ solo
function startSolo(daily, level) {
  const saved = store.get('sq_solo');
  const seed = daily ? dailySeed() : 'p' + Date.now().toString(36); const lv = daily ? 'medium' : level || 'medium';
  if (saved && saved.mode === 'solo' && !saved.doneAt && saved.daily === daily && (!daily || saved.seed === seed) && (daily || !level)) { S = saved; sel = -1; undo = []; $('app').hidden = false; $('done').hidden = true; render(); return; }
  newGame({ mode: 'solo', seed, level: lv, daily }); store.set('sq_solo', S);
}
function finishSolo() {
  S.doneAt = Date.now(); store.set('sq_solo', S); const t = S.doneAt - S.startedAt;
  if (S.daily) { const best = store.get('sq_daily', {}); best[S.seed] = t; store.set('sq_daily', best); }
  showDone('Solved! 🎉', `${LEVELS[S.level].label} in ${fmt(t)}${S.mistakes ? ` · ${S.mistakes} mistakes` : ''}${S.hints ? ` · ${S.hints} hints` : ''}`, '', [
    ['Share result', () => shareText(`I solved ${S.daily ? "today's Daily Sudoku" : 'a ' + LEVELS[S.level].label + ' Sudoku'} in ${fmt(t)} on Sudoku Squad 🧩`)],
    ['New practice puzzle', () => pickLevel()], ['Play with family', () => { $('done').hidden = true; $('app').hidden = true; L0.show(); }, true]]);
}
function shareText(text) { const url = 'https://lootrushgames-oss.github.io/play.html?g=sudoku';
  if (navigator.share) navigator.share({ text, url }).catch(() => {}); else navigator.clipboard.writeText(`${text} ${url}`).then(() => L0.toast('Copied!')); }
function pickLevel() {
  showDone('Practice', 'Pick a difficulty', '', Object.entries(LEVELS).map(([k, v]) => [v.label, () => { $('done').hidden = true; startSolo(false, k); }]).concat([['Back', () => { $('done').hidden = true; }, true]]));
}
function showDone(title, text, html, actions) {
  $('done-title').textContent = title; $('done-text').textContent = text; $('done-rank').innerHTML = html;
  const box = $('done-actions'); box.innerHTML = ''; actions.forEach(([label, fn, ghost]) => { const b = document.createElement('button'); b.className = 'btn' + (ghost ? ' ghost' : ''); b.textContent = label; b.onclick = fn; box.appendChild(b); });
  $('done').hidden = false;
}
function openMenu() {
  const box = $('menu-actions'); box.innerHTML = ''; const add = (label, fn, ghost) => { const b = document.createElement('button'); b.className = 'btn' + (ghost ? ' ghost' : ''); b.textContent = label; b.onclick = () => { $('menu-sheet').hidden = true; fn(); }; box.appendChild(b); };
  if (L) { add('Invite family (share link)', () => L.share()); if (L.isHost) add('New puzzle / change mode', () => hostBackToLobby()); add('Leave room', () => { L.leave(); L = null; S = null; $('app').hidden = true; }, true); }
  else { add("Today's daily puzzle", () => startSolo(true)); add('Practice puzzle', pickLevel); add('Play with family', () => { $('app').hidden = true; L0.show(); }); }
  add('Close', () => {}, true); $('menu-sheet').hidden = false;
}
$('menu-sheet').onclick = (e) => { if (e.target.id === 'menu-sheet') $('menu-sheet').hidden = true; };

// ------------------------------------------------------------------ family room
function snapshot() { return { phase: S && !S.lobby ? 'play' : 'lobby', opts, game: S ? { mode: S.mode, seed: S.seed, level: S.level, startedAt: S.startedAt, doneAt: S.mode === 'coop' ? S.doneAt : null, vals: S.mode === 'coop' ? S.vals : null, by: S.mode === 'coop' ? S.by : null } : null, progress }; }
const hostKey = () => `sq_host_${L.code}`;
function saveHost() { store.set(hostKey(), { ...snapshot(), t: Date.now() }); }
function broadcastSnap(to) { L.room.send('snap', snapshot(), to); }

function hostCell(i, v, by) { // host = referee for co-op
  if (!S || S.puzzle[i] || S.doneAt) return;
  S.vals[i] = v; S.by[i] = v ? by : null; L.room.send('cell', { i, v, by });
  if (solved()) { S.doneAt = Date.now(); broadcastSnap(); }
  saveHost(); afterCoopChange();
}
function afterCoopChange() { render(); if (S.doneAt) showCoopDone(); }
function applySnap(sn) {
  opts = sn.opts || opts; if (sn.progress) progress = { ...progress, ...sn.progress };
  if (sn.phase !== 'play' || !sn.game) { S = null; $('app').hidden = true; $('done').hidden = true; L.show(); return; }
  const g = sn.game;
  if (!S || S.seed !== g.seed || S.level !== g.level || S.mode !== g.mode) {
    newGame({ mode: g.mode, seed: g.seed, level: g.level, startedAt: g.startedAt });
    if (g.mode === 'race') { const r = store.get(`sq_race_${L.code}_${g.seed}`); if (r) { S.vals = r.vals; S.notes = r.notes; S.mistakes = r.mistakes; if (solved()) S.doneAt = Date.now(); } }
  }
  S.startedAt = g.startedAt;
  if (g.mode === 'coop') { S.vals = g.vals.slice(); S.by = g.by.slice(); S.doneAt = g.doneAt; }
  L.hide(); $('app').hidden = false; render();
  if (g.mode === 'coop' && S.doneAt) showCoopDone();
  if (g.mode === 'race' && progress[playerId]?.done != null) showRaceResults();
}
function showCoopDone() {
  const t = S.doneAt - S.startedAt; const tally = {}; S.by.forEach((p) => p && (tally[p] = (tally[p] || 0) + 1));
  const rows = L.allPlayers().map((p) => ({ p, n: tally[p.pid] || 0 })).sort((a, b) => b.n - a.n)
    .map(({ p, n }, k) => `<div class="rank"><span class="n">${k + 1}</span><span class="av" style="width:14px;height:14px;border-radius:50%;background:${L.color(p.pid)}"></span>${esc(p.name)}<span class="t">${n} cells</span></div>`).join('');
  showDone('Solved together! 🎉', `${LEVELS[S.level].label} in ${fmt(t)}`, rows, L.isHost ? [['New puzzle', hostBackToLobby], ['Invite more family', () => L.share(), true]] : [['Close', () => { $('done').hidden = true; }, true]]);
}
function showRaceResults() {
  const ps = L.allPlayers().map((p) => ({ p, pr: progress[p.pid] || { n: 0, done: null } })).sort((a, b) => (a.pr.done ?? 1e12) - (b.pr.done ?? 1e12) || b.pr.n - a.pr.n);
  const tot = toFill(); const medal = ['🥇', '🥈', '🥉'];
  const rows = ps.map(({ p, pr }, k) => `<div class="rank"><span class="n">${pr.done != null ? medal[k] || k + 1 : '…'}</span>${esc(p.name)}<span class="t">${pr.done != null ? fmt(pr.done) : Math.round((pr.n / tot) * 100) + '%'}</span></div>`).join('');
  const mine = progress[playerId]; const place = ps.findIndex((x) => x.p.pid === playerId) + 1;
  showDone(place === 1 ? 'You won! 🏆' : `You finished #${place}`, `${fmt(mine.done)}${S.mistakes ? ` · ${S.mistakes} mistakes` : ''}`, rows,
    L.isHost ? [['New race', hostBackToLobby], ['Keep watching', () => { $('done').hidden = true; }, true]] : [['Keep watching', () => { $('done').hidden = true; }, true]]);
}
function hostBackToLobby() { $('done').hidden = true; S = null; progress = {}; saveHost(); L.room.send('snap', snapshot()); $('app').hidden = true; L.started = false; L.show(); }
function hostStart() {
  progress = {}; const seed = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  newGame({ mode: opts.mode, seed, level: opts.level, startedAt: Date.now() + 1500 }); L.hide();
  saveHost(); broadcastSnap(); if (S.mode === 'race') { progress[playerId] = { n: 0, done: null, mistakes: 0 }; }
}

function lobbyOptions(el, isHost) {
  const modeTxt = { coop: 'Solve together: everyone fills in the same grid.', race: 'Race: same puzzle, own grids. First to finish wins.' };
  if (!isHost) { el.innerHTML = `<div class="note">${esc(modeTxt[opts.mode])} · ${LEVELS[opts.level].label}</div>`; return; }
  el.innerHTML = `<label>Mode</label><div class="seg" id="o-mode"><button data-v="coop">Together</button><button data-v="race">Race</button></div>
    <label>Difficulty</label><div class="seg" id="o-level">${Object.entries(LEVELS).map(([k, v]) => `<button data-v="${k}">${v.label}</button>`).join('')}</div><div class="note">${esc(modeTxt[opts.mode])}</div>`;
  for (const [id, key] of [['o-mode', 'mode'], ['o-level', 'level']]) el.querySelectorAll(`#${id} button`).forEach((b) => {
    b.classList.toggle('on', opts[key] === b.dataset.v);
    b.onclick = () => { opts[key] = b.dataset.v; store.set('sq_opts', opts); L.room.send('snap', snapshot()); lobbyOptions(el, true); }; });
}

const L0 = lobby({
  slug: 'sudoku', title: 'Sudoku Squad', tagline: 'Solve one grid together, or race on the same puzzle.', min: 1, max: 10,
  solo: { label: "Play solo (today's daily)", run: () => startSolo(true) },
  options: lobbyOptions, startLabel: 'Start puzzle',
  onReady: (lb) => {
    L = lb; const r = lb.room;
    r.on('msg:snap', (sn) => { if (!lb.isHost) applySnap(sn); else lb.refreshWaiting(); });
    r.on('msg:cell', ({ i, v, by }) => { if (!S || lb.isHost || S.mode !== 'coop') return; S.vals[i] = v; S.by[i] = by; if (v) { S.notes[i] = 0; } afterCoopChange(); });
    r.on('msg:set', ({ i, v }, from) => { if (lb.isHost && S && S.mode === 'coop') hostCell(i, v, from); });
    r.on('msg:cur', ({ i }, from) => { cursors[from] = i; if (S?.mode === 'coop') render(); });
    r.on('msg:prog', (p, from) => { progress[from] = p; if (lb.isHost) saveHost(); if (S) { renderPlayers(); if (!$('done').hidden && progress[playerId]?.done != null) showRaceResults(); } });
    r.on('msg:hello', (_, from) => { if (lb.isHost) broadcastSnap(from); });
    if (lb.isHost) {
      const sv = store.get(hostKey());
      if (sv && sv.game && Date.now() - sv.t < 6 * 3600e3) { opts = sv.opts || opts; progress = sv.progress || {}; const g = sv.game;
        newGame({ mode: g.mode, seed: g.seed, level: g.level, startedAt: g.startedAt });
        if (g.mode === 'coop') { S.vals = g.vals; S.by = g.by; S.doneAt = g.doneAt; }
        else { const rr = store.get(`sq_race_${lb.code}_${g.seed}`); if (rr) { S.vals = rr.vals; S.notes = rr.notes; S.mistakes = rr.mistakes; } }
        lb.started = true; lb.hide(); render(); broadcastSnap(); }
    } else {
      r.send('hello', {});
      let lastHostOnline = true;
      r.on('peers', (ps) => { const h = ps.find((p) => p.host); const on = !!(h && h.online); if (on && !lastHostOnline) r.send('hello', {}); lastHostOnline = on;
        if (S && !on) lb.toast('Waiting for the host to come back…', 3000); });
      setTimeout(() => { if (!S) r.send('hello', {}); }, 2500);
    }
  },
  onPeers: (lb) => { if (S) renderPlayers(); if (lb.isHost) broadcastSnap(); },
  onStart: () => hostStart(),
});
window.__sq = { get S() { return S; }, get L() { return L; }, input, select };
