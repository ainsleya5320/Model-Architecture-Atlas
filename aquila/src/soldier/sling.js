// Slingers: the sling itself, the bag of shot, and the clip in which one is whirled about the head and let go.
//
// The sling is hung from a spare finger-tip bone of the right hand. At rest it hangs in line with his arm; in the clip that
// bone is moved by itself, so that the cords swing round the hand. (The bow borrows bones of the left hand the same way.)
import * as THREE from 'three';
import { TINT } from './meshbuilder.js';
import { poser, recorder } from './ik.js';
import { SHOOT } from './archery.js';
import * as kit from './kit.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const BONE = 'pinky_04_leaf_r', PALM = new V3(-0.8, 1.441, -0.036), OUT = new V3(-1, 0, 0), LONG = 0.56;
const CORD = [0.86, 0.78, 0.62];

/** Call once on a freshly loaded rig, in its rest pose: how the borrowed bone sits (see prepareArchery). */
export function prepareSling(rig) {
  const i = rig.boneIndex[BONE]; rig.scene.updateMatrixWorld(true);
  (rig.hung ||= []).push(rig.boneIndex[BONE]);
  rig.sling = { fix: new M4().multiplyMatrices(rig.bones[i].matrixWorld, rig.skeleton.boneInverses[i]).invert() };
}

/** Two cords and a pouch, from the palm outward. */
export function sling(mb) {
  const fix = mb.rig.sling.fix, at = (d, w) => new V3(PALM.x - d, PALM.y + w, PALM.z);
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([at(0, 0), at(LONG * 0.45, s * 0.013), at(LONG * 0.88, s * 0.022), at(LONG, s * 0.006)]);
    mb.add(new THREE.TubeGeometry(c, 8, 0.0042, 4).applyMatrix4(fix), BONE, 'cloth', TINT.none, [0.2, 2], CORD);
  }
  mb.add(new THREE.SphereGeometry(1, 8, 6).scale(0.052, 0.027, 0.02).translate(PALM.x - LONG, PALM.y, PALM.z).applyMatrix4(fix), BONE, 'leather', TINT.none, [0.4, 0.4]);
}

/** The bag of shot, hung from his belt. */
export function bag(mb) {
  const m = kit.place([0.215, 0.9, 0.03], [0, 0, 0.12]);
  mb.add(new THREE.SphereGeometry(1, 12, 8).scale(0.04, 0.12, 0.1).applyMatrix4(m), 'pelvis', 'cloth', TINT.none, [1.6, 1.4], [0.62, 0.5, 0.34]);
  mb.add(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.047, 0.075, 0.108).translate(0, 0.048, 0).applyMatrix4(m), 'pelvis', 'cloth', TINT.none, [1.2, 0.8], [0.52, 0.41, 0.28]);
}

const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
/** A path through points at given times, eased from each to the next. */
const along = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b] = keys[i + 1]; return a.clone().lerp(b, ease((t - t0) / (t1 - t0))); };
const turnOf = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b] = keys[i + 1]; return a + (b - a) * ease((t - t0) / (t1 - t0)); };

