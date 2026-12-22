// Affairs of state: every matter and every way out of it, in many campaigns. usage: npm run affairs
import * as R from '../src/campaign/rules.js';
import { endTurn } from '../src/campaign/ai.js';
import { AFFAIRS, nextAffair, describe, settle } from '../src/campaign/affairs.js';
import { UNITS, PLAYER, STACK_LIMIT } from '../src/campaign/data.js';
let bad = 0; const fail = (m) => { bad++; if (bad < 15) console.log('BAD ' + m); };
const seen = {}, texts = {}; let seasons = 0, came = 0;
const sound = (s, what) => {
  JSON.parse(JSON.stringify(s));
  s.treasury.forEach((v, f) => { if (!Number.isFinite(v)) fail(`${what}: treasury ${f} is ${v}`); });
  s.towns.forEach((t, i) => { if (!(t.pop > 0) || !(t.unrest >= -40) || t.units.length > STACK_LIMIT) fail(`${what}: town ${i} pop ${t.pop} unrest ${t.unrest} units ${t.units.length}`); for (const u of t.units) if (!(u.men > 0 && u.men <= UNITS[u.kind].men) || !(u.xp >= 0 && u.xp <= 3)) fail(`${what}: ${u.kind} men ${u.men} xp ${u.xp}`); });
};
for (let g = 1; g <= 10; g++) {
  const s = R.newCampaign(g * 613);
  for (let t = 0; t < 60 && !s.over; t++) {
    await endTurn(s, { move: async () => {}, report: null }, { autoPlayer: true }); seasons++;
    // every matter that could come up now, every way out of it, on a copy
    for (const id in AFFAIRS) {
      const c = JSON.parse(JSON.stringify(s)), x = AFFAIRS[id].find(c); if (!x) continue; seen[id] = (seen[id] || 0) + 1;
      const d = describe(c, { id, x });
      if (/undefined|NaN|null/.test(JSON.stringify([d.title, d.text, d.options.map((o) => [o.label, o.small])]))) fail(`${id}: ${d.title} ${d.text} ${d.options.map((o) => o.label + ' / ' + o.small)}`);
      if (d.options.every((o) => o.off)) fail(`${id}: no way out without money`);
      d.options.forEach((o, k) => {
        const e = JSON.parse(JSON.stringify(c)), was = e.treasury[PLAYER], text = settle(e, { id, x }, k);
        if (o.off) { if (text) fail(`${id} ${o.label}: done without the money`); return; }
        if (!text || /undefined|NaN/.test(text)) fail(`${id} ${o.label}: ${text}`);
        if (Math.round(e.treasury[PLAYER] - was) !== (o.gain || 0) - (o.cost || 0)) fail(`${id} ${o.label}: said ${o.gain || -o.cost || 0}, was ${e.treasury[PLAYER] - was}`);
        sound(e, `${id} ${o.label}`); (texts[id] ||= new Set()).add(text);
      });
    }
    if (nextAffair(s)) came++;
  }
}
for (const id in AFFAIRS) { if (!seen[id]) fail(`${id} never came up`); else if (process.env.LOG) console.log(id.padEnd(10), String(seen[id]).padStart(4), [...texts[id]].slice(0, 5).join(' | ')); }
console.log(`${Object.keys(seen).length} kinds of matter over ${seasons} seasons; one comes every ${(seasons / came).toFixed(1)} seasons`);
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
