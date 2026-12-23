import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { G, A, pbr, addBox } from './state.js';
import { AU } from './audio.js';
import { buildBearCat, flashPattern, vehicleEnv } from './vehicles.js';
import { buildCarrier } from './carrier.js';
import { cloneRig, tintRig, twoBoneIK, aimBoneTo, measureHand, orientHand, curl, resetBones } from './fparms.js';
const END_X = -3, Z = 22.5, START_X = 30, DRIVE = 6.2, T_END = 9.6;
// r23 camboot: after the hop-out, a short third-person shot of the operator pressing the centre button of his chest bodycam
const BOOT_LEN = 1.9, OP = [END_X + 7.0, Z + 0.2], OP_YAW = 0.12 + Math.PI;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
// r19: natural skin tones (not pale) for the seated crew; the rest of the body keeps tintRig's uniform / glove / boot vertex colours
const SKIN = [0xa87456, 0x7a4f3a];
function dressCrew(o, skinHex) { const skin = new THREE.Color(skinHex), c = new THREE.Color();
  o.traverse((q) => { if (!q.isSkinnedMesh) return; const geo = q.geometry, col = geo.attributes.color, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight; if (col && si && sw && q.name !== 'gloves') { const head = new Set(); q.skeleton.bones.forEach((b, i) => { if (/head|neck/.test(b.name)) head.add(i); });
      for (let i = 0; i < col.count; i++) { let wk = 0; for (let k = 0; k < 4; k++) if (head.has(si.getComponent(i, k))) wk += sw.getComponent(i, k); if (wk > 0.02) { c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(skin, Math.min(1, wk * 1.5)); col.setXYZ(i, c.r, c.g, c.b); } } col.needsUpdate = true; }
    q.material = new THREE.MeshLambertMaterial({ vertexColors: !!col, color: col ? 0xffffff : 0x1d1e1d }); q.castShadow = false; }); }
// r23 camboot v3: random crew looks from the Customize palettes; every crew member differs from the others in helmet, carrier and uniform colour
function crewLooks(n) { // distinct tactical combos from the Customize palettes, shuffled each shift; neighbours never share helmet, carrier or uniform colour
  const pre = [{ helmet: 'navy', armor: 'coyote', uniform: 'black', gloves: 'coyote' }, { helmet: 'ranger', armor: 'grey', uniform: 'ranger', gloves: 'black' }, { helmet: 'coyote', armor: 'navy', uniform: 'coyote', gloves: 'ranger' }, { helmet: 'black', armor: 'ranger', uniform: 'black', gloves: 'grey' }, { helmet: 'grey', armor: 'black', uniform: 'coyote', gloves: 'black' }];
  for (let i = pre.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pre[i], pre[j]] = [pre[j], pre[i]]; }
  return pre.slice(0, n).map((l) => Object.assign({ bala: 'on' }, l)); }
