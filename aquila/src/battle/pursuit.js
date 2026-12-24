// The end of it. A man who is running and is caught may throw down his arms and kneel, on either side and at any time
// in the battle; and when the enemy has broken altogether the day need not end at once: the horse go after them, the
// foot too if they are told to, and whoever is caught is a prisoner afterwards.
const TEAM = { ROME: 0, GAUL: 1 };
export const QUARTER = {
  grace: 1.4, // seconds he runs before it crosses his mind
  near: 2.5, hunted: 3.4, // how close the man behind him has to be, in the battle and in the chase after it
  chance: 0.16, chase: 0.42, // of giving himself up, every 0.4 s that somebody is
  friends: 3, // so many of his own still fighting within ten metres, and he keeps running to them
  told: 0.6, // what is left of it each time the player cuts down a man on his knees
  longest: 50, // seconds the chase can last
};

export class Pursuit {
  constructor(battle) { this.b = battle; this.on = false; this.over = false; this.t = 0; this.taken = [0, 0]; this.slain = 0; this.trust = 1; this.runners = []; this.mark = 0; }

  /** Asked of every man running, every step. True once he has given himself up. */
  yields(a, dt) {
    const b = this.b;
    a.ranFor = (a.ranFor || 0) + dt;
    if (a.ranFor < QUARTER.grace || a.mounted || a.isPlayer || a.bearer || a.mate || a.chief || a.climb > 0 || a.aloft || a.state === 'attack' || (a.askT = (a.askT || 0) - dt) > 0) return false;
    a.askT = 0.4;
    const hunt = this.on && a.team === TEAM.GAUL, r = hunt ? QUARTER.hunted : QUARTER.near; let foe = false, friends = 0;
    b.near(a.x, a.z, 10, (o, d2) => {
      if (o.routing || o.yielded || Math.abs(o.y - a.y) > 1.9) return;
      if (o.team === a.team) friends++; else if (d2 < (hunt && o.target !== a ? 1.7 ** 2 : o.mounted ? (r + 1) ** 2 : r * r)) foe = true; // (in the chase, the one who is after him)
    });
    if (!foe || friends >= QUARTER.friends) return false;
    const chance = (hunt ? QUARTER.chase : QUARTER.chance) * (a.hp < a.st.hp * 0.6 ? 1.6 : 1) * (a.team === TEAM.GAUL ? this.trust : 1);
    if (b.rand() > chance) return false;
    a.yielded = b.time || 1e-3; a.state = 'idle'; a.stateT = 0; a.target = null; a.vx = a.vz = 0; a.speed = 0; a.hurried = null;
    this.taken[a.team]++; b.setAnim(a, 'yield', a.seed * 2);
    b.events.push({ type: 'yield', a, team: a.team });
    return true;
  }
  /** The player has killed a man on his knees. */
  butchered(a) { this.slain++; this.taken[a.team]--; this.trust *= QUARTER.told; this.b.events.push({ type: 'butchered', a, n: this.slain }); }

  /** After the last of them has broken. */
  begin() {
    const b = this.b;
    if (b.rampart || b.withdrawn || b.result !== 'victory') return;
    this.list(); if (this.runners.length < 4) return;
    this.on = true; this.t = 0;
    for (const u of b.units) if (u.team === TEAM.ROME && !u.routed && u.alive > 0 && (u.agents.some((a) => a.mounted && !a.dead)) && !u.mates && u.order === 'charge') this.loose(u);
    b.events.push({ type: 'pursuit', n: this.runners.length, horse: b.units.some((u) => u.hunting) });
  }
  loose(u) { if (u.bow) return; u.hunting = true; u.stirred = true; u.order = 'charge'; u.prey = null; for (const a of u.agents) { a.target = null; a.think = b01(a.seed) * 0.4; } }
  /** An order given once the day is won. */
  told(name, units) { if (this.on && !this.over) for (const u of units) if (name === 'charge') this.loose(u); else { u.hunting = false; u.stirred = true; } }
  list() { this.runners = this.b.agents.filter((a) => a.team === TEAM.GAUL && a.routing && !a.dead && !a.gone && !a.yielded); }
  /** The man this one goes after: near, and not already somebody else's. */
  quarry(a) {
    let best = null, bd = 1e9;
    for (const o of this.runners) {
      if (o.dead || o.gone || o.yielded) continue;
      const d = Math.hypot(o.x - a.x, o.z - a.z) + Math.max(0, o.claims - (o === a.target ? 1 : 0)) * 9 + (o.mounted && !a.mounted ? 60 : 0) - (o === a.target ? 4 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  end() { if (!this.on || this.over) return; this.over = true; for (const u of this.b.units) if (u.hunting) { u.hunting = false; u.stirred = false; } this.b.events.push({ type: 'pursued', n: this.taken[TEAM.GAUL] }); }

  step(dt) {
    const b = this.b;
    if (!b.result || !this.on || this.over) return;
    this.t += dt;
    if ((this.mark -= dt) <= 0) { this.mark = 0.4; this.list(); }
    if (!this.runners.length || this.t > QUARTER.longest) this.end();
  }
}
const b01 = (x) => x - Math.floor(x);
