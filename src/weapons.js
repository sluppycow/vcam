import * as THREE from 'three';
import { G, A, raycastSolids, emit } from './state.js';
import { AU } from './audio.js';
import { FPViewArms } from './fpviewarms.js';
import { GRIPS } from './grips.js';
import { Foley } from './actorfoley.js';
import { BodycamFeel } from './bodycamfeel.js';
import { UNIFORM_X, COLOR_X, GLOVE_X, dressGun } from './customize.js'; // r26
import { rigParts, actFire, actRelease, animAction, updDebris, dropMag, debrisStats, debrisStep } from './guncycle.js';
// ---------- particles / impacts ----------
const spr = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const holeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.25, 'rgba(10,8,6,0.95)'); gr.addColorStop(0.5, 'rgba(40,35,30,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export const fx = {
  parts: [], decals: [],
  spawn(pos, vel, color, size, life, grav = 0, add = false) { if (this.parts.length > 160) return; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: spr, color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0.8 })); m.position.copy(pos); m.scale.setScalar(size); G.scene.add(m); this.parts.push({ m, vel, life, max: life, grav, size }); },
  dust(p, n = 10) { for (let i = 0; i < n; i++) this.spawn(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8)), new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.6, (Math.random() - 0.5) * 1.2), 0x8a7f70, 0.35 + Math.random() * 0.4, 1.4 + Math.random(), -0.2); },
  impact(p, n) { for (let i = 0; i < 5; i++) this.spawn(p.clone(), n.clone().multiplyScalar(1.5).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2)), 0xffc070, 0.04, 0.18, 9, true);
    this.spawn(p.clone().addScaledVector(n, 0.05), n.clone().multiplyScalar(0.4), 0x9a9080, 0.25, 0.9, -0.1);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 })); d.position.copy(p).addScaledVector(n, 0.004); d.lookAt(p.clone().add(n)); G.scene.add(d); this.decals.push(d); if (this.decals.length > 50) { const o = this.decals.shift(); G.scene.remove(o); o.material.dispose(); } },
  blood(p, dir) { for (let i = 0; i < 7; i++) this.spawn(p.clone(), dir.clone().multiplyScalar(1.2 + Math.random()).add(new THREE.Vector3((Math.random() - 0.5), Math.random() * 0.8, (Math.random() - 0.5))), 0x5a0505, 0.08 + Math.random() * 0.08, 0.5, 6); },
  update(dt) { for (let i = this.parts.length - 1; i >= 0; i--) { const q = this.parts[i]; q.life -= dt; q.vel.y -= q.grav * dt; q.m.position.addScaledVector(q.vel, dt); q.m.material.opacity = Math.max(0, q.life / q.max) * 0.8; if (q.life <= 0) { G.scene.remove(q.m); q.m.material.dispose(); this.parts.splice(i, 1); } } },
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
  carbine: { name: 'M4A1 CARBINE 5.56', slot: 'primary', model: 'ol_m4a1', mag: 30, rpm: 750, auto: true, dmg: 48, spread: 0.006, recoil: 0.018, snd: ['ffsl_ar1', 'ffsl_ar2', 'ffsl_ar3'], reload: 2.4, hip: [0.02, -0.23, -0.33], rlHip: [0.03, -0.165, -0.37], armRoot: [0, -0.2, -0.05], shR: [0, 0, 0.18], rot: [0, 0, 0], rig: { grip: [-0.001, -0.09, 0.07], palmR: [0.028, -0.062, 0.082], palmL: [-0.006, -0.016, -0.2], trigger: [-0.001, -0.041, 0.027], magwell: [0, -0.02, -0.06], sight: [0, 0.0735, 0.066], rack: [-0.03, 0.0, -0.03], magBottom: [0, -0.178, -0.06], adsD: 0.26 } },
  shotgun: { name: '12GA PUMP SHOTGUN', slot: 'primary', model: 'ol_shotgun', mag: 7, rpm: 75, auto: false, dmg: 22, pellets: 8, spread: 0.045, recoil: 0.05, snd: ['ffsl_ar1'], sndRate: 0.62, reload: 3.0, hip: [0.03, -0.17, -0.24], armRoot: [0, -0.2, -0.19], shR: [0, 0, 0.3], shL: [0, 0, -0.015], rot: [0, 0, 0], shotgun: true, hands: HANDS_SHOTGUN, rig: { grip: [-0.001, -0.087, 0.47], palmR: [0.032, -0.055, 0.475], palmL: [0, -0.05, 0.03], trigger: [-0.001, -0.044, 0.388], sight: [0, 0.051, -0.38], adsEye: [0, 0.072, 0.64], load: [-0.02, -0.06, 0.27], pump: 'Fore_Stock', adsD: 0.27 } },
  pistol: { name: '9MM PM SIDEARM', slot: 'side', model: 'ol_makarov', mag: 8, rpm: 400, auto: false, dmg: 34, spread: 0.009, recoil: 0.03, snd: ['mc_pistol01', 'mc_pistol02', 'mc_pistol03'], reload: 1.7, hip: [0.02, -0.195, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.17, -0.17, -0.5], rot: [0, 0, 0], magFix: [0, -0.012, -0.087], rig: { grip: [0.004, -0.035, 0.012], palmR: [0.025, -0.045, 0.04], palmL: [-0.016, -0.06, 0.04], trigger: [0.005, 0.015, -0.047], magwell: [0.004, -0.06, 0.012], sight: [0.004, 0.0625, 0.03], rack: [0.004, 0.045, 0.02], magBottom: [0.004, -0.078, 0.012], adsD: 0.4 } },
  service: { name: 'STEEL SERVICE PISTOL', slot: 'side', model: 'glock_service', mag: 8, rpm: 300, auto: false, dmg: 42, spread: 0.008, recoil: 0.04, snd: ['ffsl_bersa1', 'ffsl_bersa2'], sndRate: 0.85, reload: 1.9, hip: [0.02, -0.192, -0.41], hipPitch: 0, vmFov: 1.0, vmFovAds: 0.7, armRoot: [0, -0.37, 0.11], armRootAds: [0, -0.31, 0.1], rlHip: [0.17, -0.165, -0.5], rot: [0, 0, 0], rig: { grip: [0, -0.02, 0.07], palmR: [0.017, -0.03, 0.08], palmL: [-0.02, -0.045, 0.075], trigger: [0, 0.005, 0.008], magwell: [0, -0.06, 0.083], sight: [0, 0.0595, 0.08], rack: [0, 0.05, 0.07], magBottom: [0, -0.065, 0.083], adsD: 0.4 } },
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

