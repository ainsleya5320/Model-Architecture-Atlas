// The other powers' turns, and the round that runs after the player ends theirs.
import { nextAffair } from './affairs.js';
import { tempted } from '../career/raiders.js';
import { NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, STACK_LIMIT, PLAYER, REBELS, mostOf, unitsOf, roleOf, buildCost, isTown, nodeName } from './data.js';
import * as R from './rules.js';
import * as T from './treaty.js';
import { military, plansOf, danger, weakSpot, marchFor } from './strategy.js';

const NONE = { move: async () => {}, battle: null, capture: null, proposal: null, call: null };

/** Fight one prepared battle from start to finish. hooks.battle lets the player fight or settle it; returns null if called off. */
export async function engage(state, ctx, hooks = NONE) {
  const players = ctx.attacker === PLAYER || ctx.defender === PLAYER;
  // a town with nobody in it is simply walked into
  const walkover = !ctx.def.length;
  const outcome = walkover ? { attackerWon: true, att: ctx.att.map((u) => u.men), def: [] } : players && hooks.battle ? await hooks.battle(ctx) : R.autoResolve(state, ctx);
  if (!outcome) return null;
  let sack = false;
  if (outcome.attackerWon && (ctx.kind === 'assault' || ctx.kind === 'storm') && !(ctx.attMain !== undefined && ctx.attMain !== ctx.attacker)) sack = ctx.attacker === PLAYER && hooks.capture ? (await hooks.capture(ctx, outcome)) === 'sack' : ctx.attacker !== PLAYER && R.rand(state) < 0.2;
  const res = R.applyBattle(state, ctx, outcome, { sack });
  res.walkover = walkover;
  if (players && hooks.report) await hooks.report(ctx, res);
  return res;
}

/**
 * March units to a place they can reach this season, and do what arriving there means: stand, enter a town, fight the army
 * that holds it, relieve or take or assault a town, or sit down to besiege it.
 * src = { town } (its garrison) or { army: id }; ids = which units (all of an army's if left out).
 * how.open = 'invest' to besiege an open town instead of assaulting it at once.
 * Returns { res, army } (the battle's result if there was one; the army, if it is still in the field), or null if it cannot be done.
 */
export async function march(state, src, ids, dest, hooks = NONE, how = {}) {
  const host = src.town !== undefined ? state.towns[src.town] : R.armyById(state, src.army);
  if (!host) return null;
  const start = src.town !== undefined ? src.town : host.at, f = src.town !== undefined ? host.owner : host.f;
  const body = host.units.filter((u) => !ids || ids.includes(u.id));
  if (!body.length) return null;
  const way = R.reach(state, f, start, R.marchesLeft(body), body.length).get(dest);
  if (!way || way.kind === 'peace') return null;
  let army = R.detach(state, src, body.map((u) => u.id));
  if (!army) return null;
  const id = army.id, count = army.units.length, stands = !!R.STAND[way.kind];
  const sits = way.kind === 'invest' || (way.kind === 'assault' && how.open === 'invest');
  const walk = stands || sits ? way.path : way.path.slice(0, -1);
  if (walk.length && hooks.move) await hooks.move({ faction: f, path: [start, ...walk], attack: sits, count });
  walk.forEach((n, k) => { if (army) army = R.moveArmy(state, army, n, k === walk.length - 1 && (stands || sits)); });
  if (stands || sits) return { res: null, army: R.armyById(state, id) || null };
  // the last stage is a fight
  const kind = R.entering(state, f, dest);
  const ctx = kind === 'field' ? R.prepareField(state, army, R.hostileAt(state, f, dest)) : kind === 'relief' ? R.prepareRelief(state, army, dest) : kind === 'take' || kind === 'assault' ? R.prepareAssault(state, army, dest) : null;
  let res = null;
  if (ctx) {
    if (ctx.sea) R.crossing(state, army);
    if (hooks.move) await hooks.move({ faction: f, path: [army.at, dest], attack: true, count });
    res = await engage(state, ctx, hooks);
  }
  // an army that did not get in goes back where it came from: inside its own walls, or beside the men it left
  const still = R.armyById(state, id);
  if (still && still.at !== dest) R.putBack(state, still);
  return { res, army: R.armyById(state, id) || null };
}
/**
 * Give an army a destination however far off. It marches as much of the way as it can this season and keeps the rest as
 * its standing order (army.goal). src, ids as for march(). Returns { army, seasons, arrived } or null if there is no way.
 */
