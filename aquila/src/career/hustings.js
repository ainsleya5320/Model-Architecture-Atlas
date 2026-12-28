// Elections. Between putting his name down and the vote he has a season or two, and so have the others: they give dinners, they talk about him, and they
// can be bargained with. Then comes the day itself, bloc by bloc, with things to be done between one count and the next. Pure rules: ui.js shows it.
//   c.race = { office, foes: [great men], names: [{ name, kind, face, by: { bloc: n } }], work: { bloc: n } (his own), vote: the turn of it,
//     push: { key: { bloc: n } } (what has been added to the others, or taken away), promised: [blocs], deal: key, dug: [keys], news: [what they have been doing] }
//   A man's key is his id if he is one of the great, and n0, n1… if he is not.
//   c.word: { bloc: n } what each bloc remembers of promises kept and broken. c.owed: [{ b, office }] what he still has to make good.
import * as R from '../campaign/rules.js';
import * as C from './career.js';
import { fx, record, chips, tell, mate, has, tongue, inOffice } from './career.js';
import { CAST, BLOCS, WEIGHTS, OFFICES, rankOf } from './people.js';
import { REPUBLIC } from '../campaign/data.js';
import { knows } from './dinner.js';
import { later, roll, up, rel } from './help.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = R.pick, rand = R.rand, KEYS = Object.keys(BLOCS);
const short = (b) => BLOCS[b].name.replace(/^T/, 't');

// ---------- the others ----------
/** How well known a man is likely to be who stands for each office. */
const STATURE = { quaestor: 41, aedile: 60, praetor: 84, consul: 98 }, EASY = [0.88, 1, 1.09];
/** What sort of man the unknown ones are: whose votes he has, and what is said of him. */
export const KINDS = {
  noble: { of: 'fathers', says: ['His great-grandfather was consul, and he wears the ring to prove it. He wears all the rings.', 'Has eleven consuls on his wall, and has been asked not to list them.', 'He has never been known to do anything wrong or, indeed, anything.'] },
  banker: { of: 'knights', says: ['Nobody knows what he stands for. Everybody knows what he lends at.', 'He has bought the same baker three times, to be sure.', 'A quiet man, with a loud steward.'] },
  people: { of: 'city', says: ['Kisses babies. He has been known to kiss the same baby twice.', 'Says that bread should be free, and has not said who is to bake it.', 'He has a song. It is not a good song, but you will find that you know it.'] },
  squire: { of: 'country', says: ['Half of Picenum has come with him, and has brought its own cheese.', 'A large slow man who knows the name of every ox between here and Ancona.', 'He talks about drains. In the country towns, they weep.'] },
  soldier: { of: 'soldiers', says: ['He has a scar that goes all the way round, and no objection to showing people.', 'He lost an eye in Spain, and is stood a drink for it in every tavern.', 'He shouts. He was twenty years on a parade ground, and has never quite come down from it.'] },
};
const GROUND = { corvinus: 'fathers', crassipes: 'knights', felix: 'soldiers', naso: 'city', facundus: 'country' };
const FACES = ['man2', 'man5', 'old1', 'man1', 'old2', 'man4', 'man3'];

/** A field of candidates for this office: the great men who are ready for it, and as many others as there should be. */
export function gather(state, office) {
  const c = state.career, o = OFFICES[rankOf(office)], r = rankOf(office), foes = C.standing(c, r), names = [], kinds = Object.keys(KINDS).filter((k) => !foes.some((id) => GROUND[id] === KINDS[k].of));
  let bag = []; while (foes.length + names.length < o.field - 1) {
    const n = R.makeGeneral(state, REPUBLIC).name; if (names.some((x) => x.name === n)) continue; if (!bag.length) bag = [...(names.length ? Object.keys(KINDS) : kinds)];
    const kind = pick(state, bag); bag = bag.filter((k) => k !== kind); const S = STATURE[office] * (0.72 + rand(state) * 0.46), by = {}; for (const b of KEYS) by[b] = Math.round(S * (b === KINDS[kind].of ? 1.42 : 0.78 + rand(state) * 0.3));
    names.push({ name: n, kind, says: pick(state, KINDS[kind].says), face: FACES[names.length % FACES.length], by });
  }
  c.race = { office, foes, names, work: {}, vote: state.turn + (2 - C.seasonOf(state)), push: {}, promised: [], deal: null, dug: [], news: [] };
}
/** What each of them stands on: his name, his face, what is said of him, and how each bloc looks on him. */
export function others(state) {
  const c = state.career, r = c.race, W = STATURE[r.office] * (EASY[state.level ?? 1] ?? 1), push = (k, b) => r.push?.[k]?.[b] || 0;
  return [...r.foes.map((id) => { const p = c.people[id], m = p.auct / 60, q = p.pop / 60, g = GROUND[id]; return { key: id, id, name: CAST[id].name, call: CAST[id].call, face: id, of: g, about: CAST[id].epithet, on: (b) => Math.max(3, W * (0.5 + 0.3 * m + 0.14 * q) * (b === g ? 1.4 : b === 'city' ? 0.62 + 0.4 * q : 0.92) + push(id, b)) }; }),
    ...r.names.map((n, i) => { const k = 'n' + i, e = EASY[state.level ?? 1] ?? 1, old = (b) => ({ fathers: n.auct * 0.95, knights: 10 + n.auct * 0.3 + n.money * 0.4, city: n.pop * 0.95, country: 8 + n.auct * 0.3 + n.pop * 0.25, soldiers: 6 + n.auct * 0.25 })[b]; return { key: k, name: n.name, call: n.name.split(' ').pop(), face: n.face || FACES[i % FACES.length], of: KINDS[n.kind]?.of || null, about: n.says || 'A man of good family, about whom nobody can think of anything to say.', on: (b) => Math.max(3, (n.by ? n.by[b] * e : old(b)) + push(k, b)) }; })];
}
export const other = (state, key) => others(state).find((m) => m.key === key);

