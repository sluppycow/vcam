import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// r26 customize: expanded operator loadout options + the procedural gear that shows them.
// Everything is parented to the same bones as the existing gear, so the Customize preview, the intro / menu operator,
// the first-person look-down body and co-op teammate avatars all show the same look from one loadout object.

export const DEF_X = { headgear: 'fast', face: 'bala', rig: 'standard', patch: 'none', sleeves: 'full', finish: 'black', suppressor: 'off', laser: 'off' };
export const HEADGEAR = { fast: 'FAST Helmet', nvg: 'FAST + Dual NVG', visor: 'FAST + Visor', cap: 'Ballistic Cap + Comms', boonie: 'Boonie / Low-Pro' };
export const FACEWEAR = { bala: 'Balaclava', goggles: 'Balaclava + Goggles', glasses: 'Balaclava + Ballistic Glasses', half: 'Half-Mask + Goggles' };
export const RIGS = { standard: 'Standard MOLLE', breacher: 'Heavy Breacher', recon: 'Light Recon' };
export const PATCHES = { none: 'None', sfpd: 'SFPD', swat: 'SWAT', flag: 'US Flag', ir: 'IR Blackout' };
export const SLEEVES = { full: 'Full Sleeve', rolled: 'Rolled Sleeves' };
export const FINISHES = { black: ['Matte Black', 0x1c1d1f], fde: ['FDE Tan', 0x9a8462], od: ['OD Green', 0x4b5238], twotone: ['Urban Two-Tone', 0x6c7073] };
export const ONOFF = { off: 'Off', on: 'On' };
export const UNIFORM_X = { // [label, shirt torso, sleeves, pants, boots]
  grey: ['Urban Grey', 0x4a4d4f, 0x505356, 0x434648, 0x1a1a1b],
  multicam: ['MultiCam', 0x8a7a58, 0x8d7d5b, 0x847454, 0x3a332a],
  navy: ['Navy Metro', 0x1d2638, 0x212b40, 0x1a2233, 0x101116],
  night: ['Night Ops', 0x15171b, 0x181a1e, 0x121417, 0x0c0c0d],
};
export const COLOR_X = { multicam: ['MultiCam', 0x8a7a58], night: ['Night Ops', 0x15171b] };
export const GLOVE_X = { olive: 0x4c5232 };
export const SKIN = new THREE.Color(0x9c7a64);

const OPTS = { headgear: HEADGEAR, face: FACEWEAR, rig: RIGS, patch: PATCHES, sleeves: SLEEVES, finish: FINISHES, suppressor: ONOFF, laser: ONOFF };
export function sanitizeLoadout(L) { for (const k in DEF_X) if (!(L[k] in OPTS[k])) L[k] = DEF_X[k]; L.bala = 'on'; /* r26: the mask rule - lips and ears always covered */ return L; }

// ---------- camouflage pattern (procedural, tileable) ----------
let _camo = null;
export function camoTex() { if (_camo) return _camo; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // value noise on a wrapping lattice
  const noise = (u, v, n) => { const fx = u * n, fy = v * n, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const g = (a, b) => hsh(((a % n) + n) % n, ((b % n) + n) % n); return (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty; };
  const img = x.createImageData(S, S), D = img.data;
  const cols = [[0.80, 0.72, 0.56], [0.62, 0.56, 0.40], [0.46, 0.45, 0.31], [0.33, 0.31, 0.22], [0.56, 0.42, 0.29]]; // MultiCam-like: cream, tan, olive, dark brown, coyote
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S;
    const big = noise(u, v, 4) * 0.6 + noise(u, v, 8) * 0.3 + noise(u, v, 16) * 0.1;
    let k = big < 0.40 ? 0 : big < 0.50 ? 1 : big < 0.60 ? 2 : 3; if (noise(u + 0.37, v + 0.11, 6) > 0.66) k = 4;
    const blot = noise(u, v, 32) > 0.62 ? 0.86 : 1; /* small dark speckles */
    const fib = 0.94 + hsh(i, j) * 0.12; const o = (j * S + i) * 4; for (let q = 0; q < 3; q++) D[o + q] = Math.round(255 * Math.min(1, cols[k][q] * blot * fib)); D[o + 3] = 255; }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (_camo = t); }

