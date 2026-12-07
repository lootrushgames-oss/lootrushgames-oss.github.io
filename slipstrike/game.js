// Slipstrike — fast-movement arena shooter. Original game by LootRush Games.
import * as THREE from 'three';
import { R, STEP, STAND_H, CROUCH_H, mapGroup, overlapsAny, floorBelow, rayAABB, rayWorld, clearWorld, buildNav, nearestNode, findPath, nav, solids } from './world.js';
import { MAPS } from './maps.js';
import { WEAPONS, SECONDARY, buildViewmodel, worldGun, OPTICS, OPTIC_SLOTS, opticFov, RETICLE_SHAPES, RETICLE_COLORS, reticleTexture, reticleDataURL } from './weapons.js';
import { Net, netAvailable } from './net.js';
import * as A from './audio.js';

const V3 = THREE.Vector3;
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- tuning
const GRAV = 24, JUMP = 8.8, RUN = 8.5, CROUCH_SPD = 4;
const ACC = 12, FRIC = 7, SLIDE_FRIC = 0.45, AIR_ACC = 12, AIR_CAP = 0.85, MAX_SPD = 24;
const SLIDE_BOOST = 4.5, SLIDE_CAP = 16, SLIDE_TIME = 0.8, SLIDE_CD = 0.9;
const DIFF = { casual: { react: 2.1, spread: 0.065, skill: [0.22, 0.42], err: 2.2 }, easy: { react: 1.7, spread: 0.035, skill: [0.4, 0.6] }, normal: { react: 1.2, spread: 0.018, skill: [0.55, 0.8] }, hard: { react: 0.85, spread: 0.006, skill: [0.75, 0.95] }, insane: { react: 0.55, spread: 0.002, skill: [0.9, 1] } };
let diff = DIFF.normal;
const RESPAWN = 2.5;
let MATCH_TIME = 300, GOAL = 20;
const BOT_NAMES = ['Vexa', 'Bolt', 'Mako', 'Rook', 'Juno', 'Kestrel', 'Nyx', 'Pike', 'Sable'];
const BOT_COLORS = [0xff5d8f, 0x4dd6ff, 0x9bff6a, 0xffa94d, 0xc77dff, 0xff4d4d, 0x4dffc3, 0xffe14d, 0x7d8cff];

// ---------------------------------------------------------------- renderer
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

const scene = new THREE.Scene();
scene.add(mapGroup);
scene.fog = new THREE.Fog(0xf0a07e, 45, 150);
const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(55, 1, 0.01, 10);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = vmCam.aspect = w / h;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const skyGeo = new THREE.SphereGeometry(400, 32, 16);
skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(skyGeo.attributes.position.count * 3), 3));
scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(18, 32), new THREE.MeshBasicMaterial({ color: 0xfff1c4, fog: false }));
scene.add(sunDisc);
const hemi = new THREE.HemisphereLight(0xffe3cf, 0x5b4b8a, 1.5); scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.4);
sunLight.castShadow = true; sunLight.shadow.mapSize.set(2048, 2048); sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
const muzzleLight = new THREE.PointLight(0xffc870, 0, 9, 2); scene.add(muzzleLight);
vmScene.add(new THREE.HemisphereLight(0xffe3cf, 0x5b4b8a, 1.8));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.6); vmSun.position.set(1, 2, 1); vmScene.add(vmSun);
const vmMuzzle = new THREE.PointLight(0xffc870, 0, 2, 2); vmMuzzle.position.set(0.1, -0.1, -0.7); vmScene.add(vmMuzzle);

// snow
const snow = (() => {
  const n = 2500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = rand(-40, 40); pos[i * 3 + 1] = rand(0, 30); pos[i * 3 + 2] = rand(-40, 40); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false }));
  p.frustumCulled = false; p.visible = false; scene.add(p); return p;
})();

// ---------------------------------------------------------------- effects (declared early: loadMap uses decals)
const fx = [];
const fxGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
const fxMats = new Map();
const fxMat = c => { if (!fxMats.has(c)) fxMats.set(c, new THREE.MeshBasicMaterial({ color: c })); return fxMats.get(c); };
function burst(at, color, n, speed = 3) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(fxGeo, fxMat(color)); m.position.copy(at); scene.add(m);
    fx.push({ m, v: new V3(rand(-1, 1), rand(0, 1.5), rand(-1, 1)).multiplyScalar(speed), life: rand(0.3, 0.7) });
  }
}
function tracer(a, b, color, life = 0.06) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b]);
  const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  scene.add(m); fx.push({ m, life, line: true, max: life });
}
const decalGeo = new THREE.PlaneGeometry(0.13, 0.13);
const decalMat = new THREE.MeshBasicMaterial({ color: 0x1a1414, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const decals = Array.from({ length: 80 }, () => { const m = new THREE.Mesh(decalGeo, decalMat); m.visible = false; scene.add(m); return m; });
let decalI = 0;
function decal(p, s) {
  const dists = [p.x - s.min.x, s.max.x - p.x, p.y - s.min.y, s.max.y - p.y, p.z - s.min.z, s.max.z - p.z];
  const k = dists.indexOf(Math.min(...dists));
  const n = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]][k];
  const m = decals[decalI++ % decals.length];
  m.position.set(p.x + n[0] * 0.005, p.y + n[1] * 0.005, p.z + n[2] * 0.005);
  m.lookAt(p.x + n[0], p.y + n[1], p.z + n[2]); m.rotation.z = Math.random() * 3; m.visible = true;
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i]; p.life -= dt;
    if (p.line) p.m.material.opacity = Math.max(0, p.life / p.max);
    else { p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8; }
    if (p.life <= 0) {
      scene.remove(p.m);
      if (p.line) { p.m.geometry.dispose(); p.m.material.dispose(); }
      fx.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- maps
let map = MAPS[0], spawns = [];
function loadMap(m) {
  map = m;
  clearWorld();
  decals.forEach(d => (d.visible = false));
  m.build();
  const p = skyGeo.attributes.position, col = skyGeo.attributes.color;
  const top = new THREE.Color(m.sky[0]), mid = new THREE.Color(m.sky[1]), low = new THREE.Color(m.sky[2]), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 400;
    if (y > 0.05) c.copy(mid).lerp(top, Math.pow(Math.min(1, (y - 0.05) / 0.6), 0.7)); else c.copy(mid).lerp(low, Math.min(1, (0.05 - y) * 6));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  scene.fog.color.set(m.fog[0]); scene.fog.near = m.fog[1]; scene.fog.far = m.fog[2];
  hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2];
  sunLight.color.set(m.sun[0]); sunLight.intensity = m.sun[1]; sunLight.position.set(...m.sun[2]);
  const ext = Math.max(m.bounds[1] - m.bounds[0], m.bounds[3] - m.bounds[2]) / 2 + 6;
  Object.assign(sunLight.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 200 });
  sunLight.shadow.camera.updateProjectionMatrix();
  sunDisc.material.color.set(m.sunDisc);
  sunDisc.position.set(...m.sun[2]).normalize().multiplyScalar(330); sunDisc.lookAt(0, 0, 0);
  snow.visible = !!m.snow;
  A.setReverb(m.id === 'frostworks' ? 0.3 : 0.2);
  const [x0, x1, z0, z1] = m.bounds;
  buildNav(x0, x1, z0, z1, 2);
  spawns = m.spawns.map(([x, z]) => {
    const y = floorBelow(x, z, 0.5);
    if (y > -Infinity && !overlapsAny(x, y + 0.02, z, STAND_H)) return new V3(x, y + 0.01, z);
    const n = nearestNode(new V3(x, 0, z)); return new V3(n.x, n.y + 0.01, n.z);
  });
}

// ---------------------------------------------------------------- hit tests
function rayHit(o, d, maxT = 400) {
  let best = maxT, hit = null;
  for (const s of solids) { const t = rayAABB(o, d, s.min, s.max, best); if (t < best) { best = t; hit = s; } }
  return { t: best, solid: hit };
}
const _mn = new V3(), _mx = new V3();
function hitboxes(f, o, d, maxT) {
  const top = f.pos.y + f.h, headH = 0.42;
  _mn.set(f.pos.x - 0.25, top - headH, f.pos.z - 0.25); _mx.set(f.pos.x + 0.25, top, f.pos.z + 0.25);
  const th = rayAABB(o, d, _mn, _mx, maxT);
  _mn.set(f.pos.x - R, f.pos.y, f.pos.z - R); _mx.set(f.pos.x + R, top - headH, f.pos.z + R);
  const tb = rayAABB(o, d, _mn, _mx, maxT);
  if (th <= tb) return { t: th, head: th < Infinity };
  return { t: tb, head: false };
}

// ---------------------------------------------------------------- fighters
function nameTag(name, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 34px Segoe UI, sans-serif'; g.textAlign = 'center';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(name, 128, 44);
  g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillText(name, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.scale.set(1.6, 0.4, 1); s.position.y = 2.15; return s;
}
function makeAvatar(color, w, name) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2240 });
  const part = (par, sw, sh, sd, m, x, y, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), m); p.position.set(x, y, z); p.castShadow = true; par.add(p); return p; };
  const legL = part(g, 0.22, 0.75, 0.28, dark, -0.13, 0.68, 0), legR = part(g, 0.22, 0.75, 0.28, dark, 0.13, 0.68, 0);
  legL.geometry.translate(0, -0.3, 0); legR.geometry.translate(0, -0.3, 0);
  part(g, 0.66, 0.62, 0.4, mat, 0, 1.06, 0);
  part(g, 0.5, 0.1, 0.42, dark, 0, 0.78, 0);
  const upper = new THREE.Group(); upper.position.y = 1.3; g.add(upper);
  part(upper, 0.42, 0.4, 0.42, mat, 0, 0.28, 0);
  part(upper, 0.34, 0.12, 0.05, new THREE.MeshBasicMaterial({ color: 0xfff2a8 }), 0, 0.3, -0.22);
  part(upper, 0.16, 0.16, 0.42, mat, 0.32, -0.15, -0.15); part(upper, 0.16, 0.16, 0.42, mat, -0.24, -0.15, -0.3);
  const tag = nameTag(name, color); g.add(tag);
  g.userData = { mat, upper, legL, legR, tag, gun: null, gunId: null };
  setAvatarGun(g, w);
  scene.add(g);
  return g;
}
function setAvatarGun(a, w) {
  const u = a.userData;
  if (u.gunId === w.id) return;
  if (u.gun) u.upper.remove(u.gun);
  u.gun = worldGun(w); u.gun.position.set(0.12, -0.1, -0.5); u.upper.add(u.gun); u.gunId = w.id;
}

// kind: 'local' (you), 'bot' (simulated by the host), 'remote' (driven by network snapshots)
class Fighter {
  constructor(id, name, color, kind, primary, isBot = kind === 'bot') {
    this.id = id; this.name = name; this.color = color; this.kind = kind; this.isPlayer = kind === 'local'; this.isBot = isBot;
    this.pos = new V3(); this.vel = new V3(); this.yaw = 0; this.pitch = 0; this.recoil = 0;
    this.h = STAND_H;
    this.input = { f: 0, s: 0, jump: false, slide: false };
    this.kills = 0; this.deaths = 0; this.streak = 0; this.alive = false; this.respawnT = 0;
    this.defs = [primary, SECONDARY];
    this.slots = this.defs.map(w => ({ ammo: w.mag, reloadT: 0, seq: 0 }));
    this.slot = 0;
    this.fireCd = 0; this.slideT = 0; this.slideCd = 0; this.grounded = false; this.hurtT = 9; this.flash = 0;
    this.hp = 100; this.killer = null; this.stepDist = 0; this.sinceShot = 9; this.walkT = 0;
    this.netBuf = [];
    if (kind !== 'local') this.avatar = makeAvatar(color, primary, name);
    if (kind === 'bot') this.ai = { target: null, seeT: 0, scanT: 0, strafe: 1, strafeT: 0, goal: null, path: null, pi: 0, repathT: 0, goalT: 0, stuckT: 0, lastSeen: null, skill: rand(...diff.skill), errX: 0, errY: 0, visible: false };
  }
  get w() { return this.defs[this.slot]; }
  get ws() { return this.slots[this.slot]; }
  get speedMul() { return this.w.move; }
}

let fighters = [], player = null;
const byId = id => fighters.find(f => f.id === id);
const authority = () => net.mode !== 'client';

