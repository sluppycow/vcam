import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NEAR_LIGHT } from './fparms.js';
// Procedural plate carrier (r17): front panel with a PALS/MOLLE laser-cut grid, three open-top rifle mag pouches with the mags visible, bungee retention, admin pouch,
// left-side radio pouch with antenna, shoulder straps, a cummerbund that follows the measured torso profile, and a rear panel with a drag handle.
// Local frame: origin = the operator's spine003 bone, +y up, +z forward (same axes as the rig). One merged mesh per material (webbing + plain cordura), vertex-coloured tones.
let _molle = null;
function molleTex() { if (_molle) return _molle; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); /* one tile = 10 cm: 4 rows of 2.5 cm, 3 laser-cut slots per row */
  x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, S, S); const id = x.getImageData(0, 0, S, S); for (let i = 0; i < id.data.length; i += 4) { const n = 232 + ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 14; id.data[i] = id.data[i + 1] = id.data[i + 2] = n; } x.putImageData(id, 0, 0);
  const px = S / 10; /* px per cm */ for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const cx = (k + 0.5) * (S / 3), cy = (r + 0.5) * 2.5 * px, w = 2.4 * px, h = 0.55 * px; x.fillStyle = '#7a7a7a'; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); x.fill(); x.fillStyle = '#f4f4f4'; x.fillRect(cx - w / 2 + 2, cy + h / 2, w - 4, 1.2); /* lit lower lip of the slot */ }
  for (let r = 0; r < 4; r++) { x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, (r * 2.5 + 1.25) * px + 5, S, 1.5); /* webbing seam between rows */ }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; t.colorSpace = THREE.SRGBColorSpace; return (_molle = t); }
const GRAIN = '{ float g1 = hh(floor(vLP * 420.0)); float g2 = vn(vLP * 34.0); float fa = clamp(1.0 - fwidth(vLP.x * 420.0) * 0.6, 0.0, 1.0); diffuseColor.rgb *= 0.97 + (g1 - 0.5) * 0.12 * fa + (g2 - 0.5) * 0.16; }';
function carrierMat(molle, fp) { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.15, map: molle ? molleTex() : null });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;\nfloat hh(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GRAIN);
    if (fp) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.5; /* look-down: minimum ambient, the carrier is never pure black */').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + NEAR_LIGHT); };
  m.customProgramCacheKey = () => 'carrier17' + (molle ? 'm' : 'p') + (fp ? 'f' : 'c'); return m; }
