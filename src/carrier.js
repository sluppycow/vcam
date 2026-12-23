import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { NEAR_LIGHT } from './fparms.js';
// Procedural plate carrier (r17): front panel with a PALS/MOLLE laser-cut grid, three open-top rifle mag pouches with the mags visible, bungee retention, admin pouch,
// left-side radio pouch with antenna, shoulder straps, a cummerbund that follows the measured torso profile, and a rear panel with a drag handle.
// Local frame: origin = the operator's spine003 bone, +y up, +z forward (same axes as the rig). One merged mesh per material (webbing + plain cordura), vertex-coloured tones.
let _molle = null;
function molleTex() { if (_molle) return _molle; const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); /* one tile = 10 cm: 4 rows of 2.5 cm, 3 laser-cut slots per row */
  const img = x.createImageData(S, S), D = img.data; const hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { /* 500D cordura: basket weave of ~1 mm warp/weft bundles, each bundle slightly different shade, plus fibre noise */
    const bu = Math.floor(i / 5), bv = Math.floor(j / 5), over = (bu + bv) % 2 === 0; const fu = (i % 5) / 5, fv = (j % 5) / 5; const rib = over ? Math.sin(fv * Math.PI) : Math.sin(fu * Math.PI); /* the bundle on top catches light along its crown */
    const shade = over ? hsh(bu, 7) : hsh(bv, 13); let n = 196 + rib * 34 + (shade - 0.5) * 22 + (hsh(i, j) - 0.5) * 16; if ((over ? j % 5 : i % 5) === 0) n -= 26; /* groove between bundles */
    const o = (j * S + i) * 4; D[o] = D[o + 1] = D[o + 2] = Math.max(0, Math.min(255, n)); D[o + 3] = 255; }
  x.putImageData(img, 0, 0);
  const px = S / 10; /* px per cm */
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) { const cx = (k + 0.5) * (S / 3), cy = (r + 0.5) * 2.5 * px, w = 2.4 * px, h = 0.55 * px;
    x.fillStyle = 'rgba(150,150,150,0.9)'; x.beginPath(); x.roundRect(cx - w / 2 - 2.5, cy - h / 2 - 2.5, w + 5, h + 5, h / 2 + 2.5); x.fill(); /* heat-sealed lighter rim around the laser cut */
    x.fillStyle = '#141414'; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); x.fill(); /* slot: dark inside of the carrier */
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(cx - w / 2 + 3, cy - h / 2, w - 6, h * 0.35); /* inner shadow at the top of the cut */
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(cx - w / 2 + 3, cy + h / 2 - 1.5, w - 6, 2.2); /* lit lower lip */
    x.fillStyle = 'rgba(235,235,225,0.42)'; for (let sx = cx - w / 2 - 1; sx < cx + w / 2; sx += 6) { x.fillRect(sx, cy - h / 2 - 5.5, 3.2, 1.6); x.fillRect(sx, cy + h / 2 + 4, 3.2, 1.6); } /* bartack stitches above and below each slot */ }
  for (let r = 0; r < 4; r++) { const y = (r * 2.5 + 1.25) * px + 9; x.fillStyle = 'rgba(0,0,0,0.42)'; x.fillRect(0, y, S, 2.2); x.fillStyle = 'rgba(255,255,255,0.16)'; x.fillRect(0, y + 2.2, S, 1.4); /* bonded seam between rows */
    x.fillStyle = 'rgba(225,225,215,0.30)'; for (let sx = 0; sx < S; sx += 7) x.fillRect(sx, y - 4.5, 3.6, 1.6); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return (_molle = t); }