// ---------- what they do while he is out shaking hands ----------
const DOES = {
  noble: [['fathers', 9, (n) => `${n} has given a dinner for sixty, with his ancestors looking on. There were more of them than guests.`], ['country', 7, (n) => `${n} has remembered that he has tenants.`]],
  banker: [['knights', 9, (n) => `${n} has forgiven some debts. He has let it be known which.`], ['city', 8, (n) => `Somebody is buying the drinks in the Subura, and it is ${n}.`]],
  people: [['city', 10, (n) => `${n} has promised the crowd free baths, free bread, and a day off to enjoy them.`], ['soldiers', 7, (n) => `${n} has wept, in public, about the state of the old soldiers’ boots.`]],
  squire: [['country', 10, (n) => `Forty carts have come down from the hills for ${n}. Facundus wants to know whether the mules are voting too.`], ['fathers', 6, (n) => `${n} has sent every senator a ham.`]],
  soldier: [['soldiers', 10, (n) => `${n} has shown his scar on the steps of Castor, and been asked to show it again.`], ['city', 7, (n) => `${n} has carried an old woman’s shopping the whole length of the Sacred Way. She lives at the other end.`]],
  corvinus: [['fathers', 10, () => 'Corvinus has walked down to the Forum with no shoes on, shaken nobody’s hand, and asked nobody for anything. It has gone extremely well.'], ['knights', 7, () => 'Corvinus has published his accounts. All of them. Men who have never agreed with him about anything are reading them aloud to their sons.']],
  crassipes: [['knights', 10, () => 'Crassipes has had some conversations about interest.'], ['city', 11, () => 'Crassipes has fed the whole city at ten thousand tables. He had the tables back afterwards.']],
  felix: [['soldiers', 11, () => 'Three thousand of Felix’s old soldiers happen to be in Rome, for the baths.'], ['city', 9, () => 'Felix has been seen on a white horse. It is thought that he will be seen on it again tomorrow.']],
  naso: [['city', 12, () => 'Naso has had your name painted out all along the Sacred Way, and his own put in. You have to admire the lettering.'], ['soldiers', 7, () => 'Naso has got two old soldiers off a charge of riot by filling the court with several hundred others.']],
  facundus: [['country', 10, () => 'Facundus has been round eleven country towns, and wept in nine of them.'], ['fathers', 8, () => 'Facundus has spoken for two hours in praise of the old days. He was in most of them.']],
};
const SAYS = [['fathers', (n) => `${n} is telling the good houses that your grandfather was an auctioneer.`], ['knights', (n) => `${n} would like to know who pays for your dinners. He has asked several people that you owe money to.`],
  ['city', (n) => `Something has been written on the wall by the baths, about you and a goat. ${n} is very shocked by it, and has told everybody where it is.`], ['country', (n) => `${n} has let it be known in the hill towns that you laughed at their cheese.`], ['soldiers', (n) => `${n} asks where you were on the day of the battle. He does not say which battle.`]];
const shove = (r, k, b, n) => { const p = ((r.push ??= {})[k] ??= {}); p[b] = Math.round((p[b] || 0) + n); };
/** A season of it: three or four of them do something, and one of them does it to him. */
export function campaign(state) {
  const c = state.career, r = c.race; if (!r) return; r.push ??= {}; r.news = [];
  const seats = OFFICES[rankOf(r.office)].seats, men = C.count(state), near = men.map((m, i) => ({ m, d: Math.abs(i - seats + 0.5) })).filter((x) => !x.m.me).sort((a, b) => a.d - b.d).slice(0, 4).map((x) => x.m), size = [0, 0, 0.8, 1, 1.25, 1.6][rankOf(r.office)];
  const foe = near.filter((m) => m.key !== r.deal)[0], me = men.findIndex((m) => m.me);
  for (const m of near.slice(0, 3)) { const L = DOES[m.id || r.names[+m.key.slice(1)]?.kind] || DOES.noble, [b, n, t] = pick(state, L); shove(r, m.key, b, n * size); r.news.push({ key: m.key, b, up: true, text: t(m.call) }); }
  if (foe && roll(state, me < seats ? 0.8 : 0.35)) { const by = KEYS.map((b) => ({ b, v: C.favourOf(state, b) * WEIGHTS[r.office][b] })).sort((a, b) => b.v - a.v), at = by[Math.floor(rand(state) * 3)].b, t = SAYS.find((x) => x[0] === at)[1]; r.work[at] = Math.round((r.work[at] || 0) - 8 * size); r.news.push({ key: foe.key, b: at, up: false, text: t(foe.call) }); }
}

// ---------- what he can do about them ----------
/** What one more day among them, or one more bag of silver, is worth: less each time. */
export const worth = (r, b, n) => Math.round(n / (1 + Math.max(0, r.work[b] || 0) / 34));

