import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './state.js';
import { bonesOf, saveRest, resetBones, twoBoneIK, measureHand, orientHand, curl, wristFor, aimBoneTo, clampFingers, handQuat } from './fparms.js';
import { prepFingers, fingerPose, handQuatGun } from './grips.js';
import { camoTex } from './customize.js'; // r26 MultiCam sleeves
// First-person viewmodel arms: artist-made rigged FPS arms ("fps arms (rigged only)", OpenGameArt, CC0, MakeHuman-based mesh),
// dressed in code as a tactical operator: gloves (inflated, knit/grain texture, stitched seams, velcro gauntlet) and combat-shirt
// sleeves (twill weave, fabric folds, hem over the glove cuff). Glove/sleeve colours come from Customize.
// Posed every frame by 2-bone IK to the gun's palm anchors + measured finger curl + finger aim targets.
let TEXP = null;
function textures() { if (TEXP) return TEXP; const L = new THREE.TextureLoader(); const ld = (u) => { const t = L.load(u); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; return t; }; TEXP = { pack: ld('assets/tex/fparms_pack.jpg'), nrm: ld('assets/tex/fparms_nrm.jpg') }; return TEXP; }
export class FPViewArms {
  constructor(vs, gloveHex, sleeveHex, rolled = false, camo = false) {
    const src = A.models.fp_arms; const o = SkeletonUtils.clone(src.scene); this.o = o; const B = (this.B = bonesOf(o)); saveRest(B);
    o.rotation.y = Math.PI; o.position.set(0, -0.2, -0.11); vs.add(o); o.updateMatrixWorld(true);
    const T = textures(); const g = new THREE.Color(gloveHex), sl = new THREE.Color(sleeveHex);
    o.traverse((m) => { if (!m.isSkinnedMesh) return; m.frustumCulled = false; const geo = (m.geometry = m.geometry.clone()); const sk = m.skeleton, bones = sk.bones; const bindInv = m.bindMatrix.clone().invert();
      m.updateMatrixWorld(true); const mInv = m.matrixWorld.clone().invert(); const J = (n) => { let nd = null; o.traverse((x) => { if (!nd && x.name.replace(/\./g, '') === n) nd = x; }); return nd ? nd.getWorldPosition(new THREE.Vector3()).applyMatrix4(mInv) : null; };
      const handy = new Set(); bones.forEach((b, i) => { if (/(hand|f_|thumb|palm)/.test(b.name) && !/control/.test(b.name)) handy.add(i); });
      const pos = geo.attributes.position, nor = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = pos.count; const aG = new Float32Array(n), aB = new Float32Array(n);
      const side = {}; for (const s of ['L', 'R']) { const fa = J('forearm' + s), fe = J('forearm' + s + '_end'); if (fa && fe) side[s] = { fe, dir: fe.clone().sub(fa).normalize(), len: fe.distanceTo(fa) }; }
      const k = side.R ? side.R.len / 0.265 : 1; this.unit = k; const p = new THREE.Vector3(), nn = new THREE.Vector3(); const aX = new Float32Array(n * 2);
      /* glove armour layout per hand: knuckle guard domes over each MCP, pads on the proximal phalanges, a back-of-hand pad; D = back-of-hand normal */
      const kit = {}; for (const s of ['L', 'R']) { const S = side[s]; const f1 = ['index', 'middle', 'ring', 'pinky'].map((f) => [J('f_' + f + '01' + s), J('f_' + f + '02' + s)]); const th = J('thumb01' + s); if (!S || f1.some((q) => !q[0] || !q[1]) || !th) continue;
        const hd = f1[1][0].clone().sub(S.fe).normalize(), kl = f1[0][0].clone().sub(f1[3][0]).normalize(); const D = new THREE.Vector3().crossVectors(hd, kl).normalize(); const hc = S.fe.clone().lerp(f1[1][0], 0.5); if (th.clone().sub(hc).dot(D) < 0) D.negate(); /* in this rig the thumb root sits on the back-of-hand side of the knuckle plane */
        const bumps = []; for (const [a, b2] of f1) { const fd = b2.clone().sub(a).normalize(); bumps.push({ c: a.clone().addScaledVector(hd, -0.006 * k), u: hd, ra: 0.0118 * k, rc: 0.0132 * k, h: 0.0036 * k }); bumps.push({ c: a.clone().lerp(b2, 0.5), u: fd, ra: 0.0095 * k, rc: 0.0082 * k, h: 0.0021 * k }); }
        bumps.push({ c: S.fe.clone().addScaledVector(hd, 0.055 * k), u: hd, ra: 0.017 * k, rc: 0.021 * k, h: 0.0026 * k }); kit[s] = { D, bumps, W: S.fe.clone(), hd, kl, kn: f1[1][0].clone().sub(S.fe).dot(hd), kw: f1[0][0].distanceTo(f1[3][0]), fw: f1.map(([a]) => a.clone().sub(S.fe).dot(kl)) }; }
      const uKc = [], uKu = [], uKr = [], uKD = []; const uHW = [], uHHd = [], uHKl = [], uHF = []; for (const s of ['R', 'L']) { const K2 = kit[s]; uKD.push(K2 ? K2.D.clone() : new THREE.Vector3(0, 1, 0)); uHW.push(K2 ? K2.W.clone() : new THREE.Vector3(0, 99, 0)); uHHd.push(K2 ? K2.hd.clone() : new THREE.Vector3(0, 1, 0)); uHKl.push(K2 ? K2.kl.clone() : new THREE.Vector3(1, 0, 0)); uHF.push(K2 ? new THREE.Vector4(K2.kn, K2.kw, k, 0) : new THREE.Vector4(1, 1, 1, 0)); for (let j = 0; j < 9; j++) { const bp = K2 && K2.bumps[j]; uKc.push(bp ? bp.c.clone() : new THREE.Vector3(0, 99, 0)); uKu.push(bp ? bp.u.clone() : new THREE.Vector3(1, 0, 0)); uKr.push(bp ? new THREE.Vector3(bp.ra, bp.rc, bp.h) : new THREE.Vector3(1e-3, 1e-3, 0)); } } /* the same armour layout drawn exactly in the fragment shader (the mesh is too coarse to carry it alone) */
      for (let i = 0; i < n; i++) { let wg = 0; for (let c = 0; c < 4; c++) if (handy.has(si.getComponent(i, c))) wg += sw.getComponent(i, c); p.fromBufferAttribute(pos, i); nn.fromBufferAttribute(nor, i).normalize();
        const S = side[p.x < 0 ? 'R' : 'L'] || side.R || side.L; const along = p.clone().sub(S.fe).dot(S.dir) / k; // metres from the wrist joint (negative = up the forearm)
        const glove = wg > 0.5 && along > -0.012 ? 1 : 0; aG[i] = glove; let inf;
        if (glove) { inf = 0.0022; if (along < 0.035) { inf += 0.0035 * (1 - Math.max(0, along) / 0.035); if (along > 0.004 && along < 0.026) aB[i] = 1; }
          const K2 = kit[p.x < 0 ? 'R' : 'L']; if (K2) { const dn = nn.dot(K2.D); aX[i * 2 + 1] = dn; if (dn > 0.15) for (const bp of K2.bumps) { const d = p.clone().sub(bp.c); const da = d.dot(bp.u); const dc = d.clone().addScaledVector(bp.u, -da).addScaledVector(K2.D, -d.dot(K2.D)).length(); const q = 1 - (da / bp.ra) ** 2 - (dc / bp.rc) ** 2; if (q > 0) { const hgt = bp.h * q * q * (3 - 2 * q) * Math.min(1, (dn - 0.15) / 0.3); /* ld11: smoothstep dome (no vertical wall at the rim) = soft moulded TPR guard */ if (hgt / k > inf - 0.0022) { inf = 0.0022 + hgt / k; aX[i * 2] = Math.min(1, q * 4); } } } } }
        else { inf = 0.0045 + 0.004 * Math.min(1, Math.max(0, -along - 0.12) / 0.15); if (along > -0.035) { inf += 0.0022; /* r23 v2: snug combat-shirt cuff, no bulky cuff bulge */ if (along > -0.03 && along < -0.008) aB[i] = 0.6; const sb = Math.min(1, Math.max(0, (along + 0.031) / 0.004)) * Math.min(1, Math.max(0, (-0.007 - along) / 0.004)); inf += 0.0016 * sb; /* ld11: raised velcro strap over the cuff, not a flat painted band */ } }
        p.addScaledVector(nn, inf * k); pos.setXYZ(i, p.x, p.y, p.z); }
      // gear: round off the boxy forearm/sleeve. The CC0 arm mesh has long, nearly flat faces along the forearm, so looking down it reads as a
      // slab with hard edges. Sleeve vertices (between the elbow and the cuff) are relaxed tangentially around the arm axis (more vertices
      // spread evenly = rounder cross-section), with a light Laplacian pass, then pushed back out to the local sleeve radius so it keeps its size.
      { const idx = geo.index ? geo.index.array : null; const adj = Array.from({ length: n }, () => new Set());
        if (idx) for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b); }
        const elb = {}; for (const sd of ['L', 'R']) elb[sd] = J('forearm' + sd);
        const P0 = []; for (let i = 0; i < n; i++) P0.push(new THREE.Vector3().fromBufferAttribute(pos, i));
        const sleeve = new Uint8Array(n), tt = new Float32Array(n), sdOf = new Array(n);
        for (let i = 0; i < n; i++) { if (aG[i] > 0.5) continue; const sd = P0[i].x < 0 ? 'R' : 'L'; const S = side[sd]; if (!S || !elb[sd]) continue; const al = P0[i].clone().sub(S.fe).dot(S.dir) / k; const t = P0[i].clone().sub(elb[sd]).dot(S.dir) / Math.max(1e-6, S.fe.clone().sub(elb[sd]).dot(S.dir));
          if (t > 0.12 && al < -0.045) { sleeve[i] = 1; tt[i] = t; sdOf[i] = sd; } }
        // local centre line + radius per side, in bins along the forearm
        const NB = 12, cen = {}, rad = {};
        for (const sd of ['L', 'R']) { cen[sd] = []; rad[sd] = []; const S = side[sd]; if (!S || !elb[sd]) continue;
          for (let b = 0; b < NB; b++) { const lo = b / NB, hi = (b + 1) / NB; const ids = []; for (let i = 0; i < n; i++) if (sleeve[i] && sdOf[i] === sd && tt[i] >= lo - 0.04 && tt[i] < hi + 0.04) ids.push(i);
            const c = new THREE.Vector3(); ids.forEach((i) => c.add(P0[i])); if (ids.length) c.multiplyScalar(1 / ids.length); else c.copy(elb[sd]).lerp(S.fe, (lo + hi) / 2);
            const rs = ids.map((i) => { const d = P0[i].clone().sub(c); return d.addScaledVector(S.dir, -d.dot(S.dir)).length(); }).sort((x, y) => x - y);
            cen[sd].push(c); rad[sd].push(rs.length ? rs[Math.floor(rs.length * 0.5)] : 0.04); } }
        const bin = (i) => Math.min(NB - 1, Math.max(0, Math.floor(tt[i] * NB)));
        let cur = P0.map((q) => q.clone());
        for (let it = 0; it < 6; it++) { const nx = cur.map((q) => q.clone());
          for (let i = 0; i < n; i++) { if (!sleeve[i]) continue; const S = side[sdOf[i]]; const nb = [...adj[i]]; if (!nb.length) continue;
            const avg = new THREE.Vector3(); nb.forEach((j) => avg.add(cur[j])); avg.multiplyScalar(1 / nb.length);
            const d = avg.sub(cur[i]); const axial = S.dir.clone().multiplyScalar(d.dot(S.dir)); const tang = d.clone().sub(axial);
            // tangential relaxation evens out the spacing around the arm; small axial part keeps rings from bunching
            nx[i].addScaledVector(tang, 0.55).addScaledVector(axial, 0.15);
            // restore radius about the local centre line (no shrink)
            const c = cen[sdOf[i]][bin(i)]; const rr = nx[i].clone().sub(c); const al = S.dir.clone().multiplyScalar(rr.dot(S.dir)); const perp = rr.clone().sub(al); const L = perp.length();
            if (L > 1e-6) { const want = THREE.MathUtils.lerp(L, rad[sdOf[i]][bin(i)], 0.35); nx[i].copy(c).add(al).addScaledVector(perp, want / L); } }
          cur = nx; }
        for (let i = 0; i < n; i++) if (sleeve[i]) pos.setXYZ(i, cur[i].x, cur[i].y, cur[i].z);
      // r23 v2: tailored combat-shirt sleeve. Re-shape the forearm cloth onto a smooth tapered tube (round cross-section, gently tapering
      // elbow -> cuff, snug cuff) so the lumpy stair-stepped wrinkle rings of the source mesh disappear; only very low-amplitude, smooth
      // lengthwise fabric creases remain. Boundary rows (near the elbow / the cuff) blend back to the relaxed mesh so nothing tears.
      { const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        for (const sd of ['L', 'R']) { const S = side[sd], el = elb[sd]; if (!S || !el) continue; const dir = S.dir;
          const ids = []; for (let i = 0; i < n; i++) if (sleeve[i] && sdOf[i] === sd) ids.push(i); if (ids.length < 12) continue;
          const avg = new THREE.Vector3(); ids.forEach((i) => avg.add(cur[i])); avg.multiplyScalar(1 / ids.length); const mid = el.clone().lerp(S.fe, 0.5); const off = avg.sub(mid); off.addScaledVector(dir, -off.dot(dir));
          const rs = ids.filter((i) => tt[i] > 0.3 && tt[i] < 0.7).map((i) => { const c = el.clone().lerp(S.fe, tt[i]).add(off); const d = cur[i].clone().sub(c); return d.addScaledVector(dir, -d.dot(dir)).length(); }).sort((a, b) => a - b);
          const R0 = rs.length ? rs[Math.floor(rs.length * 0.55)] : 0.045 * k;
          const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const e1 = new THREE.Vector3().crossVectors(dir, up).normalize(), e2 = new THREE.Vector3().crossVectors(dir, e1).normalize();
          for (const i of ids) { const t = tt[i]; const c = el.clone().lerp(S.fe, t).add(off); const d = cur[i].clone().sub(c); const al = d.dot(dir); const perp = d.clone().addScaledVector(dir, -al); const L = perp.length(); if (L < 1e-7) continue;
            const th = Math.atan2(perp.dot(e2), perp.dot(e1));
            const taper = 1.0 + 0.06 * (1 - sm(0.15, 0.55, t)) - 0.10 * sm(0.62, 0.98, t);
            const crease = 0.012 * Math.cos(3 * th + 0.9) * (1 - sm(0.7, 1.0, t)) + 0.008 * Math.cos(5 * th + t * 4.0) * (1 - sm(0.75, 1.0, t));
            const want = R0 * (taper + crease);
            const w = sm(0.12, 0.26, t) * (1 - sm(0.97, 1.12, t));
            const rN = THREE.MathUtils.lerp(L, want, w);
            const q = c.clone().addScaledVector(dir, al).addScaledVector(perp, rN / L); pos.setXYZ(i, q.x, q.y, q.z); } }
      }
      }
      { /* r26: position along the forearm (0 elbow -> 1 wrist) for rolled sleeves */ const aF = new Float32Array(n).fill(-1); const elb2 = {}; for (const sd of ['L', 'R']) elb2[sd] = J('forearm' + sd);
        for (let i = 0; i < n; i++) { if (aG[i] > 0.5) continue; const sd = pos.getX(i) < 0 ? 'R' : 'L'; const S = side[sd]; if (!S || !elb2[sd]) continue; const q = new THREE.Vector3().fromBufferAttribute(pos, i); aF[i] = q.clone().sub(elb2[sd]).dot(S.dir) / Math.max(1e-6, S.fe.clone().sub(elb2[sd]).dot(S.dir)); }
        geo.setAttribute('aFore', new THREE.BufferAttribute(aF, 1)); }
      geo.setAttribute('aGlove', new THREE.BufferAttribute(aG, 1)); geo.setAttribute('aGx', new THREE.BufferAttribute(aX, 2)); geo.setAttribute('aBand', new THREE.BufferAttribute(aB, 1)); geo.computeVertexNormals();
      // gear: smooth (weld) normals across UV/normal seams on the sleeve so flat faces and hard shading edges disappear
      { const nor2 = geo.attributes.normal; const grp = new Map(); const key = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(5)).join(',');
        for (let i = 0; i < n; i++) { if (aG[i] > 0.5) continue; const kk = key(i); if (!grp.has(kk)) grp.set(kk, []); grp.get(kk).push(i); }
        for (const ids of grp.values()) { if (ids.length < 2) continue; const s2 = new THREE.Vector3(); ids.forEach((i) => s2.add(new THREE.Vector3().fromBufferAttribute(nor2, i))); s2.normalize(); ids.forEach((i) => nor2.setXYZ(i, s2.x, s2.y, s2.z)); } }
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, normalMap: T.nrm, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.8 });
      const foldK = (2 * Math.PI) / (0.032 * k);
      mat.onBeforeCompile = (sh) => { sh.uniforms.tPack = { value: T.pack }; sh.uniforms.uRoll = { value: rolled ? 1 : 0 }; sh.uniforms.uCamoS = { value: camo ? 1 : 0 }; sh.uniforms.tCamoS = { value: camoTex() }; sh.uniforms.cGlove = { value: g }; sh.uniforms.cSleeve = { value: sl }; sh.uniforms.uKc = { value: uKc }; sh.uniforms.uKu = { value: uKu }; sh.uniforms.uKr = { value: uKr }; sh.uniforms.uKD = { value: uKD }; sh.uniforms.uHW = { value: uHW }; sh.uniforms.uHHd = { value: uHHd }; sh.uniforms.uHKl = { value: uHKl }; sh.uniforms.uHF = { value: uHF };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFore; varying float vFore; attribute float aGlove; attribute float aBand; attribute vec2 aGx; varying vec2 vGx; varying float vGlove; varying float vBand; varying vec2 vUv0; varying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFore = aFore; vGlove = aGlove; vBand = aBand; vGx = aGx; vUv0 = uv; vObjP = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRoll; uniform float uCamoS; uniform sampler2D tCamoS; varying float vFore; uniform sampler2D tPack; uniform vec3 cGlove; uniform vec3 cSleeve; varying vec2 vGx; varying float vGlove; varying float vBand; varying vec2 vUv0; varying vec3 vObjP;\nfloat ln2(float t, float w0){ float w = fwidth(t) + w0; return 1.0 - smoothstep(0.0, w, abs(t)); }\nfloat hh2(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\nuniform vec3 uKc[18]; uniform vec3 uKu[18]; uniform vec3 uKr[18]; uniform vec3 uKD[2]; uniform vec3 uHW[2]; uniform vec3 uHHd[2]; uniform vec3 uHKl[2]; uniform vec4 uHF[2]; float gArm; float gH; float gKn; float gPad; float gPan; float gSt; float gStrap; float gTab; float gPalm; float gRib; float gStrapE;\nfloat bx2(float x, float a, float b, float e){ float w = fwidth(x) * 1.2 + e; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }\nvoid glvF(){ int h = vObjP.x < 0.0 ? 0 : 1; vec3 q = vObjP - uHW[h]; float u = dot(q, uHHd[h]); float v = dot(q, uHKl[h]); float dn = vGx.y; vec4 F = uHF[h]; float kn = F.x, kw = F.y, kk = F.z; float back = smoothstep(-0.05, 0.3, dn); float dors = smoothstep(0.0, 0.25, dn); float palmS = smoothstep(-0.1, -0.45, dn); float lat = abs(v); gKn = bx2(u, kn - 0.013*kk, kn + 0.013*kk, 0.0006) * bx2(v, -0.56*kw, 0.56*kw, 0.0006) * back; gPad = 0.0; gPan = bx2(u, 0.012*kk, kn - 0.020*kk, 0.0006) * bx2(v, -0.50*kw, 0.50*kw, 0.0006) * dors; float panE = bx2(u, 0.012*kk, kn - 0.020*kk, 0.0006) * bx2(v, -0.50*kw, 0.50*kw, 0.0006); float eP = min(min(abs(u - 0.012*kk), abs(u - (kn - 0.020*kk))) / max(kw, 1e-4), min(abs(v + 0.50*kw), abs(v - 0.50*kw)) / max(kw, 1e-4)); gSt = panE * (1.0 - smoothstep(0.025, 0.06, eP)) * dors * step(0.5, fract((u + v) * 900.0)); gStrap = bx2(u, -0.030*kk, -0.012*kk, 0.0005) * step(0.5, vGlove); gTab = gStrap * bx2(dn, 0.15, 0.75, 0.02) * bx2(v, -0.22*kw, 0.02*kw, 0.0005); gPalm = palmS; gStrapE = (bx2(u, -0.0315*kk, -0.0285*kk, 0.0003) + bx2(u, -0.0135*kk, -0.0105*kk, 0.0003)) * step(0.5, vGlove); gRib = gKn * smoothstep(0.55, 1.0, 0.5 + 0.5 * cos(u * 6.2832 / (0.0045 * kk))); }\nvoid armF(){ gArm = 0.0; gH = 0.0; int o = vObjP.x < 0.0 ? 0 : 9; vec3 D = uKD[vObjP.x < 0.0 ? 0 : 1]; for (int i = 0; i < 9; i++) { vec3 d = vObjP - uKc[o + i]; float da = dot(d, uKu[o + i]); vec3 pr = d - uKu[o + i] * da - D * dot(d, D); float q = 1.0 - (da * da) / (uKr[o + i].x * uKr[o + i].x) - dot(pr, pr) / (uKr[o + i].y * uKr[o + i].y); if (q > -0.25) { gArm = max(gArm, q); gH = max(gH, uKr[o + i].z * sqrt(max(q, 0.0))); } } float up = smoothstep(0.1, 0.35, vGx.y) * step(0.5, vGlove); gArm = gArm * up + (up - 1.0); gH *= up; }\nfloat ripstop(){ vec2 q = vUv0 * 260.0; vec2 g = abs(fract(q) - 0.5); float l = max(smoothstep(0.40, 0.5, g.x), smoothstep(0.40, 0.5, g.y)); float aa = clamp(1.0 - max(fwidth(q.x), fwidth(q.y)) * 2.0, 0.0, 1.0); return l * aa; }\nfloat foldF(){ vec3 ax = normalize(vec3(sign(vObjP.x)*0.6, -0.7, 0.4)); float a = dot(vObjP, ax); return sin(a*' + foldK.toFixed(3) + ' + 1.7*sin(vObjP.z*' + (foldK * 0.45).toFixed(3) + ') + 1.3*sin(vObjP.y*' + (foldK * 0.6).toFixed(3) + ')); }')
          .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 tp = texture2D(tPack, vUv0).rgb; float gl = step(0.5, vGlove); vec3 c = mix(cSleeve * (0.55 + 0.6*tp.g), cGlove * (0.42 + 0.5*tp.r) * 0.62, gl); /* r23 v2: darker glove base for two-tone contrast */ c *= 1.0 - 0.45*tp.b*gl - 0.2*tp.b*(1.0-gl); c *= 1.0 - 0.35*vBand*(1.0-gl); if (gl < 0.5) { c = mix(c, vec3(0.050, 0.054, 0.042) * (0.80 + 0.40*tp.g), 0.55) * 0.86; /* r23 v2: dark muted ranger-olive cloth */ } /* gear: sleeve reads as dark fabric, weave contrast kept */ c = mix(c, c*(0.62 + 0.3*hh2(floor(vObjP*1500.0))), vBand*gl); /* velcro loop strap on the wrist cuff */\n armF(); glvF(); if (gl > 0.5) { float arm = smoothstep(0.0, 0.08, gArm), dn = vGx.y; float palm = smoothstep(-0.15, -0.45, dn) * (1.0 - vBand); c = mix(c, mix(c * 0.62, vec3(0.05, 0.047, 0.043), 0.45) * (0.9 + 0.2*tp.r), palm); /* synthetic leather palm */ float seam = ln2(dn - 0.02, 0.03) * (1.0 - vBand); float st = ln2(dn + 0.12, 0.02) * step(0.5, fract((vObjP.x + vObjP.y + vObjP.z) * 240.0)) * (1.0 - vBand); c *= 1.0 - 0.45*seam; c = mix(c, cGlove*1.35 + vec3(0.045), 0.6*st); /* side seams + lock stitch */ c = mix(c, mix(cGlove*0.55, vec3(0.03), 0.35), arm); c *= 1.0 - 0.55*ln2(gArm, 0.02) * step(-0.2, gArm); /* moulded knuckle armour, groove at its edge */\n /* r23 v2: tactical glove details (Mechanix M-Pact style) */ c = mix(c, vec3(0.30, 0.30, 0.305) * (0.85 + 0.3*tp.r), 0.92 * gPan * (1.0 - gKn)); /* reinforced back-of-hand panel: lighter slate stretch fabric */ c = mix(c, c, 1.0); c = mix(c, vec3(0.06, 0.058, 0.055) * (0.85 + 0.3*tp.r), 0.85 * gSt); /* contrast lock-stitch around the panel */ c = mix(c, vec3(0.010, 0.010, 0.011), 0.95 * smoothstep(0.1, 0.6, gKn)); c *= 1.0 - 0.3 * gRib; /* hard molded matte-black knuckle guard shell */ float knE = gKn * (1.0 - smoothstep(0.55, 0.95, gKn / max(gKn, 1e-3))); c *= 1.0 - 0.35 * gKn * smoothstep(0.0, 0.25, 1.0 - gKn); c *= 1.0 - 0.22 * gRib; /* sculpted ridges across the shell */ c = mix(c, vec3(0.012, 0.012, 0.013), 0.85 * gStrap); /* black velcro wrist closure strap */ c = mix(c, vec3(0.11, 0.105, 0.10), 0.8 * gTab); /* rubber pull tab */ c *= 1.0 - 0.45 * gStrapE; } if (gl < 0.5) { float f = foldF(); c *= 1.0 - 0.10*smoothstep(0.35, 1.0, f) + 0.04*smoothstep(-0.3, -1.0, f); float wv = hh2(vec3(floor(vUv0*900.0), 1.7)); c *= 0.95 + 0.10*wv; c *= 0.94 + 0.06*ripstop(); /* r23 v2: soft cloth shading + fine ripstop grid, no dark wrinkle rings */ } /* gear: deeper folds + fine weave */ c = max(c, mix(vec3(0.017, 0.018, 0.02), vec3(0.05, 0.051, 0.054) * (0.8 + 0.5*tp.r) * (1.0 - 0.72*max(gKn, gStrap)), gl)); /* r23 v2: floor yields on knuckle guard + wrist strap so they read matte black */ /* gear: albedo floor = dark-gray leather glove (~sRGB 45) / dark navy-gray sleeve, never pure black */\n /* r26 MultiCam sleeves: camo print replaces the flat sleeve dye, same weave / fold shading */ if (uCamoS > 0.5 && gl < 0.5) { vec3 cm = texture2D(tCamoS, vec2(vObjP.x + vObjP.z, dot(vObjP, vec3(0.3, 0.8, 0.3))) * 1.6).rgb; float shd = clamp(dot(c, vec3(0.3333)) / 0.07, 0.35, 1.8); c = cm * 0.62 * shd; }\n /* r26 rolled sleeves: bare forearm from mid-forearm to the glove cuff, with the rolled cuff bunched at the fold */ if (uRoll > 0.5 && gl < 0.5 && vFore > 0.5) { vec3 sk = vec3(0.36, 0.235, 0.175) * (0.92 + 0.12 * hh2(floor(vObjP * 1400.0))); sk *= 0.9 + 0.1 * sin(vFore * 90.0); c = sk; }\n if (uRoll > 0.5 && gl < 0.5 && vFore > 0.40 && vFore <= 0.5) { float rb = 0.5 + 0.5 * sin((vFore - 0.40) * 3.1416 * 30.0); c *= 0.78 + 0.3 * rb; } /* rolled cuff ridges */\n diffuseColor.rgb = c; }')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.72, step(0.5, vGlove)) - 0.1*vBand; roughnessFactor = mix(roughnessFactor, 0.5, smoothstep(0.0, 0.08, gArm) * step(0.5, vGlove)); roughnessFactor = mix(roughnessFactor, 0.97, vBand * step(0.5, vGlove)); roughnessFactor = mix(roughnessFactor, 0.42, gKn * step(0.5, vGlove)); roughnessFactor = mix(roughnessFactor, 0.88, gPan * (1.0 - gKn) * step(0.5, vGlove)); roughnessFactor = mix(roughnessFactor, 0.95, gStrap * step(0.5, vGlove));')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5); float glE = step(0.5, vGlove); totalEmissiveRadiance += (vec3(0.035) + 0.25*mix(cSleeve, cGlove, glE)) * fr * mix(0.45, 1.0, glE); totalEmissiveRadiance += (mix(cGlove, vec3(0.09), 0.5) * 0.10 * (1.0 - 0.8*max(gKn, gStrap)) + diffuseColor.rgb * 0.5) * glE + diffuseColor.rgb * 0.25 * (1.0 - glE); /* gear: minimum ambient on the view arms only (gloves lifted most) */ }')
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float slv = 1.0 - step(0.5, vGlove); reflectedLight.directSpecular *= mix(0.6, 0.18, slv); reflectedLight.indirectSpecular *= mix(0.6, 0.22, slv); reflectedLight.directDiffuse *= mix(0.62, 0.8, slv); reflectedLight.indirectDiffuse *= mix(0.75, 1.0, slv); } /* gear: matte sleeve, less blow-out from the near lights */')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vGlove < 0.5) { float f = foldF(); normal = normalize(normal + vec3(dFdx(f), dFdy(f), 0.0) * 0.28); { float rp = ripstop(); normal = normalize(normal + vec3(dFdx(rp), dFdy(rp), 0.0) * 0.35); } } else { float px = max(length(fwidth(vObjP)), 1e-6); normal = normalize(normal - vec3(dFdx(gH), dFdy(gH), 0.0) / px * 1.2); }'); };
      mat.customProgramCacheKey = () => 'fpview-arms28'; m.material = mat; });
    measureHand(B, 'L'); measureHand(B, 'R'); prepFingers(B, 'L'); prepFingers(B, 'R'); this.E = {}; o.traverse((x) => { const nm = x.name.replace(/\./g, ''); if (nm === 'forearmR_end') this.E.R = x; if (nm === 'forearmL_end') this.E.L = x; });
    // ld15: rest elbow hinge. The elbow is a hinge: store the rest flexion-plane normal in the upper-arm and forearm frames so the IK can
    // roll the upper arm (humeral rotation, off-screen) until the arm bends about that hinge instead of folding the elbow skin sideways/backwards.
    this.hinge = {}; o.updateMatrixWorld(true);
    for (const sd of ['L', 'R']) { const ua = B['upper_arm' + sd], fa = B['forearm' + sd], en = this.E[sd]; if (!ua || !fa || !en) continue; const S = ua.getWorldPosition(new THREE.Vector3()), E = fa.getWorldPosition(new THREE.Vector3()), H = en.getWorldPosition(new THREE.Vector3());
      const n = new THREE.Vector3().crossVectors(E.clone().sub(S), H.clone().sub(E)).normalize(); this.hinge[sd] = { u: n.clone().applyQuaternion(ua.getWorldQuaternion(new THREE.Quaternion()).invert()), f: n.clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()).invert()) }; }
    // ld14: forearm twist bones. Pronation/supination used to be applied by rolling the whole forearm bone, so the skin at the elbow
    // (weighted to upper arm + forearm) was wrung like a candy wrapper (up to ~110 deg). Three chained twist bones on the forearm axis
    // now carry the roll, and the forearm skin weight is spread along the forearm (none at the elbow, full at the wrist).
    this.twB = {}; this.twAx = {};
    for (const sd of ['L', 'R']) { const fa = B['forearm' + sd], en = this.E[sd]; if (!fa || !en) continue; const ax = en.position.clone().normalize(); this.twAx[sd] = ax; let par = fa; const list = [];
      for (let k = 0; k < 3; k++) { const b = new THREE.Bone(); b.name = 'fa_twist' + k + sd; par.add(b); par = b; list.push(b); } this.twB[sd] = list; }
    o.updateMatrixWorld(true);
    o.traverse((m) => { if (!m.isSkinnedMesh) return; const sk = m.skeleton; const bones = sk.bones.slice(), inv = sk.boneInverses.map((x) => x.clone()); const geo = m.geometry, P = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = P.count; let any = false;
      for (const sd of ['L', 'R']) { const fa = B['forearm' + sd], tl = this.twB[sd]; if (!tl) continue; const fi = bones.indexOf(fa); if (fi < 0) continue; const ti = tl.map((b) => { bones.push(b); inv.push(sk.boneInverses[fi].clone()); return bones.length - 1; });
        const FW = sk.boneInverses[fi].clone().invert(); const e = new THREE.Vector3().applyMatrix4(FW), wv = this.E[sd].position.clone().applyMatrix4(FW), d = wv.clone().sub(e); const dd = d.lengthSq(); const v = new THREE.Vector3(); const knots = [0.12, 0.38, 0.64, 0.9]; const ids = [fi, ...ti];
        for (let i = 0; i < n; i++) { let slot = -1; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === fi && sw.getComponent(i, k) > 0) slot = k; if (slot < 0) continue; any = true;
          v.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix); const t = Math.min(1, Math.max(0, v.sub(e).dot(d) / dd)); const wf = sw.getComponent(i, slot);
          let j = 0; while (j < 3 && t > knots[j + 1]) j++; const u = t <= knots[0] ? 0 : t >= knots[3] ? 1 : (t - knots[j]) / (knots[j + 1] - knots[j]); const jA = t <= knots[0] ? 0 : t >= knots[3] ? 3 : j, jB = Math.min(3, jA + 1);
          const inf = []; for (let k = 0; k < 4; k++) if (k !== slot && sw.getComponent(i, k) > 0) inf.push([si.getComponent(i, k), sw.getComponent(i, k)]);
          if (t <= knots[0] || t >= knots[3]) inf.push([ids[jA], wf]); else { inf.push([ids[jA], wf * (1 - u)]); inf.push([ids[jB], wf * u]); }
          inf.sort((a, b) => b[1] - a[1]); const top = inf.slice(0, 4); const tot = top.reduce((a, x) => a + x[1], 0) || 1; for (let k = 0; k < 4; k++) { si.setComponent(i, k, top[k] ? top[k][0] : 0); sw.setComponent(i, k, top[k] ? top[k][1] / tot : 0); } } }
      if (any) { si.needsUpdate = true; sw.needsUpdate = true; m.bind(new THREE.Skeleton(bones, inv), m.bindMatrix); } });
    // ld15: elbow helper bones (volume preservation). Plain linear skinning collapses the elbow when it bends hard: the skin around the
    // joint is averaged between the upper-arm and forearm transforms and caves in / balloons into a lump. A helper bone at the elbow,
    // child of the upper arm, turns by half the elbow bend; the skin within ~7 cm of the joint is partly moved onto it (cosine falloff),
    // so the crease and the point of the elbow follow an arc instead of a straight chord.
    this.elb = {};
    for (const sd of ['L', 'R']) { const ua = B['upper_arm' + sd], fa = B['forearm' + sd]; if (!ua || !fa || fa.parent !== ua) continue; const b = new THREE.Bone(); b.name = 'elb_' + sd; b.position.copy(fa.position); b.quaternion.copy(fa.quaternion); ua.add(b); this.elb[sd] = b; }
    o.updateMatrixWorld(true);
    o.traverse((m) => { if (!m.isSkinnedMesh) return; const sk = m.skeleton; const bones = sk.bones.slice(), inv = sk.boneInverses.map((x) => x.clone()); const geo = m.geometry, P = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = P.count; let any = false;
      for (const sd of ['L', 'R']) { const hb = this.elb[sd]; if (!hb) continue; const iu = bones.indexOf(B['upper_arm' + sd]), ifa = bones.indexOf(B['forearm' + sd]); if (iu < 0 || ifa < 0) continue; bones.push(hb); inv.push(sk.boneInverses[ifa].clone()); const ih = bones.length - 1;
        const fam = new Set([iu, ifa]); for (const tb of this.twB[sd] || []) { const k2 = bones.indexOf(tb); if (k2 >= 0) fam.add(k2); }
        const Sb = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[iu].clone().invert()), Eb = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[ifa].clone().invert()), Hb = this.E[sd].position.clone().applyMatrix4(sk.boneInverses[ifa].clone().invert());
        const uD = Eb.clone().sub(Sb).normalize(), fD = Hb.clone().sub(Eb).normalize(), R = 0.27 * Sb.distanceTo(Eb); const v = new THREE.Vector3();
        for (let i = 0; i < n; i++) { let wf = 0; for (let k = 0; k < 4; k++) if (fam.has(si.getComponent(i, k))) wf += sw.getComponent(i, k); if (wf < 0.02) continue;
          v.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix).sub(Eb); const xu = v.dot(uD), xs = xu < 0 ? xu : v.dot(fD); if (Math.abs(xs) >= R) continue; const pk = 0.75 * 0.5 * (1 + Math.cos(Math.PI * xs / R)); if (pk < 0.01) continue; any = true;
          const inf = []; for (let k = 0; k < 4; k++) { const id = si.getComponent(i, k), w = sw.getComponent(i, k); if (w <= 0) continue; inf.push([id, fam.has(id) ? w * (1 - pk) : w]); } inf.push([ih, wf * pk]);
          inf.sort((a, b) => b[1] - a[1]); const top = inf.slice(0, 4); const tot = top.reduce((a, x) => a + x[1], 0) || 1; for (let k = 0; k < 4; k++) { si.setComponent(i, k, top[k] ? top[k][0] : 0); sw.setComponent(i, k, top[k] ? top[k][1] / tot : 0); } } }
      if (any) { si.needsUpdate = true; sw.needsUpdate = true; m.bind(new THREE.Skeleton(bones, inv), m.bindMatrix); } });
    this.chain = ['clavicleL', 'clavicleR', 'deltoidL', 'deltoidR', 'upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'].map((x) => B[x]).filter(Boolean);
  }
  solve(gr) { const U = gr.userData, B = this.B; if (!U.rh || !U.lh) return; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain); this.liveShoulders(); { const sh = this.shoulderIn || 0, so = this.shOff; for (const s2 of ['R', 'L']) { const u2 = B['upper_arm' + s2]; if (u2 && u2.userData.rp) { u2.position.copy(u2.userData.rp); u2.updateMatrixWorld(true); } } if (sh || so) { const vs = this.o.parent; for (const s of ['R', 'L']) { const ua = B['upper_arm' + s]; if (!ua) continue; if (!ua.userData.rp) ua.userData.rp = ua.position.clone(); ua.position.copy(ua.userData.rp); ua.updateMatrixWorld(true); const pw = ua.getWorldPosition(new THREE.Vector3()); const lc = vs.worldToLocal(pw.clone()); lc.x -= Math.sign(lc.x) * sh; const o3 = so && so[s]; if (o3) { lc.x += o3[0]; lc.y += o3[1]; lc.z += o3[2]; } const nw = vs.localToWorld(lc); ua.position.add(ua.parent.worldToLocal(nw).sub(ua.parent.worldToLocal(pw.clone()))); ua.updateMatrixWorld(true); } } }
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const W = (v) => v.clone().applyQuaternion(gq).normalize(); const WP = (o) => o.getWorldPosition(new THREE.Vector3());
    const LF = THREE.MathUtils.degToRad(65), LD = THREE.MathUtils.degToRad(this.LDdeg || 30); this.wrist = this.wrist || {};
    // wrist angles measured on the real bones: forearm line vs hand line (wrist -> middle knuckle), split into flexion/extension and radial/ulnar deviation
    const angs = (fd, hd, nW) => { const rad = new THREE.Vector3().crossVectors(nW, hd).normalize(); return { flex: Math.atan2(fd.dot(nW), fd.dot(hd)), dev: Math.atan2(fd.dot(rad), fd.dot(hd)) }; };
    const over = (a) => Math.hypot(a.flex / LF, a.dev / LD); // >1 = past the human limit (+-65deg flex/ext, +-30deg deviation)
    for (const s of ['R', 'L']) { const T = s === 'R' ? U.rh : U.lh; const ud = T.userData; const palm = T.getWorldPosition(new THREE.Vector3()); let f = W(ud.f), t = W(ud.t); const h = B['hand' + s]; if (!h) continue;
      const ua = B['upper_arm' + s], fa = B['forearm' + s], end = this.E[s], mid = B['f_middle01' + s];
      this.twRef = this.twRef || {}; if (!this.twRef[s]) { h.updateMatrixWorld(true); this.twRef[s] = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()).invert()); }
      const wrist = wristFor(h, palm, f, t);
      const place = (pole) => { this.ik(s, ua, fa, end, wrist, pole); end.updateMatrixWorld(true); const ew = WP(end); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(ew)); h.updateMatrixWorld(true); orientHand(h, f, t); curl(B, s, ud.curl || {}); };
      const measure = () => { h.updateMatrixWorld(true); const hp = WP(h); const hd = WP(mid).sub(hp).normalize(); const nW = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())); nW.addScaledVector(hd, -nW.dot(hd)).normalize(); const fd = hp.clone().sub(WP(fa)).normalize(); return { hd, nW, fd }; };
      const pref = W(ud.pole || (s === 'R' ? new THREE.Vector3(0.6, -0.8, 0.2) : new THREE.Vector3(-0.3, -1, 0.1)));
      place(wrist.clone().addScaledVector(pref, 0.5)); let M = measure();
      // pick the elbow (pole) on the reachable circle that keeps the wrist closest to straight, with a mild preference for elbows down/out
      const S = WP(ua), a = S.distanceTo(WP(fa)), b = WP(fa).distanceTo(WP(end)); const dv = wrist.clone().sub(S); const d = Math.min(Math.max(dv.length(), 1e-4), a + b - 1e-4); const u = dv.clone().normalize();
      const x = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x * x)); const p1 = pref.clone().addScaledVector(u, -pref.dot(u)).normalize(), p2 = new THREE.Vector3().crossVectors(u, p1); let best = null;
      for (let i = 0; i < 24; i++) { const th = (i / 24) * Math.PI * 2; const p = p1.clone().multiplyScalar(Math.cos(th)).addScaledVector(p2, Math.sin(th)); const E = S.clone().addScaledVector(u, x).addScaledVector(p, hh);
        const A = angs(wrist.clone().sub(E).normalize(), M.hd, M.nW); const up = Math.max(0, E.y - S.y); const cost = this.supCost(s, S, E, wrist, M.nW) + 4 * Math.pow(Math.max(0, over(A) - 0.95), 2) + 0.5 * (1 - Math.cos(th)) + 10 * up * up / (a * a); if (!best || cost < best.cost) best = { cost, E, th }; }
      if (best.th !== 0) { resetBones([ua, fa]); place(best.E); M = measure(); }
      { // pronation/supination comes from twisting the forearm, not the wrist: roll the forearm about its own axis to match the hand
        const rW = this.twRef[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion())); const ax = M.fd; const r1 = rW.addScaledVector(ax, -rW.dot(ax)).normalize(), n1 = M.nW.clone().addScaledVector(ax, -M.nW.dot(ax)).normalize();
        const tw = Math.atan2(new THREE.Vector3().crossVectors(r1, n1).dot(ax), r1.dot(n1)); this.setTwist(s, Math.abs(tw) > 0.02 ? tw * Math.sign(ax.dot(this.twAxW(s))) : 0); if (Math.abs(tw) > 0.02 && !this.twB[s]) { const qw = new THREE.Quaternion().setFromAxisAngle(ax, tw); const pq = fa.parent.getWorldQuaternion(new THREE.Quaternion()); const wq = fa.getWorldQuaternion(new THREE.Quaternion()); fa.quaternion.copy(pq.invert().multiply(qw.multiply(wq))); fa.updateMatrixWorld(true); } if (Math.abs(tw) > 0.02) { const ew = WP(end); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(ew)); h.updateMatrixWorld(true); orientHand(h, f, t); curl(B, s, ud.curl || {}); M = measure(); } this.twist = this.twist || {}; this.twist[s] = +THREE.MathUtils.radToDeg(tw).toFixed(0); }
      let A = angs(M.fd, M.hd, M.nW); const A0 = A, o0 = over(A);
      if (o0 > 1) { // hard limit: turn the hand back toward the forearm line until it is at the limit
        const ang = M.hd.angleTo(M.fd), lim = ang / o0; const ax = new THREE.Vector3().crossVectors(M.hd, M.fd).normalize(); const q = new THREE.Quaternion().setFromAxisAngle(ax, ang - lim); f = f.clone().applyQuaternion(q); t = t.clone().applyQuaternion(q); orientHand(h, f, t); curl(B, s, ud.curl || {}); M = measure(); A = angs(M.fd, M.hd, M.nW); }
      const dg = (r) => +THREE.MathUtils.radToDeg(r).toFixed(1); this.wrist[s] = { flex: dg(A.flex), dev: dg(A.dev), raw: [dg(A0.flex), dg(A0.dev)], clamped: o0 > 1 };
      // finger aim targets, rejected if they would hyperextend a finger (fingers only flex toward the palm)
      if (ud.aim) for (const kk in ud.aim) { const nm = kk === 'thumb' ? 'thumb' : 'f_' + kk; const b0 = B[nm + '01' + s], b2 = B[nm + '03' + s]; if (!b0 || !b2) continue; const q0 = b0.quaternion.clone(); aimBoneTo(b0, b2, gr.localToWorld(new THREE.Vector3(...ud.aim[kk]))); clampFingers(B, s);
        if (kk !== 'thumb') { const dir = WP(b2).sub(WP(b0)).normalize(); const bend = Math.atan2(dir.dot(M.nW), dir.dot(M.hd)); if (bend < -0.05 || bend > 1.75) { b0.quaternion.copy(q0); b0.updateMatrixWorld(true); } } } } this.updElbow();
  }
