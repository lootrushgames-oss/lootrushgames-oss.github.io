"use strict";
// Baby Deer — spam the button, she gets cuter. Forever.

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAVE = "babydeer.v1";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- progression (polynomial, so it never stalls) ----------
const need = (L) => Math.round(8 + 3 * L + 0.35 * L * L);
const perTap = (L) => 1 + L * 0.3;

const UNLOCKS = {
  1: "Rosy cheeks", 2: "Bigger, sparklier eyes", 3: "An extra eye sparkle", 4: "A happy little smile",
  5: "A tiny pink bow", 6: "Long fluttery lashes", 7: "Heart-shaped spots", 8: "Flowers on her antlers",
  9: "Extra fluffy head", 10: "Floating hearts", 12: "A cozy knitted scarf", 14: "Sparkles everywhere",
  16: "A pastel sky", 18: "A butterfly friend", 20: "A rainbow", 22: "Painted hooves", 23: "Starry eyes",
  26: "A flower crown", 28: "A pearl necklace", 30: "Fairy wings", 32: "A fluffy tutu", 34: "A halo",
  38: "A baby sister", 42: "Heart eyes", 46: "Glitter", 50: "A cloud to stand on",
  55: "Another baby sister", 60: "Triplets!", 70: "The whole family",
};
const SWEET = ["Extra fluffy", "Even softer", "Sparklier", "Cuter than ever", "Rounder cheeks", "Shinier nose", "Bouncier", "Floppier ears"];
const RANKS = [
  [0, "Just a baby deer"], [2, "Cute"], [4, "Very cute"], [6, "Adorable"], [9, "Precious"],
  [12, "Extremely precious"], [16, "Heart-melting"], [20, "Dangerously cute"], [25, "Sweetheart"],
  [30, "Fairy princess"], [36, "Too cute to look at"], [42, "Cuteness overload"],
  [50, "Maximum cute"], [60, "Beyond adorable"], [75, "Cosmic cutie"], [100, "Cutest in the universe"],
  [150, "Cutest in every universe"], [200, "Legendary cutie"], [300, "Cuteness queen"],
  [400, "Cuteness goddess"], [500, "Cuteness empress"], [700, "Queen of all the deer"], [1000, "Infinitely cute"],
];
const BUTTON = [[0, "MAKE CUTER"], [10, "EVEN CUTER"], [20, "CUTER!!"], [30, "MORE CUTE"], [42, "CUTER!!!"], [50, "CUTER!!!!!"], [75, "♡ CUTER ♡"], [150, "∞ CUTER ∞"]];
const lv = (L) => (L + 1).toLocaleString("en");
const pick = (table, L) => { let r = table[0][1]; for (const [l, v] of table) if (L >= l) r = v; return table === RANKS && L >= 1999 ? `${r} ×${Math.floor((L + 1) / 1000)}` : r; };

// ---------- wardrobe items (unlock with levels, she picks what to wear) ----------
const FURS = [["#c98652", "#a5673a", "Caramel"], ["#d9a06b", "#b9804c", "Honey"], ["#e0a890", "#c08670", "Rose gold"], ["#c9a0c8", "#a77fa6", "Lilac"],
  ["#e8c9a0", "#c9a77c", "Vanilla"], ["#f0b8c8", "#d496a8", "Strawberry"], ["#b98a6a", "#946850", "Cocoa"], ["#a8c0e8", "#8aa2cc", "Blueberry"],
  ["#a8dcc8", "#86bba8", "Mint"], ["#e8b45a", "#c8943c", "Golden"]];
const BOWS = [["#ff5c93", "Pink"], ["#b67cff", "Lilac"], ["#3fcf9e", "Mint"], ["#5aaeff", "Sky blue"], ["#ff9a5c", "Peach"], ["#f2b632", "Gold"],
  ["#ff4d6d", "Cherry"], ["#ff8fd8", "Bubblegum"], ["#ffffff", "Snow white"], ["#c9a8ff", "Lavender"], ["#ff7a6b", "Coral"], ["#2ec4c4", "Teal"]];
const SCARVES = [["#6cc7bd", "Mint"], ["#ff8fb5", "Pink"], ["#b79cff", "Lavender"], ["#ffd86b", "Butter yellow"], ["#7cc4ff", "Sky blue"],
  ["#ff8a7a", "Coral"], ["#fff5f8", "Cloud white"], ["#d9457a", "Berry"], ["#ffb38a", "Peach"], ["#c69cf0", "Lilac"]];
const TUTUS = [["#ffb3cb", "Pink"], ["#d7b8ff", "Lilac"], ["#b5f0d8", "Mint"], ["#ffd0b0", "Peach"], ["#bfe0ff", "Baby blue"],
  ["#fff0a8", "Lemon"], ["#ffffff", "Snow white"], ["#ffb0a0", "Coral"], ["#e0c8ff", "Lavender"], ["#ff9fc0", "Rose"]];
const SKIES = [["#fff3e8", "#ffe3ea", "Meadow"], ["#f6e6ff", "#ffd9ea", "Pastel"], ["#1b1240", "#5b2a86", "Starry night", 1], ["#dff1ff", "#ffd1ec", "Cotton candy"],
  ["#efe4ff", "#d9c4ff", "Lavender dream"], ["#ffe9ef", "#ffc4d6", "Strawberry milk"], ["#e3fff4", "#ffe0ef", "Mint sorbet"],
  ["#ffe2c4", "#ff9fbf", "Sunset"], ["#20214a", "#8b5fbf", "Moonlight", 1], ["#fff8d6", "#ffd6f0", "Lemonade"]];
const ITEMS = [
  { key: "fur", label: "Fur", list: FURS, at: (i) => (i ? 10 + 9 * i : 0) },
  { key: "bow", label: "Bow", list: BOWS, at: (i) => 5 + 6 * i },
  { key: "scarf", label: "Scarf", list: SCARVES, at: (i) => 12 + 7 * i },
  { key: "tutu", label: "Tutu", list: TUTUS, at: (i) => 32 + 6 * i },
  { key: "sky", label: "Sky", list: SKIES, at: (i) => (i === 0 ? 0 : i === 1 ? 16 : 50 + 10 * (i - 2)) },
];
const colorOf = (it, i) => (it.key === "fur" ? it.list[i][0] : it.list[i][0]);
const nameOf = (it, i) => it.list[i][it.key === "fur" || it.key === "sky" ? 2 : 1];
function look(eq, L) {
  const g = (k, n) => { const it = ITEMS[n]; let i = eq && Number.isInteger(eq[n]) ? eq[n] : 0; if (i < 0 || i >= it.list.length || L < it.at(i)) i = 0; return i; };
  const f = FURS[g("fur", 0)], s = SKIES[g("sky", 4)];
  return { fur: f[0], furD: f[1], bow: BOWS[g("bow", 1)][0], scarf: SCARVES[g("scarf", 2)][0], tutu: TUTUS[g("tutu", 3)][0], sky: s };
}
function levelNews(L) {
  const out = [];
  if (UNLOCKS[L]) out.push(UNLOCKS[L]);
  out.push(...endlessNews(L));
  ITEMS.forEach((it, n) => it.list.forEach((_, i) => {
    if (i === 0 || it.at(i) !== L || (it.key === "sky" && i === 1)) return;
    out.push(`New ${it.label.toLowerCase()}: ${nameOf(it, i).toLowerCase()}`);
  }));
  return out;
}
// ---------- endless cuteness: from level 81 every level changes one of these, forever ----------
const ENDLESS_AT = 80;
const SLOTS = [
  { label: "hat", opts: ["flower crown", "princess tiara", "strawberry beret", "bunny-ear headband", "sun hat", "cupcake hat", "star clips", "heart headband"] },
  { label: "toy", opts: ["heart balloon", "star wand", "swirly lollipop", "teddy bear", "cupcake", "bubbles", "bunch of balloons", "flower bouquet"] },
  { label: "pet", opts: ["bunny", "kitten", "chick", "hamster", "puppy", "lamb", "baby fox"] },
  { label: "glasses", opts: ["none", "heart glasses", "star glasses", "round glasses", "sparkly shades"] },
  { label: "face stickers", opts: ["hearts", "stars", "freckles", "rainbows", "gems", "flowers"] },
  { label: "glow", opts: ["pink", "golden", "lilac", "mint", "sky blue", "peach", "rose", "starlight"] },
  { label: "scenery", opts: ["none", "fairy castle", "big moon", "giant mushrooms", "candy trees", "hot air balloons", "cupcake tower"] },
];
const AURA = ["#ff8fd0", "#ffd84d", "#c49cff", "#7fe8c8", "#8ec9ff", "#ffb08a", "#ff6f9f", "#ffffff"];
const TIER_EVERY = 56;
function endless(L) {
  if (L < ENDLESS_AT) return null;
  const k = L - ENDLESS_AT;
  const o = SLOTS.map((sl, i) => (k < i ? 0 : Math.floor((k - i) / SLOTS.length) + 1) % sl.opts.length);
  return { hat: o[0], toy: o[1], pet: o[2], glasses: o[3], cheek: o[4], aura: o[5], prop: o[6], tier: Math.floor(k / TIER_EVERY) };
}
function endlessNews(L) {
  if (L < ENDLESS_AT) return [];
  const k = L - ENDLESS_AT, out = [];
  if (k === 0) return ["Endless cuteness unlocked: hats, toys, pets and more"];
  if (k % TIER_EVERY === 0) out.push(`Sparkle tier ${k / TIER_EVERY}`);
  const i = k % SLOTS.length, sl = SLOTS[i], name = sl.opts[endless(L)[["hat", "toy", "pet", "glasses", "cheek", "aura", "prop"][i]]];
  out.push(name === "none" ? (i === 3 ? "Glasses off" : "Clear skies") : `New ${sl.label}: ${name}`);
  return out;
}
function nextUnlock(L) {
  for (let l = L + 1; l < L + 400; l++) { const n = levelNews(l); if (n.length) return `${n[0].toLowerCase()} (level ${lv(l)})`; }
  return "even more cuteness";
}

