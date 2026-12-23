// r23 HUD: delayed retro-tech motion-detection box around armed suspects + r25 green squadmate look-at box.
// Self-contained: builds its own SVG overlay inside #hud. Only reads G (people, coopAvatars, solids via losClear, struggle).
import * as THREE from 'three';
import { G, losClear } from './state.js';

const CONE = 0.36;        // rad (~20 deg) half-angle for armed suspects
const FRIEND_CONE = 0.52; // rad (~30 deg) generous look-at cone for squadmates
const ACQ = 0.45;         // s of continuous look before suspect lock
const HOLD = 0.25;        // s the lock lingers after target is lost
const HZ = 10;            // quantized refresh rate
const SVGNS = 'http://www.w3.org/2000/svg';
const _eye = new THREE.Vector3(), _fwd = new THREE.Vector3(), _to = new THREE.Vector3(), _hd = new THREE.Vector3(), _ch = new THREE.Vector3(), _v = new THREE.Vector3();

function el(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

export class Tracker {
  constructor() { this.svg = null; this.boxes = new Map(); this.friendBoxes = new Map(); this.acc = 0; this.tick = 0; this.t = 0; }
  mount() {
    if (this.svg) return;
    const hud = document.getElementById('hud'); if (!hud) return;
    const s = el('svg', { id: 'trk', 'aria-hidden': 'true' });
    s.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden;z-index:2';
    hud.appendChild(s); this.svg = s;
  }
  box(p) {
    let b = this.boxes.get(p); if (b) return b;
    const g = el('g', { class: 'trkBox' }, this.svg); g.style.display = 'none';
    const path = el('path', { fill: 'none', stroke: '#ff2a1c', 'stroke-width': '2', 'shape-rendering': 'crispEdges' }, g);
    const scan = el('line', { stroke: '#ff5a48', 'stroke-width': '1', opacity: '0' }, g);
    const txt = { fill: '#ff4436', 'font-family': '"Courier New",monospace', 'font-size': '10', 'font-weight': 'bold', 'letter-spacing': '0.5', stroke: '#000', 'stroke-width': '2.5', 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
    const tag = el('text', txt, g);
    const sub = el('text', Object.assign({}, txt, { fill: '#ff8a7a', 'font-size': '9' }), g);
    const ticks = el('path', { fill: 'none', stroke: '#ff4436', 'stroke-width': '1' }, g);
    b = { g, path, scan, tag, sub, ticks, acq: 0, lost: 0, locked: false, r: null, rLive: null, seen: false, jx: 0, jy: 0 };
    this.boxes.set(p, b); return b;
  }
  friendBox(av) {
    let b = this.friendBoxes.get(av); if (b) return b;
    const g = el('g', { class: 'trkBox friend' }, this.svg); g.style.display = 'none';
    const path = el('path', { fill: 'none', stroke: '#3ce87a', 'stroke-width': '2', 'shape-rendering': 'crispEdges' }, g);
    const txt = { fill: '#3ce87a', 'font-family': '"Courier New",monospace', 'font-size': '10', 'font-weight': 'bold', 'letter-spacing': '0.6', stroke: '#000', 'stroke-width': '2.5', 'paint-order': 'stroke', 'stroke-linejoin': 'round' };
    const tag = el('text', txt, g);
    const sub = el('text', Object.assign({}, txt, { fill: '#9bffbe', 'font-size': '9' }), g);
    const ticks = el('path', { fill: 'none', stroke: '#3ce87a', 'stroke-width': '1' }, g);
    b = { g, path, tag, sub, ticks, r: null, seen: false, shown: false };
    this.friendBoxes.set(av, b); return b;
  }
  eligible(p) { return p.kind === 'robber' && !p.dead && !p.cuffed && !p.surrendered; }
  // screen rect if p is inside the central view cone with clear LOS, else null
  project(p, cam, Wd, Ht, cone = CONE) { this.why = '';
    cam.getWorldPosition(_eye); cam.getWorldDirection(_fwd);
    p.headPos(_hd); p.chestPos(_ch);
    _to.subVectors(_ch, _eye); const dist = _to.length(); if (dist < 0.3 || dist > 28) { this.why='dist'+dist.toFixed(1); return null; }
    if (Math.acos(Math.max(-1, Math.min(1, _fwd.dot(_to) / dist))) > cone) { this.why='cone'; return null; }
    if (!(losClear(_eye, _hd) || losClear(_eye, _ch))) { this.why='los'; return null; }
    _v.copy(_hd); _v.y += 0.16; _v.project(cam); if (_v.z > 1 || _v.z < -1) return null;
    const sx = (_v.x * 0.5 + 0.5) * Wd, sy = (-_v.y * 0.5 + 0.5) * Ht;
    _v.copy(p.pos); _v.y += 0.02; _v.project(cam);
    const fy = (-_v.y * 0.5 + 0.5) * Ht;
    let h = fy - sy; if (!(h > 6)) return null;
    const w = Math.max(14, h * 0.40);
    return { x: sx - w / 2, y: sy, w, h, dist };
  }
  update(dt, cam) {
    this.mount(); if (!this.svg) return;
    this.t += dt;
    const Wd = innerWidth, Ht = innerHeight;
    const P = G.player; const active = G.playing && !G.intro && !G.struggle && !(P && P.dead);
    this.acc += dt; const refresh = this.acc >= 1 / HZ; if (refresh) { this.acc -= 1 / HZ; if (this.acc > 1 / HZ) this.acc = 0; this.tick++; }
    for (const b of this.boxes.values()) b.seen = false;
    for (const p of G.people) {
      if (!this.eligible(p)) { const b0 = this.boxes.get(p); if (b0) { b0.acq = 0; b0.locked = false; b0.g.style.display = 'none'; b0.seen = true; } continue; }
      const b = this.box(p); b.seen = true;
      const r = active ? this.project(p, cam, Wd, Ht, CONE) : null;
      if (r) {
        b.lost = 0; b.acq += dt;
        if (b.acq >= ACQ) b.locked = true;
        if (!b.r || refresh || !b.locked) b.r = r;
        b.dist = r.dist;
      } else {
        b.lost += dt;
        if (b.locked) { if (b.lost >= HOLD) { b.locked = false; b.acq = 0; } }
        else b.acq = Math.max(0, b.acq - dt * 2.0);
        if (!active) { b.locked = false; b.acq = 0; }
      }
      if (b.locked && b.r) this.draw(b, true, refresh);
      else if (!b.locked && r && b.acq > 0.1) { b.r = r; this.draw(b, false, refresh); }
      else b.g.style.display = 'none';
    }
    for (const [p, b] of this.boxes) if (!b.seen) { b.g.remove(); this.boxes.delete(p); }

    // Co-op remote teammates: green robber-style target box + custom Name Tag when looking at them with clear LOS
    for (const b of this.friendBoxes.values()) b.seen = false;
    if (G.coopAvatars) {
      for (const av of G.coopAvatars.values()) {
        const b = this.friendBox(av); b.seen = true;
        const r = active && !av.dead ? this.project(av, cam, Wd, Ht, FRIEND_CONE) : null;
        if (r) {
          b.r = r; b.shown = true;
          this.drawFriend(b, av, r);
        } else {
          b.shown = false;
          b.g.style.display = 'none';
        }
      }
    }
    for (const [av, b] of this.friendBoxes) if (!b.seen) { b.g.remove(); this.friendBoxes.delete(av); }
  }
  draw(b, locked, refresh) {
    const r = b.r;
    if (refresh) { b.jx = (Math.random() - 0.5) * 3; b.jy = (Math.random() - 0.5) * 3; }
    const x = Math.round(r.x + b.jx), y = Math.round(r.y + b.jy), w = Math.round(r.w), h = Math.round(r.h);
    const L = Math.max(7, Math.min(22, Math.round(Math.min(w, h) * 0.26)));
    b.g.style.display = '';
    b.path.setAttribute('d', 'M' + x + ' ' + (y + L) + 'V' + y + 'H' + (x + L) + ' M' + (x + w - L) + ' ' + y + 'H' + (x + w) + 'V' + (y + L) + ' M' + (x + w) + ' ' + (y + h - L) + 'V' + (y + h) + 'H' + (x + w - L) + ' M' + (x + L) + ' ' + (y + h) + 'H' + x + 'V' + (y + h - L));
    const Wd = innerWidth, side = x + w + 96 < Wd ? 1 : -1;
    const tx = side > 0 ? x + w + 9 : x - 9;
    const anchor = side > 0 ? 'start' : 'end';
    if (locked) {
      b.path.setAttribute('stroke', '#ff2a1c'); b.path.setAttribute('opacity', b.lost > 0 ? '0.5' : '0.95'); b.path.setAttribute('stroke-width', '2');
      b.scan.setAttribute('opacity', '0');
      b.tag.setAttribute('x', tx); b.tag.setAttribute('y', y + Math.round(h * 0.62) + 4); b.tag.setAttribute('text-anchor', anchor); b.tag.textContent = 'MOT-DET // ARMED'; b.tag.setAttribute('opacity', '0.95');
      b.sub.setAttribute('x', tx); b.sub.setAttribute('y', y + Math.round(h * 0.62) + 16); b.sub.setAttribute('text-anchor', anchor); b.sub.textContent = 'RNG ' + r.dist.toFixed(1).padStart(4, '0') + 'M  LCK ' + String(this.tick % 1000).padStart(3, '0');
      let t = 'M' + (side > 0 ? x + w : x) + ' ' + (y + Math.round(h * 0.62)) + 'h' + (side > 0 ? 6 : -6) + ' ';
      for (let i = 0; i < 3; i++) { const yy = Math.round(y + h * (0.45 + i * 0.2)); t += 'M' + (side > 0 ? x + w + 3 : x - 3) + ' ' + yy + 'h' + (side > 0 ? 4 : -4) + ' '; }
      b.ticks.setAttribute('d', t);
    } else {
      const k = Math.min(1, b.acq / ACQ); const fl = (this.tick % 2) ? 0.6 : 0.25;
      b.path.setAttribute('stroke', '#ff6a58'); b.path.setAttribute('opacity', String(fl * (0.5 + k * 0.5))); b.path.setAttribute('stroke-width', '1');
      const sy = y + ((this.t * 1.7) % 1) * h;
      b.scan.setAttribute('x1', x + 2); b.scan.setAttribute('x2', x + w - 2); b.scan.setAttribute('y1', sy); b.scan.setAttribute('y2', sy); b.scan.setAttribute('opacity', String(0.12 + 0.3 * k));
      b.tag.setAttribute('x', tx); b.tag.setAttribute('y', y + Math.round(h * 0.62) + 4); b.tag.setAttribute('text-anchor', anchor); b.tag.textContent = 'SCAN..'; b.tag.setAttribute('opacity', String(0.3 + 0.3 * k));
      b.sub.textContent = ''; b.ticks.setAttribute('d', '');
    }
  }
  drawFriend(b, av, r) {
    const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
    const L = Math.max(7, Math.min(22, Math.round(Math.min(w, h) * 0.26)));
    b.g.style.display = '';
    b.path.setAttribute('d', 'M' + x + ' ' + (y + L) + 'V' + y + 'H' + (x + L) + ' M' + (x + w - L) + ' ' + y + 'H' + (x + w) + 'V' + (y + L) + ' M' + (x + w) + ' ' + (y + h - L) + 'V' + (y + h) + 'H' + (x + w - L) + ' M' + (x + L) + ' ' + (y + h) + 'H' + x + 'V' + (y + h - L));
    b.path.setAttribute('stroke', '#3ce87a'); b.path.setAttribute('opacity', '0.95'); b.path.setAttribute('stroke-width', '2');
    const Wd = innerWidth, side = x + w + 110 < Wd ? 1 : -1;
    const tx = side > 0 ? x + w + 9 : x - 9;
    const anchor = side > 0 ? 'start' : 'end';
    const name = String(av.callsign || 'ALLY').toUpperCase();
    b.tag.setAttribute('x', tx); b.tag.setAttribute('y', y + Math.round(h * 0.42) + 4); b.tag.setAttribute('text-anchor', anchor);
    b.tag.textContent = name; b.tag.setAttribute('opacity', '0.98');
    b.sub.setAttribute('x', tx); b.sub.setAttribute('y', y + Math.round(h * 0.42) + 16); b.sub.setAttribute('text-anchor', anchor);
    b.sub.textContent = (av.isHost ? 'HOST' : 'SQUAD') + ' · RNG ' + r.dist.toFixed(1).padStart(4, '0') + 'M';
    let t = 'M' + (side > 0 ? x + w : x) + ' ' + (y + Math.round(h * 0.42)) + 'h' + (side > 0 ? 6 : -6) + ' ';
    for (let i = 0; i < 3; i++) { const yy = Math.round(y + h * (0.28 + i * 0.18)); t += 'M' + (side > 0 ? x + w + 3 : x - 3) + ' ' + yy + 'h' + (side > 0 ? 4 : -4) + ' '; }
    b.ticks.setAttribute('d', t);
  }
  state() {
    const out = [];
    for (const [p, b] of this.boxes) out.push({ locked: b.locked, acq: +b.acq.toFixed(2), shown: b.g.style.display !== 'none', x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2) });
    return out;
  }
  friends() {
    const out = [];
    for (const [av, b] of this.friendBoxes) out.push({ callsign: av.callsign, shown: b.shown, x: +av.cur.x.toFixed(2), z: +av.cur.z.toFixed(2) });
    return out;
  }
}
export const tracker = new Tracker(); window.__trk = tracker;
