import * as E from './economy.js';

const $ = id => document.getElementById(id);
const app = $('app'), cv = $('board'), cx = cv.getContext('2d');
const fmt = n => Math.round(n).toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- save ----------
const SAVE_KEY = 'shaftfall:v2:save';
function freshSave() {
  return { cash: 0, best: 0, runs: 0, earned: 0, levels: Object.fromEntries(E.UPGRADES.map(u => [u.id, 0])), miles: [], core: false, sound: true, seenHelp: false };
}
function loadSave() {
  const s = freshSave();
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!raw || typeof raw !== 'object') return s;
    for (const k of ['cash', 'best', 'runs', 'earned']) if (Number.isFinite(raw[k]) && raw[k] >= 0) s[k] = raw[k];
    for (const k of ['core', 'sound', 'seenHelp']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
    if (Array.isArray(raw.miles)) s.miles = raw.miles.filter(E.isMilestone);
    if (raw.levels && typeof raw.levels === 'object')
      for (const u of E.UPGRADES) { const L = raw.levels[u.id]; if (Number.isInteger(L)) s.levels[u.id] = clamp(L, 0, Math.min(u.max, 5000)); }
  } catch {}
  return s;
}
const save = loadSave();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} };

// ---------- look ----------
const W = 10; // shaft width in metres
const LOOK = [ // rock, rock highlight, dug tunnel, ore colour
  { rock: '#6b4f3a', hi: '#87664c', lo: '#4f3a2b', dug: '#2a1d15', ore: '#e0874a' },
  { rock: '#7a4634', hi: '#9a5d46', lo: '#5a3226', dug: '#2e1812', ore: '#dfe5ec' },
  { rock: '#4b4e57', hi: '#62666f', lo: '#363840', dug: '#18191d', ore: '#ffd35a' },
  { rock: '#3f3863', hi: '#585083', lo: '#2c2747', dug: '#15122a', ore: '#c08bff' },
  { rock: '#6a2a20', hi: '#8a3a2c', lo: '#4a1c15', dug: '#250c09', ore: '#ff5a5e' },
  { rock: '#7a3a12', hi: '#b8561a', lo: '#4a200a', dug: '#2a0e04', ore: '#7ef0e0' },
];
const LOOK_DEEP = [ // cycles past the Core
  { rock: '#8a2e10', hi: '#c4481a', lo: '#5a1c08', dug: '#2a0a03', ore: '#ffe27a' },
  { rock: '#24506a', hi: '#3a7894', lo: '#163648', dug: '#0a1a24', ore: '#e0f8ff' },
  { rock: '#3d4a2c', hi: '#57683e', lo: '#28321c', dug: '#12170c', ore: '#ff9ad5' },
  { rock: '#1d1c2e', hi: '#33314f', lo: '#121120', dug: '#07060e', ore: '#fff4a8' },
  { rock: '#3a2048', hi: '#5a3470', lo: '#24132e', dug: '#0f0614', ore: '#9cff7a' },
];
const lookFor = i => (i < LOOK.length ? LOOK[i] : LOOK_DEEP[(i - LOOK.length) % LOOK_DEEP.length]);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixc = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lookCache = new Map();
function lookAt(row) {
  if (lookCache.has(row)) return lookCache.get(row);
  const i = E.stratumAt(row), s = lookFor(i), n = lookFor(i + 1);
  let out = s;
  if (n) {
    const edge = E.layer(i + 1).from, t = clamp((row - (edge - 12)) / 12, 0, 1);
    if (t > 0) out = Object.fromEntries(Object.keys(s).map(k => [k, mixc(s[k], n[k], t)]));
  }
  if (lookCache.size > 4000) lookCache.clear();
  lookCache.set(row, out);
  return out;
}
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- state ----------
let state = 'garage'; // garage | run | done
let st = E.statsFor(save.levels);
const drill = { x: W / 2, y: -1.25, vx: 0, v: 0, spin: 0, pop: 0 };
let cam = { y: 0, shake: 0 };
let run = null, objs = [], trail = [], parts = [], floats = [], banner = null;
let steerKeys = 0, pointerX = null, turboHeld = false, time = 0;
let viewW = 0, viewH = 0, scale = 40, dpr = 1;

const garageCamY = () => -(viewH * 0.33) / scale;

// ---------- world generation ----------
let gen = null;
function newWorld() {
  objs = []; trail = [];
  gen = { y: 8, fuel: 14, boulder: 12, pocket: 150 };
}
function genUntil(yEnd) {
  while (gen.y < yEnd) {
    const si = E.stratumAt(gen.y), y = gen.y, s = E.layer(si);
    if (Math.random() < s.ore * 1.4) {
      const gem = Math.random() < 0.07;
      objs.push({ t: gem ? 'gem' : 'ore', x: 0.7 + Math.random() * (W - 1.4), y: y + Math.random(), r: gem ? 0.38 : 0.32,
        val: s.oreVal * (gem ? 5 : 0.6 + Math.random() * 0.8), col: lookFor(si).ore, seed: Math.random() });
    }
    if (y >= gen.fuel) {
      objs.push({ t: 'fuel', x: 0.9 + Math.random() * (W - 1.8), y, r: 0.42 });
      gen.fuel = y + E.fuelCanEvery(y) * (0.6 + Math.random() * 0.8);
    }
    if (y >= gen.boulder) {
      objs.push({ t: 'boulder', x: 0.9 + Math.random() * (W - 1.8), y, r: 0.55 + Math.random() * 0.4, seed: Math.random() });
      gen.boulder = y + E.boulderEvery(y) * (0.5 + Math.random());
    }
    if (y >= gen.pocket) {
      const r = 1.3 + Math.random() * 1.1;
      objs.push({ t: 'pocket', x: r * 0.5 + Math.random() * (W - r), y: y + r, r, seed: Math.random() });
      gen.pocket = y + E.pocketEvery(y) * (0.6 + Math.random() * 0.8);
    }
    gen.y += 1;
  }
}

