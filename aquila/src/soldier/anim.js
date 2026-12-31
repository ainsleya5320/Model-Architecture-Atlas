// Animation set: which source clip drives each game action, plus a baker that turns the whole set
// into one float texture of bone matrices for the instanced crowd.
import * as THREE from 'three';
import { poser } from './ik.js';
import { shootClip } from './archery.js';
import { slingClip } from './sling.js';
import { waitClips } from './waiting.js';
import { mirrored } from './mirror.js';
import { climbClip } from './climb.js';
import { labourClips } from './labour.js';
import { fallClips } from './falls.js';
import { guardClips } from './guards.js';

/** Movements that only the player's own figure makes, and the ranks need not carry about with them. */
export const OWN = ['leapUp', 'leapAir', 'leapDown'];
const SHIELD_ARM = ['clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l'];
const LOWER = /^(root|pelvis|thigh_|calf_|foot_|ball_)/;

/**
 * name -> { src, shield, loop, speed, hit, rate, from, to }
 *  shield: keep the shield arm in its guard pose instead of whatever the source clip does
 *  speed:  ground speed (m/s) the clip's stride matches at rate 1
 *  hit:    time (s, in clip time) at which the blade lands
 */
export const ACTIONS = {
  stand: { src: 'Idle_Loop', shield: true, loop: true },
  ready: { src: 'Idle_Shield_Loop', loop: true },
  guard: { src: 'Sword_Idle', shield: true, loop: true },
  walk: { src: 'Walk_Loop', shield: true, loop: true, speed: 1.25 },
  jog: { src: 'Jog_Fwd_Loop', shield: true, loop: true, speed: 2.9 },
  sprint: { src: 'Sprint_Loop', shield: true, loop: true, speed: 4.6 },
  crouch: { src: 'Crouch_Idle_Loop', shield: true, loop: true },
  creep: { src: 'Crouch_Fwd_Loop', shield: true, loop: true, speed: 0.8 },
  // chamber: where a held attack waits (weapon drawn back); hit: when the blade lands.
  thrust: { src: 'Punch_Cross', shield: true, chamber: 0.15, hit: 0.24 },
  slash: { src: 'Sword_Attack', shield: true, chamber: 0.3, hit: 0.42 },
  overhead: { src: ['Melee_Hook', 'Melee_Hook_Rec'], shield: true, chamber: 0.2, hit: 0.27, pin: true },
  backhand: { src: ['Sword_Regular_B', 'Sword_Regular_B_Rec'], shield: true, chamber: 0.2, hit: 0.27, pin: true },
  block: { src: 'Shield_OneShot' },
  bash: { src: 'Shield_Dash_RM', hit: 0.13, pin: true }, // a lunge behind the shield
  hit: { src: 'Hit_Chest', shield: true },
  // off a wall, or down from a ladder (the player's only: see OWN)
  leapUp: { src: 'Jump_Start', shield: true, pin: true }, leapAir: { src: 'Jump_Loop', shield: true, loop: true, pin: true }, leapDown: { src: 'Jump_Land', shield: true, pin: true },
  hitHead: { src: 'Hit_Head', shield: true },
  stagger: { src: 'Idle_Shield_Break' },
  death: { src: 'Death01' },
  deathBack: { src: 'Hit_Knockback' },
  throw: { src: 'OverhandThrow', shield: true, chamber: 0.3, hit: 0.55 },
  // an archer has no shield: his arms swing free, the bow in his left hand
  b_stand: { src: 'Idle_Loop', loop: true, trail: true },
  speak: { src: 'Idle_Talking_Loop', loop: true }, // the player, talking to his men: hands free, his shield on his back
  b_walk: { src: 'Walk_Loop', loop: true, speed: 1.25, trail: true },
  b_jog: { src: 'Jog_Fwd_Loop', loop: true, speed: 2.9, trail: true },
  b_sprint: { src: 'Sprint_Loop', loop: true, speed: 4.6, trail: true },
};
/** What an archer does in place of the shield-bearing actions. */
export const BOWMAN = { stand: 'b_stand', ready: 'b_stand', guard: 'b_stand', walk: 'b_walk', jog: 'b_jog', sprint: 'b_sprint' };

