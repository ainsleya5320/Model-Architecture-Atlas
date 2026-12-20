// Turns two campaign armies into a battle, and a finished battle back into casualties.
import { Battle, TEAM } from './sim.js';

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
    // up to four units abreast; the rest form a second line
    const lines = [side.units.slice(0, 4), side.units.slice(4)];
    lines.forEach((line, li) => {
      const widths = line.map((u) => { const n = Math.max(4, Math.round(u.men / scale)); const cols = Math.max(4, Math.min(12, Math.ceil(n / RANKS))); return { n, cols, w: cols * (u.fury ? 1.15 : 0.95) }; });
      const gap = 2.5, span = widths.reduce((s, w) => s + w.w, 0) + gap * (line.length - 1);
      let x = -span / 2;
      line.forEach((u, i) => {
        const { n, cols, w } = widths[i];
        const cx = (x + w / 2) * (facing === 0 ? 1 : -1), z = z0 + (facing === 0 ? -1 : 1) * li * 9;
        const unit = b.addUnit({
          team, name: u.name, type: u.type, count: n, cols, x: cx, z, facing, ref: u.ref ?? u, look: u.look, fury: !!u.fury,
          quality: 1 + 0.1 * (u.xp || 0),
          ...(u.fury ? { spacing: 1.15, rankSpacing: 1.35, loose: 0.7 } : {}),
        });
        unit.wake = 6 + i * 0.8 + li * 2;
        x += w + gap;
      });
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
