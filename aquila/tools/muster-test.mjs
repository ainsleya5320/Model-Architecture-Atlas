// The quick battle page's orders: that what is asked for is what turns up, that nothing impossible can be asked for, and that sieges made
// to order are fought to an end. Usage: node tools/muster-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { FOES, KINDS, LEAST, MOST, WORKS, GUARDS, muster, odds, settle } from '../src/battle/muster.js';
let bad = 0; const check = (ok, what) => { if (!ok) { console.log('FAIL', what); bad++; } }, sum = (s) => s.units.reduce((n, u) => n + u.men, 0);

for (const kind in KINDS) for (const foe of FOES) for (const foes of [40, 70, 160, 300, 540, 760]) for (const men of [40, 120, 300]) {
  if (foes + men > MOST.desk) continue;
  const c = settle({ kind, foe, foes, men }), m = muster(c), say = `${kind} ${foe} ${foes} ${men}`;
  check(c.foes === foes && c.men === men, `${say}: numbers changed to ${c.foes}, ${c.men}`);
  check(sum(m.theirs) === foes && sum(m.mine) === men, `${say}: ${sum(m.theirs)} and ${sum(m.mine)} turned up`);
  check(m.theirs.units.every((u) => u.men >= 8 && u.men <= 130) && m.theirs.units.length <= 18 && m.mine.units.length <= 14, `${say}: units of ${m.theirs.units.map((u) => u.men)}`);
  check(new Set(m.mine.units.map((u) => u.name)).size === m.mine.units.length, `${say}: two units of one name`);
  check(!!m.town === KINDS[kind].walls && odds(c).length > 10, `${say}: town or words missing`);
}
{ const c = settle({ foes: 5000, men: 5000 }, MOST.phone); check(c.foes + c.men <= MOST.phone && c.men >= LEAST.men, 'too many on a phone'); }
{ const c = settle({ foes: -3, men: 'x', walls: 9, works: 'elephants', guards: null, kind: 'sea', foe: 0 }); check(c.foes >= LEAST.foes && c.men >= LEAST.men && WORKS[c.works] && GUARDS[c.guards] && KINDS[c.kind] && FOES.includes(c.foe), 'nonsense let through'); }
check(settle({ walls: 1, works: 'tower' }).works === 'ram', 'a tower against a palisade'); check(settle({ works: 'ladders', guards: 'pots' }).guards === 'none', 'pots and nothing to throw them at');
console.log('orders looked over');

for (const [kind, foes, men, works, walls, foe] of [['hold', 300, 160, 'ram', 2, 1], ['hold', 160, 80, 'breach', 1, 2], ['storm', 120, 240, 'tower', 2, 3]]) {
  const c = settle({ kind, foes, men, works, walls, foe }), m = muster(c), side = m.attack ? 1 : -1;
  const town = { side, front: side > 0 ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls: c.walls, gate: 3.6, half: 108, ...m.storm, seed: 2 }) };
  const b = battleFromArmies({ seed: 2, heightAt: () => 0, mine: m.mine, theirs: m.theirs, enemyAttacks: !m.attack, moraleBonus: m.moraleBonus, town, most: MOST.desk, abreast: 5 });
  check(b.scale === 1 && b.agents.length === foes + men + 1, `${kind}: ${b.agents.length} on the field of ${foes + men}`);
  if (m.attack) b.order('charge'); b.player.hp = b.player.maxHp = 1e9; // (he looks on)
  let t = 0; for (; !b.result && t < 600; t += 1 / 30) { b.step(1 / 30); b.events.length = 0; }
  check(b.result, `${kind} ${foes} against ${men} never ended`); console.log(`${kind}, ${foes} of them and ${men} of us, ${works}: ${b.result} after ${t.toFixed(0)} s`);
}
console.log(bad ? `${bad} faults` : 'muster ok'); process.exit(bad ? 1 : 0);
