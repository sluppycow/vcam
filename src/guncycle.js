// Gun action + brass/mag debris for the first-person weapons (r17).
// Moving parts (pistol slides, carbine bolt + dust cover, shotgun fore-end) are driven in gun space, and
// spent casings / dropped magazines become pooled world-space props that fall, bounce and settle on the floor.
import * as THREE from 'three';
import { G, raycastSolids } from './state.js';
import { AU } from './audio.js';

const V3 = THREE.Vector3; const DOWN = new V3(0, -1, 0); const _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _off = new V3(), _s = new V3();
// ---------- shared casing kit: low-poly lathes, real dimensions (9x18 Makarov / 9x19, 5.56x45, 12ga 2-3/4in hull) ----------
const lathe = (p, seg) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
let K = null;
function kit() { if (K) return K;
  const brass = new THREE.MeshStandardMaterial({ color: 0xa8843f, metalness: 1, roughness: 0.34, envMapIntensity: 0.8 });
  const hullM = new THREE.MeshStandardMaterial({ color: 0x6e1612, roughness: 0.62, metalness: 0 });
  K = { brass, hullM,
    p9: lathe([[0.0001, 0], [0.0049, 0], [0.005, 0.0011], [0.0043, 0.0013], [0.0043, 0.0021], [0.0048, 0.0024], [0.0047, 0.018], [0.0042, 0.018], [0.0042, 0.002]], 8),
    r556: lathe([[0.0001, 0], [0.0048, 0], [0.0048, 0.0011], [0.004, 0.0014], [0.004, 0.0024], [0.0047, 0.003], [0.0045, 0.036], [0.0032, 0.039], [0.0031, 0.0445], [0.0027, 0.0445]], 8),
    hull: lathe([[0.0101, 0.0155], [0.0101, 0.069], [0.0085, 0.0702], [0.0001, 0.0705]], 10),
    head: lathe([[0.0001, 0], [0.0109, 0], [0.0109, 0.0016], [0.0104, 0.0018], [0.0104, 0.0158], [0.0101, 0.0158]], 10) };
  return K; }
const LEN = { p9: 0.018, r556: 0.0445, hull: 0.0705 }, RAD = { p9: 0.0049, r556: 0.0048, hull: 0.0108 };
// ---------- bodies (casings + mags share the same little integrator) ----------
const CAS = [], MAX_CAS = 16; let casI = 0; const MAGS = [], MAX_MAG = 4; let magI = 0;
function body(o) { return { o, v: new V3(), w: new V3(), life: 0, half: 0.005, floor: 0, b: 0, maxB: 2, e: 0.3, rest: true, sl: 1, q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), lay: null, snd: null }; }
function casSlot() { if (CAS.length < MAX_CAS) { const k = kit(); const g = new THREE.Group(); const m = {}; for (const n of ['p9', 'r556']) { m[n] = new THREE.Mesh(k[n], k.brass); m[n].position.y = -LEN[n] / 2; g.add(m[n]); } const h = new THREE.Group(); h.add(new THREE.Mesh(k.hull, k.hullM), new THREE.Mesh(k.head, k.brass)); h.position.y = -LEN.hull / 2; g.add(h); m.hull = h; g.userData.m = m; g.traverse((o) => { o.frustumCulled = o.isMesh ? true : o.frustumCulled; }); G.scene.add(g); const s = body(g); CAS.push(s); return s; }
  const s = CAS[casI]; casI = (casI + 1) % MAX_CAS; return s; }
