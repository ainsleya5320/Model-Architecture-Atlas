// Campaign rules: everything that changes the campaign state. No DOM here, so the whole
// campaign can be played headless (see tools/campaign-test.mjs).
import { the, verb, TOWNS, ROUTES, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, NAMES, STACK_LIMIT, WIN_TOWNS, PLAYER, REBELS, SEASONS, START_YEAR, unitsOf, buildCost, buildTurns, routeBetween } from './data.js';

const NF = FACTIONS.length;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- state ----------
export function rand(state) {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (state, list) => list[Math.floor(rand(state) * list.length)];

export function makeUnit(state, kind, men = UNITS[kind].men, xp = 0) { return { id: state.nextId++, kind, men, xp, moved: false }; }

export const SAVE_VERSION = 2;

export function newCampaign(seed = 1) {
  const state = { v: SAVE_VERSION, turn: 0, seed: seed | 0, nextId: 1, treasury: [800, 420, 520, 480, 400, 0], alive: FACTIONS.map(() => true), over: null, log: [], rel: [], standing: [], warTurns: [], truce: [], mission: null, missionWait: 0, missions: 0, towns: [] };
  for (let a = 0; a < NF; a++) {
    state.rel.push(FACTIONS.map((_, b) => (a === b ? 'self' : a === REBELS || b === REBELS ? 'war' : 'peace')));
    state.standing.push(FACTIONS.map(() => 0)); state.warTurns.push(FACTIONS.map(() => 0)); state.truce.push(FACTIONS.map(() => 0));
  }
  const war = (a, b) => { state.rel[a][b] = state.rel[b][a] = 'war'; state.standing[a][b] = state.standing[b][a] = -40; };
  war(0, 1); war(2, 3);
  for (const t of TOWNS) {
    const f = FACTIONS[t.owner], capital = f.capital === t.id, kinds = unitsOf(f.culture);
    const foot = kinds.filter((k) => !UNITS[k].role), basic = foot.find((k) => UNITS[k].barracks === 0), best = foot.filter((k) => UNITS[k].barracks > 0);
    const bows = kinds.find((k) => UNITS[k].role === 'bows'), horse = kinds.find((k) => UNITS[k].role === 'horse');
    const town = { owner: t.owner, origin: t.owner, tax: 1, unrest: 0, pop: t.income * 100, b: { farms: t.income > 100 ? 1 : 0, market: capital || t.income > 90 ? 1 : 0, barracks: capital ? 1 : 0, walls: capital ? 2 : t.strength > 35 ? 1 : 0, temple: 0 }, build: null, queue: [], siege: null, units: [] };
    if (t.owner === PLAYER) {
      const set = capital ? ['legion', 'legion', 'legion', 'auxilia', 'archers', 'equites', 'watch'] : ['auxilia', 'auxilia', 'watch'];
      if (capital) town.b.barracks = 2;
      for (const k of set) town.units.push(makeUnit(state, k));
    } else {
      const n = clamp(Math.round(t.strength / 15), 1, 5);
      for (let i = 0; i < n; i++) town.units.push(makeUnit(state, i < (capital ? 2 : t.strength > 45 ? 1 : 0) ? best[0] : basic));
      // bigger garrisons have bowmen, and the strongest some horse
      if (n >= 3) town.units.push(makeUnit(state, bows));
      if (capital || t.strength > 50) town.units.push(makeUnit(state, horse));
    }
    state.towns.push(town);
  }
  // every power starts with a commander at its capital, and the larger ones with a second in the field
  for (let f = 0; f < REBELS; f++) {
    const capital = FACTIONS[f].capital;
    appoint(state, f, capital, f === PLAYER ? 2 : 2 + Math.floor(rand(state) * 2));
    const rest = townsOf(state, f).filter((i) => i !== capital).sort((a, b) => stackStrength(state.towns[b].units) - stackStrength(state.towns[a].units));
    if (rest.length >= 3) appoint(state, f, rest[0], 1);
  }
  state.mission = { kind: 'take', town: 2, due: 10, reward: 400 };
  note(state, 'The Senate gives you the legions. The Celts are already over the Po.', '');
  note(state, `The Senate instructs you: take ${TOWNS[2].name} by ${dateOf(state.mission.due)}.`, '', 2);
  return state;
}

/** Bring a saved campaign up to the current rules. Returns null for a save that cannot be read. */
export function migrate(state) {
  if (!state || !Array.isArray(state.towns) || (state.v !== 1 && state.v !== SAVE_VERSION)) return null;
  if (state.v === 1) {
    for (const t of state.towns) t.siege = null;
    state.mission = null; state.missionWait = 1; state.missions = 0;
    for (let f = 0; f < REBELS; f++) {
      const held = townsOf(state, f).filter((i) => state.towns[i].units.length).sort((a, b) => stackStrength(state.towns[b].units) - stackStrength(state.towns[a].units));
      if (held.length) appoint(state, f, held[0], 2);
    }
    state.v = SAVE_VERSION;
  }
  return state;
}

export function note(state, text, tone = '', town = -1) { state.log.push({ turn: state.turn, text, tone, town }); if (state.log.length > 80) state.log.shift(); }
export const dateOf = (turn) => { const y = START_YEAR + Math.floor(turn / 4); return `${SEASONS[turn % 4]}, ${Math.abs(y)} ${y < 0 ? 'BC' : 'AD'}`; };
export const townsOf = (state, f) => state.towns.map((t, i) => (t.owner === f ? i : -1)).filter((i) => i >= 0);
export const atWar = (state, a, b) => a !== b && state.rel[a][b] === 'war';
/** Every unit a power has: in its towns and in its siege lines. */
export function unitsOfFaction(state, f) {
  const out = [];
  for (const t of state.towns) { if (t.owner === f) out.push(...t.units); if (t.siege && t.siege.by === f) out.push(...t.siege.units); }
  return out;
}

// ---------- generals ----------
// A general rides with one unit and commands every unit that stands beside it. `cmd` runs from 1 to 5.
export function makeGeneral(state, f, cmd = 1) {
  const N = NAMES[f] || NAMES[REBELS], taken = new Set(generalsOf(state, f).map((u) => u.gen.name));
  let name = '';
  for (let n = 0; n < 6 && (!name || taken.has(name)); n++) name = `${pick(state, N.first)} ${pick(state, N.second)}`;
  return { name, cmd, wins: 0, born: state.turn - 4 * (24 + Math.floor(rand(state) * 16)) };
}
/** The unit that carries the best general among these units, or null. */
export const generalIn = (units) => units.reduce((best, u) => (u.gen && (!best || u.gen.cmd > best.gen.cmd) ? u : best), null);
export const command = (units) => generalIn(units)?.gen.cmd || 0;
export const ageOf = (state, g) => Math.floor((state.turn - g.born) / 4);
export const generalsOf = (state, f) => unitsOfFaction(state, f).filter((u) => u.gen);
export const generalCap = (state, f) => 1 + Math.floor(townsOf(state, f).length / 3);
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
    const g = u.gen; if (!g) continue;
    const age = ageOf(state, g);
    if (age >= 58 && rand(state) < 0.08 + 0.03 * (age - 58)) { delete u.gen; if (f === PLAYER) note(state, `${g.name} has died, aged ${age}. His men carry him to the pyre.`, 'bad'); }
  }
  if (generalsOf(state, f).length >= generalCap(state, f) || rand(state) > 0.3) return;
  const capital = FACTIONS[f].capital, held = townsOf(state, f).filter((i) => strongest(state.towns[i].units)).sort((a, b) => (b === capital) - (a === capital) || state.towns[b].units.length - state.towns[a].units.length);
  if (!held.length) return;
  const g = appoint(state, f, held[0], rand(state) < 0.3 ? 2 : 1);
  if (g && f === PLAYER) note(state, `${g.name} is given his first command, at ${TOWNS[held[0]].name}.`, 'good', held[0]);
}

