// What the player can do with a town's wall besides fighting on it: have the gate opened and shut, go up a gate tower and stay
// there, and get down again by a ladder or over the edge. Like the rest of the rules it knows nothing of how any of it is drawn.
//
// He is in one of these states, or none: p.rung (on the ladder at the back of a tower), p.perch (up on it; p.aloft as well while he
// works its bolt-thrower), p.leap (in the air), p.landT (getting up from it).
import { climbTime } from './rampart.js';
import { TUNE } from './sim.js';
import { Sortie } from './sortie.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** Going up a tower: metres a second on the ladder, and over the edge at its head; how near its foot he takes hold of it. */
export const TOWER = { climb: 2.3, over: 2.6, reach: 2.8, head: 1.15, gun: 2.05 };
/** A jump: how fast he goes up and out; how far a man can drop without harm, and what every metre more costs him. */
export const LEAP = { up: 2.6, out: 3.3, off: 1.7, safe: 2.8, hurt: 9.5, daze: 3.4 };
/** The gate: seconds for two men to lift the bar and swing the leaves; how far off men are called from; the orders that take men out through it. */
export const GATE = { turn: 2.6, call: 70, SALLY: new Set(['charge', 'advance', 'follow', 'go']) };

/** The head of a ladder: how far along the wall the men who bar it come from, and where each stands (how many: `keep` and `keepTower` in TUNE). */
export const HEAD = { call: 11, spots: [[0, 0.16], [0.82, 0.02], [-0.82, 0.02], [0.2, 1.1]] };

/**
 * A garrison driven off its wall does not melt away among the houses: it draws up once more in the square, or before the chief's hall (in a place
 * with neither, on the open ground behind the gate). `home`: what it does for men's hearts to be fighting there, and `round`, how near is near.
 */
export const LAST = { deep: 9, apart: 11, after: 4, most: 17, left: 0.25, rally: 30, sally: 40, home: 9, round: 24 };

export class Walls {
  constructor(battle) { this.b = battle; this.R = battle.rampart; this.gate = this.R.gaps[0]; this.porters = [null, null]; this.seekT = 0; this.sortie = new Sortie(this); }
  Z(d) { const t = this.b.town; return t.front + d * t.side; }
  /** Which way a man on the wall faces to look out over the field. */
  get out() { return this.b.town.side > 0 ? Math.PI : 0; }
  say(type, more) { this.b.events.push({ type, ...more }); }

  // ---------- the heads of the ladders ----------
  /** Where the k-th man at the head of the i-th ladder stands: right at the lip, so that nobody can step off it past him. */
  head(w) { const R = this.R, l = R.lanes[w >> 2], s = HEAD.spots[w & 3], o = this._head || (this._head = { x: 0, z: 0 }); o.x = l.x + s[0]; o.z = this.Z(R.d0 + (R.stone ? 0.75 : 0.4) + s[1] + (l.tower ? TUNE.backTower : TUNE.back)); return o; }
  /** Is his company still minding the wall? (Not if it has been told to follow, or to go somewhere, or to go out and fight.) */
  minds(u) { return u.garrison && !u.routed && (u.order === 'hold' || u.order === 'wall' || (u.order === 'charge' && u.auto)); }
  /** As a ladder comes up, the men of the garrison nearest to its head go and stand in it; as they fall others take their places. */
  keepHeads() {
    const b = this.b, R = this.R; if (R.camp) return; let list = null;
    for (let i = 0; i < R.lanes.length; i++) {
      const l = R.lanes[i], keep = l.keep || (l.keep = [null, null, null, null]), open = l.up && l.k > 0.15;
      for (let k = 0; k < 4; k++) {
        const a = keep[k], w = i * 4 + k;
        if (a) { if (open && a.ward === w && !a.dead && !a.gone && !a.routing && this.minds(a.unit) && Math.abs(a.x - l.x) < HEAD.call + 3) continue; if (a.ward === w) a.ward = null; keep[k] = null; if (a.dead) l.spent = b.time + TUNE.relief * (0.6 + 0.8 * b.rand()); }
        if (!open || b.time < l.spent || k >= (l.tower ? TUNE.keepTower : TUNE.keep)) continue; // (when one of them is cut down it is a while before anybody steps into his place: that is the moment to get over)
        if (!list) { list = []; for (const a of b.agents) if (a.team === b.home && a.in && !a.dead && !a.gone && !a.routing && !a.yielded && !a.isPlayer && !a.mounted && !a.aloft && !a.toGun && a.porter == null && !a.bearer && !a.st.bow && this.minds(a.unit) && b.depth(a.z) < R.d1 + 1.6) list.push(a); }
        let best = null, bd = HEAD.call;
        for (const a of list) { if (a.ward != null) continue; const t = a.target; if (t && t.in && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < 6) continue; const d = Math.abs(a.x - l.x); if (d < bd) { bd = d; best = a; } }
        if (best) { best.ward = w; keep[k] = best; }
      }
    }
  }

