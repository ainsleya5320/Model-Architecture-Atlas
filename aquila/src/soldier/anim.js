// Animation set: which source clip drives each game action, plus a baker that turns the whole set
// into one float texture of bone matrices for the instanced crowd.
import * as THREE from 'three';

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
  hit: { src: 'Hit_Chest', shield: true },
  hitHead: { src: 'Hit_Head', shield: true },
  stagger: { src: 'Idle_Shield_Break' },
  death: { src: 'Death01' },
  deathBack: { src: 'Hit_Knockback' },
  throw: { src: 'OverhandThrow', shield: true, chamber: 0.3, hit: 0.55 },
};

/** Builds the game clips from the rig's source clips. Returns { name: AnimationClip } with .userData = action. */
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
  const out = {};
  for (const [name, a] of Object.entries(ACTIONS)) {
    const src = Array.isArray(a.src) ? concat(a.src.map((n) => byName[n])) : byName[a.src];
    if (!src) { console.warn('missing clip', a.src); continue; }
    let tracks = src.tracks.map((t) => t.clone());
    if (a.shield) {
      tracks = tracks.filter((t) => !SHIELD_ARM.includes(t.name.split('.')[0]));
      for (const b of SHIELD_ARM) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], Array.from(shieldPose[b])));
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
  return out;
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

export const BAKE_FPS = 30;

/**
 * Samples every action clip at BAKE_FPS and stores the skinning matrices (3 texels per bone, one
 * row per frame) in a float texture. Returns { texture, clips: { name: { row, frames, duration, ... } } }.
 */
export function bakeAnimations(rig, clips) {
  const bones = rig.skeleton.bones, nb = bones.length;
  const inverses = rig.skeleton.boneInverses;
  const mixer = new THREE.AnimationMixer(rig.scene);
  const saved = bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  const rootInv = new THREE.Matrix4();
  // Skinned meshes in the GLB sit under an armature node; its world matrix is part of every bone's
  // world matrix, and equally part of the bind, so it cancels out in bone * inverse.
  let rows = 0;
  const table = {};
  for (const [name, clip] of Object.entries(clips)) {
    const frames = Math.max(2, Math.round(clip.duration * BAKE_FPS) + 1);
    table[name] = { ...clip.userData, row: rows, frames, duration: clip.duration };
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
      for (let b = 0; b < nb; b++) {
        m.multiplyMatrices(bones[b].matrixWorld, inverses[b]);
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
  const texture = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, clips: table, rows, width };
}

/** Row in the baked texture for a clip at a time (seconds, already scaled by the caller). */
export function clipRow(info, t) {
  const u = info.loop ? ((t % info.duration) + info.duration) % info.duration : Math.min(Math.max(t, 0), info.duration);
  const f = Math.min(info.frames - 1, Math.round((u / info.duration) * (info.frames - 1)));
  return info.row + f;
}
