// A career: one man's climb from a borrowed command to the consulship, and what he does when the climb runs out. Pure rules, no page.
// The world he climbs in is the campaign's own (see campaign/rules.js): the player is power 0, his command; the Republic is power 2,
// bound to him in every war until he crosses into Italy. Everything that is his own is in state.career, called c throughout.
import * as M from './men.js';
import * as G from './govern.js';
import { raid } from './raiders.js';
import { TOWNS, NEIGHBOURS, UNITS, FACTIONS, PLAYER, REBELS, REPUBLIC, STACK_LIMIT, OWNERS_100, TOWNS_OF, isTown, speedOf, setAge, the } from '../campaign/data.js';
import * as R from '../campaign/rules.js';
import * as H from '../campaign/hero.js';
import { STOCKS, OFFICES, rankOf, BLOCS, WEIGHTS, CAST, RUNNERS, COMPANIONS, RETINUE_MOST, CLIENTS, ROOMS, FAVOURS } from './people.js';

import * as I from './intrigue.js';
import { nextLaw } from './floor.js';
import { caseFor } from './courts.js';
import { reigning } from './reign.js';
import { nameThem } from './heir.js';
import * as E from './enemy.js';
import * as Fi from './fire.js';
import * as Mg from './marriage.js';
import * as Hu from './hustings.js';
import * as Cw from './civil.js';
import { consuls } from './fasti.js';
export const leanTo = I.leanTo;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = R.rand, pick = R.pick;
export const START_AGE = 23, ROMA = 0;
/** Who holds what in the spring of 100 BC: 0 is nobody yet, 1 the Gauls, 2 the Republic, 3 Pontus, 4 the tribes of the Danube, 5 rebels. */
const OWNERS = OWNERS_100;

/** The season he was born in, counted from the spring of 100 BC. */
export const bornOf = (c) => c.me.born ?? -4 * START_AGE;
export const ageOf = (state) => Math.floor((state.turn - bornOf(state.career)) / 4);
export const yearOf = (turn) => { const y = 100 - Math.floor(turn / 4); return y > 0 ? `${y} BC` : `AD ${1 - y}`; };
export const seasonOf = (state) => state.turn % 4;
export const fullName = (c) => `${c.me.first} ${c.me.family} ${c.me.last}`;
export const inRome = (state) => state.career.place === 'rome';
export const rivalOf = (c, id) => c.people[id];
export const office = (c) => OFFICES[c.rank];
export const has = (c, id) => c.retinue.some((m) => m.id === id);
export const mate = (c, id) => c.retinue.find((m) => m.id === id);
export const owes = (c) => c.debts.reduce((s, d) => s + d.n, 0);
export const canBorrow = (c) => Math.max(0, 1200 + 1300 * c.rank + 20 * c.auct - owes(c));
/** Something he will be remembered for. */
export function record(state, text, tone = '') { state.career.story.push([state.turn, text, tone]); }

// ---------- what things do to him ----------
// Every change goes through fx, so that whoever is showing the scene can show what it cost: chips() hands over what has gathered.
let got = [];
/** For the rules that live elsewhere: something that has changed, to be shown under what is told. */
export const tell = (name, n) => chip(name, n);
export const chips = () => { const g = got; got = []; return g; };
const chip = (name, n, good = n > 0) => { n = Math.round(n); if (!n) return; const g = got.find((x) => x.name === name); if (!g) got.push({ name, n, good }); else if (g.n + n) { const bad = g.good !== g.n > 0; g.n += n; g.good = g.n > 0 !== bad; } else got = got.filter((x) => x !== g); };
export function fx(state, d) {
  const c = state.career;
  for (const k of ['auct', 'pop', 'love']) if (d[k]) { const was = c[k]; c[k] = clamp(c[k] + (d[k] > 0 && k !== 'love' ? d[k] * (1.05 - was / 125) : d[k]), 0, 100); // (the better known a man is, the less each thing adds)
    chip({ auct: 'auctoritas', pop: 'popularity', love: 'the army’s love' }[k], c[k] - was); }
  if (d.purse) { c.purse += d.purse; chip('silver', d.purse); }
  if (d.chest) { state.treasury[PLAYER] += d.chest; chip('war chest', d.chest); }
  if (d.debt) { lend(c, d.debt[0], d.debt[1]); chip('debt', d.debt[1], false); }
  if (d.voice) { c.voice = clamp(c.voice + d.voice, 1, 6); chip('eloquence', d.voice); }
  for (const id in d.rel || {}) { const p = c.people[id]; if (!p || p.dead) continue; const was = p.rel; p.rel = clamp(p.rel + d.rel[id], -100, 100); chip(CAST[id].call, p.rel - was); }
  for (const id in d.loyal || {}) { const m = mate(c, id); if (m) { const was = m.loyal; m.loyal = clamp(m.loyal + d.loyal[id], 0, 100); chip(COMPANIONS[id].name, m.loyal - was); } }
  if (d.crime) { c.crimes.push({ what: d.crime[0], n: d.crime[1], turn: state.turn }); chip('grounds to prosecute you', d.crime[1], false); }
  if (d.xp) { const up = H.earn(state.hero, d.xp); chip('experience', d.xp); if (up) got.push({ name: `level ${state.hero.level}`, n: 0, good: true }); }
  if (d.wife && c.wife) { c.wife.love = clamp(c.wife.love + d.wife, 0, 100); chip(c.wife.name, d.wife); }
}
function lend(c, to, n) { const d = c.debts.find((x) => x.to === to); if (d) d.n += n; else c.debts.push({ to, n }); }
/** Pays off what is owed, dearest lender first. Returns what was paid. */
export function repay(state, n) {
  const c = state.career; let left = Math.min(n, Math.max(0, c.purse)), paid = 0;
  for (const d of c.debts.sort((a, b) => b.n - a.n)) { const p = Math.min(d.n, left); d.n -= p; left -= p; paid += p; }
  c.debts = c.debts.filter((d) => d.n > 0); c.purse -= paid;
  if (paid) chip('silver', -paid);
  return paid;
}

// ---------- the beginning ----------
export function newCareer({ seed = 1, level = 1, first = 'Gaius', family = 'Marcius', last = 'Aquila', stock = 'knight', face = 0 } = {}) {
  setAge('career'); nameThem(null);
  const state = R.newCampaign(seed, level, OWNERS), S = STOCKS[stock].gives;
  const people = {};
  for (const id in CAST) { const p = CAST[id]; people[id] = { rel: p.rel, rank: p.rank, auct: p.auct, pop: p.pop, dead: false }; }
  state.age = 'career';
  state.treasury = [0, 420, 2200, 620, 480, 0];
  const c = state.career = {
    v: 1, me: { first, family, last, stock, face }, auct: S.auct, pop: S.pop, love: 20, purse: S.purse, debts: S.debt ? [{ to: 'crassipes', n: S.debt }] : [], voice: 2,
    rank: 1, held: [], place: 'province', post: null, race: null, elect: null, days: 3, people, clients: [], favours: [], retinue: [], wife: null, children: [], mother: true,
    rooms: {}, trophies: [], crimes: [], suit: null, flags: {}, due: [], queue: [], seen: {}, last: {}, phase: 'rise', split: false, end: null, story: [],
    rec: { won: 0, lost: 0, killed: 0, towns: 0, triumphs: 0, elections: 0, defeats: 0 },
  };
  if (S.sword) state.hero.skills.sword = 1;
  // the Republic keeps its best men at home and on the northern roads
  for (const [i, kinds] of [[ROMA, ['legion', 'legion', 'equites']], [1, ['legion']], [3, ['legion', 'auxilia']], [14, ['legion', 'archers']], [12, ['auxilia']], [8, ['auxilia']], [7, ['legion']], [PERGAMUM, ['legion', 'auxilia']]]) { state.towns[i].b.barracks = Math.max(state.towns[i].b.barracks, i === ROMA ? 2 : 1); R.station(state, i, kinds.map((k) => R.makeUnit(state, k))); }
  for (const [a, b] of [[1, 4]]) { state.rel[a][b] = state.rel[b][a] = 'war'; }
  state.rel[PLAYER][REPUBLIC] = state.rel[REPUBLIC][PLAYER] = 'ally'; state.standing[PLAYER][REPUBLIC] = state.standing[REPUBLIC][PLAYER] = 60;
  R.declareWar(state, REPUBLIC, 1, { chain: false }); state.log = [];
  join(c, 'hermes'); if (stock === 'soldier') join(c, 'ferox');
  startPost(state, 'tribune', 'cisalpine');
  addClient(c, stock === 'old' ? 'poet' : stock === 'knight' ? 'baker' : 'town');
  record(state, `${fullName(c)}, ${STOCKS[stock].short}, aged ${START_AGE}, is sent north as a military tribune.`);
  c.queue = [{ id: 'prologue' }];
  return state;
}
export function join(c, id) { if (has(c, id) || c.retinue.length >= RETINUE_MOST) return false; c.retinue.push({ id, loyal: COMPANIONS[id].loyal, skill: COMPANIONS[id].skill, kills: 0, battles: 0, hurt: 0 }); return true; }
export function addClient(c, kind) { const k = CLIENTS.find((x) => x.kind === kind); if (!k || c.clients.some((x) => x.kind === kind)) return false; c.clients.push({ kind, bond: 60 }); return true; }
export const clientOf = (x) => CLIENTS.find((k) => k.kind === x.kind);