function pickSpawn(f) {
  let best = spawns[0], bestD = -1;
  for (const s of spawns) {
    let d = Infinity;
    for (const o of fighters) if (o !== f && o.alive) d = Math.min(d, o.pos.distanceTo(s));
    d += Math.random() * 6;
    if (d > bestD) { bestD = d; best = s; }
  }
  return best;
}
function spawn(f) {
  const s = pickSpawn(f);
  const cx = (map.bounds[0] + map.bounds[1]) / 2, cz = (map.bounds[2] + map.bounds[3]) / 2;
  f.pos.copy(s); f.vel.set(0, 0, 0); f.hp = 100; f.alive = true; f.h = STAND_H; f.slideT = 0; f.recoil = 0;
  f.yaw = Math.atan2(-(cx - s.x), -(cz - s.z)); f.pitch = 0;
  f.slots.forEach((ws, i) => { ws.ammo = f.defs[i].mag; ws.reloadT = 0; });
  f.slot = 0; f.hurtT = 9; f.streak = 0;
  if (f.avatar) f.avatar.visible = true;
  if (f.ai) Object.assign(f.ai, { target: null, seeT: 0, goal: null, path: null, lastSeen: null, visible: false });
  if (f.kind === 'remote') {
    f.netBuf = [{ t: performance.now(), x: s.x, y: s.y, z: s.z, yaw: f.yaw, pitch: 0, h: STAND_H, vx: 0, vz: 0, g: 1 }];
    net.send(net.connFor(f.id), { t: 'spawn', p: [s.x, s.y, s.z], yaw: f.yaw });
  }
  if (f.isPlayer) localSpawned();
}
function localSpawned() {
  player.alive = true; player.hp = 100; player.fell = false;
  bannerT = 0; $('banner').style.opacity = 0; vm.swap = 1; A.foley('draw');
}
// ---------------------------------------------------------------- movement
const _wish = new V3();
function accelerate(e, dir, wishspeed, accel, cap, dt) {
  const cur = e.vel.x * dir.x + e.vel.z * dir.z;
  const add = Math.min(wishspeed, cap) - cur;
  if (add <= 0) return;
  const a = Math.min(accel * dt * wishspeed, add);
  e.vel.x += dir.x * a; e.vel.z += dir.z * a;
}
function surfaceAt(e) {
  if (e.pos.y > 0.3) return map.id === 'frostworks' ? 'metal' : map.id === 'dustline' ? 'wood' : 'tile';
  return map.surface;
}
// returns the outward normal [nx, nz] of a tall wall right beside e, if e runs along it
const WALL_NORMALS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function findWall(e, hs) {
  const vx = e.vel.x / (hs || 1), vz = e.vel.z / (hs || 1);
  for (const n of WALL_NORMALS) {
    if (Math.abs(vx * n[0] + vz * n[1]) > 0.75) continue;
    const s = overlapsAny(e.pos.x - n[0] * 0.18, e.pos.y + 0.3, e.pos.z - n[1] * 0.18, e.h - 0.5);
    if (s && s.max.y > e.pos.y + e.h * 0.85 && s.min.y < e.pos.y + 0.5) return n;
  }
  return null;
}
function physics(e, dt) {
  const inp = e.input, sy = Math.sin(e.yaw), cy = Math.cos(e.yaw);
  _wish.set(-sy * inp.f + cy * inp.s, 0, -cy * inp.f - sy * inp.s);
  const wl = Math.hypot(_wish.x, _wish.z); if (wl > 0) _wish.multiplyScalar(1 / wl);
  let hs = Math.hypot(e.vel.x, e.vel.z);
  const run = RUN * e.speedMul * (e.isPlayer && vm.ads > 0.5 ? 0.7 : 1);

  if (inp.slide && e.grounded && e.slideT <= 0 && e.slideCd <= 0 && hs > 5) {
    const ns = Math.max(hs, Math.min(hs + SLIDE_BOOST, SLIDE_CAP));
    e.vel.x *= ns / hs; e.vel.z *= ns / hs; hs = ns;
    e.slideT = SLIDE_TIME; e.slideCd = SLIDE_CD;
    if (e.isPlayer) A.slide(true, surfaceAt(e));
  }
  const wantCrouch = inp.slide || e.slideT > 0;
  if (wantCrouch) e.h = CROUCH_H;
  else if (e.h < STAND_H && !overlapsAny(e.pos.x, e.pos.y, e.pos.z, STAND_H)) e.h = STAND_H;

  // jump: hold to bunny hop, a press just before landing is buffered, and coyote time just after a ledge
  const pressed = inp.jump && !e.prevJump; e.prevJump = inp.jump;
  if (pressed) e.jumpBuf = 0.15; else e.jumpBuf = (e.jumpBuf || 0) - dt;
  e.airT = e.grounded ? 0 : (e.airT || 0) + dt;
  if (e.grounded) { e.didJump = false; e.wallTime = 0; }
  let jumped = false;
  const canJump = e.grounded || (e.airT < 0.12 && !e.didJump && e.vel.y <= 0.5);
  if (canJump && (inp.jump || e.jumpBuf > 0)) {
    e.vel.y = JUMP; e.grounded = false; jumped = true; e.didJump = true; e.slideT = 0; e.jumpBuf = 0;
    if (e.isPlayer) A.jump();
  }
  // wall run: airborne, moving fast, sliding along a tall wall
  e.wallCd = (e.wallCd || 0) - dt;
  let wallN = null;
  if (!e.grounded && !jumped && e.wallCd <= 0 && (e.wallTime || 0) < 1.5 && (hs > 6.5 || e.wallN) && (inp.f || inp.s)) {
    wallN = findWall(e, hs);
    if (wallN && e.wallN && (wallN[0] !== e.wallN[0] || wallN[1] !== e.wallN[1]) && e.wallTime > 0.1) wallN = null;
  }
  if (wallN) {
    if (!e.wallN) { e.vel.y = clamp(e.vel.y, 2.6, 4.6); e.wallTime = e.wallTime || 0; if (e.isPlayer) A.footstep(surfaceAt(e), null, 0, 0.9); }
    e.wallN = wallN; e.wallTime += dt;
    const vn = e.vel.x * wallN[0] + e.vel.z * wallN[1];
    if (vn < 0) { e.vel.x -= vn * wallN[0]; e.vel.z -= vn * wallN[1]; } // no velocity into the wall
    const h2 = Math.hypot(e.vel.x, e.vel.z), want = Math.max(RUN * 1.2, Math.min(h2 + 3 * dt, MAX_SPD));
    if (h2 > 0.1) { e.vel.x *= want / h2; e.vel.z *= want / h2; }
    e.stepDist += h2 * dt; if (e.stepDist > 2.2) { e.stepDist = 0; if (e.isPlayer) A.footstep(surfaceAt(e), null, 0, 0.5); }
    if (pressed) { // kick off the wall
      e.vel.x += wallN[0] * 7; e.vel.z += wallN[1] * 7; e.vel.y = JUMP * 0.95;
      e.wallCd = 0.35; wallN = null; e.didJump = true; jumped = true;
      if (e.isPlayer) A.jump();
    }
  }
  if (!wallN && e.wallN) { e.wallN = null; if (e.wallTime >= 1.5) e.wallCd = 0.5; }
  e.wallRunning = !!wallN;
  if (e.grounded && !jumped) {
    const fr = e.slideT > 0 ? SLIDE_FRIC : FRIC;
    if (hs > 0) {
      const drop = Math.max(hs, e.slideT > 0 ? 0 : 2) * fr * dt, ns = Math.max(hs - drop, 0);
      e.vel.x *= ns / hs; e.vel.z *= ns / hs;
    }
    if (wl > 0) {
      if (e.slideT > 0) accelerate(e, _wish, 2, ACC, 2, dt);
      else { const sp = e.h < STAND_H ? CROUCH_SPD : run; accelerate(e, _wish, sp, ACC, sp, dt); }
    }
  } else if (wl > 0) accelerate(e, _wish, run, AIR_ACC, AIR_CAP, dt);

  if (e.wallRunning) { e.vel.y -= GRAV * 0.3 * dt; if (e.vel.y < -2.5) e.vel.y = -2.5; }
  else e.vel.y -= GRAV * dt;
  if (e.vel.y < -40) e.vel.y = -40;
  hs = Math.hypot(e.vel.x, e.vel.z);
  if (hs > MAX_SPD) { e.vel.x *= MAX_SPD / hs; e.vel.z *= MAX_SPD / hs; }
  e.slideT -= dt; e.slideCd -= dt;
  if (e.isPlayer && e.slideT <= 0) A.slide(false);

  const was = e.grounded, vyBefore = e.vel.y; e.grounded = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(e.vel.x), Math.abs(e.vel.y), Math.abs(e.vel.z)) * dt / 0.2));
  const sdt = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const a of ['x', 'z']) {
      const amt = e.vel[a] * sdt; if (!amt) continue;
      e.pos[a] += amt;
      for (let k = 0; k < 3; k++) {
        const s = overlapsAny(e.pos.x, e.pos.y, e.pos.z, e.h); if (!s) break;
        const rise = s.max.y - e.pos.y;
        if (rise > 0 && rise <= (was || e.grounded ? STEP : STEP + 0.15) && !overlapsAny(e.pos.x, s.max.y + 0.001, e.pos.z, e.h)) e.pos.y = s.max.y + 0.001;
        else { e.pos[a] = amt > 0 ? s.min[a] - R - 1e-4 : s.max[a] + R + 1e-4; e.vel[a] = 0; }
      }
    }
    const amt = e.vel.y * sdt; e.pos.y += amt;
    const s = overlapsAny(e.pos.x, e.pos.y, e.pos.z, e.h);
    if (s) {
      if (amt < 0) { e.pos.y = s.max.y; e.grounded = true; } else e.pos.y = s.min.y - e.h - 1e-4;
      e.vel.y = 0;
    }
  }
  if (e.grounded && !was && vyBefore < -6 && e.isPlayer) { A.land(surfaceAt(e), vyBefore < -14); vm.land = Math.min(1, -vyBefore / 20); }
  if (e.grounded && e.slideT <= 0) {
    const d = Math.hypot(e.vel.x, e.vel.z) * dt; e.stepDist += d; e.walkT += d;
    if (e.stepDist > 2.4) {
      e.stepDist = 0;
      if (e.isPlayer) A.footstep(surfaceAt(e), null, 0, 0.55);
      else if (player) { const dist = e.pos.distanceTo(player.pos); if (dist < 30) A.footstep(surfaceAt(e), e.pos, dist, 0.9); }
    }
  }
  if (e.pos.y < -15) damage(e, null, 999, false);
}

