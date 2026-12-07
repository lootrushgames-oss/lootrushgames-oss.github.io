import * as THREE from 'three';

const $ = id => document.getElementById(id);

// ---------- save ----------
const KEY = 'crowdblast.v1';
const fresh = () => ({ level: 1, coins: 0, up: { rate: 0, shot: 0, giant: 0, armor: 0 }, sound: true });
let S = fresh();
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && s.level) S = Object.assign(fresh(), s, { up: Object.assign(fresh().up, s.up) });
} catch (e) {}
const qp = new URLSearchParams(location.search);
const PREVIEW = qp.has('level') ? Math.max(1, parseInt(qp.get('level'), 10) || 1) : 0;
if (PREVIEW) S.level = PREVIEW;
const save = () => { if (PREVIEW) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const fmt = n => Math.floor(n).toLocaleString('en-US');

// ---------- upgrades ----------
const fireRate = n => 6 * (1 + 0.15 * n);
const giantNeed = n => Math.max(20, 50 - 5 * n);
const livesOf = n => 5 + 2 * n;
const UPS = [
  { k: 'rate', ic: '⚡', name: 'Rapid fire', label: 'Shots a second', max: 15, base: 30, mul: 1.5, val: n => fireRate(n).toFixed(1) },
  { k: 'shot', ic: '👥', name: 'Bigger crowd', label: 'Runners per shot', max: 4, base: 120, mul: 2.6, val: n => 1 + n },
  { k: 'giant', ic: '💪', name: 'Giant charge', label: 'Giant every', max: 6, base: 50, mul: 1.7, val: n => giantNeed(n) + ' shots' },
  { k: 'armor', ic: '🛡️', name: 'Cannon armor', label: 'Cannon hits', max: 8, base: 40, mul: 1.55, val: n => livesOf(n) },
];
const cost = (u, n) => Math.round(u.base * Math.pow(u.mul, n) / 5) * 5;

// ---------- sound ----------
let AC = null, master = null;
function ac() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); }
    catch (e) { return null; }
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, dur, type = 'sine', vol = 0.12, f2 = 0, at = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, freq = 800) {
  const a = ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(master); s.start();
}
const GAP = { shoot: 0.1, gate: 0.07, pop: 0.05, hit: 0.06, hurt: 0.2, giant: 0.3, win: 1, lose: 1, buy: 0.1, boom: 0.5 };
const last = {};
function sfx(n) {
  if (!S.sound) return;
  const a = ac(); if (!a) return;
  if (last[n] && a.currentTime - last[n] < GAP[n]) return;
  last[n] = a.currentTime;
  const r = Math.random();
  switch (n) {
    case 'shoot': tone(150 + r * 30, 0.07, 'square', 0.03, 90); break;
    case 'gate': tone(700 + r * 250, 0.1, 'triangle', 0.06, 1400); break;
    case 'pop': tone(420 + r * 260, 0.06, 'square', 0.03, 140); break;
    case 'hit': tone(110, 0.1, 'triangle', 0.14, 55); break;
    case 'hurt': tone(240, 0.3, 'sawtooth', 0.08, 70); noise(0.2, 0.08, 600); break;
    case 'giant': tone(196, 0.25, 'sawtooth', 0.08, 392); tone(392, 0.2, 'triangle', 0.1, 0, 0.15); break;
    case 'buy': tone(880, 0.08, 'triangle', 0.08); tone(1320, 0.12, 'triangle', 0.08, 0, 0.07); break;
    case 'boom': noise(0.9, 0.35, 500); tone(80, 0.6, 'sine', 0.3, 35); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, 0, 0.3 + i * 0.12)); break;
    case 'lose': [392, 330, 262].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, 0, i * 0.16)); break;
  }
}

// ---------- renderer / scene ----------
const cv = $('cv');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
scene.background = canvasTex(4, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#4fb4ff'); gr.addColorStop(0.55, '#a8e1ff'); gr.addColorStop(1, '#fff1d6');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
scene.fog = new THREE.Fog(0xc4e8ff, 55, 120);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
const CAM_POS = new THREE.Vector3(0, 27, 29), CAM_LOOK = new THREE.Vector3(0, 0, -1.5);

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x86a46f, 1.35));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.5);
sun.position.set(9, 26, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 27, bottom: -27, near: 1, far: 80 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun);

const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75 }, o));
const flat = (color, o = {}) => std(color, Object.assign({ flatShading: true, roughness: 0.9 }, o));

