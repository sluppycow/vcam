import { FPBody, helmetBrim } from './fpbody.js';
import { Intro } from './intro.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { G, A, loadAssets } from './state.js';
import { buildMap } from './map.js';
import { Player } from './player.js';
import { Arsenal, WEAPONS, GLOVES, fx } from './weapons.js';
import { spawnPeople } from './suspects.js';
import { AU } from './audio.js';
import { IN, UI, initInput, pollKeys, lock, isTouch } from './ui.js';
import { cloneRig, tintRig, measureHand, twoBoneIK, orientHand, curl, wristFor } from './fparms.js';
const $ = (id) => document.getElementById(id);
// ---------- seeded RNG so REPLAY repeats a shift and NEXT SHIFT reshuffles ----------
let seed = +(sessionStorage.getItem('vcam.seed') || (Date.now() % 1e9)); sessionStorage.setItem('vcam.seed', seed);
const _rand = Math.random; Math.random = (() => { let s = seed >>> 0; return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
// ---------- settings / loadout ----------
const DEF_S = { sway: true, quality: 'low', sens: 1, vol: 0.9 };
G.settings = Object.assign({}, DEF_S, JSON.parse(localStorage.getItem('vcam.settings') || '{}'));
const urlQ = (location.search.match(/[?&]q=(low|med|high)/) || [])[1]; if (urlQ) G.settings.quality = urlQ;
const saveS = () => localStorage.setItem('vcam.settings', JSON.stringify(G.settings));
const DEF_L = { armor: 'black', gloves: 'black', helmet: 'black', primary: 'carbine', side: 'pistol' };
const LO = Object.assign({}, DEF_L, JSON.parse(localStorage.getItem('vcam.loadout') || '{}'));
const saveL = () => localStorage.setItem('vcam.loadout', JSON.stringify(LO));
const COLORS = { black: ['Matte Black', 0x1b1c1e], ranger: ['Ranger Green', 0x4a5236], coyote: ['Coyote Tan', 0x8a7254], grey: ['Wolf Grey', 0x6a6e70], navy: ['Navy', 0x1e2a44] };
// ---------- renderer ----------
const Q = G.settings.quality; const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q === 'high', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q === 'low' ? 1.25 : Q === 'med' ? 1.5 : 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = Q !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); G.scene = scene;
const camera = new THREE.PerspectiveCamera(86, innerWidth / innerHeight, 0.05, 120); G.camera = camera; scene.add(camera);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
G.vmScene = new THREE.Scene(); G.vmScene.environmentIntensity = 0.12; const vmCam = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.01, 10); G.vmCam = vmCam; G.vmScene.environment = scene.environment;
const vmAmb = new THREE.AmbientLight(0xffffff, 0.15); G.vmScene.add(vmAmb); const vmFill = new THREE.DirectionalLight(0xdfe6ff, 0.55); vmFill.position.set(-0.4, 0.3, -1); G.vmScene.add(vmFill); const vmRim = new THREE.DirectionalLight(0xffffff, 0.45); vmRim.position.set(0.8, 0.6, 0.6); G.vmScene.add(vmRim); const vmKey = new THREE.DirectionalLight(0xfff4e8, 0.6); vmKey.position.set(0.3, 1, 0.6); G.vmScene.add(vmKey); const vmBeam = new THREE.PointLight(0xfff0e0, 0.6, 1.5, 2); vmBeam.position.set(0.1, 0.05, -0.5); G.vmScene.add(vmBeam);
const BodycamShader = { uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uStatic: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.07 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform float uTime,uStatic,uGrain; uniform vec2 uRes; varying vec2 vUv;',
    'float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
    'void main(){ vec2 c=vUv-0.5; c.x*=uRes.x/uRes.y; float r2=dot(c,c); c.x/=uRes.x/uRes.y;',
    ' float k=0.085; vec2 uv=0.5+c*(1.0+k*r2)/(1.0+k*0.32);',
    ' float line=step(0.985,h(vec2(floor(uv.y*90.0),floor(uTime*24.0))))*uStatic; uv.x+=line*0.02*(h(vec2(uTime))-0.5);',
    ' float ca=0.0025*r2*4.0+uStatic*0.004; vec3 col; col.r=texture2D(tDiffuse,uv+c*ca).r; col.g=texture2D(tDiffuse,uv).g; col.b=texture2D(tDiffuse,uv-c*ca).b;',
    ' float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,0.72); col=(col-0.5)*1.08+0.5; col*=vec3(0.97,1.02,0.98); col=col*0.96+0.014;',
    ' float n=h(uv*uRes+fract(uTime*7.13)*91.0)-0.5; col+=n*(uGrain*(1.25-l)+uStatic*0.35);',
    ' col*=1.0-0.035*sin(vUv.y*uRes.y*1.6);',
    ' col*=1.0-smoothstep(0.18,0.62,r2*1.6)*0.62;',
    ' if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) col=vec3(0.0);',
    ' gl_FragColor=vec4(clamp(col,0.0,1.0),1.0); }'].join('\n') };
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); const vmPass = new RenderPass(G.vmScene, vmCam); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass); composer.addPass(new OutputPass()); const bc = new ShaderPass(BodycamShader); composer.addPass(bc);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = vmCam.aspect = w / h; camera.fov = w / h < 1.6 ? 92 : 86; camera.updateProjectionMatrix(); vmCam.fov = w / h < 1.6 ? 58 : 54; G.vmFovBase = vmCam.fov; vmCam.updateProjectionMatrix(); bc.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); }
addEventListener('resize', resize); resize();

