// Turns two campaign armies into a battle, and a finished battle back into casualties.
import { Battle, TEAM, STATS, ARRAY } from './sim.js';
import { BEAST } from './beasts.js';

const MAX_SOLDIERS = 400; // both sides together; larger battles are scaled down proportionally
const RANKS = 4;

/**
 * side = { name, colour, units: [{ type, men, xp, name, look, fury, ref }] }
 * most: how many soldiers the field may hold; abreast: how many units of foot to a line (left out: four, and then all the rest behind them).
 * Returns the Battle with .scale (men represented per soldier) and .sides for the HUD.
 */
export function battleFromArmies({ seed = 1, heightAt, timing, mine, theirs, enemyAttacks = true, moraleBonus = [0, 0], town = null, most = MAX_SOLDIERS, abreast = 0 }) {
  const b = new Battle({ seed, heightAt, timing });
  b.setTown(town);
  const R = b.rampart, home = b.home;
  // Nobody rides at a wall: in a storm the horse of both sides fight on foot.
  const afoot = (u) => { const g = u.look?.bearer; return u.type === 'elephant' ? 'skirmisher' : u.type === 'horsearcher' ? 'archer' : u.type === 'cataphract' ? 'heavy' : g === 'standard_gaul' ? (u.type === 'cavalry' ? 'noble' : 'tribesman') : g === 'standard_civ' ? (u.type === 'cavalry' ? 'heavy' : 'levy') : 'auxiliary'; };
  if (R) for (const side of [mine, theirs]) side.units = side.units.map((u) => (STATS[u.type].mounted ? { ...u, type: afoot(u), ref: u.ref ?? u } : u));
  const total = [...mine.units, ...theirs.units].reduce((n, u) => n + u.men, 0);
  const scale = Math.max(1, total / most);
  b.scale = scale;
  b.sides = [mine.name, theirs.name];
  b.colours = [mine.colour, theirs.colour];
  b.enemyDefends = !enemyAttacks;
  b.moraleBonus = moraleBonus;

  const place = (side, team, z0, facing) => {
    const fwd = facing === 0 ? 1 : -1, right = facing === 0 ? 1 : -1; // towards the enemy, and to this side's right
    const group = (g) => side.units.filter((u) => (STATS[u.type].beast ? 'beasts' : STATS[u.type].mounted ? 'horse' : STATS[u.type].bow ? 'bows' : 'foot') === g);
    const add = (u, n, cols, x, z, extra, wake) => {
      const unit = b.addUnit({ team, name: u.name, type: u.type, count: n, cols, x: x * right, z, facing, ref: u.ref ?? u, look: u.look, fury: !!u.fury, quality: 1 + 0.1 * (u.xp || 0), ...extra });
      unit.wake = wake; unit.baseMorale += 3 * Math.min(2, u.honours || 0) + (u.nerve || 0); if (u.dash) unit.dash = u.dash;
      if (u.leader && team === TEAM.GAUL) b.crown(u.leader, unit);
    };
    /** Draws a row of units up side by side, centred on x = 0. Returns its width. */
    const row = (units, z, size, wake) => {
      const sized = units.map(size), gap = 2.5, span = sized.reduce((s, w) => s + w.w, 0) + gap * Math.max(0, units.length - 1);
      let x = -span / 2;
      units.forEach((u, i) => { const { n, cols, w, extra } = sized[i]; add(u, n, cols, x + w / 2, z, extra, wake(i)); x += w + gap; });
      return span;
    };
    // the foot: up to four units abreast; the rest form a second line
    const every = group('foot'), light = every.filter((u) => STATS[u.type].skirmish), foot = every.filter((u) => !STATS[u.type].skirmish), lines = abreast ? Array.from({ length: Math.ceil(foot.length / abreast) }, (_, i) => foot.slice(i * abreast, (i + 1) * abreast)) : [foot.slice(0, 4), foot.slice(4)].filter((l) => l.length);
    // (deep units want more room between one line and the next)
    const step = abreast ? Math.max(9, ...foot.map((u) => 4 + Math.ceil(u.men / scale / 12) * (u.fury ? 1.35 : 1.15))) : 9;
    let front = 0;
    lines.forEach((line, li) => {
      const span = row(line, z0 - fwd * li * step, (u) => { const n = Math.max(4, Math.round(u.men / scale)), cols = Math.max(4, Math.min(12, Math.ceil(n / RANKS))); return { n, cols, w: cols * (u.fury ? 1.15 : 0.95), extra: u.fury ? { spacing: 1.15, rankSpacing: 1.35, loose: 0.7 } : {} }; }, (i) => 6 + i * 0.8 + li * 2);
      if (li === 0) front = span;
    });
    // light javelinmen out in front, where they can throw and be gone
    row(light, z0 + fwd * 9, (u) => { const A = ARRAY.skirmisher, n = Math.max(4, Math.round(u.men / scale)), cols = Math.min(A.cols, Math.max(4, Math.ceil(n / 2))); return { n, cols, w: cols * A.spacing, extra: { spacing: A.spacing, rankSpacing: A.rankSpacing, loose: 0.5 } }; }, (i) => 6 + i);
    // elephants before the middle of the line, with room between them for frightened men to run through
    row(group('beasts'), z0 + fwd * (light.length ? 17 : 13), (u) => { const A = ARRAY.elephant, n = Math.max(1, Math.round(u.men / scale / BEAST.men)); return { n, cols: Math.min(A.cols, n), w: Math.min(A.cols, n) * A.spacing, extra: { spacing: A.spacing, rankSpacing: A.rankSpacing, loose: 1, each: u.men / n } }; }, () => 6);
    // bowmen behind the foot, where they can shoot over it
    row(group('bows'), z0 - fwd * (lines.length * step + 3), (u) => { const A = ARRAY[u.type], n = Math.max(4, Math.round(u.men / scale)), cols = Math.min(A.cols, Math.max(4, Math.ceil(n / 2))); return { n, cols, w: cols * A.spacing, extra: { spacing: A.spacing, rankSpacing: A.rankSpacing, loose: 0.6 } }; }, () => 8);
    // horse on the wings, right first, a little behind the line
    const edge = [front / 2 + 7, front / 2 + 7];
    group('horse').forEach((u, i) => {
      const A = ARRAY[u.type] || ARRAY.cavalry, n = Math.max(3, Math.round(u.men / scale)), cols = Math.min(A.cols, Math.max(3, Math.ceil(n / 2))), w = cols * A.spacing, wing = i % 2;
      add(u, n, cols, (edge[wing] + w / 2) * (wing ? -1 : 1), z0 - fwd * 4, { spacing: A.spacing, rankSpacing: A.rankSpacing, loose: 0.5 }, 8);
      edge[wing] += w + 4;
    });
  };
  /**
   * A garrison mans its wall: the best foot on the stretches either side of the gate, where the ladders
   * will come; bowmen (or more foot) beyond them; whoever is left drawn up inside, behind the gate.
   */
  const man = (side, team) => {
    const t = town, facing = t.side > 0 ? Math.PI : 0, Z = (d) => t.front + d * t.side;
    const size = (u) => Math.max(4, Math.round(u.men / scale));
    const add = (u, cols, x, d, extra) => {
      const unit = b.addUnit({ team, name: u.name, type: u.type, count: size(u), cols, x, z: Z(d), facing, ref: u.ref ?? u, look: u.look, fury: !!u.fury, quality: 1 + 0.1 * (u.xp || 0), ...extra });
      unit.baseMorale += 3 * Math.min(2, u.honours || 0) + (u.nerve || 0);
      if (u.leader && team === TEAM.GAUL) b.crown(u.leader, unit);
      unit.garrison = true; unit.awake = true; unit.auto = true; // (auto: turns on men who get in without being told; an order from the player ends that)
      return unit;
    };
    const isBow = (u) => !!STATS[u.type].bow, worth = (u) => (STATS[u.type].morale + STATS[u.type].armour * 40) * Math.sqrt(u.men);
    const foot = side.units.filter((u) => !isBow(u)).sort((p, q) => worth(q) - worth(p)), bows = side.units.filter(isBow);
    const onWall = [];
    for (let i = 0; i < R.berths.length; i++) {
      const pick = i < 2 ? foot.shift() || bows.shift() : bows.shift() || (foot.length > 1 ? foot.shift() : null); // keep one unit of foot back if there is one to spare
      if (pick) onWall.push([pick, R.berths[i]]);
    }
    const lip = R.d0 + (R.stone ? 0.75 : 0.4);
    for (const [u, berth] of onWall) {
      const sp = isBow(u) ? 1.05 : u.fury ? 1.05 : 0.95, n = size(u), cols = Math.max(4, Math.min(Math.floor(berth.len / sp), Math.ceil(n / 2)));
      add(u, cols, berth.x, lip + 0.2, { spacing: sp, rankSpacing: 1.15, loose: 0.15 });
    }
    // the reserve, facing the gate from the street
    const rest = [...foot, ...bows];
    let x = -rest.reduce((w, u) => w + Math.min(10, Math.ceil(size(u) / RANKS)) * 0.95 + 2.5, -2.5) / 2;
    for (const u of rest) { const cols = Math.max(4, Math.min(10, Math.ceil(size(u) / RANKS))), w = cols * 0.95; add(u, cols, x + w / 2, R.inside + 7, isBow(u) ? { loose: 0.4 } : {}); x += w + 2.5; }
  };
  if (R && home === TEAM.ROME) {
    // the player holds the wall, on foot, beside the gate; his horse waits in the street
    man(mine, TEAM.ROME);
    place(theirs, TEAM.GAUL, town.front + 84, Math.PI);
    const x = R.berths[0].x - R.berths[0].len / 2 + 2.5;
    b.addPlayer(x, town.front - (R.d0 + (R.stone ? 2.6 : 2.2)), 0, 'centurion', { x: 9, z: town.front - (R.inside + 5) });
  } else if (R) {
    place(mine, TEAM.ROME, town.front - 86, 0);
    man(theirs, TEAM.GAUL);
    b.addPlayer(0, town.front - 82.5, 0);
  } else {
    place(mine, TEAM.ROME, -26, 0);
    place(theirs, TEAM.GAUL, 54, Math.PI);
    b.addPlayer(0, -22.5, 0);
  }
  b.setTown(town); // (again, now that there are men to put on the right side of the wall)
  return b;
}

