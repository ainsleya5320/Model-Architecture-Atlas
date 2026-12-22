// Checks on the treaty rules: every kind of term does what it says, and no round of deals makes money out of nothing. usage: node tools/treaty-test.mjs
import * as R from '../src/campaign/rules.js';
import * as T from '../src/campaign/treaty.js';
import { FACTIONS, NEIGHBOURS, REBELS } from '../src/campaign/data.js';
import { aiTurn } from '../src/campaign/ai.js';
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('!! ' + m); } };
const offer = (a, b, both = [], give = [], ask = []) => ({ a, b, both, give, ask }), money = (s) => s.treasury.slice(0, 5).reduce((x, y) => x + y, 0);
const units = (s, f) => R.unitsOfFaction(s, f).map((u) => u.id).sort().join();
const peace = (s, a, b) => { if (R.atWar(s, a, b)) R.makePeace(s, a, b); };

{ // tribute is paid, moves money and makes none, and ends
  const s = R.newCampaign(1); peace(s, 0, 1); s.treasury[0] = 5000;
  T.strike(s, offer(0, 1, [], [{ kind: 'tribute', n: 30 }]));
  ok(R.ledger(s, 0).tribute === -30 && R.ledger(s, 1).tribute === 30, 'tribute is missing from the accounts');
  for (let k = 0; k < T.TRIBUTE_SEASONS; k++) { const l = R.ledger(s, 0), t = s.treasury[0], c = s.treasury[1]; R.beginTurn(s, 0); ok(s.treasury[1] - c === 30, `season ${k}: the payee got ${s.treasury[1] - c}`); ok(Math.abs(s.treasury[0] - t - l.net) < 400, `season ${k}: Rome's money moved by ${s.treasury[0] - t}, accounts say ${l.net}`); }
  ok(!s.treaties.some((x) => x.kind === 'tribute'), 'the tribute never ended');
  T.strike(s, offer(0, 1, [], [{ kind: 'tribute', n: 300 }])); s.treasury[0] = -900; const st = s.standing[1][0]; R.beginTurn(s, 0);
  ok(!s.treaties.some((x) => x.kind === 'tribute') && s.standing[1][0] < st - 10, 'not paying went unnoticed');
}
{ // a town changes hands with its garrison sent home, and nobody is lost or doubled
  const s = R.newCampaign(2); peace(s, 0, 3);
  const [i] = T.townsToCede(s, 3), was = units(s, 3), n = R.unitsOfFaction(s, 0).length;
  T.strike(s, offer(0, 3, [], [], [{ kind: 'town', i }]));
  ok(s.towns[i].owner === 0 && R.unitsOfFaction(s, 0).length === n + 1, 'the town was not handed over properly'); ok(units(s, 3) === was, 'the old garrison did not all get home');
  ok(s.truce[0][3] >= 8, 'no truce after a town was ceded'); ok(!T.townsToCede(s, 0).includes(FACTIONS[0].capital), 'Roma is for sale');
}
{ // markets, war ending them, and an ally called on
  const s = R.newCampaign(3); peace(s, 0, 3); const before = R.ledger(s, 0).income;
  T.strike(s, offer(0, 3, ['trade'])); ok(R.ledger(s, 0).income > before, 'open markets are worth nothing');
  T.strike(s, offer(0, 3, ['alliance'])); peace(s, 1, 3); s.calls = [];
  if (!R.atWar(s, 0, 1)) R.declareWar(s, 0, 1, { chain: false }); R.makePeace(s, 0, 1);
  R.declareWar(s, 1, 3); ok(R.liveCalls(s).length === 1 && !R.atWar(s, 0, 1), 'Rome was not called on by its ally');
  const t = structuredClone(s); R.answerCall(s, R.liveCalls(s)[0], true); ok(R.atWar(s, 0, 1) && s.rel[0][3] === 'ally', 'answering the call went wrong');
  R.answerCall(t, R.liveCalls(t)[0], false); ok(t.rel[0][3] === 'peace' && !R.atWar(t, 0, 1), 'refusing the call went wrong');
  R.declareWar(t, 0, 3); ok(!t.treaties.length, 'a treaty outlived the peace');
}
{ // an ally's town: camp at it, break the siege of it, be shown the door when the alliance ends
  const s = R.newCampaign(4); for (const [a, b] of [[0, 1], [0, 3], [1, 3], [0, 2], [0, 4], [1, 4]]) peace(s, a, b);
  const pair = R.townsOf(s, 0).flatMap((i) => NEIGHBOURS[i].map((n) => ({ i, n: n.to, o: s.towns[n.to].owner }))).find((x) => x.o !== 0 && x.o !== REBELS), { i, n, o } = pair, foe = [1, 2, 3, 4].find((c) => c !== o);
  peace(s, o, foe); R.makeAlliance(s, 0, o);
  ok(R.entering(s, 0, n) === 'guest', `an ally's town is '${R.entering(s, 0, n)}'`);
  const men = s.towns[i].units.slice(); for (const u of men) { u.mp = 9; } while (men.length > 7) men.pop();
  const army = R.detach(s, { town: i }, men.map((u) => u.id)); army.at = n; for (const u of army.units) u.men = 200;
  R.beginTurn(s, 0); ok(R.armyById(s, army.id)?.at === n, 'the guest did not stay where it camped');
  const t = structuredClone(s); R.endAlliance(t, 0, o); ok(!R.armyById(t, army.id) && R.unitsOfFaction(t, 0).length === R.unitsOfFaction(s, 0).length, 'a guest did not go home when the alliance ended');
  const w = structuredClone(s); R.declareWar(w, 0, o); ok(!w.towns[n].siege && !R.armyById(w, army.id), 'betrayal began from inside the camp');
  // the enemy sits down before it; Rome marches up from next door
  army.at = i; s.towns[n].siege = { by: foe, turns: 1 }; R.declareWar(s, foe, o, { chain: false }); if (!R.atWar(s, 0, foe)) R.declareWar(s, 0, foe, { chain: false });
  s.armies = s.armies.filter((a) => a.at !== n); s.armies.push({ id: s.nextId++, f: foe, at: n, from: n, units: [structuredClone(R.unitsOfFaction(s, foe)[0])] }); s.armies.at(-1).units[0].id = s.nextId++; delete s.armies.at(-1).units[0].gen;
  ok(R.entering(s, 0, n) === 'relief', `a besieged ally's town is '${R.entering(s, 0, n)}'`); ok(R.worthMarching(s, 0, o, n), 'not worth relieving?');
  T.strike(s, offer(0, o, [], [{ kind: 'march', i: n }])); const st = s.standing[o][0];
  const theirs = new Set(s.towns[n].units.map((u) => u.id)), ctx = R.prepareRelief(s, army, n); R.applyBattle(s, ctx, R.autoResolve(s, ctx)); ok(s.towns[n].units.every((u) => theirs.has(u.id)) && army.units.every((u) => !theirs.has(u.id)), 'the garrison and the relief were mixed up');
  ok(!s.towns[n].siege && s.towns[n].owner === o && army.at === n && s.standing[o][0] >= Math.min(100, st + 20), 'the siege was not broken as it should be');
  const st2 = s.standing[o][0]; R.beginTurn(s, 0); ok(!s.treaties.some((x) => x.kind === 'march') && s.standing[o][0] > st2, 'a promise kept went unnoticed');
}
{ // a promise to march that is not kept
  const s = R.newCampaign(5); for (const b of [1, 3]) peace(s, 0, b); peace(s, 1, 3); R.makeAlliance(s, 0, 3); for (const f of [0, 3]) R.declareWar(s, f, 1, { chain: false });
  const i = R.townsOf(s, 1)[0]; T.strike(s, offer(0, 3, [], [{ kind: 'march', i }])); s.standing[3][0] = 50;
  for (let k = 0; k < T.MARCH_SEASONS; k++) R.beginTurn(s, 0);
  ok(!s.treaties.some((x) => x.kind === 'march') && s.standing[3][0] < 45, `a promise broken went unnoticed (${s.standing[3][0]})`);
}
{ // the purse: a tribute that cannot be met is seen coming
  const s = R.newCampaign(6); peace(s, 0, 1); s.treasury[0] = 100; const net = R.ledger(s, 0).net, n = Math.round((net + 40) / 10) * 10;
  const p = T.purse(s, 0, offer(0, 1, [], [{ kind: 'tribute', n }])); ok(p.short !== null && p.short <= 4, `no warning: ${JSON.stringify(p)}`);
  ok(T.purse(s, 0, offer(0, 1, [], [{ kind: 'gold', n: 50 }])).short === null, 'a warning about nothing');
}
{ // a Rome with a mountain of silver cannot simply buy the map
  const got = [];
  for (let seed = 1; seed <= 8; seed++) {
    const s = R.newCampaign(seed * 57); let n = 0;
    for (let t = 0; t < 40 && !s.over; t++) {
      s.turn++; s.treasury[0] = 40000;
      for (let b = 1; b < REBELS; b++) { if (!s.alive[b]) continue; const both = R.atWar(s, 0, b) ? ['peace'] : []; for (const i of T.townsToCede(s, b)) { const p = T.sweeten(s, T.tidyOffer(s, offer(0, b, both, [], [{ kind: 'town', i }]))); if (p) { T.strike(s, p); n++; break; } } }
      for (let p = 0; p < REBELS && !s.over; p++) R.beginTurn(s, p);
    }
    got.push(n);
  }
  console.log(`a Rome of 40,000 silver buys ${got.join(', ')} towns in ten years`); ok(got.reduce((a, b) => a + b) / got.length < 6, 'towns are for sale to anyone with the money');
}
{ // whatever is asked, a price that is found is a price that is taken; and what is refused is refused for a reason
  let found = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = R.newCampaign(seed * 7); s.treasury[0] = 300 * (seed % 9);
    for (let b = 1; b < REBELS; b++) for (const both of [['peace'], ['trade'], ['pact'], ['alliance'], []]) {
      const o = T.tidyOffer(s, offer(0, b, [...both], [], seed % 2 ? [{ kind: 'gold', n: 50 }] : T.townsToCede(s, b).slice(0, 1).map((i) => ({ kind: 'town', i })))), was = JSON.stringify(o), p = T.sweeten(s, o);
      ok(JSON.stringify(o) === was, 'looking for a price changed the offer');
      if (p) { found++; ok(T.accepts(s, p), `a price that is refused: ${JSON.stringify(p)}`); ok(p.give.every((t) => t.kind !== 'gold' || t.n <= s.treasury[0]), 'a price beyond the treasury'); }
      else { const w = T.answer(s, o); ok(w.no || w.score < 0, 'no price found for an offer they like'); }
    }
  }
  ok(found > 40, `only ${found} prices found`);
}
{ // a grasping Rome: every season, sell every power everything it will pay for. It must not live off it.
  const got = [];
  for (let seed = 1; seed <= 12; seed++) {
    const s = R.newCampaign(seed * 31); let sum = 0;
    for (let t = 0; t < 40 && !s.over; t++) {
      for (let p = 1; p < REBELS && !s.over; p++) { R.beginTurn(s, p); await aiTurn(s, p, { move: async () => {}, battle: null, capture: null, proposal: async () => false }); }
      s.turn++; if (s.over) break; R.beginTurn(s, 0); s.calls = [];
      for (let b = 1; b < REBELS; b++) for (const both of [['peace'], ['trade'], ['pact'], ['alliance'], [], []]) {
        const give = both.length ? [] : T.warsToJoin(s, 0, b).slice(0, 1).map((c) => ({ kind: 'war', c })); let best = null;
        for (let n = 10; n <= 1500; n += 10) { const o = T.tidyOffer(s, offer(0, b, [...both], give, [{ kind: 'gold', n }])); if (s.alive[b] && o.ask.length && T.accepts(s, o)) best = o; }
        if (best) { const m = money(s); T.strike(s, best); ok(Math.abs(money(s) - m) < 1, 'a treaty made money out of nothing'); sum += best.ask[0].n; }
      }
    }
    got.push(Math.round(sum / Math.max(1, s.turn)));
  }
  console.log(`a grasping Rome wrings ${got.join(', ')} silver a season out of its neighbours`);
  ok(got.reduce((a, b) => a + b) / got.length < 60, 'treaties are a gold mine');
}
console.log(bad ? `${bad} problem(s)` : 'all treaty checks passed'); process.exit(bad ? 1 : 0);
