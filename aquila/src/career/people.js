// The people of a career: who the player can be, the great men he climbs past, the friends who climb with him, and what his house can hold.
// Everyone here is invented. Some of them have read the lives of real ones very closely.

/** Where he comes from. Each start asks for a different climb. */
export const STOCKS = {
  old: { name: 'An old name, an empty strongbox', text: 'Your family has given Rome four consuls and, lately, nothing but debts. Doors open for you. Then the creditors follow you through them.',
    gives: { auct: 16, pop: 6, purse: 350, debt: 1200 }, short: 'patrician' },
  knight: { name: 'New money', text: 'Your father sold grain, then sold more grain, then bought a seat near the front at the theatre. Rome will take your silver and remember where it came from.',
    gives: { auct: 5, pop: 10, purse: 1700, debt: 0 }, short: 'son of a knight' },
  soldier: { name: 'The first of your name', text: 'A farm at Arpinum, a grandfather who fought at Numantia, and no ancestor worth a wax mask. The soldiers like you already. Nobody else has heard of you.',
    gives: { auct: 4, pop: 16, purse: 600, debt: 0, sword: 1 }, short: 'new man' },
};
/** What a man is called in the record who has only his father to thank. */
export const HEIR = { short: 'his father’s son' };
export const FORENAMES = ['Gaius', 'Lucius', 'Marcus', 'Publius', 'Quintus', 'Titus', 'Gnaeus', 'Aulus', 'Decimus', 'Servius'];
export const FAMILIES = ['Marcius', 'Valerius', 'Horatius', 'Aurelius', 'Licinius', 'Hostilius', 'Fulvius', 'Caelius', 'Volusius', 'Tarquitius'];
export const SURNAMES = ['Aquila', 'Varro', 'Rex', 'Corvus', 'Severus', 'Lentulus', 'Ahala', 'Longus', 'Drusus', 'Niger'];

/** The ladder. seats: how many are elected; min: the age at which a man may take it up. */
export const OFFICES = [
  { key: 'none', name: 'Private citizen' },
  { key: 'tribune', name: 'Military tribune', short: 'Tribune', text: 'A young man with a borrowed sword and men who know better than he does.' },
  { key: 'quaestor', name: 'Quaestor', short: 'Quaestor', min: 25, seats: 8, field: 11, text: 'Keeps a governor’s accounts and, if the governor is wise, his secrets. It carries a seat in the Senate for life.' },
  { key: 'aedile', name: 'Aedile', short: 'Aedile', min: 28, seats: 2, field: 5, text: 'Streets, drains, markets and the games. The games are at your own expense, and nobody ever remembers the drains.' },
  { key: 'praetor', name: 'Praetor', short: 'Praetor', min: 31, seats: 4, field: 7, text: 'A year on the judge’s chair, then a province and an army of your own.' },
  { key: 'consul', name: 'Consul', short: 'Consul', min: 34, seats: 2, field: 5, text: 'One of the two men who are Rome for a year. After it, the greatest commands there are.' },
];
export const rankOf = (key) => OFFICES.findIndex((o) => o.key === key);

/** The electors, by what they care about. */
export const BLOCS = {
  fathers: { name: 'The great houses', text: 'They vote for auctoritas, and for whoever dined with them last.' },
  knights: { name: 'The knights', text: 'Bankers and tax farmers. They like a man who pays his debts, or who owes them enough.' },
  city: { name: 'The city crowd', text: 'Popularity, bread and lions.' },
  country: { name: 'The country towns', text: 'Your clients, and their clients.' },
  soldiers: { name: 'The old soldiers', text: 'They remember who won, and who was at the front.' },
};
/** How much each bloc weighs. The upper offices are filled by the centuries, where a rich man’s vote is counted first. */
export const WEIGHTS = {
  quaestor: { fathers: 0.18, knights: 0.16, city: 0.26, country: 0.24, soldiers: 0.16 },
  aedile: { fathers: 0.15, knights: 0.15, city: 0.36, country: 0.22, soldiers: 0.12 },
  praetor: { fathers: 0.28, knights: 0.26, city: 0.14, country: 0.16, soldiers: 0.16 },
  consul: { fathers: 0.3, knights: 0.26, city: 0.12, country: 0.14, soldiers: 0.18 },
};

