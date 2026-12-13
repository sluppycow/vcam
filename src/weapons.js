import * as THREE from 'three';
import { G, A, raycastSolids, emit } from './state.js';
import { AU } from './audio.js';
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
export const GLOVES = { black: 0x1a1b1c, coyote: 0x8a7254, ranger: 0x4a5236, grey: 0x6a6e70 };
function handMesh(color) {
  const g = new THREE.Group(); const glove = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 }); const sleeve = new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.95 });
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.045), glove); g.add(palm);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.05, 3, 6), glove); f.position.set(0.034, 0.03 - i * 0.022, 0.025); f.rotation.z = Math.PI / 2; g.add(f); }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.045, 3, 6), glove); th.position.set(0.02, 0.05, -0.02); th.rotation.set(0.3, 0, 0.9); g.add(th);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.06, 10), glove); cuff.rotation.x = Math.PI / 2; cuff.position.set(0, -0.01, 0.06); g.add(cuff);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10), sleeve); arm.rotation.x = Math.PI / 2; arm.position.set(0, -0.02, 0.27); g.add(arm);
  g.userData.glove = glove; return g;
}
const DUMMY = new THREE.Vector3();
export class Arsenal {
  constructor(loadout) {
    this.vs = G.vmScene; this.list = [loadout.primary, loadout.side].filter((k) => WEAPONS[k]); this.state = {}; this.idx = 0; this.cool = 0; this.reloadT = 0; this.ads = 0; this.kick = 0; this.lag = new THREE.Vector2(); this.flashT = 0; this.equipT = 0.4; this.shots = 0; this.hits = 0;
    this.root = new THREE.Group(); this.vs.add(this.root); this.models = {};
    for (const k of this.list) { const d = WEAPONS[k]; this.state[k] = { ammo: d.mag, reserve: d.mag * 4 };
      const gr = new THREE.Group(); const src = A.models[d.model]; if (src) { const c = src.scene.clone(true); c.traverse((o) => { if (/_b$|magazine_empty|bullet/.test(o.name)) o.visible = false; if (o.isMesh) { o.material = o.material.clone(); o.material.envMapIntensity = 0.6; if (d.model === 'ar_carbine_base') { o.material = new THREE.MeshStandardMaterial({ color: /mag/.test(o.name) ? 0x2a2a28 : /lower/.test(o.name) ? 0x1c1d1e : 0x222324, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 }); } } }); c.rotation.set(...d.rot); gr.add(c);
        const bb = new THREE.Box3().setFromObject(c); gr.userData.bb = bb; let mg = null; c.traverse((o) => { if (!mg && /magazine(_loaded)?$|^magazine$|pistol_magazine|pump_forend/.test(o.name)) mg = o; }); if (mg) { mg.userData.rest = mg.position.clone(); gr.userData.mag = mg; } if (d.light && A.models.mc_light) { const L = A.models.mc_light.scene.clone(true); L.position.set(0, 0.025, -0.115); L.rotation.y = Math.PI; gr.add(L); } }
      const rh = handMesh(GLOVES[loadout.gloves] || GLOVES.black); const lh = handMesh(GLOVES[loadout.gloves] || GLOVES.black);
      if (d.slot === 'side') { rh.position.set(0.0, -0.035, 0.03); rh.rotation.set(0.25, 0, -0.15); lh.position.set(-0.03, -0.05, 0.0); lh.rotation.set(0.35, 0.5, 0.6); }
      else { rh.position.set(0.0, -0.06, 0.12); rh.rotation.set(0.2, 0, -0.2); lh.position.set(-0.02, -0.055, -0.22); lh.rotation.set(0.1, 0.25, 0.9); }
      gr.add(rh, lh); gr.visible = false; this.root.add(gr); this.models[k] = gr; }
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
  update(dt, P, IN) {
    const d = this.def; this.cool = Math.max(0, this.cool - dt); this.equipT = Math.max(0, this.equipT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const s = this.state[this.cur]; const need = d.mag - s.ammo; const take = Math.min(need, s.reserve); s.ammo += take; s.reserve -= take; this.rl = null; const mg = this.models[this.cur].userData.mag; if (mg) { mg.visible = true; mg.position.copy(mg.userData.rest); } } }
    const wantAds = IN.ads && this.reloadT <= 0 && !P.sprinting; this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * 14);
    this.kick = Math.max(0, this.kick - dt * 9);
    const sway = G.settings.sway; const lagK = sway ? 1 : 0;
    this.lag.x += (-P.yawVel * 0.012 * lagK - this.lag.x) * Math.min(1, dt * 10); this.lag.y += (-P.pitchVel * 0.012 * lagK - this.lag.y) * Math.min(1, dt * 10);
    const gr = this.models[this.cur]; const hp = d.hip, ap = d.ads; const a = this.ads;
    const bob = sway ? P.bob : 0; const br = sway ? Math.sin(G.time * 1.4) * 0.002 : 0;
    const R = this.animReload(dt, gr); const rl = R.rot * R.tilt * 1.6; const tr = R.trem; const tx = tr ? (Math.sin(G.time * 37) + Math.sin(G.time * 23.7)) * 0.006 * tr : 0, ty = tr ? (Math.sin(G.time * 31.3) + Math.cos(G.time * 19.1)) * 0.006 * tr : 0; const eq = this.equipT / 0.45;
    gr.position.set(hp[0] + (ap[0] - hp[0]) * a + this.lag.x * (1 - a * 0.7) + Math.cos(P.bobPhase) * bob * 0.6 * (1 - a), hp[1] + (ap[1] - hp[1]) * a + this.lag.y * (1 - a * 0.7) - Math.abs(Math.sin(P.bobPhase)) * bob * (1 - a * 0.8) + br - rl * 0.12 - eq * 0.2 + (P.sprinting ? -0.04 : 0), hp[2] + (ap[2] - hp[2]) * a + this.kick * (d.shotgun ? 0.07 : 0.04)); gr.position.x += tx; gr.position.y += ty;
    gr.rotation.set(this.kick * (d.shotgun ? 0.14 : 0.08) + rl * 0.7 + this.lag.y * 2 + (P.sprinting ? -0.5 : 0) + eq * 0.6, this.lag.x * 2 + (P.sprinting ? 0.6 : 0) - rl * 0.3, -P.leanRoll * 0.4 + rl * 0.4 + tx * 4);
    if (G.cqcAnim) { G.cqcAnim.t += dt; const t = G.cqcAnim.t; const k = Math.sin(Math.min(1, t / 0.6) * Math.PI); gr.position.y -= 0.35 * k; gr.rotation.z += 1.2 * k * (t < 0.3 ? t / 0.3 : 1); if (t > 0.6) G.cqcAnim = null; }
    // muzzle flash
    this.flashT -= dt; const on = this.flashT > 0; this.flash.visible = on;
    if (on) { const m = gr.position.clone().add(new THREE.Vector3(0, 0.04, -(d.len || (d.slot === 'side' ? 0.22 : 0.75)))); this.flash.position.copy(m); this.flash.material.rotation = Math.random() * 6; this.flash.scale.setScalar(0.18 + Math.random() * 0.12); }
    this.mlight.intensity = on ? 30 : 0; this.vmLight.intensity = on ? 6 : 0; if (on) { G.camera.getWorldPosition(this.mlight.position); this.mlight.position.addScaledVector(G.camera.getWorldDirection(DUMMY), 0.6); }
    this.vmLight.position.set(0, 0, -0.6);
    updShells(dt);
  }
  hud() { const s = this.state[this.cur]; return { name: this.def.name, ammo: s.ammo, reserve: s.reserve, reloading: this.reloadT > 0 }; }
}
