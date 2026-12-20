// Decimates the CC-BY head scan (Lee Perry-Smith / Infinite-Realities) for use on every soldier.
import { NodeIO } from '@gltf-transform/core';
import { weld, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
const io = new NodeIO();
const doc = await io.read('assets-src/head/LeePerrySmith.glb');
await MeshoptSimplifier.ready;
const ratio = +(process.argv[2] || 0.2);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }), prune({ keepAttributes: true }), dedup());

await io.write('src/assets/head.glb', doc);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const pos = prim.getAttribute('POSITION');
console.log('head verts', pos.getCount(), 'tris', prim.getIndices().getCount() / 3, 'min', pos.getMin([]).map((n) => n.toFixed(3)), 'max', pos.getMax([]).map((n) => n.toFixed(3)));
const n = doc.getRoot().listNodes().map((n) => n.getName() + ' t=' + n.getTranslation() + ' s=' + n.getScale() + ' r=' + n.getRotation());
console.log(n);