// ---------- menu / settings ----------
let P = null, W = null, started = false, paused = false; G.stats = null;
const show = (id, on) => $(id).classList.toggle('hidden', !on);
function syncSettings() { $('sSway').textContent = G.settings.sway ? 'ON' : 'OFF'; $('sSway').classList.toggle('sel', G.settings.sway); document.querySelectorAll('.q').forEach((b) => b.classList.toggle('sel', b.dataset.q === G.settings.quality)); $('sSens').value = G.settings.sens; $('sVol').value = G.settings.vol; }
$('sSway').onclick = () => { G.settings.sway = !G.settings.sway; saveS(); syncSettings(); };
document.querySelectorAll('.q').forEach((b) => (b.onclick = () => { if (G.settings.quality === b.dataset.q) return; G.settings.quality = b.dataset.q; saveS(); location.reload(); }));
$('sSens').oninput = (e) => { G.settings.sens = +e.target.value; saveS(); }; $('sVol').oninput = (e) => { G.settings.vol = +e.target.value; AU.setVol(G.settings.vol); saveS(); };
$('bSet').onclick = () => { syncSettings(); show('sResume', false); show('sQuit', false); show('sBack', true); show('settings', true); };
$('sBack').onclick = () => show('settings', false);
$('sResume').onclick = () => resume(); $('sQuit').onclick = () => { sessionStorage.removeItem('vcam.seed'); location.reload(); };
function pause(fromLock) { if (!started || G.ending) return; if (paused && !fromLock) { resume(); return; } paused = true; G.playing = false; syncSettings(); show('sResume', true); show('sQuit', true); show('sBack', false); show('settings', true); if (document.pointerLockElement) document.exitPointerLock(); }
function resume() { paused = false; G.playing = true; show('settings', false); lock(); AU.resume(); }
// ---------- customize ----------
let pv = null;
function buildCust() {
  const o = $('custOpts'); const grp = (label, key, opts) => '<div class="grp"><div class="gl">' + label + '</div>' + opts.map(([k, n, c]) => '<button class="opt' + (LO[key] === k ? ' sel' : '') + '" data-k="' + key + '" data-v="' + k + '">' + (c !== undefined ? '<span class="sw"><i style="background:#' + c.toString(16).padStart(6, '0') + '"></i>' + n + '</span>' : n) + '</button>').join('') + '</div>';
  const col = (keys) => keys.map((k) => [k, COLORS[k][0], COLORS[k][1]]);
  o.innerHTML = '<div class="gl" style="color:#ff4a3a">SPECIAL FORCES OPERATOR · SF-UNIT 04</div>' + grp('ARMOR COLOR', 'armor', col(['black', 'ranger', 'coyote', 'grey', 'navy'])) + grp('GLOVE COLOR (also your first-person gloves)', 'gloves', col(['black', 'coyote', 'ranger', 'grey'])) + grp('HELMET COLOR', 'helmet', col(['black', 'ranger', 'coyote', 'grey']))
    + grp('PRIMARY', 'primary', [['carbine', '5.56 TACTICAL CARBINE'], ['shotgun', '12GA TACTICAL SHOTGUN']]) + grp('SIDEARM', 'side', [['pistol', '9MM TACTICAL PISTOL'], ['service', 'STEEL SERVICE PISTOL']]);
  o.querySelectorAll('.opt').forEach((b) => (b.onclick = () => { LO[b.dataset.k] = b.dataset.v; saveL(); buildCust(); paintPreview(); }));
}
let pv_back = null;
function initPreview() {
  const cv = $('pv'); const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Scene(); s.background = new THREE.Color(0x0b0d0f); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.5;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 1.25, 4.2); cam.lookAt(0, 1.0, 0);
  const key = new THREE.SpotLight(0xffffff, 40, 12, 0.6, 0.5); key.position.set(2, 4, 3); s.add(key); s.add(new THREE.HemisphereLight(0x9aaabb, 0x101010, 0.8)); const rim = new THREE.DirectionalLight(0x88aaff, 1.2); rim.position.set(-3, 2, -3); s.add(rim);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.6 })); fl.rotation.x = -Math.PI / 2; s.add(fl);
  // the same rigged operator as the first-person body; gloves are the hand/finger skin weights tinted in the glove colour (tintRig), like first person
  const { o: rig, B, anims } = cloneRig(); s.add(rig); rig.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(rig); const clip = anims.find((c) => c.name === 'Idle_Loop'); if (clip) mixer.clipAction(clip).play();
  rig.updateMatrixWorld(true); measureHand(B, 'L'); measureHand(B, 'R');
  // gear is parented to the bones, so it moves with the body; sizes/offsets measured from the mannequin's head and torso in bone space
  const gear = (name, bone, sc, pos, cut) => { const g = A.models[name]; if (!g || !bone) return null; const o = g.scene.clone(true); o.updateMatrixWorld(true);
    o.traverse((m) => { if (!m.isMesh) return; m.material = m.material.clone(); m.frustumCulled = false; if (cut != null) { const ge = m.geometry = m.geometry.clone(); const p = ge.attributes.position, ix = ge.index; const v = new THREE.Vector3(); const keep = []; const low = (i) => v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y < cut; const n = ix ? ix.count : p.count; for (let t = 0; t < n; t += 3) { const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2; if (!(low(a) && low(b) && low(c))) keep.push(a, b, c); } ge.setIndex(keep); } });
    const w = new THREE.Group(); w.add(o); w.scale.setScalar(sc); w.position.set(...pos); bone.add(w); return w; };
  const helmet = gear('gear_helmet', B.head, 0.152, [0, 0.145, -0.008], -0.5); // shell clears the head by 1.5-3 cm all round, rim just above the brow; dangling chin strap removed (it cut through the jaw)
  const carrier = gear('gear_carrier', B.spine003, 0.316, [0, -0.045, 0.049]); if (carrier) carrier.scale.set(0.316, 0.29, 0.337); // front plate panel 1 cm off the chest, rear cummerbund 1 cm off the back (29 cm deep torso), plate top at the sternum, straps over the shoulders
  if (carrier) { const bp = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.31, 0.026, 2, 0.008), new THREE.MeshStandardMaterial({ roughness: 0.85 })); bp.position.set(0, 0.0, -0.165); bp.rotation.x = 0.12; B.spine003.add(bp); pv_back = bp; } // the asset is front-plate + harness only; real carriers have a back plate
  pv = { r, s, cam, rig, B, mixer, carrier, helmet, back: pv_back, cv, t: 0 }; window.VCAM.pv = pv; paintPreview();
}
function previewGun(k) { const d = WEAPONS[k]; const src = d && A.models[d.model]; if (!src) return null; const gr = new THREE.Group(); const c = src.scene.clone(true); c.rotation.set(...(d.rot || [0, 0, 0])); gr.add(c);
  c.traverse((q) => { if (/_b$|magazine_empty|bullet|_hit$/.test(q.name)) q.visible = false; if (q.isMesh) { q.material = q.material.clone(); q.material.envMapIntensity = 0.6; q.frustumCulled = false; } }); return gr; }
