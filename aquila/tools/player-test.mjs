// Headless check that a (crude) scripted player can fight: counts their strikes, blocks and wounds.
import { standardBattle } from '../src/battle/sim.js';
for (let seed = 1; seed <= 3; seed++) {
  const b = standardBattle({ seed }), p = b.player, I = b.input, n = {};
  let t = 0;
  while (!b.result && t < 400 && !p.dead) {
    let best = null, bd = 1e9;
    for (const a of b.agents) if (a.team !== p.team && !a.dead && !a.gone) { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } }
    if (best && bd < 14 * 14) {
      const d = Math.sqrt(bd), yaw = Math.atan2(best.x - p.x, best.z - p.z), phase = (t % 2.4) / 2.4;
      I.aim = yaw; I.mx = d > 1.4 ? Math.sin(yaw) : 0; I.mz = d > 1.4 ? Math.cos(yaw) : 0;
      I.attack = d < 2.2 && phase < 0.3; I.attackDir = ['slash', 'thrust', 'overhead', 'backhand'][Math.floor(t / 2.4) % 4];
      I.block = d < 3 && phase > 0.6; I.blockDir = 'left';
    } else { I.mx = I.mz = 0; I.attack = I.block = false; }
    b.step(1 / 60); t += 1 / 60;
    for (const e of b.events) { if (e.a === p) n['deal:' + e.type] = (n['deal:' + e.type] || 0) + 1; if (e.b === p) n['take:' + e.type] = (n['take:' + e.type] || 0) + 1; if (e.type === 'miss') n.miss = (n.miss || 0) + 1; }
    b.events.length = 0;
  }
  console.log(`seed ${seed}: t=${t.toFixed(0)}s result=${b.result} player ${p.dead ? 'DEAD' : 'hp ' + p.hp.toFixed(0)} kills=${p.kills}`, JSON.stringify(n));
}
