// The player's cavalry spear, in the saddle: carried upright, held ready, driven home under the arm or over it, and couched.
// Made in code like the work in labour.js, on top of the ordinary riding clips (his seat has to be the one he will have when they are played).
import * as THREE from 'three';
import { poser, recorder, rotX } from './ik.js';

const V3 = THREE.Vector3, ARM = ['upperarm_r', 'lowerarm_r', 'hand_r'];
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/** What he does with the spear out in place of the ordinary clips. */
export const WITH_LANCE = { stand: 'x_carry', guard: 'x_ready', block: 'x_block', thrust: 'x_thrust', overhead: 'x_overhead', hit: 'x_hit', hitHead: 'x_hitHead', stagger: 'x_stagger', bash: 'x_block' };
export const TAKE = { time: 0.55, has: 0.42 }; // taking it up from where it hangs by the saddle: how long, and how far in his hand closes on it

export function lanceClips(rig, all) {
  const P = poser(rig), { B, worldQ, worldP, setWorld, limb } = P, out = {}, over = recorder(rig, P, out);
  const lean = (bone, a) => setWorld(B(bone), rotX(a).multiply(worldQ(B(bone))));
  /** The fist at `at` from the shoulder (x out to his right, y up, z forward), the elbow towards `pole`, and the point along `to`. */
  const hold = (at, pole, to) => {
    const s = worldP(B('upperarm_r')); limb(...ARM, new V3(Math.min(s.x, worldP(B('root')).x - 0.17) - at[0], s.y + at[1], s.z + at[2]), new V3(-pole[0], pole[1], pole[2]));
    const z = new V3(-to[0], to[1], to[2]).normalize(), y = worldP(B('hand_r')).sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z));
    if (y.lengthSq() < 1e-3) y.set(-1, 0, 0).addScaledVector(z, z.x); y.normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  /** Poses: where the fist is, where the elbow goes, where the point looks. */
  const CARRY = [[0.17, -0.34, 0.25], [0.7, -1, -0.5], [0.05, 1, 0.13]], READY = [[0.13, -0.3, 0.2], [0.7, -0.7, -0.9], [-0.02, 0.2, 1]];
  const LOW = [[0.13, -0.26, 0.0], [0.7, -0.4, -1], [-0.05, -0.2, 1]], LOW_OUT = [[0.03, -0.16, 0.5], [0.8, -1, -0.1], [-0.05, -0.3, 1]];
  const HIGH = [[0.16, 0.2, -0.1], [1, -0.15, -0.5], [-0.05, -0.28, 1]], HIGH_OUT = [[0.03, 0.06, 0.5], [1, -0.1, -0.2], [-0.05, -0.5, 1]];
  const COUCH = [[0.15, -0.17, 0.2], [1, -0.3, -0.7], [0.13, 0.015, 1]];
  const at = (a, b, k) => hold(...a.map((v, i) => mix(v, b[i], k)));
  const bob = (p, u, y, z = 0) => { const s = Math.sin(u * Math.PI * 2); return [[p[0][0], p[0][1] + y * s, p[0][2] + z * s], p[1], p[2]]; };
  over('x_carry', all.m_stand, ARM, (u) => hold(...bob(CARRY, u, 0.006)));
  over('x_ready', all.m_guard, ARM, (u) => hold(...bob(READY, u, 0.012)));
  over('x_couch', all.m_stand, ['spine_01', 'neck_01', ...ARM], (u) => { lean('spine_01', 0.06); lean('neck_01', -0.1); hold(...bob(COUCH, u, 0.006)); });
  over('x_block', all.m_block, ARM, () => hold(...READY), { data: { ...all.m_block.userData } });
  for (const k of ['hit', 'hitHead', 'stagger']) over('x_' + k, all['m_' + k], ARM, (u) => at(READY, CARRY, 0.35 * Math.sin(Math.PI * u)), { data: { ...all['m_' + k].userData } });
  // a thrust: back from the ready, out with the weight of the body, and home again
  for (const [name, src, back, out_] of [['x_thrust', all.m_thrust, LOW, LOW_OUT], ['x_overhead', all.m_overhead, HIGH, HIGH_OUT]]) {
    const d = src.userData;
    over(name, src, ['spine_01', ...ARM], (u) => {
      const t = u * src.duration, drawn = ease(t / d.chamber), go = ease((t - d.chamber) / (d.hit - d.chamber)), rest = ease((t - d.hit - 0.12) / 0.42);
      lean('spine_01', (0.2 * go - 0.06 * drawn) * (1 - rest));
      if (rest > 0) at(out_, READY, rest); else if (go > 0) at(back, out_, go); else at(READY, back, drawn);
    }, { fps: 30, data: { ...d } });
  }
  // down to where it hangs behind his knee, and up with it
  const HANG = [[0.14, -0.52, -0.12], [0.6, -0.5, -1], [0.1, 0.75, -0.66]];
  over('x_take', all.m_stand, ['spine_01', ...ARM], (u) => { const k = u < TAKE.has ? ease(u / TAKE.has) : 1 - ease((u - TAKE.has) / (1 - TAKE.has)); lean('spine_01', 0.1 * k); at(CARRY, HANG, k); }, { duration: TAKE.time, fps: 30, data: { loop: false } });
  return out;
}
