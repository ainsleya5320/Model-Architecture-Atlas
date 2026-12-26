// Men of his own in office. He takes up young men, puts his name, his money or his soldiers behind them at the autumn vote, and for a year
// afterwards has a quaestor, a tribune or a praetor who owes him something. What they owe wears off. Pure rules, no page; the scenes are in following.js.
import * as R from '../campaign/rules.js';
import { PLAYER, STACK_LIMIT } from '../campaign/data.js';
import { CAST } from './people.js';
import * as C from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), roll = (s, p) => R.rand(s) < p;
export const MOST = 4;

/** The rungs his men climb. win: how likely it is with nobody's help but his; money: what it costs to buy the rest. */
export const STEPS = [
  { key: 'none', name: 'Holds nothing yet' },
  { key: 'quaestor', name: 'Quaestor', win: 0.4, money: 160, text: 'Keeps the keys of the Treasury.' },
  { key: 'people', name: 'Tribune of the people', win: 0.3, money: 280, text: 'Can stop anything in Rome by standing up and saying one word.' },
  { key: 'praetor', name: 'Praetor', win: 0.17, money: 480, text: 'Decides who is tried, for what, and by whom.' },
  { key: 'consul', name: 'Consul', win: 0.06, money: 900, text: 'Presides over the Senate. There are two, and one of them would be yours.' },
];
/** What sort of man he is underneath. It takes a while to find out. fade: how fast what he owes you wears off, each season. */
export const NATURES = {
  true: { word: 'Means what he says', text: 'He will not lie for you, or to you. It cuts both ways.', fade: 0.8 },
  greedy: { word: 'Has a price', text: 'It is a fair price. He raises it.', fade: 1.8 },
  vain: { word: 'Needs to be looked at', text: 'He would do anything for you, provided that somebody was watching.', fade: 1.4 },
  climber: { word: 'Is going somewhere', text: 'You are the stairs.', fade: 1.6 },
};
/** What he is good at, and which voters he brings with him when he is standing at your side. */
export const GIFTS = {
  voice: { name: 'speaks well', vote: 'city' }, sword: { name: 'fights well', vote: 'soldiers' }, head: { name: 'knows the law', vote: 'fathers' }, purse: { name: 'has rich friends', vote: 'knights' },
};
/** The young men who turn up. gift and nature go with the man; the reader is told the first and must work out the second. */
export const YOUNG = [
  { name: 'Marcus Caelius Pullus', gift: 'voice', nature: 'climber', text: 'Twenty-four, the best dancer in Rome, and wittier than is good for him. He calls you “sir” as if it were the end of a joke.' },
  { name: 'Gaius Trebonius Asper', gift: 'head', nature: 'true', text: 'He read your speech on the grain, and has come to say that two of the figures in it were wrong. They were.' },
  { name: 'Lucius Munatius Bassus', gift: 'sword', nature: 'vain', text: 'Has a scar on the chin, and stands so that it catches the light. He did get it in a battle. He will tell you which.' },
  { name: 'Quintus Curius Scribo', gift: 'voice', nature: 'greedy', text: 'He owes more money than anyone of his age has ever owed, and is so charming about it that the men he owes it to have come with him.' },
  { name: 'Publius Vatius Strabo', gift: 'purse', nature: 'greedy', text: 'Everybody hates him, and he is quite cheerful about it. “It saves time,” he says. He has a cousin in every bank.' },
  { name: 'Titus Decius Mus', gift: 'sword', nature: 'true', text: 'Two of his ancestors rode alone into the enemy’s line, on purpose, so that Rome should win. He mentions it only when he is asked. He is very often asked.' },
  { name: 'Aulus Hirtius Gallus', gift: 'head', nature: 'vain', text: 'Writes. He has written a book about cooking and half of one about war, and would like you to know that you are in the second.' },
  { name: 'Servius Fonteius Capito', gift: 'purse', nature: 'climber', text: 'A grandson of a freedman, with four secretaries. He has worked out exactly how long it will take him to be consul, and where you come in.' },
  { name: 'Gnaeus Plancus Celer', gift: 'voice', nature: 'true', text: 'He stammers until he is angry, and then he does not. You find that you are looking forward to making him angry.' },
  { name: 'Decimus Laelius Balbus', gift: 'head', nature: 'greedy', text: 'He knows every law there is, and what was paid for each of them.' },
  { name: 'Marcus Asinius Rusticus', gift: 'sword', nature: 'climber', text: 'A farm boy with enormous hands, who has learned to read since the spring. He has started with your letters.' },
  { name: 'Lucius Sestius Lepos', gift: 'purse', nature: 'vain', text: 'His toga is so fine that you can see his tunic, and his tunic is so fine that you look somewhere else. He has money, and wants to be forgiven for it.' },
];

