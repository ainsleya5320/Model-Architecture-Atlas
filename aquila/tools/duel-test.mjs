// Headless checks of the player's swordplay: clicks, chained blows, the barge both ways, foes who learn a blow. usage: node tools/duel-test.mjs
import { Battle, TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart, gapAt } from '../src/battle/rampart.js';
import { outOf } from '../src/battle/houses.js';
const DT = 1 / 60; let bad = 0;
const ok = (c, what) => { console.log(`  ${c ? 'ok ' : 'BAD'} ${what}`); if (!c) bad++; };
/** The player on foot, facing one enemy unit of `n` men `d` metres off, who stand still if tame. */
function duel({ seed = 1, n = 1, d = 1.4, type = 'heavy', tame = true } = {}) {
  const b = new Battle({ seed }); b.updateMorale = () => {}; // (one man against an army would run)
  b.addUnit({ team: TEAM.ROME, name: 'Reserve', type: 'legionary', count: 30, cols: 10, x: 0, z: -70, facing: 0 });
  b.addPlayer(0, 0, 0, 'centurion', { x: 20, z: -20 });
  const u = b.addUnit({ team: TEAM.GAUL, name: 'Foe', type, count: n, cols: n, x: 0, z: d, facing: Math.PI });
  u.wake = 1e9; const foe = u.agents[0]; foe.x = 0; foe.z = d; foe.jx = foe.jz = 0; foe.ammo = 0;
  if (tame) foe.cooldown = 1e9;
  return { b, p: b.player, I: b.input, foe };
}
const run = (D, secs, each) => { const log = []; for (let t = 0; t < secs; t += DT) { each?.(t); D.b.step(DT); for (const e of D.b.events) log.push({ ...e, t: D.b.time }); D.b.events.length = 0; } return log; };

