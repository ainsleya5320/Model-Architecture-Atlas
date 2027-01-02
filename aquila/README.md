# Aquila

An ancient-warfare game in the spirit of the classics of the genre. There are two ways to play it:

- **A career** (the main game): one ambitious man in the last century of the Republic, from borrowed
  sword to consul, and perhaps further than a consul should go.
- **The old campaign**: Rome as a whole, in 280 BC, against the world.

Both are played over the same turn-based map of Europe and the Mediterranean, and their **battles**
are fought in the third person, on horseback or on foot in the line, while you give orders to your men.

It is a rebuild of an earlier single-file prototype. The first two dozen towns of the
campaign come from that prototype; everything else was rewritten.

## A career

You are twenty-three, it is 100 BC, and nobody has heard of you. Choose one of eight faces, a name and a family
(old and broke, rich and new, or up from the ranks), and climb.

- **Offices.** Military tribune, quaestor (from 25), aedile (28), praetor (31), consul (34). A war
  record brings each age down a little. Losing an election is a setback, not the end.
- **Elections.** They are held in the autumn, between named men who canvass against you. Five blocs vote (the great houses, the knights,
  the city crowd, the country towns, the old soldiers), and each office gives them a different weight. Before the day you can promise a bloc
  something (it remembers), join forces with another candidate, or dig up something about him. On the day the blocs vote one after
  another, in an order drawn by lot, and between votes something happens and you choose what to do (`src/career/hustings.js`).
- **The civil war** (`src/career/civil.js`). When you cross into Italy the great men take sides, and go on changing them. Towns may open
  their gates; what you do to the first ones is remembered by the rest. When enough of Italy is yours the other man leaves Rome for a
  seat overseas. You enter the city, find ships, go after him, and choose one of three plans for a last battle, which is fought on the field.
  Three lost battles end you. A page of its own shows both sides, the three steps of the war, and how it has gone.
- **Seasons in Rome** give you a few days to spend: speak in the Forum, defend or prosecute, give
  dinners and games, canvass, buy votes (at your own risk), look for good men, stay at home.
- **Commands.** Office brings a province, towns and legions on the map, with orders from the Senate
  and a date by which you must come home. Dispatches, bounties and the war chest are yours to use
  or abuse, and there are people in Rome who keep count.
- **Protégés.** Up to four young men can be taken up and helped up the same ladder: quaestor, tribune of the people, praetor, consul. In spring and
  summer you put your name, your money or your soldiers on leave behind them; in the autumn they win or lose. A man in office can be asked for
  something once a season: money from the Treasury, a veto on a plot or a prosecution, a law that lengthens your command, a friendly jury, two
  legions. Each favour uses up some of what he owes you, and the rest wears off by itself, at a speed that depends on what sort of man he is, which you find out by
  having him to dinner. One who has finished paying may go over to a rival; one who has done too much for you may be prosecuted for it. They bring
  votes and senators with them, and take sides at the river.
- **Evenings by the fire.** In the province, or by the hearth at home, an evening can be spent with one of the companions. Each of the nine tells a story over several nights; what he makes of
  the answers decides whether he goes on with it. At the end he wants something, usually at a cost. A man who gets it is sworn: he will not leave, he passes to an heir, and what he is good for improves.
  Ferox steadies the foot and Varenus the horse in any battle the player leads, Sabinus hurries siege works, and Dagomar, once a battle, takes the blow that would have finished the player (not in a duel, and not a fall).
  Companions who dislike each other quarrel, and somebody has to settle it.
- **The marriage.** A wife looks after one thing of her own: the house, the accounts, the great houses or the streets, and is better at some than others. She writes to the province with matters that
  cannot wait, he can write back, and each of the three brides has a story in three chapters, which ends with the marriage a real one or an arrangement.
