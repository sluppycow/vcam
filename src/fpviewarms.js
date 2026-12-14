import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './state.js';
import { bonesOf, saveRest, resetBones, twoBoneIK, measureHand, orientHand, curl, wristFor, aimBoneTo, clampFingers, handQuat } from './fparms.js';
import { prepFingers, fingerPose, handQuatGun } from './grips.js';
// First-person viewmodel arms: artist-made rigged FPS arms ("fps arms (rigged only)", OpenGameArt, CC0, MakeHuman-based mesh),
// dressed in code as a tactical operator: gloves (inflated, knit/grain texture, stitched seams, velcro gauntlet) and combat-shirt
// sleeves (twill weave, fabric folds, hem over the glove cuff). Glove/sleeve colours come from Customize.
// Posed every frame by 2-bone IK to the gun's palm anchors + measured finger curl + finger aim targets.
let TEXP = null;
function textures() { if (TEXP) return TEXP; const L = new THREE.TextureLoader(); const ld = (u) => { const t = L.load(u); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; return t; }; TEXP = { pack: ld('assets/tex/fparms_pack.jpg'), nrm: ld('assets/tex/fparms_nrm.jpg') }; return TEXP; }
export class FPViewArms {
  constructor(vs, gloveHex, sleeveHex) {
    const src = A.models.fp_arms; const o = SkeletonUtils.clone(src.scene); this.o = o; const B = (this.B = bonesOf(o)); saveRest(B);
    o.rotation.y = Math.PI; o.position.set(0, -0.2, -0.11); vs.add(o); o.updateMatrixWorld(true);
    const T = textures(); const g = new THREE.Color(gloveHex), sl = new THREE.Color(sleeveHex);
    o.traverse((m) => { if (!m.isSkinnedMesh) return; m.frustumCulled = false; const geo = (m.geometry = m.geometry.clone()); const sk = m.skeleton, bones = sk.bones; const bindInv = m.bindMatrix.clone().invert();
      m.updateMatrixWorld(true); const mInv = m.matrixWorld.clone().invert(); const J = (n) => { let nd = null; o.traverse((x) => { if (!nd && x.name.replace(/\./g, '') === n) nd = x; }); return nd ? nd.getWorldPosition(new THREE.Vector3()).applyMatrix4(mInv) : null; };
      const handy = new Set(); bones.forEach((b, i) => { if (/(hand|f_|thumb|palm)/.test(b.name) && !/control/.test(b.name)) handy.add(i); });
      const pos = geo.attributes.position, nor = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = pos.count; const aG = new Float32Array(n), aB = new Float32Array(n);
      const side = {}; for (const s of ['L', 'R']) { const fa = J('forearm' + s), fe = J('forearm' + s + '_end'); if (fa && fe) side[s] = { fe, dir: fe.clone().sub(fa).normalize(), len: fe.distanceTo(fa) }; }
      const k = side.R ? side.R.len / 0.265 : 1; this.unit = k; const p = new THREE.Vector3(), nn = new THREE.Vector3();
      for (let i = 0; i < n; i++) { let wg = 0; for (let c = 0; c < 4; c++) if (handy.has(si.getComponent(i, c))) wg += sw.getComponent(i, c); p.fromBufferAttribute(pos, i); nn.fromBufferAttribute(nor, i).normalize();
        const S = side[p.x < 0 ? 'R' : 'L'] || side.R || side.L; const along = p.clone().sub(S.fe).dot(S.dir) / k; // metres from the wrist joint (negative = up the forearm)
        const glove = wg > 0.5 && along > -0.012 ? 1 : 0; aG[i] = glove; let inf;
        if (glove) { inf = 0.0022; if (along < 0.035) { inf += 0.0035 * (1 - Math.max(0, along) / 0.035); if (along > 0.004 && along < 0.026) aB[i] = 1; } }
        else { inf = 0.0045 + 0.004 * Math.min(1, Math.max(0, -along - 0.12) / 0.15); if (along > -0.035) { inf += 0.0055; if (along > -0.03 && along < -0.008) aB[i] = 0.6; } }
        p.addScaledVector(nn, inf * k); pos.setXYZ(i, p.x, p.y, p.z); }
      geo.setAttribute('aGlove', new THREE.BufferAttribute(aG, 1)); geo.setAttribute('aBand', new THREE.BufferAttribute(aB, 1)); geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, normalMap: T.nrm, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.8 });
      const foldK = (2 * Math.PI) / (0.032 * k);
      mat.onBeforeCompile = (sh) => { sh.uniforms.tPack = { value: T.pack }; sh.uniforms.cGlove = { value: g }; sh.uniforms.cSleeve = { value: sl };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlove; attribute float aBand; varying float vGlove; varying float vBand; varying vec2 vUv0; varying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlove = aGlove; vBand = aBand; vUv0 = uv; vObjP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tPack; uniform vec3 cGlove; uniform vec3 cSleeve; varying float vGlove; varying float vBand; varying vec2 vUv0; varying vec3 vObjP;\nfloat foldF(){ vec3 ax = normalize(vec3(sign(vObjP.x)*0.6, -0.7, 0.4)); float a = dot(vObjP, ax); return sin(a*' + foldK.toFixed(3) + ' + 1.7*sin(vObjP.z*' + (foldK * 0.45).toFixed(3) + ') + 1.3*sin(vObjP.y*' + (foldK * 0.6).toFixed(3) + ')); }')
          .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 tp = texture2D(tPack, vUv0).rgb; float gl = step(0.5, vGlove); vec3 c = mix(cSleeve * (0.55 + 0.6*tp.g), cGlove * (0.55 + 0.6*tp.r), gl); c *= 1.0 - 0.45*tp.b*gl - 0.2*tp.b*(1.0-gl); c *= 1.0 - 0.35*vBand*(1.0-gl); c = mix(c, c*1.45 + 0.02, vBand*gl); if (gl < 0.5) { float f = foldF(); c *= 1.0 - 0.28*smoothstep(0.5, 1.0, f) + 0.08*smoothstep(-0.3, -1.0, f); } diffuseColor.rgb = c; }')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.93, 0.6, step(0.5, vGlove)) - 0.15*vBand;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5); totalEmissiveRadiance += (vec3(0.035) + 0.25*mix(cSleeve, cGlove, step(0.5, vGlove))) * fr; }')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vGlove < 0.5) { float f = foldF(); normal = normalize(normal + vec3(dFdx(f), dFdy(f), 0.0) * 0.9); }'); };
      mat.customProgramCacheKey = () => 'fpview-arms'; m.material = mat; });
    measureHand(B, 'L'); measureHand(B, 'R'); prepFingers(B, 'L'); prepFingers(B, 'R'); this.E = {}; o.traverse((x) => { const nm = x.name.replace(/\./g, ''); if (nm === 'forearmR_end') this.E.R = x; if (nm === 'forearmL_end') this.E.L = x; });
    this.chain = ['clavicleL', 'clavicleR', 'deltoidL', 'deltoidR', 'upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'].map((x) => B[x]).filter(Boolean);
  }
  solve(gr) { const U = gr.userData, B = this.B; if (!U.rh || !U.lh) return; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain); { const sh = this.shoulderIn || 0; if (sh) { const vs = this.o.parent; for (const s of ['R', 'L']) { const ua = B['upper_arm' + s]; if (!ua) continue; ua.updateMatrixWorld(true); const pw = ua.getWorldPosition(new THREE.Vector3()); const lc = vs.worldToLocal(pw.clone()); lc.x -= Math.sign(lc.x) * sh; const nw = vs.localToWorld(lc); ua.position.add(ua.parent.worldToLocal(nw).sub(ua.parent.worldToLocal(pw.clone()))); ua.updateMatrixWorld(true); } } }
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const W = (v) => v.clone().applyQuaternion(gq).normalize(); const WP = (o) => o.getWorldPosition(new THREE.Vector3());
    const LF = THREE.MathUtils.degToRad(65), LD = THREE.MathUtils.degToRad(this.LDdeg || 30); this.wrist = this.wrist || {};
    // wrist angles measured on the real bones: forearm line vs hand line (wrist -> middle knuckle), split into flexion/extension and radial/ulnar deviation
    const angs = (fd, hd, nW) => { const rad = new THREE.Vector3().crossVectors(nW, hd).normalize(); return { flex: Math.atan2(fd.dot(nW), fd.dot(hd)), dev: Math.atan2(fd.dot(rad), fd.dot(hd)) }; };
    const over = (a) => Math.hypot(a.flex / LF, a.dev / LD); // >1 = past the human limit (+-65deg flex/ext, +-30deg deviation)
    for (const s of ['R', 'L']) { const T = s === 'R' ? U.rh : U.lh; const ud = T.userData; const palm = T.getWorldPosition(new THREE.Vector3()); let f = W(ud.f), t = W(ud.t); const h = B['hand' + s]; if (!h) continue;
      const ua = B['upper_arm' + s], fa = B['forearm' + s], end = this.E[s], mid = B['f_middle01' + s];
      this.twRef = this.twRef || {}; if (!this.twRef[s]) { h.updateMatrixWorld(true); this.twRef[s] = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()).invert()); }
      const wrist = wristFor(h, palm, f, t);
      const place = (pole) => { twoBoneIK(ua, fa, end, wrist, pole); end.updateMatrixWorld(true); const ew = WP(end); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(ew)); h.updateMatrixWorld(true); orientHand(h, f, t); curl(B, s, ud.curl || {}); };
      const measure = () => { h.updateMatrixWorld(true); const hp = WP(h); const hd = WP(mid).sub(hp).normalize(); const nW = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())); nW.addScaledVector(hd, -nW.dot(hd)).normalize(); const fd = hp.clone().sub(WP(fa)).normalize(); return { hd, nW, fd }; };
      const pref = W(ud.pole || (s === 'R' ? new THREE.Vector3(0.6, -0.8, 0.2) : new THREE.Vector3(-0.3, -1, 0.1)));
      place(wrist.clone().addScaledVector(pref, 0.5)); let M = measure();
      // pick the elbow (pole) on the reachable circle that keeps the wrist closest to straight, with a mild preference for elbows down/out
      const S = WP(ua), a = S.distanceTo(WP(fa)), b = WP(fa).distanceTo(WP(end)); const dv = wrist.clone().sub(S); const d = Math.min(Math.max(dv.length(), 1e-4), a + b - 1e-4); const u = dv.clone().normalize();
      const x = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x * x)); const p1 = pref.clone().addScaledVector(u, -pref.dot(u)).normalize(), p2 = new THREE.Vector3().crossVectors(u, p1); let best = null;
      for (let i = 0; i < 24; i++) { const th = (i / 24) * Math.PI * 2; const p = p1.clone().multiplyScalar(Math.cos(th)).addScaledVector(p2, Math.sin(th)); const E = S.clone().addScaledVector(u, x).addScaledVector(p, hh);
        const A = angs(wrist.clone().sub(E).normalize(), M.hd, M.nW); const up = Math.max(0, E.y - S.y); const cost = 4 * Math.pow(Math.max(0, over(A) - 0.95), 2) + 0.5 * (1 - Math.cos(th)) + 10 * up * up / (a * a); if (!best || cost < best.cost) best = { cost, E, th }; }
      if (best.th !== 0) { resetBones([ua, fa]); place(best.E); M = measure(); }
      { // pronation/supination comes from twisting the forearm, not the wrist: roll the forearm about its own axis to match the hand
        const rW = this.twRef[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion())); const ax = M.fd; const r1 = rW.addScaledVector(ax, -rW.dot(ax)).normalize(), n1 = M.nW.clone().addScaledVector(ax, -M.nW.dot(ax)).normalize();
        const tw = Math.atan2(new THREE.Vector3().crossVectors(r1, n1).dot(ax), r1.dot(n1)); if (Math.abs(tw) > 0.02) { const qw = new THREE.Quaternion().setFromAxisAngle(ax, tw); const pq = fa.parent.getWorldQuaternion(new THREE.Quaternion()); const wq = fa.getWorldQuaternion(new THREE.Quaternion()); fa.quaternion.copy(pq.invert().multiply(qw.multiply(wq))); fa.updateMatrixWorld(true); const ew = WP(end); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(ew)); h.updateMatrixWorld(true); orientHand(h, f, t); curl(B, s, ud.curl || {}); M = measure(); } this.twist = this.twist || {}; this.twist[s] = +THREE.MathUtils.radToDeg(tw).toFixed(0); }
      let A = angs(M.fd, M.hd, M.nW); const A0 = A, o0 = over(A);
      if (o0 > 1) { // hard limit: turn the hand back toward the forearm line until it is at the limit
        const ang = M.hd.angleTo(M.fd), lim = ang / o0; const ax = new THREE.Vector3().crossVectors(M.hd, M.fd).normalize(); const q = new THREE.Quaternion().setFromAxisAngle(ax, ang - lim); f = f.clone().applyQuaternion(q); t = t.clone().applyQuaternion(q); orientHand(h, f, t); curl(B, s, ud.curl || {}); M = measure(); A = angs(M.fd, M.hd, M.nW); }
      const dg = (r) => +THREE.MathUtils.radToDeg(r).toFixed(1); this.wrist[s] = { flex: dg(A.flex), dev: dg(A.dev), raw: [dg(A0.flex), dg(A0.dev)], clamped: o0 > 1 };
      // finger aim targets, rejected if they would hyperextend a finger (fingers only flex toward the palm)
      if (ud.aim) for (const kk in ud.aim) { const nm = kk === 'thumb' ? 'thumb' : 'f_' + kk; const b0 = B[nm + '01' + s], b2 = B[nm + '03' + s]; if (!b0 || !b2) continue; const q0 = b0.quaternion.clone(); aimBoneTo(b0, b2, gr.localToWorld(new THREE.Vector3(...ud.aim[kk]))); clampFingers(B, s);
        if (kk !== 'thumb') { const dir = WP(b2).sub(WP(b0)).normalize(); const bend = Math.atan2(dir.dot(M.nW), dir.dot(M.hd)); if (bend < -0.05 || bend > 1.75) { b0.quaternion.copy(q0); b0.updateMatrixWorld(true); } } } }
  }