// Actions a rider can perform from the saddle: the same clips above the hips, a fixed seat below.
export const MOUNTED = ['stand', 'ready', 'guard', 'thrust', 'slash', 'overhead', 'backhand', 'block', 'hit', 'hitHead', 'stagger', 'throw', 'cheer', 'b_cheer', 'j_stand', 'b_stand', 'drawR', 'drawL'];
/** ...and those of the made ones (tools/build-moves.mjs) that can be done from a saddle. */
export const ASTRIDE = ['thrustStab', 'thrustHigh', 'slashChop', 'slashRise', 'slashShort', 'backhandShort', 'overheadHew', 'overheadChop', 'blockUp', 'blockOut', 'blockIn', 'hitLeft', 'hitRight', 'hitGut', 'hitBack', 'hitFace'];
export const RIDE_LEAN = 0.3; // how far a rider leans forward at the gallop (radians)
const SEAT_BONES = ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];

/** The legs of a man astride a horse: thighs forward and apart, knees bent, heels down. Returns local quaternions. */
function seatedPose(rig, idle) {
  const bone = (n) => rig.bones[rig.boneIndex[n]];
  const saved = SEAT_BONES.map((n) => bone(n).quaternion.clone());
  for (const tr of idle.tracks) { const [node, prop] = tr.name.split('.'); if (SEAT_BONES.includes(node) && prop === 'quaternion') bone(node).quaternion.fromArray(tr.values, 0); }
  rig.scene.updateMatrixWorld(true);
  const world = Object.fromEntries(SEAT_BONES.map((n) => [n, bone(n).getWorldQuaternion(new THREE.Quaternion())]));
  const rx = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a), rz = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), ry = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  const want = { pelvis: rx(-0.06).multiply(world.pelvis) };
  for (const [s, sign] of [['l', 1], ['r', -1]]) {
    const hip = rz(sign * 0.36).multiply(ry(sign * 0.2)).multiply(rx(-0.78)); // out to the side, toes a little out, thigh forward
    want['thigh_' + s] = hip.clone().multiply(world['thigh_' + s]);
    want['calf_' + s] = hip.clone().multiply(rz(-sign * 0.3)).multiply(rx(1.05)).multiply(world['calf_' + s]);
    want['foot_' + s] = hip.clone().multiply(rz(-sign * 0.36)).multiply(rx(0.55)).multiply(world['foot_' + s]);
  }
  const out = {};
  const parentWorld = new THREE.Quaternion();
  for (const n of SEAT_BONES) {
    const parent = bone(n).parent;
    if (SEAT_BONES.includes(parent.name)) parentWorld.copy(want[parent.name]); else parent.getWorldQuaternion(parentWorld);
    out[n] = parentWorld.clone().invert().multiply(want[n]).toArray();
  }
  SEAT_BONES.forEach((n, i) => bone(n).quaternion.copy(saved[i]));
  rig.scene.updateMatrixWorld(true);
  return out;
}