// ---------- strength ----------
export const unitStrength = (u) => u.men * UNITS[u.kind].power * (1 + 0.12 * u.xp);
export const stackStrength = (units) => units.reduce((s, u) => s + unitStrength(u), 0);
export const factionStrength = (state, f) => stackStrength(unitsOfFaction(state, f));
export const wallBonus = (walls) => 1.12 + 0.22 * walls;

// ---------- economy ----------
export function townOrder(state, i) {
  const t = state.towns[i], cap = FACTIONS[t.owner].capital === i;
  return clamp(Math.round(62 + 10 * t.b.temple + 4 * t.b.walls + Math.min(24, 5 * t.units.length) + TAXES[t.tax].order - t.unrest + (cap ? 8 : 0) - (t.owner !== t.origin ? 6 : 0) + 2 * command(t.units) - (t.siege ? 8 : 0)), 0, 100);
}
export function townTrade(state, i) {
  const t = state.towns[i]; let trade = 0;
  for (const n of NEIGHBOURS[i]) {
    const o = state.towns[n.to].owner;
    if (o === t.owner) trade += 4;
    else if (state.rel[t.owner][o] !== 'war') trade += (n.sea ? 10 : 6) * (state.rel[t.owner][o] === 'ally' ? 1.5 : 1);
  }
  return trade * (1 + 0.25 * t.b.market);
}
export function townIncome(state, i) {
  const t = state.towns[i], base = TOWNS[i].income;
  const tax = 0.85 * base * Math.sqrt(t.pop / (base * 100)) * (1 + 0.2 * t.b.market + 0.05 * t.b.farms) * TAXES[t.tax].income;
  if (t.siege) return Math.round(tax * 0.4); // nothing passes the siege lines
  return Math.round((tax * (1 + 0.03 * command(t.units)) + townTrade(state, i)) * (townOrder(state, i) < 30 ? 0.6 : 1));
}
/** The share of income that sticks to the fingers of governors and tax farmers: nothing up to five towns, then three parts in a hundred for each town more. */
export const adminLoss = (towns) => Math.min(0.3, 0.03 * Math.max(0, towns - 5));
export const unitUpkeep = (u) => Math.ceil(UNITS[u.kind].upkeep * (0.4 + 0.6 * u.men / UNITS[u.kind].men));
export function ledger(state, f) {
  const mine = townsOf(state, f);
  let income = 0, upkeep = 0;
  for (const i of mine) income += townIncome(state, i);
  for (const u of unitsOfFaction(state, f)) upkeep += unitUpkeep(u);
  const admin = Math.round(income * adminLoss(mine.length));
  return { income, admin, upkeep, net: income - admin - upkeep };
}

