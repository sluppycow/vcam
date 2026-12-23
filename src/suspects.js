import { robberVest } from './fpbody.js';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { G, A, collide, losClear, litAt, emit } from './state.js';
import { AU } from './audio.js';
import { fx } from './weapons.js';
import { Foley } from './actorfoley.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); // r24: V(x, y, z) used to drop its arguments (always (0,0,0)), which made poseCuffed / poseHandsUp aim straight back
const _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
// Character outlines were a game-y highlight (red/yellow/green hulls). They read as cartoony, so they are off; the HUD tags (ARMED SUSPECT / SUSPECT COMPLIANT / HOSTAGE) carry the info.
const OUTLINES = false;
function outlineMat(color) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  m.userData.u = { uThick: { value: 0.012 } };
  m.onBeforeCompile = (sh) => { sh.uniforms.uThick = m.userData.u.uThick; sh.vertexShader = 'uniform float uThick;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_SKINNING\n vec3 vn = normalize(normalMatrix * objectNormal);\n mvPosition.xyz += vn * uThick;\n gl_Position = projectionMatrix * mvPosition;\n#endif'); };
  m.customProgramCacheKey = () => 'vcamOutline'; return m;
}
// point bone so that the direction to its child matches dir (world space)
function ik2(up, lo, end, target, pole) { up.updateWorldMatrix(true, false); const S = up.getWorldPosition(new THREE.Vector3()), F = lo.getWorldPosition(new THREE.Vector3()), H = end.getWorldPosition(new THREE.Vector3());
  const a = S.distanceTo(F), b = F.distanceTo(H); const dv = target.clone().sub(S); let dist = Math.min(dv.length(), (a + b) * 0.98); if (dist < 1e-4) return; const d = dv.normalize();
  const cosA = Math.min(1, Math.max(-1, (a * a + dist * dist - b * b) / (2 * a * dist))); const sinA = Math.sqrt(1 - cosA * cosA);
  const p = pole.clone().sub(S); p.addScaledVector(d, -p.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
  const E = S.clone().addScaledVector(d, a * cosA).addScaledVector(p, a * sinA);
  aimBone(up, lo, E.sub(S)); const F2 = lo.getWorldPosition(new THREE.Vector3()); aimBone(lo, end, target.clone().sub(F2)); }
function aimBone(bone, child, dir, k = 1) {
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false);
  const bp = bone.getWorldPosition(_a), cp = child.getWorldPosition(_b); const cur = _c.subVectors(cp, bp).normalize();
  _q.setFromUnitVectors(cur, dir.clone().normalize()); if (k < 1) _q.slerp(new THREE.Quaternion(), 1 - k);
  const wq = bone.getWorldQuaternion(new THREE.Quaternion()); const nq = _q.multiply(wq); const pq = bone.parent.getWorldQuaternion(_q2); bone.quaternion.copy(pq.invert().multiply(nq)); bone.updateWorldMatrix(false, true);
}
const MASK_TEX = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0d0d0e'; g.fillRect(0, 0, 256, 128); for (let i = 0; i < 1800; i++) { g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '40,40,44' : '0,0,0') + ',0.6)'; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 1); }
  g.fillStyle = '#3a2a22'; g.beginPath(); g.ellipse(64, 56, 26, 6, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0a0705'; g.beginPath(); g.arc(54, 56, 3.5, 0, 7); g.arc(74, 56, 3.5, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const KINDS = ['survivor_worker_lo', 'survivor_commuter_lo', 'survivor_woman_lo'];
export class Person {
  constructor(kind, modelName, x, z, yaw) {
    this.kind = kind; this.pos = new THREE.Vector3(x, 0, z); this.yaw = yaw; this.hp = kind === 'robber' ? 100 : 60; this.dead = false; this.state = 'idle'; this.spotT = 0; this.spotted = false;
    const g = A.models[modelName]; this.root = new THREE.Group(); G.scene.add(this.root); this.model = SkeletonUtils.clone(g.scene); this.root.add(this.model); this.clips = g.animations;
    this.meshes = []; this.model.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; o.material = o.material.clone(); o.material.envMapIntensity = 0.25; this.meshes.push(o); } });
    this.B = {}; for (const n of ['head', 'neck_01', 'spine_02', 'spine_03', 'pelvis', 'upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'thigh_l', 'thigh_r']) this.B[n] = this.model.getObjectByName(n);
    this.mixer = new THREE.AnimationMixer(this.model); this.acts = {}; this.cur = null; this.curName = '';
    // outlines (inverted hull, skinned)
    this.omat = outlineMat(kind === 'robber' ? 0xff1a10 : 0x20ff60); this.outs = [];
    for (const o of this.meshes) if (o.isSkinnedMesh) { const h = new THREE.SkinnedMesh(o.geometry, this.omat); h.bind(o.skeleton, o.bindMatrix); h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); h.frustumCulled = false; h.renderOrder = 3; h.visible = false; o.parent.add(h); this.outs.push(h); }
    // hitboxes
    const hbm = new THREE.MeshBasicMaterial({ visible: false }); this.hb = {
      head: new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), hbm), chest: new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.3), hbm), legs: new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.85, 0.28), hbm) };
    for (const [k, m] of Object.entries(this.hb)) { m.userData = { person: this, part: k, mult: k === 'head' ? 3.5 : k === 'legs' ? 0.6 : 1 }; G.scene.add(m); (G.hitboxes ||= []).push(m); }
    this.play('Idle_Loop'); G.people.push(this);
  }
  play(name, { fade = 0.25, once = false, speed = 1 } = {}) { let a = this.acts[name]; if (!a) { const c = THREE.AnimationClip.findByName(this.clips, name); if (!c) return null; a = this.acts[name] = this.mixer.clipAction(c); } a.timeScale = speed; if (this.cur === a) return a; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1); a.play(); if (this.cur) this.cur.crossFadeTo(a, fade, false); this.cur = a; this.curName = name; return a; }
  headPos(v = V()) { return this.B.head ? this.B.head.getWorldPosition(v).add(_c.set(0, 0.08, 0)) : v.copy(this.pos).setY(1.6); }
  chestPos(v = V()) { return this.B.spine_03 ? this.B.spine_03.getWorldPosition(v) : v.copy(this.pos).setY(1.25); }
  fwd() { return V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  syncHB() { this.headPos(this.hb.head.position); this.chestPos(this.hb.chest.position); this.hb.chest.position.y -= 0.12; this.hb.chest.rotation.y = this.yaw; const p = this.B.pelvis ? this.B.pelvis.getWorldPosition(_a) : this.pos; this.hb.legs.position.set(p.x, Math.max(0.3, p.y - 0.42), p.z); this.hb.legs.rotation.y = this.yaw; if (this.dead) for (const m of Object.values(this.hb)) m.position.y = -10; }
  // arms posing helpers (world-space)
  poseAim(target, oneHanded = false) { const B = this.B; if (!B.upperarm_r) return; const sh = B.upperarm_r.getWorldPosition(V()); const d = V().subVectors(target, sh).normalize(); const inward = V().crossVectors(d, V(0, 1, 0)).normalize();
    aimBone(B.upperarm_r, B.lowerarm_r, d.clone().addScaledVector(inward, oneHanded ? 0.06 : 0.15)); aimBone(B.lowerarm_r, B.hand_r, d);
    if (oneHanded) return;
    const grip = B.hand_r.getWorldPosition(V()).addScaledVector(d, -0.02); const shl = B.upperarm_l.getWorldPosition(V()); const mid = V().addVectors(shl, grip).multiplyScalar(0.5).add(V(0, -0.12, 0)).addScaledVector(d, 0.05);
    aimBone(B.upperarm_l, B.lowerarm_l, V().subVectors(mid, shl)); aimBone(B.lowerarm_l, B.hand_l, V().subVectors(grip, B.lowerarm_l.getWorldPosition(V()))); }
  poseHandsUp(k = 1) { const B = this.B; if (!B.upperarm_r) return; const r = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); for (const s of [1, -1]) { const ua = s > 0 ? B.upperarm_r : B.upperarm_l, la = s > 0 ? B.lowerarm_r : B.lowerarm_l, h = s > 0 ? B.hand_r : B.hand_l; aimBone(ua, la, V(0, 0.25, 0).addScaledVector(r, s * 0.9).addScaledVector(this.fwd(), 0.15), k); aimBone(la, h, V(0, 1, 0).addScaledVector(r, s * 0.1).addScaledVector(this.fwd(), 0.1), k); } }
  // r24: cuffed / zip-tied behind the back. Two-bone IK per arm: the wrist goes to a point just behind the lumbar spine / belt line,
  // ~6 cm off the midline so the two wrists sit ~12 cm apart; the elbow pole points down, back and slightly out, so the elbow
  // flexes the natural way (forearm folding toward the upper arm's front) and stays behind the ribs instead of winging out sideways.
  poseCuffed(k = 1) { const B = this.B; if (!B.upperarm_r || !B.pelvis) return; const r = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const b = this.fwd().negate();
    const pel = B.pelvis.getWorldPosition(V()); const names = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'];
    const before = k < 1 ? names.map((n) => B[n].quaternion.clone()) : null;
    for (const s of [1, -1]) { const ua = s > 0 ? B.upperarm_r : B.upperarm_l, la = s > 0 ? B.lowerarm_r : B.lowerarm_l, h = s > 0 ? B.hand_r : B.hand_l;
      const tgt = pel.clone().addScaledVector(b, 0.17).add(V(0, 0.07, 0)).addScaledVector(r, s * 0.06);
      const S = ua.getWorldPosition(V()); const pole = S.clone().addScaledVector(b, 0.9).addScaledVector(r, s * 0.2).add(V(0, -0.35, 0)); // r24: pole mostly BEHIND the shoulder, so the elbow sits back and the forearm folds forward to the wrists (the old down-heavy pole bent the elbow backward)
      ik2(ua, la, h, tgt, pole); }
    if (before) names.forEach((n, i) => { const q = B[n].quaternion.clone(); B[n].quaternion.copy(before[i]).slerp(q, k); });
    this.model.updateMatrixWorld(true); }
  // blend factor that eases the arms from the surrender pose into the cuffed pose after cuffing (~0.45 s)
  cuffBlend(dt) { if (!this.cuffed) return 0; this.cuffK = Math.min(1, (this.cuffK || 0) + dt * 2.2); const k = this.cuffK; return k * k * (3 - 2 * k); }
  attachWoundForHit(point, dir, part) {
    if (!point || !fx || !fx.attachWound) return;
    const B = this.B;
    let bone = B.spine_03 || B.spine_02 || B.pelvis;
    let sz = 0.21;
    if (part === 'head' && B.head) { bone = B.head; sz = 0.13; }
    else if (part === 'legs') {
      const cands = [B.thigh_l, B.thigh_r, B.pelvis].filter(Boolean);
      let best = bone, bd = 1e9;
      for (const b of cands) { const d = point.distanceTo(b.getWorldPosition(V())); if (d < bd) { bd = d; best = b; } }
      bone = best; sz = 0.19;
    } else {
      const cands = [B.spine_03, B.spine_02, B.upperarm_l, B.upperarm_r].filter(Boolean);
      let best = bone, bd = 1e9;
      for (const b of cands) { const d = point.distanceTo(b.getWorldPosition(V())); if (d < bd) { bd = d; best = b; } }
      bone = best; sz = 0.22;
    }
    fx.attachWound(this, bone, point, dir, sz);
  }
  takeHit(dmg, dir, point, part) { if (this.dead) return; this.hp -= dmg; this.lastHit = G.time; this.attachWoundForHit(point, dir, part); AU.play(this.kind === 'hostage' && this.female ? 'fd_whimper_f' : 'fd_whimper_m', { pos: point.toArray(), vol: 0.8 }); this.onHit && this.onHit(dmg, dir, part, point); if (this.hp <= 0) this.die(dir); else if (!this.cuffed) this.play('Hit_Chest', { once: true, fade: 0.05 }), this.hitT = 0.42; }
  die(dir) { if (this.knife) this.knife.visible = false; this.dead = true; this.deadT = 0; this.state = 'dead'; this.play('Death01', { once: true, fade: 0.1 }); for (const h of this.outs) h.visible = false; if (fx && fx.bloodPool) fx.bloodPool(this.pos, 0.86); this.onDie && this.onDie(); }
  // visibility & outline
  updVis(dt, cam, frustum) {
    if (this.dead || !cam) { this.setOutline(0); return; }
    const hp = this.headPos(V()), cp = this.chestPos(V()); const eye = cam.getWorldPosition(V()); const dist = eye.distanceTo(cp);
    let vis = dist < 30 && (frustum.containsPoint(cp) || frustum.containsPoint(hp)) && (losClear(eye, hp) || losClear(eye, cp));
    if (vis) { const fl = G.player.flash; const f = cam.getWorldDirection(V()); const to = V().subVectors(cp, eye).normalize(); const inBeam = fl && f.dot(to) > Math.cos(0.42) && dist < 24; const lit = litAt(cp.x, cp.z) > 0.08; vis = inBeam || lit || dist < 3.2; this.inBeam = inBeam; }
    if (G.struggle) { vis = false; this.spotT = 0; }
    this.spotted = vis; this.spotT = vis ? Math.min(1, this.spotT + dt * 6) : Math.max(0, this.spotT - dt * 2.5); this.dist = dist;
    this.setOutline(this.spotT, dist);
  }
  setOutline(k, dist = 5) { const on = OUTLINES && k > 0.01; for (const h of this.outs) h.visible = on; this.omat.opacity = k * 0.9; this.omat.userData.u.uThick.value = 0.006 + dist * 0.0022; }
  baseUpdate(dt) { this.mixer.update(dt); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); }
}