/** Builds the game clips from the rig's source clips. Returns { name: AnimationClip } with .userData = action. */
/** In these a man has an enemy before him, and looks at him: the clips as recorded have him bent over with his eyes on the ground a yard ahead. */
const WATCHFUL = ['ready', 'guard', 'crouch', 'creep', 'thrust', 'slash', 'overhead', 'backhand', 'block', 'bash', 'throw'], LEVEL_EYES = 0.1;
/** Lifts his face until he looks no more than LEVEL_EYES below the level, the lift shared out between the neck and the head. */
function eyesUp(rig, clip) {
  const mixer = new THREE.AnimationMixer(rig.scene), neck = rig.bones[rig.boneIndex.neck_01], head = rig.bones[rig.boneIndex.Head], kept = rig.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
  const n = Math.max(2, Math.round(clip.duration * 30) + 1), times = Array.from({ length: n }, (_, i) => (i / (n - 1)) * clip.duration), qs = [[], []], rest = rig.boneQuat.Head.clone().invert();
  const f = new THREE.Vector3(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  mixer.clipAction(clip).play();
  for (const t of times) {
    mixer.setTime(Math.min(clip.duration - 1e-4, t)); rig.scene.updateMatrixWorld(true);
    f.set(0, 0, 1).applyQuaternion(head.getWorldQuaternion(q).multiply(rest)); const down = Math.asin(Math.max(-1, Math.min(1, -f.y))), lift = Math.max(0, down - LEVEL_EYES) * 0.9;
    axis.crossVectors(f, up).normalize();
    [[neck, 0.45], [head, 0.55]].forEach(([b, share], i) => { // turned about an axis of the world, in the bone's own terms
      const p = b.parent.getWorldQuaternion(q); r.setFromAxisAngle(axis, lift * share).multiply(p).premultiply(p.clone().invert()); b.quaternion.premultiply(r); b.updateMatrixWorld(true); qs[i].push(...b.quaternion.toArray());
    });
  }
  mixer.stopAllAction(); mixer.uncacheClip(clip); rig.bones.forEach((b, i) => { b.position.copy(kept[i][0]); b.quaternion.copy(kept[i][1]); }); rig.scene.updateMatrixWorld(true);
  const out = new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks.filter((t) => !/^(neck_01|Head)\.quaternion$/.test(t.name)), new THREE.QuaternionKeyframeTrack('neck_01.quaternion', times, qs[0]), new THREE.QuaternionKeyframeTrack('Head.quaternion', times, qs[1])]);
  out.userData = clip.userData; return out;
}

/** Walking and running, how far his trunk leans ahead of his hips (radians): the clips as recorded have an athlete's sprint, bent like a jack-knife, which nobody does in a helmet with a shield on his arm. */
const RUN_LEAN = { sprint: 0.3, b_sprint: 0.3, jog: 0.17, b_jog: 0.17, walk: 0.06, b_walk: 0.06 }, STEADY = 0.06;
/** Straightens a runner's back to `lean`, joint by joint, keeping a third of its sway; his face stays towards where he is going. */
function upright(rig, clip, lean) {
  const mixer = new THREE.AnimationMixer(rig.scene), bone = (n) => rig.bones[rig.boneIndex[n]], hips = bone('pelvis'), neck = bone('neck_01'), kept = rig.bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
  const PARTS = [['spine_01', 0.4], ['spine_02', 0.35], ['spine_03', 0.25], ['neck_01', 0.5], ['Head', 0.5]], qs = PARTS.map(() => []), X = new THREE.Vector3(1, 0, 0), rest = rig.boneQuat.Head.clone().invert();
  const n = Math.max(2, Math.round(clip.duration * 30) + 1), times = Array.from({ length: n }, (_, i) => (i / (n - 1)) * clip.duration), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), leans = [];
  const pose = (at) => { mixer.setTime(Math.min(clip.duration - 1e-4, at)); rig.scene.updateMatrixWorld(true); }, pitch = () => { hips.getWorldPosition(a); neck.getWorldPosition(b).sub(a); return Math.atan2(b.z, b.y); };
  const turn = (i, by) => { const e = bone(PARTS[i][0]), p = e.parent.getWorldQuaternion(q); t.setFromAxisAngle(X, by * PARTS[i][1]).multiply(p).premultiply(p.clone().invert()); e.quaternion.premultiply(t); e.updateMatrixWorld(true); };
  mixer.clipAction(clip).play(); for (const at of times) { pose(at); leans.push(pitch()); } const mean = leans.reduce((x, y) => x + y, 0) / n;
  times.forEach((at, k) => {
    pose(at); const want = lean + (leans[k] - mean) / 3; for (let go = 0; go < 3; go++) { const by = want - pitch(); for (const i of [0, 1, 2]) turn(i, by); }
    a.set(0, 0, 1).applyQuaternion(bone('Head').getWorldQuaternion(q).multiply(rest)); const up = Math.asin(Math.max(-1, Math.min(1, a.y))) + STEADY; turn(3, up); turn(4, up);
    PARTS.forEach(([name], i) => qs[i].push(...bone(name).quaternion.toArray()));
  });
  mixer.stopAllAction(); mixer.uncacheClip(clip); rig.bones.forEach((x, i) => { x.position.copy(kept[i][0]); x.quaternion.copy(kept[i][1]); }); rig.scene.updateMatrixWorld(true);
  const mine = new Set(PARTS.map(([name]) => name + '.quaternion')), out = new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks.filter((x) => !mine.has(x.name)), ...PARTS.map(([name], i) => new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, qs[i]))]);
  out.userData = { ...clip.userData, leant: mean }; return out;
}