// ---------- commands ----------
const PERGAMUM = TOWNS.findIndex((t) => t.name === 'Pergamum');
/** Where a man may be sent: the chief cities he governs there (and with them the lesser towns of their provinces), whom he can expect to fight, and who may have it. */
export const THEATRES = {
  cisalpine: { name: 'Cisalpine Gaul', towns: [2], foe: 1, text: 'The Po valley. Rich fields, wet winters, and Gauls the other side of a very low pass.', for: ['tribune'] },
  sicily: { name: 'Sicily', towns: [11], foe: 0, text: 'Corn, temples and tax records. Nobody ever won a triumph in Sicily, and nobody ever came home poor.', for: ['quaestor'] },
  spain: { name: 'Further Spain', towns: [8], foe: 5, text: 'The edge of the world, and Lusitanians in the hills who have not been told it is Roman.', for: ['quaestor', 'legate'] },
  narbo: { name: 'The Province', towns: [3], foe: 1, text: 'Massilia and the Rhône road, with free Gaul at the end of it.', for: ['quaestor', 'legate'] },
  africa: { name: 'Africa', towns: [7], foe: 5, text: 'Ruins, olives, and a Numidian prince who has read about Jugurtha and drawn the wrong conclusion.', for: ['legate', 'praetor'] },
  hispania: { name: 'Both Spains', towns: [8, 9], foe: 5, text: 'Silver mines, long roads, and the hill towns of Lusitania.', for: ['praetor'] },
  macedonia: { name: 'Macedonia', towns: [14, 12], foe: 4, text: 'Alexander’s country. It has come down in the world, and the Danube is not far enough away.', for: ['praetor'] },
  gaul: { name: 'Both Gauls', towns: [2, 3, 15], foe: 1, text: 'Everything between the Rhône and the Ocean, if you can take it. It is a very great deal of land, and all of it is brave.', for: ['consul'] },
  east: { name: 'Asia and the war with Pontus', towns: [PERGAMUM, 14, 12], foe: 3, text: 'A king with a navy, a treasury and twenty-two languages, all of which he has used to insult you.', for: ['consul'] },
  danube: { name: 'Illyricum and the Danube', towns: [15, 2, 14], foe: 4, text: 'Mountains, then forest, then more of both. Gold under some of it.', for: ['consul'] },
};
const POSTS = {
  tribune: { seasons: 8, chest: 220, units: ['legion', 'auxilia', 'equites', 'archers'] },
  quaestor: { seasons: 5, chest: 250, units: ['legion', 'auxilia', 'equites'] },
  legate: { seasons: 5, chest: 260, units: ['legion', 'legion', 'auxilia', 'archers', 'equites'] },
  praetor: { seasons: 8, chest: 500, units: ['legion', 'legion', 'legion', 'auxilia', 'archers', 'equites', 'equites'] },
  consul: { seasons: 16, chest: 900, units: ['legion', 'legion', 'legion', 'legion', 'legion', 'legion', 'auxilia', 'auxilia', 'archers', 'archers', 'equites', 'equites', 'equites'] },
};
export const POST_NAME = { tribune: 'Military tribune', quaestor: 'Quaestor', legate: 'Legate', praetor: 'Propraetor', consul: 'Proconsul' };
export const termOf = (kind) => POSTS[kind].seasons;
/** The commands open to a man of this standing now: those where the Republic still holds a town to put him in. */
export const theatresFor = (state, kind) => Object.keys(THEATRES).filter((k) => THEATRES[k].for.includes(kind) && THEATRES[k].towns.some((i) => state.towns[i].owner === REPUBLIC && !state.towns[i].siege));