/** Two men who each ask their friends to put the other one second. */
export function mayJoin(state, key) {
  const c = state.career, r = c.race, m = r && other(state, key); if (!m) return 'He is not standing.';
  if (r.deal) return r.deal === key ? 'You have shaken hands on it.' : 'You have an understanding with somebody else.';
  if (OFFICES[rankOf(r.office)].seats < 2) return 'There is only one place.';
  if (r.dug.includes(key)) return 'Not after what you have said about him.'; if ((r.refused || []).includes(key)) return 'He has said no.';
  if (c.place !== 'rome') return 'He would have to be asked in person.'; if (c.days < 1) return 'There are no days left this season.';
  if (key === 'corvinus' && rel(c, 'corvinus') < 30) return 'He does not make arrangements. He has told you so, at length.';
  if (m.id && c.people[m.id].rel < -5) return `${m.call} would sooner lose.`; return null;
}
export function join(state, key) {
  if (mayJoin(state, key)) return null; const c = state.career, r = c.race, m = other(state, key), men = C.count(state), his = men.findIndex((x) => x.key === key), mine = men.findIndex((x) => x.me), seats = OFFICES[rankOf(r.office)].seats;
  chips(); c.days--; const odds = 0.55 + (m.id ? c.people[m.id].rel / 150 : 0.05) + (his >= seats ? 0.25 : -0.12) + (mine < seats ? 0.1 : -0.1);
  if (!roll(state, odds)) { (r.refused ??= []).push(key); return { text: `${m.call} hears you out, and pours you some more of his own wine, which is a bad sign. “I am so sorry,” he says. “I have just been asked that by somebody else.”`, chips: chips() }; }
  r.deal = key; const best = KEYS.map((b) => ({ b, v: C.favourOf(state, b) })).filter((x) => x.b !== m.of).sort((a, b) => b.v - a.v)[0].b, got = Math.round(m.on(m.of || 'country') * 0.24), gave = Math.round(C.favourOf(state, best) * 0.22), on = m.of || 'country';
  r.work[on] = (r.work[on] || 0) + got; shove(r, key, best, gave); tell(BLOCS[on].name, got); fx(state, { rel: { corvinus: -4, ...(m.id ? { [m.id]: 6 } : {}) } });
  return { text: `It takes a quarter of an hour, in ${m.call}’s garden, and nothing is written down. His friends will put you second, and yours will put him. There is a law against it. You were both there when it was passed, and you both voted for it.`, chips: chips() };
}
/** Something is found out about a man, or thought of. */
export function mayDig(state, key) {
  const c = state.career, r = c.race; if (!r || !other(state, key)) return 'He is not standing.'; if (r.deal === key) return 'You have shaken hands with him.';
  if (r.dug.includes(key)) return 'You have done that. Twice would look like spite.'; if (c.place !== 'rome') return 'It would have to be done in Rome.'; if (c.days < 1) return 'There are no days left this season.';
  return c.purse < 90 ? 'You need 90 silver.' : null;
}
export function dig(state, key) {
  if (mayDig(state, key)) return null; const c = state.career, r = c.race, m = other(state, key), sure = m.id && knows(c, m.id); chips(); c.days--; fx(state, { purse: -90, rel: m.id ? { [m.id]: -18 } : {} }); r.dug.push(key);
  const b = m.of || KEYS.map((k) => ({ k, v: m.on(k) * WEIGHTS[r.office][k] })).sort((a, z) => z.v - a.v)[0].k;
  if (!sure && !roll(state, 0.62 + 0.05 * tongue(c) + (has(c, 'chelidon') ? 0.15 : 0))) { r.work.fathers = Math.round((r.work.fathers || 0) - 7 * [0, 0, 0.8, 1, 1.25, 1.6][rankOf(r.office)]); shove(r, key, b, m.on(b) * 0.1); return { text: `It is a good story about ${m.call}, and it would have been a better one if it had been true. By the ides everybody knows who paid for it. ${m.call} is being bought drinks.`, chips: chips() }; }
  const hit = Math.round(m.on(b) * (sure ? 0.4 : 0.28)); shove(r, key, b, -hit); if (!m.id || r.office === 'consul') shove(r, key, 'fathers', -m.on('fathers') * 0.1);
  return { text: sure ? `You do not even have to make it up. By the ides ${short(b)} have all heard about ${m.call}, from somebody’s cousin, and nobody can think who told the cousin.` : `${pick(state, [`There was a will, some years ago, and ${m.call} was the witness to it, and the dead man had been dead at the time.`, `It turns out that ${m.call} has two sets of accounts. You have had the second set copied.`, `There is a freedwoman in Ostia who would like to talk about ${m.call}. You find her a room in Rome, near the Forum, with a balcony.`])} It is all over ${{ fathers: 'the good houses', knights: 'the exchange', city: 'the Subura', country: 'the hill towns', soldiers: 'the taverns' }[b]} in a week.`, chips: chips() };
}

/** What can be promised, and to whom. It costs nothing at all until he has won. */
export const PROMISES = {
  fathers: { name: 'That the courts stay as they are', not: 'city', told: 'You say it in four gardens, quietly, and in no two of them in quite the same words.' },
  knights: { name: 'The taxes of Asia, for five years more', not: 'country', told: 'You do not say it. You are asked whether you would be likely to say it, and you do not say no.' },
  city: { name: 'Corn at half the price', not: 'fathers', told: 'It takes three words. You can hear them going away from you across the Forum, from mouth to mouth, like something that has been dropped into water.' },
  country: { name: 'The road that they have been asking for since the war', not: 'knights', told: 'You draw it for them on a table, in wine, and an old man puts his finger on the place where his farm is.' },
  soldiers: { name: 'Land, for the men who never got theirs', not: 'fathers', told: 'They do not cheer. They look at each other. They have been promised it before, by people who meant it at the time.' },
};
export const pledge = (c, b, office) => { const w = c.word?.[b] || 0, r = rankOf(office); return Math.round((9 + 4 * r) * (w < 0 ? 0.35 : w > 0 ? 1.25 : 1)); };
export function mayPromise(state, b) {
  const c = state.career, r = c.race; if (!r) return 'You are not standing for anything.'; if (r.office === 'quaestor') return 'Nobody expects a quaestor to do anything.'; if (r.promised?.includes(b)) return 'You have promised it.'; if ((r.promised?.length || 0) >= 2) return 'You have promised two things already. Somebody may be writing them down.';
  if (r.promised?.includes(PROMISES[b].not)) return `Not after what you have told ${short(PROMISES[b].not)}.`; return null;
}
export function promise(state, b) {
  if (mayPromise(state, b)) return null; const c = state.career, r = c.race, P = PROMISES[b], n = pledge(c, b, r.office), m = Math.round(n * 0.3); chips(); (r.promised ??= []).push(b); r.work[b] = (r.work[b] || 0) + n; r.work[P.not] = (r.work[P.not] || 0) - m; tell(BLOCS[b].name, n); tell(BLOCS[P.not].name, -m);
  return { text: `${P.told}${(c.word?.[b] || 0) < 0 ? '\n\nThey remember the last time, however.' : ''}`, chips: chips() };
}
/** What a bloc makes of him because of what he said to them the last time, and of his having been beaten for this before. */
export const memory = (c, b) => (c.word?.[b] || 0) * 9 + (c.race && c.missed?.[c.race.office] ? 4 : 0);

