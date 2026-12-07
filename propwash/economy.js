// Propwash economy + level generation. Pure functions, no DOM, no three.js (used by game.js and tools/sim.mjs).

export const TIERS = [
  { id: 'sparrow', name: 'Sparrow', need: 0,   blurb: 'Wood, canvas and hope.' },
  { id: 'puffin',  name: 'Puffin',  need: 30,  blurb: 'Chubby, cheerful, surprisingly quick.' },
  { id: 'bumble',  name: 'Bumble',  need: 90,  blurb: 'Two wings are better than one.' },
  { id: 'swift',   name: 'Swift',   need: 200, blurb: 'A racer with a bubble canopy.' },
  { id: 'pelican', name: 'Pelican', need: 400, blurb: 'Twin engines, floats, big lift.' },
  { id: 'comet',   name: 'Comet',   need: 700, blurb: 'Jet power. Hold on to your goggles.' },
  { id: 'aurora',  name: 'Aurora',  need: 1100, blurb: 'A flying wing that glows.' },
];

export function tierFor(cogs) {
  let t = 0;
  for (let i = 0; i < TIERS.length; i++) if (cogs >= TIERS[i].need) t = i;
  return t;
}

export const UPGRADES = [
  { id: 'engine',   name: 'Engine',    max: 20, base: 60, growth: 1.5,  desc: 'Faster on the pier and in the air' },
  { id: 'wings',    name: 'Wings',     max: 20, base: 50, growth: 1.5,  desc: 'Glide further before touching water' },
  { id: 'catapult', name: 'Catapult',  max: 20, base: 70, growth: 1.55, desc: 'Stronger launch off the ramp' },
  { id: 'magnet',   name: 'Magnet',max: 8,  base: 40, growth: 1.7,  desc: 'Grab cogs from further away' },
  { id: 'toolbox',  name: 'Toolbox',   max: 15, base: 90, growth: 1.6,  desc: 'Start every run with spare cogs' },
];

export function upgradeCost(id, lv) {
  const u = UPGRADES.find(u => u.id === id);
  if (!u || lv >= u.max) return Infinity;
  return Math.round(u.base * Math.pow(u.growth, lv) / 5) * 5;
}

export function stats(upg, tier) {
  const e = upg.engine || 0, w = upg.wings || 0, c = upg.catapult || 0, m = upg.magnet || 0, t = upg.toolbox || 0;
  return {
    runSpeed: 16 + e * 0.6,
    magnet: 1.7 + m * 0.55,
    startCogs: t * 8,
    launchV: (24 + tier * 5 + e * 0.8) * (1 + c * 0.04),
    launchVy: (6 + tier * 1.0) * (1 + c * 0.04),
    sink: 1.5 / (1 + w * 0.06 + tier * 0.1),   // sink rate at cruise speed (m/s)
    gravity: 6,
    drag: 0.065 / (1 + w * 0.035 + tier * 0.06), // fraction of speed lost per second
  };
}

export const trackLength = level => 360 + 40 * Math.min(level - 1, 15);
export const goalDistance = level => 160 + 90 * (level - 1);

export function coinsFor(distance, tier, rings, reachedGoal, level) {
  const d = Math.round(distance * 0.4 * (1 + tier * 0.3));
  const r = rings * 5;
  const g = reachedGoal ? 40 + level * 20 : 0;
  return { distance: d, rings: r, goal: g, total: d + r + g };
}

export function applyGate(cogs, g) {
  switch (g.op) {
    case '+': return cogs + g.v;
    case '-': return Math.max(0, cogs - g.v);
    case 'x': return Math.round(cogs * g.v);
    case '/': return Math.floor(cogs / g.v);
  }
  return cogs;
}

