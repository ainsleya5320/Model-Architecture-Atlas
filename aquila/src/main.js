// App shell: main menu, the campaign, and the hand-off to the 3D battlefield and back.
import { starsIn } from './campaign/traits.js';
import { WEATHER, weatherFor, snowAt, winterDay, byNight } from './world/weather.js';
import { NAMES, FACTIONS, UNITS, LOOKS, hiredLook, QUIRKS, TOWNS, BUILDINGS, PLAYER, REBELS, the, isTown, nearestTown, nodeName, nodeXY } from './campaign/data.js';
import { RIVERS } from './campaign/rivers.js';
import * as R from './campaign/rules.js';
import { setAge } from './campaign/data.js';
import * as C from './career/career.js';
import { createCareerUI } from './career/ui.js';
import { COMPANIONS } from './career/people.js';
import { march, attackHere, engage } from './campaign/ai.js';
import { createCampaignUI } from './campaign/ui.js';
import { openSettings, LEVELS } from './settings.js';
import { openQuick } from './quick.js';
import { MOST, settle } from './battle/muster.js';
import { SAVE, LIFE, changed, open as openStore, wrap, unwrap, take } from './keep.js';
import { PHONE, say } from './phone.js';
import './lighter.js';
import { music } from './game/music.js';
import { voice } from './game/voice.js';
import { films } from './game/films.js';
import './game/films.css';
import mapUrl from './assets/menu_map.webp?url';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const NUMERAL = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const store = {
  load(key = SAVE) { try { const raw = JSON.parse(localStorage.getItem(key)); if (!raw) return null; setAge(raw.career ? 'career' : 'campaign'); return R.migrate(raw); } catch { return null; } },
  save(state) { try { const key = state.career ? LIFE : SAVE; localStorage.setItem(key, JSON.stringify(state)); changed(key); } catch { /* private mode: play on without saving */ } },
  clear(key = SAVE) { try { localStorage.removeItem(key); changed(key); } catch { /* nothing to clear */ } },
};

// ---------- the battlefield, loaded the first time it is needed ----------
let stage = null;
async function getStage() {
  if (!stage) stage = await (await import('./battle/stage.js')).createStage();
  return stage;
}

/** test: works=ram,tower,tower,mine as the besiegers' kit */
const worksFrom = (s) => { const kit = s.split(','); return { ram: +kit.includes('ram'), tower: kit.filter((k) => k === 'tower').length, mine: +kit.includes('mine'), onager: kit.filter((k) => k === 'onager').length }; };
/** The kind of ground a town's battles are fought on, from where it lies. */
/** A number from 0 to 1 that is always the same for the same n: a place has one weather for a whole season. */
const chance = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const terrainOf = (t) => (/Mountain|Upland|plateau/.test(t.blurb) ? 'hillside' : /Germania|Danube|Britannia|Gaul ·|Dalmatia/.test(t.blurb) ? 'woodland' : /Africa|Numidia|Baetica|Hispania|Attica|Sicilia|Apulia|Lusitania/.test(t.blurb) ? 'heath' : /valley|plain|Vale|Latium/.test(t.blurb) ? 'meadow' : 'downs');

/** Whether a place on the map lies on one of its rivers. */
const onRiver = (n) => { const { x, y } = nodeXY(n); for (const [, line] of RIVERS) { const p = line.split(' ').map(Number); for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < 6) return true; } } return false; };
/** What a commander would be told about the ground, if there is anything to tell. */
const LIE = { stream: ['A stream lies between you, waist deep but for the fords, where the water is white.', 'There is a stream in front of your men. Catch them while they are wading.'], ridge: ['They are along the top of a low ridge: it comes down to nothing at either end.', 'Your men have the top of a low ridge.'], hillside: ['You will be fighting uphill.', 'You have the slope of them.'] };

/** What is said to whoever must break into a camp, and to whoever must hold one. */
const CAMP_OUT = 'The stakes went up in an evening: there are no doors to the gate, and one stretch of the ditch was never finished. Go for the openings, or put ladders to the rest.', CAMP_IN = 'Your men are along the palisade. The gate has no doors and one stretch was never finished, so that is where they will come. Hold (1) keeps the men on the bank.';

