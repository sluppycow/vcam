// Custom tactical weapon builders (r26): MP5A3 9mm SMG & SR-25 7.62 Tactical DMR,
// plus shared model transform / finish helpers used by both FP viewmodels and Customize/Co-op previews.
import * as THREE from 'three';

const woodCache = new WeakMap();
export function blackFurniture(tex) {
  if (!tex || !tex.image) return tex;
  if (woodCache.has(tex)) return woodCache.get(tex);
  const im = tex.image;
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gg = a[i + 1], b = a[i + 2];
    if (r > gg * 1.18 && gg > b * 1.1 && r > 40) {
      const l = 0.3 * r + 0.59 * gg + 0.11 * b;
      const v = 16 + l * 0.16;
      a[i] = v; a[i + 1] = v; a[i + 2] = v * 1.06;
    }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = tex.colorSpace; t.flipY = tex.flipY;
  t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4;
  woodCache.set(tex, t);
  return t;
}

function makeMat(color, metalness, roughness, env = 0.65) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: env });
}

function picatinnyRail(len, mat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.005, len), mat);
  g.add(base);
  const n = Math.max(2, Math.floor(len / 0.01));
  const toothGeo = new THREE.BoxGeometry(0.021, 0.0035, 0.0048);
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(toothGeo, mat);
    t.position.set(0, 0.004, -len / 2 + 0.005 + i * 0.01);
    g.add(t);
  }
  return g;
}

function compactRedDot(steelMat) {
  const g = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.038), steelMat);
  mount.position.y = 0.008;
  g.add(mount);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.048, 18, 1, true), steelMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.028;
  g.add(body);
  const ringF = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0022, 8, 18), steelMat);
  ringF.position.set(0, 0.028, -0.024);
  g.add(ringF);
  const ringR = ringF.clone();
  ringR.position.z = 0.024;
  g.add(ringR);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 10), steelMat);
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0.017, 0.028, 0.003);
  g.add(knob);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 10), steelMat);
  turret.position.set(0, 0.045, 0.002);
  g.add(turret);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x1d3145, metalness: 0.9, roughness: 0.06,
    transparent: true, opacity: 0.24, envMapIntensity: 1.4, side: THREE.DoubleSide
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.014, 18), lensMat);
  lens.position.set(0, 0.028, -0.022);
  g.add(lens);
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.0011, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2412, toneMapped: false })
  );
  dot.position.set(0, 0.028, 0.0);
  g.add(dot);
  return g;
}

function tacticalLpvo(steelMat) {
  const g = new THREE.Group();
  // Cantilever dual-ring mount
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.009, 0.095), steelMat);
  base.position.set(0, 0.005, -0.005);
  g.add(base);
  for (const rz of [-0.042, 0.028]) {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.014), steelMat);
    stem.position.set(0, 0.019, rz);
    g.add(stem);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.015, 16, 1, true), steelMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.036, rz);
    g.add(ring);
  }
  // Main 30mm tube
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 18), steelMat);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.036, -0.01);
  g.add(tube);
  // Ocular bell (rear, +Z) & objective bell (front, -Z)
  const ocular = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.016, 0.052, 18, 1, true), steelMat);
  ocular.rotation.x = Math.PI / 2;
  ocular.position.set(0, 0.036, 0.088);
  g.add(ocular);
  const obj = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0155, 0.046, 18, 1, true), steelMat);
  obj.rotation.x = Math.PI / 2;
  obj.position.set(0, 0.036, -0.105);
  g.add(obj);
  // Magnification throw lever & windage/elevation turrets
  const elev = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 12), steelMat);
  elev.position.set(0, 0.054, -0.008);
  g.add(elev);
  const wind = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 12), steelMat);
  wind.rotation.z = Math.PI / 2;
  wind.position.set(0.018, 0.036, -0.008);
  g.add(wind);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.006), steelMat);
  lever.position.set(-0.015, 0.046, 0.056);
  lever.rotation.z = 0.55;
  g.add(lever);
  // Tinted glass + crisp red illuminated reticle dot
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x162a3e, metalness: 0.92, roughness: 0.05,
    transparent: true, opacity: 0.22, envMapIntensity: 1.5, side: THREE.DoubleSide
  });
  const lensR = new THREE.Mesh(new THREE.CircleGeometry(0.017, 18), lensMat);
  lensR.position.set(0, 0.036, 0.112);
  g.add(lensR);
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.001, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2814, toneMapped: false })
  );
  dot.position.set(0, 0.036, 0.07);
  g.add(dot);
  return g;
}

/**
 * Build a realistic MP5A3 9mm SMG in gun-local space (-Z muzzle, +Y up, +X right).
 * Grip origin matches carbine so GRIPS.mp5 and FPViewArms sit cleanly on the pistol grip & forend.
 */
