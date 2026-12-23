// What the player can put his own hands to in a storm: pushes an engine with every unit on hold, carries a ladder up, climbs it.
import { battleFromArmies } from '../src/battle/scenario.js';
import { TUNE } from '../src/battle/sim.js';
import { makeRampart } from '../src/battle/rampart.js';

TUNE.shove = 1e9; // (the garrison keeps its hands off the ladders: that is tested elsewhere)
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const army = (name, list) => ({ name, colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: type + i })) });
function storm(walls, side, works, seed = 1, defenders = [['tribesman', 40]]) {
  const town = { side, front: side > 0 ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, works: { ram: 0, tower: 0, mine: 0, ...works }, defences: null, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [['legionary', 60], ['legionary', 60]]), theirs: army('Gauls', defenders), enemyAttacks: false, moraleBonus: [0, 0], town });
  b.order('hold'); const p = b.player; if (p.mounted) { p.mounted = false; p.r = 0.4; } p.saddling = 0; p.mountWait = 0; p.hp = p.maxHp = 1e9; if (p.horse) { p.horse.x = p.x + 60 > 130 ? p.x - 60 : p.x + 60; }
  return { b, p, R: town.rampart, Z: (d) => town.front + side * d };
}
const run = (b, secs, until, each) => { let t = 0; while (t < secs && !until?.()) { each?.(); b.step(1 / 30); b.events.length = 0; t += 1 / 30; } return t; };
for (const walls of [1, 2]) {
  const side = 1, at = walls === 1 ? 'palisade' : 'stone'; // (a player who storms always has the town in front of him, to the north)
  for (const kind of walls === 2 ? ['ram', 'tower'] : ['ram']) {
    const { b, p, R, Z } = storm(walls, side, { [kind]: 1 }), E = R.engines[0];
    run(b, 6); check(E.d === -46 && E.hands === 0, `${at}: on hold the ${kind} stands still`);
    p.x = E.x + 0.4; p.z = Z(E.d - E.hl - 1.4); run(b, 0.2);
    check(b.taskBy(p)?.E === E, `${at}: E is offered at the ${kind}`);
    b.input.mount = true; run(b, 3, () => p.station); check(p.station, `${at}: he takes his place`);
    const from = E.d; run(b, 3); check(E.d > from, `${at}: and moves it`);
    run(b, 90, () => E.at); check(E.at, `${at}: the ${kind} reaches the wall with every unit on hold (${E.hands} hands)`);
    check(b.units.filter((u) => u.team === 0).every((u) => u.order !== 'advance' && u.order !== 'charge'), `${at}: nobody's orders were changed`);
    if (kind === 'ram') { run(b, 90, () => R.gaps[0].open); check(R.gaps[0].open, `${at}: and breaks the gate`); } else { run(b, 5, () => E.done); check(E.done, `${at}: and drops its bridge`); }
    run(b, 0.5); check(!p.work && !p.station, `${at}: which leaves him free`);
    if (kind === 'tower') { p.x = E.x; p.z = Z(E.d - E.hl - 1.5); run(b, 0.3); check(b.taskBy(p)?.climb != null, `${at}: E is offered at its back`); b.input.mount = true; run(b, 40, () => p.in); check(p.in, `${at}: and takes him up onto the wall`); }
  }
  {
    const { b, p, R, Z } = storm(walls, side, { ram: 1 }), E = R.engines[0]; run(b, 2);
    p.x = 0; p.z = Z(E.d - 4.5); run(b, 0.2); b.input.mount = true; run(b, 12); b.input.mount = true; run(b, 5); const d = E.d; run(b, 3);
    check(!p.work && E.d - d < 0.2, `${at}: he lets go, and it stops`);
    b.input.mount = true; run(b, 2); b.input.mz = -side; run(b, 0.3); b.input.mz = 0; check(!p.work, `${at}: a step back lets go too`);
  }
  {
    const { b, p, R, Z } = storm(walls, side, {}); run(b, 2);
    const i = R.lanes.findIndex((l) => l.placed), l = R.lanes[i]; p.x = l.fx + 0.8; p.z = l.fz - side * 0.5; run(b, 0.1);
    check(b.taskBy(p)?.bear != null, `${at}: E is offered at a ladder`);
    b.input.mount = true; run(b, 0.1); const m = R.lanes[p.work?.bear]; check(!!m && m.b0 === p, `${at}: he takes its head`);
    run(b, 90, () => m?.up); check(m?.up, `${at}: it goes up`); run(b, 2); check(!p.work && p.bear == null, `${at}: which leaves him free`);
    check(b.taskBy(p)?.climb != null, `${at}: E is offered to climb`); b.input.mount = true; run(b, 40, () => p.in); check(p.in && !p.dead, `${at}: and he gets over the wall`); run(b, 1); check(!p.work, `${at}: free again`);
  }
}
{ // killed at it, nothing is left holding on to him
  const { b, p, R, Z } = storm(2, 1, { ram: 1 }), E = R.engines[0]; run(b, 2); p.x = 0; p.z = Z(E.d - 4.5); run(b, 0.2); b.input.mount = true; run(b, 6); b.kill(p, null, 'front'); run(b, 4); check(!E.mate && !p.work, 'killed at the ram, he lets go');
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
