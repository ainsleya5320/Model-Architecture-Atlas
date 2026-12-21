// The other powers' turns, and the round that runs after the player ends theirs.
import { NEIGHBOURS, LINKS, FACTIONS, UNITS, BUILDINGS, STACK_LIMIT, PLAYER, REBELS, unitsOf, roleOf, buildCost, isTown, nodeName } from './data.js';
import * as R from './rules.js';

const NONE = { move: async () => {}, battle: null, capture: null, proposal: null };

/** Fight one prepared battle from start to finish. hooks.battle lets the player fight or settle it; returns null if called off. */
export async function engage(state, ctx, hooks = NONE) {
  const players = ctx.attacker === PLAYER || ctx.defender === PLAYER;
  // a town with nobody in it is simply walked into
  const walkover = !ctx.def.length;
  const outcome = walkover ? { attackerWon: true, att: ctx.att.map((u) => u.men), def: [] } : players && hooks.battle ? await hooks.battle(ctx) : R.autoResolve(state, ctx);
  if (!outcome) return null;
  let sack = false;
  if (outcome.attackerWon && (ctx.kind === 'assault' || ctx.kind === 'storm')) sack = ctx.attacker === PLAYER && hooks.capture ? (await hooks.capture(ctx, outcome)) === 'sack' : ctx.attacker !== PLAYER && R.rand(state) < 0.2;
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
  const id = army.id, count = army.units.length, stands = way.kind === 'move' || way.kind === 'home' || way.kind === 'join';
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

const hostileTo = (state, f, i) => R.atWar(state, f, state.towns[i].owner);
const isFront = (state, f, i) => NEIGHBOURS[i].some((n) => hostileTo(state, f, n.to) && state.towns[n.to].owner !== REBELS) || NEIGHBOURS[i].some((n) => state.towns[n.to].owner === REBELS);
const isBorder = (state, f, i) => NEIGHBOURS[i].some((n) => state.towns[n.to].owner !== f);

function economy(state, f) {
  const mine = R.townsOf(state, f), capital = FACTIONS[f].capital;
  for (const i of mine) {
    const t = state.towns[i], order = R.townOrder(state, i);
    t.tax = order < 38 ? 0 : 1;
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
    const key = wants.find((k) => t.b[k] < BUILDINGS[k].max);
    if (key && state.treasury[f] - buildCost(key, t.b[key]) > 120) R.startBuild(state, i, key);
  }
  // raise troops where the fighting is
  const kinds = unitsOf(FACTIONS[f].culture).sort((a, b) => UNITS[b].power * UNITS[b].men - UNITS[a].power * UNITS[a].men);
  let { net } = R.ledger(state, f);
  const posts = mine.slice().sort((a, b) => threat(state, f, b) - R.stackStrength(state.towns[b].units) - (threat(state, f, a) - R.stackStrength(state.towns[a].units)));
  for (const i of posts) {
    const t = state.towns[i], want = isFront(state, f, i) ? 8 : isBorder(state, f, i) ? 4 : 2;
    if (t.siege || t.units.length + t.queue.length >= want) continue;
    // mostly foot, with about one unit in five of bowmen and one in five of horse
    const have = (role) => t.units.filter((u) => roleOf(u.kind) === role).length + t.queue.filter((q) => roleOf(q.kind) === role).length, all = t.units.length + t.queue.length;
    const role = all >= 2 && have('horse') < all / 5 ? 'horse' : all >= 2 && have('bows') < all / 5 ? 'bows' : 'foot';
    const ok = (k) => !R.canRecruit(state, i, k) && net - UNITS[k].upkeep > -5;
    const kind = kinds.find((k) => roleOf(k) === role && ok(k)) || kinds.find((k) => roleOf(k) === 'foot' && ok(k) && (UNITS[k].barracks === 0 || R.rand(state) < 0.7));
    if (kind && state.treasury[f] - UNITS[kind].cost > 40) { R.recruit(state, i, kind); net -= UNITS[kind].upkeep; }
  }
}

/** Every place within two stages of a town: where an enemy army is close enough to worry its garrison. */
const NEAR = new Map();
function nearTown(i) {
  if (!NEAR.has(i)) { const set = new Set([i]); for (const l of LINKS[i]) { set.add(l.to); for (const m of LINKS[l.to]) set.add(m.to); } NEAR.set(i, set); }
  return NEAR.get(i);
}
function threat(state, f, i) {
  let worst = 0;
  for (const n of NEIGHBOURS[i]) if (hostileTo(state, f, n.to)) worst = Math.max(worst, R.stackStrength(state.towns[n.to].units));
  const near = nearTown(i);
  for (const a of state.armies) if (near.has(a.at) && R.atWar(state, f, a.f)) worst = Math.max(worst, R.stackStrength(a.units));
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

// ---------- armies ----------
/** Marches from every place to a goal, by road and sea. */
function marchesTo(goal) {
  const dist = new Map([[goal, 0]]), queue = [goal];
  while (queue.length) {
    queue.sort((a, b) => dist.get(a) - dist.get(b));
    const n = queue.shift();
    for (const l of LINKS[n]) { const d = dist.get(n) + l.cost; if (d < (dist.get(l.to) ?? 99)) { dist.set(l.to, d); queue.push(l.to); } }
  }
  return dist;
}
/** The strongest help a town's owner has close by: a neighbouring garrison, or an army in the field. */
function helpFor(state, n) {
  const o = state.towns[n].owner, near = nearTown(n);
  return Math.max(0, ...NEIGHBOURS[n].filter((m) => state.towns[m.to].owner === o && !state.towns[m.to].siege).map((m) => R.stackStrength(state.towns[m.to].units)), ...state.armies.filter((a) => a.f === o && a.at !== n && near.has(a.at)).map((a) => R.stackStrength(a.units)));
}
const edgeOf = (ctx) => { const o = R.odds(ctx); return o.sa / (o.sd + 1); };
/**
 * What a force standing at `at` would gain by marching on a place, given what entering it means: { weight, how } or null.
 * A war declared on the player this season gives them one season's warning before the first blow.
 */
function prospect(state, f, at, force, n, kind) {
  const body = { id: -1, f, at, units: force }, mine = R.stackStrength(force);
  const warned = (o) => !(o === PLAYER && state.warTurns[f][PLAYER] < 1);
  if (kind === 'field') {
    const foe = R.hostileAt(state, f, n);
    if (!foe || !warned(foe.f)) return null;
    const edge = edgeOf(R.prepareField(state, body, foe));
    if (edge <= 1.25) return null;
    // beating an army camped before its own town leaves the victors in front of the garrison, with the beaten men inside
    const t = isTown(n) ? state.towns[n] : null;
    if (t && t.owner !== f && t.units.length && mine * R.CAMP_BONUS < 1.15 * (R.stackStrength(t.units) + 0.5 * R.stackStrength(foe.units) + 0.45 * helpFor(state, n))) return null;
    return { weight: 2 + Math.min(3, edge) };
  }
  if (!isTown(n)) return null;
  const b = state.towns[n];
  if (kind === 'relief') return edgeOf(R.prepareRelief(state, body, n)) > 1.2 ? { weight: 7 } : null;
  if (kind === 'join') { const lines = R.besiegers(state, n); return lines && lines.units.length + force.length <= STACK_LIMIT && R.stackStrength(lines.units) < 1.6 * R.stackStrength(b.units) ? { weight: 2.5 } : null; }
  if (!warned(b.owner)) return null;
  if (kind === 'take') return { weight: 8 };
  if (kind !== 'assault' && kind !== 'invest') return null;
  const edge = edgeOf(R.prepareAssault(state, body, n)), raw = mine / (R.stackStrength(b.units) + 1), sea = !!LINKS[at].find((l) => l.to === n)?.sea;
  if (kind === 'assault' && edge > (sea ? 1.6 : 1.4)) return { weight: 3 + Math.min(3, edge) };
  // too strong to rush but weak enough to starve: sit down before it, unless the garrison's friends could come and break the lines
  // strong enough to go over the walls after a season's work on rams and ladders
  if (kind === 'invest') { const ctx = R.prepareAssault(state, body, n); ctx.breach = 0.2; if (edgeOf(ctx) > 1.35) return { weight: 3 + Math.min(2, edge) }; }
  if (raw > 1.25 && mine * R.CAMP_BONUS > 1.15 * (R.stackStrength(b.units) + 0.45 * helpFor(state, n))) return { weight: 1.5 + Math.min(2, raw), how: { open: 'invest' } };
  return null;
}
/** The best thing within a season's march of a force, if anything is worth the doing. */
function bestWithin(state, f, at, force) {
  let best = null;
  for (const [n, way] of R.reach(state, f, at, R.marchesLeft(force), force.length)) {
    const p = prospect(state, f, at, force, n, way.kind);
    if (p && (!best || p.weight - 0.1 * way.cost > best.weight)) best = { to: n, weight: p.weight - 0.1 * way.cost, how: p.how };
  }
  return best;
}
/** March a body towards a place too far to reach this season. Returns the army if it is still in the field. */
async function towards(state, f, src, ids, at, force, goal, hooks) {
  const dist = marchesTo(goal);
  let best = null;
  for (const [n, way] of R.reach(state, f, at, R.marchesLeft(force), force.length)) {
    if (way.kind !== 'move' && way.kind !== 'home') continue;
    const d = dist.get(n) ?? 99;
    if (d < (dist.get(at) ?? 99) && (!best || d < best.d || (d === best.d && way.cost < best.cost))) best = { n, d, cost: way.cost };
  }
  if (!best) return null;
  const out = await march(state, src, ids, best.n, hooks);
  if (out?.army) out.army.goal = goal;
  return out?.army || null;
}
/** Send an army back to the nearest town of its own. */
async function goHome(state, f, army, hooks) {
  delete army.goal;
  if (isTown(army.at) && state.towns[army.at].owner === f) { R.enterTown(state, army); return; }
  const homes = R.townsOf(state, f).filter((i) => !state.towns[i].siege);
  if (!homes.length) return;
  const here = marchesTo(army.at), home = homes.sort((a, b) => here.get(a) - here.get(b))[0];
  const way = R.reach(state, f, army.at, R.marchesLeft(army.units), army.units.length).get(home);
  if (way && way.kind === 'home') await march(state, { army: army.id }, null, home, hooks);
  else await towards(state, f, { army: army.id }, null, army.at, army.units, home, hooks);
}
/** Orders for an army already in the field. */
async function lead(state, f, army, hooks) {
  const at = army.at, town = isTown(at) ? state.towns[at] : null;
  if (R.marchesLeft(army.units) < 1) return;
  if (town && town.siege && town.siege.by === f) {
    // in siege lines: go over the walls once the works have evened the odds; give it up if the garrison has become the stronger
    const ctx = R.prepareStorm(state, at), raw = R.stackStrength(ctx.att) / (R.stackStrength(ctx.def) + 1);
    if (R.canStorm(state, at) && edgeOf(ctx) > 1.25) await engage(state, ctx, hooks);
    else if (raw < 0.8) await goHome(state, f, army, hooks);
    return;
  }
  const foe = R.hostileAt(state, f, at);
  if (foe) {
    if (prospect(state, f, at, army.units, at, 'field')) await attackHere(state, army, hooks);
    else await goHome(state, f, army, hooks);
    return;
  }
  const best = bestWithin(state, f, at, army.units);
  if (best) { await march(state, { army: army.id }, null, best.to, hooks, best.how); return; }
  // nothing to hand: carry on to where it was sent, if that still makes sense
  const goal = army.goal;
  if (goal !== undefined && goal !== at) {
    const kind = R.entering(state, f, goal), way = R.reach(state, f, at, R.marchesLeft(army.units), army.units.length).get(goal);
    if (way && kind === 'home') { delete army.goal; await march(state, { army: army.id }, null, goal, hooks); return; }
    if (!way && (kind === 'home' || prospect(state, f, at, army.units, goal, kind)) && await towards(state, f, { army: army.id }, null, at, army.units, goal, hooks)) return;
  }
  await goHome(state, f, R.armyById(state, army.id) || army, hooks);
}

async function military(state, f, hooks) {
  for (const army of state.armies.filter((a) => a.f === f)) {
    if (state.over) return;
    if (state.armies.includes(army)) await lead(state, f, army, hooks);
  }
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
    if (t.owner !== f || t.siege) continue;
    const free = t.units.filter((u) => u.mp > 0).sort((a, b) => R.unitStrength(b) - R.unitStrength(a));
    // someone always stays to shut the gates, and more if an enemy is near
    const menace = threat(state, f, i), keep = Math.max(t.units.length - free.length, menace > 0 && t.units.length >= 6 ? 2 : 1);
    const force = free.slice(0, Math.min(STACK_LIMIT, t.units.length - keep));
    if (!force.length) continue;
    const ids = force.map((u) => u.id);
    // strike at whatever is within a season's march and worth it
    const best = bestWithin(state, f, i, force);
    if (best) { await march(state, { town: i }, ids, best.to, hooks, best.how); continue; }
    // or set out for a neighbouring town that is: a friend to relieve, or an enemy to take
    let far = null;
    for (const n of NEIGHBOURS[i]) {
      const kind = R.entering(state, f, n.to);
      if (kind === 'home' || kind === 'peace' || kind === 'barred') continue;
      const p = prospect(state, f, i, force, n.to, kind);
      if (p && (!far || p.weight > far.weight)) far = { to: n.to, weight: p.weight };
    }
    if (far && await towards(state, f, { town: i }, ids, i, force, far.to, hooks)) continue;
    // otherwise feed the front
    const d = dist.get(i) ?? 0;
    if (d > 0) {
      const step = NEIGHBOURS[i].map((n) => n.to).filter((j) => state.towns[j].owner === f && !state.towns[j].siege && (dist.get(j) ?? 99) < d).sort((a, b) => state.towns[a].units.length - state.towns[b].units.length)[0];
      if (step === undefined) continue;
      const going = force.slice(0, Math.max(0, STACK_LIMIT - state.towns[step].units.length));
      if (going.length) await send(state, f, i, going, step, hooks);
    } else if (!menace && free.length > 3) {
      // a quiet border town shares its men with a threatened neighbour
      const needy = NEIGHBOURS[i].map((n) => n.to).filter((j) => state.towns[j].owner === f && !state.towns[j].siege && dist.get(j) === 0 && threat(state, f, j) > R.stackStrength(state.towns[j].units) && state.towns[j].units.length < STACK_LIMIT)[0];
      if (needy !== undefined) await send(state, f, i, force.slice(0, Math.min(2, STACK_LIMIT - state.towns[needy].units.length)), needy, hooks);
    }
  }
  // a garrison that nobody has relieved comes out if it is the stronger, or if the stores are all but gone
  for (const i of R.townsOf(state, f)) {
    const t = state.towns[i];
    if (state.over || !t.siege || t.owner !== f || !R.canSally(state, i)) continue;
    const ctx = R.prepareSally(state, i), last = t.siege.turns >= R.siegeHold(state, i) - 1;
    if (edgeOf(ctx) > (last ? 0.75 : 1.3)) await engage(state, ctx, hooks);
  }
}
/** Move part of a garrison to another town of its own, this season if the road is short enough. */
async function send(state, f, from, units, to, hooks) {
  const ids = units.map((u) => u.id), way = R.reach(state, f, from, R.marchesLeft(units), units.length).get(to);
  if (way && way.kind === 'home') return march(state, { town: from }, ids, to, hooks);
  return towards(state, f, { town: from }, ids, from, units, to, hooks);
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
    else await continueMarches(state, PLAYER, hooks);
  }
}
