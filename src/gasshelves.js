// r18: shelf stock, price rails + tags, glass-door cooler, wall shelving, clip strips, drink pallet.
import * as THREE from 'three';
import { G, addBox } from './state.js';
import { rng, productAtlas, tagAtlas, tagCell, productMaterial, Stock, stockRun } from './gasatlas.js';
import { Merger, std, basic, canvasTexture } from './gasutil.js';

const LV = [0.12, 0.55, 0.95, 1.35];
const all = (n) => Array.from({ length: n }, (_, i) => i);

export function buildShelves(scene, low) {
  const R = rng(4242); const mat = productMaterial(productAtlas()); const st = new Stock(low, mat, { name: 'shelfstock', chunk: (x, y, z) => Math.round(x / 1.4) + ',' + Math.round((z + 0.5) / 2.2) });
  const REC = {
    '-2.8,-1': ['box', 'flat', 'bag', 'bag'], '-2.8,1': ['box', 'box', 'bag', 'bag'],
    '0.6,-1': ['bottle2', 'box', 'bag', 'bag'], '0.6,1': ['bottle2', 'bottle', 'can', 'bottle'],
    '4,-1': ['canbox', 'can', 'bottle', 'bottle'], '4,1': ['box', 'box', 'bag', 'bag']
  };
  const M = new Merger('shelftags'); const railM = M.mat('rail', std(0xd8d8d2, { rough: 0.5, metal: 0.2 })); const tagM = M.mat('tag', new THREE.MeshStandardMaterial({ map: tagAtlas(), roughness: 0.55, emissive: 0xffffff, emissiveMap: tagAtlas(), emissiveIntensity: 0.25 }));
  const zc = -0.5, len = 6, z0 = zc - len / 2, z1 = zc + len / 2;
  for (const x0 of [-2.8, 0.6, 4.0]) for (const s of [-1, 1]) {
    const rec = REC[x0 + ',' + s];
    LV.forEach((lv, li) => {
      const y = lv + 0.0125; const k = rec[li];
      const o = { x0, s, y, z0: z0 + 0.03, z1: z1 - 0.03 };
      if (k === 'bag') stockRun(st, R, { ...o, kind: 'bag', skus: all(16), rows: 2 });
      else if (k === 'bottle') stockRun(st, R, { ...o, kind: 'bottle', skus: all(8), rows: 2, big: 0.2 });
      else if (k === 'bottle2') stockRun(st, R, { ...o, kind: 'bottle', skus: all(8), rows: 2, big: 1 });
      else if (k === 'can') stockRun(st, R, { ...o, kind: 'can', skus: all(8), rows: 2, stack: 0.5 });
      else if (k === 'canbox') stockRun(st, R, { ...o, kind: 'box', skus: [7, 7, 7, 2], rows: 1, bw: 0.3, bh: 0.19, bd: 0.2 });
      else if (k === 'box') stockRun(st, R, { ...o, kind: 'box', skus: [0, 1, 2, 3, 4, 5, 6], rows: 2 });
      else if (k === 'flat') flatBags(st, R, o);
      // price rail + tags
      const rx = x0 + s * 0.447; M.box(railM, 0.012, 0.034, len - 0.02, rx, lv - 0.004, zc);
      for (let z = z0 + 0.12; z < z1 - 0.1; z += 0.22 + R() * 0.18) { const p = (R() * 8) | 0, style = R() < 0.12 ? 2 : R() < 0.3 ? 1 : R() < 0.1 ? 3 : 0; M.plane(tagM, 0.075, 0.032, rx + s * 0.0075, lv - 0.004, z, s * Math.PI / 2, 0, tagCell(style, p)); }
    });
  }
  clipStrips(st, R, low);
  const ims = st.build(scene); M.build(scene);
  return { stock: st, tris: st.tris + M.tris };
}

