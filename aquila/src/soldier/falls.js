// More ways to die than the two that were recorded. Each is put together from pieces of other motions laid over one another in time:
// a blow, a stagger or a sinking to the knees first, and then the last of a recorded fall.
import * as THREE from 'three';

const ARMS = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/, ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const Q = () => new THREE.Quaternion();

/** parts: { clip, at: when it begins, fade: how long it takes to have him, from, rate, arms: another clip for the arms, turn: how far round he goes in it, in radians }. */
function lay(rig, name, duration, parts) {
  const n = Math.round(duration * 30) + 1, times = Array.from({ length: n }, (_, i) => (i / (n - 1)) * duration), names = new Set(parts.flatMap((p) => p.clip.tracks.map((t) => t.name))), tracks = [];
  const reader = (clip, track) => { const t = clip.tracks.find((x) => x.name === track); if (!t) return null; const f = t.createInterpolant(new (t.values.constructor)(t.getValueSize())); return (at) => f.evaluate(Math.max(0, Math.min(clip.duration, at))); };
  for (const track of names) {
    const bone = track.split('.')[0], quat = track.endsWith('.quaternion'), size = quat ? 4 : 3, of = parts.map((p) => reader(ARMS.test(bone) && p.arms ? p.arms : p.clip, track));
    if (!quat && !/\.position$/.test(track)) continue;
    const values = new Float32Array(n * size), a = Q(), b = Q();
    times.forEach((t, i) => {
      let got = null;
      parts.forEach((p, k) => {
        const f = of[k]; if (!f || (k && t < p.at)) return; const v = f((p.from || 0) + Math.max(0, t - p.at) * (p.rate ?? 1)), w = k ? ease((t - p.at) / (p.fade || 0.2)) : 1;
        if (!got) got = Array.from(v); else if (quat) { a.fromArray(got).slerp(b.fromArray(v), w); got = a.toArray(); } else got = got.map((x, j) => x + (v[j] - x) * w);
      });
      if (got) values.set(got, i * size);
    });
    tracks.push(new (quat ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(track, times, values));
  }
  const clip = new THREE.AnimationClip(name, duration, tracks); clip.userData = { name, duration }; return clip;
}

/** What follows a killing blow: see `fallOf`. */
export const FALLS = ['Knees', 'Reel', 'Clutch', 'Drop'];
export function fallClips(rig, all) {
  const out = {};
  for (const p of ['', 'l_']) {
    const c = (n) => all[p + n] || all[n], death = c('death'), D = death.duration, down = { clip: death, rate: 1 };
    // to his knees, still upright for a moment behind his shield; and then over on his face
    out[p + 'deathKnees'] = lay(rig, p + 'deathKnees', 2.5, [{ clip: c('hit'), at: 0, rate: 1.1 }, { clip: all.yieldLow, arms: c('stand'), at: 0.16, fade: 0.5 }, { ...down, at: 1.2, fade: 0.55, from: D * 0.62, rate: 0.6 }]);
    // he reels back from it, fights for his feet, and loses
    out[p + 'deathReel'] = lay(rig, p + 'deathReel', 0.55 + D, [{ clip: c('stagger'), at: 0, from: 0.05, rate: 1.25 }, { ...down, at: 0.55, fade: 0.32, from: 0.1 }]);
    // doubled over it, down on his knees, and slowly on to the ground
    out[p + 'deathClutch'] = lay(rig, p + 'deathClutch', 3.6, [{ clip: c('hit'), at: 0, rate: 0.9 }, { clip: all.crouch, at: 0.2, fade: 0.5 }, { clip: all.yieldLow, arms: all.crouch, at: 0.85, fade: 0.6 }, { ...down, at: 2.1, fade: 0.95, from: D * 0.7, rate: 0.35 }]);
    // his legs go from under him all at once
    out[p + 'deathDrop'] = lay(rig, p + 'deathDrop', 1.5, [{ clip: c('hitHead'), at: 0, rate: 1.4 }, { clip: all.yieldLow, arms: c('hitHead'), at: 0.05, fade: 0.28 }, { ...down, at: 0.24, fade: 0.42, from: D * 0.66, rate: 0.7 }]);
  }
  return out;
}
/** Which of them this man has, if it is not one of the two recorded. how: a number of his own, 0 to 1; hard: thrown down by a horse or a great blow. */
export function fallOf(clip, how, hard) { if (hard) return clip; if (clip === 'deathBack') return how < 0.62 ? clip : 'deathReel'; return how < 0.24 ? 'deathKnees' : how < 0.42 ? 'deathReel' : how < 0.56 ? 'deathClutch' : how < 0.76 ? 'deathDrop' : clip; }
