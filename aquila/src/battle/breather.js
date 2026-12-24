// Men cannot fight hand to hand for long. After a hard spell two lines of foot step back from each other out of reach, the blown and the
// hurt go to the rear, fresh men come to the front, and both sides stand and shout until somebody goes in again. Told to charge or
// advance, the player's men go at once, which is worth something if they have more wind left than the enemy, and costs something if they
// have less; the enemy judges it the same way. Only in the open, only between foot, and never for a side that is being taken from behind,
// swamped, or about to break: nobody lets go of an enemy he has by the throat.

import { TEAM } from './sim.js';

export const BREATH = {
  spell: [12, 18],       // seconds of fighting before a line has had enough
  gap: 7.2,              // metres between the front ranks when they stand apart
  rest: [8.5, 11.5],     // seconds from letting go to going in again
  most: 2, longer: 6,    // how often one company will stand off in a day, and how much longer (s) it fights each time
  swamped: 2.3,          // so many to one, and they are given no rest
  pace: 1.7,             // stepping back, m/s
  press: 6, edge: 3,     // heart for going in first, for each 20 of wind they are the fresher by; and for the boldness of it
  nerve: 14, wind: 13,   // the enemy goes in first when he is steadier than us by this much, or fresher by this much
  dare: [4, 2],          // the player kills a man between the lines with everybody watching: heart to ours, and out of theirs
};
const near2 = 3.1 * 3.1;

export class Breather {
  constructor(battle) { this.b = battle; this.wait = 0; this.pairs = []; this.on = true; this.count = 0; }

  /** The foot of either side that can stand off: in the field, in some order, and not a handful. */
  fit(u) { return u.group === 'foot' && !u.mates && !u.routed && u.alive > 5 && !(u.skirmish && !u.caught); }
  wind(list) { let n = 0, s = 0; for (const u of list) for (const a of u.agents) if (!a.dead && !a.gone) { n++; s += a.stamina * (0.5 + 0.5 * a.hp / a.maxHp); } return n ? s / n : 0; }
  men(list) { return list.reduce((s, u) => s + u.alive, 0); }
  nerve(list) { const n = this.men(list); return n ? list.reduce((s, u) => s + u.morale * u.alive, 0) / n : 0; }

  step(dt) {
    const b = this.b; if (!this.on || b.rampart) return;
    for (const P of this.pairs) P.t += dt;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    if (!b.melee || b.duel.phase || b.result) { for (const P of this.pairs.splice(0)) this.end(P); return; }
    for (const P of [...this.pairs]) this.watch(P);
    this.look(0.4);
  }

  /** Who is at grips with whom. Lines that have been at it long enough let go of each other. */
  look(dt) {
    const b = this.b, link = new Map(), barred = new Set();
    for (const u of b.units) {
      if (u.lull || !u.alive || u.routed) continue;
      const with_ = new Map(); let hurt = 0;
      for (const a of u.agents) { if (a.dead || a.gone) continue; if (a.flanked > 0) hurt++; const t = a.target; if (t && t.unit && !t.dead && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < near2) with_.set(t.unit, (with_.get(t.unit) || 0) + 1); }
      if (hurt > u.alive * 0.2 || !this.fit(u) || u.wavering || u.order === 'go' || u.order === 'follow' || (u.lulls || 0) >= BREATH.most) barred.add(u);
      for (const [e, n] of with_) if (n >= 3) { if (!link.has(u)) link.set(u, new Set()); if (!link.has(e)) link.set(e, new Set()); link.get(u).add(e); link.get(e).add(u); }
    }
    for (const u of b.units) if (!u.lull) { if (link.has(u)) u.spell = (u.spell || 0) + dt; else if (u.spell) u.spell = Math.max(0, u.spell - dt * 0.5); u.breath ??= BREATH.spell[0] + b.rand() * (BREATH.spell[1] - BREATH.spell[0]); }
    const seen = new Set();
    for (const u of link.keys()) {
      if (seen.has(u)) continue;
      const all = [u]; seen.add(u); for (let i = 0; i < all.length; i++) for (const e of link.get(all[i]) || []) if (!seen.has(e)) { seen.add(e); all.push(e); }
      if (all.some((v) => barred.has(v) || v.lull)) continue;
      const ours = all.filter((v) => v.team === TEAM.ROME), theirs = all.filter((v) => v.team !== TEAM.ROME); if (!ours.length || !theirs.length) continue;
      const n = this.men(ours), m = this.men(theirs); if (n > m * BREATH.swamped || m > n * BREATH.swamped) continue;
      if (all.reduce((s, v) => s + v.spell - v.breath, 0) > 0) this.begin(ours, theirs, link);
    }
  }