function flatBags(st, R, o) {
  // bags laid flat in overlapping rows, front panel up
  let z = o.z0 + 0.05; const edge = o.x0 + o.s * 0.425; let layer = 0;
  while (z < o.z1 - 0.1) {
    const w = 0.17 + R() * 0.03, h = 0.26 + R() * 0.04; const sku = (R() * 16) | 0;
    for (let l = 0; l < 2 + ((R() * 2) | 0); l++) { const jit = (R() - 0.5) * 0.25; st.add('bag', sku, edge - o.s * (0.02 + R() * 0.02), o.y + l * 0.052, z + w / 2 + (R() - 0.5) * 0.015, o.s * Math.PI / 2 + jit, w, h, 0.07, -Math.PI / 2 + (R() - 0.5) * 0.05, 0, 0.8 + R() * 0.2); }
    z += w * 0.8;
  }
}
function clipStrips(st, R, low) {
  // vertical clip strips on gondola end boards; chip bags hang by the top crimp
  const strips = new Map(); const M = new Merger('clips'); const km = M.mat('k', std(0x2a2c2e, { rough: 0.5, metal: 0.3 })); const cm = M.mat('c', std(0xdfe0dc, { rough: 0.4 }));
  for (const x0 of [-2.8, 0.6, 4.0]) for (const end of [-1, 1]) {
    const zEnd = -0.5 + end * 3.0 + end * 0.02;
    for (const dx of [-0.26, 0.0, 0.26]) {
      const x = x0 + dx; M.box(km, 0.04, 1.3, 0.012, x, 0.88, zEnd + end * 0.008);
      for (let i = 0; i < 5; i++) {
        const y = 1.5 - i * 0.26; M.box(cm, 0.03, 0.025, 0.03, x, y, zEnd + end * 0.025);
        if (R() < 0.9) { const w = 0.15 + R() * 0.03, h = 0.25 + R() * 0.03; st.add('bag', (R() * 16) | 0, x, y - h + 0.012, zEnd + end * 0.045, end > 0 ? 0 : Math.PI, w, h, 0.055, 0.04 + R() * 0.05, (R() - 0.5) * 0.12, 0.85 + R() * 0.15); }
      }
    }
  }
  // meshes are added by the caller through st.build + this merged helper
  M.build(G.scene);
}

