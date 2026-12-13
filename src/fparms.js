import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './state.js';
// Real rigged operator (the Customize / player model, Quaternius UAL mannequin) used for first-person arms,
// the look-down body and the seated teammates. 2-bone IK + hand orientation + finger curl.
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
export function bonesOf(root) { const B = {}; root.traverse((b) => { if (b.isBone) B[b.name.replace(/^DEF-/, '').replace(/\./g, '')] = b; }); return B; }
export function saveRest(B) { for (const k in B) B[k].userData.rest = B[k].quaternion.clone(); }
export function resetBones(list) { for (const b of list) if (b && b.userData.rest) b.quaternion.copy(b.userData.rest); }
export function aimBoneTo(bone, child, target) { bone.updateMatrixWorld(true); const bp = bone.getWorldPosition(v1), cp = child.getWorldPosition(v2); const cur = cp.sub(bp).normalize(); const want = target.clone().sub(bp).normalize(); const d = new THREE.Quaternion().setFromUnitVectors(cur, want); const bq = bone.getWorldQuaternion(q1); const pq = bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(pq.multiply(d.multiply(bq))); bone.updateMatrixWorld(true); }
export function twoBoneIK(up, lo, end, target, pole) { up.updateMatrixWorld(true); const S = up.getWorldPosition(new THREE.Vector3()); const F = lo.getWorldPosition(new THREE.Vector3()); const H = end.getWorldPosition(new THREE.Vector3());
  const a = up.userData.len || (up.userData.len = S.distanceTo(F)), b = lo.userData.len || (lo.userData.len = F.distanceTo(H)); const T = target.clone(); let dv = T.clone().sub(S); let dist = dv.length(); const mx = (a + b) * 0.999; if (dist > mx) { dv.multiplyScalar(mx / dist); dist = mx; T.copy(S).add(dv); } dist = Math.max(dist, Math.abs(a - b) + 1e-3);
  const d = dv.normalize(); const cosA = Math.min(1, Math.max(-1, (a * a + dist * dist - b * b) / (2 * a * dist))); const sinA = Math.sqrt(1 - cosA * cosA); const p = pole.clone().sub(S); p.addScaledVector(d, -p.dot(d)).normalize();
  const E = S.clone().addScaledVector(d, a * cosA).addScaledVector(p, a * sinA); aimBoneTo(up, lo, E); aimBoneTo(lo, end, T); return T; }
// hand-local reference axes measured at rest: f = wrist->middle knuckle, t = pinky->index (thumb side)
export function measureHand(B, s) { const h = B['hand' + s]; h.updateMatrixWorld(true); const hw = h.getWorldPosition(new THREE.Vector3()); const inv = new THREE.Matrix4().copy(h.matrixWorld).invert(); const loc = (b) => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const f = loc(B['f_middle01' + s]).normalize(); const t = loc(B['f_index01' + s]).sub(loc(B['f_pinky01' + s])); t.addScaledVector(f, -t.dot(f)).normalize(); h.userData.f = f; h.userData.t = t; }
const basis = (f, t) => { const tt = t.clone().addScaledVector(f, -t.dot(f)).normalize(); const n = new THREE.Vector3().crossVectors(f, tt); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, tt, n)); };
export function orientHand(h, fW, tW) { const ql = basis(h.userData.f, h.userData.t); const qw = basis(fW.clone().normalize(), tW.clone().normalize()); const want = qw.multiply(ql.invert()); const pq = h.parent.getWorldQuaternion(q2).invert(); h.quaternion.copy(pq.multiply(want)); h.updateMatrixWorld(true); }
export function curl(B, s, c) { // c: {thumb, index, middle, ring, pinky} radians per joint
  for (const [f, n] of [['f_index', 'index'], ['f_middle', 'middle'], ['f_ring', 'ring'], ['f_pinky', 'pinky'], ['thumb', 'thumb']]) for (let i = 1; i <= 3; i++) { const b = B[f + '0' + i + s]; if (!b) continue; b.quaternion.copy(b.userData.rest); const ang = (c[n] ?? 1) * (n === 'thumb' && i === 1 ? 0.5 : 1); b.rotateX(ang * (c.sign || 1)); } }
