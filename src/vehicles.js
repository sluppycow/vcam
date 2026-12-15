// Realistic low-poly police vehicles for VCAM: a Ford Police Interceptor Utility style cruiser and a Lenco BearCat style armoured truck.
// Each vehicle is built from primitives merged per material, so each one costs only a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
// wheel: tyre along X axis, with rim, hub and (optional) tread blocks. r = radius, w = width
function wheel(B, x, y, z, r, w, { rim = 'rim', spokes = 5, tread = 0, rimR = 0.58 } = {}) {
  const sg = r > 0.45 ? 20 : 18; const side = Math.sign(x) || 1;
  B.cyl('tire', r, r, w, sg, [x, y, z], [0, 0, Math.PI / 2]);
  // sidewall bulge rings
  for (const s of [-1, 1]) B.cyl('tire', r * 0.97, r * 0.9, w * 0.06, sg, [x + s * w * 0.5, y, z], [0, 0, Math.PI / 2]);
  const xo = x + side * (w * 0.5 + 0.004);
  B.cyl('dark', r * rimR * 1.04, r * rimR * 1.04, 0.01, sg, [xo - side * 0.004, y, z], [0, 0, Math.PI / 2]);
  B.add(new THREE.TorusGeometry(r * rimR, r * 0.035, 5, sg), rim, [xo, y, z], [0, Math.PI / 2, 0]);
  B.cyl('dark', r * rimR * 0.92, r * rimR * 0.92, 0.012, sg, [xo - side * 0.012, y, z], [0, 0, Math.PI / 2]);
  B.cyl(rim, r * 0.17, r * 0.19, 0.05, 10, [xo - side * 0.0, y, z], [0, 0, Math.PI / 2]);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2 + 0.3; const rr = r * rimR * 0.5; B.box(rim, 0.025, r * rimR * 0.8, r * 0.13, [xo - side * 0.006, y + Math.sin(a) * rr, z + Math.cos(a) * rr], [a - Math.PI / 2 + Math.PI / 2, 0, 0]); }
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2 + 0.3 + Math.PI / spokes; B.cyl('dark', r * 0.025, r * 0.025, 0.012, 6, [xo, y + Math.sin(a) * r * 0.2, z + Math.cos(a) * r * 0.2], [0, 0, Math.PI / 2]); }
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

