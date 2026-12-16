import * as THREE from 'three';
import { G, pbr, model, addBox } from './state.js';
import { Door } from './doors.js';
import { AU } from './audio.js';
const S = () => G.scene;
function canvasTex(w, h, draw, rep = [1, 1], srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export function box(w, h, d, mat, x, y, z, { solid = true, col = true, ry = 0, cast = false, parent = null } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = cast; (parent || S()).add(m);
  if (solid) G.solids.push(m); if (col) { if (Math.abs(Math.sin(ry)) > 0.7) addBox(x - d / 2, z - w / 2, x + d / 2, z + w / 2, y + h / 2); else addBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h / 2); }
  return m;
}
const T = 0.2;
function wallX(x1, x2, z, h, set, o = {}) { const w = x2 - x1; return box(w, h - (o.y0 || 0), T, pbr(set, { rx: w / 2.5, ry: h / 2.5, color: o.color ?? 0xffffff, ns: 1.2 }), (x1 + x2) / 2, (o.y0 || 0) + (h - (o.y0 || 0)) / 2, z, o); }
function wallZ(z1, z2, x, h, set, o = {}) { const w = z2 - z1; return box(T, h - (o.y0 || 0), w, pbr(set, { rx: w / 2.5, ry: h / 2.5, color: o.color ?? 0xffffff, ns: 1.2 }), x, (o.y0 || 0) + (h - (o.y0 || 0)) / 2, (z1 + z2) / 2, o); }
function floor(x1, z1, x2, z2, mat, y = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.receiveShadow = true; S().add(m); return m; }
function ceil(x1, z1, x2, z2, mat, y) { const m = floor(x1, z1, x2, z2, mat, y); m.rotation.x = Math.PI / 2; G.solids.push(m); return m; }
function plight(color, inten, dist, x, y, z, flick = 0, lit = null) { const l = new THREE.PointLight(color, inten, dist, 1.6); l.position.set(x, y, z); S().add(l); l.userData.base = inten; if (flick) G.flick.push({ l, f: flick, t: 0, off: false }); if (lit) G.lit.push({ x, z, r: lit, on: () => l.intensity > l.userData.base * 0.3 }); return l; }
function door(o) { return new Door(o); }
export function buildMap(q) {
  const low = q === 'low'; const scene = S();
  scene.background = new THREE.Color(0x020304); scene.fog = new THREE.FogExp2(0x030405, 0.045);
  scene.add(new THREE.HemisphereLight(0x8090a0, 0x0a0806, low ? 0.05 : 0.04));
  // ---------- materials ----------
  const lino = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (g, w, h) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = (i + j) % 2; g.fillStyle = a ? '#cfc6b0' : '#5d5a52'; g.fillRect(i * s, j * s, s, s); g.fillStyle = 'rgba(70,55,30,' + (Math.random() * 0.12) + ')'; g.fillRect(i * s, j * s, s, s); }
      for (let k = 0; k < 40; k++) { const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(60,45,20,0.28)'); gr.addColorStop(1, 'rgba(60,45,20,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      g.strokeStyle = 'rgba(20,18,14,0.5)'; g.lineWidth = 1.5; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); } }, [5, 3]),
    normalMap: (() => { const t = A_tex('worn_tile_floor', 'nor'); return t; })(), roughness: 0.42, metalness: 0, envMapIntensity: 0.35 });
  if (lino.normalMap) lino.normalMap.repeat.set(6, 4);
  const tileCeil = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#b9b5aa'; g.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(80,70,50,' + Math.random() * 0.15 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } const gr = g.createRadialGradient(170, 90, 0, 170, 90, 60); gr.addColorStop(0, 'rgba(120,90,40,0.35)'); gr.addColorStop(1, 'rgba(120,90,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#6e6a60'; g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, h); }, [10, 6]), roughness: 0.95 });
  const wallStore = 'concrete_wall_006';
  // ---------- floors / ceilings ----------
  floor(-10, -6, 10, 6, lino);
  ceil(-10, -6, 10, 6, tileCeil, 3.0);
  floor(-10, -8.5, 10, -6, pbr('dirty_concrete', { rx: 8, ry: 1, color: 0x8a8a84, rough: 0.6 }));
  floor(-10, -14, 10, -8.5, pbr('dirty_concrete', { rx: 8, ry: 2.25, color: 0x8a8a84, rough: 0.7 }));
  floor(3.5, -14, 10, -8.5, pbr('blue_metal_plate', { rx: 3, ry: 2.5, color: 0x9aa0a4, metal: 0.6, rough: 0.4 }), 0.005);
  floor(-10, -14, -3.5, -8.5, lino, 0.004);
  ceil(-10, -14, 10, -6, pbr('rough_concrete', { rx: 6, ry: 3, color: 0x55524c }), 2.7);
  const asph = pbr('mc_floor_wet', { rx: 12, ry: 10, color: 0x55575a, rough: 0.28, env: 0.6 });
  floor(-17, 6, 17, 25, asph); floor(-17, -16, -10, 6, pbr('mc_floor_wet', { rx: 3, ry: 9, color: 0x4a4b4c, rough: 0.35, env: 0.5 })); floor(10, -16, 17, 6, asph); floor(-10, -16, 10, -14, asph);
  // ---------- store walls ----------
  wallZ(-6, 6, -10, 3.0, wallStore, { color: 0xc9c2ad }); wallZ(-14, 6, 10.1, 3.0, wallStore, { color: 0xc9c2ad });
  wallX(-10, -0.5, -6, 3.0, wallStore, { color: 0xb8b09a }); wallX(0.5, 10, -6, 3.0, wallStore, { color: 0xb8b09a }); wallX(-0.5, 0.5, -6, 3.0, wallStore, { y0: 2.15, col: false, color: 0xb8b09a });
  // exterior brick skin
  const brick = pbr('dark_brick_wall', { rx: 8, ry: 1.6, color: 0x8a7f78 });
  box(20.6, 4, 0.1, brick, 0, 2, 6.2 + 0.05, { col: false, solid: false }).visible = false;
  box(0.3, 4.2, 20.4, pbr('dark_brick_wall', { rx: 8, ry: 1.7 }), -10.25, 2.1, -4, { solid: true });
  box(0.3, 4.2, 20.4, pbr('dark_brick_wall', { rx: 8, ry: 1.7 }), 10.35, 2.1, -4, { solid: true });
  box(20.8, 4.2, 0.3, pbr('dark_brick_wall', { rx: 8, ry: 1.7 }), 0, 2.1, -14.15);
  // storefront: kick wall + grimy glass + header
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb2b4, transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.9, envMapIntensity: 1.2, depthWrite: false });
  const kick = pbr('dark_brick_wall', { rx: 4, ry: 0.25, color: 0x7a6e66 });
  for (const [a, b] of [[-10.4, -1], [1, 10.5]]) { box(b - a, 0.5, 0.3, kick, (a + b) / 2, 0.25, 6.05); const gl = box(b - a, 2.1, 0.03, glass, (a + b) / 2, 1.55, 6.05, { solid: false }); gl.renderOrder = 2; }
  box(21, 1.6, 0.3, pbr('painted_metal_shutter', { rx: 6, ry: 0.5, color: 0x3b3e40, metal: 0.4 }), 0, 3.4, 6.05, { col: false }); /* header is above the doorway: its collision box was an invisible wall across the entrance */
  const mull = new THREE.MeshStandardMaterial({ color: 0x222426, metalness: 0.8, roughness: 0.4 });
  for (const x of [-10, -7.5, -5, -2.5, -1, 1, 2.5, 5, 7.5, 10]) box(0.08, 2.6, 0.12, mull, x, 1.3, 6.05, { col: false });
  // propped-open glass entry doors
  for (const s of [-1, 1]) { const p = new THREE.Group(); p.position.set(s * 1, 0, 6.05); p.rotation.y = s * -1.2; scene.add(p); const fr = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.1, 0.05), mull); fr.position.set(-s * 0.48, 1.05, 0); p.add(fr); const gp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 0.055), glass); gp.position.copy(fr.position); gp.renderOrder = 2; p.add(gp); }
  // ---------- signage ----------
  const signTex = canvasTex(1024, 160, (g, w, h) => { g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, w, h); g.font = 'bold 120px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff2a1a'; g.shadowBlur = 30; g.fillStyle = '#ff5a3a'; g.fillText('QUIK STOP', w / 2 - 120, h / 2 + 6); g.shadowColor = '#ffd23a'; g.fillStyle = '#ffd860'; g.font = 'bold 80px Arial'; g.fillText('24HR', w - 150, h / 2 + 6); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })); sign.position.set(-1, 3.45, 6.22); scene.add(sign); G.neon = sign;
  const openTex = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff2050'; g.lineWidth = 6; g.shadowColor = '#ff2050'; g.shadowBlur = 18; g.strokeRect(8, 8, w - 16, h - 16); g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff6a8a'; g.fillText('OPEN', w / 2, h / 2 + 3); });
  const om = new THREE.MeshBasicMaterial({ map: openTex, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }); const op = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.42), om); op.position.set(-5, 1.9, 5.92); scene.add(op); G.openSign = om;
  // ---------- forecourt canopy + pumps ----------
  const canopyMat = pbr('painted_metal_shutter', { rx: 8, ry: 4, color: 0xd8d4cc, metal: 0.3 });
  box(18, 0.5, 9, canopyMat, 0, 5.1, 16, { col: false, solid: false });
  const panel = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xdde6ff, emissiveIntensity: 1.6 });
  for (const x of [-5, 0, 5]) for (const z of [13.5, 18.5]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), panel); p.rotation.x = Math.PI / 2; p.position.set(x, 4.84, z); scene.add(p); }
  G.canopyPanel = panel;
  for (const [x, z] of [[-6, 16], [6, 16]]) box(0.5, 4.9, 0.5, pbr('rough_concrete', { rx: 0.5, ry: 2, color: 0x9a9690 }), x, 2.45, z);
  for (const x of [-3, 3]) { box(1.4, 0.2, 3.6, pbr('rough_concrete', { rx: 1, ry: 2 }), x, 0.1, 16); const pm = pbr('painted_metal_shutter', { rx: 1, ry: 1.5, color: 0xb8bcc0, metal: 0.4 }); box(0.9, 1.8, 0.6, pm, x, 1.1, 15.3); box(0.9, 1.8, 0.6, pm, x, 1.1, 16.7); for (const z of [15.3, 16.7]) for (const s of [-1, 1]) { const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.18), new THREE.MeshBasicMaterial({ color: 0x3a6a4a })); scr.position.set(x, 1.5, z + s * 0.305); if (s < 0) scr.rotation.y = Math.PI; scene.add(scr); } }
  // police cruiser
  buildCruiser(5.2, 20.5, low);
  // dumpster + alley
  box(1.8, 1.4, 1.1, pbr('rusty_painted_metal', { rx: 1.5, ry: 1, color: 0x2f4a36, metal: 0.5 }), -13.5, 0.7, -10);
  model('trashbag', { h: 0.6, x: -12.6, z: -8.6, ry: 1 }); model('trashbag', { h: 0.5, x: -13, z: -8.1, ry: 2.4 }); model('metal_trash_can', { h: 0.9, x: -11, z: -4 });
  model('WetFloorSign_01', { h: 0.62, x: 0.8, z: 4.6, ry: 0.4 });
  // boundaries (fences)
  const fence = new THREE.MeshStandardMaterial({ color: 0x2a2b2c, metalness: 0.8, roughness: 0.5, wireframe: false });
  addBox(-17, -16.5, 17, -16); addBox(-17.5, -16, -17, 25); addBox(17, -16, 17.5, 25); addBox(-17, 25, 17, 25.5); addBox(10.5, 5.9, 17, 6.3); addBox(-10, -16, 10, -14);
  box(6.5, 2.2, 0.06, fence, 13.75, 1.1, 6.1, { col: false }); box(0.06, 2.2, 22, fence, -16.9, 1.1, -5, { col: false });
  // ---------- store interior ----------
  // counter (west)
  const counterMat = pbr('painted_metal_shutter', { rx: 1, ry: 2, color: 0x6e3a2c, metal: 0.2 }); box(0.7, 1.0, 5, counterMat, -6.65, 0.5, 1.5);
  box(0.9, 0.05, 5.2, pbr('ph_walnut', { rx: 0.5, ry: 2.5, color: 0x5a4a3a, rough: 0.35 }), -6.7, 1.02, 1.5, { col: false });
  const plexi = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 4.2), new THREE.MeshStandardMaterial({ color: 0xc8dde0, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.5, envMapIntensity: 1.5, depthWrite: false })); plexi.position.set(-6.55, 1.5, 1.8); plexi.renderOrder = 2; scene.add(plexi);
  const reg = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.4, metalness: 0.3 }); box(0.4, 0.15, 0.45, reg, -6.8, 1.12, 0.6, { col: false }); box(0.34, 0.22, 0.06, reg, -6.85, 1.3, 0.45, { col: false, ry: 0 });
  const regScr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.16), new THREE.MeshBasicMaterial({ color: 0x5aa0c0 })); regScr.position.set(-6.85, 1.32, 0.49); regScr.rotation.y = 0.9; scene.add(regScr);
  // cigarette rack behind counter
  box(0.35, 1.6, 4, pbr('ph_walnut', { rx: 1, ry: 2, color: 0x3a3028 }), -9.8, 1.7, 1.5, { col: false });
  shelfProducts(-9.62, 1.0, 1.5, 4, 'z', [1.2, 1.55, 1.9, 2.25], 0.07, 0.09, 0.03, low ? 1 : 1.4, 1);
  // gondola aisles
  for (const x of [-2.8, 0.6, 4.0]) gondola(x, -0.5, 6, low);
  // cooler wall (east)
  coolerWall(9.4, -0.5, 9, low);
  // ceiling fluorescents (fixtures)
  const trof = new THREE.MeshStandardMaterial({ color: 0x9a9890, metalness: 0.6, roughness: 0.4 }); for (const x of [-5, 0, 5]) for (const z of [-3, 2]) box(0.6, 0.06, 1.25, trof, x, 2.98, z, { col: false, solid: false });
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, toneMapped: false }); G.tubes = [];
  for (const x of [-5, 0, 5]) for (const z of [-3, 2]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.01, 1.15), tubeMat.clone()); t.position.set(x, 2.945, z); scene.add(t); G.tubes.push(t); }
  G.tubes[4].material.color.set(0x111111); G.tubes[1].material.color.set(0x222222);
  model('korean_fire_extinguisher_01', { h: 0.55, x: 9.7, z: 5.3, y: 0.9 }); model('fire_alarm', { h: 0.15, x: -9.85, z: -4, y: 1.6, ry: Math.PI / 2 });
  model('plastic_crate_03', { h: 0.3, x: -8.8, z: -3.6 }); model('plastic_crate_03', { h: 0.3, x: -8.8, z: -3.6, y: 0.3, ry: 0.3 });
  model('cardboard_box_01', { h: 0.45, x: 7.4, z: -5.3, ry: 0.4 }); model('cardboard_box_01', { h: 0.45, x: 7.0, z: -5.4, y: 0, ry: 1.2 });
  // ---------- backroom hallway ----------
  const hallC = 0x7d8378; wallX(-10, -7.0, -8.5, 2.7, 'rough_concrete', { color: hallC }); wallX(-6.0, -0.5, -8.5, 2.7, 'rough_concrete', { color: hallC }); wallX(0.5, 6.0, -8.5, 2.7, 'rough_concrete', { color: hallC }); wallX(7.0, 10, -8.5, 2.7, 'rough_concrete', { color: hallC });
  for (const x of [-6.5, 0, 6.5]) wallX(x - 0.5, x + 0.5, -8.5, 2.7, 'rough_concrete', { y0: 2.18, col: false, color: hallC });
  wallZ(-14, -8.5, -3.5, 2.7, 'rough_concrete', { color: 0x8a8a80 }); wallZ(-14, -8.5, 3.5, 2.7, 'rough_concrete', { color: 0x8a8a80 });
  wallZ(-8.5, -7.75, -10, 2.7, 'rough_concrete', { color: hallC }); wallZ(-6.75, -6, -10, 2.7, 'rough_concrete', { color: hallC }); wallZ(-7.75, -6.75, -10, 2.7, 'rough_concrete', { y0: 2.18, col: false, color: hallC });
  wallX(-10, 10, -14, 2.7, 'rough_concrete', { color: 0x8a8a80 });
  model('power_box_01', { h: 0.7, x: 9.9, y: 1.1, z: -7.3, ry: -Math.PI / 2 });
  mopBucket(-3.2, -7.9); model('WetFloorSign_01', { h: 0.62, x: -2.4, z: -7.6, ry: 2 });
  model('metal_trash_can', { h: 0.8, x: 9.3, z: -6.6 });
  const exitTex = canvasTex(128, 48, (g, w, h) => { g.fillStyle = '#300'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff2a20'; g.font = 'bold 36px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', w / 2, h / 2 + 2); });
  const exitM = new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false }); const ex = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.45), [exitM, exitM, exitM, exitM, exitM, exitM]); ex.position.set(-9.85, 2.42, -7.25); scene.add(ex); G.exitSign = exitM;
  // ---------- walk-in cooler ----------
  const cool = pbr('blue_metal_plate', { rx: 2, ry: 1, color: 0xb8c0c8, metal: 0.5, rough: 0.4 });
  box(6.3, 2.7, 0.06, cool, 6.75, 1.35, -13.85, { col: false }); box(0.06, 2.7, 5.3, cool, 9.95, 1.35, -11.25, { col: false }); box(0.06, 2.7, 5.3, cool, 3.65, 1.35, -11.25, { col: false });
  rack(9.3, -11.3, 'z', 4.4, low); rack(6.3, -13.4, 'x', 4.2, low); rack(4.2, -11.0, 'z', 2.6, low);
  // ---------- storage ----------
  for (const [x, z, r] of [[-2.6, -13.2, 0.2], [-2.6, -13.2, 0.2], [2.7, -13.2, 0.5], [-1.0, -13.3, 0.1]]) model('wooden_crate_01', { h: 0.8, x, z, ry: r });
  addBox(-3.1, -13.7, -2.1, -12.7); addBox(2.2, -13.7, 3.2, -12.7); addBox(-1.5, -13.8, -0.5, -12.8);
  model('wooden_crate_01', { h: 0.7, x: -2.6, z: -13.2, y: 0.8, ry: 0.6 });
  rack(2.9, -10.5, 'z', 2.6, low);
  for (let i = 0; i < 6; i++) model('cardboard_box_01', { h: 0.35 + Math.random() * 0.2, x: -2.9 + Math.random() * 0.6, z: -9.6 - Math.random() * 1.8, ry: Math.random() * 3 });
  addBox(-3.3, -11.6, -2.3, -9.2, 1);
  model('plastic_bottle_gallon', { h: 0.3, x: 0.3, z: -13.5 }); model('metal_toolbox', { h: 0.2, x: -1.0, z: -13.3, y: 0.8 });
  // ---------- manager office ----------
  const desk = pbr('ph_walnut', { rx: 1, ry: 0.5, color: 0x6a5240, rough: 0.5 }); box(1.8, 0.06, 0.8, desk, -7.0, 0.76, -12.6, { col: false }); box(0.05, 0.74, 0.78, desk, -7.85, 0.37, -12.6, { col: false }); box(0.05, 0.74, 0.78, desk, -6.15, 0.37, -12.6, { col: false }); box(1.7, 0.6, 0.04, desk, -7.0, 0.45, -12.95, { col: false }); addBox(-7.9, -13.0, -6.1, -12.2, 0.8);
  const crt = new THREE.MeshStandardMaterial({ color: 0xc8c0aa, roughness: 0.6 }); box(0.45, 0.4, 0.45, crt, -7.3, 1.0, -12.75, { col: false });
  const monTex = canvasTex(160, 120, (g, w, h) => { g.fillStyle = '#0a160e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5c8'; g.strokeRect(2, 2, w / 2 - 4, h / 2 - 4); g.strokeRect(w / 2 + 2, 2, w / 2 - 4, h / 2 - 4); g.strokeRect(2, h / 2 + 2, w / 2 - 4, h / 2 - 4); g.strokeRect(w / 2 + 2, h / 2 + 2, w / 2 - 4, h / 2 - 4); g.fillStyle = '#7fc'; g.font = '10px monospace'; g.fillText('CAM1 STORE', 6, 14); g.fillText('CAM2 LOT', w / 2 + 6, 14); g.fillText('CAM3 BACK', 6, h / 2 + 14); g.fillText('NO SIGNAL', w / 2 + 10, h * 0.75); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(160,255,200,' + Math.random() * 0.25 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); } });
  const monM = new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false }); const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.28), monM); mon.position.set(-7.3, 1.02, -12.52); scene.add(mon); G.monitor = monM;
  model('plastic_monobloc_chair_01', { h: 0.8, x: -7.0, z: -11.8, ry: 2.9 });
  box(0.7, 0.8, 0.7, new THREE.MeshStandardMaterial({ color: 0x2a2d2e, metalness: 0.85, roughness: 0.35 }), -9.4, 0.4, -13.4);
  const safeD = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0x999, metalness: 1, roughness: 0.3 })); safeD.rotation.x = Math.PI / 2; safeD.position.set(-9.4, 0.5, -13.04); scene.add(safeD);
  box(0.5, 1.3, 0.6, pbr('painted_metal_shutter', { rx: 0.5, ry: 1, color: 0x5a6060, metal: 0.4 }), -4.0, 0.65, -13.6);
  model('cardboard_box_01', { h: 0.4, x: -9.3, z: -9.3 }); model('metal_trash_can', { h: 0.55, x: -5.9, z: -13.4 });
  // ---------- doors ----------
  door({ x: 0, z: -6, axis: 'x', name: 'BACKROOM DOOR' });
  door({ x: 6.5, z: -8.5, axis: 'x', kind: 'cooler', name: 'WALK-IN COOLER' });
  door({ x: 0, z: -8.5, axis: 'x', name: 'STORAGE ROOM' });
  door({ x: -6.5, z: -8.5, axis: 'x', locked: true, name: "MANAGER'S OFFICE" });
  door({ x: -10, z: -7.25, axis: 'z', locked: true, kind: 'metal', name: 'REAR ALLEY DOOR' });
  // ---------- lights ----------
  const fl = 0xdbe8ff;
  plight(fl, low ? 5 : 4.5, 11, -4, 2.75, -0.5, 0, 6.5);
  plight(fl, low ? 4 : 3.5, 10, 3, 2.75, 2.5, 0.12, 5.5);
  if (!low) plight(fl, 2.2, 8, 4.5, 2.75, -3.5, 0.5, 3.5);
  plight(0xcfe8ff, 2.6, 6, 8.6, 1.4, -0.5, 0, 3);
  plight(0xffe6c0, 1.4, 6, 3, 2.5, -7.25, 0.6, 3.5);
  // back rooms: real ceiling fixtures + lights so the hallway, storage and office are readable (were near-black)
  const bkTube = new THREE.MeshBasicMaterial({ color: 0xdfe8f0, toneMapped: false });
  for (const [x, z, c, on] of [[0, -7.25, 0xd8e4ee, true], [-6.5, -7.25, 0xd8e4ee, true], [6.5, -7.25, 0xd8e4ee, false], [0, -11.3, 0xd8e4ee, true], [-6.6, -11.2, 0xd8e4ee, true], [6.7, -10.6, 0xcfe8ff, true]]) {
    const fx_ = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: 0x8a8880, metalness: 0.5, roughness: 0.5 })); fx_.position.set(x, 2.67, z); scene.add(fx_);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.012, 0.07), on ? bkTube : new THREE.MeshBasicMaterial({ color: 0x1a1a1a })); tb.position.set(x, 2.64, z); scene.add(tb);
  }
  plight(0xd8e4ee, low ? 3.2 : 3.0, 7, 0, 2.5, -7.25, 0.05, 4);
  plight(0xd8e4ee, low ? 2.6 : 2.4, 6, -6.5, 2.5, -7.25, 0, 3.5);
  plight(0xd8e4ee, low ? 3.0 : 2.8, 7, 0, 2.5, -11.3, 0.08, 4);
  plight(0xd8e4ee, low ? 2.6 : 2.4, 6.5, -6.6, 2.5, -11.2, 0, 3.6);
  plight(0xff2010, 0.9, 4, -9.4, 2.3, -7.25, 0, 1.5);
  plight(0xb8dcff, 2.4, 7, 6.7, 2.4, -11.3, 0.25, 3.6);
  plight(0x7fe0c0, 0.7, 3.5, -7.3, 1.1, -12.2, 0.4, 1.4);
  plight(0xe0e8ff, low ? 9 : 8, 16, 0, 4.6, 16, 0.35, 9);
  plight(0xff9a50, 2, 8, -12, 3.2, -6, 0, 3);
  G.police = [plight(0xff1020, 0, 22, 5.2, 1.9, 20.0)]; if (!low) G.police.push(plight(0x1040ff, 0, 22, 5.2, 1.9, 20.6));
  // ambient sound emitters
  G.soundSpots = [['buzz', [-4, 2.8, -0.5], 0.12], ['buzz', [3, 2.8, 2.5], 0.1], ['fs_pipe', [6.7, 2, -11.3], 0.25]];
  G.humSpots = [[[9.4, 1, -0.5], 60, 0.05], [[6.7, 2.2, -13], 50, 0.06]];
}
let _A = null; import('./state.js').then((m) => { _A = m.A; });
function A_tex(set, m) { return _A && _A.tex[set] ? _A.tex[set][m].clone() : null; }
const PROD = ['#c8202a', '#1f5fbf', '#f2b51c', '#2a8a3a', '#e86a1a', '#7a2a9a', '#e0e0d8', '#202020'];
let prodTex = null;
function productTex() { if (prodTex) return prodTex; prodTex = PROD.map((c, i) => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 64, 96); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 30 + (i % 3) * 6, 64, 18); g.fillStyle = i % 2 ? '#111' : '#b11'; g.font = 'bold 14px Arial'; g.fillText(['CHIPS', 'COLA', 'NUTS', 'MINTS', 'JERKY', 'CANDY', 'CAKES', 'GUM'][i], 6, 44 + (i % 3) * 6); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 80, 64, 16); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }); return prodTex; }
function shelfProducts(x, y0, zc, len, axis, levels, w, h, d, density, face) {
  const tex = productTex(); const per = Math.floor(len / (w + 0.012) * density * 0.7); const dummy = new THREE.Object3D();
  for (let k = 0; k < 8; k++) { const mats = new THREE.MeshStandardMaterial({ map: tex[k], roughness: 0.45, envMapIntensity: 0.3 }); const n = Math.ceil(per * levels.length / 8); const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), mats, n); let i = 0;
    for (let j = 0; j < n; j++) { const lv = levels[(j + k) % levels.length]; const t = (Math.random() - 0.5) * (len - 0.1); if (axis === 'z') { dummy.position.set(x, lv + h / 2, zc + t); dummy.rotation.set(0, face * Math.PI / 2 + (Math.random() - 0.5) * 0.2, 0); } else { dummy.position.set(zc + t, lv + h / 2, x); dummy.rotation.set(0, (face < 0 ? Math.PI : 0) + (Math.random() - 0.5) * 0.2, 0); } dummy.updateMatrix(); im.setMatrixAt(i++, dummy.matrix); }
    im.receiveShadow = true; G.scene.add(im); }
}
function gondola(x, zc, len, low) {
  const m = pbr('painted_metal_shutter', { rx: 1, ry: 2, color: 0xd0cfc8, metal: 0.35, rough: 0.5 });
  box(0.08, 1.7, len, m, x, 0.85, zc); box(0.9, 0.12, len, m, x, 0.06, zc, { col: false, solid: false }); addBox(x - 0.45, zc - len / 2, x + 0.45, zc + len / 2, 1.7);
  const lv = [0.12, 0.55, 0.95, 1.35]; for (const y of lv) for (const s of [-1, 1]) box(0.4, 0.025, len, m, x + s * 0.24, y, zc, { col: false, solid: false });
  box(0.92, 1.7, 0.04, m, x, 0.85, zc - len / 2, { col: false }); box(0.92, 1.7, 0.04, m, x, 0.85, zc + len / 2, { col: false });
  for (const s of [-1, 1]) shelfProducts(x + s * 0.22, 0, zc, len, 'z', lv.map((y) => y + 0.0125), 0.14, 0.2, 0.08, low ? 0.9 : 1.3, s);
  // end-cap sign
  for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.22), new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: 0.6 })); t.position.set(x, 1.82, zc + s * (len / 2 + 0.03)); if (s < 0) t.rotation.y = Math.PI; G.scene.add(t); }
}
function coolerWall(x, zc, len, low) {
  const frame = new THREE.MeshStandardMaterial({ color: 0x1c1d1e, metalness: 0.7, roughness: 0.4 });
  box(1.2, 2.5, len, pbr('painted_metal_shutter', { rx: 1, ry: 2, color: 0x2a2c2e, metal: 0.4 }), x + 0.15, 1.25, zc, { solid: false }); G.solids.push(box(0.02, 2.2, len, new THREE.MeshBasicMaterial({ visible: false }), x - 0.47, 1.2, zc, { col: false, solid: false }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.0), new THREE.MeshBasicMaterial({ color: 0xd8f0ff, toneMapped: false })); glow.rotation.y = -Math.PI / 2; glow.position.set(x + 0.55, 1.25, zc); G.scene.add(glow); G.coolerGlow = glow.material;
  // bottles
  const bc = ['#c0302a', '#2050b0', '#30a050', '#f0c020', '#e8e8e8', '#202020']; const dummy = new THREE.Object3D();
  for (let k = 0; k < bc.length; k++) { const n = low ? 40 : 70; const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), new THREE.MeshStandardMaterial({ color: bc[k], roughness: 0.2, metalness: 0.1, emissive: bc[k], emissiveIntensity: 0.15 }), n); for (let i = 0; i < n; i++) { dummy.position.set(x - 0.1 + Math.random() * 0.4, 0.42 + Math.floor(Math.random() * 4) * 0.45, zc + (Math.random() - 0.5) * (len - 0.2)); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); } G.scene.add(im); }
  for (let y = 0.3; y < 2.2; y += 0.45) box(0.5, 0.02, len, frame, x + 0.1, y, zc, { col: false, solid: false });
  const glass = new THREE.MeshStandardMaterial({ color: 0xdfefff, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.6, envMapIntensity: 1.4, depthWrite: false });
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.1, len), glass); g.position.set(x - 0.45, 1.2, zc); g.renderOrder = 2; G.scene.add(g);
  for (let z = zc - len / 2; z <= zc + len / 2 + 0.01; z += len / 9) box(0.06, 2.2, 0.05, frame, x - 0.45, 1.2, z, { col: false, solid: false });
}
function rack(x, zc, axis, len, low) {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.9, roughness: 0.38, envMapIntensity: 0.4 });
  const d = 0.55; const lv = [0.15, 0.7, 1.25, 1.8];
  const g = new THREE.Group(); g.position.set(x, 0, zc); if (axis === 'z') g.rotation.y = Math.PI / 2; G.scene.add(g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.0, 0.035), m); p.position.set(sx * len / 2, 1.0, sz * d / 2); g.add(p); }
  for (const y of lv) { const s = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, d), m); s.position.y = y; s.receiveShadow = true; g.add(s); }
  if (axis === 'z') addBox(x - d / 2, zc - len / 2, x + d / 2, zc + len / 2, 2); else addBox(x - len / 2, zc - d / 2, x + len / 2, zc + d / 2, 2);
  for (const y of lv) { let t = -len / 2 + 0.25; while (t < len / 2 - 0.25) { const r = Math.random(); const nm = r < 0.55 ? 'cardboard_box_01' : r < 0.8 ? 'plastic_bottle_gallon' : 'plastic_crate_03'; const hh = nm === 'cardboard_box_01' ? 0.3 + Math.random() * 0.15 : 0.3; const o = model(nm, { h: hh, parent: g, x: t, y: y + 0.015, z: (Math.random() - 0.5) * 0.1, ry: Math.random() * 0.6 }); t += 0.38 + Math.random() * 0.2; if (low && Math.random() < 0.25) t += 0.3; } }
}
function mopBucket(x, z) { const y = new THREE.MeshStandardMaterial({ color: 0xd8b020, roughness: 0.55 }); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.35, 16), y); b.position.set(x, 0.25, z); G.scene.add(b); const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0x2a3020, roughness: 0.1 })); w.position.set(x, 0.39, z); G.scene.add(w);
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0x9a8a70 })); h.position.set(x + 0.1, 0.9, z + 0.05); h.rotation.z = -0.25; G.scene.add(h); addBox(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0.5); }
function buildCruiser(x, z, low) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.35; G.scene.add(g);
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, metalness: 0.6, roughness: 0.25, envMapIntensity: 0.9 }); const white = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.5, roughness: 0.3, envMapIntensity: 0.9 }); const glassM = new THREE.MeshStandardMaterial({ color: 0x050607, metalness: 0.9, roughness: 0.05, envMapIntensity: 1.2 });
  const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = false; o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(1.9, 0.55, 4.9), black, 0, 0.62, 0); add(new THREE.BoxGeometry(1.92, 0.4, 2.0), white, 0, 0.75, 0.1); add(new THREE.BoxGeometry(1.6, 0.5, 2.3), glassM, 0, 1.15, 0.2); add(new THREE.BoxGeometry(1.55, 0.06, 1.8), black, 0, 1.42, 0.25);
  const tire = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }); for (const sx of [-0.88, 0.88]) for (const sz of [-1.5, 1.55]) { const w = add(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 18), tire, sx, 0.34, sz); w.rotation.z = Math.PI / 2; }
  const red = new THREE.MeshBasicMaterial({ color: 0x300000, toneMapped: false }), blue = new THREE.MeshBasicMaterial({ color: 0x000030, toneMapped: false }); add(new THREE.BoxGeometry(0.6, 0.1, 0.25), red, -0.35, 1.5, 0.3); add(new THREE.BoxGeometry(0.6, 0.1, 0.25), blue, 0.35, 1.5, 0.3);
  G.lightbar = { red, blue }; addBox(x - 1.4, z - 2.6, x + 1.4, z + 2.6, 1.4);
}