// ---------- world ----------
const LANE_HALF = 5.4, Z_CANNON = 19.4, Z_FORT = -20.4;
const world = new THREE.Group(); scene.add(world);
{
  const tiles = canvasTex(128, 128, (g) => {
    g.fillStyle = '#fbf1de'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#f3e2c2'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    g.strokeStyle = 'rgba(160,120,70,.25)'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126); g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(5.5, 23);
  const side = std(0x7ccf5e, { roughness: 0.95 });
  const lane = new THREE.Mesh(new THREE.BoxGeometry(11, 1, 46), [side, side, std(0xffffff, { map: tiles, roughness: 0.9 }), side, side, side]);
  lane.position.set(0, -0.5, -0.5); lane.receiveShadow = true; world.add(lane);
  const grass = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 49), std(0x6cc24f, { roughness: 1 }));
  grass.position.set(0, -0.72, -0.5); grass.receiveShadow = true; world.add(grass);
  const dirt = new THREE.Mesh(new THREE.BoxGeometry(14, 2.2, 49), flat(0xb07a4a));
  dirt.position.set(0, -2.4, -0.5); world.add(dirt);
  const rock = new THREE.Mesh(new THREE.ConeGeometry(7.5, 9, 7, 1), flat(0x8d6040));
  rock.rotation.x = Math.PI; rock.scale.set(1, 1, 3.1); rock.position.set(0, -7.9, -0.5); world.add(rock);
  // rails
  const railM = std(0xffffff, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 46), railM);
    rail.position.set(s * 5.75, 0.27, -0.5); rail.castShadow = rail.receiveShadow = true; world.add(rail);
    for (let z = -22; z <= 21; z += 4) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.6), std(z > 0 ? 0x22c9a6 : 0xff7a45, { roughness: 0.5 }));
      post.position.set(s * 5.75, 0.4, z); post.castShadow = true; world.add(post);
    }
  }
  // cannon rail
  const crail = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.08, 0.5), std(0x8fa3c4, { roughness: 0.5, metalness: 0.3 }));
  crail.position.set(0, 0.04, Z_CANNON + 0.2); crail.receiveShadow = true; world.add(crail);
  // side islands with trees
  const R = mulberry(99);
  const leafM = [flat(0x5cc25a), flat(0x84d65a), flat(0xff9fc4)], trunkM = flat(0x8a5a36);
  for (const [x, z, s] of [[-14, 8, 1.2], [15, -2, 1.4], [-16, -14, 1.1], [13.5, 14, 0.9], [-12.5, 22, 0.8], [17, -18, 1]]) {
    const isl = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(3 * s, 2.6 * s, 0.9, 9), flat(0x72c955)); top.position.y = -0.45; isl.add(top);
    const bot = new THREE.Mesh(new THREE.ConeGeometry(2.6 * s, 4 * s, 9), flat(0x9a6a44)); bot.rotation.x = Math.PI; bot.position.y = -0.9 - 2 * s; isl.add(bot);
    for (let k = 0; k < 3; k++) {
      const t = new THREE.Group(), a = R() * 6.28, d = R() * 1.6 * s;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.1, 6), trunkM); tr.position.y = 0.55; t.add(tr);
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 + R() * 0.4, 0), leafM[Math.floor(R() * 3)]); lf.position.y = 1.45; t.add(lf);
      t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); t.scale.setScalar(s); t.traverse(m => { m.castShadow = true; }); isl.add(t);
    }
    isl.position.set(x, -1.5 - R() * 2, z); world.add(isl);
  }
}
const clouds = [];
{
  const cm = std(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  const R = mulberry(5);
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + R() * 1.2, 1), cm); b.position.set(k * 1.4 - 2, R() * 0.6, R() * 0.8); c.add(b); }
    c.position.set((R() < 0.5 ? -1 : 1) * (12 + R() * 16), -8 - R() * 8, -40 + R() * 70);
    c.scale.setScalar(1 + R()); world.add(c); clouds.push(c);
  }
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- cannon ----------
const cannon = new THREE.Group();
const barrel = new THREE.Group();
{
  const navy = std(0x2b3a5c, { roughness: 0.45, metalness: 0.2 }), teal = std(0x22c9a6, { roughness: 0.35 }), gold = std(0xffc533, { roughness: 0.3, metalness: 0.4 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.5, 20), navy); base.position.y = 0.25; cannon.add(base);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 18), navy); w.rotation.z = Math.PI / 2; w.position.set(s * 1.15, 0.55, 0.1); cannon.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 12), gold); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); cannon.add(hub);
  }
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 16), teal); body.position.y = 0.95; cannon.add(body);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.9, 20), teal); tube.rotation.x = Math.PI / 2 - 0.12; tube.position.set(0, 0, -0.85); barrel.add(tube);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.12, 10, 24), gold); ring.position.set(0, 0.11, -1.78); ring.rotation.x = -0.12; barrel.add(ring);
  const ring2 = ring.clone(); ring2.position.z = -0.6; ring2.position.y = 0.04; ring2.scale.setScalar(1.1); barrel.add(ring2);
  barrel.position.y = 1.05; cannon.add(barrel);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), gold); star.position.set(0, 1.85, 0.1); cannon.add(star);
  cannon.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  cannon.position.set(0, 0, Z_CANNON);
  scene.add(cannon);
}

