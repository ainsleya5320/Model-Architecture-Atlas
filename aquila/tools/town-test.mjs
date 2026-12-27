// The towns: that every building stands clear of the others and of the streets, and that a storm fought over the plan of a real
// town comes to an end with nobody caught against a wall or shut up inside a house.
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { planTown, HIGH_STREET } from '../src/battle/townplan.js';
import { outOf } from '../src/battle/houses.js';
let bad = 0; const check = (ok, what) => { if (!ok) { bad++; console.log('FAIL', what); } };
const small = /brazier|stones|javelins|stall|cart|hearth/;

for (const culture of ['roman', 'civilised', 'barbarian']) for (const side of [-1, 1]) for (const inside of [null, 14]) for (let seed = 1; seed <= 12; seed++) {
  const p = planTown({ side, half: 108, depth: 74, culture, walls: inside === null ? 0 : 2, seed, inside }), what = `${culture} ${side} ${inside} seed ${seed}`, homes = p.lots.filter((l) => !small.test(l.kind));
  check(homes.length > 40, `${what}: only ${homes.length} buildings`);
  for (const l of p.lots) { const R = l.r ?? Math.hypot(l.hw, l.hd); check(Number.isFinite(l.x + l.d + l.yaw + R + l.h), `${what}: a ${l.kind} without a place`); check(Math.abs(l.x) < 108 && l.d < 78, `${what}: a ${l.kind} outside the town`); if (!small.test(l.kind)) check(Math.abs(l.x) - (l.r ?? Math.min(l.hw, l.hd)) > HIGH_STREET - 2.2 || l.d > (l.kind === 'hall' ? 18 : 40), `${what}: a ${l.kind} in the way in from the gate`); }
  const as = (l) => ({ x: l.x, z: l.d * side, yaw: l.yaw, hw: l.hw, hd: l.hd, r: l.r });
  for (const a of homes) for (const b of homes) if (a !== b && Math.hypot(a.x - b.x, a.d - b.d) < 14) { const A = as(a), c = Math.cos(A.yaw), s = Math.sin(A.yaw), at = a.r ? [[0, 0], [a.r * 0.8, 0], [-a.r * 0.8, 0], [0, a.r * 0.8], [0, -a.r * 0.8]] : [[0, 0], [a.hw - 0.4, a.hd - 0.4], [a.hw - 0.4, 0.4 - a.hd], [0.4 - a.hw, a.hd - 0.4], [0.4 - a.hw, 0.4 - a.hd]]; for (const [u, v] of at) check(!outOf(as(b), A.x + u * c + v * s, A.z - u * s + v * c, 0), `${what}: a ${a.kind} standing in a ${b.kind}`); }
}
console.log('plans of the towns looked over');

const army = (name, list, look) => ({ name, colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, look })) });
const only = process.argv[2] ? [+process.argv[2]] : [0, 1, 2, 3];
for (const n of only) {
  const [culture, mode, breach] = [['barbarian', 'attack', 0.6], ['roman', 'defend', 0.4], ['civilised', 'attack', 0.2], ['barbarian', 'attack', 0.2]][n], seed = 3 + n, side = mode === 'attack' ? 1 : -1, front = side > 0 ? 60 : -30;
  const rampart = makeRampart({ walls: 1 + (n % 2), gate: 3.6, half: 108, breach, seed }), plan = planTown({ side, half: 108, depth: 74, culture, walls: 2, seed, inside: rampart.inside });
  const houses = plan.lots.map((l) => ({ x: l.x, z: front + side * l.d, y: 0, yaw: l.yaw, hw: l.hw, hd: l.hd, r: l.r, h: l.h }));
  const us = army('Rome', [...Array(mode === 'attack' ? 4 : 3).fill(['legionary', 80]), ['archer', 24], ['cavalry', 16]], { bearer: 'aquilifer' }), them = army('Gauls', [...Array(mode === 'attack' ? 2 : 5).fill(['tribesman', 100]), ['archer', 24]], { bearer: 'standard_gaul' });
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: us, theirs: them, enemyAttacks: mode !== 'attack', moraleBonus: [0, 0], town: { side, front, gate: 3.6, walled: true, rampart, houses } });
  if (mode === 'attack') b.order('charge'); b.player.hp = b.player.maxHp = 1e9;
  const stuck = new Map(); let t = 0, worst = 0, who = null, within = 0;
  while (!b.result && t < 900) {
    b.step(1 / 30); t += 1 / 30; b.events.length = 0;
    if (Math.round(t * 30) % 30 === 0) for (const a of b.agents) {
      if (a.dead || a.gone || a.mounted || a.routing) { stuck.delete(a.id); continue; }
      const near = b.houses.by(a.x, a.z).find((h) => outOf(h, a.x, a.z, 0.6)), want = a.target && !a.target.dead ? Math.hypot(a.target.x - a.x, a.target.z - a.z) : 0, s = stuck.get(a.id);
      if (b.houses.by(a.x, a.z).some((h) => { const o = outOf(h, a.x, a.z, -0.35); return o; })) within++;
      if (!near || want < 3) { stuck.delete(a.id); continue; } // (standing by a house with a man to fight whom he cannot reach)
      if (s && Math.hypot(s.x - a.x, s.z - a.z) < 1) { if (t - s.t > worst) { worst = t - s.t; who = `${a.unit?.name || 'you'} at ${a.x.toFixed(0)},${b.depth(a.z).toFixed(0)}`; } } else stuck.set(a.id, { x: a.x, z: a.z, t });
    }
  }
  check(b.result, `storm ${n} (${culture}, ${mode}) never ended`); check(worst < 25, `storm ${n}: ${who} stood ${worst.toFixed(0)} s against a house with an enemy in his sights`); check(within < 5, `storm ${n}: men were inside houses ${within} times`);
  console.log(`storm ${n}, ${culture}, ${mode}: ${b.result} after ${t.toFixed(0)} s; longest anyone was held up by a house ${worst.toFixed(0)} s${who ? ` (${who})` : ''}`);
}
console.log(bad ? `${bad} faults` : 'towns ok'); process.exit(bad ? 1 : 0);
