// How the other powers make war. Each season a power holds a council: it weighs what threatens each of its towns, settles on
// one place to strike or relieve for each field army it can keep, gathers its best units there, and marches when it has enough.
// Whatever is left over looks to its own walls, helps a neighbour in danger, or takes a chance that offers itself.
import { NEIGHBOURS, LINKS, TOWNS, TOWNS_OF, FACTIONS, STACK_LIMIT, PLAYER, REBELS, isTown, nearestTown, speedOf, the, verb } from './data.js';
import * as R from './rules.js';
import { march, engage, attackHere, isFront, isBorder } from './ai.js';

const sum = R.stackStrength;
const led = (units) => sum(units) * (1 + 0.06 * R.command(units));
const edgeOf = (ctx) => { const o = R.odds(ctx); return o.sa / (o.sd + 1); };
const fullSpeed = (units) => units.reduce((m, u) => Math.min(m, speedOf(u.kind)), 9);

/** Marches from every place to a goal, by road and sea. (The map never changes, so each is worked out once.) */
const DIST = new Map();
function marchesTo(goal) {
  if (DIST.has(goal)) return DIST.get(goal);
  const dist = new Map([[goal, 0]]), queue = [goal];
  while (queue.length) {
    queue.sort((a, b) => dist.get(a) - dist.get(b));
    const n = queue.shift();
    for (const l of LINKS[n]) { const d = dist.get(n) + l.cost; if (d < (dist.get(l.to) ?? 99)) { dist.set(l.to, d); queue.push(l.to); } }
  }
  DIST.set(goal, dist);
  return dist;
}

// ---------- what threatens what ----------
/** What could fall on a town next season: the strongest enemy body in reach of it, and something for each of the others. */
export function danger(state, f, i, except = -1) {
  const s = R.threatsTo(state, i).filter((x) => x.at !== except && !(state.towns[x.at] && x.army < 0 && x.units.length < 2)).map((x) => led(x.units)).sort((a, b) => b - a);
  return s.reduce((all, v, k) => all + v * (k ? 0.3 : 1), 0);
}
/** The strongest help that could come to a place a power's enemy holds: a body of its owner's that could be there in a season. */
function helpFor(state, owner, n, except = -1) {
  const near = marchesTo(n);
  let best = 0;
  for (const a of state.armies) if (a.f === owner && a.at !== n && near.get(a.at) <= fullSpeed(a.units)) best = Math.max(best, led(a.units));
  for (const m of NEIGHBOURS[n]) { const t = state.towns[m.to]; if (m.to !== except && t.owner === owner && !t.siege && t.units.length > 1 && near.get(m.to) <= fullSpeed(t.units)) best = Math.max(best, led(t.units) * 0.8); }
  return best;
}
/** Units a town can spare: the poorest stay to hold its walls against what threatens it, the rest may march. */
function spare(state, f, i, target = -1) {
  const t = state.towns[i];
  if (t.siege) return [];
  // (a capital is kept more jealously, and never left to a handful: what is two seasons off today is at the gates after next)
  const seat = FACTIONS[f].capital === i, menace = danger(state, f, i, target) * (seat ? 1.4 : 0.75) / R.wallBonus(t.b.walls), least = seat ? 3 : 1, stay = [];
  for (const u of t.units.slice().sort((a, b) => (a.gen ? 1 : 0) - (b.gen ? 1 : 0) || R.unitStrength(a) - R.unitStrength(b))) {
    if (stay.length >= least && sum(stay) >= menace) break;
    stay.push(u);
  }
  return t.units.filter((u) => !stay.includes(u) && u.mp > 0).sort((a, b) => (b.gen ? 1 : 0) - (a.gen ? 1 : 0) || R.unitStrength(b) - R.unitStrength(a));
}

