// Checks the running of the realm headless: the builders' list, companies for hire, hoards that leak, and winter. Usage: npm run realm
import * as R from '../src/campaign/rules.js';
import { march } from '../src/campaign/ai.js';
import { UNITS, BUILDINGS, buildCost, TOWNS, LINKS, isTown } from '../src/campaign/data.js';
let bad = 0;
const check = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${name}${note === '' ? '' : '  ' + note}`); };
const fresh = (silver = 5000) => { const s = R.newCampaign(8); /* (a start in which no fever or fire falls on the towns looked at) */ s.treasury[0] = silver; for (const t of s.towns) t.unrest = -12; return s; };
{
  const s = fresh(), t = s.towns[0], b0 = { ...t.b }, before = s.treasury[0];
  check('the first order starts at once', R.orderBuild(s, 0, 'farms') && t.build?.key === 'farms' && s.treasury[0] === before - buildCost('farms', b0.farms));
  const paid = s.treasury[0]; R.orderBuild(s, 0, 'farms'); R.orderBuild(s, 0, 'temple');
  check('the rest wait and are not yet paid for', t.plan.join() === 'farms,temple' && s.treasury[0] === paid);
  R.orderBuild(s, 0, 'farms'); check('nothing can be ordered past its last level', R.planned(t, 'farms') <= BUILDINGS.farms.max, `farms ${R.planned(t, 'farms')}`);
  let seasons = 0; while ((t.build || t.plan) && seasons < 30) { s.turn++; R.beginTurn(s, 0); seasons++; }
  check('the whole list gets built, one thing after another', t.b.farms === b0.farms + 3 && t.b.temple === 1 && !t.plan, `${seasons} seasons`);
}
{
  const s = fresh(130), t = s.towns[0]; for (const u of t.units.splice(0)) s.towns[1].units.length < 8 && s.towns[1].units.push(u);
  t.plan = ['walls', 'temple']; t.b.walls = 1; s.treasury[0] = -100; R.beginTurn(s, 0); check('a list waits for the money', !t.build && t.plan.length === 2); s.treasury[0] = 5000; R.beginTurn(s, 0); check('and starts when it is there', t.build?.key === 'walls' && t.plan.length === 1);
  R.cancelBuild(s, 0); check('calling off the work in hand brings on the next', t.build?.key === 'temple' && !t.plan);
}
{
  const s = fresh(), t = s.towns[1], c = { id: 777, at: 1, kind: 'heavy', name: 'Spears for hire', xp: 2 }; s.companies = [c]; const silver = s.treasury[0], up = R.ledger(s, 0).upkeep, u = R.hire(s, 1, 777);
  check('a company joins the garrison at once, for its price', !!u && t.units.includes(u) && s.treasury[0] === silver - R.hireCost(c) && !s.companies.length, `${R.hireCost(c)} silver`);
  check('it does not march this season', u.mp === 0); check('and costs more to keep than such men raised at home', R.ledger(s, 0).upkeep - up > UNITS.heavy.upkeep, `${R.ledger(s, 0).upkeep - up} against ${UNITS.heavy.upkeep}`);
  u.men = 20; const own = t.units.find((x) => !x.merc); own.men = 20; R.beginTurn(s, 0); check('its losses are not made good, others’ are', u.men === 20 && own.men > 20 && u.mp > 0);
  s.towns[1].units = [u, R.makeUnit(s, 'heavy', 15)]; check('it does not share its ranks', R.mergeGain(s, { town: 1 }) === -1);
  s.treasury[0] = -5000; s.towns[0].units = []; R.beginTurn(s, 0); check('unpaid, it is the first to go', !t.units.includes(u));
}
{
  const s = fresh(2000), a = R.ledger(s, 0); s.treasury[0] = 12500; const b = R.ledger(s, 0); check('a hoard leaks, a purse does not', a.waste === 0 && b.waste === 800 && b.net === a.net - 800);
  let most = 0; for (let t = 0; t < 400; t++) { s.turn++; R.marketTurn(s); most = Math.max(most, s.companies.length); if (s.companies.some((c) => !UNITS[c.kind] || !TOWNS[c.at])) bad++; } check('companies come and go', most > 3 && most <= R.HIRE.most, `up to ${most} at once`);
}
{
  const out = (turn, at) => { const s = fresh(); s.turn = turn; const units = [R.makeUnit(s, 'legion'), R.makeUnit(s, 'legion')]; s.armies = [{ id: 999, f: 0, at, from: 0, units }]; R.beginTurn(s, 0); return units.reduce((n, u) => n + u.men, 0); };
  const s = fresh(), near = LINKS[0].find((l) => !isTown(l.to)).to; let far = -1; for (let n = TOWNS.length; far < 0; n++) if (R.supplyTown(s, { f: 0, at: n }) < 0) far = n;
  check('winter takes one man in eight from an army far from home', out(4, far) === 70, `${out(4, far)} of 80`); check('and none in other seasons, or near a town of its own', out(5, far) === 80 && out(4, near) === 80);
  let calm = 0, lost = 0, summer = 0; for (let k = 0; k < 200; k++) for (const turn of [3, 5]) { const s = R.newCampaign(k * 31 + 1); s.turn = turn; const u = [R.makeUnit(s, 'legion')]; const n = R.crossing(s, { f: 0, at: 0, units: u }); if (turn === 5) summer += n; else if (n) lost++; else calm++; }
  check('winter crossings are a gamble, summer ones are not', summer === 0 && lost > 60 && lost < 120, `${lost} of 200 met storms`);
}
{
  const s = fresh(); s.towns[0].plan = ['farms']; const old = JSON.parse(JSON.stringify(s)); delete old.companies; for (const t of old.towns) delete t.plan; const m = R.migrate(old); check('a save from before all this still loads', Array.isArray(m?.companies)); R.marketTurn(m); R.beginTurn(m, 0);
}
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
