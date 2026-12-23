import * as THREE from 'three';
import { G, pbr, model, addBox } from './state.js';
import { Door } from './doors.js';
import { Robber, Hostage } from './suspects.js';
import { buildPoliceSUV, drivePoliceLights, contactShadow } from './vehicles.js';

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

const T = 0.2;
function wallX(x1, x2, z, h, mat, o = {}) {
  const w = x2 - x1; const y0 = o.y0 || 0;
  return box(w, h - y0, T, mat, (x1 + x2) / 2, y0 + (h - y0) / 2, z, o);
}
function wallZ(z1, z2, x, h, mat, o = {}) {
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

// Grounded parked sedan inside the attached garage
function buildGarageSedan(x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S().add(g);
  contactShadow(g, 2.0, 4.5, 0.012);
  const paint = new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.34, metalness: 0.55, envMapIntensity: 0.45 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.72, metalness: 0.15 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.12, metalness: 0.6, envMapIntensity: 0.9 });
  const wheelM = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.85 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.75 });
  const headM = new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.2, metalness: 0.2 });
  const tailM = new THREE.MeshStandardMaterial({ color: 0x6b1414, roughness: 0.3, metalness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 4.35), paint); body.position.set(0, 0.60, 0); body.receiveShadow = true; g.add(body); G.solids.push(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 1.35), paint); hood.position.set(0, 0.92, 1.32); g.add(hood);
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.95), paint); trunk.position.set(0, 0.92, -1.55); g.add(trunk);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.54, 2.05), paint); cab.position.set(0, 1.15, -0.15); g.add(cab); G.solids.push(cab);
  const windF = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.44, 0.06), glass); windF.position.set(0, 1.14, 0.86); windF.rotation.x = -0.35; g.add(windF);
  const windR = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.40, 0.06), glass); windR.position.set(0, 1.14, -1.16); windR.rotation.x = 0.32; g.add(windR);
  for (const sx of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 1.72), glass); sw.position.set(sx * 0.78, 1.15, -0.15); g.add(sw);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), headM); hl.position.set(sx * 0.62, 0.68, 2.18); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), tailM); tl.position.set(sx * 0.60, 0.72, -2.18); g.add(tl);
  }
  const bmpF = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.22, 0.14), trim); bmpF.position.set(0, 0.36, 2.16); g.add(bmpF);
  const bmpR = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.22, 0.14), trim); bmpR.position.set(0, 0.36, -2.16); g.add(bmpR);
  const wg = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14); wg.rotateZ(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(0.18, 0.18, 0.23, 10); rg.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.84, 1.32], [0.84, 1.32], [-0.84, -1.32], [0.84, -1.32]]) {
    const w = new THREE.Mesh(wg, wheelM); w.position.set(wx, 0.32, wz); g.add(w);
    const r = new THREE.Mesh(rg, rimM); r.position.set(wx, 0.32, wz); g.add(r);
  }
  addBox(x - 0.94, z - 2.24, x + 0.94, z + 2.24, 1.48);
}