// holds per primary, in the gun frame (-Z muzzle): palm targets from the weapon rig, finger/thumb directions, finger curl
const HOLD = { carbine: { R: [[0.028, -0.062, 0.082], [-0.5, -0.3, -0.8], [0, 0.95, 0.3], { index: 0.25, middle: 1.3, ring: 1.35, pinky: 1.35, thumb: 0.6 }], L: [[-0.03, -0.035, -0.2], [0.85, 0.4, -0.15], [0, 0.1, -1], { index: 1.0, middle: 1.05, ring: 1.05, pinky: 1.05, thumb: 0.45 }] },
  shotgun: { R: [[0.032, -0.055, 0.475], [-0.5, -0.35, -0.8], [0, 0.95, 0.3], { index: 0.25, middle: 1.3, ring: 1.35, pinky: 1.35, thumb: 0.6 }], L: [[-0.03, -0.06, 0.03], [0.85, 0.45, -0.1], [0, 0.1, -1], { index: 1.05, middle: 1.1, ring: 1.1, pinky: 1.1, thumb: 0.45 }] } };
function paintPreview() { if (!pv) return; const tint = (o, c, rough) => o && o.traverse((m) => { if (m.isMesh) { m.material.color.setHex(c); if (rough) m.material.roughness = rough; } });
  if (pv.gloveK !== LO.gloves) { pv.gloveK = LO.gloves; tintRig(pv.rig, GLOVES[LO.gloves] ?? GLOVES.black, 0x2a2d30); }
  if (pv.gunK !== LO.primary) { if (pv.gun) pv.gun.removeFromParent(); pv.gunK = LO.primary; pv.gun = previewGun(LO.primary); if (pv.gun) pv.rig.add(pv.gun); }
  if (pv.sideK !== LO.side) { if (pv.holster) pv.holster.removeFromParent(); pv.sideK = LO.side; pv.holster = null; const p = previewGun(LO.side); const th = pv.B.thighR; if (p && th) { // belt holster on the right hip: muzzle down, slide forward, grip up and back
      const h = new THREE.Group(); const hm = new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.7 }); const body = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.16, 0.075, 2, 0.006), hm); body.position.set(0, -0.06, 0.005); h.add(body);
      p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))); h.add(p);
      pv.rig.add(h); h.position.set(-0.215, 0.83, -0.005); pv.rig.updateMatrixWorld(true); th.attach(h); pv.holster = h; } }
  tint(pv.carrier, COLORS[LO.armor][1], 0.85); tint(pv.back, COLORS[LO.armor][1], 0.85); tint(pv.helmet, COLORS[LO.helmet][1], 0.5); }
