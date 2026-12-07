"use strict";
// Baby Deer — spam the button, she gets cuter. Forever.

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAVE = "babydeer.v1";

// ---------- progression (polynomial, so it never stalls) ----------
const need = (L) => Math.round(8 + 3 * L + 0.35 * L * L);
const perTap = (L) => 1 + L * 0.3;

const UNLOCKS = {
  1: "Rosy cheeks", 2: "Bigger, sparklier eyes", 3: "An extra eye sparkle", 4: "A happy little smile",
  5: "A tiny pink bow", 6: "Long fluttery lashes", 7: "Heart-shaped spots", 8: "Flowers on her antlers",
  9: "Extra fluffy head", 10: "Floating hearts", 12: "A cozy knitted scarf", 14: "Sparkles everywhere",
  16: "A pastel sky", 18: "A butterfly friend", 20: "A rainbow", 22: "Painted hooves", 23: "Starry eyes",
  26: "A flower crown", 28: "A pearl necklace", 30: "Fairy wings", 32: "A fluffy tutu", 34: "A halo",
  38: "A baby sister", 42: "Heart eyes", 46: "Glitter", 50: "Maximum cute… or is it?",
  55: "Another baby sister", 60: "Triplets!", 70: "The whole family",
};
const RANKS = [
  [0, "Just a baby deer"], [2, "Cute"], [4, "Very cute"], [6, "Adorable"], [9, "Precious"],
  [12, "Extremely precious"], [16, "Heart-melting"], [20, "Dangerously cute"], [25, "Sweetheart"],
  [30, "Fairy princess"], [36, "Too cute to look at"], [42, "Cuteness overload"],
  [50, "Maximum cute"], [60, "Beyond adorable"], [75, "Cosmic cutie"], [100, "Cutest in the universe"],
  [150, "Cutest in every universe"], [200, "Legendary cutie"], [300, "Cuteness queen"],
  [500, "Cuteness empress"], [1000, "Infinitely cute"],
];
const BUTTON = [[0, "MAKE CUTER"], [10, "EVEN CUTER"], [20, "CUTER!!"], [30, "MORE CUTE"], [42, "CUTER!!!"], [50, "CUTER!!!!!"], [75, "♡ CUTER ♡"], [150, "∞ CUTER ∞"]];
const pick = (table, L) => { let r = table[0][1]; for (const [l, v] of table) if (L >= l) r = v; return r; };

// ---------- endless looks (level 50+ changes one thing every level) ----------
const FURS = [["#c98652", "#a5673a", "caramel"], ["#d9a06b", "#b9804c", "honey"], ["#e0a890", "#c08670", "rose gold"], ["#c9a0c8", "#a77fa6", "lilac"],
  ["#e8c9a0", "#c9a77c", "vanilla"], ["#f0b8c8", "#d496a8", "strawberry"], ["#b98a6a", "#946850", "cocoa"], ["#a8c0e8", "#8aa2cc", "blueberry"]];
