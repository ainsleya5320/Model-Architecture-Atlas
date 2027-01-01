// A rush out of a besieged town with torches, to burn the ram or the tower before it gets to the wall, and back in again. The gate is
// shut behind them, and opened to them again only if the enemy is not standing in it: at the worst it costs the party, and not the town. The player can send one when it is his town; an enemy garrison may try it, once. Rules only: nothing here is drawn.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * far, near: how many metres from the wall an engine is (its nearer end) when an enemy garrison goes out to it; chance: by difficulty, that they do.
 * close: the gate stays barred to our own men while more of the enemy than this are within `room` of it: they would come in with them.
 * room: no sortie while there are attackers within this of the gate; shy: and it is called off if they get this near before the gate is open.
 * burn: what one man with a torch does to it in a second (at 1 it is alight; its crew beat out less than two hundredths); reach: how near he must be.
 * few: with more of the enemy than this near the gate it is not opened again; by: how near.
 * stay: seconds they are given out there; left: with fewer than this part of them on their feet they turn back; heart: what it does for their nerve.
 */
export const SORTIE = { far: 52, near: 14, room: 24, shy: 15, chance: [0, 0.6, 0.85], burn: 0.06, reach: 1.9, stay: 34, left: 0.45, heart: 16, free: 2.6, player: 2, wait: 13, home: 26, chain: 15, lets: 3.2, few: 3, by: 9, close: 9 };

export class Sortie {
  constructor(walls) { this.w = walls; this.b = walls.b; this.R = walls.R; this.party = null; this.gone = 0; this.plan = null; this.t = 0; }
  live(E) { return !E.burning && !(E.kind === 'ram' && (E.done || this.w.gate.open && !this.w.gate.ours)); }
  /** The engine to go for: the nearest to the wall of those that can still be burnt. */
  mark() { return [...this.R.engines, ...this.R.throwers].filter((E) => this.live(E)).sort((p, q) => q.d + q.hl - (p.d + p.hl))[0] || null; }
  /** Those who could go: men kept back in the street before men off the wall. */
  hands() {
    const b = this.b, fit = b.units.filter((u) => u.garrison && u.team === b.home && !u.bow && !u.routed && !u.mates && u.alive >= 6 && !u.engaged);
    const back = fit.filter((u) => b.depth(u.anchor.z) > this.R.inside); if (back.length) return back.slice(0, 2);
    return fit.sort((p, q) => Math.abs(p.anchor.x) - Math.abs(q.anchor.x)).slice(0, 1);
  }
  /** Why it cannot be done just now, or null. */
  bar() { return this.party ? 'out' : this.R.camp || this.w.gate.broken ? 'gate' : !this.mark() ? 'nothing' : !this.hands().length ? 'nobody' : null; }
  /** Send them (these units, or whoever is handiest). */
  send(units = null) {
    const b = this.b, w = this.w, g = w.gate, why = this.bar(); if (why) { w.say('sortie', { team: b.home, what: 'refused', why }); return false; }
    const fit = units?.filter((u) => u.garrison && !u.bow && !u.routed && u.alive > 0), list = fit?.length ? fit.slice(0, 2) : this.hands(), E = this.mark();
    this.party = { E, units: list, phase: 'form', t: 0, start: 0 }; this.gone++;
    for (const u of list) {
      u.was = { x: u.anchor.x, z: u.anchor.z, facing: u.facing, cols: u.cols, posted: u.posted }; u.sortie = this.party; u.auto = false; u.prey = u.cav = null; u.order = 'go'; u.rally = Math.max(u.rally, SORTIE.heart);
      const k = list.indexOf(u), rows = Math.ceil(u.alive / 5); u.cols = Math.min(6, Math.max(3, Math.ceil(u.alive / rows))); u.dest = { x: 0, z: w.Z(this.R.gateAt + 6.5 + k * 7), facing: w.out, run: true }; this.party.start += u.alive;
      for (const a of u.agents) a.ward = null;
    }
    if (!w.wanted) { g.want = true; g.ours = true; w.seekT = 0; w.jammed = false; }
    w.say('sortie', { team: b.home, what: 'form', kind: E.kind, n: this.party.start, x: 0, z: w.Z(this.R.gateAt + 5) });
    return true;
  }
  /** Is this one of them, out there with something to burn? */
  bound(a) { const p = a.unit?.sortie; return p && p.phase === 'out' && !a.routing ? p.E : null; }
  /** Where he stands to it: they get all round it, a man every pace. */
  post(a, E) {
    const o = this._o || (this._o = { x: 0, z: 0 }), W = E.hw + 0.85, L = E.hl + 0.75, n = Math.max(1, Math.round((W + L) * 4 / 1.05)); let s = ((a.id * 7) % n) / n * 4 * (W + L);
    // round the outside of a box, starting with the side towards the wall
    if (s < 2 * W) { o.x = -W + s; o.z = L; } else if ((s -= 2 * W) < 2 * L) { o.x = W; o.z = L - s; } else if ((s -= 2 * L) < 2 * W) { o.x = W - s; o.z = -L; } else { s -= 2 * W; o.x = -W; o.z = -L + s; }
    o.x += E.x; o.z = this.w.Z(Math.min(E.d + o.z, this.R.d0 - 0.7)); return o;
  }
  /** How near this place is to the engine's side. */
  gap(E, x, d) { return Math.max(Math.abs(x - E.x) - E.hw, Math.abs(d - E.d) - E.hl); }

