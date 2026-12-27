// A dinner: who lies next to whom, how strong the wine is, three courses, and one thing asked for over the last cup.
// A trial (courts.js) is won by looking at the witness. A dinner is won by looking at the guests, and is lost by enjoying it.
// Pure rules. A table D is kept only while it lasts: { guests: [ids, the guest of honour first], mood: { id: -4..6 }, wine, loose, course, said: [], plan: [moments] }.
import * as R from '../campaign/rules.js';
import { CAST, BLOCS } from './people.js';
import * as C from './career.js';
import * as M from './men.js';
import { leanTo } from './intrigue.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), call = (id) => CAST[id].call, she = (id) => !!CAST[id].lady;
const He = (id) => (she(id) ? 'She' : 'He'), him = (id) => (she(id) ? 'her' : 'him');
export const COURSES = 3, MOST = 3;

/** How two of them get on, with a table between them: what it does to both, and what one sees. */
const PAIRS = {
  'corvinus naso': [-3, 'Corvinus has been put where he can see Naso, and has shut his eyes.'],
  'corvinus facundus': [1, 'Corvinus and Facundus agree about everything. They do it at some length.'],
  'corvinus rufinus': [-2, 'Corvinus once asked, as a boy, for a sword to kill Rufinus with. Rufinus remembers it with affection. Corvinus remembers it too.'],
  'corvinus crassipes': [-1, 'Corvinus moves his cup a little further from Crassipes, as if it might be bought.'],
  'corvinus felix': [-1, 'Corvinus asks Felix how old he is, and then does something with his fingers.'],
  'crassipes felix': [-2, 'Crassipes put down a rising of slaves, and Felix wrote home that he had done it himself. They are being extremely polite.'],
  'crassipes naso': [1, 'Crassipes and Naso talk with their heads together. It is probably about a building.'],
  'facundus naso': [-3, 'Facundus and Naso each tell you, separately, that they are delighted.'],
  'claudia naso': [-1, 'Claudia knew Naso’s mother. She mentions it.'],
  'claudia drusus': [2, 'Claudia watches her son eat. He stops slouching.'],
  'claudia rufinus': [1, 'Rufinus gets up for Claudia. Nobody had known that he still got up for anyone.'],
  'claudia facundus': [1, 'Claudia laughs at something of Facundus’s, and he glows like a lamp.'],
  'felix rufinus': [1, 'Rufinus calls Felix “the great one”. It is impossible to tell how he means it, and Felix has decided.'],
  'drusus corvinus': [2, 'Drusus asks Corvinus about duty. They will be no trouble to anybody all night.'],
  'drusus rufinus': [-2, 'Rufinus had Drusus’s uncle on a list. They are both looking at the olives.'],
  'drusus naso': [-1, 'Naso tells Drusus that he ought to get out more. Drusus thinks about it, seriously.'],
};
export const between = (a, b) => PAIRS[`${a} ${b}`] || PAIRS[`${b} ${a}`] || [0, `${call(a)} and ${call(b)} find that they both dislike the theatre.`];

export const WINE = [
  { name: 'Three parts water', text: 'Everybody will remember what they said', loose: 0 },
  { name: 'Half and half', text: 'As one does', loose: 1 },
  { name: 'As it comes from the jar', text: 'They will tell you things. So, very likely, will you', loose: 2 },
];

