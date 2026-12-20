// Turns two campaign armies into a battle, and a finished battle back into casualties.
import { Battle, TEAM, STATS, ARRAY } from './sim.js';

const MAX_SOLDIERS = 400; // both sides together; larger battles are scaled down proportionally
const RANKS = 4;

/**
 * side = { name, colour, units: [{ type, men, xp, name, look, fury, ref }] }
 * Returns the Battle with .scale (men represented per soldier) and .sides for the HUD.
 */
export function battleFromArmies({ seed = 1, heightAt, timing, mine, theirs, enemyAttacks = true, moraleBonus = [0, 0] }) {
  const b = new Battle({ seed, heightAt, timing });
  const total = [...mine.units, ...theirs.units].reduce((n, u) => n + u.men, 0);
  const scale = Math.max(1, total / MAX_SOLDIERS);
  b.scale = scale;
  b.sides = [mine.name, theirs.name];
  b.colours = [mine.colour, theirs.colour];
  b.enemyDefends = !enemyAttacks;
  b.moraleBonus = moraleBonus;

  const place = (side, team, z0, facing) => {
    const fwd = facing === 0 ? 1 : -1, right = facing === 0 ? 1 : -1; // towards the enemy, and to this side's right
    const group = (g) => side.units.filter((u) => (STATS[u.type].mounted ? 'horse' : STATS[u.type].bow ? 'bows' : 'foot') === g);
    const add = (u, n, cols, x, z, extra, wake) => {
      const unit = b.addUnit({ team, name: u.name, type: u.type, count: n, cols, x: x * right, z, facing, ref: u.ref ?? u, look: u.look, fury: !!u.fury, quality: 1 + 0.1 * (u.xp || 0), ...extra });
      unit.wake = wake;
    };
    /** Draws a row of units up side by side, centred on x = 0. Returns its width. */
    const row = (units, z, size, wake) => {
      const sized = units.map(size), gap = 2.5, span = sized.reduce((s, w) => s + w.w, 0) + gap * Math.max(0, units.length - 1);
      let x = -span / 2;
      units.forEach((u, i) => { const { n, cols, w, extra } = sized[i]; add(u, n, cols, x + w / 2, z, extra, wake(i)); x += w + gap; });
      return span;
    };
    // the foot: up to four units abreast; the rest form a second line
    const foot = group('foot'), lines = [foot.slice(0, 4), foot.slice(4)].filter((l) => l.length);
    let front = 0;
    lines.forEach((line, li) => {
      const span = row(line, z0 - fwd * li * 9, (u) => { const n = Math.max(4, Math.round(u.men / scale)), cols = Math.max(4, Math.min(12, Math.ceil(n / RANKS))); return { n, cols, w: cols * (u.fury ? 1.15 : 0.95), extra: u.fury ? { spacing: 1.15, rankSpacing: 1.35, loose: 0.7 } : {} }; }, (i) => 6 + i * 0.8 + li * 2);
      if (li === 0) front = span;
    });
    // bowmen behind the foot, where they can shoot over it
    row(group('bows'), z0 - fwd * (lines.length * 9 + 3), (u) => { const n = Math.max(4, Math.round(u.men / scale)), cols = Math.min(ARRAY.archer.cols, Math.max(4, Math.ceil(n / 2))); return { n, cols, w: cols * ARRAY.archer.spacing, extra: { spacing: ARRAY.archer.spacing, rankSpacing: ARRAY.archer.rankSpacing, loose: 0.6 } }; }, () => 8);
    // horse on the wings, right first, a little behind the line
    const edge = [front / 2 + 7, front / 2 + 7];
    group('horse').forEach((u, i) => {
      const A = ARRAY[u.type] || ARRAY.cavalry, n = Math.max(3, Math.round(u.men / scale)), cols = Math.min(A.cols, Math.max(3, Math.ceil(n / 2))), w = cols * A.spacing, wing = i % 2;
      add(u, n, cols, (edge[wing] + w / 2) * (wing ? -1 : 1), z0 - fwd * 4, { spacing: A.spacing, rankSpacing: A.rankSpacing, loose: 0.5 }, 8);
      edge[wing] += w + 4;
    });
  };
  place(mine, TEAM.ROME, -26, 0);
  place(theirs, TEAM.GAUL, 54, Math.PI);
  b.addPlayer(0, -22.5, 0);
  return b;
}

/**
 * What is left of each unit once the fighting stops. Returns { won, mine: [{ ref, men }], theirs: [...] }.
 * The side that keeps the field recovers some of its wounded; the beaten side loses stragglers in the pursuit.
 */
export function battleOutcome(b) {
  const won = b.result === 'victory';
  const tally = (team, winner) => b.units.filter((u) => u.team === team).map((u) => {
    const standing = u.agents.filter((a) => !a.dead).length, fallen = u.start - standing;
    const kept = winner ? standing + fallen * 0.3 : standing * (b.withdrawn ? 0.85 : 0.65);
    return { ref: u.ref, men: Math.max(0, Math.round(kept * b.scale)), start: Math.round(u.start * b.scale) };
  });
  return { won, withdrawn: !!b.withdrawn, playerFell: !!b.player?.dead, kills: b.player?.kills || 0, mine: tally(TEAM.ROME, won), theirs: tally(TEAM.GAUL, !won) };
}