const BOWS = [["#ff5c93", "pink"], ["#b67cff", "lilac"], ["#3fcf9e", "mint"], ["#5aaeff", "sky blue"], ["#ff9a5c", "peach"], ["#f2b632", "gold"], ["#ff4d6d", "cherry"], ["#ff8fd8", "bubblegum"]];
const SCARVES = [["#6cc7bd", "mint"], ["#ff8fb5", "pink"], ["#b79cff", "lavender"], ["#ffd86b", "butter yellow"], ["#7cc4ff", "sky blue"], ["#ff8a7a", "coral"]];
const TUTUS = [["#ffb3cb", "pink"], ["#d7b8ff", "lilac"], ["#b5f0d8", "mint"], ["#ffd0b0", "peach"], ["#bfe0ff", "baby blue"], ["#fff0a8", "lemon"]];
const THEMES = [
  ["Starry night", "#1b1240", "#5b2a86", true], ["Cotton candy", "#dff1ff", "#ffd1ec"], ["Lavender dream", "#efe4ff", "#d9c4ff"],
  ["Strawberry milk", "#ffe9ef", "#ffc4d6"], ["Mint sorbet", "#e3fff4", "#ffe0ef"], ["Sunset", "#ffe2c4", "#ff9fbf"], ["Moonlight", "#20214a", "#8b5fbf", true],
];
const ATTR = ["fur", "bow", "scarf", "tutu"]; // level 50+k changes ATTR[k % 4]
const count = (k, a) => (k < a ? 0 : a === 0 ? Math.floor(k / 4) : Math.floor((k - a) / 4) + 1);
function look(L) {
  const k = Math.max(0, L - 50);
  const fur = FURS[count(k, 0) % FURS.length], bow = BOWS[count(k, 1) % BOWS.length];
  const scarf = SCARVES[count(k, 2) % SCARVES.length], tutu = TUTUS[count(k, 3) % TUTUS.length];
  const theme = L >= 50 ? THEMES[Math.floor(k / 10) % THEMES.length] : L >= 16 ? ["", "#f6e6ff", "#ffd9ea"] : ["", "#fff3e8", "#ffe3ea"];
  return { fur: fur[0], furD: fur[1], furN: fur[2], bow: bow[0], bowN: bow[1], scarf: scarf[0], scarfN: scarf[1], tutu: tutu[0], tutuN: tutu[1], theme };
}
function unlockText(L) {
  if (UNLOCKS[L]) return UNLOCKS[L];
  if (L > 50) {
    const k = L - 50, p = look(L);
    if (k % 10 === 0) return `New sky: ${p.theme[0]}`;
    const a = ATTR[k % 4];
    return a === "fur" ? `New fur: ${p.furN}` : a === "bow" ? `New bow: ${p.bowN}` : a === "scarf" ? `New scarf: ${p.scarfN}` : `New tutu: ${p.tutuN}`;
  }
  return ["Extra fluff", "Softer ears", "Rounder cheeks", "Shinier nose", "Tinier hooves", "Bigger sparkles"][L % 6];
}
function nextUnlock(L) {
  for (let l = L + 1; l <= 50; l++) if (UNLOCKS[l]) return UNLOCKS[l].toLowerCase();
  return unlockText(L + 1).toLowerCase();
}

// ---------- state ----------
let st = { level: 0, prog: 0, awws: 0, muted: false };
try { Object.assign(st, JSON.parse(localStorage.getItem(SAVE) || "{}")); } catch {}
let saveTimer = 0, preview = false;
const save = () => { if (preview) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => localStorage.setItem(SAVE, JSON.stringify(st)), 300); };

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

