// The horse: a rigged, animated model (see CREDITS.md) prepared for the instanced crowd.
// Its facets are smoothed and rounded, its hide is coloured by the material (see COAT in material.js), and it is
// given a combed mane and tail, a bridle, a harness and a saddle. It shares the soldiers' animation texture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { load } from '../bytes.js';
import { ASSETS } from '../assets.js';
import { MeshBuilder, TINT, HELD } from './meshbuilder.js';
import { tileUV } from './atlas.js';

const V3 = THREE.Vector3;
export const HORSE_SCALE = 0.42; // model units to metres: about 1.54 m at the withers
/** Where the rider's hips go, in model units, and the bone they follow as the horse moves. */
export const SEAT = { y: 3.5, z: 0.22, bone: 'Torso2' };

// name -> { src, loop, speed (ground speed in m/s the stride matches), follow }
export const HORSE_ACTIONS = {
  hIdle: { src: 'Idle', loop: true, follow: SEAT.bone },
  hWalk: { src: 'Walk', loop: true, speed: 1.7, follow: SEAT.bone },
  hTrot: { src: 'Trot', loop: true, speed: 3.7, follow: SEAT.bone }, // (see trot below)
  hCanter: { src: 'Canter', loop: true, speed: 5.6, follow: SEAT.bone },
  hGallop: { src: 'Gallop', loop: true, speed: 8.2, follow: SEAT.bone },
  hDeath: { src: 'Death', follow: SEAT.bone },
  hHit: { src: 'Idle_HitReact1', follow: SEAT.bone },
  hRear: { src: 'Attack_Kick', follow: SEAT.bone }, // (it is the hind legs that go up)
  hGraze: { src: 'Eating', loop: true, follow: SEAT.bone },
};

/** [coat, mane] pairs, sRGB. */
export const COATS = [
  [0x6b3a1e, 0x14110f], [0x4d2a16, 0x110f0d], [0x7c4522, 0x5e3318], [0x2f1e14, 0x0e0d0c],
  [0x1f1a16, 0x0c0b0a], [0x9a948a, 0x3c3936], [0x7e6242, 0x171310], [0x5f321a, 0x120f0d],
];

const GIRTH = 1.13; // the model is a little narrow through the barrel
/** Where his left eye is, which way it looks, and the line through its two corners. */
const EYE = { at: new V3(0.279, 4.135, 2.925), out: new V3(0.84, 0.12, 0.53).normalize(), along: new V3(-0.3, -0.42, 0.86) };
/** The head as the model has it is wide and blunt in front: slimmer below the eyes, which are turned more to the sides, and wider at the nostrils. */
function mould(P, i) {
  const x = P[i], y = P[i + 1], z = P[i + 2], s = Math.abs(x); if (z < 2.8 || y < 3.3 || s < 0.05) return;
  const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, near = (cy, cz, r) => Math.exp(-((y - cy) ** 2 + (z - cz) ** 2) / (r * r));
  let k = s * (1 - 0.13 * ramp(2.94, 3.06, z) * ramp(3.32, 3.2, z)) - 0.035 * ramp(2.88, 3.0, z) * ramp(3.95, 4.08, y) * ramp(4.34, 4.22, y);
  if (s > 0.08) k += 0.022 * near(3.62, 3.35, 0.1) - 0.02 * near(3.5, 3.33, 0.07) + 0.02 * near(3.88, 2.62, 0.2);
  P[i] = Math.sign(x) * k;
}

// How each of the model's materials is treated: [shade, tint channel]
const PARTS = {
  Main: [1, TINT.skin], Main_Dark: [1, TINT.skin], Main_Light: [1, TINT.skin], Muzzle: [1, TINT.skin],
  Hair: [0.42, TINT.accent], Hooves: [0.3, TINT.none], Eye_White: [0.05, TINT.none], Eye_Black: [0.03, TINT.none],
};

