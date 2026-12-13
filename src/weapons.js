import * as THREE from 'three';
import { G, A, raycastSolids, emit } from './state.js';
import { AU } from './audio.js';
import { buildHand } from './hands.js';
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
// ---------- shells ----------
const shells = []; let shellGeo, shellMat;
function ejectShell(pos, vel, shotgun) { if (!shellGeo) { shellGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.019, 8); shellMat = new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 1, roughness: 0.3 }); }
  const m = new THREE.Mesh(shellGeo, shotgun ? new THREE.MeshStandardMaterial({ color: 0xa01818, roughness: 0.5 }) : shellMat); if (shotgun) m.scale.set(2.6, 3, 2.6); m.position.copy(pos); G.scene.add(m); shells.push({ m, v: vel, w: new THREE.Vector3(Math.random() * 20, Math.random() * 20, Math.random() * 20), life: 6, bounced: 0 }); if (shells.length > 24) { const o = shells.shift(); G.scene.remove(o.m); } }
function updShells(dt) { for (const s of shells) { if (s.life <= 0) continue; s.life -= dt; if (s.bounced > 2) continue; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.z += s.w.z * dt; if (s.m.position.y < 0.01) { s.m.position.y = 0.01; s.v.y = -s.v.y * 0.35; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.5); s.bounced++; if (s.bounced === 1) AU.play('fs_brass' + (1 + (Math.random() * 3 | 0)), { pos: s.m.position.toArray(), vol: 0.35, verb: 0.05, muffle: false }); if (s.bounced > 2) s.m.rotation.set(Math.PI / 2, s.m.rotation.y, 0); } } }
// ---------- weapon definitions ----------
export const WEAPONS = {
  carbine: { name: '5.56 TACTICAL CARBINE', slot: 'primary', model: 'ar_carbine_base', mag: 30, rpm: 720, auto: true, dmg: 48, spread: 0.006, recoil: 0.018, snd: ['ffsl_ar1', 'ffsl_ar2', 'ffsl_ar3'], reload: 2.4, len: 0.84, hip: [0.16, -0.17, -0.38], ads: [0, -0.112, -0.26], rot: [0, -Math.PI / 2, 0], scale: 1 },
  shotgun: { name: '12GA TACTICAL SHOTGUN', slot: 'primary', model: 'mc_shotgun', mag: 7, rpm: 75, auto: false, dmg: 22, pellets: 8, spread: 0.045, recoil: 0.05, snd: ['ffsl_ar1'], sndRate: 0.62, reload: 3.0, hip: [0.16, -0.17, -0.34], ads: [0, -0.098, -0.22], rot: [0, Math.PI, 0], scale: 1, shotgun: true },
  pistol: { name: '9MM TACTICAL PISTOL', slot: 'side', model: 'mc_pistol', light: true, mag: 17, rpm: 400, auto: false, dmg: 34, spread: 0.009, recoil: 0.03, snd: ['mc_pistol01', 'mc_pistol02', 'mc_pistol03'], reload: 1.7, hip: [0.15, -0.16, -0.36], ads: [0, -0.087, -0.27], rot: [0, Math.PI, 0], scale: 1 },
  service: { name: 'STEEL SERVICE PISTOL', slot: 'side', model: 'service_pistol', mag: 8, rpm: 300, auto: false, dmg: 42, spread: 0.008, recoil: 0.04, snd: ['ffsl_bersa1', 'ffsl_bersa2'], sndRate: 0.85, reload: 1.9, hip: [0.15, -0.16, -0.36], ads: [0, -0.072, -0.27], rot: [0, Math.PI / 2, 0], scale: 1 },
};
export const GLOVES = { black: 0x141516, coyote: 0x8a7254, ranger: 0x4a5236, grey: 0x6a6e70 };
export const ARMOR = { black: 0x17181a, ranger: 0x434b32, coyote: 0x84704f, grey: 0x5e6264, navy: 0x1c2638 };
const vis = (o) => { let v = true; let p = o; while (p) { if (p.visible === false) v = false; p = p.parent; } return v; };
function visBox(root) { const b = new THREE.Box3(); root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh && vis(o)) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } }); return b; }
function rail(len, mat) { const g = new THREE.Group(); const base = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.006, len), mat); g.add(base); const n = Math.floor(len / 0.01); const tg = new THREE.BoxGeometry(0.021, 0.004, 0.005); for (let i = 0; i < n; i++) { const t = new THREE.Mesh(tg, mat); t.position.set(0, 0.005, -len / 2 + 0.005 + i * 0.01); g.add(t); } return g; }
function redDot(mat) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 18, 1, true), mat); body.rotation.x = Math.PI / 2; body.position.y = 0.032; g.add(body);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.04), mat); mount.position.y = 0.009; g.add(mount); const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), mat); knob.rotation.z = Math.PI / 2; knob.position.set(0.02, 0.032, 0); g.add(knob);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0155, 20), new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.25, envMapIntensity: 1.5 })); lens.position.set(0, 0.032, -0.024); g.add(lens);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 10), new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false })); dot.position.set(0, 0.032, -0.0); g.add(dot); g.userData.sightY = 0.032; return g; }
export class Arsenal {
  constructor(loadout) {
    this.vs = G.vmScene; this.list = [loadout.primary, loadout.side].filter((k) => WEAPONS[k]); this.state = {}; this.idx = 0; this.cool = 0; this.reloadT = 0; this.ads = 0; this.kick = 0; this.lag = new THREE.Vector2(); this.flashT = 0; this.equipT = 0.4; this.shots = 0; this.hits = 0;
    this.root = new THREE.Group(); this.vs.add(this.root); this.models = {};
    const gc = GLOVES[loadout.gloves] ?? GLOVES.black, sc = ARMOR[loadout.armor] ?? ARMOR.black;
    const gm = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.42, metalness: 0.75, envMapIntensity: 0.7 });
    for (const k of this.list) { const d = WEAPONS[k]; this.state[k] = { ammo: d.mag, reserve: d.mag * 4 };
      const gr = new THREE.Group(); const src = A.models[d.model]; const c = src ? src.scene.clone(true) : new THREE.Group(); gr.add(c);
      c.traverse((o) => { if (/_b$|magazine_empty|bullet/.test(o.name)) o.visible = false; if (o.isMesh) { o.material = o.material.clone(); o.material.envMapIntensity = 0.6; if (d.model === 'ar_carbine_base') o.material = new THREE.MeshStandardMaterial({ color: /mag/.test(o.name) ? 0x262624 : /lower/.test(o.name) ? 0x1a1b1c : 0x202123, roughness: 0.5, metalness: 0.6, envMapIntensity: 0.6 }); } });
      c.rotation.set(...d.rot); const bb = visBox(gr); const len = bb.max.z - bb.min.z, h = bb.max.y - bb.min.y; const U = gr.userData; U.bb = bb; U.c = c;
      let mg = null; c.traverse((o) => { if (!mg && /^magazine$|pistol_magazine|magazine_loaded$/.test(o.name)) mg = o; });
      if (mg) { mg.userData.rest = mg.position.clone(); U.mag = mg; const mb = visBox(mg); gr.worldToLocal(mb.min); gr.worldToLocal(mb.max); U.magBottom = new THREE.Vector3((mb.min.x + mb.max.x) / 2, mb.min.y + 0.012, (mb.min.z + mb.max.z) / 2); }
      // weapon-specific rigging: grip, support grip, sight, rails, light
      if (d.slot === 'side') { U.grip = new THREE.Vector3(0, bb.min.y + h * 0.34, bb.max.z - 0.03); U.gripRot = new THREE.Euler(-0.3, 0, 0); U.sup = U.grip.clone().add(new THREE.Vector3(-0.006, -0.012, -0.006)); U.supRot = new THREE.Euler(-0.3, 0.0, 0); U.supR = 0.045; U.sight = new THREE.Vector3(0, bb.max.y + 0.002, bb.max.z - 0.012); U.rack = new THREE.Vector3(0, bb.max.y - 0.01, bb.max.z - 0.03); U.adsD = 0.30;
        if (d.light && A.models.mc_light) { const L = A.models.mc_light.scene.clone(true); L.position.set(0, bb.min.y + h * 0.62, bb.min.z + 0.07); L.rotation.y = Math.PI; gr.add(L); } }
      else if (d.shotgun) { U.grip = new THREE.Vector3(0, bb.min.y + h * 0.3, bb.min.z + len * 0.80); U.gripRot = new THREE.Euler(-0.55, 0, 0); U.sup = new THREE.Vector3(0, bb.min.y + h * 0.55, bb.min.z + len * 0.33); U.supRot = new THREE.Euler(Math.PI / 2, 0, -1.1); U.supR = 0.03; U.sight = new THREE.Vector3(0, bb.max.y + 0.004, bb.min.z + len * 0.6); U.rack = U.sup.clone(); U.load = new THREE.Vector3(0, bb.min.y + h * 0.35, bb.min.z + len * 0.6); U.adsD = 0.30;
        c.traverse((o) => { if (/pump_forend/.test(o.name)) { U.pump = o; o.userData.rest = o.position.clone(); } }); }
      else { U.grip = new THREE.Vector3(0, bb.min.y + h * 0.28, bb.min.z + len * 0.6); U.gripRot = new THREE.Euler(-0.38, 0, 0); U.sup = new THREE.Vector3(0, bb.min.y + h * 0.56, bb.min.z + len * 0.25); U.supRot = new THREE.Euler(Math.PI / 2, 0, -1.1); U.supR = 0.03;
        const topY = bb.min.y + h * 0.80; const r1 = rail(0.2, gm); r1.position.set(0, topY, bb.min.z + len * 0.5); gr.add(r1); const rd = redDot(gm); rd.position.set(0, topY + 0.008, bb.min.z + len * 0.52); gr.add(rd);
        U.sight = new THREE.Vector3(0, topY + 0.008 + rd.userData.sightY, bb.min.z + len * 0.52); U.rack = new THREE.Vector3(0.0, topY, bb.min.z + len * 0.72); U.adsD = 0.32;
        if (A.models.mc_light) { const L = A.models.mc_light.scene.clone(true); L.position.set(0.026, bb.min.y + h * 0.6, bb.min.z + len * 0.14); L.rotation.y = Math.PI; L.rotation.z = Math.PI / 2; gr.add(L); }
        const port = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.045), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.6 })); port.position.set(0.017, bb.min.y + h * 0.66, bb.min.z + len * 0.56); gr.add(port); }
      // shift so the grip sits at the group origin (hip/ADS offsets are relative to the hand)
      // gloved hands
      const rh = buildHand(1, gc, sc, {}); rh.position.copy(U.grip); rh.rotation.copy(U.gripRot); gr.add(rh);
      const lh = buildHand(-1, gc, sc, { watch: true, grip: U.supR }); lh.position.copy(U.sup); lh.rotation.copy(U.supRot); gr.add(lh); U.rh = rh; U.lh = lh; U.lhRest = { p: U.sup.clone(), r: U.supRot.clone() };
      U.hip = new THREE.Vector3(...d.hip).sub(new THREE.Vector3(0, U.grip.y, U.grip.z)).add(new THREE.Vector3(0.01, d.slot === 'side' ? -0.01 : -0.035, d.slot === 'side' ? 0 : -0.05)); U.ads = new THREE.Vector3(-U.sight.x, -U.sight.y, -U.adsD - U.sight.z);
      if (d.shotgun) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.065, 10), new THREE.MeshStandardMaterial({ color: 0x9a1a14, roughness: 0.5 })); sh.rotation.x = Math.PI / 2; sh.visible = false; lh.add(sh); sh.position.set(0, 0.0, -0.03); U.shell = sh; }
      gr.visible = false; this.root.add(gr); this.models[k] = gr; }
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: spr, color: 0xffc070, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); this.flash.scale.setScalar(0.25); this.flash.visible = false; this.root.add(this.flash);
    this.mlight = new THREE.PointLight(0xffb060, 0, 14, 1.4); G.scene.add(this.mlight);
    this.vmLight = new THREE.PointLight(0xffb060, 0, 3, 1.5); this.vs.add(this.vmLight);
    this.select(0);
  }
  get cur() { return this.list[this.idx]; }
  get def() { return WEAPONS[this.cur]; }
  select(i) { if (!this.list[i]) return; if (this.rl) { const mg = this.models[this.cur].userData.mag; if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); } this.rl = null; } this.idx = i; for (const k of this.list) this.models[k].visible = k === this.cur; this.reloadT = 0; this.equipT = 0.45; AU.play('mc_slide2', { vol: 0.4 }); }
  swap() { this.select((this.idx + 1) % this.list.length); }
  reload(P) { const s = this.state[this.cur], d = this.def; if (this.rl || s.ammo >= d.mag || s.reserve <= 0) return;
    const now = G.time; const hits = P ? P.hitsTaken : 0; let st = 1; if (hits > 4) st = 4; else if (now - (G.lastShotAt ?? -99) < 3.5) st = 3; else if (hits >= 1 || now - (G.lastHitTime ?? -99) < 8) st = 2;
    const base = d.reload; const misses = st === 4 ? 2 + (Math.random() < 0.5 ? 1 : 0) : st === 3 ? 1 : 0; const dur = st === 1 ? base : st === 2 ? base * 0.95 : st === 3 ? base * 0.9 : base * 2.1;
    this.rl = { t: 0, dur, st, misses, done: {} }; this.reloadT = dur; this.lastReloadState = st;
    const lbl = ['', 'RELOAD', 'RELOAD — SHAKEN', 'RELOAD — UNDER FIRE', 'RELOAD — HANDS SHAKING']; window.UI && st > 1 && UI.warn(lbl[st], st === 4 ? 'red' : 'amber', 1.2);
    if (st === 2 || st === 4) AU.play('fd_breath_m', { vol: st === 4 ? 0.9 : 0.6, rate: st === 4 ? 0.9 : 1.1 }); if (st === 3) AU.play('fd_breath_m', { vol: 0.7, rate: 1.35 });
    AU.play(d.slot === 'side' ? 'mc_magout2' : 'mc_magout1', { vol: 0.6, rate: st === 3 ? 1.25 : 1 }); }
  clank() { AU.play('mc_magin1', { vol: 0.55, rate: 1.5 + Math.random() * 0.3, offset: 0.0, dur: 0.12 }); AU.play('fs_brass' + (1 + (Math.random() * 3 | 0)), { vol: 0.35, rate: 0.7 }); }
  animReload(dt, gr) {
    const r = this.rl, d = this.def; if (!r) return { rot: 0, mag: null, tilt: 0, trem: 0 };
    r.t += dt; const k = r.t / r.dur; const st = r.st; const mag = gr.userData.mag; const once = (n, f) => { if (!r.done[n]) { r.done[n] = 1; f(); } };
    // phases: 0-.22 drop mag, .22-.42 fetch new mag, .42-.80 insert (misses happen here), .80-1 rack
    const out = { x: 0, y: 0, z: 0, vis: true }; const insS = 0.42, insE = 0.8;
    if (k < 0.22) { const t = k / 0.22; out.y = -t * 0.25; out.vis = t < 0.9; }
    else if (k < insS) { const t = (k - 0.22) / (insS - 0.22); out.y = -0.25 + t * 0.17; out.x = (1 - t) * 0.05; }
    else if (k < insE) { const t = (k - insS) / (insE - insS); const n = r.misses + 1; const seg = Math.min(n - 1, Math.floor(t * n)); const u = t * n - seg;
      if (seg < r.misses) { const side = seg % 2 ? -1 : 1; const bump = u < 0.5 ? u * 2 : 2 - u * 2; out.y = -0.08 + bump * 0.06; out.x = side * 0.03 * (0.6 + bump * 0.4); out.z = 0.012 * side; if (u > 0.45) once('miss' + seg, () => { this.clank(); G.shake = Math.max(G.shake || 0, 0.12); }); }
      else { out.y = -0.08 * (1 - u); if (u > 0.85) once('seat', () => AU.play(d.slot === 'side' ? 'mc_magin2' : 'mc_magin1', { vol: 0.75 })); if (st === 2 && u > 0.6) once('slap', () => AU.play('fd_barge1', { vol: 0.15, rate: 2.2 })); } }
    else { once('rack', () => { AU.play('mc_slide2', { vol: 0.7, rate: st === 3 ? 1.3 : 1 }); if (st === 3) setTimeout(() => AU.play('mc_magin1', { vol: 0.4, rate: 1.6, dur: 0.1 }), 120); }); }
    if (mag) { mag.visible = out.vis; mag.position.set(mag.userData.rest.x + out.x, mag.userData.rest.y + out.y, mag.userData.rest.z + out.z); }
    const trem = st === 4 ? 1 : st === 2 ? 0.35 : st === 3 ? 0.25 : 0; const tilt = st === 3 ? 0.55 : st === 2 ? 0.35 : st === 4 ? 0.45 : 0.25;
    return { rot: Math.sin(Math.min(1, k) * Math.PI), tilt, trem, k };
  }
  tryFire(held, pressed, P) {
    const d = this.def, s = this.state[this.cur]; if (this.cool > 0 || this.reloadT > 0 || this.equipT > 0.1) return false; if (!(d.auto ? held : pressed)) return false;
    if (s.ammo <= 0) { if (pressed) AU.play('mc_dry', { vol: 0.6 }); return false; }
    s.ammo--; this.cool = 60 / d.rpm; this.shots++; G.stats.shots++; this.kick = 1; this.flashT = 0.05;
    AU.play(d.snd[(Math.random() * d.snd.length) | 0], { vol: 1.15, rate: d.sndRate || 1, verb: 0.75 });
    if (d.shotgun) setTimeout(() => AU.play('mc_slide2', { vol: 0.5, rate: 0.7 }), 380);
    const cam = G.camera; const o = cam.getWorldPosition(new THREE.Vector3()); const dir = new THREE.Vector3(); const f = cam.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(f, cam.up).normalize(); const up = new THREE.Vector3().crossVectors(right, f);
    const spread = d.spread * (1 - this.ads * 0.75) * (P.moving ? 1.8 : 1) * (d.shotgun ? 1 : 1);
    let anyHit = false;
    for (let i = 0; i < (d.pellets || 1); i++) { dir.copy(f).addScaledVector(right, (Math.random() - 0.5) * 2 * spread).addScaledVector(up, (Math.random() - 0.5) * 2 * spread).normalize(); if (this.hitscan(o, dir, d.dmg)) anyHit = true; }
    if (anyHit) { this.hits++; G.stats.hits++; }
    P.recoil(d.recoil * (1 - this.ads * 0.35));
    // shell
    const sp = o.clone().addScaledVector(f, 0.35).addScaledVector(right, 0.12).addScaledVector(up, -0.08);
    ejectShell(sp, right.clone().multiplyScalar(1.6 + Math.random()).addScaledVector(up, 1.8).addScaledVector(f, -0.3), !!d.shotgun);
    emit('gunshot', o.x, o.z, { loud: 30, player: true });
    return true;
  }
  hitscan(o, dir, dmg) {
    const rc = new THREE.Raycaster(o, dir, 0.05, 90); const targets = G.solids.concat(G.hitboxes || []); const h = rc.intersectObjects(targets, false)[0];
    if (!h) return false; const per = h.object.userData.person;
    if (per) { per.takeHit(dmg * (h.object.userData.mult || 1), dir, h.point, h.object.userData.part); fx.blood(h.point, dir); return per.kind === 'robber'; }
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : dir.clone().negate(); fx.impact(h.point, n); return false;
  }
  animHand(gr, dt) {
    const U = gr.userData, lh = U.lh, rest = U.lhRest, r = this.rl, d = this.def; if (!lh) return; const f = Math.min(1, dt * 18);
    const le = (e, t, k) => { e.x += (t.x - e.x) * k; e.y += (t.y - e.y) * k; e.z += (t.z - e.z) * k; };
    if (!r) { lh.position.lerp(rest.p, f); le(lh.rotation, rest.r, f); if (U.shell) U.shell.visible = false; if (U.pump) U.pump.position.copy(U.pump.userData.rest); return; }
    const k = Math.min(1, r.t / r.dur); const tp = new THREE.Vector3(), tr = new THREE.Euler(0.15, 0, 0);
    let hold;
    if (U.mag && U.magBottom) { const off = U.mag.position.clone().sub(U.mag.userData.rest).applyEuler(U.c.rotation); hold = U.magBottom.clone().add(off).add(new THREE.Vector3(-0.004, 0.022, 0.004)); }
    else { const n = Math.max(1, r.misses + 2); const cyc = k > 0.1 && k < 0.8 ? ((k - 0.1) / 0.7 * n) % 1 : 0; hold = (U.load || U.sup).clone().add(new THREE.Vector3(-0.01, -0.05 + Math.sin(cyc * Math.PI) * 0.045, 0.02)); if (U.shell) U.shell.visible = k > 0.1 && k < 0.8 && cyc < 0.7; if (cyc > 0.6 && cyc < 0.7) { const id = 's' + Math.floor((k - 0.1) / 0.7 * n); if (!r.done[id]) { r.done[id] = 1; AU.play('mc_magin1', { vol: 0.5, rate: 1.3, dur: 0.15 }); } } }
    const rack = U.rack.clone().add(new THREE.Vector3(-0.012, 0.012, 0)); const rackR = new THREE.Euler(0.1, 0, -1.35);
    if (k < 0.1) { const t = k / 0.1; tp.copy(rest.p).lerp(hold, t); }
    else if (k < 0.8) { tp.copy(hold); if (k > 0.18 && k < 0.34) tp.y -= Math.sin((k - 0.18) / 0.16 * Math.PI) * 0.12; }
    else if (k < 0.92) { const t = (k - 0.8) / 0.12; if (d.shotgun) { tp.copy(rest.p); tp.z += Math.sin(t * Math.PI) * 0.07; tr.copy(rest.r); if (U.pump) U.pump.position.set(U.pump.userData.rest.x, U.pump.userData.rest.y, U.pump.userData.rest.z - Math.sin(t * Math.PI) * 0.07); } else { tp.copy(hold).lerp(rack, Math.min(1, t * 2.5)); tp.z += Math.max(0, Math.sin((t - 0.4) / 0.6 * Math.PI)) * 0.045; tr.copy(rackR); } }
    else { const t = (k - 0.92) / 0.08; tp.copy(d.shotgun ? rest.p : rack).lerp(rest.p, t); tr.copy(rest.r); }
    lh.position.lerp(tp, Math.min(1, dt * 24)); le(lh.rotation, tr, Math.min(1, dt * 16));
  }
  update(dt, P, IN) {
    const d = this.def; this.cool = Math.max(0, this.cool - dt); this.equipT = Math.max(0, this.equipT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const s = this.state[this.cur]; const need = d.mag - s.ammo; const take = Math.min(need, s.reserve); s.ammo += take; s.reserve -= take; this.rl = null; const mg = this.models[this.cur].userData.mag; if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); } } }
    const wantAds = IN.ads && this.reloadT <= 0 && !P.sprinting; this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * 14);
    this.kick = Math.max(0, this.kick - dt * 9);
    const sway = G.settings.sway; const lagK = sway ? 1 : 0;
    this.lag.x += (-P.yawVel * 0.012 * lagK - this.lag.x) * Math.min(1, dt * 10); this.lag.y += (-P.pitchVel * 0.012 * lagK - this.lag.y) * Math.min(1, dt * 10);
    const gr = this.models[this.cur]; const UU = gr.userData; const hp = UU.hip.toArray(), ap = UU.ads.toArray(); const a = this.ads; this.lag.x = Math.max(-0.025, Math.min(0.025, this.lag.x)); this.lag.y = Math.max(-0.025, Math.min(0.025, this.lag.y));
    const bob = sway ? P.bob : 0; const br = sway ? Math.sin(G.time * 1.4) * 0.002 : 0;
    const R = this.animReload(dt, gr); const rl = R.rot * R.tilt * 1.6; const tr = R.trem; const tx = tr ? (Math.sin(G.time * 37) + Math.sin(G.time * 23.7)) * 0.006 * tr : 0, ty = tr ? (Math.sin(G.time * 31.3) + Math.cos(G.time * 19.1)) * 0.006 * tr : 0; const eq = this.equipT / 0.45;
    gr.position.set(hp[0] + (ap[0] - hp[0]) * a + this.lag.x * (1 - a * 0.7) + Math.cos(P.bobPhase) * bob * 0.6 * (1 - a), hp[1] + (ap[1] - hp[1]) * a + this.lag.y * (1 - a * 0.7) - Math.abs(Math.sin(P.bobPhase)) * bob * (1 - a * 0.8) + br - rl * 0.12 - eq * 0.2 + (P.sprinting ? -0.04 : 0) - Math.max(0, -P.pitch - 0.8) * 0.22 * (1 - a), hp[2] + (ap[2] - hp[2]) * a + this.kick * (d.shotgun ? 0.07 : 0.04)); gr.position.x += tx; gr.position.y += ty;
    gr.rotation.set(this.kick * (d.shotgun ? 0.14 : 0.08) + rl * 0.22 + this.lag.y * 2 + (P.sprinting ? -0.5 : 0) + eq * 0.6, this.lag.x * 2 + (P.sprinting ? 0.6 : 0) - rl * 0.3, -P.leanRoll * 0.4 + rl * 0.55 + tx * 4);
    if (G.cqcAnim) { G.cqcAnim.t += dt; const t = G.cqcAnim.t; const k = Math.sin(Math.min(1, t / 0.6) * Math.PI); gr.position.y -= 0.35 * k; gr.rotation.z += 1.2 * k * (t < 0.3 ? t / 0.3 : 1); if (t > 0.6) G.cqcAnim = null; }
    this.animHand(gr, dt);
    // muzzle flash
    this.flashT -= dt; const on = this.flashT > 0; this.flash.visible = on;
    if (on) { const m = gr.position.clone().add(new THREE.Vector3(0, UU.sight.y - 0.025, UU.bb.min.z - 0.03)); this.flash.position.copy(m); this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.18 + Math.random() * 0.12); }
    this.mlight.intensity = on ? 30 : 0; this.vmLight.intensity = on ? 6 : 0; if (on) { G.camera.getWorldPosition(this.mlight.position); this.mlight.position.addScaledVector(G.camera.getWorldDirection(DUMMY), 0.6); }
    this.vmLight.position.set(0, 0, -0.6);
    updShells(dt);
  }
  hud() { const s = this.state[this.cur]; return { name: this.def.name, ammo: s.ammo, reserve: s.reserve, reloading: this.reloadT > 0 }; }
}
