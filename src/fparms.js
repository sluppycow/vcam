import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './state.js';
// Real rigged operator (the Customize / player model, Quaternius UAL mannequin) used for first-person arms,
// the look-down body and the seated teammates. 2-bone IK to palm anchors + palm-aligned wrist + measured finger curl.
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
export function bonesOf(root) { const B = {}; root.traverse((b) => { if (b.isBone) B[b.name.replace(/^DEF-/, '').replace(/\./g, '')] = b; }); return B; }
export function saveRest(B) { for (const k in B) B[k].userData.rest = B[k].quaternion.clone(); }
export function resetBones(list) { for (const b of list) if (b && b.userData.rest) b.quaternion.copy(b.userData.rest); }
export function aimBoneTo(bone, child, target) { bone.updateMatrixWorld(true); const bp = bone.getWorldPosition(v1), cp = child.getWorldPosition(v2); const cur = cp.sub(bp).normalize(); const want = target.clone().sub(bp).normalize(); const d = new THREE.Quaternion().setFromUnitVectors(cur, want); const bq = bone.getWorldQuaternion(q1); const pq = bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(pq.multiply(d.multiply(bq))); bone.updateMatrixWorld(true); }
export function twoBoneIK(up, lo, end, target, pole) { up.updateMatrixWorld(true); const S = up.getWorldPosition(new THREE.Vector3()); const F = lo.getWorldPosition(new THREE.Vector3()); const H = end.getWorldPosition(new THREE.Vector3());
  const a = up.userData.len || (up.userData.len = S.distanceTo(F)), b = lo.userData.len || (lo.userData.len = F.distanceTo(H)); const T = target.clone(); let dv = T.clone().sub(S); let dist = dv.length(); const mx = (a + b) * 0.999; if (dist > mx) { dv.multiplyScalar(mx / dist); dist = mx; T.copy(S).add(dv); } dist = Math.max(dist, Math.abs(a - b) + 1e-3);
  const d = dv.normalize(); const cosA = Math.min(1, Math.max(-1, (a * a + dist * dist - b * b) / (2 * a * dist))); const sinA = Math.sqrt(1 - cosA * cosA); const p = pole.clone().sub(S); p.addScaledVector(d, -p.dot(d)).normalize();
  const E = S.clone().addScaledVector(d, a * cosA).addScaledVector(p, a * sinA); aimBoneTo(up, lo, E); aimBoneTo(lo, end, T); return T; }
const toLocalDir = (h, w) => w.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion()).invert());
// Measure the hand at rest: f = wrist->middle knuckle, t = pinky->index (thumb side), palm = palm-centre offset from the wrist,
// and the sign that curls each finger toward the palm.
export function measureHand(B, s) { const h = B['hand' + s]; h.updateMatrixWorld(true); const W = (b) => b.getWorldPosition(new THREE.Vector3()); const hw = W(h);
  const mk = W(B['f_middle01' + s]); const fW = mk.clone().sub(hw).normalize(); const tW = W(B['f_index01' + s]).sub(W(B['f_pinky01' + s])); tW.addScaledVector(fW, -tW.dot(fW)).normalize();
  const palmarW = new THREE.Vector3().crossVectors(fW, tW).multiplyScalar(s === 'R' ? -1 : 1);
  h.userData.f = toLocalDir(h, fW); h.userData.t = toLocalDir(h, tW); h.userData.palmar = toLocalDir(h, palmarW);
  const palmC = hw.clone().lerp(mk, 0.55).addScaledVector(palmarW, 0.018); h.userData.palm = toLocalDir(h, palmC.sub(hw));
  const sg = {}; const palmCW = hw.clone().lerp(mk, 0.5).addScaledVector(palmarW, 0.03);
  for (const f of ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']) { const b1 = B[f + '01' + s], b2 = B[f + '02' + s]; if (!b1 || !b2) continue; let best = null;
    for (const ax of ['x', 'y', 'z']) { const before = W(b2); const q = b1.quaternion.clone(); const axis = new THREE.Vector3(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0); b1.rotateOnAxis(axis, 0.4); b1.updateMatrixWorld(true); const after = W(b2); b1.quaternion.copy(q); b1.updateMatrixWorld(true);
      const disp = after.sub(before); const ref = f === 'thumb' ? palmCW.clone().sub(before).normalize() : palmarW; const sc = disp.dot(ref); if (!best || Math.abs(sc) > Math.abs(best.sc)) best = { axis, sc }; }
    sg[f] = { axis: best.axis, sign: best.sc >= 0 ? 1 : -1 }; }
  h.userData.sign = sg; }
