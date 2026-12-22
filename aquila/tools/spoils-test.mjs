// Battle honours and prisoners in the campaign rules. usage: npm run spoils
import * as R from '../src/campaign/rules.js';
import { PLAYER, UNITS } from '../src/campaign/data.js';
let bad = 0; const ok = (name, yes, more = '') => { console.log(`${yes ? 'ok ' : 'BAD'} ${name}  ${more}`); if (!yes) bad++; };
/** Rome's army beats another power's on the road; `win` false has Rome lose. */
const fought = (win = true, best = true, chiefFell = false) => {
  const s = R.newCampaign(5), cap = s.towns.findIndex((t) => t.owner === 1 && t.units.length > 3), node = s.towns.length ? cap : 0;
  const mk = (f, kind, n) => ({ id: s.nextId++, f, at: node, from: node, units: Array.from({ length: n }, () => R.makeUnit(s, kind)) });
  const a = mk(PLAYER, 'legion', 4), d = mk(1, s.towns[cap].units[0].kind, 4); s.armies.push(a, d);
  const ctx = { kind: 'field', attacker: PLAYER, defender: 1, att: a.units, def: d.units, to: node, from: node, attArmy: a.id, defArmy: d.id, walls: 0 };
  for (const [us, f] of [[a.units, PLAYER], [d.units, 1]]) { for (const u of s.towns.flatMap((t) => t.units)) if (s.towns.some((t) => t.owner === f && t.units.includes(u))) delete u.gen; us[1].gen = R.makeGeneral(s, f, 3); }
  const some = (us, k) => us.map((u) => Math.round(u.men * k)), hero = a.units[2];
  const res = R.applyBattle(s, ctx, { attackerWon: win, best: win && best ? hero.id : null, chiefFell, att: some(a.units, win ? 0.8 : 0.3), def: some(d.units, win ? 0.3 : 0.8) });
  return { s, res, hero, mine: a.units[1].gen, theirs: R.generalsOf(s, 1).length };
};
{ const { s, res, hero } = fought(); ok('the best unit earns an honour', hero.honours?.length === 1, hero.honours?.[0]); ok('prisoners are taken', res.prisoners?.n > 15, JSON.stringify(res.prisoners));
  ok('the campaign can still be saved', JSON.parse(JSON.stringify(s)).towns.length === s.towns.length); }
ok('a lost battle takes none', !fought(false).res.prisoners); ok('no honour when officers settle it', !fought(true, false).hero.honours);
{ const w = fought(true, true, true), l = fought(false, true, true); ok('a commander killed on the field is dead, won or lost', w.theirs === 0 && l.theirs === 0, `${w.theirs} ${l.theirs}`); ok('and yours is not', !!w.mine);
  ok('one who was not killed may live', Array.from({ length: 1 }, () => fought(false).theirs)[0] === 1); }
for (const how of ['sell', 'ransom', 'free']) {
  const { s, res } = fought(); s.treasury[1] = 5000; const hurt = s.towns.filter((t) => t.owner === 1)[0].units[0]; hurt.men = 5;
  const was = [s.treasury[0], s.treasury[1], s.standing[1][0]], n = R.settlePrisoners(s, res.prisoners, how), d = [s.treasury[0] - was[0], s.treasury[1] - was[1], s.standing[1][0] - was[2]];
  ok(how, d[0] === n && d[1] === (how === 'ransom' ? -n : 0) && (how === 'sell' ? d[2] < 0 && hurt.men === 5 : d[2] > 0 && hurt.men > 5) && hurt.men <= UNITS[hurt.kind].men, `treasury ${d[0]}, theirs ${d[1]}, regard ${d[2]}, a thin unit of theirs now ${hurt.men}`);
}
{ const { s, res } = fought(); s.treasury[1] = 10; ok('a poor power cannot pay a ransom', !R.prisonerTerms(s, res.prisoners).payer); }
{ const { s, res } = fought(); ok('rebels have no one to ransom them', !R.prisonerTerms(s, { from: 5, n: res.prisoners.n }).thanks); }
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
