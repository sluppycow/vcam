import { FPBody, helmetBrim } from './fpbody.js';
import { buildCarrier } from './carrier.js';
import { Intro } from './intro.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, A, loadAssets, losClear } from './state.js';
import { Player } from './player.js';
import { Arsenal, WEAPONS, GLOVES, UNIFORMS, fx } from './weapons.js';
import { getLevel, loadSavedLevel, saveLevel, nextLevelId, clearWorld } from './levels.js';
import { AU } from './audio.js';
import { IN, UI, initInput, pollKeys, lock, isTouch } from './ui.js';
import { cloneRig, tintRig, measureHand, twoBoneIK, bonesOf } from './fparms.js';
import { buildBalaclava, BALA, BALA_GLSL, BALA_FRAG } from './balaclava.js';
import { GRIPS, prepFingers, fingerPose, fingerQuat, handQuatGun } from './grips.js';
import { updateWorldLife } from './worldlife.js';
import { installBWLook } from './bwpass.js';
import { installFaceBlur, createPreviewFaceBlur } from './faceblur.js'; // r25 face redaction
import { tracker } from './tracker.js'; // r23 HUD
import { buildBearCat } from './vehicles.js';
import { Net, defaultCallsign, saveCallsign } from './net.js';
import { CoopAvatars } from './coop_avatars.js';
import { DEF_X, sanitizeLoadout, UNIFORM_X, COLOR_X, GLOVE_X, HEADGEAR, FACEWEAR, RIGS, PATCHES, SLEEVES, FINISHES, attachOperatorGear, applyOperatorGear, dressGun, camoMaterial, SKIN } from './customize.js'; // r26 customization
const $ = (id) => document.getElementById(id);
// ---------- seeded RNG so REPLAY repeats a shift and NEXT SHIFT reshuffles ----------
let seed = +(sessionStorage.getItem('vcam.seed') || (Date.now() % 1e9)); sessionStorage.setItem('vcam.seed', seed);
const _rand = Math.random; let _rngS = seed >>> 0;
function resetRng(newSeed) { seed = (+newSeed || 1) % 1e9; _rngS = seed >>> 0; }
Math.random = () => { _rngS |= 0; _rngS = (_rngS + 0x6D2B79F5) | 0; let t = Math.imul(_rngS ^ (_rngS >>> 15), 1 | _rngS); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// ---------- settings / loadout ----------
const DEF_S = { sway: true, quality: 'low', sens: 1, vol: 0.9, look: 'bw' };
G.settings = Object.assign({}, DEF_S, JSON.parse(localStorage.getItem('vcam.settings') || '{}'));
const urlQ = (location.search.match(/[?&]q=(low|med|high)/) || [])[1]; if (urlQ) G.settings.quality = urlQ;
const saveS = () => localStorage.setItem('vcam.settings', JSON.stringify(G.settings));
const DEF_L = { armor: 'black', gloves: 'black', helmet: 'black', primary: 'carbine', side: 'pistol', uniform: 'ranger', bala: 'on', ...DEF_X };
const LO = sanitizeLoadout(Object.assign({}, DEF_L, JSON.parse(localStorage.getItem('vcam.loadout') || '{}')));
const saveL = () => localStorage.setItem('vcam.loadout', JSON.stringify(LO));
const COLORS = { black: ['Matte Black', 0x1b1c1e], ranger: ['Ranger Green', 0x4a5236], coyote: ['Coyote Tan', 0x8a7254], grey: ['Wolf Grey', 0x6a6e70], navy: ['Navy', 0x1e2a44], ...COLOR_X };
// ---------- renderer ----------
const Q = G.settings.quality; const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q === 'high', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q === 'low' ? 1.25 : Q === 'med' ? 1.5 : 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = Q !== 'low'; G.renderer = renderer; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); G.scene = scene;
const camera = new THREE.PerspectiveCamera(86, innerWidth / innerHeight, 0.05, 120); G.camera = camera; scene.add(camera);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
G.vmScene = new THREE.Scene(); G.vmScene.environmentIntensity = 0.12; const vmCam = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.01, 10); G.vmCam = vmCam; G.vmScene.environment = scene.environment;
const vmAmb = new THREE.AmbientLight(0xffffff, 0.15); G.vmScene.add(vmAmb); const vmFill = new THREE.DirectionalLight(0xdfe6ff, 0.55); vmFill.position.set(-0.4, 0.3, -1); G.vmScene.add(vmFill); const vmRim = new THREE.DirectionalLight(0xffffff, 0.45); vmRim.position.set(0.8, 0.6, 0.6); G.vmScene.add(vmRim); const vmKey = new THREE.DirectionalLight(0xfff4e8, 0.6); vmKey.position.set(0.3, 1, 0.6); G.vmScene.add(vmKey); const vmBeam = new THREE.PointLight(0xfff0e0, 0.6, 1.5, 2); vmBeam.position.set(0.1, 0.05, -0.5); G.vmScene.add(vmBeam);
const BodycamShader = { uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uStatic: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.07 }, uClean: { value: 0 }, uBypass: { value: 0 }, uBoot: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: [
    'uniform sampler2D tDiffuse; uniform float uTime,uStatic,uGrain,uClean,uBypass,uBoot; uniform vec2 uRes; varying vec2 vUv;',
    'float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
    'void main(){ if(uBypass>0.5){ gl_FragColor=texture2D(tDiffuse,vUv); return; } vec2 c=vUv-0.5; c.x*=uRes.x/uRes.y; float r2=dot(c,c); c.x/=uRes.x/uRes.y;',
    ' float k=0.085; vec2 uv=0.5+c*(1.0+k*r2)/(1.0+k*0.32);',
    ' float line=step(0.985,h(vec2(floor(uv.y*90.0),floor(uTime*24.0))))*uStatic; uv.x+=line*0.02*(h(vec2(uTime))-0.5);',
    ' float ca=0.0025*r2*4.0+uStatic*0.004; vec3 col; col.r=texture2D(tDiffuse,uv+c*ca).r; col.g=texture2D(tDiffuse,uv).g; col.b=texture2D(tDiffuse,uv-c*ca).b;',
    ' float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(vec3(l),col,0.72); col=(col-0.5)*1.08+0.5; col*=vec3(0.97,1.02,0.98); col=col*0.96+0.014;',
    ' float n=h(uv*uRes+fract(uTime*7.13)*91.0)-0.5; col+=n*(uGrain*(1.25-l)*(1.0-uClean)+uStatic*0.35);',
    ' col*=1.0-0.035*(1.0-uClean)*sin(vUv.y*uRes.y*1.6);',
    ' col*=1.0-smoothstep(0.18,0.62,r2*1.6)*0.62;',
    ' if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) col=vec3(0.0);',
    ' if(uBoot>0.0){ float bn=h(floor(vUv*uRes/vec2(3.0,2.0))+floor(uTime*60.0)); float scan=0.85+0.15*sin(vUv.y*uRes.y*1.2+uTime*40.0); float wipe=smoothstep(0.10,0.55,uBoot); col=mix(vec3(bn*0.75*scan),col,wipe); col*=smoothstep(0.0,0.10,uBoot); col=mix(col,vec3(1.0),0.55*smoothstep(0.25,0.5,uBoot)*(1.0-smoothstep(0.5,0.85,uBoot))); }',
    ' gl_FragColor=vec4(clamp(col,0.0,1.0),1.0); }'].join('\n') };
const composer = new EffectComposer(renderer); G.composer = composer; composer.addPass(new RenderPass(scene, camera)); const vmPass = new RenderPass(G.vmScene, vmCam); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass); composer.addPass(new OutputPass()); const bc = new ShaderPass(BodycamShader); composer.addPass(bc);
const bwLook = installBWLook(composer, renderer); G.bwLook = bwLook;
// r25: face censor runs after B&W EDGE so no Sobel lines are drawn over a redacted face; only while the bodycam is recording
// r26: also active on the main menu so the Loadout Bay operator by the BearCat is redacted too
const faceBlur = installFaceBlur(composer, renderer, { isActive: () => !camOff() && (started || !!menuOp) }); G.faceBlur = faceBlur;
const urlLook = (location.search.match(/[?&]look=(bw|color)/) || [])[1]; if (urlLook) G.settings.look = urlLook;
// r23 camboot + r23 menu: bodycam is off during BearCat intro + power-on shot (clean colour, no REC HUD), and Customize bay renders in clear colour even when B&W EDGE is chosen
let custOpen = false;
const camOff = () => !!G.intro || !!G.camBootPending;
const applyLook = () => { const off = camOff(); const on = G.settings.look !== 'color' && !off && !custOpen; bwLook.setEnabled(on); bc.uniforms.uClean.value = on ? 1 : 0; bc.uniforms.uBypass.value = off ? 1 : 0; document.body.classList.toggle('camoff', off); syncMenuLook(); };
function syncMenuLook() { const c = G.settings.look === 'color'; document.querySelectorAll('.lk').forEach((b) => b.classList.toggle('sel', b.dataset.look === (c ? 'color' : 'bw'))); const m = $('mLook'); if (m) m.textContent = c ? 'COLOR' : 'B&W EDGE'; }
applyLook(); G.applyLook = applyLook;
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = vmCam.aspect = w / h; camera.fov = w / h < 1.6 ? 92 : 86; camera.updateProjectionMatrix(); vmCam.fov = w / h < 1.6 ? 58 : 54; G.vmFovBase = vmCam.fov; vmCam.updateProjectionMatrix(); bc.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); bwLook.resize(); faceBlur.resize(); }
addEventListener('resize', resize); resize();

// ---------- menu / settings ----------
let P = null, W = null, started = false, paused = false; G.stats = null;
const show = (id, on) => $(id).classList.toggle('hidden', !on);
function syncSettings() { $('sSway').textContent = G.settings.sway ? 'ON' : 'OFF'; $('sSway').classList.toggle('sel', G.settings.sway); document.querySelectorAll('.q').forEach((b) => b.classList.toggle('sel', b.dataset.q === G.settings.quality)); $('sSens').value = G.settings.sens; $('sVol').value = G.settings.vol; document.querySelectorAll('.lk').forEach((b) => b.classList.toggle('sel', b.dataset.look === (G.settings.look === 'color' ? 'color' : 'bw'))); }
$('sSway').onclick = () => { G.settings.sway = !G.settings.sway; saveS(); syncSettings(); };
document.querySelectorAll('.lk').forEach((b) => (b.onclick = () => { G.settings.look = b.dataset.look; saveS(); applyLook(); syncSettings(); }));
document.querySelectorAll('.q').forEach((b) => (b.onclick = () => { if (G.settings.quality === b.dataset.q) return; G.settings.quality = b.dataset.q; saveS(); location.reload(); }));
$('sSens').oninput = (e) => { G.settings.sens = +e.target.value; saveS(); }; $('sVol').oninput = (e) => { G.settings.vol = +e.target.value; AU.setVol(G.settings.vol); saveS(); };
$('bSet').onclick = () => { syncSettings(); show('sResume', false); show('sQuit', false); show('sBack', true); show('settings', true); };
$('sBack').onclick = () => show('settings', false);
$('sResume').onclick = () => resume(); $('sQuit').onclick = () => { sessionStorage.removeItem('vcam.seed'); location.reload(); };
function pause(fromLock) { if (!started || G.ending) return; if (paused && !fromLock) { resume(); return; } paused = true; G.playing = false; syncSettings(); show('sResume', true); show('sQuit', true); show('sBack', false); show('settings', true); if (document.pointerLockElement) document.exitPointerLock(); }
function resume() { paused = false; G.playing = true; show('settings', false); lock(); AU.resume(); }
// ---------- customize ----------
let pv = null;
// r23 menu: Operator & Loadout Bay. Tabs map 1:1 to the real loadout keys (armor, helmet, bala, uniform, gloves, primary + side).
let custTab = 'uniform';
// r26: expanded Operator & Loadout Bay. Six tabs, each with one or more option groups.
const CUST_TABS = [['uniform', 'UNIFORM'], ['head', 'HEADGEAR'], ['face', 'FACE'], ['vest', 'VEST'], ['gloves', 'GLOVES'], ['weapons', 'WEAPON']];
const GLOVE_NAMES = { black: 'Black Leather', coyote: 'Coyote Mechanix', ranger: 'Ranger Green', olive: 'Olive Tactical', grey: 'Wolf Grey' };
const UNIFORM_NAMES = { black: 'Black SWAT', ranger: 'Ranger Green', coyote: 'Coyote Tan', grey: 'Urban Grey', multicam: 'MultiCam', navy: 'Navy Metro', night: 'Night Ops' };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const PRIM = { carbine: '5.56 TACTICAL CARBINE', shotgun: '12GA TACTICAL SHOTGUN' }, SIDE = { pistol: '9MM TACTICAL PISTOL', service: 'STEEL SERVICE PISTOL' };
const CAMO_BG = 'background:linear-gradient(135deg,#cdbf99 0 22%,#9c8c66 22% 45%,#74734f 45% 66%,#544f38 66% 84%,#8f6b4a 84%)';
const FLAG_BG = 'background:repeating-linear-gradient(#8e1f1c 0 3px,#d8d4cc 3px 6px)';
function custInfo(key) { // [display name, swatch colour or null]
  const v = LO[key];
  if (key === 'gloves') return [(GLOVE_NAMES[v] || v).toUpperCase(), GLOVES[v] ?? GLOVES.black];
  if (key === 'uniform') { const U = UNIFORMS[v] || UNIFORMS.ranger; return [(UNIFORM_NAMES[v] || U[0]).toUpperCase(), U[2]]; }
  if (key === 'bala') return ['BLACK KNIT BALACLAVA', 0x141414];
  if (key === 'primary') return [PRIM[v] || v, null];
  if (key === 'side') return [SIDE[v] || v, null];
  if (key === 'headgear') return [(HEADGEAR[v] || v).toUpperCase(), null];
  if (key === 'face') return [(FACEWEAR[v] || v).toUpperCase(), null];
  if (key === 'rig') return [(RIGS[v] || v).toUpperCase(), null];
  if (key === 'patch') return [(PATCHES[v] || v).toUpperCase(), null];
  if (key === 'sleeves') return [(SLEEVES[v] || v).toUpperCase(), null];
  if (key === 'finish') return [(FINISHES[v] || FINISHES.black)[0].toUpperCase(), (FINISHES[v] || FINISHES.black)[1]];
  if (key === 'suppressor' || key === 'laser') return [v === 'on' ? 'ON' : 'OFF', null];
  const C = COLORS[v] || COLORS.black; return [C[0].toUpperCase(), C[1]];
}
function buildCust() {
  $('custTabs').innerHTML = CUST_TABS.map(([k, n]) => '<button class="ctab' + (custTab === k ? ' sel' : '') + '" data-t="' + k + '">' + n + '</button>').join('');
  const chip = (key, k, n, c, bg) => '<button class="chip' + (c === undefined && !bg ? ' txt' : '') + (LO[key] === k ? ' sel' : '') + '" data-k="' + key + '" data-v="' + k + '">' + (bg ? '<i style="' + bg + '"></i>' : c !== undefined ? '<i style="background:' + hex(c) + '"></i>' : '') + '<span>' + n + '</span></button>';
  const camoOf = (k) => k === 'multicam' ? CAMO_BG : null;
  const uniChips = () => '<div class="chips wrap">' + ['black', 'ranger', 'coyote', 'grey', 'multicam', 'navy', 'night'].map((k) => chip('uniform', k, UNIFORM_NAMES[k].toUpperCase(), (UNIFORMS[k] || UNIFORMS.ranger)[2], camoOf(k))).join('') + '</div>';
  const colChips = (key, keys) => '<div class="chips wrap">' + keys.map((k) => chip(key, k, (COLORS[k][0]).toUpperCase(), COLORS[k][1], camoOf(k))).join('') + '</div>';
  const txtChips = (key, obj, keys) => '<div class="chips wrap">' + (keys || Object.keys(obj)).map((k) => chip(key, k, (Array.isArray(obj[k]) ? obj[k][0] : obj[k]).toUpperCase())).join('') + '</div>';
  const head = (label, key) => '<div class="gl">' + label + '<b>' + custInfo(key)[0] + '</b></div>';
  const grp = (label, key, body) => '<div class="grp">' + head(label, key) + body + '</div>';
  let h = '';
  if (custTab === 'uniform') h = grp('UNIFORM CAMO · COMBAT SHIRT &amp; PANTS', 'uniform', uniChips()) + grp('SLEEVES', 'sleeves', txtChips('sleeves', SLEEVES));
  else if (custTab === 'head') h = grp('HEADGEAR · ALWAYS OVER THE BALACLAVA', 'headgear', txtChips('headgear', HEADGEAR)) + grp('HEADGEAR COLOR', 'helmet', colChips('helmet', ['black', 'ranger', 'coyote', 'grey', 'multicam']));
  else if (custTab === 'face') h = grp('FACEWEAR · BALACLAVA COVERS LIPS &amp; EARS', 'face', txtChips('face', FACEWEAR));
  else if (custTab === 'vest') h = grp('PLATE CARRIER / RIG', 'rig', txtChips('rig', RIGS)) + grp('ARMOR COLOR', 'armor', colChips('armor', ['black', 'ranger', 'coyote', 'grey', 'navy', 'multicam', 'night'])) + grp('SHOULDER / CHEST PATCH', 'patch', '<div class="chips wrap">' + Object.keys(PATCHES).map((k) => chip('patch', k, PATCHES[k].toUpperCase(), k === 'none' ? undefined : k === 'ir' ? 0x2a2a26 : k === 'sfpd' ? 0x141b2c : k === 'swat' ? 0x101113 : undefined, k === 'flag' ? FLAG_BG : null)).join('') + '</div>');
  else if (custTab === 'gloves') h = grp('GLOVES · ALSO YOUR FIRST-PERSON GLOVES', 'gloves', '<div class="chips wrap">' + ['black', 'coyote', 'ranger', 'olive', 'grey'].map((k) => chip('gloves', k, GLOVE_NAMES[k].toUpperCase(), GLOVES[k] ?? GLOVES.black)).join('') + '</div>') + grp('SLEEVES · ALSO YOUR FIRST-PERSON SLEEVES', 'sleeves', txtChips('sleeves', SLEEVES));
  else h = '<div class="wgrid"><div class="grp">' + head('PRIMARY', 'primary') + '<div class="chips">' + chip('primary', 'carbine', PRIM.carbine) + chip('primary', 'shotgun', PRIM.shotgun) + '</div></div><div class="grp">' + head('SIDEARM', 'side') + '<div class="chips">' + chip('side', 'pistol', SIDE.pistol) + chip('side', 'service', SIDE.service) + '</div></div></div>'
    + grp('WEAPON FINISH', 'finish', '<div class="chips wrap">' + Object.keys(FINISHES).map((k) => chip('finish', k, FINISHES[k][0].toUpperCase(), FINISHES[k][1])).join('') + '</div>')
    + '<div class="wgrid">' + grp('SUPPRESSOR', 'suppressor', txtChips('suppressor', { off: 'No Suppressor', on: 'Suppressor' })) + grp('LASER / PEQ', 'laser', txtChips('laser', { off: 'No Laser', on: 'PEQ Laser Box' })) + '</div>';
  $('custOpts').innerHTML = h;
  const cell = (label, key, tab) => { const [n, c] = custInfo(key); return '<button class="sc" data-t="' + tab + '"><span class="k">' + label + '</span><span class="v">' + (key === 'uniform' && LO.uniform === 'multicam' ? '<i style="' + CAMO_BG + '"></i>' : c !== null ? '<i style="background:' + hex(c) + '"></i>' : '') + n + '</span></button>'; };
  $('custSum').innerHTML = cell('UNIFORM', 'uniform', 'uniform') + cell('HEADGEAR', 'headgear', 'head') + cell('FACEWEAR', 'face', 'face') + cell('RIG', 'rig', 'vest') + cell('GLOVES', 'gloves', 'gloves') + cell('FINISH', 'finish', 'weapons');
  const pick = (b) => { LO[b.dataset.k] = b.dataset.v; sanitizeLoadout(LO); saveL(); buildCust(); paintPreview(); syncMenuOp(); if (Net.active) Net.updateLoadout(LO); };
  $('custOpts').querySelectorAll('.chip').forEach((b) => (b.onclick = () => pick(b)));
  const tab = (t) => { custTab = t; buildCust(); };
  $('custTabs').querySelectorAll('.ctab').forEach((b) => (b.onclick = () => tab(b.dataset.t)));
  $('custSum').querySelectorAll('.sc').forEach((b) => (b.onclick = () => tab(b.dataset.t)));
}
// rear plate-carrier panel: SAPI-cut outline (chamfered top corners), fitted per vertex to the measured back (+gap) so it follows the shoulder blades and spine,
// raised over the cummerbund at the bottom, soft rolled fabric edge, 1" drag handle at the top. ~200 tris.
function rearPanel(rig, B, carrier) { const C = B.spine003; if (!C) return null; rig.updateMatrixWorld(true); const v = new THREE.Vector3(); const pts = [];
  rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; /* body skin only (not boots/belt/cuffs/eyes) */ const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i++) { let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (/upper_arm|forearm|hand|f_|thumb|head/.test(bones[bi].name)) continue; m.getVertexPosition(i, v); m.localToWorld(v); C.worldToLocal(v); if (v.z < 0) pts.push(v.clone()); } });
  if (carrier) { carrier.updateMatrixWorld(true); carrier.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); C.worldToLocal(v); if (v.z < -0.1 && v.y < 0.02 && Math.abs(v.x) < 0.16) { const c = v.clone(); c.cz = 1; pts.push(c); } } }); } // rear cummerbund: the panel goes over it
  const GAP = 0.01, TH = 0.022, W = 0.13, Y0 = -0.13, Y1 = 0.16, CH = 0.06, CW = 0.045, R = 8, Cn = 6;
  const back = (x, y, bodyOnly) => { let z = NaN; for (const p of pts) if (p.z < -0.08 && !(bodyOnly && p.cz) && Math.abs(p.x - x) < 0.035 && Math.abs(p.y - y) < 0.035) z = isNaN(z) ? p.z : Math.min(z, p.z); return z; }; // only the rear surface (z < -8 cm); empty cells are filled from the neighbouring row
  const hw = (y) => W - Math.max(0, (y - (Y1 - CH)) / CH) * CW;
  const raw = [], zz = []; for (let j = 0; j <= R; j++) { raw.push([]); for (let i = 0; i <= Cn; i++) { const y = Y0 + (Y1 - Y0) * j / R, x = -hw(y) + 2 * hw(y) * i / Cn; raw[j].push([x, y, back(x, y), back(x, y, 1)]); } }
  for (let i = 0; i <= Cn; i++) for (let pass = 0; pass < R; pass++) for (let j = 0; j <= R; j++) if (isNaN(raw[j][i][2])) { const nb = (raw[j - 1] && !isNaN(raw[j - 1][i][2]) && raw[j - 1][i][2]) || (raw[j + 1] && !isNaN(raw[j + 1][i][2]) && raw[j + 1][i][2]); if (nb) raw[j][i][2] = nb; }
  for (let j = 0; j <= R; j++) { zz.push([]); for (let i = 0; i <= Cn; i++) { let s = 0, n = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const r2 = raw[j + a] && raw[j + a][i + b]; if (r2) { s += r2[2]; n++; } } zz[j].push(Math.min(raw[j][i][2], s / n) - GAP); } } // smoothed, but never closer than the raw surface
  const pos = [], uv = [], idx = []; const O = [], I = [];
  for (let j = 0; j <= R; j++) { O.push([]); I.push([]); for (let i = 0; i <= Cn; i++) { const [x, y] = raw[j][i]; const zi = zz[j][i]; const edge = j === 0 || j === R || i === 0 || i === Cn; const ix = x * (edge ? 0.97 : 1), iy = edge ? y + (j === 0 ? 0.006 : j === R ? -0.006 : 0) : y;
    I[j].push(pos.length / 3); pos.push(x, y, zi); uv.push(x * 6, y * 6); O[j].push(pos.length / 3); pos.push(ix, iy, zi - (edge ? TH * 0.55 : TH)); uv.push(x * 6 + 0.3, y * 6); } }
  for (let j = 0; j < R; j++) for (let i = 0; i < Cn; i++) { const q = (G, a, b, c, d) => idx.push(G[a[0]][a[1]], G[b[0]][b[1]], G[c[0]][c[1]], G[a[0]][a[1]], G[c[0]][c[1]], G[d[0]][d[1]]); q(O, [j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]); q(I, [j, i], [j, i + 1], [j + 1, i + 1], [j + 1, i]); }
  const ring = []; for (let i = 0; i <= Cn; i++) ring.push([0, i]); for (let j = 1; j <= R; j++) ring.push([j, Cn]); for (let i = Cn - 1; i >= 0; i--) ring.push([R, i]); for (let j = R - 1; j >= 1; j--) ring.push([j, 0]);
  for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; idx.push(O[a[0]][a[1]], O[b[0]][b[1]], I[b[0]][b[1]], O[a[0]][a[1]], I[b[0]][b[1]], I[a[0]][a[1]]); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals();
  const n = A.tex.acg_cloth && A.tex.acg_cloth.nor ? A.tex.acg_cloth.nor.clone() : null; if (n) { n.wrapS = n.wrapT = THREE.RepeatWrapping; n.needsUpdate = true; }
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, normalMap: n, side: THREE.DoubleSide, envMapIntensity: 0.25 }); const g = new THREE.Group(); g.add(new THREE.Mesh(ge, mat));
  const ht = zz[R][Cn >> 1] - TH * 0.6; const hd = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 4, 8, Math.PI), mat); hd.position.set(0, Y1 - 0.004, ht); hd.rotation.x = -0.35; hd.scale.set(1.15, 0.9, 1); g.add(hd); // nylon drag handle
  // checks for the report: gap between the panel's inner face and the body, and any body point behind the inner face
  let mn = 9, mx = -9, ub = -9, clip = 0; for (let j = 0; j <= R; j++) for (let i = 0; i <= Cn; i++) { const gp = raw[j][i][2] - zz[j][i]; mn = Math.min(mn, gp); mx = Math.max(mx, gp); const b = raw[j][i][3]; if (!isNaN(b) && raw[j][i][1] > 0.02) ub = Math.max(ub, b - zz[j][i]); } // gap to whatever is under it (back or cummerbund); ub = max gap to the bare back above the cummerbund
  for (const p of pts) { if (p.y < Y0 || p.y > Y1 || Math.abs(p.x) > hw(p.y)) continue; const j = Math.round((p.y - Y0) / (Y1 - Y0) * R), i = Math.round((p.x + hw(p.y)) / (2 * hw(p.y)) * Cn); if (p.z < zz[j][i] - 0.002) clip++; }
  g.userData.fit = { gapMinMM: +(mn * 1000).toFixed(1), gapMaxMM: +(mx * 1000).toFixed(1), upperBackGapMaxMM: +(ub * 1000).toFixed(1), bodyPtsBehindPanel: clip, tris: idx.length / 3 + 32 }; C.add(g); return g; }