// ---------- the day ----------
const LUCK = 0.15;
/** The day begins. The lot says who votes first; after them, those who count for least, and at the end those who count for most. */
export function hold(state) {
  const c = state.career, r = c.race, o = OFFICES[rankOf(r.office)], W = WEIGHTS[r.office];
  const men = [{ key: 'me', me: true, name: C.fullName(c), call: 'you', on: Object.fromEntries(KEYS.map((b) => [b, C.favourOf(state, b)])) }, ...others(state).map((m) => ({ ...m, on: Object.fromEntries(KEYS.map((b) => [b, m.on(b)])) }))];
  for (const m of men) { m.by = {}; m.total = 0; m.push = {}; }
  return { office: r.office, name: o.name, seats: o.seats, men, order: draw(state, W), at: 0, acts: 0, seen: [], voided: false, tide: null };
}
const draw = (state, W) => { const first = pick(state, KEYS); return [first, ...KEYS.filter((b) => b !== first).sort((a, b) => W[a] - W[b])]; };
export const left = (D) => D.order.slice(D.at);
export const me = (D) => D.men.find((m) => m.me);
/** How it would come out if the rest voted as they look like voting. */
export function guess(D) {
  const W = WEIGHTS[D.office], T = D.men.map((m) => ({ m, n: m.total })); for (const b of left(D)) { const v = D.men.map((m) => force(D, m, b)), s = v.reduce((a, x) => a + x, 0); T.forEach((t, i) => { t.n += W[b] * v[i] / s; }); }
  return T.sort((a, b) => b.n - a.n).map((t) => t.m);
}
const force = (D, m, b) => (m.on[b] ** 1.35) * (m.push[b] || 1) * (D.tide === m.key ? 1.05 : 1);
const lean = (D, m, bs, f) => { for (const b of [].concat(bs)) if (left(D).includes(b)) m.push[b] = (m.push[b] || 1) * f; };
/** The next bloc votes. Returns what they did. */
export function call(state, D) {
  const b = D.order[D.at], W = WEIGHTS[D.office][b], v = D.men.map((m) => force(D, m, b) * (1 + LUCK * (rand(state) * 2 - 1))), sum = v.reduce((a, x) => a + x, 0); D.at++;
  D.men.forEach((m, i) => { m.by[b] = v[i] / sum; m.total += W * v[i] / sum; }); const top = D.men.reduce((a, m) => (m.by[b] > a.by[b] ? m : a)); if (D.at === 1) D.tide = top.key;
  return { b, top, mine: Math.round(me(D).by[b] * 100), omen: D.at === 1 };
}
const ranked = (D) => [...D.men].sort((a, b) => b.total - a.total);
export const inIt = (D) => guess(D).indexOf(me(D)) < D.seats;
/** The man he has to beat: the last who would get in, or the first who would not. */
export const against = (D) => { const g = guess(D).filter((m) => !m.me); return g[inIt(D) ? D.seats - 1 : D.seats - 1] || g[0]; };
const worst = (D) => left(D).map((b) => ({ b, v: (me(D).on[b] / Math.max(...D.men.map((m) => m.on[b]))) - WEIGHTS[D.office][b] })).sort((a, b) => a.v - b.v)[0]?.b;
const still = (D, b) => (left(D).includes(b) ? null : 'They have voted.');