function floorAt(p) { const h = raycastSolids(_v.copy(p), DOWN, 4); return h && h.point.y > 0 && h.point.y < p.y - 0.05 ? h.point.y : 0; } /* the walkable floor is y=0 and isn't in G.solids; counters/crates are */
// one wall probe per spawn along the throw: brass/mags bounce off shelving and walls instead of passing through
function wallFor(s) { const hv = _w.set(s.v.x, 0, s.v.z); const L = hv.length(); s.wall = null; if (L < 0.05) return; const h = raycastSolids(s.o.position, hv.multiplyScalar(1 / L), 2.5); if (h && h.face) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); n.y = 0; if (n.lengthSq() > 0.1) s.wall = { p: h.point.clone(), n: n.normalize() }; } }
// viewmodel space (= camera space, vmCam sits at the origin) -> world, keeping the on-screen spot and apparent size
function vmToWorld(pVm, out) { const vc = G.vmCam, cam = G.camera; const d = pVm.length(); _w.copy(pVm).project(vc); const cp = cam.getWorldPosition(new V3()); const dir = new V3(_w.x, _w.y, 0.5).unproject(cam).sub(cp).normalize();
  const k = Math.tan(THREE.MathUtils.degToRad(vc.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); return out.copy(cp).addScaledVector(dir, Math.max(0.1, d * k)); }
function camQ() { return G.camera.getWorldQuaternion(new THREE.Quaternion()); }
const rnd = (a, b) => a + Math.random() * (b - a);
export function ejectCasing(gr, kind) { const A = gr.userData.act; if (!A || !A.port || !G.vmCam) return; gr.updateMatrixWorld(true); const s = casSlot(); const m = s.o.userData.m; for (const n in m) m[n].visible = n === kind;
  const pv = gr.localToWorld(A.port.clone()); vmToWorld(pv, s.o.position); const cq = camQ(); const gq = gr.getWorldQuaternion(new THREE.Quaternion());
  s.o.quaternion.copy(cq).multiply(gq).multiply(_q.setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2)); // lies across the bore as it leaves the port
  const R = new V3(1, 0, 0).applyQuaternion(gq).applyQuaternion(cq), U = new V3(0, 1, 0).applyQuaternion(gq).applyQuaternion(cq), B = new V3(0, 0, 1).applyQuaternion(gq).applyQuaternion(cq);
  const hv = kind === 'hull' ? 0.55 : 1; s.v.copy(R).multiplyScalar(rnd(1.7, 2.6) * hv).addScaledVector(U, rnd(1.2, 2.0) * hv).addScaledVector(B, rnd(0.15, 0.6));
  s.w.set(rnd(-28, 28), rnd(-6, 6), rnd(-28, 28)).multiplyScalar(kind === 'hull' ? 0.5 : 1); s.half = RAD[kind]; s.floor = floorAt(s.o.position); wallFor(s); s.b = 0; s.maxB = 3; s.e = kind === 'hull' ? 0.22 : 0.38; s.rest = false; s.life = 5; s.lay = 'h'; s.kind = kind; s.o.visible = true; }
export function dropMag(gr, mag, empty) { if (!G.vmCam || !mag || !mag.isMesh) return; mag.updateWorldMatrix(true, false); let s;
  if (MAGS.length < MAX_MAG) { const pv = new THREE.Group(); G.scene.add(pv); s = body(pv); MAGS.push(s); } else { s = MAGS[magI]; magI = (magI + 1) % MAX_MAG; }
  const pv = s.o; if (!pv.userData.inner || pv.userData.inner.geometry !== mag.geometry) { if (pv.userData.inner) pv.remove(pv.userData.inner); const inn = new THREE.Mesh(mag.geometry, mag.material); pv.add(inn); pv.userData.inner = inn; }
  const inn = pv.userData.inner; const g = mag.geometry; if (!g.boundingBox) g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()), sz = g.boundingBox.getSize(new V3());
  const p = new V3(), q = new THREE.Quaternion(), sc = new V3(); mag.matrixWorld.decompose(p, q, sc); inn.scale.copy(sc); inn.position.copy(c).multiply(sc).negate();
  vmToWorld(c.clone().applyMatrix4(mag.matrixWorld), pv.position); const cq = camQ(); pv.quaternion.copy(cq).multiply(q);
  const ext = sz.clone().multiply(sc); ext.set(Math.abs(ext.x), Math.abs(ext.y), Math.abs(ext.z)); const ax = ext.x <= ext.y && ext.x <= ext.z ? 'x' : ext.y <= ext.z ? 'y' : 'z'; s.thin = new V3(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0); s.half = ext[ax] / 2 + 0.002;
  const gq = gr.getWorldQuaternion(new THREE.Quaternion()); const D = new V3(0, -1, 0).applyQuaternion(gq).applyQuaternion(cq), B = new V3(0, 0, 1).applyQuaternion(gq).applyQuaternion(cq);
  s.v.copy(D).multiplyScalar(empty ? 1.1 : 0.7).addScaledVector(B, rnd(0, 0.25)); s.w.set(rnd(-2.5, 2.5), rnd(-1.5, 1.5), rnd(-3, 3)); s.floor = floorAt(pv.position); wallFor(s); s.b = 0; s.maxB = 2; s.e = 0.22; s.rest = false; s.life = 7; s.lay = 'v'; s.kind = 'mag'; pv.visible = true; inn.visible = true; }