const _pv = { v: new THREE.Vector3(), q: new THREE.Quaternion() };
function drawPreview(dt) { if (!pv || $('cust').classList.contains('hidden')) return; const { r, cv, cam } = pv; const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(w * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  pv.t += dt; pv.mixer.update(dt); pv.rig.rotation.y = pv.yaw ?? Math.sin(pv.t * 0.4) * 0.6; /* pv.yaw: test/turntable override */ pv.rig.updateMatrixWorld(true);
  const g = pv.gun, B = pv.B, H = HOLD[pv.gunK]; if (g && H) { // low ready: stock under the right arm, muzzle down-left in front of the legs; the gun is parented to the body, the arms are solved onto it every frame
    if (pv.gunK === 'shotgun') { // port arms: the long pump gun diagonal across the chest, right hand on the grip at the belt, left hand on the forend by the left shoulder, muzzle up-left
      if (!pv.portQ) { const d = new THREE.Vector3(0.49, 0.82, 0.27).normalize(); const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); let best = -9, bq = q0; for (let a = 0; a < 6.283; a += 0.05) { const q = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q); if (up.z > best) { best = up.z; bq = q; } } pv.portQ = bq; }
      g.quaternion.copy(pv.portQ); g.position.set(0.14, 1.32, 0.33).sub(new THREE.Vector3(...H.L[0]).applyQuaternion(g.quaternion)); }
    else { g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0.5, -0.5, 0.7).normalize()); g.rotateZ(1.25); g.position.set(-0.07, 1.06, 0.24); } // carbine low ready: stock under the right arm, muzzle down-left
    g.updateMatrixWorld(true);
    const gq = g.getWorldQuaternion(_pv.q); const Wd = (a) => new THREE.Vector3(...a).applyQuaternion(gq); const Pp = (a) => g.localToWorld(new THREE.Vector3(...a)); const Rl = (a) => pv.rig.localToWorld(new THREE.Vector3(...a));
    for (const s of ['R', 'L']) { const [pa, f, t, cu] = H[s]; const hb = B['hand' + s]; const fW = Wd(f), tW = Wd(t); const wr = wristFor(hb, Pp(pa), fW, tW); twoBoneIK(B['upper_arm' + s], B['forearm' + s], hb, wr, Rl([s === 'R' ? -0.5 : 0.5, 0.85, -0.25])); orientHand(hb, fW, tW); curl(B, s, cu); } }
  r.render(pv.s, cam); }
