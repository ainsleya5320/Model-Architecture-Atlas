// Campaign rules: everything that changes the campaign state. No DOM here, so the whole
// campaign can be played headless (see tools/campaign-test.mjs).
import { the, verb, TOWNS, ROUTES, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, NAMES, COMPANIES, COUNTRY, QUIRKS, CAPTAINS, REPUBLIC, LINKS, STACK_LIMIT, WIN_CITIES, TOWNS_OF, OWNERS_100, WAYPOINTS, mostOf, chiefOf, PLAYER, REBELS, SEASONS, START_YEAR, unitsOf, nativeTo, buildCost, buildTurns, isTown, nodeName, nearestTown, linkBetween, speedOf, waypoint } from './data.js';
import * as H from './hero.js';
import { TRAITS, INBORN, has, gain, lose as shed, starsIn, orderOf, taxOf } from './traits.js';

const NF = FACTIONS.length;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- state ----------
export function rand(state) {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pick = (state, list) => list[Math.floor(rand(state) * list.length)];

export function makeUnit(state, kind, men = UNITS[kind].men, xp = 0) { return { id: state.nextId++, kind, men, xp, mp: speedOf(kind) }; }

export const SAVE_VERSION = 4;

/** Where elephants are already stabled when a campaign opens, if the town's people keep them. */
const HERDS = ['Carthago', 'Pergamum'];
/** level: 0 easy, 1 normal, 2 hard. It is kept in the save; saves from before there were levels are normal. */
/** `owners` (one power for each town) lays the world out another way: then nobody is at war, and the player holds nothing until he is given it. */
export function newCampaign(seed = 1, level = 1, owners = null) {
  const state = { v: SAVE_VERSION, level, turn: 0, seed: seed | 0, nextId: 1, treasury: [800, 420, 520, 480, 400, 0], alive: FACTIONS.map(() => true), over: null, log: [], rel: [], standing: [], warTurns: [], truce: [], mission: null, missionWait: 0, missions: 0, armies: [], treaties: [], memory: {}, calls: [], companies: [], towns: [] };
  for (let a = 0; a < NF; a++) {
    state.rel.push(FACTIONS.map((_, b) => (a === b ? 'self' : a === REBELS || b === REBELS ? 'war' : 'peace')));
    state.standing.push(FACTIONS.map(() => 0)); state.warTurns.push(FACTIONS.map(() => 0)); state.truce.push(FACTIONS.map(() => 0));
  }
  state.hero = H.newHero();
  if (level === 0) state.treasury[PLAYER] += 600;
  const war = (a, b) => { state.rel[a][b] = state.rel[b][a] = 'war'; state.standing[a][b] = state.standing[b][a] = -40; };
  if (!owners) { war(0, 1); war(2, 3); }
  for (const T of TOWNS) {
    const t = owners ? { ...T, owner: owners[T.id] } : T;
    const f = FACTIONS[t.owner], capital = f.capital === t.id, kinds = unitsOf(f.culture);
    const foot = kinds.filter((k) => !UNITS[k].role), basic = foot.find((k) => UNITS[k].barracks === 0), best = foot.filter((k) => UNITS[k].barracks > 0);
    const bows = kinds.find((k) => UNITS[k].role === 'bows'), horse = kinds.find((k) => UNITS[k].role === 'horse');
    const town = { owner: t.owner, origin: t.owner, tax: 1, unrest: 0, pop: t.income * 100, b: { farms: t.income > 100 ? 1 : 0, market: capital || t.income > 90 ? 1 : 0, barracks: capital ? 1 : 0, walls: capital ? 2 : t.strength > 35 ? 1 : 0, temple: 0 }, build: null, queue: [], siege: null, units: [] };
    if (t.owner === PLAYER) {
      const set = capital ? ['legion', 'legion', 'legion', 'auxilia', 'archers', 'equites', 'watch'] : ['auxilia', 'auxilia', 'watch'];
      if (capital) town.b.barracks = 2;
      for (const k of set) town.units.push(makeUnit(state, k));
    } else {
      // (a town that stands alone has shut itself behind a palisade, and every man in it is a soldier)
      const alone = t.owner === REBELS, n = clamp(Math.round(t.strength / (alone ? 10 : 15)), alone ? 2 : 1, 5);
      if (alone) town.b.walls = 1;
      for (let i = 0; i < n; i++) town.units.push(makeUnit(state, i < (capital ? 2 : t.strength > 45 ? 1 : 0) ? best[0] : basic));
      // bigger garrisons have bowmen, and the strongest some horse
      if (n >= 3) town.units.push(makeUnit(state, bows));
      if (capital || t.strength > 50) town.units.push(makeUnit(state, horse));
      if (f.culture === 'civilised' && HERDS.includes(t.name)) town.units.push(makeUnit(state, 'elephants'));
    }
    state.towns.push(town);
  }
  // every power starts with a commander at its capital, and the larger ones with a second in the field
  for (let f = 0; f < REBELS; f++) {
    const capital = FACTIONS[f].capital;
    if (capital < 0) continue;
    appoint(state, f, capital, f === PLAYER ? 2 : 2 + Math.floor(rand(state) * 2));
    const rest = townsOf(state, f).filter((i) => i !== capital).sort((a, b) => stackStrength(state.towns[b].units) - stackStrength(state.towns[a].units));
    if (rest.length >= 3) appoint(state, f, rest[0], 1);
  }
  if (owners) return state;
  const first = TOWNS.findIndex((t) => t.name === 'Arretium');
  state.mission = { kind: 'take', town: first, due: 6, reward: 320 };
  state.towns[first].b.walls = 0; // the first order need not be a siege
  note(state, 'The Senate gives you the legions. The Celts are already over the Po.', '');
  note(state, `The Senate instructs you: take ${TOWNS[first].name} by ${dateOf(state.mission.due)}.`, '', first);
  return state;
}

/** Where the halts on the roads were when the map had twenty-four towns: x and y, by number from 24. */
const OLD_HALTS = '638,492 548,421 461,413 448,377 562,361 607,328 583,343 666,350 412,404 345,422 299,330 414,262 374,320 310,445 315,505 194,529 269,162 482,637 102,561 206,521 120,610 235,510 160,548 795,568 876,506 847,504 797,455 989,522 732,472 799,432 670,366 716,409 762,385 770,337 720,302 887,385 948,351 593,291 533,266 452,307'.split(' ').map((p) => p.split(',').map(Number));
/**
 * Brings a save from before there were lesser towns into the wider world. A lesser town goes with the chief city of its province; the
 * new provinces are as they are at the start of the age. Armies on the old roads move to the nearest free halt on the new ones.
 */
function widen(state) {
  const had = state.towns.length, who = (f) => (state.alive[f] ? f : state.career && f === REPUBLIC ? PLAYER : REBELS);
  for (const T of TOWNS.slice(had)) {
    const chief = chiefOf(T.id), f = chief < had ? state.towns[chief].owner : who(state.career ? OWNERS_100[T.id] : T.owner), kinds = unitsOf(FACTIONS[f].culture), basic = kinds.find((k) => !UNITS[k].role && UNITS[k].barracks === 0);
    state.towns.push({ owner: f, origin: f, tax: 1, unrest: 0, pop: T.income * 100, b: { farms: 0, market: 0, barracks: 0, walls: T.strength > 35 ? 1 : 0, temple: 0 }, build: null, queue: [], siege: null, units: Array.from({ length: f === PLAYER ? 1 : clamp(Math.round(T.strength / 15), 1, 3) }, () => makeUnit(state, basic)) });
  }
  if (had >= TOWNS.length) return;
  if (state.career?.post?.towns) for (const p of state.career.post.towns.slice()) for (const i of TOWNS_OF[TOWNS[p].prov]) if (state.towns[i].owner === PLAYER && !state.career.post.towns.includes(i)) state.career.post.towns.push(i);
  const taken = new Set();
  const moved = (n, claim = false) => {
    if (n === undefined || n < had) return n;
    const [x, y] = OLD_HALTS[n - had] || [0, 0]; let best = WAYPOINTS[0].id, bd = 1e9;
    for (const w of WAYPOINTS) { const d = (w.x - x) ** 2 + (w.y - y) ** 2; if (d < bd && !(claim && taken.has(w.id))) { bd = d; best = w.id; } }
    if (claim) taken.add(best);
    return best;
  };
  for (const a of state.armies || []) { a.at = moved(a.at, true); a.from = moved(a.from); if (a.goal !== undefined) a.goal = moved(a.goal); }
}

/** Bring a saved campaign up to the current rules. Returns null for a save that cannot be read. */
export function migrate(state) {
  if (!state || !Array.isArray(state.towns) || ![1, 2, 3, SAVE_VERSION].includes(state.v)) return null;
  if (state.v === 1) {
    // before sieges, generals and the Senate
    for (const t of state.towns) t.siege = null;
    state.mission = null; state.missionWait = 1; state.missions = 0;
    for (let f = 0; f < REBELS; f++) {
      const held = townsOf(state, f).filter((i) => state.towns[i].units.length).sort((a, b) => stackStrength(state.towns[b].units) - stackStrength(state.towns[a].units));
      if (held.length) appoint(state, f, held[0], 2);
    }
    state.v = 2;
  }
  if (state.v === 2) {
    // before armies in the field: siege lines become an army standing before the town
    state.armies = [];
    const fresh = (u) => { u.mp = u.moved ? 0 : speedOf(u.kind); delete u.moved; };
    state.towns.forEach((t, i) => {
      t.units.forEach(fresh);
      if (!t.siege) return;
      t.siege.units.forEach(fresh);
      state.armies.push({ id: state.nextId++, f: t.siege.by, at: i, from: t.siege.from, units: t.siege.units });
      t.siege = { by: t.siege.by, turns: t.siege.turns };
    });
    state.v = 3;
  }
  if (state.v === 3) { widen(state); state.v = SAVE_VERSION; }
  // (a save from before treaties had terms has none running)
  state.treaties ??= []; state.memory ??= {}; state.calls ??= []; state.companies ??= [];
  state.hero = H.mend(state.hero);
  return state;
}

export function note(state, text, tone = '', town = -1) { state.log.push({ turn: state.turn, text, tone, town }); if (state.log.length > 400) state.log.shift(); }
export const dateOf = (turn) => { const y = START_YEAR + Math.floor(turn / 4); return `${SEASONS[turn % 4]}, ${Math.abs(y)} ${y < 0 ? 'BC' : 'AD'}`; };
export const townsOf = (state, f) => state.towns.map((t, i) => (t.owner === f ? i : -1)).filter((i) => i >= 0);
/** How much a power holds, counted in chief cities: three lesser towns weigh about as much as one. */
export const realm = (state, f) => state.towns.reduce((n, t, i) => n + (t.owner === f ? (TOWNS[i].chief ? 1 : 0.35) : 0), 0);
export const citiesOf = (state, f) => state.towns.reduce((n, t, i) => n + (t.owner === f && TOWNS[i].chief ? 1 : 0), 0);
/** Does one hand hold the whole of a town's province? (Not said of a province that is only one town.) The Republic's governor and the Republic count as one. */
export function whole(state, i) { const all = TOWNS_OF[TOWNS[i].prov], f = state.towns[i].owner; return all.length > 1 && f !== REBELS && all.every((n) => state.towns[n].owner === f || twin(state, f) === state.towns[n].owner); }
/** What that is worth: public order in each of its towns, and a share more tax. */
export const WHOLE = { order: 6, tax: 0.1 };
export const atWar = (state, a, b) => a !== b && state.rel[a][b] === 'war';
/** Every unit a power has: in its towns and in its siege lines. */
export function unitsOfFaction(state, f) {
  const out = [];
  for (const t of state.towns) if (t.owner === f) out.push(...t.units);
  for (const a of state.armies) if (a.f === f) out.push(...a.units);
  return out;
}

// ---------- generals ----------
// A general rides with one unit and commands every unit that stands beside it. `cmd` runs from 1 to 5.
export function makeGeneral(state, f, cmd = 1) {
  const N = NAMES[f] || NAMES[REBELS], taken = new Set(generalsOf(state, f).map((u) => u.gen.name));
  let name = '';
  for (let n = 0; n < 6 && (!name || taken.has(name)); n++) name = `${pick(state, N.first)} ${pick(state, N.second)}`;
  const g = { name, cmd, wins: 0, born: state.turn - 4 * (24 + Math.floor(rand(state) * 16)), traits: [], rec: { won: 0, lost: 0, towns: 0 }, deeds: [], fought: state.turn };
  if (rand(state) < 0.35) gain(g, pick(state, INBORN));
  return g;
}
/** Write a line in a general's record of service. */
function deed(state, g, text) { (g.deeds ??= []).push([state.turn, text]); if (g.deeds.length > 8) g.deeds.shift(); }
/** A general comes by a trait, with this chance. The player hears of it when he is one of theirs. */
function mark(state, f, g, k, chance, where = -1) {
  if (rand(state) >= chance || !gain(g, k)) return;
  if (f === PLAYER) note(state, `${g.name} is getting a name: ${TRAITS[k].name.toLowerCase()}. ${TRAITS[k].text}`, TRAITS[k].tone, where);
}
/** Rome's dead commanders are remembered, the last dozen of them. */
function bury(state, g, how) { (state.fallen ??= []).push({ name: g.name, cmd: g.cmd, rec: g.rec, traits: g.traits, age: ageOf(state, g), turn: state.turn, how }); if (state.fallen.length > 12) state.fallen.shift(); }
/** What a season does to a general: habits picked up in a governor's house, or in a winter camp. `i` is the town he governs, or -1. */
function habits(state, f, units, i, cold) {
  const g = generalIn(units)?.gen; if (!g) return;
  if (cold) return mark(state, f, g, 'hardy', 0.4);
  if (i < 0) return;
  const t = state.towns[i];
  if (t.tax === 2) mark(state, f, g, 'grasping', 0.06, i);
  else if (townOrder(state, i) >= 75) mark(state, f, g, 'steward', 0.02, i);
  if (t.b.barracks >= 2) mark(state, f, g, 'drill', 0.03, i);
  if (state.turn - (g.fought ?? state.turn) > 8) mark(state, f, g, 'drinker', 0.01, i);
}
/** Green units learn from a drillmaster who stands beside them. */
function drilled(units) { if (has(generalIn(units)?.gen, 'drill')) for (const u of units) if (u.xp < 1) u.xp = Math.min(1, u.xp + 0.08); }
/** The unit that carries the best general among these units, or null. */
export const generalIn = (units) => units.reduce((best, u) => (u.gen && (!best || u.gen.cmd > best.gen.cmd) ? u : best), null);
export const command = (units) => generalIn(units)?.gen.cmd || 0;
export const ageOf = (state, g) => Math.floor((state.turn - g.born) / 4);
export const generalsOf = (state, f) => unitsOfFaction(state, f).filter((u) => u.gen);
export const generalCap = (state, f) => 1 + Math.floor(realm(state, f) / 3);
const strongest = (units) => units.filter((u) => !u.gen).sort((a, b) => unitStrength(b) - unitStrength(a))[0];
/** Give the garrison of a town a new general. Returns him, or null if there is no unit for him to ride with. */
function appoint(state, f, i, cmd) {
  const u = strongest(state.towns[i].units);
  if (!u) return null;
  u.gen = makeGeneral(state, f, cmd);
  return u.gen;
}
/** Once a year: old generals die, and now and then a young man is given a command. */
function generalsYear(state, f) {
  for (const u of unitsOfFaction(state, f)) {
    const g = u.gen; if (!g || g.me || g.mate) continue;
    const age = ageOf(state, g);
    if (age >= 58 && rand(state) < 0.08 + 0.03 * (age - 58)) { delete u.gen; if (f === PLAYER) { bury(state, g, 'in his bed'); note(state, `${g.name} has died, aged ${age}. His men carry him to the pyre.`, 'bad'); } }
  }
  if ((state.career && f === PLAYER) || generalsOf(state, f).length >= generalCap(state, f) || rand(state) > 0.3) return;
  const capital = FACTIONS[f].capital, held = townsOf(state, f).filter((i) => strongest(state.towns[i].units)).sort((a, b) => (b === capital) - (a === capital) || state.towns[b].units.length - state.towns[a].units.length);
  if (!held.length) return;
  const g = appoint(state, f, held[0], rand(state) < 0.3 ? 2 : 1);
  if (g && f === PLAYER) note(state, `${g.name} is given his first command, at ${TOWNS[held[0]].name}.`, 'good', held[0]);
}

// ---------- strength ----------
export const unitStrength = (u) => u.men * UNITS[u.kind].power * (1 + 0.12 * u.xp) * (1 + (QUIRKS[u.quirk]?.nerve || 0) / 120);
export const stackStrength = (units) => units.reduce((s, u) => s + unitStrength(u), 0);
/**
 * What the people about a general are worth to an army with him in it: gen.staff = { foot: nerve for the foot, horse: how much harder the
 * horse hit, as a share }. Only a career's hero has them (see career/career.js, muster). Returns what it multiplies the army's strength by.
 */
export function staffed(units) {
  const st = generalIn(units)?.gen.staff, all = st ? stackStrength(units) : 0; if (!all) return 1;
  return units.reduce((s, u) => s + unitStrength(u) * (UNITS[u.kind].role === 'horse' ? 1 + (st.horse || 0) * 0.6 : 1 + (st.foot || 0) / 120), 0) / all;
}
export const factionStrength = (state, f) => stackStrength(unitsOfFaction(state, f));
export const wallBonus = (walls) => 1.12 + 0.22 * walls;

// ---------- economy ----------
export function townOrder(state, i) {
  const t = state.towns[i], cap = FACTIONS[t.owner].capital === i;
  return clamp(Math.round(62 + 10 * t.b.temple + 4 * t.b.walls + Math.min(24, 5 * t.units.length) + TAXES[t.tax].order - t.unrest + (cap ? 8 : 0) - (t.owner !== t.origin ? 6 : 0) + 2 * command(t.units) + orderOf(generalIn(t.units)?.gen) - (t.siege ? 8 : 0) + (whole(state, i) ? WHOLE.order : 0)), 0, 100);
}
/** Trade between two powers' towns is worth this much more when a treaty or an alliance opens their markets to each other. */
export const TRADE_BONUS = 1.75;
export const openMarkets = (state, a, b) => state.rel[a][b] === 'ally' || !!treatyOf(state, 'trade', a, b);
export function townTrade(state, i) {
  const t = state.towns[i]; let trade = 0;
  for (const n of NEIGHBOURS[i]) {
    const o = state.towns[n.to].owner;
    if (o === t.owner) trade += 4;
    else if (state.rel[t.owner][o] !== 'war') trade += (n.sea ? 10 : 6) * (openMarkets(state, t.owner, o) ? TRADE_BONUS : 1);
  }
  return trade * (1 + 0.25 * t.b.market);
}
export function townIncome(state, i) {
  const t = state.towns[i], base = TOWNS[i].income;
  const tax = 0.85 * base * Math.sqrt(t.pop / (base * 100)) * (1 + 0.2 * t.b.market + 0.05 * t.b.farms) * (whole(state, i) ? 1 + WHOLE.tax : 1) * TAXES[t.tax].income;
  if (t.siege) return Math.round(tax * 0.4); // nothing passes the siege lines
  return Math.round((tax * (1 + 0.03 * command(t.units)) * taxOf(generalIn(t.units)?.gen) + townTrade(state, i)) * (townOrder(state, i) < 30 ? 0.6 : 1));
}
/** The share of income that sticks to the fingers of governors and tax farmers: nothing up to five cities, then three parts in a hundred for each city more (see realm). */
export const adminLoss = (towns) => Math.min(0.3, 0.03 * Math.max(0, towns - 5));
/** A hoard leaks: so much of whatever lies in a treasury beyond what it can keep count of is gone each season. */
export const HOARD = { over: 2500, leak: 0.08 };
export const wasted = (silver) => Math.round(Math.max(0, silver - HOARD.over) * HOARD.leak);
export const unitUpkeep = (u) => Math.ceil(UNITS[u.kind].upkeep * (u.merc ? HIRE.upkeep : 1) * (0.4 + 0.6 * u.men / UNITS[u.kind].men));
export function ledger(state, f) {
  const mine = townsOf(state, f);
  let income = 0, upkeep = 0;
  for (const i of mine) income += townIncome(state, i);
  for (const u of unitsOfFaction(state, f)) upkeep += unitUpkeep(u);
  const admin = Math.round(income * adminLoss(realm(state, f)));
  // tribute owed to this power, less what it owes itself
  const tribute = (state.treaties || []).reduce((s, x) => s + (x.kind !== 'tribute' ? 0 : x.b === f ? x.n : x.a === f ? -x.n : 0), 0);
  const waste = wasted(state.treasury[f]);
  return { income, admin, upkeep, tribute, waste, net: income - admin - upkeep - waste + tribute };
}

// ---------- settlement orders ----------
export function canBuild(state, i, key) {
  const t = state.towns[i], level = t.b[key];
  if (t.siege) return 'The town is under siege';
  if (t.build) return 'Builders are busy';
  if (level >= mostOf(i, key)) return 'Fully built';
  if (state.treasury[t.owner] < buildCost(key, level)) return 'Not enough in the treasury';
  return null;
}
export function startBuild(state, i, key) {
  if (canBuild(state, i, key)) return false;
  const t = state.towns[i];
  state.treasury[t.owner] -= buildCost(key, t.b[key]);
  t.build = { key, left: buildTurns(key, t.b[key]) };
  return true;
}
export function cancelBuild(state, i) {
  const t = state.towns[i]; if (!t.build) return;
  state.treasury[t.owner] += buildCost(t.build.key, t.b[t.build.key]); t.build = null;
  nextWorks(state, i);
}
/** Work to be put in hand when what the builders are at is done. It is paid for when it begins. */
export const PLAN_LIMIT = 4;
export const planned = (t, key) => t.b[key] + (t.build?.key === key ? 1 : 0) + (t.plan || []).filter((k) => k === key).length;
export function canPlan(state, i, key) {
  const t = state.towns[i];
  if (t.siege) return 'The town is under siege';
  if (planned(t, key) >= mostOf(i, key)) return 'Nothing more to build';
  if ((t.plan || []).length >= PLAN_LIMIT) return 'The builders have work enough';
  return null;
}
/** Order a building: begun now if the builders are free and there is money for it, otherwise added to what they do next. */
export function orderBuild(state, i, key) {
  const t = state.towns[i];
  if (!t.build && !(t.plan || []).length && startBuild(state, i, key)) return true;
  if (canPlan(state, i, key)) return false;
  (t.plan ??= []).push(key);
  return true;
}
export function cancelPlan(state, i, n) { const t = state.towns[i]; if (t.plan) { t.plan.splice(n, 1); if (!t.plan.length) delete t.plan; } }
function nextWorks(state, i) {
  const t = state.towns[i];
  while (t.plan?.length && !t.build) {
    if (t.b[t.plan[0]] >= mostOf(i, t.plan[0])) { cancelPlan(state, i, 0); continue; }
    if (!startBuild(state, i, t.plan[0])) return; // (it waits for the money)
    cancelPlan(state, i, 0);
  }
}
/** Towns where nothing is being built although something could be. */
export const idleTowns = (state, f) => townsOf(state, f).filter((i) => { const t = state.towns[i]; return !t.siege && !t.build && !t.plan?.length && Object.keys(BUILDINGS).some((k) => !canBuild(state, i, k)); });

// ---------- soldiers for hire ----------
/** What a company costs against troops of the same kind raised at home, and how many are in the market at once. */
export const HIRE = { cost: 1.7, perXp: 45, upkeep: 1.75, most: 9, leave: 0.2, come: 0.65 };
export const hireCost = (c) => Math.round(((UNITS[c.kind].cost * HIRE.cost + HIRE.perXp * c.xp) * (QUIRKS[c.quirk]?.cost || 1)) / 10) * 10;
export const companiesAt = (state, i) => (state.companies || []).filter((c) => c.at === i);
export function canHire(state, i, c) {
  const t = state.towns[i];
  if (!c || c.at !== i) return 'They have gone';
  if (t.siege) return 'The town is under siege';
  if (t.units.length + t.queue.length >= STACK_LIMIT) return 'No room to quarter them';
  if (state.treasury[t.owner] < hireCost(c)) return 'Not enough in the treasury';
  return null;
}
/** Take a company into a town's garrison. They are there at once, but march with nobody till next season. */
export function hire(state, i, id) {
  const c = (state.companies || []).find((x) => x.id === id);
  if (canHire(state, i, c)) return null;
  const t = state.towns[i], u = makeUnit(state, c.kind, UNITS[c.kind].men, c.xp);
  state.treasury[t.owner] -= hireCost(c); u.merc = c.name; if (c.quirk) { u.quirk = c.quirk; u.captain = c.captain; } u.mp = 0; t.units.push(u);
  state.companies = state.companies.filter((x) => x !== c);
  return u;
}
/** Companies drift in and out of the market, once a season for the whole world. */
export function marketTurn(state) {
  const list = (state.companies ??= []).filter((c) => rand(state) > HIRE.leave);
  for (let k = 0; k < 3 && list.length < HIRE.most; k++) {
    if (rand(state) > HIRE.come) continue;
    const at = Math.floor(rand(state) * TOWNS.length), t = state.towns[at];
    if (t.owner === REBELS || t.siege || list.some((c) => c.at === at)) continue;
    const culture = FACTIONS[TOWNS[at].owner].culture, [kind, name] = pick(state, COUNTRY[TOWNS[at].name] || COMPANIES[culture] || COMPANIES.barbarian);
    if (list.some((c) => c.name === name)) continue; // (there is one of each)
    list.push({ id: state.nextId++, at, kind, name, xp: UNITS[kind].xp || 1 + Math.floor(rand(state) * 2), captain: pick(state, CAPTAINS[UNITS[kind].culture]), quirk: pick(state, Object.keys(QUIRKS)) });
    if (t.owner === PLAYER) note(state, `${name} are at ${TOWNS[at].name}, looking for a paymaster.`, '', at);
  }
  state.companies = list;
}

export const recruitable = (state, i) => unitsOf(FACTIONS[state.towns[i].owner].culture).filter((k) => nativeTo(k, i));
export function canRecruit(state, i, kind) {
  const t = state.towns[i], k = UNITS[kind];
  if (t.siege) return 'The town is under siege';
  if (!nativeTo(kind, i)) return 'They are not to be had here';
  if (t.b.barracks < k.barracks) return `Needs ${BUILDINGS.barracks.levels[k.barracks - 1].toLowerCase()}`;
  if (t.queue.length >= 2) return 'Two units are already mustering';
  if (t.units.length + t.queue.length >= STACK_LIMIT) return 'No room to quarter them';
  if (state.treasury[t.owner] < k.cost) return 'Not enough in the treasury';
  if (t.pop < k.men * 12) return 'Too few men of fighting age';
  return null;
}
export function recruit(state, i, kind) {
  if (canRecruit(state, i, kind)) return false;
  const t = state.towns[i];
  state.treasury[t.owner] -= UNITS[kind].cost; t.pop -= UNITS[kind].men;
  t.queue.push({ kind, left: UNITS[kind].turns });
  return true;
}
export function cancelRecruit(state, i, n) {
  const t = state.towns[i], q = t.queue[n]; if (!q) return;
  state.treasury[t.owner] += UNITS[q.kind].cost; t.pop += UNITS[q.kind].men; t.queue.splice(n, 1);
}
export function disband(state, i, id) {
  const t = state.towns[i], n = t.units.findIndex((u) => u.id === id);
  if (n >= 0) { t.pop += t.units[n].men; t.units.splice(n, 1); }
}

/** Games and a grain dole: money spent to sweeten a town for a season or two. */
export const gamesCost = (state, i) => Math.round((40 + state.towns[i].pop / 150) / 10) * 10;
export function canHoldGames(state, i) {
  const t = state.towns[i];
  if (t.siege) return 'The town is under siege';
  if (t.games === state.turn) return 'The crowd has had its games this season';
  if (state.treasury[t.owner] < gamesCost(state, i)) return 'Not enough in the treasury';
  return null;
}
export function holdGames(state, i) {
  if (canHoldGames(state, i)) return false;
  const t = state.towns[i];
  state.treasury[t.owner] -= gamesCost(state, i);
  t.unrest = Math.max(-12, t.unrest - 14); t.games = state.turn;
  return true;
}

// ---------- start of a power's turn ----------
export function beginTurn(state, f) {
  if (!state.alive[f]) return;
  const mine = townsOf(state, f), { income, net, tribute } = ledger(state, f);
  // the difficulty is in the rivals' purses, not in the rules or the dice
  if (f !== REBELS && f !== PLAYER) state.treasury[f] += Math.round(income * [-0.12, 0, 0.18][state.level ?? 1]);
  if (f !== REBELS) { state.treasury[f] += net - tribute; payTribute(state, f); keepWord(state, f); if (f === PLAYER) forewarn(state); }
  // armies in the field are rested; a season in siege lines costs a few men to cold, fever and the garrison's arrows
  // ...and a winter in the open, away from any town that would feed them, costs a good many more
  for (const a of state.armies) {
    if (!a.band) { a.dug = a.sat === a.at; a.sat = a.at; } // (a whole season in one place, and there is a camp round them)
    if (a.f !== f) continue;
    const lines = isTown(a.at) && state.towns[a.at].siege && (state.towns[a.at].siege.by === f || helping(state, a)), cold = state.turn > 0 && state.turn % 4 === 0 && winterless(state, a);
    let lost = 0; const mild = has(generalIn(a.units)?.gen, 'hardy') ? 0.5 : 1;
    for (const u of a.units) { u.mp = speedOf(u.kind); const was = u.men; if (lines || cold) u.men = Math.max(1, Math.round(u.men * (1 - mild * (cold ? WINTER.loss : 0.04)))); lost += was - u.men; }
    habits(state, f, a.units, -1, cold); drilled(a.units);
    if (cold && lost && f === PLAYER) note(state, `The winter has cost your army ${isTown(a.at) ? 'before' : 'on'} ${nodeName(a.at)} ${lost} men, to cold and empty bellies.`, 'bad', nearestTown(a.at));
    // an army camped within a march of a town of its own, and not sitting in siege lines, is sent replacements from it
    const home = lines ? -1 : supplyTown(state, a);
    if (home >= 0) {
      const t = state.towns[home], draft = fieldDraft(state, home);
      for (const u of a.units) { const add = u.merc ? 0 : Math.min(UNITS[u.kind].men - u.men, draft, Math.max(0, t.pop - 600)); if (add > 0) { u.men += add; t.pop -= add; } }
    }
  }
  for (const i of mine) {
    const t = state.towns[i], name = TOWNS[i].name;
    if (t.siege) {
      for (const u of t.units) u.mp = speedOf(u.kind);
      besieged(state, i);
      continue;
    }
    if (t.build && --t.build.left <= 0) {
      t.b[t.build.key]++;
      t.b[t.build.key] = Math.min(t.b[t.build.key], BUILDINGS[t.build.key].levels.length);
      if (f === PLAYER) note(state, `${name}: ${BUILDINGS[t.build.key].levels[t.b[t.build.key] - 1].toLowerCase()} completed.`, 'good', i);
      t.build = null;
    }
    nextWorks(state, i);
    for (let q = t.queue.length - 1; q >= 0; q--) {
      if (--t.queue[q].left > 0) continue;
      if (t.units.length < STACK_LIMIT) {
        t.units.push(makeUnit(state, t.queue[q].kind));
        if (f === PLAYER) note(state, `${name}: ${UNITS[t.queue[q].kind].name.toLowerCase()} ready to march.`, 'good', i);
        t.queue.splice(q, 1);
      } else t.queue[q].left = 1;
    }
    for (const u of t.units) {
      u.mp = speedOf(u.kind);
      const full = UNITS[u.kind].men;
      if (u.men < full && !u.merc) { const add = Math.min(full - u.men, 3 + 5 * t.b.barracks); u.men += add; t.pop -= add; }
    }
    const room = TOWNS[i].income * 100 * (1.2 + 0.35 * t.b.farms);
    t.pop = Math.max(400, Math.round(t.pop + t.pop * (0.008 + 0.006 * t.b.farms - (t.tax === 2 ? 0.004 : 0)) * Math.max(0, 1 - t.pop / room)));
    habits(state, f, t.units, i, false); drilled(t.units);
    t.unrest = t.unrest > 0 ? Math.max(0, t.unrest - 4) : Math.min(0, t.unrest + 6);
    unrestCheck(state, i);
  }
  if (f !== REBELS && state.treasury[f] < -150) {
    // unpaid men go home (though not through an enemy's siege lines)
    const held = townsOf(state, f).filter((i) => state.towns[i].units.length && !state.towns[i].siege && !has(generalIn(state.towns[i].units)?.gen, 'loved'));
    if (held.length) { const i = pick(state, held), t = state.towns[i], sworn = (x) => x.quirk === 'loyal', hired = t.units.filter((x) => x.merc && !x.gen && !sworn(x)), plain = hired.length ? hired : t.units.filter((x) => !x.gen && !sworn(x)), u = plain.length ? pick(state, plain) : t.units[0]; t.units.splice(t.units.indexOf(u), 1); if (f === PLAYER) note(state, `Unpaid, the ${UNITS[u.kind].name.toLowerCase()} at ${TOWNS[i].name} ${/s$/.test(UNITS[u.kind].name) ? 'have' : 'has'} gone home.`, 'bad', i); }
  }
  for (let b = 0; b < NF; b++) {
    if (b === f) continue;
    if (state.rel[f][b] === 'war') state.warTurns[f][b]++;
    if (state.truce[f][b] > 0) state.truce[f][b]--;
    let s = state.standing[f][b];
    s += s > 0 ? -0.5 : s < 0 ? 0.5 : 0;
    for (const d of drift(state, f, b)) s += d.v;
    state.standing[f][b] = clamp(s, -100, 100);
  }
  if (f !== REBELS) {
    seasonEvent(state, f);
    if (state.turn % 4 === 0) generalsYear(state, f);
  }
  if (f === PLAYER && !state.career) { checkMission(state); if (!state.mission && !state.over && --state.missionWait <= 0) newMission(state); }
}

/** Things that happen to a town whether anyone wills them or not. */
function seasonEvent(state, f) {
  const mine = townsOf(state, f).filter((i) => !state.towns[i].siege);
  if (!mine.length || rand(state) > 0.13) return;
  const i = pick(state, mine), t = state.towns[i], name = TOWNS[i].name, r = rand(state);
  const say = (text, tone) => { if (f === PLAYER) note(state, text, tone, i); };
  if (r < 0.3) {
    const gain = Math.round(TOWNS[i].income * 0.7);
    t.pop = Math.round(t.pop * 1.04); state.treasury[f] += gain;
    say(`A fine harvest at ${name}: the granaries are full, and the surplus sells for ${gain}.`, 'good');
  } else if (r < 0.5) {
    if (t.pop < 4000) return;
    t.pop = Math.round(t.pop * 0.88); t.unrest += 6;
    for (const u of t.units) u.men = Math.max(Math.min(4, u.men), Math.round(u.men * 0.9));
    say(`Fever in ${name}. One in ten is dead, soldiers among them.`, 'bad');
  } else if (r < 0.68) {
    const cost = Math.min(Math.max(0, Math.round(state.treasury[f])), 40 + Math.round(TOWNS[i].income * 0.5));
    state.treasury[f] -= cost; t.unrest += 10;
    say(`Fire in the granaries at ${name}. Bread is short, tempers shorter, and it costs ${cost} to rebuild.`, 'bad');
  } else if (r < 0.84) {
    const gain = 90 + Math.round(rand(state) * 12) * 10;
    state.treasury[f] += gain;
    say(`A new silver seam near ${name} pays ${gain} into the treasury.`, 'good');
  } else if (t.units.length) {
    const u = pick(state, t.units);
    if (u.xp >= 3) return;
    u.xp = Math.min(3, u.xp + 1);
    say(`A season of hard drill at ${name}: the ${UNITS[u.kind].name.toLowerCase()} ${/(s|men)$/.test(UNITS[u.kind].name) ? 'are' : 'is'} the better for it.`, 'good');
  }
}

function unrestCheck(state, i) {
  const t = state.towns[i], order = townOrder(state, i), f = t.owner, name = TOWNS[i].name;
  if (f === REBELS || t.siege || order >= 30 || rand(state) > (30 - order) * 0.03) return;
  if (t.units.length && (order >= 12 || rand(state) < 0.6)) {
    for (const u of t.units) u.men = Math.max(4, Math.round(u.men * (0.82 + rand(state) * 0.1)));
    t.unrest = Math.max(0, t.unrest - 10);
    if (f === PLAYER) note(state, `Riots in ${name}. The garrison restores order, at a cost.`, 'bad', i);
    return;
  }
  // the town goes over to its old masters if they are still fighting, otherwise to rebels
  const back = t.origin !== f && state.alive[t.origin] && atWar(state, f, t.origin) ? t.origin : REBELS;
  const kinds = unitsOf(FACTIONS[back].culture), basic = kinds.find((k) => UNITS[k].barracks === 0 && !UNITS[k].role);
  t.owner = back; t.units = [makeUnit(state, basic), makeUnit(state, basic), makeUnit(state, basic)]; t.build = null; delete t.plan; t.queue = []; t.unrest = 0; t.tax = 1;
  state.alive[back] = true;
  note(state, `${name} rises against ${the(f)} and ${back === REBELS ? 'shuts its gates to everyone' : `declares for ${the(back)}`}.`, f === PLAYER ? 'bad' : '', i);
  afterOwnership(state);
}

// ---------- armies ----------
// An army is a stack of units outside any wall: on a road, or before a town. state.armies = [{ id, f, at, from, units }],
// `at` being a node (a town or a waypoint) and `from` the node it last stood on. A power has at most one army in a place.
export const armiesAt = (state, n) => state.armies.filter((a) => a.at === n);
export const armyOf = (state, f, n) => state.armies.find((a) => a.at === n && a.f === f);
export const armyById = (state, id) => state.armies.find((a) => a.id === id);
/** An army at this place that the power is at war with. */
export const hostileAt = (state, f, n) => state.armies.find((a) => a.at === n && atWar(state, f, a.f));
/** How many marches a body of units has left this season: its slowest unit's. */
export const marchesLeft = (units) => units.reduce((m, u) => Math.min(m, u.mp), 9);
/** The army besieging a town, if there is one. */
export const besiegers = (state, i) => { const s = state.towns[i].siege; return s ? armyOf(state, s.by, i) : undefined; };
/** Is this army helping an ally with a siege: camped beside the ally's lines, and at war with the town? */
export const helping = (state, a) => { if (!isTown(a.at)) return false; const t = state.towns[a.at], s = t.siege; return !!s && s.by !== a.f && state.rel[a.f][s.by] === 'ally' && atWar(state, a.f, t.owner); };
/** The armies helping with the siege of a town. */
export const helpers = (state, i) => state.armies.filter((a) => a.at === i && helping(state, a));
/** Those who would fight beside an army if power f fell on it where it stands: the rest of the siege lines it belongs to. */
const beside = (state, army, f) => {
  if (!isTown(army.at) || !state.towns[army.at].siege) return [];
  const lines = [besiegers(state, army.at), ...helpers(state, army.at)].filter(Boolean);
  return lines.includes(army) ? lines.filter((a) => a !== army && atWar(state, f, a.f)) : [];
};
function dropArmy(state, army) { const i = state.armies.indexOf(army); if (i >= 0) state.armies.splice(i, 1); }

/**
 * What it means for a power's army to enter a place: 'move' (open road), 'home' (a town of its own), 'join' (its own siege),
 * 'field' (an enemy army holds the place), 'relief' (its own town, besieged), 'take' (an undefended enemy town), 'assault'
 * (an open enemy town with a garrison), 'invest' (a walled one), 'guest' (an ally's town: it camps outside the walls), 'help' (an enemy
 * town an ally is besieging: it joins the lines), 'near' (a town shut in by somebody else: it camps out of bowshot and waits), or 'peace'
 * (a town of a power it is not at war with). An ally's town under siege by a common enemy is relieved like one of its own, its garrison
 * coming out to help; besiegers it is at war with can be attacked in their lines whoever the town belongs to.
 */
export function entering(state, f, n) {
  const foe = hostileAt(state, f, n);
  if (!isTown(n)) return foe ? 'field' : 'move';
  const t = state.towns[n];
  if (t.owner === f) return foe ? 'relief' : 'home';
  if (state.rel[f][t.owner] === 'ally') { const lines = t.siege && besiegers(state, n); return lines && atWar(state, f, lines.f) ? 'relief' : t.siege ? 'near' : foe ? 'field' : 'guest'; }
  if (!atWar(state, f, t.owner)) return t.siege && atWar(state, f, t.siege.by) ? 'field' : 'peace';
  if (foe) return 'field';
  if (t.siege) return t.siege.by === f ? 'join' : state.rel[f][t.siege.by] === 'ally' ? 'help' : 'near';
  if (!t.units.length) return 'take';
  return t.b.walls ? 'invest' : 'assault';
}
const PASS = { move: true, home: true, guest: true, help: true, near: true };
/** Where an army may stand without a fight. */
export const STAND = { move: true, home: true, join: true, guest: true, help: true, near: true };
/**
 * Everywhere a body of `size` units of power f, standing at `at` with `mp` marches left, can get to this season.
 * Returns Map(node → { cost, path, kind, sea }): `path` is the nodes after the start, `kind` what entering() says of the last.
 * An enemy army or an enemy town ends a march; so does a place where there is no room to stand.
 */
export function reach(state, f, at, mp, size = 1) {
  const out = new Map(), best = new Map([[at, 0]]), queue = [{ n: at, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const l of LINKS[cur.n]) {
      const cost = cur.cost + l.cost;
      if (cost > mp || cost >= (best.get(l.to) ?? 99)) continue;
      const kind = entering(state, f, l.to);
      const path = [...cur.path, l.to];
      if (PASS[kind]) { best.set(l.to, cost); queue.push({ n: l.to, cost, path }); }
      // there must be room to stand: beside an army of its own already there, or inside a town of its own
      const mate = armyOf(state, f, l.to), beside = !mate || mate.units.length + size <= STACK_LIMIT;
      if (STAND[kind] && !(beside || (kind === 'home' && state.towns[l.to].units.length + size <= STACK_LIMIT))) continue;
      if (!out.has(l.to) || out.get(l.to).cost > cost) out.set(l.to, { cost, path, kind, sea: l.sea });
    }
  }
  return out;
}

/**
 * The way for a body of power f from one place to another however far, by the roads and lanes it may use: it can pass only
 * through open road and towns that will let it by, and the last place may be anything at all (it halts at the gates of what it must fight for).
 * Returns { path, cost } (path = the places after the start), or null.
 */
export function routeTo(state, f, from, to) {
  if (from === to) return { path: [], cost: 0 };
  const best = new Map([[from, 0]]), prev = new Map(), queue = [from];
  while (queue.length) {
    queue.sort((a, b) => best.get(a) - best.get(b));
    const n = queue.shift();
    if (n === to) break;
    for (const l of LINKS[n]) {
      const cost = best.get(n) + l.cost;
      if (cost >= (best.get(l.to) ?? 999)) continue;
      const kind = entering(state, f, l.to);
      if (l.to !== to && !PASS[kind]) continue;
      best.set(l.to, cost); prev.set(l.to, n); queue.push(l.to);
    }
  }
  if (!prev.has(to)) return null;
  const path = [];
  for (let n = to; n !== from; n = prev.get(n)) path.unshift(n);
  return { path, cost: best.get(to) };
}
/** How many seasons a body takes over a path, this one included, with the marches it has left now. */
export function seasonsFor(units, from, path) {
  const speed = units.reduce((m, u) => Math.min(m, speedOf(u.kind)), 9);
  let mp = marchesLeft(units), seasons = 1, at = from;
  for (const n of path) {
    const cost = linkBetween(at, n)?.cost ?? 1;
    if (cost > mp) { seasons++; mp = speed; }
    mp -= cost; at = n;
  }
  return seasons;
}
/** What stands in the way to a place that there is no open road to: the towns and armies that would have to be fought or treated with first, nearest first, and the road past them. */
export function barrier(state, f, from, to) {
  const best = new Map([[from, 0]]), prev = new Map(), queue = [from];
  while (queue.length) {
    queue.sort((a, b) => best.get(a) - best.get(b));
    const n = queue.shift(); if (n === to) break;
    for (const l of LINKS[n]) { const cost = best.get(n) + l.cost + (l.to !== to && !PASS[entering(state, f, l.to)] ? (entering(state, f, l.to) === 'peace' ? 14 : 5) : 0); if (cost < (best.get(l.to) ?? 9e9)) { best.set(l.to, cost); prev.set(l.to, n); queue.push(l.to); } }
  }
  if (!prev.has(to)) return null;
  const path = []; for (let n = to; n !== from; n = prev.get(n)) path.unshift(n);
  return { path, blocks: path.slice(0, -1).filter((n) => !PASS[entering(state, f, n)]).map((n) => ({ n, kind: entering(state, f, n) })) };
}
/** In which season (1 = this one) a body comes to each place of a path. */
export function stagesOf(units, from, path) {
  const speed = units.reduce((m, u) => Math.min(m, speedOf(u.kind)), 9); let mp = marchesLeft(units), season = 1, at = from;
  return path.map((n) => { const cost = linkBetween(at, n)?.cost ?? 1; if (cost > mp) { season++; mp = speed; } mp -= cost; at = n; return season; });
}
/** A march to a place however far: { route, seasons, hostile } or null. For a place that must be fought for, the seasons are those to its gates. */
export function marchPlan(state, f, units, from, goal) {
  const route = units.length ? routeTo(state, f, from, goal) : null;
  if (!route || !route.path.length) return null;
  const hostile = !STAND[entering(state, f, goal)];
  return { route, hostile, seasons: seasonsFor(units, from, hostile ? route.path.slice(0, -1) : route.path) };
}
/**
 * Where an army bound for `army.goal` should halt this season: the furthest place along its way that its marches reach and
 * where it can stand. It keeps to the road if it can, since an army that halts inside a town of its own becomes its garrison.
 * Returns { to, arrives, path } or null (nowhere nearer to go); `blocked` is set when there is no longer any way through.
 */
export function nextHalt(state, army) {
  const goal = army.goal;
  if (goal === undefined || goal === army.at) return null;
  const route = routeTo(state, army.f, army.at, goal);
  if (!route) return { blocked: true };
  const ways = reach(state, army.f, army.at, marchesLeft(army.units), army.units.length);
  let pick = -1, fallback = -1;
  for (const n of route.path) {
    const w = ways.get(n);
    if (!w || !STAND[w.kind]) continue;
    if (n === goal) { pick = n; break; }
    if (armyOf(state, army.f, n)) continue; // (it would be merged into the army standing there)
    if (isTown(n)) fallback = n; else pick = n;
  }
  if (pick < 0) pick = fallback;
  // at the last halt before a place that must be fought for, the order is spent: the attack is the commander's to give
  const last = route.path.length > 1 ? route.path[route.path.length - 2] : army.at, hostile = !STAND[entering(state, army.f, goal)];
  if (pick < 0) return hostile && army.at === last ? { arrived: true } : null;
  return { to: pick, arrives: pick === goal || (hostile && pick === last), path: route.path };
}

/** The town an army in the field can draw replacements from: its own, unbesieged, and no more than a march away. */
export function supplyTown(state, army) {
  const ok = (i) => state.towns[i].owner === army.f && !state.towns[i].siege;
  if (isTown(army.at)) return ok(army.at) ? army.at : -1;
  const w = waypoint(army.at), near = nearestTown(army.at), far = near === w.a ? w.b : w.a, by = (n) => (n === w.a ? w.k === 1 : w.k === w.n);
  // (only the halt next to a town is within a march of it)
  return by(near) && ok(near) ? near : by(far) && ok(far) ? far : -1;
}
/** Replacements a town sends each understrength unit of an army camped near it, a season. */
export const fieldDraft = (state, i) => 2 + 3 * state.towns[i].b.barracks;

const stackOf = (state, src) => (src.town !== undefined ? state.towns[src.town] : armyById(state, src.army));
/**
 * Units of one kind that could be merged: at least two under strength. Returns how many units a merger would disband.
 * (-1 = nothing to merge.)
 */
const sortOf = (u) => u.kind + ':' + (u.merc || u.called || ''); // (hired companies do not share their ranks with other men)
export function mergeGain(state, src) {
  const host = stackOf(state, src);
  if (!host) return -1;
  let any = false, gone = 0;
  for (const sort of new Set(host.units.map(sortOf))) {
    const kind = sort.split(':')[0], low = host.units.filter((u) => sortOf(u) === sort && u.men < UNITS[kind].men);
    if (low.length < 2) continue;
    any = true;
    const all = host.units.filter((u) => sortOf(u) === sort), men = all.reduce((s, u) => s + u.men, 0);
    gone += all.length - Math.max(Math.ceil(men / UNITS[kind].men), all.filter((u) => u.gen).length);
  }
  return any ? gone : -1;
}
/**
 * Merge the understrength units of each kind in a garrison or an army: the men are pooled and the best units filled first
 * (a general's own, then the most seasoned); units left with no one are struck off the rolls. Returns how many were.
 */
export function mergeUnits(state, src) {
  const host = stackOf(state, src);
  if (!host || mergeGain(state, src) < 0) return 0;
  let gone = 0;
  for (const sort of new Set(host.units.map(sortOf))) {
    const kind = sort.split(':')[0], full = UNITS[kind].men, low = host.units.filter((u) => sortOf(u) === sort && u.men < full);
    if (low.length < 2) continue;
    low.sort((a, b) => (b.gen ? 1 : 0) - (a.gen ? 1 : 0) || (b.honours?.length || 0) - (a.honours?.length || 0) || b.xp - a.xp || b.men - a.men);
    let pool = low.reduce((s, u) => s + u.men, 0);
    const xp = low.reduce((s, u) => s + u.xp * u.men, 0) / pool;
    low.forEach((u, k) => {
      // (every general keeps at least a man about him, so one is held back for each still to come)
      const was = u.men, held = low.slice(k + 1).filter((v) => v.gen).length;
      u.men = Math.max(0, Math.min(full, pool - held)); pool -= u.men;
      if (u.men > was) u.xp = (u.xp * was + xp * (u.men - was)) / u.men; // the newcomers bring their own experience
    });
    for (const u of low) if (u.men <= 0) { host.units.splice(host.units.indexOf(u), 1); gone++; }
  }
  tidy(state);
  return gone;
}
/** Have a general leave the unit he rides with for another in the same garrison or army (one with no general of its own). */
export function giveCommand(state, src, toId) {
  const host = stackOf(state, src);
  if (!host) return false;
  const to = host.units.find((u) => u.id === toId), from = generalIn(host.units);
  if (!to || !from || to.gen || from === to) return false;
  to.gen = from.gen; delete from.gen;
  return true;
}
/**
 * Who could be at the gates of a power's town within a season: every army in the field, and every garrison, of a power at
 * war with it that has a way there. Returns [{ f, at, units, army }].
 */
export function threatsTo(state, i) {
  const t = state.towns[i], out = [];
  const can = (f, at, units) => units.length && atWar(state, f, t.owner) && reach(state, f, at, units.reduce((m, u) => Math.min(m, speedOf(u.kind)), 9), units.length).has(i);
  for (const a of state.armies) if (a.at !== i && can(a.f, a.at, a.units)) out.push({ f: a.f, at: a.at, units: a.units, army: a.id });
  state.towns.forEach((o, n) => { if (n !== i && !o.siege && o.owner !== REBELS && can(o.owner, n, o.units)) out.push({ f: o.owner, at: n, units: o.units, army: -1 }); });
  return out;
}

/**
 * Take units out of a town's garrison, or out of an army, to march as an army of their own.
 * src = { town: i } or { army: id }; ids = which units (all of an army's if left out). Returns the army, or null.
 * An army that then goes nowhere should be handed to putBack().
 */
export function detach(state, src, ids) {
  if (src.town !== undefined) {
    const t = state.towns[src.town];
    const going = t.siege ? [] : t.units.filter((u) => ids.includes(u.id));
    if (!going.length) return null;
    t.units = t.units.filter((u) => !ids.includes(u.id));
    const army = { id: state.nextId++, f: t.owner, at: src.town, from: src.town, units: going };
    state.armies.push(army);
    return army;
  }
  const army = armyById(state, src.army);
  if (!army) return null;
  const going = ids ? army.units.filter((u) => ids.includes(u.id)) : army.units;
  if (!going.length) return null;
  if (going.length === army.units.length) return army;
  army.units = army.units.filter((u) => !going.includes(u));
  const part = { id: state.nextId++, f: army.f, at: army.at, from: army.from, units: going };
  state.armies.push(part);
  return part;
}
/** Set an army down where it stands: back inside its own town, or back beside the army it left. */
export function putBack(state, army) { const a = setDown(state, army, army.at); tidy(state); return a; }
/**
 * Set an army down at a place. It goes inside a town of its own if there is room for all of it; otherwise it joins an army
 * of its own already there (men beyond the limit scatter); before a garrisoned enemy town it begins a siege.
 * Returns the army it now is, or null if it went inside.
 */
function setDown(state, army, n) {
  if (army.at !== n) { army.dug = false; army.sat = -1; }
  army.at = n;
  const t = isTown(n) ? state.towns[n] : null;
  // (an army passing through on a longer march camps outside the walls, or it would be taken into the garrison)
  if (t && t.owner === army.f && !t.siege && !army.through && t.units.length + army.units.length <= STACK_LIMIT) { t.units.push(...army.units); dropArmy(state, army); return null; }
  const mate = state.armies.find((a) => a !== army && a.at === n && a.f === army.f);
  if (mate) {
    // men for whom there is no room in the camp are sent to the nearest town that can take them
    const fit = Math.max(0, STACK_LIMIT - mate.units.length);
    mate.units.push(...army.units.slice(0, fit)); dropArmy(state, army);
    if (army.units.length > fit) sendHome(state, army.f, army.units.slice(fit), nearestTown(n), true);
    army = mate;
  }
  if (t && !t.siege && t.units.length && atWar(state, army.f, t.owner)) {
    t.siege = { by: army.f, turns: 0 };
    note(state, `${the(army.f, true)} ${verb(army.f, 'lay')} siege to ${TOWNS[n].name}.`, t.owner === PLAYER ? 'bad' : '', n);
  } else if (t && helping(state, army) && (army.f === PLAYER || t.siege.by === PLAYER || t.owner === PLAYER)) {
    note(state, army.f === PLAYER ? `Your army joins ${the(t.siege.by)} before ${TOWNS[n].name}.` : `${the(army.f, true)} ${verb(army.f, 'have')} joined ${t.siege.by === PLAYER ? 'your lines' : `the siege lines of ${the(t.siege.by)}`} before ${TOWNS[n].name}.`, t.owner === PLAYER ? 'bad' : 'good', n);
  }
  return army;
}
/** The winter: what an army in the open loses by it, and how often and how badly a crossing goes wrong. */
export const WINTER = { loss: 0.12, storm: 0.45, wreck: 0.14 };
export const isWinter = (state) => state.turn % 4 === 3;
/** Nobody feeds this army through the winter: no town of its own within a march, and no ally's walls to camp under. */
export const winterless = (state, a) => supplyTown(state, a) < 0 && !(isTown(a.at) && state.rel[a.f][state.towns[a.at].owner] === 'ally') && !helping(state, a);
/** An army puts to sea. In winter the odds are nearly even that it meets weather. */
export function crossing(state, army) {
  if (!isWinter(state) || rand(state) > WINTER.storm) return 0;
  let lost = 0;
  for (const u of army.units) { const was = u.men; u.men = Math.max(1, Math.round(u.men * (1 - WINTER.wreck * (0.5 + rand(state))))); lost += was - u.men; }
  if (army.f === PLAYER && lost) note(state, `Winter storms scatter your transports. ${lost} men are drowned.`, 'bad', nearestTown(army.at));
  return lost;
}
/** March an army one stage, to a place where entering() lets it stand ('move', 'home', 'join', or 'invest' / 'assault' to sit down before a town). Returns the army it now is, or null if it went inside a town. */
export function moveArmy(state, army, to, settle = true) {
  const l = linkBetween(army.at, to);
  if (!l || marchesLeft(army.units) < l.cost) return army;
  for (const u of army.units) u.mp -= l.cost;
  army.from = army.at;
  if (l.sea) crossing(state, army);
  // an army only passing through does not settle: it neither enters a town on its way nor joins the men standing there
  if (!settle) { army.at = to; army.dug = false; army.sat = -1; return army; }
  const now = setDown(state, army, to);
  tidy(state);
  return now;
}
/** Bring units of an army camped outside its own town inside the walls, as far as there is room. */
export function enterTown(state, army, ids) {
  const t = isTown(army.at) ? state.towns[army.at] : null;
  if (!t || t.owner !== army.f || t.siege) return false;
  const going = army.units.filter((u) => !ids || ids.includes(u.id)).slice(0, STACK_LIMIT - t.units.length);
  if (!going.length) return false;
  army.units = army.units.filter((u) => !going.includes(u)); t.units.push(...going);
  tidy(state);
  return true;
}
/** Units with nowhere to stand go to a town of their own: a neighbour first, then (if `far`) any at all. Those who find no room scatter. */
function sendHome(state, f, units, near, far) {
  const ok = (i) => state.towns[i].owner === f && !state.towns[i].siege;
  const places = NEIGHBOURS[near].map((n) => n.to).filter(ok);
  if (far) places.push(...townsOf(state, f).filter(ok));
  for (const u of units) {
    const i = places.find((j) => state.towns[j].units.length < STACK_LIMIT);
    if (i === undefined) continue;
    u.mp = 0; state.towns[i].units.push(u);
  }
}
/** Can this power's army stand here unopposed? */
const standable = (state, f, n) => !hostileAt(state, f, n) && (!isTown(n) || (state.towns[n].owner === f && !state.towns[n].siege));
/** Marches from every place to the nearest town of a power, through country it can cross. */
function homeDistance(state, f) {
  const dist = new Map();
  let edge = townsOf(state, f).filter((i) => standable(state, f, i));
  for (const i of edge) dist.set(i, 0);
  for (let d = 1; edge.length; d++) {
    const next = [];
    for (const n of edge) for (const l of LINKS[n]) if (!l.sea && !dist.has(l.to) && standable(state, f, l.to)) { dist.set(l.to, d); next.push(l.to); }
    edge = next;
  }
  return dist;
}
/**
 * A beaten army gives ground: inside its own town if it stands before one, else a march back towards home, never past
 * the enemy that beat it (`avoid`). With nowhere to go it is destroyed. Returns where it went, or -1.
 */
function retreat(state, army, avoid = -1) {
  dropArmy(state, army);
  if (!army.units.length) return -1;
  const f = army.f, here = army.at;
  for (const u of army.units) u.mp = 0;
  if (isTown(here) && state.towns[here].owner === f && !state.towns[here].siege) {
    const t = state.towns[here];
    t.units.push(...army.units.splice(0, STACK_LIMIT - t.units.length));
    if (!army.units.length) return here;
  }
  const dist = homeDistance(state, f);
  const ways = LINKS[here].filter((l) => l.to !== avoid && standable(state, f, l.to) && (!l.sea || isTown(l.to))).sort((a, b) => (dist.get(a.to) ?? 99) - (dist.get(b.to) ?? 99));
  if (!ways.length) return -1;
  state.armies.push(army);
  army.from = here;
  setDown(state, army, ways[0].to);
  return ways[0].to;
}
/** Keep armies and sieges consistent after anything that moves, removes or re-aligns them. */
function tidy(state) {
  for (const a of state.armies.slice()) if (!a.units.length || !state.alive[a.f]) dropArmy(state, a);
  state.towns.forEach((t, i) => {
    const s = t.siege;
    if (!s || (atWar(state, s.by, t.owner) && armyOf(state, s.by, i))) return;
    t.siege = null;
    if (state.alive[s.by] && atWar(state, s.by, t.owner)) note(state, `${the(s.by, true)} ${verb(s.by, 'raise')} the siege of ${TOWNS[i].name}.`, t.owner === PLAYER ? 'good' : '', i);
  });
  for (const a of state.armies.slice()) {
    if (!isTown(a.at)) continue;
    const t = state.towns[a.at];
    if (t.owner === a.f) continue;
    // before someone else's town: go home if the war is over, sit down to a siege if it is not
    if (state.rel[a.f][t.owner] === 'ally') continue; // (a guest outside an ally's walls)
    // (it steps back to the road; only if there is no road to stand on is it sent home)
    if (!atWar(state, a.f, t.owner)) { if (retreat(state, a) < 0 && a.units.length) sendHome(state, a.f, a.units, a.at, true); }
    else if (!t.siege && t.units.length) t.siege = { by: a.f, turns: 0 };
  }
}

// ---------- sieges ----------
// An army that sits down before a garrisoned enemy town besieges it. The garrison thins each season and yields when its
// stores run out. Until then it can sally, its friends can march to its relief, and the besiegers can storm: an open town
// at once, a walled one after a season's work on ladders and an engine of their choice. Marching away raises the siege.
/** How many seasons a town's stores last. */
export const siegeHold = (state, i) => { const t = state.towns[i]; return [2, 3, 5][t.b.walls] + (t.b.farms >= 2 ? 1 : 0); };
/**
 * What a season in the siege lines can build against a walled town. A ram and a tower have still to be pushed up to the
 * wall on the day; a mine has done its work before the storm begins. `worth` is how much of the wall's value each cancels.
 */
export const WORKS = {
  ram: { name: 'Ram', max: [0, 1, 1], turns: [0, 1, 1], worth: [0, 0.2, 0.2], text: 'Beats in the gate on the day of the storm, if its crew live to do it.' },
  tower: { name: 'Siege tower', max: [0, 0, 2], turns: [0, 0, 1], worth: [0, 0, 0.2], text: 'Rolls up to the wall and drops a bridge onto it. Two files of men climb inside, under cover.' },
  mine: { name: 'Mine', max: [0, 1, 1], turns: [0, 1, 2], worth: [0, 0.3, 0.4], text: 'Brings a length of the wall down before the storm begins.' },
  onager: { name: 'Stone-thrower', max: [0, 1, 2], turns: [0, 1, 1], worth: [0, 0.15, 0.12], text: 'Breaks down the battlements, and the cover with them. On the day it goes on throwing at the men on the wall, their bolt-throwers and the gate, from too far off for them to do much about it.' },
};
const WORK_ORDER = ['ram', 'tower', 'mine', 'onager', 'tower', 'onager']; // what is built when nobody says otherwise
const buildable = (works, k, walls) => works[k] < WORKS[k].max[walls];
/** What the besiegers of a town with these walls are building this season, or null when there is nothing left to build. */
export function nextWork(siege, walls) {
  const w = worksOf(siege, walls);
  return siege.next && buildable(w, siege.next, walls) ? siege.next : WORK_ORDER.find((k, i) => buildable(w, k, walls) && w[k] <= WORK_ORDER.slice(0, i).filter((x) => x === k).length) || null;
}
/** Seasons a work takes; a countermine makes the besiegers start their digging over in another place. */
export const workTurns = (siege, k, walls) => WORKS[k].turns[walls] + (k === 'mine' && siege.guards?.countermine ? 1 : 0);
function workSeason(siege, walls) {
  const k = nextWork(siege, walls);
  if (!k) return null;
  siege.done ??= {};
  siege.done[k] = (siege.done[k] || 0) + 1;
  if (siege.done[k] < workTurns(siege, k, walls)) return null;
  siege.done[k] = 0; siege.works[k]++;
  if (siege.next === k) siege.next = null;
  return k;
}
/** Another season's work on the player's siege of a town, for a clever engineer. Returns what it finished, or null. */
export function hurryWorks(state, i) {
  const t = state.towns[i]; if (t.siege?.by !== PLAYER || !t.b.walls) return null; worksOf(t.siege, t.b.walls); const built = workSeason(t.siege, t.b.walls);
  if (built) note(state, { ram: `Sabinus has a ram ready before ${TOWNS[i].name}, a season before anybody expected it.`, tower: `Sabinus has a siege tower standing before ${TOWNS[i].name}, a season early.`, mine: `Sabinus has brought down a length of the wall of ${TOWNS[i].name}, a season early.`, onager: `Sabinus has a stone-thrower at work before ${TOWNS[i].name}, a season early.` }[built], 'good', i);
  return built;
}
/** What has been built: { ram, tower, mine, onager }. A siege saved before there was a choice has what its seasons would have built. */
export function worksOf(siege, walls) {
  if (siege.works) { siege.works.onager ??= 0; return siege.works; } // (there were no stone-throwers when the oldest saves were made)
  siege.works = { ram: 0, tower: 0, mine: 0, onager: 0 };
  for (let n = 0; walls && n < siege.turns; n++) workSeason(siege, walls);
  return siege.works;
}
/**
 * What the garrison of a walled town makes ready against them, one thing a season. `worth` is how much of the besiegers'
 * works each cancels in its turn.
 */
export const GUARDS = {
  pitch: { name: 'Pitch', worth: 0.1, text: 'Fire pots for the men on the wall. Thrown at a ram or a tower, enough of them will burn it.' },
  scorpion: { name: 'Bolt-throwers', worth: 0.1, text: 'One on each tower of the gate, to thin the attackers as they come on.' },
  barricade: { name: 'Barricades', worth: 0.05, text: 'Carts, doors and roof beams across the way to the middle of the town. Men driven off the wall make a stand behind them.' },
  countermine: { name: 'Countermine', worth: 0, text: 'A gallery dug to meet theirs. A mine not yet finished takes the besiegers a season longer.' },
};
/** What the garrison has ready: { pitch, scorpion, barricade, countermine }. An older save has what its seasons would have made. */
export function guardsOf(siege, walls) {
  if (siege.guards) { siege.guards.barricade ??= 0; return siege.guards; } // (nobody thought of barricades when the oldest saves were made)
  siege.guards = { pitch: 0, scorpion: 0, barricade: 0, countermine: 0 };
  for (let n = 0; walls && n < siege.turns; n++) guardSeason(siege, walls);
  return siege.guards;
}
/** What the garrison is at work on this season, or null when all is ready. Left to itself it digs only against a mine it can hear. */
export function nextGuard(siege, walls) {
  const g = guardsOf(siege, walls), useful = (k) => !g[k] && (k !== 'countermine' || !worksOf(siege, walls).mine);
  if (siege.guard && useful(siege.guard)) return siege.guard;
  if (siege.done?.mine > 0 && useful('countermine')) return 'countermine';
  return Object.keys(GUARDS).find(useful) || null;
}
function guardSeason(siege, walls) {
  const k = nextGuard(siege, walls);
  if (!k) return null;
  siege.guards[k] = 1;
  if (siege.guard === k) siege.guard = null;
  return k;
}
/** The player says what the garrison of a besieged town should make ready next. */
export function setGuard(state, i, k) {
  const t = state.towns[i];
  if (t.owner !== PLAYER || !t.siege || !t.b.walls || !GUARDS[k] || guardsOf(t.siege, t.b.walls)[k] || (k === 'countermine' && worksOf(t.siege, t.b.walls).mine)) return false;
  t.siege.guard = k;
  return true;
}
/** The player says what to build next. */
export function setWork(state, i, k) {
  const t = state.towns[i];
  if (!t.siege || t.siege.by !== PLAYER || !WORKS[k] || !buildable(worksOf(t.siege, t.b.walls), k, t.b.walls)) return false;
  t.siege.next = k;
  return true;
}
/** How far the besiegers' works, less what the garrison has ready for them, have cancelled the walls: 0 to 0.6. */
export function breachOf(siege, walls) {
  if (!walls) return 0;
  const w = worksOf(siege, walls), g = guardsOf(siege, walls);
  const answer = (g.pitch && (w.ram || w.tower) ? GUARDS.pitch.worth : 0) + (g.scorpion ? GUARDS.scorpion.worth : 0) + (g.barricade ? GUARDS.barricade.worth : 0);
  return Math.max(0, Math.round((Math.min(0.6, Object.keys(WORKS).reduce((s, k) => s + w[k] * WORKS[k].worth[walls], 0)) - answer) * 100) / 100);
}
export function canStorm(state, i) {
  const t = state.towns[i], army = besiegers(state, i);
  return !!army && (t.siege.turns >= 1 || !t.b.walls) && marchesLeft(army.units) > 0;
}
/** Could the player's army in an ally's lines lead everyone there over the walls this season? */
export const canLead = (state, i) => { const a = armyOf(state, PLAYER, i); return !!a && helping(state, a) && marchesLeft(a.units) > 0 && canStorm(state, i); };
export const canSally = (state, i) => { const t = state.towns[i]; return !!besiegers(state, i) && t.units.length > 0 && marchesLeft(t.units) > 0; };
/** A besieged town at the start of its owner's season. */
function besieged(state, i) {
  const t = state.towns[i], s = t.siege, name = TOWNS[i].name, hold = siegeHold(state, i), army = besiegers(state, i);
  const crowd = helpers(state, i);
  worksOf(s, t.b.walls); guardsOf(s, t.b.walls); // (settle what an older save has built before this season is counted)
  s.turns++;
  // (an ally's men in the lines are twice as many hands for the works)
  const built = workSeason(s, t.b.walls) || (crowd.length ? workSeason(s, t.b.walls) : null);
  if (built && s.by === PLAYER) note(state, { ram: `Your engineers have a ram ready before ${name}.`, tower: `A siege tower stands ready before ${name}.`, mine: `Your miners have brought down a length of the wall of ${name}.`, onager: `Your engineers have a stone-thrower at work on the battlements of ${name}.` }[built], 'good', i);
  else if (built && t.owner === PLAYER) note(state, { ram: `The besiegers have built a ram before ${name}.`, tower: `The besiegers have raised a siege tower before ${name}.`, mine: `A length of the wall of ${name} has fallen in: it was undermined.`, onager: `The besiegers have a stone-thrower at work on the battlements of ${name}.` }[built], 'bad', i);
  const ready = t.b.walls && t.units.length ? guardSeason(s, t.b.walls) : null;
  if (ready && t.owner === PLAYER) note(state, { pitch: `The garrison of ${name} has pitch on the boil and fire pots stacked along the wall.`, scorpion: `Bolt-throwers stand on the gate towers of ${name}.`, barricade: `The streets of ${name} are barricaded. Men driven off the wall have somewhere to stand.`, countermine: `The garrison of ${name} has dug a countermine.` }[ready], 'good', i);
  else if (ready && s.by === PLAYER) note(state, { pitch: `Smoke over ${name}: the garrison is boiling pitch.`, scorpion: `The garrison of ${name} has mounted bolt-throwers on the gate towers.`, barricade: `The people of ${name} are dragging carts and doors across their streets.`, countermine: `The garrison of ${name} is digging a countermine. A mine there will take a season longer.` }[ready], 'bad', i);
  const hunger = 0.05 + 0.03 * (s.turns - 1);
  for (const u of t.units) u.men = Math.max(1, Math.round(u.men * (1 - hunger)));
  t.pop = Math.max(400, Math.round(t.pop * 0.985));
  if (!army || (s.turns < hold && t.units.length)) {
    const left = hold - s.turns;
    if (t.owner === PLAYER) note(state, `${name} is under siege. Its stores will last ${left === 1 ? 'one more season' : `${left} more seasons`}.`, 'bad', i);
    else if (s.by === PLAYER) note(state, `The siege of ${name} goes on. ${left === 1 ? 'One more season' : `${left} more seasons`} should starve it out.`, '', i);
    return;
  }
  // the stores are gone: the garrison lays down its arms and the besiegers walk in
  const old = t.owner, lost = t.units.some((u) => u.gen?.me) ? null : generalIn(t.units);
  if (state.career && old === PLAYER) { state.career.unhorsed = true; for (const u of t.units) if (u.gen?.mate) state.career.slain = [...(state.career.slain || []), u.gen.mate]; }
  if (lost && old === PLAYER) { bury(state, lost.gen, `in chains, after ${name} fell`); } if (lost && old === PLAYER) note(state, `${lost.gen.name} is led out of ${name} in chains.`, 'bad', i);
  dropArmy(state, army);
  shareOut(state, i, s.by, occupy(state, i, s.by, army.units, 22, 1), [{ f: s.by, units: army.units }, ...crowd]);
  note(state, `Starved out, ${name} opens its gates to ${the(s.by)}.`, s.by === PLAYER ? 'good' : old === PLAYER ? 'bad' : '', i);
  afterOwnership(state);
}

// ---------- battles ----------
// ctx.kind: 'field' (army against army, on a road or before a town), 'assault' (a march straight at an open town), 'storm'
// (besiegers go over the walls), 'sally' (the garrison comes out against the siege lines) or 'relief' (a friendly army and
// the garrison fall on the besiegers together). ctx.to is the place of the fight; ctx.from where the attackers stand.
/** Several armies on one side: whose side it is called (the player's, if he is there), and what each of the others brings. */
const face = (main, others) => (others.some((a) => a.f === PLAYER) ? PLAYER : main);
const part = (a) => ({ id: a.id, f: a.f, units: a.units.map((u) => u.id) });
/** The siege lines, or an army in the field, as the defenders of a battle with power f. */
function defending(state, foe, f) {
  const also = beside(state, foe, f), who = face(foe.f, also);
  return { defender: who, ...(also.length ? { defMain: foe.f, defAlso: also.map(part) } : {}), def: [foe, ...also].flatMap((a) => a.units), defArmy: foe.id };
}
const seaBetween = (a, b) => a !== b && !!linkBetween(a, b)?.sea;
/** What a side in a battle is called: raiders go by their own name. */
export const sideName = (ctx, f, start = false) => (f === REBELS && ctx.band ? (start ? 'The ' : 'the ') + ctx.band : the(f, start));
export function prepareField(state, army, foe) {
  return { kind: 'field', band: army.band?.name || foe.band?.name, attacker: army.f, from: army.at, to: foe.at, att: army.units.slice(), attArmy: army.id, ...defending(state, foe, army.f), walls: 0, breach: 0, dug: !!foe.dug, sea: seaBetween(army.at, foe.at) };
}
export function prepareRelief(state, army, i) {
  const foe = besiegers(state, i) || hostileAt(state, army.f, i);
  return { kind: 'relief', attacker: army.f, from: army.at, to: i, att: [...army.units, ...state.towns[i].units], relief: army.units.map((u) => u.id), attArmy: army.id, ...defending(state, foe, army.f), walls: 0, breach: 0, sea: seaBetween(army.at, i) };
}
export function prepareAssault(state, army, i) {
  const t = state.towns[i];
  return { kind: 'assault', band: army.band?.name, attacker: army.f, defender: t.owner, from: army.at, to: i, att: army.units.slice(), def: t.units.slice(), attArmy: army.id, walls: t.b.walls, breach: 0, sea: seaBetween(army.at, i) };
}
/** Everyone in the lines who has not marched or fought this season goes at the walls together (without the player's own men, if `alone`). */
export function prepareStorm(state, i, alone = false) {
  const t = state.towns[i], army = besiegers(state, i), also = helpers(state, i).filter((a) => marchesLeft(a.units) > 0 && !(alone && a.f === PLAYER));
  return { kind: 'storm', attacker: face(army.f, also), ...(also.length ? { attMain: army.f, attAlso: also.map(part) } : {}), defender: t.owner, from: i, to: i, att: [army, ...also].flatMap((a) => a.units), def: t.units.slice(), attArmy: army.id, walls: t.b.walls, breach: breachOf(t.siege, t.b.walls), works: { ...worksOf(t.siege, t.b.walls) }, guards: { ...guardsOf(t.siege, t.b.walls) }, sea: false };
}
export function prepareSally(state, i) {
  const t = state.towns[i], army = besiegers(state, i);
  return { kind: 'sally', attacker: t.owner, from: i, to: i, att: t.units.slice(), ...defending(state, army, t.owner), walls: 0, breach: 0, sea: false };
}
/** Whether the defenders have a camp about them: besiegers in their lines, or an army that has stood a whole season where it is. */
export const inCamp = (ctx) => ctx.kind === 'sally' || ctx.kind === 'relief' || (ctx.kind === 'field' && !!ctx.dug);
/** What their own ditch and stakes are worth to men who are attacked in their camp. */
export const CAMP_BONUS = 1.15;
/** How much the defenders' position is worth: walls for a town, less whatever the besiegers have breached; a ditch for siege lines; nothing in the open. */
export const wallFactor = (ctx) => (inCamp(ctx) ? CAMP_BONUS : ctx.kind === 'field' ? 1 : 1 + (wallBonus(ctx.walls) - 1) * (1 - (ctx.breach || 0)));
/** What an army is worth in this particular fight: elephants are for the open field, and at a wall or among ditches only their drivers and handlers count. */
const worthIn = (ctx, units) => units.reduce((n, u) => n + unitStrength(u) * (UNITS[u.kind].role === 'beasts' && (ctx.kind !== 'field' || ctx.dug) ? 0.4 : 1), 0);
export function odds(ctx) {
  const sa = worthIn(ctx, ctx.att) * staffed(ctx.att) * (ctx.sea ? 0.88 : 1) * (1 + 0.06 * starsIn(generalIn(ctx.att)?.gen, ctx.kind, true)), sd = worthIn(ctx, ctx.def) * staffed(ctx.def) * wallFactor(ctx) * (1 + 0.06 * starsIn(generalIn(ctx.def)?.gen, ctx.kind, false));
  return { sa, sd, ratio: sa / (sa + sd || 1) };
}
/**
 * What a battle the player fought in person does for him: experience by what he did (you: see main.js), and the arms of an enemy
 * commander who was beaten and killed. Returns { lines, total, up: levels gained, spoil: what he took, from }.
 */
export function afterFight(state, ctx, you) {
  const h = state.hero, attacking = ctx.attacker === PLAYER, o = odds(ctx), mine = attacking ? o.sa : o.sd, theirs = attacking ? o.sd : o.sa;
  const L = H.lessonsOf({ ...you, edge: theirs / (mine || 1) }), { lines } = L; let { total } = L;
  if (state.career?.rooms.library && total > 0) { const more = Math.round(total / 3); lines.push(['The library: you know what to look for', more]); total += more; }
  h.battles++; h.kills += you.kills;
  const up = H.earn(h, total), slot = you.won && you.chiefFell && !you.fell ? H.spoil(h, rand(state)) : null;
  if (up) note(state, `You are the better for it: level ${h.level}, ${H.standing(h).toLowerCase()}.`, 'good');
  if (slot) note(state, `From ${you.foe || 'their commander'} you take a prize: ${H.wears(h, slot).name.toLowerCase()}.`, 'good');
  return { lines, total, up, spoil: slot, from: you.foe };
}
/** Buys the next better piece of the player's own gear out of the treasury. */
export function outfitHero(state, slot) {
  const cost = H.buy(state.hero, slot, state.treasury[PLAYER]);
  state.treasury[PLAYER] -= cost; return cost > 0;
}
/** Settle a battle without fighting it. Returns { attackerWon, att: [men left], def: [men left] }. */
export function autoResolve(state, ctx) {
  if (!ctx.def.length) return { attackerWon: true, att: ctx.att.map((u) => u.men), def: [] };
  const o = odds(ctx), sa = o.sa * (0.85 + 0.3 * rand(state)), sd = o.sd * (0.85 + 0.3 * rand(state));
  const attackerWon = sa > sd, r = Math.min(sa, sd) / Math.max(sa, sd);
  const winLoss = 0.06 + 0.34 * r * r, loseLoss = 0.45 + 0.4 * (1 - r);
  const left = (units, loss) => units.map((u) => Math.max(0, Math.round(u.men * (1 - clamp(loss * (0.75 + 0.5 * rand(state)), 0, 1)))));
  return { attackerWon, att: left(ctx.att, attackerWon ? winLoss : loseLoss), def: left(ctx.def, attackerWon ? loseLoss : winLoss) };
}

/** What a battle teaches the man who led one side of it. fight: { attacking, kind, walls, edge (his strength against theirs), lost (the share of his men), sack }. */
function lessons(state, f, g, won, worthy, fight, where) {
  const town = fight.kind === 'assault' || fight.kind === 'storm';
  if (!won) return worthy && !has(g, 'loved') ? mark(state, f, g, 'shaken', 0.35, where) : undefined;
  if (shed(g, 'shaken') && f === PLAYER) note(state, `${g.name} has got his nerve back.`, 'good', where);
  if (fight.sack) mark(state, f, g, 'butcher', 0.45, where);
  if (!worthy) return;
  if (fight.attacking && town && fight.walls) mark(state, f, g, 'stormer', 0.4, where);
  else if (!fight.attacking) mark(state, f, g, 'stubborn', fight.edge < 1 ? 0.5 : 0.12, where);
  else if (!town) mark(state, f, g, 'bold', fight.edge < 1.1 ? 0.45 : 0.1, where);
  if (fight.lost < 0.1) mark(state, f, g, 'careful', 0.25, where);
  if (g.rec.won >= 5) mark(state, f, g, 'loved', 0.35, where);
}
/** What a battle does to the generals on one side. `all` are the units that fought, `left` those that are still units. */
function generalsAfter(state, f, foe, all, left, won, worthy, outcome, place, fight) {
  // (in a battle the player led, whether the commanders fell was settled on the field)
  const fell = !!outcome.playerFell, slain = f !== PLAYER && foe === PLAYER && !!outcome.chiefFell;
  const leader = generalIn(all), name = isTown(place) ? TOWNS[place].name : nodeName(place).replace(/^the road/, 'the fight on the road'), where = nearestTown(place), mine = f === PLAYER;
  for (const u of all) {
    const g = u.gen;
    if (!g) continue;
    const rec = (g.rec ??= { won: 0, lost: 0, towns: 0 }), at = isTown(place) ? `at ${name}` : name.replace('the fight ', '');
    g.fought = state.turn;
    if (u === leader && foe !== REBELS) { if (won) rec.won++; else rec.lost++; if (worthy) deed(state, g, `${won ? 'Beat' : 'Was beaten by'} ${the(foe)} ${at}`); }
    let dead = false;
    if (slain && u === leader) dead = true;
    else if (!left.includes(u)) {
      // his unit is destroyed: he may cut his way out to another
      delete u.gen;
      const heir = strongest(left);
      if (heir && rand(state) < 0.5) heir.gen = g; else dead = true;
    } else if (!won && rand(state) < 0.12) dead = true;
    else if (fell && mine && u === leader && rand(state) < 0.35) dead = true;
    if (dead && g.me) { dead = false; if (!left.some((x) => x.gen === g)) state.career.unhorsed = true; } // (the player gets away, if only just)
    if (dead) {
      if (g.mate) state.career.slain = [...(state.career.slain || []), g.mate];
      for (const x of left) if (x.gen === g) delete x.gen;
      delete u.gen;
      if (mine) bury(state, g, `${won ? 'of wounds, in victory' : 'in battle'} ${at}`);
      if (mine) note(state, `${g.name} ${won ? 'is dead of his wounds, in the hour of victory' : 'has fallen'} at ${name}.`, 'bad', where);
      else if (foe === PLAYER) note(state, `${g.name}, who led ${the(f)}, is dead at ${name}.`, 'good', where);
    } else {
      if (u === leader) lessons(state, f, g, won, worthy, fight, where);
      if (!won || !worthy) continue;
      g.wins++;
      if (g.cmd < 5 && g.wins > g.cmd) { g.cmd++; g.wins = 0; if (mine) note(state, `${g.name} has the army's confidence: he is now a commander of ${g.cmd} stars.`, 'good', where); }
    }
  }
  // a captain makes his name
  if (won && worthy && f !== REBELS && !(state.career && f === PLAYER) && left.length && !left.some((u) => u.gen) && generalsOf(state, f).length < generalCap(state, f) && rand(state) < 0.4) {
    const u = strongest(left);
    u.gen = makeGeneral(state, f, 1);
    if (mine) note(state, `${u.gen.name}, who led the ${UNITS[u.kind].name.toLowerCase()} at ${name}, is confirmed in a general's command.`, 'good', where);
  }
}

/** What the player's war has come to so far, for the account at the end of it. */
export const tally = (state) => (state.tally ??= { won: 0, lost: 0, killed: 0, dead: 0, taken: 0, gone: 0, sacked: 0, most: null });
/** A town changes hands. Returns the plunder. */
function occupy(state, i, f, units, unrest, lootRate, sack = false) {
  const b = state.towns[i], led = generalIn(units)?.gen;
  if (sack && has(led, 'butcher')) lootRate *= 1.4;
  if (led) { (led.rec ??= { won: 0, lost: 0, towns: 0 }).towns++; deed(state, led, `${sack ? 'Sacked' : 'Took'} ${TOWNS[i].name}`); }
  if (f === PLAYER) tally(state).taken++; else if (b.owner === PLAYER) tally(state).gone++;
  if (sack && f === PLAYER) tally(state).sacked++;
  b.owner = f; b.units = units; b.build = null; delete b.plan; b.queue = []; b.tax = 1; b.unrest = unrest; b.siege = null;
  const loot = Math.round(TOWNS[i].income * lootRate);
  if (sack) {
    b.pop = Math.round(b.pop * 0.7);
    const built = Object.keys(b.b).filter((k) => b.b[k] > 0); if (built.length) b.b[pick(state, built)]--;
  }
  if (f !== REBELS) state.treasury[f] += loot;
  return loot;
}

/** What can be had for prisoners. Rebels have nobody to pay for them or be grateful. */
export function prisonerTerms(state, { from, n }) {
  const ransom = Math.round(n * 2.2);
  return { sell: Math.round(n * 1.2), ransom, payer: from !== REBELS && state.alive[from] && state.treasury[from] >= ransom, thanks: from !== REBELS && state.alive[from] };
}
/** how: 'sell' into slavery, 'ransom' to their own side, or 'free' for nothing. Men who go home fill the gaps in the ranks there. */
export function settlePrisoners(state, { from, n }, how) {
  const terms = prisonerTerms(state, { from, n });
  if (how === 'ransom' && !terms.payer) how = 'sell';
  if (how === 'sell') { state.treasury[PLAYER] += terms.sell; if (terms.thanks) shift(state, from, PLAYER, -4, 'You sold our men into slavery'); return terms.sell; }
  if (how === 'ransom') { state.treasury[PLAYER] += terms.ransom; state.treasury[from] -= terms.ransom; shift(state, from, PLAYER, 3, 'You gave back our men for a fair price'); }
  else if (terms.thanks) shift(state, from, PLAYER, 14, 'You let our men go home');
  let home = n;
  for (const i of terms.thanks ? townsOf(state, from) : []) for (const u of state.towns[i].units) { const add = state.towns[i].siege ? 0 : Math.min(home, UNITS[u.kind].men - u.men); u.men += Math.max(0, add); home -= Math.max(0, add); }
  return how === 'ransom' ? terms.ransom : 0;
}

/** Write a battle's outcome into the campaign. `sack` only matters when the attacker takes a town. */
/** Plunder is shared among those who took a town by the strength each brought, and an order to take it is carried out by whoever had a hand in it. */
function shareOut(state, i, winner, loot, sides) {
  const all = sides.reduce((n, s) => n + stackStrength(s.units), 0) || 1; let kept = loot;
  for (const s of sides) {
    if (s.f === winner || !s.units.length) continue;
    const cut = Math.round(loot * Math.min(0.6, stackStrength(s.units) / all)); kept -= cut;
    if (winner !== REBELS) state.treasury[winner] -= cut; state.treasury[s.f] += cut;
    shift(state, winner, s.f, 12, 'You helped us take a town'); if (winner === PLAYER) shift(state, s.f, PLAYER, 4, 'We took a town together');
    if (s.f === PLAYER) {
      const m = state.career ? state.career.post?.task : state.mission; if (m && m.kind === 'take' && m.town === i) m.helped = true;
      note(state, `${the(winner, true)} ${verb(winner, 'hold')} ${TOWNS[i].name}, and will not forget who helped. Your share of the plunder is ${cut}.`, 'good', i);
    }
  }
  return kept;
}
export function applyBattle(state, ctx, outcome, { sack = false } = {}) {
  const to = ctx.to, town = isTown(to) ? state.towns[to] : null, name = nodeName(to), won = outcome.attackerWon;
  const before = (us) => us.reduce((s, u) => s + u.men, 0), attBefore = before(ctx.att), defBefore = before(ctx.def);
  const sa = stackStrength(ctx.att), sd = stackStrength(ctx.def);
  // a commander who is careful of his men gets some of the wounded back on their feet
  for (const [units, left] of [[ctx.att, outcome.att], [ctx.def, outcome.def]]) if (has(generalIn(units)?.gen, 'careful')) units.forEach((u, i) => { if (left[i] > 0) left[i] = Math.min(u.men, Math.round(left[i] + (u.men - left[i]) * 0.2)); });
  const survivors = (units, left, wonSide, attacking) => units.filter((u, i) => {
    u.men = Math.min(u.men, left[i] ?? 0); if (attacking) u.mp = 0;
    u.xp = Math.min(3, u.xp + (wonSide ? 1 : 0.5));
    return u.men >= UNITS[u.kind].men * 0.15;
  });
  const att = survivors(ctx.att, outcome.att, won, true), def = survivors(ctx.def, outcome.def, !won, false);
  // the unit that did most in a battle the player led carries the name of the place from then on, and is the steadier for it
  const best = outcome.best ? [...att, ...def].find((u) => u.id === outcome.best) : null;
  if (best) { (best.honours ||= []).push(isTown(to) ? TOWNS[to].name : `${TOWNS[nearestTown(to)].name} road`); note(state, `The ${UNITS[best.kind].name.toLowerCase()} won the day ${isTown(to) ? `at ${name}` : name}, and will carry its name.`, 'good', nearestTown(to)); }
  // a unit whose standard is in the enemy's hands has something to be ashamed of until it has won again
  if (outcome.poles) {
    const P = outcome.poles, home = ctx.attacker === PLAYER ? att : def, where = isTown(to) ? `at ${name}` : name;
    for (const u of [...att, ...def]) if (u.bare && home.includes(u) === (won === (ctx.attacker === PLAYER))) delete u.bare;
    for (const l of P.lost) { const u = home.find((x) => x.id === l.id); if (u) { u.bare = isTown(to) ? TOWNS[to].name : `${TOWNS[nearestTown(to)].name} road`; u.xp = Math.max(0, u.xp - 0.5); note(state, `The ${UNITS[u.kind].name.toLowerCase()} lost its standard ${where}, and will fight with less heart until it has won again.`, 'bad', nearestTown(to)); } }
    if (P.mine.length) { const own = P.mine.filter((x) => x.hand).length, n = P.mine.length, by = !own ? '' : own === n ? ', by your own hand' : `, ${own} by your own hand`; note(state, `${n > 1 ? `${n} of their standards were` : 'One of their standards was'} taken ${where}${by}.`, 'good', nearestTown(to)); }
  }
  // (where several powers stand on a side, each one's generals are its own affair)
  const friend = ctx.kind === 'relief' && town.owner !== ctx.attacker, atF = ctx.attMain ?? ctx.attacker, dfF = ctx.defMain ?? ctx.defender;
  const whose = new Map(); for (const p of [...(ctx.attAlso || []), ...(ctx.defAlso || [])]) for (const id of p.units) whose.set(id, p.f);
  if (friend) for (const u of ctx.att) if (!ctx.relief.includes(u.id)) whose.set(u.id, town.owner);
  const fight = (attacking) => ({ attacking, kind: ctx.kind, walls: ctx.walls, edge: attacking ? sa / (sd || 1) : sd / (sa || 1), lost: attacking ? 1 - before(att) / (attBefore || 1) : 1 - before(def) / (defBefore || 1), sack: attacking && sack && won });
  for (const [all, left, main, called, foe, win, worthy, attacking] of [[ctx.att, att, atF, ctx.attacker, ctx.defender, won, sd >= 0.4 * sa, true], [ctx.def, def, dfF, ctx.defender, ctx.attacker, !won, sa >= 0.4 * sd, false]]) {
    const of = (u) => whose.get(u.id) ?? main;
    for (const f of new Set([called, ...all.map(of)])) generalsAfter(state, f, foe, all.filter((u) => of(u) === f), left.filter((u) => of(u) === f), win, worthy, f === called ? outcome : {}, to, fight(attacking));
  }
  /** The men of one side go back to the armies they came from. Returns those who fought beside the first. */
  const sortOut = (main, left, also = []) => { const theirs = new Set(also.flatMap((p) => p.units)); if (main) main.units = left.filter((u) => !theirs.has(u.id)); return also.map((p) => { const a = armyById(state, p.id); if (a) a.units = left.filter((u) => p.units.includes(u.id)); return a; }).filter(Boolean); };
  const res = { kind: ctx.kind, attackerWon: won, attLost: attBefore - before(att), defLost: defBefore - before(def), captured: false, lifted: false, fell: false, loot: 0, sack, retreat: -1, routed: false, town: to, attacker: ctx.attacker, defender: ctx.defender };
  // hired raiders send their paymaster his share of a field they have won
  { const who = won ? ctx.attacker : ctx.defender, side = won ? ctx.att : ctx.def, cut = side.reduce((n, u) => n + (u.men > 0 && QUIRKS[u.quirk]?.loot || 0), 0); if (cut && who !== REBELS && ctx.att.length && ctx.def.length) { state.treasury[who] += cut; if (who === PLAYER) note(state, `The raiders in your pay send you your share of the field: ${cut} silver.`, 'good', to); } }
  if ((ctx.attacker === PLAYER || ctx.defender === PLAYER) && ctx.def.length) {
    const T = tally(state), att = ctx.attacker === PLAYER, mine = att === won, theirs = att ? res.defLost : res.attLost;
    T[mine ? 'won' : 'lost']++; T.dead += att ? res.attLost : res.defLost; T.killed += theirs;
    if (mine && theirs > (T.most?.n || 0)) T.most = { n: theirs, where: isTown(to) ? `at ${name}` : `on ${name}`, turn: state.turn, foe: att ? ctx.defender : ctx.attacker };
  }
  // men who threw down their arms, when it is the player who has to feed them
  const beaten = won ? ctx.defender : ctx.attacker, victor = won ? ctx.attacker : ctx.defender, taken = outcome.taken ?? Math.round((won ? res.defLost : res.attLost) * 0.3); // (counted on the field, if the player was there)
  if (victor === PLAYER && taken >= 15) res.prisoners = { from: beaten, n: taken };
  const tone = (good, bad) => (good === PLAYER ? 'good' : bad === PLAYER ? 'bad' : '');
  const A = ctx.attArmy === undefined ? null : armyById(state, ctx.attArmy), D = ctx.defArmy === undefined ? null : armyById(state, ctx.defArmy);
  /** A besieged town whose last defenders have died in the fight has no one to shut the gates. */
  const walkIn = () => {
    const B = besiegers(state, to);
    if (!B || town.units.length || !B.units.length) return;
    const old = town.owner;
    dropArmy(state, B);
    res.loot = occupy(state, to, B.f, B.units, 30, 1.5); res.fell = true;
    note(state, `With no one left to man its walls, ${name} falls to ${the(B.f)}.`, tone(B.f, old), to);
    afterOwnership(state);
  };
  /** The beaten army goes back; say where, or that it is no more. */
  const rout = (army, avoid) => { res.destroyed = !army.units.length; res.retreat = retreat(state, army, avoid); res.routed = res.retreat < 0; };

  if (ctx.kind === 'field') {
    A.units = att; const also = sortOut(D, def, ctx.defAlso);
    if (won || !def.length) {
      for (const a of also) rout(a, ctx.from);
      rout(D, ctx.from);
      note(state, `${sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'beat')} ${ctx.band && ctx.defender === REBELS ? '' : 'an army of '}${sideName(ctx, ctx.defender)} ${town ? `before ${name}` : `on ${name}`}.`, tone(ctx.attacker, ctx.defender), nearestTown(to));
      if (att.length && !hostileAt(state, A.f, to)) {
        A.from = A.at;
        if (town && town.owner !== A.f && atWar(state, A.f, town.owner) && !town.units.length) {
          // nothing stands between the victors and an empty town
          dropArmy(state, A);
          res.loot = occupy(state, to, A.f, att, 30, 1.5); res.captured = true;
          note(state, `${the(A.f, true)} ${verb(A.f, 'take')} ${name}, which had no garrison.`, tone(A.f, ctx.defender), to);
          afterOwnership(state);
        } else if (town && !atWar(state, A.f, town.owner) && town.owner !== A.f && state.rel[A.f][town.owner] !== 'ally') {
          // (it has driven the besiegers from a town it has no quarrel with, and goes back to the road)
          shift(state, town.owner, A.f, 16, 'You broke the siege of our town');
        } else setDown(state, A, to);
      }
    }
  } else if (ctx.kind === 'sally' || ctx.kind === 'relief') {
    // the town's owner against the siege lines
    const relief = new Set(ctx.relief || []);
    town.units = att.filter((u) => !relief.has(u.id));
    if (A) A.units = att.filter((u) => relief.has(u.id));
    const also = sortOut(D, def, ctx.defAlso);
    if (won || !def.length) {
      town.siege = null; res.lifted = true;
      for (const a of also) rout(a, ctx.from === to ? -1 : ctx.from);
      rout(D, ctx.from === to ? -1 : ctx.from);
      town.unrest = Math.max(0, town.unrest - 6);
      if (friend) {
        shift(state, town.owner, ctx.attacker, 20, 'You broke the siege of our town');
        note(state, `${sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'break')} the siege of ${name}, and ${FACTIONS[ctx.attacker].plural ? 'save' : 'saves'} it for ${the(town.owner)}.`, town.owner === PLAYER || ctx.attacker === PLAYER ? 'good' : ctx.defender === PLAYER ? 'bad' : '', to);
      } else note(state, `The siege of ${name} is broken${ctx.kind === 'relief' ? ' by a relieving army' : ' by a sally of the garrison'}.`, tone(ctx.attacker, ctx.defender), to);
      if (A && A.units.length) { A.from = A.at; setDown(state, A, to); }
    } else walkIn();
  } else {
    // storm or assault: an army against a town's garrison
    const also = sortOut(A, att, ctx.attAlso), sides = [A, ...also].map((a) => ({ a, f: a.f, units: a.units }));
    if (!won) {
      town.units = def;
      if (!att.length && ctx.kind === 'storm') { res.lifted = true; note(state, `The storming of ${name} fails, and the siege with it.`, tone(ctx.defender, ctx.attacker), to); }
      tidy(state);
      walkIn();
      return res;
    }
    // (the town goes to whoever laid the siege, unless none of his men are left to hold it)
    const first = sides.find((x) => x.units.length) || sides[0]; dropArmy(state, first.a); res.to = first.f;
    res.loot = occupy(state, to, first.f, first.units, sack ? 46 : 30, sack ? 4.5 : 1.5, sack);
    if (also.length) { const kept = shareOut(state, to, first.f, res.loot, sides); res.share = ctx.attacker === first.f ? kept : res.loot - kept; }
    if (ctx.defender !== REBELS) for (const f of new Set(sides.map((x) => x.f))) shift(state, ctx.defender, f, sack ? -15 : -6, sack ? 'You sacked our towns' : 'You took our towns');
    if (sack) for (let c = 0; c < REBELS; c++) if (c !== ctx.attacker && c !== ctx.defender && state.alive[c]) shift(state, c, ctx.attacker, -4, 'You put towns to the sack');
    res.captured = true;
    // what is left of the garrison gets away if it can
    if (def.length && ctx.defender !== REBELS) { const gone = { id: state.nextId++, f: ctx.defender, at: to, from: to, units: def }; state.armies.push(gone); rout(gone, ctx.from === to ? -1 : ctx.from); }
    note(state, `${sideName(ctx, first.f, true)} ${verb(first.f, sack ? 'sack' : 'take')} ${name}${ctx.defender === REBELS ? '' : sack ? `, a town of ${sideName(ctx, ctx.defender)}` : ` from ${sideName(ctx, ctx.defender)}`}.`, tone(ctx.attacker, ctx.defender), to);
    afterOwnership(state);
  }
  tidy(state);
  return res;
}

function afterOwnership(state) {
  for (let f = 0; f < NF; f++) {
    const n = townsOf(state, f).length;
    if (state.career && f === PLAYER) continue; // (a man can lose every town he governs and still have his name)
    if (state.alive[f] && n === 0) { state.alive[f] = false; if (f !== REBELS) note(state, `${the(f, true)} ${verb(f, 'have')} lost ${FACTIONS[f].plural ? 'their' : 'its'} last town${f === PLAYER ? '.' : ` and ${verb(f, 'are')} finished as a power.`}`, f === PLAYER ? 'bad' : ''); }
  }
  state.treaties = (state.treaties || []).filter((x) => state.alive[x.a] && state.alive[x.b]);
  if (state.career) { tidy(state); return; } // (a career ends in its own ways)
  const mine = townsOf(state, PLAYER).length;
  if (!state.over && mine === 0) state.over = 'lost';
  if (!state.over && citiesOf(state, PLAYER) >= WIN_CITIES) state.over = 'won';
  tidy(state);
}

// ---------- diplomacy ----------
// How one power sees another is state.standing[b][a], from -100 to 100. What lies between them besides war, peace and
// alliance is in state.treaties: { kind: 'trade', a, b } or { kind: 'tribute', a (pays), b (is paid), n, left (seasons) }.
// treaty.js is where terms are offered, weighed and struck; here is only what a season or a war does to them.
export const treatyOf = (state, kind, a, b) => (state.treaties || []).find((x) => x.kind === kind && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
/** Change how b sees a. What the player has done is remembered with its reason, so that it can be told back to them. */
export function shift(state, b, a, v, why) {
  state.standing[b][a] = clamp(state.standing[b][a] + v, -100, 100);
  if (a !== PLAYER || !why || b === REBELS) return;
  const book = ((state.memory ??= {})[b] ??= []), old = book.find((m) => m.why === why);
  if (old) { old.v = clamp(old.v + v, -100, 100); old.turn = state.turn; } else book.push({ why, v, turn: state.turn });
  if (book.length > 8) book.sort((x, y) => x.turn - y.turn).shift();
}
/** What is slowly changing how f sees b, season by season: [{ v, why }] (`why` as f would put it to b). */
export function drift(state, f, b) {
  if (f === REBELS || b === REBELS || f === b || !state.alive[f] || !state.alive[b]) return [];
  const out = [], war = state.rel[f][b] === 'war', foes = FACTIONS.map((_, c) => c).filter((c) => c !== REBELS && c !== f && c !== b && state.alive[c] && atWar(state, f, c));
  if (!war && foes.some((c) => atWar(state, b, c))) out.push({ v: 1.5, why: 'You are at war with our enemy' });
  if (!war && foes.some((c) => state.rel[b][c] === 'ally')) out.push({ v: -1, why: 'You are allied with our enemy' });
  if (treatyOf(state, 'trade', f, b) && state.standing[f][b] < 40) out.push({ v: 1.1, why: 'Our merchants do well by you' });
  const due = (state.treaties || []).find((x) => x.kind === 'tribute' && ((x.a === f && x.b === b) || (x.a === b && x.b === f)));
  if (due) out.push(due.a === b ? { v: 0.3, why: 'You pay what you owe' } : { v: -0.7, why: 'We pay you tribute' });
  if (leadingPower(state) === b) out.push({ v: state.rel[f][b] === 'ally' ? -0.4 : -0.9, why: 'You have grown too great' });
  return out;
}
/** At the start of a power's season it pays what it owes, or is seen not to. */
function payTribute(state, f) {
  for (const x of (state.treaties || []).filter((y) => y.kind === 'tribute' && y.a === f)) {
    if (!state.alive[x.b]) x.left = 0;
    else if (state.treasury[f] < x.n) {
      x.left = 0; shift(state, x.b, f, -20, 'You stopped paying what you had sworn to');
      note(state, `${the(f, true)} ${f === PLAYER ? 'cannot' : verb(f, 'fail') + ' to'} pay the tribute due to ${the(x.b)}. The treaty is dead.`, f === PLAYER || x.b === PLAYER ? 'bad' : '');
    } else {
      state.treasury[f] -= x.n; state.treasury[x.b] += x.n;
      if (--x.left <= 0 && (f === PLAYER || x.b === PLAYER)) note(state, f === PLAYER ? `The last of the tribute to ${the(x.b)} is paid.` : `${the(f, true)} ${verb(f, 'pay')} the last of the tribute owed to you.`);
    }
  }
  state.treaties = (state.treaties || []).filter((x) => x.kind !== 'tribute' || x.left > 0);
}
/** Is a place still one that a power has a reason to see marched on: an enemy's town, or its own (or a friend's) under siege? */
export const worthMarching = (state, a, b, i) => { const t = state.towns[i]; return t.owner === b ? !!t.siege && atWar(state, a, t.siege.by) : t.owner !== a && t.owner !== REBELS && atWar(state, b, t.owner) && atWar(state, a, t.owner); };
/** What a power has sworn to march on ({ kind: 'march', a: who marches, b: for whom, i, left, begun }): done, or still to do, or out of time. */
function keepWord(state, f) {
  for (const x of (state.treaties || []).filter((y) => y.kind === 'march' && y.a === f)) {
    const t = state.towns[x.i], mine = x.a === PLAYER, theirs = x.b === PLAYER, name = TOWNS[x.i].name;
    if (t.siege?.by === f || state.armies.some((a) => a.f === f && a.at === x.i)) x.begun = true;
    if (!worthMarching(state, f, x.b, x.i)) {
      x.left = 0;
      if (t.owner === f || x.begun) { shift(state, x.b, f, 12, 'You marched where you said you would'); if (mine || theirs) note(state, mine ? `Your promise to ${the(x.b)} to march on ${name} is kept.` : `${the(f, true)} ${verb(f, 'have')} kept ${FACTIONS[f].plural ? 'their' : 'its'} promise about ${name}.`, 'good', x.i); }
    } else if (--x.left <= 0) {
      if (x.begun) shift(state, x.b, f, 4, 'You marched where you said you would');
      else { shift(state, x.b, f, -14, 'You promised to march, and did not'); if (mine || theirs) note(state, mine ? `You never marched on ${name}. ${the(x.b, true)} ${verb(x.b, 'have')} noticed.` : `${the(f, true)} never marched on ${name}, whatever ${FACTIONS[f].plural ? 'they' : 'it'} promised.`, 'bad', x.i); }
    }
  }
  state.treaties = (state.treaties || []).filter((x) => x.kind !== 'march' || x.left > 0);
}
/** Word in good time of what is about to run out, or come due without the money to meet it. */
function forewarn(state) {
  const due = (state.treaties || []).filter((x) => x.kind === 'tribute' && x.a === PLAYER).reduce((s, x) => s + x.n, 0), net = ledger(state, PLAYER).net;
  if (due && state.treasury[PLAYER] + net < 0) note(state, `The treasury will not cover next season's tribute of ${due}. Miss it, and the treaty is dead.`, 'bad');
  for (let b = 1; b < REBELS; b++) if (state.alive[b] && state.rel[PLAYER][b] === 'peace' && state.truce[PLAYER][b] === 2) note(state, `The peace sworn with ${the(b)} runs out in two seasons.`, 'bad');
}
/** In a career the player's command and the Republic are one side in every war, until the day he crosses into Italy: the other half of f, or -1. */
const twin = (state, f) => (state.career && !state.career.split && (f === PLAYER || f === REPUBLIC) ? REPUBLIC - f : -1);
export function declareWar(state, a, b, { chain = true, quiet = false } = {}) {
  if (state.rel[a][b] === 'war' || twin(state, a) === b) return;
  const wasAlly = state.rel[a][b] === 'ally', hadTruce = state.truce[a][b] > 0;
  // armies camped at each other's towns are shown the road before the first blow
  if (wasAlly) { state.rel[a][b] = state.rel[b][a] = 'peace'; tidy(state); }
  state.rel[a][b] = state.rel[b][a] = 'war'; state.warTurns[a][b] = state.warTurns[b][a] = 0; state.truce[a][b] = state.truce[b][a] = 0;
  state.treaties = (state.treaties || []).filter((x) => !((x.a === a && x.b === b) || (x.a === b && x.b === a)));
  state.standing[a][b] = Math.min(state.standing[a][b], 0); shift(state, a, b, -30, 'We are at war');
  state.standing[b][a] = Math.min(state.standing[b][a], 0); shift(state, b, a, -40, 'You declared war on us');
  if (wasAlly || hadTruce) for (let c = 0; c < NF; c++) if (c !== a) shift(state, c, a, wasAlly ? -20 : -10, wasAlly ? 'You turned on an ally' : 'You broke a sworn peace'); // oath-breakers are remembered
  if (!quiet) note(state, `${the(a, true)} ${verb(a, 'declare')} war on ${the(b)}${wasAlly ? ', breaking their alliance' : hadTruce ? ', breaking a sworn peace' : ''}.`, a === PLAYER || b === PLAYER ? 'bad' : '');
  if (twin(state, a) >= 0) declareWar(state, twin(state, a), b, { chain: false, quiet: true });
  if (twin(state, b) >= 0) declareWar(state, a, twin(state, b), { chain: false, quiet: true });
  if (!chain) return;
  // the allies of the power attacked are called on; one that stays at home is an ally no longer
  for (let c = 0; c < REBELS; c++) {
    if (c === a || c === b || !state.alive[c] || state.rel[b][c] !== 'ally' || state.rel[c][a] === 'war') continue;
    if (c === PLAYER) (state.calls ??= []).push({ from: b, against: a, turn: state.turn });
    else if (state.rel[c][a] !== 'ally' && rand(state) < 0.7) declareWar(state, c, a, { chain: false });
    else endAlliance(state, c, b, true);
  }
}
/** One power goes back to being merely at peace with another. `failed` = it did not come when it was called. */
export function endAlliance(state, a, b, failed = false) {
  if (state.rel[a][b] !== 'ally' || twin(state, a) === b) return false;
  state.rel[a][b] = state.rel[b][a] = 'peace'; state.truce[a][b] = state.truce[b][a] = 4;
  shift(state, b, a, failed ? -25 : -15, failed ? 'You did not come when we called' : 'You ended our alliance');
  note(state, failed ? `${the(a, true)} ${FACTIONS[a].plural ? 'do' : 'does'} not come to the help of ${the(b)}. Their alliance is over.` : `${the(a, true)} ${verb(a, 'end')} ${FACTIONS[a].plural ? 'their' : 'its'} alliance with ${the(b)}.`, a === PLAYER || b === PLAYER ? 'bad' : '');
  tidy(state);
  return true;
}
/** The player answers an ally's call: marches with them, or lets the alliance go. */
export function answerCall(state, call, yes) {
  if (state.rel[PLAYER][call.from] !== 'ally') return;
  if (yes) { declareWar(state, PLAYER, call.against, { chain: false }); shift(state, call.from, PLAYER, 25, 'You came when we called'); } else endAlliance(state, PLAYER, call.from, true);
}
export const liveCalls = (state) => (state.calls || []).filter((c) => state.alive[c.from] && state.alive[c.against] && state.rel[PLAYER][c.from] === 'ally' && atWar(state, c.from, c.against) && !atWar(state, PLAYER, c.against));
/** How willing power b is to make peace with a (above 0 = yes). */
export function peaceScore(state, a, b) {
  const sa = factionStrength(state, a) + 40 * realm(state, a), sb = factionStrength(state, b) + 40 * realm(state, b);
  const others = FACTIONS.filter((_, c) => c !== a && c !== REBELS && atWar(state, b, c)).length;
  const leader = leadingPower(state), fear = leader >= 0 && leader !== a && leader !== b ? 25 : leader === a ? -15 : 0;
  return state.standing[b][a] * 0.4 + state.warTurns[b][a] * 3 + (sa / (sb || 1) - 1) * 35 + others * 12 - 22 + fear;
}
/** A power that holds the worth of nine cities or more frightens the rest into settling their own quarrels. */
export function leadingPower(state) {
  let best = -1, n = 8.5;
  for (let f = 0; f < REBELS; f++) { const c = realm(state, f); if (c > n) { n = c; best = f; } }
  return best;
}
export function makePeace(state, a, b, quiet = false) {
  if (state.rel[a][b] !== 'war') return;
  state.rel[a][b] = state.rel[b][a] = 'peace'; state.truce[a][b] = state.truce[b][a] = 8;
  for (const [x, y] of [[a, b], [b, a]]) { state.standing[x][y] = Math.max(state.standing[x][y], -10); shift(state, x, y, 8, 'We made peace'); }
  if (!quiet) note(state, `${the(a, true)} and ${the(b)} make peace.`, a === PLAYER || b === PLAYER ? 'good' : '');
  if (twin(state, a) >= 0) makePeace(state, twin(state, a), b, true);
  if (twin(state, b) >= 0) makePeace(state, a, twin(state, b), true);
  tidy(state);
}
export function allianceScore(state, a, b) {
  const common = FACTIONS.some((_, c) => c !== REBELS && c !== a && c !== b && state.alive[c] && atWar(state, a, c) && atWar(state, b, c));
  return state.standing[b][a] + (common ? 15 : 0) - 30;
}
export function makeAlliance(state, a, b) {
  state.rel[a][b] = state.rel[b][a] = 'ally'; shift(state, a, b, 10, 'We swore an alliance'); shift(state, b, a, 10, 'We swore an alliance');
  note(state, `${the(a, true)} and ${the(b)} swear an alliance.`, a === PLAYER || b === PLAYER ? 'good' : '');
}
/** Hand a town over by treaty. Its garrison marches home, and a unit of the new owner's levies takes over the gates. */
export function cede(state, i, to) {
  const t = state.towns[i], from = t.owner, out = t.units;
  t.units = [];
  const basic = unitsOf(FACTIONS[to].culture).find((k) => !UNITS[k].role && UNITS[k].barracks === 0);
  occupy(state, i, to, [makeUnit(state, basic)], 14, 0);
  const camp = armyOf(state, from, i);
  if (camp) { dropArmy(state, camp); out.push(...camp.units); }
  sendHome(state, from, out, i, true);
  const mine = armyOf(state, to, i);
  if (mine) setDown(state, mine, i);
  note(state, `${TOWNS[i].name} passes from ${the(from)} to ${the(to)} by treaty.`, to === PLAYER ? 'good' : from === PLAYER ? 'bad' : '', i);
  (state.ceded ??= {})[from] = state.turn;
  afterOwnership(state);
}
/** Towns, and armies if `armies`, pass from one power to another with everyone in them: a governor takes over a province, or gives one up. */
export function handOver(state, from, to, towns = townsOf(state, from), armies = true) {
  for (const i of towns) { const t = state.towns[i]; t.owner = to; if (t.siege?.by === to) t.siege = null; }
  for (const a of state.armies.slice()) if (a.f === from && (armies || (isTown(a.at) && towns.includes(a.at)))) {
    if (!state.armies.includes(a)) continue;
    const s = isTown(a.at) ? state.towns[a.at].siege : null; if (s && s.by === from) s.by = to;
    a.f = to; delete a.goal; setDown(state, a, a.at);
  }
  afterOwnership(state);
}
/** Puts units into a town, or into the nearest of the same power with room. Returns those there was no room for. */
export function station(state, i, units) {
  const f = state.towns[i].owner, near = [i, ...NEIGHBOURS[i].map((n) => n.to), ...townsOf(state, f)].filter((j) => state.towns[j].owner === f && !state.towns[j].siege), left = [];
  for (const u of units) { const j = near.find((k) => state.towns[k].units.length < STACK_LIMIT); if (j === undefined) left.push(u); else state.towns[j].units.push(u); }
  return left;
}
export function mood(state, a, b) {
  const s = state.standing[b][a];
  return s > 40 ? 'warm' : s > 15 ? 'friendly' : s > -15 ? 'wary' : s > -45 ? 'hostile' : 'bitter';
}

// ---------- the Senate ----------
// One instruction at a time. Carrying it out pays; letting it lapse costs nothing but the money.
export function missionText(state, m = state.mission) {
  if (!m) return '';
  if (m.kind === 'take') return `Take ${TOWNS[m.town].name}`;
  if (m.kind === 'build') return `Raise ${BUILDINGS[m.key].levels[m.level - 1].toLowerCase()} at ${TOWNS[m.town].name}`;
  return `Keep ${m.n} units under arms`;
}
/** The town the player is under orders to take, from the Senate or in a career from the man who sent him; or -1. In the war with Rome it is Rome: nobody else walks in while the Romans are busy. */
export function orderedTown(state) {
  if (state.career?.phase === 'war') return state.towns[0].owner !== PLAYER ? 0 : -1;
  const m = state.career ? state.career.post?.task : state.mission;
  return m && m.kind === 'take' && state.turn <= m.due && state.towns[m.town].owner !== PLAYER ? m.town : -1;
}
/**
 * An order to take a town that somebody else has got to first. While another power sits before it the order waits (up to a year longer);
 * if that power takes it, the order stands only if the player is at war with the new owner, with time enough to be fair.
 * Returns 'waits', 'stands', 'void' or null (nothing has changed).
 */
export function orderCheck(state, m) {
  if (!m || m.kind !== 'take') return null;
  const t = state.towns[m.town]; m.of ??= t.owner;
  if (t.owner === PLAYER) return null;
  if (t.owner !== m.of) {
    m.of = t.owner;
    if (!atWar(state, PLAYER, t.owner)) return 'void';
    if (m.due < state.turn + 5) { m.due = state.turn + 5; return 'stands'; }
    return null;
  }
  if (t.siege && t.siege.by !== PLAYER && state.turn >= m.due - 1 && (m.waited || 0) < 4) { m.due++; m.waited = (m.waited || 0) + 1; return m.waited === 1 ? 'waits' : null; }
  return null;
}
export function missionDone(state, m = state.mission) {
  if (!m) return false;
  if (m.kind === 'take') return state.towns[m.town].owner === PLAYER || !!m.helped;
  if (m.kind === 'build') return state.towns[m.town].owner === PLAYER && state.towns[m.town].b[m.key] >= m.level;
  return unitsOfFaction(state, PLAYER).length >= m.n;
}
/** Pay out or close the Senate's instruction if it has been met or has lapsed. Returns 'done', 'failed' or null. */
export function checkMission(state) {
  const m = state.mission;
  if (!m || state.over === 'lost') return null;
  const word = orderCheck(state, m), place = m.kind === 'take' ? TOWNS[m.town].name : '', holder = m.kind === 'take' ? the(state.towns[m.town].owner) : '';
  if (word === 'void') { state.mission = null; state.missionWait = 1; note(state, `${place} has gone to ${holder}, with whom you are at peace. The Senate withdraws its order, and nobody blames you.`, '', m.town); return null; }
  if (word === 'stands') note(state, `${place} has fallen to ${holder} before you could take it. The Senate still wants it, and gives you until ${dateOf(m.due)}.`, '', m.town);
  if (word === 'waits') note(state, `${the(state.towns[m.town].siege.by, true)} ${verb(state.towns[m.town].siege.by, 'have')} got to ${place} ahead of you. The Senate will wait to see how it ends.`, '', m.town);
  const what = missionText(state).replace(/^./, (c) => c.toLowerCase());
  if (missionDone(state)) {
    state.treasury[PLAYER] += m.reward; state.missions++; state.mission = null; state.missionWait = 2;
    note(state, `The Senate asked you to ${what}, and it is done. ${m.reward} is voted to your war chest.`, 'good', m.town ?? -1);
    return 'done';
  }
  if (state.turn > m.due || (m.kind === 'build' && state.towns[m.town].owner !== PLAYER)) {
    state.mission = null; state.missionWait = 3;
    note(state, `The Senate asked you to ${what}. It was not done, and the matter is dropped with some sharp words.`, 'bad', m.town ?? -1);
    return 'failed';
  }
  return null;
}
function newMission(state) {
  const mine = townsOf(state, PLAYER), opts = [], near = new Set(), round = (v) => Math.round(v / 10) * 10;
  for (const i of mine) for (const n of NEIGHBOURS[i]) { const o = state.towns[n.to].owner; if (o !== PLAYER && state.rel[PLAYER][o] !== 'ally' && !(state.truce[PLAYER][o] > 0)) near.add(n.to); }
  const hostile = [...near].filter((i) => atWar(state, PLAYER, state.towns[i].owner) && !state.towns[i].siege), pool = hostile.length ? hostile : state.turn > 8 ? [...near] : [];
  if (pool.length) {
    const town = pick(state, pool), t = state.towns[town];
    const take = { kind: 'take', town, due: state.turn + 10 + 2 * t.b.walls, reward: round(220 + TOWNS[town].income * 2 + stackStrength(t.units) * 0.8) };
    opts.push(take, take);
  }
  const works = [];
  for (const i of mine) for (const key of ['walls', 'temple', 'market', 'farms']) {
    const t = state.towns[i], level = t.b[key];
    if (level < mostOf(i, key) && !(t.build && t.build.key === key)) works.push({ kind: 'build', town: i, key, level: level + 1, due: state.turn + 6 + buildTurns(key, level), reward: round(buildCost(key, level) * 0.9) + 60 });
  }
  if (works.length) opts.push(pick(state, works));
  opts.push({ kind: 'muster', n: unitsOfFaction(state, PLAYER).length + 3, due: state.turn + 8, reward: 260 });
  state.mission = pick(state, opts);
  note(state, `The Senate instructs you: ${missionText(state).replace(/^./, (c) => c.toLowerCase())} by ${dateOf(state.mission.due)}.`, '', state.mission.town ?? -1);
}

export { ROUTES };
