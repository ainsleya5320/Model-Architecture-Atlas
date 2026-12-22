// A clip the other way about: left for right, so that one recorded fall makes two.
import * as THREE from 'three';
import { poser } from './ik.js';

const other = (n) => (n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n);
const flip = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w); // the same turn seen in a mirror standing in the plane x = 0

export function mirrored(rig, src, name, fps = 20) {
  const { worldQ, worldP, setWorld, borrow } = poser(rig);
  return borrow(() => {
    const rest = rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
    const n = Math.max(2, Math.round(src.duration * fps)), times = [], keys = new Map(rig.bones.map((b) => [b.name, []])), hips = [], roots = [];
    const sampled = src.tracks.map((t) => { const [node, prop] = t.name.split('.'); return { bone: rig.bones[rig.boneIndex[node]], prop, at: t.createInterpolant() }; }).filter((t) => t.bone);
    const pelvis = rig.bones[rig.boneIndex.pelvis], root = rig.bones[rig.boneIndex.root];
    for (let k = 0; k <= n; k++) {
      const time = (k / n) * src.duration;
      rig.bones.forEach((b, i) => { b.position.copy(rest[i].p); b.quaternion.copy(rest[i].q); });
      for (const t of sampled) t.bone[t.prop]?.fromArray(t.at.evaluate(time));
      rig.scene.updateMatrixWorld(true);
      const turn = new Map(rig.bones.map((b) => [b.name, worldQ(b).multiply(rig.boneQuat[b.name].clone().invert())])), hip = worldP(pelvis), foot = worldP(root);
      hip.x = 2 * foot.x - hip.x;
      for (const b of rig.bones) { // (parents come before their children in the skeleton)
        setWorld(b, flip(turn.get(other(b.name)) || turn.get(b.name)).multiply(rig.boneQuat[b.name]));
        if (b === pelvis) { b.position.copy(b.parent.worldToLocal(hip.clone())); b.updateMatrixWorld(true); }
      }
      times.push(time); hips.push(...pelvis.position.toArray()); roots.push(...root.position.toArray());
      for (const b of rig.bones) keys.get(b.name).push(...b.quaternion.toArray());
    }
    const tracks = rig.bones.map((b) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, keys.get(b.name)));
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, hips), new THREE.VectorKeyframeTrack('root.position', times, roots));
    const clip = new THREE.AnimationClip(name, src.duration, tracks);
    clip.userData = { ...src.userData, name };
    return clip;
  });
}