export const men = (c) => (c.men ??= []);
export const man = (c, id) => men(c).find((m) => m.id === id);
export const callOf = (m) => m.name.split(' ').at(-1);
export const textOf = (m) => YOUNG[m.id].text;
/** What he can see of what the man is really like. */
export const natureOf = (c, m) => (m.known || C.has(c, 'chelidon') ? NATURES[m.nature] : null);
export const moodOf = (m) => (m.thanks >= 75 ? 'Yours' : m.thanks >= 50 ? 'Grateful' : m.thanks >= 30 ? 'Polite' : 'Counting what he owes you');
export const inOffice = (m) => (m.office ? STEPS[m.office] : null);
/** Any man of his who holds this office now. */
export const holding = (c, key) => men(c).find((m) => m.office && STEPS[m.office].key === key);
/** Nobody in the house may have a face that somebody else in it has. */
const freeFace = (c) => { const used = new Set([c.me.face, (c.me.face + 4) % 8, ...men(c).map((m) => m.face), ...(c.young || []).map((m) => m.face)]); const open = [0, 1, 2, 3, 4, 5, 6, 7].filter((f) => !used.has(f)); return open.length ? open : [0, 1, 2, 3, 4, 5, 6, 7].filter((f) => f !== c.me.face); };
export const faceOf = (m) => 'hero' + m.face;

/** The young men who are looking for somebody to stand behind this year. */
export function seekers(state) {
  const c = state.career; if (c.youngOn !== undefined && state.turn - c.youngOn < 4 && c.young) return c.young;
  c.young = []; c.youngOn = state.turn; const gone = new Set([...(c.menSeen || []), ...men(c).map((m) => m.id)]); let open = YOUNG.map((y, id) => ({ ...y, id })).filter((y) => !gone.has(y.id));
  if (open.length < 3) { c.menSeen = []; open = YOUNG.map((y, id) => ({ ...y, id })).filter((y) => !men(c).some((m) => m.id === y.id)); }
  for (let n = 0; n < 3 && open.length; n++) { const y = R.pick(state, open); open = open.filter((o) => o !== y && o.gift !== y.gift); c.young.push({ id: y.id, name: y.name, gift: y.gift, nature: y.nature, face: R.pick(state, freeFace(c)) }); }
  return c.young;
}
export function mayTake(state) { const c = state.career; return c.place !== 'rome' ? 'He would have to be asked in person.' : men(c).length >= MOST ? `You cannot do justice to more than ${['', 'one', 'two', 'three', 'four'][MOST]}.` : c.days < 1 ? 'There are no days left this season.' : null; }
/** Takes him up: he walks behind you to the Forum, and everybody sees whose he is. */
export function take(state, id, free = false) {
  const c = state.career, y = (c.young || []).find((m) => m.id === id); if (!y || men(c).length >= MOST || (!free && mayTake(state))) return null;
  if (!free) c.days--; c.young = c.young.filter((m) => m !== y); (c.menSeen ??= []).push(id);
  men(c).push({ ...y, thanks: 55, step: 0, office: 0, until: 0, race: null, elect: 0, asked: -1, used: 0, known: false, since: state.turn });
  C.record(state, `Takes up a young man, ${y.name}.`);
  return { text: `${callOf(y)} walks behind you down to the Forum next morning, in a clean toga, half a step to the left. Nobody says anything. Four hundred people make a note of it.`, chips: C.chips() };
}