// ---------- glass-door cooler wall (east) ----------
export function buildCooler(scene, low) {
  const x = 9.4, zc = -0.5, len = 9, zA = zc - len / 2, zB = zc + len / 2; const nD = 12, dw = len / nD; const R = rng(777);
  const M = new Merger('cooler'); const dark = M.mat('dark', std(0x16181a, { rough: 0.5, metal: 0.6 })); const shelf = M.mat('shelf', std(0xaab4bc, { rough: 0.35, metal: 0.8 }));
  const back = M.mat('back', new THREE.MeshBasicMaterial({ color: 0x9db4c6, toneMapped: false })); const led = M.mat('led', new THREE.MeshBasicMaterial({ color: 0xf4fbff, toneMapped: false })); const handle = M.mat('handle', std(0xc8ccd0, { rough: 0.3, metal: 0.9 })); const trim = M.mat('trim', std(0x24272a, { rough: 0.6, metal: 0.4 }));
  const front = x - 0.43;
  // carcass: back panel, top, sides, floor
  M.box(back, 0.02, 2.2, len, 9.98, 1.2, zc); M.box(dark, 1.1, 0.1, len + 0.1, 9.5, 2.3, zc); M.box(dark, 1.1, 0.12, len + 0.1, 9.5, 0.06, zc); M.box(dark, 1.1, 2.3, 0.06, 9.5, 1.2, zA - 0.03); M.box(dark, 1.1, 2.3, 0.06, 9.5, 1.2, zB + 0.03);
  M.box(trim, 0.12, 0.34, len + 0.1, front - 0.02, 0.18, zc); // kick plate
  for (let g = 0; g < 7; g++) M.box(dark, 0.02, 0.012, len + 0.02, front - 0.035, 0.1 + g * 0.045, zc);
  const levels = low ? [0.36, 0.82, 1.28, 1.74] : [0.34, 0.76, 1.18, 1.6, 2.02];
  for (const y of levels) M.box(shelf, 0.97, 0.022, len - 0.04, 9.49, y - 0.012, zc);
  M.box(led, 0.04, 0.03, len - 0.1, front + 0.05, 2.18, zc);
  for (let i = 0; i <= nD; i++) { const z = zA + i * dw; M.box(trim, 0.07, 2.12, 0.05, front - 0.01, 1.28, z); M.box(led, 0.012, 1.96, 0.012, front + 0.03, 1.2, z + 0.03); }
  M.box(trim, 0.07, 0.06, len, front - 0.01, 2.3, zc); M.box(trim, 0.07, 0.05, len, front - 0.01, 0.35, zc);
  for (let i = 0; i < nD; i++) { const z = zA + (i + 0.5) * dw; const hz = z + (i % 2 ? -1 : 1) * (dw * 0.38); M.box(handle, 0.03, 0.62, 0.022, front - 0.06, 1.2, hz); M.box(handle, 0.05, 0.03, 0.02, front - 0.04, 1.48, hz); M.box(handle, 0.05, 0.03, 0.02, front - 0.04, 0.92, hz); }
  M.build(scene);
  // door glass with condensation + reflections
  const gt = canvasTexture(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); const r = rng(5); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(235,245,255,0.20)'); gr.addColorStop(0.15, 'rgba(235,245,255,0.02)'); gr.addColorStop(0.7, 'rgba(235,245,255,0.04)'); gr.addColorStop(1, 'rgba(235,245,255,0.32)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const px = r() * w, py = (r() < 0.55 ? 0.55 + r() * 0.45 : r()) * h, rad = 0.8 + r() * 2.2; g.fillStyle = 'rgba(240,248,255,' + (0.18 + r() * 0.3) + ')'; g.beginPath(); g.arc(px, py, rad, 0, 7); g.fill(); g.strokeStyle = 'rgba(20,30,40,0.18)'; g.lineWidth = 0.6; g.stroke(); }
    for (let i = 0; i < 22; i++) { const px = r() * w, py = r() * h * 0.7; g.strokeStyle = 'rgba(240,248,255,' + (0.1 + r() * 0.12) + ')'; g.lineWidth = 1 + r() * 1.6; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (r() - 0.5) * 3, py + 30 + r() * 120); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(30, 0); g.lineTo(90, 0); g.lineTo(20, h); g.lineTo(-40, h); g.fill();
  }, { repeat: [nD, 1] });
  const gm = new THREE.MeshStandardMaterial({ map: gt, transparent: true, roughness: 0.1, metalness: 0.2, envMapIntensity: 0.9, depthWrite: false, side: THREE.DoubleSide }); const gp = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.98), gm); gp.rotation.y = -Math.PI / 2; gp.position.set(front, 1.2, zc); gp.renderOrder = 2; scene.add(gp);
  // invisible bullet / sight stop (kept from the old build)
  G.solids.push(new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.2, len), new THREE.MeshBasicMaterial({ visible: false }))); const stop = G.solids[G.solids.length - 1]; stop.position.set(front - 0.04, 1.2, zc); stop.updateMatrixWorld(true); scene.add(stop);
  addBox(x - 0.5, zA - 0.1, 10.05, zB + 0.1, 2.4);
  // product (self-lit like cooler LEDs)
  const pm = productMaterial(productAtlas(), { emissive: 0.5, rough: 0.3 }); const st = new Stock(low, pm, { name: 'coolerstock', chunk: (x, y, z) => Math.round(z / 2.25) });
  const cats = ['can', 'can', 'bottle', 'bottle', 'bottle2', 'can', 'can', 'bottle', 'bottle', 'bottle2', 'bottle', 'can'];
  for (let d = 0; d < nD; d++) levels.forEach((y, li) => {
    const kind = (li === 0 || li === levels.length - 1) && cats[d] !== 'can' ? 'bottle2' : cats[d]; const base = { x0: 9.405, s: -1, y: y + 0.0, z0: zA + d * dw + 0.035, z1: zA + (d + 1) * dw - 0.035, rows: low ? 2 : 3, fill: true, skip: 0.015 };
    if (kind === 'can') stockRun(st, R, { ...base, kind: 'can', skus: [0, 0, 0, 1, 2, 3, 4, 4, 5, 6, 7], stack: low ? 0.0 : 0.6 });
    else if (kind === 'bottle') stockRun(st, R, { ...base, kind: 'bottle', skus: all(8), big: 0 });
    else stockRun(st, R, { ...base, kind: 'bottle', skus: all(8), big: 1 });
  });
  st.build(scene);
  return { tris: st.tris + M.tris, items: st.count() };
}

