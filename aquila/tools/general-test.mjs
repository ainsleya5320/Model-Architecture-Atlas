// How battles go against the enemy's general, headless. The player's side is simply told `order` and left to it; he stands by.
// Usage: npm run general -- [seeds] [order] [plan|any|none] [defends]     LEVEL=0|1|2 is the difficulty; LOG=1 prints what the general did
import { standardBattle, TEAM } from '../src/battle/sim.js';
const [seeds = 6, order = 'hold', want = 'any', stance = ''] = process.argv.slice(2);
let won = 0, rome = 0, gaul = 0, time = 0, bad = 0; const plans = {};
for (let s = 1; s <= +seeds; s++) {
  const b = standardBattle({ seed: s }); b.enemyDefends = stance === 'defends'; b.order(order);
  
  if (want !== 'none') { b.setLevel(+(process.env.LEVEL || 1)); if (want !== 'any') { b.step(1 / 30); b.general.choose(); for (let i = 0; i < 400 && b.general.plan !== want; i++) { b.general.plan = null; b.general.choose(); } } }
  b.player.hp = b.player.maxHp = 1e9;
  let t = 0; const log = [];
  while (!b.result && t < 600) {
    b.step(1 / 30); t += 1 / 30; if (b.melee && !b.player.dead) { b.player.x = 0; b.player.z = -58; if (b.units.some((u) => u.team === TEAM.ROME && u.group === 'foot' && u.routed)) b.kill(b.player, b.agents[b.agents.length - 1], 'front'); } // (he keeps out of the way, and falls when the line goes)
    if (process.env.LOG) for (const e of b.events) if (['flanking', 'reserve', 'rout', 'charge', 'cavcharge', 'clash'].includes(e.type)) log.push(`${t.toFixed(0)}s ${e.type}${e.side ? ' ' + e.side : ''} ${e.unit ? (e.unit.team ? 'G ' : 'R ') + e.unit.name : ''}${e.target ? '>' + e.target.name : ''}`);
    if (process.env.PEEK && t % +process.env.PEEK < 1 / 30) log.push(`\n   ${t.toFixed(0)}s ` + b.units.filter((u) => u.alive && !u.routed).map((u) => `${u.name.split(' ')[0]}:${u.order}@${u.cx.toFixed(0)},${u.cz.toFixed(0)}`).join(' ') + '\n  ');
    b.events.length = 0;
  }
  if (!b.result || b.agents.some((a) => Number.isNaN(a.x))) { bad++; console.log(`seed ${s} unfinished: ` + b.units.filter((u) => u.alive && !u.routed).map((u) => `${u.name} ${u.order} ${u.cx.toFixed(0)},${u.cz.toFixed(0)}`).join('; ')); }
  const dead = (team) => b.agents.filter((a) => a.team === team && a.dead).length, w = b.result === 'victory'; won += w; rome += dead(0); gaul += dead(1); time += t;
  const p = plans[b.general?.plan || 'none'] ||= [0, 0]; p[0]++; p[1] += w;
  if (process.env.LOG) console.log(`seed ${s} ${b.general?.plan}: ${b.result} ${t.toFixed(0)}s ${dead(0)}/${dead(1)}  ${log.join(' | ')}`);
}
console.log(`${order.padEnd(8)} ${want.padEnd(9)} ${stance}  Rome won ${won}/${seeds}  dead ${(rome / seeds).toFixed(0)} against ${(gaul / seeds).toFixed(0)}  ${(time / seeds).toFixed(0)} s  ${JSON.stringify(plans)}${bad ? `  ${bad} UNFINISHED` : ''}`);
