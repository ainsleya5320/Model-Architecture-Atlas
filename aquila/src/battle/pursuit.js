// The end of it. A man who is running and is caught may throw down his arms and kneel, on either side and at any time
// in the battle; and when the enemy has broken altogether the day need not end at once: the horse go after them, the
// foot too if they are told to, and whoever is caught is a prisoner afterwards. When it is the player's army that has broken it goes
// the other way: their horse ride down his men, and he can stand in the road and stop some of them, or save himself.
const TEAM = { ROME: 0, GAUL: 1 };
export const QUARTER = {
  grace: 1.4, // seconds he runs before it crosses his mind
  near: 2.5, hunted: 3.4, // how close the man behind him has to be, in the battle and in the chase after it
  chance: 0.16, chase: 0.42, // of giving himself up, every 0.4 s that somebody is
  friends: 3, // so many of his own still fighting within ten metres, and he keeps running to them
  told: 0.6, // what is left of it each time the player cuts down a man on his knees
  longest: 50, // seconds the chase can last
  foot: 13, rear: 30, share: 0.2, // when the player has lost: how long their foot run after his men before they go back to strip the dead, how long the horse do, and how many go for each man running
  chased: 0.07, minds: 12, // how readily his men kneel then, and the seconds a man stands over the one he has caught
  him: 45, drawn: 10, beside: 24, shy: 3, // and how near the player has to be before they would rather have him, how many he can draw off at once, how near his own men have to be to keep their heads up, and how many go home for each one he kills
};

export class Pursuit {
  constructor(battle) { this.b = battle; this.on = false; this.over = false; this.t = 0; this.taken = [0, 0]; this.slain = 0; this.trust = 1; this.runners = []; this.mark = 0; this.lost = false; this.left = false; this.prey = TEAM.GAUL; this.kills0 = 0; this.fray = 0; this.shied = 0; }

  /** Asked of every man running, every step. True once he has given himself up. */
  yields(a, dt) {
    const b = this.b;
    a.ranFor = (a.ranFor || 0) + dt;
    if (a.ranFor < QUARTER.grace || a.mounted || a.isPlayer || a.bearer || a.mate || a.chief || a.climb > 0 || a.aloft || a.state === 'attack' || (a.askT = (a.askT || 0) - dt) > 0) return false;
    a.askT = 0.4;
    const hunt = this.on && a.team === this.prey, r = hunt ? QUARTER.hunted : QUARTER.near; let foe = false, friends = 0, by = null;
    b.near(a.x, a.z, 10, (o, d2) => {
      if (o.routing || o.yielded || Math.abs(o.y - a.y) > 1.9) return;
      if (o.team === a.team) friends++; else if (d2 < (hunt && o.target !== a ? 1.7 ** 2 : o.mounted ? (r + 1) ** 2 : r * r)) (foe = true), (by = o); // (in the chase, the one who is after him)
    });
    if (!foe || friends >= QUARTER.friends) return false;
    if (hunt && this.lost && !b.player.dead && Math.hypot(b.player.x - a.x, b.player.z - a.z) < QUARTER.beside) return false; // (not under his eyes)
    const chance = (hunt && this.lost ? QUARTER.chased : hunt ? QUARTER.chase : QUARTER.chance) * (a.hp < a.st.hp * 0.6 ? 1.6 : 1) * (a.team === TEAM.GAUL ? this.trust : 1);
    if (b.rand() > chance) return false;
    a.yielded = b.time || 1e-3; a.state = 'idle'; a.stateT = 0; a.target = null; a.vx = a.vz = 0; a.speed = 0; a.hurried = null;
    if (hunt && this.lost && by) { by.minds = b.time + QUARTER.minds; by.target = null; }
    this.taken[a.team]++; b.setAnim(a, 'yield', a.seed * 2);
    b.events.push({ type: 'yield', a, team: a.team });
    return true;
  }
  /** The player has killed a man on his knees. */
  butchered(a) { this.slain++; this.taken[a.team]--; this.trust *= QUARTER.told; this.b.events.push({ type: 'butchered', a, n: this.slain }); }