// ---------- state ----------
let st = { level: 0, prog: 0, awws: 0, sfx: true, music: true, name: "", eq: null, friends: [], id: "", newWardrobe: false };
try { const s = JSON.parse(localStorage.getItem(SAVE) || "{}"); if ("muted" in s) { s.sfx = !s.muted; delete s.muted; } Object.assign(st, s); } catch {}
const randStr = (n, chars) => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map((x) => chars[x % chars.length]).join(""); };
if (!/^[a-z0-9]{6,16}$/.test(st.id || "")) st.id = randStr(10, "abcdefghijklmnopqrstuvwxyz0123456789");
if (!/^[A-Za-z0-9]{16,48}$/.test(st.key || "")) st.key = randStr(24, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
if (!Array.isArray(st.friends)) st.friends = [];
if (!Array.isArray(st.eq) || st.eq.length !== ITEMS.length) st.eq = ITEMS.map((it) => { let b = 0; it.list.forEach((_, i) => { if (st.level >= it.at(i)) b = i; }); return b; });
let saveTimer = 0, preview = false, syncDirty = true;
const save = () => { if (preview) return; syncDirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(() => localStorage.setItem(SAVE, JSON.stringify(st)), 300); };

// ---------- SVG drawing ----------
const NOW = () => performance.now() / 1000;
const ph = (dur, off = 0) => `animation-duration:${dur}s;animation-delay:${-((NOW() + off) % dur).toFixed(3)}s`;
const HEART = "M0 .35C-.1 .25-.5 .05-.5-.2-.5-.45-.15-.55 0-.3 .15-.55 .5-.45 .5-.2 .5 .05 .1 .25 0 .35Z";
const STAR = "M0-1Q.15-.15 1 0 .15 .15 0 1-.15 .15-1 0-.15-.15 0-1Z";
const heart = (x, y, s, fill) => `<path d="${HEART}" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
const star = (x, y, s, fill) => `<path d="${STAR}" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
function flower(x, y, r, petal, mid = "#ffd84d") {
  let s = "";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    s += `<circle cx="${(x + Math.cos(a) * r).toFixed(1)}" cy="${(y + Math.sin(a) * r).toFixed(1)}" r="${(r * 0.75).toFixed(1)}" fill="${petal}"/>`;
  }
  return s + `<circle cx="${x}" cy="${y}" r="${(r * 0.6).toFixed(1)}" fill="${mid}"/>`;
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const CREAM = "#fbe8d3", INK = "#3a2219", PINK = "#ff9bb8";
let nose = null; // main deer's nose in SVG units, for boops

function deerSVG(c, p, mini = false, happy = false, extras = !mini, realL = Math.floor(c)) {
  const L = Math.floor(c), X = extras ? endless(realL) : null;
  const t = clamp(c / 45, 0, 1), te = 1 - (1 - t) * (1 - t);
  const legLen = 55 * (1 - 0.45 * te), legW = 16 + 7 * te;
  const bRx = 72 * (1 - 0.2 * te), bRy = 52 * (1 - 0.15 * te);
  const bx = 200, by = 368 - legLen - bRy * 0.55;
  const R = 78 + 36 * te, hx = 200, hy = by - bRy * 0.55 - R * 0.72;
  const hoof = L >= 22 ? "#ff6f9f" : INK;
  let s = "";

  if (L >= 30) {
    const wy = by - bRy * 0.4;
    const wing = (dir) => {
      const x0 = bx + dir * bRx * 0.5;
      const f = `<ellipse cx="${x0 + dir * 50}" cy="${wy - 26}" rx="58" ry="34" fill="#e6d4ff" opacity=".85" stroke="#fff" stroke-width="4" transform="rotate(${dir * -28} ${x0 + dir * 50} ${wy - 26})"/>` +
        `<ellipse cx="${x0 + dir * 40}" cy="${wy + 14}" rx="36" ry="22" fill="#ffd6ec" opacity=".85" stroke="#fff" stroke-width="4" transform="rotate(${dir * 24} ${x0 + dir * 40} ${wy + 14})"/>` +
        star(x0 + dir * 62, wy - 32, 6, "#fff");
      return `<g class="${dir < 0 ? "flapL" : "flapR"}" style="${ph(0.6)}">${f}</g>`;
    };
    s += wing(-1) + wing(1);
  }

  const leg = (x, top, len, col) =>
    `<rect x="${x - legW / 2}" y="${top}" width="${legW}" height="${len}" rx="${legW / 2}" fill="${col}"/>` +
    `<rect x="${x - legW / 2}" y="${top + len - 11}" width="${legW}" height="11" rx="5" fill="${hoof}"/>`;
  s += leg(bx - bRx * 0.62, by, 364 - by, p.furD) + leg(bx + bRx * 0.62, by, 364 - by, p.furD);
  s += `<ellipse cx="${bx}" cy="${by}" rx="${bRx}" ry="${bRy}" fill="${p.fur}"/>`;
  const spots = [[-0.62, -0.2, 7], [-0.42, -0.5, 6], [-0.78, 0.15, 5], [0.62, -0.2, 7], [0.42, -0.5, 6], [0.78, 0.15, 5]];
  for (const [dx, dy, r] of spots) {
    const x = bx + dx * bRx, y = by + dy * bRy;
    s += L >= 7 ? heart(x, y, r * 2.6, "#fff6ee") : `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6ee"/>`;
  }
  s += `<ellipse cx="${bx}" cy="${by + 6}" rx="${bRx * 0.42}" ry="${bRy * 0.7}" fill="${CREAM}"/>`;
  const fl = by + bRy * 0.3;
  s += leg(bx - bRx * 0.28, fl, 368 - fl, p.fur) + leg(bx + bRx * 0.28, fl, 368 - fl, p.fur);

  if (L >= 32) {
    const ty = by + bRy * 0.32;
    for (let row = 0; row < 2; row++) for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (i / 8), x = bx - Math.cos(a) * bRx * (1.05 - row * 0.1), y = ty + Math.sin(a) * 10 + row * 9;
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${15 - row * 3}" fill="${p.tutu}" opacity="${row ? 1 : 0.8}"/>`;
    }
    s += `<rect x="${bx - bRx * 0.95}" y="${ty - 8}" width="${bRx * 1.9}" height="10" rx="5" fill="#fff" opacity=".7"/>`;
  }

  const sy = hy + R * 0.78;
  if (L >= 12) {
    const w = R * 0.62;
    s += `<rect x="${hx + w * 0.25}" y="${sy + 6}" width="22" height="${46 + 10 * te}" rx="8" fill="${p.scarf}" transform="rotate(-8 ${hx + w * 0.25} ${sy})"/>`;
    s += `<rect x="${hx - w}" y="${sy - 4}" width="${w * 2}" height="28" rx="14" fill="${p.scarf}"/>`;
    for (let i = -2; i <= 2; i++) s += `<rect x="${hx + i * w * 0.38 - 4}" y="${sy - 4}" width="8" height="28" fill="#fff" opacity=".55"/>`;
  }
  if (L >= 28) {
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (i / 10), x = hx - Math.cos(a) * R * 0.5, y = sy + 26 + Math.sin(a) * 16;
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#fffaf4" stroke="#f0d8e0" stroke-width="1.5"/>`;
    }
    s += heart(hx, sy + 48, 16, p.bow);
  }

  const earA = 26 - 16 * te, eRx = R * 0.5 * (1 + 0.22 * te), eRy = R * 0.25;
  for (const d of [-1, 1]) {
    const ex = hx + d * R * 0.9, ey = hy - R * 0.32;
    s += `<g class="${d < 0 ? "earL" : "earR"}" style="${ph(3, d)}"><g transform="rotate(${d * -earA} ${ex} ${ey})">` +
      `<ellipse cx="${ex}" cy="${ey}" rx="${eRx}" ry="${eRy}" fill="${p.fur}"/>` +
      `<ellipse cx="${ex + d * 4}" cy="${ey}" rx="${eRx * 0.68}" ry="${eRy * 0.6}" fill="${PINK}"/></g></g>`;
  }
  for (const d of [-1, 1]) {
    const ax = hx + d * R * 0.34, ay = hy - R * 0.86;
    s += `<ellipse cx="${ax}" cy="${ay}" rx="8" ry="11" fill="#e3b583"/>`;
    if (L >= 8) s += flower(ax, ay - 8, 7 + 3 * te, d < 0 ? "#ffd0e0" : "#fff");
  }

  s += `<ellipse cx="${hx}" cy="${hy}" rx="${R * 1.04}" ry="${R * 0.96}" fill="${p.fur}"/>`;
  s += `<path d="M${hx - 14} ${hy - R * 0.9} q14 -22 28 0 q-14 -8 -28 0Z" fill="${p.fur}"/>`;
  s += `<ellipse cx="${hx}" cy="${hy + R * 0.52}" rx="${R * 0.36}" ry="${R * 0.27}" fill="${CREAM}"/>`;
  s += `<ellipse cx="${hx}" cy="${hy - R * 0.62}" rx="${R * 0.1}" ry="${R * 0.07}" fill="#fff6ee" opacity=".8"/>`;

  const er = R * (0.17 + 0.13 * te), eyY = hy + R * 0.06;
  const blush = happy ? 0.95 : clamp((c - 1) / 4, 0, 0.85);
  for (const d of [-1, 1]) {
    const ex = hx + d * R * (0.42 + 0.02 * te);
    if (blush > 0) {
      s += `<ellipse cx="${ex + d * er * 0.35}" cy="${eyY + er * 1.35}" rx="${R * 0.15}" ry="${R * 0.085}" fill="#ff7aa5" opacity="${blush.toFixed(2)}"/>`;
      if (L >= 15) for (let i = 0; i < 3; i++) s += `<path d="M${ex + d * er * 0.35 - 10 + i * 8} ${eyY + er * 1.45} l5 -7" stroke="#ff5c93" stroke-width="2.5" stroke-linecap="round"/>`;
    }
    if (happy) { s += `<path d="M${ex - er * 0.75} ${eyY + er * 0.2} q${er * 0.75} ${-er * 1.3} ${er * 1.5} 0" fill="none" stroke="${INK}" stroke-width="${4 + te * 2}" stroke-linecap="round"/>`; continue; }
    let e = `<ellipse cx="${ex}" cy="${eyY}" rx="${er * 0.9}" ry="${er * 1.05}" fill="${INK}"/>`;
    e += `<ellipse cx="${ex}" cy="${eyY + er * 0.45}" rx="${er * 0.66}" ry="${er * 0.45}" fill="${L >= 42 ? "#ff5c93" : "#7a4630"}" opacity=".75"/>`;
    const hx1 = ex - d * er * 0.05 - er * 0.28, hy1 = eyY - er * 0.38;
    if (L >= 42) e += heart(hx1, hy1, er * 0.75, "#fff");
    else if (L >= 23) e += star(hx1, hy1, er * 0.42, "#fff");
    else e += `<circle cx="${hx1}" cy="${hy1}" r="${er * 0.32}" fill="#fff"/>`;
    e += `<circle cx="${ex + er * 0.32}" cy="${eyY + er * 0.36}" r="${er * 0.14}" fill="#fff"/>`;
    if (L >= 3) e += `<circle cx="${ex + er * 0.3}" cy="${eyY - er * 0.5}" r="${er * 0.08}" fill="#fff"/>`;
    if (L >= 6) for (let i = 0; i < 3; i++) {
      const a = -0.9 - i * 0.35, x1 = ex + d * Math.cos(a) * er * 0.95, y1 = eyY + Math.sin(a) * er * 1.05;
      s += `<path d="M${x1} ${y1} l${d * (7 + i)} ${-6 + i * 2}" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
    }
    s += `<g class="blink" style="${ph(4.2, d * 0.02)}">${e}</g>`;
  }
  if (X) s += faceExtras(X, hx, eyY, er, R, te);
  const nr = R * 0.1 * (1 - 0.35 * te), ny = hy + R * 0.38;
  if (!mini) nose = { x: hx, y: ny, r: Math.max(R * 0.2, 22) };
  s += `<ellipse cx="${hx}" cy="${ny}" rx="${nr * 1.25}" ry="${nr}" fill="${INK}"/><ellipse cx="${hx - nr * 0.4}" cy="${ny - nr * 0.35}" rx="${nr * 0.4}" ry="${nr * 0.25}" fill="#fff" opacity=".7"/>`;
  const my = ny + nr + 6;
  if (happy) s += `<path d="M${hx - 11} ${my - 2} q11 18 22 0Z" fill="#ff6f9f" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  else if (L >= 4) s += `<path d="M${hx - 13} ${my} q6.5 9 13 0 q6.5 9 13 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;
  else s += `<path d="M${hx - 9} ${my} q9 ${4 + c * 1.5} 18 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;

  if (L >= 5) {
    const x = hx + R * 0.62, y = hy - R * 0.68;
    s += `<g transform="rotate(18 ${x} ${y})"><path d="M${x} ${y} l-22 -13 v26Z" fill="${p.bow}" stroke="${p.bow}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M${x} ${y} l22 -13 v26Z" fill="${p.bow}" stroke="${p.bow}" stroke-width="6" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="7" fill="#fff" opacity=".45"/></g>`;
  }
  if (X && X.hat > 0) s += hatSVG(X.hat, hx, hy, R);
  else if (L >= 26) {
    const cols = ["#ff86b0", "#fff", "#ffd84d", "#c9a8ff"];
    for (let i = 0; i < 7; i++) {
      const a = (-55 + i * 18.3) * Math.PI / 180;
      s += flower(hx + Math.sin(a) * R * 0.98, hy - Math.cos(a) * R * 0.9, 7, cols[i % 4], i % 4 === 2 ? "#ff86b0" : "#ffd84d");
    }
  }
  if (L >= 34) s += `<g class="halo" style="${ph(2.6)}"><ellipse cx="${hx}" cy="${hy - R - 22}" rx="${R * 0.55}" ry="${R * 0.13}" fill="none" stroke="#ffd84d" stroke-width="8"/>` +
    `<ellipse cx="${hx}" cy="${hy - R - 22}" rx="${R * 0.55}" ry="${R * 0.13}" fill="none" stroke="#fff6b0" stroke-width="3"/></g>`;

  if (X && X.tier > 0) {
    const n = Math.min(X.tier, 16); let o = "";
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o += star((hx + Math.cos(a) * R * 1.32).toFixed(1), (hy + Math.sin(a) * R * 1.25).toFixed(1), 7 + (i % 3) * 2, i % 2 ? "#ffd84d" : "#fff"); }
    s += `<g class="spin" style="${ph(40)}">${o}</g>`;
  }
  const glow = L >= 50 && !mini ? ` filter="url(#glow)"` : "";
  return `<g class="bob" style="${ph(2.4, mini ? 0.7 : 0)}"${glow}>${s}</g>`;
}

