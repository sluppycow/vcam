// r21 perf: occlusion culling of the back rooms on LOW.
// The sales floor is separated from the back hallway / storage / office / walk-in by the solid wall at z = -6, whose only opening is the
// backroom door (x = 0, opaque wooden panel). With that door closed, nothing behind the wall can be seen from the store or the forecourt,
// yet three.js still submitted it every frame: the back-room racks hold ~110 copies of the 13.7k-tri gallon bottle / 10.8k-tri crate models,
// and the people there have frustumCulled = false. Measured on iPhone LOW: aisle 539 -> 212 draw calls, 1.26M -> 0.36M triangles.
// Lights are never touched (no shadows on LOW, so the back-room lights still spill into the store exactly as before).
import * as THREE from 'three';
import { G } from './state.js';

const WALL_BACK = -6.1;   // back face of the z = -6 wall (0.2 thick)
const STATIC_LIMIT = -6.12;
const PEOPLE_LIMIT = -6.35;

export function buildBackCull(scene) {
  scene.updateMatrixWorld(true);
  const items = []; const bb = new THREE.Box3();
  for (const o of scene.children) {
    if (o.isLight || o.isCamera || !o.visible) continue;
    let hasMesh = false, bad = false;
    o.traverse((m) => { if (m.isMesh || m.isSprite || m.isPoints || m.isLine) hasMesh = true; if (m.isSkinnedMesh) bad = true; });
    if (!hasMesh || bad) continue; // people (skinned) are handled per frame by position
    bb.setFromObject(o);
    if (!bb.isEmpty() && bb.max.z < STATIC_LIMIT && bb.min.z > -20) items.push(o);
  }
  const st = { items, hidden: false, culledPeople: new Set(), n: items.length };
  G.backCull = st;
  G.updateBackCull = () => updateBackCull(st);
  return st;
}

function setStatic(st, hide) {
  if (hide === st.hidden) return;
  for (const o of st.items) { if (hide) { o.userData.r21vis = o.visible; o.visible = false; } else if (o.userData.r21vis !== undefined) { o.visible = o.userData.r21vis; delete o.userData.r21vis; } }
  st.hidden = hide;
}

function updateBackCull(st) {
  const P = G.player; if (!P) return;
  const door = G.doors.find((d) => d.name === 'BACKROOM DOOR');
  const doorShut = !door || (Math.abs(door.a) < 0.02 && !door.broken);
  const camZ = G.camera.position.z;
  const hide = doorShut && P.pos.z > WALL_BACK + 0.05 && camZ > WALL_BACK + 0.02 && !G.intro;
  setStatic(st, hide);
  for (const p of G.people) {
    const behind = hide && p.pos.z < PEOPLE_LIMIT;
    if (behind) { if (!st.culledPeople.has(p)) { st.culledPeople.add(p); p.__r21 = [p.root.visible, p.gun ? p.gun.visible : true]; } p.root.visible = false; if (p.gun) p.gun.visible = false; }
    else if (st.culledPeople.has(p)) { const v = p.__r21 || [true, true]; p.root.visible = v[0]; if (p.gun) p.gun.visible = v[1]; delete p.__r21; st.culledPeople.delete(p); }
  }
}

// r21 perf: back-room PointLights on LOW. With no shadow maps on LOW, the 8 back-room lights shine through the z = -6 wall into the
// store, but their contribution there measured < 0.5/255 mean luminance in every store/forecourt view (they are 4-7 m range lights
// behind the wall). Each visible PointLight costs a full lighting loop per lit fragment, so while the player is on the store side
// and the back door is shut they are switched off, and switched back on as soon as the door opens/peeks or the player goes through.
// Both light-count shader variants are pre-compiled behind the loading screen so the switch does not hitch.
export function setupBackLightCull(scene) {
  const lights = [];
  scene.traverse((o) => { if (!o.isPointLight) return; const wp = o.getWorldPosition(new THREE.Vector3()); if (wp.z < -6.5 && wp.z > -20) lights.push(o); });
  const st = { lights, off: false }; G.backLightCull = st;
  const prev = G.updateBackCull;
  G.updateBackCull = () => {
    prev && prev();
    const P = G.player; if (!P) return;
    const door = G.doors.find((d) => d.name === 'BACKROOM DOOR');
    const doorShut = !door || (Math.abs(door.a) < 0.02 && !door.broken);
    const off = doorShut && P.pos.z > -6.05 && G.camera.position.z > -6.08 && !G.intro;
    if (st.hold) return;
    if (off !== st.off) { st.off = off; for (const l of lights) l.visible = !off; }
  };
  // pre-compile both variants (compileAsync uses KHR_parallel_shader_compile where available)
  const r = G.renderer; if (r && lights.length) {
    const run = async () => { st.hold = true; const c = G.composer; const prevRT = c ? r.getRenderTarget() : null;
      try { if (c) r.setRenderTarget(c.renderTarget1); for (const l of lights) l.visible = false; await r.compileAsync(scene, G.camera); for (const l of lights) l.visible = true; await r.compileAsync(scene, G.camera); }
      catch (e) { console.warn('back light precompile failed', e); }
      finally { if (c) r.setRenderTarget(prevRT); st.hold = false; for (const l of lights) l.visible = !st.off; } };
    st.precompile = run();
  }
  return st;
}
