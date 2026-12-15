// Rebuilds assets/models/agent_rig.glb (ld9, ld10 kit, ld11 merged Kit mesh + smoothed glove shell). Not run by the game.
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
const P = (m) => new THREE.Vector3().setFromMatrixPosition(m); const PV = P;
// ---- ld10: shorter arms. The old mannequin's arms are ~10% longer than the new body's; move the old elbow/wrist joints in
// (bind matrices, rest pose and every animation's translation keys) so the mesh is stretched only ~3% along the arm.
const ARMK = { up: +(process.env.ARMK_UP || 0.945), fa: +(process.env.ARMK_FA || 0.925) };
{ const nodes = {}; old.getRoot().listNodes().forEach((n) => (nodes[n.getName()] = n)); const buf0 = old.getRoot().listBuffers()[0];
  for (const s of ['L', 'R']) { const up = 'DEF-upper_arm.' + s, fa = 'DEF-forearm.' + s, ha = 'DEF-hand.' + s; const pu = P(OB.M[up]), pf = P(OB.M[fa]), ph = P(OB.M[ha]);
    const nf = pu.clone().add(pf.clone().sub(pu).multiplyScalar(ARMK.up)), dF = nf.clone().sub(pf); const nh = nf.clone().add(ph.clone().sub(pf).multiplyScalar(ARMK.fa)), dH = nh.clone().sub(ph);
    const shift = (nm, d) => { const e = OB.M[nm].elements; e[12] += d.x; e[13] += d.y; e[14] += d.z; };
    shift(fa, dF); for (const j of OB.J) { const nm = j.getName(); if (nm === ha || (nm.endsWith('.' + s) && /f_|thumb/.test(nm))) shift(nm, dH); }
    for (const [nm, k] of [[fa, ARMK.up], [ha, ARMK.fa]]) { const nd = nodes[nm]; nd.setTranslation(nd.getTranslation().map((x) => x * k));
      for (const an of old.getRoot().listAnimations()) for (const ch of an.listChannels()) if (ch.getTargetNode() === nd && ch.getTargetPath() === 'translation') { const smp = ch.getSampler(); const arr = smp.getOutput().getArray().slice(); for (let i = 0; i < arr.length; i++) arr[i] *= k; smp.setOutput(old.createAccessor().setArray(arr).setType('VEC3').setBuffer(buf0)); } } }
  const ibm = oskin.getInverseBindMatrices(); const arr = ibm.getArray().slice(); OB.J.forEach((j, i) => arr.set(OB.M[j.getName()].clone().invert().elements, i * 16)); oskin.setInverseBindMatrices(old.createAccessor().setArray(arr).setType('MAT4').setBuffer(buf0)); }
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
// ---- ld10: smaller eyes (eyeballs + lids + socket pulled toward each eyeball centre), no sideburn/temple hair spikes
{ const eyes = parts.find((p) => p.name === 'Eyes'); const ctr = [-1, 1].map((sg) => { const c = [0, 0, 0]; let n = 0; for (let i = 0; i < eyes.P.length; i += 3) if (Math.sign(eyes.P[i]) === sg) { c[0] += eyes.P[i]; c[1] += eyes.P[i + 1]; c[2] += eyes.P[i + 2]; n++; } return c.map((x) => x / n); });
  const ES = +(process.env.EYES || 0.86), R = 0.03; const sst = (a, b2, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b2 - a))); return t * t * (3 - 2 * t); };
  for (const p of parts) { if (!/SuperHero_Male|Eyes|Eyebrows/.test(p.name)) continue; for (let i = 0; i < p.P.length; i += 3) { const c = ctr[p.P[i] < 0 ? 0 : 1]; const d = Math.hypot(p.P[i] - c[0], p.P[i + 1] - c[1], p.P[i + 2] - c[2]); const s = p.name === 'Eyes' ? ES : ES + (1 - ES) * sst(R * 0.55, R, d); for (let k = 0; k < 3; k++) p.P[i + k] = c[k] + (p.P[i + k] - c[k]) * s; } }
  const hair = parts.find((p) => /hair/i.test(p.name)); const HB = P(OB.M['DEF-head']); const bad = (v) => hair.P[v * 3 + 1] - HB.y < 0.095 && Math.abs(hair.P[v * 3]) > 0.045 && hair.P[v * 3 + 2] - HB.z > -0.045;
  const low = (v) => hair.P[v * 3 + 1] - HB.y < 0.1; const I2 = []; for (let t = 0; t < hair.I.length; t += 3) { const a = hair.I[t], b2 = hair.I[t + 1], c = hair.I[t + 2]; if (low(a) || low(b2) || low(c)) continue; I2.push(a, b2, c); } console.log('hair tris', hair.I.length / 3, '->', I2.length / 3, '(sideburns/nape below the helmet are painted as a buzz on the skin)'); hair.I = I2; }
{ const br = parts.find((p) => p.name === 'Eyebrows'); for (const sg of [-1, 1]) { let cy = 0, n = 0; for (let i = 0; i < br.P.length; i += 3) if (Math.sign(br.P[i]) === sg) { cy += br.P[i + 1]; n++; } cy /= n; for (let i = 0; i < br.P.length; i += 3) if (Math.sign(br.P[i]) === sg) br.P[i + 1] = cy + (br.P[i + 1] - cy) * 0.72; } } // thinner brows (the stylized ones were thick bars)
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
  // fabric over muscle (ld10: looser): soften the anatomy under the uniform; trousers get real volume over hips, seat, thighs
  // and calves, sleeves some ease, the shirt blouses a little over the belt
  { const headJ = new Set(['DEF-head', 'DEF-neck'].map(ji)); const handRe = /hand|f_|thumb/; const handJ = new Set(OB.J.map((j, i) => handRe.test(j.getName()) ? i : -1).filter((i) => i >= 0));
    const JS = (a) => new Set(a.map(ji)); const thJ = JS(['DEF-thigh.L', 'DEF-thigh.R']), shJ = JS(['DEF-shin.L', 'DEF-shin.R']), uaJ = JS(['DEF-upper_arm.L', 'DEF-upper_arm.R']), faJ = JS(['DEF-forearm.L', 'DEF-forearm.R']), hipJ = JS(['DEF-hips']);
    const sm = new Float32Array(u), lm = new Float32Array(u), inf = new Float32Array(u);
    for (let i = 0; i < n; i++) { let h = 0, hd = 0, th = 0, sh = 0, ua = 0, fa = 0, hp = 0; for (let k = 0; k < 4; k++) { const j = p.J[i*4+k], w = p.W[i*4+k]; if (headJ.has(j)) h += w; if (handJ.has(j)) hd += w; if (thJ.has(j)) th += w; if (shJ.has(j)) sh += w; if (uaJ.has(j)) ua += w; if (faJ.has(j)) fa += w; if (hipJ.has(j)) hp += w; }
      const v = wid[i], y = P[i*3+1]; const cl = Math.max(0, 1 - 2 * (h + hd)) * (1 - fw[v]); const lowBody = y < 1.0 ? 1 : Math.max(0, 1 - (y - 1.0) / 0.06);
      sm[v] = 0.6 * cl; lm[v] = 0.85 * cl * lowBody * Math.min(1, th + sh + hp * 1.5);
      const waist = y > 0.99 && y < 1.08 ? Math.sin(Math.PI * (y - 0.99) / 0.09) : 0;
      const crm = Math.max(0, 1 - Math.abs(P[i*3]) / 0.065) * Math.max(0, 1 - Math.abs(y - 0.85) / 0.09); /* crotch: both thighs + seat overlap here, keep it from ballooning */ inf[v] = (1 - 0.85 * crm) * cl * (0.024 * th + 0.018 * sh + 0.02 * hp * lowBody + 0.009 * ua + 0.007 * fa + 0.006 * waist * (1 - ua - fa)); }
    taubin(sm, 12); taubin(lm, 50); nrm(); for (let v = 0; v < u; v++) if (inf[v] > 0) for (let k = 0; k < 3; k++) X[v*3+k] += NN[v*3+k] * inf[v];
    { const cm = new Float32Array(u); for (let v = 0; v < u; v++) { const x = X[v*3], y = X[v*3+1]; cm[v] = Math.max(0, 1 - Math.abs(x) / 0.075) * Math.max(0, 1 - Math.abs(y - 0.85) / 0.1) * (1 - fw[v]); } for (let it = 0; it < 30; it++) { const Y = X.slice(); for (let v = 0; v < u; v++) { if (cm[v] <= 0 || !nb[v].size) continue; let ax = 0, ay = 0, az = 0; for (const q of nb[v]) { ax += Y[q*3]; ay += Y[q*3+1]; az += Y[q*3+2]; } const k = nb[v].size; X[v*3] += 0.5 * cm[v] * (ax/k - Y[v*3]); X[v*3+1] += 0.5 * cm[v] * (ay/k - Y[v*3+1]); X[v*3+2] += 0.5 * cm[v] * (az/k - Y[v*3+2]); } } } /* trouser crotch: fill the notch between the thighs (gusset) */
    { const cm = new Float32Array(u); for (let v = 0; v < u; v++) { const x = X[v*3], y = X[v*3+1], z = X[v*3+2]; cm[v] = Math.max(0, 1 - Math.abs(x) / 0.06) * Math.max(0, 1 - Math.abs(y - 1.5) / 0.08) * Math.min(1, Math.max(0, (-0.02 - z) / 0.03)); } taubin(cm, 15); } /* nape: soften the superhero trapezius groove */
    nrm(); taubin(lm.map((x) => x * 0.6), 4); fw.forEach((f, v) => { cw[v] = Math.max(cw[v], sm[v], lm[v], inf[v] > 0 ? 1 : 0); }); }
  // boot shaft: straight leather tube from the ankle up to the boot top (no ankle waist), radius taken from the leg just above
  for (const sg of [-1, 1]) { const S2 = sg > 0 ? 'L' : 'R'; const a = PV(OB.M['DEF-shin.' + S2]), bF = PV(OB.M['DEF-foot.' + S2]); const ax = (y) => { const t = Math.min(1, Math.max(0, (y - bF.y) / (a.y - bF.y))); return [bF.x + (a.x - bF.x) * t, bF.z + (a.z - bF.z) * t]; };
    const K = 32, R0 = new Float32Array(K); const bin = (dx, dz) => ((Math.round(Math.atan2(dz, dx) / (2 * Math.PI) * K) % K) + K) % K;
    for (let v = 0; v < u; v++) { const x = X[v*3], y = X[v*3+1], z = X[v*3+2]; if (x * sg <= 0 || y < 0.185 || y > 0.215) continue; const [cx, cz] = ax(y); const dx = x - cx, dz = z - cz; const bb = bin(dx, dz); R0[bb] = Math.max(R0[bb], Math.hypot(dx, dz)); }
    for (let it = 0; it < 2; it++) { const c = R0.slice(); for (let k = 0; k < K; k++) R0[k] = Math.max(c[k], (c[(k + K - 1) % K] + c[(k + 1) % K]) / 2); }
    for (let v = 0; v < u; v++) { const x = X[v*3], y = X[v*3+1], z = X[v*3+2]; if (x * sg <= 0 || y < 0.07 || y > 0.205 || fw[v] < 0.3) continue; const [cx, cz] = ax(y); const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) || 1e-6; const tgt = R0[bin(dx, dz)] * (0.93 + 0.07 * Math.min(1, (y - 0.07) / 0.1)); if (r < tgt) { const k = tgt / r; X[v*3] = cx + dx * k; X[v*3+2] = cz + dz * k; } } }
  taubin(fw.map((f) => f * 0.4), 3);
 nrm();
  for (let i = 0; i < n; i++) { const v = wid[i]; P.set(X.subarray(v*3, v*3+3), i*3); const m = Math.max(fw[v], cw[v]); if (m > 0) { const a = [p.N[i*3], p.N[i*3+1], p.N[i*3+2]]; for (let k = 0; k < 3; k++) a[k] = a[k] * (1 - m) + NN[v*3+k] * m; const l = Math.hypot(...a) || 1; p.N.set(a.map((q) => q / l), i*3); } }
  return { welded: u, boot: fw.filter((f) => f > 0).length, crotch: cw.filter((f) => f > 0).length }; }
