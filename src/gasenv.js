// r18: store environment: tile floor + wear decal + entrance mat, ceiling tiles, fluorescent frames + light pools, hanging aisle signs, end caps, posters, window decals, props.
import * as THREE from 'three';
import { G, addBox } from './state.js';
import { mkCanvas, fitText, rng } from './gasatlas.js';
import { Merger, std, basic, canvasTexture, rrect } from './gasutil.js';
import { signAtlas, signUV, posterAtlas, POSTER_UV, decalAtlas, decalUV } from './gassigns.js';

function floorTex() {
  return canvasTexture(1024, 1024, (g, w, h) => {
    const R = rng(11); const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const lightT = (i + j) % 2; const base = lightT ? [206, 198, 178] : [88, 84, 76]; const v = (R() - 0.5) * 18;
      g.fillStyle = 'rgb(' + (base[0] + v | 0) + ',' + (base[1] + v | 0) + ',' + (base[2] + v * 0.9 | 0) + ')'; g.fillRect(i * s, j * s, s, s);
      // terrazzo flecks
      for (let k = 0; k < 160; k++) { g.fillStyle = 'rgba(' + (lightT ? '90,80,60' : '170,165,150') + ',' + (0.08 + R() * 0.16) + ')'; g.fillRect(i * s + R() * s, j * s + R() * s, 1 + R() * 2.5, 1 + R() * 2); }
      // dirt darkening toward the grout lines
      const e = 22; for (const [x0, y0, x1, y1, gx, gy] of [[0, 0, s, e, 0, 1], [0, s - e, s, e, 0, -1], [0, 0, e, s, 1, 0], [s - e, 0, e, s, -1, 0]]) { const lg = g.createLinearGradient(i * s + (gx > 0 ? 0 : gx < 0 ? s : 0), j * s + (gy > 0 ? 0 : gy < 0 ? s : 0), i * s + (gx > 0 ? e : gx < 0 ? s - e : 0), j * s + (gy > 0 ? e : gy < 0 ? s - e : 0)); lg.addColorStop(0, 'rgba(40,32,20,0.30)'); lg.addColorStop(1, 'rgba(40,32,20,0)'); g.fillStyle = lg; g.fillRect(i * s + x0, j * s + y0, x1, y1); }
      if (R() < 0.18) { g.strokeStyle = 'rgba(30,26,20,0.55)'; g.lineWidth = 1.2; g.beginPath(); let x = i * s + R() * s, y = j * s + R() * s; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 40; y += (R() - 0.3) * 34; g.lineTo(x, y); } g.stroke(); }
      if (R() < 0.12) { g.fillStyle = 'rgba(50,42,30,0.7)'; g.beginPath(); const cx = i * s + (R() < 0.5 ? 6 : s - 6), cy = j * s + (R() < 0.5 ? 6 : s - 6); g.moveTo(cx, cy); g.lineTo(cx + (cx < i * s + s / 2 ? 18 : -18), cy); g.lineTo(cx, cy + (cy < j * s + s / 2 ? 14 : -14)); g.fill(); }
    }
    for (let k = 0; k < 14; k++) { const x = R() * w, y = R() * h, r = 30 + R() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(70,52,26,0.16)'); gr.addColorStop(1, 'rgba(70,52,26,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.strokeStyle = 'rgba(24,21,16,0.85)'; g.lineWidth = 5; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1.5; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s + 3, 0); g.lineTo(i * s + 3, h); g.stroke(); }
  }, { repeat: [10, 6] });
}
function wearTex() {
  const W = 1024, H = 614; const wx = (x) => (x + 10) / 20 * W, wz = (z) => (z + 6) / 12 * H;
  return canvasTexture(W, H, (g) => {
    const R = rng(77); g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    const lane = (pts, wd, a) => { for (const k of [1, 0.72, 0.48, 0.28]) { g.strokeStyle = 'rgba(38,30,20,' + (a * 0.5) + ')'; g.lineWidth = wd * k; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(wx(p[0]), wz(p[1])) : g.moveTo(wx(p[0]), wz(p[1]))); g.stroke(); } };
    lane([[0, 6], [0, 3.6], [-3, 2.6], [-5.8, 1.7]], 56, 0.36); lane([[0, 5], [1.2, 3.4], [2.3, 2.9]], 36, 0.26); lane([[-1.1, 3], [-1.1, -3.4]], 32, 0.28); lane([[2.3, 3], [2.3, -3.4]], 32, 0.28); lane([[5.7, 3], [5.7, -3.4]], 40, 0.26); lane([[8.3, 3.6], [8.3, -4.6]], 38, 0.3); lane([[-5.7, -1], [-5.7, 4.2]], 42, 0.32); lane([[-4.9, -1.2], [-3.6, -5.2]], 30, 0.2);
    // contact shadows / dirt under the gondolas and counter
    for (const gx of [-2.8, 0.6, 4.0]) for (const k of [1, 0.6, 0.3]) { g.fillStyle = 'rgba(20,16,10,' + 0.16 * k + ')'; const m = 0.34 * k; g.fillRect(wx(gx - 0.5 - m), wz(-3.5 - m), (1.0 + 2 * m) / 20 * W, (6 + 2 * m) / 12 * H); }
    for (const k of [1, 0.6, 0.3]) { g.fillStyle = 'rgba(20,16,10,' + 0.09 * k + ')'; const m = 0.3 * k; g.fillRect(wx(-7 - m), wz(-1 - m), (0.7 + 2 * m) / 20 * W, (5 + 2 * m) / 12 * H); }
    // scuffs and heel marks
    for (let i = 0; i < 900; i++) { const x = R() * W, y = R() * H, a = R() * 6.28, l = 3 + R() * 14; const dk = R() < 0.6; g.strokeStyle = dk ? 'rgba(10,8,6,' + (0.1 + R() * 0.3) + ')' : 'rgba(255,255,250,' + (0.05 + R() * 0.12) + ')'; g.lineWidth = 0.8 + R() * (dk ? 2.2 : 1.2); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (R() - 0.5) * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    // spills (sticky soda by the coolers, coffee drips by the station)
    const blob = (x, y, r, col, ring) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * 6.28, rr = r * (0.75 + R() * 0.4); g.lineTo(wx(x) + Math.cos(a) * rr, wz(y) + Math.sin(a) * rr * 0.8); } g.fill(); g.strokeStyle = ring; g.lineWidth = 2; g.stroke(); for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = r * (1 + R() * 0.9); g.beginPath(); g.arc(wx(x) + Math.cos(a) * d, wz(y) + Math.sin(a) * d * 0.8, 1 + R() * 2.5, 0, 7); g.fill(); } };
    blob(8.1, 0.9, 16, 'rgba(60,34,14,0.34)', 'rgba(30,18,8,0.45)'); blob(7.5, -3.2, 11, 'rgba(70,50,20,0.28)', 'rgba(30,20,8,0.35)'); blob(-8.7, -4.0, 9, 'rgba(40,22,8,0.38)', 'rgba(20,10,4,0.4)'); blob(-3.7, 3.4, 12, 'rgba(70,64,40,0.2)', 'rgba(30,26,16,0.3)');
    // muddy shoe prints from the door
    for (let i = 0; i < 16; i++) { const t = i / 15; const x = (i % 2 ? 0.16 : -0.16) + (-0.5 * t) + (R() - 0.5) * 0.06, z = 5.0 - t * 4.0 + (R() - 0.5) * 0.05; g.save(); g.translate(wx(x), wz(z)); g.rotate(-0.2 + (i % 2 ? 0.12 : -0.1)); g.fillStyle = 'rgba(54,38,22,' + (0.34 * (1 - t * 0.85)) + ')'; g.beginPath(); g.ellipse(0, -5, 4.2, 8, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 9, 3.4, 4.2, 0, 0, 7); g.fill(); g.restore(); }
    // wet streaks / mop marks
    for (let i = 0; i < 6; i++) { const x = -8 + R() * 14, z = -4 + R() * 8; g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 12; g.beginPath(); g.arc(wx(x), wz(z), 40 + R() * 40, R() * 3, R() * 3 + 2); g.stroke(); }
  });
}
function matTex() {
  return canvasTexture(512, 256, (g, w, h) => {
    const R = rng(5); g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 5) { g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, y + 3, w, 1.5); }
    g.fillStyle = '#c8202a'; g.fillRect(10, 10, w - 20, 8); g.fillRect(10, h - 18, w - 20, 8); g.fillRect(10, 10, 8, h - 20); g.fillRect(w - 18, 10, 8, h - 20);
    g.fillStyle = '#e8e4d8'; fitText(g, 'QUIK STOP', w / 2, 100, w - 90, 74, '900', 'Arial Black, Arial'); g.fillStyle = '#c8c4b8'; fitText(g, 'WELCOME · OPEN 24 HOURS', w / 2, 170, w - 110, 28, 'bold');
    for (let i = 0; i < 1800; i++) { g.fillStyle = 'rgba(' + (60 + R() * 60 | 0) + ',' + (50 + R() * 40 | 0) + ',30,' + R() * 0.22 + ')'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
    for (let k = 0; k < 14; k++) { const x = R() * w, y = (0.5 + R() * 0.5) * h, r = 20 + R() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(70,56,36,0.35)'); gr.addColorStop(1, 'rgba(70,56,36,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  });
}
function ceilTex() {
  return canvasTexture(512, 512, (g, w, h) => {
    const R = rng(31); const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 178 + (R() - 0.5) * 14; g.fillStyle = 'rgb(' + v + ',' + (v - 3) + ',' + (v - 10) + ')'; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(' + (R() < 0.5 ? '60,56,48' : '230,226,214') + ',' + (0.1 + R() * 0.25) + ')'; g.fillRect(i * s + R() * s, j * s + R() * s, 1 + (R() < 0.2), 1); }
      for (let k = 0; k < 26; k++) { g.fillStyle = 'rgba(50,46,40,0.55)'; g.fillRect(i * s + R() * s, j * s + R() * s, 2, 1); }
      if (R() < 0.22) { const x = i * s + R() * s, y = j * s + R() * s, r = 18 + R() * 40; const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, 'rgba(110,80,36,0.38)'); gr.addColorStop(0.8, 'rgba(110,80,36,0.2)'); gr.addColorStop(1, 'rgba(110,80,36,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    }
    g.fillStyle = '#d9d7d0'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 3, 0, 6, h); g.fillRect(0, i * s - 3, w, 6); } g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i <= n; i++) { g.fillRect(i * s + 3, 0, 2, h); g.fillRect(0, i * s + 3, w, 2); }
  }, { repeat: [20 / 2.4, 12 / 2.4] });
}
function lensTex() {
  return canvasTexture(128, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(30,40,50,0.34)'; g.lineWidth = 1.2; for (let x = 0; x <= w; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = 'rgba(30,40,50,0.18)'; g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); });
}
function poolTex() {
  return canvasTexture(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
}
function cartonTex() {
  return canvasTexture(256, 256, (g, w, h) => { const R = rng(9); g.fillStyle = '#a8814e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = 'rgba(' + (R() < 0.5 ? '60,40,16' : '230,200,150') + ',' + (R() * 0.14) + ')'; g.fillRect(R() * w, R() * h, 2 + R() * 6, 1); } g.fillStyle = 'rgba(210,190,140,0.85)'; g.fillRect(0, h / 2 - 12, w, 24); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, h / 2 + 12, w, 2); g.fillStyle = '#f4f2ea'; g.fillRect(150, 150, 90, 60); g.fillStyle = '#111'; for (let k = 0; k < 18; k++) g.fillRect(156 + k * 4.5, 186, 2 + (k % 3), 18); g.font = 'bold 10px Arial'; g.fillText('SNACK DIST. #4417', 156, 166); g.fillStyle = '#c8202a'; g.fillRect(14, 20, 80, 30); g.fillStyle = '#fff'; g.font = 'bold 14px Arial'; g.fillText('THIS SIDE UP', 18, 40); g.fillStyle = '#222'; g.font = 'bold 22px Arial Black, Arial'; g.fillText('KRINKL', 22, 100); });
}

export function buildEnv(ctx) {
  const { scene, lino, tileCeil, low } = ctx; const R = rng(2025); const M = new Merger('env');
  // ---- floor / ceiling materials ----
  if (lino) { lino.map = floorTex(); lino.needsUpdate = true; lino.roughness = 0.38; }
  if (tileCeil) { tileCeil.map = ceilTex(); tileCeil.needsUpdate = true; tileCeil.roughness = 0.95; }
  if (lino) { // wear (traffic lanes, scuffs, spills, footprints) is blended in the floor shader instead of a second full-floor pass
    const wt = wearTex(); lino.userData.wear = { value: wt };
    lino.onBeforeCompile = (sh) => {
      sh.uniforms.wearMap = lino.userData.wear;
      sh.vertexShader = 'varying vec2 vWear;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWear = (modelMatrix * vec4(position, 1.0)).xz;');
      sh.fragmentShader = 'uniform sampler2D wearMap;\nvarying vec2 vWear;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n vec4 wc = texture2D(wearMap, vec2((vWear.x + 10.0) / 20.0, 1.0 - (vWear.y + 6.0) / 12.0)); wc.a *= step(abs(vWear.x), 10.0) * step(abs(vWear.y), 6.0); diffuseColor.rgb = mix(diffuseColor.rgb, wc.rgb, wc.a);');
    };
    lino.customProgramCacheKey = () => 'linowear'; lino.needsUpdate = true;
  }
  // entrance mat
  const mt = std(0xffffff, { rough: 0.95, map: matTex() }); const mm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), mt); mm.rotation.x = -Math.PI / 2; mm.position.set(0, 0.016, 5.1); scene.add(mm);
  const rub = M.mat('rub', std(0x161718, { rough: 0.95 })); M.box(rub, 2.46, 0.014, 0.03, 0, 0.007, 4.485); M.box(rub, 2.46, 0.014, 0.03, 0, 0.007, 5.715); M.box(rub, 0.03, 0.014, 1.26, -1.215, 0.007, 5.1); M.box(rub, 0.03, 0.014, 1.26, 1.215, 0.007, 5.1); M.box(rub, 2.4, 0.012, 1.2, 0, 0.006, 5.1);
  // ---- fluorescent fixtures: frames, prismatic lens, ceiling halo, floor light pools ----
  const frame = M.mat('frame', std(0xb8b8b0, { rough: 0.4, metal: 0.6 })); const lens = new THREE.MeshBasicMaterial({ map: lensTex(), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 });
  const pool = new THREE.MeshBasicMaterial({ map: poolTex(), color: 0xc8dcff, transparent: true, opacity: low ? 0.11 : 0.13, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new THREE.MeshBasicMaterial({ map: poolTex(), color: 0xdbe8ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const lensL = [], poolL = [], haloL = [];
  let idx = 0; for (const x of [-5, 0, 5]) for (const z of [-3, 2]) {
    const on = !(idx === 1 || idx === 4); idx++;
    M.box(frame, 0.04, 0.05, 1.31, x - 0.31, 2.955, z); M.box(frame, 0.04, 0.05, 1.31, x + 0.31, 2.955, z); M.box(frame, 0.66, 0.05, 0.04, x, 2.955, z - 0.65); M.box(frame, 0.66, 0.05, 0.04, x, 2.955, z + 0.65);
    lensL.push([x, z, on]); if (on) { poolL.push([x, z]); haloL.push([x, z]); }
  }
  const lg = new THREE.PlaneGeometry(0.52, 1.17); for (const [x, z] of lensL) { const m = new THREE.Mesh(lg, lens); m.name = 'gas_lens'; m.rotation.x = Math.PI / 2; m.position.set(x, 2.938, z); m.renderOrder = 3; scene.add(m); }
  for (const [x, z] of poolL) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 5.4), pool); m.name = 'gas_pool'; m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); m.renderOrder = 2; scene.add(m); }
  for (const [x, z] of haloL) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.8), halo); m.name = 'gas_halo'; m.rotation.x = Math.PI / 2; m.position.set(x, 2.992, z); m.renderOrder = 2; scene.add(m); }
  // ---- ceiling hardware: vents, sprinklers, smoke detector, dome cameras, mirror ----
  const vent = M.mat('vent', std(0xc4c4bc, { rough: 0.5, metal: 0.5 })); const blk = M.mat('blk', std(0x101112, { rough: 0.35, metal: 0.4 })); const brass = M.mat('brass', std(0xc8a040, { rough: 0.3, metal: 0.9 })); const redl = M.mat('redl', basic(0xff2a1a));
  for (const [x, z] of [[-2.5, -0.5], [2.5, -0.5], [-7.5, 0.5], [7.5, 1.5]]) { M.box(vent, 0.62, 0.02, 0.62, x, 2.99, z); for (let i = 0; i < 8; i++) M.box(blk, 0.56, 0.006, 0.02, x, 2.975, z - 0.24 + i * 0.07); }
  for (const [x, z] of [[-2.5, 3.5], [2.5, 3.5], [-7.5, -2.5], [7.5, -2.5], [-2.5, -4.5], [2.5, -4.5]]) { M.cyl(brass, 0.008, 0.008, 0.06, 6, x, 2.96, z); M.cyl(vent, 0.03, 0.03, 0.006, 10, x, 2.99, z); M.sphere(redl, 0.012, x, 2.93, z, 6, 4); }
  M.cyl(vent, 0.07, 0.07, 0.03, 12, 0.8, 2.985, 4.2); M.sphere(redl, 0.01, 0.8, 2.965, 4.2, 6, 4);
  const dome = M.mat('dome', std(0x0e0f10, { rough: 0.15, metal: 0.3, transparent: true, opacity: 0.85 })); const mir = M.mat('mir', std(0xd0d6da, { rough: 0.04, metal: 1, env: 1.4 }));
  for (const [x, z] of [[-9.4, 5.4], [9.4, -5.4], [9.4, 5.4]]) { M.cyl(vent, 0.09, 0.09, 0.03, 12, x, 2.985, z); M.sphere(dome, 0.085, x, 2.93, z, 12, 6, 1, 1, 1); M.sphere(blk, 0.03, x + 0.02, 2.92, z + 0.02, 8, 5); }
  M.sphere(mir, 0.3, -9.45, 2.62, -5.45, 16, 8, 1, 1, 0.35, Math.PI / 4, 0, 0); M.cyl(blk, 0.012, 0.012, 0.35, 6, -9.45, 2.8, -5.45);
  // ---- hanging aisle signs ----
  const sm = new THREE.MeshStandardMaterial({ map: signAtlas(), roughness: 0.7, emissive: 0xffffff, emissiveMap: signAtlas(), emissiveIntensity: 0.55 }); const smK = M.mat('sign', sm); const rod = M.mat('rod', std(0x3a3c3e, { rough: 0.5, metal: 0.5 }));
  for (const [x, nm, z] of [[-1.1, 'aisle1', 1.9], [2.3, 'aisle2', 1.9], [5.7, 'aisle3', 1.9], [-1.1, 'aisle5', -2.7], [2.3, 'aisle2', -2.7]]) {
    for (const s of [-1, 1]) M.plane(smK, 1.0, 0.25, x, 2.52, z + s * 0.016, s > 0 ? 0 : Math.PI, 0, signUV(nm));
    M.box(blk, 1.02, 0.27, 0.03, x, 2.52, z); for (const dx of [-0.4, 0.4]) M.cyl(rod, 0.004, 0.004, 0.48, 4, x + dx, 2.76, z);
  }
  // end caps (replace the plain red planes)
  for (const [x, nm] of [[-2.8, 'aisle1'], [0.6, 'aisle2'], [4.0, 'aisle3']]) for (const s of [-1, 1]) M.plane(smK, 0.85, 0.2125, x, 1.83, -0.5 + s * (3 + 0.031), s > 0 ? 0 : Math.PI, 0, signUV(nm));
  // ---- posters on the north wall + window decals + employee door sign ----
  const pm = M.mat('poster', new THREE.MeshStandardMaterial({ map: posterAtlas(), roughness: 0.6, emissive: 0xffffff, emissiveMap: posterAtlas(), emissiveIntensity: 0.35 }));
  [[7.4, 0], [8.35, 1], [9.3, 2]].forEach(([x, i]) => { M.plane(pm, 0.72, 1.28, x, 1.6, -5.887, 0, 0, POSTER_UV(i)); M.box(blk, 0.76, 1.32, 0.01, x, 1.6, -5.893); });
  M.plane(pm, 0.72, 1.28, -10 + 0.11, 1.9, -2.3, Math.PI / 2, 0, POSTER_UV(3)); M.box(blk, 0.01, 1.32, 0.76, -9.905, 1.9, -2.3);
  M.plane(smK, 0.5, 0.25, 1.15, 1.55, -5.888, 0, 0, signUV('emp')); M.plane(smK, 0.5, 0.25, -1.15, 1.55, -5.888, 0, 0, signUV('restroom'));
  const dm = M.mat('decal', new THREE.MeshStandardMaterial({ map: decalAtlas(), transparent: true, roughness: 0.4, emissive: 0xffffff, emissiveMap: decalAtlas(), emissiveIntensity: 0.25, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  for (const [nm, x, y, w, h] of [['coffee', -8.7, 1.7, 0.9, 0.576], ['lotto', -6.2, 1.55, 0.7, 0.597], ['atm', -3.0, 1.6, 0.68, 0.58], ['cash', 3.0, 1.6, 0.9, 0.576], ['cold', 6.4, 1.7, 1.0, 0.25], ['hours', 8.6, 1.25, 0.9, 0.225], ['brand', -4.1, 1.15, 0.5, 0.5]]) M.plane(dm, w, h, x, y, 6.075, 0, 0, decalUV(nm));
  // ---- cooler banner ----
  for (const z of [-3.5, -0.5, 2.5]) M.plane(smK, 2.9, 0.3625, 8.955, 2.52, z, -Math.PI / 2, 0, signUV('banner').map((v, i) => i === 2 ? v : v));
  // ---- props ----
  const can = M.mat('can', std(0x5a5e62, { rough: 0.5, metal: 0.6 })); const lid = M.mat('lid', std(0x15161a, { rough: 0.6 }));
  M.cyl(can, 0.22, 0.2, 0.78, 14, -2.4, 0.4, 5.35); M.cyl(lid, 0.23, 0.23, 0.05, 14, -2.4, 0.81, 5.35); M.box(blk, 0.18, 0.02, 0.05, -2.4, 0.84, 5.2); addBox(-2.64, 5.11, -2.16, 5.59, 0.9);
  const ct = M.mat('carton', std(0xffffff, { rough: 0.9, map: cartonTex() }));
  [[-1.2, 0.2, -5.45, 0.4, 0.4, 0.45, 0.1], [-1.18, 0.6, -5.45, 0.36, 0.36, 0.4, -0.15], [-1.0, 0.2, -4.95, 0.4, 0.4, 0.5, -0.1], [-1.3, 0.2, -4.9, 0.32, 0.4, 0.3, 0.2]].forEach(([x, y, z, w, h, d, ry]) => M.box(ct, w, h, d, x, y, z, ry));
  addBox(-1.45, -5.7, -0.8, -4.65, 0.85);
  // baseboard on the west wall + wall corner guards
  M.box(blk, 0.02, 0.1, 11.8, -9.89, 0.05, 0); M.box(blk, 0.02, 0.1, 11.8, 9.99, 0.05, 0);
  M.build(scene);
  return { tris: M.tris };
}