/** What may happen on the day. when: whether it could; each choice changes how those who have not voted yet will vote. */
const EVENTS = {
  morning: { title: 'The flag is up', text: (s, c, D) => `There is a red flag on the hill across the river. While it flies, Rome is voting. They have been coming in since before it was light, and now they are standing in the pens, in lanes, like sheep with opinions.\n\nThey draw a lot for who shall go first, and all the others take it for an omen. It has fallen on ${short(D.order[0])}.`,
    options: (s, c, D) => { const w = worst(D), a = D.order[0]; return [
      { label: 'Stand at the end of the bridge, and take every hand', hint: 'A little from everybody', go: () => { lean(D, me(D), KEYS, 1.09); return 'You take eleven hundred hands. You say each man’s name, a moment after Hermes does, and after a while it stops being a trick, and you find that you are rather fond of them.'; } },
      { label: `Go in among ${short(a)}`, hint: 'They are first, and the rest will be watching', go: () => { lean(D, me(D), a, 1.4); return 'You go down the lane with them, step by step, like one of them. When they come to the bridge you are the last thing that they see before the basket.'; } },
      w !== a && { label: `Look for ${short(w)}`, hint: `They are not sure about you, and they count for ${Math.round(WEIGHTS[D.office][w] * 100)} in the hundred`, go: () => { lean(D, me(D), w, 1.32); return 'They are standing a little way off, as people do who have not made up their minds. You do not ask them for anything. You ask them what they think, and then, which is where most men go wrong, you wait.'; } }].filter(Boolean); } },
  thunder: { w: 5, when: (s, c, D) => D.at >= 2 && D.at < 5 && !D.voided, title: 'Something in the sky', text: () => 'An old man at the second pen says that he has heard thunder.\n\nIf there was thunder, then Jupiter does not want Rome to vote today, and everything that has been counted goes for nothing, and they begin again. The consul looks up. The sky is perfectly blue. Then he looks at you.',
    options: (s, c, D) => [
      { label: '“I heard it too.”', hint: inIt(D) ? 'Begin again, and throw away what you have' : 'Begin again, from nothing', grave: true, go: () => { again(s, D); fx(s, { auct: -3, rel: { corvinus: -7 } }); return 'There is a silence. “So did I,” says somebody else, who can count. Down comes the flag, and seventy thousand people go home to their dinners, looking at the sky.\n\nThree days later you all do it again.'; } },
      { label: '“It was a cart.”', hint: 'Let it go on', go: () => { lean(D, me(D), ['fathers', 'knights'], 1.07); return 'It was a cart. It comes round the corner a moment later, loaded with barrels, and is cheered from one end of the Field to the other. The driver has never been so frightened in his life.'; } },
      { label: 'Say nothing, and look worried', hint: 'Somebody else may say it for you', go: () => { if (roll(s, 0.4)) { again(s, D); return '“He heard it!” says somebody, pointing at you. You did not say a word. You will be able to swear to that for the rest of your life. They take down the flag, and do it all again on the third day.'; } return 'You look very worried indeed. Nobody notices. It turns out that you have the kind of face that looks like that anyway.'; } }] },
  brawl: { w: 5, when: (s, c, D) => left(D).includes('city'), title: 'The third bridge', who: () => 'man3', text: (s, c, D) => `There is a noise from the third bridge, of the sort that has wood in it. ${up(c, 'naso') ? 'Some of Naso’s people' : 'Some large men whom nobody seems to know'} are explaining to the voters whom they had been going to vote for. One of the baskets has gone into the river.`,
    options: (s, c, D) => [
      { label: 'Go in yourself', hint: 'The city crowd and the old soldiers like that sort of thing. If it goes well', go: () => { if (roll(s, 0.45 + 0.03 * s.hero.level + (has(c, 'dagomar') ? 0.15 : 0))) { lean(D, me(D), ['city', 'soldiers'], 1.28); return 'You take off your toga, fold it, and give it to a small boy to hold. It is the folding that does it. By the time you get to the bridge there is hardly anybody on it.'; } lean(D, me(D), ['city', 'fathers'], 0.86); return 'You are hit with an oar. It is not a serious blow, but it is a funny one, and seventy thousand people have seen it.'; } },
      { label: 'Send for the magistrates', hint: 'The great houses will approve, and the crowd will not', go: () => { lean(D, me(D), 'fathers', 1.18); lean(D, me(D), 'city', 0.9); return 'Six men with rods arrive, in step, and it all stops. Corvinus himself is seen to nod. In the city lanes they are looking at you as boys look at the one who told.'; } },
      { label: 'Fish out the basket', hint: 'All the country towns are in it', no: still(D, 'country'), go: () => { lean(D, me(D), 'country', 1.24); return 'You wade in up to the waist, in a whitened toga, and come out grey, with Picenum under one arm. They give you their tablets again, and shake the water off your hand.'; } }] },
  carts: { w: 4, when: (s, c, D) => left(D).includes('country') && c.clients.some((x) => x.kind === 'town' || x.kind === 'farmers') || left(D).includes('country') && c.clients.length > 2, title: 'The Milvian bridge', who: () => 'boy', text: () => 'A boy comes running. Four hundred men who would vote for you if you were dead are at the Milvian bridge, two miles off, with a broken axle across the whole width of it. They set out on Tuesday. They have brought you a cheese.',
    options: (s, c, D) => [
      { label: 'Send every horse you can hire', hint: '110 silver. The country towns', no: c.purse < 110 ? 'You need 110 silver.' : null, go: () => { fx(s, { purse: -110 }); lean(D, me(D), 'country', 1.36); return 'They arrive two to a horse, at a gallop, holding on to their hats, and are in the lane before anybody can think of a reason why not. One of them still has the cheese.'; } },
      { label: 'Ask the consul to wait for them', hint: 'It depends what he thinks of you', go: () => { if (roll(s, 0.2 + c.auct / 160)) { lean(D, me(D), ['country', 'fathers'], 1.18); return '“We are waiting for the omens,” says the consul, and has some very long ones taken. By the time that the chickens have eaten there are four hundred more men in the lane.'; } lean(D, me(D), 'fathers', 0.93); return '“Rome,” says the consul, so that everybody can hear him, “does not wait for cheese.”'; } },
      { label: 'Let them walk', hint: 'Some of them will be in time', go: () => { lean(D, me(D), 'country', 1.08); return 'Some of them are in time. The rest come up in the evening, when it is all over, with sore feet, and want to know who won.'; } }] },
  scar: { w: 4, when: (s, c, D) => c.rec.won >= 4 && left(D).includes('soldiers'), title: 'A man who was there', who: () => 'old2', text: () => 'There is an old soldier standing on a barrel. He was with you, he says, in the ditch, and he will tell anybody who likes about the ditch. He was not with you. You have never seen him before in your life. It is a very good story, however, and there are about nine hundred people listening to it.',
    options: (s, c, D) => [
      { label: 'Let him go on', hint: 'The old soldiers, at least until somebody asks him which ditch', go: () => { if (roll(s, 0.72)) { lean(D, me(D), 'soldiers', 1.3); return 'He goes on for half an hour. By the end of it you have killed a king. There is not a dry eye in the lane, and you are quite moved yourself.'; } lean(D, me(D), 'soldiers', 0.86); return '“Which ditch?” says somebody. He does not know which ditch. You find something to look at on the other side of the Field.'; } },
      { label: 'Get up beside him, and tell them what it was really like', hint: 'A speech. The old soldiers, and the crowd', go: () => { if (roll(s, 0.5 + 0.09 * tongue(c))) { lean(D, me(D), ['soldiers', 'city', 'country'], 1.2); return 'You tell them that it rained. You tell them what you were afraid of. You do not mention any kings. Men who had been looking at their feet are looking at you.'; } lean(D, me(D), 'soldiers', 1.05); return 'You tell them that it rained. They would sooner have had the king.'; } },
      { label: 'Have him helped down', hint: 'The great houses do not care for barrels', no: still(D, 'fathers'), go: () => { lean(D, me(D), 'fathers', 1.16); return 'You help him down yourself, and ask him where he did serve. “With the mules, sir,” he says. You give him something for his trouble. Two old men in very good togas have been watching you, and one says something to the other.'; } }] },
  bread: { w: 6, when: (s, c, D) => c.wife && (c.wife.love > 55 || c.wife.bond === 'ours') && left(D).includes('city'), title: 'Somebody has been here since dawn', who: (s, c) => c.wife.id, text: (s, c) => `There is a trestle table by the city lanes, with a queue at it. ${c.wife.name} is on the other side, with her sleeves rolled up, handing out hot bread. She does not ask any of them how they mean to vote. She asks them about their mothers. It seems that she has been here since before it was light, and had not thought it worth mentioning.`,
    options: (s, c, D) => [
      { label: 'Roll up your own sleeves', hint: 'The city crowd, and your wife', go: () => { lean(D, me(D), 'city', 1.26); fx(s, { wife: 7 }); return `You cut, and she gives it out. You are very bad at it. “Thinner,” says ${c.wife.name}, without looking round. The whole queue hears it, and nothing that you have paid for this year has done you half as much good.`; } },
      { label: 'Kiss her, and go back to work', hint: 'There are others still to be seen to', go: () => { lean(D, me(D), KEYS, 1.06); fx(s, { wife: 3 }); return 'There is flour on your whitened toga when you come away. Nobody could possibly see it. Everybody has.'; } },
      { label: 'Ask her to go home', hint: 'It is not done. The great houses will be talking about it', no: still(D, 'fathers'), go: () => { lean(D, me(D), 'fathers', 1.12); fx(s, { wife: -14 }); return 'She looks at you. She wipes her hands, one after the other. Then she goes, and there are two hundred people in the queue, and not one of them says a word.'; } }] },
  oldman: { w: 4, when: (s, c, D) => D.at > 0 && left(D).length > 1, title: 'An old man with a stick', who: () => 'old1', text: (s, c) => `“You will not remember me,” says an old man with a stick, taking hold of your arm. It is what they say when they are perfectly certain that you will. There are thirty or forty people behind him, and they have all got his nose. ${has(c, 'hermes') ? 'You wait for Hermes to say the name in your ear. Hermes does not say anything.' : 'You have not the least idea.'}`,
    options: (s, c, D) => { const b = left(D).find((x) => x === 'country') || left(D).find((x) => x !== 'fathers') || left(D)[0]; return [
      { label: 'Embrace him, and ask after his wife', hint: 'It nearly always works', go: () => { if (roll(s, 0.6)) { lean(D, me(D), b, 1.24); return '“She is better!” says the old man, delighted, and turns round to all the noses. “You see? He <i>asked</i>.”'; } lean(D, me(D), b, 0.86); return '“She is dead,” says the old man. “You sent a wreath.”'; } },
      { label: '“No, sir. I am ashamed to say that I do not.”', hint: 'Which nobody has ever tried', go: () => { lean(D, me(D), [b, 'knights'], roll(s, 0.35 + c.auct / 200) ? 1.2 : 1.02); return 'He lets go of your arm. He looks at you for some time. “Your father didn’t either,” he says, “and he said that he did.” He tells you his name, and spells it.'; } },
      { label: 'Say your own name, very warmly', hint: 'And keep moving', go: () => { lean(D, me(D), KEYS, 1.02); return 'You are twenty yards away before he has worked it out.'; } }]; } },
  money: { w: 4, when: (s, c, D) => D.at >= 1 && c.purse > 200 && left(D).length > 1, title: 'The man with the ledger', who: () => 'man5', text: (s, c, D) => `A respectable man in grey falls in beside you. He represents some people, he says, who represent some other people. ${KEYS.map((b) => b).filter((b) => left(D).includes(b)).includes('knights') ? 'The knights' : 'The people at the back'} were spoken for last week, at a price. But the price was for before dinner, and it is now after dinner.`,
    options: (s, c, D) => { const b = left(D).includes('knights') ? 'knights' : left(D).at(-1), n = 130 + 60 * rankOf(D.office); return [
      { label: 'Pay him', hint: `${n} silver, and it may be remembered`, no: c.purse < n ? `You need ${n} silver.` : null, go: () => { fx(s, { purse: -n }); lean(D, me(D), b, 1.42); if (roll(s, 0.35)) fx(s, { crime: ['Bribery at an election', 2] }); return 'He writes it down in the ledger, blots it, and thanks you. It is the blotting that you think about afterwards.'; } },
      { label: 'Ask him, loudly, to say that again', hint: 'It would do you good with the great houses, and none at all with him', go: () => { lean(D, me(D), 'fathers', 1.2); lean(D, me(D), 'knights', 0.88); if (left(D).includes('fathers')) fx(s, { auct: 1, rel: { corvinus: 5 } }); return 'He is gone. It is really remarkable, on open ground, in the middle of the afternoon. A good many people have turned round, however, and they are looking at you with some surprise.'; } },
      { label: 'Tell him that you have been offered it cheaper', hint: 'You have not', go: () => { if (roll(s, 0.4 + 0.07 * tongue(c))) { fx(s, { purse: -Math.round(n / 3) }); lean(D, me(D), b, 1.3); return 'He is hurt. He goes away, and comes back, and takes a third of it. “You ought to have been in business,” he says, and you see that it is the highest thing that he knows how to say.'; } lean(D, me(D), b, 0.84); return '“By whom?” says the man in grey, with real interest. You had not thought of a name.'; } }]; } },
  corvinus: { w: 7, when: (s, c, D) => up(c, 'corvinus') && D.at >= 1 && left(D).includes('fathers') && c.crimes.length > 0, title: 'Corvinus objects', who: () => 'corvinus', text: (s, c) => `“I object,” says Corvinus.\n\nHe has got up on to the platform, where he has no business to be, in a toga that has not been whitened. He has a list. He would like to read it out, before anybody else votes. ${c.crimes.some((k) => /ribery/.test(k.what)) ? 'You can see from here that it has names on it, and next to the names there are sums.' : 'You recognise the writing. It is a copy of something that you had thought was locked up.'}`,
    options: (s, c, D) => [
      { label: 'Let him read it, and then answer it', hint: 'A speech, against a man who is right', go: () => { if (roll(s, 0.26 + 0.09 * tongue(c))) { lean(D, me(D), KEYS, 1.14); fx(s, { auct: 2 }); return 'He reads it for a long time. You thank him. You say that there are eleven things on that list, and that Corvinus has been angry about nine of them since before you were born. It is the first time that anybody has heard the Field of Mars laugh all at once.'; } lean(D, me(D), ['fathers', 'knights', 'country'], 0.84); return 'He reads it. He reads very clearly. What you say afterwards is quite good, and nobody is listening to it.'; } },
      { label: 'Have the heralds blow their trumpets', hint: 'The crowd will enjoy it. The great houses will not', go: () => { lean(D, me(D), 'fathers', 0.87); lean(D, me(D), 'city', 1.14); fx(s, { rel: { corvinus: -9 } }); return 'You can see his mouth moving. He goes on, right to the end of the list, with six trumpets blowing on either side of him, and folds it up, and gets down. You wish that he had looked more foolish.'; } },
      { label: 'Ask Claudia to do something', hint: 'She is over there, in the litter', no: !up(c, 'claudia') || rel(c, 'claudia') < 20 ? 'She would not lift a finger for you.' : null, go: () => { fx(s, { rel: { claudia: -6 } }); lean(D, me(D), 'fathers', 1.08); return 'A curtain moves. A slave runs. In a moment Corvinus’s own aunt is standing at the foot of the platform, looking up at him, and asking whether he has eaten. He gets down.'; } }] },
  last: { title: 'A word in your ear', who: (s, c, D) => out(D).id || out(D).face, text: (s, c, D) => { const m = out(D); return `There is one more basket to be counted, and it is the big one: ${short(left(D)[0])}, who are ${Math.round(WEIGHTS[D.office][left(D)[0]] * 100)} in the hundred.\n\n${m.name} has come over to you. He is smiling, for the benefit of anybody who may be looking. “I am not going to get in,” he says, through the smile. “You know that, and I know that. My friends would like to know what to do with themselves.”`; },
    options: (s, c, D) => { const m = out(D), r = rankOf(D.office), n = 100 + 70 * r, over = (f) => { lean(D, m, KEYS, 0.3); lean(D, me(D), KEYS, f); }; return [
      { label: 'Promise him your help next year', hint: m.id ? `${m.call} will hold you to it` : 'He will hold you to it', go: () => { over(1.3); if (m.id) fx(s, { rel: { [m.id]: 12 } }); (c.help ??= []).push({ name: m.name, id: m.id || null, turn: s.turn }); if (!c.due.some((d) => d.id === 'helped')) later(s, 'helped', 3, { name: m.name, call: m.call, id: m.id || null, face: m.face }); return `He goes back to them, and puts his hand on somebody’s shoulder. You see it go down the lane, from one to the next, like wind through barley.`; } },
      { label: 'Offer him what he has spent', hint: `${n} silver`, no: c.purse < n ? `You need ${n} silver.` : null, go: () => { fx(s, { purse: -n }); over(1.26); if (roll(s, 0.2)) fx(s, { crime: ['Bribery at an election', 1] }); return '“That is really very handsome of you,” he says, and now he is smiling in earnest. He had spent rather less.'; } },
      { label: 'Thank him, and say that you would sooner win it by yourself', hint: inIt(D) ? 'You think that you can' : 'It is a very fine thing to say', go: () => { fx(s, { auct: 2 }); lean(D, me(D), 'fathers', 1.08); return 'He looks at you to see if you mean it. “How extraordinary,” he says. He tells everybody. It takes about as long as the thing itself would have done.'; } }]; } },
};
const out = (D) => guess(D).filter((m) => !m.me).at(-1);
const again = (state, D) => { D.at = 0; D.voided = true; D.tide = null; D.order = draw(state, WEIGHTS[D.office]); for (const m of D.men) { m.by = {}; m.total = 0; m.push = {}; } };