// A moment: who (one of the guests, or nobody), look (what can be seen from where he lies), and three things to do:
// [what he does, how well it goes from 2 to -2, what happens, and what else comes of it].
const T = (id, look, ...asks) => ({ id, look, asks });
const TALK = {
  corvinus: [
    T('c_silver', 'Corvinus has not touched the oysters. He is looking at the silver, and his lips are moving, and it comes to you that he is adding it up.',
      ['Have it taken away, and eat off clay', 2, 'There is a pause while some clay is found. It belongs to the cook. Corvinus eats four olives off it, and then, amazingly, a fifth.'],
      ['Tell him what it cost', -2, '“I know what it cost,” says Corvinus. “I voted against the war.”'],
      ['Ask after his great-grandfather', 1, 'It takes an hour and ten minutes. At the end of it he thanks you, rather gruffly. It is a good while since anyone asked.']),
    T('c_law', '“Suppose,” says Corvinus, turning an olive round, “that a man had an army, and the law told him to put it down.” Nobody else is chewing.',
      ['“Then he puts it down.”', 2, 'He looks at you for some time. Then he eats the olive. You have the feeling that something has been written on a tablet, somewhere, and the tablet put away.', { lean: { true: 1 } }],
      ['“It would depend on the law.”', -2, '“It never depends on the law,” says Corvinus, very quietly. “That is what a law is.”'],
      ['Pass the figs', 0, 'He takes one. He goes on looking at you while he eats it. It seems to be an extremely long fig.']),
    T('c_cold', 'It is cold in here tonight, and Corvinus has come, as he always does, without a tunic under his toga, as the ancients did. His knees are blue. He will not say anything about it if he dies.',
      ['Offer him a cloak', -1, '“Is somebody cold?” says Corvinus, with real interest, and looks round the table for him.'],
      ['Take your own cloak off', 2, 'Nobody says a word. The two of you sit there like a pair of plucked geese. By the third course he has very nearly smiled.'],
      ['Have the braziers moved nearer, and complain of a chill yourself', 1, 'He watches it being carried over. “You should harden yourself,” he says kindly, and holds his hands out to it.'])],
  crassipes: [
    T('k_water', 'Crassipes has asked twice what you pay for water. Now he is asking about the street behind. He asks as if it were nothing, and he has put down his spoon to do it.',
      ['“I hear that you own it.”', 1, 'He roars with laughter. He is not in the least put out. “Since Tuesday,” he says.'],
      ['Offer him the house, as a joke', -1, 'He names a sum. It is a very low one, and it was ready.'],
      ['Ask how he made his first million', 2, 'He tells you. It is a love story. It has a tannery in it, and a widow, and a wall that turned out to belong to somebody else. When he gets to the signing he has to stop for a moment.']),
    T('k_quail', '“Nobody ever talks to me about anything but money,” says Crassipes. He says it lightly, to a quail. He does not eat the quail, though, and he does not look up.',
      ['Ask what he would rather talk about', 2, 'A war, it turns out. He would like one. Not a large one. He says it as another man might mention a girl he saw once from a ship.'],
      ['Ask him for some money', -1, 'He laughs, and so does everybody else, and he says of course, of course. He eats the quail then. He eats it all.'],
      ['“You could always try saying no.”', 1, '“I tried it once,” he says. “In the nineties. It cost me a fortune.”']),
    T('k_fire', 'There is a smell of smoke. It is only the kitchen. Crassipes has lifted his head, however, like a hound, and one of his slaves is already standing by the door with his sandals.',
      ['“It is only the duck.”', 1, '“Ah,” says Crassipes, and lies down again. It would be wrong to say that he was disappointed.'],
      ['Ask what he would give you for it as it burns', 2, 'He tells you, to the coin, and what he would build on it, and who would rent the corner. It is a much better house than this one. You are quite sorry when the smoke clears.'],
      ['Say that you hear his men light them', -2, 'It becomes very quiet. “People do say that,” says Crassipes pleasantly. He says it to your lamps.'])],
  felix: [
    T('f_river', 'Felix has begun the one about the river. You have heard it twice. The river is wider this time. He is watching to see whose face goes blank first.',
      ['Ask how he got the horses over', 2, 'It is the right question. Nobody has ever asked it. He does the horses with the bread, and the enemy with the mussels, and he is so happy that he almost forgets to say what he was wearing.'],
      ['Finish it for him', -2, 'You do it rather well. He listens to the end, smiling, and turns to the person on the other side of him for the rest of the evening.'],
      ['Tell one of your own', 0, 'He listens to it as one listens to rain.']),
    T('f_boy', 'Someone has called him the boy general. Felix laughs with everybody else, and puts up a hand to his hair, where it stands up at the front, and leaves the hand there a moment too long.',
      ['Drink to him as Felix the Great', 2, 'He says that it is absurd. He says it three times, and each time he waits in case anyone should disagree.', { lean: { true: -1 } }],
      ['“Better than the old general.”', 1, 'He considers it, and cheers up. It had not occurred to him that there was any other kind to be.'],
      ['Laugh, a little longer than the others', -2, 'He turns his head and looks at you. He has quite a young face still. It has gone perfectly smooth.']),
    T('f_hair', 'Felix has brought his own cup. It belonged to a king. He has put it down by his plate without a word about it, and has now moved it, twice, further into the light.',
      ['Ask whose it was', 2, '“This?” says Felix. “Oh. This.” The king turns out to have been very tall, and to have wept.'],
      ['Say nothing at all about it', -1, 'He moves it again. By the last course it is very nearly in your lap.'],
      ['Tell your cupbearer to be careful of it', 1, 'It is carried round behind him all evening by a boy with a white face, in both hands, like a baby. He could not have asked for more.'])],
  naso: [
    T('n_nine', 'Naso has brought nine friends. One of them is asleep in the fountain. The other guests are looking to see what you will do, and so is Naso, who has not sat down yet.',
      ['Send out for nine more chickens', 2, 'They eat like men who have not been asked twice in their lives. Your name is sung in the Subura all week, to a tune about chickens.', { fx: { purse: -20, pop: 2 } }],
      ['Have them shown to the kitchen', 1, 'From the sound of it they have a much better evening than you do. Naso goes out to them twice and comes back with sauce on him.'],
      ['Ask them to leave', -2, 'They go quite quietly. Naso watches each of them out of the door, by name.']),
    T('n_hand', 'Naso’s right hand is bandaged. He has not mentioned it. He has, however, put it on the table, next to the lamp.',
      ['Ask him what happened', 2, 'There was a baker, and a landlord, and a door. Some of it is certainly true. The bandage is quite clean, and was put on for dinner.'],
      ['Say nothing', 0, 'He eats with his left hand, with great difficulty, all the way through the pork.'],
      ['Ask him who it was that he hit', 1, '“A door,” says Naso, delighted. “It was a landlord’s, though.”']),
    T('n_name', 'One of your slaves has called him by his old name, the long one, with the four consuls in it. Naso has stopped with a piece of bread halfway to his mouth.',
      ['Apologise to him, in front of everybody', 1, '“It’s all right,” says Naso. “I used to know a man called that.” He eats the bread.'],
      ['Call him by it yourself, and bow', -2, 'There is some laughter. There are nine men at the door, and none of them is laughing.'],
      ['Tell the boy that Naso gave it up to be an honest man', 2, 'He goes red to the ears. He has been cheered by ten thousand people at a time, and you have never seen him do that.'])],
  facundus: [
    T('a_mute', 'Facundus has said nothing for the whole of the first course. This has never happened. There is the corner of a roll of paper sticking out of his toga, and his hand goes to it now and then, to see that it is there.',
      ['Ask him to read it to you', 2, 'He could not possibly. It is not finished. It takes two hours. Somewhere in the second one there is a sentence so good that even the cook has come to the door.'],
      ['Ask if he is unwell', -1, '“I am perfectly well,” says Facundus. He says this in three clauses, rising, and then is silent again.'],
      ['Praise a speech of somebody else’s', -2, 'He agrees with every word that you say. He agrees with it so warmly that by the end there is nothing left of the speech at all, or of you.']),
    T('a_gift', '“You have such a gift,” says Facundus to you, across the table. “So natural. One would say, quite untaught.” He is smiling. He is waiting to see if you have noticed.',
      ['Ask him to teach you', 2, 'He puts down his knife. He has been waiting for years for anybody to say that. Your left arm, it seems, has been wrong all along.', { voice: 0.5 }],
      ['Thank him', 0, 'He is a little disappointed. It was one of his better ones.'],
      ['“They say the same of your poetry.”', -1, 'There is a shout of laughter, and it goes on. He joins in, last. He will be a week thinking of what he ought to have answered.', { fx: { auct: 1 } }]),
    T('a_year', 'Somebody has let fall the name of the year in which Facundus saved the State. You see the rest of the table reach quietly for more bread.',
      ['“And what did you say to him then?”', 2, 'He tells you. He tells you what the other man said, too, and what he ought to have said, and does the voices. By the end he is crying, and so, to your surprise, is somebody else.'],
      ['Change the subject to fish', -1, 'He is very good about it. He finds that there was a fish in it.'],
      ['Say that it must have been terrifying', 1, 'He looks at you, and for a moment there is nobody there but a thin man of forty with a good memory. “Yes,” says Facundus. “It was.” It is the shortest speech that he ever made.'])],
  rufinus: [
    T('r_wall', 'Rufinus is not listening to anybody. He is looking over their heads at your doors, and your windows, and the height of the garden wall. He has done this in every room that he has been in for thirty years.',
      ['Ask him which side he would come in by', 2, 'He shows you, with a walnut. It would take him less than a minute. Then he shows you where to put the walnut that would have stopped him.'],
      ['Tell him that he is quite safe here', -1, '“That is what I used to say,” says Rufinus.'],
      ['Praise his wars', 0, 'He has been praised by kings. He nods, and goes back to the window.']),
    T('r_health', '“Everyone at this table is in very good health,” says Rufinus. “I wonder how they manage it.” Whoever is next to him has stopped eating.',
      ['Take something off his plate, and eat it', 2, 'There is a dreadful pause. Then Rufinus begins to laugh, with no sound at all, until he has to wipe his eyes. He gives you the rest.'],
      ['Laugh', 0, 'You are the only one. It is a brave little noise.'],
      ['Tell him that it is not funny', 1, '“No,” he says, after thinking about it. “It wasn’t.” You see him look at you again, later on, when he believes that you are talking to someone else.']),
    T('r_old', 'His hand shakes when he lifts the cup. It is only a very little. He puts it down again, full, and says that he does not care for the vintage. It is the best that you have.',
      ['Say that you never cared for it either, and send for water', 2, 'You all drink water. Nobody knows why. As he goes out he puts that hand on your shoulder, and it is quite steady.'],
      ['Ask if he is well', -2, '“Are you?” says Rufinus. It is asked with every sign of interest. You lie awake over it.'],
      ['Have the cup changed for a lighter one, without a word', 1, 'He looks at the new cup for a long time. “Who taught you that?” he says. He does not wait for the answer.'])],
  claudia: [
    T('l_cup', 'Claudia has moved her cup three times. She does it without looking. Each time, when she has put it down, the handle is pointing at the same person.',
      ['Look where it points, and say nothing', 2, 'She sees you do it, and drinks, and puts the cup down any way at all. In the morning there is a note with one line in it, and it is worth more than the dinner.', { slip: true }],
      ['Fill it', -1, '“How kind,” says Claudia. “I had so nearly finished what I was saying.” She had not been saying anything.'],
      ['Ask her what she is doing', -2, 'She is drinking your wine, she says. Everybody laughs. You have been told something, and have handed it back.']),
    T('l_son', '“Tell me,” says Claudia, choosing a grape, “what do you think of my son?” She has chosen the grape. She is still looking at the bowl.',
      ['“That he is better than any of us, and it will hurt him.”', 2, 'She does not say anything for quite a time. Then she eats the grape. “Yes,” she says. “Well. You will look out for him, won’t you.” It is not a question.', { rel: { drusus: 4 } }],
      ['“That he will be consul.”', 0, 'She thanks you. She has been told so by much better flatterers.'],
      ['Ask why she wants to know', 1, '“Because you will be somebody,” says Claudia, “and he will only be right.”']),
    T('l_third', 'They have been teasing her about a third husband. She is laughing. She has turned the ring on her left hand round, however, so that the stone is on the inside.',
      ['Tell a story against yourself', 2, 'It is a long one, and has a goat in it. By the end nobody can remember what they were talking about. She touches your sleeve for a moment, getting up.'],
      ['Offer yourself', -1, 'Everybody shouts. She says that she is saving you for when she is poor. The stone stays where it is.'],
      ['Tell them to leave her alone', 0, '“My dear,” says Claudia, “I can kill my own geese.”'])],
  drusus: [
    T('d_ask', 'Drusus has eaten nothing. He has a question. One can see it coming from a long way off, like weather. “May a man do wrong,” says Drusus, “for the sake of something good?”',
      ['“Yes. And then he has done wrong.”', 2, 'He thinks about that until the pears. Then he nods, once, as if you had handed him something heavy and he had found where to hold it.'],
      ['“Ask me again when you are forty.”', -1, '“People say that,” says Drusus. “And then when one is forty they are dead.”'],
      ['“It depends who is asking.”', 0, '“I am,” says Drusus. He seems surprised that it was not clear.']),
    T('d_knife', 'There has been a joke about his ancestor, the one who killed the king. It was not a bad joke. Drusus has gone white, and is looking at the knife beside his plate as if somebody had put it there on purpose.',
      ['Tell him about an ancestor of your own, who ran away', 2, 'He ran away twice, and the second time he took the standard with him. Drusus laughs till he chokes. It is the first time you have heard it, and it is a boy’s laugh.'],
      ['Change the subject', 1, 'He is grateful. He picks up the knife, and cuts an apple with it, into eight exactly equal pieces.'],
      ['Make a better joke of the same kind', -2, 'It is a better one. He gets up, bows to you, and goes to look at the garden, where it is raining.']),
    T('d_book', 'He has a book with him. He has it under the cushion, and is reading it when he thinks that nobody is looking. He has a finger in it now, to keep the place.',
      ['Ask him what it says', 2, 'He reads you the page. It is about how a man ought to die. It is a very fine page. Nobody has the heart to pass the dessert.'],
      ['Pretend not to have seen', 1, 'He finishes the chapter, and looks up with an expression of great sweetness, and asks if there is any more fish.'],
      ['Take it away from him, like a schoolmaster', -1, 'He lets you. He goes on looking at the cushion.'])],
};
const EVENTS = [
  T('cup', 'One of the boys has dropped a crystal cup. It was your grandfather’s. He is about ten years old. He is looking at the pieces and not at you, and there is no sound of any kind.',
    ['Drop the one that you are holding', 2, 'It makes a wonderful noise. After a moment somebody else drops one too. It costs you a good deal, and they talk about it for years.', { fx: { purse: -25 }, lean: { gen: 2 } }],
    ['Say that it was cracked already', 1, 'Everybody at the table knows that it was not. Several of them look at you as if you had been moved to a different shelf.', { lean: { mercy: 1 } }],
    ['Have him whipped', -2, 'It is done, and not far enough away. The conversation starts again after a time, on the subject of the weather.', { lean: { mercy: -2 } }]),
  T('cock', 'A cock crows, in the middle of the evening. Your guests have been educated in Athens. All the same, everyone has stopped, with his cup in the air: it means a fire, or a death.',
    ['Pour your wine out under the table, against bad luck', 1, 'So do they all, with every sign of irony. The floor is awash. It is a much more cheerful party afterwards.'],
    ['Send for the cock, and have it as the next course', 2, 'It arrives within the hour, in a sauce of dates. “And who has died?” says somebody. “He has,” you say. It is all over the city in the morning.'],
    ['Tell them that it is superstition', -1, 'It is. They know that it is. They look at the lamps for the rest of the night.']),
  T('late', 'There is a man on the end couch whom you do not know. He is eating very well. You look round, and see each of your guests supposing that he came with one of the others.',
    ['Have his plate filled', 1, 'He thanks you, with tears in his eyes, and turns out to know a poem about eels. Nobody ever finds out who he was.', { lean: { gen: 1 } }],
    ['Ask him, very politely, whose guest he is', 2, '“Yours,” he says, and waits. It is so well done that the whole table applauds. He comes every month after that. One gets used to him.'],
    ['Have him put out', -1, 'He goes with great dignity, and takes a pigeon. Everyone wonders for a moment who would have noticed if it had been himself.']),
  T('poet', 'The poet has reached the fourth book. It is about the marsh at Pomptinum. Somebody is snoring, and you have a dreadful feeling that you know who it is.',
    ['Start to clap in the middle of a line', 2, 'Everybody joins in, with real passion. The poet weeps. He says that no one has ever understood that caesura.'],
    ['Let him get to the end', -1, 'There are nine books.'],
    ['Have him paid, handsomely, to rest his voice', 1, 'He is so moved by it that he reads the dedication again.', { fx: { purse: -15 } }]),
  T('fish', 'The great turbot comes in, on its own table, with a garland. A moment later it reaches everybody at the same time that it is not a young fish.',
    ['Send it away, and call for bread and cheese', 2, 'You all sit on the floor and eat it with your hands, like boys. It is the best dinner that you ever gave.'],
    ['Eat it', -1, 'They eat it, because you are eating it. Nobody in the Senate is seen until Thursday.'],
    ['Send for the cook', 0, 'He comes, and explains. He explains about the ice, and the road, and his brother-in-law. The fish is there the whole time.']),
  T('bones', 'It is the fashion this year: a slave sets a little silver skeleton on the table, with joints, and makes it dance. It means that one ought to drink, as there is not much time. They look at it, and then at one another.',
    ['Drink to it', 1, 'You all do. You drink its health, which is felt to be very witty at the time.', { loose: 1 }],
    ['Work its jaw, and have it address the Senate', 2, 'It is in favour of peace, and against moving about. It speaks for a quarter of an hour. Somebody has to be helped outside.'],
    ['Have it taken away', 0, 'It is put back in its box. One can hear it, settling.']),
  T('note', 'A messenger, with mud on him, and a letter with a seal that you know. It is not good news: his face says that much. All of them have seen it, and all of them are talking a little louder, so as not to have seen it.',
    ['Read it, laugh, and call for more wine', 2, 'You have never in your life done anything so difficult. It is about the farm. It is quite bad. Not one of them ever knows.'],
    ['Put it under the cushion', 0, 'You all spend the rest of the evening talking to the cushion.'],
    ['Go out, and read it alone', -1, 'You are gone for longer than you meant. When you come back they have all remembered that they must be up early.']),
  T('lamp', 'The lamps go out: all of them, at once. It is a draught. In the dark somebody laughs, and somebody’s hand has shut on somebody’s wrist, and nobody moves.',
    ['Go on with what you were saying, in the dark', 2, 'You go on with it for as long as it takes to find a light. It is about cabbages. When the light comes everybody is looking towards your voice, and a good many of them are looking quite differently.'],
    ['Call out for a light', 0, 'It comes. Each of them finds that he had put his back against the wall.'],
    ['Say that you hope nobody has been murdered', 1, 'There is a silence, and then a very great deal of laughter. They count themselves, aloud, to be on the safe side.']),
];
/** What each of them would rather that nobody knew. Whoever is told it is left alone by him, on the whole. */
export const SECRETS = {
  corvinus: 'that he lost a farm at dice when he was nineteen, in a single night, and has got up before dawn every day since then',
  crassipes: 'that one of the fires was in a house which he had already made an offer for',
  felix: 'that it was a centurion who found the ford. The centurion has a very large pension, and lives in Cyprus',
  naso: 'that crowds frighten him. He is sick before every one of them, behind the temple, into a bucket',
  facundus: 'that the great speech was never given. There were soldiers in the court, and he could not make a sound. He wrote it afterwards',
  rufinus: 'that he cannot sleep unless there is somebody else in the room, and that he pays an actor to read to him until it is light',
  claudia: 'that she writes her son’s letters for him, and he has never noticed how much better they are than he is',
  drusus: 'that he does not believe the story about his ancestor, and has never dared to tell anyone',
};
export const knows = (c, id) => !!c.secrets?.[id];

