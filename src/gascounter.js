// r18: checkout counter (register, card terminal, candy rack, jars), cigarette + lottery gantry, coffee / hot-dog station, ATM.
import * as THREE from 'three';
import { G, addBox } from './state.js';
import { mkCanvas, fitText, rng, productAtlas, productMaterial, Stock, logo } from './gasatlas.js';
import { Merger, std, basic, canvasTexture, rrect } from './gasutil.js';
import { signAtlas, signUV, decalAtlas, decalUV } from './gassigns.js';

// pack atlas: 8 cigarette packs 64x96 (row y0), 8 scratch tickets 64x128 (y 100..228)
const PACKS = [
  { n: 'REDLINE', c: ['#c8202a', '#f4f2ea'] }, { n: 'GOLD CREST', c: ['#d8b050', '#fff4d0'] }, { n: 'PINECREST', c: ['#1e8a5a', '#e8f4ec'] }, { n: 'SILVER HARBOR', c: ['#a8b0b8', '#ffffff'] },
  { n: 'BLUE RIDGE', c: ['#2a5aa8', '#eef2f8'] }, { n: 'DESERT SUN', c: ['#e8802a', '#fff0d8'] }, { n: 'NORTH STAR', c: ['#1a1c20', '#e8c060'] }, { n: 'BLACK OAK', c: ['#3a2a22', '#d8b890'] }
];
const TICKETS = [['LUCKY 7s', '#d8202a', '#ffe14a', '$5'], ['CASH BLAST', '#2a8a3a', '#ffffff', '$10'], ['GOLD RUSH', '#d8a020', '#2a1408', '$2'], ['MEGA MATCH', '#6a2a9a', '#ffe14a', '$20'], ['HOT 50s', '#e8501a', '#ffffff', '$1'], ['DIAMOND', '#2a8ad8', '#ffffff', '$5'], ['FORTUNE', '#1a1a1a', '#ffd23a', '$10'], ['BONUS', '#e8286a', '#ffffff', '$3']];
let _pk = null;
function packAtlas() {
  if (_pk) return _pk; const cv = mkCanvas(512, 256), g = cv.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, 512, 256);
  PACKS.forEach((p, i) => { const x = i * 64; g.fillStyle = p.c[0]; g.fillRect(x, 0, 64, 96); g.fillStyle = p.c[1]; g.fillRect(x, 0, 64, 30); g.fillStyle = p.c[0]; fitText(g, p.n, x + 32, 15, 58, 10, '900', 'Arial Black, Arial'); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x, 33, 64, 3); g.fillStyle = p.c[1]; logo(g, 'diamond', x + 32, 62, 14, p.c[1], p.c[0]); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 82, 64, 14); g.fillStyle = '#fff'; fitText(g, 'KINGS · 20', x + 32, 89, 54, 7, 'bold'); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 0, 3, 96); });
  TICKETS.forEach((t, i) => { const x = i * 64, y = 100; g.fillStyle = t[1]; g.fillRect(x, y, 64, 128); g.fillStyle = t[2]; g.fillRect(x, y, 64, 22); g.fillStyle = t[1]; fitText(g, t[0], x + 32, y + 11, 58, 11, '900', 'Arial Black, Arial'); g.fillStyle = t[2]; fitText(g, t[3], x + 32, y + 66, 56, 40, '900', 'Arial Black, Arial'); g.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 6; k++) g.fillRect(x + 6 + (k % 3) * 18, y + 96 + ((k / 3) | 0) * 14, 14, 10); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.strokeRect(x + 2, y + 2, 60, 124); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _pk = t; return t;
}
const packUV = (i) => [i * 64 / 512 + 0.002, 1 - 96 / 256, 60 / 512, 94 / 256];
const tickUV = (i) => [i * 64 / 512 + 0.002, 1 - 228 / 256, 60 / 512, 126 / 256];

function screenTex(w, h, draw) { return canvasTexture(w, h, draw); }

