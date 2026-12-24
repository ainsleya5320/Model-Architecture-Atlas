// The furniture and trophies of his house, from the big models in assets-src/hf2/glb: pictures made small, points packed tight.
// Writes src/assets/pieces/<name>.glb. Run: node tools/build-pieces.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, reorder, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';
const NAMES = 'arms torc statue wolf shield eagle triumph crown prow net goddess senator fountain urn lampstand brazier curule couch table strongbox shrine herm lion cabinet'.split(' ');
const IN = new URL('../assets-src/hf2/glb/', import.meta.url).pathname, OUT = new URL('../src/assets/pieces/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready; await MeshoptDecoder.ready; let all = 0;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const [i, name] of NAMES.entries()) {
  const d = await io.read(`${IN}${i}.glb`); const small = /^(torc|triumph|crown|lampstand|herm|urn)$/.test(name);
  await d.transform(dedup(), prune(), weld(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColor/, resize: [small ? 512 : 768, small ? 512 : 768], quality: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normal/, resize: [512, 512], quality: 78 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(metallicRoughness|occlusion)/, resize: [256, 256], quality: 80 }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(`${OUT}${name}.glb`, d); const b = statSync(`${OUT}${name}.glb`).size; all += b; let tri = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) tri += p.getIndices().getCount() / 3; console.log(name, tri, Math.round(b / 1024) + ' KB');
}
console.log(Math.round(all / 1024) + ' KB in all'); void quantize; void reorder;