function faceExtras(X, hx, eyY, er, R, te) {
  let s = "";
  for (const d of [-1, 1]) {
    const cx = hx + d * R * (0.42 + 0.02 * te) + d * er * 0.35, cy = eyY + er * 1.35;
    if (X.cheek === 0) s += heart(cx + d * 10, cy - 2, 12, "#ff5c93");
    else if (X.cheek === 1) s += star(cx + d * 10, cy - 4, 7, "#ffd84d") + star(cx + d * 2, cy + 6, 4, "#fff");
    else if (X.cheek === 2) for (const [dx, dy] of [[-6, 0], [2, -4], [6, 4], [-1, 6]]) s += `<circle cx="${cx + dx}" cy="${cy + dy}" r="2.2" fill="#b0694a"/>`;
    else if (X.cheek === 3) ["#ff8a8a", "#ffd27a", "#8ec9ff"].forEach((col, i) => { const r = 10 - i * 3; s += `<path d="M${cx - r} ${cy + 4} a${r} ${r} 0 0 1 ${2 * r} 0" fill="none" stroke="${col}" stroke-width="3"/>`; });
    else if (X.cheek === 4) s += `<path d="M${cx} ${cy - 8} l6 7 -6 7 -6 -7Z" fill="#9fe3ff" stroke="#fff" stroke-width="1.5"/>`;
    else s += flower(cx + d * 6, cy, 4, "#fff", "#ff86b0");
  }
  if (X.glasses > 0) {
    const col = ["", "#ff5c93", "#ffb72e", "#b67cff", "#ff5c93"][X.glasses];
    let f = "";
    for (const d of [-1, 1]) {
      const ex = hx + d * R * (0.42 + 0.02 * te), k = er * 1.35;
      if (X.glasses === 1) f += `<path d="${HEART}" transform="translate(${ex} ${eyY + k * 0.1}) scale(${k * 2.3})" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="${3 / (k * 2.3)}"/>`;
      else if (X.glasses === 2) f += `<path d="${STAR}" transform="translate(${ex} ${eyY}) scale(${k * 1.35})" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="${3 / (k * 1.35)}"/>`;
      else if (X.glasses === 3) f += `<circle cx="${ex}" cy="${eyY}" r="${k}" fill="#fff" fill-opacity=".15" stroke="${col}" stroke-width="4"/>`;
      else f += `<rect x="${ex - k}" y="${eyY - k * 0.75}" width="${k * 2}" height="${k * 1.5}" rx="${k * 0.6}" fill="${col}" fill-opacity=".35" stroke="${col}" stroke-width="4"/>` + star(ex + k * 0.45, eyY - k * 0.3, 6, "#fff");
    }
    f += `<path d="M${hx - R * 0.12} ${eyY - er * 0.3} q${R * 0.12} ${-10} ${R * 0.24} 0" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round"/>`;
    s += f;
  }
  return s;
}
function hatSVG(h, hx, hy, R) {
  const top = hy - R * 0.92;
  if (h === 1) { // tiara
    const w = R * 0.55;
    return `<path d="M${hx - w} ${top + 10} L${hx - w * 0.75} ${top - 14} L${hx - w * 0.4} ${top + 2} L${hx} ${top - 26} L${hx + w * 0.4} ${top + 2} L${hx + w * 0.75} ${top - 14} L${hx + w} ${top + 10} Z" fill="#ffd84d" stroke="#f2b632" stroke-width="3" stroke-linejoin="round"/>` +
      `<circle cx="${hx}" cy="${top - 8}" r="6" fill="#ff5c93"/><circle cx="${hx - w * 0.72}" cy="${top}" r="4" fill="#9fe3ff"/><circle cx="${hx + w * 0.72}" cy="${top}" r="4" fill="#9fe3ff"/>`;
  }
  if (h === 2) { // strawberry beret
    let seeds = ""; for (let i = 0; i < 8; i++) seeds += `<ellipse cx="${hx - R * 0.42 + (i % 4) * R * 0.18 + (i > 3 ? 12 : 0)}" cy="${top - 4 + (i > 3 ? 10 : 0)}" rx="2" ry="3" fill="#ffe08a"/>`;
    return `<ellipse cx="${hx - R * 0.12}" cy="${top + 2}" rx="${R * 0.62}" ry="${R * 0.24}" fill="#ff4d6d" transform="rotate(-10 ${hx} ${top})"/>${seeds}` +
      `<path d="M${hx - R * 0.1} ${top - R * 0.2} l-10 -8 l12 2 l4 -10 l4 10 l12 -2 l-10 8Z" fill="#4cc38a"/>`;
  }
  if (h === 3) { // bunny-ear headband
    let e = ""; for (const d of [-1, 1]) e += `<g transform="rotate(${d * 12} ${hx + d * R * 0.28} ${top})"><ellipse cx="${hx + d * R * 0.28}" cy="${top - R * 0.38}" rx="${R * 0.14}" ry="${R * 0.42}" fill="#fff" stroke="#f3d3df" stroke-width="2"/><ellipse cx="${hx + d * R * 0.28}" cy="${top - R * 0.36}" rx="${R * 0.07}" ry="${R * 0.3}" fill="#ffb3cb"/></g>`;
    return e + `<path d="M${hx - R * 0.7} ${top + R * 0.2} Q${hx} ${top - R * 0.2} ${hx + R * 0.7} ${top + R * 0.2}" fill="none" stroke="#ff86b0" stroke-width="8" stroke-linecap="round"/>`;
  }
  if (h === 4) { // sun hat
    return `<ellipse cx="${hx}" cy="${top + 8}" rx="${R * 1.0}" ry="${R * 0.2}" fill="#ffe9b0" stroke="#f0cf80" stroke-width="3"/>` +
      `<path d="M${hx - R * 0.48} ${top + 6} Q${hx - R * 0.45} ${top - R * 0.42} ${hx} ${top - R * 0.44} Q${hx + R * 0.45} ${top - R * 0.42} ${hx + R * 0.48} ${top + 6}Z" fill="#ffe9b0" stroke="#f0cf80" stroke-width="3"/>` +
      `<rect x="${hx - R * 0.48}" y="${top - 8}" width="${R * 0.96}" height="12" fill="#ff86b0"/>` + flower(hx + R * 0.36, top - 3, 7, "#fff", "#ffd84d");
  }
  if (h === 5) { // cupcake hat
    const y = top - 6;
    return `<path d="M${hx - 26} ${y} L${hx + 26} ${y} L${hx + 18} ${y + 26} L${hx - 18} ${y + 26}Z" fill="#8ec9ff"/>` +
      [[-18, -4], [0, -10], [18, -4], [-8, -20], [10, -20]].map(([dx, dy]) => `<circle cx="${hx + dx}" cy="${y + dy}" r="13" fill="#ffd1e3"/>`).join("") +
      `<circle cx="${hx + 2}" cy="${y - 36}" r="8" fill="#ff4d6d"/><path d="M${hx + 2} ${y - 43} q4 -8 10 -8" stroke="#4cc38a" stroke-width="3" fill="none"/>` +
      [[-12, -6, "#ff8a8a"], [8, -14, "#8ee6a0"], [14, -2, "#ffd27a"], [-2, -22, "#c49cff"]].map(([dx, dy, c]) => `<rect x="${hx + dx}" y="${y + dy}" width="6" height="2.5" rx="1" fill="${c}"/>`).join("");
  }
  if (h === 6) return star(hx - R * 0.5, hy - R * 0.62, 14, "#ffd84d") + star(hx - R * 0.3, hy - R * 0.78, 9, "#fff6b0") + star(hx + R * 0.15, hy - R * 0.85, 10, "#ffd84d");
  // heart headband
  return `<path d="M${hx - R * 0.8} ${top + R * 0.3} Q${hx} ${top - R * 0.2} ${hx + R * 0.8} ${top + R * 0.3}" fill="none" stroke="#ff5c93" stroke-width="9" stroke-linecap="round"/>` + heart(hx, top - 8, 44, "#ff5c93") + `<ellipse cx="${hx - 8}" cy="${top - 14}" rx="4" ry="3" fill="#fff" opacity=".7"/>`;
}
function toySVG(t, bx, by) {
  const x = 78, y = 170;
  if (t === 0) return `<path d="M${bx - 40} ${by} Q${x + 30} ${y + 120} ${x} ${y + 30}" fill="none" stroke="#c8a2b8" stroke-width="2"/>${heart(x, y, 64, "#ff5c93")}<ellipse cx="${x - 10}" cy="${y - 12}" rx="6" ry="4" fill="#fff" opacity=".6"/>`;
  if (t === 6) return ["#ff5c93", "#c49cff", "#8ec9ff", "#ffd84d"].map((c, i) => { const px = x - 22 + i * 16, py = y - 4 + (i % 2) * 18; return `<path d="M${bx - 40} ${by} Q${px + 10} ${py + 120} ${px} ${py + 20}" fill="none" stroke="#c8a2b8" stroke-width="1.5"/><ellipse cx="${px}" cy="${py}" rx="15" ry="18" fill="${c}"/>`; }).join("");
  let s = "";
  if (t === 1) s = `<rect x="${x - 3}" y="${y}" width="6" height="70" rx="3" fill="#c49cff" transform="rotate(-20 ${x} ${y + 35})"/>` + star(x - 12, y - 4, 22, "#ffd84d");
  else if (t === 2) s = `<rect x="${x - 3}" y="${y + 10}" width="6" height="70" rx="3" fill="#fff" stroke="#f0d8e0"/><circle cx="${x}" cy="${y}" r="26" fill="#ff86b0"/><path d="M${x} ${y} m-18 0 a18 18 0 1 1 18 18 a12 12 0 1 1 -12 -12 a6 6 0 1 1 6 6" fill="none" stroke="#fff" stroke-width="4"/>`;
  else if (t === 3) s = `<circle cx="${x}" cy="${y + 40}" r="24" fill="#d9a06b"/><circle cx="${x}" cy="${y}" r="20" fill="#d9a06b"/><circle cx="${x - 15}" cy="${y - 15}" r="8" fill="#d9a06b"/><circle cx="${x + 15}" cy="${y - 15}" r="8" fill="#d9a06b"/><ellipse cx="${x}" cy="${y + 6}" rx="8" ry="6" fill="#f3d6b0"/><circle cx="${x - 7}" cy="${y - 3}" r="2.5" fill="${INK}"/><circle cx="${x + 7}" cy="${y - 3}" r="2.5" fill="${INK}"/><circle cx="${x}" cy="${y + 4}" r="2.5" fill="${INK}"/>` + heart(x, y + 42, 18, "#ff5c93");
  else if (t === 4) s = `<path d="M${x - 24} ${y + 10} L${x + 24} ${y + 10} L${x + 17} ${y + 42} L${x - 17} ${y + 42}Z" fill="#ffd27a"/>` + [[-14, 4], [0, -2], [14, 4], [-6, -12], [8, -12]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r="12" fill="#c9a8ff"/>`).join("") + `<circle cx="${x + 1}" cy="${y - 26}" r="7" fill="#ff4d6d"/>`;
  else if (t === 5) s = `<rect x="${x - 2}" y="${y + 20}" width="4" height="50" rx="2" fill="#ff86b0"/><circle cx="${x}" cy="${y + 12}" r="11" fill="none" stroke="#ff86b0" stroke-width="4"/>` + [[-30, -30, 14], [12, -48, 10], [26, -16, 8], [-8, -70, 7]].map(([dx, dy, r]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${r}" fill="#dff4ff" fill-opacity=".5" stroke="#9fd8ff" stroke-width="2"/><circle cx="${x + dx - r * 0.35}" cy="${y + dy - r * 0.35}" r="${r * 0.2}" fill="#fff"/>`).join("");
  else s = `<path d="M${x} ${y + 70} L${x - 14} ${y + 10} L${x + 14} ${y + 10}Z" fill="#8ee6a0"/>` + [[-14, 0, "#ff86b0"], [12, -2, "#fff"], [0, -14, "#ffd84d"], [-6, 10, "#c49cff"], [10, 12, "#ff86b0"]].map(([dx, dy, c]) => flower(x + dx, y + dy, 6, c)).join("") + `<path d="M${x - 12} ${y + 34} l24 0" stroke="#ff5c93" stroke-width="5"/>`;
  return `<g class="halo" style="${ph(3.2, 1)}">${s}</g>`;
}
function petSVG(t, x, y) {
  const col = ["#fff", "#ffcf9e", "#ffe066", "#f0c08a", "#e8c39e", "#fff", "#ff9a5c"][t];
  const ear = col === "#fff" ? "#ffd1df" : "#fff0e0";
  let ears = "";
  if (t === 0) ears = `<ellipse cx="${x - 8}" cy="${y - 44}" rx="6" ry="16" fill="${col}" stroke="#f0dde4" stroke-width="1.5"/><ellipse cx="${x + 8}" cy="${y - 44}" rx="6" ry="16" fill="${col}" stroke="#f0dde4" stroke-width="1.5"/><ellipse cx="${x - 8}" cy="${y - 44}" rx="3" ry="10" fill="${ear}"/><ellipse cx="${x + 8}" cy="${y - 44}" rx="3" ry="10" fill="${ear}"/>`;
  else if (t === 1 || t === 6) ears = `<path d="M${x - 18} ${y - 30} l4 -18 l12 10Z M${x + 18} ${y - 30} l-4 -18 l-12 10Z" fill="${col}"/>${t === 6 ? `<path d="M${x - 15} ${y - 34} l3 -9 l6 5Z M${x + 15} ${y - 34} l-3 -9 l-6 5Z" fill="#fff"/>` : ""}`;
  else if (t === 2) ears = `<path d="M${x - 3} ${y - 44} q3 -10 6 0" fill="${col}" stroke="#e8c840" stroke-width="2"/>`;
  else if (t === 3) ears = `<circle cx="${x - 14}" cy="${y - 36}" r="6" fill="${col}"/><circle cx="${x + 14}" cy="${y - 36}" r="6" fill="${col}"/>`;
  else if (t === 4) ears = `<ellipse cx="${x - 19}" cy="${y - 24}" rx="7" ry="13" fill="#b9804c" transform="rotate(20 ${x - 19} ${y - 24})"/><ellipse cx="${x + 19}" cy="${y - 24}" rx="7" ry="13" fill="#b9804c" transform="rotate(-20 ${x + 19} ${y - 24})"/>`;
  else ears = [[-12, -36], [0, -40], [12, -36]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r="8" fill="#f6f0ea"/>`).join("");
  const face = `<circle cx="${x - 7}" cy="${y - 24}" r="3.2" fill="${INK}"/><circle cx="${x + 7}" cy="${y - 24}" r="3.2" fill="${INK}"/><circle cx="${x - 6}" cy="${y - 25}" r="1.1" fill="#fff"/><circle cx="${x + 8}" cy="${y - 25}" r="1.1" fill="#fff"/>` +
    (t === 2 ? `<path d="M${x - 4} ${y - 19} l4 4 l4 -4Z" fill="#ff9a3c"/>` : `<ellipse cx="${x}" cy="${y - 18}" rx="2.5" ry="2" fill="#ff7aa5"/>`) +
    `<ellipse cx="${x - 13}" cy="${y - 17}" rx="4" ry="2.5" fill="#ff7aa5" opacity=".6"/><ellipse cx="${x + 13}" cy="${y - 17}" rx="4" ry="2.5" fill="#ff7aa5" opacity=".6"/>`;
  return `<g class="bob" style="${ph(1.8, 0.4)}"><ellipse cx="${x}" cy="${y - 6}" rx="20" ry="16" fill="${col}"/>${ears}<circle cx="${x}" cy="${y - 25}" r="18" fill="${col}"/>${face}</g>`;
}
function propSVG(pr) {
  if (pr === 1) return `<g opacity=".9"><rect x="292" y="210" width="70" height="120" fill="#ffd1e3"/><rect x="276" y="180" width="26" height="150" fill="#ffc0d8"/><rect x="352" y="180" width="26" height="150" fill="#ffc0d8"/>` +
    `<path d="M272 182 l17 -36 l17 36Z M348 182 l17 -36 l17 36Z" fill="#c49cff"/><path d="M305 212 l22 -40 l22 40Z" fill="#c49cff"/><path d="M314 330 v-34 a13 13 0 0 1 26 0 v34Z" fill="#ff86b0"/>` +
    `<rect x="284" y="210" width="10" height="14" rx="5" fill="#fff"/><rect x="360" y="210" width="10" height="14" rx="5" fill="#fff"/></g>`;
  if (pr === 2) return `<circle cx="80" cy="80" r="52" fill="#fff6d0"/><circle cx="64" cy="66" r="9" fill="#f3e2a8"/><circle cx="96" cy="96" r="12" fill="#f3e2a8"/><circle cx="96" cy="60" r="5" fill="#f3e2a8"/><path d="M58 96 q8 8 16 0" stroke="#e0c478" stroke-width="3" fill="none"/>`;
  if (pr === 3) return [[60, 300, 1], [345, 290, 1.3]].map(([x, y, k]) => `<rect x="${x - 9 * k}" y="${y}" width="${18 * k}" height="${60 * k}" rx="${8 * k}" fill="#fff3e0"/><path d="M${x - 40 * k} ${y + 4} Q${x} ${y - 60 * k} ${x + 40 * k} ${y + 4}Z" fill="#ff5a6e"/>` + [[-18, -14, 6], [8, -26, 7], [22, -6, 5], [-4, -4, 4]].map(([dx, dy, r]) => `<circle cx="${x + dx * k}" cy="${y + dy * k}" r="${r * k}" fill="#fff"/>`).join("")).join("");
  if (pr === 4) return [[48, 220, "#ff86b0"], [356, 200, "#8ec9ff"]].map(([x, y, c]) => `<rect x="${x - 4}" y="${y}" width="8" height="${360 - y}" rx="4" fill="#fff"/><circle cx="${x}" cy="${y}" r="30" fill="${c}"/><path d="M${x} ${y} m-20 0 a20 20 0 1 1 20 20 a13 13 0 1 1 -13 -13 a7 7 0 1 1 7 7" fill="none" stroke="#fff" stroke-width="5"/>`).join("");
  if (pr === 5) return [[70, 90, 1, "#ff86b0", "#ffd84d"], [330, 60, 0.75, "#8ec9ff", "#c49cff"]].map(([x, y, k, a, b]) => `<g class="halo" style="${ph(4 + k, k)}"><ellipse cx="${x}" cy="${y}" rx="${30 * k}" ry="${36 * k}" fill="${a}"/><path d="M${x - 30 * k} ${y} h${60 * k}" stroke="${b}" stroke-width="${8 * k}"/><path d="M${x - 14 * k} ${y + 32 * k} L${x - 10 * k} ${y + 50 * k} M${x + 14 * k} ${y + 32 * k} L${x + 10 * k} ${y + 50 * k}" stroke="#c8a2b8" stroke-width="2"/><rect x="${x - 12 * k}" y="${y + 50 * k}" width="${24 * k}" height="${16 * k}" rx="3" fill="#c98652"/></g>`).join("");
  if (pr === 6) return [[60, 316, 46, "#ffd1e3"], [60, 280, 36, "#c9a8ff"], [60, 250, 26, "#8ec9ff"]].map(([x, y, w, c]) => `<rect x="${x - w}" y="${y}" width="${w * 2}" height="34" rx="8" fill="${c}"/><path d="M${x - w} ${y + 6} q${w / 2} 10 ${w} 0 q${w / 2} 10 ${w} 0" fill="#fff"/>`).join("") + `<circle cx="60" cy="240" r="9" fill="#ff4d6d"/>`;
  return "";
}

function sceneSVG(c) {
  const L = Math.floor(c), X = endless(L);
  let back = `<defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="${8 + Math.min(L - 50, 30) * 0.4}" flood-color="${X ? AURA[X.aura] : "#ff8fd0"}" flood-opacity=".9"/></filter></defs>`;
  if (X) back += propSVG(X.prop);
  let front = "";
  if (L >= 20) {
    const cols = ["#ff8a8a", "#ffc36b", "#fff07a", "#8ee6a0", "#8ec9ff", "#c49cff"];
    cols.forEach((col, i) => { const r = 190 - i * 12; back += `<path d="M${200 - r} 330 A${r} ${r} 0 0 1 ${200 + r} 330" fill="none" stroke="${col}" stroke-width="12" opacity=".75"/>`; });
  }
  back += groundSVG(L);
  if (L >= 14) {
    const r = rng(7), n = Math.min(6 + (L - 14) * 2, 44);
    for (let i = 0; i < n; i++) {
      const x = 20 + r() * 360, y = 20 + r() * 330, sz = 5 + r() * 9;
      const col = L >= 46 && i % 2 ? "#ffd84d" : (L >= 50 ? "#fff" : "#ffc0d8");
      const g = `<g class="twinkle" style="${ph(1.6 + r(), i * 0.37)}">${star(x.toFixed(0), y.toFixed(0), sz, col)}</g>`;
      if (i % 3) back += g; else front += g;
    }
  }
  if (L >= 10) {
    const r = rng(11), n = Math.min(4 + Math.floor((L - 10) / 3), 14);
    for (let i = 0; i < n; i++) {
      const x = 40 + r() * 320, y = 220 + r() * 120;
      front += `<g class="floatup" style="${ph(3.5 + r() * 2, i * 0.9)}">${heart(x.toFixed(0), y.toFixed(0), 14 + r() * 12, i % 3 ? "#ff7aa5" : "#ffb3cb")}</g>`;
    }
  }
  if (L >= 18) {
    front += `<g class="bfly" style="${ph(9)}"><g class="bwing" style="${ph(0.18)}">` +
      `<ellipse cx="-8" cy="-4" rx="9" ry="7" fill="#c49cff"/><ellipse cx="8" cy="-4" rx="9" ry="7" fill="#c49cff"/>` +
      `<ellipse cx="-6" cy="6" rx="6" ry="5" fill="#ffb3cb"/><ellipse cx="6" cy="6" rx="6" ry="5" fill="#ffb3cb"/></g>` +
      `<rect x="-1.5" y="-8" width="3" height="18" rx="1.5" fill="${INK}"/></g>`;
  }
  if (X) {
    const te = 1, legLen = 55 * 0.55, bRy = 52 * 0.85, by = 368 - legLen - bRy * 0.55;
    front = toySVG(X.toy, 200, by) + petSVG(X.pet, 272, 384) + front;
  }
  return { back, front };
}
function groundSVG(L) {
  if (L >= 50) return `<g opacity=".95">${[[120, 50], [200, 70], [285, 52]].map(([x, r]) => `<circle cx="${x}" cy="${x === 200 ? 380 : 372}" r="${r * 0.6}" fill="#fff"/>`).join("")}<ellipse cx="200" cy="380" rx="160" ry="22" fill="#fff"/></g>`;
  let g = `<ellipse cx="200" cy="372" rx="170" ry="20" fill="#bfe3a4"/>`;
  for (const [x, col] of [[60, "#fff"], [100, "#ffb3cb"], [305, "#fff"], [345, "#ffb3cb"]]) g += flower(x, 368, 4, col);
  return g;
}

const TWINS = [[62, 365, -1], [338, 365, 1], [30, 270, -1], [370, 270, 1], [110, 230, -1], [290, 230, 1]];
const twinCount = (L) => (L < 38 ? 0 : L < 55 ? 1 : L < 60 ? 2 : L < 70 ? 4 : L < ENDLESS_AT ? 6 : 2);
// a standalone deer card (used for friends)
function miniDeer(level, eq) {
  const p = look(eq, level), c = Math.min(level, 60) + 0.5;
  const X = endless(level);
  return `<svg viewBox="20 40 360 345" aria-hidden="true">${X ? propSVG(X.prop) : ""}${groundSVG(level)}${deerSVG(c, p, true, false, true, level)}${X ? petSVG(X.pet, 272, 384) : ""}</svg>`;
}

// ---------- render ----------
const svg = $("deer");
let dirty = true, lastSky = "", happyUntil = 0;
function render() {
  dirty = false;
  const L = st.level, c = L + st.prog / need(L), p = look(st.eq, L);
  const happy = performance.now() < happyUntil;
  const sc = sceneSVG(c);
  let tw = "";
  for (let i = 0, n = twinCount(L); i < n; i++) {
    const [x, y, f] = TWINS[i], k = 0.36 - (i >= 2 ? 0.06 : 0);
    tw += `<g transform="translate(${x} ${y}) scale(${f * k} ${k}) translate(-200 -368)">${deerSVG(Math.max(4, Math.min(c * 0.7, 45)), p, true)}</g>`;
  }
  svg.innerHTML = sc.back + tw + deerSVG(c, p, false, happy, true, L) + sc.front;

  $("bar").style.width = (st.prog / need(L) * 100).toFixed(1) + "%";
  $("awws").textContent = fmt(st.awws);
  $("next").textContent = `Next: ${nextUnlock(L)}`;
  $("lvl").textContent = st.name ? `${st.name} · Level ${lv(L)}` : `Level ${lv(L)}`;
  $("btn-cute").textContent = pick(BUTTON, L);
  const rank = pick(RANKS, L), rk = $("rank");
  if (rk.textContent !== rank) { rk.textContent = rank; rk.classList.remove("pop"); void rk.offsetWidth; rk.classList.add("pop"); }
  $("btn-wardrobe").classList.toggle("badge", !!st.newWardrobe);
  const sk = p.sky.join("|");
  if (sk !== lastSky) {
    lastSky = sk;
    document.body.style.setProperty("--bg", p.sky[0]);
    document.body.style.setProperty("--bg2", p.sky[1]);
    document.body.classList.toggle("dark", !!p.sky[3]);
  }
}
function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString("en");
  const u = ["k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"]; let i = -1;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return n.toFixed(n < 100 ? 1 : 0) + u[i];
}

