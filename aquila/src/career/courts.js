// The courts: seventy-five jurors, two witnesses, a man on the other side who is good at this, and a speech at the end.
// The Senate (floor.js) is won by knowing what a group likes to hear. A trial is won by looking at whoever is on the stand and asking the right thing.
// Pure rules. A trial T is kept only while it lasts: { id, role: 'defend' | 'accuse' | 'self', foe, lean: { panel: + for him }, step, acts }.
import * as R from '../campaign/rules.js';
import { CAST, CLIENTS, OFFICES, rankOf } from './people.js';
import * as C from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), up = (c, id) => !c.people[id].dead;
/** Who sits on the jury, and what kind of speech reaches them. */
export const PANELS = {
  sen: { name: 'The senators', seats: 25, likes: { law: 1, tears: 0.2, anger: -0.25, scars: 0.2 } },
  kni: { name: 'The knights', seats: 25, likes: { law: 0.6, tears: 0.45, anger: 0.2, scars: 0.4 } },
  men: { name: 'The plain men', seats: 25, likes: { law: -0.1, tears: 0.9, anger: 0.85, scars: 1.2 } },
};
export const JURY = 75, NEED = 38;

// A witness: name, face (a portrait), look (what one can see from where he stands, which is the clue), and three things to do with him:
// [what the player does, how well it goes from 2 to -2, what happens].
const W = (name, face, look, ...asks) => ({ name, face, look, asks });