// combat uniform on the mannequin (it has no UVs): per-vertex regions from skin weights + height (shirt torso, sleeves, belt line,
// pants, boots with a dark sole, balaclava, gloves), and a cheap object-space fabric: twill ribs + fibre noise in the normal and
// a little colour/roughness variation. One material, no textures.
// (ld11: the glove shell, armour and cuff live in the merged 'Kit' mesh below)
// COLOR_0 = (shade, part 0 shell / .5 cuff / 1 armour, finger t 0..1 over the 3 phalanges); bind pose: palms face -y, +x = left.
// 'Kit' mesh (tools/build_agent_body.mjs): boots + belt + tactical gloves in ONE skinned draw. _PART: 0 boots, .5 belt, 1 glove.
// Boots/belt: COLOR_0 = albedo. Gloves: COLOR_0 = (shade, part, t): part 0..0.4 fabric -> moulded armour, 0.5 wrist cuff; t = finger joint
// coordinate on the shell, velcro-strap mask on the cuff. Bind pose: palms face -y, +x = left.
function kitMat(m, g) { if (m.userData.kitMat) { m.material.color.copy(g); return; } m.userData.kitMat = true;
  const mat = new THREE.MeshStandardMaterial({ color: g.clone(), vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.35 }); /* front faces only: all kit shells are closed/outward-wound (ld11), double-siding cost ~9 ms in the harness */
  mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nvarying vec3 vObjN;\nattribute float _part;\nvarying float vPart;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal; vPart = _part;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nvarying vec3 vObjN;\nvarying float vPart;\nfloat hh(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}\nfloat ln2(float t, float w0){ float w = fwidth(t) + w0; return 1.0 - smoothstep(0.0, w, abs(t)); }\nvec4 gz; float gArm; float gVel;')
      .replace('#include <color_fragment>', [
        'gz = vec4(0.0); gArm = 0.0; gVel = 0.0;',
        'if (vPart < 0.75) { diffuseColor.rgb = vColor * (0.88 + 0.18 * vn(vObjP * 520.0)); } else {',
        '{ vec3 n0 = normalize(vObjN); float part = vColor.g, sh0 = vColor.r, ft = vColor.b; float ax = abs(vObjP.x);',
        'float cuff = step(0.45, part), shell = 1.0 - cuff; float arm = shell * smoothstep(0.05, 0.36, part); gArm = arm; gVel = cuff * ft;',
        'float palm = smoothstep(-0.15, -0.45, n0.y) * shell, back = smoothstep(0.15, 0.45, n0.y) * shell * (1.0 - arm);',
        'float sd = n0.y; float seam = ln2(sd - 0.02, 0.03) * shell; float st = ln2(sd + 0.12, 0.02) * step(0.5, fract(vObjP.x * 260.0)) * shell * step(0.79, ax);',
        'float pp = (ln2(ax - 0.735, 0.0015) + ln2(ax - 0.806, 0.0015)) * palm; float pst = (ln2(ax - 0.741, 0.001) + ln2(ax - 0.800, 0.001)) * palm * step(0.5, fract(vObjP.z * 300.0));',
        'float edge = ln2(part - 0.2, 0.025) * shell; /* moulded guard edge where it is bonded to the fabric */',
        'gz = vec4(palm, back, seam + pp + edge * 0.6, st + pst);',
        'vec3 c = diffuse;',
        'vec3 palmC = mix(c * 0.62, vec3(0.05, 0.047, 0.043), 0.45); palmC *= 0.92 + 0.14 * vn(vObjP * 700.0); palmC = mix(palmC, palmC * 1.25 + 0.012, 0.3 * smoothstep(0.6, 0.85, vn(vObjP * 110.0)) * palm);',
        'vec3 backC = c * (0.95 + 0.08 * vn(vObjP * 1400.0));',
        'vec3 col = mix(mix(c, palmC, palm), backC, back);',
        'float cr = 0.0; if (ft > 0.0 && cuff < 0.5) { float fj = fract(ft * 3.0); cr = (ln2(fj - 0.0, 0.02) + ln2(fj - 1.0, 0.02)) * step(0.2, ft * 3.0) * palm; cr += 0.6 * smoothstep(0.75, 1.0, sin(fj * 6.2832 * 3.0 + vn(vObjP * 300.0) * 2.0)) * (1.0 - smoothstep(0.12, 0.3, abs(fj - 0.95) * min(1.0, ft * 30.0))) * back; }',
        'col *= 1.0 - 0.45 * clamp(gz.z, 0.0, 1.0) - 0.3 * cr; col = mix(col, c * 1.35 + vec3(0.045), 0.7 * clamp(gz.w, 0.0, 1.0));',
        'vec3 armC = mix(c * 0.6, vec3(0.032), 0.3) * (0.95 + 0.1 * vn(vObjP * 900.0)); col = mix(col, armC, arm); /* TPR knuckle guard */',
        'float tb = smoothstep(0.3, 0.7, ft); vec3 cuffC = c * (0.86 + 0.08 * sin(vObjP.y * 900.0 + vObjP.z * 900.0)); vec3 velC = c * (0.6 + 0.28 * vn(vObjP * 2600.0)); velC *= 1.0 - 0.35 * ln2(ft - 0.5, 0.06); cuffC = mix(cuffC, velC, tb); /* elastic cuff; raised velcro strap with a stitched edge */',
        'col = mix(col, cuffC, cuff); col *= sh0; col *= 0.92 + 0.12 * vn(vObjP * 60.0); diffuseColor.rgb = col; } }'].join('\n'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vPart > 0.75) { float fa = clamp(1.0 - fwidth(vObjP.x * 1500.0) * 0.8, 0.0, 1.0); float k = vn(vObjP * 1500.0) * gz.y * 0.35 * fa + vn(vObjP * 600.0 + 5.0) * gz.x * 0.25 + vn(vObjP * 2600.0) * gVel * 0.3 * fa; float s1 = gz.z * 0.5; normal = normalize(normal + vec3(dFdx(k + s1), dFdy(k + s1), 0.0) * 0.6 + vec3(vn(vObjP * 260.0) - 0.5, vn(vObjP * 260.0 + 3.0) - 0.5, 0.0) * 0.1 * (1.0 - gArm)); } else { normal = normalize(normal + vec3(vn(vObjP * 900.0) - 0.5, vn(vObjP * 900.0 + 3.0) - 0.5, 0.0) * 0.08); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vPart < 0.25) roughnessFactor = 0.62 + 0.25 * vn(vObjP * 200.0); else if (vPart < 0.75) roughnessFactor = 0.85; else { roughnessFactor = mix(roughnessFactor, 0.78 + 0.15 * vn(vObjP * 400.0), gz.x); roughnessFactor = mix(roughnessFactor, 0.55, gArm); roughnessFactor = mix(roughnessFactor, 0.97, gVel); }'); };
  mat.customProgramCacheKey = () => 'kit'; m.material = mat; m.castShadow = true; }
function uniformRig(rig, gloveHex, U) { const g = new THREE.Color(gloveHex); rig.updateMatrixWorld(true); const v = new THREE.Vector3();
  rig.traverse((m) => { if (m.isSkinnedMesh && m.name === 'Kit') { kitMat(m, g); return; } if (!m.isSkinnedMesh || /^(Eyes|Brows|Hair|Balaclava)$/.test(m.name)) return; /* eyes, brows, buzz cut, the knit balaclava, boot soles/laces and the belt keep their own materials */ const sk0 = m.userData.skinTex || (m.userData.skinTex = { map: m.material.map, nor: m.material.normalMap }); const geo = m.geometry = m.geometry.clone(); const bones = m.skeleton.bones; const cls = bones.map((b) => /hand|f_|thumb/.test(b.name) ? 'h' : /head|neck/.test(b.name) ? 'k' : /foot|toe/.test(b.name) ? 'f' : /thigh|shin/.test(b.name) ? 'l' : /upper_arm|forearm|shoulder/.test(b.name) ? 'a' : 't');
    const clsF = bones.map((b) => /forearm/.test(b.name) ? 1 : 0), rolled = !!rig.userData.rolled; /* r26 rolled sleeves: bare forearm below mid-forearm */
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = si.count; const col = new Float32Array(n * 3), skn = new Float32Array(n), face = new Float32Array(n * 3), boot = new Float32Array(n), hand = new Float32Array(n), rskin = new Float32Array(n); const c = new THREE.Color(); const P0 = geo.attributes.position, hl = new THREE.Vector3(); const uvA = geo.attributes.uv; const hI = bones.findIndex((b) => /head/.test(b.name)), HI = hI >= 0 ? m.skeleton.boneInverses[hI] : null; const toes = bones.filter((b) => /toe/.test(b.name)).map((b) => rig.worldToLocal(b.getWorldPosition(new THREE.Vector3())));
    for (let i = 0; i < n; i++) { let skinFore = 0, rollBand = 0; const w = { h: 0, k: 0, f: 0, l: 0, a: 0, t: 0 }; for (let k = 0; k < 4; k++) w[cls[si.getComponent(i, k)]] += sw.getComponent(i, k); m.getVertexPosition(i, v); rig.worldToLocal(m.localToWorld(v)); const y = v.y; hand[i] = 0;
      skn[i] = sk0.map ? THREE.MathUtils.smoothstep(w.k, 0.4, 0.75) * THREE.MathUtils.smoothstep(y, 1.486, 1.497) : 0; /* face + neck above the collar: the model's own skin texture */ let base; if (w.k > 0.5) base = sk0.map ? U[1] : 0x2b2c29; /* collar of the shirt under the skin line (balaclava on the old mannequin) */ else if (w.f > 0.4 || (w.l > 0.3 && y < 0.2)) base = y < 0.035 ? 0x101010 : U[4]; else if (w.l > 0.5 || y < 0.968) base = U[3]; else if (y < 1.0 && w.a < 0.3) base = 0x25251f; else if (w.a > 0.5) base = U[2]; else base = U[1];
      if (rolled && w.a > 0.5 && w.h < 0.3) { let wf = 0; for (let k = 0; k < 4; k++) if (clsF[si.getComponent(i, k)]) wf += sw.getComponent(i, k); const fb = bones.find((b) => /forearm/.test(b.name) && b.name.includes(v.x > 0 ? 'L' : 'R')); if (wf > 0.45 && fb) { const fy = fb.worldToLocal(rig.localToWorld(v.clone())).y; if (fy > 0.125) { base = 0xffffff; skinFore = 1; } if (fy > 0.1 && fy < 0.125) rollBand = 1; } } /* bare skin forearm */
      const isCuff = uvA && uvA.getX(i) < -0.5; if (isCuff) base = U[3]; /* bloused trouser cuff (merged into Body, uv = -1) */ c.setHex(base); if (HI && skn[i] > 0) { hl.fromBufferAttribute(P0, i).applyMatrix4(HI); const ax = Math.abs(hl.x), S = THREE.MathUtils.smoothstep; const yTop = 0.072 + 0.04 * S(ax, 0.045, 0.066); let bd = S(yTop - hl.y, -0.008, 0.01) * S(hl.z, -0.035, -0.005) * S(hl.y, -0.06, -0.015); bd *= 1 - 0.9 * Math.exp(-((hl.x / 0.025) ** 2) - (((hl.y - 0.047) / 0.012) ** 2)) * S(hl.z, 0.08, 0.1); /* five o'clock shadow: jaw, chin, upper lip, sideburns, under the jaw; not the lips */ face[i * 3 + 2] = S(hl.y, 0.045 + 0.03 * S(hl.z, -0.03, 0.02), 0.07 + 0.03 * S(hl.z, -0.03, 0.02)) * (1 - S(hl.z, 0.035, 0.06)) * (1 - Math.exp(-(((ax - 0.08) / 0.02) ** 2) - (((hl.y - 0.07) / 0.03) ** 2) - (((hl.z + 0.015) / 0.025) ** 2))); /* clipped buzz cut under the helmet (sides, back), not on the ear */ face[i * 3] = bd; face[i * 3 + 1] = Math.exp(-(((ax - 0.032) / 0.02) ** 2) - (((hl.y - 0.098) / 0.016) ** 2)) * S(hl.z, 0.03, 0.06); /* eye-socket shadow */ } if (base === U[4] && m.name === 'Body' && !isCuff) { boot[i] = 1; const tp = toes.find((q) => q.x * v.x > 0) || toes[0]; if (tp) { const dz = v.z - (tp.z - 0.025); if (dz > 0 && y < 0.1) c.multiplyScalar(0.78); if (Math.abs(dz) < 0.004 && y < 0.1) c.multiplyScalar(0.55); /* toe cap + stitched seam */ if (v.z < tp.z - 0.16 && y < 0.09) c.multiplyScalar(0.85); /* heel counter */ } } if (skinFore) { c.copy(SKIN); rskin[i] = 1; } if (rollBand) { c.multiplyScalar(0.8); rskin[i] = 0.5; } /* rolled cuff: bunched sleeve fabric */ c.lerp(g, Math.min(1, w.h * 1.6)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aT', new THREE.BufferAttribute(limbT(rig, m, geo), 4)); geo.setAttribute('aSkin', new THREE.BufferAttribute(skn, 1)); geo.setAttribute('aFace', new THREE.BufferAttribute(face, 3)); geo.setAttribute('aBoot', new THREE.BufferAttribute(boot, 1)); geo.setAttribute('aHand', new THREE.BufferAttribute(hand, 1)); geo.setAttribute('aRSkin', new THREE.BufferAttribute(rskin, 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, envMapIntensity: 0.3, normalMap: sk0.nor || null }); if (sk0.nor) mat.normalScale.set(1, -1); const skinU = { value: sk0.map || null };
    mat.onBeforeCompile = (sh) => { sh.uniforms.skinMap = skinU; sh.uniforms.uBala = BALA.on; sh.uniforms.uRB = BALA.rb; sh.uniforms.uBC = BALA.bc; sh.uniforms.uToH = BALA.toH; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nattribute vec4 aT;\nvarying vec4 vT;\nattribute float aSkin;\nvarying float vSkin;\nattribute vec3 aFace;\nvarying vec3 vFace;\nattribute float aBoot;\nvarying float vBoot;\nattribute float aHand;\nvarying float vHand;\nattribute float aRSkin;\nvarying float vRSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vT = aT; vSkin = aSkin; vFace = aFace; vBoot = aBoot; vHand = aHand; vRSkin = aRSkin;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP;\nvarying vec4 vT;\nvarying float vSkin;\nvarying vec3 vFace;\nvarying float vBoot;\nvarying float vHand;\nvarying float vRSkin;\nuniform sampler2D skinMap;\n' + BALA_GLSL + '\nfloat ln(float t, float c){ float w = fwidth(t) * 1.3 + 0.0035; return (t < -0.5) ? 0.0 : 1.0 - smoothstep(0.0, w, abs(t - c)); }\nfloat hh(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}')
        .replace('#include <normal_fragment_maps>', 'vec3 nGeo = normal;\n#include <normal_fragment_maps>\nvec3 nSkin = normal; if (vSkin > 0.002) { float pf = clamp(1.0 - fwidth(vObjP.x * 1800.0) * 0.7, 0.0, 1.0); nSkin = normalize(nSkin + vec3(vn(vObjP * 1800.0) - 0.5, vn(vObjP * 1800.0 + 9.0) - 0.5, 0.0) * (0.16 + 0.2 * vFace.x) * pf + vec3(vn(vObjP * 260.0) - 0.5, vn(vObjP * 260.0 + 4.0) - 0.5, 0.0) * 0.08); } /* pores, stubble bumps, uneven skin */ normal = nGeo; /* body normal map (face detail) only on skin; cloth gets the weave */\n{ float ph = (vObjP.x + vObjP.y * 1.3 + vObjP.z) * 2200.0; float fw = fwidth(ph); float tw = sin(ph) * clamp(1.0 - fw * 0.6, 0.0, 1.0); float w1 = vn(vObjP * 700.0), w2 = vn(vObjP * 90.0 + 3.0); float fa = clamp(1.0 - fwidth(vObjP.x * 700.0) * 0.8, 0.0, 1.0); normal = normalize(normal + vec3(dFdx(tw), dFdy(tw), 0.0) * 0.12 + vec3((w1 - 0.5) * 0.14 * fa, (w2 - 0.5) * 0.2, 0.0)); } /* weave fades out when it would alias (distance) */\nnormal = normalize(mix(mix(normal, nGeo, vBoot * 0.8) + vec3(vn(vObjP * 900.0) - 0.5, vn(vObjP * 900.0 + 3.0) - 0.5, 0.0) * 0.07 * vBoot, nSkin, vSkin)); /* boots: leather grain instead of weave */')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHand > 0.5) discard; /* bare hand: the Gloves shell is drawn over it */\n' + BALA_FRAG)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directDiffuse *= 1.0 - gBalaSh; reflectedLight.indirectDiffuse *= 1.0 - gBalaSh;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 0.9 + 0.2 * vn(vObjP * 300.0); roughnessFactor = mix(roughnessFactor, 0.62 + 0.25 * vBoot * vn(vObjP * 200.0), vBoot); roughnessFactor = mix(roughnessFactor, 0.5 + 0.22 * vn(vObjP * 140.0) + 0.12 * vFace.x, vSkin);')
        .replace('#include <lights_fragment_begin>', '{ float sm2 = max(ln(vT.y, 0.24), max(ln(vT.x, 0.78), max(ln(vT.z, 0.84), ln(vT.w, 0.14)))); float ck = (vT.y >= 0.0 ? smoothstep(0.17, 0.02, vT.y) : 0.0) + (vT.w >= 0.0 ? smoothstep(0.15, 0.0, vT.w) : 0.0); float cz = ck > 0.0 ? sin(vObjP.y * 420.0 + vObjP.x * 90.0 + vn(vObjP * 55.0) * 6.0) * clamp(ck, 0.0, 1.0) : 0.0; float wb = smoothstep(1.0, 1.012, vObjP.y) * smoothstep(1.09, 1.03, vObjP.y) * step(vT.z, -0.5) * step(vT.w, -0.5); float wf = wb > 0.0 ? sin(vObjP.x * 160.0 + vn(vObjP * 40.0) * 5.0) * wb : 0.0; /* shirt gathered over the belt */ normal = normalize(normal + vec3(dFdx(sm2 + cz * 0.9 + wf * 0.8), dFdy(sm2 + cz * 0.9 + wf * 0.8), 0.0) * 0.5); }\n#include <lights_fragment_begin>')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.9 + 0.12 * vn(vObjP * 500.0) + 0.08 * (vn(vObjP * 18.0) - 0.5);\n{ float sm = max(max(max(ln(vT.x, 0.78), ln(vT.x, 0.795)), max(ln(vT.y, 0.24), ln(vT.y, 0.255))), max(max(ln(vT.z, 0.84), ln(vT.w, 0.14)), max(ln(vT.w, 0.885), ln(vT.z, 0.02))));' + /* stitched seams: knee panel, elbow panel, cuff, shoulder */
        ' float cf = vT.w > 0.885 ? 1.0 : 0.0; float kn = (vT.y >= 0.0 ? smoothstep(0.17, 0.02, vT.y) : 0.0) + (vT.x >= 0.0 ? smoothstep(0.88, 0.99, vT.x) + 0.8 * smoothstep(0.12, 0.0, vT.x) : 0.0) + (vT.w >= 0.0 ? smoothstep(0.15, 0.0, vT.w) : 0.0) + (vT.z >= 0.0 ? smoothstep(0.85, 0.99, vT.z) : 0.0);' +
        ' float cr = kn > 0.0 ? clamp(kn, 0.0, 1.0) * smoothstep(0.35, 1.0, sin(vObjP.y * 420.0 + vObjP.x * 90.0 + vn(vObjP * 55.0) * 6.0)) : 0.0;' +
        ' diffuseColor.rgb *= (1.0 - 0.38 * sm) * (1.0 - 0.1 * cf) * (1.0 - 0.3 * cr); }' + '\n{ float wb = smoothstep(1.0, 1.012, vObjP.y) * smoothstep(1.09, 1.03, vObjP.y) * step(vT.z, -0.5) * step(vT.w, -0.5); float wf = wb > 0.0 ? sin(vObjP.x * 160.0 + vn(vObjP * 40.0) * 5.0) * wb : 0.0; diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.3, 1.0, wf); }' + '\nif (vBoot > 0.002) { diffuseColor.rgb *= mix(1.0, 0.82 + 0.3 * vn(vObjP * 80.0), vBoot); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.115, 0.095), vBoot * smoothstep(0.09, 0.035, vObjP.y) * 0.45 * vn(vObjP * 45.0)); } /* scuffs + dust low on the boots */' + (sk0.map ? '\nif (vSkin > 0.002) { vec3 sk = texture2D(skinMap, vNormalMapUv).rgb; float lu = dot(sk, vec3(0.299, 0.587, 0.114)); sk = mix(vec3(lu), sk, 0.8) * 0.8; /* less orange, less glossy-cartoon */' + ' sk *= 0.92 + 0.14 * vn(vObjP * 90.0); sk.r *= 1.0 + 0.07 * (vn(vObjP * 30.0 + 5.0) - 0.4); /* blotchy tone, redness */' + ' float pf = clamp(1.0 - fwidth(vObjP.x * 2600.0) * 0.6, 0.0, 1.0); float dots = mix(0.5, smoothstep(0.5, 0.8, vn(vObjP * 2600.0)), pf); float stub = vFace.x * (0.5 + 0.5 * dots); sk = mix(sk, sk * vec3(0.42, 0.42, 0.46), stub * 0.72); /* stubble */ float bz = vFace.z * (0.75 + 0.25 * dots); sk = mix(sk, vec3(0.045, 0.037, 0.03), bz * 0.85); /* buzz cut */' + ' sk *= 1.0 - 0.22 * vFace.y; float gr = smoothstep(0.45, 0.85, vn(vObjP * 55.0 + 11.0)); sk = mix(sk, sk * vec3(0.76, 0.72, 0.66), gr * 0.4); /* socket shadow, grime */' + ' diffuseColor.rgb = mix(diffuseColor.rgb, sk, vSkin); }' : '')); };
    { const ob = mat.onBeforeCompile; mat.onBeforeCompile = (sh) => { ob(sh); const i = sh.fragmentShader.indexOf('void main'); sh.fragmentShader = sh.fragmentShader.slice(0, i) + sh.fragmentShader.slice(i).replace(/\bvSkin\b/g, '(vSkin * gSkinK)'); }; } mat.customProgramCacheKey = () => 'pv-uniform'; mat.userData.hasRSkin = true; camoMaterial(mat, 'vObjP', 1.35); mat.userData.uCamo.value = rig.userData.camoU ? 1 : 0; m.material = mat; m.frustumCulled = false; }); }
// per-vertex position along the limb bones (0 at the joint, 1 at the next joint) for seams / creases: (thigh, shin, upper arm, forearm), -1 elsewhere
function limbT(rig, m, geo) { const bones = m.skeleton.bones, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = si.count; const out = new Float32Array(n * 4).fill(-1); const v = new THREE.Vector3();
  const W = (b) => rig.worldToLocal(b.getWorldPosition(new THREE.Vector3())); const child = (b) => b.children.find((c) => c.isBone);
  const segs = bones.map((b) => { const k = /thigh/.test(b.name) ? 0 : /shin/.test(b.name) ? 1 : /upper_arm/.test(b.name) ? 2 : /forearm/.test(b.name) ? 3 : -1; const c = child(b); if (k < 0 || !c) return null; const h = W(b), e = W(c); return { k, h, d: e.clone().sub(h) }; });
  for (let i = 0; i < n; i++) { let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } const sg = segs[bi]; if (!sg) continue; m.getVertexPosition(i, v); rig.worldToLocal(m.localToWorld(v)); out[i * 4 + sg.k] = v.clone().sub(sg.h).dot(sg.d) / sg.d.lengthSq(); }
  return out; }
