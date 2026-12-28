// Drawing the elephants (what they do is decided in beasts.js): the animal, the man on its neck and the two in its tower, what
// becomes of those three when it falls, the arrows that stay in its hide, and what its feet do to the ground.
import { clipRow } from '../soldier/anim.js';
import { carried, RIDERS, HIDES } from '../soldier/elephant.js';
import { BONES } from '../soldier/elephant-bones.js';

const own = (id, k) => { const v = Math.sin(id * 91.7 + k * 47.3) * 9341.7; return v - Math.floor(v); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (k) => k * k * (3 - 2 * k);
const HIP = 0.98, UPRIGHT = -1.36, POISED = -0.22, RELEASE = 0.55; // how far a rider's hips are above his feet; how a javelin is held, waiting and about to go; when it leaves the hand
const SEATS = [RIDERS.mahout, ...RIDERS.tower], LEAVES = [0.95, 1.05, 0.8], FLIGHT = 0.75; // the three men; when each is thrown clear as it goes down, and how long he is about it
const WHO = 3000; // numbers for the crews, by which crowd.js knows them from one picture to the next: past those of the men and the horses

/** What an animal of a power's and its three men wear. L: the power's look (LOOKS in campaign/data.js); n: any number of its own; lin: a colour to [r, g, b]. */
export function dressed(L, n, lin) {
  const SKINS = [0xd8b08c, 0xc49a74, 0xe2c0a2, 0xb98c66], F = L.faces || [0, 1, 2, 3, 5, 7], man = (i) => ({ cloth: i ? lin(L.cloth[(n + i) % L.cloth.length]) : lin(0xb9a684), accent: lin(L.accent[(n + i) % L.accent.length]), skin: lin(SKINS[(n + i * 3) % SKINS.length], i ? 1 : 0.85), face: F[(n * 3 + i * 5) % F.length] });
  return { skin: lin(HIDES[n % HIDES.length]), cloth: lin(L.accent[0], 0.85 + 0.03 * (n % 9)), accent: lin(0xb58a34), face: 0, crew: [man(0), man(1), man(2)] };
}
/** One drawn by itself, off the field: standing (or walking, or whatever clip says) with its men on it. */
export function posed(art, { id = 1, x = 0, y = 0, z = 0, yaw = 0, clip = 'eIdle', t = 0, time = 0, scale = 1, coat }) {
  const men = [0, 1].map(() => ({ shots: 1, t: 99, yaw, aim: null }));
  art.draw({ id, x, y, z, yaw, hAnim: clip, hT: t, hBlend: 0, scale, speed: clip === 'eWalk' ? 1.4 : 0, driver: true, dead: false, mad: null, crew2: men, stateT: 0 }, 0, { roll: 0, pitch: 0 }, coat, { dirt: [], bloodOn: () => 0 }, time, null);
}
/** For where nothing is thrown at them. */
export const NO_PINS = { has: () => false, crowd() {}, into() {} };

export class HerdArt {
  constructor({ crowd, bake, beast, pins, ground }) {
    Object.assign(this, { crowd, bake, beast, pins, ground }); this.o = {}; this.w = {}; this.p = { x: 0, y: 0, z: 0 }; this.by = new Map();
    // when each foot comes down in each gait, read off the movement itself: { at (0 to 1), and where, from the middle of the animal }
    this.falls = Object.fromEntries(['eWalk', 'eRun'].map((n) => {
      const C = bake.clips[n], list = [], N = 60;
      for (const leg of ['FrontFootL', 'FrontFootR', 'HindFootL', 'HindFootR']) {
        const i = beast.boneIndex[leg], [, , rest] = BONES[i], ys = []; for (let k = 0; k < N; k++) ys.push(carried(bake, clipRow(C, (C.duration * k) / N), i, [rest[0], 0.02, rest[2]], this.o).y);
        const low = Math.min(...ys) + 0.035; for (let k = 0; k < N; k++) if (ys[k] <= low && ys[(k + N - 1) % N] > low) { carried(bake, clipRow(C, (C.duration * k) / N), i, [rest[0], 0.02, rest[2]], this.o); list.push({ at: k / N, x: this.o.x, z: this.o.z }); break; }
      }
      return [n, list];
    }));
    carried(bake, clipRow(bake.clips.eDeath, bake.clips.eDeath.duration), beast.boneIndex.Spine, SEATS[1].p, this.o); this.side = Math.sign(this.o.x) || 1; // which way it goes over
    // where a missile may stick in it: points on its skin above the legs, with the way out of the skin there
    const g = beast.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight; this.skin = { left: [], right: [], front: [], rear: [] };
    for (let v = 0; v < P.count; v += 3) {
      const y = P.getY(v), z = P.getZ(v), nx = N.getX(v), nz = N.getZ(v), b = BONES[I.getX(v)][0]; if (y < 1.35 || y > 2.75 || W.getX(v) < 0.5 || !/^(Spine|Pelvis|Chest|Neck)$/.test(b) || z > 1.7) continue;
      const where = Math.abs(nx) > 0.6 ? (nx > 0 ? 'left' : 'right') : nz > 0.45 ? 'front' : nz < -0.45 ? 'rear' : null; if (where) this.skin[where].push({ bone: I.getX(v), at: [P.getX(v), y, z], out: [nx, N.getY(v), nz] });
    }
  }
  /** Ready for another battle. coats: what each animal and its crew are coloured: { skin, cloth, accent, crew: [tint, tint, tint] }. */
  clear() { this.by.clear(); }
  of(a) { let s = this.by.get(a.id); if (!s) this.by.set(a.id, (s = { n: this.by.size, yaw: [0, own(a.id, 3) - 0.5, 2.4 * (own(a.id, 4) > 0.5 ? 1 : -1)], fell: null, foot: new Map() })); return s; }

  /** A point of its body, given as it stands at rest, in the world: into this.p. */
  at(a, k, tilt, rowA, rowB, blend, bone, p) {
    const o = carried(this.bake, rowA, bone, p, this.o); let { x, y, z } = o; if (blend > 0) { const w = carried(this.bake, rowB, bone, p, this.w); x += (w.x - x) * blend; y += (w.y - y) * blend; z += (w.z - z) * blend; }
    x *= k; y *= k; z *= k; const cr = Math.cos(tilt.roll), sr = Math.sin(tilt.roll), cp = Math.cos(tilt.pitch), sp = Math.sin(tilt.pitch), X = x * cr - y * sr, u = x * sr + y * cr, Y = cp * u - sp * z, Z = sp * u + cp * z, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    this.p.x = a.x + c * X + s * Z; this.p.y = a.y + Y; this.p.z = a.z - s * X + c * Z; return this.p;
  }
  draw(a, dt, tilt, coat, marks, time, eye) {
    const { crowd, bake } = this, C = bake.clips, s = this.of(a), k = a.scale, rowA = clipRow(C[a.hAnim], a.hT), b = a.hBlend > 0 && !a.dead ? a.hBlend : 0, rowB = b ? clipRow(C[a.hPrev], a.hPrevT) : rowA, dirt = marks.dirt[a.id] || 0, blood = marks.bloodOn(a.id);
    crowd.look = crowd.lid = crowd.mouth = 0; crowd.who = 2048 + a.id; crowd.add('elephant', a.x, a.y, a.z, a.yaw, rowA, rowB, b, k, coat, 0, dirt, blood, tilt.roll, tilt.pitch);
    if (this.pins.has(a.id)) this.pins.crowd(a.id, eye, a.x, a.y, a.z, a.yaw, rowA, rowB, b, k, 0);
    if (!a.driver && !s.fell) { const p = this.at(a, k, tilt, rowA, rowB, b, this.beast.boneIndex.Neck, SEATS[0].p); s.fell = { t: time, x: p.x, y: p.y - HIP, z: p.z, yaw: a.yaw }; } // (shot off its neck)
    for (let i = 0; i < 3; i++) this.man(a, s, i, k, dt, tilt, rowA, rowB, b, coat.crew[i], time, eye);
  }
  man(a, s, i, k, dt, tilt, rowA, rowB, blend, tint, time, eye) {
    const { crowd, bake } = this, C = bake.clips, type = i ? 'crewman' : 'mahout', bone = this.beast.boneIndex[SEATS[i].bone]; crowd.who = WHO + (s.n % 60) * 3 + i;
    const off = i === 0 && s.fell ? time - s.fell.t : a.dead ? a.stateT - LEAVES[i] : -1;
    if (off >= 0) { // thrown clear, and down
      const F = i === 0 ? s.fell : null, way = F ? F.yaw : a.yaw, x0 = F || this.at(a, k, tilt, clipRow(C.eDeath, LEAVES[i]), 0, 0, bone, SEATS[i].p), X0 = x0.x, Y0 = F ? F.y : x0.y - (i ? 0 : HIP), Z0 = x0.z;
      const out = F ? (own(a.id, 7) < 0.5 ? 1.5 : -1.5) : this.side * (1.5 + 0.9 * own(a.id, 10 + i)), on = [1.1, 0.5, -1.0][i], c = Math.cos(way), z = Math.sin(way), X1 = X0 + c * out + z * on, Z1 = Z0 - z * out + c * on, u = clamp(off / FLIGHT), G = this.ground(X1, Z1);
      const clip = C[own(a.id, 20 + i) < 0.5 ? 'death' : 'deathBack'] || C.death, row = clipRow(clip, Math.min(clip.duration, off * 1.15 + 0.15)), x = X0 + (X1 - X0) * u, y = u < 1 ? Y0 + (G - Y0) * u * u + 0.35 * Math.sin(Math.PI * u) * (1 - u) : G;
      crowd.lid = 1; crowd.mouth = 0.3; crowd.look = 0; crowd.add(type, x, y, Z0 + (Z1 - Z0) * u, way + (own(a.id, 30 + i) - 0.5) * 4 + u * 0.8, row, row, 0, 1, tint, 1, 0.5, 0.45); return;
    }
    const p = this.at(a, k, tilt, rowA, rowB, blend, bone, SEATS[i].p), x = p.x, y = p.y, z = p.z, wild = a.dead || (a.mad && a.hAnim === 'eRear'), t = time * (0.8 + 0.3 * own(a.id, 40 + i)) + own(a.id, 50 + i) * 9;
    crowd.look = clamp(Math.sin(t * 0.37 + i * 2) * 0.9 + 0.3 * Math.sin(t * 0.83), -1, 1); crowd.lid = 0; crowd.mouth = wild || a.mad ? 0.8 : a.speed > 3.4 ? 0.35 + 0.3 * Math.sin(t * 3) : 0;
    if (i === 0) { const r = clipRow(C.m_ready && a.speed > 3 ? C.m_ride || C.m_ready : C.m_stand, t); crowd.add(type, x, y - HIP, z, a.yaw, r, wild ? clipRow(C.m_stagger || C.m_hit, Math.min(0.4, a.dead ? a.stateT : 0.3)) : r, wild ? 0.7 : 0, 1, tint, 1, 0.15, 0); return; }
    // the two in the tower: they look about them, lean on the rail when it runs, and turn to whoever they are throwing at
    const m = a.crew2[i - 1], T = C.throw, throwing = m.t < 1.25 && !wild, base = a.yaw + (i === 1 ? 0.25 : 2.3 * Math.sign(s.yaw[2] || 1)) + 0.55 * Math.sin(t * 0.21), to = m.t < 1.8 ? m.yaw : a.speed > 3.4 && i === 2 ? a.yaw - 0.5 : base;
    s.face ||= []; s.face[i] ??= to; s.face[i] = wrap(s.face[i] + wrap(to - s.face[i]) * clamp((dt || 0) * 5)); const has = m.shots > 0 || m.aim, hold = has && (m.t < RELEASE || m.t > 1.7), still = clipRow(has ? C.j_stand : C.ready, t);
    let A = still, B = still, w = 0; if (throwing) { A = clipRow(T, Math.min(T.duration, m.t)); w = clamp(1 - m.t / 0.14, 0, 1) + clamp((m.t - 0.95) / 0.3, 0, 1); w = ease(Math.min(1, w)); } else if (wild) { A = clipRow(C.stagger, 0.25 + 0.1 * Math.sin(t * 9)); w = 0.25; } else if (a.speed > 3) { A = clipRow(C.crouch, t); w = 1 - 0.55 * clamp((a.speed - 3) / 1.2); }
    crowd.add(type, x, y, z, s.face[i], A, B, w, 1, tint, has ? 1 : 0, 0.15, 0); if (hold && !wild) this.pins.crowd(-1, eye, x, y, z, s.face[i], A, B, w, 1, 1, throwing ? UPRIGHT + (POISED - UPRIGHT) * ease(clamp(m.t / 0.2)) : UPRIGHT);
  }
  /** Something has stuck in it. from: whoever threw it. */
  stick(a, kind, from) {
    const rel = from ? wrap(Math.atan2(from.x - a.x, from.z - a.z) - a.yaw) : 0, list = this.skin[Math.abs(rel) < 0.6 ? 'front' : Math.abs(rel) > 2.5 ? 'rear' : rel > 0 ? 'left' : 'right']; if (!list.length) return;
    const q = list[Math.floor(Math.random() * list.length)]; this.pins.into(a.id, kind, q.bone, q.at, q.out);
  }
  /** Calls down(x, y, z, front) for each foot of its that has come down since this was last asked. */
  feet(a, down) {
    const F = this.falls[a.hAnim], s = this.of(a), d = this.bake.clips[a.hAnim]?.duration; if (!F || a.dead) { s.beat = undefined; return; }
    const u = (a.hT / d) % 1, was = s.gait === a.hAnim ? s.beat : undefined; s.gait = a.hAnim; s.beat = u; if (was === undefined) return; const c = Math.cos(a.yaw), z = Math.sin(a.yaw);
    for (const f of F) if (was <= u ? was < f.at && f.at <= u : f.at > was || f.at <= u) down(a.x + (c * f.x + z * f.z) * a.scale, a.y, a.z + (-z * f.x + c * f.z) * a.scale);
  }
}