// v5: hand-authored grip. The hand (wrist position + rotation) and every finger rotation come straight from the gun's grip data;
  // the arm only places upper arm + forearm so the wrist lands on the authored hand: the elbow is chosen on the reachable circle to keep
  // the wrist inside human limits, and pronation/supination is put into the forearm twist. opt.trig (0..1) blends the trigger finger,
  // opt.supW (0..1) blends the support hand from its grip to the procedural reload target (U.lh), opt.supOff = support hand slide (pump).
  // 2-bone IK, then roll the upper arm about its own axis so the elbow flexes about its rest hinge, and re-aim the forearm (pure hinge bend)
  ik(s, ua, fa, end, target, pole) { const T = twoBoneIK(ua, fa, end, target, pole); const hg = this.hinge && this.hinge[s]; if (!hg) return T; ua.updateMatrixWorld(true);
    const S = ua.getWorldPosition(new THREE.Vector3()), E = fa.getWorldPosition(new THREE.Vector3()); const u = E.clone().sub(S).normalize(); const n1 = new THREE.Vector3().crossVectors(u, T.clone().sub(E)); if (n1.length() < 1e-4) return T; n1.normalize();
    const uq = ua.getWorldQuaternion(new THREE.Quaternion()); const nU = hg.u.clone().applyQuaternion(uq); nU.addScaledVector(u, -nU.dot(u)); n1.addScaledVector(u, -n1.dot(u)); if (nU.length() < 1e-4) return T; nU.normalize(); n1.normalize();
    const ang = Math.atan2(new THREE.Vector3().crossVectors(nU, n1).dot(u), nU.dot(n1)); const pq = ua.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); ua.quaternion.copy(pq.multiply(new THREE.Quaternion().setFromAxisAngle(u, ang).multiply(uq))); ua.updateMatrixWorld(true);
    if (fa.userData.rest) fa.quaternion.copy(fa.userData.rest); aimBoneTo(fa, end, T); fa.updateMatrixWorld(true); return T; }
  // ld15: forearm roll the elbow placement implies. With a true hinge elbow, where the elbow sits decides how far the forearm must
  // pronate/supinate to match the hand: sp = 0 palm toward the biceps (full supination), 90 thumb-up neutral, ~160 full pronation.
  // Elbow positions that would need the forearm rolled past the human range (the arm folding the wrong way) are penalised.
  supAng(s, S, E, Wp, nW) { const ax = Wp.clone().sub(E).normalize(); const n = new THREE.Vector3().crossVectors(E.clone().sub(S), ax); if (n.length() < 1e-4) return null; const ant = n.normalize().cross(ax).normalize(); const pl = nW.clone().addScaledVector(ax, -nW.dot(ax)).normalize();
    const sg = THREE.MathUtils.radToDeg(Math.atan2(new THREE.Vector3().crossVectors(ant, pl).dot(ax), ant.dot(pl))); return s === 'L' ? sg : -sg; }
  supCost(s, S, E, Wp, nW) { const sp = this.supAng(s, S, E, Wp, nW); if (sp == null) return 0; const out = Math.max(0, 15 - sp) + Math.max(0, sp - 150); return (out / 20) * (out / 20); }
  updElbow() { if (!this.elb) return; for (const s in this.elb) { const fa = this.B['forearm' + s], hb = this.elb[s]; hb.quaternion.copy(fa.userData.rest || fa.quaternion).slerp(fa.quaternion, 0.5); hb.updateMatrixWorld(true); } }
  twAxW(s) { const fa = this.B['forearm' + s]; return this.twAx[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion())); }
  setTwist(s, tw) { const tl = this.twB && this.twB[s]; if (!tl) return; for (const b of tl) { b.quaternion.setFromAxisAngle(this.twAx[s], tw / 3); } tl[0].updateMatrixWorld(true); }
  solveGrip(gr, G, opt = {}) { const U = gr.userData, B = this.B; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain); this.liveShoulders();
    { const sh = this.shoulderIn || 0, so = this.shOff; for (const s2 of ['R', 'L']) { const u2 = B['upper_arm' + s2]; if (u2 && u2.userData.rp) { u2.position.copy(u2.userData.rp); u2.updateMatrixWorld(true); } } if (sh || so) { const vs = this.o.parent; for (const s of ['R', 'L']) { const ua = B['upper_arm' + s]; if (!ua) continue; if (!ua.userData.rp) ua.userData.rp = ua.position.clone(); ua.position.copy(ua.userData.rp); ua.updateMatrixWorld(true); const pw = ua.getWorldPosition(new THREE.Vector3()); const lc = vs.worldToLocal(pw.clone()); lc.x -= Math.sign(lc.x) * sh; const o3 = so && so[s]; if (o3) { lc.x += o3[0]; lc.y += o3[1]; lc.z += o3[2]; } const nw = vs.localToWorld(lc); ua.position.add(ua.parent.worldToLocal(nw).sub(ua.parent.worldToLocal(pw.clone()))); ua.updateMatrixWorld(true); } } }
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
      const bcI = window.VCAM && VCAM.W && VCAM.W.bc; const poleQ = (bcI && bcI.preInspQ && bcI.inspAmt > 0.001) ? gq.clone().slerp((gr.parent ? gr.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion()).multiply(bcI.preInspQ), Math.min(1, bcI.inspAmt)) : gq; /* r23 v2: during an inspect the elbow pole follows the pre-inspect gun frame (body space), so elbows stay down/out instead of rolling with the weapon */
      const pref = new THREE.Vector3(...(g.pole || (s === 'R' ? [0.6, -0.8, 0.2] : [-0.3, -1, 0.1]))).applyQuaternion(poleQ).normalize();
      const x = (a * a - b * b + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a * a - x * x)); const p1 = pref.clone().addScaledVector(u, -pref.dot(u)).normalize(), p2 = new THREE.Vector3().crossVectors(u, p1); let best = null;
      for (let i = 0; i < 36; i++) { const th = (i / 36) * Math.PI * 2; const pp = p1.clone().multiplyScalar(Math.cos(th)).addScaledVector(p2, Math.sin(th)); const E = S.clone().addScaledVector(u, x).addScaledVector(pp, hh);
        const A2 = angs(pos.clone().sub(E).normalize(), hd, nW); const up = Math.max(0, E.y - S.y); const cost = this.supCost(s, S, E, pos, nW) + 4 * Math.pow(Math.max(0, over(A2) - 0.9), 2) + 400 * Math.pow(Math.max(0, over(A2) - 0.97), 2) + (g.poleW || 0.35) * (1 - Math.cos(th)) + 10 * up * up / (a * a); if (!best || cost < best.cost) best = { cost, E }; }
      this.ik(s, ua, fa, end, pos, best.E); fa.updateMatrixWorld(true);
      { const fd = pos.clone().sub(WP(fa)).normalize(); const rW = this.twRef[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion())); const r1 = rW.addScaledVector(fd, -rW.dot(fd)).normalize(), n1 = nW.clone().addScaledVector(fd, -nW.dot(fd)).normalize();
        const tw = Math.atan2(new THREE.Vector3().crossVectors(r1, n1).dot(fd), r1.dot(n1)); if (this.twB[s]) this.setTwist(s, tw * Math.sign(fd.dot(this.twAxW(s)))); else { const qw = new THREE.Quaternion().setFromAxisAngle(fd, tw); const pq = fa.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); const wq = fa.getWorldQuaternion(new THREE.Quaternion()); fa.quaternion.copy(pq.multiply(qw.multiply(wq))); fa.updateMatrixWorld(true); } this.twist = this.twist || {}; this.twist[s] = +THREE.MathUtils.radToDeg(tw).toFixed(0); }
      end.updateMatrixWorld(true); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(WP(end))); const hp = h.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); h.quaternion.copy(hp.multiply(quat)); h.updateMatrixWorld(true);
        // wrist-limit step: if the authored hand would bend the wrist past the human limit for this arm, turn the hand back toward the
        // forearm line just enough to sit on the limit, pivoting about the palm centre so the palm stays on the gun, then re-solve the arm.
        const fd2 = pos.clone().sub(WP(fa)).normalize(); const Ax = angs(fd2, hd, nW), ov = over(Ax); if (ov <= 1.0) break;
        const ang = hd.angleTo(fd2), lim = ang / ov; const ax = new THREE.Vector3().crossVectors(hd, fd2).normalize(); const qc = new THREE.Quaternion().setFromAxisAngle(ax, (ang - lim) * 1.03);
        const palmW = pos.clone().add(h.userData.palm.clone().applyQuaternion(quat)); quat = qc.multiply(quat); pos = palmW.sub(h.userData.palm.clone().applyQuaternion(quat)); this.limFix[s] = +(THREE.MathUtils.radToDeg(ang - lim)).toFixed(1);
        hd = h.userData.f.clone().applyQuaternion(quat).normalize(); nW = h.userData.palmar.clone().applyQuaternion(quat); nW.addScaledVector(hd, -nW.dot(hd)).normalize(); }
      for (const n in fq) { const bb = B[n.replace(/\./g, '')]; if (bb) bb.quaternion.copy(fq[n]); } h.updateMatrixWorld(true);
      const A3 = angs(pos.clone().sub(WP(fa)).normalize(), hd, nW); const dg = (r) => +THREE.MathUtils.radToDeg(r).toFixed(1); this.wrist[s] = { flex: dg(A3.flex), dev: dg(A3.dev), over: +over(A3).toFixed(2), gap: +(WP(end).distanceTo(pos) * 1000).toFixed(1) }; } this.updElbow();
  }

  // r22: living shoulders. The arms are IK-solved onto the gun, so a small clavicle lift/roll with the breath and a faint
  // adrenaline tremor changes the shoulder/elbow line without moving the hands off the grips. Called right after resetBones,
  // so it never accumulates; the knife-grab guard() pose is untouched.
  liveShoulders() { const B = this.B, W = window.VCAM && VCAM.W; const t = (W && W.lv && W.lv.ph) || 0; const adr = (W && W.lv && W.lv.adr) || 0;
    const br = Math.sin(t - 0.3); let any = false;
    for (const s of ['R', 'L']) { const cl = B['clavicle' + s]; if (!cl) continue; const sg = s === 'R' ? 1 : -1;
      const trem = adr * 0.004 * Math.sin(performance.now() * 0.031 + sg);
      cl.rotateZ(sg * (0.012 * br + trem)); cl.rotateX(-0.006 * br); any = true; }
    if (any) this.o.updateMatrixWorld(true); }
  // r20 grab: defensive arms during the knife struggle. Targets are in viewmodel space (camera-local, scaled for the vm FOV).
  // Each hand: palm target, finger direction f, knuckle line t (pinky->index), elbow pole.
  guard(Hd) { const B = this.B, o = this.o;
    if (!this._g0) { this._g0 = { pos: o.position.clone(), scale: o.scale.clone(), quat: o.quaternion.clone() }; }
    o.position.copy(this._g0.pos); o.scale.copy(this._g0.scale); o.quaternion.copy(this._g0.quat);
    for (const s2 of ['R', 'L']) for (const nm of ['upper_arm', 'forearm']) { const b = B[nm + s2]; if (b) b.userData.len = undefined; } /* twoBoneIK caches bone lengths: re-measure at the current scale */
    if (Hd.off) o.position.add(Hd.off);
    if (Hd.s) o.scale.multiplyScalar(Hd.s);
    o.updateMatrixWorld(true); resetBones(this.chain);
    for (const s2 of ['R', 'L']) { const u2 = B['upper_arm' + s2]; if (u2 && u2.userData.rp) u2.position.copy(u2.userData.rp); }
    for (const s2 of ['R', 'L']) for (const nm of ['clavicle', 'deltoid']) { const b = B[nm + s2]; if (b && b.userData.rest) b.quaternion.copy(b.userData.rest); }
    o.updateMatrixWorld(true);
    this.twRef = this.twRef || {};
    const WP = (b) => b.getWorldPosition(new THREE.Vector3());
    for (const s of ['R', 'L']) { const H = Hd[s]; if (!H) continue; const h = B['hand' + s], ua = B['upper_arm' + s], fa = B['forearm' + s], end = this.E[s]; if (!h || !ua || !fa || !end) continue;
      if (!this.twRef[s]) { h.updateMatrixWorld(true); this.twRef[s] = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()).invert()); }
      const wrist = wristFor(h, H.palm, H.f, H.t);
      if (Hd.s) wrist.sub(H.palm).multiplyScalar(o.scale.x / (this._g0.scale.x || 1)).add(H.palm);
      this.ik(s, ua, fa, end, wrist, H.pole); end.updateMatrixWorld(true);
      h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(WP(end))); h.updateMatrixWorld(true);
      orientHand(h, H.f, H.t);
      { fa.updateMatrixWorld(true); const fd = WP(end).sub(WP(fa)).normalize();
        const nW = h.userData.palmar.clone().applyQuaternion(h.getWorldQuaternion(new THREE.Quaternion()));
        nW.addScaledVector(fd, -nW.dot(fd)).normalize();
        const rW = this.twRef[s].clone().applyQuaternion(fa.getWorldQuaternion(new THREE.Quaternion()));
        const r1 = rW.addScaledVector(fd, -rW.dot(fd)).normalize();
        const tw = Math.atan2(new THREE.Vector3().crossVectors(r1, nW).dot(fd), r1.dot(nW));
        if (this.twB && this.twB[s]) this.setTwist(s, tw * Math.sign(fd.dot(this.twAxW(s))));
        else { const qw = new THREE.Quaternion().setFromAxisAngle(fd, tw); const pq = fa.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); const wq = fa.getWorldQuaternion(new THREE.Quaternion()); fa.quaternion.copy(pq.multiply(qw.multiply(wq))); fa.updateMatrixWorld(true); }
        end.updateMatrixWorld(true); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(WP(end))); h.updateMatrixWorld(true); orientHand(h, H.f, H.t); }
      curl(B, s, H.curl); h.updateMatrixWorld(true); }
    this.updElbow(); o.updateMatrixWorld(true);
  }
  guardEnd() { if (!this._g0) return; const B = this.B, o = this.o; o.position.copy(this._g0.pos); o.scale.copy(this._g0.scale); o.quaternion.copy(this._g0.quat); this._g0 = null;
    for (const s2 of ['R', 'L']) { for (const nm of ['upper_arm', 'forearm']) { const b = B[nm + s2]; if (b) b.userData.len = undefined; } if (this.twB && this.twB[s2]) this.setTwist(s2, 0); }
    resetBones(this.chain); this.updElbow(); o.updateMatrixWorld(true); }
}
