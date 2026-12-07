import * as R from './rules.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const $ = id => document.getElementById(id);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('boomhole:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('boomhole:' + k, JSON.stringify(v)); } catch {} },
};

// ---------- day ----------
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY = dayKey();
const DAY_NUM = Math.round((new Date(TODAY + 'T12:00:00') - new Date('2026-12-07T12:00:00')) / 864e5) + 1;
const DAILY_SEED = 'boomhole:' + TODAY;

// ---------- look ----------
const BOMB_COL = { d: '#ff5a3c', g: '#7fc24a', b: '#3fb7e8', s: '#ffcf3a', m: '#c46bff', n: '#d8ff3a', gas: '#c8f05a' };
const STRATA_LOOK = [
  { bg: '#2a1c16', dirt: '#7a5238', hi: '#93664a', emoji: '🟫' },
  { bg: '#2b1a17', dirt: '#86553f', hi: '#a06a50', emoji: '🟧' },
  { bg: '#1c2418', dirt: '#5d5a36', hi: '#757046', emoji: '🟩' },
  { bg: '#171626', dirt: '#4a4566', hi: '#5d5880', emoji: '🟪' },
  { bg: '#2a100c', dirt: '#6e3024', hi: '#8a4030', emoji: '🟥' },
];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { if (a.startsWith('rgb')) return a; const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const lookCache = new Map();
function lookAt(row) {
  if (lookCache.has(row)) return lookCache.get(row);
  const i = R.stratumAt(row), s = STRATA_LOOK[i], n = STRATA_LOOK[i + 1];
  let L = s;
  if (n) {
    const edge = R.STRATA[i + 1].from, t = Math.max(0, Math.min(1, (row - (edge - 8)) / 8));
    if (t > 0) L = { bg: mix(s.bg, n.bg, t), dirt: mix(s.dirt, n.dirt, t), hi: mix(s.hi, n.hi, t) };
  }
  if (lookCache.size > 2000) lookCache.clear();
  lookCache.set(row, L); return L;
}

// Bomb icons, shared by the tray, the help sheet and the share-free UI.
const BOMB_SVG = {
  d: `<svg viewBox="0 0 32 32"><rect x="7" y="12" width="6" height="16" rx="2" fill="#ff5a3c"/><rect x="13" y="12" width="6" height="16" rx="2" fill="#e8432a"/><rect x="19" y="12" width="6" height="16" rx="2" fill="#ff5a3c"/><rect x="6" y="17" width="20" height="3" fill="#3a1a14"/><path d="M16 12q0-6 6-7" stroke="#d8c8a8" stroke-width="2" fill="none"/><circle cx="22.5" cy="5" r="2.5" fill="#ffcf3a"/></svg>`,
  g: `<svg viewBox="0 0 32 32"><ellipse cx="16" cy="19" rx="9" ry="10" fill="#7fc24a"/><path d="M8 16h16M8 22h16M16 9v20" stroke="#4f7d2a" stroke-width="2"/><rect x="12" y="5" width="8" height="5" rx="1.5" fill="#5b6a52"/><circle cx="23" cy="7" r="3" fill="none" stroke="#c9c9c9" stroke-width="2"/></svg>`,
  b: `<svg viewBox="0 0 32 32"><rect x="10" y="3" width="12" height="13" rx="3" fill="#3fb7e8"/><path d="M10 15h12l-6 15z" fill="#d7e6ee"/><path d="M12 19h8M13.5 23h5" stroke="#8aa3b0" stroke-width="2"/><rect x="10" y="7" width="12" height="3" fill="#1f6f92"/></svg>`,
  s: `<svg viewBox="0 0 32 32"><circle cx="16" cy="17" r="7" fill="#ffcf3a"/><path d="M3 17a13 13 0 0 1 4-9M29 17a13 13 0 0 0-4-9M3 17a13 13 0 0 0 4 9M29 17a13 13 0 0 1-4 9" stroke="#ffcf3a" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="16" cy="17" r="3" fill="#8a6a10"/></svg>`,
  n: `<svg viewBox="0 0 32 32"><rect x="5" y="7" width="22" height="22" rx="11" fill="#2a2a24"/><circle cx="16" cy="18" r="9" fill="#d8ff3a"/><circle cx="16" cy="18" r="2" fill="#2a2a24"/><path d="M16 18l-4.5-7.8a9 9 0 0 1 9 0zM16 18l9 0a9 9 0 0 1-4.5 7.8zM16 18l-4.5 7.8a9 9 0 0 1-4.5-7.8z" fill="#2a2a24"/><rect x="13" y="2" width="6" height="6" rx="1.5" fill="#55554a"/></svg>`,
  m: `<svg viewBox="0 0 32 32"><circle cx="15" cy="19" r="11" fill="#c46bff"/><circle cx="11" cy="15" r="3.5" fill="#fff" opacity=".35"/><rect x="18" y="5" width="6" height="6" rx="1.5" fill="#6b3a8c" transform="rotate(35 21 8)"/><path d="M24 6q3-4 6-3" stroke="#d8c8a8" stroke-width="2" fill="none"/><path d="M15 14l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" fill="#fff6d0"/></svg>`,
};

// ---------- state ----------
let mode = 'daily', g, view, saved, sel = 'd', seq = null, endTimer = 0;
const vis = { x: 4, y: 0, cam: -2, shake: 0, face: 1 };
let particles = [], floats = [], smoke = [], flashes = [];

function startDaily() {
  mode = 'daily'; clearTimeout(endTimer);
  saved = LS.get('day:' + TODAY, { log: '', over: false, submitted: false });
  g = R.replay(DAILY_SEED, saved.log);
  if (saved.over && !g.over) R.endRun(g);
  afterReset();
  $('mode-tag').textContent = 'Daily #' + DAY_NUM; $('mode-tag').classList.remove('practice');
  if (g.over) endTimer = setTimeout(showEnd, 400);
}
function startPractice() {
  mode = 'practice'; clearTimeout(endTimer);
  g = R.newGame('practice:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  afterReset();
  $('mode-tag').textContent = 'Practice'; $('mode-tag').classList.add('practice');
  toast(saved && saved.over ? 'Practice run: just for fun' : "Practice run: today's daily is still waiting");
}
function afterReset() {
  view = g; seq = null; vis.x = g.px; vis.y = g.py; vis.cam = g.py - 3; particles = []; floats = []; smoke = []; flashes = [];
  if (!g.hand[sel]) sel = R.BOMB_ORDER.find(k => g.hand[k]) || 'd';
  updateUI(); syncModeBtn();
}

// ---------- actions ----------
function walk(dir) {
  if (seq || g.over) return;
  vis.face = dir === 'L' ? -1 : 1;
  if (!R.canWalk(g, dir)) { const x = g.px + (dir === 'L' ? -1 : 1); if (x >= 0 && x < R.W) { toast('Blast it first'); sfx('deny'); } return; }
  const ev = R.act(g, dir); view = g;
  sfx('step'); if (ev.some(e => e.t === 'fall')) sfx('fall');
  commit();
}
function drop() {
  if (g.over) { showEnd(); return; }
  if (seq) return;
  if (!g.hand[sel]) { toast('None left. Pick another bomb'); sfx('deny'); return; }
  const pre = R.clone(g), bomb = sel;
  const ev = R.act(g, bomb);
  view = pre;
  seq = { t: 0, bomb, x: pre.px, y: pre.py, ev, boomed: false, waveT: [] };
  sfx('toss');
  commit(false);
}
function commit(ui = true) {
  if (mode === 'daily') { saved.log = g.log; saved.over = g.over; saved.depth = g.depth; LS.set('day:' + TODAY, saved); }
  if (ui) { if (!g.hand[sel]) sel = R.BOMB_ORDER.find(k => g.hand[k]) || sel; updateUI(); if (g.over) onOver(); }
}
const TOSS = 0.22, FUSE = 0.5, WAVE_GAP = 0.16;
function boom() {
  seq.boomed = true; view = g;
  const blasts = seq.ev.filter(e => e.t === 'blast');
  for (const b of blasts) seq.waveT.push({ at: seq.t + b.wave * WAVE_GAP, b, done: false });
  const loot = {};
  for (const e of seq.ev) if (e.t === 'loot') { const L = loot[e.bomb] || (loot[e.bomb] = { n: 0, x: e.x, y: e.y, wave: e.wave }); L.n += e.n; }
  Object.entries(loot).forEach(([b, L], i) => {
    const x = Math.max(1, Math.min(R.W - 2, L.x)), y = Object.keys(loot).length > 1 ? seq.y + 1 - i * .55 : L.y;
    setTimeout(() => { floatText(x, y, `+${L.n} ${R.BOMBS[b].name}`, BOMB_COL[b]); sfx('loot'); }, 120 + L.wave * WAVE_GAP * 1000 + i * 90);
  });
  if (!g.hand[sel]) sel = R.BOMB_ORDER.find(k => g.hand[k]) || sel;
  updateUI();
}
function onOver() { if (mode === 'daily') recordDaily(); clearTimeout(endTimer); endTimer = setTimeout(showEnd, 1100); }

// ---------- canvas ----------
const cv = $('board'), ctx = cv.getContext('2d');
let cw = 0, ch = 0, cs = 40, ox = 0, rowsVis = 10, dpr = 1;
function resize() {
  const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
  cw = r.width; ch = r.height; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  cs = Math.floor(Math.min(cw / R.W, ch / 10)); ox = Math.floor((cw - cs * R.W) / 2); rowsVis = ch / cs;
}
new ResizeObserver(resize).observe(cv);

let lastT = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  if (g) { step(dt); draw(t); }
  requestAnimationFrame(frame);
}

function step(dt) {
  if (seq) {
    seq.t += dt;
    if (!seq.boomed && seq.t >= TOSS + FUSE) boom();
    if (seq.boomed) {
      for (const w of seq.waveT) if (!w.done && seq.t >= w.at) { w.done = true; blastFx(w.b); }
      if (seq.waveT.every(w => w.done) && seq.t > TOSS + FUSE + 0.12) {
        const wasOver = g.over; seq = null; updateUI();
        if (wasOver) onOver();
      }
    } else if (Math.random() < dt * 40) {
      const [bx, by] = bombPos(); particles.push({ x: bx + .1, y: by - .3, vx: (Math.random() - .5) * 3, vy: -2 - Math.random() * 2, life: .25, col: '#ffcf3a', s: Math.max(2, cs * .06) });
    }
  }
  vis.x += (view.px - vis.x) * Math.min(1, dt * 16);
  const dy = view.py - vis.y;
  if (dy > 0) vis.y = Math.min(view.py, vis.y + Math.max(dy * 9, 7) * dt); else vis.y += dy * Math.min(1, dt * 16);
  const camT = vis.y - rowsVis * 0.34;
  vis.cam += (camT - vis.cam) * Math.min(1, dt * 6);
  if (camT - vis.cam > R.KEEP_ABOVE - rowsVis) vis.cam = camT - (R.KEEP_ABOVE - rowsVis);
  vis.shake = Math.max(0, vis.shake - dt * 28);
  for (const p of particles) { p.vy += 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
  for (const s of smoke) { s.r += dt * 1.2; s.y -= dt * (s.rise || .6); s.life -= dt; }
  whiteout = Math.max(0, whiteout - dt * 1.6);
  smoke = smoke.filter(s => s.life > 0);
  for (const f of flashes) f.life -= dt;
  flashes = flashes.filter(f => f.life > 0);
  for (const f of floats) { f.y -= 1.0 * dt; f.life -= dt; }
  floats = floats.filter(f => f.life > 0);
}

function bombPos() { // where the bomb sprite is during toss/fuse, in cell units (center)
  const k = Math.min(1, seq.t / TOSS), x0 = seq.x + .5 + .25 * vis.face, y0 = seq.y + .3, x1 = seq.x + .5, y1 = seq.y + .72;
  return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * .6];
}

function blastFx(b) {
  const big = b.area.length, o = b.origin;
  vis.shake = Math.max(vis.shake, Math.min(16, 5 + big * .35));
  flashes.push({ x: o.x + .5, y: o.y + .5, r: Math.sqrt(big) * .75 + .6, life: .22, max: .22, col: BOMB_COL[o.bomb] || '#fff' });
  for (const [x, y, c] of b.cells) {
    const col = c === R.STONE ? '#9a97a0' : c === R.BEDROCK ? '#4a4452' : c === R.GAS ? '#c8f05a' : c === R.CRATE ? '#c08a48' : lookAt(y).hi;
    burst(x, y, col, 6);
    if (Math.random() < .5) smoke.push({ x: x + .5, y: y + .5, r: .3, life: .8 + Math.random() * .5 });
  }
  for (const [x, y] of b.area) if (Math.random() < .35) particles.push({ x: x + .5, y: y + .5, vx: (Math.random() - .5) * 8, vy: -Math.random() * 6, life: .3, col: '#ffd66b', s: Math.max(2, cs * .07) });
  if (o.bomb === 'n') {
    vis.shake = 26; whiteout = 1;
    for (let i = 0; i < 26; i++) smoke.push({ x: o.x + .5 + (Math.random() - .5) * 2.2, y: o.y + 2 - Math.random() * 3, r: .6 + Math.random() * .8, life: 1.6 + Math.random() * 1.2, rise: 2.5 + Math.random() * 2, col: i % 3 ? '#9a8a70' : '#d07a40' });
    for (let i = 0; i < 18; i++) smoke.push({ x: o.x + .5 + (Math.random() - .5) * 5, y: o.y - 3.5 - Math.random() * 1.5, r: .9 + Math.random() * .9, life: 2 + Math.random(), rise: 1.2, col: '#b09a7a' });
    sfx('nuke');
  } else sfx('boom', big, o.bomb === 'gas');
}
let whiteout = 0;

const SX = x => ox + x * cs, SY = y => (y - vis.cam) * cs;

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = vis.shake ? [(Math.random() - .5) * vis.shake, (Math.random() - .5) * vis.shake] : [0, 0];
  ctx.translate(sh[0], sh[1]);
  ctx.fillStyle = '#0e0a12'; ctx.fillRect(-20, -20, cw + 40, ch + 40);
  const y0 = Math.floor(vis.cam) - 1, y1 = Math.ceil(vis.cam + rowsVis) + 1;

  if (y0 <= 0) {
    const sky = ctx.createLinearGradient(0, SY(-5), 0, SY(1));
    sky.addColorStop(0, '#3a2a6a'); sky.addColorStop(1, '#ff8a5c');
    ctx.fillStyle = sky; ctx.fillRect(0, SY(-12), cw, SY(1) - SY(-12));
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(cw * .78, SY(-.6), cs * .7, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a2f4a'; ctx.beginPath(); ctx.moveTo(0, SY(1));
    for (let i = 0; i <= 12; i++) ctx.lineTo(cw * i / 12, SY(.2 + .45 * Math.abs(Math.sin(i * 1.3))));
    ctx.lineTo(cw, SY(1)); ctx.fill();
  }
  for (let y = Math.max(1, y0); y <= y1; y++) {
    const L = lookAt(y);
    ctx.fillStyle = L.bg; ctx.fillRect(SX(0), SY(y), cs * R.W, cs + 1);
    if (ox > 0) { ctx.fillStyle = '#2b2730'; ctx.fillRect(0, SY(y), ox, cs + 1); ctx.fillRect(SX(R.W), SY(y), ox + 2, cs + 1); }
  }
  for (let y = Math.max(1, y0, view.py - R.KEEP_ABOVE); y <= y1; y++) for (let x = 0; x < R.W; x++) drawCell(x, y, R.cell(view, x, y), t);
  if (y0 <= 1) { ctx.fillStyle = '#5b8a3a'; for (let x = 0; x < R.W; x++) if (R.cell(view, x, 1) !== R.EMPTY) ctx.fillRect(SX(x), SY(1), cs, cs * .14); }

  if (!seq && !g.over) drawPreview(t);
  drawMole(t);
  if (seq && !seq.boomed) { const [bx, by] = bombPos(); drawBomb(seq.bomb, SX(bx), SY(by), cs * .62, t); }

  for (const s of smoke) { ctx.globalAlpha = Math.min(1, Math.max(0, s.life)) * .45; ctx.fillStyle = s.col || '#8c8290'; ctx.beginPath(); ctx.arc(SX(s.x), SY(s.y), s.r * cs, 0, 7); ctx.fill(); }
  for (const f of flashes) {
    const k = f.life / f.max; ctx.globalAlpha = k * .85;
    const gr = ctx.createRadialGradient(SX(f.x), SY(f.y), 0, SX(f.x), SY(f.y), f.r * cs * (1.4 - k * .4));
    gr.addColorStop(0, '#fffbe6'); gr.addColorStop(.4, f.col); gr.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(SX(f.x), SY(f.y), f.r * cs * 1.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (whiteout > 0) { ctx.fillStyle = `rgba(255,252,225,${Math.min(1, whiteout * 1.3)})`; ctx.fillRect(-20, -20, cw + 40, ch + 40); }
  for (const p of particles) { ctx.globalAlpha = Math.min(1, p.life * 3); ctx.fillStyle = p.col; ctx.fillRect(SX(p.x) - p.s / 2, SY(p.y) - p.s / 2, p.s, p.s); }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(cs * .34)}px "Bricolage Grotesque", sans-serif`;
  for (const f of floats) {
    ctx.globalAlpha = Math.min(1, f.life * 2.5);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(14,10,18,.9)'; ctx.strokeText(f.text, SX(f.x), SY(f.y));
    ctx.fillStyle = f.col; ctx.fillText(f.text, SX(f.x), SY(f.y));
  }
  ctx.globalAlpha = 1;
}

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
const hash2 = (x, y) => ((x * 374761393 + y * 668265263) ^ (y * 2147483647)) >>> 0;

function drawCell(x, y, c, t) {
  if (c === R.EMPTY) return;
  const px = SX(x), py = SY(y), L = lookAt(y), h = hash2(x, y);
  if (c === R.DIRT || c === R.GAS || c === R.CRATE) {
    ctx.fillStyle = L.dirt; ctx.fillRect(px, py, cs + .5, cs + .5);
    ctx.fillStyle = L.hi;
    for (let i = 0; i < 3; i++) { const sx = ((h >> (i * 5)) & 31) / 31, sy = ((h >> (i * 5 + 15)) & 31) / 31; ctx.fillRect(px + sx * cs * .8 + cs * .05, py + sy * cs * .8 + cs * .05, cs * .1, cs * .07); }
    if (R.cell(view, x, y - 1) === R.EMPTY) { ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(px, py, cs, cs * .08); }
  }
  if (c === R.STONE) {
    const i = cs * .04;
    ctx.fillStyle = '#8d8a93'; rr(px + i, py + i, cs - 2 * i, cs - 2 * i, cs * .14); ctx.fill();
    ctx.fillStyle = '#6c6973'; ctx.fillRect(px + i, py + cs - i - cs * .12, cs - 2 * i, cs * .12);
    ctx.fillStyle = '#a9a6ae'; ctx.beginPath(); ctx.ellipse(px + cs * .36, py + cs * .34, cs * .14, cs * .08, -.4, 0, 7); ctx.fill();
  } else if (c === R.BEDROCK) {
    ctx.fillStyle = '#2b2730'; ctx.fillRect(px, py, cs + .5, cs + .5);
    ctx.strokeStyle = '#3c3742'; ctx.lineWidth = Math.max(2, cs * .07);
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, cs, cs); ctx.clip(); ctx.beginPath();
    for (let k = -1; k < 3; k++) { ctx.moveTo(px + k * cs * .45, py + cs); ctx.lineTo(px + k * cs * .45 + cs, py); }
    ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#4a4452'; for (const [a, b] of [[.2, .2], [.8, .2], [.2, .8], [.8, .8]]) { ctx.beginPath(); ctx.arc(px + cs * a, py + cs * b, cs * .05, 0, 7); ctx.fill(); }
  } else if (c === R.GAS) {
    const p = .6 + .4 * Math.sin(t / 300 + x * 2 + y);
    const cx = px + cs / 2, cy = py + cs / 2;
    ctx.fillStyle = '#3f5a1c'; ctx.beginPath(); ctx.arc(cx, cy, cs * .42, 0, 7); ctx.fill();
    ctx.fillStyle = `rgba(200,240,90,${.55 + .3 * p})`; ctx.beginPath(); ctx.arc(cx, cy, cs * .3, 0, 7); ctx.fill();
    ctx.fillStyle = '#eaff9a'; ctx.beginPath(); ctx.arc(cx - cs * .08, cy - cs * .06, cs * .07, 0, 7); ctx.arc(cx + cs * .1, cy + cs * .08, cs * .05, 0, 7); ctx.fill();
  } else if (c === R.CRATE) {
    const i = cs * .12;
    ctx.fillStyle = '#b07a3c'; rr(px + i, py + i, cs - 2 * i, cs - 2 * i, cs * .06); ctx.fill();
    ctx.strokeStyle = '#7a4f22'; ctx.lineWidth = Math.max(2, cs * .06); ctx.strokeRect(px + i, py + i, cs - 2 * i, cs - 2 * i);
    ctx.beginPath(); ctx.moveTo(px + i, py + i); ctx.lineTo(px + cs - i, py + cs - i); ctx.stroke();
    ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(px + cs * .5, py + cs * .5, cs * .11, 0, 7); ctx.fill();
  }
}

function drawPreview(t) {
  const cells = R.blastCells(g, sel), pw = R.BOMBS[sel].power;
  const pulse = .5 + .5 * Math.sin(t / 220);
  for (const [x, y] of cells) {
    const c = R.cell(g, x, y), X = SX(x), Y = SY(y);
    if (c === R.BEDROCK && pw < 3) { ctx.strokeStyle = 'rgba(255,90,60,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X + cs * .3, Y + cs * .3); ctx.lineTo(X + cs * .7, Y + cs * .7); ctx.moveTo(X + cs * .7, Y + cs * .3); ctx.lineTo(X + cs * .3, Y + cs * .7); ctx.stroke(); continue; }
    ctx.fillStyle = c === R.STONE && pw < 2 ? `rgba(255,207,58,${.12 + .08 * pulse})` : `rgba(255,255,255,${.1 + .08 * pulse})`;
    ctx.fillRect(X + 1, Y + 1, cs - 2, cs - 2);
  }
  const set = new Set(cells.map(([x, y]) => x + ',' + y));
  ctx.strokeStyle = BOMB_COL[sel]; ctx.globalAlpha = .55 + .35 * pulse; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath();
  for (const [x, y] of cells) {
    const X = SX(x), Y = SY(y);
    if (!set.has(x + ',' + (y - 1))) { ctx.moveTo(X, Y); ctx.lineTo(X + cs, Y); }
    if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(X, Y + cs); ctx.lineTo(X + cs, Y + cs); }
    if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + cs); }
    if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(X + cs, Y); ctx.lineTo(X + cs, Y + cs); }
  }
  ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
}

function drawBomb(k, cx, cy, s, t) {
  ctx.save(); ctx.translate(cx, cy);
  if (k === 'd') {
    for (let i = -1; i <= 1; i++) { ctx.fillStyle = i ? '#ff5a3c' : '#e8432a'; rr(i * s * .2 - s * .1, -s * .3, s * .2, s * .62, s * .06); ctx.fill(); }
    ctx.fillStyle = '#3a1a14'; ctx.fillRect(-s * .32, -s * .02, s * .64, s * .09);
  } else if (k === 'g') {
    ctx.fillStyle = '#7fc24a'; ctx.beginPath(); ctx.ellipse(0, s * .05, s * .27, s * .32, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#4f7d2a'; ctx.lineWidth = s * .05; ctx.beginPath(); ctx.moveTo(-s * .26, 0); ctx.lineTo(s * .26, 0); ctx.moveTo(0, -s * .26); ctx.lineTo(0, s * .36); ctx.stroke();
    ctx.fillStyle = '#5b6a52'; ctx.fillRect(-s * .1, -s * .38, s * .2, s * .12);
  } else if (k === 'b') {
    ctx.fillStyle = '#3fb7e8'; rr(-s * .17, -s * .4, s * .34, s * .4, s * .06); ctx.fill();
    ctx.fillStyle = '#d7e6ee'; ctx.beginPath(); ctx.moveTo(-s * .17, 0); ctx.lineTo(s * .17, 0); ctx.lineTo(0, s * .42); ctx.fill();
  } else if (k === 's') {
    ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.arc(0, 0, s * .24, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = s * .06; const p = (t / 300) % 1;
    ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(0, 0, s * (.3 + p * .2), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  } else if (k === 'n') {
    ctx.fillStyle = '#2a2a24'; ctx.beginPath(); ctx.arc(0, s * .04, s * .4, 0, 7); ctx.fill();
    ctx.fillStyle = '#d8ff3a'; ctx.beginPath(); ctx.arc(0, s * .04, s * .3, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a2a24';
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 3 + t / 400; ctx.beginPath(); ctx.moveTo(0, s * .04); ctx.arc(0, s * .04, s * .27, a - .5, a + .5); ctx.fill(); }
    ctx.fillStyle = '#d8ff3a'; ctx.beginPath(); ctx.arc(0, s * .04, s * .07, 0, 7); ctx.fill();
  } else if (k === 'm') {
    ctx.fillStyle = '#c46bff'; ctx.beginPath(); ctx.arc(0, s * .04, s * .36, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-s * .12, -s * .1, s * .1, 0, 7); ctx.fill();
  }
  // fuse spark
  const fl = .7 + .3 * Math.sin(t / 40);
  ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.arc(s * .12, -s * .42, s * .08 * fl, 0, 7); ctx.fill();
  ctx.restore();
}

// The digger: an original hard-hat mole with a headlamp.
function drawMole(t) {
  const cx = SX(vis.x) + cs / 2, base = SY(vis.y) + cs, r = cs * .34, f = vis.face;
  const bob = seq ? 0 : Math.sin(t / 260) * cs * .015;
  ctx.save(); ctx.translate(cx, base - r - cs * .04 + bob);
  // feet
  ctx.fillStyle = '#5a3a2a'; ctx.beginPath(); ctx.ellipse(-r * .45, r * .95, r * .28, r * .13, 0, 0, 7); ctx.ellipse(r * .45, r * .95, r * .28, r * .13, 0, 0, 7); ctx.fill();
  // body
  ctx.fillStyle = '#7a5a8a'; ctx.beginPath(); ctx.ellipse(0, r * .15, r * .85, r * .9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#9d7fae'; ctx.beginPath(); ctx.ellipse(0, r * .4, r * .5, r * .5, 0, 0, 7); ctx.fill();
  // claws
  ctx.fillStyle = '#f2c6d2'; ctx.beginPath(); ctx.ellipse(f * r * .75, r * .35, r * .22, r * .16, 0, 0, 7); ctx.fill();
  // eyes + nose
  ctx.fillStyle = '#1a1220'; ctx.beginPath(); ctx.arc(f * r * .12 - r * .22, -r * .12, r * .08, 0, 7); ctx.arc(f * r * .12 + r * .22, -r * .12, r * .08, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff8fb0'; ctx.beginPath(); ctx.ellipse(f * r * .3, r * .08, r * .2, r * .14, 0, 0, 7); ctx.fill();
  // hard hat + lamp
  ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.ellipse(0, -r * .48, r * .72, r * .5, 0, Math.PI, 0); ctx.fill();
  ctx.fillRect(-r * .9, -r * .5, r * 1.8, r * .14);
  ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(f * r * .25, -r * .72, r * .14, 0, 7); ctx.fill();
  ctx.restore();
  // lamp glow
  const gx = cx + f * r * .25, gy = base - r - cs * .04 - r * .72;
  const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, cs * 1.4);
  gr.addColorStop(0, 'rgba(255,240,190,.16)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy, cs * 1.4, 0, 7); ctx.fill();
}

function burst(x, y, col, n) {
  for (let i = 0; i < n; i++) particles.push({ x: x + .5 + (Math.random() - .5) * .7, y: y + .5 + (Math.random() - .5) * .7, vx: (Math.random() - .5) * 7, vy: -Math.random() * 7, life: .45 + Math.random() * .45, col, s: Math.max(2, cs * (.07 + Math.random() * .09)) });
}
function floatText(x, y, text, col) { floats.push({ x: x + .5, y: y + .3, text, col, life: 1.3 }); }

// ---------- HUD + tray ----------
const tray = $('tray');
tray.innerHTML = R.BOMB_ORDER.map((k, i) => `<button class="bomb" role="radio" data-b="${k}" aria-label="${R.BOMBS[k].name}"><span class="k">${i + 1}</span><span class="n" id="n-${k}">0</span>${BOMB_SVG[k]}<span>${R.BOMBS[k].name.split(' ')[0]}</span></button>`).join('');
tray.querySelectorAll('.bomb').forEach(b => b.addEventListener('click', () => { pick(b.dataset.b); }));
function pick(k) { if (!g || !g.hand[k]) { sfx('deny'); return; } sel = k; updateUI(); sfx('pick'); cv.focus({ preventScroll: true }); }
$('help-bombs').innerHTML = R.BOMB_ORDER.map(k => `<li><span class="sw sw-bomb">${BOMB_SVG[k]}</span><div><b>${R.BOMBS[k].name}:</b> ${R.BOMBS[k].blurb}.</div></li>`).join('');

function updateUI() {
  const total = R.bombsLeft(g);
  $('bombs-num').textContent = total;
  $('pips').innerHTML = R.BOMB_ORDER.flatMap(k => Array(Math.min(g.hand[k], 40)).fill(`<i class="k-${k}"></i>`)).join('');
  $('depth-num').textContent = g.depth;
  $('stratum').textContent = R.STRATA[R.stratumAt(view.py)].name;
  for (const k of R.BOMB_ORDER) {
    const b = tray.querySelector(`[data-b="${k}"]`);
    $('n-' + k).textContent = g.hand[k]; b.disabled = !g.hand[k] || g.over; b.setAttribute('aria-checked', k === sel && g.hand[k] > 0);
  }
  const d = $('btn-drop');
  d.disabled = g.over || !g.hand[sel];
  $('drop-label').textContent = g.over ? 'Run over' : g.hand[sel] ? 'Drop ' + R.BOMBS[sel].name : 'No bombs';
  document.querySelector('[data-act="L"]').disabled = g.over || !R.canWalk(g, 'L');
  document.querySelector('[data-act="R"]').disabled = g.over || !R.canWalk(g, 'R');
}
let toastT;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1800); }

// ---------- input ----------
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); walk('L'); }
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); walk('R'); }
  else if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S' || k === 'Enter') { e.preventDefault(); if (!e.repeat) drop(); }
  else if (k >= '1' && k <= '6') pick(R.BOMB_ORDER[+k - 1]);
});
document.querySelectorAll('.pad-btn').forEach(b => b.addEventListener('click', () => {
  const a = b.dataset.act; if (a === 'drop') drop(); else walk(a); cv.focus({ preventScroll: true });
}));
let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.offsetX, y: e.offsetY }; cv.focus({ preventScroll: true }); });
cv.addEventListener('pointerup', e => {
  if (!down || !g) return; const dx = e.offsetX - down.x, dy = e.offsetY - down.y; down = null;
  if (Math.hypot(dx, dy) > 24) { if (dy > Math.abs(dx)) drop(); else if (Math.abs(dx) > Math.abs(dy)) walk(dx < 0 ? 'L' : 'R'); return; }
  const cx = (e.offsetX - ox) / cs, cy = e.offsetY / cs + vis.cam;
  const ddx = cx - (g.px + .5), ddy = cy - (g.py + .5);
  if (ddy > .5 && Math.abs(ddx) < 1.5) drop(); else if (Math.abs(ddx) > .5) walk(ddx < 0 ? 'L' : 'R');
});

// ---------- sound ----------
let ac = null, soundOn = LS.get('sound', true);
const sbtn = $('btn-sound');
function syncSound() { sbtn.setAttribute('aria-pressed', soundOn); sbtn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off'); }
syncSound();
sbtn.onclick = () => { soundOn = !soundOn; LS.set('sound', soundOn); syncSound(); };
function tone(f, dur, type = 'square', vol = .08, slide = 0, delay = 0) {
  const t0 = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
  gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(.001, t0 + dur);
  o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + dur + .02);
}
function noise(dur, vol = .12, freq = 1200, delay = 0) {
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  f.type = 'lowpass'; f.frequency.value = freq; gn.gain.value = vol; s.buffer = buf; s.connect(f).connect(gn).connect(ac.destination); s.start(ac.currentTime + delay);
}
function sfx(kind, n = 1, gas = false) {
  if (!soundOn) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { return; }
  if (kind === 'toss') { tone(500, .12, 'sine', .05, 1.6); noise(FUSE + .1, .04, 6000, TOSS); }
  else if (kind === 'boom') { const v = Math.min(.5, .22 + n * .01); noise(.6, v, gas ? 900 : 420); tone(gas ? 120 : 75, .45, 'sine', v * .8, .4); }
  else if (kind === 'nuke') { noise(2.2, .5, 300); noise(.4, .35, 4000); tone(55, 1.8, 'sine', .45, .35); tone(110, 1.2, 'sawtooth', .08, .3, .05); }
  else if (kind === 'loot') { tone(660, .08, 'triangle', .07); tone(990, .12, 'triangle', .07, 1, .07); }
  else if (kind === 'fall') { tone(420, .2, 'sine', .04, .45); }
  else if (kind === 'deny') { tone(150, .12, 'square', .05); }
  else if (kind === 'step') { tone(260, .04, 'triangle', .03); }
  else if (kind === 'pick') { tone(880, .05, 'triangle', .04); }
}

// ---------- stats ----------
function recordDaily() {
  const st = LS.get('stats', { played: 0, best: 0, streak: 0, maxStreak: 0, last: '', hist: {} });
  if (st.hist[TODAY] != null) return;
  const y = new Date(TODAY + 'T12:00:00'); y.setDate(y.getDate() - 1);
  st.streak = st.last === dayKey(y) ? st.streak + 1 : 1; st.maxStreak = Math.max(st.maxStreak, st.streak);
  st.played++; st.best = Math.max(st.best, g.depth); st.last = TODAY; st.hist[TODAY] = g.depth;
  LS.set('stats', st);
}

// ---------- end screen ----------
function stripHTML(depth) {
  const parts = [];
  for (let i = 0; i < R.STRATA.length; i++) {
    const a = R.STRATA[i].from, b = R.STRATA[i + 1] ? R.STRATA[i + 1].from : Infinity;
    if (depth <= a) break; parts.push(`<i style="flex:${Math.min(depth, b) - a};background:${STRATA_LOOK[i].dirt}"></i>`);
  }
  return parts.join('') || '<i style="flex:1;background:#46344f"></i>';
}
function showEnd() {
  if (!g.over || seq) return;
  const d = $('dlg-end');
  $('end-over').textContent = (mode === 'daily' ? `Daily #${DAY_NUM} · ` : 'Practice · ') + 'Out of bombs';
  $('end-depth').textContent = g.depth;
  $('end-sub').textContent = 'You blasted down to ' + R.STRATA[R.stratumAt(g.depth)].name + '.';
  $('end-strip').innerHTML = stripHTML(g.depth);
  $('end-stats').innerHTML = `<div><b>${g.thrown}</b><span>Bombs used</span></div><div><b>${g.crates}</b><span>Crates</span></div><div><b>${g.chains}</b><span>Gas chains</span></div>`;
  $('btn-share').hidden = mode !== 'daily';
  $('btn-again').textContent = mode === 'daily' ? 'Practice run' : 'Run again';
  $('end-next').textContent = mode === 'daily' ? nextText() : "Practice runs don't count toward the board.";
  if (mode === 'daily') renderBoard($('end-board'), true); else $('end-board').innerHTML = '';
  if (!d.open) d.showModal();
}
function nextText() {
  const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  return `Next dig site in ${Math.floor(m / 36e5)}h ${Math.floor(m / 6e4) % 60}m`;
}
$('btn-again').onclick = () => { $('dlg-end').close(); startPractice(); };
$('btn-share').onclick = async () => {
  const em = []; for (let m = 0; m < Math.max(g.depth, 1); m += 20) em.push(STRATA_LOOK[R.stratumAt(m)].emoji);
  const url = location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
  const text = `Boomhole #${DAY_NUM} 💣 ${g.depth}m${saved && saved.log.includes('n') ? ' ☢️' : ''}\n${em.slice(0, 16).join('')}\n💥${g.thrown} 📦${g.crates} ⛓️${g.chains}\n${url}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Result copied'); }
  } catch {}
};

// ---------- leaderboard ----------
const LB_ON = !!(SUPABASE_URL && SUPABASE_KEY);
const PLAYER = LS.get('player', null) || (() => { const id = crypto.randomUUID(); LS.set('player', id); return id; })();
// new-style publishable keys (sb_...) go only in the apikey header; old anon JWTs also as a bearer token
const H = { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SUPABASE_KEY }) };
async function lbTop(day) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/boomhole_scores?day=eq.${day}&select=name,depth,moves&order=depth.desc,moves.asc,created_at.asc&limit=50`, { headers: H });
  if (!r.ok) throw new Error('board ' + r.status); return r.json();
}
async function lbRank(day, depth, moves) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/boomhole_scores?day=eq.${day}&or=(depth.gt.${depth},and(depth.eq.${depth},moves.lt.${moves}))&select=day`, { headers: { ...H, Prefer: 'count=exact', Range: '0-0' } });
  const m = (r.headers.get('content-range') || '').match(/\/(\d+)/); return m ? +m[1] + 1 : null;
}
async function lbSubmit(name) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/boomhole_scores`, {
    method: 'POST', headers: { ...H, 'content-type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ day: TODAY, player_id: PLAYER, name, depth: g.depth, moves: g.moves, log: g.log }),
  });
  if (r.ok || r.status === 409) return true;
  throw Object.assign(new Error('submit ' + r.status), { status: r.status });
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function renderBoard(el, fromEnd) {
  const done = saved && saved.over;
  if (!LB_ON) { el.innerHTML = `<p class="lb-note">The global board is coming soon. ${done ? `Your run today: <b>${saved.depth ?? 0} m</b>.` : "Finish today's run to set your score."}</p>`; return; }
  const mine = saved && saved.submitted;
  const form = fromEnd && done && !mine && mode === 'daily'
    ? `<form class="name-form" id="name-form"><input id="name-in" maxlength="16" placeholder="Your name for the board" autocomplete="nickname" value="${esc(LS.get('name', ''))}" required><button>Post</button></form>` : '';
  el.innerHTML = `<p class="lb-note">Loading today's board…</p>${form}`; wireForm(el);
  try {
    const rows = await lbTop(TODAY), me = mine ? saved.submitted : null;
    const meIdx = me ? rows.findIndex(r => r.name === me.name && r.depth === me.depth && r.moves === me.moves) : -1;
    let html = rows.length ? '<ol class="lb">' + rows.slice(0, 20).map((r, i) =>
      `<li class="${i === meIdx ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="dp">${r.depth} m</span></li>`).join('') + '</ol>'
      : '<p class="lb-note">No one has posted a run yet today. Be the first.</p>';
    if (me && (meIdx < 0 || meIdx >= 20)) {
      const rk = await lbRank(TODAY, me.depth, me.moves).catch(() => null);
      html += `<ol class="lb" style="margin-top:6px"><li class="me"><span class="rk">${rk ?? '–'}</span><span class="nm">${esc(me.name)} (you)</span><span class="dp">${me.depth} m</span></li></ol>`;
    }
    el.innerHTML = html + form; wireForm(el);
  } catch { el.innerHTML = `<p class="lb-note">Couldn't reach the board right now.</p>${form}`; wireForm(el); }
}
function wireForm(el) {
  const f = el.querySelector('#name-form'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const name = $('name-in').value.trim().replace(/\s+/g, ' ').slice(0, 16); if (!name) return;
    f.querySelector('button').disabled = true;
    const day = R.replay(DAILY_SEED, saved.log);
    try {
      const keep = g; g = day; await lbSubmit(name); g = keep; LS.set('name', name);
      saved.submitted = { name, depth: day.depth, moves: day.moves }; LS.set('day:' + TODAY, saved);
      toast('Posted to the board'); renderBoard(el, true);
    } catch (e) { toast(e && (e.status === 401 || e.status === 403) ? "That name isn't allowed. Try another." : "Couldn't post. Try again."); f.querySelector('button').disabled = false; }
  };
}
function renderMyStats() {
  const st = LS.get('stats', { played: 0, best: 0, streak: 0, maxStreak: 0, hist: {} });
  const y = new Date(); y.setDate(y.getDate() - 1);
  const streak = st.last === TODAY || st.last === dayKey(y) ? st.streak : 0;
  $('my-stats').innerHTML = `<div><b>${st.played}</b><span>Runs</span></div><div><b>${st.best}</b><span>Best m</span></div><div><b>${streak}</b><span>Streak</span></div><div><b>${st.maxStreak}</b><span>Max streak</span></div>`;
}
$('btn-board').onclick = () => { renderBoard($('board-list'), saved && saved.over); renderMyStats(); $('dlg-board').showModal(); };

// ---------- wiring ----------
function syncModeBtn() {
  const b = $('btn-practice');
  b.textContent = mode === 'daily' ? '∞' : '☀';
  b.title = mode === 'daily' ? "Practice run (doesn't count)" : "Back to today's daily";
  b.setAttribute('aria-label', b.title);
}
$('btn-help').onclick = () => $('dlg-help').showModal();
$('btn-practice').onclick = () => { if (mode === 'practice') startDaily(); else startPractice(); };
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => cv.focus({ preventScroll: true })));

startDaily();
resize();
requestAnimationFrame(frame);
if (!LS.get('seenHelp', false)) { LS.set('seenHelp', true); $('dlg-help').showModal(); }
else cv.focus({ preventScroll: true });
