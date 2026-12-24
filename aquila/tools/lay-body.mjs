// Lays a MakeHuman body (public domain, see makehuman.mjs) over the game's own skeleton in its T-pose. Shared by build-body.mjs (the
// soldiers) and build-cast.mjs (the people of the career).
import { NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { joint, baseMesh } from './makehuman.mjs';
import { WOMAN } from '../src/career/frame.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const OURS = [[/^(clavicle|shoulder)/, 'clavicle_'], [/^upperarm/, 'upperarm_'], [/^lowerarm/, 'lowerarm_'], [/^(wrist|metacarpal|finger)/, 'hand_'], [/^upperleg/, 'thigh_'], [/^lowerleg/, 'calf_'], [/^foot/, 'foot_'], [/^toe/, 'ball_'],
  [/^(root|pelvis)/, 'pelvis'], [/^spine0[45]/, 'spine_01'], [/^spine03/, 'spine_02'], [/^(spine0[12]|breast)/, 'spine_03'], [/^neck/, 'neck_01'], [/./, 'Head']];
const BONES = [...new Set(OURS.flatMap(([, n]) => (n.endsWith('_') ? [n + 'l', n + 'r'] : [n])))];
export { BONES };
/** man: the shaped body's points; fist: his fingers closed round a grip, or lying easy; fit: he may be of any height, so his trunk is stretched and his head moved until the neck is where the skeleton's is. Returns { P: points in metres, weights, nor, F, U, at(joint) }. */
export async function layBody(man, { fist = true, fit = false, woman = false } = {}) {
let low = 0; for (let i = 0; i < 13380; i++) low = Math.min(low, man[i * 3 + 1]);
const mesh = baseMesh(), S = 0.1, DOWN = -low * S, BACK = -0.02; // decimetres to metres; how far his middle is above the ground, and how far forward of ours he stands
const at = (name) => { const [x, y, z] = joint(man, name); return V(x * S, y * S + DOWN, z * S + BACK); };
const head = (b) => at(b + '____head'), tail = (b) => at(b + '____tail');

// ---------- our skeleton at rest ----------
const rest = {};
for (const n of (await new NodeIO().read('src/assets/soldier.glb')).getRoot().listNodes()) { const m = n.getWorldMatrix(); rest[n.getName()] = V(m[12], m[13], m[14]); }
if (woman) for (const [u, k] of [['l', 1], ['r', -1]]) for (const n of ['upperarm_', 'lowerarm_', 'hand_']) { rest[n + u].x -= k * WOMAN.in; rest[n + u].y -= WOMAN.down; }

// ---------- where each of his bones goes ----------
/** Carries a frame (origin, a direction, a second direction) onto another, stretched `long` along the first direction and `wide` across it. */
function carry(o, d, e, O, D, E, long, wide) {
  const frame = (x, y) => { const X = x.clone().normalize(), Z = V().crossVectors(X, y).normalize(); return new THREE.Matrix4().makeBasis(X, V().crossVectors(Z, X), Z); };
  return new THREE.Matrix4().makeTranslation(O.x, O.y, O.z).multiply(frame(D, E)).multiply(new THREE.Matrix4().makeScale(long, wide, wide)).multiply(frame(d, e).transpose()).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z));
}
const M = {}, TRUNK = V(1.06, 1, 1.03);
const trunk = new THREE.Matrix4().makeScale(TRUNK.x, 1, TRUNK.z), HEAD = 1.04, crown = trunk.clone();
if (fit) {
  const hip = head('upperleg01.L').y, neck = head('neck01'), NECK = V(0, 1.504, -0.005), k = (NECK.y - 0.942) / (neck.y - hip);
  trunk.makeTranslation(0, 0.942, NECK.z).multiply(new THREE.Matrix4().makeScale(TRUNK.x, k, TRUNK.z)).multiply(new THREE.Matrix4().makeTranslation(0, -hip, -neck.z));
  crown.makeTranslation(NECK.x, NECK.y + (woman ? WOMAN.neck : 0), NECK.z).multiply(new THREE.Matrix4().makeScale(HEAD, HEAD, HEAD)).multiply(new THREE.Matrix4().makeTranslation(-neck.x, -neck.y, -neck.z));
}
for (const s of ['L', 'R']) {
  const side = s === 'L' ? 1 : -1, u = s.toLowerCase(), ours = (n) => rest[n + '_' + u].clone();
  // arm: straight out, with the elbow's hinge upright so that it folds forward
  const shoulder = head('upperarm01.' + s), elbow = head('lowerarm01.' + s), wrist = head('wrist.' + s);
  const up = elbow.clone().sub(shoulder), fore = wrist.clone().sub(elbow), hinge = V().crossVectors(up, fore).normalize(), HINGE = V(0, -side, 0), OUT = V(side, 0, 0);
  const oShoulder = ours('upperarm'), oElbow = ours('lowerarm'), oWrist = ours('hand');
  const THICK = woman ? 0.98 : 1.1;
  M['upperarm01.' + s] = M['upperarm02.' + s] = carry(shoulder, up, hinge, oShoulder, OUT, HINGE, oElbow.distanceTo(oShoulder) / up.length(), THICK);
  M['lowerarm01.' + s] = carry(elbow, fore, hinge, oElbow, OUT, HINGE, oWrist.distanceTo(oElbow) / fore.length(), THICK);
  // hand: fingers out, palm down
  const HAND = woman ? 1.0 : 1.1, k = (f, j) => head(`finger${f}-${j}.${s}`), across = k(2, 1).sub(k(5, 1)), reach = k(3, 1).sub(wrist);
  const hand = carry(wrist, reach, across, oWrist, OUT, V(0, 0, 1), HAND, HAND); M['wrist.' + s] = hand;
  for (let i = 1; i <= 4; i++) M[`metacarpal${i}.${s}`] = hand;
  // the far half of the forearm has already turned part of the way with the hand
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p1 = V(), s1 = V(), p2 = V(), s2 = V();
  const a = carry(wrist, fore, hinge, oWrist, OUT, HINGE, 1, 1), b = carry(wrist, fore, V().crossVectors(V().crossVectors(fore, across), fore), oWrist, OUT, V(0, 0, 1), 1, 1);
  a.decompose(p1, q1, s1); b.decompose(p2, q2, s2);
  const turn = q2.clone().multiply(q1.clone().invert()), half = new THREE.Quaternion().slerp(turn.w < 0 ? turn.set(-turn.x, -turn.y, -turn.z, -turn.w) : turn, 0.55);
  M['lowerarm02.' + s] = new THREE.Matrix4().makeTranslation(oWrist.x, oWrist.y, oWrist.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(half)).multiply(new THREE.Matrix4().makeTranslation(-oWrist.x, -oWrist.y, -oWrist.z)).multiply(M['lowerarm01.' + s]);
  // fingers closed round a grip that runs across the palm: how far each joint has bent towards the palm, in degrees from straight out
  const point = (deg, lean = 0) => V(side * Math.cos(deg * Math.PI / 180), -Math.sin(deg * Math.PI / 180), lean).normalize();
  const CURL = fist ? { 2: [62, 152, 222], 3: [66, 160, 232], 4: [70, 164, 236], 5: [74, 166, 238] } : { 2: [14, 34, 48], 3: [20, 44, 62], 4: [26, 52, 74], 5: [30, 56, 80] }, LEAN = { 2: 0.04, 3: 0, 4: -0.03, 5: -0.06 };
  for (const f of [2, 3, 4, 5]) {
    let O = k(f, 1).applyMatrix4(hand);
    const bend = V().crossVectors(k(f, 2).sub(k(f, 1)), tail(`finger${f}-3.${s}`).sub(k(f, 2))).normalize(), flat = V().crossVectors(reach, across).normalize();
    const pivot = bend.clone().lerp(across.clone().normalize().multiplyScalar(Math.sign(bend.dot(across)) || 1), 0.6).normalize().multiplyScalar(Math.sign(bend.dot(across)) || 1); void flat;
    for (let j = 1; j <= 3; j++) {
      const from = k(f, j), to = j < 3 ? k(f, j + 1) : tail(`finger${f}-3.${s}`), D = point(CURL[f][j - 1], LEAN[f]);
      const m = carry(from, to.clone().sub(from), pivot, O, D, V(0, 0, 1), HAND, HAND); M[`finger${f}-${j}.${s}`] = m; O = to.applyMatrix4(m);
    }
  }
  { // the thumb lies over the first two fingers
    let O = k(1, 1).applyMatrix4(hand); const WAY = !fist ? [V(side * 0.62, -0.42, 0.62), V(side * 0.82, -0.4, 0.4), V(side * 0.86, -0.44, 0.22)] : [V(side * 0.6, -0.62, 0.3), V(side * 0.9, -0.42, -0.12), V(side * 0.72, 0.05, -0.7)];
    const bend = V().crossVectors(k(1, 2).sub(k(1, 1)), tail('finger1-3.' + s).sub(k(1, 2))).normalize();
    for (let j = 1; j <= 3; j++) {
      const from = k(1, j), to = j < 3 ? k(1, j + 1) : tail('finger1-3.' + s), D = WAY[j - 1].clone().normalize(), next = WAY[Math.min(2, j)].clone().normalize(), prev = WAY[Math.max(0, j - 1 - (j === 3 ? 1 : 0))].clone().normalize();
      const HB = V().crossVectors(j === 3 ? prev : D, j === 3 ? D : next).normalize();
      const m = carry(from, to.clone().sub(from), bend, O, D, HB, HAND, HAND); M[`finger1-${j}.${s}`] = m; O = to.applyMatrix4(m);
    }
  }
  M['clavicle.' + s] = M['shoulder01.' + s] = carry(head('clavicle.' + s), shoulder.clone().sub(head('clavicle.' + s)), V(0, 0, 1), head('clavicle.' + s).applyMatrix4(trunk), oShoulder.clone().sub(head('clavicle.' + s).applyMatrix4(trunk)), V(0, 0, 1), oShoulder.distanceTo(head('clavicle.' + s).applyMatrix4(trunk)) / shoulder.distanceTo(head('clavicle.' + s)), woman ? 1 : 1.05);
  // leg: straight down. The foot points ahead and keeps its sole on the ground
  const hip = head('upperleg01.' + s), knee = head('lowerleg01.' + s), ankle = head('foot.' + s), oHip = ours('thigh'), oKnee = ours('calf'), oAnkle = ours('foot').setY(ankle.y);
  const AHEAD = V(0, 0, 1), thigh = knee.clone().sub(hip), calf = ankle.clone().sub(knee), FAT = 1.02;
  M['upperleg01.' + s] = M['upperleg02.' + s] = carry(hip, thigh, AHEAD, oHip, oKnee.clone().sub(oHip), AHEAD, oKnee.distanceTo(oHip) / thigh.length(), FAT);
  M['lowerleg01.' + s] = M['lowerleg02.' + s] = carry(knee, calf, AHEAD, oKnee, oAnkle.clone().sub(oKnee), AHEAD, oAnkle.distanceTo(oKnee) / calf.length(), FAT);
  const toe = head('toe2-1.' + s).lerp(head('toe3-1.' + s), 0.5).sub(ankle).setY(0);
  const foot = carry(ankle, toe, V(0, 1, 0), oAnkle, V(side * 0.12, 0, 1), V(0, 1, 0), 1, 1); M['foot.' + s] = foot;
  for (const n of mesh.meta.bones) if (/^toe/.test(n.name) && n.name.endsWith(s)) M[n.name] = foot;
}
if (fit) for (const { name } of mesh.meta.bones) {
  const f = /^neck0(\d)/.exec(name), k = f ? +f[1] / 3 : OURS.find(([re]) => re.test(name))[1] === 'Head' ? 1 : 0; if (!k) continue;
  M[name] = new THREE.Matrix4().set(...Array.from({ length: 16 }, (_, i) => { const e = (i % 4) * 4 + (i >> 2); return trunk.elements[e] * (1 - k) + crown.elements[e] * k; }));
}
const onHead = (x, y, z) => { const v = V(x * S, y * S + DOWN, z * S + BACK).applyMatrix4(crown); return [v.x, v.y, v.z]; };
const boneFor = mesh.meta.bones.map(({ name }) => { const n = OURS.find(([re]) => re.test(name))[1]; return BONES.indexOf(n.endsWith('_') ? n + name.at(-1).toLowerCase() : n); });