for (const p of parts) if (p.name === 'SuperHero_Male') console.log('shape', JSON.stringify(shapeBody(p)));
// ---- ld10 kit baked onto the skin: combat boots (lugged sole, welt, laces, eyelets), riggers belt, bloused trouser cuffs.
// Each piece is a separate skinned mesh; every vertex copies the skin weights of the nearest body vertex.
const body = parts.find((p) => p.name === 'SuperHero_Male'); const BN = body.P.length / 3;
const jiO = (nm) => oIdx[nm]; const footSet = new Set(['DEF-foot.L', 'DEF-foot.R', 'DEF-toe.L', 'DEF-toe.R'].map(jiO));
const footW = (i) => { let f = 0; for (let k = 0; k < 4; k++) if (footSet.has(body.J[i*4+k])) f += body.W[i*4+k]; return f; };
function nearest(x, y, z, ok) { let bi = -1, bd = 1e9; for (let i = 0; i < BN; i++) { if (ok && !ok(i)) continue; const dx = body.P[i*3] - x, dy = body.P[i*3+1] - y, dz = body.P[i*3+2] - z; const d = dx*dx + dy*dy + dz*dz; if (d < bd) { bd = d; bi = i; } } return bi; }
function Mesh() { return { pos: [], col: [], idx: [], v(x, y, z, c) { this.pos.push(x, y, z); this.col.push(c[0], c[1], c[2]); return this.pos.length / 3 - 1; }, t(a, b2, c) { this.idx.push(a, b2, c); }, q(a, b2, c, d) { this.idx.push(a, b2, c, a, c, d); } }; }
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((c) => Math.pow(c, 2.2));
function finish(m, name, ok) { const n = m.pos.length / 3; const N = new Float32Array(n * 3); for (let t = 0; t < m.idx.length; t += 3) { const [a, b2, c] = [m.idx[t], m.idx[t+1], m.idx[t+2]]; const e1 = [0, 1, 2].map((k) => m.pos[b2*3+k] - m.pos[a*3+k]), e2 = [0, 1, 2].map((k) => m.pos[c*3+k] - m.pos[a*3+k]); const cr = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]]; for (const q of [a, b2, c]) for (let k = 0; k < 3; k++) N[q*3+k] += cr[k]; }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i*3], N[i*3+1], N[i*3+2]) || 1; for (let k = 0; k < 3; k++) N[i*3+k] /= l; }
  const J = new Uint8Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const bi = nearest(m.pos[i*3], m.pos[i*3+1], m.pos[i*3+2], ok && ((j) => ok(j, i))); for (let k = 0; k < 4; k++) { J[i*4+k] = body.J[bi*4+k]; W[i*4+k] = body.W[bi*4+k]; } }
  return { name, P: new Float32Array(m.pos), N, C: new Float32Array(m.col), UV: null, I: m.idx.length > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx), J, W }; }