// inject a triplanar camo blend into a MeshStandardMaterial that already has vObjP (uniform body / FP body) or vLP (carrier)
export function camoMaterial(mat, varying, scale) {
  if (mat.userData.uCamo) return mat.userData.uCamo; const u = { value: 0 }; mat.userData.uCamo = u; const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); sh.uniforms.uCamo = u; sh.uniforms.tCamo = { value: camoTex() };
    if (!sh.fragmentShader.includes('varying vec3 ' + varying)) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 ' + varying + ';');
    if (!sh.vertexShader.includes('varying vec3 ' + varying)) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 ' + varying + ';').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + varying + ' = position;'); }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCamo; uniform sampler2D tCamo;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (uCamo > 0.5) { vec3 cN = abs(normalize(cross(dFdx(' + varying + '), dFdy(' + varying + ')))); cN /= max(cN.x + cN.y + cN.z, 1e-5); vec3 cT = texture2D(tCamo, ' + varying + '.zy * ' + scale.toFixed(2) + ').rgb * cN.x + texture2D(tCamo, ' + varying + '.xz * ' + scale.toFixed(2) + ').rgb * cN.y + texture2D(tCamo, ' + varying + '.xy * ' + scale.toFixed(2) + ').rgb * cN.z; float cL = dot(diffuseColor.rgb, vec3(0.3333)); diffuseColor.rgb = cT * (0.55 + 0.9 * cL) * 1.15; }'); if (varying === 'vObjP' && mat.userData.hasRSkin) { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (vRSkin > 0.75) { diffuseColor.rgb = vec3(0.33, 0.19, 0.13) * (0.92 + 0.12 * fract(sin(dot(floor(vObjP * 900.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453)); } /* r26 rolled sleeve: bare forearm skin stays skin under MultiCam */'); } };
  const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => ''; mat.customProgramCacheKey = () => pk() + '-camo'; mat.needsUpdate = true; return u; }

// ---------- patch textures ----------
const _patch = {};
export function patchTex(k) { if (_patch[k]) return _patch[k]; const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const border = (col) => { x.strokeStyle = col; x.lineWidth = 7; x.strokeRect(5, 5, W - 10, H - 10); };
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (k === 'flag') { for (let s = 0; s < 13; s++) { x.fillStyle = s % 2 ? '#d8d4cc' : '#8e1f1c'; x.fillRect(0, s * H / 13, W, H / 13 + 1); } x.fillStyle = '#1d2a55'; x.fillRect(0, 0, W * 0.42, H * 7 / 13);
    x.fillStyle = '#e8e6e0'; for (let r = 0; r < 5; r++) for (let q = 0; q < 6; q++) { x.beginPath(); x.arc(9 + q * 17 + (r % 2) * 8, 8 + r * 13, 2.6, 0, 7); x.fill(); } border('#9a968c'); }
  else if (k === 'ir') { x.fillStyle = '#3a3a33'; x.fillRect(0, 0, W, H); x.fillStyle = '#0e0e0d'; x.fillRect(14, 16, W - 28, H - 32); x.fillStyle = '#3a3a33'; x.font = 'bold 58px Arial'; x.fillText('IR', W / 2, H / 2 + 3); border('#222220'); }
  else { const sw = k === 'swat'; x.fillStyle = sw ? '#101113' : '#141b2c'; x.fillRect(0, 0, W, H); x.fillStyle = sw ? '#c9c9c2' : '#d9c27a'; x.font = 'bold ' + (sw ? 70 : 66) + 'px Arial'; x.fillText(sw ? 'SWAT' : 'SFPD', W / 2, H / 2 + 3); border(sw ? '#8a8a84' : '#b9a35e'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (_patch[k] = t); }

// ---------- small mesh helpers ----------
const MAT = {};
const mat = (key, hex, rough = 0.8, metal = 0, extra = {}) => { const id = key; if (!MAT[id]) MAT[id] = new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.4 }, extra)); return MAT[id]; };
const BLACK = () => mat('blk', 0x161719, 0.72), RUBBER = () => mat('rub', 0x101112, 0.9), TAN = () => mat('tanp', 0x8a7656, 0.7), LENS = () => mat('lens', 0x1a2228, 0.08, 0.6, { transparent: true, opacity: 0.72 });
const VISOR = () => mat('visor', 0x2a3138, 0.06, 0.5, { transparent: true, opacity: 0.55, side: THREE.DoubleSide });
function mesh(geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.frustumCulled = false; return o; }
const rb = (w, h, d, r = 0.003) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

// head-space measurements of an operator: helmet shell box, head centre
function measureHead(rig, B, helmet) { rig.updateMatrixWorld(true); const H = B.head; const hb = new THREE.Box3();
  if (helmet) helmet.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, ix = m.geometry.index, v = new THREE.Vector3(); const n = ix ? ix.count : p.count; for (let t = 0; t < n; t++) { const i = ix ? ix.getX(t) : t; v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); hb.expandByPoint(H.worldToLocal(v)); } });
  if (hb.isEmpty()) hb.set(new THREE.Vector3(-0.1, 0.06, -0.13), new THREE.Vector3(0.1, 0.25, 0.12));
  return hb; }

// strap arc around the head at eye height (head space), from one temple round the back to the other
function headStrap(hb, y, m, thick = 0.003, halfW = 0.011) { const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2; const rx = (hb.max.x - hb.min.x) / 2 + 0.012, rz = (hb.max.z - hb.min.z) / 2 + 0.012;
  const pts = []; for (let i = 0; i <= 40; i++) { const a = Math.PI * 0.5 + (i / 40) * Math.PI; /* from +x side round the back (-z) to -x side */ pts.push(new THREE.Vector3(cx + Math.cos(a) * rx * (Math.abs(Math.cos(a)) > 0.9 ? 1 : 1), y, cz - Math.abs(Math.sin(a)) * rz)); }
  // simpler: ellipse from angle 0 (right temple) through back
  const P = []; for (let i = 0; i <= 48; i++) { const a = -Math.PI * 0.08 + (i / 48) * (Math.PI * 1.16); P.push(new THREE.Vector3(cx + Math.cos(a) * rx, y, cz - Math.sin(a) * rz)); }
  const curve = new THREE.CatmullRomCurve3(P); const g = new THREE.Group();
  // flat band: tube squashed radially
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, halfW, 6, false), m); tube.scale.set(1, thick / halfW * 1.0, 1); tube.frustumCulled = false;
  // scale around the strap centre vertically: TubeGeometry is round; flatten in y by scaling about y
  const flat = new THREE.Group(); flat.add(tube); tube.position.y = -y; flat.position.y = y; flat.scale.y = Math.max(0.12, thick / halfW); g.add(flat); return g; }

