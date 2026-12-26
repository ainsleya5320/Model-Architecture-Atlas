// The floor of the Senate: a law is proposed, he takes a side or stays away, and three hundred men make up their minds while he talks.
// Pure rules. A debate D is kept only while it lasts: { id, side: 1 for the law or -1 against, lean: { group: + for the law }, round, used, ... }.
import { benches } from './men.js';
import * as R from '../campaign/rules.js';
import { CAST } from './people.js';
import * as C from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Who sits where. A group listens to its head, if he is alive to be listened to. */
export const SIDES = {
  old: { name: 'The old families', head: 'corvinus', seats: 82 },
  money: { name: 'Friends of Crassipes', head: 'crassipes', seats: 52 },
  war: { name: 'Felix and the soldiers', head: 'felix', seats: 46 },
  law: { name: 'The lawyers', head: 'facundus', seats: 38 },
  street: { name: 'The tribunes’ bench', head: 'naso', seats: 20 },
  back: { name: 'The men at the back', head: null, seats: 62 },
};
export const HOUSE = Object.values(SIDES).reduce((n, g) => n + g.seats, 0), MOST = Math.floor(HOUSE / 2) + 1, ROUNDS = 3;

/** What one can appeal to, and who likes to hear it. */
export const PLEAS = {
  elders: { name: 'Our ancestors', hint: 'What would the men on these pedestals have said?', likes: { old: 1, law: 0.25, back: 0.3, war: 0.1, money: -0.2, street: -0.6 },
    lines: ['You speak of the men whose wax faces hang in every hall in this room. You do not say what they would have thought. You let the room be afraid of it.', 'You name nine consuls in order, and what each of them ate. Several of their great-grandsons sit up straighter.'] },
  law: { name: 'The law as it stands', hint: 'Dry, exact, and very hard to shout down.', likes: { law: 1, old: 0.45, back: 0.2, money: 0, war: -0.35, street: -0.35 },
    lines: ['You read the old statute aloud, slowly, and stop at the one word everyone has been stepping over.', 'There are four points. You make three of them, and leave the fourth lying there for a lawyer to pick up. A lawyer picks it up.'] },
  silver: { name: 'What it will cost', hint: 'A great many senators can count.', likes: { money: 1, back: 0.6, law: 0.1, war: -0.2, street: -0.2, old: -0.35 },
    lines: ['You have brought a slate. There is a small stir on the benches as men who pretend not to be in trade lean forward to read it.', 'You say a number. You say it again, with a pause in the middle. Crassipes’s lips are moving.'] },
  crowd: { name: 'The people outside', hint: 'You can hear them from here.', likes: { street: 1, war: 0.4, back: 0.15, law: -0.1, money: -0.35, old: -0.8 },
    lines: ['You ask for the doors to be left open. For a while you do not say anything, and they listen to who is out there.', 'You tell them what a loaf costs. It turns out that eleven men in the room know, and that they are ashamed of it.'] },
  eagles: { name: 'The men on the frontier', hint: 'Some of the room has scars. The rest wishes it had.', likes: { war: 1, back: 0.4, street: 0.2, old: 0.25, law: -0.2, money: -0.4 },
    lines: ['You tell them about one man, and use his name. You do not raise your voice, because he never did.', 'You say what the snow was like. Rufinus, who has not been listening, starts to.'] },
  fear: { name: 'What happens next', hint: 'Fear is quick, and it does not last.', likes: { back: 1, money: 0.45, old: 0.3, war: 0.1, street: -0.3, law: -0.65 },
    lines: ['“I hope that I am wrong,” you say, and describe it, street by street.', 'You ask them to remember the last time. Nobody has to be told which time.'] },
};
/** What each of them gets up to say when he is against you, and what he leans on. */
const ANSWERS = {
  corvinus: [['elders', 'Corvinus rises like a door being shut. “My great-grandfather was asked this question,” he says, “by a better man, and said no.”'], ['law', '“It is not lawful,” says Corvinus. “I should like that to be the end of it. I see that it is not, and I am sorry for us all.”'], ['fear', '“I shall say what everyone is thinking,” says Corvinus, who never knows what anyone is thinking. “This is how it begins.”']],
  crassipes: [['silver', 'Crassipes does not get up. “Who is paying?” he says pleasantly, and looks along the benches until several people remember that they owe him money.'], ['fear', '“I am only a man of business,” says Crassipes, and there is laughter, and he waits for it to stop. “If this goes wrong, I shall be quite all right.”'], ['silver', '“I have had it priced,” says Crassipes. A slave starts handing round copies.']],
  felix: [['eagles', 'Felix throws back his cloak. “I have eleven thousand men who would like to know what we are talking about,” he says. “So would I.”'], ['crowd', '“They cheered me on the way in,” says Felix. “I did not ask them to. I only mention which way they were facing.”'], ['eagles', '“Has he ever been cold?” says Felix, not to you, but about you. He knows quite well that you have.']],
  facundus: [['law', 'Facundus rises, and one can hear men settling in. He takes your last sentence apart like a clock, and hands you back the pieces with a bow.'], ['elders', '“O the times,” says Facundus. “O the manners.” He has been waiting all year to use it.'], ['law', '“My friend is always moving,” says Facundus warmly. “I only wish that he had, on this occasion, been moved to read it.”']],
  naso: [['crowd', '“Shall I ask them?” says Naso, with his thumb over his shoulder at the doors. The noise outside gets louder, exactly as if someone had arranged it.'], ['crowd', 'Naso climbs on to his bench, which is not allowed. “He has a very nice toga,” he says. “Ask him who washes it.”'], ['fear', '“I would never threaten the Senate,” says Naso, sincerely, to a very quiet room.']],
};