/** What there is to be tried. base: how the jury feels to begin with. apt: the kind of closing speech this case is made for, and the line in it. */
export const CASES = {
  // ---------- men who need defending ----------
  father: { role: 'defend', name: 'The son from Ameria', base: -6, client: 'town', charge: 'the murder of his own father', apt: 'anger',
    text: 'An old farmer was knifed in a Roman street, coming home from dinner. His son, who was fifty miles away with the pigs, is accused of it. The penalty for killing a father is to be sewn into a sack with a dog, a cock, a snake and a monkey, and thrown in the river.\n\nSince the murder, thirteen good farms have changed hands. None of them went to the son.',
    who: [W('A cousin of the dead man', 'man4', 'He is wearing a new ring and new boots, and sits with the prosecution as if he had paid for the bench. He lost a cousin in June, and does not look like a man in mourning.',
      ['Ask who has the farms now', 2, '“Well,” he says. “I have. Some of them. Ten.” There is a pause, in which seventy-five men do the same sum. You thank him, and do not ask him anything else.'],
      ['Ask him to describe the grief of the family', 0, 'He describes it. It is a good description. He has clearly been thinking about it.'],
      ['Accuse him of doing it himself', -1, '“Prove it,” he says. You cannot, and now everybody knows that.']),
    W('A slave of the household', 'old2', 'He is very frightened, and keeps looking not at the accused but at the cousin. The law lets a slave be questioned only with his master’s leave. His master, since June, is the cousin.',
      ['Press him until he breaks', -2, 'He breaks. He says whatever he thinks will make it stop, which is that the son did it. You have done that all by yourself.'],
      ['Ask the cousin, aloud, for leave to question him', 2, '“No,” says the cousin, much too quickly. You let the word lie there on the ground until everyone has had a look at it.'],
      ['Ask him what the old man was like', 1, '“He gave me his cloak once,” says the slave. “It was only cold.” Someone at the back blows his nose.'])],
    lines: { law: 'You take them through it by the milestones: where he was, where the knife was, and how far a man can walk in a night.', tears: 'You ask them to look at him: a big slow man who has never been in a city, and has not understood one word in three.', anger: '“Who profits?” you ask. You ask it eleven times, more quietly each time. By the last they are saying it with you.' },
    won: 'Acquitted. He asks you which way it is to Ameria, and sets off on foot. There is a hill town that would now walk into the sea for you.', lost: 'Guilty. You had thought that nothing could make you hate a monkey.' },
  poison: { role: 'defend', name: 'The lady and the poison', base: -2, client: 'poet', charge: 'poison', apt: 'tears',
    text: 'A young man with a good figure and no money is accused of trying to poison Sempronia Prisca, a rich widow with a garden by the river. She says he borrowed gold from her and tried to kill her sooner than give it back. He says that he never borrowed any gold. He is rather less clear about the garden.',
    who: [W('Sempronia Prisca', 'woman3', 'She is dressed for a funeral and painted for a dinner. Whenever your client’s name is read out she looks at him, and then takes care to be seen not looking at him.',
      ['Call her what everyone calls her behind her back', -1, 'There is a delighted gasp, and then a cold silence. She has four cousins on the jury. You had not counted them.'],
      ['Ask when she last saw him, before the poison', 2, '“I… not since the spring,” she says. “He did not come. He did not even <i>write</i>.” It is extremely quiet. She has just told seventy-five men what the trial is about.'],
      ['Ask what became of the gold', 1, 'She does not remember whether it was for a horse, or a statue. It was a great deal of gold to be so vague about.']),
    W('Her bath attendant', 'man4', 'He says he hid in the public baths to see the poison handed over in a little box. He is proud of his part in it, and is enjoying himself. He would plainly like to be asked for more.',
      ['Let him tell it all again, slowly', 2, 'This time there were four of them, hiding behind one bath. Then the box got away, and so did the man, and so, it appears, did all of their clothes. The knights are crying with laughter.'],
      ['Ask who pays him', 1, '“The lady, sir,” he says. “Very well, sir.”'],
      ['Call him a liar', -1, 'He is hurt. He appeals to the jury with his hands. One or two of them pat the air at him kindly.'])],
    lines: { law: 'You ask to see the poison. You ask to see the box. You ask whether anybody has died.', tears: '“He is twenty-four,” you say. “I ask you to remember what you were at twenty-four. No, truly. Remember it.” Seventy-five elderly men go slightly pink.', anger: 'You speak about certain gardens, and certain rich women, until people are looking at the sky.' },
    won: 'Acquitted. He gives a party, in a garden. You decide not to ask which.', lost: 'Guilty. He goes to Marseille, where he does very well.' },
  poet: { role: 'defend', name: 'The poet who was not on the list', base: 2, client: 'poet', charge: 'passing himself off as a citizen', apt: 'tears',
    text: 'A Greek poet has lived in Rome for thirty years, paid his bills on occasion, and written verses about everybody’s victories. Somebody whose victory he left out has discovered that there is no record of his ever having been made a citizen.\n\nThe record office at Heraclea burned down in the war. Everyone knows this. It is not, strictly, evidence.',
    who: [W('A clerk of the record office', 'man2', 'Thin, exact, and very nervous. He has brought all the papers there are, in order, and has already corrected the usher twice.',
      ['Shout at him', -1, 'He drops the papers. The whole court watches him put them back in order. It takes a quarter of an hour, and nobody forgives you.'],
      ['Ask him exactly which papers were lost', 2, 'He is overjoyed. No one has ever asked him. There were nine chests, he says, and lists them; and the fourth was the roll of new citizens, letters A to K. The poet’s name begins with an A.'],
      ['Ask him whether he likes poetry', 0, '“I prefer lists,” he says.']),
    W('The accused himself', 'old1', 'He has put on his best cloak, and has a scroll half out of his sleeve. He has the look of a man who has composed something for the occasion. It looks long.',
      ['Ask him to recite', -1, 'It is about justice. It is in the epic metre. There are, he explains, three more books. A knight is woken by his neighbour.'],
      ['Ask whose victories he has sung', 2, 'He begins to count them on his fingers. Eight of the fathers of the men on the jury are among them, and you see eight men sit up.'],
      ['Ask him nothing, and sit him down', 1, 'You take the scroll out of his sleeve on the way past. Several people saw it. There is a murmur of real gratitude.'])],
    lines: { law: 'You explain what the law asks for: that he lived here, that he gave his name in, and that he did it within sixty days. You have him on all three.', tears: '“Everything else we do is over by evening,” you say. “These things are with us at night, and abroad, and when we are old.” You had not meant to say it. It is quite true.', anger: 'You say what you think of a man who prosecutes a poet over a missing adjective.' },
    won: 'Acquitted. He promises you a poem in twelve books. You have had to beg him not to start at once.', lost: 'Guilty. He is put on a ship. He writes something about it that people will know by heart for two thousand years, and your name does not scan.' },
  bread: { role: 'defend', name: 'Sawdust', base: -8, client: 'baker', charge: 'putting sawdust in the bread', apt: 'law',
    text: 'Eleven people in the Subura have been ill, and a loaf has been cut open in the Forum in front of a crowd. The baker says that his flour comes by river, sealed, from a contractor, and that what is in the sack is what goes in the oven.\n\nThe crowd would like to put <i>him</i> in the oven.',
    who: [W('The contractor', 'man5', 'Large, easy, and well dressed, with a joke for the usher. He has brought his contract, and holds it folded over so that one can only see the top half.',
      ['Ask him to read out the bottom half', 2, 'He laughs, and then he does not. The bottom half says “or such materials as may be to hand.” It is his own signature.'],
      ['Ask whether he eats the bread himself', 1, '“Gods, no,” says the contractor, and sees what he has said, and laughs. He is the only one.'],
      ['Ask him if he is sorry for the sick', 0, 'He is desperately sorry. He has sent them a ham.']),
    W('A mother from the Subura', 'woman3', 'She has a small boy by the hand, thin, but on his feet. She looks at the baker, not as if she hated him, but as if she wanted to ask him something. She has bought her bread from him for nine years.',
      ['Tell her that she is mistaken', -2, '“Am I?” she says. She does not say it loudly. You will hear it for some time.'],
      ['Ask if the bread was ever bad before', 2, '“Never,” she says. “Nine years. He used to give the boy the burnt ends.” The baker is crying. So, in a moment, are the plain men.'],
      ['Say that you are sorry, and let her go', 1, 'You bow to her. The jury sees you do it.'])],
    lines: { law: 'You have the river seal in one hand and the contract in the other. You hold them up together, and stop talking.', tears: 'You speak about a man who has got up at midnight for thirty years.', anger: 'You tell them who gets rich in a bad year. The knights look at their feet.' },
    won: 'Acquitted. The contractor is sent for as he is leaving. There is a loaf on your doorstep every morning for the rest of your life.', lost: 'Guilty. They break up his ovens. The bread is no better afterwards, and costs more.' },
  ship: { role: 'defend', name: 'The ship that sank twice', base: -5, client: 'ship', charge: 'sinking his own ship for the insurance', apt: 'law',
    text: 'The state insures any cargo that sails for the army. A captain from Ostia lost a ship off Corsica with four hundred suits of armour aboard, and was paid for it. The prosecution says that the ship was rotten, that the armour was rags, and that he had lost the same ship the year before.',
    who: [W('A deckhand', 'man3', 'Sunburned, cheerful, and slightly drunk at nine in the morning. He has a new tunic that somebody has given him. He keeps forgetting to look sorry.',
      ['Ask who bought him the tunic', 2, '“That gentleman,” he says, and points at the prosecution, and waves. The gentleman does not wave back.'],
      ['Ask what the weather was like', 1, '“Horrible!” he says with relish, and tells them. He has never been more truthful. Two knights with money in shipping turn pale.'],
      ['Ask how the ship went down', -1, '“Which time?” says the deckhand.']),
    W('The widow of the mate', 'woman1', 'She is in black, and very straight. She has not looked at the captain once. The prosecution calls her “this poor woman”, and each time her mouth goes thin.',
      ['Ask if the captain has paid her anything', 1, '“Every month,” she says to the wall. “I did not ask him to.”'],
      ['Ask why she was called', 2, '“They said I should say that he was careless with my husband,” she says. “He went back in for him. He was under so long that they thought they had lost both.” The prosecutor sits down, rather heavily.'],
      ['Ask her to show the jury her children', -1, '“I will not,” she says. You feel exactly as small as you should.'])],
    lines: { law: 'You put two bills of sale side by side. There were two ships. They had the same name. People will call things after their wives.', tears: 'You describe the water. You have been in it.', anger: 'You ask which of the shareholders on the jury has ever been to sea.' },
    won: 'Acquitted. He names his next ship after you. You ask him, as a friend, not to.', lost: 'Guilty. He is fined more than there is in Ostia, and is last seen on a dock in Tyre, looking at boats.' },
  riot: { role: 'defend', name: 'The night of the fullers', base: -7, client: 'guild', charge: 'riot, with clubs', apt: 'anger',
    text: 'The fullers wash the city’s togas in stale urine, and are not much asked out. On the night of their feast there was a fight in the street, a magistrate’s chair was broken, and so was a magistrate’s nose. Nineteen of them are in the dock together. The front benches have moved back.',
    who: [W('The magistrate', 'old1', 'His nose is bandaged. He is enormously dignified. He has said “outrage” four times, and has not yet said what he was doing in that street at midnight.',
      ['Ask what he was doing in that street at midnight', 2, '“That is not…” says the magistrate. “I was… There is a lady who…” He does not finish it. He does not need to. Somebody’s wife is getting up in the gallery.'],
      ['Ask him to describe the outrage', -1, 'He does, for an hour. He has a real gift. By the end you would convict them yourself.'],
      ['Ask who hit him', 1, 'He looks along the nineteen of them, and back again. “It was dark,” he says at last. “They all smelled the same.”']),
    W('The oldest of the fullers', 'old2', 'Hands bleached white to the elbow. He is not frightened, only tired, and is looking at the jurors’ togas one after another, with professional interest.',
      ['Ask him if he recognises anything', 2, '“That one’s mine,” he says, and points. “And that. That gravy took three days.” He goes along the whole front row. They laugh, and then they do not. Every one of them is wearing his work.'],
      ['Ask him to swear he was at home', -1, '“I was not at home,” he says. “It was our feast.” He is an honest man. It is a nuisance.'],
      ['Ask how long he has been at the trade', 1, '“Since I was six,” he says.'])],
    lines: { law: 'A riot, you point out, needs an intention. These men intended a goose.', tears: 'You ask them what a man has who has nothing but one feast a year, and a street to have it in.', anger: '“You will put on a clean toga to condemn them,” you say. “I should like you to think about where you will send it next week.”' },
    won: 'Acquitted, all nineteen. They carry you home. You bathe twice, and burn the toga, and have never been so popular in your life.', lost: 'Guilty. For a month nobody in Rome can get a clean toga for any money.' },

  // ---------- great men who could be brought down ----------
  corvinus: { role: 'accuse', name: 'The accounts from Cyprus', base: -16, charge: 'losing the accounts of a kingdom', apt: 'law',
    text: 'Corvinus was sent to wind up the kingdom of Cyprus, and brought home seven thousand talents. He also wrote out two complete sets of books. One went down with a freedman off Cenchreae, and the other was burned in a tent at Corcyra. He is certainly the only man in Rome who would not have stolen a penny. It is possible that nobody has ever hated him enough to say so in court.',
    who: [W('His freedman, who was in the fire', 'man6', 'Burned hands, and a loyal, stubborn face. He has said “my patron is an honest man” to every question so far, including his own name.',
      ['Ask if his patron is an honest man', -1, 'He says so again. You did ask.'],
      ['Ask him what his patron said when he heard', 2, '“He wept,” says the freedman. “He said that now they could say anything they liked of him.” He says it to defend him. But Corvinus has gone red to the ears. They have all remembered that he is proud.'],
      ['Ask why he saved the lamp and not the books', 1, 'He looks at his hands. He had not thought of it until now, and will think of nothing else.']),
    W('A dealer in statues', 'old2', 'Greek, smooth, and helpful. He bought the king’s statues at the auction. He is longing to tell somebody what he got them for.',
      ['Ask what he got them for', 2, 'He tells them. It is perhaps a tenth. The auctioneer was Corvinus himself, who thinks statues are a weakness. There is no theft in it at all, and it sounds terrible.'],
      ['Ask whether Corvinus kept anything', -1, '“One,” says the dealer. “A philosopher. Not a good one.” The Senate benches laugh with real affection.'],
      ['Ask who else was bidding', 0, 'He names a number of the jury’s relations, politely.'])],
    lines: { law: '“I do not say that he took it,” you tell them. “I say that he was told to count it, and to show us, and that we have nothing but his word. I ask what we should say to anyone else.”', tears: 'You try to make them weep for the treasury of Cyprus.', anger: 'You call him a hypocrite. It is like throwing eggs at the Capitol.' } },
  crassipes: { role: 'accuse', name: 'The Vestal’s garden', base: -6, charge: 'corrupting a priestess', apt: 'law',
    text: 'Crassipes has been seen calling on the Vestal Licinia every day for a month, alone, with flowers. The penalty for her is to be buried alive. There is another possible explanation, which is that she has a very nice little house with a garden, next door to one of his, and that he wanted it cheap.',
    who: [W('Licinia the Vestal', 'woman2', 'White wool, a straight back, and fury. She is not afraid of dying. She is looking at the flowers, which have been brought as evidence, as one looks at a bad coin.',
      ['Ask her whether she loved him', -2, '“<i>Him?</i>” she says. It gets the largest laugh of the year, and you are standing in it.'],
      ['Ask what he talked about', 2, '“Drains,” says Licinia, bitterly. “For thirty days. How they were going. What they would cost me.” It is not adultery. It is much, much funnier.'],
      ['Ask what she was offered for the house', 1, 'She names it. A knight in the second row whistles.']),
    W('His land agent', 'man2', 'Neat and grey, with ink on his cuff. He has worked for Crassipes for twenty years, and has never once been thanked in public. He has brought the ledger. Nobody has asked him to.',
      ['Ask him to open the ledger', 2, 'He opens it at the page, where there is already a ribbon. “Garden, Licinia,” he reads. “Flowers, to be set against the price.” He shuts it, very gently. Twenty years.'],
      ['Say that he is as guilty as his master', -1, 'He closes the ledger and folds his hands on it. That was the end of him, and you did it.'],
      ['Ask how many houses his master owns', 1, '“In Rome?” says the agent.'])],
    lines: { law: 'You prove that he never touched her, and that it was fraud from the first rose. You have a separate law for each of the roses.', tears: 'You try to make a jury of landlords weep over a garden.', anger: 'You ask how many of them live in a building of his, and to look at the ceiling tonight.' } },
  felix: { role: 'accuse', name: 'The hunting nets', base: -10, charge: 'keeping back what belonged to the treasury', apt: 'anger',
    text: 'When his father took Asculum, some of the plunder did not reach the treasury. It has turned up at Felix’s country house: hunting nets, forty books, and a gold dinner service. He says that he thought the nets were his. He says it with his thumbs in his belt, and half the gallery is sighing.',
    who: [W('His father’s old quartermaster', 'old2', 'One eye, a stick, and a soldier’s back. He is staring at Felix’s boots, which are very good. He was discharged without his bounty eleven years ago. He has not forgotten the date.',
      ['Ask about the nets', 0, 'He describes the nets. They were nets.'],
      ['Ask what the men were paid that year', 2, '“Nothing, sir,” says the quartermaster. “We were told there was nothing left.” He goes on looking at the boots. The plain men look at them as well.'],
      ['Ask him if he is bitter', -1, '“Yes, sir,” he says. It does you no good at all.']),
    W('Felix himself', 'felix', 'He has asked to be heard, which he need not have. He is smiling. He has never in his life been bored in public, and has answered everything so far by mentioning a battle.',
      ['Ask him about the battle', -2, 'He tells them. There are elephants in it. At the end some of the jury clap.'],
      ['Ask which of the forty books he has read', 2, 'He laughs, and then stops, because he has just seen that you mean to wait. The silence goes on. “The one about horses,” says Felix.'],
      ['Read him the inventory, item by item', 1, 'By the ninth spoon he has stopped smiling. By the thirtieth he looks, for the first time, about nineteen.'])],
    lines: { law: 'You read the statute. In the gallery someone calls out to ask if Felix is married.', tears: 'You speak of the treasury, stripped and weeping.', anger: '“He is not a thief,” you say. “He is something newer. He is a man who has never been told that anything was not his.”' } },
  naso: { role: 'accuse', name: 'Two thousand clubs', base: -4, charge: 'breaking up an election with a mob', apt: 'tears',
    text: 'On voting day a wooden bridge was thrown down with people on it. Naso says that wood is wood. There are two thousand of his friends in the Forum this morning. They have brought their lunch, and have been told to look interested.',
    who: [W('A man who was on the bridge', 'man1', 'He is favouring one arm, which was broken. He keeps glancing at the crowd, and each time his voice gets smaller. He lives, you happen to know, three doors down from one of them.',
      ['Press him for names', -2, 'He says that he slipped. He has a family. You ought to have thought of it.'],
      ['Go and stand between him and the crowd', 2, 'You do not say anything. You only move, so that he cannot see them, and he can see you. He takes a breath, and tells it from the beginning, and names eleven men.'],
      ['Ask which arm he writes with', 1, '“This one,” he says. He is a clerk. He was a clerk.']),
    W('A carpenter', 'old2', 'He built the bridge. He has been told that it is his fault, and that he may be charged. He is a slow, careful man, and he has brought a piece of it.',
      ['Ask to see it', 2, 'He holds it up, end on. It has been sawn half through, and rubbed with mud to hide the cut. He runs his thumb down it. He looks as if someone had hurt a dog of his.'],
      ['Ask how many bridges he has built', 1, '“Thirty-one,” he says. “This is the first that fell down.”'],
      ['Say that nobody is blaming him', 0, '“They are, though, sir,” says the carpenter.'])],
    lines: { law: 'You define a mob. The mob enjoys it, and joins in.', tears: 'You give them the list of the hurt: name, trade, street. You read it quite slowly. The crowd at the back stops eating.', anger: 'You shout. They are better at it than you are, and there are two thousand of them.' } },
  facundus: { role: 'accuse', name: 'The house on the hill', base: -12, charge: 'taking a gift from a man he was defending', apt: 'anger',
    text: 'Advocates may not be paid. It is an old law, and everyone is very tactful about it. Facundus has just bought the finest house on the Palatine, for three and a half million, on a loan from a client whom he had got off a murder that spring. He is going to defend himself. He has sold tickets.',
    who: [W('The client who lent the money', 'man1', 'Plump, pleased, and rather proud of the connection. He says “my friend Facundus” as other people touch wood. He has not grasped that he is evidence.',
      ['Ask when he expects to be paid back', 2, '“Oh,” says the client, and laughs comfortably, “<i>that</i>.” Facundus shuts his eyes.'],
      ['Ask whether he did the murder', -1, 'Everybody is shocked. He was acquitted. Some of the same jurors acquitted him.'],
      ['Ask him what his friend is like', 0, 'He is a delightful man. You have never heard such stories. He would tell them all if you let him.']),
    W('Facundus himself', 'facundus', 'He has put himself on the stand, and is standing in the good light. He has forty answers ready to forty questions, and is hoping you will ask any of them.',
      ['Ask him any of them', -2, 'It is a triumph. It will be published. You are in it, as “my young friend”.'],
      ['Ask what the house cost, and nothing else', 2, '“Three and a half million,” says Facundus. “But consider…” “Thank you,” you say, and sit down. He is left up there, with the whole of the answer inside him.'],
      ['Praise him', 1, 'You praise him for a good five minutes. He can feel that something is wrong, and cannot bring himself to stop you.'])],
    lines: { law: 'You argue law against Facundus. It is brave. People will say so at the funeral.', tears: 'Nobody has ever wept for a tenant of the Palatine.', anger: '“He told us that he saved the Republic,” you say. “I should like to know what he charged.”' } },
  rufinus: { role: 'accuse', name: 'The profits of the lists', base: -14, charge: 'selling the goods of the condemned to his friends', apt: 'tears',
    text: 'When Rufinus had his lists of the dead nailed up, their houses were sold at auction. A freedman of his bought an estate worth six million for two thousand. There were no other bidders. There had been one, and he was on the next list.\n\nNobody has ever dared to bring it to court. The benches are packed, and so quiet that one can hear the pigeons.',
    who: [W('Goldie, his freedman', 'man6', 'Curled hair, scent, and a cloak that cost more than the jury. He is chewing something. In thirty years nobody has asked him a question that he had to answer.',
      ['Ask what he paid for it', 2, '“Two thousand,” says Goldie, and goes on chewing. Then he hears the quiet. He looks round for Rufinus, and Rufinus is looking at the pigeons.'],
      ['Ask if he is ashamed', -1, 'He gives it some thought. “No,” he says.'],
      ['Ask who else was at the auction', 1, '“Nobody came,” says Goldie. “You would have to ask them why.” Several men on the jury could tell him.']),
    W('The widow', 'woman2', 'Sixty, in a mended dress. Her house was the one with the lemon trees. She has not come for the money. She has been waiting nineteen years for somebody to say her husband’s name out loud in this place.',
      ['Ask what the house was worth', 0, 'She has no idea. It had lemon trees.'],
      ['Say her husband’s name', 2, 'You say all three of his names, and his office, and the day. She puts her hand over her mouth. Along the benches an old man stands up, and then another one, until there are more standing than sitting.'],
      ['Ask her to forgive Rome', -2, '“Why?” she says.'])],
    lines: { law: 'You show that the lists were closed on the first of June, and that he was killed on the ninth. It was never legal. It was only never mentioned.', tears: 'You read the list. You do not read all of it. You get as far as the Cs.', anger: 'You call him a butcher. He nods, as one does to a fact.' } },
  // the sons of dead men bring this one (see heir.js)
  knife: { role: 'accuse', name: 'One of the twenty-three', base: -8, charge: 'the murder of your father', apt: 'tears',
    text: 'He is a former quaestor, forty years old, with a stoop. Your father pardoned him, and then got him his job. He says that it was not a murder. He says that there is no law against killing a tyrant, and that there is a statue to the last man who did.\n\nHe struck the fourth blow. The doctor thinks that it was the second that mattered.',
    who: [W('Your father’s doctor', 'old1', 'He has the list of the wounds with him, in his own small hand. There are twenty-three. He is a truthful man, and will answer exactly what he is asked, however much he may dislike it.',
      ['Ask which of them killed him', -2, '“The second,” he says. “Between the ribs.” The accused breathes out. He was the fourth.'],
      ['Ask how many were in the back', 2, '“Nineteen,” says the doctor. He does not lift his eyes from the paper. A senator in the front row, who has a statue of a tyrant-killer in his hall, is seen to swallow.'],
      ['Have him read all twenty-three', 1, 'It takes a long time. By the twelfth, there are men on the jury counting them on their own bodies.']),
    W('The accused', 'man4', 'He has a noble expression, and has practised it. But he has not slept, and he does not look at you. He looks at your face when he thinks you are not watching. You have your father’s ears.',
      ['Ask him to say why', -1, 'He says why. It is a good speech. There is a part about liberty that you would have liked in other circumstances.'],
      ['Ask what your father had said to him that morning', 2, 'It is a while before he answers. “He asked after my wife,” he says. “She had been ill.” And then he sits down, without being told to, and puts his face in his hands.'],
      ['Show him the toga', 1, 'You unfold it over the rail. It has gone brown. He looks at the holes, and you see him find his.'])],
    lines: { law: '“Either he was a tyrant,” you say, “and everything he did is void, and you, sir, were never a quaestor. Or he was not, and you are a murderer.” There is a pause. It was a rather good job.', tears: 'You do not make a speech. You tell them what he was like at breakfast.', anger: 'You tell him what is going to happen to him, and it is not a legal argument, and everyone there believes you.' } },
  // ---------- the man who got in, when it should have been him ----------
  ambitus: { role: 'accuse', name: 'The bought election', base: 2, charge: 'buying his election', apt: 'law',
    text: 'He has your chair. He has not sat in it yet; he takes it up in the spring. Until then there is a law, which says that a man who buys an election shall lose it, and that the next man on the list shall have it.\n\nYou were the next man on the list. The jury knows that as well as you do, and is waiting to see whether you will mention it.',
    who: [W('A baker from the Subura', 'man3', 'He has flour to the elbows, and has come without changing. He has a new oven. Everybody in the street has been to look at it. He keeps saying “the oven” to himself, under his breath, as if he were practising.',
      ['Ask him how much bread it bakes', 2, '“Four hundred,” he says, brightening, “and the old one did ninety.” You ask when he bought it. He tells you the day. It was the day before the vote. He is still smiling when he hears it.'],
      ['Tell him that you know who paid for it', -1, '“My brother-in-law,” says the baker, much relieved. That was what he had been practising.'],
      ['Ask how he voted', 0, '“In secret,” says the baker, with dignity.']),
    W('The man who kept the third basket', 'old2', 'An old clerk with a very straight back. He has kept that basket for thirty years. He has been asked whether anything was put into it that ought not to have been, and he has gone a dark red; but he is not looking at the accused. He is looking at the advocate who asked him.',
      ['Ask him whether he was bribed', -2, 'You see his face, and would give the whole case to have it back. Half the plain men know him. One of them has stood up.'],
      ['Say that nobody in Rome doubts his basket', 2, '“Thank you, sir,” says the old man. “I will say this, then. It was heavy. I have never known it so heavy. And I’ll tell you another thing: they were all in the one handwriting.”'],
      ['Ask how many tablets were in it', 1, 'He knows. He knows it to the last one. It is rather more than there are voters in that tribe, and you leave the jury to find that out for itself, with its fingers.'])],
    lines: { law: 'You read them the law. It is quite short. You read it again, more slowly, and stop at the place where it says what is to be done; and then you sit down, without having once mentioned who was next on the list.', tears: 'You talk about the old men who walked in from the hills to vote, and what their votes were worth by the time that they got there.', anger: 'You tell them what a vote cost this year. You tell them what a pig cost. You ask them whether they had known that they were cheaper.' } },
  self: { role: 'self', name: 'Rome against you', base: 0, text: 'You have been in this court a good many times, and always at the other end of it. From here one notices how low the bench is. They are reading out what you did. It takes longer than you would have thought, and the worst of it is that it is very well put.', apt: 'none', lines: { law: 'You go through the charges one after another, and where you can answer them you do. Where you cannot, you go through them rather faster.', tears: '“I have given Rome my youth,” you say. “I am told I have some of it left, and that you may take it.”', anger: '“Ask yourselves,” you say, “whether you are here because I did these things, or because I was seen to do them by a man whom nobody had asked to look.”' } },
};
/** Who is called when it is he who stands accused, by what he did. */
const AGAINST_HIM = {
  money: W('Your old quartermaster', 'man2', 'He has beautiful handwriting, and has brought a great deal of it. He is unhappy. He served two years with you, and you once carried his pack across a river. He would rather be anywhere else.',
    ['Say that the handwriting is forged', -2, 'He looks up at you. He had left some things out, for your sake. He turns back a page, and begins to put them in.'],
    ['Ask about the river', 2, '“Oh, <i>sir</i>,” he says, and then he tells them about the river, and there is no stopping him. When Corvinus gets him back to the accounts, nobody is listening to the accounts.'],
    ['Ask what “sundries” means', 0, '“Sundries,” says the quartermaster, wretchedly, “are sundries.”']),
  votes: W('A gentleman who arranges things', 'man5', 'Well fed, softly spoken, and sorry to be a trouble to anyone. He held the money. He has held a good deal of money, for a good many people, and is looking along the jury with a small professional smile.',
    ['Ask him who else he has worked for', 2, '“Well,” he says, and takes out a little book, and wets his thumb. There is a sudden outbreak of coughing on the senators’ benches. Corvinus, who has nothing to fear, looks round in real bewilderment.'],
    ['Say that you never met him', -1, '“Never met, sir,” he agrees warmly. “All done by your man. As you very wisely said at the time.”'],
    ['Ask what he was paid for coming here', 1, '“Expenses,” he says. He says what they came to. It is a good horse.']),
  blood: W('A man from the town', 'old2', 'He has come eleven hundred miles to say this. He has learned it in Latin, by heart. He holds on to the rail with both hands, and does not look at you, because he is afraid of what he will do.',
    ['Question his Latin', -2, 'He begins again, from the beginning, more slowly. You would give a province to have kept your mouth shut.'],
    ['Let him speak, and ask nothing', 2, 'It takes him as long as it takes. When it is over, you stand up and say that every word was true, that it was war, and that you think of it. It is not a defence. It is not what they had expected, either.'],
    ['Ask how many Romans died before the walls', 1, '“I do not know,” he says. “We did not count yours.” It is an answer that cuts both ways, and some of it goes yours.']),
  boxes: W('The porter who carried the box', 'man3', 'Enormous, honest, and unhappy in shoes. It took him and his brother to lift it. He has been asked what was in it, and has said “dates” because that is what he was told.',
    ['Ask whether he saw inside it', 2, '“No, sir,” says the porter. “It was dates.” He says it again, louder, to be helpful. You sit down while you are ahead.'],
    ['Say that no box ever came', -1, '“It did, sir,” says the porter, distressed. “I put it down on your foot, sir. You said a word.”'],
    ['Ask how his brother is', 1, 'His brother is much better. The plain men are glad to hear it. Corvinus asks what this has to do with anything, and is hissed.']),
  clerk: W('A clerk of the treasury', 'man2', 'He has two carts of documents in the street, and has numbered them. He is a man who has waited all his life for somebody to be interested.',
    ['Ask to see all of them', 2, 'They are brought in. It gets hot. By the second hour the jury hates him, and Corvinus, and paper; and nobody has yet reached the part about you.'],
    ['Wave them all away', -1, '“Perhaps just number four,” says the clerk. It is, of course, number four.'],
    ['Ask what he makes of it himself', 0, '“It is not for me to say,” says the clerk, in a way that says it.']),
  friend: W('A man you dined with last week', 'old1', 'He is on their side of the court. He explains to the jury that he has always been fond of you, and that it gives him no pleasure. It is giving him some. He owes you four hundred in silver.',
    ['Remind him of the four hundred', 1, 'He pays you, then and there, out of a purse he should not have had with him, and everybody wonders who filled it.'],
    ['Ask him to repeat what he said at dinner', 2, 'He turns purple. What he said was about Corvinus, and Corvinus’s sister. You do not say what it was. You only wait, looking interested.'],
    ['Say that he was never your friend', -1, '“No,” he says sadly to the jury. “You see how he is.”']),
};
const kindOf = (what) => (/extortion|bribes in|treasury/i.test(what) ? 'money' : /election|jury/i.test(what) ? 'votes' : /sack|massacre/i.test(what) ? 'blood' : /king/i.test(what) ? 'boxes' : 'clerk');

