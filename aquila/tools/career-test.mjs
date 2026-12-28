// Headless careers: a man who takes chances plays his whole life through, and every rule is checked after every season.
// SAVE=file RANK=n stops the first life when it is home with that rank, and keeps it.
// usage: node tools/career-test.mjs [careers] [seasons] [bold|meek|any|keen] [first seed]
import { TOWNS, UNITS, REPUBLIC, PLAYER, STACK_LIMIT, LINKS, isTown } from '../src/campaign/data.js';
import { writeFileSync } from 'node:fs';
import * as R from '../src/campaign/rules.js';
import { endTurn, aiTurn, marchToward, engage } from '../src/campaign/ai.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/scenes.js';
import * as M from '../src/career/men.js';
import { oldOf, STEPS_OLD } from '../src/career/ages.js';
import * as G from '../src/career/govern.js';
import { MORE } from '../src/career/more.js';
import * as F from '../src/career/floor.js';
import { AIMS, namesOf } from '../src/career/intrigue.js';
import * as T from '../src/career/courts.js';
import * as D from '../src/career/reign.js';
import * as Dn from '../src/career/dinner.js';
import * as En from '../src/career/enemy.js';
import * as Fi from '../src/career/fire.js';
import * as Hu from '../src/career/hustings.js';
import * as Cw from '../src/career/civil.js';
import * as Mg from '../src/career/marriage.js';
import { consuls, inYear } from '../src/career/fasti.js';
import { heirs, succeed } from '../src/career/heir.js';
import { TALKS } from '../src/career/fireside.js';
import { OFFICES, WEIGHTS, CAST, COMPANIONS, ROOMS } from '../src/career/people.js';