// ---------------------------------------------------------------- weapons
const _dir = new V3(), _o = new V3(), _d = new V3(), _up = new V3(0, 1, 0), _right = new V3(), _eye = new V3();
function aimDir(e, out) {
  const p = e.pitch + e.recoil, cp = Math.cos(p);
  return out.set(-Math.sin(e.yaw) * cp, Math.sin(p), -Math.cos(e.yaw) * cp);
}
function eyePos(e, out) { return out.set(e.pos.x, e.pos.y + e.h - 0.2, e.pos.z); }
const pendingFoley = [];
function startReload(e) {
  const ws = e.ws;
  if (ws.reloadT > 0 || ws.ammo >= e.w.mag || !e.alive) return;
  ws.reloadT = e.w.reload; ws.seq = 0; ws.dropped = false;
}
function swapTo(e, i) {
  if (i === e.slot || !e.defs[i]) return;
  e.ws.reloadT = 0; e.slot = i; e.fireCd = Math.max(e.fireCd, 0.35);
  if (e.isPlayer) { vm.swap = 1; A.foley('draw'); }
}
function weaponTick(e, dt) {
  e.fireCd -= dt; e.sinceShot += dt;
  const ws = e.ws, w = e.w;
  if (ws.reloadT > 0) {
    ws.reloadT -= dt;
    const prog = 1 - ws.reloadT / w.reload;
    while (ws.seq < w.reloadSeq.length && prog >= w.reloadSeq[ws.seq][0]) {
      const name = w.reloadSeq[ws.seq][1]; ws.seq++;
      if (e.isPlayer) A.foley(name, null, 0, 0.9);
      else if (player) { const d = e.pos.distanceTo(player.pos); if (d < 18) A.foley(name, e.pos, d, 0.7); }
    }
    if (ws.reloadT <= 0) { ws.reloadT = 0; ws.ammo = w.mag; }
  }
  e.recoil *= Math.pow(0.004, dt);
}
const r2 = v => Math.round(v * 100) / 100;
function tryFire(e, spread) {
  const ws = e.ws, w = e.w;
  if (ws.reloadT > 0 || e.fireCd > 0) return false;
  if (ws.ammo <= 0) { if (e.isPlayer) A.foley('click'); startReload(e); e.fireCd = 0.25; return false; }
  ws.ammo--; e.fireCd = w.rate; e.sinceShot = 0;
  eyePos(e, _o); aimDir(e, _dir);
  _right.crossVectors(_dir, _up).normalize();
  const muzzle = _o.clone().addScaledVector(_dir, 0.8).addScaledVector(_right, e.isPlayer ? 0.16 : 0.3).addScaledVector(_up, e.isPlayer ? -0.12 : -0.4);
  let anyHit = false, killed = false, headHit = false;
  const ends = [], claims = new Map();
  for (let p = 0; p < w.pellets; p++) {
    _d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread).add(_dir).normalize();
    const wh = rayHit(_o, _d);
    let best = null, bestT = wh.t, bestHead = false;
    for (const f of fighters) {
      if (f === e || !f.alive) continue;
      const h = hitboxes(f, _o, _d, bestT);
      if (h.t < bestT) { bestT = h.t; best = f; bestHead = h.head; }
    }
    const end = _o.clone().addScaledVector(_d, Math.min(bestT, 300));
    if (p < 3 || e.isPlayer) { tracer(muzzle, end, e.isPlayer ? 0xfff2a8 : 0xffc2d2, w.id === 'longshot' ? 0.18 : 0.06); if (p < 3) ends.push([r2(end.x), r2(end.y), r2(end.z)]); }
    if (best) {
      let dmg = w.dmg * (bestHead ? w.head : 1); // headshots crit with the weapon's multiplier
      if (w.falloff) dmg *= clamp(1 - (bestT - w.falloff[0]) / (w.falloff[1] - w.falloff[0]), 0.25, 1);
      anyHit = true; headHit ||= bestHead;
      if (authority()) killed = damage(best, e, dmg, bestHead) || killed;
      else { const c = claims.get(best.id) || { d: 0, h: false }; c.d += dmg; c.h ||= bestHead; claims.set(best.id, c); }
      if (e.isPlayer) dmgNumber(dmg, bestHead);
      burst(end, best.color, 4);
    } else if (wh.solid && bestT < 300) {
      burst(end, 0xfff6d8, 2, 2.5); decal(end, wh.solid);
      if (player) A.impact(end, end.distanceTo(player.pos), false);
    }
    if (!e.isPlayer && player && player.alive && best !== player) {
      eyePos(player, _eye); const along = _eye.clone().sub(_o).dot(_d);
      if (along > 2 && along < bestT) { const closest = _o.clone().addScaledVector(_d, along); if (closest.distanceTo(_eye) < 1.6 && Math.random() < 0.6) A.bulletWhiz(closest); }
    }
  }
  for (const [id, c] of claims) net.sendHost({ t: 'hit', v: id, d: Math.round(c.d * 10) / 10, h: c.h });
  if (w.after) for (let i = 0; i < w.after.length; i += 2) pendingFoley.push({ t: w.after[i], name: w.after[i + 1], e });
  // tell everyone else so they see tracers and hear the shot
  const shotMsg = { t: 'shot', id: e.id, w: w.id, o: [r2(muzzle.x), r2(muzzle.y), r2(muzzle.z)], e: ends };
  if (net.mode === 'host') net.broadcast(shotMsg); else if (net.mode === 'client' && e.isPlayer) net.sendHost(shotMsg);
  if (e.isPlayer) {
    A.gunshot(w.snd, null, 0, 0.9);
    vm.kick = 1; vm.flash = 0.05; vm.cyl += Math.PI / 3;
    e.recoil = Math.min(e.recoil + w.kick * rand(0.85, 1.15), 0.35);
    e.yaw += w.kickYaw * rand(-1, 1);
    muzzleLight.position.copy(muzzle); muzzleLight.intensity = 30; vmMuzzle.intensity = 3;
    if (anyHit) hitMarker(killed, headHit);
  } else {
    A.gunshot(w.snd, muzzle, e.pos.distanceTo(player.pos), 0.8);
  }
  if (ws.ammo <= 0) startReload(e);
  return true;
}
// a shot fired by someone else in an online match: visuals and sound only
function remoteShot(m) {
  const f = byId(m.id); if (!f || f.isPlayer) return;
  const w = [...WEAPONS, SECONDARY].find(x => x.id === m.w) || f.w;
  const o = new V3(...m.o);
  for (const e of m.e) { const end = new V3(...e); tracer(o, end, 0xffc2d2, w.id === 'longshot' ? 0.18 : 0.06); burst(end, 0xfff6d8, 2, 2.5); }
  A.gunshot(w.snd, o, o.distanceTo(player.pos), 0.8);
  f.sinceShot = 0;
  if (player.alive && m.e.length) {
    eyePos(player, _eye); const end = new V3(...m.e[0]), d = end.clone().sub(o), L = d.length(); d.divideScalar(L);
    const along = _eye.clone().sub(o).dot(d);
    if (along > 2 && along < L) { const c = o.clone().addScaledVector(d, along); if (c.distanceTo(_eye) < 1.6) A.bulletWhiz(c); }
  }
}

// authoritative damage (host / offline only)
function damage(v, attacker, dmg, head) {
  if (!v.alive) return false;
  v.hp -= dmg; v.hurtT = 0; v.flash = 1;
  if (v.isPlayer) localHurt(attacker, head, v.hp);
  if (v.kind === 'remote') net.send(net.connFor(v.id), { t: 'hurt', a: attacker?.id, h: head, hp: Math.max(0, Math.round(v.hp)) });
  if (v.ai && attacker && !v.ai.visible) { v.ai.lastSeen = attacker.pos.clone(); v.ai.path = null; }
  if (v.hp > 0) return false;
  v.alive = false; v.hp = 0; v.deaths++; v.respawnT = RESPAWN; v.killer = attacker; v.streak = 0;
  if (attacker && attacker !== v) {
    attacker.kills++; attacker.streak++;
    if (attacker.alive) { attacker.hp = 100; if (attacker.kind === 'remote') net.send(net.connFor(attacker.id), { t: 'heal' }); } // full health on every kill
  }
  const msg = { t: 'kill', k: attacker?.id ?? null, v: v.id, h: head, w: attacker?.w.name ?? '' };
  onKill(msg);
  if (net.mode === 'host') { net.broadcast(msg); sendRoster(); }
  if (attacker && attacker.kills >= GOAL) endMatch();
  return true;
}
function localHurt(attacker, head, hp) {
  player.hp = hp;
  hurtFlash = Math.min(1, hurtFlash + 0.35); A.hurt();
  if (head) A.headCrunch(null, 0, 0.5);
  if (attacker) hurtDir(attacker);
}
// kill event (everyone runs this: host directly, clients from the network)
function onKill(m) {
  const k = m.k ? byId(m.k) : null, v = byId(m.v);
  if (!v) return;
  if (authority() === false) { v.alive = false; if (k && k !== v) k.streak = (k.streak || 0) + 1; v.streak = 0; }
  if (v.avatar) v.avatar.visible = false;
  burst(new V3(v.pos.x, v.pos.y + 1, v.pos.z), v.color, 18, 6);
  killFeed(k, v, m.h, m.w);
  if (v.isPlayer) { v.alive = false; v.killer = k; v.respawnT = RESPAWN; A.slide(false); }
  if (k && k.isPlayer && v !== k) {
    if (m.h) A.headCrunch(); A.killConfirm(m.h);
    if (!authority()) hitMarker(true, m.h);
    const s = k.streak;
    banner(`ELIMINATED ${v.name}`, [m.h ? 'Headshot' : '', s >= 3 ? `${s} kill streak` : ''].filter(Boolean).join(' · '));
  }
}
// ---------------------------------------------------------------- bots
function los(a, b) {
  eyePos(a, _o);
  _d.set(b.pos.x - _o.x, b.pos.y + b.h * 0.7 - _o.y, b.pos.z - _o.z);
  const dist = _d.length(); _d.multiplyScalar(1 / dist);
  return rayWorld(_o, _d, dist) >= dist - 0.05;
}
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function turnTo(e, yaw, pitch, rate, dt) {
  const dy = angDiff(yaw, e.yaw), dp = pitch - e.pitch, m = rate * dt;
  e.yaw += clamp(dy, -m, m); e.pitch += clamp(dp, -m, m);
  return Math.hypot(angDiff(yaw, e.yaw), pitch - e.pitch);
}
let okNodes = [];
function pickGoal(b) {
  const ai = b.ai, foes = fighters.filter(f => f !== b && f.alive);
  if (foes.length && Math.random() < 0.55) ai.goal = foes[(Math.random() * foes.length) | 0].pos.clone();
  else { if (!okNodes.length) okNodes = nav.nodes.filter(n => n.ok); const n = okNodes[(Math.random() * okNodes.length) | 0] || b.pos; ai.goal = new V3(n.x, n.y, n.z); }
  ai.path = null; ai.goalT = rand(6, 12);
}
function followPath(b, dt) {
  const ai = b.ai, inp = b.input;
  ai.repathT -= dt;
  if (!ai.path || ai.repathT <= 0) {
    ai.path = findPath(nearestNode(b.pos), nearestNode(ai.goal)); ai.pi = 0; ai.repathT = 3;
    if (!ai.path) { pickGoal(b); return; }
  }
  while (ai.pi < ai.path.length - 1) {
    const n = ai.path[ai.pi];
    if (Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < 1.0 && Math.abs(n.y - b.pos.y) < 1.2) ai.pi++; else break;
  }
  const n = ai.path[ai.pi];
  if (!n || (ai.pi >= ai.path.length - 1 && Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < 1.2)) { ai.lastSeen = null; pickGoal(b); return; }
  _d.set(n.x - b.pos.x, 0, n.z - b.pos.z);
  turnTo(b, Math.atan2(-_d.x, -_d.z), 0, 9, dt);
  inp.f = 1; inp.s = 0;
  if (n.y > b.pos.y + 0.7 && _d.length() < 1.6) inp.jump = true;
}
function botThink(b, dt) {
  const ai = b.ai, inp = b.input;
  inp.jump = false; inp.slide = false;
  ai.scanT -= dt;
  if (ai.scanT <= 0) {
    ai.scanT = 0.2;
    let best = null, bestD = 80;
    for (const f of fighters) {
      if (f === b || !f.alive) continue;
      const d = b.pos.distanceTo(f.pos);
      if (d < bestD && los(b, f)) { bestD = d; best = f; }
    }
    if (best && best !== ai.target) { ai.seeT = 0; const em = diff.err || 1; ai.errX = rand(-0.25, 0.25) * em; ai.errY = rand(-0.12, 0.12) * em; }
    ai.visible = !!best;
    if (best) { ai.target = best; ai.lastSeen = best.pos.clone(); }
    else if (ai.target && !ai.target.alive) ai.target = null;
  }
  const hs = Math.hypot(b.vel.x, b.vel.z);
  if (ai.visible && ai.target && ai.target.alive) {
    const t = ai.target; ai.seeT += dt;
    eyePos(b, _o);
    const aimY = t.pos.y + t.h * (Math.random() < 0.25 * ai.skill ? 0.9 : 0.6);
    _d.set(t.pos.x - _o.x + t.vel.x * 0.08, aimY - _o.y, t.pos.z - _o.z + t.vel.z * 0.08);
    const dist = _d.length();
    const settle = Math.max(0, 1 - ai.seeT * ai.skill * 1.6);
    const yaw = Math.atan2(-_d.x, -_d.z) + ai.errX * settle;
    const pitch = Math.atan2(_d.y, Math.hypot(_d.x, _d.z)) + ai.errY * settle;
    const err = turnTo(b, yaw, pitch, 5 + ai.skill * 6, dt);
    const w = b.w;
    inp.f = dist > w.pref + 4 ? 1 : dist < w.pref - 4 ? -1 : 0;
    ai.strafeT -= dt;
    if (ai.strafeT <= 0) { ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.strafeT = rand(0.4, 1.4); }
    inp.s = ai.strafe;
    if (Math.random() < 0.6 * dt) inp.jump = true;
    if (inp.f > 0 && hs > 6 && Math.random() < 0.8 * dt) inp.slide = true;
    if (b.ws.reloadT > 0 && b.slot === 0 && dist < 14 && b.slots[1].ammo > 0 && Math.random() < 2 * dt) swapTo(b, 1);
    const react = (w.sight === 'scope' ? 0.75 : 0.32) * diff.react / ai.skill;
    if (ai.seeT > react && err < w.tol + dist * 0.0005 && b.ws.ammo > 0) {
      const spread = w.ads + (1 - ai.skill) * 0.05 + (w.sight === 'scope' ? diff.spread * 0.5 : diff.spread);
      tryFire(b, spread);
    }
    if (b.ws.ammo === 0) { if (b.slot === 1) swapTo(b, 0); startReload(b); }
    ai.path = null;
  } else {
    ai.seeT = 0;
    if (b.slot === 1) swapTo(b, 0);
    ai.goalT -= dt;
    if (ai.lastSeen) { ai.goal = ai.lastSeen; ai.lastSeen = null; ai.path = null; ai.goalT = 8; }
    if (!ai.goal || ai.goalT <= 0) pickGoal(b);
    followPath(b, dt);
    if (inp.f && hs > 7 && Math.random() < 0.3 * dt) inp.slide = true;
    if (b.ws.ammo < b.w.mag * 0.5) startReload(b);
  }
  if ((inp.f || inp.s) && hs < 1.5) {
    ai.stuckT += dt;
    if (ai.stuckT > 0.35) inp.jump = true;
    if (ai.stuckT > 1.4) { ai.path = null; ai.stuckT = 0; ai.strafe *= -1; if (Math.random() < 0.5) pickGoal(b); }
  } else ai.stuckT = 0;
}

