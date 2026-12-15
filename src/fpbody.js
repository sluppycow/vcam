import * as THREE from 'three';
import { G, A } from './state.js';
import { ARMOR, UNIFORMS } from './weapons.js';
import { cloneRig, tintRig, hideBones, NEAR_LIGHT } from './fparms.js';
function fab(color, rep = 2, rough = 0.95) { const n = A.tex.acg_cloth && A.tex.acg_cloth.nor ? A.tex.acg_cloth.nor.clone() : null; if (n) { n.repeat.set(rep, rep); n.needsUpdate = true; } return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, normalMap: n, envMapIntensity: 0.2 }); }
function rbox(w, h, d, m, x, y, z, p, rx = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 2, 2, 1), m); o.position.set(x, y, z); o.rotation.x = rx; p.add(o); return o; }
// First-person body = the real rigged operator model (head + arms collapsed so they never clip the camera), with the plate carrier fitted to the spine.
export class FPBody {
  constructor(lo) { const ac = ARMOR[lo.armor] ?? ARMOR.black; const { o, B, anims } = cloneRig(); this.o = this.root = o; this.B = B; tintRig(o, 0x141516, (UNIFORMS[lo.uniform] || UNIFORMS.ranger)[3], { shadow: false, noArms: true }); /* look-down body in the uniform's pants colour; its arms are cut in the shader (the viewmodel arms are drawn instead), and so are the head, neck and shoulders - collapsing those bones stretched the detailed body's neck/shoulder skin into a big sheet in view */
    o.scale.setScalar(0.985); G.scene.add(o); this.mx = new THREE.AnimationMixer(o); const clip = (n) => anims.find((c) => c.name === n); this.acts = {}; for (const n of ['Idle_Loop', 'Walk_Loop', 'Crouch_Idle_Loop']) { const c = clip(n); if (c) { const a = this.mx.clipAction(c); a.play(); a.weight = n === 'Idle_Loop' ? 1 : 0; this.acts[n] = a; } }
    const s = A.models.gear_carrier; if (s) { const c = s.scene.clone(true); c.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setHex(ac); m.material.roughness = 0.85; m.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + NEAR_LIGHT); }; m.material.customProgramCacheKey = () => 'carrier-near'; } }); const bb = new THREE.Box3().setFromObject(c); const sz = bb.getSize(new THREE.Vector3()); c.position.sub(bb.getCenter(new THREE.Vector3())); const w = new THREE.Group(); w.add(c); w.scale.setScalar(0.5 / sz.x); G.scene.add(w); this.carrier = w; }
    o.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
    // gear: looking straight down, the chest/carrier sit ~0.3-0.5 m under the camera and the flashlight + room lights blew them out into a
    // pale gray slab. Matte fabric response + stronger near-camera falloff so the look-down body reads as dark uniform cloth with its weave.
    const LOOKDOWN = '{ float ld = length(vViewPosition); float lk = mix(0.42, 1.0, smoothstep(0.35, 1.6, ld)); reflectedLight.directDiffuse *= lk; reflectedLight.indirectDiffuse *= mix(0.6, 1.0, smoothstep(0.35, 1.6, ld)); reflectedLight.directSpecular *= lk * lk * 0.35; reflectedLight.indirectSpecular *= 0.3; }';
    const fix = (m, key) => { const mt = m.material; const prev = mt.onBeforeCompile; mt.onBeforeCompile = (sh, r) => { if (prev) prev.call(mt, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LOOKDOWN); }; const pk = mt.customProgramCacheKey ? mt.customProgramCacheKey.bind(mt) : () => ''; mt.customProgramCacheKey = () => pk() + key; mt.roughness = Math.max(mt.roughness, 0.92); mt.envMapIntensity = Math.min(mt.envMapIntensity, 0.15); mt.needsUpdate = true; };
    o.traverse((m) => { if (m.isMesh && m.material && m.material.isMeshStandardMaterial) fix(m, '-ld'); });
    if (this.carrier) this.carrier.traverse((m) => { if (m.isMesh && m.material) fix(m, '-ld'); }); }
  set visible(v) { this.o.visible = v; if (this.carrier) this.carrier.visible = v; }
  get visible() { return this.o.visible; }
  update(P, dt = 0.016) { const o = this.o; const fwd = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); const rgt = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    o.position.set(P.pos.x, -P.crouch * 0.5, P.pos.z).addScaledVector(fwd, -0.13).addScaledVector(rgt, P.leanAmt * 0.6); o.rotation.set(0, P.yaw + Math.PI, 0);
    const w = (n, t) => { const a = this.acts[n]; if (a) a.weight += (t - a.weight) * Math.min(1, dt * 8); }; const cr = P.crouch > 0.5; w('Crouch_Idle_Loop', cr ? 1 : 0); w('Walk_Loop', !cr && P.moving ? 1 : 0); w('Idle_Loop', !cr && !P.moving ? 1 : 0);
    if (cr) o.position.y = 0; this.mx.update(dt); o.updateMatrixWorld(true);
    if (this.carrier && this.B.spine003) { const sp = this.B.spine003.getWorldPosition(new THREE.Vector3()); this.carrier.position.copy(sp).add(new THREE.Vector3(0, -0.1, 0)).addScaledVector(fwd, 0.035); this.carrier.rotation.set(0, P.yaw + Math.PI, 0); } }
}
// Thin helmet brim + NVG mount silhouette at the very top of the viewmodel scene
export function helmetBrim(vs, color) { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.3 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 24, 1, true, Math.PI - 0.75, 1.5), m); brim.material.side = THREE.DoubleSide; brim.position.set(0, 0.203, 0.06); brim.rotation.x = -0.12; g.add(brim);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.4, metalness: 0.5 })); mount.position.set(0, 0.2, -0.31); g.add(mount);
  vs.add(g); return g; }
// Robber chest rig fitted to the spine each frame
export function robberVest(person) { const src = A.models.gear_carrier; if (!src) return null; const o = src.scene.clone(true); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setHex(0x2a2b27); m.material.roughness = 0.9; m.castShadow = true; } });
  const bb = new THREE.Box3().setFromObject(o); const sz = bb.getSize(new THREE.Vector3()); const c = bb.getCenter(new THREE.Vector3()); o.position.sub(c); const w = new THREE.Group(); w.add(o); w.scale.setScalar(0.47 / sz.x); G.scene.add(w); return w; }
