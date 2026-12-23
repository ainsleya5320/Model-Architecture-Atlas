// Getting into the saddle without stirrups, which nobody has yet: up to the horse's side, hands on the saddle, a spring, and the
// far leg over its back. Getting down is the same thing backwards. Made in code, like the work in labour.js, for the player only.
import * as THREE from 'three';
import { poser, rotX } from './ik.js';
import { mirrored } from './mirror.js';

const V3 = THREE.Vector3;
export const VAULT = { up: 1.0, down: 0.85 }; // seconds
const DROP = 0.62; // roughly how far the ground is below where his feet would be if he stood in his seat
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/** Smoothly through points [u, value...]. */
const along = (keys, u) => { let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], k = ease((u - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k); };

// the way his body goes, seen from the saddle: out to the horse's left, forward, how high (0 on the ground, 1 in the seat), and which way he faces
const WAY = [[0, 0.64, 0.06, 0, -1.35], [0.3, 0.6, 0.04, 0, -1.35], [0.6, 0.2, 0.02, 1.32, -0.75], [0.82, 0, 0, 1, 0], [1, 0, 0, 1, 0]];
const OVER = [[0.3, 0.62, -DROP, -0.12], [0.45, 0.66, 0.2, -0.62], [0.6, 0.1, 1.3, -0.78], [0.74, -0.42, 0.75, -0.42], [0.86, -0.4, 0.2, 0.05], [1, -0.4, 0.2, 0.05]]; // his right foot
const NEAR = [[0.3, 0.56, -DROP, 0.18], [0.5, 0.62, -0.02, 0.06], [0.8, 0.42, 0.2, 0.08], [1, 0.4, 0.2, 0.05]]; // and his left

/** Where he is, u of the way up (0 to 1): fills out.x, out.z, out.h, out.yaw. side: 1 from the horse's left, -1 from its right. */
export function vaultWay(u, side, out) { const [x, z, h, yaw] = along(WAY, u); out.x = x * side; out.z = z; out.h = h; out.yaw = yaw * side; return out; }

export function vaultClips(rig, all) {
  const { B, worldQ, worldP, setWorld, limb, borrow } = poser(rig);
  const clip = borrow(() => {
    const N = 30, times = [], hips = [], keys = new Map(rig.bones.map((b) => [b.name, []])), way = {};
    const take = (src) => { for (const t of src.tracks) { const [node, prop] = t.name.split('.'), b = rig.bones[rig.boneIndex[node]]; b?.[prop]?.fromArray(t.createInterpolant().evaluate(0)); } rig.scene.updateMatrixWorld(true); };
    const snap = () => rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
    take(all.m_stand); const seated = snap();
    const ankle = rig.bonePos.foot_l.y;
    for (let i = 0; i <= N; i++) {
      const u = i / N; vaultWay(u, 1, way); take(all.stand); take(all.b_stand);
      const o = worldP(B('root')), y0 = way.h < 1e-3 ? -DROP : -DROP * (1 - way.h), c = Math.cos(way.yaw), s = Math.sin(way.yaw);
      /** A place given from the saddle, as he sees it. */
      const here = ([x, y, z]) => { const dx = x - way.x, dz = z - way.z; return new V3(o.x + c * dx - s * dz, o.y + y - y0, o.z + s * dx + c * dz); };
      const aim = (x, z) => new V3(c * x - s * z, 0, s * x + c * z);
      const crouch = 0.17 * ease(u / 0.24) * (1 - ease((u - 0.28) / 0.1)), air = ease((u - 0.3) / 0.16), over = ease((u - 0.38) / 0.16) * (1 - ease((u - 0.6) / 0.24));
      B('pelvis').position.copy(B('pelvis').parent.worldToLocal(worldP(B('pelvis')).add(new V3(0, -crouch, 0.05 * crouch)))); rig.scene.updateMatrixWorld(true);
      const lean = (bone, a) => setWorld(B(bone), rotX(a).multiply(worldQ(B(bone))));
      lean('pelvis', 0.5 * over); lean('spine_01', 0.22 * ease(u / 0.2) * (1 - air) + 0.5 * over); lean('neck_01', -0.35 * over);
      // two short steps up to the horse, then off the ground with both feet
      const step = (from, to) => 0.09 * Math.sin(Math.PI * Math.max(0, Math.min(1, (u - from) / (to - from))));
      const R = along(OVER, Math.max(0.3, u)), L = along(NEAR, Math.max(0.3, u)); R[1] += ankle + step(0, 0.13); L[1] += ankle + step(0.11, 0.24);
      limb('thigh_l', 'calf_l', 'foot_l', here(L), aim(0.25, 0.3).add(new V3(0.1, 0, 0.7)), rotX(0.7 * air * (1 - ease((u - 0.7) / 0.2))));
      limb('thigh_r', 'calf_r', 'foot_r', here(R), aim(-0.5, 0.2).add(new V3(-0.4, -0.3, 0.3)), rotX(1.1 * over));
      // the left hand on the front of the saddle, the right on the back of it until the leg comes over
      const on = ease((u - 0.06) / 0.16), offL = ease((u - 0.78) / 0.18), offR = ease((u - 0.54) / 0.1);
      for (const [side, at, off, pole] of [['l', [0.08, 1.02, 0.36], offL, [0.6, -1, -0.3]], ['r', [0.1, 1.0, -0.2], offR, [-0.7, -1, -0.3]]]) {
        const now = worldP(B('hand_' + side)), to = here(at); limb('upperarm_' + side, 'lowerarm_' + side, 'hand_' + side, now.clone().lerp(to, on * (1 - off)), new V3(...pole));
      }
      const w = ease((u - 0.66) / 0.3); if (w > 0) rig.bones.forEach((b, k) => { b.quaternion.slerp(seated[k].q, w); if (b.name === 'pelvis') b.position.lerp(seated[k].p, w); });
      rig.scene.updateMatrixWorld(true);
      times.push(u); hips.push(...B('pelvis').position.toArray()); for (const b of rig.bones) keys.get(b.name).push(...b.quaternion.toArray());
    }
    const out = new THREE.AnimationClip('vault', 1, [...rig.bones.map((b) => new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, keys.get(b.name))), new THREE.VectorKeyframeTrack('pelvis.position', times, hips)]);
    out.userData = { name: 'vault', loop: false, duration: 1 };
    return out;
  });
  return { vault: clip, vaultR: mirrored(rig, clip, 'vaultR', 30) };
}
