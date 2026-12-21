// Headless check of the army rules: marches of more than a season, replacements in the field, merging, command, threats.
// usage: node tools/armies-test.mjs
import { TOWNS, UNITS, PLAYER, isTown, nodeName, LINKS } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { marchToward, continueMarches } from '../src/campaign/ai.js';

let bad = 0;
const ok = (cond, what) => { console.log(`${cond ? '  ok ' : '  !! '} ${what}`); if (!cond) bad++; };
const town = (name) => TOWNS.findIndex((t) => t.name === name);
const state = R.newCampaign(5);
const roma = town('Roma'), own = state.towns.map((t, i) => (t.owner === PLAYER ? i : -1)).filter((i) => i >= 0);
console.log('Rome holds', own.map((i) => TOWNS[i].name).join(', '), '| units in Roma', state.towns[roma].units.map((u) => u.kind + ':' + u.men).join(' '));

// (a wider Rome, so that there is somewhere far to go: every town within three roads of Roma, emptied)
{
  let ring = [roma]; const seen = new Set(ring);
  for (let d = 0; d < 3; d++) { const next = []; for (const i of ring) for (const l of LINKS[i]) { let n = l.to, from = i; while (!isTown(n)) { const m = LINKS[n].find((x) => x.to !== from).to; from = n; n = m; } if (!seen.has(n)) { seen.add(n); next.push(n); } } ring = next; }
  for (const i of seen) if (state.towns[i].owner !== PLAYER && !ring.includes(i)) { state.towns[i].owner = PLAYER; state.towns[i].units = []; delete state.towns[i].siege; }
  state.armies = state.armies.filter((x) => x.f === PLAYER);
}
// --- a march of more than a season
const far = TOWNS.map((_, i) => i).filter((i) => i !== roma).map((i) => ({ i, r: R.routeTo(state, PLAYER, roma, i) })).filter((x) => x.r).sort((a, b) => b.r.cost - a.r.cost);
console.log('routes found to', far.length, 'towns; farthest', far.slice(0, 3).map((x) => `${TOWNS[x.i].name} ${x.r.cost}`).join(', '));
const pick = far.find((x) => x.r.cost >= 5 && x.r.cost <= 9 && state.towns[x.i].owner !== PLAYER) || far[0];
const foot = state.towns[roma].units.filter((u) => !u.gen).slice(0, 2).map((u) => u.id);
const est = R.seasonsFor(state.towns[roma].units.filter((u) => foot.includes(u.id)), roma, pick.r.path);
console.log(`marching 2 units to ${TOWNS[pick.i].name}: ${pick.r.path.map(nodeName).join(' > ')} (cost ${pick.r.cost}, est ${est} seasons)`);
const out = await marchToward(state, { town: roma }, foot, pick.i);
ok(out && out.army && out.army.goal === pick.i, `set out, now at ${out?.army ? nodeName(out.army.at) : '-'} with the goal kept (${out?.seasons} seasons)`);
ok(out.army.at !== roma, 'left Roma this season');
const id = out.army.id; let seasons = 1, a = out.army;
for (; seasons < 12 && a && a.goal !== undefined; seasons++) {
  R.beginTurn(state, PLAYER); await continueMarches(state, PLAYER);
  a = R.armyById(state, id);
  console.log(`   season ${seasons + 1}: ${a ? nodeName(a.at) + (a.goal !== undefined ? ' (goal kept)' : ' (order spent)') : 'no longer in the field'}`);
}
const hostile = state.towns[pick.i].owner !== PLAYER;
if (a) {
  const next = LINKS[a.at].some((l) => l.to === pick.i) || a.at === pick.i;
  ok(next, `halted ${a.at === pick.i ? 'at' : 'beside'} ${TOWNS[pick.i].name} (${hostile ? 'hostile' : 'own'}) after ${seasons} seasons (estimate ${est})`);
  ok(Math.abs(seasons - est) <= 1, 'the estimate was within a season');
} else ok(false, 'the army vanished on the way (fought and lost, or merged?)');
console.log('   log:', state.log.slice(-4).map((l) => l.text || l.t || JSON.stringify(l)).join(' | ').slice(0, 400));