/** What to tell the player who must get over a wall, or keep others from getting over it. wall: what it is called; kit: the besiegers' works; guards: what the garrison has ready. */
function wallWords({ attacking, wall, kit, guards }) {
  const engines = [kit.ram && 'a ram', kit.tower && (kit.tower > 1 ? 'two siege towers' : 'a siege tower')].filter(Boolean).join(' and ');
  const holed = kit.mine ? `a length of the ${wall} is already down` : '';
  const pots = kit.ram || kit.tower ? guards?.pitch : 0, bolts = guards?.scorpion, bars = guards?.barricade, has = [pots && 'fire pots for your engines', bolts && 'bolt-throwers on the gate towers', bars && 'barricades across the way to the middle of the town'].filter(Boolean);
  return attacking ? `${holed ? `After the siege, ${holed}. ` : ''}${engines ? `Order the foot to advance or charge ${say('(3 or 4) ', '')}and they will push up ${engines} and raise the ladders; on Hold they will not. Or go and push it yourself${say(': E beside it, on foot', ', on foot')}.` : `Order the foot to advance or charge ${say('(3 or 4) ', '')}and they will raise the ladders against the ${wall}.`} ${kit.ram ? 'The ram has the gate to break. ' : ''}${kit.onager ? `Your stone-thrower${kit.onager > 1 ? 's are' : ' is'} already at work on the battlements, and you can take one over yourself${say(': E beside it, on foot', ', on foot')}. ` : ''}${has.length ? `The garrison has ${has.length > 1 ? `${has.slice(0, -1).join(', ')} and ` : ''}${has[has.length - 1]}. ` : ''}${say('E at a ladder carries it to the wall or, once it is up, climbs it, but a horse cannot, so get down (E) first;', 'At a ladder you can carry it to the wall or, once it is up, climb it, but a horse cannot, so get down first;')} your horsemen fight on foot today.`
    : `The besiegers are coming on with ladders${engines ? `${engines.includes(' and ') ? ',' : ' and'} ${engines}` : ''}${holed ? `, and ${holed}` : ''}. ${kit.ram ? 'Kill the crew and the ram stops until others take their places. ' : ''}${kit.onager ? `Their stone-thrower${kit.onager > 1 ? 's stand' : ' stands'} a long way back: where the battlements are gone there is no cover, so keep clear of the gaps. ` : ''}${pots ? `There is pitch ready on the wall: ${say('F throws', 'throw')} a fire pot at an engine near you. ` : ''}${bolts ? 'Your bolt-throwers are on the gate towers. ' : ''}${bars ? `If the wall is lost, there are barricades in the town to stand behind${say(': H takes the men back to them', '')}. ` : ''}${say('E heaves a ladder away.', 'By the head of a ladder you can heave it away.')} Your garrison mans the wall; you stand on the walkway beside the gate, with your horse in the street behind.`;
}