export function startPost(state, kind, where) {
  const c = state.career, T = THEATRES[where], P = POSTS[kind];
  const own = (i) => state.towns[i].owner === REPUBLIC && !state.towns[i].siege, chief = T.towns.filter(own);
  const towns = [...chief, ...T.towns.flatMap((i) => TOWNS_OF[TOWNS[i].prov].slice(1)).filter(own)];
  R.handOver(state, REPUBLIC, PLAYER, towns, false);
  const units = P.units.map((k) => R.makeUnit(state, k)); if (kind === 'consul' && c.flags.veterans) units.slice(0, 4).forEach((u) => { u.xp = 1; });
  R.station(state, towns[0], units);
  for (const i of towns) state.towns[i].b.barracks = Math.max(state.towns[i].b.barracks, kind === 'consul' ? 2 : 1);
  state.treasury[PLAYER] = P.chest;
  if (T.foe && T.foe !== REBELS && state.alive[T.foe] && !R.atWar(state, REPUBLIC, T.foe)) { state.truce[REPUBLIC][T.foe] = state.truce[T.foe][REPUBLIC] = 0; R.declareWar(state, REPUBLIC, T.foe, { chain: false }); }
  const t = R.tally(state);
  c.post = { kind, where, towns, base: towns[0], from: state.turn, until: state.turn + P.seasons, longer: 0, stipend: Math.round(units.reduce((s, u) => s + R.unitUpkeep(u), 0) * 0.85), task: null, tasks: 0, start: { won: t.won, killed: t.killed, taken: t.taken } };
  c.place = 'province';
  lead(state); newTask(state);
}
/** His own star: what soldiers think of him as a general, from 1 to 5. */
export const stars = (state) => clamp(1 + Math.floor((state.hero.level - 1) / 3) + (state.career.rec.won >= 8 ? 1 : 0), 1, 5);
/** Sees to it that he rides with one of his own units, whenever he has any. */
export function lead(state) {
  const c = state.career; if (c.place !== 'province') return null;
  const units = R.unitsOfFaction(state, PLAYER); let u = units.find((x) => x.gen?.me);
  c.gen ??= { name: `${c.me.first} ${c.me.family} ${c.me.last}`, me: true, cmd: 1, wins: 0, born: bornOf(c), traits: [], rec: { won: 0, lost: 0, towns: 0 }, deeds: [], fought: state.turn };
  if (!u) {
    const base = c.post && state.towns[c.post.base]?.owner === PLAYER ? state.towns[c.post.base].units : [], free = (base.some((x) => !x.gen) ? base : units).filter((x) => !x.gen).sort((a, b) => R.unitStrength(b) - R.unitStrength(a));
    u = free[0]; if (!u) return null;
    u.gen = c.gen;
  } else c.gen = u.gen;
  c.gen.cmd = Math.max(c.gen.cmd, stars(state)); muster(state);
  return u;
}
/** What those about him are worth to the army he leads: nerve for the foot, and weight for the horse. */
export function muster(state) {
  const c = state.career, by = (id) => { const m = mate(c, id); return m && !m.leads && !m.hurt ? (m.sworn ? 2 : 1) : 0; }, staff = { foot: [0, 4, 7][by('ferox')], horse: [0, 0.15, 0.3][by('varenus')] };
  if (c.gen) if (staff.foot || staff.horse) c.gen.staff = staff; else delete c.gen.staff;
  return staff;
}
/** One of his friends takes a command, riding with a unit of the player's (unitId), or comes back to his side (unitId null). */
export function sendMate(state, id, unitId) {
  const m = mate(state.career, id), C = COMPANIONS[id]; if (!m || !C.commands) return false;
  const units = R.unitsOfFaction(state, PLAYER), now = units.find((u) => u.gen?.mate === id);
  if (now) { m.gen = now.gen; delete now.gen; }
  if (unitId === null) { m.leads = false; muster(state); return true; }
  const u = units.find((x) => x.id === unitId); if (!u || u.gen) return false;
  u.gen = m.gen || { name: C.name, mate: id, cmd: C.commands, wins: 0, born: state.turn - 4 * 34, traits: [], rec: { won: 0, lost: 0, towns: 0 }, deeds: [], fought: state.turn };
  u.gen.cmd = Math.max(u.gen.cmd, C.commands + (m.sworn ? 1 : 0)); m.leads = true; muster(state); return true;
}
function newTask(state) {
  const c = state.career, p = c.post; if (!p || c.split) return;
  const T = THEATRES[p.where], left = p.until - state.turn; if (left < 3) return;
  const mine = R.townsOf(state, PLAYER), near = new Set(mine.flatMap((i) => NEIGHBOURS[i].map((n) => n.to)));
  const marks = [...near].filter((i) => R.atWar(state, PLAYER, state.towns[i].owner) && state.towns[i].owner !== PLAYER && !(state.towns[i].siege && state.towns[i].siege.by !== PLAYER)).sort((a, b) => (state.towns[b].owner === T.foe) - (state.towns[a].owner === T.foe) || R.stackStrength(state.towns[a].units) - R.stackStrength(state.towns[b].units));
  const big = { tribune: 1, quaestor: 1, legate: 1, praetor: 1.6, consul: 2.4 }[p.kind], due = Math.min(p.until, state.turn + (p.kind === 'tribune' ? 7 : 6)), killed = R.tally(state).killed;
  if (T.foe && marks.length && (p.tasks % 2 === 1 || p.kind !== 'tribune')) p.task = { kind: 'take', town: marks[0], due, auct: Math.round(4 * big), purse: Math.round(120 * big) };
  else if (T.foe) p.task = { kind: 'kill', n: Math.round((p.kind === 'tribune' ? 70 : 110) * big), was: killed, due, auct: Math.round(3 * big), purse: Math.round(90 * big) };
  else p.task = { kind: 'hold', due: p.until, auct: 3, purse: 260 };
}
export function taskText(state, t = state.career.post?.task) {
  if (!t) return '';
  if (t.kind === 'take') return `Take ${TOWNS[t.town].name}`;
  if (t.kind === 'kill') return `Break the enemy in the field: ${Math.min(t.n, R.tally(state).killed - t.was)} of ${t.n} killed`;
  return 'Keep the province quiet and the grain ships full';
}
/** Has he done what he was sent to do, or run out of time? Returns 'done', 'failed' or null. */
export function checkTask(state) {
  const c = state.career, p = c.post, t = p?.task; if (!t) return null;
  const word = t.kind === 'take' && state.towns[t.town].owner !== REPUBLIC ? R.orderCheck(state, t) : null; if (t.kind === 'take') t.due = Math.min(t.due, p.until);
  if (word === 'void') { R.note(state, `${TOWNS[t.town].name} has gone to people Rome is at peace with. The Senate withdraws its order, and nobody blames you.`, '', t.town); p.task = null; newTask(state); return null; }
  const done = t.kind === 'take' ? state.towns[t.town].owner === PLAYER || !!t.helped || state.towns[t.town].owner === REPUBLIC && !c.split : t.kind === 'kill' ? R.tally(state).killed - t.was >= t.n : state.turn >= t.due;
  if (done) {
    const own = t.kind !== 'take' || state.towns[t.town].owner === PLAYER || !!t.helped;
    fx(state, { auct: own ? t.auct : 1, purse: own ? t.purse : 0 }); p.tasks++;
    R.note(state, own ? `The Senate has your report: “${taskText(state, t).replace(/:.*/, '')}”, done. It votes you its thanks, and ${t.purse} in silver.` : `Others took ${TOWNS[t.town].name} before you did.`, own ? 'good' : '', t.town ?? -1);
    if (own) record(state, t.kind === 'take' ? `Takes ${TOWNS[t.town].name}, as the Senate asked.` : t.kind === 'kill' ? `Breaks the enemy in ${THEATRES[p.where].name}.` : `Governs ${THEATRES[p.where].name} quietly, and leaves it standing.`, 'good');
    p.task = null; newTask(state); chips(); return 'done';
  }
  if (state.turn >= t.due) { fx(state, { auct: -2 }); chips(); R.note(state, `The Senate asked you to ${taskText(state, t).replace(/^./, (x) => x.toLowerCase()).replace(/:.*/, '')}, and it was not done. Corvinus has read the letter aloud.`, 'bad'); p.tasks++; p.task = null; newTask(state); return 'failed'; }
  return null;
}
/** What he has done in this command so far. */
export const sofar = (state) => { const t = R.tally(state), s = state.career.post.start; return { won: t.won - s.won, killed: t.killed - s.killed, taken: t.taken - s.taken }; };
/** Could he ask for a triumph for it? Only a man with full powers may, with a great victory behind him. */
export const triumphant = (state, did = sofar(state)) => ['praetor', 'consul'].includes(state.career.post?.kind) && (did.killed >= (did.taken >= 1 ? 160 : 300));
const FIELD = ['alexander', 'mutiny', 'chief', 'embassy', 'river', 'taxman', 'rivals', 'spear', 'home'];
/** The command is over: the province and its army go back to the Republic, and he goes home. */
export function endPost(state, quiet = false) {
  const c = state.career, p = c.post; if (!p) return null;
  const did = sofar(state), won = triumphant(state, did), units = R.unitsOfFaction(state, PLAYER);
  for (const u of units) if (u.gen?.me) delete u.gen; else if (u.gen?.mate) { const m = mate(c, u.gen.mate); if (m) { m.gen = u.gen; m.leads = false; } delete u.gen; }
  const chest = Math.max(0, Math.round(state.treasury[PLAYER]));
  R.handOver(state, PLAYER, REPUBLIC);
  state.treasury[REPUBLIC] += chest; state.treasury[PLAYER] = 0;
  c.queue = c.queue.filter((q) => !FIELD.includes(q.id) && !/^gov_/.test(q.id)); // (nothing that was waiting for him there follows him home)
  if (!quiet) G.leaves(state, p); c.place = 'rome'; c.post = null; c.days = daysOf(c); c.back = { ...did, where: p.where, kind: p.kind, chest };
  if (!quiet) { record(state, `Comes home from ${THEATRES[p.where].name}: ${did.won} battles won, ${did.taken} towns taken.`); c.queue.push({ id: 'homecoming', x: { won } }); }
  return c.back;
}

// ---------- the city ----------
export const daysOf = (c) => 3 + (has(c, 'hermes') ? 1 : 0);
const room = (c, k) => !!c.rooms[k];
/** His eloquence as it tells on the day: a library helps. */
export const tongue = (c) => c.voice + (room(c, 'library') ? 1 : 0) + (mate(c, 'hermes')?.sworn ? 1 : 0);
/** The great men who are alive and in play. */
export const living = (c) => Object.keys(CAST).filter((id) => !c.people[id].dead);
const asks = (c) => (c.held.includes('consul') ? 'consul' : 'legate');
const reward = (c, n) => n * (0.7 + 0.15 * tongue(c));
/**
 * What he can do with his days. where: 'rome', 'province' or 'any'. ask: what it needs to be told ('person', 'bloc', 'size').
 * no(state, arg) says why not; run(state, arg) does it and returns what happened.
 */
