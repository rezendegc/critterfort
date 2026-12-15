// P2P networking: PeerJS (public broker only for signalling) + Metered STUN/TURN.
// Star topology: clients <-> host. Host is authoritative for world state.
const PREFIX = 'critterfort-';
const TURN_USER = 'e6984c9fac365053cc5a9144', TURN_PASS = '219j6TLp7a0y2xXT';
const ICE = [
  { urls: 'stun:stun.relay.metered.ca:80' },
  { urls: 'turn:global.relay.metered.ca:80', username: TURN_USER, credential: TURN_PASS },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: TURN_USER, credential: TURN_PASS },
  { urls: 'turn:global.relay.metered.ca:443', username: TURN_USER, credential: TURN_PASS },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: TURN_USER, credential: TURN_PASS },
];

export const Net = {
  isHost: false, online: false, peer: null, conns: new Map(), hostConn: null, code: null, myId: null,
  stats: { out: 0, in: 0, nOut: 0, nIn: 0, t0: performance.now() },
  _count(dir, m) { const n = JSON.stringify(m).length; if (dir) { this.stats.out += n; this.stats.nOut++; } else { this.stats.in += n; this.stats.nIn++; } },
  resetStats() { this.stats = { out: 0, in: 0, nOut: 0, nIn: 0, t0: performance.now() }; },
  onMessage: null,   // (fromId, msg)
  onJoin: null,      // (id) host side, after hello
  onLeave: null,     // (id)
  onDisconnect: null,// client lost host
  _nextId: 1,

  randomCode() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  },

  offline() { this.isHost = true; this.online = false; this.myId = 'h'; this.code = null; },

  // pref: the host's usual room code, so friends can reuse the same invite link every time.
  // If it is still held (an old tab, or the server hasn't freed it yet) we wait and retry, then fall back to a random one.
  host(pref) {
    return new Promise((resolve, reject) => {
      if (!window.Peer) { reject(new Error('PeerJS failed to load')); return; }
      this.isHost = true; this.myId = 'h';
      const tryOpen = (attempt) => {
        const usePref = pref && attempt < 4;
        const code = usePref ? pref : this.randomCode();
        const peer = new Peer(PREFIX + code, { config: { iceServers: ICE } });
        let opened = false;
        peer.on('open', () => { opened = true; this.peer = peer; this.code = code; this.online = true; resolve(code); });
        peer.on('error', (e) => {
          if (!opened && e.type === 'unavailable-id' && attempt < 8) { peer.destroy(); setTimeout(() => tryOpen(attempt + 1), usePref ? 2500 : 0); }
          else if (!opened) reject(e); else console.warn('peer error', e);
        });
        peer.on('connection', (c) => this._hostConn(c));
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
      };
      tryOpen(0);
    });
  },

  _hostConn(c) {
    let id = null;
    c.on('data', (m) => {
      if (!id) {
        if (m && m.t === 'hello') {
          if (this.conns.size >= 3) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
          id = 'p' + (this._nextId++);
          c._pid = id; this.conns.set(id, c);
          c.send({ t: 'welcome', id });
          this.onJoin && this.onJoin(id, m);
        }
        return;
      }
      this._count(0, m); this.onMessage && this.onMessage(id, m);
    });
    const gone = () => { if (id && this.conns.get(id) === c) { this.conns.delete(id); this.onLeave && this.onLeave(id); } };
    c.on('close', gone); c.on('error', gone);
  },

  join(code, hello) {
    return new Promise((resolve, reject) => {
      if (!window.Peer) { reject(new Error('PeerJS failed to load')); return; }
      this.isHost = false;
      const peer = new Peer({ config: { iceServers: ICE } });
      this.peer = peer;
      let done = false;
      const fail = (e) => { if (!done) { done = true; reject(e); } };
      const timer = setTimeout(() => fail(new Error('Timed out. Check the code.')), 15000);
      peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? new Error('No game with that code.') : e));
      peer.on('open', () => {
        const c = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
        this.hostConn = c;
        c.on('open', () => c.send(hello));
        c.on('data', (m) => {
          if (!done) {
            if (m.t === 'welcome') { done = true; clearTimeout(timer); this.myId = m.id; this.code = code.toUpperCase(); this.online = true; resolve(m.id); }
            else if (m.t === 'full') fail(new Error('That game is full (4 max).'));
            return;
          }
          this._count(0, m); this.onMessage && this.onMessage('h', m);
        });
        c.on('close', () => { if (done) { this.online = false; this.onDisconnect && this.onDisconnect(); } else fail(new Error('Connection closed')); });
      });
    });
  },

  // client -> host (host: loops back to itself)
  send(m) {
    if (this.isHost) { this.onMessage && this.onMessage(this.myId, m); return; }
    if (this.hostConn && this.hostConn.open) { this._count(1, m); this.hostConn.send(m); }
  },
  // host -> all clients
  broadcast(m, except) {
    if (!this.isHost) return;
    for (const [id, c] of this.conns) if (id !== except && c.open) { this._count(1, m); c.send(m); }
  },
  sendTo(id, m) { const c = this.conns.get(id); if (c && c.open) { this._count(1, m); c.send(m); } },
};

// Timer that keeps ticking in a background tab (setInterval in a Worker isn't throttled to 1 Hz).
export function workerTimer(ms, fn) {
  const src = `setInterval(()=>postMessage(0),${ms})`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  w.onmessage = fn;
  return () => w.terminate();
}