export async function loadHorse(url = ASSETS.horse) {
  const gltf = await load(new GLTFLoader(), url);
  gltf.scene.updateMatrixWorld(true);
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const skeleton = meshes[0].skeleton, bones = skeleton.bones;
  const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

  // merge the primitives, remembering which material each vertex came from
  let n = 0, ni = 0;
  for (const m of meshes) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
  const position = new Float32Array(n * 3), skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4), index = new Uint32Array(ni), part = [];
  let o = 0, oi = 0;
  for (const m of meshes) {
    const g = m.geometry, c = g.attributes.position.count, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    for (let i = 0; i < c; i++) {
      const j = o + i;
      position[j * 3] = P.getX(i) * GIRTH; position[j * 3 + 1] = P.getY(i); position[j * 3 + 2] = P.getZ(i);
      let sum = 0;
      for (let k = 0; k < 4; k++) { skinIndex[j * 4 + k] = SI.getComponent(i, k); skinWeight[j * 4 + k] = SW.getComponent(i, k); sum += skinWeight[j * 4 + k]; }
      if (sum > 0) for (let k = 0; k < 4; k++) skinWeight[j * 4 + k] /= sum;
      part.push(m.material.name);
    }
    for (let i = 0; i < g.index.count; i++) index[oi + i] = g.index.getX(i) + o;
    o += c; oi += g.index.count;
  }

  for (let i = 0; i < n; i++) mould(position, i * 3);

  // The model is faceted: every face has its own vertices. Join those at the same place (hair and hide
  // apart, as they are coloured differently) and share the normal between them, so that it shades as a smooth animal.
  const at = (i) => Math.round(position[i * 3] * 500) + ',' + Math.round(position[i * 3 + 1] * 500) + ',' + Math.round(position[i * 3 + 2] * 500);
  const normals = new Map(), a = new V3(), b = new V3(), c = new V3(), fn = new V3();
  for (let i = 0; i < n; i++) if (!normals.has(at(i))) normals.set(at(i), new V3());
  for (let t = 0; t < ni; t += 3) {
    a.fromArray(position, index[t] * 3); b.fromArray(position, index[t + 1] * 3); c.fromArray(position, index[t + 2] * 3);
    fn.subVectors(b, a).cross(c.sub(a)); // length = twice the area, so big faces count for more
    for (let k = 0; k < 3; k++) normals.get(at(index[t + k])).add(fn);
  }
  for (const v of normals.values()) v.normalize();

  const clip = (name) => gltf.animations.find((c) => c.name === name);
  gltf.animations.push(regait(gltf.scene, bones, clip('Walk'), TROT), regait(gltf.scene, bones, clip('Gallop'), CANTER));
  const rig = { scene: gltf.scene, skeleton, bones, boneIndex, clips: gltf.animations, body: { position, skinIndex, skinWeight, count: n } };
  const mb = new MeshBuilder(rig), uv = [0, 0];
  const put = (p, nn, weights, kind) => {
    const [shade, tint] = kind === 'hide' ? [1, TINT.skin] : PARTS[kind];
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z), tile = kind === 'Hair' ? 'hair' : 'skin';
    if (ax >= ay && ax >= az) tileUV(tile, p.z * 0.4, p.y * 0.4, uv); else if (ay >= az) tileUV(tile, p.z * 0.4, p.x * 0.4, uv); else tileUV(tile, p.x * 0.4, p.y * 0.4, uv);
    return mb.vertex(p, nn, [uv[0], uv[1]], weights, tint, [shade, shade, shade]);
  };
  const kindOf = (i) => (PARTS[part[i]][1] === TINT.skin ? 'hide' : part[i]);
  const joined = new Map(), coarse = [], fine = [], corner = []; // corner: by vertex of mb, { p, n, w, kind }
  const join = (i) => {
    const kind = kindOf(i), key = kind + at(i); let v = joined.get(key);
    if (v === undefined) { const q = { p: new V3().fromArray(position, i * 3), n: normals.get(at(i)), w: mb.bodyWeights(i), kind }; v = put(q.p, q.n, q.w, kind); corner[v] = q; joined.set(key, v); }
    return v;
  };
  for (let t = 0; t < ni; t += 3) { const q = [join(index[t]), join(index[t + 1]), join(index[t + 2])]; if (q[0] !== q[1] && q[1] !== q[2] && q[2] !== q[0]) coarse.push(...q); }
  // Close to, every face is split in four, and the new points are pushed out to where a rounded skin would lie.
  const halves = new Map(), pa = new V3(), pb = new V3();
  const half = (i, j) => {
    const key = i < j ? i + '_' + j : j + '_' + i; let v = halves.get(key);
    if (v === undefined) {
      const A = corner[i], B = corner[j], m = A.p.clone().add(B.p).multiplyScalar(0.5);
      pa.copy(m).addScaledVector(A.n, -fn.subVectors(m, A.p).dot(A.n)); pb.copy(m).addScaledVector(B.n, -fn.subVectors(m, B.p).dot(B.n));
      m.lerp(pa.add(pb).multiplyScalar(0.5), 0.7);
      v = put(m, A.n.clone().add(B.n).normalize(), blend([[A.w, 0.5], [B.w, 0.5]]), A.kind); halves.set(key, v);
    }
    return v;
  };
  for (let t = 0; t < coarse.length; t += 3) { const [i, j, k] = coarse.slice(t, t + 3), ij = half(i, j), jk = half(j, k), ki = half(k, i); fine.push(i, ij, ki, ij, j, jk, ki, jk, k, ij, jk, ki); }

  const skin = mb.pos.slice(), cast = caster(skin, fine, mb), hide = caster(skin, fine.filter((_, i) => corner[coarse[Math.floor(i / 12) * 3]].kind === 'hide'), mb);
  const cloth = added(mb, () => saddle(mb, cast)), sight = added(mb, () => eyes(mb, cast)), tack = added(mb, () => { bridle(mb, cast); harness(mb, hide); }), hair = added(mb, () => locks(mb, cast, skin.length / 3));
  mb.idx = [...fine, ...sight, ...cloth, ...tack, ...hair];
  const geometry = mb.toGeometry();
  geometry.userData.lods = [mb.idx, [...coarse, ...sight, ...cloth, ...tack, ...hair], [...coarse, ...cloth]].map((l) => new THREE.BufferAttribute(new Uint32Array(l), 1));
  geometry.boundingSphere.radius = 3.5; geometry.boundingSphere.center.set(0, 2.4, 0.5);
  const rest = bones[boneIndex[SEAT.bone]].getWorldPosition(new V3()).toArray();
  for (const a of Object.values(HORSE_ACTIONS)) a.rest = rest; // the seat bone's place when the horse stands square
  return { ...rig, geometry };
}

/**
 * Two gaits the model lacks, made out of ones it has by moving its legs on or back within the stride.
 * The trot comes from the walk: the hind legs go half a stride on, so that each swings with the foreleg across from it, all
 * four reach further, and the animal springs from one pair to the other. The canter comes from the gallop, gathered in:
 * one hind foot, then the other with the foreleg across from it, then the leading foreleg, and a moment with none.
 * shift: how far each kind of leg is moved on; or beats: when in the stride each foot (FL, FR, BL, BR) is to be furthest forward.
 */