$('bCust').onclick = () => { show('cust', true); buildCust(); if (!pv) initPreview(); };
$('custDone').onclick = () => show('cust', false);
// ---------- boot ----------
(async () => {
  initInput(pause);
  await Promise.all([loadAssets(Q, (k) => { $('load').firstElementChild.style.width = (k * 100) + '%'; }), AU.load()]);
  $('loadMsg').textContent = sessionStorage.getItem('vcam.next') ? 'NEXT SHIFT READY — suspects repositioned' : (isTouch ? 'Landscape · headphones recommended' : 'Headphones recommended · bodycam footage may be disturbing');
  show('menuBtns', true); window.VCAM.ready = true;
})();
$('bPlay').onclick = () => start();
function start() {
  if (started) return; started = true; AU.resume(); show('menu', false); show('hud', false); $('hud').classList.remove('hidden');
  G.stats = { shots: 0, hits: 0, arrested: 0, neutralized: 0, rescued: 0, hostageHit: 0, roeViol: 0, t0: performance.now() };
  buildMap(Q); spawnPeople();
  P = new Player(1.8, 13.5, 0.05); G.player = P; P.hitsTaken = 0; P.hp = 20; G.lastShotAt = -99; G.lastHitTime = -99;
  W = new Arsenal(LO); G.arsenal = W; G.fpbody = new FPBody(LO); G.brim = helmetBrim(G.vmScene, COLORS[LO.helmet][1]);
  const noIntro = new URLSearchParams(location.search).has('nointro'); if (!noIntro) { IN.mash = 0; const it = new Intro(); it.onDone = () => { IN.mash = 0; }; }
  for (const [n, p, v] of G.soundSpots) AU.loop(n, p, v); for (const [p, f, v] of G.humSpots) AU.hum(p, f, v); AU.ambience();
  G.playing = true; lock(); sessionStorage.removeItem('vcam.next');
  if (noIntro) setTimeout(() => { AU.play('mc_squelch', { vol: 0.5, offset: 0, dur: 0.5 }); const l = 'Dispatch to SF-Unit 04: 2-11 in progress, Quik Stop, 4th and Delmar. Multiple armed suspects inside, clerk possibly held. You are first on scene. Use caution.'; UI.sub('DISPATCH: "' + l + '"', 9); AU.speak(l, { rate: 1.12, pitch: 0.85 }); const st = AU.loop('mc_static', null, 0.05); setTimeout(() => { if (st) st.gain.value = 0; AU.play('radio_end', { vol: 0.4 }); }, 9000); }, 900);
}

