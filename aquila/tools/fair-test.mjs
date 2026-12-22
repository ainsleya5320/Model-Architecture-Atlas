// Is a fair fight fair? Rome against armies of the same campaign strength (men times UNITS[].power), one of tribesmen and one
// of heavier foot, at a difficulty level. Rome is told `order` and left to it; the player stands idle, so he can only improve on this.
// Usage: npm run fair -- [battles of each] [order] [level] [attack|defend] [odds] [first seed]
import { battleFromArmies } from '../src/battle/scenario.js';
import { UNITS } from '../src/campaign/data.js';
const [n = 6, order = 'charge', level = 1, stance = 'attack', odds = 1, first = 1] = process.argv.slice(2);
const FULL = { legionary: 40, archer: 24, cavalry: 16, tribesman: 46, noble: 36, heavy: 40, levy: 44 };
const ROME = ['legionary', 'legionary', 'legionary', 'archer', 'cavalry'];
const FOES = { tribes: ['tribesman', 'tribesman', 'tribesman', 'noble', 'archer', 'cavalry'], heavies: ['heavy', 'heavy', 'levy', 'levy', 'archer', 'cavalry'] };
const power = (type) => (UNITS[type] || Object.values(UNITS).find((u) => u.type === type)).power, strength = (list) => list.reduce((s, t) => s + FULL[t] * power(t), 0);
const army = (list, k) => ({ name: 'x', colour: '#888', units: list.map((type, i) => ({ type, men: Math.round(FULL[type] * k), xp: 0, name: type + i, fury: type === 'tribesman' })) });
const out = []; let all = 0, unfinished = 0;
for (const [name, list] of Object.entries(FOES)) {
  let won = 0, secs = 0; const dead = [0, 0];
  for (let s = 0; s < +n; s++) {
    const b = battleFromArmies({ seed: +first + s, mine: army(ROME, 1), theirs: army(list, strength(ROME) / strength(list) / +odds), enemyAttacks: stance === 'defend' });
    b.setTown(null); b.setLevel(+level); b.order(order);
    let t = 0; while (!b.result && t < 420) { b.step(1 / 30); t += 1 / 30; b.events.length = 0; }
    won += b.result === 'victory'; unfinished += !b.result; secs += t; for (const a of b.agents) if (a.dead) dead[a.team]++;
  }
  all += won; out.push(`${name} ${won}/${n}, ${(secs / n).toFixed(0)} s, dead ${(dead[0] / n).toFixed(0)}/${(dead[1] / n).toFixed(0)}`);
}
console.log(`${['easy', 'normal', 'hard'][+level].padEnd(6)} ${stance} ${order.padEnd(7)} odds ${odds}: Rome won ${all} of ${2 * n}  (${out.join('; ')})${unfinished ? `  ${unfinished} UNFINISHED` : ''}`);
process.exit(unfinished ? 1 : 0);
