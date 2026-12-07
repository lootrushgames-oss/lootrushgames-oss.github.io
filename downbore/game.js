import * as R from './rules.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const $ = id => document.getElementById(id);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('downbore:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('downbore:' + k, JSON.stringify(v)); } catch {} },
};

// ---------- day ----------
const pad2 = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TODAY = dayKey();
const DAY_NUM = Math.round((new Date(TODAY + 'T12:00:00') - new Date('2026-12-06T12:00:00')) / 864e5) + 1;
const DAILY_SEED = 'downbore:' + TODAY;

// ---------- look ----------
const COLOURS = [null, '#f2a93b', '#2bb3a3', '#e8566c', '#8a6cf0', '#9ccc3c'];
const STRATA_LOOK = [ // dug-out space, bedrock, bedrock light, share emoji
  { bg: '#3a2a1f', rock: '#6b5a4a', rockHi: '#857260', emoji: '🟫' },
  { bg: '#46281f', rock: '#7d5443', rockHi: '#986a56', emoji: '🟧' },
  { bg: '#212329', rock: '#4c4f58', rockHi: '#62666f', emoji: '⬛' },
  { bg: '#1e1832', rock: '#4b4370', rockHi: '#62598c', emoji: '🟪' },
  { bg: '#2e1410', rock: '#5c2b22', rockHi: '#7a3a2c', emoji: '🟥' },
];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
function lookAt(row) { // blends between strata over 8 rows
  const i = R.stratumAt(row), s = STRATA_LOOK[i], n = STRATA_LOOK[i + 1];
  if (!n) return s;
  const edge = R.STRATA[i + 1].from, t = Math.max(0, Math.min(1, (row - (edge - 8)) / 8));
  return t <= 0 ? s : { bg: mix(s.bg, n.bg, t), rock: mix(s.rock, n.rock, t), rockHi: mix(s.rockHi, n.rockHi, t) };
}

// ---------- state ----------
let mode = 'daily', g, saved, groups = {}, hoverDir = null, facing = 'D', lastMoveAt = 0, endShown = false;
const vis = { x: 3, y: 0, cam: -2, shake: 0 };
let particles = [], floats = [], drops = [], boulderOff = new Map();

