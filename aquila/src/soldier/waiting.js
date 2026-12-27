// How bowmen stand while they wait for something to shoot at. The rig's one idle has a man with his feet apart and his arms hanging clear
// of his sides, which is well enough behind a shield but not for sixty men in shirts. So: three stances of their own, with the weight on
// one leg, breathing slowly. All of them keep the bow in the left hand, as every other clip of a bowman's does.
import * as THREE from 'three';
import { poser, recorder, rotX } from './ik.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const LEGS = ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'], arm = (s) => ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s];
const SLOW = { fps: 12 }; // (so little moves that a third of the usual pictures a second will do)
const NOCKED = 0.62; // the moment in the shooting clip when the arrow is on the string and not yet drawn
/** The stance of a man by a number of his own from 0 to 1, and whether he has an arrow left to nock. */
export const waits = (own, armed = true) => (own < 0.42 && armed ? 'b_nocked' : own < 0.72 ? 'b_belt' : 'b_strap');

export function waitClips(rig, { b_stand: idle, shoot }) {
  const P = poser(rig), { B, worldQ, worldP, setWorld, limb } = P, out = {}, over = recorder(rig, P, out);
  const ankle = rig.bonePos.foot_l.y, turn = (a) => new Q().setFromAxisAngle(new V3(0, 1, 0), a), about = (bone, q) => setWorld(B(bone), q.multiply(worldQ(B(bone))));
  const UPPER = ['pelvis', 'spine_01', 'spine_02', 'neck_01', 'Head', ...arm('l'), ...arm('r')];
  /** Weight on one leg: hips over it and tipped, the other foot out in front with its knee loose. free: the leg that rests. */
  const settle = (o, u, free, out1, fwd, yaw = 0) => {
    const k = free === 'l' ? 1 : -1, sway = Math.sin(u * Math.PI * 2) * 0.006, head = worldQ(B('Head'));
    const hip = worldP(B('pelvis')); hip.x = o.x - k * 0.04 + sway; hip.y += 0.012; hip.z = o.z - 0.02;
    B('pelvis').position.copy(B('pelvis').parent.worldToLocal(hip)); rig.scene.updateMatrixWorld(true);
    about('pelvis', turn(yaw).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -k * 0.05))); about('spine_01', new Q().setFromAxisAngle(new V3(0, 0, 1), k * 0.06)); about('spine_02', rotX(-0.02 + 0.012 * Math.sin(u * Math.PI * 4)));
    setWorld(B('Head'), head);
    const still = free === 'l' ? 'r' : 'l';
    limb('thigh_' + still, 'calf_' + still, 'foot_' + still, new V3(o.x - k * 0.075, ankle, o.z - 0.04), new V3(-k * 0.2, 0, 1), turn(-k * 0.3));
    limb('thigh_' + free, 'calf_' + free, 'foot_' + free, new V3(o.x + k * out1, ankle, o.z + fwd), new V3(k * 0.35, 0, 1), turn(k * 0.42));
  };
  /** The bow hanging from a slack left arm, close to the thigh, its stave fore and aft. */
  const slack = (o, u) => { const q = worldQ(B('hand_l')).multiply(rig.boneQuat.hand_l.clone().invert()); limb(...arm('l'), new V3(o.x + 0.235, o.y + 0.86 + 0.003 * Math.sin(u * Math.PI * 4), o.z + 0.07), new V3(0.35, 0, -1), q); };

  // a thumb in the belt
  over('b_belt', idle, [...UPPER, ...LEGS], (u, o) => {
    settle(o, u, 'l', 0.13, 0.13); slack(o, u);
    limb(...arm('r'), new V3(o.x - 0.2, o.y + 1.02, o.z + 0.075), new V3(-1, -0.1, -0.55), new Q().setFromEuler(new THREE.Euler(0.25, -0.55, -0.35)));
  }, { duration: 6.4, fps: 10, data: SLOW });
  // a hand on the strap of his quiver
  over('b_strap', idle, [...UPPER, ...LEGS], (u, o) => {
    settle(o, u, 'r', 0.15, 0.1); slack(o, u);
    limb(...arm('r'), new V3(o.x - 0.035, o.y + 1.235 + 0.004 * Math.sin(u * Math.PI * 4), o.z + 0.2), new V3(-0.8, -1, 0.1));
  }, { duration: 7.2, fps: 10, data: SLOW });
  // side-on, an arrow on the string, the bow held low: the arms as they are in the shooting clip, let down from the shoulders
  const at = (name) => { const t = shoot.tracks.find((x) => x.name === name); return Array.from(t.createInterpolant().evaluate(NOCKED)); };
  over('b_nocked', idle, [...UPPER, ...LEGS], (u, o) => {
    const head = worldQ(B('Head'));
    settle(o, u, 'l', 0.09, 0.2, -0.75);
    for (const n of [...arm('l'), ...arm('r')]) B(n).quaternion.fromArray(at(n + '.quaternion')); rig.scene.updateMatrixWorld(true);
    const rel = new M4().multiplyMatrices(B('hand_l').matrixWorld.clone().invert(), B('hand_r').matrixWorld);
    about('upperarm_l', rotX(0.62 + 0.015 * Math.sin(u * Math.PI * 4))); rig.scene.updateMatrixWorld(true);
    const want = new M4().multiplyMatrices(B('hand_l').matrixWorld, rel), p = new V3(), q = new Q(); want.decompose(p, q, new V3());
    limb(...arm('r'), p, new V3(-1, -0.35, -0.6), q.multiply(rig.boneQuat.hand_r.clone().invert()));
    setWorld(B('Head'), head);
  }, { duration: 5.6, fps: 10, data: SLOW });
  // (the string at the arrow's nock, and the arrow, which has a bone of its own)
  const own = shoot.tracks.filter((t) => /_leaf_l\./.test(t.name) && !/quaternion/.test(t.name) || /ring_04_leaf_l\.quaternion/.test(t.name)).map((t) => t.name);
  out.b_nocked.tracks = out.b_nocked.tracks.filter((t) => !own.includes(t.name));
  for (const name of own) { const v = at(name); out.b_nocked.tracks.push(name.endsWith('quaternion') ? new THREE.QuaternionKeyframeTrack(name, [0], v) : new THREE.VectorKeyframeTrack(name, [0], v)); }
  return out;
}
