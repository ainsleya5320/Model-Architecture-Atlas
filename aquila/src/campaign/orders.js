// What a march would cost, told before it is ordered: the way, where the army halts each season, what it leaves behind it and what it finds.
import { TOWNS, PLAYER, isTown, nodeName, linkBetween, the, verb } from './data.js';
import * as R from './rules.js';

const plural = (n, one, many = one === 'man' ? 'men' : one + 's') => `${n} ${n === 1 ? one : many}`;
const men = (units) => units.reduce((s, u) => s + u.men, 0);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/** Asks something of a town as it would be with only these units in it. */
const as = (t, units, ask) => { const was = t.units; t.units = units; try { return ask(); } finally { t.units = was; } };

/**
 * src = { town } or { army }; units = those that would go; way = what reach() or marchPlan() says of the place.
 * Returns { path, stops: [{ n, season }], seasons, arrives (turn), hostile, gives: [{ bad, text }], finds: [{ bad, text }] }.
 * `gives` is what is given up by going; `finds` what is known of the road and of the place itself.
 */
export function weigh(state, src, units, dest, way) {
  const at = src.town ?? R.armyById(state, src.army)?.at, path = way.path || way.route.path, kind = R.entering(state, PLAYER, dest), hostile = !R.STAND[kind];
  const stage = R.stagesOf(units, at, path), far = way.path === undefined, last = far && hostile ? path.length - 2 : path.length - 1;
  const stops = path.map((n, k) => ({ n, season: stage[k] })).filter((x, k) => k === last || (k < last && stage[k + 1] > x.season)).filter((x) => x.season >= 1);
  const seasons = Math.max(1, stage[Math.max(0, last)] ?? 1), gives = [], finds = [], give = (text, bad = false) => gives.push({ text, bad }), find = (text, bad = false) => finds.push({ text, bad });
  const going = new Set(units.map((u) => u.id)), upkeep = units.reduce((s, u) => s + R.unitUpkeep(u), 0);

  // ---------- what is left behind ----------
  if (src.town !== undefined) {
    const t = state.towns[at], rest = t.units.filter((u) => !going.has(u.id)), name = TOWNS[at].name, before = R.townOrder(state, at), after = as(t, rest, () => R.townOrder(state, at));
    const near = R.threatsTo(state, at), who = list([...new Set(near.map((x) => (x.army >= 0 && R.armyById(state, x.army)?.band && `the ${R.armyById(state, x.army).band.name}`) || the(x.f)))]);
    if (!rest.length) give(near.length ? `${name} stands empty, and ${who} could be in it within a season` : `${name} stands empty. Nobody hostile is within a season of it, as far as you know`, near.length > 0);
    else {
      const strongest = near.reduce((m, x) => Math.max(m, R.stackStrength(x.units)), 0), short = strongest > as(t, rest, () => R.stackStrength(rest)) * R.wallBonus(t.b.walls);
      give(`${plural(rest.length, 'unit')} (${plural(men(rest), 'man')}) stay to hold ${name}${near.length ? `, with ${who} within a season's march${short ? ' and the stronger' : ''}` : ''}`, short);
    }
    if (after < before - 2) give(`Order in ${name} falls from ${before} to ${after}${after < 30 ? ', low enough for a rising' : ''}`, after < 30);
    const gov = t.units.find((u) => u.gen), left = as(t, rest, () => R.townIncome(state, at)), lost = R.townIncome(state, at) - left;
    if (lost > 0) give(`${gov && going.has(gov.id) ? `${gov.gen.name} goes with them, and ${name}` : name} pays ${lost} less a season`);
  } else {
    const army = R.armyById(state, src.army), whole = units.length === army.units.length, t = isTown(at) ? state.towns[at] : null, s = t?.siege, name = isTown(at) ? TOWNS[at].name : '';
    if (s && s.by === PLAYER && whole) { const left = Math.max(1, R.siegeHold(state, at) - s.turns); give(`You raise the siege of ${name}: ${s.turns ? `${plural(s.turns, 'season')} of work are lost, and it had` : 'it had'} food for ${plural(left, 'season')} more`, true); }
    else if (s && s.by === PLAYER) { const rest = army.units.filter((u) => !going.has(u.id)); give(`${plural(rest.length, 'unit')} stay in the lines before ${name}`, R.stackStrength(rest) < R.stackStrength(t.units)); }
    else if (s && R.helping(state, army) && whole) give(`You leave ${the(s.by)} to finish the siege of ${name} without you, and with it your share`);
    else if (!whole) give(`${plural(army.units.length - units.length, 'unit')} stay behind ${isTown(at) ? `before ${name}` : `on ${nodeName(at)}`}`);
    if (army.dug && whole && !s) give('They leave a camp with a ditch round it');
    if (t && t.owner !== PLAYER && state.rel[PLAYER][t.owner] === 'ally') { const foes = R.threatsTo(state, at); if (foes.length) give(`${name}, your allies' town, loses your army while enemies are near it`); }
  }
  const due = (state.career ? state.career.post?.task : state.mission)?.due, order = due === undefined ? -1 : R.orderedTown(state);
  if (order >= 0 && order !== dest) {
    const straight = R.routeTo(state, PLAYER, at, order), after = straight && R.routeTo(state, PLAYER, dest, order), n = after && !hostile ? seasons + R.seasonsFor(units, dest, after.path) - 1 : 0;
    if (straight && n && state.turn + n - 1 > due) give(`Your orders are to take ${TOWNS[order].name} by ${R.dateOf(due)}. From there these men could not be back in time`, true);
  } else if (order === dest) find(state.turn + seasons - 1 <= due ? `These are your orders, and you would be there in time: they run until ${R.dateOf(due)}` : `These are your orders, but they run out in ${R.dateOf(due)}, before you could arrive`, state.turn + seasons - 1 > due);
  if (state.career?.post && !state.career.post.rome && state.career.phase === 'rise' && state.turn + seasons - 1 >= state.career.post.until) give('Your command runs out before they get there', true);
  if (seasons > 1 && !stops.length) give('They have marched too far this season already, and would set out in the next');
  if (seasons > 1) give(`${Math.round(upkeep * seasons)} silver in pay while they march`);

  // ---------- the road, and what is at the end of it ----------
  let sea = false, winter = false, p = at; path.forEach((n, k) => { if (linkBetween(p, n)?.sea) { sea = true; if ((state.turn + stage[k] - 1) % 4 === 3) winter = true; } p = n; });
  if (sea) find(winter ? 'Part of the way is by sea in winter: nearly half of such crossings meet storms, and men drown' : 'Part of the way is by sea', winter);
  const cold = stops.some((x) => (state.turn + x.season - 1) % 4 === 3 && !(isTown(x.n) && (state.towns[x.n].owner === PLAYER || state.rel[PLAYER][state.towns[x.n].owner] === 'ally')) && R.supplyTown(state, { f: PLAYER, at: x.n }) < 0);
  if (cold) find('They would spend a winter in the open with nobody to feed them, which kills about one in eight', true);
  const mine = R.stackStrength(units), met = new Map();
  for (const x of stops) for (const a of state.armies) if (x.n !== dest && a.at !== dest && R.atWar(state, PLAYER, a.f) && R.reach(state, a.f, a.at, 2, a.units.length).has(x.n)) met.set(a.id, a);
  for (const a of [...met.values()].sort((a, b) => R.stackStrength(b.units) - R.stackStrength(a.units)).slice(0, 2)) find(`${a.band ? `The ${a.band.name}` : `An army of ${the(a.f)}`} (${plural(a.units.length, 'unit')}) could reach them on the road`, R.stackStrength(a.units) > mine);
  if (isTown(dest)) {
    const t = state.towns[dest], name = TOWNS[dest].name, s = t.siege;
    if (t.owner !== PLAYER && kind !== 'guest' && kind !== 'help' && kind !== 'near' && kind !== 'relief') {
      const theirs = R.stackStrength(t.units) * R.wallBonus(t.b.walls);
      if (kind === 'field') { const foe = R.hostileAt(state, PLAYER, dest); find(`${the(foe.f, true)} ${verb(foe.f, 'have')} ${plural(foe.units.length, 'unit')} before ${name}`, R.stackStrength(foe.units) > mine); }
      else find(t.units.length ? `${name} is held by ${plural(t.units.length, 'unit')} (${plural(men(t.units), 'man')})${t.b.walls ? ` behind ${t.b.walls === 1 ? 'a palisade' : 'stone walls'}` : ', with no walls'}` : `${name} has no garrison`, theirs > mine);
    }
    if (kind === 'peace') find(`You are at peace with ${the(t.owner)}. They would halt at its borders, and going in means war`, true);
    if (kind === 'help') { const L = [R.besiegers(state, dest), ...R.helpers(state, dest)]; find(`They join ${the(s.by)} in the lines: ${plural(L.reduce((n, a) => n + a.units.length, 0), 'unit')} there already, against ${t.units.length} inside. The town will be theirs; the plunder is shared, and it counts as your victory too`); }
    if (kind === 'near') find(`${the(s.by, true)} ${verb(s.by, 'have')} ${name} under siege. Your men would camp nearby and wait${t.owner !== PLAYER && R.atWar(state, PLAYER, t.owner) ? '; if the siege is given up, they take it over' : ''}`);
    if (kind === 'relief') { const L = R.besiegers(state, dest) || R.hostileAt(state, PLAYER, dest); find(`${plural(L.units.length, 'unit')} of ${the(L.f)} are in the lines there. The garrison would come out to help you`, R.stackStrength(L.units) * R.CAMP_BONUS > mine + R.stackStrength(t.units)); }
    if (s && t.owner === PLAYER) { const left = R.siegeHold(state, dest) - s.turns; if (seasons > left) find(`Its food will be gone in ${plural(Math.max(0, left), 'season')}, before they get there`, true); }
  }
  return { path, from: at, stops, seasons, arrives: state.turn + seasons - 1, hostile, kind, gives, finds };
}
/** The same in a line, for the strip under the map. */
export const inShort = (w) => { const worst = [...w.gives, ...w.finds].filter((x) => x.bad); return worst.length ? worst.slice(0, 2).map((x) => x.text) : w.gives.slice(0, 1).map((x) => x.text); };
