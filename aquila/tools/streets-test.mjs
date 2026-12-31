// The town behind the wall: that men find their way round its houses; that a garrison driven off the wall runs through the streets, draws up in the
// square (or before the chief's hall) and fights there; that the player can take his own men back to it; and that men waiting under a wall have room.
//   node tools/streets-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { planTown } from '../src/battle/townplan.js';
import { houseMap, outOf } from '../src/battle/houses.js';
import { Ways } from '../src/battle/ways.js';
import { SORTIE } from '../src/battle/sortie.js';
import { LAST } from '../src/battle/walls.js';

let bad = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
const placed = (plan, front, side) => plan.lots.map((l) => ({ x: l.x, z: front + side * l.d, y: 0, yaw: l.yaw, hw: l.hw, hd: l.hd, r: l.r, h: l.h }));
const mulberry = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- the way through ----------
{
  let lost = 0, through = 0, asked = 0, worst = 0; const rnd = mulberry(5);
  for (const culture of ['roman', 'civilised', 'barbarian']) for (const side of [1, -1]) for (const seed of [2, 9]) {
    const front = side > 0 ? 60 : -30, plan = planTown({ side, half: 108, depth: 74, culture, walls: 2, seed, inside: 14 }), houses = placed(plan, front, side), map = houseMap(houses), W = new Ways(map, -110, 110, Math.min(front, front + side * 78), Math.max(front, front + side * 78));
    const free = () => { for (;;) { const x = (rnd() - 0.5) * 196, z = front + side * (3 + rnd() * 70); if (!houses.some((h) => outOf(h, x, z, 0.8))) return [x, z]; } };
    for (let k = 0; k < 60; k++) {
      let [x, z] = free(); const [gx, gz] = free(), o = { x: 0, z: 0 }, far = Math.hypot(gx - x, gz - z); let gone = 0, n = 0; asked++;
      while (n++ < 90) { const r = W.next(x, z, gx, gz, true, o); if (r === false) break; const d = Math.hypot(o.x - x, o.z - z); for (let i = 1; i < d * 3; i++) { const qx = x + ((o.x - x) * i) / (d * 3), qz = z + ((o.z - z) * i) / (d * 3); if (houses.some((h) => outOf(h, qx, qz, 0))) { through++; break; } } gone += d; x = o.x; z = o.z; }
      if (Math.hypot(gx - x, gz - z) > 5 && !W.clear(x, z, gx, gz)) lost++; if (far > 20) worst = Math.max(worst, gone / far);
    }
    check(`${culture} ${side}: the town has a middle to be held`, plan.heart?.x.length === 3 && plan.heart.x.every((x) => !houses.some((h) => h.h > 1.3 && outOf(h, x, front + side * plan.heart.d, 0.6))), JSON.stringify(plan.heart));
  }
  check('from anywhere in a town to anywhere else', lost === 0, `${asked} walks, ${lost} lost, the longest way round ${worst.toFixed(1)} times the straight one`);
  check('and never through a wall', through === 0, `${through} legs`);
}