/** What is happening now, between one count and the next, if anything: { id, title, who, text, options }. */
export function now(state, D) {
  const c = state.career; let id = null;
  if (D.at === 0 && !D.voided) id = D.seen.includes('morning') ? null : 'morning'; else if (left(D).length === 1) id = D.seen.includes('last') ? null : 'last';
  else if (D.acts < 4 && D.at !== 3 && D.on !== D.at) { const open = Object.entries(EVENTS).filter(([k, E]) => E.w && !D.seen.includes(k) && E.when(state, c, D)); let n = rand(state) * open.reduce((a, [, E]) => a + E.w, 0); for (const [k, E] of open) if ((n -= E.w) <= 0) { id = k; break; } }
  if (!id) return null; D.seen.push(id); D.on = D.at; D.acts++; const E = EVENTS[id];
  return { id, title: E.title, who: E.who?.(state, c, D) || null, text: E.text(state, c, D), options: E.options(state, c, D).map((o) => ({ label: o.label, hint: o.hint || '', no: o.no || null, grave: !!o.grave, go: o.go })) };
}
/** Takes option i of what now() gave. */
export function take(state, D, T, i) { const o = T.options[i]; if (!o || o.no) return null; chips(); const at = D.at, text = o.go(); return { text, chips: chips(), again: D.at < at }; }
/** Everyone has voted: who is elected, and what that does to him. */
export function close(state, D) {
  const c = state.career, r = c.race, o = OFFICES[rankOf(D.office)], men = ranked(D), i = men.findIndex((m) => m.me), won = i < o.seats, cut = men[won ? o.seats : o.seats - 1], by = Math.abs(men[i].total - cut.total), key = rankOf(D.office); chips();
  men.forEach((m, n) => { m.place = n + 1; m.in = n < o.seats; if (m.id && m.in) c.people[m.id].rank = Math.max(c.people[m.id].rank, key); });
  const pal = r.deal && men.find((m) => m.key === r.deal);
  if (won) {
    c.elect = { office: D.office, from: state.turn + (4 - C.seasonOf(state)) }; c.rec.elections++; fx(state, { auct: 3 + key, pop: 2 }); record(state, `Elected ${o.name.toLowerCase()}${i === 0 ? ', at the head of the poll' : by < 0.012 ? ', by a handful of votes' : ''}.`, 'good');
    for (const b of r.promised || []) (c.owed ??= []).push({ b, office: D.office }); if (c.missed) delete c.missed[D.office];
    if (pal?.id) fx(state, { rel: { [pal.id]: pal.in ? 12 : -16 } });
  } else {
    c.rec.defeats++; fx(state, { auct: -3 }); record(state, `Stands for ${o.name.toLowerCase()}, and is not elected.`, 'bad'); (c.missed ??= {})[D.office] = (c.missed?.[D.office] || 0) + 1;
    c.queue.unshift({ id: 'beaten', x: { office: D.office, name: men[o.seats - 1].name, call: men[o.seats - 1].call, id: men[o.seats - 1].id || null, face: men[o.seats - 1].face, first: men[0].call, by: Math.round(by * 1000) / 10 } });
  }
  c.race = null; return { office: D.office, name: o.name, seats: o.seats, men, won, place: i + 1, first: i === 0, by, cut, pal: pal ? { call: pal.call, in: pal.in } : null, chips: chips() };
}

