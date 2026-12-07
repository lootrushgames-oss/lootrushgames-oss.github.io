// LootRush family lobby: name -> host a game (get a code + share link) or join by code/link -> waiting room.
// Shared by every multiplayer LootRush game so the flow is the same everywhere.
//
//   import { lobby } from '/lootrush-lobby.js';
//   const L = lobby({
//     slug: 'sudoku', title: 'Sudoku Squad', min: 1, max: 8,
//     solo: { label: 'Play solo', run: () => startSolo() },      // optional extra button on the first screen
//     options: (el, isHost) => { ... },                          // optional: host settings rendered in the waiting room
//     onReady: (L) => { ... },   // room open (host or guest). Wire L.room.on(...) here.
//     onStart: (L) => { ... },   // host pressed Start
//   });
//   L.hide() / L.show()  ·  L.room  ·  L.isHost  ·  L.code  ·  L.players() (online, join order)  ·  L.toast(text)
// Theme with CSS variables on :root: --lb-bg, --lb-card, --lb-ink, --lb-accent, --lb-accent-ink, --lb-font.
import { openRoom, newCode, cleanCode, joinCodeFromURL, playerName, setPlayerName, shareRoom, roomLink, keepAwake, playerId } from './lootrush-room.js';

const CSS = `
.lb{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--lb-bg,#f6f1e7);font-family:var(--lb-font,system-ui,sans-serif);color:var(--lb-ink,#17140f);overflow:auto}
.lb[hidden]{display:none}
.lb-card{width:min(420px,100%);background:var(--lb-card,#fff);border-radius:20px;padding:22px 20px;box-shadow:0 10px 40px rgba(0,0,0,.12);text-align:center}
.lb h1{margin:0 0 4px;font-size:1.7rem;line-height:1.1}
.lb .sub{margin:0 0 18px;color:color-mix(in srgb,var(--lb-ink,#17140f) 60%,transparent);font-size:.95rem}
.lb label{display:block;text-align:left;font-weight:700;font-size:.8rem;letter-spacing:.06em;text-transform:uppercase;margin:12px 0 6px;opacity:.7}
.lb input{width:100%;box-sizing:border-box;font:inherit;font-size:1.1rem;padding:12px 14px;border-radius:12px;border:2px solid color-mix(in srgb,var(--lb-ink,#17140f) 15%,transparent);background:#fff;color:#17140f}
.lb input:focus{outline:none;border-color:var(--lb-accent,#2340ff)}
.lb input.code{text-transform:uppercase;letter-spacing:.35em;text-align:center;font-weight:800;font-size:1.5rem}
.lb button{font:inherit;font-weight:800;font-size:1.05rem;border:0;border-radius:999px;padding:14px 18px;width:100%;margin-top:10px;cursor:pointer;background:var(--lb-accent,#2340ff);color:var(--lb-accent-ink,#fff);min-height:48px}
.lb button.ghost{background:transparent;color:inherit;border:2px solid color-mix(in srgb,var(--lb-ink,#17140f) 18%,transparent)}
.lb button:disabled{opacity:.45;cursor:default}
.lb .row{display:flex;gap:8px}.lb .row>*{flex:1}
.lb .or{margin:16px 0 4px;font-size:.8rem;opacity:.55;font-weight:700;letter-spacing:.08em}
.lb .bigcode{font-size:2.6rem;font-weight:900;letter-spacing:.18em;margin:4px 0 2px}
.lb .link{font-size:.8rem;opacity:.6;word-break:break-all;margin-bottom:6px}
.lb ul{list-style:none;padding:0;margin:8px 0 0;text-align:left}
.lb li{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:12px;background:color-mix(in srgb,var(--lb-ink,#17140f) 5%,transparent);margin-top:6px;font-weight:700}
.lb li .dot{width:12px;height:12px;border-radius:50%;flex:none}
.lb li .tag{margin-left:auto;font-size:.72rem;opacity:.6;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.lb li.off{opacity:.45}
.lb .opts{margin-top:12px;text-align:left}
.lb .err{color:#d33a2f;font-weight:700;min-height:1.2em;margin-top:8px;font-size:.9rem}
.lb .wait{margin-top:14px;font-weight:700;opacity:.7}
.lb-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1001;background:#17140f;color:#fff;padding:10px 16px;border-radius:999px;font:700 .95rem var(--lb-font,system-ui,sans-serif);box-shadow:0 6px 20px rgba(0,0,0,.25);transition:opacity .3s;pointer-events:none}
`;
export const COLORS = ['#e4572e', '#2e86de', '#17a589', '#f1a208', '#8e44ad', '#d63384', '#5d6d7e', '#6ab04c', '#00a8b5', '#b9770e'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function lobby(o) {
  const { slug, title, min = 1, max = 8 } = o;
  if (!document.getElementById('lb-css')) { const st = document.createElement('style'); st.id = 'lb-css'; st.textContent = CSS; document.head.appendChild(st); }
  const el = document.createElement('div'); el.className = 'lb'; document.body.appendChild(el);
  let toastEl = null, toastT = 0;
  const L = {
    room: null, isHost: false, code: null, started: false,
    hide() { el.hidden = true; }, show() { el.hidden = false; if (L.room) waiting(); else home(); },
    players: () => (L.room ? L.room.peers().filter((p) => p.online) : []),
    allPlayers: () => (L.room ? L.room.peers() : []),
    hostPid: () => (L.room ? (L.room.peers().find((p) => p.host) || {}).pid : null),
    color: (pid) => COLORS[Math.max(0, L.allPlayers().findIndex((p) => p.pid === pid)) % COLORS.length],
    toast(text, ms = 2200) { if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'lb-toast'; document.body.appendChild(toastEl); }
      toastEl.textContent = text; toastEl.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.style.opacity = 0), ms); },
    share: () => shareRoom(slug, L.code, title).then((r) => r === 'copied' && L.toast('Link copied! Paste it to your family.')),
    leave() { try { L.room?.leave(); } catch { /* */ } L.room = null; L.isHost = false; L.code = null; localStorage.removeItem('lr_room:' + slug); history.replaceState(null, '', location.pathname); home(); el.hidden = false; },
    refreshWaiting: () => { if (L.room && !el.hidden) waiting(); },
  };
  const saved = () => { try { const s = JSON.parse(localStorage.getItem('lr_room:' + slug) || 'null'); return s && Date.now() - s.t < 6 * 3600e3 ? s : null; } catch { return null; } };

  async function enter(code, host) {
    const name = (el.querySelector('#lb-name')?.value || playerName() || '').trim();
    if (!name) { el.querySelector('.err').textContent = 'Type your name first.'; el.querySelector('#lb-name')?.focus(); return; }
    setPlayerName(name); el.querySelector('.err').textContent = ''; el.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      const room = await openRoom({ game: slug, code, name, host });
      L.room = room; L.code = code; L.isHost = host;
      localStorage.setItem('lr_room:' + slug, JSON.stringify({ code, host, t: Date.now() }));
      const u = new URL(location.href); u.searchParams.set('join', code); history.replaceState(null, '', u);
      room.on('peers', () => { if (!el.hidden) waiting(); o.onPeers && o.onPeers(L); });
      if (host) keepAwake();
      o.onReady && o.onReady(L);
      if (!L.started) waiting();
    } catch (e) { home(); el.querySelector('.err').textContent = e.message || 'Could not connect.'; }
  }

  function home() {
    const s = saved(), urlCode = joinCodeFromURL();
    el.innerHTML = `<div class="lb-card"><h1>${esc(title)}</h1><p class="sub">${esc(o.tagline || 'Play together with family and friends.')}</p>
      <label for="lb-name">Your name</label><input id="lb-name" maxlength="14" autocomplete="nickname" placeholder="e.g. Grandma" value="${esc(playerName())}">
      ${s && s.code !== urlCode ? `<button id="lb-back">Back to your game (${s.code})</button>` : ''}
      ${urlCode ? `<button id="lb-joinurl">Join game ${urlCode}</button>` : `<button id="lb-host">Host a family game</button>`}
      <div class="or">${urlCode ? 'OR' : 'OR JOIN ONE'}</div>
      <div class="row"><input id="lb-code" class="code" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off" inputmode="text"><button id="lb-join" class="ghost" style="margin-top:0;flex:0 0 96px">Join</button></div>
      ${urlCode ? `<button id="lb-host" class="ghost">Host a new game instead</button>` : ''}
      ${o.solo ? `<button id="lb-solo" class="ghost">${esc(o.solo.label)}</button>` : ''}
      <div class="err"></div></div>`;
    const q = (s2) => el.querySelector(s2);
    q('#lb-host').onclick = () => enter(newCode(), true);
    q('#lb-join').onclick = () => { const c = cleanCode(q('#lb-code').value); if (c.length !== 5) { q('.err').textContent = 'Codes are 5 letters and numbers.'; return; } enter(c, false); };
    q('#lb-code').onkeydown = (e) => { if (e.key === 'Enter') q('#lb-join').click(); };
    q('#lb-code').oninput = (e) => { e.target.value = cleanCode(e.target.value); };
    if (q('#lb-joinurl')) q('#lb-joinurl').onclick = () => enter(urlCode, s && s.code === urlCode ? s.host : false);
    if (q('#lb-back')) q('#lb-back').onclick = () => enter(s.code, s.host);
    if (q('#lb-solo')) q('#lb-solo').onclick = () => { const n = q('#lb-name').value.trim(); if (n) setPlayerName(n); L.hide(); o.solo.run(); };
  }

  function waiting() {
    const ps = L.allPlayers(), online = ps.filter((p) => p.online), host = ps.find((p) => p.host);
    const enough = online.length >= min, full = online.length > max;
    el.innerHTML = `<div class="lb-card"><h1>${esc(title)}</h1>
      <p class="sub">${L.isHost ? 'Share this code or link with your family.' : `You're in ${esc(host ? host.name : 'the')}${host ? "'s" : ''} game.`}</p>
      <div class="bigcode">${L.code}</div><div class="link">${esc(roomLink(slug, L.code))}</div>
      <div class="row"><button id="lb-share">Share link</button><button id="lb-copy" class="ghost">Copy</button></div>
      <label>Players (${online.length}${max ? ' / ' + max : ''})</label>
      <ul>${ps.map((p) => `<li class="${p.online ? '' : 'off'}"><span class="dot" style="background:${L.color(p.pid)}"></span>${esc(p.name)}${p.pid === playerId ? ' (you)' : ''}<span class="tag">${p.host ? 'host' : p.online ? '' : 'away'}</span></li>`).join('')}</ul>
      <div class="opts"></div>
      ${L.isHost ? `<button id="lb-start" ${enough && !full ? '' : 'disabled'}>${full ? `Too many players (max ${max})` : enough ? (o.startLabel || 'Start game') : `Need ${min} players`}</button>`
        : `<div class="wait">${host && host.online ? `Waiting for ${esc(host.name)} to start…` : 'Waiting for the host…'}</div>`}
      <button id="lb-leave" class="ghost">Leave</button></div>`;
    const q = (s) => el.querySelector(s);
    q('#lb-share').onclick = L.share;
    q('#lb-copy').onclick = () => navigator.clipboard.writeText(roomLink(slug, L.code)).then(() => L.toast('Link copied!'), () => L.toast(L.code));
    q('#lb-leave').onclick = () => L.leave();
    if (o.options) o.options(q('.opts'), L.isHost, L);
    if (q('#lb-start')) q('#lb-start').onclick = () => { L.started = true; o.onStart && o.onStart(L); };
  }

  home();
  // straight in when the link was opened and we already know their name
  const urlCode = joinCodeFromURL(), s = saved();
  if (urlCode && playerName()) enter(urlCode, !!(s && s.code === urlCode && s.host));
  return L;
}