/** The great men, and one great lady. mind: what they stand for. face: which portrait (see portraits in pictures.js). */
export const CAST = {
  corvinus: { name: 'Lucius Domitius Corvinus', call: 'Corvinus', epithet: 'the conscience of the Senate', rank: 2, auct: 44, pop: 12, money: 45, rel: -10, mind: 'the old order',
    text: 'Gets up before dawn to disapprove of things. He is honest, brave and never wrong, and he has had enemies who were easier to forgive.' },
  crassipes: { name: 'Marcus Vibius Crassipes', call: 'Crassipes', epithet: 'the richest man in Rome', rank: 3, auct: 40, pop: 24, money: 100, rel: 10, mind: 'silver',
    text: 'Owns a fire brigade. It arrives quickly and negotiates before it unrolls the hoses. He will lend to anyone he expects to need.' },
  felix: { name: 'Gnaeus Sertorius Felix', call: 'Felix', epithet: 'the boy general', rank: 1, auct: 26, pop: 46, money: 50, rel: 5, mind: 'glory',
    text: 'Raised a legion on his father’s farms at twenty-two and has not lost since, a fact he does not leave to others to mention.' },
  naso: { name: 'Publius Rutilius Naso', call: 'Naso', epithet: 'the friend of the people', rank: 1, auct: 12, pop: 52, money: 20, rel: 0, mind: 'the street',
    text: 'Born to one of the oldest houses in the city and raised by the worst street in it. He can put two thousand men in the Forum by noon, and most of them have brought something heavy.' },
  facundus: { name: 'Marcus Annius Facundus', call: 'Facundus', epithet: 'the best voice in Rome', rank: 2, auct: 32, pop: 30, money: 35, rel: 8, mind: 'the law, and Facundus',
    text: 'There is no case he cannot win and no dinner he cannot describe himself winning it at.' },
  rufinus: { name: 'Quintus Cornelius Rufinus', call: 'Rufinus', epithet: 'the old lion', rank: 5, auct: 62, pop: 20, money: 60, rel: 0, mind: 'himself',
    text: 'Won three wars, buried four rivals and came home to find the Senate voting on his command. He is thinking about it.' },
  claudia: { name: 'Claudia Quinta', call: 'Claudia', epithet: 'who knows everyone', rank: 0, auct: 30, pop: 10, money: 40, rel: 12, lady: true, mind: 'her son',
    text: 'Twice widowed and in no hurry about a third. Half of what happens in the Senate is settled in her garden the evening before.' },
  drusus: { name: 'Decimus Claudius Drusus', call: 'Drusus', epithet: 'Claudia’s son', rank: 0, auct: 14, pop: 16, money: 20, rel: 20, young: true, mind: 'virtue',
    text: 'A grave boy with a famous ancestor who killed a tyrant. He has been told about it rather often.' },
};
export const RUNNERS = ['corvinus', 'crassipes', 'felix', 'naso', 'facundus'];