/** The laws. mind: how each group starts (-1 against to 1 for). pro / con: what tells on either side, in his own words. done(state, passed, side) is what comes of it. */
export const LAWS = {
  grain: { name: 'Cheap grain', by: 'naso', w: 5, when: () => true, text: 'Naso moves that every citizen in Rome shall have his bread at half the price, for ever, at the Treasury’s expense. He has not brought any figures. He has brought eleven hundred people, who are waiting outside.',
    mind: { old: -0.75, money: -0.05, war: 0.65, law: 0.05, street: 1, back: 0.55 },
    pro: { crowd: '“There is a woman out there,” you say, “with three children, who has walked from the river gate to hear what we think she is worth.”', fear: '“You will feed them,” you say, “or you will explain to them. I would sooner feed them.”' },
    con: { silver: '“A fifth of all the revenue there is,” you say, “every year, until the city falls down. I have it here to the last sack.”', elders: '“Our grandfathers gave the people land,” you say. “It was thought to be an insult to give them lunch.”' },
    done: (s, yes, side) => { if (yes) { s.career.flags.grain = true; C.fx(s, { pop: side > 0 ? 9 : side < 0 ? -6 : 0 }); return 'The people have their bread. It will be spoken of as an ancient right by about Thursday.'; } C.fx(s, { pop: side > 0 ? 3 : side < 0 ? -5 : 0, auct: side < 0 ? 2 : 0 }); return 'There is a sound from outside when they are told. It is not a loud one.'; } },
  command: { name: 'A command for Felix', by: 'felix', w: 5, when: (s, c) => !c.people.felix.dead, text: 'Pirates have taken two praetors, with their robes and their axes. A tribune proposes that one man be given every ship Rome has, and the whole sea, and every coast for fifty miles inland, for three years. He does not say which man. Felix is looking at the ceiling.',
    mind: { old: -1, money: -0.35, war: 1, law: 0.25, street: 0.7, back: 0.25 },
    pro: { eagles: '“You may have a committee,” you say, “or you may have the sea.”', silver: '“The corn ships have not come,” you say. “I ask the men who own shares in them to look at each other.”' },
    con: { elders: '“We drove out kings,” you say, “and it took us some trouble. I do not remember that we asked for them back with ships.”', fear: '“Suppose that he does it,” you say. “Suppose that he does it well. Who here is going to ask him to give it back?”' },
    done: (s, yes, side) => { const p = s.career.people.felix; if (yes) { p.auct = clamp(p.auct + 8, 0, 95); p.pop = clamp(p.pop + 8, 0, 95); C.fx(s, { rel: { felix: side > 0 ? 16 : side < 0 ? -10 : 0 } }); return 'He clears the sea in forty days. It is infuriating. He is greater than any private man has ever been, and he knows who voted for it.'; } C.fx(s, { rel: { felix: side < 0 ? -22 : side > 0 ? 10 : 0 } }); return 'Felix walks out through the middle of the floor, slowly, so that everybody has time to be sorry.'; } },
  land: { name: 'Land for the old soldiers', by: 'felix', w: 4, when: (s, c) => c.rec.won >= 3, text: 'They were promised it when they enlisted. That was nineteen years ago. Some of them have come to Rome to ask, and are sitting along the wall of the Senate House in the sun, not saying anything, with their boots off.',
    mind: { old: -0.8, money: -0.55, war: 1, law: -0.1, street: 0.6, back: 0.05 },
    pro: { eagles: '“I can tell you their names,” you say. “I will start on the left, and stop when you vote.”', elders: '“Our fathers gave them their word,” you say. “I had thought we were rather particular about our fathers.”' },
    con: { silver: '“There is no land,” you say. “There is only land belonging to somebody. I invite the somebodies to stand up.”', law: '“The promise was made by a general,” you say, “and generals may not make them. That is the whole of the law, and I am sorry for it.”' },
    done: (s, yes, side) => { if (yes) { C.fx(s, { love: side > 0 ? 14 : 0, pop: side > 0 ? 4 : 0 }); if (side > 0) C.addClient(s.career, 'vets'); return 'They put their boots on. One of them goes along the wall and picks up what the others have dropped, so as to leave it tidy.'; } C.fx(s, { love: side < 0 ? -14 : side > 0 ? 8 : 0 }); return 'They put their boots on, and go away. They do not say anything then, either. The army hears of it by the end of the month.'; } },
  taxes: { name: 'The Asian contracts', by: 'crassipes', w: 5, when: (s, c) => !c.people.crassipes.dead, text: 'The company that bought the right to tax Asia has bid too much, and finds that Asia has not got it. They would like a third of their money back. Crassipes speaks for them out of pure public spirit, and has a share in it no larger than your house.',
    mind: { old: -0.85, money: 1, war: 0.1, law: 0.35, street: -0.3, back: 0.3 },
    pro: { silver: '“If they break,” you say, “everyone who lent to them breaks, and I see a number of you have just worked out who lent to them.”', fear: '“It is a scandal,” you say. “It is also Tuesday. By Friday it will be a panic.”' },
    con: { law: '“They signed it,” you say. “I have it here. It has their names on it, and nobody was holding their arms.”', elders: '“When a man in our grandfathers’ time made a bad bargain,” you say, “he had the decency to be poor.”' },
    done: (s, yes, side) => { if (yes) { C.fx(s, { purse: side > 0 ? 450 : 0, rel: { crassipes: side > 0 ? 12 : side < 0 ? -10 : 0 } }); return `The company is saved. ${side > 0 ? 'A small heavy box is delivered to your house by a man who does not know anything about it.' : 'Asia, which was not consulted, is asked to try harder.'}`; } C.fx(s, { rel: { crassipes: side < 0 ? -16 : side > 0 ? 6 : 0 }, auct: side < 0 ? 2 : 0 }); return 'Two banks shut by the end of the week. Crassipes, who had moved his money, buys them both.'; } },
  king: { name: 'The king’s heavy boxes', by: 'crassipes', w: 3, when: (s, c) => c.rank >= 3, text: 'A king from the East has been thrown out by his own daughters, and would like an army to go home with. He has taken a house on the Alban hill, and has been sending round dates. The dates are in boxes that need two men to lift.',
    mind: { old: -0.7, money: 0.5, war: 0.35, law: -0.45, street: -0.3, back: 0.15 },
    pro: { silver: '“He will pay,” you say. “In my experience it is the kings with thrones who do not.”', eagles: '“Four legions and one summer,” you say. “Some of us could do it on the way to somewhere else.”' },
    con: { crowd: '“I have had a box,” you say. “I imagine we all have. I brought mine with me, and I should like us to open them together.”', elders: '“They used to come here to be judged,” you say. “When did they start coming to shop?”' },
    done: (s, yes, side) => { if (yes) { if (side > 0) C.fx(s, { purse: 600, crime: ['Taking a foreign king’s money', 2] }); return `He goes home behind Roman shields, and has the daughters’ friends killed on the first afternoon. ${side > 0 ? 'Your dates are excellent.' : 'He sends no more dates.'}`; } C.fx(s, { auct: side < 0 ? 3 : 0 }); return 'He moves to Ephesus and lives in a temple. The daughters send the Senate a very civil letter, and no boxes.'; } },
  allies: { name: 'The vote for the Italians', by: 'facundus', w: 4, when: () => true, text: 'They have fought in every war Rome has had, on the same rations, and half of them speak better Latin than Naso does. A law would make them citizens. The gallery is full of men in country boots who have come a long way to be polite.',
    mind: { old: -0.6, money: 0.35, war: 0.45, law: 0.6, street: 0, back: 0.05 },
    pro: { eagles: '“When you count our dead,” you say, “you count them as Romans. I ask only that we should start a little sooner.”', law: '“They pay the tax, they serve the term, and they are hanged by the statute,” you say. “I am asking which part of a citizen is missing.”' },
    con: { elders: '“Our fathers gave it to one man at a time,” you say, “and had a look at him first.” It is not your best hour, but it is effective.', fear: '“Four hundred thousand new voters,” you say. “I hope that somebody here knows what they want. I hope that it is you.”' },
    done: (s, yes, side) => { if (yes) { s.career.flags.allies = side; C.fx(s, { pop: side > 0 ? 5 : 0, auct: side > 0 ? 2 : 0 }); if (side > 0) C.addClient(s.career, 'town'); return `The men in country boots do not cheer. They look at each other, and one of them takes off his hat, as if he had just come indoors.${side > 0 ? ' They will remember it at every election you ever stand in.' : ''}`; } if (side < 0) s.career.flags.allies = -1; C.fx(s, { pop: side < 0 ? 3 : 0 }); return 'They file out politely. There were wars over this once, and some of the older men are looking at the boots.'; } },
  dinners: { name: 'A law against dinners', by: 'corvinus', w: 3, when: (s, c) => !c.people.corvinus.dead, text: 'Corvinus has noticed that people are enjoying themselves. He proposes that no citizen shall spend more than a hundred on a meal, or serve any bird not raised for the purpose, or have more than five to dinner. He himself had a turnip.',
    mind: { old: 0.7, money: -0.85, war: -0.4, law: 0.1, street: 0.1, back: -0.25 },
    pro: { elders: '“They conquered Carthage on porridge,” you say, as gravely as you can manage.', crowd: '“There is a man in this room,” you say, “who fed peacocks to his eels.” Everyone looks at the same man.' },
    con: { silver: '“Four hundred cooks,” you say, “nine hundred fishermen, and one very worried breeder of dormice.”', law: '“I look forward to the prosecution,” you say. “I should like to be there when the oyster gives evidence.”' },
    done: (s, yes, side) => { if (yes) { C.fx(s, { auct: side > 0 ? 3 : 0, rel: { claudia: side > 0 ? -10 : 4 } }); return 'It is law. There is a great deal of fish served that winter in the shape of other things.'; } C.fx(s, { pop: side < 0 ? 4 : 0, rel: { claudia: side < 0 ? 10 : 0 } }); return 'Corvinus goes home on foot, in the rain, visibly refreshed. He has nine more of these.'; } },
  bribes: { name: 'A law against buying votes', by: 'corvinus', w: 3, when: (s, c) => c.rank >= 2 && !c.flags.nobribes, text: 'Ten years’ exile for anyone who buys an election. Corvinus proposes it, looking round at three hundred men who got here somehow. It is very quiet. One or two people are seen to do sums on their fingers.',
    mind: { old: 0.55, money: -0.95, war: -0.3, law: 0.55, street: -0.7, back: -0.2 },
    pro: { law: '“It has been against the law for eighty years,” you say. “I propose that it should also be forbidden.”', silver: '“Consider what we are all spending,” you say, “to end up in the same order.” This has honestly not occurred to them.' },
    con: { crowd: '“It is the only money they ever have from us,” you say. There is a gasp, and then, from the back, somebody laughing in spite of himself.', fear: '“By all means,” you say. “And we will begin with this year’s consuls, and work backwards.”' },
    done: (s, yes, side) => { if (yes) { s.career.flags.nobribes = true; C.fx(s, { auct: side > 0 ? 4 : 0 }); return 'It passes. The price of a vote goes up by a third, to cover the risk.'; } C.fx(s, { auct: side < 0 ? -2 : 0 }); return 'It fails by a comfortable margin. The margin is, on the whole, more comfortable than it was this morning.'; } },
  prisoners: { name: 'What to do with the five', by: 'facundus', w: 12, when: (s, c) => c.seen.plot !== undefined && s.turn - c.seen.plot >= 3, text: 'Five more of the conspirators have been taken, on the road north, with letters on them. They are senators. One of them is your second cousin. It is moved that they be put to death tonight, without a trial, because there is no time, and because everybody is frightened.',
    mind: { old: 0.75, money: -0.1, war: -0.3, law: 0.15, street: -0.9, back: 0.15 },
    pro: { fear: '“You will be asked,” you say, “by whoever is left, why you waited.”', elders: '“Brutus killed his own sons,” you say, “and we put up a statue.”' },
    con: { law: '“Every wickedness that ever became a custom,” you say, “was done for the first time to somebody who deserved it.”', elders: '“Our ancestors made it a crime to kill a Roman without a trial,” you say. “I suppose that they had met some.”' },
    done: (s, yes, side) => { s.career.mark && C.leanTo(s, side > 0 ? { mercy: -2 } : side < 0 ? { mercy: 2 } : {}); if (yes) { C.fx(s, { auct: side > 0 ? 3 : 0, pop: side < 0 ? 4 : side > 0 ? -3 : 0 }); return 'It is done before midnight, in the old prison, by lamplight. The consul comes out to the crowd, and says only, “They have lived.”'; } C.fx(s, { pop: side < 0 ? 6 : 0, auct: side < 0 ? 3 : 0 }); return 'They are sent to five towns, under guard, to be ashamed. Three of them are still alive years afterwards, and one of them sends you honey.'; } },
  // ---------- laws of his own, which only a consul may bring (see `law` in scenes.js) ----------
  veterans: { own: true, name: 'Land for your veterans', short: 'Land for your old soldiers', hint: 'The army’s love', text: 'You bring it in yourself. The men who marched with you are to have the public land in Campania: ten acres each, and nobody may buy it from them for twenty years. It is the best land in Italy. A number of the people listening to you are, quietly, already using it.',
    mind: { old: -0.8, money: -0.25, war: 1, law: 0.05, street: 0.65, back: 0.15 },
    pro: { eagles: '“They did not ask what it was worth, when we needed a hill,” you say.', law: '“It is public land,” you say. “I have the survey here. I should be glad if those who have been farming it by mistake would stand up, so that they can be thanked.”' }, con: {},
    pass: (s) => { C.fx(s, { love: 20, pop: 6, rel: { corvinus: -10, felix: 15 } }); return 'There are men at the back of the crowd, very brown, with their caps in their hands. They had not dared to come any further forward. One of them asks a clerk whether it is allowed to have pigs.'; } },
  longer: { own: true, name: 'Two more years for the proconsul', short: 'Two more years in your province', hint: 'Your next command lasts eight seasons longer', text: 'The province that is to be yours needs a man who knows it, and that takes time. Your law gives its governor two years more than any governor has had before. You bring it in without mentioning who that will be. There is some laughter, and not all of it is friendly.',
    mind: { old: -1, money: 0, war: 0.7, law: -0.45, street: 0.3, back: 0 },
    pro: { eagles: '“It takes a year to learn the roads,” you say, “and we bring them home in a year. I have written the letters to the widows. I should like to write fewer.”', silver: '“A long war is dear,” you say. “Three short ones in the same place are dearer.”' }, con: {},
    pass: (s) => { C.fx(s, { auct: -2, rel: { corvinus: -14 } }); return '“You are putting a king in the citadel with your own votes!” shouts Corvinus. You have him taken to prison for it. The entire Senate gets up and walks there with him, and you have to let him out again.'; } },
  italians: { own: true, name: 'All Italy to be Rome', short: 'Citizenship for the Italians', hint: 'Half Italy would open its gates to you', text: 'From the Alps to the straits, every free man born is to be a citizen, with a vote, and a tribe to cast it in. You had thought of doing it by stages. Then you looked at the map, and got tired of the stages.',
    mind: { old: -0.7, money: 0.3, war: 0.4, law: 0.45, street: -0.1, back: 0 },
    pro: { law: '“We tax them by one book and hang them by another,” you say. “I should like there to be one book.”', eagles: '“There is a stone at Cannae,” you say. “It does not say which of them were citizens.”' }, con: {},
    pass: (s) => { C.fx(s, { pop: 6, rel: { claudia: 6 } }); C.addClient(s.career, 'town'); C.addClient(s.career, 'vets'); return 'It should have been done a hundred years ago. Everyone says so, now. In the hill towns they are naming children after you, including some of the girls.'; } },
  debts: { own: true, name: 'A third off every debt', short: 'A third off every debt', hint: 'Including your own', text: 'Nobody is lending, nobody is paying, and there are bailiffs on every stair in the Subura. You propose that every debt in Rome be cut by a third, tonight. Crassipes has put his cup down.',
    mind: { old: -0.35, money: -0.9, war: 0.4, law: -0.15, street: 1, back: 0.45 },
    pro: { crowd: '“Go and stand in the Street of the Potters,” you say, “and count the doors that are nailed up. I got to forty.”', fear: '“You will lose a third,” you tell them. “I ask you to consider what the last people lost, who would not lose a third.”' }, con: {},
    pass: (s) => { for (const d of s.career.debts) d.n = Math.round(d.n * 0.67); C.fx(s, { pop: 13, rel: { crassipes: -25, naso: 12 } }); return 'In the Subura they dance. In the Street of the Bankers they sit down, one after another, on the kerb.'; } },
  accounts: { own: true, name: 'The governors’ accounts', short: 'Governors to publish their accounts', hint: 'Auctoritas, and friends in every province', text: 'Any man who governs a province is to leave two copies of his accounts there, and bring a third to Rome, and they had better all be the same. There are a hundred and one clauses. It is so plainly just that nobody can think of a way to say that he is against it, and three hundred men are sitting there trying.',
    mind: { old: 0.2, money: -0.9, war: -0.45, law: 0.75, street: 0.3, back: -0.25 },
    pro: { law: '“I should like to see the man who stands up to vote against sums,” you say, and wait, and look along the rows.', elders: '“Our grandfathers came home from a province poorer than they went,” you say. “They were rather vain about it.”' }, con: {},
    pass: (s) => { C.fx(s, { auct: 8, rel: { corvinus: 16, crassipes: -10 } }); C.addClient(s.career, 'sicily'); return 'Corvinus votes for it. It is said to be the only law of yours that he ever obeyed. He never once brings himself to say whose it was.'; } },
  gazette: { own: true, name: 'The daily record', short: 'Publish what the Senate says', hint: 'Popularity, a little more of it every year', text: 'What is said in this room is to be written down as it is said, copied out fair, and hung up in the Forum on a white board each morning, where anyone can read it. It is a very small law. The room has gone quite cold.',
    mind: { old: -0.65, money: -0.25, war: 0.3, law: 0.45, street: 0.95, back: 0.05 },
    pro: { crowd: '“They are paying for the roof,” you say. “They might like to know what goes on under it.”', law: '“I am sure that nobody here has ever said a thing he would not be glad to read,” you say. There is a very long pause.' }, con: {},
    pass: (s) => { C.fx(s, { pop: 8, rel: { facundus: 9, corvinus: -6 } }); return 'It is read aloud on the first morning to nine hundred people. By the second week there are also births, a two-headed calf, and the results from the racetrack. Facundus has asked if he may correct the proofs.'; } },
};
/** The laws a consul may bring in himself, that he has not yet. */
export const OWN = Object.keys(LAWS).filter((id) => LAWS[id].own);
for (const id of OWN) LAWS[id].done = (s, yes) => { const c = s.career; if (yes) { c.flags[id] = true; c.flags.law = true; return LAWS[id].pass(s); } if (!c.queue.some((q) => q.id === 'overheads')) c.queue.unshift({ id: 'overheads', x: { law: id } }); return 'They file back to their places without looking at you. Somebody is whistling. It is a law that would have done some good, and you wrote it yourself, and you find that you have crumpled it up.'; };