  // ---------- the last stand ----------
  /** Where the k-th company to come in draws up. */
  ground(k) {
    const H = this.b.town.heart, n = H?.x.length, i = k % n, row = Math.floor(k / n); if (H) return { x: H.x[i], z: this.Z(H.d + (H.at?.[i] || 0) + (H.barred ? 4.6 : -5.5) * row) }; // (more than there is room for abreast stand in front of the others; or behind them, if there is a barricade to hold)
    return { x: (k % 2 ? -1 : 1) * Math.ceil(k / 2) * LAST.apart, z: this.Z(this.R.inside + LAST.deep) };
  }
  /** What it is worth to a company that it stands in the middle of its own town. */
  hearth(u) { return this.b.town.heart && u.team === this.b.home && !u.routed && this.atHeart(u) ? LAST.home : 0; }
  atHeart(u) { const g = this.ground(0); return Math.hypot(u.cx - g.x, u.cz - g.z) < LAST.round; }
  /**
   * The word to give up the wall while there is still somebody to give it to: the foot and the bowmen go back to the square, or to where they would
   * otherwise make their last stand, and draw up across it. For the player, who holds the town; `list`: only these. Returns how many went.
   */
  retire(list = null) {
    const b = this.b; if (this.R.camp || b.result || b.duel.on) return 0;
    const go = (list || b.units).filter((u) => u.team === b.home && !u.mates && !u.mounted && !u.beasts && !u.routed && !u.sortie && u.alive > 0); if (!go.length) { this.say('retire', { n: 0 }); return 0; }
    const D = (u) => { const g = this.ground(0); return (u.cx - g.x) ** 2 + (u.cz - g.z) ** 2; }, foot = go.filter((u) => !u.bow).sort((a, c) => D(a) - D(c)), bows = go.filter((u) => u.bow);
    const spots = [...foot, ...bows].map((u, k) => ({ k, ...this.ground(k) })).sort((a, c) => (Math.abs(a.z - c.z) < 1 ? a.k - c.k : (a.z - c.z) * b.town.side)); // (the foot in front, if they stand in two lines)
    for (const [k, u] of [...foot, ...bows].entries()) {
      const g = spots[k], n = u.alive;
      u.prey = u.cav = u.guard = null; u.escort = false; u.auto = false; u.posted = true; u.cols = Math.max(4, Math.min(10, Math.ceil(n / 3)));
      u.anchor.x = u.cx; u.anchor.z = u.cz; b.frontToCentre(u); u.order = 'go'; u.dest = { x: g.x, z: g.z, facing: this.out, run: true };
    }
    this.say('retire', { n: go.length }); return go.length;
  }
  /** Is the man they would do it for still on his feet? Their chief, or the player. */
  led(team) { const b = this.b; return team === 1 ? !!b.levelMend && !b.chief?.dead : !!b.player && !b.player.dead; }
  /** A company of the garrison has broken. Has it another fight in it? (Once; not if whoever commands them is down; and on Easy the enemy's have not.) */
  fallBack(u) {
    const b = this.b, t = b.town;
    if (!u.garrison || u.team !== b.home || u.stood || u.refuge || u.bow || u.mates || b.result || this.atHeart(u) /* (they are making it already) */ || !this.led(u.team) || u.alive < Math.max(6, u.start * LAST.left)) return false;
    this.stands = (this.stands ?? 0) + 1; u.refuge = { ...this.ground(this.stands - 1), t: b.time };
    b.events.push({ type: 'fallback', unit: u, team: u.team }); return true;
  }
  /** On their way there, and once enough of them have come in, back in their ranks. */
  drawUp(u) {
    const b = this.b, r = u.refuge, gone = b.time - r.t; if (gone < LAST.after || b.result) return;
    const men = u.agents.filter((a) => !a.dead && !a.gone && !a.yielded), here = men.filter((a) => Math.hypot(a.x - r.x, a.z - r.z) < 7).length;
    if (here < men.length * 0.7 && gone < LAST.most) return;
    u.refuge = null; u.stood = true; if (men.length < 5 || !this.led(u.team)) return;
    u.routed = false; u.rally = LAST.rally; u.shock *= 0.3; u.morale = 50; u.alive = men.length; u.prey = u.dest = u.cav = null; u.order = 'hold'; u.auto = false; u.posted = true; u.stoodAt = b.time;
    u.cols = Math.max(4, Math.min(10, Math.ceil(men.length / 3))); u.anchor.x = u.cx = r.x; u.anchor.z = u.cz = r.z; u.facing = this.out; for (const a of men) a.routing = false; b.frontToCentre(u);
    b.events.push({ type: 'laststand', unit: u, team: u.team });
  }
  /** Those who have made a stand and been left alone in it come out after a while and settle the matter. */
  settle() { const b = this.b; for (const u of b.units) if (u.stoodAt && u.team === 1 && !u.routed && u.order === 'hold' && b.time - u.stoodAt > LAST.sally && !u.engaged) { u.order = 'charge'; } else if (u.engaged && u.stoodAt) u.stoodAt = b.time; }