// ---------- sound ----------
let ac = null, hum = null;
function audio() {
  if (!save.sound) return null;
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0, delay = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2, freq = 600) {
  const a = audio(); if (!a) return;
  const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.buffer = b; s.connect(f).connect(g).connect(a.destination); s.start();
}
const sfx = {
  ore: () => tone(700 + Math.random() * 120, 0.12, 'triangle', 0.07, 1.5),
  gem: () => { tone(880, 0.1, 'triangle', 0.07); tone(1320, 0.18, 'triangle', 0.07, 1, 0.07); },
  fuel: () => { tone(330, 0.1, 'square', 0.04); tone(495, 0.16, 'square', 0.04, 1, 0.08); },
  thud: () => { noise(0.25, 0.35, 500); tone(90, 0.2, 'sine', 0.12, 0.5); },
  buy: () => { tone(988, 0.08, 'square', 0.035); tone(1319, 0.2, 'square', 0.035, 1, 0.07); },
  no: () => tone(160, 0.12, 'square', 0.04, 0.8),
  launch: () => { tone(110, 0.7, 'sawtooth', 0.05, 3); noise(0.5, 0.15, 900); },
  mile: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, 1, i * 0.08)),
  end: () => { tone(300, 0.5, 'sawtooth', 0.04, 0.4); },
};
function humStart() {
  const a = audio(); if (!a || hum) return;
  const o = a.createOscillator(), o2 = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 50; o2.frequency.value = 25;
  f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
  o.connect(f); o2.connect(f); f.connect(g).connect(a.destination); o.start(); o2.start();
  g.gain.setTargetAtTime(0.045, a.currentTime, 0.1);
  hum = { o, o2, f, g };
}
function humUpdate(v, boosting) {
  if (!hum || !ac) return;
  const f = 45 + v * 3.2 + (boosting ? 40 : 0);
  hum.o.frequency.setTargetAtTime(f, ac.currentTime, 0.05);
  hum.o2.frequency.setTargetAtTime(f / 2, ac.currentTime, 0.05);
  hum.f.frequency.setTargetAtTime(400 + v * 30, ac.currentTime, 0.05);
  hum.g.gain.setTargetAtTime(v < 0.5 ? 0.01 : 0.045, ac.currentTime, 0.1);
}
function humStop() {
  if (!hum) return;
  const h = hum; hum = null;
  h.g.gain.setTargetAtTime(0, ac.currentTime, 0.15);
  setTimeout(() => { try { h.o.stop(); h.o2.stop(); } catch {} }, 600);
}

// ---------- UI ----------
let toastTimer;
function toast(msg, gold = false, ms = 1600) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('gold', gold); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function bumpCash() { const c = $('cash-chip'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }

function updateHud() {
  const fuel = state === 'garage' ? st.tank : Math.max(0, run.fuel);
  const fuelMax = state === 'garage' ? st.tank : Math.max(st.tank, run.fuelMax);
  setText('fuel-num', fuel.toFixed(1) + 's');
  const fb = $('fuel-bar');
  fb.style.width = (100 * fuel / fuelMax).toFixed(1) + '%';
  fb.classList.toggle('low', state !== 'garage' && fuel < 2.5 && fuel > 0);
  const hasTurbo = st.turbo > 0;
  $('turbo-wrap').hidden = !hasTurbo;
  if (hasTurbo) $('turbo-bar').style.width = (100 * (state === 'garage' ? 1 : run.turbo / st.turbo)).toFixed(1) + '%';
  if (state === 'garage') {
    setText('cash-num', fmt(save.cash)); setText('depth-num', '0'); setText('stratum', 'Best ' + fmt(save.best) + 'm');
  } else {
    setText('cash-num', '+' + fmt(run.ore)); setText('depth-num', fmt(Math.max(0, Math.floor(drill.y))));
    setText('stratum', E.layer(E.stratumAt(Math.max(0, drill.y))).name);
  }
}

function buildProgress() {
  const bar = $('progress-bar');
  bar.querySelectorAll('span').forEach(s => s.remove());
  const edges = E.STRATA.map(s => s.from);
  for (let i = 0; i < 5; i++) {
    const sp = document.createElement('span');
    sp.style.width = (100 * (edges[i + 1] - edges[i]) / E.GOAL) + '%';
    sp.style.background = LOOK[i].hi;
    sp.title = E.STRATA[i].name;
    bar.appendChild(sp);
  }
}
function renderShop(flashId) {
  const past = save.best >= E.GOAL;
  const target = past ? E.nextMilestone(save.best) : E.GOAL;
  $('goal-label').innerHTML = past ? `🎯 Next <b>${fmt(target)}m</b>` : '🌋 The Core <b>3,000m</b>';
  $('progress-bar').classList.toggle('past', past);
  const pct = clamp(past ? (save.best - (target - 1000)) / 1000 : save.best / E.GOAL, 0, 1) * 100;
  $('progress-fill').style.width = pct + '%';
  $('progress-pin').style.left = pct + '%';
  $('best-num').textContent = fmt(save.best) + 'm';
  const box = $('cards');
  box.innerHTML = '';
  for (const u of E.UPGRADES) {
    const L = save.levels[u.id], maxed = L >= u.max, c = maxed ? 0 : E.cost(u.id, L);
    const card = document.createElement('div');
    card.className = 'card' + (L === 0 && (u.id === 'turbo' || u.id === 'magnet') ? ' locked' : '') + (flashId === u.id ? ' flash' : '');
    const now = u.fmt(u.stat(L)), next = maxed ? '' : u.fmt(u.stat(L + 1));
    card.innerHTML = `<div class="ic">${u.icon}</div>
      <div><div class="nm">${u.name} <span class="lv">${maxed ? 'MAX' : 'Lv ' + L}</span></div>
      <div class="st">${maxed ? now : `${now} → <b>${next}</b>`}</div>
      <div class="pips">${Array.from({ length: Math.min(u.max, 10) }, (_, i) => `<i class="${i < (u.max > 10 ? (L && L % 10 === 0 ? 10 : L % 10) : L) ? 'on' : ''}"></i>`).join('')}</div></div>`;
    const b = document.createElement('button');
    b.className = 'buy' + (maxed ? ' max' : '');
    b.innerHTML = maxed ? 'Maxed' : `<span>$${fmt(c)}</span>`;
    b.disabled = maxed || save.cash < c;
    b.setAttribute('aria-label', maxed ? `${u.name} maxed` : `Buy ${u.name} level ${L + 1} for $${fmt(c)}`);
    b.onclick = () => buy(u.id);
    card.appendChild(b);
    box.appendChild(card);
  }
}
function buy(id) {
  const L = save.levels[id], u = E.UP[id];
  if (L >= u.max) return;
  const c = E.cost(id, L);
  if (save.cash < c) { sfx.no(); return; }
  save.cash -= c; save.levels[id]++;
  st = E.statsFor(save.levels);
  persist(); sfx.buy(); bumpCash();
  drill.pop = 1;
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 4;
    parts.push({ x: drill.x, y: drill.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, max: 0.6, col: Math.random() < 0.5 ? '#ffd35a' : '#ff8a1f', size: 0.12, grav: 6 });
  }
  const scrollTop = $('cards').scrollTop;
  renderShop(id);
  $('cards').scrollTop = scrollTop;
  updateHud();
}