// --- replacements in the field
{
  const s = R.newCampaign(7), t = s.towns[roma];
  const ids = t.units.slice(0, 2).map((u) => u.id);
  const army = R.detach(s, { town: roma }, ids);
  const halt = LINKS[roma].find((l) => !isTown(l.to)).to;
  army.at = halt; army.from = roma; s.armies.includes(army) || s.armies.push(army);
  army.units.forEach((u) => { u.men = Math.ceil(UNITS[u.kind].men / 2); });
  const before = army.units.map((u) => u.men), pop = t.pop;
  ok(R.supplyTown(s, army) === roma, `an army on ${nodeName(halt)} draws on Roma`);
  R.beginTurn(s, PLAYER);
  const got = army.units.map((u, k) => u.men - before[k]);
  ok(got.every((g) => g > 0 && g <= R.fieldDraft(s, roma)), `each unit drew ${got.join(', ')} men (cap ${R.fieldDraft(s, roma)})`);
  ok(t.pop < pop + 400 && got.reduce((x, y) => x + y, 0) > 0, `Roma's people ${pop} -> ${t.pop}`);
  t.siege = { by: 1, turns: 1 };
  ok(R.supplyTown(s, army) !== roma, `none from a besieged town (now ${R.supplyTown(s, army) < 0 ? 'none' : TOWNS[R.supplyTown(s, army)].name})`);
}

// --- merging and command
{
  const s = R.newCampaign(9), t = s.towns[roma];
  ok(R.mergeGain(s, { town: roma }) === -1, 'full-strength garrison: nothing to merge');
  const same = {}; t.units.forEach((u) => { (same[u.kind] ||= []).push(u); });
  const kind = Object.keys(same).find((k) => same[k].length >= 2);
  const full = UNITS[kind].men, n = same[kind].length;
  same[kind].forEach((u) => { u.men = Math.ceil(full * 0.4); });
  const total = same[kind].reduce((x, u) => x + u.men, 0), count = t.units.length;
  const gain = R.mergeGain(s, { town: roma });
  ok(gain === n - Math.ceil(total / full), `${n} ${kind} at 40%: merging disbands ${gain}`);
  R.mergeUnits(s, { town: roma });
  const after = t.units.filter((u) => u.kind === kind);
  ok(after.reduce((x, u) => x + u.men, 0) === total, `no man lost (${total})`);
  ok(t.units.length === count - gain && after.every((u) => u.men > 0 && u.men <= full), `left ${after.map((u) => u.men).join(', ')}`);
  ok(t.units.filter((u) => u.gen).length === s.towns[roma].units.filter((u) => u.gen).length, 'the general survives');
  const gen = t.units.find((u) => u.gen), other = t.units.find((u) => !u.gen);
  if (gen && other) { const name = gen.gen.name; ok(R.giveCommand(s, { town: roma }, other.id) && other.gen?.name === name && !gen.gen, `${name} now rides with the ${other.kind}`); }
  else console.log('   (no general in Roma to move)');
}

// --- threats
{
  const s = R.newCampaign(11);
  const all = own.map((i) => ({ i, th: R.threatsTo(s, i) }));
  console.log('   threats at the start:', all.map((x) => `${TOWNS[x.i].name}: ${x.th.map((t) => `${t.units.length}u from ${nodeName(t.at)}`).join(', ') || 'none'}`).join(' | '));
  // put an enemy army a halt away from Roma
  const foe = s.towns.findIndex((t, i) => t.owner !== PLAYER && s.rel[PLAYER][t.owner] === 'war' && t.units.length >= 2);
  if (foe >= 0) {
    const army = R.detach(s, { town: foe }, s.towns[foe].units.slice(0, 2).map((u) => u.id));
    army.at = LINKS[roma].find((l) => !isTown(l.to)).to; s.armies.includes(army) || s.armies.push(army);
    const th = R.threatsTo(s, roma);
    ok(th.some((t) => t.army && t.at === army.at), `an enemy army on ${nodeName(army.at)} threatens Roma`);
  } else console.log('   (no power at war with Rome at the start)');
}
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