  // ---------- the gate ----------
  /** A gate that can still be opened and shut. */
  get works() { return !this.R.camp && !this.gate.broken; }
  get wanted() { return this.gate.want ?? this.gate.open; }
  /** Open at his own side's order, so that his own men may go out by it. */
  get sally() { return this.gate.open && !!this.gate.ours; }
  /** The word is given, one way or the other. Whoever is standing at the gate does it, or the two men nearest to it. */
  order(p) {
    const b = this.b, g = this.gate; if (p.team !== b.home || this.R.camp) return;
    if (g.broken) return this.say('doors', { refused: 'broken' });
    g.want = !this.wanted; g.ours = g.ours || g.want; this.seekT = 0; this.jammed = false;
    if (g.want === g.open) g.turn = 0;
    this.say('doors', { word: true, open: g.want });
  }
  /** Where a man stands to it: one to each leaf, giving way before it as it comes in and following it home. */
  post(k) { const g = this.gate, w = g.open ? 1 - (g.turn || 0) : g.turn || 0, o = this._post || (this._post = { x: 0, z: 0 }); o.x = (k ? 1 : -1) * g.half * (0.42 + 0.3 * w); o.z = this.Z(this.R.gateAt + 0.95 + w * 1.5); return o; }
  /** Is he near enough to put his own hands to it? */
  atGate(p) { const d = this.b.depth(p.z); return !!p.in && !p.mounted && Math.abs(p.x) < this.gate.half + 0.8 && d > this.R.gateAt - 0.6 && d < this.R.gateAt + 4.4; }