// ---------- fort ----------
const brickM = [std(0xff7a52, { roughness: 0.6 }), std(0xf0613f, { roughness: 0.6 })];
const fort = { group: new THREE.Group(), bricks: [], dead: false };
function buildFort() {
  const g = fort.group; g.clear(); fort.bricks = []; fort.dead = false;
  const geo = new THREE.BoxGeometry(0.86, 0.86, 0.86);
  const add = (x, y, z, m, geom = geo) => { const b = new THREE.Mesh(geom, m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); fort.bricks.push({ m: b, home: b.position.clone(), v: new THREE.Vector3(), w: new THREE.Vector3() }); return b; };
  for (let c = 0; c < 7; c++) for (let r = 0; r < 5; r++) {
    const x = (c - 3) * 0.9;
    if (c === 3 && r < 2) continue;
    add(x, 0.45 + r * 0.9, 0, brickM[(c + r) % 2]);
    if (r === 4 && c % 2 === 0) add(x, 0.45 + 5 * 0.9, 0, brickM[1]);
  }
  for (const s of [-1, 1]) for (const cx of [3.6, 4.5]) for (let r = 0; r < 7; r++) add(s * cx, 0.45 + r * 0.9, -0.2, brickM[(r + (cx > 4 ? 1 : 0)) % 2]);
  const roofM = std(0x2b3a5c, { roughness: 0.5 });
  for (const s of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.8, 4), roofM); roof.rotation.y = Math.PI / 4; roof.position.set(s * 4.05, 7.2, -0.2); roof.castShadow = true; g.add(roof);
    fort.bricks.push({ m: roof, home: roof.position.clone(), v: new THREE.Vector3(), w: new THREE.Vector3() });
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.5), std(0x3a1d14)); door.position.set(0, 0.9, -0.2); g.add(door);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 16, Math.PI), std(0xffc533, { metalness: 0.3, roughness: 0.4 })); arch.position.set(0, 1.8, 0.42); g.add(arch);
  fort.bricks.push({ m: arch, home: arch.position.clone(), v: new THREE.Vector3(), w: new THREE.Vector3() });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4), std(0xffffff)); pole.position.set(0, 6.4, 0); g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), std(0xff7a45, { side: THREE.DoubleSide })); flag.position.set(0.68, 7.15, 0); g.add(flag);
  fort.flag = flag;
  for (const m of [pole, flag]) fort.bricks.push({ m, home: m.position.clone(), v: new THREE.Vector3(), w: new THREE.Vector3() });
  g.position.set(0, 0, Z_FORT);
}
scene.add(fort.group);

// ---------- units (instanced) ----------
const MAX_BLUE = 900, MAX_RED = 400, MAX_U = MAX_BLUE + MAX_RED;
const bodyGeo = new THREE.CapsuleGeometry(0.22, 0.3, 4, 10); bodyGeo.translate(0, 0.37, 0);
const visorGeo = new THREE.BoxGeometry(0.3, 0.1, 0.1);
const bodies = new THREE.InstancedMesh(bodyGeo, std(0xffffff, { roughness: 0.45 }), MAX_U);
const visors = new THREE.InstancedMesh(visorGeo, std(0xffffff, { roughness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.25 }), MAX_U);
bodies.castShadow = true; bodies.frustumCulled = visors.frustumCulled = false;
bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage); visors.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(bodies, visors);
const VISOR_OFF = new THREE.Matrix4().makeTranslation(0, 0.55, -0.2);
const COL = { blue: new THREE.Color(0x22c9a6), blueG: new THREE.Color(0x14a07f), red: new THREE.Color(0xff7a45), redG: new THREE.Color(0xd94a1f) };

// particles
const MAX_P = 700;
const parts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), std(0xffffff, { roughness: 0.6 }), MAX_P);
parts.frustumCulled = false; parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(parts);

// ---------- labels ----------
const labels = $('labels');
const fortLbl = document.createElement('div'); fortLbl.className = 'lbl fort-hp'; labels.appendChild(fortLbl);
const popPool = [];
for (let i = 0; i < 14; i++) { const d = document.createElement('div'); d.className = 'lbl pop'; d.style.display = 'none'; labels.appendChild(d); popPool.push({ el: d, life: 0, p: new THREE.Vector3() }); }
function pop(text, x, y, z, color = '#fff') {
  const p = popPool.find(q => q.life <= 0) || popPool[0];
  p.life = 0.9; p.p.set(x, y, z); p.el.textContent = text; p.el.style.color = color; p.el.style.display = '';
}
const tmpV = new THREE.Vector3();
let VW = 1, VH = 1;
function toScreen(v) { tmpV.copy(v).project(camera); return [(tmpV.x + 1) / 2 * VW, (1 - tmpV.y) / 2 * VH, tmpV.z]; }

// ---------- gates ----------
const gateGroup = new THREE.Group(); scene.add(gateGroup);
const labelCache = {};
function labelTex(text, bad) {
  const k = text + bad;
  if (labelCache[k]) return labelCache[k];
  return (labelCache[k] = canvasTex(256, 128, (g) => {
    g.fillStyle = bad ? '#ff3b5c' : '#14a3ff';
    g.beginPath(); g.roundRect(8, 10, 240, 108, 30); g.fill();
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.roundRect(18, 18, 220, 36, 18); g.fill();
    g.font = '86px "Lilita One", "Nunito", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = bad ? '#8a0f26' : '#0b4f8f';
    if (text[0] === '÷') {
      // the display font has no division sign, so draw one
      g.strokeText(text.slice(1), 152, 70); g.fillStyle = '#fff'; g.fillText(text.slice(1), 152, 70);
      const sym = (fill) => { g.beginPath(); g.roundRect(62, 64, 50, 11, 5); g.moveTo(96, 38); g.arc(87, 38, 9, 0, 7); g.moveTo(96, 101); g.arc(87, 101, 9, 0, 7); fill ? g.fill() : g.stroke(); };
      g.lineWidth = 12; sym(false); g.fillStyle = '#fff'; sym(true);
    } else { g.strokeText(text, 128, 70); g.fillStyle = '#fff'; g.fillText(text, 128, 70); }
  }));
}
const postM = std(0xffffff, { roughness: 0.4 });
function makeGateMesh(g) {
  const bad = g.op === '÷';
  const grp = new THREE.Group();
  const panelM = new THREE.MeshStandardMaterial({ color: bad ? 0xff4d6d : 0x3fd0ff, transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0.1, emissive: bad ? 0xff2a4a : 0x1ab0ff, emissiveIntensity: 0.35, depthWrite: false });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(g.w, 1.5, 0.12), panelM); panel.position.y = 0.75; grp.add(panel);
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(g.w, 0.16, 0.2), std(bad ? 0xff4d6d : 0x3fd0ff, { emissive: bad ? 0xff2a4a : 0x1ab0ff, emissiveIntensity: 0.6 })); topBar.position.y = 1.55; grp.add(topBar);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.8, 10), postM); p.position.set(s * g.w / 2, 0.9, 0); p.castShadow = true; grp.add(p); }
  const lw = Math.min(3.6, g.w * 0.85);
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(lw, lw / 2), new THREE.MeshBasicMaterial({ map: labelTex(g.label, bad), transparent: true, depthWrite: false }));
  lbl.position.set(0, 1.9 + lw * 0.25, 0); lbl.rotation.x = -0.75; grp.add(lbl);
  grp.position.set(g.x, 0, g.z);
  g.mesh = grp; g.panelM = panelM;
  gateGroup.add(grp);
}
const spinM = std(0xff4d6d, { roughness: 0.4 }), spinHubM = std(0x2b3a5c, { roughness: 0.4 });
function makeSpinner(sp) {
  const grp = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1, 14), spinHubM); hub.position.y = 0.5; hub.castShadow = true; grp.add(hub);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(sp.len * 2, 0.32, 0.32), spinM); bar.position.y = 0.55; bar.castShadow = true; grp.add(bar);
  for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), postM); cap.position.set(s * sp.len, 0.55, 0); bar.add(cap); cap.position.y = 0; }
  grp.position.set(sp.x, 0, sp.z);
  sp.mesh = grp; sp.bar = bar;
  gateGroup.add(grp);
}

