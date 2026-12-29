// Makes src/assets/moves.bin: more ways for a man to strike, cover himself, flinch, stagger, shift his feet and fall than his animation library has.
// Where a body moves as only a living one does (the drive of a thrust from the back foot, a fighter who will not stand still, a man who folds up and goes
// down), it is taken from recordings of real people: the Carnegie Mellon motion-capture library, see CREDITS.md. They were boxers, martial artists and
// students getting up off a mat, none of them with a shield: how that and the sword are held is worked out here, over what their bodies do.
//   node tools/build-moves.mjs            (wants assets-src/mocap/*.glb and assets-src/all-clips.glb)
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { read, facing, smooth, BONES } from './mocap.mjs';
import { loadRig, parse } from './rig-node.mjs';
const { buildActionClips } = await import('../src/soldier/anim.js'), { mirrored } = await import('../src/soldier/mirror.js');

const V3 = THREE.Vector3, Q = THREE.Quaternion, FPS = 30, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), Y = V(0, 1, 0), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const rig = await loadRig(), bone = Object.fromEntries(rig.bones.map((b) => [b.name, b])), hips = bone.pelvis, root = hips.parent;
const game = buildActionClips(rig), raw = Object.fromEntries((await parse('assets-src/all-clips.glb')).animations.map((c) => [c.name, c])), rest = Object.fromEntries(BONES.map((n) => [n, bone[n].quaternion.clone()]));
rig.scene.updateMatrixWorld(true); const rootInv = root.matrixWorld.clone().invert();
const wp = (n) => bone[n].getWorldPosition(V()), wq = (n) => bone[n].getWorldQuaternion(new Q()), axis = (a, by) => new Q().setFromAxisAngle(a, by);
const setW = (n, q) => { const b = bone[n]; b.quaternion.copy(b.parent.getWorldQuaternion(new Q()).invert().multiply(q)); b.updateMatrixWorld(true); };

// ---------- a man in one moment: the turn of every bone, and where his hips are ----------
/** Reads a clip at any time. pin: his hips are kept from travelling (0 not at all, 1 altogether). */
function reader(clip, pin = 0) {
  const at = {}; for (const t of clip.tracks) { const [n, p] = t.name.split('.'); if (BONES.includes(n) && p === 'quaternion') at[n] = t.createInterpolant(new Float32Array(4)); else if (n === 'pelvis' && p === 'position') at.x = t.createInterpolant(new Float32Array(3)); }
  const hip = (t) => V().fromArray(at.x.evaluate(t)).applyMatrix4(root.matrixWorld), idle = reader.idle;
  return (t) => { t = clamp(t, 0, clip.duration - 1e-4); const x = hip(t); if (pin && idle) { x.x += (idle.x - x.x) * pin; x.z += (idle.z - x.z) * pin; } return { q: Object.fromEntries(BONES.map((n) => [n, at[n] ? new Q().fromArray(at[n].evaluate(t)) : rest[n].clone()])), x }; };
}
reader.idle = reader(game.stand)(0).x;
const mix = (a, b, w, of = () => 1) => (w <= 0 ? a : { q: Object.fromEntries(BONES.map((n) => [n, a.q[n].clone().slerp(b.q[n], w * of(n))])), x: a.x.clone().lerp(b.x, w * of('pelvis')) });
const put = (p) => { for (const n of BONES) bone[n].quaternion.copy(p.q[n]); hips.position.copy(p.x).applyMatrix4(rootInv); hips.updateMatrixWorld(true); };
const take = () => ({ q: Object.fromEntries(BONES.map((n) => [n, bone[n].quaternion.clone()])), x: wp('pelvis') });
const LEGS = /^(pelvis|thigh|calf|foot|ball)/;