export function buildActionClips(rig) {
  const byName = Object.fromEntries(rig.clips.map((c) => [c.name, c]));
  const shieldSrc = byName.Idle_Shield_Loop;
  // Constant shield-arm pose: the first key of the shield idle.
  const shieldPose = {};
  for (const tr of shieldSrc.tracks) {
    const [node, prop] = tr.name.split('.');
    if (SHIELD_ARM.includes(node) && prop === 'quaternion') shieldPose[node] = tr.values.slice(0, 4);
  }
  const pelvis = rig.bones[rig.boneIndex.pelvis];
  const parentQ = pelvis.parent.getWorldQuaternion(new THREE.Quaternion()), parentQi = parentQ.clone().invert();
  const v = new THREE.Vector3();
  const idleHip = new THREE.Vector3().fromArray(byName.Idle_Loop.tracks.find((t) => t.name === 'pelvis.position').values, 0).applyQuaternion(parentQ);
  const trail = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(rig.boneQuat.hand_l.clone().invert()), 1.35);
  const out = {};
  for (const [name, a] of Object.entries(ACTIONS)) {
    const src = Array.isArray(a.src) ? concat(a.src.map((n) => byName[n])) : byName[a.src];
    if (!src) { console.warn('missing clip', a.src); continue; }
    let tracks = src.tracks.map((t) => t.clone());
    if (a.shield) {
      tracks = tracks.filter((t) => !SHIELD_ARM.includes(t.name.split('.')[0]));
      for (const b of SHIELD_ARM) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], Array.from(shieldPose[b])));
    }
    if (a.trail) {
      // the bow is carried at the trail: turn the wrist so that it lies fore and aft, not across the body
      const t = tracks.find((x) => x.name === 'hand_l.quaternion'), q = new THREE.Quaternion();
      for (let i = 0; i < t.values.length; i += 4) q.fromArray(t.values, i).multiply(trail).toArray(t.values, i);
    }
    for (const t of tracks) {
      const [node, prop] = t.name.split('.');
      if (prop !== 'position') continue;
      // Soldiers are moved by the simulation, so horizontal travel baked into a clip is removed.
      if (node === 'root') { for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; } }
      if (node === 'pelvis' && a.pin) {
        // Hold the hips over the feet: keep the height from the clip, take the horizontal position from the idle.
        for (let i = 0; i < t.values.length; i += 3) {
          v.fromArray(t.values, i).applyQuaternion(parentQ);
          v.x = idleHip.x; v.z = idleHip.z;
          v.applyQuaternion(parentQi).toArray(t.values, i);
        }
      }
    }
    const clip = new THREE.AnimationClip(name, src.duration, tracks);
    clip.userData = { ...a, name, duration: src.duration };
    out[name] = clip;
  }
  for (const name of WATCHFUL) if (out[name]) out[name] = eyesUp(rig, out[name]);
  for (const name in RUN_LEAN) out[name] = upright(rig, out[name], RUN_LEAN[name]);
  Object.assign(out, guardClips(rig, out));
  Object.assign(out, rig.moves); // (more ways of doing what those do: see tools/build-moves.mjs. Without them he does it always the same way.)
  out.shoot = shootClip(rig, out.b_stand);
  out.sling = slingClip(rig, out.b_stand);
  Object.assign(out, waitClips(rig, out));
  out.climb = climbClip(rig, out.stand);
  Object.assign(out, labourClips(rig, out));
  { const more = fallClips(rig, out); Object.assign(out, more); for (const n in more) if (!n.startsWith('l_')) out[n + 'L'] = mirrored(rig, more[n], n + 'L'); }
  out.deathL = mirrored(rig, out.death, 'deathL'); out.deathBackL = mirrored(rig, out.deathBack, 'deathBackL');
  out.l_deathL = mirrored(rig, out.l_death, 'l_deathL'); out.l_deathBackL = mirrored(rig, out.l_deathBack, 'l_deathBackL');
  // the same again for men on horseback
  const seat = seatedPose(rig, byName.Idle_Loop), hip = byName.Idle_Loop.tracks.find((t) => t.name === 'pelvis.position').values.slice(0, 3);
  for (const name of MOUNTED) {
    const base = out[name];
    const tracks = base.tracks.filter((t) => !LOWER.test(t.name.split('.')[0])).map((t) => t.clone());
    for (const b of SEAT_BONES) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], seat[b]));
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', [0], Array.from(hip)));
    const clip = new THREE.AnimationClip('m_' + name, base.duration, tracks);
    clip.userData = { ...base.userData, name: 'm_' + name };
    out['m_' + name] = clip;
  }
  for (const name of ASTRIDE) if (out[name]) out['m_' + name] = astride(rig, 'm_' + name, out[name], seat, hip);
  // turned in the saddle to throw or shoot to his left, and over the horse's tail
  for (const [name, from, by, ramp, seated, bend] of [['m_throwL', 'throw', 0.95, 0.22, 'm_ready', 0.45], ['m_shootL', 'shoot', Math.PI / 2, 0.5, 'm_b_stand', 1], ['m_shootF', 'shoot', 0.2, 0.5, 'm_b_stand', 1], ['m_shootB', 'shoot', 2.75, 0.5, 'm_b_stand', 1]]) out[name] = turnedInSaddle(rig, name, out[from], by, ramp, seat, parentQ, out[seated], bend);
  // leaning into a gallop: the ready seat with the back pitched forward from the hips and the head kept up
  {
    const X = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion();
    const about = (frame, angle) => frame.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(X, angle)).multiply(frame);
    const hips = parentQ.clone().multiply(new THREE.Quaternion().fromArray(seat.pelvis));
    const shoulders = new THREE.Quaternion().setFromAxisAngle(X, RIDE_LEAN).multiply(rig.bones[rig.boneIndex.neck_01].parent.getWorldQuaternion(new THREE.Quaternion()));
    for (const [name, from] of [['m_ride', 'm_ready'], ['m_b_ride', 'm_b_stand']]) {
      const tracks = out[from].tracks.map((t) => t.clone());
      for (const [bone, turn] of [['spine_01', about(hips, RIDE_LEAN)], ['neck_01', about(shoulders, -RIDE_LEAN * 0.65)]]) {
        const t = tracks.find((x) => x.name === bone + '.quaternion');
        if (t) for (let i = 0; i < t.values.length; i += 4) q.fromArray(t.values, i).premultiply(turn).toArray(t.values, i);
      }
      out[name] = new THREE.AnimationClip(name, out[from].duration, tracks); out[name].userData = { ...out[from].userData, name };
    }
  }
  return out;
}