// ---------------------------------------------------------------- viewmodel
const vm = { rigs: new Map(), kick: 0, swap: 0, flash: 0, ads: 0, bob: 0, swayX: 0, swayY: 0, land: 0, cyl: 0, cylShown: 0 };
const prefs = JSON.parse(localStorage.getItem('ss_prefs') || '{}');
prefs.optics ||= {}; prefs.reticle ||= { shape: 'dot', color: 'Red' };
const savePrefs = () => localStorage.setItem('ss_prefs', JSON.stringify(prefs));
const opticFor = w => { const o = prefs.optics[w.id]; return OPTIC_SLOTS[w.id].includes(o) ? o : OPTIC_SLOTS[w.id][0]; };
const retTex = () => reticleTexture(prefs.reticle.shape, RETICLE_COLORS[prefs.reticle.color]);
const scoped = w => opticFor(w).startsWith('scope');
function rigFor(w) {
  const key = `${w.id}|${opticFor(w)}|${prefs.reticle.shape}|${prefs.reticle.color}`;
  if (!vm.rigs.has(key)) { const r = buildViewmodel(w, undefined, true, opticFor(w), retTex()); r.group.visible = false; vmScene.add(r.group); vm.rigs.set(key, r); }
  return vm.rigs.get(key);
}
let hurtFlash = 0;
// smooth keyframes: keys = [[t, value], ...]
function KF(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) { const [t0, v0] = keys[i - 1]; let k = (t - t0) / (t1 - t0 || 1); k = k * k * (3 - 2 * k); return v0 + (v1 - v0) * k; }
  }
  return keys[keys.length - 1][1];
}
const KF3 = (t, keys) => [0, 1, 2].map(i => KF(t, keys.map(([tt, v]) => [tt, v[i]])));
const RELOAD_STYLE = { breacher: 'shells', bulldog: 'revolver' };
// loose parts thrown out during reloads (mags, casings)
const debris = [];
function throwDebris(obj, vel, spin) { vmScene.add(obj); debris.push({ obj, vel, spin, life: 1.2 }); }
function detach(mesh) {
  const c = mesh.clone(true); mesh.updateWorldMatrix(true, false);
  mesh.matrixWorld.decompose(c.position, c.quaternion, c.scale); return c;
}
const casingGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6), casingMat = new THREE.MeshLambertMaterial({ color: 0xd8a640 });
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.life -= dt; d.vel.y -= 3 * dt;
    d.obj.position.addScaledVector(d.vel, dt); d.obj.rotation.x += d.spin * dt; d.obj.rotation.z += d.spin * 0.6 * dt;
    if (d.life <= 0) { vmScene.remove(d.obj); debris.splice(i, 1); }
  }
}
function updateViewmodel(dt) {
  const p = player, w = p.w, rig = rigFor(w), g = rig.group, ws = p.ws;
  for (const r of vm.rigs.values()) r.group.visible = r === rig && p.alive && !(scoped(w) && vm.ads > 0.85);
  const hs = Math.hypot(p.vel.x, p.vel.z);
  if (p.grounded && hs > 1 && p.slideT <= 0) vm.bob += dt * (5 + hs * 0.55);
  const bobAmt = p.grounded && p.slideT <= 0 ? Math.min(hs / RUN, 1.4) * (1 - vm.ads * 0.9) : 0;
  vm.kick = Math.max(0, vm.kick - dt * 9); vm.swap = Math.max(0, vm.swap - dt * 3.5); vm.land = Math.max(0, vm.land - dt * 4);
  vm.swayX *= Math.pow(0.002, dt); vm.swayY *= Math.pow(0.002, dt);
  const reloading = ws.reloadT > 0, rl = reloading ? 1 - ws.reloadT / w.reload : 0, style = RELOAD_STYLE[w.id] || 'mag';
  // reload pose of the whole gun
  let roll = 0, pitch = 0, dy = 0, dz = 0;
  if (reloading) {
    if (style === 'mag') {
      roll = KF(rl, [[0, 0], [0.1, 0.5], [0.7, 0.5], [0.78, -0.14], [0.9, -0.14], [1, 0]]);
      pitch = KF(rl, [[0, 0], [0.1, -0.22], [0.64, -0.22], [0.67, -0.1], [0.71, -0.22], [0.79, -0.05], [0.83, -0.14], [1, 0]]);
      dy = KF(rl, [[0, 0], [0.1, -0.03], [0.64, -0.03], [0.67, -0.012], [0.71, -0.03], [1, 0]]);
      dz = KF(rl, [[0, 0], [0.79, 0], [0.81, 0.04], [0.87, 0], [1, 0]]);
    } else if (style === 'shells') {
      roll = KF(rl, [[0, 0], [0.08, 0.7], [0.8, 0.7], [0.86, 0], [1, 0]]);
      pitch = KF(rl, [[0, 0], [0.08, 0.12], [0.8, 0.12], [0.86, -0.12], [0.93, 0], [1, 0]]);
      dy = KF(rl, [[0, 0], [0.08, -0.02], [0.8, -0.02], [1, 0]]);
    } else {
      roll = KF(rl, [[0, 0], [0.08, 0.9], [0.84, 0.9], [0.9, -0.15], [1, 0]]);
      pitch = KF(rl, [[0, 0], [0.14, 0], [0.2, 0.8], [0.32, 0.8], [0.4, -0.35], [0.82, -0.35], [0.9, 0.06], [1, 0]]);
      dy = KF(rl, [[0, 0], [0.1, 0.02], [0.4, -0.02], [0.84, -0.02], [1, 0]]);
    }
  }
  const hip = w.id === 'bulldog' ? [0.16, -0.16, -0.36] : [0.17, -0.18, -0.42], aim = [0, -rig.sightY, rig.adsZ];
  const a = vm.ads, breathe = Math.sin(clock.elapsedTime * 1.6) * 0.004 * (1 - a);
  const heavy = w.id === 'longshot' || w.id === 'breacher';
  const kickZ = vm.kick * (heavy ? 0.11 : 0.045), kickR = vm.kick * (w.id === 'bulldog' ? 0.5 : heavy ? 0.22 : 0.07);
  g.position.set(
    hip[0] + (aim[0] - hip[0]) * a + Math.sin(vm.bob) * 0.012 * bobAmt + vm.swayX,
    hip[1] + (aim[1] - hip[1]) * a - Math.abs(Math.cos(vm.bob)) * 0.011 * bobAmt + vm.swayY + breathe + dy - vm.swap * 0.3 - vm.land * 0.04 + (p.slideT > 0 ? -0.02 : 0),
    hip[2] + (aim[2] - hip[2]) * a + kickZ + dz);
  g.rotation.set(kickR + pitch - vm.swap * 0.6, vm.swayX * 2, (p.slideT > 0 ? 0.3 : 0) + roll);

  // support hand + magazine choreography
  const sup = rig.support;
  if (sup) {
    sup.userData.base ||= sup.position.clone();
    let off = [0, 0, 0];
    if (reloading && style === 'mag' && rig.mag) {
      rig.mag.userData.base ||= rig.mag.position.clone();
      const mb = rig.mag.userData.base, sb = sup.userData.base;
      const T = [mb.x - sb.x, mb.y - sb.y - 0.07, mb.z - sb.z + 0.02];
      const add = (v, y) => [v[0], v[1] + y, v[2]];
      off = KF3(rl, [[0, [0, 0, 0]], [0.1, T], [0.16, T], [0.22, add(T, -0.09)], [0.3, [0, -0.5, 0.12]], [0.44, [0, -0.5, 0.12]], [0.56, add(T, -0.1)], [0.64, T], [0.7, T], [0.78, [0.02, 0.06, 0.25]], [0.84, [0.02, 0.06, 0.25]], [0.92, [0, 0, 0]]]);
      const magOff = KF(rl, [[0, 0], [0.16, 0], [0.22, -0.09], [0.24, -0.5], [0.44, -0.5], [0.56, -0.1], [0.64, 0], [1, 0]]);
      rig.mag.position.set(mb.x, mb.y + magOff, mb.z);
      rig.mag.visible = magOff > -0.4;
      if (!ws.dropped && rl > 0.22) { ws.dropped = true; throwDebris(detach(rig.mag), new V3(rand(-0.1, 0.1), -0.4, rand(0, 0.1)), rand(-4, 4)); }
    } else if (reloading && style === 'shells') {
      const port = [0, -0.015, 0.36], down = [0.02, -0.2, 0.3], keys = [[0, [0, 0, 0]], [0.06, down]];
      for (const ts of [0.12, 0.3, 0.48, 0.66]) keys.push([ts - 0.08, down], [ts, port]);
      keys.push([0.74, port], [0.82, [0, 0, 0]]);
      off = KF3(rl, keys);
      if (!rig.shell) { rig.shell = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 8), new THREE.MeshLambertMaterial({ color: 0xc0392b })); rig.shell.rotation.x = Math.PI / 2; rig.shell.position.set(0, 0.04, -0.02); sup.add(rig.shell); }
      rig.shell.visible = off[1] < -0.05 && rl < 0.7;
    } else if (reloading && style === 'revolver') {
      off = KF3(rl, [[0, [0, 0, 0]], [0.4, [0, 0, 0]], [0.46, [0.02, 0.05, -0.04]], [0.56, [0.02, -0.03, 0]], [0.62, [0.02, 0.05, -0.04]], [0.72, [0.02, -0.03, 0]], [0.78, [0.02, 0.05, -0.04]], [0.88, [0, 0, 0]]]);
      if (!ws.dropped && rl > 0.26) {
        ws.dropped = true; rig.cylinder.updateWorldMatrix(true, false);
        const at = new V3().setFromMatrixPosition(rig.cylinder.matrixWorld);
        for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(casingGeo, casingMat); c.position.copy(at); throwDebris(c, new V3(rand(-0.15, 0.15), rand(-0.1, 0.1), rand(-0.05, 0.1)), rand(-12, 12)); }
      }
    }
    sup.position.set(sup.userData.base.x + off[0], sup.userData.base.y + off[1], sup.userData.base.z + off[2]);
    if (!reloading && rig.mag && rig.mag.userData.base) { rig.mag.position.copy(rig.mag.userData.base); rig.mag.visible = true; }
  }
  if (rig.pump) {
    if (rig.pumpBase === undefined) rig.pumpBase = rig.pump.position.z;
    const ph = (p.sinceShot - 0.2) / 0.3, rph = reloading && rl > 0.84 ? (rl - 0.84) / 0.16 : -1;
    const k = ph > 0 && ph < 1 ? Math.sin(ph * Math.PI) : rph > 0 ? Math.sin(rph * Math.PI) : 0;
    rig.pump.position.z = rig.pumpBase + k * 0.1;
  }
  if (rig.bolt) {
    const ph = (p.sinceShot - 0.3) / 0.45, rph = reloading ? (rl < 0.1 ? rl / 0.1 : rl > 0.82 ? 1 - (rl - 0.82) / 0.14 : 1) : 0;
    const k = Math.max(ph > 0 && ph < 1 ? Math.sin(ph * Math.PI) : 0, clamp(rph, 0, 1));
    rig.bolt.rotation.z = k * 1.2; rig.bolt.position.z = 0.05 + Math.max(0, k - 0.5) * 0.12;
  }
  if (rig.cylinder) {
    const target = vm.cyl + (reloading ? KF(rl, [[0, 0], [0.84, 0], [0.88, Math.PI * 4]]) : 0);
    vm.cylShown += (target - vm.cylShown) * Math.min(1, dt * 20);
    rig.cylinder.rotation.z = vm.cylShown;
    rig.cylinder.position.x = reloading ? KF(rl, [[0, 0], [0.1, -0.055], [0.86, -0.055], [0.9, 0], [1, 0]]) : 0;
  }
  updateDebris(dt);
  vm.flash -= dt;
  rig.flash.visible = vm.flash > 0;
  rig.flash.rotation.z = Math.random() * 3; rig.flash.scale.setScalar(rand(0.8, 1.3) * (heavy ? 1.6 : 1));
}
// ---------------------------------------------------------------- input (rebindable)
const ACTIONS = [
  ['forward', 'Move forward'], ['back', 'Move back'], ['left', 'Strafe left'], ['right', 'Strafe right'],
  ['jump', 'Jump (hold to hop)'], ['slide', 'Slide / crouch'], ['fire', 'Fire'], ['aim', 'Aim down sights'],
  ['reload', 'Reload'], ['primary', 'Primary weapon'], ['secondary', 'Sidearm'], ['swap', 'Swap weapon'], ['scoreboard', 'Scoreboard'],
];
const DEFAULT_BINDS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space', ''], slide: ['ShiftLeft', 'KeyC'], fire: ['Mouse0', ''], aim: ['Mouse2', ''],
  reload: ['KeyR', ''], primary: ['Digit1', ''], secondary: ['Digit2', ''], swap: ['KeyQ', ''], scoreboard: ['Tab', ''],
};
const binds = {};
function loadBinds() { for (const [a] of ACTIONS) binds[a] = (prefs.binds?.[a] || DEFAULT_BINDS[a]).slice(0, 2); }
loadBinds();
const keys = new Set(); // every held key code and mouse button ('Mouse0' = left)
let sens = +(prefs.sens || 1), locked = false, fireQueued = 0, rebinding = null;
const touchHeld = new Set(); // actions held through on-screen touch buttons
const held = a => touchHeld.has(a) || binds[a].some(c => c && keys.has(c));
const actionsFor = code => ACTIONS.map(x => x[0]).filter(a => binds[a].includes(code));
function pressAction(a) {
  if (a === 'scoreboard') { if (running) $('scoreboard').hidden = false; return; }
  if (!running || paused || !player) return;
  if (a === 'fire') fireQueued = 0.15;
  if (a === 'reload') startReload(player);
  if (a === 'primary') swapTo(player, 0);
  if (a === 'secondary') swapTo(player, 1);
  if (a === 'swap') swapTo(player, 1 - player.slot);
}
function release(code) {
  keys.delete(code);
  if (binds.scoreboard.includes(code) && !held('scoreboard')) $('scoreboard').hidden = true;
}
addEventListener('keydown', e => {
  if (rebinding) { e.preventDefault(); finishRebind(e.code); return; }
  if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  if (running && (e.code === 'Tab' || e.code === 'Space' || actionsFor(e.code).length)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  actionsFor(e.code).forEach(pressAction);
});
addEventListener('keyup', e => release(e.code));
addEventListener('blur', () => { keys.clear(); $('scoreboard').hidden = true; });
addEventListener('mousedown', e => {
  if (rebinding) { if (e.target.closest('#binds button')) { e.preventDefault(); finishRebind('Mouse' + e.button); } return; }
  if (e.target !== canvas) return;
  if (running && !paused && !locked) lockPointer();
  const code = 'Mouse' + e.button;
  keys.add(code); actionsFor(code).forEach(pressAction);
});
addEventListener('mouseup', e => release('Mouse' + e.button));
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', () => { if (running && !paused && player) swapTo(player, 1 - player.slot); });
addEventListener('mousemove', e => {
  if (!locked || !running || paused || !player?.alive) return;
  const k = 0.0022 * sens * (camera.fov / 80);
  player.yaw -= e.movementX * k; player.pitch = clamp(player.pitch - e.movementY * k, -1.5, 1.5);
  vm.swayX = clamp(vm.swayX - e.movementX * 0.0003, -0.035, 0.035); vm.swayY = clamp(vm.swayY + e.movementY * 0.0003, -0.035, 0.035);
});
function lockPointer() {
  if (touchMode) return; // phones and tablets: on-screen controls instead of a locked mouse
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* not allowed right now */ }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && running && $('over').hidden) pause();
});
function readPlayerInput() {
  const i = player.input;
  if (paused) { i.f = i.s = 0; i.jump = i.slide = false; return; }
  i.f = (held('forward') ? 1 : 0) - (held('back') ? 1 : 0);
  i.s = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  if (stick.id != null && Math.hypot(stick.x, stick.y) > 0.25) { i.f = -stick.y; i.s = stick.x; }
  i.jump = held('jump');
  i.slide = held('slide');
}
// ---------------------------------------------------------------- touch controls (phones and tablets)
// Left half: a floating stick to move. Right half: drag to look. Buttons: fire (drag on it to aim), aim, jump, slide, reload, swap.
const touchMode = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches;
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const lookTouches = new Map(); // pointerId -> last x,y
const STICK_R = 56;
function lookBy(dx, dy) {
  if (!player?.alive || paused) return;
  const k = 0.0052 * sens * (camera.fov / 80);
  player.yaw -= dx * k; player.pitch = clamp(player.pitch - dy * k, -1.5, 1.5);
  vm.swayX = clamp(vm.swayX - dx * 0.0004, -0.035, 0.035); vm.swayY = clamp(vm.swayY + dy * 0.0004, -0.035, 0.035);
}
if (touchMode) {
  document.body.classList.add('touch');
  const layer = $('touch'), pad = $('tpad'), knob = $('tstick');
  const placeStick = () => {
    pad.style.transform = `translate(${stick.ox - STICK_R}px, ${stick.oy - STICK_R}px)`;
    knob.style.transform = `translate(${stick.x * STICK_R}px, ${stick.y * STICK_R}px)`;
  };
  layer.addEventListener('pointerdown', e => {
    if (e.target.closest('.tb')) return;
    e.preventDefault();
    if (e.clientX < innerWidth * 0.42 && stick.id == null) {
      stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
      layer.classList.add('sticking'); placeStick();
    } else lookTouches.set(e.pointerId, [e.clientX, e.clientY]);
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) {
      let dx = (e.clientX - stick.ox) / STICK_R, dy = (e.clientY - stick.oy) / STICK_R;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      stick.x = dx; stick.y = dy; placeStick();
    } else if (lookTouches.has(e.pointerId)) {
      const [lx, ly] = lookTouches.get(e.pointerId);
      lookBy(e.clientX - lx, e.clientY - ly); lookTouches.set(e.pointerId, [e.clientX, e.clientY]);
    }
  });
  const up = e => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; layer.classList.remove('sticking'); }
    lookTouches.delete(e.pointerId);
  };
  layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
  for (const b of layer.querySelectorAll('.tb')) {
    const a = b.dataset.t;
    let last = null;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId); b.classList.add('on'); last = [e.clientX, e.clientY];
      if (a === 'pause') { if (running && !paused) pause(); return; }
      if (a === 'aim') { if (touchHeld.has('aim')) { touchHeld.delete('aim'); b.classList.remove('on'); } else touchHeld.add('aim'); return; } // aim toggles
      touchHeld.add(a); pressAction(a);
    });
    b.addEventListener('pointermove', e => { if (a === 'fire' && last) { lookBy(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; } });
    const rel = () => {
      last = null; if (a === 'aim') return;
      touchHeld.delete(a); b.classList.remove('on');
      if (a === 'scoreboard') $('scoreboard').hidden = true;
    };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
}
function touchReset() { touchHeld.clear(); stick.id = null; stick.x = stick.y = 0; lookTouches.clear(); $('touch').querySelectorAll('.on').forEach(b => b.classList.remove('on')); }
// controls screen
const MOUSE_NAMES = ['Left mouse', 'Middle mouse', 'Right mouse', 'Mouse 4', 'Mouse 5'];
function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Mouse')) return MOUSE_NAMES[+code.slice(5)] || code;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const named = { ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=',
    BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  return named[code] || code;
}
function drawBinds() {
  $('binds').innerHTML = ACTIONS.map(([a, label]) => `<tr><td>${label}</td>${[0, 1].map(s =>
    `<td><button data-a="${a}" data-s="${s}" class="${rebinding && rebinding.a === a && rebinding.s === s ? 'wait' : ''}${binds[a][s] ? '' : ' empty'}">${rebinding && rebinding.a === a && rebinding.s === s ? 'Press a key…' : keyName(binds[a][s])}</button></td>`).join('')}</tr>`).join('');
  $('binds').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    if (rebinding) return;
    rebinding = { a: b.dataset.a, s: +b.dataset.s }; drawBinds();
    $('bindHint').textContent = 'Press a key or mouse button. Esc cancels, Backspace clears.';
  }));
}
function finishRebind(code) {
  const { a, s } = rebinding; rebinding = null;
  $('bindHint').textContent = 'Click a slot to change it.';
  if (code === 'Escape') { drawBinds(); return; }
  if (code === 'Backspace' || code === 'Delete') binds[a][s] = '';
  else {
    for (const [o] of ACTIONS) binds[o] = binds[o].map(c => (c === code ? '' : c)); // one action per key
    binds[a][s] = code;
    const other = actionsFor(code).filter(x => x !== a);
    if (other.length) $('bindHint').textContent = `${keyName(code)} moved from another action.`;
  }
  prefs.binds = binds; savePrefs(); drawBinds(); A.ui();
}

