// Rebuilds assets/models/agent_rig.glb (ld9). Not run by the game.
// Needs (outside the repo): npm i @gltf-transform/core@4 @gltf-transform/extensions@4 three sharp
//   OLD  = the pre-ld9 rig: git show 42c4639:assets/models/agent_rig.glb > agent_rig_orig.glb
//   NEW  = Superhero_Male_FullBody.gltf from Quaternius "Universal Base Characters" (Standard, CC0) copied to GLB
//   HAIR = Hairstyles/Rigged to Head Bone/Hair_Buzzed.gltf copied to GLB; SRC = folder with the pack's PNG textures

// Re-skin Quaternius "Universal Base Characters" Superhero_Male (CC0) onto the game's agent_rig skeleton.
// The new mesh is warped per bone (LBS with per-bone affine maps: new bind frame -> old bind frame) so its joints land on
// the old joints, then its own skin weights are renamed to the old (Rigify DEF-) bones. Animations and bones are untouched.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import * as THREE from 'three';
import sharp from 'sharp';
import fs from 'fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const SRC = '/workspace/ld9-src/x/ubc/Base Characters/Godot - UE/';
const OLD = process.env.OLD || '/workspace/ld9-src/agent_rig_orig.glb';
const OUT = process.env.OUT || '/workspace/vcam/assets/models/agent_rig.glb';
const SKIN = process.env.SKIN || 'T_Superhero_Male_Dark.png';
const old = await io.read(OLD), nu = await io.read(process.env.NEW || '/workspace/ld9-src/Male_raw.glb'), hair = await io.read(process.env.HAIR || '/workspace/ld9-src/Hair_Buzzed.glb');
const oskin = old.getRoot().listSkins()[0];
const bindOf = (skin) => { const J = skin.listJoints(), a = skin.getInverseBindMatrices().getArray(); const M = {}; J.forEach((j, i) => { M[j.getName()] = new THREE.Matrix4().fromArray(Array.from(a.slice(i * 16, i * 16 + 16))).invert(); }); return { J, M }; };
const OB = bindOf(oskin); const oIdx = {}; OB.J.forEach((j, i) => (oIdx[j.getName()] = i));
const P = (m) => new THREE.Vector3().setFromMatrixPosition(m);
// new -> old bone names; [old, child-new, child-old] child pairs define direction + length
const map = {}; const dir = {};
const S = (a, b) => { map[a] = b; };
S('root', 'root'); S('pelvis', 'DEF-hips'); S('spine_01', 'DEF-spine.001'); S('spine_02', 'DEF-spine.002'); S('spine_03', 'DEF-spine.003'); S('neck_01', 'DEF-neck'); S('Head', 'DEF-head');
for (const [s, o] of [['l', 'L'], ['r', 'R']]) {
  S('clavicle_' + s, 'DEF-shoulder.' + o); S('upperarm_' + s, 'DEF-upper_arm.' + o); S('lowerarm_' + s, 'DEF-forearm.' + o); S('hand_' + s, 'DEF-hand.' + o);
  for (const f of ['index', 'middle', 'ring', 'pinky']) { for (let k = 1; k <= 3; k++) S(f + '_0' + k + '_' + s, 'DEF-f_' + f + '.0' + k + '.' + o); S(f + '_04_leaf_' + s, 'DEF-f_' + f + '.03.' + o); }
  for (let k = 1; k <= 3; k++) S('thumb_0' + k + '_' + s, 'DEF-thumb.0' + k + '.' + o); S('thumb_04_leaf_' + s, 'DEF-thumb.03.' + o);
  S('thigh_' + s, 'DEF-thigh.' + o); S('calf_' + s, 'DEF-shin.' + o); S('foot_' + s, 'DEF-foot.' + o); S('ball_' + s, 'DEF-toe.' + o); S('ball_leaf_' + s, 'DEF-toe.' + o);
}
// direction pairs: new bone -> [new child, old child]
const D = { pelvis: ['spine_01', 'DEF-spine.001'], spine_01: ['spine_02', 'DEF-spine.002'], spine_02: ['spine_03', 'DEF-spine.003'], spine_03: ['neck_01', 'DEF-neck'], neck_01: ['Head', 'DEF-head'] };
for (const [s, o] of [['l', 'L'], ['r', 'R']]) {
  D['clavicle_' + s] = ['upperarm_' + s, 'DEF-upper_arm.' + o]; D['upperarm_' + s] = ['lowerarm_' + s, 'DEF-forearm.' + o]; D['lowerarm_' + s] = ['hand_' + s, 'DEF-hand.' + o]; D['hand_' + s] = ['middle_01_' + s, 'DEF-f_middle.01.' + o];
  for (const f of ['index', 'middle', 'ring', 'pinky']) { D[f + '_01_' + s] = [f + '_02_' + s, 'DEF-f_' + f + '.02.' + o]; D[f + '_02_' + s] = [f + '_03_' + s, 'DEF-f_' + f + '.03.' + o]; }
  D['thumb_01_' + s] = ['thumb_02_' + s, 'DEF-thumb.02.' + o]; D['thumb_02_' + s] = ['thumb_03_' + s, 'DEF-thumb.03.' + o];
  D['thigh_' + s] = ['calf_' + s, 'DEF-shin.' + o]; D['calf_' + s] = ['foot_' + s, 'DEF-foot.' + o]; D['foot_' + s] = ['ball_' + s, 'DEF-toe.' + o];
}
const inherit = { Head: 'neck_01' }; for (const s of ['l', 'r']) { for (const f of ['index', 'middle', 'ring', 'pinky']) { inherit[f + '_03_' + s] = f + '_02_' + s; inherit[f + '_04_leaf_' + s] = f + '_02_' + s; } inherit['thumb_03_' + s] = 'thumb_02_' + s; inherit['thumb_04_leaf_' + s] = 'thumb_02_' + s; inherit['ball_' + s] = 'foot_' + s; inherit['ball_leaf_' + s] = 'foot_' + s; }
function warpMats(NB) { const W = {}; const R = {}; const report = [];
  const mk = (n) => { if (W[n]) return W[n]; const on = map[n]; if (!on) throw new Error('unmapped ' + n); const nh = P(NB.M[n]), oh = P(OB.M[on]);
    let q = new THREE.Quaternion(), ax = null, sc = 1;
    if (D[n] && NB.M[D[n][0]]) { const nd = P(NB.M[D[n][0]]).sub(nh), od = P(OB.M[D[n][1]]).sub(oh); q.setFromUnitVectors(nd.clone().normalize(), od.clone().normalize()); ax = nd.clone().normalize(); sc = od.length() / nd.length(); if (/clavicle|pelvis|spine|neck/.test(n)) sc = 1; report.push(n + ' len ' + nd.length().toFixed(3) + '->' + od.length().toFixed(3)); }
    else if (inherit[n]) { mk(inherit[n]); q = R[inherit[n]].q.clone(); ax = R[inherit[n]].ax; sc = R[inherit[n]].sc; if (/ball|Head/.test(n)) sc = 1; }
    // anisotropic scale along the bone axis only (girth unchanged)
    const Sm = new THREE.Matrix4(); if (ax && Math.abs(sc - 1) > 1e-4) { const k = sc - 1; Sm.set(1 + k * ax.x * ax.x, k * ax.x * ax.y, k * ax.x * ax.z, 0, k * ax.y * ax.x, 1 + k * ax.y * ax.y, k * ax.y * ax.z, 0, k * ax.z * ax.x, k * ax.z * ax.y, 1 + k * ax.z * ax.z, 0, 0, 0, 0, 1); }
    const M = new THREE.Matrix4().makeTranslation(oh.x, oh.y, oh.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(Sm).multiply(new THREE.Matrix4().makeTranslation(-nh.x, -nh.y, -nh.z));
    R[n] = { q, ax, sc }; W[n] = M; return M; };
  for (const j of NB.J) mk(j.getName()); return { W, report }; }
function convert(doc, nameFilter) { const out = [];
  for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(), skin = node.getSkin(); if (!mesh || !skin) continue; if (nameFilter && !nameFilter(node.getName())) continue;
    const NB = bindOf(skin); const { W, report } = warpMats(NB); const jn = NB.J.map((j) => j.getName());
    for (const prim of mesh.listPrimitives()) { const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), J = prim.getAttribute('JOINTS_0'), Wt = prim.getAttribute('WEIGHTS_0'); const n = pos.getCount();
      const P2 = new Float32Array(n * 3), N2 = new Float32Array(n * 3), J2 = new Uint8Array(n * 4), W2 = new Float32Array(n * 4); const v = new THREE.Vector3(), nn = new THREE.Vector3(), a = [], b = [], ja = [], wa = [];
      for (let i = 0; i < n; i++) { pos.getElement(i, a); nor.getElement(i, b); J.getElement(i, ja); Wt.getElement(i, wa); const M = new THREE.Matrix4().set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0); let ws = 0; const acc = {};
        for (let k = 0; k < 4; k++) { const w = wa[k]; if (w <= 0) continue; const nm = jn[ja[k]]; const e = W[nm].elements; for (let t = 0; t < 16; t++) M.elements[t] += e[t] * w; ws += w; const oi = oIdx[map[nm]]; acc[oi] = (acc[oi] || 0) + w; }
        for (let t = 0; t < 16; t++) M.elements[t] /= ws; v.fromArray(a).applyMatrix4(M); P2.set([v.x, v.y, v.z], i * 3); nn.fromArray(b).applyMatrix3(new THREE.Matrix3().setFromMatrix4(M).invert().transpose()).normalize(); N2.set([nn.x, nn.y, nn.z], i * 3);
        const es = Object.entries(acc).sort((x, y) => y[1] - x[1]).slice(0, 4); const s = es.reduce((q, e) => q + e[1], 0); es.forEach(([oi, w], k) => { J2[i * 4 + k] = +oi; W2[i * 4 + k] = w / s; }); }
      out.push({ name: node.getName(), P: P2, N: N2, UV: uv ? uv.getArray().slice() : null, I: prim.getIndices().getArray().slice(), J: J2, W: W2, mat: prim.getMaterial(), report }); } }
  return out; }