// ---------- run flow ----------
function launch() {
  if (state !== 'garage') return;
  audio();
  newWorld(); genUntil(80);
  run = { nextMile: 100, fuel: st.tank, fuelMax: st.tank, turbo: st.turbo, ore: 0, pieces: 0, gems: 0, cans: 0, hits: 0, miles: [], lastStratum: 0, endT: 0, coreNow: false, maxV: 0 };
  drill.x = W / 2; drill.y = -1.25; drill.vx = 0; drill.v = 3; drill.spin = 0;
  state = 'run';
  app.classList.remove('garage');
  $('mode-tag').textContent = 'Run #' + (save.runs + 1);
  $('btn-turbo').hidden = st.turbo <= 0;
  $('btn-turbo').disabled = false;
  sfx.launch(); humStart();
  cam.shake = 0.4;
}

function finishRun() {
  state = 'done'; humStop(); sfx.end();
  const depth = Math.max(0, Math.floor(drill.y));
  const prevBest = save.best;
  const p = E.payout(depth, run.ore, prevBest);
  const mileCash = run.miles.reduce((a, m) => a + m.bonus, 0);
  const total = p.total + mileCash;
  save.cash += total; save.earned += total; save.runs++;
  save.best = Math.max(save.best, depth);
  persist();

  $('end-over').textContent = run.coreNow ? 'You reached the Core!' : 'Out of fuel';
  $('end-depth').textContent = fmt(depth);
  const sub = $('end-sub');
  sub.classList.toggle('rec', depth > prevBest && prevBest > 0);
  sub.textContent = depth > prevBest ? (prevBest > 0 ? `New record! ${fmt(depth - prevBest)}m deeper than before` : 'Your first dig!') :
    `${fmt(prevBest - depth)}m short of your best (${fmt(prevBest)}m)`;
  const rows = [
    ['📏 Depth pay', p.depthPay],
    [`💎 Ore & gems (${run.pieces})`, p.oreCash],
  ];
  if (mileCash) rows.push([`🏁 Milestones (${run.miles.map(m => fmt(m.m) + 'm').join(', ')})`, mileCash, 'gold']);
  if (p.record) rows.push(['⭐ New record bonus', p.record, 'gold']);
  $('end-pay').innerHTML = rows.map(([k, v, c], i) => `<li class="${c || ''}" style="animation-delay:${0.1 + i * 0.12}s"><span>${k}</span><b>+$${fmt(v)}</b></li>`).join('') +
    `<li class="total" style="animation-delay:${0.1 + rows.length * 0.12}s"><span>Total</span><b>$${fmt(total)}</b></li>`;
  setTimeout(() => $('dlg-end').showModal(), 650);
}

function toGarage() {
  state = 'garage';
  app.classList.add('garage');
  $('mode-tag').textContent = save.core ? 'Endless dig' : 'Dig to the Core';
  drill.x = W / 2; drill.y = -1.25; drill.v = 0; drill.vx = 0;
  objs = []; trail = []; parts = []; floats = []; banner = null;
  cam.y = garageCamY();
  turboHeld = false; pointerX = null;
  renderShop(); updateHud();
  const cheapest = Math.min(...E.UPGRADES.filter(u => save.levels[u.id] < u.max).map(u => E.cost(u.id, save.levels[u.id])));
  if (save.cash >= cheapest) setTimeout(() => toast('Upgrades ready! Spend your cash ↓', true), 300);
}