const TROT = { name: 'Trot', time: 0.72, reach: 1.36, spring: 0.2, springs: 2, neck: 0.45, body: 1, shift: [0, 0, 0.5, 0.5] };
const CANTER = { name: 'Canter', time: 0.62, reach: 0.8, spring: 0.16, springs: 1, neck: 0.6, body: 0.55, beats: [0.58, 0.32, 0.32, 0] };
function regait(scene, bones, walk, { name, time: TIME, reach: REACH, spring: SPRING, springs, neck, body, shift, beats }) {
  const N = 28, mixer = new THREE.AnimationMixer(scene), kept = bones.map((b) => [b.position.clone(), b.quaternion.clone()]);
  mixer.clipAction(walk).play();
  const by = Object.fromEntries(bones.map((b) => [b.name, b])), M4 = THREE.Matrix4;
  const poses = []; // the walk, frame by frame: every bone in its own frame and in the world
  for (let i = 0; i < N; i++) { mixer.setTime((walk.duration * i) / N); scene.updateMatrixWorld(true); poses.push(new Map(bones.map((b) => [b, { p: b.position.clone(), q: b.quaternion.clone(), m: b.matrixWorld.clone() }]))); }
  const mean = (b) => { const q = new THREE.Quaternion(0, 0, 0, 0), r = poses[0].get(b).q; for (const f of poses) { const o = f.get(b).q, s = r.dot(o) < 0 ? -1 : 1; q.x += o.x * s; q.y += o.y * s; q.z += o.z * s; q.w += o.w * s; } return q.normalize(); };
  const means = new Map(bones.map((b) => [b, mean(b)])), way = new V3();
  const scaled = (b, q, k) => { const m = means.get(b), d = m.clone().invert().multiply(q); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const a = 2 * Math.acos(Math.min(1, d.w)), s = Math.sqrt(Math.max(0, 1 - d.w * d.w)); if (s < 1e-4) return q.clone(); return m.clone().multiply(d.setFromAxisAngle(way.set(d.x / s, d.y / s, d.z / s), a * k)); };
  const LEGS = [['FrontLowerLegL', 'IKFrontLegL', 'FFL'], ['FrontLowerLegR', 'IKFrontLegR', 'FFR'], ['BackLowerLegL', 'IKBackLegL', 'FFBL'], ['BackLowerLegR', 'IKBackLegR', 'FFBR']];
  const root = by.Body.parent, frames = [], feet = [], tmp = new M4(), one = new V3();
  const ground = Math.min(...poses.map((f) => Math.min(...LEGS.map((l) => f.get(by[l[2]]).m.elements[13]))));
  if (beats) {
    const front = LEGS.map((l) => { let k = 0; poses.forEach((f, i) => { if (f.get(by[l[2]]).m.elements[14] > poses[k].get(by[l[2]]).m.elements[14]) k = i; }); return k / N; });
    shift = front.map((f, k) => f - beats[k]);
  }
  const trunk = beats ? (shift[2] + shift[3]) / 2 : 0; // the back goes with the hind legs
  for (let i = 0; i < N; i++) {
    const at = (k) => poses[(((i + Math.round((k < 0 ? trunk : shift[k]) * N)) % N) + N) % N];
    for (const b of bones) {
      const hind = /^Back(Shoulder|Leg|UpperLeg|LowerLeg)/.test(b.name), leg = hind || /^Front/.test(b.name), s = at(leg ? (hind ? 2 : 0) + (/R$/.test(b.name) ? 1 : 0) : -1).get(b);
      b.position.copy(s.p); b.quaternion.copy(leg ? scaled(b, s.q, REACH) : /^(Neck|Head)/.test(b.name) ? scaled(b, s.q, neck) : body < 1 ? scaled(b, s.q, body) : s.q);
    }
    scene.updateMatrixWorld(true);
    // each foot keeps the hold on its leg that it had in the walk
    for (const [k, [low, ik]] of LEGS.entries()) {
      const s = at(k); tmp.copy(s.get(by[low]).m).invert().multiply(s.get(by[ik]).m).premultiply(by[low].matrixWorld).premultiply(by[ik].parent.matrixWorld.clone().invert());
      tmp.decompose(by[ik].position, by[ik].quaternion, one);
    }
    scene.updateMatrixWorld(true);
    feet.push(LEGS.map((l) => by[l[2]].matrixWorld.elements.slice(12, 15)));
    frames.push(new Map(bones.map((b) => [b, { p: b.position.clone(), q: b.quaternion.clone(), m: b.matrixWorld.clone() }])));
  }
  // the pair on the ground carries him; between the two he is clear of it
  const apart = feet.map((f) => f[0][2] - f[1][2]), top = beats ? Math.round(0.95 * N) : apart.indexOf(Math.max(...apart)), low = feet.map((f) => Math.min(...f.map((q) => q[1])));
  const drop = low.map((_, i) => { let s = 0; for (let k = -2; k <= 2; k++) s += low[(i + k + N) % N]; return s / 5; });
  const inv = root.matrixWorld.clone().invert(), up = new V3();
  const values = new Map(bones.map((b) => [b, { p: [], q: [] }]));
  for (let j = 0; j <= N; j++) {
    const i = j % N, lift = ground - drop[i] + SPRING * (0.5 + 0.5 * Math.cos(((i - top) / N) * Math.PI * 2 * springs)) ** (beats ? 4 : 1) ;
    up.set(0, lift, 0).transformDirection(inv).multiplyScalar(lift * new V3().setFromMatrixScale(inv).x * Math.sign(lift || 1));
    for (const b of bones) { const f = frames[i].get(b), v = values.get(b), p = b.parent === root ? f.p.clone().add(up) : f.p; v.p.push(p.x, p.y, p.z); v.q.push(f.q.x, f.q.y, f.q.z, f.q.w); }
  }
  mixer.stopAllAction(); mixer.uncacheRoot(scene); bones.forEach((b, i) => { b.position.copy(kept[i][0]); b.quaternion.copy(kept[i][1]); }); scene.updateMatrixWorld(true);
  const times = Array.from({ length: N + 1 }, (_, i) => (i / N) * TIME), tracks = [];
  for (const [b, v] of values) tracks.push(new THREE.VectorKeyframeTrack(b.name + '.position', times, v.p), new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times, v.q));
  return new THREE.AnimationClip(name, TIME, tracks);
}

