// Horses that have lost their riders: they bolt, keep out of the way, quiet down, and change nothing. node tools/strays-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { Strays, STRAY } from '../src/battle/strays.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const army = (l) => ({ name: 'x', colour: '#888', units: l.map((type, i) => ({ type, men: type === 'cavalry' ? 16 : 40, xp: 0, name: type + i })) });
const fight = (seed, drawn, secs = 110) => {
  const b = battleFromArmies({ seed, mine: army(['cavalry', 'cavalry', 'cavalry']), theirs: army(['cavalry', 'cavalry', 'tribesman']), heightAt: () => 0 }), S = drawn ? new Strays() : null; b.setTown(null); b.setLevel(1); b.order('charge'); b.player.z = -130;
  const o = { fell: 0, through: 0, moving: 0, looks: 0, quiet: 0, late: 0, nan: 0, jump: 0, S, b, fast: 0 }, was = new Map();
  for (let k = 0; b.time < secs; k++) {
    b.step(1 / 30); for (const e of b.events) if (e.type === 'death' && e.b.mounted) { o.fell++; S?.heed(b, e.b); } b.events.length = 0; if (!S) continue; S.step(b, 1 / 30);
    for (const h of S.list) { if (!Number.isFinite(h.x + h.z + h.yaw + h.speed + h.hT)) o.nan++; const w = was.get(h.id); if (w && Math.hypot(h.x - w.x, h.z - w.z) > 0.6) o.jump++; was.set(h.id, { x: h.x, z: h.z }); if (h.gone) continue; if (h.speed > 6) o.fast = Math.max(o.fast, h.speed);
      if (k % 6 === 0 && h.t > 0.8) { o.looks++; let hit = false; b.near(h.x, h.z, 0.75, () => { hit = true; }); if (hit) o.through++; } if (h.t > 45) { o.late++; if (h.speed < 4) o.quiet++; } }
  }
  o.sum = b.agents.reduce((s, a) => s + a.x * 3 + a.z * 7 + a.hp, 0); return o;
};
const A = [4, 9, 17].map((s) => fight(s, true)), t = (k) => A.reduce((s, o) => s + o[k], 0), n = A.reduce((s, o) => s + o.S.list.length, 0);
ok(n > t('fell') * (STRAY.spared - 0.17) && n < t('fell') * (STRAY.spared + 0.17), `of ${t('fell')} horses whose riders were killed, ${n} got away`);
ok(!t('nan') && !t('jump'), 'none of them is ever nowhere, or somewhere else all at once');
ok(Math.max(...A.map((o) => o.fast)) > 7, `they bolt (${Math.max(...A.map((o) => o.fast)).toFixed(1)} m/s)`);
ok(t('through') / t('looks') < 0.05, `they find their way round people: on top of somebody in ${(100 * t('through') / t('looks')).toFixed(1)}% of looks`);
ok(t('quiet') > t('late') * 0.7, `three quarters of a minute on, most are quiet (${(100 * t('quiet') / Math.max(1, t('late'))).toFixed(0)}%)`);
const near = A.flatMap((o) => { const L = o.S.list.filter((h) => !h.gone && h.fright <= 0); return L.length < 3 ? [] : L.map((h) => Math.min(...L.filter((v) => v !== h).map((v) => Math.hypot(v.x - h.x, v.z - h.z)))); }).sort((a, b) => a - b);
ok(!near.length || near[near.length >> 1] < 16, `and have found each other: the next one is ${near.length ? near[near.length >> 1].toFixed(0) : '-'} m off, as a rule`);
ok(fight(9, true).sum === fight(9, false).sum, 'the battle goes the same whether anybody is looking at them or not');
{ const b = battleFromArmies({ seed: 1, mine: army(['cavalry']), theirs: army(['cavalry']), heightAt: () => 0 }); b.setTown(null); const S = new Strays(); S.heed(b, b.player); ok(!S.list.length, "the player's own horse is another matter"); }
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
