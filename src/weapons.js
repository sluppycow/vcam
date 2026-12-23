import * as THREE from 'three';
import { G, A, raycastSolids, emit } from './state.js';
import { AU } from './audio.js';
import { FPViewArms } from './fpviewarms.js';
import { GRIPS } from './grips.js';
import { Foley } from './actorfoley.js';
import { BodycamFeel } from './bodycamfeel.js';
import { UNIFORM_X, COLOR_X, GLOVE_X, dressGun } from './customize.js'; // r26
import { rigParts, actFire, actRelease, animAction, updDebris, dropMag, debrisStats, debrisStep } from './guncycle.js';
import { buildWeaponScene, blackFurniture } from './customguns.js';
// ---------- particles / impacts / realistic blood FX ----------
const spr = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const holeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.25, 'rgba(10,8,6,0.95)'); gr.addColorStop(0.5, 'rgba(40,35,30,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
// Grounded dark-crimson arterial splatter & soak textures (never bright cartoon red)
const bloodMistTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.3, r = 6 + (i % 4) * 4.5;
    const x = 32 + Math.cos(a) * r * 0.55, y = 32 + Math.sin(a) * r * 0.55, rad = 11 + (i % 5) * 3.5;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(155,16,16,0.72)'); gr.addColorStop(0.55, 'rgba(105,10,10,0.38)'); gr.addColorStop(1, 'rgba(55,4,4,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const bloodSplatterTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let s = 1337; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Central dark arterial core
  const cg = g.createRadialGradient(64, 64, 2, 64, 64, 34);
  cg.addColorStop(0, 'rgba(72,5,6,0.98)'); cg.addColorStop(0.48, 'rgba(118,10,12,0.92)'); cg.addColorStop(0.82, 'rgba(138,14,15,0.48)'); cg.addColorStop(1, 'rgba(80,6,6,0)');
  g.fillStyle = cg; g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.fill();
  // Irregular radial satellite droplets & micro-spatter
  for (let i = 0; i < 38; i++) {
    const ang = rnd() * Math.PI * 2, dist = 14 + rnd() * 44;
    const x = 64 + Math.cos(ang) * dist, y = 64 + Math.sin(ang) * dist;
    const rx = 1.6 + rnd() * 5.2, ry = rx * (0.55 + rnd() * 0.9);
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = i % 3 === 0 ? 'rgba(82,6,7,0.94)' : 'rgba(128,12,14,0.84)';
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const bloodPoolTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let s = 4242; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + rnd() * 0.4, dist = i === 0 ? 0 : 10 + rnd() * 18;
    const x = 64 + Math.cos(ang) * dist, y = 64 + Math.sin(ang) * dist, rad = i === 0 ? 40 : 18 + rnd() * 16;
    const gr = g.createRadialGradient(x, y, 2, x, y, rad);
    gr.addColorStop(0, 'rgba(58,4,5,0.98)'); gr.addColorStop(0.62, 'rgba(98,8,9,0.94)'); gr.addColorStop(0.88, 'rgba(126,12,14,0.58)'); gr.addColorStop(1, 'rgba(70,5,5,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const BLOOD_PLANE = new THREE.PlaneGeometry(1, 1);
const _bRay = new THREE.Raycaster(), _bDown = new THREE.Vector3(0, -1, 0), _bTmp = new THREE.Vector3();
export const fx = {
  parts: [], decals: [], bloodDecals: [], pools: [],
  spawn(pos, vel, color, size, life, grav = 0, add = false, opts = null) {
    if (this.parts.length > 180) return;
    const tex = (opts && opts.tex) || spr;
    const op = (opts && opts.opacity) || 0.8;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: op }));
    m.position.copy(pos); m.scale.setScalar(size); G.scene.add(m);
    this.parts.push({ m, vel, life, max: life, grav, size, baseOp: op, grow: (opts && opts.grow) || 0, drag: (opts && opts.drag) || 0 });
  },
  dust(p, n = 10) { for (let i = 0; i < n; i++) this.spawn(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8)), new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.6, (Math.random() - 0.5) * 1.2), 0x8a7f70, 0.35 + Math.random() * 0.4, 1.4 + Math.random(), -0.2); },
  impact(p, n) { for (let i = 0; i < 5; i++) this.spawn(p.clone(), n.clone().multiplyScalar(1.5).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2)), 0xffc070, 0.04, 0.18, 9, true);
    this.spawn(p.clone().addScaledVector(n, 0.05), n.clone().multiplyScalar(0.4), 0x9a9080, 0.25, 0.9, -0.1);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 })); d.position.copy(p).addScaledVector(n, 0.004); d.lookAt(p.clone().add(n)); G.scene.add(d); this.decals.push(d); if (this.decals.length > 50) { const o = this.decals.shift(); G.scene.remove(o); o.material.dispose(); } },
  _addBloodDecal(mesh) {
    const cap = (G.settings && G.settings.quality === 'low') ? 32 : 52;
    G.scene.add(mesh); this.bloodDecals.push(mesh);
    while (this.bloodDecals.length > cap) {
      const o = this.bloodDecals.shift();
      G.scene.remove(o); if (o.material) o.material.dispose();
    }
  },
  blood(p, dir, opts = {}) {
    const d = dir ? dir.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const heavy = !!opts.heavy || opts.part === 'head';
    const isLow = G.settings && G.settings.quality === 'low';
    // 1. Fine dark-crimson ballistic mist cloud (expands slightly, hangs briefly)
    const mistN = heavy ? (isLow ? 4 : 6) : (isLow ? 3 : 4);
    for (let i = 0; i < mistN; i++) {
      const exitSide = i > 0 ? 1 : -0.45; // slight entry puff + exit mist
      const vel = d.clone().multiplyScalar((0.35 + Math.random() * 0.85) * exitSide)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.1 + Math.random() * 0.35, (Math.random() - 0.5) * 0.45));
      this.spawn(
        p.clone().addScaledVector(d, (Math.random() - 0.25) * 0.08),
        vel,
        i % 2 === 0 ? 0xffffff : 0xd8b8b8,
        0.18 + Math.random() * (heavy ? 0.18 : 0.12),
        0.38 + Math.random() * 0.26,
        0.9,
        false,
        { tex: bloodMistTex, opacity: 0.72, grow: 0.55, drag: 3.8 }
      );
    }
    // 2. Arterial spray droplets arcing down with real gravity
    const dropN = heavy ? (isLow ? 9 : 13) : (isLow ? 6 : 9);
    for (let i = 0; i < dropN; i++) {
      const back = i < 2 ? -0.55 : 1.0;
      const spd = (1.3 + Math.random() * (heavy ? 2.4 : 1.7)) * back;
      const vel = d.clone().multiplyScalar(spd)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 1.15, (Math.random() - 0.5) * 1.1));
      this.spawn(
        p.clone(),
        vel,
        i % 3 === 0 ? 0xd0a8a8 : 0xffffff,
        0.038 + Math.random() * 0.048,
        0.35 + Math.random() * 0.35,
        9.4,
        false,
        { tex: bloodSplatterTex, opacity: 0.92 }
      );
    }
    // 3. Directional exit wall/object blood splatter decal (raycast behind impact up to 2.5m)
    if (G.solids && G.solids.length) {
      _bRay.set(p, d); _bRay.near = 0.08; _bRay.far = 2.6;
      const hit = _bRay.intersectObjects(G.solids, false)[0];
      if (hit && hit.face) {
        const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
        const sz = (heavy ? 0.34 : 0.22) + Math.random() * 0.16;
        const m = new THREE.Mesh(BLOOD_PLANE, new THREE.MeshStandardMaterial({
          map: bloodSplatterTex, color: 0xffffff, transparent: true, opacity: 0.92,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, roughness: 0.26, metalness: 0.04,
        }));
        m.scale.set(sz, sz * (0.85 + Math.random() * 0.45), 1);
        m.position.copy(hit.point).addScaledVector(n, 0.006);
        m.lookAt(_bTmp.copy(hit.point).add(n));
        m.rotateZ(Math.random() * Math.PI * 2);
        this._addBloodDecal(m);
      }
    }
    // 4. Floor droplet directly beneath hit
    this.bloodDrip(p, heavy ? 0.24 : 0.16);
  },
  bloodDrip(pos, size = 0.14) {
    let fy = 0.005;
    if (G.solids && G.solids.length) {
      _bRay.set(_bTmp.set(pos.x, Math.max(0.25, pos.y || 0.8), pos.z), _bDown);
      _bRay.near = 0.05; _bRay.far = 2.6;
      const h = _bRay.intersectObjects(G.solids, false)[0];
      if (h && h.point.y >= -0.05 && h.point.y <= 0.35) fy = h.point.y + 0.005;
    }
    const sz = size * (0.8 + Math.random() * 0.5);
    const m = new THREE.Mesh(BLOOD_PLANE, new THREE.MeshStandardMaterial({
      map: bloodSplatterTex, color: 0xffffff, transparent: true, opacity: 0.92,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, roughness: 0.22, metalness: 0.04,
    }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI * 2;
    m.scale.set(sz, sz, 1);
    m.position.set(pos.x + (Math.random() - 0.5) * 0.26, fy, pos.z + (Math.random() - 0.5) * 0.26);
    this._addBloodDecal(m);
  },
  bloodPool(pos, maxSize = 0.82) {
    let fy = 0.006;
    if (G.solids && G.solids.length) {
      _bRay.set(_bTmp.set(pos.x, 0.9, pos.z), _bDown);
      _bRay.near = 0.05; _bRay.far = 1.6;
      const h = _bRay.intersectObjects(G.solids, false)[0];
      if (h && h.point.y >= -0.05 && h.point.y <= 0.35) fy = h.point.y + 0.006;
    }
    const m = new THREE.Mesh(BLOOD_PLANE, new THREE.MeshStandardMaterial({
      map: bloodPoolTex, color: 0xffffff, transparent: true, opacity: 0.96,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.16, metalness: 0.06,
    }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI * 2;
    m.scale.set(0.14, 0.14, 1);
    m.position.set(pos.x + (Math.random() - 0.5) * 0.12, fy, pos.z + (Math.random() - 0.5) * 0.12);
    this._addBloodDecal(m);
    this.pools.push({ m, t: 0, dur: 3.6, min: 0.14, max: maxSize * (0.88 + Math.random() * 0.24) });
  },
  // Attach a persistent dark blood stain directly to a hit character's bone so it moves with their body/clothes
  attachWound(owner, bone, worldPoint, dir, size = 0.17) {
    if (!bone || !worldPoint) return null;
    if (!owner._wounds) owner._wounds = [];
    if (owner._wounds.length >= 6) {
      const old = owner._wounds.shift();
      if (old.parent) old.parent.remove(old);
      if (old.material) old.material.dispose();
    }
    bone.updateWorldMatrix(true, false);
    const bp = bone.getWorldPosition(new THREE.Vector3());
    // Outward normal from bone center toward hit surface (biased slightly against bullet dir so stain sits on entry side)
    const out = worldPoint.clone().sub(bp);
    if (out.lengthSq() < 1e-5) out.copy(dir || new THREE.Vector3(0, 0, 1)).negate();
    else out.normalize();
    if (dir) out.addScaledVector(dir, -0.45).normalize();
    // Place slightly proud of the clothing surface so it never z-fights or hides inside the rig
    const wp = worldPoint.clone().addScaledVector(out, 0.042);
    const mat = new THREE.MeshStandardMaterial({
      map: bloodSplatterTex, color: 0xffffff, transparent: true, opacity: 0.95,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, roughness: 0.34, metalness: 0.03,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(BLOOD_PLANE, mat);
    // Compensate for bone's world scale so stain size is always in metres
    const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    const sx = size / Math.max(0.001, ws.x), sy = size * (0.9 + Math.random() * 0.3) / Math.max(0.001, ws.y);
    m.scale.set(sx, sy, 1);
    const lp = bone.worldToLocal(wp.clone());
    m.position.copy(lp);
    const lTarget = bone.worldToLocal(wp.clone().add(out));
    m.lookAt(lTarget);
    m.rotateZ(Math.random() * Math.PI * 2);
    m.renderOrder = 2;
    bone.add(m);
    owner._wounds.push(m);
    return m;
  },
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i]; q.life -= dt; q.vel.y -= q.grav * dt;
      if (q.drag) q.vel.multiplyScalar(Math.max(0, 1 - q.drag * dt));
      q.m.position.addScaledVector(q.vel, dt);
      if (q.grow) q.m.scale.addScalar(q.grow * dt);
      q.m.material.opacity = Math.max(0, q.life / q.max) * (q.baseOp || 0.8);
      if (q.life <= 0) { G.scene.remove(q.m); q.m.material.dispose(); this.parts.splice(i, 1); }
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i]; p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      const ease = 1 - Math.pow(1 - k, 2.2);
      const s = p.min + (p.max - p.min) * ease;
      p.m.scale.set(s, s, 1);
      if (k >= 1) this.pools.splice(i, 1);
    }
  },
};
// spent brass + dropped mags: pooled, see guncycle.js
const DUMMY = new THREE.Vector3(); /* scratch for the muzzle light; was referenced but never declared (threw on every muzzle-flash frame) */
// ---------- weapon definitions ----------
// Grip anchors (gun-local, metres) measured from each CC0 model's actual mesh parts (tools/d2.cjs):
//  palmR = right palm centre on the pistol grip, palmL = support palm, trigger, magwell, magBottom.
// Hand frames: f = wrist->knuckles, t = toward the index/thumb side; curl = radians per finger joint.
const HANDS_RIFLE = { fR: [-0.1, -0.25, -0.96], tR: [0, 0.9, -0.42], curlR: { index: [0.05, 0.1, 0.1], middle: [0.35, 1.57, 0], ring: [1.57, 1.4, 0], pinky: [1.57, 1.23, 0], thumb: [1.07, 0.84, 0] }, poleR: [0.7, -0.7, 0.3],
  fL: [0.6, 0.3, -0.7], tL: [0, 0, -1], curlL: { index: [0.35, 0.53, 0], middle: [0.52, 0.53, 0], ring: [0.87, 0.35, 0], pinky: [0.7, 0.88, 0], thumb: [1.2, 0, 0] }, poleL: [-0.2, -1, 0.15] };
const HANDS_PISTOL = { fR: [0, -0.2, -0.98], tR: [0, 0.92, -0.38], curlR: { index: [0.05, 0.1, 0.1], middle: [1.22, 1.05, 0], ring: [0.87, 1.4, 0], pinky: [1.57, 0.17, 0], thumb: [0.13, 0.48, 0] }, poleR: [0.6, -0.8, 0.3], fL: [0.4, -0.3, -0.92], tL: [0, 0.85, -0.5], curlL: { index: [0.87, 1.23, 0], middle: [1.22, 1.23, 0], ring: [0.87, 1.4, 0], pinky: [1.22, 1.75, 0], thumb: [0, 0.12, 0] }, poleL: [-0.6, -0.8, 0.2] }; // thumbs-forward grip, matched to reference photos in notes/refs
const HANDS_SHOTGUN = { ...HANDS_RIFLE, tR: [0, 0.6, -0.8], fR: [-0.15, -0.4, -0.9],
  curlR: { index: [0.05, 0.1, 0.1], middle: [1.05, 1.05, 0], ring: [1.57, 0.53, 0], pinky: [1.57, 0.88, 0], thumb: [0.53, 0, 0] },
  curlL: { index: [1.57, 1.23, 0], middle: [1.57, 1.4, 0], ring: [1.57, 0.35, 0], pinky: [1.4, 0, 0], thumb: [1.07, 0.24, 0] } };
export const WEAPONS = {
  carbine: { name: 'M4A1 CARBINE 5.56', slot: 'primary', model: 'ol_m4a1', rlStyle: 'ar', mag: 30, rpm: 750, auto: true, dmg: 48, spread: 0.006, recoil: 0.018, snd: ['ffsl_ar1', 'ffsl_ar2', 'ffsl_ar3'], reload: 2.25, hip: [0.02, -0.23, -0.33], rlHip: [0.03, -0.16, -0.37], armRoot: [0, -0.2, -0.05], shR: [0, 0, 0.18], rot: [0, 0, 0], rig: { grip: [-0.001, -0.09, 0.07], palmR: [0.028, -0.062, 0.082], palmL: [-0.006, -0.016, -0.2], trigger: [-0.001, -0.041, 0.027], magwell: [0, -0.02, -0.06], sight: [0, 0.0735, 0.066], rack: [-0.03, 0.0, -0.03], magBottom: [0, -0.178, -0.06], adsD: 0.26 } },
  mp5: { name: 'MP5A3 9MM SMG', slot: 'primary', model: 'mp5', rlStyle: 'hk', mag: 30, rpm: 800, auto: true, dmg: 38, spread: 0.005, recoil: 0.012, snd: ['mc_pistol01', 'mc_pistol02', 'mc_pistol03'], sndRate: 1.18, reload: 2.05, hip: [0.02, -0.225, -0.32], rlHip: [0.035, -0.155, -0.36], armRoot: [0, -0.2, -0.05], shR: [0, 0, 0.18], rot: [0, 0, 0], rig: { grip: [0, -0.09, 0.07], palmR: [0.028, -0.062, 0.082], palmL: [-0.006, -0.014, -0.175], trigger: [0, -0.039, 0.026], magwell: [0, -0.018, -0.062], sight: [0, 0.078, 0.005], rack: [-0.038, 0.036, -0.22], magBottom: [0, -0.176, -0.086], adsD: 0.25 } },
  ak74: { name: 'AK-74M 5.45 TACTICAL', slot: 'primary', model: 'ol_ak47', rlStyle: 'ak', mag: 30, rpm: 600, auto: true, dmg: 56, spread: 0.0075, recoil: 0.025, snd: ['ffsl_ar1', 'ffsl_ar2', 'ffsl_ar3'], sndRate: 0.84, reload: 2.4, hip: [0.02, -0.23, -0.33], rlHip: [0.035, -0.16, -0.37], armRoot: [0, -0.2, -0.05], shR: [0, 0, 0.18], rot: [0, 0, 0], modelOff: [0, 0.01, -0.215], rig: { grip: [-0.002, -0.09, 0.075], palmR: [0.028, -0.065, 0.085], palmL: [-0.006, -0.015, -0.195], trigger: [-0.0025, -0.043, 0.026], magwell: [-0.002, -0.025, -0.09], sight: [-0.002, 0.056, 0.04], rack: [0.024, 0.016, -0.075], magBottom: [-0.002, -0.195, -0.13], adsD: 0.27 } },
  dmr: { name: 'SR-25 7.62 DMR', slot: 'primary', model: 'dmr', rlStyle: 'ar', mag: 20, rpm: 280, auto: false, dmg: 84, spread: 0.0025, recoil: 0.036, snd: ['ffsl_ar1', 'ffsl_ar2', 'ffsl_ar3'], sndRate: 0.74, reload: 2.45, hip: [0.02, -0.23, -0.33], rlHip: [0.03, -0.16, -0.37], armRoot: [0, -0.2, -0.05], shR: [0, 0, 0.18], rot: [0, 0, 0], rig: { grip: [-0.001, -0.09, 0.07], palmR: [0.028, -0.062, 0.082], palmL: [-0.006, -0.016, -0.2], trigger: [-0.001, -0.041, 0.027], magwell: [0, -0.02, -0.06], sight: [0, 0.087, 0.06], rack: [-0.03, 0.0, -0.03], magBottom: [0, -0.178, -0.06], adsD: 0.25 } },
  shotgun: { name: '12GA PUMP SHOTGUN', slot: 'primary', model: 'ol_shotgun', rlStyle: 'shotgun', mag: 7, rpm: 75, auto: false, dmg: 22, pellets: 8, spread: 0.045, recoil: 0.05, snd: ['ffsl_ar1'], sndRate: 0.62, reload: 2.8, hip: [0.03, -0.17, -0.24], armRoot: [0, -0.2, -0.19], shR: [0, 0, 0.3], shL: [0, 0, -0.015], rot: [0, 0, 0], shotgun: true, hands: HANDS_SHOTGUN, rig: { grip: [-0.001, -0.087, 0.47], palmR: [0.032, -0.055, 0.475], palmL: [0, -0.05, 0.03], trigger: [-0.001, -0.044, 0.388], sight: [0, 0.051, -0.38], adsEye: [0, 0.072, 0.64], load: [-0.02, -0.06, 0.27], pump: 'Fore_Stock', adsD: 0.27 } },
  pistol: { name: '9MM PM SIDEARM', slot: 'side', model: 'ol_makarov', rlStyle: 'pistol', mag: 8, rpm: 400, auto: false, dmg: 34, spread: 0.009, recoil: 0.03, snd: ['mc_pistol01', 'mc_pistol02', 'mc_pistol03'], reload: 1.65, hip: [0.02, -0.195, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.16, -0.165, -0.5], rot: [0, 0, 0], magFix: [0, -0.012, -0.087], rig: { grip: [0.004, -0.035, 0.012], palmR: [0.025, -0.045, 0.04], palmL: [-0.016, -0.06, 0.04], trigger: [0.005, 0.015, -0.047], magwell: [0.004, -0.06, 0.012], sight: [0.004, 0.0625, 0.03], rack: [0.004, 0.045, 0.02], magBottom: [0.004, -0.078, 0.012], adsD: 0.4 } },
  service: { name: 'STEEL SERVICE PISTOL', slot: 'side', model: 'glock_service', rlStyle: 'pistol', mag: 8, rpm: 300, auto: false, dmg: 42, spread: 0.008, recoil: 0.04, snd: ['ffsl_bersa1', 'ffsl_bersa2'], sndRate: 0.85, reload: 1.8, hip: [0.02, -0.192, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.16, -0.165, -0.5], rot: [0, 0, 0], rig: { grip: [0, -0.02, 0.07], palmR: [0.017, -0.03, 0.08], palmL: [-0.02, -0.045, 0.075], trigger: [0, 0.005, 0.008], magwell: [0, -0.06, 0.083], sight: [0, 0.0595, 0.08], rack: [0, 0.05, 0.07], magBottom: [0, -0.065, 0.083], adsD: 0.4 } },
  g17: { name: 'G17 9MM DUTY', slot: 'side', model: 'mc_pistol', rlStyle: 'pistol', mag: 17, rpm: 440, auto: false, dmg: 36, spread: 0.0075, recoil: 0.024, snd: ['mc_pistol01', 'mc_pistol02', 'mc_pistol03'], sndRate: 1.06, reload: 1.65, hip: [0.02, -0.192, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.16, -0.165, -0.5], rot: [0, Math.PI, 0], modelOff: [0, -0.024, 0.07], rig: { grip: [0, -0.02, 0.07], palmR: [0.017, -0.03, 0.08], palmL: [-0.02, -0.045, 0.075], trigger: [0, 0.008, 0.014], magwell: [0, -0.056, 0.083], sight: [0, 0.061, 0.07], rack: [0, 0.05, 0.065], magBottom: [0, -0.062, 0.083], adsD: 0.4 } },
  m9: { name: 'M9A3 9MM TACTICAL', slot: 'side', model: 'service_pistol', rlStyle: 'pistol', mag: 15, rpm: 360, auto: false, dmg: 40, spread: 0.007, recoil: 0.028, snd: ['ffsl_bersa1', 'ffsl_bersa2'], sndRate: 0.94, reload: 1.75, hip: [0.02, -0.194, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.16, -0.165, -0.5], rot: [0, Math.PI / 2, 0], modelOff: [0, -0.015, 0.064], magFix: [0.1, 0, 0], rig: { grip: [0, -0.022, 0.07], palmR: [0.017, -0.032, 0.08], palmL: [-0.02, -0.047, 0.075], trigger: [0, 0.006, 0.01], magwell: [0, -0.058, 0.082], sight: [0, 0.065, 0.065], rack: [0, 0.052, 0.06], magBottom: [0, -0.066, 0.082], adsD: 0.4 } },
};
export const GLOVES = Object.assign({ black: 0x313336, coyote: 0x84704f, ranger: 0x566043, grey: 0x6a6e70 }, GLOVE_X); // r26 + olive tactical // r17: black lifted (0x232427 read as a hole at phone size), olive a touch brighter
export const UNIFORMS = { ranger: ['Ranger Green', 0x39402f, 0x3d4433, 0x36382b, 0x191816], coyote: ['Coyote', 0x564c3a, 0x625744, 0x463d2f, 0x231f1a], black: ['Black', 0x2a2b2c, 0x2f3032, 0x1d1e20, 0x121212], ...UNIFORM_X }; // combat uniforms: [label, shirt torso, sleeves, pants, boots]
export const ARMOR = { black: 0x17181a, ranger: 0x434b32, coyote: 0x84704f, grey: 0x5e6264, navy: 0x1c2638, multicam: 0x8a7a58, night: 0x141619 };
const vis = (o) => { let v = true; let p = o; while (p) { if (p.visible === false) v = false; p = p.parent; } return v; };
function visBox(root) { const b = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh && vis(o)) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); return b; }
function rail(len, mat) { const g = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.006, len), mat); g.add(base); const n = Math.floor(len / 0.01); const tg = new THREE.BoxGeometry(0.021, 0.004, 0.005); for (let i = 0; i < n; i++) { const t = new THREE.Mesh(tg, mat); t.position.set(0, 0.005, -len / 2 + 0.005 + i * 0.01); g.add(t); } return g; }
function redDot(mat) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 18, 1, true), mat); body.rotation.x = Math.PI / 2; body.position.y = 0.032; g.add(body);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.04), mat); mount.position.y = 0.009; g.add(mount); const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), mat); knob.rotation.z = Math.PI / 2; knob.position.set(0.02, 0.032, 0); g.add(knob);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0155, 20), new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.25, envMapIntensity: 1.5 })); lens.position.set(0, 0.032, -0.024); g.add(lens);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 10), new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false })); dot.position.set(0, 0.032, -0.0); g.add(dot); g.userData.sightY = 0.032; return g; }
// realistic gun finish: each model's metallic/roughness map is used as a metal mask -> steel parts glint with the shared
// PMREM room env (rotated with the player's view so highlights move), polymer stays matte with a faint sheen, worn edges brighten
const GUN_MATS = [];
function gunFinish(m) {
  m.envMap = G.vmScene.environment || G.scene.environment; m.envMapIntensity = (G.settings.quality === 'low' ? 0.4 : 0.5); m.metalness = 1; m.roughness = 1;
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat gMetal = smoothstep(0.3, 0.7, metalnessFactor);\nfloat gRough = roughnessFactor;\nmetalnessFactor = mix(0.06, 0.85, gMetal); diffuseColor.rgb *= mix(1.0, 0.42, gMetal);\nroughnessFactor = mix(clamp(gRough, 0.6, 0.75), clamp(gRough * 0.6, 0.3, 0.45), gMetal);\nvec3 gN = normalize(vNormal);\nfloat gEdge = clamp(length(fwidth(gN)) * 6.0, 0.0, 1.0);\ndiffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb * 2.2, vec3(0.32, 0.33, 0.35)), gEdge * gMetal * 0.3);\nroughnessFactor = mix(roughnessFactor, 0.28, gEdge * gMetal * 0.6);\nfloat gFres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);\ntotalEmissiveRadiance += vec3(0.05, 0.055, 0.06) * gFres * mix(0.25, 0.8, gMetal);'); };
  m.customProgramCacheKey = () => 'gunFinish1'; m.needsUpdate = true; GUN_MATS.push(m);
}

