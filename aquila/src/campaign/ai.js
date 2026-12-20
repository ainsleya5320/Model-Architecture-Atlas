// The other powers' turns, and the round that runs after the player ends theirs.
import { TOWNS, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, STACK_LIMIT, PLAYER, REBELS, unitsOf, roleOf, buildCost } from './data.js';
import * as R from './rules.js';

const NONE = { move: async () => {}, battle: null, capture: null, proposal: null };

/** Run one attack from start to finish. hooks.battle lets the player fight or settle it; returns null if called off. */
export async function attack(state, from, to, ids, hooks = NONE) {
  const ctx = R.prepareAttack(state, from, to, ids);
  const players = ctx.attacker === PLAYER || ctx.defender === PLAYER;
  if (hooks.move) await hooks.move({ faction: ctx.attacker, from, to, attack: true, count: ctx.att.length });
  const outcome = players && hooks.battle ? await hooks.battle(ctx) : R.autoResolve(state, ctx);
  if (!outcome) return null;
  let sack = false;
  if (outcome.attackerWon) sack = ctx.attacker === PLAYER && hooks.capture ? (await hooks.capture(ctx, outcome)) === 'sack' : ctx.attacker !== PLAYER && R.rand(state) < 0.2;
  const res = R.applyBattle(state, ctx, outcome, { sack });
  if (players && hooks.report) await hooks.report(ctx, res);
  return res;
}

const hostileTo = (state, f, i) => R.atWar(state, f, state.towns[i].owner);
const isFront = (state, f, i) => NEIGHBOURS[i].some((n) => hostileTo(state, f, n.to) && state.towns[n.to].owner !== REBELS) || NEIGHBOURS[i].some((n) => state.towns[n.to].owner === REBELS);
const isBorder = (state, f, i) => NEIGHBOURS[i].some((n) => state.towns[n.to].owner !== f);

function economy(state, f) {
  const mine = R.townsOf(state, f), capital = FACTIONS[f].capital;
  for (const i of mine) {
    const t = state.towns[i], order = R.townOrder(state, i);
    t.tax = order < 38 ? 0 : 1;
    if (t.build) continue;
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
    const key = wants.find((k) => t.b[k] < BUILDINGS[k].max);
    if (key && state.treasury[f] - buildCost(key, t.b[key]) > 120) R.startBuild(state, i, key);
  }
  // raise troops where the fighting is
  const kinds = unitsOf(FACTIONS[f].culture).sort((a, b) => UNITS[b].power * UNITS[b].men - UNITS[a].power * UNITS[a].men);
  let { net } = R.ledger(state, f);
  const posts = mine.slice().sort((a, b) => threat(state, f, b) - R.stackStrength(state.towns[b].units) - (threat(state, f, a) - R.stackStrength(state.towns[a].units)));
  for (const i of posts) {
    const t = state.towns[i], want = isFront(state, f, i) ? 8 : isBorder(state, f, i) ? 4 : 2;
    if (t.units.length + t.queue.length >= want) continue;
    // mostly foot, with about one unit in five of bowmen and one in five of horse
    const have = (role) => t.units.filter((u) => roleOf(u.kind) === role).length + t.queue.filter((q) => roleOf(q.kind) === role).length, all = t.units.length + t.queue.length;
    const role = all >= 2 && have('horse') < all / 5 ? 'horse' : all >= 2 && have('bows') < all / 5 ? 'bows' : 'foot';
    const ok = (k) => !R.canRecruit(state, i, k) && net - UNITS[k].upkeep > -5;
    const kind = kinds.find((k) => roleOf(k) === role && ok(k)) || kinds.find((k) => roleOf(k) === 'foot' && ok(k) && (UNITS[k].barracks === 0 || R.rand(state) < 0.7));
    if (kind && state.treasury[f] - UNITS[kind].cost > 40) { R.recruit(state, i, kind); net -= UNITS[kind].upkeep; }
  }
}

function threat(state, f, i) {
  let worst = 0;
  for (const n of NEIGHBOURS[i]) if (hostileTo(state, f, n.to)) worst = Math.max(worst, R.stackStrength(state.towns[n.to].units));
  return worst;
}