/** What `make` adds to the mesh, as a list of its own. */
function added(mb, make) { mb.idx = []; make(); return mb.idx; }

/** Several sets of bone weights in one: sets is [[weights, share], ...]. */
function blend(sets) {
  const sum = new Map();
  for (const [w, share] of sets) for (const [b, v] of w) sum.set(b, (sum.get(b) || 0) + v * share);
  return [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
}

/**
 * Finds the horse's skin: cast(from, dir, { reach, test }) follows a line out of the animal and gives the last
 * place it leaves it, { p, w }, with the weights of that very spot so that what lies there moves with the skin.
 */
function caster(P, index, mb) {
  const A = new V3(), B = new V3(), C = new V3(), hit = new V3(), ray = new THREE.Ray(), bary = new V3();
  const lists = new Map(), weights = (i) => [0, 1, 2, 3].map((k) => [mb.si[i * 4 + k], mb.sw[i * 4 + k]]).filter((w) => w[1] > 0);
  return (from, dir, { reach = 1.2, test = null } = {}) => {
    let list = lists.get(test);
    if (!list) { list = []; for (let t = 0; t < index.length; t += 3) { const y = [0, 1, 2].map((k) => P[index[t + k] * 3 + 1]), z = [0, 1, 2].map((k) => P[index[t + k] * 3 + 2]); if (!test || test(y, z)) list.push(t); } lists.set(test, list); }
    ray.origin.copy(from); ray.direction.copy(dir).normalize();
    let best = -1, bt = -1; const p = new V3();
    for (const t of list) {
      A.fromArray(P, index[t] * 3); B.fromArray(P, index[t + 1] * 3); C.fromArray(P, index[t + 2] * 3);
      if (!ray.intersectTriangle(A, B, C, false, hit)) continue;
      const r = hit.distanceTo(from); if (r < reach && r > best) { best = r; bt = t; p.copy(hit); }
    }
    if (bt < 0) return null;
    A.fromArray(P, index[bt] * 3); B.fromArray(P, index[bt + 1] * 3); C.fromArray(P, index[bt + 2] * 3); THREE.Triangle.getBarycoord(p, A, B, C, bary);
    return { p, r: best, w: blend([[weights(index[bt]), bary.x], [weights(index[bt + 1]), bary.y], [weights(index[bt + 2]), bary.z]]) };
  };
}

const BARREL = (y, z) => Math.max(...z) > -1.4 && Math.min(...z) < 1.5 && Math.max(...y) > 1.7; // the barrel only: the neck and tail also stand over the back
const HIDE = [1.25, 1.2, 1.15], BRASS = [1.1, 1.05, 1];

/** A strap along `line`, a list of { p, n (away from the horse), w }: a flat band with rounded edges. */
function strap(mb, line, width, { closed = false, tile = 'leather', tint = TINT.none, color = HIDE, thick = 0.022, lift = 0.004 } = {}) {
  const N = line.length, base = mb.count, along = new V3(), side = new V3(), p = new V3(), nn = new V3(); let run = 0;
  for (let i = 0; i < N; i++) {
    const q = line[i], prev = line[closed ? (i + N - 1) % N : Math.max(0, i - 1)], next = line[closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
    along.subVectors(next.p, prev.p).normalize(); side.crossVectors(along, q.n).normalize();
    if (i) run += q.p.distanceTo(line[i - 1].p);
    for (const [u, h, tilt] of [[-1, -0.01, -1.2], [-0.72, thick, -0.4], [0.72, thick, 0.4], [1, -0.01, 1.2]]) {
      p.copy(q.p).addScaledVector(side, u * width * 0.5).addScaledVector(q.n, h + lift); nn.copy(q.n).addScaledVector(side, tilt).normalize();
      mb.vertex(p, nn, tileUV(tile, 0.1 + run * 0.5, 0.5 + u * 0.12), q.w, tint, color);
    }
  }
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let k = 0; k < 3; k++) { const r = base + i * 4 + k, t = base + ((i + 1) % N) * 4 + k; mb.quad(r, r + 1, t + 1, t); }
}

/** A brass boss where straps meet. */
function boss(mb, q, size) {
  const g = new THREE.SphereGeometry(size, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), q.n)); g.translate(q.p.x + q.n.x * 0.02, q.p.y + q.n.y * 0.02, q.p.z + q.n.z * 0.02);
  mb.add(g, () => q.w, 'bronze', TINT.none, [0.3, 0.3], BRASS);
}

