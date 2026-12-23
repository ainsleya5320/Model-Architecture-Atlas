// Single combat before the lines meet. The player calls the enemy's commander out, or is called out by him. While the two
// of them fight, both armies stand where they are and watch; what comes of it stays with the men for the rest of the day.
// Nothing here happens in a battle where nobody calls (and `heralds`, which lets the enemy call, is set only for a player
// at the keyboard), so the balance of an ordinary battle is untouched.

import { TEAM } from './sim.js';

const RING = { least: 42, near: 14, warn: 34, run: 48 };             // metres: between the lines; close enough to begin; too far from it
const WAIT = { answer: 30, come: 55, fight: 150 };                    // seconds
const HEART = { won: [7, -5], lost: [-3, 6], refused: [3, -4], ignored: [-3, 3], fled: [-6, 5], parted: [1, 1], ridden: [3, -4] }; // [ours, theirs], for the rest of the day
// What he is worth man to man, on easy, normal and hard: how well he guards, how much of a blow reaches him, how hard he hits, how often he strikes twice, how long he waits.
const CHAMPION = [{ guard: 0.66, hurt: 0.85, deals: 1, again: 0.12, wait: 1.6 }, { guard: 0.8, hurt: 0.7, deals: 1.4, again: 0.32, wait: 0.9 }, { guard: 0.9, hurt: 0.62, deals: 1.65, again: 0.42, wait: 0.6 }];
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Challenge {
  constructor(battle) { this.b = battle; this.fair = true; this.phase = null; this.t = 0; this.done = false; this.outcome = null; this.held = []; this.asked = false; this.spot = { x: 0, z: 0 }; }
  /** The two armies are standing back for it. */
  get on() { return this.phase === 'ride' || this.phase === 'fight'; }
  say(what) { this.b.events.push({ type: 'duel', what, a: this.b.chief, t: this.t }); }

  /** Whether there is still room between the lines, and a man on each side, for this. */
  open() {
    const b = this.b, C = b.chief, p = b.player;
    if (this.done || this.phase || b.rampart || b.result || b.melee || !C || C.dead || C.gone || C.routing || !p || p.dead || C.unit.routed) return false;
    return this.gap() > RING.least;
  }
  gap() {
    let best = 1e9; const live = this.b.units.filter((u) => u.alive > 0 && !u.routed && !u.mates);
    for (const u of live) if (u.team === TEAM.ROME) for (const e of live) if (e.team !== TEAM.ROME) best = Math.min(best, Math.hypot(u.cx - e.cx, u.cz - e.cz));
    return best;
  }
  /** How likely he is to come: some peoples expect it of a man, others keep generals for thinking. */
  odds() { const b = this.b, C = b.chief; return Math.max(0.15, (C.unit.fury || C.type === 'noble' || C.type === 'tribesman' ? 0.9 : 0.55) - Math.max(0, (b.fame || 1) - 6) * 0.04); }

  /** The player's key: call him out, take up his call, or (in the middle of it) break off. */
  call() {
    if (this.phase === 'called') { this.begin(); this.say('taken'); return true; }
    if (this.on) { this.end('fled'); return true; }
    if (!this.open()) return false;
    if (this.b.rand() > this.odds()) { this.end('refused'); return true; }
    this.begin(); this.say('accepted'); return true;
  }
  place() {
    const b = this.b, C = b.chief, U = C.unit; let own = null, bd = 1e9;
    for (const u of b.units) if (u.team === TEAM.ROME && u.alive > 0 && !u.routed && !u.mates) { const d = Math.hypot(u.cx - U.cx, u.cz - U.cz); if (d < bd) { bd = d; own = u; } }
    const dx = (own ? own.cx : b.player.x) - U.cx, dz = (own ? own.cz : b.player.z) - U.cz;
    this.spot.x = U.cx + dx * 0.45; this.spot.z = U.cz + dz * 0.45;
    // a company of one, for him to belong to while he is away from his own
    this.band ||= { team: C.team, cols: 1, alive: 1, start: 1, spacing: 1, rankSpacing: 1, agents: [C], order: 'go', anchor: { x: C.x, z: C.z }, facing: C.yaw, dest: { run: true }, cx: C.x, cz: C.z, mounted: C.mounted, enemyDist: 30, awake: true, shock: 0, rally: 0, quality: 1 };
    this.band.anchor.x = this.spot.x; this.band.anchor.z = this.spot.z;
  }
  theirCall() { this.phase = 'called'; this.t = 0; this.place(); this.say('called'); }
  begin() { const was = this.phase; this.phase = 'ride'; this.t = 0; if (!was) this.place(); this.hold(); }

  hold() {
    for (const u of this.b.units) {
      if (u.routed || !u.alive) continue;
      this.held.push({ u, order: u.order, dest: u.dest, prey: u.prey, kept: u.kept, escort: u.escort });
      if (!u.mates && u.order !== 'hold' && u.order !== 'wall') { u.order = 'hold'; u.anchor.x = u.cx; u.anchor.z = u.cz; this.b.frontToCentre(u); }
      else if (u.mates) { u.order = 'hold'; u.anchor.x = u.cx; u.anchor.z = u.cz; }
      u.dest = u.prey = null; u.cav = null; u.kept = true; u.mark = null;
    }
  }
  release() {
    for (const { u, order, dest, prey, kept, escort } of this.held) { u.kept = kept; if (u.order === 'hold') { u.order = order; u.dest = dest; u.prey = prey; u.escort = escort; } }
    this.held.length = 0;
  }
  end(outcome) {
    const b = this.b, h = HEART[outcome === 'won' && !this.fair ? 'ridden' : outcome];
    this.release(); this.phase = null; this.done = true; this.outcome = outcome;
    if (h) for (const u of b.units) u.heart = (u.heart || 0) + h[u.team === TEAM.ROME ? 0 : 1];
    if (b.chief) { b.chief.champion = null; if (!b.chief.dead) b.chief.target = null; }
    this.say(outcome);
  }

  step(dt) {
    const b = this.b, p = b.player, C = b.chief;
    if (!this.phase) {
      if (b.heralds && !this.asked && b.time > 4) { this.asked = true; if (this.open() && b.rand() < (this.odds() > 0.7 ? 0.4 : 0.12)) this.theirCall(); }
      return;
    }
    this.t += dt;
    if (b.result) return this.end('void');
    if (C.dead) { this.fair = !p.mounted || C.mounted; return this.end('won'); } // (cutting down a man on foot from the saddle is not much of a story)
    if (p.dead) return this.end('lost');
    const d = far(p, C), out = far(p, this.spot);
    for (const u of b.units) if (u.team === TEAM.GAUL && !u.awake && !u.led) u.wake = (u.wake ?? 6) + dt; // (nobody comes on while he is out there)
    if (this.phase === 'called') {
      // he will not wait for ever, nor while a line of spears walks up to him
      if (d < RING.near) { this.begin(); this.say('taken'); }
      else if (this.t > WAIT.answer || b.melee || b.units.some((u) => u.team === TEAM.ROME && !u.mates && u.alive > 0 && !u.routed && Math.hypot(u.cx - C.x, u.cz - C.z) < 22)) this.end('ignored');
      return;
    }
    for (const a of b.agents) if (a !== C && !a.isPlayer) { a.target = null; a.think = 0.3; a.throwAt = undefined; }
    if (this.phase === 'ride') {
      if (d < RING.near) { this.phase = 'fight'; this.t = 0; this.pass = 9; C.champion = CHAMPION[b.level ?? 1]; this.say('begin'); } else if (this.t > WAIT.come) this.end('fled');
      return;
    }
    if (out > RING.warn && !this.warned) { this.warned = true; this.say('straying'); }
    if (out > RING.run) this.end('fled'); else if (this.t > WAIT.fight) this.end('parted');
  }

  /** Where he goes and whom he goes for: he is moved as any soldier is, but on his own account. */
  move(a, dt) {
    const b = this.b, p = b.player, B = this.band, u = a.unit, { slot, jx, jz } = a;
    B.cx = a.x; B.cz = a.z; B.facing = Math.atan2(p.x - a.x, p.z - a.z); a.think = 1; a.slot = 0; a.jx = a.jz = 0; a.unit = B;
    B.engaged = this.phase === 'fight'; B.order = 'go'; B.cav = null; a.target = null;
    if (this.phase === 'fight') {
      let wheel = false;
      if (a.mounted) {
        // on horseback he does not sit and trade blows for ever: he breaks away, turns, and comes in again
        this.pass -= dt;
        if (this.pass < 0 && !this.away) { const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz) || 1; this.away = { x: this.spot.x + (dx / d) * 21, z: this.spot.z + (dz / d) * 21, t: 0 }; }
        if (this.away) { this.away.t += dt; wheel = true; B.anchor.x = this.away.x; B.anchor.z = this.away.z; if (this.away.t > 6 || far(a, this.away) < 5) { this.away = null; wheel = false; this.pass = 8 + b.rand() * 5; } }
      }
      if (a.state === 'idle') { a.cooldown = Math.min(a.cooldown, a.champion.wait * (0.4 + a.seed)); if (this.was === 'block') a.cooldown = 0; } // (a blow taken on the shield is answered at once)
      this.was = a.state;
      if (!wheel) { B.order = 'charge'; B.cav = { phase: 'melee', t: 0 }; a.target = p; }
    }
    if (a.mounted) b.updateRider(a, dt); else b.updateSoldier(a, dt);
    a.unit = u; a.slot = slot; a.jx = jx; a.jz = jz;
  }
}
