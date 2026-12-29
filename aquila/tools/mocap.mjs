// Reads one recording of the Carnegie Mellon motion-capture library, in the copy at https://huggingface.co/datasets/codepawl/cmu-mocap-glb (its "objects"
// files), whose figure stands on the skeleton our soldiers have: so its turns can be taken over as they are.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';

export const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

/**
 * { fps, n, q: per frame the turn of each bone against its parent, x: per frame where his hips are in the world, yaw: per frame which way his hips face }.
 * The root bone's own turn (it only stands the figure up) is left out, and the ground path is added to the hips.
 */
export async function read(file, fps = 30) {
  const doc = await io.read(file), anim = doc.getRoot().listAnimations()[0], at = {}, root = doc.getRoot().listNodes().find((n) => n.getName() === 'root'), stand = new THREE.Quaternion().fromArray(root.getWorldRotation()), rest = {};
  for (const n of doc.getRoot().listNodes()) if (BONES.includes(n.getName())) rest[n.getName()] = n.getRotation();
  let T = 0;
  for (const ch of anim.listChannels()) {
    const s = ch.getSampler(), I = s.getInput(), O = s.getOutput(), quat = ch.getTargetPath() === 'rotation', n = I.getCount(), t = new Float32Array(n), v = new Float32Array(n * (quat ? 4 : 3)), e = [];
    for (let i = 0; i < n; i++) { t[i] = I.getScalar(i); v.set(O.getElement(i, e), i * (quat ? 4 : 3)); } T = Math.max(T, t[n - 1]);
    const track = new (quat ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)('x.' + (quat ? 'quaternion' : 'position'), t, v); at[ch.getTargetNode().getName() + (quat ? '' : '@')] = track.createInterpolant(new Float32Array(quat ? 4 : 3));
  }
  const n = Math.floor(T * fps) + 1, q = [], x = [], yaw = [], a = new THREE.Vector3(), b = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Quaternion();
  const level = new THREE.Quaternion().fromArray(rest.pelvis).premultiply(stand).invert();
  for (let i = 0; i < n; i++) {
    const t = i / fps, turns = BONES.map((name) => (at[name] ? Array.from(at[name].evaluate(t)) : rest[name])); q.push(turns);
    a.fromArray(at['pelvis@'].evaluate(t)).applyQuaternion(stand); if (at['root@']) a.add(b.fromArray(at['root@'].evaluate(t))); x.push(a.toArray());
    f.set(0, 0, 1).applyQuaternion(u.fromArray(turns[0]).premultiply(stand).multiply(level)); let y = Math.atan2(f.x, f.z); if (i) { const was = yaw[i - 1]; y = was + Math.atan2(Math.sin(y - was), Math.cos(y - was)); } yaw.push(y);
  }
  return { fps, n, q, x, yaw, stand };
}
/** The same, turned about the vertical so that he faces `towards(i)` less, and carried back to stand at the middle: what is left is the motion of a man who keeps his place. */
export function facing(m, towards, place) {
  const u = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), back = m.stand.clone().invert(), out = { ...m, q: [], x: [] };
  for (let i = 0; i < m.n; i++) { // (the hips' turn is told against the root bone, which lies on its back)
    const by = -towards(i), o = place(i); u.fromArray(m.q[i][0]).premultiply(m.stand).premultiply(new THREE.Quaternion().setFromAxisAngle(Y, by)).premultiply(back);
    out.q.push([u.toArray(), ...m.q[i].slice(1)]); v.fromArray(m.x[i]); v.x -= o[0]; v.z -= o[1]; v.applyAxisAngle(Y, by); out.x.push(v.toArray());
  }
  return out;
}
export const smooth = (list, r) => list.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const j = Math.max(0, Math.min(list.length - 1, i + k)), c = Math.exp(-2 * (k / r) ** 2); s += list[j] * c; w += c; } return s / w; });

// node tools/mocap.mjs <out folder> <file.glb>…: whole recordings for tools/moves.html, each man turned to keep facing the same way
if (process.argv[1]?.endsWith('mocap.mjs')) {
  const fs = await import('node:fs'), path = await import('node:path'), [, , dir, ...files] = process.argv;
  for (const f of files) { const m = await read(f), y = smooth(m.yaw, 45), px = smooth(m.x.map((v) => v[0]), 12), pz = smooth(m.x.map((v) => v[2]), 12), o = facing(m, (i) => y[i], (i) => [px[i], pz[i]]);
    fs.writeFileSync(path.join(dir, path.basename(f, '.glb') + '.json'), JSON.stringify({ name: path.basename(f, '.glb'), fps: m.fps, bones: BONES, q: o.q.map((r) => r.map((v) => v.map((c) => +c.toFixed(4)))), x: o.x.map((v) => v.map((c) => +c.toFixed(4))) })); console.log(path.basename(f), m.n / m.fps, 's'); }
}