// ---------- the vote ----------
const canRun = (state) => { const s = C.seasonOf(state); return s < 2; };
/** What can be put behind a man who is standing. Each may be done once. */
export const BACKING = {
  name: { name: 'Lend him your name', hint: (s) => (s.career.place === 'rome' ? 'A day, at his side in the Forum' : 'A day, and thirty letters'), worth: (s) => 0.12 + s.career.auct / 330 + s.career.pop / 500, no: () => null },
  money: { name: 'Pay for it', hint: (s, m) => `${STEPS[m.step + 1].money} silver, spread about`, cost: (m) => STEPS[m.step + 1].money, worth: () => 0.24, no: (s, m) => (s.career.purse < STEPS[m.step + 1].money ? `You need ${STEPS[m.step + 1].money} silver.` : null) },
  men: { name: 'Send soldiers home to vote', hint: () => 'On leave, in a body, on the right day. Corvinus will notice', worth: (s) => 0.1 + s.career.love / 500, no: (s) => (s.career.place !== 'province' ? 'You have no army to send.' : s.career.love < 30 ? 'They would go home, and stay there.' : null) },
};
export function mayBack(state, m, how) {
  const c = state.career, S = STEPS[m.step + 1]; if (c.phase !== 'rise') return 'There are no elections now that matter.'; if (!S) return 'He has nothing left to stand for.';
  if (m.office) return `He is ${STEPS[m.office].name.toLowerCase()} until spring.`; if (m.elect) return 'He has been elected already.'; if (!canRun(state)) return 'The lists open again in spring.';
  if (m.race?.[how] !== undefined) return 'Done.'; if (men(c).some((x) => x !== m && x.race && x.step === m.step)) return 'You have another man in the same race.';
  if (how === 'name' && c.days < 1) return 'There are no days left this season.';
  return BACKING[how].no(state, m);
}
/** How likely he is to get in, as things stand. */
export const chanceOf = (state, m) => { const S = STEPS[m.step + 1]; return S ? clamp(S.win * 0.6 + (m.lost || 0) * 0.06 + Object.values(m.race || {}).reduce((n, v) => n + v, 0) * [1, 0.95, 0.82, 0.66][m.step], 0.03, 0.95) : 0; };
export function back(state, id, how) {
  const c = state.career, m = man(c, id); if (!m || !BACKING[how] || mayBack(state, m, how)) return null;
  const B = BACKING[how]; C.chips(); (m.race ??= {})[how] = B.worth(state, m); if (how === 'name') c.days--; if (B.cost) C.fx(state, { purse: -B.cost(m) }); if (how === 'men') { C.fx(state, { love: 2, rel: { corvinus: -6 } }); }
  warm(m, { name: 9, money: 11, men: 6 }[how]);
  const n = callOf(m), S = STEPS[m.step + 1].name.toLowerCase();
  return { text: { name: c.place === 'rome' ? `You walk up and down the Forum for a whole day with your hand on ${n}’s shoulder. By the end of it, four hundred people have been told that he will be ${S}, and have decided that they had always thought so.` : `Thirty letters about ${n}. You find that you have used the word “promising” in every one of them, and go back, and change six.`, money: `It is spread about. None of it goes to anyone who could be said to have taken it. ${n} is not told how much it was; he finds out within the hour, and it does him good.`, men: `Two thousand men find that they have leave in the same week, and that they have all been missing Rome. The rest of the army discovers a sudden interest in ${n}.` }[how], chips: C.chips() };
}
const warm = (m, n) => { m.thanks = clamp(m.thanks + (n > 0 ? n * (1.25 - m.thanks / 160) : n), 0, 100); };
export const thank = (state, m, n) => { warm(m, n); };
/** The autumn vote for all of them at once. Returns what happened to each. */
export function polls(state) {
  const c = state.career, out = [];
  for (const m of men(c)) { if (!m.race) continue; const S = STEPS[m.step + 1], won = roll(state, chanceOf(state, m)); m.race = null; out.push({ id: m.id, won, office: S.name }); if (won) { m.elect = m.step + 1; m.lost = 0; warm(m, 12); C.record(state, `${m.name}, his man, is elected ${S.name.toLowerCase()}.`, 'good'); } else { m.lost = (m.lost || 0) + 1; warm(m, -6); } }
  return out;
}