// ---------- levels ----------
function makeLevel(L) {
  const R = mulberry(Math.imul(L, 2654435761) ^ 0x5bd1e995);
  const pick = a => a[Math.floor(R() * a.length)];
  const rows = Math.min(2 + Math.floor(L / 3), 5);
  const goods = L < 3 ? ['×2', '×2', '×3', '+3'] : L < 8 ? ['×2', '×2', '×3', '×3', '+5', '+10'] : ['×2', '×3', '×3', '×4', '+10', '+20'];
  const gates = [], spinners = [];
  const z0 = 12.5, z1 = -11.5;
  const rowZ = i => rows === 1 ? 0 : z0 + (z1 - z0) * i / (rows - 1);
  const mk = (x, z, w, label) => ({ x, z, w, label, op: label[0], v: label === '÷2' ? 2 : parseInt(label.slice(1), 10), vx: 0, flash: 0, n: 0, id: 0 });
  for (let i = 0; i < rows; i++) {
    const z = rowZ(i);
    if (L >= 2 && R() < 0.5) {
      const w = 4.3, bad = L >= 5 && R() < 0.45;
      const a = pick(goods), b = bad ? '÷2' : pick(goods), sw = R() < 0.5;
      gates.push(mk(-2.65, z, w, sw ? a : b), mk(2.65, z, w, sw ? b : a));
    } else {
      const w = 4.2 + R() * 1.6, g = mk(0, z, w, pick(goods));
      g.x = -LANE_HALF + w / 2 + R() * (2 * LANE_HALF - w);
      if (L >= 3 && R() < 0.5) g.vx = (1.4 + R() * 1.4 + L * 0.03) * (R() < 0.5 ? -1 : 1);
      gates.push(g);
    }
  }
  gates.forEach((g, i) => { g.id = i; });
  if (L >= 4 && rows > 1) {
    const n = Math.min(1 + Math.floor((L - 4) / 5), 2);
    const used = new Set();
    for (let k = 0; k < n; k++) {
      let i = Math.floor(R() * (rows - 1)); if (used.has(i)) i = (i + 1) % (rows - 1); used.add(i);
      spinners.push({ x: (R() - 0.5) * 5, z: (rowZ(i) + rowZ(i + 1)) / 2, len: 1.7, a: R() * 6, w: (1.5 + R() * 1.2) * (R() < 0.5 ? -1 : 1) });
    }
  }
  return {
    gates, spinners,
    fortHP: Math.round(260 + L * 140 + L * L * 9),
    spawnEvery: Math.max(0.22, 1.2 - L * 0.06),
    giantEvery: L >= 3 ? Math.max(5, 14 - L * 0.45) : 0,
    giantHP: Math.round(8 + L * 2),
    redSpeed: Math.min(6, 3 + L * 0.09),
    reward: 25 + L * 10,
  };
}

// ---------- run ----------
let run = null, paused = true, holding = false, keyL = false, keyR = false, hinted = false;
let shake = 0;

function newRun(L) {
  const lv = makeLevel(L);
  gateGroup.clear();
  lv.gates.forEach(makeGateMesh);
  lv.spinners.forEach(makeSpinner);
  buildFort();
  const lives = livesOf(S.up.armor);
  run = {
    L, lv, t: 0,
    fortHP: lv.fortHP, fortMax: lv.fortHP, fortHit: 0,
    cx: 0, tx: 0, lives, maxLives: lives, charge: 0, kick: 0, hurt: 0,
    blues: [], reds: [], ps: [],
    spawnT: 1.4, giantT: lv.giantEvery * 0.6, fireT: 0, fired: 0,
    state: 'play', endT: 0, kills: 0, peak: 0,
  };
  $('lvl').textContent = 'Level ' + fmt(L);
  renderLives(); renderCharge();
}
function renderLives() {
  const r = run, el = $('lives');
  if (el.childElementCount !== r.maxLives) el.innerHTML = '<i></i>'.repeat(r.maxLives);
  [...el.children].forEach((c, i) => c.classList.toggle('off', i >= r.lives));
}
function renderCharge() {
  const p = Math.min(1, run.charge / giantNeed(S.up.giant));
  $('charge').style.width = (p * 100) + '%';
}