/** Fight a campaign battle on the field. Returns the outcome in campaign terms, or null if the field cannot be shown. */
async function fight(ctx) {
  const attacking = ctx.attacker === PLAYER;
  const side = (units, f) => {
    const seen = {}, staff = R.generalIn(units)?.gen.staff; // (what those about the general are worth: see career.js, muster)
    return { name: f === REBELS && ctx.band ? ctx.band : FACTIONS[f].name, colour: FACTIONS[f].colour, units: units.map((u) => { const k = UNITS[u.kind], by = u.merc || u.kind, n = (seen[by] = (seen[by] || 0) + 1); return { ref: u, leader: u === R.generalIn(units) ? u.gen.name : null, type: k.type, men: u.men, xp: u.xp, honours: u.honours?.length, nerve: (QUIRKS[u.quirk]?.nerve || 0) + (k.role === 'horse' ? 0 : staff?.foot || 0) - (u.bare ? 6 : 0), dash: k.role === 'horse' ? staff?.horse || 0 : 0, name: u.called || (u.merc ? `${u.merc}${n > 1 ? ' ' + (NUMERAL[n - 1] || n) : ''}` : `${k.short} ${NUMERAL[n - 1] || n}`), look: u.merc || f === REBELS ? hiredLook(u.kind, f) : LOOKS[f], fury: !!k.fury }; }) };
  };
  const mine = side(attacking ? ctx.att : ctx.def, PLAYER), theirs = side(attacking ? ctx.def : ctx.att, attacking ? ctx.defender : ctx.attacker);
  // what each side's position and commander are worth to its men's nerve
  const camp = R.inCamp(ctx), open = ctx.kind === 'field';
  const ground = open || camp ? 0 : (3 + 5 * ctx.walls) * (1 - (ctx.breach || 0)), tired = ctx.sea ? -4 : 0;
  const general = R.generalIn(attacking ? ctx.att : ctx.def)?.gen, theirGeneral = R.generalIn(attacking ? ctx.def : ctx.att)?.gen;
  const nerve = [(attacking ? tired : ground) + 1.5 * starsIn(general, ctx.kind, attacking), (attacking ? ground : tired) + 1.5 * starsIn(theirGeneral, ctx.kind, !attacking)];
  campaign.show(false);
  let battle;
  try {
    const s = await getStage();
    const { battleFromArmies, battleOutcome } = await import('./battle/scenario.js');
    // a fight on the road has no town in sight, and is fought over the country of the nearest one
    const here = isTown(ctx.to), near = nearestTown(ctx.to), town = TOWNS[near], held = campaign.state.towns[near], name = here ? town.name : nodeName(ctx.to), hilly = terrainOf(town), storming = ctx.kind === 'storm';
    // by a river it is fought across the river; and in broken country, as often as not, for a ridge
    const terrain = storming || camp ? hilly : onRiver(ctx.to) ? 'stream' : !here && /hillside|downs|heath/.test(hilly) && chance(ctx.to * 13 + 5) < 0.5 ? 'ridge' : hilly;
    const turn = campaign.state.turn, season = turn % 4, lying = params.has('snow') ? +params.get('snow') : snowAt(season, 58 - town.y / 30, hilly === 'hillside', chance(turn * 7 + near));
    const built = here ? held.b.walls : 0, wall = built ? BUILDINGS.walls.levels[built - 1].toLowerCase() : '';
    // the town stands behind whoever holds it: the defenders of an assault or a storm, the attackers in a sally or a relief;
    // in a fight before a town, behind the side it belongs to, and if it belongs to neither it is not on the field
    const mineBehind = open ? (held.owner === PLAYER ? true : held.owner === (attacking ? ctx.defender : ctx.attacker) ? false : null) : attacking === camp;
    // men attacked in their camp fight at its ditch, with nothing of the town in sight
    const lines = camp ? { culture: FACTIONS[ctx.defender].culture, walls: 1, camp: true } : null;
    const where = here ? `before ${name}` : `on ${name}`;
    // a storm of a walled town is fought at the wall itself: ladders, and whatever the siege has opened
    const walled = ctx.kind === 'storm' && built > 0, breach = ctx.breach || 0;
    const kit = ctx.works || { ram: 1, tower: 0, mine: +(breach >= 0.59) };
    const onWall = [`The storming of ${name}`, wallWords({ attacking, wall, kit, guards: ctx.guards })];
    const foe = the(attacking ? ctx.defender : ctx.attacker, true);
    const intro = {
      assault: attacking ? [`The assault on ${name}`, `The enemy ${wall ? `has come out from the ${wall} to meet you` : 'is drawn up before the town'}, and will hold that ground until you close.`] : [`The defence of ${name}`, `${foe} ${ctx.sea ? 'came ashore this morning' : 'came up the road this morning'}. Your men are drawn up before the town.`],
      storm: walled ? onWall : attacking ? [`The storming of ${name}`, `Your rams have opened the ${wall || 'defences'} in places. The garrison has formed up before the breach, and will hold that ground until you close.`] : [`The storming of ${name}`, `The besiegers have opened the ${wall || 'defences'} in places and are coming for the breach. Your garrison is drawn up before it.`],
      sally: attacking ? [`The sally from ${name}`, `The gates are open behind you, and the besiegers have stood to arms in their camp. ${CAMP_OUT}`] : [`The siege lines before ${name}`, `The gates of ${name} have opened and the garrison is coming for your camp. ${CAMP_IN}`],
      relief: attacking ? [`The relief of ${name}`, `Your army has joined the garrison before the town, and the besiegers have stood to arms in their camp. ${CAMP_OUT}`] : [`The siege lines before ${name}`, `A relieving army has joined the garrison and is coming for your camp. ${CAMP_IN}`],
      field: camp ? (attacking ? [`The camp ${where}`, `${foe} will not come out. ${CAMP_OUT}`] : [`The camp ${where}`, `${foe} came up the road this morning, and is coming for your camp. ${CAMP_IN}`]) : attacking ? [`The battle ${where}`, `${foe} ${here ? 'is drawn up in the open' : 'bars the road'}, and will hold that ground until you close.`] : [`The battle ${where}`, `${foe} ${here ? 'has come up' : 'came up the road this morning'}, and is coming on. Your men are drawn up to receive them.`],
    }[ctx.kind || 'assault'];
    battle = await s.run({
      field: { terrain, snow: lying, weather: params.get('weather') || byNight(winterDay(weatherFor(season, chance(turn * 31 + ctx.to)), lying, chance(turn * 17 + ctx.to)), walled || camp, chance(turn * 23 + ctx.to * 5)), seed: ctx.to + 1, defender: (camp ? !attacking : mineBehind ?? !attacking) ? -1 : 1, town: lines || (here && mineBehind !== null ? { culture: FACTIONS[TOWNS[near].owner].culture, walls: built } : null), storm: walled ? { breach, works: kit, defences: ctx.guards || null } : camp ? { breach: 0 } : null },
      hero: campaign.state.hero, face: campaign.state.career?.me.face, mates: general?.me ? withYou(campaign.state.career) : [],
      build: (o) => battleFromArmies({ ...o, mine, theirs, enemyAttacks: !attacking, moraleBonus: nerve }),
      intro: { sub: intro[0], when: R.dateOf(turn), fine: `${intro[1]} ${storming || !LIE[terrain] ? '' : LIE[terrain][(mineBehind ?? !attacking) ? 1 : 0] + ' '}${general ? `You ${(walled || camp) && !attacking ? 'command' : 'ride'} as ${general.name}.` : `No general is with this army; you ${(walled || camp) && !attacking ? 'command' : 'ride'} as its senior centurion.`}${theirGeneral ? ` ${theirGeneral.name} leads the enemy: look for the crest.` : ''}` },
      exit: 'Return to the campaign', withdraw: attacking ? 'Sound the retreat' : 'Abandon the field',
    });
    campaign.show(true);
    const out = battleOutcome(battle), left = (list) => list.map((x) => x.men), { kills, playerFell, chiefFell, ownChief, withdrawn, duel, fair, taken, slain } = out;
    const poles = { mine: out.poles.mine, lost: out.poles.lost.map((x) => ({ id: x.ref?.id, name: x.name })) }; // the standards that changed hands for good
    const you = { won: out.won, poles, kills, fell: playerFell, chiefFell, ownChief, withdrawn, duel, fair, taken, slain, foe: theirGeneral?.name, mates: out.mates || {} }; // what the player did himself
    return attacking ? { you, poles, taken, attackerWon: out.won, best: out.best, playerFell: out.playerFell, chiefFell: out.chiefFell, att: left(out.mine), def: left(out.theirs) } : { you, poles, taken, attackerWon: !out.won, best: out.best, playerFell: out.playerFell, chiefFell: out.chiefFell, att: left(out.theirs), def: left(out.mine) };
  } catch (err) {
    console.error(err);
    $('overlay').hidden = true; $('view').hidden = true; $('hud').hidden = true;
    campaign.show(true);
    return null;
  }
}