function startDaily() {
  mode = 'daily'; endShown = false;
  saved = LS.get('day:' + TODAY, { log: '', over: false, submitted: false });
  g = R.replay(DAILY_SEED, saved.log);
  if (saved.over && !g.over) R.endRun(g);
  resetVisuals(); updateUI();
  $('mode-tag').textContent = 'Daily #' + DAY_NUM; $('mode-tag').classList.remove('practice');
  if (g.over) setTimeout(showEnd, 400);
}
function startPractice() {
  mode = 'practice'; endShown = false;
  g = R.newGame('practice:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  resetVisuals(); updateUI();
  $('mode-tag').textContent = 'Practice'; $('mode-tag').classList.add('practice');
  toast(saved && saved.over ? 'Practice dig: just for fun' : 'Practice dig: today\'s daily is still waiting');
}
function resetVisuals() {
  vis.x = g.px; vis.y = g.py; vis.cam = g.py - 3; particles = []; floats = []; drops = []; boulderOff.clear(); facing = 'D';
  refreshGroups();
}
function refreshGroups() {
  groups = {};
  for (const d of 'LRD') {
    const dx = d === 'L' ? -1 : d === 'R' ? 1 : 0, dy = d === 'D' ? 1 : 0, x = g.px + dx, y = g.py + dy;
    if (x < 0 || x >= R.W) continue;
    const c = R.cell(g, x, y);
    if (c === R.EMPTY) continue;
    groups[d] = { cells: R.groupAt(g, x, y), cost: R.costOf(g, d), ok: R.canMove(g, d), kind: c };
  }
}

// ---------- moves ----------
function act(dir) {
  if (!g || g.over) { if (g && g.over) showEnd(); return; }
  if (!R.canMove(g, dir)) {
    const c = R.costOf(g, dir);
    if (c !== Infinity && c > g.fuel) { toast(`Needs ${c} fuel`); sfx('deny'); }
    return;
  }
  facing = dir;
  const beforeFuel = g.fuel;
  const ev = R.move(g, dir);
  lastMoveAt = performance.now();
  playEvents(ev, beforeFuel);
  if (mode === 'daily') { saved.log = g.log; saved.over = g.over; saved.depth = g.depth; LS.set('day:' + TODAY, saved); }
  refreshGroups(); updateUI();
  if (g.over) onOver();
}

function playEvents(ev) {
  let sounded = false;
  for (const e of ev) {
    if (e.t === 'shatter') {
      for (const [x, y] of e.cells) burst(x, y, COLOURS[e.colour], 5);
      sfx('shatter', e.cells.length); sounded = true;
      if (e.cells.length >= 8) floatText(e.cells[0][0], e.cells[0][1], `${e.cells.length} blocks!`, '#fff4e6');
    } else if (e.t === 'break') {
      const [x, y] = e.cells[0]; burst(x, y, e.kind === R.HARD ? lookAt(y).rockHi : '#a8957f', 9);
      sfx(e.kind === R.HARD ? 'hard' : 'drill'); sounded = true; if (e.kind === R.HARD) vis.shake = Math.max(vis.shake, 3);
    } else if (e.t === 'fuel') {
      for (const [x, y] of e.cells) { burst(x, y, '#c6f24e', 10); }
      floatText(e.cells[0][0], e.cells[0][1], '+' + e.gain + ' fuel', '#c6f24e'); sfx('fuel');
    } else if (e.t === 'fall') {
      if (e.to - e.from >= 2) sfx('fall');
    } else if (e.t === 'boulder') {
      boulderOff.set(e.x + ',' + e.to, { off: e.to - e.from, v: 0 });
    } else if (e.t === 'crush') {
      drops.push({ x: e.x, y: e.from, ty: e.to - 1, v: 0, cost: e.cost });
    }
  }
  if (!sounded) sfx('step');
}

function onOver() {
  if (mode === 'daily') recordDaily();
  setTimeout(showEnd, 900);
}

// ---------- canvas ----------
const cv = $('board'), ctx = cv.getContext('2d');
let cw = 0, ch = 0, cs = 40, ox = 0, rowsVis = 10, dpr = 1;
function resize() {
  const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
  cw = r.width; ch = r.height; cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  cs = Math.floor(Math.min(cw / R.W, ch / 9.5)); ox = Math.floor((cw - cs * R.W) / 2); rowsVis = ch / cs;
}
new ResizeObserver(resize).observe(cv);

let lastT = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  if (g) { step(dt); draw(t); }
  requestAnimationFrame(frame);
}