/** A footman's move done in the saddle: the seat stays put, and his chest, arms and head go as they do on foot, whichever way his hips were turned there. */
function astride(rig, name, src, seat, hip) {
  const { B, worldQ, setWorld, borrow } = poser(rig), BACK = ['spine_01', 'spine_02', 'spine_03'], read = src.tracks.map((t) => { const [n, p] = t.name.split('.'); return p === 'quaternion' && { b: rig.bones[rig.boneIndex[n]], f: t.createInterpolant(new Float32Array(4)) }; }).filter((t) => t && t.b);
  return borrow(() => {
    const n = Math.round(src.duration * BAKE_FPS), times = [], vals = BACK.map(() => []), at = (t) => { for (const r of read) r.b.quaternion.fromArray(r.f.evaluate(Math.min(t, src.duration - 1e-4))); rig.scene.updateMatrixWorld(true); };
    const sit = () => { for (const b of SEAT_BONES) B(b).quaternion.fromArray(seat[b]); rig.scene.updateMatrixWorld(true); };
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * src.duration; at(t); const was = BACK.map((b) => worldQ(B(b))); sit(); times.push(t);
      BACK.forEach((b, k) => { setWorld(B(b), worldQ(B(b)).slerp(was[k], [0.4, 0.75, 1][k])); vals[k].push(...B(b).quaternion.toArray()); }); // (the turn shared out between the joints of his back)
    }
    const tracks = src.tracks.filter((t) => { const b = t.name.split('.')[0]; return !LOWER.test(b) && !BACK.includes(b); }).map((t) => t.clone());
    for (const b of SEAT_BONES) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], seat[b]));
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', [0], Array.from(hip)), ...BACK.map((b, k) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, vals[k])));
    const clip = new THREE.AnimationClip(name, src.duration, tracks); clip.userData = { ...src.userData, name }; return clip;
  });
}