// ---------- screens ----------
const menu = $('menu');
menu.style.setProperty('--map', `url("${mapUrl}")`);
const campaign = createCampaignUI({ root: $('campaign'), fight, save: store.save, onMenu: (lost) => { if (lost) store.clear(campaign.state?.career ? LIFE : SAVE); campaign.show(false); showMenu(); }, life: () => life });
const life = createCareerUI({ root: $('career'), save: store.save, onMenu: (over) => { if (over) store.clear(LIFE); campaign.show(false); showMenu(); }, endSeason: () => { campaign.show(true); campaign.endSeason(); }, toMap: () => campaign.show(true), skirmish,
  self: async () => { $('career').hidden = true; campaign.show(true); await campaign.me(); campaign.show(false); $('career').hidden = false; } });

/** A fight that is part of a scene. Resolves to { won, kills, fell, mates }. */
async function skirmish(b) {
  try {
    const s = await getStage(), { battleFromArmies, battleOutcome } = await import('./battle/scenario.js'), { STATS } = await import('./battle/sim.js'), c = campaign.state.career, staff = c ? C.muster(campaign.state) : { foot: 0, horse: 0 };
    const side = (list, name, colour, look) => ({ name, colour, units: list.map((u) => ({ type: u.type, men: u.men, xp: u.xp || 0, name: u.name, fury: !!u.fury, look: u.look || LOOKS[look], leader: u.leader || null, nerve: !look && !STATS[u.type].mounted ? staff.foot : 0, dash: !look && STATS[u.type].mounted ? staff.horse : 0 })) });
    const mine = side(b.mine, 'Your men', FACTIONS[PLAYER].colour, PLAYER), foes = b.theirs.map((u, i) => ({ ...u, leader: i ? null : b.foe.chief || null })), theirs = side(foes, b.foe.name, b.foe.colour || '#7d6a4c', b.foe.look ?? 1);
    const battle = await s.run({ hero: campaign.state.hero, face: c?.me.face, mates: withYou(c), build: (o) => battleFromArmies({ ...o, mine, theirs, enemyAttacks: !!b.defend }), field: { terrain: b.terrain || 'meadow', snow: 0, weather: b.weather || 'fair', seed: campaign.state.turn + 7, defender: b.defend ? -1 : 1 }, intro: { sub: b.title, fine: b.fine || '' }, exit: 'Go on', withdraw: b.defend ? 'Get away' : 'Call it off' });
    const out = battleOutcome(battle); return { won: out.won, kills: out.kills, fell: out.playerFell, mates: out.mates || {} };
  } catch (err) { console.error(err); $('overlay').hidden = true; $('view').hidden = true; $('hud').hidden = true; return { won: Math.random() < 0.6, kills: 0, fell: false, mates: {} }; }
}
/** The companions who take the field beside him. */
function withYou(c) { return c ? c.retinue.filter((m) => COMPANIONS[m.id].fights && !m.leads && !m.hurt).map((m) => ({ id: m.id, name: COMPANIONS[m.id].name, skill: m.skill + (m.sworn ? 1 : 0), guard: m.sworn && m.id === 'dagomar' })) : []; }

