// r22: living gas station + vehicles. Realistic ambient / reactive foley (no speech) and cheap animated world details.
// No new lights: everything is emissive / basic-material animation, transforms and a few small translucent meshes.
import * as THREE from 'three';
import { G } from './state.js';
import { AU } from './audio.js';
import { fx } from './weapons.js';
import { flashPattern } from './vehicles.js';

const WL = { built: false, t: 0, failed: false };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);

function softTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
function glowTex() { // hot core with a soft halo (LED / lens glow)
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

// ---------------- build ----------------
function build() {
  const scene = G.scene; const low = G.settings.quality === 'low'; const root = new THREE.Group(); root.name = 'worldlife'; scene.add(root); WL.root = root;
  const soft = WL.soft = softTex(), glow = WL.glow = glowTex();

  // 1) aging fluorescent tube: the store-side fixture at (-5, -3) (G.tubes[0]); emissive-only flicker, no light added
  WL.tube = G.tubes && G.tubes[0]; WL.tubeBase = WL.tube ? WL.tube.material.color.clone() : null;
  WL.fl = { mode: 'on', t: rnd(2, 5), lvl: 1, strobe: 0 };

  // 2) CCTV dome camera that slowly pans back and forth, mounted by the front-left corner looking over the counter / aisles.
  //    One mesh: white ceiling base + dark smoked dome + lens nub (vertex colours), ~250 tris.
  {
    const parts = []; const col = [];
    const push = (geo, hex, x, y, z) => { const g = geo.index ? geo.toNonIndexed() : geo; g.translate(x, y, z); const c = new THREE.Color(hex); const n = g.attributes.position.count; for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b); parts.push(g); };
    push(new THREE.CylinderGeometry(0.085, 0.095, 0.035, 14), 0xd8d8d2, 0, 0, 0);
    const dome = new THREE.SphereGeometry(0.075, 14, 7, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); push(dome, 0x15171a, 0, -0.015, 0);
    const lens = new THREE.Group(); const lb = new THREE.CylinderGeometry(0.02, 0.022, 0.03, 8); lb.rotateX(Math.PI / 2); push(lb, 0x050506, 0, -0.055, 0.05);
    const led = new THREE.SphereGeometry(0.006, 6, 4); push(led, 0x8a1010, 0.035, -0.03, 0.058);
    const geo = mergeSimple(parts); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 })); m.name = 'wl_cctv';
    const piv = new THREE.Group(); piv.position.set(-7.6, 2.965, 4.3); piv.add(m); root.add(piv); WL.cctv = piv;
  }

  // 3) drink-cooler compressor status LED on the cooler kick plate (front face ~ x 8.93)
  {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.035), new THREE.MeshBasicMaterial({ map: glow, color: 0x35ff6a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.set(8.872, 0.2, -4.55); m.rotation.y = -Math.PI / 2; m.name = 'wl_coolerled'; root.add(m); WL.coolerLed = m; WL.comp = { on: true, t: rnd(25, 45) };
  }

  // 4) register screen: faint refresh shimmer (material colour only)
  WL.reg = null; scene.traverse((o) => { if (!WL.reg && o.isMesh && o.material && o.material.map && Math.abs(o.position.x + 7.001) < 0.01 && Math.abs(o.position.z - 0.9) < 0.01) WL.reg = o; });

  // 5) OPEN neon sign: replace the per-frame random blink with an irregular neon dropout pattern (done in update)
  WL.neon = { t: rnd(3, 8), seq: [] };

  // 6) parked police SUV: fake red/blue light spill on the forecourt (additive plane, opacity follows the existing strobe pattern)
  if (G.cruiser) {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5), new THREE.MeshBasicMaterial({ map: soft, color: 0xff2020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(5.2, 0.014, 18.3); pool.renderOrder = 1; pool.name = 'wl_cruiserpool'; root.add(pool); WL.cruiserPool = pool;
    WL.cruiserBase = { y: G.cruiser.position.y, rz: G.cruiser.rotation.z, rx: G.cruiser.rotation.x };
  }
  WL.truck = null; scene.traverse((o) => { if (!WL.truck && o.name === 'swat_truck') WL.truck = o; });

  // 7) exhaust puffs: one InstancedMesh of soft sprites reused for the SUV and the parked BearCat (1 draw call)
  {
    const N = 8; const mat = new THREE.MeshBasicMaterial({ map: soft, color: 0xb8bcc0, transparent: true, opacity: 0.2, blending: THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, N); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.name = 'wl_exhaust'; im.renderOrder = 3; root.add(im); WL.ex = im; WL.exN = N;
    WL.puffs = []; for (let i = 0; i < N; i++) WL.puffs.push({ src: i < 4 ? 0 : 1, age: (i % 4) / 4 * 2.2, life: 2.2 });
  }

  // 8) SWAT van light spill on the asphalt (additive plane)
  {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: soft, color: 0xff2020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.013; pool.renderOrder = 1; pool.name = 'wl_vanpool'; root.add(pool); WL.vanPool = pool;
  }

  // 9) intro cab: dash radio / MDT status LEDs blinking (two tiny emissive quads on the cab pass-through panel)
  if (WL.truck) {
    const g = new THREE.Group(); g.name = 'wl_dashleds';
    // on the left cabin wall (local -Z), which is the wall the seated camera faces during the drive
    const mk = (hex, y, x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), new THREE.MeshBasicMaterial({ color: hex, toneMapped: false })); m.position.set(x, y, -1.034); g.add(m); return m; };
    WL.dashLeds = [mk(0x30ff50, 1.63, 0.98), mk(0xffa020, 1.63, 1.05), mk(0xff3030, 1.575, 0.98)];
    // small dark radio head so the LEDs sit on something
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.012), new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.6 })); box.position.set(1.01, 1.6, -1.044); g.add(box);
    WL.truck.add(g); WL.dashGrp = g;
  }

  // 10) forecourt pennant line strung along the canopy edge, gently swaying in the night breeze (one mesh, cheap vertex sway)
  {
    const n = 14, w = 16, seg = n * 2; const geo = new THREE.PlaneGeometry(w, 0.42, seg, 1); geo.translate(0, -0.21, 0);
    const pos = geo.attributes.position, cols = []; const pal = [new THREE.Color(0x9a1e22), new THREE.Color(0xb8b4a6), new THREE.Color(0x1e3a7a)];
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + w / 2; const k = Math.floor(x / (w / n)); const fx2 = (x / (w / n)) - k; // pennant triangle: bottom edge drops to a point
      if (pos.getY(i) < -0.01) { const d = 1 - Math.abs(fx2 - 0.5) * 2; pos.setY(i, -0.06 - 0.34 * d); }
      const c = pal[k % 3]; cols.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.position.set(0, 4.86, 11.52); m.name = 'wl_pennants'; root.add(m);
    WL.penn = m; WL.pennBase = pos.array.slice();
  }

  // 11) gas price pylon: faint LED shimmer (material colour only)
  WL.pylon = []; scene.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && Math.abs(o.position.x - 13.6) < 0.01 && Math.abs(o.position.y - 5.3) < 0.01) WL.pylon.push(o.material); });

  setupAudioHooks();
  WL.built = true; G.worldLife = WL;
}
function mergeSimple(list) { // minimal non-indexed merge (position/normal/uv)
  let n = 0; for (const g of list) n += g.attributes.position.count; const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); if (g.attributes.normal) Nn.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return geo;
}