  begin(ours, theirs, link) {
    const b = this.b, P = { ours, theirs, t: 0, until: BREATH.rest[0] + b.rand() * (BREATH.rest[1] - BREATH.rest[0]), told: false };
    const mid = (l) => { const n = this.men(l); return [l.reduce((s, u) => s + u.cx * u.alive, 0) / n, l.reduce((s, u) => s + u.cz * u.alive, 0) / n]; }, [ax, az] = mid(ours), [bx, bz] = mid(theirs), len = Math.hypot(bx - ax, bz - az) || 1;
    for (const side of [ours, theirs]) for (const u of side) {
      // where this company's own bit of the line is, and which way the enemy lies from it
      let x = 0, z = 0, n = 0, fx = 0, fz = 0;
      for (const a of u.agents) { const t = a.target; if (a.dead || !t || t.dead || !t.unit || (t.x - a.x) ** 2 + (t.z - a.z) ** 2 > near2) continue; x += (a.x + t.x) / 2; z += (a.z + t.z) / 2; const k = Math.hypot(t.x - a.x, t.z - a.z) || 1; fx += (t.x - a.x) / k; fz += (t.z - a.z) / k; n++; }
      if (!n) { fx = side === ours ? bx - ax : ax - bx; fz = side === ours ? bz - az : az - bz; }
      const d = Math.hypot(fx, fz) || 1; fx /= d; fz /= d;
      // companies side by side step back together, square to the whole line, unless one of them has been fighting round a corner
      const s = side === ours ? 1 : -1, gx = s * (bx - ax) / len, gz = s * (bz - az) / len; if (fx * gx + fz * gz > 0.35) { fx = gx; fz = gz; }
      if (!n) { x = u.cx; z = u.cz; n = 1; }
      u.lull = { P, x: x / n, z: z / n, fx, fz, home: u.order === 'hold' || u.order === 'wall' };
    }
    // men told to hold their ground hold it, and it is the others who step back
    for (const side of [ours, theirs]) { const other = side === ours ? theirs : ours, share = side.some((u) => u.lull.home) ? 0 : other.some((u) => u.lull.home) ? 1 : 0.5; 
      for (const u of side) {
        // (clear of the ground the others will stand on, wherever in the fight they had got to)
        const L = u.lull; let on = 0; for (const e of other) if (e.lull.home && link.get(u).has(e)) on = Math.max(on, (L.x - e.anchor.x) * L.fx + (L.z - e.anchor.z) * L.fz);
        this.draw(u, share * BREATH.gap + Math.min(on, 8));
      } }
    this.pairs.push(P); this.count++;
    b.events.push({ type: 'lull', ours, theirs, x: ours[0].lull.x, z: ours[0].lull.z });
  }
  /** One company's places for the while: in its ranks, the freshest in front, and nobody crossing in front of anybody else to get there. */
  draw(u, back) {
    const L = u.lull, cx = u.cx - L.x, cz = u.cz - L.z, side = cx * L.fz - cz * L.fx;
    if (!L.home) { u.facing = Math.atan2(L.fx, L.fz); u.anchor.x = L.x + L.fz * side - L.fx * back; u.anchor.z = L.z - L.fx * side - L.fz * back; }
    const live = u.agents.filter((a) => !a.dead && !a.gone), fresh = (a) => a.stamina * 0.5 + 60 * a.hp / a.maxHp + (a.bearer ? -200 : 0), across = (a) => a.x * L.fz - a.z * L.fx;
    live.sort((p, q) => fresh(q) - fresh(p));
    for (let r = 0; r < live.length; r += u.cols) live.slice(r, r + u.cols).sort((p, q) => across(p) - across(q)).forEach((a, i) => { a.slot = r + i; });
    // the standard stays in the middle of the second rank
    if (u.bearer && !u.bearer.dead && live.length > u.cols) { const want = Math.min(live.length - 1, u.cols + Math.floor(Math.min(u.cols, live.length - u.cols) / 2)), o = live.find((a) => a.slot === want); if (o && o !== u.bearer) { o.slot = u.bearer.slot; u.bearer.slot = want; } }
    for (const a of live) { a.gx = undefined; if (a.state === 'idle' || a.state === 'block') a.target = null; }
    u.tidy = 2;
  }