// fitted knit balaclava for robbers: a skinned shell grown ~3.5 mm off the head/neck skin of the body mesh itself,
// so it follows the skull, face, jaw and neck exactly and moves with the head bone. One eye opening; the bottom edge
// runs down the neck so it tucks into the collar. Replaces the old free sphere that hung below the chin.
function buildRobberMask(model) {
  let body = null; model.traverse((m) => { if (m.isSkinnedMesh && /body$/.test(m.name)) body = m; }); if (!body) return null;
  model.updateMatrixWorld(true);
  const g = body.geometry, P = g.attributes.position, Nn = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count;
  const bones = body.skeleton.bones, hi = bones.findIndex((b) => b.name === 'head'); if (hi < 0) return null;
  const isHN = (b) => /^(head|neck_01)$/.test(bones[b].name), isArm = (b) => /clavicle|arm|hand|index|middle|ring|pinky|thumb/.test(bones[b].name);
  const w = new Float32Array(n), aw = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const b = SI.getComponent(i, k), x = SW.getComponent(i, k); if (isHN(b)) w[i] += x; if (isArm(b)) aw[i] += x; }
  // posed vertex positions -> head bone space
  const hp = [], v = new THREE.Vector3(), tmp = new THREE.Matrix4(), acc = new THREE.Vector3();
  const headInv = new THREE.Matrix4().copy(bones[hi].matrixWorld).invert();
  for (let i = 0; i < n; i++) { acc.set(0, 0, 0); for (let k = 0; k < 4; k++) { const wt = SW.getComponent(i, k); if (!wt) continue; const b = SI.getComponent(i, k); tmp.multiplyMatrices(bones[b].matrixWorld, body.skeleton.boneInverses[b]); v.fromBufferAttribute(P, i).applyMatrix4(body.bindMatrix).applyMatrix4(tmp); acc.addScaledVector(v, wt); } acc.applyMatrix4(body.bindMatrixInverse); hp.push(acc.clone().applyMatrix4(headInv)); }
  const hq = bones[hi].getWorldQuaternion(new THREE.Quaternion()).invert();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hq);
  const sel = []; for (let i = 0; i < n; i++) if (w[i] > 0.3 && aw[i] < 0.3) sel.push(i);
  const c = new THREE.Vector3(); for (const i of sel) c.add(hp[i]); c.multiplyScalar(1 / Math.max(1, sel.length));
  // face direction: horizontal head axis along which the nose reaches farthest from the head centre
  const cand = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)];
  let best = null; for (const a of cand) { if (Math.abs(a.dot(up)) > 0.5) continue; let mx = -9; for (const i of sel) { const d = hp[i].clone().sub(c); if (Math.abs(d.dot(up)) < 0.06) mx = Math.max(mx, d.dot(a)); } if (!best || mx > best.mx) best = { a, mx }; }
  const fwd = new THREE.Vector3(0, 0, 1); // head local +Z is the face direction on these models (eyes sit at head-space z ~ +0.09)
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
  const L = hp.map((p) => { const d = p.clone().sub(c); return [d.dot(right), d.dot(up), d.dot(fwd)]; });
  let nose = null; for (const i of sel) { const [x, y, z] = L[i]; if (Math.abs(x) < 0.02 && y > -0.04 && y < 0.1 && (!nose || z > nose[2])) nose = [x, y, z]; }
  let browY = null, browX = 0.05; { // the eyebrow mesh marks where the eyes really are: take the eye line from its posed vertices
    let bm = null; model.traverse((m) => { if (m.isSkinnedMesh && /eyebrow/i.test(m.name)) bm = m; });
    if (bm) { const bp = bm.geometry.attributes.position; let sy = 0, mn = 9, mx = -9, k = 0; for (let i = 0; i < bp.count; i++) { bm.getVertexPosition(i, v); v.applyMatrix4(bm.matrixWorld).applyMatrix4(headInv); const d = v.clone().sub(c); const lx = d.dot(right), ly = d.dot(up); sy += ly; mn = Math.min(mn, ly); mx = Math.max(mx, ly); k++; browX = Math.max(browX, Math.abs(lx)); } if (k) browY = sy / k; void mn; void mx; } }
  const eyeY = browY !== null ? browY - 0.016 : (nose ? nose[1] - 0.004 : 0.036); // eye line sits just above the nose tip
  const inR = (i) => w[i] > 0.25 && aw[i] < 0.3 && L[i][1] > -0.19 && Math.hypot(L[i][0], L[i][2]) < 0.15;
  const idx = g.index; const tris = []; const cnt = idx ? idx.count : n; const gi = (t) => idx ? idx.getX(t) : t;
  for (let t = 0; t < cnt; t += 3) { const a = gi(t), b = gi(t + 1), d = gi(t + 2); if (inR(a) && inR(b) && inR(d)) tris.push(a, b, d); }
  const used = new Map(), pos = [], nrm = [], si = [], sw = [], hl = [], out = [];
  const OFF = 0.0036;
  for (const i of tris) { let m = used.get(i); if (m === undefined) { m = pos.length / 3; used.set(i, m); const nn = new THREE.Vector3().fromBufferAttribute(Nn, i).normalize(); pos.push(P.getX(i) + nn.x * OFF, P.getY(i) + nn.y * OFF, P.getZ(i) + nn.z * OFF); nrm.push(nn.x, nn.y, nn.z); for (let k = 0; k < 4; k++) { si.push(SI.getComponent(i, k)); sw.push(SW.getComponent(i, k)); } hl.push(...L[i]); } out.push(m); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setAttribute('aHL', new THREE.Float32BufferAttribute(hl, 3)); geo.setIndex(out);
  const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.03, 0.03, 0.032, THREE.LinearSRGBColorSpace) }); // black matte knit: Lambert has no specular, so a near-black albedo stays near black under the bright store lights
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEyeY = { value: eyeY };
    sh.vertexShader = 'attribute vec3 aHL; varying vec3 vHL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHL = aHL;');
    sh.fragmentShader = 'uniform float uEyeY; varying vec3 vHL;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float ex = vHL.x / 0.068, ey = (vHL.y - uEyeY) / 0.0235; if (vHL.z > 0.03 && pow(abs(ex), 3.0) + pow(abs(ey), 3.0) < 1.0) discard; }
      float knit = sin(vHL.x * 1400.0) * sin(vHL.y * 1100.0 + vHL.z * 300.0); diffuseColor.rgb *= 0.85 + 0.15 * knit;`).replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { float kx = vHL.x * 1250.0 + vHL.z * 220.0, ky = vHL.y * 1050.0; normal = normalize(normal + 0.22 * vec3(sin(kx) * cos(ky * 0.5), cos(ky) * sin(kx * 0.5), 0.0)); }`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 dd = reflectedLight.directDiffuse; float m = max(dd.r, max(dd.g, dd.b)); float cap = 0.011; reflectedLight.directDiffuse = dd * (m > 1e-5 ? cap * (1.0 - exp(-m / cap)) / m : 1.0); reflectedLight.indirectDiffuse *= 0.75;
        float fr = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0); reflectedLight.directDiffuse += vec3(0.0055, 0.0055, 0.006) * fr * (1.0 - exp(-m / (cap * 2.0))); }`);
  };
  mat.customProgramCacheKey = () => 'robberMask';
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.bind(body.skeleton, body.bindMatrix); mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale); mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'robberMask';
  model.traverse((m) => { if (m.isMesh && /short\d*$/.test(m.name)) m.visible = false; }); // hair stays under the balaclava
  body.parent.add(mesh);
  mesh.userData.info = { eyeY, browY, nose, fwd: fwd.toArray(), tris: out.length / 3 };
  return mesh;
}
// fixed-blade field knife, built the way a real one is: flat-ground drop-point blade (distal taper, spine chamfer, thin
// secondary edge bevel), brushed steel, canvas-micarta handle with two pins, small cross guard and a pommel. Blade along +Z, edge toward -X.
function brushTex(base, amp, w = 256, h = 128) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  for (let y = 0; y < h; y++) { const v = base + (Math.random() - 0.5) * amp; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(0, y, w, 1); }
  for (let i = 0; i < 380; i++) { const y = Math.random() * h, x = Math.random() * w, l = 30 + Math.random() * 200, v = Math.random() < 0.5 ? 255 : 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.03 + Math.random() * 0.07) + ')'; g.fillRect(x, y, l, 1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; return t; }
function micartaTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#1a1917'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) { const v = 10 + Math.random() * 46 | 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 2) + ',0.8)'; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 1); }
  for (let y = 0; y < 128; y += 4) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y, 128, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); return t; }
function makeKnife() {
  const g = new THREE.Group(), L = 0.135, N = 30;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const xs = (z) => z <= 0.088 ? 0.0115 : 0.0115 - 0.0095 * Math.pow((z - 0.088) / (L - 0.088), 1.8);
  const xe = (z) => z <= 0.07 ? -0.0115 : -0.0115 + 0.0135 * Math.pow((z - 0.07) / (L - 0.07), 1.6);
  const st = [];
  for (let i = 0; i <= N; i++) { const z = L * i / N, a = xe(z), b = xs(z), w = Math.max(0, b - a), h = 0.0017 * (0.45 + 0.55 * (1 - sm(0.05, L, z)));
    const x1 = a + Math.min(0.0026, w * 0.25), x2 = a + w * 0.62, x3 = Math.max(x2, b - 0.0006 * Math.min(1, w / 0.003)), e = 0.0006 * Math.min(1, w / 0.003);
    const top = [[a, 0], [x1, 0.00045], [x2, h], [x3, h], [b, h - e]], bot = top.slice().reverse().map(([x, y]) => [x, -y]); st.push({ z, p: top.concat(bot) }); }
  // loop = top 0..4 then bottom 4..0 (9 distinct points; the shared spine corner is split into its two chamfer faces)
  const loop = (s) => { const t = s.p.slice(0, 5), b = s.p.slice(5); return t.concat(b.slice(0, 4)); };
  const mp = [], mu = [], ep = [], eu = [];
  for (let i = 0; i < N; i++) { const A = loop(st[i]), B = loop(st[i + 1]); const za = st[i].z, zb = st[i + 1].z;
    for (let k = 0; k < 9; k++) { const k2 = (k + 1) % 9; const P = [[A[k], za], [A[k2], za], [B[k2], zb], [B[k], zb]]; const edge = k === 0 || k === 8; const pos = edge ? ep : mp, uv = edge ? eu : mu;
      for (const q of [0, 1, 2, 0, 2, 3]) { const [[x, y], z] = P[q]; pos.push(x, y, z); uv.push(z / L * 0.6, (x + 0.0115) / 0.023); } } }
  const mk = (pos, uv) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); return geo; };
  const rough = brushTex(128, 70), tone = brushTex(236, 30);
  const steel = new THREE.MeshStandardMaterial({ color: 0xa3a9af, metalness: 1, roughness: 0.62, emissive: 0x0b0d0f, roughnessMap: rough, map: tone, envMapIntensity: 0.75, side: THREE.DoubleSide });
  const edgeM = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, metalness: 1, roughness: 0.22, emissive: 0x2a2d31, envMapIntensity: 1.1, side: THREE.DoubleSide });
  const blade = new THREE.Mesh(mk(mp, mu), steel), bevel = new THREE.Mesh(mk(ep, eu), edgeM); blade.castShadow = bevel.castShadow = false; g.add(blade, bevel);
  const dark = new THREE.MeshStandardMaterial({ color: 0x55595e, metalness: 1, roughness: 0.5, envMapIntensity: 0.6 });
  const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.0036, 0.034, 3, 10), dark); guard.rotation.z = Math.PI / 2; guard.scale.set(1.5, 1, 1); guard.position.z = -0.0032; g.add(guard); // scale applies before the rotation: Y is the long axis here
  const hg = new THREE.CylinderGeometry(0.0118, 0.0134, 0.098, 16, 1); hg.rotateX(Math.PI / 2); hg.scale(1, 0.74, 1);
  const hm = new THREE.MeshStandardMaterial({ map: micartaTex(), color: 0xffffff, roughness: 0.82, metalness: 0, envMapIntensity: 0.15 });
  const handle = new THREE.Mesh(hg, hm); handle.position.z = -0.0555; g.add(handle);
  const pinM = new THREE.MeshStandardMaterial({ color: 0xa8895a, metalness: 1, roughness: 0.38, envMapIntensity: 0.6 });
  for (const z of [-0.03, -0.075]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0196, 10), pinM); pin.position.set(0, 0, z); g.add(pin); }
  const pom = new THREE.Mesh(new THREE.CylinderGeometry(0.0123, 0.0128, 0.007, 16), dark); pom.rotation.x = Math.PI / 2; pom.scale.set(1, 1, 0.74); pom.position.z = -0.1085; g.add(pom);
  g.scale.setScalar(1.14); return g; }
// robbers wear long dark sleeves: the forearm skin is shaded as matte knit instead of bare skin (bare skin under the flashlight smeared pale and blurry)
function sleeveForearms(model) {
  let body = null; model.traverse((m) => { if (m.isSkinnedMesh && /body$/.test(m.name)) body = m; }); if (!body) return;
  const g = body.geometry; if (!g.attributes.aFore) { const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count, bones = body.skeleton.bones, a = new Float32Array(n);
    const low = bones.map((b) => /^(lowerarm|upperarm)/.test(b.name)); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (low[SI.getComponent(i, k)]) a[i] += SW.getComponent(i, k);
    g.setAttribute('aFore', new THREE.BufferAttribute(a, 1));
    const hb = bones.map((b) => /^(hand|index|middle|ring|pinky|thumb)/.test(b.name)), ah = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (hb[SI.getComponent(i, k)]) ah[i] += SW.getComponent(i, k); g.setAttribute('aHand', new THREE.BufferAttribute(ah, 1)); }
  model.updateMatrixWorld(true); let ad = new THREE.Vector3(1, 0, 0), fl = 0.25; { const bn = (n) => model.getObjectByName(n); const ua = bn('upperarm_r'), la = bn('lowerarm_r'), ha = bn('hand_r'); if (ua && ha && la) { const sk = body.skeleton, bp = (o) => { const i = sk.bones.indexOf(o); return i < 0 ? new THREE.Vector3() : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()); }; const a = bp(la), b = bp(ha); /* bind-pose (T-pose) positions in the mesh space */ fl = a.distanceTo(b) || 0.25; ad = b.sub(a).normalize(); } }
  const uni = { uAD: { value: ad }, uFK: { value: Math.PI * 2 / (fl * 0.22) } }; body.userData.dbgArm = [ad.toArray(), fl];
  const m = body.material; m.onBeforeCompile = (sh) => { sh.uniforms.uAD = uni.uAD; sh.uniforms.uFK = uni.uFK;
    sh.vertexShader = 'attribute float aFore; attribute float aHand; varying float vHand; varying float vFore; varying vec3 vLP; varying vec3 vArmV; uniform vec3 uAD;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFore = aFore; vHand = aHand; vLP = position; vArmV = normalMatrix * uAD;');
    sh.fragmentShader = 'varying float vHand; varying float vFore; varying vec3 vLP; varying vec3 vArmV; uniform vec3 uAD; uniform float uFK;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float sl = smoothstep(0.2, 0.7, vFore); float wv = 0.8 + 0.2 * sin(vMapUv.x * 1800.0) * sin(vMapUv.y * 1800.0); vec3 q = vec3(abs(vLP.x), vLP.y, vLP.z); vec3 pp = normalize(cross(uAD, vec3(0.0, 0.0, 1.0))); float ph = dot(q, uAD) * uFK + 1.1 * sin(dot(q, pp) * uFK * 0.5 + dot(q, uAD) * uFK * 0.13); float fo = 0.5 + 0.5 * cos(ph); float cr = 0.30 + 0.85 * smoothstep(0.1, 0.9, fo); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.100, 0.104, 0.112) * wv * cr, sl); float hd = smoothstep(0.35, 0.8, vHand); float lt = 0.8 + 0.2 * sin(vMapUv.x * 900.0 + sin(vMapUv.y * 500.0)) * sin(vMapUv.y * 700.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.10, 0.053) * lt, hd); }').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float sl2 = smoothstep(0.2, 0.7, vFore); vec3 q2 = vec3(abs(vLP.x), vLP.y, vLP.z); vec3 pp2 = normalize(cross(uAD, vec3(0.0, 0.0, 1.0))); float ph2 = dot(q2, uAD) * uFK + 1.1 * sin(dot(q2, pp2) * uFK * 0.5 + dot(q2, uAD) * uFK * 0.13); normal = normalize(normal + 0.8 * sl2 * sin(ph2) * normalize(vArmV)); }').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.95, smoothstep(0.2, 0.7, vFore));').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 { float sl = smoothstep(0.2, 0.7, vFore); vec3 dd = reflectedLight.directDiffuse; float m = max(dd.r, max(dd.g, dd.b)); float cap = 0.05; reflectedLight.directDiffuse = mix(dd, dd * (m > 1e-5 ? cap * (1.0 - exp(-m / cap)) / m : 1.0), sl); reflectedLight.directSpecular *= 1.0 - 0.7 * sl; }`); };
  m.customProgramCacheKey = () => 'robberSleeve'; m.needsUpdate = true; }
