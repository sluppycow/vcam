import * as THREE from 'three';
import { G, collide, blocked, emit } from './state.js';
import { AU } from './audio.js';
import { fx } from './weapons.js';
const DEG = Math.PI / 180;
export class Player {
  constructor(x, z, yaw) {
    this.pos = new THREE.Vector3(x, 0, z); this.yaw = yaw; this.pitch = 0; this.lean = 0; this.leanAmt = 0; this.crouch = 0; this.crouching = false; this.hp = 100; this.dead = false;
    this.bob = 0; this.bobPhase = 0; this.yawVel = 0; this.pitchVel = 0; this.leanRoll = 0; this.turnRoll = 0; this.rk = 0; this.stepD = 0; this.moving = false; this.sprinting = false; this.flash = true; this.leanTog = 0; this.hurtT = 0;
    const cam = G.camera; cam.rotation.order = 'YXZ';
    this.spot = new THREE.SpotLight(0xfff6e8, 0, 34, 0.40, 0.42, 1.25); this.spot.position.set(0.12, -0.12, 0); cam.add(this.spot); this.spot.target.position.set(0.02, -0.06, -1); cam.add(this.spot.target);
    const q = G.settings.quality; if (q !== 'low') { this.spot.castShadow = true; this.spot.shadow.mapSize.set(q === 'high' ? 1024 : 512, q === 'high' ? 1024 : 512); this.spot.shadow.bias = -0.0006; this.spot.shadow.camera.near = 0.2; }
    this.fill = new THREE.PointLight(0xfff0e0, 0, 6, 2); cam.add(this.fill);
  }
  recoil(k) { this.pitch += k * (0.8 + Math.random() * 0.4); this.yaw += (Math.random() - 0.5) * k * 0.6; this.rk = Math.min(1, this.rk + 0.6); }
  hurt(d, from) { if (this.dead) return; this.hp -= d; this.hurtT = 1; G.shake = Math.max(G.shake, 0.42); if (fx && fx.bloodDrip) fx.bloodDrip(this.pos, d >= 4 ? 0.22 : 0.15); if (this.hp <= 0) { this.hp = 0; this.dead = true; if (fx && fx.bloodPool) fx.bloodPool(this.pos, 0.85); } }
  update(dt, IN, ads) {
    const sens = G.settings.sens; const ly = IN.lookX * sens * (1 - ads * 0.35), lp = IN.lookY * sens * (1 - ads * 0.35); IN.lookX = IN.lookY = 0;
    this.yaw -= ly; this.pitch -= lp; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    this.yawVel += (ly / Math.max(dt, 1e-3) - this.yawVel) * Math.min(1, dt * 12); this.pitchVel += (lp / Math.max(dt, 1e-3) - this.pitchVel) * Math.min(1, dt * 12);
    if (IN.crouchPress) { this.crouching = !this.crouching; IN.crouchPress = false; }
    this.crouch += ((this.crouching ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
    // movement
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const mv = new THREE.Vector3().addScaledVector(f, IN.my).addScaledVector(r, IN.mx); const ml = Math.min(1, mv.length()); if (ml > 0.01) mv.normalize();
    this.sprinting = IN.sprint && IN.my > 0.3 && !this.crouching && ads < 0.3 && Math.abs(this.lean) < 0.2;
    const sp = this.sprinting ? 4.4 : this.crouching ? 1.35 : ads > 0.5 ? 1.7 : 2.6;
    const step = mv.multiplyScalar(sp * ml * dt); this.pos.add(step); collide(this.pos, 0.3);
    const speed = step.length() / Math.max(dt, 1e-4); this.moving = speed > 0.3;
    // footsteps
    this.stepD += step.length(); const stride = this.sprinting ? 1.5 : 1.15; if (this.stepD > stride) { this.stepD = 0; const outside = this.pos.z > 6 || this.pos.x < -10; if (outside) AU.play('fd_stepgravel' + (1 + (Math.random() * 4 | 0)), { vol: this.crouching ? 0.12 : 0.28, verb: 0.02 }); else AU.play('steps_concrete', { vol: this.crouching ? 0.18 : 0.42, offset: [0.05, 0.62, 1.18, 1.78, 2.32, 2.9][Math.random() * 6 | 0], dur: 0.4, verb: 0.15 });
      emit('step', this.pos.x, this.pos.z, { loud: this.sprinting ? 9 : this.crouching ? 1.5 : 4.5 }); }
    // bob
    const sw = G.settings.sway; this.bobPhase += speed * dt * (this.sprinting ? 1.9 : 2.3); this.bob += ((this.moving ? (this.sprinting ? 0.03 : 0.018) : 0) - this.bob) * Math.min(1, dt * 6);
    // lean (Q/E hold or touch toggles)
    let want = (IN.leanR ? 1 : 0) - (IN.leanL ? 1 : 0); if (this.sprinting) want = 0;
    this.lean += (want - this.lean) * Math.min(1, dt * 9);
    const eye = 1.62 - this.crouch * 0.52; const maxL = 0.4; let amt = this.lean * maxL;
    // wall check: shrink lean until the head-sphere is clear
    const hx = this.pos.x + r.x * amt, hz = this.pos.z + r.z * amt;
    if (Math.abs(amt) > 0.01 && blocked(hx, hz, 0.16)) { let lo = 0, hi = amt; for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (blocked(this.pos.x + r.x * mid, this.pos.z + r.z * mid, 0.16)) hi = mid; else lo = mid; } amt = lo; }
    this.leanAmt += (amt - this.leanAmt) * Math.min(1, dt * 14);
    this.leanRoll = (this.leanAmt / maxL) * 11 * DEG;
    this.turnRoll += ((sw ? -this.yawVel * 0.006 : 0) - this.turnRoll) * Math.min(1, dt * 5); this.turnRoll = Math.max(-0.035, Math.min(0.035, this.turnRoll));
    this.rk = Math.max(0, this.rk - dt * 4);
    G.shake = Math.max(0, (G.shake || 0) - dt * 1.4); const sh = G.shake * G.shake * 0.05;
    const cam = G.camera; const bx = sw ? Math.cos(this.bobPhase) * this.bob * 0.5 : 0, by = sw ? -Math.abs(Math.sin(this.bobPhase)) * this.bob + Math.sin(G.time * 1.3) * 0.003 : 0;
    cam.position.set(this.pos.x + r.x * (this.leanAmt + bx), eye - Math.abs(this.leanAmt) * 0.08 + by + (Math.random() - 0.5) * sh, this.pos.z + r.z * (this.leanAmt + bx));
    const swayPitch = sw ? Math.sin(G.time * 0.9) * 0.002 + Math.sin(this.bobPhase * 2) * this.bob * 0.08 : 0;
    cam.rotation.set(this.pitch + swayPitch + (Math.random() - 0.5) * sh, this.yaw + (Math.random() - 0.5) * sh, -this.leanRoll + this.turnRoll + (sw ? Math.sin(this.bobPhase) * this.bob * 0.25 : 0));
    // flashlight
    if (IN.flashPress) { this.flash = !this.flash; IN.flashPress = false; AU.play('mc_dry', { vol: 0.25, rate: 2.2 }); }
    this.spot.intensity = this.flash ? 48 : 0; this.fill.intensity = this.flash ? 0.35 : 0;
    this.hurtT = Math.max(0, this.hurtT - dt * 0.8);
  }
  forward() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }
}