// ---------- lay the skin over the bones ----------
const N = mesh.meta.vertexCount, P = new Float32Array(N * 3), weights = [], p = V(), q = V();
for (let i = 0; i < N; i++) {
  p.set(man[i * 3] * S, man[i * 3 + 1] * S + DOWN, man[i * 3 + 2] * S + BACK); const sum = V(), w = new Map(); let total = 0;
  for (let k = mesh.wOff[i]; k < mesh.wOff[i + 1]; k++) {
    const b = mesh.wBone[k], v = mesh.wVal[k]; sum.addScaledVector(q.copy(p).applyMatrix4(M[mesh.meta.bones[b].name] || trunk), v); total += v; w.set(boneFor[b], (w.get(boneFor[b]) || 0) + v);
  }
  if (total) sum.multiplyScalar(1 / total); P.set([sum.x, sum.y, sum.z], i * 3);
  const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), t = top.reduce((a, b) => a + b[1], 0) || 1; weights.push(top.map(([b, v]) => [b, v / t]));
}
// normals over the whole skin, so that there is none of the seams where the picture is cut
const nor = Array.from({ length: N }, () => V()), F = mesh.faceVerts, U = mesh.faceUVs, e1 = V(), e2 = V(), pt = (i) => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
for (let f = 0; f < F.length; f += 4) { const v = [F[f], F[f + 1], F[f + 2], F[f + 3]]; if (v.some((i) => i >= 13380)) continue;
  const n = e1.subVectors(pt(v[2]), pt(v[0])).cross(e2.subVectors(pt(v[3]), pt(v[1]))).clone(); for (const i of v) nor[i].add(n);
}
return { P, weights, nor, F, U, N, M, head, mesh, onHead };
}