// ---------- the turning of the season ----------
/** Called when a season begins, before the day itself. */
export function turn(state) {
  const c = state.career; if (c.race && c.phase === 'rise') campaign(state);
  const held = c.owed?.length && inOffice(c); if (held && c.queue.length < 2) { const i = c.owed.findIndex((p) => p.office === held && !p.asked); if (i >= 0 && state.turn > c.post.from) { const p = c.owed[i]; c.owed.splice(i, 1); c.queue.push({ id: 'owed', x: { b: p.b, office: p.office } }); } }
  // what he never got round to while he had the power to do it is remembered as a lie
  if (c.owed?.length && !c.elect && !held && c.phase === 'rise') for (const p of c.owed.splice(0)) { (c.word ??= {})[p.b] = -1; }
}
const DUE = {
  fathers: { pic: 'garden', who: 'claudia', face: 'old1', title: 'The matter of the courts', text: 'There is a bill to put the juries into other hands. It is a good bill. You would have voted for it, and you may have said so to somebody.\n\n“We were all so reassured,” says the lady of the house, giving you the best peach, “by what you told us in the spring.”', keep: ['Talk it out until sunset', 'Popularity', { pop: -7, auct: 2 }, 'You speak for five hours, chiefly about your grandfather. The sun goes down on it. There are people in the street outside who had been waiting all day to hear that it had passed.'], cost: null },
  knights: { pic: 'study', who: 'crassipes', face: 'man5', title: 'The taxes of Asia', text: 'The contract is on your table. It is a very long one, and the figure is on the last page, by itself, where nobody could say that it was hidden. Asia will be paying it for five years. There is a small dish of something expensive beside it, by way of a paperweight.', keep: ['Sign it', 'Auctoritas, and something that Corvinus may ask about', { auct: -4, purse: 220, crime: ['The Asian contract', 1] }, 'You sign it. Nobody says anything vulgar about it. You do not have to buy your own oysters again until winter.'] },
  city: { pic: 'square', who: 'naso', face: 'man3', title: 'Corn at half the price', text: 'They have brought their own sacks. There are about nine thousand of them, all the way round the Forum and up the hill. They are perfectly good-tempered. They have simply come for what you said.', keep: ['Pay the other half yourself', null, { pop: 9 }, 'It takes until dark. An old woman makes you hold her sack while she ties it. “My husband said you wouldn’t,” she says. “He’s an idiot.”'], price: 160 },
  country: { pic: 'road', who: null, face: 'old2', title: 'The road', text: 'The old man whose farm it goes past has walked to Rome to ask about it. It took him nine days, on account of there being no road. He has brought the surveyor’s pegs that were put in after the war. He has been mowing round them for eleven years.', keep: ['Build it', null, { auct: 3, pop: 2 }, 'It is thirty-one miles long and as straight as a ruler, and it has your name on every stone. The old man goes home on it. He says that it is a little hard on the feet.'], price: 150 },
  soldiers: { pic: 'square', who: 'felix', face: 'man4', title: 'Land', text: 'A deputation of three: a man with one arm, a man with a list, and a man whom they have brought along because he has a loud voice, and who does not say anything at all. They would like to know when. They do not say when what.', keep: ['Bring in the bill yourself', 'The Senate will not forgive it this year', { auct: -5, pop: 4, love: 6, rel: { corvinus: -10 } }, 'It goes through on the third day, with Corvinus speaking against it, by the light of a lamp, to a bench. The man with the loud voice turns out to have been keeping it for this.'] },
};
const priceOf = (P, office) => (P.price ? P.price * (rankOf(office) - 0.5) : 0) | 0;
const word = (s, b, v) => { (s.career.word ??= {})[b] = v; };

