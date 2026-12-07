// World: geometry helpers, collision, procedural textures and the bot nav graph.
import * as THREE from 'three';

const V3 = THREE.Vector3;
export const R = 0.35, STEP = 0.62, STAND_H = 1.8, CROUCH_H = 1.15;
export const mapGroup = new THREE.Group();
export let solids = [];

// ---------------------------------------------------------------- spatial hash
const CELL = 4;
let buckets = new Map();
const key = (i, j) => i * 73856093 ^ j * 19349663;
function addSolid(s) {
  solids.push(s);
  for (let i = Math.floor(s.min.x / CELL); i <= Math.floor(s.max.x / CELL); i++)
    for (let j = Math.floor(s.min.z / CELL); j <= Math.floor(s.max.z / CELL); j++) {
      const k = key(i, j); let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(s);
    }
}
export function overlapsAny(px, py, pz, h, r = R) {
  const i0 = Math.floor((px - r) / CELL), i1 = Math.floor((px + r) / CELL), j0 = Math.floor((pz - r) / CELL), j1 = Math.floor((pz + r) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const b = buckets.get(key(i, j)); if (!b) continue;
    for (const s of b)
      if (px + r > s.min.x && px - r < s.max.x && py + h > s.min.y && py < s.max.y && pz + r > s.min.z && pz - r < s.max.z) return s;
  }
  return null;
}
// highest walkable top at (x,z) that is <= maxY
export function floorBelow(x, z, maxY) {
  const b = buckets.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  let best = -Infinity;
  if (b) for (const s of b)
    if (x >= s.min.x && x <= s.max.x && z >= s.min.z && z <= s.max.z && s.max.y <= maxY + 1e-3 && s.max.y > best) best = s.max.y;
  return best;
}

// ---------------------------------------------------------------- rays
const AX = ['x', 'y', 'z'];
export function rayAABB(o, d, mn, mx, maxT) {
  let t0 = 0, t1 = maxT;
  for (const a of AX) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < mn[a] || o[a] > mx[a]) return Infinity; continue; }
    const inv = 1 / d[a];
    let tn = (mn[a] - o[a]) * inv, tf = (mx[a] - o[a]) * inv;
    if (tn > tf) { const s = tn; tn = tf; tf = s; }
    if (tn > t0) t0 = tn; if (tf < t1) t1 = tf;
    if (t0 > t1) return Infinity;
  }
  return t0;
}
export function rayWorld(o, d, maxT = 400) {
  let best = maxT;
  for (const s of solids) { const t = rayAABB(o, d, s.min, s.max, best); if (t < best) best = t; }
  return best;
}

