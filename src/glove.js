import * as THREE from 'three';
// Seamless procedural tactical glove + gauntlet cuff, skinned to the operator rig's own hand/finger bones.
// One continuous SkinnedMesh per rig: lofted palm, tapered finger/thumb tubes with smooth joint-blended
// skin weights (no segment seams when fingers curl), knuckle padding, velcro wrist strap and a cuff that
// covers the sleeve hem. Built in the rig mesh's bind space from the skeleton's inverse bind matrices.
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function buildGloves(rigRoot, gloveHex) {
  let src = null; rigRoot.traverse((m) => { if (m.isSkinnedMesh && !src) src = m; }); if (!src) return null;
  const sk = src.skeleton, bones = sk.bones, idx = {}; bones.forEach((b, i) => { idx[b.name.replace(/^DEF-/, '').replace(/\./g, '')] = i; });
  const bindInv = src.bindMatrix.clone().invert();
  const J = (n) => { const i = idx[n]; if (i === undefined) return null; return new THREE.Vector3().setFromMatrixPosition(bindInv.clone().multiply(sk.boneInverses[i].clone().invert())); };
  const P = [], C = [], SI = [], SW = [], I = []; const g = new THREE.Color(gloveHex);
  const pad = g.clone().multiplyScalar(1.7).add(new THREE.Color(0x0a0a0a)), strap = g.clone().multiplyScalar(1.35).add(new THREE.Color(0x050505)), palmC = g.clone().multiplyScalar(0.8);
  const vert = (p, col, bi, bw) => { P.push(p.x, p.y, p.z); C.push(col.r, col.g, col.b); SI.push(bi[0] ?? 0, bi[1] ?? 0, bi[2] ?? 0, bi[3] ?? 0); SW.push(bw[0] ?? 0, bw[1] ?? 0, bw[2] ?? 0, bw[3] ?? 0); return P.length / 3 - 1; };
  const grid = (rows, M) => { for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < M; k++) { const a = rows[r][k], b = rows[r][(k + 1) % M], c = rows[r + 1][k], d = rows[r + 1][(k + 1) % M]; I.push(a, c, b, b, c, d); } };
  const fan = (ring, tip, flip) => { const M = ring.length; for (let k = 0; k < M; k++) { const a = ring[k], b = ring[(k + 1) % M]; if (flip) I.push(a, b, tip); else I.push(a, tip, b); } };
  const info = {};
  for (const s of ['L', 'R']) {
    const H = J('hand' + s), mid = J('f_middle01' + s), ix = J('f_index01' + s), pk = J('f_pinky01' + s); if (!H || !mid || !ix || !pk) continue;
    const hw = ix.distanceTo(pk); const f = mid.clone().sub(H).normalize(); const t = ix.clone().sub(pk); t.addScaledVector(f, -t.dot(f)).normalize();
    const palmar = new THREE.Vector3().crossVectors(f, t).multiplyScalar(s === 'R' ? -1 : 1); const tt = new THREE.Vector3().crossVectors(palmar, f).normalize(); // tt ~ t, orthonormal with palmar,f
    const iH = idx['hand' + s], iF = idx['forearm' + s] ?? iH; const L = mid.clone().sub(H).dot(f); info[s] = { hw, L };
    // sleeve extent at the wrist (for cuff size): measure source vertices near the wrist
    const pos = src.geometry.attributes.position, swA = src.geometry.attributes.skinWeight, siA = src.geometry.attributes.skinIndex; let ex = 0.3 * hw, ey = 0.2 * hw; const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { tmp.fromBufferAttribute(pos, i).sub(H); const along = tmp.dot(f); if (along > -0.6 * L && along < 0.05 * L) { let wf = 0; for (let k = 0; k < 4; k++) if (siA.getComponent(i, k) === iF || siA.getComponent(i, k) === iH) wf += swA.getComponent(i, k); if (wf > 0.5) { const a = Math.abs(tmp.dot(tt)), b = Math.abs(tmp.dot(palmar)); if (a < 0.9 * hw && b < 0.9 * hw) { ex = Math.max(ex, a); ey = Math.max(ey, b); } } } }
    const kc = ix.clone().add(pk).multiplyScalar(0.5); const fingerIdx = ['f_index', 'f_middle', 'f_ring', 'f_pinky'].map((n) => idx[n + '01' + s]);
    // ---- palm loft (superellipse sections) ----
    const M = 18, rows = []; const NS = 14; const sx = (u) => { const c = Math.cos(u); return Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.2); }, sy = (u) => { const c = Math.sin(u); return Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.2); };
    for (let j = 0; j <= NS; j++) { const u = -0.12 + (1.02 + 0.12) * j / NS; const cen = H.clone().lerp(kc, Math.max(0, Math.min(1, u))).addScaledVector(f, Math.max(0, u - 1) * L).addScaledVector(palmar, 0.04 * hw * Math.sin(Math.PI * Math.min(1, Math.max(0, u))));
      const a = (0.52 + 0.22 * sm(0.0, 0.75, u)) * hw, b = (0.25 + 0.04 * Math.sin(Math.PI * Math.min(1, Math.max(0, u)))) * hw; const ring = [];
      for (let k = 0; k < M; k++) { const ang = (k / M) * Math.PI * 2; let x = a * sx(ang), y = b * sy(ang); let col = y > 0 ? palmC : g;
        if (y < 0 && u > 0.74) { y -= 0.045 * hw * sm(0.74, 0.86, u) * (1 - sm(0.97, 1.02, u)) * Math.abs(sy(ang)); if (u > 0.76 && u < 1.0 && Math.abs(x) < 0.68 * hw) col = pad; }
        if (y > 0 && x * (s === 'R' ? 1 : 1) > 0.1 * hw && u > 0.05 && u < 0.62) y += 0.06 * hw * Math.sin(Math.PI * (u - 0.05) / 0.57) * sm(0.1, 0.4, x / hw); // thenar pad
        const p = cen.clone().addScaledVector(tt, x).addScaledVector(palmar, y);
        // weights: hand, blending at the knuckle row into the nearest finger base so knuckles bend smoothly
        const kb = sm(0.82, 1.02, u) * 0.55; const fi = Math.min(3, Math.max(0, Math.round((0.5 * hw - x) / hw * 3))); const bi = [iH, fingerIdx[fi] ?? iH, iF, 0]; const bw = [1 - kb, kb, 0, 0]; if (u < 0.02) { const fw = sm(0.02, -0.12, u) * 0.35; bw[0] -= fw; bw[2] = fw; }
        ring.push(vert(p, col, bi, bw)); }
      rows.push(ring); }
    grid(rows, M); fan(rows[rows.length - 1], vert(kc.clone().addScaledVector(f, 0.12 * L), g, [iH, fingerIdx[1], 0, 0], [0.5, 0.5, 0, 0]), false);
    // ---- fingers + thumb ----
    const FR = { f_index: [0.165, 0.14], f_middle: [0.17, 0.145], f_ring: [0.16, 0.135], f_pinky: [0.14, 0.118], thumb: [0.2, 0.15] };
    for (const fn in FR) { const js = [1, 2, 3].map((k) => J(fn + '0' + k + s)), bi = [1, 2, 3].map((k) => idx[fn + '0' + k + s]); if (js.some((x) => !x)) continue;
      const tip = js[2].clone().add(js[2].clone().sub(js[1]).multiplyScalar(0.92)); const r0 = FR[fn][0] * hw, r1 = FR[fn][1] * hw;
      const back = fn === 'thumb' ? 0.2 : 0.9; const start = js[0].clone().sub(js[1].clone().sub(js[0]).normalize().multiplyScalar(r0 * back));
      const pts = [start, js[0], js[1], js[2], tip]; const acc = [0]; for (let k = 1; k < pts.length; k++) acc.push(acc[k - 1] + pts[k].distanceTo(pts[k - 1])); const tot = acc[acc.length - 1];
      const at = (a) => { let k = 1; while (k < pts.length - 1 && acc[k] < a) k++; const u = (a - acc[k - 1]) / Math.max(1e-9, acc[k] - acc[k - 1]); return { p: pts[k - 1].clone().lerp(pts[k], u), d: pts[k].clone().sub(pts[k - 1]).normalize() }; };
      const N = Math.max(12, Math.round(tot / (r1 * 0.3))), MR = 12, rows2 = []; const bw0 = r0 * 0.45;
      const weights = (a) => { const s0 = fn === 'thumb' ? sm(acc[1] - r0 * 0.2, acc[1] + r0 * 0.9, a) : sm(acc[1] - bw0, acc[1] + bw0, a), s1 = sm(acc[2] - bw0, acc[2] + bw0, a), s2 = sm(acc[3] - bw0 * 0.9, acc[3] + bw0 * 0.9, a); return [1 - s0, s0 - s1, s1 - s2, s2]; };
      const tipA = tot - r1 * 0.95; let lastRing = null, lastC = null, lastD = null, lastR = 0;
      for (let j = 0; j <= N; j++) { const a = tipA * j / N; const { p, d } = at(a); const rr = r0 + (r1 - r0) * (a / tot); const swell = 1 + 0.06 * (Math.exp(-((a - acc[2]) ** 2) / (r1 * r1 * 0.5)) + Math.exp(-((a - acc[3]) ** 2) / (r1 * r1 * 0.5)));
        const n1 = palmar.clone().addScaledVector(d, -palmar.dot(d)).normalize(), n2 = new THREE.Vector3().crossVectors(d, n1); const ring = []; const w = weights(a);
        for (let k = 0; k < MR; k++) { const ang = (k / MR) * Math.PI * 2; const q = p.clone().addScaledVector(n1, Math.cos(ang) * rr * swell * 0.9).addScaledVector(n2, Math.sin(ang) * rr * swell); const dorsal = Math.cos(ang) < -0.55; const col = dorsal && fn !== 'thumb' && Math.abs(a - acc[2]) < r1 * 0.9 ? pad : (Math.cos(ang) > 0.3 ? palmC : g); ring.push(vert(q, col, [iH, ...bi], w)); }
        rows2.push(ring); lastC = p; lastD = d; lastR = rr; }
      // rounded tip cap
      for (let j = 1; j <= 4; j++) { const ph = (j / 5) * Math.PI / 2; const p = lastC.clone().addScaledVector(lastD, Math.sin(ph) * lastR * 0.95); const n1 = palmar.clone().addScaledVector(lastD, -palmar.dot(lastD)).normalize(), n2 = new THREE.Vector3().crossVectors(lastD, n1); const ring = []; const rr = lastR * Math.cos(ph);
        for (let k = 0; k < MR; k++) { const ang = (k / MR) * Math.PI * 2; ring.push(vert(p.clone().addScaledVector(n1, Math.cos(ang) * rr * 0.9).addScaledVector(n2, Math.sin(ang) * rr), g, [iH, ...bi], [0, 0, 0, 1])); } rows2.push(ring); }
      grid(rows2, MR); fan(rows2[rows2.length - 1], vert(lastC.clone().addScaledVector(lastD, lastR * 0.95), g, [iH, ...bi], [0, 0, 0, 1]), false); fan(rows2[0], vert(start.clone(), g, [iH, ...bi], [1, 0, 0, 0]), true); }
    // ---- gauntlet cuff + velcro strap ----
    const cr = [0.5 * hw, 0.34 * hw]; const CM = 20, crow = [];
    for (let j = 0; j <= 10; j++) { const u = -0.36 + 0.46 * j / 10; const cen = H.clone().addScaledVector(f, u * L); const flare = 1 - 0.14 * sm(-0.26, -0.36, u) - 0.06 * sm(-0.05, 0.1, u); const band = (u > -0.3 && u < -0.12) ? 1.06 : 1.0; const col = band > 1 ? strap : g; const ring = [];
      const hb = sm(-0.2, 0.05, u); for (let k = 0; k < CM; k++) { const ang = (k / CM) * Math.PI * 2; const fold = 1 + 0.025 * Math.sin(ang * 5 + u * 9); const p = cen.clone().addScaledVector(tt, Math.cos(ang) * cr[0] * flare * band * fold).addScaledVector(palmar, Math.sin(ang) * cr[1] * flare * band * fold); ring.push(vert(p, col, [iH, iF, 0, 0], [1, 0, 0, 0])); }
      crow.push(ring); }
    grid(crow, CM); fan(crow[0], vert(H.clone().addScaledVector(f, -0.39 * L), g, [iH, 0, 0, 0], [1, 0, 0, 0]), true); // closed rolled hem; distal end inside palm loft
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.7, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nfloat hh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float w1 = vn(vObjP*1400.0), w2 = vn(vObjP*380.0+3.0); normal = normalize(normal + vec3((w1-0.5)*0.22, (w2-0.5)*0.16, 0.0)); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.8 + 0.35*vn(vObjP*520.0);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.9 + 0.2*vn(vObjP*900.0);'); };
  mat.customProgramCacheKey = () => 'glove';
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'gloves'; mesh.frustumCulled = false; src.parent.add(mesh); mesh.position.copy(src.position); mesh.quaternion.copy(src.quaternion); mesh.scale.copy(src.scale); mesh.bind(sk, src.bindMatrix.clone());
  return { mesh, info };
}
