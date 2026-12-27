// What two armies do while they are still looking at each other: weapons beaten on shields, all together, and insults. Only to be
// seen and heard; nothing here touches the rules. The tribes do it at any distance, and at length; a cohort once, when it is close.
import { TEAM } from '../battle/sim.js';

const BEAT = 0.62; // seconds from one blow on the shields to the next (as in the clip: see soldier/labour.js)
export const CHEER = 0, BEATING = 1, JEER = 2;

export class Bluster {
  constructor() { this.clear(); }
  clear() { this.due = new Map(); this.loud = []; }
  /** Calls start(unit, how, seconds, share of the men) when a unit begins, and beat(unit, strength) at every blow. */
  tick(battle, { start, beat }) {
    const t = battle.time; if (battle.result || battle.duel.phase) return;
    for (const u of battle.units) {
      if (u.bow || u.mounted || u.routed || u.wavering || u.engaged || u.alive < 8 || u.mates || u.order === 'charge') continue;
      const wild = u.team === TEAM.GAUL && u.type !== 'legionary', d = u.enemyDist ?? 1e9; let due = this.due.get(u.id);
      if (due === undefined) { this.due.set(u.id, due = t + 1.5 + ((u.id * 7.31) % 1) * 7); }
      if (t < due || d < 16 || d > (wild ? 170 : 62)) continue;
      const how = wild ? (((u.id + Math.floor(t)) * 0.618) % 1 < 0.6 ? BEATING : JEER) : BEATING, secs = how === BEATING ? BEAT * (wild ? 8 : 5) : 3.4;
      this.due.set(u.id, t + secs + (wild ? 5 + ((u.id * 3.7 + t) % 1) * 7 : 30)); start(u, how, secs, how === BEATING ? 0.86 : 0.42);
      if (how === BEATING) this.loud.push({ u, until: t + secs, at: Math.ceil(t / BEAT) * BEAT });
    }
    this.loud = this.loud.filter((l) => { while (t >= l.at) { if (t - l.at < 0.2) beat(l.u, Math.min(1, l.u.alive / 45)); l.at += BEAT; } return t < l.until && !l.u.engaged; });
  }
}