export async function marchToward(state, src, ids, goal, hooks = NONE) {
  const host = src.town !== undefined ? state.towns[src.town] : R.armyById(state, src.army);
  if (!host) return null;
  const f = src.town !== undefined ? host.owner : host.f, at = src.town !== undefined ? src.town : host.at;
  const body = host.units.filter((u) => !ids || ids.includes(u.id));
  const plan = R.marchPlan(state, f, body, at, goal);
  if (!plan) return null;
  const seasons = plan.seasons;
  const army = R.detach(state, src, body.map((u) => u.id));
  if (!army) return null;
  army.goal = goal;
  const now = await continueMarch(state, army, hooks);
  return { army: now, seasons, arrived: !now || now.goal === undefined };
}
/** March an army on towards its goal as far as this season's marches take it. Returns the army it now is (null if it went inside a town). */
export async function continueMarch(state, army, hooks = NONE) {
  const step = R.nextHalt(state, army), goal = army.goal;
  if (!step) return army;
  if (step.blocked || step.arrived) { delete army.goal; if (step.blocked && army.f === PLAYER) R.note(state, `The way to ${nodeName(goal)} is closed. Your army halts ${isTown(army.at) ? 'before ' + nodeName(army.at) : 'on ' + nodeName(army.at)}.`, 'bad', isTown(army.at) ? army.at : -1); return R.putBack(state, army); }
  if (step.to !== goal) army.through = true;
  const out = await march(state, { army: army.id }, null, step.to, hooks);
  delete army.through;
  const now = out?.army || null;
  if (now) { delete now.through; if (step.arrives) delete now.goal; else now.goal = goal; }
  if (step.arrives && army.f === PLAYER && step.to !== goal) R.note(state, `Your army has come up to ${nodeName(goal)}, and waits for the order to go in.`, '', isTown(goal) ? goal : -1);
  return now;
}
/** At the start of the player's season: every army of theirs with a standing order marches on. */
export async function continueMarches(state, f, hooks = NONE) {
  for (const a of state.armies.filter((x) => x.f === f && x.goal !== undefined)) {
    if (!R.armyById(state, a.id)) continue;
    const town = isTown(a.at) ? state.towns[a.at] : null;
    if (town && town.siege && town.siege.by === f) { delete a.goal; continue; } // (an army in siege lines stays in them)
    await continueMarch(state, a, hooks);
  }
}
/** Fall on an enemy army standing in the same place (two armies can share a road until war is declared). */
export const attackHere = (state, army, hooks = NONE) => { const foe = R.hostileAt(state, army.f, army.at); return foe ? engage(state, R.prepareField(state, army, foe), hooks) : null; };

export const hostileTo = (state, f, i) => R.atWar(state, f, state.towns[i].owner);
export const isFront = (state, f, i) => NEIGHBOURS[i].some((n) => hostileTo(state, f, n.to) && state.towns[n.to].owner !== REBELS) || NEIGHBOURS[i].some((n) => state.towns[n.to].owner === REBELS);
export const isBorder = (state, f, i) => NEIGHBOURS[i].some((n) => state.towns[n.to].owner !== f);

