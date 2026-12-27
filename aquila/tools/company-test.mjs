// Headless checks of those about the player: what each of his companions is worth in the field, a saved life, his wife's affairs, and older saves. usage: node tools/company-test.mjs
import { Battle, TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import * as R from '../src/campaign/rules.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/scenes.js';
import * as Fi from '../src/career/fire.js';
import * as Mg from '../src/career/marriage.js';
import { COMPANIONS } from '../src/career/people.js';
let bad = 0; const ok = (c, what) => { console.log(`  ${c ? 'ok ' : 'BAD'} ${what}`); if (!c) bad++; };
const life = (ids = [], sworn = []) => { const s = C.newCareer({ seed: 3 }), c = s.career; c.queue = []; c.retinue = ids.map((id) => ({ id, loyal: 80, skill: 1, since: 0, wins: 0, kills: 0, sworn: sworn.includes(id) })); return s; };

{ // what Ferox and Varenus are worth to the men
  const at = (ids, sw) => { const s = life(ids, sw); return C.muster(s); };
  const none = at([]), two = at(['ferox', 'varenus']), good = at(['ferox', 'varenus'], ['ferox', 'varenus']);
  ok(!none.foot && !none.horse && two.foot === 4 && two.horse > 0 && good.foot > two.foot && good.horse > two.horse, `Ferox steadies the foot and Varenus the horse: ${two.foot} and ${two.horse}, or ${good.foot} and ${good.horse} once they are sworn`);
  const s = life(['ferox']); s.career.retinue[0].hurt = 3; ok(!C.muster(s).foot, 'and neither does it from his bed');
  const u = [R.makeUnit(s, 'legion'), R.makeUnit(s, 'legion')]; u[0].gen = { name: 'T', cmd: 1, traits: [], rec: {} }; const plain = R.staffed(u); u[0].gen.staff = { foot: 7, horse: 0.3 }; ok(plain === 1 && R.staffed(u) > 1, `a battle that is not fought in person counts it too: ${R.staffed(u).toFixed(3)}`);
}
{ // and to the men on the field
  const army = (extra) => ({ name: 'A', colour: 0, units: [{ type: 'legionary', men: 60, xp: 0, name: 'I', ...extra }, { type: 'cavalry', men: 30, xp: 0, name: 'Horse', ...extra }] });
  const b = battleFromArmies({ seed: 1, mine: army({ nerve: 7, dash: 0.3 }), theirs: army({}) }), of = (team) => b.units.filter((u) => u.team === team && u.count !== 0), nerve = (team) => Math.max(...of(team).map((u) => u.baseMorale || 0));
  ok(nerve(TEAM.ROME) >= nerve(TEAM.GAUL) + 7 && b.units.some((u) => u.team === TEAM.ROME && u.dash === 0.3) && !b.units.some((u) => u.team === TEAM.GAUL && u.dash), 'his foot take the field steadier, and his horse hit harder');
}
{ // the blow meant for him
  const field = (guard, d = 2) => { const b = new Battle({ seed: 2 }); b.updateMorale = () => {}; b.addUnit({ team: TEAM.ROME, name: 'R', type: 'legionary', count: 20, cols: 10, x: 0, z: -40, facing: 0 }); b.addPlayer(0, 0, 0, 'centurion', { x: 20, z: -20 }); const u = b.addMates([{ id: 'dagomar', name: 'Dagomar', skill: 2, guard }]), g = u.agents[0]; Object.assign(g, { x: d, z: 0 });
    const f = b.addUnit({ team: TEAM.GAUL, name: 'F', type: 'heavy', count: 3, cols: 3, x: 0, z: 2, facing: Math.PI }); b.events.length = 0; return { b, p: b.player, g, foe: f.agents[0] }; };
  let F = field(true); F.b.kill(F.p, F.foe, 'front'); ok(!F.p.dead && F.p.hp > 0 && F.b.events.some((e) => e.type === 'spared' && e.a === F.g), 'Dagomar, once sworn, takes the blow that would have finished him'); F.b.kill(F.p, F.foe, 'front'); ok(F.p.dead, 'but only the once');
  F = field(false); F.b.kill(F.p, F.foe, 'front'); ok(F.p.dead, 'a man who has not sworn does not'); F = field(true, 40); F.b.kill(F.p, F.foe, 'front'); ok(F.p.dead, 'nor one who is forty paces off');
  F = field(true); F.b.kill(F.p, null, 'front', 'fall'); ok(F.p.dead, 'and nobody can take a fall for him');
}
{ // her affairs
  const s = life(), c = s.career, turn = () => { s.turn++; Mg.turn(s); c.queue = []; };
  ok((() => { Mg.turn(s); return !c.queue.length && Mg.earns(c) === 0; })(), 'a man without a wife hears nothing from her');
  c.wife = { id: 'vibia', name: 'Vibia', love: 70, since: 0 }; const first = c.wife; turn();
  ok(Mg.setCare(s, 'money') && Mg.earns(c) > 0 && C.purseFlow(c).rows.some(([n, v]) => /Vibia/.test(n) && v === Mg.earns(c)), `she keeps the accounts, and they show it: ${Mg.earns(c)} a season`); Mg.setCare(s, 'streets'); ok(Mg.earns(c) === 0, 'and stops when she has been asked to do something else');
  c.place = 'province'; ok(!C.ACTS.write.no(s), 'he can write home from the province'); const was = first.love; C.ACTS.write.run(s); ok(first.love > was && !!C.ACTS.write.no(s), 'once a season, and she is glad of it');
  let told = 0; for (const id of ['her_vibia1', 'her_vibia2', 'her_vibia3']) { const set = S.stage(s, { id }), i = set.options.findIndex((o) => !o.no); S.choose(s, set, i); told++; ok(c.wife.tale === told, `${set.title}: her story moves on to ${c.wife.tale}`); } ok(['ours', 'cold'].includes(c.wife.bond), `and is settled one way or the other: ${c.wife.bond}`);
}
{ // a life saved before there were fires, or letters
  const s = life(['ferox', 'hermes', 'philon']), c = s.career; c.retinue.forEach((m) => { delete m.sworn; }); c.wife = { id: 'cornelia', name: 'Cornelia', love: 50, since: 0 }; c.children = [{ name: 'Lucius', boy: true, born: 0 }]; const t = JSON.parse(JSON.stringify(s)); let e = null;
  try { for (let i = 0; i < 30; i++) { C.season(t, S.pickScene); for (const q of t.career.queue.splice(0)) { if (['hearth', 'table', 'trial', 'debate'].includes(q.id)) continue; const set = S.stage(t, q), k = set.options.findIndex((o) => !o.no); S.choose(t, set, k); } for (const m of Fi.about(t.career)) Fi.standing(t, m); if (t.career.wife) { Mg.standingOf(t.career.wife); Mg.knownOf(t.career.wife); } } } catch (x) { e = x; } ok(!e, `an older life goes on for thirty seasons${e ? ': ' + e.stack.slice(0, 300) : ''}`);
}
console.log(bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0);