/** Bends an arm or a leg as he has it now until its end is at `to`; the elbow or knee keeps to the side it is on, or goes towards `pole`. */
function reachTo(up, lo, end, to, pole) {
  const S = wp(up), E = wp(lo), H = wp(end), l1 = S.distanceTo(E), l2 = E.distanceTo(H), d = V().subVectors(to, S), len = Math.min(d.length(), (l1 + l2) * 0.998), dir = d.normalize(), endQ = wq(end);
  const out = (pole || V().subVectors(E, S).normalize().addScaledVector(V().subVectors(E, H).normalize(), 0.6)).clone(); out.addScaledVector(dir, -out.dot(dir)); if (out.lengthSq() < 1e-6) out.set(0, 0, 1); out.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), e = S.clone().addScaledVector(dir, a).addScaledVector(out, h), g = S.clone().addScaledVector(dir, len);
  setW(up, new Q().setFromUnitVectors(E.sub(S).normalize(), e.clone().sub(S).normalize()).multiply(wq(up)));
  setW(lo, new Q().setFromUnitVectors(wp(end).sub(wp(lo)).normalize(), g.sub(wp(lo)).normalize()).multiply(wq(lo))); setW(end, endQ);
}
/** Turns the wrist until the blade points along `dir` (w: how nearly). */
const aim = (dir, w = 1) => { const q = wq('hand_r'), z = V(0, 0, 1).applyQuaternion(q), by = new Q().slerp(new Q().setFromUnitVectors(z, dir.clone().normalize()), w); setW('lowerarm_r', new Q().slerp(by, 0.12).multiply(wq('lowerarm_r'))); setW('hand_r', by.multiply(q)); };
/** His face towards the enemy, w: how nearly. */
const headRest = rig.boneQuat.Head.clone().invert(), regard = (w, down = 0.08, side = 0) => { for (const [n, k] of [['neck_01', 0.45], ['Head', 1]]) { const f = V(0, 0, 1).applyQuaternion(wq('Head').multiply(headRest)); setW(n, new Q().slerp(new Q().setFromUnitVectors(f, V(Math.sin(side), -Math.sin(down), Math.cos(side)).normalize()), w * k).multiply(wq(n))); } };
const ARM = { l: ['upperarm_l', 'lowerarm_l', 'hand_l'], r: ['upperarm_r', 'lowerarm_r', 'hand_r'] }, LEG = { l: ['thigh_l', 'calf_l', 'foot_l'], r: ['thigh_r', 'calf_r', 'foot_r'] };

/** Where the shield (or the sword) is in the guard, seen from his chest. */
const hold = (side, clip, t = 0) => { put(reader(clip)(t)); const c = wp('spine_03'), cq = wq('spine_03'), local = Object.fromEntries(['clavicle', 'upperarm', 'lowerarm', 'hand'].map((n) => [n + '_' + side, bone[n + '_' + side].quaternion.clone()])); return { side, local, p: wp('hand_' + side).sub(c), q: wq('hand_' + side), cq, elbow: wp('lowerarm_' + side).sub(c) }; };
/**
 * Puts an arm back as it is in the guard, though the body under it has moved: k is how much of the turn of his chest it goes along with. by: moved so far
 * (metres), tilt: turned so much more (a Q of the world); w: how nearly.
 */
