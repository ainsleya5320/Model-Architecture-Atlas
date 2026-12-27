// Body mesh + skeleton extracted from the rig GLB, in bind (T-pose) space.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { load } from '../bytes.js';
import { ASSETS } from '../assets.js';
import { prepareArchery } from './archery.js';
import { prepareSling } from './sling.js';

export async function loadRig(url = ASSETS.soldier, headUrl = ASSETS.head, bodyUrl = ASSETS.body) {
  const loader = new GLTFLoader();
  const [gltf, headGltf, bodyGltf] = await Promise.all([load(loader, url), headUrl ? load(loader, headUrl) : null, bodyUrl ? load(loader, bodyUrl) : null]);
  const rig = prepareRig(gltf);
  if (bodyGltf) wearBody(rig, bodyGltf);
  prepareArchery(rig); prepareSling(rig);
  if (headGltf) headGltf.scene.traverse((o) => { if (o.isMesh) rig.head = o.geometry; });
  return rig;
}

/** Puts a man's body on the skeleton in place of the jointed mannequin it came with (see tools/build-body.mjs). */
function wearBody(rig, gltf) {
  let mesh; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  const g = mesh.geometry, A = g.attributes, count = A.position.count, names = mesh.userData.bones, p = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const body = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2), skinIndex: new Uint16Array(count * 4), skinWeight: new Float32Array(count * 4), index: new Uint32Array(g.index.array), dominant: new Uint16Array(count) };
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(A.position, i).applyMatrix4(mesh.matrixWorld).toArray(body.position, i * 3);
    p.fromBufferAttribute(A.normal, i).applyMatrix3(turn).normalize().toArray(body.normal, i * 3);
    body.uv[i * 2] = A.uv.getX(i); body.uv[i * 2 + 1] = A.uv.getY(i);
    let sum = 0; for (let k = 0; k < 4; k++) sum += A._weight.getComponent(i, k);
    for (let k = 0; k < 4; k++) { body.skinIndex[i * 4 + k] = rig.boneIndex[names[A._bone.getComponent(i, k)]]; body.skinWeight[i * 4 + k] = A._weight.getComponent(i, k) / sum; }
    body.dominant[i] = body.skinIndex[i * 4]; // (written heaviest first)
  }
  rig.body = body;
}

export function prepareRig(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const skeleton = meshes[0].skeleton;
  const bones = skeleton.bones;
  const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

  // Merge the mannequin's primitives into one indexed set of arrays.
  let n = 0, ni = 0;
  for (const m of meshes) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  const index = new Uint32Array(ni);
  let o = 0, oi = 0;
  for (const m of meshes) {
    const g = m.geometry, c = g.attributes.position.count;
    const P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    for (let i = 0; i < c; i++) {
      const j = o + i;
      position[j * 3] = P.getX(i); position[j * 3 + 1] = P.getY(i); position[j * 3 + 2] = P.getZ(i);
      normal[j * 3] = N.getX(i); normal[j * 3 + 1] = N.getY(i); normal[j * 3 + 2] = N.getZ(i);
      let sum = 0;
      for (let k = 0; k < 4; k++) { skinIndex[j * 4 + k] = SI.getComponent(i, k); skinWeight[j * 4 + k] = SW.getComponent(i, k); sum += skinWeight[j * 4 + k]; }
      if (sum > 0) for (let k = 0; k < 4; k++) skinWeight[j * 4 + k] /= sum;
    }
    for (let i = 0; i < g.index.count; i++) index[oi + i] = g.index.getX(i) + o;
    o += c; oi += g.index.count;
  }
  // Dominant bone per vertex (used to select body regions).
  const dominant = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    let b = 0, w = -1;
    for (let k = 0; k < 4; k++) if (skinWeight[i * 4 + k] > w) { w = skinWeight[i * 4 + k]; b = skinIndex[i * 4 + k]; }
    dominant[i] = b;
  }
  // Bind-space bone transforms must be captured before the grip pose below changes the fingers.
  const bonePos = {}, boneQuat = {}, boneMat = {};
  for (const b of bones) {
    bonePos[b.name] = b.getWorldPosition(new THREE.Vector3());
    boneQuat[b.name] = b.getWorldQuaternion(new THREE.Quaternion());
    boneMat[b.name] = b.matrixWorld.clone();
  }
  // Fixed finger poses: sword grip (right) and shield grip (left), read once from two clips whose
  // finger tracks were kept by tools/build-assets.mjs. All clips then lose their finger tracks.
  const isFinger = (n) => /\.?(index|middle|pinky|ring|thumb)_/.test(n);
  for (const clip of gltf.animations) {
    for (const tr of clip.tracks) {
      const [node, prop] = tr.name.split('.');
      if (!isFinger(node) || prop !== 'quaternion') continue;
      const b = bones.find((x) => x.name === node);
      if (b) b.quaternion.fromArray(tr.values, 0);
    }
    clip.tracks = clip.tracks.filter((tr) => !isFinger(tr.name.split('.')[0]));
  }
  gltf.scene.updateMatrixWorld(true);
  return { gltf, scene: gltf.scene, clips: gltf.animations, skeleton, bones, boneIndex, bonePos, boneQuat, boneMat, body: { position, normal, skinIndex, skinWeight, index, dominant, count: n } };
}
