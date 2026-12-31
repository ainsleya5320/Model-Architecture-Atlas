// Horse against horse in the open field. Nobody sits his horse beside his man and saws at him: a rider goes by on his sword
// side, strikes as he passes, rides on to where there is room, wheels and comes in again. Now and then two of them lock
// together and go round each other until one breaks away. And a horse looks where it is going: it bends its line round
// another that it would run into, so two lines that charge each other thread through and turn, and do not end in a heap.
// Only riders the rules move are asked to do any of this; the player rides as he likes.

export const WHIRL = {
  pace: 6.4, by: 5.4, // metres a second coming in, and as he goes past
  beside: 1.3, past: 6, // how wide of his man he aims, and how far beyond him
  out: [8, 13], away: 7.4, turnT: 2.6, // how far he rides on before he wheels, how fast, and for how many seconds at most
  long: 5.5, // seconds of trying before he gives that man up and rides on
  lock: 0.3, round: 2.05, circle: 2.8, locked: [2.6, 5.5], // how many meetings turn into a tussle; how wide the ring is; how fast they go round it; how long it lasts
  sees: 24, crowd: 2.4, // how far off he picks his next man, and how many metres further he would go to miss each horse already about him
  shared: 28, foot: 18, // how much further a company would ride (m) to a mark of its own than to one already taken: horse, and foot
  open: 1.55, from: 34, through: [9, 24], fan: 1.4, // a line that rides at horsemen opens out as it comes, from how far off, how far each rider carries on when he is through, and how much they fan out
  bearer: 11, // how far from the middle of it the standard is kept
  look: 6.5, ahead: 1.15, clear: 1.35, bend: 0.9, abreast: 1.75, // a horse looking where it goes: how far, how many seconds, how near is too near, how hard it turns away; and how near it likes another beside it
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fresh = (a) => ({ mode: 'in', t: 0, close: 0, x: 0, z: 0, side: a.seed < 0.8 ? 1 : -1, lock: 0, man: null });

export class Whirl {
  constructor(battle) { this.b = battle; this.g = { x: 0, z: 0, max: 0, arrive: 0.5 }; }

  /** Is this one of the fights it is meant for? */
  on(a, t) { return !this.b.rampart && !a.unit.mates && !a.bearer && (!t || (t.mounted && !t.beast)); }

  /** The man he goes for next: near, not already beset, and rather in front of him than behind. */
  pick(a, unit) {
    const b = this.b, s = Math.sin(a.yaw), c = Math.cos(a.yaw), R = WHIRL.sees; let best = null, bd = 1e9;
    const ask = (o) => {
      if (o.team === a.team || !o.mounted || o.beast || o.dead || o.gone || o.yielded || o.routing) return;
      const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz), own = o === a.target ? 1 : 0;
      if (d - 5 > bd) return;
      let thick = 0; b.near(o.x, o.z, 3.4, (v) => { if (v !== o && v !== a && v.mounted) thick++; });
      const sc = d + Math.max(0, o.claims - own) * 6 + Math.max(0, thick - 1) * WHIRL.crowd - (d > 0.1 ? ((dx * s + dz * c) / d) * 3 : 0) - own * 2;
      if (sc < bd) { bd = sc; best = o; }
    };
    b.near(a.x, a.z, R, ask);
    if (!best && unit) for (const o of unit.agents) ask(o); // (his own unit's mark, wherever it has got to)
    return best;
  }

  /** The other companies of horse on his side that have gone for this mark already. */
  others(u, e) { const l = this._o || (this._o = []); l.length = 0; for (const v of this.b.units) if (v !== u && v.team === u.team && v.mounted && !v.mates && !v.routed && v.alive > 0 && v.order === 'charge' && v.cav?.target === e && v.cav.phase !== 'pick') l.push(v); return l; }
  /** So much less does this one care for it. */
  taken(u, e) { return this.b.rampart ? 0 : this.others(u, e).length * (e.mounted ? WHIRL.shared : WHIRL.foot); }
  /** Which end of a body of foot to ride round: the open one, where no other enemy stands to be ridden into, and not the one another company has taken. */
  end(u, e, fancy) {
    if (this.b.rampart) return fancy;
    const others = this.others(u, e), s = Math.sin(e.facing), c = Math.cos(e.facing); let best = 1e9, side = fancy;
    for (const k of [fancy, -fancy]) {
      const wx = e.cx + c * k * 30 - s * 14, wz = e.cz - s * k * 30 - c * 14; let n = Math.hypot(wx - u.cx, wz - u.cz) * 0.05;
      for (const v of others) if (v.cav.phase === 'flank' && v.cav.side === k) n += 3;
      for (const v of this.b.units) { // whoever stands between that end and where they will turn in from
        if (v === e || v === u || v.routed || v.alive <= 0 || v.mounted) continue;
        const ax = wx - e.cx, az = wz - e.cz, q = clamp(((v.cx - e.cx) * ax + (v.cz - e.cz) * az) / (ax * ax + az * az), 0, 1.2), off = Math.hypot(v.cx - e.cx - ax * q, v.cz - e.cz - az * q);
        if (q > 0.1 && off < 14) n += v.team === e.team ? 2 : 1;
      }
      if (n < best - 1e-6) { best = n; side = k; }
    }
    return side;
  }

  /** How much wider than on parade the riders of a charge go, by how near they are to it. */
  opens(u, tg) { if (!tg?.mounted || this.b.rampart) return 1; const d = Math.hypot(tg.cx - u.cx, tg.cz - u.cz); return 1 + (WHIRL.open - 1) * clamp((WHIRL.from - d) / (WHIRL.from - 14), 0, 1); }

  /** The lines have met: every man keeps going, through and out at the far side, and then it is each for himself. */
  carry(u, c) {
    const b = this.b; if (b.rampart || u.mates) return;
    for (const a of u.agents) {
      if (a.dead || a.gone || a.routing || a.bearer) continue;
      const w = a.whirl || (a.whirl = fresh(a)), far = WHIRL.through[0] + b.rand() * (WHIRL.through[1] - WHIRL.through[0]), aside = ((a.x - u.cx) * c.dz - (a.z - u.cz) * c.dx) * WHIRL.fan + (b.rand() - 0.5) * 12; // (and spreading as he goes)
      w.mode = 'out'; w.t = -far / 9; w.close = 0; w.man = null; w.x = clamp(a.x + c.dx * far + c.dz * aside, -132, 132); w.z = clamp(a.z + c.dz * far - c.dx * aside, -132, 132);
    }
  }

  /** Where he rides now. `t` is his man, or null. */
  step(a, t, dt) {
    const g = this.g, w = a.whirl || (a.whirl = fresh(a)), b = this.b;
    w.t += dt;
    if (w.mode === 'out') {
      const d = Math.hypot(w.x - a.x, w.z - a.z);
      if (d < 2.5 || w.t > WHIRL.turnT) { w.mode = 'in'; w.t = w.close = 0; a.think = 0; }
      g.x = w.x; g.z = w.z; g.max = WHIRL.away; g.arrive = 0.5; return g;
    }
    if (!t) { if (w.mode !== 'in') { w.mode = 'in'; w.t = 0; } return null; }
    if (w.man !== t) { w.man = t; w.t = w.close = 0; if (w.mode === 'lock') w.mode = 'in'; }
    const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
    if (w.mode === 'lock') {
      if (w.t > w.lock || d > 4.5) { this.leave(a, w); return this.step(a, t, 0); }
      // round him, always turning the same way, so that the two of them wheel about each other
      const at = Math.atan2(-dx, -dz) + w.side * 0.85; g.x = t.x + Math.sin(at) * WHIRL.round; g.z = t.z + Math.cos(at) * WHIRL.round; g.max = WHIRL.circle; g.arrive = 0.1; return g;
    }
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), on = dx * s + dz * c;
    if (d < 3) {
      w.close += dt;
      if (w.close - dt <= 0 && !t.isPlayer && b.rand() < WHIRL.lock && a.speed < 7 && this.room(a, t)) { w.mode = 'lock'; w.t = 0; w.lock = WHIRL.locked[0] + b.rand() * (WHIRL.locked[1] - WHIRL.locked[0]); if (t.whirl && t.target === a && t.whirl.mode === 'in') Object.assign(t.whirl, { mode: 'lock', t: 0, lock: w.lock, side: w.side, man: a }); return this.step(a, t, 0); }
    }
    if ((w.close > 0 && on < -0.2 && a.state !== 'attack') || w.close > 2.2 || w.t > WHIRL.long) { this.leave(a, w); return this.step(a, t, 0); }
    // where he will be when we get there, a horse's width to the side of it, and on
    const lead = clamp(d / (a.speed + 3), 0, 0.8), tx = dx + (t.vx || 0) * lead, tz = dz + (t.vz || 0) * lead, m = Math.hypot(tx, tz) || 1e-3, ux = tx / m, uz = tz / m;
    g.x = a.x + tx + uz * WHIRL.beside * w.side + ux * WHIRL.past; g.z = a.z + tz - ux * WHIRL.beside * w.side + uz * WHIRL.past;
    g.max = d < 7 ? WHIRL.by : WHIRL.pace; g.arrive = 0.5; return g;
  }

  /** Two of them need the ground to themselves to go round and round on it. */
  room(a, t) { let n = 0; this.b.near(t.x, t.z, 4.2, (o) => { if (o !== a && o !== t && !o.dead) n++; }); return n < 2; }

  /** The man with the standard stays on the edge of it, on his own side, where it can be seen. */
  bear(a, u, tg) {
    const g = this.g; let dx = u.cx - tg.cx, dz = u.cz - tg.cz, d = Math.hypot(dx, dz);
    if (d < 4) { dx = -Math.sin(u.facing); dz = -Math.cos(u.facing); d = 1; }
    g.x = u.cx + (dx / d) * WHIRL.bearer; g.z = u.cz + (dz / d) * WHIRL.bearer;
    const off = Math.hypot(g.x - a.x, g.z - a.z); g.max = off > 6 ? 5.6 : off > 2.5 ? 3 : 0; g.arrive = 1; return g;
  }

  /** He has gone by: on, to wherever there is most room. */
  leave(a, w) {
    const b = this.b, far = WHIRL.out[0] + b.rand() * (WHIRL.out[1] - WHIRL.out[0]); let best = 1e9;
    for (const off of [0, 0.55, -0.55, 1.15, -1.15]) {
      const yaw = a.yaw + off, x = a.x + Math.sin(yaw) * far, z = a.z + Math.cos(yaw) * far; let n = Math.abs(off) * 1.4 + b.rand();
      if (Math.abs(x) > 128 || Math.abs(z) > 128) n += 30;
      b.near(a.x + Math.sin(yaw) * far * 0.45, a.z + Math.cos(yaw) * far * 0.45, 3, (o) => { n += o.mounted ? 1.2 : o.team === a.team ? 1.4 : 0.7; }); b.near(x, z, 6.5, (o) => { n += o.mounted ? 0.5 : 0.8; });
      if (n < best) { best = n; w.x = x; w.z = z; }
    }
    w.mode = 'out'; w.t = w.close = 0; w.man = null; if (b.rand() < 0.25) w.side = -w.side;
  }

  /** Will his blow find his man, if he begins it now? `takes`: seconds until it lands. */
  finds(a, t, reach, takes) {
    const x = t.x + (t.vx || 0) * takes - a.x - (a.vx || 0) * takes, z = t.z + (t.vz || 0) * takes - a.z - (a.vz || 0) * takes;
    return Math.hypot(x, z) - 0.45 < reach;
  }

  /** A horse looking where it is going: how far to bend its line so as not to run into another. (Asked every third step.) */
  bend(a) {
    const b = this.b; if (((b.tick || 0) + a.id) % 3) return a.bent || 0;
    if (a.speed < 1.8) return (a.bent = 0);
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw); let turn = 0;
    b.near(a.x + s * 2, a.z + c * 2, WHIRL.look - 2, (o) => {
      if (o === a || !o.mounted || o.beast) return;
      const rx = o.x - a.x, rz = o.z - a.z, vx = s * a.speed - (o.vx || 0), vz = c * a.speed - (o.vz || 0), v2 = vx * vx + vz * vz; const side = rx * c - rz * s;
      if (Math.abs(side) < WHIRL.abreast && Math.abs(rx * s + rz * c) < 1.9 && o.speed > 1.5) turn -= (side > 0 ? 1 : -1) * (1 - Math.abs(side) / WHIRL.abreast) * 0.6; // (one beside the other: they edge apart)
      if (v2 < 2) return; // (going the same way at the same pace)
      const when = (rx * vx + rz * vz) / v2; if (when <= 0 || when > WHIRL.ahead) return;
      const mx = rx - vx * when, mz = rz - vz * when, miss = Math.hypot(mx, mz); if (miss > WHIRL.clear) return;
      let right = mx * c - mz * s; if (Math.abs(right) < 0.15) right = side; const k = (1 - when / WHIRL.ahead) * (1 - miss / WHIRL.clear * 0.6); // (+: he is on the side towards which the heading grows)
      turn += (Math.abs(right) > 0.05 ? -Math.sign(right) : a.seed > 0.5 ? 1 : -1) * k;
    });
    return (a.bent = clamp(turn, -1, 1) * WHIRL.bend);
  }
}
