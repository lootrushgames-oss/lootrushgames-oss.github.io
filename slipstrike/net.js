// Peer-to-peer networking. One player's browser hosts the match (bots, scores, damage);
// everyone else connects to it directly over WebRTC. The public PeerJS server is only used
// to introduce peers to each other. Room ids: public rooms are numbered slots, private
// rooms use a 5-letter code that can be shared as a link.
/* global Peer */
const PREFIX = 'slipstrike-v2-';
const PUB_SLOTS = 8;
const ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => ALPH[(Math.random() * ALPH.length) | 0]).join('');
export const netAvailable = () => typeof Peer !== 'undefined';

function makePeer(id) {
  return new Promise((res, rej) => {
    let opened = false;
    const p = id ? new Peer(PREFIX + id, { debug: 0 }) : new Peer({ debug: 0 });
    const to = setTimeout(() => { if (!opened) { rej(new Error('timeout')); try { p.destroy(); } catch { /* */ } } }, 9000);
    p.on('open', () => { opened = true; clearTimeout(to); res(p); });
    p.on('error', e => { if (!opened) { clearTimeout(to); rej(e); try { p.destroy(); } catch { /* */ } } });
  });
}

export class Net {
  constructor() { this.reset(); this.handlers = {}; }
  reset() { this.mode = 'offline'; this.peer = null; this.conns = new Map(); this.host = null; this.room = null; this.isPrivate = false; }
  on(t, fn) { this.handlers[t] = fn; }
  emit(t, ...a) { this.handlers[t]?.(...a); }
  get online() { return this.mode !== 'offline'; }

  // ------------------------------------------------ host
  async hostRoom(room, isPrivate) {
    const p = await makePeer(room);
    this.peer = p; this.mode = 'host'; this.room = room; this.isPrivate = isPrivate;
    p.on('connection', conn => {
      conn.on('data', d => this.emit('hostData', conn, d));
      conn.on('close', () => { if (this.conns.delete(conn.peer)) this.emit('leave', conn.peer); });
      conn.on('error', () => {});
    });
    p.on('disconnected', () => { try { p.reconnect(); } catch { /* */ } });
    p.on('error', () => {});
    return room;
  }
  accept(conn) { this.conns.set(conn.peer, conn); }
  send(conn, msg) { try { if (conn && conn.open) conn.send(msg); } catch { /* */ } }
  broadcast(msg, except) { for (const c of this.conns.values()) if (c !== except) this.send(c, msg); }
  connFor(id) { return this.conns.get(id); }

  // ------------------------------------------------ client
  // Try one or more rooms at once; resolve with the first that welcomes us.
  async joinAny(rooms, hello, timeout = 5000) {
    const p = await makePeer(null);
    return new Promise((res, rej) => {
      let done = false, pending = rooms.length;
      const fail = () => { if (--pending <= 0 && !done) { done = true; clearTimeout(to); try { p.destroy(); } catch { /* */ } rej(new Error('no-room')); } };
      const to = setTimeout(() => { if (!done) { done = true; try { p.destroy(); } catch { /* */ } rej(new Error('no-room')); } }, timeout);
      p.on('error', e => { if (e.type === 'peer-unavailable') fail(); });
      for (const room of rooms) {
        const conn = p.connect(PREFIX + room, { reliable: true, serialization: 'json' });
        let answered = false;
        conn.on('open', () => conn.send(hello));
        conn.on('data', d => {
          if (answered) { if (this.host === conn) this.emit('clientData', d); return; }
          answered = true;
          if (d.t === 'full' || done) { conn.close(); fail(); return; }
          if (d.t === 'welcome') {
            done = true; clearTimeout(to);
            this.peer = p; this.host = conn; this.mode = 'client'; this.room = room; this.isPrivate = !!d.private;
            conn.on('close', () => { if (this.host === conn) this.emit('hostLost'); });
            res(d);
          }
        });
        conn.on('error', () => fail());
      }
    });
  }
  sendHost(msg) { this.send(this.host, msg); }

  // ------------------------------------------------ matchmaking
  async quickPlay(hello) {
    const slots = Array.from({ length: PUB_SLOTS }, (_, i) => 'pub-' + (i + 1));
    try { return { joined: await this.joinAny(slots, hello, 4500) }; } catch { /* nobody to join: host one */ }
    for (const s of slots) {
      try { await this.hostRoom(s, false); return { hosting: s }; }
      catch (e) { if (e.type !== 'unavailable-id') throw e; }
    }
    throw new Error('All public rooms are full. Try again in a minute.');
  }
  async createPrivate() {
    for (let i = 0; i < 4; i++) {
      const code = newCode();
      try { await this.hostRoom('c-' + code, true); return code; } catch (e) { if (e.type !== 'unavailable-id') throw e; }
    }
    throw new Error('Could not create a game. Try again.');
  }
  async joinCode(code, hello) { return this.joinAny(['c-' + code.toUpperCase().trim()], hello, 7000); }

  leave() {
    try { this.host?.close(); } catch { /* */ }
    for (const c of this.conns.values()) try { c.close(); } catch { /* */ }
    try { this.peer?.destroy(); } catch { /* */ }
    this.reset();
  }
}