function addBlue(x, z, m, giant) {
  if (!giant && run.blues.length >= MAX_BLUE) return;
  run.blues.push({ x, z, vx: (Math.random() - 0.5) * 0.6, m, hp: giant ? 20 : 1, g: giant, ph: Math.random() * 6.28, s: giant ? 0.2 : 0.3 });
}
function burst(x, y, z, col, n, sp = 4) {
  const ps = run.ps;
  for (let i = 0; i < n && ps.length < MAX_P; i++) {
    const a = Math.random() * 6.283;
    ps.push({ x, y, z, vx: Math.cos(a) * sp * (0.3 + Math.random()), vy: 2 + Math.random() * sp, vz: Math.sin(a) * sp * (0.3 + Math.random()), life: 0.5 + Math.random() * 0.4, c: col, s: 0.6 + Math.random() * 0.8 });
  }
}

const NB = 64, bins = Array.from({ length: NB }, () => []);
const binOf = z => Math.max(0, Math.min(NB - 1, Math.floor(z + 32)));

function update(dt) {
  const r = run;
  r.t += dt;
  // gates & spinners
  for (const g of r.lv.gates) {
    if (g.vx) {
      g.x += g.vx * dt;
      const lim = LANE_HALF - g.w / 2;
      if (g.x < -lim) { g.x = -lim; g.vx *= -1; } else if (g.x > lim) { g.x = lim; g.vx *= -1; }
      g.mesh.position.x = g.x;
    }
    g.flash = Math.max(0, g.flash - dt * 5);
    g.panelM.emissiveIntensity = 0.35 + g.flash * 0.9;
    g.mesh.scale.y = 1 + g.flash * 0.08;
  }
  for (const sp of r.lv.spinners) { sp.a += sp.w * dt; sp.bar.rotation.y = sp.a; }

  // cannon
  if (keyL) r.tx -= 9 * dt;
  if (keyR) r.tx += 9 * dt;
  r.tx = Math.max(-4.6, Math.min(4.6, r.tx));
  r.cx += (r.tx - r.cx) * Math.min(1, dt * 18);
  r.kick = Math.max(0, r.kick - dt * 9);
  r.hurt = Math.max(0, r.hurt - dt * 3);

  if (r.state === 'play' && holding) {
    r.fireT -= dt;
    while (r.fireT <= 0) {
      r.fireT += 1 / fireRate(S.up.rate);
      const n = 1 + S.up.shot;
      for (let i = 0; i < n; i++) addBlue(r.cx + (i - (n - 1) / 2) * 0.32, Z_CANNON - 2 - Math.random() * 0.3, 0, false);
      r.kick = 1; sfx('shoot');
      r.charge++;
      if (r.charge >= giantNeed(S.up.giant)) {
        r.charge = 0; addBlue(r.cx, Z_CANNON - 2.4, 0, true); sfx('giant'); pop('GIANT!', r.cx, 3, Z_CANNON - 3, '#ffd65a');
      }
      renderCharge();
    }
  } else r.fireT = Math.min(r.fireT, 0.04);

  // enemy spawns
  if (r.state === 'play') {
    r.spawnT -= dt;
    if (r.spawnT <= 0) {
      r.spawnT += r.lv.spawnEvery * (0.7 + Math.random() * 0.6);
      const n = 1 + (Math.random() < Math.min(0.6, r.L * 0.04) ? 1 + Math.floor(r.L / 12) : 0);
      for (let i = 0; i < n; i++) r.reds.push({ x: (Math.random() - 0.5) * 1.2, z: Z_FORT + 1.2, vx: (Math.random() - 0.5) * 3, hp: 1, max: 1, g: false, ph: Math.random() * 6.28 });
    }
    if (r.lv.giantEvery) {
      r.giantT -= dt;
      if (r.giantT <= 0) { r.giantT += r.lv.giantEvery; r.reds.push({ x: 0, z: Z_FORT + 1.4, vx: 0, hp: r.lv.giantHP, max: r.lv.giantHP, g: true, ph: 0 }); }
    }
  }

  // blues
  for (const u of r.blues) {
    const pz = u.z;
    u.ph += dt * 16;
    u.z -= (u.g ? 3.8 : 7.5) * dt;
    if (u.z < -13.5) {
      const tx = Math.max(-2.6, Math.min(2.6, u.x));
      u.vx += ((tx - u.x) * 3 - u.vx) * Math.min(1, dt * 6);
    } else u.vx *= 1 - Math.min(1, dt * 1.5);
    u.x += u.vx * dt;
    const lim = LANE_HALF - (u.g ? 0.6 : 0.25);
    if (u.x < -lim) u.x = -lim; else if (u.x > lim) u.x = lim;
    for (const g of r.lv.gates) {
      const bit = 1 << g.id;
      if ((u.m & bit) || pz <= g.z || u.z > g.z || Math.abs(u.x - g.x) > g.w / 2) continue;
      u.m |= bit; g.flash = 1;
      if (g.op === '÷') { if (++g.n % 2) { u.hp = 0; burst(u.x, 0.5, u.z, COL.red, 3, 2); } continue; }
      const extra = g.op === '+' ? g.v : g.v - 1;
      for (let k = 1; k <= extra; k++) {
        const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (g.op === '+' ? 0.2 : 0.32);
        const nx = Math.max(g.x - g.w / 2 + 0.2, Math.min(g.x + g.w / 2 - 0.2, u.x + off));
        r.blues.length < MAX_BLUE && r.blues.push({ x: nx, z: u.z - 0.15 - Math.random() * 0.5, vx: off * 0.6, m: u.m, hp: 1, g: false, ph: Math.random() * 6.28 });
      }
      sfx('gate');
    }
    for (const sp of r.lv.spinners) {
      const dx = u.x - sp.x, dz = u.z - sp.z;
      if (dx * dx + dz * dz > (sp.len + 0.5) ** 2) continue;
      const c = Math.cos(sp.a), s = -Math.sin(sp.a);
      const t = Math.max(-sp.len, Math.min(sp.len, dx * c + dz * s));
      const ex = dx - c * t, ez = dz - s * t;
      if (ex * ex + ez * ez < (u.g ? 0.8 : 0.4) ** 2) {
        if (u.g) { u.hp -= dt * 12; }
        else { u.hp = 0; burst(u.x, 0.5, u.z, COL.blue, 3, 3); sfx('pop'); }
      }
    }
    if (u.z <= Z_FORT + 0.9 && u.hp > 0 && r.state === 'play') {
      const dmg = Math.ceil(u.hp);
      r.fortHP -= dmg; r.fortHit = 1;
      burst(u.x, 1 + Math.random() * 2, Z_FORT + 0.6, brickM[0].color, u.g ? 18 : 2, u.g ? 6 : 3);
      if (u.g) { pop('-' + dmg, u.x, 4, Z_FORT + 1, '#ffd65a'); shake = Math.max(shake, 0.5); }
      u.hp = 0; sfx('hit');
    }
  }

  // reds
  for (const e of r.reds) {
    e.ph += dt * 14;
    e.z += r.lv.redSpeed * (e.g ? 0.55 : 1) * dt;
    if (e.z > 4) e.vx += ((r.cx - e.x) * 0.9 - e.vx) * Math.min(1, dt * 2);
    else e.vx *= 1 - Math.min(1, dt * 0.8);
    e.x = Math.max(-LANE_HALF + 0.3, Math.min(LANE_HALF - 0.3, e.x + e.vx * dt));
    if (e.z >= Z_CANNON - 1 && e.hp > 0 && r.state === 'play') {
      e.hp = 0; r.lives -= e.g ? 3 : 1; r.hurt = 1; shake = Math.max(shake, 0.6);
      burst(e.x, 0.8, e.z, COL.red, 14, 5); sfx('hurt'); renderLives();
    }
  }

  // fights
  for (const b of bins) b.length = 0;
  for (const e of r.reds) if (e.hp > 0) bins[binOf(e.z)].push(e);
  outer: for (const u of r.blues) {
    if (u.hp <= 0) continue;
    const bi = binOf(u.z), span = u.g ? 2 : 1;
    for (let k = bi - span; k <= bi + span; k++) {
      if (k < 0 || k >= NB) continue;
      for (const e of bins[k]) {
        if (e.hp <= 0) continue;
        const rr = (u.g ? 0.85 : 0.32) + (e.g ? 0.85 : 0.32), dx = u.x - e.x, dz = u.z - e.z;
        if (dx * dx + dz * dz > rr * rr) continue;
        const d = Math.min(u.hp, e.hp); u.hp -= d; e.hp -= d;
        if (e.hp <= 0) { r.kills++; burst(e.x, 0.5, e.z, e.g ? COL.redG : COL.red, e.g ? 22 : 4, e.g ? 6 : 3); sfx('pop'); if (e.g) { pop('SMASH!', e.x, 3, e.z, '#ffb38f'); shake = Math.max(shake, 0.4); } }
        if (u.hp <= 0) { burst(u.x, 0.5, u.z, u.g ? COL.blueG : COL.blue, u.g ? 18 : 2, 3); continue outer; }
      }
    }
  }
  r.blues = r.blues.filter(u => u.hp > 0);
  r.reds = r.reds.filter(e => e.hp > 0);
  r.peak = Math.max(r.peak, r.blues.length);

  for (const p of r.ps) { p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; } p.life -= dt; }
  r.ps = r.ps.filter(p => p.life > 0);
  r.fortHit = Math.max(0, r.fortHit - dt * 6);

  if (fort.dead) {
    for (const b of fort.bricks) {
      b.v.y -= 18 * dt; b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt;
      if (b.m.position.y < 0.43 && b.v.y < 0) { b.m.position.y = 0.43; b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.6); }
    }
  }

  // end
  if (r.state === 'play') {
    if (r.fortHP <= 0) {
      r.fortHP = 0; r.state = 'won'; r.endT = 2.2; holding = false;
      fort.dead = true; shake = 1.2;
      for (const b of fort.bricks) {
        const d = b.m.position.clone(); d.y = 0;
        b.v.set(d.x * 1.6 + (Math.random() - 0.5) * 4, 5 + Math.random() * 7, 3 + Math.random() * 7);
        b.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
      }
      for (const e of r.reds) burst(e.x, 0.5, e.z, COL.red, 5, 3);
      r.kills += r.reds.length; r.reds = [];
      sfx('boom'); sfx('win');
    } else if (r.lives <= 0) {
      r.lives = 0; r.state = 'lost'; r.endT = 1.5; holding = false; renderLives(); sfx('lose');
    }
  } else r.endT -= dt;
}