export function buildMp5() {
  const root = new THREE.Group();
  root.name = 'MP5A3';

  const steel = makeMat(0x23262a, 0.86, 0.34, 0.72);
  const darkSteel = makeMat(0x181a1d, 0.82, 0.40, 0.65);
  const polymer = makeMat(0x1f2124, 0.10, 0.68, 0.35);
  const rubber = makeMat(0x151618, 0.04, 0.85, 0.2);
  const boltMat = makeMat(0x7c8085, 0.94, 0.26, 0.85);
  const portDark = makeMat(0x060607, 0.05, 0.95, 0.1);

  // Stamped steel upper receiver (rounded spine + flat flanks)
  const recMain = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.036, 0.245), steel);
  recMain.position.set(0, 0.012, 0.015);
  root.add(recMain);

  const recTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.25, 14), steel);
  recTop.rotation.x = Math.PI / 2;
  recTop.position.set(0, 0.030, 0.015);
  root.add(recTop);

  // Side stamping ribs
  for (const sx of [-0.0178, 0.0178]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0028, 0.007, 0.215), darkSteel);
    rib.position.set(sx, 0.016, 0.015);
    root.add(rib);
  }

  // Ejection port recess (right side) + cycling steel bolt face
  const ejWin = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.015, 0.048), portDark);
  ejWin.name = 'Ejection_Port';
  ejWin.position.set(0.0172, 0.020, -0.048);
  root.add(ejWin);

  const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.0125, 0.044), boltMat);
  bolt.name = 'MP5_Bolt';
  bolt.position.set(0.0176, 0.020, -0.048);
  root.add(bolt);

  // Fluted cylindrical cocking tube extending forward above handguard
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.195, 14), steel);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.033, -0.200);
  root.add(tube);

  // Cocking slot on left of tube
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.005, 0.095), portDark);
  slot.position.set(-0.012, 0.033, -0.215);
  root.add(slot);

  // Movable forward charging handle (left side — slapped down on HK empty reload!)
  const chGrp = new THREE.Group();
  chGrp.name = 'Charging_Handle';
  chGrp.position.set(-0.013, 0.033, -0.252);
  const chStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 10), darkSteel);
  chStem.rotation.z = Math.PI / 2;
  chStem.position.set(-0.014, 0, 0);
  chGrp.add(chStem);
  const chKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0062, 0.014, 10), polymer);
  chKnob.rotation.z = Math.PI / 2;
  chKnob.position.set(-0.028, 0, 0);
  chGrp.add(chKnob);
  root.add(chGrp);

  // Slim tactical ribbed polymer handguard (tropical/tactical style)
  const hg = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.168), polymer);
  hg.position.set(0, 0.004, -0.192);
  root.add(hg);
  const hgBot = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0175, 0.168, 12), polymer);
  hgBot.rotation.x = Math.PI / 2;
  hgBot.position.set(0, -0.012, -0.192);
  root.add(hgBot);
  // Subtle cooling grooves along handguard
  for (let i = 0; i < 4; i++) {
    const grv = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.003, 0.018), rubber);
    grv.position.set(0, 0.009, -0.135 - i * 0.032);
    root.add(grv);
  }

  // Barrel + 3-lug muzzle + tactical flash hider
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.009, 0.10, 12), darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.007, -0.318);
  root.add(barrel);
  const fh = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0105, 0.042, 12), darkSteel);
  fh.rotation.x = Math.PI / 2;
  fh.position.set(0, 0.007, -0.375);
  root.add(fh);

  // Hooded front sight tower
  const fsBase = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.022), steel);
  fsBase.position.set(0, 0.042, -0.292);
  root.add(fsBase);
  const fsHood = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0022, 8, 16), steel);
  fsHood.position.set(0, 0.060, -0.292);
  root.add(fsHood);
  const fsPost = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.011, 0.0025), darkSteel);
  fsPost.position.set(0, 0.055, -0.292);
  root.add(fsPost);

  // Rear diopter drum sight
  const rsBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.024), steel);
  rsBase.position.set(0, 0.049, 0.098);
  root.add(rsBase);
  const rsDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.014, 12), darkSteel);
  rsDrum.rotation.z = 0.28;
  rsDrum.position.set(0, 0.059, 0.098);
  root.add(rsDrum);

  // Claw-mount Picatinny top rail + compact tactical red dot
  const topRail = picatinnyRail(0.115, darkSteel);
  topRail.position.set(0, 0.048, -0.005);
  root.add(topRail);
  const rds = compactRedDot(darkSteel);
  rds.position.set(0, 0.050, 0.005);
  root.add(rds);

  // Polymer Navy trigger housing + contoured pistol grip
  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.125), polymer);
  lower.position.set(0, -0.016, 0.050);
  root.add(lower);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.108, 0.044), polymer);
  grip.position.set(0, -0.075, 0.074);
  grip.rotation.x = 0.26;
  root.add(grip);

  // Trigger guard + trigger + selector
  const tgBot = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.046), polymer);
  tgBot.position.set(0, -0.054, 0.022);
  root.add(tgBot);
  const tgFront = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.024, 0.005), polymer);
  tgFront.position.set(0, -0.042, 0.000);
  root.add(tgFront);
  const trig = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.007), darkSteel);
  trig.name = 'Trigger';
  trig.position.set(0, -0.039, 0.026);
  trig.rotation.x = -0.22;
  root.add(trig);

  const sel = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.020), darkSteel);
  sel.position.set(-0.018, -0.016, 0.058);
  sel.rotation.x = -0.35;
  root.add(sel);

  // Magwell housing + paddle mag release
  const magwell = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.044, 0.050), steel);
  magwell.position.set(0, -0.014, -0.062);
  root.add(magwell);
  const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.022, 0.008), darkSteel);
  paddle.position.set(0, -0.036, -0.031);
  root.add(paddle);

  // Curved 30-round 9mm steel magazine — single ExtrudeGeometry Mesh so dropMag() drops the exact curved mag!
  const magShape = new THREE.Shape();
  // 2D shape in (z, y) plane: front edge curves forward (-z) as it goes down (-y)
  magShape.moveTo(-0.018, 0.0);
  magShape.lineTo(0.018, 0.0);
  magShape.quadraticCurveTo(0.012, -0.088, -0.006, -0.168);
  magShape.lineTo(-0.042, -0.158);
  magShape.quadraticCurveTo(-0.026, -0.084, -0.018, 0.0);
  const magGeo = new THREE.ExtrudeGeometry(magShape, {
    depth: 0.022, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 10
  });
  // Map shape X -> +Z, shape Y -> +Y, extrude Z -> +X centered
  magGeo.translate(0, 0, -0.011);
  magGeo.rotateY(-Math.PI / 2);
  const magMesh = new THREE.Mesh(magGeo, darkSteel);
  magMesh.name = 'Magazine';
  magMesh.position.set(0, -0.018, -0.062);
  root.add(magMesh);

  // Collapsible A3 steel dual-rod stock + rubber buttpad
  const endCap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.056, 0.028), steel);
  endCap.position.set(0, 0.008, 0.142);
  root.add(endCap);
  for (const sx of [-0.016, 0.016]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.185, 8), darkSteel);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(sx, 0.010, 0.232);
    root.add(rod);
  }
  const butt = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.112, 0.022), rubber);
  butt.position.set(0, -0.016, 0.328);
  root.add(butt);

  return root;
}