function step(dt) {
  vis.x += (g.px - vis.x) * Math.min(1, dt * 18);
  const dy = g.py - vis.y;
  if (dy > 0) vis.y = Math.min(g.py, vis.y + Math.max(dy * 14, 9) * dt); else vis.y += dy * Math.min(1, dt * 18);
  const camT = vis.y - rowsVis * 0.36;
  vis.cam += (camT - vis.cam) * Math.min(1, dt * 7);
  if (camT - vis.cam > R.KEEP_ABOVE - rowsVis) vis.cam = camT - (R.KEEP_ABOVE - rowsVis);
  vis.shake = Math.max(0, vis.shake - dt * 30);
  for (const [k, b] of boulderOff) { b.v += 40 * dt; b.off -= b.v * dt; if (b.off <= 0) boulderOff.delete(k); }
  for (const d of drops) {
    d.v += 40 * dt; d.y += d.v * dt;
    if (d.y >= d.ty) { d.done = true; burst(d.x, d.ty + 1, '#a8957f', 14); vis.shake = 9; floatText(d.x, d.ty + 1, '-' + d.cost + ' fuel', '#ff5a4e'); sfx('crush'); }
  }
  drops = drops.filter(d => !d.done);
  for (const p of particles) { p.vy += 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  particles = particles.filter(p => p.life > 0);
  for (const f of floats) { f.y -= 1.1 * dt; f.life -= dt; }
  floats = floats.filter(f => f.life > 0);
}

const SX = x => ox + x * cs, SY = y => (y - vis.cam) * cs;

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = vis.shake ? [(Math.random() - .5) * vis.shake, (Math.random() - .5) * vis.shake] : [0, 0];
  ctx.translate(sh[0], sh[1]);
  ctx.fillStyle = '#0f0a07'; ctx.fillRect(-10, -10, cw + 20, ch + 20);
  const y0 = Math.floor(vis.cam) - 1, y1 = Math.ceil(vis.cam + rowsVis) + 1;

  // sky above the surface
  if (y0 <= 0) {
    const sky = ctx.createLinearGradient(0, SY(-4), 0, SY(1));
    sky.addColorStop(0, '#ffcf8a'); sky.addColorStop(1, '#ff9a5a');
    ctx.fillStyle = sky; ctx.fillRect(0, SY(-10), cw, SY(1) - SY(-10));
    ctx.fillStyle = '#e0742e'; // distant ridge
    ctx.beginPath(); ctx.moveTo(0, SY(1));
    for (let i = 0; i <= 14; i++) ctx.lineTo(cw * i / 14, SY(0.35 + 0.35 * Math.sin(i * 1.7) * Math.cos(i * .6)));
    ctx.lineTo(cw, SY(1)); ctx.fill();
  }

  for (let y = Math.max(1, y0); y <= y1; y++) {
    const L = lookAt(y);
    ctx.fillStyle = L.bg; ctx.fillRect(SX(0), SY(y), cs * R.W, cs + 1);
    // side walls when the board is narrower than the canvas
    if (ox > 0) { ctx.fillStyle = L.rock; ctx.fillRect(0, SY(y), ox, cs + 1); ctx.fillRect(SX(R.W), SY(y), ox + 2, cs + 1); }
  }
  if (y0 <= 1) { ctx.fillStyle = '#5c8a2e'; ctx.fillRect(0, SY(1) - cs * 0.12, cw, cs * 0.16); }

  for (let y = Math.max(1, y0, g.py - R.KEEP_ABOVE); y <= y1; y++) for (let x = 0; x < R.W; x++) drawCell(x, y, R.cell(g, x, y), t);

  drawTargets(t);
  for (const d of drops) drawBoulder(d.x, d.y);
  drawBot(t);

  for (const p of particles) { ctx.globalAlpha = Math.min(1, p.life * 3); ctx.fillStyle = p.col; ctx.fillRect(SX(p.x) - p.s / 2, SY(p.y) - p.s / 2, p.s, p.s); }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.font = `800 ${Math.round(cs * 0.36)}px "Bricolage Grotesque", sans-serif`;
  for (const f of floats) {
    ctx.globalAlpha = Math.min(1, f.life * 2.5);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,10,7,.85)'; ctx.strokeText(f.text, SX(f.x), SY(f.y));
    ctx.fillStyle = f.col; ctx.fillText(f.text, SX(f.x), SY(f.y));
  }
  ctx.globalAlpha = 1;
}

