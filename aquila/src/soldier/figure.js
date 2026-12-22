// A single CPU-skinned soldier (used for the player and for dev previews).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildSoldierGeometry } from './types.js';
import { loadSoldierMaps, makeSoldierMaterial } from './material.js';

export async function makeFigure(rig, type = 'legionary', opts = {}) {
  const maps = await loadSoldierMaps();
  const geometry = opts.geometry || buildSoldierGeometry(rig, type, opts);
  const root = SkeletonUtils.clone(rig.scene);
  let skeleton;
  const old = [];
  root.traverse((o) => { if (o.isSkinnedMesh) { skeleton = o.skeleton; old.push(o); } });
  const mesh = new THREE.SkinnedMesh(geometry, makeSoldierMaterial(maps, { tints: opts.tints, face: opts.face }));
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  old[0].parent.add(mesh);
  for (const o of old) o.parent.remove(o);
  // his pose and place a frame ago, for the movement on the screen: call keep() once a frame, after he has been drawn
  if (!skeleton.boneTexture) skeleton.computeBoneTexture();
  const u = mesh.material.userData.uniforms, size = skeleton.boneTexture.image.width, was = new THREE.DataTexture(new Float32Array(skeleton.boneMatrices), size, size, THREE.RGBAFormat, THREE.FloatType); was.needsUpdate = true;
  u.wasBones.value = was;
  root.userData.keep = () => { was.image.data.set(skeleton.boneMatrices); was.needsUpdate = true; };
  root.userData.mesh = mesh;
  root.userData.skeleton = skeleton;
  return root;
}
