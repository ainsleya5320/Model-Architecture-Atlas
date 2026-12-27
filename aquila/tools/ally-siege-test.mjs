// Sieges with more than one power at them: standing by, attacking another's besiegers, joining an ally's lines, storming together, orders.
import { TOWNS, LINKS, PLAYER, REBELS, isTown } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { march, engage, endTurn } from '../src/campaign/ai.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  !! ' + m); } };
const setRel = (s, a, b, r) => { s.rel[a][b] = s.rel[b][a] = r; };
/** Power 2 (at war with 3) sits before a town of 3; the player has an army one road away. `mine`: how the player stands to 2 and to 3. */
function scene(with2, with3, { inside = ['phalanx'], lines = 4, own = 4, seed = 5 } = {}) {
  const s = R.newCampaign(seed), i = TOWNS.findIndex((t, n) => s.towns[n].owner === 3 && LINKS[n].some((l) => !l.sea && !isTown(l.to)));
  setRel(s, 0, 2, with2); setRel(s, 0, 3, with3); setRel(s, 2, 3, 'war'); s.truce[0][2] = s.truce[0][3] = 0;
  const t = s.towns[i]; t.units = t.units.slice(0, 1); t.b.walls = 1; s.armies = s.armies.filter((a) => a.at !== i);
  const kind = t.units[0].kind, unit = (n) => Array.from({ length: n }, () => R.makeUnit(s, kind)); void inside;
  s.armies.push({ id: s.nextId++, f: 2, at: i, from: i, units: unit(lines) }); t.siege = { by: 2, turns: 2 };
  const road = LINKS[i].find((l) => !l.sea && !isTown(l.to)).to; s.armies = s.armies.filter((a) => a.at !== road);
  const me = { id: s.nextId++, f: PLAYER, at: road, from: road, units: Array.from({ length: own }, () => R.makeUnit(s, 'legion')) }; s.armies.push(me);
  for (const a of s.armies) for (const u of a.units) u.mp = 3;
  return { s, i, me, t, road };
}
{ // a third party's siege: neither side a friend of ours
  const { s, i, me, t } = scene('peace', 'war');
  ok(R.entering(s, 0, i) === 'near', `enemy town besieged by a neutral: ${R.entering(s, 0, i)}`); await march(s, { army: me.id }, null, i);
  ok(me.at === i && t.siege?.by === 2, 'it could not stand by'); ok(!R.helping(s, me), 'a bystander is counted a helper'); ok(R.prepareStorm(s, i).att.length === 4, 'a bystander storms');
  s.armies = s.armies.filter((a) => a.f !== 2); s.towns.forEach(() => {}); R.putBack(s, me); ok(t.siege?.by === PLAYER, 'when they leave, the siege is not ours'); }
{ // a neutral's town, besieged by our enemy: the lines can be attacked, and the army goes back to the road
  const { s, i, me, t, road } = scene('war', 'peace', { lines: 1, own: 8 }); ok(R.entering(s, 0, i) === 'field', `neutral town, enemy lines: ${R.entering(s, 0, i)}`);
  const was = s.standing[3][0]; await march(s, { army: me.id }, null, i); ok(!t.siege, 'the siege goes on'); ok(s.armies.includes(me) && me.at === road, `the army is at ${me.at}, not ${road}`); ok(s.standing[3][0] > was, 'and nobody is grateful'); }
{ const { s, i } = scene('peace', 'peace'); ok(R.entering(s, 0, i) === 'peace', 'trespass on a neutral'); }
{ // an ally's siege
  const { s, i, me, t } = scene('ally', 'war', { own: 6 }); s.mission = { kind: 'take', town: i, due: 9, reward: 300 }; ok(R.entering(s, 0, i) === 'help', `ally’s siege: ${R.entering(s, 0, i)}`);
  await march(s, { army: me.id }, null, i); ok(R.helping(s, me) && R.helpers(s, i).length === 1, 'not in the lines'); ok(R.canLead(s, i), 'may not lead the storm');
  const ctx = R.prepareStorm(s, i); ok(ctx.attacker === PLAYER && ctx.attMain === 2 && ctx.att.length === 10, `storm: ${ctx.attacker} ${ctx.attMain} ${ctx.att.length}`); ok(R.prepareStorm(s, i, true).att.length === 4, 'he cannot keep his men back');
  const n = me.units.length, gold = s.treasury[0], was = s.standing[2][0]; let asked = 0;
  const res = await engage(s, ctx, { battle: async (c) => ({ attackerWon: true, att: c.att.map((u) => u.men), def: c.def.map(() => 0) }), capture: async () => { asked++; return 'sack'; } });
  ok(!asked, 'asked what to do with a town that is not his'); ok(res.captured && t.owner === 2, `town goes to ${t.owner}`); ok(t.units.length === 4, `garrisoned by ${t.units.length}`); ok(s.armies.includes(me) && me.units.length === n && me.at === i, 'his own men are not where they were');
  ok(s.treasury[0] > gold && s.standing[2][0] > was, 'no share, no thanks'); ok(R.missionDone(s), 'the order is not carried out'); }
{ // a failed storm costs each army its own men
  const { s, i, me } = scene('ally', 'war', { own: 3 }); await march(s, { army: me.id }, null, i); const L = R.besiegers(s, i);
  R.applyBattle(s, R.prepareStorm(s, i), { attackerWon: false, att: [40, 41, 42, 43, 30, 31, 32], def: [50] }); ok(L.units.map((u) => u.men).join() === '40,41,42,43' && me.units.map((u) => u.men).join() === '30,31,32', `men went astray: ${L.units.map((u) => u.men)} / ${me.units.map((u) => u.men)}`);
  const c = R.prepareSally(s, i); ok(c.def.length === 7 && c.defender === PLAYER && c.defMain === 2, 'the helpers do not stand to in a sally');
  R.applyBattle(s, c, { attackerWon: true, att: [60], def: [20, 20, 20, 20, 0, 21, 22] }); ok(!s.towns[i].siege && !s.armies.some((a) => a.at === i && a.f === PLAYER), 'beaten helpers stay in lines that are gone'); }
{ // the ally's army is wiped out in a storm our men win: the town is ours
  const { s, i, me } = scene('ally', 'war', { own: 3 }); await march(s, { army: me.id }, null, i); R.applyBattle(s, R.prepareStorm(s, i), { attackerWon: true, att: [0, 0, 0, 0, 90, 90, 90], def: [0] }); ok(s.towns[i].owner === PLAYER && s.towns[i].units.length === 3, 'nobody holds the town'); }
{ // hunger does it, and the order counts
  const { s, i, me, t } = scene('ally', 'war', { own: 3 }); s.mission = { kind: 'take', town: i, due: 30, reward: 300 }; await march(s, { army: me.id }, null, i); t.siege.turns = 30; R.beginTurn(s, 3); ok(t.owner === 2 && R.missionDone(s), 'starved out, and no credit'); ok(s.armies.includes(me), 'the helpers vanish'); }
{ // orders and rivals: nobody races him to his first, and one a rival got to is not held against him
  for (let k = 1; k <= 6; k++) { const s = R.newCampaign(k * 31, k % 3), m = s.mission.town; for (let t = 0; t < 6; t++) { await endTurn(s); const T = s.towns[m]; if (T.owner !== REBELS || T.siege) { ok(false, `seed ${k}: a rival at the first objective in turn ${s.turn}`); break; } } }
  const { s, i, t } = scene('peace', 'war'); s.mission = { kind: 'take', town: i, due: s.turn, reward: 9 }; ok(R.checkMission(s) === null && s.mission.due === s.turn + 1, 'the Senate does not wait'); R.checkMission(s); t.owner = 2; t.siege = null; ok(R.checkMission(s) === null && !s.mission, 'an order to attack friends stands');
  const b = scene('war', 'war'); b.s.mission = { kind: 'take', town: b.i, due: b.s.turn + 1, reward: 9 }; R.checkMission(b.s); b.t.owner = 2; R.checkMission(b.s); ok(b.s.mission?.due === b.s.turn + 5, `no time given: ${b.s.mission?.due}`); }
console.log(bad ? `${bad} failures` : 'ally sieges: ok'); process.exit(bad ? 1 : 0);
