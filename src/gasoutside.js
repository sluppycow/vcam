// r18: forecourt: pump faces with displays, hoses and nozzles, bollards, canopy fascia + column guards, price pylon, ice merchandiser, propane cage, parking lines.
import * as THREE from 'three';
import { G, addBox } from './state.js';
import { mkCanvas, fitText, rng } from './gasatlas.js';
import { Merger, std, basic, canvasTexture, rrect } from './gasutil.js';
import { signAtlas, signUV } from './gassigns.js';

function pumpTex() {
  return canvasTexture(256, 512, (g, w, h) => {
    const R = rng(3); g.fillStyle = '#c4c8cc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1200; i++) { g.fillStyle = 'rgba(' + (R() < 0.5 ? '0,0,0' : '255,255,255') + ',' + R() * 0.05 + ')'; g.fillRect(R() * w, R() * h, 2 + R() * 6, 1); }
    g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 58); g.fillStyle = '#fff'; fitText(g, 'QUIK STOP', w / 2, 30, w - 40, 36, '900', 'Arial Black, Arial'); g.fillStyle = '#f4f4f0'; g.fillRect(0, 58, w, 5);
    g.fillStyle = '#0c0d0e'; rrect(g, 16, 74, w - 32, 112, 8); g.fill(); g.strokeStyle = '#6a6e72'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#071207'; g.fillRect(26, 84, w - 52, 92); g.fillStyle = '#7dff8a'; g.font = 'bold 15px monospace'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('SALE', 32, 98); g.fillText('GALLONS', 32, 128); g.fillText('PRICE/GAL', 32, 158); g.textAlign = 'right'; g.font = 'bold 22px monospace'; g.fillText('$ 0.00', w - 32, 98); g.fillText('0.000', w - 32, 128); g.fillText('$3.899', w - 32, 158);
    [['REGULAR', '87', '#2a5ac8'], ['PLUS', '89', '#2a9a4a'], ['PREMIUM', '93', '#d8202a']].forEach((b, i) => { const y = 200 + i * 40; g.fillStyle = '#26282a'; rrect(g, 16, y, w - 32, 34, 5); g.fill(); g.fillStyle = b[2]; g.fillRect(20, y + 4, 54, 26); g.fillStyle = '#fff'; g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.fillText(b[1], 47, y + 17); g.textAlign = 'left'; g.font = 'bold 15px Arial'; g.fillText(b[0], 86, y + 17); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(w - 36, y + 17, 6, 0, 7); g.fill(); });
    g.fillStyle = '#1c1d1f'; rrect(g, 16, 330, w - 32, 96, 6); g.fill(); g.fillStyle = '#10243a'; g.fillRect(26, 338, 90, 36); g.fillStyle = '#8ac'; g.font = 'bold 11px Arial'; g.textAlign = 'center'; g.fillText('INSERT CARD', 71, 356); g.fillStyle = '#0a0a0a'; g.fillRect(26, 384, 90, 6); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#9a9ea2'; g.fillRect(132 + c * 30, 338 + r * 21, 24, 15); } g.fillStyle = '#ffd23a'; g.font = 'bold 12px Arial'; g.fillText('PAY HERE', 71, 408);
    g.fillStyle = '#f2c61a'; g.fillRect(16, 436, w - 32, 44); g.fillStyle = '#111'; g.font = 'bold 12px Arial'; g.fillText('NO SMOKING · STOP ENGINE', w / 2, 450); g.fillText('PUMP 1 · PAY AT PUMP', w / 2, 468);
    g.fillStyle = '#26282a'; g.fillRect(0, 488, w, 24);
  });
}
function fasciaTex() {
  return canvasTexture(1024, 64, (g, w, h) => { g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); g.fillStyle = '#fff'; fitText(g, 'QUIK STOP', 256, 33, 330, 40, '900', 'Arial Black, Arial'); fitText(g, 'OPEN 24 HRS', 768, 33, 330, 40, '900', 'Arial Black, Arial'); });
}
function pylonTex() {
  return canvasTexture(256, 640, (g, w, h) => {
    g.fillStyle = '#10141a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 150); g.fillStyle = '#fff'; fitText(g, 'QUIK', w / 2, 52, w - 40, 62, '900', 'Arial Black, Arial'); fitText(g, 'STOP', w / 2, 110, w - 40, 62, '900', 'Arial Black, Arial');
    const rows = [['REGULAR', '3.89', '#2a5ac8'], ['PLUS', '4.19', '#2a9a4a'], ['PREMIUM', '4.49', '#d8202a'], ['DIESEL', '4.29', '#e8b020']];
    rows.forEach((r, i) => { const y = 160 + i * 100; g.fillStyle = r[2]; g.fillRect(8, y, w - 16, 26); g.fillStyle = '#fff'; fitText(g, r[0], w / 2, y + 13, w - 40, 20, 'bold'); g.fillStyle = '#0a0a0a'; g.fillRect(8, y + 28, w - 16, 62); g.fillStyle = '#ffe14a'; g.font = 'bold 58px monospace'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(r[1], w - 40, y + 60); g.font = 'bold 28px monospace'; g.fillText('9', w - 14, y + 44); });
    g.fillStyle = '#fff'; fitText(g, 'CARWASH · ICE · COFFEE', w / 2, 590, w - 20, 22, 'bold'); g.fillStyle = '#ffd23a'; fitText(g, 'OPEN 24 HOURS', w / 2, 620, w - 20, 24, '900', 'Arial Black, Arial');
  });
}