  /** After the last of them has broken. */
  begin() {
    const b = this.b;
    if (b.rampart || b.withdrawn) return; if (b.result === 'defeat') return this.rearguard();
    this.list(); if (this.runners.length < 4) return;
    this.on = true; this.t = 0;
    for (const u of b.units) if (u.team === TEAM.ROME && !u.routed && u.alive > 0 && (u.agents.some((a) => a.mounted && !a.dead)) && !u.mates && !u.beasts && u.order === 'charge') this.loose(u);
    b.events.push({ type: 'pursuit', n: this.runners.length, horse: b.units.some((u) => u.hunting) });
  }
  /** His own army has broken, and he is still on his feet. */
  rearguard() {
    const b = this.b, p = b.player; if (!p || p.dead) return;
    this.prey = TEAM.ROME; this.list(); const after = this.after(b.units.filter((u) => u.team === TEAM.GAUL && !u.routed && u.alive > 0 && !u.bow && !u.beasts));
    if (this.runners.length < 5 || !after.length) { this.prey = TEAM.GAUL; return; }
    this.on = this.lost = true; this.t = 0; this.kills0 = p.kills || 0; for (const u of after) this.loose(u);
    const men = after.flatMap((u) => u.agents.filter((a) => !a.dead && !a.routing)).sort((x, y) => (y.mounted ? 1 : 0) - (x.mounted ? 1 : 0) || x.seed - y.seed); men.slice(Math.ceil(this.runners.length * QUARTER.share)).forEach((a) => { a.minds = 1e9; }); // (not all of them trouble to)
    b.events.push({ type: 'pursuit', lost: true, n: this.runners.length, horse: after.some((u) => u.agents.some((a) => a.mounted && !a.dead)) });
  }
  /** Their horse, and of the foot only the nearest: the rest have won, and there are dead men to be robbed. */
  after(all) { const horse = all.filter((u) => u.agents.some((a) => a.mounted && !a.dead)), R = this.runners, mid = [0, 0]; for (const o of R) { mid[0] += o.x / R.length; mid[1] += o.z / R.length; } const foot = all.filter((u) => !horse.includes(u)).sort((p, q) => Math.hypot(p.cx - mid[0], p.cz - mid[1]) - Math.hypot(q.cx - mid[0], q.cz - mid[1])); return [...horse, ...foot.slice(0, horse.length ? 1 : 2)]; }
  /** How many of them he has stopped since his line went. */
  get stopped() { return this.lost ? (this.b.player?.kills || 0) - this.kills0 : 0; }
  loose(u) { if (u.bow) return; u.hunting = true; u.stirred = true; u.order = 'charge'; u.prey = null; for (const a of u.agents) { a.target = null; a.think = b01(a.seed) * 0.4; } }
  /** An order given once the day is won. */
  told(name, units) { if (this.on && !this.over && !this.lost) for (const u of units) if (name === 'charge') this.loose(u); else { u.hunting = false; u.stirred = true; } }
  list() { this.runners = this.b.agents.filter((a) => a.team === this.prey && a.routing && !a.isPlayer && !a.dead && !a.gone && !a.yielded); }
  /** The man this one goes after: near, and not already somebody else's. */
  quarry(a) {
    if (a.minds > this.b.time) return null;
    const p = this.b.player; if (this.lost && p && !p.dead && Math.hypot(p.x - a.x, p.z - a.z) < QUARTER.him && (p === a.target ? this.fray <= QUARTER.drawn : this.fray < QUARTER.drawn && ++this.fray)) return p; // (whoever stands in the road)
    let best = null, bd = 1e9;
    for (const o of this.runners) {
      if (o.dead || o.gone || o.yielded) continue;
      const d = Math.hypot(o.x - a.x, o.z - a.z) + Math.max(0, o.claims - (o === a.target ? 1 : 0)) * 9 + (o.mounted && !a.mounted ? 60 : 0) - (o === a.target ? 4 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  /** `left`: the player has not waited to see. */
  end(left = false) { if (!this.on || this.over) return; this.over = true; this.left = left; for (const u of this.b.units) if (u.hunting) { u.hunting = false; u.stirred = false; } this.b.events.push({ type: 'pursued', n: this.taken[this.prey], lost: this.lost, stopped: this.stopped }); }

  step(dt) {
    const b = this.b;
    if (!b.result || !this.on || this.over) return;
    this.t += dt;
    if ((this.mark -= dt) <= 0) { this.mark = 0.4; this.list(); if (this.lost) this.fray = b.agents.filter((a) => a.target === b.player && a.team === TEAM.GAUL && !a.dead && !(a.minds > b.time)).length; }
    if (this.lost && this.stopped > this.shied) { // the others see it, and there is easier work elsewhere
      this.shied++; const p = b.player; b.agents.filter((a) => a.team === TEAM.GAUL && !a.dead && a.unit.hunting && !(a.minds > b.time)).sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z)).slice(0, QUARTER.shy).forEach((a) => { a.minds = 1e9; a.target = null; });
    }
    if (this.lost) { if (this.t > QUARTER.foot) for (const u of b.units) if (u.hunting && !u.agents.some((a) => a.mounted && !a.dead)) { u.hunting = false; u.order = 'hold'; } if (b.player.dead || !b.units.some((u) => u.hunting && u.alive > 0 && !u.routed)) return this.end(); }
    if (!this.runners.length || this.t > (this.lost ? QUARTER.rear : QUARTER.longest)) this.end();
  }
}
const b01 = (x) => x - Math.floor(x);