/** Is an ally of this power sitting before this town, with which it is itself at war? */
const friendAt = (state, f, n) => { const t = state.towns[n]; return !!t.siege && t.siege.by !== f && state.rel[f][t.siege.by] === 'ally' && R.atWar(state, f, t.owner); };
/** The strength of everyone in the lines before a town. */
const inLines = (state, n) => [R.besiegers(state, n), ...R.helpers(state, n)].filter(Boolean).reduce((s, a) => s + led(a.units), 0);
/** Could an ally's siege do with more men, or is it well in hand? */
const wanting = (state, n) => { const t = state.towns[n]; return inLines(state, n) < 1.5 * sum(t.units) * R.wallBonus(t.b.walls) + 0.5 * helpFor(state, t.owner, n); };

// ---------- the council ----------
/** A power's plans of campaign: [{ target, muster, army, since }]. `army` is the id of the army gathering for it or on its way. */
export function plansOf(state, f) { state.plans ??= {}; return (state.plans[f] ??= []); }
/** The strength an army needs to sit down before a town and stay there, or to lift the siege of one of its own. */
function needFor(state, f, n) {
  const t = state.towns[n];
  if (friendAt(state, f, n)) return Math.max(1, 1.3 * led(t.units) * R.wallBonus(t.b.walls) - inLines(state, n));
  if (state.rel[f][t.owner] === 'ally') { const lines = R.besiegers(state, n); return lines ? Math.max(1, led(lines.units) * R.CAMP_BONUS * 1.2 - sum(t.units)) : 1; }
  if (t.owner === f) { const lines = R.besiegers(state, n); return lines ? Math.max(1, led(lines.units) * R.CAMP_BONUS * 1.2 - sum(t.units)) : 1; }
  const inside = led(t.units), camp = state.armies.filter((a) => a.at === n && R.atWar(state, f, a.f)).reduce((s, a) => s + led(a.units), 0);
  return Math.max(1, camp * 1.25, inside * (t.b.walls ? 1.2 : 1.35), (0.6 * inside + helpFor(state, t.owner, n)) / R.CAMP_BONUS);
}
/** The best eight units a power could bring together near a place, each counted for less the further off it is. */
function couldGather(state, f, n) {
  const dist = marchesTo(n), all = [];
  for (const i of R.townsOf(state, f)) if (!state.towns[i].siege && dist.get(i) <= 8) for (const u of state.towns[i].units.slice().sort((a, b) => R.unitStrength(b) - R.unitStrength(a)).slice(0, -1)) all.push(R.unitStrength(u) * (1 - 0.05 * dist.get(i)));
  for (const a of state.armies) if (a.f === f && dist.get(a.at) <= 8) for (const u of a.units) all.push(R.unitStrength(u) * (1 - 0.04 * dist.get(a.at)));
  return all.sort((a, b) => b - a).slice(0, STACK_LIMIT).reduce((s, v) => s + v, 0);
}
/** How ripe another power's border towns are for the taking: what could be gathered against the weakest, over what it would need. */
export function weakSpot(state, f, b) {
  let best = 0;
  for (const n of R.townsOf(state, b)) if (NEIGHBOURS[n].some((m) => state.towns[m.to].owner === f)) best = Math.max(best, couldGather(state, f, n) / Math.max(1, led(state.towns[n].units) * 1.2));
  return best;
}
const fair = (state, f, owner) => !(owner === PLAYER && R.atWar(state, f, PLAYER) && state.warTurns[f][PLAYER] < 2); // (a war on the player gives them two seasons' warning)

/** How much better a target is for an ally being at the same enemy's throat, most of all in the next town. */
function besideFriends(state, f, n) {
  const foe = state.towns[n].owner; let k = 1;
  for (let c = 0; c < REBELS; c++) {
    if (c === f || state.rel[f][c] !== 'ally' || !R.atWar(state, c, foe)) continue;
    k = Math.max(k, 1.15);
    const at = [...plansOf(state, c).map((p) => p.target), ...state.armies.filter((a) => a.f === c && isTown(a.at) && state.towns[a.at].siege?.by === c).map((a) => a.at)];
    if (at.some((m) => m !== n && state.towns[m].owner === foe && NEIGHBOURS[n].some((l) => l.to === m))) k = 1.45;
  }
  return k;
}
/** How able a power is to march on a place: what it could gather, over what it would need, or 0 if there is no way there. */
export const reachFor = (state, f, n) => (musterFor(state, f, n) ? couldGather(state, f, n) / needFor(state, f, n) : 0);
/** Where `b` would most like `a` to march, or -1: to its own town under siege, else the enemy town `a` could best take. */
export function marchFor(state, a, b) {
  let best = -1, v = 0;
  for (let n = 0; n < TOWNS.length; n++) {
    if (!R.worthMarching(state, a, b, n)) continue;
    const r = reachFor(state, a, n); if (r < 1) continue;
    const s = Math.min(2, r) * (state.towns[n].owner === b ? 5 : 1 + TOWNS[n].income / 100);
    if (s > v) { v = s; best = n; }
  }
  return best;
}