  watch(P) {
    const b = this.b, on = (list) => list.filter((u) => u.lull?.P === P && u.alive > 0 && !u.routed);
    // anyone caught by somebody else in the meantime has his own troubles
    for (const u of [...P.ours, ...P.theirs]) { if (u.lull?.P !== P) continue; let n = 0; for (const a of u.agents) if (!a.dead && a.target && a.target.unit && !a.target.unit.mates && !a.target.unit.lull && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < near2) n++; if (u.routed || !u.alive || (P.t > 3 && n >= 4) || u.order === 'go' || u.order === 'follow') this.free(u); }
    const ours = on(P.ours), theirs = on(P.theirs);
    if (!ours.length || !theirs.length || P.t > P.until) return this.end(P);
    if (P.t < 3.6) return;
    const w = this.wind(theirs) - this.wind(ours), h = this.nerve(theirs) - this.nerve(ours);
    if (!P.weighed) { P.weighed = true; if ((w > BREATH.wind || h > BREATH.nerve) && b.rand() < [0.25, 0.6, 0.85][b.level ?? 1]) return this.press(P, 'theirs'); b.events.push({ type: 'weigh', ours, theirs, odds: -w }); }
  }
  /** One side goes in before the other is ready. */
  press(P, who) {
    const b = this.b, a = P[who].filter((u) => u.lull), e = P[who === 'ours' ? 'theirs' : 'ours'].filter((u) => u.lull), edge = Math.max(-1.5, Math.min(1.5, (this.wind(a) - this.wind(e)) / 20)), worth = BREATH.edge + BREATH.press * edge;
    for (const u of a) if (worth > 0) u.rally = Math.max(u.rally, worth); else u.shock -= worth;
    for (const u of e) u.shock += Math.max(0, worth) * 0.7;
    b.events.push({ type: 'press', team: who === 'ours' ? TEAM.ROME : b.units.find((u) => u.team !== TEAM.ROME).team, unit: a[0] || P[who][0], edge });
    this.end(P, true);
  }
  /** The player has given these units an order: if it was to go in, they go in. */
  told(units, name) {
    if (name !== 'charge' && name !== 'advance') { if (name === 'hold' || name === 'wall') for (const u of units) if (u.lull) { u.lull.home = true; } return; }
    for (const P of [...this.pairs]) if (P.ours.some((u) => u.lull?.P === P && units.includes(u))) this.press(P, 'ours');
  }
  /** Which side has the more wind, for the player to judge by: above 0, ours. */
  odds(P) { return this.wind(P.ours) - this.wind(P.theirs); }
  /** The player has killed a man in front of everybody. */
  dared(b) {
    const P = this.pairs.find((P) => P.theirs.includes(b.unit)); if (!P || P.t < 2) return;
    for (const u of P.ours) u.rally = Math.max(u.rally, Math.min(16, u.rally + BREATH.dare[0])); for (const u of P.theirs) u.shock += BREATH.dare[1];
    if (!P.told) { P.told = true; this.b.events.push({ type: 'dared', x: b.x, z: b.z }); }
  }

  free(u) { if (!u.lull) return; u.lull = null; u.spell = 0; u.lulls = (u.lulls || 0) + 1; u.breath = u.lulls * BREATH.longer + BREATH.spell[0] + this.b.rand() * (BREATH.spell[1] - BREATH.spell[0]); for (const a of u.agents) a.think = Math.min(a.think, this.b.rand() * 0.25); }
  end(P, pressed = false) {
    this.pairs = this.pairs.filter((q) => q !== P); const had = P.ours[0]?.lull || P.theirs[0]?.lull;
    for (const u of [...P.ours, ...P.theirs]) if (u.lull?.P === P) this.free(u);
    if (had && !pressed && !this.b.result) this.b.events.push({ type: 'again', x: had.x, z: had.z, ours: P.ours, theirs: P.theirs });
  }
}