// ---------- settlement orders ----------
export function canBuild(state, i, key) {
  const t = state.towns[i], level = t.b[key];
  if (t.siege) return 'The town is under siege';
  if (t.build) return 'Builders are busy';
  if (level >= BUILDINGS[key].max) return 'Fully built';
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
}
export const recruitable = (state, i) => unitsOf(FACTIONS[state.towns[i].owner].culture);
export function canRecruit(state, i, kind) {
  const t = state.towns[i], k = UNITS[kind];
  if (t.siege) return 'The town is under siege';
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
  const mine = townsOf(state, f), { net } = ledger(state, f);
  if (f !== REBELS) state.treasury[f] += net;
  // a season in the siege lines costs a few men to cold, fever and the garrison's arrows
  for (const t of state.towns) if (t.siege && t.siege.by === f) for (const u of t.siege.units) { u.moved = false; u.men = Math.max(1, Math.round(u.men * 0.96)); }
  for (const i of mine) {
    const t = state.towns[i], name = TOWNS[i].name;
    if (t.siege) {
      for (const u of t.units) u.moved = false;
      besieged(state, i);
      continue;
    }
    if (t.build && --t.build.left <= 0) {
      t.b[t.build.key]++;
      if (f === PLAYER) note(state, `${name}: ${BUILDINGS[t.build.key].levels[t.b[t.build.key] - 1].toLowerCase()} completed.`, 'good', i);
      t.build = null;
    }
    for (let q = t.queue.length - 1; q >= 0; q--) {
      if (--t.queue[q].left > 0) continue;
      if (t.units.length < STACK_LIMIT) {
        t.units.push(makeUnit(state, t.queue[q].kind));
        if (f === PLAYER) note(state, `${name}: ${UNITS[t.queue[q].kind].name.toLowerCase()} ready to march.`, 'good', i);
        t.queue.splice(q, 1);
      } else t.queue[q].left = 1;
    }
    for (const u of t.units) {
      u.moved = false;
      const full = UNITS[u.kind].men;
      if (u.men < full) { const add = Math.min(full - u.men, 3 + 5 * t.b.barracks); u.men += add; t.pop -= add; }
    }
    const room = TOWNS[i].income * 100 * (1.2 + 0.35 * t.b.farms);
    t.pop = Math.max(400, Math.round(t.pop + t.pop * (0.008 + 0.006 * t.b.farms - (t.tax === 2 ? 0.004 : 0)) * Math.max(0, 1 - t.pop / room)));
    t.unrest = t.unrest > 0 ? Math.max(0, t.unrest - 4) : Math.min(0, t.unrest + 6);
    unrestCheck(state, i);
  }
  if (f !== REBELS && state.treasury[f] < -150) {
    // unpaid men go home
    const held = townsOf(state, f).filter((i) => state.towns[i].units.length);
    if (held.length) { const i = pick(state, held), t = state.towns[i], plain = t.units.filter((x) => !x.gen), u = plain.length ? pick(state, plain) : t.units[0]; t.units.splice(t.units.indexOf(u), 1); if (f === PLAYER) note(state, `Unpaid, the ${UNITS[u.kind].name.toLowerCase()} at ${TOWNS[i].name} ${/s$/.test(UNITS[u.kind].name) ? 'have' : 'has'} gone home.`, 'bad', i); }
  }
  for (let b = 0; b < NF; b++) {
    if (b === f) continue;
    if (state.rel[f][b] === 'war') state.warTurns[f][b]++;
    if (state.truce[f][b] > 0) state.truce[f][b]--;
    let s = state.standing[f][b];
    s += s > 0 ? -0.5 : s < 0 ? 0.5 : 0;
    if (b !== REBELS && f !== REBELS && state.rel[f][b] !== 'war' && FACTIONS.some((_, c) => c !== REBELS && c !== f && c !== b && atWar(state, f, c) && atWar(state, b, c))) s += 1.5;
    state.standing[f][b] = clamp(s, -100, 100);
  }
  if (f !== REBELS) {
    seasonEvent(state, f);
    if (state.turn % 4 === 0) generalsYear(state, f);
  }
  if (f === PLAYER) { checkMission(state); if (!state.mission && !state.over && --state.missionWait <= 0) newMission(state); }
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
    say(`A season of hard drill at ${name}: the ${UNITS[u.kind].name.toLowerCase()} is the better for it.`, 'good');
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
  t.owner = back; t.units = [makeUnit(state, basic), makeUnit(state, basic), makeUnit(state, basic)]; t.build = null; t.queue = []; t.unrest = 0; t.tax = 1;
  state.alive[back] = true;
  note(state, `${name} rises against ${the(f)} and ${back === REBELS ? 'shuts its gates to everyone' : `declares for ${the(back)}`}.`, f === PLAYER ? 'bad' : '', i);
  afterOwnership(state);
}