function keep(h, { k = 0.45, by = V(), tilt = null, w = 1, elbow = null } = {}) {
  const c = wp('spine_03'), part = new Q().slerp(wq('spine_03').multiply(h.cq.clone().invert()), k), was = Object.fromEntries(Object.keys(h.local).map((n) => [n, bone[n].quaternion.clone()]));
  for (const n in h.local) bone[n].quaternion.copy(h.local[n]); bone['clavicle_' + h.side].updateMatrixWorld(true);
  reachTo(...ARM[h.side], h.p.clone().applyQuaternion(part).add(c).add(by), (elbow || h.elbow).clone().applyQuaternion(part));
  const q = part.clone().multiply(h.q); if (tilt) q.premultiply(tilt); setW('hand_' + h.side, q);
  if (w < 1) { for (const n in was) bone[n].quaternion.copy(was[n].slerp(bone[n].quaternion, w)); bone['clavicle_' + h.side].updateMatrixWorld(true); }
}
/** Lying, or on the way there: lays the shield down flat, on him or on the ground, and the sword with it (w: how far). */
const faceOf = () => V(0, 0, 1).applyQuaternion(SHIELD.q.clone().invert()), flat = (w) => {
  if (w <= 0) return; const q = wq('hand_l'), f = faceOf().applyQuaternion(q), to = V(f.x * 0.12, f.y < -0.25 ? -1 : 1, f.z * 0.12).normalize(); setW('hand_l', new Q().slerp(new Q().setFromUnitVectors(f, to), w).multiply(q));
  const h = wp('hand_l'), up = (0.1 + 0.05 * w - h.y) * w; if (up > 0) reachTo(...ARM.l, h.add(V(0, up, 0)));
  const z = V(0, 0, 1).applyQuaternion(wq('hand_r')), y = z.y; z.y *= 1 - w; if (z.lengthSq() < 0.05) z.set(0.5, 0, 1); if (Math.abs(y) > 0.02) aim(z.normalize(), 1);
  const r = wp('hand_r'), over = (0.05 - r.y) * w; if (over > 0) reachTo(...ARM.r, r.add(V(0, over, 0)));
};
const SHIELD = hold('l', game.guard, 0), SWORD = hold('r', game.guard, 0), UP = hold('l', game.block, 0.28);

// ---------- recordings ----------
const takes = {}, rec = async (id) => (takes[id] ||= await read(`assets-src/mocap/${id}.glb`));
const middle = () => wp('foot_l').add(wp('foot_r')).multiplyScalar(0.5);
put(reader(game.guard)(0)); const STAND = { mid: middle(), fl: wp('foot_l'), fr: wp('foot_r'), hip: wp('pelvis') };
/** A stretch of a recording as a clip, with him turned to face the enemy and standing where our men stand. ahead: 'fists' or the time (in the recording) at which his right hand is straight before him. */
async function piece(id, from, to, ahead, { mirror = false, settle = 1, side = -0.05, level = 1, face = null, reverse = false } = {}) {
  let m = await rec(id); if (reverse) { m = { ...m, q: [...m.q].reverse(), x: [...m.x].reverse(), yaw: [...m.yaw].reverse() }; [from, to] = [(m.n - 1) / FPS - from, (m.n - 1) / FPS - to]; } // (told in the recording's own time, from the later to the earlier)
  const a = Math.round(from * FPS), n = Math.round((to - from) * FPS) + 1, show = (i) => put({ q: Object.fromEntries(BONES.map((b, k) => [b, new Q().fromArray(m.q[i][k])])), x: V().fromArray(m.x[i]) }), way = V();
  if (face !== null) { const y = m.yaw[a] + face; way.set(Math.sin(y), 0, Math.cos(y)); } else if (ahead === 'fists') for (let i = a; i < a + n; i++) { show(i); const c = wp('spine_02'); way.add(wp('hand_r').sub(c)).add(wp('hand_l').sub(c)); } else { show(Math.round(ahead * FPS)); way.copy(wp('hand_r').sub(wp('pelvis'))); }
  const yaw = Math.atan2(way.x, way.z) + (ahead === 'fists' || face !== null ? 0 : -side), mids = []; for (let i = a; i < a + n; i++) { show(i); mids.push(middle()); }
  const s0 = mids[0], s1 = mids[n - 1], g = { ...m, n, q: m.q.slice(a, a + n), x: m.x.slice(a, a + n) }, o = facing(g, () => yaw, (i) => [s0.x + (s1.x - s0.x) * (i / (n - 1)) * settle, s0.z + (s1.z - s0.z) * (i / (n - 1)) * settle]);
  // (their floor is not always at nought)
  let low = 9; for (let i = 0; i < n; i++) { put({ q: Object.fromEntries(BONES.map((b, k) => [b, new Q().fromArray(o.q[i][k])])), x: V().fromArray(o.x[i]) }); low = Math.min(low, wp('ball_l').y, wp('ball_r').y); }
  const times = o.q.map((_, i) => i / FPS), clip = new THREE.AnimationClip(id, (n - 1) / FPS, [...BONES.map((b, k) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, o.q.flatMap((r) => r[k]))), new THREE.VectorKeyframeTrack('pelvis.position', times, o.x.flatMap((v) => V(v[0] + STAND.mid.x, v[1] - (low - 0.018) * level, v[2] + STAND.mid.z).applyMatrix4(rootInv).toArray()))]);
  clip.userData = {}; return mirror ? mirrored(rig, clip, id) : clip;
}