- **Dinners.** A dinner is played at the table. Up to three guests are seated, and how each pair of them gets on is worth seeing before the lamps are lit; the wine is chosen (strong wine loosens tongues, the host's too); then three courses, each
  something a guest says or something that happens, with the clue in how he looks. Over the last cup one thing may be asked of one of them: votes, money, peace, a good word for a protégé, or news. A guest may let slip what he would rather nobody knew,
  and that can be used on him, once. "Leave it all to the steward" settles an ordinary dinner in one step.
- **The enemy.** Once he holds office, one of the great who dislikes him may declare himself his enemy, in due form. The quarrel has a heat, and runs in chapters over years (a wall, a note in the Senate, a street too narrow for both, a book, an illness, a
  nephew in the camp, a year as consuls together) to one of five endings. He prosecutes in person if there is a trial, costs votes among his own sort, plots more, and is inherited by an heir.
- **The years** are named by their consuls: the player, his protégés, the great when they reach it, and otherwise two men nobody remembers.
- **Governing.** A quaestor, praetor or consul in a province chooses how hard to take from it, and hears what is brought before him: twelve cases,
  one at a time, each with a price. Goodwill keeps the towns quiet and sends you recruits, or does the opposite, and is settled on the day
  you leave.
- **Raiders.** Every command has a border, and bands come over it: they sit on a road near one of your towns, live off
  it and help themselves to the war chest, and go home after three seasons unless you catch them.
- **The Senate floor.** Laws come up for debate while you are in Rome. Six groups of senators, three hundred seats, are for,
  against or undecided. Pick a side (or stay away), speak three times, call in friends, and be answered by whoever leads the other side. Then they divide.
- **The courts.** Defend a stranger, prosecute a great man, or stand in the dock yourself. A trial is an opening, two witnesses,
  an attack from the other side and a last speech, before seventy-five jurors. What a witness looks like tells you which question to ask.
- **Years in office.** Aediles, praetors and consuls have business of their own. A consul can bring in up to six laws himself, and
  if the Senate throws one out he can take it to the people over its head, which works, and is not forgiven.
- **Plots.** Rivals who dislike you enough start things: slander, a client bought, a friend turned, stolen papers, debts called in, a knife.
  You may be warned in time, and you can start something yourself.
- **Ambitions.** You can set yourself an aim with a date on it. Keeping it pays; missing it is noticed.
- **A name.** What you choose in scenes adds up, and in the end people call you something for it, with its uses and its price.
- **Triumphs.** A propraetor or proconsul who has killed 160 of the enemy and taken a town (or 300 without one) may ask for one.
- **Two reputations.** Auctoritas is what the Senate thinks of you, popularity what the crowd does.
  Most things that please one annoy the other. A third number is how far your soldiers are yours.
- **Money.** Your own purse is separate from the army's. Debt is allowed, and remembered.
- **People.** Rivals and patrons with opinions of you; clients who bring votes and money and ask
  favours; a wife, children and a household; and up to eight companions, who can lead armies for you
  and who ride beside you in battle. They are drawn with their own faces, and they can be hurt, or lost.
- **Your house** can be walked through (WASD, E to use things, Esc to leave). It begins as four
  rooms and your ancestors' wax masks, and grows as you pay for it: a garden, a dining room, a
  trophy hall, a library, a guardroom, a shrine, baths, a statue. What you take in war hangs there.
- **The river.** When a command runs out you can go home and face your enemies in court, or keep the
  army. If you march, towns, legions and senators choose sides by how you have treated them. Win and
  you are dictator, which is harder to put down than to pick up. You rule by decree, a day at a time, and everything you do is
  muttered about. If enough people mutter there is a morning in March; if they get used to you, there is not.
- A war that nobody can win is ended by treaty, and a man who lives past sixty may not live much longer. There are eight endings.
- **Heirs.** Children grow up, marry, run up debts and go to war, and a man without a son can adopt one. A son takes after his father, and his son after him. When a life ends you may go on as an heir of nine
  or over (he is grown by the time he takes over), with the house, the debts, some of the household and the name. If his father was murdered, the men who did it are still about.
- Scenes with choices come up as you go, and six moments are played as cut scenes.

The rules are in `src/career/career.js`, the debates in `floor.js`, trials in `courts.js`, the dictatorship in `reign.js`, succession in `heir.js`, plots, ambitions and names in `intrigue.js`, protégés in `men.js`, the companions' evenings in `fire.js` (their words in `fireside.js`), the marriage in `marriage.js`, the province in `govern.js` (the scenes for both in `following.js`), dinners in `dinner.js`, the enemy in `enemy.js`, the consuls in `fasti.js`, the scenes in
`scenes.js`, `more.js` and `later.js`, the cast in `people.js`; none of
them touch the screen. `ui.js` draws the pages, `theatre.js`, `places.js`, `villa.js` and `cast.js`
build and light the rooms and people behind them, and `walk.js` is the walk through the house.
A career is saved apart from the old campaign. `node tools/career-test.mjs` plays whole lives, and `node tools/scenes-test.mjs`
tries every choice in the later scenes and every law from both sides.

## The campaign

You are Rome in 280 BC, with two towns. Hold fourteen of the thirty-seven chief cities to win.

- **Towns** pay tax and trade, grow, and can riot. Each has five works to build (farms, market, drill
  ground, walls, temple), a tax level, and a muster queue. Games and a grain dole buy a restless
  town's good humour for a season or two. Past the size of about five cities, a growing share of the income sticks to
  the fingers of governors and tax farmers.
- **Armies.** Units quartered in a town are its garrison, up to eight. Ordered out, they march as an
  army: men on the map who move along the roads from halt to halt (every road has at least one), can stop in open country, hold a road against all comers, and be attacked there. Foot cover
  two stages a season and horse three; a sea crossing takes two and cannot be broken. An army moves
  at the pace of its slowest unit, can be split, and can go back inside any of its own towns that
  has room. Two armies that meet fight a field battle with no walls on either side; the loser falls
  back towards home, or is destroyed if there is nowhere to go. An army can be given a destination
  more than a season off: it keeps marching each season, camps outside any town of yours it passes,
  and stops a march short of anything it would have to fight. Within a march of one of your towns
  its understrength units draw a few replacements a season (more with a better barracks);
  depleted units of a kind can be merged, and a general can be moved to another unit. Your towns
  that an enemy could reach within a season are marked on the map, and you are asked before the
  last garrison marches out of one. "Next army" (or Tab) steps through armies still waiting for
  orders. Every people raises line infantry,
  bowmen and horse of its own kind; on the field the bowmen form behind the foot and the horse on
  the wings.
- **Before you march.** Pick the men, then point at any place, or click it. The road they would take is drawn with a number at each halt, one for each
  season, and a card says what you give up by going (who is left to hold the town, whether anybody hostile could be in it, what
  happens to its order and its income, your orders if they could not be back in time, the pay) and what they will find (garrison, walls, armies near the road, a crossing in winter).
  Nothing moves until you press the button; right-click still marches at once. If there is no open road the card names whoever is in the way (`orders.js`).
- **Battles** can be led in person on the 3D field or settled by your officers. Leading in person
  uses the units actually present, at their real strength and experience, and the survivors are
  written back to the campaign. The ground matches the country (meadow, downland, hillside, woodland
  clearing, heath, a ridge, or the banks of a stream when the place is on one of the map's rivers) and the town stands behind its defenders: an open village, a palisade or a stone
  wall, according to what has been built. The fight is before the gate: walls make the defenders
  steadier, and beaten defenders run for it.
- **The ground.** Men and horses slow down and tire going uphill, and a man standing higher than his enemy strikes
  harder and is harder to hit. Bows and javelins carry further from above, a charge downhill hits harder, and
  a unit takes heart from having the slope of its enemy. Water slows everybody, breaks a charge and spoils a
  man's guard; the fords, where it runs white, are the places to cross. A ridge comes down to nothing at either end, so
  it can be gone round. The plan in the corner shows the height (paler is higher, with a line for every metre and
  a half), and with units picked out in the commander's view the pointer says how much higher or lower a place lies. An enemy
  who waits to be attacked picks the best ground near him and stays on it; one who attacks thinks twice about coming straight at yours.
- **Your own sword.** Blows chain: the next can follow about a third of a second after one lands, until your
  wind runs short, and a quick click is remembered. A blade that meets a shield springs back. On foot, Space
  barges the man in front with your shield and staggers him, unless he is on his guard and sets his feet; a man
  barged before is likelier to. Men learn a cut you repeat, so varied blows get
  through more often, and an enemy will barge you if you stand behind your shield too long (a red ring round
  the reticle warns of it). If you fall, the view goes to one of your units: click for another, Space to
  run the battle at three times the pace.
- **Sieges.** An army that arrives before an open town can assault it at once or camp before it. A
  walled town must be besieged: the army sits down outside, and after a season's work on ladders
  and engines it may storm. Each season the garrison thins and the walls count for less, and when the
  stores run out (two to six seasons, by walls and farms) the town yields without a fight. Until
  then the garrison may sally, and a friendly army may march to break the lines together with the
  garrison. Marching the besiegers away raises the siege. A besieged town earns little, builds
  nothing and musters no one.
- **Sieges with more than one power.** A town under siege by somebody else is not closed to you. If the besieger is your ally, your
  army can join the lines: the works go up twice as fast, either of you may lead the storm, both armies fight in it side by side, and the town goes to
  the ally with a share of the plunder and the gratitude for you. If the besieger is neither friend nor enemy, your army can camp nearby and wait, and takes the siege over if it is given up.
  If he is an enemy you can attack him in his lines, whoever owns the town. An ally can be asked to help with yours in the same way (Diplomacy, a promise to march).
- **Storming a wall.** A storm of a palisade or stone wall is fought at the wall itself. The
  garrison mans the walkway either side of the gate, with bowmen further along and a reserve in
  the street behind. The attackers' foot carry ladders up with them, two men to a ladder (one
  ladder for every seven or so of the foot; a ladder whose bearers fall lies where it dropped
  until someone takes it up). At the wall one man foots it and another walks it up; then the men file up behind it two abreast
  and go up hand over hand a few at a time, and the men at the top fight for a footing. The men on the wall drop
  stones on those who wait, who hold their shields over their heads (`ROOF` in `src/battle/sim.js`); you do the same
  under a wall by holding guard, at a cost in wind. Past some twenty ladders thrown down the stormers begin to lose heart. The wall
  stops arrows and javelins that do not clear it, a shut gate included. Attackers who hold the gateway from inside
  throw the gate open. Nobody rides at a wall, so the horse of both sides fight on foot. You can
  climb too: get down (E), then E at a ladder on its way carries it to the wall, and E at one that is
  up climbs it (E again, or a step back, stops; one thrown down can be taken up again at once); when you hold the wall
  you start on the walkway with your horse in the street.
- **How a garrison fights for its town** (`src/battle/walls.js`, both sides). As a ladder comes up, the three men nearest to its head step
  into it and bar it (two at a tower's bridge); when one is cut down it is some seconds before another takes his place, and that is the moment to
  get over. Men climb one behind another, and those who come over a tower's bridge push on instead of stopping to fight on it, so a tower puts
  about three times as many men on the wall as a ladder does. With a ram at the gate the reserve stays in the street behind it. A company that is
  driven off the wall with a quarter of its men left runs through the streets to the square (in a village, to the ground before the chief's hall), draws
  up there once more, and fights better for being in the middle of its own town. The enemy's does it on Normal and Hard, unless you have killed their
  chief; yours does it while you are on your feet. **H** gives up the wall before it comes to that: your foot and bowmen, or the units picked in
  the commander's view, go back to the square while they can still walk (`retire` in `walls.js`). Behind his own wall the enemy also hits a little harder on Normal and Hard (`HOMEARM` in `src/battle/sim.js`).
- **Siege engines.** Each season in the lines the besiegers' engineers build one thing, chosen in the
  siege panel: a **ram** (one season), a **siege tower** (one season, stone walls only, up to two) or
  a **mine** (two seasons under stone, one against a palisade), or a **stone-thrower** (below). The ram and the towers have to be
  pushed to the wall on the day by men of the foot, who go to them once ordered to advance or
  charge; fallen men are replaced, and an engine with fewer than three hands on it stands still. E beside
  one, on foot, puts your own shoulder to it: you count for three, and men come to help you even if
  their orders are to hold. A panel at the top right says how each engine, the gate and the ladders stand. The
  ram beats the gate in, a stroke every two and a half seconds, while the garrison drops stones on
  its crew. A tower drops a bridge on the wall and lets two files climb inside under cover; you can
  go up it too. A mine has opened its breach before the storm begins. By the headless test, with three men to
  their two against stone on Normal and the player idle, a ram alone lost all of four storms, and a ram and a tower
  together won seven of ten, at a cost of four men in ten; on Hard the two together won five of ten. With seven men to six, even both engines
  mostly fail (none of three). Against a palisade three to two with ladders alone won seven of nine, and with a ram five of five.
  Rival powers build ram, tower and mine in that order, unless the garrison has bolt-throwers: then some of them build a stone-thrower first.
- **Stone-throwers** (`src/battle/throwers.js`, `npm run throwers`). One season each, two at most against stone and one against a palisade. They stand sixty metres
  off behind wattle screens, each with a crew of three taken from the rearmost company and sixteen stones, and throw at whatever can hurt
  them first (bolt-throwers, which a stone smashes), then at the thickest stretch of men on the wall, or at the gate if there is no ram. They never throw where their
  own men are. A stone kills whom it lands on and knocks down those beside him, frightens the company, bounds on through whoever stands behind, and
  knocks battlements off the wall: where one is gone, arrows find the men behind it about twice as often. E beside one, on foot, takes it over: it is laid
  on the middle of your view, drops a good deal closer to the mark than the crew can put it, and is loosed with the left button; your hands at the windlass also wind it
  faster. Your own stones do not spare your own men. Defending, a sortie can burn them like any other engine. What they
  do most is silence the garrison's bolt-throwers, which otherwise kill some thirty men in a storm; so the crews only lean towards those, and with the player idle
  two stone-throwers beside a ram and a tower leave the odds about where they were (on Hard ten storms of sixteen won with them and ten of sixteen without; holding stone
  walls with two against five, seven of ten held either way). In the
  hands of a player who keeps throwing (a scripted one, aiming at the thickest of them), one kills some eight men more in a storm, and the storm costs him 33 men in a hundred instead of 37.
- **The streets are fought for** (`src/battle/streets.js`, `npm run barricade`). A garrison with time to spare (its third season's work, or **Barricades** in a quick battle) closes the way
  to the middle of the town with carts, barrels, doors and roof beams, leaving a few ways through. Men who fall back (H), or are driven off the wall, line it and stand two deep in the openings. Over it only
  one man at a time can get at each of them. The besiegers hack at it, three to a length; you can do the same, alone, in eight blows or so. When four lengths are down it
  is an open fight. In towns of stone and plaster the people go up on the flat roofs and throw tiles; arrows bring them down, and they stop when the garrison is beaten. One or two roofs
  catch as the besiegers get in among the houses. By the headless test, four companies against two on Normal with the player idle won six storms of twelve with all this to face and nine of twelve without.
  Falling back behind a barricade is worth about as much as falling back to an open square against two to one, and takes more of them with it against five to two; holding the wall, while it can be held, is better than either.
- **A town under siege looks it** (`src/world/scars.js`, `siegeLines` in `src/world/town.js`). Before a storm begins the wall has battlements missing and pits where
  stones have struck, with the pieces lying at its foot; old arrows stand in the field and in the wall, and you can pick them up; the besiegers' tents, cooking fires, stakes and
  trodden ground lie behind them, and the wood round about has been cut. More breaks as the fight goes on.
- **Defences against engines.** Each season under siege the garrison of a walled town makes one thing
  ready, chosen in the same panel when the town is yours: **pitch** (fire pots for the men on the
  wall), **bolt-throwers** on the two gate towers, **barricades** in the streets (below), or a **countermine** (an unfinished mine takes a
  season longer). Pitch and bolt-throwers each win back a tenth of what the walls are worth when a
  storm is settled off the field. On it, fire takes hold of an engine bit by bit while the men at it
  beat it out, so a well-manned one lasts longer; patches of its roof burn, and the panel shows how far
  it has got. Once well alight it is lost: its crew leave
  it and it burns down to its frame. Archers on the wall shoot burning arrows at engines, which do
  little by themselves; pots of pitch do the harm (`FIRE` in `src/battle/sim.js`). Two men at the head of a ladder heave it off if none of the enemy is near the
  top, and it is a while before it goes up again. You do the same with E, and throw fire pots with F.
  Each bolt-thrower has a crew of two from the garrison, who can be shot down (two more come up from
  the wall in their place) and sixteen bolts. A ladder goes up the back of each gate tower (E), and on top you can walk
  about, shoot your bow over the battlements, or take over the bolt-thrower (E): it is laid on
  whatever is in the middle of your view and loosed with the left button. E again leaves it, and you are still up there.
- **Sorties** (`src/battle/sortie.js`, both sides). Defending, Y sends men out by the gate with torches to burn the engine that is furthest on: those
  waiting in the street, or the units picked in the commander's view. The gate is shut behind them, and is not opened to them again while more than a
  few of the enemy stand near it (O overrules that). Ten men sent when the ram is thirty metres off usually burn it, and seldom come home. A
  whole company does it faster and some of it may, but that is a company off the wall. Outside the wall you can burn an engine yourself: stand
  still beside it. Storming a town, expect the same: on Normal and Hard the garrison often comes out for your ram, early or not at all, and the men pushing it let go to fight.
- **The gate, and the way down** (`src/battle/walls.js`). Defending, O has the gate opened or shut from wherever you stand: the two men
  nearest go and do it. In the gateway, E does it with your own hands. While it stands open your men go out when ordered to, and the enemy
  makes for it; it cannot be shut on a man standing between the leaves. Space at the outer edge of a wall, or the front or back of a tower, jumps down (the town side of a wall is a bank, and is walked). It costs nothing off a
  palisade, roughly a quarter of your health off a stone wall and most of it off a tower, and the button says so first; where a ladder of theirs stands against the wall, Space climbs down that instead.
- **Generals** ride with one unit and steady every unit beside them, on the field and when a battle
  is settled off it; in a town they govern it (better order, more tax). They gain command by
  winning hard fights, die in lost ones, of old age, and sometimes when you fall leading them
  yourself. A captain who wins without a general may be raised to one.
- **The Senate** gives you one instruction at a time (take a town, raise a building, keep so many
  units under arms) and votes you money if you carry it out in time. A town you are ordered to take is left alone by the other powers while the order runs, unless it was theirs to begin with or
  they already lie before it. If one of them is besieging it when time runs out the Senate waits; if it falls to an enemy you get at least five more seasons, and if to somebody
  you are at peace with, the order is withdrawn.
- **Builders' list.** A town builds one thing at a time, but up to four more can be put on its list; each is
  paid for when work on it begins, and waits if the money is not there.
- **Companies for hire.** Up to nine companies at a time look for work somewhere on the map, each in its own
  country: javelins in Spain, Illyria and Thrace, falxmen on the Danube, armoured horse in the East, bowmen from
  Crete. One in a town of yours can be hired at once, whatever the town's barracks. It costs about twice what such men cost at
  home, its losses are not made good, and it is the first to leave when the pay stops. Each has a captain with a
  character: some are cheap and shaky, some proud and dear, some send you a share of the loot. The other powers hire them too.
- **Winter.** When spring comes, an army in the open with no town of its own within a march (and no ally's walls to camp
  by) has lost about one man in eight; siege lines count as the open if nobody feeds them. Nearly half of all winter
  crossings meet storms, which drown some of the men. The panel warns you from autumn on.
- **Commanders have characters.** Some are born bold, careful, honest or fond of their wine; the rest is what their
  careers make of them. Storming a wall can make a *breaker of walls* (two stars more against towns), holding against the
  odds an *immovable* man, a winter in the open a *winter soldier* (half the losses to cold and siege lines), sacking towns a
  *butcher*, heavy taxes a *grasping* governor, a bad defeat a *shaken* man until he wins again. Three traits at most, and none
  beside its opposite. They count the same for every power, on the field and off it. **G** opens the page of commanders:
  records, traits, the enemy's generals, and the dead. When the campaign ends there is an account of the war.
- **You are somebody too.** Whichever general you ride as, the man in the saddle is yours: he starts with a cavalry spatha, a spear, an
  oval horseman's shield and a mail shirt, and gets better. Battles you lead in person teach him (kills, victories, enemy commanders
  dead; half as much if he is carried off, and nothing for those your officers settle). Each of twenty levels brings a rank in one of
  six skills (swordsmanship, shield work, riding, the javelin, endurance and command) or a thing out of the bow's own tree. There are eighteen ranks, thirteen things about the bow and nineteen
  choices, so nobody has them all. Silver buys better swords, spears, bows, shields, armour, helmets and horses, four grades of each, the finer
  ones only once he has a name; kill an enemy commander, win and stay on your feet, and one piece comes free. All of it shows on the
  field. **H** opens his page. Battles outside a campaign are fought with what he starts with.
- **The bow.** He carries one from the start, with 24 arrows (`src/battle/bow.js`). Its tree has one root and four branches: the *marksman* (holding his breath, the head, the long shot),
  the *hunter* (quicker, on the move, more arrows), the *besieger* (a heavier draw, fire arrows for engines and gates, heads that go through mail) and the *rider*
  (from the saddle, from the gallop, and backwards over the tail). A hero saved before there was a bow gets a few extra choices, once.
- **Hoards leak.** Each season 8% of whatever a treasury holds beyond 2,500 silver goes missing.
- **Your realm** (R) runs every town from one page: tax, games and building. **The chronicle** (C) keeps the last 400
  dispatches. Tab goes to the next army without orders, `,` and `.` step through your towns.
- **Events**: harvests, fever, fire and silver strikes fall on towns whether anyone wills them or not.
- **Four rival powers** (Celtic tribes, Carthage, the Greek cities, the frontier tribes) build, muster,
  march, make war and peace with each other and with you. Each settles on a place worth taking (or a
  town of its own to save), gathers its best units into a field army at the nearest town, and marches
  when it is strong enough, leaving its poorer units to hold the walls against whatever is near. They
  start wars where they have somewhere to win, starve a town out if nobody can come to its help and
  storm it if somebody can, fold worn units together, and swap levies for better troops once they
  can pay. A power that declares war on you does not attack for two seasons, and travellers bring
  word of an army gathering against one of your towns. Taken towns are sullen and may go back to
  their old masters if left ungarrisoned.
- **Diplomacy** is a bargain. Put terms on the table with any power (peace, open markets, a sworn
  peace, an alliance; silver, tribute by the season, a town, a war fought together), see what they make
  of it and why, and ask what it would take. Envoys come to you with offers and demands of their own,
  which can be accepted, refused or bargained over. An ally that is attacked calls on you, and staying
  at home ends the alliance. Allied armies may pass through each other's towns, camp outside them, and
  break the sieges of them with the garrison's help. Friends in the same war can ask each other to march
  on a given town, and a promise to march is kept or held against whoever made it. The table shows what
  a deal does to your income before you sign. Powers remember what
  you did: broken oaths, sacked towns, help in a war, gifts. The rivals bargain with each other by the
  same rules.

The campaign saves in the browser (localStorage) at the end of every season.

### The map

There are 87 towns in 37 provinces, with ground nobody holds beyond them. Every town has land of its own, and a click
anywhere on it opens the town; its panel shows the rest of its province. Most provinces are a **chief city** and one to four
lesser towns. Lesser towns pay less and have room for fewer works, and count for about a third of a city where the size of a
realm matters. Whoever holds every town of a province has a tenth more tax and quieter streets in all of them. About a third
of the lesser towns begin with no master, and the powers get round to them in time.

The map is a piece of country in three dimensions, made from real heights, coasts, lakes and rivers. Drag it, and turn the wheel to go
from the whole of Europe down to one valley; the view leans over as it comes nearer. Woods, ploughland, desert and snow lie about where
they do, and the seasons pass over them. Farms stand round the towns, traders sail the open lanes, and armies are the battlefield's own
soldiers. A besieged town smokes, with the besieger's tents before it. Land you hold, border on or have an army near is clear; the rest
is faded, as on an old map, under drifting cloud. (That is only a look: nothing is hidden from you.)

The small map in the corner shows who holds what, every town and army, and the part in view; click
or drag on it to move. The buttons under it, or **M**, change how the large map is coloured:

- **Land**: the country itself, with each power's colour along its borders.
- **Powers**: the land in the colour of whoever holds it, with the power's name across it.
- **Relations**: yours in gold, allies green, enemies red, everyone else grey.

The plate under a town has its owner's colour, the number of units in it, and its name: gold for a chief city, with a star for a
capital. Units are cards: tick them to march, and hold the pointer over one for its record.

All the little pictures are photographs of the game's own soldiers, towns and buildings.

## Run it

```bash
npm install
npm run dev
```

Then open the printed address. Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Static site in `dist/` |
| `npm run build:single` | One self-contained `dist-single/index.html` (about 118 MB) that runs when double-clicked |
| `npm run build:artifact` | `dist-artifact/`: the same game as many small files, for publishing as a claude.ai artifact. Models go as text and the voices as `.webm`, because only text, pictures, sound and film are served there (`src/bytes.js` reads both forms) |
| `npm run sim` | Runs the battle headless and prints the outcome (used to balance it) |
| `npm run general` | Runs battles against the enemy general, by plan and by difficulty (`LEVEL=0`, `1` or `2`) |
| `npm run ground` | Checks what slopes and water do, and fights matched armies on the flat, for a ridge and across a stream |
| `npm run fair` | Fights armies of equal campaign strength at a difficulty level, attacking or defending, and counts Rome's wins |
| `npm run levels` | Plays AI-only campaigns at each campaign difficulty and compares how Rome does |
| `npm run standards` | Checks that standards fall, go up again, are taken and won back, and what they count for afterwards |
| `npm run spoils` | Checks battle honours and prisoners in the campaign rules |
| `npm run affairs` | Tries every affair of state, and every way out of it, across ten campaigns |
| `npm run orders` | Checks the commander's orders headless: marching to a place, drawn lines, going for one unit, breaking off |
| `npm run pursuit` | Checks surrender and the chase: that it ends, what it brings in, and that nobody else harms a man on his knees |
| `npm run nerve` | Checks what the difficulty does on the field: how long the enemy stands, and that a broken company of his rallies once and only once |
| `npm run walls` | Checks everything the player does on a wall: the gate, the towers and their ladders, the bow and the bolt-thrower up there, and the jump down |
| `npm run lance` | Checks the player's cavalry spear headless: who it reaches, what it does at each pace, how it breaks and is changed, and what the other side's spears do to him |
| `npm run whirl` | Checks cavalry against cavalry: that the lines ride through, the riders pair off and keep moving, the units share out the enemy, and horses do not heap up |
| `npm run strays` | Checks horses that have lost their riders: that they bolt, keep clear of people, quiet down, and change nothing in the battle |
| `npm run fronts` | Checks where charging units go: one enemy each, round their friends, standing by when there is no room, falling in again after a win |
| `npm run rearguard` | Checks what happens when the player loses: who comes after his men, what standing in the road is worth, and that heavy ground slows everybody |
| `npm run muster` | Checks battles made to order: that the numbers asked for turn up, that nothing impossible can be asked for, and that sieges end |
| `npm run towns` | Checks the plans of the towns, that every building stands clear of the streets and of the rest, and fights storms through them |
| `npm run breather` | Checks the pauses in a fight: that the lines part, rest, hold where told to, and go in again |
| `npm run speech` | Checks what each speech before a battle does, and the promise kept and broken |
| `npm run duel` | Checks the player's own swordplay headless: quick clicks, chained blows, the shield barge both ways, and barging on a wall |
| `npm run sortie` | Checks the sorties: the party formed, sent out, the gate shut behind it and not opened with the enemy on its heels, engines burnt, refusals, the player's own torch, the enemy's sorties; and that men on a wall and behind it do not stand inside one another |
| `npm run streets` | Checks the town behind the wall: that there is a way from anywhere to anywhere and never through a house, the stand in the square, the order to fall back to it, that the beaten run off through the streets, and that men waiting for a ladder have room |
| `npm run barricade` | Checks the barricades: where they are put, that the garrison lines them and fills the openings, that they can be hacked down and nobody walks through what stands, the people on the roofs, roofs catching, and the campaign and quick battle |
| `npm run throwers` | Checks the stone-throwers headless: the crews, what they aim at and what they spare, what a stone does to men, battlements, bolt-throwers and the gate, and the player at the windlass |
| `npm run garrison` | Checks how a garrison fights for its town: the ladder heads barred, the reserve behind a rammed gate, the last stand in the street, and what a siege tower is worth |
| `npm run siege` | Checks what the player can do with his own hands in a storm (pushing an engine, carrying a ladder, climbing), and the shields, stones and ladders under a wall |
| `npm run storm` | Storms a walled town headless: `npm run storm -- 2 0.2 attack 6` (walls, breach, attack or defend, seeds); `WORKS=ram,tower,mine` in front gives the attackers engines, `READY=pitch,scorpion` the garrison its answers |
| `npm run campaign` | Plays whole campaigns headless, every power run by the AI, and checks the state stays sane |
| `npm run realm` | Checks the running of the realm headless: the builders' list, companies for hire, leaking hoards, winter, and old saves |
| `npm run company` | Checks those about the player headless: what Ferox and Varenus are worth to the men, the blow Dagomar takes, the wife's affairs and her story, and old saves |
| `npm run generals` | Checks the commanders headless: what each trait is worth, how they are earned, service records, and old saves |
| `npm run bow` | Checks the player's bow headless: how often it hits at what distance, on foot and mounted, against shields, men on a wall, gates and engines; every branch of the tree; and that a bow left on his back changes nothing |
| `npm run march` | Weighs every march the player could order over ten seasons, and plays out sieges that two powers share |
| `npm run hero` | Checks the player's own character headless: experience, skills, gear, spoils and old saves; then lets a scripted fighter of three levels loose in the same battles |
| `npm run treaty` | Checks the treaty rules headless: tribute, ceded towns, calls to arms, prices, and that deals cannot be milked for money |
| `npm run armies` | Checks the army rules headless: marches of several seasons, replacements, merging, command, threats |
| `npm run provinces` | Gives every town its land again (`src/assets/provinces.png`, `src/campaign/borders.js`) and checks them and the miniatures. Needed if the land or the list of towns changes |
| `npm run land` | Makes the land of the campaign map again out of real geography, then the roads and provinces on it. `tools/build-land.py` says what to download first. Needs Python with numpy, scipy and Pillow |
| `node tools/clicks.cjs 4 "campaign=new&seed=5" "career=new&seed=5"` | Sits a random player at the campaign and career pages for four minutes each, clicking whatever can be clicked, and prints whatever goes wrong with the last things it did. Battles are settled at once. Needs `npm run dev` running. |
| `node tools/soak.cjs 240 "seed=4" "muster=kind:hold,foes:260,men:120,works:ladders,walls:2"` | Plays whole battles through the screen code (`stage.js`) without drawing them and prints whatever goes wrong; the tests only play the rules. `MONKEY=7` in front of it also sits a monkey at the keys and the mouse, at random but the same each time for the same number. Needs `npm run dev` running, and Playwright |
| `npm run thumbs` | Photographs the unit cards, portraits, towns, buildings and the player's gear again from the game's own models. Needs `npm run dev` running; pass its address if it is not port 5173 |
| `npm run roads` | Lays every road and sea lane again, over the easiest ground, into `src/campaign/roads.js` (only needed if the land or the route list changes) |
| `npm run assets` | Rebuilds the models and textures in `src/assets/` from the downloaded sources (see below) |
| `npm run audio` | Rebuilds the sound sprite (`src/assets/sounds.mp3` and its index) from the downloaded recordings |
| `npm run horse` | Rebuilds `src/assets/horse.glb` from the downloaded horse model |

Add `?q=low` to the address on a weak GPU, or choose Lighter under Settings (fewer grass tufts, smaller shadow map, and none of the picture work described under [The picture](#the-picture); on the campaign map, a coarser land with fewer trees).

## Battle controls

| Input | Action |
| --- | --- |
| W A S D, Shift | Move, run |
| Left mouse | Hold to draw the sword back, release to strike. Holding longer hits harder. |
| Right mouse | Raise the shield |
| Mouse flick while pressing | Chooses the direction: right or left for a cut, up for an overhead blow, down for a thrust. The same flick aims a block. |
| F | Throw a javelin (you carry two). Tap for a quick cast at whoever is ahead; hold to take aim, look at your man, and let go when the ring has closed. Right mouse lowers it |
| C | Take up the bow, or put it away; on foot, on a wall or in the saddle. Hold the left button to draw, let go to shoot; the ring shows how far the arrow may stray, and is at its smallest a moment after full draw. Right mouse lets the string down. Too long at full draw and the arm shakes. The arrow drops with distance, and the mark allows for it |
| F, with the bow out | Fire arrows, once learned, and back to plain ones |
| Mounted: W | Hold to let the horse out: a tap gives a walk, longer a canter, longer still the gallop. It keeps the pace when you let go |
| Mounted: Space | From a halt or a walk, puts the horse's shoulder into the man in front and staggers him; men with locked shields may stand |
| Mounted: S, A D | Rein in (keep holding to back up); turn the horse. The view turns with it |
| E | Get down from your horse (it is reined in first if it is moving), or back up when you are standing beside it. Beside a fallen standard: take it up |
| Mounted: X | Changes between your cavalry spear and your sword (see “The spear”) |
| Q | Whistle your horse to you |
| 1 – 5 | Orders: hold, follow me, advance, charge, shield wall |
| Tab | Chooses who the orders go to: all troops, infantry, archers or cavalry |
| V | The commander's view: the field from above with time slowed (see below), and back |
| 6 | Open the ranks of the foot, or close them again. About a third fewer arrows and stones find a man in open order. They close up by themselves when the enemy comes near, or for a charge or a shield wall |
| T | Hold fire, or loose again: archers keep their arrows and foot their javelins. It goes to whoever Tab has chosen, or to the units picked out in the commander's view |
| G | Call the enemy's commander out to fight you between the lines, answer him when he calls you, or break it off |
| R | Rally nearby men (30 s cooldown) |
| M | Sound on or off |
| B | Blood shown or hidden (the choice is remembered) |
| Esc | Pause |

A shield stops a blow from any side in front of you, at a cost in stamina. Meeting the blow from the
matching direction costs much less, and doing it just before it lands turns the blow aside and
staggers the attacker. The red marker near the crosshair shows where the next blow is coming from.

**Spears.** Auxiliaries, the Town watch and the foot of Carthage and the Greek cities carry a long spear over the rim of the
shield. It reaches further than a sword, so the second rank can fight too, but it is worth half as much against a man who has got inside
the point. Holding or advancing in formation and facing the right way, spearmen stop a cavalry charge: the horse is
checked and often its rider with it. From the side, from behind, or on a loose charge of their own they have no such
protection. They carry no javelins. Shafts break, often when a horse runs on to one and now and then in the melee, and
the man draws his sword: he is then as good as anyone at close quarters, but no longer stops horse, so a second charge
at the same unit meets fewer points. Spears are left at the foot of a ladder too. (`SPEAR` in `src/battle/sim.js` has the numbers.)

**How a battle opens and ends.** First a short look at the field, along the enemy's front rank and along your own, with the names of the
place and the two armies; any key, click or tap cuts it short, and Settings can leave it out. When it is over the view comes round to you among your men before the table of who fell.

**The screen** keeps out of the way. The orders are a row of signs with their keys, and their names come up for a few seconds whenever you use one.
Your own state is at the lower left and stands back while you are whole and nobody is near; what is in your hands is at the lower right; anything E can do just now is offered in the middle.

**The unit cards** along the foot of the screen show each unit's picture, the men left, its nerve (the bar), its order,
its missiles (the upright bar), and whether it is fighting or running. **The plan** in the top corner shows every man in the fight, with
the way you are looking always up. From the commander's view both can be clicked: a card picks its unit; on the plan, left-click
looks at a place and right-click sends the picked units there.

Swordsmen throw javelins as the lines close: legionaries two pila each, warbands one. A raised
shield stops most of them, but a man at a run cannot use his properly, and men who stand to receive a charge keep their
throw until it is close.

**Standing or charging**: a run at the enemy leaves men short of breath when they arrive. A line told to hold steps up to
help where it is attacked; a shield wall stops more and tires less, but only thrusts and does not follow. In even test battles
on Normal with the player standing idle, holding wins about seven times in ten and a plain charge at a waiting enemy a little under half.
Every unit of a dozen men or more carries a standard, which stays upright in the bearer's fist whatever his arm is doing (`upheld` in
`src/soldier/crowd.js`). What becomes of it when he is killed is under [Standards](#standards).

**A battle to order**: Quick battle on the menu opens a page (`src/quick.js`) where you choose to hold a town, storm one or meet in the open; who the enemy
is; how many of them and how many of you, ten at a time; the wall; what the besiegers bring and what the garrison has ready; the country, the weather and the
difficulty. The numbers are real: 500 men asked for are 500 on the field. A field holds 800 men in all, both sides together, and 420 on a phone, beyond which it would stop running
smoothly; the page says so when it is full. The choices are kept for next time, and the page comes back after the battle. The rules of it are in `src/battle/muster.js`.

**Before the lines meet** the tribes beat their weapons on their shields and jeer, again and again; a cohort does it once, when it is close (`src/game/bluster.js`).

**Nerve** goes over some seconds and not all at once, so a unit that is about to break can be seen wavering, and helped. The longer the enemy is inside a town, the further off the
garrison comes from to meet him.

**Drawing up the army**: a field battle, and the attack in a siege, opens in the commander's view with time
standing still. Whatever you do there to place units happens at once, on your own side of the dotted line; 1 to 5
give the orders they will start on. Enter begins the battle. Men defending a wall have their places already.

**The enemy has a general** (on Normal and Hard, in the open field). He picks a plan from what he has and what
is against him, and you are not told which: come straight on; send warbands round your flank while the line
waits for them; keep men back and send them where the line is failing; or, if he has more bows, stand off
and shoot. Defending, he waits for you with a reserve in hand. If you rush him before his flankers are in
place, everybody goes in at once. His bowmen fall back from a charge.

**Settings** (from the menu or a paused battle): battle difficulty, mouse speed and inversion, volume, sound,
blood and graphics, kept in this browser. Easy battles have no enemy general, an enemy who loses heart sooner and hits less hard, and a
tougher you; Hard ones an enemy who stands to it longest and a frailer you. On Normal and Hard he comes at you oftener, and a broken company of his that has got clear, with two
men in five left, rallies once and comes back (`LEVELS` and `MEND` in `src/battle/sim.js`). Campaign difficulty is chosen when a campaign
starts and kept in its save: Easy gives Rome 600 more to start with, rivals 12% less income and a longer peace;
Hard gives rivals 18% more income and has them turn on Rome sooner. The rules and dice are the same at every level.

*Camera movement* there can be set to Steady if the lag, sway and jolts of the lively camera make you queasy, and *Slow moments* turns off the moment's drag when you
kill a man, fall, or bring down their general.

**After a battle** you get a table of both sides, unit by unit: who went in, fell, killed and broke. Win a
campaign battle you led yourself, and the unit that killed most for its size takes the place's name as an
honour (a ✦ in the garrison list). Its men are steadier for it, up to two honours' worth. If enough of the
enemy surrendered you decide what becomes of them: sell them, ransom them back (more silver, but the men
return to his ranks), or let them go, which he will remember when you want peace.

**When they wait for you**, they throw their javelins from a standing line and then go in all together, with their
horse behind the line until it is at grips. In a fair fight (equal campaign strength, the player standing idle,
`npm run fair`) a plain charge won 13 of 16 on Easy, 9 of 32 on Normal and 4 of 30 on Hard; holding against their attack won
12 of 16 on Normal and 3 of 8 on Hard. On Normal their companies break having lost about half their men, as yours do (it used to be about a third). Spearmen, having nothing to throw, stand with their points down until you are close and then go in. Going round
a waiting enemy was the better way when it was last measured, before charging units kept their ranks (`fronts.js`): with two cohorts holding in front and the third and the horse sent round the side before anyone charges, Rome won 9 of 10 on Normal and 4 of 10 on Hard.

**Your cavalry, told to hold,** watches theirs: when it charges and comes within 60 m, yours rides out to meet it and goes
back to its place afterwards.

**The enemy's commander** is on the field when their army has a general: a crested man in the rear rank of his own
unit, with his name over his head once you are near. Units close to him stand firmer, every unit loses heart if he
falls, and in the campaign a general killed in battle stays dead.

**Tips** come up beside the action the first time each would be of use, once per browser. Settings turns them off or
brings them back (`?tips` shows them in test runs).

**Weather** varies with the season: fair, evening, overcast, mist, rain or snow. In winter snow lies in the north and in high country, deeper in some years than others. Mist cuts a bow's range by a fifth, which favours the attacker; in
rain arrows stray and fire is slow to take. Wet ground and lying snow are heavy going: nobody loses anything at a walk, but a man running is up to a
fifth slower in deep snow and a horse at the gallop more than a quarter (`setWeather` in `sim.js`). `src/world/weather.js` holds the numbers; `?weather=rain` picks one.

**Night.** In the campaign about a third of the assaults on walls and camps that would have had a clear day come after dark instead, and one battle in twenty in the open; a quick battle can be set at night. Bows carry two thirds as far and spread wider.
One man in six carries a torch, throws it down when he needs his sword and is handed another when it is quiet; torches stand along a wall and by the lines, braziers burn, and some houses have a lamp in the window. All the firelight on the
field, by day too, is laid each frame into one map seen from above (`src/world/lamps.js`) that every surface looks itself up in, so a hundred torches cost no more to draw by than one. The moon stands where the sun would; `src/render/post.js` takes
the colour out of what only the moon lights. `?weather=night` picks it.

**Affairs of state** come up every few seasons: veterans who want their land, men for hire, a clerk with an
enemy's plans to sell, a rival general who feels unappreciated. Each gives two or three ways out with the price
stated, though not always the consequences. Only the player gets them.

**The commander's view** (V) lifts you above the field and slows time to about a fifth; Space stops it.
Click a unit, its flag or its row in the list, or drag a box round several; Tab picks your troops by kind.
Right-click a place and they march there and hold (twice, and they run); right-click an enemy unit and they
go for that one. Hold the right button and drag, and they form up along the line you draw, foot in the
line, bowmen behind, horse on the wings: the longer the line, the thinner they stand. Draw it from left to
right to face away from you. The number keys give the picked units their orders. WASD or the edge of the
screen moves the view, the wheel zooms, Q and E turn it. Your own man looks after himself meanwhile: he
meets the blows that come and strikes back now and then, no better than any soldier. Men on a wall can be
sent along it, or down into the street behind (right-click the place); if others hold that stretch the two
change places. They will not go outside. You can still command from above if you have fallen.

**Where a charge goes** (`src/battle/fronts.js`, `npm run fronts`). Foot told to charge keep their ranks. Each unit takes a stretch of the enemy that
no other of yours has taken: his front if it is free, a flank or his back if it is not, and it goes round its friends to get there, not through them.
When there is no more room about an enemy the units left over stand by in their ranks a dozen paces off, and go in when there is. A unit that has
broken its enemy falls in again before it goes for the next. A unit set on one enemy (right-click him in the commander's view) goes for him and nobody
else. Foot sent after light horse who will not stand still string out after them, which is what the horsemen want. The enemy's foot do all of this too.

**Horse against horse** (`src/battle/whirl.js`, `npm run whirl`). The two lines open out as they near each other, meet, and ride on through. Then each man
wheels and picks an enemy nobody else has taken; two who meet strike in passing or, where there is room, circle and cut at each other for a while before one
of them breaks off. Units share out the enemy between them, and go round the open end of a body of foot and not the end another company has taken.
Standard-bearers keep out at the edge. You are picked out like anybody else: sit still among enemy horse and you will be hit every few seconds.

**Loose horses** (`src/battle/strays.js`, `npm run strays`). About six in ten horses outlive a rider who is cut down in the open. They kick out and bolt, find a way clear of the
press, and end up grazing in twos and threes at the edge of the field until somebody comes too near. They are only to look at: the battle
goes the same with them or without, nobody can catch one, and nobody bumps into one.

**Archers** shoot at the nearest enemy within about 75 metres, over the heads of their own side,
and when every enemy in reach is locked in a melee with friends they drop their arrows on its back ranks (`OVER` in `sim.js`),
as long as some of those stand a good four metres clear of any friend. In a siege they still wait. They carry no shield and fold quickly
if anyone reaches them. **Cavalry** told to charge choose their own mark (a unit already fighting,
or archers, before fresh formed infantry), come at it from a flank where they can, ride through,
pull clear and come round again; they ride round their own foot, not over them. Horses lean into their turns and stand to the slope; a man ridden down is flung, and a horse killed at the gallop slides on. A horse at speed knocks men down; men standing in formation facing
it take much less harm, and a shield wall least of all. Being ridden into from behind shakes a unit
badly. "Charge" given to all troops is read sensibly: the archers close to bowshot and the horse
keep pace with the foot until it is at grips. Give the order to the cavalry alone to send them at
once.

**You begin mounted.** The horse keeps whatever pace you last gave it, so your hands are free for
the fight: hold W to let it out, S to rein it in. It turns wider the faster it is going, and the
view turns with it; the mouse still looks freely, and you cut, thrust, throw and guard towards
wherever you are looking, short of straight behind. Men who stand their ground against it check it,
and it has to be put at them again. A blow from a moving horse lands harder, and at speed the horse knocks
men down like any other. The price is the horse: about two blows in five meant for you land on it
instead, men braced to receive you can get a blade into it, and if it is killed you are thrown and
fight on where you land. E gets you down (reining in first if need be); the horse waits where you
leave it and comes to your whistle (Q), shouldering through whoever is in the way.

**The spear.** In the saddle you start with a cavalry spear, and X changes it for the sword and back (half a second, during which you can
do nothing else). Hold the left mouse button at a canter or better and the spear comes down under your arm: you need only steer, and the
first man on its line, up to about three metres ahead, has it with the horse's whole weight behind it. It reaches well round to your
right but hardly across the horse's neck. At a full gallop it nearly always kills a man who does not get his shield to it; at a slow
canter it does far less, and below that it does not come down at all. It tires you to hold it down. Tapping the button gives a thrust by
hand, under the arm or (flick up) over it: long, good against horsemen, and nearly useless against a man who is already inside the point,
which is what the sword is for. Shafts snap; you have two, and better ones can be bought (`GEAR.spear` in `campaign/hero.js`). On foot it
stays on the saddle. `src/battle/lance.js` holds the rules.

**So have they.** Troopers of the line, ours and theirs, and armoured horse carry spears too: upright on the way in, down for the last
twenty paces, and changed for the sword once they are stopped. Against men on foot this is only what a charge looks like, and is worth
what it was before. Horse against horse, a spear now finds the other rider as they meet (`tilt` in `lance.js`). If one is coming for you,
face him with your shield up: it costs you wind and nothing else. Light horse have javelins instead (see below). Men on foot who are standing when
horse come at them, yours or theirs, get down behind their shields (only to look at: what it is worth is in `rideDown`).

### On a phone or a tablet

Opened where the main pointer is a finger, the game gives itself buttons, roomier pages and a lighter picture (`src/phone.js`; `?touch=1` and
`?touch=0` in the address decide it by hand). A computer is left as it was, one with a touch screen too.

- **Fighting** (`src/game/touch.js`): the left thumb has a stick wherever it is put down, and pushing it right to the rim runs; the right thumb looks about.
  Tap the sword for a cut, flick it to choose the side, hold it to draw back or to draw the bow, and slide while holding to aim. Hold the shield to raise it:
  it turns to meet the blow that is coming. Whatever else can be done just now (javelin, bow, horse, ladder) is a button above them.
- **Commanding**: “Orders” opens the orders, “Field” the view from above. There, one finger moves the field, two bring it nearer and turn it, a tap picks a unit or
  sends it, and a finger held still and then drawn along the ground forms the men on that line.
- **The map**: drag to move, pinch for nearer and farther. With men picked, a tap on a halt shows what the march would mean, and “March” sends them. The panel tucks
  away behind its tab; the small map and the news are behind their buttons, and the rest of the top bar behind “More”.
- **The career**: every page scrolls. Walking about the house is two thumbs, and what is before you is a button.
- The map and the career can be held either way up. Battles can too, but on its side the phone shows far more of the field.

### Hired men and old soldiers

- **Light javelinmen** told to advance come within a cast, throw, and run back as the enemy comes on, until
  the javelins are gone or somebody catches them. They wear down slow, heavy foot; bowmen beat them.
- **Falxmen** carry hooked blades that come over a shield's rim and through mail. They wear little themselves.
- **Armoured horse** are slower than other horse and very hard to kill.
- **Veterans** (legionaries with two or more marks of experience) wear plumes, so you can find them in a crowd.
- **Your companions** (in a career) keep either side of you, take on whoever threatens you, and need no orders.
  Their faces are under the small map. Dagomar, once he has sworn, will take one blow a battle that would have finished you. In a storm they are on foot: behind you if you attack, behind the gate if you defend.

## How it is put together

| Path | Contents |
| --- | --- |
| `src/campaign/` | `data.js` is the map, powers, troops and buildings; `rules.js` is every rule that changes the campaign (economy, orders, armies and their marches, sieges, battles, generals, the Senate, diplomacy) with no DOM, so it runs in Node; `hero.js` is the player's own character, what he can learn and carry, and how it looks; `fitting.js` draws him on his page; `ai.js` is the rival powers' building, recruiting and diplomacy, marching orders and the turn runner; `strategy.js` is how they make war (what threatens each town, plans of campaign, field armies, sieges); `treaty.js` is how terms are weighed, priced and struck; `ui.js` is the map screen; `land.js` is the land, sea and woods of the map, `mapview.js` the view of it with its lines, towns, ships and armies, `figures.js` the soldiers on it, `territory.js` whose land is whose. |
| `src/main.js` | Menu, and the hand-off between campaign and battlefield. |
| `src/battle/scenario.js`, `stage.js` | Turn two campaign armies into a battle and its result back into casualties; the 3D battlefield as a stage that is loaded once and handed one battle at a time. |
| `src/battle/sim.js` | The battle rules: units, formations, orders, morale and routing, strikes, blocks, parries, javelins, archery, cavalry, standards, and the town's wall and gate, and (with `rampart.js`) the storming of a wall: walkway, ladders, breaches. No rendering, so it runs in Node. |
| `src/soldier/` | Soldier construction. `kit.js` builds armour, clothing, hair, beards, shields, swords and standards around the rigged body at real dimensions; `types.js` lists the soldier models and which of them each troop type draws on; `horse.js` loads the horse and seats a rider on it; `archery.js` is the bow, the quiver and a draw-and-loose clip made by inverse kinematics (the animation library has none); `anim.js` maps animation clips to actions and bakes them, men and horses together, into a texture; `crowd.js` draws the armies with GPU instancing and three detail levels; `material.js` is the one soldier material, which colours cloth and skin per man and picks his face from the sheet of faces. |
| `src/render/chunks.js` | What all materials share: the second output (movement, share of sunlight), haze, the filmic curve and its inverse. |
| `src/render/post.js` | From light to picture: shade, contact shadows, temporal anti-aliasing, motion blur, bloom, tone mapping. |
| `src/game/pace.js` | Watches the frame rate and picks how much to draw; the frame-rate readout. |
| `src/battle/fronts.js` | Which stretch of the enemy each charging unit takes, how it gets there in its ranks, and when it stands by or falls in again. |
| `src/battle/whirl.js` | Horse against horse: who rides at whom, passing, wheeling, circling, and how a horse bends its line round the ones in front. |
| `src/battle/strays.js` | Loose horses, which are only to look at. |
| `src/battle/ground.js` | What slopes, high ground and water do to pace, blows, charges, bowshot, breath and nerve. |
| `src/world/shape.js` | The lie of the land for each kind of battlefield (seven), with nothing in it that draws, so that the rules can be tested. |
| `src/world/water.js` | The stream: its water, ripples and fords. |
| `src/world/world.js` | Terrain (rebuilt for each battle), ground-texture blending, sky, sun and shadows, grass, trees. |
| `src/game/bluster.js` | Men beating their shields and jeering before the lines meet. |
| `src/quick.js`, `src/battle/muster.js` | The quick battle page, and the rules behind it: what may be asked for, and the two armies made up to order. |
| `src/soldier/labour.js`, `ik.js` | Work poses made in code: pushing an engine, swinging the ram, carrying a ladder, heaving one off, serving a bolt-thrower. |
| `src/battle/streets.js` | The fight for the streets: barricades and those who hold them, people throwing tiles from the roofs, houses catching fire. |
| `src/battle/throwers.js` | The besiegers' stone-throwers: crews, aim, flight of the stones and what they do. |
| `src/soldier/mirror.js` | Turns a clip left for right, so that two recorded falls make four. |
| `src/world/engines.js` | The ram, the siege tower, the bolt-thrower and the stone-thrower. |
| `src/world/scars.js` | What stones have done to a wall: pits, broken battlements and the pieces at its foot. For looks only; which battlements are gone is decided in `rampart.js`. |
| `src/world/trees.js` | Trees and bushes: cards that show the nearest of eight pictures of each model, lit by the sun. |
| `src/world/dressing.js` | Outcrops, loose stones, dead wood, reeds, ferns, broom, thorn and tussocks, each country with its own share. For looks only: the rules know nothing of them, so big pieces stand clear of the fighting. |
| `src/world/fire.js` | Flames on engines, braziers and burning roofs: a pool of soft puffs. Their smoke is in `dust.js`, with the dust that hangs over a melee. |
| `src/world/dust.js` | What hooves and feet throw up: a jet and clods at each footfall, and dust that hangs, spreads, drifts and catches the sun. What feet raise stays about the knees; hooves throw it higher. How much depends on the ground under it; rain lays it, water splashes, and snow flies white. Also splinters and blood. |
| `src/world/crows.js` | Crows: a few wheel over the field before the fighting, more go up out of the trees when the lines meet, and they come lower as the dead pile up. None at night or in rain. For looks only. `tools/crow.html` shows one close to. |
| `src/battle/lance.js`, `src/soldier/lancework.js` | The cavalry spear: its rules, and its poses made in code. |
| `src/campaign/affairs.js` | The affairs of state: when they come up, their options, and what each does. |
| `src/battle/general.js` | The enemy's general: choosing a plan and seeing it through. |
| `src/settings.js` | The player's settings and the panel that changes them. |
| `src/battle/formation.js`, `src/game/command.js` | The commander's view: where units stand when sent somewhere or drawn up along a line, and the overhead camera, pointer, flags and markers. |
| `src/battle/pins.js` | Arrows and javelins that stay in the men and shields they hit, and the javelin in a thrower's hand. |
| `src/battle/marks.js` | What a battle leaves behind: churned ground and trampled grass, stains where men fell, dirt and blood on the men. Only for show (`B` hides the blood). |
| `src/game/opening.js` | The looks at the field before a battle and the one after it, and the words across them. |
| `src/game/cards.js`, `src/game/radar.js` | The unit cards and the small plan of the field. |
| `src/battle/hands.js` | What a man has in his right hand: a javelin carried upright until he throws or meets the enemy, then the sword, drawn. Only for show. |
| `src/world/town.js`, `dwellings.js` | The town behind the defenders: paved streets, houses, shops, temple, fountain and stalls, or round houses, halls and pens, and an open edge, log palisade or stone wall with a gate; for a storm, the bank and walkway behind the wall, ladders, gate leaves and breaches. |
| `src/battle/ways.js` | The way through the streets: for each place somebody wants to get to, how far it is from everywhere else, worked out once and kept. |
| `src/battle/townplan.js` | Where everything in a town stands: plain numbers, shared by the picture and the rules, so that a house that is seen is a house that is in the way. |
| `src/game/` | Input, the player's layered animation, the HUD, and `audio.js` (battle sound from one sprite of recordings). |
| `tools/` | Asset pipeline and test scripts. `tools/lineup.html` (open it through the dev server) shows the soldier models close up; `tools/cavalry.html` shows horses and riders. |
| `dev/` | Preview pages for a single figure, the crowd renderer, and the world. |

## Rebuilding the assets

`src/assets/` is committed, so this is only needed to change the art. The sources (about 70 MB) are
not in the repository. Put them in `assets-src/`:

- `ual1.glb`, `ual2.glb`: the two Universal Animation Library packs by Quaternius (Godot/Unreal-Godot GLB from each download).
- `mocap/<number>.glb`: ten recordings of the Carnegie Mellon motion-capture library (02_07, 13_17, 14_01, 15_13, 90_18, 139_18, 140_01, 140_04, 140_08, 144_20), from the `objects` files of
  https://huggingface.co/datasets/codepawl/cmu-mocap-glb. With `node tools/build-assets.mjs --all` run first, `node tools/build-moves.mjs` makes `src/assets/moves.bin` of them.
- `head/LeePerrySmith.glb`, `head/Map-COL.jpg`, `head/Infinite-Level_02_Tangent_SmoothUV.jpg`: from the three.js examples (`examples/models/gltf/LeePerrySmith/`).
- `trees/<name>/`: the glTF downloads of Poly Haven's `jacaranda_tree`, `tree_small_02`, `island_tree_02` and
  `searsia_lucida` (1k size); `npm run trees` turns them into the pictures in `src/assets/trees_*`.
- `ground/<name>/`: Poly Haven's `boulder_01`, `rock_07`, `rock_moss_set_01`, `dead_tree_trunk`, `tree_stump_01` (made light by
  `node tools/build-ground.mjs`) and `fern_02`, `wild_rooibos_bush`, `searsia_burchellii`, `nettle_plant` (1k size, with the
  `_alpha_1k.png` outline of each beside its textures; `node tools/build-trees.mjs under` turns them into `src/assets/under_*`).
- `polyhaven/`: fetched by `node tools/fetch-polyhaven.mjs` (see the top of that file for the texture and HDRI ids).
  `node tools/build-voice.mjs`, `build-films.mjs` and `build-pieces.mjs` pack the recordings, films, paintings, music and models from `assets-src/hf2/`.
  `node tools/build-town.mjs` makes the stone, tiles, timber, thatch and plaster of towns from them (its first lines say which to fetch).

Then run `npm run assets`.

The sound sprite is built by `npm run audio` from recordings in `assets-src/audio/`; the packs are
listed in `CREDITS.md`. It expects `rpg/`, `swishes/`, `rpg80/`, `impact/`, `steps/` and `yells/`
folders plus `death_pain_grunts.wav`, `crowd_shouting.ogg` and `gallop/gallop_01.ogg`, and needs ffmpeg.

The horse is `Horse.gltf` from Quaternius's "Ultimate Animated Animals" pack, in `assets-src/horse/`;
`npm run horse` trims it to the clips the game uses. The coat is worked out in the material (`COAT` in
`src/soldier/material.js`); the mane, tail, tack, saddle, eyes and eyelids are built, and the head reshaped, in `src/soldier/horse.js` when the game loads; nostrils, lips and muscles are painted and shaded by `COAT` in `src/soldier/material.js`.

The soldiers' bodies are MakeHuman's, which its authors gave to the public domain. `tools/build-body.mjs` shapes a fit man from
it, lays him over the animation library's skeleton limb by limb and closes his fingers round a grip, and writes `src/assets/body.glb`;
`tools/build-skin.mjs` makes his skin (`skin_col.jpg`) to match the neck of the head scan, and shades it by the lie of his muscles, which `tools/muscle.mjs` takes from the difference between a muscular body and a slack one; the shader reads the same shading as height, so bare chests catch the light. Both read the npm package `ara3d-data`
1.4.0, unpacked in `assets-src/npm/ara/x/`, through `tools/makehuman.mjs`. The scan was taken with its eyes shut: `tools/build-head.mjs`
presses the lids back and sets in an eyeball with lids round it, and `tools/eyes.mjs` paints the eye it wears. After changing the shape
of the eye there, run `build-head`, `build-faces` and `build-textures`, all three. The folds in cloth are worked out in the shader
(`src/soldier/material.js`), and the shade under a skirt or a cheek-guard is baked into each model as it is built (`shade` in `meshbuilder.js`).
Men open their mouths to shout as they charge, strike and are hit (`mouth` in `src/battle/stage.js`): the head scan has a hollow behind its lips, and each vertex knows how far it goes with the
jaw (`jawOf` in `src/soldier/parts.js`; beards go with it, moustaches do not). The shaders turn the jaw about its hinge (`JAW` in `material.js`). Men far off keep their mouths shut.

The sheet of faces (`src/assets/faces_col.jpg`) is built by `npm run faces` from the head scan's
texture and seven edits of it in `assets-src/faces/` (the files named in that script, 2048² each). The
edits were made with an image model, asked to repaint the scan's flattened texture as a different
man while keeping its layout. They keep it only roughly, so `tools/build-faces.mjs` holds, for each
one, where its eyes and mouth came out, and moves them onto the mesh's. To add a face, measure
those in the new edit, add a line to `FACES` there, and raise `FACES` in `src/soldier/atlas.js` if
the sheet grows. Which faces a people draws on is the `faces` list of its entry in `LOOKS`
(`src/campaign/data.js`).

The people of the career are made by `node tools/build-cast.mjs` (forty-two heads, all but two of them fitted to portraits: see `tools/likeness/README.md`; their folds and wrinkles come from `tools/relief.mjs`) and `node tools/build-clothes.mjs`
(togas, tunics, gowns and veils, hung on a body and left to fall by `tools/drape.mjs`), from the same package. Run
`node tools/squeeze.mjs` after either; it packs the results about a third smaller and checks that nothing changed.
`node tools/build-portraits.mjs faces` and `views` photograph their portraits and the pictures of places from the running game.

## The picture

With Full graphics the battlefield is drawn in linear light into a half-float picture and finished in steps (`src/render/post.js`):

- **Shade in corners and contact shadows**, both worked out at half size from the depth picture. The first dims only light from the
  sky, the second only light from the sun; every material says which of its light is which.
- **Temporal anti-aliasing.** Men, horses, the player, arrows, javelins and stones all report how far each point has moved on the
  screen since the last frame, so what moves is followed instead of smeared. Trees and grass in the wind do not.
- **Motion blur** along that movement. It follows what crosses the screen (a blade, the turf under a gallop) and takes only a fifth
  of the camera's own turning. It can be switched off under Settings.
- **Bloom** from the brightest light only, the ACES filmic curve, light sharpening, a slight fall-off to the corners, and fine grain.

Light from all round and reflections come from an HDRI of the sky, made greyer under a grey sky. Haze lies low, thins with height and
glows towards the sun. The ground has scanned roughness maps, and in the rain everything is wetter and smoother and puddles stand in
the hollows. `src/render/chunks.js` puts what all materials share into three.js's own shader pieces, so new materials get it for nothing;
a new `ShaderMaterial` in the scene must declare the second output (`AUX`) or the browser refuses to draw it.

- **Sun and shade.** The sun stands off to one side of the armies, never behind you or full in your face, and the sky picture is turned to match. Two shadow maps: a sharp one near, a
  coarse one out to 128 m. Clouds drift over and darken the ground under them. The sun's own disc is taken out of the sky picture before that is used as light from all round,
  or everything would be lit twice, the second time with no shadow.
- **What men keep the light off** (`src/world/shade.js`): the ground and the grass are darker about the feet of each man and horse near the camera, whatever the weather, so nobody seems to hover under a grey sky or by night.
- **Grass** (`src/world/blades.js`) is made of blades near the camera, in two rings that travel with it, trodden down where men have been; farther off it goes over to painted tufts. From the commander's view a third layer, broad and thin, lies the way one sees grass from above, and the ground draws its own tussocks between (`src/world/sward.js`).
- **The country** (`src/world/country.js`) round the field is worked land with hedges and plots, wooded hills, and mountains painted into the sky.
- **The men** each carry marks of their own, worked out in `material.js` from one number per man: faded or checked cloth, chipped shields, tarnished helmets, chest hair, war paint.
  Cloaks (`kit.cloak`) hang from the shoulders of leaders, horsemen and some warriors, and stream behind them. On his guard each man moves between two stances in his own time.

- **Fighting moves**. The rules know a thrust, a cut, a block, a hurt; there are several ways of doing each, all landing at the same moment, and every man picks one as he begins it
  (`src/battle/repertoire.js`): by whether he fights as a drilled man or a warrior, by the blow he is taking (a stab at the belly is met low, a chop overhead), and seldom the same twice running. Nothing of it
  goes back to the rules. The 41 extra moves are in `src/assets/moves.bin`, composed by `tools/build-moves.mjs` from the list in `tools/moves-list.mjs`; `tools/moves.html` shows any of them as film strips. Men near
  the camera glide from one stored pose to the next (`glide` in `anim.js`), and every change starts from the pose a man was last seen in (`src/battle/poise.js`), so that nobody jumps. `npm run moves` tests all this.
- **Blows** (`src/battle/jolt.js`, `src/soldier/falls.js`, `src/game/lens.js`). A man struck gives with the blow in the direction it came from; there are four more ways to fall than were
  recorded, made by layering recorded motions; splinters fly from shields and sparks from blades. The camera has weight: it lags, sways with the stride, and is knocked the way you are.
  Your own men standing between it and you fade. Badly hurt, the colour drains from the picture.

## Keeping it smooth

- **The watcher** (`src/game/pace.js`) looks at how long the frames take and picks a rung of a ladder (`RUNGS` in `stage.js`): down within about a second when they drag, back up when there is time to
  spare. The first rungs only draw the scene with fewer dots, down to half as many each way; the ones after that also use plainer models further in, thin the grass and drop the shade. Where the
  browser tells how long the graphics card needs, it goes by that. If a plainer picture does not help, it puts the good one back. The rung is remembered for a window of the same size.
- **Fewer dots, same picture** (`post.js`, `RISE`): each frame is drawn a fraction of a dot aside, and the frames before it are used to make up a full-size picture. Lighter graphics have no such pass, so there
  the picture is simply drawn smaller.
- **Men** come in five degrees of detail, and each is drawn only where the camera, or the shadow map, can see him (`crowd.js`). Shadows are cast by plainer models than the ones on show.
- **Grass** is planted in squares, and a square out of view is not drawn. Dirt, wear and cloth patterns are looked up in one small block of noise made at the start (`makeSoil`).
- **The rules** move on by just the time each frame stands for, at most 1/28 s at once. Every man is given all his fields at once in `spawn`, in one order: leaving a new one out costs a good deal of speed.
- **Fewer dots, but not a soft picture.** The fewer dots are drawn, the harder the finished picture is sharpened (`fine` in `post.js`), and surfaces are read as finely as for the whole screen (`MIP` in
  `chunks.js`). While your bow is drawn, which brings what is far off closer, a machine that has been keeping up draws up to a third more dots each way (`aim` in `pace.js`), and goes back a moment after the shot.
- **Settings**: “If a battle runs slowly” says whether smoothness or sharpness goes first, and “Frame rate” shows the frames a second in the battle.
- **For tests**: with `auto` the watcher is off unless `pace` is given; `fine=0.67` draws two thirds of the dots each way, and `less=0` to `3` leaves things out. `?settle=0` (with `auto` and `freeze`) shows a
  test frame as it was in motion; otherwise a still picture is left to settle first.

## Single combat

Before the lines meet you can call their commander out (`src/battle/challenge.js`). Tribal chiefs nearly always come; others weigh it, and all of
them think harder about it once you have made a name. If he comes, both armies stand where they are and watch, no orders are heard, and
he fights better than he does in the press: he guards well, answers a blow he has stopped, and sometimes strikes twice (`CHAMPION`, by level of
difficulty). What comes of it lasts for the rest of the battle (`HEART`): kill him and your men gain heart and his lose it, on top of
what the death of a commander always costs; refuse his call, or run, and it goes the other way. Killing a man on foot from the saddle counts for less.
In a career it is worth auctoritas, popularity, the army's love and a better story to go with the trophy; everywhere it is worth experience.
A battle in which nobody calls runs exactly as it did before.

## Pauses, and speeches

Two lines of foot cannot go at it without stopping (`src/battle/breather.js`). After some fifteen seconds of it both step back about
seven metres, fresh men come to the front, and they stand and shout for ten seconds or so, throwing whatever they have left. Then they
close again; any one company does this twice at most, and fights longer each time. Men told to hold their ground hold it, and the enemy
does the stepping back. Charge or advance sends yours in first: worth it if they have more wind left than the enemy (the game says when
they have), and not if they have less. The enemy judges it the same way. There is no rest for a side that is outflanked, badly outnumbered,
about to break, or fighting on a wall. Fair fights are won as often as before (`fair-test`, 26 battles each, before and after: charging 9 and
10 on Normal, 4 and 5 on Hard; holding 19 and 19, 15 and 16; on Easy the enemy is made less steady to allow for it; since nerve goes more slowly, charging 12 of 26 on Normal and 4 on Hard, holding 21 and 16, with an enemy who stands to be attacked made a little less steady to allow for it: `TUNE.stood`), and a line that holds is in action for about a quarter longer.

Before a battle the player may say something to his men (`src/battle/speech.js`): three or four speeches suited to the day, each of which
goes home with some troops and not with others. “Follow me” is a promise, to kill two men himself soon after the lines meet, and it is held
against him if he does not. The same speech twice running is worth less, and their commander, if they have one, answers it.
A click cuts it short. Saying nothing changes nothing.

## Surrender, and the chase

A man who is running may throw down his arms and kneel when somebody catches him (`src/battle/pursuit.js`), on either side. He is out of it:
nobody touches him but the player, who can, and is thought the worse of for it by the enemy (who are slower to kneel after that) and in Rome.

When the last of the enemy breaks in the open, the day goes on for up to fifty seconds. Horse that were charging go after them by themselves,
4 sends everybody, 1 calls them back, and Enter ends it. Those on their knees are the prisoners the campaign asks about afterwards, along
with some of the wounded. Companies that broke earlier are off the field by then, but the men you send come up with
some of them on the road, and with more if you have horse to spare. In trials, letting them run took about 15 in a hundred of the men the enemy
began with, wounded included, and sending everybody about 32, with correspondingly fewer going home to fight again. There is no chase from a wall or after a storm, and battles the computer settles
count prisoners as they always did.

When it is your army that has broken, and you are still on your feet, the enemy's horse (or the nearest of their foot) go after your men.
You can leave them to it with Enter, or stand in the road: those within 45 m would rather have you, up to eleven at a time if you go
at them and four if you only look on; none of your own men give themselves up within 24 m of you; and every pursuer you cut down sends four others home. What is saved is saved in the
campaign (`npm run rearguard`). On foot, a raised shield and your face to the horse now keep you on your feet, at a cost in wind, and nobody can
ride you down again for three and a half seconds.

## Standards

When a standard-bearer is killed the standard stays where he fell, and both sides want it (`src/battle/standards.js`; drawn by `banners.js`).

- One of the company goes for it, pulls it up and is the bearer from then on, which puts heart into them. So may one of the enemy, if it is near
  enough and nobody is on him, and he makes off to the rear with it over his shoulder.
- While it is down the company has less heart. While the enemy has it they have a good deal less, and the whole army a little less for each one gone.
  Cut down whoever has it, and it can be won back.
- You can take one up too (E), on foot or from the saddle, one at a time. One of your own goes back to the first of its company that you come to.
  One of theirs goes on your back, and is yours if you are still on your feet at the end. A label over it says whose it is and how to get it, and the small map shows it.
- The report says which were taken and lost. In the campaign a company that has lost its own fights with less heart until it has won again.
  In a career, one taken is worth reputation (most by your own hand) and stands in the villa; one lost costs it, and is remembered until you beat the
  same people and bring it back.

In trials it changed who wins hardly at all: 20 of 20 before and after in an easy battle, 0 and 1 of 12 in a hard one.
At a town's wall they weigh about a seventh as much, and men go only a few steps for one:
they fall at the foot of the ladders where nobody can get at them, and at full weight they broke storming parties early (storms last 150 s on average against 155 s without). Battles the computer settles leave the standards alone. Troopers never stop for one: only men on foot do, and you. `npm run standards` checks all this.

## Sound

Everything heard on the field comes from one recording, `src/assets/sounds.mp3`; `sounds.json` says where each sound begins. `src/game/audio.js` plays it. The
music (`src/game/music.js`) has a piece each for the menu, the house, the city's darker business, the map and the field, and gives way to
speech; it has its own slider under Settings. The cut scenes are read aloud (`src/game/narrator.js`, `narration.mp3`), and hold each picture until the line is finished.

Everything else that is told in a life is read aloud too: the scenes and what comes of them, debates, trials, and the matters that come up on a
campaign. `src/assets/voice.bin` is 1,134 paragraphs end to end, three hours of them, and `voice.json` says where each begins. A paragraph is found by
its own words (`src/career/spoken.js`), after names, sums and dates that differ between lives have been put into words that suit them all: change a
paragraph and it falls silent until it is recorded again. `src/game/voice.js` reads a page as it is put up and stops when you go on. Settings → Read
aloud turns it off. The music now has twelve pieces, with rooms (a garden, a street, camp fires) under some of them.

## Films

Thirty short films (`src/assets/films`, shown by `src/game/films.js`) come before the great moments: one behind the menu, longer ones with a voice
over them when a life or a campaign begins or a campaign ends, and the rest before scenes, each once in a life. A click or Space skips one;
Settings → Films turns them off; a browser that cannot play them goes on without. `?fast` skips them all.

## Models of their own

The furniture, statues, fountain and trophies of the house and the Senate are models (`src/assets/pieces`, 24 of them, 3.5 MB). A place notes what it
wants and where (`Site.piece`) and `src/career/pieces.js` brings them in. `tools/place.html` shows a place from anywhere, for checking.

### Horse that will not stand, and camps

- **Light horse and horse archers** (`src/battle/harry.js`) ride a ring in front of the enemy, loose as they pass, and give ground when he
  comes on. Horse archers shoot over the horse's tail at whoever chases them. Javelin horse ride down bowmen who are caught alone. When their
  missiles are gone yours go out of reach and wait for orders. Heavier horse, bowmen and raised shields are the answers to them. Horse archers can be
  hired in Dacia, on the Black Sea and at Ancyra.
- **Camps.** Besiegers who are attacked in their lines, and an army in the field that has stood a whole season in one place, fight from a marching
  camp: a ditch that slows whoever goes through it, a bank with a palisade, tents, and a gate without doors. One stretch was never finished. The
  attackers go for those two gaps or raise ladders. It counts for as much as the old siege lines did when officers settle the battle (`CAMP_BONUS`).
  To see one: `?auto=1&storm=1,0,defend&camp=roman` (or `attack`, or `camp=barbarian`). `tools/harry-test.mjs` and `tools/camp-test.mjs` check the rules.
- **War elephants** (`src/battle/beasts.js`). A unit is five of them, forty men counting those who serve them; each carries a driver on its neck and two
  men with javelins in a tower. They walk over men in close ranks, throw them with their tusks, and no horse will go near one. The answer is to open
  the ranks (6): men step aside, the animals run through and are stuck with javelins as they pass. Every wound tells on an animal's temper, and burning arrows
  most of all; when its temper goes it runs mad through friend and foe alike, until it makes off, bleeds to death or is put down by its own
  driver. The driver can be shot off its neck. An enemy commander opens his ranks for yours too, and sends his foot in behind his own. In test battles between equal
  armies on Normal, Romans who charge at elephants win about three in eight, and Romans who open their ranks until the elephants are spent win eight in eight.
  Carthage has them from the start and the Greeks at Pergamum, and those two raise more at five towns (`lands` in `src/campaign/data.js`). Rome can only hire them, now and
  then, at Carthago, Cirta or Ancyra, and must hold the town first. They are no use at a wall: in a storm their handlers fight on foot as javelinmen. They can be put into a quick battle in the
  open, on either side or both. The animal is modelled in code (`tools/build-elephant.mjs` makes `src/assets/elephant.bin`), its movements are in
  `src/soldier/elephant.js` and its men are drawn by `src/battle/herdart.js`. Its voice is synthesised (`src/game/trumpet.js`).
  `tools/elephant-test.mjs` checks the rules (`look 0/4` prints a table of who loses what), and `tools/elephant.html` shows one by itself.
- **Slingers** (`src/soldier/sling.js`, `SLING` in `src/battle/sim.js`) outrange bowmen, do not mind the rain, and hurt a man through his mail; shields
  stop them and horse rides them down. They are hired at Palma, Rhodus and Carthago. `tools/sling-test.mjs` checks them.
- **Open order** (`openRanks` in `src/battle/sim.js`) spreads foot out under missiles. Enemy commanders use it too, and one who is losing many men to
  arrows while he waits will attack sooner than he used to. `tools/open-test.mjs` checks it.

## Known limits

- Your spear passes through whoever is not the one man it hits, and through the horse's mane when you aim to the left. A trooper's spear is gone when he draws his sword, and is back in his hand a few
  seconds after the fight has left him; neither is shown being put away. Nobody can be lifted out of the saddle on a point, and nobody throws one.
- Nobody but you is a marksman: bowmen shoot at a unit, not at a man you point out. A rider cannot shoot to his right rear, as his bow is in his left hand. Your fire arrows char a gate and heat an engine, but
  do nothing to a palisade or a roof.
- Slopes and water count in the open field only, not in a storm, and a battle settled by your officers takes no notice of them. A stream has no bridge, and nobody is swept away or drowned in it.
- Reflections are of the sky only: puddles and armour do not mirror the men beside them. Cloaks stream and fold by a formula (`billow` in `material.js`), not as real cloth: they never catch on anything, and
  now and then pass through an arm or a slung shield. The country beyond the field is only scenery. The campaign map has light and shadow but none of the rest of the picture work above.

- The people of the career share a small stock of faces: five men, two old men and three women stand in for every witness, client and
  passer-by. Everybody else goes grey and lined with the years, in
  four steps (`src/career/ages.js`), but soldiers on the battlefield do not. The boy and the girl have no photographed
  face, as everybody else has, and look plainer for it.
- The scenes written since the voices were recorded (protégés, governing, dinners, the enemy, the fire, the marriage, the voting day, the civil war) are text only.
- In a battle the player wears whichever of the soldiers' faces is nearest to the one he chose in his career, not that face itself, and
  his lips do not move when he speaks to his men. In the campaign of 280 BC he has one face, no name of his own, and keeps his skills when the general he rode as dies. His javelins never
  change, and the finer swords differ mostly at the hilt.
- Reins lie knotted on the horse's neck: a rider with a sword and a shield has no hand for them.
- You vault into the saddle and out of it (`vault.js`), about a second each way, and can do nothing else meanwhile; your shield jumps to your
  back and your sword to its scabbard as you begin. The enemy's riders never get down. Your horse cannot jump, and is not attacked while it stands
  riderless.
- The trot is made out of the walk and the canter out of the gallop (`regait` in `horse.js`); a horse backs up by playing the walk in
  reverse. Riders lean into the gallop but do not rise to the stride; a rider who is killed slides
  off beside his horse, or it goes on without him. The whistle is synthesised.
- Archers sling the bow and draw a long knife when the enemy reaches them, but it makes them no better at it: they are still the first to die in a melee.
- Elephants: an animal's skin does not wrinkle as it bends, its tower stays whole however it falls, and men clear out of its way or are thrown, but never climb it or cut its harness.
  The player cannot ride one.
- Men on foot are solid ovals, deeper than they are wide, and rear ranks wait behind the front one or go round it. In a big press they still brush against each other, and now and then a blade or the edge of a shield still passes through the man next door (men in close order carry the sword tucked in and lap their shields, `src/soldier/guards.js` and `Elbows` in `src/battle/repertoire.js`). On top of a stone wall and at its foot about one in a hundred is inside another at any moment, on a palisade up to four, and in a town's streets anything from one to six. Horses are long solid bodies. In a cavalry fight about three in a hundred are inside another at any moment (it was thirteen), and more where a company is squeezed against foot.
- Armies keep to the roads: they move from halt to halt, not freely across country, and there are
  no ambushes or bridges. A camp shows only when it is attacked, not on the map, and is always the same size. Roads take the easiest ground and are not the
  real Roman ones. A long march cannot pass a town that is not
  yours, so it only reaches as far as your own territory, your allies' and its edges. A power has one army in a
  place at most, of eight units.
- On a wall: the climbing and work poses are made in code (the animation library has none). Only the two gate towers can
  be climbed and manned, and a stone never brings down the wall itself, only battlements and bolt-throwers; only you ever jump: soldiers use the ladders and the bank. Fire takes only on engines, never on a palisade; a gate is only charred, by your own fire arrows. Only walled towns are
  stormed this way; an open town, and an assault without a siege are still fought
  in front of the town, and a sally or a relief at the besiegers' camp, with the town out of sight. A siege by sea is treated like one by land.
- Allies lean towards fighting where a friend is fighting,
  and now and then join each other's sieges, but do not time their marches to the season. The rivals seldom trade towns by treaty. Only
  Rome is playable, and only Rome hears from the Senate.
- Late in a long campaign the powers still sit on a few thousand silver each. They hire freely when they are rich, and still end with more than they can use.
- Falling snow settles on men, horses and the dead by how long the battle has lasted, the same on all of them, and never falls off. Prints in it are scattered where feet have passed, thicker the more there were: they are not one man's steps, and a horse leaves the same ones.
  Trees keep their leaves in winter.
- Holding a town is holding its land: ground cannot be taken without the town. The borders are the game's own, not a map of 280 BC, and some
  towns bear names from a later century. Heights on the campaign map are much exaggerated.
- A campaign saved before there were 87 towns opens with the new ones added, free or in the hands of whoever holds the land about them.
- A power's plans take a general's stars into account, not his traits.
- The Greek cities and Carthage share troop types, cavalry and bowmen included.
- Prisoners kneel where they were caught: nobody ties them up or stands over them, and the enemy's commander and riders never give themselves up. If you lose a storm or are killed, nobody is chased.
- Single combat: only in the open, only before the lines meet, only against an army that has a commander, and once in a battle. Nobody interferes, on either side,
  and there is no yielding: one of you dies, or you break it off, or the heralds part you after two and a half minutes.
- Every man has the same body, broader or sparer and up to six in a hundred taller or shorter, whatever his troop type, and his hands are closed for good: fingers do not open to let go of a thing.
  There are eight faces (the scan and seven variants painted onto it), but one head shape: the faces differ in skin, brows, stubble,
  scars and eye colour, not in the bones underneath. Men turn their heads to whoever they are fighting, blink, and
  shut their eyes when they are hit or killed, but the eyes do not move by themselves and faces keep one expression.
- Skirts, crests, flags, manes and tails blow about by rule, from a man's speed and a light breeze (`LOOSE_CLOTH` in `material.js`): they do not touch
  anything, so a flag can pass through its pole. Trousers and sleeves do not swing. Hair is still made of flat locks.
- A bare-chested man's neck is a piece of plain skin laid from the scanned head to the shoulders (`addNeck` in `src/soldier/parts.js`); from very close its lower edge can be made out.
- A spearman draws his sword only when his spear is gone, not because the sword would serve him better.
- A man draws his sword with a proper motion, standing or on the run, unless he has to strike first; but a second
  javelin appears in the fist once the first has gone. The player puts his sword away before the javelin comes up.
- Houses are solid to men, horses and missiles, but nobody can go into one. Men take the shortest way round them (`src/battle/ways.js`), each for himself: a company does not march through a street in column. A street is blocked only at the edge of the middle of the town, and in the same places every time. Nobody puts a fire out, and a burning roof never falls in.
- The voices, the music and the horses were made with audio models and packed by measured loudness: none of it has been mixed by ear. The
  start of each and its words have been checked, by machine. The reader says “your son” or “a great deal of silver” where the page has a name or a sum,
  and the people in a scene do not move their lips to it. One narrator does most of it.
- The films were made by a video model, each on its own: a building or a uniform is not the same from one to the next, and the men in them are nobody in the cast.
- The single file is large, and is read whole before the menu comes up.
- The phone's controls and pages have been tried only on an imitated phone, never on a real one: its speed, heat, battery and sound are unknown. It draws at “Lighter” to begin with, with the
  large pictures at half size. It fetches a good deal the first time (the voices alone are 26 MB), so Wi-Fi is wise, and a phone short of memory may lose the picture (it says so, and offers the last save).
- On a phone the shield finds its own side, and a cut on foot turns you a little towards the nearest enemy; neither happens with a mouse.
- Played as an artifact, saves are also kept in the artifact's own store, private to the player, and the newer copy wins (`src/keep.js`). Settings → “Carry a save across” moves a save
  between that and the downloaded file by copying text; nothing carries itself over.
- Trees and bushes are flat pictures of scanned models, taken from eight sides: they turn to face you and
  look thin if you ride right up to one.
- Ground is churned and stained only on the field itself, not on a wall or its bank; stains do not dry, and only snow takes footprints.
- A corner of the tunic can show through a shield held in the deepest crouch.

See `CREDITS.md` for asset licences.