/** Those who might throw in their lot with him. fights: rides or walks beside him in battle, as this kind of man. */
export const COMPANIONS = {
  ferox: { name: 'Titus Ferox', role: 'First centurion', fights: 'legionary', wage: 6, loyal: 80, skill: 3, does: 'Your foot fights steadier: +4 nerve in any battle you lead.',
    text: 'Twenty-six years with the eagles. He has a scar for each and will tell you about the two that were your fault.' },
  dagomar: { name: 'Dagomar', role: 'Bodyguard', fights: 'noble', wage: 5, loyal: 75, skill: 3, does: 'Stands next to you in battle, and in worse places.',
    text: 'A Suebian the height of a door. He swore an oath to you over a dead horse. You have never found out whose horse it was.' },
  hermes: { name: 'Hermes', role: 'Secretary', wage: 4, loyal: 90, skill: 2, does: 'One more thing done each season in Rome.',
    text: 'Born in your father’s house, freed in his will. He writes faster than you talk and remembers what you should have said.' },
  labeo: { name: 'Titus Atius Labeo', role: 'Legate', fights: 'cavalry', wage: 10, loyal: 55, skill: 4, commands: 3, does: 'A fine general in his own right. Can lead an army without you.',
    text: 'The best officer you will ever have. He thinks so too, and he owes his start to Felix’s family, not yours.' },
  varenus: { name: 'Marcus Varenus', role: 'Master of horse', fights: 'cavalry', wage: 8, loyal: 70, skill: 3, commands: 2, does: 'Your cavalry hits harder. Your dinner bills do too.',
    text: 'Handsome, fearless, usually drunk, occasionally in that order. Soldiers would follow him anywhere, chiefly to see what happens.' },
  philon: { name: 'Philon of Kos', role: 'Physician', wage: 6, loyal: 70, skill: 3, does: 'One in five of your wounded returns to the ranks.',
    text: 'Washes his hands before he cuts, not after. The army finds this affected, and dies less.' },
  chelidon: { name: 'Chelidon', role: 'Who hears things', lady: true, wage: 7, loyal: 65, skill: 3, does: 'You learn what is coming, and what your rivals would rather you did not.',
    text: 'Kept accounts for a governor who went to prison. She did not. She has offered to look at yours.' },
  bostar: { name: 'Bostar', role: 'Captain of scouts', fights: 'lighthorse', wage: 5, loyal: 60, skill: 3, does: 'One more march each season for the army you lead.',
    text: 'A Numidian who surrendered to you, he says, because he was bored. Rides without a bridle and regards yours as a confession.' },
  sabinus: { name: 'Quintus Sabinus', role: 'Engineer', wage: 6, loyal: 75, skill: 3, does: 'Your siege works are ready a season sooner.',
    text: 'Once bridged a river in ten days to save an argument. He has opinions about gravel.' },
};
export const RETINUE_MOST = 8;

/** The brides. Each is an alliance first. */
export const BRIDES = {
  cornelia: { name: 'Cornelia', of: 'daughter of Rufinus’s cousin', dowry: 500, gives: { auct: 6 }, rel: { rufinus: 15, corvinus: 6, naso: -8 }, text: 'Reads Greek, laughs at the right moments, and has a cousin with an army.' },
  vibia: { name: 'Vibia', of: 'niece of Crassipes', dowry: 1400, gives: { auct: 1 }, rel: { crassipes: 22 }, text: 'Brings a dowry the size of a small war. She has read the contract. You should too.' },
  aelia: { name: 'Aelia', of: 'daughter of a tribune of the people', dowry: 200, gives: { pop: 9 }, rel: { naso: 12, corvinus: -8 }, text: 'The crowd knows her by name. She knows a good many of theirs.' },
};
export const SONS = ['Gaius', 'Lucius', 'Marcus', 'Publius'], DAUGHTERS = ['the Elder', 'the Younger'];

