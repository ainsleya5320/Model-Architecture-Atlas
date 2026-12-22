// Helpers for making clips in code: two-bone IK on the soldiers' rig, for motions its animation library lacks.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const rotX = (a) => new Q().setFromAxisAngle(new V3(1, 0, 0), a);

export function poser(rig) {
  const B = (n) => rig.bones[rig.boneIndex[n]], bind = rig.bonePos;
  const worldQ = (b) => b.getWorldQuaternion(new Q()), worldP = (b) => b.getWorldPosition(new V3());
  const setWorld = (b, q) => { b.quaternion.copy(worldQ(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
  /** Points a limb's two bones so that its end reaches `target` (in the world), the joint between leaning towards `pole`. */
  function limb(up, lo, end, target, pole, endQ) {
    const a1 = bind[lo].clone().sub(bind[up]).normalize(), a2 = bind[end].clone().sub(bind[lo]).normalize();
    const l1 = bind[up].distanceTo(bind[lo]), l2 = bind[lo].distanceTo(bind[end]);
    const S = worldP(B(up)), to = target.clone().sub(S), d = Math.min(to.length(), (l1 + l2) * 0.995), dir = to.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = S.clone().addScaledVector(dir, along).addScaledVector(bend, out), H = S.clone().addScaledVector(dir, d);
    const q1 = new Q().setFromUnitVectors(a1, E.clone().sub(S).normalize()), q2 = new Q().setFromUnitVectors(a2, H.clone().sub(E).normalize());
    setWorld(B(up), q1.multiply(rig.boneQuat[up]));
    setWorld(B(lo), q2.clone().multiply(rig.boneQuat[lo]));
    setWorld(B(end), (endQ || q2).clone().multiply(rig.boneQuat[end]));
  }
  /** Runs `fn` with the rig free to be posed, and puts every bone back afterwards. */
  function borrow(fn) {
    const saved = rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
    try { return fn(); } finally {
      rig.bones.forEach((b, i) => { b.position.copy(saved[i].p); b.quaternion.copy(saved[i].q); b.scale.copy(saved[i].s); });
      rig.scene.updateMatrixWorld(true);
    }
  }
  return { B, worldQ, worldP, setWorld, limb, borrow };
}