const smoothLine = (line) => line.map((q, i) => { const a = line[i - 1], b = line[i + 1]; if (!a || !b) return q; return { ...q, p: q.p.clone().multiplyScalar(2).add(a.p).add(b.p).multiplyScalar(0.25).addScaledVector(q.n, 0.006) }; });

/** Eyeballs that stand out of the head, each under a pair of lids that run out into the hide round about. (The rims are painted dark in material.js.) */
function eyes(mb, cast) {
  const head = (y, z) => Math.min(...z) > 2.5 && Math.min(...y) > 3.6, R = 0.082, DEEP = 0.056, q = new V3(), nn = new V3();
  for (const s of [1, -1]) {
    const flip = new V3(s, 1, 1), at = EYE.at.clone().multiply(flip), n = EYE.out.clone().multiply(flip), a = EYE.along.clone().multiply(flip); a.addScaledVector(n, -a.dot(n)).normalize();
    const up = new V3().crossVectors(n, a); if (up.y < 0) up.negate(); const c = at.clone().addScaledVector(n, -DEEP), skin = (o) => cast(q.copy(o).addScaledVector(n, -0.22).clone(), n, { test: head, reach: 0.5 }), own = skin(at), w = own ? own.w : mb.nearestWeights(at);
    mb.add(new THREE.SphereGeometry(R, 14, 10).translate(c.x, c.y, c.z), () => w, 'skin', TINT.none, [0.05, 0.05], [0.006, 0.0035, 0.002]);
    // from the ball outwards: the wet edge, the thick of the lid, and where it has run out into the cheek or the brow
    const N = 22, base = mb.count, rows = [];
    for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
      const f = (i / N) * Math.PI * 2, cf = Math.cos(f), sf = Math.sin(f), top = sf > 0, wide = [0.062, 0.07, 0.094, 0.135][k], tall = (top ? [0.036, 0.047, 0.076, 0.115] : [0.034, 0.042, 0.062, 0.1])[k];
      q.copy(at).addScaledVector(a, cf * wide).addScaledVector(up, sf * tall * (1 - 0.18 * cf * (top ? 1 : -1))); const o = q.clone(), r2 = o.clone().sub(c), flat = r2.addScaledVector(n, -r2.dot(n)).length(), ball = Math.sqrt(Math.max(0, R * R - flat * flat)) - DEEP;
      const h = skin(o), hide = h ? h.p.clone().sub(o).dot(n) : 0, out = k === 0 ? ball + 0.002 : k === 1 ? Math.max(ball + 0.012, hide * 0.5) + (top ? 0.008 : 0.002) : k === 2 ? Math.max(hide + 0.007, (Math.max(hide, ball) + ball + (top ? 0.034 : 0.012)) * 0.5) : hide - 0.002;
      rows.push(o.addScaledVector(n, out));
    }
    // (how the hide lies at a place, for the lids to be lit as it is where they meet it)
    const slope = (p) => { const D = 0.03, l = [[a, D], [a, -D], [up, D], [up, -D]].map(([v, d]) => skin(p.clone().addScaledVector(v, d))); if (l.some((h) => !h)) return null; const m = l[0].p.clone().sub(l[1].p).cross(l[2].p.clone().sub(l[3].p)).normalize(); return m.dot(n) < 0 ? m.negate() : m; };
    const at4 = (k, i) => rows[Math.max(0, Math.min(3, k)) * N + ((i + N) % N)], u = new V3(), v = new V3();
    for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) { nn.crossVectors(u.subVectors(at4(k, i + 1), at4(k, i - 1)), v.subVectors(at4(k + 1, i), at4(k - 1, i))).normalize(); if (nn.dot(n) < 0) nn.negate(); const p = at4(k, i); if (k > 1) { const lies = slope(p); if (lies) nn.lerp(lies, k > 2 ? 1 : 0.4).normalize(); } mb.vertex(p, nn, tileUV('skin', p.z * 0.4, p.y * 0.4), w, TINT.skin); }
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, A = base + k * N + i, B = base + k * N + j; if (u.crossVectors(a, up).dot(n) > 0) mb.quad(A, A + N, B + N, B); else mb.quad(A, B, B + N, A + N); }
  }
}

