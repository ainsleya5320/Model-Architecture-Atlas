// Checks on the treaty rules: every kind of term does what it says, and no round of deals makes money out of nothing. usage: node tools/treaty-test.mjs
import * as R from '../src/campaign/rules.js';
import * as T from '../src/campaign/treaty.js';
import { FACTIONS, REBELS } from '../src/campaign/data.js';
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