// skinned vertices (rig space) whose main bone matches re
function limbPts(rig, re) { rig.updateMatrixWorld(true); const v = new THREE.Vector3(); const pts = []; rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; /* body skin only (not boots/belt/cuffs/eyes) */ m.skeleton.update(); /* bone matrices for the current pose, else getVertexPosition gives last frame's */ const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i++) { let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (!re.test(bones[bi].name)) continue; m.getVertexPosition(i, v); const p = rig.worldToLocal(m.localToWorld(v)).clone(); p.bn = bones[bi].name; pts.push(p); } }); return pts; }
const PVM = { pants: new THREE.MeshStandardMaterial({ color: 0x36382b, roughness: 0.93 }), pantsFlap: new THREE.MeshStandardMaterial({ color: 0x36382b, roughness: 0.93 }), sleeve: new THREE.MeshStandardMaterial({ color: 0x3d4433, roughness: 0.93 }), sleeveFlap: new THREE.MeshStandardMaterial({ color: 0x3d4433, roughness: 0.93 }), velcro: new THREE.MeshStandardMaterial({ color: 0x3d4433, roughness: 1 }), web: new THREE.MeshStandardMaterial({ color: 0x1d1e1b, roughness: 0.9, side: THREE.DoubleSide }) };
/* small baked greyscale fabric textures (multiplied by the uniform colour), one per pocket part, 128 px: twill + fibre noise, darker
   sewn edge, dashed lock-stitch rows (light thread + dark needle hole, also used as the bump), bellows pleat seams, the flap's
   shadow band and a loop-velcro pile field. Built once, ~100 KB of GPU memory total. */
const sewTex = (W, H, o) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const d = x.createImageData(W, H), A = d.data; const put = (i, j, v) => { if (i < 0 || j < 0 || i >= W || j >= H) return; const q = (j * W + i) * 4; A[q] = A[q + 1] = A[q + 2] = Math.max(0, Math.min(255, v)); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const e = Math.min(i, j, W - 1 - i, H - 1 - j); let v = 206 + ((i + j) % 4 < 2 ? 18 : 0) + Math.random() * 16; if (e < 6) v -= (6 - e) * 15; const q = (j * W + i) * 4; A[q] = A[q + 1] = A[q + 2] = v; A[q + 3] = 255; }
  if (o.shadow) for (let j = 0; j < H; j++) { const t = 1 - j / H, dd = t - o.shadow; if (dd < 0 && dd > -0.09) for (let i = 0; i < W; i++) { const q = (j * W + i) * 4; const k = 0.28 + 0.72 * (-dd / 0.09) ** 0.7; A[q] *= k; A[q + 1] *= k; A[q + 2] *= k; } }
  if (o.velcro) { const [x0, y0, x1, y1] = o.velcro.map((v, k) => Math.round(v * (k % 2 ? H : W))); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const r = Math.random(); put(i, j, r < 0.35 ? 120 + r * 60 : 168 + r * 70); } for (let i = x0; i < x1; i++) { put(i, y0, 90); put(i, y1, 90); } for (let j = y0; j < y1; j++) { put(x0, j, 90); put(x1, j, 90); } }
  const stitch = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0)); for (let k = 0; k < n; k++) { if (k % 5 > 2) continue; const i = Math.round(x0 + (x1 - x0) * k / n), j = Math.round(y0 + (y1 - y0) * k / n); put(i, j, 250); put(i + (y1 !== y0 ? 1 : 0), j + (y1 === y0 ? 1 : 0), 96); put(i - (y1 !== y0 ? 1 : 0), j - (y1 === y0 ? 1 : 0), 150); } };
  for (const m of o.rows || [6]) { stitch(m, m, W - 1 - m, m); stitch(m, H - 1 - m, W - 1 - m, H - 1 - m); stitch(m, m, m, H - 1 - m); stitch(W - 1 - m, m, W - 1 - m, H - 1 - m); }
  for (const px of o.pleats || []) { const i = Math.round(px * W); for (let j = 4; j < H - 4; j++) { put(i, j, 118); put(i + 1, j, 150); } stitch(i + 3, 6, i + 3, H - 7); }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
{ const thigh = sewTex(128, 160, { rows: [5, 9], pleats: [0.07, 0.93], shadow: 0.74 }), flap = sewTex(128, 48, { rows: [5] }), sh = sewTex(112, 128, { rows: [5], shadow: 0.74, velcro: [0.12, 0.3, 0.88, 0.7] });
  for (const [k, t, b] of [['pants', thigh, 0.9], ['pantsFlap', flap, 0.9], ['sleeve', sh, 0.9], ['sleeveFlap', flap, 0.9]]) { PVM[k].map = t; PVM[k].bumpMap = t; PVM[k].bumpScale = b; } }
const fabTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const d = x.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const tw = ((i + j) % 4 < 2 ? 1 : 0), n = Math.random(); const v = 214 + tw * 22 + n * 19; const o = (j * 64 + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = v; d.data[o + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); t.anisotropy = 4; return t; })(); /* 64 px twill + fibre noise, shared: matches the procedural uniform fabric */
/* soft pocket panel: a subdivided plane whose middle bulges out (pillow), edges drop to the sewn seam */
const pocketG = (w, h, d, seed) => { const ge = new THREE.PlaneGeometry(w, h, 12, 16), P = ge.attributes.position, U = ge.attributes.uv; for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = U.getY(i), uu = Math.abs(2 * u - 1), vv = Math.abs(2 * v - 1); const base = (1 - uu ** 3) * (1 - vv ** 2.5), sag = 0.72 + 0.5 * (1 - v);
    const wr = 0.07 * Math.sin(v * 31 + u * 4 + seed) * (1 - v) * (1 - uu) + 0.06 * Math.sin((u - v) * 26 + seed) * uu * uu + 0.05 * Math.sin((u + v) * 24 - seed) * uu * uu; P.setZ(i, d * base * sag * (1 + wr)); P.setX(i, P.getX(i) * (1 + 0.03 * (1 - v) * base)); } return ge; }; /* loaded cargo pocket: fuller at the bottom, soft folds and corner pulls */
const pillow = (w, h, d, sx = 8, sy = 10, p = 3) => { const ge = new THREE.PlaneGeometry(w, h, sx, sy), P = ge.attributes.position, U = ge.attributes.uv; for (let i = 0; i < P.count; i++) { const u = Math.abs(2 * U.getX(i) - 1), v = Math.abs(2 * U.getY(i) - 1); P.setZ(i, d * (1 - u ** p) * (1 - v ** p)); } return ge; };
const bendG = (ge, k) => { const p = ge.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) * p.getX(i)); ge.computeVertexNormals(); return ge; };
// put a group on the limb surface: bone b, fraction t along it, outward direction dir (rig space); group z = outward, y = up the limb
function onLimb(rig, B, pts, bn, t, dir, lift, g) { const b = B[bn], c = b && b.children.find((x) => x.isBone); if (!c) return; const W = (o) => rig.worldToLocal(o.getWorldPosition(new THREE.Vector3())); const h = W(b), e = W(c), ax = e.clone().sub(h); const L = ax.length(); ax.normalize(); const P = h.clone().addScaledVector(ax, L * t);
  const o = dir.clone().addScaledVector(ax, -dir.dot(ax)).normalize(); let best = -9; for (const p of pts) { if (p.bn.replace(/^DEF-/, '').replace(/\./g, '') !== bn) continue; const q = p.clone().sub(P); if (Math.abs(q.dot(ax)) > 0.045) continue; const r = q.dot(o); if (q.clone().addScaledVector(ax, -q.dot(ax)).addScaledVector(o, -r).length() < 0.035 && r > best) best = r; } if (best < 0) return; /* highest skin point under the footprint, so the piece never sinks in */
  const y = ax.clone().negate(), x = new THREE.Vector3().crossVectors(y, o).normalize(); rig.add(g); g.position.copy(P).addScaledVector(o, best + lift); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, o)); rig.updateMatrixWorld(true); b.attach(g); return g; }
// uniform detail pieces (low poly, share 4 materials): thigh cargo pockets with flaps, shoulder pockets with a velcro patch field
function uniformDetail(rig, B) { const pts = limbPts(rig, /thigh|upper_arm/);
  for (const s of ['L', 'R']) { const sx = s === 'L' ? 1 : -1;
    /* thigh cargo pocket: puffy bellows body, flap overhanging its top with a 2 mm gap and a baked shadow band under it */
    const cp = new THREE.Group(), PD = 0.021; const body = new THREE.Mesh(bendG(pocketG(0.1, 0.14, PD, sx), 7), PVM.pants); body.position.set(0, -0.016, 0);
    const flap = new THREE.Mesh(bendG(pillow(0.108, 0.046, 0.0065, 10, 5, 6), 7), PVM.pantsFlap); flap.position.set(0, 0.037, PD * 0.55 + 0.0035); flap.rotation.x = -0.36; cp.add(body, flap);
    onLimb(rig, B, pts, 'thigh' + s, 0.47, new THREE.Vector3(sx, 0, 0.8), -0.004, cp); /* front-outer thigh, like Crye/G3 cargo pockets */
    /* shoulder pocket: soft body with a sewn loop-velcro field (patch area), small flap on top */
    const sp = new THREE.Group(), SD = 0.011; const pb = new THREE.Mesh(bendG(pocketG(0.064, 0.078, SD, 2 + sx), 10), PVM.sleeve);
    const pf = new THREE.Mesh(bendG(pillow(0.07, 0.028, 0.005, 8, 4, 6), 10), PVM.sleeveFlap); pf.position.set(0, 0.03, SD * 0.5 + 0.0025); pf.rotation.x = -0.36; sp.add(pb, pf);
    onLimb(rig, B, pts, 'upper_arm' + s, 0.3, new THREE.Vector3(sx, 0.15, 0.15), -0.002, sp); } }
// hard-shell knee pads (Crye/Arc'teryx style): domed cap bent to the knee, padded fabric border, two straps wrapping behind the leg
function legSection(rig, sub, s, NA) { const v = new THREE.Vector3(), R = new Array(NA).fill(0), inv = new THREE.Matrix4().copy(sub.matrixWorld).invert();
  rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; /* body skin only (not boots/belt/cuffs/eyes) */ m.skeleton.update(); const G = m.geometry, n = G.attributes.position.count, bones = m.skeleton.bones, si = G.attributes.skinIndex, sw = G.attributes.skinWeight; const L = new Float32Array(n * 3), ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } const nm = bones[bi].name; if (!/thigh|shin/.test(nm) || !nm.endsWith(s)) continue; ok[i] = 1; m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); L[i * 3] = v.x; L[i * 3 + 1] = v.y; L[i * 3 + 2] = v.z; }
    const I = G.index ? G.index.array : null, nt = I ? I.length / 3 : n / 3;
    for (let t = 0; t < nt; t++) { const tri = I ? [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2]; if (!ok[tri[0]] || !ok[tri[1]] || !ok[tri[2]]) continue; const seg = [];
      for (let e = 0; e < 3; e++) { const p = tri[e], q = tri[(e + 1) % 3], yp = L[p * 3 + 1], yq = L[q * 3 + 1]; if ((yp > 0) === (yq > 0)) continue; const f = yp / (yp - yq); seg.push([L[p * 3] + (L[q * 3] - L[p * 3]) * f, L[p * 3 + 2] + (L[q * 3 + 2] - L[p * 3 + 2]) * f]); } if (seg.length < 2) continue;
      for (let k = 0; k <= 8; k++) { const x = seg[0][0] + (seg[1][0] - seg[0][0]) * k / 8, z = seg[0][1] + (seg[1][1] - seg[0][1]) * k / 8, r = Math.hypot(x, z); if (r > 0.15) continue; const bi = ((Math.round(Math.atan2(z, x) / (Math.PI * 2) * NA) % NA) + NA) % NA; R[bi] = Math.max(R[bi], r); } } });
  if (R.filter((x) => x).length < NA / 2) return null; for (let it = 0; it < NA; it++) for (let k = 0; k < NA; k++) if (!R[k]) { const a = R[(k + NA - 1) % NA], b = R[(k + 1) % NA]; if (a && b) R[k] = (a + b) / 2; else if (a || b) R[k] = a || b; } return R; }
function kneePads(rig, B) { const pts = limbPts(rig, /thigh|shin/);
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 150 + Math.random() * 90; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t; })(); /* moulded-polymer stipple */
  const cap = new THREE.MeshStandardMaterial({ color: 0x272825, roughness: 1, metalness: 0, envMapIntensity: 0.35, bumpMap: grain, bumpScale: 0.35, roughnessMap: grain }); /* matte rubberised polymer shell: roughness 1 x grain map (0.59-0.94) = ~0.75 average with a stippled variation */
  for (const s of ['L', 'R']) { const sh = B['shin' + s], ft = B['foot' + s]; if (!sh || !ft) continue; const K = rig.worldToLocal(sh.getWorldPosition(new THREE.Vector3())), F = rig.worldToLocal(ft.getWorldPosition(new THREE.Vector3())); const up = K.clone().sub(F).normalize();
    const band = (y) => { let x0 = 9, x1 = -9, z0 = 9, z1 = -9, n = 0; for (const p of pts) if (Math.abs(p.y - y) < 0.015 && Math.abs(p.x - K.x) < 0.09) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); n++; } return n ? { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 } : null; };
    const yk = K.y + 0.02, m = band(yk); if (!m) continue; const g = new THREE.Group();
    const dome = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2); dome.rotateX(Math.PI / 2); dome.scale(0.042, 0.052, 0.02); const cm = new THREE.Mesh(bendG(dome, 7), cap); cm.position.z = m.rz + 0.008;
    const rim = new THREE.TorusGeometry(1, 0.2, 5, 18); rim.scale(0.046, 0.057, 0.04); const rm = new THREE.Mesh(bendG(rim, 7), PVM.web); rm.position.z = m.rz + 0.006; g.add(cm, rm);
    rig.add(g); g.position.set(m.cx, yk, m.cz); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up); rig.updateMatrixWorld(true);
    rig.updateMatrixWorld(true); sh.attach(g); const NA = 28; const strapM = new THREE.MeshStandardMaterial({ color: 0x2b2c28, roughness: 0.95, side: THREE.DoubleSide });
    const TH = rig.worldToLocal(B['thigh' + s].getWorldPosition(new THREE.Vector3())), upT = TH.clone().sub(K).normalize();
    /* two elastic straps, each square to its own limb (upper on the thigh, lower on the shin) so they wrap tight behind the leg; they
       follow the measured leg outline of that limb only, ~3 mm off the skin */
    for (const [bn, ax, h0, par] of [['DEF-thigh' + s, upT, 0.1, B['thigh' + s]], ['DEF-shin' + s, up, -0.055, sh]]) {
      /* strap outline = the real cross-section of the posed leg mesh in the strap plane (triangles cut by the plane), so it sits on
         the skin all round even where the low-poly thigh has no vertices near the strap */
      const h = h0; const sub = new THREE.Group(); rig.add(sub); sub.position.copy(K).addScaledVector(ax, h); sub.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax); rig.updateMatrixWorld(true);
      const R = legSection(rig, sub, s, NA); if (!R) { rig.remove(sub); continue; } const cx = 0, cz = 0;
      const Rs = R.map((x, k) => Math.max(x, (R[(k + NA - 1) % NA] + x + R[(k + 1) % NA]) / 3) + 0.0022), HW = 0.012, TT = 0.0035, pos = [], idx = [];
      for (let k = 0; k < NA; k++) { const a = k / NA * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a); for (const [r, y] of [[Rs[k], -HW], [Rs[k], HW], [Rs[k] + TT, HW], [Rs[k] + TT, -HW]]) pos.push(cx + c * r, y, cz + sn * r); }
      for (let k = 0; k < NA; k++) { const k2 = (k + 1) % NA; for (let e = 0; e < 4; e++) { const a = k * 4 + e, b = k * 4 + ((e + 1) % 4), c = k2 * 4 + e, d = k2 * 4 + ((e + 1) % 4); idx.push(a, b, c, b, d, c); } }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setIndex(idx); sg.computeVertexNormals(); sub.add(new THREE.Mesh(sg, strapM)); par.attach(sub); } } }