/** Noseband, headstall, browband, cheek straps, bit and reins. */
function bridle(mb, cast) {
  const head = (y, z) => Math.min(...z) > 1.9 && Math.min(...y) > 3.3;
  const X = new V3(1, 0, 0);
  // a band round the head in the plane through c that holds X and `up`
  const ring = (c, up, from = 0, to = Math.PI * 2, steps = 22) => {
    const out = [], u = new V3(...up).normalize(), full = to - from > 6.2;
    for (let i = 0; i < steps + (full ? 0 : 1); i++) { const f = from + ((to - from) * i) / steps, n = u.clone().multiplyScalar(Math.cos(f)).addScaledVector(X, Math.sin(f)), h = cast(new V3(...c), n, { test: head, reach: 0.8 }); if (h) out.push({ p: h.p, n, w: h.w }); }
    return smoothLine(out);
  };
  strap(mb, ring([0, 3.8, 3.06], [0, 0.73, 0.68]), 0.075, { closed: true }); // noseband
  strap(mb, ring([0, 4.08, 2.5], [0, 1, -0.06], 0, Math.PI * 2, 26), 0.06, { closed: true }); // over the poll behind the ears, and under the throat
  strap(mb, ring([0, 4.12, 2.62], [0, 0.72, 0.69], -1.62, 1.62, 20), 0.07); // across the brow
  for (const s of [1, -1]) {
    const side = (y, z, up = 0) => { const n = new V3(s, up, 0).normalize(), h = cast(new V3(0, y, z), n, { test: head, reach: 0.8 }); return h && { p: h.p, n, w: h.w }; };
    const line = []; for (let i = 0; i <= 9; i++) { const t = i / 9, q = side(4.14 - 0.54 * t, 2.5 + 0.62 * t); if (q) line.push(q); }
    strap(mb, smoothLine(line), 0.065);
    const brow = side(4.16, 2.5), bit = side(3.57, 3.13);
    if (brow) boss(mb, brow, 0.05);
    if (!bit) continue;
    mb.add(new THREE.TorusGeometry(0.06, 0.014, 5, 12).rotateY(Math.PI / 2).translate(bit.p.x + s * 0.02, bit.p.y, bit.p.z), () => bit.w, 'steel', TINT.none, [0.3, 0.3]);
    // the reins run along the neck to the rider's left hand, or with nobody up lie over the withers: see LOOSE in stage.js
    for (const [hold, ey, ez, sag] of [[HELD.sword, 3.94, 0.98, 0.12], [HELD.hilt, 3.98, 0.86, 0.14]]) {
    const rein = [];
    const held = hold === HELD.sword, N = held ? 22 : 18;
    for (let i = 0; i <= N; i++) {
      // held, they keep low along the neck until they are under the rim of the shield, and only then come up to the fist behind it
      if (i > 18) { const u = (i - 18) / 4; rein.push({ p: new V3(s * (0.24 - 0.2 * u), 3.94 + 0.36 * u, 0.98 - 0.06 * u), n: new V3(s, 0.15, 0).normalize(), w: mb.bone(SEAT.bone) }); continue; }
      const t = i / 18, y = bit.p.y + (ey - bit.p.y) * t - Math.sin(t * Math.PI) * sag, z = bit.p.z + (ez - bit.p.z) * t;
      const h = cast(new V3(0, y, z), new V3(s, 0, 0), { reach: 0.9 }), x = Math.max(Math.abs(bit.p.x) * (1 - t) + 0.05 * t + 0.02, h ? h.r + 0.03 : 0);
      rein.push({ p: new V3(s * x, y, z), n: new V3(s, 0.15, 0).normalize(), w: h ? h.w : t < 0.3 ? bit.w : held && t > 0.85 ? mb.bone(SEAT.bone) : mb.softWeights(new V3(s * x, y, z), null, 0.25) });
    }
    for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) { rein[i].p.x = Math.max(Math.abs(rein[i].p.x), (Math.abs(rein[i - 1].p.x) + Math.abs(rein[i + 1].p.x)) / 2) * s; rein[i].w = blend([[rein[i - 1].w, 0.25], [rein[i].w, 0.5], [rein[i + 1].w, 0.25]]); }
    mb.hold = hold; strap(mb, rein, 0.05, { thick: 0.012 }); mb.hold = 0;
    }
  }
}

/** The breast strap and breeching that keep the saddle from sliding, hung with bosses. */
function harness(mb, cast) {
  const round = (c, from, to, steps, drop) => {
    const out = [], opt = { test: TRUNK, reach: 1.7 };
    for (let i = 0; i <= steps; i++) { // (it lies flat against whatever slope is under it)
      const f = from + ((to - from) * i) / steps, n = new V3(Math.sin(f), 0, Math.cos(f)), o = new V3(c[0], c[1] - drop * Math.cos(((i / steps) - 0.5) * Math.PI), c[2]), h = cast(o, n, opt); if (!h) continue;
      const over = cast(o.clone().setY(o.y + 0.07), n, opt), under = cast(o.clone().setY(o.y - 0.07), n, opt), lean = over && under ? Math.max(-0.7, Math.min(0.7, (under.r - over.r) / 0.14)) : 0;
      out.push({ p: h.p.addScaledVector(n, over && under ? Math.max(0, (over.r + under.r) / 2 - h.r) : 0), n: new V3(n.x, lean, n.z).normalize(), w: h.w });
    }
    return smoothLine(smoothLine(out));
  };
  const breast = round([0, 3.05, 0.75], -1.75, 1.75, 26, 0.22), rump = round([0, 3.0, -0.6], Math.PI - 1.7, Math.PI + 1.7, 28, 0.3);
  strap(mb, breast, 0.1, { lift: 0.014 }); strap(mb, rump, 0.085, { lift: 0.014 });
  for (const f of [0.22, 0.36, 0.5, 0.64, 0.78]) boss(mb, breast[Math.round(f * (breast.length - 1))], f === 0.5 ? 0.085 : 0.06);
  for (const f of [0.2, 0.8]) boss(mb, rump[Math.round(f * (rump.length - 1))], 0.06);
}
const TRUNK = (y, z) => Math.min(...y) > 1.5 && Math.max(...y) < 3.9 && Math.max(...z) < 2.2;