// ---------- wall shelving on the north wall + drink pallet ----------
export function buildWallUnits(scene, low) {
  const R = rng(99); const st = new Stock(low, productMaterial(productAtlas()), { name: 'wallstock', chunk: (x, y, z) => Math.round(x / 2.5) }); const M = new Merger('wallunit'); const m = M.mat('m', std(0xcfcec6, { rough: 0.5, metal: 0.35 }));
  const lv = [0.18, 0.62, 1.06, 1.5, 1.94];
  for (const [xa, xb] of [[-9.2, -1.8], [1.9, 6.4]]) {
    const xc = (xa + xb) / 2, L = xb - xa; const zf = -5.9;
    M.box(m, L, 2.2, 0.03, xc, 1.1, zf + 0.015); // back
    for (let i = 0; i * 1.2 <= L + 0.01; i++) M.box(m, 0.04, 2.2, 0.38, Math.min(xa + i * 1.2, xb), 1.1, zf + 0.2);
    for (const y of lv) { M.box(m, L, 0.025, 0.38, xc, y, zf + 0.2); }
    lv.forEach((y, li) => { if (li === lv.length - 1) return; const z0 = xa, o = { x0: zf + 0.2 - 0.2 + 0.2 * 0, s: 1, y: y + 0.0125, z0: xa + 0.03, z1: xb - 0.03, axis: 'x', rows: 2 };
      // axis=x: items run along x, depth along z (edge = x0 + s*0.425 -> shelf front at zf+0.4 => x0 = zf + 0.4 - 0.425)
      o.x0 = zf + 0.4 - 0.425; const k = [['bag', 'bag'], ['bag', 'box'], ['can', 'bottle'], ['bag', 'bag']][li % 4];
      const kind = k[(R() * 2) | 0]; if (kind === 'bag') stockRun(st, R, { ...o, kind: 'bag', skus: all(16) }); else if (kind === 'box') stockRun(st, R, { ...o, kind: 'box', skus: all(7) }); else if (kind === 'can') stockRun(st, R, { ...o, kind: 'can', skus: all(8), stack: 0.4 }); else stockRun(st, R, { ...o, kind: 'bottle', skus: all(8), big: 0.3 });
    });
    addBox(xa, -6.0, xb, -5.5, 2.2);
  }
  // pallet display of 24-packs in the east aisle
  const pal = M.mat('pal', std(0x7a5a38, { rough: 0.9 })); M.box(pal, 1.2, 0.14, 1.0, 6.7, 0.07, 0.0);
  for (let l = 0; l < 4; l++) for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const w = 0.38, d = 0.48; st.add('box', 7, 6.7 - 0.4 + a * w + (R() - 0.5) * 0.01, 0.14 + l * 0.2, 0.0 - 0.25 + b * d, (R() - 0.5) * 0.04, 0.37, 0.19, 0.47, 0, 0, 0.9 + R() * 0.1); }
  addBox(6.1, -0.52, 7.3, 0.52, 1.0);
  st.build(scene); M.build(scene);
  return { tris: st.tris + M.tris };
}
