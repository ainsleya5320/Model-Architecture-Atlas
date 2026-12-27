// Open order: less falls on a man, he fights the worse for it, and nobody is caught in it who can help it.
import { Battle, TEAM, ARRAY } from '../src/battle/sim.js';
const fail = [], check = (n, ok, got = '') => { if (!ok) fail.push(n); console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${got === '' ? '' : `  (${got})`}`); };
function field({ seed, foe = 'archer', gap = 60, open = true, secs = 45, stuck = false, foeOrder = 'hold', n = 24 }) {
  const b = new Battle({ seed }); b.addPlayer(0, -100, 0); b.player.hp = 1e9;
  const u = b.addUnit({ team: TEAM.ROME, name: 'L', type: 'legionary', count: 40, cols: 12, x: 0, z: 0, facing: 0 }), e = b.addUnit({ team: TEAM.GAUL, name: 'E', type: foe, count: n, ...(ARRAY[foe] || { cols: 12 }), x: 0, z: gap, facing: Math.PI });
  b.order('hold', [u]); for (const a of u.agents) a.ammo = 0; const was = [u.cols, u.spacing, u.rankSpacing]; if (open) b.openRanks([u]);
  if (stuck) b.pressed = () => false; // (nobody tells them to close up)
  let hits = 0, shut = -1, near = 0; for (let t = 0; t < secs && !b.result; t += 1 / 60) { e.awake = true; if (!e.routed) e.order = foeOrder; b.step(1 / 60); for (const x of b.events) if (x.missile && (x.type === 'wound' || x.type === 'block') && x.b.unit === u) hits++; b.events.length = 0; if (open && shut < 0 && !u.open) { shut = t; near = Math.hypot(e.cx - u.cx, e.cz - u.cz); } }
  return { b, u, e, hits, shut, near, was, left: u.alive, foeLeft: e.alive, width: Math.max(...u.agents.filter((a) => !a.dead).map((a) => a.x)) - Math.min(...u.agents.filter((a) => !a.dead).map((a) => a.x)) };
}
const sum = (o, f, k = 6) => { let s = 0; for (let i = 1; i <= k; i++) s += f(field({ ...o, seed: i })); return s / k; };
for (const foe of ['archer', 'slinger']) { const o = sum({ foe }, (r) => r.hits), c = sum({ foe, open: false }, (r) => r.hits); check(`fewer ${foe === 'archer' ? 'arrows' : 'shot'} find an open company`, o < c * 0.7 && o > c * 0.25, `${o.toFixed(0)} against ${c.toFixed(0)}`); }
{ const w = field({ seed: 1, secs: 12 }).width, c = field({ seed: 1, secs: 12, open: false }).width; check('it is wider, but not by so much that it runs into its neighbours', w > c * 1.2 && w < c * 1.75, `${w.toFixed(1)} m against ${c.toFixed(1)}`); }
{ const r = field({ foe: 'tribesman', n: 46, gap: 60, foeOrder: 'charge', secs: 20, seed: 2 }); check('they close up before the enemy arrives', r.shut > 0 && r.near > 18, `at ${r.near.toFixed(0)} m`); check('and are as they were', Math.abs(r.u.spacing - r.was[1]) < 1e-9 && Math.abs(r.u.rankSpacing - r.was[2]) < 1e-9 && Math.abs(r.u.cols - r.was[0]) <= 1); }
{ const H = { foe: 'cavalry', n: 20, gap: 60, foeOrder: 'charge', secs: 70 }, lost = (r) => 40 - r.left, caught = sum({ ...H, stuck: true }, lost, 10), well = sum({ ...H, open: false }, lost, 10); check('horse make a mess of men caught open', caught > well * 1.5 + 0.5, `${caught.toFixed(1)} lost against ${well.toFixed(1)}`); }
{ const r = field({ seed: 1, secs: 2 }), { b, u } = r; check('a second word closes them', b.openRanks([u]).on === false && !u.open); b.openRanks([u]); b.order('wall', [u]); b.step(1 / 60); check('and so does a shield wall', !u.open); }
{ const b = new Battle({ seed: 3 }); b.addPlayer(0, -100, 0); const u = b.addUnit({ team: TEAM.ROME, name: 'L', type: 'legionary', count: 40, cols: 12, x: 0, z: 0, facing: 0 }), h = b.addUnit({ team: TEAM.ROME, name: 'H', type: 'cavalry', count: 16, ...ARRAY.cavalry, x: 30, z: 0, facing: 0 }); b.addUnit({ team: TEAM.GAUL, name: 'E', type: 'tribesman', count: 46, cols: 12, x: 0, z: 24, facing: Math.PI }); b.step(1 / 60);
  const r = b.openRanks(); check('not with the enemy on top of them', !u.open && r.near === 1); check('and never horse', !h.open); }
{ let on = 0, off = 0, bad = 0; for (let s = 1; s <= 3; s++) { const b = new Battle({ seed: s }); b.addPlayer(0, -60, 0); b.player.hp = 1e9;
  for (const x of [-24, 0, 24]) b.addUnit({ team: TEAM.ROME, name: 'A', type: 'archer', count: 24, ...ARRAY.archer, x, z: -14, facing: 0 }); for (const x of [-18, 0, 18]) b.addUnit({ team: TEAM.GAUL, name: 'G', type: 'tribesman', count: 40, cols: 12, x, z: 48, facing: Math.PI });
  b.enemyDefends = true; b.lead(); b.order('hold'); for (let t = 0; t < 60 && !b.result; t += 1 / 60) { b.step(1 / 60); for (const e of b.events) if (e.type === 'ranks') e.on ? on++ : off++; b.events.length = 0; for (const u of b.units) if (u.open && u.order === 'charge') bad++; } }
  check('an enemy commander under arrows opens his ranks', on >= 3, on); check('and closes them to come on', off >= on - 3 && bad <= off, `${off} closed`); }
console.log(fail.length ? `${fail.length} FAILED` : 'all well'); process.exit(fail.length ? 1 : 0);
