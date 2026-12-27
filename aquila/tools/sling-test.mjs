// Slingers: they outrange a bow, rain hardly matters to them, lead goes through armour and not through shields, and horse rides them down.
import { Battle, TEAM, STATS, ARRAY } from '../src/battle/sim.js';
import { WEATHER } from '../src/world/weather.js';
const fail = [], check = (n, ok, got = '') => { if (!ok) fail.push(n); console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${got === '' ? '' : `  (${got})`}`); };
/** Shooters against a line that stands and takes it, over so many seconds. */
function range({ type = 'slinger', foe = 'legionary', gap = 60, secs = 60, seed = 1, weather = 'fair', order = 'hold', foeOrder = 'hold', n = 24, m = 40, wall = false }) {
  const b = new Battle({ seed }); if (weather !== 'fair') b.setWeather(WEATHER[weather]);
  b.addPlayer(0, -100, 0); b.player.hp = 1e9;
  const u = b.addUnit({ team: TEAM.ROME, name: 'S', type, count: n, ...ARRAY[type], x: 0, z: 0, facing: 0 }), e = b.addUnit({ team: TEAM.GAUL, name: 'E', type: foe, count: m, ...(ARRAY[foe] || { cols: 12, spacing: 0.95, rankSpacing: 1.1 }), x: 0, z: gap, facing: Math.PI });
  e.awake = true; b.order(order, [u]); let ran = secs, shots = 0, hits = 0, blocks = 0, harm = 0, lead = 0;
  for (let t = 0; t < secs * 60 && !b.result; t++) { if (!e.routed) e.order = wall ? 'wall' : foeOrder; b.step(1 / 60); for (const x of b.events) { if (x.type === 'loose') shots++; if (x.missile && x.type === 'wound') { hits++; harm += x.dmg; } if (x.missile && x.type === 'block') blocks++; if (x.lead) lead++; } b.events.length = 0; if (ran === secs && e.routed) ran = t / 60; }
  return { b, u, e, ran, shots, hits, blocks, harm, lead, left: u.alive, foeLeft: e.alive, broke: u.routed || u.alive === 0 ? 1 : 0 };
}
const many = (o, k = 6) => { const r = { ran: 0, shots: 0, hits: 0, blocks: 0, harm: 0, lead: 0, foeLeft: 0, left: 0, broke: 0 }; for (let s = 1; s <= k; s++) { const g = range({ ...o, seed: s }); for (const q in r) r[q] += g[q] / k; } return r; };
const S = many({}), A = many({ type: 'archer' });
check('slingers shoot', S.shots > 200, S.shots.toFixed(0)); check('what they shoot is lead', S.lead > 0 && A.lead === 0);
const per = (r) => r.harm / r.hits;
check('a hit on a man in armour hurts more than an arrow does', per(S) > per(A) * 1.15, `${per(S).toFixed(1)} against ${per(A).toFixed(1)}`); check('and there are not many more of them', S.hits < A.hits * 1.3, `${S.hits.toFixed(0)} against ${A.hits.toFixed(0)}`);
const St = many({ foe: 'tribesman', m: 46 }), At = many({ foe: 'tribesman', m: 46, type: 'archer' });
check('on a bare chest, less', per(St) < per(At), `${per(St).toFixed(1)} against ${per(At).toFixed(1)}`); check('so bowmen break such men sooner', At.ran < St.ran - 5, `${At.ran.toFixed(0)} s against ${St.ran.toFixed(0)}`);
const W = many({ wall: true }); check('a shield wall stops most of it', W.hits < S.hits * 0.75, `${W.hits.toFixed(0)} against ${S.hits.toFixed(0)}`);
check('they reach where a bow does not', range({ gap: 88, secs: 20 }).shots > 0 && range({ gap: 88, secs: 20, type: 'archer' }).shots === 0);
check('and in the rain too', range({ gap: 80, secs: 20, weather: 'rain' }).shots > 0 && range({ gap: 80, secs: 20, weather: 'rain', type: 'archer' }).shots === 0);
const one = range({ secs: 150, m: 46 }); check('the bag runs out', one.shots <= 24 * 28, one.shots);
const H = many({ foe: 'cavalry', m: 16, gap: 60, secs: 80, foeOrder: 'charge' }, 4), Ha = many({ foe: 'cavalry', m: 16, gap: 60, secs: 80, foeOrder: 'charge', type: 'archer' }, 4);
check('horse rides them down, as it does bowmen', H.broke === 1 && H.foeLeft > 12 && Ha.broke === 1, `${H.left.toFixed(1)} of 24 left and running, ${H.foeLeft.toFixed(1)} of 16 horse`);
check('nothing sticks in the ground', range({ secs: 30 }).b.stuck.length === 0);
console.log(fail.length ? `${fail.length} FAILED` : 'all well'); process.exit(fail.length ? 1 : 0);