// chin strap: a thin dark webbing strip from inside the helmet on each side, down along the face and under the chin, ~5 mm
// clear of the skin. Built in head space by casting rays from the head centre in a plane tilted down/forward and taking the
// outermost skin point along each ray.
function chinStrap(rig, B, helmet, bala) { const H = B.head; if (!H || !helmet) return; rig.updateMatrixWorld(true); const v = new THREE.Vector3(); const pts = [];
  rig.traverse((m) => { if (!m.isSkinnedMesh || !/^(Body|Hair)$/.test(m.name)) return; const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i++) { let wk = 0; for (let k = 0; k < 4; k++) if (/head|neck/.test(bones[si.getComponent(i, k)].name)) wk += sw.getComponent(i, k); if (wk < 0.5) continue; m.getVertexPosition(i, v); pts.push(H.worldToLocal(m.localToWorld(v)).clone()); } });
  if (!pts.length) return; const ctr = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length); const phi = 0.55, D = new THREE.Vector3(0, -Math.cos(phi), Math.sin(phi)), X = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3().crossVectors(X, D).normalize();
  const SP = (bala && bala.userData.pts) || []; /* balaclava shell (head space): the strap rides 2 mm over the knit */ const ray = (dir) => { let t = -1; for (const p of pts) { const q = p.clone().sub(ctr); const pr = q.dot(dir); if (pr <= 0) continue; if (q.clone().addScaledVector(dir, -pr).length() < 0.022 && pr > t) t = pr; } for (const p of SP) { const q = p.clone().sub(ctr); const pr = q.dot(dir); if (pr <= 0) continue; if (q.clone().addScaledVector(dir, -pr).length() < 0.012 && pr - 0.0042 > t) t = pr - 0.0042; } return { dir, t }; };
  const U2 = new THREE.Vector3(0, 1, 0.5).normalize(), LX = (sg) => new THREE.Vector3(sg, 0, 0.32).normalize(); /* side of the face runs ~18 deg forward of the ear */ const EA = []; /* the head mesh has real ears now (the procedural ear shells are retired) */ const earPts = pts.filter((p) => Math.abs(p.x - ctr.x) > 0.064 && Math.abs(p.y - (ctr.y - 0.035)) < 0.035 && Math.abs(p.z - ctr.z + 0.02) < 0.035); const S = []; for (const sg of [-1, 1]) { const side = []; for (let k = 0; k <= 30; k++) { const a = k * 0.1; const dir = a <= Math.PI / 2 ? LX(sg).multiplyScalar(Math.sin(a)).addScaledVector(D, Math.cos(a)) : LX(sg).multiplyScalar(Math.cos(a - Math.PI / 2)).addScaledVector(U2, Math.sin(a - Math.PI / 2)); const r0 = ray(dir.normalize()); if (r0.t < 0) continue; const p = ctr.clone().addScaledVector(r0.dir, r0.t + 0.005 + 0.0012); side.push({ p, o: r0.dir }); if (p.y > ctr.y + 0.03) break; /* up in front of the ear into the helmet at the temple */ } if (sg < 0) S.push(...side.reverse()); else S.push(...side.slice(1)); }
  if (S.length < 4) return; for (let it = 0; it < 2; it++) for (let i = 1; i < S.length - 1; i++) { const r = (S[i - 1].p.distanceTo(ctr) + S[i].p.distanceTo(ctr) + S[i + 1].p.distanceTo(ctr)) / 3; S[i].p = ctr.clone().addScaledVector(S[i].o, Math.max(r, S[i].p.distanceTo(ctr))); } // smooth, never inward
  for (let it = 0; it < 5; it++) { const P = S.map((q) => q.p.clone()); for (let i = 1; i < S.length - 1; i++) S[i].p = P[i - 1].clone().add(P[i]).add(P[i + 1]).multiplyScalar(1 / 3); } for (const q of S) { const d = q.p.clone().sub(ctr).normalize(), r0 = ray(d); if (r0.t > 0 && q.p.distanceTo(ctr) < r0.t + 0.0062) q.p = ctr.clone().addScaledVector(d, r0.t + 0.0062); q.o = d; } /* positional smoothing: one continuous curve up into the helmet */
  const W = 0.008, TH = 0.0024, pos = [], idx = []; S.forEach((q, i) => { const tg = S[Math.min(S.length - 1, i + 1)].p.clone().sub(S[Math.max(0, i - 1)].p); q.n = new THREE.Vector3().crossVectors(tg, q.o).normalize(); }); for (const q of S) { for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const p = q.p.clone().addScaledVector(q.n, a * W).addScaledVector(q.o, b * TH - TH / 2); pos.push(p.x, p.y, p.z); } }
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4; idx.push(a, c, b, b, c, d); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals(); const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.85, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.add(new THREE.Mesh(ge, mat)); const lo = S.reduce((a, q) => (q.p.y < a.p.y ? q : a)); const bk = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.005), new THREE.MeshStandardMaterial({ color: 0x2c2c2a, roughness: 0.5 })); bk.position.copy(lo.p).addScaledVector(lo.o, 0.002); bk.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, lo.n.clone().cross(X).normalize().negate(), lo.o.clone().normalize())); g.add(bk);
  let mn = 9; for (const q of S) for (const p of pts) mn = Math.min(mn, q.p.distanceTo(p)); H.updateMatrixWorld(true); let me = 9; for (const p of earPts) for (const q of S) me = Math.min(me, q.p.distanceTo(p)); for (const e of EA) { const P = e.geometry.attributes.position, w = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { w.fromBufferAttribute(P, i).applyMatrix4(e.matrix); for (const q of S) me = Math.min(me, q.p.distanceTo(w)); } } g.userData.fit = { samples: S.length, tris: idx.length / 3 + 12, minClearMM: +((mn - TH / 2) * 1000).toFixed(1), earClearMM: +((me - W) * 1000).toFixed(1), harnessVertsRerouted: EA.cut || 0 }; H.add(g); window.VCAM.strap = g; }
// r23 camboot v4: limb armour fitted to the measured sleeve. The body skin is taken in BIND pose (bindMatrix + inverse bind matrices), so the fit does not
// depend on the idle pose the rig happens to be in. Cross-sections of the arm are cut every 5 mm along the bone axis (+Y, elbow at y = 0.259 on the upper arm),
// turned into a radial outline around the section centre, and the pads/straps are built as surfaces offset 3-6 mm outside that outline. Parented to the limb bones.
function armOutline(rig, bone, side, y0, y1) {
  let body = null; rig.traverse((m) => { if (m.isSkinnedMesh && m.name === 'Body') body = m; }); if (!body) return null;
  const sk = body.skeleton, bi = sk.bones.indexOf(bone); if (bi < 0) return null; const G = body.geometry, n = G.attributes.position.count, si = G.attributes.skinIndex, sw = G.attributes.skinWeight;
  const toBone = new THREE.Matrix4().multiplyMatrices(sk.boneInverses[bi], body.bindMatrix); const P = [], ok = new Uint8Array(n); const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { P.push(v.fromBufferAttribute(G.attributes.position, i).applyMatrix4(toBone).clone()); let bw = 0; for (let k = 0; k < 4; k++) { const nm = sk.bones[si.getComponent(i, k)].name; if (nm.endsWith(side) && /(upper_arm|forearm|hand)/.test(nm)) bw += sw.getComponent(i, k); } ok[i] = bw > 0.3 ? 1 : 0; }
  const I = G.index ? G.index.array : null, nt = I ? I.length / 3 : n / 3; const NA = 32, STEP = 0.005, rows = [];
  for (let y = y0; y <= y1 + 1e-6; y += STEP) { const pts = [];
    for (let t = 0; t < nt; t++) { const id = [I ? I[t * 3] : t * 3, I ? I[t * 3 + 1] : t * 3 + 1, I ? I[t * 3 + 2] : t * 3 + 2]; if (!id.some((i) => ok[i])) continue;
      for (let e = 0; e < 3; e++) { const A = P[id[e]], C = P[id[(e + 1) % 3]]; if ((A.y > y) === (C.y > y)) continue; const f = (y - A.y) / (C.y - A.y); const x = A.x + (C.x - A.x) * f, z = A.z + (C.z - A.z) * f; if (Math.hypot(x, z) < 0.125) pts.push([x, z]); } }
    if (pts.length < 6) { rows.push(null); continue; }
    const cx = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2, cz = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2;
    const R = new Array(NA).fill(0); for (const [x, z] of pts) { const a = Math.atan2(z - cz, x - cx), r = Math.hypot(x - cx, z - cz); const u = ((a / (Math.PI * 2)) * NA + NA) % NA, k0 = Math.floor(u), fr = u - k0; /* spread to the two nearest bins */ R[k0 % NA] = Math.max(R[k0 % NA], r); R[(k0 + 1) % NA] = Math.max(R[(k0 + 1) % NA], r * (0.92 + 0.08 * fr)); }
    for (let it = 0; it < NA; it++) for (let k = 0; k < NA; k++) if (!R[k]) { const a = R[(k + NA - 1) % NA], b = R[(k + 1) % NA]; if (a && b) R[k] = (a + b) / 2; else if (a || b) R[k] = a || b; }
    rows.push({ y, cx, cz, R }); }
  // smooth the outline around the arm and along it (never shrink below the measured skin: take the max of raw and smoothed per bin)
  const good = rows.filter(Boolean); if (good.length < 2) return null;
  for (const r of good) { const S = r.R.map((x, k) => (r.R[(k + NA - 1) % NA] + 2 * x + r.R[(k + 1) % NA]) / 4); r.R = S.map((x, k) => Math.max(x, r.R[k] * 0.985)); }
  const sm = (key) => { for (let it = 0; it < 2; it++) { const C = good.map((r) => r[key]); good.forEach((r, i) => { const a = C[Math.max(0, i - 1)], b = C[Math.min(C.length - 1, i + 1)]; r[key] = Array.isArray(a) ? a.map((x, k) => (x + 2 * C[i][k] + b[k]) / 4) : (a + 2 * C[i] + b) / 4; }); } }; sm('cx'); sm('cz'); sm('R');
  const at = (y) => { let i = 0; while (i < good.length - 2 && good[i + 1].y < y) i++; const a = good[i], b = good[i + 1]; const f = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y))); return { cx: a.cx + (b.cx - a.cx) * f, cz: a.cz + (b.cz - a.cz) * f, R: a.R.map((x, k) => x + (b.R[k] - x) * f) }; };
  const rad = (sec, a) => { const u = ((a / (Math.PI * 2)) * NA + NA * 2) % NA, k0 = Math.floor(u), f = u - k0; return sec.R[k0 % NA] * (1 - f) + sec.R[(k0 + 1) % NA] * f; };
  // point on the sleeve outline at axial y and angle a, pushed out by 'off' metres along the radial direction
  return (y, a, off) => { const s = at(y), r = rad(s, a) + off; return new THREE.Vector3(s.cx + Math.cos(a) * r, y, s.cz + Math.sin(a) * r); };
}
// closed shell: outer + inner surface over a (angle x axial) grid, with side walls; 'thk' returns thickness, 'off' the inner clearance, both functions of (u, v) in 0..1
function armShell(S, a0, a1, y0, y1, off, thk, NU = 18, NV = 12) { const pos = [], idx = []; const N = (NU + 1) * (NV + 1);
  for (let layer = 0; layer < 2; layer++) for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = i / NU, v = j / NV; const p = S(y0 + (y1 - y0) * v, a0 + (a1 - a0) * u, off(u, v) + (layer ? thk(u, v) : 0)); pos.push(p.x, p.y, p.z); }
  const id = (layer, i, j) => layer * N + j * (NU + 1) + i;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = id(1, i, j), b = id(1, i + 1, j), c = id(1, i, j + 1), d = id(1, i + 1, j + 1); idx.push(a, c, b, b, c, d); const e = id(0, i, j), f = id(0, i + 1, j), g = id(0, i, j + 1), h = id(0, i + 1, j + 1); idx.push(e, f, g, f, h, g); }
  const wall = (p, q, r, s) => idx.push(p, q, r, q, s, r);
  for (let j = 0; j < NV; j++) { wall(id(0, 0, j), id(0, 0, j + 1), id(1, 0, j), id(1, 0, j + 1)); wall(id(1, NU, j), id(1, NU, j + 1), id(0, NU, j), id(0, NU, j + 1)); }
  for (let i = 0; i < NU; i++) { wall(id(0, i, 0), id(1, i, 0), id(0, i + 1, 0), id(1, i + 1, 0)); wall(id(0, i, NV), id(0, i + 1, NV), id(1, i, NV), id(1, i + 1, NV)); }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals(); return ge; }
// full ring strap around the sleeve
function armStrap(S, y, hw, off, thk, NA = 36) { const pos = [], idx = [];
  for (let k = 0; k < NA; k++) { const a = k / NA * Math.PI * 2; for (const [o, dy] of [[off, -hw], [off, hw], [off + thk, hw], [off + thk, -hw]]) { const p = S(y + dy, a, o); pos.push(p.x, p.y, p.z); } }
  for (let k = 0; k < NA; k++) { const k2 = (k + 1) % NA; for (let e = 0; e < 4; e++) { const a = k * 4 + e, b = k * 4 + ((e + 1) % 4), c = k2 * 4 + e, d = k2 * 4 + ((e + 1) % 4); idx.push(a, c, b, b, c, d); } }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setIndex(idx); ge.computeVertexNormals(); return ge; }
function limbArmor(rig, B) { const mats = [];
  const shell = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.78, metalness: 0, envMapIntensity: 0.3, side: THREE.DoubleSide }); const strap = new THREE.MeshStandardMaterial({ color: 0x151614, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }); const border = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.98, metalness: 0, side: THREE.DoubleSide }); mats.push(shell, strap, border); rig.userData.armorMats = mats;
  const edge = (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v); return Math.min(1, e / 0.16); }; /* 0 at the rim, 1 inside */
  for (const s of ['L', 'R']) { const out = s === 'L' ? Math.PI : 0; /* outer (lateral) side of the arm in bone space: -X on the left arm, +X on the right */
    // shoulder / deltoid pad: low-profile contoured shell over the outer deltoid, from just under the shoulder seam down to the top of the sleeve pocket, one elastic strap round the arm
    const ub = B['upper_arm' + s]; const SU = ub && armOutline(rig, ub, s, -0.03, 0.2);
    if (SU) { const g = new THREE.Group(); g.name = 'deltoidPad' + s; const half = 68 * Math.PI / 180, y0 = -0.004, y1 = 0.04;
      g.add(new THREE.Mesh(armShell(SU, out - half - 0.1, out + half + 0.1, y0 - 0.006, y1 + 0.006, () => 0.0022, (u, v) => 0.0016 + 0.0012 * edge(u, v), 20, 10), border)); /* padded fabric backing a little wider than the shell */
      g.add(new THREE.Mesh(armShell(SU, out - half, out + half, y0, y1, (u, v) => 0.0042, (u, v) => 0.0018 + 0.0042 * edge(u, v) ** 0.7), shell));
      g.add(new THREE.Mesh(armStrap(SU, 0.02, 0.0075, 0.0026, 0.0028), strap));
      ub.add(g); }
    // elbow pad: contoured cap over the point of the elbow (back of the arm, bone -Z), on the forearm bone so it follows the olecranon when the elbow bends; two straps
    const fb = B['forearm' + s]; const SF = fb && armOutline(rig, fb, s, -0.07, 0.1);
    if (SF) { const g = new THREE.Group(); g.name = 'elbowPad' + s; const back = -Math.PI / 2, half = 62 * Math.PI / 180, y0 = -0.034, y1 = 0.046;
      g.add(new THREE.Mesh(armShell(SF, back - half - 0.12, back + half + 0.12, y0 - 0.007, y1 + 0.007, () => 0.0022, (u, v) => 0.0016 + 0.0012 * edge(u, v), 20, 12), border));
      g.add(new THREE.Mesh(armShell(SF, back - half, back + half, y0, y1, (u, v) => 0.0042, (u, v) => 0.0018 + 0.005 * edge(u, v) ** 0.7), shell));
      g.add(new THREE.Mesh(armStrap(SF, 0.058, 0.007, 0.0026, 0.0028), strap)); /* forearm-side strap */
      fb.add(g);
      /* upper-arm-side strap: built on the upper-arm outline just above the elbow and parented to the upper arm, so it stays on the sleeve when the elbow bends
         (a strap above the joint that is rigid with the forearm swings off the back of the arm as soon as the elbow flexes) */
      const SUx = ub && armOutline(rig, ub, s, 0.17, 0.29); if (SUx) { const g2 = new THREE.Group(); g2.name = 'elbowStrapU' + s; g2.add(new THREE.Mesh(armStrap(SUx, 0.222, 0.007, 0.0026, 0.0028), strap)); ub.add(g2); } } }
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
  rig.updateMatrixWorld(true); measureHand(B, 'L'); measureHand(B, 'R'); prepFingers(B, 'L'); prepFingers(B, 'R'); B.handL.scale.setScalar(0.88); B.handR.scale.setScalar(0.88); // same hand size as first person
  // gear is parented to the bones, so it moves with the body; sizes/offsets measured from the mannequin's head and torso in bone space
  const gear = (name, bone, sc, pos, cut) => { const g = A.models[name]; if (!g || !bone) return null; const o = g.scene.clone(true); o.updateMatrixWorld(true);
    o.traverse((m) => { if (!m.isMesh) return; m.material = m.material.clone(); m.frustumCulled = false; if (cut != null) { const ge = m.geometry = m.geometry.clone(); const p = ge.attributes.position, ix = ge.index; const v = new THREE.Vector3(); const keep = []; const low = (i) => v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y < cut; const n = ix ? ix.count : p.count; for (let t = 0; t < n; t += 3) { const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2; if (!(low(a) && low(b) && low(c))) keep.push(a, b, c); } ge.setIndex(keep); } });
    const w = new THREE.Group(); w.add(o); w.scale.setScalar(sc); w.position.set(...pos); bone.add(w); return w; };
  const helmet = gear('gear_helmet', B.head, 0.152, [0, 0.145, -0.008], -0.5); if (helmet) { helmet.scale.y = 0.152 * 0.8; helmet.position.y = 0.1404; } if (helmet) { B.head.updateMatrixWorld(true); const hv = new THREE.Vector3(); helmet.traverse((m) => { if (!m.isMesh) return; const ge = m.geometry, p = ge.attributes.position, ix = ge.index; if (!ix) return; const hy = (i) => B.head.worldToLocal(hv.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)).y; const keep = []; for (let t3 = 0; t3 < ix.count; t3 += 3) { const a = ix.getX(t3), b2 = ix.getX(t3 + 1), c3 = ix.getX(t3 + 2); if (Math.max(hy(a), hy(b2), hy(c3)) < 0.097) continue; keep.push(a, b2, c3); } ge.setIndex(keep); }); } /* drop the helmet's own harness stubs that hung below the rim beside the ears (the code-built chin strap replaces them) */ /* new head: shell 4 cm lower over the crown (it sat 7.5 cm above the scalp), front rim kept ~2 cm above the brows */ // shell clears the head by 1.5-3 cm all round, rim just above the brow; dangling chin strap removed (it cut through the jaw)
  const carrier = buildCarrier(COLORS[LO.armor] ? COLORS[LO.armor][1] : 0x1b1c1e); B.spine003.add(carrier); carrier.scale.set(1.06, 1, 1); /* Customize shows the full-size carrier (the chest is bigger on screen than in first person) */ { rig.updateMatrixWorld(true); const qb = new THREE.Quaternion(), qr = new THREE.Quaternion(); B.spine003.getWorldQuaternion(qb); rig.getWorldQuaternion(qr); carrier.quaternion.copy(qb.premultiply(qr.invert()).invert()); /* the spine bone is pitched ~17 degrees: keep the carrier upright like the first-person one, so the same fit applies */ } /* r17: procedural carrier with cummerbund, MOLLE, mag pouches (was the GLB slab + rearPanel) */ // front plate panel 1 cm off the chest, rear cummerbund 1 cm off the back (29 cm deep torso), plate top at the sternum, straps over the shoulders
  mixer.update(0); rig.updateMatrixWorld(true); pv_back = null; kneePads(rig, B); uniformDetail(rig, B); limbArmor(rig, B); const bala = buildBalaclava(rig, B); chinStrap(rig, B, helmet, bala);
  pv = { r, s, cam, rig, B, mixer, carrier, helmet, bala, back: pv_back, cv, t: 0 }; attachOperatorGear(pv); window.VCAM.pv = pv; paintPreview();
}
function previewGun(k) { const d = WEAPONS[k]; const src = d && A.models[d.model]; if (!src) return null; const gr = new THREE.Group(); const c = src.scene.clone(true); c.rotation.set(...(d.rot || [0, 0, 0])); gr.add(c);
  c.traverse((q) => { if (/_b$|magazine_empty|bullet|_hit$/.test(q.name)) q.visible = false; if (q.isMesh) { q.material = q.material.clone(); q.material.envMapIntensity = 0.6; q.frustumCulled = false; } }); mergeStatic(gr); gearFinish(gr, k); return gr; }
// gear: Customize shows the guns with real finishes. The preview used the raw model materials, so the steel service pistol read as flat light grey.
// service = blued carbon-steel slide (dark blue-black, semi-gloss) over a black polymer frame; 9mm tactical = black polymer frame, nitride slide;
// shotgun = black synthetic furniture instead of the orange wood (the wood texels, detected by hue, become dark moulded polymer with the same grain).
const gearWoodTex = new WeakMap();
function blackFurniture(tex) { if (!tex || !tex.image) return tex; if (gearWoodTex.has(tex)) return gearWoodTex.get(tex); const im = tex.image; const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const r = a[i], gg = a[i + 1], b = a[i + 2]; if (r > gg * 1.18 && gg > b * 1.1 && r > 40) { const l = 0.3 * r + 0.59 * gg + 0.11 * b; const v = 16 + l * 0.16; a[i] = v; a[i + 1] = v; a[i + 2] = v * 1.06; } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; gearWoodTex.set(tex, t); return t; }
function gearFinish(root, k) { root.traverse((m) => { if (!m.isMesh) return; const t = m.material;
  if (k === 'service') { if (m.name === 'glock_slide') { t.color.setHex(0x2a2d33); t.metalness = 0.85; t.roughness = 0.34; t.envMapIntensity = 1.0; } else { t.color.setHex(0x1b1c1e); t.metalness = 0.0; t.roughness = 0.72; t.envMapIntensity = 0.5; } }
  else if (k === 'pistol') { t.envMapIntensity = 0.7; }
  else if (k === 'shotgun' && t.map) { t.map = blackFurniture(t.map); t.needsUpdate = true; }
}); }
// Customize preview: the gun never animates here, so its parts (one texture set, identical material settings) are baked into one mesh per
// material = 1 draw instead of 7-12. Same triangles, same look. The original part meshes stay (hidden) so names/bounds/fit lookups still work.
function mergeStatic(root) { root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(); const groups = new Map();
  root.traverse((q) => { if (!q.isMesh || q.isSkinnedMesh) return; let vis = true; for (let o = q; o && o !== root; o = o.parent) if (!o.visible) vis = false; if (!vis) return; const t = q.material; const key = [t.map && t.map.uuid, t.normalMap && t.normalMap.uuid, t.roughnessMap && t.roughnessMap.uuid, t.metalnessMap && t.metalnessMap.uuid, t.color.getHex(), t.roughness, t.metalness, t.side, t.transparent, t.opacity].join('|'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(q); });
  for (const list of groups.values()) { if (list.length < 2) continue; const geos = []; let ok = true; const names = Object.keys(list[0].geometry.attributes).filter((n) => list.every((q) => q.geometry.attributes[n] && q.geometry.attributes[n].itemSize === list[0].geometry.attributes[n].itemSize));
    for (const q of list) { let g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n); g.morphAttributes = {}; g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, q.matrixWorld)); geos.push(g); }
    const mg = ok && mergeGeometries(geos, false); if (!mg) continue; const mt = list[0].material.clone(); mt.side = THREE.FrontSide; /* closed gun parts: back faces are never seen at low ready, and skipping them is ~7 ms in the harness */ const mm = new THREE.Mesh(mg, mt); mm.name = 'merged'; mm.frustumCulled = false; mm.castShadow = list[0].castShadow; root.add(mm); for (const q of list) q.visible = false; } }