function sound(s) { const pos = s.o.position.toArray(); const loud = s.b === 1 ? 1 : 0.5;
  if (s.kind === 'mag') AU.play('fs_pipe', { pos, vol: 0.32 * loud, rate: 1.7, dur: 0.25, verb: 0.05, muffle: false });
  else if (s.kind === 'hull') AU.play('fs_brass' + (1 + (Math.random() * 3 | 0)), { pos, vol: 0.14 * loud, rate: 0.55, verb: 0.05, muffle: false });
  else AU.play('fs_brass' + (1 + (Math.random() * 3 | 0)), { pos, vol: 0.33 * loud, verb: 0.05, muffle: false }); }
function settle(s) { s.rest = true; s.sl = 0; s.v.y = 0; s.q0.copy(s.o.quaternion);
  if (s.lay === 'h') { const a = new V3(0, 1, 0).applyQuaternion(s.q0); const t = new V3(a.x, 0, a.z); if (t.lengthSq() < 1e-4) t.set(1, 0, 0); t.normalize(); s.q1.setFromUnitVectors(a, t).multiply(s.q0); }
  else { const a = s.thin.clone().applyQuaternion(s.q0); s.q1.setFromUnitVectors(a, new V3(0, a.y >= 0 ? 1 : -1, 0)).multiply(s.q0); } }
function step(s, dt) { if (!s.o.visible) return; s.life -= dt; if (s.life <= 0) { s.o.visible = false; return; }
  if (s.rest) { if (s.sl < 1) { s.sl = Math.min(1, s.sl + dt * 9); s.o.quaternion.slerpQuaternions(s.q0, s.q1, s.sl); } const f = Math.max(0, 1 - dt * 7); s.v.x *= f; s.v.z *= f; s.o.position.x += s.v.x * dt; s.o.position.z += s.v.z * dt; s.o.position.y += (s.floor + s.half - s.o.position.y) * Math.min(1, dt * 20); if (s.lay === 'h' && s.sl >= 1 && (Math.abs(s.v.x) + Math.abs(s.v.z)) > 0.05) s.o.rotateY(dt * 0); return; }
  s.v.y -= 9.8 * dt; s.o.position.addScaledVector(s.v, dt); if (s.wall) { const W = s.wall; const d = _v.copy(s.o.position).sub(W.p).dot(W.n); if (d < s.half) { s.o.position.addScaledVector(W.n, s.half - d); const vn = s.v.dot(W.n); if (vn < 0) { s.v.addScaledVector(W.n, -1.4 * vn); s.v.multiplyScalar(0.6); if (s.kind !== 'mag') sound(s); } } } _e.set(s.w.x * dt, s.w.y * dt, s.w.z * dt); s.o.quaternion.multiply(_q.setFromEuler(_e));
  if (s.o.position.y < s.floor + s.half) { s.o.position.y = s.floor + s.half; s.b++; sound(s);
    if (s.b >= s.maxB || Math.abs(s.v.y) < 0.7) { s.v.multiplyScalar(0.35); settle(s); } else { s.v.y = -s.v.y * s.e; s.v.x *= 0.55; s.v.z *= 0.55; s.w.multiplyScalar(0.45); } } }