export const ACTS = {
  speak: { name: 'Speak in the Forum', pic: 'forum', where: 'rome', text: 'Climb the Rostra and say something people will repeat.',
    run(s) { const c = s.career, r = rand(s) + 0.07 * tongue(c); if (rand(s) < 0.22 && c.voice < 6) fx(s, { voice: 1 });
      if (r < 0.28) { fx(s, { pop: -1 }); return pick(s, ['A dog walks on to the platform halfway through and gets the larger share of the applause.', 'It rains. You go on. So does the rain, and it is better attended.']); }
      if (r > 1) { fx(s, { pop: reward(c, 6), auct: 1 }); return pick(s, ['You find the line, and the crowd takes it out of your mouth and carries it down to the river. By evening it is on walls.', 'For the length of one sentence there is no sound in the Forum at all. Then there is a great deal.']); }
      fx(s, { pop: reward(c, 3) }); return pick(s, ['A good crowd and a warm one. A sausage seller tells you it was better than Tuesday.', 'You speak for an hour on the grain supply and nobody leaves. That is not a small thing.', 'They cheer in the right places. Naso’s people are counting how many.']); } },
  court: { name: 'Defend a man in court', pic: 'court', where: 'rome', text: 'Somebody is always being prosecuted. Some of them will be grateful.',
    run(s) { const K = caseFor(s, 'defend'); if (K) { s.career.queue.push({ id: 'trial', x: { case: K } }); return 'There is a man waiting on the steps of the court. He has been waiting there for some days, for anyone at all.'; }
      const c = s.career, r = rand(s) + 0.09 * tongue(c), open = CLIENTS.filter((k) => !k.province && !c.clients.some((x) => x.kind === k.kind));
      if (r < 0.42) { fx(s, { auct: -1 }); return 'You lose. He was guilty, which did not help, and he said so, which helped less.'; }
      const k = open.length && c.clients.length < 9 && rand(s) < 0.75 ? pick(s, open) : null; fx(s, { auct: 2, pop: 1, rel: { facundus: 2 } });
      if (k) { addClient(c, k.kind); return `Acquitted. ${k.name} kisses your hand on the steps, in front of everyone, which is the point. He is your client now, and so are his cousins.`; }
      return 'Acquitted. The jury was out for as long as it takes to eat an apple.'; } },
  dinner: { name: 'Give a dinner', pic: 'dining', where: 'rome', ask: 'person', cost: (s) => (room(s.career, 'dining') ? 90 : 140), text: 'Oysters, flute girls, and one conversation that matters.',
    run(s, id) { s.career.queue.unshift({ id: 'table', x: { guest: id } }); return `The couches are made up. ${CAST[id].call} has sent back to say yes.`; } },
  games: { name: 'Give games', pic: 'arena', where: 'rome', ask: 'size', text: 'The people have long memories for lions and short ones for everything else.',
    run(s, size) { const G = GAMES[size]; fx(s, { purse: -G.cost, pop: G.pop, auct: size === 'great' ? 3 : 0, rel: size === 'great' ? { corvinus: -5 } : {} }); return G.told; } },
  accuse: { name: 'Prosecute someone', pic: 'court', where: 'rome', ask: 'rival', text: 'The quick way to be noticed. It is also how one acquires enemies, and in Rome they keep.',
    no: (s) => (s.turn - (s.career.last.accuse ?? -9) < 4 ? 'Once a year is enough. People start to talk.' : null),
    run(s, id) { const c = s.career, p = c.people[id]; c.last.accuse = s.turn; const K = caseFor(s, 'accuse', id); if (K) { c.queue.push({ id: 'trial', x: { case: K } }); return `You lay the charge before the praetor. By noon ${CAST[id].call} has heard of it, and by evening so has everybody else.`; } const r = rand(s) + 0.08 * tongue(c) + (c.auct - p.auct) / 200; if (rand(s) < 0.4 && c.voice < 6) fx(s, { voice: 1 });
      if (r > 0.78) { fx(s, { auct: 6, pop: 5, rel: { [id]: -45 } }); p.auct = Math.max(5, p.auct - 14); p.shamed = s.turn; record(s, `Prosecutes ${CAST[id].name}, and wins.`, 'good'); return `Convicted. ${CAST[id].call} pays a fine that would buy a street, and looks at you while he counts it out.`; }
      if (r > 0.5) { fx(s, { auct: 1, pop: 5, rel: { [id]: -30 } }); return `${CAST[id].call} is acquitted by six votes, and everybody knows what each of them cost. You are famous for a week. You made him pay for it, too.`; }
      fx(s, { auct: -4, pop: 1, rel: { [id]: -30 } }); return `Facundus speaks for the defence. By the third hour the jury is laughing, and not at ${CAST[id].call}.`; } },
  canvass: { name: 'Canvass', pic: 'forum', where: 'rome', ask: 'bloc', text: 'A whitened toga, a slave to whisper names, and your hand held out until it aches.', no: (s) => (s.career.race ? null : 'You are not standing for anything.'),
    run(s, b) { const c = s.career, full = Math.round(6 + 2 * tongue(c) + (has(c, 'hermes') ? 3 : 0) + rand(s) * 5), n = Hu.worth(c.race, b, full); c.race.work[b] = (c.race.work[b] || 0) + n; chip(BLOCS[b].name, n); return { fathers: 'Eleven atriums before noon. In each of them the same wax ancestors, and the same question about your grandfather.', knights: 'You are seen walking with bankers. The bankers are seen walking with you.', city: 'You shake hands from the Subura to the river. A butcher does not let go until you have promised something about pigs.', country: 'You ride out to three market towns, and remember everybody’s name, because Hermes does.', soldiers: 'Wine with old soldiers. They want to know if it is true about the ditch. You tell them it was deeper.' }[b]; } },
  bribe: { name: 'Buy votes', pic: 'night', where: 'rome', ask: 'bloc', cost: (s) => 200 + 100 * rankOf(s.career.race?.office || 'quaestor'), text: 'There are men who arrange it. They hold the money until the count is in, being honest.', no: (s) => (s.career.race ? null : 'You are not standing for anything.'),
    run(s, b) { const c = s.career, n = Hu.worth(c.race, b, 26); c.race.work[b] = (c.race.work[b] || 0) + n; chip(BLOCS[b].name, n); if (rand(s) < 0.35) { fx(s, { crime: ['Bribery at an election', c.flags.nobribes ? 3 : 2] }); return 'It is done, but one of the middlemen has been seen dining rather well, and Corvinus has been seen asking him about it.'; } return 'It is done. Nobody saw anything, and you would be surprised how many of them.'; } },
  scheme: { name: 'Set something going', pic: 'night', where: 'rome', ask: 'rival', cost: () => 120, text: 'A song, a letter, a rumour about a road. Nobody need ever know that it was you.',
    no: (s) => (s.turn - (s.career.last.scheme ?? -9) < 3 ? 'The last one has not died down.' : null), run: (s, id) => I.against(s, id) },
  seek: { name: 'Ask for a command', pic: 'senate', where: 'rome', text: 'Between offices, a man can still be useful on a frontier. A man who has been consul may ask for a great one.',
    no: (s) => { const c = s.career; return c.elect ? 'You have been elected. You cannot leave now.' : c.race ? 'Not while you are a candidate.' : c.post ? 'You are in office.' : c.suit ? 'Not with a trial over your head.' : c.phase !== 'rise' ? 'You need not ask anybody.' : !theatresFor(s, asks(c)).length ? 'Nothing is open.' : c.auct < (asks(c) === 'consul' ? 30 : 8) ? `You need ${asks(c) === 'consul' ? 30 : 8} auctoritas to be listened to.` : null; },
    run(s) { s.career.queue.push({ id: 'province', x: { kind: asks(s.career) } }); return 'The Senate finds, on reflection, that it can spare you.'; } },
  evening: { name: 'An evening with your own people', pic: 'hearth', where: 'rome', text: 'A fire in the garden, and nobody there who wants a vote. They have things to say, some of them, if you were ever to sit down.',
    no: (s) => noneBy(s), run(s) { s.career.queue.push({ id: 'hearth' }); return 'You have a fire lit in the garden.'; } },
  fire: { name: 'Sit at the fire', pic: 'campfire', where: 'province', text: 'With your own people, after the last rounds. They have things to say, some of them, if you were ever to sit down.',
    no: (s) => noneBy(s), run(s) { s.career.queue.push({ id: 'hearth' }); return 'You go and sit down.'; } },
  friend: { name: 'Find a good man', pic: 'street', where: 'rome', cost: () => 60, text: 'You need people about you who are yours, not merely Rome’s.',
    no: (s) => (s.career.retinue.length >= RETINUE_MOST ? 'You have as many as you can keep.' : !Object.keys(COMPANIONS).some((id) => !has(s.career, id) && !s.career.flags['gone_' + id]) ? 'There is no one left worth finding.' : null),
    run(s) { const c = s.career, open = Object.keys(COMPANIONS).filter((id) => !has(c, id) && !c.flags['gone_' + id] && (id !== 'labeo' || c.rank >= 2)); if (!open.length || rand(s) < 0.25) return 'You buy a great many drinks for a great many liars.'; const id = pick(s, open); c.queue.push({ id: 'join', x: { who: id } }); return `Someone gives you a name: ${COMPANIONS[id].name}.`; } },
  home: { name: 'Spend some days at home', pic: 'atrium', where: 'rome', text: 'There is a house attached to all this ambition, and people in it.',
    run(s) { const c = s.career; if (c.wife) fx(s, { wife: 10, auct: room(c, 'garden') && rand(s) < 0.4 ? 1 : 0 }); if (c.wife && !c.flags.expecting && c.children.filter((k) => !k.dead).length < 3 && c.wife.love > 35 && rand(s) < 0.45) { c.flags.expecting = true; c.due.push({ id: 'birth', turn: s.turn + 3 }); return `${c.wife.name} has something to tell you. She has chosen a moment when you cannot leave for a meeting.`; } return c.wife ? Mg.together(s) : 'You sit in your father’s chair. It is still too big, or it is the chair.'; } },
  write: { name: 'Write home', pic: 'desk', where: 'province', text: 'To your wife, who hears about you from everybody else.', no: (s) => (!s.career.wife ? 'There is nobody there but your mother, and she does not approve of letters.' : s.career.last.write === s.turn ? 'The courier has only just gone.' : null),
    run(s) { const c = s.career; c.last.write = s.turn; fx(s, { wife: c.wife.love < 25 ? 7 : 10 }); return Mg.writes(s); } },
  letters: { name: 'Write to Rome', pic: 'camp', where: 'province', ask: 'person', text: 'A man who is not talked about in Rome is not anywhere.',
    run(s, id) { fx(s, { rel: { [id]: 7 + Math.round(rand(s) * 5) } }); return `Six pages to ${CAST[id].call}, warm, frank and drafted twice.`; } },
  report: { name: 'Publish your dispatches', pic: 'camp', where: 'province', text: 'In the third person. It sounds more truthful, and one can say so much more about him.', no: (s) => (s.turn - (s.career.last.report ?? -9) < 3 ? 'The last ones are still being read.' : null),
    run(s) { const c = s.career, k = R.tally(s).killed - (c.last.killed || 0); c.last.report = s.turn; c.last.killed = R.tally(s).killed; const n = clamp(Math.round(k / 45), 0, 9) + 1; fx(s, { pop: n, auct: k > 200 ? 2 : 0, rel: { corvinus: -3 } }); return k < 30 ? '“He inspected the granaries.” Even you find it hard to put down for the wrong reasons.' : '“He, seeing the line waver, took a shield from a man in the rear rank.” In Rome they read it aloud in the wine shops, and do the voices.'; } },
  skim: { name: 'Help yourself from the war chest', pic: 'night', where: 'province', text: 'A governor is expected to come home richer. He is not expected to say so.', no: (s) => (s.treasury[PLAYER] < 200 ? 'There is not enough in it to be worth the sin.' : null),
    run(s) { const n = Math.round(s.treasury[PLAYER] * 0.35 / 10) * 10; fx(s, { chest: -n, purse: n, crime: ['Extortion in the province', n > 300 ? 3 : 2] }); return 'The quartermaster writes “sundries”. He has beautiful handwriting, and will remember this.'; } },
  gift: { name: 'Pay the men a bounty', pic: 'camp', where: 'province', cost: (s) => 40 + 12 * R.unitsOfFaction(s, PLAYER).length, text: 'From your own purse, by your own hand, so that they know whose hand it was.',
    run(s) { fx(s, { love: 9 }); return 'You count it out yourself, by torchlight, a man at a time. You use their names. It takes all night, and it is the best money you have ever spent.'; } },
  fair: { name: 'Hear the provincials', pic: 'tribunal', where: 'province', text: 'Sit in judgment, and do it honestly. They will not know what to make of it.',
    run(s) { const c = s.career, matter = G.governing(c) ? G.nextMatter(s) : null; if (matter) { c.queue.push({ id: matter }); for (const i of R.townsOf(s, PLAYER)) s.towns[i].unrest = Math.max(-10, s.towns[i].unrest - 3); return pick(s, ['There are forty people waiting, and one of them has been pushed to the front.', 'You have a chair put out where everyone can see it. By the time that you sit down there is a queue.', 'Most of it is goats. One matter, however, is not.']); } for (const i of c.post?.towns || []) if (s.towns[i].owner === PLAYER) s.towns[i].unrest = Math.max(-10, s.towns[i].unrest - 8); const k = c.post?.where === 'sicily' ? 'sicily' : c.post?.where === 'macedonia' || c.post?.where === 'east' ? 'greeks' : null; fx(s, { auct: 1 }); if (k && rand(s) < 0.6 && addClient(c, k)) return `They look for the trick for three days, and cannot find one. ${CLIENTS.find((x) => x.kind === k).name} ask to be under your protection.`; return 'You find against a tax farmer. He is so surprised that he pays.'; } },
};
const noneBy = (s) => { const l = Fi.about(s.career); return !l.length ? (s.career.retinue.length ? 'They are all away, with commands of their own.' : 'You have no people of your own yet.') : l.every((m) => m.sat === s.turn) ? 'You have sat up with all of them this season.' : null; };
export const GAMES = {
  small: { name: 'A day of beast fights', cost: 180, pop: 5, told: 'Bears, mostly, and one that had plainly been somebody’s pet. The crowd enjoys itself.' },
  fine: { name: 'Three days with gladiators', cost: 450, pop: 12, told: 'Sixty pairs in silvered armour. You give the last man his freedom with your own hand, and they shout your name until dark.' },
  great: { name: 'Games nobody will forget', cost: 1100, pop: 24, told: 'Four hundred lions. The Senate meets the next morning to discuss whether there should be a legal limit on lions, and on you.' },
};
export function whyNot(state, key, arg) {
  const c = state.career, A = ACTS[key]; if (!A) return 'No.';
  if (A.where !== 'any' && A.where !== c.place) return c.place === 'rome' ? 'Only in your province.' : 'Only in Rome.';
  if (c.days < 1) return 'There are no days left this season.';
  const n = key === 'games' && arg ? GAMES[arg].cost : A.cost?.(state) || 0;
  return A.no?.(state) || (n > c.purse ? `You need ${n}, and have ${Math.floor(c.purse)}.` : null);
}
/** Spends a day. Returns { text, chips }, or null if it cannot be done. */
export function act(state, key, arg) {
  if (whyNot(state, key, arg)) return null;
  const c = state.career, A = ACTS[key]; chips(); c.days--;
  if (A.cost) fx(state, { purse: -A.cost(state) });
  const text = A.run(state, arg);
  return { text, chips: chips() };
}
export function borrow(state, n) { const c = state.career; n = Math.min(n, canBorrow(c)); if (n < 50) return 0; lend(c, c.people.crassipes.dead ? 'bankers' : 'crassipes', n); c.purse += n; return n; }
/** Has work done on the house. */
export function furnish(state, k) { const c = state.career, r = ROOMS[k]; if (c.rooms[k] || c.purse < r.cost) return false; c.purse -= r.cost; c.rooms[k] = state.turn || 1; chips(); if (k === 'statue') fx(state, { pop: 3, rel: { corvinus: -4 } }); chips(); record(state, `${r.name} is built at the house on the Palatine.`); return true; }
/** Buys a better piece of gear out of his own purse. */
export function outfit(state, slot) { const c = state.career, cost = H.buy(state.hero, slot, c.purse); c.purse -= cost; return cost > 0; }
/** Gives or refuses a client what he came for. */
export function favour(state, n, yes) {
  const c = state.career, f = c.favours[n]; if (!f) return null;
  const F = f.f, x = c.clients.find((k) => k.kind === f.kind); if (yes && (F.day > c.days || (F.cost.purse && c.purse < -F.cost.purse))) return null;
  chips(); c.favours.splice(n, 1); if (!x) return { chips: [] };
  x.bond = clamp(x.bond + (yes ? F.yes : F.no), 0, 100); chip(clientOf(x).name, yes ? F.yes : F.no);
  if (yes) { fx(state, F.cost); if (F.gives) fx(state, F.gives); c.days -= F.day; }
  if (x.bond <= 5) { c.clients = c.clients.filter((k) => k !== x); return { left: clientOf(x).name, chips: chips() }; }
  return { chips: chips() };
}
/** What his house, his clients and his people bring in and cost him each season. */
export function purseFlow(c) {
  const rows = [['Rents and farms', 45 + 15 * c.rank + (c.flags.rents || 0)]]; if (c.named?.gen === -1) rows.push(['Careful housekeeping', 25]);
  const own = Mg.earns(c); if (own) rows.push([`${c.wife.name}, and the accounts`, own]);
  const cl = c.clients.reduce((s, x) => s + (x.bond > 30 ? clientOf(x).gives.purse || 0 : 0), 0); if (cl) rows.push(['Your clients', cl]);
  const w = c.retinue.reduce((s, m) => s + COMPANIONS[m.id].wage, 0); if (w) rows.push(['Your people', -w]);
  rows.push(['The household', -(12 + 6 * Object.keys(c.rooms).length + 5 * c.children.filter((k) => !k.dead).length + 6 * c.rank)]);
  const i = Math.round(owes(c) * 0.03); if (i) rows.push(['Interest', -i]);
  return { rows, net: rows.reduce((s, r) => s + r[1], 0) };
}

