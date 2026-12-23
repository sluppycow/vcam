import * as THREE from 'three';
import { G, pbr, model, addBox } from './state.js';
import { Door } from './doors.js';
import { Robber, Hostage } from './suspects.js';
import { buildPoliceSUV, drivePoliceLights, contactShadow } from './vehicles.js';

// 04 · MOTEL COURTYARD — 412 ROUTE 66 · STARLIGHT MOTEL
// Night-time L-shaped roadside motel: west wing (office + rooms 101-103) and north wing (rooms 104-107)
// around an asphalt courtyard with parked cars, walkway canopies, ice/vending alcove and a neon pylon sign.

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
function cyl(rt, rb, h, mat, x, y, z, seg = 12) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); m.receiveShadow = true; S().add(m); return m; }

const T = 0.2;
function wallX(x1, x2, z, h, mat, o = {}) {
  if (x2 - x1 < 0.01) return null;
  const w = x2 - x1; const y0 = o.y0 || 0;
  return box(w, h - y0, T, mat, (x1 + x2) / 2, y0 + (h - y0) / 2, z, o);
}
function wallZ(z1, z2, x, h, mat, o = {}) {
  if (z2 - z1 < 0.01) return null;
  const w = z2 - z1; const y0 = o.y0 || 0;
  return box(T, h - y0, w, mat, x, y0 + (h - y0) / 2, (z1 + z2) / 2, o);
}
function floor(x1, z1, x2, z2, mat, y = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat);
  m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  m.receiveShadow = true; S().add(m); return m;
}
function ceil(x1, z1, x2, z2, mat, y) {
  const m = floor(x1, z1, x2, z2, mat, y); m.rotation.x = Math.PI / 2; G.solids.push(m); return m;
}
function plight(color, inten, dist, x, y, z, flick = 0, lit = null) {
  const l = new THREE.PointLight(color, inten, dist, 1.5);
  l.position.set(x, y, z); S().add(l); l.userData.base = inten;
  if (flick) G.flick.push({ l, f: flick, t: 0, off: false });
  if (lit) G.lit.push({ x, z, r: lit, on: () => l.intensity > l.userData.base * 0.3 });
  return l;
}

// Parked civilian car (nose along local +Z). Grounded with a contact shadow.
function buildCar(x, z, ry, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S().add(g);
  contactShadow(g, 2.1, 4.7, 0.02);
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.55, envMapIntensity: 0.45 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.72, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a0e13, roughness: 0.1, metalness: 0.6, envMapIntensity: 0.9 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.35, metalness: 0.75 });
  const headM = new THREE.MeshBasicMaterial({ color: 0x9aa3aa });
  const tailM = new THREE.MeshStandardMaterial({ color: 0x6b1414, roughness: 0.3, metalness: 0.2 });
  const add = (geo, m, px, py, pz, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.x = rx; o.receiveShadow = true; g.add(o); return o; };
  const body = add(new THREE.BoxGeometry(1.78, 0.62, 4.35), paint, 0, 0.60, 0); G.solids.push(body);
  add(new THREE.BoxGeometry(1.72, 0.14, 1.35), paint, 0, 0.92, 1.32);
  add(new THREE.BoxGeometry(1.72, 0.14, 0.95), paint, 0, 0.92, -1.55);
  const cab = add(new THREE.BoxGeometry(1.56, 0.54, 2.05), paint, 0, 1.15, -0.15); G.solids.push(cab);
  add(new THREE.BoxGeometry(1.46, 0.44, 0.05), glass, 0, 1.15, 0.88, -0.5);
  add(new THREE.BoxGeometry(1.44, 0.40, 0.05), glass, 0, 1.15, -1.18, 0.55);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.34, 1.8), glass, sx * 0.785, 1.15, -0.15);
  add(new THREE.BoxGeometry(1.8, 0.16, 0.12), trim, 0, 0.36, 2.2);
  add(new THREE.BoxGeometry(1.8, 0.16, 0.12), trim, 0, 0.36, -2.2);
  for (const sx of [-0.62, 0.62]) { add(new THREE.BoxGeometry(0.38, 0.16, 0.04), headM, sx, 0.74, 2.18); add(new THREE.BoxGeometry(0.36, 0.14, 0.04), tailM, sx, 0.78, -2.18); }
  const wg = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14); wg.rotateZ(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(0.17, 0.17, 0.21, 10); rg.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.86, 1.38], [0.86, 1.38], [-0.86, -1.38], [0.86, -1.38]]) {
    add(wg, trim, wx, 0.31, wz); add(rg, rimM, wx, 0.31, wz);
  }
  const c = Math.abs(Math.cos(ry)) > 0.7;
  if (c) addBox(x - 0.95, z - 2.25, x + 0.95, z + 2.25, 1.5); else addBox(x - 2.25, z - 0.95, x + 2.25, z + 0.95, 1.5);
  return g;
}