// ---------- making a move ----------
const out = {};
function record(name, T, frame, data = {}) { const n = Math.max(2, Math.round(T * FPS) + 1), list = []; for (let i = 0; i < n; i++) { frame((i / (n - 1)) * T, i, n); list.push(take()); } out[name] = { list, data: { duration: T, ...data } }; return out[name]; }
/** Passes through the points [time, value] without overshooting. */
function course(pts) {
  const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i])), m = x.map((_, i) => (!i ? d[0] : i === x.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t) => { if (t <= x[0]) return y[0]; if (t >= x[x.length - 1]) return y[y.length - 1]; let i = 0; while (t > x[i + 1]) i++; const h = x[i + 1] - x[i], u = (t - x[i]) / h, a = u * u * (3 - 2 * u), b = u * u * u; return y[i] * (1 - a) + y[i + 1] * a + h * (m[i] * (b - 2 * u * u + u) + m[i + 1] * (b - u * u)); };
}
const guardAt = reader(game.guard), KIND = { thrust: { T: 1, c: 0.15, h: 0.24 }, slash: { T: game.slash.duration, c: 0.3, h: 0.42 }, overhead: { T: game.overhead.duration, c: 0.2, h: 0.27 }, backhand: { T: game.backhand.duration, c: 0.2, h: 0.27 } };
/** How far on the blow is: 0 till he has drawn back, 1 when it lands, and down to 0 again as he recovers. */
const drive = (k, t, back = 0.4) => ease((t - k.c * 0.6) / (k.h - k.c * 0.6)) * (1 - ease((t - k.h - 0.06) / back));
/** A blow. src: the clip his body comes from, time: [[time in the blow, time in the clip]…]; legs: how much of its legs he keeps; point: which way the blade looks when it lands. */
function strike(name, kind, src, time, { legs = 1, sink = 0, pin = 0, point = null, shield = {}, ends = [0.1, 0.4], k = 0.35, more = null, back = 0.4, eyes = 0.85, level = 0 } = {}) {
  const K = KIND[kind], body = reader(src, pin), when = course(time);
  record(name, K.T, (t) => {
    const g = guardAt(t), go = drive(K, t, back), on = Math.min(ease(t / ends[0]), 1 - ease((t - (K.T - ends[1])) / ends[1])); let p = body(when(t));
    if (legs < 1) p = mix(p, g, 1 - legs, (n) => +LEGS.test(n)); p = mix(g, p, on); put(p);
    if (sink) lower(sink * on); more?.(t, go, on, K);
    regard(eyes * on); keep(SHIELD, { k, by: (shield.by || V()).clone().multiplyScalar(go), tilt: shield.tilt ? new Q().slerp(shield.tilt, go) : null });
    if (level) aim(V(0, 0.45, 1), level * on * (1 - go)); if (point) aim(point, go * 0.92);
  }, { kind, chamber: K.c, hit: K.h, strike: true });
  put(out[name].list[Math.round(K.h * FPS)]); const h = wp('hand_r'), tip = h.clone().addScaledVector(V(0, 0, 1).applyQuaternion(wq('hand_r')), 0.6); console.log(name.padEnd(14), 'hand', h.toArray().map((v) => v.toFixed(2)).join(' '), ' tip', tip.toArray().map((v) => v.toFixed(2)).join(' '), ' hips', wp('pelvis').toArray().map((v) => v.toFixed(2)).join(' '), ' feet', wp('foot_l').z.toFixed(2), wp('foot_r').z.toFixed(2));
}
/** Hips down by so much, the feet where they are. */
function lower(by) { move({ hip: V(0, -by, 0) }); }
/** Moves his hips and his feet by so much; whatever is not named stays where it is, and his knees see to the rest. */
function move({ hip = V(), turn = 0, l = V(), r = V() }) {
  const at = { l: wp('foot_l').add(l), r: wp('foot_r').add(r) }, fq = { l: wq('foot_l'), r: wq('foot_r') }; const q = wq('pelvis');
  hips.position.copy(wp('pelvis').add(hip)).applyMatrix4(rootInv); hips.updateMatrixWorld(true); if (turn) setW('pelvis', axis(Y, turn).multiply(q));
  for (const s of 'lr') { reachTo(...LEG[s], at[s]); setW('foot_' + s, fq[s]); }
}
/** Bends his back: v is the axis (of the world), its length the angle; shared out over the three joints. */
const lean = (v, parts = [0.4, 0.33, 0.27]) => { const a = v.length(); if (a > 1e-4) ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => setW(n, axis(v.clone().divideScalar(a), a * parts[i]).multiply(wq(n)))); };
/** A jolt: there in `up` seconds and dying away in about `down`. */
const jolt = (t, up, down) => (t < 0 ? 0 : t < up ? Math.sin((t / up) * Math.PI / 2) : Math.exp(-(((t - up) / down) ** 2) * 2.2));
/** Something done from the guard: f(t) moves him about, and then his arms come after. arms(t): { shield, sword } as for keep(). */
function act(name, T, f, arms = () => ({}), data = {}) {
  record(name, T, (t) => { put(guardAt(t)); f(t); const a = arms(t); keep(SHIELD, a.shield); keep(SWORD, a.sword); if (a.aim) aim(a.aim[0], a.aim[1]); regard(a.eyes ?? 0.7, a.down ?? 0.08, a.side ?? 0); }, data);
}

