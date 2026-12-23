import * as THREE from 'three';
import { G, pbr, emit } from './state.js';
import { AU } from './audio.js';
import { fx } from './weapons.js';
const DEG = Math.PI / 180;
export class Door {
  constructor({ x, z, axis = 'x', w = 0.95, locked = false, kind = 'wood', name = 'DOOR' }) {
    this.name = name; this.locked = locked; this.kind = kind; this.w = w; this.axis = axis; this.a = 0; this.target = 0; this.vel = 0; this.state = 'closed'; this.broken = false; this.sign = 1;
    this.base = axis === 'x' ? 0 : -Math.PI / 2; this.hx = axis === 'x' ? x - w / 2 : x; this.hz = axis === 'x' ? z : z - w / 2; this.cx = x; this.cz = z;
    this.pivot = new THREE.Group(); this.pivot.position.set(this.hx, 0, this.hz); this.pivot.rotation.y = this.base; G.scene.add(this.pivot);
    const mat = kind === 'metal' ? pbr('rusty_painted_metal', { color: 0x7a7f80, metal: 0.5 }) : kind === 'cooler' ? pbr('blue_metal_plate', { color: 0xc8ccd0, metal: 0.7, rough: 0.45 }) : pbr('ph_walnut', { color: 0x9a8a78 });
    const th = kind === 'cooler' ? 0.1 : 0.045;
    this.panel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 2.08, th), mat); this.panel.position.set(w / 2, 1.04, 0); this.panel.receiveShadow = this.panel.castShadow = true; this.pivot.add(this.panel);
    this.panel.userData.door = this; G.solids.push(this.panel);
    const hm = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, metalness: 1, roughness: 0.3 });
    for (const sz of [-1, 1]) { const k = new THREE.Mesh(kind === 'cooler' ? new THREE.BoxGeometry(0.22, 0.05, 0.05) : new THREE.SphereGeometry(0.03, 10, 8), hm); k.position.set(w - 0.1, 1.0, sz * (th / 2 + 0.03)); this.pivot.add(k); }
    if (kind === 'wood') { const kp = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.25, th + 0.004), new THREE.MeshStandardMaterial({ color: 0x8a8a86, metalness: 0.9, roughness: 0.35 })); kp.position.set(w / 2, 0.14, 0); this.pivot.add(kp); }
    const fm = new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: 0.6, metalness: 0.3 }); const fr = new THREE.Group(); fr.position.set(x, 0, z); fr.rotation.y = this.base; G.scene.add(fr);
    for (const s of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.16, 0.24), fm); j.position.set(s * (w / 2 + 0.03), 1.08, 0); fr.add(j); }
    const hd = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.08, 0.24), fm); hd.position.set(0, 2.14, 0); fr.add(hd);
    G.doors.push(this);
  }
  dirAt(a) { const t = this.base + a; return { x: Math.cos(t), z: -Math.sin(t) }; }
  segment() { const d = this.dirAt(this.a); return { ax: this.hx + d.x * 0.02, az: this.hz + d.z * 0.02, bx: this.hx + d.x * this.w, bz: this.hz + d.z * this.w }; }
  normal() { const t = this.base; return { x: Math.sin(t), z: Math.cos(t) }; }
  side(px, pz) { const n = this.normal(); return Math.sign((px - this.cx) * n.x + (pz - this.cz) * n.z) || 1; }
  pickSign(px, pz) { if (Math.abs(this.a) > 0.05) return Math.sign(this.a); return this.side(px, pz); }
  peek(p) { if (this.locked) { AU.play('fd_barge1', { pos: [this.cx, 1, this.cz], vol: 0.35, rate: 1.6 }); return 'LOCKED'; } this.sign = this.pickSign(p.x, p.z); this.target = this.sign * 25 * DEG; this.state = 'cracked'; AU.play('fd_creak', { pos: [this.cx, 1.5, this.cz], vol: 0.5, rate: 1.05 }); return 'CRACKED'; }
  open(p) { if (this.locked) return this.peek(p); this.sign = this.pickSign(p.x, p.z); this.target = this.sign * 95 * DEG; this.state = 'open'; AU.play('fd_creak', { pos: [this.cx, 1.5, this.cz], vol: 0.7, rate: 0.9 }); return 'OPEN'; }
  close() { this.target = 0; this.state = 'closed'; AU.play('fd_creak', { pos: [this.cx, 1.5, this.cz], vol: 0.4, rate: 1.25 }); return 'CLOSED'; }
  kick(p) {
    if (Math.abs(this.a) > 80 * DEG) return 'ALREADY OPEN';
    const sgn = this.side(p.x, p.z); this.sign = sgn;
    if (this.kind === 'metal' && this.locked && Math.random() < 0.4) { AU.play('fd_barge1', { pos: [this.cx, 1, this.cz], vol: 1.2, rate: 0.7, verb: 0.5 }); AU.play('stomp', { vol: 0.8 }); G.shake = 0.35; emit('noise', this.cx, this.cz, { loud: 12 }); return 'HOLDS'; }
    this.locked = false; this.broken = true; this.state = 'open'; this.target = sgn * 100 * DEG; this.vel = sgn * 14;
    AU.play('stomp', { vol: 1 }); AU.play(Math.random() < 0.5 ? 'fd_break1' : 'fd_break2', { pos: [this.cx, 1, this.cz], vol: 1.3, verb: 0.6 }); AU.play('fd_splinter1', { pos: [this.cx, 1, this.cz], vol: 0.7, offset: 0.1, dur: 1.5 });
    G.shake = 0.7; const n = this.normal(); fx.dust(new THREE.Vector3(this.cx - n.x * sgn * 0.3, 1.2, this.cz - n.z * sgn * 0.3), 18);
    emit('breach', this.cx, this.cz, { door: this, far: -sgn });
    return 'BREACHED';
  }
  update(dt) {
    if (Math.abs(this.vel) > 0.05) { this.a += this.vel * dt; this.vel *= Math.pow(0.05, dt); if (Math.abs(this.a) >= Math.abs(this.target) && this.target !== 0) { this.a = this.target; this.vel = 0; } }
    else this.a += (this.target - this.a) * Math.min(1, dt * (this.state === 'open' ? 4 : 3));
    this.pivot.rotation.y = this.base + this.a;
  }
  applyNetSnapshot(s) {
    if (!s) return;
    if (typeof s.locked === 'number') this.locked = !!s.locked;
    if (typeof s.broken === 'number') this.broken = !!s.broken;
    if (typeof s.state === 'string') this.state = s.state;
    if (typeof s.target === 'number') this.target = s.target;
    if (typeof s.a === 'number' && Math.abs(s.a - this.a) > 0.35) this.a = s.a;
  }
}