const sm = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
export class Arsenal {
  constructor(loadout) {
    this.vs = G.vmScene; this.list = [loadout.primary, loadout.side].filter((k) => WEAPONS[k]); this.state = {}; this.idx = 0; this.cool = 0; this.reloadT = 0; this.ads = 0; this.kick = 0; this.lag = new THREE.Vector2(); this.flashT = 0; this.equipT = 0.4; this.shots = 0; this.hits = 0;
    this.rlBump = { y: 0, z: 0, rx: 0, rz: 0 };
    this.root = new THREE.Group(); this.vs.add(this.root); this.models = {};
    const gc = GLOVES[loadout.gloves] ?? GLOVES.black, sc = (UNIFORMS[loadout.uniform] || UNIFORMS.ranger)[2]; /* first-person sleeves = the chosen uniform's sleeve colour */
    const gm = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.42, metalness: 0.75, envMapIntensity: 0.7 });
    for (const k of this.list) { const d = WEAPONS[k]; this.state[k] = { ammo: d.mag, reserve: d.mag * 4 };
      const gr = new THREE.Group(); const c = buildWeaponScene(k, d, A.models); gr.add(c);
      c.traverse((o) => { if (/_b$|magazine_empty|bullet/.test(o.name)) o.visible = false; if (o.isMesh) { o.material = o.material.clone(); if ((k === 'shotgun' || k === 'ak74') && o.material.map) o.material.map = blackFurniture(o.material.map); if (o.material.metalnessMap || o.material.roughnessMap || o.material.map) gunFinish(o.material); else if (o.material.isMeshStandardMaterial) { o.material.envMap = G.vmScene.environment || G.scene.environment; GUN_MATS.push(o.material); } o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 4; } }); { let hit = null; c.traverse((o) => { if (o.isMesh && /_hit$/.test(o.name)) hit = o; }); if (hit) c.traverse((o) => { if (!o.isMesh) return; if (o === hit) o.material.visible = false; else o.userData.noHit = true; }); } /* *_hit = closed contact proxy: never drawn, the only mesh the hand-contact tools test */
      c.rotation.set(...(d.rot || [0, 0, 0])); if (d.modelOff) c.position.add(new THREE.Vector3(...d.modelOff)); if (d.modelScale) { const b0 = visBox(gr), cx0 = (b0.min.x + b0.max.x) / 2; c.scale.set(...d.modelScale); const b1 = visBox(gr); c.position.x += cx0 - (b1.min.x + b1.max.x) / 2; } /* narrow about the gun centreline */ const bb = visBox(gr); const len = bb.max.z - bb.min.z, h = bb.max.y - bb.min.y; const U = gr.userData; U.bb = bb; U.c = c; const V = (a) => new THREE.Vector3(...a); const gsc = d.modelScale ? new THREE.Vector3(d.modelScale[2], d.modelScale[1], d.modelScale[0]) : new THREE.Vector3(1, 1, 1); const VS = (a) => V(a).multiply(gsc); // modelScale is in model axes (rot y 90: model z = gun x)
      let mg = null; c.traverse((o) => { if (!mg && /(?:^|_)magazine(?:_loaded)?$/i.test(o.name)) mg = o; }); if (mg) { if (d.magFix) mg.position.add(new THREE.Vector3(...d.magFix)); mg.userData.rest = mg.position.clone(); mg.userData.restRot = mg.rotation.clone(); U.mag = mg; }
      const R = d.rig;
      if (R) { U.grip = VS(R.grip); if (R.trigger) U.trig = VS(R.trigger); U.sup = VS(R.palmL); U.sight = VS(R.sight); U.rack = VS(R.rack || R.palmL); U.adsD = R.adsD; if (R.magBottom) U.magBottom = VS(R.magBottom); if (R.load) U.load = VS(R.load); if (R.pump) c.traverse((o) => { if (o.name === R.pump) { U.pump = o; o.userData.rest = o.position.clone(); } }); }
      else { U.grip = new THREE.Vector3(0, bb.min.y + h * 0.34, bb.max.z - 0.03); U.sup = U.grip.clone().add(new THREE.Vector3(-0.03, -0.012, 0.004)); U.sight = new THREE.Vector3(0, bb.max.y + 0.002, bb.max.z - 0.012); U.rack = new THREE.Vector3(0, bb.max.y - 0.01, bb.max.z - 0.03); U.adsD = 0.30;
        if (mg) { const mb = visBox(mg); gr.worldToLocal(mb.min); gr.worldToLocal(mb.max); U.magBottom = new THREE.Vector3((mb.min.x + mb.max.x) / 2, mb.min.y + 0.012, (mb.min.z + mb.max.z) / 2); } }
      if (!U.magBottom) U.magBottom = U.grip.clone().add(new THREE.Vector3(0, -0.06, 0));
      if (d.light && A.models.mc_light) { const L = A.models.mc_light.scene.clone(true); L.position.set(0, bb.min.y + h * 0.62, bb.min.z + 0.07); L.rotation.y = Math.PI; gr.add(L); }
      // IK targets for the real rigged operator's hands (FPArms solves the arms to these every frame)
      const side = d.slot === 'side'; const H = d.hands || (side ? HANDS_PISTOL : HANDS_RIFLE);
      const rh = new THREE.Object3D(); rh.position.copy(R && R.palmR ? V(R.palmR) : U.grip.clone().add(new THREE.Vector3(0.025, 0, 0.012))); gr.add(rh);
      rh.userData = { f: V(H.fR), t: V(H.tR), curl: H.curlR, pole: V(H.poleR), aim: R && R.aimR };
      const lh = new THREE.Object3D(); lh.position.copy(R && R.palmL ? V(R.palmL) : U.grip.clone().add(new THREE.Vector3(-0.026, -0.01, 0.0))); gr.add(lh); U.sup = lh.position.clone();
      lh.userData = { f: V(H.fL), t: V(H.tL), curl: H.curlL, pole: V(H.poleL), aim: R && R.aimL };
      rh.userData.rest = { curl: JSON.parse(JSON.stringify(rh.userData.curl)), aim: rh.userData.aim ? { ...rh.userData.aim } : null }; lh.userData.rest = { f: lh.userData.f.clone(), t: lh.userData.t.clone(), curl: lh.userData.curl, aim: lh.userData.aim };
      U.rh = rh; U.lh = lh; U.key = k; U.lhRest = { p: U.sup.clone(), r: new THREE.Euler() };
      U.hip = new THREE.Vector3(...d.hip).sub(U.grip); U.ads = new THREE.Vector3(-U.sight.x, -U.sight.y, -U.adsD - U.sight.z); if (d.rig && d.rig.adsEye) { const e = V(d.rig.adsEye); U.adsPitch = Math.atan2(e.y - U.sight.y, e.z - U.sight.z); U.sightDir = U.sight.clone().sub(e).normalize(); U.ads = e.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), U.adsPitch).negate(); } // eye above the rib looking down the rib to the bead
      if (d.shotgun) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.065, 12), new THREE.MeshStandardMaterial({ color: 0x9a1a14, roughness: 0.5 })); sh.rotation.x = Math.PI / 2; sh.visible = false; gr.add(sh); U.shell = sh; }
      rigParts(gr, k); gr.visible = false; this.root.add(gr); this.models[k] = gr; }
    this.lo = loadout; for (const k of this.list) dressGun(this.models[k], k, loadout); /* r26 weapon finish, suppressor, PEQ */
    this.arms = new FPViewArms(this.vs, gc, sc, loadout.sleeves === 'rolled', loadout.uniform === 'multicam');
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: spr, color: 0xffc070, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); this.flash.scale.setScalar(0.25); this.flash.visible = false; this.root.add(this.flash);
    this.mlight = new THREE.PointLight(0xffb060, 0, 14, 1.4); G.scene.add(this.mlight);
    this.vmLight = new THREE.PointLight(0xffb060, 0, 3, 1.5); this.vs.add(this.vmLight);
    this.bc = new BodycamFeel(this);
    this.select(0);
  }
  get cur() { return this.list[this.idx]; }
  get def() { return WEAPONS[this.cur]; }
  inspect(v) { return this.bc ? this.bc.trigger(v) : false; }
  _resetMag(gr) {
    if (!gr || !gr.userData) return;
    const mg = gr.userData.mag;
    if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); if (mg.userData.restRot) mg.rotation.copy(mg.userData.restRot); }
    const act = gr.userData.act;
    if (act) { act.chK = 0; act.rackK = 0; }
  }
  bump(y = 0, z = 0, rx = 0, rz = 0) {
    this.rlBump.y += y; this.rlBump.z += z; this.rlBump.rx += rx; this.rlBump.rz += rz;
  }
  select(i) { if (!this.list[i]) return; this.bc && this.bc.onSwap(); if (this.rl) { this._resetMag(this.models[this.cur]); this.rl = null; } this.idx = i; for (const k of this.list) this.models[k].visible = k === this.cur; this.reloadT = 0; this.equipT = 0.45; AU.play('mc_slide2', { vol: 0.4 }); }
  swap() { this.select((this.idx + 1) % this.list.length); }
  // r26: always-normal, crisp tactical reload regardless of damage taken / HP / combat state.
  // Faster tactical reload when a round is still chambered (no bolt/slide/charging-handle rack); full dry reload on empty.
  reload() {
    const s = this.state[this.cur], d = this.def;
    if (this.rl || s.ammo >= d.mag || s.reserve <= 0) return;
    this.bc && this.bc.cancel();
    const base = d.reload;
    const empty = s.ammo === 0;
    const style = d.rlStyle || (d.shotgun ? 'shotgun' : d.slot === 'side' ? 'pistol' : 'ar');
    let dur2 = empty ? base : base * 0.78;
    let ph = empty
      ? { a: 0.11, b: 0.73, rk0: 0.74, rk1: 0.91 }
      : { a: 0.12, b: 0.84, rk0: 0.84, rk1: 0.84 };
    if (d.shotgun) {
      const need = Math.min(d.mag - s.ammo, s.reserve);
      const per = 0.36, pre = 0.28, rk = empty ? 0.48 : 0, post = 0.22;
      dur2 = pre + need * per + rk + post;
      ph = { a: pre / dur2, b: (pre + need * per) / dur2, rk0: (pre + need * per) / dur2, rk1: (pre + need * per + rk) / dur2, n: need, need };
    }
    this.rl = { t: 0, dur: dur2, st: 1, misses: 0, done: {}, empty, ph, style };
    this.reloadT = dur2;
    this.lastReloadState = 1;
    // Immediate crisp mag-release / latch click
    if (!d.shotgun) {
      AU.play('mc_dry', { vol: 0.34, rate: d.slot === 'side' ? 1.95 : 1.7 });
      this.bump(-0.005, 0.004, -0.025, 0.03);
    }
  }
  clank() { AU.play('mc_magin1', { vol: 0.45, rate: 1.65, offset: 0.0, dur: 0.1 }); }
  animReload(dt, gr) {
    const r = this.rl, d = this.def; if (!r) return { rot: 0, tilt: 0, k: 0 };
    if (G.rlFreeze != null) r.t = r.dur * G.rlFreeze; else r.t += dt;
    const k = Math.max(0, Math.min(1, r.t / r.dur));
    const mag = gr.userData.mag;
    const act = gr.userData.act;
    const style = r.style;
    const once = (n, f) => { if (!r.done[n]) { r.done[n] = 1; f(); } };

    // Phase timing for magazine-fed weapons
    const out = { x: 0, y: 0, z: 0, rx: 0, vis: true };
    const dropEnd = r.empty ? 0.22 : 0.26;
    const fetchEnd = r.empty ? 0.42 : 0.48;
    const seatEnd = r.ph.b; // 0.73 on empty, 0.84 on tactical

    if (!d.shotgun) {
      // HK MP5: on empty reload, lock cocking handle open at start before mag swap, then HK SLAP at rk0!
      if (style === 'hk' && act) {
        if (r.empty) {
          if (k < 0.10) act.chK = sm(k / 0.10);
          else if (k < r.ph.rk0 + 0.07) act.chK = 1;
          else act.chK = Math.max(0, 1 - sm((k - (r.ph.rk0 + 0.07)) / 0.05));
        } else {
          act.chK = 0;
        }
      }
      // AK-74M: on empty reload, cycle steel bolt carrier during charging handle rack
      if (style === 'ak' && act) {
        if (r.empty && k >= r.ph.rk0 && k <= r.ph.rk1) {
          const u = (k - r.ph.rk0) / Math.max(0.01, r.ph.rk1 - r.ph.rk0);
          act.rackK = u < 0.55 ? sm(u / 0.55) : Math.max(0, 1 - sm((u - 0.55) / 0.28));
        } else act.rackK = 0;
      }

      const rel = r.empty ? 0.07 : 0.16;
      if (k < dropEnd) {
        // Stage 1: Mag release & strip / free-drop
        if (k < rel) {
          const t = sm(k / rel);
          if (!r.empty) {
            out.y = -0.045 * t;
            if (style === 'ak') out.rx = -0.28 * t; // rock forward out of lug
          } else {
            out.y = -0.012 * t;
          }
        } else {
          const t = sm((k - rel) / (dropEnd - rel));
          out.y = (r.empty ? -0.012 : -0.045) - 0.21 * t;
          out.x = -0.032 * t;
          out.z = style === 'pistol' ? 0.025 * t : 0.012 * t;
          if (style === 'ak') out.rx = -0.28 - 0.24 * t;
          out.vis = t < 0.15; // dropped world mag takes over visually
          if (mag) once('drop', () => {
            dropMag(gr, mag, r.empty);
            AU.play(d.slot === 'side' ? 'mc_magout2' : 'mc_magout1', { vol: 0.68, rate: style === 'hk' ? 1.15 : 1.0 });
            this.bump(-0.008, 0.003, -0.035, 0.025);
          });
        }
      } else if (k < fetchEnd) {
        // Stage 2: Support hand draws fresh mag from belt/carrier pouch
        const t = sm((k - dropEnd) / (fetchEnd - dropEnd));
        out.vis = t > 0.28;
        out.y = -0.24 + t * 0.135;
        out.x = -(1 - t) * 0.065;
        out.z = (1 - t) * (style === 'pistol' ? 0.055 : 0.04);
        if (style === 'ak') out.rx = -0.42 * (1 - t * 0.35);
        if (t > 0.35) once('pouch', () => Foley.play('reloadEnd', { vol: 0.45, gap: 0.1 }));
      } else if (k < seatEnd) {
        // Stage 3: Align magazine to magwell and drive home with authoritative lock-in bump
        const t = (k - fetchEnd) / (seatEnd - fetchEnd);
        if (t < 0.45) {
          // Align to magwell mouth
          const u = sm(t / 0.45);
          out.y = -0.105 + u * 0.045;
          out.x = -0.008 * (1 - u);
          out.z = (style === 'pistol' ? 0.018 : 0.01) * (1 - u);
          if (style === 'ak') out.rx = -0.27;
        } else if (t < 0.80) {
          // Firm insertion up into magwell
          const u = sm((t - 0.45) / 0.35);
          out.y = -0.06 * (1 - u);
          if (style === 'ak') out.rx = -0.27 * (1 - u); // rock back into lock!
          if (u > 0.72) once('seat', () => {
            AU.play(d.slot === 'side' ? 'mc_magin2' : 'mc_magin1', { vol: 0.82, rate: style === 'ak' ? 0.9 : style === 'hk' ? 1.12 : 1.0 });
            if (style === 'ak' || style === 'ar') AU.play('mc_dry', { vol: 0.28, rate: 1.45 });
            this.bump(0.014, -0.006, 0.055, -0.04);
          });
        } else {
          // Locked flush — brief seated settle
          out.y = 0; out.rx = 0;
        }
      } else if (r.empty && k >= r.ph.rk0) {
        // Stage 4 (empty reload only): Bolt release / HK slap / AK charging rack / Pistol slide rack
        const u = (k - r.ph.rk0) / Math.max(0.01, r.ph.rk1 - r.ph.rk0);
        if (style === 'hk' && u >= 0.42) {
          once('rack', () => {
            actRelease(gr);
            AU.play('mc_slide2', { vol: 0.82, rate: 1.22 });
            AU.play('fd_barge1', { vol: 0.16, rate: 2.3 });
            this.bump(-0.018, 0.012, -0.065, 0.11); // iconic HK slap downward-left snap!
          });
        } else if (style === 'ak' && u >= 0.35) {
          once('rackBack', () => {
            AU.play('mc_slide2', { vol: 0.72, rate: 0.82 });
            this.bump(-0.006, 0.016, 0.04, -0.06);
          });
          if (u >= 0.72) once('rack', () => {
            actRelease(gr);
            AU.play('mc_magin1', { vol: 0.55, rate: 1.25, dur: 0.14 });
            this.bump(0.010, -0.012, -0.04, 0.05);
          });
        } else if (style === 'ar' && u >= 0.48) {
          once('rack', () => {
            actRelease(gr);
            AU.play('mc_slide2', { vol: 0.78, rate: 1.08 });
            AU.play('mc_dry', { vol: 0.32, rate: 1.3 });
            this.bump(0.008, -0.010, 0.035, -0.075); // crisp bolt-catch slap jolt
          });
        } else if (style === 'pistol' && u >= 0.45) {
          once('rack', () => {
            actRelease(gr);
            AU.play('mc_slide2', { vol: 0.76, rate: 1.15 });
            this.bump(-0.007, 0.014, 0.045, -0.05);
          });
        }
      }

      if (mag) {
        mag.visible = out.vis;
        mag.position.set(mag.userData.rest.x + out.x, mag.userData.rest.y + out.y, mag.userData.rest.z + out.z);
        if (mag.userData.restRot) mag.rotation.set(mag.userData.restRot.x + out.rx, mag.userData.restRot.y, mag.userData.restRot.z);
      }
    } else if (r.empty && k >= r.ph.rk0) {
      // Shotgun empty reload: crisp two-stage pump fore-end rack
      const u = (k - r.ph.rk0) / Math.max(0.01, r.ph.rk1 - r.ph.rk0);
      if (u >= 0.12) once('pumpBack', () => {
        AU.play('mc_slide2', { vol: 0.72, rate: 0.74 });
        this.bump(-0.008, 0.018, 0.045, -0.04);
      });
      if (u >= 0.58) once('pumpFwd', () => {
        AU.play('mc_magin1', { vol: 0.58, rate: 1.15, dur: 0.15 });
        this.bump(0.010, -0.016, -0.04, 0.03);
      });
    }

    return { rot: Math.sin(k * Math.PI), tilt: 0.32, k };
  }
  tryFire(held, pressed, P) {
    const d = this.def, s = this.state[this.cur]; if (this.cool > 0 || this.reloadT > 0 || this.equipT > 0.1) return false; if (!(d.auto ? held : pressed)) return false;
    if (s.ammo <= 0) { if (pressed) AU.play('mc_dry', { vol: 0.6 }); return false; }
    this.bc && this.bc.cancel(); s.ammo--; this.cool = 60 / d.rpm; this.shots++; G.stats.shots++; this.kick = 1; this.flashT = 0.05;
    { const sup = this.lo && this.lo.suppressor === 'on'; AU.play(d.snd[(Math.random() * d.snd.length) | 0], { vol: sup ? 0.62 : 1.15, rate: (d.sndRate || 1) * (sup ? 0.82 : 1), verb: sup ? 0.4 : 0.75 }); } /* r26 suppressed: quieter, duller report */
    const cam = G.camera; const o = cam.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(); const f = this.aimDir(cam, o);
    const right = new THREE.Vector3().crossVectors(f, cam.up).normalize(); const up = new THREE.Vector3().crossVectors(right, f);
    const spread = d.spread * (1 - this.ads * 0.75) * (P.moving ? 1.8 : 1) * (d.shotgun ? 1 : 1);
    let anyHit = false;
    const netRays = [];
    for (let i = 0; i < (d.pellets || 1); i++) { dir.copy(f).addScaledVector(right, (Math.random() - 0.5) * 2 * spread).addScaledVector(up, (Math.random() - 0.5) * 2 * spread).normalize(); netRays.push([+dir.x.toFixed(4), +dir.y.toFixed(4), +dir.z.toFixed(4)]); if (this.hitscan(o, dir, d.dmg)) anyHit = true; }
    if (G.onPlayerShoot) G.onPlayerShoot({ ox: +o.x.toFixed(3), oy: +o.y.toFixed(3), oz: +o.z.toFixed(3), dx: netRays[0][0], dy: netRays[0][1], dz: netRays[0][2], rays: netRays, weapon: this.cur });
    if (anyHit) { this.hits++; G.stats.hits++; }
    P.recoil(d.recoil * (1 - this.ads * 0.35));
    // shell
    actFire(this, this.models[this.cur], s.ammo);
    emit('gunshot', o.x, o.z, { loud: 30, player: true });
    return true;
  }
  // where the gun actually points: the sight line (rear sight forward along the bore) projected through the viewmodel camera,
  // un-projected through the world camera, so hits land where the sights are on screen at hip and at ADS.
  sightNDC() { const gr = this.models && this.models[this.cur]; if (!gr || !G.vmCam || !gr.userData.sight) return null; gr.updateMatrixWorld(true); G.vmCam.updateMatrixWorld(true); const p = gr.localToWorld(gr.userData.sight.clone().add(gr.userData.sightDir ? gr.userData.sightDir.clone().multiplyScalar(200) : new THREE.Vector3(0, 0, -200))); return p.project(G.vmCam); }
  aimDir(cam, o) { const f = cam.getWorldDirection(new THREE.Vector3()); const n = this.sightNDC(); if (!n || n.z > 1 || Math.abs(n.x) > 0.9 || Math.abs(n.y) > 0.9) return f; return new THREE.Vector3(n.x, n.y, 0.5).unproject(cam).sub(o).normalize(); }
  hitscan(o, dir, dmg) {
    const rc = new THREE.Raycaster(o, dir, 0.05, 90); const targets = G.solids.concat(G.hitboxes || [], G.coopHitboxes || []); const h = rc.intersectObjects(targets, false)[0];
    if (!h) return false;
    const tm = h.object.userData.teammate;
    if (tm && !tm.dead) {
      const part = h.object.userData.part || 'torso';
      if (tm.takeBloodHit) tm.takeBloodHit(h.point, dir, part); else fx.blood(h.point, dir, { part });
      const ffDmg = Math.max(2, Math.round((dmg * (h.object.userData.mult || 1)) / 5));
      if (G.onFriendlyFireHit) G.onFriendlyFireHit(tm, ffDmg, part, h.point, o);
      return false;
    }
    const per = h.object.userData.person;
    if (per) {
      const part = h.object.userData.part || 'chest';
      const dealt = dmg * (h.object.userData.mult || 1);
      const fatal = (per.hp - dealt) <= 0;
      if (!G.isCoopClient) per.takeHit(dealt, dir, h.point, part);
      else if (per.attachWoundForHit) per.attachWoundForHit(h.point, dir, part);
      fx.blood(h.point, dir, { part, heavy: fatal });
      return per.kind === 'robber';
    }
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate(); fx.impact(h.point, n); return false;
  }
  animHand(gr, dt) {
    const U = gr.userData, lh = U.lh, rest = U.lhRest, r = this.rl, d = this.def; if (!lh) return; if (U.pump && U.pump.userData.rest && !(r && r.t / r.dur >= r.ph.rk0 && r.t / r.dur < r.ph.rk1)) U.pump.position.copy(U.pump.userData.rest); const f = Math.min(1, dt * 18);
    const le = (e, t, k) => { e.x += (t.x - e.x) * k; e.y += (t.y - e.y) * k; e.z += (t.z - e.z) * k; };
    if (!r) { lh.position.lerp(rest.p, f); le(lh.rotation, rest.r, f); if (U.shell) U.shell.visible = false; if (U.pump) U.pump.position.copy(U.pump.userData.rest); return; }
    const k = Math.min(1, r.t / r.dur); const tp = new THREE.Vector3(), tr = new THREE.Euler(0.15, 0, 0);
    let hold;
    if (U.mag && U.magBottom) {
      const off = U.mag.position.clone().sub(U.mag.userData.rest).applyEuler(U.c.rotation);
      hold = U.magBottom.clone().add(off).add(new THREE.Vector3(-0.024, 0.032, 0.0));
    } else {
      const P = r.ph, n = Math.max(1, P.n || 1);
      const cyc = k > P.a && k < P.b ? ((k - P.a) / (P.b - P.a) * n) % 1 : 0;
      const push = Math.sin(Math.min(1, cyc / 0.72) * Math.PI);
      hold = (U.load || U.sup).clone().add(new THREE.Vector3(-0.012, -0.065 + push * 0.062, 0.028 - push * 0.015));
      if (U.shell) U.shell.visible = k > P.a && k < P.b && cyc < 0.68;
      if (cyc > 0.56 && cyc < 0.72) {
        const si = Math.floor((k - P.a) / (P.b - P.a) * n), id = 's' + si;
        if (!r.done[id]) {
          r.done[id] = 1;
          const sa = this.state[this.cur];
          if (sa.ammo < d.mag && sa.reserve > 0) {
            sa.ammo++; sa.reserve--;
            AU.play('mc_magin1', { vol: 0.56, rate: 1.32, dur: 0.14 });
            AU.play('mc_dry', { vol: 0.24, rate: 1.75 });
            this.bump(0.009, -0.004, 0.03, -0.02);
          }
        }
      }
    }
    const style = r.style || (d.shotgun ? 'shotgun' : d.slot === 'side' ? 'pistol' : 'ar');
    const rack = d.slot === 'side' && U.sight
      ? U.sight.clone().add(new THREE.Vector3(0.006, 0.026, 0.012))
      : style === 'hk'
        ? U.rack.clone().add(new THREE.Vector3(-0.022, 0.012, 0.02))
        : style === 'ak'
          ? U.rack.clone().add(new THREE.Vector3(-0.015, -0.012, 0.04))
          : U.rack.clone().add(new THREE.Vector3(-0.038, -0.008, 0.055));
    const rackR = new THREE.Euler(0.1, 0.2, -1.35);
    const PH = r.ph;
    if (k < PH.a) {
      const t = sm(k / PH.a);
      // HK empty reload: sweep up to cocking handle first before reaching for mag
      if (style === 'hk' && r.empty) tp.copy(rest.p).lerp(rack, t);
      else tp.copy(rest.p).lerp(hold, t);
    } else if (k < PH.b) {
      tp.copy(hold);
    } else if ((!r.empty && !d.shotgun) || (d.shotgun && PH.rk1 <= PH.rk0)) {
      const t = sm(Math.min(1, (k - PH.b) / Math.max(0.04, 1 - PH.b)));
      tp.copy(hold).lerp(rest.p, t); tr.copy(rest.r);
    } else if (k < PH.rk1) {
      const t = (k - PH.rk0) / Math.max(0.01, PH.rk1 - PH.rk0);
      if (d.shotgun) {
        const stroke = Math.sin(t * Math.PI);
        tp.copy(rest.p); tp.z += stroke * 0.085; tr.copy(rest.r);
        if (U.pump) {
          const pm = U.pump, par = pm.parent; gr.updateMatrixWorld(true);
          const g0 = gr.worldToLocal(par.localToWorld(pm.userData.rest.clone()));
          g0.z += stroke * 0.085;
          pm.position.copy(par.worldToLocal(gr.localToWorld(g0)));
        }
      } else if (style === 'hk') {
        // Iconic HK slap: hand rises above cocking handle then slaps sharply downward
        tp.copy(hold).lerp(rack, sm(Math.min(1, t * 2.4)));
        if (t > 0.36) tp.y -= Math.sin(Math.min(1, (t - 0.36) / 0.5) * Math.PI) * 0.055;
        tr.copy(rackR);
      } else {
        tp.copy(hold).lerp(rack, sm(Math.min(1, t * 2.5)));
        tp.z += Math.max(0, Math.sin((t - 0.35) / 0.65 * Math.PI)) * (style === 'ak' ? 0.058 : 0.042);
        tr.copy(rackR);
      }
    } else {
      const t = sm((k - PH.rk1) / Math.max(0.02, 1 - PH.rk1));
      tp.copy(d.shotgun ? rest.p : rack).lerp(rest.p, t); tr.copy(rest.r);
    }
    lh.position.lerp(tp, Math.min(1, dt * 24)); le(lh.rotation, tr, Math.min(1, dt * 16));
  }
  update(dt, P, IN) {
    const d = this.def; this.cool = Math.max(0, this.cool - dt); this.equipT = Math.max(0, this.equipT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const s = this.state[this.cur]; const need = d.mag - s.ammo; const take = Math.min(need, s.reserve); s.ammo += take; s.reserve -= take; this.rl = null; this._resetMag(this.models[this.cur]); } }
    const wantAds = IN.ads && this.reloadT <= 0 && !P.sprinting; this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * 14);
    this.kick = Math.max(0, this.kick - dt * 9);
    const sway = G.settings.sway; const lagK = sway ? 1 : 0;
    this.lag.x += (-P.yawVel * 0.012 * lagK - this.lag.x) * Math.min(1, dt * 10); this.lag.y += (-P.pitchVel * 0.012 * lagK - this.lag.y) * Math.min(1, dt * 10);
    for (const m of GUN_MATS) m.envMapRotation.set(-P.pitch, -P.yaw, 0, 'YXZ');
    const gr = this.models[this.cur]; const UU = gr.userData; const hp = UU.hip.toArray(), ap = UU.ads.toArray(); const a = this.ads; this.lag.x = Math.max(-0.025, Math.min(0.025, this.lag.x)); this.lag.y = Math.max(-0.025, Math.min(0.025, this.lag.y));
    const bob = sway ? P.bob : 0; const br = 0; /* r22: replaced by the living figure-8 breathing in live() */
    const R = this.animReload(dt, gr); const rl = R.rot * R.tilt * 1.4; const eq = this.equipT / 0.45;
    const rlIn0 = this.rl ? sm(Math.min(1, this.rl.t / 0.22, Math.max(0, (this.rl.dur - this.rl.t) / (d.rlHip ? 0.18 : 0.26)))) : 0;
    const bd = Math.exp(-dt * 18); this.rlBump.y *= bd; this.rlBump.z *= bd; this.rlBump.rx *= bd; this.rlBump.rz *= bd;
    gr.position.set(hp[0] + (ap[0] - hp[0]) * a + this.lag.x * (1 - a * 0.7) + Math.cos(P.bobPhase) * bob * 0.6 * (1 - a), hp[1] + (ap[1] - hp[1]) * a + this.lag.y * (1 - a * 0.7) - Math.abs(Math.sin(P.bobPhase)) * bob * (1 - a * 0.8) + br + rlIn0 * 0.048 + this.rlBump.y - eq * 0.2 - (G.lowK || 0) * 0.13 + (P.sprinting ? -0.04 : 0) - Math.max(0, -P.pitch - 0.8) * 0.22 * (1 - a), hp[2] + (ap[2] - hp[2]) * a + this.kick * (d.shotgun ? 0.07 : 0.04) + rlIn0 * 0.09 + this.rlBump.z); gr.position.x -= rlIn0 * 0.075; if (d.rlHip) { gr.position.x += (d.rlHip[0] - d.hip[0]) * rlIn0; gr.position.y += (d.rlHip[1] - d.hip[1]) * rlIn0; gr.position.z += (d.rlHip[2] - d.hip[2]) * rlIn0; } this.rlIn0 = rlIn0;
    const rlc = Math.min(1, Math.abs(rl)) * (this.rl ? 1 : 0), rlIn = this.rl ? sm(Math.min(1, this.rl.t / 0.22, Math.max(0, (this.rl.dur - this.rl.t) / 0.24))) : 0;
    const cantZ = d.shotgun ? -0.78 : d.slot === 'side' ? -0.58 : -0.68;
    const cantY = d.slot === 'side' ? 0.62 : d.shotgun ? 0.28 : 0.42;
    gr.rotation.set((UU.adsPitch || 0) * a + (d.hipPitch || 0) * (1 - a) + this.kick * (d.shotgun ? 0.14 : 0.08) + rlIn * (d.shotgun ? 0.16 : 0.10) + rlc * 0.03 + this.rlBump.rx + this.lag.y * 2 + (P.sprinting ? -0.5 : 0) + eq * 0.6 - (G.lowK || 0) * 0.55, this.lag.x * 2 + (P.sprinting ? 0.6 : 0) + rlIn * cantY, -P.leanRoll * 0.4 + rlIn * cantZ - rlc * 0.04 + this.rlBump.rz);
    if (this.rl && this.rl.empty && d.slot === 'side') { const kk = this.rl.t / this.rl.dur; const w2 = sm(Math.max(0, Math.min(1, (kk - 0.72) / 0.06))) * sm(Math.max(0, Math.min(1, (0.95 - kk) / 0.06))); gr.rotation.y -= 0.85 * w2; gr.rotation.z += 0.55 * w2; } // rack: gun turned right, slide top up for the overhand hand
    if (G.cqcAnim) { G.cqcAnim.t += dt; const t = G.cqcAnim.t; const k = Math.sin(Math.min(1, t / 0.6) * Math.PI); gr.position.y -= 0.35 * k; gr.rotation.z += 1.2 * k * (t < 0.3 ? t / 0.3 : 1); if (t > 0.6) G.cqcAnim = null; }
    // r23 look-down side-tuck: pitching down past ~26 deg, the operator moves the weapon off to the right and cants it
    // (roll + slight muzzle-out yaw) so the receiver / stock / barrel stay clear of the chest, plate carrier and legs.
    // The FP arms are IK-solved onto the gun grips right after this, so the hands ride along with the tuck.
    // The old hip look-down drop (which sank the gun into the bottom of the carrier) is undone as the tuck comes in.
    // Skipped in the knife-grab guard pose / struggle.
    { const LD = this.ld || (this.ld = { k: 0 }); const guard = !!(G.struggle || G.guardOn);
      const dn = Math.min(1, Math.max(0, (-P.pitch - 0.45) / 0.9)); const tgt = guard ? 0 : dn * dn * (3 - 2 * dn);
      LD.k += (tgt - LD.k) * Math.min(1, dt * 14); if (LD.k < 0.0005) LD.k = 0; const k = LD.k; this.ldK = +k.toFixed(3);
      if (k > 0 && !guard) { const T = window.LDW || null; const side = d.slot === 'side';
        const C = T || (side ? { x: 0.14, y: 0.11, z: 0.05, rx: 0.0, ry: -0.25, rz: -0.5 } : d.shotgun ? { x: 0.22, y: 0.02, z: 0.16, rx: 0.35, ry: -0.3, rz: -1.0 } : { x: 0.18, y: 0.03, z: 0.06, rx: 0.0, ry: -0.32, rz: -0.95 });
        const ak = 1 - a * (C.adsKeep ?? 0.1); /* ADS tucks a bit less so the sight picture stays usable */
        gr.position.x += C.x * k * ak; gr.position.y += C.y * k * ak + Math.max(0, -P.pitch - 0.8) * 0.22 * (1 - a) * k; gr.position.z += C.z * k * ak;
        gr.rotation.x += C.rx * k * ak; gr.rotation.y += C.ry * k * ak; gr.rotation.z += C.rz * k * ak; } }
    this.animHand(gr, dt); animAction(this, gr, dt); { const U2 = gr.userData, L = U2.lh, r2 = this.rl; const k2 = r2 ? r2.t / r2.dur : 0; const R0 = L.userData.rest; if (r2 && r2.empty && k2 >= r2.ph.rk0 && k2 < r2.ph.rk1 && d.slot === 'side') { L.userData.f = new THREE.Vector3(0.8, 0.35, 0.3); L.userData.t = new THREE.Vector3(0, 0.1, 1); L.userData.curl = { index: [1.0, 1.1, 0.6], middle: [1.05, 1.15, 0.6], ring: [1.1, 1.15, 0.6], pinky: [1.1, 1.1, 0.6], thumb: [0.4, 0.5, 0.3] }; L.userData.aim = null; } else if (r2 && k2 > 0.06 && k2 < r2.ph.b && !d.shotgun) { L.userData.f = new THREE.Vector3(0.3, -0.35, -0.9); L.userData.t = new THREE.Vector3(0, 0.9, -0.3); L.userData.curl = { index: [1.25, 1.3, 0.9], middle: [1.3, 1.35, 0.9], ring: [1.3, 1.35, 0.9], pinky: [1.3, 1.35, 0.9], thumb: [0.5, 0.5, 0.3] }; L.userData.aim = null; } else { L.userData.f = R0.f; L.userData.t = R0.t; L.userData.curl = R0.curl; L.userData.aim = R0.aim; } if (U2.shell) U2.shell.position.copy(L.position); if (U2.trig && d.slot === 'side') { const Rr = U2.rh.userData, r0 = Rr.rest, on = this.ads > 0.6 || this.cool > 0; if (on) { Rr.curl = { ...r0.curl, index: [0.75, 0.95, 0.45] }; Rr.aim = { ...(r0.aim || {}), index: [U2.trig.x + 0.012, U2.trig.y, U2.trig.z + 0.02] }; } else { Rr.curl = r0.curl; Rr.aim = r0.aim; } } }
    if (this.bc) this.bc.update(dt, P, IN, gr, a);
    if (G.vmCam && G.vmFovBase) { const z0 = (d.vmFov || 1) + ((d.vmFovAds || 1) - (d.vmFov || 1)) * this.ads; const want = G.vmFovBase * (z0 + (1 - z0) * (d.rlHip ? this.rlIn0 || 0 : 0)); if (Math.abs(G.vmCam.fov - want) > 0.01) { G.vmCam.fov = want; G.vmCam.updateProjectionMatrix(); } }
    this.arms.o.visible = this.root.visible; { const r0 = d.armRoot || [0, -0.2, -0.11], r1 = d.armRootAds || r0, aa = this.ads; this.arms.o.position.set(r0[0] + (r1[0] - r0[0]) * aa, r0[1] + (r1[1] - r0[1]) * aa, r0[2] + (r1[2] - r0[2]) * aa); } this.arms.shoulderIn = d.shoulderIn || 0; { const aa = this.ads, lr = (a0, a1) => (a0 ? [0, 1, 2].map((i) => a0[i] + ((a1 || a0)[i] - a0[i]) * aa) : null); const oR = lr(d.shR, d.shRAds), oL = lr(d.shL, d.shLAds); this.arms.shOff = oR || oL ? { R: oR, L: oL } : null; } /* ld15: bladed stance - right shoulder sits further back than the left, so the trigger arm is not folded shut */ this.arms.LDdeg = d.slot === 'side' ? 36 : 30; { { const hs = (this.def && this.def.handScale) || 0.88, BB = this.arms.B; if (BB.handR) BB.handR.scale.setScalar(hs); if (BB.handL) BB.handL.scale.setScalar(hs); } /* rig hand is ~12% oversized (75 mm knuckle span, 25 mm fingers): 0.88 on every gun */ const G5 = GRIPS[gr.userData.key]; if (G5 && G5.R && G5.L) { const r5 = this.rl, k5 = r5 ? r5.t / r5.dur : 0; const pumpG = !!(this.def && this.def.shotgun && gr.userData.pump); const off = r5 && k5 > 0.03 && k5 < (pumpG ? r5.ph.b - 0.02 : 0.93); /* pump gun: the support hand is back on the forend before the rack (k 0.8-0.92) and racks it with the wrap grip */ this.supW = this.supW == null ? 1 : this.supW + ((off ? 0 : 1) - this.supW) * Math.min(1, dt * 14); const trg = this.ads > 0.6 || this.cool > 0 ? 1 : 0; this.trigW = (this.trigW || 0) + (trg - (this.trigW || 0)) * Math.min(1, dt * 16); const U5 = gr.userData; let so = null; if (pumpG) { const pm = gr.userData.pump; gr.updateMatrixWorld(true); const pw = gr.worldToLocal(pm.getWorldPosition(new THREE.Vector3())); if (!pm.userData.restG || (!r5 && !(U5.act && U5.act.pt < 0.6))) pm.userData.restG = pw.clone(); /* not while the fore-end is cycling after a shot */ so = pw.sub(pm.userData.restG); /* support hand rides with the pump, in gun space */ } else so = U5.lhRest && this.supW > 0.98 ? U5.lh.position.clone().sub(U5.lhRest.p) : null; this.arms.solveGrip(gr, G5, { trig: this.trigW, supW: this.supW, supOff: so }); } else this.arms.solve(gr); }
    // muzzle flash
    this.flashT -= dt; const on = this.flashT > 0; this.flash.visible = on;
    if (on) { const m = gr.position.clone().add(new THREE.Vector3(0, UU.sight.y - 0.025, UU.bb.min.z - 0.03)); this.flash.position.copy(m); this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar((0.18 + Math.random() * 0.12) * (this.lo && this.lo.suppressor === 'on' ? 0.45 : 1)); if (UU.supLen) this.flash.position.z -= UU.supLen; } /* r26: flash at the suppressor crown, smaller */
    // r22 operator living feel: breathing figure-8, adrenaline tremor, damped weight-settle, gear foley
    this.live(dt, P, gr, a);
    this.mlight.intensity = on ? 30 : 0; this.vmLight.intensity = on ? 6 : 0; if (on) { G.camera.getWorldPosition(this.mlight.position); this.mlight.position.addScaledVector(G.camera.getWorldDirection(DUMMY), 0.6); }
    this.vmLight.position.set(0, 0, -0.6);
    updDebris(dt);
  }
  // r22: natural idle breathing (figure-8 sway) on the weapon + FP arms, deeper and with a subtle adrenaline micro-tremor
  // after sprinting / taking damage / low HP (steadier, still present, in ADS); damped-spring weight settle after reload, swap,
  // crouch/stand, lean and sprint stop; procedural gear foley on those same transitions. Skipped entirely during the knife grab.
  live(dt, P, gr, a) {
    const t = G.time; dt = Math.min(dt, 0.05); const LV = this.lv || (this.lv = { ph: Math.random() * 6, adr: 0, sprintT: 0, sp: { x: 0, y: 0, p: 0 }, sv: { x: 0, y: 0, p: 0 }, prev: null, hx: 0, hy: 0, heavyT: 0, adsW: false });
    if (G.struggle || G.guardOn) { LV.prev = null; return; }
    const hp = P.hp ?? 100; const cr = !!P.crouching, ln = (P.lean || 0) > 0.5 ? 1 : (P.lean || 0) < -0.5 ? -1 : 0, spr = !!P.sprinting, rl = !!this.rl, ad = a > 0.5;
    if (spr) LV.sprintT += dt; 
    // adrenaline: builds while sprinting, spikes on damage / low HP, decays over a few seconds
    let adrT = 0; if (LV.sprintT > 1.2) adrT = Math.min(1, (LV.sprintT - 1.2) / 2.5) * 0.8; if (hp < 45) adrT = Math.max(adrT, 0.45 + (45 - hp) / 45 * 0.4);
    if (LV.prev && hp < LV.prev.hp - 0.5) { LV.adr = Math.min(1, LV.adr + 0.55); LV.hitAt = t; }
    LV.adr += (adrT - LV.adr) * Math.min(1, dt * (adrT > LV.adr ? 2.5 : 0.35));
    const adr = LV.adr;
    // breathing: ~14 breaths/min at rest, up to ~24 under adrenaline; figure-8 (x at breath rate, y at twice the rate)
    const rate = 1.45 + adr * 1.05; LV.ph += dt * rate; const amp = (1 + adr * 0.9) * (1 - a * 0.62) * (G.settings.sway === false ? 0.6 : 1);
    const bx = Math.sin(LV.ph) * 0.0017 * amp, by = Math.sin(LV.ph * 2 + 0.6) * 0.0013 * amp;
    const bp = Math.sin(LV.ph + 0.4) * 0.0035 * amp, broll = Math.sin(LV.ph * 0.5 + 1.1) * 0.0025 * amp;
    // adrenaline micro-tremor: two incommensurate fast sines, smoothed; calmer while holding ADS
    const trA = adr * 0.00055 * (1 - a * 0.55); const hx = (Math.sin(t * 29.3) + 0.6 * Math.sin(t * 41.7 + 1.3)) * trA, hy = (Math.sin(t * 33.1 + 0.5) + 0.6 * Math.sin(t * 24.9)) * trA;
    LV.hx += (hx - LV.hx) * Math.min(1, dt * 30); LV.hy += (hy - LV.hy) * Math.min(1, dt * 30);
    // transitions -> spring impulses (velocity kicks) + foley
    const pv = LV.prev; const imp = (x, y, p) => { LV.sv.x += x; LV.sv.y += y; LV.sv.p += p; };
    if (pv) {
      if (pv.rl && !rl) { imp(0.01, -0.07, -0.35); Foley.play('reloadEnd', { vol: 0.8, gap: 0.3 }); }
      if (pv.cur !== this.cur) { imp(0.0, -0.05, 0.25); }
      if (pv.eq && !this.equipT && pv.cur === this.cur && t - (LV.swapAt ?? -9) > 0.2) { imp(-0.012, -0.05, -0.3); }
      if (pv.cr !== cr) { imp(0, cr ? -0.075 : 0.06, cr ? 0.22 : -0.18); Foley.play(cr ? 'crouch' : 'stand', { vol: 0.85, gap: 0.25 }); }
      if (pv.ln !== ln) { imp(ln > pv.ln ? -0.03 : 0.03, -0.012, 0); Foley.play('lean', { vol: 0.7, gap: 0.3 }); }
      if (pv.spr && !spr) { imp(0, -0.06, 0.3); }
      if (!pv.ad && ad) { imp(0, -0.018, -0.12); Foley.play('adsin', { vol: 0.8, gap: 0.25 }); }
      if (pv.ad && !ad) { imp(0, -0.012, 0.08); Foley.play('adsout', { vol: 0.7, gap: 0.25 }); }
      if (pv.cur !== this.cur) { LV.swapAt = t; Foley.play('swap', { vol: 0.8, gap: 0.25, delay: 0.12 }); }
    }
    if (!spr && pv && pv.spr) { if (LV.sprintT > 3.2) { Foley.play('heavy', { vol: 0.9, k: Math.min(1, LV.sprintT / 7), gap: 4 }); LV.heavyT = t; } LV.sprintT = 0; }
    if (hp < 35 && !P.dead && t - LV.heavyT > 5.5 && t - (LV.hitAt ?? -9) > 1.5) { LV.heavyT = t; Foley.play('heavy', { vol: 0.8, k: 0.6 }); }
    LV.prev = { hp, cr, ln, spr, rl, ad, cur: this.cur, eq: this.equipT > 0 };
    // damped spring (under-damped: one soft overshoot, like steel settling in the hands)
    const w = 15, z = 0.42; for (const k of ['x', 'y', 'p']) { const acc = -w * w * LV.sp[k] - 2 * z * w * LV.sv[k]; LV.sv[k] += acc * dt; LV.sp[k] += LV.sv[k] * dt; }
    const cl = (v, m) => Math.max(-m, Math.min(m, v));
    const sx = cl(LV.sp.x, 0.006), sy = cl(LV.sp.y, 0.009), sp = cl(LV.sp.p, 0.03);
    gr.position.x += bx + LV.hx + sx * (1 - a * 0.5); gr.position.y += by - 0.002 + LV.hy + sy * (1 - a * 0.5); /* -0.002 recentres the old single-sine breath this replaces */
    gr.rotation.x += bp + sp * (1 - a * 0.5); gr.rotation.z += broll + LV.hx * 1.5;
    // (the FP arms are IK-solved onto the gun's grips every frame, so they ride the same breathing / settle motion as the weapon)
    const ao = this.arms && this.arms.o; if (ao && !G.guardOn) { ao.position.y += Math.sin(LV.ph - 0.3) * 0.0016 * amp; }
    G.breathPh = LV.ph; G.breathAdr = adr;
    this.lvDbg = { adr: +adr.toFixed(3), bx: +bx.toFixed(5), by: +by.toFixed(5), sx: +sx.toFixed(5), sy: +sy.toFixed(5), ph: +LV.ph.toFixed(3) };
  }
  debris() { return debrisStats(); }
  debrisStep(t) { debrisStep(t); }
  hud() { const s = this.state[this.cur]; return { name: this.def.name, ammo: s.ammo, reserve: s.reserve, reloading: this.reloadT > 0 }; }
}