// ---------- headgear ----------
function buildNVG(hb, hex) { const g = new THREE.Group(); g.name = 'hg_nvg'; const shell = mat('helm', hex, 0.55); const cx = (hb.min.x + hb.max.x) / 2, top = hb.max.y, fz = hb.max.z;
  // shroud plate on the front of the shell + mount arm
  g.add(mesh(rb(0.05, 0.045, 0.012, 0.004), BLACK(), cx, top - 0.055, fz - 0.004, -0.35));
  const arm = new THREE.Group(); arm.position.set(cx, top - 0.035, fz - 0.012); g.add(arm);
  arm.add(mesh(rb(0.03, 0.022, 0.03, 0.004), BLACK(), 0, 0.012, 0.012));
  arm.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 10), BLACK(), 0, 0.0, 0.0, 0, 0, Math.PI / 2)); /* pivot axle */
  // bridge + two tubes flipped UP over the front of the helmet
  const br = new THREE.Group(); br.position.set(0, 0.02, 0.02); br.rotation.x = -1.15; arm.add(br);
  br.add(mesh(rb(0.1, 0.016, 0.03, 0.004), BLACK(), 0, 0.0, 0.03));
  br.add(mesh(rb(0.03, 0.03, 0.035, 0.005), BLACK(), 0, -0.004, 0.004));
  for (const sx of [-1, 1]) { const t = new THREE.Group(); t.position.set(sx * 0.033, 0.004, 0.04); br.add(t);
    t.add(mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.075, 18), BLACK(), 0, 0, 0.02, Math.PI / 2));
    t.add(mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.012, 18), RUBBER(), 0, 0, 0.058, Math.PI / 2)); /* objective ring */
    t.add(mesh(new THREE.CircleGeometry(0.0145, 18), mat('obj', 0x1c2a26, 0.05, 0.7), 0, 0, 0.0645));
    t.add(mesh(new THREE.CylinderGeometry(0.014, 0.0165, 0.018, 18), RUBBER(), 0, 0, -0.026, Math.PI / 2)); /* eyepiece */
    t.add(mesh(rb(0.012, 0.008, 0.012, 0.002), BLACK(), sx * 0.012, 0.014, 0.0)); }
  br.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 8), BLACK(), 0, 0.012, 0.03)); /* battery cap */
  g.userData.shell = shell; return g; }
function buildVisorMount(hb) { const g = new THREE.Group(); g.name = 'hg_visor'; const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2, top = hb.max.y;
  const rx = (hb.max.x - hb.min.x) / 2 + 0.004;
  // side rails + pivot knobs at the temples
  for (const sx of [-1, 1]) { g.add(mesh(rb(0.008, 0.018, 0.06, 0.003), BLACK(), cx + sx * (rx + 0.002), top - 0.08, hb.max.z - 0.055)); g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 14), BLACK(), cx + sx * (rx + 0.008), top - 0.078, hb.max.z - 0.03, 0, 0, Math.PI / 2)); }
  // ballistic visor flipped up: a curved shield sweeping back over the front of the crown, framed top and bottom
  const R = 0.15, vs = new THREE.Group(); vs.position.set(cx, top - R - 0.012, hb.max.z - 0.03); g.add(vs);
  const arc = 1.75, p0 = 0.12; /* theta from the top: 0.62 (front, just above the rim) -> 2.37 (back over the crown) */
  const shield = new THREE.Mesh(new THREE.SphereGeometry(R, 30, 10, Math.PI / 2 - arc * 0.62, arc * 1.24, p0, 0.78), VISOR()); shield.scale.set(1, 1, 1.08); shield.frustumCulled = false; vs.add(shield);
  for (const th of [p0 + 0.02, p0 + 0.76]) { const fr = new THREE.Mesh(new THREE.TorusGeometry(R * Math.sin(th) + 0.001, 0.004, 5, 30, arc * 1.24), BLACK()); fr.rotation.z = Math.PI / 2 - arc * 0.62; fr.rotation.x = 0; fr.position.y = R * Math.cos(th); fr.scale.z = 1.08; fr.frustumCulled = false; vs.add(fr); }
  return g; }
function headset(g, hb, cx, cy, cz, rx) { // Peltor-style: ear cups over the ears + band over the crown + mic boom
  for (const sx of [-1, 1]) { const cup = mesh(new THREE.CylinderGeometry(0.04, 0.043, 0.03, 20), mat('cup', 0x1e2420, 0.6), cx + sx * (rx + 0.012), cy - 0.035, cz - 0.012, 0, 0, Math.PI / 2); g.add(cup);
    g.add(mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 20), RUBBER(), cx + sx * (rx - 0.002), cy - 0.035, cz - 0.012, 0, Math.PI / 2, 0)); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(rx + 0.012, 0.006, 6, 28, Math.PI), BLACK()); band.position.set(cx, cy - 0.035, cz - 0.012); band.scale.y = (hb.max.y - cy + 0.05) / (rx + 0.012); band.frustumCulled = false; g.add(band);
  const mic = new THREE.CatmullRomCurve3([new THREE.Vector3(cx + rx + 0.02, cy - 0.06, cz - 0.0), new THREE.Vector3(cx + rx * 0.9, cy - 0.1, cz + 0.07), new THREE.Vector3(cx + 0.035, cy - 0.105, cz + 0.125)]);
  g.add(mesh(new THREE.TubeGeometry(mic, 16, 0.0028, 6, false), BLACK())); g.add(mesh(new THREE.SphereGeometry(0.008, 10, 8), RUBBER(), cx + 0.035, cy - 0.105, cz + 0.125)); }
