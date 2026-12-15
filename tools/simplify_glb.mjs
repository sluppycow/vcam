// ld11: offline mesh simplification (meshoptimizer via gltf-transform). Used once: gear_carrier.glb 11436 -> 5354 tris at error 0.003 (~0.6 mm at carrier scale).
// usage (from a folder with @gltf-transform + meshoptimizer installed): node simplify_glb.mjs in.glb out.glb ratio error
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
const [,, src, out, ratio, err] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const cnt = () => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0), 0);
const t0 = cnt();
await MeshoptSimplifier.ready;
await doc.transform(weld({}), simplify({ simplifier: MeshoptSimplifier, ratio: +ratio, error: +err, lockBorder: true }));
console.log(src.split('/').pop(), t0, '->', cnt());
if (out !== '-') await io.write(out, doc);
