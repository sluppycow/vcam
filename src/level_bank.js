import * as THREE from 'three';
import { G, pbr, model, addBox } from './state.js';
import { Door } from './doors.js';
import { Robber, Hostage } from './suspects.js';
import { buildPoliceSUV, drivePoliceLights, contactShadow } from './vehicles.js';

// 05 · METRO BANK — 200 COMMERCE AVE · FIRST METRO BANK
// After-hours bank robbery: street plaza + glass vestibule, marble teller lobby with ballistic glass,
// manager offices and conference room on the west side, security corridor, vault antechamber and vault.

const S = () => G.scene;

function canvasTex(w, h, draw, rep = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}
function box(w, h, d, mat, x, y, z, { solid = true, col = true, ry = 0, cast = false, parent = null } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = cast;
  (parent || S()).add(m);
  if (solid) G.solids.push(m);
  if (col) {
    if (Math.abs(Math.sin(ry)) > 0.7) addBox(x - d / 2, z - w / 2, x + d / 2, z + w / 2, y + h / 2);
    else addBox(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h / 2);
  }
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, seg = 14) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); m.receiveShadow = true; S().add(m); return m; }
const T = 0.24;
function wallX(x1, x2, z, h, mat, o = {}) { if (x2 - x1 < 0.01) return null; const w = x2 - x1; const y0 = o.y0 || 0; return box(w, h - y0, T, mat, (x1 + x2) / 2, y0 + (h - y0) / 2, z, o); }
function wallZ(z1, z2, x, h, mat, o = {}) { if (z2 - z1 < 0.01) return null; const w = z2 - z1; const y0 = o.y0 || 0; return box(T, h - y0, w, mat, x, y0 + (h - y0) / 2, (z1 + z2) / 2, o); }
function floor(x1, z1, x2, z2, mat, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat);
  m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  m.receiveShadow = true; S().add(m); return m;
}
function ceil(x1, z1, x2, z2, mat, y) { const m = floor(x1, z1, x2, z2, mat, y); m.rotation.x = Math.PI / 2; G.solids.push(m); return m; }
function plight(color, inten, dist, x, y, z, flick = 0, lit = null) {
  const l = new THREE.PointLight(color, inten, dist, 1.5);
  l.position.set(x, y, z); S().add(l); l.userData.base = inten;
  if (flick) G.flick.push({ l, f: flick, t: 0, off: false });
  if (lit) G.lit.push({ x, z, r: lit, on: () => l.intensity > l.userData.base * 0.3 });
  return l;
}
function textPlane(w, h, tex, x, y, z, ry = 0, glow = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  m.position.set(x, y, z); m.rotation.y = ry; S().add(m); return m;
}
// wall along X at z with openings: feats = [{a,b,type:'door'|'glass'|'open'}]
function wallXOpen(x1, x2, z, h, mat, feats, glassM) {
  const f = feats.slice().sort((p, q) => p.a - q.a); let cur = x1;
  for (const o of f) {
    wallX(cur, o.a, z, h, mat);
    if (o.type === 'door') wallX(o.a, o.b, z, h, mat, { y0: 2.16, col: false });
    else if (o.type === 'glass') { wallX(o.a, o.b, z, 1.0, mat); wallX(o.a, o.b, z, h, mat, { y0: 2.6, col: false }); box(o.b - o.a, 1.6, 0.05, glassM, (o.a + o.b) / 2, 1.8, z, { col: false }); }
    else if (o.type === 'tall') wallX(o.a, o.b, z, h, mat, { y0: o.top || 3.0, col: false });
    cur = o.b;
  }
  wallX(cur, x2, z, h, mat);
}
function wallZOpen(z1, z2, x, h, mat, feats, glassM) {
  const f = feats.slice().sort((p, q) => p.a - q.a); let cur = z1;
  for (const o of f) {
    wallZ(cur, o.a, x, h, mat);
    if (o.type === 'door') wallZ(o.a, o.b, x, h, mat, { y0: 2.16, col: false });
    else if (o.type === 'glass') { wallZ(o.a, o.b, x, 1.0, mat); wallZ(o.a, o.b, x, h, mat, { y0: 2.6, col: false }); box(0.05, 1.6, o.b - o.a, glassM, x, 1.8, (o.a + o.b) / 2, { col: false }); }
    else if (o.type === 'tall') wallZ(o.a, o.b, x, h, mat, { y0: o.top || 3.0, col: false });
    cur = o.b;
  }
  wallZ(cur, z2, x, h, mat);
}