// what is playing follows what is on screen: the menu, the house and the pages of a life, its darker rooms, the map, the field
const DARK = /^(rubicon|ruin|escape|pirates|fire|mutiny|ultimatum|warn|revolt|hunger|suit|blood|plot|oldenemy|wildson|gang)/, GRIEF = /^(ides|disaster|sisterdies|crassipesdies|pyre|nasopyre|fallen|emptyhouse|coldhouse|thewill|evening|pardoned|friend_)/, GRAND = /^(triumph|victory|crown|procession)$/, FIRST = /^(oath|prologue|statesman|laid)$/;
let fought = 0, fighting = false;
setInterval(() => {
  const on = (id) => { const e = $(id); return e && !e.hidden; }, c = campaign.state?.career, room = $('career'), now = life.showing || '';
  if (films.on) return music.play(null);
  if (on('view')) { const b = stage?.battle; if (!fighting) { fighting = true; fought++; } music.play(b?.result ? null : b?.rampart ? 'siege' : fought & 1 ? 'battle' : 'battle2'); music.step(b?.melee ? 0.6 : 1); return; }
  fighting = false;
  if (on('career')) {
    const scene = room.classList.contains('scening'), court = scene && room.querySelector('.court'), talk = scene && !!room.querySelector('.floor, .vote, .court'), away = c?.place && c.place !== 'rome';
    const what = room.classList.contains('making') || FIRST.test(now) ? 'theme' : GRAND.test(now) ? 'triumph' : GRIEF.test(now) ? 'grief' : court || DARK.test(now) ? 'intrigue' : talk || now === 'election' ? 'senate' : c && (c.phase === 'war' || c.phase === 'dictator') ? 'power' : 'house';
    music.play(what, talk ? 'murmur' : away ? 'fires' : room.classList.contains('walking') || life.page === 'house' ? 'garden' : life.page === 'city' ? 'street' : null);
  } else if (on('campaign')) music.play(campaign.state?.turn & 4 ? 'summer' : 'march'); else if (on('menu')) music.play('theme');
}, 400);

