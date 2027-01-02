// What a town does for itself once the enemy is among its houses: a barricade across the way into the square (or round the front of the
// chief's hall), men on the roofs who throw down tiles, and roofs that catch as the fight comes in. Like the rest of the rules it knows
// nothing of how any of it is drawn. Where it all stands is worked out in townplan.js.
import { outOf } from './houses.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A length of barricade. hp: what it takes to break it up; hands: how many can get at it at once, and near: from how far off they come to do it;
 * most: how many lengths are set about at a time, by no more than `share` of the men before it; off: how far from its middle line a man stands
 * to fight across it, and across: how far beyond it he can find somebody; cover: what a blow over it at one of its defenders is worth; lean: how much further than usual a man can reach over it;
 * player: how much more he makes of a blow at it than another man does; turns: how long until the next man gets his chance at one of those who hold it,
 * brisk: how much sooner than elsewhere they strike again themselves; gone: with so many lengths down it is no barricade any longer, and they fight in the open.
 */
export const BAR = { hp: 700, hands: 3, near: 7, most: 4, share: 0.55, off: 0.47, across: 1.35, cover: 0.72, lean: 0.35, player: 2, rest: [0.9, 1.3], gone: 4, turns: [1.2, 1.4], brisk: 0.42 };
/** Those who hold it. along: room for a man behind it, and plug: in a way through it, where they stand two deep; call: how far off a man can be and still be sent there. */
export const LINE = { along: 0.95, plug: 0.82, call: 30, keep: 0.38, back: 2.4 }; // (keep: how near to the middle of the way those who stand in it let anybody come, and back: how fast they shove him out of it, m/s)
/** The men on the roofs. every: seconds between one man's tiles; far, close: how far out he can throw, and how close under him; true: how wide of the mark (m); harm: what one does. */
export const FOLK = { every: [5, 8.5], far: 15, close: 2, wide: 0.9, harm: [13, 15], hp: 55, duck: 0.6 };
/** Roofs that catch when this many of the enemy are in among the houses, one after another. */
export const CATCH = { men: 7, apart: 24 };

/** Where the men on the roofs stand, in the world: for town.js, and for trying the rules without it. */
export const folkOf = (plan, front, side, heightAt) => (plan.folk || []).map(({ lot: l, u, v, look }) => {
  const c = Math.cos(l.yaw), s = Math.sin(l.yaw), z0 = front + side * l.d; return { x: l.x + u * c + v * s, y: heightAt(l.x, z0) + l.h + 0.05, z: z0 - u * s + v * c, yaw: l.yaw, look };
});

export class Streets {
  constructor(battle) {
    const b = (this.b = battle), t = b.town, H = t.heart, mx = H ? (Math.min(...H.x) + Math.max(...H.x)) / 2 : 0, mz = H ? t.front + t.side * (H.d + 4) : 0;
    this.cx = mx; this.cz = mz; this.seekT = 0; this.lit = -1e9; this.entered = false; this.broken = 0; this.held = false;
    this.bars = b.houses.list.filter((h) => h.bar).map((h) => {
      const s = Math.sin(h.yaw), c = Math.cos(h.yaw), out = (h.x - mx) * s + (h.z - mz) * c >= 0 ? 1 : -1; // (the way it faces: away from those who are behind it)
      return Object.assign(h, { hp: BAR.hp, left: 1, down: false, nx: s * out, nz: c * out, ux: c, uz: -s, hands: [null, null, null], jar: 0 });
    });
    this.posts = []; for (const h of this.bars) this.lay(h, false); // (and the ways left through it: a man's width or two, to be filled with men)
    for (const [x, d, hw] of (this.bars.length && H?.gaps) || []) { const z = t.front + t.side * d; this.lay({ x, z, hw, ux: 1, uz: 0, nx: 0, nz: (z - mz) * t.side >= 0 ? t.side : -t.side }, true); }
    this.roofs = (t.blazes || []).filter((f) => f.at === Infinity);
    this.folk = (t.folk || []).map((f, i) => ({ ...f, id: i, hp: FOLK.hp, state: 'idle', stateT: f.look * 3, wait: 2 + f.look * 6, turn: f.yaw, mark: null, loosed: false, dead: false, low: 0 }));
  }
  say(type, more) { this.b.events.push({ type, ...more }); }

