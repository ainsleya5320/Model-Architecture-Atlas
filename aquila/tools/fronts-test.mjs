// Companies told to charge each take a stretch of the enemy, keep their ranks, go round their friends and fall in again after a win.
//   node tools/fronts-test.mjs
import { Battle, TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { muster } from '../src/battle/muster.js';
let bad = 0; const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? `  (${note})` : ''}`); if (!ok) bad++; };
const DT = 1 / 60, gone = (a) => a.dead || a.gone || a.routing;
const field = (seed, mine, theirs) => {
  const b = new Battle({ seed }); b.addPlayer(0, -115, 0); b.player.hp = 1e9; const put = (team, z, facing) => ([type, count, x, dz = 0, cols = 10]) => b.addUnit({ team, name: type, type, count, cols, x, z: z + dz, facing });
  const u = mine.map(put(TEAM.ROME, -30, 0)), e = theirs.map(put(TEAM.GAUL, 30, Math.PI)); for (const v of e) v.awake = true; return { b, u, e };
};
const run = (b, secs, each) => { for (let t = 0; t < secs && !b.result; t += DT) { b.step(DT); b.events.length = 0; each?.(t); } };
/** Of the men on their feet, how many stand among another company's rather than their own; and of the riders at a trot or better, how many among their own foot. */
const muddle = (b, S) => { const L = b.agents.filter((a) => !gone(a) && !a.isPlayer && a.unit); for (const a of L) { let own = 0, other = 0, foot = 0; for (const c of L) if (c !== a && c.team === a.team && (c.x - a.x) ** 2 + (c.z - a.z) ** 2 < 3.61) { if (c.unit === a.unit) own++; else other++; if (!c.mounted) foot++; } S.n++; if (other >= 2 && other >= own) S.mixed++; if (a.mounted && a.speed > 3) { S.riders++; if (foot >= 2) S.over++; } } };

{ // two against two, both of ours nearer the same one of theirs
  const { b, u, e } = field(3, [['legionary', 40, -4], ['legionary', 40, 9]], [['tribesman', 40, 2], ['tribesman', 40, 19]]); b.order('charge', u); let early = null; run(b, 21, (t) => { if (!early && t > 1) early = u.map((v) => v.course?.e); });
  check('two companies take one each', early[0] && early[1] && early[0] !== early[1]); check('and are at grips with them', u.every((v) => v.engaged));
}
{ // five on to one: some have to wait, and wait in their ranks
  const { b, u, e } = field(4, [['legionary', 40, -34], ['legionary', 40, -17], ['legionary', 40, 0], ['legionary', 40, 17], ['legionary', 40, 34]], [['heavy', 40, 0]]); for (const a of e[0].agents) a.hp = a.maxHp = 5000; b.breather.on = false; e[0].baseMorale = 400; b.order('charge', u); run(b, 26);
  const spare = u.filter((v) => v.course?.spare && !v.engaged); check('five on one: there is not room for all of them', spare.length >= 1 && spare.length <= 3, `${spare.length} standing by`);
  const s = {}, off = spare.map((v) => v.agents.reduce((n, a) => { b.slotPos(v, a.slot, s); return n + Math.hypot(a.x - s.x, a.z - s.z) / v.agents.length; }, 0)); check('they stand by in their ranks', off.every((d) => d < 1.6), off.map((d) => d.toFixed(1)).join(' '));
  check('near at hand and out of the way', spare.every((v) => { const d = Math.hypot(v.cx - e[0].cx, v.cz - e[0].cz); return d > 7 && d < 34; }));
}
{ // told to go for one and no other, they all do
  const { b, u, e } = field(6, [['legionary', 40, -12], ['legionary', 40, 6]], [['tribesman', 40, -14], ['tribesman', 40, 14]]); b.setOn(u, e[1]); run(b, 4); check('set on one of them, both go for him', u.every((v) => v.order === 'advance' || v.course?.e === e[1])); run(b, 14); check('and get there', u.every((v) => !v.course || v.course.e === e[1] || e[1].routed));
}
{ // after a win: ranks first
  const { b, u, e } = field(7, [['legionary', 40, 0]], [['levy', 24, 0], ['tribesman', 40, 0, 55]]); e[1].order = 'hold'; e[0].baseMorale = 30; b.order('charge', u); let form = 0, best = 99; const s = {};
  run(b, 70, () => { const C = u[0].course; if (e[0].routed && C?.phase === 'form') form++; if (e[0].routed && C && C.e === e[1] && C.far && !u[0].engaged) { const L = u[0].agents.filter((a) => !gone(a)); best = Math.min(best, L.reduce((n, a) => { b.slotPos(u[0], a.slot, s); return n + Math.hypot(a.x - s.x, a.z - s.z) / L.length; }, 0)); } });
  check('when he is broken they fall in again', form > 20, `${(form / 60).toFixed(1)} s`); check('and go on to the next in their ranks', best < 1.4, `${best.toFixed(2)} m from their places`);
}
{ // whole battles
  const S = { n: 0, mixed: 0, riders: 0, over: 0 }; let done = 0; for (let seed = 1; seed <= 4; seed++) { const m = muster({ kind: 'field', foes: 160, men: 160, weather: 'fair' }), b = battleFromArmies({ seed, mine: m.mine, theirs: m.theirs, enemyAttacks: true, moraleBonus: m.moraleBonus }); b.lead(); b.player.z = -120; let n = 0; b.order('hold'); run(b, 9); b.order('charge'); run(b, 230, () => { if (b.melee && ++n % 60 === 0) muddle(b, S); }); if (b.result) done++; }
  check('whole battles are fought to an end', done === 4, `${done} of 4`); check('and companies keep to themselves', S.mixed < S.n * 0.065, `${((100 * S.mixed) / S.n).toFixed(1)}% among somebody else's men; it used to be 8.5%`); check('horse do not ride over their own foot', S.over < S.riders * 0.085, `${((100 * S.over) / S.riders).toFixed(1)}%`);
}
{ const f = () => { const { b, u } = field(5, [['legionary', 40, 0], ['cavalry', 16, 25]], [['tribesman', 40, 0], ['noble', 30, 16]]); b.order('charge', u); run(b, 25); return b.agents.map((a) => a.x.toFixed(4) + a.hp.toFixed(2)).join(); }; check('the same battle is the same twice', f() === f()); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