export function gateLabel(g) {
  return { '+': '+' + g.v, '-': '−' + g.v, 'x': '×' + g.v, '/': '÷' + g.v }[g.op];
}
export const gateGood = g => g.op === '+' || g.op === 'x';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Track events. z is metres from the start of the pier (positive = forward). x is lateral (-4..4).
export function generateTrack(level) {
  const R = rng(level * 7919 + 13);
  const L = trackLength(level);
  const lv = 1 + 0.25 * (level - 1);
  const ev = [];
  let z = 34, gi = 0, mult = 0;
  const maxMult = level < 3 ? 1 : 2;
  const pick = a => a[Math.floor(R() * a.length)];
  while (z < L - 40) {
    const roll = R();
    if (roll < 0.62 || gi < 2) {
      const grow = 1 + gi * 0.12;
      const plus = () => ({ op: '+', v: Math.max(3, Math.round((4 + R() * 7) * lv * grow)) });
      const minus = () => ({ op: '-', v: Math.max(3, Math.round((6 + R() * 10) * lv * grow)) });
      let good = plus();
      if (gi >= 3 && mult < maxMult && R() < 0.3) { good = { op: 'x', v: 2 }; mult++; }
      let bad = (level >= 2 && gi >= 2 && R() < 0.3) ? { op: '/', v: 2 } : minus();
      if (R() < 0.18) bad = plus();                     // both good: pick the bigger
      const left = R() < 0.5;
      ev.push({ type: 'gate', z, left: left ? good : bad, right: left ? bad : good });
      gi++;
      // cog trail leading into the next obstacle
      const n = 6 + Math.floor(R() * 5), x0 = pick([-2.6, 0, 2.6]), wig = R() < 0.5 ? 0 : (R() < 0.5 ? 1 : -1);
      for (let i = 0; i < n; i++) ev.push({ type: 'cog', z: z + 9 + i * 2.2, x: Math.max(-3.4, Math.min(3.4, x0 + wig * Math.sin(i * 0.6) * 2.2)) });
      z += 34;
    } else if (level >= 2 && roll < 0.85) {
      const side = R() < 0.5 ? -1 : 1;
      ev.push({ type: 'crates', z, side });
      for (let i = 0; i < 7; i++) ev.push({ type: 'cog', z: z - 6 + i * 2.2, x: -side * 2.6 });
      z += 26;
    } else {
      const n = 12;
      for (let i = 0; i < n; i++) ev.push({ type: 'cog', z: z + i * 2, x: Math.sin(i * 0.45) * 3.2 });
      z += 30;
    }
  }
  return { length: L, events: ev };
}

// Flight zone: rings to fly through and sea stacks to dodge. z = metres past the ramp lip.
export function generateFlight(level) {
  const R = rng(level * 104729 + 7);
  const items = [];
  for (let z = 70; z < 4000; z += 55 + R() * 35 + z * 0.06) {
    const x = (R() - 0.5) * 34;
    const y = 3 + R() * 9;
    items.push({ type: 'ring', z, x, y });
    if (level >= 2 && R() < 0.35 + Math.min(level, 12) * 0.03) {
      items.push({ type: 'stack', z: z + 20 + R() * 15, x: x + (R() < 0.5 ? -1 : 1) * (8 + R() * 10), h: 10 + R() * 14, r: 2 + R() * 2 });
    }
  }
  return items;
}

export const CRUISE = 30;
// One physics step of the glide. Speed bleeds off; below cruise speed lift fails fast.
export function flightStep(st, v, vy, dt) {
  v = Math.max(v - st.drag * v * dt, 6);
  const sinkT = st.sink * Math.pow(CRUISE / v, 2.2);
  vy = Math.max(vy - st.gravity * dt, -sinkT);
  return { v, vy };
}
export const ringBoost = (v, vy) => ({ v: v + 2.5, vy: Math.max(vy, 0) + 2.2 });

// Fast deterministic flight estimate for the simulator (mirrors game.js physics, no steering).
export function simulateFlight(st, timing = 1.0, ringZs = [], hit = 0) {
  let y = 4.5 + 1.8, vy = st.launchVy * timing, v = st.launchV * timing, z = 0, t = 0;
  const dt = 1 / 60, water = -6;
  const rings = ringZs.filter((_, i) => ((i * 0.618) % 1) < hit);
  let ri = 0;
  while (y > water + 0.6 && t < 120) {
    const f = flightStep(st, v, vy, dt); v = f.v; vy = f.vy;
    y += vy * dt; z += v * dt; t += dt;
    if (ri < rings.length && z > rings[ri]) { const b = ringBoost(v, vy); v = b.v; vy = b.vy; ri++; }
  }
  return { distance: z, time: t };
}