const heads = (c, g) => { const h = SIDES[g].head; return h && !c.people[h].dead ? h : null; };
const share = (lean) => 1 / (1 + Math.exp(-lean / 16));
/** How the house would divide this minute: { yes, no, by: { group: votes for } }. */
export function tally(D) { const by = {}; let yes = 0; for (const g in SIDES) { by[g] = Math.round(SIDES[g].seats * share(D.lean[g])); yes += by[g]; } return { yes, no: HOUSE - yes, by }; }
/** A law he might be asked about now, or null. Only senators are asked. */
export function nextLaw(state) {
  const c = state.career, F = (c.floor ||= { last: -9, won: 0, lost: 0, done: {} });
  if (c.place !== 'rome' || c.phase !== 'rise' || c.rank < 2 || c.flags.exile || state.turn - F.last < 3 || R.rand(state) > 0.6) return null;
  const open = Object.entries(LAWS).filter(([id, L]) => !L.own && F.done[id] === undefined && L.when(state, c)); if (!open.length) return null;
  let n = R.rand(state) * open.reduce((a, [, L]) => a + L.w, 0); for (const [id, L] of open) if ((n -= L.w) <= 0) return id; return open[0][0];
}
export function rise(state, id, side) {
  const c = state.career, L = LAWS[id], lean = {}, known = Math.max(-1, Math.min(1, (c.auct - 35) / 45));
  for (const g in SIDES) { const h = heads(c, g); lean[g] = L.mind[g] * (h || g === 'back' ? 36 : 22) + side * ((h ? c.people[h].rel * 0.2 : 0) + known * (g === 'back' ? 12 : 5)) + (L.own ? 13 : 0) + (R.rand(state) * 8 - 4); } // (a consul who brings in a law presides over the debate about it)
  if (side) lean.back += side * benches(c); // (his own men sit at the back, and bring their friends)
  if (side && c.named?.true === 1) for (const g of ['old', 'law']) lean[g] += side * 6; // (a man known for his word)
  return { id, side, lean, round: 0, used: [], asked: false, last: null };
}
/** Who is against him, hardest first: the ones who will answer. */
export const against = (c, D) => Object.keys(SIDES).filter((g) => heads(c, g) && D.lean[g] * D.side < 0).sort((a, b) => D.side * (D.lean[a] - D.lean[b])).map((g) => SIDES[g].head);
const shift = (D, plea, power) => { const moved = {}; for (const g in SIDES) { const d = PLEAS[plea].likes[g] * power; D.lean[g] = clamp(D.lean[g] + d, -80, 80); moved[g] = d * D.side; } return moved; };
/** One exchange: he makes his plea, and somebody answers. */
export function speak(state, D, plea) {
  const c = state.career, L = LAWS[D.id], own = (D.side > 0 ? L.pro : L.con)[plea], again = D.used.includes(plea), before = tally(D);
  const luck = R.rand(state), power = (5 + 2.8 * C.tongue(c) + luck * 9) * (own ? 1.45 : 1) * (again ? 0.35 : 1);
  const moved = shift(D, plea, power * D.side), said = again ? 'You have said this already. You say it better. They have still heard it.' : own || PLEAS[plea].lines[D.used.length % 2]; D.used.push(plea); D.round++;
  let answer = null; const foes = against(c, D), who = foes.find((h) => h !== D.lastFoe) || foes[0];
  if (who) { const list = ANSWERS[who], [p, text] = list[(D.answers = (D.answers || 0) + 1) % list.length]; const back = shift(D, p, -D.side * (19 + R.rand(state) * 9 + c.people[who].auct * 0.06)); answer = { who, plea: p, text, moved: back }; D.lastFoe = who; }
  return { said, own: !!own, again, moved, answer, before, after: tally(D) };
}
/** He looks along the bench at a friend, and the friend gets up. Once, and it is remembered on both sides. */
export const mayAsk = (c, D) => (D.asked ? [] : Object.keys(SIDES).filter((g) => heads(c, g) && c.people[SIDES[g].head].rel >= 20 && D.lean[g] * D.side < 45).map((g) => SIDES[g].head));
export function ask(state, D, who) {
  const c = state.career, g = Object.keys(SIDES).find((k) => SIDES[k].head === who); D.asked = true; D.lean[g] = clamp(D.lean[g] + D.side * 45, -80, 80); D.lean.back += D.side * 6; C.fx(state, { rel: { [who]: -12 } });
  return { corvinus: 'You look at Corvinus. It costs him something, and he makes sure that you see how much; and then he gets up, and for once in his life he says, “I have changed my mind.”', crassipes: 'Crassipes catches your eye, and sighs, and closes his little book. Fifty men who have been watching him all afternoon discover what they think.', felix: '“Oh, very well,” says Felix, and stands up, and grins; and half the bench stands up with him out of habit.', facundus: '“I had not intended to speak,” says Facundus, who has it written out. It is forty minutes, and it is wonderful.', naso: 'Naso winks. It is not a thing one ought to have seen on the floor of the Senate, or be grateful for.' }[who];
}
/** To talk until the sun goes down, when the Senate must rise: only against a law, and only for a man who can. */
export const maySun = (c, D) => D.side < 0 && D.round > 0 && c.voice >= 4;
/** The house divides. sun: he has talked it out. Returns { yes, no, by, passed, won, text, chips }. */
export function divide(state, D, sun = false) {
  const c = state.career, L = LAWS[D.id], F = (c.floor ||= { last: -9, won: 0, lost: 0, done: {} }), t = tally(D), passed = !sun && t.yes >= MOST, won = D.side ? passed === D.side > 0 : false;
  F.last = state.turn; F.done[D.id] = state.turn; const close = Math.abs(t.yes - t.no) < 30;
  if (D.side) {
    if (won) { F.won++; C.fx(state, { auct: sun ? 1 : close ? 5 : 3 }); } else { F.lost++; C.fx(state, { auct: close ? 0 : -2 }); }
    const rel = {}; for (const g in SIDES) { const h = heads(c, g); if (h && Math.abs(L.mind[g]) >= 0.3) rel[h] = Math.round(L.mind[g] * D.side * 9); } C.fx(state, { rel });
    if (c.voice < 6 && R.rand(state) < 0.35) C.fx(state, { voice: 1 });
    C.record(state, `${won ? 'Carries' : 'Loses'} the Senate ${D.side > 0 ? 'for' : 'against'} “${L.name}”${sun ? ', by talking until sunset' : `, ${Math.max(t.yes, t.no)} to ${Math.min(t.yes, t.no)}`}.`, won ? 'good' : '');
  } else { C.fx(state, { auct: -1 }); }
  const text = `${sun ? 'You talk about drains. You talk about your grandfather’s farm. You read out the whole of the Twelve Tables, with gestures. When the last light goes off the top of the doors, the Senate must rise, and the law is dead. ' : ''}${L.done(state, passed, D.side)}`;
  return { ...t, passed, won, sun, text };
}
/** He has a cold. The house gets on without him. */
export function stayAway(state, id) { const D = rise(state, id, 0); for (const g in SIDES) D.lean[g] += R.rand(state) * 30 - 15; return divide(state, D); }