// ---------- movement ----------
export function moveProblem(state, from, to, ids) {
  const a = state.towns[from], b = state.towns[to];
  if (!routeBetween(from, to)) return 'No road or sea lane leads there';
  const units = a.units.filter((u) => ids.includes(u.id));
  if (!units.length) return 'No units chosen';
  if (units.some((u) => u.moved)) return 'Some of those units have already marched this season';
  if (a.siege) return `${TOWNS[from].name} is invested. Its garrison can only sally against the siege lines`;
  if (b.owner === a.owner) return b.siege ? null : b.units.length + units.length > STACK_LIMIT ? `${TOWNS[to].name} can quarter only ${STACK_LIMIT} units` : null;
  if (state.rel[a.owner][b.owner] !== 'war') return 'peace';
  if (b.siege && b.siege.by !== a.owner) return `${the(b.siege.by, true)} already ${verb(b.siege.by, 'have')} ${TOWNS[to].name} under siege`;
  if (b.siege && b.siege.units.length + units.length > STACK_LIMIT) return `The siege lines can hold only ${STACK_LIMIT} units`;
  return null;
}
/** What marching from one town to another amounts to: 'move', 'join' (the marcher's own siege lines), 'relief' (of the marcher's own besieged town) or 'attack'. */
export function marchKind(state, from, to) {
  const a = state.towns[from], b = state.towns[to];
  if (b.owner === a.owner) return b.siege ? 'relief' : 'move';
  return b.siege && b.siege.by === a.owner ? 'join' : 'attack';
}
/** March between friendly towns, or into the marcher's own siege lines. */
export function moveUnits(state, from, to, ids) {
  const kind = marchKind(state, from, to);
  if ((kind !== 'move' && kind !== 'join') || moveProblem(state, from, to, ids)) return false;
  const a = state.towns[from], b = state.towns[to], going = a.units.filter((u) => ids.includes(u.id));
  a.units = a.units.filter((u) => !ids.includes(u.id));
  for (const u of going) { u.moved = true; (kind === 'join' ? b.siege.units : b.units).push(u); }
  return true;
}
/** Units with nowhere to stand go to a town of their own: the one named, then a neighbour, then (if `far`) any at all. Those who find no room scatter. Returns where the first went, or -1. */
function sendHome(state, f, units, near, prefer, far) {
  const ok = (i) => i >= 0 && state.towns[i].owner === f && !state.towns[i].siege;
  const places = [prefer, ...NEIGHBOURS[near].map((n) => n.to)].filter(ok);
  if (far) places.push(...townsOf(state, f).filter(ok));
  let first = -1;
  for (const u of units) {
    const i = places.find((j) => state.towns[j].units.length < STACK_LIMIT);
    if (i === undefined) continue;
    u.moved = true; state.towns[i].units.push(u);
    if (first < 0) first = i;
  }
  return first;
}