function diplomacy(state, f, hooks) {
  const others = FACTIONS.map((_, i) => i).filter((b) => b !== f && b !== REBELS && state.alive[b]);
  const mine = R.townsOf(state, f), strength = R.factionStrength(state, f);
  const wars = others.filter((b) => R.atWar(state, f, b));
  const jobs = [];
  // tire of long or losing wars
  for (const b of wars) {
    const weary = state.warTurns[f][b] > 7 && R.rand(state) < 0.1, losing = R.peaceScore(state, b, f) > 25 && R.rand(state) < 0.3;
    if (!weary && !losing) continue;
    if (b === PLAYER) { if (hooks.proposal) jobs.push(hooks.proposal({ from: f, kind: 'peace' }).then((yes) => { if (yes) R.makePeace(state, f, PLAYER); })); }
    else if (R.peaceScore(state, f, b) > 0) R.makePeace(state, f, b);
  }
  // pick a fight with a weak neighbour when there is no war on
  if (!wars.length && state.turn > 3) {
    const reach = new Set();
    for (const i of mine) for (const n of NEIGHBOURS[i]) { const o = state.towns[n.to].owner; if (o !== f && o !== REBELS) reach.add(o); }
    let best = -1, bestScore = 0;
    for (const b of reach) {
      if (state.rel[f][b] === 'ally' || state.truce[f][b] > 0) continue;
      // the player is given time to find their feet, and is not set upon by everyone at once
      if (b === PLAYER && (state.turn < 12 || FACTIONS.filter((_, c) => c !== REBELS && R.atWar(state, PLAYER, c)).length >= 2)) continue;
      const theirs = R.factionStrength(state, b), big = R.townsOf(state, b).length;
      const score = strength / (theirs + 1) + big * 0.04 + (R.leadingPower(state) === b ? 0.5 : 0) - state.standing[f][b] * 0.012 + (FACTIONS.some((_, c) => c !== f && c !== REBELS && R.atWar(state, b, c)) ? 0.25 : 0);
      if (score > 1.05 && score > bestScore) { best = b; bestScore = score; }
    }
    if (best >= 0 && R.rand(state) < (best === PLAYER ? 0.08 : 0.16)) R.declareWar(state, f, best);
  }
  // look for friends against a shared enemy
  for (const b of others) {
    if (state.rel[f][b] !== 'peace' || R.rand(state) > 0.08) continue;
    if (b === PLAYER) { if (state.standing[f][PLAYER] > 25 && hooks.proposal) jobs.push(hooks.proposal({ from: f, kind: 'alliance' }).then((yes) => { if (yes) R.makeAlliance(state, f, PLAYER); })); }
    else if (R.allianceScore(state, f, b) > 0 && R.allianceScore(state, b, f) > 0) R.makeAlliance(state, f, b);
  }
  return Promise.all(jobs);
}

async function military(state, f, hooks) {
  // distance of each own town from the fighting, walking only through own towns
  const mine = R.townsOf(state, f), dist = new Map();
  let frontier = mine.filter((i) => isFront(state, f, i));
  if (!frontier.length) frontier = mine.filter((i) => isBorder(state, f, i));
  for (const i of frontier) dist.set(i, 0);
  for (let q = frontier.slice(), d = 1; q.length; d++) {
    const next = [];
    for (const i of q) for (const n of NEIGHBOURS[i]) if (state.towns[n.to].owner === f && !dist.has(n.to)) { dist.set(n.to, d); next.push(n.to); }
    q = next;
  }
  for (const i of mine) {
    if (state.over) return;
    const t = state.towns[i];
    if (t.owner !== f) continue;
    const free = t.units.filter((u) => !u.moved).sort((a, b) => R.unitStrength(b) - R.unitStrength(a));
    if (!free.length) continue;
    // attack the softest hostile neighbour if the odds are good
    // a war declared on the player this season gives them one season's warning before the first blow
    const targets = NEIGHBOURS[i].filter((n) => hostileTo(state, f, n.to) && !(state.towns[n.to].owner === PLAYER && state.warTurns[f][PLAYER] < 1));
    let best = null;
    for (const n of targets) {
      const keep = t.units.length > 2 && threat(state, f, i) > 0 ? 1 : 0;
      const force = free.slice(0, Math.min(STACK_LIMIT, free.length - keep));
      if (!force.length) continue;
      const o = R.odds({ att: force, def: state.towns[n.to].units, walls: state.towns[n.to].b.walls, sea: n.sea });
      const edge = o.sa / (o.sd + 1);
      if (edge > (n.sea ? 1.6 : 1.4) && (!best || edge > best.edge)) best = { to: n.to, force, edge };
    }
    if (best) { await attack(state, i, best.to, best.force.map((u) => u.id), hooks); continue; }
    // otherwise feed the front
    const d = dist.get(i) ?? 0;
    if (d > 0) {
      const step = NEIGHBOURS[i].map((n) => n.to).filter((j) => state.towns[j].owner === f && (dist.get(j) ?? 99) < d).sort((a, b) => state.towns[a].units.length - state.towns[b].units.length)[0];
      if (step === undefined) continue;
      const room = STACK_LIMIT - state.towns[step].units.length, going = free.slice(0, Math.max(0, Math.min(room, t.units.length - 1)));
      if (going.length && R.moveUnits(state, i, step, going.map((u) => u.id)) && hooks.move) await hooks.move({ faction: f, from: i, to: step, attack: false, count: going.length });
    } else if (targets.length === 0 && free.length > 3) {
      // a quiet border town shares its men with a threatened neighbour
      const needy = NEIGHBOURS[i].map((n) => n.to).filter((j) => state.towns[j].owner === f && dist.get(j) === 0 && threat(state, f, j) > R.stackStrength(state.towns[j].units) && state.towns[j].units.length < STACK_LIMIT)[0];
      if (needy !== undefined) { const going = free.slice(0, Math.min(2, STACK_LIMIT - state.towns[needy].units.length)); if (R.moveUnits(state, i, needy, going.map((u) => u.id)) && hooks.move) await hooks.move({ faction: f, from: i, to: needy, attack: false, count: going.length }); }
    }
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
  }
  state.turn++;
  if (!state.over) {
    R.beginTurn(state, PLAYER);
    if (autoPlayer) await aiTurn(state, PLAYER, NONE);
  }
}