// glove / sleeve tint by skin weights (hand + finger bones -> glove colour), plus subtle fabric micro-normal via shader
export function tintRig(root, gloveHex, sleeveHex, opts = {}) { const g = new THREE.Color(gloveHex), sl = new THREE.Color(sleeveHex), skin = new THREE.Color(0x9c7a64);
  root.traverse((m) => { if (!m.isSkinnedMesh) return; const geo = m.geometry = m.geometry.clone(); const bones = m.skeleton.bones; const handIdx = new Set(), headIdx = new Set(), bootIdx = new Set(); bones.forEach((b, i) => { if (/hand|f_|thumb/.test(b.name)) handIdx.add(i); if (/head|neck/.test(b.name)) headIdx.add(i); if (/foot|toe/.test(b.name)) bootIdx.add(i); });
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = si.count; const col = new Float32Array(n * 3); const c = new THREE.Color();
    for (let i = 0; i < n; i++) { let wh = 0, wb = 0, wk = 0; for (let k = 0; k < 4; k++) { const bi = si.getComponent(i, k), w = sw.getComponent(i, k); if (handIdx.has(bi)) wh += w; if (bootIdx.has(bi)) wb += w; if (headIdx.has(bi)) wk += w; }
      c.copy(sl).lerp(g, Math.min(1, wh * 1.6)); if (wb > 0.4) c.setHex(0x101011); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: opts.rough ?? 0.82, metalness: 0, envMapIntensity: opts.env ?? 0.35 });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nfloat hh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float w1 = vn(vObjP*900.0), w2 = vn(vObjP*260.0+7.0); vec3 pt = normalize(vec3(dFdx(w1*0.6+w2*0.4), dFdy(w1*0.6+w2*0.4), 0.0)+vec3(0.0)); normal = normalize(normal + vec3((w1-0.5)*0.18, (w2-0.5)*0.18, 0.0)); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.85 + 0.3*vn(vObjP*420.0);')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.86 + 0.28*vn(vObjP*650.0);'); };
    m.material = mat; m.frustumCulled = false; m.castShadow = !!opts.shadow; });
}
export function cloneRig() { const src = A.models.agent_rig; const o = SkeletonUtils.clone(src.scene); const B = bonesOf(o); saveRest(B); return { o, B, anims: src.animations }; }
export function hideBones(B, names) { for (const n of names) if (B[n]) B[n].scale.setScalar(0.0001); }

// ---------------- first-person arms ----------------
export class FPArms {
  constructor(vs, gloveHex, sleeveHex) { const { o, B } = cloneRig(); this.o = o; this.B = B; tintRig(o, gloveHex, sleeveHex, { env: 0.9, rough: 0.7 });
    o.rotation.y = Math.PI; o.position.set(0, -1.66, -0.03); vs.add(o); o.updateMatrixWorld(true); hideBones(B, ['head', 'neck']);
    measureHand(B, 'L'); measureHand(B, 'R'); this.chain = ['upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'].map((n) => B[n]); }
  solve(gr) { const U = gr.userData, B = this.B; if (!U.rh || !U.lh) return; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain);
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const W = (v) => v.clone().applyQuaternion(gq);
    for (const [s, T, P] of [['R', U.rh, new THREE.Vector3(0.45, -0.55, 0.25)], ['L', U.lh, new THREE.Vector3(-0.5, -0.6, 0.1)]]) { const tp = T.getWorldPosition(new THREE.Vector3()); const pole = tp.clone().add(P);
      // hand bone origin is the wrist: back the wrist off the grip point along the hand's frame
      const f = W(T.userData.f), t = W(T.userData.t); const wrist = tp.clone().addScaledVector(f, -(T.userData.reach ?? 0.075)).addScaledVector(new THREE.Vector3().crossVectors(f, t).normalize(), (T.userData.palm ?? 0.025) * (s === 'R' ? 1 : -1));
      twoBoneIK(B['upper_arm' + s], B['forearm' + s], B['hand' + s], wrist, pole); orientHand(B['hand' + s], f, t); curl(B, s, T.userData.curl || {}); }
  }
}