// ---------- interaction ----------
let useHeld = false, holdK = 0, yellCd = 0, endT = 0;
const frustum = new THREE.Frustum(), pmx = new THREE.Matrix4();
function nearestPerson() { let best = null, bd = 1.7; const f = P.forward().setY(0).normalize(); for (const p of G.people) { if (p.dead) continue; const ok = p.kind === 'hostage' ? !p.secured : (p.surrendered && !p.cuffed); if (!ok) continue; const to = new THREE.Vector3().subVectors(p.pos, P.pos).setY(0); const d = to.length(); if (d < bd && f.dot(to.normalize()) > 0.2) { bd = d; best = p; } } return best; }
function nearestDoor(r = 1.9) { let best = null, bd = r; const f = P.forward().setY(0).normalize(); for (const d of G.doors) { const to = new THREE.Vector3(d.cx - P.pos.x, 0, d.cz - P.pos.z); const dist = to.length(); if (dist < bd && (dist < 0.8 || f.dot(to.normalize()) > 0.35)) { bd = dist; best = d; } } return best; }
function interact(dt) {
  for (const k of IN.press) { if (k === 'use') useHeld = true; if (k === 'useUp') useHeld = false; }
  const pressed = IN.press; const per = nearestPerson(); const door = nearestDoor();
  if (pressed.has('reload')) W.reload(P); if (pressed.has('w1')) W.select(0); if (pressed.has('w2')) W.select(1); if (pressed.has('swap')) W.swap();
  yellCd -= dt; if (pressed.has('yell') && yellCd <= 0) { yellCd = 1.6; const l = ['POLICE! DROP THE WEAPON!', 'POLICE! GET ON THE GROUND! NOW!', 'DROP IT! HANDS WHERE I CAN SEE THEM!'][G.yells = ((G.yells || 0) + 1) % 3]; UI.sub('YOU: "' + l + '"', 2); AU.speak(l, { rate: 1.25, pitch: 0.75, vol: 1 }); for (const p of G.people) if (p.kind === 'robber') p.yelled(P); }
  if (pressed.has('breach')) { const d = nearestDoor(1.8); if (d) { const r = d.kick(P); UI.warn(r === 'HOLDS' ? 'DOOR HOLDS — KICK AGAIN' : r === 'ALREADY OPEN' ? 'ALREADY OPEN' : 'BREACH! ' + d.name, 'amber', 1.2); } }
  if (per) { UI.prompt(per.kind === 'hostage' ? 'HOLD <kbd>F</kbd> SECURE HOSTAGE' : 'HOLD <kbd>F</kbd> CUFF SUSPECT'); if (useHeld) { holdK += dt / 0.9; UI.progress(holdK, per.kind === 'hostage' ? 'SECURING...' : 'CUFFING...'); if (holdK >= 1) { holdK = 0; useHeld = false; per.kind === 'hostage' ? per.secure() : per.cuff(); UI.progress(0); UI.warn(per.kind === 'hostage' ? 'HOSTAGE SECURED' : 'SUSPECT IN CUSTODY', 'green', 1.6); } } else { holdK = 0; UI.progress(0); } }
  else { holdK = 0; UI.progress(0);
    if (door) { const dg = Math.abs(door.a) * 57.3; const st = door.locked ? 'LOCKED · <kbd>B</kbd> BREACH' : dg < 8 ? '<kbd>F</kbd> PEEK · <kbd>B</kbd> BREACH' : dg < 50 ? '<kbd>F</kbd> OPEN · <kbd>B</kbd> BREACH' : '<kbd>F</kbd> CLOSE'; UI.prompt(door.name + '<br>' + (isTouch ? st.replace(/<kbd>F<\/kbd>/, 'PEEK btn:').replace(/<kbd>B<\/kbd>/, '') : st));
      if (pressed.has('use')) { useHeld = false; const r = dg < 8 ? door.peek(P) : dg < 50 ? door.open(P) : door.close(); if (r === 'LOCKED') UI.warn('LOCKED — BREACH IT', 'amber', 1.2); } }
    else UI.prompt(''); }
  IN.press.clear();
}
function events() {
  for (const e of G.events) { for (const p of G.people) { if (p.kind !== 'robber' || p.dead || p.surrendered) continue; const d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
    if (e.type === 'gunshot' && e.player && d < 25) { p.alert = true; p.aware = 1; p.lastKnown = P.pos.clone(); }
    if (e.type === 'step' && d < e.loud) { p.aware = Math.min(1, p.aware + 0.25); if (p.aware > 0.5) p.lastKnown = P.pos.clone(); }
    if (e.type === 'noise' && d < e.loud) { p.alert = true; p.aware = 1; p.lastKnown = P.pos.clone(); }
    if (e.type === 'breach' && d < 4.5) { const n = e.door.normal(); const side = Math.sign((p.pos.x - e.x) * n.x + (p.pos.z - e.z) * n.z); if (side === e.far) { p.stun = 1.5; p.react = 0; p.hitT = 0.5; p.play('Hit_Chest', { once: true, fade: 0.05 }); } p.alert = true; p.aware = 1; p.lastKnown = P.pos.clone(); } } }
  G.events.length = 0;
}
function spotHud() { let r = null, s = null, h = null; for (const p of G.people) { if (!p.spotted || p.dead) continue; if (p.kind === 'robber') { if (p.cuffed) continue; if (p.surrendered) s = p; else r = p; } else if (!p.secured) h = p; else h = h || p; }
  if (r) UI.spot('⚠ ARMED SUSPECT', 'red'); else if (s) UI.spot('▲ SUSPECT COMPLIANT — CUFF (F)', 'amber'); else if (h) UI.spot(h.secured ? '● HOSTAGE SECURED' : '● HOSTAGE — HOLD FIRE', 'green'); else UI.spot(null); }
