// r18 gas station detail: entry point called from map.js. Each stage is isolated so a failure never breaks the map.
import { G } from './state.js';
import { buildShelves, buildCooler, buildWallUnits } from './gasshelves.js';
import { buildCounter } from './gascounter.js';
import { buildEnv } from './gasenv.js';
import { buildOutside } from './gasoutside.js';
import { applyFlashRolloff } from './gasatlas.js';

export function buildGasDetail(ctx) {
  const { low, scene } = ctx; const out = {}; const t0 = performance.now();
  const stages = [
    ['shelves', () => buildShelves(scene, low)],
    ['cooler', () => buildCooler(scene, low)],
    ['wallunits', () => buildWallUnits(scene, low)],
    ['counter', () => buildCounter(scene, low)],
    ['env', () => buildEnv(ctx)],
    ['outside', () => buildOutside(ctx)]
  ];
  for (const [n, f] of stages) { try { out[n] = f(); } catch (e) { console.error('gasdetail stage ' + n + ' failed', e); out[n] = { error: String(e && e.message || e) }; } }
  // r19: the pale gondola boards and price rails/tags also blew out to white under the flashlight
  try { const done = new Set(); scene.traverse((m) => { if (!m.isMesh || Array.isArray(m.material)) return; const mt = m.material; if (done.has(mt) || !mt.isMeshStandardMaterial) return;
    const gondola = !m.name && mt.map && mt.color && mt.color.getHex() === 0xd0cfc8 && Math.abs(mt.metalness - 0.35) < 1e-3;
    const coolerGlass = !m.name && mt.transparent && mt.map && Math.abs(mt.roughness - 0.1) < 1e-3 && Math.abs(mt.metalness - 0.2) < 1e-3;
    if (gondola || coolerGlass || /^(shelftags_|cooler_)/.test(m.name)) { done.add(mt); applyFlashRolloff(mt, gondola ? 'gondola' : coolerGlass ? 'glass' : 'tags'); } }); out.rolloff = done.size; } catch (e) { console.error('gasdetail rolloff failed', e); }
  out.ms = Math.round(performance.now() - t0); G.gasDetail = out; return out;
}