const basis = (f, t) => { const tt = t.clone().addScaledVector(f, -t.dot(f)).normalize(); const n = new THREE.Vector3().crossVectors(f, tt); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, tt, n)); };
export function handQuat(h, fW, tW) { const ql = basis(h.userData.f, h.userData.t); const qw = basis(fW.clone().normalize(), tW.clone().normalize()); return qw.multiply(ql.invert()); }
export function orientHand(h, fW, tW) { const want = handQuat(h, fW, tW); const pq = h.parent.getWorldQuaternion(q2).invert(); h.quaternion.copy(pq.multiply(want)); h.updateMatrixWorld(true); }

// human finger limits: flexion only (MCP 0-90, PIP 0-100, DIP 0-80 deg), no hyperextension, sideways spread only at the knuckle (+-15 deg)
const _A = new THREE.Vector3(), _q = new THREE.Quaternion();
export function clampFingers(B, s) { const h = B['hand' + s]; const sg = (h && h.userData && h.userData.sign) || {};
  for (const f of ['f_index', 'f_middle', 'f_ring', 'f_pinky']) { const g = sg[f]; const A = g && g.axis ? _A.copy(g.axis).normalize() : _A.set(1, 0, 0); const sn = g && g.sign ? g.sign : 1;
    for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b || !b.userData.rest) continue; const d = b.userData.rest.clone().invert().multiply(b.quaternion); if (d.w < 0) { d.x = -d.x; d.y = -d.y; d.z = -d.z; d.w = -d.w; }
      let tw = 2 * Math.atan2(d.x * A.x + d.y * A.y + d.z * A.z, d.w); const Qt = new THREE.Quaternion().setFromAxisAngle(A, tw); const sw = d.clone().multiply(Qt.invert()); if (sw.w < 0) { sw.x = -sw.x; sw.y = -sw.y; sw.z = -sw.z; sw.w = -sw.w; }
      const swA = 2 * Math.acos(Math.min(1, sw.w)); const lim = i === 1 ? 0.26 : 0; const k = swA > 1e-5 ? Math.min(swA, lim) / swA : 0; const sw2 = new THREE.Quaternion(sw.x * k, sw.y * k, sw.z * k, 1); const sl = Math.sqrt(sw2.x * sw2.x + sw2.y * sw2.y + sw2.z * sw2.z); if (sl > 1e-9) sw2.setFromAxisAngle(new THREE.Vector3(sw.x, sw.y, sw.z).normalize(), swA * k); else sw2.set(0, 0, 0, 1);
      let fl = tw * sn; fl = Math.min(Math.max(fl, 0), [1.57, 1.75, 1.4][i - 1]); const Qt2 = new THREE.Quaternion().setFromAxisAngle(A, fl * sn); b.quaternion.copy(b.userData.rest).multiply(sw2.multiply(Qt2)); } }
  if (h) h.updateMatrixWorld(true); }
export function curl(B, s, c) { // c: radians per joint for each finger; spread: optional sideways
  const h = B['hand' + s]; const sg = (h.userData && h.userData.sign) || {};
  for (const [f, n] of [['f_index', 'index'], ['f_middle', 'middle'], ['f_ring', 'ring'], ['f_pinky', 'pinky'], ['thumb', 'thumb']]) for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b) continue; b.quaternion.copy(b.userData.rest); let ang = c[n] ?? 1; if (Array.isArray(ang)) ang = ang[i - 1]; if (n !== 'thumb') ang = Math.min(Math.max(ang, 0), [1.57, 1.75, 1.4][i - 1]); const g = sg[f]; if (g && g.axis) b.rotateOnAxis(g.axis, ang * g.sign); else b.rotateX(ang); } }
