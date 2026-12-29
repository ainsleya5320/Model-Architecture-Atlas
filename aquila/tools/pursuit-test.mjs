// Surrender, and the chase after a battle is won (src/battle/pursuit.js). Usage: npm run pursuit
import { battleFromArmies, battleOutcome } from '../src/battle/scenario.js';
const FULL = { legionary: 40, archer: 24, cavalry: 16, tribesman: 46, noble: 36 };
const army = (list, k = 1) => ({ name: 'x', colour: '#888', units: list.map((type, i) => ({ type, men: Math.round(FULL[type] * k), xp: 0, name: type + i, fury: type === 'tribesman' })) });
let bad = 0; const check = (ok, what, say = '') => { console.log(`${ok ? 'ok ' : 'BAD'} ${what}${say !== '' ? `: ${say}` : ''}`); if (!ok) bad++; };
const DT = 1 / 30, SEEDS = [1, 2, 3, 4], mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);

/** A battle fought until it is won. `watch` is told of every event after it has. */
function won(seed) {
  const b = battleFromArmies({ seed, mine: army(['legionary', 'legionary', 'legionary', 'archer', 'cavalry']), theirs: army(['tribesman', 'tribesman', 'tribesman', 'noble', 'archer', 'cavalry'], 0.8) });
  b.setTown(null); b.setLevel(1); b.order('charge'); b.player.hp = b.player.maxHp = 1e9; b.hurtKneeling = 0;
  for (let t = 0; !b.result && t < 300; t += DT) step(b);
  return b;
}
function step(b) { const was = b.agents.filter((a) => a.yielded).map((a) => [a, a.hp, a.x, a.z]); b.step(DT); for (const [a, hp, x, z] of was) if (a.hp < hp || a.dead || Math.hypot(a.x - x, a.z - z) > 0.01) b.hurtKneeling++; const e = b.events.slice(); b.events.length = 0; return e; }
/** The chase, with everybody sent (`charge`), called back (`hold`), or as it falls out. */
function chase(b, order) { if (order) b.order(order); let t = 0; for (; b.pursuit.on && !b.pursuit.over && t < 90; t += DT) step(b); return t; }

const runs = {}; for (const how of ['hold', 'charge']) { runs[how] = SEEDS.map((s) => { const b = won(s), at = b.pursuit.taken[1], ok = b.result === 'victory' && b.pursuit.on, t = chase(b, how); return { b, at, ok, t, out: battleOutcome(b) }; }); }
const A = runs.charge, H = runs.hold, taken = (r) => r.out.taken, back = (r) => r.out.theirs.reduce((n, u) => n + u.men, 0);
check(A.every((r) => r.ok) && H.every((r) => r.ok), 'a battle won in the open is followed by a chase');
check(A.concat(H).every((r) => r.b.pursuit.over && r.t < 52), 'which ends by itself', `${mean(A.map((r) => r.t)).toFixed(0)} s chasing, ${mean(H.map((r) => r.t)).toFixed(0)} s watching`);
check(mean(A.map(taken)) > mean(H.map(taken)) * 1.6, 'men sent after them bring back prisoners', `${mean(A.map(taken)).toFixed(0)} against ${mean(H.map(taken)).toFixed(0)}`);
check(mean(A.map(back)) < mean(H.map(back)), 'and fewer of the enemy get home', `${mean(A.map(back)).toFixed(0)} against ${mean(H.map(back)).toFixed(0)}`);
check(A.concat(H).every((r) => r.b.hurtKneeling === 0), 'nobody but the player touches a man on his knees, and he stays where he is');
check(A.concat(H).every((r) => { const n = r.b.agents.filter((a) => a.team === 1).length; return r.out.taken + back(r) <= n; }), 'nobody is both a prisoner and gone home');

{ // recalled in the middle of it
  const b = won(1); b.order('charge'); for (let i = 0; i < 60; i++) step(b); const n = b.units.filter((u) => u.hunting).length; b.order('hold');
  check(n > 0 && !b.units.some((u) => u.hunting), 'they come back when they are told to', `${n} units`);
  for (let i = 0; i < 150; i++) step(b); check(b.units.filter((u) => u.team === 0 && !u.mounted && !u.routed && !u.mates).every((u) => u.agents.filter((a) => !a.dead && a.target).length === 0), 'and leave the runners alone');
  b.pursuit.end(); check(b.pursuit.over, 'the day can be ended early');
}
{ // the player kills a man on his knees
  const b = won(2); chase(b, 'charge'); const a = b.agents.find((o) => o.team === 1 && o.yielded && !o.gone), p = b.player, n = b.pursuit.taken[1]; const trust = b.pursuit.trust;
  if (p.mounted) { b.input.mount = true; for (let i = 0; i < 90; i++) step(b); }
  for (let k = 0; k < 6 && !a.dead; k++) { p.x = a.x + Math.sin(a.yaw) * 1.1; p.z = a.z + Math.cos(a.yaw) * 1.1; const yaw = Math.atan2(a.x - p.x, a.z - p.z); p.yaw = yaw; Object.assign(b.input, { aim: yaw, attack: true, attackDir: 'thrust' }); for (let i = 0; i < 25; i++) { step(b); } b.input.attack = false; for (let i = 0; i < 40; i++) step(b); }
  check(a.dead && b.pursuit.slain >= 1 && b.pursuit.taken[1] < n, 'the player can kill him, and he is no longer a prisoner', `slain ${b.pursuit.slain}`);
  check(b.pursuit.trust < trust && battleOutcome(b).slain === b.pursuit.slain, 'and the rest are slower to kneel');
}
{ // behind a wall there is no chase
  const b = won(3); b.rampart = {}; b.pursuit.on = false; b.pursuit.begin(); check(!b.pursuit.on, 'nobody chases anybody from a wall'); }
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
