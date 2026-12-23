// Realistic low-poly police vehicles for VCAM: a Ford Police Interceptor Utility style cruiser and a Lenco BearCat style armoured truck.
// Each vehicle is built from primitives merged per material, so each one costs only a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3();
export class Batch {
  constructor() { this.b = new Map(); }
  // add(geo, key, [x,y,z], [rx,ry,rz]?, [sx,sy,sz]?)
  add(geo, key, p = [0, 0, 0], r = null, s = null) {
    if (geo.index) geo = geo.toNonIndexed(); for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    E.set(...(r || [0, 0, 0])); Q.setFromEuler(E); M4.compose(V.set(...p), Q, S1.set(...(s || [1, 1, 1]))); geo.applyMatrix4(M4);
    if (!this.b.has(key)) this.b.set(key, []); this.b.get(key).push(geo); return this;
  }
  box(key, w, h, d, p, r, s) { return this.add(new THREE.BoxGeometry(w, h, d), key, p, r, s); }
  cyl(key, rt, rb, h, seg, p, r, s) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), key, p, r, s); }
  // side profile extrusion: pts are [z, y] pairs (counter-clockwise), extruded across the width w centred on x=0; optional width taper at the top is not supported
  profile(key, pts, w, bevel = 0, holes = null) {
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)); sh.closePath();
    // optional holes ([z,y] loops) cut right through the extrusion, e.g. a hollow cabin behind side glass
    for (const hp of holes || []) { const h = new THREE.Path(); hp.forEach(([z, y], i) => i ? h.lineTo(-z, y) : h.moveTo(-z, y)); h.closePath(); sh.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 2 });
    g.translate(0, 0, -(w - 2 * bevel) / 2); g.rotateY(Math.PI / 2); // shape x = -z, so +90deg about Y maps shape x to +z: profile z stays as authored (it was mirrored before)
    return this.add(g, key);
  }
  build(parent, mats, { shadow = false } = {}) {
    const out = {}; let tris = 0;
    for (const [k, list] of this.b) { const g = mergeGeometries(list, false); if (!g) continue; const m = new THREE.Mesh(g, mats[k]); m.receiveShadow = true; m.castShadow = shadow; m.name = 'veh_' + k; parent.add(m); out[k] = m; tris += g.attributes.position.count / 3; }
    out.tris = tris; return out;
  }
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// soft contact shadow blob under a vehicle
let blobTex = null;
export function contactShadow(parent, w, l, y = 0.012) {
  if (!blobTex) blobTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,0.85)'); r.addColorStop(0.6, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.9 })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1; parent.add(m); return m;
}
// ---------- emergency light flash patterns ----------
// returns [left, right] brightness 0..1 for a fast double-flash wig-wag
export function flashPattern(t) {
  const ph = (t * 1.35) % 1; const dbl = (u) => (u < 0.08 || (u > 0.13 && u < 0.22)) ? 1 : (u < 0.13 || u < 0.27) ? 0.25 : 0.02;
  return ph < 0.5 ? [dbl(ph * 2), 0.02] : [0.02, dbl((ph - 0.5) * 2)];
}
const lin = (hex) => new THREE.Color(hex);
// a light-bar lens material driven by main.js through color.setHex (kept compatible with the old G.lightbar contract)
export function lensMat(kind, side) {
  const m = new THREE.MeshBasicMaterial({ color: 0x300000, toneMapped: false });
  const on = kind === 'r' ? lin(0xff1810) : lin(0x1840ff), off = kind === 'r' ? lin(0x3a0606) : lin(0x060a3a);
  m.color.setHex = function () { const f = flashPattern(performance.now() / 1000)[side]; this.copy(off).lerp(on, Math.min(1, f * 1.1)); return this; };
  m.color.setHex(0); return m;
}
export function drivePoliceLights(lights) {
  // wrap intensity writes from main.js so the point lights follow the same fast pattern
  lights.forEach((l, i) => { if (!l || l.userData.vehWrapped) return; l.userData.vehWrapped = true; let base = l.intensity || 22;
    Object.defineProperty(l, 'intensity', { configurable: true, set(v) { base = v || base; }, get() { const f = flashPattern(performance.now() / 1000);
      if (lights.length > 1) return base * f[i]; l.color.setHex(f[0] >= f[1] ? 0xff1810 : 0x1840ff); return base * Math.max(f[0], f[1]); } });
  });
}

// ---------- shared parts ----------
const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
let vehEnv = null;
export function vehicleEnv() {
  if (vehEnv) return vehEnv;
  const t = canvasTex(512, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a1f2a'); g.addColorStop(0.42, '#3c4350'); g.addColorStop(0.5, '#26292d'); g.addColorStop(0.62, '#151618'); g.addColorStop(1, '#070707');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // canopy fluorescent tubes: bright cool strips overhead
    for (const [x, y, ww, hh] of [[30, 62, 120, 12], [200, 50, 150, 14], [390, 66, 100, 11], [120, 96, 70, 8], [330, 92, 60, 8]]) { c.fillStyle = '#ffffff'; c.shadowColor = '#dfeaff'; c.shadowBlur = 18; c.fillRect(x, y, ww, hh); }
    c.shadowBlur = 0;
    // warm storefront glow on the horizon
    const r = c.createRadialGradient(440, 128, 4, 440, 128, 70); r.addColorStop(0, 'rgba(255,190,120,0.35)'); r.addColorStop(1, 'rgba(255,190,120,0)'); c.fillStyle = r; c.fillRect(360, 60, 160, 140);
    const b = c.createRadialGradient(60, 130, 4, 60, 130, 60); b.addColorStop(0, 'rgba(120,160,255,0.6)'); b.addColorStop(1, 'rgba(120,160,255,0)'); c.fillStyle = b; c.fillRect(0, 70, 130, 120);
  });
  t.mapping = THREE.EquirectangularReflectionMapping; vehEnv = t; return t;
}
// wheel: tyre along X axis, with rim, hub and (optional) tread blocks. r = radius, w = width
function wheel(B, x, y, z, r, w, { rim = 'rim', spokes = 5, tread = 0, rimR = 0.58 } = {}) {
  const sg = r > 0.45 ? 20 : 16; const side = Math.sign(x) || 1;
  B.cyl('tire', r, r, w, sg, [x, y, z], [0, 0, Math.PI / 2]);
  // sidewall bulge rings
  for (const s of [-1, 1]) B.cyl('tire', r * 0.97, r * 0.9, w * 0.06, sg, [x + s * w * 0.5, y, z], [0, 0, Math.PI / 2]);
  const xo = x + side * (w * 0.5 + 0.004);
  B.cyl('dark', r * rimR * 1.04, r * rimR * 1.04, 0.01, sg, [xo - side * 0.004, y, z], [0, 0, Math.PI / 2]);
  B.add(new THREE.TorusGeometry(r * rimR, r * 0.035, 4, sg), rim, [xo, y, z], [0, Math.PI / 2, 0]);
  B.cyl('dark', r * rimR * 0.92, r * rimR * 0.92, 0.012, sg, [xo - side * 0.012, y, z], [0, 0, Math.PI / 2]);
  B.cyl(rim, r * 0.17, r * 0.19, 0.05, 10, [xo - side * 0.0, y, z], [0, 0, Math.PI / 2]);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2 + 0.3; const rr = r * rimR * 0.5; B.box(rim, 0.025, r * rimR * 0.8, r * 0.13, [xo - side * 0.006, y + Math.sin(a) * rr, z + Math.cos(a) * rr], [a - Math.PI / 2 + Math.PI / 2, 0, 0]); }
  if (r > 0.45) for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2 + 0.3 + Math.PI / spokes; B.cyl('dark', r * 0.025, r * 0.025, 0.012, 6, [xo, y + Math.sin(a) * r * 0.2, z + Math.cos(a) * r * 0.2], [0, 0, Math.PI / 2]); }
  if (tread) for (let i = 0; i < tread; i++) { const a = (i / tread) * Math.PI * 2; B.box('tire', w * 0.92, r * 0.05, r * 0.16, [x, y + Math.sin(a) * r * 1.005, z + Math.cos(a) * r * 1.005], [a, 0, 0]); }
}
// flat decal quad facing +X (side=1) or -X (side=-1); mirror U on the left so text reads correctly
function sideDecal(B, key, side, x, y, z, w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  B.add(g, key, [x + side * 0.006, y, z], [0, side * Math.PI / 2, 0]);
}
function faceDecal(B, key, dir, x, y, z, w, h) { // dir=+1 faces +Z, -1 faces -Z
  const g = new THREE.PlaneGeometry(w, h);
  B.add(g, key, [x, y, z + dir * 0.006], [0, dir > 0 ? 0 : Math.PI, 0]);
}


