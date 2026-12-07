/* Warmer: a LootRush Games original. Find the mystery country by temperature. */
(() => {
'use strict';

const EPOCH = new Date(2026, 11, 6);           // Daily #1
const STORE = 'warmer.v1';
const R_EARTH = 6371;
const STOPS = [                                  // km -> colour, label
  { km: 0,     c: '#d6232f', t: 'Scorching' },
  { km: 400,   c: '#ff6a3d', t: 'Hot' },
  { km: 1500,  c: '#ffa040', t: 'Warm' },
  { km: 3000,  c: '#f2d36b', t: 'Mild' },
  { km: 6000,  c: '#7fb3e6', t: 'Cold' },
  { km: 10000, c: '#4a78d8', t: 'Freezing' },
];
const ALIASES = {
  'United States of America': ['USA','US','United States','America','U.S.A.'],
  'United Kingdom': ['UK','Britain','Great Britain','England','Scotland','Wales','Northern Ireland'],
  'Czech Republic': ['Czechia'],
  'Ivory Coast': ["Côte d'Ivoire",'Cote dIvoire'],
  'Democratic Republic of the Congo': ['DRC','DR Congo','Congo-Kinshasa','Congo DR'],
  'Republic of the Congo': ['Congo','Congo-Brazzaville'],
  'Myanmar': ['Burma'],
  'Eswatini': ['Swaziland'],
  'North Macedonia': ['Macedonia'],
  'Cape Verde': ['Cabo Verde'],
  'Netherlands': ['Holland'],
  'United Arab Emirates': ['UAE','Emirates'],
  'South Korea': ['Korea','Republic of Korea'],
  'North Korea': ['DPRK'],
  'Timor-Leste': ['East Timor'],
  'Vatican City': ['Vatican','Holy See'],
  'São Tomé and Príncipe': ['Sao Tome'],
  'Bosnia and Herzegovina': ['Bosnia'],
  'Micronesia': ['Federated States of Micronesia'],
  'Palestine': ['State of Palestine'],
  'Turkey': ['Türkiye','Turkiye'],
  'Russia': ['Russian Federation'],
  'China': ["People's Republic of China",'PRC'],
  'Taiwan': ['Republic of China'],
  'Laos': ["Lao PDR"],
  'Åland': ['Aland'],
};
const NOT_ANSWERS = new Set(['Somaliland','Northern Cyprus','Western Sahara','Siachen Glacier']);

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const dayIndex = (d = new Date()) => {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((a - EPOCH) / 864e5);
};
function mulberry32(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const hex2rgb = h => [1,3,5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
function tempFor(km){                            // label of the nearest colour stop
  if (km <= 0) return STOPS[0];
  for (let i = 1; i < STOPS.length; i++) {
    if (km < STOPS[i].km) return (km - STOPS[i - 1].km) / (STOPS[i].km - STOPS[i - 1].km) < 0.5 ? STOPS[i - 1] : STOPS[i];
  }
  return STOPS[STOPS.length - 1];
}
function colorFor(km){                            // smooth gradient between stops
  if (km <= 0) return STOPS[0].c;
  for (let i = 1; i < STOPS.length; i++) {
    if (km < STOPS[i].km) {
      const a = STOPS[i - 1], b = STOPS[i], f = (km - a.km) / (b.km - a.km);
      const A = hex2rgb(a.c), B = hex2rgb(b.c);
      return rgb2hex(A.map((v, j) => v + (B[j] - v) * f));
    }
  }
  return STOPS[STOPS.length - 1].c;
}
const fmtKm = km => {
  const mi = settings && settings.units === 'mi', u = mi ? ' mi' : ' km', v = mi ? km * 0.621371 : km;
  return km === 0 ? '0' + u : (v < 10 ? '<10' + u : Math.round(v).toLocaleString() + u);
};

// ---------- geometry ----------
function prepGeom(f){
  if (f._v) return;
  const pts = [];
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180, sx = 0, sy = 0, sz = 0, area = 0;
  for (const poly of f.geometry.coordinates) {
    const ring = poly[0];
    let a = 0;
    for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    a = Math.abs(a / 2);
    area += a;
    for (const r of poly) for (const [lng, lat] of r) {
      const la = lat * Math.PI / 180, lo = lng * Math.PI / 180, cl = Math.cos(la);
      const x = cl * Math.cos(lo), y = cl * Math.sin(lo), z = Math.sin(la);
      pts.push(x, y, z);
      if (r === poly[0]) { sx += x * a; sy += y * a; sz += z * a; }
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
      minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
    }
  }
  f._v = new Float64Array(pts);
  f._area = area;
  const n = Math.hypot(sx, sy, sz) || 1;
  f._c = [sx / n, sy / n, sz / n];
  f._lat = Math.asin(f._c[2]) * 180 / Math.PI;
  f._lng = Math.atan2(f._c[1], f._c[0]) * 180 / Math.PI;
  f._span = Math.max(maxLat - minLat, Math.min(360 - (maxLng - minLng), maxLng - minLng) * Math.cos(f._lat * Math.PI / 180));
}
function pointInRing(lng, lat, ring){
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function borderDistance(a, b){                    // km between nearest borders
  if (a === b) return 0;
  prepGeom(a); prepGeom(b);
  const A = a._v, B = b._v;
  let best = -1;
  for (let i = 0; i < A.length; i += 3) {
    const x = A[i], y = A[i + 1], z = A[i + 2];
    for (let j = 0; j < B.length; j += 3) {
      const d = x * B[j] + y * B[j + 1] + z * B[j + 2];
      if (d > best) best = d;
    }
  }
  let km = Math.acos(Math.min(1, best)) * R_EARTH;
  if (km < 25) km = 0;                            // shared border (data is simplified)
  // enclaves (e.g. Lesotho in South Africa): vertex of one inside the other
  if (km > 0) {
    const [lng, lat] = a.geometry.coordinates[0][0][0];
    const [lng2, lat2] = b.geometry.coordinates[0][0][0];
    if (b.geometry.coordinates.some(p => pointInRing(lng, lat, p[0])) ||
        a.geometry.coordinates.some(p => pointInRing(lng2, lat2, p[0]))) km = 0;
  }
  return km;
}

// ---------- state ----------
let features = [], byName = new Map(), searchIndex = [], answerPool = [];
let world = null;
let mode = 'daily';        // 'daily' | 'custom'
let game = null;          // { answer, guesses:[{f, km}], hints, won, lost, day, bots }
let store = loadStore();
let DIST = null, fIndex = new Map();
function distKm(a, b){
  if (a === b) return 0;
  const i = fIndex.get(a), j = fIndex.get(b);
  if (!DIST || i === undefined || j === undefined) return borderDistance(a, b);
  const [x, y] = i < j ? [i, j] : [j, i], n = DIST.n;
  return DIST.d[x * n - x * (x + 1) / 2 + (y - x - 1)];
}

// settings + key bindings
const ACTIONS = [
  ['focus', 'Jump to the guess box', '/'],
  ['hint', 'Use a hint', 'h'],
  ['newgame', 'New custom game', 'n'],
  ['daily', 'Back to the daily', 'd'],
  ['stats', 'Stats', 's'],
  ['help', 'How to play', '?'],
  ['settings', 'Settings', ','],
  ['left', 'Spin globe left', 'ArrowLeft'],
  ['right', 'Spin globe right', 'ArrowRight'],
  ['up', 'Tilt globe up', 'ArrowUp'],
  ['down', 'Tilt globe down', 'ArrowDown'],
  ['zoomin', 'Zoom in', '='],
  ['zoomout', 'Zoom out', '-'],
];
const DEFAULT_SETTINGS = () => ({ keys: Object.fromEntries(ACTIONS.map(a => [a[0], a[2]])), units: 'km', autospin: true, borders: true });
let settings = Object.assign(DEFAULT_SETTINGS(), store.settings || {});
settings.keys = Object.assign(DEFAULT_SETTINGS().keys, (store.settings || {}).keys || {});
function saveSettings(){ store.settings = settings; saveStore(); }

// custom games
const REGIONS = ['Anywhere', 'Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
const SKILLS = {
  easy:   { label: 'Easy',   noise: 0.85, tol: 3000 },   // ~14 guesses on average
  medium: { label: 'Medium', noise: 0.6,  tol: 1000 },   // ~9
  hard:   { label: 'Hard',   noise: 0.5,  tol: 600 },    // ~6
  expert: { label: 'Expert', noise: 0.1,  tol: 80 },     // ~3-4
};
const BOT_NAMES = [['Pip', '#7b61ff'], ['Nova', '#00a99d'], ['Rook', '#e0559a'], ['Juno', '#3c8dde'], ['Taz', '#8a5a2b']];
let custom = Object.assign({ bots: 2, skill: 'medium', region: 'Anywhere' }, store.custom || {});

function loadStore(){
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}
function saveStore(){ try { localStorage.setItem(STORE, JSON.stringify(store)); } catch {} }
store.stats = store.stats || { played: 0, wins: 0, streak: 0, best: 0, lastWinDay: null, dist: {} };

function newGame(m){
  mode = m;
  const today = dayIndex();
  if (m === 'daily') {
    const order = answerPool.map((f, i) => i);
    const rnd = mulberry32(0xEA27);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const answer = answerPool[order[((today % order.length) + order.length) % order.length]];
    const saved = store.daily && store.daily.day === today ? store.daily : null;
    game = { day: today, answer, guesses: [], hints: saved ? saved.hints : 0, won: false, lost: false, bots: [] };
    if (saved) for (const n of saved.guesses) { const f = byName.get(n); if (f) addGuess(f, true); }
  } else {
    const pool = poolFor(custom.region);
    let answer;
    do { answer = pool[Math.floor(Math.random() * pool.length)]; }
    while (game && answer === game.answer && pool.length > 1);
    game = { day: null, answer, guesses: [], hints: 0, won: false, lost: false, cfg: { ...custom },
      bots: BOT_NAMES.slice(0, custom.bots).map(([name, color]) => ({ name, color, guesses: [], found: false })) };
  }
  botsBusy = false;
  render();
}

function poolFor(region){
  const p = region && region !== 'Anywhere' ? answerPool.filter(f => f.properties.k === region) : answerPool;
  return p.length ? p : answerPool;
}
const isOver = () => game.won || game.lost;

// ---- bots: each one only learns from its own guesses ----
let botsBusy = false;
function botPick(bot){
  const sk = SKILLS[game.cfg.skill] || SKILLS.medium;
  const pool = poolFor(game.cfg.region);
  const tried = new Set(bot.guesses.map(g => g.f));
  const open = pool.filter(f => !tried.has(f));
  if (!open.length) return null;
  const any = () => open[Math.floor(Math.random() * open.length)];
  if (!bot.guesses.length) return any();
  const best = bot.guesses.reduce((a, b) => (b.km < a.km ? b : a));
  const wander = () => {                          // look around its warmest guess
    const near = open.filter(f => distKm(f, best.f) <= best.km * 1.5 + 800);
    return near.length ? near[Math.floor(Math.random() * near.length)] : any();
  };
  if (Math.random() < sk.noise) return wander();
  const fits = open.filter(f => bot.guesses.every(g => Math.abs(distKm(f, g.f) - g.km) <= sk.tol + g.km * 0.05));
  return fits.length ? fits[Math.floor(Math.random() * fits.length)] : wander();
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function botsTurn(){
  if (!game.bots.length || isOver()) return;
  botsBusy = true; render();
  const g0 = game;
  for (const bot of game.bots) {
    await wait(420);
    if (game !== g0) return;                      // a new game started meanwhile
    const f = botPick(bot);
    if (!f) continue;
    const km = f === game.answer ? -1 : distKm(f, game.answer);
    bot.guesses.push({ f, km });
    if (km < 0) {
      bot.found = true; game.lost = true; game.winner = bot;
      botsBusy = false; render();
      flyTo(game.answer);
      toast(`🤖 ${bot.name} found it first: ${game.answer.properties.n}`, 3000);
      setTimeout(() => openStats(true), 1800);
      return;
    }
    renderRivals();
  }
  botsBusy = false; render();
  $('#guess-input').focus({ preventScroll: true });
}
function renderRivals(){
  const box = $('#rivals');
  if (!game.bots || !game.bots.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '';
  for (const b of game.bots) {
    const best = b.guesses.length ? Math.min(...b.guesses.map(g => g.km)) : null;
    const chip = document.createElement('div');
    chip.className = 'rival' + (b.found ? ' won' : '');
    const temp = best === null ? 'Thinking' : best < 0 ? 'Found it!' : tempFor(best).t;
    chip.style.setProperty('--bc', b.color);
    chip.style.setProperty('--c', best === null ? '#cfd8e6' : best < 0 ? '#d6232f' : colorFor(best));
    chip.innerHTML = `<span class="ava">${b.name[0]}</span><span class="rn"></span><span class="rt"><i></i>${temp}</span><span class="rg">${b.guesses.length}</span>`;
    chip.querySelector('.rn').textContent = b.name;
    chip.title = `${b.name}: ${b.guesses.length} guesses, warmest ${temp}`;
    box.appendChild(chip);
  }
}

function persist(){
  if (mode !== 'daily') return;
  store.daily = { day: game.day, guesses: game.guesses.map(g => g.f.properties.n), hints: game.hints, won: game.won };
  saveStore();
}

function addGuess(f, replay = false){
  if (isOver() || game.guesses.some(g => g.f === f)) return false;
  const km = f === game.answer ? 0 : distKm(f, game.answer);
  game.guesses.push({ f, km: f === game.answer ? -1 : km });
  if (f === game.answer) {
    game.won = true;
    if (!replay && mode === 'daily') recordWin();
  }
  if (!replay) { persist(); }
  return true;
}

function recordWin(){
  const s = store.stats, n = game.guesses.length;
  s.played++; s.wins++;
  s.streak = s.lastWinDay === game.day - 1 ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak);
  s.lastWinDay = game.day;
  s.dist[n] = (s.dist[n] || 0) + 1;
  s.totalGuesses = (s.totalGuesses || 0) + n;
  saveStore();
}

// ---------- globe ----------
const SAND = '#f4e4d0', SAND_SIDE = 'rgba(200,160,120,.35)', STROKE = '#dcc2a6';
function guessOf(f){ return game && game.guesses.find(g => g.f === f); }
function capColor(f){
  const g = guessOf(f);
  if (!g) return f === hovered ? '#ffe9cf' : SAND;
  return g.km < 0 ? '#d6232f' : colorFor(g.km);
}
let hovered = null;
function strokeFor(f){ return settings.borders || guessOf(f) ? STROKE : SAND; }
function altFor(f){ const g = guessOf(f); return g ? (g.km < 0 ? 0.06 : 0.018) : (f === hovered ? 0.012 : 0.006); }

function initGlobe(){
  const el = $('#globe');
  world = Globe({ animateIn: true })(el)
    .backgroundColor('rgba(0,0,0,0)')
    .showGlobe(true)
    .showAtmosphere(true)
    .atmosphereColor('#ffb98a')
    .atmosphereAltitude(0.16)
    .polygonsData(features)
    .polygonCapColor(capColor)
    .polygonSideColor(() => SAND_SIDE)
    .polygonStrokeColor(strokeFor)
    .polygonAltitude(altFor)
    .polygonsTransitionDuration(450)
    .polygonLabel(f => {
      const g = guessOf(f);
      const name = f.properties.n;
      if (!g) return '';                          // never reveal unguessed names
      if (g.km < 0) return `<div class="glabel"><b>${name}</b> · found it!</div>`;
      return `<div class="glabel"><b>${name}</b> · ${tempFor(g.km).t} · ${fmtKm(g.km)}</div>`;
    })
    .onPolygonHover(f => { hovered = f && guessOf(f) ? f : null; refreshGlobe(); el.style.cursor = hovered ? 'pointer' : ''; })
    .onPolygonClick(f => { if (f && guessOf(f)) flyTo(f); });

  const mat = world.globeMaterial();
  mat.color && mat.color.set('#bfe0f2');
  if (mat.emissive) { mat.emissive.set('#9fc9e6'); mat.emissiveIntensity = 0.25; }
  if ('shininess' in mat) mat.shininess = 6;

  const ctl = world.controls();
  ctl.autoRotate = !!settings.autospin; ctl.autoRotateSpeed = 0.5;
  el.addEventListener('pointerdown', () => { ctl.autoRotate = false; }, { once: true });
  world.pointOfView({ lat: 20, lng: 10, altitude: 2.3 });

  const fit = () => world.width(el.clientWidth).height(el.clientHeight);
  new ResizeObserver(fit).observe(el);
  fit();
}
function refreshGlobe(){
  if (!world) return;
  world.polygonCapColor(f => capColor(f)).polygonAltitude(f => altFor(f)).polygonStrokeColor(f => strokeFor(f));
}
function flyTo(f, alt){
  prepGeom(f);
  const a = alt || Math.max(0.9, Math.min(2.4, f._span / 22 + 0.8));
  world.controls().autoRotate = false;
  world.pointOfView({ lat: f._lat, lng: f._lng, altitude: a }, 1100);
}

// ---------- UI ----------
let toastT;
function toast(msg, ms = 1800){
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

function modeLabel(){
  if (mode === 'daily') return `Daily #${game.day + 1}`;
  const c = game.cfg, where = c.region !== 'Anywhere' ? ` · ${c.region}` : '';
  return c.bots ? `Custom · ${c.bots} ${SKILLS[c.skill].label} bot${c.bots > 1 ? 's' : ''}${where}` : `Practice${where}`;
}
function render(){
  $('#mode-tag').textContent = modeLabel();
  $('#btn-mode').classList.toggle('on', mode === 'custom');
  const n = game.guesses.length;
  $('#guess-count').textContent = n === 1 ? '1 guess' : `${n} guesses`;

  const list = $('#guess-list');
  list.innerHTML = '';
  const sorted = [...game.guesses].sort((a, b) => a.km - b.km);
  const latest = game.guesses[n - 1];
  for (const g of sorted) {
    const li = document.createElement('li');
    const win = g.km < 0;
    const t = win ? { t: 'Found it', c: '#d6232f' } : tempFor(g.km);
    li.style.setProperty('--c', win ? '#fff' : colorFor(g.km));
    if (win) li.classList.add('win');
    if (g === latest && !win) li.classList.add('latest');
    li.innerHTML = `<span class="dot"></span><span class="nm"></span><span class="temp">${t.t}</span><span class="km">${win ? '🎯' : fmtKm(g.km)}</span>`;
    li.querySelector('.nm').textContent = g.f.properties.n;
    li.addEventListener('click', () => flyTo(g.f));
    list.appendChild(li);
  }

  renderRivals();

  // thermometer: best non-winning (or win) distance
  const best = game.won ? 0 : (n ? Math.min(...game.guesses.map(g => g.km)) : null);
  const fill = $('#thermo-fill'), lab = $('#thermo-label');
  if (best === null) { fill.style.height = '0%'; lab.textContent = 'No guesses'; document.querySelector('.thermo-bulb').style.setProperty('--bulb', '#cfd8e6'); }
  else {
    const pct = Math.max(6, 100 - Math.sqrt(Math.min(best, 12000) / 12000) * 100);
    const c = game.won ? '#d6232f' : colorFor(best);
    fill.style.height = pct + '%'; fill.style.background = c;
    document.querySelector('.thermo-bulb').style.setProperty('--bulb', c);
    lab.textContent = game.won ? 'Found it!' : tempFor(best).t;
  }

  // hint button
  const hb = $('#btn-hint');
  const p = game.answer.properties;
  if (isOver()) { hb.disabled = true; hb.textContent = `It was ${p.n}`; }
  else if (game.hints >= 2) { hb.disabled = true; hb.textContent = `Hint: ${p.s}`; }
  else if (game.hints === 1) {
    hb.disabled = n < 6;
    hb.textContent = n < 6 ? `Hint: in ${p.k} · more after 6 guesses` : `Hint: in ${p.k} · one more?`;
  } else {
    hb.disabled = n < 3;
    hb.textContent = n < 3 ? 'Hint unlocks after 3 guesses' : 'Need a hint?';
  }

  $('#guess-input').disabled = $('#guess-btn').disabled = isOver() || botsBusy;
  $('#guess-input').placeholder = isOver() ? (mode === 'daily' ? 'Come back tomorrow for a new country' : 'Tap ∞ for another game')
    : botsBusy ? 'Bots are guessing…' : 'Type a country';
  refreshGlobe();
}

// spelling correction only: nothing is suggested while typing
let sugIdx = -1, sugItems = [];
function showDidYouMean(alt){
  const ul = $('#suggest');
  sugItems = alt; sugFuzzy = true;
  ul.innerHTML = '';
  const h = document.createElement('li'); h.className = 'dym'; h.textContent = 'Did you mean…'; ul.appendChild(h);
  alt.forEach(x => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.textContent = x.f.properties.n;
    if (guessOf(x.f)) li.classList.add('used');
    li.addEventListener('pointerdown', ev => { ev.preventDefault(); pick(x.f); });
    ul.appendChild(li);
  });
  sugIdx = 0; markSug(); ul.hidden = false;
}
function markSug(){ [...$('#suggest').querySelectorAll('li:not(.dym)')].forEach((li, i) => li.setAttribute('aria-selected', i === sugIdx)); }
let sugFuzzy = false;
function lev(a, b){                               // edit distance (adjacent swaps count as 1)
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + 1);
  }
  return d[m][n];
}
function fuzzy(q){                                // closest spellings for a misspelled guess
  const best = new Map();
  for (const e of searchIndex) {
    let d = lev(q, e.key);
    if (d > Math.max(1, Math.floor(e.key.length * 0.3))) continue;   // whole-name typos only, never partial names
    const cur = best.get(e.f);
    if (!cur || d < cur.d) best.set(e.f, { f: e.f, alias: e.alias, d });
  }
  return [...best.values()].sort((a, b) => a.d - b.d).slice(0, 3);
}
function hideSuggest(){ $('#suggest').hidden = true; sugItems = []; sugIdx = -1; sugFuzzy = false; }
function pick(f){ $('#guess-input').value = f.properties.n; hideSuggest(); submit(); }

function resolve(text){
  const q = norm(text);
  if (!q) return null;
  const exact = searchIndex.find(e => e.key === q);
  if (exact) return exact.f;
  return null;
}

function submit(){
  if (isOver() || botsBusy) return;
  const input = $('#guess-input');
  let f = resolve(input.value);
  if (!f && sugFuzzy && sugItems.length && !$('#suggest').hidden) f = sugItems[sugIdx].f;  // Enter confirms the correction shown
  if (!f) {
    const q = norm(input.value), alt = q.length >= 3 ? fuzzy(q) : [];
    if (alt.length) { showDidYouMean(alt); toast(`Did you mean ${alt[0].f.properties.n}?`, 2600); shake(); return; }
    toast(input.value.trim() ? "That's not on our map. Check the spelling" : 'Type a country first'); shake(); return;
  }
  if (guessOf(f)) { toast(`Already guessed ${f.properties.n}`); input.value = ''; hideSuggest(); return; }
  addGuess(f);
  input.value = ''; hideSuggest();
  const g = guessOf(f);
  render();
  if (game.won) {
    flyTo(f);
    toast(`🎯 ${f.properties.n}! ${game.guesses.length} ${game.guesses.length === 1 ? 'guess' : 'guesses'}`, 2600);
    setTimeout(() => openStats(true), 1600);
  } else {
    flyTo(f, Math.max(1.6, world.pointOfView().altitude));
    toast(`${f.properties.n}: ${tempFor(g.km).t}, ${fmtKm(g.km)} away`);
    botsTurn();
  }
}
function shake(){ const i = $('#guess-input'); i.animate([{transform:'translateX(0)'},{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'translateX(0)'}],{duration:220}); }

// stats + share
function openStats(justWon){
  const s = store.stats;
  $('#st-played').textContent = s.played;
  $('#st-avg').textContent = s.wins ? (s.totalGuesses / s.wins).toFixed(1) : '–';
  const alive = s.lastWinDay !== null && dayIndex() - s.lastWinDay <= 1;
  $('#st-streak').textContent = alive ? s.streak : 0;
  $('#st-best').textContent = s.best;

  const buckets = [['1–3', 1, 3], ['4–6', 4, 6], ['7–10', 7, 10], ['11–15', 11, 15], ['16+', 16, 1e9]];
  const counts = buckets.map(([, lo, hi]) => Object.entries(s.dist).reduce((t, [k, v]) => t + (k >= lo && k <= hi ? v : 0), 0));
  const max = Math.max(1, ...counts);
  const mine = mode === 'daily' && game.won ? game.guesses.length : null;
  $('#dist').innerHTML = buckets.map(([lab, lo, hi], i) =>
    `<div class="row"><span>${lab}</span><div class="bar${mine && mine >= lo && mine <= hi ? ' me' : ''}" style="width:${Math.max(8, counts[i] / max * 100)}%">${counts[i]}</div></div>`).join('');

  const wl = $('#win-line');
  if (isOver()) {
    wl.hidden = false;
    const n = game.guesses.length;
    const bots = game.bots.length ? ` You beat ${game.bots.length} ${SKILLS[game.cfg.skill].label} bot${game.bots.length > 1 ? 's' : ''}.` : '';
    wl.innerHTML = game.won
      ? `The mystery country was <b></b>. You found it in ${n} ${n === 1 ? 'guess' : 'guesses'}${game.hints ? ` with ${game.hints} hint${game.hints > 1 ? 's' : ''}` : ''}.${bots}`
      : `The mystery country was <b></b>. 🤖 <span></span> found it first in ${game.winner.guesses.length} guesses. You had ${n}.`;
    wl.querySelector('b').textContent = game.answer.properties.n;
    if (game.lost) wl.querySelector('span').textContent = game.winner.name;
  } else wl.hidden = true;
  $('#stats-title').textContent = justWon ? (game.won ? 'Found it!' : 'Beaten to it!') : 'Your stats';
  $('#btn-share').hidden = !game.won;
  $('#btn-practice').hidden = !isOver();
  $('#btn-practice').textContent = mode === 'daily' ? 'Custom game' : 'Play again';
  $('#next-wrap').hidden = !(mode === 'daily' && game.won);
  $('#dlg-stats').showModal();
}
function tickNext(){
  const now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((t - now) / 1000));
  $('#next-time').textContent = [s / 3600, s % 3600 / 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
  if (mode === 'daily' && game && game.day !== dayIndex()) newGame('daily');
}
function shareText(){
  const emo = g => { if (g.km < 0) return '🎯'; const t = tempFor(g.km).t; return t === 'Scorching' ? '🟥' : t === 'Hot' || t === 'Warm' ? '🟧' : t === 'Mild' ? '🟨' : '🟦'; };
  const n = game.guesses.length;
  const head = mode === 'daily' ? `Warmer #${game.day + 1}` : `Warmer (${modeLabel().toLowerCase()})`;
  const trail = game.guesses.map(emo).join('');
  const url = location.origin + location.pathname.replace(/index\.html$/, '');
  return `${head} 🌡️\nFound it in ${n} ${n === 1 ? 'guess' : 'guesses'}${game.hints ? ` (${game.hints} hint${game.hints > 1 ? 's' : ''})` : ''}\n${trail}\n${url}`;
}
async function share(){
  const text = shareText();
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied! Paste it anywhere'); }
  catch { prompt('Copy your result:', text); }
}

// ---------- custom game dialog ----------
function segment(el, value, onPick){
  el.querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === String(value));
    b.onclick = () => { onPick(b.dataset.v); segment(el, b.dataset.v, onPick); };
  });
}
function openCustom(){
  const draw = () => {
    segment($('#cg-bots'), custom.bots, v => { custom.bots = +v; draw(); });
    segment($('#cg-skill'), custom.skill, v => { custom.skill = v; draw(); });
    $('#cg-skill').classList.toggle('off', custom.bots === 0);
    $('#cg-region').value = custom.region;
    $('#cg-summary').textContent = custom.bots
      ? `Race ${custom.bots} ${SKILLS[custom.skill].label.toLowerCase()} bot${custom.bots > 1 ? 's' : ''}. You guess first, then each bot takes a turn. First to find the country wins.`
      : 'Solo practice with a random country. No stats, no pressure.';
  };
  draw();
  $('#cg-daily').hidden = mode === 'daily';
  $('#dlg-custom').showModal();
}
function bindCustom(){
  $('#cg-region').innerHTML = REGIONS.map(r => `<option>${r}</option>`).join('');
  $('#cg-region').addEventListener('change', e => { custom.region = e.target.value; });
  $('#cg-start').addEventListener('click', () => { $('#dlg-custom').close(); startCustom(); });
  $('#cg-daily').addEventListener('click', () => { $('#dlg-custom').close(); backToDaily(); });
}
function startCustom(){
  store.custom = custom; saveStore();
  newGame('custom');
  world.pointOfView({ altitude: 2.3 }, 800);
  toast(game.bots.length ? `Go! ${game.bots.map(b => b.name).join(', ')} ${game.bots.length > 1 ? 'are' : 'is'} racing you` : 'Practice round: a random country');
}
function backToDaily(){
  if (mode === 'daily') return;
  newGame('daily');
  world.pointOfView({ altitude: 2.3 }, 800);
  toast(`Back to Daily #${game.day + 1}`);
}

// ---------- settings dialog + hotkeys ----------
const keyLabel = k => !k ? '—' : ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Space', Escape: 'Esc' })[k] || (k.length === 1 ? k.toUpperCase() : k);
const keyOf = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
let capturing = null;
function openSettings(){ drawSettings(); $('#dlg-settings').showModal(); }
function drawSettings(){
  const list = $('#keybinds');
  list.innerHTML = '';
  for (const [id, label] of ACTIONS) {
    const row = document.createElement('div');
    row.className = 'kb-row';
    row.innerHTML = `<span></span><button type="button" class="kb${capturing === id ? ' cap' : ''}">${capturing === id ? 'Press a key…' : keyLabel(settings.keys[id])}</button>`;
    row.querySelector('span').textContent = label;
    row.querySelector('button').addEventListener('click', () => { capturing = capturing === id ? null : id; drawSettings(); });
    list.appendChild(row);
  }
  segment($('#set-units'), settings.units, v => { settings.units = v; saveSettings(); render(); });
  $('#set-spin').checked = settings.autospin;
  $('#set-borders').checked = settings.borders;
}
function bindSettings(){
  $('#set-spin').addEventListener('change', e => {
    settings.autospin = e.target.checked; saveSettings();
    world.controls().autoRotate = settings.autospin;
  });
  $('#set-borders').addEventListener('change', e => { settings.borders = e.target.checked; saveSettings(); refreshGlobe(); });
  $('#set-reset').addEventListener('click', () => {
    settings = DEFAULT_SETTINGS(); capturing = null; saveSettings(); drawSettings(); render();
    world.controls().autoRotate = settings.autospin;
    toast('Settings reset');
  });
  $('#dlg-settings').addEventListener('close', () => { capturing = null; });
}
function onHotkey(e){
  if (capturing) {                                 // rebinding a key
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { capturing = null; drawSettings(); return; }
    if (['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Enter'].includes(e.key)) return;
    const k = (e.key === 'Backspace' || e.key === 'Delete') ? '' : keyOf(e);
    if (k) for (const id in settings.keys) if (id !== capturing && settings.keys[id] === k) settings.keys[id] = settings.keys[capturing];  // swap
    settings.keys[capturing] = k;
    capturing = null; saveSettings(); drawSettings();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  if (e.target.matches('input, select, textarea')) {
    if (e.key === 'Escape') { hideSuggest(); e.target.blur(); }
    return;
  }
  const k = keyOf(e);
  const act = Object.keys(settings.keys).find(id => settings.keys[id] && settings.keys[id] === k);
  if (!act) return;
  e.preventDefault();
  const pov = world.pointOfView(), step = Math.max(4, pov.altitude * 9);
  const look = o => { world.controls().autoRotate = false; world.pointOfView({ ...pov, ...o }, 280); };
  switch (act) {
    case 'focus': $('#guess-input').focus(); break;
    case 'hint': if (!$('#btn-hint').disabled) $('#btn-hint').click(); break;
    case 'newgame': openCustom(); break;
    case 'daily': backToDaily(); break;
    case 'stats': openStats(false); break;
    case 'help': $('#dlg-help').showModal(); break;
    case 'settings': openSettings(); break;
    case 'left': look({ lng: pov.lng - step }); break;
    case 'right': look({ lng: pov.lng + step }); break;
    case 'up': look({ lat: Math.min(85, pov.lat + step) }); break;
    case 'down': look({ lat: Math.max(-85, pov.lat - step) }); break;
    case 'zoomin': look({ altitude: Math.max(0.6, pov.altitude * 0.8) }); break;
    case 'zoomout': look({ altitude: Math.min(4, pov.altitude * 1.25) }); break;
  }
}

// ---------- wire up ----------
function bind(){
  const input = $('#guess-input');
  input.addEventListener('input', hideSuggest);
  input.addEventListener('keydown', e => {
    if ($('#suggest').hidden) return;
    if (e.key === 'ArrowDown') { sugIdx = (sugIdx + 1) % sugItems.length; markSug(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sugIdx = (sugIdx - 1 + sugItems.length) % sugItems.length; markSug(); e.preventDefault(); }
    else if (e.key === 'Escape') hideSuggest();
  });
  $('#guess-form').addEventListener('submit', e => { e.preventDefault(); submit(); });
  $('#btn-hint').addEventListener('click', () => {
    if (isOver()) return;
    game.hints++; persist(); render();
    const p = game.answer.properties;
    toast(game.hints === 1 ? `It's in ${p.k}` : `It's in ${p.s}`, 2600);
  });
  $('#btn-help').addEventListener('click', () => $('#dlg-help').showModal());
  $('#btn-stats').addEventListener('click', () => openStats(false));
  $('#btn-mode').addEventListener('click', openCustom);
  $('#btn-settings').addEventListener('click', openSettings);
  bindCustom();
  bindSettings();
  document.addEventListener('keydown', onHotkey);
  $('#btn-share').addEventListener('click', share);
  $('#btn-practice').addEventListener('click', () => {
    $('#dlg-stats').close();
    if (mode === 'daily') return openCustom();
    startCustom();
  });
  document.querySelectorAll('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  setInterval(tickNext, 1000); tickNext();
}

async function boot(){
  const [data, dist] = await Promise.all([
    fetch('data/countries.json').then(r => r.json()),
    fetch('data/dist.json').then(r => r.json()).catch(() => null),
  ]);
  features = data.features;
  features.forEach((f, i) => fIndex.set(f, i));
  if (dist && dist.n === features.length && dist.names.every((n, i) => n === features[i].properties.n)) DIST = dist;
  for (const f of features) {
    const n = f.properties.n;
    byName.set(n, f);
    searchIndex.push({ key: norm(n), f, alias: null });
    if (f.properties.a && f.properties.a !== n) searchIndex.push({ key: norm(f.properties.a), f, alias: f.properties.a });
    for (const a of ALIASES[n] || []) searchIndex.push({ key: norm(a), f, alias: a });
  }
  const answerTypes = new Set(['Sovereign country', 'Country', 'Sovereignty', 'Disputed']);
  for (const f of features) prepGeom(f);
  answerPool = features.filter(f => answerTypes.has(f.properties.t) && !NOT_ANSWERS.has(f.properties.n)
    && f.properties.n !== 'Falkland Islands' && f._area > 0.6)
    .sort((a, b) => a.properties.n.localeCompare(b.properties.n));

  newGame('daily');
  initGlobe();
  $('#loading').remove();
  bind();
  render();
  if (!store.seenHelp) { store.seenHelp = true; saveStore(); $('#dlg-help').showModal(); }
  else if (isOver()) setTimeout(() => openStats(false), 600);
  if (game.guesses.length) flyTo(game.guesses[game.guesses.length - 1].f, 2);
}

// expose a tiny debug hook for testing
window.__warmer = { get game(){ return game; }, get pool(){ return answerPool; }, get settings(){ return settings; }, SKILLS, borderDistance, distKm, botPick, byName: n => byName.get(n) };
boot().catch(err => { console.error(err); $('#loading').textContent = 'Could not load the map. Please refresh.'; });
})();