// ---------------------------------------------------------------- textures
function canvasTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); draw(g);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const speckle = (g, n, a, s = 3) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * 128, Math.random() * 128, s, s); } };
const TEX_DRAW = {
  grid: g => { speckle(g, 500, 0.05, 4); g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128); g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke(); },
  brick: g => {
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) {
      const x = c * 64 + (r % 2) * 32, y = r * 32;
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(x + 2, y + 2, 60, 28);
    }
    speckle(g, 400, 0.06, 2);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    for (let r = 0; r < 4; r++) { g.fillRect(0, r * 32, 128, 3); for (let c = 0; c < 3; c++) g.fillRect(c * 64 + (r % 2) * 32, r * 32, 3, 32); }
  },
  block: g => {
    for (let r = 0; r < 2; r++) for (let c = -1; c < 2; c++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`; g.fillRect(c * 128 + (r % 2) * 64 + 2, r * 64 + 2, 124, 60); }
    speckle(g, 900, 0.07, 2);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    for (let r = 0; r < 2; r++) { g.fillRect(0, r * 64, 128, 3); g.fillRect((r % 2) * 64, r * 64, 3, 64); }
  },
  plank: g => {
    for (let c = 0; c < 4; c++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(c * 32, 0, 32, 128); }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,30,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1, 10 + Math.random() * 30); }
    g.fillStyle = 'rgba(0,0,0,0.3)'; for (let c = 0; c < 4; c++) g.fillRect(c * 32, 0, 2, 128);
  },
  metal: g => {
    for (let c = 0; c < 8; c++) { const gr = g.createLinearGradient(c * 16, 0, c * 16 + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,0.2)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)'); g.fillStyle = gr; g.fillRect(c * 16, 0, 16, 128); }
    speckle(g, 200, 0.08, 3);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 128, 3);
  },
  concrete: g => { speckle(g, 1500, 0.06, 2); speckle(g, 30, 0.05, 14); g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 128, 2); g.fillRect(0, 0, 2, 128); },
  sand: g => { speckle(g, 2500, 0.08, 2); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.15})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } },
  snow: g => { for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(60,90,140,${Math.random() * 0.06})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); } },
  tile: g => { speckle(g, 300, 0.05, 2); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32, 0, 2, 128); g.fillRect(0, i * 32, 128, 2); } },
};
const TEX_SCALE = { grid: 2, brick: 2, block: 3, plank: 2, metal: 2, concrete: 4, sand: 5, snow: 5, tile: 2 };
const texCache = {};
const tex = k => texCache[k] ||= canvasTex(TEX_DRAW[k]);
const matCache = new Map();
export function worldMat(color, kind = 'grid') {
  const k = kind + color;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, map: tex(kind) }));
  return matCache.get(k);
}
const flatCache = new Map();
export function flatMat(color, emissive) {
  const k = color + '|' + (emissive || 0);
  if (!flatCache.has(k)) flatCache.set(k, new THREE.MeshLambertMaterial({ color, emissive: emissive || 0 }));
  return flatCache.get(k);
}

// ---------------------------------------------------------------- builders
// box: x,z centre, y bottom
export function box(x, y, z, w, h, d, color, kind = 'grid', collide = true) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, s = TEX_SCALE[kind] || 2, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / s, uv.getY(k) * dims[f][1] / s); }
  const m = new THREE.Mesh(g, worldMat(color, kind));
  m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; mapGroup.add(m);
  if (collide) addSolid({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) });
  return m;
}
export function solidOnly(x, y, z, w, h, d) { addSolid({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) }); }
export function decor(mesh, x, y, z) { mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; mapGroup.add(mesh); return mesh; }

// stairs descending from an edge (ex,ez) in direction (dx,dz); top step = n*rise, base y0
export function stairs(ex, ez, dx, dz, n, rise, run, width, color, kind = 'concrete', y0 = 0) {
  for (let i = 0; i < n; i++) {
    const cx = ex + dx * (i * run + run / 2), cz = ez + dz * (i * run + run / 2), h = rise * (n - i);
    if (dx) box(cx, y0, cz, run, h, width, color, kind); else box(cx, y0, cz, width, h, run, color, kind);
  }
}

const T = 0.4;
// wall along a side with rectangular openings [{at, w, y0, y1}]
function wall(cx, cz, w, d, h, side, ops, color, kind, base = 0, th = T) {
  const alongX = side === 'n' || side === 's';
  const L = alongX ? w : d - 2 * th;
  const fixed = side === 'n' ? cz - d / 2 + th / 2 : side === 's' ? cz + d / 2 - th / 2 : side === 'w' ? cx - w / 2 + th / 2 : cx + w / 2 - th / 2;
  const seg = (u0, u1, y0, y1) => {
    if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
    const u = (u0 + u1) / 2;
    if (alongX) box(cx + u, base + y0, fixed, u1 - u0, y1 - y0, th, color, kind);
    else box(fixed, base + y0, cz + u, th, y1 - y0, u1 - u0, color, kind);
  };
  let cur = -L / 2;
  for (const o of [...ops].sort((a, b) => a.at - b.at)) {
    const a = o.at - o.w / 2, b = o.at + o.w / 2;
    seg(cur, a, 0, h);
    if (o.y0 > 0) seg(a, b, 0, o.y0);
    if (o.y1 < h) seg(a, b, o.y1, h);
    cur = b;
  }
  seg(cur, L / 2, 0, h);
}

/** A building with door/window openings, an optional flat roof with parapet, and optional interior stairs to a roof hatch.
 *  opts: doors [[side, at, w=1.6, h=2.5]], windows [[side, at, w=1.4, y0=1.1, y1=2.2]], roofAccess bool, color, kind, roofColor, floorColor */
export function building(cx, cz, w, d, h, o = {}) {
  const color = o.color ?? 0xd9b48a, kind = o.kind ?? 'block';
  const ops = { n: [], s: [], e: [], w: [] };
  for (const [side, at, dw = 1.6, dh = 2.5] of o.doors || []) ops[side].push({ at, w: dw, y0: 0, y1: dh });
  for (const [side, at, ww = 1.4, y0 = 1.1, y1 = 2.2] of o.windows || []) ops[side].push({ at, w: ww, y0, y1 });
  for (const s of ['n', 's', 'e', 'w']) wall(cx, cz, w, d, h, s, ops[s], color, kind);
  if (o.floorColor) box(cx, 0, cz, w - 2 * T, 0.02, d - 2 * T, o.floorColor, o.floorKind || 'tile', false);
  if (o.roof === false) return;
  const rc = o.roofColor ?? color, rk = o.roofKind ?? 'concrete', RT = 0.3;
  let hole = null;
  if (o.roofAccess) {
    // stairs against the west wall climbing north to a hatch
    const top = h + RT, n = Math.ceil(top / 0.48), rise = top / n, run = 0.66, sw = 1.5;
    const sx = cx - w / 2 + T + sw / 2, northIn = cz - d / 2 + T;
    for (let i = 0; i < n; i++) box(sx, 0, northIn + (i + 0.5) * run, sw, rise * (n - i), run, o.stairColor ?? 0xb8a58c, 'plank');
    const need = Array.from({ length: n }, (_, i) => rise * (n - i)).filter(y => y + STAND_H + 0.05 > h).length;
    hole = { x0: cx - w / 2 + T, x1: cx - w / 2 + T + sw, z0: northIn, z1: northIn + need * run + 2 * R + 0.6 };
  }
  const slab = (x0, x1, z0, z1) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) box((x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0, RT, z1 - z0, rc, rk); };
  const X0 = cx - w / 2, X1 = cx + w / 2, Z0 = cz - d / 2, Z1 = cz + d / 2;
  if (!hole) slab(X0, X1, Z0, Z1);
  else { slab(X0, X1, hole.z1, Z1); slab(hole.x1, X1, Z0, hole.z1); slab(X0, hole.x0, Z0, hole.z1); if (hole.z0 > Z0) slab(hole.x0, hole.x1, Z0, hole.z0); }
  if (o.parapet !== false) {
    const ph = o.parapet ?? 0.8;
    for (const s of ['n', 's', 'e', 'w']) wall(cx, cz, w, d, ph, s, [], rc, rk, h + RT, 0.3);
  }
}

/** Shipping container 12 x 2.6 x 2.5 (or 6 long). open: 'both' | 'end' | 'none' */
export function container(cx, cz, alongX, color, open = 'none', y = 0, len = 12) {
  const W = 2.5, Hh = 2.6, t = 0.12;
  const lx = alongX ? len : W, lz = alongX ? W : len;
  if (alongX) { box(cx, y, cz - W / 2 + t / 2, len, Hh, t, color, 'metal'); box(cx, y, cz + W / 2 - t / 2, len, Hh, t, color, 'metal'); }
  else { box(cx - W / 2 + t / 2, y, cz, t, Hh, len, color, 'metal'); box(cx + W / 2 - t / 2, y, cz, t, Hh, len, color, 'metal'); }
  box(cx, y + Hh - 0.15, cz, lx, 0.15, lz, color, 'metal');
  box(cx, y, cz, lx - 0.02, 0.08, lz - 0.02, 0x5a5048, 'plank');
  const ends = open === 'both' ? [] : open === 'end' ? [-1] : [-1, 1];
  for (const sgn of ends) {
    if (alongX) box(cx + sgn * (len / 2 - t / 2), y, cz, t, Hh, W - 2 * t, 0x3a3a44, 'metal');
    else box(cx, y, cz + sgn * (len / 2 - t / 2), W - 2 * t, Hh, t, 0x3a3a44, 'metal');
  }
}

export function barrel(x, z, color = 0x3f6fb0, y = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14), flatMat(color));
  decor(m, x, y + 0.575, z);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 14), flatMat(0x2a2a30));
  decor(ring.clone(), x, y + 0.3, z); decor(ring, x, y + 0.85, z);
  solidOnly(x, y, z, 0.84, 1.15, 0.84);
}
export function tank(x, z, r, h, color) {
  decor(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), flatMat(color)), x, h / 2, z);
  decor(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), flatMat(color)), x, h, z);
  solidOnly(x, 0, z, r * 1.7, h + r * 0.8, r * 1.7);
}
export function palm(x, z, h = 6) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, h, 7), flatMat(0x8a6a44));
  decor(trunk, x, h / 2, z); trunk.rotation.z = 0.06;
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 2.8), flatMat(i % 2 ? 0x3f9a4a : 0x4db35a));
    leaf.geometry.translate(0, 0, 1.3);
    leaf.rotation.set(0.45, i * Math.PI / 3, 0);
    decor(leaf, x + 0.35, h, z);
  }
  solidOnly(x, 0, z, 0.5, h, 0.5);
}
export function lamp(x, z, h = 4.5, color = 0xfff0b0) {
  decor(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, h, 8), flatMat(0x2c2c34)), x, h / 2, z);
  decor(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.4), flatMat(color, color)), x, h, z);
  solidOnly(x, 0, z, 0.25, h, 0.25);
}
export function pipe(x0, z0, x1, z1, y, r, color) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 12), flatMat(color));
  m.rotation.z = Math.PI / 2; m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  m.rotation.order = 'YZX';
  decor(m, (x0 + x1) / 2, y, (z0 + z1) / 2);
}

export function clearWorld() {
  for (const m of [...mapGroup.children]) { mapGroup.remove(m); m.geometry?.dispose(); }
  solids = []; buckets = new Map();
}

// ---------------------------------------------------------------- navigation graph
export const nav = { nodes: [], cells: new Map(), sp: 2 };
function walkable(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.25);
  let y = a.y;
  for (let k = 1; k <= n; k++) {
    const x = a.x + dx * k / n, z = a.z + dz * k / n;
    const f = floorBelow(x, z, y + STEP);
    if (f === -Infinity || y - f > 4.6) return false;
    if (overlapsAny(x, f + STEP + 0.02, z, STAND_H - STEP, R * 0.9)) return false; // low ledges are step-able
    y = f;
  }
  return Math.abs(y - b.y) < 0.05;
}
export function buildNav(minX, maxX, minZ, maxZ, sp = 2) {
  nav.nodes = []; nav.cells = new Map(); nav.sp = sp; nav.minX = minX; nav.minZ = minZ;
  for (let x = minX + sp / 2, i = 0; x < maxX; x += sp, i++)
    for (let z = minZ + sp / 2, j = 0; z < maxZ; z += sp, j++) {
      const tops = new Set();
      const b = buckets.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (b) for (const s of b) if (x >= s.min.x && x <= s.max.x && z >= s.min.z && z <= s.max.z) tops.add(s.max.y);
      for (const t of tops) {
        if (overlapsAny(x, t + STEP + 0.02, z, STAND_H - STEP, R * 0.8)) continue;
        const node = { x, y: t, z, i, j, id: nav.nodes.length, adj: [] };
        nav.nodes.push(node);
        const k = key(i, j); if (!nav.cells.has(k)) nav.cells.set(k, []); nav.cells.get(k).push(node);
      }
    }
  for (const a of nav.nodes)
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      for (const b of nav.cells.get(key(a.i + di, a.j + dj)) || []) if (walkable(a, b)) a.adj.push(b);
    }
  // drop islands that cannot be reached from the biggest region
  const seen = new Uint8Array(nav.nodes.length); let biggest = [];
  for (const s of nav.nodes) {
    if (seen[s.id]) continue;
    const comp = [s]; seen[s.id] = 1;
    for (let q = 0; q < comp.length; q++) for (const nb of comp[q].adj) if (!seen[nb.id]) { seen[nb.id] = 1; comp.push(nb); }
    if (comp.length > biggest.length) biggest = comp;
  }
  const keep = new Set(biggest);
  for (const n of nav.nodes) n.ok = keep.has(n);
  return nav.nodes.length;
}
export function nearestNode(p) {
  const i = Math.floor((p.x - nav.minX) / nav.sp), j = Math.floor((p.z - nav.minZ) / nav.sp);
  let best = null, bd = Infinity;
  for (let r = 0; r <= 3 && !best; r++)
    for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      for (const n of nav.cells.get(key(i + di, j + dj)) || []) {
        if (!n.ok) continue;
        const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3;
        if (d < bd) { bd = d; best = n; }
      }
    }
  return best;
}
export function findPath(a, b) {
  if (!a || !b) return null;
  const g = new Map([[a, 0]]), from = new Map(), open = [a], h = n => Math.hypot(n.x - b.x, n.y - b.y, n.z - b.z);
  const f = new Map([[a, h(a)]]), closed = new Set();
  let iter = 0;
  while (open.length && iter++ < 4000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (f.get(open[k]) < f.get(open[bi])) bi = k;
    const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (cur === b) { const path = [cur]; let c = cur; while (from.has(c)) { c = from.get(c); path.push(c); } return path.reverse(); }
    closed.add(cur);
    for (const nb of cur.adj) {
      if (closed.has(nb)) continue;
      const ng = g.get(cur) + Math.hypot(nb.x - cur.x, nb.y - cur.y, nb.z - cur.z);
      if (ng < (g.get(nb) ?? Infinity)) { g.set(nb, ng); f.set(nb, ng + h(nb)); from.set(nb, cur); if (!open.includes(nb)) open.push(nb); }
    }
  }
  return null;
}
export function setNavOrigin(minX, minZ) { nav.minX = minX; nav.minZ = minZ; }