/** How to begin. */
const OPENINGS = {
  defend: [['law', 'Begin with the facts', 'Slow, clear, and it pleases the senators', 'You tell them what happened, in order, and leave out nothing except what you think of it.'], ['tears', 'Begin with the man', 'Make them see him before they judge him', 'You put your hand on your client’s shoulder, and keep it there while you talk. He is shaking. You let them see that too.'], ['anger', 'Begin with whoever brought the charge', 'The plain men like a fight', 'You ask why we are here. You do not mean it kindly, and you look at the other bench while you say it.']],
  accuse: [['law', 'Begin with the facts', 'Slow, clear, and it pleases the senators', 'You lay it out for them like a man laying a table. Nothing is out of place, and by the end there is only one empty chair.'], ['tears', 'Begin with those who were hurt', 'The plain men have been hurt themselves', 'You do not mention the accused for a quarter of an hour. When you do, they have been waiting for it.'], ['anger', 'Go straight for the throat', 'A risk, with the senators', '“You know him,” you say. “That is the difficulty. You have all known for years.”']],
  self: [['law', 'Begin with the charges', 'As if they were about somebody else', 'You read them out yourself, before Corvinus can, in the voice of someone checking a laundry list.'], ['tears', 'Begin with Rome, and what you have done for it', 'Knights and plain men', 'You talk about the winter, and the road, and the men. You do not say that you were cold. You say that <i>they</i> were.'], ['anger', 'Begin with Corvinus', 'He has waited years for this. Say so', '“He gets up before dawn to hate me,” you say. “I should like it noted that I have never kept him waiting.”']],
};
/** What the other side does when it is going badly for them, or well. Each: [what he does, then three answers as for a witness]. */
const BLOWS = {
  corvinus: [['Corvinus gets up, with no notes and no shoes. “I do not ask you to like me,” he tells the jury. “I ask you what your fathers would have done. You know the answer. I can see it on your faces.”',
    ['“My father would have let him finish, and gone to lunch.”', 1, 'It gets a laugh, and a laugh was what was needed. Corvinus waits for it to be over, with contempt. But it takes some time to be over.'], ['Say that your fathers would be ashamed of his feet', -1, 'Nobody laughs. He walked to Spain on those feet.'], ['“They would have asked for proof. So do I.”', 2, 'You say it quietly, and sit down again. Three old senators nod before they can stop themselves.']],
  ['Corvinus reads out a letter. It is private. He reads it very fairly, in a flat voice, without any expression, and it could not be worse if he sang it.',
    ['Ask how he came by it', 2, 'He is honest. That is what is wrong with him. “It was stolen,” says Corvinus, “and brought to me.” You repeat the word “stolen”, and that is all that anyone remembers of the letter.'], ['Say that it is a forgery', -1, '“It is not,” says Corvinus simply; and as he has never told a lie in his life, that is that.'], ['Look at the ceiling', 0, 'It is a perfectly good ceiling.']]],
  facundus: [['Facundus rises, and settles his toga, and the jury settles too, as people do when the music begins. He speaks for an hour. There is a passage about an owl. You catch yourself nodding.',
    ['Clap when he has finished', 2, 'You applaud him, warmly, like a man at the theatre. After a moment so does the jury. And it occurs to them all, at the same time, that they have been at the theatre.'], ['Answer him point by point', -1, 'He had no points. You spend an hour looking for them, and he watches you do it with great sympathy.'], ['“I noticed the owl. I did not notice the evidence.”', 1, 'Facundus bows. He wishes he had said it, and later he will have.']],
  ['Facundus stops in the middle of a sentence, overcome. He turns away. He presses a corner of his toga to his eyes. There is not a sound in the court.',
    ['Offer him a handkerchief', 2, 'You cross the whole floor to do it. It has, as it happens, a little onion on it already, and you hold that up, regretfully, for the jury to smell.'], ['Tell him to pull himself together', -1, 'There are cries of “Shame!” One of them is from your own side.'], ['Wait it out', 1, 'You wait. It is hard to weep for as long as that. After a while he has to peep.']]],
  // his own enemy, come to do it himself
  enemy: [['He has not hired anybody. He has come himself. He stands very close, and speaks only to you, as if there were nobody else in the court. He has been getting this speech ready for years, and he knows all of it by heart.',
    ['Speak only to the jury', 2, 'You turn your back on him, politely, and tell the front bench about the harvest that year. It leaves him talking to a toga. He gets louder. It does not help him.'], ['Answer him in the same way', -1, 'For half an hour the two of you might be alone in a room. When you look round, the jury is watching you both with the same expression. It is not a good one.'], ['“You have missed out the part about your wall.”', 1, 'Everybody in Rome has heard about it. He loses his place. It takes him some time to find it, and the clock goes on running.']],
  ['He asks for only one thing. He asks the jury to look at the two of you, side by side, and to say which of you Rome could better do without.',
    ['Go and stand next to him, so that they can see', 2, 'You do it at once, and straighten your toga, and wait. Somebody laughs. He is, you now find, rather the shorter. After that it is quite impossible to be solemn about it.'], ['“Neither.”', 1, 'It is a surprising answer. He looks at you quickly, sideways. Several of the jury write it down.'], ['Tell them everything that you have done for Rome', -1, 'It takes a good while. He counts it off on his fingers, for the jury to see, and yawns when he gets to the second hand.']]],
  other: [['The advocate on the other side is young, and has a rich father, and has been told to speak up. He calls you “this so-called orator”, and waits to see what you will do about it.',
    ['Correct his grammar', 1, 'It was the subjunctive. He goes on using it wrong for the rest of the afternoon, helplessly, and the jury has begun to look forward to each one.'], ['Call him something worse', -1, 'You do, and it is very good, and an old man on the front bench shakes his head at you, because the boy is someone’s son.'], ['Thank him, and go on', 2, 'You thank him. You go on. He stays standing up a little too long, and there is nowhere for him to put his hands.']],
  ['They bring in eleven character witnesses, one after another, each of them distinguished. They all say the same thing in the same words.',
    ['Say it along with the last one', 2, 'You know it by heart, by then. So does the jury. By the end of the sentence all of you are saying it together, except the distinguished man, who has stopped.'], ['Question all eleven', -1, 'It takes until dark. They are indeed all distinguished.'], ['“No questions.” Eleven times', 1, 'You say it a little more wearily each time. By the ninth, the knights are saying it for you.']]],
};
const CLOSINGS = { law: ['The law', 'Senators above all, and the knights'], tears: ['Pity', 'The plain men, and some of the knights'], anger: ['Anger', 'The plain men. The senators dislike noise'] };