  gateStep(dt) {
    const b = this.b, R = this.R, g = this.gate, p = b.player;
    if (p) p.hauling = false;
    if (R.camp) return;
    if (g.broken || g.want === undefined || g.want === g.open) { if (this.porters[0] || this.porters[1]) this.dismiss(); return; }
    // whoever is there, whatever else he was doing
    let hands = 0, foes = 0;
    b.near(0, this.Z(R.gateAt + 1), g.half + 5, (a) => {
      if (a.dead || a.gone || a.routing || a.yielded) return;
      const d = b.depth(a.z), across = Math.abs(a.x) < g.half + 0.25;
      if (a.team !== b.home) { if (across && d > R.gateAt - 1.9 && d < R.gateAt + g.half + 0.8) foes++; return; }
      if (a.isPlayer) { if (this.atGate(a) && a.state === 'idle' && a.speed < 0.6 && !a.work) { hands++; a.hauling = true; a.haulYaw = this.out; } return; }
      if (a.porter != null && a.state === 'idle') { const w = this.post(a.porter); if (Math.hypot(w.x - a.x, w.z - a.z) < 1.3) hands++; }
      // nobody stands in the way of the leaves
      else if (across && d > R.gateAt - 0.7 && d < R.gateAt + g.half + 0.4 && !(a.target && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 9)) a.z += (d < R.gateAt + 0.35 ? -1 : 1) * b.town.side * dt * 2.4;
    });
    if (g.want && (g.turn || 0) > 0.3) { // the leaves come inwards, and whoever is in front of them goes with them
      const th = ((g.turn - 0.3) / 0.7) * 1.46, reach = g.half * Math.cos(th), tan = Math.tan(th);
      b.near(0, this.Z(R.gateAt + 1.5), g.half + 4, (a) => {
        const q = g.half - Math.abs(a.x), d = b.depth(a.z); if (a.dead || a.gone || !a.in || q <= 0 || q > reach || d < R.gateAt - 0.3) return;
        const need = R.gateAt + 0.5 + q * tan; if (d < need) a.z += Math.min(need - d, 6 * dt) * b.town.side;
      });
    }
    const h = p?.horse; if (h && !p.mounted && Math.abs(h.x) < g.half && b.depth(h.z) > R.gateAt - 1.2 && b.depth(h.z) < R.gateAt + g.half + 0.8) h.z += b.town.side * dt * 2.4;
    if ((this.seekT -= dt) <= 0) { this.seekT = 0.5; this.callMen(); }
    if (!g.want && foes) { g.turn = Math.max(0, (g.turn || 0) - dt / GATE.turn); if (!this.jammed) { this.jammed = true; this.say('doors', { refused: 'foes' }); } return; } // (it cannot be shut on men who are coming through it)
    if (!hands) return;
    g.turn = (g.turn || 0) + (dt / GATE.turn) * (hands > 1 ? 1 : 0.62);
    if (g.turn < 1) return;
    g.turn = 0; g.open = g.want; b.shed(); this.dismiss();
    if (g.open) g.ours = true;
    else {
      g.ours = false; g.ram = false;
      for (const E of R.engines) if (E.kind === 'ram' && E.done && !E.burning) E.done = false; // there is work for it again
      for (const a of b.agents) { if (a.dead || a.gone || Math.abs(a.x) > g.half) continue; const d = b.depth(a.z); if (d > R.d0 && d < R.gateAt + 0.5) a.z = this.Z(R.gateAt + 0.55); }
    }
    this.say('doors', { open: g.open, x: 0, z: this.Z(R.gateAt) });
  }
  dismiss() { for (const a of this.porters) if (a) a.porter = null; this.porters = [null, null]; }
  callMen() {
    const b = this.b, p = b.player, alone = p && p.team === b.home && !p.dead && this.atGate(p) ? 1 : 0; // (one of the two is himself)
    for (let k = 0; k < 2; k++) {
      const was = this.porters[k];
      if (was && !was.dead && !was.gone && !was.routing && was.porter === k) continue;
      this.porters[k] = null; if (k < alone) continue;
      let best = null, bd = GATE.call ** 2;
      for (const a of b.agents) {
        if (a.team !== b.home || !a.in || a.dead || a.gone || a.routing || a.yielded || a.isPlayer || a.mounted || a.beast || a.aloft || a.toGun || a.bearer || a.porter != null || a.heaveT > b.time || a.unit?.sortie) continue;
        if (a.target && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 12) continue; // (he has his hands full)
        const d2 = a.x * a.x + (b.depth(a.z) - this.R.gateAt - 1) ** 2; if (d2 < bd) { bd = d2; best = a; }
      }
      if (best) { this.porters[k] = best; best.porter = k; }
    }
  }

  // ---------- the towers ----------
  top(T) { const g = T.gun, b = this.b; return g ? b.heightAt(g.x, this.Z(g.d)) + g.y : b.heightAt(T.x, this.Z(T.d)) + T.y; }
  foot(T) { return this.b.surface(T.x, this.Z(T.back)); }
  /** The tower at whose foot he is standing. */
  towerBy(p) {
    if (!p.in || p.mounted) return null; const d = this.b.depth(p.z);
    return this.R.towers.find((T) => Math.abs(p.x - T.x) < TOWER.reach && d > T.back - 2.6 && d < T.back + 1.3) || null;
  }