// ---------------------------------------------------------------- HUD
const hud = $('hud');
let bannerT = 0, hitT = 0;
function banner(text, sub) { $('banner').innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`; bannerT = 1.8; }
function hitMarker(kill, head) {
  const h = $('hitmark'); h.className = 'on' + (kill ? ' kill' : head ? ' head' : ''); hitT = 0.14;
  if (head && !kill) A.headCrunch(); else if (!kill) A.hit(false);
}
function dmgNumber(d, head) {
  const el = document.createElement('span');
  el.className = head ? 'crit' : ''; el.textContent = head ? `CRIT ${Math.round(d)}` : Math.round(d);
  el.style.setProperty('--x', `${rand(-30, 30)}px`);
  $('dmgNums').appendChild(el); setTimeout(() => el.remove(), 800);
}
function hurtDir(attacker) {
  const dx = attacker.pos.x - player.pos.x, dz = attacker.pos.z - player.pos.z;
  const ang = Math.atan2(-dx, -dz) - player.yaw;
  const el = $('hurtdir'); el.style.transform = `rotate(${-ang}rad)`; el.style.opacity = 1;
  clearTimeout(hurtDir.t); hurtDir.t = setTimeout(() => { el.style.opacity = 0; }, 700);
}
const hex = c => '#' + c.toString(16).padStart(6, '0');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function killFeed(a, v, head, wname) {
  const d = document.createElement('div');
  if ((a && a.isPlayer) || v.isPlayer) d.className = 'me';
  d.innerHTML = a && a !== v ? `<b style="color:${hex(a.color)}">${esc(a.name)}</b><span class="wpn">${esc(wname || a.w.name)}${head ? ' ✦' : ''}</span><b style="color:${hex(v.color)}">${esc(v.name)}</b>`
    : wname ? `<b>${esc(v.name)}</b><span class="wpn">${esc(wname)}</span>` : `<b>${esc(v.name)}</b>`;
  const feed = $('feed'); feed.prepend(d);
  while (feed.children.length > 5) feed.lastChild.remove();
  setTimeout(() => d.remove(), 5000);
}
function currentSpread(p) {
  const w = p.w, hs = Math.hypot(p.vel.x, p.vel.z);
  return w.hip + (w.ads - w.hip) * vm.ads + Math.min(hs, 16) * 0.0015 * (1 - vm.ads * 0.7) + (p.grounded ? 0 : 0.012) + p.recoil * 0.08;
}
function boardRows(final = false) {
  return [...fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
    .map((f, i) => `<tr class="${f.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${esc(f.name)}${f.isBot ? ' <span class="tagbot">BOT</span>' : ''}</td><td>${esc(f.defs[0].name)}</td><td>${f.kills}</td><td>${f.deaths}</td></tr>`).join('');
}
const BOARD_HEAD = '<tr><th>#</th><th>Player</th><th>Class</th><th>Kills</th><th>Deaths</th></tr>';
let lastSlots = '', sbT = 0;
function updateHud(dt) {
  const p = player;
  $('myKills').textContent = p.kills;
  const top = [...fighters].sort((a, b) => b.kills - a.kills)[0];
  $('leader').textContent = top === p ? 'You lead' : `Leader: ${top.name} ${top.kills}`;
  const humans = fighters.filter(f => !f.isBot).length, nb = fighters.length - humans;
  $('players').textContent = net.online ? `${humans} player${humans === 1 ? '' : 's'}${nb ? ` · ${nb} bots` : ''}${net.isPrivate ? ` · code ${net.room.slice(2)}` : ''}` : 'Offline practice';
  const t = Math.max(0, Math.ceil(matchT));
  $('timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('hpNum').textContent = Math.ceil(p.hp);
  $('hpFill').style.width = `${p.hp}%`;
  $('hpFill').classList.toggle('low', p.hp < 35);
  const ws = p.ws;
  $('ammoNum').textContent = ws.reloadT > 0 ? '—' : ws.ammo;
  $('ammoNum').classList.toggle('low', ws.ammo <= p.w.mag * 0.25);
  $('ammoMax').textContent = p.w.mag;
  $('wname').textContent = ws.reloadT > 0 ? 'Reloading…' : `${p.w.cls} · ${p.w.name}`;
  const slots = p.defs.map((w, i) => `<span class="${i === p.slot ? 'on' : ''}"><kbd>${i + 1}</kbd>${w.name}</span>`).join('');
  if (slots !== lastSlots) { $('slots').innerHTML = slots; lastSlots = slots; }
  const hs = Math.hypot(p.vel.x, p.vel.z);
  $('speed').textContent = hs > 9.5 ? `${hs.toFixed(1)} m/s` : '';
  $('damage').style.boxShadow = `inset 0 0 140px rgba(255,40,80,${(hurtFlash * 0.8).toFixed(2)})`;
  $('crosshair').style.setProperty('--g', `${(currentSpread(p) * 320 + 3).toFixed(1)}px`);
  $('crosshair').style.opacity = vm.ads > 0.5 ? 0 : 1;
  $('scope').classList.toggle('on', scoped(p.w) && vm.ads > 0.85);
  if (!$('scoreboard').hidden && (sbT -= dt) <= 0) { sbT = 0.25; $('sbTable').innerHTML = BOARD_HEAD + boardRows(); }
}

// ---------------------------------------------------------------- menu
let primaryIdx = clamp(+(prefs.primary || 0), 0, WEAPONS.length - 1);
const rpm = w => Math.round(60 / w.rate);
const BLURB = {
  carbine: 'Full-auto rifle. Good at every range.',
  hornet: 'Very fast fire and the quickest feet. Weak past mid range.',
  breacher: 'Pump shotgun. One clean hit up close ends a fight.',
  longshot: 'Bolt-action rifle with a scope. Headshots crit for 209.',
  anvil: 'Light machine gun with a 60-round box. Heavy, slow to reload.',
  ranger: 'Semi-auto marksman rifle. Two headshots or three body shots.',
};
let myName = (localStorage.getItem('ss_name') || '').slice(0, 16) || 'Player' + ((Math.random() * 9000 + 1000) | 0);
function setTab(name) {
  document.querySelectorAll('#tabs button[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + name));
  previewOn = name === 'class';
}
function segment(el, values, cur, onPick, label = v => v) {
  el.innerHTML = values.map(v => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${label(v)}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); onPick(b.dataset.v); A.ui();
  }));
}
function showClass() {
  const w = WEAPONS[primaryIdx];
  $('classPick').innerHTML = $('classPick2').innerHTML = `${w.name}<small>${w.cls} · ${OPTICS[opticFor(w)].name}</small>`;
  document.querySelectorAll('#loadouts li').forEach((li, i) => li.classList.toggle('on', i === primaryIdx));
  const dmg = w.pellets > 1 ? `${w.dmg}×${w.pellets}` : w.dmg;
  $('gunInfo').innerHTML = `<div class="desc">${BLURB[w.id]}</div>` +
    [['Damage', dmg], ['Headshot crit', `×${w.head}`], ['Fire rate', `${rpm(w)} rpm`], ['Magazine', w.mag], ['Reload', `${w.reload}s`], ['Move speed', `${Math.round(w.move * 100)}%`]]
      .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  segment($('opticSeg'), OPTIC_SLOTS[w.id], opticFor(w), v => { prefs.optics[w.id] = v; savePrefs(); showClass(); }, v => OPTICS[v].name);
  setPreview(w);
}
function showReticle() {
  segment($('retShape'), RETICLE_SHAPES, prefs.reticle.shape, v => { prefs.reticle.shape = v; savePrefs(); showReticle(); showClass(); },
    v => `<img src="${reticleDataURL(v, RETICLE_COLORS[prefs.reticle.color])}" alt="${v}">`);
  segment($('retColor'), Object.keys(RETICLE_COLORS), prefs.reticle.color, v => { prefs.reticle.color = v; savePrefs(); showReticle(); showClass(); },
    v => `<i style="background:${RETICLE_COLORS[v]}" title="${v}"></i>`);
  document.documentElement.style.setProperty('--ret', RETICLE_COLORS[prefs.reticle.color]);
}
// rotating gun preview
const pv = (() => {
  const r = new THREE.WebGLRenderer({ canvas: $('gunPreview'), antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xfff0e0, 0x4a3a6a, 2.2));
  const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(2, 3, 2); sc.add(d);
  const cam = new THREE.PerspectiveCamera(30, 2, 0.05, 20); cam.position.set(2.1, 0.45, 0); cam.lookAt(0, 0, 0);
  const holder = new THREE.Group(); sc.add(holder);
  return { r, sc, cam, holder, rigs: new Map() };
})();
let previewOn = false;
function setPreview(w) {
  const key = `${w.id}|${opticFor(w)}|${prefs.reticle.shape}|${prefs.reticle.color}`;
  if (!pv.rigs.has(key)) {
    const rig = buildViewmodel(w, undefined, false, opticFor(w), retTex()); rig.flash.visible = false;
    rig.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.group), size = box.getSize(new V3()), c = box.getCenter(new V3());
    const k = 1.15 / Math.max(size.z, 0.6);
    rig.group.scale.setScalar(k); rig.group.position.set(-c.x * k, -c.y * k, -c.z * k);
    const wrap = new THREE.Group(); wrap.add(rig.group); pv.rigs.set(key, wrap);
  }
  pv.holder.clear(); pv.holder.add(pv.rigs.get(key));
}
function renderPreview(t) {
  if (!previewOn || $('menu').hidden) return;
  pv.holder.rotation.y = Math.PI / 2 + Math.sin(t * 0.6) * 0.55;
  pv.holder.rotation.x = Math.sin(t * 0.4) * 0.08;
  pv.r.render(pv.sc, pv.cam);
}
function status(msg, err) { for (const id of ['netStatus', 'customStatus']) { $(id).textContent = msg; $(id).classList.toggle('err', !!err); } }
const inviteCode = (new URLSearchParams(location.search).get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
function buildCustom() {
  const save = () => { prefs.custom = custom; savePrefs(); };
  $('cBots').value = custom.bots; $('cBotsOut').textContent = custom.bots;
  $('cBots').addEventListener('input', e => { custom.bots = +e.target.value; $('cBotsOut').textContent = custom.bots; save(); });
  segment($('cDiff'), Object.keys(DIFF_LABEL), custom.diff, v => { custom.diff = v; save(); }, v => DIFF_LABEL[v]);
  segment($('cMap'), ['random', ...MAPS.map(m => m.id)], custom.map, v => { custom.map = v; save(); }, v => (v === 'random' ? 'Random' : MAPS.find(m => m.id === v).name));
  segment($('cGoal'), [10, 20, 30, 50], custom.goal, v => { custom.goal = +v; save(); });
  segment($('cTime'), [180, 300, 600, 900], custom.time, v => { custom.time = +v; save(); }, v => `${v / 60} min`);
}
function buildMenu() {
  $('nameIn').value = myName;
  $('nameIn').addEventListener('input', e => { myName = e.target.value.replace(/[^\w .-]/g, '').slice(0, 16); localStorage.setItem('ss_name', myName); });
  $('loadouts').innerHTML = WEAPONS.map((w, i) => `<li data-w="${i}"><small>${w.cls}</small><b>${w.name}</b></li>`).join('');
  $('loadouts').querySelectorAll('li').forEach(li => li.addEventListener('click', () => { primaryIdx = +li.dataset.w; prefs.primary = primaryIdx; savePrefs(); showClass(); A.ui(); }));
  document.querySelectorAll('#tabs button[data-tab]').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.tab); A.ui(); }));
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.goto)));
  $('quickBtn').addEventListener('click', quickPlay);
  $('createBtn').addEventListener('click', createPrivate);
  $('joinBtn').addEventListener('click', () => joinCode($('codeIn').value));
  $('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') joinCode($('codeIn').value); });
  $('practiceBtn').addEventListener('click', practice);
  $('offlineBtn').addEventListener('click', playOffline);
  $('resetBinds').addEventListener('click', () => { delete prefs.binds; savePrefs(); loadBinds(); drawBinds(); A.ui(); });
  drawBinds(); buildCustom();
  // the old owner unlock is gone: forget any stored unlock and strip a leftover ?owner= link
  localStorage.removeItem('ss_owner');
  if (new URLSearchParams(location.search).has('owner')) history.replaceState(null, '', location.pathname);
  $('resumeBtn').addEventListener('click', resume);
  $('leaveBtn').addEventListener('click', () => leaveMatch());
  $('copyLink').addEventListener('click', copyInvite);
  $('overLeave').addEventListener('click', () => leaveMatch());
  if (inviteCode.length === 5) {
    $('inviteBox').hidden = false; $('inviteCode').textContent = inviteCode; $('codeIn').value = inviteCode;
    $('inviteJoin').addEventListener('click', () => joinCode(inviteCode));
  }
  if (!netAvailable()) status('Online play could not load. You can still practice offline.', true);
  showClass(); showReticle();
  loadMap(MAPS[(Math.random() * MAPS.length) | 0]);
}

