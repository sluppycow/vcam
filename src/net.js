// VCAM Online Co-op Networking (up to 4 players: 1 Host + 3 Clients)
// Default transport: PeerJS WebRTC DataChannel (self-hosted lib/peerjs.min.js)
// Local same-origin testing transport: ?mp=local uses BroadcastChannel with identical protocol

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'vcam-coop-';
const MAX_PLAYERS = 4;
const HEARTBEAT_MS = 2000;
const TIMEOUT_MS = 25000;
const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function genCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
  return c;
}

export function cleanCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

export function defaultCallsign() {
  try {
    const saved = localStorage.getItem('vcam.callsign');
    if (saved && saved.trim()) return saved.trim().toUpperCase().slice(0, 12);
  } catch (e) {}
  return 'OP-' + (1 + ((Math.random() * 89) | 0));
}

export function saveCallsign(name) {
  const clean = String(name || '').trim().toUpperCase().replace(/[^A-Z0-9\-_ ]/g, '').slice(0, 12) || 'OP-1';
  try { localStorage.setItem('vcam.callsign', clean); } catch (e) {}
  return clean;
}

const isLocalMode = () => {
  try { return new URLSearchParams(location.search).get('mp') === 'local'; } catch (e) { return false; }
};

class CoopNet {
  constructor() {
    this.active = false;
    this.inGame = false;
    this.isHost = false;
    this.code = '';
    this.myId = '';
    this.mySlot = 0;
    this.myCallsign = defaultCallsign();
    this.myLoadout = null;
    this.levelId = 'gas';
    this.roster = []; // [{ id, slot, callsign, loadout, isHost, ready }]
    this.remoteStates = new Map(); // id -> state packet
    this.transport = 'none'; // 'peerjs' | 'local' | 'none'

    this._peer = null;
    this._conns = new Map(); // peerId -> DataConnection (host) or single host conn (client)
    this._bc = null; // BroadcastChannel when ?mp=local
    this._lastSeen = new Map(); // peerId -> timestamp
    this._hbTimer = null;
    this._listeners = new Map();
    this._lastStateSend = 0;
    this._lastWorldSend = 0;

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (this.active) this._sendLeave();
      });
    }
  }

  on(ev, fn) {
    if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
    this._listeners.get(ev).add(fn);
    return () => this._listeners.get(ev)?.delete(fn);
  }

  _emit(ev, data) {
    const set = this._listeners.get(ev);
    if (!set) return;
    for (const fn of set) {
      try { fn(data); } catch (e) { console.error('[net]', ev, e); }
    }
  }

  _status(text, kind = '') {
    this._emit('status', { text, kind });
  }

  _startHeartbeat() {
    clearInterval(this._hbTimer);
    this._lastHbTick = performance.now();
    this._hbTimer = setInterval(() => {
      if (!this.active) return;
      const now = performance.now();
      const gap = now - (this._lastHbTick || now);
      this._lastHbTick = now;
      if (gap > HEARTBEAT_MS * 2) {
        for (const k of this._lastSeen.keys()) this._lastSeen.set(k, now);
      }
      if (this.isHost) {
        this._broadcast({ type: 'ping', t: now });
        // Check client timeouts
        for (const p of [...this.roster]) {
          if (p.isHost) continue;
          const last = this._lastSeen.get(p.id) || now;
          if (now - last > TIMEOUT_MS) this._removeClient(p.id, 'TIMEOUT');
        }
      } else {
        this._sendToHost({ type: 'pong', id: this.myId, t: now });
        const last = this._lastSeen.get('HOST') || now;
        if (now - last > TIMEOUT_MS + 3000) {
          this._handleHostDisconnect('HOST CONNECTION LOST');
        }
      }
    }, HEARTBEAT_MS);
  }

  _nextSlot() {
    const used = new Set(this.roster.map((p) => p.slot));
    for (let s = 0; s < MAX_PLAYERS; s++) if (!used.has(s)) return s;
    return -1;
  }

  // ---------- HOST ----------
  async hostRoom(callsign, loadout, levelId = 'gas', fixedCode = null) {
    this.leaveRoom(true);
    this.myCallsign = saveCallsign(callsign);
    this.myLoadout = Object.assign({}, loadout);
    this.levelId = levelId;
    this.isHost = true;
    this.inGame = false;
    this.mySlot = 0;
    this.code = cleanCode(fixedCode) || genCode();

    if (isLocalMode()) {
      return this._hostLocal();
    }
    return this._hostPeerJS();
  }

  _hostLocal() {
    this.transport = 'local';
    this.myId = 'HOST';
    this.active = true;
    this.roster = [{
      id: this.myId, slot: 0, callsign: this.myCallsign,
      loadout: Object.assign({}, this.myLoadout), isHost: true, ready: true,
    }];
    this._bc = new BroadcastChannel(PEER_PREFIX + this.code);
    this._bc.onmessage = (e) => {
      const msg = e.data;
      if (!msg || msg._from === this.myId) return;
      if (msg._to && msg._to !== 'HOST' && msg._to !== '*') return;
      this._onHostMessage(msg._from, msg);
    };
    this._startHeartbeat();
    this._status('ROOM OPEN · LOCAL LINK', 'green');
    this._emit('roster', this.roster);
    return Promise.resolve({ code: this.code });
  }

  _hostPeerJS(attempt = 0) {
    return new Promise((resolve, reject) => {
      const PeerCtor = typeof window !== 'undefined' ? window.Peer : null;
      if (!PeerCtor) {
        const err = new Error('PeerJS library not loaded');
        this._status('NETWORK LIB UNAVAILABLE', 'red');
        return reject(err);
      }
      this.transport = 'peerjs';
      const peerId = PEER_PREFIX + this.code;
      this._status('OPENING ROOM ' + this.code + '...', 'amber');
      let settled = false;
      const peer = new PeerCtor(peerId, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this._peer = peer;

      peer.on('open', (id) => {
        if (settled) return;
        settled = true;
        this.myId = id;
        this.active = true;
        this.roster = [{
          id: this.myId, slot: 0, callsign: this.myCallsign,
          loadout: Object.assign({}, this.myLoadout), isHost: true, ready: true,
        }];
        this._startHeartbeat();
        this._status('ROOM OPEN · SHARE CODE ' + this.code, 'green');
        this._emit('roster', this.roster);
        resolve({ code: this.code });
      });

      peer.on('connection', (conn) => {
        conn.on('open', () => {
          if (this.roster.length >= MAX_PLAYERS) {
            try { conn.send({ type: 'reject', reason: 'ROOM FULL (4/4)' }); } catch (e) {}
            setTimeout(() => { try { conn.close(); } catch (e) {} }, 250);
            return;
          }
          this._conns.set(conn.peer, conn);
          this._lastSeen.set(conn.peer, performance.now());
        });
        conn.on('data', (msg) => this._onHostMessage(conn.peer, msg));
        conn.on('close', () => this._removeClient(conn.peer, 'LEFT'));
        conn.on('error', () => this._removeClient(conn.peer, 'ERR'));
      });

      peer.on('error', (err) => {
        if (!settled) {
          if (err && err.type === 'unavailable-id' && attempt < 4) {
            try { peer.destroy(); } catch (e) {}
            this.code = genCode();
            this._hostPeerJS(attempt + 1).then(resolve, reject);
            return;
          }
          settled = true;
          const msg = err?.type === 'network' || err?.type === 'server-error'
            ? 'SIGNALING SERVER UNREACHABLE'
            : (err?.message || 'HOST FAILED');
          this._status(msg, 'red');
          this.leaveRoom(true);
          reject(new Error(msg));
        } else {
          this._status('LINK NOTICE: ' + (err?.type || 'ERROR'), 'amber');
        }
      });

      peer.on('disconnected', () => {
        if (this.active && this._peer === peer && !peer.destroyed) {
          try { peer.reconnect(); } catch (e) {}
        }
      });
    });
  }

  _onHostMessage(fromId, msg) {
    if (!msg || typeof msg !== 'object') return;
    this._lastSeen.set(fromId, performance.now());

    if (msg.type === 'hello') {
      const existing = this.roster.find((p) => p.id === fromId);
      if (!existing && this.roster.length >= MAX_PLAYERS) {
        this._sendToPeer(fromId, { type: 'reject', reason: 'ROOM FULL (4/4)' });
        return;
      }
      if (existing) {
        existing.callsign = saveCallsign(msg.callsign);
        existing.loadout = Object.assign({}, msg.loadout);
      } else {
        const slot = this._nextSlot();
        if (slot < 0) {
          this._sendToPeer(fromId, { type: 'reject', reason: 'ROOM FULL (4/4)' });
          return;
        }
        this.roster.push({
          id: fromId,
          slot,
          callsign: String(msg.callsign || ('OP-' + (slot + 1))).toUpperCase().slice(0, 12),
          loadout: Object.assign({}, msg.loadout),
          isHost: false,
          ready: true,
        });
      }
      const entry = this.roster.find((p) => p.id === fromId);
      this._sendToPeer(fromId, {
        type: 'welcome',
        slot: entry.slot,
        levelId: this.levelId,
        roster: this.roster,
        inGame: this.inGame,
        seed: this._deploySeed || null,
      });
      this._broadcast({ type: 'roster', roster: this.roster, levelId: this.levelId });
      this._emit('roster', this.roster);
      this._status('SQUAD ' + this.roster.length + '/' + MAX_PLAYERS + ' · ' + entry.callsign + ' JOINED', 'green');
      return;
    }

    if (msg.type === 'leave') {
      this._removeClient(fromId, 'LEFT');
      return;
    }

    if (msg.type === 'pong') return;

    if (msg.type === 'loadout') {
      const entry = this.roster.find((p) => p.id === fromId);
      if (entry) {
        entry.loadout = Object.assign({}, msg.loadout);
        if (msg.callsign) entry.callsign = String(msg.callsign).toUpperCase().slice(0, 12);
        this._broadcast({ type: 'roster', roster: this.roster, levelId: this.levelId });
        this._emit('roster', this.roster);
      }
      return;
    }

    if (msg.type === 'state') {
      const st = Object.assign({}, msg.s, { id: fromId });
      this.remoteStates.set(fromId, st);
      this._emit('state', st);
      // Relay to other clients
      this._broadcast({ type: 'state', s: st }, fromId);
      return;
    }

    if (msg.type === 'shoot') {
      const ev = Object.assign({}, msg.e, { id: fromId });
      this._emit('shoot', ev);
      this._broadcast({ type: 'shoot', e: ev }, fromId);
      return;
    }

    if (msg.type === 'action') {
      const ev = Object.assign({}, msg.e, { id: fromId });
      this._emit('action', ev);
      return;
    }

    if (msg.type === 'ff_hit') {
      const ev = Object.assign({}, msg.e, { fromId });
      if (ev.targetId === this.myId || ev.targetId === 'HOST') {
        this._emit('ff_hit', ev);
      } else if (ev.targetId) {
        this._sendToPeer(ev.targetId, { type: 'ff_hit', e: ev });
      }
      return;
    }
  }

  _removeClient(peerId, reason) {
    const idx = this.roster.findIndex((p) => p.id === peerId);
    const conn = this._conns.get(peerId);
    if (conn) {
      try { conn.close(); } catch (e) {}
      this._conns.delete(peerId);
    }
    this._lastSeen.delete(peerId);
    this.remoteStates.delete(peerId);
    if (idx >= 0) {
      const [removed] = this.roster.splice(idx, 1);
      this._broadcast({ type: 'roster', roster: this.roster, levelId: this.levelId });
      this._emit('playerLeft', removed);
      this._emit('roster', this.roster);
      this._status(removed.callsign + ' DISCONNECTED (' + reason + ')', 'amber');
    }
  }

  // ---------- CLIENT ----------
  async joinRoom(code, callsign, loadout) {
    this.leaveRoom(true);
    const clean = cleanCode(code);
    if (clean.length !== 4) {
      const msg = 'ENTER 4-CHAR ROOM CODE';
      this._status(msg, 'red');
      throw new Error(msg);
    }
    this.myCallsign = saveCallsign(callsign);
    this.myLoadout = Object.assign({}, loadout);
    this.isHost = false;
    this.inGame = false;
    this.code = clean;

    if (isLocalMode()) {
      return this._joinLocal();
    }
    return this._joinPeerJS();
  }

  _joinLocal() {
    return new Promise((resolve, reject) => {
      this.transport = 'local';
      this.myId = 'local-' + Math.random().toString(36).slice(2, 9);
      let settled = false;
      this._status('CONNECTING TO ' + this.code + '...', 'amber');
      this._bc = new BroadcastChannel(PEER_PREFIX + this.code);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.leaveRoom(true);
        const msg = 'ROOM ' + this.code + ' NOT FOUND';
        this._status(msg, 'red');
        reject(new Error(msg));
      }, 4500);

      this._bc.onmessage = (e) => {
        const msg = e.data;
        if (!msg || msg._from === this.myId) return;
        if (msg._to && msg._to !== this.myId && msg._to !== '*') return;
        if (!settled && msg.type === 'welcome') {
          settled = true;
          clearTimeout(timer);
          this.active = true;
          this.mySlot = msg.slot;
          this.levelId = msg.levelId || 'gas';
          this.roster = msg.roster || [];
          this._lastSeen.set('HOST', performance.now());
          this._startHeartbeat();
          this._status('CONNECTED · WAITING FOR HOST', 'green');
          this._emit('roster', this.roster);
          this._emit('level', this.levelId);
          resolve({ code: this.code, slot: this.mySlot, levelId: this.levelId, roster: this.roster });
          if (msg.inGame) {
            this._emit('deploy', { seed: msg.seed, levelId: this.levelId, roster: this.roster });
          }
          return;
        }
        if (!settled && msg.type === 'reject') {
          settled = true;
          clearTimeout(timer);
          const reason = msg.reason || 'REJECTED';
          this.leaveRoom(true);
          this._status(reason, 'red');
          reject(new Error(reason));
          return;
        }
        this._onClientMessage(msg);
      };

      this._sendToHost({
        type: 'hello',
        callsign: this.myCallsign,
        loadout: this.myLoadout,
      });
    });
  }

  _joinPeerJS() {
    return new Promise((resolve, reject) => {
      const PeerCtor = typeof window !== 'undefined' ? window.Peer : null;
      if (!PeerCtor) {
        const err = new Error('PeerJS library not loaded');
        this._status('NETWORK LIB UNAVAILABLE', 'red');
        return reject(err);
      }
      this.transport = 'peerjs';
      this._status('CONNECTING TO ' + this.code + '...', 'amber');
      let settled = false;
      const peer = new PeerCtor(undefined, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this._peer = peer;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.leaveRoom(true);
        const msg = 'ROOM ' + this.code + ' TIMED OUT';
        this._status(msg, 'red');
        reject(new Error(msg));
      }, 12000);

      peer.on('open', (id) => {
        this.myId = id;
        const conn = peer.connect(PEER_PREFIX + this.code, { reliable: true });
        this._conns.set('HOST', conn);

        conn.on('open', () => {
          this._lastSeen.set('HOST', performance.now());
          conn.send({
            type: 'hello',
            callsign: this.myCallsign,
            loadout: this.myLoadout,
          });
        });

        conn.on('data', (msg) => {
          if (!settled && msg && msg.type === 'welcome') {
            settled = true;
            clearTimeout(timer);
            this.active = true;
            this.mySlot = msg.slot;
            this.levelId = msg.levelId || 'gas';
            this.roster = msg.roster || [];
            this._lastSeen.set('HOST', performance.now());
            this._startHeartbeat();
            this._status('CONNECTED · WAITING FOR HOST', 'green');
            this._emit('roster', this.roster);
            this._emit('level', this.levelId);
            resolve({ code: this.code, slot: this.mySlot, levelId: this.levelId, roster: this.roster });
            if (msg.inGame) {
              this._emit('deploy', { seed: msg.seed, levelId: this.levelId, roster: this.roster });
            }
            return;
          }
          if (!settled && msg && msg.type === 'reject') {
            settled = true;
            clearTimeout(timer);
            const reason = msg.reason || 'REJECTED';
            this.leaveRoom(true);
            this._status(reason, 'red');
            reject(new Error(reason));
            return;
          }
          this._onClientMessage(msg);
        });

        conn.on('close', () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            this.leaveRoom(true);
            const msg = 'CONNECTION CLOSED';
            this._status(msg, 'red');
            reject(new Error(msg));
          } else if (this.active) {
            this._handleHostDisconnect('HOST ENDED SESSION');
          }
        });

        conn.on('error', () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            this.leaveRoom(true);
            const msg = 'FAILED TO CONNECT';
            this._status(msg, 'red');
            reject(new Error(msg));
          }
        });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          this.leaveRoom(true);
          const msg = err?.type === 'peer-unavailable'
            ? 'ROOM ' + this.code + ' NOT FOUND'
            : (err?.type === 'network' ? 'SIGNALING SERVER UNREACHABLE' : (err?.message || 'JOIN FAILED'));
          this._status(msg, 'red');
          reject(new Error(msg));
        }
      });
    });
  }

  _onClientMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    this._lastSeen.set('HOST', performance.now());

    if (msg.type === 'ping') {
      this._sendToHost({ type: 'pong', id: this.myId, t: msg.t });
      return;
    }
    if (msg.type === 'hostLeave') {
      this._handleHostDisconnect('HOST LEFT THE SQUAD');
      return;
    }
    if (msg.type === 'roster') {
      const prevIds = new Set(this.roster.map((p) => p.id));
      this.roster = msg.roster || [];
      if (msg.levelId && msg.levelId !== this.levelId) {
        this.levelId = msg.levelId;
        this._emit('level', this.levelId);
      }
      const curIds = new Set(this.roster.map((p) => p.id));
      for (const id of prevIds) {
        if (!curIds.has(id)) {
          this.remoteStates.delete(id);
          this._emit('playerLeft', { id });
        }
      }
      this._emit('roster', this.roster);
      return;
    }
    if (msg.type === 'level') {
      this.levelId = msg.levelId;
      this._emit('level', this.levelId);
      return;
    }
    if (msg.type === 'deploy') {
      this.inGame = true;
      if (msg.levelId) this.levelId = msg.levelId;
      if (msg.roster) this.roster = msg.roster;
      this._emit('deploy', msg);
      return;
    }
    if (msg.type === 'state') {
      if (msg.s && msg.s.id !== this.myId) {
        this.remoteStates.set(msg.s.id, msg.s);
        this._emit('state', msg.s);
      }
      return;
    }
    if (msg.type === 'shoot') {
      if (msg.e && msg.e.id !== this.myId) this._emit('shoot', msg.e);
      return;
    }
    if (msg.type === 'world') {
      this._emit('world', msg.w);
      return;
    }
    if (msg.type === 'ff_hit') {
      if (msg.e) this._emit('ff_hit', msg.e);
      return;
    }
  }

  _handleHostDisconnect(reason) {
    if (!this.active) return;
    this.leaveRoom(true);
    this._status(reason, 'red');
    this._emit('hostLeft', { reason });
  }

  // ---------- SEND HELPERS ----------
  _sendToPeer(peerId, payload) {
    if (this.transport === 'local') {
      if (this._bc) this._bc.postMessage(Object.assign({ _from: this.myId, _to: peerId }, payload));
      return;
    }
    const conn = this._conns.get(peerId);
    if (conn && conn.open) {
      try { conn.send(payload); } catch (e) {}
    }
  }

  _broadcast(payload, exceptId = null) {
    if (this.transport === 'local') {
      if (this._bc) {
        if (!exceptId) {
          this._bc.postMessage(Object.assign({ _from: this.myId, _to: '*' }, payload));
        } else {
          for (const p of this.roster) {
            if (p.id === this.myId || p.id === exceptId) continue;
            this._bc.postMessage(Object.assign({ _from: this.myId, _to: p.id }, payload));
          }
        }
      }
      return;
    }
    for (const [pid, conn] of this._conns) {
      if (pid === exceptId) continue;
      if (conn && conn.open) {
        try { conn.send(payload); } catch (e) {}
      }
    }
  }

  _sendToHost(payload) {
    if (this.transport === 'local') {
      if (this._bc) this._bc.postMessage(Object.assign({ _from: this.myId, _to: 'HOST' }, payload));
      return;
    }
    const conn = this._conns.get('HOST');
    if (conn && conn.open) {
      try { conn.send(payload); } catch (e) {}
    }
  }

  _sendLeave() {
    if (!this.active) return;
    if (this.isHost) this._broadcast({ type: 'hostLeave' });
    else this._sendToHost({ type: 'leave', id: this.myId });
  }

  // ---------- PUBLIC ROOM & GAMEPLAY API ----------
  setLevel(levelId) {
    this.levelId = levelId;
    if (this.active && this.isHost) {
      this._broadcast({ type: 'level', levelId });
    }
  }

  updateLoadout(loadout, callsign) {
    this.myLoadout = Object.assign({}, loadout);
    if (callsign) this.myCallsign = saveCallsign(callsign);
    if (!this.active) return;
    const me = this.roster.find((p) => p.id === this.myId);
    if (me) {
      me.loadout = Object.assign({}, this.myLoadout);
      me.callsign = this.myCallsign;
    }
    if (this.isHost) {
      this._broadcast({ type: 'roster', roster: this.roster, levelId: this.levelId });
      this._emit('roster', this.roster);
    } else {
      this._sendToHost({ type: 'loadout', loadout: this.myLoadout, callsign: this.myCallsign });
    }
  }

  deploy(seed, levelId) {
    if (!this.active || !this.isHost) return;
    this.inGame = true;
    const now = performance.now();
    for (const p of this.roster) this._lastSeen.set(p.id, now);
    this.levelId = levelId || this.levelId;
    this._deploySeed = seed;
    const payload = { type: 'deploy', seed, levelId: this.levelId, roster: this.roster };
    this._broadcast(payload);
  }

  sendPlayerState(st, now = performance.now()) {
    if (!this.active || !this.inGame) return;
    if (now - this._lastStateSend < 55) return; // ~18 Hz
    this._lastStateSend = now;
    const pkt = Object.assign({ id: this.myId }, st);
    if (this.isHost) this._broadcast({ type: 'state', s: pkt });
    else this._sendToHost({ type: 'state', s: pkt });
  }

  sendShoot(ev) {
    if (!this.active || !this.inGame) return;
    const pkt = Object.assign({ id: this.myId }, ev);
    if (this.isHost) this._broadcast({ type: 'shoot', e: pkt });
    else this._sendToHost({ type: 'shoot', e: pkt });
  }

  sendAction(ev) {
    if (!this.active || !this.inGame || this.isHost) return;
    this._sendToHost({ type: 'action', e: Object.assign({ id: this.myId }, ev) });
  }

  sendFriendlyFire(ev) {
    if (!this.active || !this.inGame || !ev || !ev.targetId) return;
    const pkt = Object.assign({ shooterId: this.myId, shooterName: this.myCallsign }, ev);
    if (this.isHost) {
      this._sendToPeer(ev.targetId, { type: 'ff_hit', e: pkt });
    } else {
      this._sendToHost({ type: 'ff_hit', e: pkt });
    }
  }

  sendWorldSnapshot(snap, now = performance.now()) {
    if (!this.active || !this.inGame || !this.isHost) return;
    if (now - this._lastWorldSend < 72) return; // ~14 Hz
    this._lastWorldSend = now;
    this._broadcast({ type: 'world', w: snap });
  }

  leaveRoom(silent = false) {
    if (!silent && this.active) this._sendLeave();
    clearInterval(this._hbTimer);
    this._hbTimer = null;
    for (const conn of this._conns.values()) {
      try { conn.close(); } catch (e) {}
    }
    this._conns.clear();
    if (this._peer) {
      try { this._peer.destroy(); } catch (e) {}
      this._peer = null;
    }
    if (this._bc) {
      try { this._bc.close(); } catch (e) {}
      this._bc = null;
    }
    this.active = false;
    this.inGame = false;
    this.isHost = false;
    this.code = '';
    this.myId = '';
    this.mySlot = 0;
    this.roster = [];
    this.remoteStates.clear();
    this._lastSeen.clear();
    this.transport = 'none';
    this._deploySeed = null;
  }
}

export const Net = new CoopNet();