function deerSVG(c, p, mini = false) {
  const L = Math.floor(c);
  const t = clamp(c / 45, 0, 1), te = 1 - (1 - t) * (1 - t);
  const legLen = 55 * (1 - 0.45 * te), legW = 16 + 7 * te;
  const bRx = 72 * (1 - 0.2 * te), bRy = 52 * (1 - 0.15 * te);
  const bx = 200, by = 368 - legLen - bRy * 0.55;
  const R = 78 + 36 * te, hx = 200, hy = by - bRy * 0.55 - R * 0.72;
  const hoof = L >= 22 ? "#ff6f9f" : INK;
  let s = "";

  // fairy wings (behind)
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

  // tutu
  if (L >= 32) {
    const ty = by + bRy * 0.32;
    let tu = "";
    for (let row = 0; row < 2; row++) for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (i / 8), x = bx - Math.cos(a) * bRx * (1.05 - row * 0.1), y = ty + Math.sin(a) * 10 + row * 9;
      tu += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${15 - row * 3}" fill="${p.tutu}" opacity="${row ? 1 : 0.8}"/>`;
    }
    s += tu + `<rect x="${bx - bRx * 0.95}" y="${ty - 8}" width="${bRx * 1.9}" height="10" rx="5" fill="#fff" opacity=".7"/>`;
  }

  // scarf
  const sy = hy + R * 0.78;
  if (L >= 12) {
    const w = R * 0.62;
    s += `<rect x="${hx + w * 0.25}" y="${sy + 6}" width="22" height="${46 + 10 * te}" rx="8" fill="${p.scarf}" transform="rotate(-8 ${hx + w * 0.25} ${sy})"/>`;
    s += `<rect x="${hx - w}" y="${sy - 4}" width="${w * 2}" height="28" rx="14" fill="${p.scarf}"/>`;
    for (let i = -2; i <= 2; i++) s += `<rect x="${hx + i * w * 0.38 - 4}" y="${sy - 4}" width="8" height="28" fill="#fff" opacity=".55"/>`;
  }
  // pearl necklace
  if (L >= 28) {
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (i / 10), x = hx - Math.cos(a) * R * 0.5, y = sy + 26 + Math.sin(a) * 16;
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#fffaf4" stroke="#f0d8e0" stroke-width="1.5"/>`;
    }
    s += heart(hx, sy + 48, 16, p.bow);
  }

  // ears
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

  // head
  s += `<ellipse cx="${hx}" cy="${hy}" rx="${R * 1.04}" ry="${R * 0.96}" fill="${p.fur}"/>`;
  s += `<path d="M${hx - 14} ${hy - R * 0.9} q14 -22 28 0 q-14 -8 -28 0Z" fill="${p.fur}"/>`;
  s += `<ellipse cx="${hx}" cy="${hy + R * 0.52}" rx="${R * 0.36}" ry="${R * 0.27}" fill="${CREAM}"/>`;
  s += `<ellipse cx="${hx}" cy="${hy - R * 0.62}" rx="${R * 0.1}" ry="${R * 0.07}" fill="#fff6ee" opacity=".8"/>`;

  // eyes
  const er = R * (0.17 + 0.13 * te), eyY = hy + R * 0.06;
  const blush = clamp((c - 1) / 4, 0, 0.85);
  for (const d of [-1, 1]) {
    const ex = hx + d * R * (0.42 + 0.02 * te);
    if (blush > 0) {
      s += `<ellipse cx="${ex + d * er * 0.35}" cy="${eyY + er * 1.35}" rx="${R * 0.15}" ry="${R * 0.085}" fill="#ff7aa5" opacity="${blush.toFixed(2)}"/>`;
      if (L >= 15) for (let i = 0; i < 3; i++) s += `<path d="M${ex + d * er * 0.35 - 10 + i * 8} ${eyY + er * 1.45} l5 -7" stroke="#ff5c93" stroke-width="2.5" stroke-linecap="round"/>`;
    }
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
  const nr = R * 0.1 * (1 - 0.35 * te), ny = hy + R * 0.38;
  s += `<ellipse cx="${hx}" cy="${ny}" rx="${nr * 1.25}" ry="${nr}" fill="${INK}"/><ellipse cx="${hx - nr * 0.4}" cy="${ny - nr * 0.35}" rx="${nr * 0.4}" ry="${nr * 0.25}" fill="#fff" opacity=".7"/>`;
  const my = ny + nr + 6;
  if (L >= 4) s += `<path d="M${hx - 13} ${my} q6.5 9 13 0 q6.5 9 13 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;
  else s += `<path d="M${hx - 9} ${my} q9 ${4 + c * 1.5} 18 0" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;

  // bow
  if (L >= 5) {
    const x = hx + R * 0.62, y = hy - R * 0.68;
    s += `<g transform="rotate(18 ${x} ${y})"><path d="M${x} ${y} l-22 -13 v26Z" fill="${p.bow}" stroke="${p.bow}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M${x} ${y} l22 -13 v26Z" fill="${p.bow}" stroke="${p.bow}" stroke-width="6" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="7" fill="#fff" opacity=".45"/></g>`;
  }
  if (L >= 26) {
    const cols = ["#ff86b0", "#fff", "#ffd84d", "#c9a8ff"];
    for (let i = 0; i < 7; i++) {
      const a = (-55 + i * 18.3) * Math.PI / 180;
      s += flower(hx + Math.sin(a) * R * 0.98, hy - Math.cos(a) * R * 0.9, 7, cols[i % 4], i % 4 === 2 ? "#ff86b0" : "#ffd84d");
    }
  }
  if (L >= 34) s += `<g class="halo" style="${ph(2.6)}"><ellipse cx="${hx}" cy="${hy - R - 22}" rx="${R * 0.55}" ry="${R * 0.13}" fill="none" stroke="#ffd84d" stroke-width="8"/>` +
    `<ellipse cx="${hx}" cy="${hy - R - 22}" rx="${R * 0.55}" ry="${R * 0.13}" fill="none" stroke="#fff6b0" stroke-width="3"/></g>`;

  const glow = L >= 50 && !mini ? ` filter="url(#glow)"` : "";
  return `<g class="bob" style="${ph(2.4, mini ? 0.7 : 0)}"${glow}>${s}</g>`;
}