/** How many units of elephants a power has, on the march, in its towns and in training. */
const herds = (state, f) => R.unitsOfFaction(state, f).filter((u) => roleOf(u.kind) === 'beasts').length + state.towns.reduce((n, t) => n + (t.owner === f ? t.queue.filter((q) => roleOf(q.kind) === 'beasts').length : 0), 0);
function economy(state, f) {
  const mine = R.townsOf(state, f), capital = FACTIONS[f].capital;
  for (const i of mine) {
    const t = state.towns[i], order = R.townOrder(state, i);
    t.tax = order < 38 ? 0 : 1;
    if (order < 42 && !R.canHoldGames(state, i) && state.treasury[f] > 300 + R.gamesCost(state, i)) R.holdGames(state, i);
    if (t.build || t.siege) continue;
    const front = isFront(state, f, i);
    const wants = [];
    if (order < 45 && t.b.temple < 2) wants.push('temple');
    if ((front || i === capital) && t.b.barracks < 1) wants.push('barracks');
    if (t.b.market < 1) wants.push('market');
    if (front && t.b.walls < 1) wants.push('walls');
    if (t.b.farms < 2) wants.push('farms');
    if (t.b.market < 3) wants.push('market');
    if (i === capital && t.b.barracks < 2) wants.push('barracks');
    if (t.b.walls < 2 && front) wants.push('walls');
    if (t.b.farms < 3) wants.push('farms');
    const key = wants.find((k) => t.b[k] < mostOf(i, k));
    if (key && state.treasury[f] - buildCost(key, t.b[key]) > 120) R.startBuild(state, i, key);
  }
  // raise troops where the fighting is, and where an army is gathering
  const kinds = unitsOf(FACTIONS[f].culture).sort((a, b) => UNITS[b].power * UNITS[b].men - UNITS[a].power * UNITS[a].men);
  let { net } = R.ledger(state, f);
  // (what lies idle in a full treasury is better spent on men than lost to the clerks)
  const spare = Math.max(0, state.treasury[f] - R.HOARD.over), floor = -5 - spare / 25;
  const musters = new Set(plansOf(state, f).map((p) => p.muster)), lack = new Map(mine.map((i) => [i, danger(state, f, i) - R.stackStrength(state.towns[i].units) + (musters.has(i) ? 120 : 0)]));
  for (const i of mine.slice().sort((a, b) => lack.get(b) - lack.get(a))) {
    const t = state.towns[i], want = isFront(state, f, i) || musters.has(i) ? 8 : isBorder(state, f, i) ? (spare > 800 ? 6 : 4) : 2;
    if (t.siege) continue;
    // mostly foot, with about one unit in five of bowmen and one in five of horse
    const have = (role) => t.units.filter((u) => roleOf(u.kind) === role).length + t.queue.filter((q) => roleOf(q.kind) === role).length, all = t.units.length + t.queue.length;
    const role = all >= 2 && have('horse') < all / 5 ? 'horse' : all >= 2 && have('bows') < all / 5 ? 'bows' : 'foot';
    const ok = (k) => !R.canRecruit(state, i, k) && net - UNITS[k].upkeep > floor;
    // elephants, for a power that has them and money to spare: never two units to a town, and few in all
    if (all >= 2 && all < 7 && !have('beasts') && state.treasury[f] > 640 && herds(state, f) < 1 + mine.length / 9) {
      const grand = kinds.find((k) => roleOf(k) === 'beasts' && ok(k)); if (grand && R.rand(state) < 0.4) { R.recruit(state, i, grand); net -= UNITS[grand].upkeep; continue; }
    }
    if (all >= want) {
      // a full garrison and a full treasury: the poorest foot are sent back to the plough to make room for better
      const poor = t.units.filter((u) => !u.gen && u.xp < 2 && roleOf(u.kind) === 'foot' && UNITS[u.kind].barracks === 0).sort((a, b) => R.unitStrength(a) - R.unitStrength(b))[0];
      const better = kinds.find((k) => roleOf(k) === 'foot' && UNITS[k].barracks > 0 && t.b.barracks >= UNITS[k].barracks);
      if (want < 8 || !poor || !better || t.queue.length || state.treasury[f] < 500 + UNITS[better].cost || net < UNITS[better].upkeep || lack.get(i) > 0) continue;
      R.disband(state, i, poor.id);
      if (R.recruit(state, i, better)) net -= UNITS[better].upkeep - UNITS[poor.kind].upkeep;
      continue;
    }
    const kind = kinds.find((k) => roleOf(k) === role && ok(k)) || kinds.find((k) => roleOf(k) === 'foot' && ok(k) && (UNITS[k].barracks === 0 || R.rand(state) < 0.7));
    if (kind && state.treasury[f] - UNITS[kind].cost > 40) { R.recruit(state, i, kind); net -= UNITS[kind].upkeep; }
  }
  // soldiers for hire, where a town is in danger or an army is gathering, for a power that can pay them for some years
  for (const c of (state.companies || []).slice()) {
    if (state.towns[c.at].owner !== f || !(lack.get(c.at) > 0 || isFront(state, f, c.at) || spare > 500) || R.canHire(state, c.at, c)) continue;
    const wages = Math.ceil(UNITS[c.kind].upkeep * R.HIRE.upkeep), left = state.treasury[f] - R.hireCost(c);
    if (left > 250 && (net - wages > 0 || left > 1200)) { R.hire(state, c.at, c.id); net -= wages; }
  }
}