function buildCap(hb, hex) { const g = new THREE.Group(); g.name = 'hg_cap'; const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2; const rx = (hb.max.x - hb.min.x) / 2 - 0.004, rz = (hb.max.z - hb.min.z) / 2 - 0.002;
  const fab = mat('capfab', hex, 0.92); const crownY = hb.max.y - 0.075;
  const crown = mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), fab, cx, crownY, cz - 0.004); crown.scale.set(rx, 0.085, rz); g.add(crown);
  const band = mesh(new THREE.CylinderGeometry(1, 1.02, 0.035, 28, 1, true), fab, cx, crownY - 0.012, cz - 0.004); band.scale.set(rx, 1, rz); band.material = fab; g.add(band);
  const brim = mesh(new THREE.CylinderGeometry(1, 1, 0.006, 28, 1, false, -Math.PI * 0.42, Math.PI * 0.84), fab, cx, crownY - 0.026, cz + rz * 0.55); brim.scale.set(rx * 1.0, 1, rz * 0.95); brim.rotation.x = 0.08; g.add(brim);
  g.add(mesh(rb(0.03, 0.012, 0.004, 0.001), mat('patch', 0x22231f, 0.95), cx, crownY + 0.028, cz + rz * 0.97)); /* front hook-velcro patch */
  headset(g, hb, cx, crownY + 0.03, cz, rx); return g; }
function buildBoonie(hb, hex) { const g = new THREE.Group(); g.name = 'hg_boonie'; const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2; const rx = (hb.max.x - hb.min.x) / 2 + 0.004, rz = (hb.max.z - hb.min.z) / 2 + 0.004;
  const fab = mat('boofab', hex, 0.95); fab.side = THREE.DoubleSide; const y0 = hb.max.y - 0.062;
  const crown = mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.052, 32, 1, true), fab, cx, y0 + 0.026, cz); crown.scale.set(rx, 1, rz); g.add(crown);
  const topc = mesh(new THREE.SphereGeometry(1, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), fab, cx, y0 + 0.05, cz); topc.scale.set(rx * 0.9, 0.018, rz * 0.9); g.add(topc);
  // wide sloping brim: truncated cone from the crown base out and down
  const brim = mesh(new THREE.CylinderGeometry(1.0, 1.42, 0.034, 40, 1, true), fab, cx, y0 - 0.012, cz); brim.scale.set(rx, 1, rz); g.add(brim);
  const brimEdge = mesh(new THREE.TorusGeometry(1.41, 0.012, 5, 40), fab, cx, y0 - 0.029, cz, Math.PI / 2); brimEdge.scale.set(rx, rz, 1); g.add(brimEdge);
  const band = mesh(new THREE.CylinderGeometry(1.012, 1.012, 0.014, 32, 1, true), mat('booband', 0x2a2b26, 0.9), cx, y0 + 0.01, cz); band.scale.set(rx, 1, rz); g.add(band); /* hat band */
  return g; }
// ---------- facewear ----------
function buildGoggles(hb, big) { const g = new THREE.Group(); g.name = big ? 'fw_goggles' : 'fw_glasses'; const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2; const rx = (hb.max.x - hb.min.x) / 2, rz = (hb.max.z - hb.min.z) / 2;
  const eyeY = 0.098; const front = hb.max.z - 0.012; /* helmet front is ahead of the face; the face sits ~2-3 cm behind */
  if (big) { const fz = front + 0.004;
    g.add(mesh(rb(0.15, 0.05, 0.03, 0.012), RUBBER(), cx, eyeY, fz - 0.004));
    g.add(mesh(rb(0.136, 0.04, 0.006, 0.01), LENS(), cx, eyeY, fz + 0.013));
    for (const sx of [-1, 1]) g.add(mesh(rb(0.012, 0.03, 0.03, 0.003), BLACK(), cx + sx * 0.08, eyeY, fz - 0.012)); /* outriggers */
  } else { const fz = front - 0.002;
    for (const sx of [-1, 1]) { g.add(mesh(rb(0.064, 0.034, 0.004, 0.008), LENS(), cx + sx * 0.035, eyeY, fz + 0.004, 0, sx * -0.18, 0));
      g.add(mesh(rb(0.07, 0.006, 0.006, 0.002), BLACK(), cx + sx * 0.035, eyeY + 0.018, fz + 0.003, 0, sx * -0.18, 0));
      g.add(mesh(rb(0.006, 0.008, 0.13, 0.002), BLACK(), cx + sx * (rx + 0.0), eyeY + 0.004, cz + 0.0)); /* temples back to the ears */ }
    g.add(mesh(rb(0.014, 0.006, 0.006, 0.002), BLACK(), cx, eyeY + 0.01, fz + 0.008)); }
  g.add(headStrap(hb, eyeY, big ? mat('gstrap', 0x1b1c1a, 0.95) : BLACK(), big ? 0.004 : 0.003, big ? 0.016 : 0.004));
  return g; }