// ---------- looking after them ----------
export const TEND = {
  dine: { name: 'Have him to dinner', hint: 'A day', where: 'rome', no: () => null, run: (s, m) => { warm(m, 13); if (!m.known && roll(s, 0.55)) m.known = true; return m.known ? `Somewhere after the third jug you find out what ${callOf(m)} is really like. ${NATURES[m.nature].word}. ${NATURES[m.nature].text}` : `${callOf(m)} is excellent company, and you learn nothing about him whatever. You wonder whether he noticed you trying.`; } },
  write: { name: 'Write to him', hint: 'A day', where: 'province', no: () => null, run: (s, m) => { warm(m, 9); return `Four pages, with advice in the first three and a joke in the last. ${callOf(m)} reads the joke aloud all over Rome, and does not mention the advice.`; } },
  pay: { name: 'Pay what he owes', hint: (m) => `${payOf(m)} silver`, any: true, no: (s, m) => (s.career.purse < payOf(m) ? `You need ${payOf(m)} silver.` : s.turn - (m.paid ?? -9) < 4 ? 'You did, not long ago.' : null), run: (s, m) => { m.paid = s.turn; C.fx(s, { purse: -payOf(m) }); warm(m, m.nature === 'greedy' ? 24 : m.nature === 'true' ? 6 : 14); return m.nature === 'true' ? `${callOf(m)} thanks you, and goes red, and brings back a third of it. He had not owed as much as you thought.` : `A dozen small men with small books go away happy. ${callOf(m)} says that he will never forget it. He says it very well; you have the feeling that he has said it before.`; } },
};
const payOf = (m) => 90 + 70 * m.step;
export function mayTend(state, m, how) { const c = state.career, T = TEND[how]; return !T.any && T.where !== c.place ? (T.where === 'rome' ? 'Only in Rome.' : 'You can see him any day of the week.') : !T.any && c.days < 1 ? 'There are no days left this season.' : T.no(state, m); }
export function tend(state, id, how) { const m = man(state.career, id); if (!m || !TEND[how] || mayTend(state, m, how)) return null; C.chips(); if (!TEND[how].any) state.career.days--; const text = TEND[how].run(state, m); return { text, chips: C.chips() }; }