export function buildCounter(scene, low) {
  const M = new Merger('counter'); const R = rng(321);
  const dark = M.mat('dark', std(0x17181a, { rough: 0.45, metal: 0.3 })); const steel = M.mat('steel', std(0xb4b8bc, { rough: 0.3, metal: 0.9 })); const white = M.mat('white', std(0xdcdad2, { rough: 0.5 })); const wire = M.mat('wire', std(0x9a9ea2, { rough: 0.4, metal: 0.8 }));
  const wood = M.mat('wood', std(0x3a3028, { rough: 0.6 })); const rail = M.mat('rail', std(0xe8e8e0, { rough: 0.5 }));
  const glassM = M.mat('glass', std(0xcfe4ea, { rough: 0.05, metal: 0.3, transparent: true, opacity: 0.22, depthWrite: false }));
  const packM = M.mat('packs', new THREE.MeshStandardMaterial({ map: packAtlas(), roughness: 0.5, emissive: 0xffffff, emissiveMap: packAtlas(), emissiveIntensity: 0.18 }));
  const panelM = M.mat('panel', new THREE.MeshBasicMaterial({ color: 0xb8c4bc, toneMapped: false }));
  const signM = M.mat('sign', new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.7, emissive: 0xffffff, emissiveMap: signAtlas(), emissiveIntensity: 0.6 }));
  const decM = M.mat('decal', new THREE.MeshStandardMaterial({ map: decalAtlas(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const posM = M.mat('posc', std(0xff3a2a, {}));
  // ---------- cigarette gantry (west wall behind counter) ----------
  const GX = -9.6; const z0 = -0.38, z1 = 2.22;
  M.box(wood, 0.04, 1.3, 3.9, -9.64, 1.55, 1.5);
  for (let k = 0; k < 9; k++) {
    const y = 1.2 + k * 0.105; M.box(rail, 0.03, 0.012, z1 - z0 + 0.04, GX + 0.005, y - 0.052, (z0 + z1) / 2);
    let z = z0 + 0.03, b = (R() * 8) | 0, left = 3 + ((R() * 5) | 0);
    while (z < z1 - 0.03) { if (left-- <= 0) { b = (R() * 8) | 0; left = 3 + ((R() * 5) | 0); } if (R() > 0.03) M.box(packM, 0.02, 0.085, 0.056, GX + 0.01, y, z + 0.028, 0, 0, 0, packUV(b)); z += 0.058; }
  }
  // lottery scratch-off cabinet
  M.box(panelM, 0.02, 1.08, 1.14, GX + 0.005, 1.7, 2.83); M.box(steel, 0.025, 1.12, 0.03, GX + 0.012, 1.7, 2.25); M.box(steel, 0.025, 1.12, 0.03, GX + 0.012, 1.7, 3.41); M.box(steel, 0.025, 0.03, 1.18, GX + 0.012, 1.14, 2.83); M.box(steel, 0.025, 0.03, 1.18, GX + 0.012, 2.26, 2.83);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) M.plane(packM, 0.17, 0.22, GX + 0.02, 1.34 + j * 0.25, 2.37 + i * 0.2 + 0.0, Math.PI / 2, 0, tickUV(((R() * 8) | 0)));
  for (let j = 0; j < 4; j++) M.box(rail, 0.02, 0.012, 1.1, GX + 0.02, 1.22 + j * 0.25, 2.83);
  // headers
  M.plane(signM, 2.0, 0.5, -9.615, 2.72, 0.9, Math.PI / 2, 0, signUV('tobacco')); M.plane(signM, 1.1, 0.275, -9.615, 2.62, 2.83, Math.PI / 2, 0, signUV('lotto'));
  // ---------- counter top (y 1.045): clerk side ----------
  const TY = 1.045;
  M.box(dark, 0.34, 0.1, 0.40, -6.92, TY + 0.05, 0.9); M.box(steel, 0.30, 0.015, 0.36, -6.92, TY + 0.105, 0.9); // register drawer
  M.box(dark, 0.04, 0.14, 0.06, -6.98, TY + 0.17, 0.9); M.box(dark, 0.035, 0.22, 0.32, -6.98, TY + 0.32, 0.9);
  const posTex = screenTex(256, 176, (g, w, h) => { g.fillStyle = '#0c1a2a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c4a8a'; g.fillRect(0, 0, w, 20); g.fillStyle = '#fff'; g.font = 'bold 13px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('QUIK STOP  REG 1', 6, 10); const it = [['HOT COFFEE LG', '1.99'], ['ROCKET COLA 20OZ', '2.29'], ['KRINKL SEA SALT', '1.79'], ['PUMP 3 REG', '38.00']]; it.forEach((r, i) => { g.fillStyle = '#9ad'; g.font = '12px monospace'; g.fillText(r[0], 8, 36 + i * 17); g.textAlign = 'right'; g.fillText(r[1], w - 8, 36 + i * 17); g.textAlign = 'left'; }); g.fillStyle = '#ffd23a'; g.font = 'bold 22px monospace'; g.fillText('TOTAL', 8, 130); g.textAlign = 'right'; g.fillText('$44.07', w - 8, 130); g.fillStyle = '#2a9a4a'; g.fillRect(8, 148, 80, 22); g.fillStyle = '#d8202a'; g.fillRect(96, 148, 60, 22); });
  const posS = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.19), new THREE.MeshBasicMaterial({ map: posTex, toneMapped: false })); posS.position.set(-7.0 - 0.001, TY + 0.325, 0.9); posS.rotation.set(0, -Math.PI / 2, 0); scene.add(posS);
  M.box(dark, 0.14, 0.06, 0.14, -6.82, TY + 0.03, 1.4); M.plane(basic0(M, 'scan', 0x2a0a0a), 0.12, 0.12, -6.82, TY + 0.0605, 1.4, 0, -Math.PI / 2); M.box(basic0(M, 'laser', 0xff3a2a), 0.1, 0.002, 0.003, -6.82, TY + 0.062, 1.4);
  M.box(white, 0.15, 0.12, 0.14, -6.9, TY + 0.06, 1.15); M.box(white, 0.06, 0.003, 0.09, -6.99, TY + 0.1, 1.15, 0, 0, 0.35);
  M.box(dark, 0.26, 0.3, 0.3, -6.9, TY + 0.15, 3.05); M.plane(basic0(M, 'lscr', 0x2a9a5a), 0.16, 0.12, -7.032, TY + 0.2, 3.05, -Math.PI / 2); M.box(white, 0.05, 0.01, 0.1, -7.04, TY + 0.1, 3.05);
  M.plane(signM, 0.34, 0.085, -6.9, TY + 0.36, 3.05, Math.PI / 2, 0, signUV('lotto'));
  // customer-facing pole display + customer side
  M.box(dark, 0.02, 0.07, 0.15, -6.62, TY + 0.25, 1.5); M.box(dark, 0.02, 0.24, 0.02, -6.64, TY + 0.12, 1.5);
  const cd = screenTex(128, 48, (g, w, h) => { g.fillStyle = '#0a0a06'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb02a'; g.font = 'bold 30px monospace'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText('TOTAL 44.07', w - 6, 26); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.05), new THREE.MeshBasicMaterial({ map: cd, toneMapped: false })); m.position.set(-6.609, TY + 0.25, 1.5); m.rotation.y = Math.PI / 2; scene.add(m); }
  // card terminal
  M.box(dark, 0.12, 0.03, 0.19, -6.4, TY + 0.015, 1.7); M.box(dark, 0.09, 0.025, 0.16, -6.4, TY + 0.0425, 1.7);
  const ct = screenTex(128, 160, (g, w, h) => { g.fillStyle = '#10243a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a8ad8'; g.fillRect(0, 0, w, 38); g.fillStyle = '#fff'; g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAP / INSERT', w / 2, 20); g.font = 'bold 22px Arial'; g.fillStyle = '#ffd23a'; g.fillText('$44.07', w / 2, 62); g.fillStyle = '#1c1c1c'; g.fillRect(0, 84, w, 76); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#9a9a9a'; g.fillRect(8 + c * 40, 90 + r * 17, 34, 13); } });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.14), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); m.position.set(-6.4, TY + 0.0565, 1.7); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.PI / 2, 0); scene.add(m); }
  // jars / tip jar / sanitizer
  M.cyl(glassM, 0.065, 0.065, 0.16, 12, -6.42, TY + 0.08, 0.35); M.box(basic0(M, 'bills', 0x6a8a5a), 0.08, 0.07, 0.08, -6.42, TY + 0.04, 0.35, 0.3); M.cyl(dark, 0.068, 0.068, 0.012, 12, -6.42, TY + 0.166, 0.35);
  M.cyl(glassM, 0.085, 0.085, 0.26, 12, -6.4, TY + 0.13, 2.6); M.cyl(basic0(M, 'jerky', 0x5a2a14), 0.075, 0.075, 0.2, 10, -6.4, TY + 0.11, 2.6); M.cyl(posM, 0.09, 0.09, 0.03, 12, -6.4, TY + 0.275, 2.6);
  M.cyl(white, 0.03, 0.03, 0.16, 8, -6.42, TY + 0.08, 0.95); M.box(white, 0.05, 0.02, 0.025, -6.41, TY + 0.17, 0.95);
  // candy rack on the counter
  const stk = new Stock(low, productMaterial(productAtlas()), { name: 'counterstock' });
  const cx = -6.4, cz = 3.45; for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.cyl(wire, 0.005, 0.005, 0.5, 5, cx + sx * 0.13, TY + 0.25, cz + sz * 0.11);
  for (let t = 0; t < 4; t++) { const y = TY + 0.03 + t * 0.12; M.box(wire, 0.27, 0.008, 0.23, cx, y, cz); M.box(wire, 0.27, 0.05, 0.004, cx, y + 0.025, cz + 0.115); if (t < 3) for (let i = 0; i < 5; i++) for (let r = 0; r < 2; r++) stk.add('box', [3, 5, 0, 4][t], cx + 0.09 - r * 0.07, y + 0.004, cz - 0.09 + i * 0.048, Math.PI / 2 + (R() - 0.5) * 0.1, 0.044, 0.085, 0.022, 0, 0, 0.9 + R() * 0.1); }
  M.plane(signM, 0.3, 0.075, cx - 0.1, TY + 0.58, cz, Math.PI / 2, 0, signUV('aisle5'));
  // counter front vinyl logo
  M.plane(decM, 0.55, 0.55, -6.299, 0.55, 1.5, Math.PI / 2, 0, decalUV('brand'));
  M.plane(signM, 0.5, 0.125, -6.299, 0.85, 3.2, Math.PI / 2, 0, signUV('thanks'));
  // ---------- coffee / hot dog station (north-west corner) ----------
  const CX = -9.65, CY = 0.94; const cab = M.mat('cab', std(0x2a2c30, { rough: 0.55, metal: 0.35 })); const gran = M.mat('gran', std(0x101112, { rough: 0.25, metal: 0.1 }));
  M.box(cab, 0.6, 0.9, 1.6, CX, 0.45, -4.9); M.box(gran, 0.64, 0.04, 1.64, CX, 0.92, -4.9); for (let i = 0; i < 3; i++) M.box(dark, 0.005, 0.7, 0.3, CX + 0.3, 0.45, -5.45 + i * 0.5);
  const amber = basic0(M, 'amber', 0xffb040), steel2 = steel;
  for (const bz of [-5.48, -5.06]) {
    M.box(dark, 0.4, 0.56, 0.34, CX - 0.05, CY + 0.28, bz); M.box(steel2, 0.01, 0.4, 0.3, CX + 0.155, CY + 0.28, bz); M.box(dark, 0.1, 0.12, 0.2, CX + 0.1, CY + 0.5, bz); M.box(amber, 0.004, 0.03, 0.14, CX + 0.162, CY + 0.46, bz); M.cyl(steel2, 0.012, 0.012, 0.06, 6, CX + 0.12, CY + 0.34, bz); M.box(steel2, 0.16, 0.012, 0.16, CX + 0.1, CY + 0.06, bz);
    M.cyl(glassM, 0.055, 0.055, 0.2, 10, CX + 0.1, CY + 0.16, bz); M.cyl(basic0(M, 'coffee', 0x1a0e08), 0.05, 0.05, 0.12, 10, CX + 0.1, CY + 0.12, bz); M.cyl(bz < -5.3 ? dark : posM, 0.045, 0.05, 0.03, 10, CX + 0.1, CY + 0.275, bz);
  }
  M.cyl(white, 0.038, 0.028, 0.3, 10, CX + 0.12, CY + 0.15, -4.72); M.cyl(posM, 0.0385, 0.037, 0.03, 10, CX + 0.12, CY + 0.2, -4.72); M.cyl(white, 0.036, 0.026, 0.26, 10, CX + 0.12, CY + 0.13, -4.62);
  M.cyl(dark, 0.045, 0.045, 0.08, 10, CX + 0.0, CY + 0.04, -4.68); M.box(white, 0.12, 0.1, 0.16, CX - 0.1, CY + 0.05, -4.62); M.box(steel2, 0.16, 0.07, 0.1, CX - 0.12, CY + 0.035, -4.78);
  // hot-dog roller
  const rz = -4.33, rx0 = CX; M.box(steel2, 0.46, 0.05, 0.56, rx0, CY + 0.025, rz); M.box(basic0(M, 'warm', 0x8a3a10), 0.42, 0.004, 0.52, rx0, CY + 0.052, rz);
  for (let i = 0; i < 9; i++) M.cyl(steel2, 0.01, 0.01, 0.42, 6, rx0, CY + 0.065, rz - 0.24 + i * 0.06, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) M.cyl(basic0(M, 'dog', 0x8a3a22), 0.018, 0.018, 0.36 - (i % 3) * 0.02, 7, rx0, CY + 0.083, rz - 0.21 + i * 0.06, 0, Math.PI / 2);
  M.box(glassM, 0.46, 0.17, 0.56, rx0, CY + 0.16, rz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.box(steel2, 0.012, 0.18, 0.012, rx0 + sx * 0.23, CY + 0.15, rz + sz * 0.28); M.box(steel2, 0.46, 0.012, 0.56, rx0, CY + 0.25, rz); M.box(basic0(M, 'warml', 0xffb060), 0.4, 0.004, 0.5, rx0, CY + 0.243, rz);
  addBox(-9.97, -5.74, -9.33, -4.06, 1.2);
  M.plane(signM, 1.3, 0.975, -9.875, 1.95, -4.9, Math.PI / 2, 0, signUV('menu')); M.box(dark, 0.03, 1.02, 1.34, -9.905, 1.95, -4.9);
  M.plane(signM, 0.8, 0.2, -9.875, 2.58, -4.9, Math.PI / 2, 0, signUV('aisle4'));
  // ---------- ATM ----------
  const ax = -9.62, az = 5.15; addBox(ax - 0.22, az - 0.3, ax + 0.22, az + 0.3, 1.6);
  M.box(dark, 0.42, 1.45, 0.56, ax, 0.725, az); M.box(steel2, 0.43, 0.04, 0.57, ax, 1.47, az); M.box(dark, 0.02, 0.5, 0.5, ax + 0.215, 0.5, az);
  const atmS = screenTex(256, 192, (g, w, h) => { g.fillStyle = '#12306a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 24px Arial'; g.textAlign = 'center'; g.fillText('WELCOME', w / 2, 40); g.font = '16px Arial'; g.fillText('PLEASE INSERT YOUR CARD', w / 2, 80); g.fillStyle = '#ffd23a'; g.fillRect(30, 120, 196, 26); g.fillStyle = '#12306a'; g.font = 'bold 15px Arial'; g.fillText('CASH WITHDRAWAL  FEE $3.00', w / 2, 133); g.fillStyle = '#9ab'; g.font = '12px Arial'; g.fillText('NETWORK: PLUS · CIRRUS', w / 2, 170); });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshBasicMaterial({ map: atmS, toneMapped: false })); m.position.set(ax + 0.222, 1.2, az); m.rotation.y = Math.PI / 2; scene.add(m); }
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) M.box(steel2, 0.012, 0.025, 0.04, ax + 0.222, 0.86 - r * 0.035, az - 0.07 + c * 0.07);
  M.box(basic0(M, 'slot', 0x050505), 0.01, 0.02, 0.14, ax + 0.222, 0.98, az + 0.1); M.box(amber, 0.008, 0.02, 0.1, ax + 0.222, 0.65, az - 0.0);
  M.plane(signM, 0.56, 0.14, ax + 0.222, 1.62, az, Math.PI / 2, 0, signUV('atm'));
  const metaM = M.build(scene); const sm = stk.build(scene);
  return { tris: M.tris + stk.tris };
}
const _b = new Map();
function basic0(M, key, color) { if (!M.mats.has('b_' + key)) M.mat('b_' + key, new THREE.MeshBasicMaterial({ color, toneMapped: false })); return 'b_' + key; }
