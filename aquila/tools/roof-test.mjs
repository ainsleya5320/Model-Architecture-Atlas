// Under the wall of a town: shields over heads and what they stop, ladders walked up by hand, stones on the men who wait, the way up to a bolt-thrower.
import { battleFromArmies } from '../src/battle/scenario.js';
import { ROOF } from '../src/battle/sim.js';
import { makeRampart } from '../src/battle/rampart.js';

let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const army = (name, list) => ({ name, colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: type + i })) });
function storm(walls, { mine = [['legionary', 60], ['legionary', 60]], theirs = [['tribesman', 60], ['archer', 24]], defences = null, side = 1, attacks = false, seed = 1 } = {}) {
  const town = { side, front: side > 0 ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, works: { ram: 0, tower: 0, mine: 0 }, defences, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', mine), theirs: army('Gauls', theirs), enemyAttacks: attacks, moraleBonus: [0, 0], town });
  const p = b.player; if (p.mounted) { p.mounted = false; p.r = 0.4; } p.hp = p.maxHp = 1e9; if (p.horse) p.horse.x = 200;
  return { b, p, R: town.rampart, Z: (d) => town.front + side * d };
}
const run = (b, secs, each) => { for (let t = 0; t < secs; t += 1 / 30) { b.step(1 / 30); each?.(b.events); b.events.length = 0; } };

for (const walls of [1, 2]) {
  const at = walls === 1 ? 'palisade' : 'stone', { b, p, R } = storm(walls); b.order('charge'); p.x = 90; p.z = -60;
  let most = 0, far = 0, wrong = 0, raised = 0, gap = 0, seen = 0, stones = 0, caught = 0, stuck = 0;
  run(b, 75, (events) => {
    let n = 0;
    for (const a of b.agents) {
      if (a.dead || a.gone || a.isPlayer) continue;
      if (a.roof) { n++; if (a.in || a.climb > 0 || a.team === b.home || a.st.bow) wrong++; far = Math.max(far, R.d0 - b.depth(a.z)); }
      if (a.raise != null) { raised++; const w = b.raiseAt(a); gap += Math.hypot(w.x - a.x, w.z - a.z); seen++; const l = R.lanes[a.raise]; if (!l.up || l.k >= 1) stuck++; }
    }
    most = Math.max(most, n);
    for (const e of events) { if (e.type === 'stone') stones++; if (e.type === 'block' && e.stone) { stones++; caught++; } }
  });
  check(most > 15, `${at}: men waiting under the wall hold their shields overhead (${most} at once)`);
  check(!wrong && far <= ROOF.near + 1, `${at}: and only they do, near the wall`);
  check(raised > 0 && gap / seen < 1.3, `${at}: ladders are walked up by the men who brought them (${(gap / (seen || 1)).toFixed(2)} m from their places)`);
  check(!stuck && !b.agents.some((a) => a.raise != null && R.lanes[a.raise].k >= 1), `${at}: who are free again when they stand`);
  // few enough fall at a palisade that one battle says little: four of them
  const showers = walls === 1 ? 4 : 1; for (let seed = 2; seed <= showers; seed++) { const s = storm(walls, { seed }); s.b.order('charge'); s.p.x = 90; s.p.z = -60; run(s.b, 75, (events) => { for (const e of events) { if (e.type === 'stone') stones++; if (e.type === 'block' && e.stone) { stones++; caught++; } } }); }
  check(stones > 5 * showers - 1 && caught > 0, `${at}: stones come down on the ladders' files (${stones}, ${caught} caught on shields)`);
}
{ // the same shower with and without
  const hits = [0, 0];
  for (const k of [0, 1]) {
    const { b } = storm(2), a = b.agents.find((q) => q.team === 0 && !q.isPlayer && !q.st.bow), by = b.agents.find((q) => q.team === 1);
    for (let i = 0; i < 400; i++) { a.hp = 1e6; a.stamina = 100; a.state = 'idle'; a.roof = !!k; b.missileHit({ stone: i % 2 === 0, arrow: true, by, team: 1, vx: 0, vy: -9, vz: -6, x: a.x, z: a.z }, a); if (a.hp < 1e6) hits[k]++; }
  }
  check(hits[1] < hits[0] * 0.55, `a shield overhead stops most of it (${hits[0]} hurt without, ${hits[1]} with)`);
}
{ // the player
  const { b, p, R, Z } = storm(2); b.order('hold'); run(b, 1); p.x = 36; p.z = Z(R.d0 - 4); b.input.block = true; run(b, 0.6);
  check(p.roof && p.state === 'guard', 'the player under the wall with his guard up has his shield overhead');
  const by = b.agents.find((q) => q.team === 1), hp = p.hp; b.missileHit({ stone: true, by, team: 1, vx: 0, vy: -9, vz: 0, x: p.x, z: p.z }, p);
  check(p.hp === hp && p.stamina < 100, 'and it stops a stone, at the cost of his wind');
  b.input.block = false; run(b, 0.6); p.state = 'idle'; b.missileHit({ stone: true, by, team: 1, vx: 0, vy: -9, vz: 0, x: p.x, z: p.z }, p); check(p.hp < hp, 'without it he is hurt');
  p.z = Z(-40); b.input.block = true; run(b, 0.4); check(!p.roof, 'out in the field he guards himself as ever');
}
{ // a bolt-thrower that has lost a man
  const { b, R } = storm(2, { defences: { scorpion: 1 }, theirs: [['tribesman', 60], ['tribesman', 60]] }); b.order('hold'); run(b, 2);
  const s = R.scorpions[0]; check(s.crew[0]?.aloft && !(s.crew[0].rise < 1), 'the first crew are up there from the start');
  b.kill(s.crew[0], null, 'front'); let climbed = 0, low = 99, steps = 0; const y0 = s.y;
  run(b, 60, () => { const a = s.crew[0]; if (a?.aloft && a.rise < 1) { climbed++; low = Math.min(low, a.y); if (a.prevY && a.y - a.prevY > 0.2) steps++; a.prevY = a.y; } });
  const a = s.crew[0]; check(climbed > 60 && low < y0 - 3 && !steps, `the man who takes his place climbs up to it (${(climbed / 30).toFixed(1)} s)`);
  check(a && a.rise >= 1 && Math.abs(a.y - y0) < 0.5, 'and stands at it');
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
