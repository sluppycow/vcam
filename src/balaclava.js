import * as THREE from 'three';
// Tactical balaclava for the Customize operator: a skinned knit shell grown off the Body mesh's own head + neck skin
// (same skeleton, same weights, so it follows every animation). Built once, in head space:
//  - start 2.2 mm out along the skin normal (knit thickness), ears folded flat against the skull like real fabric does,
//  - relax it so it bridges hollows (philtrum, lips, under the nose, behind the ears, chin-to-neck) but never sinks below skin + 2.2 mm,
//  - one eye port (single wide opening, rounded rectangle): the shell dives under the skin at the port edge, so the edge is a
//    thick folded hem with no gap or floating rim,
//  - at the bottom it dives under the shirt collar (tucked in).
// The covered skin is discarded in the preview body shader with the same cut fields, so no ear, nose or stubble can poke through.
// Fabric: matte knit, object-space jersey loops + fibre noise in colour and normal, a folded rib hem round the port,
// back seam, a few soft folds at the front of the neck, and a little fuzz on the silhouette. One material, no textures.
export const BALA = { on: { value: 1 }, rb: { value: new Array(72).fill(0) }, bc: { value: new THREE.Vector3() }, toH: { value: new THREE.Matrix4() } }; // preview-body uniforms: the same cut fields the shell is built from
const T = 0.0022;
const PORT = { cy: 0.1035, ax: 0.066, ay: 0.019, e: 3.2 };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function portD(p) { // super-ellipse distance in head space, front of the face only (1 = port edge)
  if (p.z < 0.035) return 9; const zx = Math.abs(p.x) / PORT.ax, zy = Math.abs(p.y - PORT.cy) / PORT.ay; return Math.pow(Math.pow(zx, PORT.e) + Math.pow(zy, PORT.e), 1 / PORT.e); }