  // ---------- the barricade ----------
  /** Places for the men who are to hold a length of it, or an opening. */
  lay(h, gap) {
    const n = Math.max(1, Math.round((h.hw * 2) / (gap ? LINE.plug : LINE.along)));
    for (let row = 0; row < (gap ? 2 : 1); row++) for (let k = 0; k < n; k++) { const u = ((k + 0.5) / n - 0.5) * 2 * h.hw, s = gap ? -0.2 - 1.05 * row : -(h.hd + BAR.off); this.posts.push({ of: h, gap, row, k, man: null, next: 0, x: h.x + h.ux * u + h.nx * s, z: h.z + h.uz * u + h.nz * s, yaw: Math.atan2(h.nx, h.nz) }); }
  }
  /** Does this man belong to those who can be sent to hold it? */
  holds(a) { const b = this.b, u = a.unit; return !a.dead && !a.gone && !a.routing && !a.yielded && !!u && u.order === 'hold' && !u.routed && !u.sortie && b.walls.atHeart(u); }
  /** A company drawn up behind it sends men to line it, the openings first and then where the enemy is thickest; as they fall others take their places. */
  man() {
    const b = this.b, I = b.inside, ex = I.n ? I.x : 0, ez = b.town.front + b.town.side * (I.n ? I.d : b.rampart.inside); let list = null, free = null;
    for (const p of this.posts) { if (p.man && (p.man.berth !== p || !this.holds(p.man))) { if (p.man.berth === p) p.man.berth = null; p.man = null; } if (!p.man) (free ||= []).push(p); }
    // the man behind steps up into the place of one who has fallen in a way through
    this.front = this.posts.filter((p) => p.gap && !p.row); for (const p of this.front) if (!p.man) { const q = this.posts.find((o) => o.of === p.of && o.row && o.k === p.k && o.man); if (q) { p.man = q.man; p.man.berth = p; q.man = null; free.splice(free.indexOf(p), 1); free.push(q); } }
    if (!free) return; list = b.agents.filter((a) => a.team === b.home && !a.berth && !a.isPlayer && !a.chief && !a.mounted && !a.beast && !a.st.bow && !a.bearer && !a.aloft && !a.toGun && a.porter == null && a.ward == null && a.in && this.holds(a)); if (!list.length) return;
    const first = (p) => (p.gap ? 7 * p.row : 3) + Math.min(6, 0.2 * Math.hypot(p.of.x - ex, p.of.z - ez)); free.sort((p, q) => first(p) - first(q));
    for (const p of free) {
      let best = null, bd = LINE.call ** 2; for (const a of list) { if (a.berth) continue; const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } }
      if (!best) return; best.berth = p; p.man = best;
    }
  }
  /** Those who stand in a way through it give no ground while they live, and nobody gets by them. */
  hold(a, dt) {
    const p = a.berth; if (p) { if (p.gap && dt && !a.dead && (p.x - a.x) ** 2 + (p.z - a.z) ** 2 < 1.5) { const k = Math.min(1, dt * 5); a.x += (p.x - a.x) * k; a.z += (p.z - a.z) * k; } return; }
    if (!this.front || a.isPlayer || a.team === this.b.home || a.dead || a.routing || Math.abs(a.x - this.cx) > 30 || Math.abs(a.z - this.cz) > 24) return;
    for (const q of this.front) {
      const m = q.man, h = q.of; if (!m || m.dead || m.berth !== q) continue; const s = (a.x - h.x) * h.nx + (a.z - h.z) * h.nz; if (s > LINE.keep || s < -0.8 || Math.abs((a.x - q.x) * h.ux + (a.z - q.z) * h.uz) > LINE.plug * 0.62 || (m.x - q.x) ** 2 + (m.z - q.z) ** 2 > 0.5) continue;
      const k = Math.min(LINE.keep - s, LINE.back * (dt || 0.033)), v = a.vx * h.nx + a.vz * h.nz; a.x += h.nx * k; a.z += h.nz * k; if (v < 0) { a.vx -= v * h.nx; a.vz -= v * h.nz; } return;
    }
  }
  /** In among the houses, where there is no room to spread out, nobody runs up the back of the man in front of him. */
  file(a, gx, gz, v) {
    const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz); if (d < 0.5 || Math.abs(a.x - this.cx) > 34 || Math.abs(a.z - this.cz) > 26) return v;
    const ux = dx / d, uz = dz / d, far = (a.x - this.cx) ** 2 + (a.z - this.cz) ** 2; let most = v; // (whoever is nearer to the middle of the town goes first, so that no two of them wait for each other)
    this.b.near(a.x + ux * 0.62, a.z + uz * 0.62, 0.5, (o) => { if (o === a || o.team !== a.team || o.dead || o.routing || (o.x - this.cx) ** 2 + (o.z - this.cz) ** 2 > far) return; const on = (o.x - a.x) * ux + (o.z - a.z) * uz; if (on < 0.12) return; const go = Math.max(0, o.vx * ux + o.vz * uz); most = Math.min(most, go * 0.95 + Math.max(0, on - 0.72) * 2); });
    return Math.max(0.05, most);
  }
  /** Has this one got past the place where a man was to stop him? */
  past(t, p) { return (t.x - p.of.x) * p.of.nx + (t.z - p.of.z) * p.of.nz < (p.gap ? -0.9 : 0); }
  /** The length of it nearest to a place: how far out from its middle line that is (`s`; negative: behind it) and how far along it (`u`). */
  by(x, z) {
    const o = this._by || (this._by = { bar: null, s: 0, u: 0 }); let best = 1e9; o.bar = null;
    for (const h of this.bars) { if (h.down) continue; const dx = x - h.x, dz = z - h.z, u = dx * h.ux + dz * h.uz, s = dx * h.nx + dz * h.nz, w = Math.max(0, Math.abs(u) - h.hw), d = w * w + s * s; if (d < best) { best = d; o.bar = h; o.s = s; o.u = u; } }
    return o.bar ? o : null;
  }
  /**
   * A man and his opponent with the barricade between them. Returns where he can stand to fight him over it; null if he had better stay where
   * he is (one of those who hold it does not go out to look for trouble); undefined if it is not in the matter at all.
   */
  over(a, t) {
    if (!this.bars.length || Math.abs(a.x - this.cx) > 40 || Math.abs(a.z - this.cz) > 34) return undefined;
    const p = this.by(a.x, a.z); if (!p) return undefined; const mine = p.s, q = this.by(t.x, t.z), h = q.bar;
    if (mine > 0 === q.s > 0) return undefined;
    if (Math.abs(q.u) < h.hw && Math.abs(q.s) < h.hd + BAR.across) {
      const own = (a.x - h.x) * h.ux + (a.z - h.z) * h.uz, u = clamp(clamp(own, q.u - 0.75, q.u + 0.75), -h.hw + 0.1, h.hw - 0.1), s = (mine > 0 ? 1 : -1) * (h.hd + BAR.off), o = this._o || (this._o = { x: 0, z: 0 }); o.x = h.x + h.ux * u + h.nx * s; o.z = h.z + h.uz * u + h.nz * s;
      // (there is room for one man at a time in front of it: whoever comes after him stops a little short, and does not push)
      const d = (o.x - a.x) ** 2 + (o.z - a.z) ** 2; let taken = false; this.b.near(o.x, o.z, 0.58, (m, e) => { if (m !== a && m.team === a.team && !m.dead && !m.gone && !m.routing && e < d) taken = true; });
      if (taken) { if (d < 8) { o.x = a.x; o.z = a.z; } else { const k = (mine > 0 ? 1 : -1) * 1.9; o.x += h.nx * k; o.z += h.nz * k; } } return o;
    }
    return a.team === this.b.home && a.unit?.order !== 'charge' && mine <= 0 && q.s > 1.2 ? null : undefined;
  }
  /** Is there a length of it between these two? */
  between(a, c) { const x = (a.x + c.x) / 2, z = (a.z + c.z) / 2; for (const h of this.b.houses.by(x, z)) if (h.bar && !h.down && outOf(h, x, z, 0.12)) return h; return null; }

  /** Where the man breaking it up stands: wherever along it he has come up to it. */
  post(a) { const h = a.hacks, o = this._p || (this._p = { x: 0, z: 0 }), u = clamp((a.x - h.x) * h.ux + (a.z - h.z) * h.uz, 0.25 - h.hw, h.hw - 0.25), s = h.hd + 0.5; o.x = h.x + h.ux * u + h.nx * s; o.z = h.z + h.uz * u + h.nz * s; return o; }
  /** His turn at it. Returns where he should be, or null if he is not at it after all. `t`: whoever he has his eye on. */
  hew(a, t) {
    const h = a.hacks, b = this.b; if (h.down || a.routing || !this.held) return this.leave(a);
    if (t) { const d2 = (t.x - a.x) ** 2 + (t.z - a.z) ** 2; if (d2 < 6 && !this.between(a, t)) return this.leave(a); } // (one of them has come out at him)
    const w = this.post(a), yaw = Math.atan2(-h.nx, -h.nz);
    if (a.state === 'idle' && a.cooldown <= 0 && (w.x - a.x) ** 2 + (w.z - a.z) ** 2 < 0.36 && Math.abs(wrap(yaw - a.yaw)) < 0.5) {
      a.kind = a.st.spear && !a.sword ? 'thrust' : b.rand() < 0.75 ? 'overhead' : 'slash'; a.state = 'attack'; a.stateT = 0; a.struck = a.stopped = false; a.victim = null; a.rate = 0.9 + b.rand() * 0.2; a.stamina = Math.max(0, a.stamina - 4);
      b.setAnim(a, a.kind, 0); this.say('swing', { a });
    }
    return w;
  }
  leave(a) { const h = a.hacks; if (h) { if (h.hands[a.hackAt] === a) h.hands[a.hackAt] = null; a.hacks = null; } return null; }
  /** A blow that met no man. Does it meet the barricade? */
  blow(a) {
    const b = this.b; if (a.team === b.home || a.climb > 0 || !this.bars.length) return false; let h = a.hacks;
    if (!h) { const yaw = a.isPlayer ? b.look(a) : a.yaw; for (let r = 0.4; r < 2 && !h; r += 0.35) { const x = a.x + Math.sin(yaw) * r, z = a.z + Math.cos(yaw) * r; h = b.houses.by(x, z).find((k) => k.bar && !k.down && outOf(k, x, z, 0.1)); } }
    if (!h || h.down) return false;
    if (a.isPlayer) { a.landed = 'block'; a.hitch = 0.04; }
    this.harm(h, a.st.damage * { thrust: 0.7, slash: 0.85, overhead: 1.3, backhand: 0.85 }[a.kind] * (0.8 + 0.4 * b.rand()) * (a.isPlayer ? BAR.player * (a.charge ?? 1) : 1), a); a.cooldown = BAR.rest[0] + b.rand() * BAR.rest[1];
    return true;
  }
  harm(h, k, by) {
    const b = this.b; h.hp -= k; h.left = clamp(h.hp / BAR.hp, 0, 1); h.jar = b.time;
    if (h.hp > 0) return this.say('hew', { a: by, bar: h, x: h.x, z: h.z, left: h.left, player: !!by?.isPlayer });
    h.down = true; h.left = 0; this.broken++; for (const a of h.hands) if (a) a.hacks = null; h.hands = [null, null, null];
    b.houses.drop(h); b.ways?.reopen(b.houses, h); // (and there is a way through, for somebody to stand in)
    const gone = this.broken >= BAR.gone; if (gone) this.held = false;
    this.posts = this.posts.filter((p) => { if (p.of !== h && !gone) return true; if (p.man) p.man.berth = null; return false; }); if (!gone) this.lay(h, true);
    this.say('bar', { bar: h, x: h.x, z: h.z, by, first: this.broken === 1, team: b.home });
  }
  /** Who goes at it: the nearest of those who have come up against it, as long as there is somebody behind it. */
  seek() {
    const b = this.b, out = []; let behind = 0;
    for (const a of b.agents) {
      if (a.dead || a.gone || a.routing || a.yielded || !a.in || Math.abs(a.x - this.cx) > 30 || Math.abs(a.z - this.cz) > 30) continue;
      const q = this.by(a.x, a.z); if (!q) return;
      if (a.team === b.home) { if (q.s < 0.3 && q.s > -14) behind++; continue; }
      if (q.s < 0 || q.s > BAR.near + 3) continue; if (!this.entered) { this.entered = true; this.say('barred', { team: b.home }); }
      if (a.isPlayer || a.mounted || a.beast || a.st.bow || a.bearer || a.hacks || a.crew || !(a.unit?.order === 'charge' || a.unit?.order === 'advance')) continue;
      out.push(a);
    }
    this.held = behind > 2 && this.broken < BAR.gone;
    for (const h of this.bars) for (let k = 0; k < BAR.hands; k++) { const a = h.hands[k]; if (a && (a.dead || a.gone || a.routing || a.hacks !== h || !this.held)) { if (a.hacks === h) a.hacks = null; h.hands[k] = null; } }
    if (!this.held || !out.length) return;
    const work = this.bars.filter((h) => !h.down).map((h) => ({ h, n: out.filter((a) => (a.x - h.x) ** 2 + (a.z - h.z) ** 2 < BAR.near ** 2).length + h.hands.filter(Boolean).length * 4 + (1 - h.left) * 6 })).filter((w) => w.n > 0).sort((p, q) => q.n - p.n).slice(0, BAR.most);
    let may = Math.ceil(out.length * BAR.share);
    for (const { h } of work) for (let k = 0; k < BAR.hands && may > 0; k++) {
      if (h.hands[k]) continue; let best = null, bd = BAR.near ** 2;
      for (const a of out) { if (a.hacks) continue; const x = a.x - h.x, z = a.z - h.z, s = x * h.nx + z * h.nz, d = s < 0.3 ? 1e9 : Math.max(0, Math.abs(x * h.ux + z * h.uz) - h.hw) ** 2 + s * s; if (d < bd) { bd = d; best = a; } }
      if (best) { best.hacks = h; best.hackAt = k; h.hands[k] = best; may--; }
    }
  }

  // ---------- the roofs ----------
  /** The nearest of the enemy that a man up there can get at. */
  below(f) {
    const b = this.b; let best = null, bd = 1e9;
    b.near(f.x, f.z, FOLK.far, (a, d2) => { if (a.team === b.home || a.dead || a.gone || a.yielded || !a.in || d2 < FOLK.close ** 2) return; const s = d2 * (a.routing ? 3 : 1); if (s < bd && f.y - a.y > 1.6) { bd = s; best = a; } });
    return best;
  }
  folkStep(dt) {
    const b = this.b, T = b.T?.throw || { hit: 0.55, duration: 1.1 };
    const fighting = !b.result && (this.seekT > 0 ? this.up : (this.up = b.units.some((u) => u.team === b.home && !u.routed && u.alive > 0))); // (they do not go on alone)
    for (const f of this.folk) {
      f.stateT += dt; if (f.dead) continue;
      f.low = clamp(f.low + (fighting ? -dt : dt) / FOLK.duck, 0, 1);
      if (f.state === 'throw') {
        if (!f.loosed && f.stateT >= T.hit) { f.loosed = true; this.tile(f); }
        if (f.stateT >= T.duration) { f.state = 'idle'; f.stateT = 0; f.mark = null; }
      } else if (fighting && (f.wait -= dt) <= 0) {
        f.mark = this.below(f); if (!f.mark) { f.wait = 0.8; continue; }
        f.state = 'throw'; f.stateT = 0; f.loosed = false; f.wait = FOLK.every[0] + b.rand() * (FOLK.every[1] - FOLK.every[0]);
      }
      const m = f.mark, to = m ? Math.atan2(m.x - f.x, m.z - f.z) : f.turn; f.yaw = wrap(f.yaw + clamp(wrap(to - f.yaw), -5 * dt, 5 * dt));
    }
  }
  tile(f) {
    const b = this.b, m = f.mark; if (!m || m.dead) return;
    const y0 = f.y + 1.85, d = Math.hypot(m.x - f.x, m.z - f.z), T = clamp(d / 10.5, 0.5, 1.3), off = () => (b.rand() - 0.5) * 2 * FOLK.wide * (0.5 + d / FOLK.far), x1 = m.x + m.vx * T * 0.7 + off(), z1 = m.z + m.vz * T * 0.7 + off(), y1 = m.y + 1.3;
    b.missiles.push({ tile: true, x: f.x, y: y0, z: f.z, vx: (x1 - f.x) / T, vz: (z1 - f.z) / T, vy: (y1 - y0) / T + 4.9 * T, t: 0, T, team: b.home, by: null, spin: b.rand() * 6 });
    this.say('tile', { x: f.x, z: f.z });
  }
  /** One of them come down on a man. */
  tiled(m, a) {
    const b = this.b; if (a.unit) a.unit.pelt = (a.unit.pelt || 0) + 1;
    const from = Math.abs(wrap(Math.atan2(-m.vx, -m.vz) - b.look(a))), up = a.isPlayer ? a.state === 'guard' && from < 1.7 : !a.routing && !a.st.bow && !a.beast && from < 1.3 && b.rand() < 0.5;
    if (up) { a.stamina = Math.max(5, a.stamina - 9 * (a.isPlayer ? a.worth.guard : 1)); this.say('block', { a: null, b: a, missile: true, arrow: true, stone: true }); if (!a.isPlayer && a.state === 'idle') { a.state = 'block'; a.stateT = 0; b.setAnim(a, 'block', 0); } return; }
    const dmg = (FOLK.harm[0] + b.rand() * FOLK.harm[1]) * (1 - a.st.armour * 0.5) * (a.isPlayer ? 0.55 : 1); a.hp -= dmg; a.lastHitBy = null; if (a.unit) a.unit.shock += 0.12;
    this.say('wound', { a: null, b: a, dmg, side: 'front', kind: 'overhead', missile: true });
    if (a.hp <= 0) return b.kill(a, null, 'front', 'stone');
    if (a.state === 'idle' || a.state === 'guard') { a.state = 'hit'; a.stateT = 0; b.setAnim(a, 'hit', 0); }
  }
  /** Has an arrow on its way past found one of them? */
  pierced(m, dt) {
    if (m.tile || m.stone || m.pot || m.rock) return false;
    for (const f of this.folk) {
      if (f.dead || f.low > 0.6 || Math.abs(f.x - m.x) > 3 || Math.abs(f.z - m.z) > 3) continue;
      // nearest it came to him in this step
      const k = clamp(((m.x - f.x) * m.vx + (m.z - f.z) * m.vz) / (m.vx * m.vx + m.vz * m.vz + 1e-6), 0, dt), x = m.x - m.vx * k, z = m.z - m.vz * k, y = m.y - m.vy * k;
      if ((x - f.x) ** 2 + (z - f.z) ** 2 > 0.2 || y < f.y + 0.1 || y > f.y + 1.9) continue;
      f.hp -= m.mine ? 60 : m.bolt ? 200 : 30; if (f.hp <= 0) { f.dead = true; f.state = 'dead'; f.stateT = 0; }
      this.say('roofman', { x: f.x, y: f.y, z: f.z, dead: f.dead, mine: !!m.mine }); return true;
    }
    return false;
  }

  // ---------- fire ----------
  catchStep() {
    const b = this.b, I = b.inside; if (!this.roofs.length || I.n < CATCH.men || I.d < b.rampart.inside + 2 || b.time - this.lit < CATCH.apart) return;
    const x = I.x, z = b.town.front + b.town.side * I.d, D = (r) => (r.x - x) ** 2 + (r.z - z) ** 2; this.roofs.sort((p, q) => D(q) - D(p)); // (the nearest to them is taken first)
    const r = this.roofs.pop(); r.at = b.time; this.lit = b.time; this.say('catch', { x: r.x, y: r.y + r.h, z: r.z });
  }

  step(dt) {
    if ((this.seekT -= dt) <= 0) { if (this.bars.length) { this.seek(); this.man(); } this.catchStep(); }
    this.folkStep(dt); if (this.seekT <= 0) this.seekT = 0.5;
  }
}