// ---------- sieges ----------
// A walled town can be starved instead of stormed. The besiegers camp outside it (town.siege.units); the garrison thins each
// season and yields when its stores run out. Until then it can sally, its friends can march to its relief, and the besiegers
// can storm walls that their rams and ladders have made less of an obstacle.
/** How many seasons a town's stores last. */
export const siegeHold = (state, i) => { const t = state.towns[i]; return 1 + 2 * t.b.walls + (t.b.farms >= 2 ? 1 : 0); };
/** How far the besiegers' works have cancelled the walls: 0 to 0.6. */
export const breachOf = (siege) => Math.min(0.6, 0.2 * siege.turns);
export function siegeProblem(state, from, to, ids) {
  const p = moveProblem(state, from, to, ids);
  if (p) return p;
  const b = state.towns[to];
  if (b.owner === state.towns[from].owner) return 'That town is your own';
  if (b.siege) return 'Siege lines are already drawn there';
  if (!b.b.walls) return 'An open town cannot be besieged. It has to be stormed';
  if (!b.units.length) return 'There is no garrison to starve out';
  return null;
}
export function laySiege(state, from, to, ids) {
  if (siegeProblem(state, from, to, ids)) return false;
  const a = state.towns[from], b = state.towns[to], going = a.units.filter((u) => ids.includes(u.id));
  a.units = a.units.filter((u) => !ids.includes(u.id));
  for (const u of going) u.moved = true;
  b.siege = { by: a.owner, from, turns: 0, units: going };
  note(state, `${the(a.owner, true)} ${verb(a.owner, 'lay')} siege to ${TOWNS[to].name}.`, b.owner === PLAYER ? 'bad' : '', to);
  return true;
}
export function liftSiege(state, to) {
  const t = state.towns[to], s = t.siege;
  if (!s) return -1;
  t.siege = null;
  note(state, `${the(s.by, true)} ${verb(s.by, 'raise')} the siege of ${TOWNS[to].name}.`, t.owner === PLAYER ? 'good' : '', to);
  return sendHome(state, s.by, s.units, to, s.from, true);
}
export const canStorm = (state, to) => !!state.towns[to].siege && state.towns[to].siege.turns >= 1;
export const canSally = (state, to) => { const t = state.towns[to]; return !!t.siege && t.units.length > 0 && !t.units.some((u) => u.moved); };
/** A besieged town at the start of its owner's season. */
function besieged(state, i) {
  const t = state.towns[i], s = t.siege, name = TOWNS[i].name, hold = siegeHold(state, i);
  s.turns++;
  const hunger = 0.05 + 0.03 * (s.turns - 1);
  for (const u of t.units) u.men = Math.max(1, Math.round(u.men * (1 - hunger)));
  t.pop = Math.max(400, Math.round(t.pop * 0.985));
  if (s.turns < hold && t.units.length) {
    const left = hold - s.turns;
    if (t.owner === PLAYER) note(state, `${name} is under siege. Its stores will last ${left === 1 ? 'one more season' : `${left} more seasons`}.`, 'bad', i);
    else if (s.by === PLAYER) note(state, `The siege of ${name} goes on. ${left === 1 ? 'One more season' : `${left} more seasons`} should starve it out.`, '', i);
    return;
  }
  // the stores are gone: the garrison lays down its arms and the besiegers walk in
  const old = t.owner, lost = generalIn(t.units);
  if (lost && old === PLAYER) note(state, `${lost.gen.name} is led out of ${name} in chains.`, 'bad', i);
  occupy(state, i, s.by, s.units, 22, 1);
  note(state, `Starved out, ${name} opens its gates to ${the(s.by)}.`, s.by === PLAYER ? 'good' : old === PLAYER ? 'bad' : '', i);
  afterOwnership(state);
}
/** Sieges end when the war does, or when there is no one left to press them. */
function settleSieges(state) {
  state.towns.forEach((t, i) => {
    const s = t.siege;
    if (!s) return;
    if (!state.alive[s.by]) t.siege = null;
    else if (!atWar(state, s.by, t.owner)) { t.siege = null; sendHome(state, s.by, s.units, i, s.from, true); }
  });
}

