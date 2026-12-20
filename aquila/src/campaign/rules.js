// Campaign rules: everything that changes the campaign state. No DOM here, so the whole
// campaign can be played headless (see tools/campaign-test.mjs).
import { the, verb, TOWNS, ROUTES, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, STACK_LIMIT, WIN_TOWNS, PLAYER, REBELS, SEASONS, START_YEAR, unitsOf, buildCost, buildTurns, routeBetween } from './data.js';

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

export function newCampaign(seed = 1) {
  const state = { v: 1, turn: 0, seed: seed | 0, nextId: 1, treasury: [800, 420, 520, 480, 400, 0], alive: FACTIONS.map(() => true), over: null, log: [], rel: [], standing: [], warTurns: [], truce: [], towns: [] };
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
    const town = { owner: t.owner, origin: t.owner, tax: 1, unrest: 0, pop: t.income * 100, b: { farms: t.income > 100 ? 1 : 0, market: capital || t.income > 90 ? 1 : 0, barracks: capital ? 1 : 0, walls: capital ? 2 : t.strength > 35 ? 1 : 0, temple: 0 }, build: null, queue: [], units: [] };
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
  note(state, 'The Senate gives you the legions. The Celts are already over the Po.', '');
  return state;
}

export function note(state, text, tone = '', town = -1) { state.log.push({ turn: state.turn, text, tone, town }); if (state.log.length > 80) state.log.shift(); }
export const dateOf = (turn) => { const y = START_YEAR + Math.floor(turn / 4); return `${SEASONS[turn % 4]}, ${Math.abs(y)} ${y < 0 ? 'BC' : 'AD'}`; };
export const townsOf = (state, f) => state.towns.map((t, i) => (t.owner === f ? i : -1)).filter((i) => i >= 0);
export const atWar = (state, a, b) => a !== b && state.rel[a][b] === 'war';

// ---------- strength ----------
export const unitStrength = (u) => u.men * UNITS[u.kind].power * (1 + 0.12 * u.xp);
export const stackStrength = (units) => units.reduce((s, u) => s + unitStrength(u), 0);
export const factionStrength = (state, f) => townsOf(state, f).reduce((s, i) => s + stackStrength(state.towns[i].units), 0);
export const wallBonus = (walls) => 1.12 + 0.22 * walls;

// ---------- economy ----------
export function townOrder(state, i) {
  const t = state.towns[i], cap = FACTIONS[t.owner].capital === i;
  return clamp(Math.round(62 + 10 * t.b.temple + 4 * t.b.walls + Math.min(24, 5 * t.units.length) + TAXES[t.tax].order - t.unrest + (cap ? 8 : 0) - (t.owner !== t.origin ? 6 : 0)), 0, 100);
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
  return Math.round((tax + townTrade(state, i)) * (townOrder(state, i) < 30 ? 0.6 : 1));
}
export const unitUpkeep = (u) => Math.ceil(UNITS[u.kind].upkeep * (0.4 + 0.6 * u.men / UNITS[u.kind].men));
export function ledger(state, f) {
  let income = 0, upkeep = 0;
  for (const i of townsOf(state, f)) { income += townIncome(state, i); for (const u of state.towns[i].units) upkeep += unitUpkeep(u); }
  return { income, upkeep, net: income - upkeep };
}

