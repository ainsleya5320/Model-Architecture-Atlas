// Archery: the bow and quiver an archer carries, and the clip in which he nocks, draws and looses.
//
// The rig has no bow animation, so the clip is made here: the arms are placed by two-bone IK for a
// few key poses and the mixer interpolates between them. Two spare finger-tip bones of the left
// hand are borrowed to carry the nocking point of the string and the arrow, so the string bends
// back to the drawing hand and an arrow lies on it until the loose.
import * as THREE from 'three';
import { TINT } from './meshbuilder.js';
import { tileUV } from './atlas.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const NOCK_BONE = 'pinky_04_leaf_l', ARROW_BONE = 'ring_04_leaf_l';
const GRIP = new V3(0.8, 1.441, -0.036); // the bow hand's palm in the bind pose (arm straight out along +X)
const BRACE = 0.15, HALF = 0.6; // string's distance from the grip, and half the bow's height
const ARROW = 0.74;
export const SHOOT = { duration: 2.2, hit: 1.25 };

const boneOf = (rig, n) => rig.bones[rig.boneIndex[n]];

/** The line of a stave through its grip at x: bend is how far its tips curl away again, as those of a bow of horn and sinew do. */
function stave(x, y, z, bend = 0) { const pts = []; for (let i = 0; i <= 16; i++) { const s = i / 8 - 1, a = Math.abs(s); pts.push(new V3(x - BRACE * (1.2 + 0.25 * bend) * a * a + 0.07 * a ** 6 + bend * (0.05 * Math.sin(Math.PI * a) + 0.045 * a ** 5), y + HALF * s, z)); } return pts; }
const YEW = [0.9, 0.8, 0.62];
/** The same bow, strung, on his back beside the quiver. */
export function slungBow(mb, { wood = YEW, bend = 0, bind = null, thick = 1 } = {}, at = null) {
  const m = at || new M4().compose(new V3(-0.01, 1.24, -0.205), new Q().setFromEuler(new THREE.Euler(0.05, 0, -0.4)), new V3(1, 1, 1)), pts = stave(0.09, 0, 0, bend);
  mb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012 * thick, 6).applyMatrix4(m), 'spine_03', 'wood', TINT.none, [0.2, 3], wood);
  if (bind) for (const y of BANDS) mb.add(band(pts, y, thick).applyMatrix4(m), 'spine_03', 'cloth', TINT.none, [0.3, 0.1], bind);
  mb.add(new THREE.CylinderGeometry(0.0145 * thick, 0.0145 * thick, 0.11, 8).translate(0.09, 0, 0).applyMatrix4(m), 'spine_03', 'leather', TINT.none, [0.3, 0.3]);
  mb.add(new THREE.CylinderGeometry(0.0028 * thick, 0.0028 * thick, HALF * 2, 4).translate(pts[0].x, 0, 0).applyMatrix4(m), 'spine_03', 'leather', TINT.none, [0.2, 0.2], [0.85, 0.8, 0.7]);
}

/** Adds the bow (in the left hand), its string and the arrow that appears on it. */
const BANDS = [-0.93, -0.6, -0.22, 0.22, 0.6, 0.93], band = (pts, y, k = 1) => { const p = pts[Math.round((y + 1) * 8)]; return new THREE.CylinderGeometry(0.0142 * k, 0.0142 * k, 0.026, 8).translate(p.x, p.y, p.z); };
export function bow(mb, { wood = YEW, bend = 0, bind = null } = {}) {
  const rig = mb.rig, hand = mb.bone('hand_l');
  // stave: a shallow curve with the tips swept forward a little
  const pts = stave(GRIP.x + 0.03, GRIP.y, GRIP.z, bend);
  mb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.012, 6), 'hand_l', 'wood', TINT.none, [0.2, 3], wood);
  if (bind) for (const y of BANDS) mb.add(band(pts, y), 'hand_l', 'cloth', TINT.none, [0.3, 0.1], bind);
  // grip binding
  mb.add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.11, 6).translate(GRIP.x + 0.03, GRIP.y, GRIP.z), 'hand_l', 'leather', TINT.none, [0.3, 0.3]);
  // string: three rings, the middle one riding on the nock bone
  const tipX = pts[0].x, fix = rig.archery.nockFix, nock = mb.bone(NOCK_BONE), p = new V3(), n = new V3(), r = 0.0028, uv = tileUV('leather', 0.5, 0.5);
  const base = mb.count, ys = [-HALF, 0, HALF], xs = [tipX, GRIP.x - BRACE, tipX];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
    const a = (j / 4) * Math.PI * 2;
    n.set(Math.cos(a), 0, Math.sin(a)); p.set(xs[k] + n.x * r, GRIP.y + ys[k], GRIP.z + n.z * r);
    if (k === 1) p.applyMatrix4(fix);
    mb.vertex(p, n, uv, k === 1 ? nock : hand, TINT.none, [0.85, 0.8, 0.7]);
  }
  for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) { const a = base + k * 4 + j, b = base + k * 4 + ((j + 1) % 4); mb.quad(a, b, b + 4, a + 4); }
  // the arrow, modelled along +Z from its nock; its bone is scaled to nothing except while drawing
  const toBind = new M4().copy(rig.skeleton.boneInverses[rig.boneIndex[ARROW_BONE]]).invert();
  for (const g of arrowParts()) mb.add(g.geometry.applyMatrix4(toBind), ARROW_BONE, g.tile, TINT.none, [0.2, 0.2], g.color);
}