// ---------- lofted body surfaces (rounded cross sections along the length: gives real hood / roof / bumper curvature at a few hundred triangles) ----------
// station: { z, yb, yt, w (half width), rc (shoulder radius), crown }. mode 'closed' = full body ring with end caps, 'roof' = open arch from shoulder to shoulder
function ringHalf(w, yb, yt, rc, crown) {
  const ys = yt - rc, db = Math.min(0.14, Math.max(0.02, (ys - yb) * 0.45));
  const h = [[0, yb], [w * 0.84, yb], [w * 0.97, yb + db * 0.35], [w, yb + db], [w, ys]];
  for (const a of [Math.PI / 6, Math.PI / 3]) h.push([w - rc + rc * Math.cos(a), ys + rc * Math.sin(a)]);
  h.push([w - rc, yt], [(w - rc) * 0.5, yt + crown * 0.8], [0, yt + crown]); return h;
}
export function loft(st, mode = 'closed') {
  const rings = st.map((k) => { const h = ringHalf(k.w, k.yb, k.yt, k.rc, k.crown); let r;
    if (mode === 'roof') { const t = h.slice(4); r = t.concat(t.slice(0, -1).reverse().map(([x, y]) => [-x, y])); }
    else r = h.concat(h.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
    return r; });
  const n = rings[0].length, pos = [], idx = [];
  rings.forEach((r, i) => r.forEach(([x, y]) => pos.push(x, y, st[i].z)));
  const closed = mode === 'closed', jm = closed ? n : n - 1;
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < jm; j++) { const j1 = (j + 1) % n, a = i * n + j, b = i * n + j1, c = (i + 1) * n + j, d = (i + 1) * n + j1; idx.push(a, b, c, b, d, c); }
  if (closed) for (const [i, up] of [[0, false], [st.length - 1, true]]) { const base = pos.length / 3; let cx = 0, cy = 0; rings[i].forEach(([x, y]) => { cx += x; cy += y; }); cx /= n; cy /= n; pos.push(cx, cy, st[i].z); rings[i].forEach(([x, y]) => pos.push(x, y, st[i].z));
    for (let j = 0; j < n; j++) { const p = base + 1 + j, q = base + 1 + (j + 1) % n; if (up) idx.push(base, p, q); else idx.push(base, q, p); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const uv = new Float32Array(pos.length / 3 * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const lerpTab = (tab, z, k) => { for (let i = 0; i < tab.length - 1; i++) { const a = tab[i], b = tab[i + 1]; if (z >= a[0] && z <= b[0]) { const u = (z - a[0]) / (b[0] - a[0] || 1); return a[k] + (b[k] - a[k]) * u; } } return z < tab[0][0] ? tab[0][k] : tab[tab.length - 1][k]; };
// r23 vehicles: box with rounded / chamfered edges (seg 1 = chamfer, 2+ = smooth round)
Batch.prototype.rbox = function (key, w, h, d, r, p, rot, s, seg = 2) { return this.add(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), key, p, rot, s); };
// straight bar between two points (pillars, rails)
Batch.prototype.bar = function (key, a, b, t, d, up = [0, 1, 0]) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), L = A.distanceTo(Bv); const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), Bv.clone().sub(A).normalize(), new THREE.Vector3(...up));
  const q = new THREE.Quaternion().setFromRotationMatrix(m); const e = new THREE.Euler().setFromQuaternion(q); const mid = A.clone().add(Bv).multiplyScalar(0.5);
  return this.add(new THREE.BoxGeometry(t, d, L), key, mid.toArray(), [e.x, e.y, e.z]);
};
// quad from 4 corners (counter-clockwise seen from the outside), two triangles
Batch.prototype.quad = function (key, p0, p1, p2, p3) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)); g.computeVertexNormals(); return this.add(g, key);
};