const GRIP_R = [0.0517, -0.0671, 0.1962], SEAT_POLES = { R: [-0.42, 0.95, -0.05], L: [0.42, 0.95, -0.05] };
const SEAT_GUN = { p: [-0.12, 1.27, 0.25], d: [0.80, -0.30, 0.40], roll: 0 }; // rig space: right-hand grip anchor in front of the right chest, bore across the body to his left, muzzle down
const JOG_GUN = { p: [-0.10, 1.20, 0.24], d: [0.72, -0.36, 0.56] }, JOG_POLES = { R: [-0.45, 0.9, -0.2], L: [0.45, 0.9, -0.2] }; // rig space: right-hand grip anchor, bore direction (low ready, muzzle down-forward, angled to his left), roll about the bore
export class Intro {
  constructor() {
    this.t = 0; this.done = false; const g = this.truck = new THREE.Group(); g.position.set(START_X, 0, Z); G.scene.add(g); g.name = 'swat_truck';
    const outer = pbr('painted_metal_shutter', { rx: 3, ry: 1, color: 0x2c302b, metal: 0.12, rough: 0.82, env: 0.08 }); const inner = pbr('painted_metal_shutter', { rx: 2, ry: 1, color: 0x3c403e, metal: 0.1, rough: 0.85, env: 0.08 }); const floorM = pbr('blue_metal_plate', { rx: 2, ry: 1, color: 0x4c4f50, metal: 0.15, rough: 0.8, env: 0.08 });
    const add = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.receiveShadow = true; p.add(o); return o; };
    // exterior armoured hull (only its outside faces render) + cab
    // r23 vehicles: rear-door ballistic glass is real tinted glass now (reflective outside, see-through from the troop bay)
    const win = new THREE.MeshPhysicalMaterial({ color: 0x060a0e, metalness: 0.2, roughness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.02, envMap: vehicleEnv(), envMapIntensity: 1.0, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    // exterior: realistic Lenco BearCat style armoured truck (src/vehicles.js), built with +Z = front and turned so the nose points to -X
    const bc = this.bc = buildBearCat(g, {}); bc.rotation.y = -Math.PI / 2;
    // r23: the troop bay was too short: the back of the solid cab (BearCat z = 0.95 -> truck x = -0.95) stood inside the bay and cut through the front seated operator.
    // stretch the hull forward by BAY_EXT (every exterior vertex ahead of the cab back moves forward with the cab), so the cab back sits at truck x = -(0.95 + BAY_EXT)
    const BAY_EXT = 1.1; this.bayExt = BAY_EXT;
    bc.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return; const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i++) if (pa.getZ(i) > 0.9) pa.setZ(i, pa.getZ(i) + BAY_EXT); pa.needsUpdate = true; o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); });
    const lb = this.lb = { r: bc.userData.mats.lr, b: bc.userData.mats.lb };
    // roof strobe light that spills onto the surroundings (flashes with the light bar)
    this.roofLight = new THREE.PointLight(0xff1020, 0, 16, 1.6); this.roofLight.position.set(-1.25, 3.0, 0); g.add(this.roofLight);
    // interior (inward faces): floor, ceiling, walls with narrow slit windows, front bulkhead
    const I = new THREE.Group(); g.add(I);
    add(new THREE.BoxGeometry(4.8, 0.04, 2.1), floorM, 0, 0.5, 0, I); add(new THREE.BoxGeometry(4.8, 0.04, 2.1), inner, 0, 2.38, 0, I);
    for (const s of [-1, 1]) { const z = s * 1.06; add(new THREE.BoxGeometry(4.8, 1.0, 0.04), inner, 0, 1.0, z, I); add(new THREE.BoxGeometry(4.8, 0.36, 0.04), inner, 0, 2.2, z, I);
      for (const [x0, x1] of [[-2.4, -1.6], [-0.75, -0.35], [0.35, 0.75], [1.6, 2.4]]) add(new THREE.BoxGeometry(x1 - x0, 0.52, 0.04), inner, (x0 + x1) / 2, 1.76, z, I);
      add(new THREE.BoxGeometry(4.4, 0.08, 0.5), inner, 0, 0.95, s * 0.78, I); add(new THREE.BoxGeometry(4.4, 0.42, 0.05), inner, 0, 0.72, s * 0.55, I);
      for (const x of [-2, -1.6, -0.75, -0.35, 0.35, 0.75, 1.6, 2]) add(new THREE.BoxGeometry(0.04, 1.85, 0.04), inner, x, 1.45, s * 1.03, I); }
    add(new THREE.BoxGeometry(0.04, 1.9, 2.1), inner, -2.4, 1.45, 0, I);
    const grab = new THREE.MeshStandardMaterial({ color: 0x8a8c8e, metalness: 1, roughness: 0.3 }); for (const s of [-1, 1]) { const rr = add(new THREE.CylinderGeometry(0.015, 0.015, 4.2), grab, 0, 2.25, s * 0.6, I); rr.rotation.z = Math.PI / 2; }
    // rear doors (hinged at the rear corners): raised armour panel, ballistic window in a bezel, barrel hinges, latch rod, grab handle
    const dkM = new THREE.MeshStandardMaterial({ color: 0x1c1d1e, metalness: 0.25, roughness: 0.7 }), trimM = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.6 }), chM = new THREE.MeshStandardMaterial({ color: 0x7a7e82, metalness: 0.8, roughness: 0.5, envMapIntensity: 0.4 });
    this.doors = []; for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(2.95, 0.6, s * 1.19); g.add(piv); const cz = -s * 0.59;
      add(new THREE.BoxGeometry(0.08, 2.0, 1.18), outer, 0, 1.0, cz, piv);
      add(new THREE.BoxGeometry(0.02, 1.80, 1.0), outer, 0.05, 1.0, cz, piv); // raised panel
      for (const yy of [0.45, 1.05]) add(new THREE.BoxGeometry(0.012, 0.014, 0.98), trimM, 0.062, yy, cz, piv); // plate seams
      add(new THREE.BoxGeometry(0.035, 0.42, 0.52), trimM, 0.07, 1.55, cz, piv); add(new THREE.BoxGeometry(0.02, 0.31, 0.43), win, 0.09, 1.55, cz, piv); // ballistic window + bezel
      for (const [dy, dz] of [[-0.2, -0.22], [-0.2, 0.22], [0.2, -0.22], [0.2, 0.22]]) { const bolt = add(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6), chM, 0.092, 1.55 + dy, cz + dz, piv); bolt.rotation.z = Math.PI / 2; }
      for (const yy of [0.22, 1.0, 1.78]) { const bar = add(new THREE.CylinderGeometry(0.034, 0.034, 0.24, 10), dkM, 0.06, yy, -s * 0.03, piv); add(new THREE.BoxGeometry(0.02, 0.2, 0.2), dkM, 0.054, yy, -s * 0.14, piv); } // barrel hinges + leaves
      const rod = add(new THREE.CylinderGeometry(0.014, 0.014, 0.9, 8), chM, 0.115, 0.95, -s * 1.02, piv); for (const yy of [0.58, 1.32]) add(new THREE.BoxGeometry(0.06, 0.04, 0.04), dkM, 0.09, yy, -s * 1.02, piv); // latch rod
      add(new THREE.BoxGeometry(0.05, 0.10, 0.07), dkM, 0.09, 0.95, -s * 1.02, piv); // latch handle
      const dm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: bc.userData.mats.rear.map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })); dm.rotation.y = Math.PI / 2; dm.position.set(0.064, 0.82, cz); piv.add(dm);
      this.doors.push({ piv, s }); }
    // dome light + strobes
    add(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }), 0.2, 2.33, 0, I);
    this.dome = new THREE.PointLight(0xff6a40, 1.0, 6, 1.6); this.dome.position.set(0.2, 2.2, 0); g.add(this.dome);
    this.strobe = new THREE.PointLight(0xff1020, 0, 7, 1.6); this.strobe.position.set(-1.4, 2.0, 0); g.add(this.strobe);
    this.fill = new THREE.PointLight(0xcfe0ff, 5.2, 8, 1.3); this.fill.position.set(3.1, 2.0, 0.1); g.add(this.fill); // cool light from the canopy / store spilling in through the rear opening (reuses the old fill light: no extra light in the scene)
    // dim, believable cabin light: two white LED ceiling strips, a lit cab pass-through window with dash glow, and a little spill from the open rear
    const led = new THREE.MeshBasicMaterial({ color: 0xcfc9b8, toneMapped: false }); for (const x of [-1.0, 1.1]) for (const z of [-0.45, 0.45]) add(new THREE.BoxGeometry(1.1, 0.02, 0.05), led, x, 2.355, z, I);
    this.leds = [-1.0, 1.1].map((x) => { const l = new THREE.PointLight(0xf1ead8, 12.0, 7.5, 1.25); l.position.set(x, 2.2, 0); g.add(l); return l; });
    add(new THREE.BoxGeometry(0.02, 0.42, 0.9), new THREE.MeshBasicMaterial({ color: 0x3a6f95, toneMapped: false }), -2.37, 1.75, 0, I);
    this.dash = new THREE.PointLight(0x4a8cc0, 2.6, 5.0, 1.4); this.dash.position.set(-2.0, 1.6, 0); g.add(this.dash);
    // r23 camboot v3: the BearCat crew are the real customizable operator from Customize (same rig, helmet, knit balaclava,
    // chin strap, combat shirt, MOLLE carrier, knee pads, leg holster and tactical gloves as the bodycam power-on shot), each
    // painted with his own random look drawn from the Customize palettes (no two alike).
    this.mates = []; const looks = crewLooks(2);
    if (A.models.agent_rig && G.buildPlayerOperator) [[-1.05, 0], [0.55, 2]].forEach(([x, ph], i) => {
      const op = G.buildPlayerOperator(); G.paintOperatorLook(op, looks[i]); const o = op.rig, B = op.B; o.name = 'crew' + i; g.add(o);
      resetBones(Object.values(B)); for (const s of ['L', 'R']) B['hand' + s].scale.setScalar(0.88);
      // seated on the north bench: pelvis on the bench top, thighs forward, knees ~90 deg, boots flat on the floor
      const benchTop = 0.99, edgeZ = -0.53; o.position.set(x, 0, -0.84); o.updateMatrixWorld(true); const hip = B.hips.getWorldPosition(new THREE.Vector3()); g.worldToLocal(hip); o.position.y = benchTop + 0.09 - hip.y; o.updateMatrixWorld(true);
      B.hips.rotateX(-0.1); B.spine003 && B.spine003.rotateX(0.06); o.updateMatrixWorld(true);
      const Lw = (v) => g.localToWorld(new THREE.Vector3(...v));
      for (const s of ['L', 'R']) { const sx = s === 'L' ? 1 : -1; const footT = Lw([x + sx * 0.15, 0.6, edgeZ + 0.16]); twoBoneIK(B['thigh' + s], B['shin' + s], B['foot' + s], footT, Lw([x + sx * 0.25, 1.4, edgeZ + 1.2])); const f = B['foot' + s]; aimBoneTo(f, B['toe' + s] || f.children[0] || f, Lw([x + sx * 0.17, 0.53, edgeZ + 0.45])); }
      o.updateMatrixWorld(true);
      // carbine held two-handed at a seated low ready, parented to the chest so breathing / jolts carry it with the body
      const gun = G.previewGun ? G.previewGun('carbine') : null; if (gun) { gun.traverse((q) => { if (q.isMesh && q.material.color) q.material.color.multiplyScalar(1.25); }); B.spine003.add(gun); }
      const m = { m: o, B, op, carrier: op.carrier, helmet: op.helmet, gun, ph: i * 2.3 + Math.random() * 1.5, look: looks[i], y0: o.position.y, seatQ: {}, seed: i };
      for (const k in B) m.seatQ[k] = B[k].quaternion.clone();
      this.mates.push(m); this.poseSeat(m, 0.0, true); });
    this.crew = this.mates[1] || null; if (this.crew) this.crew.x0 = 0.55; this.exitPath = [[0.55, -0.84], [1.3, -0.5], [2.7, -0.35], [3.5, -0.6], [4.4, -2.0], [5.4, -4.0], [5.8, -6.2]];
    // r19: the scene's existing hemisphere light (no new light, no shader change) is lifted while the camera is inside / at the rear, then fades back so the store stays a night scene
    this.hemi = G.scene.children.find((c) => c.isHemisphereLight) || null; if (this.hemi) { this.hemi0 = { i: this.hemi.intensity, g: this.hemi.groundColor.clone(), s: this.hemi.color.clone() }; this.hemiG = new THREE.Color(0x242321); this.hemiS = new THREE.Color(0xa4a8ac); /* neutral, slightly warm ambient: a blue sky tint turned the dark kit pale blue */ }
    addBox(END_X - 3.3, Z - 1.35, END_X + 3.1, Z + 1.35, 2.7);
    this.hide = [G.arsenal && G.arsenal.root, G.fpbody, G.brim].filter(Boolean); for (const o of this.hide) o.visible = false;
    document.body.classList.add('intro');
    this.audio(); G.intro = this;
  }
  audio() { const ctx = AU.ctx; if (!ctx) return; const g = this.eng = ctx.createGain(); g.gain.value = 0.0001; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(g); g.connect(AU.master);
    this.oscs = []; for (const [f, a] of [[33, 1], [66, 0.5], [99, 0.25]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = a * 0.5; o.connect(og); og.connect(lp); o.start(); this.oscs.push(o); }
    const len = ctx.sampleRate * 2, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.7; const tg = this.tire = ctx.createGain(); tg.gain.value = 0.0001; ns.connect(bp); bp.connect(tg); tg.connect(AU.master); ns.start(); this.oscs.push(ns);
    g.gain.setTargetAtTime(0.5, ctx.currentTime, 0.3); tg.gain.setTargetAtTime(0.05, ctx.currentTime, 0.3);
    // electronic siren: wail while rolling, yelp after the stop, heard from outside the hull (muffled)
    const so = ctx.createOscillator(); so.type = 'sawtooth'; so.frequency.value = 700; const sl = ctx.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = 1400;
    const sg = this.siren = ctx.createGain(); sg.gain.value = 0.0001; so.connect(sl); sl.connect(sg); sg.connect(AU.master); so.start(); this.oscs.push(so); this.sirenOsc = so; sg.gain.setTargetAtTime(0.05, ctx.currentTime, 0.8);
    setTimeout(() => { if (this.done) return; AU.play('mc_squelch', { vol: 0.5, dur: 0.5 }); const l = 'All units, 2-11 in progress, Quik Stop on 4th. Multiple masked suspects, armed. Hostages inside. SF-04, breaching in 5.'; window.UI && UI.sub('DISPATCH: "' + l + '"', 6); AU.speak(l, { rate: 1.15, pitch: 0.85 }); }, 700); }
  stopAudio(fast) { const ctx = AU.ctx; if (!ctx || !this.eng) return; const tc = fast ? 0.05 : 0.6; this.eng.gain.setTargetAtTime(0.0001, ctx.currentTime, tc); this.tire.gain.setTargetAtTime(0.0001, ctx.currentTime, tc * 0.5); if (this.siren) this.siren.gain.setTargetAtTime(fast ? 0.0001 : 0.035, ctx.currentTime, tc); setTimeout(() => { for (const o of this.oscs) try { o.stop(); } catch (e) {} }, 3000); }
  skip() { if (this.done) return; this.skipped = true; this.finish(); }

  // seated crew pose for time t: base seat + breathing + road jolts + braking brace + head glances + small rifle adjustments, then the two-handed grip
  poseSeat(m, t, init) {
    const B = m.B, o = m.m; for (const k in m.seatQ) B[k].quaternion.copy(m.seatQ[k]);
    const ph = m.ph, moving = t < DRIVE, roll = moving ? 1 - t / DRIVE : 0;
    // breathing: out of phase per crew member, ~14 breaths/min, chest and shoulders rise a little
    const br = Math.sin(t * 1.45 + ph); const chest = 0.012 * br;
    if (B.spine002) B.spine002.rotateX(-chest); if (B.spine003) B.spine003.rotateX(-chest * 0.8);
    // suspension: small jolts while rolling (follows the truck's own bump), and a forward brace as the truck brakes to a stop
    const jolt = moving ? (Math.sin(t * 11 + ph * 0.3) * 0.5 + Math.sin(t * 4.3) * 0.5) * (0.4 + roll) : 0;
    const brake = ss(DRIVE - 1.1, DRIVE - 0.15, t) * (1 - ss(DRIVE + 0.25, DRIVE + 1.1, t));
    const lean = 0.11 * brake + 0.012 * jolt;
    if (B.spine001) B.spine001.rotateX(lean * 0.5); if (B.spine002) B.spine002.rotateX(lean * 0.5);
    o.position.y = m.y0 + 0.004 * jolt - 0.006 * brake;
    // small weight shifts: torso sway, knees
    const sway = Math.sin(t * 0.37 + ph * 1.7) * 0.018; if (B.spine001) B.spine001.rotateZ(sway);
    // head: slow glances - toward the teammate across / beside him, the side windows, and the rear doors as they pull up; different timing per man
    const sd = m.seed; const g1 = Math.sin(t * 0.31 + sd * 2.1), g2 = Math.sin(t * 0.53 + 1.3 + sd * 0.9);
    let yaw = 0.55 * g1 * (0.55 + 0.45 * Math.sin(t * 0.17 + sd)) + 0.12 * g2;
    const rear = ss(DRIVE - 1.6 + sd * 0.5, DRIVE - 0.4 + sd * 0.5, t) * (1 - ss(DRIVE + 1.2 + sd * 0.3, DRIVE + 2.0 + sd * 0.3, t));
    yaw = yaw * (1 - rear) + (sd === 0 ? 0.62 : 0.5) * rear; // look back toward the rear doors before they open
    const pitch = 0.06 + 0.05 * Math.sin(t * 0.43 + sd * 1.1) - 0.05 * brake;
    if (B.neck) { B.neck.rotation.order; B.neck.rotateY(yaw * 0.4); B.neck.rotateX(pitch * 0.4); } if (B.head) { B.head.rotateY(yaw * 0.6); B.head.rotateX(pitch * 0.6); }
    o.updateMatrixWorld(true);
    if (m.gun) {
      // rifle: seated low ready across the chest; slight angle adjustments, tucked a touch closer as the truck slows / brakes
      const tuck = ss(DRIVE - 2.2, DRIVE, t) * 0.6 + 0.4 * brake;
      const adj = Math.sin(t * 0.6 + ph) * 0.025;
      const d = new THREE.Vector3(...SEAT_GUN.d); d.x += adj; d.y += 0.05 * tuck - 0.01 * br + 0.015 * jolt; d.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); if (SEAT_GUN.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), SEAT_GUN.roll));
      // keep the rifle upright (top of the receiver up)
      { let best = -9, bq = q.clone(); for (let a = 0; a < 6.283; a += 0.025) { const qq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qq); if (up.y > best) { best = up.y; bq = qq; } } q.copy(bq); }
      const rig = o; rig.updateMatrixWorld(true);
      const anchor = rig.localToWorld(new THREE.Vector3(SEAT_GUN.p[0], SEAT_GUN.p[1] + 0.006 * br - 0.02 * tuck, SEAT_GUN.p[2] - 0.015 * tuck));
      const wq = rig.getWorldQuaternion(new THREE.Quaternion()).multiply(q);
      const H = GRIP_R; const gp = anchor.clone().sub(new THREE.Vector3(...H).applyQuaternion(wq));
      const par = m.gun.parent; m.gun.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); m.gun.position.copy(par.worldToLocal(gp.clone()));
      m.gun.updateMatrixWorld(true);
      G.crewRifleGrip(m.op, m.gun, SEAT_POLES);
    }
    o.updateMatrixWorld(true);
  }
  // one teammate stands up once the doors are open and jogs out ahead of the camera (the camera has turned away by then, so the pose swap is not seen)
  startExit(m) { const o = m.m, B = m.B; this.truck.position.x = this.truck.position.x; this.truck.updateMatrixWorld(true); /* a stale truck matrix (e.g. when the clock is jumped) put his kit in the wrong place */ resetBones(Object.values(B)); o.rotation.y = Math.PI / 2; o.position.set(m.x0, 0, -0.84); const clip = THREE.AnimationClip.findByName(A.models.agent_rig.animations, 'Jog_Fwd_Loop'); m.mixer = new THREE.AnimationMixer(o); if (clip) m.mixer.clipAction(clip).play(); m.mixer.update(0); o.updateMatrixWorld(true); const g = this.truck;
    // r23 camboot v3: carrier, helmet and gun are already bone-parented on the Customize operator; just stand him up and hold the rifle two-handed
    if (m.gun) m.gun.visible = true; this.poseJog(m);
    m.d = 0; m.out = true; }
  // hop-out / jog: rifle at a two-handed low ready across the chest, muzzle down-left, stock tucked into the right shoulder pocket
  poseJog(m) {
    if (!m.gun) return; const o = m.m, B = m.B; o.updateMatrixWorld(true);
    for (const s of ['L', 'R']) B['hand' + s].scale.setScalar(0.88);
    const d = new THREE.Vector3(...JOG_GUN.d).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d);
    { let best = -9, bq = q.clone(); for (let a = 0; a < 6.283; a += 0.025) { const qq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qq); if (up.y + 0.25 * up.z > best) { best = up.y + 0.25 * up.z; bq = qq; } } q.copy(bq); }
    const anchor = o.localToWorld(new THREE.Vector3(...JOG_GUN.p)); const wq = o.getWorldQuaternion(new THREE.Quaternion()).multiply(q);
    const gp = anchor.clone().sub(new THREE.Vector3(...GRIP_R).applyQuaternion(wq)); const par = m.gun.parent;
    m.gun.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); m.gun.position.copy(par.worldToLocal(gp.clone())); m.gun.updateMatrixWorld(true);
    G.crewRifleGrip(m.op, m.gun, JOG_POLES); o.updateMatrixWorld(true);
  }
  // after the cutscene ends he keeps jogging towards the cruiser for a few more seconds (driven from his own render callback), then drops out of the scene
  runOn(m) { let last = performance.now(); const body = []; m.m.traverse((q) => { if (q.isSkinnedMesh) body.push(q); }); const P = this.exitPath; let tot = 0; for (let i = 0; i < P.length - 1; i++) tot += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    body[0].onBeforeRender = () => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; if (!m.out) return; this.stepExit(m, dt); if (m.d >= tot - 0.05) { m.out = false; m.m.visible = false; if (m.carrier) m.carrier.visible = false; if (m.helmet) m.helmet.visible = false; if (m.gun) m.gun.visible = false; } }; }
  stepExit(m, dt) { if (!m.out) return; const P = this.exitPath; m.d += dt * 2.2; let d = m.d, i = 0; while (i < P.length - 2 && d > Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])) { d -= Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); i++; }
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.min(1, d / L); m.m.position.set(a[0] + (b[0] - a[0]) * u, 0, a[1] + (b[1] - a[1]) * u); const want = Math.atan2(b[0] - a[0], b[1] - a[1]); let dy = want - m.m.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); m.m.rotation.y += dy * Math.min(1, dt * 7); m.mixer.update(dt); this.poseJog(m); }
  update(dt) {
    if (this.done) return true; this.t += dt; const t = this.t; const cam = G.camera; const g = this.truck;
    const k = ease(t / DRIVE); const x = START_X + (END_X - START_X) * k; g.position.x = x; const moving = t < DRIVE; const sp = moving ? (1 - t / DRIVE) : 0;
    const bump = moving ? (Math.sin(t * 11) * 0.012 + Math.sin(t * 4.3) * 0.02) * (0.4 + sp) : 0; g.position.y = bump * 0.5; g.rotation.z = moving ? Math.sin(t * 2.7) * 0.01 * sp : 0;
    if (t >= DRIVE && !this.braked) { this.braked = true; this.stopAudio(false); AU.play('stomp', { vol: 0.5, rate: 0.6 }); G.shake = 0.3; }
    const t0b = DRIVE + 0.6, inside = 1 - ease((t - t0b - 1.7) / 1.6); // 1 in the cabin, 0 once he is on the step
    if (this.hemi) { const h = this.hemi, b = this.hemi0; h.intensity = b.i + (0.42 - b.i) * inside; h.groundColor.copy(b.g).lerp(this.hemiG, inside); h.color.copy(b.s).lerp(this.hemiS, inside); }
    const fp = flashPattern(performance.now() / 1000), fl = fp[0], fr = fp[1]; const ph = fl >= fr;
    this.lb.r.color.setHex(0); this.lb.b.color.setHex(0); this.strobe.color.setHex(ph ? 0xff1020 : 0x1840ff); this.strobe.intensity = (1.0 + 2.6 * Math.max(fl, fr)) * (0.5 + 0.5 * (1 - inside) + 0.35 * inside);
    if (this.roofLight) { this.roofLight.color.setHex(ph ? 0xff1020 : 0x1840ff); this.roofLight.intensity = 30 * Math.max(fl, fr) * (1 - 0.55 * inside); }
    if (this.sirenOsc && AU.ctx) { const now = AU.ctx.currentTime; let f; if (moving) { const u = (t % 3.6) / 3.6; f = 600 + 800 * (0.5 - 0.5 * Math.cos(u * Math.PI * 2)); } else { const u = (t % 0.42) / 0.42; f = 700 + 750 * (0.5 - 0.5 * Math.cos(u * Math.PI * 2)); } this.sirenOsc.frequency.setTargetAtTime(f, now, 0.02); }
    if (this.crew && !this.skipped && !this.crew.out && t > DRIVE + 1.6) this.startExit(this.crew); if (this.crew && this.crew.out) this.stepExit(this.crew, dt);
    for (const m of this.mates) { if (m.out) continue; this.poseSeat(m, t); }
    // doors
    if (t > DRIVE + 0.35 && !this.clank) { this.clank = true; AU.play('mc_magin1', { vol: 1, rate: 0.5 }); AU.play('fd_barge1', { vol: 0.6, rate: 0.6 }); }
    const dk = ease((t - DRIVE - 0.45) / 0.9); for (const d of this.doors) d.piv.rotation.y = d.s * dk * 1.9;
    // camera: seated (looking across at the team & slit windows) -> stand, turn to the rear, step out, face the store
    const seat = new THREE.Vector3(-0.2, 1.84, 0.74), stand = new THREE.Vector3(1.6, 1.98, 0.1), door = new THREE.Vector3(2.6, 1.98, 0), out = new THREE.Vector3(3.8, 1.62, 0.9);
    const tl = (a, b, u) => a.clone().lerp(b, ease(u)); let lp, yaw, pitch = -0.04;
    const t0 = DRIVE + 0.6; const look = moving ? Math.sin(t * 0.5) * 0.25 + (t > 2.5 && t < 5 ? 0.15 : 0) : 0;
    if (t < t0) { lp = seat; yaw = 0.05 + look * 0.6; pitch = t < 2.6 ? -0.3 : -0.3 + Math.min(1, (t - 2.6) / 0.8) * 0.24; }
    else if (t < t0 + 1.0) { const u = (t - t0) / 1.0; lp = tl(seat, stand, u); yaw = 0.1 + (-Math.PI / 2 - 0.1) * ease(u); }
    else if (t < t0 + 1.7) { const u = (t - t0 - 1.0) / 0.7; lp = tl(stand, door, u); yaw = -Math.PI / 2; }
    else { const u = Math.min(1, (t - t0 - 1.7) / 1.1); lp = tl(door, out, u); yaw = -Math.PI / 2 + (Math.PI / 2) * ease(u); }
    const wp = lp.clone(); wp.applyEuler(new THREE.Euler(0, g.rotation.y, 0)); wp.add(g.position);
    const sh = (G.shake || 0) * 0.02; G.shake = Math.max(0, (G.shake || 0) - dt);
    cam.position.copy(wp); cam.position.y += bump + (Math.random() - 0.5) * sh;
    // body-worn camera: low-frequency drift + breathing, plus footstep bob while walking to the rear and stepping down
    const drift = (a, b) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.7) * 0.4;
    const walking = t > t0 && t < t0 + 1.7, stepping = t >= t0 + 1.7 && t < t0 + 2.8;
    const bob = walking ? Math.abs(Math.sin((t - t0) * 7.5)) * 0.025 : stepping ? Math.abs(Math.sin((t - t0 - 1.7) * 6.5)) * 0.035 : Math.sin(t * 1.3) * 0.004;
    cam.position.y += bob;
    const hy = drift(0.9, 2.3) * 0.012, hp = drift(1.1, 2.9) * 0.008, roll = drift(0.7, 1.9) * 0.010 + (walking || stepping ? Math.sin((t - t0) * 7.5) * 0.012 : 0);
    cam.rotation.set(pitch + bump * 0.5 + hp - bob * 0.3, yaw + hy, (moving ? Math.sin(t * 2.1) * 0.012 : 0) + roll);
    if (t >= T_END) { if (!this.boot) this.startBoot(); this.stepBoot(t - T_END, dt); if (t >= T_END + BOOT_LEN) { this.finish(); return true; } }
    return false;
  }
  // ---------- r23 camboot: bodycam power-on shot ----------
  buildOperator() {
    // r23 camboot v2: the real customizable operator from Customize (helmet, knit balaclava, combat shirt, MOLLE carrier, leg holster, tactical gloves),
    // coloured from the player's current Customize loadout. Built in src/main.js (buildPlayerOperator) and handed over on G.
    const OPW = G.buildPlayerOperator(); const o = OPW.rig, B = OPW.B, mx = OPW.mixer, carrier = OPW.carrier;
    o.position.set(OP[0], 0, OP[1]); o.rotation.y = OP_YAW; G.scene.add(o); mx.update(0.3); o.updateMatrixWorld(true);
    // chest bodycam: Axon-Body-style rounded black unit clipped on the admin pouch at the upper centre of the carrier, big round centre button, status LED on top
    const cam = new THREE.Group(); cam.name = 'chest_bodycam';
    const blk = new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.45, metalness: 0.2 }), dk = new THREE.MeshStandardMaterial({ color: 0x070708, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.084, 0.026), blk); cam.add(body);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.076, 0.003), dk); face.position.z = 0.0135; cam.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0022, 8, 28), new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.4, metalness: 0.5 })); ring.position.set(0, -0.004, 0.0155); cam.add(ring);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.004, 28), new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.35 })); btn.rotation.x = Math.PI / 2; btn.position.set(0, -0.004, 0.016); cam.add(btn);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 18), new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.08, metalness: 0.6 })); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.028, 0.016); cam.add(lens);
    const ledM = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x000000, roughness: 0.3, toneMapped: false });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.006, 0.006), ledM); led.position.set(0, 0.0435, 0.006); cam.add(led);
    const ledF = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 12), ledM); ledF.position.set(0.016, 0.03, 0.0155); cam.add(ledF);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.012), dk); clip.position.z = -0.018; cam.add(clip);
    // Customize carrier: front surface at z = 0.131 + k + (y - 0.02) * tan(-0.12); admin pouch front ~ +0.05, so the cam back sits just proud of it
    const cy = 0.104, FR = Math.tan(-0.12), front = 0.131 + 0.054 + (cy - 0.02) * FR;
    // bone-parented carrier: its local +Z is the chest front (the old scene-level carrier was turned 180 deg)
    cam.position.set(0.0, cy, front + 0.0135); cam.rotation.x = -0.12; carrier.add(cam);
    // natural tactical lighting: a soft neutral key from the front three-quarter, cool rim, low fill - keeps the Customize colours dark and true (not washed grey)
    const key = new THREE.SpotLight(0xfff1e0, 9, 7, 0.7, 0.7, 1.4); key.position.set(OP[0] + 0.9, 2.7, OP[1] - 2.0); key.target.position.set(OP[0], 1.35, OP[1]); G.scene.add(key); G.scene.add(key.target);
    const rim = new THREE.PointLight(0xbfd4ff, 1.4, 4, 1.6); rim.position.set(OP[0] - 1.1, 2.1, OP[1] + 1.0); G.scene.add(rim);
    const fillL = new THREE.PointLight(0xffe8d2, 1.2, 4, 1.6); fillL.position.set(OP[0] - 0.9, 1.5, OP[1] - 1.6); G.scene.add(fillL);
    this.op = { o, B, mx, bala: OPW.bala, carrier, cam, ledM, helmet: OPW.helmet, key, rim, fillL, OPW };
    measureHand(B, 'R'); measureHand(B, 'L');
  }
  placeGear() {
    const P = this.op; if (!P) return; if (G.paintPlayerOperator) G.paintPlayerOperator(P.OPW); /* live: follows the player's Customize colours */
  }
  startBoot() {
    this.boot = true; this.beeped = false; this.clicked = false;
    try { this.buildOperator(); } catch (e) { console.warn('camboot operator', e); this.op = null; }
    // the teammate who jogged ahead would stand in the shot: park him out of frame
    if (this.siren && AU.ctx) this.siren.gain.setTargetAtTime(0.02, AU.ctx.currentTime, 0.3);
    document.body.classList.add('camboot');
  }
  beep() { const ctx = AU.ctx; if (!ctx) return; const t0 = ctx.currentTime + 0.01;
    // crisp electronic double-beep (two short rising piezo tones), non-speech
    for (const [dt0, f] of [[0, 2637], [0.13, 3136]]) { const o = ctx.createOscillator(), g = ctx.createGain(), hp = ctx.createBiquadFilter(); o.type = 'square'; o.frequency.setValueAtTime(f, t0 + dt0); hp.type = 'highpass'; hp.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t0 + dt0); g.gain.exponentialRampToValueAtTime(0.16, t0 + dt0 + 0.006); g.gain.setValueAtTime(0.16, t0 + dt0 + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt0 + 0.085);
      o.connect(hp); hp.connect(g); g.connect(AU.master); o.start(t0 + dt0); o.stop(t0 + dt0 + 0.1); } }
  stepBoot(u, dt) {
    const cam = G.camera; const P = this.op;
    // truck stays parked, lights keep flashing
    const g = this.truck; g.position.set(END_X, 0, Z); g.rotation.z = 0;
    const fp = flashPattern(performance.now() / 1000); this.strobe.color.setHex(fp[0] >= fp[1] ? 0xff1020 : 0x1840ff); this.strobe.intensity = 1.0 + 2.6 * Math.max(fp[0], fp[1]);
    if (this.roofLight) { this.roofLight.color.setHex(fp[0] >= fp[1] ? 0xff1020 : 0x1840ff); this.roofLight.intensity = 30 * Math.max(fp[0], fp[1]); }
    if (this.crew && this.crew.out) { this.stepExit(this.crew, dt); } // the teammate keeps jogging on his exit path (already past the truck by now)
    if (!P) return;
    P.mx.update(dt); P.o.updateMatrixWorld(true);
    const B = P.B;
    // look down at the chest cam, then back up
    const look = ss(0.05, 0.5, u) * (1 - ss(1.45, 1.85, u));
    if (B.neck) B.neck.rotateX(0.28 * look); if (B.head) B.head.rotateX(0.42 * look);
    P.o.updateMatrixWorld(true); this.placeGear();
    const C = P.cam.localToWorld(new THREE.Vector3(0, -0.004, 0.02));
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(P.cam.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(); const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(); // right = fwd x up
    // reach: right hand comes up from the rifle/low ready to the centre button, presses, holds, drops away
    const reach = ss(0.25, 0.85, u) * (1 - ss(1.35, 1.75, u));
    const press = ss(0.85, 0.98, u) * (1 - ss(1.15, 1.3, u));
    const chestR = B.upper_armR.parent ? B.upper_armR.getWorldPosition(new THREE.Vector3()) : C.clone();
    const side = Math.sign(chestR.clone().sub(C).dot(right)) || 1;
    const rest = C.clone().addScaledVector(right, 0.3 * side).add(new THREE.Vector3(0, -0.42, 0)).addScaledVector(fwd, 0.12);
    const tgtBtn = C.clone().addScaledVector(fwd, 0.06 - 0.01 * press).add(new THREE.Vector3(0, -0.085, 0)).addScaledVector(right, 0.06 * side); /* r23 camboot v2: wrist below the bodycam, extended index fingertip reaches up onto the centre button so the unit + LED stay visible */
    const tgt = rest.lerp(tgtBtn, reach); tgt.y += Math.sin(reach * Math.PI) * 0.05;
    const pole = chestR.clone().addScaledVector(right, 0.35 * side).add(new THREE.Vector3(0, -0.45, 0)).addScaledVector(fwd, 0.35);
    twoBoneIK(B.upper_armR, B.forearmR, B.handR, tgt, pole);
    { const fd = new THREE.Vector3(0, 1, 0).addScaledVector(fwd, -0.45).addScaledVector(right, -0.15 * side).normalize(); const td = fwd.clone().negate().addScaledVector(right, -0.2 * side).normalize(); /* palm faces the chest */ orientHand(B.handR, fd, td); } /* fingers point up at the button, back of the glove toward the camera */
    const c = 0.35 + 1.0 * reach; curl(B, 'R', { index: [0.05, 0.08 + 0.5 * (1 - reach), 0.05], middle: c, ring: c + 0.1, pinky: c + 0.15, thumb: 0.3 });
    P.o.updateMatrixWorld(true); this.placeGear();
    // LED: off -> on press: red blink, then solid/green recording blink
    const on = u >= 0.97; if (on && !this.beeped) { this.beeped = true; this.beep(); }
    if (u >= 0.9 && !this.clicked) { this.clicked = true; AU.play('mc_dry', { vol: 0.35, rate: 1.4 }); }
    let col = 0x000000, inten = 0; if (on) { const tt = u - 0.97; if (tt < 0.3) { col = 0xff2a14; inten = (Math.floor(tt * 12) % 2) ? 0.6 : 3.0; } else { col = 0x28ff48; inten = (Math.floor((tt - 0.3) * 3) % 2) ? 2.6 : 0.9; } }
    P.ledM.emissive.setHex(col); P.ledM.color.setHex(on ? col : 0x1a1a1a); P.ledM.emissiveIntensity = inten;
    // camera: swing from the hop-out eye view round to a chest-height three-quarter front shot, push in
    const eye = g.localToWorld(new THREE.Vector3(3.8, 1.62, 0.9));
    const k = ss(0, 0.45, u), push = ss(0.3, 1.7, u);
    // r23 camboot v2: closer medium close-up (head, shoulders, chest) three-quarter view
    const shot = C.clone().addScaledVector(fwd, 0.66 - 0.06 * push).addScaledVector(right, 0.36 * side).add(new THREE.Vector3(0, 0.12 - 0.04 * push, 0));
    cam.position.copy(eye).lerp(shot, k);
    const lookAt = eye.clone().addScaledVector(new THREE.Vector3(Math.sin(0.12), 0, Math.cos(0.12)).negate(), 3).lerp(C.clone().add(new THREE.Vector3(0, 0.1 - 0.02 * push, 0)), k);
    cam.up.set(0, 1, 0); cam.lookAt(lookAt); cam.rotation.z += Math.sin(u * 1.7) * 0.006;
  }
  clearBoot() {
    document.body.classList.remove('camboot');
    if (this.op) { const P = this.op; G.scene.remove(P.o); if (P.fillL) G.scene.remove(P.fillL); if (P.key) { G.scene.remove(P.key); G.scene.remove(P.key.target); } if (P.rim) G.scene.remove(P.rim); this.op = null; }
  }
  finish() { this.done = true; this.clearBoot(); if (this.hemi) { this.hemi.intensity = this.hemi0.i; this.hemi.groundColor.copy(this.hemi0.g); this.hemi.color.copy(this.hemi0.s); } G.intro = null; this.truck.position.set(END_X, 0, Z); for (const d of this.doors) d.piv.rotation.y = d.s * 1.9; this.strobe.intensity = 0; this.dome.intensity = 0.8; for (const l of this.leds) l.intensity = 1.8; this.fill.intensity = 1.2; this.stopAudio(true); if (this.siren && AU.ctx) this.siren.gain.setTargetAtTime(0.0001, AU.ctx.currentTime, 0.05);
    if (this.roofLight) { const rl = this.roofLight; rl.onBeforeRender = () => { const f = flashPattern(performance.now() / 1000); rl.color.setHex(f[0] >= f[1] ? 0xff1020 : 0x1840ff); rl.intensity = 26 * Math.max(f[0], f[1]); }; }
    for (const m of this.mates) { if (m === this.crew && m.out) { this.runOn(m); continue; } m.m.visible = false; if (m.carrier) m.carrier.visible = false; if (m.helmet) m.helmet.visible = false; if (m.gun) m.gun.visible = false; }
    for (const o of this.hide) o.visible = true; document.body.classList.remove('intro'); const P = G.player; if (P) { P.pos.set(END_X + 3.8, 0, Z + 0.9); P.yaw = 0.12; P.pitch = -0.04; } if (G.arsenal) G.arsenal.equipT = 0.45; this.onDone && this.onDone(); }
}