// ---------- elections ----------
/** Young men with a great record are let off a year or two. */
export const grace = (c) => Math.min(3, c.rec.triumphs + (c.rec.won >= 8 ? 1 : 0) + (c.flags.grace || 0));
/** The next rung, as [office, why not]. Offices are taken up in the spring after the vote. */
export function nextOffice(state) {
  const c = state.career, top = c.held.reduce((m, k) => Math.max(m, rankOf(k)), 1);
  return OFFICES[Math.min(5, top + 1)];
}
export function mayStand(state, key) {
  const c = state.career, o = OFFICES[rankOf(key)], s = seasonOf(state), at = Math.ceil((state.turn + 1 - bornOf(c)) / 4);
  if (c.phase !== 'rise') return 'There are no elections now that matter.';
  if (c.race) return 'You are already standing.';
  if (c.elect) return 'You have already been elected.';
  if (c.held.includes(key)) return 'You have held it.';
  if (c.suit) return 'A man under prosecution may not stand.';
  if (c.place !== 'rome' && !c.flags.absentia) return 'A candidate must stand in Rome, in person.';
  if (c.post && (c.post.until - state.turn) > (4 - s)) return 'You are in office.';
  if (key === 'consul' && c.post?.kind === 'praetor') return 'Your province first. A consul must have commanded.';
  if (at < o.min - grace(c)) return `The law says ${o.min}${grace(c) ? `, and for you ${o.min - grace(c)}` : ''}. You will be ${at}.`;
  if (key !== 'quaestor' && !c.held.includes('quaestor')) return 'You must have been quaestor first.';
  if (key === 'consul' && !c.held.includes('praetor')) return 'You must have been praetor first.';
  if (s > 1) return 'The lists open again in spring.';
  return null;
}
export function stand(state, key) {
  if (mayStand(state, key)) return false;
  Hu.gather(state, key);
  return true;
}
/** How each bloc looks on him, 0 to 100 or a little over, with the reasons. */
export function favourOf(state, b, race = state.career.race) {
  const c = state.career, C = Object.values(c.people), friends = (list) => list.reduce((s, id) => s + (c.people[id].dead ? 0 : c.people[id].rel), 0);
  const cl = c.clients.reduce((s, x) => s + (clientOf(x).vote[b] || 0) * (x.bond / 70), 0), work = race?.work[b] || 0;
  const name = (k, way, n) => (c.named?.[k] === way ? n : 0);
  const base = {
    fathers: name('mercy', -1, 4) + name('true', 1, 5) + c.auct * 0.95 + friends(['corvinus', 'rufinus', 'claudia', 'facundus']) * 0.09 + (c.wife?.id === 'cornelia' ? 4 : 0) + (c.rooms.gallery ? Math.min(8, c.trophies.length) : 0),
    knights: name('true', -1, 4) + 14 + c.auct * 0.35 + clamp(c.purse / 90, 0, 22) - clamp(owes(c) / 260, 0, 18) + friends(['crassipes', 'facundus']) * 0.12 + (c.wife?.id === 'vibia' ? 4 : 0),
    city: name('mercy', 1, 4) + name('gen', 1, 4) + c.pop * 0.95 + friends(['naso']) * 0.12 + (c.wife?.id === 'aelia' ? 4 : 0),
    country: name('mercy', 1, 3) + (c.flags.allies === 1 ? 8 : c.flags.allies === -1 ? -4 : 0) + 10 + c.pop * 0.25 + c.auct * 0.3 + (c.me.stock === 'soldier' ? 10 : 0),
    soldiers: name('mercy', -1, 4) + 8 + Math.min(40, c.rec.won * 4 + c.rec.killed / 90) + 14 * c.rec.triumphs + friends(['felix']) * 0.06,
  }[b];
  return Math.max(3, base + cl + work + M.votes(c, b) + E.votes(c, b) + Hu.memory(c, b));
}
/** The great men who are ready for an office of this rank. */
export const standing = (c, r) => RUNNERS.filter((id) => !c.people[id].dead && c.people[id].rank === r - 1).slice(0, 3);
/** The field as it stands: every candidate, his share of each bloc and of the whole. */
export function count(state) {
  const c = state.career, r = c.race, W = WEIGHTS[r.office], men = [{ key: 'me', me: true, name: fullName(c), says: (b) => favourOf(state, b) }, ...Hu.others(state).map(({ on, ...m }) => ({ ...m, says: on }))];
  for (const m of men) { m.by = {}; m.total = 0; }
  for (const b in BLOCS) { const v = men.map((m) => m.says(b) ** 1.35), sum = v.reduce((a, x) => a + x, 0); men.forEach((m, i) => { m.by[b] = v[i] / sum; m.total += W[b] * v[i] / sum; }); }
  men.sort((a, b) => b.total - a.total); men.forEach((m, i) => { m.place = i + 1; delete m.says; });
  return men;
}
/** The day itself, for a man who stands and watches it. The page plays it out with Hu.hold, now, take, call and close. */
export function vote(state) { const D = Hu.hold(state); while (Hu.left(D).length) Hu.call(state, D); return Hu.close(state, D); }
/** Takes up what he was elected to. */
function takeOffice(state) {
  const c = state.career, key = c.elect.office; c.elect = null; c.held.push(key); c.rank = Math.max(c.rank, rankOf(key));
  if (c.post && !c.post.rome) endPost(state, true); c.post = null;
  c.queue.push({ id: 'oath', x: { office: key } });
  if (key === 'quaestor') c.queue.push({ id: 'province', x: { kind: 'quaestor' } });
  else c.post = { kind: key, rome: true, from: state.turn, until: state.turn + 4 };
}
export const inOffice = (c) => (c.post?.rome ? c.post.kind : null);