function textPlane(w, h, tex, x, y, z, ry = 0, { glow = true } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  m.position.set(x, y, z); m.rotation.y = ry; S().add(m); return m;
}

// Motel room furniture. side: which wall the beds' headboards touch.
function furnishRoom(kind, M, o) {
  const { bed, sheet, pillow, wood, tv, dark, tile } = M;
  if (o.axis === 'z') {
    // west-wing room: back wall x = xb (west), door wall x = xd (east). z0..z1 along the wing.
    const { xb, z0, z1, xd } = o; const zc = (z0 + z1) / 2;
    const beds = kind === 'single' ? [zc - 1.3] : [zc - 1.35, zc + 1.25];
    for (const bz of beds) {
      box(2.05, 0.26, 1.5, wood, xb + 1.12, 0.27, bz);                        // base
      box(2.0, 0.22, 1.46, sheet, xb + 1.12, 0.51, bz, { col: false });         // mattress / comforter
      box(0.06, 0.95, 1.56, wood, xb + 0.06, 0.48, bz, { col: false });         // headboard
      box(0.42, 0.12, 0.7, pillow, xb + 0.38, 0.67, bz, { col: false });
      box(0.5, 0.5, 0.45, wood, xb + 0.36, 0.25, bz + (bz < zc ? -0.98 : 0.98));  // nightstand
    }
    if (kind !== 'single') { const ns = beds[0] + 0.98; cyl(0.11, 0.13, 0.28, dark, xb + 0.36, 0.64, ns, 10); cyl(0.16, 0.2, 0.2, M.shade, xb + 0.36, 0.88, ns, 10); }
    // dresser + CRT TV against the door-side wall, clear of the door swing
    const dz = z0 + 0.55;
    box(0.5, 0.78, 1.5, wood, xd - 0.36, 0.39, dz);
    box(0.46, 0.42, 0.52, tv, xd - 0.36, 1.0, dz, { col: false });
    box(0.02, 0.32, 0.42, M.screen, xd - 0.12, 1.0, dz, { col: false, solid: false });
    // bathroom (back-left corner): partition
    const bx1 = xb + 2.3, bz1 = z1 - 2.1;
    wallZ(bz1, z1, bx1, 2.7, tile);
    wallX(xb, bx1 - 0.85, bz1, 2.7, tile);
    wallX(bx1 - 0.85, bx1, bz1, 2.7, tile, { y0: 2.1, col: false });
    box(0.04, 2.02, 0.78, wood, bx1 - 0.42, 1.01, bz1 - 0.03, { ry: 1.2, col: false }); // open bathroom door leaf
    box(0.72, 0.5, 1.6, M.porcelain, xb + 0.48, 0.25, z1 - 1.0);                 // tub
    box(0.42, 0.42, 0.62, M.porcelain, bx1 - 0.45, 0.21, z1 - 0.45);              // toilet
    box(0.45, 0.85, 0.8, wood, xb + 1.75, 0.42, z1 - 0.42);                       // vanity
  } else {
    // north-wing room: back wall z = zb (north), door wall z = zd (south). x0..x1 along the wing.
    const { zb, x0, x1, zd } = o; const xc = (x0 + x1) / 2;
    const beds = kind === 'single' ? [xc - 1.3] : [xc - 1.35, xc + 1.25];
    for (const bx of beds) {
      box(1.5, 0.26, 2.05, wood, bx, 0.27, zb + 1.12);
      box(1.46, 0.22, 2.0, sheet, bx, 0.51, zb + 1.12, { col: false });
      box(1.56, 0.95, 0.06, wood, bx, 0.48, zb + 0.06, { col: false });
      box(0.7, 0.12, 0.42, pillow, bx, 0.67, zb + 0.38, { col: false });
      box(0.45, 0.5, 0.5, wood, bx + (bx < xc ? -0.98 : 0.98), 0.25, zb + 0.36);
    }
    if (kind !== 'single') { const ns = beds[0] + 0.98; cyl(0.11, 0.13, 0.28, dark, ns, 0.64, zb + 0.36, 10); cyl(0.16, 0.2, 0.2, M.shade, ns, 0.88, zb + 0.36, 10); }
    const dx = x1 - 0.55;
    box(1.5, 0.78, 0.5, wood, dx, 0.39, zd - 0.36);
    box(0.52, 0.42, 0.46, tv, dx, 1.0, zd - 0.36, { col: false });
    box(0.42, 0.32, 0.02, M.screen, dx, 1.0, zd - 0.12, { col: false, solid: false });
    const bz1 = zb + 2.3, bx0 = x0; const bx1 = x0 + 2.1;
    wallX(bx0, bx1, bz1, 2.7, tile);
    wallZ(zb, bz1 - 0.85, bx1, 2.7, tile);
    wallZ(bz1 - 0.85, bz1, bx1, 2.7, tile, { y0: 2.1, col: false });
    box(0.78, 2.02, 0.04, wood, bx1 - 0.03, 1.01, bz1 - 0.42, { ry: 0.37, col: false });
    box(1.6, 0.5, 0.72, M.porcelain, x0 + 1.0, 0.25, zb + 0.48);
    box(0.62, 0.42, 0.42, M.porcelain, x0 + 0.45, 0.21, bz1 - 0.45);
    box(0.8, 0.85, 0.45, wood, x0 + 0.42, 0.42, zb + 1.75);
  }
}

