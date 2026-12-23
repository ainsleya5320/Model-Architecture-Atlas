// Every choice in every one of the later scenes (src/career/more.js), and every law from both sides, many times over with different luck.
// usage: node tools/scenes-test.mjs
import * as C from '../src/career/career.js';
import * as S from '../src/career/scenes.js';
import * as F from '../src/career/floor.js';
import { AIMS, NATURES, PLOTS } from '../src/career/intrigue.js';
import { MORE } from '../src/career/more.js';
import { COMPANIONS, CAST } from '../src/career/people.js';

let bad = 0, n = 0; const wrong = (t) => typeof t !== 'string' || !t || /undefined|NaN|\[object|null/.test(t), fail = (m) => { bad++; if (bad < 30) console.log('  !! ' + m); };
const man = (k, wife = 'cornelia') => { const s = C.newCareer({ seed: 100 + k * 7, stock: ['old', 'knight', 'soldier'][k % 3] }), c = s.career; s.turn = 60 + k; c.queue = []; c.place = k % 2 ? 'rome' : c.place; c.rank = 3; c.purse = 2000; c.auct = 20 + k * 3 % 70; c.pop = 20 + k * 7 % 70; c.voice = 1 + k % 6; c.wife = { id: wife, name: { cornelia: 'Cornelia', vibia: 'Vibia', aelia: 'Aelia' }[wife], love: 40, since: 20 }; c.children = [{ name: 'Lucius', boy: true, born: s.turn - 66, taught: ['greek', 'soldier', 'you', undefined][k % 4] }]; c.retinue = []; for (const id of Object.keys(COMPANIONS).slice(k % 3, k % 3 + 7)) C.join(c, id); for (const q of ['baker', 'poet', 'guild']) C.addClient(c, q); C.borrow(s, 900); return s; };
const X = { aimed: Object.keys(AIMS).map((id) => ({ id })), aimlost: Object.keys(AIMS).map((id) => ({ id })), byname: Object.keys(NATURES).flatMap((k) => [{ k, way: 1 }, { k, way: -1 }]), warned: Object.keys(PLOTS).map((kind, i) => ({ by: ['corvinus', 'crassipes', 'felix', 'naso', 'facundus', 'rufinus'][i], kind })), tutor: [{ name: 'Lucius' }], manly: [{ name: 'Lucius' }], plot_client: [{ by: 'naso', kind: 'baker' }, { by: 'naso', kind: 'ship' }], plot_friend: [{ by: 'felix', who: 'ferox' }, { by: 'felix', who: 'varenus' }, { by: 'felix' }] };
for (const id in MORE) for (const x of X[id] || (id.startsWith('plot_') ? [{ by: 'crassipes' }, { by: 'corvinus' }] : [{}])) for (let k = 0; k < 36; k++) {
  const make = () => { const s = man(k, ['cornelia', 'vibia', 'aelia'][k % 3]); if (id.startsWith('s_')) { const who = id.slice(2).replace(/2$/, ''); if (!C.has(s.career, who)) { s.career.retinue.pop(); C.join(s.career, who); } } if (id === 'aimed') s.career.aim = { base: 0 }; return s; };
  const count = S.stage(make(), { id, x }).options.length;
  for (let o = 0; o < count; o++) {
    const s = make(), set = S.stage(s, { id, x }); n++; for (const t of [set.title, set.text, set.options[o].label]) if (wrong(t)) fail(`${id}: ${t}`); if (/undefined|NaN/.test(set.options[o].hint)) fail(`${id}: ${set.options[o].hint}`); if (set.who && !CAST[set.who] && !COMPANIONS[set.who] && !/^(mother|cornelia|vibia|aelia)$/.test(set.who)) fail(`${id}: nobody called ${set.who}`);
    if (set.options.every((q) => q.no)) fail(`${id} has no way out`); if (set.options[o].no) continue;
    let r = S.choose(s, set, o); if (wrong(r.text)) fail(`${id}/${o}: ${r.text}`); if (r.battle) for (const won of [true, false]) { const f = S.fought(s, r.battle, { won, kills: 3, mates: {} }); if (wrong(f.text)) fail(`${id}/${o} fought: ${f.text}`); }
    for (const q of ['auct', 'pop', 'love', 'purse']) if (!(s.career[q] >= 0)) fail(`${id}/${o}: ${q} is ${s.career[q]}`); for (const q of [...s.career.queue, ...s.career.due]) if (!S.stage(structuredClone(s), q)) fail(`${id} leads to ${q.id}, which is nowhere`);
  }
}
const log = []; for (const id in F.LAWS) { let yes = 0, won = [0, 0], N = 40; for (let k = 0; k < N; k++) for (const side of [1, -1]) { const s = man(k), D = F.rise(s, id, side); if (side > 0 && F.tally(F.rise(structuredClone(s), id, 0)).yes >= F.MOST) yes++; for (const p of Object.keys(side > 0 ? F.LAWS[id].pro : F.LAWS[id].con).concat('eagles').slice(0, 3)) { const r = F.speak(s, D, p); if (wrong(r.said) || (r.answer && wrong(r.answer.text))) fail(`law ${id}`); } const out = F.divide(s, D); n++; if (out.yes + out.no !== F.HOUSE || wrong(out.text)) fail(`law ${id}: ${out.text}`); if (out.won) won[side > 0 ? 0 : 1]++; } log.push(`${id}: would pass by itself ${Math.round(yes / N * 100)}%, carried when he speaks for it ${Math.round(won[0] / N * 100)}%, stopped when he speaks against ${Math.round(won[1] / N * 100)}%`); }
console.log(log.join('\n')); console.log(`${n} choices tried`); console.log(bad ? `${bad} problems` : 'no problems'); process.exit(bad ? 1 : 0);