// ---------- after a battle ----------
const SPOILS = { 1: ['torc', 'A chieftain’s gold torc'], 3: ['statue', 'A bronze, slightly damaged in the removal'], 4: ['wolf', 'A wolf’s-head standard'], 5: ['shield', 'A hill-man’s round shield'], 2: ['eagle', 'An eagle that used to be on your side'] };
/** Reputation, spoils and wounds. ctx, res: the campaign's own account of the battle; you: what the player did himself, if he led it. */
export function afterBattle(state, ctx, res, you) {
  const c = state.career, attacking = ctx.attacker === PLAYER; if (!attacking && ctx.defender !== PLAYER) return null;
  const won = attacking === res.attackerWon, killed = attacking ? res.defLost : res.attLost, lost = attacking ? res.attLost : res.defLost, foe = attacking ? ctx.defender : ctx.attacker, chief = R.generalIn(attacking ? ctx.def : ctx.att)?.gen, where = isTown(ctx.to) ? TOWNS[ctx.to].name : 'the road';
  chips(); if (res.walkover) return null;
  c.rec[won ? 'won' : 'lost']++; c.rec.killed += killed;
  const share = you ? 1 : 0.5, brave = you && !you.fell ? Math.min(4, Math.floor(you.kills / 3)) : 0;
  if (won) {
    fx(state, { pop: clamp(Math.round(killed / 45), 0, 5) * share, auct: (killed > 60 ? 1 : 0) + (res.captured ? 1 : 0), love: 2 + brave + (killed > lost * 3 ? 2 : 0) });
    if (res.captured) { c.rec.towns++; const mine = Math.round((res.loot || 0) * 0.3); if (mine) fx(state, { purse: mine }); if (res.sack) fx(state, { purse: Math.round((res.loot || 0) * 0.3), auct: -1, love: 4, crime: ['The sack of ' + where, 1] }); }
    const T = SPOILS[foe]; if (you?.chiefFell && chief) trophy(state, 'arms', `The arms of ${chief.name}`, `${you.duel === 'won' ? 'Taken in single combat, with both armies watching, at' : you.ownChief ? 'Taken with your own hand at' : 'Taken at'} ${where}`, foe);
    else if (T && (res.captured || killed > 90) && c.trophies.filter((t) => t.kind === T[0]).length < 3) trophy(state, T[0], T[1], `Taken at ${where}`, foe);
    if (killed > 150) record(state, `Beats ${the(foe)} at ${where}: ${killed} of them killed.`, 'good');
    if (c.poles?.some((x) => x.foe === foe) && (res.captured || you?.poles?.mine.length)) { // (nothing pleases Rome like getting back what it was ashamed of losing)
      const back = c.poles.filter((x) => x.foe === foe); c.poles = c.poles.filter((x) => x.foe !== foe); fx(state, { auct: 4 + 2 * Math.min(3, back.length), pop: 6, love: 6 }); trophy(state, 'eagle', back.length > 1 ? 'The standards you brought back' : 'The standard you brought back', `Lost at ${back[0].where}, and found in ${the(foe).replace(/^the /, 'the ')}${/s$/i.test(the(foe)) ? '’' : '’s'} baggage at ${where}`, foe);
      record(state, `Recovers the standard${back.length > 1 ? 's' : ''} lost at ${back[0].where}.`, 'good');
    }
  } else { fx(state, { auct: -2, pop: -2, love: -5 }); if (lost > 100) record(state, `Beaten by ${the(foe)} at ${where}. ${lost} men lost.`, 'bad'); }
  // standards, which are counted in Rome more carefully than men
  const poles = you?.poles;
  if (poles?.mine.length) {
    const own = poles.mine.filter((x) => x.hand).length, n = poles.mine.length, people = FACTIONS[foe].people, K = FACTIONS[foe].culture; fx(state, { auct: Math.min(3, own * 2 + (n > own ? 1 : 0)), pop: own ? 3 : 0, love: Math.min(5, own * 3 + 1) }); c.rec.poles = (c.rec.poles || 0) + n;
    if (own || c.trophies.filter((t) => t.kind === 'standard').length < 3) trophy(state, K === 'roman' ? 'eagle' : 'standard', /^[AEIOU]/.test(people) ? `An ${people} standard` : `A ${people} standard`, `${own ? 'Taken with your own hand' : 'Taken by your men'} at ${where}`, foe);
    if (own) record(state, `Takes ${own > 1 ? `${own} standards` : 'a standard'} from ${the(foe)} with his own hand at ${where}.`, 'good');
  }
  if (poles?.lost.length) { const n = poles.lost.length; (c.poles ||= []).push(...poles.lost.slice(0, 3).map((x) => ({ foe, where, name: x.name, turn: state.turn }))); fx(state, { auct: -2 * Math.min(3, n), pop: -2, love: -3 }); record(state, `Loses ${n > 1 ? `${n} standards` : 'a standard'} to ${the(foe)} at ${where}.`, 'bad'); }
  // single combat is talked about in Rome whatever became of the battle, and so is running away from it
  if (you?.duel === 'won') { fx(state, you.fair ? { auct: 5, pop: 7, love: 6 } : { auct: 1, pop: 3, love: 2 }); c.rec.duels = (c.rec.duels || 0) + 1; record(state, `Kills ${you.foe || 'their commander'} in single combat between the armies${you.fair ? '' : ', from the saddle'}.`, 'good'); }
  else if (you?.duel === 'fled' || you?.duel === 'ignored') fx(state, { love: -4, auct: you.duel === 'fled' ? -2 : -1 });
  // and so is what he does to men on their knees
  if (you?.slain) { leanTo(state, { mercy: you.slain > 2 ? -2 : -1 }); fx(state, { auct: -1 - (you.slain > 2 ? 1 : 0), love: you.slain > 2 ? 1 : 0 }); if (you.slain > 2) record(state, `Kills ${you.slain} men at ${where} who had put down their swords.`, 'bad'); }
  if (you?.fell) c.hurt = state.turn;
  for (const m of c.retinue) if (COMPANIONS[m.id].fights && !m.leads && you) { m.battles++; const k = you.mates?.[m.id]; if (k) { m.kills += k.kills || 0; if (k.fell) { if (rand(state) < 0.3) (c.slain ??= []).push(m.id); else m.hurt = 2; } else m.loyal = clamp(m.loyal + 1, 0, 100); } }
  // his surgeon goes over the field when it is quiet
  const doctor = mate(c, 'philon'); if (doctor && !doctor.leads && lost > 4) { let back = Math.round(lost * (doctor.sworn ? 1 / 3 : 1 / 5)), n = 0; const live = new Set(R.unitsOfFaction(state, PLAYER)); for (const u of (attacking ? ctx.att : ctx.def).filter((x) => live.has(x) && !x.merc)) { const k = Math.min(back - n, Math.max(0, UNITS[u.kind].men - u.men)); u.men += k; n += k; if (n >= back) break; } if (n) chip('men back on their feet', n); }
  bury(state); muster(state);
  return { chips: chips() };
}
export function trophy(state, kind, name, text, foe = -1) { state.career.trophies.push({ kind, name, text, foe, turn: state.turn }); if (state.career.trophies.length > 24) state.career.trophies.splice(state.career.trophies.findIndex((t) => t.kind !== 'triumph' && t.kind !== 'crown'), 1); }
/** Friends who did not come back. */
function bury(state) {
  const c = state.career; for (const id of c.slain || []) { if (!has(c, id)) continue; c.retinue = c.retinue.filter((m) => m.id !== id); c.flags['gone_' + id] = true; (c.dead ??= []).push({ name: COMPANIONS[id].name, turn: state.turn }); record(state, `${COMPANIONS[id].name} is killed.`, 'bad'); c.queue.push({ id: 'fallen', x: { who: id } }); }
  c.slain = [];
}