function buildHalfMask(hb) { const g = new THREE.Group(); g.name = 'fw_half'; const cx = (hb.min.x + hb.max.x) / 2, cz = (hb.min.z + hb.max.z) / 2;
  // rigid lower-face mask shell over the balaclava: nose bridge down over mouth and chin, side wings back toward the ears (ears stay covered by the knit)
  const prof = []; const N = 18; for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.5 + (i / N) * Math.PI; prof.push(a); }
  const pos = [], idx = []; const rx = 0.072, rzF = hb.max.z - 0.03;
  const rows = [[0.066, 0.86], [0.045, 1.0], [0.02, 1.02], [-0.005, 0.98], [-0.03, 0.86], [-0.05, 0.66]];
  rows.forEach(([y, s], j) => { for (let i = 0; i <= N; i++) { const a = prof[i]; const zz = Math.cos(a); const front = zz > 0 ? zz : zz * 0.8; pos.push(cx + Math.sin(a) * rx * s, y, cz + 0.0 + front * (rzF - cz) * s + 0.006); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals();
  const m = new THREE.Mesh(ge, mat('halfm', 0x1a1b1a, 0.55, 0.05, { side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m);
  for (const sx of [-1, 1]) for (const y of [0.03, -0.012]) for (let k = 0; k < 3; k++) g.add(mesh(rb(0.012, 0.003, 0.003, 0.001), RUBBER(), cx + sx * (0.03 + k * 0.0), y - k * 0.006, cz + (rzF - cz) * 0.92 + 0.004));
  return g; }

// ---------- operator gear record ----------
export function attachOperatorGear(op) { const { rig, B } = op; const hb = measureHead(rig, B, op.helmet); op.hb = hb;
  const H = B.head; const hg = {}, fw = {};
  hg.nvg = buildNVG(hb, 0x1b1c1e); hg.visor = buildVisorMount(hb); hg.cap = buildCap(hb, 0x1b1c1e); hg.boonie = buildBoonie(hb, 0x3d4433);
  for (const k in hg) { H.add(hg[k]); hg[k].visible = false; }
  fw.goggles = buildGoggles(hb, true); fw.glasses = buildGoggles(hb, false); fw.half = buildHalfMask(hb); fw.halfg = buildGoggles(hb, true);
  for (const k in fw) { H.add(fw[k]); fw[k].visible = false; }
  // chin strap group: the last group added to the head by chinStrap (unnamed); find it by its buckle mesh later
  op.hg = hg; op.fw = fw; op.strap = H.children.find((c) => c.isGroup && c.userData.fit) || null;
  rig.updateMatrixWorld(true); op.rigAtt = buildRigAttachments(op); return op; }

// carrier-space attachments (carrier local: +y up, +z forward)
function buildRigAttachments(op) { const C = op.carrier; const out = { breacher: new THREE.Group(), recon: new THREE.Group(), pads: new THREE.Group(), patches: {} };
  const fab = mat('rigfab', 0x2a2c28, 0.92); const YC = 0.02, FZ = 0.131, TF = Math.tan(-0.12); const fz = (y, k) => FZ + k + (y - YC) * TF;
  const B = out.breacher; B.name = 'rig_breacher';
  // second row of rifle mag pouches under the placard, on the dangler / lower front
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.078, y = -0.2; B.add(mesh(rb(0.07, 0.12, 0.04, 0.006), fab, x, y, fz(y, 0.012) + 0.05)); B.add(mesh(rb(0.064, 0.03, 0.012, 0.003), fab, x, y + 0.065, fz(y, 0.012) + 0.066)); B.add(mesh(rb(0.05, 0.024, 0.03, 0.003), mat('polymag', 0x1e1f20, 0.6), x, y + 0.066, fz(y, 0.012) + 0.05)); }
  // utility / breaching pouch on the left cummerbund (-x? radio is +x) and a shotgun shell card on the right chest
  B.add(mesh(rb(0.07, 0.11, 0.05, 0.008), fab, -0.19, -0.15, 0.05)); B.add(mesh(rb(0.072, 0.04, 0.052, 0.006), fab, -0.19, -0.085, 0.05));
  const card = mesh(rb(0.05, 0.08, 0.012, 0.003), fab, 0.105, -0.03, fz(-0.03, 0.05)); B.add(card); for (let k = 0; k < 4; k++) B.add(mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.06, 10), mat('shell', 0x8e1c16, 0.5), 0.087 + k * 0.012, -0.018, fz(-0.018, 0.058)));
  // radio on the upper chest / shoulder strap with a tall whip antenna + hand mic on the other strap
  B.add(mesh(rb(0.036, 0.08, 0.022, 0.004), BLACK(), 0.1, 0.1, fz(0.1, 0.03))); B.add(mesh(new THREE.CylinderGeometry(0.0025, 0.0035, 0.26, 6), RUBBER(), 0.108, 0.27, fz(0.1, 0.025) - 0.004, 0.05, 0, -0.05));
  B.add(mesh(rb(0.03, 0.055, 0.02, 0.005), BLACK(), -0.1, 0.1, fz(0.1, 0.03))); B.add(mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.12, 5), RUBBER(), -0.085, 0.03, fz(0.05, 0.035), 0, 0, 0.25)); /* coil-cord drop */
  out.pads.name = 'rig_pads'; for (const sx of [-1, 1]) { const p = mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), fab, sx * 0.19, 0.2, -0.02); p.scale.set(0.075, 0.035, 0.1); p.rotation.z = sx * -0.35; out.pads.add(p);
    const rim = mesh(new THREE.TorusGeometry(0.085, 0.006, 6, 20), fab, sx * 0.19, 0.2, -0.02, Math.PI / 2, 0, 0); rim.scale.set(0.9, 1.15, 0.42); rim.rotation.z = sx * -0.35; out.pads.add(rim); }
  // patches: chest (admin pouch front) + both upper arms (shoulder pocket area)
  const chest = new THREE.Group(); chest.position.set(0.045, 0.107, fz(0.107, 0.058)); chest.rotation.x = -0.12; out.chestPatch = chest; C.add(chest);
  out.armPatch = [];
  for (const k of Object.keys(PATCHES)) { if (k === 'none') continue; const m = new THREE.MeshStandardMaterial({ map: patchTex(k), roughness: 0.9, metalness: 0 });
    const grp = new THREE.Group(); grp.add(mesh(new THREE.PlaneGeometry(0.062, 0.031), m, 0, 0, 0)); chest.add(grp); out.patches[k] = [grp]; }
  C.add(B, out.recon, out.pads); for (const k in out) if (out[k] && out[k].isGroup) out[k].visible = false; for (const k in out.patches) out.patches[k].forEach((q) => (q.visible = false));
  // arm patches: placed on the upper-arm bones, outer side
  for (const s of ['L', 'R']) { const ub = op.B['upper_arm' + s]; if (!ub) continue; const grp = new THREE.Group(); grp.name = 'armPatch' + s; ub.add(grp); out.armPatch.push({ s, grp, mats: {} }); }
  return out; }