export const HUSTINGS = {
  /** What he said that he would do, now that he can. */
  owed: { pic: (s, x) => DUE[x.b].pic, who: (s, x) => (DUE[x.b].who && up(s.career, DUE[x.b].who) ? DUE[x.b].who : DUE[x.b].face), title: (s, x) => DUE[x.b].title, text: (s, x) => DUE[x.b].text,
    options: (s, x) => { const P = DUE[x.b], c = s.career, n = priceOf(P, x.office), [label, hint, d, told] = P.keep; return [
      { label, hint: n ? `${n} silver` : hint, no: n && c.purse < n ? `You need ${n} silver.` : null, go: (t) => { fx(t, { ...d, ...(n ? { purse: -n } : {}) }); word(t, x.b, 1); C.leanTo(t, { true: 2 }); record(t, `Keeps his word to ${short(x.b)}.`, 'good'); return `${told}\n\nIt will be remembered, the next time that you ask them for something.`; } },
      { label: '“Next year.”', hint: 'They may believe it', go: (t) => { if (roll(t, 0.4 + 0.06 * tongue(t.career))) { word(t, x.b, 0); return 'They talk about it among themselves. “Next year, then,” they say; and they look at you with great kindness, as one does at a man who is not going to be believed twice.'; } word(t, x.b, -1); fx(t, { pop: x.b === 'city' ? -5 : -2 }); return '“That is what the last one said,” they tell you. They are not even angry. They had thought that you were a different sort of person, and now they know which sort you are.'; } },
      { label: 'Say that you have been misunderstood', hint: `It costs you nothing, except ${short(x.b)}`, go: (t) => { word(t, x.b, -1); C.leanTo(t, { true: -2 }); fx(t, x.b === 'city' ? { pop: -9 } : { auct: -3, pop: -2 }); return 'You explain it to them at some length. You had been speaking of a principle. They listen until the end, and then somebody at the back says a word that is not a principle at all.'; } }]; } },
  /** The walk home. */
  beaten: { pic: 'street', who: (s, x) => x.id || x.face || null, title: 'The walk home', text: (s, x) => `Not elected. ${x.by < 1 ? `It was a matter of ${Math.max(2, Math.round(x.by * 60))} votes. One tavern would have done it.` : x.by < 3 ? 'It was quite close, for a while.' : 'It was not very close.'} ${x.call} was the last to get in, and is standing under a tree with people slapping him on the back.\n\nIt is about a mile to your door. Everybody that you pass on the way is extremely nice to you.`,
    options: (s, x) => { const c = s.career, dirty = c.crimes.some((k) => /ribery/.test(k.what)); return [
      { label: 'Go over, and shake his hand', hint: 'And all the others, one after another, by name', go: (t) => { fx(t, { auct: 3, ...(x.id ? { rel: { [x.id]: 8 } } : {}) }); return `“My dear fellow,” says ${x.call}, who had been going to say something else. Corvinus has seen you do it. It is good for a man to lose once, he tells you. He ought to know.`; } },
      x.office !== 'quaestor' && { label: `Accuse ${x.call} of having bought it`, hint: dirty ? 'If he is convicted, you have his place. It is just possible that somebody will ask about yours' : 'A trial. If he is convicted, you have his place', no: c.trials?.last === s.turn ? 'One great trial in a season is enough for anybody.' : null, grave: true, go: (t) => { t.career.queue.unshift({ id: 'trial', x: { case: 'ambitus' } }); t.career.suitFor = { office: x.office, name: x.name, call: x.call, id: x.id }; if (x.id) fx(t, { rel: { [x.id]: -30 } }); return 'You are at the praetor’s door before he has had his dinner. There is a law about it. It is a very severe one, and almost nobody has ever read it to the end: he who is convicted of it loses the office, and he who came next is given it.'; } },
      { label: 'Go home by the back streets', hint: c.wife ? 'And tell her' : 'And shut the door', go: (t) => { if (c.wife) fx(t, { wife: 5 }); fx(t, { pop: 1 }); return c.wife ? `${c.wife.name} has already heard. She has sent the servants to bed, and taken down the laurel that somebody had been hopeful enough to put over the door. “Well,” she says, after a while. “There is always next year. I looked it up.”` : 'You sit in the dark for some time with your feet in a basin. The whitening comes off a toga quite easily, it turns out. It is only chalk.'; } }].filter(Boolean); } },
  /** The man who gave him his votes at the last minute has come to be paid. */
  helped: { pic: 'atrium', who: (s, x) => (x.id && up(s.career, x.id) ? x.id : x.face || 'man2'), title: 'Next year', text: (s, x) => `“You will not have forgotten,” says ${x.call}, sitting down. You had, as a matter of fact, for nearly a month.\n\nHe is standing again. He would like you beside him in the Forum. He would like you to say something, if it is not a trouble; and there are some small expenses.`,
    options: (s, x) => [
      { label: 'Do it properly', hint: '120 silver, and your voice', no: s.career.purse < 120 ? 'You need 120 silver.' : null, go: (t) => { fx(t, { purse: -120, auct: 3, ...(x.id ? { rel: { [x.id]: 16 } } : {}) }); C.leanTo(t, { true: 1 }); return `He gets in by a street and a half. It is noticed that when you say a thing you do it, and there are people who had been wondering.`; } },
      { label: 'Stand beside him, and say nothing much', hint: 'It costs you nothing', go: (t) => { fx(t, x.id ? { rel: { [x.id]: 2 } } : { auct: 1 }); return 'You stand there for a whole afternoon with a pleasant expression. He gets in, or he does not. You find that you never actually heard.'; } },
      { label: '“Did I say that?”', hint: '', go: (t) => { fx(t, { auct: -4, ...(x.id ? { rel: { [x.id]: -24 } } : {}) }); C.leanTo(t, { true: -2 }); return 'He gets up. “No,” he says. “I must have been thinking of somebody else.” He says it to a good many people in the course of the week.'; } }] },
};