// ---------- what they can do for him ----------
const governs = (c) => c.post && !c.post.rome && !c.split;
/** What a man in each office can be asked for. costs: how much of what he owes you it uses up. Once a season each. */
export const FAVOURS = {
  silver: { of: 'quaestor', name: 'Find some money', hint: (s) => (governs(s.career) ? '200 for your war chest' : '150 for you'), costs: 14, no: () => null,
    run: (s, m) => { if (governs(s.career)) C.fx(s, { chest: 200 }); else { C.fx(s, { purse: 150 }); if (roll(s, 0.3)) C.fx(s, { crime: ['Money that left the Treasury on foot', 1] }); } return `There was a fund for repairing a temple, and it turns out that there is no temple. ${callOf(m)} has been very thorough. He has even found out who used to be paid for sweeping it.`; } },
  books: { of: 'quaestor', name: 'Look kindly at your accounts', hint: () => 'The worst thing against you is mislaid', costs: 18, no: (s) => (s.career.crimes.length ? null : 'There is nothing against you to mislay.'),
    run: (s, m) => { const k = [...s.career.crimes].sort((a, b) => b.n - a.n)[0]; s.career.crimes = s.career.crimes.filter((x) => x !== k); return `“${k.what},” reads ${callOf(m)} aloud, and holds the page rather close to the lamp, in order to see it better. “Oh dear,” he says.`; } },
  speak: { of: 'people', name: 'Speak for you in the Forum', hint: () => 'Popularity', costs: 9, no: () => null,
    run: (s, m) => { C.fx(s, { pop: 4 + (m.gift === 'voice' ? 3 : 0), rel: { corvinus: -2 } }); return m.gift === 'voice' ? `${callOf(m)} talks about you for an hour as if you were already dead and much missed. There are people in tears who have never heard of you.` : `${callOf(m)} reads it out carefully from a tablet, and loses his place once. They cheer him for finding it.`; } },
  veto: { of: 'people', name: 'Stand in the way', hint: (s) => (s.career.scheme?.known ? 'What is being arranged against you stops' : 'Nobody can prosecute you for a year'), costs: 20, no: (s) => (s.career.scheme?.known || s.career.crimes.length ? null : 'There is nothing coming that he could stop.'),
    run: (s, m) => { const c = s.career, p = c.scheme?.known ? c.scheme : null; C.fx(s, { rel: { corvinus: -7 } }); if (p) { c.scheme = null; c.lastScheme = s.turn; return `${callOf(m)} stands up in the middle of it, and says “I forbid it”. That is all that a tribune has to say. ${CAST[p.by].call} has arranged a great deal, over several months, and sits looking at it, like a man whose cook has dropped the fish.`; } c.shield = s.turn + 4; return `Corvinus lays a charge against you before the praetor. ${callOf(m)} says “I forbid it”, and goes back to his nuts. Corvinus lays it again the next day. So does ${callOf(m)}. It goes on until the praetor asks them both to stop.`; } },
  longer: { of: 'people', name: 'A law for your command', hint: () => 'Four seasons longer, by a vote of the people. The Senate will hate it', costs: 28, no: (s) => (!governs(s.career) || s.career.post.kind === 'tribune' ? 'You have no command to lengthen.' : s.career.post.law ? 'You have had one already.' : null),
    run: (s, m) => { const c = s.career; c.post.until += 4; c.post.law = true; C.fx(s, { auct: -4, pop: 2, rel: { corvinus: -14, felix: -8 } }); C.record(s, `${m.name} carries a law that leaves him another year in his province.`); return `He takes it straight to the people, on a market day, over the heads of the whole Senate. Corvinus speaks against it from breakfast until ${callOf(m)} has him carried off the platform. You have another year.`; } },
  jury: { of: 'praetor', name: 'Choose the jurors', hint: () => 'Your trials this year begin in your favour', costs: 17, no: (s) => (s.career.jury > s.turn ? 'He is doing it already.' : null),
    run: (s, m) => { s.career.jury = s.turn + 4; return `The names of the jurors are drawn by lot, from a jar, in public. ${callOf(m)} has had a word with whoever fills the jar.`; } },
  lose: { of: 'praetor', name: 'Lose the papers', hint: () => 'Everything that is held against you goes', costs: 32, no: (s) => (s.career.crimes.length ? null : 'There is nothing against you to lose.'),
    run: (s, m) => { const n = s.career.crimes.length; s.career.crimes = []; C.leanTo(s, { true: -2 }); C.fx(s, { auct: -2 }); return `There is a small fire in the record office. It burns one shelf. ${n === 1 ? 'One bundle' : `${['', '', 'Two', 'Three', 'Four', 'Five'][n] || 'Several'} bundles`}, says ${callOf(m)} in his report, of no particular interest. Everyone in Rome admires the fire’s eye for detail.`; } },
  legions: { of: 'consul', name: 'Send you more men', hint: () => 'Two legions, raised in your name', costs: 26, no: (s) => (!governs(s.career) || !R.townsOf(s, PLAYER).length ? 'You have no command to send them to.' : room(s) === undefined ? 'You have nowhere to put them.' : null),
    run: (s, m) => { R.station(s, room(s), [R.makeUnit(s, 'legion'), R.makeUnit(s, 'legion')]); C.fx(s, { rel: { corvinus: -6, felix: -6 } }); return `The Senate asks ${callOf(m)} what the legions are for. “For Rome,” he says; and they are at your gates within the month, asking which way it is to the enemy, and which of these gentlemen is you.`; } },
  land: { of: 'consul', name: 'Land for your old soldiers', hint: () => 'The army, and the people, will remember it', costs: 24, no: (s) => (s.career.flags.menland ? 'It has been done.' : null),
    run: (s, m) => { s.career.flags.menland = true; C.fx(s, { love: 14, pop: 5, rel: { corvinus: -8 } }); C.addClient(s.career, 'vets'); return `Ten acres each, near Capua, and not a bog among them. ${callOf(m)} reads the bill himself. An old man with one arm gets up on the platform afterwards, and tries to kiss him, and misses.`; } },
};
/** A town of his with room for two more units. */
const room = (s) => { const i = s.career.post?.base; return [i, ...R.townsOf(s, PLAYER)].find((k) => s.towns[k]?.owner === PLAYER && !s.towns[k].siege && STACK_LIMIT - s.towns[k].units.length >= 2); };
export const canDo = (m) => (m.office ? Object.entries(FAVOURS).filter(([, F]) => F.of === STEPS[m.office].key).map(([k]) => k) : []);
export function mayAsk(state, m, key) { return m.asked === state.turn ? 'You have asked him for something already this season.' : m.thanks < FAVOURS[key].costs * 0.8 ? 'He does not owe you that much.' : FAVOURS[key].no(state, m); }
export function ask(state, id, key) {
  const m = man(state.career, id), F = FAVOURS[key]; if (!m || !F || !canDo(m).includes(key) || mayAsk(state, m, key)) return null;
  C.chips(); m.asked = state.turn; m.used++; warm(m, -F.costs); return { text: F.run(state, m), chips: C.chips() };
}