// ---------- render ----------
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();
const fortTop = new THREE.Vector3(0, 8.6, Z_FORT);
function draw(dt) {
  const r = run;
  let i = 0;
  const put = (x, z, ph, g, red, alive = true) => {
    const s = g ? 3 : 1.3;
    const bob = Math.abs(Math.sin(ph)) * (g ? 0.12 : 0.09);
    E.set(red ? 0.18 : -0.18, red ? Math.PI : 0, Math.sin(ph) * 0.12);
    Q.setFromEuler(E); P.set(x, bob, z); SC.set(s, s, s);
    M.compose(P, Q, SC);
    bodies.setMatrixAt(i, M);
    bodies.setColorAt(i, red ? (g ? COL.redG : COL.red) : (g ? COL.blueG : COL.blue));
    M2.multiplyMatrices(M, VISOR_OFF); visors.setMatrixAt(i, M2);
    i++;
  };
  if (r) {
    for (const u of r.blues) put(u.x, u.z, u.ph, u.g, false);
    for (const e of r.reds) put(e.x, e.z, e.ph, e.g, true);
  }
  bodies.count = visors.count = i;
  bodies.instanceMatrix.needsUpdate = visors.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;

  let j = 0;
  if (r) for (const p of r.ps) {
    const s = p.s * Math.min(1, p.life * 3);
    E.set(p.life * 7, p.life * 5, 0); Q.setFromEuler(E); P.set(p.x, p.y, p.z); SC.set(s, s, s);
    M.compose(P, Q, SC); parts.setMatrixAt(j, M); parts.setColorAt(j, p.c); j++;
  }
  parts.count = j; parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;

  if (r) {
    cannon.position.x = r.cx;
    barrel.position.z = r.kick * 0.25;
    cannon.rotation.z = Math.sin(r.t * 40) * r.hurt * 0.08;
    const fh = r.fortHit;
    if (!fort.dead) {
      fort.group.position.x = (Math.random() - 0.5) * fh * 0.15;
      for (const m of brickM) m.emissive.setRGB(fh * 0.22, fh * 0.14, fh * 0.06);
    }
    if (fort.flag) fort.flag.rotation.y = Math.sin(r.t * 3) * 0.25;
  }
  for (const c of clouds) { c.position.x += dt * 0.4; if (c.position.x > 34) c.position.x = -34; }

  shake = Math.max(0, shake - dt * 2.2);
  camera.position.copy(CAM_POS).add(P.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
  renderer.render(scene, camera);

  // labels
  if (r && !fort.dead && r.state !== 'done') {
    const [x, y] = toScreen(fortTop);
    fortLbl.style.display = '';
    fortLbl.textContent = fmt(Math.ceil(r.fortHP));
    fortLbl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${1 + r.fortHit * 0.15})`;
  } else fortLbl.style.display = 'none';
  for (const p of popPool) {
    if (p.life <= 0) continue;
    p.life -= dt; p.p.y += dt * 2;
    if (p.life <= 0) { p.el.style.display = 'none'; continue; }
    const [x, y] = toScreen(p.p);
    p.el.style.opacity = Math.min(1, p.life * 3);
    p.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${1 + Math.max(0, p.life - 0.7) * 2})`;
  }
  if (r) {
    $('count-n').textContent = fmt(r.blues.length);
    $('charge-wrap').classList.toggle('full', r.charge >= giantNeed(S.up.giant) - 1);
  }
}