films.behind(menu, 'camp');
function showMenu() {
  voice.forget();  menu.hidden = false; const mine = store.load(LIFE); $('life').hidden = !mine; const c = mine?.career;
  if (c) { $('life').childNodes[0].textContent = `Continue as ${C.fullName(c)}`; $('life').querySelector('small').textContent = `${R.dateOf(mine.turn)} · aged ${C.ageOf(mine)} · ${c.phase === 'war' ? 'at war with the Senate' : c.phase === 'dictator' ? 'dictator' : c.held.length ? 'has been ' + c.held[c.held.length - 1] : 'on the lowest rung'}`; }
  $('newlife').classList.toggle('lead', !mine);
  const saved = store.load(); $('continue').hidden = !saved;
  if (saved) $('continue').querySelector('small').textContent = `${R.dateOf(saved.turn)} · ${R.townsOf(saved, PLAYER).length} towns · ${LEVELS[saved.level ?? 1].toLowerCase()}`;
  choose(false);
}
function startCampaign(state) { setAge(state.career ? 'career' : 'campaign'); menu.hidden = true; campaign.start(state); store.save(state); if (state.career) { campaign.show(false); life.start(state); } }
/** Show the choice of difficulty for a new campaign in place of the menu's buttons, or put them back. */
function choose(on) { menu.classList.toggle('choosing', on); $('levels').hidden = !on; $('levels').firstElementChild.textContent = store.load() ? 'This starts over: the saved campaign will be lost.' : 'How hard should it be?'; }
$('new').addEventListener('click', () => choose(true));
$('levels').addEventListener('click', async (e) => {
  const level = e.target.closest('button')?.dataset.level;
  if (level === '') choose(false); else if (level) { setAge('campaign'); await films.play('film:campaign'); startCampaign(R.newCampaign(+(params.get('seed') || 0) || (Date.now() % 1e9), +level)); }
});
$('newlife').addEventListener('click', async () => {
  if (store.load(LIFE) && !$('newlife').dataset.sure) { $('newlife').dataset.sure = 1; $('newlife').querySelector('small').textContent = `The life you have begun will be lost. ${say('Click', 'Tap')} again if you mean it.`; return; }
  delete $('newlife').dataset.sure; menu.hidden = true; const me = await life.create(+(params.get('seed') || 0) || (Date.now() % 1e9)); if (!me) return showMenu(); $('career').hidden = true; life.theatre?.stop(); await films.play('film:life'); startCampaign(C.newCareer(me));
});
$('life').addEventListener('click', () => { const s = store.load(LIFE); if (s) startCampaign(s); });
/** Carrying the saves from one copy of the game to another: only from the menu, where no game is under way. */
const carry = { wrap, unwrap, say: (saves) => [saves[LIFE] && 'a life', saves[SAVE] && 'a campaign'].filter(Boolean).join(' and '), clash: (saves) => [LIFE, SAVE].some((k) => saves[k] && store.load(k)), take: (saves) => { take(saves); showMenu(); } };
$('setup').addEventListener('click', () => openSettings({ carry }));
$('continue').addEventListener('click', () => { const s = store.load(); if (s) startCampaign(s); });
$('quick').addEventListener('click', () => openQuick({ start: orderedBattle, phone: PHONE }));

