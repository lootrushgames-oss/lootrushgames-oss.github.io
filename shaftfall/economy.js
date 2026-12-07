// Shaftfall economy: pure numbers, no DOM. Shared by game.js and tools/sim.mjs.

export const GOAL = 3000; // metres: the Core

export const STRATA = [
  { name: 'Worm Town',    from: 0,    hard: 1,   ore: 0.12, oreVal: 3 },
  { name: 'Rust Belt',    from: 220,  hard: 2.6, ore: 0.11, oreVal: 6 },
  { name: 'Ironclad',     from: 560,  hard: 5.5, ore: 0.10, oreVal: 11 },
  { name: 'Glimmer Deep', from: 1100, hard: 10,  ore: 0.10, oreVal: 19 },
  { name: 'The Furnace',  from: 1900, hard: 16,  ore: 0.09, oreVal: 32 },
  { name: 'The Core',     from: GOAL, hard: 24,  ore: 0.09, oreVal: 50 },
];

// Past the Core the shaft never ends: a new, harder, richer layer every DEEP_SPAN metres.
export const DEEP_SPAN = 1500;
const DEEP_NAMES = ['Molten Mantle', 'Crystal Abyss', 'The Underworks', 'Starless Deep', 'Void Rock'];
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
const deepCache = [];
export function layer(i) {
  if (i < STRATA.length) return STRATA[i];
  if (deepCache[i]) return deepCache[i];
  const k = i - STRATA.length, last = STRATA[STRATA.length - 1];
  const cycle = Math.floor(k / DEEP_NAMES.length);
  return (deepCache[i] = {
    name: DEEP_NAMES[k % DEEP_NAMES.length] + (ROMAN[cycle] ?? ' ' + (cycle + 1)),
    from: GOAL + (k + 1) * DEEP_SPAN, hard: last.hard + (k + 1) * 8, ore: 0.09, oreVal: Math.round(last.oreVal * Math.pow(1.6, k + 1)),
  });
}
export function stratumAt(d) {
  if (d >= GOAL) return STRATA.length - 1 + Math.floor((d - GOAL) / DEEP_SPAN);
  let i = 0;
  while (d >= STRATA[i + 1].from) i++;
  return i;
}

// Rock hardness ramps smoothly inside each layer toward the next one.
export function hardnessAt(d) {
  const i = stratumAt(d), s = layer(i), n = layer(i + 1);
  const t = (d - s.from) / (n.from - s.from);
  return s.hard + (n.hard - s.hard) * t * t;
}

// Upgrade tracks. stat(L) is the drill's value at level L; cost(L) is the price of L -> L+1.
export const UPGRADES = [
  { id: 'motor', name: 'Motor', icon: '⚙️', blurb: 'Higher top speed',
    base: 30, growth: 1.72, max: Infinity, stat: L => 6 + 3 * L, fmt: v => `${v} m/s top speed` },
  { id: 'bit', name: 'Drill Bit', icon: '🔩', blurb: 'Chews through hard rock',
    base: 40, growth: 1.74, max: Infinity, stat: L => 1.6 + 1.5 * L + 0.12 * L * L, fmt: v => `${v.toFixed(1)} bite` },
  { id: 'tank', name: 'Fuel Tank', icon: '⛽', blurb: 'Drill for longer',
    base: 35, growth: 1.7, max: Infinity, stat: L => 8 + 3.5 * L, fmt: v => `${v.toFixed(1)} s of fuel` },
  { id: 'turbo', name: 'Turbo', icon: '🔥', blurb: 'Hold for a burst of speed',
    base: 90, growth: 1.8, max: Infinity, stat: L => (L ? 1.5 + 0.9 * L : 0), fmt: v => (v ? `${v.toFixed(1)} s of boost` : 'Not fitted') },
  { id: 'plating', name: 'Plating', icon: '🛡️', blurb: 'Boulders slow you less',
    base: 60, growth: 1.75, max: 10, stat: L => Math.min(0.92, 0.35 + 0.06 * L), fmt: v => `keeps ${Math.round(v * 100)}% speed` },
  { id: 'magnet', name: 'Ore Magnet', icon: '🧲', blurb: 'Pulls in nearby ore',
    base: 70, growth: 1.8, max: 10, stat: L => 0.4 * L, fmt: v => (v ? `${v.toFixed(1)} m pull` : 'Not fitted') },
  { id: 'smelter', name: 'Smelter', icon: '💰', blurb: 'Ore sells for more',
    base: 120, growth: 1.85, max: Infinity, stat: L => 1 + 0.3 * L, fmt: v => `×${v.toFixed(1)} ore value` },
];
export const UP = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

export const cost = (id, L) => Math.round(UP[id].base * Math.pow(UP[id].growth, L) / 5) * 5;

export function statsFor(levels) {
  const s = {};
  for (const u of UPGRADES) s[u.id] = u.stat(levels[u.id] || 0);
  return s;
}

export const BOOST_MULT = 1.8;
export const ACCEL = 1.6, DECEL = 1.2, STOP_SPEED = 0.4; // speed easing rates (per second)
export const FUEL_CAN = 2.5; // seconds per can

// Speed the drill settles at, given its stats and the rock at depth d.
export function targetSpeed(st, d, boosting = false) {
  const h = hardnessAt(d);
  return st.motor * (st.bit / (st.bit + h)) * (boosting ? BOOST_MULT : 1);
}

// Spawn rates per metre of shaft (game.js samples these when building the world).
export const fuelCanEvery = d => 28 + d * 0.03;     // metres between cans
export const boulderEvery = d => Math.max(7, 22 - d * 0.006);
export const pocketEvery = d => (d < 150 ? Infinity : Math.max(40, 110 - d * 0.02)); // bedrock pockets

// End-of-run payout.
export function payout(depth, oreCash, best) {
  const depthPay = Math.round(depth * (1 + depth / 2000));
  const record = depth > best ? Math.round((depth - best) * 1) : 0;
  return { depthPay, oreCash: Math.round(oreCash), record, total: depthPay + Math.round(oreCash) + record };
}

const FIRST_MILES = [100, 250, 500, 750, 1000, 1500, 2000, 2500, GOAL];
// Milestones up to depth d: the fixed early ones, then every 1,000m past the Core, forever.
export function milestonesUpTo(d) {
  const out = FIRST_MILES.filter(m => m <= d);
  for (let m = GOAL + 1000; m <= d; m += 1000) out.push(m);
  return out;
}
export const isMilestone = m => FIRST_MILES.includes(m) || (Number.isInteger(m) && m > GOAL && (m - GOAL) % 1000 === 0);
export const nextMilestone = d => (d < GOAL ? FIRST_MILES.find(m => m > d) : GOAL + (Math.floor((d - GOAL) / 1000) + 1) * 1000);
export const milestoneBonus = m => (m === GOAL ? 2500 : Math.round(m * 0.4));