export function buildMotelMap(q) {
  const low = q === 'low';
  const scene = S();
  scene.background = new THREE.Color(0x03040a);
  scene.fog = new THREE.FogExp2(0x05060c, 0.024);

  scene.add(new THREE.HemisphereLight(0x5e6f96, 0x0c0a08, low ? 0.17 : 0.14));
  const moon = new THREE.DirectionalLight(0x7f93bd, 0.3);
  moon.position.set(-12, 24, 16); scene.add(moon);

  // ---------- materials ----------
  const asphalt = pbr('rough_concrete', { rx: 14, ry: 10, color: 0x3a3b3e, rough: 0.95 });
  const walk = pbr('dirty_concrete', { rx: 8, ry: 3, color: 0x8a8780, rough: 0.9 });
  const stucco = pbr('concrete_wall_006', { rx: 6, ry: 1.2, color: 0xc9b79a, rough: 0.9 });
  const stuccoIn = pbr('concrete_wall_006', { rx: 2, ry: 1, color: 0xbdb09a, rough: 0.92 });
  const brick = pbr('dark_brick_wall', { rx: 6, ry: 0.6, color: 0x8a6a58, rough: 0.9 });
  const carpet = new THREE.MeshStandardMaterial({
    map: canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,230,200,' : '0,0,0,') + (0.05 + Math.random() * 0.08) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.strokeStyle = 'rgba(120,40,30,0.35)'; g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 16, h); g.stroke(); }
    }, [4, 4]), roughness: 0.97,
  });
  const tile = pbr('long_white_tiles', { rx: 1.5, ry: 1.5, color: 0xb9c2c4, rough: 0.4 });
  const bathFloor = pbr('worn_tile_floor', { rx: 2, ry: 2, color: 0xa9ada8, rough: 0.5 });
  const ceilM = new THREE.MeshStandardMaterial({ color: 0xbdb8ad, roughness: 0.95 });
  const roofM = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.9 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2f4a44, roughness: 0.6 });
  const post = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.7 });
  const wood = pbr('ph_walnut', { rx: 1, ry: 1, color: 0x6e4d31, rough: 0.7 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x8a2a22, roughness: 0.6, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.7 });
  const M = {
    bed: wood, wood, dark, tile,
    sheet: new THREE.MeshStandardMaterial({ color: 0x6d2f2a, roughness: 0.95 }),
    pillow: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95 }),
    tv: new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.55 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x1d2a36 }),
    shade: new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }),
    porcelain: new THREE.MeshStandardMaterial({ color: 0xd9dcda, roughness: 0.25 }),
  };
  const glassDark = new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.08, metalness: 0.5, envMapIntensity: 0.9 });
  const curtain = new THREE.MeshStandardMaterial({ color: 0x8c6f4a, roughness: 0.95 });
  const lineM = new THREE.MeshStandardMaterial({ color: 0xc9c2a0, roughness: 0.9 });

  // ---------- Ground: lot, street, courtyard ----------
  floor(-34, -30, 34, 40, asphalt, 0);
  // parking stall lines in courtyard (perpendicular to wings)
  for (let z = -4.2; z <= 10.4; z += 2.7) box(5.2, 0.012, 0.12, lineM, -6.2, 0.006, z, { col: false, solid: false });
  for (let x = -2.6; x <= 15.0; x += 2.7) box(0.12, 0.012, 5.2, lineM, x, 0.006, -2.0, { col: false, solid: false });
  // double yellow centre line on Route 66
  box(68, 0.012, 0.12, new THREE.MeshStandardMaterial({ color: 0xb89a2a, roughness: 0.9 }), 0, 0.006, 25.0, { col: false, solid: false });
  box(68, 0.012, 0.12, new THREE.MeshStandardMaterial({ color: 0xb89a2a, roughness: 0.9 }), 0, 0.006, 25.3, { col: false, solid: false });
  box(68, 0.14, 0.24, walk, 0, 0.07, 21.2, { col: false, solid: false }); // curb

  // boundary colliders
  addBox(-30, 32, 30, 33.5, 3); addBox(-30, -29, -28.5, 33, 3); addBox(28.5, -29, 30, 33, 3); addBox(-30, -30, 30, -28.5, 3);

  // ---------- Building shell ----------
  const H = 3.2, RH = 2.7;
  // West wing: x -17..-9, z -13..12   North wing: x -9..16, z -13..-5
  // walkway slabs in front of room doors
  floor(-9, -5, -7.3, 12.2, walk, 0.07);
  floor(-7.3, -5, 16, -3.3, walk, 0.07);
  box(1.7, 0.07, 17.2, walk, -8.15, 0.035, 3.6, { col: false, solid: false });
  box(23.3, 0.07, 1.7, walk, 4.35, 0.035, -4.15, { col: false, solid: false });
  // floors
  floor(-17, -13, -9, 12, carpet, 0.012);
  floor(-9, -13, 16, -5, carpet, 0.012);
  ceil(-17, -13, -9, 12, ceilM, RH);
  ceil(-9, -13, 16, -5, ceilM, RH);
  // flat roofs with parapet
  box(8.4, 0.22, 25.4, roofM, -13, H + 0.0, -0.5, { col: false });
  box(25.4, 0.22, 8.4, roofM, 3.5, H + 0.0, -9, { col: false });
  for (const [w, d, x, z] of [[8.5, 0.18, -13, 12.1], [8.5, 0.18, -13, -13.1], [0.18, 25.4, -17.1, -0.5], [0.18, 8.4, 16.1, -9], [25.4, 0.18, 3.5, -13.1]]) box(w, 0.42, d, stucco, x, H + 0.3, z, { col: false, solid: false });

  // outer walls (brick wainscot band at base)
  wallZ(-13, 12, -17, H, stucco);
  wallX(-17, -9, 12, H, stucco);
  wallX(-9, 16, -13, H, stucco);
  wallZ(-13, -5, 16, H, stucco);
  for (const [w, d, x, z] of [[0.06, 25, -17.13, -0.5], [8, 0.06, -13, 12.13], [25, 0.06, 3.5, -13.13], [0.06, 8, 16.13, -9]]) box(w, 0.95, d, brick, x, 0.475, z, { col: false, solid: false });

  const rooms = [];
  // ---- West wing rooms: 103 (z 6.4..12 office side? no) layout along z ----
  // office: z 6.6..12 ; 103: 0.8..6.6 ; 102: -5.0..0.8 ; 101: -13..-5.0
  const WPARTS = [6.6, 0.8, -5.0];
  for (const pz of WPARTS) wallX(-17, -9, pz, H, stuccoIn);
  wallX(-17, -9, 6.6, RH, stuccoIn, { col: false, solid: false });
  const westRooms = [
    { n: '101', z0: -13, z1: -5.0, locked: false, kind: 'double' },
    { n: '102', z0: -5.0, z1: 0.8, locked: true, kind: 'double' },
    { n: '103', z0: 0.8, z1: 6.6, locked: false, kind: 'single' },
  ];
  // courtyard-facing wall of west wing x = -9, with door + window per room, alcove for ice machine at z -0.0? place alcove in north wing
  const doorW = 0.95;
  const openZ = (zc, w) => [zc - w / 2, zc + w / 2];
  {
    // segments along z from -13 to 12 at x=-9
    const cuts = [];
    for (const r of westRooms) { r.dz = (r.z0 + r.z1) / 2 + 1.25; r.wz = (r.z0 + r.z1) / 2 - 1.25; }
    const officeDoorZ = 9.3, officeWinZ = 7.9;
    const feats = [];
    for (const r of westRooms) { feats.push({ a: r.dz - doorW / 2, b: r.dz + doorW / 2, type: 'door' }); feats.push({ a: r.wz - 0.85, b: r.wz + 0.85, type: 'win' }); }
    feats.push({ a: officeDoorZ - 0.55, b: officeDoorZ + 0.55, type: 'gdoor' });
    feats.push({ a: officeWinZ - 0.0, b: officeWinZ + 0.0, type: 'none' });
    feats.sort((p, q) => p.a - q.a);
    let cur = -13;
    for (const f of feats) {
      if (f.type === 'none') continue;
      wallZ(cur, f.a, -9, H, stucco);
      if (f.type === 'door' || f.type === 'gdoor') wallZ(f.a, f.b, -9, H, stucco, { y0: 2.16, col: false });
      if (f.type === 'win') { wallZ(f.a, f.b, -9, 0.95, stucco); wallZ(f.a, f.b, -9, H, stucco, { y0: 2.3, col: false }); box(0.04, 1.35, f.b - f.a, glassDark, -9, 1.625, (f.a + f.b) / 2, { col: false }); box(0.02, 1.3, 0.8, curtain, -9.11, 1.62, (f.a + f.b) / 2 + 0.42, { col: false, solid: false }); }
      cur = f.b;
    }
    wallZ(cur, 12, -9, H, stucco);
    // office front window on south? office faces courtyard; add window between door and partition
    new Door({ x: -9, z: officeDoorZ, axis: 'z', w: 1.1, locked: false, kind: 'wood', name: 'MOTEL OFFICE' });
    // office glass door look: glass panel inset
    for (const r of westRooms) {
      new Door({ x: -9, z: r.dz, axis: 'z', w: doorW, locked: r.locked, kind: 'wood', name: 'ROOM ' + r.n });
      furnishRoom(r.kind, M, { axis: 'z', xb: -17, xd: -9, z0: r.z0, z1: r.z1 });
      floor(-17, r.z1 - 2.1, -14.7, r.z1, bathFloor, 0.016);
      // room number plaque beside door
      const nt = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#1d2a26'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8dcc0'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.n, w / 2, h / 2 + 2); });
      textPlane(0.24, 0.24, nt, -8.88, 1.75, r.dz + 0.72, Math.PI / 2, { glow: false });
      rooms.push(r);
    }
  }
  // ---- North wing rooms ----
  wallZ(-13, -5, -9, H, stuccoIn, { col: false, solid: false }); // corner join inside (west wing east wall already closes)
  const northRooms = [
    { n: '104', x0: -9, x1: -2.8, locked: false, kind: 'double' },
    { n: '105', x0: -2.8, x1: 3.4, locked: true, kind: 'double' },
    { n: '106', x0: 3.4, x1: 9.6, locked: false, kind: 'single' },
    { n: '107', x0: 9.6, x1: 16, locked: true, kind: 'double' },
  ];
  for (const px of [-2.8, 3.4, 9.6]) wallZ(-13, -5, px, H, stuccoIn);
  {
    const feats = [];
    for (const r of northRooms) { r.dx = (r.x0 + r.x1) / 2 - 1.25; r.wx = (r.x0 + r.x1) / 2 + 1.25; feats.push({ a: r.dx - doorW / 2, b: r.dx + doorW / 2, type: 'door' }); feats.push({ a: r.wx - 0.85, b: r.wx + 0.85, type: 'win' }); }
    // ice / vending alcove recessed into room 104/105? Put it at the east end wall instead. keep simple.
    feats.sort((p, q) => p.a - q.a);
    let cur = -9;
    for (const f of feats) {
      wallX(cur, f.a, -5, H, stucco);
      if (f.type === 'door') wallX(f.a, f.b, -5, H, stucco, { y0: 2.16, col: false });
      if (f.type === 'win') { wallX(f.a, f.b, -5, 0.95, stucco); wallX(f.a, f.b, -5, H, stucco, { y0: 2.3, col: false }); box(f.b - f.a, 1.35, 0.04, glassDark, (f.a + f.b) / 2, 1.625, -5, { col: false }); box(0.8, 1.3, 0.02, curtain, (f.a + f.b) / 2 - 0.42, 1.62, -5.11, { col: false, solid: false }); }
      cur = f.b;
    }
    wallX(cur, 16, -5, H, stucco);
    for (const r of northRooms) {
      new Door({ x: r.dx, z: -5, axis: 'x', w: doorW, locked: r.locked, kind: 'wood', name: 'ROOM ' + r.n });
      furnishRoom(r.kind, M, { axis: 'x', zb: -13, zd: -5, x0: r.x0, x1: r.x1 });
      floor(r.x0, -13, r.x0 + 2.1, -10.7, bathFloor, 0.016);
      const nt = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#1d2a26'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8dcc0'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.n, w / 2, h / 2 + 2); });
      textPlane(0.24, 0.24, nt, r.dx - 0.72, 1.75, -4.88, 0, { glow: false });
    }
  }

  // ---------- Walkway canopies ----------
  box(2.3, 0.14, 17.4, trim, -7.95, 2.78, 3.3, { col: false });
  box(23.4, 0.14, 2.3, trim, 4.3, 2.78, -3.95, { col: false });
  for (const pz of [-4.6, 0.2, 5.0, 11.6]) { box(0.12, 2.72, 0.12, post, -7.0, 1.43, pz); addBox(-7.1, pz - 0.1, -6.9, pz + 0.1, 2.7); }
  for (const px of [-3.4, 2.4, 8.2, 15.6]) { box(0.12, 2.72, 0.12, post, px, 1.43, -3.55); addBox(px - 0.1, -3.65, px + 0.1, -3.45, 2.7); }
  // red railing? no, keep walkway open. Wall-mounted sconces beside each door
  const sconceM = new THREE.MeshBasicMaterial({ color: 0xffd7a0, toneMapped: false });
  for (const r of westRooms) box(0.12, 0.3, 0.16, sconceM, -8.84, 2.25, r.dz - 0.7, { col: false, solid: false });
  for (const r of northRooms) box(0.16, 0.3, 0.12, sconceM, r.dx + 0.7, 2.25, -4.84, { col: false, solid: false });

  // ---------- Ice machine + vending alcove (east end of north wing, facing courtyard) ----------
  {
    const ax0 = 16, ax1 = 19.2, az0 = -10.4, az1 = -5;
    wallX(ax0, ax1, az0, H, stucco); wallZ(az0, az1, ax1, H, stucco);
    box(3.4, 0.22, 5.6, roofM, 17.6, H + 0.0, -7.6, { col: false });
    floor(ax0, az0, ax1, az1, walk, 0.012);
    // ice machine
    const iceM = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.7 });
    box(1.15, 1.9, 0.85, iceM, 17.1, 0.95, az0 + 0.55);
    const iceT = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#1f5fa8'; g.fillRect(0, 0, w, h); g.fillStyle = '#eaf4ff'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ICE', w / 2, h / 2 + 2); });
    textPlane(0.8, 0.36, iceT, 17.1, 1.5, az0 + 0.99, 0);
    // vending machine
    box(1.0, 1.85, 0.8, new THREE.MeshStandardMaterial({ color: 0x8e1a1a, roughness: 0.45, metalness: 0.3 }), 18.55, 0.925, az0 + 0.52);
    const venT = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#101820'; g.fillRect(0, 0, w, h); const cs = ['#d33', '#3a3', '#dd3', '#39d', '#d83']; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { g.fillStyle = cs[(r + c) % 5]; g.fillRect(6 + c * 18, 8 + r * 26, 12, 18); } });
    textPlane(0.62, 1.2, venT, 18.55, 1.1, az0 + 0.93, 0);
    const alc = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#081018'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fe3ff'; g.font = 'bold 36px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ICE · VENDING', w / 2, h / 2 + 2); });
    textPlane(2.2, 0.5, alc, 17.6, 2.6, az1 + 0.02, 0);
    plight(0xbfe6ff, 3.2, 7, 17.6, 2.5, -7.4, 0.08, 4);
    model('metal_trash_can', { h: 0.8, x: 16.45, z: -5.7 });
    addBox(16.2, -5.95, 16.7, -5.45, 0.8);
  }

  // ---------- Motel office interior ----------
  {
    // front desk counter
    box(3.2, 1.08, 0.7, wood, -13.2, 0.54, 8.9);
    box(3.4, 0.06, 0.86, new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.4 }), -13.2, 1.11, 8.9, { col: false });
    // key board on back wall
    box(1.4, 0.9, 0.06, wood, -14.6, 1.7, 11.86, { col: false });
    box(0.6, 0.4, 0.4, dark, -12.2, 1.33, 8.9, { col: false });
    model('plastic_monobloc_chair_01', { h: 0.82, x: -13.4, z: 10.4, ry: Math.PI });
    box(0.9, 1.8, 0.45, dark, -16.6, 0.9, 7.2);
    const off = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#120a0a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff3a3a'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OFFICE', w / 2, h / 2 + 2); });
    textPlane(1.3, 0.34, off, -8.86, 2.55, 9.3, Math.PI / 2);
    plight(0xffe0b0, 4.0, 9, -13, 2.5, 9.3, 0, 5.5);
    box(0.5, 0.06, 0.5, sconceM, -13, 2.66, 9.3, { col: false, solid: false });
  }

  // ---------- Parked cars ----------
  buildCar(-5.6, -1.55, -Math.PI / 2, 0x5a1f1c);   // nose toward west wing
  buildCar(-5.6, 3.85, -Math.PI / 2 + 0.04, 0x8a8d90);
  buildCar(-5.6, 9.2, -Math.PI / 2 - 0.03, 0x1f2c44);
  buildCar(4.75, -1.6, Math.PI, 0x2d3a2a);          // nose toward north wing
  buildCar(10.15, -1.55, Math.PI + 0.03, 0x6b5a3a);

  // ---------- Neon pylon sign near the road ----------
  {
    const px = -12.6, pz = 17.6;
    box(0.5, 2.75, 0.5, dark, px, 1.375, pz); // pole stops under the sign cabinet so it never covers the faces
    const signTex = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#0b0d14'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ff3f8e'; g.lineWidth = 8; g.shadowColor = '#ff3f8e'; g.shadowBlur = 22; g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#3fe0ff'; g.shadowColor = '#3fe0ff'; g.font = 'bold 58px Arial'; g.textAlign = 'center';
      g.fillText('STAR', w / 2, 100); g.fillText('LIGHT', w / 2, 170);
      g.fillStyle = '#ffd23f'; g.shadowColor = '#ffd23f'; g.font = 'bold 40px Arial'; g.fillText('MOTEL', w / 2, 232);
      // star
      g.fillStyle = '#ff3f8e'; g.shadowColor = '#ff3f8e'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 18 : 42; g.lineTo(w / 2 + Math.cos(a) * r, 300 + Math.sin(a) * r); } g.closePath(); g.fill();
      g.fillStyle = '#ff5a4a'; g.shadowColor = '#ff5a4a'; g.font = 'bold 44px Arial'; g.fillText('VACANCY', w / 2, 400);
      g.fillStyle = '#cfd6e0'; g.shadowBlur = 4; g.font = 'bold 26px Arial'; g.fillText('412 ROUTE 66', w / 2, 465);
    });
    // pylon sign faces along the road (+/-X) so drivers on Route 66 and the courtyard entry read it
    box(0.3, 5.0, 3.0, dark, px, 5.2, pz, { col: false });
    // (a Y rotation of +/-90 deg shows the canvas mirrored from outside, so mirror the texture once to compensate)
    textPlane(2.9, 4.9, signTex, px + 0.16, 5.2, pz, Math.PI / 2);
    const signBack = canvasTex(256, 512, (g, w, h) => { g.translate(w, 0); g.scale(-1, 1); g.drawImage(signTex.image, 0, 0); });
    textPlane(2.9, 4.9, signTex, px - 0.16, 5.2, pz, -Math.PI / 2);
    plight(0xff5aa8, 5.0, 14, px + 1.8, 4.6, pz, 0.03, 7);
    plight(0x5ad8ff, 3.0, 12, px - 1.8, 4.6, pz, 0.02, 6);
    // low planter around sign base
    box(3.2, 0.4, 1.6, brick, px, 0.2, pz);
  }

  // ---------- Police SUV on the street apron ----------
  const suv = buildPoliceSUV(scene, { low });
  suv.position.set(6.2, 0, 17.6); suv.rotation.y = -2.32; G.cruiser = suv;
  addBox(4.4, 15.4, 8.0, 19.8, 2.0);

  // ---------- Lighting ----------
  plight(0xffc890, 3.6, 9, -7.9, 2.55, -3.0, 0, 5);
  plight(0xffc890, 3.6, 9, -7.9, 2.55, 4.0, 0.05, 5);
  plight(0xffc890, 3.6, 9, -7.9, 2.55, 9.8, 0, 5);
  plight(0xffc890, 3.6, 9, 1.0, 2.55, -4.1, 0, 5);
  plight(0xffc890, 3.6, 9, 7.5, 2.55, -4.1, 0.06, 5);
  plight(0xffc890, 3.6, 9, 13.8, 2.55, -4.1, 0, 5);
  plight(0x8fa8d8, 3.0, 18, -3.0, 5.0, 3.0, 0, 8); // moonlit courtyard fill
  // room lights (warm lamp)
  const roomL = [[-13.5, -9.0], [-13.5, -2.0], [-13.5, 3.6], [-6.0, -9.0], [0.3, -9.0], [6.5, -9.0], [12.8, -9.0]];
  for (const [x, z] of roomL) { plight(0xffc27a, 3.2, 7.5, x, 2.45, z, 0, 4.5); box(0.3, 0.05, 0.3, sconceM, x, 2.66, z, { col: false, solid: false }); }

  G.police = [plight(0xff1020, 0, 22, 6.2, 2.3, 17.6)];
  if (!low) G.police.push(plight(0x1040ff, 0, 22, 6.2, 2.3, 18.4));
  drivePoliceLights(G.police);
  G.police.forEach((l) => { l.position.y = 2.3; });

  G.soundSpots = [['buzz', [17.6, 2.4, -7.4], 0.12]];
  G.humSpots = [[[17.1, 1.0, -9.8], 60, 0.06]];
}

export function spawnMotelPeople() {
  const pick = (a) => a[Math.random() * a.length | 0];
  const models = ['survivor_worker_lo', 'survivor_commuter_lo'];
  const robbers = [
    [-3.2, 2.2, 1.2, 'courtyard'],
    [-11.0, 7.6, 1.6, 'office'],
    [-12.6, -8.2, 1.5, 'r101'],
    [-12.8, -1.4, 1.4, 'r102'],
    [-12.4, 3.2, 1.6, 'r103'],
    [-5.6, -8.2, -0.2, 'r104'],
    [6.8, -8.0, 0.1, 'r106'],
  ];
  for (const [x, z, yaw, room] of robbers) new Robber(pick(models), x, z, yaw, room);
  new Hostage('survivor_woman_lo', -15.6, 10.6, 2.6, 'kneel');
  new Hostage('survivor_commuter_lo', 1.6, -6.6, -0.4, 'handsup');
  new Hostage('survivor_woman_lo', 13.4, -6.6, 0.3, 'kneel');
}
