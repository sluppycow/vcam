import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { G, A, pbr, addBox } from './state.js';
import { AU } from './audio.js';
import { cloneRig, tintRig, twoBoneIK, aimBoneTo, measureHand, orientHand, curl } from './fparms.js';
const END_X = -3, Z = 22.5, START_X = 30, DRIVE = 6.2, T_END = 9.6;
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
export class Intro {
  constructor() {
    this.t = 0; this.done = false; const g = this.truck = new THREE.Group(); g.position.set(START_X, 0, Z); G.scene.add(g);
    const outer = pbr('painted_metal_shutter', { rx: 3, ry: 1, color: 0x232622, metal: 0.55, rough: 0.6 }); const inner = pbr('painted_metal_shutter', { rx: 2, ry: 1, color: 0x2e302f, metal: 0.6, rough: 0.5 }); const floorM = pbr('blue_metal_plate', { rx: 2, ry: 1, color: 0x55585a, metal: 0.7, rough: 0.5 });
    const add = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.receiveShadow = true; p.add(o); return o; };
    // exterior armoured hull (only its outside faces render) + cab
    add(new THREE.BoxGeometry(5.0, 2.0, 2.3), outer, 0, 1.45, 0); add(new THREE.BoxGeometry(1.6, 1.7, 2.3), outer, -3.2, 1.3, 0);
    const win = new THREE.MeshStandardMaterial({ color: 0x080a0c, metalness: 0.9, roughness: 0.1, envMapIntensity: 1 }); add(new THREE.BoxGeometry(0.05, 0.6, 1.9), win, -4.02, 1.7, 0);
    const tire = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.9 }); for (const x of [-3.0, 1.6]) for (const z of [-1.1, 1.1]) { const w = add(new THREE.CylinderGeometry(0.55, 0.55, 0.38, 22), tire, x, 0.55, z); w.rotation.x = Math.PI / 2; }
    const lb = this.lb = { r: new THREE.MeshBasicMaterial({ color: 0x300000, toneMapped: false }), b: new THREE.MeshBasicMaterial({ color: 0x000030, toneMapped: false }) }; add(new THREE.BoxGeometry(0.25, 0.1, 0.7), lb.r, -2.6, 2.2, -0.45); add(new THREE.BoxGeometry(0.25, 0.1, 0.7), lb.b, -2.6, 2.2, 0.45);
    const sign = document.createElement('canvas'); sign.width = 256; sign.height = 64; const sg = sign.getContext('2d'); sg.fillStyle = '#232622'; sg.fillRect(0, 0, 256, 64); sg.fillStyle = '#d8d8d0'; sg.font = 'bold 44px Arial'; sg.textAlign = 'center'; sg.fillText('POLICE', 128, 48); const st = new THREE.CanvasTexture(sign); st.colorSpace = THREE.SRGBColorSpace;
    for (const s of [-1, 1]) { const p = add(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 }), -0.4, 1.3, s * 1.152); if (s < 0) p.rotation.y = Math.PI; }
    // interior (inward faces): floor, ceiling, walls with narrow slit windows, front bulkhead
    const I = new THREE.Group(); g.add(I);
    add(new THREE.BoxGeometry(4.8, 0.04, 2.1), floorM, 0, 0.5, 0, I); add(new THREE.BoxGeometry(4.8, 0.04, 2.1), inner, 0, 2.38, 0, I);
    for (const s of [-1, 1]) { const z = s * 1.06; add(new THREE.BoxGeometry(4.8, 1.0, 0.04), inner, 0, 1.0, z, I); add(new THREE.BoxGeometry(4.8, 0.36, 0.04), inner, 0, 2.2, z, I);
      for (const [x0, x1] of [[-2.4, -1.6], [-0.75, -0.35], [0.35, 0.75], [1.6, 2.4]]) add(new THREE.BoxGeometry(x1 - x0, 0.52, 0.04), inner, (x0 + x1) / 2, 1.76, z, I);
      add(new THREE.BoxGeometry(4.4, 0.08, 0.5), inner, 0, 0.95, s * 0.78, I); add(new THREE.BoxGeometry(4.4, 0.42, 0.05), inner, 0, 0.72, s * 0.55, I);
      for (const x of [-2, -1.6, -0.75, -0.35, 0.35, 0.75, 1.6, 2]) add(new THREE.BoxGeometry(0.04, 1.85, 0.04), inner, x, 1.45, s * 1.03, I); }
    add(new THREE.BoxGeometry(0.04, 1.9, 2.1), inner, -2.4, 1.45, 0, I);
    const grab = new THREE.MeshStandardMaterial({ color: 0x8a8c8e, metalness: 1, roughness: 0.3 }); for (const s of [-1, 1]) { const rr = add(new THREE.CylinderGeometry(0.015, 0.015, 4.2), grab, 0, 2.25, s * 0.6, I); rr.rotation.z = Math.PI / 2; }
    // rear doors (hinged at the rear corners)
    this.doors = []; for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(2.5, 0.5, s * 1.08); g.add(piv); const d = add(new THREE.BoxGeometry(0.08, 1.88, 1.06), outer, 0, 0.94, -s * 0.53, piv); add(new THREE.BoxGeometry(0.02, 0.2, 0.12), win, -0.05, 1.35, -s * 0.53, piv); this.doors.push({ piv, s }); }
    // dome light + strobes
    add(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }), 0.2, 2.33, 0, I);
    this.dome = new THREE.PointLight(0xff2a18, 3.2, 6, 1.6); this.dome.position.set(0.2, 2.2, 0); g.add(this.dome);
    this.strobe = new THREE.PointLight(0xff1020, 0, 7, 1.6); this.strobe.position.set(-1.4, 2.0, 0); g.add(this.strobe);
    // two matte-black SF teammates on the opposite bench
    this.mates = []; if (A.models.agent_rig) for (const [x, ph] of [[-1.05, 0], [0.55, 2]]) { const { o, B } = cloneRig(); tintRig(o, 0x141516, 0x18191b, { shadow: true }); g.add(o);
      // seated on the north bench: pelvis on the bench top, thighs forward, knees ~90 deg, boots flat on the floor
      const benchTop = 0.99, edgeZ = -0.53; o.position.set(x, 0, -0.84); o.updateMatrixWorld(true); const hip = B.hips.getWorldPosition(new THREE.Vector3()); g.worldToLocal(hip); o.position.y = benchTop + 0.09 - hip.y; o.updateMatrixWorld(true);
      B.hips.rotateX(-0.1); B.spine003 && B.spine003.rotateX(0.06); B.head && B.head.rotateX(0.12 + ph * 0.02); o.updateMatrixWorld(true);
      const L = (v) => g.localToWorld(new THREE.Vector3(...v));
      for (const s of ['L', 'R']) { const sx = s === 'L' ? 1 : -1; const footT = L([x + sx * 0.15, 0.6, edgeZ + 0.16]); twoBoneIK(B['thigh' + s], B['shin' + s], B['foot' + s], footT, L([x + sx * 0.25, 1.4, edgeZ + 1.2])); const f = B['foot' + s]; aimBoneTo(f, B['toe' + s] || f.children[0] || f, L([x + sx * 0.17, 0.53, edgeZ + 0.45])); }
      // rifle across the lap, muzzle down and to the side
      const gun = A.models.ol_m4a1 ? A.models.ol_m4a1.scene.clone(true) : null; if (gun) { gun.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.envMapIntensity = 0.5; } }); const dir = new THREE.Vector3(-0.55, -0.62, 0.56).normalize(); gun.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir); gun.rotateZ(Math.PI / 2 * 0.9); gun.position.set(x + 0.02, 1.27, edgeZ - 0.02); g.add(gun); gun.updateMatrixWorld(true);
        measureHand(B, 'L'); measureHand(B, 'R'); const gq = gun.getWorldQuaternion(new THREE.Quaternion()); const W = (a) => new THREE.Vector3(...a).applyQuaternion(gq); const P = (a) => gun.localToWorld(new THREE.Vector3(...a));
        const fr = W([-0.5, -0.3, -0.8]), tr = W([0, 0.95, 0.3]); const wr = P([0, -0.075, 0.075]).addScaledVector(fr, -0.075); twoBoneIK(B.upper_armR, B.forearmR, B.handR, wr, P([0.4, -0.5, 0.4])); orientHand(B.handR, fr, tr); curl(B, 'R', { index: 0.4, middle: 1.3, ring: 1.35, pinky: 1.35, thumb: 0.6 });
        const fl = W([0.85, 0.4, -0.15]), tl = W([0, 0.1, -1]); const wl = P([0, -0.035, -0.16]).addScaledVector(fl, -0.07); twoBoneIK(B.upper_armL, B.forearmL, B.handL, wl, P([-0.5, -0.5, 0.2])); orientHand(B.handL, fl, tl); curl(B, 'L', { index: 1.0, middle: 1.05, ring: 1.05, pinky: 1.05, thumb: 0.45 }); }
      o.updateMatrixWorld(true);
      const fit = (name, w, col, bone, off) => { const s = A.models[name]; if (!s || !bone) return null; const c = s.scene.clone(true); c.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.color.setHex(col); q.material.roughness = 0.8; } }); const bb = new THREE.Box3().setFromObject(c); const sz = bb.getSize(new THREE.Vector3()); c.position.sub(bb.getCenter(new THREE.Vector3())); const wr = new THREE.Group(); wr.add(c); wr.scale.setScalar(w / sz.x); const p = bone.getWorldPosition(new THREE.Vector3()); g.worldToLocal(p); wr.position.copy(p).add(new THREE.Vector3(...off)); wr.rotation.x = -0.1; g.add(wr); return wr; };
      this.mates.push({ m: o, B, carrier: fit('gear_carrier', 0.47, 0x17181a, B.spine003, [0, -0.1, 0.03]), helmet: fit('gear_helmet', 0.27, 0x141516, B.head, [0, 0.12, 0.01]), gun, ph: Math.random() * 6 }); }
    addBox(END_X - 4.0, Z - 1.2, END_X + 2.5, Z + 1.2, 2.4);
    this.hide = [G.arsenal && G.arsenal.root, G.fpbody, G.brim].filter(Boolean); for (const o of this.hide) o.visible = false;
    document.body.classList.add('intro');
    this.audio(); G.intro = this;
  }
  audio() { const ctx = AU.ctx; if (!ctx) return; const g = this.eng = ctx.createGain(); g.gain.value = 0.0001; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(g); g.connect(AU.master);
    this.oscs = []; for (const [f, a] of [[33, 1], [66, 0.5], [99, 0.25]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = a * 0.5; o.connect(og); og.connect(lp); o.start(); this.oscs.push(o); }
    const len = ctx.sampleRate * 2, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.7; const tg = this.tire = ctx.createGain(); tg.gain.value = 0.0001; ns.connect(bp); bp.connect(tg); tg.connect(AU.master); ns.start(); this.oscs.push(ns);
    g.gain.setTargetAtTime(0.5, ctx.currentTime, 0.3); tg.gain.setTargetAtTime(0.05, ctx.currentTime, 0.3);
    setTimeout(() => { if (this.done) return; AU.play('mc_squelch', { vol: 0.5, dur: 0.5 }); const l = 'All units, 2-11 in progress, Quik Stop on 4th. Multiple masked suspects, armed. Hostages inside. SF-04, breaching in 5.'; window.UI && UI.sub('DISPATCH: "' + l + '"', 6); AU.speak(l, { rate: 1.15, pitch: 0.85 }); }, 700); }
  stopAudio(fast) { const ctx = AU.ctx; if (!ctx || !this.eng) return; const tc = fast ? 0.05 : 0.6; this.eng.gain.setTargetAtTime(0.0001, ctx.currentTime, tc); this.tire.gain.setTargetAtTime(0.0001, ctx.currentTime, tc * 0.5); setTimeout(() => { for (const o of this.oscs) try { o.stop(); } catch (e) {} }, 3000); }
  skip() { if (this.done) return; this.t = T_END; this.update(0); }
  update(dt) {
    if (this.done) return true; this.t += dt; const t = this.t; const cam = G.camera; const g = this.truck;
    const k = ease(t / DRIVE); const x = START_X + (END_X - START_X) * k; g.position.x = x; const moving = t < DRIVE; const sp = moving ? (1 - t / DRIVE) : 0;
    const bump = moving ? (Math.sin(t * 11) * 0.012 + Math.sin(t * 4.3) * 0.02) * (0.4 + sp) : 0; g.position.y = bump * 0.5; g.rotation.z = moving ? Math.sin(t * 2.7) * 0.01 * sp : 0;
    if (t >= DRIVE && !this.braked) { this.braked = true; this.stopAudio(false); AU.play('stomp', { vol: 0.5, rate: 0.6 }); G.shake = 0.3; }
    const ph = Math.floor(t * 4) % 2; this.lb.r.color.setHex(ph ? 0xff2020 : 0x300000); this.lb.b.color.setHex(ph ? 0x000030 : 0x2040ff); this.strobe.color.setHex(ph ? 0xff1020 : 0x1840ff); this.strobe.intensity = 2.5;
    for (const m of this.mates) { const bb = moving ? Math.sin(t * 9 + m.ph) * 0.004 : 0; m.m.position.x += 0; m.m.rotation.z = bb; if (m.gun) m.gun.rotation.z += 0; }
    // doors
    if (t > DRIVE + 0.35 && !this.clank) { this.clank = true; AU.play('mc_magin1', { vol: 1, rate: 0.5 }); AU.play('fd_barge1', { vol: 0.6, rate: 0.6 }); }
    const dk = ease((t - DRIVE - 0.45) / 0.9); for (const d of this.doors) d.piv.rotation.y = d.s * dk * 1.9;
    // camera: seated (looking across at the team & slit windows) -> stand, turn to the rear, step out, face the store
    const seat = new THREE.Vector3(-0.2, 1.84, 0.74), stand = new THREE.Vector3(1.6, 1.98, 0.1), door = new THREE.Vector3(2.6, 1.98, 0), out = new THREE.Vector3(3.8, 1.62, -1.0);
    const tl = (a, b, u) => a.clone().lerp(b, ease(u)); let lp, yaw, pitch = -0.04;
    const t0 = DRIVE + 0.6; const look = moving ? Math.sin(t * 0.5) * 0.25 + (t > 2.5 && t < 5 ? 0.15 : 0) : 0;
    if (t < t0) { lp = seat; yaw = 0.05 + look * 0.6; pitch = t < 2.6 ? -0.3 : -0.3 + Math.min(1, (t - 2.6) / 0.8) * 0.24; }
    else if (t < t0 + 1.0) { const u = (t - t0) / 1.0; lp = tl(seat, stand, u); yaw = 0.1 + (-Math.PI / 2 - 0.1) * ease(u); }
    else if (t < t0 + 1.7) { const u = (t - t0 - 1.0) / 0.7; lp = tl(stand, door, u); yaw = -Math.PI / 2; }
    else { const u = Math.min(1, (t - t0 - 1.7) / 1.1); lp = tl(door, out, u); yaw = -Math.PI / 2 + (Math.PI / 2) * ease(u); }
    const wp = lp.clone(); wp.applyEuler(new THREE.Euler(0, g.rotation.y, 0)); wp.add(g.position);
    const sh = (G.shake || 0) * 0.02; G.shake = Math.max(0, (G.shake || 0) - dt);
    cam.position.copy(wp); cam.position.y += bump + (Math.random() - 0.5) * sh; cam.rotation.set(pitch + bump * 0.5, yaw, moving ? Math.sin(t * 2.1) * 0.012 : 0);
    if (t >= T_END) { this.finish(); return true; }
    return false;
  }
  finish() { this.done = true; G.intro = null; this.truck.position.set(END_X, 0, Z); for (const d of this.doors) d.piv.rotation.y = d.s * 1.9; this.strobe.intensity = 0; this.dome.intensity = 1.2; this.stopAudio(true);
    for (const m of this.mates) { m.m.visible = false; if (m.carrier) m.carrier.visible = false; if (m.helmet) m.helmet.visible = false; if (m.gun) m.gun.visible = false; }
    for (const o of this.hide) o.visible = true; document.body.classList.remove('intro'); const P = G.player; if (P) { P.pos.set(END_X + 3.8, 0, Z - 1.0); P.yaw = 0.12; P.pitch = -0.04; } if (G.arsenal) G.arsenal.equipT = 0.45; this.onDone && this.onDone(); }
}