// ---------------- audio ----------------
function setupAudioHooks() {
  // bullet impacts on store fixtures -> material foley (wraps the shared fx.impact; weapons.js itself untouched)
  if (fx && typeof fx.impact === 'function' && !fx.__wl) { fx.__wl = true; const orig = fx.impact; fx.impact = function (p, n) { const r = orig.call(this, p, n); try { onImpact(p); } catch (e) {} return r; }; }
  WL.audio = { ready: false, muted: false };
}
function onImpact(p) {
  const { x, y, z } = p; let kind = null;
  if (x > 8.6 && x < 10.1 && z > -5.2 && z < 4.2 && y > 0.3 && y < 2.3) kind = 'glass';
  else if (z > 13.9 && z < 18.1 && ((x > -3.8 && x < -2.2) || (x > 2.2 && x < 3.8)) && y < 2.3) kind = 'pump';
  else if (x > -9.9 && x < 8.6 && z > -5.9 && z < 5.9 && y > 0.15 && y < 2.3) kind = 'can';
  if (kind) AU.hitFoley(kind, [x, y, z]);
}
function buildAudio() {
  const A = WL.audio; if (!AU.ctx) { A.ready = true; A.none = true; return; }
  try {
    AU.wlBus();
    // interior: fluorescent ballast hum (120 Hz + harmonics, quiet buzz), a touch louder near the aging tube
    A.fluor = AU.toneLoop([[120, 1, 'sine'], [240, 0.35, 'sine'], [360, 0.18, 'triangle'], [480, 0.06, 'sine']], { vol: 0, pos: [-1, 2.9, -0.5], ref: 6, lp: 1400 });
    // interior: drink cooler compressor drone (low motor hum) from the east cooler wall
    A.cool = AU.toneLoop([[49, 1, 'sine'], [98, 0.45, 'sine'], [147, 0.15, 'triangle']], { vol: 0, pos: [9.3, 0.4, -4.6], ref: 2.5 });
    A.coolN = AU.noiseLoop({ brown: true, type: 'lowpass', freq: 180, vol: 0, pos: [9.3, 0.4, -4.6], ref: 2.5 });
    // exterior: soft night wind
    A.wind = AU.noiseLoop({ brown: true, type: 'lowpass', freq: 380, vol: 0 });
    A.windHi = AU.noiseLoop({ type: 'bandpass', freq: 900, q: 0.5, vol: 0 });
    // parked vehicles: idling diesel thrum (firing-rate pulses ~22 Hz on a low drone) + faint mechanical rattle
    const mkIdle = (pos, f0) => { const g = AU.toneLoop([[f0, 1, 'sawtooth'], [f0 * 2, 0.35, 'sawtooth'], [f0 * 0.5, 0.5, 'sine']], { vol: 0, pos, ref: 2.2, lp: 160 });
      const n = AU.noiseLoop({ type: 'bandpass', freq: 1400, q: 2.5, vol: 0, pos, ref: 2.2 });
      // firing-rate tremolo: source -> tremolo gain (0.65 +/- 0.35) -> level gain, so the pulse depth scales with the level
      const trem = (lvl, rate, depth, shape) => { if (!lvl) return; const bus = AU.wlBus(); lvl.disconnect(); if (lvl.pan) lvl.pan.disconnect();
        const tr = AU.gain(1 - depth); lvl.connect(tr); const o = AU.panner(pos, 2.2); tr.connect(o); o.connect(bus); lvl.pan = o;
        const lfo = AU.ctx.createOscillator(); lfo.type = shape; lfo.frequency.value = rate; const lg = AU.gain(depth); lfo.connect(lg); lg.connect(tr.gain); lfo.start(); AU.loops.push(lfo); };
      trem(g, 21.5 + Math.random(), 0.35, 'sine'); trem(n, 10.8, 0.5, 'square');
      return { g, n }; };
    A.idleC = mkIdle([5.2, 0.6, 16.0], 34);
    A.idleV = mkIdle([-0.2, 0.7, 22.5], 29);
    A.timers = { relay: rnd(8, 18), pass: rnd(6, 14), radio: rnd(4, 8), creak: rnd(5, 10), tick: 0 };
    A.ready = true; A.ctxState = AU.ctx.state;
  } catch (e) { console.warn('worldlife audio setup failed', e); A.ready = true; A.none = true; }
}
function insideAmount(x, z) { // 1 inside the building footprint, 0 on the forecourt / street, smooth through the doorway
  const inX = 1 - smooth(9.8, 10.6, Math.abs(x)); const inZ = (1 - smooth(5.9, 6.7, z)) * smooth(-14.6, -13.8, z); return inX * inZ;
}
const setG = (g, v, tc = 0.25) => { if (g && AU.ctx) g.gain.setTargetAtTime(v, AU.ctx.currentTime, tc); };
function updateAudio(dt, px, pz, active) {
  const A = WL.audio; if (!A) return; if (!A.ready) buildAudio(); if (A.none || !AU.ctx) return;
  // pause / debrief: fade the whole r22 bus out; resume: fade back in
  const mute = !G.playing; if (mute !== A.muted && AU.wl) { A.muted = mute; AU.wl.gain.setTargetAtTime(mute ? 0 : 1, AU.ctx.currentTime, mute ? 0.08 : 0.4); }
  if (mute) return;
  const intro = !!G.intro; const inside = intro ? 0 : insideAmount(px, pz); const outside = 1 - inside;
  const dTube = Math.hypot(px + 5, pz + 3); const near = 1 + 0.8 * (1 - smooth(1.5, 6, dTube));
  const flickDim = WL.fl && WL.fl.lvl < 0.6 ? 0.55 : 1;
  setG(A.fluor, 0.011 * inside * near * flickDim + 0.002 * inside);
  const comp = WL.comp && WL.comp.on ? 1 : 0.12;
  setG(A.cool, 0.05 * inside * comp, 0.4); setG(A.coolN, 0.09 * inside * comp, 0.4);
  const gust = 0.75 + 0.25 * Math.sin(WL.t * 0.37) * Math.sin(WL.t * 0.11 + 1);
  setG(A.wind, (intro ? 0.025 : 0.05) * outside * gust, 0.5); setG(A.windHi, (intro ? 0.004 : 0.008) * outside * gust, 0.5);
  // vehicle idle: audible close to each vehicle; in the intro cab the van's diesel is heard through the hull
  const van = WL.truck ? WL.truck.position : { x: -3, z: 22.5 };
  const dC = Math.hypot(px - 5.2, pz - 17.0), dV = Math.hypot(px - (van.x + 2.8), pz - van.z);
  const lvlC = intro ? 0 : 0.07 * (1 - smooth(2.5, 14, dC));
  const lvlV = intro ? 0.05 : 0.075 * (1 - smooth(3, 15, dV));
  setG(A.idleC.g, lvlC, 0.3); setG(A.idleC.n, lvlC * 0.25, 0.3); setG(A.idleV.g, lvlV, 0.3); setG(A.idleV.n, lvlV * 0.25, 0.3);
  if (A.idleC.g) AU.setPos(A.idleC.g.pan, 5.2, 0.6, 16.0); if (A.idleV.g) AU.setPos(A.idleV.g.pan, van.x + 2.8, 0.7, van.z);
  if (!AU.ready()) return;
  const T = A.timers; const R = Math.random;
  // cooler compressor relay click when it cycles
  T.relay -= dt; if (T.relay <= 0) { T.relay = rnd(18, 40); if (inside > 0.3) AU.relay([9.3, 0.4, -4.6], 0.06); }
  // distant highway traffic
  T.pass -= dt; if (T.pass <= 0) { T.pass = rnd(9, 22); if (outside > 0.2 || intro) AU.carPass([0, 1, 48], (intro ? 0.05 : 0.11) * Math.max(outside, 0.5), rnd(3.8, 6), R() < 0.5 ? 1 : -1); }
  // radio traffic: dash radio in the intro cab, parked units' radios outside
  T.radio -= dt; if (T.radio <= 0) { T.radio = intro ? rnd(3.5, 7) : rnd(12, 28);
    if (intro) AU.radioBlip([G.camera.position.x - 1.5, 1.5, G.camera.position.z], 0.09, 1100);
    else if (outside > 0.4) { const useC = dC < dV; AU.radioBlip(useC ? [5.2, 1.4, 18.3] : [van.x, 1.6, van.z], 0.07, 800); } }
  // chassis / suspension creak from the idling van
  T.creak -= dt; if (T.creak <= 0) { T.creak = rnd(6, 14); if (intro || dV < 9) AU.creak([van.x + 1.5, 0.6, van.z], intro ? 0.05 : 0.06); }
  // entry chime: player crosses the doorway plane (|x| < 1.05, z = 6.05) after the intro
  if (!intro && G.player) { const prev = WL.prevP; if (prev && Math.abs(px) < 1.1 && ((prev.z - 6.05) * (pz - 6.05) < 0) && Math.abs(prev.z - pz) < 1.5) { AU.chime([0, 2.35, 5.75], 0.3); WL.chimes = (WL.chimes || 0) + 1; } WL.prevP = { x: px, z: pz }; }
  else WL.prevP = null;
}