const GRAIN = '{ float g1 = hh(floor(vLP * 420.0)); float g2 = vn(vLP * 34.0); float fa = clamp(1.0 - fwidth(vLP.x * 420.0) * 0.6, 0.0, 1.0); diffuseColor.rgb *= 0.97 + (g1 - 0.5) * 0.12 * fa + (g2 - 0.5) * 0.16; }';
const WEAVE = '{ /* r19: cordura basket weave on the plain nylon (pouches, straps, admin flap) so it reads as fabric, not a flat mass */ vec2 wp = vec2(vLP.x + vLP.z, vLP.y) * 1000.0; vec2 wc = floor(wp / 5.0); float over = mod(wc.x + wc.y, 2.0); vec2 wf = fract(wp / 5.0); float rib = over > 0.5 ? sin(wf.y * 3.14159) : sin(wf.x * 3.14159); float fw = clamp(1.0 - fwidth(wp.x / 5.0) * 0.8, 0.0, 1.0); diffuseColor.rgb *= 1.0 + ((rib - 0.5) * 0.22 + (hh(vec3(wc, over)) - 0.5) * 0.10) * fw; }';
function carrierMat(molle, fp) { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.15, map: molle ? molleTex() : null });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;\nfloat hh(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GRAIN + '\n' + WEAVE);
    if (fp) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ /* r18 look-down fill: a soft helmet/ambient bounce so the rig reads (pouches, webbing, mags), shaped by the normal so it keeps form instead of going flat gray */ vec3 alb = max(diffuseColor.rgb, vec3(0.026)); float nl = clamp(normal.z, 0.0, 1.0); float sk = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)) * 0.5 + 0.5, 0.0, 1.0); float fill = 0.34 + 0.55 * sk + 0.9 * nl * nl; float tex = clamp(dot(diffuseColor.rgb, vec3(0.3333)) / max(dot(alb, vec3(0.3333)), 1e-4), 0.0, 1.6); /* the MOLLE map / weave darkening, re-applied to the fill so slots and weave stay visible in the fill light */ float crease = length(fwidth(normal)) ; float ed = smoothstep(0.25, 1.1, crease); /* geometric edges: pouch sides, hems, flap borders */ totalEmissiveRadiance += alb * fill * 1.22 * mix(1.0, tex, 0.85) * (1.0 - 0.55 * ed); } /* r19 */').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + NEAR_LIGHT); };
  m.customProgramCacheKey = () => 'carrier19' + (molle ? 'm' : 'p') + (fp ? 'f' : 'c'); return m; }