// ---------- sizing ----------
const fitPts = [[-6, 0, 22], [6, 0, 22], [-6, 0, -21.5], [6, 0, -21.5], [0, 9.2, -20.4]].map(a => new THREE.Vector3(...a));
function resize() {
  VW = innerWidth; VH = innerHeight;
  renderer.setSize(VW, VH, false);
  camera.aspect = VW / VH;
  const top = 1 - 2 * Math.min(0.22, 100 / VH), bot = -1 + 2 * Math.min(0.2, 52 / VH);
  const fits = () => fitPts.every(p => { tmpV.copy(p).project(camera); return Math.abs(tmpV.x) <= 0.98 && tmpV.y <= top && tmpV.y >= bot; });
  // pick the camera height and aim that show the whole lane as big as possible
  let best = null;
  for (let cy = 15; cy <= 30; cy += 1.5) for (let lz = -8; lz <= 5; lz += 0.5) {
    camera.position.set(0, cy, 29); camera.lookAt(0, 0, lz); camera.updateMatrixWorld();
    let lo = 15, hi = 110;
    camera.fov = hi; camera.updateProjectionMatrix(); if (!fits()) continue;
    while (hi - lo > 0.25) { camera.fov = (lo + hi) / 2; camera.updateProjectionMatrix(); if (fits()) hi = camera.fov; else lo = camera.fov; }
    if (!best || hi < best.f) best = { f: hi, cy, lz };
  }
  if (!best) best = { f: 70, cy: 27, lz: -1.5 };
  CAM_POS.set(0, best.cy, 29); CAM_LOOK.set(0, 0, best.lz);
  camera.position.copy(CAM_POS); camera.lookAt(CAM_LOOK); camera.fov = best.f; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
addEventListener('resize', resize);

// ---------- flow ----------
function finish() {
  const r = run, won = r.state === 'won';
  let gain, lines = [];
  if (won) {
    const bonus = Math.floor(r.peak / 6);
    gain = r.lv.reward + bonus;
    lines = [['Fort crushed', r.lv.reward], ['Biggest crowd ' + fmt(r.peak), bonus]];
    S.level = r.L + 1;
  } else {
    const pct = 1 - r.fortHP / r.fortMax;
    gain = Math.max(5, Math.round(r.lv.reward * 0.4 * pct));
    lines = [[`Fort damage ${Math.round(pct * 100)}%`, gain]];
  }
  S.coins += gain; save();
  $('res-title').textContent = won ? 'Fort crushed!' : 'Cannon overrun!';
  $('res-title').classList.toggle('lose', !won);
  $('res-sub').textContent = won ? `Level ${fmt(r.L)} cleared!` : `The fort had ${fmt(Math.ceil(r.fortHP))} left. Upgrades help!`;
  $('res-lines').innerHTML = lines.map(([a, b]) => `<div><span>${a}</span><span>+${fmt(b)}</span></div>`).join('');
  $('res-coins').textContent = fmt(gain);
  $('btn-next').textContent = won ? 'Next level' : 'Try again';
  $('result').hidden = false;
  paused = true; r.state = 'done';
  syncCoins();
}
function syncCoins() { $('coins').textContent = fmt(S.coins); $('shop-coins').textContent = fmt(S.coins); }
function renderShop() {
  syncCoins();
  $('btn-play').textContent = run && run.state === 'play' && run.t > 0 ? 'Resume' : 'Play level ' + fmt(S.level);
  $('shop').innerHTML = UPS.map(u => {
    const n = S.up[u.k], maxed = n >= u.max, c = cost(u, n);
    return `<div class="up"><div class="ic">${u.ic}</div><div><b>${u.name}</b><small>${u.label}: ${u.val(n)}${maxed ? ' (max)' : ' → ' + u.val(n + 1)}</small></div>` +
      `<button data-k="${u.k}" ${maxed || S.coins < c ? 'disabled' : ''}>${maxed ? 'Max' : `<span class="coin"></span>${fmt(c)}`}</button></div>`;
  }).join('');
}
$('shop').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const u = UPS.find(x => x.k === b.dataset.k), n = S.up[u.k], c = cost(u, n);
  if (n >= u.max || S.coins < c) return;
  S.coins -= c; S.up[u.k]++; save(); sfx('buy');
  if (run && run.t === 0 && u.k === 'armor') { run.lives = run.maxLives = livesOf(S.up.armor); renderLives(); }
  if (run) renderCharge();
  renderShop();
});
function openMenu() { paused = true; holding = false; $('result').hidden = true; renderShop(); $('menu').hidden = false; }
function play() {
  ac();
  if (!run || run.state !== 'play' || (run.L !== S.level && run.t === 0)) newRun(S.level);
  $('menu').hidden = true; $('result').hidden = true; paused = false;
  if (!hinted) $('hint').classList.remove('off');
}
$('btn-play').onclick = play;
$('btn-home').onclick = openMenu;
$('btn-next').onclick = () => { newRun(S.level); play(); };
$('btn-upgrades').onclick = () => { newRun(S.level); openMenu(); };
const sb = $('btn-sound');
const syncSound = () => sb.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
sb.onclick = () => { S.sound = !S.sound; save(); syncSound(); if (S.sound) sfx('buy'); };
syncSound();