// wrist target so that the measured palm centre lands on palmW with orientation (fW,tW)
export function wristFor(h, palmW, fW, tW) { const q = handQuat(h, fW, tW); return palmW.clone().sub(h.userData.palm.clone().applyQuaternion(q)); }
// glove / sleeve tint by skin weights (hand + finger bones -> glove colour), plus subtle fabric micro-normal via shader
// Look-down body under the camera-mounted weapon light: at 20-40 cm an inverse-square spot over-lights the trousers to white. Real weapon
// lights have a near field where the beam is not formed (the reflector throws the hotspot far; up close the spill is wide and dim), and a
// bodycam's exposure is set for the room, not for fabric a hand-span from the lens. Direct light on the operator's own body is scaled
// down smoothly inside ~1.9 m of the camera (the operator's own body sits in the spill behind the muzzle, never the hotspot); ambient/indirect is untouched and the light at normal range is unchanged.
export const NEAR_LIGHT = '{ float nd = length(vViewPosition); float nk = mix(0.24, 1.0, smoothstep(0.25, 1.9, nd)); reflectedLight.directDiffuse *= nk; reflectedLight.directSpecular *= nk * nk; }';
export function tintRig(root, gloveHex, sleeveHex, opts = {}) { const g = new THREE.Color(gloveHex), sl = new THREE.Color(sleeveHex), skin = new THREE.Color(0x9c7a64);
  root.traverse((m) => { if (!m.isSkinnedMesh || m.name === "gloves") return; const geo = m.geometry = m.geometry.clone(); const bones = m.skeleton.bones; const handIdx = new Set(), headIdx = new Set(), bootIdx = new Set(), keepIdx = new Set(), upIdx = new Set(); bones.forEach((b, i) => { if (/hand|f_|thumb/.test(b.name)) handIdx.add(i); if (/head|neck/.test(b.name)) headIdx.add(i); if (/foot|toe/.test(b.name)) bootIdx.add(i); if (/forearm|hand|f_|thumb/.test(b.name)) keepIdx.add(i); if (/upper_arm/.test(b.name) || (opts.noArms && /shoulder|neck|head/.test(b.name))) upIdx.add(i); });
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = si.count; const col = new Float32Array(n * 3); const keep = new Float32Array(n), upw = new Float32Array(n), hnd = new Float32Array(n); const c = new THREE.Color();
    for (let i = 0; i < n; i++) { let wh = 0, wb = 0, wk = 0, wf = 0, wu = 0; for (let k = 0; k < 4; k++) { const bi = si.getComponent(i, k), w = sw.getComponent(i, k); if (handIdx.has(bi)) wh += w; if (bootIdx.has(bi)) wb += w; if (headIdx.has(bi)) wk += w; if (keepIdx.has(bi)) wf += w; if (upIdx.has(bi)) wu += w; } keep[i] = wf; upw[i] = wu; hnd[i] = wh;
      c.copy(sl).lerp(g, Math.min(1, wh * 1.6)); if (wb > 0.4) c.setHex(0x101011); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aKeep', new THREE.BufferAttribute(keep, 1)); geo.setAttribute('aUp', new THREE.BufferAttribute(upw, 1)); geo.setAttribute('aHand', new THREE.BufferAttribute(hnd, 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opts.rough ?? 0.82, metalness: 0, envMapIntensity: opts.env ?? 0.35 });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nattribute float aKeep;\nattribute float aUp;\nattribute float aHand;\nvarying float vKeep;\nvarying float vHand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vKeep = aKeep + aUp; vHand = aHand;');
      if (opts.armsOnly) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ float u = clamp(aUp, 0.0, 1.0); u = u * u * (3.0 - 2.0 * u); mvPosition.xyz += vec3(0.0, -0.55, 0.12) * u; gl_Position = projectionMatrix * mvPosition; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#define FOLDK ' + (opts.foldK || 100).toFixed(2) + '\nvarying vec3 vObjP;\nvarying float vKeep;\nvarying float vHand;\nfloat hh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (opts.armsOnly ? '{ float ax = abs(vObjP.x); float g1 = cos(ax*FOLDK + 2.6*vn(vObjP*vec3(FOLDK*0.25,FOLDK*0.6,FOLDK*0.6)) + 1.5*sin(vObjP.y*FOLDK*0.7)); normal = normalize(normal + (vec3(dFdx(g1), dFdy(g1), 0.0)) * 0.6); }\n' : '') + '{ float w1 = vn(vObjP*900.0), w2 = vn(vObjP*260.0+7.0); vec3 pt = normalize(vec3(dFdx(w1*0.6+w2*0.4), dFdy(w1*0.6+w2*0.4), 0.0)+vec3(0.0)); normal = normalize(normal + vec3((w1-0.5)*0.18, (w2-0.5)*0.18, 0.0)); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.85 + 0.3*vn(vObjP*420.0);')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.86 + 0.28*vn(vObjP*650.0);' + (opts.armsOnly ? '\n{ float ax = abs(vObjP.x); float fo = sin(ax*FOLDK + 2.6*vn(vObjP*vec3(FOLDK*0.25,FOLDK*0.6,FOLDK*0.6)) + 1.5*sin(vObjP.y*FOLDK*0.7)); float cr = smoothstep(0.55, 1.0, fo); diffuseColor.rgb *= 1.0 - 0.32*cr + 0.1*smoothstep(-0.2,-0.9,fo); }' : '')); if (opts.armsOnly) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vKeep < 0.45 || vHand > 0.5) discard;'); if (opts.noArms) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vKeep > 0.3) discard;'); if (opts.noArms) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + NEAR_LIGHT); };
    mat.customProgramCacheKey = () => (opts.armsOnly ? 'rig-arms' : opts.noArms ? 'rig-noarms' : 'rig-body'); m.material = mat; m.frustumCulled = false; m.castShadow = !!opts.shadow; });
}
export function cloneRig() { const src = A.models.agent_rig; const o = SkeletonUtils.clone(src.scene); const B = bonesOf(o); saveRest(B); return { o, B, anims: src.animations }; }
export function hideBones(B, names) { for (const n of names) if (B[n]) B[n].scale.setScalar(0.0001); }