/** Shaft, head and fletching of one arrow, lying along +Z with the nock at the origin. Also used for arrows in flight. */
export function arrowParts() {
  const shaft = new THREE.CylinderGeometry(0.0045, 0.0045, ARROW, 5).rotateX(Math.PI / 2).translate(0, 0, ARROW / 2);
  const head = new THREE.ConeGeometry(0.011, 0.05, 4).rotateX(Math.PI / 2).translate(0, 0, ARROW + 0.02);
  const vane = (roll) => new THREE.PlaneGeometry(0.045, 0.11).rotateY(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.0225, 0.09).rotateZ(roll);
  return [
    { geometry: shaft, tile: 'wood', color: [1.5, 1.35, 1.0] }, { geometry: head, tile: 'steel', color: [0.7, 0.7, 0.72] },
    ...[0, 2.094, 4.189].map((a) => ({ geometry: vane(a), tile: 'cloth', color: [0.95, 0.93, 0.88] })),
  ];
}

/** A quiver slung across the back with a sheaf of arrows in it. */
export function quiver(mb) {
  const m = new M4().compose(new V3(-0.06, 1.3, -0.17), new Q().setFromEuler(new THREE.Euler(0.12, 0, 0.5)), new V3(1, 1, 1));
  mb.add(new THREE.CylinderGeometry(0.052, 0.04, 0.52, 8).applyMatrix4(m), 'spine_03', 'leather', TINT.none, [1, 1]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.026, z = Math.sin(a) * 0.026;
    mb.add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.2, 4).translate(x, 0.34, z).applyMatrix4(m), 'spine_03', 'wood', TINT.none, [0.2, 0.2], [1.5, 1.35, 1.0]);
    mb.add(new THREE.PlaneGeometry(0.04, 0.1).translate(x, 0.39, z).rotateY(a).applyMatrix4(m), 'spine_03', 'cloth', TINT.none, [0.2, 0.2], [0.95, 0.93, 0.88]);
  }
  // the strap across the chest
  const strap = new THREE.TorusGeometry(0.2, 0.012, 4, 20).scale(0.95, 1.25, 0.72).applyMatrix4(new M4().compose(new V3(0, 1.27, -0.01), new Q().setFromEuler(new THREE.Euler(0, 0, 0.62)), new V3(1, 1, 1)));
  mb.add(strap, (pt) => mb.nearestWeights(pt), 'leather', TINT.none, [2, 0.2]);
}

/**
 * Builds the shooting clip. `idle` is the standing clip the rest of the body keeps (already built for
 * a man with nothing on his left arm). The archer stands side-on to his mark, which lies along +Z.
 */