// radius profile (K bins round a centre, xz plane) of the body cross-section at height y
function section(y, keep, K) { const pts = []; for (let t = 0; t < body.I.length; t += 3) { const ids = [body.I[t], body.I[t+1], body.I[t+2]]; for (let e = 0; e < 3; e++) { const a = ids[e], c = ids[(e + 1) % 3]; const ya = body.P[a*3+1], yc = body.P[c*3+1]; if ((ya - y) * (yc - y) > 0 || ya === yc) continue; const s = (y - ya) / (yc - ya); const x = body.P[a*3] + s * (body.P[c*3] - body.P[a*3]), z = body.P[a*3+2] + s * (body.P[c*3+2] - body.P[a*3+2]); if (keep(x, z)) pts.push([x, z]); } }
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length; return { cx, cz, R: profile(pts, cx, cz, K) }; }
function profile(pts, cx, cz, K) { const R = new Float32Array(K); for (const [x, z] of pts) { const b2 = ((Math.round(Math.atan2(z - cz, x - cx) / (2 * Math.PI) * K) % K) + K) % K; R[b2] = Math.max(R[b2], Math.hypot(x - cx, z - cz)); }
  for (let it = 0; it < K; it++) { let ch = false; for (let k = 0; k < K; k++) if (!R[k]) { const a = R[(k + K - 1) % K], c = R[(k + 1) % K]; if (a || c) { R[k] = a && c ? (a + c) / 2 : a || c; ch = true; } } if (!ch) break; }
  for (let it = 0; it < 2; it++) { const c = R.slice(); for (let k = 0; k < K; k++) R[k] = 0.25 * c[(k + K - 1) % K] + 0.5 * c[k] + 0.25 * c[(k + 1) % K]; } return R; }