export function updDebris(dt) { if (G.gcFreeze) return; for (const s of CAS) step(s, dt); for (const s of MAGS) step(s, dt); }
export function debrisStep(total) { for (let t = 0; t < total - 1e-6; t += 1 / 120) { for (const s of CAS) step(s, 1 / 120); for (const s of MAGS) step(s, 1 / 120); } } /* test harness: advance brass/mags in fixed steps while G.gcFreeze holds them */
export function debrisStats() { return { casings: CAS.filter((s) => s.o.visible).length, casPool: CAS.length, mags: MAGS.filter((s) => s.o.visible).length, magPool: MAGS.length }; }
// ---------- moving parts ----------
function gbox(gr, o, gi) { const b = new THREE.Box3(); o.traverse((m) => { if (m.isMesh) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(_m.multiplyMatrices(gi, m.matrixWorld))); } }); return b; }
function prep(gr, o, gi) { o.userData.mg0 = new THREE.Matrix4().multiplyMatrices(gi, o.matrixWorld); o.userData.pgi = new THREE.Matrix4().multiplyMatrices(gi, o.parent.matrixWorld).invert(); return o; }
// place a part at its rest pose + a gun-space offset, optionally rotated about a gun-space hinge
function setPart(o, dz, ang = 0, axis = null, pivot = null) { const M = _m.copy(o.userData.mg0); if (ang) { _m2.makeTranslation(-pivot.x, -pivot.y, -pivot.z); M.premultiply(_m2); _m2.makeRotationAxis(axis, ang); M.premultiply(_m2); _m2.makeTranslation(pivot.x, pivot.y, pivot.z); M.premultiply(_m2); } if (dz) { _m2.makeTranslation(0, 0, dz); M.premultiply(_m2); } o.matrix.multiplyMatrices(o.userData.pgi, M); o.matrix.decompose(o.position, o.quaternion, o.scale); }
export function rigParts(gr, key) { const U = gr.userData; gr.updateMatrixWorld(true); const gi = new THREE.Matrix4().copy(gr.matrixWorld).invert(); const find = (re) => { let f = null; gr.traverse((o) => { if (!f && re.test(o.name)) f = o; }); return f; };
  const A = { t: 9, pt: 9, locked: false, lockPend: false, lid: 0, lidOpen: false };
  if (key === 'pistol' || key === 'service' || key === 'g17' || key === 'm9') {
    const re = key === 'pistol' ? /^Slide$/ : key === 'service' ? /^glock_slide$/ : key === 'g17' ? /^pistol_slide$/ : /^service_pistol_slide_a$/;
    const sl = find(re); if (sl) { prep(gr, sl, gi); const b = gbox(gr, sl, gi), L = b.max.z - b.min.z, H = b.max.y - b.min.y; A.slide = sl; A.travel = Math.min(0.034, L * 0.2); A.port = new V3(b.max.x - 0.002, b.max.y - H * 0.35, b.max.z - L * 0.4); } A.per = 0.07; A.cas = 'p9';
  } else if (key === 'carbine' || key === 'dmr') {
    const ej = find(/^Ejector$/), lid = find(/^Ejector_Lid$/); if (ej) { const b = gbox(gr, ej, gi); const cz = (b.min.z + b.max.z) / 2, cy = (b.min.y + b.max.y) / 2; A.port = new V3(b.max.x - 0.004, cy, cz);
      if (lid) { prep(gr, lid, gi); const lb = gbox(gr, lid, gi); A.lidO = lid; A.lidPivot = new V3(lb.max.x, lb.min.y, (lb.min.z + lb.max.z) / 2); A.lidAxis = new V3(0, 0, 1); }
      const px = (A.lidPivot ? A.lidPivot.x : b.max.x) - 0.0045, WL = 0.05, WH = 0.015; const win = new THREE.Mesh(new THREE.BoxGeometry(0.002, WH, WL), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9, metalness: 0 })); win.position.set(px - 0.0012, cy, cz); win.visible = false; gr.add(win);
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.0022, WH * 0.8, 1), new THREE.MeshStandardMaterial({ color: 0x8c8c8e, metalness: 0.95, roughness: 0.28 })); bm.position.set(px, cy, cz); bm.name = 'r17_bolt'; bm.frustumCulled = false; bm.visible = false; gr.add(bm); A.bolt = bm; A.win = win; A.wz = [cz - WL / 2, cz + WL / 2]; A.travel = 0.03; }
    A.per = key === 'dmr' ? 0.08 : 0.065; A.cas = 'r556';
  } else if (key === 'mp5') {
    const bm = find(/^MP5_Bolt$/), ch = find(/^Charging_Handle$/), pe = find(/^Ejection_Port$/);
    if (pe) { const b = gbox(gr, pe, gi); A.port = new V3(b.max.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2); }
    if (bm) { prep(gr, bm, gi); A.slide = bm; A.travel = 0.030; }
    if (ch) { prep(gr, ch, gi); A.ch = ch; A.chTravel = 0.062; }
    A.per = 0.055; A.cas = 'p9';
  } else if (key === 'ak74') {
    const pe = find(/^Ejection_Port$/);
    if (pe) { const b = gbox(gr, pe, gi); const cz = (b.min.z + b.max.z) / 2, cy = (b.min.y + b.max.y) / 2; A.port = new V3(b.max.x, cy, cz);
      const px = b.max.x - 0.003, WL = 0.064, WH = 0.015;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.002, WH, WL), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9, metalness: 0 })); win.position.set(px - 0.001, cy, cz); gr.add(win);
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.0026, WH * 0.82, 1), new THREE.MeshStandardMaterial({ color: 0x7c8086, metalness: 0.92, roughness: 0.30 })); bm.position.set(px, cy, cz); bm.name = 'r26_ak_bolt'; bm.frustumCulled = false; gr.add(bm);
      A.bolt = bm; A.win = win; A.wz = [cz - WL / 2, cz + WL / 2]; A.travel = 0.042; }
    A.per = 0.075; A.cas = 'r556';
  } else if (key === 'shotgun') { const pe = find(/^Ejection_Port$/); if (pe) { const b = gbox(gr, pe, gi); A.port = new V3(b.max.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2); } if (U.pump) { prep(gr, U.pump, gi); A.pump = U.pump; A.travel = 0.085; } A.cas = 'hull'; }
  U.act = A; return A; }