// gear: shotgun orange wood -> black synthetic furniture (same as the Customize preview). Wood texels, detected by hue, become dark moulded polymer with the same grain.
const gearWoodTex = new WeakMap();
function blackFurniture(tex) { if (!tex || !tex.image) return tex; if (gearWoodTex.has(tex)) return gearWoodTex.get(tex); const im = tex.image; const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const r = a[i], gg = a[i + 1], b = a[i + 2]; if (r > gg * 1.18 && gg > b * 1.1 && r > 40) { const l = 0.3 * r + 0.59 * gg + 0.11 * b; const v = 16 + l * 0.16; a[i] = v; a[i + 1] = v; a[i + 2] = v * 1.06; } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; gearWoodTex.set(tex, t); return t; }
export class Arsenal {
  constructor(loadout) {
    this.vs = G.vmScene; this.list = [loadout.primary, loadout.side].filter((k) => WEAPONS[k]); this.state = {}; this.idx = 0; this.cool = 0; this.reloadT = 0; this.ads = 0; this.kick = 0; this.lag = new THREE.Vector2(); this.flashT = 0; this.equipT = 0.4; this.shots = 0; this.hits = 0;
    this.root = new THREE.Group(); this.vs.add(this.root); this.models = {};
    const gc = GLOVES[loadout.gloves] ?? GLOVES.black, sc = (UNIFORMS[loadout.uniform] || UNIFORMS.ranger)[2]; /* first-person sleeves = the chosen uniform's sleeve colour */
    const gm = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.42, metalness: 0.75, envMapIntensity: 0.7 });
    for (const k of this.list) { const d = WEAPONS[k]; this.state[k] = { ammo: d.mag, reserve: d.mag * 4 };
      const gr = new THREE.Group(); const src = A.models[d.model]; const c = src ? src.scene.clone(true) : new THREE.Group(); gr.add(c);
      c.traverse((o) => { if (/_b$|magazine_empty|bullet/.test(o.name)) o.visible = false; if (o.isMesh) { o.material = o.material.clone(); if (k === 'shotgun' && o.material.map) o.material.map = blackFurniture(o.material.map); gunFinish(o.material); o.frustumCulled = false; if (o.material.map) o.material.map.anisotropy = 4; } }); { let hit = null; c.traverse((o) => { if (o.isMesh && /_hit$/.test(o.name)) hit = o; }); if (hit) c.traverse((o) => { if (!o.isMesh) return; if (o === hit) o.material.visible = false; else o.userData.noHit = true; }); } /* *_hit = closed contact proxy: never drawn, the only mesh the hand-contact tools test */
      c.rotation.set(...(d.rot || [0, 0, 0])); if (d.modelScale) { const b0 = visBox(gr), cx0 = (b0.min.x + b0.max.x) / 2; c.scale.set(...d.modelScale); const b1 = visBox(gr); c.position.x += cx0 - (b1.min.x + b1.max.x) / 2; } /* narrow about the gun centreline */ const bb = visBox(gr); const len = bb.max.z - bb.min.z, h = bb.max.y - bb.min.y; const U = gr.userData; U.bb = bb; U.c = c; const V = (a) => new THREE.Vector3(...a); const gsc = d.modelScale ? new THREE.Vector3(d.modelScale[2], d.modelScale[1], d.modelScale[0]) : new THREE.Vector3(1, 1, 1); const VS = (a) => V(a).multiply(gsc); // modelScale is in model axes (rot y 90: model z = gun x)
      let mg = null; c.traverse((o) => { if (!mg && /^magazine$|pistol_magazine|magazine_loaded$/i.test(o.name)) mg = o; }); if (mg) { if (d.magFix) mg.position.add(new THREE.Vector3(...d.magFix)); mg.userData.rest = mg.position.clone(); U.mag = mg; }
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
  select(i) { if (!this.list[i]) return; this.bc && this.bc.onSwap(); if (this.rl) { const mg = this.models[this.cur].userData.mag; if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); } this.rl = null; } this.idx = i; for (const k of this.list) this.models[k].visible = k === this.cur; this.reloadT = 0; this.equipT = 0.45; AU.play('mc_slide2', { vol: 0.4 }); }
  swap() { this.select((this.idx + 1) % this.list.length); }
  reload(P) { const s = this.state[this.cur], d = this.def; if (this.rl || s.ammo >= d.mag || s.reserve <= 0) return; this.bc && this.bc.cancel();
    const now = G.time; const hits = P ? P.hitsTaken : 0; let st = 1; if (hits > 4) st = 4; else if (now - (G.lastShotAt ?? -99) < 3.5) st = 3; else if (hits >= 1 || now - (G.lastHitTime ?? -99) < 8) st = 2;
    const base = d.reload; const misses = st === 4 ? 2 + (Math.random() < 0.5 ? 1 : 0) : st === 3 ? 1 : 0; const dur = st === 1 ? base : st === 2 ? base * 0.95 : st === 3 ? base * 0.9 : base * 2.1;
    const empty = s.ammo === 0; let dur2 = dur, ph = { a: 0.1, b: 0.8, rk0: 0.8, rk1: 0.92 }; /* mag guns: empty = speed reload (mag drops free, slide/bolt release); with a round chambered = tactical (strip, drop, no rack) */
    if (d.shotgun) { const need = Math.min(d.mag - s.ammo, s.reserve), n = need + misses, f = dur / base, per = 0.4 * f, pre = 0.32 * f, rk = empty ? 0.5 * f : 0, post = 0.24; dur2 = pre + n * per + rk + post; ph = { a: pre / dur2, b: (pre + n * per) / dur2, rk0: (pre + n * per) / dur2, rk1: (pre + n * per + rk) / dur2, n, need }; } /* tube gun: one shell per ~0.4 s for exactly the shells missing, rack only if the chamber is empty */
    else if (!empty) dur2 = dur * 0.88;
    this.rl = { t: 0, dur: dur2, st, misses, done: {}, empty, ph }; this.reloadT = dur2; this.lastReloadState = st;
    const lbl = ['', 'RELOAD', 'RELOAD — SHAKEN', 'RELOAD — UNDER FIRE', 'RELOAD — HANDS SHAKING']; window.UI && st > 1 && UI.warn(lbl[st], st === 4 ? 'red' : 'amber', 1.2);
    if (st === 2 || st === 4) AU.play('fd_breath_m', { vol: st === 4 ? 0.9 : 0.6, rate: st === 4 ? 0.9 : 1.1 }); if (st === 3) AU.play('fd_breath_m', { vol: 0.7, rate: 1.35 });
    if (!d.shotgun) AU.play(d.slot === 'side' ? 'mc_magout2' : 'mc_magout1', { vol: 0.6, rate: st === 3 ? 1.25 : 1 }); }
  clank() { AU.play('mc_magin1', { vol: 0.55, rate: 1.5 + Math.random() * 0.3, offset: 0.0, dur: 0.12 }); AU.play('fs_brass' + (1 + (Math.random() * 3 | 0)), { vol: 0.35, rate: 0.7 }); }
  animReload(dt, gr) {
    const r = this.rl, d = this.def; if (!r) return { rot: 0, mag: null, tilt: 0, trem: 0 };
    if (G.rlFreeze != null) r.t = r.dur * G.rlFreeze; else r.t += dt; const k = r.t / r.dur; const st = r.st; const mag = gr.userData.mag; const once = (n, f) => { if (!r.done[n]) { r.done[n] = 1; f(); } };
    // phases: 0-.22 drop mag, .22-.42 fetch new mag, .42-.80 insert (misses happen here), .80-1 rack
    const out = { x: 0, y: 0, z: 0, vis: true }; const insS = 0.42, insE = 0.8;
    const rel = r.empty ? 0.03 : 0.14; /* speed reload: mag falls free on the release; tactical: support hand strips it 4 cm, then lets go */
    if (k < 0.22) { if (!r.empty && k >= 0.08 && k < rel) out.y = -0.04 * (k - 0.08) / (rel - 0.08); else if (k >= rel) { const t = (k - rel) / (0.22 - rel); out.y = (r.empty ? 0 : -0.04) + (r.empty ? -0.2 : -0.16) * t; out.x = -t * 0.03; } out.vis = k < rel || k > 0.2; if (k >= rel && mag && !d.shotgun) once('drop', () => dropMag(gr, mag, r.empty)); }
    else if (k < insS) { const t = (k - 0.22) / (insS - 0.22); out.y = -0.2 + t * 0.12; out.x = -(1 - t) * 0.05; out.z = (1 - t) * 0.04; }
    else if (k < insE) { const t = (k - insS) / (insE - insS); const n = r.misses + 1; const seg = Math.min(n - 1, Math.floor(t * n)); const u = t * n - seg;
      if (seg < r.misses) { const side = seg % 2 ? -1 : 1; const bump = u < 0.5 ? u * 2 : 2 - u * 2; out.y = -0.08 + bump * 0.06; out.x = side * 0.03 * (0.6 + bump * 0.4); out.z = 0.012 * side; if (u > 0.45) once('miss' + seg, () => { this.clank(); G.shake = Math.max(G.shake || 0, 0.12); }); }
      else { out.y = -0.08 * (1 - u); if (u > 0.85) once('seat', () => AU.play(d.slot === 'side' ? 'mc_magin2' : 'mc_magin1', { vol: 0.75 })); if (st === 2 && u > 0.6) once('slap', () => AU.play('fd_barge1', { vol: 0.15, rate: 2.2 })); } }
    else if (d.shotgun ? r.empty && k >= r.ph.rk0 : r.empty && k >= 0.86) { once('rack', () => { if (!d.shotgun) actRelease(gr); AU.play('mc_slide2', { vol: 0.7, rate: st === 3 ? 1.3 : 1 }); if (st === 3) setTimeout(() => AU.play('mc_magin1', { vol: 0.4, rate: 1.6, dur: 0.1 }), 120); }); }
    if (k > 0.18 && k < 0.34) out.y -= Math.sin((k - 0.18) / 0.16 * Math.PI) * 0.12;
    if (mag) { mag.visible = out.vis; mag.position.set(mag.userData.rest.x + out.x, mag.userData.rest.y + out.y, mag.userData.rest.z + out.z); }
    const trem = st === 4 ? 1 : st === 2 ? 0.35 : st === 3 ? 0.25 : 0; const tilt = st === 3 ? 0.55 : st === 2 ? 0.35 : st === 4 ? 0.45 : 0.25;
    return { rot: Math.sin(Math.min(1, k) * Math.PI), tilt, trem, k };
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
      fx.blood(h.point, dir);
      const ffDmg = Math.max(2, Math.round((dmg * (h.object.userData.mult || 1)) / 5));
      if (G.onFriendlyFireHit) G.onFriendlyFireHit(tm, ffDmg, h.object.userData.part || 'torso', h.point, o);
      return false;
    }
    const per = h.object.userData.person;
    if (per) { if (!G.isCoopClient) per.takeHit(dmg * (h.object.userData.mult || 1), dir, h.point, h.object.userData.part); fx.blood(h.point, dir); return per.kind === 'robber'; }
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate(); fx.impact(h.point, n); return false;
  }
  animHand(gr, dt) {
    const U = gr.userData, lh = U.lh, rest = U.lhRest, r = this.rl, d = this.def; if (!lh) return; if (U.pump && U.pump.userData.rest && !(r && r.t / r.dur >= r.ph.rk0 && r.t / r.dur < r.ph.rk1)) U.pump.position.copy(U.pump.userData.rest); const f = Math.min(1, dt * 18);
    const le = (e, t, k) => { e.x += (t.x - e.x) * k; e.y += (t.y - e.y) * k; e.z += (t.z - e.z) * k; };
    if (!r) { lh.position.lerp(rest.p, f); le(lh.rotation, rest.r, f); if (U.shell) U.shell.visible = false; if (U.pump) U.pump.position.copy(U.pump.userData.rest); return; }
    const k = Math.min(1, r.t / r.dur); const tp = new THREE.Vector3(), tr = new THREE.Euler(0.15, 0, 0);
    let hold;
    if (U.mag && U.magBottom) { const off = U.mag.position.clone().sub(U.mag.userData.rest).applyEuler(U.c.rotation); hold = U.magBottom.clone().add(off).add(new THREE.Vector3(-0.024, 0.03, 0.0)); }
    else { const P = r.ph, n = Math.max(1, P.n || r.misses + 2); const cyc = k > P.a && k < P.b ? ((k - P.a) / (P.b - P.a) * n) % 1 : 0; hold = (U.load || U.sup).clone().add(new THREE.Vector3(-0.01, -0.05 + Math.sin(cyc * Math.PI) * 0.045, 0.02)); if (U.shell) U.shell.visible = k > P.a && k < P.b && cyc < 0.7; if (cyc > 0.6 && cyc < 0.7) { const si = Math.floor((k - P.a) / (P.b - P.a) * n), id = 's' + si; if (!r.done[id]) { r.done[id] = 1; const sa = this.state[this.cur]; if (si >= r.misses && sa.ammo < d.mag && sa.reserve > 0) { sa.ammo++; sa.reserve--; AU.play('mc_magin1', { vol: 0.5, rate: 1.3, dur: 0.15 }); } else this.clank(); } /* each shell thumbed in counts as it goes in; fumbles clank */ } }
    const rack = d.slot === 'side' && U.sight ? U.sight.clone().add(new THREE.Vector3(0.006, 0.026, 0.012)) : U.rack.clone().add(new THREE.Vector3(-0.04, -0.012, 0.075)); const rackR = new THREE.Euler(0.1, 0.2, -1.35); // pistols: overhand rack from the top
    const PH = r.ph;
    if (k < PH.a) { const t = k / PH.a; tp.copy(rest.p).lerp(hold, t); }
    else if (k < PH.b) { tp.copy(hold); if (!U.mag && k > 0.18 && k < 0.34) tp.y -= Math.sin((k - 0.18) / 0.16 * Math.PI) * 0.12; }
    else if (!r.empty && !d.shotgun || d.shotgun && PH.rk1 <= PH.rk0) { const t = Math.min(1, (k - PH.b) / (d.shotgun ? Math.max(0.02, 1 - PH.b) : 0.12)); tp.copy(hold).lerp(rest.p, t); tr.copy(rest.r); } /* chamber still loaded: no rack, hand straight back to the gun */
    else if (k < PH.rk1) { const t = (k - PH.rk0) / (PH.rk1 - PH.rk0); if (d.shotgun) { tp.copy(rest.p); tp.z += Math.sin(t * Math.PI) * 0.08; tr.copy(rest.r); if (U.pump) { /* rack in gun space: ~8 cm back and home (the old local-space offset was scaled down to <1 mm by the model's node scale) */ const pm = U.pump, par = pm.parent; gr.updateMatrixWorld(true); const g0 = gr.worldToLocal(par.localToWorld(pm.userData.rest.clone())); g0.z += Math.sin(t * Math.PI) * 0.08; pm.position.copy(par.worldToLocal(gr.localToWorld(g0))); } } else { tp.copy(hold).lerp(rack, Math.min(1, t * 2.5)); tp.z += Math.max(0, Math.sin((t - 0.4) / 0.6 * Math.PI)) * 0.045; tr.copy(rackR); } }
    else { const t = (k - PH.rk1) / Math.max(0.02, 1 - PH.rk1); tp.copy(d.shotgun ? rest.p : rack).lerp(rest.p, t); tr.copy(rest.r); }
    lh.position.lerp(tp, Math.min(1, dt * 24)); le(lh.rotation, tr, Math.min(1, dt * 16));
  }
  update(dt, P, IN) {
    const d = this.def; this.cool = Math.max(0, this.cool - dt); this.equipT = Math.max(0, this.equipT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const s = this.state[this.cur]; const need = d.mag - s.ammo; const take = Math.min(need, s.reserve); s.ammo += take; s.reserve -= take; this.rl = null; const mg = this.models[this.cur].userData.mag; if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); } } }
    const wantAds = IN.ads && this.reloadT <= 0 && !P.sprinting; this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * 14);
    this.kick = Math.max(0, this.kick - dt * 9);
    const sway = G.settings.sway; const lagK = sway ? 1 : 0;
    this.lag.x += (-P.yawVel * 0.012 * lagK - this.lag.x) * Math.min(1, dt * 10); this.lag.y += (-P.pitchVel * 0.012 * lagK - this.lag.y) * Math.min(1, dt * 10);
    for (const m of GUN_MATS) m.envMapRotation.set(-P.pitch, -P.yaw, 0, 'YXZ');
    const gr = this.models[this.cur]; const UU = gr.userData; const hp = UU.hip.toArray(), ap = UU.ads.toArray(); const a = this.ads; this.lag.x = Math.max(-0.025, Math.min(0.025, this.lag.x)); this.lag.y = Math.max(-0.025, Math.min(0.025, this.lag.y));
    const bob = sway ? P.bob : 0; const br = 0; /* r22: replaced by the living figure-8 breathing in live() */
    const R = this.animReload(dt, gr); const rl = R.rot * R.tilt * 1.6; const tr = R.trem; const tx = tr ? (Math.sin(G.time * 37) + Math.sin(G.time * 23.7)) * 0.006 * tr : 0, ty = tr ? (Math.sin(G.time * 31.3) + Math.cos(G.time * 19.1)) * 0.006 * tr : 0; const eq = this.equipT / 0.45; const rlIn0 = this.rl ? Math.min(1, this.rl.t / 0.25, Math.max(0, (this.rl.dur - this.rl.t) / (d.rlHip ? 0.14 : 0.3))) : 0;
    gr.position.set(hp[0] + (ap[0] - hp[0]) * a + this.lag.x * (1 - a * 0.7) + Math.cos(P.bobPhase) * bob * 0.6 * (1 - a), hp[1] + (ap[1] - hp[1]) * a + this.lag.y * (1 - a * 0.7) - Math.abs(Math.sin(P.bobPhase)) * bob * (1 - a * 0.8) + br + rlIn0 * 0.045 - eq * 0.2 - (G.lowK || 0) * 0.13 + (P.sprinting ? -0.04 : 0) - Math.max(0, -P.pitch - 0.8) * 0.22 * (1 - a), hp[2] + (ap[2] - hp[2]) * a + this.kick * (d.shotgun ? 0.07 : 0.04) + rlIn0 * 0.09); gr.position.x += tx - rlIn0 * 0.075; gr.position.y += ty; if (d.rlHip) { gr.position.x += (d.rlHip[0] - d.hip[0]) * rlIn0; gr.position.y += (d.rlHip[1] - d.hip[1]) * rlIn0; gr.position.z += (d.rlHip[2] - d.hip[2]) * rlIn0; } this.rlIn0 = rlIn0;
    const rlc = Math.min(1, Math.abs(rl)) * (this.rl ? 1 : 0), rlIn = this.rl ? Math.min(1, this.rl.t / 0.25, Math.max(0, (this.rl.dur - this.rl.t) / 0.3)) : 0; gr.rotation.set((UU.adsPitch || 0) * a + (d.hipPitch || 0) * (1 - a) + this.kick * (d.shotgun ? 0.14 : 0.08) + rlIn * 0.08 + rlc * 0.03 + this.lag.y * 2 + (P.sprinting ? -0.5 : 0) + eq * 0.6 - (G.lowK || 0) * 0.55, this.lag.x * 2 + (P.sprinting ? 0.6 : 0) + rlIn * (d.slot === 'side' ? 0.6 : 0.38), -P.leanRoll * 0.4 - rlIn * 0.62 - rlc * 0.05 + tx * 4); if (this.rl && this.rl.empty && d.slot === 'side') { const kk = this.rl.t / this.rl.dur; const w = Math.max(0, Math.min(1, (kk - 0.76) / 0.05)) * Math.max(0, Math.min(1, (0.97 - kk) / 0.05)); gr.rotation.y -= 0.85 * w; gr.rotation.z += 0.55 * w; } // rack: gun turned right, slide top up for the overhand hand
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
    this.animHand(gr, dt); animAction(this, gr, dt); { const U2 = gr.userData, L = U2.lh, r2 = this.rl; const k2 = r2 ? r2.t / r2.dur : 0; const R0 = L.userData.rest; if (r2 && r2.empty && k2 >= 0.8 && k2 < 0.93 && d.slot === 'side') { L.userData.f = new THREE.Vector3(0.8, 0.35, 0.3); L.userData.t = new THREE.Vector3(0, 0.1, 1); L.userData.curl = { index: [1.0, 1.1, 0.6], middle: [1.05, 1.15, 0.6], ring: [1.1, 1.15, 0.6], pinky: [1.1, 1.1, 0.6], thumb: [0.4, 0.5, 0.3] }; L.userData.aim = null; } else if (r2 && k2 > 0.06 && k2 < 0.8 && !d.shotgun) { L.userData.f = new THREE.Vector3(0.3, -0.35, -0.9); L.userData.t = new THREE.Vector3(0, 0.9, -0.3); L.userData.curl = { index: [1.25, 1.3, 0.9], middle: [1.3, 1.35, 0.9], ring: [1.3, 1.35, 0.9], pinky: [1.3, 1.35, 0.9], thumb: [0.5, 0.5, 0.3] }; L.userData.aim = null; } else { L.userData.f = R0.f; L.userData.t = R0.t; L.userData.curl = R0.curl; L.userData.aim = R0.aim; } if (U2.shell) U2.shell.position.copy(L.position); if (U2.trig && d.slot === 'side') { const Rr = U2.rh.userData, r0 = Rr.rest, on = this.ads > 0.6 || this.cool > 0; if (on) { Rr.curl = { ...r0.curl, index: [0.75, 0.95, 0.45] }; Rr.aim = { ...(r0.aim || {}), index: [U2.trig.x + 0.012, U2.trig.y, U2.trig.z + 0.02] }; } else { Rr.curl = r0.curl; Rr.aim = r0.aim; } } }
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
