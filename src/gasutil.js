// r18 helpers: merge many static primitives into one mesh per material, canvas helpers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mkCanvas } from './gasatlas.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4();
export class Merger {
  constructor(name = 'gas') { this.name = name; this.lists = new Map(); this.mats = new Map(); this.tris = 0; }
  mat(key, material) { this.mats.set(key, material); return key; }
  add(key, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, uv = null, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo : geo; _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz); _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    if (uv) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, uv[0] + U.getX(i) * uv[2], uv[1] + U.getY(i) * uv[3]); }
    if (!this.lists.has(key)) this.lists.set(key, []); this.lists.get(key).push(g); return g;
  }
  box(key, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, uv = null) { return this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z, ry, rx, rz, uv); }
  cyl(key, rt, rb, h, seg, x, y, z, rx = 0, rz = 0, ry = 0, open = false) { return this.add(key, new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), x, y, z, ry, rx, rz); }
  plane(key, w, h, x, y, z, ry = 0, rx = 0, uv = null, rz = 0) { return this.add(key, new THREE.PlaneGeometry(w, h), x, y, z, ry, rx, rz, uv); }
  sphere(key, r, x, y, z, ws = 10, hs = 6, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) { return this.add(key, new THREE.SphereGeometry(r, ws, hs), x, y, z, ry, rx, rz, null, sx, sy, sz); }
  build(parent, extra = {}) {
    const out = [];
    for (const [key, list] of this.lists) {
      const mat = this.mats.get(key); if (!mat) { console.warn('Merger: no material for ' + key); continue; }
      const geo = mergeGeometries(list, false); if (!geo) continue; list.forEach((g) => g.dispose());
      const m = new THREE.Mesh(geo, mat); m.name = this.name + '_' + key; m.frustumCulled = false; if (mat.transparent) m.renderOrder = 2; if (extra.receive !== false) m.receiveShadow = false; parent.add(m); out.push(m);
      this.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
    this.lists.clear(); return out;
  }
}
export function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0, envMapIntensity: o.env ?? 0.3, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.ei ?? 1, map: o.map || null, transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite ?? true }); }
export function basic(color, o = {}) { return new THREE.MeshBasicMaterial({ color, map: o.map || null, transparent: !!o.transparent, opacity: o.opacity ?? 1, toneMapped: o.toneMapped ?? false, side: o.side ?? THREE.FrontSide, blending: o.blending ?? THREE.NormalBlending, depthWrite: o.depthWrite ?? true }); }
export function canvasTexture(w, h, draw, o = {}) { const c = mkCanvas(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); } return t; }
export function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