export function shootClip(rig, idle) {
  const B = (n) => boneOf(rig, n);
  const ARMS = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'], POSED = ['pelvis', 'neck_01', 'Head', ...ARMS];
  const mixer = new THREE.AnimationMixer(rig.scene);
  const saved = rig.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  const act = mixer.clipAction(idle); act.play(); mixer.setTime(0); rig.scene.updateMatrixWorld(true);
  const start = Object.fromEntries(rig.bones.map((b) => [b.name, b.quaternion.clone()]));
  const worldQ = (b) => b.getWorldQuaternion(new Q()), worldP = (b) => b.getWorldPosition(new V3());
  const headQ = worldQ(B('Head')), neckQ = worldQ(B('neck_01'));
  const setWorld = (b, q) => { b.quaternion.copy(worldQ(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
  const len = (a, b) => rig.bonePos[a].distanceTo(rig.bonePos[b]);

  /** Points an arm's two bones so that the hand reaches `target`, the elbow leaning towards `pole`. */
  function reach(side, target, pole) {
    const up = B('upperarm_' + side), lo = B('lowerarm_' + side), hand = B('hand_' + side), axis = new V3(side === 'l' ? 1 : -1, 0, 0);
    const l1 = len('upperarm_' + side, 'lowerarm_' + side), l2 = len('lowerarm_' + side, 'hand_' + side);
    const S = worldP(up), to = target.clone().sub(S), d = Math.min(to.length(), (l1 + l2) * 0.999), dir = to.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = S.clone().addScaledVector(dir, along).addScaledVector(bend, out), H = S.clone().addScaledVector(dir, d);
    const aim = (bone, name, from, at) => setWorld(bone, new Q().setFromUnitVectors(axis, at.clone().sub(from).normalize()).multiply(rig.boneQuat[name]));
    aim(up, 'upperarm_' + side, S, E); aim(lo, 'lowerarm_' + side, E, H);
    setWorld(hand, new Q().setFromUnitVectors(axis, H.clone().sub(E).normalize()).multiply(rig.boneQuat['hand_' + side]));
  }
  /** One key pose: body turned by `yaw`, bow hand and drawing hand at the given points. Returns local quaternions. */
  function pose(yaw, bowHand, drawHand) {
    for (const b of rig.bones) b.quaternion.copy(start[b.name]);
    rig.scene.updateMatrixWorld(true);
    setWorld(B('pelvis'), new Q().setFromAxisAngle(new V3(0, 1, 0), yaw).multiply(worldQ(B('pelvis'))));
    rig.scene.updateMatrixWorld(true);
    // the head stays on the mark; the neck takes half the turn
    setWorld(B('neck_01'), worldQ(B('neck_01')).slerp(neckQ, 0.5)); setWorld(B('Head'), headQ.clone());
    reach('l', bowHand, new V3(0.3, -1, 0));
    // the drawing arm is placed by its fingers, which hook the string: the elbow stands out behind the back
    const want = drawHand.clone(), got = new V3();
    for (let i = 0; i < 5; i++) {
      reach('r', want, new V3(1, 0.3, -0.35));
      got.copy(fingerBind).applyMatrix4(new M4().multiplyMatrices(B('hand_r').matrixWorld, invHandR));
      want.add(drawHand).sub(got);
    }
    return Object.fromEntries(POSED.map((n) => [n, B(n).quaternion.toArray()]));
  }
  const fingerBind = rig.bonePos.hand_r.clone().add(new V3(-0.085, 0, 0)), invHandR = rig.skeleton.boneInverses[rig.boneIndex.hand_r];
  const aimPt = new V3(0.0, 1.48, 0.84), nockPt = new V3(0.15, 1.2, 0.62);
  const A = Object.fromEntries(POSED.map((n) => [n, start[n].toArray()]));
  const N = pose(-0.95, nockPt, nockPt.clone().add(new V3(-0.04, 0.02, -0.14)));
  const D = pose(-1.45, aimPt, new V3(-0.05, 1.47, 0.05)); // drawn to the corner of the jaw
  const R = pose(-1.45, aimPt, new V3(-0.05, 1.49, -0.07));
  const keys = [[0, A], [0.55, N], [1.02, D], [SHOOT.hit, D], [SHOOT.hit + 0.09, R], [1.72, N], [SHOOT.duration, A]];
  act.stop(); mixer.uncacheClip(idle);

  const tracks = idle.tracks.filter((t) => !POSED.includes(t.name.split('.')[0])).map((t) => t.clone());
  for (const n of POSED) tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', keys.map((k) => k[0]), keys.flatMap((k) => k[1][n])));
  let clip = new THREE.AnimationClip('shoot', SHOOT.duration, tracks);

  // Second pass: play that clip and, frame by frame, put the nocking point and the arrow where the hands are.
  for (const b of rig.bones) b.quaternion.copy(start[b.name]);
  const nock = B(NOCK_BONE), arrow = B(ARROW_BONE), handL = B('hand_l'), handR = B('hand_r');
  nock.quaternion.copy(saved[rig.boneIndex[NOCK_BONE]].q); arrow.quaternion.copy(saved[rig.boneIndex[ARROW_BONE]].q);
  const invHandL = rig.skeleton.boneInverses[rig.boneIndex.hand_l], invNock = rig.skeleton.boneInverses[rig.boneIndex[NOCK_BONE]];
  rig.scene.updateMatrixWorld(true);
  // the point (in bind space) that the string's middle ring was authored at, and that point as the nock bone sees it
  const stringBind = new V3(GRIP.x - BRACE, GRIP.y, GRIP.z), nockLocal = stringBind.clone().applyMatrix4(rig.archery.nockFix).applyMatrix4(invNock).applyQuaternion(nock.quaternion);
  const drawBind = fingerBind; // the drawing hand's fingers
  const a2 = mixer.clipAction(clip); a2.play();
  const times = [], np = [], ap = [], aq = [], as = [];
  const m = new M4(), p = new V3(), q = new Q(), s = new V3(), z = new V3(0, 0, 1);
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  for (let t = 0; t <= SHOOT.duration + 1e-6; t += 1 / 30) {
    mixer.setTime(Math.min(t, SHOOT.duration - 1e-4)); rig.scene.updateMatrixWorld(true);
    const restPt = stringBind.clone().applyMatrix4(m.multiplyMatrices(handL.matrixWorld, invHandL));
    const bowPt = GRIP.clone().add(new V3(0.03, 0.012, 0)).applyMatrix4(m.multiplyMatrices(handL.matrixWorld, invHandL));
    const fingers = drawBind.clone().applyMatrix4(m.multiplyMatrices(handR.matrixWorld, invHandR));
    // the hand takes the string as the arms come up, and lets it go at the loose
    const held = t < SHOOT.hit ? smooth((t - 0.42) / 0.14) : 1 - smooth((t - SHOOT.hit) / 0.04);
    const at = restPt.clone().lerp(fingers, held);
    times.push(t);
    p.copy(at).applyMatrix4(m.copy(nock.parent.matrixWorld).invert()).sub(nockLocal); np.push(p.x, p.y, p.z);
    const on = t > 0.5 && t < SHOOT.hit ? 1 : 0;
    m.compose(at, q.setFromUnitVectors(z, bowPt.clone().sub(at).normalize()), s.setScalar(on ? 1 : 1e-4)).premultiply(new M4().copy(arrow.parent.matrixWorld).invert()).decompose(p, q, s);
    ap.push(p.x, p.y, p.z); aq.push(q.x, q.y, q.z, q.w); as.push(s.x, s.y, s.z);
  }
  a2.stop(); mixer.uncacheClip(clip);
  rig.bones.forEach((b, i) => { b.position.copy(saved[i].p); b.quaternion.copy(saved[i].q); b.scale.copy(saved[i].s); });
  rig.scene.updateMatrixWorld(true);
  tracks.push(new THREE.VectorKeyframeTrack(NOCK_BONE + '.position', times, np));
  tracks.push(new THREE.VectorKeyframeTrack(ARROW_BONE + '.position', times, ap), new THREE.QuaternionKeyframeTrack(ARROW_BONE + '.quaternion', times, aq), new THREE.VectorKeyframeTrack(ARROW_BONE + '.scale', times, as, THREE.InterpolateDiscrete));
  clip = new THREE.AnimationClip('shoot', SHOOT.duration, tracks);
  clip.userData = { name: 'shoot', duration: SHOOT.duration, hit: SHOOT.hit };
  return clip;
}

/**
 * Call once on a freshly loaded rig (still in its rest pose). Records how the nock bone sits, so
 * that string vertices given to it stay where they were modelled, and shrinks the arrow's bone to
 * nothing: the arrow only shows in the clip that scales it up.
 */
export function prepareArchery(rig) {
  rig.scene.updateMatrixWorld(true);
  (rig.hung ||= []).push(rig.boneIndex[NOCK_BONE], rig.boneIndex[ARROW_BONE]); // (no skin on them, but they are to be baked: see anim.js)
  rig.archery = { nockFix: new M4().multiplyMatrices(boneOf(rig, NOCK_BONE).matrixWorld, rig.skeleton.boneInverses[rig.boneIndex[NOCK_BONE]]).invert() };
  boneOf(rig, ARROW_BONE).scale.setScalar(1e-4);
  rig.scene.updateMatrixWorld(true);
}
