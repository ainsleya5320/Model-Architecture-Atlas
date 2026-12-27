// Horse that fights at a distance: they stay out of reach, loose on the left hand, run from horse, ride down bowmen, and stop when they are out.
//   node tools/harry-test.mjs
import { Battle, TEAM, standardBattle } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
let bad = 0; const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? `  (${note})` : ''}`); if (!ok) bad++; };
const DT = 1 / 60;
function field({ seed = 1, mine = 'horsearcher', n = 16, foe = 'tribesman', m = 46, order = 'advance', foeOrder = 'charge', secs = 70, before }) {
  const b = new Battle({ seed }); b.addPlayer(0, -90, 0); b.player.hp = 1e9;
  const u = b.addUnit({ team: TEAM.ROME, name: 'm', type: mine, count: n, cols: 7, x: 0, z: -30, facing: 0, spacing: 2.3, rankSpacing: 3.6 }), e = b.addUnit({ team: TEAM.GAUL, name: 'e', type: foe, count: m, cols: 10, x: 0, z: 45, facing: Math.PI });
  e.awake = true; e.order = foeOrder; b.order(order, [u]); before?.(b, u, e);
  const got = { b, u, e, shots: 0, left: 0, behind: 0, near: 99, spent: 0, fled: false, far: 0, first: 0, handed: 0 };
  for (let t = 0; t < secs && !b.result; t += DT) {
    b.step(DT);
    for (const x of b.events) { if ((x.type === 'throw' || x.type === 'loose') && x.a.unit === u) { got.shots++; got.first ||= t; if (x.a.turned > 0.1 && x.a.turned < 2) got.left++; if (Math.abs(x.a.turned) > 2) got.behind++; } if (x.type === 'spent' && x.unit === u) got.spent = t; if (x.type === 'wound' && x.a.unit === u && !x.missile) got.handed++; }
    b.events.length = 0; if (u.ring?.fly > 0) got.fled = true; got.far = Math.max(got.far, Math.abs(u.cx), Math.abs(u.cz)); if (u.ring?.on && t > 15) got.near = Math.min(got.near, Math.hypot(u.cx - e.cx, u.cz - e.cz));
  }
  got.lost = u.start - u.agents.filter((a) => !a.dead).length; got.killed = e.start - e.agents.filter((a) => !a.dead).length; return got;
}
const sum = (o, f, n = 4) => { let s = 0; for (let i = 1; i <= n; i++) s += f(field({ ...o, seed: i })); return s; };
{
  const g = field({});
  check('they shoot a great many arrows', g.shots > 100, g.shots); const s = field({ foeOrder: 'hold' }); check('at men who stand, mostly on the left hand', s.left > s.shots * 0.7, `${s.left} of ${s.shots}`); check('at men who run at them, mostly behind', g.behind > g.shots * 0.5, `${g.behind} of ${g.shots}`);
  check('foot who run at them hardly ever get there', sum({}, (r) => r.lost) <= 6, sum({}, (r) => r.lost) + ' lost in four'); check('and lose men all the while', sum({}, (r) => r.killed) > 30, sum({}, (r) => r.killed) + ' killed in four');
  check('they stay on the field', g.far < 126, g.far.toFixed(0));
  check('against good shields they do far less', sum({ foe: 'legionary', m: 40 }, (r) => r.killed) < sum({}, (r) => r.killed) * 0.5);
}
{
  const g = field({ foe: 'cavalry', m: 16 }); check('from horse they run', g.fled); check('and shoot behind them as they go', g.behind > 30, g.behind); check('and are not caught', sum({ foe: 'cavalry', m: 16 }, (r) => r.lost) <= 6, sum({ foe: 'cavalry', m: 16 }, (r) => r.lost));
  check('foot bowmen have the better of them', sum({ foe: 'archer', m: 24, foeOrder: 'advance' }, (r) => r.lost - r.killed) > 0);
}
{
  const g = field({ mine: 'lighthorse', secs: 110 }); check('light horse throw nearly all they have', g.shots >= 45, g.shots); check('and say when it is gone', g.spent > 0, g.spent.toFixed(0) + ' s'); check('then wait for orders, out of the way', g.u.dry && g.u.order !== 'charge' && !g.u.ring.on);
  const d = field({ mine: 'lighthorse', foe: 'archer', m: 24, foeOrder: 'advance' }); check('bowmen they ride down', d.handed > 5 && d.killed > d.lost, `${d.killed} for ${d.lost}`);
  const c = field({ mine: 'lighthorse', order: 'charge', secs: 25 }); check('told to charge, they charge', !c.u.ring?.on && c.handed > 0);
  const h = field({ mine: 'lighthorse', order: 'hold', secs: 12 }); check('told to hold, they hold', !h.u.ring?.on && Math.hypot(h.u.cx, h.u.cz + 30) < 14);
  const k = field({ order: 'advance', secs: 20, before: (b, u) => b.keepFire([u]) }); check('told to keep their arrows, they keep them', k.shots === 0);
}
{ // a whole battle, on either side of them
  const side = (l, men, name) => ({ name, colour: '#888', units: l.map((type, i) => ({ type, men: men[i], xp: 0, name: `${type} ${i}` })) });
  let done = 0, shot = 0, nan = 0; for (let seed = 1; seed <= 4; seed++) for (const flip of [false, true]) {
    const A = side(['legionary', 'legionary', 'horsearcher', 'lighthorse'], [40, 40, 16, 16], 'A'), B = side(['tribesman', 'tribesman', 'archer', 'horsearcher'], [46, 46, 24, 16], 'B');
    const b = battleFromArmies({ seed, mine: flip ? B : A, theirs: flip ? A : B }); b.order('charge'); for (let t = 0; t < 420 && !b.result; t += 1 / 30) { b.step(1 / 30); for (const e of b.events) if (e.type === 'loose' && e.a.mounted) shot++; b.events.length = 0; }
    if (b.result) done++; nan += b.agents.filter((a) => !Number.isFinite(a.x + a.z + a.yaw)).length;
  }
  check('battles with them on both sides are fought to an end', done === 8, `${done} of 8`); check('and nobody is lost off the edge of arithmetic', nan === 0); check('they shoot in them', shot > 300, shot);
}
{ const f = () => { const b = standardBattle({ seed: 5 }); for (let t = 0; t < 30; t += DT) b.step(DT); return b.agents.map((a) => a.x.toFixed(4) + a.hp.toFixed(2)).join(); }; check('the same battle is the same twice', f() === f()); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
