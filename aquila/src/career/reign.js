// What a man does when nobody can stop him: the dictator's decrees, and what is said about them when he has left the room.
// c.grudge is how many people would like him dead, and how much; c.works is what he will leave behind. Pure rules.
import { PLAYER, REPUBLIC } from '../campaign/data.js';
import * as R from '../campaign/rules.js';
import * as C from './career.js';

export const hate = (state, n) => { const c = state.career; c.grudge = Math.max(0, (c.grudge || 0) + n); };
/** What is being said, as far as a man in a gold chair can hear it. */
export const MOODS = [[12, 'Quiet', 'People complain to your face. It is the best sign there is.'], [24, 'Muttering', 'Conversations end when you come in, and begin again a little too loudly.'], [36, 'Letters unsigned', 'There is something chalked on your statue every morning. It is wiped off every morning.'], [44, 'Meetings after dark', 'Somebody is having people to dinner, and is not telling anybody.'], [1e9, 'Something has been decided', 'They have all become extremely polite.']];
export const moodOf = (c) => MOODS.find(([n]) => (c.grudge || 0) < n);
/** When it comes to a head. */
export const HEAD = 44, LONG = 14;

/** Each can be done once. cost is public money, out of the treasury he now holds. work: what it leaves behind, if anything. */
export const DECREES = {
  calendar: { name: 'Mend the calendar', cost: 0, text: 'It is three months wrong. The harvest festival falls before the harvest, and the priests sell the extra days.', hint: 'Auctoritas. It will outlast everything else', work: 'A year that keeps time with the sun', no: (s, c) => c.flags.calendar,
    run: (s) => { s.career.flags.calendar = true; C.fx(s, { auct: 7 }); return 'To put it right, the year has to be four hundred and forty-five days long. Everyone’s rent is late, or early. The next one is right, and so is the one after that.'; } },
  colonies: { name: 'Settle the poor beyond the sea', cost: 600, text: 'Eighty thousand families on the corn dole, and good empty land at Carthage and Corinth, which Rome emptied.', hint: 'Popularity, and fewer mouths', work: 'Two dead cities, alive again', no: (s, c) => c.flags.colonies,
    run: (s) => { s.career.flags.colonies = true; C.fx(s, { pop: 13 }); hate(s, -4); return 'They sail from Ostia with hens. In twenty years it will be the second city of the world, and will be complaining about the immigrants.'; } },
  debts: { name: 'Settle the debts', cost: 0, text: 'Nobody has paid anybody since the war began. Half of them want it all written off, and the other half would rather die.', hint: 'A quarter comes off, for everyone. Yours too',
    run: (s) => { for (const d of s.career.debts) d.n = Math.round(d.n * 0.75); C.fx(s, { pop: 6, auct: 2, rel: { crassipes: -10 } }); hate(s, 3); return 'A quarter off, and the rest to be paid. Both sides are furious. Hermes says that this is how one knows that it was fair.'; } },
  census: { name: 'Count the people', cost: 200, text: 'Street by street, through the landlords. No one has done it for twenty-five years. The corn dole is feeding a hundred and seventy thousand people, who may or may not exist.', hint: 'The treasury saves a great deal', work: 'A list of everyone in Rome', no: null,
    run: (s) => { s.treasury[PLAYER] += 700; C.fx(s, { auct: 3, pop: -3 }); return 'A hundred and seventy thousand of them turn out to be dead, or in the country, or the same man. The corn bill is halved by the summer.'; } },
  library: { name: 'Build a library for everybody', cost: 450, text: 'Every book there is, in Greek and in Latin, with a roof over it, and the doors open. Facundus says that no one will come.', hint: 'Auctoritas', work: 'A library with its doors open',
    run: (s) => { C.fx(s, { auct: 6, rel: { facundus: 12 } }); hate(s, -2); return 'On the first morning, there is a queue. It is mostly people coming in out of the rain. By the third week one of them has got as far as Book Two.'; } },
  harbour: { name: 'Dig a harbour at Ostia', cost: 800, text: 'The corn ships lie out in the open sea and pray. Sabinus, or someone like him, has a drawing.', hint: 'Popularity, and bread in the winter', work: 'A harbour, where there was a beach',
    run: (s) => { C.fx(s, { pop: 9, auct: 4 }); hate(s, -3); return 'It takes eleven thousand men, and the foreman resigns twice. The first ship that comes in under the light is full of chickpeas. People cry anyway.'; } },
  forgive: { name: 'Bring the exiles home', cost: 0, text: 'There are three hundred of them, in Rhodes and Marseille and other places where the food is good. They have been writing.', hint: 'Fewer enemies, and all of them nearer', no: (s, c) => (c.flags.blood || 0) >= 3,
    run: (s) => { s.career.flags.mercy = (s.career.flags.mercy || 0) + 1; C.leanTo(s, { mercy: 2 }); C.fx(s, { auct: 3, rel: { drusus: 10, claudia: 10, facundus: 10 } }); hate(s, -9); return 'You meet the first ship yourself. A man you had thought was dead comes down the plank, and neither of you can think of anything to say about it. You ask if he had a good crossing.'; } },
  trousers: { name: 'Fill the Senate with your own men', cost: 0, text: 'Three hundred new senators: centurions, bankers, and some Gauls. They are loyal, able, and have never once been asked to dinner.', hint: 'The army’s love. The old families will not forgive it',
    run: (s) => { C.fx(s, { auct: -6, love: 9 }); hate(s, 9); return 'There is a notice up in the Forum: “It would be a kindness if nobody were to show a new senator the way to the Senate House.”'; } },
  month: { name: 'Have a month named after you', cost: 0, text: 'It was the Senate’s idea. They have a great many ideas like that now. There is one about a temple.', hint: 'Popularity. It is only a month', work: 'A month of the year with your name on it',
    run: (s) => { C.fx(s, { pop: 5, auct: -2 }); hate(s, 6); return `So it is ${s.career.me.family.replace(/us$/, 'o')}’s month: a hot one, with thirty-one days in it. You notice that they took the extra day out of February.`; } },
  kings: { name: 'Put your statue on the Capitol', cost: 100, text: 'There are seven kings up there, in bronze, and Brutus, who drove out the last of them, with his sword drawn. There is a space.', hint: 'The army’s love and popularity. Think about where the space is',
    run: (s) => { C.fx(s, { pop: 4, love: 6, auct: -4 }); hate(s, 9); return 'The sculptor asks which way you would like to face. From where you are standing, you can see Brutus’s sword very well.'; } },
  votes: { name: 'Give half the elections back', cost: 0, text: 'You name the consuls. Let the people choose the rest, and see if they still remember how.', hint: 'The old families breathe out. You will be argued with', work: 'Elections, or half of them',
    run: (s) => { C.fx(s, { auct: 7, pop: 3, love: -4 }); hate(s, -10); return 'There are eleven candidates and four riots. You watch from the steps. You had forgotten how much you used to enjoy it.'; } },
};
/** Why he cannot do it now, or null. */
export function mayDecree(state, id) {
  const c = state.career, D = DECREES[id]; if (c.phase !== 'dictator') return 'You are not dictator.'; if (c.decreed?.[id] || D.no?.(state, c)) return 'Done.';
  return c.days < 1 ? 'There are no days left this season.' : D.cost > state.treasury[PLAYER] ? `The treasury has ${Math.round(state.treasury[PLAYER])}, and it needs ${D.cost}.` : null;
}
/** Says that it shall be so. Returns { text, chips }. */
export function decree(state, id) {
  if (mayDecree(state, id)) return null; const c = state.career, D = DECREES[id]; C.chips(); c.days--; if (D.cost) C.fx(state, { chest: -D.cost });
  (c.decreed ||= {})[id] = state.turn; if (D.work) (c.works ||= []).push(D.work); const text = D.run(state); C.record(state, `${{ calendar: 'Reforms the calendar', colonies: 'Founds Carthage and Corinth again, and sends the poor there', debts: 'Takes a quarter off every debt', census: 'Has the people of Rome counted', library: 'Opens a public library', harbour: 'Digs a harbour at Ostia', forgive: 'Brings the exiles home', trousers: 'Puts three hundred of his own men in the Senate', month: 'Has a month named after him', kings: 'Sets up his statue among the kings', votes: 'Gives half the elections back to the people' }[id]}.`, ['trousers', 'kings'].includes(id) ? 'bad' : 'good');
  return { text, chips: C.chips() };
}
/** He asks somebody who would know. It costs a day, and either money or a friend who hears things. Returns { text, chips }. */
export const mayListen = (state) => { const c = state.career; return c.days < 1 ? 'There are no days left this season.' : !C.has(c, 'chelidon') && c.purse < 150 ? 'You need 150 silver, to ask the sort of man who knows.' : null; };
export function listen(state) {
  if (mayListen(state)) return null; const c = state.career; C.chips(); c.days--; const own = C.has(c, 'chelidon'); if (!own) C.fx(state, { purse: -150 }); const g = Math.round(c.grudge || 0), n = Math.max(0, Math.round((g - 8) * 0.6));
  const known = own || R.rand(state) < 0.6; hate(state, known ? -5 : -1);
  const text = !known ? 'The man takes your silver, and tells you that everybody loves you. You could have had that from the Senate for nothing.' : n < 4 ? `${own ? 'Chelidon has been round all the kitchens.' : 'The man knows a cook, and the cook knows everyone.'} Two old men wish you were dead, and have wished it of every consul since they were boys.`
    : `${own ? 'Chelidon does not sit down.' : 'The man speaks very low.'} “${n > 20 ? `Nearer ${n} than twenty` : `Perhaps ${n}`} of them,” ${own ? 'she' : 'he'} says. “Not all of them know about the others.” One of the names is of somebody who thanked you, last week, with tears in his eyes. By the evening he has been made governor of somewhere a long way off, and is thanking you again.`;
  return { text, chips: C.chips() };
}
/** Once a season, while he reigns: they get used to him, or they do not. */
export function reigning(state) {
  const c = state.career; if (c.phase !== 'dictator') return; const f = c.flags, on = state.turn - c.from;
  hate(state, 2 + (f.king ? 3 : 0) + (c.pop < 30 ? 1 : 0) + (on > 8 ? 1 : 0)); if (!f.crowned || c.seen.warnings >= c.from || c.queue.length) return;
  if (c.grudge >= HEAD || (on >= LONG && c.grudge >= 26)) c.queue.push({ id: 'warnings' }); else if (on >= LONG) c.queue.push({ id: 'settled' });
}
/** Would he live through that morning? */
export const safe = (c) => (c.flags.guarded ? (c.grudge || 0) < 62 : (c.grudge || 0) < (c.rooms.guard ? 32 : 24));