// ---------- diplomacy ----------
/** Send an offer: the player is asked, any other power answers for itself. Returns whether it was signed. */
async function send(state, o, hooks, why) {
  if (!o) return false;
  if (o.b === PLAYER) {
    if (!hooks.proposal) return false;
    (state.envoys ??= {})[o.a] = state.turn;
    const said = await hooks.proposal({ offer: o, why });
    if (said === 'dealt') return true; // (they came to other terms at the table, and have signed them)
    if (!said) {
      // refused: they do not come back with the same thing for a good while, and longer each time
      const no = ((state.refused ??= {})[`${o.a}:${why}`] ??= { n: 0 }); no.n++; no.turn = state.turn;
      return false;
    }
    delete state.refused?.[`${o.a}:${why}`];
  } else if (!T.accepts(state, o)) return false;
  T.strike(state, T.tidyOffer(state, o));
  return true;
}
/** Would a power's envoys go to the player on this errand now? Not twice in a year, and not soon after being turned away. */
function welcome(state, f, why) {
  const no = state.refused?.[`${f}:${why}`];
  return state.turn - (state.envoys?.[f] ?? -99) >= 4 && !(no && state.turn - no.turn < 6 * 2 ** Math.min(3, no.n));
}
async function diplomacy(state, f, hooks) {
  const others = FACTIONS.map((_, i) => i).filter((b) => b !== f && b !== REBELS && state.alive[b]);
  const mine = R.townsOf(state, f), strength = R.factionStrength(state, f);
  const wars = others.filter((b) => R.atWar(state, f, b)), chance = (p) => R.rand(state) < p;
  // tire of long or losing wars, and settle for what can be got or must be paid
  for (const b of wars) {
    const p = R.peaceScore(state, b, f), weary = state.warTurns[f][b] > 7 && chance(0.12), losing = p > 25 && chance(0.3), ahead = p < 0 && R.peaceScore(state, f, b) > 30 && state.warTurns[f][b] > 5 && chance(0.12);
    if ((weary || losing || ahead) && R.atWar(state, f, b) && (b !== PLAYER || welcome(state, f, 'peace'))) await send(state, T.peaceTerms(state, f, b), hooks, 'peace');
  }
  const free = !others.some((b) => R.atWar(state, f, b));
  // pick a fight with a weak neighbour when there is no war on
  if (free && state.turn > 3) {
    const reach = new Set();
    for (const i of mine) for (const n of NEIGHBOURS[i]) { const o = state.towns[n.to].owner; if (o !== f && o !== REBELS) reach.add(o); }
    let best = -1, bestScore = 0; const level = state.level ?? 1;
    for (const b of reach) {
      if (state.rel[f][b] === 'ally' || state.truce[f][b] > 0) continue;
      // the player is given time to find their feet, and is not set upon by everyone at once
      if (b === PLAYER && (state.turn < [20, 12, 8][level] || FACTIONS.filter((_, c) => c !== REBELS && state.alive[c] && R.atWar(state, PLAYER, c)).length >= (state.turn < [48, 28, 20][level] ? 1 : 2))) continue;
      const theirs = R.factionStrength(state, b), big = R.realm(state, b), friends = others.filter((c) => c !== b && state.rel[b][c] === 'ally');
      const score = strength / (theirs + 1) + big * 0.04 + (R.leadingPower(state) === b ? 0.5 : 0) - state.standing[f][b] * 0.012 + (FACTIONS.some((_, c) => c !== f && c !== REBELS && R.atWar(state, b, c)) ? 0.25 : 0)
        - (friends.length ? 0.2 : 0) - (R.treatyOf(state, 'trade', f, b) ? 0.15 : 0);
      // ...and only where its own men, gathered, could take something
      const start = weakSpot(state, f, b);
      if (score > 1.05 && start > 1 && score + 0.3 * Math.min(2, start) > bestScore) { best = b; bestScore = score + 0.3 * Math.min(2, start); }
    }
    // (being told no when it asked for tribute makes up a power's mind for it)
    const spurned = best === PLAYER && state.turn - (state.refused?.[`${f}:tribute`]?.turn ?? -99) < 5;
    if (best >= 0 && chance(best === PLAYER ? (spurned ? 0.3 : [0.05, 0.08, 0.12][level]) : 0.16)) { R.declareWar(state, f, best); await gather(state, f, best, hooks); }
  } else if (chance(0.12)) for (const b of wars) if (R.atWar(state, f, b)) await gather(state, f, b, hooks);
  for (const b of others) {
    if (state.rel[f][b] === 'war' || !state.alive[b]) continue;
    const ally = state.rel[f][b] === 'ally', knock = (why) => b !== PLAYER || welcome(state, f, why);
    // an alliance gone sour is ended before it is broken
    if (ally) {
      if (state.standing[f][b] < -12 && chance(0.2)) { R.endAlliance(state, f, b); continue; }
      // friends in the same war agree on where the other should march; one with a town under siege asks for help at once
      const urgent = mine.some((i) => state.towns[i].siege && R.worthMarching(state, b, f, i));
      if (chance(urgent ? 0.6 : 0.1) && !(state.treaties || []).some((x) => x.kind === 'march' && x.a === b && x.b === f) && knock('march')) {
        const i = marchFor(state, b, f);
        if (i >= 0) await send(state, b === PLAYER ? { a: f, b, both: [], give: gladly(state, f, urgent), ask: [{ kind: 'march', i }] } : T.bargain(state, f, b, [], { ask: [{ kind: 'march', i }], spare: 0.3 }), hooks, 'march');
      }
      continue;
    }
    // a town cut off from the rest, or one it lost long ago, can be bought and sold
    if (b !== PLAYER && chance(0.1) && state.standing[f][b] > -10) { const o = T.townDeal(state, f, b); if (o && await send(state, o, hooks, 'town')) continue; }
    if (chance(0.08) && state.standing[f][b] > 25 && knock('alliance') && await send(state, T.bargain(state, f, b, ['alliance'], { spare: 0 }), hooks, 'alliance')) continue;
    if (chance(0.05) && state.standing[f][b] > -8 && !R.openMarkets(state, f, b) && mine.some((i) => NEIGHBOURS[i].some((n) => state.towns[n.to].owner === b)) && knock('trade')) { await send(state, T.bargain(state, f, b, ['trade'], { spare: 0 }), hooks, 'trade'); continue; }
    // the weaker party asks a dangerous neighbour to swear to the peace, and will pay a little for it
    const force = R.factionStrength(state, b) / (strength + 1), near = mine.some((i) => NEIGHBOURS[i].some((n) => state.towns[n.to].owner === b));
    if (chance(0.06) && near && force > 1.15 && state.truce[f][b] < 2 && knock('pact')) { await send(state, T.bargain(state, f, b, ['pact'], { spare: 0.25 }), hooks, 'pact'); continue; }
    // and the stronger, with no war on and no love lost, asks to be paid for keeping it
    if (b === PLAYER && state.turn > 14 && free && near && force < 0.7 && state.standing[f][b] < 5 && state.truce[f][b] < 1 && chance(0.05) && !(state.treaties || []).some((x) => x.kind === 'tribute' && x.a === b) && knock('tribute')) {
      const n = Math.max(10, Math.round(R.ledger(state, b).income * 0.12 / 10) * 10);
      if (!(await send(state, { a: f, b, both: ['pact'], give: [], ask: [{ kind: 'tribute', n }] }, hooks, 'tribute'))) R.shift(state, f, b, -8, 'You refused us tribute');
    }
  }
}
/** What a power would put down to have the player march for it. */
const gladly = (state, f, urgent) => { const n = Math.floor(Math.min(urgent ? 300 : 150, state.treasury[f] * 0.3) / 10) * 10; return n >= 30 ? [{ kind: 'gold', n }] : []; };
/** Call on friends to join a war: allies first, then anyone who might be talked or paid into it. */
async function gather(state, f, foe, hooks) {
  for (let c = 0; c < REBELS; c++) {
    if (c === f || c === foe || !state.alive[c] || !R.atWar(state, f, foe) || R.atWar(state, c, foe) || R.atWar(state, c, f)) continue;
    const ally = state.rel[f][c] === 'ally';
    if (!ally && state.standing[f][c] < 5) continue;
    if (c === PLAYER && (!welcome(state, f, 'war') || state.rel[c][foe] === 'ally')) continue;
    await send(state, T.bargain(state, f, c, [], { ask: [{ kind: 'war', c: foe }], spare: ally ? 0.4 : 0.25 }), hooks, 'war');
  }
}