  /** What E would do for him where he is, if it has to do with the wall: { what, text }. */
  offer(p) {
    const b = this.b; if (p.dead || p.mounted || p.leap || p.landT > 0 || p.work) return null;
    const piece = b.throwers?.offer(p); if (piece) return piece;
    if (p.rung) return p.rung.over !== undefined ? null : { what: 'turn', text: p.rung.dir > 0 ? 'Climb back down' : 'Climb back up' };
    if (p.aloft) return { what: 'leave', text: 'Leave bolt-thrower' };
    if (p.perch) {
      const T = p.perch, g = T.gun, gun = g && Math.hypot(p.x - g.x, p.z - this.Z(g.d)) < TOWER.gun, head = Math.hypot(p.x - T.x, p.z - this.Z(T.d + T.half)) < TOWER.head;
      if (gun && !(head && Math.cos(b.input.aim - this.out) < 0)) return { what: 'gun', text: 'Man bolt-thrower' }; // (with both in reach, the one he is looking towards)
      return head ? { what: 'down', text: 'Climb down' } : null;
    }
    if (p.team !== b.home || p.ladder != null) return null;
    const T = this.towerBy(p); if (T) return { what: 'up', T, text: T.gun ? 'Climb to the bolt-thrower' : 'Climb the tower' };
    if (this.works && this.atGate(p)) return { what: 'gate', text: this.wanted ? 'Shut the gate' : 'Open the gate' };
    return null;
  }
  take(p, o) {
    if (o.what === 'piece') this.b.throwers.take(p, o.T); else if (o.what === 'unpiece') this.b.throwers.leave(p);
    else if (o.what === 'gate') this.order(p);
    else if (o.what === 'up') { p.rung = { T: o.T, h: 0, dir: 1, k: 0, x: p.x, z: p.z, y: p.y }; this.busy(p); this.say('rung', { up: true }); }
    else if (o.what === 'down') { const T = p.perch; p.rung = { T, h: this.top(T) - this.foot(T), dir: -1, over: 0, k: 1, x: p.x, z: p.z, y: p.y }; p.perch = null; this.busy(p); this.say('rung', { up: false }); }
    else if (o.what === 'turn') p.rung.dir *= -1;
    else if (o.what === 'gun') this.b.takeGun(p, p.perch.gun);
    else if (o.what === 'leave') this.b.takeGun(p, null);
  }
  /** His hands are wanted for something else. */
  busy(p) { this.b.archer?.away(); p.state = 'idle'; p.stateT = 0; p.shove = null; p.ladder = null; p.vx = p.vz = 0; p.speed = 0; }

  /** On the ladder at the back of a tower. Left to himself he goes on the way he was going; the stick turns him about. */
  climbing(p, dt) {
    const b = this.b, r = p.rung, T = r.T, lo = this.foot(T), H = this.top(T) - lo, side = b.town.side, I = b.input, push = -I.mz * side; // (push: towards the wall)
    if (r.over === undefined) { if (push > 0.5) r.dir = 1; else if (push < -0.5) r.dir = -1; }
    p.in = true; p.vx = p.vz = 0; p.speed = 0; p.yaw = wrap(p.yaw + clamp(wrap(this.out - p.yaw), -9 * dt, 9 * dt)); p.wallYaw = this.out;
    const x1 = T.x, zl = this.Z(T.back), ze = this.Z(T.d + T.half);
    if (r.over !== undefined) { // over the edge at the top, one way or the other: 0 on the platform, 1 on the ladder
      const far = T.back - T.d - T.half; r.over = clamp(r.over - (r.dir * dt * TOWER.over) / far, 0, 1); r.h = H; p.climb = 0; p.speed = 1.2;
      p.x += (x1 - p.x) * Math.min(1, dt * 10); p.z = r.dir < 0 && r.k > 0 ? p.z + (ze + (zl - ze) * r.over - p.z) * Math.min(1, dt * 14) : ze + (zl - ze) * r.over; p.y = lo + H;
      if (r.over >= 1 && r.dir < 0) { r.over = undefined; r.k = 1; } else if (r.over <= 0 && r.dir > 0) { p.rung = null; p.perch = T; p.x = x1; p.z = ze; p.mountWait = 0.35; this.say('perch', { gun: !!T.gun }); }
      return;
    }
    r.k = Math.min(1, r.k + dt / 0.35); // taking hold of it
    if (r.k >= 1) r.h = clamp(r.h + r.dir * TOWER.climb * dt, 0, H);
    const e = r.k * r.k * (3 - 2 * r.k); p.x = r.x + (x1 - r.x) * e; p.z = r.z + (zl - r.z) * e; if (r.k >= 1) { r.x = x1; r.z = zl; }
    p.y = lo + r.h; p.climb = Math.max(0.01, r.h); p.climbT = climbTime(this.R, r.h / this.R.slope);
    if (r.h >= H && r.dir > 0) { r.over = 1; p.climb = 0; } else if (r.h <= 0 && r.dir < 0 && r.k >= 1) { p.rung = null; p.climb = 0; p.pd = undefined; p.mountWait = 0.35; }
  }

