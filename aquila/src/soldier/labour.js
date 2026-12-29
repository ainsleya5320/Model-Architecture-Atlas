// Men at work in a siege, with their hands on what they are working: rolling an engine, swinging the ram, carrying a
// ladder, heaving one off the wall, serving a bolt-thrower. The rig has none of these, so the arms (and for the standing
// work the legs too) are placed by IK. While a man does any of it his sword is in its scabbard, and if he needs both
// hands his shield is on his back (see `stow` in crowd.js).
import * as THREE from 'three';
import { poser, recorder, rotX } from './ik.js';
import { shieldMatrix } from './types.js';

const V3 = THREE.Vector3;
const LEGS = ['thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const arm = (s) => ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s];
/** Where the bar is that a man pushes on: so far in front of him, so high; and how far the ram carries it to and fro. */
export const BAR = { reach: 0.5, height: 1.2, swing: 0.4 };
/** What a man with a ladder on his arm does in place of the ordinary gaits. */
export const CARRY = { stand: 'c_stand', ready: 'c_stand', guard: 'c_stand', walk: 'c_walk', jog: 'c_jog', sprint: 'c_jog' };
/** What a man with a spear levelled does in place of the ordinary clips: the shaft over his shoulder and past the rim of his shield. */
export const LEVEL = Object.fromEntries(['ready', 'guard', 'walk', 'jog', 'sprint', 'crouch', 'creep', 'thrust', 'overhead', 'block', 'bash', 'hit', 'hitHead', 'stagger'].map((k) => [k, 'l_' + k]));
/** Clips that need the sword put away (1), or the shield slung as well (3). */
export const STOW = { climb: 1, c_stand: 1, c_walk: 1, c_jog: 1, push: 3, swing: 3, heave: 3, serve: 3, vault: 3, vaultR: 3, raise: 3 };

export function labourClips(rig, all) {
  const { guard, stand, walk, jog, sprint, b_stand: free, b_walk: freeWalk } = all;
  const poses = poser(rig), { B, worldQ, worldP, setWorld, limb } = poses;
  const out = {};

  const over = recorder(rig, poses, out);
  const lean = (bone, a) => setWorld(B(bone), rotX(a).multiply(worldQ(B(bone))));
  /** Both hands on a bar `y` up and `z` in front, elbows down and a little out. */
  const hands = (o, y, z, w = 0.23) => { for (const [s, k] of [['l', 1], ['r', -1]]) limb(...arm(s), new V3(o.x + k * w, o.y + y + 0.03, o.z + z - 0.09), new V3(k * 0.7, -1, -0.2)); };
  /** Braced on the spot: hips moved, one foot well ahead of the other, both flat on the ground. */
  const brace = (o, drop, fwd, ankle, front = 0.3, back = 0.42) => {
    const hip = worldP(B('pelvis')).add(new V3(0, -drop, fwd));
    B('pelvis').position.copy(B('pelvis').parent.worldToLocal(hip)); rig.scene.updateMatrixWorld(true);
    limb('thigh_l', 'calf_l', 'foot_l', new V3(o.x + 0.13, ankle, o.z + front), new V3(0.15, 0, 1), rotX(0));
    limb('thigh_r', 'calf_r', 'foot_r', new V3(o.x - 0.13, ankle + 0.05, o.z - back), new V3(-0.15, 0, 1), rotX(0.32));
  };
  const ankle = rig.bonePos.foot_l.y;
  const BOTH = [...arm('l'), ...arm('r')];

  // rolling an engine along: an ordinary walk, bent to the bar
  over('push', freeWalk, ['spine_01', 'neck_01', ...BOTH], (u, o) => { lean('spine_01', 0.36); lean('neck_01', -0.26); hands(o, BAR.height, BAR.reach); }, { data: { speed: walk.userData.speed } });
  // the ram: not played against the clock but by how far the beam has swung (0 drawn back, 1 home)
  over('swing', free, ['spine_01', 'neck_01', ...LEGS, ...BOTH], (u, o) => {
    const s = u * 2 - 1;
    brace(o, 0.1, 0.17 * s, ankle); lean('spine_01', 0.2 + 0.2 * s); lean('neck_01', -0.14 - 0.14 * s); hands(o, BAR.height, BAR.reach + BAR.swing * s);
  }, { duration: 1, data: { loop: false } });
  // shoulders to a ladder's head, thrusting in short heaves
  over('heave', free, ['spine_01', 'neck_01', ...LEGS, ...BOTH], (u, o) => {
    const s = 0.5 - 0.5 * Math.cos(u * Math.PI * 2), k = s * s;
    brace(o, 0.17, 0.02 + 0.14 * k, ankle, 0.34, 0.5); lean('spine_01', 0.42 + 0.14 * k); lean('neck_01', -0.3); hands(o, 0.98, 0.5 + 0.16 * k, 0.21);
  }, { duration: 0.85 });
  // walking a ladder up: arms overhead, hands on the rails, hand over hand as he comes in towards its foot
  over('raise', freeWalk, ['spine_01', 'neck_01', ...BOTH], (u, o) => {
    lean('spine_01', 0.1); lean('neck_01', -0.42);
    for (const [s, k, ph] of [['l', 1, 0], ['r', -1, Math.PI]]) { const r = Math.sin(u * Math.PI * 2 + ph); limb(...arm(s), new V3(o.x + k * 0.2, o.y + 1.93 + 0.05 * r, o.z + 0.3 + 0.12 * r), new V3(k * 0.9, -0.4, 0.5)); }
  }, { data: { speed: 1.2 } });
  // under a wall, shield overhead: the forearm across above the helmet, the shield lying on it, its front edge a little down
  const roof = (u, o, y0) => {
    lean('spine_01', 0.12); lean('spine_02', 0.05); lean('neck_01', 0.04);
    const z = new V3(0, 0.13, -1).normalize(), y = new V3(-1, 0.02, 0), at = new V3(o.x + 0.06, o.y + y0, o.z + 0.2);
    y.addScaledVector(z, -y.dot(z)).normalize();
    limb(...arm('l'), at, new V3(1, -0.5, 0.55));
    setWorld(B('hand_l'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  };
  over('roof', guard, ['spine_01', 'spine_02', 'neck_01', ...arm('l')], (u, o) => roof(u, o, 1.77 + 0.012 * Math.sin(u * Math.PI * 2)));
  over('roofWalk', walk, ['spine_01', 'spine_02', 'neck_01', ...arm('l')], (u, o) => roof(u, o, 1.88 + 0.02 * Math.sin(u * Math.PI * 4)), { data: { speed: walk.userData.speed } });
  // winding back and laying a bolt-thrower: both hands on the windlass behind its slider
  over('serve', free, ['spine_01', 'neck_01', ...LEGS, ...BOTH], (u, o) => {
    const a = u * Math.PI * 2;
    brace(o, 0.06, -0.04, ankle, 0.2, 0.24); lean('spine_01', 0.24 + 0.05 * Math.sin(a)); lean('neck_01', -0.14); hands(o, 1.0 + 0.1 * Math.cos(a), 0.45 + 0.1 * Math.sin(a), 0.17);
  }, { duration: 1.1 });
  // he has thrown down his arms: on both knees, hands behind his head; and after a while on his heels, head down, hands on his thighs
  const kneel = (o, drop, back) => {
    const hip = worldP(B('pelvis')).add(new V3(0, -drop, -back));
    B('pelvis').position.copy(B('pelvis').parent.worldToLocal(hip)); rig.scene.updateMatrixWorld(true);
    for (const [s, k] of [['l', 1], ['r', -1]]) limb('thigh_' + s, 'calf_' + s, 'foot_' + s, new V3(o.x + k * 0.13, o.y + 0.1, o.z - 0.4), new V3(k * 0.12, -0.7, 1), rotX(1.15));
  };
  over('yield', free, ['spine_01', 'neck_01', ...LEGS, ...BOTH], (u, o) => {
    const s = Math.sin(u * Math.PI * 2);
    kneel(o, 0.46, 0.02); lean('spine_01', 0.1 + 0.02 * s); lean('neck_01', 0.16);
const h = worldP(B('Head')); // hands behind his head, elbows out
    for (const [k, sd] of [[1, 'l'], [-1, 'r']]) {
      const at = new V3(h.x + k * 0.075, h.y + 0.085, h.z - 0.14); limb(...arm(sd), at, new V3(k, 0.05, 0.12));
      const y = new V3(-k, 0.35, -0.25).normalize(), z = new V3(0, 1, 0.3); z.addScaledVector(y, -y.dot(z)).normalize();
      setWorld(B('hand_' + sd), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
    }
  }, { duration: 3 });
  over('yieldLow', free, ['spine_01', 'neck_01', ...LEGS, ...BOTH], (u, o) => {
    const s = Math.sin(u * Math.PI * 2);
    kneel(o, 0.62, 0.2); lean('spine_01', 0.3 + 0.03 * s); lean('neck_01', 0.42);
    for (const [k, sd] of [[1, 'l'], [-1, 'r']]) limb(...arm(sd), new V3(o.x + k * 0.15, o.y + 0.52, o.z + 0.16), new V3(k * 0.9, -0.2, -0.6));
  }, { duration: 3.6 });
  // the enemy is running: blade (or fist) thrown up, twice to the breath, chest out and head back
  const cheer = (u, o) => {
    const s = 0.5 - 0.5 * Math.cos(u * Math.PI * 4), side = Math.sin(u * Math.PI * 2);
    lean('spine_01', -0.1 - 0.05 * s); lean('neck_01', -0.16);
    const at = new V3(o.x - 0.36 - 0.05 * side, o.y + 1.76 + 0.2 * s, o.z + 0.12);
    limb(...arm('r'), at, new V3(-1, -0.25, 0.1));
    // the wrist is cocked so that what he holds (it lies along the hand's own z) points at the sky, not at his helmet
    const z = new V3(-0.1 + 0.12 * side, 1, 0.32).normalize(), y = at.clone().sub(worldP(B('lowerarm_r'))).normalize();
    y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  };
  for (const [name, src] of [['cheer', stand], ['b_cheer', free]]) over(name, src, ['spine_01', 'neck_01', ...arm('r')], cheer, { duration: 1.3 });
  // beating his weapon on his shield, in time with all the rest: two blows to the clip, each of 0.62 s (see game/bluster.js)
  const held = (turn) => new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), turn).multiply(worldQ(B('hand_l'))).multiply(rig.boneQuat.hand_l.clone().invert()); // (his shield as it is, but turned)
  const beat = (blows, still) => (u, o) => {
    const f = (u * blows) % 1, k = f < 0.3 ? (f / 0.3) ** 2 : (1 - (f - 0.3) / 0.7) ** 1.6, b = still ? 1 : 0.5; // (drawn back slowly, and brought in hard)
    lean('spine_01', 0.05 + 0.05 * k * b); lean('neck_01', -0.12 - 0.05 * (1 - k)); setWorld(B('spine_03'), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), 0.2 - 0.34 * k).multiply(worldQ(B('spine_03'))));
    limb(...arm('l'), new V3(o.x + 0.23, o.y + 1.13 + 0.03 * k, o.z + 0.38 - 0.02 * k), new V3(1, -0.7, -0.1), held(0));
    const at = new V3(o.x - 0.5 + 0.2 * k, o.y + 1.3 - 0.08 * k, o.z + 0.42 + 0.15 * k); limb(...arm('r'), at, new V3(-1, -0.5, -0.3));
    const z = new V3(-0.1 + 1.0 * k, 0.95 - 0.5 * k, 0.4 - 0.34 * k).normalize(), y = at.clone().sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  };
  const UPPER = ['spine_01', 'spine_03', 'neck_01', ...arm('l'), ...arm('r')];
  over('beat', stand, UPPER, beat(2, true), { duration: 1.24, fps: 26 }); over('beatWalk', walk, UPPER, beat(2, false), { fps: 26, data: { speed: walk.userData.speed } });
  // arms flung wide, chest out: come on, then
  over('jeer', stand, UPPER, (u, o) => {
    const s = Math.sin(u * Math.PI * 2), q = 0.5 - 0.5 * Math.cos(u * Math.PI * 6), side = 0.06 * s; lean('spine_01', -0.12 + 0.12 * q); lean('neck_01', 0.02 + 0.1 * q);
    limb(...arm('l'), new V3(o.x + 0.62 + side, o.y + 1.12 + 0.1 * s, o.z + 0.24 + 0.1 * q), new V3(0.4, -1, -0.5), held(0.75 + 0.15 * s)); const at = new V3(o.x - 0.64 + side, o.y + 1.42 + 0.14 * q, o.z + 0.2 + 0.14 * q); limb(...arm('r'), at, new V3(-0.4, -1, -0.4));
    const z = new V3(-0.55 - 0.2 * s, 0.9, 0.3 + 0.4 * q).normalize(), y = at.clone().sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  }, { duration: 2.1 });
  /** Turns the right hand so that what it grips (it lies along the hand's own z) points along `z`. */
  const aim = (z) => {
    const y = worldP(B('hand_r')).sub(worldP(B('lowerarm_r'))).normalize(); y.addScaledVector(z, -y.dot(z)).normalize();
    setWorld(B('hand_r'), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(y, z), y, z)));
  };
  // a javelin carried upright: the fist before the hip, elbow bent
  for (const [name, src] of [['j_stand', stand], ['j_walk', walk], ['j_jog', jog]]) {
    over(name, src, arm('r'), (u, o) => {
      const bob = src === stand ? 0 : 0.025 * Math.sin(u * Math.PI * 4);
      limb(...arm('r'), new V3(o.x - 0.31, o.y + 1.06 + bob, o.z + 0.24), new V3(-0.55, -1, -0.5)); aim(new V3(0, 1, 0.14).normalize());
    }, { data: { speed: src.userData.speed } });
  }
  // a spear levelled: the fist beside and above the shoulder, the shaft over it; and the two thrusts with it
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  // (his own shield is held high by some of what he does: then the shaft goes higher still, or it would run through the boards)
  const boards = shieldMatrix(rig).elements, axisOf = (turn, i) => new V3(boards[i], boards[i + 1], boards[i + 2]).applyQuaternion(turn), RIM = 0.56, HALF = 0.36;
  const overRim = (dip) => {
    const turn = worldQ(B('hand_l')).multiply(rig.boneQuat.hand_l.clone().invert()), x = axisOf(turn, 0), y = axisOf(turn, 4), z = axisOf(turn, 8), c = new V3(boards[12], boards[13], boards[14]).sub(rig.bonePos.hand_l).applyQuaternion(turn).add(worldP(B('hand_l')));
    const h = worldP(B('hand_r')), way = new V3(0.03, -dip, 1).normalize(); let up = 0;
    for (let k = 0; k < 3; k++) { const n = way.dot(z), t = Math.abs(n) < 0.1 ? -1 : c.clone().sub(h).dot(z) / n; if (t < 0 || t > 1.7) break; const p = h.clone().addScaledVector(way, t).sub(c), u = p.dot(x) / HALF, v = p.dot(y), top = RIM * Math.sqrt(Math.max(0, 1 - u * u)); if (Math.abs(u) >= 1 || v >= top || v < -0.1) break; let by = (top - v) / Math.max(0.5, y.y) + 0.01; const most = 0.18 - up; if (by > most) { way.y += (by - most) / t; way.normalize(); by = most; } up += by; h.y += by; } // (as high as his arm goes; and for the rest the point comes up)
    if (up > 0) { limb(...arm('r'), worldP(B('hand_r')).add(new V3(0, up, 0)), new V3(-1, -0.1, -0.35)); aim(way); }
  };
  /** `fwd`: how far the arm is driven out (0 at the ready, 1 at full stretch). `dip`: how steeply the point looks down. */
  const level = (o, fwd, dip, high = 0) => {
    const s = worldP(B('upperarm_r'));
    limb(...arm('r'), new V3(Math.min(s.x, o.x - 0.12) - 0.1 + 0.1 * fwd, s.y + 0.17 + high - 0.1 * fwd, s.z - 0.02 + 0.5 * fwd), new V3(-1, -0.25 + 0.2 * fwd, -0.35));
    aim(new V3(0.03, -dip, 1).normalize()); overRim(dip);
  };
  const made = Object.keys(rig.moves || {}), of = (key) => key.match(/^(thrust|overhead|slash|backhand|block|hit|stagger|shift|death)/)?.[0]; // (the made moves do for a spearman too, all but the cuts)
  for (const key of [...Object.keys(LEVEL), ...made.filter((n) => !/^(slash|backhand|death)/.test(n))]) {
    const src = all[key], d = src.userData, blow = of(key) === 'thrust' || of(key) === 'overhead', flinch = { block: 0.05, hit: 0.1, hitHead: 0.12, stagger: 0.22, bash: 0.1 }[key === 'hitHead' ? key : of(key) || key] || 0;
    over('l_' + key, src, blow ? ['spine_01', ...arm('r')] : arm('r'), (u, o) => {
      const t = u * src.duration;
      if (blow) {
        const back = ease(t / d.chamber) * (1 - ease((t - d.chamber) / (d.hit - d.chamber))), out = ease((t - d.chamber) / (d.hit - d.chamber)) * (1 - ease((t - d.hit - 0.1) / 0.45)), hi = of(key) === 'overhead' ? 1 : 0;
        lean('spine_01', 0.1 * out - 0.05 * back); level(o, out - 0.34 * back, 0.1 + hi * (0.12 + 0.16 * out), hi * 0.07);
      } else level(o, 0.025 * Math.sin(u * Math.PI * 2), 0.1 + flinch * Math.sin(Math.PI * Math.min(1, u * 1.2)));
    }, { fps: blow ? 30 : 20, data: { ...d, name: 'l_' + key } });
  }
  // falling, he lets the spear go flat with him: it would stand up out of the ground otherwise
  for (const key of ['death', 'deathBack', ...made.filter((n) => of(n) === 'death')]) {
    const src = all[key], z = new V3();
    over('l_' + key, src, ['hand_r'], (u) => { z.set(0, 0, 1).applyQuaternion(worldQ(B('hand_r'))); z.y *= 1 - ease(u * 1.7); if (z.lengthSq() < 0.05) z.set(0.5, 0, 1); aim(z.normalize()); }, { data: { ...src.userData, name: 'l_' + key } });
  }
  // drawing the sword: hand to the hilt, up and out, and round to the guard. From the right hip (Romans) or the left.
  /** The first `secs` of a gait, over and over if need be. */
  const cutOf = (src, secs) => { const at = Array.from({ length: Math.ceil(secs * 24) + 1 }, (_, i) => (i / Math.ceil(secs * 24)) * secs); return new THREE.AnimationClip(src.name, secs, src.tracks.map((t) => { const f = t.createInterpolant(); return new t.constructor(t.name, at, at.flatMap((x) => Array.from(f.evaluate(x % src.duration)))); })); };
  for (const [name, side, src] of [['drawR', -1, guard], ['drawL', 1, guard], ...[['walk', walk], ['jog', jog], ['sprint', sprint]].flatMap(([k, g]) => [['drawR_' + k, -1, cutOf(g, 0.62)], ['drawL_' + k, 1, cutOf(g, 0.62)]])]) {
    const P0 = new V3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), P = new V3();
    over(name, src, ['spine_01', 'neck_01', ...arm('r')], (u, o) => {
      P0.copy(worldP(B('hand_r'))); Q0.copy(worldQ(B('hand_r')));
      const to = ease(u / 0.34), up = ease((u - 0.4) / 0.24), on = ease((u - 0.6) / 0.4);
      const hilt = new V3(o.x + side * 0.19, o.y + 1.06, o.z + (side < 0 ? 0.03 : 0.1)), clear = hilt.clone().add(new V3(side < 0 ? -0.1 : -0.12, 0.42, 0.16));
      lean('spine_01', 0.07 * to * (1 - on));
      P.copy(P0).lerp(hilt, to).lerp(clear, up).lerp(P0, on);
      limb(...arm('r'), P, side < 0 ? new V3(-1, -0.2, -0.9) : new V3(-1, 0.1, 0.2));
      const q = worldQ(B('hand_r')); aim(new V3(-side * 0.05, -1, side < 0 ? 0.1 : -0.1).normalize()); Q1.copy(worldQ(B('hand_r')));
      setWorld(B('hand_r'), q.copy(Q0).slerp(Q1, to).slerp(Q0, on));
    }, { duration: 0.62, fps: 30, data: { loop: false, speed: undefined } });
  }
  // a ladder at the hip: the right hand has the near rail, the shield stays on the other arm
  const grip = (u, o) => limb(...arm('r'), new V3(o.x - 0.36, o.y + 1.0, o.z + 0.08), new V3(-0.5, -0.3, -1));
  for (const [name, src] of [['c_stand', stand], ['c_walk', walk], ['c_jog', jog]]) over(name, src, arm('r'), grip, { data: { speed: src.userData.speed } });
  return out;
}
