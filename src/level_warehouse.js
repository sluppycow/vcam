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

const T = 0.24;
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
  const l = new THREE.PointLight(color, inten, dist, 1.45);
  l.position.set(x, y, z); S().add(l); l.userData.base = inten;
  if (flick) G.flick.push({ l, f: flick, t: 0, off: false });
  if (lit) G.lit.push({ x, z, r: lit, on: () => l.intensity > l.userData.base * 0.3 });
  return l;
}

// Industrial steel pallet rack with stocked cargo pallets (awesome silhouettes in B&W Edge!)
function buildPalletRack(x, zc, len, { uprightM, beamM, crateM, wrapM, palletM }) {
  const g = new THREE.Group(); S().add(g);
  const w = 1.15, h = 3.85;
  const posts = [-len / 2, 0, len / 2];
  for (const dz of posts) {
    for (const sx of [-w / 2, w / 2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), uprightM);
      p.position.set(x + sx, h / 2, zc + dz); g.add(p);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.05), uprightM);
    brace.position.set(x, 1.4, zc + dz); g.add(brace);
  }
  const levels = [0.06, 1.38, 2.68];
  for (const ly of levels) {
    for (const sx of [-w / 2, w / 2]) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, len), beamM);
      bm.position.set(x + sx, ly, zc); g.add(bm);
    }
  }
  // Cargo pallets on each bay & shelf level
  const bays = [-len / 4, len / 4];
  for (let li = 0; li < levels.length; li++) {
    for (let bi = 0; bi < bays.length; bi++) {
      if (li === 2 && bi === 1 && x > 0) continue; // natural variation
      const pz = zc + bays[bi];
      const py = levels[li] + 0.06;
      const pal = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 1.45), palletM);
      pal.position.set(x, py, pz); g.add(pal);
      const ch = li === 0 ? 0.92 : (li === 1 ? 0.88 : 0.78);
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.96, ch, 1.30), (li + bi) % 2 ? crateM : wrapM);
      cargo.position.set(x, py + 0.06 + ch / 2, pz); cargo.receiveShadow = true; g.add(cargo);
      G.solids.push(cargo);
    }
  }
  addBox(x - w / 2 - 0.04, zc - len / 2 - 0.04, x + w / 2 + 0.04, zc + len / 2 + 0.04, h);
}

// Grounded industrial forklift in main lane
function buildForklift(x, z, ry) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S().add(g);
  contactShadow(g, 1.6, 2.8, 0.012);
  const yel = new THREE.MeshStandardMaterial({ color: 0xc98f1a, roughness: 0.52, metalness: 0.25 });
  const blk = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.7, metalness: 0.45 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x70757c, roughness: 0.35, metalness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 1.95), yel); body.position.set(0, 0.56, -0.15); g.add(body); G.solids.push(body);
  const cwt = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.62, 0.42), blk); cwt.position.set(0, 0.58, -1.05); g.add(cwt);
  // Overhead ROPS cage
  for (const [px, pz] of [[-0.52, 0.35], [0.52, 0.35], [-0.52, -0.78], [0.52, -0.78]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.07), blk); post.position.set(px, 1.48, pz); g.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 1.22), blk); roof.position.set(0, 2.10, -0.22); g.add(roof);
  // Mast & forks
  for (const sx of [-0.36, 0.36]) {
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.35, 0.12), blk); mast.position.set(sx, 1.25, 0.92); g.add(mast);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1.05), steel); fork.position.set(sx * 0.85, 0.12, 1.42); g.add(fork);
  }
  // Wheels
  const wg = new THREE.CylinderGeometry(0.28, 0.28, 0.20, 12); wg.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.60, 0.55], [0.60, 0.55], [-0.56, -0.82], [0.56, -0.82]]) {
    const w = new THREE.Mesh(wg, blk); w.position.set(wx, 0.28, wz); g.add(w);
  }
  addBox(x - 0.85, z - 1.35, x + 0.85, z + 1.35, 2.1);
}

