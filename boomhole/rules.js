// Boomhole game rules. Pure module with no DOM: shared by the game, the balance sim and
// server-side replay checks. Everything here must stay deterministic.

export const W = 9;                 // shaft width in cells
export const KEEP_ABOVE = 30;

// cell types
export const EMPTY = 0, DIRT = 1, STONE = 2, BEDROCK = 3, GAS = 4, CRATE = 5;

// ---------- bombs ----------
// Each pattern lists [dx, dy] offsets from the cell right under the bot's feet.
const square = (r0, r1, c0, c1) => { const o = []; for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) o.push([x, y]); return o; };
const diamond = (cy, r) => { const o = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.abs(x) + Math.abs(y) <= r) o.push([x, cy + y]); return o; };
const disc = (cy, r) => { const o = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) o.push([x, cy + y]); return o; };
export const BOMBS = {
  d: { key: 'd', name: 'Dynamite',     blurb: 'Solid 3×3 blast around your feet',      power: 1, cells: square(-1, 2, -1, 1) },
  g: { key: 'g', name: 'Grenade',      blurb: 'Wide diamond blast, great for gas',     power: 1, cells: diamond(1, 2) },
  b: { key: 'b', name: 'Bore Charge',  blurb: 'Punches a column 6 deep, cuts stone',   power: 2, cells: square(0, 5, 0, 0) },
  s: { key: 's', name: 'Shockwave',    blurb: 'Clears two whole rows wall to wall',   power: 1, cells: square(0, 1, -W, W) },
  m: { key: 'm', name: 'Mega Charge',  blurb: 'Huge blast that even cracks bedrock',   power: 3, cells: disc(1, 3) },
  n: { key: 'n', name: 'Nuke',         blurb: 'Rare. Vaporises everything, bedrock too', power: 4, cells: disc(3, 5) },
};
export const BOMB_ORDER = ['d', 'g', 'b', 's', 'm', 'n'];
export const START_HAND = { d: 10, g: 4, b: 2, s: 1, m: 0, n: 0 };
const CRATE_TABLE = [['d', 2, 44], ['g', 1, 26], ['b', 1, 14], ['s', 1, 9], ['m', 1, 6], ['n', 1, 2]]; // bomb, count, weight

export const TUNE = { stone0: 0.08, stoneSlope: 0.0011, stoneMax: 0.42, bed0: 0.02, bedSlope: 0.0004, bedMax: 0.14, gas: 0.035, crate: 0.075, crateSlope: 0.00002, crateMin: 0.04, cave: 0.025 };

// ---------- seeded randomness ----------
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STRATA = [
  { from: 0,   name: 'Mudflats' },
  { from: 40,  name: 'Rattle Rock' },
  { from: 100, name: 'Gasworks' },
  { from: 170, name: 'Gloomvault' },
  { from: 260, name: 'Cinder Core' },
];
export const stratumAt = d => { let i = 0; for (let k = 0; k < STRATA.length; k++) if (d >= STRATA[k].from) i = k; return i; };

function params(r) {
  const T = TUNE;
  return {
    stone: r < 3 ? 0 : Math.min(T.stoneMax, T.stone0 + r * T.stoneSlope),
    bed: r < 15 ? 0 : Math.min(T.bedMax, T.bed0 + r * T.bedSlope),
    gas: r < 5 ? 0 : T.gas * (r >= 100 && r < 170 ? 1.8 : 1),
    crate: r < 3 ? 0 : Math.max(T.crateMin, T.crate - r * T.crateSlope),
    cave: r < 6 ? 0 : T.cave,
  };
}

export function makeGenerator(seed) {
  const rows = [new Int8Array(W)];
  function gen(r) {
    const rng = mulberry32(hashStr(seed + ':' + r)), p = params(r), above = rows[r - 1], row = new Int8Array(W);
    for (let x = 0; x < W; x++) {
      const u = rng(), v = rng();
      let c = DIRT;
      // bedrock grows in slabs: likelier next to bedrock on the left or above
      const near = (x > 0 && row[x - 1] === BEDROCK) || above[x] === BEDROCK;
      if (u < p.bed * (near ? 4.5 : 1)) c = BEDROCK;
      else if (v < p.stone) c = STONE;
      else if (v < p.stone + p.gas) c = GAS;
      else if (v < p.stone + p.gas + p.crate) c = CRATE;
      else if (v < p.stone + p.gas + p.crate + p.cave) c = EMPTY;
      row[x] = c;
    }
    // never seal a row completely with bedrock
    if (row.every(c => c === BEDROCK)) row[Math.floor(rng() * W)] = STONE;
    return row;
  }
  return { row(r) { while (rows.length <= r) rows.push(gen(rows.length)); return rows[r]; } };
}

export function crateLoot(seed, x, y) {
  const rng = mulberry32(hashStr(seed + ':crate:' + x + ':' + y)), tot = CRATE_TABLE.reduce((a, t) => a + t[2], 0);
  let u = rng() * tot;
  for (const [b, n, w] of CRATE_TABLE) { if ((u -= w) < 0) return [b, n]; }
  return ['d', 1];
}