// ---------- simulation ----------
function step(dt) {
  time += dt;
  if (state === 'garage') {
    drill.spin += dt * 2;
    cam.y = lerp(cam.y, garageCamY(), Math.min(1, dt * 6));
  } else {
    const r = run, d = Math.max(0, drill.y);
    const tipY = drill.y + 1.0;
    let hardMult = 1;
    for (const o of objs) if (o.t === 'pocket' && Math.abs(o.y - tipY) < o.r && Math.hypot(o.x - drill.x, o.y - tipY) < o.r) { hardMult = 5; break; }
    const boosting = state === 'run' && turboHeld && r.turbo > 0 && r.fuel > 0;
    $('btn-turbo').classList.toggle('on', boosting);
    if (st.turbo > 0 && r.turbo <= 0) $('btn-turbo').disabled = true;
    let tgt = 0;
    if (r.fuel > 0) tgt = st.motor * (st.bit / (st.bit + E.hardnessAt(d) * hardMult)) * (boosting ? E.BOOST_MULT : 1);
    if (drill.y < 0) tgt = Math.max(tgt, 6); // free fall into the hole
    drill.v += (tgt - drill.v) * Math.min(1, (tgt > drill.v ? E.ACCEL * (boosting ? 2.5 : 1) : E.DECEL * (hardMult > 1 ? 3 : 1)) * dt);
    r.maxV = Math.max(r.maxV, drill.v);
    // steering
    let tvx = 0;
    if (pointerX != null) tvx = clamp((pointerX - drill.x) * 5, -9, 9);
    else tvx = steerKeys * 8;
    if (state === 'done' || r.fuel <= 0) tvx *= 0.3;
    drill.vx = lerp(drill.vx, tvx, Math.min(1, dt * 12));
    drill.x = clamp(drill.x + drill.vx * dt, 0.75, W - 0.75);
    const dy = drill.v * dt;
    drill.y += dy;
    drill.spin += dt * (4 + drill.v * 1.5);
    if (r.fuel > 0) r.fuel -= dt;
    if (boosting) r.turbo = Math.max(0, r.turbo - dt);
    humUpdate(drill.v, boosting);

    // trail
    if (!trail.length || drill.y - trail[trail.length - 1].y > 0.2) trail.push({ x: drill.x, y: drill.y });
    if (trail.length > 900) trail.splice(0, trail.length - 900);

    // world
    genUntil(drill.y + 40);
    const top = drill.y - 25;
    if (objs.length > 400) objs = objs.filter(o => o.y > top && !o.gone);
    const reach = 0.62, pull = st.magnet;
    for (const o of objs) {
      if (o.gone || Math.abs(o.y - tipY) > 4 + pull) continue;
      const dx = o.x - drill.x, dyy = o.y - tipY, dist = Math.hypot(dx, dyy);
      if ((o.t === 'ore' || o.t === 'gem') && pull > 0 && dist < reach + o.r + pull && state === 'run') {
        const k = Math.min(1, dt * 10); o.x -= dx * k; o.y -= dyy * k * 0.5 - dy;
      }
      if (o.t === 'pocket' || dist > reach + o.r) continue;
      collide(o);
    }
    // milestones and layers
    if (d >= r.nextMile) {
      r.nextMile = E.nextMilestone(d);
      for (const m of E.milestonesUpTo(d)) {
        if (save.miles.includes(m)) continue;
        save.miles.push(m);
        const bonus = E.milestoneBonus(m);
        r.miles.push({ m, bonus });
        if (m === E.GOAL) { save.core = true; r.coreNow = true; toast('🌋 YOU REACHED THE CORE! +$' + fmt(bonus), true, 3000); }
        else toast(`🏁 ${fmt(m)}m first time! +$${fmt(bonus)}`, true, 2000);
        sfx.mile();
      }
    }
    const si = E.stratumAt(d);
    if (si !== r.lastStratum) { r.lastStratum = si; banner = { text: E.layer(si).name, t: 0 }; }

    // digging debris
    if (drill.y > 0 && drill.v > 0.5) {
      const n = Math.min(4, drill.v * dt * 3 + (Math.random() < drill.v * dt * 3 % 1 ? 1 : 0));
      const lk = lookAt(Math.floor(tipY));
      for (let i = 0; i < n; i++) {
        parts.push({ x: drill.x + (Math.random() - 0.5) * 1, y: tipY - 0.2, vx: (Math.random() - 0.5) * 9, vy: drill.v * (0.3 + Math.random() * 0.4) - 3,
          life: 0.4 + Math.random() * 0.3, max: 0.7, col: Math.random() < 0.5 ? lk.hi : lk.lo, size: 0.08 + Math.random() * 0.1, grav: 0 });
      }
    }
    // camera
    const target = drill.y - (viewH * 0.3) / scale + drill.v * 0.1;
    cam.y = lerp(cam.y, target, Math.min(1, dt * 7));

    if (state === 'run' && r.fuel <= 0 && drill.v < E.STOP_SPEED) finishRun();
  }
  drill.pop = Math.max(0, drill.pop - dt * 3);
  cam.shake = Math.max(0, cam.shake - dt * 1.8);
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.vx *= 1 - dt * 3; p.life -= dt; }
  parts = parts.filter(p => p.life > 0);
  for (const f of floats) { f.sy -= 90 * dt; f.life -= dt; }
  floats = floats.filter(f => f.life > 0);
  if (banner) { banner.t += dt; if (banner.t > 2.4) banner = null; }
}

function floatText(o, text, col) {
  const s = toScreen(drill.x, drill.y);
  const side = o.x >= drill.x ? 1 : -1, n = floats.length;
  floats.push({ sx: clamp(s.x + side * scale * (1.6 + (n % 3) * 0.35), scale * 1.2, viewW - scale * 1.2), sy: s.y + scale * 0.6 - (n % 3) * scale * 0.45, text, col, life: 0.9 });
}
function collide(o) {
  const r = run;
  if (o.t === 'ore' || o.t === 'gem') {
    o.gone = true;
    const v = o.val * st.smelter;
    r.ore += v; r.pieces++;
    if (o.t === 'gem') { r.gems++; sfx.gem(); } else sfx.ore();
    floatText(o, '+$' + fmt(v), o.t === 'gem' ? '#9ff3ff' : '#ffd35a');
    bumpCash();
    for (let i = 0; i < 6; i++) parts.push({ x: o.x, y: o.y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6 + drill.v * 0.8, life: 0.35, max: 0.35, col: o.t === 'gem' ? '#9ff3ff' : o.col, size: 0.1, grav: 0 });
  } else if (o.t === 'fuel') {
    o.gone = true;
    if (state !== 'run') return;
    r.fuel += E.FUEL_CAN; r.fuelMax = Math.max(r.fuelMax, r.fuel); r.cans++;
    sfx.fuel(); floatText(o, '+' + E.FUEL_CAN + 's fuel', '#c6f24e');
  } else if (o.t === 'boulder') {
    o.gone = true;
    drill.v *= st.plating; r.hits++;
    cam.shake = 1; sfx.thud();
    floatText(o, 'CLANG!', '#ff8a5e');
    for (let i = 0; i < 14; i++) parts.push({ x: o.x, y: o.y, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 8 + drill.v * 0.5, life: 0.6, max: 0.6, col: Math.random() < 0.5 ? '#9a8a7a' : '#6a5c50', size: 0.12 + Math.random() * 0.15, grav: 0 });
  }
}

// ---------- render ----------
function toScreen(x, y) { return { x: x * scale, y: (y - cam.y) * scale }; }

function resize() {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = r.width; viewH = r.height;
  cv.width = Math.round(viewW * dpr); cv.height = Math.round(viewH * dpr);
  scale = viewW / W;
  if (state === 'garage') cam.y = garageCamY();
}