  // ---------- over the edge ----------
  /** What Space would do for him at an edge he is looking over: { what: 'ladder', i } or { what: 'jump', text, h }. Null with an enemy in front of him: then it barges. */
  edge(p) {
    const b = this.b, R = this.R; if (p.mounted || p.dead || p.leap || p.landT > 0 || p.aloft || p.piece || p.work || p.shove || p.goDown || (p.state !== 'idle' && p.state !== 'guard') || (p.isPlayer && b.duel?.on)) return null;
    if (p.rung) return p.rung.over !== undefined ? null : this.drop(p, 'Let go', p.rung.h, this.out + Math.PI, true);
    if (p.ladder != null) return p.climb > 0.8 ? this.drop(p, 'Let go', p.climb, this.out, true) : null;
    if (!p.in) return null;
    const out = Math.cos(b.input.aim - this.out), d = b.depth(p.z), side = b.town.side;
    if (p.perch) {
      const T = p.perch, front = d < T.d - T.half + 0.75 && out > 0.45, back = d > T.d + T.half - 0.75 && out < -0.45; if (!front && !back) return null;
      const z = this.Z(front ? T.d - T.half - 3.6 : T.d + T.half + 3.4), h = p.y - b.surface(p.x, z); return this.drop(p, 'Jump down', h, front ? this.out : this.out + Math.PI);
    }
    const lip = R.d0 + (R.stone ? 0.75 : 0.4); if (out < 0.45 || d > lip + 0.75 || p.y - b.heightAt(p.x, p.z) < 1) return null;
    if (R.blocks.some((k) => Math.abs(p.x - k.x) < k.hw)) return null;
    if (p.bashWait > 0) return null; // (he has just barged somebody: the same key again is not him wanting to jump after them)
    let foe = false; b.near(p.x, p.z, 2.4, (a) => { if (a.team !== p.team && !a.dead && !a.gone && !a.routing && Math.abs(a.y - p.y) < 2.6) foe = true; }); if (foe) return null; // (with one of them at the lip, or his head coming up to it, the key is for barging)
    const i = R.lanes.findIndex((l) => l.up && l.k >= 1 && Math.abs(l.x - p.x) < 0.85); if (i >= 0) return { what: 'ladder', i, text: 'Climb down ladder' };
    return this.drop(p, 'Jump down', p.y - b.heightAt(p.x, this.Z(R.d0 - 2)), this.out);
  }
  drop(p, text, h, yaw, off = false) { const harm = this.harm(h); return { what: 'jump', h, yaw, off, harm, text: harm >= p.hp ? `${text} (it would kill you)` : harm > p.hp * 0.5 ? `${text} (it will hurt badly)` : harm > 0 ? `${text} (it will hurt)` : text }; }
  harm(h) { return Math.max(0, h - LEAP.safe) * LEAP.hurt; }
  over(p, o) {
    if (o.what === 'ladder') { p.goDown = this.R.lanes[o.i]; p.ladder = o.i; p.goDown.was++; this.b.archer?.away(); p.state = 'idle'; p.stateT = 0; p.shove = null; return this.say('rung', { up: false, ladder: true }); }
    // off a ladder he only lets go; from a wall he jumps clear of its foot
    const v = o.off ? LEAP.off : LEAP.out, aim = this.b.input.aim;
    p.leap = { vx: o.off ? 0 : Math.sin(aim) * 0.5 * v, vz: Math.cos(o.yaw) * v, vy: o.off ? 0 : LEAP.up, y0: p.y, t: 0, off: !!o.off };
    this.busy(p); p.rung = null; p.perch = null; p.goDown = null; p.climb = 0; p.span = false; if (!o.off) p.yaw = o.yaw + clamp(wrap(aim - o.yaw), -0.6, 0.6);
    this.say('leap', { a: p, off: !!o.off });
  }
  flying(p, dt) {
    const b = this.b, L = p.leap, R = this.R; L.t += dt; L.vy -= 9.8 * dt; p.x += L.vx * dt; p.z += L.vz * dt; p.y += L.vy * dt; p.vx = L.vx; p.vz = L.vz; p.speed = 0; p.climb = 0; p.in = b.depth(p.z) >= R.d0;
    const floor = b.surface(p.x, p.z); if (L.vy > 0 || p.y > floor) return;
    // down
    const h = L.y0 - floor, harm = this.harm(h); p.y = floor; p.leap = null; p.pd = undefined; p.vx = p.vz = 0; p.landT = p.landH = h > LEAP.daze ? 0.95 : h > 1.4 ? 0.5 : 0.22; p.mountWait = 0.3; p.via = undefined;
    b.near(p.x, p.z, 1.05, (a) => { if (a.team === p.team || a.dead || a.gone || a.mounted || a.yielded || h < 2) return; a.hp -= 14; a.lastHitBy = p; if (a.hp <= 0) b.kill(a, p, 'front', 'impact'); else { a.state = 'stagger'; a.stateT = 0; b.setAnim(a, 'stagger', 0); } }); // (on somebody's head)
    this.say('land', { a: p, h, harm });
    if (!harm) return; p.hp -= harm; p.stamina = Math.max(0, p.stamina - harm * 0.6); if (p.hp <= 0) b.kill(p, null, 'front', 'fall');
  }