/** The state goes back to being a republic, or to calling itself one; everything he held is Rome's again, and Rome keeps his wars. */
export function giveBack(state) {
  const c = state.career, had = R.townsOf(state, PLAYER).length;
  for (const u of R.unitsOfFaction(state, PLAYER)) delete u.gen;
  if (!state.alive[REPUBLIC]) { for (const f of [1, 3, 4]) { state.rel[REPUBLIC][f] = state.rel[f][REPUBLIC] = state.rel[PLAYER][f]; state.truce[REPUBLIC][f] = state.truce[f][REPUBLIC] = 0; } state.alive[REPUBLIC] = true; }
  R.handOver(state, PLAYER, REPUBLIC); for (const f of [1, 3, 4]) state.rel[PLAYER][f] = state.rel[f][PLAYER] = state.rel[REPUBLIC][f];
  state.rel[PLAYER][REPUBLIC] = state.rel[REPUBLIC][PLAYER] = 'ally'; state.truce[PLAYER][REPUBLIC] = state.truce[REPUBLIC][PLAYER] = 0; state.standing[PLAYER][REPUBLIC] = state.standing[REPUBLIC][PLAYER] = 60;
  state.treasury[REPUBLIC] = Math.max(900, state.treasury[REPUBLIC] + state.treasury[PLAYER]); state.treasury[PLAYER] = 0; state.treaties = (state.treaties || []).filter((x) => x.a !== PLAYER && x.b !== PLAYER); c.post = null; return had;
}