// ---------- settlement orders ----------
export function canBuild(state, i, key) {
  const t = state.towns[i], level = t.b[key];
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

// ---------- start of a power's turn ----------
export function beginTurn(state, f) {
  if (!state.alive[f]) return;
  const mine = townsOf(state, f), { net } = ledger(state, f);
  if (f !== REBELS) state.treasury[f] += net;
  for (const i of mine) {
    const t = state.towns[i], name = TOWNS[i].name;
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
    t.unrest = Math.max(0, t.unrest - 4);
    unrestCheck(state, i);
  }
  if (f !== REBELS && state.treasury[f] < -150) {
    // unpaid men go home
    const held = townsOf(state, f).filter((i) => state.towns[i].units.length);
    if (held.length) { const i = pick(state, held), t = state.towns[i], u = t.units.splice(Math.floor(rand(state) * t.units.length), 1)[0]; if (f === PLAYER) note(state, `Unpaid, the ${UNITS[u.kind].name.toLowerCase()} at ${TOWNS[i].name} has gone home.`, 'bad', i); }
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
}

function unrestCheck(state, i) {
  const t = state.towns[i], order = townOrder(state, i), f = t.owner, name = TOWNS[i].name;
  if (f === REBELS || order >= 30 || rand(state) > (30 - order) * 0.03) return;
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
  if (b.owner === a.owner) return b.units.length + units.length > STACK_LIMIT ? `${TOWNS[to].name} can quarter only ${STACK_LIMIT} units` : null;
  if (state.rel[a.owner][b.owner] !== 'war') return 'peace';
  return null;
}
export function moveUnits(state, from, to, ids) {
  if (moveProblem(state, from, to, ids)) return false;
  const a = state.towns[from], b = state.towns[to], going = a.units.filter((u) => ids.includes(u.id));
  a.units = a.units.filter((u) => !ids.includes(u.id));
  for (const u of going) { u.moved = true; b.units.push(u); }
  return true;
}

// ---------- battles ----------
export function prepareAttack(state, from, to, ids) {
  const a = state.towns[from], b = state.towns[to];
  return { attacker: a.owner, defender: b.owner, from, to, att: a.units.filter((u) => ids.includes(u.id)), def: b.units.slice(), walls: b.b.walls, sea: routeBetween(from, to).sea };
}
export function odds(ctx) {
  const sa = stackStrength(ctx.att) * (ctx.sea ? 0.88 : 1), sd = stackStrength(ctx.def) * wallBonus(ctx.walls);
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

/** Write a battle's outcome into the campaign. `sack` only matters when the attacker takes the town. */
export function applyBattle(state, ctx, outcome, { sack = false } = {}) {
  const a = state.towns[ctx.from], b = state.towns[ctx.to], name = TOWNS[ctx.to].name;
  const before = (us) => us.reduce((s, u) => s + u.men, 0), attBefore = before(ctx.att), defBefore = before(ctx.def);
  const settle = (units, left, won) => units.filter((u, i) => {
    u.men = Math.min(u.men, left[i] ?? 0); u.moved = true;
    u.xp = Math.min(3, u.xp + (won ? 1 : 0.5));
    return u.men >= UNITS[u.kind].men * 0.15;
  });
  const att = settle(ctx.att, outcome.att, outcome.attackerWon), def = settle(ctx.def, outcome.def, !outcome.attackerWon);
  const ids = new Set(ctx.att.map((u) => u.id));
  a.units = a.units.filter((u) => !ids.has(u.id));
  const res = { attackerWon: outcome.attackerWon, attLost: attBefore - before(att), defLost: defBefore - before(def), captured: false, loot: 0, sack, retreat: -1, town: ctx.to, attacker: ctx.attacker, defender: ctx.defender };
  if (!outcome.attackerWon) {
    a.units.push(...att); b.units = def;
    for (const u of def) u.moved = false;
    return res;
  }
  // beaten defenders fall back on a friendly town if one is in reach
  const refuge = NEIGHBOURS[ctx.to].map((n) => n.to).filter((i) => state.towns[i].owner === ctx.defender && i !== ctx.to).sort((p, q) => state.towns[p].units.length - state.towns[q].units.length)[0];
  if (refuge !== undefined) { const r = state.towns[refuge]; for (const u of def) if (r.units.length < STACK_LIMIT) r.units.push(u); res.retreat = refuge; }
  b.owner = ctx.attacker; b.units = att; b.build = null; b.queue = []; b.tax = 1;
  b.unrest = sack ? 46 : 30;
  res.loot = Math.round(TOWNS[ctx.to].income * (sack ? 4.5 : 1.5));
  if (sack) {
    b.pop = Math.round(b.pop * 0.7);
    const built = Object.keys(b.b).filter((k) => b.b[k] > 0); if (built.length) b.b[pick(state, built)]--;
  }
  if (ctx.attacker !== REBELS) state.treasury[ctx.attacker] += res.loot;
  res.captured = true;
  note(state, `${the(ctx.attacker, true)} ${verb(ctx.attacker, sack ? 'sack' : 'take')} ${name}${ctx.defender === REBELS ? '' : sack ? `, a town of ${the(ctx.defender)}` : ` from ${the(ctx.defender)}`}.`, ctx.attacker === PLAYER ? 'good' : ctx.defender === PLAYER ? 'bad' : '', ctx.to);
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

export { ROUTES };
