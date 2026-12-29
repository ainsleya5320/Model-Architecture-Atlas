// The fighting moves: node tools/moves-test.mjs. Every way of doing a thing must keep the time of the thing itself (the rules know only that), nobody may
// move faster than a man can or end up under the ground, and nobody may jump when he goes from one movement to the next.
import { readFileSync } from 'node:fs';
import { loadRig } from './rig-node.mjs';
import { unpackMoves } from '../src/soldier/moves.js';
import { buildActionClips, bakeAnimations, bakedAt, glide, clipRow } from '../src/soldier/anim.js';
import { Repertoire, MINE, fallOf } from '../src/battle/repertoire.js';
import { Poise } from '../src/battle/poise.js';
import { Battle } from '../src/battle/sim.js';

let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const rig = await loadRig(); rig.moves = unpackMoves(readFileSync(new URL('../src/assets/moves.bin', import.meta.url)));
const bake = bakeAnimations(rig, buildActionClips(rig)), C = bake.clips, D = bake.texture.image.data, bone = Object.fromEntries(rig.bones.map((b, i) => [b.name, i]));
const at = (row, n) => { const o = bakedAt(bake, row, bake.col[bone[n]]), v = rig.bonePos[n]; return [0, 4, 8].map((k) => D[o + k] * v.x + D[o + k + 1] * v.y + D[o + k + 2] * v.z + D[o + k + 3]); };
const glided = (row, n) => { const g = glide(row, row, 0), a = at(g.a, n), b = at(g.b, n); return a.map((k, i) => k + (b[i] - k) * g.w); }, gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

// ---------- the clips ----------
const made = Object.keys(rig.moves.clips || rig.moves).filter((n) => C[n]); ok(made.length >= 40, `only ${made.length} moves came through`);
for (const n of made) {
  const kind = n.match(/^[a-z]+/)[0], c = C[n], base = C[kind];
  if (['thrust', 'slash', 'overhead', 'backhand'].includes(kind)) ok(Math.abs(c.duration - base.duration) < 0.02 && Math.abs(c.hit - base.hit) < 0.02 && Math.abs(c.chamber - base.chamber) < 0.02, `${n} does not keep the time of a ${kind}: ${[c.duration, c.hit, c.chamber]} against ${[base.duration, base.hit, base.chamber]}`);
  let fast = 0, low = 9; const dt = c.duration / (c.frames - 1);
  for (let f = 0; f < c.frames; f++) { for (const b of ['hand_r', 'hand_l', 'Head']) { const p = at(c.row + f, b); low = Math.min(low, p[1]); if (f) fast = Math.max(fast, gap(p, at(c.row + f - 1, b)) / dt); } }
  ok(fast < 36, `${n}: something moves at ${fast.toFixed(0)} m/s`); ok(low > -0.03, `${n}: something is ${low.toFixed(2)} m under the ground`);
  if (kind === 'death') ok(at(c.row + c.frames - 1, 'Head')[1] < 0.45, `${n}: he is not down at the end of it`);
}
// a blow has to look like one: well apart from every other way of striking it, somewhere on the way
for (const kind of ['thrust', 'slash', 'overhead', 'backhand']) { const l = [kind, ...made.filter((n) => n.startsWith(kind))]; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) { let far = 0; for (let t = 0; t < 0.7; t += 0.05) for (const b of ['hand_r', 'Head', 'foot_l', 'foot_r', 'pelvis']) far = Math.max(far, gap(glided(clipRow(C[l[i]], t), b), glided(clipRow(C[l[j]], t), b))); ok(far > 0.12, `${l[i]} and ${l[j]} can hardly be told apart (${far.toFixed(2)} m)`); } }
// gliding from pose to pose: half way in time is half way in place, and the rows it asks for are there
{ const c = C.slash, r = c.row + 20.5, g = glide(r, r, 0); ok(g.a === c.row + 20 && g.b === c.row + 21 && Math.abs(g.w - 0.5) < 1e-6, 'a man does not glide between two poses'); const e = glide(c.row + c.frames - 1, 0, 0); ok(e.a === c.row + c.frames - 1 && e.b === e.a, 'the last pose runs on into the next clip'); }