export function buildHouseMap(q) {
  const low = q === 'low';
  const scene = S();
  scene.background = new THREE.Color(0x030508);
  scene.fog = new THREE.FogExp2(0x04060a, 0.032);

  scene.add(new THREE.HemisphereLight(0x889cb8, 0x12100d, low ? 0.16 : 0.13));
  const moon = new THREE.DirectionalLight(0x7c96b8, 0.38);
  moon.position.set(-14, 20, 18); scene.add(moon);

  // ---------- materials ----------
  const siding = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#5f6970'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, y, w, 3);
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y + 13, w, 3);
      }
    }, [6, 3]),
    roughness: 0.78, metalness: 0.04, envMapIntensity: 0.18
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#25272b'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 18) {
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + 15, w, 3);
        for (let x = (y % 36 ? 16 : 0); x < w; x += 32) { g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(x, y, 2, 15); }
      }
    }, [8, 4]),
    roughness: 0.9, metalness: 0.05
  });
  const grass = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#1b2618'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i++) {
        g.fillStyle = i % 3 ? 'rgba(42,60,34,0.35)' : 'rgba(14,20,12,0.4)';
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
    }, [14, 10]),
    roughness: 0.96, metalness: 0
  });
  const asphalt = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#1e2024'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2000; i++) {
        const v = 22 + Math.random() * 28 | 0; g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 2) + ')';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      g.fillStyle = 'rgba(215,175,60,0.55)'; g.fillRect(0, h * 0.48, w * 0.45, 5);
    }, [12, 2]),
    roughness: 0.92, metalness: 0.05
  });
  const woodFloor = pbr('ph_walnut', { rx: 6, ry: 4, color: 0xb89674, rough: 0.55 });
  const tileFloor = pbr('worn_tile_floor', { rx: 4, ry: 4, color: 0xcbc6bc, rough: 0.48 });
  const concFloor = pbr('dirty_concrete', { rx: 4, ry: 4, color: 0x86888a, rough: 0.85 });
  const drywall = pbr('concrete_wall_006', { rx: 3, ry: 1.5, color: 0xd0cbc0, rough: 0.86 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xc8c5bc, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.65 });
  const darkWood = pbr('ph_walnut', { rx: 1, ry: 1, color: 0x5c4330, rough: 0.62 });
  const fabric = new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.92 });
  const fabricBed = new THREE.MeshStandardMaterial({ color: 0x4b5868, roughness: 0.9 });
  const pillowM = new THREE.MeshStandardMaterial({ color: 0xd8d4ca, roughness: 0.88 });
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.45, metalness: 0.6 });
  const appliance = new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.32, metalness: 0.65 });
  const counterTop = new THREE.MeshStandardMaterial({ color: 0x343638, roughness: 0.35, metalness: 0.15 });
  const fenceWood = pbr('ph_walnut', { rx: 4, ry: 1, color: 0x62503e, rough: 0.9 });
  const glassWin = new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.12, metalness: 0.5, envMapIntensity: 0.8 });

  // ---------- Exterior Ground, Street, Driveway, Walkway ----------
  floor(-28, 19.2, 28, 32, asphalt, 0);
  floor(-28, 17.5, 28, 19.2, concFloor, 0.01);
  box(56, 0.14, 0.24, concFloor, 0, 0.07, 19.2, { col: false, solid: false });
  floor(-26, -18, 26, 17.5, grass, -0.01);
  floor(-1.2, 8.0, 1.2, 17.5, concFloor, 0.012);
  floor(5.2, 8.0, 11.2, 19.2, concFloor, 0.012);

  // Porch slab + roof + 4 posts (front entry z = 8..10.4, x = -3.8..3.8)
  box(7.6, 0.06, 2.4, concFloor, 0, 0.03, 9.2, { col: false, solid: false });
  box(7.8, 0.18, 2.6, roofMat, 0, 3.05, 9.3, { col: false });
  for (const px of [-3.6, -1.35, 1.35, 3.6]) {
    box(0.16, 2.95, 0.16, trimMat, px, 1.48, 10.25, { col: true });
  }
  box(2.1, 0.08, 0.10, trimMat, -2.48, 0.88, 10.25, { col: true });
  box(2.1, 0.08, 0.10, trimMat, 2.48, 0.88, 10.25, { col: true });

  // Address plaque "1428"
  const addrTex = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#181a1d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8d4c8'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#f2eee4'; g.font = 'bold 34px monospace'; g.textAlign = 'center'; g.fillText('1428', w / 2, 44);
  }, [1, 1]);
  box(0.46, 0.22, 0.04, new THREE.MeshStandardMaterial({ map: addrTex, roughness: 0.5 }), -1.15, 2.15, 8.13, { col: false, solid: false });

  // Perimeter wooden fence & boundaries
  const fH = 2.0;
  box(0.16, fH, 28, fenceWood, -14.5, fH / 2, 2.0);
  box(0.16, fH, 28, fenceWood, 14.5, fH / 2, 2.0);
  box(29, fH, 0.16, fenceWood, 0, fH / 2, -12.0);
  addBox(-26, 26.5, 26, 27.5, 3);
  addBox(-20, 16, -19, 28, 3); addBox(19, 16, 20, 28, 3);

  // Hedges, mailbox, distant dark neighboring silhouettes
  const hedgeM = new THREE.MeshStandardMaterial({ color: 0x1a2816, roughness: 0.96 });
  box(3.4, 0.85, 0.85, hedgeM, -6.4, 0.42, 8.65, { col: true });
  box(2.2, 0.85, 0.85, hedgeM, -9.8, 0.42, 8.65, { col: true });
  const nbrM = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9 });
  box(10, 4.2, 10, nbrM, -22, 2.1, 0, { col: false, solid: false });
  box(10, 4.2, 10, nbrM, 22, 2.1, 0, { col: false, solid: false });
  box(0.1, 1.1, 0.1, darkWood, 4.2, 0.55, 17.6, { col: false });
  box(0.22, 0.22, 0.48, metalDark, 4.2, 1.15, 17.6, { col: false });

  // Parked Police SUV on street apron
  const suv = buildPoliceSUV(scene, { low });
  suv.position.set(5.6, 0, 17.8); suv.rotation.y = -2.35; G.cruiser = suv;
  addBox(3.8, 15.6, 7.4, 20.0, 2.0);

  // ---------- House Floors & Ceilings (x = -11..11, z = -10..8, H = 3.0) ----------
  const H = 3.0;
  floor(-11, 1, 5, 8, woodFloor, 0.01);
  floor(-11, -10, -3.5, 1, woodFloor, 0.01);
  floor(-3.5, -10, -1.5, 1, woodFloor, 0.01);
  floor(-1.5, -10, 5, 1, tileFloor, 0.01);
  floor(5, -5, 11, 8, concFloor, 0.01);
  ceil(-11, -10, 5, 8, ceilMat, H);
  ceil(5, -5, 11, 8, ceilMat, H);

  // Pitched Gable Roof
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.18, 10.6), roofMat);
  roofL.position.set(0, 3.95, 3.5); roofL.rotation.x = 0.22; scene.add(roofL);
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.18, 10.6), roofMat);
  roofR.position.set(0, 3.95, -5.5); roofR.rotation.x = -0.22; scene.add(roofR);
  box(22.6, 0.24, 0.24, trimMat, 0, 3.04, 8.2, { col: false, solid: false });

  // ---------- Exterior Walls ----------
  wallX(-11, -0.5, 8, H, siding);
  wallX(-0.5, 0.5, 8, H, siding, { y0: 2.16, col: false });
  wallX(0.5, 5.5, 8, H, siding);
  wallX(5.5, 10.5, 8, H, siding, { y0: 2.35, col: false });
  wallX(10.5, 11.1, 8, H, siding);

  const garDoorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c8c6be'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 52) {
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, y, w, 4);
      for (let x = 12; x < w - 12; x += 60) {
        g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 2; g.strokeRect(x, y + 10, 48, 32);
      }
    }
    for (let x = 16; x < w - 16; x += 60) { g.fillStyle = '#25313e'; g.fillRect(x, 12, 42, 26); }
  }, [1, 1]);
  box(5.0, 2.35, 0.14, new THREE.MeshStandardMaterial({ map: garDoorTex, roughness: 0.65 }), 8.0, 1.175, 7.98, { col: true });

  for (const wx of [-7.5, -4.4, 2.8]) {
    box(1.8, 1.25, 0.08, glassWin, wx, 1.65, 8.09, { col: false, solid: false });
    box(1.94, 0.08, 0.12, trimMat, wx, 2.30, 8.10, { col: false, solid: false });
    box(1.94, 0.08, 0.12, trimMat, wx, 1.00, 8.10, { col: false, solid: false });
  }

  wallZ(-10, 8, -11, H, siding);
  wallX(-11, 1.52, -10, H, siding);
  wallX(1.52, 2.48, -10, H, siding, { y0: 2.16, col: false });
  wallX(2.48, 5.1, -10, H, siding);
  wallZ(-10, -5, 5, H, siding);
  wallX(5, 11, -5, H, siding);
  wallZ(-5, -3.68, 11, H, siding);
  wallZ(-3.68, -2.72, 11, H, siding, { y0: 2.16, col: false });
  wallZ(-2.72, 8, 11, H, siding);

  // ---------- Interior Partition Walls ----------
  wallX(-11, -5.98, 1, H, drywall);
  wallX(-5.98, -5.02, 1, H, drywall, { y0: 2.16, col: false });
  wallX(-5.02, -3.5, 1, H, drywall);
  wallX(-3.5, -1.5, 1, H, drywall, { y0: 2.35, col: false });
  wallX(-1.5, 0.5, 1, H, drywall);
  wallX(0.5, 2.8, 1, H, drywall, { y0: 2.35, col: false });
  wallX(2.8, 5, 1, H, drywall);

  wallZ(-10, -6.48, -3.5, H, drywall);
  wallZ(-6.48, -5.52, -3.5, H, drywall, { y0: 2.16, col: false });
  wallZ(-5.52, 1, -3.5, H, drywall);
  wallX(-11, -3.5, -3, H, drywall);

  wallZ(-10, -7.98, -1.5, H, drywall);
  wallZ(-7.98, -7.02, -1.5, H, drywall, { y0: 2.16, col: false });
  wallZ(-7.02, -5, -1.5, H, drywall);
  wallX(-1.5, 5, -5, H, drywall);

  wallZ(-5, -2.48, 5, H, drywall);
  wallZ(-2.48, -1.52, 5, H, drywall, { y0: 2.16, col: false });
  wallZ(-1.52, 8, 5, H, drywall);

  // ---------- Doors ----------
  new Door({ x: 0, z: 8, axis: 'x', w: 1.0, locked: false, kind: 'wood', name: 'FRONT DOOR' });
  new Door({ x: -5.5, z: 1, axis: 'x', w: 0.95, locked: false, kind: 'wood', name: 'STUDY DOOR' });
  new Door({ x: -3.5, z: -6.0, axis: 'z', w: 0.95, locked: true, kind: 'wood', name: 'MASTER BEDROOM' });
  new Door({ x: -1.5, z: -7.5, axis: 'z', w: 0.95, locked: false, kind: 'wood', name: 'UTILITY ROOM' });
  new Door({ x: 5, z: -2.0, axis: 'z', w: 0.95, locked: false, kind: 'metal', name: 'GARAGE ACCESS' });
  new Door({ x: 11, z: -3.2, axis: 'z', w: 0.95, locked: true, kind: 'metal', name: 'SIDE ENTRY' });
  new Door({ x: 2.0, z: -10, axis: 'x', w: 0.95, locked: true, kind: 'metal', name: 'REAR EXIT' });

  // ---------- Interior Furniture & Tactical Cover ----------
  floor(-9.2, 2.5, -4.6, 6.2, new THREE.MeshStandardMaterial({ color: 0x3a322c, roughness: 0.95 }), 0.018);
  box(0.9, 0.44, 2.4, fabric, -7.2, 0.22, 4.4);
  box(0.24, 0.56, 2.4, fabric, -6.85, 0.62, 4.4, { col: false });
  box(0.9, 0.28, 0.22, fabric, -7.2, 0.56, 3.3, { col: false });
  box(0.9, 0.28, 0.22, fabric, -7.2, 0.56, 5.5, { col: false });
  box(0.7, 0.42, 1.35, darkWood, -8.55, 0.21, 4.4);
  box(0.55, 0.58, 2.1, darkWood, -10.55, 0.29, 4.4);
  box(0.08, 0.85, 1.48, metalDark, -10.75, 1.05, 4.4, { col: false });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.76), new THREE.MeshBasicMaterial({ color: 0x203548 }));
  tvScreen.rotation.y = Math.PI / 2; tvScreen.position.set(-10.70, 1.05, 4.4); scene.add(tvScreen);
  G.monitor = tvScreen.material;
  box(0.45, 2.1, 1.4, darkWood, -10.6, 1.05, 7.1);
  box(0.45, 0.82, 1.6, darkWood, 4.55, 0.41, 4.8);
  model('cardboard_box_01', { h: 0.45, x: 3.6, z: 6.9, ry: 0.3 });

  // Kitchen & Dining
  box(1.9, 0.92, 0.95, darkWood, 1.6, 0.46, -1.8);
  box(2.0, 0.06, 1.05, counterTop, 1.6, 0.95, -1.8, { col: false });
  box(0.75, 0.90, 3.2, darkWood, 4.5, 0.45, -3.2);
  box(0.80, 0.06, 3.25, counterTop, 4.5, 0.93, -3.2, { col: false });
  box(0.82, 1.92, 0.92, appliance, 4.45, 0.96, -0.35);
  box(0.38, 0.75, 3.0, darkWood, 4.7, 2.15, -3.2, { col: false });
  box(1.5, 0.07, 0.95, darkWood, 0.2, 0.76, -3.85);
  for (const [lx, lz] of [[-0.48, -3.45], [0.88, -3.45], [-0.48, -4.25], [0.88, -4.25]]) {
    box(0.07, 0.75, 0.07, darkWood, lx, 0.375, lz, { col: false });
  }
  addBox(-0.55, -4.32, 0.95, -3.38, 0.8);
  model('plastic_monobloc_chair_01', { h: 0.82, x: 0.2, z: -3.05, ry: Math.PI });
  model('metal_trash_can', { h: 0.65, x: 4.35, z: -4.55 });

  // Study / Den
  box(1.6, 0.76, 0.80, darkWood, -8.8, 0.38, -2.2);
  box(0.45, 0.34, 0.06, metalDark, -8.8, 0.96, -2.4, { col: false });
  box(0.55, 1.35, 0.60, metalDark, -10.5, 0.675, -0.4);
  box(0.42, 2.0, 1.6, darkWood, -10.6, 1.0, -1.7);
  model('cardboard_box_01', { h: 0.5, x: -4.6, z: -2.3, ry: 0.2 });

  // Master Bedroom
  box(2.1, 0.52, 1.85, darkWood, -8.6, 0.26, -7.6);
  box(2.0, 0.22, 1.76, fabricBed, -8.6, 0.56, -7.6, { col: false });
  box(0.14, 1.22, 1.9, darkWood, -9.68, 0.61, -7.6, { col: false });
  box(0.38, 0.14, 0.62, pillowM, -9.25, 0.72, -7.15, { col: false });
  box(0.38, 0.14, 0.62, pillowM, -9.25, 0.72, -8.05, { col: false });
  box(0.5, 0.55, 0.5, darkWood, -9.35, 0.275, -6.25);
  box(0.5, 0.55, 0.5, darkWood, -9.35, 0.275, -8.95);
  box(1.5, 0.95, 0.55, darkWood, -5.2, 0.475, -9.55);

  // Utility Room
  box(0.75, 0.95, 0.72, appliance, 4.45, 0.475, -6.2);
  box(0.75, 0.95, 0.72, appliance, 4.45, 0.475, -7.1);
  model('power_box_01', { h: 0.7, x: 4.82, y: 1.35, z: -8.6, ry: -Math.PI / 2 });
  model('plastic_crate_03', { h: 0.42, x: -0.6, z: -9.3, ry: 0.15 });
  model('cardboard_box_01', { h: 0.5, x: -0.5, z: -5.8, ry: -0.2 });

  // Attached Garage
  buildGarageSedan(8.0, 2.4, Math.PI);
  box(0.75, 0.92, 2.6, darkWood, 10.45, 0.46, 2.2);
  model('metal_toolbox', { h: 0.34, x: 10.35, y: 0.92, z: 1.8, ry: -Math.PI / 2 });
  model('korean_fire_extinguisher_01', { h: 0.6, x: 5.45, z: 6.8 });
  box(2.2, 1.9, 0.55, metalDark, 7.6, 0.95, -4.55);
  model('plastic_crate_03', { h: 0.45, x: 5.8, z: -4.2, ry: 0.25 });
  model('cardboard_box_01', { h: 0.55, x: 6.2, z: 6.6, ry: 0.1 });

  // ---------- Lighting (6 lean interior/porch lights + cruiser strobe) ----------
  const lampM = new THREE.MeshBasicMaterial({ color: 0xffe4b8, toneMapped: false });
  const tubeM = new THREE.MeshBasicMaterial({ color: 0xdff0ff, toneMapped: false });
  const addDome = (x, y, z, m = lampM) => {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.08, 12), m);
    f.position.set(x, y, z); scene.add(f);
  };
  addDome(0, 2.88, 9.0, lampM);
  addDome(-4.2, 2.94, 4.5, lampM);
  addDome(1.8, 2.94, -1.8, tubeM);
  addDome(-2.5, 2.94, -5.0, lampM);
  addDome(-7.2, 2.94, -6.5, lampM);
  const garTube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.6), tubeM);
  garTube.position.set(8.0, 2.94, 1.5); scene.add(garTube);

  plight(0xffcf88, 4.8, 12, 0, 2.65, 9.0, 0, 6);
  plight(0xffe2b8, 4.5, 12, -4.2, 2.75, 4.5, 0, 7);
  plight(0xeef4ff, 4.5, 11, 1.8, 2.75, -1.8, 0, 6.5);
  plight(0xffdfaa, 3.4, 9, -2.5, 2.75, -5.0, 0.04, 5);
  plight(0xffd8a0, 3.4, 9.5, -7.2, 2.75, -6.5, 0, 5.5);
  plight(0xd8ecff, 4.2, 12, 8.0, 2.75, 1.5, 0.06, 7);

  G.police = [plight(0xff1020, 0, 22, 5.6, 2.3, 17.8)];
  if (!low) G.police.push(plight(0x1040ff, 0, 22, 5.6, 2.3, 18.6));
  drivePoliceLights(G.police);
  G.police.forEach((l) => { l.position.y = 2.3; });

  G.soundSpots = [['buzz', [8.0, 2.8, 1.5], 0.08]];
  G.humSpots = [[[4.4, 1.0, -0.35], 60, 0.04]];
}

export function spawnHousePeople() {
  const pick = (a) => a[Math.random() * a.length | 0];
  const models = ['survivor_worker_lo', 'survivor_commuter_lo'];
  const robbers = [
    [-5.2, 3.2, 0.5, 'living'],
    [2.6, -2.8, -0.4, 'kitchen'],
    [-7.0, -1.2, 1.1, 'study'],
    [-2.5, -8.4, 0.0, 'hall'],
    [-6.0, -7.4, 1.5, 'bedroom'],
    [9.4, -2.6, -1.2, 'garage'],
  ];
  for (const [x, z, yaw, room] of robbers) {
    new Robber(pick(models), x, z, yaw, room);
  }
  new Hostage('survivor_woman_lo', -9.2, 6.4, 2.2, 'kneel');
  new Hostage('survivor_commuter_lo', -9.6, -4.4, 1.4, 'handsup');
}