// ======================= Police Interceptor Utility (Explorer based) =======================
// local frame: +Z = front, +X = right, ground y=0. Length 5.05, width 2.0, height 1.78, wheelbase 3.02, tyres 0.385
export function buildPoliceSUV(parent, { low = true } = {}) {
  const B = new Batch(); const g = new THREE.Group(); parent.add(g);
  const mkDecal = (side) => canvasTex(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(225,228,230,0.92)'; c.fillRect(0, 150, w, 16); c.fillStyle = 'rgba(196,160,60,0.95)'; c.fillRect(0, 168, w, 7);
    const mx = side > 0 ? 485 : 538; c.textAlign = 'center'; c.font = '900 100px Arial Black, Arial'; c.textBaseline = 'middle'; c.fillStyle = '#e6e9ec'; c.fillText('POLICE', mx, 84);
    c.font = 'bold 30px Arial'; c.fillStyle = '#cfd3d6'; c.fillText('EMERGENCY 911', mx, 214);
    c.fillStyle = '#d9b84a'; c.beginPath(); c.arc(905, 92, 44, 0, 7); c.fill(); c.fillStyle = '#1d2340'; c.beginPath(); c.arc(905, 92, 34, 0, 7); c.fill(); c.fillStyle = '#d9b84a'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('POLICE', 905, 93);
    for (const z of [1.52, -1.50]) { const u = side > 0 ? (2.05 - z) / 4.3 * w : (z + 2.25) / 4.3 * w; c.clearRect(u - 112, 0, 224, h); } // stripe stops at the wheel arches
  });
  const decalTex = mkDecal(1), decalTexL = mkDecal(-1);
  const hoodTex = canvasTex(512, 256, (c, w, h) => { c.font = '900 120px Arial Black, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8ebee'; c.fillText('POLICE', w / 2, h / 2); });
  const rearTex = canvasTex(512, 128, (c, w, h) => { c.font = '900 92px Arial Black, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8ebee'; c.fillText('POLICE', w / 2, h / 2 + 4); });
  const plateTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#e6e8e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c3d7a'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.fillText('EXEMPT', w / 2, 26); c.font = 'bold 60px Arial'; c.fillText('04 2110', w / 2, 82); });
  const mats = {
    black: phys({ color: 0x0d0f11, metalness: 0.35, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.06, envMap: vehicleEnv(), envMapIntensity: 0.7 }),
    white: phys({ color: 0xd9dcdf, metalness: 0.2, roughness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.08, envMap: vehicleEnv(), envMapIntensity: 0.6 }),
    trim: std({ color: 0x141517, metalness: 0.1, roughness: 0.75 }),
    dark: std({ color: 0x070707, metalness: 0.3, roughness: 0.6 }),
    tire: std({ color: 0x0c0c0d, roughness: 0.92 }),
    rim: std({ color: 0x6e7276, metalness: 0.85, roughness: 0.38 }),
    chrome: std({ color: 0x9a9ea3, metalness: 1, roughness: 0.28 }),
    glass: phys({ color: 0x05080c, metalness: 0.2, roughness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.02, envMap: vehicleEnv(), envMapIntensity: 0.9, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
    lens: phys({ color: 0xffffff, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMap: vehicleEnv(), envMapIntensity: 1.6, transparent: true, opacity: 0.28, depthWrite: false }),
    rotor: std({ color: 0x5a5d60, metalness: 0.9, roughness: 0.42 }),
    caliper: std({ color: 0x8e1210, metalness: 0.4, roughness: 0.45 }),
    dash: std({ color: 0x3a3c40, roughness: 0.85, emissive: 0x0b0c0e }),
    interior: std({ color: 0x2e3034, roughness: 0.9, emissive: 0x0c0e11 }),
    seat: std({ color: 0x3c3f45, roughness: 0.85, emissive: 0x0d0f12 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x2f7aa8, toneMapped: false }), // laptop screen glow
    gauge: new THREE.MeshBasicMaterial({ color: 0x8a5a1c, toneMapped: false }), // instrument cluster glow
    head: new THREE.MeshBasicMaterial({ color: 0xdfe9ff, toneMapped: false }),
    tail: new THREE.MeshBasicMaterial({ color: 0x8a0c0a, toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: 0x6a3a05, toneMapped: false }),
    lr: lensMat('r', 0), lb: lensMat('b', 1), lr2: lensMat('r', 1), lb2: lensMat('b', 0),
    barbase: std({ color: 0x0d0d0f, roughness: 0.5 }),
    decal: new THREE.MeshStandardMaterial({ map: decalTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    decalL: new THREE.MeshStandardMaterial({ map: decalTexL, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    roof: phys({ color: 0x0b0d0f, metalness: 0.45, roughness: 0.26, clearcoat: 1.0, clearcoatRoughness: 0.06, envMap: vehicleEnv(), envMapIntensity: 0.55, side: THREE.DoubleSide }),
    hood: new THREE.MeshStandardMaterial({ map: hoodTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    rear: new THREE.MeshStandardMaterial({ map: rearTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    plate: new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5 }),
  };
  // ---- lofted body: rounded cross sections, arched wheel openings, tapered nose and tail ----
  const wz = [1.52, -1.50], wr = 0.385, AR = 0.47;
  // z, yt (top), w (half width), rc (shoulder radius), crown, yb (underside)
  const TAB = [[-2.575, 1.04, 0.88, 0.13, 0.010, 0.52], [-2.50, 1.07, 0.97, 0.12, 0.010, 0.40], [-2.30, 1.07, 1.0, 0.13, 0.015, 0.33], [-1.9, 1.06, 1.0, 0.14, 0.02, 0.33], [0.9, 1.06, 1.0, 0.14, 0.02, 0.33], [1.25, 1.10, 1.0, 0.14, 0.03, 0.33], [1.8, 1.075, 0.995, 0.14, 0.035, 0.33], [2.3, 1.03, 0.975, 0.13, 0.03, 0.34], [2.47, 1.00, 0.94, 0.12, 0.03, 0.45], [2.545, 0.96, 0.84, 0.10, 0.02, 0.58]];
  const zs = new Set(TAB.map((t) => t[0])); for (const c of wz) for (const d of [-0.49, -0.45, -0.38, -0.27, -0.14, 0, 0.14, 0.27, 0.38, 0.45, 0.49]) zs.add(+(c + d).toFixed(3));
  const body = [...zs].sort((a, b) => a - b).map((z) => { let yb = lerpTab(TAB, z, 5); for (const c of wz) { const d = Math.abs(z - c); if (d < AR - 0.015) yb = Math.max(yb, wr + Math.sqrt(AR * AR - d * d)); } return { z, yb, yt: lerpTab(TAB, z, 1), w: lerpTab(TAB, z, 2), rc: lerpTab(TAB, z, 3), crown: lerpTab(TAB, z, 4) }; });
  B.add(loft(body), 'black');
  // bumper covers (black textured plastic) wrap round the corners
  B.add(loft([{ z: 2.36, yb: 0.34, yt: 0.70, w: 1.0, rc: 0.10, crown: 0 }, { z: 2.55, yb: 0.34, yt: 0.68, w: 0.995, rc: 0.10, crown: 0 }, { z: 2.66, yb: 0.36, yt: 0.64, w: 0.86, rc: 0.12, crown: 0 }, { z: 2.715, yb: 0.40, yt: 0.58, w: 0.60, rc: 0.08, crown: 0 }]), 'trim');
  B.add(loft([{ z: -2.30, yb: 0.34, yt: 0.72, w: 1.0, rc: 0.10, crown: 0 }, { z: -2.56, yb: 0.34, yt: 0.72, w: 0.99, rc: 0.10, crown: 0 }, { z: -2.65, yb: 0.36, yt: 0.68, w: 0.86, rc: 0.12, crown: 0 }, { z: -2.70, yb: 0.40, yt: 0.62, w: 0.62, rc: 0.08, crown: 0 }]), 'trim');
  // roof: thin painted skin with a crown, open underneath so the cabin shows through the glass
  B.add(loft([{ z: 0.64, yb: 0, yt: 1.725, w: 0.745, rc: 0.10, crown: 0.025 }, { z: 0.2, yb: 0, yt: 1.765, w: 0.755, rc: 0.10, crown: 0.03 }, { z: -0.9, yb: 0, yt: 1.78, w: 0.755, rc: 0.10, crown: 0.03 }, { z: -1.7, yb: 0, yt: 1.765, w: 0.74, rc: 0.10, crown: 0.028 }, { z: -2.04, yb: 0, yt: 1.715, w: 0.715, rc: 0.09, crown: 0.02 }], 'roof'), 'roof');
  // greenhouse pillars (tumblehome: narrower at the roof than at the belt)
  const px = (y) => 0.905 - (y - 1.10) * 0.27;
  for (const s of [-1, 1]) {
    B.bar('black', [s * 0.895, 1.10, 1.24], [s * 0.735, 1.67, 0.64], 0.07, 0.05, [0, 0, 1]); // A pillar (raked)
    B.bar('black', [s * 0.905, 1.10, -0.25], [s * 0.74, 1.67, -0.27], 0.05, 0.07, [0, 0, 1]); // B pillar
    B.bar('black', [s * 0.90, 1.10, -1.45], [s * 0.74, 1.67, -1.50], 0.04, 0.06, [0, 0, 1]); // C pillar
    B.bar('black', [s * 0.87, 1.10, -2.30], [s * 0.715, 1.66, -2.04], 0.07, 0.07, [0, 0, 1]); // D pillar / tailgate edge
    B.bar('black', [s * 0.745, 1.655, 0.64], [s * 0.725, 1.655, -2.04], 0.05, 0.035, [0, 0, 1]); // roof rail
    // side glass, following the tumblehome
    const q = (z, y) => [s * px(y) + s * 0.004, y, z];
    if (s > 0) B.quad('glass', q(1.06, 1.15), q(0.64, 1.64), q(-2.0, 1.64), q(-2.27, 1.15)); else B.quad('glass', q(-2.27, 1.15), q(-2.0, 1.64), q(0.64, 1.64), q(1.06, 1.15));
    // door shut lines, handles
    for (const z of [1.0, -0.22, -1.42]) B.box('dark', 0.006, 0.66, 0.012, [s * 1.004, 0.72, z]);
    for (const z of [0.62, -0.62]) B.box('black', 0.025, 0.035, 0.17, [s * 1.012, 0.93, z]);
    // mirrors: sculpted housing on a short stalk
    B.add(new THREE.SphereGeometry(0.5, 8, 6), 'black', [s * 1.07, 1.20, 0.98], [0, s * 0.12, 0], [0.10, 0.15, 0.22]); B.box('dark', 0.12, 0.035, 0.07, [s * 0.98, 1.14, 1.02]); B.box('chrome', 0.012, 0.085, 0.15, [s * 1.066, 1.20, 0.912]);
  }
  // windshield & rear glass (sloped, narrower at the top)
  B.quad('glass', [-0.87, 1.115, 1.235], [0.87, 1.115, 1.235], [0.71, 1.69, 0.655], [-0.71, 1.69, 0.655]);
  B.quad('glass', [0.84, 1.115, -2.285], [-0.84, 1.115, -2.285], [-0.69, 1.65, -2.03], [0.69, 1.65, -2.03]);
  B.bar('black', [-0.72, 1.69, 0.645], [0.72, 1.69, 0.645], 0.04, 0.05, [0, 1, 0]); B.bar('black', [-0.70, 1.665, -2.035], [0.70, 1.665, -2.035], 0.04, 0.05, [0, 1, 0]);
  // cowl vents + wiper park
  B.box('dark', 1.4, 0.015, 0.10, [0, 1.108, 1.27]);
  // interior hint, seen through the tinted glass: dash, steering wheel, front seats + headrests, rear bench, centre console
  B.box('dash', 1.56, 0.16, 0.42, [0, 1.12, 0.78]);
  B.add(new THREE.TorusGeometry(0.17, 0.022, 5, 14), 'interior', [-0.38, 1.28, 0.52], [-0.5, 0, 0]);
  for (const sx of [-0.40, 0.40]) {
    B.box('seat', 0.50, 0.12, 0.50, [sx, 0.98, 0.05]);
    B.box('seat', 0.50, 0.62, 0.12, [sx, 1.32, -0.24], [-0.18, 0, 0]);
    B.box('seat', 0.24, 0.16, 0.10, [sx, 1.68, -0.31]);
  }
  B.box('seat', 1.40, 0.12, 0.48, [0, 0.98, -0.95]); B.box('seat', 1.40, 0.55, 0.12, [0, 1.28, -1.22], [-0.15, 0, 0]);
  B.box('interior', 0.26, 0.30, 0.70, [0, 0.95, 0.10]); B.box('dash', 0.20, 0.16, 0.22, [0, 1.18, 0.05]); // console + laptop mount
  B.box('dash', 0.34, 0.02, 0.24, [0, 1.30, 0.08], [-0.3, 0, 0]); B.add(new THREE.PlaneGeometry(0.30, 0.19), 'screen', [0, 1.34, -0.035], [-0.3, Math.PI, 0]); // MDT laptop, lit screen
  B.add(new THREE.PlaneGeometry(0.20, 0.06), 'gauge', [-0.40, 1.185, 0.675], [0.1, Math.PI, 0]); B.box('gauge', 0.05, 0.03, 0.01, [0.0, 1.07, 0.575]); // cluster + radio glow
  for (let i = -3; i <= 3; i++) B.box('dark', 0.018, 0.52, 0.018, [i * 0.22, 1.28, -0.50]); B.box('dark', 1.50, 0.03, 0.03, [0, 1.55, -0.50]); B.box('dark', 1.50, 0.03, 0.03, [0, 1.05, -0.50]); // prisoner cage behind the front seats
  // white front doors (two-tone livery), both sides
  // (black-and-white door option dropped: all-black with reflective graphics reads cleaner at night)
  // wheel openings: dark inner liner wall behind the tyre, fender lip round the arch
  for (const s of [-1, 1]) for (const z of wz) {
    B.add(new THREE.PlaneGeometry(1.0, 0.62), 'dark', [s * 0.68, 0.55, z], [0, s * Math.PI / 2, 0]);
    B.add(new THREE.TorusGeometry(AR + 0.004, 0.03, 4, 14, Math.PI), 'trim', [s * 0.998, wr, z], [0, Math.PI / 2, 0]);
    wheel(B, s * 0.855, wr, z, wr, 0.26, { spokes: 5 });
  }
  // underbody
  B.box('dark', 1.7, 0.12, 4.4, [0, 0.31, 0]);
  // front fascia: lower grille, upper grille slot, headlamps, fog lamps
  B.box('dark', 1.14, 0.20, 0.05, [0, 0.80, 2.545]);
  B.add(new THREE.CircleGeometry(0.055, 14), 'chrome', [0, 0.80, 2.592]); B.add(new THREE.CircleGeometry(0.04, 14), 'black', [0, 0.80, 2.594]); // grille badge
  B.add(new THREE.PlaneGeometry(0.32, 0.16), 'plate', [0, 0.50, 2.724]); B.box('trim', 0.36, 0.20, 0.012, [0, 0.50, 2.718]); // front plate
  for (let i = 0; i < 3; i++) B.box('chrome', 1.06, 0.014, 0.02, [0, 0.74 + i * 0.065, 2.575]);
  B.box('dark', 1.0, 0.12, 0.05, [0, 0.50, 2.69]); for (let i = 0; i < 3; i++) B.box('trim', 0.98, 0.012, 0.02, [0, 0.47 + i * 0.035, 2.715]);
  for (const s of [-1, 1]) {
    B.box('trim', 0.46, 0.15, 0.05, [s * 0.70, 0.89, 2.55], [0, -s * 0.12, 0]);
    B.box('head', 0.38, 0.07, 0.02, [s * 0.70, 0.91, 2.58], [0, -s * 0.12, 0]);
    B.rbox('lens', 0.47, 0.16, 0.025, 0.01, [s * 0.70, 0.89, 2.585], [0, -s * 0.12, 0], null, 1); // clear polycarbonate headlamp lens
    B.rbox('lens', 0.19, 0.39, 0.025, 0.01, [s * 0.88, 0.93, -2.60]); // tail lamp lens
    // brake rotor + red caliper seen through the spokes, rounded tyre shoulder
    for (const z of wz) { B.cyl('rotor', 0.17, 0.17, 0.012, 20, [s * 0.80, wr, z], [0, 0, Math.PI / 2]); B.rbox('caliper', 0.05, 0.11, 0.07, 0.012, [s * 0.80, wr + 0.12, z - 0.09], null, null, 1); }
    B.box('head', 0.28, 0.022, 0.02, [s * 0.71, 0.855, 2.58], [0, -s * 0.12, 0]);
    B.box('dark', 0.22, 0.10, 0.03, [s * 0.78, 0.50, 2.675]); // fog lamp recess
    B.box('amber', 0.10, 0.03, 0.02, [s * 0.50, 0.89, 2.585]);
    // tail lights (tall clusters in the D-pillar / tailgate corner)
    B.box('tail', 0.14, 0.34, 0.05, [s * 0.88, 0.93, -2.578]); B.box('trim', 0.18, 0.38, 0.03, [s * 0.88, 0.93, -2.565]);
    B.box('white', 0.06, 0.05, 0.02, [s * 0.84, 0.80, -2.605]); // reverse lamp
  }
  // push bumper (PIT bumper): uprights, cross bars, rubber pads
  for (const s of [-1, 1]) { B.box('dark', 0.07, 0.62, 0.07, [s * 0.46, 0.78, 2.80]); B.box('dark', 0.07, 0.07, 0.30, [s * 0.46, 0.50, 2.70]); B.box('trim', 0.12, 0.30, 0.05, [s * 0.46, 0.84, 2.845]); }
  B.box('dark', 1.10, 0.06, 0.06, [0, 1.06, 2.80]); B.box('dark', 1.10, 0.06, 0.06, [0, 0.56, 2.80]); B.box('dark', 0.98, 0.05, 0.05, [0, 0.82, 2.81]);
  for (const s of [-1, 1]) B.box('dark', 0.05, 0.46, 0.05, [s * 0.55, 0.81, 2.80]);
  // rear plate, exhaust
  B.add(new THREE.PlaneGeometry(0.32, 0.16), 'plate', [0, 0.80, -2.585], [0, Math.PI, 0]); B.box('trim', 0.36, 0.20, 0.02, [0, 0.80, -2.578]);
  for (const s of [-1, 1]) B.cyl('chrome', 0.04, 0.04, 0.12, 8, [s * 0.62, 0.36, -2.70], [Math.PI / 2, 0, 0]);
  // roof light bar: low-profile LED bar across the roof, red left / blue right (+ takedowns white)
  B.box('barbase', 1.30, 0.035, 0.30, [0, 1.80, 0.15]);
  // r23: light bar sits on four rubber mounting feet + alloy feet straps that reach down onto the roof skin (roof crown ~1.79), so nothing floats
  for (const sx of [-0.56, 0.56]) for (const sz of [0.04, 0.26]) { B.rbox('trim', 0.10, 0.07, 0.07, 0.015, [sx, 1.775, sz], null, null, 1); B.box('dark', 0.12, 0.012, 0.09, [sx, 1.748, sz]); }
  for (const sx of [-0.66, 0.66]) B.rbox('barbase', 0.05, 0.03, 0.34, 0.01, [sx, 1.80, 0.15], null, null, 1);
  const seg = 6; for (let i = 0; i < seg; i++) { const x = -0.60 + i * 0.24; const left = i < seg / 2; B.box(left ? (i % 2 ? 'lb2' : 'lr') : (i % 2 ? 'lr2' : 'lb'), 0.21, 0.07, 0.26, [x, 1.845, 0.15]); }
  B.box('barbase', 1.32, 0.02, 0.28, [0, 1.885, 0.15]);
  // antenna + spotlight on driver A-pillar
  B.cyl('dark', 0.006, 0.012, 0.42, 5, [-0.35, 1.98, -1.2], [0.1, 0, 0.1]);
  B.cyl('dark', 0.07, 0.08, 0.12, 10, [-0.98, 1.22, 0.78], [0, 0, Math.PI / 2]); B.cyl('chrome', 0.065, 0.065, 0.01, 10, [-1.045, 1.22, 0.78], [0, 0, Math.PI / 2]);
  // decals
  for (const s of [-1, 1]) sideDecal(B, s > 0 ? 'decal' : 'decalL', s, s * 1.012, 0.74, -0.1, 4.3, 1.075 * 0.62);
  B.add(new THREE.PlaneGeometry(1.0, 0.5), 'hood', [0, 1.108, 1.75], [-Math.PI / 2 - 0.03, 0, 0]);
  faceDecal(B, 'rear', -1, 0, 0.965, -2.58, 0.8, 0.2);
  contactShadow(g, 2.9, 5.9);
  const built = B.build(g, mats);
  g.userData.tris = built.tris; g.userData.mats = mats;
  return g;
}

// ======================= Lenco BearCat style armoured truck =======================
// local frame: +Z = front, +X = right. Length ~6.1 (bumper to rear doors), width 2.44, roof 2.62, tyres r 0.56.
// opts.doors: if given, rear door pivots are created by the caller; the body leaves the rear open.
export function buildBearCat(parent, { low = true } = {}) {
  const B = new Batch(); const g = new THREE.Group(); parent.add(g);
  const sideTex = canvasTex(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h); c.textBaseline = 'middle';
    c.font = '900 128px Arial Black, Arial'; c.fillStyle = '#dfe2e4'; c.fillText('POLICE', 300, 92);
    c.font = 'bold 40px Arial'; c.fillStyle = '#b9bec2'; c.fillText('SPECIAL OPERATIONS', 306, 190);
    c.fillStyle = 'rgba(210,214,216,0.9)'; c.fillRect(40, 226, w - 80, 10);
  });
  const rearTex = canvasTex(512, 256, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 120px Arial Black, Arial'; c.fillStyle = '#dfe2e4'; c.fillText('SWAT', w / 2, 90); c.font = 'bold 54px Arial'; c.fillStyle = '#c3c7ca'; c.fillText('POLICE', w / 2, 190); });
  const mats = {
    armor: phys({ color: 0x202420, metalness: 0.4, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1, envMap: vehicleEnv(), envMapIntensity: 0.6 }),
    gasket: std({ color: 0x050505, metalness: 0.0, roughness: 0.85 }),
    lens: phys({ color: 0xffffff, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMap: vehicleEnv(), envMapIntensity: 1.6, transparent: true, opacity: 0.28, depthWrite: false }),
    trim: std({ color: 0x121314, metalness: 0.3, roughness: 0.7 }),
    dark: std({ color: 0x080808, metalness: 0.3, roughness: 0.6 }),
    tire: std({ color: 0x0c0c0d, roughness: 0.92 }),
    rim: std({ color: 0x3a3d3c, metalness: 0.7, roughness: 0.45 }),
    chrome: std({ color: 0x8a8e92, metalness: 1, roughness: 0.3 }),
    // r23: real ballistic glass - tinted, glossy, reflective outside, see-through from the cabin (drawn after the opaque hull)
    glass: phys({ color: 0x060a0e, metalness: 0.2, roughness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.02, envMap: vehicleEnv(), envMapIntensity: 1.0, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
    head: new THREE.MeshBasicMaterial({ color: 0xdfe9ff, toneMapped: false }),
    tail: new THREE.MeshBasicMaterial({ color: 0x8a0c0a, toneMapped: false }),
    lr: lensMat('r', 0), lb: lensMat('b', 1), lr2: lensMat('r', 1), lb2: lensMat('b', 0),
    barbase: std({ color: 0x0d0d0f, roughness: 0.5 }),
    decal: new THREE.MeshStandardMaterial({ map: sideTex, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    rear: new THREE.MeshStandardMaterial({ map: rearTex, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  const W = 2.40, hw = W / 2;
  // main armoured hull (rear compartment), from z=-2.95 to z=0.95
  // the rear face is left open (the intro's rear doors swing open onto the troop bay) and closed again by a frame of armour plate, so you can see into the bay instead of at a solid wall
  // r23: hull built as an outer shell with the rear face left open; the troop-bay side walls carry real openings for the viewport windows
  // (the intro stretches every vertex with z > 0.9 forward, openings included)
  const VW = [[-2.50, -2.00], [-1.25, -0.75], [0.00, 0.50]]; // viewport spans along z (centres -2.25, -1.00, 0.25)
  const VY0 = 1.52, VY1 = 2.00;
  { const hull = new THREE.BoxGeometry(W, 2.02, 3.95).toNonIndexed(); const P0 = hull.attributes.position, N0 = hull.attributes.normal, U0 = hull.attributes.uv;
    const keep = []; for (let t = 0; t < P0.count; t += 3) { let rear = true; for (let k = 0; k < 3; k++) if (P0.getZ(t + k) > -1.97) rear = false; if (!rear) keep.push(t); }
    const pos = [], nor = [], uv = [];
    const pushTri = (vs) => { for (const v of vs) { pos.push(...v.p); nor.push(...v.n); uv.push(...v.u); } };
    for (const t of keep) { const side = Math.abs(N0.getX(t)) > 0.5; const vs = [0, 1, 2].map((k) => ({ p: [P0.getX(t + k), P0.getY(t + k), P0.getZ(t + k)], n: [N0.getX(t + k), N0.getY(t + k), N0.getZ(t + k)], u: [U0.getX(t + k), U0.getY(t + k)] }));
      if (!side) { pushTri(vs); continue; }
      // clip the side wall against the viewport rectangles (Sutherland-Hodgman, keeping the outside of each rectangle)
      let pieces = [vs];
      for (const [wz0, wz1] of VW) { const z0 = wz0 + 1.0, z1 = wz1 + 1.0; const rect = [[2, z0, 1], [2, z1, -1], [1, VY0 - 1.62, 1], [1, VY1 - 1.62, -1]]; const next = []; const outsideAll = [];
        for (const poly of pieces) { let inside = poly; const outside = outsideAll;
          for (const [ax, val, sg] of rect) { if (inside.length < 3) { outside.push(inside); inside = []; break; }
            const inP = [], outP = []; const f = (v) => sg * (v.p[ax] - val);
            const cut = (a, b) => { const fa = f(a), fb = f(b), u = fa / (fa - fb); return { p: a.p.map((c, i) => c + (b.p[i] - c) * u), n: a.n, u: a.u.map((c, i) => c + (b.u[i] - c) * u) }; };
            for (let i = 0; i < inside.length; i++) { const a = inside[i], b = inside[(i + 1) % inside.length], fa = f(a), fb = f(b);
              if (fa >= 0) { inP.push(a); if (fb < 0) { const c = cut(a, b); inP.push(c); outP.push(c); } }
              else { outP.push(a); if (fb >= 0) { const c = cut(a, b); inP.push(c); outP.push(c); } } }
            if (outP.length >= 3) outside.push(outP); inside = inP; } }
        pieces = next.concat(outsideAll); }
      for (const poly of pieces) for (let k = 1; k < poly.length - 1; k++) pushTri([poly[0], poly[k], poly[k + 1]]);
    }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    B.add(hg, 'armor', [0, 1.62, -1.0]);
    for (const s of [-1, 1]) B.box('armor', 0.16, 2.02, 0.10, [s * 1.12, 1.62, -2.925]);
    B.box('armor', W, 0.26, 0.10, [0, 2.50, -2.925]); B.box('armor', W, 0.12, 0.10, [0, 0.67, -2.925]); }
  // viewport windows: ballistic glass set into the opening, rubber gasket, bolted armoured surround frame, small round gun port in the glass
  for (const s of [-1, 1]) for (const [z0, z1] of VW) { const zc = (z0 + z1) / 2, wl = z1 - z0, yc = (VY0 + VY1) / 2, wh = VY1 - VY0;
    B.box('glass', 0.03, wh - 0.01, wl - 0.01, [s * (hw - 0.035), yc, zc]);
    // gasket ring (outer face)
    B.box('gasket', 0.012, 0.035, wl + 0.06, [s * (hw + 0.004), VY1 + 0.012, zc]); B.box('gasket', 0.012, 0.035, wl + 0.06, [s * (hw + 0.004), VY0 - 0.012, zc]);
    for (const zz of [z0 - 0.012, z1 + 0.012]) B.box('gasket', 0.012, wh + 0.06, 0.035, [s * (hw + 0.004), yc, zz]);
    // armoured surround frame standing proud of the hull
    B.rbox('trim', 0.035, 0.06, wl + 0.18, 0.012, [s * (hw + 0.014), VY1 + 0.058, zc], null, null, 1); B.rbox('trim', 0.035, 0.06, wl + 0.18, 0.012, [s * (hw + 0.014), VY0 - 0.058, zc], null, null, 1);
    for (const zz of [z0 - 0.058, z1 + 0.058]) B.rbox('trim', 0.035, wh + 0.18, 0.06, 0.012, [s * (hw + 0.014), yc, zz], null, null, 1);
    for (const yy of [VY1 + 0.058, VY0 - 0.058]) for (let k = 0; k < 4; k++) B.cyl('chrome', 0.013, 0.013, 0.012, 6, [s * (hw + 0.034), yy, z0 - 0.03 + k * (wl + 0.06) / 3], [0, 0, Math.PI / 2]);
    for (const zz of [z0 - 0.058, z1 + 0.058]) B.cyl('chrome', 0.013, 0.013, 0.012, 6, [s * (hw + 0.034), yc, zz], [0, 0, Math.PI / 2]);
    B.add(new THREE.TorusGeometry(0.075, 0.018, 6, 16), 'trim', [s * (hw - 0.012), yc - 0.04, zc], [0, Math.PI / 2, 0]); B.cyl('dark', 0.058, 0.058, 0.012, 14, [s * (hw - 0.016), yc - 0.04, zc], [0, 0, Math.PI / 2]);
    // inner reveal: dark armoured window tunnel lining the cut, from the hull to the interior wall
    B.box('gasket', 0.12, 0.012, wl, [s * (hw - 0.07), VY1, zc]); B.box('gasket', 0.12, 0.012, wl, [s * (hw - 0.07), VY0, zc]);
    for (const zz of [z0, z1]) B.box('gasket', 0.12, wh, 0.012, [s * (hw - 0.07), yc, zz]);
  }
  // cab: lower nose + sloped windshield section
  B.profile('armor', [[0.95, 0.62], [2.62, 0.62], [2.70, 0.80], [2.70, 1.62], [2.30, 1.70], [1.62, 2.58], [0.95, 2.62]], W - 0.04, 0.02);
  // hood top plate, grille
  B.box('dark', 1.55, 0.62, 0.05, [0, 1.16, 2.72]);
  for (let i = 0; i < 5; i++) B.box('trim', 1.45, 0.035, 0.03, [0, 0.94 + i * 0.11, 2.75]);
  for (const s of [-1, 1]) { B.rbox('trim', 0.38, 0.24, 0.07, 0.02, [s * 0.98, 1.27, 2.72], null, null, 1); B.cyl('chrome', 0.075, 0.075, 0.03, 16, [s * 0.98, 1.31, 2.75], [Math.PI / 2, 0, 0]); B.cyl('head', 0.064, 0.064, 0.034, 16, [s * 0.98, 1.31, 2.752], [Math.PI / 2, 0, 0]);
    B.box('tail', 0.12, 0.05, 0.02, [s * 0.98, 1.19, 2.755]); B.rbox('lens', 0.36, 0.22, 0.02, 0.008, [s * 0.98, 1.27, 2.772], null, null, 1);
    // headlight brush guard bars tied into the push bumper
    for (const yy of [1.20, 1.35]) B.box('trim', 0.40, 0.022, 0.022, [s * 0.98, yy, 2.80]); }
  // windshield (two panes) + cab side windows
  { const a = Math.atan2(2.58 - 1.70, 2.30 - 1.62), len = Math.hypot(0.88, 0.68);
    for (const s of [-1, 1]) B.add(new THREE.PlaneGeometry(1.02, len - 0.08), 'glass', [s * 0.56, (2.58 + 1.70) / 2 + 0.032, (1.62 + 2.30) / 2 + 0.032], [-Math.PI / 2 + a, 0, 0]);
    B.box('armor', 0.07, len, 0.03, [0, (2.58 + 1.70) / 2 + 0.01, (1.62 + 2.30) / 2 + 0.01], [-Math.PI / 2 + a + Math.PI / 2, 0, 0]);
    // r23: rubber windshield gasket + bolted armoured frame around both panes, two wipers parked at the base
    const rx = -Math.PI / 2 + a, yc = (2.58 + 1.70) / 2, zc = (1.62 + 2.30) / 2; const up = [Math.sin(a), Math.cos(a)]; // up-slope direction in (y, z)? a = atan2(dy, dz)
    const off = (d) => [yc + d * Math.cos(a) * 0 + 0, zc];
    for (const dd of [-1, 1]) { const t = dd * (len / 2 + 0.005); B.box('gasket', W - 0.12, 0.03, 0.035, [0, yc + t * Math.sin(a) * -1 + 0.012, zc + t * Math.cos(a)], [rx, 0, 0]); }
    for (const sx of [-1.12, 1.12]) B.box('gasket', 0.035, len + 0.04, 0.035, [sx, yc + 0.012, zc], [rx, 0, 0]);
    for (const dd of [-1, 1]) { const t = dd * (len / 2 + 0.045); B.rbox('trim', W - 0.06, 0.05, 0.05, 0.012, [0, yc + t * Math.sin(a) * -1 + 0.012, zc + t * Math.cos(a)], [rx, 0, 0], null, 1);
      for (let k = -5; k <= 5; k++) B.cyl('chrome', 0.012, 0.012, 0.012, 6, [k * 0.21, yc + t * Math.sin(a) * -1 + 0.04, zc + t * Math.cos(a) + 0.0], [rx, 0, 0]); }
    for (const sx of [-1.15, 1.15]) { B.rbox('trim', 0.05, len + 0.12, 0.05, 0.012, [sx, yc + 0.012, zc], [rx, 0, 0], null, 1); for (const t of [-0.25, 0, 0.25]) B.cyl('chrome', 0.012, 0.012, 0.012, 6, [sx, yc + t * Math.sin(a) * -1 + 0.04, zc + t * Math.cos(a)], [rx, 0, 0]); }
    for (const sx of [-0.55, 0.5]) { B.box('dark', 0.025, 0.025, 0.05, [sx, 1.75, 2.285], [rx, 0, 0]); B.box('dark', 0.018, 0.62, 0.014, [sx + 0.22, 1.80, 2.25], [rx, 0, 0.62]); }
  }
  for (const s of [-1, 1]) { B.box('glass', 0.02, 0.52, 0.62, [s * (hw - 0.004), 2.08, 1.22]);
    B.box('gasket', 0.012, 0.62, 0.72, [s * (hw - 0.008), 2.08, 1.22]);
    for (const yy of [2.08 + 0.29, 2.08 - 0.29]) B.rbox('trim', 0.03, 0.05, 0.76, 0.01, [s * (hw + 0.01), yy, 1.22], null, null, 1);
    for (const zz of [1.22 - 0.345, 1.22 + 0.345]) B.rbox('trim', 0.03, 0.63, 0.05, 0.01, [s * (hw + 0.01), 2.08, zz], null, null, 1);
    for (const yy of [2.37, 1.79]) for (const dz of [-0.24, 0, 0.24]) B.cyl('chrome', 0.012, 0.012, 0.012, 6, [s * (hw + 0.028), yy, 1.22 + dz], [0, 0, Math.PI / 2]);
    // heavy-duty mirror: twin tubular arms from the A-pillar area to a tall housing with a mirror face
    B.rbox('trim', 0.07, 0.40, 0.20, 0.025, [s * (hw + 0.27), 2.16, 1.80]);
    B.box('chrome', 0.008, 0.34, 0.15, [s * (hw + 0.232), 2.16, 1.80]);
    for (const yy of [2.32, 2.02]) B.cyl('trim', 0.016, 0.016, 0.28, 8, [s * (hw + 0.13), yy, 1.80], [0, 0, Math.PI / 2]);
    B.box('trim', 0.05, 0.36, 0.05, [s * (hw + 0.01), 2.17, 1.80]);
    // cab door seam + handle, side mirrors
    B.box('dark', 0.008, 1.25, 0.012, [s * (hw - 0.0), 1.55, 0.98]); B.box('dark', 0.008, 1.25, 0.012, [s * hw, 1.55, 1.70]); B.box('chrome', 0.02, 0.04, 0.14, [s * (hw + 0.005), 1.55, 1.12]);
    // side armour plate seams / bolt strips
    for (const y of [0.78, 2.50]) for (let z = -2.8; z < 0.9; z += 0.32) B.cyl('trim', 0.018, 0.018, 0.012, 6, [s * (hw + 0.004), y, z], [0, 0, Math.PI / 2]);
    // side door (rear compartment) outline + step
    B.box('dark', 0.008, 1.55, 0.012, [s * (hw + 0.002), 1.55, -0.55]); B.box('dark', 0.008, 1.55, 0.012, [s * (hw + 0.002), 1.55, -1.45]); B.box('dark', 0.008, 0.012, 0.9, [s * (hw + 0.002), 2.32, -1.0]);
    B.box('trim', 0.22, 0.05, 1.0, [s * (hw + 0.10), 0.62, -1.0]);
    // decal
    sideDecal(B, 'decal', s, s * hw, 1.42, -1.25, 2.6, 0.65);
    // wheel arches
  }
  // roof: hatch, light bar, antennas, AC
  B.box('armor', 0.86, 0.08, 0.86, [0, 2.66, -1.7]); B.box('trim', 0.70, 0.03, 0.70, [0, 2.71, -1.7]); B.box('chrome', 0.04, 0.04, 0.22, [0.25, 2.74, -1.7]);
  B.box('trim', 1.2, 0.16, 0.9, [0, 2.70, -0.3]);
  B.box('barbase', 1.70, 0.05, 0.34, [0, 2.66, 1.25]);
  // r23: roof light bar mounted on feet + a full-width mounting rail bolted to the cab roof (cab roof skin ~2.58-2.60 here), plus corner strobe pods on brackets
  B.rbox('trim', 1.86, 0.035, 0.40, 0.01, [0, 2.60, 1.25], null, null, 1);
  for (const sx of [-0.72, 0.72]) for (const sz of [1.13, 1.37]) B.rbox('dark', 0.11, 0.07, 0.08, 0.015, [sx, 2.625, sz], null, null, 1);
  for (const sx of [-0.9, 0.9]) { B.box('trim', 0.05, 0.05, 0.30, [sx, 2.625, 1.25]); B.cyl('chrome', 0.012, 0.012, 0.012, 6, [sx, 2.655, 1.25]); }
  for (const sx of [-1, 1]) { // corner strobe pods at the rear roof corners, on short feet
    B.rbox('trim', 0.20, 0.05, 0.16, 0.012, [sx * 1.02, 2.645, -2.78], null, null, 1);
    B.rbox(sx < 0 ? 'lr' : 'lb', 0.17, 0.08, 0.13, 0.025, [sx * 1.02, 2.705, -2.78]);
  }
  // forward scene flood lights on the front lip of the cab roof, each on a bracket foot bolted to the roof skin
  for (const sx of [-0.62, 0.62]) { B.rbox('trim', 0.26, 0.12, 0.12, 0.02, [sx, 2.70, 1.50], [-0.25, 0, 0]); B.box('head', 0.21, 0.08, 0.012, [sx, 2.69, 1.565], [-0.25, 0, 0]); B.rbox('lens', 0.25, 0.11, 0.02, 0.008, [sx, 2.688, 1.575], [-0.25, 0, 0], null, 1);
    B.box('trim', 0.06, 0.08, 0.08, [sx, 2.62, 1.50]); }
  for (let i = 0; i < 8; i++) { const x = -0.80 + i * 0.228; const left = i < 4; B.box(left ? (i % 2 ? 'lb2' : 'lr') : (i % 2 ? 'lr2' : 'lb'), 0.20, 0.09, 0.30, [x, 2.72, 1.25]); }
  B.box('barbase', 1.72, 0.025, 0.32, [0, 2.775, 1.25]);
  for (const s of [-1, 1]) { B.cyl('dark', 0.008, 0.016, 0.9, 5, [s * 0.95, 3.05, -2.4]); B.cyl('trim', 0.035, 0.045, 0.05, 8, [s * 0.95, 2.645, -2.4]); } // antenna bases bolted to the roof
  // push bumper: heavy steel frame
  for (const s of [-1, 1]) { B.box('trim', 0.10, 0.95, 0.10, [s * 0.62, 0.95, 2.98]); B.box('trim', 0.10, 0.10, 0.34, [s * 0.62, 0.55, 2.82]); B.box('trim', 0.10, 0.10, 0.30, [s * 0.62, 1.30, 2.84]); }
  B.box('trim', 2.10, 0.10, 0.10, [0, 1.40, 2.98]); B.box('trim', 2.10, 0.12, 0.10, [0, 0.52, 2.98]); B.box('trim', 2.10, 0.08, 0.08, [0, 0.98, 2.99]);
  B.rbox('trim', 1.9, 0.36, 0.34, 0.05, [0, 0.50, 2.76]); // front bumper
  B.rbox('dark', 0.46, 0.22, 0.26, 0.03, [0, 0.52, 2.90]); B.cyl('chrome', 0.07, 0.07, 0.30, 12, [0, 0.52, 2.93], [0, 0, Math.PI / 2]); // winch drum
  for (const sx of [-0.78, 0.78]) { B.add(new THREE.TorusGeometry(0.06, 0.018, 6, 12), 'chrome', [sx, 0.40, 2.95]); B.box('trim', 0.05, 0.08, 0.06, [sx, 0.47, 2.93]); } // tow shackles
  for (const s of [-1, 1]) B.box('dark', 0.36, 0.22, 0.04, [s * 0.62, 1.18, 3.04]);
  // wheels: big run-flats with beadlock rings
  const wr = 0.56; for (const s of [-1, 1]) for (const z of [1.72, -1.95]) {
    wheel(B, s * 1.02, wr, z, wr, 0.40, { spokes: 8, tread: 22, rimR: 0.55 });
    B.add(new THREE.TorusGeometry(wr * 0.57, 0.022, 4, 20), 'chrome', [s * 1.225, wr, z], [0, Math.PI / 2, 0]);
    // fender flare
    B.add(new THREE.TorusGeometry(0.70, 0.05, 5, 16, Math.PI), 'trim', [s * (hw + 0.01), wr, z], [0, Math.PI / 2, 0]);
  }
  // chassis / underbody
  B.box('dark', 1.6, 0.3, 5.2, [0, 0.30, -0.1]); // kept below the cabin floor (y 0.5)
  // rear bumper + tail lights + step
  B.box('trim', 2.36, 0.22, 0.16, [0, 0.52, -3.02]); B.box('trim', 0.9, 0.06, 0.30, [0, 0.62, -3.12]);
  // rear details: corner posts with wrap-around tail clusters (outside the swing of the doors), rear step, plate, grab handles
  mats.tail2 = new THREE.MeshBasicMaterial({ color: 0x5a0807, toneMapped: false }); mats.amberL = new THREE.MeshBasicMaterial({ color: 0x6a3a05, toneMapped: false }); mats.plate = new THREE.MeshStandardMaterial({ color: 0xcfd2cc, roughness: 0.5 });
  for (const s of [-1, 1]) {
    B.box('armor', 0.20, 1.98, 0.14, [s * 1.30, 1.58, -2.93]); // armoured corner post
    B.box('trim', 0.17, 0.52, 0.16, [s * 1.30, 1.12, -3.00]); B.box('tail', 0.11, 0.22, 0.03, [s * 1.30, 1.22, -3.085]); B.box('amberL', 0.11, 0.08, 0.03, [s * 1.30, 1.04, -3.085]); B.box('tail2', 0.11, 0.08, 0.03, [s * 1.30, 0.93, -3.085]);
    B.box('tail2', 0.03, 0.44, 0.12, [s * 1.395, 1.12, -2.99]); // side-marker wrap
    // vertical grab handles either side of the rear opening, on stand-off brackets
    B.cyl('chrome', 0.016, 0.016, 0.80, 8, [s * 1.455, 1.50, -2.55]); for (const y of [1.14, 1.86]) B.box('trim', 0.07, 0.04, 0.05, [s * 1.425, y, -2.55]);
    // spare-wheel carrier bolted to the roof: two uprights and a rail at each end
  }
  B.box('trim', 1.9, 0.06, 0.34, [0, 0.64, -3.14]); for (let i = 0; i < 6; i++) B.box('dark', 1.8, 0.012, 0.018, [0, 0.675, -3.04 - i * 0.05]); // rear step with tread bars
  B.box('trim', 0.36, 0.09, 0.02, [0, 0.52, -3.11]); B.add(new THREE.PlaneGeometry(0.30, 0.15), 'plate', [0, 0.52, -3.123], [0, Math.PI, 0]);
  B.box('trim', 2.1, 0.05, 0.05, [0, 0.46, -3.10]); for (const s of [-1, 1]) B.box('trim', 0.04, 0.22, 0.04, [s * 0.9, 0.55, -3.10]); // step brackets
  // roof equipment rack: spare wheel and a ram bar
  for (const s of [-1, 1]) { B.bar('dark', [s * 0.78, 2.62, -2.88], [s * 0.78, 2.62, -2.1], 0.04, 0.04); B.box('dark', 0.04, 0.12, 0.04, [s * 0.78, 2.68, -2.88]); B.box('dark', 0.04, 0.12, 0.04, [s * 0.78, 2.68, -2.1]); }
  B.box('dark', 1.6, 0.04, 0.04, [0, 2.74, -2.88]); B.box('dark', 1.6, 0.04, 0.04, [0, 2.74, -2.1]);
  B.add(new THREE.TorusGeometry(0.30, 0.12, 6, 18), 'tire', [0, 2.72, -2.49], [Math.PI / 2, 0, 0]); B.cyl('rim', 0.22, 0.22, 0.14, 12, [0, 2.72, -2.49]);
  B.cyl('chrome', 0.03, 0.03, 1.7, 6, [0.5, 2.70, -1.1], [Math.PI / 2, 0, 0]); // ram / pole lashed along the roof
  contactShadow(g, 3.4, 7.0);
  const built = B.build(g, mats); if (built.glass) built.glass.renderOrder = 2; if (built.lens) built.lens.renderOrder = 2; g.userData.tris = built.tris; g.userData.mats = mats; g.userData.rearTex = rearTex;
  return g;
}
export function bearcatRearDecal(mats) { return new THREE.MeshStandardMaterial({ map: mats.rear.map, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }); }