// ======================= Police Interceptor Utility (Explorer based) =======================
// local frame: +Z = front, +X = right, ground y=0. Length 5.05, width 2.0, height 1.78, wheelbase 3.02, tyres 0.385
export function buildPoliceSUV(parent, { low = true } = {}) {
  const B = new Batch(); const g = new THREE.Group(); parent.add(g);
  const decalTex = canvasTex(1024, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(225,228,230,0.92)'; c.fillRect(0, 150, w, 16); c.fillStyle = 'rgba(196,160,60,0.95)'; c.fillRect(0, 168, w, 7);
    c.font = '900 112px Arial Black, Arial'; c.textBaseline = 'middle'; c.fillStyle = '#e6e9ec'; c.fillText('POLICE', 395, 84);
    c.font = 'bold 30px Arial'; c.fillStyle = '#cfd3d6'; c.fillText('EMERGENCY 911', 440, 214);
    c.fillStyle = '#d9b84a'; c.beginPath(); c.arc(905, 92, 44, 0, 7); c.fill(); c.fillStyle = '#1d2340'; c.beginPath(); c.arc(905, 92, 34, 0, 7); c.fill(); c.fillStyle = '#d9b84a'; c.font = 'bold 22px Arial'; c.textAlign = 'center'; c.fillText('POLICE', 905, 93);
  });
  const hoodTex = canvasTex(512, 256, (c, w, h) => { c.font = '900 120px Arial Black, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8ebee'; c.fillText('POLICE', w / 2, h / 2); });
  const rearTex = canvasTex(512, 128, (c, w, h) => { c.font = '900 92px Arial Black, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8ebee'; c.fillText('POLICE', w / 2, h / 2 + 4); });
  const plateTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#e6e8e2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c3d7a'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.fillText('EXEMPT', w / 2, 26); c.font = 'bold 60px Arial'; c.fillText('04 2110', w / 2, 82); });
  const mats = {
    black: std({ color: 0x101214, metalness: 0.5, roughness: 0.3, envMapIntensity: 1.1 }),
    white: std({ color: 0xd9dcdf, metalness: 0.35, roughness: 0.32, envMapIntensity: 0.9 }),
    trim: std({ color: 0x141517, metalness: 0.1, roughness: 0.75 }),
    dark: std({ color: 0x070707, metalness: 0.3, roughness: 0.6 }),
    tire: std({ color: 0x0c0c0d, roughness: 0.92 }),
    rim: std({ color: 0x6e7276, metalness: 0.85, roughness: 0.38 }),
    chrome: std({ color: 0x9a9ea3, metalness: 1, roughness: 0.28 }),
    glass: std({ color: 0x070a0e, metalness: 0.25, roughness: 0.12, envMapIntensity: 0.7, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
    dash: std({ color: 0x3a3c40, roughness: 0.85 }),
    interior: std({ color: 0x2e3034, roughness: 0.9 }),
    seat: std({ color: 0x3c3f45, roughness: 0.85 }),
    head: new THREE.MeshBasicMaterial({ color: 0xdfe9ff, toneMapped: false }),
    tail: new THREE.MeshBasicMaterial({ color: 0x8a0c0a, toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: 0x6a3a05, toneMapped: false }),
    lr: lensMat('r', 0), lb: lensMat('b', 1), lr2: lensMat('r', 1), lb2: lensMat('b', 0),
    barbase: std({ color: 0x0d0d0f, roughness: 0.5 }),
    decal: new THREE.MeshStandardMaterial({ map: decalTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    hood: new THREE.MeshStandardMaterial({ map: hoodTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    rear: new THREE.MeshStandardMaterial({ map: rearTex, transparent: true, roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    plate: new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5 }),
  };
  // lower body: rocker to beltline, bumpers
  B.profile('black', [[-2.52, 0.36], [-2.53, 0.98], [-2.40, 1.06], [2.36, 1.06], [2.53, 0.96], [2.53, 0.40], [2.40, 0.33], [-2.40, 0.33]], 2.0, 0.025);
  // front clip / hood top, slightly narrower
  B.profile('black', [[1.05, 1.04], [2.30, 1.08], [2.50, 1.0], [2.50, 1.04], [1.05, 1.08]], 1.9);
  // greenhouse: windshield rake, roof, rear hatch rake
  // greenhouse shell: outer skin is narrow so the cabin is hollow behind the side glass and the interior hint is visible
  B.profile('black', [[-2.40, 1.02], [-2.12, 1.72], [-1.95, 1.78], [0.62, 1.77], [1.22, 1.12], [1.22, 1.02]], 1.72, 0.02,
    [[[-1.98, 1.12], [-1.88, 1.64], [0.50, 1.64], [0.98, 1.12]]]);
  // headliner + cabin floor (no side liners: they would hide the seats)
  B.box('interior', 0.02, 0.62, 3.0, [0, 1.40, -0.55]); // centre divider: stops the see-through across the hollow cabin, near-side seats stay visible
  B.box('interior', 1.60, 0.03, 2.55, [0, 1.735, -0.66]);
  B.box('interior', 1.60, 0.04, 3.20, [0, 0.99, -0.55]);
  // glass band on the greenhouse sides (slightly proud), and windshield/back glass
  for (const s of [-1, 1]) {
    const gx = s * 0.862;
    const q = new THREE.Shape(); [[-2.12, 1.14], [-1.98, 1.66], [0.56, 1.66], [1.02, 1.14]].forEach(([z, y], i) => i ? q.lineTo(-z, y) : q.moveTo(-z, y)); q.closePath();
    const gg = new THREE.ShapeGeometry(q); gg.rotateY(Math.PI / 2); // same z-mirror fix as profile() if (s > 0) { /* fine */ }
    B.add(gg, 'glass', [gx + s * 0.004, 0, 0]);
    // B and C pillars
    B.box('black', 0.03, 0.56, 0.09, [gx + s * 0.008, 1.40, -0.25]); B.box('black', 0.03, 0.56, 0.10, [gx + s * 0.008, 1.40, -1.45]);
    // door shut lines, handles
    for (const z of [1.0, -0.22, -1.42]) B.box('dark', 0.006, 0.66, 0.012, [s * 1.004, 0.72, z]);
    for (const z of [0.62, -0.62]) B.box('black', 0.025, 0.035, 0.17, [s * 1.012, 0.93, z]);
    // mirrors
    B.box('black', 0.22, 0.12, 0.10, [s * 1.08, 1.20, 0.92], [0, 0, 0]); B.box('dark', 0.08, 0.06, 0.08, [s * 0.98, 1.14, 0.98]);
    // side marker
  }
  // windshield & rear glass
  { const a = Math.atan2(1.77 - 1.12, 1.22 - 0.62); const len = Math.hypot(1.77 - 1.12, 1.22 - 0.62);
    B.add(new THREE.PlaneGeometry(1.56, len - 0.08), 'glass', [0, (1.77 + 1.12) / 2 + 0.005, (0.62 + 1.22) / 2 + 0.004], [-Math.PI / 2 + a, 0, 0]);
    const a2 = Math.atan2(1.72 - 1.06, 2.40 - 2.12), len2 = Math.hypot(1.72 - 1.06, 0.28);
    B.add(new THREE.PlaneGeometry(1.5, len2 - 0.08), 'glass', [0, 1.40, -2.265], [Math.PI / 2 + a2, Math.PI, 0]); }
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
  // white front doors (two-tone livery), both sides
  // (black-and-white door option dropped: all-black with reflective graphics reads cleaner at night)
  // wheel arches: dark wells + fender lip
  const wz = [1.52, -1.50], wr = 0.385;
  for (const s of [-1, 1]) for (const z of wz) {
    { const wg = new THREE.CylinderGeometry(0.47, 0.47, 0.2, 16, 1, false, 0, Math.PI); B.add(wg, 'dark', [s * 0.92, wr, z], [0, 0, Math.PI / 2]); }
    B.add(new THREE.TorusGeometry(0.47, 0.035, 5, 16, Math.PI), 'trim', [s * 1.0, wr, z], [0, Math.PI / 2, 0]);
    wheel(B, s * 0.86, wr, z, wr, 0.27, { spokes: 5 });
  }
  // underbody
  B.box('dark', 1.7, 0.12, 4.4, [0, 0.33, 0]);
  // front bumper + grille + headlights
  B.box('trim', 1.98, 0.30, 0.22, [0, 0.52, 2.50]); B.box('dark', 1.2, 0.30, 0.06, [0, 0.86, 2.525]);
  for (let i = 0; i < 4; i++) B.box('chrome', 1.1, 0.018, 0.02, [0, 0.76 + i * 0.065, 2.55]);
  for (const s of [-1, 1]) {
    B.box('trim', 0.50, 0.17, 0.05, [s * 0.72, 0.93, 2.50], [0, -s * 0.12, 0]);
    B.box('head', 0.40, 0.08, 0.02, [s * 0.72, 0.95, 2.53], [0, -s * 0.12, 0]);
    B.box('head', 0.30, 0.025, 0.02, [s * 0.74, 0.87, 2.53], [0, -s * 0.12, 0]);
    B.box('dark', 0.22, 0.10, 0.03, [s * 0.80, 0.52, 2.615]); // fog lamp recess
    // tail lights
    B.box('tail', 0.16, 0.42, 0.04, [s * 0.88, 0.98, -2.525]);
  }
  // push bumper (PIT bumper): uprights, cross bars, rubber pads
  for (const s of [-1, 1]) { B.box('dark', 0.07, 0.62, 0.07, [s * 0.46, 0.78, 2.70]); B.box('dark', 0.07, 0.07, 0.22, [s * 0.46, 0.50, 2.60]); B.box('trim', 0.12, 0.30, 0.05, [s * 0.46, 0.84, 2.745]); }
  B.box('dark', 1.10, 0.06, 0.06, [0, 1.06, 2.70]); B.box('dark', 1.10, 0.06, 0.06, [0, 0.56, 2.70]); B.box('dark', 0.98, 0.05, 0.05, [0, 0.82, 2.71]);
  for (const s of [-1, 1]) B.box('dark', 0.05, 0.46, 0.05, [s * 0.55, 0.81, 2.70]);
  // rear bumper, plate, exhaust
  B.box('trim', 1.98, 0.26, 0.18, [0, 0.50, -2.52]); B.add(new THREE.PlaneGeometry(0.32, 0.16), 'plate', [0, 0.72, -2.545], [0, Math.PI, 0]);
  for (const s of [-1, 1]) B.cyl('chrome', 0.04, 0.04, 0.12, 8, [s * 0.62, 0.36, -2.58], [Math.PI / 2, 0, 0]);
  // roof light bar: low-profile LED bar across the roof, red left / blue right (+ takedowns white)
  B.box('barbase', 1.30, 0.035, 0.30, [0, 1.80, 0.15]);
  const seg = 6; for (let i = 0; i < seg; i++) { const x = -0.60 + i * 0.24; const left = i < seg / 2; B.box(left ? (i % 2 ? 'lb2' : 'lr') : (i % 2 ? 'lr2' : 'lb'), 0.21, 0.07, 0.26, [x, 1.845, 0.15]); }
  B.box('barbase', 1.32, 0.02, 0.28, [0, 1.885, 0.15]);
  // antenna + spotlight on driver A-pillar
  B.cyl('dark', 0.006, 0.012, 0.42, 5, [-0.35, 1.98, -1.2], [0.1, 0, 0.1]);
  B.cyl('dark', 0.07, 0.08, 0.12, 10, [-0.98, 1.22, 0.78], [0, 0, Math.PI / 2]); B.cyl('chrome', 0.065, 0.065, 0.01, 10, [-1.045, 1.22, 0.78], [0, 0, Math.PI / 2]);
  // decals
  for (const s of [-1, 1]) sideDecal(B, 'decal', s, s * 1.012, 0.74, -0.1, 4.3, 1.075 * 0.62);
  B.add(new THREE.PlaneGeometry(1.2, 0.6), 'hood', [0, 1.075, 1.75], [-Math.PI / 2 - 0.03, 0, 0]);
  faceDecal(B, 'rear', -1, 0, 0.86, -2.535, 1.0, 0.25);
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
    armor: std({ color: 0x232724, metalness: 0.45, roughness: 0.55, envMapIntensity: 0.8 }),
    trim: std({ color: 0x121314, metalness: 0.3, roughness: 0.7 }),
    dark: std({ color: 0x080808, metalness: 0.3, roughness: 0.6 }),
    tire: std({ color: 0x0c0c0d, roughness: 0.92 }),
    rim: std({ color: 0x3a3d3c, metalness: 0.7, roughness: 0.45 }),
    chrome: std({ color: 0x8a8e92, metalness: 1, roughness: 0.3 }),
    glass: std({ color: 0x06090c, metalness: 0.7, roughness: 0.06, envMapIntensity: 1.6 }),
    head: new THREE.MeshBasicMaterial({ color: 0xdfe9ff, toneMapped: false }),
    tail: new THREE.MeshBasicMaterial({ color: 0x8a0c0a, toneMapped: false }),
    lr: lensMat('r', 0), lb: lensMat('b', 1), lr2: lensMat('r', 1), lb2: lensMat('b', 0),
    barbase: std({ color: 0x0d0d0f, roughness: 0.5 }),
    decal: new THREE.MeshStandardMaterial({ map: sideTex, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
    rear: new THREE.MeshStandardMaterial({ map: rearTex, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  const W = 2.40, hw = W / 2;
  // main armoured hull (rear compartment), from z=-2.95 to z=0.95
  B.box('armor', W, 2.02, 3.95, [0, 1.62, -1.0]);
  // cab: lower nose + sloped windshield section
  B.profile('armor', [[0.95, 0.62], [2.62, 0.62], [2.70, 0.80], [2.70, 1.62], [2.30, 1.70], [1.62, 2.58], [0.95, 2.62]], W - 0.04, 0.02);
  // hood top plate, grille
  B.box('dark', 1.55, 0.62, 0.05, [0, 1.16, 2.72]);
  for (let i = 0; i < 5; i++) B.box('trim', 1.45, 0.035, 0.03, [0, 0.94 + i * 0.11, 2.75]);
  for (const s of [-1, 1]) { B.box('trim', 0.36, 0.20, 0.05, [s * 0.98, 1.30, 2.72]); B.box('head', 0.28, 0.13, 0.02, [s * 0.98, 1.30, 2.75]); B.box('tail', 0.10, 0.06, 0.02, [s * 0.98, 1.14, 2.75]); }
  // windshield (two panes) + cab side windows
  { const a = Math.atan2(2.58 - 1.70, 2.30 - 1.62), len = Math.hypot(0.88, 0.68);
    for (const s of [-1, 1]) B.add(new THREE.PlaneGeometry(1.02, len - 0.08), 'glass', [s * 0.56, (2.58 + 1.70) / 2 + 0.006, (1.62 + 2.30) / 2 + 0.006], [-Math.PI / 2 + a, 0, 0]);
    B.box('armor', 0.07, len, 0.03, [0, (2.58 + 1.70) / 2 + 0.01, (1.62 + 2.30) / 2 + 0.01], [-Math.PI / 2 + a + Math.PI / 2, 0, 0]);
  }
  for (const s of [-1, 1]) { B.box('glass', 0.02, 0.52, 0.62, [s * (hw - 0.005), 2.08, 1.22]); B.box('trim', 0.03, 0.60, 0.70, [s * (hw - 0.012), 2.08, 1.22]);
    // cab door seam + handle, side mirrors
    B.box('dark', 0.008, 1.25, 0.012, [s * (hw - 0.0), 1.55, 0.98]); B.box('dark', 0.008, 1.25, 0.012, [s * hw, 1.55, 1.70]); B.box('chrome', 0.02, 0.04, 0.14, [s * (hw + 0.005), 1.55, 1.12]);
    B.box('trim', 0.05, 0.30, 0.16, [s * (hw + 0.22), 2.22, 1.80]); B.box('trim', 0.24, 0.04, 0.04, [s * (hw + 0.10), 2.34, 1.80]);
    // side armour plate seams / bolt strips
    for (const y of [0.78, 2.50]) for (let z = -2.8; z < 0.9; z += 0.32) B.cyl('trim', 0.018, 0.018, 0.012, 6, [s * (hw + 0.004), y, z], [0, 0, Math.PI / 2]);
    // gun ports (round, with armoured ring) on the compartment sides
    for (const z of [-2.25, -1.05, 0.15]) { B.add(new THREE.TorusGeometry(0.085, 0.022, 5, 14), 'trim', [s * (hw + 0.006), 1.98, z], [0, Math.PI / 2, 0]); B.cyl('dark', 0.07, 0.07, 0.012, 14, [s * (hw + 0.004), 1.98, z], [0, 0, Math.PI / 2]); }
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
  for (let i = 0; i < 8; i++) { const x = -0.80 + i * 0.228; const left = i < 4; B.box(left ? (i % 2 ? 'lb2' : 'lr') : (i % 2 ? 'lr2' : 'lb'), 0.20, 0.09, 0.30, [x, 2.72, 1.25]); }
  B.box('barbase', 1.72, 0.025, 0.32, [0, 2.775, 1.25]);
  for (const s of [-1, 1]) B.cyl('dark', 0.008, 0.016, 0.9, 5, [s * 0.95, 3.05, -2.4]);
  // push bumper: heavy steel frame
  for (const s of [-1, 1]) { B.box('trim', 0.10, 0.95, 0.10, [s * 0.62, 0.95, 2.98]); B.box('trim', 0.10, 0.10, 0.34, [s * 0.62, 0.55, 2.82]); B.box('trim', 0.10, 0.10, 0.30, [s * 0.62, 1.30, 2.84]); }
  B.box('trim', 2.10, 0.10, 0.10, [0, 1.40, 2.98]); B.box('trim', 2.10, 0.12, 0.10, [0, 0.52, 2.98]); B.box('trim', 2.10, 0.08, 0.08, [0, 0.98, 2.99]);
  B.box('trim', 1.9, 0.36, 0.34, [0, 0.50, 2.76]); // front bumper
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
  for (const s of [-1, 1]) { B.box('tail', 0.14, 0.34, 0.04, [s * 1.08, 1.05, -2.99]); }
  contactShadow(g, 3.4, 7.0);
  const built = B.build(g, mats); g.userData.tris = built.tris; g.userData.mats = mats; g.userData.rearTex = rearTex;
  return g;
}
export function bearcatRearDecal(mats) { return new THREE.MeshStandardMaterial({ map: mats.rear.map, transparent: true, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }); }