function placeArmPatches(op) { const R = op.rigAtt; if (!R || R.armPlaced) return; const rig = op.rig; rig.updateMatrixWorld(true);
  for (const A of R.armPatch) { const ub = op.B['upper_arm' + A.s]; const v = new THREE.Vector3(); const pts = [];
    rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const bi = bones.indexOf(ub); for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) w += sw.getComponent(i, k); if (w < 0.6) continue; m.getVertexPosition(i, v); pts.push(ub.worldToLocal(m.localToWorld(v.clone()))); } });
    if (!pts.length) continue; const ys = pts.map((p) => p.y); const yMid = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.62; const band = pts.filter((p) => Math.abs(p.y - yMid) < 0.03); if (!band.length) continue;
    const cx = band.reduce((a, p) => a + p.x, 0) / band.length; const outer = A.s === 'L' ? band.reduce((a, p) => (p.x < a.x ? p : a)) : band.reduce((a, p) => (p.x > a.x ? p : a));
    A.grp.position.set(outer.x + (A.s === 'L' ? -0.004 : 0.004), yMid, outer.z); A.grp.rotation.y = A.s === 'L' ? -Math.PI / 2 : Math.PI / 2;
    for (const k of Object.keys(PATCHES)) { if (k === 'none') continue; const m = new THREE.MeshStandardMaterial({ map: patchTex(k), roughness: 0.9 }); const q = mesh(new THREE.PlaneGeometry(0.056, 0.028), m); q.visible = false; A.grp.add(q); A.mats[k] = q; } }
  R.armPlaced = true; }

// rolled sleeves: build a rolled cuff ring on each forearm + skin-coloured forearm (vertex colours handled by uniformRig via rig.userData)
function rolledCuffs(op) { if (op.rollCuffs) return op.rollCuffs; op.rollCuffs = [];
  for (const s of ['L', 'R']) { const fb = op.B['forearm' + s]; if (!fb) continue; const g = new THREE.Group(); g.name = 'rolledCuff' + s; fb.add(g); op.rollCuffs.push({ s, g, fb }); g.visible = false; }
  return op.rollCuffs; }
function fitRolledCuffs(op, sleeveHex) { const list = rolledCuffs(op); const rig = op.rig;
  for (const R of list) { if (R.built) { R.mat.color.setHex(sleeveHex); continue; } rig.updateMatrixWorld(true); const fb = R.fb; const v = new THREE.Vector3(); const pts = [];
    rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; const bi = bones.indexOf(fb); for (let i = 0; i < si.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) w += sw.getComponent(i, k); if (w < 0.6) continue; m.getVertexPosition(i, v); pts.push(fb.worldToLocal(m.localToWorld(v.clone()))); } });
    if (!pts.length) continue; const y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y)); const yc = y0 + (y1 - y0) * 0.44; /* at the roll line (forearm bone y ~0.11) */ const band = pts.filter((p) => Math.abs(p.y - yc) < 0.015);
    const c = new THREE.Vector3(); band.forEach((p) => c.add(p)); c.multiplyScalar(1 / band.length); const rr = band.map((p) => Math.hypot(p.x - c.x, p.z - c.z)).sort((a, b) => a - b); const rad = rr[Math.floor(rr.length * 0.9)] || 0.045;
    R.mat = new THREE.MeshStandardMaterial({ color: sleeveHex, roughness: 0.93 });
    for (let k = 0; k < 3; k++) { const t = mesh(new THREE.TorusGeometry(rad * (1.0 + k * 0.012), 0.0085, 8, 24), R.mat, c.x, yc + (k - 1) * 0.013, c.z, Math.PI / 2); g_add(R.g, t); }
    R.built = true; } }