/** A battle to order, from the quick battle page; the page comes up again after it, as it was left. */
async function orderedBattle(choice) {
  menu.hidden = true;
  try {
    const s = await getStage(), { battleFromArmies } = await import('./battle/scenario.js'), { muster, odds } = await import('./battle/muster.js'), one = (l) => l[Math.floor(Math.random() * l.length)];
    const m = muster(choice), kinds = Object.keys(s.terrains).filter((t) => !m.town || !/ridge|stream/.test(t)), terrain = choice.terrain !== 'any' && kinds.includes(choice.terrain) ? choice.terrain : one(kinds);
    const weather = choice.weather === 'any' ? weatherFor(Math.floor(Math.random() * 3), Math.random()) : choice.weather, wall = choice.walls > 1 ? 'stone walls' : 'palisade';
    const chief = NAMES[choice.foe]; if (chief && m.theirs.units[0]) m.theirs.units[0].leader = `${one(chief.first)} ${one(chief.second)}`;
    const fine = `${odds(choice)} ${m.town ? wallWords({ attacking: m.attack, wall, kit: m.storm.works, guards: m.storm.defences }) : `You are drawn up on ${s.terrains[terrain].label}, ${WEATHER[weather].label}. ${LIE[terrain]?.[0] || ''}`}`;
    await s.run({
      hero: (store.load(LIFE) || store.load())?.hero, build: (o) => battleFromArmies({ ...o, mine: m.mine, theirs: m.theirs, enemyAttacks: !m.attack || !m.town, moraleBonus: m.moraleBonus, most: MOST.desk, abreast: 5 }),
      field: { terrain, snow: weather === 'snow' ? 0.8 : 0, weather, defender: m.attack && m.town ? 1 : -1, ...(m.town ? { town: m.town, storm: m.storm } : {}) },
      intro: { sub: m.town ? (m.attack ? 'The storming of the town' : 'The defence of the town') : 'A field battle', fine }, exit: 'Back to the quick battle page', withdraw: 'Quit the field',
    });
  } catch (err) { console.error(err); $('overlay').hidden = true; $('view').hidden = true; $('hud').hidden = true; showMenu(); $('menuNote').textContent = 'The battlefield needs WebGL 2, which this browser or machine would not provide.'; return; }
  showMenu(); $('quick').click();
}