function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function drawCell(x, y, c, t) {
  if (c === R.EMPTY) return;
  const px = SX(x), py = SY(y), L = lookAt(y);
  if (R.isColour(c)) {
    const same = (ax, ay) => R.cell(g, ax, ay) === c;
    const g2 = Math.max(1.5, cs * 0.05);
    const l = same(x - 1, y) ? 0 : g2, r = same(x + 1, y) ? 0 : g2, u = same(x, y - 1) ? 0 : g2, d = same(x, y + 1) ? 0 : g2;
    ctx.fillStyle = COLOURS[c]; ctx.fillRect(px + l, py + u, cs - l - r, cs - u - d);
    if (u) { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(px + l, py + u, cs - l - r, cs * 0.1); }
    if (d) { ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(px + l, py + cs - d - cs * 0.12, cs - l - r, cs * 0.12); }
    drawGlyph(c, px + cs / 2, py + cs / 2, cs * 0.13);
  } else if (c === R.HARD) {
    const i = cs * 0.04;
    ctx.fillStyle = L.rock; rr(px + i, py + i, cs - 2 * i, cs - 2 * i, cs * 0.12); ctx.fill();
    ctx.strokeStyle = L.rockHi; ctx.lineWidth = Math.max(1.5, cs * 0.05); ctx.lineCap = 'round';
    const h = ((x * 7 + y * 13) % 5) / 5;
    ctx.beginPath();
    ctx.moveTo(px + cs * (0.2 + h * 0.2), py + cs * 0.25); ctx.lineTo(px + cs * 0.45, py + cs * 0.5); ctx.lineTo(px + cs * 0.35, py + cs * 0.78);
    ctx.moveTo(px + cs * 0.45, py + cs * 0.5); ctx.lineTo(px + cs * (0.75 - h * 0.1), py + cs * 0.42);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px + i, py + cs - i - cs * 0.1, cs - 2 * i, cs * 0.1);
  } else if (c === R.FUEL) {
    const cx = px + cs / 2, cy = py + cs / 2, pulse = 0.6 + 0.4 * Math.sin(t / 260 + x + y);
    ctx.fillStyle = `rgba(198,242,78,${0.12 + 0.12 * pulse})`; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.48, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a3a22'; rr(px + cs * 0.24, py + cs * 0.14, cs * 0.52, cs * 0.72, cs * 0.12); ctx.fill();
    ctx.fillStyle = '#c6f24e'; rr(px + cs * 0.31, py + cs * 0.24, cs * 0.38, cs * 0.52, cs * 0.08); ctx.fill();
    ctx.fillStyle = '#2a3a22'; ctx.beginPath(); // bolt
    ctx.moveTo(cx + cs * 0.05, cy - cs * 0.2); ctx.lineTo(cx - cs * 0.1, cy + cs * 0.03); ctx.lineTo(cx, cy + cs * 0.03);
    ctx.lineTo(cx - cs * 0.05, cy + cs * 0.2); ctx.lineTo(cx + cs * 0.1, cy - cs * 0.03); ctx.lineTo(cx, cy - cs * 0.03); ctx.fill();
  } else if (c === R.BOULDER) {
    const b = boulderOff.get(x + ',' + y);
    drawBoulder(x, y - (b ? b.off : 0));
  }
}

function drawBoulder(x, y) {
  const cx = SX(x) + cs / 2, cy = SY(y) + cs / 2, r = cs * 0.44;
  const gr = ctx.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r);
  gr.addColorStop(0, '#c4b4a0'); gr.addColorStop(1, '#6d5d4e');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,28,20,.55)'; ctx.lineWidth = Math.max(1.5, cs * 0.045); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - r * .1, cy - r * .7); ctx.lineTo(cx + r * .1, cy - r * .15); ctx.lineTo(cx - r * .15, cy + r * .3); ctx.stroke();
  // warning marks so loose rock reads as a hazard
  ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.arc(cx + r * .45, cy + r * .35, r * .14, 0, 7); ctx.fill();
}

const GLYPHS = {
  1: (x, y, s) => { ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); },
  2: (x, y, s) => { ctx.beginPath(); ctx.moveTo(x, y - s * 1.15); ctx.lineTo(x + s * 1.1, y + s * .8); ctx.lineTo(x - s * 1.1, y + s * .8); ctx.fill(); },
  3: (x, y, s) => { ctx.fillRect(x - s * .9, y - s * .9, s * 1.8, s * 1.8); },
  4: (x, y, s) => { ctx.beginPath(); ctx.moveTo(x, y - s * 1.2); ctx.lineTo(x + s * 1.2, y); ctx.lineTo(x, y + s * 1.2); ctx.lineTo(x - s * 1.2, y); ctx.fill(); },
  5: (x, y, s) => { ctx.lineWidth = s * .7; ctx.beginPath(); ctx.arc(x, y, s * .85, 0, 7); ctx.stroke(); },
};
function drawGlyph(c, x, y, s) { ctx.fillStyle = ctx.strokeStyle = 'rgba(30,18,10,.35)'; GLYPHS[c](x, y, s); }

