import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A } from './state.js';
import { bonesOf, saveRest, resetBones, twoBoneIK, measureHand, orientHand, curl, wristFor, aimBoneTo } from './fparms.js';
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
    measureHand(B, 'L'); measureHand(B, 'R'); this.E = {}; o.traverse((x) => { const nm = x.name.replace(/\./g, ''); if (nm === 'forearmR_end') this.E.R = x; if (nm === 'forearmL_end') this.E.L = x; });
    this.chain = ['clavicleL', 'clavicleR', 'deltoidL', 'deltoidR', 'upper_armL', 'forearmL', 'handL', 'upper_armR', 'forearmR', 'handR'].map((x) => B[x]).filter(Boolean);
  }
  solve(gr) { const U = gr.userData, B = this.B; if (!U.rh || !U.lh) return; gr.updateMatrixWorld(true); this.o.updateMatrixWorld(true); resetBones(this.chain);
    const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const W = (v) => v.clone().applyQuaternion(gq).normalize();
    for (const s of ['R', 'L']) { const T = s === 'R' ? U.rh : U.lh; const ud = T.userData; const palm = T.getWorldPosition(new THREE.Vector3()); const f = W(ud.f), t = W(ud.t); const h = B['hand' + s]; if (!h) continue;
      const wrist = wristFor(h, palm, f, t); const pole = wrist.clone().add(W(ud.pole || (s === 'R' ? new THREE.Vector3(0.6, -0.8, 0.2) : new THREE.Vector3(-0.3, -1, 0.1))).multiplyScalar(0.5));
      const end = this.E[s]; twoBoneIK(B['upper_arm' + s], B['forearm' + s], end, wrist, pole); end.updateMatrixWorld(true);
      const ew = end.getWorldPosition(new THREE.Vector3()); h.parent.updateMatrixWorld(true); h.position.copy(h.parent.worldToLocal(ew)); h.updateMatrixWorld(true);
      orientHand(h, f, t); curl(B, s, ud.curl || {});
      if (ud.aim) for (const kk in ud.aim) { const nm = kk === 'thumb' ? 'thumb' : 'f_' + kk; const b0 = B[nm + '01' + s], b2 = B[nm + '03' + s]; if (b0 && b2) aimBoneTo(b0, b2, gr.localToWorld(new THREE.Vector3(...ud.aim[kk]))); } }
  }
}
