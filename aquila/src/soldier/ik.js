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

/** Returns over(name, src, posed, pose, options), which makes a clip out of another by posing some of its bones, and puts it in `out`. P: what poser gave. */
export function recorder(rig, P, out) {
  const { B, worldP, borrow } = P;
  /** Samples `src` and hands each frame to `pose`, recording the bones named. */
  return function over(name, src, posed, pose, { duration = src.duration, fps = 20, data = {} } = {}) {
    borrow(() => {
      const mixer = new THREE.AnimationMixer(rig.scene), act = mixer.clipAction(src);
      act.play();
      const n = Math.max(2, Math.round(duration * fps)), times = [], keys = [], hips = [];
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        // (from the top each time: the mixer leaves alone any bone whose value has not changed)
        mixer.setTime(0); act.reset(); mixer.setTime(Math.min(u * src.duration, src.duration - 1e-4));
        for (const t of src.tracks) { const [node, prop] = t.name.split('.'); if (posed.includes(node) || node === 'pelvis') { const v = t.createInterpolant().evaluate(Math.min(u * src.duration, src.duration - 1e-4)); if (prop === 'quaternion') B(node).quaternion.fromArray(v); else if (prop === 'position') B(node).position.fromArray(v); } }
        rig.scene.updateMatrixWorld(true);
        pose(u, worldP(B('root')));
        times.push(u * duration); hips.push(...B('pelvis').position.toArray());
        keys.push(Object.fromEntries(posed.map((b) => [b, B(b).quaternion.toArray()])));
      }
      act.stop(); mixer.uncacheClip(src);
      const stretch = duration / src.duration;
      const tracks = src.tracks.filter((t) => { const [node, prop] = t.name.split('.'); return !(posed.includes(node) && prop === 'quaternion') && !(node === 'pelvis' && prop === 'position'); }).map((t) => { const c = t.clone(); c.times = c.times.map((x) => x * stretch); return c; });
      for (const b of posed) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, keys.flatMap((k) => k[b])));
      tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, hips));
      const clip = new THREE.AnimationClip(name, duration, tracks);
      clip.userData = { name, loop: true, duration, ...data };
      out[name] = clip;
    });
  };
}