/**
 * A rider's throw or shot, made from the footman's `base`: the seat stays put, and everything above the hips is turned `by` radians to his
 * left, the turn shared out between the joints of his back. bend: how much of the footman's stoop he keeps.
 */
function turnedInSaddle(rig, name, base, by, ramp, seat, parentQ, rest, bend) {
  const BACK = ['spine_01', 'spine_02', 'spine_03'], Y = new THREE.Vector3(0, 1, 0), T = base.duration, smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const read = (n) => { const t = base.tracks.find((x) => x.name === n + '.quaternion'), i = t && t.createInterpolant(new Float32Array(4)); return (at) => (i ? new THREE.Quaternion().fromArray(i.evaluate(at)) : rig.bones[rig.boneIndex[n]].quaternion.clone()); };
  const hips = read('pelvis'), backs = BACK.map(read), sat = parentQ.clone().multiply(new THREE.Quaternion().fromArray(seat.pelvis));
  const still = Object.fromEntries(BACK.map((n) => { const t = rest.tracks.find((x) => x.name === n + '.quaternion'); return [n, new THREE.Quaternion().fromArray(t.values, 0)]; }));
  const times = [], vals = BACK.map(() => []);
  for (let at = 0; at <= T + 1e-6; at += 1 / 30) {
    const t = Math.min(at, T - 1e-4), on = Math.min(smooth(t / ramp), smooth((T - t) / ramp));
    // where each joint of his back would stand if he were on foot and turned bodily round
    let w = parentQ.clone().multiply(hips(t)); const yaw = new THREE.Euler().setFromQuaternion(w.clone().multiply(parentQ.clone().multiply(new THREE.Quaternion().fromArray(hips(0).toArray())).invert()), 'YXZ').y;
    let up = sat.clone(), upStill = sat.clone(); const all = by + yaw; times.push(at);
    BACK.forEach((n, i) => {
      w = w.multiply(backs[i](t)); const share = [0.45, 0.8, 1][i];
      const want = new THREE.Quaternion().setFromAxisAngle(Y, by - all * (1 - share)).multiply(w); if (bend < 1) want.slerp(new THREE.Quaternion().setFromAxisAngle(Y, by * share).multiply(upStill.clone().multiply(still[n])), 1 - bend); // (all the turn but what the joints above have still to give)
      const at0 = upStill.clone().multiply(still[n]); upStill = at0; const q = at0.clone().slerp(want, on);
      vals[i].push(...up.clone().invert().multiply(q).toArray()); up = q;
    });
  }
  const tracks = base.tracks.filter((t) => { const n = t.name.split('.')[0]; return !LOWER.test(n) && !BACK.includes(n); }).map((t) => t.clone());
  for (const b of SEAT_BONES) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], seat[b]));
  tracks.push(rest.tracks.find((t) => t.name === 'pelvis.position').clone());
  BACK.forEach((n, i) => tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, vals[i])));
  const clip = new THREE.AnimationClip(name, T, tracks); clip.userData = { ...base.userData, name }; return clip;
}

/** Joins clips end to end (tracks matched by name). */
function concat(clips) {
  const names = new Set(clips.flatMap((c) => c.tracks.map((t) => t.name)));
  const tracks = [];
  let total = 0;
  const starts = clips.map((c) => { const s = total; total += c.duration; return s; });
  for (const name of names) {
    const times = [], values = [];
    let Type = null;
    clips.forEach((c, i) => {
      const t = c.tracks.find((x) => x.name === name);
      if (!t) return;
      Type = t.constructor;
      const size = t.getValueSize();
      for (let k = 0; k < t.times.length; k++) {
        const time = starts[i] + Math.min(t.times[k], c.duration) + (i > 0 && k === 0 ? 1e-3 : 0);
        if (times.length && time <= times[times.length - 1]) continue;
        times.push(time);
        for (let j = 0; j < size; j++) values.push(t.values[k * size + j]);
      }
    });
    tracks.push(new Type(name, times, values));
  }
  return new THREE.AnimationClip('concat', total, tracks);
}