await import('./moves-list.mjs').then((m) => m.default({ game, raw, reader, piece, strike, record, act, move, lean, jolt, keep, aim, flat, lift: (by) => { hips.position.copy(wp('pelvis').add(V(0, by, 0))).applyMatrix4(rootInv); hips.updateMatrixWorld(true); }, regard, lower, mix, put, take, wp, wq, setW, reachTo, course, ease, clamp, V, axis, Q, THREE, SHIELD, SWORD, UP, guardAt, out, KIND, LEGS, rig, STAND, bone, mirrored, LEG }));

// ---------- written down: 16 bits to a number ----------
const names = Object.keys(out), about = { fps: FPS, bones: BONES, clips: {} }, W = BONES.length * 4 + 3; let at = 0; for (const n of names) { about.clips[n] = { at, n: out[n].list.length, ...out[n].data }; at += out[n].list.length; }
const data = new Int16Array(at * W); let o = 0; for (const n of names) { let was = null; for (const p of out[n].list) { BONES.forEach((b, k) => { const q = p.q[b]; if (was && was.q[b].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.normalize(); data[o++] = Math.round(q.x * 32767); data[o++] = Math.round(q.y * 32767); data[o++] = Math.round(q.z * 32767); data[o++] = Math.round(q.w * 32767); }); const x = p.x.clone().applyMatrix4(rootInv); for (const v of [x.x, x.y, x.z]) data[o++] = Math.round(v * 10000); was = p; } }
let head = Buffer.from(JSON.stringify(about)); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]); const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const file = Buffer.concat([size, head, Buffer.from(data.buffer)]); writeFileSync('src/assets/moves.bin', file); console.log(names.length, 'moves', at, 'frames', (file.length / 1e3).toFixed(0), 'kB', '(' + (gzipSync(file).length / 1e3).toFixed(0) + ' packed)');