const parts = [...convert(nu), ...convert(hair, (n) => /hair/i.test(n))];
console.log(parts.map((p) => p.name + ' v' + p.P.length / 3 + ' t' + p.I.length / 3).join(', '));
console.log(parts[0].report.filter((r) => /thigh|calf|upperarm|lowerarm|hand_l|index_01_l|foot_l/.test(r)).join(' | '));

// ---- shape the bare base body into a clothed soldier: boots instead of bare feet/toes, no underwear bulge
function shapeBody(p) { const n = p.P.length / 3, P = p.P; const key = new Map(), wid = new Int32Array(n); let u = 0; for (let i = 0; i < n; i++) { const k = Math.round(P[i*3]*1e4)+','+Math.round(P[i*3+1]*1e4)+','+Math.round(P[i*3+2]*1e4); if (!key.has(k)) key.set(k, u++); wid[i] = key.get(k); }
  const X = new Float32Array(u * 3), nb = Array.from({ length: u }, () => new Set()); for (let i = 0; i < n; i++) X.set(P.subarray(i*3, i*3+3), wid[i]*3);
  for (let t = 0; t < p.I.length; t += 3) { const a = wid[p.I[t]], b = wid[p.I[t+1]], c = wid[p.I[t+2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const ji = (nm) => oIdx[nm]; const footJ = new Set([ji('DEF-foot.L'), ji('DEF-foot.R'), ji('DEF-toe.L'), ji('DEF-toe.R')]); const shinJ = new Set([ji('DEF-shin.L'), ji('DEF-shin.R')]);
  const fw = new Float32Array(u), cw = new Float32Array(u); for (let i = 0; i < n; i++) { let f = 0, s = 0; for (let k = 0; k < 4; k++) { const j = p.J[i*4+k], w = p.W[i*4+k]; if (footJ.has(j)) f += w; if (shinJ.has(j)) s += w; } const y = P[i*3+1], x = P[i*3], z = P[i*3+2];
    const boot = Math.max(Math.min(1, f * 2), s > 0.3 ? Math.min(1, Math.max(0, (0.2 - y) / 0.06)) : 0); fw[wid[i]] = Math.max(fw[wid[i]], boot);
    const cr = Math.max(0, 1 - Math.abs(y - 0.86) / 0.11) * Math.max(0, 1 - Math.abs(x) / 0.12) * Math.min(1, Math.max(0, (z + 0.02) / 0.05)); cw[wid[i]] = Math.max(cw[wid[i]], Math.min(1, cr * 1.6)); }
  const taubin = (mask, iters) => { for (let it = 0; it < iters; it++) for (const lam of [0.5, -0.53]) { const Y = X.slice(); for (let v = 0; v < u; v++) { const m = mask[v]; if (m <= 0 || !nb[v].size) continue; let ax = 0, ay = 0, az = 0; for (const q of nb[v]) { ax += Y[q*3]; ay += Y[q*3+1]; az += Y[q*3+2]; } const k = nb[v].size; X[v*3] += lam * m * (ax/k - Y[v*3]); X[v*3+1] += lam * m * (ay/k - Y[v*3+1]); X[v*3+2] += lam * m * (az/k - Y[v*3+2]); } } };
  taubin(fw, 60); taubin(cw, 25);
  // normals of the welded surface
  const NN = new Float32Array(u * 3); const nrm = () => { NN.fill(0); for (let t = 0; t < p.I.length; t += 3) { const a = wid[p.I[t]], b = wid[p.I[t+1]], c = wid[p.I[t+2]]; const e1 = [X[b*3]-X[a*3], X[b*3+1]-X[a*3+1], X[b*3+2]-X[a*3+2]], e2 = [X[c*3]-X[a*3], X[c*3+1]-X[a*3+1], X[c*3+2]-X[a*3+2]]; const cx = e1[1]*e2[2]-e1[2]*e2[1], cy = e1[2]*e2[0]-e1[0]*e2[2], cz = e1[0]*e2[1]-e1[1]*e2[0]; for (const q of [a, b, c]) { NN[q*3] += cx; NN[q*3+1] += cy; NN[q*3+2] += cz; } } for (let v = 0; v < u; v++) { const l = Math.hypot(NN[v*3], NN[v*3+1], NN[v*3+2]) || 1; NN[v*3] /= l; NN[v*3+1] /= l; NN[v*3+2] /= l; } };
  nrm(); for (let v = 0; v < u; v++) if (fw[v] > 0) { const d = 0.011 * fw[v]; X[v*3] += NN[v*3]*d; X[v*3+1] += NN[v*3+1]*d; X[v*3+2] += NN[v*3+2]*d; if (fw[v] > 0.5 && X[v*3+1] < 0.022) X[v*3+1] = 0.002 + (X[v*3+1] - 0.002) * 0.25; } // boot upper 7 mm proud, flat sole
  taubin(fw.map((f) => f * 0.5), 4); nrm();
  // fabric over muscle: soften the anatomy (abs, pecs, calves) under the uniform and give sleeves/trousers a little ease
  { const headJ = new Set(['DEF-head', 'DEF-neck'].map(ji)); const handRe = /hand|f_|thumb/; const handJ = new Set(OB.J.map((j, i) => handRe.test(j.getName()) ? i : -1).filter((i) => i >= 0));
    const legJ = new Set(['DEF-thigh.L', 'DEF-thigh.R', 'DEF-shin.L', 'DEF-shin.R'].map(ji)), armJ = new Set(['DEF-upper_arm.L', 'DEF-upper_arm.R', 'DEF-forearm.L', 'DEF-forearm.R'].map(ji));
    const sm = new Float32Array(u), inf = new Float32Array(u); for (let i = 0; i < n; i++) { let h = 0, hd = 0, lg = 0, ar = 0; for (let k = 0; k < 4; k++) { const j = p.J[i*4+k], w = p.W[i*4+k]; if (headJ.has(j)) h += w; if (handJ.has(j)) hd += w; if (legJ.has(j)) lg += w; if (armJ.has(j)) ar += w; } const v = wid[i]; const cl = Math.max(0, 1 - 2 * (h + hd)); sm[v] = 0.6 * cl * (1 - fw[v]); inf[v] = cl * (1 - fw[v]) * (0.008 * lg + 0.005 * ar); }
    taubin(sm, 12); nrm(); for (let v = 0; v < u; v++) if (inf[v] > 0) for (let k = 0; k < 3; k++) X[v*3+k] += NN[v*3+k] * inf[v]; fw.forEach((f, v) => { cw[v] = Math.max(cw[v], sm[v]); }); }
 nrm();
  for (let i = 0; i < n; i++) { const v = wid[i]; P.set(X.subarray(v*3, v*3+3), i*3); const m = Math.max(fw[v], cw[v]); if (m > 0) { const a = [p.N[i*3], p.N[i*3+1], p.N[i*3+2]]; for (let k = 0; k < 3; k++) a[k] = a[k] * (1 - m) + NN[v*3+k] * m; const l = Math.hypot(...a) || 1; p.N.set(a.map((q) => q / l), i*3); } }
  return { welded: u, boot: fw.filter((f) => f > 0).length, crotch: cw.filter((f) => f > 0).length }; }
for (const p of parts) if (p.name === 'SuperHero_Male') console.log('shape', JSON.stringify(shapeBody(p)));

// ---- write into the old doc
const root = old.getRoot(); const buf = root.listBuffers()[0];
const mannequin = root.listNodes().find((n) => n.getName() === 'Mannequin'); const parent = mannequin.getParentNode ? mannequin.getParentNode() : null;
const scene = root.listScenes()[0]; let par = null; for (const n of root.listNodes()) if (n.listChildren().includes(mannequin)) par = n;
const oldMesh = mannequin.getMesh(); mannequin.dispose(); oldMesh.listPrimitives().forEach((p) => { p.listAttributes().forEach((a) => a.dispose()); p.getIndices() && p.getIndices().dispose(); p.dispose(); }); oldMesh.dispose();
root.listMaterials().forEach((m) => m.dispose());
async function texFrom(file, size, fmt) { let img = sharp(fs.readFileSync(SRC + file)).resize(size, size); img = fmt === 'png' ? img.png({ compressionLevel: 9, palette: false }) : img.jpeg({ quality: 82, mozjpeg: true }); const data = await img.toBuffer(); return old.createTexture(file.replace(/\.png$/, '')).setImage(new Uint8Array(data)).setMimeType(fmt === 'png' ? 'image/png' : 'image/jpeg'); }
const mats = {};
mats.body = old.createMaterial('M_Body').setBaseColorTexture(await texFrom(SKIN, 1024, 'jpg')).setNormalTexture(await texFrom('T_Superhero_Male_Normal.png', 1024, 'jpg')).setRoughnessFactor(0.6).setMetallicFactor(0);
mats.eyes = old.createMaterial('M_Eyes').setBaseColorTexture(await texFrom('T_Eye_Brown.png', 128, 'jpg')).setRoughnessFactor(0.25).setMetallicFactor(0);
mats.hair = old.createMaterial('M_Hair').setBaseColorTexture(await texFrom('T_Hair_1_BaseColor.png', 512, 'jpg')).setRoughnessFactor(0.85).setMetallicFactor(0).setBaseColorFactor([0.16, 0.12, 0.09, 1]);
const nameOf = { SuperHero_Male: 'Body', Eyes: 'Eyes', Eyebrows: 'Brows' };
for (const p of parts) { const nm = nameOf[p.name] || 'Hair'; const mat = nm === 'Body' ? mats.body : nm === 'Eyes' ? mats.eyes : mats.hair;
  const acc = (arr, type) => old.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const prim = old.createPrimitive().setAttribute('POSITION', acc(p.P, 'VEC3')).setAttribute('NORMAL', acc(p.N, 'VEC3')).setAttribute('JOINTS_0', acc(p.J, 'VEC4')).setAttribute('WEIGHTS_0', acc(p.W, 'VEC4')).setIndices(acc(p.I.length > 65535 ? new Uint32Array(p.I) : new Uint16Array(p.I), 'SCALAR')).setMaterial(mat);
  if (p.UV) prim.setAttribute('TEXCOORD_0', acc(p.UV, 'VEC2'));
  const mesh = old.createMesh(nm).addPrimitive(prim); const node = old.createNode(nm).setMesh(mesh).setSkin(oskin); if (par) par.addChild(node); else scene.addChild(node); }
await io.write(OUT, old); console.log('wrote', OUT, fs.statSync(OUT).size);
