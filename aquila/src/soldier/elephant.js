// The war elephant: sculpted by tools/build-elephant.mjs, and moved by the sums below. It is drawn by the same crowd renderer as
// the men, off the same animation texture. The feet of the walking animal stay where they are put down: each leg is worked out
// from where its foot has to be.
import * as THREE from 'three';
import { bytes } from '../bytes.js';
import { ASSETS } from '../assets.js';
import { BONES } from './elephant-bones.js';
import { bakedAt, glide } from './anim.js';

const V3 = THREE.Vector3, Q = THREE.Quaternion, { sin, cos, PI, min, max } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
/** name -> { duration, loop, speed: the ground speed its stride matches }. All of them are baked with the men's (see bakeAnimations in anim.js). */
export const ELEPHANT_ACTIONS = {
  eIdle: { duration: 7.2, loop: true }, eWalk: { duration: 1.36, loop: true, speed: 1.4 }, eRun: { duration: 0.7, loop: true, speed: 5 },
  eGore: { duration: 1.5 }, eTrumpet: { duration: 2.6 }, eRear: { duration: 2.3 }, eHit: { duration: 0.8 }, eDeath: { duration: 2.9 },
};
/** Where men ride on it, at rest: the mahout's hips astride the neck, and the feet of the two in the tower. */
export const RIDERS = { mahout: { bone: 'Neck', p: [0, 2.99, 1.02] }, tower: [{ bone: 'Spine', p: [0.24, 2.84, 0.16] }, { bone: 'Spine', p: [-0.22, 2.84, -0.44] }] };
/** Hides: greys, one of them red with the dust of wherever it was before this. */
export const HIDES = [0x4d4640, 0x433d39, 0x584d42, 0x4a433b, 0x5e4a3b];

export async function loadElephant(url = ASSETS.elephant) {
  const b = await bytes(url), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), about = JSON.parse(new TextDecoder().decode(b.subarray(4, 512)));
  const read = (k, size, get, scale = 1) => { const [o, n] = about[k], a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = get.call(dv, 512 + o + i * size, true) * scale; return a; }, D = DataView.prototype;
  const g = new THREE.BufferGeometry(), put = (name, a, n) => g.setAttribute(name, new THREE.BufferAttribute(a, n));
  put('position', read('position', 2, D.getInt16, 1 / 8000), 3); put('normal', read('normal', 1, D.getInt8, 1 / 127), 3); put('uv', read('uv', 2, D.getUint16, 1 / 65535), 2);
  put('skinIndex', Uint16Array.from(read('skinIndex', 1, D.getUint8)), 4); put('skinWeight', read('skinWeight', 1, D.getUint8, 1 / 255), 4); put('tintMask', read('tintMask', 1, D.getUint8, 1 / 4), 3);
  put('held', read('sway', 1, D.getUint8, 0.45 / 255), 1); put('color', read('color', 1, D.getUint8, 1 / 255).map((x) => x * x * 4), 3);
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(read('index', 2, D.getUint16)), 1)); g.boundingSphere = new THREE.Sphere(new V3(0, 1.9, 0.4), 3.6);
  const { scene, bones, boneIndex } = skeletonOf(), skeleton = new THREE.Skeleton(bones);
  return { scene, bones, boneIndex, skeleton, geometry: g, hung: bones.map((_, i) => i) };
}
function skeletonOf() {
  const scene = new THREE.Group(), boneIndex = {}, bones = BONES.map(([name, up, p], i) => {
    const b = new THREE.Bone(); b.name = name; boneIndex[name] = i; const at = up ? BONES[boneIndex[up]][2] : [0, 0, 0]; b.position.set(p[0] - at[0], p[1] - at[1], p[2] - at[2]); return b;
  });
  BONES.forEach(([, up], i) => (up ? bones[boneIndex[up]] : scene).add(bones[i])); scene.updateMatrixWorld(true);
  return { scene, bones, boneIndex };
}