// r20 knife grab: close-up arm/hand detail. Bind-pose (metre) coordinates baked per vertex so the sleeve weave, folds,
// elbow creases, ribbed cuff and the glove's finger separations stay glued to the skin while the arm moves.
const ARM_RE = /^(clavicle|upperarm|lowerarm)_([lr])$/, HAND_RE = /^(hand|index|middle|ring|pinky|thumb)_/;
function bakeArmDetail(mesh) {
  const g = mesh.geometry; if (g.attributes.aArmD) return g.attributes.aArmD.array;
  const sk = mesh.skeleton, bones = sk.bones, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = g.attributes.position.count;
  // bind-pose bone positions in mesh space
  const bp = bones.map((b, i) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()));
  const bi = (nm) => bones.findIndex((b) => b.name === nm);
  // bind-pose skinned position of each vertex, in mesh space (metres)
  const P = new Float32Array(n * 3), v = new THREE.Vector3(), tmp = new THREE.Matrix4(), acc = new THREE.Vector3();
  const PA = g.attributes.position;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(PA, i).applyMatrix4(mesh.bindMatrix); P[3 * i] = v.x; P[3 * i + 1] = v.y; P[3 * i + 2] = v.z; }
  // per side frames: upper arm (shoulder->elbow), forearm (elbow->wrist), hand (wrist->middle knuckle)
  const F = {};
  for (const s of ['l', 'r']) { const ua = bi('upperarm_' + s), la = bi('lowerarm_' + s), ha = bi('hand_' + s), mk = bi('middle_01_' + s); if (la < 0 || ha < 0) continue;
    const E = bp[la], W = bp[ha], S = ua >= 0 ? bp[ua] : E;
    F[s] = { E, W, S, ua: E.clone().sub(S), fa: W.clone().sub(E), hd: mk >= 0 ? bp[mk].clone().sub(W) : W.clone().sub(E), fl: W.distanceTo(E) }; }
  const segDist = (p, a, d) => { const L2 = d.lengthSq(); let t = L2 > 0 ? p.clone().sub(a).dot(d) / L2 : 0; t = Math.max(0, Math.min(1, t)); return p.distanceTo(a.clone().addScaledVector(d, t)); };
  const FING = { l: [], r: [] };
  for (const s of ['l', 'r']) for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) { const a = bi(f + '_01_' + s); if (a < 0) continue; let e = -1; for (let j = 3; j >= 2; j--) { const q = bi(f + '_0' + j + '_' + s); if (q >= 0) { e = q; break; } } if (e < 0) continue; const tip = bp[e].clone().add(bp[e].clone().sub(bp[a]).multiplyScalar(0.45)); FING[s].push({ f, a: bp[a], d: tip.sub(bp[a]) }); }
  const out = new Float32Array(n * 4);
  const p = new THREE.Vector3(), rel = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    p.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
    let wArm = 0, wHand = 0, wUp = 0, wLo = 0, wEl = 0; const sideW = { l: 0, r: 0 }; const fw = {};
    for (let k = 0; k < 4; k++) { const b = SI.getComponent(i, k), w = SW.getComponent(i, k); if (!w) continue; const nm = bones[b].name;
      const side = nm.slice(-1);
      if (ARM_RE.test(nm) || /^lowerarm_twist|^upperarm_twist/.test(nm)) { wArm += w; sideW[side] += w; if (/upperarm/.test(nm)) wUp += w; if (/lowerarm/.test(nm)) wLo += w; }
      if (HAND_RE.test(nm)) { wHand += w; sideW[side] += w; const f = nm.split('_')[0]; fw[f] = (fw[f] || 0) + w; }
    }
    const s = sideW.l > sideW.r ? 'l' : 'r'; const fr = F[s];
    let t = 0, th = 0, part = 0;
    if (fr && (wArm + wHand) > 0.01) {
      // nearest segment decides which frame
      const dU = segDist(p, fr.S, fr.ua), dF = segDist(p, fr.E, fr.fa), dH = segDist(p, fr.W, fr.hd);
      let org, dir, base;
      if (wHand > 0.5 || (dH < dF && dH < dU)) { org = fr.W; dir = fr.hd; base = 2; part = 2; }
      else if (dF <= dU || wLo >= wUp) { org = fr.E; dir = fr.fa; base = 1; part = 1; }
      else { org = fr.S; dir = fr.ua; base = 0; part = 0; }
      const dl = dir.length() || 1; const dn = dir.clone().divideScalar(dl);
      rel.copy(p).sub(org); const along = rel.dot(dn); t = base + along / dl;
      const perp = rel.addScaledVector(dn, -along); th = Math.atan2(perp.y, perp.z) + (perp.x < 0 ? 0 : 0); // angle around the limb
      th = Math.atan2(perp.dot(new THREE.Vector3(0, 1, 0).addScaledVector(dn, -dn.y).normalize()), perp.dot(new THREE.Vector3().crossVectors(dn, new THREE.Vector3(0, 1, 0).addScaledVector(dn, -dn.y)).normalize()));
    }
    // finger separation: a vertex sitting between two different fingers (similar distance to both finger axes,
    // clearly nearer to them than a vertex in the middle of one finger) marks the gap between the fingers
    let sep = 0;
    if (wHand > 0.4 && fr) {
      const best = {};
      for (const fb of FING[s]) { const d = segDist(p, fb.a, fb.d); if (best[fb.f] === undefined || d < best[fb.f]) best[fb.f] = d; }
      const ds = Object.values(best).sort((a, b) => a - b);
      if (ds.length > 1) { const gap = ds[1] - ds[0]; sep = Math.max(0, Math.min(1, (0.040 - ds[1]) / 0.018)); }
    }
    out[4 * i] = t; out[4 * i + 1] = th; out[4 * i + 2] = wArm; out[4 * i + 3] = sep;
  }
  g.setAttribute('aArmD', new THREE.BufferAttribute(out, 4));
  const hw = new Float32Array(n); for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (HAND_RE.test(bones[SI.getComponent(i, k)].name)) w += SW.getComponent(i, k); hw[i] = w; }
  g.setAttribute('aHnd', new THREE.BufferAttribute(hw, 1));
  return out;
}
// Inject close-up fabric / leather detail into a robber material. kind: 'sleeve' (skin shaded as sleeve), 'suit' (jacket/coverall sleeve), 'glove'.
function armDetailShader(m, kind) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey; const uGM = { value: m.userData.gm || 0 };
  m.onBeforeCompile = (sh, rd) => {
    if (prev) prev.call(m, sh, rd);
    sh.uniforms.uGloveMesh = uGM;
    sh.fragmentShader = 'uniform float uGloveMesh;\n' + sh.fragmentShader;
    sh.vertexShader = 'attribute vec4 aArmD; attribute float aHnd; varying vec4 vArmD; varying float vHnd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vArmD = aArmD; vHnd = aHnd;');
    let body = '';
    if (kind !== 'glove') {
      body = `
      { float t = vArmD.x, th = vArmD.y; float sl = smoothstep(0.15, 0.55, vArmD.z) * (1.0 - smoothstep(0.35, 0.75, vHnd));
        float wv = sin(th * 46.0 + t * 38.0) * sin(th * 46.0 - t * 38.0 + 1.3);
        float yarn = sin(th * 17.0 + 2.0 * sin(t * 9.0)) * 0.5 + 0.5;
        float foldPh = t * 27.0 + 2.4 * sin(th * 1.0 + t * 3.1) + 0.9 * sin(th * 2.0 - t * 1.7);
        float fold = 0.5 + 0.5 * sin(foldPh);
        float foldMask = 0.55 + 0.45 * smoothstep(0.55, 1.05, t);
        float foldShade = mix(1.0, 0.50 + 0.66 * smoothstep(0.15, 0.85, fold), foldMask);
        float el = exp(-pow((t - 1.0) * 5.5, 2.0));
        float elCr = 0.5 + 0.5 * sin(t * 62.0 + 1.6 * sin(th * 2.0));
        foldShade *= 1.0 - el * 0.28 * (1.0 - elCr);
        float cuff = smoothstep(1.76, 1.82, t) * (1.0 - smoothstep(2.0, 2.06, t));
        float rib = 0.5 + 0.5 * sin(th * 34.0);
        float cuffShade = mix(1.0, 0.70 + 0.22 * rib, cuff);
        float seam = exp(-pow((t - 1.79) * 60.0, 2.0));
        cuffShade *= 1.0 - 0.35 * seam;
        float lseam = exp(-pow(atan(sin(th - 2.3), cos(th - 2.3)) * 22.0, 2.0)) * smoothstep(0.2, 0.5, t) * (1.0 - cuff);
        float shade = (0.92 + 0.10 * wv) * (0.95 + 0.08 * yarn) * foldShade * cuffShade * (1.0 - 0.30 * lseam);
        diffuseColor.rgb *= mix(1.0, shade, sl);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.81, 0.84), sl * 0.8);
        // bare-handed robber (commuter): the hand is shaded as a tan leather glove; separate the curled fingers
        float hd = smoothstep(0.3, 0.7, vHnd) * (1.0 - sl);
        float gsep = smoothstep(0.12, 0.7, vArmD.w) * smoothstep(2.7, 2.95, t);
        float gkn = (exp(-pow((t - 3.02) * 34.0, 2.0)) + exp(-pow((t - 3.30) * 34.0, 2.0))) * smoothstep(2.9, 3.05, t);
        float ggr = sin(th * 95.0 + t * 61.0) * sin(th * 71.0 - t * 83.0);
        float gshade = (0.92 + 0.12 * ggr) * (1.0 - 0.85 * gsep) * (1.0 - 0.35 * gkn);
        diffuseColor.rgb *= mix(1.0, gshade, hd);
        // bare hand -> black tactical glove: dark leather albedo, so it reads as a glove rather than pale skin
        float glv = hd * 1.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.070, 0.067, 0.064) * (0.88 + 0.22 * ggr) * (1.0 - 0.75 * gsep), glv);
      }`;
    } else {
      body = `
      { float t = vArmD.x, th = vArmD.y; float hd = smoothstep(0.3, 0.7, vHnd);
        float gr = sin(th * 95.0 + t * 61.0) * sin(th * 71.0 - t * 83.0);
        float gr2 = sin(th * 31.0 + t * 23.0);
        float sep = smoothstep(0.12, 0.7, vArmD.w) * smoothstep(2.7, 2.95, t);
        float kn = 0.0;
        kn += exp(-pow((t - 3.02) * 34.0, 2.0)); kn += exp(-pow((t - 3.30) * 34.0, 2.0));
        kn *= smoothstep(2.9, 3.05, t);
        float gc = smoothstep(1.92, 1.98, t) * (1.0 - smoothstep(2.12, 2.18, t));
        float shade = (0.95 + 0.07 * gr) * (0.97 + 0.05 * gr2);
        shade *= 1.0 - 0.85 * sep;
        shade *= 1.0 - 0.22 * kn;
        shade *= 1.0 - 0.18 * gc;
        diffuseColor.rgb *= mix(1.0, shade, hd);
        diffuseColor.rgb *= 0.62; // tan-brown leather work glove, not pale tan, so it separates from the lit blade
      }`;
    }
    sh.fragmentShader = 'varying vec4 vArmD; varying float vHnd;\n' + (sh.fragmentShader.includes('#include <lights_physical_fragment>') ? sh.fragmentShader.replace('#include <lights_physical_fragment>', body + '\n#include <lights_physical_fragment>') : sh.fragmentShader.replace('#include <lights_fragment_begin>', body + '\n#include <lights_fragment_begin>'));
    if (kind !== 'glove') {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n      { float sln = smoothstep(0.15, 0.55, vArmD.z) * (1.0 - smoothstep(0.35, 0.75, vHnd)); float fp = vArmD.x * 27.0 + 2.4 * sin(vArmD.y + vArmD.x * 3.1); normal = normalize(normal + sln * 0.35 * cos(fp) * vec3(0.0, 1.0, 0.0)); }');
    }
    { const cr = `
      { float hc = smoothstep(0.3, 0.7, vHnd); vec3 dx = dFdx(normal), dy = dFdy(normal); float cv = length(dx) + length(dy);
        float crease = smoothstep(0.05, 0.28, cv);
        diffuseColor.rgb *= 1.0 - hc * 0.75 * crease; }`;
      if (sh.fragmentShader.includes('#include <lights_physical_fragment>')) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', cr + '\n#include <lights_physical_fragment>'); }
    { // r20: the close-range grab flashlight lit the gloves into a pale gray/tan smear; keep glove leather dark and matte so finger gaps and knuckle creases read
      const gl = kind === 'glove' ? 'hdL = smoothstep(0.3, 0.7, vHnd); capL = 0.13;' : 'hdL = smoothstep(0.3, 0.7, vHnd) * (1.0 - uGloveMesh); capL = 0.11;';
      const lc = `{ float hdL, capL; ${gl} vec3 ddL = reflectedLight.directDiffuse; float mL = max(ddL.r, max(ddL.g, ddL.b)); reflectedLight.directDiffuse = mix(ddL, ddL * (mL > 1e-5 ? capL * (1.0 - exp(-mL / capL)) / mL : 1.0), hdL); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, min(reflectedLight.indirectDiffuse, vec3(capL * 1.2)), hdL); reflectedLight.directSpecular *= 1.0 - 0.8 * hdL; reflectedLight.indirectSpecular *= 1.0 - 0.6 * hdL; }`;
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + lc); }
  };
  const pk = prevKey ? prevKey.call(m) : '';
  m.customProgramCacheKey = () => pk + '|armDetail20_' + kind; m.needsUpdate = true;
}
// r22 living animation helpers: rotate a bone by a WORLD-space axis (so it works whatever the bone's local axes are)
const _lv1 = new THREE.Quaternion(), _lv2 = new THREE.Quaternion(), _lv3 = new THREE.Quaternion();
const AX_UP = new THREE.Vector3(0, 1, 0);
function rotW(bone, axisW, ang) { if (!bone || !ang) return; bone.parent.getWorldQuaternion(_lv1); _lv2.copy(_lv1).invert(); _lv3.setFromAxisAngle(axisW, ang); bone.quaternion.premultiply(_lv2.multiply(_lv3).multiply(_lv1)); bone.updateWorldMatrix(false, true); }
function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
// additive living layer shared by robbers and hostages. Runs after the mixer + gameplay poses, never during the knife grab.
function liveLayer(P_, dt, P, o) {
  const B = P_.B; if (!B.spine_03 || P_.dead) return; const L = P_.lv || (P_.lv = { ph: Math.random() * 6.28, t: Math.random() * 10, gT: 2 + Math.random() * 4, gY: 0, gYv: 0, gP: 0, gPv: 0, gGoal: 0, gGoalP: 0, hold: 0, wPh: Math.random() * 6.28, fl: 0, wasAlert: false, rk: 0, shots: 0, stepAcc: 0, knee: false, hT: 3 + Math.random() * 5 });
  const t = G.time; L.t += dt;
  const f = P_.fwd(); const rt = V().set(Math.cos(P_.yaw), 0, -Math.sin(P_.yaw));
  // breathing: chest rises and the shoulders ride with it
  const rate = o.rate, br = Math.sin(t * rate + L.ph) * 0.72 + Math.sin(t * rate * 2 + L.ph * 1.7) * 0.28;
  const s2 = B.spine_02, s3 = B.spine_03;
  rotW(s2, rt, -o.breath * 0.55 * br); rotW(s3, rt, -o.breath * 0.45 * br);
  // r24: Idle_Loop doesn't rewrite spine_03.position every frame, so the breathing lift used to accumulate frame to frame;
  // when br stayed negative for a while spine_03 sank past spine_02 and flipped the torso/arms upside down. Always start from the rest position.
  if (s3) { if (!s3.userData.restPos) s3.userData.restPos = s3.position.clone(); s3.position.copy(s3.userData.restPos); s3.updateWorldMatrix(false, true);
    const wp = s3.getWorldPosition(new THREE.Vector3()); wp.y += o.lift * br; s3.position.copy(s3.parent.worldToLocal(wp)); s3.updateWorldMatrix(false, true); }
  for (const sd of ['r', 'l']) { const cl = P_.model.getObjectByName('clavicle_' + sd); if (cl) rotW(cl, f, (sd === 'r' ? -1 : 1) * o.shoulder * br); }
  // weight shift: slow lateral sway of the torso (standing only)
  if (o.weight) { L.wPh += dt * 0.55; const w = Math.sin(L.wPh + L.ph) * 0.6 + Math.sin(L.wPh * 0.37 + 1.0) * 0.4; rotW(s2, f, w * o.weight); if (B.pelvis) rotW(B.pelvis, AX_UP, w * o.weight * 0.6); }
  // head glances: smooth ease toward a new look direction, hold, then back or onward; per-person timers so nobody syncs
  L.gT -= dt;
  if (L.gT <= 0) {
    if (L.hold > 0 && Math.random() < 0.45) { L.gGoal = 0; L.gGoalP = 0; L.hold = 0; }
    else { let gy = (Math.random() < 0.5 ? -1 : 1) * o.glance * (0.55 + 0.45 * Math.random()); /* clear glances, not tiny twitches around centre */
      if (o.lookAt && Math.random() < o.lookChance) { const to = V().subVectors(o.lookAt, P_.pos); const ty = Math.atan2(to.x, to.z) - P_.yaw; gy = Math.max(-o.glance * 1.25, Math.min(o.glance * 1.25, Math.atan2(Math.sin(ty), Math.cos(ty)))); }
      L.gGoal = gy; L.gGoalP = (Math.random() - 0.35) * o.glance * 0.25; L.hold = 1; }
    L.gT = o.gMin + Math.random() * (o.gMax - o.gMin); }
  const k = 1 - Math.exp(-dt * o.gSpeed); L.gYv = (L.gGoal - L.gY) * k * 3.2; L.gY += (L.gGoal - L.gY) * k; L.gP += (L.gGoalP - L.gP) * k;
  const nk = B.neck_01, hd = B.head;
  rotW(nk, AX_UP, L.gY * 0.35); rotW(hd, AX_UP, L.gY * 0.65); rotW(hd, rt, L.gP + br * o.headBob);
  // trembling (anxious hostages / surrendered): small fast shoulder + hand shake, irregular
  if (o.trem) { const tr = (Math.sin(t * 27 + L.ph) * 0.6 + Math.sin(t * 38.3 + L.ph * 2) * 0.4) * o.trem * (0.6 + 0.4 * Math.sin(t * 0.9 + L.ph));
    for (const sd of ['r', 'l']) { const cl = P_.model.getObjectByName('clavicle_' + sd); if (cl) rotW(cl, f, tr); const ua = B['upperarm_' + sd]; if (ua) rotW(ua, rt, tr * 0.7); } }
  // alert flinch: shoulders snap up and head pulls back briefly when first spotting the player
  if (L.fl > 0) { L.fl = Math.max(0, L.fl - dt); const e = Math.sin(Math.min(1, (0.55 - L.fl) / 0.55) * Math.PI);
    for (const sd of ['r', 'l']) { const cl = P_.model.getObjectByName('clavicle_' + sd); if (cl) rotW(cl, f, (sd === 'r' ? -1 : 1) * 0.09 * e); }
    rotW(s3, rt, 0.05 * e); rotW(hd, rt, -0.07 * e); }
  // firing recoil: torso and shoulders rock back and recover
  if (L.rk > 0) { L.rk = Math.max(0, L.rk - dt * 5.5); const e = L.rk * L.rk; rotW(s3, rt, 0.06 * e); rotW(hd, rt, 0.035 * e);
    for (const sd of ['r', 'l']) { const ua = B['upperarm_' + sd]; if (ua) rotW(ua, rt, 0.05 * e); } }
  P_.model.updateMatrixWorld(true);
}
const PERS = ['hardcore', 'aggressive', 'aggressive', 'stubborn'];
export class Robber extends Person {
  constructor(model, x, z, yaw, room) {
    super('robber', model, x, z, yaw); this.room = room; this.pers = PERS[Math.random() * PERS.length | 0]; this.aware = 0; this.alert = false; this.stun = 0; this.fireCd = 0; this.react = 0; this.armed = true; this.surrendered = false; this.cuffed = false; this.yells = 0; this.yelledAt = false; this.home = this.pos.clone(); this.patrolT = Math.random() * 4; this.patrolTo = null; this.lastKnown = null; this.hesitate = 0;
    this.wounded = false; this.woundK = 0; this.woundSide = 1; this.woundZone = 'chest'; this.woundStagger = 0; this.dripT = 0.6; this.magShots = 0;
    this.flankDir = Math.random() < 0.5 ? 1 : -1; this.flankT = 1.5 + Math.random() * 2.0;
    Robber._bSeq = (Robber._bSeq || 0) + 1;
    this.cqcBrawler = (Robber._bSeq % 2 === 1) || this.pers === 'hardcore';
    for (const o of this.meshes) { const n = o.material.name || ''; if (!/eye|teeth|lash|brow/i.test(n)) { o.material = o.material.clone(); o.material.color.setRGB(0.15 + Math.random() * 0.04, 0.15, 0.16); if (o.material.emissive) { o.material.emissive.setRGB(0, 0, 0); o.material.emissiveMap = null; } if (o.material.vertexColors) o.material.vertexColors = false; if (o.material.map) o.material.color.multiplyScalar(0.7); } }
    sleeveForearms(this.model);
    for (const o of this.meshes) if (/suit/.test(o.name)) { const m = o.material; m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vLP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLP = position;'); sh.fragmentShader = 'varying vec3 vLP;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float wr = sin(vLP.y * 55.0 + sin(vLP.x * 33.0) * 2.2) * sin(vLP.x * 41.0 - vLP.z * 29.0 + vLP.y * 12.0); float wf = 0.5 + 0.5 * wr; diffuseColor.rgb *= 0.78 + 0.34 * wf; }').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float w1 = sin(vLP.y * 55.0 + sin(vLP.x * 33.0) * 2.2) * sin(vLP.x * 41.0 - vLP.z * 29.0 + vLP.y * 12.0); float w2 = cos(vLP.y * 37.0 - vLP.z * 23.0) * sin(vLP.x * 29.0 + vLP.y * 9.0); normal = normalize(normal + 0.22 * vec3(w1, w2, 0.0)); }').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 dd = reflectedLight.directDiffuse; float m = max(dd.r, max(dd.g, dd.b)); float cap = 0.075; reflectedLight.directDiffuse = dd * (m > 1e-5 ? cap * (1.0 - exp(-m / cap)) / m : 1.0); }`); }; m.customProgramCacheKey = () => 'robberSuitCap'; } // close-range flashlight (grab) would blow the clothing out to a pale smear
    for (const o of this.meshes) if (/gloves/.test(o.name)) { const m = o.material; m.color.setRGB(1, 1, 1); /* tan-brown leather work glove, clearly lighter than the charcoal sleeve; lift black glove albedo so the gloved fists read in the dark grab */ m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float l = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = vec3(0.185, 0.108, 0.057) * (0.55 + 0.95 * clamp(l * 2.2, 0.0, 1.0)); }').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { vec3 dd = reflectedLight.directDiffuse; float m = max(dd.r, max(dd.g, dd.b)); float cap = 0.085; reflectedLight.directDiffuse = dd * (m > 1e-5 ? cap * (1.0 - exp(-m / cap)) / m : 1.0); }').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n { float rim = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0); gl_FragColor.rgb += vec3(0.10, 0.095, 0.09) * rim; }'); }; m.customProgramCacheKey = () => 'robberGloveRim'; }
    const hasGlove = this.meshes.some((q) => /gloves/.test(q.name));
    for (const o of this.meshes) if (/body$|suit|gloves/.test(o.name)) { bakeArmDetail(o); o.material.userData.gm = hasGlove ? 1 : 0; armDetailShader(o.material, /gloves/.test(o.name) ? 'glove' : /suit/.test(o.name) ? 'suit' : 'sleeve'); }
    const mask = buildRobberMask(this.model) || new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ map: MASK_TEX, roughness: 0.95 })); this.mask = mask; this.fitMask = mask.name === 'robberMask'; this.vest = robberVest(this);
    const mo = new THREE.Mesh(mask.geometry, this.omat); mo.scale.setScalar(1.09); mo.visible = false; mask.add(mo); this.outs.push(mo);
    const gs = A.models.service_pistol; this.gun = new THREE.Group(); if (gs) { const c = gs.scene.clone(true); c.traverse((o) => { if (/_b$|magazine_empty|bullet/.test(o.name)) o.visible = false; }); c.position.set(-0.02, -0.03, 0); this.gun.add(c); } G.scene.add(this.gun);
  }
  aimTarget() { return G.camera.getWorldPosition(V()).add(V(0, -0.25, 0)); }
  canSeePlayer() { const P = G.player; const eye = this.headPos(V()); const pe = G.camera.getWorldPosition(V()); const d = eye.distanceTo(pe); if (d > 26) return false; const to = V().subVectors(pe, eye).setY(0).normalize(); if (this.fwd().dot(to) < (d < 1.6 ? -0.35 : 0.42) && !(this.alert && d < 3)) { this.seenVia = null; return false; } /* ~130 deg forward cone (wider when very close / already fighting) */
    const pc = V().copy(pe); pc.y -= 0.45; const e2 = V().copy(eye); e2.y -= 0.1;
    if (losClear(eye, pe)) { this.seenVia = 'head'; return true; } if (losClear(e2, pc)) { this.seenVia = 'chest'; return true; } return false; }
  seePoint(pt) { const eye = this.headPos(V()); return losClear(eye, pt); }
  hear(pos, amt, P) { if (this.dead || this.surrendered) return; this.aware = Math.min(1, this.aware + amt); if (!this.lastKnown || !this.alert || !this.canSeePlayer()) this.lastKnown = pos.clone(); this.heardT = G.time; if (this.aware > 0.2 && !this.alert) this.suspicious = true; }
  turnTo(pt, dt, rate) { const to = V().subVectors(pt, this.pos); const ty = Math.atan2(to.x, to.z); let dy = ty - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * rate); }
  walkTo(pt, dt, sp) { const to = V().subVectors(pt, this.pos).setY(0); const dl = to.length(); if (dl < 0.05) return dl; to.normalize(); const op = this.pos.clone(); this.pos.addScaledVector(to, dt * sp); collide(this.pos, 0.28); this.stuck = op.distanceTo(this.pos) < dt * sp * 0.3; this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0) { this.stepT = 0.6; AU.play('steps_concrete', { pos: [this.pos.x, 0.1, this.pos.z], vol: 0.45, offset: [0.05, 0.62, 1.18][Math.random() * 3 | 0], dur: 0.4 }); } return dl; }
  onHit(dmg, dir, part, point) {
    this.alert = true; this.aware = 1; this.lastKnown = G.player.pos.clone();
    if (this.surrendered && !this.dead) { G.stats.roeViol++; window.UI && UI.warn('UNAUTHORIZED FORCE — SUSPECT WAS COMPLIANT', 'red'); }
    if (!this.dead && this.hp > 0 && (this.hp <= 82 || part === 'chest')) {
      this.wounded = true; this.woundStagger = Math.max(this.woundStagger || 0, 0.5);
      if (point) {
        const cp = this.chestPos(V());
        const rt = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        this.woundSide = V().subVectors(point, cp).dot(rt) >= 0 ? 1 : -1;
        this.woundZone = point.y < cp.y - 0.11 ? 'gut' : point.y > cp.y + 0.08 ? 'shoulder' : 'chest';
      }
    }
  }
  // r26: wounded robber hunches slightly and clutches chest/gut/shoulder wound with off-hand (left arm) while still fighting one-handed
  poseWound(dt) {
    const B = this.B; if (!B.upperarm_l || !B.lowerarm_l || !B.hand_l || !B.spine_03) return;
    this.woundK = Math.min(1, (this.woundK || 0) + dt * 2.8);
    const k = ease(this.woundK);
    const f = this.fwd(), rt = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // Guarded torso hunch (never modifies spine_03.position so it never collapses/flips)
    if (B.spine_02) rotW(B.spine_02, rt, 0.15 * k);
    rotW(B.spine_03, rt, 0.13 * k);
    rotW(B.spine_03, f, this.woundSide * 0.09 * k);
    this.model.updateMatrixWorld(true);
    const sp = B.spine_03.getWorldPosition(V());
    const yOff = this.woundZone === 'gut' ? -0.15 : this.woundZone === 'shoulder' ? 0.04 : -0.05;
    const xOff = this.woundSide * 0.055;
    const tgt = sp.clone().addScaledVector(f, 0.15).addScaledVector(rt, xOff).add(V(0, yOff, 0));
    const shL = B.upperarm_l.getWorldPosition(V());
    // Safe outward-downward-forward elbow pole (robber's left = -rt) so elbow bends naturally across the front of the chest
    const pole = shL.clone().addScaledVector(rt, -0.45).add(V(0, -0.58, 0)).addScaledVector(f, 0.18);
    const names = ['upperarm_l', 'lowerarm_l', 'hand_l'];
    const before = k < 1 ? names.map((n) => B[n].quaternion.clone()) : null;
    ik2(B.upperarm_l, B.lowerarm_l, B.hand_l, tgt, pole);
    if (before) names.forEach((n, i) => { const q = B[n].quaternion.clone(); B[n].quaternion.copy(before[i]).slerp(q, k); });
    this.model.updateMatrixWorld(true);
  }
  // r26: downed robber on the ground clutches their chest/gut wound
  poseDownedWound(dt) {
    const B = this.B; if (!B.upperarm_l || !B.lowerarm_l || !B.hand_l || !B.spine_03) return;
    this.deadT = (this.deadT || 0) + dt;
    if (this.deadT < 0.45) return;
    this.downWoundK = Math.min(1, (this.downWoundK || 0) + dt * 1.9);
    const k = ease(this.downWoundK);
    const sp = B.spine_03.getWorldPosition(V());
    const shL = B.upperarm_l.getWorldPosition(V());
    const shR = B.upperarm_r ? B.upperarm_r.getWorldPosition(V()) : sp;
    const outL = V().subVectors(shL, shR); if (outL.lengthSq() < 1e-4) outL.set(1, 0, 0); else outL.normalize();
    const tgt = sp.clone().add(V(0, 0.09, 0));
    const pole = shL.clone().addScaledVector(outL, 0.35).add(V(0, 0.42, 0));
    const names = ['upperarm_l', 'lowerarm_l', 'hand_l'];
    const before = k < 1 ? names.map((n) => B[n].quaternion.clone()) : null;
    ik2(B.upperarm_l, B.lowerarm_l, B.hand_l, tgt, pole);
    if (before) names.forEach((n, i) => { const q = B[n].quaternion.clone(); B[n].quaternion.copy(before[i]).slerp(q, k); });
    this.model.updateMatrixWorld(true);
  }
  // r26: aggressive close-quarters knife rush
  startKnifeRush(P) {
    if (this.dead || this.cuffed || this.knifeHostile) return;
    this.surrendered = false; this.fakeSurrender = false; this.knifeHostile = true;
    this.alert = true; this.aware = 1; this.yelledAt = true;
    this.armed = false; if (this.gun) this.gun.visible = false;
    this.ensureKnife();
    if (this.knife) this.knife.visible = true;
    window.UI && UI.sub('SUSPECT: "GET OVER HERE!"', 1.6);
  }
  onDie() { const comp = this.surrendered; this.dropGun(); G.stats.neutralized++; if (comp) { G.stats.roeViol++; window.UI && UI.xp(0, 'COMPLIANT SUSPECT KILLED'); } else if (this.yelledAt) window.UI && UI.xp(180, 'JUSTIFIED FORCE'); else window.UI && UI.xp(50, 'NO WARNING'); }
  dropGun() { if (!this.armed) return; this.armed = false; const g = this.gun; g.userData.fall = { v: V(0, 0, 0), done: false }; AU.play('mc_dry', { pos: g.position.toArray(), vol: 0.8, rate: 0.6 }); }

  // kneeling surrender: pelvis drops, thighs go down to the knees, shins fold back on the floor, torso upright
  poseKneel(dt, cuffed) {
    this.kneelK = Math.min(1, (this.kneelK || 0) + dt * 1.6); const k = this.kneelK * this.kneelK * (3 - 2 * this.kneelK);
    const pel = this.B.pelvis; if (!pel) return; const f = this.fwd();
    const wp = pel.getWorldPosition(V()); const tgt = wp.clone(); tgt.y -= 0.44 * k; tgt.addScaledVector(f, -0.12 * k);
    pel.position.copy(pel.parent.worldToLocal(tgt)); pel.updateWorldMatrix(false, true);
    for (const sd of ['l', 'r']) { const th = this.model.getObjectByName('thigh_' + sd), ca = this.model.getObjectByName('calf_' + sd), fo = this.model.getObjectByName('foot_' + sd), bl = this.model.getObjectByName('ball_' + sd); if (!th) continue;
      aimBone(th, ca, f.clone().multiplyScalar(0.35).add(V().set(0, -0.94, 0)), k);
      aimBone(ca, fo, f.clone().multiplyScalar(-1).add(V().set(0, -0.05, 0)), k);
      if (bl) aimBone(fo, bl, f.clone().multiplyScalar(-1).add(V().set(0, -0.35, 0)), k); }
    if (this.B.spine_02 && this.B.spine_03) aimBone(this.B.spine_02, this.B.spine_03, V().set(0, 1, 0).addScaledVector(f, 0.12), k);
    // r24: always lay down the hands-behind-head pose first, even once fully cuffed, so the IK starts from the same arm twist every frame
    // (skipping it at ck = 1 made the upper arms / forearms snap to a different roll on the frame the cuff blend finished)
    if (cuffed) { const ck = this.cuffBlend(dt); this.poseHeadHands(k); this.poseCuffed(ck); } else this.poseHeadHands(k);
  }
  poseHeadHands(k = 1) { const B = this.B; if (!B.upperarm_r || !B.head) return; const r = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const b = this.fwd().negate(); const hd = B.head.getWorldPosition(V());
    for (const s of [1, -1]) { const ua = s > 0 ? B.upperarm_r : B.upperarm_l, la = s > 0 ? B.lowerarm_r : B.lowerarm_l, h = s > 0 ? B.hand_r : B.hand_l;
      aimBone(ua, la, V().set(0, 0.15, 0).addScaledVector(r, s * 0.95).addScaledVector(b, 0.25), k);
      const elbow = la.getWorldPosition(V()); const tgt = hd.clone().addScaledVector(b, 0.13).addScaledVector(r, s * 0.05).add(V().set(0, 0.02, 0));
      aimBone(la, h, tgt.sub(elbow), k); } }
  // grab: robber stands chest-to-chest, left fist bunched in the player's vest, right hand holds a knife at the player's face
  ensureKnife() { if (this.knife) return; const g = makeKnife(); g.visible = false; G.scene.add(g); this.knife = g; }
  fistGrip(sd) { const M = this.model; const H = M.getObjectByName('hand_' + sd); if (!H) return;
    if (!this._fg) this._fg = {};
    if (!this._fg[sd]) { // find, per joint, the local axis/sign that curls the finger toward the palm
      const W = (b) => b.getWorldPosition(new THREE.Vector3()); M.updateMatrixWorld(true);
      const f = W(M.getObjectByName('middle_01_' + sd)).sub(W(H)).normalize();
      const t = W(M.getObjectByName('index_01_' + sd)).sub(W(M.getObjectByName('pinky_01_' + sd))); t.addScaledVector(f, -t.dot(f)).normalize();
      const palm = new THREE.Vector3().crossVectors(f, t).multiplyScalar(sd === 'r' ? -1 : 1);
      const info = {};
      for (const fg of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (let i = 1; i <= 3; i++) { const b = M.getObjectByName(fg + '_0' + i + '_' + sd), c = M.getObjectByName(fg + '_0' + (i + 1) + '_' + sd); if (!b) continue;
        const rest = b.quaternion.clone(); let best = null; const child = c || b;
        for (const a of ['x', 'y', 'z']) { const axis = new THREE.Vector3(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0); const before = W(child).clone(); b.rotateOnAxis(axis, 0.4); b.updateMatrixWorld(true); const after = W(child).clone(); b.quaternion.copy(rest); b.updateMatrixWorld(true);
          const sc = after.sub(before).dot(palm); if (!best || Math.abs(sc) > Math.abs(best.sc)) best = { axis, sc }; }
        info[fg + i] = { b, rest, axis: best.axis, sign: best.sc >= 0 ? 1 : -1 }; }
      // verify palm sign: curling middle_01 should move middle_03 toward palm; if the cross product pointed dorsally, flip
      this._fg[sd] = info; }
    const info = this._fg[sd];
    const curl = { index: [1.25, 1.55, 1.0], middle: [1.3, 1.6, 1.05], ring: [1.3, 1.6, 1.05], pinky: [1.3, 1.6, 1.05], thumb: [0.45, 0.6, 0.5] };
    for (const k in info) { const o = info[k]; o.b.quaternion.copy(o.rest); } // the source animation already holds a closed fist; keep it
    H.updateWorldMatrix(false, true); }
  poseGrab(S) { const B = this.B; if (!B.upperarm_r) return; for (const o of this.meshes) if (/gloves/.test(o.name) && !o.visible) o.visible = true; // worker glove mesh ships hidden; show it so the gloved fists read
    this.ensureKnife(); const cam = G.camera; const cp = cam.getWorldPosition(V());
    const r = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const f = this.fwd();
    const cf = cam.getWorldDirection(new THREE.Vector3()).normalize(); const cr = V().set(1, 0, 0).applyQuaternion(cam.quaternion).normalize(); const cu = V().set(0, 1, 0).applyQuaternion(cam.quaternion).normalize();
    const t = G.time; const mv = Math.min(1, S.mashVis || 0);
    // chest-to-chest: a slight twist (right shoulder forward) and lean in, then slide him so his head is ~0.45 m from the lens
    this.root.rotation.y = this.yaw + 0.3; this.root.updateMatrixWorld(true); const wob = Math.sin(t * 5.5) * 0.002 + Math.sin(t * 23) * 0.0012 * (0.4 + mv);
    // stand him upright and a bit taller in the grab so his face is near eye level and faces the camera
    { const s1 = this.model.getObjectByName('spine_01'); if (s1 && B.spine_02) aimBone(s1, B.spine_02, V().set(0, 1, 0).addScaledVector(f, 0.10), 0.85);
      if (B.spine_02 && B.spine_03) aimBone(B.spine_02, B.spine_03, V().set(0, 1, 0).addScaledVector(f, 0.10), 0.85);
      if (B.spine_03 && B.neck_01) aimBone(B.spine_03, B.neck_01, V().set(0, 1, 0).addScaledVector(f, 0.04), 0.85);
      if (B.neck_01 && B.head) aimBone(B.neck_01, B.head, V().set(0, 1, 0).addScaledVector(f, 0.0), 0.9);
      if (B.pelvis) { const pel = B.pelvis; const wp = pel.getWorldPosition(V()); if (wp.y < 0.98) { wp.y += (0.98 - wp.y) * 0.9; pel.position.copy(pel.parent.worldToLocal(wp)); pel.updateWorldMatrix(false, true); } } }
    { const hd = B.head.getWorldPosition(V()); const dv = hd.sub(cp).setY(0); const dist = dv.length(); if (dist > 1e-3) { this.root.position.addScaledVector(dv.normalize(), 0.45 + 0.11 * Math.min(1, Math.min(1.5, S.mashVis || 0) / 1.2) - dist); this.root.updateMatrixWorld(true); } }
    // r20 grab life: heavy strained breathing heaves the chest and shoulders; tense head/neck micro-movement
    const brA = Math.sin(t * 3.6) * 0.7 + Math.sin(t * 7.2 + 1.3) * 0.3; // fast, uneven breath under exertion
    { const s3 = B.spine_03, nk = B.neck_01; if (s3) { const wp = s3.getWorldPosition(new THREE.Vector3()); wp.y += 0.012 * brA; wp.addScaledVector(f, 0.008 * brA); s3.position.copy(s3.parent.worldToLocal(wp)); s3.updateWorldMatrix(false, true); }
      for (const sd of ['r', 'l']) { const cl = this.model.getObjectByName('clavicle_' + sd); if (cl) { const ua = B['upperarm_' + sd]; if (ua) { const d0 = ua.getWorldPosition(new THREE.Vector3()).sub(cl.getWorldPosition(V())).normalize(); d0.y += 0.10 * brA + 0.03; aimBone(cl, ua, d0, 0.8); } } }
      if (s3 && nk) { aimBone(s3, nk, nk.getWorldPosition(new THREE.Vector3()).sub(s3.getWorldPosition(V())).add(V().set(0, 0.06 * brA, 0)), 0.5); }
      // head: small tense bob/tilt, with a quick jerk when the player pushes back
      const hd0 = B.head; if (hd0 && nk) { const ms1 = Math.min(1.5, S.mashVis || 0); const jerk = Math.sin(t * 19) * 0.025 * ms1;
        this._gJerk = jerk; } }
    // his gun is not in his hand any more: hide it while he holds the knife
    if (this.gun) this.gun.visible = false;
    // knife is attached to the right hand bone: the handle runs through the closed fist, the guard sits just past the
    // thumb/index side, and the blade comes out of the fist toward the camera/face
    { const ms0 = Math.min(1.5, S.mashVis || 0); var fight = Math.min(1, ms0 / 1.2); // mashing shoves the knife back
      const push = (0.022 * (0.5 + 0.5 * Math.sin(t * 2.6)) + 0.006 * Math.sin(t * 11.0)) * (1 - 0.75 * fight);
      const jit = 0.0012 * (1 + ms0 * 0.6);
      const fd = 0.33 - push + 0.06 * fight + Math.sin(t * 23) * jit; /* r20b: mashing drives the knife fist back toward him */ const thv = Math.tan(cam.fov * Math.PI / 360), thh = thv * cam.aspect; // fist sits lower-centre-right at about mouth/chin height of the frame
      const handT = cp.clone().addScaledVector(cf, fd).addScaledVector(cr, fd * thh * 0.10 + Math.sin(t * 17) * jit).addScaledVector(cu, fd * thv * (-0.09) + wob + Math.cos(t * 19) * jit);
      if (this.gPalmOff) handT.sub(this.gPalmOff); // the target is for the middle of the fist, not the wrist bone
      const rr = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const outR = B.upperarm_r.getWorldPosition(new THREE.Vector3()).sub(B.upperarm_l.getWorldPosition(V())).setY(0).normalize(); // robber's own right, from the shoulders
      void rr;
      ik2(B.upperarm_r, B.lowerarm_r, B.hand_r, handT, B.upperarm_r.getWorldPosition(V()).addScaledVector(outR, 0.75 + 0.05 * brA).add(V().set(0, -0.55 + 0.06 * Math.sin(t * 5.1), 0)).addScaledVector(cf, -0.05)); /* r20: athletic elbow, out and down, straining with the breath */ }
    { const H = B.hand_r, M = this.model; const bn = (n) => M.getObjectByName(n);
      let hw = H.getWorldPosition(V());
      let ix, pk = bn('pinky_01_r').getWorldPosition(new THREE.Vector3()), md = bn('middle_01_r').getWorldPosition(new THREE.Vector3());
      if (!this.gripFingers) { this.gripFingers = true; }
      this.fistGrip('r');
      H.updateWorldMatrix(true, true);
      { // roll/aim the wrist so the fist's grip axis (pinky -> index, blade exit side) points up toward the face and the camera
        const ix0 = bn('index_01_r').getWorldPosition(new THREE.Vector3()), pk0 = bn('pinky_01_r').getWorldPosition(new THREE.Vector3());
        const ax0 = ix0.sub(pk0).normalize();
        const th = 0.80; const want = cf.clone().multiplyScalar(-Math.cos(th)).addScaledVector(cr, -Math.sin(th)).addScaledVector(cu, 0.12).normalize(); void fight; // oblique: blade comes back toward the lens but ~35-40 deg off the view axis so the whole blade reads and the tip is nearest the viewer // blade axis points at the lens itself, so the tip is seen end-on in front of the fist // blade axis points at the lens (slightly down, at the face/throat)
        const dq = new THREE.Quaternion().setFromUnitVectors(ax0, want);
        const hq = H.getWorldQuaternion(new THREE.Quaternion()); const pq = H.parent.getWorldQuaternion(new THREE.Quaternion());
        H.quaternion.copy(pq.invert().multiply(dq.multiply(hq))); H.updateWorldMatrix(false, true); }
      // handle axis: from the pinky side of the fist toward the index/thumb side (re-read after posing the wrist)
      hw = H.getWorldPosition(new THREE.Vector3()); ix = bn('index_01_r').getWorldPosition(new THREE.Vector3()); pk = bn('pinky_01_r').getWorldPosition(new THREE.Vector3()); md = bn('middle_01_r').getWorldPosition(new THREE.Vector3());
      const ax = ix.clone().sub(pk).normalize();
      // palm centre: between wrist and knuckles
      const palmC = hw.clone().lerp(md, 0.62); { const po = palmC.clone().sub(hw); this.gPalmOff = this.gPalmOff ? this.gPalmOff.lerp(po, 0.5) : po; }
      // aim the blade from the fist toward the face, but keep it coming out along the fist axis: use the fist axis,
      // flipped so the blade points toward the camera side
      const toCam = cp.clone().sub(palmC).normalize();
      let dir = ax.clone(); if (dir.dot(toCam) < 0) dir.negate();
      // blend a bit toward the camera so the tip comes at the lens
      void toCam; // blade stays exactly along the fist axis so the handle stays inside the fist
      const guardW = palmC.clone().addScaledVector(dir, ix.distanceTo(pk) * 0.5 + 0.012);
      // blade flat faces the camera
      let side = V().crossVectors(cf, dir); if (side.lengthSq() < 1e-4) side = V().crossVectors(cu, dir); side.normalize();
      const u2 = V().crossVectors(dir, side).normalize();
      const qW = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, u2, dir));
      if (this.knife.parent !== H) H.add(this.knife);
      const pq = H.getWorldQuaternion(new THREE.Quaternion());
      this.knife.quaternion.copy(pq.invert().multiply(qW));
      { // centre the handle inside the closed fist: move it (across the blade axis only) to the centre of the finger loop
        const loop = hw.clone(); let n = 1;
        for (const fg of ['index', 'middle', 'ring', 'pinky']) for (let i = 1; i <= 3; i++) { const b = bn(fg + '_0' + i + '_r'); if (b) { loop.add(b.getWorldPosition(V())); n++; } }
        loop.multiplyScalar(1 / n);
        const hMid = guardW.clone().addScaledVector(dir, -0.05);
        const off = loop.sub(hMid); off.addScaledVector(dir, -off.dot(dir));
        guardW.add(off);
        // the guard sits just past the thumb/index end of the fist
        const ixA = ix.clone().sub(guardW).dot(dir); if (ixA > -0.006) guardW.addScaledVector(dir, ixA + 0.006);
      }
      this.knife.position.copy(H.worldToLocal(guardW.clone())); this.knife.visible = true;
      { // r20: muscle tremor in the knife hand as he presses against the operator's arms (less while being shoved back)
        const ms2 = Math.min(1.5, S.mashVis || 0); const amp = 0.035 * (1 + 0.6 * (1 - fight)) + 0.01 * ms2;
        const tr = Math.sin(t * 41) * amp + Math.sin(t * 29.3 + 0.7) * amp * 0.6;
        H.rotateZ(tr); H.rotateX(Math.sin(t * 33.7) * amp * 0.5); H.updateWorldMatrix(false, true); }
      void wob; }
    // left hand grabs the player's vest low in the view
    { const ms = Math.min(1.5, S.mashVis || 0); const cfl = cf.clone().setY(0).normalize(); const crl = V().set(-cfl.z, 0, cfl.x); const tgt = cp.clone().addScaledVector(cfl, 0.30).addScaledVector(crl, -0.03 + Math.sin(t * 25) * 0.012 * ms); tgt.y = cp.y - 0.28 + wob + Math.sin(t * 31) * 0.012 * ms;
      const sh = B.upperarm_l.getWorldPosition(V()); const mid = sh.clone().lerp(tgt, 0.5).add(V().set(0, -0.2, 0)).addScaledVector(r, -0.14);
      const outL = B.upperarm_l.getWorldPosition(new THREE.Vector3()).sub(B.upperarm_r.getWorldPosition(V())).setY(0).normalize(); // robber's own left
      ik2(B.upperarm_l, B.lowerarm_l, B.hand_l, tgt, sh.clone().addScaledVector(outL, 0.45).add(V().set(0, -0.6, 0)).addScaledVector(cfl, 0.1)); void mid; this.fistGrip('l'); }
    // face the camera: head +Z is the face direction on these models
    { const look = cp.clone().sub(B.head.getWorldPosition(V())).normalize();
      const hq = B.head.getWorldQuaternion(new THREE.Quaternion()); const fz = new THREE.Vector3(0, 0, 1).applyQuaternion(hq);
      const dq = new THREE.Quaternion().setFromUnitVectors(fz.normalize(), look);
      const want = dq.multiply(hq); const pq = B.head.parent.getWorldQuaternion(new THREE.Quaternion());
      B.head.quaternion.copy(pq.invert().multiply(want)); B.head.updateWorldMatrix(false, true); }
    { // r20: tense head micro-movement on top of the look-at (small bob with the breath, tilt, jerk when pushed)
      const jk = this._gJerk || 0; B.head.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16 * fight + 0.03 * Math.sin(t * 3.6 + 0.8) + jk, 0.025 * Math.sin(t * 1.7), 0.022 * Math.sin(t * 2.3 + 0.4) + jk * 0.5))); B.head.updateWorldMatrix(false, true); }
  }
  yelled(P) {
    if (this.dead || this.surrendered) return; const d = this.pos.distanceTo(P.pos); if (d > 16) return; const seen = this.canSeePlayer(); if (!seen && d > 7) return;
    this.yelledAt = true; this.yells++; this.alert = true; this.aware = 1; this.lastKnown = P.pos.clone();
    const roll = Math.random(); this.lastRoll = roll;
    // r26: robbers refuse to back down on the first yell; only surrender when genuinely overwhelmed (heavily wounded or repeatedly cornered)
    const canComply = (this.yells >= 2 && this.hp <= 40) || (this.yells >= 3 && d < 5.0);
    const complyChance = this.hp <= 40 ? 0.32 : 0.22;
    if (canComply && roll < complyChance) { this.surrender(); return; }
    // Defiant escalation: snap onto player faster, or initiate CQC knife rush if close
    this.hesitate = 0;
    this.react = Math.min(this.react || 0.18, 0.18);
    if (seen && d < 3.8 && this.cqcBrawler && !this.knifeHostile && !G.struggle && (G.knifeCd || 0) <= 0) {
      this.startKnifeRush(P); return;
    }
    setTimeout(() => { if (!this.dead && !this.surrendered && !G.intro) { const line = ['Back off, pig!', 'I ain\'t going back!', 'Screw you! Try me!', 'You\'re not taking me!'][Math.random() * 4 | 0]; window.UI && UI.sub('SUSPECT: "' + line + '"', 2); AU.speak(line, { rate: 1.25, pitch: 0.8 }); } }, 120);
  }
  surrender() { this.fakeSurrender = Math.random() < 0.35; this.surrendered = true; this.state = 'surrender'; this.dropGun(); this.play('Idle_Loop', { fade: 0.5 }); this.kneelK = 0; this.omat.color.set(0xffb020); const line = ['Okay! Okay! Don\'t shoot!', 'I give up! I give up!', 'Alright, alright, I\'m down!'][Math.random() * 3 | 0]; window.UI && UI.sub('SUSPECT: "' + line + '"', 2.5); AU.speak(line, { rate: 1.3, pitch: 1.1 }); }
  lunge(P) { this.surrendered = false; this.fakeSurrender = false; this.knifeHostile = true; this.yelledAt = true; this.alert = true; this.armed = false; if (this.gun) this.gun.visible = false; this.omat.color.set(0xff1a10); G.struggle = { r: this, t: 4.5, n: 0, need: 10, mashVis: 0 }; this.kneelK = 0; this.play('Idle_Loop', { fade: 0.08 }); this.ensureKnife(); AU.play('fd_barge1', { vol: 1.1, rate: 0.8 }); AU.effort('robber', this.headPos().toArray()); G.shake = 0.8; G.staticBurst = 0.6; window.UI && UI.sub('SUSPECT: "DIE, PIG!"', 1.5); }
  neckSnap(P) { this.knifeHostile = false; if (this.knife) this.knife.visible = false; this.cqc = true; AU.play('fd_splinter1', { vol: 0.9, rate: 2.4, dur: 0.25 }); AU.play('stomp', { vol: 0.7, rate: 1.3 }); G.shake = 0.6; const cam = G.camera; const tw = { t: 0 }; G.cqcAnim = tw; this.hp = 0; this.dead = true; this.state = 'dead'; this.play('Death01', { once: true, fade: 0.05 }); for (const h of this.outs) h.visible = false; this.dropGun(); G.stats.neutralized++; window.UI && UI.xp(350, 'AMBUSH SURVIVED'); }
  shoved(P) { const away = V().subVectors(this.pos, P.pos).setY(0).normalize(); this.pos.addScaledVector(away, 1.6); collide(this.pos, 0.28); this.stun = 2.6; this.hitT = 0.6; this.play('Hit_Chest', { once: true, fade: 0.05 }); AU.play('stomp', { vol: 0.9 }); }
  cuff() { if (this.fakeSurrender) { this.lunge(G.player); return; } this.cuffed = true; this.state = 'cuffed'; this.omat.color.set(0x8a8a8a); G.stats.arrested++; window.UI && UI.xp(250, 'ARRESTED'); AU.play('mc_slide2', { pos: this.pos.toArray(), vol: 0.5, rate: 1.6 }); }
  applyNetSnapshot(s) {
    if (!s) return;
    if (!this._netTgt) this._netTgt = { x: this.pos.x, z: this.pos.z, yaw: this.yaw };
    if (typeof s.x === 'number') this._netTgt.x = s.x;
    if (typeof s.z === 'number') this._netTgt.z = s.z;
    if (typeof s.yaw === 'number') this._netTgt.yaw = s.yaw;
    if (typeof s.hp === 'number') this.hp = s.hp;
    if (typeof s.state === 'string') this.state = s.state;
    if (typeof s.alert === 'number') this.alert = !!s.alert;
    if (s.surrendered && !this.surrendered) { this.surrendered = true; this.dropGun(); }
    if (s.cuffed && !this.cuffed) { this.cuffed = true; this.surrendered = true; this.dropGun(); this.omat && this.omat.color.set(0x8a8a8a); }
    if (s.dead && !this.dead) { this.dead = true; this.hp = 0; this.play('Death01', { once: true, fade: 0.05 }); for (const h of this.outs) h.visible = false; this.dropGun(); }
    if (typeof s.kneelK === 'number') this._netKneelK = s.kneelK;
    if (typeof s.cuffK === 'number') this._netCuffK = s.cuffK;
  }
  update(dt, P) {
    if (G.isCoopClient) {
      if (this._netTgt) {
        const k = Math.min(1, dt * 12);
        const dx = this._netTgt.x - this.pos.x, dz = this._netTgt.z - this.pos.z;
        const moving = !this.dead && !this.surrendered && !this.cuffed && Math.hypot(dx, dz) > 0.04;
        this.pos.x += dx * k; this.pos.z += dz * k;
        let dy = this._netTgt.yaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * k;
        if (!this.dead && !this.surrendered && !this.cuffed) this.play(moving ? 'Walk_Loop' : 'Idle_Loop', { fade: 0.25, speed: moving ? 0.85 : 1 });
      }
      this.baseUpdate(dt);
      if (!this.dead && (this.surrendered || this.cuffed)) { this.poseKneel(dt, this.cuffed); }
      else if (!this.dead && this.alert && this.armed) { this.poseAim(this.aimTarget()); }
      if (!this.dead) this.liveRobber(dt, P);
      if (this.B.head && !this.fitMask) { const hp = this.B.head.getWorldPosition(V()); const up = V().subVectors(hp, this.B.neck_01.getWorldPosition(V())).normalize(); const f = this.fwd(); const rr = V().crossVectors(up, f).normalize(); const ff = V().crossVectors(rr, up); this.mask.position.copy(hp).addScaledVector(up, -0.025).addScaledVector(ff, 0.034); this.mask.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rr.negate(), up, ff)); this.mask.rotateY(Math.PI / 2 + Math.PI); }
      if (this.vest && this.B.spine_03 && this.B.pelvis) { const sp = this.B.spine_03.getWorldPosition(V()); const up = V().subVectors(sp, this.B.pelvis.getWorldPosition(V())).normalize(); let f = this.fwd(); f = V().copy(f).addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize(); const rr = V().crossVectors(up, f).normalize(); this.vest.position.copy(sp).addScaledVector(up, -0.06).addScaledVector(f, 0.025); this.vest.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rr, up, f)); }
      if (this.armed && this.B.hand_r) { const h = this.B.hand_r.getWorldPosition(V()); const fd = V().subVectors(h, this.B.lowerarm_r.getWorldPosition(V())).normalize(); const up = V(0, 1, 0); const rr = V().crossVectors(fd, up).normalize(); const u2 = V().crossVectors(rr, fd); this.gun.position.copy(h).addScaledVector(fd, 0.04).addScaledVector(u2, 0.01); this.gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, u2, rr.negate())); }
      else if (this.gun.userData.fall && !this.gun.userData.fall.done) { const f = this.gun.userData.fall; f.v.y -= 9.8 * dt; this.gun.position.addScaledVector(f.v, dt); if (this.gun.position.y < 0.03) { this.gun.position.y = 0.03; f.done = true; this.gun.rotation.set(0, Math.random() * 6, Math.PI / 2); } }
      this.syncHB();
      return;
    }
    this.stun = Math.max(0, this.stun - dt); this.fireCd -= dt; this.hitT = Math.max(0, (this.hitT || 0) - dt); this.hesitate = Math.max(0, this.hesitate - dt);
    if (!this.dead && !this.surrendered) {
      const sees = this.canSeePlayer(); const d = this.pos.distanceTo(P.pos);
      if (sees) { const lit = (P.flash ? 2.2 : 0.6) * (P.crouching ? 0.6 : 1) * (d < 6 ? 2.5 : 1); this.aware = Math.min(1, this.aware + dt * 0.55 * lit); this.lastKnown = P.pos.clone(); } else this.aware = Math.max(this.alert ? 0.35 : 0, this.aware - dt * (this.suspicious ? 0.05 : 0.08));
      if (this.aware >= 1) { if (!this.alert) { this.alert = true; this.suspicious = false; } } else if (this.aware > 0.18) this.suspicious = true;
      if (!this.alert && this.suspicious && this.lastKnown && this.stun <= 0 && !this.knifeHostile) {
        // SUSPICIOUS: turn toward what was seen/heard, stare, then go check it out if still unsure
        this.suspT = (this.suspT || 0) + dt; this.turnTo(this.lastKnown, dt, sees ? 4 : 2.6);
        if (!sees && this.suspT > 1.4 && this.aware > 0.35) { const dl = this.walkTo(this.lastKnown, dt, 1.0); if (dl > 0.6 && !this.stuck) this.play('Walk_Loop', { speed: 0.8 }); else { this.play('Idle_Scared_Loop', { fade: 0.4 }); if (dl <= 0.6 || this.stuck) { this.lookT = (this.lookT || 0) + dt; this.yaw += Math.sin(this.lookT * 1.3) * dt * 1.2; if (this.lookT > 4) { this.suspicious = false; this.suspT = 0; this.lookT = 0; this.aware = Math.min(this.aware, 0.15); } } } }
        else this.play(sees ? 'Idle_Scared_Loop' : 'Idle_Loop', { fade: 0.3 });
        if (this.aware <= 0.05) { this.suspicious = false; this.suspT = 0; }
      }
      if (this.alert && this.lastKnown) { const to = V().subVectors(this.lastKnown, this.pos); const ty = Math.atan2(to.x, to.z); let dy = ty - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * Math.min(1, dt * (this.stun > 0 ? 1 : 6)); }
      if (this.alert && sees && this.stun <= 0 && this.hesitate <= 0 && !this.knifeHostile) {
        // r26: close-quarters knife rush when player closes in (fixes near-0% knife attack trigger)
        if (!G.struggle && !P.dead && (G.knifeCd || 0) <= 0 && ((this.cqcBrawler && d < 4.2) || (d < 2.8 && (this.wounded || this.pers === 'hardcore' || (this.shotsFired || 0) >= 4)))) {
          this.startKnifeRush(P);
        } else {
          if (this.react <= 0) this.react = 0.20 + Math.random() * 0.26 + (this.pers === 'hardcore' ? -0.05 : 0.05);
          this.react -= dt;
          if (this.react < 0.02 && this.fireCd <= 0 && this.armed) this.shoot(P, d);
          // Aggressive tactical push & lateral flanking while engaging (never static)
          this.flankT = (this.flankT || 1.8) - dt;
          if (this.flankT <= 0) { this.flankT = 1.4 + Math.random() * 1.8; this.flankDir = -this.flankDir; }
          if (d > 3.2 && d < 18 && this.woundStagger <= 0) {
            const toP = V().subVectors(P.pos, this.pos).setY(0).normalize();
            const rt = V(-toP.z, 0, toP.x);
            const mv = toP.multiplyScalar(d > 6.5 ? 0.78 : 0.45).addScaledVector(rt, this.flankDir * 0.65).normalize();
            const sp = this.wounded ? 1.1 : (this.pers === 'hardcore' ? 1.85 : 1.55);
            const op = this.pos.clone();
            this.pos.addScaledVector(mv, dt * sp); collide(this.pos, 0.28);
            if (op.distanceTo(this.pos) < dt * sp * 0.25) this.flankDir = -this.flankDir;
            this.play('Walk_Loop', { fade: 0.2, speed: this.wounded ? 0.78 : 1.05 });
          } else {
            this.play('Idle_Loop', { fade: 0.2 });
          }
        }
      } else if (this.alert && !sees && this.lastKnown && this.stun <= 0 && !this.knifeHostile) {
        // Relentlessly push around corners toward lastKnown up to 16m from home
        this.react = 0; const to = V().subVectors(this.lastKnown, this.pos).setY(0); const dl = to.length();
        if (dl > 1.2 && this.home.distanceTo(this.pos) < 16) {
          to.normalize();
          const sp = this.wounded ? 1.35 : 2.05;
          this.pos.addScaledVector(to, dt * sp); collide(this.pos, 0.28);
          this.play(sp > 1.8 ? 'Jog_Fwd_Loop' : 'Walk_Loop', { fade: 0.2, speed: this.wounded ? 0.85 : 1.0 });
          this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0) { this.stepT = 0.45; AU.play('steps_concrete', { pos: [this.pos.x, 0.1, this.pos.z], vol: 0.6, offset: [0.05, 0.62, 1.18][Math.random() * 3 | 0], dur: 0.4 }); }
        }
        else this.play('Idle_Loop', { fade: 0.3 });
      } else if (!this.alert && !this.suspicious) { // patrol / idle listening
        this.patrolT -= dt; if (this.patrolT <= 0) { this.patrolT = 4 + Math.random() * 5; this.patrolTo = Math.random() < 0.5 ? null : this.home.clone().add(V((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)); }
        if (this.patrolTo && this.pos.distanceTo(this.patrolTo) > 0.3) { const to = V().subVectors(this.patrolTo, this.pos).normalize(); const op = this.pos.clone(); this.pos.addScaledVector(to, dt * 0.8); collide(this.pos, 0.28); if (op.distanceTo(this.pos) < dt * 0.3) this.patrolTo = null; this.yaw += (Math.atan2(to.x, to.z) - this.yaw) * Math.min(1, dt * 3); this.play('Walk_Loop', { speed: 0.75 }); this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0) { this.stepT = 0.7; AU.play('steps_concrete', { pos: [this.pos.x, 0.1, this.pos.z], vol: 0.45, offset: [0.05, 0.62, 1.18][Math.random() * 3 | 0], dur: 0.4 }); } }
        else this.play('Idle_Loop', { fade: 0.5 });
      }
      if (this.stun > 0 && !this.hitT) this.play('Idle_Scared_Loop', { fade: 0.15 });
    }
    this.woundStagger = Math.max(0, (this.woundStagger || 0) - dt);
    if (this.wounded && !this.dead) { this.dripT = (this.dripT || 0.8) - dt; if (this.dripT <= 0) { this.dripT = 0.95 + Math.random() * 0.9; if (fx && fx.bloodDrip) fx.bloodDrip(this.pos, 0.12); } }
    if (this.surrendered && this.fakeSurrender && !this.cuffed && !this.dead && !G.struggle && this.pos.distanceTo(P.pos) < 2.2 && !P.dead) this.lunge(P);
    if (this.knifeHostile && !this.dead && this.stun <= 0 && !G.struggle && this.pos.distanceTo(P.pos) < 1.4 && !P.dead && losClear(this.headPos(V()), G.camera.getWorldPosition(V()))) this.lunge(P);
    if (this.knifeHostile && !this.dead && this.stun <= 0 && !(G.struggle && G.struggle.r === this) && this.pos.distanceTo(P.pos) > 1.0) { const to = V().subVectors(P.pos, this.pos).setY(0).normalize(); this.pos.addScaledVector(to, dt * 2.85); collide(this.pos, 0.28); this.yaw = Math.atan2(to.x, to.z); this.play('Jog_Fwd_Loop', { speed: 1.15 }); }
    if (G.struggle && G.struggle.r === this && !this.dead) { const fw = P.forward().setY(0).normalize(); const S0 = G.struggle; if (!S0.fw) { const f0 = P.forward().setY(0).normalize(); S0.fw = [f0.x, f0.z]; } this.pos.set(P.pos.x + S0.fw[0] * 0.46, 0, P.pos.z + S0.fw[1] * 0.46); this.grabNear = true; this.yaw = Math.atan2(-S0.fw[0], -S0.fw[1]); }
    this.baseUpdate(dt);
    if (!this.dead && G.struggle && G.struggle.r === this) { this.poseGrab(G.struggle); }
    else if (!this.dead && (this.surrendered || this.cuffed)) { this.poseKneel(dt, this.cuffed); }
    else if (!this.dead) {
      if (this.alert && this.armed && this.stun <= 0 && !this.hitT) this.poseAim(this.aimTarget(), this.wounded);
      if (this.wounded && !this.knifeHostile) this.poseWound(dt);
      // Keep knife visibly held in right hand while charging toward player
      if (this.knifeHostile && this.knife && this.B.hand_r) {
        if (this.knife.parent !== this.B.hand_r) this.B.hand_r.add(this.knife);
        this.knife.position.set(0.0, 0.06, 0.02); this.knife.rotation.set(-0.35, 0.0, 0.15); this.knife.visible = true;
      }
    } else if (this.dead && this.wounded) {
      this.poseDownedWound(dt);
    }
    if (!this.dead && !(G.struggle && G.struggle.r === this)) this.liveRobber(dt, P);
    // mask & gun follow bones
    if (this.B.head && !this.fitMask) { const hp = this.B.head.getWorldPosition(V()); const up = V().subVectors(hp, this.B.neck_01.getWorldPosition(V())).normalize(); const f = this.fwd(); const rr = V().crossVectors(up, f).normalize(); const ff = V().crossVectors(rr, up); this.mask.position.copy(hp).addScaledVector(up, -0.025).addScaledVector(ff, 0.034); this.mask.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rr.negate(), up, ff)); this.mask.rotateY(Math.PI / 2 + Math.PI); }
    if (this.vest && this.B.spine_03 && this.B.pelvis) { const sp = this.B.spine_03.getWorldPosition(V()); const up = V().subVectors(sp, this.B.pelvis.getWorldPosition(V())).normalize(); let f = this.fwd(); f = V().copy(f).addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize(); const rr = V().crossVectors(up, f).normalize(); this.vest.position.copy(sp).addScaledVector(up, -0.06).addScaledVector(f, 0.025); this.vest.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rr, up, f)); }
    if (this.armed && this.B.hand_r) { const h = this.B.hand_r.getWorldPosition(V()); const fd = V().subVectors(h, this.B.lowerarm_r.getWorldPosition(V())).normalize(); const up = V(0, 1, 0); const rr = V().crossVectors(fd, up).normalize(); const u2 = V().crossVectors(rr, fd); this.gun.position.copy(h).addScaledVector(fd, 0.04).addScaledVector(u2, 0.01); this.gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, u2, rr.negate())); }
    else if (this.gun.userData.fall && !this.gun.userData.fall.done) { const f = this.gun.userData.fall; f.v.y -= 9.8 * dt; this.gun.position.addScaledVector(f.v, dt); if (this.gun.position.y < 0.03) { this.gun.position.y = 0.03; f.done = true; this.gun.rotation.set(0, Math.random() * 6, Math.PI / 2); } }
    if (this._lrSway && this.gun && this.armed) { const [a1, a2, a3, a4] = this._lrSway; this.gun.position.y += a1; this.gun.rotation.x += a2; this.gun.rotation.z += a3; void a4; }
    this.syncHB();
  }
  // r22: robbers stay alive-looking: breathing, nervous glances, weight shift, low-ready sway, alert flinch, recoil, gear foley
  liveRobber(dt, P) {
    const L = this.lv || (this.lv = null); const kneel = !!(this.surrendered || this.cuffed);
    const moving = /Walk|Jog/.test(this.curName || '');
    if (this.alert && !(L && L.wasAlert)) { if (L) L.fl = 0.55; else this._pendFl = true; }
    const o = kneel
      ? (this.cuffed ? { rate: 1.9, breath: 0.018, lift: 0.004, shoulder: 0.02, weight: 0, glance: 0.45, lookAt: P.pos, lookChance: 0.35, gMin: 3.5, gMax: 7, gSpeed: 1.6, headBob: 0.004, trem: 0.004 }
        : { rate: 2.7, breath: 0.03, lift: 0.006, shoulder: 0.035, weight: 0, glance: 0.6, lookAt: P.pos, lookChance: 0.5, gMin: 1.8, gMax: 4, gSpeed: 2.0, headBob: 0.006, trem: 0.012 })
      : this.alert ? { rate: 2.6, breath: 0.024, lift: 0.005, shoulder: 0.03, weight: moving ? 0 : 0.012, glance: 0.12, gMin: 2, gMax: 4, gSpeed: 3, headBob: 0.004, trem: 0 }
        : { rate: 1.75, breath: 0.026, lift: 0.005, shoulder: 0.032, weight: moving ? 0.006 : 0.02, glance: this.suspicious ? 0.35 : 0.6, lookAt: this.suspicious ? this.lastKnown : null, lookChance: 0.5, gMin: this.suspicious ? 1.2 : 2.2, gMax: this.suspicious ? 2.6 : 5.0, gSpeed: 2.2, headBob: 0.005, trem: 0 };
    // idle: suspicious robbers glance toward what they heard; otherwise scan around
    liveLayer(this, dt, P, o);
    const LV = this.lv; if (this._pendFl) { LV.fl = 0.55; this._pendFl = false; }
    LV.wasAlert = !!this.alert;
    // low-ready weapon micro-sway while not aiming (armed, standing, idle/patrol)
    if (!kneel && this.armed && !(this.alert && this.stun <= 0 && !this.hitT) && this.gun) { const tt = G.time + LV.ph; this._lrSway = [Math.sin(tt * 1.7) * 0.004 + Math.sin(tt * 0.6) * 0.003, Math.sin(tt * 1.3 + 0.7) * 0.02, Math.sin(tt * 0.8) * 0.015]; } else this._lrSway = null;
    // recoil kick on firing
    const sf = this.shotsFired || 0; if (sf > LV.shots) { LV.rk = 1; } LV.shots = sf;
    // foley: gear rustle + quicker steps when jogging / lunging; cloth + knee thuds when dropping to kneel on surrender
    const jog = /Jog/.test(this.curName || '');
    if ((jog || moving) && !kneel) { LV.stepAcc -= dt; if (LV.stepAcc <= 0) { LV.stepAcc = jog ? 0.36 : 0.62; const pos = [this.pos.x, 0.9, this.pos.z]; Foley.play('rgear', { pos, vol: jog ? 0.55 : 0.3, id: this.id }); if (jog) Foley.play('rstep', { pos: [this.pos.x, 0.1, this.pos.z], vol: 0.6 }); } }
    if (kneel && !LV.knee) { LV.knee = true; Foley.play('rkneel', { pos: [this.pos.x, 0.5, this.pos.z], vol: 0.8 }); }
    if (!kneel) LV.knee = false;
    if (this.knifeHostile && !LV.lunged) { LV.lunged = true; Foley.play('rlunge', { pos: [this.pos.x, 1.0, this.pos.z], vol: 0.8 }); }
  }
  shotClear(P) { const mp = this.gun.position.clone(); const e = G.camera.getWorldPosition(V()); if (losClear(mp, e)) return true; const c = V().copy(e); c.y -= 0.4; return losClear(mp, c); }
  shoot(P, d) {
    if (!this.shotClear(P)) { this.fireCd = 0.3; this.blockedShots = (this.blockedShots || 0) + 1; return; }
    this.shotsFired = (this.shotsFired || 0) + 1;
    this.magShots = (this.magShots || 0) + 1; this.fireCd = (this.magShots % 6 === 0) ? (1.05 + Math.random() * 0.4) : (0.24 + Math.random() * 0.30); const mp = this.gun.position.clone(); AU.play(['ffsl_bersa1', 'ffsl_bersa2', 'ffsl_bersa3'][Math.random() * 3 | 0], { pos: mp.toArray(), vol: 1.2, verb: 0.7 }); fx.spawn(mp.clone().add(this.fwd().multiplyScalar(0.2)), V(), 0xffb050, 0.3, 0.05, 0, true);
    G.muzzleEnemy = { pos: mp, t: 0.06 }; G.lastShotAt = G.time; emit('gunshot', mp.x, mp.z, { loud: 30 });
    let p = Math.max(0.15, 0.62 - d * 0.03); if (P.moving) p *= 0.7; if (Math.abs(P.leanAmt) > 0.2) p *= 0.6; if (P.crouching) p *= 0.85; if (this.inBeam && P.flash) p *= 0.8; if (this.hp < 100) p *= 0.75;
    if (Math.random() < p) { P.hurt(2, this.pos); P.hitsTaken++; G.lastHitTime = G.time; window.UI && UI.hit(2); AU.play('fd_barge1', { vol: 0.5, rate: 1.8 }); }
    else { const e = G.camera.getWorldPosition(V()); const miss = e.clone().add(V((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1, (Math.random() - 0.5) * 1.5)); const dir = V().subVectors(miss, mp).normalize(); const r = new THREE.Raycaster(mp, dir, 0.3, 40).intersectObjects(G.solids, false)[0]; if (r) fx.impact(r.point, r.face ? r.face.normal.clone().transformDirection(r.object.matrixWorld) : dir.clone().negate()); }
  }
}
Person.prototype.poseKneel = Robber.prototype.poseKneel; Person.prototype.poseHeadHands = Robber.prototype.poseHeadHands;
export class Hostage extends Person {
  constructor(model, x, z, yaw, pose) { super('hostage', model, x, z, yaw); this.female = /woman/.test(model); this.secured = false; this.pose = pose; this.whT = 2 + Math.random() * 4; this.play(pose === 'kneel' ? 'Cower_Loop' : 'Idle_Scared_Loop', { fade: 0 }); this.mixer.update(Math.random() * 2); }
  onHit() { G.stats.hostageHit++; window.UI && UI.warn('HOSTAGE HIT — HOLD FIRE!', 'red'); }
  secure() { this.secured = true; this.omat.color.set(0x60ffa0); G.stats.rescued++; const line = ['Thank you, thank you...', 'Oh God... okay. Okay.', 'Please get me out of here!'][Math.random() * 3 | 0]; window.UI && UI.sub('HOSTAGE: "' + line + '"', 2.5); AU.speak(line, { rate: 1.1, pitch: this.female ? 1.3 : 1, male: !this.female }); this.play('Idle_Loop', { fade: 0.4 }); this.kneelK = 0; this.cuffK = 0; } // r24: kneel down from the standing clip (the crouch clip is already lowered; poseKneel would sink it through the floor)
  // r22: hostages breathe anxiously (faster, deeper), shiver in the shoulders and raised hands, and glance nervously around
  liveHostage(dt, P) { if (this.dead) return; const cower = this.pose === 'kneel' && !this.secured;
    const o = this.secured ? { rate: 2.0, breath: 0.02, lift: 0.004, shoulder: 0.025, weight: 0, glance: 0.4, lookAt: P.pos, lookChance: 0.4, gMin: 3, gMax: 6, gSpeed: 1.6, headBob: 0.004, trem: 0.004 }
      : { rate: cower ? 3.0 : 2.8, breath: 0.034, lift: 0.007, shoulder: 0.04, weight: 0, glance: 0.55, lookAt: P.pos, lookChance: 0.45, gMin: 1.6, gMax: 3.6, gSpeed: 2.2, headBob: 0.006, trem: 0.011 };
    liveLayer(this, dt, P, o); }
  applyNetSnapshot(s) {
    if (!s) return;
    if (!this._netTgt) this._netTgt = { x: this.pos.x, z: this.pos.z, yaw: this.yaw };
    if (typeof s.x === 'number') this._netTgt.x = s.x;
    if (typeof s.z === 'number') this._netTgt.z = s.z;
    if (typeof s.yaw === 'number') this._netTgt.yaw = s.yaw;
    if (typeof s.hp === 'number') this.hp = s.hp;
    if (typeof s.pose === 'string' && s.pose) this.pose = s.pose;
    if (s.secured && !this.secured) { this.secured = true; this.cuffed = true; this.omat && this.omat.color.set(0x60ffa0); }
    if (s.dead && !this.dead) { this.dead = true; this.hp = 0; this.play('Death01', { once: true, fade: 0.05 }); for (const h of this.outs) h.visible = false; }
  }
  update(dt, P) {
    if (G.isCoopClient && this._netTgt) {
      const k = Math.min(1, dt * 12);
      this.pos.x += (this._netTgt.x - this.pos.x) * k;
      this.pos.z += (this._netTgt.z - this.pos.z) * k;
      let dy = this._netTgt.yaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += dy * k;
    }
    if (!this.dead) { this.whT -= dt; if (this.whT <= 0 && !this.secured) { this.whT = 4 + Math.random() * 6; AU.play(Math.random() < 0.5 ? (this.female ? 'fd_whimper_f' : 'fd_whimper_m') : 'fd_breath_m', { pos: this.headPos().toArray(), vol: 0.5 }); } }
    this.baseUpdate(dt);
    // r24: a secured hostage is knelt down with the wrists zip-tied behind the back (was: half-blended hands-up on top of the crouch clip, arms tangled at the face)
    if (!this.dead && this.secured) { this.cuffed = true; this.poseKneel(dt, true); }
    else if (!this.dead && this.pose === 'handsup') this.poseHandsUp();
    this.liveHostage(dt, P); this.syncHB(); }
}
const ROB_SPOTS = { store: [[-1.1, -1.5, 0], [2.3, 1.8, 3], [6.8, -4.6, 0.8], [-8.3, -1.6, 1.6], [7.8, 2.6, -1.6]], hall: [[5, -7.3, -1.5], [-4.5, -7.3, 1.5]], storage: [[-1.8, -12.2, 0], [1.8, -10.0, -2]], cooler: [[8.4, -13.0, -0.7], [5.0, -12.6, 0.5]], office: [[-4.6, -13.0, -0.6], [-8.7, -9.6, 2.4]] };
const HOS_SPOTS = [[-5.3, -12.2, 0, 'kneel'], [1.4, -13.0, 0.3, 'kneel'], [5.2, -4.0, 2.4, 'handsup'], [8.2, -10.0, -1.5, 'kneel']];
export function spawnPeople(seed) {
  const pick = (a) => a[Math.random() * a.length | 0];
  const rooms = [['store', 2], ['hall', Math.random() < 0.5 ? 1 : 0], ['storage', 1], ['cooler', 1], ['office', 1]];
  for (const [room, n] of rooms) { const spots = ROB_SPOTS[room].slice().sort(() => Math.random() - 0.5); for (let i = 0; i < n; i++) { const s = spots[i]; new Robber(pick(['survivor_worker_lo', 'survivor_commuter_lo']), s[0], s[1], s[2], room); } }
  new Hostage('survivor_woman_lo', -8.6, 2.3, 1.2, 'kneel').isClerk = true;
  const hs = HOS_SPOTS.slice().sort(() => Math.random() - 0.5); const nh = Math.random() < 0.5 ? 1 : 2; for (let i = 0; i < nh; i++) new Hostage(i % 2 ? 'survivor_woman_lo' : 'survivor_commuter_lo', hs[i][0], hs[i][1], hs[i][2], hs[i][3]);
}