/** Splits a clip into the tracks that drive the legs and those that drive everything above the hips. */
export function splitClip(clip) {
  const lower = clip.tracks.filter((t) => LOWER.test(t.name.split('.')[0]));
  const upper = clip.tracks.filter((t) => !LOWER.test(t.name.split('.')[0]));
  return {
    lower: Object.assign(new THREE.AnimationClip(clip.name + ':lower', clip.duration, lower), { userData: clip.userData }),
    upper: Object.assign(new THREE.AnimationClip(clip.name + ':upper', clip.duration, upper), { userData: clip.userData }),
  };
}

const QUICK = /^([a-z]_)?(thrust|slash|overhead|backhand|throw|bash)/; // (blows go too fast for so few)
export const BAKE_FPS = 30, TALL = 2048; // (TALL: see bakeAnimations; the crowd's shader knows it too)

/**
 * Samples every action clip at BAKE_FPS and stores the skinning matrices (3 texels for each bone that moves any skin, one
 * row per frame) in a float texture. Returns { texture, clips: { name: { row, frames, duration, ... } }, col, cols, ... }.
 */
export function bakeAnimations(rig, clips, more = []) {
  // every rig is baked on its own, then the blocks are stacked, all as wide as the widest; and the stack is cut into lengths of TALL rows, laid side by
  // side, for there are more rows than a graphics card allows a texture to have
  const parts = [bakeRig(rig, clips), ...more.map((m) => bakeRig(m.rig, m.clips))];
  const wide = Math.max(...parts.map((p) => p.width)), rows = parts.reduce((s, p) => s + p.rows, 0), across = Math.ceil(rows / TALL), width = wide * across;
  const bake = { clips: {}, rows, wide, width, cols: new Map(), col: parts[0].col, kept: (col, bone) => col[bone] !== NONE }, data = new Float32Array(width * Math.min(rows, TALL) * 4);
  let row = 0;
  parts.forEach((p, i) => {
    for (let r = 0; r < p.rows; r++) data.set(p.data.subarray(r * p.width * 4, (r + 1) * p.width * 4), bakedAt(bake, row + r));
    for (const [name, info] of Object.entries(p.table)) bake.clips[name] = { ...info, row: info.row + row };
    if (i) bake.cols.set(more[i - 1].rig.geometry, p.col); row += p.rows;
  });
  const texture = bake.texture = new THREE.DataTexture(data, width, Math.min(rows, TALL), THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return bake;
}
/** Where a bone's twelve numbers begin in the texture's data. col: which of the bones that were kept it is (see `col`, by the bone's number in its own rig). */
export const bakedAt = (bake, row, col = 0) => ((row % TALL) * bake.width + Math.floor(row / TALL) * bake.wide + col * 3) * 4;

/** Builds clips for another rig from a table of { src, loop, speed, ... } (no retouching of the tracks). */
export function plainClips(rig, actions) {
  const out = {};
  for (const [name, a] of Object.entries(actions)) {
    const src = rig.clips.find((c) => c.name === a.src);
    if (!src) { console.warn('missing clip', a.src); continue; }
    const clip = new THREE.AnimationClip(name, src.duration, src.tracks);
    clip.userData = { ...a, name, duration: src.duration };
    out[name] = clip;
  }
  return out;
}

const NONE = 255;
/** The bones worth keeping: those that move some skin, and those with something hung on them. */
function keptBones(rig) {
  const g = rig.geometry?.attributes, { skinIndex: I, skinWeight: W } = rig.body || { skinIndex: g.skinIndex.array, skinWeight: g.skinWeight.array }, on = new Set(rig.hung || []);
  for (let i = 0; i < I.length; i++) if (W[i] > 0) on.add(I[i]);
  return [...on].sort((a, b) => a - b);
}

function bakeRig(rig, clips) {
  const kept = keptBones(rig), bones = rig.skeleton.bones, nb = kept.length, col = new Uint8Array(bones.length).fill(NONE); kept.forEach((b, i) => { col[b] = i; });
  const inverses = rig.skeleton.boneInverses;
  const mixer = new THREE.AnimationMixer(rig.scene);
  const saved = bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  const rootInv = new THREE.Matrix4();
  // Skinned meshes in the GLB sit under an armature node; its world matrix is part of every bone's
  // world matrix, and equally part of the bind, so it cancels out in bone * inverse.
  let rows = 0;
  const table = {};
  for (const [name, clip] of Object.entries(clips)) {
    const frames = Math.max(2, Math.round(clip.duration * (clip.userData.fps || (QUICK.test(name) ? 2 : 1) * BAKE_FPS)) + 1);
    table[name] = { ...clip.userData, row: rows, frames, duration: clip.duration };
    if (clip.userData.follow) table[name].track = new Float32Array(frames * 3); // where the named bone is in each frame
    rows += frames;
  }
  const width = nb * 3;
  const data = new Float32Array(width * rows * 4);
  const m = new THREE.Matrix4();
  for (const [name, clip] of Object.entries(clips)) {
    const info = table[name];
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset().play();
    for (let f = 0; f < info.frames; f++) {
      mixer.setTime(Math.min(clip.duration - 1e-4, (f / (info.frames - 1)) * clip.duration));
      rig.scene.updateMatrixWorld(true);
      const base = (info.row + f) * width * 4;
      if (info.track) info.track.set(bones[rig.boneIndex[clip.userData.follow]].matrixWorld.elements.slice(12, 15), f * 3);
      for (let b = 0; b < nb; b++) {
        m.multiplyMatrices(bones[kept[b]].matrixWorld, inverses[kept[b]]);
        if (rootInv) m.premultiply(rootInv);
        const e = m.elements, o = base + b * 12;
        // three rows of the 3x4 matrix
        data[o] = e[0]; data[o + 1] = e[4]; data[o + 2] = e[8]; data[o + 3] = e[12];
        data[o + 4] = e[1]; data[o + 5] = e[5]; data[o + 6] = e[9]; data[o + 7] = e[13];
        data[o + 8] = e[2]; data[o + 9] = e[6]; data[o + 10] = e[10]; data[o + 11] = e[14];
      }
    }
    action.stop();
    mixer.uncacheClip(clip);
  }
  mixer.stopAllAction();
  bones.forEach((b, i) => { b.position.copy(saved[i].p); b.quaternion.copy(saved[i].q); b.scale.copy(saved[i].s); });
  rig.scene.updateMatrixWorld(true);
  return { data, table, rows, width, col };
}

/** The frame within a clip at a time (seconds, already scaled by the caller), with a fraction: he may be part of the way to the next. */
export function clipFrame(info, t) {
  const u = info.loop ? ((t % info.duration) + info.duration) % info.duration : Math.min(Math.max(t, 0), info.duration);
  return Math.min(info.frames - 1, (u / info.duration) * (info.frames - 1));
}
/** The same as a row of the baked texture. */
export const clipRow = (info, t) => info.row + clipFrame(info, t);
/**
 * Two rows and how far he is from the one to the other, ready for the texture: GLIDE.a, .b, .w. A man who is doing one thing glides from each stored
 * pose to the next, so that he moves as evenly as the picture does; one who is going over from one thing to another takes the nearest pose of each.
 */
export const GLIDE = { a: 0, b: 0, w: 0 };
export function glide(rowA, rowB, blend, near = true) {
  if (blend > 0.003 && blend < 0.997) { GLIDE.a = Math.round(rowA); GLIDE.b = Math.round(rowB); GLIDE.w = blend; return GLIDE; }
  const r = blend > 0.5 ? rowB : rowA, f = Math.floor(r + 0.02), w = r - f;
  if (near && w > 0.02) { GLIDE.a = f; GLIDE.b = f + 1; GLIDE.w = w; } else { GLIDE.a = GLIDE.b = Math.round(r); GLIDE.w = 0; }
  return GLIDE;
}