const toastQ = []; let toastBusy = false;
function toast(text) { toastQ.push(text); if (!toastBusy) nextToast(); }
function nextToast() {
  const el = $("toast"), t = toastQ.shift();
  if (!t) { toastBusy = false; el.classList.remove("show"); return; }
  toastBusy = true; el.textContent = t; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  setTimeout(nextToast, toastQ.length ? 1500 : 2000);
}

// ---------- audio: music box lullaby + sparkly sound effects ----------
const SND = { ctx: null, sfx: null, mus: null, wet: null };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function initAudio() {
  if (SND.ctx) { if (SND.ctx.state === "suspended" && !document.hidden) SND.ctx.resume(); return SND.ctx; }
  try { SND.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  const a = SND.ctx, out = a.createDynamicsCompressor(); out.connect(a.destination);
  SND.sfx = a.createGain(); SND.sfx.gain.value = st.sfx ? 1 : 0; SND.sfx.connect(out);
  SND.mus = a.createGain(); SND.mus.gain.value = st.music ? 0.55 : 0; SND.mus.connect(out);
  // soft echo for a dreamy music-box room
  const d = a.createDelay(1), fb = a.createGain(), wet = a.createGain(), lp = a.createBiquadFilter();
  d.delayTime.value = 0.27; fb.gain.value = 0.32; wet.gain.value = 0.3; lp.type = "lowpass"; lp.frequency.value = 3200;
  d.connect(lp).connect(fb).connect(d); lp.connect(wet).connect(out);
  SND.wet = d;
  startMusic();
  return a;
}
// music-box bell: sine + bright partial, quick attack, long ring
function bell(m, t, vol, dur, bus, echo = true) {
  const a = SND.ctx; if (!a) return;
  const f = mtof(m), g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const [mul, v] of [[1, 1], [3, 0.12], [4.2, 0.05]]) {
    const o = a.createOscillator(), og = a.createGain(); o.type = "sine"; o.frequency.value = f * mul; og.gain.value = v;
    o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.05);
  }
  g.connect(bus); if (echo) g.connect(SND.wet);
}
function voice(type, f0, f1, t, dur, vol, bus) {
  const a = SND.ctx; if (!a) return;
  const o = a.createOscillator(), g = a.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.03);
}
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
const sfx = {
  tap() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; bell(PENTA[streak % PENTA.length], t, 0.13, 0.5, SND.sfx); voice("sine", 700, 260, t, 0.06, 0.06, SND.sfx); },
  boop() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; voice("triangle", 900, 1700, t, 0.12, 0.13, SND.sfx); voice("triangle", 1500, 1000, t + 0.1, 0.12, 0.1, SND.sfx); },
  level() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; [0, 2, 4, 5, 7].forEach((n, i) => bell(PENTA[n] + 0, t + i * 0.07, 0.12, 0.9, SND.sfx)); for (let i = 0; i < 6; i++) bell(96 + PENTA[i % 5] - 72, t + 0.4 + i * 0.05, 0.04, 0.5, SND.sfx); },
  fanfare() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; [72, 76, 79, 84, 79, 84, 88].forEach((m, i) => bell(m, t + i * 0.09 + (i > 3 ? 0.1 : 0), 0.13, 1.1, SND.sfx)); [48, 55, 60].forEach((m) => bell(m, t + 0.46, 0.08, 1.6, SND.sfx)); },
  gold() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; for (let i = 0; i < 12; i++) bell(PENTA[i % PENTA.length] + (i >= 11 ? 12 : 0), t + i * 0.035, 0.08, 0.6, SND.sfx); },
  ding() { const a = SND.ctx; if (!a || !st.sfx) return; const t = a.currentTime; bell(93, t, 0.06, 0.6, SND.sfx); bell(96, t + 0.12, 0.06, 0.8, SND.sfx); },
  pop() { const a = SND.ctx; if (!a || !st.sfx) return; voice("sine", 500, 900, a.currentTime, 0.07, 0.08, SND.sfx); },
};
// original lullaby: I–vi–IV–V in C, 8th notes at 92 bpm, sections A A B A
const _ = null;
const MEL = {
  A: [[72, _, 76, 79, 84, _, 79, _], [81, _, 79, 76, 74, _, 76, _], [77, 81, 84, 81, 79, _, 77, 76], [74, _, 79, _, 76, 74, 72, _]],
  B: [[84, 81, 79, _, 76, 79, 81, _], [84, _, 81, _, 76, _, 79, 81], [77, _, 81, _, 84, 86, 84, 81], [79, _, 74, 76, 79, _, _, _]],
};
const CHORDS = [[48, 55, [60, 64, 67]], [45, 52, [57, 60, 64]], [41, 48, [57, 60, 65]], [43, 50, [55, 59, 62]]];
const FORM = ["A", "A", "B", "A"];
let musStep = 0, musNext = 0, musTimer = 0;
function startMusic() {
  if (musTimer || !SND.ctx) return;
  musNext = SND.ctx.currentTime + 0.1;
  musTimer = setInterval(() => {
    const a = SND.ctx; if (!a || a.state !== "running") return;
    const e = 60 / 92 / 2;
    while (musNext < a.currentTime + 0.15) {
      const total = musStep % (8 * 4 * FORM.length), sec = FORM[Math.floor(total / 32)], bar = Math.floor(total / 8) % 4, s8 = total % 8;
      const m = MEL[sec][bar][s8], [b1, b5, pad] = CHORDS[bar], t = musNext;
      if (m) { bell(m, t, 0.07, 1.1, SND.mus); if (st.level >= 20 && s8 % 2 === 0) bell(m + 12, t, 0.018, 0.7, SND.mus); }
      if (s8 === 0) { bell(b1, t, 0.07, 1.4, SND.mus, false); pad.forEach((n) => bell(n, t + 0.01, 0.022, 2.4, SND.mus, false)); }
      if (s8 === 4) bell(b5, t, 0.05, 1.2, SND.mus, false);
      if (s8 === 2 || s8 === 6) bell(pad[(s8 / 2 + bar) % 3] + 12, t, 0.025, 0.6, SND.mus, false);
      musNext += e; musStep++;
    }
  }, 30);
}
document.addEventListener("visibilitychange", () => { if (!SND.ctx) return; if (document.hidden) SND.ctx.suspend(); else SND.ctx.resume(); });
for (const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, initAudio, { capture: true });