  // ---------- his turn ----------
  /** The player's turn, where the wall has a say in it. True when it has been dealt with. */
  turn(p, dt, bash) {
    const b = this.b, I = b.input;
    if (I.gate) { I.gate = false; this.order(p); }
    if (I.retire) { const list = I.retire; I.retire = false; if (p.team === b.home) this.retire(Array.isArray(list) ? list : null); }
    if (I.sortie) { const list = I.sortie; I.sortie = false; if (p.team === b.home) this.sortie.send(Array.isArray(list) ? list : null); }
    if (p.leap) { I.mount = I.call = I.throw = false; this.flying(p, dt); return true; }
    if (p.landT > 0) { p.landT -= dt; I.mount = I.call = I.throw = false; p.vx = p.vz = 0; p.speed = 0; p.state = 'idle'; p.stateT = 0; return true; }
    const over = bash && this.edge(p); if (over) { this.over(p, over); return true; }
    if (I.mount && p.mountWait <= 0 && !p.shove && !b.ladderBy(p)) { const o = this.offer(p); if (o) { I.mount = false; p.mountWait = 0.4; this.take(p, o); if (p.rung) return true; } }
    if (p.rung) {
      I.mount = I.call = I.throw = false; p.mountWait -= dt; p.stamina = Math.min(100, p.stamina + 5 * p.worth.breath * dt);
      if (p.state === 'hit' || p.state === 'stagger') b.advanceState(p, dt); else p.state = 'idle'; if (!p.dead) this.climbing(p, dt); return true;
    }
    if (p.goDown) {
      const l = p.goDown, back = I.mz * b.town.side > 0.5, off = p.ladder == null && (p.in || b.depth(p.z) < l.foot - 0.55);
      if (off || back || I.attack || I.block || I.strike > 0) p.goDown = null; // (off it at the bottom; or thought better of it, and he goes by the stick again)
      else { I.mount = I.call = I.throw = false; if (p.state === 'hit' || p.state === 'stagger') b.advanceState(p, dt); else p.state = 'idle'; if (!p.dead) b.move(p, l.x, this.Z(l.foot - 1.4), 3.2, b.town.side > 0 ? 0 : Math.PI, dt, 0.05); p.forward = 1; return true; }
    }
    return false;
  }
  /** Where that leaves him, once everybody has moved. True if the wall's own rules (wallEdge) have nothing to add. */
  hold(p) {
    if (p.leap || p.rung) return true;
    const T = p.perch; if (!T) return false;
    const b = this.b, g = T.gun, half = T.half; p.in = true; p.climb = 0; p.ladder = null; p.y = this.top(T);
    if (p.aloft) return true;
    if (g) { const gz = this.Z(g.d), dx = p.x - g.x, dz = p.z - gz, r = Math.hypot(dx, dz) || 1e-3; if (r < 0.95) { p.x = g.x + (dx / r) * 0.95; p.z = gz + (dz / r) * 0.95; } }
    const d = b.depth(p.z), dd = clamp(d, T.d - half, T.d + half), xx = clamp(p.x, T.x - half, T.x + half); if (dd !== d) { p.z = this.Z(dd); p.vz = 0; } if (xx !== p.x) { p.x = xx; p.vx = 0; }
    return true;
  }
}
