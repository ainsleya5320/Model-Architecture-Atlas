// How the sword is held between blows. The library's man on his guard lets it hang out behind him to the right, where in a line of battle the next man
// stands; here the elbow comes in, the hand to the ribs, and the blade stands up beside his shoulder, behind the edge of his shield and clear of its rim.
import * as THREE from 'three';
import { poser, recorder } from './ik.js';

const V3 = THREE.Vector3;
/** From his right shoulder to his fist, and the way the blade points. */
export const TUCKED = { hand: new V3(-0.19, -0.3, 0.22), blade: new V3(-0.1, 0.9, 0.42).normalize() };

export function guardClips(rig, all) {
  const P = poser(rig), { B, worldP, limb, setWorld } = P, out = {}, over = recorder(rig, P, out), at = new V3(), y = new V3(), x = new V3(), m = new THREE.Matrix4(), z = new V3();
  over('guard', all.guard, ['upperarm_r', 'lowerarm_r', 'hand_r'], (u) => {
    const s = Math.sin(u * Math.PI * 2); at.copy(worldP(B('upperarm_r'))).add(TUCKED.hand); at.y += 0.008 * s; limb('upperarm_r', 'lowerarm_r', 'hand_r', at, new V3(-0.6, -1, -0.55));
    z.copy(TUCKED.blade); z.z += 0.03 * s; z.normalize(); y.copy(worldP(B('hand_r'))).sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x.crossVectors(y, z), y, z)));
  }, { data: { ...all.guard.userData, name: 'guard' } });
  // on the move his arm still swings, but about that same place, and the blade stays up
  const q = new THREE.Quaternion(), was = new V3();
  for (const [name, k] of [['walk', 0.72], ['jog', 0.6]]) over(name, all[name], ['upperarm_r', 'lowerarm_r', 'hand_r'], () => {
    was.copy(worldP(B('hand_r'))); q.copy(P.worldQ(B('hand_r'))); at.copy(worldP(B('upperarm_r'))).add(TUCKED.hand); at.z += name === 'jog' ? 0.06 : 0; at.lerp(was, 1 - k); limb('upperarm_r', 'lowerarm_r', 'hand_r', at, new V3(-0.6, -1, -0.55));
    const free = z.set(0, 0, 1).applyQuaternion(q).clone(); z.copy(TUCKED.blade); z.x -= 0.06; z.normalize().lerp(free, (1 - k) * 0.35).normalize(); y.copy(worldP(B('hand_r'))).sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(x.crossVectors(y, z), y, z)));
  }, { fps: 30, data: { ...all[name].userData, name } });
  out.guardLoose = new THREE.AnimationClip('guardLoose', all.guard.duration, all.guard.tracks); out.guardLoose.userData = { ...all.guard.userData, name: 'guardLoose' };
  return out;
}
