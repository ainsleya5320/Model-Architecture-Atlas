// Checks the pauses in a fight between two lines of foot (src/battle/breather.js). Usage: npm run breather
import { battleFromArmies } from '../src/battle/scenario.js';
import { BREATH } from '../src/battle/breather.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const army = (list) => ({ name: 'x', colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: type + i })) });
const make = (seed, a, d, order, stance = 'attack') => { const b = battleFromArmies({ seed, mine: army(a), theirs: army(d), enemyAttacks: stance === 'defend' }); b.setTown(null); b.setLevel(1); b.order(order); b.player.hp = b.player.maxHp = 1e9; b.player.x = 60; b.player.z = -40; return b; };
const run = (b, until, each) => { let t = 0; const ev = []; while (!b.result && t < 300) { b.step(1 / 30); t += 1 / 30; for (const e of b.events) ev.push({ ...e, at: b.time }); b.events.length = 0; each?.(b); if (until?.(b)) break; } return ev; };
const LEG = [['legionary', 40], ['legionary', 40]], HVY = [['heavy', 40], ['heavy', 40]], lull = (b) => b.breather.pairs.length > 0;
// how far apart the two lines are: for each man, the nearest enemy, and the tenth-smallest of those (a straggler or two is no matter)
const gap = (P) => { const all = (l) => l.flatMap((u) => u.lull ? u.agents.filter((a) => !a.dead && !a.gone) : []), a = all(P.ours), b = all(P.theirs), d = a.map((p) => Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.z - q.z)))).sort((x, y) => x - y); return d[Math.min(3, d.length - 1)]; };
{
  let n = 0, met = 0, hits = 0, sum = 0, wind = 0, worst = 99;
  for (let s = 1; s <= 5; s++) {
    const b = make(s, LEG, HVY, 'charge'); run(b, lull); const P = b.breather.pairs[0]; if (!P) continue; met++;
    const w0 = b.breather.wind(P.ours) + b.breather.wind(P.theirs);
    const ev = run(b, () => P.t > 5.5 || !b.breather.pairs.includes(P)); if (!b.breather.pairs.includes(P)) continue; n++;
    const g = gap(P); sum += g; worst = Math.min(worst, g); hits += ev.filter((e) => e.type === 'wound' && e.at > b.time - 2.5 && !e.missile && !e.a?.mounted).length; wind += b.breather.wind(P.ours) + b.breather.wind(P.theirs) - w0;
  }
  ok(met >= 4, `two lines of foot stand off after a hard spell (${met} of 5)`);
  ok(sum / n > 4.5 && worst > 3, `the lines are apart: ${(sum / n).toFixed(1)} m on average, ${worst.toFixed(1)} at the least`);
  ok(hits <= n * 2, `hardly a blow is struck across the gap (${hits} in ${n})`);
  ok(wind / n / 2 > 8, `both sides get their breath back (+${(wind / n / 2).toFixed(0)})`);
}
{ // held ground is held
  let moved = 0, n = 0; for (let s = 1; s <= 4; s++) { const b = make(s, LEG, HVY, 'hold', 'defend'); run(b, lull); const P = b.breather.pairs[0]; if (!P) continue; const at = P.ours.map((u) => [u, u.anchor.x, u.anchor.z]); run(b, () => P.t > 5); n++; for (const [u, x, z] of at) moved = Math.max(moved, Math.hypot(u.anchor.x - x, u.anchor.z - z)); }
  ok(n > 2 && moved < 0.01, `men told to hold their ground hold it, and the others step back (${n} cases)`);
}
{ // going in first
  let first = 0, n = 0; for (let s = 1; s <= 4; s++) { const b = make(s, LEG, HVY, 'charge'); run(b, lull); const P = b.breather.pairs[0]; if (!P) continue; run(b, () => P.t > 4.5 || !b.breather.pairs.includes(P)); if (!b.breather.pairs.includes(P)) continue; n++; b.order('charge'); ok(!b.breather.pairs.includes(P) && P.ours.every((u) => !u.lull), 'told to charge, they go in at once'); const t = b.time; const ev = run(b, () => b.time > t + 5); first += ev.some((e) => (e.type === 'wound' || e.type === 'block') && e.a?.unit?.team === 0); }
  ok(n > 0 && first === n, `and they are at grips again inside five seconds (${first} of ${n})`);
}
{ // no rest for the swamped
  const b = make(3, [['legionary', 40], ['legionary', 40], ['legionary', 40]], [['heavy', 40]], 'charge'); const ev = run(b); ok(!ev.some((e) => e.type === 'lull'), 'three companies on one do not let it breathe');
}
{ // and it all comes to an end
  let most = 0, late = 0; for (let s = 1; s <= 4; s++) { const b = make(s, LEG, HVY, 'hold', 'defend'); run(b); most = Math.max(most, ...b.units.map((u) => u.lulls || 0)); late += !b.result; }
  ok(most <= BREATH.most && !late, `never more than ${BREATH.most} in a day (${most}), and every battle ends`);
}
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