const advocateFor = (c, role, id) => (role === 'self' ? (c.enemy && c.enemy.heat >= 45 && up(c, c.enemy.id) ? c.enemy.id : up(c, 'corvinus') ? 'corvinus' : 'other') : role === 'defend' ? (up(c, 'corvinus') && c.people.corvinus.rel < 25 ? 'corvinus' : 'other') : id !== 'facundus' && up(c, 'facundus') && c.people.facundus.rel < 40 ? 'facundus' : 'other');
/** A man who could use him, or a great man he could bring down, and whom he has not yet: the case's id, or null if there is nothing worth the day. */
export function caseFor(state, role, id) {
  const c = state.career, done = c.trials?.done || {}; if (c.trials?.last === state.turn) return null; // (one great trial in a season is enough for anybody)
  if (role === 'accuse') return CASES[id]?.role === 'accuse' && done[id] === undefined ? id : null;
  const open = Object.keys(CASES).filter((k) => CASES[k].role === 'defend' && done[k] === undefined); return open.length ? R.pick(state, open) : null;
}
const strength = (c) => c.crimes.reduce((n, k) => n + k.n, 0);
export function open(state, id) {
  const c = state.career, K = CASES[id], self = K.role === 'self', him = K.role === 'accuse' && CAST[id] ? c.people[id] : null;
  const base = self ? -8 - 3.6 * Math.min(12, strength(c)) : K.base - 12 - (him ? Math.max(-6, Math.min(10, (him.auct - 40) * 0.2)) : 0), side = self ? 1 : 0.55;
  const lean = { sen: base + side * (c.auct - 35) * 0.3, kni: base + side * ((c.auct - 35) * 0.12 + (up(c, 'crassipes') ? c.people.crassipes.rel * 0.12 : 0)), men: base + side * (c.pop - 35) * 0.3 };
  if ((c.jury || 0) > state.turn) for (const p in lean) lean[p] += 11; // (a praetor of his has chosen them)
  if (c.named?.true === 1) lean.sen += 5; if (c.named?.mercy === 1) lean.men += 4;
  let who = K.who; if (self) { const kinds = [...new Set([...c.crimes].sort((a, b) => b.n - a.n).map((k) => kindOf(k.what)))]; for (const k of ['friend', 'clerk']) if (kinds.length < 2 && !kinds.includes(k)) kinds.push(k); who = kinds.slice(0, 2).map((k) => AGAINST_HIM[k]); }
  const foe = advocateFor(c, K.role, id);
  return { id, role: K.role, foe, who, lean, step: 0, shown: null, blow: R.pick(state, [0, 1]) };
}
export const STEPS = 5;
export const share = (lean) => 1 / (1 + Math.exp(-lean / 15));
/** How they would vote this minute: { mine, theirs, by }. */
export function tally(T) { const by = {}; let mine = 0; for (const p in PANELS) { by[p] = Math.round(PANELS[p].seats * share(T.lean[p])); mine += by[p]; } return { mine, theirs: JURY - mine, by }; }
/** What can only be done in the last speech by the man in the dock himself. */
function stunts(state, T) {
  const c = state.career, out = []; if (T.role !== 'self') return out;
  if (c.rec.won >= 3) out.push(['scars', 'Open your tunic, and show them the scars', 'All of them are in front', `You undo the brooch. There is a gasp from the gallery. You tell them where you got each one, and what the man on your left was called. There are ${Math.min(9, 2 + Math.floor(c.rec.won / 2))}, and none of them are in the back.`, 17]);
  const young = c.children.find((k) => !k.dead); if (young) out.push(['family', `Send for ${young.name}`, 'In mourning, with uncombed hair. It is an old trick', `${young.name} comes in, in black, holding ${c.wife ? c.wife.name : 'your mother'}’s hand, and does not cry, and says in a clear voice, “Are these the men?” You had not rehearsed that. Nobody could have.`, 15]);
  return out;
}
/** What there is to be decided now: { kind, name, face, look, options: [{ label, hint }] }. */
export function now(state, T) {
  const K = CASES[T.id], c = state.career; if (T.step === 0) return { kind: 'open', title: 'You speak first', face: null, look: '', options: OPENINGS[T.role].map(([, label, hint]) => ({ label, hint })) };
  if (T.step === 1 || T.step === 2) { const w = T.who[T.step - 1]; return { kind: 'witness', title: w.name, face: w.face, look: w.look, options: [...w.asks.keys()].map((i) => ({ label: w.asks[order(T, i)][0], hint: '' })) }; }
  if (T.step === 3) { const b = (BLOWS[T.foe] || BLOWS.enemy)[T.blow]; return { kind: 'blow', title: T.foe === 'other' ? 'The other side' : CAST[T.foe].call, face: T.foe === 'other' ? 'man1' : T.foe, look: b[0], options: [0, 1, 2].map((i) => ({ label: b[1 + order(T, i)][0], hint: '' })) }; }
  return { kind: 'close', title: 'You get up again', face: null, look: 'The water clock is refilled. After this they vote.', options: [...Object.entries(CLOSINGS).map(([k, [label, hint]]) => ({ label, hint: K.apt === k ? 'This case was made for it' : hint, apt: K.apt === k })), ...stunts(state, T).map(([, label, hint]) => ({ label, hint, apt: true }))] };
}
/** The answers are not always in the same order, or one would learn which to press. */
const order = (T, i) => (i + (T.id.length + T.step * 2 + T.blow) % 3) % 3;
const move = (T, d) => { const moved = {}; for (const p in PANELS) { const v = typeof d === 'number' ? d : d[p]; T.lean[p] = clamp(T.lean[p] + v, -70, 70); moved[p] = v; } return moved; };
/** Does the i-th of them. Returns { text, moved, well }. */
export function take(state, T, i) {
  const c = state.career, K = CASES[T.id], good = 0.76 + 0.055 * C.tongue(c), luck = 0.85 + R.rand(state) * 0.3; let text, moved, well = 0;
  const style = (k, n) => move(T, Object.fromEntries(Object.keys(PANELS).map((p) => [p, PANELS[p].likes[k] * n * good * luck])));
  if (T.step === 0) { const [k, , , said] = OPENINGS[T.role][i]; moved = style(k, 9); text = said; well = 1; }
  else if (T.step < 4) { const list = T.step === 3 ? (BLOWS[T.foe] || BLOWS.enemy)[T.blow].slice(1) : T.who[T.step - 1].asks, [, n, said] = list[order(T, i)]; if (T.step === 3) move(T, T.foe === 'other' ? -5 : -8); moved = move(T, n > 0 ? n * 8.5 * good * luck : n * 8.5); text = said; well = n; }
  else {
    const three = Object.keys(CLOSINGS), extra = stunts(state, T);
    if (i < three.length) { const k = three[i], apt = K.apt === k; moved = style(k, apt ? 23 : 12); text = K.lines[k]; well = apt ? 2 : 1; }
    else { const [k, , , said, n] = extra[i - three.length]; moved = k === 'scars' ? style('scars', n * 1.25) : move(T, n * good * luck * 0.9); text = said; well = 2; T.stunt = k; }
  }
  T.step++; return { text, moved, well };
}
/** The tablets are counted. Returns { mine, theirs, by, won, text }. */
export function verdict(state, T) {
  const c = state.career, K = CASES[T.id], by = {}; let mine = 0;
  for (const p in PANELS) { let n = 0; const s = share(T.lean[p] + (R.rand(state) * 8 - 4)); for (let k = 0; k < PANELS[p].seats; k++) if (R.rand(state) < s) n++; by[p] = n; mine += n; } // (a jury votes in secret, and one never quite knows)
  const won = mine >= NEED, out = { mine, theirs: JURY - mine, by, won, text: '' }; (c.trials ||= { done: {}, won: 0, lost: 0 }).last = state.turn; c.trials.done[T.id] = state.turn; c.trials[won ? 'won' : 'lost']++;
  if (c.voice < 6 && R.rand(state) < (won ? 0.5 : 0.35)) C.fx(state, { voice: 1 });
  if (T.role === 'defend') {
    if (won) { C.fx(state, { auct: 5, pop: 4, rel: { facundus: 3 } }); C.addClient(c, K.client); C.record(state, `Defends a man accused of ${K.charge}, and gets him off.`, 'good'); } else C.fx(state, { auct: -1 });
    out.text = won ? K.won : K.lost;
  } else if (T.id === 'knife') {
    if (won) { C.fx(state, { auct: 6, pop: 9 }); C.record(state, 'Has one of his father’s murderers condemned in open court.', 'good'); out.text = 'Condemned. He nods, as if someone had told him the time. The sentence is that no one in Italy may give him fire or water. He dies in Macedonia that winter, of nothing in particular.'; } else { C.fx(state, { auct: -3, pop: -2 }); out.text = 'Acquitted. He passes you on the steps, and stops, and seems about to say something. You are never sure whether you wanted him to.'; }
  } else if (T.id === 'ambitus') {
    const w = c.suitFor || {}, p = w.id ? c.people[w.id] : null, dirty = c.crimes.some((k) => /ribery at/.test(k.what)); delete c.suitFor;
    if (won) {
      C.fx(state, { auct: 4, pop: 2, rel: p ? { [w.id]: -30 } : {} }); if (p) { p.rank = Math.max(0, p.rank - 1); p.auct = Math.max(5, p.auct - 12); p.shamed = state.turn; } const o = OFFICES[rankOf(w.office)]; if (o && !c.elect && !c.post) { c.elect = { office: w.office, from: state.turn + (4 - C.seasonOf(state)) }; if (c.missed) delete c.missed[w.office]; }
      C.record(state, `Has ${w.name || 'the man who beat him'} condemned for buying the vote, and takes his place.`, 'good'); out.text = `Condemned. ${w.call || 'He'} gets up, and looks round for his friends, and there is a good deal of room on that bench. The praetor turns over the list, puts his finger on the next name, and reads it out.\n\nIt is yours.${dirty ? ' You notice that Corvinus has not gone home with the others. He is still in his seat, looking at you, and thinking about the word “next”.' : ''}`; if (dirty) C.fx(state, { crime: ['Bribery at an election', 1] });
    } else { C.fx(state, { auct: -4, pop: -1 }); C.record(state, `Accuses ${w.name || 'the man who beat him'} of buying the vote. He is acquitted.`, 'bad'); out.text = 'Acquitted. So now you have lost it twice, and the second time with the whole city watching. There is a song about it by the evening. It is quite a short song, because so little rhymes with your name.'; }
  } else if (T.role === 'accuse') {
    const p = c.people[T.id], n = CAST[T.id].call;
    if (won) { C.fx(state, { auct: 9, pop: 8, rel: { [T.id]: -45 } }); p.auct = Math.max(5, p.auct - 18); p.pop = Math.max(3, p.pop - 8); p.shamed = state.turn; C.record(state, `Prosecutes ${CAST[T.id].name} for ${K.charge}, and wins.`, 'good'); out.text = `Convicted. ${n} pays a fine that would buy a street, and looks at you while it is being counted. Tomorrow your name will be in the mouth of everyone in Rome, and in his.`; }
    else { C.fx(state, { auct: mine > 30 ? 1 : -3, pop: 3, rel: { [T.id]: -30 } }); C.record(state, `Prosecutes ${CAST[T.id].name}, who is acquitted.`); out.text = mine > 30 ? `Acquitted, by ${NEED - mine} ${NEED - mine === 1 ? 'vote' : 'votes'} that somebody must have paid for. Everyone knows what each of them cost. ${n} will not forget it, and nor will Rome.` : `Acquitted, easily. ${n} thanks the jury, and then, with great courtesy, thanks you.`; }
  } else {
    const n = strength(c); c.crimes = []; c.suit = null;
    if (won) { C.fx(state, { auct: 6, pop: 5, rel: { corvinus: -8 } }); C.record(state, 'Is prosecuted, defends himself, and is acquitted.', 'good'); out.text = T.stunt === 'family' ? 'Not guilty. You go home together by the back streets, the three of you, eating fried chickpeas out of a leaf.' : 'Not guilty. Corvinus stands looking at the jars for some time, as if they might change their minds. Then he goes home, on foot, to begin again.'; }
    else { C.fx(state, { purse: -(250 + 110 * n), auct: -9, pop: -3 }); C.record(state, 'Is prosecuted, and convicted.', 'bad'); if (c.purse < 0) { const d = Math.round(-c.purse); c.purse = 0; C.fx(state, { debt: ['bankers', d] }); } out.text = 'Guilty. The fine is read out for some time. Corvinus does not smile. He nods to you, once, like a man who has finished a piece of carpentry.'; }
  }
  return out;
}
export const chargeOf = (state, T) => (T.role === 'self' ? [...new Set(state.career.crimes.map((k) => k.what.toLowerCase()))].slice(0, 3).join('; ') : CASES[T.id].charge);
export const clientName = (id) => CLIENTS.find((k) => k.kind === CASES[id].client)?.name;