// ---------- which of them he uses ----------
const ways = new Repertoire(C, (a) => a.wild), man = (id, x = {}) => ({ id, anim: 'guard', prevAnim: 'stand', state: 'idle', stateT: 0, animT: 0, prevT: 0, blend: 0, speed: 0, wild: false, ...x });
for (const wild of [false, true]) for (const seat of [false, true]) {
  const used = {}; let twice = 0, n = 0;
  for (let id = 0; id < 60; id++) { let last = ''; for (let k = 0; k < 12; k++) { const a = man(id, { wild }), way = ways.pick(a, 'thrust', k, seat); ok(!seat || way === 'thrust' || C['m_' + way], `no ${way} for a man on a horse`); used[way] = (used[way] || 0) + 1; n++; if (way === last) twice++; last = way; } }
  ok(Object.keys(used).length >= (seat ? 3 : 4), `only ${Object.keys(used)} are used (${seat ? 'mounted' : 'on foot'})`); ok(twice / n < 0.2, `${twice} of ${n} thrusts repeat the one before`);
}
for (const kind of ['thrust', 'slash', 'overhead', 'backhand', undefined]) for (const [missile, stone] of [[false, false], [true, false], [true, true]]) for (const side of ['front', 'flank', 'rear']) for (const seat of [false, true]) for (const [type, name] of [['block', 'block'], ['wound', 'hit'], ['wound', 'hitHead']]) {
  const a = man(200), b = man(201); ways.heed({ type, a, b, kind, missile, stone, side }, 5); for (let i = 0; i < 4; i++) { const way = ways.pick(b, name, 5.1, seat); ok(way === name || C[(seat ? 'm_' : '') + way], `${way}, for ${name} by ${kind}, is not there`); }
}
for (const [k, l] of Object.entries(MINE)) for (const n of l) ok(C[n] && C['m_' + n] || n === k, `the player has no ${n}`);
{ const seen = new Set(); for (const clip of ['death', 'deathBack']) for (const hard of [false, true]) for (let u = 0; u < 1; u += 0.01) { const f = fallOf(clip, u, hard); seen.add(f); ok(C[f], `nobody can fall by ${f}`); } ok(seen.size >= 10, `only ${seen.size} ways of falling`); }

// ---------- from one to the next ----------
// a man stands, walks a step, thinks better of it, strikes, is struck, gets over it and walks off: his head, hands and feet never jump
{
  const B = new Battle({ timing: C }), a = man(0, { anim: 'stand' }), poise = new Poise(), w = new Repertoire(C, () => false); poise.clear(1); let last = null, worst = [0], t = 0;
  const script = [[0.5, 'guard'], [0.3, 'walk'], [0.06, 'guard'], [0.05, 'walk'], [0.5, 'guard'], [1.0, 'thrust', 'attack'], [0.4, 'guard'], [0.33, 'hit', 'hit'], [0.1, 'guard'], [0.06, 'walk'], [0.5, 'guard'], [1.07, 'stagger', 'stagger'], [0.4, 'guard'], [0.5, 'overhead', 'attack'], [0.5, 'overhead', 'attack'], [0.8, 'guard']];
  for (const [T, name, state = 'idle'] of script) { a.state = state; a.stateT = 0; if (a.anim === name) { a.prevAnim = name; a.prevT = a.animT; a.blend = 1; a.animT = 0; } else B.setAnim(a, name, state === 'idle' ? a.animT : 0);
    if (state === 'hit' || state === 'stagger') w.heed({ type: 'wound', a: man(1), b: a, kind: 'thrust' }, t);
    for (let s = 0; s < T; s += 1 / 60) {
      poise.look(a); const way = w.now(a, a.anim, t, false), before = w.was(a, a.prevAnim), over = w.still(a, t); let A = clipRow(C[way], w.t(a, t)), Z = a.blend > 0 ? poise.prior(a, clipRow(C[before], w.wasT(a, t))) : A, k = a.blend;
      if (over) { const e = Math.min(1, over.left / 0.24); Z = A; A = clipRow(C[over.way], over.t); k = 1 - e * e * (3 - 2 * e); } poise.shown(0, A, Z, k);
      const now = ['Head', 'hand_l', 'foot_l', 'foot_r'].map((b) => { const p = glided(A, b), q = glided(Z, b); return p.map((v, i) => v + (q[i] - v) * k); }); if (last) now.forEach((p, i) => { const d = gap(p, last[i]); if (d > worst[0]) worst = [d, name, s.toFixed(2), i]; }); last = now;
      a.stateT += 1 / 60; a.animT += 1 / 60; a.blend = Math.max(0, a.blend - 1 / 60 / 0.18); t += 1 / 60;
    } }
  ok(worst[0] < 0.26, `he jumps ${worst[0].toFixed(2)} m going into ${worst[1]} at ${worst[2]} s (${['head', 'left hand', 'left foot', 'right foot'][worst[3]]})`); console.log('greatest step between two pictures', worst[0].toFixed(3), 'm, in', worst[1], worst[2], ['head', 'left hand', 'left foot', 'right foot'][worst[3]]);
}
console.log(bad ? `${bad} failed` : `moves: all well (${made.length} made, ${Object.keys(C).length} clips, ${bake.rows} poses)`); process.exit(bad ? 1 : 0);