/**
 * The rival powers do not fall on every free town at once: each is left alone for a while, some for one year and some for seven, and
 * those on Rome's doorstep longest. (The player may take them whenever he likes.)
 */
/**
 * The place the player has been ordered to take. Nobody races them to it while the order runs, unless they were already at its walls when it was
 * given; its last owner may of course try to have it back.
 */
const spokenFor = (state, f, n) => f !== PLAYER && R.orderedTown(state) === n && state.towns[n].origin !== f && state.towns[n].owner !== f && state.towns[n].siege?.by !== f;
const overlooked = (state, n) => state.towns[n].owner === REBELS && state.towns[n].origin === REBELS && state.turn < (TOWNS[n].prov < 2 ? 30 : 4 + ((n * 11) % 26));

/** What a place is worth going for, or 0. */
function worth(state, f, n) {
  const t = state.towns[n];
  let value;
  const ally = state.rel[f][t.owner] === 'ally', sworn = (state.treaties || []).some((x) => x.kind === 'march' && x.a === f && x.i === n);
  if (t.owner === f) { if (!t.siege) return 0; value = 260; }
  else if (friendAt(state, f, n)) { if (!sworn && !wanting(state, n) && !R.armyOf(state, f, n)) return 0; value = 60; }
  else if (ally) { if (!t.siege || !R.atWar(state, f, t.siege.by)) return 0; value = 150; }
  else {
    if (!R.atWar(state, f, t.owner) || (t.siege && t.siege.by !== f) || (f !== PLAYER && overlooked(state, n)) || spokenFor(state, f, n)) return 0;
    value = TOWNS[n].income + (t.origin === f ? 40 : 0) + (FACTIONS[t.owner].capital === n ? 30 : 0) + (R.townsOf(state, t.owner).length === 1 ? 40 : 0)
      + 25 * TOWNS_OF[TOWNS[n].prov].filter((i) => i !== n && state.towns[i].owner === f).length; // (the rest of a province it has part of)
  }
  const ratio = couldGather(state, f, n) / needFor(state, f, n);
  if (ratio < (sworn ? 0.85 : 0.95)) return 0;
  // a promise comes before a better prize, and a war shared with a friend is fought where the friend is fighting it
  if (sworn) value *= 2.5;
  else if (t.owner !== f && !ally) value *= besideFriends(state, f, n);
  return value * Math.min(2, ratio);
}
/** The town of its own from which a power would set out for a place: the nearest from which there is a way. */
function musterFor(state, f, n, army) {
  const dist = marchesTo(n), from = R.townsOf(state, f).filter((i) => i !== n && !state.towns[i].siege).sort((a, b) => dist.get(a) - dist.get(b) || state.towns[b].units.length - state.towns[a].units.length).slice(0, 5);
  const here = army ? marchesTo(army.at) : null;
  if (here) from.sort((a, b) => dist.get(a) + 0.5 * here.get(a) - dist.get(b) - 0.5 * here.get(b));
  for (const i of from) if (dist.get(i) <= 8) { const way = R.routeTo(state, f, i, n); if (way) return { muster: i, cost: way.cost }; }
  return null;
}
function council(state, f) {
  const plans = plansOf(state, f), mine = R.townsOf(state, f);
  const room = Math.min(3, 1 + Math.floor(mine.length / 5));
  for (const p of plans.slice()) {
    const army = R.armyById(state, p.army);
    if (!army) p.army = null;
    const t = state.towns[p.target], done = t.owner === f || state.rel[f][t.owner] === 'ally' ? !t.siege : !R.atWar(state, f, t.owner);
    // give up what is won, what is no longer to be fought for, and what has been waited on too long
    const lines = army && army.at === p.target;
    if (done || (!lines && (state.turn - p.since > 7 || !worth(state, f, p.target)))) plans.splice(plans.indexOf(p), 1);
    else if (!lines && (state.towns[p.muster].owner !== f || state.towns[p.muster].siege)) { const m = musterFor(state, f, p.target, army); if (m) p.muster = m.muster; else plans.splice(plans.indexOf(p), 1); }
  }
  const scored = [];
  for (let n = 0; n < TOWNS.length; n++) {
    const v = worth(state, f, n); if (!v) continue;
    const m = musterFor(state, f, n); if (!m) continue;
    scored.push({ n, m, v: v / (1 + 0.12 * m.cost) });
  }
  scored.sort((a, b) => b.v - a.v);
  for (const s of scored) {
    if (plans.some((p) => p.target === s.n)) continue;
    const plan = { target: s.n, muster: s.m.muster, army: null, since: state.turn };
    if (plans.length < room) { plans.push(plan); continue; }
    // something much better, or a town of its own to save, turns an army that has not yet sat down to a siege
    const idle = plans.filter((p) => { const a = R.armyById(state, p.army); return !a || a.at !== p.target; }).map((p) => ({ p, v: scored.find((x) => x.n === p.target)?.v ?? 0 })).sort((a, b) => a.v - b.v)[0];
    if (idle && s.v > idle.v * 1.6) { plan.army = idle.p.army; plans.splice(plans.indexOf(idle.p), 1, plan); }
  }
  return plans;
}