/**
 * Build a realistic SR-25 7.62 Tactical DMR by kitbashing ol_m4a1.glb:
 * extended suppressed heavy barrel, cantilever 1-4x LPVO scope, dark charcoal precision finish.
 */
export function buildDmr(m4a1Src) {
  const root = new THREE.Group();
  root.name = 'SR25_DMR';
  if (m4a1Src) {
    const c = m4a1Src.scene.clone(true);
    // Hide the M4 iron rear sight so the LPVO sits cleanly on the upper receiver
    c.traverse((o) => {
      if (/^Sight/i.test(o.name) || /^Switch[12]$/.test(o.name)) o.visible = false;
    });
    root.add(c);
  }

  const darkSteel = makeMat(0x1b1d20, 0.86, 0.32, 0.72);
  const fdeMat = makeMat(0x4c4438, 0.25, 0.58, 0.45);

  // Extended heavy barrel shroud + tactical suppressor (forward of M4 muzzle z=-0.536)
  const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.155, 16), darkSteel);
  supp.rotation.x = Math.PI / 2;
  supp.position.set(0, 0.020, -0.602);
  root.add(supp);
  const suppCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), fdeMat);
  suppCollar.rotation.x = Math.PI / 2;
  suppCollar.position.set(0, 0.020, -0.528);
  root.add(suppCollar);
  const suppCap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.019, 0.012, 16), darkSteel);
  suppCap.rotation.x = Math.PI / 2;
  suppCap.position.set(0, 0.020, -0.684);
  root.add(suppCap);

  // Top Picatinny rail + 1-4x LPVO scope
  const rail = picatinnyRail(0.14, darkSteel);
  rail.position.set(0, 0.049, 0.022);
  root.add(rail);
  const lpvo = tacticalLpvo(darkSteel);
  lpvo.position.set(0, 0.051, 0.015);
  root.add(lpvo);

  // Compact tactical bipod folded under handguard
  for (const sx of [-0.017, 0.017]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.005, 0.14, 8), darkSteel);
    leg.rotation.x = Math.PI / 2;
    leg.position.set(sx, -0.024, -0.34);
    root.add(leg);
  }
  const bpMount = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.032), fdeMat);
  bpMount.position.set(0, -0.016, -0.41);
  root.add(bpMount);

  return root;
}

export function buildWeaponScene(k, d, models) {
  if (k === 'mp5') return buildMp5();
  if (k === 'dmr') return buildDmr(models.ol_m4a1);
  const src = models[d.model];
  return src ? src.scene.clone(true) : new THREE.Group();
}