async function quickBattle() {
  menu.hidden = true;
  try {
    const s = await getStage();
    const { standardBattle } = await import('./battle/sim.js');
    const kinds = Object.keys(s.terrains), terrain = params.get('terrain') || kinds[params.has('seed') ? +params.get('seed') % kinds.length : Math.floor(Math.random() * kinds.length)];
    const season = Math.floor(Math.random() * 4), lying = params.has('snow') ? +params.get('snow') : params.has('auto') ? 0 : snowAt(season, 48, terrain === 'hillside', Math.random());
    const weather = params.get('weather') || (params.has('auto') ? 'fair' : winterDay(weatherFor(season, Math.random()), lying, Math.random()));
    if (params.get('storm')) {
      // test: storm=walls,breach,attack|defend[,cohorts,warbands] puts a walled town on the field and storms it (camp=roman|barbarian: a marching camp)
      const [walls, breach, who, nr = 3, ng = 4] = params.get('storm').split(','), attack = who !== 'defend';
      const { battleFromArmies } = await import('./battle/scenario.js');
      const army = (f, list) => ({ name: FACTIONS[f].name, colour: FACTIONS[f].colour, units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type[0].toUpperCase()}${type.slice(1)} ${NUMERAL[i] || i + 1}`, fury: !!fury, look: LOOKS[f] })) });
      const rome = army(0, [...Array(+nr).fill(['legionary', 40]), ['archer', 24], ['cavalry', 16]]), gaul = army(1, [...Array(+ng).fill(['tribesman', 42, true]), ['archer', 24], ['cavalry', 16]]);
      await s.run({ build: (o) => battleFromArmies({ ...o, mine: rome, theirs: gaul, enemyAttacks: !attack, moraleBonus: attack ? [0, 8] : [8, 0] }), field: { terrain, snow: lying, weather, defender: attack ? 1 : -1, town: { culture: params.get('camp') || (attack ? 'barbarian' : 'roman'), walls: +walls, camp: params.has('camp') }, storm: { breach: +breach, defences: { pitch: +(params.get('ready') || '').includes('pitch'), scorpion: +(params.get('ready') || '').includes('scorpion'), barricade: +(params.get('ready') || '').includes('barricade') }, works: params.has('works') ? worksFrom(params.get('works')) : null } }, intro: { sub: 'A storm', fine: 'Test.' }, exit: 'Back to the menu', withdraw: 'Quit the field' });
      return showMenu();
    }
    if (params.get('field')) {
      // test: field=heavy,levy|cavalry,tribesman puts any troops on the field, ours | theirs (side=defend: they come to us; look=2|1: whose colours each wears)
      const { battleFromArmies } = await import('./battle/scenario.js'), [a, b] = params.get('field').split('|'), [la, lb] = (params.get('look') || '0|1').split('|');
      const army = (l, f) => ({ name: FACTIONS[f].name, colour: FACTIONS[f].colour, units: l.split(',').map((type, i) => ({ type, men: { elephant: 40, cavalry: 16, lighthorse: 16, horsearcher: 16, cataphract: 14, archer: 24, slinger: 24, skirmisher: 30, falxman: 32, noble: 36, tribesman: 46 }[type] || 40, xp: +(params.get('xp') || 0), name: `${type[0].toUpperCase()}${type.slice(1)} ${i + 1}`, fury: type === 'tribesman' || type === 'noble', look: LOOKS[f], leader: f !== +la && !i ? params.get('chief') : null })) });
      await s.run({ build: (o) => battleFromArmies({ ...o, mine: army(a, +la), theirs: army(b, +lb), enemyAttacks: params.get('side') === 'defend' }), field: { terrain, snow: lying, weather }, intro: { sub: 'A trial of arms', fine: '' } });
      return showMenu();
    }
    const chief = NAMES[1], one = (l) => l[Math.floor(Math.random() * l.length)], lord = params.has('auto') ? params.get('chief') : `${one(chief.first)} ${one(chief.second)}`;
    await s.run({ hero: params.has('auto') ? undefined : (store.load(LIFE) || store.load())?.hero, build: (o) => { const b = standardBattle(o); if (lord) b.crown(lord); return b; }, field: { terrain, snow: lying, weather }, intro: { sub: 'A field battle in Gaul', fine: `Three centuries are drawn up on ${s.terrains[terrain].label}, ${WEATHER[weather].label}, with archers behind them and allied horse on the right. Four warbands are coming on, with hunters and noble horse of their own.${lord ? ` ${lord} leads them: look for the crest.` : ''}` }, exit: 'Back to the menu', withdraw: 'Quit the field' });
  } catch (err) {
    console.error(err);
    $('overlay').hidden = true; $('view').hidden = true;
    $('menuNote').textContent = 'The battlefield needs WebGL 2, which this browser or machine would not provide.';
  }
  showMenu();
}

// test and deep-link entry points
window.__app = { campaign, life, store, R, C, startCampaign, skirmish, march, attackHere, engage };
if (params.has('muster')) orderedBattle(settle(Object.fromEntries(params.get('muster').split(',').map((kv) => kv.split(':'))))); // test: muster=kind:hold,foes:500,men:200,works:tower
else if (params.has('auto') && !params.has('campaign')) quickBattle();
else if (params.get('career') === 'new') startCampaign(C.newCareer({ seed: +(params.get('seed') || 1), level: +(params.get('level') ?? 1), stock: params.get('stock') || 'old', face: +(params.get('face') || 0) }));
else if (params.get('career') === 'continue' && store.load(LIFE)) startCampaign(store.load(LIFE));
else if (params.get('campaign') === 'new') startCampaign(R.newCampaign(+(params.get('seed') || 1), +(params.get('level') ?? 1)));
else if (params.get('campaign') === 'continue' && store.load()) startCampaign(store.load());
else {
  if (PHONE) $('menuNote').textContent = 'Turn the phone on its side for battles. The campaign saves in this browser at the end of every season.'; else $('menuNote').textContent = `Plays best on a computer with a mouse. ${$('menuNote').textContent}`;
  showMenu();
  // played as an artifact: the saves are kept there too, and may be newer than this browser's
  const note = $('menuNote'), said = note.textContent;
  if (window.claude?.use) note.textContent = 'Looking for your saved games…';
  openStore(() => !menu.hidden && !menu.classList.contains('choosing')).then((kept) => {
    note.textContent = kept ? "Your games are saved here at the end of every season, and you can go on with them on a computer or on a phone." : said;
    if (kept && !menu.hidden && !menu.classList.contains('choosing')) showMenu();
  });
}
