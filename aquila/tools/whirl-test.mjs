// Horse against horse: lines ride through each other, riders wheel and come again, and nobody ends in a heap. node tools/whirl-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { STEED } from '../src/battle/sim.js';
import { WHIRL } from '../src/battle/whirl.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const MEN = { cavalry: 16, lighthorse: 16, cataphract: 16, legionary: 40, tribesman: 46 };
const army = (l) => ({ name: 'x', colour: '#888', units: l.map((type, i) => ({ type, men: MEN[type], xp: 0, name: type + i })) });
const start = (mine, theirs, seed) => { const b = battleFromArmies({ seed, mine: army(mine), theirs: army(theirs), heightAt: () => 0 }); b.setTown(null); b.setLevel(1); b.order('charge'); b.player.x = 0; b.player.z = -130; return b; };
const riders = (b) => b.agents.filter((a) => a.mounted && !a.isPlayer && !a.dead && !a.gone && !a.routing);
const Q = [STEED.nose, 0.05, STEED.tail], gap = (a, b) => { const s = Math.sin(b.yaw), c = Math.cos(b.yaw); let m = 9; for (const q of Q) { const x = a.x + Math.sin(a.yaw) * q - b.x, z = a.z + Math.cos(a.yaw) * q - b.z, f = Math.max(STEED.tail, Math.min(STEED.nose, x * s + z * c)); m = Math.min(m, Math.hypot(x - s * f, z - c * f)); } return m; };

const HORSE = ['cavalry', 'cavalry', 'cavalry'];
{
  let n = 0, heap = 0, still = 0, through = 0, asked = 0, dead = 0, long = 0, out = 0, lock = 0, bearers = 0, away = 0, marks = 0, runs = 0;
  for (const seed of [31, 4, 9]) {
    const b = start(HORSE, HORSE, seed), at = new Map(); let met = null, shared = false; runs++;
    for (let k = 0; !b.result && b.time < 200; k++) {
      b.step(1 / 30); b.events.length = 0;
      if (!shared && b.units.every((u) => u.cav?.phase === 'charge')) { shared = true; for (const t of [0, 1]) marks += new Set(b.units.filter((u) => u.team === t).map((u) => u.cav.target)).size; }
      for (const u of b.units) if (u.cav?.phase === 'melee' && !at.has(u)) { met ??= b.time; at.set(u, { t: b.time, dx: u.cav.dx, dz: u.cav.dz, x: u.cx, z: u.cz }); }
      for (const [u, w] of at) if (!w.done && b.time > w.t + 1.5) { w.done = true; asked++; if ((u.cx - w.x) * w.dx + (u.cz - w.z) * w.dz > 5) through++; }
      if (met === null || k % 15) continue;
      const H = riders(b); for (const a of H) { n++; if (a.speed < 1) still++; if (a.whirl?.mode === 'out') out++; if (a.whirl?.mode === 'lock') lock++; if (H.some((o) => o !== a && Math.abs(o.x - a.x) + Math.abs(o.z - a.z) < 4 && Math.min(gap(a, o), gap(o, a)) < STEED.wide * 1.3)) heap++; }
      if (b.time > met + 6 && b.time < met + 30) for (const u of b.units) { const s = u.agents.find((a) => a.bearer && !a.dead && !a.gone && !a.routing); if (s && !u.routed) { const near = H.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 5 && o !== s).length; bearers++; if (near <= 3) away++; } }
    }
    long += b.time; dead += b.agents.filter((a) => a.dead).length;
  }
  ok(heap / n < 0.06, `horses do not stand in one another: ${(100 * heap / n).toFixed(1)}% of them at any moment`);
  ok(still / n < 0.06, `and they are not standing about: ${(100 * still / n).toFixed(1)}% slower than a walk`);
  ok(through >= asked * 0.7, `the lines ride through each other: ${through} of ${asked} companies were more than five metres on, a second and a half after they met`);
  ok(out > n * 0.15 && lock > n * 0.02 && lock < n * 0.45, `some are wheeling (${(100 * out / n).toFixed(0)}%), and some have closed with a man (${(100 * lock / n).toFixed(0)}%)`);
  ok(marks >= runs * 2 * 2.2, `three companies take three marks between them: ${(marks / runs / 2).toFixed(1)}`);
  ok(away > bearers * 0.7, `the standards keep to the edge of it (${away} of ${bearers} looks)`);
  ok(dead / runs > 25 && dead / runs < 85 && long / runs < 150, `and it is still a fight: ${(dead / runs).toFixed(0)} dead of 96, over in ${(long / runs).toFixed(0)} s`);
}
{
  const sum = () => { const b = start(HORSE, ['cataphract', 'lighthorse'], 7); for (let k = 0; k < 30 * 40; k++) { b.step(1 / 30); b.events.length = 0; } return b.agents.reduce((s, a) => s + a.x * 3 + a.z * 7 + a.hp, 0); };
  ok(sum() === sum(), 'the same battle twice over comes out the same');
}
{
  // against foot nothing is changed: in, a few seconds of it, and out again
  const b = start(['cavalry', 'cavalry'], ['tribesman', 'tribesman'], 5), seen = new Set(); let whirled = false;
  for (let k = 0; !b.result && b.time < 90; k++) { b.step(1 / 30); b.events.length = 0; for (const u of b.units) if (!u.team && u.cav) seen.add(u.cav.phase); if (b.agents.some((a) => a.whirl)) whirled = true; }
  ok(seen.has('charge') && seen.has('melee') && seen.has('withdraw') && !whirled, `against foot they charge, fight and draw off as before (${[...seen].join(', ')})`);
}
{
  // the player, sitting his horse in the middle of it, is somebody they fight
  let hurt = 0; for (const seed of [2, 6]) { const b = start(['cavalry', 'cavalry'], ['cavalry', 'cavalry'], seed), p = b.player; let on = 0; for (let k = 0; k < 30 * 70 && !b.result && !p.dead; k++) { const E = riders(b).filter((a) => a.team); if (E.length && b.time > 9 && !on) { p.x = E.reduce((s, a) => s + a.x, 0) / E.length; p.z = E.reduce((s, a) => s + a.z, 0) / E.length; on = b.time; } b.step(1 / 30); b.events.length = 0; } hurt += p.hp < p.maxHp * 0.98 || p.dead ? 1 : 0; ok(!p.dead || b.time - on > 25, `a general who does nothing is not cut down at once (${p.dead ? 'dead' : 'alive'} after ${(b.time - on).toFixed(0)} s)`); }
  ok(hurt >= 1, 'but he does not go untouched');
}
ok(WHIRL.beside > STEED.wide * 2, 'they pass wide of each other');
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