function drawTargets(t) {
  if (g.over) return;
  for (const d in groups) {
    const G = groups[d], hot = d === hoverDir;
    if (!G.ok && !hot) continue;
    const set = new Set(G.cells.map(([x, y]) => x + ',' + y));
    ctx.fillStyle = G.ok ? `rgba(255,255,255,${hot ? 0.3 : 0.1 + 0.04 * Math.sin(t / 200)})` : 'rgba(255,90,78,.25)';
    for (const [x, y] of G.cells) ctx.fillRect(SX(x), SY(y), cs, cs);
    ctx.strokeStyle = G.ok ? (hot ? '#fff' : 'rgba(255,255,255,.55)') : '#ff5a4e'; ctx.lineWidth = hot ? 3 : 2;
    ctx.beginPath();
    for (const [x, y] of G.cells) {
      const X = SX(x), Y = SY(y);
      if (!set.has(x + ',' + (y - 1))) { ctx.moveTo(X, Y); ctx.lineTo(X + cs, Y); }
      if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(X, Y + cs); ctx.lineTo(X + cs, Y + cs); }
      if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(X, Y); ctx.lineTo(X, Y + cs); }
      if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(X + cs, Y); ctx.lineTo(X + cs, Y + cs); }
    }
    ctx.stroke();
    if (hot && G.cells.length > 1) {
      const [x, y] = G.cells[0]; ctx.font = `800 ${Math.round(cs * .3)}px "Bricolage Grotesque", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff'; ctx.fillText('×' + G.cells.length, SX(x) + cs / 2, SY(y) + cs * 0.62);
    }
  }
}

// The driller: an original round drill-bot with a single lens and side treads.
function drawBot(t) {
  const cx = SX(vis.x) + cs / 2, cy = SY(vis.y) + cs / 2, r = cs * 0.3;
  const busy = t - lastMoveAt < 260, spin = busy ? t / 30 : 0;
  ctx.save(); ctx.translate(cx, cy);
  const ang = facing === 'L' ? Math.PI / 2 : facing === 'R' ? -Math.PI / 2 : 0;
  // drill bit
  ctx.save(); ctx.rotate(ang);
  ctx.fillStyle = '#d7dde3'; ctx.beginPath(); ctx.moveTo(-r * .62, r * .55); ctx.lineTo(r * .62, r * .55); ctx.lineTo(0, r * 1.65); ctx.fill();
  ctx.strokeStyle = '#7d8790'; ctx.lineWidth = Math.max(1.5, cs * 0.04);
  for (let i = 0; i < 3; i++) { const k = ((i / 3 + spin * 0.05) % 1); const yy = r * (.65 + k * .9), w = r * .62 * (1 - k * .9); ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy + r * .12); ctx.stroke(); }
  ctx.restore();
  // treads
  ctx.fillStyle = '#2a211b'; rr(-r * 1.08, -r * .55, r * .38, r * 1.15, r * .15); ctx.fill(); rr(r * .7, -r * .55, r * .38, r * 1.15, r * .15); ctx.fill();
  // body
  ctx.fillStyle = '#ff8a1f'; ctx.beginPath(); ctx.arc(0, 0, r * .95, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(-r * .3, -r * .35, r * .35, 0, 7); ctx.fill();
  ctx.fillStyle = '#c95f0c'; ctx.fillRect(-r * .95, r * .2, r * 1.9, r * .16);
  // lens, looks the way it's drilling
  const lx = facing === 'L' ? -r * .25 : facing === 'R' ? r * .25 : 0, ly = facing === 'D' ? r * .05 : -r * .12;
  ctx.fillStyle = '#1d130c'; ctx.beginPath(); ctx.arc(lx, ly - r * .1, r * .42, 0, 7); ctx.fill();
  ctx.fillStyle = g.fuel <= 5 ? '#ff5a4e' : '#7ef0e0'; ctx.beginPath(); ctx.arc(lx, ly - r * .1, r * .2, 0, 7); ctx.fill();
  // antenna
  ctx.strokeStyle = '#1d130c'; ctx.lineWidth = Math.max(1.5, cs * .04); ctx.beginPath(); ctx.moveTo(r * .3, -r * .85); ctx.lineTo(r * .5, -r * 1.3); ctx.stroke();
  ctx.fillStyle = g.fuel <= 5 && Math.sin(t / 120) > 0 ? '#ff5a4e' : '#ffd35a'; ctx.beginPath(); ctx.arc(r * .5, -r * 1.3, r * .14, 0, 7); ctx.fill();
  ctx.restore();
}

function burst(x, y, col, n) {
  for (let i = 0; i < n; i++) particles.push({ x: x + .5 + (Math.random() - .5) * .6, y: y + .5 + (Math.random() - .5) * .6, vx: (Math.random() - .5) * 5, vy: -Math.random() * 5, life: .4 + Math.random() * .4, col, s: Math.max(2, cs * (.06 + Math.random() * .08)) });
}
function floatText(x, y, text, col) { floats.push({ x: x + .5, y: y + .2, text, col, life: 1.1 }); }

// ---------- HUD ----------
function updateUI() {
  $('fuel-num').textContent = g.fuel;
  const bar = $('fuel-bar'); bar.style.width = Math.min(100, g.fuel / 60 * 100) + '%'; bar.classList.toggle('low', g.fuel <= 5);
  $('depth-num').textContent = g.depth;
  $('stratum').textContent = R.STRATA[R.stratumAt(g.py)].name;
  for (const d of 'LRD') {
    const b = document.querySelector(`.pad-btn[data-dir="${d}"]`), c = R.costOf(g, d);
    b.disabled = g.over || !R.canMove(g, d);
    $('cost-' + d).textContent = c === Infinity ? '' : c === 0 ? 'free' : c + ' fuel';
  }
}
let toastT;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1800); }

// ---------- input ----------
const KEYS = { ArrowLeft: 'L', a: 'L', A: 'L', ArrowRight: 'R', d: 'R', D: 'R', ArrowDown: 'D', s: 'D', S: 'D', ' ': 'D' };
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  const d = KEYS[e.key]; if (!d) return;
  e.preventDefault(); if (e.repeat && groups[d] && groups[d].cost > 0) return;
  act(d);
});
document.querySelectorAll('.pad-btn').forEach(b => b.addEventListener('click', () => { act(b.dataset.dir); cv.focus({ preventScroll: true }); }));

function dirFromPoint(px, py) {
  const cx = (px - ox) / cs, cy = py / cs + vis.cam;
  const dx = cx - (g.px + .5), dy = cy - (g.py + .5);
  if (dy > .5 && dy >= Math.abs(dx) * 0.8) return 'D';
  if (Math.abs(dx) > .5 && dy > -1.2) return dx < 0 ? 'L' : 'R';
  return null;
}
let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.offsetX, y: e.offsetY, t: performance.now() }; cv.focus({ preventScroll: true }); });
cv.addEventListener('pointerup', e => {
  if (!down) return; const dx = e.offsetX - down.x, dy = e.offsetY - down.y; down = null;
  if (Math.hypot(dx, dy) > 24) { if (dy > Math.abs(dx)) act('D'); else if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'L' : 'R'); }
  else { const d = dirFromPoint(e.offsetX, e.offsetY); if (d) act(d); }
});
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && g) hoverDir = dirFromPoint(e.offsetX, e.offsetY); });
cv.addEventListener('pointerleave', () => { hoverDir = null; });
for (const d of 'LRD') {
  const b = document.querySelector(`.pad-btn[data-dir="${d}"]`);
  b.addEventListener('pointerenter', () => hoverDir = d); b.addEventListener('pointerleave', () => hoverDir = null);
}

// ---------- sound ----------
let ac = null, soundOn = LS.get('sound', true);
const sbtn = $('btn-sound');
function syncSound() { sbtn.setAttribute('aria-pressed', soundOn); sbtn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off'); }
syncSound();
sbtn.onclick = () => { soundOn = !soundOn; LS.set('sound', soundOn); syncSound(); };
function tone(f, dur, type = 'square', vol = .08, slide = 0, delay = 0) {
  const t0 = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
  gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(gn).connect(ac.destination); o.start(t0); o.stop(t0 + dur + .02);
}
function noise(dur, vol = .12, freq = 1200) {
  const n = ac.sampleRate * dur, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  f.type = 'lowpass'; f.frequency.value = freq; gn.gain.value = vol; s.buffer = buf; s.connect(f).connect(gn).connect(ac.destination); s.start();
}
function sfx(kind, n = 1) {
  if (!soundOn) return;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { return; }
  if (kind === 'shatter') { noise(.12, .1, 2400); tone(220 + Math.min(n, 20) * 22, .12, 'triangle', .07, 1.6); if (n >= 8) tone(660, .18, 'triangle', .05, 1.5, .08); }
  else if (kind === 'hard') { noise(.22, .16, 700); tone(90, .2, 'square', .05, .6); }
  else if (kind === 'drill') { noise(.1, .1, 1500); }
  else if (kind === 'fuel') { tone(520, .09, 'triangle', .07); tone(780, .12, 'triangle', .07, 1, .07); tone(1040, .14, 'triangle', .06, 1, .14); }
  else if (kind === 'crush') { noise(.35, .25, 500); tone(70, .3, 'sine', .2, .5); }
  else if (kind === 'fall') { tone(500, .18, 'sine', .04, .5); }
  else if (kind === 'deny') { tone(150, .12, 'square', .05); }
  else if (kind === 'step') { tone(300, .04, 'triangle', .03); }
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
const REASONS = { fuel: 'Out of fuel', stuck: 'Jammed in: not enough fuel to drill on', surface: 'Dig over' };
function stripHTML(depth) {
  const parts = []; let prev = 0;
  for (let i = 0; i < R.STRATA.length; i++) {
    const a = R.STRATA[i].from, b = R.STRATA[i + 1] ? R.STRATA[i + 1].from : Infinity;
    if (depth <= a) break; const seg = Math.min(depth, b) - a; parts.push(`<i style="flex:${seg};background:${STRATA_LOOK[i].rock}"></i>`); prev = b;
  }
  return parts.join('') || '<i style="flex:1;background:#44352a"></i>';
}
function showEnd() {
  if (!g.over) return;
  const d = $('dlg-end');
  $('end-over').textContent = (mode === 'daily' ? `Daily #${DAY_NUM} · ` : 'Practice · ') + (REASONS[g.reason] || 'Dig over');
  $('end-depth').textContent = g.depth;
  $('end-sub').textContent = 'You reached the ' + R.STRATA[R.stratumAt(g.depth)].name.toLowerCase() + '.';
  $('end-strip').innerHTML = stripHTML(g.depth);
  $('end-stats').innerHTML = `<div><b>${g.moves}</b><span>Moves</span></div><div><b>${g.collected}</b><span>Fuel cells</span></div><div><b>${g.biggest}</b><span>Biggest break</span></div>`;
  $('btn-share').hidden = mode !== 'daily';
  $('btn-again').textContent = mode === 'daily' ? 'Practice dig' : 'Dig again';
  $('end-next').textContent = mode === 'daily' ? nextText() : 'Practice digs don\'t count toward the board.';
  if (mode === 'daily') renderBoard($('end-board'), true); else $('end-board').innerHTML = '';
  if (!d.open) d.showModal();
  endShown = true;
}
function nextText() {
  const n = new Date(); const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  return `Next shaft in ${Math.floor(m / 36e5)}h ${Math.floor(m / 6e4) % 60}m`;
}
$('btn-again').onclick = () => { $('dlg-end').close(); startPractice(); };
$('btn-share').onclick = async () => {
  const em = []; for (let m = 0; m < Math.max(g.depth, 1); m += 25) em.push(STRATA_LOOK[R.stratumAt(m)].emoji);
  const url = location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
  const text = `Downbore #${DAY_NUM} ⛏️ ${g.depth}m\n${em.slice(0, 16).join('')}\n${g.moves} moves · ${g.collected} fuel cells\n${url}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Result copied'); }
  } catch {}
};

// ---------- leaderboard ----------
const LB_ON = !!(SUPABASE_URL && SUPABASE_KEY);
const PLAYER = LS.get('player', null) || (() => { const id = crypto.randomUUID(); LS.set('player', id); return id; })();
const H = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY };
async function lbTop(day) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/downbore_scores?day=eq.${day}&select=name,depth,moves&order=depth.desc,moves.asc,created_at.asc&limit=50`, { headers: H });
  if (!r.ok) throw new Error('board ' + r.status); return r.json();
}
async function lbRank(day, depth, moves) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/downbore_scores?day=eq.${day}&or=(depth.gt.${depth},and(depth.eq.${depth},moves.lt.${moves}))&select=day`, { headers: { ...H, Prefer: 'count=exact', Range: '0-0' } });
  const m = (r.headers.get('content-range') || '').match(/\/(\d+)/); return m ? +m[1] + 1 : null;
}
async function lbSubmit(name) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/downbore_scores`, {
    method: 'POST', headers: { ...H, 'content-type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ day: TODAY, player_id: PLAYER, name, depth: g.depth, moves: g.moves, log: g.log }),
  });
  if (r.ok || r.status === 409) return true;
  throw new Error('submit ' + r.status);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function renderBoard(el, fromEnd) {
  const done = saved && saved.over;
  if (!LB_ON) {
    el.innerHTML = `<p class="lb-note">The global board is coming soon. ${done ? `Your dig today: <b>${saved.depth ?? g.depth} m</b>.` : 'Finish today\'s dig to set your score.'}</p>`;
    return;
  }
  const mine = saved && saved.submitted;
  let form = '';
  if (fromEnd && done && !mine) {
    form = `<form class="name-form" id="name-form"><input id="name-in" maxlength="16" placeholder="Your name for the board" autocomplete="nickname" value="${esc(LS.get('name', ''))}" required><button>Post</button></form>`;
  }
  el.innerHTML = `<p class="lb-note">Loading today's board…</p>${form}`;
  wireForm(el);
  try {
    const rows = await lbTop(TODAY);
    const me = mine ? saved.submitted : null;
    let meIdx = me ? rows.findIndex(r => r.name === me.name && r.depth === me.depth && r.moves === me.moves) : -1;
    let html = rows.length ? '<ol class="lb">' + rows.slice(0, 20).map((r, i) =>
      `<li class="${i === meIdx ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="dp">${r.depth} m</span></li>`).join('') + '</ol>'
      : '<p class="lb-note">No one has posted a dig yet today. Be the first.</p>';
    if (me && (meIdx < 0 || meIdx >= 20)) {
      const rk = await lbRank(TODAY, me.depth, me.moves).catch(() => null);
      html += `<ol class="lb" style="margin-top:6px"><li class="me"><span class="rk">${rk ?? '–'}</span><span class="nm">${esc(me.name)} (you)</span><span class="dp">${me.depth} m</span></li></ol>`;
    }
    el.innerHTML = html + form; wireForm(el);
  } catch {
    el.innerHTML = `<p class="lb-note">Couldn't reach the board right now.</p>${form}`; wireForm(el);
  }
}
function wireForm(el) {
  const f = el.querySelector('#name-form'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const name = $('name-in').value.trim().replace(/\s+/g, ' ').slice(0, 16); if (!name) return;
    f.querySelector('button').disabled = true;
    try {
      await lbSubmit(name); LS.set('name', name);
      saved.submitted = { name, depth: g.depth, moves: g.moves }; LS.set('day:' + TODAY, saved);
      toast('Posted to the board'); renderBoard(el, true);
    } catch { toast('Couldn\'t post. Try again.'); f.querySelector('button').disabled = false; }
  };
}