// ---------------------------------------------------------------- sessions (offline / host / client)
const net = new Net();
let running = false, paused = false, matchT = MATCH_TIME, interT = 0, busy = false;
const HUMAN_COLORS = [0xffd23f, 0x4dd6ff, 0x9bff6a, 0xff5d8f, 0xffa94d, 0xc77dff, 0x4dffc3, 0xff4d4d, 0x7d8cff, 0xffffff];
const MAX_PLAYERS = 10;
const hello = () => ({ t: 'hello', name: myName || 'Player', wi: primaryIdx, v: 2 });
const randomMap = () => MAPS[(Math.random() * MAPS.length) | 0];
// match rules: public / quick practice use PUBLIC_CFG; custom games use the Custom tab
const PUBLIC_CFG = { bots: 9, diff: 'casual', map: 'random', goal: 20, time: 300 };
const custom = Object.assign({ ...PUBLIC_CFG, bots: 5 }, prefs.custom || {});
let cfg = { ...PUBLIC_CFG };
function useCfg(c) {
  cfg = { ...c }; diff = DIFF[cfg.diff] || DIFF.normal; GOAL = cfg.goal; MATCH_TIME = cfg.time;
}
const nextMap = () => (cfg.map === 'random' ? randomMap() : MAPS.find(m => m.id === cfg.map) || randomMap());
const DIFF_LABEL = { casual: 'Casual', easy: 'Easy', normal: 'Normal', hard: 'Hard', insane: 'Insane' };
function cfgText() { return `${cfg.bots ? `${cfg.bots} ${DIFF_LABEL[cfg.diff]} bot${cfg.bots === 1 ? '' : 's'}` : 'No bots'} · first to ${cfg.goal} · ${cfg.time / 60} min`; }
function clearFighters() { for (const f of fighters) if (f.avatar) scene.remove(f.avatar); fighters = []; }
function enterGame() {
  A.initAudio(); A.warmGunshots([...WEAPONS, SECONDARY].map(w => w.snd));
  $('menu').hidden = true; $('over').hidden = true; hud.hidden = false; $('feed').innerHTML = '';
  $('lobbyBox').hidden = true; $('pauseBox').hidden = false;
  running = true; paused = false; lockPointer();
}
async function guarded(label, fn) {
  if (busy) return; busy = true; A.initAudio(); status(label);
  try { await fn(); status(''); } catch (e) {
    console.warn(e); net.leave();
    const m = e && e.message && !/^(timeout|no-room)$/.test(e.message) && !e.type ? e.message : '';
    status(m || 'Could not connect. Check your internet, or practice offline.', true);
  }
  busy = false;
}
const quickPlay = () => guarded('Finding a match…', async () => {
  if (!netAvailable()) throw new Error('Online play is unavailable right now.');
  const r = await net.quickPlay(hello());
  if (r.joined) startClient(r.joined);
  else { useCfg({ ...PUBLIC_CFG, bots: 0 }); startHost(); queueT = QUEUE_TIME; showQueue(); }
});
// Quick Match queue: the host roams the map for up to QUEUE_TIME seconds while real
// players can join; then bots fill the empty slots and the match starts fresh.
const QUEUE_TIME = 10;
let queueT = 0;
function showQueue() {
  let el = $('queue');
  if (!el) { el = document.createElement('div'); el.id = 'queue'; $('hud').appendChild(el); }
  const humans = fighters.filter(f => !f.isBot).length;
  el.hidden = queueT <= 0;
  el.innerHTML = `Finding players… <b>${Math.ceil(queueT)}</b><small>${humans} of ${MAX_PLAYERS} joined · bots fill the rest</small>`;
}
function queueTick(dt) {
  if (queueT <= 0) return;
  queueT -= dt;
  const humans = fighters.filter(f => !f.isBot).length;
  if (queueT <= 0 || humans >= MAX_PLAYERS) { queueT = 0; showQueue(); useCfg(PUBLIC_CFG); startHostMatch(map); updateRoomInfo(); }
  else showQueue();
}
const createPrivate = () => guarded('Creating your game…', async () => {
  if (!netAvailable()) throw new Error('Online play is unavailable right now.');
  useCfg(custom);
  await net.createPrivate(); startHost();
  copyInvite();
});
const joinCode = code => guarded('Joining…', async () => {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 5) throw new Error('Codes are 5 characters, like K7QXM.');
  if (!netAvailable()) throw new Error('Online play is unavailable right now.');
  let w;
  try { w = await net.joinCode(code, hello()); } catch { throw new Error(`No open game with code ${code}. It may have ended or be full.`); }
  startClient(w);
});
function practice() { net.leave(); useCfg(PUBLIC_CFG); A.initAudio(); status(''); startHost(); }
function playOffline() { net.leave(); useCfg(custom); A.initAudio(); status(''); startHost(); }
function inviteLink() { return `${location.origin}${location.pathname}?join=${net.room.slice(2)}`; }
function copyInvite() {
  if (!net.isPrivate) return;
  const link = inviteLink();
  navigator.clipboard?.writeText(link).then(() => banner('Invite link copied', `Code ${net.room.slice(2)}`), () => banner(`Code ${net.room.slice(2)}`, 'Share it with friends'));
  updateRoomInfo();
}
function updateRoomInfo() {
  const rules = net.mode === 'client' ? clientRules : cfgText();
  $('roomInfo').innerHTML = (!net.online ? 'Offline match'
    : net.isPrivate ? `Private game · code <b>${net.room.slice(2)}</b><br><span class="link-text">${esc(inviteLink())}</span>`
      : `Public match · ${fighters.filter(f => !f.isBot).length} of ${MAX_PLAYERS} players`) + (rules ? `<br><span class="rules">${esc(rules)}</span>` : '');
  $('copyLink').hidden = !net.isPrivate;
}