// v5: hand-authored grip. The hand (wrist position + rotation) and every finger rotation come straight from the gun's grip data;
  // the arm only places upper arm + forearm so the wrist lands on the authored hand: the elbow is chosen on the reachable circle to keep
  // the wrist inside human limits, and pronation/supination is put into the forearm twist. opt.trig (0..1) blends the trigger finger,
  // opt.supW (0..1) blends the support hand from its grip to the procedural reload target (U.lh), opt.supOff = support hand slide (pump).
  solveGrip(gr, G, opt = {}) { const U = gr.userData, B = this.B; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain);
    { const sh = this.shoulderIn || 0; if (sh) { const vs = this.o.parent; for (const s of ['R', 'L']) { const ua = B['upper_arm' + s]; if (!ua) continue; ua.updateMatrixWorld(true); const pw = ua.getWorldPosition(new THREE.Vector3()); const lc = vs.worldToLocal(pw.clone()); lc.x -= Math.sign(lc.x) * sh; const nw = vs.localToWorld(lc); ua.position.add(ua.parent.worldToLocal(nw).sub(ua.parent.worldToLocal(pw.clone()))); ua.updateMatrixWorld(true); } } }
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const WP = (o) => o.getWorldPosition(new THREE.Vector3());
    const LF = THREE.MathUtils.degToRad(65), LD = THREE.MathUtils.degToRad(this.LDdeg || 30); this.wrist = this.wrist || {}; this.twRef = this.twRef || {};
    const angs = (fd, hd, nW) => { const rad = new THREE.Vector3().crossVectors(nW, hd).normalize(); return { flex: Math.atan2(fd.dot(nW), fd.dot(hd)), dev: Math.atan2(fd.dot(rad), fd.dot(hd)) }; };
    const over = (a) => Math.hypot(a.flex / LF, a.dev / LD);
    for (const s of ['R', 'L']) { const h = B['hand' + s], ua = B['upper_arm' + s], fa = B['forearm' + s], end = this.E[s]; if (!h || !G[s]) continue;
      if (!this.twRef[s]) { h.updateMatrixWorld(true); this.twRef[s] = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()).invert()); }
      const g = G[s]; const lp = new THREE.Vector3(...g.p); if (s === 'L' && opt.supOff) lp.add(opt.supOff);
      let pos = gr.localToWorld(lp), quat = gq.clone().multiply(handQuatGun(G, s)); let fq = fingerPose(B, s, g.fing, s === 'R' ? G.trig : null, s === 'R' ? opt.trig || 0 : 0);
      if (s === 'L' && opt.supW != null && opt.supW < 0.999 && U.lh) { const T = U.lh, ud = T.userData; const W = (v) => v.clone().applyQuaternion(gq).normalize(); const f = W(ud.f), t = W(ud.t); const palm = T.getWorldPosition(new THREE.Vector3());
        const pq = handQuat(h, f, t); const pp = wristFor(h, palm, f, t); curl(B, s, ud.curl || {}); const w = 1 - opt.supW; pos.lerp(pp, w); quat.slerp(pq, w); for (const n in fq) { const b = B[n.replace(/\./g, '')]; if (b) fq[n].slerp(b.quaternion, w); } }
      let hd = h.userData.f.clone().applyQuaternion(quat).normalize(); let nW = h.userData.palmar.clone().applyQuaternion(quat); nW.addScaledVector(hd, -nW.dot(hd)).normalize();
      this.limFix = this.limFix || {}; this.limFix[s] = 0;
      for (let it = 0; it < 3; it++) { resetBones([ua, fa]);
      ua.updateMatrixWorld(true); const S = WP(ua), a = S.distanceTo(WP(fa)), b = WP(fa).distanceTo(WP(end)); const dv = pos.clone().sub(S); const d = Math.min(Math.max(dv.length(), 1e-4), a + b - 1e-4); const u = dv.clone().normalize();
      const pref = new THREE.Vector3(...(g.pole || (s === 'R' ? [0.6, -0.8, 0.2] : [-0.3, -1, 0.1]))).applyQuaternion(gq).normalize();
      const x = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x * x)); const p1 = pref.clone().addScaledVector(u, -pref.dot(u)).normalize(), p2 = new THREE.Vector3().crossVectors(u, p1); let best = null;
      for (let i = 0; i < 36; i++) { const th = (i / 36) * Math.PI * 2; const pp = p1.clone().multiplyScalar(Math.cos(th)).addScaledVector(p2, Math.sin(th)); const E = S.clone().addScaledVector(u, x).addScaledVector(pp, hh);
        const A2 = angs(pos.clone().sub(E).normalize(), hd, nW); const up = Math.max(0, E.y - S.y); const cost = 4 * Math.pow(Math.max(0, over(A2) - 0.9), 2) + (g.poleW || 0.35) * (1 - Math.cos(th)) + 10 * up * up / (a * a); if (!best || cost < best.cost) best = { cost, E }; }
      twoBoneIK(ua, fa, end, pos, best.E); fa.updateMatrixWorld(true);
      { const fd = pos.clone().sub(WP(fa)).normalize(); const rW = this.twRef[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion())); const r1 = rW.addScaledVector(fd, -rW.dot(fd)).normalize(), n1 = nW.clone().addScaledVector(fd, -nW.dot(fd)).normalize();
        const tw = Math.atan2(new THREE.Vector3().crossVectors(r1, n1).dot(fd), r1.dot(n1)); const qw = new THREE.Quaternion().setFromAxisAngle(fd, tw); const pq = fa.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); const wq = fa.getWorldQuaternion(new THREE.Quaternion()); fa.quaternion.copy(pq.multiply(qw.multiply(wq))); fa.updateMatrixWorld(true); this.twist = this.twist || {}; this.twist[s] = +THREE.MathUtils.radToDeg(tw).toFixed(0); }
      end.updateMatrixWorld(true); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(WP(end))); const hp = h.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); h.quaternion.copy(hp.multiply(quat)); h.updateMatrixWorld(true);
        // wrist-limit step: if the authored hand would bend the wrist past the human limit for this arm, turn the hand back toward the
        // forearm line just enough to sit on the limit, pivoting about the palm centre so the palm stays on the gun, then re-solve the arm.
        const fd2 = pos.clone().sub(WP(fa)).normalize(); const Ax = angs(fd2, hd, nW), ov = over(Ax); if (ov <= 1.0) break;
        const ang = hd.angleTo(fd2), lim = ang / ov; const ax = new THREE.Vector3().crossVectors(hd, fd2).normalize(); const qc = new THREE.Quaternion().setFromAxisAngle(ax, (ang - lim) * 1.03);
        const palmW = pos.clone().add(h.userData.palm.clone().applyQuaternion(quat)); quat = qc.multiply(quat); pos = palmW.sub(h.userData.palm.clone().applyQuaternion(quat)); this.limFix[s] = +(THREE.MathUtils.radToDeg(ang - lim)).toFixed(1);
        hd = h.userData.f.clone().applyQuaternion(quat).normalize(); nW = h.userData.palmar.clone().applyQuaternion(quat); nW.addScaledVector(hd, -nW.dot(hd)).normalize(); }
      for (const n in fq) { const bb = B[n.replace(/\./g, '')]; if (bb) bb.quaternion.copy(fq[n]); } h.updateMatrixWorld(true);
      const A3 = angs(pos.clone().sub(WP(fa)).normalize(), hd, nW); const dg = (r) => +THREE.MathUtils.radToDeg(r).toFixed(1); this.wrist[s] = { flex: dg(A3.flex), dev: dg(A3.dev), over: +over(A3).toFixed(2), gap: +(WP(end).distanceTo(pos) * 1000).toFixed(1) }; }
  }
}