const ang = (k, K) => (k / K) * 2 * Math.PI;
const extra = [];
{ // boots
  const m = Mesh(); const RUB = hex(0x101010), WELT = hex(0x1b1815), LACE = hex(0x1d1b18), EYE = hex(0x3c3c3a);
  for (const sg of [-1, 1]) { const S2 = sg > 0 ? 'L' : 'R'; const fp = []; for (let i = 0; i < BN; i++) if (body.P[i*3] * sg > 0 && body.P[i*3+1] < 0.05 && footW(i) > 0.5) fp.push([body.P[i*3], body.P[i*3+2]]);
    const cx = fp.reduce((s, p) => s + p[0], 0) / fp.length, cz = fp.reduce((s, p) => s + p[1], 0) / fp.length; const K = 48; const R = profile(fp, cx, cz, K).map((r) => r + 0.006);
    const rings = [[0.0, -0.003, 0, RUB], [0.003, 0, 1, RUB], [0.011, 0, 1, RUB], [0.013, 0, 0, RUB], [0.029, 0.001, 0, RUB], [0.0305, 0.0035, 0, WELT], [0.037, 0.0035, 0, WELT], [0.038, -0.004, 0, WELT]];
    const ids = rings.map(([y, dr, lug, c]) => { const a = []; for (let k = 0; k < K; k++) { const th = ang(k, K); const r = R[k] + dr - (lug && (Math.floor(k / 2) % 2) ? 0.003 : 0); a.push(m.v(cx + Math.cos(th) * r, y, cz + Math.sin(th) * r, c)); } return a; });
    for (let j = 0; j < ids.length - 1; j++) for (let k = 0; k < K; k++) { const k2 = (k + 1) % K; m.q(ids[j][k], ids[j + 1][k], ids[j + 1][k2], ids[j][k2]); }
    const bc = m.v(cx, 0.0, cz, RUB), tc = m.v(cx, 0.036, cz, WELT); for (let k = 0; k < K; k++) { const k2 = (k + 1) % K; m.t(bc, ids[0][k2], ids[0][k]); m.t(tc, ids[ids.length - 1][k], ids[ids.length - 1][k2]); }
    // instep + shaft lacing path on the shaped upper
    const bx = P(OB.M['DEF-foot.' + S2]).x; const up = []; for (let i = 0; i < BN; i++) if (body.P[i*3] * sg > 0 && footW(i) + (body.P[i*3+1] < 0.21 ? 0.5 : 0) > 0.45 && Math.abs(body.P[i*3] - bx) < 0.011) up.push(i);
    const path = []; for (let z = 0.072; z >= 0.0; z -= 0.012) { let best = null; for (const i of up) if (Math.abs(body.P[i*3+2] - z) < 0.008 && (!best || body.P[i*3+1] > best[1])) best = [body.P[i*3], body.P[i*3+1], body.P[i*3+2]]; if (best) path.push(best); }
    for (let y = 0.11; y <= 0.19; y += 0.013) { let best = null; for (const i of up) if (Math.abs(body.P[i*3+1] - y) < 0.0065 && body.P[i*3+2] > -0.03 && (!best || body.P[i*3+2] > best[2])) best = [body.P[i*3], body.P[i*3+1], body.P[i*3+2]]; if (best) path.push(best); }
    { const ok2 = path.filter((p) => p[1] > 0.06).sort((a, c) => a[1] - c[1]); path.length = 0; for (const p of ok2) { const l = path[path.length - 1]; if (!l || (p[1] - l[1] > 0.006 && p[2] <= l[2] + 0.004)) path.push(p); } } // ld11: monotonic toe->shin lacing line (r10 path jumped to the sole and back = doubled eyelets/laces)
    // resample every 1.6 cm along the path
    const st = [path[0]]; let acc = 0; for (let i = 1; i < path.length; i++) { const a = path[i - 1], c = path[i]; const L = Math.hypot(c[0]-a[0], c[1]-a[1], c[2]-a[2]); let s = 0.016 - acc; while (s <= L) { const t = s / L; st.push([a[0] + (c[0]-a[0]) * t, a[1] + (c[1]-a[1]) * t, a[2] + (c[2]-a[2]) * t]); s += 0.016; } acc = L - (s - 0.016); }
    const nrmAt = (i) => { const a = st[Math.max(0, i - 1)], c = st[Math.min(st.length - 1, i + 1)]; const t = [c[0]-a[0], c[1]-a[1], c[2]-a[2]]; const n = [0, -t[2], t[1]]; const l = Math.hypot(...n) || 1; return n.map((x) => x / l); };
    const E = st.map((p, i) => { const n = nrmAt(i); const w = 0.0115 + 0.002 * (i / st.length); return [-1, 1].map((sd) => [p[0] + sd * w + n[0] * 0.0012, p[1] + n[1] * 0.0012, p[2] + n[2] * 0.0012, n]); });
    const disc = (c, n, r0, r1, col) => { const u0 = [1, 0, 0]; const w = [n[1]*u0[2]-n[2]*u0[1], n[2]*u0[0]-n[0]*u0[2], n[0]*u0[1]-n[1]*u0[0]]; const S = 6, a = []; for (let k = 0; k < S; k++) { const th = ang(k, S); for (const r of [r0, r1]) a.push(m.v(c[0] + (u0[0]*Math.cos(th) + w[0]*Math.sin(th)) * r + n[0]*0.0008, c[1] + (u0[1]*Math.cos(th) + w[1]*Math.sin(th)) * r + n[1]*0.0008, c[2] + (u0[2]*Math.cos(th) + w[2]*Math.sin(th)) * r + n[2]*0.0008, col)); } for (let k = 0; k < S; k++) { const k2 = (k + 1) % S; m.q(a[k*2], a[k*2+1], a[k2*2+1], a[k2*2]); } };
    const tube = (a, c, n, r, col) => { const d = [c[0]-a[0], c[1]-a[1], c[2]-a[2]]; const s1 = [d[1]*n[2]-d[2]*n[1], d[2]*n[0]-d[0]*n[2], d[0]*n[1]-d[1]*n[0]]; const l = Math.hypot(...s1) || 1; const sv = s1.map((x) => x / l * r); const lift = n.map((x) => x * 0.0028); const corners = [[-1, 0], [0, 1], [1, 0], [0, -1]]; const A = [], C2 = []; for (const [p, q] of corners) { A.push(m.v(a[0] + sv[0]*p + n[0]*q*r + lift[0], a[1] + sv[1]*p + n[1]*q*r + lift[1], a[2] + sv[2]*p + n[2]*q*r + lift[2], col)); C2.push(m.v(c[0] + sv[0]*p + n[0]*q*r + lift[0], c[1] + sv[1]*p + n[1]*q*r + lift[1], c[2] + sv[2]*p + n[2]*q*r + lift[2], col)); } for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; m.q(A[k], C2[k], C2[k2], A[k2]); } };
    E.forEach((pr) => pr.forEach((e) => disc(e, e[3], 0.0012, 0.0028, EYE)));
    for (let i = 0; i < E.length - 1; i++) { const n = E[i][0][3]; tube(E[i][0], E[i + 1][1], n, 0.0013, LACE); tube(E[i][1], E[i + 1][0], n, 0.0013, LACE); }
    tube(E[0][0], E[0][1], E[0][0][3], 0.0013, LACE); // bottom bar
    const top = E[E.length - 1]; const n = top[0][3]; const mid = [(top[0][0] + top[1][0]) / 2, (top[0][1] + top[1][1]) / 2 + 0.002, (top[0][2] + top[1][2]) / 2]; tube(top[0], mid, n, 0.0013, LACE); tube(top[1], mid, n, 0.0013, LACE); // knot
    tube(mid, [mid[0] + sg * 0.012, mid[1] - 0.03, mid[2] + 0.008], n, 0.0012, LACE); tube(mid, [mid[0] - sg * 0.004, mid[1] - 0.034, mid[2] + 0.009], n, 0.0012, LACE); // tucked ends
    console.log('boot', S2, 'path', path.length, 'eyelets', E.length * 2); }
  extra.push(finish(m, 'Boots', (j) => body.P[j*3+1] < 0.25 && footW(j) + (body.P[j*3+1] < 0.2 ? 0.6 : 0) > 0.3)); }
{ // riggers belt (4.4 cm nylon webbing) with a cobra-style buckle at the front
  const m = Mesh(); const NY = hex(0x1e1f1b), BK = hex(0x2a2a29); const K = 64; const sc = section(0.977, () => true, K); const R = sc.R.map((r) => r + 0.0045);
  const rows = [[0.955, 0], [0.955, 0.004], [0.999, 0.004], [0.999, 0]]; const ids = rows.map(([y, d]) => { const a = []; for (let k = 0; k < K; k++) { const th = ang(k, K); a.push(m.v(sc.cx + Math.cos(th) * (R[k] + d), y, sc.cz + Math.sin(th) * (R[k] + d), NY)); } return a; });
  for (let j = 0; j < 4; j++) for (let k = 0; k < K; k++) { const k2 = (k + 1) % K; m.q(ids[j][k], ids[(j + 1) % 4][k], ids[(j + 1) % 4][k2], ids[j][k2]); }
  const kf = Math.round(K / 4); const fz = sc.cz + R[kf] + 0.004; const box = (x0, x1, y0, y1, z0, z1, c) => { const v = []; for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) v.push(m.v(x, y, z, c)); const f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]; for (const [a, b2, c2, d] of f) m.q(v[a], v[b2], v[c2], v[d]); };
  box(sc.cx - 0.03, sc.cx + 0.03, 0.952, 1.002, fz - 0.002, fz + 0.007, BK); box(sc.cx - 0.004, sc.cx + 0.004, 0.958, 0.996, fz + 0.007, fz + 0.009, BK);
  extra.push(finish(m, 'Belt', (j) => Math.abs(body.P[j*3+1] - 0.977) < 0.03)); }
{ // bloused trouser cuffs over the boot tops
  const m = Mesh(); const C0 = [1, 1, 1]; const K = 32;
  for (const sg of [-1, 1]) { const keep = (x) => x * sg > 0; const s0 = section(0.186, keep, K), s1 = section(0.222, keep, K), s2 = section(0.258, keep, K); const NR = 6; const ids = [];
    for (let j = 0; j <= NR; j++) { const t = j / NR, y = 0.186 + 0.072 * t; const A = t < 0.5 ? s0 : s1, Bs = t < 0.5 ? s1 : s2, u2 = t < 0.5 ? t * 2 : (t - 0.5) * 2; const cx = A.cx + (Bs.cx - A.cx) * u2, cz = A.cz + (Bs.cz - A.cz) * u2; const a = [];
      const bulge = Math.pow(Math.sin(Math.PI * t), 0.8) * (t < 0.75 ? 1 : 1 - (t - 0.75) * 2.2);
      for (let k = 0; k < K; k++) { const th = ang(k, K); const r = A.R[k] + (Bs.R[k] - A.R[k]) * u2 + 0.0015 + 0.0055 * bulge + 0.002 * bulge * Math.sin(7 * th + 3 * t + sg) + 0.0015 * Math.sin(13 * th - 5 * t); a.push(m.v(cx + Math.cos(th) * r, y - 0.004 * bulge * (0.5 + 0.5 * Math.sin(5 * th)), cz + Math.sin(th) * r, C0)); } ids.push(a); }
    for (let j = 0; j < NR; j++) for (let k = 0; k < K; k++) { const k2 = (k + 1) % K; m.q(ids[j][k], ids[j + 1][k], ids[j + 1][k2], ids[j][k2]); } }
  extra.push(finish(m, 'Cuff', (j) => body.P[j*3+1] > 0.15 && body.P[j*3+1] < 0.3)); }

