import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self = globalThis;
const buf = fs.readFileSync('src/assets/soldier.glb');
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
gltf.scene.updateMatrixWorld(true);
let sk;
gltf.scene.traverse((o) => { if (o.isSkinnedMesh) { sk = sk || o; console.log('mesh', o.name, o.geometry.attributes.position.count, 'groups', o.geometry.groups.length, 'mat', Array.isArray(o.material) ? o.material.map(m => m.name + ' ' + m.color.getHexString()) : o.material.name + ' ' + o.material.color.getHexString(), 'bindMatrix identity?', o.bindMatrix.equals(new THREE.Matrix4())); } });
const bones = sk.skeleton.bones;
const v = new THREE.Vector3();
for (const b of bones) { if (/index|middle|ring|pinky|leaf|thumb_0[23]/.test(b.name)) continue; b.getWorldPosition(v); const q = b.getWorldQuaternion(new THREE.Quaternion()); const ax = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).toArray().map(n => n.toFixed(2)).join(','); console.log(b.name.padEnd(12), v.toArray().map(n => n.toFixed(3)).join(', ').padEnd(26), 'X>' + ax(1, 0, 0), 'Y>' + ax(0, 1, 0), 'Z>' + ax(0, 0, 1)); }
// geometry bounds + per-bone vertex counts
const allPos = []; const counts = {};
gltf.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const g = o.geometry, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); allPos.push(v.clone()); let best = 0, bw = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } const n = bones[best].name; counts[n] = (counts[n] || 0) + 1; } });
const bb = new THREE.Box3().setFromPoints(allPos); console.log('bounds', bb.min.toArray().map(n => n.toFixed(3)), bb.max.toArray().map(n => n.toFixed(3)));
console.log('verts by dominant bone', Object.entries(counts).filter(([k]) => !/index|middle|ring|pinky|thumb/.test(k)).map(([k, n]) => k + ':' + n).join(' '));
console.log('scene root children', gltf.scene.children.map(c => c.name + ' scale ' + c.scale.toArray()));