export function buildOutside(ctx) {
  const { scene, low } = ctx; const M = new Merger('outside'); const R = rng(808);
  const pt = pumpTex(); const pumpM = M.mat('pump', new THREE.MeshStandardMaterial({ map: pt, roughness: 0.45, metalness: 0.35, emissive: 0xffffff, emissiveMap: pt, emissiveIntensity: 0.22 }));
  const steel = M.mat('steel', std(0x9a9ea2, { rough: 0.3, metal: 0.9 })); const blk = M.mat('blk', std(0x0e0f10, { rough: 0.7 })); const hose = M.mat('hose', std(0x131415, { rough: 0.6 })); const yel = M.mat('yel', std(0xe8b81a, { rough: 0.5 })); const red = M.mat('red', std(0xc8202a, { rough: 0.5 })); const white = M.mat('white', std(0xe4e4de, { rough: 0.5 }));
  const grade = [0x2a5ac8, 0x2a9a4a, 0xd8202a];
  for (const x of [-3, 3]) for (const z of [15.3, 16.7]) {
    const out = z < 16 ? -1 : 1; // the face looking away from the other unit
    for (const s of [-1, 1]) M.plane(pumpM, 0.88, 1.76, x, 1.1, z + s * 0.302, s > 0 ? 0 : Math.PI);
    M.box(blk, 0.94, 0.14, 0.64, x, 2.05, z); M.box(red, 0.94, 0.05, 0.645, x, 2.0, z); M.box(blk, 0.96, 0.1, 0.66, x, 0.1, z);
    for (const sx of [-1, 1]) {
      const bx = x + sx * 0.5; M.box(blk, 0.07, 0.3, 0.2, bx - sx * 0.015, 1.05, z); M.box(steel, 0.02, 0.12, 0.14, bx + sx * 0.02, 1.12, z);
      // nozzle in its boot, spout angled out
      M.cyl(blk, 0.022, 0.022, 0.2, 7, bx + sx * 0.07, 1.08, z, 0, sx * 0.5);
      M.box(blk, 0.04, 0.1, 0.05, bx + sx * 0.04, 1.2, z); M.box(steel, 0.015, 0.1, 0.04, bx + sx * 0.05, 1.14, z);
      const pts = [[0.46, 1.58], [0.6, 1.55], [0.7, 1.36], [0.72, 1.12], [0.64, 0.98], [0.56, 1.14]].map(([dx, y]) => new THREE.Vector3(x + sx * dx, y, z + (dx > 0.6 ? 0.0 : 0)));
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 5, false); M.add(hose, tg);
      M.box(white, 0.012, 0.25, 0.3, x + sx * 0.451, 1.55, z); M.box(red, 0.012, 0.05, 0.3, x + sx * 0.452, 1.7, z);
    }
  }
  // bollards + trash + squeegee stations on the islands
  for (const x of [-3, 3]) { for (const z of [14.3, 17.7]) { M.cyl(yel, 0.09, 0.09, 0.95, 10, x + (z > 16 ? 0.48 : -0.48) * 0 + 0.0, 0.475, z); M.cyl(white, 0.093, 0.093, 0.1, 10, x, 0.7, z); M.cyl(red, 0.095, 0.095, 0.03, 10, x, 0.78, z); addBox(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0.95); }
    M.cyl(steel, 0.2, 0.18, 0.7, 12, x + 0.5, 0.55, 14.25); M.cyl(blk, 0.205, 0.205, 0.05, 12, x + 0.5, 0.92, 14.25); M.box(blk, 0.3, 0.02, 0.01, x + 0.5, 0.93, 14.05);
    M.cyl(basicBucket(M), 0.14, 0.12, 0.3, 10, x - 0.5, 0.35, 17.7); M.cyl(steel, 0.006, 0.006, 0.6, 5, x - 0.46, 0.55, 17.7, 0, 0.1); M.box(blk, 0.14, 0.03, 0.02, x - 0.4, 0.88, 17.7);
  }
  // canopy: fascia bands + column guards + light frames
  const ft = fasciaTex(); const fa = new THREE.MeshBasicMaterial({ map: ft, toneMapped: false }); const fb = new THREE.MeshBasicMaterial({ map: ft.clone(), toneMapped: false }); ft.repeat.set(9, 1); fb.map.repeat.set(4.5, 1); fb.map.needsUpdate = true; ft.wrapS = fb.map.wrapS = THREE.RepeatWrapping;
  for (const [z, ry] of [[11.455, Math.PI], [20.545, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 0.5), fa); m.position.set(0, 5.1, z); m.rotation.y = ry; scene.add(m); }
  for (const [x, ry] of [[-9.005, -Math.PI / 2], [9.005, Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.5), fb); m.position.set(x, 5.1, 16); m.rotation.y = ry; scene.add(m); }
  for (const x of [-6, 6]) { M.box(yel, 0.6, 0.95, 0.6, x, 0.475, 16); M.box(blk, 0.61, 0.05, 0.61, x, 0.5, 16); M.box(red, 0.56, 0.3, 0.56, x, 4.55, 16); M.box(white, 0.56, 0.12, 0.56, x, 4.3, 16); addBox(x - 0.3, 15.7, x + 0.3, 16.3, 1); }
  const pf = M.mat('pf', std(0xc8c8c0, { rough: 0.4, metal: 0.6 })); for (const x of [-5, 0, 5]) for (const z of [13.5, 18.5]) { M.box(pf, 1.7, 0.05, 0.05, x, 4.82, z - 0.325); M.box(pf, 1.7, 0.05, 0.05, x, 4.82, z + 0.325); M.box(pf, 0.05, 0.05, 0.7, x - 0.825, 4.82, z); M.box(pf, 0.05, 0.05, 0.7, x + 0.825, 4.82, z); }
  // pylon price sign
  const pyl = pylonTex(); const pyM = new THREE.MeshBasicMaterial({ map: pyl, toneMapped: false }); const px = 13.6, pz = 9.2;
  M.box(steel, 0.34, 3.9, 0.34, px, 1.95, pz); M.box(blk, 1.7, 4.2, 0.4, px, 5.3, pz); addBox(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2, 7.4);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 4.1), pyM); m.position.set(px, 5.3, pz + s * 0.202); if (s < 0) m.rotation.y = Math.PI; scene.add(m); }
  // ice merchandiser + propane cage on the sidewalk
  const sm = new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.7, emissive: 0xffffff, emissiveMap: signAtlas(), emissiveIntensity: 0.5 }); const smK = M.mat('sign', sm);
  const ice = M.mat('ice', std(0xe8eef2, { rough: 0.4, metal: 0.1 })); M.box(ice, 1.4, 1.75, 0.8, 7.2, 0.875, 7.15); M.box(blk, 1.4, 0.2, 0.82, 7.2, 0.1, 7.15); M.box(basicIce(M), 1.2, 1.2, 0.01, 7.2, 0.95, 7.56); M.plane(smK, 1.2, 0.3, 7.2, 1.66, 7.565, 0, 0, signUV('ice')); addBox(6.5, 6.75, 7.9, 7.55, 1.8);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) M.box(basicIceBag(M), 0.22, 0.16, 0.005, 6.78 + c * 0.28, 0.5 + r * 0.38, 7.563);
  const wire = M.mat('wire', std(0x6a6e72, { rough: 0.5, metal: 0.8 })); const tank = M.mat('tank', std(0xe8761a, { rough: 0.45, metal: 0.3 })); const cx = 9.2, cz = 7.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.box(wire, 0.04, 1.5, 0.04, cx + sx * 0.6, 0.75, cz + sz * 0.45); for (const y of [0.05, 0.5, 0.95, 1.45]) { M.box(wire, 1.24, 0.02, 0.02, cx, y, cz - 0.45); M.box(wire, 1.24, 0.02, 0.02, cx, y, cz + 0.45); M.box(wire, 0.02, 0.02, 0.92, cx - 0.6, y, cz); M.box(wire, 0.02, 0.02, 0.92, cx + 0.6, y, cz); }
  for (let i = 0; i < 6; i++) { const tx = cx - 0.38 + (i % 3) * 0.38, tz = cz - 0.2 + ((i / 3) | 0) * 0.4; M.cyl(tank, 0.14, 0.14, 0.4, 10, tx, 0.22, tz); M.cyl(steel, 0.06, 0.06, 0.06, 8, tx, 0.45, tz); }
  M.plane(smK, 1.2, 0.3, cx, 1.62, cz + 0.47, 0, 0, signUV('pay')); addBox(cx - 0.65, cz - 0.5, cx + 0.65, cz + 0.5, 1.5);
  // parking lines in front of the store
  const ln = M.mat('line', std(0xd8d8cc, { rough: 0.8 })); for (let x = -9; x <= 9; x += 2.7) if (Math.abs(x) > 1.8 || true) M.box(ln, 0.1, 0.004, 3.0, x, 0.003, 8.4);
  M.box(yel, 18.5, 0.01, 0.12, 0, 0.006, 6.55);
  M.build(scene);
  // r19: lit forecourt. The single canopy point light could not reach the asphalt (decay 1.6 over ~4.6 m), so the forecourt read as a black void.
  // Baked light pools on the concrete under each of the six canopy fixtures (one merged additive mesh = 1 draw call), a soft spill in front of the
  // lit storefront. No new lights.
  const poolT = canvasTexture(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const P = new Merger('outside_light');
  const poolM = P.mat('pool', new THREE.MeshBasicMaterial({ map: poolT, color: 0xdde6f8, transparent: true, opacity: low ? 0.3 : 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  for (const x of [-5, 0, 5]) for (const z of [13.5, 18.5]) P.plane(poolM, 6.2, 5.6, x, 0.009, z, 0, -Math.PI / 2);
  const spillM = P.mat('spill', new THREE.MeshBasicMaterial({ map: poolT, color: 0xe6ecf4, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  P.plane(spillM, 9, 5, 0, 0.009, 8.2, 0, -Math.PI / 2);
  P.build(scene);
  return { tris: M.tris + P.tris };
}
function basicBucket(M) { if (!M.mats.has('bucket')) M.mat('bucket', std(0x2a64c8, { rough: 0.5 })); return 'bucket'; }
function basicIce(M) { if (!M.mats.has('icedoor')) M.mat('icedoor', new THREE.MeshStandardMaterial({ color: 0x8ab4d0, roughness: 0.1, metalness: 0.2, emissive: 0x2a5a8a, emissiveIntensity: 0.4 })); return 'icedoor'; }
function basicIceBag(M) { if (!M.mats.has('icebag')) M.mat('icebag', new THREE.MeshStandardMaterial({ color: 0xe8f4ff, roughness: 0.4, emissive: 0x5a8ac0, emissiveIntensity: 0.4 })); return 'icebag'; }