// ---------------- first-person arms ----------------
export class FPArms {
  constructor(vs, gloveHex, sleeveHex) { const { o, B } = cloneRig(); this.o = o; this.B = B; const hw = 0.06; tintRig(o, gloveHex, sleeveHex, { env: 0.6, rough: 0.8, armsOnly: true, foldK: 2 * Math.PI / (hw * 0.55) });
    o.rotation.y = Math.PI; o.position.set(0, -1.6, -0.06); vs.add(o); o.updateMatrixWorld(true); hideBones(B, ['head', 'neck']);
    measureHand(B, 'L'); measureHand(B, 'R'); this.chain = ['shoulderL', 'shoulderR', 'upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'].map((n) => B[n]); }
  solve(gr) { const U = gr.userData, B = this.B; if (!U.rh || !U.lh) return; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain);
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const W = (v) => v.clone().applyQuaternion(gq).normalize();
    for (const [s, fw, inw] of [['L', 0.11, 0.05], ['R', 0.05, 0.02]]) { const sh = B['shoulder' + s], ua = B['upper_arm' + s]; if (sh && ua) { const p0 = ua.getWorldPosition(new THREE.Vector3()); const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.o.parent.quaternion); const tgt = p0.clone().add(new THREE.Vector3(s === 'L' ? inw : -inw, 0.01, -fw)); aimBoneTo(sh, ua, tgt); } }
    for (const s of ['R', 'L']) { const T = s === 'R' ? U.rh : U.lh; const ud = T.userData; const palm = T.getWorldPosition(new THREE.Vector3()); const f = W(ud.f), t = W(ud.t); const h = B['hand' + s];
      const wrist = wristFor(h, palm, f, t); const pole = wrist.clone().add(W(ud.pole || (s === 'R' ? new THREE.Vector3(0.6, -0.8, 0.2) : new THREE.Vector3(-0.3, -1, 0.1))).multiplyScalar(0.5));
      twoBoneIK(B['upper_arm' + s], B['forearm' + s], h, wrist, pole); orientHand(h, f, t); curl(B, s, ud.curl || {});
      // optional exact finger placement: aim a finger's base so its last joint points at a gun-local point (thumbs forward, trigger finger along the frame)
      if (ud.aim) for (const k in ud.aim) { const n = k === 'thumb' ? 'thumb' : 'f_' + k; const b0 = B[n + '01' + s], b2 = B[n + '03' + s]; if (b0 && b2) aimBoneTo(b0, b2, gr.localToWorld(new THREE.Vector3(...ud.aim[k]))); } }
  }
}
