import * as THREE from 'three';
import { G, A } from './state.js';
import { ARMOR } from './weapons.js';
function fab(color, rep = 2, rough = 0.95) { const n = A.tex.acg_cloth && A.tex.acg_cloth.nor ? A.tex.acg_cloth.nor.clone() : null; if (n) { n.repeat.set(rep, rep); n.needsUpdate = true; } return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, normalMap: n, envMapIntensity: 0.2 }); }
function rbox(w, h, d, m, x, y, z, p, rx = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d, 2, 2, 1), m); o.position.set(x, y, z); o.rotation.x = rx; p.add(o); return o; }
// First-person body: plate carrier w/ 3 mag pouches, straps, belt, pants, knee pads, boots. Follows the player's yaw (not pitch), so you see it when you look down.
export class FPBody {
  constructor(lo) {
    const ac = ARMOR[lo.armor] ?? ARMOR.black; const g = this.root = new THREE.Group(); G.scene.add(g);
    const plate = fab(ac, 3, 0.9), pouch = fab(ac, 2), web = fab(new THREE.Color(ac).multiplyScalar(0.8).getHex(), 4), pants = fab(0x1d1f22, 3), boot = new THREE.MeshStandardMaterial({ color: 0x0f0f10, roughness: 0.75 }), buckle = new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.4, metalness: 0.6 }), shirt = fab(0x1a1c1f, 3);
    const t = this.torso = new THREE.Group(); g.add(t);
    // torso under the carrier
    const chestC = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.4, 16, 1, true), shirt); chestC.scale.set(1.15, 1, 0.75); chestC.position.set(0, 1.12, 0.04); t.add(chestC);
    rbox(0.32, 0.3, 0.06, plate, 0, 1.2, -0.12, t, 0.08); // front plate bag
    for (let i = -1; i <= 1; i++) { const p = rbox(0.085, 0.13, 0.045, pouch, i * 0.093, 1.12, -0.17, t, 0.1); rbox(0.087, 0.035, 0.05, pouch, i * 0.093, 1.19, -0.172, t, 0.1); const tab = rbox(0.03, 0.02, 0.006, buckle, i * 0.093, 1.175, -0.198, t, 0.1); }
    rbox(0.42, 0.14, 0.26, web, 0, 1.08, 0.0, t); // cummerbund
    for (const s of [-1, 1]) { rbox(0.05, 0.14, 0.02, web, s * 0.12, 1.34, -0.15, t, 0.2); }
    const radio = rbox(0.05, 0.12, 0.035, buckle, 0.12, 1.33, -0.17, t, 0.1); const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14), buckle); ant.position.set(0.14, 1.36, -0.17); t.add(ant);
    // belt
    rbox(0.4, 0.055, 0.26, web, 0, 0.94, 0.0, t); rbox(0.06, 0.045, 0.02, buckle, 0, 0.94, -0.135, t);
    for (const s of [-1, 1]) rbox(0.06, 0.1, 0.05, pouch, s * 0.16, 0.9, -0.1, t);
    const hol = rbox(0.06, 0.18, 0.09, boot, 0.22, 0.82, 0.0, t);
    // legs
    this.legs = [];
    for (const s of [-1, 1]) { const leg = new THREE.Group(); leg.position.set(s * 0.1, 0.92, 0.02); t.add(leg);
      const th = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.46, 12), pants); th.position.y = -0.23; leg.add(th);
      const knee = new THREE.Group(); knee.position.y = -0.46; leg.add(knee); const kp = rbox(0.1, 0.11, 0.04, boot, 0, 0, -0.06, knee);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.05, 0.42, 12), pants); sh.position.y = -0.21; knee.add(sh);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.27), boot); b.position.set(0, -0.44, -0.05); knee.add(b); const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.12, 10), boot); bt.position.set(0, -0.36, 0); knee.add(bt);
      this.legs.push({ leg, knee, s }); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; } });
  }
  update(P) { const r = this.root; r.position.set(P.pos.x, 0, P.pos.z); r.rotation.y = P.yaw; const cr = P.crouch; this.torso.position.y = -cr * 0.48; this.torso.position.z = -0.03 - Math.max(0, -P.pitch - 0.6) * 0.05;
    const sw = P.moving ? Math.sin(P.bobPhase) * (P.sprinting ? 0.6 : 0.35) : 0; for (const l of this.legs) { l.leg.rotation.x = sw * l.s - cr * 1.1; l.knee.rotation.x = Math.max(0, -sw * l.s) * 0.8 + cr * 2.0; }
    // lean: shift body slightly toward the lean side
    const rgt = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); r.position.addScaledVector(rgt, P.leanAmt * 0.5); r.rotation.z = 0; this.torso.rotation.z = -P.leanRoll * 0.6; }
}
// Thin helmet brim + NVG mount silhouette at the very top of the viewmodel scene
export function helmetBrim(vs, color) { const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.3 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 24, 1, true, Math.PI - 0.75, 1.5), m); brim.material.side = THREE.DoubleSide; brim.position.set(0, 0.203, 0.06); brim.rotation.x = -0.12; g.add(brim);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.4, metalness: 0.5 })); mount.position.set(0, 0.2, -0.31); g.add(mount);
  vs.add(g); return g; }
// Robber chest rig fitted to the spine each frame
export function robberVest(person) { const src = A.models.gear_carrier; if (!src) return null; const o = src.scene.clone(true); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.color.setHex(0x2a2b27); m.material.roughness = 0.9; m.castShadow = true; } });
  const bb = new THREE.Box3().setFromObject(o); const sz = bb.getSize(new THREE.Vector3()); const c = bb.getCenter(new THREE.Vector3()); o.position.sub(c); const w = new THREE.Group(); w.add(o); w.scale.setScalar(0.47 / sz.x); G.scene.add(w); return w; }