function checkEnd(dt) { if (G.ending) return; const rob = G.people.filter((p) => p.kind === 'robber'); const done = rob.every((p) => p.dead || p.cuffed);
  if (P.dead) { G.ending = true; setTimeout(() => debrief(false), 2200); UI.warn('OFFICER DOWN', 'red', 3); G.staticBurst = 2; return; }
  if (done) { endT += dt; if (endT > 1.2) { G.ending = true; UI.sub('YOU: "Dispatch, SF-04. Code 4, scene secure. Send EMS."', 4); AU.speak('Dispatch, S F zero four. Code four, scene secure. Send E M S.', { rate: 1.1, pitch: 0.8 }); setTimeout(() => debrief(true), 3500); } } }
function debrief(win) {
  G.playing = false; if (document.pointerLockElement) document.exitPointerLock(); const S = G.stats; const t = (performance.now() - S.t0) / 1000; const rob = G.people.filter((p) => p.kind === 'robber'); const hos = G.people.filter((p) => p.kind === 'hostage');
  let score = 100 - S.roeViol * 25 - S.hostageHit * 30 - hos.filter((h) => h.dead).length * 20 + S.arrested * 5 - (win ? 0 : 40); const roe = score >= 100 ? 'S — BY THE BOOK' : score >= 85 ? 'A — CLEAN' : score >= 70 ? 'B — ACCEPTABLE' : score >= 50 ? 'C — UNDER REVIEW' : 'F — SUSPENDED';
  $('dTitle').textContent = win ? 'CODE 4 · SCENE SECURE' : (P.stabbed ? 'OFFICER DOWN · STABBED' : 'OFFICER DOWN'); $('caseNo').textContent = String(seed % 100000).padStart(5, '0');
  const row = (a, b) => '<div>' + a + '<span class="g">' + b + '</span></div>';
  $('dStats').innerHTML = row('Suspects arrested', S.arrested + ' / ' + rob.length) + row('Suspects neutralized', S.neutralized) + row('Hostages rescued', S.rescued + ' / ' + hos.length) + row('Hostages harmed', S.hostageHit) + row('ROE violations', S.roeViol) + row('Shots fired / hits', S.shots + ' / ' + S.hits) + row('Hits taken', P.hitsTaken + ' (' + P.hp + '/20 HP)') + row('XP this shift', '+' + (S.xp || 0)) + row('Total XP', (+localStorage.getItem('vcam.xp') || 0)) + row('Time', Math.floor(t / 60) + 'm ' + String(Math.floor(t % 60)).padStart(2, '0') + 's') + row('<b>ROE RATING</b>', roe);
  show('debrief', true); show('hud', false); window.VCAM.debriefShown = true;
}
$('dReplay').onclick = () => { sessionStorage.setItem('vcam.next', '1'); location.reload(); };
$('dNext').onclick = () => { sessionStorage.setItem('vcam.seed', String((seed * 7919 + 13) % 1e9)); sessionStorage.setItem('vcam.next', '1'); location.reload(); };
$('dMenu').onclick = () => { sessionStorage.removeItem('vcam.seed'); location.reload(); };
function struggle(dt) {
  const S = G.struggle, r = S.r; if (!S.started) { S.started = true; IN.mash = 0; } let n = IN.mash || 0; IN.mash = 0; IN.press.clear(); S.n += n; S.t -= dt;
  const el = $('struggle'); el.classList.add('show'); el.querySelector('i').style.width = Math.min(100, S.n / S.need * 100) + '%'; el.querySelector('b').textContent = Math.max(0, S.t).toFixed(1) + 's';
  const to = new THREE.Vector3().subVectors(r.headPos(), camera.position); P.yaw += (Math.atan2(-to.x, -to.z) - P.yaw) * Math.min(1, dt * 8); P.pitch += (Math.atan2(to.y, Math.hypot(to.x, to.z)) - P.pitch) * Math.min(1, dt * 8); G.shake = Math.max(G.shake, 0.25); P.update(dt, { mx: 0, my: 0, lookX: 0, lookY: 0, press: new Set() }, 0);
  if (n && Math.random() < 0.5) AU.play('fd_barge1', { vol: 0.4, rate: 1.4 + Math.random() * 0.4 });
  if (S.n >= S.need) { G.struggle = null; el.classList.remove('show'); r.neckSnap(P); UI.warn('KNIFE STRIPPED — CQC TAKEDOWN', 'green', 2); }
  else if (S.t <= 0) { G.struggle = null; el.classList.remove('show'); AU.play('fd_splinter1', { vol: 0.8, rate: 1.6, dur: 0.4 }); P.hp = 0; P.dead = true; P.stabbed = true; UI.hit(); G.staticBurst = 2; }
}
// ---------- loop ----------
let last = performance.now(), fpsA = 60;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; fpsA += (1 / Math.max(dt, 1e-3) - fpsA) * 0.05; G.fps = fpsA;
  drawPreview(dt);
  if (!started) return;
  if (G.playing || G.ending) {
    G.time += dt; pollKeys();
    if (G.struggle && !P.dead) struggle(dt); else if (G.intro) { if (IN.mash > 0) { IN.mash = 0; G.intro.skip(); } else G.intro.update(dt); } else if (!P.dead && G.playing) { P.update(dt, IN, W.ads); G.fpbody.update(P, dt); W.update(dt, P, IN); W.tryFire(IN.fire, IN.firePress, P); interact(dt); } IN.firePress = false;
    camera.updateMatrixWorld(); pmx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pmx);
    events(); for (const p of G.people) { p.update(dt, P); p.updVis(dt, camera, frustum); } spotHud();
    for (const d of G.doors) d.update(dt); fx.update(dt);
    for (const f of G.flick) { f.t -= dt; if (f.t <= 0) { f.off = Math.random() < f.f; f.t = f.off ? 0.03 + Math.random() * 0.12 : 0.2 + Math.random() * 3; if (f.off && Math.random() < 0.5) AU.play('buzz', { pos: f.l.position.toArray(), vol: 0.15, offset: 0.2, dur: 0.15 }); } f.l.intensity = f.off ? f.l.userData.base * 0.08 : f.l.userData.base; }
    if (G.tubes) { G.tubes[2].material.color.setScalar(G.flick[0] && G.flick[0].off ? 0.1 : 1); }
    const ph = Math.floor(G.time * 3.2) % 2; if (G.police) { if (G.police.length > 1) { G.police[0].intensity = ph ? 26 : 0; G.police[1].intensity = ph ? 0 : 26; } else { G.police[0].color.setHex(ph ? 0xff1020 : 0x1040ff); G.police[0].intensity = 22; } }
    if (G.lightbar) { G.lightbar.red.color.setHex(ph ? 0xff2020 : 0x300000); G.lightbar.blue.color.setHex(ph ? 0x000030 : 0x2040ff); }
    if (G.openSign) G.openSign.opacity = Math.random() < 0.02 ? 0.2 : 1; if (G.monitor) G.monitor.color.setScalar(0.75 + Math.random() * 0.25);
    vmCam.position.set(0, 0, 0); vmCam.quaternion.identity(); vmCam.rotation.z = 0; if (G.vmDebug) { vmCam.position.set(...G.vmDebug.p); vmCam.lookAt(new THREE.Vector3(...G.vmDebug.t)); } vmAmb.intensity = 0.06 + (P.flash ? 0.1 : 0) + 0.25 * Math.max(0, ...[0].concat(G.lit.map((s) => (s.on() ? Math.max(0, 1 - Math.hypot(P.pos.x - s.x, P.pos.z - s.z) / s.r) : 0)))); vmBeam.intensity = P.flash ? 0.05 : 0;
    document.body.classList.toggle('struggling', !!G.struggle); UI.update(dt, P, W); AU.listener(camera); checkEnd(dt);
    G.staticBurst = Math.max(0, (G.staticBurst || 0) - dt); bc.uniforms.uStatic.value = Math.min(1, G.staticBurst * 1.5) + (P.hp <= 6 ? 0.12 : 0);
  }
  bc.uniforms.uTime.value = now / 1000; composer.render();
}
requestAnimationFrame(frame);
// ---------- debug/test API ----------
window.VCAM = { THREE, A, vmCam, G, IN, UI, start, pause, debrief, get P() { return P; }, get W() { return W; },
  tp(x, z, yaw = null, pitch = 0) { P.pos.set(x, 0, z); if (yaw !== null) P.yaw = yaw; P.pitch = pitch; },
  press(k) { IN.press.add(k); }, skipIntro() { if (G.intro) G.intro.skip(); }, people() { return G.people.map((p) => ({ kind: p.kind, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), state: p.state, dead: p.dead, surrendered: p.surrendered, cuffed: p.cuffed, secured: p.secured, spotted: p.spotted, alert: p.alert, pers: p.pers })); },
  doors() { return G.doors.map((d) => ({ name: d.name, a: +(d.a * 57.3).toFixed(1), locked: d.locked, state: d.state })); } };
document.getElementById('bSkip').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (G.intro) G.intro.skip(); });