const g_add = (g, o) => g.add(o);

// ---------- apply a look ----------
export function applyOperatorGear(op, L, colors, uniforms) { if (!op || !op.hg) return; placeArmPatches(op);
  const hg = L.headgear || 'fast', helmetOn = hg === 'fast' || hg === 'nvg' || hg === 'visor';
  if (op.helmet) op.helmet.visible = helmetOn; if (op.strap) op.strap.visible = helmetOn;
  for (const k in op.hg) op.hg[k].visible = k === hg;
  const f = L.face || 'bala'; op.fw.goggles.visible = f === 'goggles'; op.fw.glasses.visible = f === 'glasses'; op.fw.half.visible = f === 'half'; op.fw.halfg.visible = f === 'half';
  const R = op.rigAtt; if (R) { const rig = L.rig || 'standard'; R.breacher.visible = rig === 'breacher'; R.pads.visible = rig === 'breacher';
    const pc = L.patch || 'none'; for (const k in R.patches) R.patches[k].forEach((q) => (q.visible = k === pc)); for (const A of R.armPatch) for (const k in A.mats) A.mats[k].visible = k === pc;
    // recon: hide nothing structural, but the dangler stays; recon shows as a lighter rig by hiding limb armour pads
    for (const s of ['L', 'R']) { const dp = op.rig.getObjectByName('deltoidPad' + s); if (dp) dp.visible = rig !== 'recon'; } }
  const rolled = L.sleeves === 'rolled'; if (rolled) fitRolledCuffs(op, (uniforms[L.uniform] || uniforms.ranger)[2]); for (const R2 of op.rollCuffs || []) R2.g.visible = rolled;
  // headgear colours follow the helmet colour (cap / boonie in the uniform sleeve colour for the boonie, helmet colour for the cap)
  const hc = colors[L.helmet] ? colors[L.helmet][1] : 0x1b1c1e; const uc = (uniforms[L.uniform] || uniforms.ranger)[2];
  const isCamo = (k) => k === 'multicam';
  const paint = (grp, hex, camo) => grp.traverse((m) => { if (!m.isMesh || !m.material || m.material.transparent) return; if (m.material.userData.gearOwn) { m.material.color.setHex(hex); if (m.material.userData.uCamo) m.material.userData.uCamo.value = camo ? 1 : 0; } });
  for (const k of ['cap', 'boonie']) { op.hg[k].traverse((m) => { if (m.isMesh && (m.material === MAT.capfab && k === 'cap' || m.material === MAT.boofab && k === 'boonie')) { if (!m.userData.own) { m.userData.own = true; m.material = m.material.clone(); m.material.userData.gearOwn = true; camoMaterial(m.material, 'vObjP', 1.6); } } }); }
  paint(op.hg.cap, hc, isCamo(L.helmet)); paint(op.hg.boonie, uc, isCamo(L.uniform));
  if (R) { const ac = colors[L.armor] ? colors[L.armor][1] : 0x1b1c1e; R.breacher.traverse((m) => { if (m.isMesh && m.material === MAT.rigfab) { if (!m.userData.own) { m.userData.own = true; m.material = m.material.clone(); } m.material.color.setHex(ac); } }); R.pads.traverse((m) => { if (m.isMesh) { if (!m.userData.own) { m.userData.own = true; m.material = m.material.clone(); } m.material.color.setHex(ac); } }); } }

// rolled sleeves on the skinned body: forearm vertices past the roll become skin (called from uniformRig through rig.userData)
export function markRolled(rig, on) { rig.userData.rolled = !!on; }

// ---------- weapons ----------
const FIN = { black: null, fde: new THREE.Color(0.62, 0.5, 0.34), od: new THREE.Color(0.2, 0.24, 0.14), twotone: new THREE.Color(0.42, 0.44, 0.46) };
export function applyGunFinish(root, finish) { root.traverse((m) => { if (!m.isMesh || !m.material || m.userData.cosmetic) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
  for (const mt of mats) { if (!mt.color) continue; if (!mt.userData.base) mt.userData.base = { c: mt.color.clone(), metal: mt.metalness, rough: mt.roughness };
    const b = mt.userData.base; mt.color.copy(b.c); const t = FIN[finish]; if (!t) continue;
    // tint: push the base colour toward the finish while keeping texture detail (multiply by a brightened finish colour)
    if (finish === 'fde') mt.color.setRGB(b.c.r * 1.0 + 0.62, b.c.g * 1.0 + 0.5, b.c.b * 1.0 + 0.32);
    else if (finish === 'od') mt.color.setRGB(b.c.r * 0.55 + 0.2, b.c.g * 0.6 + 0.25, b.c.b * 0.5 + 0.13);
    else if (finish === 'twotone') { const two = m.userData.twoTone ?? (m.userData.twoTone = /slide|barrel|bolt|upper|receiver|sight/i.test(m.name) ? 0 : 1); if (two) mt.color.setRGB(b.c.r + 0.42, b.c.g + 0.43, b.c.b + 0.45); else mt.color.copy(b.c); }
  } }); }
