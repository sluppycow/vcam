import * as THREE from 'three';
import { A } from './state.js';
const Y = new THREE.Vector3(0, 1, 0);
function fabric(color) { const n = A.tex.acg_cloth && A.tex.acg_cloth.nor ? A.tex.acg_cloth.nor.clone() : null; if (n) { n.repeat.set(3, 3); n.needsUpdate = true; } const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, normalMap: n, envMapIntensity: 0.25 }); if (n) m.normalScale.set(0.8, 0.8); return m; }
function seg(a, b, r, mat, parent) { const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, L - r * 0.6), 3, 8), mat); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); parent.add(m); return m; }
// A gloved hand wrapped around a grip that runs along local +Y through the origin. side: 1 = right, -1 = left.
// Forearm/sleeve extends toward local +Z (back toward the camera).
export function buildHand(side, gloveColor, sleeveColor, { watch = false, grip = 0.032 } = {}) {
  const g = new THREE.Group(); const glove = fabric(gloveColor); const guard = new THREE.MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.5, metalness: 0.1 }); const sleeve = fabric(sleeveColor);
  const R = grip; const P = (phi, y, r = R) => new THREE.Vector3(side * Math.cos(phi) * r, y, -Math.sin(phi) * r);
  // back of hand / palm wraps the outer side of the grip
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.088, 0.075, 2, 2, 2), glove); palm.position.set(side * (R + 0.012), 0.002, 0.012); palm.geometry.translate(0, 0, 0); g.add(palm);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), glove); heel.scale.set(0.8, 1.4, 1); heel.position.set(side * (R + 0.006), -0.02, 0.035); g.add(heel);
  // four curled fingers (3 phalanges each) around the front of the grip
  const ys = [0.031, 0.01, -0.012, -0.033], rad = [0.0098, 0.0102, 0.0098, 0.0088], len = [1, 1.06, 1, 0.86];
  for (let i = 0; i < 4; i++) { const y = ys[i]; const r = R + 0.011; const p0 = P(-0.15, y, r + 0.008), p1 = P(0.55 * len[i], y, r), p2 = P(1.25 * len[i], y, r), p3 = P(1.85 * len[i], y - 0.002, r - 0.003);
    seg(p0, p1, rad[i], glove, g); seg(p1, p2, rad[i] * 0.95, glove, g); seg(p2, p3, rad[i] * 0.88, glove, g);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(rad[i] * 1.05, 8, 6), glove); kn.position.copy(p1); g.add(kn); }
  // hard knuckle guard over the first knuckles
  const kg = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.086, 0.03), guard); const kp = P(0.2, 0, R + 0.026); kg.position.copy(kp); kg.rotation.y = side * -0.2; g.add(kg);
  for (let i = 0; i < 4; i++) { const k2 = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.02), guard); k2.position.copy(P(0.55, ys[i], R + 0.022)); g.add(k2); }
  // thumb wraps over the top of the inner side
  const t0 = new THREE.Vector3(side * (R * 0.6), 0.04, 0.04), t1 = new THREE.Vector3(-side * (R * 0.2), 0.052, 0.018), t2 = new THREE.Vector3(-side * (R * 0.95), 0.046, -0.012);
  seg(t0, t1, 0.012, glove, g); seg(t1, t2, 0.0105, glove, g);
  // cuff, wrist strap, optional watch
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, 0.05, 14), glove); cuff.rotation.x = Math.PI / 2; cuff.position.set(side * (R * 0.55), -0.012, 0.075); g.add(cuff);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.0375, 0.0375, 0.016, 14), guard); strap.rotation.x = Math.PI / 2; strap.position.set(side * (R * 0.55), -0.012, 0.072); g.add(strap);
  if (watch) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.034), new THREE.MeshStandardMaterial({ color: 0x151617, roughness: 0.4, metalness: 0.4 })); w.position.set(side * (R * 0.55), 0.03, 0.105); g.add(w); const face = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.022), new THREE.MeshBasicMaterial({ color: 0x0a1a10 })); face.rotation.x = -Math.PI / 2; face.position.set(side * (R * 0.55), 0.0365, 0.105); g.add(face); const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 14), guard); band.rotation.x = Math.PI / 2; band.position.set(side * (R * 0.55), -0.008, 0.105); g.add(band); }
  // forearm in a tapered combat sleeve with a rolled edge
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 0.42, 14, 1, true), sleeve); arm.rotation.x = Math.PI / 2; arm.position.set(side * (R * 0.55), -0.016, 0.33); g.add(arm);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.009, 8, 16), sleeve); roll.position.set(side * (R * 0.55), -0.014, 0.125); g.add(roll);
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xa8806a, roughness: 0.7 })); skin.rotation.x = Math.PI / 2; skin.position.set(side * (R * 0.55), -0.014, 0.11); g.add(skin);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData = { glove, sleeve }; return g;
}