// ---------- state ----------
export function newGame(seed) {
  return { seed, gen: makeGenerator(seed), grid: new Map(), px: 4, py: 0, hand: { ...START_HAND }, depth: 0, moves: 0, log: '', thrown: 0, crates: 0, chains: 0, over: false, reason: '' };
}
export function cell(g, x, y) {
  if (x < 0 || x >= W) return BEDROCK;
  if (y < 0) return EMPTY;
  let r = g.grid.get(y);
  if (!r) { if (y < g.py - KEEP_ABOVE) return EMPTY; r = g.gen.row(y).slice(); g.grid.set(y, r); }
  return r[x];
}
function setCell(g, x, y, v) { cell(g, x, y); g.grid.get(y)[x] = v; }
export function clone(g) { const c = { ...g, hand: { ...g.hand }, grid: new Map() }; for (const [k, v] of g.grid) c.grid.set(k, v.slice()); return c; }
export const bombsLeft = g => BOMB_ORDER.reduce((a, k) => a + g.hand[k], 0);

export function canWalk(g, dir) { const x = g.px + (dir === 'L' ? -1 : 1); return !g.over && x >= 0 && x < W && cell(g, x, g.py) === EMPTY; }
export const canBomb = (g, b) => !g.over && g.hand[b] > 0;

// Which cells a bomb dropped now would hit (clipped to the shaft).
export function blastCells(g, b, x = g.px, y = g.py + 1) {
  return BOMBS[b].cells.map(([dx, dy]) => [x + dx, y + dy]).filter(([cx, cy]) => cx >= 0 && cx < W && cy >= 1);
}

// Apply one action: 'L'/'R' walks, a bomb key drops that bomb. Returns renderer events or null.
export function act(g, a) {
  const ev = [];
  if (a === 'L' || a === 'R') {
    if (!canWalk(g, a)) return null;
    g.px += a === 'L' ? -1 : 1; ev.push({ t: 'walk', x: g.px, y: g.py });
  } else {
    if (!BOMBS[a] || !canBomb(g, a)) return null;
    g.hand[a]--; g.thrown++;
    ev.push({ t: 'drop', bomb: a, x: g.px, y: g.py });
    explode(g, blastCells(g, a), BOMBS[a].power, ev, 0, { x: g.px, y: g.py + 1, bomb: a });
  }
  g.moves++; g.log += a;
  fall(g, ev);
  g.depth = Math.max(g.depth, g.py);
  for (const k of g.grid.keys()) if (k < g.py - KEEP_ABOVE) g.grid.delete(k);
  if (bombsLeft(g) === 0 && !walkCanFall(g)) { g.over = true; g.reason = 'bombs'; }
  return ev;
}

function explode(g, cells, power, ev, wave, origin) {
  const hit = [], chained = [];
  for (const [x, y] of cells) {
    const c = cell(g, x, y);
    if (c === EMPTY) continue;
    if (c === DIRT) setCell(g, x, y, EMPTY);
    else if (c === STONE) setCell(g, x, y, power >= 2 ? EMPTY : DIRT);
    else if (c === BEDROCK) { if (power >= 4) setCell(g, x, y, EMPTY); else if (power >= 3) setCell(g, x, y, STONE); else continue; }
    else if (c === GAS) { setCell(g, x, y, EMPTY); chained.push([x, y]); }
    else if (c === CRATE) {
      setCell(g, x, y, EMPTY);
      const [b, n] = crateLoot(g.seed, x, y); g.hand[b] += n; g.crates++;
      ev.push({ t: 'loot', x, y, bomb: b, n, wave });
    }
    hit.push([x, y, c]);
  }
  ev.push({ t: 'blast', cells: hit, area: cells, wave, origin });
  for (const [x, y] of chained) {
    g.chains++;
    explode(g, square(-1, 1, -1, 1).map(([dx, dy]) => [x + dx, y + dy]).filter(([cx, cy]) => cx >= 0 && cx < W && cy >= 1), 1, ev, wave + 1, { x, y, bomb: 'gas' });
  }
}

function fall(g, ev) {
  if (cell(g, g.px, g.py + 1) !== EMPTY) return;
  const from = g.py;
  while (cell(g, g.px, g.py + 1) === EMPTY) g.py++;
  ev.push({ t: 'fall', x: g.px, from, to: g.py });
}

// With no bombs left, can walking still drop the bot somewhere deeper?
function walkCanFall(g) {
  for (const dir of [-1, 1]) for (let x = g.px + dir; x >= 0 && x < W; x += dir) {
    if (cell(g, x, g.py) !== EMPTY) break;
    if (cell(g, x, g.py + 1) === EMPTY) return true;
  }
  return false;
}

export function endRun(g) { g.over = true; g.reason = g.reason || 'done'; }

export function replay(seed, log) {
  const g = newGame(seed);
  for (const ch of log) { if (g.over || !act(g, ch)) break; }
  return g;
}
