// Shaftfall game rules. Pure module with no DOM, shared by the game, the balance sim
// and (later) server-side replay checks. Everything here must stay deterministic.

export const W = 7;                 // shaft width in cells
export const START_FUEL = 30;
export let FUEL_GAIN = 7;         // per fuel cell collected
export const setGain = v => { FUEL_GAIN = v; };
export const HARD_COST = 3;         // fuel to drill hard rock
export const CRUSH_COST = 6;        // fuel lost when a loose boulder lands on you
export const KEEP_ABOVE = 24;       // rows above the player kept in memory

// cell types
export const EMPTY = 0;             // 1..5 are colours
export const HARD = 6, FUEL = 7, BOULDER = 8;
export const isColour = c => c >= 1 && c <= 5;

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

// ---------- strata (depth bands) ----------
export const STRATA = [
  { from: 0,   name: 'Worm Town' },
  { from: 50,  name: 'Rust Belt' },
  { from: 120, name: 'Ironclad' },
  { from: 200, name: 'Glimmer Deep' },
  { from: 300, name: 'The Furnace' },
];
export const stratumAt = d => { let i = 0; for (let k = 0; k < STRATA.length; k++) if (d >= STRATA[k].from) i = k; return i; };

export const TUNE = { fuel0: 0.035, fuelSlope: 0.0001, fuelMin: 0.01, clump0: 0.25, clumpUp: 0.14, hard0: 0.04, hardSlope: 0.0006, adjMin: 3 };
function params(r) {
  const T = TUNE;
  return {
    colours: r < 50 ? 3 : r < 200 ? 4 : 5,
    hard: r < 4 ? 0 : Math.min(0.22, T.hard0 + r * T.hardSlope),
    fuel: Math.max(T.fuelMin, T.fuel0 - r * T.fuelSlope),
    boulder: r < 12 ? 0 : Math.min(0.06, 0.02 + r * 0.0001),
    cave: r < 6 ? 0 : 0.025,
    clump: Math.max(0.2, T.clump0 - r * 0.0003),
    up: T.clumpUp,
  };
}

// The pristine shaft for one seed. Rows are generated in order because each row
// leans on the one above it (so colour veins run vertically too).
export function makeGenerator(seed) {
  const rows = [new Int8Array(W)]; // row 0: the surface, open air
  function gen(r) {
    const rng = mulberry32(hashStr(seed + ':' + r));
    const p = params(r), above = rows[r - 1], row = new Int8Array(W);
    for (let x = 0; x < W; x++) {
      const u = rng();
      let c;
      if (u < p.hard) c = HARD;
      else if (u < p.hard + p.fuel) c = FUEL;
      else if (u < p.hard + p.fuel + p.boulder) c = BOULDER;
      else if (u < p.hard + p.fuel + p.boulder + p.cave) c = EMPTY;
      else {
        const v = rng(), left = x > 0 ? row[x - 1] : 0, up = above[x];
        if (v < p.clump && isColour(left) && left <= p.colours) c = left;
        else if (v < p.clump + p.up && isColour(up) && up <= p.colours) c = up;
        else c = 1 + Math.floor(rng() * p.colours);
      }
      row[x] = c;
    }
    return row;
  }
  return {
    row(r) { while (rows.length <= r) rows.push(gen(rows.length)); return rows[r]; },
  };
}

// ---------- game state ----------
export function newGame(seed) {
  const g = {
    seed, gen: makeGenerator(seed), grid: new Map(),
    px: 3, py: 0, fuel: START_FUEL, depth: 0, moves: 0, log: '',
    collected: 0, crushes: 0, biggest: 0, over: false, reason: '',
  };
  return g;
}

export function cell(g, x, y) {
  if (x < 0 || x >= W || y < 0) return HARD; // walls
  let r = g.grid.get(y);
  if (!r) {
    if (y < g.py - KEEP_ABOVE) return HARD;
    r = g.gen.row(y).slice(); g.grid.set(y, r);
  }
  return r[x];
}
function setCell(g, x, y, v) { cell(g, x, y); g.grid.get(y)[x] = v; }

export function clone(g) {
  const c = { ...g, grid: new Map() };
  for (const [k, v] of g.grid) c.grid.set(k, v.slice());
  return c;
}

const DIRS = { L: [-1, 0], R: [1, 0], D: [0, 1] };

export function costOf(g, dir) {
  const [dx, dy] = DIRS[dir];
  const tx = g.px + dx, ty = g.py + dy;
  if (tx < 0 || tx >= W) return Infinity;
  const c = cell(g, tx, ty);
  if (c === EMPTY || c === FUEL) return 0;
  if (c === HARD) return HARD_COST;
  return 1;
}
export const canMove = (g, dir) => !g.over && costOf(g, dir) <= g.fuel;

// The group a drill into (x,y) would shatter (cells as [x,y]).
export function groupAt(g, x, y) {
  const c = cell(g, x, y);
  if (!isColour(c)) return c === EMPTY ? [] : [[x, y]];
  const out = [], seen = new Set([x + ',' + y]), st = [[x, y]];
  while (st.length) {
    const [cx, cy] = st.pop(); out.push([cx, cy]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, k = nx + ',' + ny;
      if (nx < 0 || nx >= W || ny < 1 || ny < g.py - KEEP_ABOVE || seen.has(k)) continue;
      if (cell(g, nx, ny) === c) { seen.add(k); st.push([nx, ny]); }
    }
  }
  return out;
}

