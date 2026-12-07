// LootRush private rooms: play with family and friends by a 5-letter code or a link.
//
//   import { openRoom, newCode, roomLink, shareRoom, playerId, playerName, setPlayerName, joinCodeFromURL } from '/lootrush-room.js';
//   const room = await openRoom({ game: 'sudoku', code: 'K7QXB', name: 'Mum' });
//   room.on('peers', list => ...)            // [{ pid, name, host, online }] everyone seen in the room, in join order
//   room.on('msg:move', (data, fromPid) => ...)
//   room.send('move', { ... })               // to everyone
//   room.send('hand', { ... }, toPid)        // addressed to one player (others ignore it)
//   room.leave()
//
// Transport: Supabase Realtime (WebSockets through a server), so phones on mobile data connect as
// reliably as laptops on Wi-Fi. Presence is the lobby; broadcast carries game messages.
// Games are host-authoritative: the host's browser holds the state and sends full snapshots.
// Note: messages addressed to one player still travel over the shared room channel, so a
// determined player could read other hands in their browser's devtools. Fine for family night.
import { LIVE, SUPABASE_CDN } from './lootrush-live.js';

const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => ALPH[(Math.random() * ALPH.length) | 0]).join('');
export const cleanCode = (s) => [...String(s || '').toUpperCase()].filter((c) => ALPH.includes(c)).join('').slice(0, 5);
export const joinCodeFromURL = () => { const q = new URLSearchParams(location.search); const c = cleanCode(q.get('join')); return c.length === 5 ? c : null; };

// a stable id per device (so a refresh or a locked phone gets its seat back) and a remembered name
const store = (() => { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; } })();
export const playerId = (() => { let id = store.getItem('lr_pid'); if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16); store.setItem('lr_pid', id); } return id; })();
export const playerName = () => store.getItem('lr_name') || '';
export const setPlayerName = (n) => store.setItem('lr_name', String(n || '').trim().slice(0, 14));

// the shareable link always opens the game on the LootRush site (inside play.html), whether we're embedded or not
export function roomLink(slug, code) {
  const base = location.origin.includes('github.io') || location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? location.origin : 'https://lootrushgames-oss.github.io';
  return `${base}/play.html?g=${encodeURIComponent(slug)}&join=${code}`;
}
export async function shareRoom(slug, code, title) {
  const url = roomLink(slug, code), text = `Join my ${title} game! Code ${code}`;
  try { if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); return 'copied'; } catch { /* */ }
  const ta = document.createElement('textarea'); ta.value = `${text}\n${url}`; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* */ } ta.remove(); return 'copied';
}

let sbPromise = null;
async function client() {
  if (!sbPromise) sbPromise = import(SUPABASE_CDN).then(({ createClient }) => createClient(LIVE.url, LIVE.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 20 } } }));
  return sbPromise;
}

export async function openRoom({ game, code, name, host = false, timeout = 12000 }) {
  const sb = await client();
  const ch = sb.channel(`room:${game}:${code}`, { config: { presence: { key: playerId }, broadcast: { self: false, ack: false } } });
  const handlers = {}; const emit = (t, ...a) => (handlers[t] || []).forEach((f) => { try { f(...a); } catch (e) { console.error(e); } });
  const joinedAt = Date.now(); let me = { pid: playerId, name: name || playerName() || 'Player', since: joinedAt, host };
  const seen = new Map();   // pid -> { pid, name, since, online }
  const peers = () => [...seen.values()].sort((a, b) => a.since - b.since || (a.pid < b.pid ? -1 : 1));
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState(); const online = new Set();
    for (const [pid, metas] of Object.entries(st)) { const m = metas[metas.length - 1] || {}; online.add(pid);
      const prev = seen.get(pid); seen.set(pid, { pid, name: m.name || prev?.name || 'Player', since: prev?.since ?? m.since ?? Date.now(), host: !!(m.host || prev?.host), online: true }); }
    for (const p of seen.values()) if (!online.has(p.pid)) p.online = false;
    emit('peers', peers());
  });
  ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (!payload || (payload.to && payload.to !== playerId)) return; emit('msg:' + payload.t, payload.d, payload.from); });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('Could not reach the game server. Check your connection and try again.')), timeout);
    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') { clearTimeout(to); await ch.track(me); res(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(to); rej(new Error('Could not join the room. Try again.')); }
    });
  });
  // keep presence honest when a phone sleeps/wakes
  const vis = () => { if (!document.hidden) ch.track(me).catch(() => {}); };
  document.addEventListener('visibilitychange', vis);
  return {
    code, game, me: playerId,
    on(t, f) { (handlers[t] = handlers[t] || []).push(f); return this; },
    send(t, d, to) { return ch.send({ type: 'broadcast', event: 'm', payload: { t, d, to: to || null, from: playerId } }); },
    rename(n) { me = { ...me, name: n }; ch.track(me).catch(() => {}); },
    peers,
    leave() { document.removeEventListener('visibilitychange', vis); try { ch.untrack(); } catch { /* */ } sb.removeChannel(ch); },
  };
}

// Keep a phone/tablet screen awake while it's hosting (best effort; ignored where unsupported).
export async function keepAwake() {
  let lock = null; const get = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* */ } };
  await get(); document.addEventListener('visibilitychange', () => { if (!document.hidden && (!lock || lock.released)) get(); });
}