// ---------- what they are worth when he needs a crowd ----------
/** What they bring in among one bloc of voters when he stands himself. */
export const votes = (c, b) => men(c).reduce((n, m) => n + (m.thanks / 70) * ((GIFTS[m.gift].vote === b ? 2.5 + 1.5 * m.step : 0) + (b === 'fathers' ? 0.8 * m.step : 0)), 0);
/** How far they lean on the undecided when he speaks in the Senate. */
export const benches = (c) => men(c).reduce((n, m) => n + (m.thanks >= 30 ? 1.6 * m.step : 0), 0);

// ---------- the turning of the season ----------
const drop = (c, m) => { c.men = men(c).filter((x) => x !== m); };
/** He goes over, or goes away. to: one of the great men who gets the good of him. */
export function lose(state, id, to = null) {
  const c = state.career, m = man(c, id); if (!m) return null; drop(c, m); if (to && !c.people[to].dead) c.people[to].auct = clamp(c.people[to].auct + 2 + m.step, 0, 95); (c.lostMen ??= []).push({ name: m.name, to, turn: state.turn }); return m;
}
/** Everything that happens to them when a season begins. */
export function turn(state) {
  const c = state.career, s = C.seasonOf(state); if (c.phase === 'over' || !men(c).length) return;
  for (const m of men(c)) { m.thanks = clamp(m.thanks - NATURES[m.nature].fade * (m.office ? 1.15 : 0.85), 0, 100); if (!m.known && state.turn - m.since >= 8) m.known = true; if (m.office && state.turn >= m.until) { m.step = Math.max(m.step, m.office); m.office = 0; } }
  if (c.phase !== 'rise') { for (const m of men(c)) { m.race = null; m.elect = 0; } return; }
  if (s === 0) for (const m of men(c)) if (m.elect) { m.office = m.elect; m.step = m.elect; m.until = state.turn + 4; m.elect = 0; }
  if (s === 2) { const came = polls(state); if (came.length) c.queue.push({ id: 'men_vote', x: { came } }); }
  if (c.queue.length > 1) return;
  const cold = men(c).filter((m) => m.thanks < 16 && m.nature !== 'true' && state.turn - m.since > 5).sort((a, b) => a.thanks - b.thanks)[0];
  if (cold && roll(state, 0.4)) { const to = ['felix', 'crassipes', 'corvinus', 'naso'].filter((id) => !c.people[id].dead).sort((a, b) => c.people[a].rel - c.people[b].rel)[0] || null; c.queue.push({ id: 'men_turn', x: { m: cold.id, to } }); return; }
  const deep = men(c).find((m) => m.used >= 3 && !m.office && !m.tried); if (deep && c.place === 'rome' && roll(state, 0.35)) { deep.tried = true; c.queue.push({ id: 'men_trial', x: { m: deep.id } }); }
}