// Apply one move. Returns an event list for the renderer, or null if not allowed.
export function move(g, dir) {
  if (!canMove(g, dir)) return null;
  const [dx, dy] = DIRS[dir];
  const tx = g.px + dx, ty = g.py + dy, c = cell(g, tx, ty);
  const ev = [];
  g.fuel -= costOf(g, dir);
  if (isColour(c)) {
    const grp = groupAt(g, tx, ty), gs = new Set(grp.map(([x, y]) => x + ',' + y));
    for (const [x, y] of grp) setCell(g, x, y, EMPTY);
    ev.push({ t: 'shatter', cells: grp, colour: c });
    g.biggest = Math.max(g.biggest, grp.length);
    // fuel cells touching the shattered group are collected too
    const got = [];
    if (grp.length >= TUNE.adjMin) for (const [x, y] of grp) for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ddx, ny = y + ddy;
      if (gs.has(nx + ',' + ny)) continue;
      if (nx >= 0 && nx < W && ny >= 1 && cell(g, nx, ny) === FUEL) { setCell(g, nx, ny, EMPTY); got.push([nx, ny]); }
    }
    if (got.length) { g.fuel += got.length * FUEL_GAIN; g.collected += got.length; ev.push({ t: 'fuel', cells: got, gain: got.length * FUEL_GAIN }); }
  } else if (c === FUEL) {
    setCell(g, tx, ty, EMPTY); g.fuel += FUEL_GAIN; g.collected++;
    ev.push({ t: 'fuel', cells: [[tx, ty]], gain: FUEL_GAIN });
  } else if (c === HARD || c === BOULDER) {
    setCell(g, tx, ty, EMPTY); ev.push({ t: 'break', cells: [[tx, ty]], kind: c });
  }
  g.px = tx; g.py = ty; g.moves++; g.log += dir;
  ev.push({ t: 'step', x: tx, y: ty });
  settle(g, ev);
  g.depth = Math.max(g.depth, g.py);
  for (const k of g.grid.keys()) if (k < g.py - KEEP_ABOVE) g.grid.delete(k);
  checkEnd(g);
  return ev;
}

// Player falls through open space; loose boulders fall until something holds them.
function settle(g, ev) {
  for (let guard = 0; guard < 400; guard++) {
    let changed = false;
    if (cell(g, g.px, g.py + 1) === EMPTY) {
      const from = g.py;
      while (cell(g, g.px, g.py + 1) === EMPTY) g.py++;
      ev.push({ t: 'fall', x: g.px, from, to: g.py }); changed = true;
    }
    // boulders, scanned bottom-up so stacks fall together
    for (let y = g.py + 30; y >= Math.max(1, g.py - KEEP_ABOVE); y--) {
      for (let x = 0; x < W; x++) {
        if (cell(g, x, y) !== BOULDER) continue;
        let ny = y;
        while (true) {
          if (x === g.px && ny + 1 === g.py) { // lands on the player
            setCell(g, x, y, EMPTY); g.fuel = Math.max(0, g.fuel - CRUSH_COST); g.crushes++;
            ev.push({ t: 'crush', x, from: y, to: g.py, cost: CRUSH_COST }); changed = true; ny = -1; break;
          }
          if (cell(g, x, ny + 1) !== EMPTY) break;
          ny++;
        }
        if (ny > y) { setCell(g, x, y, EMPTY); setCell(g, x, ny, BOULDER); ev.push({ t: 'boulder', x, from: y, to: ny }); changed = true; }
      }
    }
    if (!changed) return;
  }
}

// Can the player still get any deeper? Walk along the open row and look for an affordable drill.
export function canProgress(g) {
  const seen = new Set(), st = [g.px];
  while (st.length) {
    const x = st.pop(); if (seen.has(x)) continue; seen.add(x);
    const below = cell(g, x, g.py + 1);
    if (below === EMPTY || below === FUEL) return true;
    if (below !== HARD && g.fuel >= 1) return true;
    if (below === HARD && g.fuel >= HARD_COST) return true;
    for (const nx of [x - 1, x + 1]) {
      if (nx < 0 || nx >= W) continue;
      const c = cell(g, nx, g.py);
      if (c === EMPTY) st.push(nx);
      else if (c === FUEL) return true;
      else if (c === HARD ? g.fuel >= HARD_COST : g.fuel >= 1) return true;
    }
  }
  return false;
}

function checkEnd(g) {
  if (!canProgress(g)) { g.over = true; g.reason = g.fuel <= 0 ? 'fuel' : 'stuck'; }
}

export function endRun(g) { g.over = true; g.reason = 'surface'; }

// Replay a move log from scratch (used to restore a daily and to verify scores).
export function replay(seed, log) {
  const g = newGame(seed);
  for (const ch of log) { if (g.over || !move(g, ch)) break; }
  return g;
}
