// War elephants (for the animal itself see soldier/elephant.js). One of them is worth a company of foot for as long as it
// goes the way it is pointed. It walks over whoever is in front of it, sweeps its tusks through those beside it, and two
// men throw javelins from the tower on its back. Horses will not go near it, and foot who have never met one think twice.
// But it is an animal with a will of its own. Every wound tells on its temper, wounds from behind and burning arrows most of
// all, and when its temper goes it runs mad: through its own side as soon as the other. And foot who open their ranks and
// let it through are hardly hurt at all.

export const BEAST = {
  men: 8, // how many of a unit's men go with each animal, on its back and about its feet
  tail: -1.5, nose: 1.75, wide: 0.8, tall: 3.1, // its body: a line down its back, and so much to either side
  walk: 1.45, march: 2.5, run: 5, among: 2.6, gather: 1.7, check: 3.4, turn: [1.05, 0.5], // metres a second, how fast it gets there and pulls up, and how fast it turns, walking and running
  tread: { pace: 1.2, ahead: 1.75, wide: 0.95, harm: 125, again: 1.5, tire: 0.3 }, // walking over men: how fast it must be going, where its feet are, what it does, how soon again to the same man, and how much of its pace each one costs
  gore: { every: [2.1, 3.2], reach: 3.25, arc: 0.95, at: 0.55, long: 1.5, men: 3, harm: 115 },
  crew: { shots: 11, every: [3, 5], range: 27, near: 4.5, up: 4.35 },
  nerve: { blow: 100, behind: 1.5, missile: 0.72, fire: 16, driver: 45, kin: 8, eases: 1.3, calm: 7 }, // out of 100: what losing all its blood would cost it, how much worse from behind or by missile, and what a burning arrow, its driver's death and another's fall cost
  part: { near: 5.2, wide: 1.5, ready: 0.68, press: 0.3, shove: 3.4, tusks: 0.4, stung: 2.3 }, // getting out of its way: how far ahead a man sees it coming, and how often he manages it, in open ranks and in close ones; tusks: how often one in open ranks is quick enough for those; stung: how much more it minds being hurt by men it cannot get at
  mad: { turns: [1.4, 3], home: 0.6, crowd: 0.5, leaves: 17, mercy: 4.5, kill: 0.2 }, // run mad: seconds between one mind and the next, how much it leans towards the way it came, how often it is wherever men are thickest, when it makes off, and when and how readily its own driver puts an end to it
  dread: { near: 20, foot: 8, horse: 20, used: 45 }, // what the sight of one close by does to men's nerve, and how many seconds it takes foot to get used to it
  shy: { near: 11, hard: 6 }, // how near a horse will go to one, and where it stops altogether
  blade: 0.75, // what a sword or a spear does to a hide like that, of what it does to a man
  charge: 40, // metres from the enemy at which they are sent in at the run
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const between = (b, [lo, hi]) => lo + b.rand() * (hi - lo);
export const up = (a) => !a.dead && !a.gone;

/** The way from its body to the point (x, z): how far off, and in which direction. (A dead one lies on its side, and takes up more room.) */
export function fromBeast(h, x, z, out) {
  const s = Math.sin(h.yaw), c = Math.cos(h.yaw), dx = x - h.x, dz = z - h.z, f = clamp(dx * s + dz * c, BEAST.tail, BEAST.nose), rx = dx - s * f, rz = dz - c * f, d = Math.hypot(rx, rz) || 1e-3;
  out.d = d; out.x = rx / d; out.z = rz / d; return out;
}
const _o = { d: 0, x: 0, z: 0 }, ALONG = [BEAST.nose, 0.1, BEAST.tail], HORSE = [0.85, 0.05, -0.75];

export class Beasts {
  constructor(battle) { this.b = battle; this.list = []; }
  /** One more of them. */
  add(a) {
    a.beast = true; a.temper = 100; a.r = 1.2; a.hAnim = a.hPrev = 'eIdle'; a.driver = true; a.crew2 = [0, 1].map((i) => ({ shots: BEAST.crew.shots, wait: 1 + this.b.rand() * 3 + i, t: 99, yaw: 0, aim: null })); a.hurtAt = -99; a.scale = 0.95 + this.b.rand() * 0.1; a.lane = 0;
    this.list.push(a); return a;
  }
  say(what, a, more) { this.b.events.push({ type: 'beast', what, a, team: a.team, ...more }); }

  // ---------- what they do to everybody else ----------
  /** How much room the great bodies want of this one, added to what the crowd wants of him (see crowding in sim.js). */
  press(a, out) {
    for (const h of this.list) {
      if (h === a || h.gone) continue;
      const dx = a.x - h.x, dz = a.z - h.z; if (dx * dx + dz * dz > (a.beast ? 30 : a.mounted ? 15 : 9)) continue;
      const wide = (h.dead ? BEAST.wide + 0.25 : BEAST.wide) + (a.beast ? BEAST.wide : a.mounted ? 0.38 : 0.34); let m = 0, ux = 0, uz = 0;
      if (a.beast || a.mounted) for (const q of a.beast ? ALONG : HORSE) { fromBeast(h, a.x + Math.sin(a.yaw) * q, a.z + Math.cos(a.yaw) * q, _o); if (wide - _o.d > m) { m = wide - _o.d; ux = _o.x; uz = _o.z; } }
      else { fromBeast(h, a.x, a.z, _o); m = wide - _o.d; ux = _o.x; uz = _o.z; }
      if (m <= 0) continue;
      const share = a.beast ? (h.dead ? 0.6 : 0.5) : 1, k = (m / wide) * (a.beast ? 0.6 : 2.2);
      out.cx += ux * m * share; out.cz += uz * m * share; out.x += ux * k; out.z += uz * k;
    }
    return out;
  }
  /** How far a point is from the nearest part of one, given as if to the middle of a man (so that reach means what it always does). */
  gap(h, x, z) { return fromBeast(h, x, z, _o).d - BEAST.wide + 0.36; }
  /** Which way the nearest part of it lies from him. */
  bearing(h, a) { fromBeast(h, a.x, a.z, _o); return Math.atan2(-_o.x, -_o.z); }

  /** What the sight of them does to this unit's nerve. The foot get used to it; the horses never do. */
  dread(u) {
    if (u.beasts) return 0; let d2 = BEAST.dread.near ** 2, any = false;
    for (const h of this.list) if (up(h) && (h.team !== u.team || h.mad)) { const q = (h.x - u.cx) ** 2 + (h.z - u.cz) ** 2; if (q < d2) { d2 = q; any = true; } }
    if (!any) return 0;
    if (u.mounted) return BEAST.dread.horse * (u.harry ? 0.6 : 1);
    u.seen = (u.seen || 0) + 2; // (asked every couple of seconds)
    return BEAST.dread.foot * Math.max(0, 1 - u.seen / BEAST.dread.used) * (u.open ? 0.5 : 1);
  }
  /** Is there nobody near this unit but elephants? (Then there is no sense in closing up for them.) */
  only(u) {
    if (!this.list.some((h) => up(h) && h.team !== u.team && (h.x - u.cx) ** 2 + (h.z - u.cz) ** 2 < 900)) return false;
    let other = false; this.b.near(u.cx, u.cz, 13, (a) => { if (a.team !== u.team && !a.dead && !a.beast && !a.routing && !a.yielded) other = true; }); return !other;
  }
  /**
   * A horse going that way: { turn, pace }: how far aside it edges and how much of its speed it will give, or null if there is nothing to be afraid of.
   * Their own side's horses have been stabled with them, and do not mind until one runs mad.
   */
  shy(a, heading) {
    let best = null, bd = BEAST.shy.near;
    for (const h of this.list) { if (!up(h) || (h.team === a.team && !h.mad)) continue; const d = Math.hypot(h.x - a.x, h.z - a.z) - 1; if (d < bd) { bd = d; best = h; } }
    if (!best) return null;
    const off = wrap(Math.atan2(best.x - a.x, best.z - a.z) - heading); if (Math.abs(off) > 1.5) return null;
    const near = clamp((BEAST.shy.near - bd) / (BEAST.shy.near - BEAST.shy.hard), 0, 1), out = this._shy || (this._shy = { turn: 0, pace: 1, h: null });
    out.turn = -Math.sign(off || 1) * near * (1.6 - Math.abs(off)); out.pace = 1 - near * (1 - 0.15 * Math.abs(off)) * 0.92; out.h = best; return out;
  }

  // ---------- where they are sent ----------
  /** A unit of them told to charge: straight at the nearest body of foot, through it, about, and in again. */
  drive(u, dt) {
    const b = this.b, c = u.cav || (u.cav = { phase: 'pick', t: 0 }); c.t += dt;
    const tg = c.target; if (c.phase !== 'pick' && (!tg || tg.routed || tg.alive === 0)) { c.phase = 'pick'; c.t = 0; }
    if (c.phase === 'pick') {
      let best = null, bd = 1e9;
      for (const e of b.units) {
        if (e.team === u.team || e.alive === 0 || e.routed || (u.prey && !u.prey.routed && u.prey.alive > 0 && e !== u.prey)) continue;
        const d = Math.hypot(e.cx - u.cx, e.cz - u.cz) + (e.mounted ? 45 : 0) + (e.beasts ? 25 : 0) + (e.skirmish && !e.caught ? 25 : 0); if (d < bd) { bd = d; best = e; }
      }
      if (!best) return;
      const d = Math.hypot(best.cx - u.cx, best.cz - u.cz) || 1; c.target = best; c.dx = (best.cx - u.cx) / d; c.dz = (best.cz - u.cz) / d; const past = best.open ? 34 : 17; c.gx = best.cx + c.dx * past; c.gz = best.cz + c.dz * past; c.phase = 'in'; c.t = 0; c.slow = 0; c.told = false;
      u.anchor.x = u.cx; u.anchor.z = u.cz; u.facing = Math.atan2(c.dx, c.dz); b.frontToCentre(u);
      return;
    }
    if (c.phase === 'in') {
      const d = Math.hypot(tg.cx - u.cx, tg.cz - u.cz), along = (u.cx - tg.cx) * c.dx + (u.cz - tg.cz) * c.dz;
      c.run = d < BEAST.charge; if (c.run && !c.told) { c.told = true; const lead = u.agents.find((a) => up(a) && !a.mad); if (lead) this.say('charge', lead, { unit: u, target: tg }); }
      if (along < -8 && !c.run) { const q = Math.hypot(tg.cx - u.cx, tg.cz - u.cz) || 1; c.dx = (tg.cx - u.cx) / q; c.dz = (tg.cz - u.cz) / q; const past = tg.open ? 34 : 17; c.gx = tg.cx + c.dx * past; c.gz = tg.cz + c.dz * past; u.facing = Math.atan2(c.dx, c.dz); } // (following them while they are still a way off)
      let v = 0; for (const a of u.agents) if (up(a) && !a.mad) v += a.speed; c.slow = v / Math.max(1, u.alive) < 1 && c.t > 3 ? (c.slow || 0) + dt : 0;
      if (along > (tg.open ? 24 : 9) || c.t > 45 || c.slow > 1.2) { c.phase = 'among'; c.t = 0; u.anchor.x = u.cx; u.anchor.z = u.cz; b.frontToCentre(u); }
    } else if (c.t > 11) { c.phase = 'pick'; c.t = 0; } // among them: each for itself, and then off again together
  }

  update(a, dt) {
    const b = this.b, u = a.unit, c = u.order === 'charge' && !u.routed ? u.cav : null, phase = c ? c.phase : 'form';
    a.stateT += dt; a.cooldown -= dt; a.think -= dt; a.flanked = 0; if (a.hFlinch > 0) a.hFlinch -= dt;
    if (b.time - a.hurtAt > BEAST.nerve.calm && a.driver) a.temper = Math.min(45 + 55 * (a.hp / a.maxHp), a.temper + BEAST.nerve.eases * dt);
    if (a.routing && !a.mad) this.madden(a, null, false);
    if (a.mad) return this.rave(a, dt);
    this.throwing(a, dt);
    if (b.content(a)) { this.go(a, a.x, a.z, 0, a.yaw, dt, 1); return this.pose(a, dt); }

    if (a.think <= 0) {
      a.think = 0.3 + b.rand() * 0.2; let best = null, bd = 1e9;
      b.near(a.x, a.z, phase === 'among' ? 13 : 6, (o, d2) => { if (o.team === a.team || o.yielded || o.dead) return; const off = Math.abs(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw)), s = d2 * (1 + off * 0.9) + (o.mounted && !o.beast ? 20 : 0); if (s < bd) { bd = s; best = o; } });
      a.target = best;
    }
    let t = a.target; if (t && (t.dead || t.gone || t.yielded)) t = a.target = null;
    const slot = b.slotPos(u, a.slot, a._s || (a._s = {})); let gx = slot.x, gz = slot.z, max, face = u.facing, arrive = 0.7;
    const ds = Math.hypot(gx - a.x, gz - a.z), off = t ? wrap(Math.atan2(t.x - a.x, t.z - a.z) - a.yaw) : 0, near = t ? b.away(a, t) : 99;
    if (phase === 'in') { gx = c.gx + (slot.x - u.anchor.x); gz = c.gz + (slot.z - u.anchor.z); max = c.run ? BEAST.run : BEAST.march; arrive = 2; }
    else if (t && (phase === 'among' || (u.order !== 'go' && Math.hypot(t.x - slot.x, t.z - slot.z) < 7))) { gx = t.x; gz = t.z; max = Math.abs(off) > 0.6 ? BEAST.among * 0.4 : BEAST.among; arrive = 1.2; face = Math.atan2(t.x - a.x, t.z - a.z); }
    else max = u.order === 'follow' || (u.order === 'go' && u.dest?.run) ? BEAST.run * 0.9 : ds > 6 ? BEAST.march + 0.6 : ds > 2 ? BEAST.march : BEAST.walk;
    this.sweep(a, t, off, near, dt);
    if (a.state === 'attack') max = Math.min(max, 1.1);
    this.go(a, gx, gz, max, face, dt, arrive); this.tread(a); this.pose(a, dt);
  }
  /** The tusks: up under whoever is in front of it, and round. */
  sweep(a, t, off, near, dt) {
    const b = this.b, G = BEAST.gore;
    if (a.state === 'attack') {
      if (!a.struck && a.stateT >= G.at) {
        a.struck = true; const list = [];
        b.near(a.x, a.z, G.reach + 1, (o) => { if (o === a || o.dead || o.yielded || (o.team === a.team && !a.mad) || Math.abs(o.y - a.y) > 2) return; const w = Math.abs(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw)), d = Math.hypot(o.x - a.x, o.z - a.z); if (w < G.arc && d < G.reach + 0.5) list.push([d + w, o]); });
        list.sort((p, q) => p[0] - q[0]);
        for (const [, o] of list.slice(0, G.men)) if (o.unit?.open && !o.isPlayer && b.rand() < BEAST.part.tusks) this.aside(o, a, wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw), 3.4); else this.toss(a, o, G.harm * (0.75 + b.rand() * 0.5), wrap(Math.atan2(o.x - a.x, o.z - a.z)), 3.6, 'gore');
        this.say('gore', a, { n: list.length });
      }
      if (a.stateT > G.long) { a.state = 'idle'; a.stateT = 0; a.cooldown = between(b, G.every); }
    } else if (a.state !== 'idle' && a.stateT > 0.8) { a.state = 'idle'; a.stateT = 0; }
    else if (a.state === 'idle' && t && a.cooldown <= 0 && a.speed < 3.2 && near < 1.7 && Math.abs(off) < G.arc) { a.state = 'attack'; a.kind = 'gore'; a.stateT = 0; a.struck = false; this.act(a, 'eGore'); }
  }
  /** Whoever is under its feet or against its chest as it goes. */
  tread(a) {
    const b = this.b, T = BEAST.tread; if (a.speed < T.pace) { return; }
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), P = BEAST.part;
    b.near(a.x + s * 2.6, a.z + c * 2.6, P.near, (o) => {
      if (o === a || o.dead || o.yielded || o.climb > 0 || o.aloft) return; const dx = o.x - a.x, dz = o.z - a.z, on = dx * s + dz * c, side = dx * c - dz * s, room = Math.abs(side);
      if (on > 0.4 && on < T.ahead + 0.5 && room < T.wide && (o.team !== a.team || a.mad) && b.time - o.bumped > (o.isPlayer ? 3.6 : T.again)) {
        o.bumped = b.time;
        if (o.beast) { a.speed *= 0.3; if (o.team !== a.team) this.hurt(o, a, 60, 'front', null); return; }
        const open = !!o.unit?.open && !o.isPlayer, pace = clamp(a.speed / BEAST.run, 0.35, 1.1);
        if (open && b.rand() < P.ready) { this.aside(o, a, side, 4.2); return; }
        this.toss(a, o, T.harm * pace * (0.7 + b.rand() * 0.6), a.yaw + Math.sign(side || 1) * 0.5, 2 + a.speed * 0.6, 'tread'); a.speed *= 1 - T.tire * (o.mounted ? 1.4 : open ? 0.3 : 1) * 0.5;
      } else if (on > T.ahead && on < P.near + 1.5 && room < P.wide && !o.isPlayer && !o.mounted && a.speed > 2.4 && b.time - (o.parted ?? -9) > 1.2) { // he sees it coming
        o.parted = b.time; if (b.rand() < (o.unit?.open ? 1 : o.state === 'attack' ? 0.08 : P.press)) this.aside(o, a, side, P.shove);
      }
    });
  }
  /** A man gets himself out of the way, to whichever side he is nearer. */
  aside(o, a, side, v) { const k = (side || o.seed - 0.5) >= 0 ? 1 : -1, s = Math.sin(a.yaw), c = Math.cos(a.yaw); o.vx += c * k * v; o.vz += -s * k * v; o.parted = this.b.time; }
  /** One man thrown, by the feet or the tusks. */
  toss(a, o, harm, way, v, how) {
    const b = this.b; let k = 1 - o.st.armour * 0.35; if (o.isPlayer) k *= o.state === 'guard' ? 0.35 : 0.6; if (o.mounted && !o.isPlayer) k *= 0.9;
    const dmg = harm * k; if (o.isPlayer && o.mounted && b.rand() < 0.6) { b.events.push({ type: 'impact', a, b: o, power: 1, beast: how }); return b.hurtHorse(o, dmg, a); }
    o.hp -= dmg; o.lastHitBy = a; if (o.unit) o.unit.shock += how === 'tread' ? 0.32 : 0.45;
    b.events.push({ type: 'impact', a, b: o, power: 1, beast: how });
    if (o.hp <= 0) { b.kill(o, a, 'front', 'impact'); if (o.dead) { o.sx = Math.sin(way) * v; o.sz = Math.cos(way) * v; o.hop = how === 'gore' ? 0.5 + b.rand() * 0.5 : 0.15 + b.rand() * 0.2; } return; }
    if (!o.mounted) { o.vx += Math.sin(way) * v * 0.8; o.vz += Math.cos(way) * v * 0.8; } else o.speed *= 0.4;
    o.state = 'stagger'; o.stateT = 0; b.setAnim(o, 'stagger', 0);
  }

  // ---------- the men on its back ----------
  throwing(a, dt) {
    const b = this.b, C = BEAST.crew;
    for (const m of a.crew2) {
      m.t += dt; if (m.aim && m.t > 0.55) { const t = m.aim; m.aim = null; if (!t.dead && !t.gone) this.cast(a, m, t); }
      if ((m.wait -= dt) > 0 || m.shots <= 0 || (a.unit.kept && a.team === 0)) continue;
      m.wait = 0.6; let best = null, bd = 1e9;
      for (let i = 0; i < 9; i++) { const o = b.agents[Math.floor(b.rand() * b.agents.length)]; if (o.team === a.team || o.dead || o.gone || o.yielded || o.routing || o.aloft) continue; const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < C.range && d > C.near && d < bd) { bd = d; best = o; } }
      if (!best) continue;
      m.wait = between(b, C.every); m.t = 0; m.aim = best; m.yaw = Math.atan2(best.x - a.x, best.z - a.z); m.shots--;
    }
  }
  cast(a, m, t) {
    const b = this.b, i = a.crew2.indexOf(m), s = Math.sin(a.yaw), c = Math.cos(a.yaw), ox = i ? -0.3 : 0.3, x = a.x + c * ox - s * 0.2, z = a.z - s * ox - c * 0.2, y = a.y + BEAST.crew.up;
    const d = Math.hypot(t.x - x, t.z - z), T = Math.max(0.45, d / 20 + 0.15), w = 1 + a.speed * 0.25, tx = t.x + (t.vx || 0) * T * 0.8 + (b.rand() - 0.5) * 2 * w, tz = t.z + (t.vz || 0) * T * 0.8 + (b.rand() - 0.5) * 2 * w, y1 = b.surface(tx, tz) + 1;
    b.missiles.push({ out: !a.in, x, y, z, vx: (tx - x) / T, vz: (tz - z) / T, vy: (y1 - y + 4.9 * T * T) / T, t: 0, T, by: a, team: a.team }); b.events.push({ type: 'throw', a });
  }

  // ---------- what is done to them ----------
  /** A wound. The blood it can spare; it is its temper that goes. */
  hurt(a, by, dmg, side, how) {
    const b = this.b, N = BEAST.nerve; if (a.dead) return; if (!how && !by?.beast) dmg *= BEAST.blade;
    a.hp -= dmg; a.lastHitBy = by; a.hurtAt = b.time; let t = (dmg / a.maxHp) * N.blow * (side === 'front' ? 1 : side === 'rear' ? N.behind : 1.2) * (how ? N.missile : 1) * (by?.unit?.open ? BEAST.part.stung : 1); if (how === 'fire') t += N.fire;
    a.temper -= t; if (a.unit) a.unit.shock += Math.min(1.2, t * 0.05);
    if (dmg > 34 && a.state === 'idle' && !(a.hFlinch > 0) && a.speed < 2.5) { a.hFlinch = 0.8; this.act(a, 'eHit'); }
    if (a.hp <= 0) return b.kill(a, by, side, how ? 'javelin' : undefined);
    if (a.temper <= 0 && !a.mad) this.madden(a, by, how === 'fire');
  }
  /** Something thrown or shot, home. One of the player's that takes the man on its neck leaves it to itself. */
  struck(m, a, by, dmg, front) {
    if (m.lead) return this.hurt(a, by, dmg * 0.4, 'front', 'lead');
    if (m.mine && m.head && a.driver) { this.unman(a, by); return; }
    this.hurt(a, by, dmg, front ? 'front' : 'rear', m.fire ? 'fire' : 'missile');
  }
  /** Its driver is dead: nobody is telling it where to go. */
  unman(a, by) { if (!a.driver || a.dead) return; a.driver = false; this.say('driver', a, { by }); a.temper -= BEAST.nerve.driver; if (a.temper <= 0 && !a.mad) this.madden(a, by, false); }
  madden(a, by, fire) {
    const b = this.b; a.mad = { t: 0, turn: 0, way: 0 }; a.target = null; a.state = 'idle'; a.stateT = 0; this.act(a, 'eRear');
    this.say('mad', a, { by, fire, mine: !!by?.isPlayer });
    if (a.unit) { a.unit.shock += 9; for (const o of a.unit.agents) if (o !== a && up(o)) o.temper -= BEAST.nerve.kin; }
  }
  /** It goes where it likes. */
  rave(a, dt) {
    const b = this.b, M = BEAST.mad, m = a.mad; m.t += dt; if (m.t < 1.9 && a.hAnim === 'eRear') { a.speed = Math.max(0, a.speed - 4 * dt); this.go(a, a.x, a.z, 0, a.yaw, dt, 1); return this.pose(a, dt); }
    if ((m.turn -= dt) <= 0) {
      m.turn = between(b, M.turns); const by = a.lastHitBy, from = by && !by.dead ? Math.atan2(a.x - by.x, a.z - by.z) : a.yaw, home = a.team === 0 ? Math.PI : 0;
      m.way = m.t > M.leaves ? (Math.abs(a.x) > Math.abs(a.z) ? (a.x > 0 ? Math.PI / 2 : -Math.PI / 2) : a.z > 0 ? 0 : Math.PI) : wrap((b.rand() < M.home ? home : from) + (b.rand() - 0.5) * 1.8);
      if (m.t < M.leaves && b.rand() < M.crowd) { let n = 0, sx = 0, sz = 0; b.near(a.x, a.z, 15, (o) => { if (o === a || o.dead || o.yielded || o.beast) return; n++; sx += o.x; sz += o.z; }); if (n > 3) m.way = Math.atan2(sx / n - a.x, sz / n - a.z) + (b.rand() - 0.5) * 0.7; }
      let t = null, bd = 25; b.near(a.x, a.z, 4.5, (o, d2) => { if (o === a || o.dead || o.yielded || o.beast) return; if (d2 < bd) { bd = d2; t = o; } }); a.target = t;
    }
    // its driver carries a chisel and a mallet for this
    if (a.driver && m.t > M.mercy && b.rand() < M.kill * dt) { let own = 0; b.near(a.x, a.z, 8, (o) => { if (o.team === a.team && !o.beast && !o.routing) own++; }); if (own >= 4) { this.say('slain', a); return b.kill(a, null, 'front'); } }
    const t = a.target && !a.target.dead ? a.target : null; this.sweep(a, t, t ? wrap(Math.atan2(t.x - a.x, t.z - a.z) - a.yaw) : 9, t ? b.away(a, t) : 99, dt);
    this.go(a, a.x + Math.sin(m.way) * 20, a.z + Math.cos(m.way) * 20, a.state === 'attack' ? 1.4 : BEAST.run * 1.06, m.way, dt, 1); this.tread(a); this.pose(a, dt);
    if (Math.abs(a.z) > 150 || Math.abs(a.x) > 150) { a.gone = true; }
  }
  /** Down it comes, and the men in the tower with it. */
  fall(a) {
    a.hAnim = 'eDeath'; a.hT = 0; a.hBlend = 0; a.speed = 0; a.vx = a.vz = 0; a.mad = a.mad || null; for (const m of a.crew2) m.aim = null;
    this.say('dead', a, { by: a.lastHitBy }); if (a.unit) { a.unit.shock += 6; for (const o of a.unit.agents) if (o !== a && up(o)) o.temper -= BEAST.nerve.kin; }
  }

  // ---------- how it moves ----------
  go(a, gx, gz, maxSpeed, face, dt, arrive) {
    const b = this.b, dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz); let want = 0, heading = face;
    if (b.heavy.deep) maxSpeed = b.going(maxSpeed, true); if (b.ground) maxSpeed = b.ground.pace(a.x, a.z, Math.sin(a.yaw), Math.cos(a.yaw), maxSpeed, true);
    if (d > arrive) { heading = Math.atan2(dx, dz); want = Math.min(maxSpeed, Math.max(0.8, d * 0.8)); }
    const off = wrap(heading - a.yaw), turn = (a.speed > 3 ? BEAST.turn[1] : BEAST.turn[0]) * (a.mad ? 1.7 : 1) * dt; if (Math.abs(off) > 0.7 && !a.mad) want = Math.min(want, 1.3);
    if (d > arrive || Math.abs(off) > 0.12) a.yaw = wrap(a.yaw + clamp(off, -turn, turn));
    a.speed = Math.max(0, a.speed + clamp(want - a.speed, -BEAST.check * dt, BEAST.gather * (a.mad ? 1.6 : 1) * dt)); a.turning = Math.abs(off) > 0.12 && a.speed < 0.3;
    const push = b.crowding(a); a.vx = Math.sin(a.yaw) * a.speed + push.x * 1.6; a.vz = Math.cos(a.yaw) * a.speed + push.z * 1.6;
    a.x += a.vx * dt; a.z += a.vz * dt; const k = Math.min(0.5, dt * 10); a.x += clamp(push.cx * k, -0.08, 0.08); a.z += clamp(push.cz * k, -0.08, 0.08);
  }
  /** One of its movements that is not a gait, from the beginning. */
  act(a, name) { if (a.hAnim === name) { a.hT = 0; return; } a.hPrev = a.hAnim; a.hPrevT = a.hT; a.hBlend = 1; a.hAnim = name; a.hT = 0; }
  pose(a, dt) {
    const T = this.b.T, long = T[a.hAnim]?.duration, held = (a.hAnim === 'eGore' || a.hAnim === 'eRear' || a.hAnim === 'eHit' || a.hAnim === 'eTrumpet') && a.hT < (long || 1) - 0.12;
    if (!held) {
      const v = a.speed, was = a.hAnim, next = v > (was === 'eRun' ? 2.9 : 3.3) ? 'eRun' : v > 0.25 || a.turning ? 'eWalk' : 'eIdle';
      if (next !== was) { if (a.hBlend > 0 && next === a.hPrev) { const t = a.hT; a.hT = a.hPrevT; a.hPrevT = t; a.hBlend = 1 - a.hBlend; a.hPrev = was; a.hAnim = next; } else { this.act(a, next); if (next === 'eIdle') a.hT = a.seed * 7; } }
    }
    const rate = (g) => (g === 'eRun' ? clamp(a.speed / (T.eRun?.speed || 5), 0.65, 1.2) : g === 'eWalk' ? clamp(Math.max(a.speed, a.turning ? 0.7 : 0) / (T.eWalk?.speed || 1.4), 0.5, 1.9) : 1);
    a.hT += dt * rate(a.hAnim); if (a.hBlend > 0) { a.hBlend = Math.max(0, a.hBlend - dt / 0.35); a.hPrevT += dt * rate(a.hPrev); }
  }
}