/** Who else might be asked, besides the guest of honour. */
export const others = (state, id) => Object.keys(CAST).filter((k) => k !== id && !state.career.people[k].dead && state.career.people[k].rel > -60);
const draw = (state, list) => { const seen = state.career.supped ??= {}, old = Math.min(...list.map((m) => seen[m.id] || 0)), m = R.pick(state, list.filter((x) => (seen[x.id] || 0) === old)); seen[m.id] = (seen[m.id] || 0) + 1; return m; };
export function lay(state, id, more = [], wine = 1) {
  const c = state.career, guests = [id, ...more.filter((k) => k !== id && !c.people[k].dead)].slice(0, MOST), D = { guests, mood: {}, wine, loose: 0, course: 0, said: [], slips: [], plan: [] };
  for (const g of guests) D.mood[g] = clamp(Math.round(c.people[g].rel / 28) + (c.rooms.dining ? 1 : 0) + (g === id ? 1 : 0), -2, 3);
  for (let i = 0; i < guests.length; i++) for (let j = i + 1; j < guests.length; j++) { const [n, text] = between(guests[i], guests[j]); for (const g of [guests[i], guests[j]]) D.mood[g] = clamp(D.mood[g] + n, -4, 6); D.said.push({ text, n, who: [guests[i], guests[j]] }); }
  if (guests.length > 1) C.fx(state, { purse: -25 * (guests.length - 1) }); if (wine === 2) C.fx(state, { purse: -15 });
  // the guest of honour talks once at least; something happens once at least
  const first = { who: id, ...draw(state, TALK[id]) }, event = { who: null, ...draw(state, EVENTS) }, next = guests[1] ? { who: guests[1], ...draw(state, TALK[guests[1]]) } : { who: id, ...draw(state, TALK[id]) }; D.plan = guests[2] && R.rand(state) < 0.5 ? [first, event, { who: guests[2], ...draw(state, TALK[guests[2]]) }] : [first, event, next];
  return D;
}
export const now = (D) => D.plan[D.course];
/** Does the k-th thing. Returns { text, moved: { id: n }, slip }. */
export function take(state, D, k) {
  const m = now(D), [, well, text, more = {}] = m.asks[k], moved = {}, whom = m.who ? [m.who] : D.guests, was = { ...D.mood };
  for (const g of whom) D.mood[g] = clamp(D.mood[g] + well + (m.who || Math.abs(well) < 2 ? 0 : -Math.sign(well)), -4, 6); // (what everyone shares, each feels a little less)
  if (m.who) for (const g of D.guests) if (g !== m.who) { const n = between(g, m.who)[0]; if (n <= -2 && well === 2) D.mood[g] = clamp(D.mood[g] - 1, -4, 6); }
  if (more.fx) C.fx(state, more.fx); if (more.rel) C.fx(state, { rel: more.rel }); if (more.lean) leanTo(state, more.lean); if (more.voice && state.career.voice < 6 && R.rand(state) < more.voice) C.fx(state, { voice: 1 });
  D.loose += WINE[D.wine].loose + (more.loose || 0); D.course++;
  let slip = null; const c = state.career, open = more.slip ? Object.keys(SECRETS).filter((g) => g !== m.who && !knows(c, g) && !c.people[g].dead) : m.who && !knows(c, m.who) && well > 0 && D.loose >= 2 && R.rand(state) < 0.16 * D.loose ? [m.who] : [];
  if (open.length) { const g = R.pick(state, open); (c.secrets ??= {})[g] = state.turn; D.slips.push(g); slip = more.slip ? `The line says ${SECRETS[g].replace(/^that /, `of ${call(g)}: that `)}.` : `And then, late, and not quite to you, ${she(g) ? 'she' : 'he'} says ${SECRETS[g]}. In the morning ${she(g) ? 'she' : 'he'} will wonder whether ${she(g) ? 'she' : 'he'} said it. You will be very careful not to let ${him(g)} find out.`; }
  for (const g of D.guests) if (D.mood[g] !== was[g]) moved[g] = D.mood[g] - was[g];
  return { text, moved, slip, well };
}