// ---------------- visuals ----------------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function updateVisuals(dt) {
  const t = WL.t;
  // fluorescent: irregular ballast flicker — mostly steady with a faint mains shimmer, occasional stutter bursts and dropouts
  if (WL.tube) { const F = WL.fl; F.t -= dt;
    if (F.t <= 0) { if (F.mode === 'on') { const r = Math.random(); F.mode = r < 0.55 ? 'stutter' : r < 0.85 ? 'dropout' : 'dim'; F.t = F.mode === 'stutter' ? rnd(0.25, 0.9) : F.mode === 'dropout' ? rnd(0.05, 0.16) : rnd(0.4, 1.4); }
      else { F.mode = 'on'; F.t = rnd(1.5, 7); } }
    let lvl = 1;
    if (F.mode === 'stutter') lvl = (Math.sin(t * 95) > -0.2 && Math.random() > 0.25) ? rnd(0.55, 1) : rnd(0.08, 0.3);
    else if (F.mode === 'dropout') lvl = 0.06 + Math.random() * 0.08;
    else if (F.mode === 'dim') lvl = 0.62 + 0.08 * Math.sin(t * 31);
    else lvl = 0.985 + 0.015 * Math.sin(t * 120 * Math.PI * 2 > 1e6 ? 0 : t * 37.7);
    F.lvl += (lvl - F.lvl) * Math.min(1, dt * 45);
    WL.tube.material.color.copy(WL.tubeBase).multiplyScalar(F.lvl);
  }
  // CCTV pan: slow sweep with brief end dwells
  if (WL.cctv) { const per = 16, u = (t % per) / per; const tri = u < 0.5 ? u * 2 : 2 - u * 2; const e = tri * tri * (3 - 2 * tri); WL.cctv.rotation.y = -0.9 + 1.5 * e + 0.35; }
  // cooler compressor LED: steady green while running, slow blink in the off cycle
  if (WL.coolerLed) { const C = WL.comp; C.t -= dt; if (C.t <= 0) { C.on = !C.on; C.t = C.on ? rnd(30, 60) : rnd(8, 14); if (!C.on && AU.ready() && G.playing) AU.relay([9.3, 0.4, -4.6], 0.05); }
    WL.coolerLed.material.opacity = C.on ? 0.85 + 0.1 * Math.sin(t * 2) : (Math.sin(t * 6) > 0 ? 0.7 : 0.05); if (!C.on) WL.coolerLed.material.color.setHex(0xffb030); else WL.coolerLed.material.color.setHex(0x35ff6a); }
  // register screen refresh shimmer
  if (WL.reg) WL.reg.material.color.setScalar(0.94 + 0.04 * Math.sin(t * 75) + (Math.random() < 0.01 ? -0.12 : 0));
  // OPEN neon: irregular dropouts (short flicker bursts) instead of single-frame random blinks
  if (G.openSign) { const N = WL.neon; if (N.seq.length) { N.seq[0].t -= dt; G.openSign.opacity = N.seq[0].o; if (N.seq[0].t <= 0) N.seq.shift(); }
    else { G.openSign.opacity = 0.96 + 0.04 * Math.sin(t * 113); N.t -= dt; if (N.t <= 0) { N.t = rnd(4, 12); const k = 2 + ((Math.random() * 4) | 0); for (let i = 0; i < k; i++) { N.seq.push({ o: 0.25 + Math.random() * 0.2, t: rnd(0.03, 0.07) }); N.seq.push({ o: 1, t: rnd(0.03, 0.09) }); } if (Math.random() < 0.3) N.seq.push({ o: 0.55, t: rnd(0.3, 0.8) }); } } }
  // price pylon LED shimmer
  for (const m of WL.pylon) m.color.setScalar(0.95 + 0.05 * Math.sin(t * 61) * Math.sin(t * 7.3));
  // light spill pools follow the vehicles' strobe pattern
  const fp = flashPattern(performance.now() / 1000);
  if (WL.cruiserPool) { const red = fp[0] >= fp[1]; WL.cruiserPool.material.color.setHex(red ? 0xff1810 : 0x1840ff); WL.cruiserPool.material.opacity = 0.22 * Math.max(fp[0], fp[1]); }
  if (!WL.truck) G.scene.traverse((o) => { if (!WL.truck && o.name === 'swat_truck') WL.truck = o; });
  const van = WL.truck;
  if (WL.vanPool) { if (van) { const red = fp[0] >= fp[1]; WL.vanPool.material.color.setHex(red ? 0xff1810 : 0x1840ff); WL.vanPool.material.opacity = 0.2 * Math.max(fp[0], fp[1]); WL.vanPool.position.x = van.position.x + 0.6; WL.vanPool.position.z = van.position.z; } else WL.vanPool.material.opacity = 0; }
  // idle micro-vibration of chassis (after the intro has parked the van; the cruiser always)
  const idle = Math.sin(t * 2 * Math.PI * 21.5), idle2 = Math.sin(t * 2 * Math.PI * 10.7 + 1.3);
  if (G.cruiser) { const c = G.cruiser, b = WL.cruiserBase; c.position.y = b.y + idle * 0.0016 + idle2 * 0.0008; c.rotation.z = b.rz + idle2 * 0.0009; }
  if (van) { if (!G.intro) { if (WL.vanBase === undefined) WL.vanBase = van.position.y; van.position.y = WL.vanBase + idle * 0.0022 + Math.sin(t * 2 * Math.PI * 9.6) * 0.001; } else van.position.y += idle * 0.0015; }
  // exhaust puffs
  if (WL.ex) { const cam = G.camera; _q.copy(cam.quaternion);
    const srcs = [G.cruiser ? cruiserTail() : null, van ? new THREE.Vector3(van.position.x + 3.28, 0.34, van.position.z + 1.02) : null];
    for (let i = 0; i < WL.exN; i++) { const P = WL.puffs[i]; P.age += dt; if (P.age > P.life) { P.age -= P.life; P.life = rnd(1.8, 2.6); P.dx = rnd(-0.05, 0.05); }
      const src = srcs[P.src]; const u = P.age / P.life;
      if (!src || (P.src === 1 && G.intro && van && van.position.x > 12)) { _s.set(0, 0, 0); _p.set(0, -10, 0); }
      else { const s = 0.12 + u * 0.55; _s.set(s, s, s); _p.set(src.x + (P.dx || 0) * u + Math.sin(t * 0.8 + i) * 0.05 * u, src.y + u * 0.9, src.z + u * 0.25 * (P.src === 0 ? -1 : 1) * 0.3); }
      _m.compose(_p, _q, _s); WL.ex.setMatrixAt(i, _m); }
    WL.ex.instanceMatrix.needsUpdate = true; }
  // dash LEDs (intro cab)
  if (WL.dashLeds) { const L = WL.dashLeds; L[0].material.color.setHex(Math.sin(t * 3.1) > -0.6 ? 0x30ff50 : 0x062a0c); L[1].material.color.setHex(((t * 1.7) % 1) < 0.12 ? 0xffb030 : 0x2a1a04); L[2].material.color.setHex(((t * 0.9 + 0.3) % 1) < 0.5 ? 0x5a0c0c : 0xff3030); if (WL.dashGrp) WL.dashGrp.visible = !!G.intro; }
  // pennants sway
  if (WL.penn) { const pos = WL.penn.geometry.attributes.position, b = WL.pennBase; for (let i = 0; i < pos.count; i++) { const x = b[i * 3], y = b[i * 3 + 1]; const tip = clamp(-y / 0.4, 0, 1);
      pos.setZ(i, tip * (Math.sin(t * 2.3 + x * 0.9) * 0.07 + Math.sin(t * 5.1 + x * 1.7) * 0.025)); pos.setY(i, y + tip * Math.abs(Math.sin(t * 2.3 + x * 0.9)) * 0.02); }
    pos.needsUpdate = true; }
}
function cruiserTail() { // SUV rear is local -Z; tailpipes at local (+-0.62, 0.36, -2.70)
  const c = G.cruiser; _p.set(0.62, 0.36, -2.75).applyMatrix4(c.matrixWorld); return _p.clone();
}

export function resetWorldLife() {
  WL.built = false; WL.t = 0; WL.failed = false; WL.root = null; WL.cruiserPool = null; WL.cruiserBase = null; WL.ex = null; WL.dashLeds = null; WL.dashGrp = null; WL.penn = null; WL.cctv = null; WL.coolerLed = null; WL.reg = null;
}

export function updateWorldLife(dt) {
  if (G.levelId && G.levelId !== 'gas') return;
  if (WL.failed || !G.scene || !G.player) return;
  try {
    if (!WL.built) build();
    const active = G.playing || G.ending;
    if (active) { WL.t += dt; updateVisuals(dt); }
    const P = G.player; const cp = G.camera.position; const px = G.intro ? cp.x : P.pos.x, pz = G.intro ? cp.z : P.pos.z;
    updateAudio(dt, px, pz, active);
  } catch (e) { WL.failed = true; console.warn('worldlife disabled after error', e); }
}
