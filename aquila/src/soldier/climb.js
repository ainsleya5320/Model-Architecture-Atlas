// Going up a ladder. The rig has no climbing animation, so the clip is made here: the body leans in
// against the ladder, and the feet and the sword hand are placed on its rungs and rails by two-bone
// IK, hand over hand. The shield arm holds the shield out to the side, clear of the ladder.
//
// The clip is one stride long (each foot goes up two rungs) and is not played against the clock:
// the rules give its time from how far up the ladder the man is (see CLIMB in battle/rampart.js),
// so a planted foot stays on its rung, a man who stops hangs still, and one coming down plays it backwards.
import * as THREE from 'three';
import { CLIMB } from '../battle/rampart.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const STEPS = 20, HI = 0.22; // keys in the stride; how far above the man's own position a foot is planted
const LIMBS = ['upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const POSED = ['root', 'pelvis', 'spine_02', 'neck_01', 'upperarm_l', ...LIMBS];

/** `idle` is the standing clip (shield arm already posed) that everything not placed here is taken from. */
export function climbClip(rig, idle) {
  const B = (n) => rig.bones[rig.boneIndex[n]];
  const saved = rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  const mixer = new THREE.AnimationMixer(rig.scene), act = mixer.clipAction(idle);
  act.play(); mixer.setTime(0); rig.scene.updateMatrixWorld(true);
  const start = rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
  act.stop(); mixer.uncacheClip(idle);

  const worldQ = (b) => b.getWorldQuaternion(new Q()), worldP = (b) => b.getWorldPosition(new V3());
  const setWorld = (b, q) => { b.quaternion.copy(worldQ(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
  const rx = (a) => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
  const bind = rig.bonePos, lean = rx(CLIMB.lean);

  /** Points a limb's two bones so that its end reaches `target`, the joint between leaning towards `pole`. */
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
  /** A foot or hand through the stride: planted for the first half (it sinks as the body rises), swung up in the second. Returns [height, lift]. */
  const stride = (p) => {
    p = ((p % 1) + 1) % 1;
    if (p < 0.5) return [HI - CLIMB.stride * p, 0];
    const u = (p - 0.5) * 2, e = u * u * (3 - 2 * u);
    return [HI - CLIMB.stride * 0.5 * (1 - e), Math.sin(Math.PI * u)];
  };

  function pose(ph) {
    rig.bones.forEach((b, i) => { b.position.copy(start[i].p); b.quaternion.copy(start[i].q); });
    rig.scene.updateMatrixWorld(true);
    const root = B('root'), pelvis = B('pelvis'), origin = worldP(root), w = ph * Math.PI * 2;
    const W = (x, y, z) => new V3(x, y, z).applyQuaternion(lean).add(origin); // a point given against the ladder -> the world
    const D = (x, y, z) => new V3(x, y, z).applyQuaternion(lean);
    setWorld(root, lean.clone().multiply(worldQ(root)));
    rig.scene.updateMatrixWorld(true);
    // hips: back off the rungs and sunk a little, swaying over whichever foot is planted
    const hip = worldP(pelvis).add(D(0.03 * Math.sin(w), -0.1 + 0.015 * Math.cos(2 * w), -0.27));
    pelvis.position.copy(pelvis.parent.worldToLocal(hip));
    rig.scene.updateMatrixWorld(true);
    setWorld(B('spine_02'), rx(0.14).multiply(worldQ(B('spine_02')))); // shoulders in towards the ladder
    setWorld(B('neck_01'), rx(-0.42).multiply(worldQ(B('neck_01')))); // looking up it
    // the shield arm swings out to the side, so that the shield hangs clear of the rails and covers his flank
    setWorld(B('upperarm_l'), rx(-0.2).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), 1.25 + 0.06 * Math.sin(w))).multiply(worldQ(B('upperarm_l'))));
    const [hl, liftL] = stride(ph), [hr, liftR] = stride(ph + 0.5);
    limb('thigh_l', 'calf_l', 'foot_l', W(0.11, 0.09 + hl, -0.075 - 0.1 * liftL), D(0.55, 0.1, 1), rx(0.1 + 0.4 * liftL));
    limb('thigh_r', 'calf_r', 'foot_r', W(-0.11, 0.09 + hr, -0.075 - 0.1 * liftR), D(-0.55, 0.1, 1), rx(0.1 + 0.4 * liftR));
    // the sword hand goes up the rail with the opposite foot
    limb('upperarm_r', 'lowerarm_r', 'hand_r', W(-0.25, 1.38 + hl, -0.07 - 0.08 * liftL), D(-0.6, -1, -0.3));
    const out = { hip: pelvis.position.toArray() };
    for (const n of POSED) out[n] = B(n).quaternion.toArray();
    return out;
  }

  const times = [], keys = [];
  for (let k = 0; k <= STEPS; k++) { times.push((k / STEPS) * CLIMB.duration); keys.push(pose(k / STEPS)); }
  const tracks = [];
  rig.bones.forEach((b, i) => { if (!POSED.includes(b.name)) tracks.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', [0], start[i].q.toArray())); });
  for (const n of POSED) tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, keys.flatMap((k) => k[n])));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, keys.flatMap((k) => k.hip)));
  tracks.push(new THREE.VectorKeyframeTrack('root.position', [0], start[rig.boneIndex.root].p.toArray()));
  rig.bones.forEach((b, i) => { b.position.copy(saved[i].p); b.quaternion.copy(saved[i].q); b.scale.copy(saved[i].s); });
  rig.scene.updateMatrixWorld(true);
  const clip = new THREE.AnimationClip('climb', CLIMB.duration, tracks);
  clip.userData = { name: 'climb', loop: true, duration: CLIMB.duration };
  return clip;
}
