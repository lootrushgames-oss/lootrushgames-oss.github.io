// Propwash - an original LootRush game. Grow your plane on the pier, launch off the ramp, glide as far as you can.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TIERS, UPGRADES, tierFor, upgradeCost, stats, trackLength, goalDistance, coinsFor, applyGate, gateLabel, gateGood,
  generateTrack, generateFlight, flightStep, ringBoost, rng } from './economy.js';
import { createWorld, Particles, Trail, WATER_Y, PALETTES } from './scene.js';
import { loadAll, makePlane, Instancer, mtx } from './assets.js';
import { initAudio, sfx, engineStart, engineSet, engineStop, setMuted, isMuted } from './audio.js';

const $ = s => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;
const SAVE_KEY = 'propwash:v1:save';

// ---------------- save ----------------
function defaultSave() { return { v: 1, coins: 0, level: 1, upg: {}, best: {}, fleet: 0, muted: false, runs: 0 }; }
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s || s.v !== 1) return defaultSave();
    const d = defaultSave();
    d.coins = Math.max(0, Math.floor(+s.coins || 0));
    d.level = Math.max(1, Math.min(999, Math.floor(+s.level || 1)));
    for (const u of UPGRADES) d.upg[u.id] = Math.max(0, Math.min(u.max, Math.floor(+(s.upg || {})[u.id] || 0)));
    if (s.best && typeof s.best === 'object') for (const k in s.best) if (+s.best[k] > 0) d.best[k] = Math.floor(+s.best[k]);
    d.fleet = Math.max(0, Math.min(TIERS.length - 1, Math.floor(+s.fleet || 0)));
    d.muted = !!s.muted; d.runs = Math.floor(+s.runs || 0);
    return d;
  } catch (_) { return defaultSave(); }
}
const save = loadSave();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
setMuted(save.muted);

// ---------------- renderer ----------------
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const world = createWorld(renderer);
const { scene } = world;
if (isTouch) world.sun.shadow.mapSize.set(1024, 1024);
const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 4000);
const particles = new Particles(900); scene.add(particles.points);