// ---------------- host (also used for offline practice)
let botSeq = 0;
function startHost() {
  clearFighters(); botSeq = 0; queueT = 0; if ($('queue')) $('queue').hidden = true;
  player = new Fighter('H', myName || 'You', HUMAN_COLORS[0], 'local', WEAPONS[primaryIdx]);
  fighters = [player];
  if (net.mode === 'host') {
    net.on('hostData', onHostData);
    net.on('leave', id => {
      const f = byId(id); if (!f) return;
      if (f.avatar) scene.remove(f.avatar);
      fighters = fighters.filter(x => x !== f);
      killFeed(null, { name: `${f.name} left` }, false, '');
      rebalance(); sendRoster(); updateRoomInfo();
    });
  }
  enterGame();
  startHostMatch(nextMap());
  updateRoomInfo();
}
function addBot() {
  const used = new Set(fighters.map(f => f.name));
  const i = BOT_NAMES.findIndex(n => !used.has(n));
  const name = i < 0 ? `Bot ${botSeq}` : BOT_NAMES[i];
  const b = new Fighter('b' + botSeq++, name, BOT_COLORS[(i < 0 ? botSeq : i) % BOT_COLORS.length], 'bot', WEAPONS[(Math.random() * WEAPONS.length) | 0], true);
  fighters.push(b); return b;
}
function rebalance() {
  const humans = fighters.filter(f => !f.isBot).length;
  const want = Math.max(0, Math.min(cfg.bots, MAX_PLAYERS - humans));
  const bots = fighters.filter(f => f.isBot);
  while (bots.length < want) { const b = addBot(); if (running) spawn(b); bots.push(b); }
  while (bots.length > want) { const b = bots.pop(); scene.remove(b.avatar); fighters = fighters.filter(x => x !== b); }
}
function startHostMatch(m) {
  loadMap(m);
  okNodes = nav.nodes.filter(n => n.ok);
  rebalance();
  for (const f of fighters) { f.kills = f.deaths = 0; f.alive = false; f.streak = 0; }
  matchT = MATCH_TIME; interT = 0;
  $('over').hidden = true;
  for (const f of fighters) spawn(f);
  pendingFoley.length = 0;
  $('mapName').textContent = map.name;
  $('goal').textContent = GOAL;
  banner(map.name, `First to ${GOAL} · Go!`); A.ui('start');
  if (net.mode === 'host') net.broadcast({ t: 'match', map: map.id, mt: matchT, g: GOAL, r: roster() });
  if (running && !locked && !paused) lockPointer();
}
function roster() { return fighters.map(f => ({ id: f.id, n: f.name, c: f.color, b: f.isBot ? 1 : 0, wi: WEAPONS.indexOf(f.defs[0]), k: f.kills, d: f.deaths })); }
function sendRoster() { if (net.mode === 'host') net.broadcast({ t: 'roster', r: roster() }); }
function onHostData(conn, m) {
  if (!m || typeof m !== 'object') return;
  const f = byId(conn.peer);
  switch (m.t) {
    case 'hello': {
      if (f) return;
      const humans = fighters.filter(x => !x.isBot).length;
      if (humans >= MAX_PLAYERS) { net.send(conn, { t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      const usedC = new Set(fighters.filter(x => !x.isBot).map(x => x.color));
      const color = HUMAN_COLORS.find(c => !usedC.has(c)) ?? 0xffffff;
      const nf = new Fighter(conn.peer, String(m.name || 'Player').replace(/[^\w .-]/g, '').slice(0, 16) || 'Player', color, 'remote', WEAPONS[m.wi] || WEAPONS[0], false);
      net.accept(conn);
      fighters.push(nf);
      rebalance();
      net.send(conn, { t: 'welcome', you: conn.peer, map: map.id, mt: matchT, g: GOAL, rules: cfgText(), private: net.isPrivate, r: roster() });
      if (running && interT <= 0) spawn(nf);
      sendRoster(); updateRoomInfo();
      killFeed(null, { name: `${nf.name} joined` }, false, '');
      break;
    }
    case 'st': if (f && Array.isArray(m.s)) pushState(f, m.s); break;
    case 'shot': if (f) { m.id = f.id; remoteShot(m); net.broadcast(m, conn); } break;
    case 'hit': { const v = byId(m.v); if (f && v && f.alive && v !== f) damage(v, f, clamp(+m.d || 0, 0, 260), !!m.h); break; }
    case 'fell': if (f && f.alive) damage(f, null, 999, false); break;
    case 'lo': if (f && WEAPONS[m.wi]) { f.defs[0] = WEAPONS[m.wi]; f.slots[0] = { ammo: WEAPONS[m.wi].mag, reloadT: 0, seq: 0 }; sendRoster(); } break;
  }
}
function snapshot() {
  return fighters.map(f => [f.id, r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.vel.x), r2(f.vel.z), r2(f.yaw), r2(f.pitch), r2(f.h), f.slot, f.alive ? 1 : 0, Math.round(f.hp), f.grounded ? 1 : 0]);
}

// ---------------- client
let myId = null;
let clientRules = '';
function startClient(w) {
  clearFighters();
  myId = w.you;
  player = new Fighter(myId, myName || 'You', 0xffd23f, 'local', WEAPONS[primaryIdx]);
  player.alive = false; player.respawnT = 0;
  fighters = [player];
  loadMap(MAPS.find(m => m.id === w.map) || MAPS[0]);
  syncRoster(w.r);
  matchT = w.mt; interT = 0; GOAL = +w.g || 20; $('goal').textContent = GOAL; clientRules = w.rules || '';
  net.on('clientData', onClientData);
  net.on('hostLost', () => { leaveMatch('The host left, so the match ended.'); });
  enterGame();
  $('mapName').textContent = map.name;
  banner(map.name, 'Joined · spawning…');
  updateRoomInfo();
}
function syncRoster(r) {
  const seen = new Set();
  for (const e of r) {
    seen.add(e.id);
    if (e.id === myId) { player.kills = e.k; player.deaths = e.d; player.color = e.c; continue; }
    let f = byId(e.id);
    if (!f) { f = new Fighter(e.id, e.n, e.c, 'remote', WEAPONS[e.wi] || WEAPONS[0], !!e.b); f.alive = false; f.avatar.visible = false; fighters.push(f); }
    f.kills = e.k; f.deaths = e.d;
    if (WEAPONS[e.wi] && f.defs[0] !== WEAPONS[e.wi]) f.defs[0] = WEAPONS[e.wi];
  }
  for (const f of [...fighters]) if (!f.isPlayer && !seen.has(f.id)) { scene.remove(f.avatar); fighters = fighters.filter(x => x !== f); }
}
function onClientData(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'snap': {
      matchT = m.mt;
      const now = performance.now();
      for (const s of m.f) {
        if (s[0] === myId) { if (player.alive && s[11] > player.hp) player.hp = s[11]; continue; }
        const f = byId(s[0]); if (!f) continue;
        const alive = !!s[10];
        if (alive && !f.alive) f.netBuf = [];
        f.alive = alive; f.hp = s[11];
        if (f.avatar) f.avatar.visible = alive;
        f.slot = s[9] === 1 ? 1 : 0;
        f.netBuf.push({ t: now, x: s[1], y: s[2], z: s[3], vx: s[4], vz: s[5], yaw: s[6], pitch: s[7], h: s[8], g: s[12] });
        if (f.netBuf.length > 30) f.netBuf.shift();
      }
      break;
    }
    case 'roster': syncRoster(m.r); updateRoomInfo(); break;
    case 'shot': remoteShot(m); break;
    case 'kill': onKill(m); break;
    case 'hurt': { const a = m.a ? byId(m.a) : null; localHurt(a, m.h, m.hp); break; }
    case 'heal': player.hp = 100; break;
    case 'spawn': {
      player.pos.set(...m.p); player.vel.set(0, 0, 0); player.yaw = m.yaw; player.pitch = 0; player.h = STAND_H; player.recoil = 0;
      player.hp = 100; player.alive = true; player.killer = null;
      player.slots.forEach((ws, i) => { ws.ammo = player.defs[i].mag; ws.reloadT = 0; }); player.slot = 0;
      localSpawned(); break;
    }
    case 'match': {
      loadMap(MAPS.find(x => x.id === m.map) || MAPS[0]); matchT = m.mt; interT = 0;
      syncRoster(m.r); $('over').hidden = true; player.alive = false; player.killer = null;
      for (const f of fighters) if (f.avatar) f.avatar.visible = false;
      GOAL = +m.g || GOAL; $('goal').textContent = GOAL;
      $('mapName').textContent = map.name; banner(map.name, `First to ${GOAL} · Go!`); A.ui('start');
      if (!paused) lockPointer();
      break;
    }
    case 'end': interT = m.next || 8; showBoard(m.rows, m.next); break;
  }
}
function pushState(f, s) {
  f.netBuf.push({ t: performance.now(), x: +s[0], y: +s[1], z: +s[2], vx: +s[3], vz: +s[5], yaw: +s[6], pitch: +s[7], h: +s[8], g: s[11] });
  if (f.netBuf.length > 30) f.netBuf.shift();
  f.slot = s[9] === 1 ? 1 : 0;
  if (WEAPONS[s[10]] && f.defs[0] !== WEAPONS[s[10]]) { f.defs[0] = WEAPONS[s[10]]; sendRoster(); }
}
// draw remote fighters ~100 ms in the past, between two received states
function puppetTick(f, now) {
  const buf = f.netBuf; if (!buf.length) return;
  const rt = now - 100;
  while (buf.length >= 2 && buf[1].t <= rt) buf.shift();
  const a = buf[0], b = buf[1] || a, k = b === a ? 0 : clamp((rt - a.t) / (b.t - a.t), 0, 1);
  const ox = f.pos.x, oz = f.pos.z;
  f.pos.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  f.yaw = a.yaw + angDiff(b.yaw, a.yaw) * k; f.pitch = a.pitch + (b.pitch - a.pitch) * k; f.h = b.h;
  f.vel.set(b.vx, 0, b.vz); f.grounded = !!b.g;
  if (f.alive && f.grounded) {
    const d = Math.hypot(f.pos.x - ox, f.pos.z - oz); f.walkT += d; f.stepDist += d;
    if (f.stepDist > 2.4) { f.stepDist = 0; const dist = f.pos.distanceTo(player.pos); if (dist < 30) A.footstep(surfaceAt(f), f.pos, dist, 0.9); }
  }
}
function leaveMatch(msg) {
  net.leave(); running = false; paused = false; interT = 0; A.slide(false);
  if (document.pointerLockElement) document.exitPointerLock();
  clearFighters(); player = null;
  hud.hidden = true; $('over').hidden = true; $('scoreboard').hidden = true;
  $('menu').hidden = false; $('lobbyBox').hidden = false; $('pauseBox').hidden = true; setTab('play');
  status(msg || '', !!msg);
}
function pause() {
  paused = true; keys.clear(); touchReset(); $('scoreboard').hidden = true; A.slide(false);
  $('menu').hidden = false; $('lobbyBox').hidden = true; $('pauseBox').hidden = false; setTab('play');
  updateRoomInfo();
  $('pauseNote').textContent = net.online ? 'The match keeps going while this menu is open.' : '';
}
function resume() {
  A.initAudio();
  paused = false; $('menu').hidden = true;
  if (player.defs[0] !== WEAPONS[primaryIdx]) {
    player.defs[0] = WEAPONS[primaryIdx]; player.slots[0] = { ammo: WEAPONS[primaryIdx].mag, reloadT: 0, seq: 0 }; player.slot = 0; vm.swap = 1;
    if (net.mode === 'client') net.sendHost({ t: 'lo', wi: primaryIdx }); else sendRoster();
  }
  lockPointer();
}
// match end: show scores; the host starts the next match on a random map
let overNextT = 0;
function endMatch() {
  if (!authority() || interT > 0) return;
  interT = 8; A.slide(false);
  const rows = boardRows(true);
  showBoard(rows, 8);
  if (net.mode === 'host') net.broadcast({ t: 'end', rows, next: 8 });
}
function showBoard(rows, next) {
  if (typeof rows !== 'string') rows = boardRows();
  const sorted = [...fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const place = sorted.indexOf(player) + 1;
  $('overTitle').textContent = place === 1 ? 'Victory!' : `You placed #${place}`;
  $('board').innerHTML = BOARD_HEAD + rows;
  $('over').hidden = false; overNextT = next || 8;
  if (document.pointerLockElement) document.exitPointerLock();
  A.ui(place === 1 ? 'win' : 'lose');
}
$('sens').value = sens; $('sensOut').textContent = sens.toFixed(1);
$('sens').addEventListener('input', e => { sens = +e.target.value; $('sensOut').textContent = sens.toFixed(1); prefs.sens = sens; savePrefs(); });
$('vol').addEventListener('input', e => { A.setVolume(+e.target.value); $('volOut').textContent = Math.round(e.target.value * 100) + '%'; });
buildMenu();

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
let camEyeY = 0, idleT = 0, camRoll = 0, sendT = 0, lastFrame = performance.now();
const _cam = new V3(), _fwd = new V3();

function netTick(dt) {
  if (!net.online || !player) return;
  sendT -= dt; if (sendT > 0) return; sendT = 0.05;
  if (net.mode === 'host' && net.conns.size) net.broadcast({ t: 'snap', mt: Math.round(matchT * 10) / 10, f: snapshot() });
  if (net.mode === 'client' && player.alive) {
    const p = player;
    net.sendHost({ t: 'st', s: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z), r2(p.yaw), r2(p.pitch + p.recoil), r2(p.h), p.slot, primaryIdx, p.grounded ? 1 : 0] });
  }
}
function regen(f, dt) { f.hurtT += dt; if (f.hurtT > 4 && f.hp < 100) f.hp = Math.min(100, f.hp + 25 * dt); }
function step(dt) {
  const auth = authority(), now = performance.now();
  if (auth && interT <= 0 && queueT <= 0) matchT -= dt;
  if (auth) queueTick(dt);
  if (!auth && interT > 0) interT -= dt;
  fireQueued -= dt;
  if (player.alive) {
    readPlayerInput();
    const want = !paused && $('over').hidden && (player.w.auto ? held('fire') : fireQueued > 0);
    if (want && tryFire(player, currentSpread(player))) fireQueued = 0;
  }
  for (const f of fighters) {
    if (f.isPlayer) {
      if (f.alive) { physics(f, dt); weaponTick(f, dt); if (auth) regen(f, dt); }
      else { f.respawnT -= dt; if (auth && f.respawnT <= 0 && interT <= 0) spawn(f); }
    } else if (f.kind === 'bot') {
      if (f.alive) { botThink(f, dt); physics(f, dt); weaponTick(f, dt); regen(f, dt); }
      else { f.respawnT -= dt; if (f.respawnT <= 0 && interT <= 0) spawn(f); }
    } else {
      puppetTick(f, now);
      if (auth) {
        if (f.alive) regen(f, dt);
        else { f.respawnT -= dt; if (f.respawnT <= 0 && interT <= 0) spawn(f); }
      }
    }
  }
  for (let i = pendingFoley.length - 1; i >= 0; i--) {
    const pf = pendingFoley[i]; pf.t -= dt;
    if (pf.t > 0) continue;
    pendingFoley.splice(i, 1);
    if (!pf.e.alive) continue;
    if (pf.e.isPlayer) A.foley(pf.name);
    else { const d = pf.e.pos.distanceTo(player.pos); if (d < 25) A.foley(pf.name, pf.e.pos, d, 0.7); }
  }
  netTick(dt);
  if (auth && matchT <= 0) endMatch();
  if (interT > 0 && auth) { interT -= dt; if (interT <= 0) startHostMatch(nextMap()); }
}