/** Mane, forelock and tail: tapering locks laid over the model's own solid ones. */
function locks(mb, cast, body) {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // line: [{ p, n, w }], side: which way the lock is broad
  const lock = (line, side, width) => {
    const base = mb.count, N = line.length, tone = 0.7 + rnd() * 0.75, wave = rnd() * 0.12, u0 = rnd() * 0.7, p = new V3(), nn = new V3();
    line.forEach((q, i) => { const t = i / (N - 1), w = width * 0.5 * (t > 0.99 ? 0.04 : 1 - t ** 1.6 * 0.86), c = tone * (0.85 + t * 0.3); mb.loose = q.loose ?? (0.16 + wave) * t * t; for (const k of [-1, 1]) { p.copy(q.p).addScaledVector(q.side || side, k * w); nn.copy(q.n).addScaledVector(q.side || side, k * 0.5).normalize(); mb.vertex(p, nn, tileUV('hair', u0 + (k + 1) * 0.12, t * 0.9), q.w, TINT.accent, [c, c, c]); } });
    for (let i = 0; i < N - 1; i++) { const r = base + i * 2; mb.quad(r, r + 1, r + 3, r + 2); }
    mb.loose = 0;
  };
  const axis = (t) => new V3(0, 2.95 + 1.3 * t, 1.42 + 1.12 * t), back = new V3(0, 0.63, -0.78), along = new V3(0, 0.78, 0.63), X = new V3(1, 0, 0);
  for (let i = 0; i < 46; i++) {
    const t = 0.04 + (0.96 * (i + rnd() * 0.8)) / 46, s = i % 5 === 4 ? -1 : 1, top = cast(axis(t), back, { reach: 1.5 }); if (!top) continue;
    const len = (s > 0 ? 0.62 : 0.36) * (0.8 + rnd() * 0.45) * (0.65 + 0.35 * Math.sin(t * Math.PI)), sweep = 0.05 + rnd() * 0.16, line = [{ p: top.p.clone().addScaledVector(back, 0.02 + rnd() * 0.02), n: back, w: top.w }];
    for (let k = 1; k <= 5; k++) {
      const f = k / 5, o = new V3(0, top.p.y - len * f, top.p.z - sweep * f), h = cast(o, X.clone().multiplyScalar(s), { reach: 1 }), last = line[k - 1];
      const x = Math.max(h ? h.r + 0.025 + 0.02 * (1 - f) + rnd() * 0.012 : 0, Math.abs(last.p.x) * 0.98);
      line.push({ p: o.setX(s * Math.max(x, 0.07)), n: new V3(s, 0.35 * (1 - f), 0).normalize(), w: h ? h.w : last.w });
    }
    lock(line, along, 0.15 + rnd() * 0.07);
  }
  const brow = (y, z) => Math.min(...z) > 2.2 && Math.min(...y) > 3.7 && Math.max(...y) < 4.62;
  for (let i = 0; i < 17; i++) { // the forelock, thrown a little to one side
    const x0 = (i - 8) * 0.016, x1 = 0.05 + x0 * 0.9 + (rnd() - 0.5) * 0.08, len = 0.62 + (1 - Math.abs(i - 8) / 8) * 0.52 + rnd() * 0.3, line = [];
    for (let k = 0; k <= 5; k++) { const f = 1.45 - (k / 5) * len, x = x0 + ((x1 - x0) * k) / 5, n = new V3(0, Math.sin(f), Math.cos(f)), h = cast(new V3(x, 4.12, 2.6), n, { test: brow, reach: 0.9 }); if (h) line.push({ p: h.p.addScaledVector(n, 0.03 + rnd() * 0.012), n, w: h.w }); }
    if (line.length > 2) lock(line, X, 0.05 + rnd() * 0.03);
  }
  const names = ['Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7'], J = names.map((k) => mb.rig.bones[mb.rig.boneIndex[k]].getWorldPosition(new V3()));
  const curve = new THREE.CatmullRomCurve3(J), end = J[6].clone(), tail = (y, z) => Math.max(...z) < -1.35;
  for (let i = 0; i < 62; i++) {
    const deep = i % 3 === 2 ? 0.62 : 1, f = ((i * 0.618) % 1 - 0.5) * 3.7, t0 = 0.12 + rnd() * 0.46, run = 0.42 + rnd() * 0.5, free = 0.7 + rnd() * 0.6, line = [], flare = 0.04 + rnd() * 0.06; // over the top and sides: strands beneath would bunch at the dock when the tail flies
    for (let k = 0; k <= 6; k++) {
      const g = k / 6, t = t0 + run * g, over = Math.max(0, t - 1), c = curve.getPoint(Math.min(1, t)); if (over) c.copy(end).add(new V3(0, -over * 2.2, 0));
      const T = curve.getTangent(Math.min(1, t)), dir = new V3().crossVectors(X, T).normalize().multiplyScalar(Math.cos(f)).addScaledVector(X, Math.sin(f)), h = cast(c, dir, { test: tail, reach: 0.45 }), r = h && !over ? h.r * lerp(1, deep, Math.min(1, t * 2)) + 0.015 + flare * g : line.length ? line[k - 1].r * 0.93 : 0.12;
      const b = Math.min(5.999, Math.min(1, t) * 6), j = Math.floor(b);
      line.push({ loose: Math.min(1, TAIL_LOOSE * t * t * free), p: c.addScaledVector(dir, r), n: dir, r, side: T.cross(dir).normalize(), w: blend([[mb.bone(names[j]), 1 - (b - j)], [mb.bone(names[j + 1]), b - j]]) });
    }
    lock(line, X, 0.085 + rnd() * 0.05);
  }
  // the model's own tail is a solid club: it is drawn in to a core for the locks to lie about
  const pts = Array.from({ length: 41 }, (_, i) => curve.getPoint(i / 40)), q = new V3(), dock = names.map((k) => mb.rig.boneIndex[k]);
  for (let i = 0; i < body; i++) {
    if (!dock.includes(mb.si[i * 4])) continue;
    q.fromArray(mb.pos, i * 3); let k = 0; pts.forEach((c, j) => { if (c.distanceToSquared(q) < pts[k].distanceToSquared(q)) k = j; });
    const t = k / 40; q.lerp(pts[k], 0.5 * Math.min(1, Math.max(0, t - 0.12) * 3)); mb.pos[i * 3] = q.x; mb.pos[i * 3 + 1] = q.y; mb.pos[i * 3 + 2] = q.z; mb.sway[i] = TAIL_LOOSE * t * t;
  }
}
const TAIL_LOOSE = 0.42, lerp = (a, b, k) => a + (b - a) * k;