// seagull flocks: one instanced draw call, wings flap in the vertex shader
const gullUniforms = { uTime: { value: 0 } };
const gulls = (() => {
  const g = new THREE.BufferGeometry();
  const v = [0,0,0.25, 0,0.06,-0.35, 0.09,0,0,  0,0,0.25, -0.09,0,0, 0,0.06,-0.35,
    0.06,0.02,0.1, 0.9,0.12,-0.05, 0.06,0.02,-0.15,  -0.06,0.02,0.1, -0.06,0.02,-0.15, -0.9,0.12,-0.05,
    0.9,0.12,-0.05, 1.5,-0.05,-0.2, 0.75,0.1,-0.15,  -0.9,0.12,-0.05, -0.75,0.1,-0.15, -1.5,-0.05,-0.2];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = gullUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float ph = uTime * 7.0 + float(gl_InstanceID) * 1.7;
       float wx = abs(position.x);
       transformed.y += sin(ph) * wx * wx * 0.45;`);
  };
  const im = new THREE.InstancedMesh(g, m, 24); im.frustumCulled = false; im.castShadow = false;
  return im;
})();
scene.add(gulls);
const gullState = Array.from({ length: 24 }, (_, i) => ({ flock: Math.floor(i / 6), ox: (Math.random() - 0.5) * 8, oy: (Math.random() - 0.5) * 2.5, oz: (Math.random() - 0.5) * 8, ph: Math.random() * 6 }));
function updateGulls(t, focus) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  gullState.forEach((g, i) => {
    const f = g.flock, R = 60 + f * 25, sp = 0.05 + f * 0.01, a = t * sp * (f % 2 ? 1 : -1) + f * 1.6;
    const cx = Math.sin(a) * R + (f % 2 ? 30 : -30), cz = focus.z - 60 - f * 45 + Math.cos(a) * R * 0.5;
    const x = cx + g.ox + Math.sin(t * 0.7 + g.ph) * 1.5, y = 16 + f * 4 + g.oy + Math.sin(t * 0.9 + g.ph) * 0.8, z = cz + g.oz;
    e.set(0, a + (f % 2 ? Math.PI / 2 : -Math.PI / 2) + Math.PI, Math.sin(t + g.ph) * 0.2);
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(1.4, 1.4, 1.4));
    gulls.setMatrixAt(i, m);
  });
  gulls.instanceMatrix.needsUpdate = true;
  gullUniforms.uTime.value = t;
}

let composer = null, bloom = null;
if (!isTouch) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  composer?.setSize(w, h);
  camera.aspect = w / h;
  const a = camera.aspect;
  camera.fov = a < 1 ? Math.min(82, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(34)) / a) * 180 / Math.PI) : 55;
  camera.updateProjectionMatrix();
  particles.mat.uniforms.uScale.value = h * renderer.getPixelRatio() * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
}
addEventListener('resize', resize); resize();

// ---------------- state ----------------
let A = null;                       // loaded assets
let state = 'loading';
const L = {};                       // current level objects
const P = {                          // player plane
  root: new THREE.Group(), model: null, props: [], tier: 0, x: 0, tx: 0, y: 1.7, z: 0, v: 0, vy: 0, roll: 0, pitch: 0,
  cogs: 0, trails: [new Trail(36, 0.1, '#ffffff', 0.55), new Trail(36, 0.1, '#ffffff', 0.55)], span: 3, bottom: 0.6,
};
scene.add(P.root);
P.trails.forEach(t => scene.add(t.mesh));
const run = { timing: 1, rings: 0, distance: 0, lipZ: 0, launchT: 0, needle: 0, crashed: false, endT: 0, reached: false, flightItems: [], shake: 0, slow: 1, rampT: 0, popT: 0, upgT: 0 };
const camPos = new THREE.Vector3(0, 6, 12), camLook = new THREE.Vector3();
let time = 0;

// ---------------- plane models ----------------
const planeInfo = {};
function prepPlaneInfo() {
  for (const t of TIERS) {
    const src = A.planes[t.id];
    const box = new THREE.Box3().setFromObject(src);
    planeInfo[t.id] = { span: box.max.x - box.min.x, bottom: -box.min.y, tail: box.max.z, jet: t.id === 'comet' || t.id === 'aurora' };
  }
}
function setTier(t, fx = false) {
  const id = TIERS[t].id;
  if (P.model) P.root.remove(P.model);
  const m = makePlane(A.planes[id]);
  P.model = m.group; P.props = m.props; P.tier = t;
  P.root.add(P.model);
  P.span = planeInfo[id].span; P.bottom = planeInfo[id].bottom;
  if (fx) {
    run.popT = 0.0001;
    const c = P.root.position;
    particles.burst(c, 36, '#ffe27a', 9, 0.26, 0.8, { grow: 0.2 });
    particles.burst(c, 20, '#ffffff', 12, 0.3, 0.5, { flat: true, grow: 0.5 });
  }
}

// ---------------- level ----------------
// Everything buildLevel allocates (textures, materials, geometries) goes through own() so clearLevel can free it.
let owned = [];
const own = x => (owned.push(x), x);
function clearLevel() {
  for (const k of Object.keys(L)) {
    const o = L[k];
    if (o && o.group) { scene.remove(o.group); o.dispose?.(); }
    else if (o && o.isObject3D) { scene.remove(o); if (o.isInstancedMesh) o.dispose(); }
    else if (Array.isArray(o)) o.forEach(x => { if (x?.group) { scene.remove(x.group); x.dispose?.(); } else if (x?.isObject3D) scene.remove(x); });
    delete L[k];
  }
  for (const x of owned) { if (x.map) x.map.dispose(); x.dispose?.(); }
  owned = [];
}

function panelTexture(g) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  const good = gateGood(g);
  const gr = x.createLinearGradient(0, 0, 0, 192);
  if (good) { gr.addColorStop(0, 'rgba(90,240,190,0.85)'); gr.addColorStop(1, 'rgba(20,170,140,0.8)'); }
  else { gr.addColorStop(0, 'rgba(255,120,120,0.85)'); gr.addColorStop(1, 'rgba(210,50,80,0.8)'); }
  x.fillStyle = gr;
  const r = 22; x.beginPath(); x.roundRect(6, 6, 244, 180, r); x.fill();
  x.lineWidth = 6; x.strokeStyle = 'rgba(255,255,255,0.9)'; x.stroke();
  // shine
  const sh = x.createLinearGradient(0, 0, 256, 192); sh.addColorStop(0.0, 'rgba(255,255,255,0)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)');
  x.fillStyle = sh; x.beginPath(); x.roundRect(6, 6, 244, 180, r); x.fill();
  x.font = '900 92px "Baloo 2", "Arial Rounded MT Bold", system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = good ? 'rgba(0,90,70,0.55)' : 'rgba(110,0,30,0.55)';
  x.strokeText(gateLabel(g), 128, 92); x.fillStyle = '#fff'; x.fillText(gateLabel(g), 128, 92);
  x.font = '800 22px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.92)';
  x.fillText('COGS', 128, 158);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function bannerTexture(text, sub, color = '#ffcb2e') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = color; x.beginPath(); x.roundRect(8, 8, 496, 144, 30); x.fill();
  x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1b1f3b';
  x.font = '900 72px system-ui, sans-serif'; x.fillText(text, 256, sub ? 66 : 82);
  if (sub) { x.font = '800 32px system-ui, sans-serif'; x.fillText(sub, 256, 122); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const ISLANDS = [['island_a', 14], ['island_b', 9], ['island_c', 7], ['island_d', 11], ['island_e', 18]];

function buildLevel(level) {
  clearLevel();
  world.setPalette(Math.floor((level - 1) / 2) % PALETTES.length);
  const R = rng(level * 31 + 5);
  const tr = generateTrack(level);
  const len = tr.length;
  L.len = len; L.track = tr;
  // pier
  const segs = Math.ceil(len / 20);
  L.pier = new Instancer(A.env.pier, segs, { shadows: !isTouch });
  for (let i = 0; i < segs; i++) L.pier.add(mtx(0, 0, -10 - i * 20, 0, 1, -Math.PI / 2 * 0));
  L.pier.commit(); scene.add(L.pier.group);
  // ramp
  L.ramp = A.env.ramp.clone(); L.ramp.position.set(0, 0, -segs * 20); scene.add(L.ramp);
  run.lipZ = -segs * 20 - 16; L.rampZ = -segs * 20;
  L.len = segs * 20;
  // islands
  const placed = { island_a: [], island_b: [], island_c: [], island_d: [], island_e: [] };
  const lag = [];
  const put = (name, x, z, s, sy = s, ry = R() * 6.28) => {
    placed[name].push(mtx(x, WATER_Y, z, ry, 1).multiply(new THREE.Matrix4().makeScale(s, sy, s)));
    const rr = ISLANDS.find(i => i[0] === name)[1];
    lag.push({ x, z, r: rr * s * 1.55 });
  };
  put('island_e', 0, 40, 2.4, 0.95, 0.3);
  const spots = [];
  for (let z = -40; z > run.lipZ - 2600; z -= 70 + R() * 90) {
    for (const side of [-1, 1]) {
      if (R() < 0.25) continue;
      const nearFlight = z < run.lipZ;
      const x = side * ((nearFlight ? 70 : 55) + R() * (nearFlight ? 380 : 260));
      const [name, rad] = ISLANDS[Math.floor(R() * 4)];
      const s = 1.4 + R() * 1.8;
      if (spots.some(p => Math.hypot(p.x - x, p.z - z) < (p.r + rad * s) * 1.25)) continue;
      spots.push({ x, z, r: rad * s });
      put(name, x, z, s);
    }
  }
  L.islands = [];
  for (const [name] of ISLANDS) {
    if (!placed[name].length) continue;
    const ins = new Instancer(A.env[name], placed[name].length, { shadows: false });
    placed[name].forEach(m => ins.add(m)); ins.commit();
    scene.add(ins.group); L.islands.push(ins);
  }
  world.setLagoons(lag);
  // gates, cogs, crates
  const gates = tr.events.filter(e => e.type === 'gate');
  const cogs = tr.events.filter(e => e.type === 'cog');
  const crates = tr.events.filter(e => e.type === 'crates');
  L.gateFrames = new Instancer(A.env.gate, gates.length * 2);
  L.gates = [];
  L.panels = new THREE.Group(); scene.add(L.panels);
  const pg = own(new THREE.PlaneGeometry(4.75, 3.25));
  for (const g of gates) {
    const z = -g.z;
    L.gateFrames.add(mtx(-2.55, 0, z)); L.gateFrames.add(mtx(2.55, 0, z));
    const mk = (gg, x) => {
      const m = new THREE.Mesh(pg, own(new THREE.MeshBasicMaterial({ map: panelTexture(gg), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
      m.position.set(x, 2.0, z); m.renderOrder = 3; L.panels.add(m); return m;
    };
    L.gates.push({ z, left: g.left, right: g.right, pl: mk(g.left, -2.55), pr: mk(g.right, 2.55), done: false, fade: 0, chosen: null });
  }
  L.gateFrames.commit(); scene.add(L.gateFrames.group);
  L.cogs = new Instancer(A.env.gear, cogs.length, { shadows: !isTouch });
  L.cogList = cogs.map((c, i) => { L.cogs.add(mtx(c.x, 1.7, -c.z)); return { x: c.x, z: -c.z, alive: true, i }; });
  L.cogs.commit(); scene.add(L.cogs.group);
  L.crates = new Instancer(A.env.crates, Math.max(1, crates.length));
  L.crateList = crates.map((c, i) => { L.crates.add(mtx(c.side * 2.55, 0.06, -c.z)); return { side: c.side, z: -c.z, alive: true, i }; });
  L.crates.commit(); scene.add(L.crates.group);
  // decor buoys
  L.buoys = new Instancer(A.env.buoy, 40, { shadows: false });
  for (let i = 0; i < 18; i++) {
    const z = -R() * L.len, side = R() < 0.5 ? -1 : 1;
    L.buoys.add(mtx(side * (9 + R() * 25), WATER_Y + 0.2, z, R() * 6, 1.3));
  }
  // flight zone
  const fl = generateFlight(level);
  run.flightItems = fl.map(it => ({ ...it, z: run.lipZ - it.z, done: false }));
  const rings = run.flightItems.filter(i => i.type === 'ring');
  const stacks = run.flightItems.filter(i => i.type === 'stack');
  L.rings = new Instancer(A.env.ring, rings.length, { shadows: false });
  rings.forEach(r => { r.idx = L.rings.add(mtx(r.x, r.y, r.z)); });
  L.rings.commit(); scene.add(L.rings.group);
  L.ringGlow = new THREE.InstancedMesh(own(new THREE.CircleGeometry(2.0, 32)), own(new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), Math.max(1, rings.length));
  rings.forEach((r, i) => L.ringGlow.setMatrixAt(i, mtx(r.x, r.y, r.z)));
  L.ringGlow.count = rings.length; L.ringGlow.frustumCulled = false; scene.add(L.ringGlow);
  L.stacks = new Instancer(A.env.stack, Math.max(1, stacks.length), { shadows: false });
  stacks.forEach(s => L.stacks.add(mtx(s.x, WATER_Y, s.z, R() * 6).multiply(new THREE.Matrix4().makeScale(s.r, s.h, s.r))));
  L.stacks.commit(); scene.add(L.stacks.group);
  for (let i = 0; i < 16; i++) L.buoys.add(mtx((R() - 0.5) * 120, WATER_Y + 0.2, run.lipZ - 40 - R() * 1500, R() * 6, 1.5));
  L.buoys.commit(); scene.add(L.buoys.group);
  // goal + best markers
  const goal = goalDistance(level);
  L.goalZ = run.lipZ - goal;
  L.goal = new THREE.Group();
  const gm = new THREE.Mesh(own(new THREE.PlaneGeometry(16, 5)), own(new THREE.MeshBasicMaterial({ map: bannerTexture('GOAL', goal + ' m'), transparent: true, side: THREE.DoubleSide, toneMapped: false, fog: false })));
  gm.position.set(0, 18, 0); L.goal.add(gm);
  const wall = new THREE.Mesh(own(new THREE.PlaneGeometry(120, 30)), own(new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform float uT; varying vec2 vU; void main(){ float a = smoothstep(0.0, 0.18, vU.y) * pow(1.0 - vU.y, 1.5) * 0.28 * (0.55 + 0.45 * sin(vU.x * 60.0 + uT * 3.0)); a *= smoothstep(0.0, 0.15, vU.x) * smoothstep(1.0, 0.85, vU.x); gl_FragColor = vec4(1.0, 0.85, 0.3, a); }',
  })));
  wall.position.set(0, 9, 0); L.goal.add(wall); L.goalWall = wall;
  for (const sx of [-1, 1]) { const b = A.env.buoy.clone(); b.scale.setScalar(3.5); b.position.set(sx * 30, WATER_Y, 0); L.goal.add(b); }
  L.goal.position.set(0, 0, L.goalZ); scene.add(L.goal);
  const best = save.best[level];
  if (best && best > 30) {
    L.bestMark = new THREE.Mesh(own(new THREE.PlaneGeometry(9, 2.8)), own(new THREE.MeshBasicMaterial({ map: bannerTexture('BEST', best + ' m', '#9fe7ff'), transparent: true, side: THREE.DoubleSide, toneMapped: false, fog: false })));
    L.bestMark.position.set(-14, 11, run.lipZ - best); scene.add(L.bestMark);
  }
}

// ---------------- HUD helpers ----------------
const hud = $('#hud');
function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : String(Math.floor(n)); }
function refreshCoins() { document.querySelectorAll('[data-coins]').forEach(e => e.textContent = fmt(save.coins)); }
const v3 = new THREE.Vector3();
function popup(text, worldPos, cls = '') {
  v3.copy(worldPos).project(camera);
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px';
  $('#pops').appendChild(el); setTimeout(() => el.remove(), 1100);
}
function banner(html, cls = '', ms = 1600) {
  const b = $('#banner'); b.innerHTML = html; b.className = 'show ' + cls;
  clearTimeout(banner.t); banner.t = setTimeout(() => b.className = '', ms);
}
function show(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; }

function updateCogHud() {
  $('#cogNum').textContent = fmt(P.cogs);
  const t = P.tier, next = TIERS[t + 1];
  $('#tierName').textContent = TIERS[t].name;
  const bar = $('#tierFill');
  if (next) {
    const a = TIERS[t].need, b = next.need;
    bar.style.width = Math.max(0, Math.min(100, (P.cogs - a) / (b - a) * 100)) + '%';
    $('#nextThumb').src = thumbs[next.id] || ''; $('#nextNeed').textContent = fmt(next.need);
    $('#tierNext').hidden = false;
  } else { bar.style.width = '100%'; $('#tierNext').hidden = true; }
}

// ---------------- thumbnails ----------------
const thumbs = {};
function makeThumbs() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(256, 160); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  s.add(new THREE.HemisphereLight('#ffffff', '#88aacc', 1.4));
  const d = new THREE.DirectionalLight('#fff4e0', 2.6); d.position.set(-3, 5, 4); s.add(d);
  const cam = new THREE.PerspectiveCamera(30, 256 / 160, 0.1, 100);
  for (const t of TIERS) {
    const m = A.planes[t.id].clone(true);
    s.add(m);
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()).length();
    cam.position.copy(c).add(new THREE.Vector3(-0.85, 0.55, -1.0).normalize().multiplyScalar(sz * 1.45));
    cam.lookAt(c);
    r.render(s, cam);
    thumbs[t.id] = r.domElement.toDataURL('image/png');
    s.remove(m);
  }
  pm.dispose(); r.dispose(); r.forceContextLoss();
}

// ---------------- hangar ----------------
const ICON = {
  engine: '<svg viewBox="0 0 24 24"><path d="M4 9h3l2-3h6v3h2l3-2v10l-3-2h-2v3H9l-2-3H4z" fill="currentColor"/></svg>',
  wings: '<svg viewBox="0 0 24 24"><path d="M2 13c4-1 7-1 10-5 3 4 6 4 10 5-4 1-7 2-10 1-3 1-6 0-10-1z" fill="currentColor"/></svg>',
  catapult: '<svg viewBox="0 0 24 24"><path d="M3 20h18v-2H11l9-11-2-2-11 13H3z" fill="currentColor"/></svg>',
  magnet: '<svg viewBox="0 0 24 24"><path d="M6 3h4v9a2 2 0 0 0 4 0V3h4v9a6 6 0 0 1-12 0zM6 3v3h4V3zm8 0v3h4V3z" fill="currentColor"/></svg>',
  toolbox: '<svg viewBox="0 0 24 24"><path d="M9 4h6v3h5v13H4V7h5zm2 2v1h2V6zM4 12h16v2H4z" fill="currentColor"/></svg>',
};
function renderHangar() {
  $('#stageNum').textContent = save.level;
  $('#goalTxt').textContent = goalDistance(save.level) + ' m';
  const st = stats(save.upg, 0);
  const startTier = tierFor(st.startCogs);
  const box = $('#upgrades'); box.innerHTML = '';
  for (const u of UPGRADES) {
    const lv = save.upg[u.id] || 0, cost = upgradeCost(u.id, lv), max = lv >= u.max;
    const b = document.createElement('button');
    b.className = 'upg' + (max ? ' max' : save.coins >= cost ? ' can' : '');
    b.innerHTML = `<span class="ui">${ICON[u.id]}</span><b>${u.name}</b><small>Lv ${lv}${max ? ' · MAX' : ''}</small>` +
      (max ? '<em>Maxed</em>' : `<em><i class="coin"></i>${fmt(cost)}</em>`);
    b.title = u.desc;
    b.onclick = () => {
      initAudio();
      if (max || save.coins < cost) { sfx.click(); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
      save.coins -= cost; save.upg[u.id] = lv + 1; persist(); sfx.buy();
      refreshCoins(); renderHangar();
      if (u.id === 'toolbox') { const t = tierFor(stats(save.upg, 0).startCogs); if (t !== P.tier) setTier(t, true); }
    };
    box.appendChild(b);
  }
  const fl = $('#fleet'); fl.innerHTML = '';
  TIERS.forEach((t, i) => {
    const d = document.createElement('div');
    d.className = 'chip' + (i <= save.fleet ? ' got' : '');
    d.innerHTML = `<img src="${thumbs[t.id]}" alt=""><span>${i <= save.fleet ? t.name : '?'}</span>`;
    d.title = i <= save.fleet ? `${t.name}: ${t.blurb}` : `Collect ${t.need} cogs in one run to unlock`;
    fl.appendChild(d);
  });
  refreshCoins();
  $('#muteBtn').classList.toggle('off', isMuted());
  return startTier;
}

function enterHangar() {
  state = 'hangar';
  buildLevel(save.level);
  const st = stats(save.upg, 0);
  P.cogs = st.startCogs;
  setTier(tierFor(P.cogs));
  P.x = P.tx = 0; P.z = -3; P.y = P.bottom + 0.06; P.v = 0; P.vy = 0; P.roll = 0; P.pitch = 0;
  P.trails.forEach(t => { t.reset(); t.on = false; });
  renderHangar();
  show('hangar');
  hud.hidden = true;
  engineStop();
}

// ---------------- run ----------------
function startRun() {
  initAudio(); engineStart(); sfx.click();
  state = 'run';
  run.rings = 0; run.distance = 0; run.crashed = false; run.reached = false; run.endT = 0; run.timing = 1; run.shake = 0; run.slow = 1;
  run.maxCogs = P.cogs;
  show('none'); hud.hidden = false; hud.dataset.mode = 'run';
  $('#hint').hidden = save.runs > 1;
  updateCogHud();
}

function hitCogs() {
  const mag = stats(save.upg, P.tier).magnet;
  let got = 0;
  for (const c of L.cogList) {
    if (!c.alive) continue;
    const dz = c.z - P.z;
    if (dz > 3) continue;
    if (dz < -mag - 2) continue;
    if (Math.abs(c.x - P.x) < mag * 0.9 && Math.abs(dz) < mag) {
      c.alive = false; L.cogs.hide(c.i); got++;
      particles.burst(new THREE.Vector3(c.x, 1.7, c.z), 6, '#ffd75e', 5, 0.35, 0.4);
    }
  }
  if (got) { P.cogs += got; sfx.cog(); bumpCogs(); }
}
function bumpCogs() {
  const e = $('#cogBox'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump');
  checkTier();
}
function checkTier() {
  const t = tierFor(P.cogs);
  run.maxCogs = Math.max(run.maxCogs, P.cogs);
  if (t !== P.tier) {
    const up = t > P.tier;
    setTier(t, true);
    if (up) {
      sfx.upgrade();
      banner(`<img src="${thumbs[TIERS[t].id]}" alt=""><div><small>Plane upgraded</small><b>${TIERS[t].name}</b></div>`, 'up');
      if (t > save.fleet) { save.fleet = t; persist(); }
    } else {
      sfx.downgrade();
      banner(`<img src="${thumbs[TIERS[t].id]}" alt=""><div><small>Lost parts</small><b>${TIERS[t].name}</b></div>`, 'down', 1200);
    }
  }
  updateCogHud();
}

function updateRun(dt) {
  const st = stats(save.upg, P.tier);
  P.v = Math.min(st.runSpeed, P.v + 14 * dt);
  P.z -= P.v * dt;
  const lift = Math.min(1, (-3 - P.z) / 22 + 0.0);
  const hoverY = 1.7 + Math.sin(time * 2.2) * 0.08;
  P.y += ((P.bottom + 0.06) * (1 - Math.max(0, lift)) + hoverY * Math.max(0, lift) - P.y) * Math.min(1, dt * 6);
  steer(dt, 3.6);
  hitCogs();
  // gates
  for (const g of L.gates) {
    if (g.done) {
      if (g.fade < 1) {
        g.fade = Math.min(1, g.fade + dt * 4);
        const ch = g.chosen === 'l' ? g.pl : g.pr, other = g.chosen === 'l' ? g.pr : g.pl;
        ch.material.opacity = 1 - g.fade; other.material.opacity = 1 - g.fade;
        ch.position.y = 2.0 + g.fade * 1.5;
        if (g.fade >= 1) { ch.visible = false; other.visible = false; }
      }
      continue;
    }
    if (P.z <= g.z) {
      g.done = true;
      const leftSide = P.x < 0;
      g.chosen = leftSide ? 'l' : 'r';
      const gate = leftSide ? g.left : g.right;
      const before = P.cogs;
      P.cogs = applyGate(P.cogs, gate);
      const good = P.cogs >= before;
      (good ? sfx.gateGood : sfx.gateBad)();
      const pos = new THREE.Vector3(leftSide ? -2.55 : 2.55, 2.4, g.z);
      popup(gateLabel(gate), pos, good ? 'good' : 'bad');
      particles.burst(pos, 22, good ? '#7dffcf' : '#ff7a8a', 10, 0.28, 0.5, { flat: true });
      if (!good) run.shake = 0.35;
      bumpCogs();
    }
  }
  // crates
  for (const c of L.crateList) {
    if (!c.alive) continue;
    if (P.z <= c.z + 0.6 && P.z > c.z - 1.5) {
      if (Math.sign(P.x) === c.side && Math.abs(P.x) > 0.35) {
        c.alive = false; L.crates.hide(c.i); L.crates.commit();
        const lost = P.cogs - Math.max(0, Math.floor(P.cogs * 0.75) - 4);
        P.cogs -= lost;
        sfx.crash(); run.shake = 0.6;
        const p = new THREE.Vector3(c.side * 2.55, 1.5, c.z);
        particles.burst(p, 30, '#b9824d', 12, 0.7, 0.9, { grav: 14, up: 0.6 });
        particles.burst(p, 12, '#ffffff', 6, 0.7, 0.6, { grow: 1 });
        popup('−' + lost, p, 'bad');
        bumpCogs();
      }
    }
  }
  if (P.z <= L.rampZ) startLaunch();
}

function steer(dt, lim) {
  const k = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  if (k) P.tx += k * dt * (lim * 2.4);
  P.tx = Math.max(-lim, Math.min(lim, P.tx));
  const px = P.x;
  P.x += (P.tx - P.x) * Math.min(1, dt * 9);
  const vx = (P.x - px) / Math.max(dt, 1e-4);
  P.roll += (-vx * 0.09 - P.roll) * Math.min(1, dt * 8);
  P.roll = Math.max(-0.8, Math.min(0.8, P.roll));
}

// ---------------- launch ----------------
function startLaunch() {
  state = 'launch';
  run.launchT = 0; run.needle = 0; run.rampT = -1;
  hud.dataset.mode = 'launch';
  $('#gauge').hidden = false; $('#hint').hidden = true;
  run.slow = 0.25;
  P.tx = 0;
}
function releaseLaunch() {
  if (state !== 'launch' || run.rampT >= 0) return;
  const n = Math.abs(Math.sin(run.needle));
  run.timing = 0.8 + 0.42 * (1 - n);   // 0.8 .. 1.22
  run.rampT = 0; run.slow = 1;
  $('#gauge').hidden = true;
  const q = 1 - n;
  if (q > 0.9) banner('<div><b>Perfect launch!</b></div>', 'gold', 1200);
  else if (q > 0.6) banner('<div><b>Good launch</b></div>', 'ok', 1000);
  else banner('<div><b>Weak launch</b></div>', 'meh', 1000);
  sfx.launch();
}
function updateLaunch(dt, rdt) {
  if (run.rampT < 0) {
    run.needle += rdt * 3.2;
    $('#needle').style.transform = `rotate(${Math.sin(run.needle) * 80}deg)`;
    run.launchT += rdt;
    // creep toward the ramp foot
    P.z = Math.max(L.rampZ - 1.5, P.z - 6 * dt);
    steer(dt, 3.6);
    if (run.launchT > 3.0) releaseLaunch();
    return;
  }
  const st = stats(save.upg, P.tier);
  run.rampT += dt / 0.85;
  const t = Math.min(1, run.rampT);
  P.z = L.rampZ - 1.5 - t * 14.5;
  P.y = 1.7 + 4.5 * t * t;
  P.pitch = 0.5 * t;
  P.x += (0 - P.x) * Math.min(1, dt * 4); P.tx = P.x;
  if (t >= 1) {
    state = 'flight'; hud.dataset.mode = 'flight';
    P.v = st.launchV * run.timing; P.vy = st.launchVy * run.timing;
    run.lipZ = P.z;
    P.trails.forEach(t => { t.reset(); t.on = true; });
    particles.burst(P.root.position.clone().add(new THREE.Vector3(0, 0, 2)), 22, '#ffffff', 9, 0.5, 0.6, { grow: 0.8 });
  }
}

// ---------------- flight ----------------
function updateFlight(dt) {
  const st = stats(save.upg, P.tier);
  const f = flightStep(st, P.v, P.vy, dt); P.v = f.v; P.vy = f.vy;
  P.z -= P.v * dt; P.y += P.vy * dt;
  steer(dt, 40);
  P.pitch += (Math.atan2(P.vy, P.v) * 1.2 - P.pitch) * Math.min(1, dt * 5);
  run.distance = Math.max(0, run.lipZ - P.z);
  // rings float toward where the plane will be, so they are always reachable by steering
  let moved = false;
  for (const it of run.flightItems) {
    if (it.done || it.type !== 'ring') continue;
    const dz = P.z - it.z;
    if (dz < 4 || dz > 160) continue;
    const eta = dz / Math.max(P.v, 1);
    const want = Math.max(WATER_Y + 2.2, Math.min(P.y + 6, P.y + P.vy * eta * 0.85 - 0.6 * eta * eta));
    it.y += (want - it.y) * Math.min(1, dt * 2.5);
    L.rings.set(it.idx, mtx(it.x, it.y, it.z)); L.ringGlow.setMatrixAt(it.idx, mtx(it.x, it.y, it.z)); moved = true;
  }
  if (moved) { L.rings.commit(); L.ringGlow.instanceMatrix.needsUpdate = true; }
  // rings + stacks
  for (const it of run.flightItems) {
    if (it.done) continue;
    if (it.type === 'ring' && P.z <= it.z) {
      it.done = true;
      const d = Math.hypot(P.x - it.x, P.y - it.y);
      if (d < 2.6) {
        const b = ringBoost(P.v, P.vy); P.v = b.v; P.vy = b.vy; run.rings++;
        sfx.ring();
        const pos = new THREE.Vector3(it.x, it.y, it.z);
        particles.burst(pos, 30, '#ffe27a', 12, 0.28, 0.6, { flat: false });
        popup('BOOST +5', pos, 'gold');
        L.rings.hide(it.idx); L.rings.commit();
        L.ringGlow.setMatrixAt(it.idx, new THREE.Matrix4().makeScale(0, 0, 0)); L.ringGlow.instanceMatrix.needsUpdate = true;
      }
    } else if (it.type === 'stack' && Math.abs(P.z - it.z) < it.r + 0.5) {
      if (Math.abs(P.x - it.x) < it.r * 0.95 + P.span * 0.25 && P.y < WATER_Y + it.h - 0.5) {
        it.done = true; crash(); return;
      }
    } else if (it.type === 'stack' && P.z < it.z - it.r - 1) it.done = true;
  }
  if (!run.reached && P.z <= L.goalZ) {
    run.reached = true; sfx.goal();
    banner('<div><small>Stage goal</small><b>Reached!</b></div>', 'gold', 1600);
    particles.burst(P.root.position.clone().add(new THREE.Vector3(0, 2, -4)), 60, '#ffd75e', 16, 0.8, 1.2);
  }
  if (P.y <= WATER_Y + 0.5) splash();
}

function crash() {
  run.crashed = true; state = 'ended'; run.endT = 0;
  sfx.crash(); run.shake = 0.8;
  particles.burst(P.root.position, 40, '#9a8f86', 14, 0.8, 1, { grav: 12 });
  particles.burst(P.root.position, 16, '#ffffff', 6, 0.8, 0.8, { grow: 0.8 });
  banner('<div><b>Bonk!</b></div>', 'meh', 1100);
  P.vy = -4;
}
function splash() {
  state = 'ended'; run.endT = 0;
  sfx.splash();
  const p = new THREE.Vector3(P.x, WATER_Y + 0.3, P.z);
  particles.burst(p, 70, '#ffffff', 14, 1.0, 1.2, { up: 1.2, grav: 18 });
  particles.burst(p, 30, '#bff3ff', 8, 2.2, 1.3, { flat: true, grow: 3 });
  P.y = WATER_Y + 0.3;
}

function updateEnded(dt) {
  run.endT += dt;
  if (run.crashed) { P.vy -= 15 * dt; P.y = Math.max(WATER_Y + 0.3, P.y + P.vy * dt); P.roll += dt * 6; }
  else { P.v *= Math.exp(-dt * 2.5); P.z -= P.v * dt; P.pitch *= 0.95; P.y = WATER_Y + 0.35 + Math.sin(time * 2) * 0.08; }
  engineSet(Math.max(0, 1 - run.endT), 60, 0);
  if (run.endT > 1.6 && state === 'ended') showResults();
}

function showResults() {
  state = 'results';
  engineStop();
  const dist = Math.floor(run.distance);
  const level = save.level;
  const c = coinsFor(dist, P.tier, run.rings, run.reached, level);
  const prevBest = save.best[level] || 0;
  const isBest = dist > prevBest;
  if (isBest) save.best[level] = dist;
  save.coins += c.total; save.runs++;
  const cleared = run.reached;
  if (cleared) save.level = level + 1;
  persist();
  $('#rDist').textContent = dist + ' m';
  $('#rTitle').textContent = cleared ? `Stage ${level} cleared!` : run.crashed ? 'Bonk! Right into a rock.' : 'Splashdown!';
  $('#rSub').textContent = cleared ? `Stage ${level + 1} is next, with a longer pier and a farther goal.` : `Goal: ${goalDistance(level)} m. Upgrade and try again!`;
  $('#rBest').textContent = isBest ? 'New best!' : `Best ${Math.max(prevBest, dist)} m`;
  $('#rBest').classList.toggle('new', isBest);
  $('#rPlane').src = thumbs[TIERS[P.tier].id]; $('#rPlaneName').textContent = TIERS[P.tier].name;
  $('#rRows').innerHTML = `
    <div><span>Distance</span><b><i class="coin"></i>${fmt(c.distance)}</b></div>
    <div><span>Boost rings × ${run.rings}</span><b><i class="coin"></i>${fmt(c.rings)}</b></div>
    ${c.goal ? `<div><span>Stage bonus</span><b><i class="coin"></i>${fmt(c.goal)}</b></div>` : ''}
    <div class="tot"><span>Total</span><b><i class="coin"></i>${fmt(c.total)}</b></div>`;
  show('results'); hud.hidden = true;
  refreshCoins();
}

// ---------------- input ----------------
const keys = { left: false, right: false };
let drag = null;
canvas.addEventListener('pointerdown', e => {
  initAudio();
  if (state === 'launch') { releaseLaunch(); return; }
  if (state === 'run' || state === 'flight') drag = { x: e.clientX, tx: P.tx, id: e.pointerId };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const lim = state === 'flight' ? 40 : 3.6;
  P.tx = Math.max(-lim, Math.min(lim, drag.tx + (e.clientX - drag.x) / Math.min(innerWidth, 700) * lim * 2.6));
  $('#hint').hidden = true;
});
addEventListener('pointerup', e => { if (drag && e.pointerId === drag.id) drag = null; });
addEventListener('pointercancel', () => drag = null);
addEventListener('keydown', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'Space' || e.code === 'Enter') {
    if (state === 'launch') releaseLaunch();
    else if (state === 'hangar' && !e.repeat) startRun();
    else if (state === 'results' && !e.repeat) { sfx.click(); enterHangar(); }
    e.preventDefault();
  }
});
addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});
$('#flyBtn').onclick = () => startRun();
$('#collectBtn').onclick = () => { sfx.click(); enterHangar(); };
$('#muteBtn').onclick = () => { initAudio(); save.muted = !isMuted(); setMuted(save.muted); persist(); $('#muteBtn').classList.toggle('off', save.muted); };
document.addEventListener('visibilitychange', () => { if (document.hidden) engineSet(0, 60, 0); });

// ---------------- frame ----------------
let lastT = performance.now();
const tmpV = new THREE.Vector3(), up = new THREE.Vector3();
let fpsAcc = 0, fpsN = 0, lowered = false;
function frame() {
  requestAnimationFrame(frame);
  const nowT = performance.now(); const rdt = Math.min((nowT - lastT) / 1000, 0.05); lastT = nowT;
  const dt = rdt * run.slow;
  time += rdt;
  if (!A) return;

  if (state === 'run') updateRun(dt);
  else if (state === 'launch') updateLaunch(dt, rdt);
  else if (state === 'flight') updateFlight(dt);
  else if (state === 'ended') updateEnded(dt);

  // plane transform
  P.root.position.set(P.x, P.y, P.z);
  P.root.rotation.set(P.pitch, 0, P.roll, 'YXZ');
  if (state === 'hangar') { P.root.rotation.set(0, 0, 0); }
  if (run.popT > 0) {
    run.popT += rdt;
    const k = run.popT / 0.5;
    const s = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.35 * (1 - k) + (k < 0.25 ? -0.3 * (1 - k * 4) : 0) : 1;
    P.root.scale.setScalar(s);
    if (k >= 1) { run.popT = 0; P.root.scale.setScalar(1); }
  }
  const spin = state === 'hangar' ? 18 : state === 'ended' ? 4 * Math.max(0, 1 - run.endT) : 45;
  for (const p of P.props) p.rotation.z += spin * rdt;
  // engine sound
  const info = planeInfo[TIERS[P.tier].id];
  if (state === 'run' || state === 'launch' || state === 'flight') engineSet(1, 60 + P.tier * 12 + P.v * 1.2, Math.min(1, P.v / 40), info.jet);
  // jet flames
  if (info.jet && (state === 'run' || state === 'flight' || state === 'launch')) {
    tmpV.set(0, 0.05, info.tail + 0.1).applyMatrix4(P.root.matrixWorld);
    particles.emit(tmpV, { x: (Math.random() - 0.5), y: (Math.random() - 0.5), z: 8 }, P.tier === 6 ? '#7fe9ff' : '#ffb347', 0.5, 0.25, { grow: -1 });
  }
  // trails
  P.root.updateMatrixWorld();
  up.set(0, 1, 0).applyQuaternion(P.root.quaternion);
  const span = P.span * 0.48;
  [-1, 1].forEach((s, i) => {
    tmpV.set(s * span, 0.05, 0.2).applyMatrix4(P.root.matrixWorld);
    P.trails[i].on = state === 'flight' || (state === 'run' && P.v > 12);
    P.trails[i].push(tmpV, up);
  });
  // speed motes on the pier
  if (state === 'run' && Math.random() < 0.5) {
    particles.emit({ x: P.x + (Math.random() - 0.5) * 14, y: 0.5 + Math.random() * 4, z: P.z - 25 }, { x: 0, y: 0, z: 30 }, '#ffffff', 0.12, 1.0);
  }
  // cogs spin
  if (L.cogList) {
    const a = time * 3;
    for (const c of L.cogList) if (c.alive && c.z < P.z + 10 && c.z > P.z - 120) L.cogs.set(c.i, mtx(c.x, 1.7 + Math.sin(a + c.z * 0.3) * 0.12, c.z, 0, 1, 0, a + c.i));
    L.cogs.commit();
  }
  if (L.goalWall) L.goalWall.material.uniforms.uT.value = time;
  // camera
  let want, look;
  if (state === 'hangar') {
    const a = time * 0.22;
    want = tmpV.set(P.x + Math.sin(a) * 7.5, P.y + 2.2, P.z + Math.cos(a) * 7.5).clone();
    look = new THREE.Vector3(P.x, P.y + (camera.aspect < 1 ? -1.1 : innerHeight < 520 ? -0.9 : 0.2), P.z);
  } else if (state === 'launch' && run.rampT < 0) {
    want = new THREE.Vector3(P.x + 7, P.y + 2.2, P.z + 7.5);
    look = new THREE.Vector3(P.x, P.y + 1.5, P.z - 6);
  } else if (state === 'flight' || state === 'ended' || state === 'results' || state === 'launch') {
    want = new THREE.Vector3(P.x * 0.85, P.y + 3.8, P.z + 12);
    look = new THREE.Vector3(P.x, P.y + 0.6, P.z - 16);
  } else {
    const port = camera.aspect < 1;
    want = new THREE.Vector3(P.x * 0.55, P.y + (port ? 4.0 : 4.2), P.z + (port ? 7.6 : 8.6));
    look = new THREE.Vector3(P.x * 0.75, P.y + 0.3, P.z - 12);
  }
  const k = 1 - Math.exp(-rdt * (state === 'hangar' ? 3 : 6));
  camPos.lerp(want, k); camLook.lerp(look, k);
  camera.position.copy(camPos);
  if (run.shake > 0) { run.shake -= rdt; const s = run.shake * 0.5; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  camera.lookAt(camLook);
  // flight HUD
  if (state === 'flight' || state === 'ended') {
    $('#distNum').textContent = Math.floor(run.distance);
    const g = goalDistance(save.level);
    $('#goalFill').style.width = Math.min(100, run.distance / g * 100) + '%';
    $('#ringNum').textContent = run.rings;
  }

  // sea spray when skimming the water
  if (state === 'flight' && P.y - WATER_Y < 3.2 && Math.random() < 0.7) {
    particles.emit({ x: P.x + (Math.random() - 0.5) * P.span * 0.6, y: WATER_Y + 0.3, z: P.z + 1 }, { x: (Math.random() - 0.5) * 3, y: 2 + Math.random() * 3, z: 4 }, '#ffffff', 0.45, 0.7, { grav: 6, grow: 1 });
  }
  if (A) updateGulls(time, P.root.position);
  particles.update(rdt);
  world.update(rdt, time, P.root.position, camera);
  if (composer) composer.render(); else renderer.render(scene, camera);

  // adaptive quality: drop pixel ratio if slow
  fpsAcc += rdt; fpsN++;
  if (fpsAcc > 3) {
    const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    if (fps < 40 && !lowered) {
      lowered = true;
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.7)); resize();
      if (bloom) bloom.enabled = false;
    }
  }
}

// ---------------- boot ----------------
(async function boot() {
  frame();
  try {
    A = await loadAll(p => { $('#loadFill').style.width = Math.round(p * 100) + '%'; });
  } catch (e) {
    $('#loadMsg').textContent = 'Could not load the planes. Check your connection and reload.';
    console.error(e); return;
  }
  prepPlaneInfo();
  makeThumbs();
  enterHangar();
  camPos.set(8, 4, 6);
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading').remove(), 700);
})();

if (new URLSearchParams(location.search).has('debug')) {
  window.__pw = { world, scene, setCogs(n) { P.cogs = n; checkTier(); }, get state() { return state; }, P, run, save, L, get fps() { return renderer.info.render; }, renderer };
}