// gear: kydex duty holster shaped to the chosen sidearm. Holster space = the pistol as seated: muzzle down (-y), slide/top strap toward +z,
// grip and beavertail toward -z, +x = outboard. Each shell is a rounded outline in the (z, y) side profile, extruded across the width,
// open at the top so the grip sticks out; a mid-ride belt paddle and two straps hold it on the thigh.
const HOLSTER = {
  service: { x0: -0.0215, x1: 0.0215, top: 0.034, prof: [[0.064, 0.034], [0.067, 0.012], [0.067, -0.080], [0.060, -0.097], [-0.004, -0.097], [-0.012, -0.088], [-0.012, 0.000], [-0.018, 0.034]] },
  pistol: { x0: -0.0235, x1: 0.0155, top: -0.026, prof: [[0.065, -0.026], [0.067, -0.050], [0.067, -0.128], [0.058, -0.141], [0.036, -0.141], [0.029, -0.128], [0.029, -0.106], [0.004, -0.098], [-0.006, -0.080], [-0.006, -0.040], [-0.012, -0.026]] },
};
function profilePrism(prof, x0, x1, r = 0.006) { const sh = new THREE.Shape(); const n = prof.length; const P = prof.map((p) => new THREE.Vector2(p[0], p[1]));
  for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n]; const d1 = a.clone().sub(b), d2 = c.clone().sub(b); const rr = Math.min(r, d1.length() * 0.45, d2.length() * 0.45); const p1 = b.clone().add(d1.normalize().multiplyScalar(rr)), p2 = b.clone().add(d2.normalize().multiplyScalar(rr)); if (i === 0) sh.moveTo(p1.x, p1.y); else sh.lineTo(p1.x, p1.y); sh.quadraticCurveTo(b.x, b.y, p2.x, p2.y); }
  sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 4 });
  // shape (z, y) -> holster (x, y, z): extrude runs along shape z; rotate so shape x -> z, shape y -> y, extrude -> x
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, x0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); /* gear: this swap mirrors the axes (det -1), which turned the shell inside out so the near wall was culled and the pistol showed through */ const ix = g.index; if (ix) { for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, t); } } else { for (const k in g.attributes) { const at = g.attributes[k], n = at.itemSize; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < n; c++) { const t = at.array[(i + 1) * n + c]; at.array[(i + 1) * n + c] = at.array[(i + 2) * n + c]; at.array[(i + 2) * n + c] = t; } } } g.computeVertexNormals(); return g; }
function buildHolster(h, side) { const D = HOLSTER[side] || HOLSTER.service; const ky = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.4, metalness: 0.05, envMapIntensity: 0.9 });
  const shell = new THREE.Mesh(profilePrism(D.prof, D.x0, D.x1), ky); h.add(shell);
  // sight channel / muzzle lip is the bottom; a pair of Chicago screws through the shell sides at the belt line
  const screw = new THREE.MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.35, metalness: 0.8 });
  for (const x of [D.x0 - 0.0006, D.x1 + 0.0006]) for (const [z, y] of [[0.05, D.top - 0.012], [0.012, D.top - 0.012]]) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.0016, 10), screw); sc.rotation.z = Math.PI / 2; sc.position.set(x, y, z); h.add(sc); }
  // belt paddle on the inboard side (+x is outboard = -x? the thigh is on +x of the holster), running up to the belt
  const web = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.9 });
  const pad = new THREE.Mesh(new RoundedBoxGeometry(0.008, 0.15, 0.05, 2, 0.003), ky); pad.position.set(D.x1 + 0.004, D.top + 0.035, 0.012); h.add(pad);
  // gear: two nylon thigh straps that wrap the right thigh (ellipse around the leg, in holster space) with a buckle on the front
  const strap = (y) => { const cx = 0.064, cz = -0.062, rx = 0.094, rz = 0.124, N = 48, pos = [], idx = [];
    for (let i = 0; i <= N; i++) { const a = Math.PI * 2 * i / N; const px = cx - rx * Math.cos(a), pz = cz + rz * Math.sin(a); const nx = -Math.cos(a) / rx, nz = Math.sin(a) / rz, nl = Math.hypot(nx, nz), ux = nx / nl, uz = nz / nl;
      for (const [o, dy] of [[0, -0.012], [0, 0.012], [0.0032, 0.012], [0.0032, -0.012]]) pos.push(px + ux * o, y + dy, pz + uz * o); }
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a0 = i * 4 + k, b0 = i * 4 + (k + 1) % 4, a1 = (i + 1) * 4 + k, b1 = (i + 1) * 4 + (k + 1) % 4; idx.push(a0, a1, b0, b0, a1, b1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); web.side = THREE.DoubleSide; h.add(new THREE.Mesh(g, web));
    const bk = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.03, 0.018, 1, 0.002), screw); bk.position.set(cx + rx * 0.35, y, cz + rz + 0.004); h.add(bk); };
  strap(D.top - 0.004); strap(D.top - 0.072);
  // r17: drop-leg platform - a nylon plate between the kydex and the thigh. It is bigger than the shell so it frames it, lighter than the black holster, so the sidearm reads at phone size.
  { const plat = new THREE.MeshStandardMaterial({ color: 0x2a2c2b, roughness: 0.92, metalness: 0, envMapIntensity: 0.2 }); const pl = new THREE.Mesh(new RoundedBoxGeometry(0.008, 0.215, 0.125, 2, 0.003), plat); pl.position.set(D.x1 + 0.0045, D.top - 0.075, 0.018); h.add(pl); for (const dz of [-0.04, 0.0, 0.04]) { const st = new THREE.Mesh(new RoundedBoxGeometry(0.0095, 0.004, 0.026, 1, 0.0012), web); st.position.set(D.x1 + 0.0045, D.top - 0.075 - 0.06 + (dz === 0 ? 0 : 0.0), 0.018 + dz); h.add(st); } for (const dy of [0.075, 0.018]) { const bar = new THREE.Mesh(new RoundedBoxGeometry(0.0098, 0.006, 0.11, 1, 0.0015), new THREE.MeshStandardMaterial({ color: 0x1d1f1e, roughness: 0.95 })); bar.position.set(D.x1 + 0.0046, D.top - 0.075 + dy, 0.018); h.add(bar); } }
}
// r26: MultiCam on a plate carrier = procedural camo blended over the painted nylon
function camoCarrier(carrier, on) { if (!carrier) return; carrier.traverse((m) => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial) { const u = camoMaterial(m.material, 'vLP', 1.5); u.value = on ? 1 : 0; } }); }
function paintPreview() { if (!pv) return; const tint = (o, c, rough) => o && o.traverse((m) => { if (m.isMesh) { m.material.color.setHex(c); if (rough) m.material.roughness = rough; } });
  if (pv.gloveK !== LO.gloves + LO.uniform + LO.sleeves) { pv.gloveK = LO.gloves + LO.uniform + LO.sleeves; pv.rig.userData.rolled = LO.sleeves === 'rolled'; pv.rig.userData.camoU = LO.uniform === 'multicam'; const U = UNIFORMS[LO.uniform] || UNIFORMS.ranger; uniformRig(pv.rig, GLOVES[LO.gloves] ?? GLOVES.black, U); for (const k of ['pants', 'pantsFlap']) PVM[k].color.setHex(U[3]).multiplyScalar(0.9); /* pocket layers read a touch darker (double fabric, self-shadow) */ for (const k of ['sleeve', 'sleeveFlap', 'velcro']) PVM[k].color.setHex(U[2]); if (pv.ears) pv.ears.color.setHex(0x2b2c29); }
  const gk = LO.primary + '|' + LO.finish + LO.suppressor + LO.laser; if (pv.gunK !== gk) { if (pv.gun) pv.gun.removeFromParent(); pv.gunK = gk; pv.gunKey = LO.primary; pv.gunBB = null; pv.gun = previewGun(LO.primary); if (pv.gun) { dressGun(pv.gun, LO.primary, LO); pv.rig.add(pv.gun); } } /* r26 finish / suppressor / PEQ */
  if (pv.sideK !== LO.side) { if (pv.holster) pv.holster.removeFromParent(); pv.sideK = LO.side; pv.holster = null; const p = previewGun(LO.side); const th = pv.B.thighR; if (p && th) { // belt holster on the right hip: muzzle down, slide forward, grip up and back
      const h = new THREE.Group(); buildHolster(h, LO.side); /* gear: kydex duty holster moulded to this sidearm (was one generic box both pistols stuck out of) */
      p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))); h.add(p);
      pv.rig.add(h); h.position.set(-0.215, 0.83, -0.005); pv.rig.updateMatrixWorld(true); th.attach(h); pv.holster = h; } }
  if (pv.carrier && pv.carrier.userData.paint && pv.carK !== LO.armor) { pv.carK = LO.armor; pv.carrier.userData.paint(COLORS[LO.armor][1]); } tint(pv.back, COLORS[LO.armor][1], 0.9); tint(pv.helmet, COLORS[LO.helmet][1], 0.5); for (const m of pv.rig.userData.armorMats || []) m.color.setHex(COLORS[LO.armor][1]);
  applyOperatorGear(pv, LO, COLORS, UNIFORMS); camoCarrier(pv.carrier, LO.armor === 'multicam');
  const bOn = LO.bala !== 'off'; BALA.on.value = bOn ? 1 : 0; if (pv.bala) pv.bala.visible = bOn; pv.rig.traverse((m) => { if (m.isSkinnedMesh && /^(Hair|Brows)$/.test(m.name)) m.visible = !bOn; }); /* buzz cut + brows sit under the knit */ }
// r23 camboot v2: the bodycam power-on shot shows the real customizable operator (the same rig, uniform, gloves, helmet, knit balaclava, chin strap,
// MOLLE plate carrier, pockets, knee pads and leg holster as the Customize preview), coloured from the player's current Customize loadout (LO).
function buildPlayerOperator() {
  const { o: rig, B, anims } = cloneRig(); rig.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
  const mixer = new THREE.AnimationMixer(rig); const clip = anims.find((c) => c.name === 'Idle_Loop'); if (clip) mixer.clipAction(clip).play();
  rig.updateMatrixWorld(true); measureHand(B, 'L'); measureHand(B, 'R'); prepFingers(B, 'L'); prepFingers(B, 'R'); B.handL.scale.setScalar(0.88); B.handR.scale.setScalar(0.88);
  const gear = (name, bone, sc, pos) => { const g = A.models[name]; if (!g || !bone) return null; const o = g.scene.clone(true); o.updateMatrixWorld(true);
    o.traverse((m) => { if (!m.isMesh) return; m.material = m.material.clone(); m.frustumCulled = false; });
    const w = new THREE.Group(); w.add(o); w.scale.setScalar(sc); w.position.set(...pos); bone.add(w); return w; };
  const helmet = gear('gear_helmet', B.head, 0.152, [0, 0.1404, -0.008]);
  if (helmet) { helmet.scale.y = 0.152 * 0.8; B.head.updateMatrixWorld(true); const hv = new THREE.Vector3(); helmet.traverse((m) => { if (!m.isMesh) return; const ge = m.geometry, p = ge.attributes.position, ix = ge.index; if (!ix) return; const hy = (i) => B.head.worldToLocal(hv.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)).y; const keep = []; for (let t3 = 0; t3 < ix.count; t3 += 3) { const a = ix.getX(t3), b2 = ix.getX(t3 + 1), c3 = ix.getX(t3 + 2); if (Math.max(hy(a), hy(b2), hy(c3)) < 0.097) continue; keep.push(a, b2, c3); } ge.setIndex(keep); }); }
  const carrier = buildCarrier(COLORS[LO.armor] ? COLORS[LO.armor][1] : 0x1b1c1e); B.spine003.add(carrier); carrier.scale.set(1.06, 1, 1);
  { rig.updateMatrixWorld(true); const qb = new THREE.Quaternion(), qr = new THREE.Quaternion(); B.spine003.getWorldQuaternion(qb); rig.getWorldQuaternion(qr); carrier.quaternion.copy(qb.premultiply(qr.invert()).invert()); }
  mixer.update(0); rig.updateMatrixWorld(true); kneePads(rig, B); uniformDetail(rig, B); limbArmor(rig, B); const bala = buildBalaclava(rig, B); chinStrap(rig, B, helmet, bala);
  // pockets/shoulder pockets get their own material instances so the intro operator never repaints the Customize preview's shared PVM
  const mats = {}; rig.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh) for (const k in PVM) if (m.material === PVM[k]) { mats[k] = mats[k] || PVM[k].clone(); m.material = mats[k]; } });
  // leg holster with the chosen sidearm on the right thigh (as in Customize)
  let holster = null; { const p = previewGun(LO.side); const th = B.thighR; if (p && th) { const h = new THREE.Group(); buildHolster(h, LO.side); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))); h.add(p); rig.add(h); h.position.set(-0.215, 0.83, -0.005); rig.updateMatrixWorld(true); th.attach(h); holster = h; } }
  const op = { rig, B, mixer, carrier, helmet, bala, holster, mats, key: '' }; attachOperatorGear(op);
  paintPlayerOperator(op); return op;
}
// r23 camboot v3: a look = { armor, gloves, helmet, uniform, bala } in Customize keys; the player operator passes LO, the BearCat crew pass their own random looks
function paintOperatorLook(op, L) {
  const k = [L.armor, L.gloves, L.helmet, L.uniform, L.bala, L.headgear, L.face, L.rig, L.patch, L.sleeves, L.finish, L.suppressor, L.laser, L.primary].join('|'); if (op.key === k) return; op.key = k;
  op.rig.userData.rolled = L.sleeves === 'rolled'; op.rig.userData.camoU = L.uniform === 'multicam';
  const tint = (o, c, rough) => o && o.traverse((m) => { if (m.isMesh) { m.material.color.setHex(c); if (rough) m.material.roughness = rough; } });
  const U = UNIFORMS[L.uniform] || UNIFORMS.ranger; uniformRig(op.rig, GLOVES[L.gloves] ?? GLOVES.black, U);
  for (const m of ['pants', 'pantsFlap']) if (op.mats[m]) op.mats[m].color.setHex(U[3]).multiplyScalar(0.9); for (const m of ['sleeve', 'sleeveFlap', 'velcro']) if (op.mats[m]) op.mats[m].color.setHex(U[2]);
  if (op.carrier.userData.paint) op.carrier.userData.paint(COLORS[L.armor] ? COLORS[L.armor][1] : 0x1b1c1e); tint(op.helmet, COLORS[L.helmet] ? COLORS[L.helmet][1] : 0x1b1c1e, 0.5); { const ac = COLORS[L.armor] ? COLORS[L.armor][1] : 0x1b1c1e; for (const m of op.rig.userData.armorMats || []) m.color.setHex(ac); }
  applyOperatorGear(op, L, COLORS, UNIFORMS); camoCarrier(op.carrier, L.armor === 'multicam'); op.look = L; if (op.gun) dressGun(op.gun, op.gunK, L);
  const bOn = L.bala !== 'off'; if (op.bala) op.bala.visible = bOn; op.rig.traverse((m) => { if (m.isSkinnedMesh && /^(Hair|Brows)$/.test(m.name)) m.visible = !bOn; });
}
function paintPlayerOperator(op) { paintOperatorLook(op, LO); }
G.buildPlayerOperator = buildPlayerOperator; G.paintPlayerOperator = paintPlayerOperator; G.loadout = LO;
// r23 camboot v3: two-handed carbine grip for the intro crew, using the same first-person grip data + finger fit as the Customize preview.
// gun must already be placed; solves both arms (IK, elbow poles in rig space) and writes the fitted finger curls.
function crewRifleGrip(op, gun, poles) {
  const B = op.B, H = GRIPS.carbine, rig = op.rig;
  if (!op.HX) { op.HX = { R: gripForRig(H, 'R', B.handR), L: gripForRig(H, 'L', B.handL) }; op.HX.L.p = op.HX.L.p.map((x, i) => x + [0, 0.022, 0][i]); }
  gun.updateMatrixWorld(true); rig.updateMatrixWorld(true);
  const gq = gun.getWorldQuaternion(new THREE.Quaternion()); const Pp = (a) => gun.localToWorld(new THREE.Vector3(...a)); const Rl = (a) => rig.localToWorld(new THREE.Vector3(...a));
  for (const s of ['R', 'L']) { const hb = B['hand' + s]; hb.scale.setScalar(0.88); const wq = gq.clone().multiply(op.HX[s].q);
    const pole = poles && poles[s] ? Rl(poles[s]) : Rl([s === 'R' ? -0.5 : 0.5, 0.85, -0.25]);
    twoBoneIK(B['upper_arm' + s], B['forearm' + s], hb, Pp(op.HX[s].p), pole); hb.quaternion.copy(hb.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
    op.FQ = op.FQ || {}; if (!op.FQ[s]) { hb.updateMatrixWorld(true); const fg = s === 'R' ? Object.assign({}, H[s].fing, { index: [[-12, 0], [3, 0], [3, 0]] }) : H[s].fing; op.FQ[s] = fitFingers(B, s, fg, gun, s === 'R'); }
    const fq = op.FQ[s].fq; for (const n in fq) { const b = B[n.replace(/^DEF-/, '').replace(/\./g, '')]; if (b) b.quaternion.copy(fq[n]); } hb.updateMatrixWorld(true); }
}
G.paintOperatorLook = paintOperatorLook; G.dressGun = dressGun; G.crewRifleGrip = crewRifleGrip; G.previewGun = previewGun;
G.crewPalettes = { colors: COLORS, gloves: GLOVES, uniforms: UNIFORMS };

const _pv = { v: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion() };
// GRIPS were authored on the first-person arms asset (fp_arms), whose hand bones are rolled differently from the body rig's.
// Re-express each authored hand in anatomical terms (finger direction, palm normal, palm centre in the gun frame) and rebuild
// the body rig's wrist position + rotation from those, so the palm sits exactly where the first-person palm sits on the gun.
// how far forward the body + plate carrier reach at each height (rig space, 2 cm bands from 0.6 m): the gun is kept in front of this
function frontProfile(rig, B, carrier) { rig.updateMatrixWorld(true); const FR = new Array(55).fill(-1); const v = new THREE.Vector3(); const add = (q) => { const p = rig.worldToLocal(q); if (Math.abs(p.x) > 0.24) return; const i = Math.round((p.y - 0.6) / 0.02); if (i >= 0 && i < FR.length) FR[i] = Math.max(FR[i], p.z); };
  rig.traverse((m) => { if (!m.isSkinnedMesh || m.name !== 'Body') return; /* body skin only (not boots/belt/cuffs/eyes) */ const bones = m.skeleton.bones, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight; for (let i = 0; i < si.count; i += 2) { let bi = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } } if (/upper_arm|forearm|hand|f_|thumb|head/.test(bones[bi].name)) continue; m.getVertexPosition(i, v); add(m.localToWorld(v)); } });
  if (carrier) { carrier.updateMatrixWorld(true); carrier.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) add(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); }); }
  for (let i = 1; i < FR.length - 1; i++) FR[i] = Math.max(FR[i], (FR[i - 1] + FR[i + 1]) / 2 - 0.01); return FR; }
let FPH = null;
function gripForRig(H, s, hb) { if (!FPH) { const o = SkeletonUtils.clone(A.models.fp_arms.scene); FPH = bonesOf(o); o.updateMatrixWorld(true); measureHand(FPH, 'L'); measureHand(FPH, 'R'); }
  const hf = FPH['hand' + s].userData, hr = hb.userData, q = handQuatGun(H, s); const bas = (f, n) => { const a = f.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b)); };
  const Mt = bas(hf.f.clone().applyQuaternion(q), hf.palmar.clone().applyQuaternion(q)), Ms = bas(hr.f, hr.palmar); const q2 = new THREE.Quaternion().setFromRotationMatrix(Mt.multiply(Ms.invert()));
  const palmG = new THREE.Vector3(...H[s].p).add(hf.palm.clone().multiplyScalar(0.88).applyQuaternion(q)); const p2 = palmG.sub(hr.palm.clone().multiplyScalar(0.88).applyQuaternion(q2)); return { p: p2.toArray(), q: q2 }; }
// per-finger contact: scale each finger's authored curl until its pad just meets the gun surface (ray tests along the finger's
// palm-side line, offset by the finger's radius), so fingers touch the gun without sinking into it or floating off it
const _rc = new THREE.Raycaster();
function fitFingers(B, s, fing, gun, trigger) { let ms = []; gun.traverse((m) => { if (m.isMesh && /_hit$/.test(m.name)) ms.push(m); }); if (!ms.length) gun.traverse((m) => { let v = true; for (let o = m; o; o = o.parent) v = v && o.visible; if (m.isMesh && v) ms.push(m); }); /* the gun's closed contact proxy (*_hit) when it has one, as first person uses */ const hb = B['hand' + s]; const W = (o) => o.getWorldPosition(new THREE.Vector3());
  const hq = hb.getWorldQuaternion(new THREE.Quaternion()); const ctr = hb.localToWorld(hb.userData.palm.clone()).addScaledVector(hb.userData.palmar.clone().applyQuaternion(hq).normalize(), 0.02); const out = {}, rep = {};
  for (const f of ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']) { const k = f === 'thumb' ? 'thumb' : f.slice(2); const a0 = fing[k]; if (!a0) continue;
    const pose = (sc) => { const one = {}; one[k] = a0.map((j) => [j[0] > 0 ? j[0] * sc : j[0], j[1]]); const fq = fingerPose(B, s, one); const mine = {}; for (const n in fq) if (n.replace(/^DEF-/, '').replace(/\./g, '').startsWith(f)) { mine[n] = fq[n]; const b = B[n.replace(/^DEF-/, '').replace(/\./g, '')]; if (b) b.quaternion.copy(fq[n]); } hb.updateMatrixWorld(true); return mine; };
    const touch = () => { const P = [1, 2, 3].map((i) => W(B[f + '0' + i + s])); P.push(P[2].clone().add(P[2].clone().sub(P[1]).multiplyScalar(0.85))); let hit = 0;
      for (let i = 1; i < 3; i++) { const m = P[i].clone().add(P[i + 1]).multiplyScalar(0.5); const off = ctr.clone().sub(m); const d = P[i + 1].clone().sub(P[i]); off.addScaledVector(d.clone().normalize(), -off.dot(d.clone().normalize())).normalize().multiplyScalar(i === 1 ? 0.0095 : 0.008); /* palmar finger radius (x0.88 hand) + 2.2 mm glove shell */
        for (const o of [off, new THREE.Vector3()]) { _rc.set(P[i].clone().add(o), d.clone().normalize()); _rc.far = d.length(); if (_rc.intersectObjects(ms, false).length) hit = 1; } } return hit; };
    if (trigger && f === 'f_index') { out[f] = pose(1); rep[k] = touch() ? 'touch' : 'clear'; continue; }
    let best = 1; pose(1); if (touch()) { for (let sc = 0.97; sc >= 0.6; sc -= 0.03) { pose(sc); if (!touch()) { best = sc + 0.015; break; } best = sc; } } else { for (let sc = 1.03; sc <= 1.6; sc += 0.03) { pose(sc); best = sc; if (touch()) break; } } /* from the authored curl: open a sunk finger until it just clears, close a floating one until it just touches */ out[f] = pose(best); rep[k] = +best.toFixed(2); }
  const fq = {}; for (const f in out) Object.assign(fq, out[f]); return { fq, rep }; }