// ---------- particles ----------
const fx = $("fx");
function particle(x, y, html, spread = 1) {
  const el = document.createElement("div");
  el.className = "pt"; el.innerHTML = html; fx.appendChild(el);
  const dx = (Math.random() - 0.5) * 140 * spread, dy = (-80 - Math.random() * 90) * spread, rot = (Math.random() - 0.5) * 60;
  el.animate([
    { transform: `translate(${x}px, ${y}px) translate(-50%,-50%) scale(.4) rotate(0)`, opacity: 1 },
    { transform: `translate(${x + dx}px, ${y + dy}px) translate(-50%,-50%) scale(1) rotate(${rot}deg)`, opacity: 0 },
  ], { duration: 800 + Math.random() * 400 * spread, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => el.remove();
}
const heartHTML = (col, s) => `<svg width="${s}" height="${s}" viewBox="-.55 -.6 1.1 1"><path d="${HEART}" fill="${col}"/></svg>`;
const starHTML = (col, s) => `<svg width="${s}" height="${s}" viewBox="-1 -1 2 2"><path d="${STAR}" fill="${col}"/></svg>`;
const COLS = ["#ff5c93", "#ff9bbf", "#ffb3cb", "#c49cff", "#ffd84d"];
function burst(x, y, n, gain, spread = 1) {
  for (let i = 0; i < n; i++) {
    const col = COLS[(Math.random() * COLS.length) | 0];
    particle(x, y, i % 4 === 3 ? starHTML(col, 14 + Math.random() * 12) : heartHTML(col, 14 + Math.random() * 16), spread);
  }
  if (gain) particle(x, y - 20, `<span class="num">+${fmt(gain)}</span>`);
}
const stageCenter = () => { const r = $("stage").getBoundingClientRect(); return [r.width / 2, r.height * 0.45]; };

// ---------- tapping ----------
let combo = 0, streak = 0, lastTap = 0;
const comboEl = $("combo");
function gainAwws(g) {
  st.awws += g; st.prog += g;
  while (st.prog >= need(st.level)) { st.prog -= need(st.level); st.level++; levelUp(st.level); }
  dirty = true; save();
}
function levelUp(L) {
  const news = levelNews(L);
  ITEMS.forEach((it, n) => it.list.forEach((_, i) => { if (i > 0 && it.at(i) === L) { st.eq[n] = i; st.newWardrobe = true; } }));
  if (!news.length) news.push(SWEET[L % SWEET.length]);
  news.forEach((t) => toast(`♡ ${t}!`));
  const [x, y] = stageCenter();
  if (L % 10 === 0) { sfx.fanfare(); burst(x, y, 34, 0, 1.8); toast(`★ Level ${lv(L)}! ${pick(RANKS, L)} ★`); }
  else { sfx.level(); burst(x, y, 14); }
}
function tap(px, py, boop = false) {
  const now = performance.now();
  streak = now - lastTap < 450 ? streak + 1 : 0; lastTap = now;
  const prev = combo; combo = Math.min(4, Math.floor(streak / 12));
  const mult = (1 + combo) * (boop ? 2 : 1), g = Math.ceil(perTap(st.level) * mult);
  if (boop) { sfx.boop(); happyUntil = now + 650; setTimeout(() => { dirty = true; }, 700); } else sfx.tap();
  if (navigator.vibrate) navigator.vibrate(boop ? 15 : 6);
  gainAwws(g);
  const r = $("stage").getBoundingClientRect();
  const x = px != null ? px - r.left : r.width / 2 + (Math.random() - 0.5) * 120;
  const y = py != null ? py - r.top : r.height * 0.5 + (Math.random() - 0.5) * 80;
  burst(x, y, 2 + combo + (boop ? 4 : 0), g);
  if (boop) particle(x, y - 40, `<span class="num boop">Boop!</span>`);
  svg.animate([{ transform: "scale(1)" }, { transform: "scale(1.06, .94)" }, { transform: "scale(.98, 1.03)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
  if (combo > 0) {
    comboEl.textContent = `x${1 + combo} COMBO`; comboEl.classList.add("on");
    if (combo !== prev) { comboEl.classList.remove("bump"); void comboEl.offsetWidth; comboEl.classList.add("bump"); }
  }
}
function isNose(cx, cy) {
  if (!nose || !svg.getScreenCTM()) return false;
  const pt = new DOMPoint(cx, cy).matrixTransform(svg.getScreenCTM().inverse());
  return Math.hypot(pt.x - nose.x, pt.y - nose.y) < nose.r;
}

const btn = $("btn-cute");
btn.addEventListener("pointerdown", (e) => { e.preventDefault(); btn.classList.add("down"); tap(); });
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) btn.addEventListener(ev, () => btn.classList.remove("down"));
svg.addEventListener("pointerdown", (e) => { e.preventDefault(); tap(e.clientX, e.clientY, isNose(e.clientX, e.clientY)); });
let keyHeld = false;
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  if ((e.code === "Space" || e.code === "Enter") && !e.repeat && !keyHeld) {
    if (e.target.closest && e.target.closest("button, input") && e.target !== btn) return;
    e.preventDefault(); keyHeld = true; btn.classList.add("down"); tap();
  }
});
document.addEventListener("keyup", (e) => { if (e.code === "Space" || e.code === "Enter") { keyHeld = false; btn.classList.remove("down"); } });

// ---------- golden hearts: tap one for a big bonus ----------
const goldEl = $("gold");
let goldNext = performance.now() + 15000, goldAnim = null;
function spawnGold() {
  const r = $("stage").getBoundingClientRect(), fromLeft = Math.random() < 0.5;
  const y0 = r.height * (0.2 + Math.random() * 0.4), y1 = r.height * (0.15 + Math.random() * 0.45);
  const x0 = fromLeft ? -50 : r.width + 50, x1 = fromLeft ? r.width + 50 : -50;
  goldEl.hidden = false;
  goldAnim = goldEl.animate([
    { transform: `translate(${x0}px, ${y0}px)` },
    { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 40}px)` },
    { transform: `translate(${x1}px, ${y1}px)` },
  ], { duration: 7000, easing: "linear" });
  goldAnim.onfinish = () => { goldEl.hidden = true; goldAnim = null; };
  sfx.ding();
}
goldEl.addEventListener("pointerdown", (e) => {
  e.preventDefault(); e.stopPropagation();
  if (!goldAnim) return;
  const r = $("stage").getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  goldAnim.cancel(); goldAnim = null; goldEl.hidden = true;
  const g = Math.ceil(need(st.level) * 0.35 + 5);
  sfx.gold(); burst(x, y, 20, g, 1.4); toast(`♡ Golden heart! +${fmt(g)} awws`);
  gainAwws(g);
});

function loop(now) {
  if (now - lastTap > 700 && combo > 0) { combo = 0; streak = 0; comboEl.classList.remove("on"); }
  if (now > goldNext && !document.hidden) { goldNext = now + 22000 + Math.random() * 20000; if (!goldAnim && !document.querySelector("dialog[open]")) spawnGold(); }
  if (dirty) render();
  requestAnimationFrame(loop);
}

// ---------- header buttons ----------
const musBtn = $("btn-music");
function syncAudioBtns() {
  musBtn.setAttribute("aria-pressed", String(!!st.music));
  $("set-music").setAttribute("aria-checked", String(!!st.music));
  $("set-sound").setAttribute("aria-checked", String(!!st.sfx));
  if (SND.ctx) { SND.sfx.gain.value = st.sfx ? 1 : 0; SND.mus.gain.setTargetAtTime(st.music ? 0.55 : 0, SND.ctx.currentTime, 0.2); }
}
const toggleMusic = () => { st.music = !st.music; syncAudioBtns(); save(); };
musBtn.addEventListener("click", toggleMusic);
$("set-music").addEventListener("click", toggleMusic);
$("set-sound").addEventListener("click", () => { st.sfx = !st.sfx; syncAudioBtns(); save(); sfx.pop(); });
$("btn-settings").addEventListener("click", () => { syncAudioBtns(); $("dlg-settings").showModal(); });
syncAudioBtns();

for (const b of document.querySelectorAll("[data-close]")) b.addEventListener("click", () => b.closest("dialog").close());
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });

// name (shared by both panels)
function bindName(input) {
  input.value = st.name;
  input.addEventListener("input", () => {
    st.name = input.value.replace(/[\u0000-\u001f<>]/g, "").slice(0, 14);
    for (const o of document.querySelectorAll(".name-input")) if (o !== input) o.value = st.name;
    dirty = true; save(); renderFriends();
  });
}
document.querySelectorAll(".name-input").forEach(bindName);

// ---------- wardrobe ----------
function renderWardrobe() {
  const L = st.level;
  $("wardrobe-rows").innerHTML = ITEMS.map((it, n) => {
    if (L < it.at(0)) return `<div class="row"><h3>${it.label}</h3><p class="locked-row">Unlocks at level ${lv(it.at(0))}</p></div>`;
    const sw = it.list.map((v, i) => {
      const open = L >= it.at(i), sel = st.eq[n] === i;
      const bg = it.key === "sky" ? `linear-gradient(135deg, ${v[0]}, ${v[1]})` : v[0];
      return `<button class="sw${sel ? " sel" : ""}${open ? "" : " locked"}" data-n="${n}" data-i="${i}" style="--c:${bg}" ` +
        `title="${open ? esc(nameOf(it, i)) : `Level ${lv(it.at(i))}`}" aria-label="${it.label} ${open ? esc(nameOf(it, i)) : `locked until level ${lv(it.at(i))}`}"${open ? "" : " disabled"}>${open ? "" : "🔒"}</button>`;
    }).join("");
    return `<div class="row"><h3>${it.label} <span>${esc(nameOf(it, st.eq[n]))}</span></h3><div class="swatches">${sw}</div></div>`;
  }).join("");
}
$("wardrobe-rows").addEventListener("click", (e) => {
  const b = e.target.closest(".sw"); if (!b || b.disabled) return;
  st.eq[+b.dataset.n] = +b.dataset.i; save(); dirty = true; sfx.pop(); renderWardrobe();
});
$("btn-wardrobe").addEventListener("click", () => { st.newWardrobe = false; save(); dirty = true; renderWardrobe(); $("dlg-wardrobe").showModal(); });
$("lvl").addEventListener("click", () => $("btn-wardrobe").click());

// ---------- friends (link-based: no accounts, nothing stored on a server) ----------
const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64d = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
function myCard() { return { id: st.id, n: st.name, l: st.level, e: st.eq.slice(), t: Date.now() }; }
function friendLink() { return `${location.origin}${location.pathname}#f=${b64e(JSON.stringify(myCard()))}`; }
function parseCard(code) {
  try {
    const o = JSON.parse(b64d(code));
    if (!o || typeof o.id !== "string" || !/^[a-z0-9]{4,16}$/.test(o.id)) return null;
    const l = Math.floor(Number(o.l)); if (!(l >= 0 && l < 1e6)) return null;
    const e = Array.isArray(o.e) && o.e.length === ITEMS.length ? o.e.map((x) => clamp(Math.floor(Number(x)) || 0, 0, 99)) : ITEMS.map(() => 0);
    return { id: o.id, n: String(o.n || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 14) || "A baby deer", l, e, t: Number(o.t) || Date.now() };
  } catch { return null; }
}
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
function renderFriends() {
  const me = { ...myCard(), n: st.name || "My deer", me: true };
  const all = [me, ...st.friends].sort((a, b) => b.l - a.l);
  $("friend-list").innerHTML = all.map((f, i) => {
    const sky = look(f.e, f.l).sky;
    return `<li class="${f.me ? "me" : ""}"><span class="place">${i + 1}</span>` +
      `<div class="pic" style="background:linear-gradient(160deg, ${sky[0]}, ${sky[1]})">${miniDeer(f.l, f.e)}</div>` +
      `<div class="who"><b>${esc(f.n)}${f.me ? " (you)" : ""}</b><span>Level ${lv(f.l)} · ${esc(pick(RANKS, f.l))}</span>${f.me ? "" : `<small>updated ${ago(f.t)}</small>`}</div>` +
      (f.me ? "" : `<button class="x small" data-remove="${esc(f.id)}" aria-label="Remove ${esc(f.n)}">✕</button>`) + `</li>`;
  }).join("");
  $("friends-empty").hidden = st.friends.length > 0;
}
$("friend-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-remove]"); if (!b) return;
  const id = b.dataset.remove;
  st.friends = st.friends.filter((f) => f.id !== id); save(); renderFriends();
  if (online) api("unfriend", { friend: id }).then((j) => applyFriends(j.friends)).catch(() => {});
});
$("btn-friends").addEventListener("click", () => { $("invite").hidden = true; openFriends(); });
// messages show inside whichever panel is open (a modal panel covers the toast)
function say(text, bad = false) {
  const d = document.querySelector("dialog[open]"), m = d && d.querySelector(".msg");
  if (!m) { toast(text); return; }
  if (!text) { m.textContent = ""; return; }
  m.textContent = text; m.classList.toggle("bad", bad); m.classList.remove("show"); void m.offsetWidth; m.classList.add("show");
}
async function copyText(text, input) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try { input.hidden = false; input.focus(); input.select(); input.setSelectionRange(0, 99999); if (document.execCommand("copy")) return true; } catch {}
  return false;
}
$("btn-invite").addEventListener("click", async () => {
  if (!st.name) { const n = $("friends-name"); n.focus(); n.classList.add("want"); say("Give your deer a name first!", true); return; }
  const url = friendLink(), text = `🦌💖 Be my friend on Baby Deer! My deer ${st.name} is level ${lv(st.level)}. Open this link to add me, then send me yours back:`;
  $("share-link").value = url; $("share-box").hidden = false;
  // the site plays the game inside a frame, where the share sheet is often blocked
  const fp = document.permissionsPolicy || document.featurePolicy;
  const canShare = !!navigator.share && (window.top === window || !fp || fp.allowsFeature("web-share"));
  if (canShare) {
    try { await navigator.share({ text, url }); say("♡ Sent! When your friend opens it, you'll be in their list."); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  if (await copyText(`${text} ${url}`, $("share-link"))) say("♡ Link copied! Paste it in a message to your friend.");
  else { $("share-link").select(); say("Copy the link below and send it to your friend."); }
});
$("copy-link").addEventListener("click", async () => {
  if (await copyText($("share-link").value, $("share-link"))) say("♡ Copied!"); else say("Press and hold the link to copy it.");
});
$("friends-name").addEventListener("input", (e) => e.target.classList.remove("want"));

let pending = null;
function codeFrom(text) {
  const t = String(text).trim(), m = t.match(/[#&?]f=([A-Za-z0-9_-]+)/);
  return m ? m[1] : /^[A-Za-z0-9_-]{20,}$/.test(t) ? t : null;
}
function handleCode(code) {
  const f = code && parseCard(code);
  if (!f) { say("Hmm, that friend link didn't work. Ask your friend to send it again.", true); return false; }
  if (f.id === st.id) { say("That's your own friend link! Send it to a friend instead.", true); return false; }
  const old = st.friends.find((x) => x.id === f.id);
  if (old) {
    if (f.t >= old.t) Object.assign(old, f);
    save(); renderFriends(); $("invite").hidden = true; say(`♡ Updated ${f.n}'s deer! Now level ${lv(old.l)}.`);
    if (old.pending) addOnline(old.id, old.n);
    return true;
  }
  pending = f;
  const sky = look(f.e, f.l).sky;
  $("invite").innerHTML = `<div class="pic big" style="background:linear-gradient(160deg, ${sky[0]}, ${sky[1]})">${miniDeer(f.l, f.e)}</div>` +
    `<p><b>${esc(f.n)}</b> (level ${lv(f.l)}) wants to be friends!</p>` +
    `<div class="invite-btns"><button class="pill" id="inv-yes">Add friend ♡</button><button class="pill ghost" id="inv-no">No thanks</button></div>`;
  $("invite").hidden = false;
  say(`Tap "Add friend" to add ${f.n}!`);
  $("invite").scrollIntoView({ block: "nearest", behavior: "smooth" });
  $("inv-yes").onclick = () => {
    if (!st.friends.some((x) => x.id === pending.id)) st.friends.push({ ...pending, pending: true });
    const n = pending.n, fid = pending.id; pending = null; save(); sfx.fanfare(); renderFriends();
    if (online) {
      $("invite").innerHTML = `<p class="big-heart">♡</p><p><b>${esc(n)}</b> is your friend now!</p><p class="sub">Connecting…</p>`;
      addOnline(fid, n, true);
      return;
    }
    // friends only travel by link, so ask them to send theirs back right away
    $("invite").innerHTML = `<p class="big-heart">♡</p><p><b>${esc(n)}</b> is your friend now!</p>` +
      `<p class="sub">Now send ${esc(n)} <b>your</b> link, so you show up in ${esc(n)}'s list too.</p>` +
      `<button class="pill" id="inv-back">Send my link to ${esc(n)} ♡</button>`;
    $("inv-back").onclick = () => $("btn-invite").click();
    say("");
  };
  $("inv-no").onclick = () => { pending = null; $("invite").hidden = true; };
  renderFriends();
  return true;
}
function openFriends() { if (!$("dlg-friends").open) { renderFriends(); $("dlg-friends").showModal(); } }
function checkInvite() {
  const m = location.hash.match(/[#&]f=([A-Za-z0-9_-]+)/);
  if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  $("invite").hidden = true; openFriends(); handleCode(m[1]);
}
window.addEventListener("hashchange", checkInvite);
$("btn-add").addEventListener("click", () => {
  const inp = $("paste-link"), code = codeFrom(inp.value);
  if (!inp.value.trim()) { inp.focus(); say("Paste your friend's link in the box first.", true); return; }
  if (handleCode(code)) inp.value = "";
});
$("paste-link").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("btn-add").click(); } });
$("dlg-friends").addEventListener("close", () => { const m = $("dlg-friends").querySelector(".msg"); m.textContent = ""; m.classList.remove("show"); $("share-box").hidden = true; });

// ---------- online: cloud save + friends that add both ways ----------
// Supabase project (config.js). Empty = offline: saves stay on this device, friends swap links.
const CFG = window.BABYDEER_SUPABASE || {};
const hasAPI = /^https:\/\/[^/]+$/.test(CFG.url || "") && !!CFG.key;
let online = false, lastSync = 0, syncing = false;
async function rpc(fn, args, keepalive = false) {
  if (!hasAPI) throw new Error("offline");
  const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
    method: "POST", keepalive,
    // new-style publishable keys (sb_...) go only in the apikey header; old anon JWTs also as a bearer token
    headers: { "content-type": "application/json", apikey: CFG.key, ...(CFG.key.startsWith("sb_") ? {} : { authorization: `Bearer ${CFG.key}` }) },
    body: JSON.stringify(args),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error((j && j.message) || "error"), { status: r.status });
  return j;
}
async function api(action, body = {}, keepalive = false) {
  const me = { p_id: st.id, p_key: st.key };
  if (action === "save") return { friends: await rpc("babydeer_save", { ...me, p_name: body.n, p_level: body.l, p_prog: body.prog, p_awws: body.awws, p_eq: body.e }, keepalive) };
  if (action === "friend" || action === "unfriend") return { friends: await rpc("babydeer_friend", { ...me, p_friend: body.friend, p_add: action === "friend" }) };
  throw new Error("unknown");
}
function applyFriends(list) {
  if (!Array.isArray(list)) return;
  const live = new Map(list.map((f) => [f.id, f]));
  // keep friends added by link that the server doesn't know yet (their game hasn't updated)
  const waiting = st.friends.filter((f) => !live.has(f.id) && f.pending);
  st.friends = [...list, ...waiting];
  save(); if ($("dlg-friends").open) renderFriends();
}
async function addOnline(fid, name, fromInvite = false) {
  try {
    const j = await api("friend", { friend: fid }); applyFriends(j.friends);
    if (fromInvite) { $("invite").innerHTML = `<p class="big-heart">♡</p><p><b>${esc(name)}</b> is your friend now!</p><p class="sub">You're in ${esc(name)}'s friends list too. Your levels update by themselves.</p>`; say(""); }
  } catch (e) {
    if (fromInvite) {
      $("invite").innerHTML = `<p class="big-heart">♡</p><p><b>${esc(name)}</b> is your friend now!</p>` +
        `<p class="sub">${esc(name)}'s game hasn't updated yet, so send ${esc(name)} <b>your</b> link too.</p>` +
        `<button class="pill" id="inv-back">Send my link to ${esc(name)} ♡</button>`;
      $("inv-back").onclick = () => $("btn-invite").click();
    }
  }
}
async function sync(keepalive = false) {
  if (!hasAPI || preview || syncing) return;
  syncing = true;
  try {
    const j = await api("save", { n: st.name, l: st.level, prog: st.prog, awws: st.awws, e: st.eq }, keepalive);
    online = true; syncDirty = false; lastSync = Date.now();
    applyFriends(j.friends);
    for (const f of st.friends.filter((x) => x.pending)) await api("friend", { friend: f.id }).then((r) => applyFriends(r.friends)).catch(() => {});
  } catch { online = false; }
  syncing = false;
  showOnline();
}
function showOnline() {
  const el = $("online-status"); if (!el) return;
  el.textContent = online ? "● Online: friends add each other and levels update by themselves." : hasAPI ? "○ Offline right now. Your deer is saved on this device." : "";
  el.classList.toggle("on", online);
  $("friends-how").textContent = online ? "Send your link to a friend. When they open it and tap Add friend, you're both in each other's lists, and your levels update by themselves."
    : "Friends are added by swapping links: send yours, and ask your friend to send theirs back. Send it again any time to show your new level.";
  $("savecode-box").hidden = !online;
  if (online) $("savecode").value = `${st.id}-${st.key}`;
}
setInterval(() => { if (!document.hidden && (syncDirty && Date.now() - lastSync > 8000 || Date.now() - lastSync > 45000)) sync(); }, 2000);
document.addEventListener("visibilitychange", () => { if (document.hidden && syncDirty) sync(true); });
$("btn-friends").addEventListener("click", () => sync());

// save code: move your deer to another device
$("copy-savecode").addEventListener("click", async () => { if (await copyText($("savecode").value, $("savecode"))) say("♡ Save code copied! Keep it secret."); });
let loadArmed = 0;
$("btn-loadcode").addEventListener("click", async () => {
  const m = $("loadcode").value.trim().match(/^([a-z0-9]{6,16})-([A-Za-z0-9]{16,48})$/);
  if (!m) { say("That save code doesn't look right.", true); return; }
  if (!loadArmed) { loadArmed = setTimeout(() => { loadArmed = 0; $("btn-loadcode").textContent = "Load"; }, 3000); $("btn-loadcode").textContent = "Sure?"; say("This replaces the deer on this device. Tap again to load.", true); return; }
  clearTimeout(loadArmed); loadArmed = 0; $("btn-loadcode").textContent = "Load";
  try {
    const v = await rpc("babydeer_load", { p_id: m[1], p_key: m[2] });
    if (!v) throw new Error("none");
    Object.assign(st, { id: m[1], key: m[2], level: v.l, prog: v.prog, awws: v.awws, name: v.n || "", friends: [] });
    if (Array.isArray(v.e) && v.e.length === ITEMS.length) st.eq = v.e;
    document.querySelectorAll(".name-input").forEach((i) => (i.value = st.name));
    save(); dirty = true; $("loadcode").value = ""; say("♡ Your deer is back!"); sync();
  } catch { say("Couldn't load that save code. Check it and try again.", true); }
});

// ---------- start over ----------
const resetBtn = $("btn-reset"); let armed = 0;
const disarm = () => { clearTimeout(armed); armed = 0; resetBtn.textContent = "Start over"; resetBtn.classList.remove("armed"); };
resetBtn.addEventListener("click", () => {
  if (!armed) { resetBtn.textContent = "Tap again to start over"; resetBtn.classList.add("armed"); armed = setTimeout(disarm, 3000); return; }
  disarm();
  st.level = 0; st.prog = 0; st.awws = 0; st.eq = ITEMS.map(() => 0); st.newWardrobe = false; save(); dirty = true;
  $("dlg-settings").close(); toast("♡ A brand new baby deer!");
});
$("dlg-settings").addEventListener("close", disarm);

// ?level=N previews a level without touching the save
const qL = new URLSearchParams(location.search).get("level");
if (qL !== null) { preview = true; st.level = Math.max(0, parseInt(qL, 10) || 0); st.prog = 0; st.eq = ITEMS.map((it) => { let b = 0; it.list.forEach((_, i) => { if (st.level >= it.at(i)) b = i; }); return b; }); }

render();
checkInvite();
showOnline();
sync();
requestAnimationFrame(loop);