function draw() {
  const c = cx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = cam.shake * cam.shake * 6;
  c.save();
  if (sh) c.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  const y0 = cam.y, y1 = cam.y + viewH / scale;

  // sky
  if (y0 < 0) {
    const gy = -y0 * scale;
    const g = c.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, '#2b1a3a'); g.addColorStop(0.6, '#a2462e'); g.addColorStop(1, '#ff9a3c');
    c.fillStyle = g; c.fillRect(-10, -10, viewW + 20, gy + 10);
    // sun + hills
    c.fillStyle = 'rgba(255, 214, 120, .9)';
    c.beginPath(); c.arc(viewW * 0.78, gy - scale * 2.2, scale * 1.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5a2a22';
    c.beginPath(); c.moveTo(0, gy);
    for (let x = 0; x <= W; x += 0.5) c.lineTo(x * scale, gy - (0.9 + Math.sin(x * 0.9) * 0.4 + Math.sin(x * 2.3) * 0.2) * scale);
    c.lineTo(viewW, gy); c.fill();
    c.fillStyle = '#3d1d18';
    c.beginPath(); c.moveTo(0, gy);
    for (let x = 0; x <= W; x += 0.5) c.lineTo(x * scale, gy - (0.4 + Math.sin(x * 1.4 + 2) * 0.25) * scale);
    c.lineTo(viewW, gy); c.fill();
  }

  // rock rows
  const r0 = Math.max(0, Math.floor(y0)), r1 = Math.ceil(y1);
  for (let row = r0; row <= r1; row++) {
    const lk = lookAt(row);
    c.fillStyle = lk.rock;
    c.fillRect(0, (row - y0) * scale - 0.5, viewW, scale + 1);
    for (let i = 0; i < W * 2; i++) {
      const h = hash(i, row);
      if (h > 0.55) continue;
      const sx = (i / 2 + hash(row, i) * 0.5) * scale, sy = (row + hash(i + 7, row) - y0) * scale, sz = (0.08 + h * 0.18) * scale;
      c.fillStyle = h < 0.2 ? lk.hi : lk.lo;
      c.fillRect(sx, sy, sz, sz * 0.7);
    }
  }
  // grass lip
  if (y0 < 0.5) {
    const gy = -y0 * scale;
    c.fillStyle = '#5f8a2e'; c.fillRect(0, gy - 4, viewW, 8);
    c.fillStyle = '#7fb03c'; c.fillRect(0, gy - 4, viewW, 3);
  }

  // tunnel
  if (trail.length > 1) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.5 * scale;
    tunnelPath(c, y0, y1); c.stroke();
    let lastCol = null;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (b.y < y0 - 2 || a.y > y1 + 2) continue;
      const col = lookAt(Math.max(0, Math.floor(b.y))).dug;
      if (col !== lastCol) { if (lastCol) c.stroke(); c.strokeStyle = col; c.lineWidth = 1.2 * scale; c.beginPath(); c.moveTo(a.x * scale, (a.y - y0) * scale); lastCol = col; }
      c.lineTo(b.x * scale, (b.y - y0) * scale);
    }
    if (lastCol) { c.lineTo(drill.x * scale, (drill.y - y0) * scale); c.stroke(); }
  }

  // depth ticks and layer edges
  c.font = `800 ${Math.round(scale * 0.32)}px Bricolage Grotesque, sans-serif`;
  c.textBaseline = 'middle';
  for (let m = Math.ceil(Math.max(0, y0) / 50) * 50; m <= y1; m += 50) {
    if (m === 0) continue;
    const sy = (m - y0) * scale;
    c.fillStyle = 'rgba(255,244,230,.35)';
    c.fillRect(0, sy - 1, scale * 0.35, 2);
    c.fillText(fmt(m) + 'm', scale * 0.45, sy);
  }
  for (let i = Math.max(1, E.stratumAt(Math.max(0, y0))); i <= E.stratumAt(Math.max(0, y1)) + 1; i++) {
    const f = E.layer(i).from;
    if (f < y0 - 1 || f > y1 + 1) continue;
    const sy = (f - y0) * scale;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, sy - 2, viewW, 4);
    c.fillStyle = 'rgba(255,244,230,.6)'; c.textAlign = 'right';
    c.fillText(E.layer(i).name.toUpperCase() + ' ▾', viewW - scale * 0.3, sy - scale * 0.35);
    c.textAlign = 'left';
  }
  if (save.best > 0 && save.best >= y0 && save.best <= y1) {
    const sy = (save.best - y0) * scale;
    c.strokeStyle = 'rgba(255,211,90,.8)'; c.setLineDash([8, 6]); c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, sy); c.lineTo(viewW, sy); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ffd35a'; c.textAlign = 'right'; c.fillText('BEST ' + fmt(save.best) + 'm', viewW - scale * 0.3, sy + scale * 0.35); c.textAlign = 'left';
  }

  // objects
  for (const o of objs) {
    if (o.gone || o.y < y0 - 3 || o.y > y1 + 3) continue;
    drawObj(c, o);
  }

  // magnet ring
  if (state !== 'garage' && st.magnet > 0) {
    const s = toScreen(drill.x, drill.y + 1);
    c.strokeStyle = 'rgba(255,90,94,.25)'; c.lineWidth = 2; c.setLineDash([4, 6]);
    c.beginPath(); c.arc(s.x, s.y, (st.magnet + 0.95) * scale, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  }

  // garage rig
  if (state === 'garage') drawRig(c);

  // particles (behind the drill)
  for (const p of parts) {
    const s = toScreen(p.x, p.y);
    c.globalAlpha = clamp(p.life / p.max, 0, 1);
    c.fillStyle = p.col;
    const z = p.size * scale;
    c.fillRect(s.x - z / 2, s.y - z / 2, z, z);
  }
  c.globalAlpha = 1;

  drawDrill(c);

  // speed lines
  if (state !== 'garage' && drill.v > 12) {
    const a = clamp((drill.v - 12) / 30, 0, 0.35);
    c.strokeStyle = `rgba(255,244,230,${a})`; c.lineWidth = 1.5;
    for (let i = 0; i < 10; i++) {
      const x = hash(i, Math.floor(time * 8)) * viewW, y = ((hash(i + 3, 1) * viewH) - time * drill.v * scale * 0.4) % viewH;
      const yy = y < 0 ? y + viewH : y;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x, yy + drill.v * 2.2); c.stroke();
    }
  }
  c.restore();

  // floating text (screen space)
  c.textAlign = 'center';
  c.font = `800 ${Math.round(scale * 0.42)}px Bricolage Grotesque, sans-serif`;
  for (const f of floats) {
    c.globalAlpha = clamp(f.life / 0.4, 0, 1);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillText(f.text, f.sx + 1, f.sy + 2);
    c.fillStyle = f.col; c.fillText(f.text, f.sx, f.sy);
  }
  c.globalAlpha = 1;

  // layer banner
  if (banner) {
    const t = banner.t, a = t < 0.3 ? t / 0.3 : t > 1.9 ? Math.max(0, (2.4 - t) / 0.5) : 1;
    c.globalAlpha = a;
    const by = viewH * 0.62;
    c.fillStyle = 'rgba(20,13,9,.75)'; c.fillRect(0, by - scale * 0.9, viewW, scale * 1.6);
    c.fillStyle = '#b9a690'; c.font = `800 ${Math.round(scale * 0.3)}px Bricolage Grotesque, sans-serif`;
    c.fillText('NOW ENTERING · ' + fmt(E.layer(E.stratumAt(Math.max(0, drill.y))).from) + 'm', viewW / 2, by - scale * 0.42);
    c.fillStyle = '#ff8a1f'; c.font = `${Math.round(scale * 0.7)}px "Bowlby One", sans-serif`;
    c.fillText(banner.text.toUpperCase(), viewW / 2, by + scale * 0.25);
    c.globalAlpha = 1;
  }
  // low fuel vignette
  if (state === 'run' && run.fuel < 2.5 && run.fuel > 0) {
    const a = (0.5 + 0.5 * Math.sin(time * 10)) * 0.25;
    const g = c.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.3, viewW / 2, viewH / 2, viewH * 0.75);
    g.addColorStop(0, 'rgba(255,90,78,0)'); g.addColorStop(1, `rgba(255,90,78,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, viewW, viewH);
  }
  c.textAlign = 'left';
}

function tunnelPath(c, y0, y1) {
  c.beginPath();
  let started = false;
  for (const p of trail) {
    if (p.y < y0 - 2 || p.y > y1 + 2) continue;
    if (!started) { c.moveTo(p.x * scale, (p.y - y0) * scale); started = true; } else c.lineTo(p.x * scale, (p.y - y0) * scale);
  }
  if (started) c.lineTo(drill.x * scale, (drill.y - y0) * scale);
}

function blob(c, x, y, r, seed, n = 9) {
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = r * (0.82 + hash(Math.floor(seed * 1e6), i % n) * 0.3);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  }
  c.closePath();
}

function drawObj(c, o) {
  const s = toScreen(o.x, o.y), r = o.r * scale;
  if (o.t === 'ore') {
    c.fillStyle = 'rgba(0,0,0,.3)'; blob(c, s.x + 2, s.y + 2, r, o.seed, 6); c.fill();
    c.fillStyle = o.col; blob(c, s.x, s.y, r, o.seed, 6); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(s.x - r * 0.4, s.y - r * 0.45, r * 0.35, r * 0.25);
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(s.x + r * 0.05, s.y + r * 0.1, r * 0.4, r * 0.3);
  } else if (o.t === 'gem') {
    const tw = 0.8 + 0.2 * Math.sin(time * 6 + o.seed * 10);
    c.fillStyle = 'rgba(159,243,255,.18)'; c.beginPath(); c.arc(s.x, s.y, r * 1.8 * tw, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#5ad1ff';
    c.beginPath(); c.moveTo(s.x, s.y - r); c.lineTo(s.x + r * 0.8, s.y - r * 0.2); c.lineTo(s.x, s.y + r); c.lineTo(s.x - r * 0.8, s.y - r * 0.2); c.closePath(); c.fill();
    c.fillStyle = '#c9f8ff';
    c.beginPath(); c.moveTo(s.x, s.y - r); c.lineTo(s.x + r * 0.8, s.y - r * 0.2); c.lineTo(s.x, s.y - r * 0.1); c.lineTo(s.x - r * 0.8, s.y - r * 0.2); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.fillRect(s.x - r * 0.08, s.y - r * 1.25 * tw, r * 0.16, r * 0.5 * tw); c.fillRect(s.x - r * 0.25 * tw, s.y - r * 1.08, r * 0.5 * tw, r * 0.16);
  } else if (o.t === 'fuel') {
    const bob = Math.sin(time * 4 + o.x) * r * 0.08;
    c.fillStyle = 'rgba(198,242,78,.16)'; c.beginPath(); c.arc(s.x, s.y + bob, r * 1.7, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#a8221c'; rr(c, s.x - r * 0.75 + 2, s.y - r + bob + 2, r * 1.5, r * 2, r * 0.25); c.fill();
    c.fillStyle = '#e8423a'; rr(c, s.x - r * 0.75, s.y - r + bob, r * 1.5, r * 2, r * 0.25); c.fill();
    c.fillStyle = '#3a1210'; c.fillRect(s.x - r * 0.35, s.y - r * 1.25 + bob, r * 0.7, r * 0.3);
    c.fillStyle = '#ffe0d0'; c.fillRect(s.x - r * 0.75, s.y - r * 0.1 + bob, r * 1.5, r * 0.28);
    c.fillStyle = '#c6f24e'; c.fillRect(s.x - r * 0.45, s.y - r * 0.65 + bob, r * 0.9, r * 0.22);
  } else if (o.t === 'boulder') {
    c.fillStyle = 'rgba(0,0,0,.35)'; blob(c, s.x + 3, s.y + 3, r, o.seed); c.fill();
    const g = c.createRadialGradient(s.x - r * 0.3, s.y - r * 0.35, r * 0.1, s.x, s.y, r);
    g.addColorStop(0, '#c4b4a2'); g.addColorStop(1, '#6a5c50');
    c.fillStyle = g; blob(c, s.x, s.y, r, o.seed); c.fill();
    c.strokeStyle = 'rgba(40,30,24,.6)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(s.x - r * 0.2, s.y - r * 0.6); c.lineTo(s.x + r * 0.05, s.y - r * 0.1); c.lineTo(s.x - r * 0.15, s.y + r * 0.35); c.stroke();
  } else if (o.t === 'pocket') {
    c.save();
    blob(c, s.x, s.y, r, o.seed, 12);
    c.fillStyle = '#2b2622'; c.fill();
    c.clip();
    c.strokeStyle = '#3e3732'; c.lineWidth = scale * 0.16;
    for (let k = -r * 2; k < r * 2; k += scale * 0.45) { c.beginPath(); c.moveTo(s.x + k - r, s.y - r); c.lineTo(s.x + k + r, s.y + r); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3; blob(c, s.x, s.y, r, o.seed, 12); c.stroke();
  }
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

function drawRig(c) {
  const g = toScreen(0, 0).y, s = scale;
  const L = toScreen(W / 2 - 1.6, 0).x, R = toScreen(W / 2 + 1.6, 0).x, top = g - s * 3.9;
  c.strokeStyle = '#3a2a1f'; c.lineWidth = s * 0.18; c.lineCap = 'round';
  c.beginPath(); c.moveTo(L, g); c.lineTo(viewW / 2 - s * 0.3, top); c.lineTo(viewW / 2 + s * 0.3, top); c.lineTo(R, g); c.stroke();
  c.lineWidth = s * 0.08;
  c.beginPath(); c.moveTo(L + s * 0.35, g - s * 1); c.lineTo(R - s * 0.35, g - s * 1); c.moveTo(L + s * 0.7, g - s * 2.1); c.lineTo(R - s * 0.7, g - s * 2.1); c.stroke();
  c.fillStyle = '#1a110c'; c.beginPath(); c.ellipse(viewW / 2, g + 2, s * 0.85, s * 0.18, 0, 0, Math.PI * 2); c.fill();
  // drill mark
  const mk = E.UPGRADES.reduce((a, u) => a + save.levels[u.id], 0) + 1;
  c.font = `${Math.round(s * 0.42)}px "Bowlby One", sans-serif`; c.textAlign = 'left';
  c.fillStyle = 'rgba(29,19,12,.55)'; c.fillText('MK ' + mk, s * 0.45 + 2, g - s * 3.2 + 2);
  c.fillStyle = '#fff4e6'; c.fillText('MK ' + mk, s * 0.45, g - s * 3.2);
  c.font = `800 ${Math.round(s * 0.28)}px Bricolage Grotesque, sans-serif`; c.fillStyle = 'rgba(255,244,230,.75)';
  c.fillText(`${st.motor} m/s · ${st.tank.toFixed(0)}s fuel`, s * 0.45, g - s * 2.65);
}

function drawDrill(c) {
  const lv = save.levels, s = scale;
  const bob = state === 'garage' ? Math.sin(time * 2.2) * 0.06 : 0;
  const p = toScreen(drill.x, drill.y + bob);
  const pop = 1 + Math.sin(drill.pop * Math.PI) * 0.12;
  const boosting = state === 'run' && turboHeld && run && run.turbo > 0 && run.fuel > 0;
  const firing = state === 'run' && run.fuel > 0;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(-drill.vx * 0.045);
  c.scale(pop * s, pop * s); // now in metres, origin = body centre
  const bw = 1.15, bh = 1.3, bitLen = 0.85 + lv.bit * 0.045, bitW = 1.05 + lv.bit * 0.012;

  // exhaust (points up, out the back)
  if (firing || state === 'garage') {
    const fl = state === 'garage' ? 0.25 + Math.sin(time * 20) * 0.04 : (0.45 + drill.v * 0.03 + lv.motor * 0.04) * (0.85 + Math.random() * 0.3);
    const fg = c.createLinearGradient(0, -bh / 2, 0, -bh / 2 - fl);
    fg.addColorStop(0, '#fff3b0'); fg.addColorStop(0.4, '#ff8a1f'); fg.addColorStop(1, 'rgba(255,90,30,0)');
    c.fillStyle = fg;
    c.beginPath(); c.moveTo(-0.22, -bh / 2); c.quadraticCurveTo(0, -bh / 2 - fl * 1.4, 0.22, -bh / 2); c.fill();
  }
  if (lv.turbo > 0) {
    for (const sx of [-0.42, 0.42]) {
      if (boosting) {
        const fl = 0.9 + Math.random() * 0.4;
        const tg = c.createLinearGradient(0, -bh / 2, 0, -bh / 2 - fl);
        tg.addColorStop(0, '#e9fbff'); tg.addColorStop(0.35, '#5ad1ff'); tg.addColorStop(1, 'rgba(90,209,255,0)');
        c.fillStyle = tg; c.beginPath(); c.moveTo(sx - 0.12, -bh / 2 - 0.1); c.quadraticCurveTo(sx, -bh / 2 - fl * 1.3, sx + 0.12, -bh / 2 - 0.1); c.fill();
      }
      c.fillStyle = '#5a6672'; c.fillRect(sx - 0.11, -bh / 2 - 0.16, 0.22, 0.26);
      c.fillStyle = '#5ad1ff'; c.fillRect(sx - 0.07, -bh / 2 - 0.18, 0.14, 0.05);
    }
  }
  // side fuel tanks
  if (lv.tank > 0) {
    const tw = 0.16 + lv.tank * 0.012, th = 0.7 + lv.tank * 0.03;
    for (const sd of [-1, 1]) {
      const tx = sd * (bw / 2 + tw / 2 - 0.02);
      c.fillStyle = '#a8221c'; rr(c, tx - tw / 2, -th / 2, tw, th, tw / 2); c.fill();
      c.fillStyle = '#e8423a'; rr(c, tx - tw / 2, -th / 2, tw * 0.6, th, tw / 2); c.fill();
      c.fillStyle = '#c6f24e'; c.fillRect(tx - tw / 2, -0.04, tw, 0.08);
    }
  }
  // bit
  const tier = lv.bit >= 8 ? 2 : lv.bit >= 4 ? 1 : 0;
  const bitCols = [['#c3ccd4', '#7d8790'], ['#f6cf6a', '#b8871f'], ['#b8f6ff', '#3fa9c9']][tier];
  c.save();
  c.beginPath(); c.moveTo(-bitW / 2, bh / 2 - 0.05); c.lineTo(bitW / 2, bh / 2 - 0.05); c.lineTo(0, bh / 2 + bitLen); c.closePath();
  c.fillStyle = bitCols[0]; c.fill(); c.clip();
  c.fillStyle = bitCols[1];
  const ph = (drill.spin * 0.12) % 0.34;
  for (let yy = bh / 2 - 0.5 + ph; yy < bh / 2 + bitLen + 0.4; yy += 0.34) {
    c.beginPath(); c.moveTo(-bitW, yy); c.lineTo(bitW, yy - 0.28); c.lineTo(bitW, yy - 0.16); c.lineTo(-bitW, yy + 0.12); c.fill();
  }
  if (tier === 2) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(-0.18, bh / 2 + 0.05, 0.06, bitLen * 0.5); }
  c.restore();
  // body
  const plateCol = lv.plating >= 7 ? '#ffd35a' : lv.plating >= 3 ? '#c3ccd4' : '#8a5a2a';
  c.fillStyle = '#b35a08'; rr(c, -bw / 2, -bh / 2, bw, bh, 0.22); c.fill();
  c.fillStyle = '#ff8a1f'; rr(c, -bw / 2, -bh / 2, bw * 0.78, bh, 0.22); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(-bw / 2 + 0.12, -bh / 2 + 0.12, 0.1, bh - 0.3);
  if (lv.plating > 0) {
    c.strokeStyle = plateCol; c.lineWidth = 0.05 + lv.plating * 0.008;
    rr(c, -bw / 2 + 0.03, -bh / 2 + 0.03, bw - 0.06, bh - 0.06, 0.2); c.stroke();
    c.fillStyle = plateCol;
    const n = Math.min(5, 1 + Math.ceil(lv.plating / 2));
    for (let i = 0; i < n; i++) { const yy = -bh / 2 + 0.2 + i * (bh - 0.4) / Math.max(1, n - 1); c.fillRect(-bw / 2 + 0.06, yy - 0.03, 0.06, 0.06); c.fillRect(bw / 2 - 0.12, yy - 0.03, 0.06, 0.06); }
  }
  // collar
  c.fillStyle = '#3a2a1f'; c.fillRect(-bw / 2 - 0.02, bh / 2 - 0.16, bw + 0.04, 0.14);
  // engine window glow
  const glow = 0.5 + Math.min(0.5, lv.motor * 0.04) + (firing ? 0.15 * Math.sin(time * 30) : 0);
  c.fillStyle = '#1d130c'; c.beginPath(); c.arc(0, -0.12, 0.27, 0, Math.PI * 2); c.fill();
  c.fillStyle = lv.motor >= 8 ? `rgba(126,240,224,${glow})` : lv.motor >= 4 ? `rgba(255,211,90,${glow})` : `rgba(255,138,31,${glow})`;
  c.beginPath(); c.arc(0, -0.12, 0.17, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(-0.06, -0.18, 0.05, 0, Math.PI * 2); c.fill();
  // smelter stripe
  if (lv.smelter > 0) { c.fillStyle = '#ffd35a'; c.fillRect(-bw / 2, 0.24, bw, 0.07 + lv.smelter * 0.006); }
  // magnet
  if (lv.magnet > 0) {
    c.strokeStyle = '#e8423a'; c.lineWidth = 0.11; c.lineCap = 'butt';
    c.beginPath(); c.arc(0, -bh / 2 - 0.02, 0.2, Math.PI, 0, true); c.stroke();
    c.fillStyle = '#dfe5ec'; c.fillRect(-0.255, -bh / 2 - 0.08, 0.11, 0.09); c.fillRect(0.145, -bh / 2 - 0.08, 0.11, 0.09);
  }
  c.restore();
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  step(dt);
  if (state !== 'garage') updateHud();
  draw();
  requestAnimationFrame(frame);
}

// ---------- input ----------
const keys = new Set();
function syncKeys() {
  steerKeys = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  turboHeld = keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW') || turboBtnHeld;
}
let turboBtnHeld = false;
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (state === 'garage' && (e.code === 'Enter' || (e.code === 'Space' && document.activeElement === document.body))) { e.preventDefault(); launch(); return; }
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
    if (state !== 'garage') e.preventDefault();
    keys.add(e.code); pointerX = null; syncKeys();
  }
});
addEventListener('keyup', e => { keys.delete(e.code); syncKeys(); });
addEventListener('blur', () => { keys.clear(); turboBtnHeld = false; pointerX = null; syncKeys(); });

let activePointer = null;
cv.addEventListener('pointerdown', e => {
  if (state === 'garage') return;
  activePointer = e.pointerId; cv.setPointerCapture(e.pointerId);
  pointerX = (e.offsetX / viewW) * W;
});
cv.addEventListener('pointermove', e => { if (e.pointerId === activePointer) pointerX = (e.offsetX / viewW) * W; });
const endPointer = e => { if (e.pointerId === activePointer) { activePointer = null; pointerX = null; } };
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);

const tb = $('btn-turbo');
tb.addEventListener('pointerdown', e => { e.preventDefault(); tb.setPointerCapture(e.pointerId); turboBtnHeld = true; syncKeys(); });
const tbUp = () => { turboBtnHeld = false; syncKeys(); };
tb.addEventListener('pointerup', tbUp); tb.addEventListener('pointercancel', tbUp); tb.addEventListener('lostpointercapture', tbUp);
tb.addEventListener('contextmenu', e => e.preventDefault());

$('btn-go').addEventListener('click', launch);
$('dlg-end').addEventListener('close', toGarage);
$('btn-help').addEventListener('click', () => $('dlg-help').showModal());
$('dlg-help').addEventListener('close', () => { if (!save.seenHelp) { save.seenHelp = true; persist(); } });
function syncSoundBtn() { $('btn-sound').setAttribute('aria-pressed', String(save.sound)); }
$('btn-sound').addEventListener('click', () => {
  save.sound = !save.sound; persist(); syncSoundBtn();
  if (!save.sound) humStop(); else if (state === 'run') humStart();
});
if (matchMedia('(hover: hover) and (pointer: fine)').matches) $('hint').textContent = '← → or drag to steer · Space for turbo';

// ---------- boot ----------
new ResizeObserver(resize).observe(cv);
resize();
syncSoundBtn();
buildProgress();
toGarage();
if (!save.seenHelp) setTimeout(() => $('dlg-help').showModal(), 300);
requestAnimationFrame(frame);
// Test hook: lets automated checks drive the game.
window.__shaftfall = { get state() { return state; }, get run() { return run; }, drill, save, buy, launch };