// shot fired: start the cycle, lock open on the last round, throw the brass (pump guns throw it when the fore-end comes back)
export function actFire(W, gr, ammoLeft) { const A = gr.userData.act; if (!A) return; A.t = 0; if (A.slide || A.bolt) { A.lockPend = ammoLeft <= 0; ejectCasing(gr, A.cas); } if (A.lidO) A.lidOpen = true; if (A.pump) { A.pt = 0; A.ej = false; A.snd = false; } else if (!A.slide && !A.bolt) ejectCasing(gr, A.cas); }
// slide stop / bolt catch pressed (empty reload): carrier slams home
export function actRelease(gr) { const A = gr.userData.act; if (!A || !A.locked) return; A.locked = false; A.t = A.per * 0.38; }
export function animAction(W, gr, dt) { const A = gr.userData.act; if (!A) return; A.t += dt; A.pt += dt; if (G.gcT != null) { A.t = G.gcT; A.pt = G.gcT; } /* test harness: pin the action at a time after the shot */ const s = W.state[W.cur];
  if (A.locked && !W.rl && s.ammo > 0) A.locked = false;
  const part = A.slide || A.bolt; if (part) { const back = A.per * 0.38, fwd = A.per * 0.62, t = A.t; let x;
    if (A.lockPend && t >= back) { A.locked = true; A.lockPend = false; }
    if (A.locked) x = 1; else x = t < back ? Math.sin(t / back * Math.PI / 2) : t < back + fwd ? 1 - Math.pow((t - back) / fwd, 2) : 0;
    if (A.rackK) x = Math.max(x, A.rackK);
    if (A.slide) setPart(part, x * A.travel); else { const f0 = A.wz[0] + x * A.travel, len = Math.max(0.0005, A.wz[1] - f0); part.scale.z = len; part.position.z = f0 + len / 2; } }
  if (A.ch) { const ck = A.chK || 0; setPart(A.ch, ck * A.chTravel, ck > 0.8 ? 0.42 : 0, new V3(0, 0, 1), new V3(-0.013, 0.033, -0.252 + ck * A.chTravel)); }
  if (A.lidO) { A.lid += ((A.lidOpen ? 1 : 0) - A.lid) * Math.min(1, dt * 40); if (A.lid > 0.001) setPart(A.lidO, 0, -1.75 * A.lid, A.lidAxis, A.lidPivot); if (A.bolt) A.bolt.visible = A.win.visible = A.lid > 0.6; }
  if (A.pump) { if (W.rl) A.pt = 9; const t = A.pt; if (t < 0.55) { const T0 = 0.2, T1 = 0.32, T2 = 0.35, T3 = 0.47; let x = 0; if (t > T0 && t < T1) x = 0.5 - 0.5 * Math.cos((t - T0) / (T1 - T0) * Math.PI); else if (t >= T1 && t < T2) x = 1; else if (t >= T2 && t < T3) x = 0.5 + 0.5 * Math.cos((t - T2) / (T3 - T2) * Math.PI);
      if (t > T0 && !A.snd) { A.snd = true; AU.play('mc_slide2', { vol: 0.5, rate: 0.72 }); } if (t > T1 - 0.02 && !A.ej) { A.ej = true; ejectCasing(gr, 'hull'); }
      setPart(A.pump, x * A.travel); } } }
