// Headless run of the battle to check pacing and balance. usage: node tools/sim-test.mjs [seeds] [order]
import { standardBattle, TEAM, TUNE } from '../src/battle/sim.js';
for (const kv of (process.argv[4] || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); TUNE[k] = +v; }
const seeds = +(process.argv[2] || 3), order = process.argv[3] || 'hold';
for (let s = 1; s <= seeds; s++) {
  const b = standardBattle({ seed: s });
  b.order(order);
  b.player.hp = b.player.maxHp = 1e9; // a bystander: stands still, never attacks
  let t = 0, log = [];
  const t0 = Date.now();
  while (!b.result && t < 900) {
    b.step(1 / 30); t += 1 / 30;
    for (const e of b.events) { if (['rout', 'rallied', 'clash', 'charge'].includes(e.type)) log.push(`${t.toFixed(0)}s ${e.type}${e.unit ? ' ' + e.unit.name : ''}`); }
    b.events.length = 0;
    if (Number.isNaN(b.agents[5].x)) { console.log('NaN at', t); break; }
  }
  const r = b.count(TEAM.ROME), g = b.count(TEAM.GAUL);
  const dead = (team) => b.agents.filter((a) => a.team === team && a.dead).length;
  console.log(`seed ${s} [${order}]: ${b.result || 'unfinished'} at ${t.toFixed(0)}s  Rome dead ${dead(0)}/121  Gaul dead ${dead(1)}/168  (${Date.now() - t0} ms)`);
  if (process.env.LOG) console.log('   ' + log.join(' | '));
}