{ const D = duel(); D.I.strike = 0.4; D.I.attackDir = 'thrust'; const log = run(D, 1); ok(log.some((e) => e.a === D.p && (e.type === 'wound' || e.type === 'block' || e.type === 'parry' || e.type === 'guardbreak')), 'a click too quick to be seen held still strikes'); }
{ const D = duel({ d: 6 }); D.I.attackDir = 'slash'; const at = []; let was = false; run(D, 6, (t) => { D.I.attack = (t % 0.1) < 0.05; const s = D.p.state === 'attack' && D.p.struck; if (s && !was) at.push(D.b.time); was = s; }); const gap = at.slice(1, 4).map((x, i) => x - at[i]); ok(at.length >= 4 && gap[0] < 1.0, `cuts follow one another every ${gap.map((g) => g.toFixed(2)).join(', ')} s; ${at.length} in 6 s before wind runs short`); }
{ const D = duel(); D.I.bash = true; const log = run(D, 0.3); ok(log.some((e) => e.type === 'bash' && e.b === D.foe) && D.foe.state === 'stagger', 'the barge staggers him'); const z = D.foe.z; run(D, 0.3); ok(z > 1.45 || D.foe.z > 1.5, `and drives him back to ${D.foe.z.toFixed(2)} m`); D.I.attackDir = 'thrust'; D.I.strike = 0.4; const after = run(D, 0.6); console.log('      then:', after.filter((e) => e.a === D.p).map((e) => e.type).join(' ')); }
{ let through = 0, tries = 0; for (let seed = 1; seed <= 40; seed++) { const D = duel({ seed }); D.I.bash = true; let sent = false; const log = run(D, 1.4, () => { if (!sent && D.p.kind === 'bash' && D.p.struck) { D.I.strike = 0.4; D.I.attackDir = 'overhead'; sent = true; } }); tries++; if (log.some((e) => e.a === D.p && e.type === 'wound')) through++; } ok(through / tries > 0.5 && through / tries < 0.95, `a blow straight after a barge gets home ${through} times in ${tries}`); }
{ const rate = (dirs) => { let hit = 0, all = 0; for (let seed = 1; seed <= 60; seed++) { const D = duel({ seed }); D.foe.hp = 1e6; let i = 0, was = 'idle'; const log = run(D, 12, () => { D.foe.stamina = 100; D.p.stamina = 100; D.I.attackDir = dirs[i % dirs.length]; D.I.attack = D.p.state !== 'chamber' && D.p.state !== 'attack'; if (D.p.state === 'chamber' && was !== 'chamber') i++; was = D.p.state; }); for (const e of log) if (e.a === D.p) { if (e.type === 'wound') { hit++; all++; } else if (e.type === 'block' || e.type === 'parry') all++; } } return hit / all; }; const same = rate(['slash']), mixed = rate(['slash', 'thrust', 'backhand', 'overhead']); ok(mixed > same + 0.1, `the same cut every time gets through ${(same * 100).toFixed(0)}% of the time, varied blows ${(mixed * 100).toFixed(0)}%`); }
{ let bashed = 0, n = 0; for (let seed = 1; seed <= 20; seed++) { const D = duel({ seed, tame: false }); D.foe.cooldown = 0; D.p.hp = 1e6; const log = run(D, 20, () => { D.I.block = true; D.I.blockDir = 'down'; D.p.stamina = 100; if (D.p.state === 'guard') D.I.aim = 0; }); n += log.filter((e) => e.type === 'swing').length; bashed += log.filter((e) => e.type === 'bash' && e.b === D.p).length; } ok(bashed > 5, `hiding behind the shield: barged ${bashed} times in ${n} attacks`); }
// the same from the saddle: the horse is put at a man from a halt
{
  const ridden = (seed, order, d) => {
    const D = duel({ seed, d }), { b, p, I, foe } = D; Object.assign(p.horse, { x: 0, z: 0, yaw: 0 }); I.mount = true; b.step(DT); p.saddling = 0; b.events.length = 0; // (he is up already: getting up is tried below)
    p.x = p.z = p.yaw = p.speed = 0; foe.unit.order = order; I.bash = true; const log = run(D, 0.8), e = log.find((v) => v.type === 'bash' && v.b === foe);
    return { mounted: p.mounted, got: !e ? 'missed' : e.braced ? 'stood' : 'thrown', back: foe.z - d, z: p.z };
  };
  const tally = (order, d) => { const c = { missed: 0, stood: 0, thrown: 0 }; let back = 0; for (let s = 1; s <= 40; s++) { const r = ridden(s, order, d); c[r.got]++; back += r.back / 40; if (!r.mounted) bad++; } return { ...c, back }; };
  const hold = tally('hold', 2.4), wall = tally('wall', 2.4), far = tally('hold', 6);
  ok(hold.thrown === 40 && hold.back > 0.6, `from the saddle: a man in front is thrown aside ${hold.thrown} times in 40, ${hold.back.toFixed(1)} m`);
  ok(wall.stood > 8 && wall.thrown > 8, `from the saddle: one in a shield wall stands ${wall.stood} times in 40`);
  ok(far.missed === 40, 'from the saddle: one out of reach is not touched');
  // getting up takes a second, in which he can neither ride nor strike; a blow puts an end to it
  const D = duel({ seed: 1, d: 30 }), { b, p, I } = D, secs = (t) => { for (let i = 0; i < t / DT; i++) b.step(DT); };
  Object.assign(p.horse, { x: p.x + 1.2, z: p.z, yaw: 0 }); I.mount = true; b.step(DT); const at = p.z; I.fwd = 1; I.attack = true; secs(0.8);
  ok(p.mounted && p.state === 'idle' && Math.abs(p.z - at) < 0.05, 'climbing into the saddle he can neither ride nor strike');
  I.attack = false; secs(1.2); ok(p.z - at > 1, `and once he is up he rides away (${(p.z - at).toFixed(1)} m)`);
  I.fwd = 0; p.rein = p.speed = 0; I.mount = true; b.step(DT); ok(!p.mounted && p.saddling > 0.7, 'getting down takes him nearly as long'); p.state = 'stagger'; p.stateT = 0; b.step(DT); ok(p.saddling === 0, 'and being struck cuts it short');
}
// on a wall under storm, barging and cutting at everyone who gets up it: nobody may be knocked through the stonework
for (const walls of [2, 1]) {
  const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i}`, fury, look: { bearer } })) });
  const town = { side: -1, front: -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, breach: 0, works: { ram: 0, tower: 0, mine: 0 }, defences: { pitch: 0, scorpion: 0 }, seed: 1 }) };
  const b = battleFromArmies({ seed: 1, heightAt: () => 0, mine: army('Rome', [['legionary', 60], ['legionary', 60]], 'aquilifer'), theirs: army('Gauls', [['tribesman', 100, true], ['tribesman', 100, true], ['tribesman', 100, true]], 'standard_gaul'), enemyAttacks: true, moraleBonus: [30, 30], town });
  const p = b.player, I = b.input; p.hp = p.maxHp = 1e9; let n = 0, through = 0, cuts = 0; const was = new Map();
  for (let t = 0; t < 110 && !b.result; t += 1 / 30) {
    let foe = null, bd = 1e9; for (const a of b.agents) if (a.team !== p.team && !a.dead && !a.gone && Math.abs(a.y - p.y) < 1.5) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { bd = d; foe = a; } }
    p.stamina = 100; I.mx = I.mz = 0;
    const lane = town.rampart.lanes.filter((l) => l.up).sort((l, m) => Math.abs(l.x - p.x) - Math.abs(m.x - p.x))[0];
    const goal = foe && bd < 6 ? foe : lane && { x: lane.x, z: p.z };
    if (goal) { const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz); if (d > 1.2) { I.mx = dx / d; I.mz = dz / d; } if (goal === foe) { I.aim = Math.atan2(dx, dz); if (d < 1.7) { if (Math.floor(t * 2) % 2) I.bash = true; else { I.strike = 0.4; I.attackDir = 'thrust'; } } } }
    b.step(1 / 30);
    for (const e of b.events) { if (e.type === 'bash' && e.a === p) n++; if (e.a === p && (e.type === 'wound' || e.type === 'block')) cuts++; } b.events.length = 0;
    for (const a of b.agents) { if (a.dead || a.gone) continue; if (was.has(a) && was.get(a).in !== a.in && was.get(a).ladder == null && a.ladder == null && !gapAt(town.rampart, a.x, 0) && !a.aloft) through++; was.set(a, { in: a.in, ladder: a.ladder }); }
  }
  ok(n > 0 && !through && Number.isFinite(p.x + p.y + p.z), `on a ${walls > 1 ? 'stone wall' : 'palisade'}: ${n} barges and ${cuts} blows home, ${through} men through the wall`);
}
// houses: a century marched through a village gets to the other side, and nobody goes through a wall
{
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), houses = [];
  for (let n = 0; n < 600 && houses.length < 46; n++) { const x = (rnd() - 0.5) * 76, z = -10 + rnd() * 46; if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < 11.5)) continue; houses.push(rnd() < 0.4 ? { x, z, y: 0, h: 3, yaw: 0, r: 2.5 + rnd() * 1.6 } : { x, z, y: 0, h: 3, yaw: rnd() * 6.28, hw: 3.5 + rnd() * 2, hd: 2.4 + rnd() }); }
  const b = battleFromArmies({ seed: 2, heightAt: () => 0, mine: { name: 'Rome', colour: '#888', units: [['legionary', 60], ['cavalry', 20]].map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i}`, look: { bearer: 'aquilifer' } })) }, theirs: { name: 'Gauls', colour: '#888', units: [{ type: 'tribesman', men: 40, xp: 0, name: 'far off', look: { bearer: 'standard_gaul' } }] }, enemyAttacks: false });
  b.setTown({ side: 1, front: 500, gate: 3.6, walled: false, houses }); b.updateMorale = () => {}; b.player.hp = b.player.maxHp = 1e9;
  const men = b.agents.filter((a) => a.team === TEAM.ROME && !a.isPlayer), start = Math.min(...men.map((a) => a.z)), over = new Set(); let inside = 0;
  b.order('charge');
  let t = 0; for (; t < 70 && !b.result; t += 1 / 30) { b.step(1 / 30); b.events.length = 0; for (const a of b.agents) if (!a.dead && !a.gone && houses.some((h) => outOf(h, a.x, a.z, 0.2))) inside++; for (const a of men) if (a.z > 30) over.add(a); }
  const alive = men.filter((a) => !a.dead && !a.gone), past = alive.filter((a) => over.has(a)).length; // (horsemen who have charged come back to charge again)
  ok(!inside && past > alive.length * 0.85, `${houses.length} houses in the way: ${past} of ${alive.length} men and horsemen got past in ${t.toFixed(0)} s (from ${start.toFixed(0)} m), ${inside} times through a wall`);
}
process.exit(bad ? 1 : 0);
