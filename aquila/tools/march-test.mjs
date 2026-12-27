// What the player is told before he gives a marching order: every road he could take, weighed; and what stands in the way of those he cannot.
import { TOWNS, PLAYER, isTown, NODE_COUNT } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { weigh, inShort } from '../src/campaign/orders.js';
import { march, endTurn } from '../src/campaign/ai.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; if (bad < 25) console.log('  !! ' + m); } };
let told = 0, shut = 0, far = 0;
for (let seed = 1; seed <= 6; seed++) {
  const s = R.newCampaign(seed);
  for (let turn = 0; turn < 10 && !s.over; turn++) {
    const all = [...s.towns.keys()].filter((i) => s.towns[i].owner === PLAYER && !s.towns[i].siege).map((i) => ({ src: { town: i }, at: i, units: s.towns[i].units })).concat(s.armies.filter((a) => a.f === PLAYER).map((a) => ({ src: { army: a.id }, at: a.at, units: a.units })));
    for (const { src, at, units } of all) {
      if (!units.length) continue; const before = JSON.stringify(s), near = R.reach(s, PLAYER, at, R.marchesLeft(units), units.length);
      for (let n = 0; n < NODE_COUNT; n++) {
        if (n === at) continue; const way = near.get(n) || R.marchPlan(s, PLAYER, units, at, n);
        if (!way) { const B = R.barrier(s, PLAYER, at, n); shut++; ok(!B || (B.path.at(-1) === n && B.blocks.every((b) => b.n !== n && b.kind)), `barrier to ${n} from ${at}`); continue; }
        const w = weigh(s, src, units, n, way); told++; if (w.seasons > 1) far++;
        ok(w.path.at(-1) === n && (w.stops.length >= 1 || w.seasons === 2) && w.seasons >= 1, `way ${at}>${n}: ${w.stops.length} halts, ${w.seasons} seasons`);
        ok(w.stops.every((x, i, l) => !i || x.season > l[i - 1].season), `halts out of order ${at}>${n}`);
        for (const x of [...w.gives, ...w.finds]) ok(x.text && !/undefined|NaN|null|\[object/.test(x.text), `says: ${x.text}`);
        ok(inShort(w).length <= 2, 'the short form is long');
      }
      ok(JSON.stringify(s) === before, 'weighing an order changed something');
    }
    await endTurn(s, {}, { autoPlayer: true });
  }
}
console.log(bad ? `${bad} faults` : 'orders: all well', `(${told} marches weighed, ${far} of more than a season, ${shut} with no road)`); void TOWNS; void isTown; void march; process.exit(bad ? 1 : 0);
