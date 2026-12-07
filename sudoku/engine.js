// Sudoku engine: seeded generator with a guaranteed unique solution, solver, helpers.
// Grids are 81-char strings / arrays, 0 = empty, row-major.
export function rng(seed) { let s = typeof seed === 'number' ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ROW = (i) => (i / 9) | 0, COL = (i) => i % 9, BOX = (i) => ((ROW(i) / 3) | 0) * 3 + ((COL(i) / 3) | 0);
export const PEERS = Array.from({ length: 81 }, (_, i) => { const s = new Set(); for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j); return [...s]; });

// count solutions up to `limit` (bitmask backtracking with most-constrained cell first)
export function countSolutions(g, limit = 2, out = null) {
  const a = g.slice(); const rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) if (a[i]) { const b = 1 << a[i]; if ((rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & b) return 0; rows[ROW(i)] |= b; cols[COL(i)] |= b; boxes[BOX(i)] |= b; }
  let n = 0;
  const go = () => {
    let best = -1, bm = 0, bc = 10;
    for (let i = 0; i < 81; i++) if (!a[i]) { const m = ~(rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)]) & 0x3FE; let c = 0; for (let x = m; x; x &= x - 1) c++; if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; } }
    if (best < 0) { n++; if (out && n === 1) out.push(...a); return n >= limit; }
    if (!bc) return false;
    for (let d = 1; d <= 9; d++) if (bm & (1 << d)) { const b = 1 << d; a[best] = d; rows[ROW(best)] |= b; cols[COL(best)] |= b; boxes[BOX(best)] |= b;
      if (go()) return true; rows[ROW(best)] &= ~b; cols[COL(best)] &= ~b; boxes[BOX(best)] &= ~b; a[best] = 0; }
    return false;
  };
  go(); return n;
}
export function solve(g) { const out = []; return countSolutions(g, 1, out) ? out : null; }

function fullGrid(r) { const a = new Array(81).fill(0);
  const fill = (i) => { if (i === 81) return true; if (a[i]) return fill(i + 1); const ds = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => r() - 0.5);
    for (const d of ds) if (PEERS[i].every((j) => a[j] !== d)) { a[i] = d; if (fill(i + 1)) return true; } a[i] = 0; return false; };
  fill(0); return a; }

export const LEVELS = { easy: { clues: 40, label: 'Easy' }, medium: { clues: 32, label: 'Medium' }, hard: { clues: 27, label: 'Hard' } };
// generate({seed, level}) -> { puzzle:number[81], solution:number[81] } — same seed + level => same puzzle on every device
export function generate(seed, level = 'medium') {
  const r = rng(seed + ':' + level); const solution = fullGrid(r); const p = solution.slice(); const target = LEVELS[level].clues;
  // remove in symmetric pairs (classic look), keep only removals that leave a unique solution
  const order = [...Array(41).keys()].sort(() => r() - 0.5); let clues = 81;
  for (const i of order) { if (clues <= target) break; const j = 80 - i; const bi = p[i], bj = p[j]; p[i] = 0; p[j] = 0;
    if (countSolutions(p, 2) === 1) clues -= i === j ? 1 : 2; else { p[i] = bi; p[j] = bj; } }
  return { puzzle: p, solution };
}
export const dailySeed = (d = new Date()) => `daily-${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
export const conflicts = (g) => { const bad = new Set(); for (let i = 0; i < 81; i++) if (g[i]) for (const j of PEERS[i]) if (g[j] === g[i]) { bad.add(i); bad.add(j); } return bad; };