/** A saddle cloth in the rider's colours, edged with braid, and on it a leather saddle with a horn at each corner. */
function saddle(mb, cast) {
  const cy = 2.85, dir = (ang) => new V3(Math.sin(ang), Math.cos(ang), 0), seen = new Map();
  const reach = (z, ang) => { const key = z.toFixed(3) + ',' + ang.toFixed(3); let h = seen.get(key); if (!h) { h = cast(new V3(0, cy, z), dir(ang), { test: BARREL }) || { r: 0.55, w: mb.nearestWeights(dir(ang).multiplyScalar(0.55).add(new V3(0, cy, z))) }; seen.set(key, h); } return h; };
  // cloth bridges the hollows: it lies on the highest of what is just round about
  const radius = (z, ang) => Math.max(reach(z, ang).r, ...[[0.12, 0], [-0.12, 0], [0.24, 0], [-0.24, 0], [0, 0.12], [0, -0.12], [0.12, 0.12], [-0.12, -0.12]].map(([dz, da]) => reach(z + dz, ang + da).r - 0.015));
  const on = (z, ang, lift) => { const n = dir(ang); return { p: n.clone().multiplyScalar(radius(z, ang) + lift).add(new V3(0, cy, z)), n, w: reach(z, ang).w }; };
  const sheet = (z0, z1, spread, lift, tile, tint, color, uvScale) => {
    const nz = 12, na = 20, base = mb.count;
    for (let iz = 0; iz <= nz; iz++) for (let ia = 0; ia <= na; ia++) { const q = on(z0 + ((z1 - z0) * iz) / nz, (ia / na - 0.5) * 2 * spread, lift); mb.vertex(q.p, q.n, tileUV(tile, 0.04 + (ia / na) * uvScale[0], 0.04 + (iz / nz) * uvScale[1]), q.w, tint, color); }
    for (let iz = 0; iz < nz; iz++) for (let ia = 0; ia < na; ia++) { const q = base + iz * (na + 1) + ia; mb.quad(q, q + 1, q + na + 2, q + na + 1); }
  };
  sheet(-0.8, 1.0, 1.7, 0.075, 'cloth', TINT.cloth, [1, 1, 1], [0.92, 0.92]);
  const edge = []; // round the cloth's two sides and its back
  for (let i = 0; i <= 10; i++) edge.push(on(1.0 - 0.18 * i, -1.7, 0.075));
  for (let i = 1; i <= 24; i++) edge.push(on(-0.8, -1.7 + (3.4 * i) / 24, 0.075));
  for (let i = 1; i <= 10; i++) edge.push(on(-0.8 + 0.18 * i, 1.7, 0.075));
  strap(mb, edge, 0.09, { tile: 'cloth', color: [0.95, 0.78, 0.42], thick: 0.014 });
  sheet(-0.34, 0.78, 0.66, 0.12, 'leather', TINT.none, HIDE, [0.9, 0.9]);
  for (const z of [-0.26, 0.7]) for (const s of [1, -1]) {
    const q = on(z, s * 0.42, 0.1), lean = new V3(s * 0.45, 1, z < 0 ? -0.25 : 0.3).normalize();
    const g = new THREE.CylinderGeometry(0.035, 0.085, 0.3, 8, 2).translate(0, 0.13, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), lean)).translate(q.p.x, q.p.y, q.p.z);
    mb.add(g, () => q.w, 'leather', TINT.none, [0.4, 0.4], HIDE);
  }
}

const RIDER_HIP = 0.9; // how far above his own origin a seated rider's seat is

/**
 * Where a rider sits on a horse drawn at (y, yaw) with the given clip and time: fills out.x/y/z with
 * the offset from the horse's position. C is the bake's clip table, k the horse's scale.
 */
export function seatOffset(C, clip, frame, yaw, k, riderScale, out) {
  const tr = C[clip].track;
  const f = Math.floor(frame) * 3, w = frame - Math.floor(frame), at = (i) => (w > 0 ? tr[i] + (tr[i + 3] - tr[i]) * w : tr[i]); // (he glides from frame to frame as the horse does: see glide())
  const ty = tr ? at(f + 1) - C[clip].rest[1] : 0, tz = tr ? at(f + 2) - C[clip].rest[2] : 0;
  const fwd = (SEAT.z + tz) * k;
  out.x = Math.sin(yaw) * fwd; out.z = Math.cos(yaw) * fwd;
  out.y = (SEAT.y + ty) * k - RIDER_HIP * riderScale;
  return out;
}