// Shotgun (no pistol grip): procedural grips on the measured gun. Stock wrist behind the trigger guard is ~30 mm wide x 60 mm
// tall (gun z 0.42-0.48, centre y -0.01); the ribbed pump is ~56 mm round (centre y -0.012, z -0.148..0.036).
// Right hand: palm flat on the right side of the stock wrist, fingers pointing down/forward to wrap under and up the far side,
// thumb over the top, index laid along the side of the receiver/trigger guard. Left hand: the pump lies in the palm from below,
// fingers wrap up the right side, thumb up the left. Wrist = palm centre minus the rig hand's measured palm offset.
function shotgunGrip(B) { const V = (x, y, z) => new THREE.Vector3(x, y, z); const bas = (f, n) => { const a = f.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b)); };
  const one = (s, F, N, palm, ax) => { const hr = B['hand' + s].userData; const q = new THREE.Quaternion().setFromRotationMatrix(bas(F, N).multiply(bas(hr.f, hr.palmar).invert())); const p = palm.clone().sub(hr.palm.clone().multiplyScalar(0.88).applyQuaternion(q)); return { p: p.toArray(), q, ax }; };
  const R = one('R', V(0, -0.61, -0.79), V(-1, 0, 0), V(0.015, 0.008, 0.495), { c: [0, -0.008, 0.45], d: [0, 0, 1] }); R.idx = 1;
  const L = one('L', V(1, 0.15, -0.3), V(-0.15, 1, 0), V(-0.004, -0.043, -0.06), { c: [0, -0.012, -0.06], d: [0, 0, 1] }); return { R, L }; }
// grasp closing: all three joints of a finger curl together; when a phalanx meets the gun surface (ray along its palm-side line,
// offset by the finger radius toward the grip axis) the joints up to it freeze and the rest keep curling, so each finger wraps the
// shape and stops on its surface. idx: keep the right index nearly straight (laid along the side of the receiver).
function graspFingers(B, s, gun, ax, idx) { const ms = []; gun.traverse((m) => { let v = true; for (let o = m; o; o = o.parent) v = v && o.visible; if (m.isMesh && v) ms.push(m); }); const hb = B['hand' + s]; const W = (o) => o.getWorldPosition(new THREE.Vector3());
  const A0 = gun.localToWorld(new THREE.Vector3(...ax.c)), AD = new THREE.Vector3(...ax.d).transformDirection(gun.matrixWorld); const toAx = (m) => { const q = A0.clone().addScaledVector(AD, m.clone().sub(A0).dot(AD)); return q.sub(m); };
  const out = {}, rep = {}; const MX = [[95, 100, 75], [60, 70, 80]];
  for (const f of ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']) { const k = f === 'thumb' ? 'thumb' : f.slice(2); const th = f === 'thumb'; const lim = f === 'f_index' && idx ? [12, 12, 10] : MX[th ? 1 : 0];
    const a = th ? [10, 0, 0] : [0, 0, 0], act = [true, true, true]; const pose = () => { const one = {}; one[k] = a.map((x) => [x, 0]); const fq = fingerPose(B, s, one); const mine = {}; for (const n in fq) { const nm = n.replace(/^DEF-/, '').replace(/\./g, ''); if (nm.startsWith(f)) { mine[n] = fq[n]; B[nm] && B[nm].quaternion.copy(fq[n]); } } hb.updateMatrixWorld(true); return mine; };
    const seg = (i) => { const P = [1, 2, 3].map((j) => W(B[f + '0' + j + s])); P.push(P[2].clone().add(P[2].clone().sub(P[1]).multiplyScalar(0.85))); const d = P[i + 1].clone().sub(P[i]); const L = d.length(); d.normalize(); const m = P[i].clone().add(P[i + 1]).multiplyScalar(0.5); const off = toAx(m); off.addScaledVector(d, -off.dot(d)); if (off.lengthSq() < 1e-10) return false; off.normalize().multiplyScalar(th ? 0.0105 : [0.0105, 0.0095, 0.008][i] ?? 0.008); /* finger + glove radius per phalanx */
      for (const o of [off, new THREE.Vector3()]) { _rc.set(P[i].clone().add(o), d); _rc.far = L; if (_rc.intersectObjects(ms, false).length) return true; } return false; };
    let touched = []; pose(); for (let it = 0; it < 60 && act.some((x) => x); it++) { const prev = a.slice(); for (let j = 0; j < 3; j++) if (act[j]) a[j] = Math.min(lim[j], a[j] + 3 * (j === 2 ? 0.8 : 1)); pose();
      for (let j = 2; j >= 0; j--) if (seg(j)) { for (let q = 0; q <= j; q++) if (act[q]) { a[q] = prev[q] + (a[q] - prev[q]) * 0.5; act[q] = false; } touched.push(j); break; }
      for (let j = 0; j < 3; j++) if (a[j] >= lim[j]) act[j] = false; }
    out[f] = pose(); rep[k] = { deg: a.map((x) => Math.round(x)), touch: [...new Set(touched)] }; }
  const fq = {}; for (const f in out) Object.assign(fq, out[f]); return { fq, rep }; }
// Shotgun finishing pass, on top of the grasp: (R) trigger discipline - the index root bone alone is turned (splay + lift at the
// knuckle) so the finger lies level along the receiver side above the trigger guard, parallel to the bore, then nudged in/out until
// its pad just meets the receiver; (L) opposing thumb - the thumb root is aimed up the left side of the pump, clear of it, and the
// two outer joints curl one at a time until each meets the pump, so the thumb wraps the far side of the pump against the fingers.
function shotgunDetail(B, s, gun, res) { const ms = []; gun.traverse((m) => { let v = true; for (let o = m; o; o = o.parent) v = v && o.visible; if (m.isMesh && v) ms.push(m); });
  const W = (o) => o.getWorldPosition(new THREE.Vector3()); const GL = (o) => gun.worldToLocal(W(o)); const G2W = (v) => gun.localToWorld(v.clone()); const hb = B['hand' + s];
  const aim = (b0, b1, tgtG) => { b0.updateMatrixWorld(true); const c = W(b1).sub(W(b0)).normalize(), d = G2W(tgtG).sub(W(b0)).normalize(); const qw = new THREE.Quaternion().setFromUnitVectors(c, d).multiply(b0.getWorldQuaternion(new THREE.Quaternion())); b0.quaternion.copy(b0.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw)); hb.updateMatrixWorld(true); };
  const hitG = (oG, dG, far) => { _rc.set(G2W(oG), dG.clone().transformDirection(gun.matrixWorld)); _rc.far = far; const h = _rc.intersectObjects(ms, false); return h.length ? h[0].distance : null; };
  const keep = (bs) => { for (const b of bs) res.fq[b.name] = b.quaternion.clone(); };
  if (s === 'R') { const b = [1, 2, 3].map((i) => B['f_index0' + i + 'R']); const k0 = GL(b[0]); const len = GL(b[1]).distanceTo(k0) + GL(b[2]).distanceTo(GL(b[1])) * 1.85;
    b[1].quaternion.copy(fingerQuat(b[1], 7, 0, 2, false)); b[2].quaternion.copy(fingerQuat(b[2], 6, 0, 3, false)); // relaxed: a slight bend at each outer joint
    const n0q = fingerQuat(b[0], 0, 0, 1, false); let ext = 0;
    const aimC = (tg) => { b[0].quaternion.copy(n0q); hb.updateMatrixWorld(true); const c = W(b[1]).sub(W(b[0])).normalize(), d = G2W(tg).sub(W(b[0])).normalize(); let qr = new THREE.Quaternion().setFromUnitVectors(c, d); const ang = c.angleTo(d), MX = THREE.MathUtils.degToRad(36); if (ang > MX) qr = new THREE.Quaternion().slerp(qr, MX / ang); ext = THREE.MathUtils.radToDeg(Math.min(ang, MX)); const qw = qr.multiply(b[0].getWorldQuaternion(new THREE.Quaternion())); b[0].quaternion.copy(b[0].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qw)); hb.updateMatrixWorld(true); }; // knuckle turn capped at 36 deg from neutral (real MCP range)
    let tx = 0.024, gap = 0; for (let it = 0; it < 8; it++) { aimC(new THREE.Vector3(tx, k0.y - 0.002, k0.z - len)); /* level with the knuckle: parallel to the bore */ // tip level with the receiver's lower side, just above the guard
      gap = 9; for (const t of [0.35, 0.6, 0.85, 1.0]) { const p = k0.clone().lerp(GL(b[2]), t); const d = hitG(new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(-1, 0, 0), 0.08); gap = Math.min(gap, d == null ? -0.004 : d - 0.0085); }
      if (Math.abs(gap - 0.0008) < 0.0006) break; tx -= gap - 0.0008; }
    keep(b); const e = GL(b[2]).sub(k0).normalize(); res.rep.index = { knuckleTurnDeg: +ext.toFixed(1), gapMM: +(gap * 1000).toFixed(1), boreAngleDeg: +THREE.MathUtils.radToDeg(Math.acos(Math.min(1, -e.z))).toFixed(1) }; }
  else { const b = [1, 2, 3].map((i) => B['thumb0' + i + 'L']); const r0 = GL(b[0]); const C = new THREE.Vector3(0, -0.012, r0.z), PR = 0.028, TR = 0.0105;
    b[1].quaternion.copy(fingerQuat(b[1], 0, 0, 2, true)); b[2].quaternion.copy(fingerQuat(b[2], 0, 0, 3, true));
    const L1 = GL(b[1]).distanceTo(r0); const ang = Math.atan2(-0.004 - C.y, -1) ; aim(b[0], b[1], new THREE.Vector3(C.x - (PR + TR + 0.003), -0.006, r0.z - 0.012).sub(r0).setLength(L1).add(r0)); // root up the left side, clear of the pump
    const seg = (i) => { const P = [GL(b[0]), GL(b[1]), GL(b[2])]; P.push(P[2].clone().add(P[2].clone().sub(P[1]).multiplyScalar(0.85))); for (let k = 1; k <= 3; k++) { const p = P[i].clone().lerp(P[i + 1], k / 3); if (Math.hypot(p.x - C.x, p.y - C.y) < PR + TR) return true; } return false; };
    const deg = [0, 0]; for (let j = 1; j <= 2; j++) { for (let a = 0; a <= 80; a += 3) { b[j].quaternion.copy(fingerQuat(b[j], a, 0, j + 1, true)); hb.updateMatrixWorld(true); if (seg(j)) { b[j].quaternion.copy(fingerQuat(b[j], Math.max(0, a - 2), 0, j + 1, true)); deg[j - 1] = a - 2; break; } deg[j - 1] = a; } hb.updateMatrixWorld(true); }
    keep(b); const t = GL(b[2]); res.rep.thumb = { flex23: deg, rootClearMM: +((Math.hypot(r0.x - C.x, r0.y - C.y) - PR - TR) * 1000).toFixed(1), joint3: t.toArray().map((x) => +x.toFixed(3)) }; } }
function drawPreview(dt) { if (!pv || ($('cust').classList.contains('hidden') && !pv.force)) return; const { r, cv, cam } = pv; const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.floor(w * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  pv.t += dt; pv.mixer.update(dt); pv.rig.rotation.y = pv.yaw ?? (pv.force ? 0 : (pv.userTurned ? 0 : Math.sin(pv.t * 0.4) * 0.6)); /* r26: yaw override also works while Customize is open */ /* pv.yaw: test/turntable override */ pv.rig.updateMatrixWorld(true);
  const g = pv.gun, B = pv.B, H = GRIPS[pv.gunKey]; if (g && H) { // low ready: stock under the right arm, muzzle down-left in front of the legs; the gun is parented to the body, the arms are solved onto it every frame
    if (pv.gunKey === 'shotgun' && pv.portArms) { // port arms: the long pump gun diagonal across the chest, right hand on the grip at the belt, left hand on the forend by the left shoulder, muzzle up-left
      if (!pv.portQ) { const d = new THREE.Vector3(0.49, 0.82, 0.27).normalize(); const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); let best = -9, bq = q0; for (let a = 0; a < 6.283; a += 0.05) { const q = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q); if (up.z > best) { best = up.z; bq = q; } } pv.portQ = bq; }
      g.quaternion.copy(pv.portQ); g.position.set(-0.1, 1.12, 0.22).sub(new THREE.Vector3(...H.R.p).applyQuaternion(g.quaternion)); } // right wrist low by the right hip, muzzle up past the left shoulder
    else { if (!pv.lowQ) { const d = new THREE.Vector3(0.75, -0.32, 0.58).normalize(); const q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); let best = -9; for (let a = 0; a < 6.283; a += 0.05) { const q = q0.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a)); const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q); const sc = up.y + 0.25 * up.z; if (sc > best) { best = sc; pv.lowQ = q; } } }
      g.quaternion.copy(pv.lowQ); g.position.set(-0.1, 1.22, 0.22).sub(new THREE.Vector3(...H.R.p).applyQuaternion(g.quaternion)); } // carbine low ready across the body: upright, right hand on the grip in front of the right chest, muzzle down-left
    if (pv.fitK !== pv.gunK) { pv.fitK = pv.gunK; pv.gunOff = new THREE.Vector3(); pv.HX = pv.gunKey === 'shotgun' ? shotgunGrip(B) : { R: gripForRig(H, 'R', B.handR), L: gripForRig(H, 'L', B.handL) }; { const tw = { carbine: { L: [0, 0.022, 0] } }[pv.gunKey] || {}; for (const k in tw) pv.HX[k].p = pv.HX[k].p.map((x, i) => x + tw[k][i]); } /* body-rig hands sit ~1 cm lower on these two grips than the first-person mesh (no glove inflation): nudge them up onto the gun */ const base = g.position.clone(); // once per gun: search a small offset so both wrists are comfortably inside arm reach AND no part of the gun is inside the carrier/body
      if (!pv.front) pv.front = frontProfile(pv.rig, B, pv.carrier); const FR = pv.front; const bb = new THREE.Box3().setFromObject(g); bb.applyMatrix4(g.matrixWorld.clone().invert());
      const arm = {}; for (const s of ['R', 'L']) { const ua = B['upper_arm' + s], fa = B['forearm' + s], hb = B['hand' + s]; const W = (o) => o.getWorldPosition(new THREE.Vector3()); arm[s] = { S: pv.rig.worldToLocal(W(ua)), L: W(ua).distanceTo(W(fa)) + W(fa).distanceTo(W(hb)) }; }
      const M = new THREE.Matrix4(), smp = []; for (let k = 0; k <= 14; k++) for (const dy of [bb.min.y, (bb.min.y + bb.max.y) / 2]) smp.push(new THREE.Vector3(0, dy, bb.min.z + (bb.max.z - bb.min.z) * k / 14)); const tgt = { R: new THREE.Vector3(...pv.HX.R.p), L: new THREE.Vector3(...pv.HX.L.p) };
      const qb = g.quaternion.clone(), pR = new THREE.Vector3(...pv.HX.R.p), Rw = pR.clone().applyQuaternion(qb).add(base), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
      const place = (o) => { g.quaternion.setFromAxisAngle(Y, o[4]).multiply(new THREE.Quaternion().setFromAxisAngle(X, o[3])).multiply(qb); g.position.copy(Rw).sub(pR.clone().applyQuaternion(g.quaternion)).add(new THREE.Vector3(o[0], o[1], o[2])); };
      const cost = (o) => { place(o); g.updateMatrix(); M.copy(g.matrix); let c = 0.6 * (o[0] * o[0] + o[1] * o[1] + o[2] * o[2]) + 0.08 * (o[3] * o[3] + o[4] * o[4]);
        for (const s of ['R', 'L']) { const d = tgt[s].clone().applyMatrix4(M).distanceTo(arm[s].S) - 0.95 * arm[s].L; if (d > 0) c += 400 * d * d; }
        for (const q0 of smp) { const q = q0.clone().applyMatrix4(M); const i = Math.round((q.y - 0.6) / 0.02); if (i < 0 || i >= FR.length || Math.abs(q.x) > 0.26) continue; const v = FR[i] + 0.015 - q.z; if (v > 0) c += 400 * v * v; } return c; };
      let best = [0, 0, 0, 0, 0], bc = cost(best); for (const st of [0.04, 0.02, 0.01, 0.005]) for (let rep = 0; rep < 12; rep++) { let moved = false; for (let ax = 0; ax < 5; ax++) for (const sg of [-1, 1]) { const o = best.slice(); o[ax] += sg * st * (ax > 2 ? 4 : 1); const c = cost(o); if (c < bc) { bc = c; best = o; moved = true; } } if (!moved) break; }
      place(best); pv.gunQ = g.quaternion.clone(); pv.gunP = g.position.clone(); pv.gunOff = best.map((x) => +x.toFixed(3)); pv.fitCost = bc; }
    g.quaternion.copy(pv.gunQ); g.position.copy(pv.gunP);
    g.updateMatrixWorld(true);
    const gq = g.getWorldQuaternion(_pv.q); const Wd = (a) => new THREE.Vector3(...a).applyQuaternion(gq); const Pp = (a) => g.localToWorld(new THREE.Vector3(...a)); const Rl = (a) => pv.rig.localToWorld(new THREE.Vector3(...a));
    // the first-person grip data (src/grips.js): wrist position + rotation in the gun frame and every finger joint, authored against these guns with sinking <= 2.7 mm
    for (const s of ['R', 'L']) { const hb = B['hand' + s], hg = H[s]; hb.scale.setScalar(0.88); /* the idle clip keys hand scale back to 1 */ const wq = gq.clone().multiply(pv.HX[s].q); twoBoneIK(B['upper_arm' + s], B['forearm' + s], hb, Pp(pv.HX[s].p), Rl([s === 'R' ? -0.5 : 0.5, 0.85, -0.25])); hb.quaternion.copy(hb.parent.getWorldQuaternion(_pv.q2).invert().multiply(wq)); pv.FQ = pv.FQ || {}; const fk = pv.gunK + s; if (!pv.FQ[fk] && pv.HX[s].ax) { hb.updateMatrixWorld(true); pv.FQ[fk] = graspFingers(B, s, g, pv.HX[s].ax, pv.HX[s].idx); shotgunDetail(B, s, g, pv.FQ[fk]); } if (!pv.FQ[fk]) { hb.updateMatrixWorld(true); const fg = s === 'R' ? Object.assign({}, hg.fing, { index: [[-12, 0], [3, 0], [3, 0]] }) : hg.fing; pv.FQ[fk] = fitFingers(B, s, fg, g, s === 'R'); } /* right index straight along the receiver above the trigger guard on both long guns */ const fq = pv.FQ[fk].fq; for (const n in fq) { const b = B[n.replace(/^DEF-/, '').replace(/\./g, '')]; if (b) b.quaternion.copy(fq[n]); } hb.updateMatrixWorld(true); pv.gap = pv.gap || {}; pv.gap[s] = +(hb.getWorldPosition(new THREE.Vector3()).distanceTo(Pp(pv.HX[s].p)) * 1000).toFixed(1); } }
  r.render(pv.s, cam);
  if (!pv.fb) { pv.fb = createPreviewFaceBlur(r); window.VCAM.pvBlur = pv.fb; }
  if (!pv.force || !$('cust').classList.contains('hidden')) pv.fb.afterRender(performance.now(), cam, B.head); /* r26: always-on face redaction on the Customize preview */ }