export function buildCarrier(hex, { fp = false } = {}) {
  const parts = { plain: [], molle: [] }; const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  const add = (geo, x, y, z, rx, ry, rz, tone, kind = 'plain', col = null) => { geo = geo.index ? geo.toNonIndexed() : geo; if (kind === 'molle') { /* box-project UVs from the pre-transform position + normal, one tile = 10 cm */ const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v; if (az >= ax && az >= ay) { u = p.getX(i); v = p.getY(i); } else if (ax >= ay) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getZ(i); } uv[i * 2] = u * 10; uv[i * 2 + 1] = v * 10; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } else geo.deleteAttribute('uv');
    E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); M.compose(new THREE.Vector3(x, y, z), Q, S1); geo.applyMatrix4(M); geo.userData = { tone, col }; parts[kind].push(geo); return geo; };
  const bx = (w, h, d, x, y, z, tone, kind, rx, ry, rz, r = 0, col = null) => add(r > 0 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, tone, kind, col);
  const cyl = (rt, rb, h, x, y, z, rx, ry, rz, tone, col) => add(new THREE.CylinderGeometry(rt, rb, h, 8, 1), x, y, z, rx, ry, rz, tone, 'plain', col);
  // ---- front panel (hard-plate bag) tilted with the chest, MOLLE grid on its face
  const FZ = 0.138, FR = 0.14; // chest front surface z at y=0, panel tilt
  bx(0.27, 0.3, 0.026, 0, -0.04, FZ + 0.006, 1.0, 'molle', FR, 0, 0, 0.004);
  bx(0.285, 0.012, 0.03, 0, 0.113, FZ + 0.015, 0.8, 'plain', FR, 0, 0, 0.004); /* piped top edge */
  // ---- mag placard: three open-top rifle mag pouches, the polymer mags show over the top, bungee retention across each mouth
  const PY = -0.098, PZ = FZ + 0.03 - 0.012; const magTone = [0.9, 1.0, 0.95];
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.082, t = magTone[i];
    bx(0.077, 0.135, 0.044, x, PY, PZ + 0.014, 1.0 + (i - 1) * 0.05, 'molle', FR, 0, 0, 0.006); /* pouch body (MOLLE sides) */
    bx(0.058, 0.026, 0.032, x, PY + 0.079, PZ + 0.0165 + 0.011, 1, 'plain', FR, 0, 0, 0.004, 0x1e1f20); /* the mag's polymer top, black */
    bx(0.05, 0.006, 0.026, x, PY + 0.093, PZ + 0.0172 + 0.011, 1, 'plain', FR, 0, 0, 0.002, 0x2a2b2c); /* feed lips / follower */
    bx(0.071, 0.012, 0.007, x, PY + 0.056, PZ + 0.0395 + 0.011, 0.6, 'plain', FR, 0, 0, 0.002, 0x181919); /* bungee shock-cord retention across the mouth */
    bx(0.014, 0.038, 0.004, x + 0.0, PY + 0.024, PZ + 0.0495 + 0.011, 0.7, 'plain', FR, 0, 0, 0.0015); /* pull tab / drain tab */ }
  bx(0.255, 0.014, 0.012, 0, PY - 0.07, PZ + 0.008 + 0.006, 0.85, 'plain', FR, 0, 0, 0.003); /* placard bottom hem */
  // ---- admin pouch (flat, velcro flap) across the upper chest, sticker-patch panel
  bx(0.17, 0.085, 0.016, 0, 0.062, FZ + 0.0345 + 0.006, 1.05, 'plain', FR, 0, 0, 0.004); bx(0.17, 0.034, 0.008, 0, 0.088, FZ + 0.044 + 0.006, 0.88, 'plain', FR, 0, 0, 0.003); /* flap */
  bx(0.05, 0.02, 0.003, -0.045, 0.062, FZ + 0.05 + 0.006, 1.5, 'plain', FR, 0, 0, 0.0008, 0x2c2d2a); /* velcro patch */
  // ---- radio pouch on the left side (+x) with the radio and a stub antenna
  bx(0.062, 0.15, 0.056, 0.185, -0.058, 0.068, 1.0, 'molle', 0, 0.12, 0, 0.007); bx(0.052, 0.045, 0.04, 0.186, 0.033, 0.068, 1, 'plain', 0, 0.12, 0, 0.004, 0x1c1d1e);
  cyl(0.0042, 0.0034, 0.1, 0.198, 0.085, 0.06, -0.08, 0, -0.1, 1, 0x121313); bx(0.012, 0.012, 0.01, 0.168, 0.024, 0.076, 1, 'plain', 0, 0.12, 0, 0.002, 0x2a2b2b); /* antenna + PTT knob */
  // ---- cummerbund following the measured torso (y local: [-0.19, -0.03]); superelliptic ring with outward offset
  const prof = [[-0.2, 0.120, -0.092, 0.150], [-0.15, 0.110, -0.105, 0.146], [-0.1, 0.113, -0.128, 0.150], [-0.05, 0.118, -0.150, 0.160], [-0.02, 0.125, -0.162, 0.168]]; const NS = 30, ring = [], idx = [];
  const lerpP = (y) => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][0]) { const t = (y - prof[i][0]) / (prof[i + 1][0] - prof[i][0]); return prof[i].map((v, k) => v + (prof[i + 1][k] - v) * t); } return prof[prof.length - 1]; };
  const ys = [-0.195, -0.15, -0.105, -0.06, -0.025], off = 0.013; const pos = [], uvs = [];
  for (let r = 0; r < ys.length; r++) { const [, zf, zb, hw] = lerpP(ys[r]); const cz = (zf + zb) / 2, az = (zf - zb) / 2 + off, ax = hw + off; for (let k = 0; k <= NS; k++) { const a = (k / NS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.6; const x = ax * Math.sign(c) * Math.pow(Math.abs(c), e), z = cz + az * Math.sign(s) * Math.pow(Math.abs(s), e); pos.push(x, ys[r], z); uvs.push((k / NS) * 0.9 * 4, ys[r] * 10); } }
  for (let r = 0; r < ys.length - 1; r++) for (let k = 0; k < NS; k++) { const a = r * (NS + 1) + k, b = a + 1, c = a + NS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals(); { const rn = rg.toNonIndexed(); rn.userData = { tone: 0.98 }; parts.molle.push(rn); }
  bx(0.05, 0.12, 0.03, 0.158, -0.105, 0.045, 0.8, 'plain', 0, 0.55, 0, 0.004); bx(0.05, 0.12, 0.03, -0.158, -0.105, 0.045, 0.8, 'plain', 0, -0.55, 0, 0.004); /* front elastic tabs where the cummerbund meets the panel */
  bx(0.008, 0.026, 0.01, 0.176, -0.09, -0.02, 1.4, 'plain', 0, 0, 0, 0.001, 0x1b1c1d); bx(0.008, 0.026, 0.01, 0.176, -0.12, -0.02, 1.4, 'plain', 0, 0, 0, 0.001, 0x1b1c1d); /* side-release buckle */
  // ---- shoulder straps (front panel top -> over the shoulder -> rear panel top), padded; each leg is a box oriented along its segment
  const seg = (P, Q, w, t, tone) => { const d = new THREE.Vector3().subVectors(Q, P), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()); const e = new THREE.Euler().setFromQuaternion(q); const c = new THREE.Vector3().addVectors(P, Q).multiplyScalar(0.5); bx(w, t, L + 0.006, c.x, c.y, c.z, tone, 'plain', e.x, e.y, e.z, 0.003); };
  for (const sx of [-1, 1]) { const X = sx * 0.1; const P0 = new THREE.Vector3(sx * 0.085, 0.1, 0.152), P1 = new THREE.Vector3(X, 0.148, 0.03), P2 = new THREE.Vector3(X, 0.152, -0.1), P3 = new THREE.Vector3(sx * 0.085, 0.105, -0.205); seg(P0, P1, 0.04, 0.01, 0.72); seg(P1, P2, 0.044, 0.012, 0.78); seg(P2, P3, 0.04, 0.01, 0.72); }
  // ---- rear panel + drag handle
  bx(0.265, 0.285, 0.026, 0, -0.03, -0.152, 0.95, 'molle', -0.25, 0, 0, 0.004); bx(0.1, 0.016, 0.014, 0, 0.11, -0.196, 0.6, 'plain', -0.25, 0, 0, 0.004);
  // ---- merge
  const g = new THREE.Group(); g.name = 'carrier17'; const meshes = []; const base = new THREE.Color(hex);
  for (const kind of ['plain', 'molle']) { const list = parts[kind]; let n = 0; for (const p of list) n += p.attributes.position.count; if (!n) continue; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), T = new Float32Array(n), K = new Float32Array(n * 3); let o = 0;
    for (const p of list) { const c = p.attributes.position.count; P.set(p.attributes.position.array, o * 3); N.set(p.attributes.normal.array, o * 3); if (p.attributes.uv) U.set(p.attributes.uv.array, o * 2); const ud = p.userData || { tone: 1 }; const cc = ud.col != null ? new THREE.Color(ud.col) : null; for (let i = 0; i < c; i++) { T[o + i] = ud.tone ?? 1; if (cc) { K[(o + i) * 3] = cc.r; K[(o + i) * 3 + 1] = cc.g; K[(o + i) * 3 + 2] = cc.b; } else K[(o + i) * 3] = -1; } o += c; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (kind === 'molle') geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.userData = { T, K };
    const mesh = new THREE.Mesh(geo, carrierMat(kind === 'molle', fp)); mesh.frustumCulled = false; mesh.castShadow = false; g.add(mesh); meshes.push(mesh); }
  const paint = (hx) => { const b = new THREE.Color(hx); for (const m of meshes) { const { T, K } = m.geometry.userData, C = m.geometry.attributes.color, n = T.length; for (let i = 0; i < n; i++) { const t = T[i]; let r, gg, bb; if (K[i * 3] >= 0) { r = K[i * 3]; gg = K[i * 3 + 1]; bb = K[i * 3 + 2]; } else { r = b.r * t; gg = b.g * t; bb = b.b * t; } const lift = fp ? 0.014 + 0.006 * t : 0.003 + 0.002 * t; /* nylon never reads pure black: sRGB ~ 40 floor at tone 1 */ C.setXYZ(i, r * 0.92 + lift, gg * 0.92 + lift, bb * 0.92 + lift * 1.05); } C.needsUpdate = true; } };
  paint(hex); g.userData.paint = paint; let tris = 0; for (const m of meshes) tris += m.geometry.attributes.position.count / 3; g.userData.tris = tris; return g; }