/** Its movements as animation clips, ready for baking. */
export function elephantClips() {
  const { scene, bones, boneIndex } = skeletonOf(), rest = bones.map((b) => b.position.clone()), by = Object.fromEntries(bones.map((b) => [b.name, b])), out = {};
  const LEGS = ['FrontL', 'FrontR', 'HindL', 'HindR'].map((k) => { const kind = k.slice(0, -1), s = k.slice(-1), at = (n) => new V3(...BONES[boneIndex[kind + n + s]][2]), H = at('Up'), K = at('Low'), A = at('Foot'); return { k, up: by[kind + 'Up' + s], low: by[kind + 'Low' + s], foot: by[kind + 'Foot' + s], H, K, A, u: K.clone().sub(H), l: A.clone().sub(K), kind }; });
  const E = new THREE.Euler(), q = new Q(), qu = new Q(), ql = new Q(), H = new V3(), T = new V3(), dir = new V3(), fwd = new V3(), K = new V3(), t1 = new V3(), M = new THREE.Matrix4();
  const turn = (name, x = 0, y = 0, z = 0) => { by[name].quaternion.setFromEuler(E.set(x, y, z, 'YXZ')); };
  /** Curls the trunk: `curl` for each of its seven parts (less than nothing: up and forwards), and how it swings to the side. */
  const trunk = (curl, side = 0, twist = 0) => curl.forEach((c, i) => turn('Trunk' + (i + 1), c, 0, side * (0.4 + i * 0.16) + twist * i));
  /** Ears: 0 against the neck, 1 spread wide. */
  const ears = (k, flap = 0) => { for (const [s, n] of [[1, 'EarL'], [-1, 'EarR']]) { turn(n, 0, -s * (k * 0.95 + flap * 0.3), s * 0.06 * k); turn(n + 'Out', 0, -s * (k * 0.12 + flap * 0.35), 0); } };
  const tail = (a, b) => { turn('Tail1', -0.1 - b * 0.25, 0, a * 0.5); turn('Tail2', -b * 0.4, 0, a * 0.6); turn('Tail3', -b * 0.3, 0, a * 0.8); };
  /** Puts each foot at its place (feet[i] = { x, y, z, pitch, body }: metres from where it stands at rest; body: how far it goes with the body instead of the ground). */
  const stand = (feet) => {
    scene.updateMatrixWorld(true);
    LEGS.forEach((L, i) => {
      const f = feet[i], up = L.up.parent; L.up.quaternion.identity(); H.copy(L.up.position).applyMatrix4(up.matrixWorld);
      T.set(L.A.x + (f.x || 0), L.A.y + (f.y || 0), L.A.z + (f.z || 0)); if (f.body) { t1.copy(L.A).add(f.off || t1.set(0, 0, 0)); T.lerp(f.off ? t1.copy(L.A).add(f.off).applyMatrix4(by.Root.matrixWorld) : t1.copy(L.A).applyMatrix4(by.Root.matrixWorld), f.body); }
      let a = L.u.length(), b = L.l.length(); dir.subVectors(T, H); const d = dir.length(), far = d / ((a + b) * 0.9995); if (far > 1) { a *= far; b *= far; } dir.divideScalar(d);
      const on = clamp((a * a - b * b + d * d) / (2 * d), -a, a), off = Math.sqrt(max(0, a * a - on * on));
      fwd.set(0, 0, 1).applyQuaternion(by.Root.getWorldQuaternion(q)); fwd.addScaledVector(dir, -fwd.dot(dir)).normalize(); K.copy(H).addScaledVector(dir, on).addScaledVector(fwd, off);
      qu.setFromUnitVectors(t1.copy(L.u).normalize(), dir.subVectors(K, H).normalize()); ql.setFromUnitVectors(t1.copy(L.l).normalize(), dir.subVectors(T, K).normalize());
      if (f.body) { by.Root.getWorldQuaternion(q); const straight = new Q().setFromUnitVectors(t1.copy(L.u).normalize().applyQuaternion(q), dir.subVectors(K, H).normalize()).multiply(q); qu.slerp(straight, f.body); const low = new Q().setFromUnitVectors(t1.copy(L.l).normalize().applyQuaternion(q), dir.subVectors(T, K).normalize()).multiply(q); ql.slerp(low, f.body); }
      L.up.quaternion.copy(up.getWorldQuaternion(q).invert()).multiply(qu); M.compose(H, qu, t1.set(1, 1, 1)).invert(); L.low.position.copy(K).applyMatrix4(M);
      L.low.quaternion.copy(q.copy(qu).invert()).multiply(ql); M.compose(K, ql, t1.set(1, 1, 1)).invert(); L.foot.position.copy(T).applyMatrix4(M);
      const flat = new Q().setFromEuler(E.set(f.pitch || 0, 0, 0)); if (f.body) flat.slerp(by.Root.getWorldQuaternion(new Q()), f.body); L.foot.quaternion.copy(q.copy(ql).invert()).multiply(flat);
    });
  };
  const body = (y, pitch = 0, roll = 0, x = 0, z = 0, yaw = 0) => { by.Root.position.set(x, y, z); by.Root.quaternion.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')); };
  const reset = () => { bones.forEach((b, i) => { b.position.copy(rest[i]); b.quaternion.identity(); }); };
  const TAU = PI * 2, still = [{}, {}, {}, {}];
  /** Feet going round: duty is the part of the time each is on the ground, reach how far it is carried back there, lift how high it is swung. */
  const step = (t, duty, reach, lift, when) => when.map((w, i) => {
    const u = (((t - w) % 1) + 1) % 1, hind = i > 1; if (u < duty) { const k = u / duty; return { z: reach * (0.5 - k), y: max(0, k - 0.82) * 0.32, pitch: max(0, k - 0.78) * 2.2 }; }
    const k = (u - duty) / (1 - duty), e = k * k * (3 - 2 * k); return { z: reach * (-0.5 + e), y: 0.058 * (1 - k) ** 3 + sin(k * PI) ** 1.2 * lift, pitch: 0.48 * (1 - k) ** 2 + sin(min(1, k * 1.25) * PI) * (hind ? 0.45 : 0.95) };
  });
  const POSES = {
    eIdle(t) {
      const a = t * TAU, sway = sin(a); body(0.004 * sin(a * 4), 0, 0.012 * sway, 0.05 * sway); turn('Spine', 0, 0, -0.01 * sway); turn('Neck', 0.03 * sin(a * 2 + 1), 0.06 * sin(a + 0.6)); turn('Head', 0.05 + 0.05 * sin(a * 2 + 0.4), 0.1 * sin(a + 0.2), 0.03 * sin(a));
      const curl = 0.5 + 0.5 * sin(a * 2 - 1); trunk([0.05, 0.02 + 0.1 * curl, 0.03 + 0.1 * curl, 0.02 + 0.14 * curl, -0.1 - 0.12 * curl, -0.25 + 0.5 * curl, -0.3 + 0.9 * curl], 0.1 * sin(a + 1.2), 0.03 * sin(a * 2)); turn('Jaw', 0.05 + 0.04 * sin(a * 3));
      const f = max(0, sin(a * 4)) ** 2 * (sin(a) > -0.3 ? 1 : 0.2); ears(0.12 + 0.34 * f, 0.7 * sin(a * 8) * f); tail(0.5 * sin(a * 3), 0.1);
      return still;
    },
    eWalk(t) {
      const a = t * TAU, b = 2 * a; body(-0.035 + 0.018 * cos(b + 0.6), 0.012 * sin(b), 0.026 * sin(a + 0.5), 0.045 * sin(a + 0.5)); turn('Pelvis', 0, 0.03 * sin(a), 0.03 * sin(a)); turn('Chest', 0.01 * sin(b), -0.04 * sin(a + 0.8), -0.025 * sin(a));
      turn('Neck', 0.04 + 0.035 * sin(b + 1), 0.02 * sin(a)); turn('Head', 0.05 + 0.04 * sin(b + 0.2), 0.02 * sin(a + 1), 0.015 * sin(a)); trunk([0.04 + 0.03 * sin(b), 0.03, 0.06, 0.04 + 0.05 * sin(b - 1), -0.1 + 0.05 * sin(b - 1.4), -0.3 + 0.1 * sin(b - 2), -0.3], 0.13 * sin(a - 0.6), 0.02 * sin(a - 1.4));
      ears(0.14 + 0.1 * sin(b + 0.5), 0.35 * sin(b)); tail(0.5 * sin(a), 0.1); return step(t, 0.62, 1.4 * 1.36 * 0.62, 0.17, [0.25, 0.75, 0, 0.5]);
    },
    eRun(t) {
      const a = t * TAU, b = 2 * a; body(-0.1 + 0.05 * sin(b + 0.9), 0.02 * sin(b), 0.035 * sin(a + 0.5), 0.05 * sin(a + 0.5)); turn('Pelvis', 0.02 * sin(b), 0.05 * sin(a), 0.04 * sin(a)); turn('Chest', 0.025 * sin(b), -0.06 * sin(a + 0.8), -0.03 * sin(a));
      turn('Neck', -0.16 + 0.05 * sin(b + 1), 0.03 * sin(a)); turn('Head', -0.1 + 0.06 * sin(b + 0.2), 0.03 * sin(a + 1), 0.02 * sin(a)); trunk([0.12, 0.3, 0.42, 0.5, 0.55, 0.6, 0.7].map((c, i) => c * 0.8 + 0.06 * sin(b - i * 0.7)), 0.1 * sin(a - 0.6)); turn('Jaw', 0.28);
      ears(0.92 + 0.08 * sin(b), 0.25 * sin(b + 0.6)); tail(0.3 * sin(a), 1.6); return step(t, 0.44, 5 * 0.7 * 0.44, 0.3, [0.26, 0.76, 0, 0.5]);
    },
    eGore(t) { // down and under, then up and to the side
      const s = t * 1.5, down = ease(s / 0.38) * (1 - ease((s - 0.4) / 0.24)), up = ease((s - 0.42) / 0.24) * (1 - ease((s - 0.82) / 0.62)), side = sin(clamp((s - 0.38) / 0.7) * PI);
      body(-0.09 * down + 0.02 * up, 0.05 * down - 0.05 * up, 0.03 * side); turn('Neck', 0.42 * down - 0.34 * up, 0.28 * side); turn('Head', 0.42 * down - 0.42 * up, 0.3 * side, -0.24 * side); turn('Jaw', 0.25 * up);
      trunk([0.1 + 0.35 * down - 0.5 * up, 0.3 * down - 0.35 * up, 0.35 * down - 0.3 * up, 0.4 * down - 0.2 * up, 0.35 * down - 0.1 * up, 0.3 * down + 0.2 * up, 0.3 * down + 0.5 * up], 0.3 * side); ears(0.75 * max(down, up) + 0.1, 0.4 * side); tail(0.2, 1); return still;
    },
    eTrumpet(t) {
      const s = t * 2.6, k = ease(s / 0.45) * (1 - ease((s - 1.9) / 0.65)), v = 0.02 * sin(s * 40) * k; body(0.02 * k, -0.05 * k); turn('Neck', -0.26 * k); turn('Head', -0.3 * k + v, 0.08 * sin(s * 3) * k); turn('Jaw', 0.42 * k); trunk([-0.62 * k, -0.62 * k, -0.42 * k, -0.2 * k, 0.1 * k, 0.35 * k, 0.5 * k].map((c, i) => c + v * i), 0.06 * sin(s * 4) * k); ears(0.12 + 0.85 * k, 0.4 * sin(s * 7) * k); tail(0.3 * sin(s * 5), 0.8 * k); return still;
    },
    eRear(t) { // up on his hind legs, forefeet pawing
      const s = t * 2.3, k = ease(s / 0.6) * (1 - ease((s - 1.35) / 0.7)), a = -0.46 * k; body(0, a); { const p = new V3(0, 1.75, -0.92), r = p.clone().applyEuler(new THREE.Euler(a, 0, 0)); by.Root.position.set(0, p.y - r.y - 0.26 * k, p.z - r.z - 0.04 * k); }
      turn('Neck', -0.12 * k); turn('Head', 0.16 * k, 0.14 * sin(s * 6) * k); turn('Jaw', 0.4 * k); trunk([-0.5, -0.55, -0.4, -0.2, 0.15, 0.4, 0.5].map((c) => c * k), 0.15 * sin(s * 5) * k); ears(0.95 * k + 0.05, 0.4 * sin(s * 8) * k); tail(0.2, 1.4 * k);
      return [0, 1].map((i) => ({ body: k > 0.02 ? 1 : 0, off: new V3(0, 0.42 * k + 0.16 * k * sin(s * 7 + i * 2.6), 0.3 * k + 0.14 * k * cos(s * 7 + i * 2.6)), pitch: 0.4 * k })).concat([{}, {}]);
    },
    eHit(t) { const s = t * 0.8, k = ease(s / 0.13) * (1 - ease((s - 0.2) / 0.6)); body(-0.03 * k, 0, 0.04 * k); turn('Neck', -0.12 * k, 0.2 * k); turn('Head', -0.2 * k, 0.24 * k, 0.14 * k); trunk([-0.2, -0.2, -0.1, 0.1, 0.2, 0.3, 0.3].map((c) => c * k), 0.3 * k); ears(0.7 * k + 0.12, -0.5 * k); turn('Jaw', 0.3 * k); tail(0.4 * k, k); return still; },
    eDeath(t) { // the forelegs go, then the quarters, and then all of him goes over on his side
      const s = t * 2.9, f = ease((s - 0.15) / 0.75), h = ease((s - 0.55) / 0.75), over = clamp((s - 1.15) / 0.95) ** 2, r = over * 1.46 + (s > 2.1 ? 0.035 * Math.exp(-(s - 2.1) * 5) * sin((s - 2.1) * 16) : 0), sink = mix(0.95 * f, 1.02 * h, 0.5), pitch = 0.24 * (f - h);
      const cy = 1.9 - sink - 0.17 * over; by.Root.quaternion.setFromEuler(E.set(pitch, 0, -r, 'YXZ')); { const p = new V3(0, 1.9, -0.1).applyQuaternion(by.Root.quaternion); by.Root.position.set(0.62 * over - p.x, cy - p.y, -0.1 - p.z + 0.1 * f); }
      const up = ease(s / 0.35) * (1 - ease((s - 0.7) / 0.9)), lie = ease((s - 1.3) / 0.8); turn('Neck', -0.2 * up + 0.12 * lie, 0, -0.16 * lie); turn('Head', -0.34 * up + 0.1 * lie, 0, -0.1 * lie); turn('Jaw', 0.4 * up + 0.2 * lie); trunk([-0.4 * up, -0.35 * up, -0.2 * up - 0.12 * lie, 0.1 * up - 0.15 * lie, 0.1 * up, 0.3 * up + 0.2 * lie, 0.4 * lie], 0.1 * lie, 0.02 * lie); ears(0.7 * up + 0.1, 0); tail(0.3 * lie, 0);
      const go = ease((s - 1.15) / 0.6); return LEGS.map((L, i) => ({ z: (i < 2 ? -0.16 * f : 0.12 * h) * (1 - go), body: go, off: new V3(0, (i % 2 ? 0.1 : 0.02) * go, (i < 2 ? 0.24 : -0.2) * go), pitch: (i < 2 ? 0.9 * f : 0.5 * h) * (1 - go) }));
    },
  };
  for (const [name, a] of Object.entries(ELEPHANT_ACTIONS)) {
    const N = max(8, Math.round(a.duration * 30)), times = Float32Array.from({ length: N + 1 }, (_, i) => (i / N) * a.duration), P = bones.map(() => new Float32Array((N + 1) * 3)), R = bones.map(() => new Float32Array((N + 1) * 4));
    for (let i = 0; i <= N; i++) { reset(); stand(POSES[name](a.loop ? (i % N) / N : i / N)); bones.forEach((b, j) => { b.position.toArray(P[j], i * 3); b.quaternion.toArray(R[j], i * 4); }); }
    for (const r of R) for (let i = 1; i <= N; i++) if (r[i * 4] * r[i * 4 - 4] + r[i * 4 + 1] * r[i * 4 - 3] + r[i * 4 + 2] * r[i * 4 - 2] + r[i * 4 + 3] * r[i * 4 - 1] < 0) for (let k = 0; k < 4; k++) r[i * 4 + k] *= -1;
    const clip = new THREE.AnimationClip(name, a.duration, bones.flatMap((b, j) => [new THREE.VectorKeyframeTrack(b.name + '.position', times, P[j]), new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, R[j])]));
    clip.userData = { ...a, name }; out[name] = clip;
  }
  return out;
}

const POSED = new Float64Array(12);
/** Where a point fixed to one of its bones is, with the animal in a given row of the animation texture: out = metres from its feet, before it is turned and scaled. */
export function carried(bake, row, boneNo, p, out) {
  const g = glide(row, row, 0), w = g.w, d1 = bake.texture.image.data, o1 = bakedAt(bake, g.a, boneNo), o2 = bakedAt(bake, g.b, boneNo), d = POSED, o = 0, [x, y, z] = p; for (let i = 0; i < 12; i++) d[i] = d1[o1 + i] + (d1[o2 + i] - d1[o1 + i]) * w; // (all of its bones are baked: see `hung`)
  out.x = d[o] * x + d[o + 1] * y + d[o + 2] * z + d[o + 3]; out.y = d[o + 4] * x + d[o + 5] * y + d[o + 6] * z + d[o + 7]; out.z = d[o + 8] * x + d[o + 9] * y + d[o + 10] * z + d[o + 11];
  out.lean = Math.atan2(d[o + 1], d[o + 5]); /* how far that bone has gone over to the side */ return out;
}