// ---------- storms fought over real towns ----------
const chance = SORTIE.chance; SORTIE.chance = [0, 0, 0];
const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, fury: !!fury, look: { bearer } })) });
function storm({ attack = true, level = 1, seed = 1, culture = attack ? 'civilised' : 'roman', a = attack ? 4 : 2, d = attack ? 2 : 5, works = { ram: 1, tower: 1 } } = {}) {
  const town = { side: attack ? 1 : -1, front: attack ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls: 2, gate: 3.6, half: 108, breach: 0.2, works: { ram: 0, tower: 0, mine: 0, ...works }, defences: { pitch: 0, scorpion: 0 }, seed }) };
  const plan = planTown({ side: town.side, half: 108, depth: 74, culture, walls: 2, seed, inside: town.rampart.inside }); town.houses = placed(plan, town.front, town.side); town.heart = plan.heart;
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [...Array(a).fill(['legionary', 80]), ['archer', 24], ['cavalry', 16]], 'aquilifer'), theirs: army('Gauls', [...Array(d).fill(['tribesman', 100, true]), ['archer', 24]], 'standard_gaul'), enemyAttacks: !attack, moraleBonus: attack ? [0, 8] : [8, 0], town });
  b.setLevel(level); if (attack) b.order('charge'); b.player.hp = b.player.maxHp = 1e9; return b;
}
const run = (b, secs, each) => { const seen = {}; const end = b.time + secs; while (!b.result && b.time < end) { b.step(1 / 30); for (const e of b.events) (seen[e.type] ||= []).push({ ...e, at: b.time }); b.events.length = 0; if (each && each(seen)) break; } return seen; };
const H = (b) => ({ x: b.town.heart.x[0], z: b.town.front + b.town.side * b.town.heart.d }), from = (b, a) => Math.hypot(a.x - H(b).x, a.z - H(b).z);
{
  let near = 0, popped = 0, runners = 0, shut = 0, stands = [], done = 0, foot = 0, tight = 0; const was = new Set();
  for (const [seed, culture] of [[1, 'civilised'], [2, 'barbarian'], [5, 'roman']]) {
    const b = storm({ seed, culture }); let k = 0; was.clear();
    const seen = run(b, 260, () => { if (++k % 15) return false;
      for (const a of b.agents) {
        if (a.isPlayer || a.dead) continue; if (a.team === b.home && a.gone && !was.has(a)) { was.add(a); runners++; if (b.depth(a.z) < 60 && a.in) popped++; } if (a.gone) continue;
        if (a.in && b.houses.by(a.x, a.z).some((h) => outOf(h, a.x, a.z, -0.25))) shut++;
        if (a.team !== b.home && !a.in && a.ladder == null && !a.crew && a.via >= 0 && a.q > 5 && a.speed < 0.6) { foot++; let c = 0; b.near(a.x, a.z, 0.85, (o) => { if (o !== a && !o.dead) c++; }); if (c >= 3) tight++; }
      } return false; });
    for (const e of seen.laststand || []) stands.push(from(b, { x: e.unit.anchor.x, z: e.unit.anchor.z })); for (const e of seen.kill || []) if (e.a && from(b, e.a) < 24) near++;
    for (const a of b.agents) if (a.dead && a.in && b.depth(a.z) > b.rampart.inside + 8) near++; if (b.result) done++;
  }
  check('driven off the wall, they draw up in the middle of the town', stands.length > 1 && stands.every((d) => d < 26), `${stands.length} companies, ${stands.map((d) => d.toFixed(0)).join(' ')} m from it`);
  check('and it is fought for', near > 20, `${near} men fell among the houses`);
  check('the beaten run off through the streets and are not lost to sight behind the wall', popped === 0, `${runners} got away`);
  check('nobody is shut up in a house', shut === 0, shut); check('every storm comes to an end', done === 3, done);
  check('men waiting for a ladder have room about them', foot > 50 && tight < foot * 0.12, `${tight} of ${foot} hemmed in`);
}
{
  const b = storm({ attack: false, seed: 7, d: 3 }); run(b, 20); const men = b.units.filter((u) => u.team === 0 && !u.mates && !u.mounted), before = men.map((u) => from(b, { x: u.cx, z: u.cz }));
  b.input.retire = true; const seen = run(b, 22), after = men.map((u) => from(b, { x: u.cx, z: u.cz }));
  check('told to, the player’s foot and bowmen leave the wall for the square', seen.retire?.[0].n === men.length && after.every((d) => d < 26) && before.some((d) => d > 28), `${before.map((d) => d.toFixed(0)).join(' ')} m from it, and then ${after.map((d) => d.toFixed(0)).join(' ')}`);
  check('they stand across it facing the wall', men.filter((u) => u.alive > 0 && !u.routed).every((u) => (u.order === 'hold' || u.order === 'go') && Math.cos(u.facing - b.walls.out) > 0.9), men.map((u) => u.order).join(' '));
  check('where their hearts are higher', men.some((u) => !u.routed && b.walls.hearth(u) === LAST.home));
  check('and the wall is left to the enemy', b.agents.filter((a) => a.team === 0 && !a.dead && !a.isPlayer && !a.aloft && a.in && b.depth(a.z) < b.rampart.d1).length < 4);
}
{
  const b = storm({ attack: false, seed: 7 }); run(b, 10); const one = b.units.find((u) => u.team === 0 && u.type === 'legionary'); b.input.retire = [one]; const s = run(b, 12); check('a company picked out goes alone', s.retire?.[0].n === 1 && b.units.filter((u) => u.team === 0 && u !== one && u.order === 'go').length === 0);
  const c = storm({ seed: 3 }); run(c, 5); c.input.retire = true; check('a besieger has no square to fall back to', !run(c, 1).retire);
}
{
  let stood = 0, twice = 0, late = 0;
  for (const seed of [7, 8]) { const b = storm({ attack: false, seed }), s = run(b, 260), who = (s.laststand || []).map((e) => e.unit); stood += who.filter((u) => u.team === 0).length; twice += who.length - new Set(who).size; }
  check('the player’s own broken companies turn and stand there too, once', stood > 0 && !twice, `${stood} stood`);
  const b = storm({ attack: false, seed: 7 }); run(b, 60); b.kill(b.player, null, 'front', 'cut'); late = (run(b, 200).laststand || []).length; check('but not when he is dead', late === 0, late);
}
SORTIE.chance = chance;
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
