// r18 gas station detail: entry point called from map.js. Each stage is isolated so a failure never breaks the map.
import { G } from './state.js';
import { buildShelves, buildCooler, buildWallUnits } from './gasshelves.js';

export function buildGasDetail(ctx) {
  const { low, scene } = ctx; const out = {}; const t0 = performance.now();
  const stages = [
    ['shelves', () => buildShelves(scene, low)],
    ['cooler', () => buildCooler(scene, low)],
    ['wallunits', () => buildWallUnits(scene, low)]
  ];
  for (const [n, f] of stages) { try { out[n] = f(); } catch (e) { console.error('gasdetail stage ' + n + ' failed', e); out[n] = { error: String(e && e.message || e) }; } }
  out.ms = Math.round(performance.now() - t0); G.gasDetail = out; return out;
}