const BLOC = { corvinus: 'fathers', rufinus: 'fathers', claudia: 'fathers', drusus: 'fathers', facundus: 'country', crassipes: 'knights', naso: 'city', felix: 'soldiers' };
/** What may be asked for over the last cup. need: how well a guest must be feeling. */
export const LAST = {
  votes: { name: 'Votes', need: 3, when: (s) => !!s.career.race, hint: (s, id) => `${He(id)} brings friends to the polls`, go: (s, id) => { const w = s.career.race.work, b = BLOC[id]; w[b] = (w[b] || 0) + 14; C.tell(BLOCS[b].name, 14); return `“You shall have mine,” says ${call(id)}, “and everybody’s that I can reach.” ${He(id)} can reach a good many.`; } },
  silver: { name: 'Money, as between friends', need: 4, when: (s, id) => id === 'crassipes' && s.turn - (s.career.last.gift ?? -99) >= 8, hint: () => '300 silver, and nothing written down', go: (s) => { s.career.last.gift = s.turn; C.fx(s, { purse: 300 }); return 'It is in your hall before you are awake, in a plain box. There is no paper with it. You find that you would have been easier in your mind with a paper.'; } },
  peace: { name: 'To let the past alone', need: 2, when: (s, id) => s.career.people[id].rel < 0 || s.career.scheme?.by === id || s.career.enemy?.id === id, hint: (s, id) => (s.career.enemy?.id === id ? 'It cools the quarrel' : 'Whatever there has been between you'), go: (s, id) => { const c = s.career; C.fx(s, { rel: { [id]: 14 } }); if (c.scheme?.by === id) c.scheme = null; if (c.enemy?.id === id) c.enemy.heat = Math.max(0, c.enemy.heat - 22); return `${call(id)} looks into the cup for a while. “I am tired of it too,” ${she(id) ? 'she' : 'he'} says. It is not friendship. It is two people putting down something heavy at the same moment, each watching to see that the other does.`; } },
  word: { name: 'A good word for one of your young men', need: 2, when: (s) => M.men(s.career).some((m) => m.race), hint: (s) => `${M.callOf(M.men(s.career).find((m) => m.race))} is standing this year`, go: (s, id) => { const m = M.men(s.career).find((x) => x.race); m.race['w_' + id] = 0.1; M.thank(s, m, 6); return `“${M.callOf(m)}?” says ${call(id)}. “Is he any good?” You say that he is. “Then I shall say that I thought of him,” says ${call(id)}, and does.`; } },
  news: { name: 'What is being said about you', need: 1, when: (s) => !!s.career.scheme && !s.career.scheme.known || Object.keys(SECRETS).some((g) => !knows(s.career, g) && !s.career.people[g].dead), hint: () => 'If anything is being arranged, you will hear of it', go: (s, id, D) => {
    const c = s.career, p = c.scheme; if (p && !p.known && p.by !== id) { p.known = true; c.queue.push({ id: 'warned', x: { by: p.by, kind: p.kind } }); return `${call(id)} waits until the slaves have gone out. “Somebody will come to see you tomorrow,” ${she(id) ? 'she' : 'he'} says. “I should listen, if I were you.”`; }
    const l = Object.keys(SECRETS).filter((g) => !D.guests.includes(g) && !knows(c, g) && !c.people[g].dead); if (l.length && R.rand(s) < 0.6) { const g = R.pick(s, l); (c.secrets ??= {})[g] = s.turn; D.slips.push(g); return `“Of you? Nothing,” says ${call(id)}. “But I can tell you something about ${call(g)}.” It is ${SECRETS[g]}. You keep your face quite still.`; } return `“They say that you give good dinners,” says ${call(id)}. As far as you can discover, that is all they are saying.`; } },
  none: { name: 'Nothing at all', need: -9, when: () => true, hint: () => 'It was good to see them', go: (s, id, D) => { for (const g of D.guests) C.fx(s, { rel: { [g]: 4 } }); leanTo(s, { gen: 1 }); return `They stand in the hall being helped into their shoes, each waiting for you to say what it was all for. You wish them good night. They go down the street talking about it. It is the most alarming thing that you have ever done.`; } },
};
export const mayAsk = (state, D) => Object.entries(LAST).flatMap(([k, L]) => (k === 'none' ? [{ k, id: D.guests[0], name: L.name, hint: L.hint(state) }] : D.guests.filter((id) => L.when(state, id)).sort((a, b) => D.mood[b] - D.mood[a]).slice(0, k === 'news' || k === 'word' ? 1 : 3).map((id) => ({ k, id, name: L.name, hint: L.hint(state, id), odds: oddsOf(D, id, k) }))));
export const oddsOf = (D, id, k) => clamp(0.55 + 0.18 * (D.mood[id] - LAST[k].need) + 0.02 * D.loose, 0.05, 0.97);
export const ODDS = (p) => (p > 0.85 ? 'can hardly refuse' : p > 0.6 ? 'will probably say yes' : p > 0.35 ? 'might' : 'is not in the mood');
export function ask(state, D, k, id) {
  const L = LAST[k]; if (k === 'none' || R.rand(state) < oddsOf(D, id, k)) return { yes: true, text: L.go(state, id, D) };
  D.mood[id] -= 2; return { yes: false, text: R.pick(state, [`“What an excellent wine this is,” says ${call(id)}. You wait. That turns out to have been the answer.`, `${call(id)} says that ${she(id) ? 'she' : 'he'} will think about it, and begins to look for ${she(id) ? 'her' : 'his'} other shoe.`]) };
}
/** They go home. What it all came to: { text, rel }. */
export function close(state, D) {
  const c = state.career, out = [], said = D.loose >= 4 && R.rand(state) < 0.12 * D.loose; let good = 0;
  for (const [i, g] of D.guests.entries()) { const m = D.mood[g], n = Math.round((i ? 4 : 7) + m * (i ? 2.2 : 2.8) * (g === 'corvinus' ? 0.75 : 1)); C.fx(state, { rel: { [g]: n } }); if (m >= 3) good++; }
  if (said) { const g = R.pick(state, D.guests); C.fx(state, { auct: -2, rel: { [g]: -5 } }); out.push(`You remember most of it in the morning. You remember telling ${call(g)} exactly what you thought about something. You cannot remember what.`); }
  if (good === D.guests.length && good > 1) { C.fx(state, { auct: 2 }); out.push('By noon three people who were not there have described it to you.'); }
  else if (good) out.push(good > 1 ? 'They went home singing, two of them, and not the two that you would have thought.' : `${call(D.guests.find((g) => D.mood[g] >= 3))} is the last to go, and stands talking on the step until the lamp gives out.`);
  else out.push(D.guests.every((g) => D.mood[g] < 0) ? 'They were all home by the second watch. The cook has asked if it was him.' : 'It was a dinner. There were others that night, and some of them were better.');
  c.last.dinner = state.turn; return { text: out.join('\n\n') };
}
/** For a man who has given a good many: it goes as such things go. */
export function plainly(state, id) { const D = lay(state, id, [], 1); while (D.course < COURSES) { const m = now(D); take(state, D, R.rand(state) < 0.3 + 0.07 * C.tongue(state.career) ? m.asks.findIndex((a) => a[1] === 2) : Math.floor(R.rand(state) * 3)); } return close(state, D); }
/** Lets somebody see that he knows. It can only be done once, and it is never forgiven. */
export function press(state, id) {
  const c = state.career; if (!knows(c, id) || c.people[id].dead || c.place !== 'rome' || c.phase !== 'rise' || c.days < 1) return null;
  C.chips(); c.days--; delete c.secrets[id]; C.fx(state, { rel: { [id]: -16 } }); leanTo(state, { true: -2 }); const n = call(id), h = she(id) ? 'she' : 'he', H = He(id); let text;
  if (c.scheme?.by === id) { c.scheme = null; c.lastScheme = state.turn; text = `You mention it, in passing, as a thing one hears. ${n} goes on smiling. Something was being arranged against you, it turns out: you know it, because by the evening three separate people have been told that it is off.`; }
  else if (c.enemy?.id === id) { c.enemy.heat = Math.max(0, c.enemy.heat - 25); C.tell('the quarrel', -25); text = `You say it quietly, on the steps, with your face turned to the crowd. ${n} does not answer. ${H} goes home. For a long while afterwards, when you are talked about, ${n} is the only one in the room who has nothing to add.`; }
  else if (c.race && BLOC[id]) { const b = BLOC[id]; c.race.work[b] = (c.race.work[b] || 0) + 20; C.tell(BLOCS[b].name, 20); text = `“And you will be voting for me, I hope,” you say. ${n} looks at you, and sees that you know. ${H} will be voting for you. So will everybody that ${h} has ever done a kindness to. It is all arranged in a perfectly level voice.`; }
  else { C.fx(state, { auct: 5 }); text = `You do not say it. You only tell a story about somebody else, in which something of the same kind happens. In the Senate the next morning ${n}${she(id) ? '’s cousins agree' : ' agrees'} with you, twice, and it is noticed.`; }
  return { text: text + `\n\nYou will not be able to do it again. ${H} will see to that.`, chips: C.chips() };
}
export const pip = (n) => (n >= 5 ? 'devoted to you' : n >= 3 ? 'enjoying it' : n >= 1 ? 'at ease' : n >= -1 ? 'being polite' : n >= -2 ? 'looking at the door' : 'about to leave');
export const TALKS = TALK, HAPPENS = EVENTS;