export function buildBankMap(q) {
  const low = q === 'low';
  const scene = S();
  scene.background = new THREE.Color(0x020306);
  scene.fog = new THREE.FogExp2(0x04060a, 0.022);
  scene.add(new THREE.HemisphereLight(0x6c7f9c, 0x0c0c0e, low ? 0.16 : 0.13));
  const moon = new THREE.DirectionalLight(0x8a9cba, 0.32); moon.position.set(8, 24, 20); scene.add(moon);

  // ---------- materials ----------
  const marbleTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9c4ba'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(' + (i % 3 ? '120,115,110,' : '90,90,100,') + (0.08 + Math.random() * 0.14) + ')'; g.lineWidth = 0.6 + Math.random() * 1.8; g.beginPath(); let x = Math.random() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (Math.random() - 0.5) * 40; y += 10 + Math.random() * 30; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = 'rgba(40,40,42,0.55)'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, h); g.stroke(); g.beginPath(); g.moveTo(0, k * 128); g.lineTo(w, k * 128); g.stroke(); }
  }, [6, 6]);
  const marble = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.22, metalness: 0.05, envMapIntensity: 0.5 });
  const marbleDark = pbr('dark_brick_wall', { rx: 4, ry: 1, color: 0x3b3f45, rough: 0.35 });
  const plaza = pbr('rough_concrete', { rx: 12, ry: 8, color: 0x6a6a6c, rough: 0.9 });
  const street = pbr('rough_concrete', { rx: 14, ry: 4, color: 0x343538, rough: 0.95 });
  const limestone = pbr('concrete_wall_006', { rx: 5, ry: 1.5, color: 0xc2bba9, rough: 0.85 });
  const plaster = pbr('concrete_wall_006', { rx: 2.5, ry: 1.2, color: 0xd2cfc6, rough: 0.9 });
  const vaultWall = pbr('concrete_wall_006', { rx: 3, ry: 1.5, color: 0x8d9094, rough: 0.9 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0x2c3444, roughness: 0.97 });
  const ceilM = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, roughness: 0.9 });
  const backCeil = new THREE.MeshStandardMaterial({ color: 0xbfc0bc, roughness: 0.9 });
  const walnut = pbr('ph_walnut', { rx: 1.5, ry: 1, color: 0x5a3c26, rough: 0.45 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6e7378, roughness: 0.38, metalness: 0.8 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xa8874a, roughness: 0.32, metalness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d6, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const ballistic = new THREE.MeshStandardMaterial({ color: 0x6f8f84, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const black = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.6 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.6 });
  const panelM = new THREE.MeshBasicMaterial({ color: 0xeaf2ff, toneMapped: false });
  const cashM = new THREE.MeshStandardMaterial({ color: 0x6f8a62, roughness: 0.8 });

  // ---------- Street, plaza ----------
  floor(-34, 20.4, 34, 38, street, 0);
  floor(-34, -30, 34, 20.4, plaza, 0.004);
  box(68, 0.14, 0.24, plaza, 0, 0.07, 20.4, { col: false, solid: false });
  addBox(-30, 32, 30, 33.5, 3); addBox(-30, -29, -28.5, 33, 3); addBox(28.5, -29, 30, 33, 3); addBox(-30, -30, 30, -28.5, 3);
  // planters flanking the entrance steps
  for (const px of [-8.5, 8.5]) { box(3.2, 0.6, 1.4, marbleDark, px, 0.3, 13.2); const bush = new THREE.MeshStandardMaterial({ color: 0x1d2c1a, roughness: 0.95 }); box(2.9, 0.7, 1.1, bush, px, 0.95, 13.2, { col: false }); }
  // steel bollards
  for (const bx of [-4.2, -3.2, 3.2, 4.2]) { cyl(0.1, 0.1, 0.9, steel, bx, 0.45, 12.6, 10); addBox(bx - 0.12, 12.48, bx + 0.12, 12.72, 0.9); }

  const suv = buildPoliceSUV(scene, { low });
  suv.position.set(6.4, 0, 17.8); suv.rotation.y = -2.32; G.cruiser = suv;
  addBox(4.6, 15.6, 8.2, 20.0, 2.0);

  // ---------- Shell: x -16..16, z -22..10 ----------
  const H = 5.2, HB = 3.4;
  floor(-16, -22, 16, 10, marble, 0.01);
  ceil(-16, -7, 16, 10, ceilM, H);
  ceil(-16, -22, 16, -7, backCeil, HB);
  // roof slab (exterior top)
  box(32.6, 0.4, 32.6, vaultWall, 0, H + 0.2, -6, { col: false });
  wallZ(-22, 10, -16, H, limestone);
  wallZ(-22, 10, 16, H, limestone);
  wallX(-16, 16, -22, H, limestone);

  // Front facade z = 10: stone piers + glass curtain wall, vestibule opening x -2.6..2.6
  wallX(-16, -13.5, 10, H, limestone);
  wallX(13.5, 16, 10, H, limestone);
  for (const [a, b] of [[-13.5, -2.6], [2.6, 13.5]]) {
    box(b - a, 0.9, T, limestone, (a + b) / 2, 0.45, 10); addBox(a, 10 - T / 2, b, 10 + T / 2, 0.9);
    box(b - a, H - 3.9, T, limestone, (a + b) / 2, 3.9 + (H - 3.9) / 2, 10, { col: false });
    box(b - a, 3.0, 0.05, glass, (a + b) / 2, 2.4, 10, { col: false });
    addBox(a, 10 - T / 2, b, 10 + T / 2, 3.9); // glass is solid to walkers
    for (let mx = a + 2.2; mx < b - 0.5; mx += 2.2) box(0.1, 3.0, 0.14, steelDark, mx, 2.4, 10, { col: false, solid: false });
    box(b - a, 0.1, 0.16, steelDark, (a + b) / 2, 3.9, 10, { col: false, solid: false });
  }
  wallX(-2.6, 2.6, 10, H, limestone, { y0: 3.0, col: false });
  // bank sign band above entrance
  const signTex = canvasTex(1024, 160, (g, w, h) => {
    g.fillStyle = '#0d1420'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b9975b'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#e9e2cf'; g.font = 'bold 78px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FIRST METRO BANK', w / 2, 66);
    g.fillStyle = '#b9975b'; g.font = 'bold 34px monospace'; g.fillText('200 COMMERCE AVE  ·  EST. 1924', w / 2, 124);
  });
  box(12.5, 1.5, 0.2, black, 0, 4.45, 10.2, { col: false, solid: false });
  textPlane(12.2, 1.4, signTex, 0, 4.45, 10.31, 0, false);

  // ---------- Glass vestibule x -2.6..2.6, z 6.6..10 ----------
  for (const vx of [-2.6, 2.6]) {
    wallZ(6.6, 10, vx, 0.12, steelDark, { col: true });
    box(0.04, 2.9, 3.4, glass, vx, 1.55, 8.3, { col: false });
    wallZ(6.6, 10, vx, H, plaster, { y0: 3.0, col: false });
  }
  ceil(-2.6, 6.6, 2.6, 10, ceilM, 3.0);
  // inner vestibule wall z = 6.6 with doorway
  wallXOpen(-2.6, 2.6, 6.6, H, plaster, [{ a: -0.9, b: 0.9, type: 'tall', top: 2.4 }], glass);
  // glass door leaves swung open into the lobby
  for (const s of [-1, 1]) { box(0.86, 2.3, 0.04, glass, s * 1.25, 1.15, 6.0, { ry: 0, col: false }); box(0.04, 2.3, 0.06, steelDark, s * 0.84, 1.15, 5.6, { col: false, solid: false }); }
  box(1.6, 0.02, 2.6, new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.95 }), 0, 0.02, 8.3, { col: false, solid: false }); // entry mat
  new Door({ x: 0, z: 10, axis: 'x', w: 1.8, locked: false, kind: 'metal', name: 'VESTIBULE ENTRY' });
  // make the entry door read as glass: overlay translucent panes on both faces
  {
    const d = G.doors[G.doors.length - 1];
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.0), glass); p.position.set(0.9, 1.04, s * 0.03); if (s < 0) p.rotation.y = Math.PI; d.pivot.add(p); }
    d.panel.material = steelDark;
  }

  // ---------- Columns in lobby ----------
  for (const [cx, cz] of [[-6.5, 4.2], [6.5, 4.2]]) { cyl(0.42, 0.46, H, limestone, cx, H / 2, cz, 18); cyl(0.56, 0.56, 0.18, marbleDark, cx, 0.09, cz, 18); addBox(cx - 0.48, cz - 0.48, cx + 0.48, cz + 0.48, H); }

  // ---------- West side: manager offices & conference ----------
  // divider x = -9.5 between lobby and west rooms
  wallZOpen(-7, 10, -9.5, H, plaster, [
    { a: 4.6, b: 5.6, type: 'door' },       // manager office
    { a: -0.2, b: 0.8, type: 'door' },      // assistant manager
    { a: -5.6, b: -4.6, type: 'door' },     // conference (from corridor side? no: conference z -7..-1.6)
  ], glass);
  // west rooms partitions
  wallX(-16, -9.5, 2.2, H, plaster);   // manager / assistant
  wallX(-16, -9.5, -1.6, H, plaster);  // assistant / conference
  floor(-16, -7, -9.5, 10, carpet, 0.014);
  new Door({ x: -9.5, z: 5.1, axis: 'z', w: 1.0, locked: false, kind: 'wood', name: 'MANAGER OFFICE' });
  new Door({ x: -9.5, z: 0.3, axis: 'z', w: 1.0, locked: true, kind: 'wood', name: 'ASST. MANAGER' });
  new Door({ x: -9.5, z: -5.1, axis: 'z', w: 1.0, locked: false, kind: 'wood', name: 'CONFERENCE ROOM' });
  // manager office: desk, chairs, filing cabinets, bookshelf
  box(2.0, 0.76, 0.95, walnut, -13.2, 0.38, 6.6);
  box(0.56, 0.34, 0.05, black, -13.2, 1.0, 6.3, { col: false });
  model('plastic_monobloc_chair_01', { h: 0.86, x: -13.2, z: 7.6, ry: Math.PI });
  model('plastic_monobloc_chair_01', { h: 0.82, x: -13.9, z: 5.2, ry: 0.2 });
  model('plastic_monobloc_chair_01', { h: 0.82, x: -12.5, z: 5.2, ry: -0.2 });
  for (const fz of [8.6, 9.2]) box(0.5, 1.32, 0.55, steel, -15.6, 0.66, fz);
  box(0.4, 1.9, 2.2, walnut, -15.7, 0.95, 4.0);
  // assistant manager: desk + cabinets
  box(1.7, 0.76, 0.85, walnut, -12.8, 0.38, 0.4);
  model('plastic_monobloc_chair_01', { h: 0.84, x: -12.8, z: 1.3, ry: Math.PI });
  box(0.5, 1.32, 0.55, steel, -15.6, 0.66, -1.0);
  box(0.5, 1.32, 0.55, steel, -15.6, 0.66, -0.4);
  // conference room: long table + chairs
  box(1.3, 0.75, 3.6, walnut, -12.8, 0.375, -4.3);
  for (const cz of [-5.6, -4.3, -3.0]) { model('plastic_monobloc_chair_01', { h: 0.82, x: -14.0, z: cz, ry: Math.PI / 2 }); model('plastic_monobloc_chair_01', { h: 0.82, x: -11.6, z: cz, ry: -Math.PI / 2 }); }
  box(0.06, 1.1, 2.2, black, -15.86, 1.8, -4.3, { col: false });

  // ---------- Teller line ----------
  // counter z = -0.6..0.3? counter runs x -7.5..9.5 at z = -1.0, depth 0.9
  box(17.0, 1.12, 0.9, walnut, 1.0, 0.56, -1.0);
  box(17.2, 0.06, 1.05, marbleDark, 1.0, 1.15, -1.0, { col: false });
  // ballistic glass above counter with transaction slots, steel mullions per station
  box(17.0, 1.35, 0.05, ballistic, 1.0, 1.86, -1.0, { col: false });
  addBox(-7.5, -1.08, 9.5, -0.92, 2.5);
  for (let sx = -7.5; sx <= 9.51; sx += 2.125) box(0.06, 1.4, 0.08, steelDark, sx, 1.86, -1.0, { col: false, solid: false });
  box(17.1, 0.07, 0.1, steelDark, 1.0, 2.55, -1.0, { col: false, solid: false });
  // teller stations behind: under-counter cabinets, monitors, cash drawers
  for (let i = 0; i < 8; i++) {
    const sx = -6.45 + i * 2.125;
    box(1.2, 0.86, 0.6, steel, sx, 0.43, -2.0);
    box(0.44, 0.3, 0.04, black, sx, 1.02, -2.1, { col: false });
    box(0.42, 0.24, 0.01, new THREE.MeshBasicMaterial({ color: i % 3 === 1 ? 0x1a2a3a : 0x2b4a66 }), sx, 1.02, -2.07, { col: false, solid: false });
  }
  // back wall of teller area z = -4.6 with teller door
  wallXOpen(-9.5, 16, -4.6, H, plaster, [{ a: -8.2, b: -7.2, type: 'door' }, { a: 12.4, b: 13.4, type: 'door' }], glass);
  wallZ(-7, -4.6, -9.5, H, plaster);
  new Door({ x: -7.7, z: -4.6, axis: 'x', w: 1.0, locked: true, kind: 'metal', name: 'TELLER DOOR' });
  new Door({ x: 12.9, z: -4.6, axis: 'x', w: 1.0, locked: false, kind: 'metal', name: 'STAFF DOOR' });
  // lobby writing desk / queue stanchions
  box(1.6, 1.05, 0.6, walnut, 12.6, 0.525, 4.0);
  const rope = new THREE.MeshStandardMaterial({ color: 0x5a1420, roughness: 0.8 });
  for (const [sx, sz] of [[-2.4, 1.2], [2.4, 1.2], [-2.4, 3.4], [2.4, 3.4]]) { cyl(0.04, 0.16, 0.95, brass, sx, 0.475, sz, 10); addBox(sx - 0.16, sz - 0.16, sx + 0.16, sz + 0.16, 0.95); }
  box(0.04, 0.04, 2.2, rope, -2.4, 0.86, 2.3, { col: false, solid: false });
  box(0.04, 0.04, 2.2, rope, 2.4, 0.86, 2.3, { col: false, solid: false });
  // bench
  box(2.6, 0.46, 0.6, leather, -5.6, 0.23, 7.6);
  model('WetFloorSign_01', { h: 0.62, x: 3.4, z: 6.2, ry: 0.4 });

  // ---------- Security corridor z -7..-4.6 behind tellers, and west corridor x -16..-9.5, z -7..-4.6? ----------
  // corridor spans x -16..16, z -10..-7? define: back corridor z -10..-7 across whole width, connected from teller area via... teller area z -4.6..-1
  // wall z = -7 between teller area / conference and back corridor
  wallXOpen(-16, 16, -7, HB, plaster, [
    { a: -13.4, b: -12.4, type: 'door' },  // from conference room
    { a: 2.0, b: 3.2, type: 'door' },      // from teller area to corridor
  ], glass);
  new Door({ x: -12.9, z: -7, axis: 'x', w: 1.0, locked: false, kind: 'wood', name: 'CONFERENCE EXIT' });
  new Door({ x: 2.6, z: -7, axis: 'x', w: 1.2, locked: true, kind: 'metal', name: 'SECURITY CORRIDOR' });
  floor(-16, -10, 16, -7, pbr('worn_tile_floor', { rx: 8, ry: 1, color: 0x9a9b98, rough: 0.5 }), 0.014);

  // ---------- Vault antechamber x 4..16, z -22..-10 and records/safe deposit x -16..4 ----------
  wallXOpen(-16, 16, -10, HB, vaultWall, [
    { a: -6.0, b: -5.0, type: 'door' },   // safe deposit
    { a: 9.2, b: 10.6, type: 'door' },    // vault antechamber gate (steel)
  ], glass);
  new Door({ x: -5.5, z: -10, axis: 'x', w: 1.0, locked: true, kind: 'metal', name: 'SAFE DEPOSIT' });
  new Door({ x: 9.9, z: -10, axis: 'x', w: 1.4, locked: true, kind: 'metal', name: 'VAULT ANTECHAMBER' });
  wallZ(-22, -10, 4, HB, vaultWall);
  floor(-16, -22, 4, -10, carpet, 0.014);
  floor(4, -22, 16, -10, pbr('dirty_concrete', { rx: 4, ry: 4, color: 0x7c7e80, rough: 0.8 }), 0.014);
  // records shelving
  for (const sx of [-13.5, -10.0]) { box(0.6, 2.2, 5.0, steel, sx, 1.1, -16.5); for (let k = 0; k < 4; k++) box(0.62, 0.04, 5.0, steelDark, sx, 0.5 + k * 0.5, -16.5, { col: false, solid: false }); }
  for (let k = 0; k < 6; k++) model('cardboard_box_01', { h: 0.36, x: -13.5, y: 0.52 + (k % 3) * 0.5, z: -18.2 + Math.floor(k / 3) * 3.0, ry: 0.05 * k });
  box(1.6, 0.76, 0.8, steel, -1.5, 0.38, -13.0);
  model('metal_trash_can', { h: 0.6, x: 2.8, z: -20.8 });

  // vault door: big round steel door, swung open on its hinge, set in the back wall of the antechamber
  {
    const vx = 10.0, vz = -18.2;
    // vault doorway opening (the round door stands swung open beside it)
    wallX(4, vx - 1.2, vz, HB, vaultWall);
    wallX(vx + 1.2, 16, vz, HB, vaultWall);
    wallX(vx - 1.2, vx + 1.2, vz, HB, vaultWall, { y0: 2.62, col: false });
    // vault interior behind
    floor(4, -22, 16, -18.2, vaultWall, 0.012);
    // door frame ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.12, 10, 32), steelDark); ring.position.set(vx, 1.45, vz + 0.14); scene.add(ring);
    const hinge = new THREE.Group(); hinge.position.set(vx - 1.25, 0, vz + 0.2); hinge.rotation.y = -1.25; scene.add(hinge);
    const vd = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.34, 36), steel); vd.rotation.x = Math.PI / 2; vd.position.set(1.25, 1.45, 0); hinge.add(vd); G.solids.push(vd);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 18), brass); hub.rotation.x = Math.PI / 2; hub.position.set(1.25, 1.45, 0.02); hinge.add(hub);
    for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), brass); sp.position.set(1.25, 1.45, 0.22); sp.rotation.z = i * Math.PI / 4; hinge.add(sp); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), steel); bolt.rotation.z = Math.PI / 2; bolt.position.set(1.25 + Math.cos(a) * 1.2, 1.45 + Math.sin(a) * 1.2, -0.1); hinge.add(bolt); }
    addBox(vx - 1.3, vz - 0.1, vx + 1.3, vz + 0.3, 2.8);
    addBox(vx - 3.0, vz + 0.2, vx - 1.2, vz + 2.4, 2.8); // swung door blocks
    // safe deposit boxes lining vault walls
    const sdb = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#7d8288'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3d41'; g.lineWidth = 2; for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { g.strokeRect(c * 42 + 2, r * 32 + 2, 40, 30); g.fillStyle = '#c9b27a'; g.fillRect(c * 42 + 32, r * 32 + 15, 5, 5); g.fillStyle = '#7d8288'; } }, [3, 1]);
    const sdbM = new THREE.MeshStandardMaterial({ map: sdb, roughness: 0.45, metalness: 0.6 });
    box(0.3, 2.6, 3.2, sdbM, 15.7, 1.3, -20.1);
    box(3.6, 2.6, 0.3, sdbM, 6.4, 1.3, -21.7);
    box(0.3, 2.6, 3.2, sdbM, 4.3, 1.3, -20.1);
    // cash cart & money on a table in the antechamber
    box(1.8, 0.8, 0.8, steel, 13.6, 0.4, -13.6);
    for (let i = 0; i < 5; i++) box(0.3, 0.1, 0.16, cashM, 13.0 + i * 0.3, 0.85, -13.6, { col: false, solid: false, ry: i * 0.2 });
    const duff = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.9 });
    box(0.7, 0.32, 0.34, duff, 6.2, 0.16, -12.2, { ry: 0.4 });
    const vt = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#1b1d20'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8c28a'; g.font = 'bold 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VAULT', w / 2, h / 2 + 2); });
    textPlane(1.6, 0.3, vt, 9.9, 2.75, -9.86, 0, false);
  }

  // ---------- Lighting ----------
  const fix = (x, z, y, w = 1.2, d = 0.3) => box(w, 0.05, d, panelM, x, y, z, { col: false, solid: false });
  for (const [x, z] of [[-4.5, 6.5], [4.5, 6.5], [-4.5, 1.8], [4.5, 1.8]]) { fix(x, z, H - 0.08, 1.6, 0.4); }
  plight(0xe6eeff, 7.5, 16, -4.5, H - 0.4, 6.5, 0, 9);
  plight(0xe6eeff, 7.5, 16, 4.5, H - 0.4, 6.5, 0, 9);
  plight(0xe6eeff, 6.5, 15, -4.5, H - 0.4, 1.8, 0, 9);
  plight(0xe6eeff, 6.5, 15, 4.5, H - 0.4, 1.8, 0.05, 9);
  plight(0xdfe8ff, 3.0, 8, 0, 2.7, 8.3, 0, 4); fix(0, 8.3, 2.95, 1.0, 0.3);
  plight(0xffe2b8, 3.4, 8, -12.8, 3.0, 6.2, 0, 5);
  plight(0xffe2b8, 3.0, 8, -12.8, 3.0, 0.3, 0, 5);
  plight(0xf0ead8, 3.4, 8, -12.8, 3.0, -4.3, 0, 5);
  plight(0xe6eeff, 4.5, 14, 1.0, 3.6, -3.0, 0, 8);
  plight(0xdfe8ff, 4.0, 16, -2.0, 3.1, -8.5, 0.04, 8); fix(-2.0, -8.5, HB - 0.06, 1.6);
  plight(0xdfe8ff, 3.6, 14, 10.0, 3.1, -8.5, 0, 7); fix(10.0, -8.5, HB - 0.06, 1.6);
  plight(0xe2c890, 3.4, 11, 10.0, 3.0, -14.5, 0, 7);
  plight(0xdfe8ff, 3.2, 11, -6.0, 3.0, -16.0, 0, 6);
  plight(0xfff0d0, 3.0, 14, 0, 4.2, 12.0, 0, 7); // entrance canopy spill

  G.police = [plight(0xff1020, 0, 22, 6.4, 2.3, 17.8)];
  if (!low) G.police.push(plight(0x1040ff, 0, 22, 6.4, 2.3, 18.6));
  drivePoliceLights(G.police);
  G.police.forEach((l) => { l.position.y = 2.3; });

  G.soundSpots = [['buzz', [-4.5, 4.8, 6.5], 0.07]];
  G.humSpots = [];
}

export function spawnBankPeople() {
  const pick = (a) => a[Math.random() * a.length | 0];
  const models = ['survivor_worker_lo', 'survivor_commuter_lo'];
  const robbers = [
    [0.4, 3.6, 0.05, 'lobby'],
    [6.8, 1.2, -0.5, 'lobby_e'],
    [-5.4, 2.4, 0.6, 'lobby_w'],
    [1.6, -2.9, -3.0, 'teller'],
    [-12.8, 4.6, 1.4, 'manager'],
    [-10.6, -3.0, 0.2, 'conference'],
    [-1.0, -8.5, -1.5, 'corridor'],
    [7.2, -14.2, 0.3, 'vault'],
  ];
  for (const [x, z, yaw, room] of robbers) new Robber(pick(models), x, z, yaw, room);
  new Hostage('survivor_woman_lo', -3.0, 5.4, 2.8, 'kneel');
  new Hostage('survivor_commuter_lo', 3.2, 5.0, -2.8, 'kneel');
  new Hostage('survivor_woman_lo', 13.2, -16.0, 1.2, 'handsup');
}