/** What a client can be. gives: each season; vote: what he is worth at the polls. */
export const CLIENTS = [
  { kind: 'baker', name: 'Eurysaces the baker', what: 'Nine ovens on the Via Labicana', gives: { purse: 14 }, vote: { city: 4 }, face: 1 },
  { kind: 'town', name: 'The town council of Arpinum', what: 'Hill farmers with long memories', gives: { purse: 6 }, vote: { country: 7 }, face: 4 },
  { kind: 'ship', name: 'Nauta of Ostia', what: 'Four ships, and shares in a fifth he will not discuss', gives: { purse: 26 }, vote: { knights: 4 }, face: 2 },
  { kind: 'poet', name: 'Catius the poet', what: 'Eats here most evenings', gives: { purse: -5 }, vote: { fathers: 2, city: 2 }, does: 'pop', face: 5 },
  { kind: 'vets', name: 'Old soldiers at Capua', what: 'Two hundred veterans on bad land', gives: { purse: 0 }, vote: { soldiers: 7, country: 2 }, face: 0 },
  { kind: 'banker', name: 'Oppius the banker', what: 'Sits by the Temple of Castor with a very small book', gives: { purse: 20 }, vote: { knights: 6 }, face: 3 },
  { kind: 'guild', name: 'The guild of fullers', what: 'You smell them before you see them; they all vote', gives: { purse: 4 }, vote: { city: 7 }, face: 6 },
  { kind: 'gauls', name: 'Troucillus of the Vocontii', what: 'A Gaul who became a citizen on Tuesday', gives: { purse: 10 }, vote: { country: 3 }, does: 'horse', face: 4 },
  { kind: 'trainer', name: 'Batiatus the younger', what: 'A school of thirty swordsmen, well fed', gives: { purse: 12 }, vote: { city: 3 }, does: 'guards', face: 7 },
  { kind: 'clerk', name: 'Verres, a scribe at the Treasury', what: 'He knows what everybody owes', gives: { purse: 5 }, vote: { fathers: 3 }, face: 2 },
  { kind: 'sicily', name: 'The people of Syracuse', what: 'You did not rob them. They were astonished', gives: { purse: 22 }, vote: { country: 3, knights: 2 }, province: true, face: 3 },
  { kind: 'greeks', name: 'The guild of actors at Athens', what: 'They will put up a statue. It will not look like you', gives: { purse: 9 }, vote: { city: 4 }, province: true, face: 5 },
];
/** What clients come asking for at the morning levee. */
export const FAVOURS = [
  { ask: 'His nephew has been arrested for a brawl. A word from you would do it.', cost: { auct: -1 }, yes: 12, no: -14, day: 0 },
  { ask: 'A bad season. He needs a loan, and you both know what that word means.', cost: { purse: -120 }, yes: 16, no: -12, day: 0 },
  { ask: 'A neighbour with a better lawyer has moved a boundary stone. Will you speak for him?', cost: {}, yes: 18, no: -10, day: 1 },
  { ask: 'His daughter is marrying. A gift from your hand would seat him above his brothers-in-law for life.', cost: { purse: -70 }, yes: 14, no: -8, day: 0 },
  { ask: 'He wants a contract to supply the army with boots. The boots are not good.', cost: { pop: -3 }, yes: 15, no: -9, day: 0, gives: { purse: 90 } },
  { ask: 'He would like to be seen walking behind you to the Forum. That is all. He has bought a toga for it.', cost: {}, yes: 10, no: -16, day: 0 },
];

/** What can be done to the house. show: what appears there when one walks round it. */
export const ROOMS = {
  garden: { name: 'The garden court', cost: 350, text: 'Columns, box hedges and a pool with a bronze boy in it.', does: 'Your family is content, and so are you: +1 auctoritas a year.' },
  dining: { name: 'The great dining room', cost: 450, text: 'Nine couches, and a floor painted with yesterday’s fish bones. It is the fashion.', does: 'Dinners cost a third less and please more.' },
  gallery: { name: 'The trophy hall', cost: 500, text: 'A long wall for other people’s shields.', does: 'What you bring home from the wars adds to your auctoritas when you stand for office.' },
  library: { name: 'The library', cost: 600, text: 'Eleven hundred scrolls. You have read the ones about generals.', does: 'You speak better, and learn a third faster from battles.' },
  guard: { name: 'The guardroom', cost: 400, text: 'Six cots, a rack of clubs, and a dog called Cato.', does: 'The street gangs think twice. So might other people.' },
  shrine: { name: 'The household shrine', cost: 300, text: 'The spirits of the house in bronze, with a fresh garland daily.', does: 'The gods, or the people who watch you pray to them, are kinder.' },
  baths: { name: 'The baths', cost: 800, text: 'Hot, warm and cold, and a floor you cannot stand on barefoot.', does: 'Twice a year someone tells you a secret in the steam.' },
  statue: { name: 'Your statue', cost: 900, text: 'Marble, and taller than you. The sculptor said he had left room for growth.', does: '+3 popularity, and Corvinus must walk past it.' },
};