// ---------- input ----------
let dragX = 0, dragStart = 0;
function unitsPerPx() {
  const [a] = toScreen(new THREE.Vector3(-5, 0, Z_CANNON)), [b] = toScreen(new THREE.Vector3(5, 0, Z_CANNON));
  return 10 / Math.max(40, b - a);
}
cv.addEventListener('pointerdown', e => {
  if (paused || !run) return;
  holding = true; ac();
  dragX = e.clientX; dragStart = run.tx;
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  if (!hinted) { hinted = true; $('hint').classList.add('off'); }
});
cv.addEventListener('pointermove', e => {
  if (!holding || !run) return;
  run.tx = Math.max(-4.6, Math.min(4.6, dragStart + (e.clientX - dragX) * unitsPerPx() * 1.15));
});
const up = () => { holding = false; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); addEventListener('blur', up);
addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keyL = true;
  else if (e.key === 'ArrowRight' || e.key === 'd') keyR = true;
  else if (e.key === ' ') { if (!paused) { holding = true; if (!hinted) { hinted = true; $('hint').classList.add('off'); } } e.preventDefault(); }
  else return;
  ac();
});
addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') keyL = false;
  else if (e.key === 'ArrowRight' || e.key === 'd') keyR = false;
  else if (e.key === ' ') holding = false;
});
document.addEventListener('visibilitychange', () => { if (document.hidden && run && run.state === 'play' && !paused) openMenu(); });

// ---------- boot ----------
try { await Promise.race([document.fonts.load('86px "Lilita One"'), new Promise(r => setTimeout(r, 2000))]); } catch (e) {}
resize();
newRun(S.level);
openMenu();
let lastT = performance.now();
function frame(t) {
  const dt = Math.min(0.033, Math.max(0, (t - lastT) / 1000)); lastT = t;
  if (run && !paused) {
    update(dt);
    if ((run.state === 'won' || run.state === 'lost') && run.endT <= 0) finish();
  }
  draw(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__cb = { get run() { return run; }, S };