// ---------- marching ----------
/**
 * What a force standing at `at` would gain by marching on a place, given what entering it means: { weight, how } or null.
 */
function prospect(state, f, at, force, n, kind) {
  const body = { id: -1, f, at, units: force }, mine = sum(force);
  if (R.isWinter(state) && kind !== 'take' && kind !== 'relief' && LINKS[at].find((l) => l.to === n)?.sea) return null; // (not over a winter sea, for choice)
  if (kind === 'field') {
    const foe = R.hostileAt(state, f, n);
    if (!foe || !fair(state, f, foe.f)) return null;
    const edge = edgeOf(R.prepareField(state, body, foe));
    if (edge <= 1.25) return null;
    // beating an army camped before its own town leaves the victors in front of the garrison, with the beaten men inside
    const t = isTown(n) ? state.towns[n] : null;
    if (t && t.owner !== f && state.rel[f][t.owner] !== 'ally' && t.units.length && mine * R.CAMP_BONUS < 1.15 * (sum(t.units) + 0.5 * sum(foe.units) + 0.45 * helpFor(state, t.owner, n, at))) return null;
    return { weight: 2 + Math.min(3, edge) };
  }
  if (!isTown(n)) return null;
  const b = state.towns[n];
  // (what is left alone in planning is left alone by a passing army too)
  if (kind !== 'relief' && kind !== 'join' && kind !== 'help' && ((f !== PLAYER && overlooked(state, n)) || spokenFor(state, f, n))) return null;
  if (kind === 'relief') return edgeOf(R.prepareRelief(state, body, n)) > 1.15 ? { weight: 7 } : null;
  if (kind === 'join') { const lines = R.besiegers(state, n); return lines && lines.units.length + force.length <= STACK_LIMIT && sum(lines.units) < 1.6 * sum(b.units) ? { weight: 2.5 } : null; }
  if (kind === 'help') return (wanting(state, n) || (state.treaties || []).some((x) => x.kind === 'march' && x.a === f && x.i === n)) && mine * R.CAMP_BONUS > 0.35 * sum(b.units) ? { weight: 2.2 } : null;
  if (!fair(state, f, b.owner)) return null;
  if (kind === 'take') return { weight: 8 };
  if (kind !== 'assault' && kind !== 'invest') return null;
  const edge = edgeOf(R.prepareAssault(state, body, n)), raw = mine / (sum(b.units) + 1), sea = !!LINKS[at].find((l) => l.to === n)?.sea;
  if (kind === 'assault' && edge > (sea ? 1.6 : 1.4)) return { weight: 3 + Math.min(3, edge) };
  // too strong to rush, but the lines before it could be held against its garrison and whoever might come to help
  if (raw > 1.2 && mine * R.CAMP_BONUS > 1.1 * (0.7 * sum(b.units) + helpFor(state, b.owner, n, at))) return { weight: 1.5 + Math.min(2, raw), how: { open: 'invest' } };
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
/** Could the enemy fall on an army at this place next season with much the better of it? */
function exposed(state, f, n, units) {
  const mine = led(units), town = isTown(n) && state.towns[n].owner === f;
  if (town) return false;
  const near = marchesTo(n);
  for (const a of state.armies) if (R.atWar(state, f, a.f) && a.at !== n && near.get(a.at) <= fullSpeed(a.units) && led(a.units) > 1.3 * mine) return true;
  return state.towns.some((t, i) => t.owner !== REBELS && R.atWar(state, f, t.owner) && !t.siege && t.units.length > 1 && near.get(i) <= fullSpeed(t.units) && led(t.units) * 0.8 > 1.3 * mine);
}
/** March a body towards a place too far to reach this season, keeping out of the way of anything that could overwhelm it. Returns the army if it is still in the field. */
async function towards(state, f, src, ids, at, force, goal, hooks, camp = false) {
  const dist = marchesTo(goal);
  let best = null;
  for (const [n, way] of R.reach(state, f, at, R.marchesLeft(force), force.length)) {
    if (way.kind !== 'move' && way.kind !== 'home' && way.kind !== 'guest') continue;
    const d = (dist.get(n) ?? 99) + (exposed(state, f, n, force) ? 1.5 : 0);
    if (d < (dist.get(at) ?? 99) && (!best || d < best.d || (d === best.d && way.cost < best.cost))) best = { n, d, cost: way.cost };
  }
  if (!best) return null;
  const out = await camped(state, src, ids, best.n, hooks, camp);
  if (out?.army) out.army.goal = goal;
  return out?.army || null;
}
/** march(), but for a field army: it camps outside a town of its own and is not taken into the garrison. */
async function camped(state, src, ids, to, hooks, camp = true) {
  const army = src.army !== undefined ? R.armyById(state, src.army) : null;
  if (army && camp) army.through = true;
  const out = await march(state, src, ids, to, hooks);
  if (army) delete army.through;
  if (out?.army) delete out.army.through;
  return out;
}
/** Send an army back to the nearest town of its own. */
async function goHome(state, f, army, hooks) {
  delete army.goal;
  if (isTown(army.at) && state.towns[army.at].owner === f) { R.enterTown(state, army); return; }
  const homes = R.townsOf(state, f).filter((i) => !state.towns[i].siege);
  if (!homes.length) return;
  const here = marchesTo(army.at), home = homes.sort((a, b) => here.get(a) - here.get(b))[0];
  // (the nearest may be full to the gates, with a camp outside it: then the next within a season's march)
  const ways = R.reach(state, f, army.at, R.marchesLeft(army.units), army.units.length), open = homes.find((i) => ways.get(i)?.kind === 'home');
  if (open !== undefined) await march(state, { army: army.id }, null, open, hooks);
  else await towards(state, f, { army: army.id }, null, army.at, army.units, home, hooks);
}

// ---------- in the siege lines ----------
/** Orders for an army sitting before a town: go over the walls, wait for hunger to do it, or get out from under a relief. */
async function besiege(state, f, army, hooks) {
  const i = army.at, t = state.towns[i], s = t.siege, walls = t.b.walls;
  const ctx = R.prepareStorm(state, i), edge = edgeOf(ctx), can = R.canStorm(state, i);
  const force = sum(army.units) + R.helpers(state, i).reduce((s, a) => s + sum(a.units), 0);
  const relief = helpFor(state, t.owner, i), coming = relief ? (relief + sum(t.units)) / (force * R.CAMP_BONUS + 1) : 0;
  const left = R.siegeHold(state, i) - s.turns;
  // with friends of the town at hand there is no time to starve it out; otherwise a season or two of hunger is cheaper than a storm
  if (can && edge > (coming > 0.9 ? 1.1 : 1.25) && (coming > 0.75 || edge > 2 || left > 2)) {
    if (await engage(state, ctx, hooks)) return;
    // (the player, asked to come over the walls with them, has kept his men back: they go alone if they still like the look of it)
    const alone = R.prepareStorm(state, i, true); if (edgeOf(alone) > 1.25) { await engage(state, alone, hooks); return; }
  }
  if (force < 0.8 * sum(t.units) || coming > 1.35) { await goHome(state, f, army, hooks); return; }
  // engines for a wall whose garrison has nothing to burn them with, a mine for one that has; a palisade is quickest cut through
  if (walls && !s.next) { const w = R.worksOf(s, walls), g = R.guardsOf(s, walls); if (!w.mine && !g.countermine && (walls === 1 || (g.pitch && left > 2))) s.next = 'mine'; if ((!s.next || (i + state.turn) % 2) && g.scorpion && !w.onager) s.next = 'onager'; } // (or something to knock their bolt-throwers off the towers)
}

// ---------- armies ----------
/** Before the season's marches: worn units are folded together where there is a crowd of them, and the general rides with the best. */
function putInOrder(state, f) {
  const see = (src, units) => {
    if (units.length >= 5 && R.mergeGain(state, src) > 0) R.mergeUnits(state, src);
  };
  for (const a of state.armies.slice()) if (a.f === f) see({ army: a.id }, a.units);
  for (const i of R.townsOf(state, f)) if (!state.towns[i].siege) see({ town: i }, state.towns[i].units);
}
/** Carry a plan of campaign one season further: gather, set out, sit down before the place. */
async function campaign(state, f, plan, hooks) {
  let army = R.armyById(state, plan.army);
  const m = plan.muster, town = state.towns[m];
  if (army && army.at === plan.target) return; // (in the lines already)
  if (!army) {
    // the army forms outside the walls of the town it will set out from, from whatever the garrison can spare
    if (town.siege) return;
    army = R.armyOf(state, f, m);
    if (army && plansOf(state, f).some((p) => p !== plan && p.army === army.id)) return; // (the camp is taken: wait till that army has marched)
    if (!army) {
      const go = spare(state, f, m, plan.target).slice(0, STACK_LIMIT);
      if (!go.length) return;
      army = R.detach(state, { town: m }, go.map((u) => u.id));
      if (!army) return;
    }
    plan.army = army.id;
  }
  if (army.at === m && !town.siege) {
    // fill the ranks, and change the poorest units for better ones the garrison can spare
    for (const u of spare(state, f, m, plan.target)) {
      if (army.units.length < STACK_LIMIT) { town.units.splice(town.units.indexOf(u), 1); army.units.push(u); continue; }
      const poor = army.units.filter((v) => !v.gen).sort((a, b) => R.unitStrength(a) - R.unitStrength(b))[0];
      if (!poor || R.unitStrength(u) < R.unitStrength(poor) * 1.15) continue;
      town.units.splice(town.units.indexOf(u), 1, poor); army.units.splice(army.units.indexOf(poor), 1, u);
    }
  }
  if (R.marchesLeft(army.units) < 1) return;
  const need = needFor(state, f, plan.target), have = led(army.units), way = R.reach(state, f, army.at, R.marchesLeft(army.units), army.units.length).get(plan.target);
  const owner = state.towns[plan.target].owner;
  // word of an army gathering against the player gets about: once for each place in a year, and one rumour a season from each power
  if (f !== PLAYER && state.rel[f][PLAYER] === 'ally' && army.units.length >= 3 && have > 0.6 * need && !plan.told && R.atWar(state, PLAYER, owner === PLAYER ? state.towns[plan.target].siege?.by ?? f : owner)) {
    plan.told = true;
    R.note(state, owner === PLAYER ? `Your allies ${the(f)} ${verb(f, 'are')} gathering an army to relieve ${TOWNS[plan.target].name}.` : `Your allies ${the(f)} ${verb(f, 'are')} gathering an army near ${TOWNS[nearestTown(army.at)].name}, to march on ${TOWNS[plan.target].name}.`, 'good', plan.target);
  }
  if (owner === PLAYER && f !== PLAYER && R.atWar(state, f, PLAYER) && have > 0.6 * need && army.units.length >= 4) {
    const heard = (state.rumours ??= {}), key = `${f}:${plan.target}`;
    if (heard[f] !== state.turn && !(state.turn - heard[key] < 4)) {
      heard[f] = heard[key] = state.turn;
      R.note(state, `Travellers say ${the(f)} ${verb(f, 'are')} gathering an army near ${TOWNS[nearestTown(army.at)].name}. They speak of ${TOWNS[plan.target].name}.`, 'bad', plan.target);
    }
  }
  if (have >= need * (R.isWinter(state) ? 1.2 : 1) && fair(state, f, owner)) {
    if (way) {
      const p = prospect(state, f, army.at, army.units, plan.target, way.kind);
      if (p) { await march(state, { army: army.id }, null, plan.target, hooks, p.how); return; }
    } else if (await towards(state, f, { army: army.id }, null, army.at, army.units, plan.target, hooks, true)) return;
  }
  // not strong enough yet: anything worth having close by, else back to where the rest are gathering
  if (!R.armyById(state, army.id)) return;
  const best = bestWithin(state, f, army.at, army.units);
  if (best && best.weight > 3) { await march(state, { army: army.id }, null, best.to, hooks, best.how); return; }
  if (army.at === m || !R.armyById(state, army.id)) return;
  const back = R.reach(state, f, army.at, R.marchesLeft(army.units), army.units.length).get(m);
  if (back && back.kind === 'home') await camped(state, { army: army.id }, null, m, hooks);
  else await towards(state, f, { army: army.id }, null, army.at, army.units, m, hooks, true);
}

/** Orders for an army in the field that belongs to no plan. */
async function lead(state, f, army, hooks) {
  const at = army.at;
  if (R.marchesLeft(army.units) < 1) return;
  const foe = R.hostileAt(state, f, at);
  if (foe) {
    if (prospect(state, f, at, army.units, at, 'field')) await attackHere(state, army, hooks);
    else await goHome(state, f, army, hooks);
    return;
  }
  // (in an ally's lines it stays till the thing is done)
  if (R.helping(state, army) && R.stackStrength(army.units) > 0.2 * sum(state.towns[at].units)) return;
  const best = bestWithin(state, f, at, army.units);
  if (best) { await march(state, { army: army.id }, null, best.to, hooks, best.how); return; }
  // nothing to hand: carry on to where it was sent, if that still makes sense
  const goal = army.goal;
  if (goal !== undefined && goal !== at) {
    const kind = R.entering(state, f, goal), way = R.reach(state, f, at, R.marchesLeft(army.units), army.units.length).get(goal);
    if (way && kind === 'home') { delete army.goal; await march(state, { army: army.id }, null, goal, hooks); return; }
    if (!way && (kind === 'home' || prospect(state, f, at, army.units, goal, kind)) && await towards(state, f, { army: army.id }, null, at, army.units, goal, hooks)) return;
  }
  // (it may have gone inside a town on the way, and be an army no longer)
  if (R.armyById(state, army.id)) await goHome(state, f, army, hooks);
}
/** Move part of a garrison to another town of its own, this season if the road is short enough. */
async function send(state, f, from, units, to, hooks) {
  const ids = units.map((u) => u.id), way = R.reach(state, f, from, R.marchesLeft(units), units.length).get(to);
  if (way && way.kind === 'home') return march(state, { town: from }, ids, to, hooks);
  return towards(state, f, { town: from }, ids, from, units, to, hooks);
}

export async function military(state, f, hooks) {
  putInOrder(state, f);
  const mine = () => R.townsOf(state, f), alive = (a) => state.armies.includes(a);
  // the lines first: a town that falls, or an army set free, changes what the council has to decide
  for (const a of state.armies.filter((x) => x.f === f && isTown(x.at) && state.towns[x.at].siege?.by === f)) {
    if (state.over) return;
    if (alive(a) && R.marchesLeft(a.units) > 0) await besiege(state, f, a, hooks);
  }
  const plans = council(state, f);
  for (const p of plans.slice()) { if (state.over) return; await campaign(state, f, p, hooks); }
  const planned = new Set(plans.map((p) => p.army));
  for (const a of state.armies.filter((x) => x.f === f && !planned.has(x.id))) {
    if (state.over) return;
    if (alive(a) && !(isTown(a.at) && state.towns[a.at].siege?.by === f)) await lead(state, f, a, hooks);
  }
  // distance of each own town from the fighting, walking only through own towns
  const dist = new Map();
  let frontier = mine().filter((i) => isFront(state, f, i));
  if (!frontier.length) frontier = mine().filter((i) => isBorder(state, f, i));
  for (const i of frontier) dist.set(i, 0);
  for (let q = frontier.slice(), d = 1; q.length; d++) {
    const next = [];
    for (const i of q) for (const n of NEIGHBOURS[i]) if (state.towns[n.to].owner === f && !dist.has(n.to)) { dist.set(n.to, d); next.push(n.to); }
    q = next;
  }
  const weak = (i) => { const t = state.towns[i]; return danger(state, f, i) * 0.85 - sum(t.units) * R.wallBonus(t.b.walls); };
  for (const i of mine()) {
    if (state.over) return;
    const t = state.towns[i];
    if (t.owner !== f || t.siege) continue;
    const force = spare(state, f, i).slice(0, STACK_LIMIT);
    if (!force.length) continue;
    // strike at whatever is within a season's march and worth it
    const best = bestWithin(state, f, i, force);
    if (best) { await march(state, { town: i }, force.map((u) => u.id), best.to, hooks, best.how); continue; }
    const room = (j) => STACK_LIMIT - state.towns[j].units.length, open = (j) => state.towns[j].owner === f && !state.towns[j].siege && room(j) > 0;
    // a neighbour that could not hold against what is near it
    const needy = NEIGHBOURS[i].map((n) => n.to).filter((j) => open(j) && weak(j) > 0).sort((a, b) => weak(b) - weak(a))[0];
    if (needy !== undefined) { await send(state, f, i, force.slice(0, room(needy)), needy, hooks); continue; }
    // the army that is gathering, if it is within a season or two
    const plan = plans.filter((p) => p.muster !== i && open(p.muster) && marchesTo(p.muster).get(i) <= 5).filter((p) => { const a = R.armyById(state, p.army); return !a || a.at === p.muster; }).sort((a, b) => marchesTo(a.muster).get(i) - marchesTo(b.muster).get(i))[0];
    if (plan) { await send(state, f, i, force.slice(0, room(plan.muster)), plan.muster, hooks); continue; }
    // otherwise feed the front
    const d = dist.get(i) ?? 0;
    if (d > 0) {
      const step = NEIGHBOURS[i].map((n) => n.to).filter((j) => open(j) && (dist.get(j) ?? 99) < d).sort((a, b) => state.towns[a].units.length - state.towns[b].units.length)[0];
      if (step !== undefined) await send(state, f, i, force.slice(0, room(step)), step, hooks);
    }
  }
  // a garrison that nobody has relieved comes out if it is the stronger, or if the stores are all but gone
  for (const i of mine()) {
    const t = state.towns[i];
    if (state.over || !t.siege || t.owner !== f || !R.canSally(state, i)) continue;
    const ctx = R.prepareSally(state, i), last = t.siege.turns >= R.siegeHold(state, i) - 1;
    if (edgeOf(ctx) > (last ? 0.75 : 1.25)) await engage(state, ctx, hooks);
  }
}