  step(dt) {
    const b = this.b, R = this.R, g = this.w.gate; if (R.camp || b.result) return;
    if (this.party) this.lead(dt); else this.consider(dt);
    // the player with a torch of his own, if it is his town and he has got out to one of them
    const p = b.player; if (p) p.torching = null;
    if (p && !p.dead && p.team === b.home && !p.in && !p.mounted && !p.bow) for (const E of [...R.engines, ...R.throwers]) if (this.live(E) && this.gap(E, p.x, b.depth(p.z)) < SORTIE.reach && p.state === 'idle' && p.speed < 0.8) { p.torching = E; b.scorch(E, SORTIE.burn * SORTIE.player * dt); break; }
  }
  /** Will the enemy's garrison try it? Decided once, the first time an engine of ours is on its way. */
  consider(dt) {
    const b = this.b; if (b.home !== 1 || !b.level || this.gone || (this.t -= dt) > 0) return; this.t = 0.5;
    const E = this.mark(); if (!E || !E.moved || E.at) return;
    this.plan ??= b.rand() < SORTIE.chance[b.level]; if (!this.plan || this.w.gate.open || b.inside.n) return;
    const off = this.R.d0 - (E.d + E.hl); if (off > SORTIE.far || off < SORTIE.near) return;
    if (this.clear(SORTIE.room) && this.hands().some((u) => b.depth(u.anchor.z) > this.R.inside)) this.send(); // (nobody is taken off the wall for it)
  }
  lead(dt) {
    const b = this.b, w = this.w, R = this.R, g = w.gate, p = this.party; p.t += dt;
    p.units = p.units.filter((u) => { if (u.sortie !== p) return false; if (u.routed || u.alive === 0 || u.order !== 'go' && u.order !== 'hold') { u.sortie = null; return false; } return true; }); // (given another order, or broken: no longer of the party)
    const men = p.units.flatMap((u) => u.agents.filter((a) => !a.dead && !a.gone && !a.routing)), out = men.filter((a) => !a.in);
    if (p.phase === 'form') {
      if (!men.length || (g.broken && !g.ours)) return this.end();
      if (b.home === 1 && !g.open && !this.clear(SORTIE.shy)) { p.how = 'late'; g.want = false; g.turn = 0; return this.end(); } // (they have left it too late: the bar stays where it is)
      const here = men.filter((a) => a.in && Math.abs(a.x) < 7 && b.depth(a.z) < this.R.d0 + 24 && b.depth(a.z) > this.R.gateAt).length;
      if (!g.open || (here < men.length * 0.6 && p.t < SORTIE.wait)) { if (p.t > SORTIE.wait * 2) this.end(); return; }
      if (!this.live(p.E) && !(p.E = this.mark())) return this.home('late');
      p.phase = 'out'; p.t = 0; w.say('sortie', { team: b.home, what: 'out', kind: p.E.kind, n: men.length, x: 0, z: w.Z(this.R.gateAt) });
    }
    if (p.phase === 'out') {
      if (g.open && g.ours && this.w.wanted && (out.length === men.length || p.t > 7)) this.shut(); // behind them
      const E = p.E; for (const u of p.units) { u.order = 'go'; u.dest = { x: E.x, z: w.Z(Math.min(E.d, this.R.d0 - 3)), facing: w.out, run: true }; }
      let n = 0; for (const a of out) if (a.state === 'idle' && this.gap(E, a.x, b.depth(a.z)) < SORTIE.reach) n++;
      if (n && !p.lit) { p.lit = true; w.say('sortie', { team: b.home, what: 'lit', kind: E.kind, x: E.x, z: w.Z(E.d) }); }
      if (n && this.live(E)) b.scorch(E, Math.min(n, 9) * SORTIE.burn * dt);
      if (E.burning) { const next = this.mark(); if (next && p.t < SORTIE.stay * 0.5 && men.length > p.start * 0.6 && Math.abs(next.x - E.x) + Math.abs(next.d - E.d) < SORTIE.chain) { p.E = next; p.lit = false; } else return this.home('done'); }
      else if (!this.live(E) || p.t > SORTIE.stay || men.length < p.start * SORTIE.left) return this.home('failed');
      return;
    }
    // home again: to the foot of the gate, and in by it when it can be opened to them; and when the last of them is in, or there is no more waiting for him, it is shut
    if (p.phase === 'home') {
      const open = g.open, there = out.filter((a) => Math.abs(a.x) < 8 && b.depth(a.z) > R.d0 - 9).length;
      for (const u of p.units) { u.order = 'go'; u.dest = { x: 0, z: w.Z(open || !out.length ? R.inside + 7 : R.d0 - 3.4), facing: w.out, run: true }; }
      if (open && g.ours && w.wanted && !this.clear(SORTIE.room, SORTIE.close)) this.shut(); // (those still outside must look to themselves)
      if (!open && !w.wanted && out.length && there >= out.length * 0.5) { if (this.clear() && this.clear(SORTIE.room, SORTIE.close)) { g.want = g.ours = true; w.seekT = 0; } else if (!p.told) { p.told = true; w.say('sortie', { team: b.home, what: 'barred', n: out.length }); } }
      if (!men.length || !out.length || p.t > SORTIE.home) this.end();
    }
  }
  shut() { const w = this.w, g = w.gate; g.want = false; w.seekT = 0; w.jammed = false; }
  /** Is there room at the gate to open it? */
  clear(by = SORTIE.by, few = SORTIE.few) { const b = this.b; let n = 0; b.near(0, this.w.Z(this.R.d0 - 3), by, (a) => { if (a.team !== b.home && !a.dead && !a.gone && !a.routing) n++; }); return n <= few; }
  home(how) {
    const w = this.w, p = this.party; p.phase = 'home'; p.t = 0; p.how = how;
    w.say('sortie', { team: this.b.home, what: 'back', how, kind: p.E?.kind, x: 0, z: w.Z(this.R.gateAt) });
  }
  end() {
    const b = this.b, w = this.w, g = w.gate, p = this.party; this.party = null;
    for (const u of p.units) { if (u.sortie !== p) continue; u.sortie = null; const q = u.was; u.order = 'hold'; u.dest = null; u.auto = true; u.facing = w.out; u.anchor.x = q.x; u.anchor.z = q.z; u.cols = clamp(q.cols, 3, Math.max(3, u.alive)); }
    if (g.open && g.ours && !g.broken) this.shut();
    const lost = p.units.flatMap((u) => u.agents.filter((a) => !a.dead && !a.gone && !a.routing && !a.in)); if (lost.length) for (const u of p.units) { u.order = 'charge'; u.auto = false; } // (left outside: they sell themselves dear)
    w.say('sortie', { team: b.home, what: lost.length ? 'cut' : p.units.length ? 'in' : 'dead', how: p.how });
  }
}
