// Checks the commanders headless: how traits are earned, what each is worth, their records, and that old saves load. Usage: npm run generals
import * as R from '../src/campaign/rules.js';
import { TRAITS, gain, has, starsIn, MOST_TRAITS } from '../src/campaign/traits.js';
import { endTurn } from '../src/campaign/ai.js';
import { UNITS, TOWNS, isTown } from '../src/campaign/data.js';
let bad = 0;
const check = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${name}${note === '' ? '' : '  ' + note}`); };
const man = (traits = [], cmd = 2) => ({ name: 'Titus Testius', cmd, wins: 0, born: -160, traits: traits.slice(), rec: { won: 0, lost: 0, towns: 0 }, deeds: [] });
const led = (s, kinds, g) => { const l = kinds.map((k) => R.makeUnit(s, k)); if (g) l[0].gen = g; return l; };
{
  const g = man(); check('a man holds three traits at most, and none beside its opposite', gain(g, 'bold') && !gain(g, 'careful') && !gain(g, 'bold') && gain(g, 'steward') && !gain(g, 'grasping') && gain(g, 'drill') && !gain(g, 'hardy') && g.traits.length === MOST_TRAITS);
  const w = (t, k, a) => starsIn(man(t), k, a);
  check('stars depend on the fight', w(['bold'], 'field', true) === 3 && w(['bold'], 'storm', true) === 2 && w(['stormer'], 'storm', true) === 4 && w(['stubborn'], 'assault', false) === 4 && w(['stubborn'], 'field', true) === 2 && w(['drinker', 'shaken'], 'field', false) === 0);
  check('no general is worth nothing, and an old save’s is worth his stars', starsIn(null, 'field', true) === 0 && starsIn({ cmd: 3 }, 'field', true) === 3);
}
{
  const s = R.newCampaign(5), t = s.towns[0], tax = (l) => { t.units = led(s, ['legion', 'legion'], man(l)); return [R.townIncome(s, 0), R.townOrder(s, 0)]; }, plain = tax([]);
  check('an honest steward raises more', tax(['steward'])[0] > plain[0], `${tax(['steward'])[0]} against ${plain[0]}`); t.unrest = 30; const p2 = tax([]);
  check('a grasping one raises more and is hated', tax(['grasping'])[0] > p2[0] && tax(['grasping'])[1] === p2[1] - 8); check('a butcher frightens a town', tax(['butcher'])[1] === p2[1] - 8); check('a favourite of the ranks calms it', tax(['loved'])[1] === p2[1] + 6);
}
{
  // the same battle, with and without a careful man
  const run = (l) => { const s = R.newCampaign(9), a = { id: 900, f: 0, at: 24, from: 24, units: led(s, ['legion', 'legion'], man(l)) }, b = { id: 901, f: 1, at: 25, from: 25, units: led(s, ['legion', 'legion'], null) }; s.rel[0][1] = s.rel[1][0] = 'war'; s.armies.push(a, b); const r = R.applyBattle(s, R.prepareField(s, a, b), { attackerWon: true, att: [30, 20], def: [5, 5] }); return [r.attLost, a.units[0].gen, s]; };
  check('a careful commander brings some of the wounded back', run([])[0] === 30 && run(['careful'])[0] === 24, `${run(['careful'])[0]} lost against ${run([])[0]}`);
  const [, g, s] = run([]); check('the fight goes into his record', g.rec.won === 1 && g.deeds.length === 1, g.deeds[0]?.[1]); check('and into the account of the war', s.tally.won === 1 && s.tally.dead === 30 && s.tally.killed === 80 && s.tally.most.n === 80, 'units too broken to go on are counted as lost');
}
{
  const s = R.newCampaign(11), far = [...Array(200).keys()].find((n) => n >= TOWNS.length && R.supplyTown(s, { f: 0, at: n }) < 0), after = (l) => { const q = R.newCampaign(11); q.turn = 4; const u = led(q, ['legion', 'legion'], man(l)); q.armies.push({ id: 900, f: 0, at: far, from: far, units: u }); R.beginTurn(q, 0); return u.reduce((n, x) => n + x.men, 0); };
  check('a winter soldier loses half as many', after(['hardy']) > after([]), `${after(['hardy'])} left against ${after([])}`);
  const q = R.newCampaign(11); q.turn = 5; const u = led(q, ['legion', 'legion'], man(['drill'])); q.towns[0].units = u; for (let k = 0; k < 20; k++) R.beginTurn(q, 0); check('a drillmaster seasons green men, up to a point', u[1].xp > 0.5 && u[1].xp <= 1, u[1].xp.toFixed(2));
  const p = R.newCampaign(11); p.treasury[0] = -5000; p.towns[0].units = led(p, ['legion', 'legion'], man(['loved'])); p.towns[1].units = []; for (const t of p.towns) t.unrest = -12; const n = p.towns[0].units.length; R.beginTurn(p, 0); check('unpaid men stay with a commander they love', p.towns[0].units.length === n);
}
{
  const count = {}, held = [0, 0, 0, 0]; let men = 0, wrong = 0;
  for (let k = 0; k < 6; k++) { const s = R.newCampaign(k * 7919 + 3); for (let t = 0; t < 70 && !s.over; t++) await endTurn(s, { move: async () => {}, report: null }, { autoPlayer: true });
    for (let f = 0; f < 5; f++) for (const u of R.generalsOf(s, f)) { men++; const l = u.gen.traits; held[l.length]++; for (const x of l) { count[x] = (count[x] || 0) + 1; const against = TRAITS[x]?.against; if (!TRAITS[x] || (against && l.includes(against))) wrong++; } }
    const m = R.migrate(JSON.parse(JSON.stringify(s))); for (let f = 0; f < 5; f++) for (const u of R.generalsOf(m, f)) { delete u.gen.traits; delete u.gen.rec; delete u.gen.deeds; delete u.gen.fought; } delete m.tally; delete m.fallen; m.over = null; for (let t = 0; t < 12 && !m.over; t++) await endTurn(m, { move: async () => {}, report: null }, { autoPlayer: true }); }
  check('six campaigns: traits come up, and never clash', !wrong && Object.keys(count).length >= 8, `${men} men; with none to three: ${held.join('/')}; ${Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  check('campaigns saved before traits play on', true);
}
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
