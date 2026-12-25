// Does the lie of the land matter as it should? The rules of ground.js one at a time, then whole battles on the kinds of field where it counts.
// Usage: npm run ground -- [battles of each] [kinds,of,ground] [1 enemy defends | -1 player defends] [charge|advance|round]
import { Battle, TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { F, TERRAINS, groundShape, layGround, waterOver } from '../src/world/shape.js';
const N = +(process.argv[2] || 3), KINDS = (process.argv[3] || 'flat,ridge,stream').split(','), SIDES = process.argv[4] ? [+process.argv[4]] : [1, -1]; let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const rng = (s) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
/** The shape of the field on a grid a metre apart: working it out afresh for every footstep takes for ever. */
const W = 361, grid = new Float32Array(W * W), survey = () => { for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) grid[j * W + i] = groundShape(i - 180, j - 180); };
const heightAt = (x, z) => { const a = Math.max(0, Math.min(W - 1.001, x + 180)), c = Math.max(0, Math.min(W - 1.001, z + 180)), i = a | 0, j = c | 0, u = a - i, v = c - j, o = j * W + i; return (grid[o] * (1 - u) + grid[o + 1] * u) * (1 - v) + (grid[o + W] * (1 - u) + grid[o + W + 1] * u) * v; };
const lay = (terrain, seed, defender) => { layGround({ terrain, seed, defender }, rng(seed * 7919 + 17)); return F.stream ? { depth: (x, z) => waterOver(x, z, groundShape(x, z)) } : null; };

{ // one slope, rising towards +z
  const b = new Battle({ seed: 1, heightAt: (x, z) => z * 0.15 }); b.setGround(null); const G = b.ground;
  check(Math.abs(G.rise(0, 0, 0, 1) - 0.15) < 0.01, 'the slope is measured right');
  const up = G.pace(0, 0, 0, 1, 4, false), down = G.pace(0, 0, 0, -1, 4, false), across = G.pace(0, 0, 1, 0, 4, false);
  check(up < 3.4 && down > 4 && down < 4.4 && Math.abs(across - 4) < 0.05, `running at 4: ${up.toFixed(2)} up, ${across.toFixed(2)} across, ${down.toFixed(2)} down`);
  check(G.above({ x: 0, z: 1.5 }, { x: 0, z: 0 }) > 0.7 && G.above({ x: 0, z: 0 }, { x: 0, z: 1.5 }) < -0.7, 'the man above has the better of it');
  check(G.reach({ x: 0, z: 40 }, 0, 0, true) > 5 && G.reach({ x: 0, z: 0 }, 0, 40, true) < -5, 'bows carry further from above');
}
{ const b = new Battle({ seed: 1 }); b.setGround(null); const G = b.ground; check(G.pace(0, 0, 0, 1, 4, false) === 4 && G.above({ x: 0, z: 1 }, { x: 0, z: 0 }) === 0 && G.heart({}) === 0, 'level ground changes nothing'); }
for (const d of [1, -1]) for (let s = 1; s <= 12; s++) {
  const w = lay('stream', s, d); let deep = 0, dry = 0, ford = 9; const x0 = [-70, 70];
  for (let x = x0[0]; x <= x0[1]; x += 2) { let m = 0; for (let z = -80; z <= 80; z += 0.5) m = Math.max(m, w.depth(x, z)); deep = Math.max(deep, m); ford = Math.min(ford, m); if (m < 0.1) dry++; }
  let wet = 0; for (let x = -60; x <= 60; x += 3) for (let z = -60; z <= -17; z += 2) if (w.depth(x, z) > 0) wet++; for (let x = -60; x <= 60; x += 3) for (let z = 50; z <= 80; z += 2) if (w.depth(x, z) > 0) wet++;
  if (deep < 0.6 || deep > 1 || dry || ford > 0.45 || wet) check(false, `stream ${s}/${d}: deepest ${deep.toFixed(2)}, ford ${ford.toFixed(2)}, dry crossings ${dry}, water where the armies stand ${wet}`);
}
check(true, 'every stream runs from side to side, deep enough to matter, with fords, and clear of both armies');

const army = (list) => ({ name: 'x', colour: '#888', units: list.map((type, i) => ({ type, men: +(process.env.MEN || 24), xp: 0, name: type + i })) });
const LIST = ['heavy', 'heavy', 'heavy'];
/** Like against like, so that only the ground is between them. Returns how often the defender wins. */
function trial(terrain, defender, order = 'charge') {
  let won = 0, dead = [0, 0];
  for (let s = 1; s <= N; s++) {
    const water = lay(terrain, s, defender); if (terrain !== 'flat') survey(); else grid.fill(0); const b = battleFromArmies({ seed: s, heightAt, mine: army(LIST), theirs: army(LIST), enemyAttacks: defender < 0 });
    b.player.x = -130; b.player.z = -130; b.setTown(null); if (terrain !== 'flat') b.setGround(water); b.setLevel(1);
    if (defender > 0) b.order(order);
    // order 'round': one company stands in front of them while the others go round the end of the ridge, and then all go in
    const mine = b.units.filter((u) => u.team === TEAM.ROME); let stage = 0;
    if (order === 'round') { mine[0].order = 'hold'; b.send([{ u: mine[1], x: 62, z: 30, facing: 0, cols: mine[1].cols }, { u: mine[2], x: 82, z: 30, facing: 0, cols: mine[2].cols }], false); }
    const there = () => mine.slice(1).every((u) => !u.dest || Math.hypot(u.cx - u.dest.x, u.cz - u.dest.z) < 6);
    let t = 0; while (!b.result && t < 400) {
      if (order === 'round' && t > 5 && (stage === 0 || stage === 1) && (there() || b.melee)) { stage++; if (stage === 1 && !b.melee) b.send([{ u: mine[1], x: 66, z: 62, facing: -1.57, cols: mine[1].cols }, { u: mine[2], x: 66, z: 78, facing: -1.57, cols: mine[2].cols }], false); else { stage = 2; for (const u of mine) { u.dest = null; u.order = 'charge'; } } }
      b.step(1 / 30); t += 1 / 30; b.events.length = 0; }
    won += (b.result === 'victory') === (defender < 0); for (const a of b.agents) if (a.dead) dead[(a.team === TEAM.ROME) === (defender < 0) ? 0 : 1]++;
  }
  return { won, dead: dead.map((v) => (v / N).toFixed(0)) };
}
const share = {}; // of the dead, how many are the defenders'
for (const d of SIDES) for (const k of KINDS) { const r = trial(k, d, process.argv[5]); (share[k] ||= []).push(+r.dead[0] / (+r.dead[0] + +r.dead[1])); console.log(`${d > 0 ? 'the enemy' : 'the player'} defending, ${k}: held ${r.won} of ${N}, dead ${r.dead.join(' of the defenders, ')} of the attackers`); }
const mean = (l) => l.reduce((t, v) => t + v, 0) / l.length;
if (share.flat && share.ridge && !process.argv[5]) check(mean(share.ridge) < mean(share.flat) - 0.05, `whoever has the ridge loses less for it: ${(100 * mean(share.ridge)).toFixed(0)}% of the dead, and ${(100 * mean(share.flat)).toFixed(0)}% on the flat`);
if (bad) { console.log(`${bad} FAILED`); process.exit(1); }
console.log('all good', Object.keys(TERRAINS).length, 'kinds of ground');