function openCust() { show('cust', true); custOpen = true; applyLook(); buildCust(); if (!pv) initPreview(); }
// swipe / drag to rotate the Customize operator
{ const el = $('pvArea'); let pid = null, lx = 0;
  el.addEventListener('pointerdown', (e) => { pid = e.pointerId; lx = e.clientX; try { el.setPointerCapture(pid); } catch (x) {} });
  el.addEventListener('pointermove', (e) => { if (pid !== e.pointerId || !pv) return; const dx = e.clientX - lx; lx = e.clientX; if (!pv.userTurned) { pv.yaw = pv.rig.rotation.y; pv.userTurned = true; } pv.yaw += dx * 0.012; });
  const end = (e) => { if (pid === e.pointerId) pid = null; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
function closeCust() { show('cust', false); custOpen = false; applyLook(); syncMenuOp(); if (Net.active) Net.updateLoadout(LO); }
$('bCust').onclick = () => openCust();
$('custDone').onclick = () => closeCust();
// ---------- boot ----------
(async () => {
  initInput(pause);
  await Promise.all([loadAssets(Q, (k) => { $('load').firstElementChild.style.width = (k * 100) + '%'; }), AU.load()]);
  $('loadMsg').textContent = sessionStorage.getItem('vcam.next') ? 'NEXT SHIFT READY — suspects repositioned' : (isTouch ? 'Landscape · headphones recommended' : 'Headphones recommended · bodycam footage may be disturbing');
  show('menuBtns', true); buildMenuStage(); $('menu').classList.remove('pre'); $('menu').classList.add('ready'); syncMenuLook(); window.VCAM.ready = true;
})();
// r23 menu: live 3D title background (Quik Stop forecourt + parked BearCat + the Customize operator), rendered by the main composer through the chosen look
let curLevelId = loadSavedLevel(), worldBuilt = false, builtLevelId = null, menuStage = null, menuOp = null, deploying = false;
function syncMenuLevel() {
  const lv = getLevel(curLevelId);
  if ($('mKick')) $('mKick').textContent = lv.kick;
  if ($('mCall')) $('mCall').textContent = lv.call;
  document.querySelectorAll('.lv').forEach((b) => b.classList.toggle('sel', b.dataset.lvl === lv.id));
}
syncMenuLevel();
document.querySelectorAll('.lv').forEach((b) => (b.onclick = () => {
  if (started || deploying) return;
  const id = b.dataset.lvl;
  if (id === curLevelId && worldBuilt) return;
  curLevelId = id; saveLevel(id); syncMenuLevel();
  if (window.VCAM.ready) buildWorld(id);
}));
function buildWorld(levelId = curLevelId) {
  const lv = getLevel(levelId);
  if (worldBuilt && builtLevelId === lv.id) return;
  if (worldBuilt) clearWorld([camera, menuStage, menuOp]);
  G.levelId = lv.id; builtLevelId = lv.id; worldBuilt = true;
  lv.build(Q); lv.spawnPeople();
}
function buildMenuStage() {
  buildWorld();
  const g = new THREE.Group(); g.position.set(-3, 0, 22.5); scene.add(g); const bc3 = buildBearCat(g, { low: Q === 'low' }); bc3.rotation.y = -Math.PI / 2;
  menuStage = g;
  if (!pv) initPreview();
  pv.force = true; drawPreview(0); pv.force = false; // pose the idle + low-ready arms once, then snapshot the rig
  syncMenuOp(true);
}
let menuOpKey = '';
function syncMenuOp(force) { if (!pv || started) return; const key = JSON.stringify(LO); if (!force && key === menuOpKey && menuOp) return; menuOpKey = key;
  paintPreview(); pv.force = true; drawPreview(0); pv.force = false;
  if (menuOp) scene.remove(menuOp); menuOp = SkeletonUtils.clone(pv.rig); menuOp.traverse((m) => { if (m.isMesh) m.frustumCulled = false; }); G.menuOpHead = bonesOf(menuOp).head || null; /* r26 face redaction target */ scene.add(menuOp); placeMenuOp(); }
function placeMenuOp() { if (!menuOp) return; const narrow = innerWidth / innerHeight < 1.9; menuOp.position.set(narrow ? -0.1 : -0.55, 0, narrow ? 21.8 : 21.55); menuOp.rotation.y = 1.8; /* profile facing the store, clear of the bench */ }
addEventListener('resize', placeMenuOp);
function menuCamera(t) {
  camera.rotation.order = 'YXZ'; const d = Math.sin(t * 0.23) * 0.012;
  camera.position.set(0.8 + Math.sin(t * 0.17) * 0.05, 1.62 + Math.sin(t * 0.31) * 0.006, 23.4); camera.rotation.set(-0.04, 0.12 + d, 0);
}
function clearMenuStage() { if (menuStage) { scene.remove(menuStage); menuStage = null; } if (menuOp) { scene.remove(menuOp); menuOp = null; } G.menuOpHead = null; }
function beepOn() { const ctx = AU.ctx; if (!ctx || ctx.state !== 'running') return; const t0 = ctx.currentTime;
  for (const dt of [0, 0.11]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 2350; g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.05, t0 + dt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.045); o.connect(g); g.connect(AU.master); o.start(t0 + dt); o.stop(t0 + dt + 0.05); } }
function deploy() {
  if (started || deploying || !window.VCAM.ready) return; deploying = true; AU.resume(); beepOn();
  const fx = $('bootFx'); fx.classList.remove('on', 'go'); void fx.offsetWidth; fx.classList.add('on');
  // Paint the black power-off frame first; start() builds the level synchronously and can stall the main thread for seconds,
  // which would otherwise swallow the whole beat before a single frame is drawn.
  let ran = false;
  const runStart = () => {
    if (ran) return; ran = true;
    show('cust', false); show('settings', false); show('controls', false); show('coop', false); custOpen = false; applyLook(); start();
    fx.classList.add('go'); // REC blink + fade runs from here, after the level is built
    setTimeout(() => { fx.classList.remove('on', 'go'); deploying = false; }, 440);
  };
  requestAnimationFrame(() => requestAnimationFrame(runStart));
  setTimeout(runStart, 180);
}
$('bPlay').onclick = () => deploy();
$('custDeploy').onclick = () => { saveL(); deploy(); };
$('bCtrl').onclick = () => show('controls', true); $('cBack').onclick = () => show('controls', false);
addEventListener('keydown', (e) => { if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return; if (started || $('menu').classList.contains('hidden')) return;
  if (!$('settings').classList.contains('hidden')) { show('settings', false); return; } if (!$('controls').classList.contains('hidden')) { show('controls', false); return; }
  deploy(); });
setInterval(() => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); const el = $('mClock'); if (el && !started) el.textContent = 'STANDBY · ' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); }, 500);
function start() {
  if (started) return; started = true; AU.resume(); clearMenuStage();
  if (Net.active && Net._deploySeed) { resetRng(Net._deploySeed); clearWorld([camera, menuStage, menuOp]); worldBuilt = false; builtLevelId = null; }
  buildWorld(curLevelId); show('menu', false); show('coop', false); show('hud', false); $('hud').classList.remove('hidden');
  G.stats = { shots: 0, hits: 0, arrested: 0, neutralized: 0, rescued: 0, hostageHit: 0, roeViol: 0, t0: performance.now() };
  const lv = getLevel(curLevelId);
  const spawns = lv.spawns || [lv.spawn];
  const sp = Net.active ? spawns[(Net.mySlot || 0) % spawns.length] : lv.spawn;
  G.isCoop = !!Net.active;
  G.isCoopClient = !!(Net.active && !Net.isHost);
  G.onPlayerShoot = Net.active ? (ev) => Net.sendShoot(ev) : null;
  G.onFriendlyFireHit = Net.active ? (tm, dmg, part, pt, orig) => {
    UI.warn('CHECK FIRE — ' + (tm.callsign || 'SQUADMATE'), 'red', 1.8);
    Net.sendFriendlyFire({
      targetId: tm.id, dmg, part,
      hx: +pt.x.toFixed(2), hy: +pt.y.toFixed(2), hz: +pt.z.toFixed(2),
      sx: +orig.x.toFixed(2), sy: +orig.y.toFixed(2), sz: +orig.z.toFixed(2),
      shooterName: Net.myCallsign,
    });
  } : null;
  P = new Player(sp[0], sp[1], sp[2]); G.player = P; P.hitsTaken = 0; P.hp = 20; G.lastShotAt = -99; G.lastHitTime = -99;
  if (Net.active) {
    Net.inGame = true;
    CoopAvatars.syncRoster(Net.roster, Net.myId, spawns);
  } else {
    CoopAvatars.clear();
  }
  W = new Arsenal(LO); G.arsenal = W; G.fpbody = new FPBody(LO); G.brim = helmetBrim(G.vmScene, COLORS[LO.helmet][1]);
  const noIntro = new URLSearchParams(location.search).has('nointro'); if (!noIntro) { IN.mash = 0; const it = new Intro(); G.camBootPending = true; applyLook(); it.onDone = () => { IN.mash = 0; G.camBootPending = false; G.bootFx = 0.0001; applyLook(); }; }
  for (const [n, p, v] of G.soundSpots) AU.loop(n, p, v); for (const [p, f, v] of G.humSpots) AU.hum(p, f, v); AU.ambience();
  G.playing = true; lock(); sessionStorage.removeItem('vcam.next');
  if (noIntro) setTimeout(() => { AU.play('mc_squelch', { vol: 0.5, offset: 0, dur: 0.5 }); const l = lv.dispatch; UI.sub('DISPATCH: "' + l + '"', 9); AU.speak(l, { rate: 1.12, pitch: 0.85 }); const st = AU.loop('mc_static', null, 0.05); setTimeout(() => { if (st) st.gain.value = 0; AU.play('radio_end', { vol: 0.4 }); }, 9000); }, 900);
}

// ---------- interaction ----------
let useHeld = false, holdK = 0, yellCd = 0, endT = 0;
const frustum = new THREE.Frustum(), pmx = new THREE.Matrix4();
function nearestPerson() { let best = null, bd = 1.7; const f = P.forward().setY(0).normalize(); for (const p of G.people) { if (p.dead) continue; const ok = p.kind === 'hostage' ? !p.secured : (p.surrendered && !p.cuffed); if (!ok) continue; const to = new THREE.Vector3().subVectors(p.pos, P.pos).setY(0); const d = to.length(); if (d < bd && f.dot(to.normalize()) > 0.2) { bd = d; best = p; } } return best; }
function nearestDoor(r = 1.9) { let best = null, bd = r; const f = P.forward().setY(0).normalize(); for (const d of G.doors) { const to = new THREE.Vector3(d.cx - P.pos.x, 0, d.cz - P.pos.z); const dist = to.length(); if (dist < bd && (dist < 0.8 || f.dot(to.normalize()) > 0.35)) { bd = dist; best = d; } } return best; }
function interact(dt) {
  for (const k of IN.press) { if (k === 'use') useHeld = true; if (k === 'useUp') useHeld = false; }
  const pressed = IN.press; const per = nearestPerson(); const door = nearestDoor();
  if (pressed.has('reload')) W.reload(P); if (pressed.has('w1')) W.select(0); if (pressed.has('w2')) W.select(1); if (pressed.has('swap')) W.swap(); if (pressed.has('inspect')) W.inspect();
  yellCd -= dt; if (pressed.has('yell') && yellCd <= 0) { yellCd = 1.6; const l = ['POLICE! DROP THE WEAPON!', 'POLICE! GET ON THE GROUND! NOW!', 'DROP IT! HANDS WHERE I CAN SEE THEM!'][G.yells = ((G.yells || 0) + 1) % 3]; UI.sub('YOU: "' + l + '"', 2); AU.speak(l, { rate: 1.25, pitch: 0.75, vol: 1 }); if (G.isCoopClient) Net.sendAction({ kind: 'shout', px: +P.pos.x.toFixed(2), pz: +P.pos.z.toFixed(2) }); else for (const p of G.people) if (p.kind === 'robber') p.yelled(P); }
  if (pressed.has('breach')) { const d = nearestDoor(1.8); if (d) { const di = G.doors.indexOf(d); if (G.isCoopClient && di >= 0) Net.sendAction({ kind: 'breach', targetIdx: di, px: +P.pos.x.toFixed(2), pz: +P.pos.z.toFixed(2) }); const r = d.kick(P); UI.warn(r === 'HOLDS' ? 'DOOR HOLDS — KICK AGAIN' : r === 'ALREADY OPEN' ? 'ALREADY OPEN' : 'BREACH! ' + d.name, 'amber', 1.2); } }
  if (per) { UI.prompt(per.kind === 'hostage' ? 'HOLD <kbd>F</kbd> SECURE HOSTAGE' : 'HOLD <kbd>F</kbd> CUFF SUSPECT'); if (useHeld) { holdK += dt / 0.9; UI.progress(holdK, per.kind === 'hostage' ? 'SECURING...' : 'CUFFING...'); if (holdK >= 1) { holdK = 0; useHeld = false; const pi = G.people.indexOf(per); if (G.isCoopClient && pi >= 0) { Net.sendAction({ kind: per.kind === 'hostage' ? 'secure' : 'cuff', targetIdx: pi, px: +P.pos.x.toFixed(2), pz: +P.pos.z.toFixed(2) }); } else { per.kind === 'hostage' ? per.secure() : per.cuff(); } UI.progress(0); UI.warn(per.kind === 'hostage' ? 'HOSTAGE SECURED' : 'SUSPECT IN CUSTODY', 'green', 1.6); } } else { holdK = 0; UI.progress(0); } }
  else { holdK = 0; UI.progress(0);
    if (door) { const dg = Math.abs(door.a) * 57.3; const st = door.locked ? 'LOCKED · <kbd>B</kbd> BREACH' : dg < 8 ? '<kbd>F</kbd> PEEK · <kbd>B</kbd> BREACH' : dg < 50 ? '<kbd>F</kbd> OPEN · <kbd>B</kbd> BREACH' : '<kbd>F</kbd> CLOSE'; UI.prompt(door.name + '<br>' + (isTouch ? st.replace(/<kbd>F<\/kbd>/, 'PEEK btn:').replace(/<kbd>B<\/kbd>/, '') : st));
      if (pressed.has('use')) { useHeld = false; const di = G.doors.indexOf(door); if (G.isCoopClient && di >= 0) Net.sendAction({ kind: 'door', targetIdx: di, px: +P.pos.x.toFixed(2), pz: +P.pos.z.toFixed(2) }); const r = dg < 8 ? door.peek(P) : dg < 50 ? door.open(P) : door.close(); if (r === 'LOCKED') UI.warn('LOCKED — BREACH IT', 'amber', 1.2); } }
    else UI.prompt(''); }
  IN.press.clear();
}
function events() {
  for (const e of G.events) { for (const p of G.people) { if (p.kind !== 'robber' || p.dead || p.surrendered) continue; const d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
    const clear = losClear(p.headPos(), new THREE.Vector3(e.x, 1.4, e.z)); const muff = clear ? 1 : 0.55; // walls muffle, they don't silence
    if (e.type === 'gunshot' && e.player && d < 25 * muff) { p.hear(P.pos, p.alert ? 1 : 0.6, P); }
    else if (e.type === 'gunshot' && e.player && d < 25) { p.hear(P.pos, 0.3, P); }
    if (e.type === 'step' && d < e.loud * muff) { p.hear(P.pos, 0.25, P); }
    if (e.type === 'noise' && d < e.loud * muff) { p.hear(new THREE.Vector3(e.x, 0, e.z), 0.6, P); }
    if (e.type === 'breach' && d < 4.5) { const n = e.door.normal(); const side = Math.sign((p.pos.x - e.x) * n.x + (p.pos.z - e.z) * n.z); if (side === e.far) { p.stun = 1.5; p.react = 0; p.hitT = 0.5; p.play('Hit_Chest', { once: true, fade: 0.05 }); } p.alert = true; p.aware = 1; p.lastKnown = P.pos.clone(); } } }
  G.events.length = 0;
}
function spotHud() { if (G.struggle) { UI.spot(null); return; } let r = null, s = null, h = null; for (const p of G.people) { if (!p.spotted || p.dead) continue; if (p.kind === 'robber') { if (p.cuffed) continue; if (p.surrendered) s = p; else r = p; } else if (!p.secured) h = p; else h = h || p; }
  if (r) UI.spot('⚠ ARMED SUSPECT', 'red'); else if (s) UI.spot('▲ SUSPECT COMPLIANT — CUFF (F)', 'amber'); else if (h) UI.spot(h.secured ? '● HOSTAGE SECURED' : '● HOSTAGE — HOLD FIRE', 'green'); else UI.spot(null); }
function checkEnd(dt) { if (G.ending) return; const rob = G.people.filter((p) => p.kind === 'robber'); const done = rob.every((p) => p.dead || p.cuffed);
  if (P.dead) { G.ending = true; setTimeout(() => debrief(false), 2200); UI.warn('OFFICER DOWN', 'red', 3); G.staticBurst = 2; return; }
  if (done) { endT += dt; if (endT > 1.2) { G.ending = true; UI.sub('YOU: "Dispatch, SF-04. Code 4, scene secure. Send EMS."', 4); AU.speak('Dispatch, S F zero four. Code four, scene secure. Send E M S.', { rate: 1.1, pitch: 0.8 }); setTimeout(() => debrief(true), 3500); } } }