export async function aiTurn(state, f, hooks = NONE) {
  if (!state.alive[f] || f === REBELS) return;
  await diplomacy(state, f, hooks);
  economy(state, f);
  await military(state, f, hooks);
}

/** Everything that happens between the player pressing End Turn and their next season. */
export async function endTurn(state, hooks = NONE, { autoPlayer = false } = {}) {
  for (let f = 1; f < FACTIONS.length && !state.over; f++) {
    R.beginTurn(state, f);
    await aiTurn(state, f, hooks);
    // (in a career: raiders who find a town open)
    if (f === REBELS) for (const a of state.armies.filter((x) => x.band && tempted(state, x))) if (state.armies.includes(a)) { await engage(state, R.prepareAssault(state, a, a.band.town), hooks); delete a.band; if (isTown(a.at) || !state.armies.includes(a)) continue; state.armies.splice(state.armies.indexOf(a), 1); }
  }
  state.turn++;
  if (!state.over) R.marketTurn(state);
  if (!state.over) {
    R.beginTurn(state, PLAYER);
    hooks.begun?.(state);
    // allies who were attacked this season wait for an answer
    for (const c of R.liveCalls(state)) R.answerCall(state, c, autoPlayer || !hooks.call ? R.rand(state) < 0.7 : await hooks.call(c));
    state.calls = [];
    if (autoPlayer) await aiTurn(state, PLAYER, NONE);
    else {
      await continueMarches(state, PLAYER, hooks);
      const matter = hooks.decide && !state.over && nextAffair(state);
      if (matter) await hooks.decide(matter);
    }
  }
}