export function buildWarehouseMap(q) {
  const low = q === 'low';
  const scene = S();
  scene.background = new THREE.Color(0x020305);
  scene.fog = new THREE.FogExp2(0x030508, 0.028);

  scene.add(new THREE.HemisphereLight(0x7c92ac, 0x0e0c0a, low ? 0.16 : 0.13));
  const moon = new THREE.DirectionalLight(0x889cb8, 0.36);
  moon.position.set(10, 22, 18); scene.add(moon);

  // ---------- materials ----------
  const corrug = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#474f58'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, 0, 4, h);
        g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(x + 10, 0, 5, h);
      }
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, h - 18, w, 18);
    }, [8, 2]),
    roughness: 0.62, metalness: 0.48, envMapIntensity: 0.28
  });
  const concWall = pbr('concrete_wall_006', { rx: 4, ry: 2, color: 0x8e9092, rough: 0.88 });
  const floorConc = pbr('dirty_concrete', { rx: 10, ry: 10, color: 0x747678, rough: 0.82 });
  const yardConc = pbr('rough_concrete', { rx: 12, ry: 8, color: 0x56585c, rough: 0.92 });
  const steelDark = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.48, metalness: 0.72 });
  const rackBlue = new THREE.MeshStandardMaterial({ color: 0x28475c, roughness: 0.55, metalness: 0.65 });
  const rackOrange = new THREE.MeshStandardMaterial({ color: 0xb8561e, roughness: 0.52, metalness: 0.45 });
  const palletWood = pbr('ph_walnut', { rx: 2, ry: 2, color: 0x9b7e58, rough: 0.9 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x7d6546, roughness: 0.86 });
  const wrapMat = new THREE.MeshStandardMaterial({ color: 0x9ea5aa, roughness: 0.45, metalness: 0.08 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xc9961c, roughness: 0.65 });
  const officeWall = pbr('concrete_wall_006', { rx: 2, ry: 1.5, color: 0xb4b6b8, rough: 0.85 });
  const officeGlass = new THREE.MeshStandardMaterial({ color: 0x9ec4d8, transparent: true, opacity: 0.22, roughness: 0.1, metalness: 0.5, depthWrite: false });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.85, metalness: 0.3 });

  // ---------- Exterior Loading Apron & Street (z = 8..32) ----------
  floor(-28, 8, 28, 32, yardConc, 0);
  // Yellow painted dock lanes on apron
  for (const lx of [-2.4, 2.4, 5.3, 10.1]) {
    box(0.14, 0.02, 7.5, hazardMat, lx, 0.01, 11.8, { col: false, solid: false });
  }
  // Yellow safety bollards flanking bays
  for (const bx of [-2.5, 2.5, 5.2, 10.2]) {
    const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 10), hazardMat);
    bol.position.set(bx, 0.525, 8.45); scene.add(bol);
    addBox(bx - 0.15, 8.3, bx + 0.15, 8.6, 1.05);
  }
  // Concrete jersey barriers & perimeter fence
  for (const [bx, bz] of [[-12.5, 14.5], [-9.2, 14.5], [12.5, 14.5]]) {
    box(2.6, 0.88, 0.62, concWall, bx, 0.44, bz);
  }
  box(0.14, 2.8, 24, steelDark, -18.5, 1.4, 14, { col: true });
  box(0.14, 2.8, 24, steelDark, 18.5, 1.4, 14, { col: true });
  addBox(-26, 26.5, 26, 27.5, 3);

  // Exterior stacked pallets & drums near west side of apron
  model('wooden_crate_01', { h: 0.9, x: -11.2, z: 9.4, ry: 0.2 });
  model('plastic_crate_03', { h: 0.5, x: -12.4, z: 9.1, ry: -0.3 });

  // Parked Police SUV on loading apron
  const suv = buildPoliceSUV(scene, { low });
  suv.position.set(6.2, 0, 17.6); suv.rotation.y = -2.32; G.cruiser = suv;
  addBox(4.4, 15.4, 8.0, 19.8, 2.0);

  // ---------- Warehouse Shell (x = -15..15, z = -16..8, H = 5.4) ----------
  const H = 5.4;
  floor(-15, -16, 15, 8, floorConc, 0.01);
  ceil(-15, -16, 15, 8, ceilMat, H);

  // Overhead steel roof trusses & I-beam columns (great structural depth!)
  for (const tz of [4, -1, -6, -12]) {
    box(30, 0.26, 0.18, steelDark, 0, 4.95, tz, { col: false, solid: false });
    box(30, 0.14, 0.14, steelDark, 0, 4.45, tz, { col: false, solid: false });
    for (let tx = -12; tx <= 12; tx += 4) {
      box(0.12, 0.52, 0.12, steelDark, tx, 4.70, tz, { col: false, solid: false });
    }
  }
  for (const cx of [-14.7, 14.7]) {
    for (const cz of [4, -1, -6, -12]) {
      box(0.32, H, 0.32, steelDark, cx, H / 2, cz, { col: false });
    }
  }

  // Front facade (z = 8):
  // x = -15..-8 | MAN DOOR (-7.5, w=1.0) | x = -7..-2.2 | BAY 01 OPEN (-2.2..2.2, raised to y=2.45) | x = 2.2..5.5 | BAY 02 CLOSED (5.5..9.9) | x = 9.9..15
  wallX(-15, -8.0, 8, H, corrug);
  wallX(-8.0, -7.0, 8, H, corrug, { y0: 2.16, col: false });
  wallX(-7.0, -2.2, 8, H, corrug);
  wallX(-2.2, 2.2, 8, H, corrug, { y0: 3.4, col: false }); // header over Bay 01
  // Partially raised corrugated roll-up shutter on Bay 01 (y = 2.45..3.45 so player walks straight in!)
  box(4.4, 1.0, 0.16, pbr('painted_metal_shutter', { rx: 2, ry: 1, color: 0x7a8088, metal: 0.55 }), 0, 2.95, 7.92, { col: false });
  wallX(2.2, 5.5, 8, H, corrug);
  wallX(5.5, 9.9, 8, H, corrug, { y0: 3.4, col: false });
  // Closed roll-up shutter on Bay 02
  box(4.4, 3.4, 0.16, pbr('painted_metal_shutter', { rx: 2, ry: 2, color: 0x626870, metal: 0.55 }), 7.7, 1.7, 7.92, { col: true });
  wallX(9.9, 15.0, 8, H, corrug);

  // Exterior warehouse sign "UNIT B · 890 INDUSTRIAL WAY"
  const signTex = canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = '#181c22'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d4a024'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#f0efe8'; g.font = 'bold 34px monospace'; g.textAlign = 'center';
    g.fillText('UNIT B · 890 INDUSTRIAL WAY', w / 2, 46);
    g.fillStyle = '#d4a024'; g.font = 'bold 20px monospace';
    g.fillText('FREIGHT & LOGISTICS · LOADING BAYS 01-02', w / 2, 76);
  }, [1, 1]);
  box(7.2, 1.15, 0.12, new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }), 0, 4.45, 8.18, { col: false, solid: false });

  // Outer perimeter walls
  wallZ(-16, 8, -15, H, corrug);
  wallZ(-16, 8, 15, H, corrug);
  wallX(-15, 15, -16, H, corrug);
  // Concrete lower wainscot trim along exterior base
  box(30.2, 0.9, 0.28, concWall, 0, 0.45, -16.02, { col: false, solid: false });

  // ---------- Shipping & Foreman's Office (x = -15..-8.5, z = -4..5, ceil = 3.1) ----------
  const OH = 3.1;
  ceil(-15, -4, -8.5, 5, officeWall, OH);
  wallX(-15, -8.5, 5, OH, officeWall);
  wallX(-15, -8.5, -4, OH, officeWall);
  // East wall of office (x = -8.5, z = -4..5): door at z = 3.2 (w = 0.95) + observation glass window z = -2.8..1.8
  wallZ(-4, -2.8, -8.5, OH, officeWall);
  wallZ(-2.8, 1.8, -8.5, 1.1, officeWall); // waist-high kneewall under window
  wallZ(-2.8, 1.8, -8.5, OH, officeWall, { y0: 2.35, col: false }); // header over window
  box(0.05, 1.25, 4.6, officeGlass, -8.5, 1.72, -0.5, { col: false, solid: false }); // transparent observation glass!
  wallZ(1.8, 2.72, -8.5, OH, officeWall);
  wallZ(2.72, 3.68, -8.5, OH, officeWall, { y0: 2.16, col: false });
  wallZ(3.68, 5.0, -8.5, OH, officeWall);

  // Office furniture
  box(0.85, 0.78, 2.0, pbr('ph_walnut', { color: 0x5c4632 }), -11.6, 0.39, -0.8);
  box(0.08, 0.36, 0.62, steelDark, -11.3, 0.96, -0.8, { col: false });
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.30), new THREE.MeshBasicMaterial({ color: 0x356888 }));
  mon.rotation.y = Math.PI / 2; mon.position.set(-11.25, 0.96, -0.8); scene.add(mon); G.monitor = mon.material;
  box(0.55, 1.35, 0.55, steelDark, -14.4, 0.675, 3.8);
  box(0.55, 1.35, 0.55, steelDark, -14.4, 0.675, 3.1);
  model('plastic_monobloc_chair_01', { h: 0.82, x: -12.3, z: -0.8, ry: Math.PI / 2 });
  model('fire_alarm', { h: 0.25, x: -8.35, y: 1.4, z: 4.3, ry: Math.PI / 2 });

  // ---------- Back Packaging / Stash Room (x = -15..3, z = -16..-9) & East Storage Bay (x = 3..15, z = -16..-9) ----------
  // Partition wall at z = -9
  wallX(-15, -5.0, -9, H, concWall);
  wallX(-5.0, -4.0, -9, H, concWall, { y0: 2.16, col: false }); // Packaging Room door at x = -4.5
  wallX(-4.0, 8.5, -9, H, concWall);
  wallX(8.5, 9.5, -9, H, concWall, { y0: 2.16, col: false }); // Storage Bay door at x = 9.0
  wallX(9.5, 15.0, -9, H, concWall);

  // Dividing wall between Packaging Room and East Storage Bay (x = 3, z = -16..-9)
  wallZ(-16, -12.98, 3, H, concWall);
  wallZ(-12.98, -12.02, 3, H, concWall, { y0: 2.16, col: false }); // Bay Connector door at z = -12.5
  wallZ(-12.02, -9, 3, H, concWall);

  // Packaging Room ceiling & tables (stash room)
  ceil(-15, -16, 3, -9, officeWall, 3.5);
  box(4.2, 0.88, 1.0, steelDark, -7.8, 0.44, -12.4); // packaging table 1
  box(3.4, 0.88, 1.0, steelDark, -2.5, 0.44, -14.8); // packaging table 2
  // Wrapped contraband bricks & duffle bags on table
  const brickM = new THREE.MeshStandardMaterial({ color: 0xc8c2b0, roughness: 0.72 });
  for (let i = 0; i < 6; i++) {
    box(0.28, 0.12, 0.18, brickM, -9.2 + i * 0.42, 0.94, -12.35, { col: false, solid: false, ry: (i % 2) * 0.15 });
  }
  model('power_box_01', { h: 0.75, x: -14.75, y: 1.4, z: -11.5, ry: Math.PI / 2 });
  model('metal_trash_can', { h: 0.7, x: -13.8, z: -14.8 });
  model('cardboard_box_01', { h: 0.55, x: -11.5, z: -14.9, ry: 0.25 });

  // East Storage Bay crates & drums
  box(1.5, 1.35, 1.5, crateMat, 6.4, 0.675, -14.2);
  box(1.2, 1.15, 1.2, crateMat, 12.6, 0.575, -11.6);
  model('wooden_crate_01', { h: 0.95, x: 13.0, z: -14.2, ry: 0.1 });

  // ---------- Doors ----------
  new Door({ x: -7.5, z: 8, axis: 'x', w: 1.0, locked: false, kind: 'metal', name: 'ENTRY DOOR' });
  new Door({ x: -8.5, z: 3.2, axis: 'z', w: 0.95, locked: false, kind: 'metal', name: 'SHIPPING OFFICE' });
  new Door({ x: -4.5, z: -9, axis: 'x', w: 1.0, locked: true, kind: 'metal', name: 'PACKAGING ROOM' });
  new Door({ x: 9.0, z: -9, axis: 'x', w: 1.0, locked: false, kind: 'metal', name: 'STORAGE BAY' });
  new Door({ x: 3.0, z: -12.5, axis: 'z', w: 0.95, locked: false, kind: 'metal', name: 'BAY CONNECTOR' });

  // ---------- Main Warehouse Floor Racks, Forklift, Crates & Drums ----------
  const rackMats = { uprightM: rackBlue, beamM: rackOrange, crateM: crateMat, wrapM: wrapMat, palletM: palletWood };
  buildPalletRack(-5.2, 0.8, 5.2, rackMats);
  buildPalletRack(1.4, -2.2, 5.2, rackMats);
  buildPalletRack(8.4, 1.8, 4.8, rackMats);
  buildPalletRack(8.4, -4.4, 4.4, rackMats);

  buildForklift(4.6, 3.6, -2.6);

  // Mid-floor crate cover & 55-gallon steel drums
  box(1.25, 0.98, 1.25, crateMat, -1.6, 0.49, 2.2);
  box(1.15, 0.88, 1.15, wrapMat, -1.5, 0.44, -5.6);
  const drumGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.92, 12);
  const drumBlue = new THREE.MeshStandardMaterial({ color: 0x244666, roughness: 0.45, metalness: 0.55 });
  const drumRust = new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.65, metalness: 0.45 });
  const drumSpots = [[4.2, -5.4, 0], [4.9, -5.1, 1], [4.5, -4.6, 0], [-6.8, -6.5, 1], [-6.2, -6.8, 0], [12.4, 4.8, 0], [12.8, 4.1, 1], [11.6, -13.6, 1]];
  for (const [dx, dz, k] of drumSpots) {
    const dm = new THREE.Mesh(drumGeo, k ? drumRust : drumBlue);
    dm.position.set(dx, 0.46, dz); scene.add(dm); G.solids.push(dm);
    addBox(dx - 0.32, dz - 0.32, dx + 0.32, dz + 0.32, 0.95);
  }
  model('korean_fire_extinguisher_01', { h: 0.6, x: -7.9, z: 7.4 });
  model('WetFloorSign_01', { h: 0.62, x: -3.2, z: 5.5, ry: 0.4 });

  // ---------- High-Bay Lighting (6 lean lights + cruiser strobe) ----------
  const sodiumM = new THREE.MeshBasicMaterial({ color: 0xffd699, toneMapped: false });
  const fluoroM = new THREE.MeshBasicMaterial({ color: 0xdaf0ff, toneMapped: false });
  const addHighBay = (x, y, z, m = sodiumM) => {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.24, 10), steelDark);
    h.position.set(x, y + 0.14, z); scene.add(h);
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), m);
    b.rotation.x = Math.PI / 2; b.position.set(x, y, z); scene.add(b);
  };
  addHighBay(-2.5, 4.85, 3.0, sodiumM);
  addHighBay(5.5, 4.85, -1.0, sodiumM);
  addHighBay(9.0, 4.85, -12.5, sodiumM);
  const offTube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.16), fluoroM);
  offTube.position.set(-11.8, 3.02, 0.5); scene.add(offTube);
  const pkgTube = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.18), fluoroM);
  pkgTube.position.set(-6.0, 3.42, -12.5); scene.add(pkgTube);

  plight(0xdce8ff, 8.5, 19, 0, 5.2, 12.2, 0, 10);
  plight(0xffd290, 8.0, 17, -2.5, 4.7, 3.0, 0, 10);
  plight(0xffd290, 8.0, 17, 5.5, 4.7, -1.0, 0.04, 10);
  plight(0xcce8ff, 3.8, 9.5, -11.8, 2.9, 0.5, 0, 6);
  plight(0xd8f0ff, 5.0, 13, -6.0, 3.2, -12.5, 0.05, 8);
  plight(0xffcc80, 6.5, 15, 9.0, 4.7, -12.5, 0, 9);

  G.police = [plight(0xff1020, 0, 22, 6.2, 2.3, 17.6)];
  if (!low) G.police.push(plight(0x1040ff, 0, 22, 6.2, 2.3, 18.4));
  drivePoliceLights(G.police);
  G.police.forEach((l) => { l.position.y = 2.3; });

  G.soundSpots = [['buzz', [-2.5, 4.6, 3.0], 0.12], ['buzz', [-6.0, 3.2, -12.5], 0.1]];
  G.humSpots = [[[-11.8, 2.5, 0.5], 60, 0.05]];
}

export function spawnWarehousePeople() {
  const pick = (a) => a[Math.random() * a.length | 0];
  const models = ['survivor_worker_lo', 'survivor_commuter_lo'];
  const robbers = [
    [-1.4, 3.6, 0.2, 'bay'],
    [-3.2, -3.5, -0.3, 'aisle_w'],
    [4.2, -0.8, -0.8, 'aisle_e'],
    [-11.8, 0.8, 1.5, 'office'],
    [11.4, 1.8, -1.6, 'east'],
    [-8.5, -13.6, 0.7, 'packaging'],
    [9.5, -13.0, -0.4, 'storage'],
  ];
  for (const [x, z, yaw, room] of robbers) {
    new Robber(pick(models), x, z, yaw, room);
  }
  new Hostage('survivor_commuter_lo', -13.2, -2.5, 0.8, 'kneel');
  new Hostage('survivor_woman_lo', -1.2, -13.6, -1.2, 'handsup');
}
