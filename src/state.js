import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export const G = { scene: null, camera: null, solids: [], boxes: [], doors: [], people: [], lit: [], lights: [], flick: [], time: 0, stats: null, settings: null, playing: false, events: [], shake: 0 };
export const A = { tex: {}, models: {} };
export const TEX = ['worn_tile_floor','long_white_tiles','concrete_wall_006','dirty_concrete','mc_floor_wet','painted_metal_shutter','blue_metal_plate','ph_walnut','dark_brick_wall','rusty_painted_metal','rough_concrete','acg_cloth'];
export const MODELS = ['fp_arms','ol_m4a1','ol_ak47','ol_makarov','ol_shotgun','mc_pistol','mc_light','ar_carbine_base','service_pistol','glock_service','cardboard_box_01','mounted_fluorescent_lights','power_box_01','metal_trash_can','WetFloorSign_01','plastic_crate_03','korean_fire_extinguisher_01','fire_alarm','metal_toolbox','wooden_crate_01','plastic_bottle_gallon','plastic_monobloc_chair_01','trashbag','survivor_commuter_lo','survivor_woman_lo','survivor_worker_lo','mc_shotgun','agent_rig','gear_helmet','gear_carrier'];
export async function loadAssets(q, prog) {
  const res = q === 'low' ? '512' : '1k'; const tl = new THREE.TextureLoader(); const gl = new GLTFLoader();
  const jobs = []; let done = 0; const total = TEX.length * 3 + MODELS.length; const tick = () => prog && prog(++done / total);
  for (const s of TEX) for (const m of ['diff','nor','arm']) jobs.push(new Promise((ok) => tl.load('assets/tex/' + res + '/' + s + '_' + m + '.jpg', (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (m === 'diff') t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; (A.tex[s] ||= {})[m] = t; tick(); ok(); }, undefined, () => { console.warn('tex fail', s); tick(); ok(); })));
  const lm = (m, k = 0) => new Promise((ok) => gl.load('assets/models/' + m + '.glb' + (k ? '?r=' + k : ''), (g) => { A.models[m] = g; ok(); }, undefined, () => { if (k < 2) lm(m, k + 1).then(ok); else { console.warn('model fail', m); ok(); } }));
  for (const m of MODELS) jobs.push(lm(m).then(tick));
  await Promise.all(jobs);
}
const mc = new Map();
export function pbr(set, { rx = 1, ry = 1, color = 0xffffff, rough = null, metal = 0, ns = 1, env = 0.15 } = {}) {
  rx = Math.max(0.25, Math.round(rx * 4) / 4); ry = Math.max(0.25, Math.round(ry * 4) / 4);
  const k = [set, rx, ry, color, rough, metal, ns, env].join('|'); if (mc.has(k)) return mc.get(k);
  const T = A.tex[set] || {}; const cl = (t) => { if (!t) return null; const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; };
  const arm = cl(T.arm);
  const m = new THREE.MeshStandardMaterial({ map: cl(T.diff), normalMap: cl(T.nor), roughnessMap: rough === null ? arm : null, aoMap: arm, aoMapIntensity: 0.7, color, roughness: rough ?? 1, metalness: metal, envMapIntensity: env });
  m.normalScale.set(ns, ns); mc.set(k, m); return m;
}
export function model(name, { h = null, w = null, x = 0, y = 0, z = 0, ry = 0, parent = null, shadow = false } = {}) {
  const g = A.models[name]; const o = new THREE.Group(); if (!g) return o;
  const c = g.scene.clone(true); c.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = shadow; if (m.material) m.material.envMapIntensity = 0.2; } });
  o.add(c); const bb = new THREE.Box3().setFromObject(c); const sz = bb.getSize(new THREE.Vector3());
  let s = 1; if (h) s = h / sz.y; else if (w) s = w / Math.max(sz.x, sz.z); c.scale.multiplyScalar(s);
  const ctr = bb.getCenter(new THREE.Vector3()); c.position.set(-ctr.x * s, -bb.min.y * s, -ctr.z * s);
  o.position.set(x, y, z); o.rotation.y = ry; (parent || G.scene).add(o); return o;
}
export function addBox(x1, z1, x2, z2, y2 = 3) { G.boxes.push({ x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), y2 }); }
export function collide(p, r) {
  for (let it = 0; it < 2; it++) {
    for (const b of G.boxes) { const cx = Math.max(b.x1, Math.min(p.x, b.x2)), cz = Math.max(b.z1, Math.min(p.z, b.z2)); const dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) { if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; } else { const o = [p.x - b.x1, b.x2 - p.x, p.z - b.z1, b.z2 - p.z]; const i = o.indexOf(Math.min(...o)); if (i === 0) p.x = b.x1 - r; else if (i === 1) p.x = b.x2 + r; else if (i === 2) p.z = b.z1 - r; else p.z = b.z2 + r; } } }
    for (const d of G.doors) { const s = d.segment(); const vx = s.bx - s.ax, vz = s.bz - s.az; const L2 = vx * vx + vz * vz; let t = ((p.x - s.ax) * vx + (p.z - s.az) * vz) / L2; t = Math.max(0, Math.min(1, t)); const cx = s.ax + vx * t, cz = s.az + vz * t; const dx = p.x - cx, dz = p.z - cz; const dd = Math.hypot(dx, dz); const rr = r + 0.04; if (dd < rr && dd > 1e-6) { p.x = cx + dx / dd * rr; p.z = cz + dz / dd * rr; } }
  }
  return p;
}
export function blocked(x, z, r) { const p = { x, z }; collide(p, r); return Math.hypot(p.x - x, p.z - z) > 0.002; }
const rc = new THREE.Raycaster(); const _d = new THREE.Vector3();
export function losClear(a, b) { _d.subVectors(b, a); const L = _d.length(); if (L < 0.01) return true; rc.set(a, _d.divideScalar(L)); rc.far = L - 0.05; rc.near = 0.02; return rc.intersectObjects(G.solids, false).length === 0; }
export function raycastSolids(o, d, far = 80) { rc.set(o, d); rc.near = 0.02; rc.far = far; return rc.intersectObjects(G.solids, false)[0] || null; }
export function litAt(x, z) { let L = 0; for (const s of G.lit) { if (s.on && !s.on()) continue; const d = Math.hypot(x - s.x, z - s.z); if (d < s.r) L = Math.max(L, 1 - d / s.r); } return L; }
export function emit(type, x, z, data = {}) { G.events.push({ type, x, z, t: G.time, ...data }); }