const N = +(process.argv[2] || 6), LONG = +(process.argv[3] || 120), way = process.argv[4] || 'any', seed0 = +(process.argv[5] || 1);
const EDGE = +(process.argv[6] || 1.6); // how much better he fights than the arithmetic
let bad = 0, bands = 0, broken = 0, fights = 0; const posts = []; const ends = {}, seen = {}, tops = {}, offices = {};
const rnd = Math.random, one = (l) => l[Math.floor(rnd() * l.length)];
const check = (s, at) => {
  const c = s.career, fail = (m) => { bad++; console.log(`  !! ${at}: ${m}`); };
  for (const k of ['auct', 'pop', 'love', 'purse', 'voice', 'days']) if (!Number.isFinite(c[k]) || c[k] < 0) fail(`${k} is ${c[k]}`);
  if (c.auct > 100 || c.pop > 100) fail('reputation over 100');
  for (const id in c.people) { const p = c.people[id]; if (!(Math.abs(p.rel) <= 100) || !Number.isFinite(p.auct)) fail(`${id} ${JSON.stringify(p)}`); }
  for (const x of c.clients) if (!(x.bond >= 0 && x.bond <= 100)) fail(`client ${JSON.stringify(x)}`);
  for (const m of c.retinue) if (!COMPANIONS[m.id] || !(m.loyal >= 0 && m.loyal <= 100)) fail(`companion ${JSON.stringify(m)}`);
  if (new Set(c.retinue.map((m) => m.id)).size < c.retinue.length) fail('the same companion twice');
  for (const m of M.men(c)) if (!(m.thanks >= 0 && m.thanks <= 100) || !(m.step >= 0 && m.step <= 4) || (m.office && s.turn > m.until + 1)) fail(`his man ${JSON.stringify(m)}`); for (const id of ['hero' + c.me.face, 'mother', ...Object.keys(c.people), ...(c.wife ? [c.wife.id] : []), ...M.men(c).map(M.faceOf)]) { const o = oldOf(s, id); if (!Number.isInteger(o) || o < 0 || o > STEPS_OLD) fail(`${id} is ${o} steps old`); } if (M.men(c).length > M.MOST || new Set(M.men(c).map((m) => m.id)).size < M.men(c).length) fail('his men'); if (new Set([c.me.face, ...M.men(c).map((m) => m.face)]).size <= M.men(c).length) fail('two of them have one face'); if (c.gov && !(c.gov.well >= 0 && c.gov.well <= 100)) fail(`province at ${c.gov.well}`);
  if (c.enemy && (!CAST[c.enemy.id] || !(c.enemy.heat >= 0 && c.enemy.heat <= 100) || new Set(c.enemy.told).size < c.enemy.told.length)) fail(`enemy ${JSON.stringify(c.enemy)}`); for (const id in c.secrets || {}) if (!Dn.SECRETS[id]) fail(`a secret of ${id}`);
  { const f = consuls(s); if (!f.a || !f.b || f.a === f.b || /undefined/.test(inYear(f))) fail(`consuls ${JSON.stringify(f)}`); if (c.post?.rome && c.post.kind === 'consul' && !c.split && !f.a.includes(c.me.last)) fail(`he is consul, and the year is called ${inYear(f)}`); }
  const mine = R.unitsOfFaction(s, PLAYER), me = mine.filter((u) => u.gen?.me);
  if (me.length > 1) fail('he leads two units');
  if (c.place === 'province' && c.phase === 'rise' && mine.some((u) => !u.gen) && !me.length) fail('an army of his without him');
  if (c.place === 'rome' && c.phase === 'rise' && (mine.length || R.townsOf(s, PLAYER).length)) fail(`home, but holding ${R.townsOf(s, PLAYER).map((i) => TOWNS[i].name)} and ${mine.length} units`);
  if (!c.split && c.phase === 'rise' && s.rel[0][2] !== 'ally') fail(`Republic is ${s.rel[0][2]}`);
  if (!c.split) for (const f of [1, 3, 4]) if (s.alive[f] && (s.rel[0][f] === 'war') !== (s.rel[2][f] === 'war')) fail(`war with ${f}: his ${s.rel[0][f]}, Rome’s ${s.rel[2][f]}`);
  s.towns.forEach((t, i) => { if (t.units.length > STACK_LIMIT) fail(`${TOWNS[i].name} holds ${t.units.length}`); });
  if (!Number.isFinite(s.treasury[0])) fail('war chest ' + s.treasury[0]);
  const again = JSON.parse(JSON.stringify(s)); if (again.career.queue.length !== c.queue.length) fail('cannot be saved');
};
const men = { took: 0, won: {}, lost: 0, turned: 0 }, wells = [];
const laws = {}, plots = {}, aims = { won: 0, lost: 0 }, names = {};
/** A law debated to the end, or slept through. */
const debate = (s, q, log) => {
  const c = s.career, id = q.x.law, say = (t) => { if (!t || /undefined|NaN|\[object/.test(t)) { bad++; console.log(`  !! law ${id}: ${t}`); } }, L = (laws[id] ||= { n: 0, passed: 0, won: 0, stood: 0 }); L.n++; C.chips(); let out;
  if (rnd() < 0.15) out = F.stayAway(s, id); else {
    const D = F.rise(s, id, rnd() < 0.5 ? 1 : -1); L.stood++; let sun = false;
    for (let k = 0; k < F.ROUNDS && !sun; k++) { const friends = F.mayAsk(c, D); if (friends.length && rnd() < 0.3) say(F.ask(s, D, one(friends))); const own = Object.keys(D.side > 0 ? F.LAWS[id].pro : F.LAWS[id].con), r = F.speak(s, D, rnd() < 0.6 ? own.find((p) => !D.used.includes(p)) || one(Object.keys(F.PLEAS)) : one(Object.keys(F.PLEAS))); say(r.said); if (r.answer) say(r.answer.text); if (r.after.yes + r.after.no !== F.HOUSE) { bad++; console.log('  !! the house does not add up'); } sun = F.maySun(c, D) && rnd() < 0.1; }
    out = F.divide(s, D, sun); if (out.won) L.won++;
  }
  if (out.passed) L.passed++; say(out.text); C.chips(); log.push(`      · ${F.LAWS[id].name}: ${out.yes} to ${out.no}${out.won ? ', and he carries it' : ''}`);
};
const trials = {}, decreed = {}, lives = {}; let reigns = 0, reigned = 0;
/** A trial from the opening to the verdict, by a man who usually looks at the witness first. */
const trial = (s, q, log) => {
  const id = q.x.case, K = T.CASES[id], J = (trials[id] ||= { n: 0, won: 0 }); J.n++; C.chips(); const X = T.open(s, id), say = (t) => { if (!t || /undefined|NaN|\[object/.test(t)) { bad++; console.log(`  !! trial ${id}: ${t}`); } }; say(T.chargeOf(s, X)); say(K.name); say(K.text);
  while (X.step < T.STEPS) { const n = T.now(s, X); say(n.title); if (n.face && !FACES.has(n.face)) { bad++; console.log(`  !! trial ${id}: no face ${n.face}`); } n.options.forEach((o) => say(o.label)); const gain = (i) => { const a = structuredClone(X); T.take(s, a, i); return a.lean.sen + a.lean.kni + a.lean.men; }; const all = n.options.map((_, i) => i); say(T.take(s, X, rnd() < 0.5 ? all.sort((a, b) => gain(b) - gain(a))[0] : one(all)).text); }
  const v = T.verdict(s, X); say(v.text); if (v.won) J.won++; C.chips(); log.push(`      · The trial of ${K.name}: ${v.mine} to ${v.theirs}`);
};
const FACES = new Set(JSON.parse(/const F = (\[[^\]]*\])/.exec((await import('fs')).readFileSync(new URL('../src/career/pictures.js', import.meta.url), 'utf8'))[1])); // whoever has had a portrait taken
const tables = { n: 0, plain: 0, guests: 0, asked: {}, got: {}, slips: 0, gain: 0 }, quarrels = { begun: 0, ends: {}, told: 0 }, allPast = [];
/** A dinner, given by a man who sometimes looks at his guests. */
const supper = (s, q, log) => {
  const c = s.career, id = q.x.guest, say = (t) => { if (!t || /undefined|NaN|\[object|null/.test(t)) { bad++; console.log(`  !! dinner ${id}: ${t}`); } }; if (c.people[id].dead) return; const was = c.people[id].rel; tables.n++; C.chips();
  if (rnd() < 0.2) { tables.plain++; say(Dn.plainly(s, id).text); return; }
  const more = Dn.others(s, id).sort(() => rnd() - 0.5).slice(0, Math.min(Math.floor(rnd() * 3), Math.floor(c.purse / 60))), D = Dn.lay(s, id, more, c.purse > 120 ? Math.floor(rnd() * 3) : 1); tables.guests += D.guests.length; D.said.forEach((x) => say(x.text));
  while (D.course < Dn.COURSES) { const m = Dn.now(D); say(m.look); const best = m.asks.findIndex((a) => a[1] === 2), r = Dn.take(s, D, rnd() < 0.5 ? best : Math.floor(rnd() * 3)); say(r.text); if (r.slip) { say(r.slip); tables.slips++; } for (const g of D.guests) if (!(D.mood[g] >= -4 && D.mood[g] <= 6)) { bad++; console.log(`  !! mood ${D.mood[g]}`); } }
  const l = Dn.mayAsk(s, D); l.forEach((a) => { say(a.name); say(a.hint); }); const a = l.sort((x, y) => (y.odds || 0) - (x.odds || 0))[rnd() < 0.7 ? 0 : Math.floor(rnd() * l.length)], r = Dn.ask(s, D, a.k, a.id); say(r.text); tables.asked[a.k] = (tables.asked[a.k] || 0) + 1; if (r.yes) tables.got[a.k] = (tables.got[a.k] || 0) + 1; say(Dn.close(s, D).text); tables.gain += c.people[id].rel - was; C.chips(); log.push(`      · Dinner for ${id}${more.length ? ' with ' + more.join(', ') : ''}: ${a.k}, ${r.yes ? 'yes' : 'no'}`);
};
const fires = { evenings: 0, tales: 0, quiet: 0, wanted: {}, sworn: {}, refused: {}, rows: 0, saw: 0 };
/** An evening by the fire, with a man who sometimes says the right thing. */
const hearth = (s, log) => {
  const c = s.career, say = (t, at) => { if (!t || /undefined|NaN|\[object|null/.test(t)) { bad++; console.log(`  !! fire ${at}: ${t}`); } }, open = Fi.about(c).filter((m) => Fi.free(s, m)); Fi.about(c).forEach((m) => { say(Fi.standing(s, m), 'standing'); say(Fi.worthNow(m), 'worth'); Fi.known(m).forEach((t) => say(t, 'known')); }); if (Fi.overheard(s)) fires.saw++; if (!open.length) return;
  const m = open.sort((a, b) => (b.tale || 0) - (a.tale || 0))[rnd() < 0.7 ? 0 : Math.floor(rnd() * open.length)], E = Fi.evening(s, m.id); fires.evenings++; C.chips();
  if (E.quiet) { say(E.quiet, m.id); Fi.answer(s, m.id); fires.quiet++; } else { say(E.say, m.id); if (E.asks.length !== 3 || new Set(E.asks.map((a) => a[1])).size !== 3) { bad++; console.log('  !! asks'); } E.asks.forEach(([t]) => say(t, m.id)); const r = Fi.answer(s, m.id, rnd() < 0.5 ? [0, 1, 2].find((i) => TALKS[m.id].talks[(m.tale || 0)].asks[i][1] === 2) : Math.floor(rnd() * 3)); say(r.text, m.id); fires.tales++; } C.chips(); log.push(`      · An evening with ${COMPANIONS[m.id].name}`);
};
const races = { deals: 0, no: 0, dug: 0, promised: {}, moves: 0, on: {}, void: 0, close: 0, first: 0, stood: 0 }, fine = (t, at) => { if (!t || /undefined|NaN|\[object|null/.test(t)) { bad++; console.log(`  !! ${at}: ${t}`); } };
/** A season of standing for office: he bargains, digs, and promises. A keen man looks at who is in his way; the others do what comes into their heads. */
const stump = (s) => {
  const c = s.career, r = c.race, men = C.count(s), seats = OFFICES.find((o) => o.key === r.office).seats, rivals = men.filter((m) => !m.me); (r.news || []).forEach((n) => { races.moves++; fine(n.text, 'news'); }); rivals.forEach((m) => { fine(m.about, 'about ' + m.key); if (!m.face || !m.call) { bad++; console.log('  !! rival without a face', m.key); } });
  const near = rivals[seats - 1] || rivals[0], weak = rivals[Math.min(rivals.length - 1, seats)], who = way === 'keen' ? [near, weak] : [one(rivals), one(rivals)];
  if (way === 'keen' || rnd() < 0.4) { const x = Hu.dig(s, who[0].key); if (x) { races.dug++; fine(x.text, 'dig'); } } if (way === 'keen' || rnd() < 0.4) { const x = Hu.join(s, who[1].key); if (x) { races[c.race.deal ? 'deals' : 'no']++; fine(x.text, 'join'); } }
  const W = WEIGHTS[r.office], blocs = Object.keys(W).sort((a, b) => W[b] - W[a]); for (const b of way === 'keen' ? blocs.slice(0, 2) : [one(blocs)]) if (way === 'keen' || rnd() < 0.5) { const x = Hu.promise(s, b); if (x) { races.promised[b] = (races.promised[b] || 0) + 1; fine(x.text, 'promise'); } }
  if (way === 'keen') while (c.days > 1) { const b = blocs.map((k) => ({ k, v: W[k] * (Hu.worth(r, k, 12) / C.favourOf(s, k)) })).sort((a, z) => z.v - a.v)[0].k; if (!C.act(s, 'canvass', b)) break; }
};
/** Election day, with somebody making choices on it. */
const poll = (s, log) => {
  const c = s.career, D = Hu.hold(s); races.stood++; let n = 0;
  while (Hu.left(D).length && n++ < 40) {
    const T = Hu.now(s, D); if (T) { races.on[T.id] = (races.on[T.id] || 0) + 1; fine(T.title, T.id); fine(T.text, T.id); T.options.forEach((o) => { if (/undefined|NaN|null/.test(o.label + o.hint)) { bad++; console.log('  !! ' + T.id, o.label, o.hint); } }); const open = T.options.map((o, i) => [o, i]).filter(([o]) => !o.no); if (open.length < 2) { bad++; console.log('  !! nothing to choose at ' + T.id); } const k = way === 'keen' && T.id === 'thunder' ? (Hu.inIt(D) ? 1 : 0) : way === 'keen' && /last|money/.test(T.id) ? open[0][1] : one(open)[1], x = Hu.take(s, D, T, k); fine(x.text, T.id); if (x.again) races.void++; continue; }
    const r = Hu.call(s, D); if (!(r.mine >= 0 && r.mine <= 100) || !r.top) { bad++; console.log('  !! a strange count', r); }
  }
  const sum = D.men.reduce((a, m) => a + m.total, 0); if (Math.abs(sum - 1) > 0.001) { bad++; console.log('  !! the votes do not add up', sum); }
  const v = Hu.close(s, D); if (v.by < 0.012) races.close++; if (v.first) races.first++; if (v.men.filter((m) => m.in).length !== v.seats || v.men.filter((m) => m.me).length !== 1) { bad++; console.log('  !! wrong number elected'); } if (v.won !== !!c.elect) { bad++; console.log('  !! won and not elected'); } return v;
};
const wars = { sailed: 0, lasted: [], open: [], fields: [0, 0], sides: {}, rome: [] };
const wed = { chapters: {}, letters: {}, ours: {}, cold: {}, keys: 0, care: {}, lost: 0 };
/** How long the wars with Rome go on, and how they end. */
const warring = (s) => {
  const c = s.career, w = c.war; if (!w) return; if (c.phase === 'war') { if (s.towns[0].owner === 0 && !w.t0) { w.t0 = s.turn; wars.rome.push(s.turn - w.from); } w.t1 = s.turn; return; } if (w.t2 || w.t1 === undefined) return; w.t2 = true;
  wars.lasted.push(`${c.phase === 'dictator' ? 'won' : c.end || 'lost'} ${s.turn - w.from}`); for (const id in w.side) { const k = `${id} ${w.side[id]}`; wars.sides[k] = (wars.sides[k] || 0) + 1; }
};
const show = (s, q, log) => {
  const W = s.career.wife, wk = W && /^(her|lt)_/.test(q.id) ? q.id : null, was = W?.tale || 0, dead = s.career.children.filter((k) => k.dead).length;
  if (q.id === 'hearth') return hearth(s, log); if (q.id === 'row') fires.rows++; const wants = q.id.startsWith('want_') ? q.id.slice(5) : null; if (wants) fires.wanted[wants] = (fires.wanted[wants] || 0) + 1;
  if (q.id === 'table') return supper(s, q, log); if (q.id === 'foe_first') quarrels.begun++; if (q.id.startsWith('foe_')) quarrels.told++;
  if (q.id === 'men_vote') for (const v of q.x.came) if (v.won) men.won[v.office] = (men.won[v.office] || 0) + 1; else men.lost++; if (q.id === 'men_turn') men.turned++; if (q.id === 'gov_end') wells.push(q.x.well);
  if (q.id === 'trial') return trial(s, q, log);
  if (q.id === 'debate') return debate(s, q, log); if (q.id.startsWith('plot_')) plots[q.id.slice(5)] = (plots[q.id.slice(5)] || 0) + 1; if (q.id === 'aimed') aims.won++; if (q.id === 'aimlost') aims.lost++;
  if (q.id === 'homecoming') posts.push(`${s.career.back.kind}/${s.career.back.where}: ${s.career.back.won} won, ${s.career.back.killed} killed, ${s.career.back.taken} taken${q.x.won ? ' (triumph)' : ''}`);
  const set = S.stage(s, q); if (!set) { bad++; return console.log('  !! no such scene ' + q.id); }
  seen[q.id] = (seen[q.id] || 0) + 1;
  for (const [k, v] of Object.entries(set)) if (typeof v === 'string' && /undefined|NaN|\[object|null/.test(v)) { bad++; console.log(`  !! ${q.id}.${k}: ${v.slice(0, 160)}`); }
  const open = set.options.map((o, i) => [o, i]).filter(([o]) => !o.no); if (!open.length) { bad++; return console.log(`  !! ${q.id} has no way out`); }
  for (const o of set.options) if (/undefined|NaN/.test(o.label + o.hint)) { bad++; console.log(`  !! ${q.id}: ${o.label} / ${o.hint}`); }
  let k = one(open)[1];
  if (q.id === 'ultimatum') k = way === 'meek' ? 2 : way === 'bold' ? 0 : k; if (q.id === 'retire') k = 1;
  if (set.options[k].no) k = open[0][1];
  let r = S.choose(s, set, k);
  if (r.battle) { const b = r.battle, L = [b.mine, b.theirs].map((l) => l.reduce((n, u) => n + u.men, 0)); if (q.id === 'cw_eve') (wars.lines ??= []).push(L.join(':')); if (!L[0] || !L[1] || [...b.mine, ...b.theirs].some((u) => !(u.men > 0) || !u.name || !u.type)) { bad++; console.log('  !! no army at ' + q.id); } const won = wars.fields; if (q.id === 'cw_eve') { r = S.fought(s, b, { won: rnd() < 0.6, kills: 9, fell: rnd() < 0.2, mates: {} }); won[/^It breaks/.test(r.text) ? 0 : 1]++; } else r = S.fought(s, b, { won: rnd() < 0.7, kills: 6, fell: rnd() < 0.2, mates: {} }); }
  if (!r.text || /undefined|NaN|\[object/.test(r.text)) { bad++; console.log(`  !! ${q.id} option ${k}: ${r.text}`); }
  log.push(`      · ${set.title}: ${set.options[k].label}`);
  if (wk) { const w = s.career.wife, at = wk.startsWith('lt_') ? wed.letters : wed.chapters; at[wk] = (at[wk] || 0) + 1; if (wk === 'her_keys' && !w.care) { bad++; console.log('  !! no care'); } if (/_(cornelia|vibia|aelia)[123]$/.test(wk) && (w.tale || 0) !== was + 1) { bad++; console.log('  !! chapter does not count', wk); } if (/3$/.test(wk)) wed[w.bond === 'ours' ? 'ours' : 'cold'][w.id] = (wed[w.bond === 'ours' ? 'ours' : 'cold'][w.id] || 0) + 1; for (const t of [...Mg.knownOf(w), Mg.standingOf(w), ...Object.keys(Mg.CARES).map((k) => Mg.careText(w, k))]) if (!t || /undefined|null|NaN/.test(t)) { bad++; console.log('  !! wife text', t); } if (s.career.children.filter((k) => k.dead).length > dead) wed.lost++; }
  if (wants) { const m = C.mate(s.career, wants), to = m?.sworn ? fires.sworn : fires.refused; to[wants] = (to[wants] || 0) + 1; if (m && !m.answer) { bad++; console.log(`  !! ${q.id} option ${k} settles nothing`); } }
};
for (let g = 0; g < N; g++) {
  const s = C.newCareer({ seed: (seed0 + g) * 7919, stock: ['old', 'knight', 'soldier'][g % 3] }), log = []; let c = s.career, life = 0;
  const hooks = { move: async () => {}, capture: null, battle: async (ctx) => { const mine = ctx.attacker === 0 ? ctx.att : ctx.def, real = mine.map((u) => u.men); mine.forEach((u) => { u.men *= EDGE; }); const o = R.autoResolve(s, ctx); mine.forEach((u, i) => { u.men = real[i]; }); const k = ctx.attacker === 0 ? 'att' : 'def'; o[k] = o[k].map((m, i) => Math.min(real[i], Math.round(m / EDGE))); return o; }, report: (ctx, res) => { if (res && 'attLost' in res) C.afterBattle(s, ctx, res, (ctx.attacker === 0 ? ctx.att : ctx.def).some((u) => u.gen?.me) ? { kills: 5, fell: rnd() < 0.15, chiefFell: rnd() < 0.2, mates: {} } : null); } };
  const drain = () => { let n = 0; while (c.queue.length && c.phase !== 'over' && n++ < 20) { const q = c.queue.shift(); if (q.id === 'election') { if (!c.race) continue; const v = poll(s, log); if (v.men.length !== OFFICES.find((o) => o.key === v.office || o.id === v.office).field) { bad++; console.log('  !! field ' + v.men.length); } log.push(`      · ELECTION ${v.name}: ${v.won ? 'elected' : 'beaten'}, ${v.place} of ${v.men.length}`); (offices[v.office] ??= [0, 0])[v.won ? 0 : 1]++; } else show(s, q, log); } };
  drain(); let t = 0;
  for (; t < LONG; t++) {
    if (c.phase === 'over') {
      if (c.war && !c.war.t2 && c.war.t1 !== undefined) { c.war.t2 = true; wars.lasted.push(`${c.end} ${s.turn - c.war.from}`); }
      const h = heirs(s); lives[`${life + 1}: ${c.end}${h.length ? '' : ', no heir'}`] = (lives[`${life + 1}: ${c.end}${h.length ? '' : ', no heir'}`] || 0) + 1; if (!h.length || life > 2) break;
      if (['ides', 'first', 'laid'].includes(c.end)) { reigns++; reigned += s.turn - c.from; } ends[c.end] = (ends[c.end] || 0) + 1; succeed(s, one(h)); c = s.career; life++; log.push(`   ==== ${C.fullName(c)}, ${C.ageOf(s)}, son of ${c.father.name}`); check(s, `career ${g + 1}, heir ${life}`); if (C.ageOf(s) < 18 || C.ageOf(s) > 60) { bad++; console.log(`  !! an heir of ${C.ageOf(s)}`); } drain();
    }
    if (c.phase === 'dictator') { for (const id of Object.keys(D.DECREES).sort(() => rnd() - 0.5)) if (!D.mayDecree(s, id) && rnd() < (way === 'bold' ? 0.8 : 0.4)) { const r = D.decree(s, id); decreed[id] = (decreed[id] || 0) + 1; if (/undefined|NaN/.test(r.text)) { bad++; console.log(`  !! decree ${id}: ${r.text}`); } } if (!D.mayListen(s) && rnd() < 0.3) D.listen(s); }
    // his season: first his men, and his province
    if (rnd() < 0.8) {
      const told = (r, what) => { if (r && (!r.text || /undefined|NaN|\[object|null/.test(r.text))) { bad++; console.log(`  !! ${what}: ${r.text}`); } return r; };
      if (c.place === 'rome' && c.phase === 'rise' && M.men(c).length < 3 && c.days > 1 && rnd() < 0.4) { const y = one(M.seekers(s)); if (y && told(M.take(s, y.id), 'taken')) men.took++; }
      for (const m of [...M.men(c)]) {
        for (const k of M.canDo(m)) if (rnd() < 0.3 && told(M.ask(s, m.id, k), k)) men[k] = (men[k] || 0) + 1;
        if (M.STEPS[m.step + 1] && rnd() < 0.7) for (const k of ['name', 'men', 'money']) if (rnd() < 0.5) told(M.back(s, m.id, k), k);
        if (m.thanks < 45 && g % 2) for (const k of Object.keys(M.TEND)) if (rnd() < 0.4) told(M.tend(s, m.id, k), k);
      }
      for (const id in c.secrets || {}) if (rnd() < 0.12) { const r = told(Dn.press(s, id), 'pressed'); if (r) tables.pressed = (tables.pressed || 0) + 1; }
      if (G.governing(c)) G.setHand(s, way === 'bold' ? 2 : way === 'meek' ? 0 : Math.floor(rnd() * 3));
    }
    if (c.place === 'rome') {
      const o = C.nextOffice(s); for (const k of ['praetor', 'aedile', 'quaestor', 'consul']) if (k === (o.key || o.id)) C.stand(s, k);
      if (!c.race && !c.elect && c.held.includes('aedile') === false && c.held.includes('quaestor')) C.stand(s, 'aedile');
      if (c.purse > 1200 && rnd() < 0.5) for (const r in ROOMS) if (!c.rooms[r]) { C.furnish(s, r); break; }
      while (c.favours.length) { const n = c.favours.length; if (!C.favour(s, 0, rnd() < 0.7)) C.favour(s, 0, false); if (c.favours.length >= n) break; }
      if (c.race && c.purse < 300) C.borrow(s, 600);
      if (c.race) stump(s);
      for (let k = 0; k < 12 && c.days > 0; k++) { const key = one(c.race ? ['canvass', 'canvass', 'bribe', 'games', 'speak'] : Object.keys(C.ACTS)), A = C.ACTS[key]; const arg = A.ask === 'person' || A.ask === 'rival' ? one(C.living(c)) : A.ask === 'bloc' ? one(['fathers', 'knights', 'city', 'country', 'soldiers']) : A.ask === 'size' ? one(['small', 'fine', 'great']) : undefined; const r = C.act(s, key, arg); if (r && (!r.text || /undefined|NaN/.test(r.text))) { bad++; console.log(`  !! ${key} ${arg}: ${r.text}`); } }
    } else {
      if (c.phase === 'war') { const w = c.war; fine(Cw.about(s), 'war'); const Q = Cw.tally(s); fine(Q.italy + Q.city + Q.end + Q.share, 'war'); for (const id in w.side) if (!w.side[id]) { bad++; console.log('  !! no side ' + id); } w.log.forEach((l) => fine(l.text, 'war log')); if (!Cw.maySail(s) && rnd() < 0.5) { wars.sailed++; fine(Cw.sail(s), 'sail'); } }
      if (rnd() < 0.5) C.act(s, one(['letters', 'report', 'gift', 'fair', 'skim', 'fire', 'fire', 'write']), one(C.living(c)));
      const free = R.unitsOfFaction(s, PLAYER).find((u) => !u.gen), m = c.retinue.find((x) => COMPANIONS[x.id].commands && !x.leads); if (free && m && rnd() < 0.3) C.sendMate(s, m.id, free.id);
      const t = c.post?.task, base = c.post?.base, goal = c.split ? 0 : t?.kind === 'take' ? t.town : null;
      if (goal !== null) {
        for (const src of [...s.towns.keys()].filter((i) => s.towns[i].owner === 0)) { const u = s.towns[src].units; if (u.length > 3 && !s.towns[src].siege && s.towns[goal].owner !== 0) await marchToward(s, { town: src }, u.slice(1).map((x) => x.id), goal, hooks); }
        for (const a of s.armies.filter((x) => x.f === 0)) {
          if (!s.armies.includes(a)) continue;
          if (isTown(a.at) && s.towns[a.at].siege?.by === 0) { if (s.towns[a.at].siege.turns >= 1 && R.stackStrength(a.units) * EDGE > R.stackStrength(s.towns[a.at].units)) await engage(s, R.prepareStorm(s, a.at), hooks); }
          else if (s.towns[goal].owner !== 0) await marchToward(s, { army: a.id }, a.units.map((x) => x.id), goal, hooks);
        }
      }
      for (const a of s.armies.filter((x) => x.band)) { // raiders: whoever is nearest marches out, fights and comes home
        bands++; const was = c.rec.won, near = LINKS[a.at].map((l) => l.to), src = near.find((n) => isTown(n) && s.towns[n].owner === 0 && !s.towns[n].siege);
        let me = s.armies.find((x) => x.f === 0 && near.includes(x.at) && R.marchesLeft(x.units) >= 1);
        if (!me && src !== undefined && R.stackStrength(s.towns[src].units) * EDGE > R.stackStrength(a.units)) me = R.detach(s, { town: src }, s.towns[src].units.map((u) => u.id));
        if (me) { if (R.stackStrength(me.units) * EDGE > R.stackStrength(a.units)) { await engage(s, R.prepareField(s, me, a), hooks); fights++; if (!s.armies.includes(a)) broken++; } if (s.armies.includes(me)) { if (isTown(me.at)) R.putBack(s, me); else if (src !== undefined) await marchToward(s, { army: me.id }, null, src, hooks); } }
        else if (c.post && !s.towns[c.post.base].siege) { const u = s.towns[c.post.base].units; if (s.towns[c.post.base].owner === 0 && u.length > 3) await marchToward(s, { town: c.post.base }, u.slice(1).map((x) => x.id), a.band.town, hooks); }
      }
      if (c.phase !== 'war' || s.turn % 3 === 0) await aiTurn(s, PLAYER, hooks);
    }
    drain(); if (c.phase === 'over') continue;
    await endTurn(s, hooks, {}); C.season(s, S.pickScene); check(s, `career ${g + 1}, season ${s.turn}`); warring(s); drain(); if (process.env.SAVE && g === 0 && c.place === 'rome' && c.rank >= +(process.env.RANK || 2) && c.phase === 'rise' && !c.queue.length) { writeFileSync(process.env.SAVE, JSON.stringify(s)); process.exit(0); }
    if (c.phase === 'war' || s.turn % 20 === 0) log.push(`   ${R.dateOf(s.turn)}, aged ${C.ageOf(s)}: ${OFFICES[c.rank].name}, ${c.place}${c.post ? '/' + (c.post.where || c.post.kind) : ''}; auct ${c.auct | 0} pop ${c.pop | 0} love ${c.love | 0} purse ${c.purse | 0} owes ${C.owes(c)}; ${c.clients.length} clients, ${c.retinue.length} friends; towns: him ${R.townsOf(s, 0).length}, Rome ${R.townsOf(s, 2).length}, ${[1, 3, 4].map((f) => R.townsOf(s, f).length)}${c.phase === 'war' ? `; strength ${R.factionStrength(s, 0) | 0} to ${R.factionStrength(s, 2) | 0}, Rome held by ${s.towns[0].units.length}${s.towns[0].siege ? ' (besieged)' : ''}, his armies ${s.armies.filter((a) => a.f === 0).map((a) => a.units.length + '@' + a.at)}, chest ${s.treasury[0] | 0} to ${s.treasury[2] | 0}` : ''}`);
  }
  const end = c.end || c.phase; ends[end] = (ends[end] || 0) + 1; tops[OFFICES[c.rank].name] = (tops[OFFICES[c.rank].name] || 0) + 1;
  allPast.push(...(c.enemyPast || []));
  for (const n of namesOf(c)) names[n.name] = (names[n.name] || 0) + 1;
  console.log(`career ${g + 1} (${c.me.stock}): ${end} at ${C.ageOf(s)}, ${OFFICES[c.rank].name}; ${c.rec.won} won, ${c.rec.lost} lost, ${c.rec.triumphs} triumphs, ${c.rec.elections} elections won, ${c.rec.defeats} lost, held ${c.held}`);
  if (g < 1) console.log(log.join('\n'));
}
console.log('ends', JSON.stringify(ends), '\nhighest', JSON.stringify(tops), '\nelections', JSON.stringify(offices), '\nnever seen:', [...Object.keys(S.SCENES), ...Object.keys(MORE)].filter((k) => !seen[k]).join(' '));
console.log('laws', Object.entries(laws).map(([k, L]) => `${k} ${L.n} (passed ${L.passed}, carried ${L.won} of ${L.stood})`).join(', '), '\nplots', JSON.stringify(plots), 'aims', JSON.stringify(aims), 'names', JSON.stringify(names));
console.log('trials', Object.entries(trials).map(([k, J]) => `${k} ${J.won}/${J.n}`).join(', '), '\ndecrees', JSON.stringify(decreed), reigns ? `, reigns of ${(reigned / reigns).toFixed(1)} seasons` : '', '\nlives', JSON.stringify(lives));
console.log('commands:\n  ' + posts.join('\n  '));
console.log('his men', JSON.stringify(men), '\nprovinces left at', wells.sort((a, b) => a - b).join(' '));
console.log(`raiders: ${bands} seasons of them, ${fights} fights, ${broken} bands broken`);
for (const p of allPast) quarrels.ends[p.end] = (quarrels.ends[p.end] || 0) + 1; console.log('dinners', JSON.stringify(tables)); console.log('races', JSON.stringify(races)); console.log('enemies', JSON.stringify(quarrels)); console.log('fires', JSON.stringify(fires)); console.log('marriage', JSON.stringify(wed)); console.log('wars', JSON.stringify(wars));
console.log(bad ? `${bad} problems` : 'no problems'); process.exit(bad ? 1 : 0);
