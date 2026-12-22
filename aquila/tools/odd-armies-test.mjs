// The enemy general with armies of every odd shape, attacking and defending: every battle must end, and nobody may stand idle.
// usage: npm run odd-armies -- [part 0-3]   (a part is a quarter of the battles)
import { battleFromArmies } from '../src/battle/scenario.js';
const part = process.argv[2];
const MEN = { tribesman: 46, noble: 36, archer: 24, cavalry: 16, lighthorse: 16, levy: 44, heavy: 40, legionary: 40 };
const army = (s) => ({ name: 'x', colour: '#888', units: s.split(' ').map((t, i) => ({ type: t, men: MEN[t], xp: 0, name: `${t} ${i}`, fury: t === 'tribesman' })) });
const H = 'cavalry', L = 'lighthorse', B = 'archer', T = 'tribesman', V = 'heavy', N = 'noble';
const FOES = [[H, H, H], [B, B, B], [T], [H], [B], [T, B], [T, T, T, T, T, T, H, H], [V, V, V, L, L, B, B, B], [N, H, B], [T, T, T, T, T, T, T, T], [L, L, T], [V, V, B, B]].map((a) => a.join(' '));
const MINE = ['legionary legionary legionary archer cavalry', 'legionary', 'cavalry cavalry archer', 'archer archer'];
let bad = 0, n = 0; const plans = {}; let k = 0;
for (const foe of FOES) for (const mine of MINE) for (const attacks of [true, false]) {
  if (part !== undefined && k++ % 4 !== +part) continue;
  const b = battleFromArmies({ seed: 7 + n, mine: army(mine), theirs: army(foe), enemyAttacks: attacks }); b.setTown(null); b.setLevel(1); b.order(attacks ? 'hold' : 'charge'); n++;
  let t = 0; while (!b.result && t < 420) { b.step(1 / 30); t += 1 / 30; b.events.length = 0; }
  const p = b.general.plan, lost = b.agents.some((a) => Number.isNaN(a.x)); (plans[p] ||= []).push(Math.round(t));
  if (!b.result || lost) { bad++; console.log(`BAD ${foe} against ${mine}, ${attacks ? 'attacking' : 'defending'} (${p}): ${lost ? 'NaN' : 'never ended'} · ` + b.units.filter((u) => u.alive && !u.routed).map((u) => `${u.team ? 'E' : 'R'} ${u.name} ${u.order} ${u.alive} @${u.cx.toFixed(0)},${u.cz.toFixed(0)}`).join('; ')); }
  else if (t > 300) console.log(`slow ${t.toFixed(0)} s: ${foe} against ${mine}, ${attacks ? 'attacking' : 'defending'} (${p})`);
}
console.log(`${n} battles, ${bad} bad; seconds by plan: ${Object.entries(plans).map(([p, l]) => `${p} ${Math.min(...l)}–${Math.max(...l)} (${l.length})`).join(', ')}`); process.exit(bad ? 1 : 0);
