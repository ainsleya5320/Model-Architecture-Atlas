// Makes src/assets/body.glb: the soldiers' body from the neck down, with real hands and feet.
// MakeHuman's man (public domain, see makehuman.mjs) is shaped into a fit soldier, laid over the game's own skeleton in its
// T-pose, and his fingers are closed round a grip. The animations know nothing of it: only the bones they already move are used.
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import * as THREE from 'three';
import { shape } from './makehuman.mjs';
import { layBody, BONES } from './lay-body.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), io = new NodeIO().registerExtensions([KHRMeshQuantization]);
const ME = 'macrodetails/', man = shape({
  [ME + 'caucasian-male-young']: 1, [ME + 'universal-male-young-averagemuscle-averageweight']: 0.3, [ME + 'universal-male-young-maxmuscle-averageweight']: 0.7,
  [ME + 'proportions/male-young-averagemuscle-averageweight-idealproportions']: 0.6,
});
const { P, weights, nor, F, U, M, head, mesh } = await layBody(man);
const headBone = BONES.indexOf('Head'), kept = [];
for (let f = 0; f < F.length; f += 4) {
  const v = [F[f], F[f + 1], F[f + 2], F[f + 3]]; if (v.some((i) => i >= 13380)) continue; // (what lies beyond are markers for clothes)
  if (v.some((i) => (weights[i].find(([b]) => b === headBone)?.[1] || 0) > 0.5 || P[i * 3 + 1] > 1.56)) continue; // his head is not wanted: the soldiers have a scanned one
  kept.push(f);
}
const seen = new Map(), out = { p: [], n: [], uv: [], b: [], w: [], i: [] };
const corner = (v, u) => { const key = v * 65536 + u; let i = seen.get(key); if (i === undefined) { i = out.p.length / 3; seen.set(key, i); const n = nor[v].normalize(); out.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); out.n.push(n.x, n.y, n.z); out.uv.push(mesh.uvs[u * 2], mesh.uvs[u * 2 + 1]); for (let k = 0; k < 4; k++) { out.b.push(weights[v][k]?.[0] ?? 0); out.w.push(weights[v][k]?.[1] ?? 0); } } return i; };
for (const f of kept) { const c = [0, 1, 2, 3].map((k) => corner(F[f + k], U[f + k])); out.i.push(c[0], c[1], c[2]); if (F[f + 3] !== F[f + 2] && F[f + 3] !== F[f]) out.i.push(c[0], c[2], c[3]); }

const doc = new Document(), buf = doc.createBuffer(), acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const prim = doc.createPrimitive().setIndices(acc('SCALAR', new Uint16Array(out.i))).setAttribute('POSITION', acc('VEC3', new Float32Array(out.p))).setAttribute('NORMAL', acc('VEC3', new Float32Array(out.n)))
  .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(out.uv))).setAttribute('_BONE', acc('VEC4', new Uint8Array(out.b))).setAttribute('_WEIGHT', acc('VEC4', new Uint8Array(out.w.map((x) => Math.round(x * 255)))));
doc.createScene().addChild(doc.createNode('Body').setMesh(doc.createMesh('Body').addPrimitive(prim)).setExtras({ bones: BONES }));
await doc.transform(quantize({ quantizationVolume: 'mesh', pattern: /^(POSITION|NORMAL|TEXCOORD)/, quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
await io.write('src/assets/body.glb', doc);
const h = ['wrist.L', 'finger3-1.L'].map((n) => head(n).applyMatrix4(M['wrist.L']).toArray().map((x) => x.toFixed(3)).join(' '));
for (const n of ['spine05', 'spine03', 'spine01', 'neck01', 'head', 'upperleg01.L', 'foot.L']) console.log(n.padEnd(13), head(n).toArray().map((x) => x.toFixed(3)).join(' '));
console.log('body', out.p.length / 3, 'points', out.i.length / 3, 'triangles; wrist', h[0], 'knuckle', h[1]);