{ // ---- tactical gloves (ld11): ONE glove shell over the hand (+2.5 mm), smoothed (Taubin) so the low-poly fingers read round; the knuckle
  // guard, proximal finger pads and back-of-hand pad are soft displacements of that shell (no separate domes); a velcro wrist cuff with
  // a raised strap is part of the same mesh. COLOR_0 = (shade, part, t): part 0..0.4 = fabric -> moulded armour blend, 0.5 = cuff,
  // t = finger joint coordinate on the shell / velcro strap mask on the cuff. The body's own hand + wrist triangles under the shell are removed.
  const m = Mesh(); const handRe = /hand|f_|thumb/; const SIDE = (nm) => nm.endsWith('.L') ? 1 : nm.endsWith('.R') ? -1 : 0;
  const hJ = new Map(); OB.J.forEach((j, i) => { const nm = j.getName(); if (handRe.test(nm)) hJ.set(i, SIDE(nm)); });
  const faJ = new Map([[oIdx['DEF-forearm.L'], 1], [oIdx['DEF-forearm.R'], -1]]);
  const vJ = [], vW = [], vE = []; let curE = null; const V2 = (x, y, z, sh, part, t, J4, W4) => { const i = m.v(x, y, z, [sh, part, t]); vJ[i] = J4; vW[i] = W4; vE[i] = curE(x, y, z); return i; };
  globalThis.__gloveSel = new Uint8Array(BN);
  for (const sg of [1, -1]) { const S2 = sg > 0 ? 'L' : 'R'; const wr = P(OB.M['DEF-hand.' + S2]); const map2 = new Int32Array(BN).fill(-1);
    const finT = (i) => { let bi = -1, bw = 0; for (let k = 0; k < 4; k++) if (body.W[i*4+k] > bw) { bw = body.W[i*4+k]; bi = body.J[i*4+k]; } const nm = OB.J[bi].getName(); const mm = nm.match(/(f_\w+|thumb)\.0(\d)/); if (!mm) return 0; const p0 = P(OB.M[nm]); const nx = OB.J.find((j) => j.getName() === nm.replace('.0' + mm[2], '.0' + (+mm[2] + 1))); const p1 = nx ? P(OB.M[nx.getName()]) : null; const L = p1 ? p1.distanceTo(p0) : 0.028; const d = p1 ? p1.clone().sub(p0).normalize() : new THREE.Vector3(sg, 0, 0); const v = new THREE.Vector3(body.P[i*3], body.P[i*3+1], body.P[i*3+2]).sub(p0); return Math.min(0.99, Math.max(0.01, (+mm[2] - 1 + v.dot(d) / L) / 3)); };
    const sel = []; const hw = new Float32Array(BN); for (let i = 0; i < BN; i++) { let h = 0, fa = 0; for (let k = 0; k < 4; k++) { const j = body.J[i*4+k], w = body.W[i*4+k]; if (hJ.get(j) === sg) h += w; if (faJ.get(j) === sg) fa += w; } hw[i] = h; const along = (body.P[i*3] - wr.x) * sg; if (h > 0.01 || (fa > 0 && along > -0.058 && along < 0.02)) { sel.push(i); globalThis.__gloveSel[i] = 1; } }
    const inS = new Uint8Array(BN); sel.forEach((i) => (inS[i] = 1)); const nb = new Map(); sel.forEach((i) => nb.set(i, new Set())); const edgeCnt = new Map();
    for (let t = 0; t < body.I.length; t += 3) { const tri = [body.I[t], body.I[t+1], body.I[t+2]]; if (!tri.every((i) => inS[i])) continue; for (let e = 0; e < 3; e++) { const a = tri[e], c = tri[(e + 1) % 3]; nb.get(a).add(c); nb.get(c).add(a); const key = a < c ? a + '_' + c : c + '_' + a; edgeCnt.set(key, (edgeCnt.get(key) || 0) + 1); } }
    const bnd = new Uint8Array(BN); for (const [key, c] of edgeCnt) if (c === 1) { const [a, c2] = key.split('_').map(Number); bnd[a] = bnd[c2] = 1; }
    const SP = new Map(sel.map((i) => [i, [body.P[i*3], body.P[i*3+1], body.P[i*3+2]]]));
    for (let it = 0; it < 12; it++) for (const f of [0.5, -0.53]) { const nx = new Map(); for (const i of sel) { const p = SP.get(i); const ns = nb.get(i); if (bnd[i] || !ns.size || hw[i] < 0.6) { nx.set(i, p); continue; } const a = [0, 0, 0]; for (const j of ns) { const q = SP.get(j); a[0] += q[0]; a[1] += q[1]; a[2] += q[2]; } const n = ns.size; nx.set(i, [p[0] + f * (a[0] / n - p[0]), p[1] + f * (a[1] / n - p[1]), p[2] + f * (a[2] / n - p[2])]); } for (const [i, p] of nx) SP.set(i, p); }
    // soft armour bumps (bind pose: fingers along x, back of the hand +y)
    const bumps = []; for (const f of ['index', 'middle', 'ring', 'pinky']) { const p1 = P(OB.M['DEF-f_' + f + '.01.' + S2]), p2 = P(OB.M['DEF-f_' + f + '.02.' + S2]); bumps.push([p1.x - sg * 0.005, p1.z, 0.0125, 0.0135, 0.0042]); bumps.push([(p1.x + p2.x) / 2, p1.z, 0.0095, 0.0078, 0.0024]); }
    bumps.push([wr.x + sg * 0.055, wr.z - 0.002, 0.021, 0.026, 0.0026]);
    for (const i of sel) { const p = SP.get(i); const nY = body.N[i*3+1]; const dors = Math.min(1, Math.max(0, (nY - 0.15) / 0.35)); let hgt = 0, am = 0; if (dors > 0) for (const [bx, bz, rx, rz, H] of bumps) { const q = 1 - ((p[0] - bx) / rx) ** 2 - ((p[2] - bz) / rz) ** 2; if (q <= 0) continue; const qq = Math.min(1, q); hgt = Math.max(hgt, H * (1 - (1 - qq) ** 2) * dors); am = Math.max(am, Math.min(1, q / 0.3) * dors); }
      const off = 0.0025 + hgt; curE = () => [body.N[i*3], body.N[i*3+1], body.N[i*3+2]]; map2[i] = V2(p[0] + body.N[i*3] * off, p[1] + body.N[i*3+1] * off, p[2] + body.N[i*3+2] * off, 1 - 0.08 * am, 0.4 * am, finT(i), Array.from(body.J.slice(i*4, i*4+4)), Array.from(body.W.slice(i*4, i*4+4))); }
    for (let t = 0; t < body.I.length; t += 3) { const a = map2[body.I[t]], b2 = map2[body.I[t+1]], c = map2[body.I[t+2]]; if (a >= 0 && b2 >= 0 && c >= 0) m.t(a, b2, c); }
    // wrist cuff with an integral raised velcro strap over the back of the wrist (no separate strip, so nothing can poke through it)
    const K = 36; const prof = (x0) => { const pts = []; for (let i = 0; i < BN; i++) { if (body.P[i*3] * sg <= 0 || Math.abs(body.P[i*3] - x0) > 0.007) continue; let fa = 0, h = 0; for (let k = 0; k < 4; k++) { const j = body.J[i*4+k]; if (faJ.get(j) === sg) fa += body.W[i*4+k]; if (hJ.get(j) === sg) h += body.W[i*4+k]; } if (fa + h < 0.5) continue; pts.push([body.P[i*3+1], body.P[i*3+2]]); } return profile(pts, wr.y, wr.z, K); };
    const al = [-0.064, -0.06, -0.052, -0.022, -0.013, -0.009]; const xs = al.map((a) => wr.x + sg * a), Rs0 = xs.map((x) => prof(x)); const Rs = Rs0.map((R, r) => R.map((v, k) => Math.max(v, (Rs0[r - 1] || R)[k], (Rs0[r + 1] || R)[k])));
    const rd = [0.0016, 0.0032, 0.0037, 0.0037, 0.0032, 0.0016];
    const near = (x, y, z) => { const bi = nearest(x, y, z, (j) => { let s2 = 0; for (let k = 0; k < 4; k++) { const jj = body.J[j*4+k]; if (faJ.get(jj) === sg || hJ.get(jj) === sg) s2 += body.W[j*4+k]; } return s2 > 0.5; }); return [Array.from(body.J.slice(bi*4, bi*4+4)), Array.from(body.W.slice(bi*4, bi*4+4))]; };
    const tabK = (k) => { const u = k / K; const a = Math.min(1, Math.max(0, (u + 0.04) / 0.04)) * Math.min(1, Math.max(0, (0.34 - u) / 0.04)); const u2 = u - 1; const b2 = Math.min(1, Math.max(0, (u2 + 0.04) / 0.04)) * Math.min(1, Math.max(0, (0.34 - u2) / 0.04)); return Math.max(a, b2); };
    curE = (x, y, z) => [0, y - wr.y, z - wr.z]; const ring = []; xs.forEach((x, r) => { const a = []; for (let k = 0; k < K; k++) { const th = ang(k, K); const tm = (r >= 1 && r <= 4) ? tabK(k) * (r === 1 || r === 4 ? 0.6 : 1) : 0; const R = Rs[r][k] + rd[r] + 0.0018 * tm; const y = wr.y + Math.cos(th) * R, z = wr.z + Math.sin(th) * R; const [J4, W4] = near(x, y, z); a.push(V2(x, y, z, 0.9, 0.5, tm, J4, W4)); } ring.push(a); });
    for (let r = 0; r < ring.length - 1; r++) for (let k = 0; k < K; k++) { const k2 = (k + 1) % K; if (sg > 0) m.q(ring[r][k], ring[r][k2], ring[r + 1][k2], ring[r + 1][k]); else m.q(ring[r][k], ring[r + 1][k], ring[r + 1][k2], ring[r][k2]); }
  }
  { let fl = 0; for (let t = 0; t < m.idx.length; t += 3) { const [a, b2, c] = [m.idx[t], m.idx[t+1], m.idx[t+2]]; const e1 = [0, 1, 2].map((k) => m.pos[b2*3+k] - m.pos[a*3+k]), e2 = [0, 1, 2].map((k) => m.pos[c*3+k] - m.pos[a*3+k]); const cr = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]]; let d = 0; for (const q of [a, b2, c]) d += cr[0]*vE[q][0] + cr[1]*vE[q][1] + cr[2]*vE[q][2]; if (d < 0) { m.idx[t+1] = c; m.idx[t+2] = b2; fl++; } } console.log('glove tris flipped', fl, '/', m.idx.length / 3); }
  const n = m.pos.length / 3; const g = finish(m, 'Gloves', () => true); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { g.J[i*4+k] = vJ[i][k]; g.W[i*4+k] = vW[i][k]; } extra.push(g); }
{ // remove the body's hand/wrist triangles that the glove shell replaces
  const keep = []; let cut = 0; for (let t = 0; t < body.I.length; t += 3) { if (__gloveSel[body.I[t]] && __gloveSel[body.I[t+1]] && __gloveSel[body.I[t+2]]) { cut++; continue; } keep.push(body.I[t], body.I[t+1], body.I[t+2]); } body.I = new Uint16Array(keep); console.log('body tris cut under gloves', cut); }
{ // merge: Cuff into Body (uv -1 marks it), Boots + Belt + Gloves into one 'Kit' mesh (_PART 0 boots, .5 belt, 1 glove) -> 5 skinned draws
  const cat = (list, name) => { const nv = list.reduce((s, p) => s + p.P.length / 3, 0); const o = { name, P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), C: new Float32Array(nv * 3), J: new Uint8Array(nv * 4), W: new Float32Array(nv * 4), PART: new Float32Array(nv), UV: null }; const I = []; let off = 0;
    for (const p of list) { const n = p.P.length / 3; o.P.set(p.P, off * 3); o.N.set(p.N, off * 3); if (p.C) o.C.set(p.C, off * 3); o.J.set(p.J, off * 4); o.W.set(p.W, off * 4); o.PART.fill(p.name === 'Gloves' ? 1 : p.name === 'Belt' ? 0.5 : 0, off, off + n); for (const i of p.I) I.push(i + off); off += n; }
    o.I = nv > 65535 ? new Uint32Array(I) : new Uint16Array(I); return o; };
  const get = (n) => extra.find((e) => e.name === n); const kit = cat([get('Boots'), get('Belt'), get('Gloves')], 'Kit');
  const cuff = get('Cuff'); const n0 = body.P.length / 3, nc = cuff.P.length / 3; const grow = (a, b2, k) => { const o = new a.constructor(a.length + b2.length); o.set(a); o.set(b2, a.length); return o; };
  body.P = grow(body.P, cuff.P); body.N = grow(body.N, cuff.N); body.J = grow(body.J, cuff.J); body.W = grow(body.W, cuff.W); body.UV = grow(body.UV, new Float32Array(nc * 2).fill(-1)); body.I = new Uint16Array([...body.I, ...Array.from(cuff.I, (i) => i + n0)]);
  extra.length = 0; extra.push(kit); }