export function suppressorLen(k) { return k === 'carbine' || k === 'ak74' || k === 'dmr' ? 0.15 : k === 'mp5' ? 0.13 : k === 'shotgun' ? 0.17 : 0.11; } /* r26 merge: rifle-length cans on the new long guns, pistol cans on g17/m9 */
export function dressGun(gr, k, L, opts = {}) { if (!gr) return; const old = gr.getObjectByName('r26cos'); if (old) old.removeFromParent();
  const cos = new THREE.Group(); cos.name = 'r26cos'; gr.add(cos); const bb = gr.userData.bb || new THREE.Box3().setFromObject(gr);
  applyGunFinish(gr, L.finish || 'black');
  const fin = L.finish || 'black'; const body = fin === 'fde' ? 0x8f7a58 : fin === 'od' ? 0x444b33 : fin === 'twotone' ? 0x5c6064 : 0x17181a;
  const mtl = (hex, r = 0.6, m = 0.2) => new THREE.MeshStandardMaterial({ color: hex, roughness: r, metalness: m, envMapIntensity: 0.5 });
  const side = k === 'pistol' || k === 'service' || k === 'g17' || k === 'm9'; /* r26 merge: all 4 sidearms */ const yb = side ? (k === 'service' ? 0.04 : 0.045) : k === 'shotgun' ? 0.035 : 0.045;
  let muzZ = bb.min.z, muzY = yb, muzX = 0;
  // find the barrel axis: sample vertices near the muzzle end
  { const v = new THREE.Vector3(); let sy = 0, sx = 0, n = 0; gr.updateMatrixWorld(true); const inv = gr.matrixWorld.clone().invert();
    gr.traverse((m) => { if (!m.isMesh || m.userData.cosmetic || !m.visible) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.z < bb.min.z + 0.03) { sy += v.y; sx += v.x; n++; } } });
    if (n) { muzY = sy / n; muzX = sx / n; } }
  gr.userData.muz = { x: muzX, y: muzY, z: muzZ };
  if (L.suppressor === 'on') { const len = suppressorLen(k), r = side ? 0.0165 : k === 'shotgun' ? 0.021 : 0.0185; const sm = mtl(fin === 'fde' ? 0x8a7656 : 0x1a1b1c, 0.55, 0.35);
    const tube = mesh(new THREE.CylinderGeometry(r, r, len, 24), sm, muzX, muzY, muzZ - len / 2 + 0.012, Math.PI / 2); tube.userData.cosmetic = true; cos.add(tube);
    for (let q = 1; q < 5; q++) { const ring = mesh(new THREE.TorusGeometry(r + 0.0006, 0.0009, 5, 24), sm, muzX, muzY, muzZ - len * q / 5 + 0.012); ring.userData.cosmetic = true; cos.add(ring); } /* machined ring grooves */
    const capm = mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.004, 24), sm, muzX, muzY, muzZ - len + 0.012, Math.PI / 2); capm.userData.cosmetic = true; cos.add(capm);
    const hole = mesh(new THREE.CircleGeometry(r * 0.36, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }), muzX, muzY, muzZ - len + 0.0095, 0, Math.PI, 0); hole.userData.cosmetic = true; cos.add(hole);
    const collar = mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.02, 18), mtl(0x222325, 0.4, 0.6), muzX, muzY, muzZ + 0.006, Math.PI / 2); collar.userData.cosmetic = true; cos.add(collar);
    gr.userData.supLen = len - 0.012; } else gr.userData.supLen = 0;
  if (L.laser === 'on' && !side) { // PEQ-style laser / illuminator box on the top rail near the muzzle end of the handguard
    const top = gr.userData.sightTop ?? null; const z = k === 'shotgun' ? bb.min.z + 0.16 : bb.min.z + 0.11; const y = muzY + (k === 'shotgun' ? 0.03 : 0.036);
    const box = mesh(rb(0.05, 0.026, 0.085, 0.004), mtl(fin === 'fde' ? 0x8a7656 : 0x1d1e1f, 0.7, 0.1), muzX + 0.004, y, z); box.userData.cosmetic = true; cos.add(box);
    for (const sx of [-1, 1]) { const lz = mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.006, 14), mtl(0x0c0c0d, 0.3, 0.4), muzX + 0.004 + sx * 0.014, y, z - 0.044, Math.PI / 2); lz.userData.cosmetic = true; cos.add(lz);
      const lens = mesh(new THREE.CircleGeometry(0.0055, 14), new THREE.MeshStandardMaterial({ color: sx < 0 ? 0x301010 : 0x101820, roughness: 0.1, metalness: 0.5 }), muzX + 0.004 + sx * 0.014, y, z - 0.0475, 0, Math.PI, 0); lens.userData.cosmetic = true; cos.add(lens); }
    const kn = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12), mtl(0x222325, 0.6), muzX + 0.004, y + 0.015, z + 0.02); kn.userData.cosmetic = true; cos.add(kn); }
  cos.traverse((m) => { if (m.isMesh) m.userData.cosmetic = true; });
  return cos; }