function sceneSVG(c) {
  const L = Math.floor(c);
  let back = `<defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="${8 + Math.min(L - 50, 30) * 0.4}" flood-color="#ff8fd0" flood-opacity=".9"/></filter></defs>`;
  let front = "";
  if (L >= 20) {
    const cols = ["#ff8a8a", "#ffc36b", "#fff07a", "#8ee6a0", "#8ec9ff", "#c49cff"];
    cols.forEach((col, i) => { const r = 190 - i * 12; back += `<path d="M${200 - r} 330 A${r} ${r} 0 0 1 ${200 + r} 330" fill="none" stroke="${col}" stroke-width="12" opacity=".75"/>`; });
  }
  if (L >= 50) back += `<g opacity=".95">${[[120, 372, 50], [200, 380, 70], [285, 372, 52]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="#fff"/>`).join("")}<ellipse cx="200" cy="380" rx="160" ry="22" fill="#fff"/></g>`;
  else {
    back += `<ellipse cx="200" cy="372" rx="170" ry="20" fill="#bfe3a4"/>`;
    for (const [x, col] of [[60, "#fff"], [100, "#ffb3cb"], [305, "#fff"], [345, "#ffb3cb"]]) back += flower(x, 368, 4, col);
  }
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
  return { back, front };
}

const TWINS = [[62, 365, -1], [338, 365, 1], [30, 270, -1], [370, 270, 1], [110, 230, -1], [290, 230, 1]];
const twinCount = (L) => (L < 38 ? 0 : L < 55 ? 1 : L < 60 ? 2 : L < 70 ? 4 : 6);

// ---------- render ----------
const svg = $("deer");
let dirty = true, lastTheme = "";
function render() {
  dirty = false;
  const L = st.level, c = L + st.prog / need(L), p = look(L);
  const sc = sceneSVG(c);
  let tw = "";
  for (let i = 0, n = twinCount(L); i < n; i++) {
    const [x, y, f] = TWINS[i], k = 0.36 - (i >= 2 ? 0.06 : 0);
    tw += `<g transform="translate(${x} ${y}) scale(${f * k} ${k}) translate(-200 -368)">${deerSVG(Math.max(4, Math.min(c * 0.7, 45)), p, true)}</g>`;
  }
  svg.innerHTML = sc.back + tw + deerSVG(c, p) + sc.front;

  $("bar").style.width = (st.prog / need(L) * 100).toFixed(1) + "%";
  $("awws").textContent = fmt(st.awws);
  $("next").textContent = `Next: ${nextUnlock(L)}`;
  $("lvl").textContent = `Level ${L + 1}`;
  $("btn-cute").textContent = pick(BUTTON, L);
  const rank = pick(RANKS, L), rk = $("rank");
  if (rk.textContent !== rank) { rk.textContent = rank; rk.classList.remove("pop"); void rk.offsetWidth; rk.classList.add("pop"); }
  const th = p.theme.join("|");
  if (th !== lastTheme) {
    lastTheme = th;
    document.body.style.setProperty("--bg", p.theme[1]);
    document.body.style.setProperty("--bg2", p.theme[2]);
    document.body.classList.toggle("dark", !!p.theme[3]);
  }
}
function fmt(n) {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString("en");
  const u = ["k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"]; let i = -1;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return n.toFixed(n < 100 ? 1 : 0) + u[i];
}

let toastT = 0;
function toast(text) {
  const el = $("toast"); el.textContent = text; el.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2000);
}

// ---------- audio ----------
let ac = null;
function audio() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch {} return ac; }
function tone(freq, when = 0, dur = 0.09, type = "sine", vol = 0.12, glide = 1.5) {
  if (st.muted) return; const a = audio(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const boop = () => tone(520 + (st.level % 40) * 8 + Math.random() * 60 + combo * 25, 0, 0.08, "sine", 0.1, 1.6);
const chime = () => [0, 4, 7, 12, 16].forEach((s, i) => tone(660 * Math.pow(2, s / 12), i * 0.06, 0.22, "triangle", 0.09, 1.01));

// ---------- particles ----------
const fx = $("fx");
function particle(x, y, html) {
  const el = document.createElement("div");
  el.className = "pt"; el.innerHTML = html; fx.appendChild(el);
  const dx = (Math.random() - 0.5) * 140, dy = -80 - Math.random() * 90, rot = (Math.random() - 0.5) * 60;
  el.animate([
    { transform: `translate(${x}px, ${y}px) translate(-50%,-50%) scale(.4) rotate(0)`, opacity: 1 },
    { transform: `translate(${x + dx}px, ${y + dy}px) translate(-50%,-50%) scale(1) rotate(${rot}deg)`, opacity: 0 },
  ], { duration: 800 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => el.remove();
}
const heartHTML = (col, s) => `<svg width="${s}" height="${s}" viewBox="-.55 -.6 1.1 1"><path d="${HEART}" fill="${col}"/></svg>`;
function burst(x, y, n, gain) {
  const cols = ["#ff5c93", "#ff9bbf", "#ffb3cb", "#c49cff", "#ffd84d"];
  for (let i = 0; i < n; i++) particle(x, y, heartHTML(cols[(Math.random() * cols.length) | 0], 14 + Math.random() * 16));
  if (gain) particle(x, y - 20, `<span class="num">+${fmt(gain)}</span>`);
}

// ---------- tapping ----------
let combo = 0, streak = 0, lastTap = 0;
const comboEl = $("combo");
function gainAwws(g) {
  st.awws += g; st.prog += g;
  while (st.prog >= need(st.level)) { st.prog -= need(st.level); st.level++; levelUp(st.level); }
  dirty = true; save();
}
function levelUp(L) {
  toast(`♡ ${unlockText(L)}!`);
  chime();
  const r = $("stage").getBoundingClientRect();
  burst(r.width / 2, r.height * 0.45, 14);
}
function tap(px, py) {
  const now = performance.now();
  streak = now - lastTap < 450 ? streak + 1 : 0; lastTap = now;
  const prev = combo; combo = Math.min(4, Math.floor(streak / 12));
  const mult = 1 + combo, g = Math.ceil(perTap(st.level) * mult);
  boop();
  if (navigator.vibrate) navigator.vibrate(6);
  gainAwws(g);
  const r = $("stage").getBoundingClientRect();
  const x = px != null ? px - r.left : r.width / 2 + (Math.random() - 0.5) * 120;
  const y = py != null ? py - r.top : r.height * 0.5 + (Math.random() - 0.5) * 80;
  burst(x, y, 2 + combo, g);
  svg.animate([{ transform: "scale(1)" }, { transform: "scale(1.06, .94)" }, { transform: "scale(.98, 1.03)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
  if (combo > 0) {
    comboEl.textContent = `x${mult} COMBO`; comboEl.classList.add("on");
    if (combo !== prev) { comboEl.classList.remove("bump"); void comboEl.offsetWidth; comboEl.classList.add("bump"); }
  }
}

const btn = $("btn-cute");
btn.addEventListener("pointerdown", (e) => { e.preventDefault(); btn.classList.add("down"); tap(); });
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) btn.addEventListener(ev, () => btn.classList.remove("down"));
svg.addEventListener("pointerdown", (e) => { e.preventDefault(); tap(e.clientX, e.clientY); });
let keyHeld = false;
document.addEventListener("keydown", (e) => {
  if ((e.code === "Space" || e.code === "Enter") && !e.repeat && !keyHeld) {
    if (e.target.closest && e.target.closest("button") && e.target !== btn) return;
    e.preventDefault(); keyHeld = true; btn.classList.add("down"); tap();
  }
});
document.addEventListener("keyup", (e) => { if (e.code === "Space" || e.code === "Enter") { keyHeld = false; btn.classList.remove("down"); } });

function loop(now) {
  if (now - lastTap > 700 && combo > 0) { combo = 0; streak = 0; comboEl.classList.remove("on"); }
  if (dirty) render();
  requestAnimationFrame(loop);
}

// ---------- buttons ----------
const sndBtn = $("btn-sound");
const syncSnd = () => sndBtn.setAttribute("aria-pressed", String(!st.muted));
sndBtn.addEventListener("click", () => { st.muted = !st.muted; syncSnd(); save(); if (!st.muted) tone(660); });
syncSnd();

$("btn-share").addEventListener("click", async () => {
  const text = `🦌💖 My Baby Deer reached level ${st.level + 1} ("${pick(RANKS, st.level)}")! How cute can yours get?`;
  const url = location.href.split("#")[0].split("?")[0];
  try {
    if (navigator.share) { await navigator.share({ text, url }); return; }
    await navigator.clipboard.writeText(`${text} ${url}`); toast("Copied! Send it to a friend");
  } catch {}
});

const resetBtn = $("btn-reset"); let armed = 0;
resetBtn.addEventListener("click", () => {
  if (!armed) { resetBtn.textContent = "tap again to reset"; resetBtn.classList.add("armed"); armed = setTimeout(() => { armed = 0; resetBtn.textContent = "start over"; resetBtn.classList.remove("armed"); }, 2500); return; }
  clearTimeout(armed); armed = 0; resetBtn.textContent = "start over"; resetBtn.classList.remove("armed");
  st.level = 0; st.prog = 0; st.awws = 0; save(); dirty = true;
});

// ?level=N previews a level without touching the save
const qL = new URLSearchParams(location.search).get("level");
if (qL !== null) { preview = true; st.level = Math.max(0, parseInt(qL, 10) || 0); st.prog = 0; }

render();
requestAnimationFrame(loop);
