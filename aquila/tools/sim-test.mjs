// Headless run of the battle to check pacing and balance. usage: node tools/sim-test.mjs [seeds] [order]
import { standardBattle, TEAM, TUNE } from '../src/battle/sim.js';
for (const kv of (process.argv[4] || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); TUNE[k] = +v; }
const seeds = +(process.argv[2] || 3), order = process.argv[3] || 'hold';
const plain = !!process.env.PLAIN, horse = process.env.HORSE, bows = process.env.BOWS; // PLAIN=1: foot only; HORSE/BOWS=<order> for those arms
for (let s = 1; s <= seeds; s++) {
  const b = standardBattle({ seed: s, plain });
  b.order(order);
  const horseAt = +(process.env.HORSE_AT || 0); let sent = false;
  if (horse && !horseAt) b.order(horse, null, 'horse');
  if (bows) b.order(bows, null, 'bows');
  b.player.hp = b.player.maxHp = 1e9; // a bystander: stands still, never attacks
  let t = 0, log = [], causes = [{}, {}];
  const t0 = Date.now();
  while (!b.result && t < 900) {
    b.step(1 / 30); t += 1 / 30;
    if (horse && horseAt && !sent && t >= horseAt) { sent = true; b.order(horse, null, 'horse'); }
    if (process.env.PEEK && Math.abs(t - +process.env.PEEK) < 1 / 60) console.log(b.units.map((u) => `${u.name}: ${u.alive} ${u.order}${u.routed ? ' routed' : ''} at ${u.cx.toFixed(0)},${u.cz.toFixed(0)} m${u.morale.toFixed(0)} ${u.cav ? u.cav.phase : ''}`).join('\n'));
    for (const e of b.events) { if (e.type === 'death') { const c = causes[e.b.team]; c[e.cause] = (c[e.cause] || 0) + 1; } if (['rout', 'rallied', 'clash', 'charge', 'cavcharge', 'standard'].includes(e.type)) log.push(`${t.toFixed(0)}s ${e.type}${e.unit ? ' ' + e.unit.name : ''}`); }
    b.events.length = 0;
    if (Number.isNaN(b.agents[5].x)) { console.log('NaN at', t); break; }
  }
  const r = b.count(TEAM.ROME), g = b.count(TEAM.GAUL);
  const dead = (team) => b.agents.filter((a) => a.team === team && a.dead).length;
  const tally = (team) => b.units.filter((u) => u.team === team).map((u) => `${u.type.slice(0, 3)} ${u.start - u.agents.filter((a) => !a.dead).length}/${u.start}${u.routed ? 'r' : ''}`).join(' ');
  const shot = (team) => b.agents.filter((a) => a.team === team && a.st.bow).reduce((n, a) => n + 24 - a.arrows, 0);
  console.log(`seed ${s} [${order}]: ${b.result || 'unfinished'} at ${t.toFixed(0)}s  Rome dead ${dead(0)}  Gaul dead ${dead(1)}  (${Date.now() - t0} ms)\n   Rome: ${tally(0)}  arrows ${shot(0)}  lost to ${JSON.stringify(causes[0])}\n   Gaul: ${tally(1)}  arrows ${shot(1)}  lost to ${JSON.stringify(causes[1])}`);
  if (process.env.LOG) console.log('   ' + log.join(' | '));
}
