// War elephants: they walk through what stands in front of them, horses will not face them, wounds send them mad, and open ranks let them by.
//   node tools/elephant-test.mjs
import { Battle, TEAM, standardBattle } from '../src/battle/sim.js';
import { battleFromArmies, battleOutcome } from '../src/battle/scenario.js';
let bad = 0; const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? `  (${note})` : ''}`); if (!ok) bad++; };
const DT = 1 / 60;
function field({ seed = 1, foe = 'legionary', m = 40, cols = 10, rank = 1.1, spacing = 0.95, foeOrder = 'hold', order = 'charge', secs = 60, n = 5, before, during }) {
  const b = new Battle({ seed }); b.addPlayer(0, -120, 0); b.player.hp = 1e9;
  const u = b.addUnit({ team: TEAM.GAUL, name: 'e', type: 'elephant', count: n, cols: 5, x: 0, z: 40, facing: Math.PI, spacing: 7.5, rankSpacing: 9 }), f = b.addUnit({ team: TEAM.ROME, name: 'f', type: foe, count: m, cols, x: 0, z: -20, facing: 0, spacing, rankSpacing: rank });
  u.awake = f.awake = true; u.led = true; u.order = order; f.order = foeOrder; before?.(b, u, f);
  const got = { b, u, f, mad: 0, slain: 0, driver: 0, tossed: 0, thrown: 0, charge: 0, when: 0, near: 99 };
  for (let t = 0; t < secs && !b.result; t += DT) {
    b.step(DT); during?.(b, u, f, t);
    for (const x of b.events) { if (x.type === 'beast') { if (x.what === 'mad') { got.mad++; got.when ||= t; } if (x.what === 'slain') got.slain++; if (x.what === 'driver') got.driver++; if (x.what === 'charge') got.charge++; } if (x.type === 'impact' && x.beast) got.tossed++; if (x.type === 'throw' && x.a.beast) got.thrown++; }
    b.events.length = 0; got.near = Math.min(got.near, ...u.agents.map((a) => Math.min(...f.agents.filter((o) => !o.dead).map((o) => Math.hypot(a.x - o.x, a.z - o.z)))));
  }
  got.time = b.time; got.dead = f.start - f.agents.filter((a) => !a.dead).length; got.down = u.agents.filter((a) => a.dead).length; got.routed = f.routed; got.nan = b.agents.filter((a) => !Number.isFinite(a.x + a.z + a.yaw + a.hT)).length; return got;
}
const mean = (o, f, n = 6) => { let s = 0; for (let i = 1; i <= n; i++) s += f(field({ ...o, seed: i })); return s / n; };
if (process.argv[2] === 'look') {
  const part = (process.argv[3] || '0/1').split('/').map(Number);
  for (const [name, o] of Object.entries({ 'legionaries stand': {}, 'open ranks': { before: (b, u, f) => b.setOpen(f, true) }, 'legionaries charge': { foeOrder: 'charge' }, spears: { foe: 'levy' }, tribesmen: { foe: 'tribesman', m: 46, foeOrder: 'charge' }, archers: { foe: 'archer', m: 24, cols: 12, foeOrder: 'advance' }, skirmishers: { foe: 'skirmisher', m: 30, foeOrder: 'advance' }, cavalry: { foe: 'cavalry', m: 16, cols: 7, spacing: 2, rank: 3.4, foeOrder: 'charge' }, 'two cohorts': { m: 80, cols: 20 } }).filter((_, i) => i % part[1] === part[0]))
    { const L = [1, 2, 3, 4, 5, 6].map((seed) => field({ ...o, seed, secs: 90 })), avg = (f) => (L.reduce((s, r) => s + f(r), 0) / L.length).toFixed(1); console.log(name.padEnd(20), 'men lost', avg((r) => r.dead), 'of', L[0].f.start, '| routed', L.filter((r) => r.routed).length, '| elephants down', avg((r) => r.down), 'mad', avg((r) => r.mad), 'at', avg((r) => r.when), 's | tossed', avg((r) => r.tossed), 'thrown', avg((r) => r.thrown), 'time', avg((r) => r.time)); }
  process.exit(0);
}

const stand = {}, open = { before: (b, u, f) => b.setOpen(f, true) };
{
  const g = field({}); check('they come on, and break into a run', g.charge >= 1); check('and men are thrown about', g.tossed > 15, g.tossed); check('the men on their backs throw javelins', g.thrown > 25, g.thrown); check('nothing falls off the edge of arithmetic', g.nan === 0);
  const a = mean(stand, (r) => r.dead), o = mean(open, (r) => r.dead); check('a cohort in close order loses a great many men to them', a > 9, a.toFixed(1)); check('in open order it loses a good deal fewer', o < a * 0.72, `${o.toFixed(1)} against ${a.toFixed(1)}`);
  check('and more often drives them mad', mean(open, (r) => r.mad) > mean(stand, (r) => r.mad), `${mean(open, (r) => r.mad).toFixed(1)} against ${mean(stand, (r) => r.mad).toFixed(1)}`);
}
{
  const c = field({ foe: 'cavalry', m: 16, cols: 7, spacing: 2, rank: 3.4, foeOrder: 'charge', secs: 25, order: 'hold' }); check('horses will not go up to them', c.near > 1.9 && c.down === 0, c.near.toFixed(1) + ' m');
  const j = field({ foe: 'skirmisher', m: 30, foeOrder: 'advance', secs: 90 }); { const d = mean({ foe: 'skirmisher', m: 30, foeOrder: 'advance', secs: 90 }, (r) => r.dead, 4); check('light javelinmen lose fewer than a cohort does', d < 13, d.toFixed(1)); } check('and in the end the javelins tell', j.mad + j.down > 0, `${j.mad} mad, ${j.down} down`);
}
{ // a wounded one, and its own side
  let hurt = 0, slain = 0, off = 0, mad = 0, over = 0; const seeds = [1, 2, 3, 4, 5, 6];
  for (const seed of seeds) { let u, own; const r = field({ seed, n: 1, order: 'hold', secs: 24, before: (B, U) => { u = U; own = B.addUnit({ team: TEAM.GAUL, name: 'o', type: 'tribesman', count: 40, cols: 10, x: 0, z: 50, facing: Math.PI }); own.led = true; own.awake = true; }, during: (B, U, F, t) => { const a = U.agents[0]; if (t > 1 && !a.mad && !a.dead) B.herd.hurt(a, F.agents[0], 40, 'rear', 'fire'); } });
    const a = u.agents[0]; mad += r.mad; slain += r.slain; hurt += own.agents.filter((o) => o.dead || o.hp < o.maxHp).length; off += a.gone || a.dead || Math.hypot(a.x, a.z - 40) > 20 ? 1 : 0; over += u.routed && u.alive === 0 ? 1 : 0; }
  check('enough burning arrows send one mad', mad === seeds.length, `${mad} of ${seeds.length}`); check('and then its friends are no safer than its enemies', hurt >= 6, `${hurt} of its own hurt in ${seeds.length}, ${slain} put down by their drivers`); check('it leaves the field, or its driver ends it', off >= 5, off); check('and the unit is no more', over === seeds.length, over);
  const d = field({ n: 2, order: 'hold', secs: 3, during: (B, U, F, t) => { if (t > 1) B.herd.struck({ mine: true, head: true }, U.agents[0], B.player, 40, true); } }); check('its driver can be shot off its neck, once', d.driver === 1 && !d.u.agents[0].driver);
}
{ // whole battles, with them on either side
  const side = (l, men, name) => ({ name, colour: '#888', units: l.map((type, i) => ({ type, men: men[i], xp: 0, name: `${type} ${i}` })) });
  let done = 0, nan = 0, back = 0, sent = 0; for (let seed = 1; seed <= 3; seed++) for (const flip of [false, true]) {
    const A = side(['legionary', 'legionary', 'elephant', 'cavalry'], [40, 40, 40, 16], 'A'), B = side(['tribesman', 'tribesman', 'archer', 'tribesman'], [46, 46, 24, 46], 'B'), b = battleFromArmies({ seed, mine: flip ? B : A, theirs: flip ? A : B });
    b.order('charge'); for (let t = 0; t < 420 && !b.result; t += 1 / 30) { b.step(1 / 30); b.events.length = 0; }
    if (b.result) done++; nan += b.agents.filter((a) => !Number.isFinite(a.x + a.z + a.yaw)).length; const h = b.units.find((u) => u.beasts); if (h.start === 5) sent++; const out = battleOutcome(b), row = [...out.mine, ...out.theirs].find((r) => r.ref.type === 'elephant'); if (row.start === 40 && row.men <= 40 && row.men >= 0) back++;
  }
  check('battles with them are fought to an end', done === 6, `${done} of 6`); check('no arithmetic is lost', nan === 0); check('forty men bring five of them', sent === 6); check('and are counted again afterwards', back === 6);
}
{ const f = () => { const b = field({ seed: 9, secs: 25 }).b; return b.agents.map((a) => a.x.toFixed(4) + a.hp.toFixed(2)).join(); }; check('the same battle is the same twice', f() === f()); const g = () => { const b = standardBattle({ seed: 5 }); for (let t = 0; t < 12; t += DT) b.step(DT); return b.herd; }; check('and a battle without them never thinks of them', !g()); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