// ---------- the war with Rome ----------
/** He keeps his army and marches. Who follows him depends on how he has treated them. */
export function cross(state) {
  const c = state.career, out = { left: 0, stayed: 0, came: [], went: [] };
  c.split = true; c.phase = 'war'; c.warFrom = state.turn; c.race = c.elect = c.suit = null; if (c.post) { c.post.task = null; c.post.until = 9999; }
  R.declareWar(state, PLAYER, REPUBLIC, { chain: false });
  for (const u of R.unitsOfFaction(state, PLAYER)) if (!u.gen && !u.merc && rand(state) * 100 > 45 + c.love * 0.8) u.goes = true; else out.stayed++;
  for (const holder of [...state.towns.filter((t) => t.owner === PLAYER), ...state.armies.filter((a) => a.f === PLAYER)]) { const n = holder.units.length; holder.units = holder.units.filter((u) => !u.goes); out.left += n - holder.units.length; }
  for (const m of c.retinue.slice()) if (!m.sworn && (m.loyal < 50 || (m.id === 'labeo' && m.loyal < 75))) { sendMate(state, m.id, null); c.retinue = c.retinue.filter((x) => x !== m); c.flags['gone_' + m.id] = true; out.went.push(m.id); }
  // the towns of Italy and the provinces look to their own interest
  for (const i of R.townsOf(state, REPUBLIC)) if (i !== ROMA && !state.towns[i].siege && NEIGHBOURS[i].some((n) => state.towns[n.to].owner === PLAYER) && rand(state) * 100 < c.pop * 0.55 + (c.flags.italians ? 25 : 0) - 8) { R.handOver(state, REPUBLIC, PLAYER, [i], false); out.came.push(i); }
  const foe = c.people.felix.dead || c.people.felix.rel > 55 ? 'corvinus' : 'felix'; c.flags.foe = foe;
  const men = ['legion', 'legion', 'legion', 'auxilia', 'archers', 'equites', 'equites'].map((k) => R.makeUnit(state, k)); men.forEach((u, i) => { if (i < 3) u.xp = foe === 'felix' ? 2 : 1; });
  men[0].gen = { ...R.makeGeneral(state, REPUBLIC, foe === 'felix' ? 4 : 2), name: CAST[foe].name, foe: true };
  R.station(state, ROMA, men); state.treasury[REPUBLIC] = Math.max(state.treasury[REPUBLIC], 1200); state.treasury[PLAYER] += 300;
  record(state, 'Crosses into Italy with an army.', 'bad'); lead(state); c.war = null; Cw.begin(state);
  return out;
}
/** Has the war been won or lost? */
export function warEnds(state) {
  const c = state.career; if (c.phase !== 'war') return null;
  const mine = R.townsOf(state, PLAYER), theirs = R.realm(state, REPUBLIC);
  if (!mine.length && !state.armies.some((a) => a.f === PLAYER)) return 'lost';
  if (state.towns[ROMA].owner === PLAYER && ((theirs <= 3 && !c.war) || !R.unitsOfFaction(state, REPUBLIC).some((u) => u.gen?.foe))) return 'won'; // (while the other man is alive and in arms, it is not over)
  return null;
}
/** The Republic submits: what it held is his, and there is peace of a kind. */
export function submit(state) {
  const c = state.career; c.phase = 'dictator'; c.rank = 5; c.from = state.turn; c.decreed = {}; c.works = []; c.place = 'rome'; c.days = daysOf(c); c.grudge = c.grudge || 20;
  R.handOver(state, REPUBLIC, PLAYER); state.alive[REPUBLIC] = false; c.post = null;
  record(state, 'Is named dictator.', 'good');
}
export const finish = (state, how) => { const c = state.career; c.phase = 'over'; c.end = how; c.queue = []; };