export function buildBalaclava(rig, B) {
  let body = null; rig.traverse((m) => { if (m.isSkinnedMesh && m.name === 'Body') body = m; }); if (!body || !B.head) return null;
  rig.updateMatrixWorld(true); body.geometry = body.geometry.clone(); const g = body.geometry; const P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = P.count;
  const bones = body.skeleton.bones, hI = bones.findIndex((b) => /head/.test(b.name)); const toH = new THREE.Matrix4().multiplyMatrices(body.skeleton.boneInverses[hI], body.bindMatrix), fromH = toH.clone().invert();
  const v = new THREE.Vector3(); const hp = [], ry = new Float32Array(n), wk = new Float32Array(n), rx = new Float32Array(n), rz = new Float32Array(n);
  for (let i = 0; i < n; i++) { let w = 0; for (let k = 0; k < 4; k++) if (/head|neck/.test(bones[si.getComponent(i, k)].name)) w += sw.getComponent(i, k); wk[i] = w; body.getVertexPosition(i, v); rig.worldToLocal(body.localToWorld(v)); ry[i] = v.y; rx[i] = v.x; rz[i] = v.z; hp.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(toH)); }
  const armW = new Float32Array(n); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (/upper_arm|forearm|hand/.test(bones[si.getComponent(i, k)].name)) armW[i] += sw.getComponent(i, k);
  const inR = (i) => ry[i] > 1.45 && armW[i] < 0.4;
  // weld (uv seams split the skin) and keep the triangles fully inside the region, minus the middle of the eye port
  const key = new Map(), wid = new Int32Array(n).fill(-1), rep = []; for (let i = 0; i < n; i++) { if (!inR(i)) continue; const k = Math.round(hp[i].x * 1e4) + ',' + Math.round(hp[i].y * 1e4) + ',' + Math.round(hp[i].z * 1e4); let w = key.get(k); if (w === undefined) { w = rep.length; key.set(k, w); rep.push(i); } wid[i] = w; }
  const ix = g.index; const base = rep.map((i) => hp[i].clone()), src = rep.slice(), D = base.map((p) => portD(p)), cut = [];
  // clean eye-port cut: split every triangle the port edge (D = 1) runs through, the crossing point refined on the true super-ellipse
  // collar line = where the preview body's skin paint hands over to the shirt (same weights/heights as uniformRig's aSkin)
  // collar line: a clean neckline just below every vertex the preview body paints as skin (its aSkin: neck weights + height),
  // i.e. a horizontal cut at 1.483 m and a smooth per-angle radius round the neck axis; below/outside it the shirt shows
  const fcol = (i) => sstep(0.4, 0.75, wk[i]) * sstep(1.486, 1.497, ry[i]);
  let oy = 0, on = 0; for (let i = 0; i < n; i++) if (wk[i] > 0.6 && ry[i] > 1.47 && ry[i] < 1.53) { oy += ry[i] - P.getY(i); on++; } oy /= on; /* the fields live in the body's bind space (+ the idle-pose height of the neck), so the shader can evaluate them exactly */
  for (let i = 0; i < n; i++) { rx[i] = P.getX(i); rz[i] = P.getZ(i); }
  const by = (i) => P.getY(i) + oy;
  let cx = 0, cz = 0, cn = 0; for (let i = 0; i < n; i++) if (wk[i] > 0.6 && by(i) > 1.49 && by(i) < 1.52) { cx += rx[i]; cz += rz[i]; cn++; } cx /= cn; cz /= cn;
  // bottom hem: one smooth ring round the base of the neck. For every angle walk down the neck until the skin flares 10 mm past the
  // neck radius (where it turns into the trapezius / collarbone) - that height, smoothed round the ring, is where the knit stops
  const bandT = []; for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if (armW[a] > 0.4 || armW[b] > 0.4 || armW[c] > 0.4) continue; const ys = [by(a), by(b), by(c)]; if (Math.max(...ys) < 1.45 || Math.min(...ys) > 1.53) continue; bandT.push([new THREE.Vector3(rx[a], by(a), rz[a]), new THREE.Vector3(rx[b], by(b), rz[b]), new THREE.Vector3(rx[c], by(c), rz[c])]); }
  const ray = new THREE.Ray(), hit = new THREE.Vector3(); const hitR = (th, h) => { ray.origin.set(cx, h, cz); ray.direction.set(Math.sin(th), 0, Math.cos(th)); let best = Infinity; for (const [a, b, c] of bandT) { if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin)); } return best; };
  const NR = 72, thR = (j) => ((j + 0.5) / NR) * 2 * Math.PI - Math.PI, HR = new Float32Array(NR), RR = new Float32Array(NR);
  for (let j = 0; j < NR; j++) { const th = thR(j); const r0 = hitR(th, 1.52); let h = 1.462; for (let y = 1.52; y >= 1.462; y -= 0.002) { const r = hitR(th, y); if (!isFinite(r) || r > r0 + 0.016) { h = y + 0.002; break; } } HR[j] = h; }
  for (let it = 0; it < 30; it++) { const c = HR.slice(); for (let j = 0; j < NR; j++) HR[j] = (c[(j + NR - 1) % NR] + 2 * c[j] + c[(j + 1) % NR]) / 4; }
  for (let j = 0; j < NR; j++) RR[j] = hitR(thR(j), HR[j]); for (let j = 0; j < NR; j++) if (!isFinite(RR[j])) { let l = j, r = j; while (!isFinite(RR[(l + NR) % NR])) l--; while (!isFinite(RR[r % NR])) r++; RR[j] = RR[(l + NR) % NR] + (RR[r % NR] - RR[(l + NR) % NR]) * (j - l) / (r - l); } /* a ray slipping through a mesh seam */ { const R0 = RR.slice(); for (let it = 0; it < 40; it++) { const c = RR.slice(); for (let j = 0; j < NR; j++) RR[j] = Math.max(R0[j] - 0.0008, (c[(j + NR - 1) % NR] + 2 * c[j] + c[(j + 1) % NR]) / 4); } } /* smooth envelope: an even roll with no wobble, never more than 0.8 mm into the skin */
  const ringAt = (A, th) => { const t = ((th + Math.PI) / (2 * Math.PI)) * NR - 0.5; const j0 = ((Math.floor(t) % NR) + NR) % NR, f = t - Math.floor(t); return A[j0] * (1 - f) + A[(j0 + 1) % NR] * f; };
  const fpos = (i) => by(i) - ringAt(HR, Math.atan2(rx[i] - cx, rz[i] - cz));
  for (let k = 0; k < NR; k++) BALA.rb.value[k] = HR[k]; BALA.bc.value.set(cx, cz, oy); BALA.toH.value.copy(toH); /* the body shader cuts the skin on the same ring */
  const FC = src.map((i) => fpos(i) + 0.004); /* the knit runs 4 mm past the ring, under the hem roll */ const DD = D.map((d) => d - 1);
  const ek = new Map(), cutKind = []; const cross = (a, b, kind) => { const k = kind + (a < b ? a + '_' + b : b + '_' + a); let w = ek.get(k); if (w !== undefined) return w; let t; const pa = base[a], pb = base[b];
    if (kind === 'p') { let lo = 0, hi = 1; const ins = DD[a] < 0; for (let it = 0; it < 20; it++) { const m = (lo + hi) / 2; if ((portD(pa.clone().lerp(pb, m)) < 1) === ins) lo = m; else hi = m; } t = (lo + hi) / 2; } else t = FC[a] / (FC[a] - FC[b]);
    w = base.length; base.push(pa.clone().lerp(pb, t)); src.push(t < 0.5 ? src[a] : src[b]); D.push(kind === 'p' ? 1 : portD(base[w])); DD.push(kind === 'p' ? 0 : D[w] - 1); FC.push(kind === 'c' ? 0 : FC[a] + (FC[b] - FC[a]) * t); cut.push(w); cutKind[w] = kind; ek.set(k, w); return w; };
  const hemE = []; let tris = []; for (let t = 0; t < ix.count; t += 3) { const v3 = [wid[ix.getX(t)], wid[ix.getX(t + 1)], wid[ix.getX(t + 2)]]; if (v3.some((x) => x < 0) || v3[0] === v3[1] || v3[1] === v3[2] || v3[0] === v3[2]) continue; tris.push(...v3); }
  const clip = (T0, F, kind) => { const out = []; for (let t = 0; t < T0.length; t += 3) { const v3 = [T0[t], T0[t + 1], T0[t + 2]]; const o = v3.map((x) => F[x] >= 0); const no = o.filter(Boolean).length; if (no === 3) { out.push(...v3); continue; } if (no === 0) continue;
      for (let r = 0; r < 3; r++) { const A = v3[r], Bv = v3[(r + 1) % 3], C = v3[(r + 2) % 3]; const oa = o[r];
        if (no === 1 && oa) { const x = cross(A, Bv, kind), y = cross(A, C, kind); out.push(A, x, y); hemE.push(x, y, kind); break; }
        if (no === 2 && !oa) { const x = cross(A, Bv, kind), y = cross(A, C, kind); out.push(x, Bv, C, x, C, y); hemE.push(y, x, kind); break; } } } return out; };
  tris = clip(tris, FC, 'c'); tris = clip(tris, DD, 'p');
  { const live = new Set(); for (let t = 0; t < tris.length; t += 3) { for (let k = 0; k < 3; k++) live.add(tris[t + k] + '_' + tris[t + (k + 1) % 3]); } for (let k = 0; k < hemE.length; k += 3) if (!live.has(hemE[k + 1] + '_' + hemE[k]) && !live.has(hemE[k] + '_' + hemE[k + 1])) hemE[k + 2] = null; }
  const N = base.length; const used = new Uint8Array(N); for (const w of tris) used[w] = 1; const isCut = new Uint8Array(N); for (const w of cut) isCut[w] = 1;
  const RY = (w) => ry[src[w]];
  // ears: the knit presses the outer ear flat against the skull - no ear shape through the fabric
  for (let w = 0; w < N; w++) { const p = base[w]; const ex = Math.abs(p.x) - 0.064; if (ex <= 0) continue; const f = sstep(0.09, 0.06, Math.abs(p.y - 0.085)) * sstep(0.07, 0.04, Math.abs(p.z + 0.005)); if (f <= 0) continue; p.x = Math.sign(p.x) * (0.064 + ex * (1 - f)); }
  // mouth: the knit spans taut from under the nose to the chin like a membrane - no lip shape through it
  { const nb0 = base.map(() => new Set()); for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]; nb0[a].add(b).add(c); nb0[b].add(a).add(c); nb0[c].add(a).add(b); } const mk = base.map((p) => sstep(0.052, 0.034, Math.abs(p.x)) * sstep(0.066, 0.058, p.y) * sstep(-0.006, 0.008, p.y) * sstep(0.05, 0.072, p.z)); const sm = base.map((p) => p.clone()); for (let it = 0; it < 40; it++) { const c0 = sm.map((p) => p.clone()); for (let w = 0; w < N; w++) { if (!mk[w] || isCut[w] || !nb0[w].size) continue; const c = new THREE.Vector3(); for (const j of nb0[w]) c.add(c0[j]); sm[w].lerp(c.multiplyScalar(1 / nb0[w].size), 0.7 * mk[w]); } } for (let w = 0; w < N; w++) if (mk[w]) base[w].lerp(sm[w], mk[w]); }
  const nrm = base.map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(); for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]; e1.subVectors(base[b], base[a]); e2.subVectors(base[c], base[a]); const fn = e1.cross(e2); nrm[a].add(fn); nrm[b].add(fn); nrm[c].add(fn); } nrm.forEach((x) => x.normalize());
  const off = new Float32Array(N); for (let w = 0; w < N; w++) { const hem = D[w] < 9 ? 0.0009 * sstep(1.22, 1.0, D[w]) : 0; /* folded hem is a touch thicker */ off[w] = Math.min(T + hem, -0.0015 + (T + 0.0015) * sstep(0.0, 0.006, FC[w])); } /* ...diving into the collar below it */
  const nb = base.map(() => new Set()); for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const edge = new Uint8Array(N); { const ec = new Map(); for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], b = tris[t + (k + 1) % 3]; const kk = a < b ? a + '_' + b : b + '_' + a; ec.set(kk, (ec.get(kk) || 0) + 1); } for (const [kk, c] of ec) if (c === 1) { const [a, b] = kk.split('_').map(Number); edge[a] = edge[b] = 1; } }
  const pos = base.map((p, w) => p.clone().addScaledVector(nrm[w], off[w]));
  // lower face: stretched knit drapes from the nose tip back onto the upper lip and follows the mouth and chin - at most a few mm of bridge
  // pulled in: the stretched knit sits ~2-4 mm off the (membrane-smoothed) face and neck - no snout; a few mm of bridge under the nose tip
  const fm = base.map((p) => sstep(0.045, 0.058, p.y) * sstep(0.073, 0.064, p.y) * sstep(0.024, 0.012, Math.abs(p.x)) * sstep(0.085, 0.1, p.z)); const cap = fm.map((m, w) => Math.min(0.0016 + 0.0026 * m + 0.0008 * sstep(-0.005, -0.025, base[w].y) * sstep(-0.01, 0.03, base[w].z), 0.0006 + 0.3 * Math.max(0, FC[w] - 0.004)));
  const stiff = D.map((d, w) => sstep(1.0, 1.3, d) * (0.7 + 0.3 * fm[w]) * sstep(0.0, 0.008, FC[w])); /* no sliding right at the hem: the edge stays on the ring */
  for (let it = 0; it < 40; it++) { const nx = pos.map((p) => p.clone()); for (let w = 0; w < N; w++) { if (!used[w] || edge[w] || !nb[w].size) continue; const c = new THREE.Vector3(); for (const j of nb[w]) c.add(pos[j]); c.multiplyScalar(1 / nb[w].size); const q = pos[w].clone().lerp(c, 0.5 * stiff[w]); const d = q.clone().sub(base[w]).dot(nrm[w]); if (d < off[w]) q.addScaledVector(nrm[w], off[w] - d); else if (d > off[w] + cap[w]) q.addScaledVector(nrm[w], off[w] + cap[w] - d); nx[w] = q; } for (let w = 0; w < N; w++) pos[w].copy(nx[w]); }
  // even out the eye-port edge along its own loop (the cut lands on uneven brow/cheek triangles and left little steps)
  { const pn = new Map(); const ad = (a, b) => { if (!pn.has(a)) pn.set(a, []); pn.get(a).push(b); }; for (let k = 0; k < hemE.length; k += 3) if (hemE[k + 2] === 'p') { ad(hemE[k], hemE[k + 1]); ad(hemE[k + 1], hemE[k]); }
    for (let it = 0; it < 6; it++) { const nx = new Map(); for (const [w, ns] of pn) { const c = new THREE.Vector3(); for (const j of ns) c.add(pos[j]); nx.set(w, pos[w].clone().lerp(c.multiplyScalar(1 / ns.length), 0.5)); } for (const [w, q] of nx) { const d = q.clone().sub(base[w]).dot(nrm[w]); if (d < off[w]) q.addScaledVector(nrm[w], off[w] - d); pos[w].copy(q); } } }
  // hem wall: the port edge rolls in and down under the skin (no visible gap, a soft rounded lip)
  const pc = new THREE.Vector3(0, PORT.cy, 0.09); const dup = new Map(); const wallOf = (w, kind) => { let d = dup.get(w); if (d !== undefined) return d; d = pos.length; let inw; if (kind === 'p') { inw = pc.clone().sub(base[w]); inw.addScaledVector(nrm[w], -inw.dot(nrm[w])).normalize(); } else inw = new THREE.Vector3(0, -1, 0).addScaledVector(nrm[w], nrm[w].y).normalize(); /* collar: tucks down under the shirt */ pos.push(base[w].clone().addScaledVector(nrm[w], kind === 'p' ? -0.0016 : -0.0022).addScaledVector(inw, kind === 'p' ? 0.0007 : 0.0018)); base.push(base[w].clone()); src.push(src[w]); D.push(kind === 'p' ? 0.98 : 3); nrm.push(nrm[w].clone()); dup.set(w, d); return d; };
  for (let k = 0; k < hemE.length; k += 3) { const kind = hemE[k + 2]; if (kind !== 'p') continue; /* the collar edge gets the rolled hem tube below */ const a = hemE[k], b = hemE[k + 1]; const a2 = wallOf(a, kind), b2 = wallOf(b, kind); tris.push(a, a2, b, b, a2, b2); }
  const offA = Array.from(off); const tubeW = new Map(); for (let w = N; w < pos.length; w++) offA.push(-0.0016);
  // rolled hem: an even 6 mm knit roll along the ring, half sunk into the collar, so the edge reads as thick fabric tucked in
  { const NS = 10, RAD = 0.003, t0 = pos.length; const ringW = []; const near = (q) => { let bi = 0, bd = 9; for (let w = 0; w < N; w++) { if (!used[w]) continue; const d = base[w].distanceToSquared(q); if (d < bd) { bd = d; bi = w; } } return bi; };
    for (let j = 0; j <= NR; j++) { const th = thR(j % NR), h = HR[j % NR], r = RR[j % NR]; const nr = new THREE.Vector3(Math.sin(th), 0, Math.cos(th)); const S = new THREE.Vector3(cx, h, cz).addScaledVector(nr, r); const C = S.clone().addScaledVector(nr, 0.0015); const toHs = (p) => new THREE.Vector3(p.x, p.y - oy, p.z).applyMatrix4(toH); const sH = toHs(S); const wS = near(sH); if (j < NR) { const m = new Map(); const ds = []; for (let w = 0; w < N; w++) if (used[w]) ds.push([base[w].distanceToSquared(sH), w]); ds.sort((a, b) => a[0] - b[0]); for (const [dd, w] of ds.slice(0, 8)) { const k0 = 1 / (Math.sqrt(dd) + 0.004); for (let k = 0; k < 4; k++) { const bi = si.getComponent(src[w], k), bw = sw.getComponent(src[w], k) * k0; if (bw > 0) m.set(bi, (m.get(bi) || 0) + bw); } } ringW.push(m); }
      for (let k = 0; k < NS; k++) { const ph = (k / NS) * 2 * Math.PI; const q = C.clone().addScaledVector(nr, Math.cos(ph) * RAD).add(new THREE.Vector3(0, Math.sin(ph) * RAD, 0)); pos.push(toHs(q)); base.push(sH.clone()); src.push(src[wS]); D.push(50); nrm.push(nr.clone()); offA.push(0.001); } }
    for (let j = 0; j < NR; j++) for (let k = 0; k < NS; k++) { const a = t0 + j * NS + k, b = t0 + j * NS + (k + 1) % NS, c = a + NS, d = b + NS; tris.push(a, c, b, b, c, d); }
    /* the roll is skinned with weights blended from the nearby skin and smoothed round the ring, so it bends as one even band instead of wobbling vertex by vertex */
    const nrmW = (m) => { let t = 0; for (const v of m.values()) t += v; for (const [k, v] of m) m.set(k, v / t); return m; }; let RW = ringW.map(nrmW);
    for (let it = 0; it < 8; it++) RW = RW.map((m, j) => { const o = new Map(); for (const [mm, f] of [[RW[(j + NR - 1) % NR], 0.25], [m, 0.5], [RW[(j + 1) % NR], 0.25]]) for (const [k, v] of mm) o.set(k, (o.get(k) || 0) + v * f); return o; });
    RW = RW.map((m) => nrmW(new Map([...m].sort((a, b) => b[1] - a[1]).slice(0, 4))));
    for (let j = 0; j <= NR; j++) for (let k = 0; k < NS; k++) tubeW.set(t0 + j * NS + k, RW[j % NR]); }

  // geometry: one vertex per welded skin vertex, the skin's own weights, back in mesh bind space
  const NV = pos.length; const pa = new Float32Array(NV * 3), ka = new Float32Array(NV * 4), sI = new Uint16Array(NV * 4), sW = new Float32Array(NV * 4); let gap = 0, mx = 0;
  for (let w = 0; w < NV; w++) { const p = pos[w], b0 = base[w]; const d = p.clone().sub(b0).dot(nrm[w]); if (offA[w] > 0) { gap = Math.max(gap, d); } mx = Math.max(mx, p.distanceTo(b0)); const q = p.clone().applyMatrix4(fromH); pa.set([q.x, q.y, q.z], w * 3); ka.set([b0.x, b0.y, b0.z, D[w] > 20 ? 5 : Math.min(D[w], 3)], w * 4); /* head-space skin point + eye-port distance */ const tw = tubeW.get(w); if (tw) { const e = [...tw]; for (let k = 0; k < 4; k++) { sI[w * 4 + k] = e[k] ? e[k][0] : 0; sW[w * 4 + k] = e[k] ? e[k][1] : 0; } } else for (let k = 0; k < 4; k++) { sI[w * 4 + k] = si.getComponent(src[w], k); sW[w * 4 + k] = sw.getComponent(src[w], k); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pa, 3)); geo.setAttribute('aK', new THREE.BufferAttribute(ka, 4)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); geo.setIndex(tris); geo.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(geo, knitMat()); mesh.name = 'Balaclava'; mesh.frustumCulled = false; mesh.castShadow = true; body.add(mesh); mesh.bind(body.skeleton, body.bindMatrix);
  // preview body: uniformRig's shader discards the skin under the knit with the same fields (BALA.*), so the cut line is exact
  mesh.userData.fit = { verts: pos.length, edgeVerts: cut.length, tris: tris.length / 3, maxBridgeMM: +(gap * 1000).toFixed(1), maxMoveMM: +(mx * 1000).toFixed(1) };
  // head-space shell points for the chin strap fit
  mesh.userData.pts = pos.filter((p, w) => w < N && used[w] && off[w] > 0);
  return mesh; }