function render(dt) {
  const t = clock.elapsedTime;
  for (const b of fighters) {
    if (b.isPlayer || !b.alive || !b.avatar) continue;
    const a = b.avatar, u = a.userData;
    setAvatarGun(a, b.w);
    a.position.copy(b.pos); a.rotation.y = b.yaw;
    a.scale.y = b.h / STAND_H;
    u.upper.rotation.x = b.pitch;
    const hs = Math.hypot(b.vel.x, b.vel.z), sw = b.grounded ? Math.sin(b.walkT * 2.6) * Math.min(hs / RUN, 1) * 0.7 : 0.4;
    u.legL.rotation.x = sw; u.legR.rotation.x = -sw;
    b.flash = Math.max(0, b.flash - dt * 6);
    u.mat.emissive.setScalar(b.flash * 0.6);
    u.tag.visible = !!player && b.pos.distanceTo(player.pos) < 45;
  }
  if (player && running) {
    const p = player;
    const targetEye = p.pos.y + p.h - 0.2;
    camEyeY += (targetEye - camEyeY) * Math.min(1, dt * (Math.abs(targetEye - camEyeY) > 1.5 ? 60 : 18));
    if (p.alive) {
      camera.position.set(p.pos.x, camEyeY, p.pos.z);
      let roll = p.slideT > 0 ? 0.04 : 0;
      if (p.wallN) roll = Math.sign(-p.wallN[0] * Math.cos(p.yaw) + p.wallN[1] * Math.sin(p.yaw)) * 0.13;
      camRoll += (roll - camRoll) * Math.min(1, dt * 10);
      camera.rotation.set(p.pitch + p.recoil, p.yaw, camRoll);
    } else if (p.killer && p.killer.alive) {
      eyePos(p.killer, _cam);
      camera.position.set(p.pos.x, p.pos.y + 3, p.pos.z);
      camera.lookAt(_cam);
    }
    const ads = !paused && held('aim') && p.alive && p.ws.reloadT <= 0 && vm.swap < 0.3;
    vm.ads += ((ads ? 1 : 0) - vm.ads) * Math.min(1, dt * (scoped(p.w) ? 10 : 14));
    const hs = Math.hypot(p.vel.x, p.vel.z);
    const baseFov = 80 + clamp((hs - RUN) * 0.8, 0, 10);
    const fov = baseFov + (opticFov(p.w, opticFor(p.w)) - baseFov) * vm.ads;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    updateViewmodel(dt);
    camera.getWorldDirection(_fwd);
    A.setListener(camera.position, _fwd);
  } else {
    idleT += dt;
    const r = 0.9 * Math.max(map.bounds[1], map.bounds[3]) + 8;
    camera.position.set(Math.sin(idleT * 0.08) * r, 16, Math.cos(idleT * 0.08) * r);
    camera.rotation.set(0, 0, 0); camera.lookAt(0, 2, 0);
    if (camera.fov !== 80) { camera.fov = 80; camera.updateProjectionMatrix(); }
  }
  muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 600);
  vmMuzzle.intensity = Math.max(0, vmMuzzle.intensity - dt * 60);
  if (snow.visible) {
    const pa = snow.geometry.attributes.position, arr = pa.array, cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * 1.6; arr[i] += Math.sin(t + i) * dt * 0.3;
      if (arr[i + 1] < 0) { arr[i + 1] = 30; arr[i] = cx + rand(-40, 40); arr[i + 2] = cz + rand(-40, 40); }
    }
    pa.needsUpdate = true;
  }
  updateFx(dt);
  hurtFlash = Math.max(0, hurtFlash - dt * 1.2);
  if (bannerT > 0) { bannerT -= dt; $('banner').style.opacity = clamp(bannerT * 2, 0, 1); }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitmark').className = ''; }
  if (player && running && !hud.hidden) updateHud(dt);
  if (player && running && !player.alive && $('over').hidden) {
    $('banner').style.opacity = 1;
    $('banner').innerHTML = player.killer ? `You were eliminated<small>by ${esc(player.killer.name)} · respawning in ${Math.max(0, player.respawnT).toFixed(1)}</small>`
      : player.deaths ? `You were eliminated<small>respawning…</small>` : `${esc(map.name)}<small>Spawning…</small>`;
  }
  if (!$('over').hidden && overNextT > 0) { overNextT -= dt; $('overNext').textContent = `Next match in ${Math.max(0, Math.ceil(overNextT))}…`; }
  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  if (player && running) renderer.render(vmScene, vmCam);
}

function frame() {
  document.body.classList.toggle('playing', running && !paused && $('over').hidden);
  const dt = Math.min(clock.getDelta(), 0.05);
  lastFrame = performance.now();
  if (running && player && (!paused || net.online)) step(dt);
  render(dt);
  renderPreview(clock.elapsedTime);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// keep hosting when the tab is in the background (requestAnimationFrame stops there)
setInterval(() => { if (running && player && net.mode === 'host' && performance.now() - lastFrame > 250) step(0.05); }, 50);
addEventListener('beforeunload', () => net.leave());

// debug handle for automated testing
window.__ss = {
  get solids() { return solids; }, nav, MAPS, loadMap, get player() { return player; }, get fighters() { return fighters; }, step, practice, keys, net,
  setMouse: v => { if (v) { keys.add('Mouse0'); fireQueued = 0.15; } else keys.delete('Mouse0'); }, setADS: v => { if (v) keys.add('Mouse2'); else keys.delete('Mouse2'); }, vm, findPath, nearestNode, setPrimary: i => { primaryIdx = i; },
  get paused() { return paused; }, quickPlay, joinCode, createPrivate,
};