// ---------- the turning of the season ----------
/** Everything that happens to the man himself when a season begins. Call after the world's own turn has run. Fills c.queue with what he must be shown. */
export function season(state, pickScene) {
  const c = state.career; if (c.phase === 'over') return;
  const s = seasonOf(state), flow = purseFlow(c); chips();
  c.purse += flow.net; for (const d of c.debts) d.n = Math.round(d.n); c.days = daysOf(c);
  if (c.purse < 0) { lend(c, 'crassipes', -Math.floor(c.purse)); c.purse = 0; }
  if (c.post?.stipend && !c.split) state.treasury[PLAYER] += c.post.stipend;
  for (const m of c.retinue) { if (m.hurt) m.hurt--; const C = COMPANIONS[m.id]; if (m.leads && !R.unitsOfFaction(state, PLAYER).some((u) => u.gen?.mate === m.id)) m.leads = false; if (C.wage && c.purse === 0) m.loyal = clamp(m.loyal - 3, 0, 100); }
  for (const x of c.clients) { x.bond = clamp(x.bond - 1, 0, 100); if (clientOf(x).does === 'pop' && rand(state) < 0.3) c.pop = clamp(c.pop + 1, 0, 100); }
  if (c.wife) c.wife.love = clamp(c.wife.love - (c.place === 'rome' ? 1 : 2) + (c.rooms.garden ? 1 : 0), 0, 100);
  if (c.unhorsed) { c.unhorsed = false; if (c.phase !== 'over') c.queue.push({ id: 'escape' }); }
  bury(state);
  if (c.place === 'province') { lead(state); if (has(c, 'bostar')) for (const a of [...state.armies.filter((x) => x.f === PLAYER), ...state.towns.filter((t) => t.owner === PLAYER)]) if (a.units.some((u) => u.gen?.me)) for (const u of a.units) u.mp = Math.min(speedOf(u.kind) + 1, u.mp + 1); }
  if (has(c, 'sabinus')) state.towns.forEach((t, i) => { if (t.siege?.by === PLAYER && t.siege.turns > 0) for (let k = mate(c, 'sabinus').sworn ? 2 : 1; k > 0; k--) R.hurryWorks(state, i); });
  Fi.enlist(state);
  // popularity fades faster than silver; auctoritas hardly at all
  if (c.pop > 30 && rand(state) < 0.5) c.pop--; if (s === 0 && c.rooms.garden) c.auct = clamp(c.auct + 1, 0, 100);
  checkTask(state); raid(state, record);
  // the levee: a client or two with something on his mind
  if (c.clients.length && c.favours.length < 3 && c.place === 'rome' && rand(state) < 0.7) { const open = c.clients.filter((x) => !c.favours.some((f) => f.kind === x.kind)); if (open.length) c.favours.push({ kind: pick(state, open).kind, f: pickFavour(state) }); }
  // the calendar
  if (s === 0) year(state);
  Hu.turn(state);
  if (c.race && state.turn >= c.race.vote) c.queue.push({ id: 'election' });
  if (c.elect && state.turn >= c.elect.from) takeOffice(state);
  const p = c.post;
  if (p && !c.split) {
    if (p.rome && state.turn >= p.until) { c.post = null; if (p.kind !== 'aedile') c.queue.push({ id: 'province', x: { kind: p.kind } }); }
    else if (!p.rome && !R.unitsOfFaction(state, PLAYER).length && !R.townsOf(state, PLAYER).length) { fx(state, { auct: -10, pop: -6 }); record(state, `Loses ${THEATRES[p.where].name}, and his army with it.`, 'bad'); c.queue.push({ id: 'disaster', x: { where: p.where } }); endPost(state, true); }
    else if (!p.rome && state.turn >= p.until) { if (p.kind === 'consul') c.queue.push({ id: 'ultimatum' }); else endPost(state); }
  }
  // the provinces wait to see who has Rome, and then remember that they were always on his side
  if (c.phase === 'war') if (state.towns[ROMA].owner === PLAYER) for (const i of R.townsOf(state, REPUBLIC)) if (i !== ROMA && !state.towns[i].siege && !state.towns[i].units.some((u) => u.gen?.foe) && rand(state) < 0.12 + c.pop / 500 + 0.05 * (c.flags.mercy || 0)) { R.handOver(state, REPUBLIC, PLAYER, [i], false); R.note(state, `${TOWNS[i].name} sends you its keys, and its congratulations.`, 'good', i); }
  Cw.turn(state);
  const w = warEnds(state); if (w === 'won') { submit(state); c.queue.push({ id: 'victory' }); } else if (w === 'lost') c.queue.push({ id: 'ruin' });
  else if (c.phase === 'war') { const long = state.turn - (c.warFrom ??= state.turn); if (long >= 20 && (long - 20) % 8 === 0) c.queue.push({ id: 'weary' }); }
  for (const d of c.due.filter((x) => x.turn <= state.turn)) c.queue.push({ id: d.id, x: d.x }); c.due = c.due.filter((x) => x.turn > state.turn);
  G.reckon(state); M.turn(state); reigning(state); if (s === 0) consuls(state); I.turn(state); E.turn(state); Fi.turn(state); Mg.turn(state); if (c.queue.length < 2) { const law = nextLaw(state); if (law) c.queue.push({ id: 'debate', x: { law } }); }
  if (pickScene && c.queue.length < 2) { const id = pickScene(state); if (id) c.queue.push(id); }
}
const pickFavour = (state) => ({ ...pick(state, FAVOURS) });
/** Once a year: the great men go about their own careers. */
function year(state) {
  const c = state.career, news = []; if (c.flags.gazette) c.pop = clamp(c.pop + 2, 0, 100);
  for (const id of RUNNERS) { const p = c.people[id]; if (p.dead || p.rank >= 5 || rand(state) > 0.24) continue; const seat = p.rank + 1; if (seat <= 5) { p.rank = seat; if (seat === 5) (c.newConsuls ??= []).push(id); p.auct = clamp(p.auct + 5, 0, 95); news.push(`${CAST[id].name} is ${OFFICES[seat].name.toLowerCase()} this year.`); } }
  const f = c.people.felix; if (!f.dead) { f.pop = clamp(f.pop + (rand(state) < 0.5 ? 2 : 0), 0, 90); f.auct = clamp(f.auct + 2, 0, 90); }
  for (const n of news) R.note(state, n, '');
  // nobody campaigns for ever
  const age = ageOf(state); if (age >= 60 && c.phase !== 'over' && rand(state) < 0.05 + (age - 60) * 0.04) c.queue.push({ id: 'evening' });
}