function debrief(win) {
  G.playing = false; if (document.pointerLockElement) document.exitPointerLock(); const S = G.stats; const t = (performance.now() - S.t0) / 1000; const rob = G.people.filter((p) => p.kind === 'robber'); const hos = G.people.filter((p) => p.kind === 'hostage');
  let score = 100 - S.roeViol * 25 - S.hostageHit * 30 - hos.filter((h) => h.dead).length * 20 + S.arrested * 5 - (win ? 0 : 40); const roe = score >= 100 ? 'S — BY THE BOOK' : score >= 85 ? 'A — CLEAN' : score >= 70 ? 'B — ACCEPTABLE' : score >= 50 ? 'C — UNDER REVIEW' : 'F — SUSPENDED';
  const lv = getLevel(curLevelId);
  $('dTitle').textContent = win ? 'CODE 4 · SCENE SECURE' : (P.stabbed ? 'OFFICER DOWN · STABBED' : 'OFFICER DOWN');
  if ($('caseCode')) $('caseCode').textContent = lv.code;
  if ($('caseLoc')) $('caseLoc').textContent = lv.name;
  $('caseNo').textContent = String(seed % 100000).padStart(5, '0');
  const row = (a, b) => '<div>' + a + '<span class="g">' + b + '</span></div>';
  $('dStats').innerHTML = row('Suspects arrested', S.arrested + ' / ' + rob.length) + row('Suspects neutralized', S.neutralized) + row('Hostages rescued', S.rescued + ' / ' + hos.length) + row('Hostages harmed', S.hostageHit) + row('ROE violations', S.roeViol) + row('Shots fired / hits', S.shots + ' / ' + S.hits) + row('Hits taken', P.hitsTaken + ' (' + P.hp + '/20 HP)') + row('XP this shift', '+' + (S.xp || 0)) + row('Total XP', (+localStorage.getItem('vcam.xp') || 0)) + row('Time', Math.floor(t / 60) + 'm ' + String(Math.floor(t % 60)).padStart(2, '0') + 's') + row('<b>ROE RATING</b>', roe);
  show('debrief', true); show('hud', false); window.VCAM.debriefShown = true;
}
$('dReplay').onclick = () => { sessionStorage.setItem('vcam.next', '1'); location.reload(); };
$('dNext').onclick = () => { saveLevel(nextLevelId(curLevelId)); sessionStorage.setItem('vcam.seed', String((seed * 7919 + 13) % 1e9)); sessionStorage.setItem('vcam.next', '1'); location.reload(); };
$('dMenu').onclick = () => { sessionStorage.removeItem('vcam.seed'); location.reload(); };
// Low ready: with a compliant suspect (surrendered/cuffed robber, kneeling hostage) in front of you and close, the weapon drops out of their face
// instead of covering them: muzzle down, gun lowered (G.lowK is read in weapons.js). Fire / ADS / reload / sprint raises it again in ~0.1 s; a fake surrender looks the same.
G.lowK = 0;
function lowReady(dt) {
  let want = 0;
  if (!G.struggle && !P.dead && !P.sprinting && !IN.ads && !IN.fire && !IN.firePress && W.reloadT <= 0) {
    const eye = G.camera.getWorldPosition(new THREE.Vector3()), f = G.camera.getWorldDirection(new THREE.Vector3());
    for (const p of G.people) { if (p.dead) continue; const comp = p.kind === 'robber' ? (p.surrendered || p.cuffed) : (p.pose === 'kneel' || p.pose === 'handsup' || p.secured); if (!comp) continue; // a fake surrender looks identical: no tell
      const c = p.chestPos(new THREE.Vector3()); const to = c.sub(eye); const d = to.length(); if (d > 4.8) continue; to.normalize(); if (f.dot(to) < 0.8) continue; want = 1; break; }
  }
  G.lowK += (want - G.lowK) * Math.min(1, dt * (want ? 4 : 9)); if (G.lowK < 0.01) G.lowK = 0;
}
function struggle(dt) {
  const S = G.struggle, r = S.r; if (!S.started) { S.started = true; IN.mash = 0; S.vocT = 0.1; S.pVocT = 0.5; S.mashVis = 0; S.decay = 0; }
  let n = IN.mash || 0; IN.mash = 0; IN.press.clear();
  // progress drains slowly: you have to keep fighting, not tap once in a while
  S.decay = (S.decay || 0) + dt * 0.9; if (S.decay >= 1 && S.n > 0) { S.decay -= 1; S.n = Math.max(0, S.n - 1); }
  S.n += n; S.t -= dt; S.mashVis = Math.max(0, (S.mashVis || 0) - dt * 3) + n;
  const el = $('struggle'); el.classList.add('show'); el.querySelector('i').style.width = Math.min(100, S.n / S.need * 100) + '%'; el.querySelector('b').textContent = Math.max(0, S.t).toFixed(1);
  const mb = $('bMash'); if (mb) mb.classList.toggle('hit', n > 0);
  // camera locked on the attacker, jolting with the struggle
  if (S.age === undefined) { S.age = 0; S.y0 = P.yaw; S.p0 = P.pitch; } S.age += dt;
  const face = r.B && r.B.head ? r.B.head.getWorldPosition(new THREE.Vector3()) : r.headPos(); if (r.B && r.B.head) face.y -= 0.09;
  const to = face.sub(camera.position); const ty = Math.atan2(-to.x, -to.z), tp = Math.atan2(to.y, Math.hypot(to.x, to.z));
  let dy = ty - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (S.age < 0.25) { // smooth blend from where you were looking onto his face within ~0.25 s
    const u = S.age / 0.25, e = u * u * (3 - 2 * u); let d0 = ty - S.y0; d0 = Math.atan2(Math.sin(d0), Math.cos(d0));
    P.yaw = S.y0 + d0 * e; P.pitch = S.p0 + (tp - S.p0) * e; S.blended = e;
  } else { P.yaw += dy * Math.min(1, dt * 10); P.pitch += (tp - P.pitch) * Math.min(1, dt * 10); }
  G.shake = Math.max(G.shake, 0.3 + Math.min(0.9, S.mashVis * 0.3)); P.update(dt, { mx: 0, my: 0, lookX: 0, lookY: 0, press: new Set() }, 0);
  P.pitch += Math.sin(G.time * 29) * 0.0014 * (1 + S.mashVis * 0.7); P.yaw += Math.sin(G.time * 23) * 0.0010 * S.mashVis;
  if (P.spot) { if (r._fl0 === undefined) r._fl0 = [P.flash, P.spot.distance, P.spot.decay]; P.spot.intensity = P.flash ? 4 : 0; P.spot.distance = 6; P.spot.decay = 1.2; } // close-range flashlight would blow him out to white
  G.vmScene.visible = false; // gun is trapped between you: hands are fighting the knife arm
  // sounds: scuffle, the robber's strained yelling, your own panicked grunts/breathing
  if (n) { AU.play('fd_barge1', { vol: 0.35, rate: 1.2 + Math.random() * 0.5 }); if (Math.random() < 0.45) AU.effort('player'); }
  S.vocT -= dt; if (S.vocT <= 0) { S.vocT = 0.7 + Math.random() * 0.8; AU.effort('robber', r.headPos().toArray()); }
  S.pVocT -= dt; if (S.pVocT <= 0) { S.pVocT = 0.9 + Math.random() * 0.9; AU.effort('player'); AU.play('fd_breath_m', { vol: 0.7, rate: 1.5 }); }
  if (S.n >= S.need) { G.struggle = null; el.classList.remove('show'); if (r._fl0 && P.spot) { P.spot.distance = r._fl0[1]; P.spot.decay = r._fl0[2]; r._fl0 = undefined; } if (r.gun) r.gun.visible = true; G.vmScene.visible = true; r.neckSnap(P); { const aw = new THREE.Vector3().subVectors(r.root.position, camera.position).setY(0); if (aw.lengthSq() > 1e-6) { r.pos.addScaledVector(aw.normalize(), 0.75); r.root.position.copy(r.pos); r.root.updateMatrixWorld(true); /* r20b: move pos, root is re-copied from pos every frame */ } } UI.warn('KNIFE STRIPPED — CQC TAKEDOWN', 'green', 2); }
  else if (S.t <= 0) { G.struggle = null; el.classList.remove('show'); if (r._fl0 && P.spot) { P.spot.distance = r._fl0[1]; P.spot.decay = r._fl0[2]; r._fl0 = undefined; } if (r.gun) r.gun.visible = true; G.vmScene.visible = true; AU.play('fd_splinter1', { vol: 0.8, rate: 1.6, dur: 0.4 }); P.hp = 0; P.dead = true; P.stabbed = true; UI.hit(); G.staticBurst = 2; }
}
// r20 knife grab: the operator's own arms come up to catch and brace the attacker's knife wrist/forearm.
// vmScene stays visible during the struggle but the weapon is stowed (hidden), so only the two viewmodel arms show.
const GUARD_OFF = new THREE.Vector3(0, -0.04, 0.01); // shoulders below/behind the lens so forearms reach straight up-forward into the wrists
function guardArms(dt) {
  const S = G.struggle, W = G.arsenal; if (!W || !W.arms) return;
  if (!S) { if (G.guardOn) { G.guardOn = false; W.arms.guardEnd(); if (G.brim) G.brim.visible = true; W.root.visible = true; if (!P.dead && G.playing) W.update(0, P, IN); } return; }
  const r = S.r; if (!r || !r.B || !r.B.hand_r) return;
  G.guardOn = true; G.vmScene.visible = true; W.root.visible = false; if (G.brim) G.brim.visible = false;
  const cam = G.camera; cam.updateMatrixWorld(true); const inv = cam.matrixWorld.clone().invert();
  const k = Math.tan(THREE.MathUtils.degToRad(G.vmCam.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const CV = (o) => { const v = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv); v.x *= k; v.y *= k; return v; };
  const t = G.time; S.gage = (S.gage || 0) + dt;
  const mv = Math.min(1.5, S.mashVis || 0), fight = Math.min(1, mv / 1.2);
  const reach = Math.min(1, S.gage / 0.25); const re = reach * reach * (3 - 2 * reach);
  const hw = CV(r.B.hand_r), ew = CV(r.B.lowerarm_r);
  let fa = hw.clone().sub(ew); if (fa.lengthSq() < 1e-6) fa.set(1, 0, 0); fa.normalize(); // elbow -> wrist
  const fl = hw.distanceTo(ew);
  // Right hand clamps his knife wrist right behind the fist; left hand grips his forearm lower down so both hands read cleanly separated.
  const wrist = hw.clone().addScaledVector(fa, -0.02 * fl);
  const fore = hw.clone().addScaledVector(fa, -0.58 * fl);
  const strain = Math.sin(t * 29) * 0.0005 * (1 + mv * 0.6); // crisp isometric micro-strain, no sloppy wobble
  const press = 0.020 - 0.006 * fight; // stay locked on the near (lens) side of his wrist/forearm as poseGrab drives his arm back
  let Rp = wrist.clone().add(new THREE.Vector3(0.002, 0.010 + strain, press));
  let Lp = fore.clone().add(new THREE.Vector3(-0.002, 0.004 - strain, press));
  const R0 = new THREE.Vector3(0.14, -0.26, -0.18), L0 = new THREE.Vector3(-0.14, -0.26, -0.18);
  Rp = R0.clone().lerp(Rp, re); Lp = L0.clone().lerp(Lp, re);
  // Fingers curl up and forward over his wrist/forearm; backs of gloved hands face the camera, palms ALWAYS face forward into his arm.
  const Rf = new THREE.Vector3(-0.16, 0.90, -0.40).normalize();
  const Lf = new THREE.Vector3(0.20, 0.88, -0.42).normalize();
  const orthoN = (want, fDir) => want.clone().addScaledVector(fDir, -want.dot(fDir)).normalize();
  const Rn = orthoN(new THREE.Vector3(-0.08, -0.25, -1).normalize(), Rf);
  const Ln = orthoN(new THREE.Vector3(0.08, -0.25, -1).normalize(), Lf);
  // palmar = (f x t) * (R ? -1 : 1)  =>  for f x t = -Rn use t = f x Rn; for f x t = +Ln use t = Ln x f
  const Rt = new THREE.Vector3().crossVectors(Rf, Rn).normalize();
  const Lt = new THREE.Vector3().crossVectors(Ln, Lf).normalize();
  const grip = { index: [1.05, 1.35, 0.85], middle: [1.1, 1.4, 0.9], ring: [1.15, 1.45, 0.9], pinky: [1.2, 1.45, 0.9], thumb: [0.65, 0.75, 0.45] };
  const arms = W.arms;
  arms.guard({ off: GUARD_OFF, s: 0.65, k,
    R: { palm: Rp, f: Rf, t: Rt, pole: new THREE.Vector3(0.45, -1.0, 0.15), curl: grip },
    L: { palm: Lp, f: Lf, t: Lt, pole: new THREE.Vector3(-0.45, -1.0, 0.15), curl: grip },
  });
}
// ---------- loop ----------
let last = performance.now(), fpsA = 60;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; fpsA += (1 / Math.max(dt, 1e-3) - fpsA) * 0.05; G.fps = fpsA;
  drawPreview(dt);
  if (!started) { if (menuStage) { menuCamera(now / 1000); if (custOpen && pv) { /* r26: drawPreview() above already rendered the preview + face redaction; re-rendering here painted over the blur */ } else { bc.uniforms.uTime.value = now / 1000; bwLook.update(now / 1000); faceBlur.update(now); composer.render(); } } return; }
  if (G.playing || G.ending) {
    G.time += dt; pollKeys();
    if (G.struggle && !P.dead) struggle(dt); else if (G.intro) { if (IN.mash > 0) { IN.mash = 0; G.intro.skip(); } else G.intro.update(dt); } else if (!P.dead && G.playing) { P.update(dt, IN, W.ads); G.fpbody.update(P, dt); lowReady(dt); W.update(dt, P, IN); W.tryFire(IN.fire, IN.firePress, P); interact(dt); } IN.firePress = false;
    camera.updateMatrixWorld(); pmx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pmx);
    events(); for (const p of G.people) { p.update(dt, P); p.updVis(dt, camera, frustum); } spotHud(); tracker.update(dt, camera);
    guardArms(dt); for (const d of G.doors) d.update(dt); fx.update(dt); if (G.updateBackCull) G.updateBackCull();
    if (Net.active && Net.inGame) {
      CoopAvatars.update(dt, camera, P);
      Net.sendPlayerState({
        x: +P.pos.x.toFixed(3), y: +P.pos.y.toFixed(3), z: +P.pos.z.toFixed(3),
        yaw: +P.yaw.toFixed(3), pitch: +P.pitch.toFixed(3), lean: +P.lean.toFixed(3),
        crouch: +P.crouch.toFixed(3), hp: Math.round(P.hp), maxHp: 20, dead: !!P.dead,
        weapon: W.cur, ads: W.ads > 0.45, flash: !!P.flash, moving: !!P.moving,
        speed: P.sprinting ? 4.2 : P.moving ? (P.crouching ? 1.35 : 2.6) : 0,
      }, now);
      if (Net.isHost) {
        const rob = G.people.filter((p) => p.kind === 'robber');
        const hos = G.people.filter((p) => p.kind === 'hostage');
        const cleared = rob.length > 0 && rob.every((p) => p.dead || p.cuffed) && hos.every((p) => p.dead || p.secured);
        Net.sendWorldSnapshot({
          people: G.people.map((p, i) => ({
            i, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(2),
            state: p.state || '', hp: Math.round(p.hp), dead: p.dead ? 1 : 0,
            surrendered: p.surrendered ? 1 : 0, cuffed: p.cuffed ? 1 : 0,
            secured: p.secured ? 1 : 0, pose: p.pose || '',
            kneelK: +(p.kneelK || 0).toFixed(2), cuffK: +(p.cuffK || 0).toFixed(2), alert: p.alert ? 1 : 0,
          })),
          doors: G.doors.map((d, i) => ({
            i, a: +d.a.toFixed(3), target: +d.target.toFixed(3), state: d.state,
            locked: d.locked ? 1 : 0, broken: d.broken ? 1 : 0,
          })),
          mission: { phase: G.playing ? 'play' : 'end', levelId: curLevelId, elapsed: +G.time.toFixed(1), cleared, failed: !!P.dead },
        }, now);
      }
    }
    for (const f of G.flick) { f.t -= dt; if (f.t <= 0) { f.off = Math.random() < f.f; f.t = f.off ? 0.03 + Math.random() * 0.12 : 0.2 + Math.random() * 3; if (f.off && Math.random() < 0.5) AU.play('buzz', { pos: f.l.position.toArray(), vol: 0.15, offset: 0.2, dur: 0.15 }); } f.l.intensity = f.off ? f.l.userData.base * 0.08 : f.l.userData.base; }
    if (G.tubes) { G.tubes[2].material.color.setScalar(G.flick[0] && G.flick[0].off ? 0.1 : 1); }
    const ph = Math.floor(G.time * 3.2) % 2; if (G.police) { if (G.police.length > 1) { G.police[0].intensity = ph ? 26 : 0; G.police[1].intensity = ph ? 0 : 26; } else { G.police[0].color.setHex(ph ? 0xff1020 : 0x1040ff); G.police[0].intensity = 22; } }
    if (G.lightbar) { G.lightbar.red.color.setHex(ph ? 0xff2020 : 0x300000); G.lightbar.blue.color.setHex(ph ? 0x000030 : 0x2040ff); }
    if (G.openSign) G.openSign.opacity = Math.random() < 0.02 ? 0.2 : 1; if (G.monitor) G.monitor.color.setScalar(0.75 + Math.random() * 0.25);
    vmCam.position.set(0, 0, 0); vmCam.quaternion.identity(); vmCam.rotation.z = 0; if (G.vmDebug) { vmCam.position.set(...G.vmDebug.p); vmCam.lookAt(new THREE.Vector3(...G.vmDebug.t)); } vmAmb.intensity = 0.06 + (P.flash ? 0.1 : 0) + 0.25 * Math.max(0, ...[0].concat(G.lit.map((s) => (s.on() ? Math.max(0, 1 - Math.hypot(P.pos.x - s.x, P.pos.z - s.z) / s.r) : 0)))); vmBeam.intensity = P.flash ? 0.05 : 0;
    document.body.classList.toggle('struggling', !!G.struggle); UI.update(dt, P, W); AU.listener(camera); checkEnd(dt);
    G.staticBurst = Math.max(0, (G.staticBurst || 0) - dt); bc.uniforms.uStatic.value = Math.min(1, G.staticBurst * 1.5) + (P.hp <= 6 ? 0.12 : 0);
  }
  if (started) updateWorldLife(dt);
  if (G.bootFx) { G.bootFx += dt; if (G.bootFx > 0.32) G.bootFx = 0; } bc.uniforms.uBoot.value = G.bootFx ? Math.min(1, G.bootFx / 0.32) : 0;
  bc.uniforms.uTime.value = now / 1000; bwLook.update(now / 1000); faceBlur.update(now); composer.render();
}
requestAnimationFrame(frame);
// ---------- debug/test API ----------
// ---------- r25 co-op lobby & networking ----------
let coopMode = 'join';
const callsignInput = $('coopCallsign');
if (callsignInput) {
  callsignInput.value = defaultCallsign();
  const syncTag = (norm) => {
    const raw = callsignInput.value;
    const clean = saveCallsign(raw);
    if (norm) callsignInput.value = clean;
    if (Net.active) Net.updateLoadout(LO, clean);
  };
  callsignInput.addEventListener('input', () => syncTag(false));
  callsignInput.addEventListener('change', () => syncTag(true));
}

function setCoopStatus(text, kind = '') {
  const el = $('coopStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'coopStatus' + (kind ? ' ' + kind : '');
}

function syncCoopLevels() {
  document.querySelectorAll('#coopLvls .clv').forEach((b) => {
    b.classList.toggle('sel', b.dataset.lvl === curLevelId);
  });
}

function renderCoopRoster() {
  const el = $('coopRoster');
  const cnt = $('coopCount');
  if (!el) return;
  const list = Net.roster || [];
  if (cnt) cnt.textContent = list.length + '/4';
  const hexOf = (map, k, fallback) => {
    const v = map && map[k];
    const n = Array.isArray(v) ? v[1] : (typeof v === 'number' ? v : fallback);
    return '#' + (n >>> 0).toString(16).padStart(6, '0');
  };
  let html = '';
  for (let i = 0; i < 4; i++) {
    const p = list[i];
    if (p) {
      const L = p.loadout || LO;
      const cA = hexOf(COLORS, L.armor, 0x1b1c1e);
      const cH = hexOf(COLORS, L.helmet, 0x1b1c1e);
      const uArr = UNIFORMS[L.uniform] || UNIFORMS.ranger;
      const cU = '#' + ((uArr ? uArr[2] : 0x4a5236) >>> 0).toString(16).padStart(6, '0');
      const isMe = p.id === Net.myId;
      const tag = p.isHost ? 'HOST' : 'READY';
      html += '<div class="crSlot">'
        + '<span class="crSw"><i style="background:' + cH + '"></i><i style="background:' + cA + '"></i><i style="background:' + cU + '"></i></span>'
        + '<span class="crName">' + p.callsign + (isMe ? ' (YOU)' : '') + '</span>'
        + '<span class="crTag' + (p.isHost ? ' host' : '') + '">' + tag + '</span>'
        + '</div>';
    } else {
      html += '<div class="crSlot empty"><span class="crName">SLOT 0' + (i + 1) + ' · OPEN</span><span class="crTag">WAIT</span></div>';
    }
  }
  el.innerHTML = html;
  const dep = $('bCoopDeploy');
  if (dep) dep.classList.toggle('hidden', !(Net.active && Net.isHost));
}

function setCoopMode(mode) {
  coopMode = mode;
  $('bCoopHost')?.classList.toggle('sel', mode === 'host');
  $('bCoopJoinMode')?.classList.toggle('sel', mode === 'join');
  $('coopHostBox')?.classList.toggle('hidden', mode !== 'host');
  $('coopJoinBox')?.classList.toggle('hidden', mode !== 'join');
}

function openCoop() {
  if (started || deploying) return;
  show('coop', true);
  syncCoopLevels();
  if (!Net.active) {
    setCoopMode('join');
    setCoopStatus('SELECT HOST OR JOIN TO LINK SQUAD');
  }
  renderCoopRoster();
}

function closeCoop() {
  show('coop', false);
  if (Net.active && !started) {
    Net.leaveRoom();
    renderCoopRoster();
  }
}

$('bCoop') && ($('bCoop').onclick = () => openCoop());
$('bCoopBack') && ($('bCoopBack').onclick = () => closeCoop());
$('bCoopJoinMode') && ($('bCoopJoinMode').onclick = () => {
  if (Net.active && Net.isHost) Net.leaveRoom();
  setCoopMode('join');
  setCoopStatus('ENTER 4-CHAR CODE TO JOIN A SQUAD');
  renderCoopRoster();
});
$('bCoopHost') && ($('bCoopHost').onclick = async () => {
  setCoopMode('host');
  if (Net.active && Net.isHost) return;
  const cs = saveCallsign(callsignInput ? callsignInput.value : 'OP-1');
  if (callsignInput) callsignInput.value = cs;
  try {
    const res = await Net.hostRoom(cs, LO, curLevelId);
    if ($('coopCodeVal')) $('coopCodeVal').textContent = res.code;
    syncCoopLevels();
    renderCoopRoster();
  } catch (e) {
    setCoopStatus(e.message || 'FAILED TO OPEN ROOM', 'red');
  }
});
$('bCoopCopy') && ($('bCoopCopy').onclick = () => {
  if (!Net.code) return;
  try { navigator.clipboard && navigator.clipboard.writeText(Net.code); } catch (e) {}
  setCoopStatus('COPIED CODE ' + Net.code + ' TO CLIPBOARD', 'green');
});
$('bCoopJoin') && ($('bCoopJoin').onclick = async () => {
  const inp = $('coopJoinCode');
  const code = inp ? inp.value : '';
  const cs = saveCallsign(callsignInput ? callsignInput.value : 'OP-2');
  if (callsignInput) callsignInput.value = cs;
  try {
    await Net.joinRoom(code, cs, LO);
    renderCoopRoster();
  } catch (e) {
    setCoopStatus(e.message || 'COULD NOT JOIN ROOM', 'red');
  }
});
$('coopJoinCode') && $('coopJoinCode').addEventListener('input', (e) => {
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
});
document.querySelectorAll('#coopLvls .clv').forEach((b) => {
  b.onclick = () => {
    if (started || deploying) return;
    const id = b.dataset.lvl;
    curLevelId = getLevel(id).id;
    saveLevel(curLevelId);
    syncMenuLevel();
    syncCoopLevels();
    if (Net.active && Net.isHost) Net.setLevel(curLevelId);
    if (window.VCAM.ready) buildWorld(curLevelId);
  };
});
$('bCoopDeploy') && ($('bCoopDeploy').onclick = () => {
  if (!Net.active || !Net.isHost || started || deploying) return;
  const deploySeed = (Date.now() % 1e9) || 1337;
  Net.deploy(deploySeed, curLevelId);
  deploy();
});

// Net event handlers
Net.on('status', ({ text, kind }) => setCoopStatus(text, kind));
Net.on('roster', (roster) => {
  renderCoopRoster();
  if (started && Net.active) {
    const lv = getLevel(curLevelId);
    CoopAvatars.syncRoster(roster, Net.myId, lv.spawns || [lv.spawn]);
  }
});
Net.on('level', (lvl) => {
  curLevelId = getLevel(lvl).id;
  saveLevel(curLevelId);
  syncMenuLevel();
  syncCoopLevels();
  if (!started && window.VCAM.ready) buildWorld(curLevelId);
});
Net.on('deploy', (msg) => {
  if (msg.levelId) {
    curLevelId = getLevel(msg.levelId).id;
    syncMenuLevel();
    syncCoopLevels();
  }
  if (msg.seed) Net._deploySeed = msg.seed;
  if (!started && !deploying) deploy();
});
Net.on('state', (st) => {
  if (started) CoopAvatars.applyState(st);
});
Net.on('shoot', (ev) => {
  if (started) CoopAvatars.triggerShoot(ev, Net.isHost);
});
Net.on('ff_hit', (ev) => {
  if (!started || !P || P.dead || !ev) return;
  const dmg = Math.max(1, Math.round(ev.dmg || 6));
  P.hurt(dmg, new THREE.Vector3(ev.sx || 0, ev.sy || 1.5, ev.sz || 0));
  P.hitsTaken = (P.hitsTaken || 0) + 1;
  G.lastHitTime = G.time;
  UI.hit();
  UI.warn('FRIENDLY FIRE — ' + (ev.shooterName || 'SQUADMATE'), 'red', 2.2);
  AU.play('fd_barge1', { vol: 0.5, rate: 1.8 });
});
Net.on('action', (ev) => {
  if (!started || !Net.isHost || !ev) return;
  const actor = { pos: new THREE.Vector3(ev.px || 0, 0, ev.pz || 0), x: ev.px || 0, z: ev.pz || 0 };
  if (ev.kind === 'door') {
    const d = G.doors[ev.targetIdx];
    if (d) {
      const dg = Math.abs(d.a) * 57.3;
      if (dg < 8) d.peek(actor); else if (dg < 50) d.open(actor); else d.close();
    }
  } else if (ev.kind === 'breach') {
    const d = G.doors[ev.targetIdx];
    if (d) d.kick(actor);
  } else if (ev.kind === 'shout') {
    for (const p of G.people) if (p.kind === 'robber') p.yelled(actor);
  } else if (ev.kind === 'cuff') {
    const p = G.people[ev.targetIdx];
    if (p && p.kind === 'robber' && !p.cuffed && !p.dead) p.cuff();
  } else if (ev.kind === 'secure') {
    const p = G.people[ev.targetIdx];
    if (p && p.kind === 'hostage' && !p.secured && !p.dead) p.secure();
  }
});
Net.on('world', (w) => {
  if (!started || Net.isHost || !w) return;
  if (Array.isArray(w.people)) {
    for (const sp of w.people) {
      const p = G.people[sp.i];
      if (p && p.applyNetSnapshot) p.applyNetSnapshot(sp);
    }
  }
  if (Array.isArray(w.doors)) {
    for (const sd of w.doors) {
      const d = G.doors[sd.i];
      if (d && d.applyNetSnapshot) d.applyNetSnapshot(sd);
    }
  }
});
Net.on('playerLeft', () => {
  if (started && Net.active) {
    const lv = getLevel(curLevelId);
    CoopAvatars.syncRoster(Net.roster, Net.myId, lv.spawns || [lv.spawn]);
    UI.warn('SQUADMATE DISCONNECTED', 'amber', 2.2);
  }
});
Net.on('hostLeft', ({ reason }) => {
  CoopAvatars.clear();
  G.isCoop = false;
  G.isCoopClient = false;
  G.onPlayerShoot = null;
  if (started) {
    UI.warn(reason || 'HOST DISCONNECTED', 'red', 3);
    setTimeout(() => location.reload(), 1800);
  } else {
    setCoopStatus(reason || 'HOST DISCONNECTED', 'red');
    renderCoopRoster();
  }
});

window.VCAM = { THREE, A, vmCam, G, IN, UI, Net, CoopAvatars, start, pause, debrief, get P() { return P; }, get W() { return W; }, get level() { return curLevelId; }, setLevel(id) { curLevelId = getLevel(id).id; saveLevel(curLevelId); syncMenuLevel(); if (!started && window.VCAM.ready) buildWorld(curLevelId); },
  tp(x, z, yaw = null, pitch = 0) { P.pos.set(x, 0, z); if (yaw !== null) P.yaw = yaw; P.pitch = pitch; },
  press(k) { IN.press.add(k); }, inspect(v) { return W && W.inspect(v); }, skipIntro() { if (G.intro) G.intro.skip(); }, people() { return G.people.map((p) => ({ kind: p.kind, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), state: p.state, dead: p.dead, surrendered: p.surrendered, cuffed: p.cuffed, secured: p.secured, spotted: p.spotted, alert: p.alert, pers: p.pers })); },
  doors() { return G.doors.map((d) => ({ name: d.name, a: +(d.a * 57.3).toFixed(1), locked: d.locked, state: d.state })); } };
document.getElementById('bSkip').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (G.intro) G.intro.skip(); });