export const BALA_GLSL = 'uniform float uBala;\nuniform float uRB[72]; /* hem ring height per angle */\nuniform vec3 uBC;\nuniform mat4 uToH;\nfloat gBalaSh;\nfloat gSkinK;\n' +
  'float balaF(vec3 p){ float y = p.y + uBC.z; vec2 d = vec2(p.x - uBC.x, p.z - uBC.y); float t = (atan(d.x, d.y) + PI) / (2.0 * PI) * 72.0 - 0.5; float ft = floor(t); int k0 = int(mod(ft, 72.0)), k1 = int(mod(ft + 1.0, 72.0)); return y - mix(uRB[k0], uRB[k1], t - ft); } /* height above the hem ring */\n' +
  'float balaP(vec3 p){ vec3 h = (uToH * vec4(p, 1.0)).xyz; if (h.z < 0.035) return 9.0; vec2 q = abs(vec2(h.x / 0.066, (h.y - 0.1035) / 0.019)); return pow(pow(q.x, 3.2) + pow(q.y, 3.2), 1.0 / 3.2); }\n';
export const BALA_FRAG = 'gBalaSh = 0.0; gSkinK = 1.0; if (uBala > 0.5) { float bf = balaF(vObjP), bp = balaP(vObjP); if (bp > 1.0) gSkinK = 0.0; /* skin tint only inside the eye port: no skin-to-shirt blend peeking out under the tuck */ if (bf > -0.001 && bp > 1.05) discard; /* skin under the knit */ gBalaSh = max(bp > 1.0 ? 0.6 * smoothstep(-0.01, -0.002, bf) : 0.0, bf > 0.0 ? 0.45 * smoothstep(0.75, 1.0, bp) : 0.0); /* contact shadow: shirt under the tuck, skin round the eye port */ }';
function knitMat() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.96, metalness: 0, envMapIntensity: 0.22 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK;\nvarying vec4 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vK;\nfloat bh(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\nfloat bn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}\nfloat gK; float gHem; float gFold;')
      .replace('#include <color_fragment>', ['#include <color_fragment>',
        'float arc = atan(vK.x, vK.z) * 0.085; /* round the head (m); wraps at the back seam */ vec2 kc = vec2(arc / 0.0026, vK.y / 0.0021); float fx = fract(kc.x) - 0.5; float lp = fract(kc.y + abs(fx) * 1.3);',
        'float aa = clamp(1.0 - max(fwidth(kc.x), fwidth(kc.y)) * 1.1, 0.0, 1.0);',
        'float loopK = smoothstep(0.0, 0.3, lp) * smoothstep(1.0, 0.55, lp) * (1.0 - smoothstep(0.3, 0.5, abs(fx)));',
        'gK = mix(0.45, loopK, aa);',
        'float tube = step(4.0, vK.w); /* rolled bottom hem */ gK = mix(gK, mix(0.5, 0.5 + 0.5 * sin(arc / 0.0017 * 6.2832), aa), tube);',
        'float d = vK.w; gHem = smoothstep(1.0, 1.02, d) * smoothstep(1.17, 1.12, d); /* folded rib band round the port */',
        'float hemR = gHem * mix(0.5, 0.5 + 0.5 * sin(atan(vK.y - 0.1035, vK.x * 0.27) * 260.0), aa);' ,
        'float sx = abs(vK.x); float seam = (1.0 - smoothstep(0.0006, 0.0014, sx)) * step(vK.z, 0.0) * (0.6 + 0.4 * step(0.5, fract(vK.y * 330.0))); /* centre-back seam with stitches */',
        'float nk = smoothstep(0.03, -0.01, vK.y) * smoothstep(0.06, 0.02, abs(vK.x)) * step(0.0, vK.z); /* soft folds at the front of the neck */',
        'gFold = nk * sin(vK.y * 520.0 + bn(vec3(vK.x * 60.0, vK.y * 40.0, 3.0)) * 3.0);',
                'float fib = bn(vK.xyz * 2200.0) * aa + bn(vK.xyz * 300.0 + 7.0) * 0.6;',
        'diffuseColor.rgb *= (0.86 + 0.22 * gK) * (0.9 + 0.12 * fib) * (1.0 - 0.18 * gHem + 0.1 * hemR) * (1.0 - 0.35 * seam) * (1.0 - 0.18 * smoothstep(1.0, 1.04, d) * smoothstep(1.08, 1.03, d)) * mix(0.55, 1.0, smoothstep(0.981, 0.999, d)) * (1.0 - 0.12 * tube); /* the rolled-under hem face sits in shadow */'].join('\n'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float hb = gK * 0.5 + gHem * 0.35 * sin(atan(vK.y - 0.1035, vK.x * 0.27) * 260.0) + gFold * 0.9; normal = normalize(normal + vec3(dFdx(hb), dFdy(hb), 0.0) * 0.9); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = 0.9 + 0.08 * gK;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float fz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse += vec3(0.035, 0.036, 0.04) * fz; } /* loose fibres catch light on the silhouette */');
  };
  mat.customProgramCacheKey = () => 'bala-knit'; return mat; }