/** The clip. It lasts as long as a bowshot, and lets go at the same moment, so the rules need not know the difference. */
export function slingClip(rig, idle) {
  const P = poser(rig), { B, worldQ, worldP, setWorld, limb } = P, out = {}, T = SHOOT.duration, HIT = SHOOT.hit, FPS = 30;
  const arm = (s) => ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s], BACK = ['pelvis', 'spine_01', 'spine_03', 'neck_01', 'Head'];
  const right = along([[0, new V3(-0.3, 0.98, 0.1)], [0.26, new V3(-0.24, 1.12, 0.26)], [0.5, new V3(-0.24, 1.93, 0.02)], [HIT - 0.17, new V3(-0.3, 1.94, -0.14)], [HIT, new V3(-0.16, 1.88, 0.42)], [HIT + 0.24, new V3(-0.04, 1.12, 0.48)], [T, new V3(-0.3, 0.98, 0.1)]]);
  const left = along([[0, new V3(0.3, 0.98, 0.1)], [0.26, new V3(0.16, 1.1, 0.5)], [0.6, new V3(0.24, 1.5, 0.66)], [HIT - 0.12, new V3(0.26, 1.46, 0.62)], [HIT + 0.2, new V3(0.4, 1.12, 0.02)], [T, new V3(0.3, 0.98, 0.1)]]);
  const twist = turnOf([[0, 0], [0.55, -0.85], [HIT - 0.17, -1.0], [HIT + 0.05, 0.3], [HIT + 0.3, 0.42], [T, 0]]);
  const whirl = new V3(), down = new V3(), pos = [], quat = [], times = [], m = new M4(), p = new V3(), q = new Q(), s = new V3(), yaw = (a) => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
  const bi = rig.boneIndex[BONE], back = new M4().multiplyMatrices(rig.sling.fix.clone().invert(), rig.skeleton.boneInverses[bi].clone().invert());
  recorder(rig, P, out)('sling', idle, [...BACK, ...arm('l'), ...arm('r')], (u, o) => {
    const t = u * T, head = worldQ(B('Head')), neck = worldQ(B('neck_01')), a = twist(t);
    setWorld(B('pelvis'), yaw(a * 0.5).multiply(worldQ(B('pelvis')))); rig.scene.updateMatrixWorld(true);
    setWorld(B('spine_01'), yaw(a * 0.25).multiply(worldQ(B('spine_01')))); setWorld(B('spine_03'), yaw(a * 0.25).multiply(worldQ(B('spine_03'))));
    setWorld(B('neck_01'), worldQ(B('neck_01')).slerp(neck, 0.5)); setWorld(B('Head'), head);
    const h = right(t).add(o), g = left(t).add(o);
    // a hand's breadth of circle with every turn of the shot
    const spin = Math.min(1, Math.max(0, (t - 0.42) / (HIT - 0.42))), alpha = Math.PI * 2 * 2.3 * (Math.pow(spin, 1.5) - 1), on = ease((t - 0.36) / 0.2) * (1 - ease((t - HIT) / 0.05));
    h.x += Math.sin(alpha) * 0.05 * on; h.z += Math.cos(alpha) * 0.05 * on;
    limb(...arm('l'), g, new V3(0.7, -1, -0.2)); limb(...arm('r'), h, new V3(-1, -0.35, -0.3));
    // the cords: hanging, held out to be loaded, whirled, and flung out after the shot
    const palm = PALM.clone().applyMatrix4(m.multiplyMatrices(B('hand_r').matrixWorld, rig.skeleton.boneInverses[rig.boneIndex.hand_r]));
    const rest = OUT.clone().transformDirection(m); // (in line with his arm, as it hangs in every other clip)
    whirl.set(Math.sin(alpha), 0.1, Math.cos(alpha)).normalize(); down.set(0.05, -1, 0.12).normalize();
    let dir = rest;
    if (t < 0.36) dir = rest.clone().lerp(worldP(B('hand_l')).sub(palm).normalize(), ease(t / 0.24)).normalize();
    else if (t < HIT) dir = worldP(B('hand_l')).sub(palm).normalize().lerp(whirl, ease((t - 0.36) / 0.16)).normalize();
    else { const f = t - HIT; dir = new V3(Math.sin(f * 7) * 0.8, 0.1 - f * 2.2, 1 - f * 1.2).normalize().lerp(down, ease((f - 0.15) / 0.3)).lerp(rest, ease((f - 0.5) / 0.4)).normalize(); }
    const X = new M4().compose(palm, q.setFromUnitVectors(OUT, dir), s.setScalar(1)).multiply(new M4().makeTranslation(-PALM.x, -PALM.y, -PALM.z));
    const bone = B(BONE); X.multiply(back).premultiply(m.copy(bone.parent.matrixWorld).invert()).decompose(p, q, s);
    if (quat.length && q.dot(new Q().fromArray(quat, quat.length - 4)) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    times.push(t); pos.push(p.x, p.y, p.z); quat.push(q.x, q.y, q.z, q.w);
  }, { duration: T, fps: FPS, data: { loop: false, hit: HIT } });
  const c = out.sling; c.tracks = c.tracks.filter((t) => t.name.split('.')[0] !== BONE);
  c.tracks.push(new THREE.VectorKeyframeTrack(BONE + '.position', times, pos), new THREE.QuaternionKeyframeTrack(BONE + '.quaternion', times, quat));
  return c;
}