// r23 camboot v3: plate-bag outline - a SAPI "swimmer cut" front/back bag: wide rounded lower corners, sides that taper gently
// toward the top, and angled shoulder cuts with rounded transitions (no sharp triangular points). Extruded with a small bevel.
function plateBag(w, h, d, r) { const s = new THREE.Shape(); const x = w / 2, y = h / 2, rb = r * 0.9, rt = r * 0.55, cut = 0.058, inset = 0.03;
  s.moveTo(-x + rb, -y); s.lineTo(x - rb, -y); s.quadraticCurveTo(x, -y, x, -y + rb);
  s.lineTo(x, y - cut - rt); s.quadraticCurveTo(x, y - cut, x - rt * 0.8, y - cut + rt * 0.55);
  s.lineTo(x - inset + rt * 0.4, y - rt * 0.5); s.quadraticCurveTo(x - inset, y, x - inset - rt, y);
  s.lineTo(-x + inset + rt, y); s.quadraticCurveTo(-x + inset, y, -x + inset - rt * 0.4, y - rt * 0.5);
  s.lineTo(-x + rt * 0.8, y - cut + rt * 0.55); s.quadraticCurveTo(-x, y - cut, -x, y - cut - rt);
  s.lineTo(-x, -y + rb); s.quadraticCurveTo(-x, -y, -x + rb, -y);
  const b = 0.004; const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 7 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
export function buildCarrier(hex, { fp = false } = {}) { const cust = !fp;
  const parts = { plain: [], molle: [] }; const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  const add = (geo, x, y, z, rx, ry, rz, tone, kind = 'plain', col = null) => { geo = geo.index ? geo.toNonIndexed() : geo; if (kind === 'molle') { /* box-project UVs from the pre-transform position + normal, one tile = 10 cm */ const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v; if (az >= ax && az >= ay) { u = p.getX(i); v = p.getY(i); } else if (ax >= ay) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getZ(i); } uv[i * 2] = u * 10; uv[i * 2 + 1] = v * 10; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } else geo.deleteAttribute('uv');
    E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E); M.compose(new THREE.Vector3(x, y, z), Q, S1); geo.applyMatrix4(M); geo.userData = { tone: 1 + (tone - 1) * (cust ? 1.8 : 1.5), col }; parts[kind].push(geo); return geo; };
  const bx = (w, h, d, x, y, z, tone, kind, rx, ry, rz, r = 0, col = null) => add(r > 0 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz, tone, kind, col);
  const cyl = (rt, rb, h, x, y, z, rx, ry, rz, tone, col) => add(new THREE.CylinderGeometry(rt, rb, h, 8, 1), x, y, z, rx, ry, rz, tone, 'plain', col);
  // ---- r17b: everything is placed in the final frame (y up from the spine003 bone). Sternal notch ~ +0.18, collarbones just under it: the front plate bag runs +0.165 (top, just under the collarbones) to -0.125,
  // the mag placard sits on its lower half, the admin pouch on the upper chest, the cummerbund wraps the lower ribs (-0.26..-0.06). Customize measures the leaning rig (bone frame), FP the upright body.
  const YC = 0.02, FZ = cust ? 0.131 : 0.157, FR = cust ? -0.12 : -0.17, TF = Math.tan(FR); const fz = (y, k) => FZ + k + (y - YC) * TF; /* panel-relative z that follows the tilt */
  add(plateBag(0.272, 0.292, 0.026, 0.042), 0, YC, fz(YC, 0.006), FR, 0, 0, 1.0, 'molle'); /* r23 v3: SAPI swimmer-cut bag with soft rounded corners */
  bx(0.285, 0.012, 0.03, 0, 0.165, fz(0.165, 0.015), 0.8, 'plain', FR, 0, 0, 0.004); /* piped top edge */
  // ---- mag placard: three open-top rifle mag pouches, the polymer mags show over the top, bungee retention across each mouth
  const PY = -0.038; const PZ = (y) => fz(y, 0.018); const magTone = [0.9, 1.0, 0.95];
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.082, t = magTone[i];
    bx(0.077, 0.135, 0.044, x, PY, PZ(PY) + 0.014, 1.0 + (i - 1) * 0.05 + (cust ? 0.3 : 0.12), 'molle', FR, 0, 0, 0.006); /* pouch body (MOLLE sides) */
    bx(0.058, 0.026, 0.032, x, PY + 0.079, PZ(PY + 0.079) + 0.0275, 1, 'plain', FR, 0, 0, 0.004, 0x1e1f20); /* the mag's polymer top, black */
    bx(0.05, 0.006, 0.026, x, PY + 0.093, PZ(PY + 0.093) + 0.0282, 1, 'plain', FR, 0, 0, 0.002, 0x2a2b2c); /* feed lips / follower */
    bx(0.071, 0.012, 0.007, x, PY + 0.056, PZ(PY + 0.056) + 0.0505, 0.6, 'plain', FR, 0, 0, 0.002, 0x181919); /* bungee shock-cord retention across the mouth */
    bx(0.014, 0.038, 0.004, x, PY + 0.024, PZ(PY + 0.024) + 0.0605, 0.7 + t * 0.2, 'plain', FR, 0, 0, 0.0015); /* pull tab / drain tab */ }
  bx(0.255, 0.014, 0.012, 0, PY - 0.07, PZ(PY - 0.07) + 0.014, 0.85, 'plain', FR, 0, 0, 0.003); /* placard bottom hem */
  if (fp) { /* r19 look-down readability: dark seam gaps between the mag pouches, a stitched seam line down each pouch front, and the pouch side walls shaded darker so each pouch separates from its neighbours */
    for (let i = 0; i < 2; i++) { const x = (i - 0.5) * 0.082; bx(0.006, 0.128, 0.004, x, PY - 0.002, PZ(PY) + 0.0365, 0.28, 'plain', FR, 0, 0, 0.001); }
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.082; for (const sx of [-1, 1]) bx(0.0035, 0.122, 0.003, x + sx * 0.0355, PY - 0.004, PZ(PY) + 0.0372, 0.45, 'plain', FR, 0, 0, 0.0008);
      for (let k = 0; k < 9; k++) bx(0.0032, 0.0042, 0.0016, x + 0.026, PY - 0.056 + k * 0.0125, PZ(PY) + 0.0375, 1.9, 'plain', FR, 0, 0, 0.0004); /* stitch dashes near the pouch edge */ }
    bx(0.25, 0.004, 0.003, 0, PY + 0.066, PZ(PY) + 0.0372, 0.4, 'plain', FR, 0, 0, 0.0008); /* top seam where the pouches meet the panel */
    bx(0.172, 0.0035, 0.003, 0, 0.1125, fz(0.1125, 0.0545), 0.42, 'plain', FR, 0, 0, 0.0008); /* admin pouch flap seam */
    for (let k = 0; k < 14; k++) bx(0.0045, 0.0022, 0.0016, -0.078 + k * 0.012, 0.1175, fz(0.1175, 0.0548), 1.8, 'plain', FR, 0, 0, 0.0004); /* flap stitching */ }
  // ---- admin pouch (flat, velcro flap) across the upper chest, sticker-patch panel
  bx(0.17, 0.075, 0.016, 0, 0.108, fz(0.108, 0.0405), 1.1, 'plain', FR, 0, 0, 0.004); bx(0.17, 0.032, 0.008, 0, 0.13, fz(0.13, 0.05), 0.92, 'plain', FR, 0, 0, 0.003); /* flap */
  bx(0.05, 0.02, 0.003, -0.045, 0.108, fz(0.108, 0.056), 1.5, 'plain', FR, 0, 0, 0.0008, 0x2c2d2a); /* velcro patch */
  // ---- cummerbund profile (y, front z, back z, half width) per mode: measured on the body, front/back centre line
  const prof = cust ? [[-0.27, 0.215, -0.02, 0.152], [-0.2, 0.179, -0.031, 0.142], [-0.15, 0.153, -0.06, 0.138], [-0.1, 0.133, -0.11, 0.138], [-0.05, 0.123, -0.126, 0.145]]
                    : [[-0.27, 0.126, -0.125, 0.155], [-0.2, 0.107, -0.094, 0.145], [-0.15, 0.102, -0.095, 0.14], [-0.1, 0.109, -0.126, 0.138], [-0.05, 0.115, -0.128, 0.15]];
  const lerpP = (y) => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][0]) { const t = (y - prof[i][0]) / (prof[i + 1][0] - prof[i][0]); return prof[i].map((v, k) => v + (prof[i + 1][k] - v) * t); } return prof[prof.length - 1]; };
  // ---- radio pouch on the left side of the cummerbund (+x) with the radio and a stub antenna
  const RYc = -0.15, rp = lerpP(RYc), RX = rp[3] + 0.046, RZ = (rp[1] + rp[2]) / 2 + 0.02;
  bx(0.062, 0.15, 0.056, RX, RYc, RZ, 1.1, 'molle', 0, 0.12, 0, 0.007); bx(0.052, 0.045, 0.04, RX + 0.001, RYc + 0.091, RZ, 1, 'plain', 0, 0.12, 0, 0.004, 0x1c1d1e);
  cyl(0.0042, 0.0034, 0.1, RX + 0.012, RYc + 0.143, RZ - 0.008, -0.08, 0, -0.1, 1, 0x121313); bx(0.012, 0.012, 0.01, RX - 0.017, RYc + 0.082, RZ + 0.008, 1, 'plain', 0, 0.12, 0, 0.002, 0x2a2b2b); /* antenna + PTT knob */
  // ---- cummerbund following the measured torso: superelliptic ring with outward offset
  const NS = 30, ring = [], idx = []; const ys = [-0.26, -0.21, -0.16, -0.11, -0.06], off = 0.013; const pos = [], uvs = [];
  for (let r = 0; r < ys.length; r++) { const [, zf, zb, hw] = lerpP(ys[r]); const cz = (zf + zb) / 2, az = (zf - zb) / 2 + off, ax = hw + off; for (let k = 0; k <= NS; k++) { const a = (k / NS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.6; const x = ax * Math.sign(c) * Math.pow(Math.abs(c), e), z = cz + az * Math.sign(s) * Math.pow(Math.abs(s), e); pos.push(x, ys[r], z); uvs.push((k / NS) * 0.9 * 4, ys[r] * 10); } }
  for (let r = 0; r < ys.length - 1; r++) for (let k = 0; k < NS; k++) { const a = r * (NS + 1) + k, b = a + 1, c = a + NS + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.setIndex(idx); rg.computeVertexNormals(); { const rn = rg.toNonIndexed(); rn.userData = { tone: cust ? 1.12 : 0.98 }; parts.molle.push(rn); }
  { const p0 = lerpP(-0.14), tx = p0[3] * 0.62 + 0.012, tz = p0[1] * 0.78 + 0.01; bx(0.05, 0.12, 0.03, tx, -0.14, tz, 0.8, 'plain', 0, 0.55, 0, 0.004); bx(0.05, 0.12, 0.03, -tx, -0.14, tz, 0.8, 'plain', 0, -0.55, 0, 0.004); } /* front elastic tabs where the cummerbund meets the panel */
  { const pb = lerpP(-0.19), bxx = pb[3] + off + 0.006, bz = (pb[1] + pb[2]) / 2 - 0.02; bx(0.008, 0.026, 0.01, bxx, -0.17, bz, 1.4, 'plain', 0, 0, 0, 0.001, 0x1b1c1d); bx(0.008, 0.026, 0.01, bxx, -0.2, bz, 1.4, 'plain', 0, 0, 0, 0.001, 0x1b1c1d); } /* side-release buckle */
  // ---- shoulder straps (front panel top -> over the shoulder -> rear panel top), padded; each leg is a box oriented along its segment
  const seg = (P, Q, w, t, tone) => { const d = new THREE.Vector3().subVectors(Q, P), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()); const e = new THREE.Euler().setFromQuaternion(q); const c = new THREE.Vector3().addVectors(P, Q).multiplyScalar(0.5); bx(w, t, L + 0.006, c.x, c.y, c.z, tone, 'plain', e.x, e.y, e.z, 0.003); };
  const SY = cust ? 0.19 : 0.2; for (const sx of [-1, 1]) { const X = sx * (cust ? 0.1 : 0.108); const P0 = new THREE.Vector3(sx * 0.088, 0.16, fz(0.16, 0.012)), P1 = new THREE.Vector3(X, SY, 0.03), P2 = new THREE.Vector3(X, SY, -0.1), P3 = new THREE.Vector3(sx * 0.088, 0.16, -0.205); const sT = cust ? 1 : 0.62; seg(P0, P1, 0.04, 0.01, 0.72 * sT); seg(P1, P2, 0.044, 0.012, 0.78 * sT); seg(P2, P3, 0.04, 0.01, 0.72 * sT); }
  // ---- r23 camboot v3: extra grounded SWAT armour, all in the carrier colour (painted with the vest)
  // padded neck / throat collar yoke: a soft curved pad sitting on the upper chest between the shoulder straps, plus the rear collar pad
  { const cy = 0.172; bx(0.15, 0.04, 0.034, 0, cy, fz(cy, 0.012), 1.05, 'plain', FR, 0, 0, 0.014); for (const sx of [-1, 1]) bx(0.05, 0.036, 0.03, sx * 0.088, cy - 0.004, fz(cy, 0.004) - 0.004, 1.0, 'plain', FR, sx * 0.45, 0, 0.012);
    bx(0.16, 0.038, 0.032, 0, 0.176, -0.2, 1.0, 'plain', -0.25, 0, 0, 0.013); }
  // lower-abdominal dangler: a flat armour flap hung from the bottom edge of the front plate bag on two short straps
  { const dy = -0.2, dz = fz(dy, 0.012) + 0.05; bx(0.18, 0.105, 0.02, 0, dy + 0.005, dz - 0.028, 0.96, 'molle', FR * 0.5, 0, 0, 0.01); for (const sx of [-1, 1]) bx(0.024, 0.05, 0.008, sx * 0.06, -0.135, dz - 0.004, 0.75, 'plain', 0, 0, 0, 0.002);
    bx(0.17, 0.012, 0.022, 0, dy - 0.045, dz - 0.028, 0.8, 'plain', 0, 0, 0, 0.004); }
  // side ballistic plate pouches on the cummerbund (both sides), rounded
  for (const sx of [-1, 1]) { const pp = lerpP(-0.16); bx(0.026, 0.15, 0.12, sx * (pp[3] + off + 0.012), -0.16, (pp[1] + pp[2]) / 2 - 0.005, 1.04, 'molle', 0, 0, 0, 0.01); }
  // IFAK pouch on the right rear-side of the cummerbund (-x), below the buckle
  { const pp = lerpP(-0.17); bx(0.05, 0.1, 0.075, -(pp[3] + off + 0.024), -0.2, (pp[1] + pp[2]) / 2 - 0.07, 1.08, 'plain', 0, -0.5, 0, 0.01); bx(0.03, 0.012, 0.004, -(pp[3] + off + 0.05), -0.165, (pp[1] + pp[2]) / 2 - 0.07, 1.6, 'plain', 0, -0.5, 0, 0.001); }
  // ---- rear panel + drag handle
  add(plateBag(0.268, 0.288, 0.026, 0.042), 0, 0.03, -0.152, -0.25, 0, 0, 0.95, 'molle'); bx(0.1, 0.016, 0.014, 0, 0.17, -0.2, 0.6, 'plain', -0.25, 0, 0, 0.004);
  const g = new THREE.Group(); g.name = 'carrier18'; const meshes = []; const base = new THREE.Color(hex);
  for (const kind of ['plain', 'molle']) { const list = parts[kind]; let n = 0; for (const p of list) n += p.attributes.position.count; if (!n) continue; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), T = new Float32Array(n), K = new Float32Array(n * 3); let o = 0;
    for (const p of list) { const c = p.attributes.position.count; P.set(p.attributes.position.array, o * 3); N.set(p.attributes.normal.array, o * 3); if (p.attributes.uv) U.set(p.attributes.uv.array, o * 2); const ud = p.userData || { tone: 1 }; const cc = ud.col != null ? new THREE.Color(ud.col) : null; for (let i = 0; i < c; i++) { T[o + i] = ud.tone ?? 1; if (cc) { K[(o + i) * 3] = cc.r; K[(o + i) * 3 + 1] = cc.g; K[(o + i) * 3 + 2] = cc.b; } else K[(o + i) * 3] = -1; } o += c; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (kind === 'molle') geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.userData = { T, K };
    const mesh = new THREE.Mesh(geo, carrierMat(kind === 'molle', fp)); mesh.frustumCulled = false; mesh.castShadow = false; g.add(mesh); meshes.push(mesh); }
  const paint = (hx) => { const b = new THREE.Color(hx); for (const m of meshes) { const { T, K } = m.geometry.userData, C = m.geometry.attributes.color, n = T.length; for (let i = 0; i < n; i++) { const t = T[i]; let r, gg, bb; if (K[i * 3] >= 0) { r = K[i * 3]; gg = K[i * 3 + 1]; bb = K[i * 3 + 2]; } else { r = b.r * t; gg = b.g * t; bb = b.b * t; } const lift = fp ? 0.014 + 0.006 * t : 0.003 + 0.002 * t; /* nylon never reads pure black: sRGB ~ 40 floor at tone 1 */ C.setXYZ(i, r * 0.92 + lift, gg * 0.92 + lift, bb * 0.92 + lift * 1.05); } C.needsUpdate = true; } };
  paint(hex); g.userData.paint = paint; let tris = 0; for (const m of meshes) tris += m.geometry.attributes.position.count / 3; g.userData.tris = tris; return g; }