console.log(extra.map((e) => e.name + ' v' + e.P.length / 3 + ' t' + e.I.length / 3).join(', '));
parts.push(...extra);


// ---- write into the old doc
const root = old.getRoot(); const buf = root.listBuffers()[0];
const mannequin = root.listNodes().find((n) => n.getName() === 'Mannequin'); const parent = mannequin.getParentNode ? mannequin.getParentNode() : null;
const scene = root.listScenes()[0]; let par = null; for (const n of root.listNodes()) if (n.listChildren().includes(mannequin)) par = n;
const oldMesh = mannequin.getMesh(); mannequin.dispose(); oldMesh.listPrimitives().forEach((p) => { p.listAttributes().forEach((a) => a.dispose()); p.getIndices() && p.getIndices().dispose(); p.dispose(); }); oldMesh.dispose();
root.listMaterials().forEach((m) => m.dispose());
async function texFrom(file, size, fmt) { let img = sharp(fs.readFileSync(SRC + file)).resize(size, size); img = fmt === 'png' ? img.png({ compressionLevel: 9, palette: false }) : img.jpeg({ quality: 82, mozjpeg: true }); const data = await img.toBuffer(); return old.createTexture(file.replace(/\.png$/, '')).setImage(new Uint8Array(data)).setMimeType(fmt === 'png' ? 'image/png' : 'image/jpeg'); }
const mats = {};
mats.body = old.createMaterial('M_Body').setBaseColorTexture(await texFrom(SKIN, 1024, 'jpg')).setNormalTexture(await texFrom('T_Superhero_Male_Normal.png', 1024, 'jpg')).setRoughnessFactor(0.6).setMetallicFactor(0);
const eyeTex = await (async () => { const { data, info } = await sharp(fs.readFileSync(SRC + 'T_Eye_Brown.png')).removeAlpha().resize(256, 256).raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 3) { const r = data[i], g = data[i+1], bl = data[i+2]; const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl); if (mx > 175 && mx - mn < 60) { const k = 0.8; data[i] = Math.min(255, r * k + 6); data[i+1] = g * k; data[i+2] = bl * k - 4; } } const out = await sharp(data, { raw: { width: 256, height: 256, channels: 3 } }).resize(128, 128).jpeg({ quality: 85 }).toBuffer(); return old.createTexture('T_Eye').setImage(new Uint8Array(out)).setMimeType('image/jpeg'); })();
mats.eyes = old.createMaterial('M_Eyes').setBaseColorTexture(eyeTex).setRoughnessFactor(0.25).setMetallicFactor(0);
mats.hair = old.createMaterial('M_Hair').setBaseColorTexture(await texFrom('T_Hair_1_BaseColor.png', 512, 'jpg')).setRoughnessFactor(0.85).setMetallicFactor(0).setBaseColorFactor([0.16, 0.12, 0.09, 1]);
mats.boots = old.createMaterial('M_Boots').setRoughnessFactor(0.75).setMetallicFactor(0).setDoubleSided(true); mats.belt = old.createMaterial('M_Belt').setRoughnessFactor(0.85).setMetallicFactor(0); mats.cuff = old.createMaterial('M_Cuff').setRoughnessFactor(0.9).setMetallicFactor(0);
mats.gloves = old.createMaterial('M_Gloves').setRoughnessFactor(0.8).setMetallicFactor(0).setDoubleSided(true);
mats.kit = old.createMaterial('M_Kit').setRoughnessFactor(0.8).setMetallicFactor(0).setDoubleSided(true);
const nameOf = { SuperHero_Male: 'Body', Eyes: 'Eyes', Eyebrows: 'Brows', Kit: 'Kit' };
for (const p of parts) { const nm = nameOf[p.name] || 'Hair'; const mat = nm === 'Body' ? mats.body : nm === 'Eyes' ? mats.eyes : nm === 'Boots' ? mats.boots : nm === 'Belt' ? mats.belt : nm === 'Cuff' ? mats.cuff : nm === 'Gloves' ? mats.gloves : nm === 'Kit' ? mats.kit : mats.hair;
  const acc = (arr, type) => old.createAccessor().setArray(arr).setType(type).setBuffer(buf);
  const prim = old.createPrimitive().setAttribute('POSITION', acc(p.P, 'VEC3')).setAttribute('NORMAL', acc(p.N, 'VEC3')).setAttribute('JOINTS_0', acc(p.J, 'VEC4')).setAttribute('WEIGHTS_0', acc(p.W, 'VEC4')).setIndices(acc(p.I.length > 65535 ? new Uint32Array(p.I) : new Uint16Array(p.I), 'SCALAR')).setMaterial(mat);
  if (p.UV) prim.setAttribute('TEXCOORD_0', acc(p.UV, 'VEC2')); if (p.PART) prim.setAttribute('_PART', acc(new Uint8Array(Array.from(p.PART, (x) => Math.round(x * 255))), 'SCALAR').setNormalized(true)); if (p.C && nm !== 'Cuff') prim.setAttribute('COLOR_0', acc(new Uint8Array(Array.from(p.C, (x) => Math.round(Math.min(1, x) * 255))), 'VEC3').setNormalized(true));
  const mesh = old.createMesh(nm).addPrimitive(prim); const node = old.createNode(nm).setMesh(mesh).setSkin(oskin); if (par) par.addChild(node); else scene.addChild(node); }
await io.write(OUT, old); console.log('wrote', OUT, fs.statSync(OUT).size);