/** The unit of the player's that did most for its size, if it stood its ground and has something to show for it. */
export function bestUnit(b) {
  if (b.result !== 'victory') return null;
  const rate = (u) => (u.kills || 0) / Math.max(12, u.start), list = b.units.filter((u) => u.team === TEAM.ROME && !u.mates && !u.routed && u.alive > 0 && (u.kills || 0) >= 8);
  return list.sort((p, q) => rate(q) - rate(p))[0] || null;
}

/**
 * What is left of each unit once the fighting stops. Returns { won, mine: [{ ref, men }], theirs: [...] }.
 * The side that keeps the field recovers some of its wounded; the beaten side loses stragglers in the pursuit.
 */
export function battleOutcome(b) {
  const won = b.result === 'victory', seen = b.pursuit.on && !b.pursuit.left; // (whether the chase was fought out, or guessed at)
  const tally = (team, winner) => b.units.filter((u) => u.team === team && !u.mates).map((u) => {
    const standing = u.agents.filter((a) => !a.dead).length, fallen = u.start - standing, taken = winner ? 0 : u.agents.filter((a) => a.yielded).length;
    // the beaten: most of those who got clear find their way home, and more of them if they were chased and still got clear
    // than if nobody has looked (see pursuit.js); a few of those on their knees slip away in the dark
    const kept = winner ? standing + fallen * 0.3 : (standing - taken) * (b.withdrawn ? 0.85 : seen ? (b.pursuit.lost ? 1 : 0.85) : b.pursuit.left ? 0.58 : 0.65) + (seen && !b.pursuit.lost ? 0 : taken * 0.35);
    if (u.beasts) { const left = u.agents.filter((a) => !a.dead && !(a.gone && !winner)).length; return { ref: u.ref, men: Math.round((left * 0.9 + (winner ? 0.1 : 0) * u.start) * u.each), start: Math.round(u.start * u.each) }; } // (one that ran is caught again next day, if its side has the field)
    return { ref: u.ref, men: Math.max(0, Math.round(kept * b.scale)), start: Math.round(u.start * b.scale) };
  });
  // prisoners: those who gave themselves up, and the wounded who could be picked up
  const foes = b.units.filter((u) => u.team === TEAM.GAUL && !u.mates), taken = won ? Math.round(foes.reduce((n, u) => n + u.agents.filter((a) => a.yielded).length + u.agents.filter((a) => a.dead).length * 0.12, 0) * (b.scale || 1)) : 0;
  return { won, taken, slain: b.pursuit.slain, withdrawn: !!b.withdrawn, playerFell: !!b.player?.dead, chiefFell: !!b.chief?.dead, ownChief: !!b.chief?.dead && b.chief.slayer === b.player, duel: b.duel.outcome, fair: b.duel.fair, kills: b.player?.kills || 0, best: bestUnit(b)?.ref?.id ?? null, poles: b.standards.tally(won), mates: Object.fromEntries((b.units.find((u) => u.mates)?.agents || []).map((a) => [a.mate, { kills: a.kills, fell: !!a.dead }])), mine: tally(TEAM.ROME, won), theirs: tally(TEAM.GAUL, !won) };
}