// ---------- battles ----------
// ctx.kind: 'assault' (a march straight at a town), 'storm' (besiegers go over the walls), 'sally' (the garrison comes out
// against the siege lines) or 'relief' (a friendly army and the garrison fall on the besiegers together).
export function prepareAttack(state, from, to, ids) {
  const a = state.towns[from], b = state.towns[to], going = a.units.filter((u) => ids.includes(u.id)), sea = routeBetween(from, to).sea;
  if (b.owner === a.owner && b.siege) return { kind: 'relief', attacker: a.owner, defender: b.siege.by, from, to, att: [...going, ...b.units], relief: going.map((u) => u.id), def: b.siege.units.slice(), walls: 0, breach: 0, sea };
  return { kind: 'assault', attacker: a.owner, defender: b.owner, from, to, att: going, def: b.units.slice(), walls: b.b.walls, breach: 0, sea };
}
export function prepareStorm(state, to) {
  const b = state.towns[to], s = b.siege;
  return { kind: 'storm', attacker: s.by, defender: b.owner, from: s.from, to, att: s.units.slice(), def: b.units.slice(), walls: b.b.walls, breach: breachOf(s), sea: false };
}
export function prepareSally(state, to) {
  const b = state.towns[to], s = b.siege;
  return { kind: 'sally', attacker: b.owner, defender: s.by, from: to, to, att: b.units.slice(), def: s.units.slice(), walls: 0, breach: 0, sea: false };
}
/** What the besiegers' own ditch and stakes are worth to them when they are attacked in their lines. */
export const CAMP_BONUS = 1.15;
/** How much the defenders' position is worth: walls for a town, less whatever the besiegers have breached; a ditch for a camp. */
export const wallFactor = (ctx) => (ctx.kind === 'sally' || ctx.kind === 'relief' ? CAMP_BONUS : 1 + (wallBonus(ctx.walls) - 1) * (1 - (ctx.breach || 0)));
export function odds(ctx) {
  const sa = stackStrength(ctx.att) * (ctx.sea ? 0.88 : 1) * (1 + 0.06 * command(ctx.att)), sd = stackStrength(ctx.def) * wallFactor(ctx) * (1 + 0.06 * command(ctx.def));
  return { sa, sd, ratio: sa / (sa + sd || 1) };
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

/** What a battle does to the generals on one side. `all` are the units that fought, `left` those that are still units. */
function generalsAfter(state, f, foe, all, left, won, worthy, fell, where) {
  const leader = generalIn(all), name = TOWNS[where].name, mine = f === PLAYER;
  for (const u of all) {
    const g = u.gen;
    if (!g) continue;
    let dead = false;
    if (!left.includes(u)) {
      // his unit is destroyed: he may cut his way out to another
      delete u.gen;
      const heir = strongest(left);
      if (heir && rand(state) < 0.5) heir.gen = g; else dead = true;
    } else if (!won && rand(state) < 0.12) dead = true;
    else if (fell && mine && u === leader && rand(state) < 0.35) dead = true;
    if (dead) {
      for (const x of left) if (x.gen === g) delete x.gen;
      delete u.gen;
      if (mine) note(state, `${g.name} ${won ? 'is dead of his wounds, in the hour of victory' : 'has fallen'} at ${name}.`, 'bad', where);
      else if (foe === PLAYER) note(state, `${g.name}, who led ${the(f)}, is dead at ${name}.`, 'good', where);
    } else if (won && worthy) {
      g.wins++;
      if (g.cmd < 5 && g.wins > g.cmd) { g.cmd++; g.wins = 0; if (mine) note(state, `${g.name} has the army's confidence: he is now a commander of ${g.cmd} stars.`, 'good', where); }
    }
  }
  // a captain makes his name
  if (won && worthy && f !== REBELS && left.length && !left.some((u) => u.gen) && generalsOf(state, f).length < generalCap(state, f) && rand(state) < 0.4) {
    const u = strongest(left);
    u.gen = makeGeneral(state, f, 1);
    if (mine) note(state, `${u.gen.name}, who led the ${UNITS[u.kind].name.toLowerCase()} at ${name}, is confirmed in a general's command.`, 'good', where);
  }
}

/** A town changes hands. Returns the plunder. */
function occupy(state, i, f, units, unrest, lootRate, sack = false) {
  const b = state.towns[i];
  b.owner = f; b.units = units; b.build = null; b.queue = []; b.tax = 1; b.unrest = unrest; b.siege = null;
  const loot = Math.round(TOWNS[i].income * lootRate);
  if (sack) {
    b.pop = Math.round(b.pop * 0.7);
    const built = Object.keys(b.b).filter((k) => b.b[k] > 0); if (built.length) b.b[pick(state, built)]--;
  }
  if (f !== REBELS) state.treasury[f] += loot;
  return loot;
}

/** Write a battle's outcome into the campaign. `sack` only matters when the attacker takes the town. */
export function applyBattle(state, ctx, outcome, { sack = false } = {}) {
  const home = state.towns[ctx.from], town = state.towns[ctx.to], name = TOWNS[ctx.to].name, won = outcome.attackerWon;
  const before = (us) => us.reduce((s, u) => s + u.men, 0), attBefore = before(ctx.att), defBefore = before(ctx.def);
  const sa = stackStrength(ctx.att), sd = stackStrength(ctx.def);
  const settle = (units, left, wonSide) => units.filter((u, i) => {
    u.men = Math.min(u.men, left[i] ?? 0); u.moved = true;
    u.xp = Math.min(3, u.xp + (wonSide ? 1 : 0.5));
    return u.men >= UNITS[u.kind].men * 0.15;
  });
  const att = settle(ctx.att, outcome.att, won), def = settle(ctx.def, outcome.def, !won);
  generalsAfter(state, ctx.attacker, ctx.defender, ctx.att, att, won, sd >= 0.4 * sa, !!outcome.playerFell, ctx.to);
  generalsAfter(state, ctx.defender, ctx.attacker, ctx.def, def, !won, sa >= 0.4 * sd, !!outcome.playerFell, ctx.to);
  const res = { kind: ctx.kind, attackerWon: won, attLost: attBefore - before(att), defLost: defBefore - before(def), captured: false, lifted: false, loot: 0, sack, retreat: -1, town: ctx.to, attacker: ctx.attacker, defender: ctx.defender };
  const tone = (good, bad) => (good === PLAYER ? 'good' : bad === PLAYER ? 'bad' : '');
  /** A besieged town whose last defenders have died in the fight has no one to shut the gates. */
  const walkIn = () => {
    const s = town.siege;
    if (!s || town.units.length || !s.units.length) return;
    const old = town.owner;
    res.loot = occupy(state, ctx.to, s.by, s.units, 30, 1.5); res.fell = true;
    note(state, `With no one left to man its walls, ${name} falls to ${the(s.by)}.`, tone(s.by, old), ctx.to);
    afterOwnership(state);
  };

  if (ctx.kind === 'sally' || ctx.kind === 'relief') {
    // the town's owner against the siege lines
    const relief = new Set(ctx.relief || []), siege = town.siege;
    home.units = home.units.filter((u) => !relief.has(u.id));
    town.units = att.filter((u) => !relief.has(u.id));
    const helpers = att.filter((u) => relief.has(u.id));
    if (won || !def.length) {
      town.siege = null; res.lifted = true;
      res.retreat = sendHome(state, ctx.defender, def, ctx.to, siege.from, false);
      for (const u of helpers) (town.units.length < STACK_LIMIT ? town : home).units.push(u);
      town.unrest = Math.max(0, town.unrest - 6);
      note(state, `The siege of ${name} is broken${ctx.kind === 'relief' ? ` by a relieving army from ${TOWNS[ctx.from].name}` : ' by a sally of the garrison'}.`, tone(ctx.attacker, ctx.defender), ctx.to);
    } else {
      siege.units = def; home.units.push(...helpers);
      for (const u of def) u.moved = false;
      walkIn();
    }
    return res;
  }

  if (ctx.kind === 'storm') {
    if (!won) {
      town.units = def; for (const u of def) u.moved = false;
      town.siege.units = att;
      if (!att.length) { town.siege = null; res.lifted = true; note(state, `The storming of ${name} fails, and the siege with it.`, tone(ctx.defender, ctx.attacker), ctx.to); }
      walkIn();
      return res;
    }
    town.siege = null;
  } else {
    const ids = new Set(ctx.att.map((u) => u.id));
    home.units = home.units.filter((u) => !ids.has(u.id));
    if (!won) { home.units.push(...att); town.units = def; for (const u of def) u.moved = false; return res; }
  }
  // beaten defenders fall back on a friendly town if one is in reach
  const refuge = NEIGHBOURS[ctx.to].map((n) => n.to).filter((i) => state.towns[i].owner === ctx.defender && i !== ctx.to && !state.towns[i].siege).sort((p, q) => state.towns[p].units.length - state.towns[q].units.length)[0];
  if (refuge !== undefined) { const r = state.towns[refuge]; for (const u of def) if (r.units.length < STACK_LIMIT) r.units.push(u); res.retreat = refuge; }
  res.loot = occupy(state, ctx.to, ctx.attacker, att, sack ? 46 : 30, sack ? 4.5 : 1.5, sack);
  res.captured = true;
  note(state, `${the(ctx.attacker, true)} ${verb(ctx.attacker, sack ? 'sack' : 'take')} ${name}${ctx.defender === REBELS ? '' : sack ? `, a town of ${the(ctx.defender)}` : ` from ${the(ctx.defender)}`}.`, tone(ctx.attacker, ctx.defender), ctx.to);
  afterOwnership(state);
  return res;
}

function afterOwnership(state) {
  for (let f = 0; f < NF; f++) {
    const n = townsOf(state, f).length;
    if (state.alive[f] && n === 0) { state.alive[f] = false; if (f !== REBELS) note(state, `${the(f, true)} ${verb(f, 'have')} lost ${FACTIONS[f].plural ? 'their' : 'its'} last town${f === PLAYER ? '.' : ` and ${verb(f, 'are')} finished as a power.`}`, f === PLAYER ? 'bad' : ''); }
  }
  const mine = townsOf(state, PLAYER).length;
  if (!state.over && mine === 0) state.over = 'lost';
  if (!state.over && mine >= WIN_TOWNS) state.over = 'won';
  settleSieges(state);
}

// ---------- diplomacy ----------
export function declareWar(state, a, b, { chain = true } = {}) {
  if (state.rel[a][b] === 'war') return;
  const wasAlly = state.rel[a][b] === 'ally', hadTruce = state.truce[a][b] > 0;
  state.rel[a][b] = state.rel[b][a] = 'war'; state.warTurns[a][b] = state.warTurns[b][a] = 0; state.truce[a][b] = state.truce[b][a] = 0;
  state.standing[a][b] = Math.min(state.standing[a][b], 0) - 30; state.standing[b][a] = Math.min(state.standing[b][a], 0) - 40;
  if (wasAlly || hadTruce) for (let c = 0; c < NF; c++) if (c !== a) state.standing[c][a] -= wasAlly ? 20 : 10; // oath-breakers are remembered
  note(state, `${the(a, true)} ${verb(a, 'declare')} war on ${the(b)}${wasAlly ? ', breaking their alliance' : ''}.`, a === PLAYER || b === PLAYER ? 'bad' : '');
  if (chain) for (let c = 0; c < REBELS; c++) if (c !== a && c !== b && state.alive[c] && state.rel[b][c] === 'ally' && state.rel[c][a] !== 'war' && (c === PLAYER ? false : rand(state) < 0.65)) declareWar(state, c, a, { chain: false });
}
/** How willing power b is to make peace with a (above 0 = yes). */
export function peaceScore(state, a, b) {
  const sa = factionStrength(state, a) + 40 * townsOf(state, a).length, sb = factionStrength(state, b) + 40 * townsOf(state, b).length;
  const others = FACTIONS.filter((_, c) => c !== a && c !== REBELS && atWar(state, b, c)).length;
  const leader = leadingPower(state), fear = leader >= 0 && leader !== a && leader !== b ? 25 : leader === a ? -15 : 0;
  return state.standing[b][a] * 0.4 + state.warTurns[b][a] * 3 + (sa / (sb || 1) - 1) * 35 + others * 12 - 22 + fear;
}
/** A power that holds nine towns or more frightens the rest into settling their own quarrels. */
export function leadingPower(state) {
  let best = -1, n = 8;
  for (let f = 0; f < REBELS; f++) { const c = townsOf(state, f).length; if (c > n) { n = c; best = f; } }
  return best;
}
export function makePeace(state, a, b) {
  state.rel[a][b] = state.rel[b][a] = 'peace'; state.truce[a][b] = state.truce[b][a] = 8;
  state.standing[a][b] = Math.max(state.standing[a][b], -10) + 8; state.standing[b][a] = Math.max(state.standing[b][a], -10) + 8;
  note(state, `${the(a, true)} and ${the(b)} make peace.`, a === PLAYER || b === PLAYER ? 'good' : '');
  settleSieges(state);
}
export function allianceScore(state, a, b) {
  const common = FACTIONS.some((_, c) => c !== REBELS && c !== a && c !== b && state.alive[c] && atWar(state, a, c) && atWar(state, b, c));
  return state.standing[b][a] + (common ? 15 : 0) - 30;
}
export function makeAlliance(state, a, b) {
  state.rel[a][b] = state.rel[b][a] = 'ally'; state.standing[a][b] += 10; state.standing[b][a] += 10;
  note(state, `${the(a, true)} and ${the(b)} swear an alliance.`, a === PLAYER || b === PLAYER ? 'good' : '');
}
export const GIFT = 150;
export function gift(state, a, b) {
  if (state.treasury[a] < GIFT) return false;
  state.treasury[a] -= GIFT; state.treasury[b] += GIFT;
  state.standing[b][a] = Math.min(70, state.standing[b][a] + 12);
  return true;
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
export function missionDone(state, m = state.mission) {
  if (!m) return false;
  if (m.kind === 'take') return state.towns[m.town].owner === PLAYER;
  if (m.kind === 'build') return state.towns[m.town].owner === PLAYER && state.towns[m.town].b[m.key] >= m.level;
  return unitsOfFaction(state, PLAYER).length >= m.n;
}
/** Pay out or close the Senate's instruction if it has been met or has lapsed. Returns 'done', 'failed' or null. */
export function checkMission(state) {
  const m = state.mission;
  if (!m || state.over === 'lost') return null;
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
  const hostile = [...near].filter((i) => atWar(state, PLAYER, state.towns[i].owner)), pool = hostile.length ? hostile : state.turn > 8 ? [...near] : [];
  if (pool.length) {
    const town = pick(state, pool), t = state.towns[town];
    const take = { kind: 'take', town, due: state.turn + 10 + 2 * t.b.walls, reward: round(220 + TOWNS[town].income * 2 + stackStrength(t.units) * 0.8) };
    opts.push(take, take);
  }
  const works = [];
  for (const i of mine) for (const key of ['walls', 'temple', 'market', 'farms']) {
    const t = state.towns[i], level = t.b[key];
    if (level < BUILDINGS[key].max && !(t.build && t.build.key === key)) works.push({ kind: 'build', town: i, key, level: level + 1, due: state.turn + 6 + buildTurns(key, level), reward: round(buildCost(key, level) * 0.9) + 60 });
  }
  if (works.length) opts.push(pick(state, works));
  opts.push({ kind: 'muster', n: unitsOfFaction(state, PLAYER).length + 3, due: state.turn + 8, reward: 260 });
  state.mission = pick(state, opts);
  note(state, `The Senate instructs you: ${missionText(state).replace(/^./, (c) => c.toLowerCase())} by ${dateOf(state.mission.due)}.`, '', state.mission.town ?? -1);
}

export { ROUTES };