function renderMyStats() {
  const st = LS.get('stats', { played: 0, best: 0, streak: 0, maxStreak: 0, hist: {} });
  const y = new Date(); y.setDate(y.getDate() - 1);
  const streak = st.last === TODAY || st.last === dayKey(y) ? st.streak : 0;
  $('my-stats').innerHTML = `<div><b>${st.played}</b><span>Digs</span></div><div><b>${st.best}</b><span>Best m</span></div><div><b>${streak}</b><span>Streak</span></div><div><b>${st.maxStreak}</b><span>Max streak</span></div>`;
}
$('btn-board').onclick = () => {
  const done = saved && saved.over;
  renderBoard($('board-list'), done); renderMyStats(); $('dlg-board').showModal();
};

// ---------- wiring ----------
$('btn-help').onclick = () => $('dlg-help').showModal();
function syncModeBtn() {
  const b = $('btn-practice');
  b.textContent = mode === 'daily' ? '∞' : '☀';
  b.title = mode === 'daily' ? "Practice dig (doesn't count)" : "Back to today's daily";
  b.setAttribute('aria-label', b.title);
}
$('btn-practice').onclick = () => { if (mode === 'practice') startDaily(); else startPractice(); syncModeBtn(); };
$('btn-again').addEventListener('click', syncModeBtn);
document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', () => cv.focus({ preventScroll: true })));

startDaily(); syncModeBtn();
resize();
requestAnimationFrame(frame);
if (!LS.get('seenHelp', false)) { LS.set('seenHelp', true); $('dlg-help').showModal(); }
else cv.focus({ preventScroll: true });
