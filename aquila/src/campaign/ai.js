// The other powers' turns, and the round that runs after the player ends theirs.
import { TOWNS, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, STACK_LIMIT, PLAYER, REBELS, unitsOf, roleOf, buildCost } from './data.js';
import * as R from './rules.js';

const NONE = { move: async () => {}, battle: null, capture: null, proposal: null };

/** Fight one prepared battle from start to finish. hooks.battle lets the player fight or settle it; returns null if called off. */
export async function engage(state, ctx, hooks = NONE) {
  const players = ctx.attacker === PLAYER || ctx.defender === PLAYER;
  if (hooks.move && (ctx.kind === 'assault' || ctx.kind === 'relief')) await hooks.move({ faction: ctx.attacker, from: ctx.from, to: ctx.to, attack: true, count: ctx.att.length });
  const outcome = players && hooks.battle ? await hooks.battle(ctx) : R.autoResolve(state, ctx);
  if (!outcome) return null;
  let sack = false;
  if (outcome.attackerWon && (ctx.kind === 'assault' || ctx.kind === 'storm')) sack = ctx.attacker === PLAYER && hooks.capture ? (await hooks.capture(ctx, outcome)) === 'sack' : ctx.attacker !== PLAYER && R.rand(state) < 0.2;
  const res = R.applyBattle(state, ctx, outcome, { sack });
  if (players && hooks.report) await hooks.report(ctx, res);
  return res;
}
/** March on a town: an assault, or the relief of one's own besieged town. */
export const attack = (state, from, to, ids, hooks = NONE) => engage(state, R.prepareAttack(state, from, to, ids), hooks);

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

function threat(state, f, i) {
  let worst = 0;
  for (const n of NEIGHBOURS[i]) if (hostileTo(state, f, n.to)) worst = Math.max(worst, R.stackStrength(state.towns[n.to].units));
  const s = state.towns[i].siege;
  if (s) worst = Math.max(worst, R.stackStrength(s.units));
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

/** Sieges this power is pressing, and sieges it is suffering. */
async function sieges(state, f, hooks) {
  for (let i = 0; i < state.towns.length && !state.over; i++) {
    const s = state.towns[i].siege;
    if (!s || s.by !== f) continue;
    const ctx = R.prepareStorm(state, i), o = R.odds(ctx), raw = R.stackStrength(ctx.att) / (R.stackStrength(ctx.def) + 1);
    // go over the walls once the works have evened the odds; give it up if the garrison has become the stronger
    if (R.canStorm(state, i) && o.sa / (o.sd + 1) > 1.25) await engage(state, ctx, hooks);
    else if (raw < 0.8) R.liftSiege(state, i);
  }
  for (const i of R.townsOf(state, f)) {
    const t = state.towns[i];
    if (!t.siege || t.owner !== f || state.over) continue;
    // a neighbour marches to the relief if it and the garrison together can break the lines
    let best = null;
    for (const n of NEIGHBOURS[i]) {
      const a = state.towns[n.to];
      if (a.owner !== f || a.siege) continue;
      const free = a.units.filter((u) => !u.moved).sort((p, q) => R.unitStrength(q) - R.unitStrength(p));
      const force = free.slice(0, free.length - (a.units.length > 2 && threat(state, f, n.to) > 0 ? 1 : 0));
      if (!force.length) continue;
      const ctx = R.prepareAttack(state, n.to, i, force.map((u) => u.id)), o = R.odds(ctx), edge = o.sa / (o.sd + 1);
      if (edge > 1.3 && (!best || edge > best.edge)) best = { ctx, edge };
    }
    if (best) { await engage(state, best.ctx, hooks); continue; }
    if (!R.canSally(state, i)) continue;
    // otherwise the garrison comes out if it is the stronger, or if the stores are all but gone
    const ctx = R.prepareSally(state, i), o = R.odds(ctx), last = t.siege.turns >= R.siegeHold(state, i) - 1;
    if (o.sa / (o.sd + 1) > (last ? 0.75 : 1.3)) await engage(state, ctx, hooks);
  }
}

async function military(state, f, hooks) {
  await sieges(state, f, hooks);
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
    const free = t.units.filter((u) => !u.moved).sort((a, b) => R.unitStrength(b) - R.unitStrength(a));
    if (!free.length) continue;
    // attack the softest hostile neighbour if the odds are good
    // a war declared on the player this season gives them one season's warning before the first blow
    const targets = NEIGHBOURS[i].filter((n) => hostileTo(state, f, n.to) && !(state.towns[n.to].owner === PLAYER && state.warTurns[f][PLAYER] < 1));
    let best = null, invest = null;
    for (const n of targets) {
      const b = state.towns[n.to], keep = t.units.length > 2 && threat(state, f, i) > 0 ? 1 : 0;
      const force = free.slice(0, Math.min(STACK_LIMIT, free.length - keep));
      if (!force.length) continue;
      if (b.siege) {
        // someone else's siege is left alone; this power's own is fed until it is strong enough to storm
        if (b.siege.by === f && R.stackStrength(b.siege.units) < 1.6 * R.stackStrength(b.units)) {
          const going = force.slice(0, Math.min(2, STACK_LIMIT - b.siege.units.length)).map((u) => u.id);
          if (going.length && R.moveUnits(state, i, n.to, going) && hooks.move) await hooks.move({ faction: f, from: i, to: n.to, attack: false, count: going.length });
        }
        continue;
      }
      const o = R.odds({ kind: 'assault', att: force, def: b.units, walls: b.b.walls, sea: n.sea });
      const edge = o.sa / (o.sd + 1), raw = R.stackStrength(force) / (R.stackStrength(b.units) + 1);
      if (edge > (n.sea ? 1.6 : 1.4)) { if (!best || edge > best.edge) best = { to: n.to, force, edge }; }
      else if (b.b.walls && b.units.length && raw > 1.25 && (!invest || raw > invest.raw)) {
        // not if the garrison's friends next door could come and break the lines
        const help = Math.max(0, ...NEIGHBOURS[n.to].filter((m) => m.to !== i && state.towns[m.to].owner === b.owner && !state.towns[m.to].siege).map((m) => R.stackStrength(state.towns[m.to].units)));
        if (R.stackStrength(force) * R.CAMP_BONUS > 1.15 * (R.stackStrength(b.units) + 0.45 * help)) invest = { to: n.to, force, raw };
      }
    }
    const ready = (force) => force.every((u) => !u.moved && t.units.includes(u));
    if (best && ready(best.force)) { await attack(state, i, best.to, best.force.map((u) => u.id), hooks); continue; }
    // too strong to storm but weak enough to starve: sit down before the walls
    if (!best && invest && ready(invest.force) && R.laySiege(state, i, invest.to, invest.force.map((u) => u.id))) {
      if (hooks.move) await hooks.move({ faction: f, from: i, to: invest.to, attack: true, count: invest.force.length });
      continue;
    }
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
