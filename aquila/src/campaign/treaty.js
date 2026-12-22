// Bargaining. A treaty is what both powers swear to (`both`), what the one who offers it gives (`give`) and what they ask for
// (`ask`). The power it is put to weighs every term in money, as it sees things, and signs if the whole is worth its while.
//   offer = { a: who offers, b: to whom, both: ['peace' | 'pact' | 'trade' | 'alliance'], give: [term], ask: [term] }
//   term  = { kind: 'march', i } (send an army there within MARCH_SEASONS) | { kind: 'gold', n } | { kind: 'tribute', n } (a season, for TRIBUTE_SEASONS) | { kind: 'town', i } | { kind: 'war', c } (go to war with c)
import { TOWNS, FACTIONS, NEIGHBOURS, PLAYER, REBELS, the } from './data.js';
import * as R from './rules.js';
import { weakSpot, reachFor } from './strategy.js';

export const TRIBUTE_SEASONS = 12, PACT_SEASONS = 16, MARCH_SEASONS = 8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const powers = (state) => FACTIONS.map((_, i) => i).filter((i) => i !== REBELS && state.alive[i]);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What two powers could swear to as things stand between them. */
export function openTerms(state, a, b) {
  const war = R.atWar(state, a, b), ally = state.rel[a][b] === 'ally';
  return { peace: war, trade: !R.openMarkets(state, a, b), pact: !ally && state.truce[a][b] < PACT_SEASONS / 2, alliance: !ally };
}
/** Powers that `who` could be brought to make war on, for the sake of `other`. */
export const warsToJoin = (state, who, other) => powers(state).filter((c) => c !== who && c !== other && R.atWar(state, other, c) && !R.atWar(state, who, c));
/** Places that `who` could be asked to march on for the sake of `other`, a war they share: `other`'s own towns under siege first. */
export const marchesToAsk = (state, who, other) => (state.treaties || []).some((x) => x.kind === 'march' && x.a === who && x.b === other) ? [] : TOWNS.map((_, i) => i).filter((i) => R.worthMarching(state, who, other, i)).map((i) => ({ i, r: reachFor(state, who, i) + (state.towns[i].owner === other ? 9 : 0) })).filter((x) => x.r > 0).sort((x, y) => y.r - x.r).slice(0, 6).map((x) => x.i);
/** Towns that a power could sign away: never its capital, nor its last. */
export const townsToCede = (state, f) => { const mine = R.townsOf(state, f); return mine.length < 2 ? [] : mine.filter((i) => FACTIONS[f].capital !== i); };

// ---------- weighing ----------
const wealth = (state, f, n) => n / (1 + Math.max(0, state.treasury[f]) / 6000); // (another hundred means less to a full treasury)
function townWorth(state, i, me, gaining, other) {
  const t = state.towns[i], near = NEIGHBOURS[i].some((n) => n.to !== i && state.towns[n.to].owner === me), size = R.townsOf(state, other).length;
  if (gaining) return TOWNS[i].income * 11 * (t.origin === me ? 1.4 : 1) * (near ? 1 : 0.5) * (t.siege && t.siege.by !== me ? 0.3 : 1);
  // (a town cut off from the rest is missed less; nobody likes to feed a power that is already large)
  const slipping = !R.atWar(state, me, other) ? 1 : t.siege?.by === other ? 0.3 : reachFor(state, other, i) > 1.2 ? 0.6 : 1; // (what the enemy is about to take anyway)
  return -TOWNS[i].income * 24 * (t.origin === me ? 1.2 : 0.75) * (near ? 1 : 0.6) * slipping * (1 + 0.3 * Math.max(0, size - 5));
}
/** What sending an army to a place for another's sake would mean to a power. */
function marchWorth(state, me, you, i) {
  const r = reachFor(state, me, i), name = TOWNS[i].name, ally = state.rel[me][you] === 'ally', st = state.standing[me][you], home = state.towns[i].owner === you;
  if (!r) return { no: `They have no way to ${name}` };
  if (r < 0.85) return { no: `They have not the men to march on ${name}, whatever you paid them` };
  const v = Math.min(60, (home ? -60 : -130 + 0.9 * TOWNS[i].income) + 110 * (Math.min(1.8, r) - 1) + 1.5 * st + (ally ? 70 : 0));
  return { v, why: v >= 0 ? (home ? 'They will not leave a friend under siege' : `They have thought of ${name} themselves`) : r < 1.2 ? `${name} would be a hard march for them` : 'Their armies have other business' };
}
/** What going to war with c on another's account would mean to a power. */
function warWorth(state, me, c) {
  if (state.rel[me][c] === 'ally') return { v: -2500, why: `${the(c, true)} ${FACTIONS[c].plural ? 'are' : 'is'} their ally` };
  if (state.truce[me][c] > 0) return { v: -900, why: `They have sworn peace with ${the(c)}` };
  const odds = R.factionStrength(state, c) / (R.factionStrength(state, me) + 1), busy = powers(state).filter((x) => x !== c && R.atWar(state, me, x)).length;
  const prey = weakSpot(state, me, c), v = -80 - 260 * Math.min(2.5, odds) - 5 * state.standing[me][c] - 220 * busy + (prey > 1 ? 160 : prey === 0 ? -260 : 0);
  return { v, why: prey === 0 ? `They have no border with ${the(c)}` : v > 0 ? `They have their own quarrel with ${the(c)}` : odds > 1.1 ? `They fear ${the(c)}` : busy ? 'They have a war on their hands already' : `A war with ${the(c)} would cost them dear` };
}
/**
 * What a treaty is worth to one side: `both` sworn by both, `get` the terms that come to it, `pay` those it must keep.
 * Returns { score, no, parts: [{ v, why }] }: `no` is a reason for which nothing would make it sign.
 */
export function weigh(state, me, you, { both = [], get = [], pay = [] }) {
  const parts = [], add = (v, why) => { if (Math.round(v)) parts.push({ v: Math.round(v), why }); }, st = state.standing[me][you];
  const war = R.atWar(state, me, you), after = !war || both.includes('peace'), mine = R.factionStrength(state, me), yours = R.factionStrength(state, you), force = yours / (mine + 1);
  let no = null;
  if (!after && (both.length || get.length || pay.length)) no = 'There is a war on. Nothing can be sworn until there is peace';
  if (both.includes('peace')) {
    const p = R.peaceScore(state, you, me);
    add(clamp(p * 10, -1500, 900), p > 25 ? 'The war goes badly for them' : p > 0 ? 'They are tired of the war' : state.warTurns[me][you] < 4 ? 'The war is young, and looks winnable to them' : 'The war still looks winnable to them');
  }
  if (both.includes('alliance')) {
    const common = powers(state).some((c) => c !== me && c !== you && R.atWar(state, me, c) && R.atWar(state, you, c)), entangled = powers(state).some((c) => c !== you && state.rel[me][c] === 'ally' && R.atWar(state, you, c));
    add(clamp(R.allianceScore(state, you, me) * 10, -1200, 60), st < 0 ? 'They do not trust you' : st < 30 ? 'They do not know you well enough to fight for you' : 'They count you a friend');
    if (common) add(20, 'You share an enemy');
    if (R.leadingPower(state) === you) add(-250, 'You are grown too great to need friends');
    if (entangled) no = 'You are at war with an ally of theirs';
    if (st < -25) no = 'They would sooner ally with a wolf';
  } else if (both.includes('pact')) {
    // sworn peace: welcome to the weaker, and a nuisance to one with its eye on a border town
    const prey = weakSpot(state, me, you);
    add(clamp(3 * st + 60 * (force - 1) + 20, -400, 60) - (prey > 1.2 && force < 1 ? 220 : 0), prey > 1.2 && force < 1 ? 'They have an eye on your border towns' : st < -10 ? 'They do not trust you' : force > 1.1 ? 'They would rather not have you for an enemy' : 'A quiet border suits them');
  }
  if (both.includes('trade')) add(clamp(40 + 4 * st, -300, 60), st < -10 ? 'They will not have your merchants in their streets' : 'Trade would fill their markets');
  for (const [list, sign] of [[get, 1], [pay, -1]]) for (const t of list) {
    if (t.kind === 'gold') { if (sign > 0) add(wealth(state, me, t.n), `${t.n} in hand`); else { add(-t.n * 1.15, `You ask ${t.n} of them`); if (t.n > state.treasury[me]) no = 'They have not got that much money'; } }
    if (t.kind === 'tribute') { if (sign > 0) add(wealth(state, me, t.n * TRIBUTE_SEASONS * 0.75), `${t.n} a season`); else { add(-t.n * TRIBUTE_SEASONS * 1.1, `You ask ${t.n} a season of them`); if (t.n > Math.max(10, 0.4 * R.ledger(state, me).income)) no = 'They could not raise that much every season'; } }
    if (t.kind === 'town') add(townWorth(state, t.i, me, sign > 0, you), sign > 0 ? `${TOWNS[t.i].name} would be theirs` : `They would lose ${TOWNS[t.i].name}`);
    if (t.kind === 'march') { if (sign > 0) add(state.towns[t.i].owner === me ? 260 : 110, `You would march on ${TOWNS[t.i].name}`); else { const w = marchWorth(state, me, you, t.i); if (w.no) no = w.no; else add(w.v, w.why); } }
    if (t.kind === 'war') { if (sign > 0) add(120 + 260 * Math.min(1.5, yours / (R.factionStrength(state, t.c) + 1)), `You would join them against ${the(t.c)}`); else { const w = warWorth(state, me, t.c); add(w.v, w.why); } }
  }
  // a power that dislikes you drives a harder bargain when something is asked of it
  if (pay.length && st < 0) add(-parts.filter((p) => p.v < 0).reduce((s, p) => s - p.v, 0) * Math.min(0.5, -st / 150), 'They do not like you');
  const sold = state.ceded?.[me];
  if (!both.includes('peace') && sold !== undefined && state.turn - sold < 20 && pay.some((t) => t.kind === 'town')) no = 'They have parted with one town lately, and will not make a habit of it';
  if (!war && pay.some((t) => t.kind === 'town') && R.townsOf(state, you).length > 6) no = 'You are large enough already. No sum would tempt them';
  if (pay.filter((t) => t.kind === 'town').length > (both.includes('peace') ? 2 : 1)) no = 'They will not carve themselves up for anyone';
  if (!parts.length && !no) no = 'There is nothing in it';
  return { score: parts.reduce((s, p) => s + p.v, 0), no, parts: parts.sort((x, y) => Math.abs(y.v) - Math.abs(x.v)) };
}
/** What an offer is worth to the one it is put to. */
export const answer = (state, o) => weigh(state, o.b, o.a, { both: o.both, get: o.give, pay: o.ask });
export const accepts = (state, o) => { const w = answer(state, o); return !w.no && w.score >= 0; };

/** Drop from an offer whatever no longer makes sense (after a term is changed, or a season has gone by). */
export function tidyOffer(state, o) {
  const open = openTerms(state, o.a, o.b);
  o.both = o.both.filter((k) => open[k]);
  if (o.both.includes('alliance')) o.both = o.both.filter((k) => k !== 'pact' && k !== 'trade'); // (an alliance is both, and more)
  for (const [side, giver, taker] of [['give', o.a, o.b], ['ask', o.b, o.a]]) o[side] = o[side].filter((t) => (t.kind === 'gold' ? t.n > 0 && t.n <= Math.max(0, state.treasury[giver]) : t.kind === 'tribute' ? t.n > 0 && !(state.treaties || []).some((x) => x.kind === 'tribute' && x.a === giver && x.b === taker) : t.kind === 'town' ? townsToCede(state, giver).includes(t.i)  : t.kind === 'march' ? marchesToAsk(state, giver, taker).includes(t.i) : warsToJoin(state, giver, taker).includes(t.c)));
  for (const side of ['give', 'ask']) { const m = o[side].filter((t) => t.kind === 'march'); if (m.length > 1) o[side] = o[side].filter((t) => t.kind !== 'march' || t === m[m.length - 1]); } // (one army, one errand)
  return o;
}
/** Put a treaty into force. */
export function strike(state, o) {
  const { a, b } = o, bare = !o.both.length && !o.ask.length;
  const worthToB = answer(state, o).score;
  if (o.both.includes('peace')) R.makePeace(state, a, b);
  for (const [list, giver, taker] of [[o.give, a, b], [o.ask, b, a]]) for (const t of list) {
    if (t.kind === 'gold') { state.treasury[giver] -= t.n; state.treasury[taker] += t.n; }
    if (t.kind === 'tribute') state.treaties.push({ kind: 'tribute', a: giver, b: taker, n: t.n, left: TRIBUTE_SEASONS });
    if (t.kind === 'march') state.treaties.push({ kind: 'march', a: giver, b: taker, i: t.i, left: MARCH_SEASONS });
    if (t.kind === 'town' && state.towns[t.i].owner === giver) { R.cede(state, t.i, taker); state.truce[a][b] = state.truce[b][a] = Math.max(state.truce[a][b], 8); }
  }
  if (o.both.includes('trade') && !R.treatyOf(state, 'trade', a, b)) { state.treaties.push({ kind: 'trade', a, b }); R.note(state, `${the(a, true)} and ${the(b)} open their markets to each other.`, a === PLAYER || b === PLAYER ? 'good' : ''); }
  if (o.both.includes('pact')) { state.truce[a][b] = state.truce[b][a] = PACT_SEASONS; R.note(state, `${the(a, true)} and ${the(b)} swear to keep the peace for ${PACT_SEASONS / 4} years.`, a === PLAYER || b === PLAYER ? 'good' : ''); }
  if (o.both.includes('alliance')) R.makeAlliance(state, a, b);
  for (const [list, giver, taker] of [[o.give, a, b], [o.ask, b, a]]) for (const t of list) if (t.kind === 'war' && state.alive[t.c] && !R.atWar(state, giver, t.c)) { R.declareWar(state, giver, t.c); R.shift(state, taker, giver, 15, 'You joined our war'); }
  // generosity is remembered, and so is a hard bargain
  if (worthToB > 40) R.shift(state, b, a, Math.min(bare ? 20 : 12, worthToB / 14), bare ? 'You sent us gifts' : 'You dealt generously with us');
  else if (!o.both.includes('peace')) R.shift(state, b, a, 3, 'We have dealt together');
  if (a !== PLAYER && b === PLAYER) R.shift(state, a, b, 3, 'We have dealt together');
}

// ---------- finding terms ----------
const round = (n) => Math.ceil(n / 10) * 10;
/**
 * Money that would bring a power to sign: the least that one side must add for the other to find an offer worth its while.
 * Returns a new offer, or null if no sum within reach would do it. `spare` = the share of a treasury that may go on it.
 */
export function sweeten(state, o, spare = 1) {
  const w = answer(state, o), from = { ...o, both: [...o.both], give: o.give.map((t) => ({ ...t })), ask: o.ask.map((t) => ({ ...t })) };
  if (w.no) return null;
  if (w.score >= 0) return from;
  // first ask for less, then put money down, then so much a season
  for (const kind of ['tribute', 'gold']) while (true) { const t = from.ask.find((x) => x.kind === kind), v = answer(state, from); if (!t || v.score >= 0) break; t.n -= 10; if (t.n <= 0) from.ask.splice(from.ask.indexOf(t), 1); }
  if (accepts(state, from)) return from;
  const have = Math.floor((state.treasury[o.a] * spare) / 10) * 10, purse = from.give.find((t) => t.kind === 'gold');
  const base = { ...from, give: from.give.filter((t) => t.kind !== 'gold') }, withGold = (n) => ({ ...base, give: n > 0 ? [...base.give, { kind: 'gold', n }] : base.give });
  if (accepts(state, withGold(have))) {
    let lo = purse?.n || 0, hi = have;
    while (hi - lo > 10) { const mid = round((lo + hi) / 2); if (mid >= hi) break; if (accepts(state, withGold(mid))) hi = mid; else lo = mid; }
    return withGold(hi);
  }
  if (!from.give.some((t) => t.kind === 'tribute') && !(state.treaties || []).some((x) => x.kind === 'tribute' && x.a === o.a && x.b === o.b)) {
    const most = Math.floor((0.3 * R.ledger(state, o.a).income) / 10) * 10;
    for (let n = 10; n <= most; n += 10) { const t = { ...withGold(have), give: [...withGold(have).give, { kind: 'tribute', n }] }; if (accepts(state, t)) return t; }
  }
  return null;
}
/** An offer on these terms that both powers would put their names to, with whatever money has to change hands; or null. */
export function bargain(state, a, b, both, { ask = [], give = [], spare = 0.5 } = {}) {
  const o = tidyOffer(state, { a, b, both: [...both], give: [...give], ask: [...ask] });
  if (!o.both.length && !o.ask.length && !o.give.length) return null;
  const mine = (x) => weigh(state, a, b, { both: x.both, get: x.ask, pay: x.give });
  let own = mine(o);
  if (own.no) return null;
  if (own.score < 0) {
    // it will sign, but wants paying for it: as much down as the other could find, and the rest by the season
    const most = Math.floor((state.treasury[b] * 0.4) / 10) * 10, over = Math.floor((0.25 * R.ledger(state, b).income) / 10) * 10;
    const want = round(-own.score * (1 + Math.max(0, state.treasury[a]) / 6000));
    if (want <= most) o.ask.push({ kind: 'gold', n: want });
    else { const n = round(want / (TRIBUTE_SEASONS * 0.75)); if (n > over) return null; o.ask.push({ kind: 'tribute', n }); }
    own = mine(o);
    if (own.no || own.score < -10) return null;
    return o;
  }
  if (b === PLAYER) {
    // what would tempt the player is guessed at from what would tempt a power in Rome's place
    const w = answer(state, o);
    if (w.no) return null;
    if (w.score >= 0) return o;
  }
  const better = sweeten(state, o, spare);
  if (better && mine(better).score >= 0) return better;
  // a power with its back to the wall signs away a town, the one it would miss least
  if (both.includes('peace')) for (const i of townsToCede(state, a).sort((x, y) => townWorth(state, y, a, false, b) - townWorth(state, x, a, false, b))) {
    const t = sweeten(state, { ...o, give: [...o.give.filter((x) => x.kind !== 'gold' && x.kind !== 'tribute'), { kind: 'town', i }] }, spare);
    if (t && mine(t).score >= 0) return t;
  }
  return null;
}

/** Peace, on the best terms a power thinks it can get: a victor asks for a town first, its own lost ones before any other. */
export function peaceTerms(state, a, b) {
  const p = R.peaceScore(state, a, b);
  if (p > 15 && b !== PLAYER || p > 35) for (const i of townsToCede(state, b).filter((n) => state.towns[n].origin === a || state.towns[n].siege?.by === a || NEIGHBOURS[n].some((m) => state.towns[m.to].owner === a)).sort((x, y) => townWorth(state, y, a, true, b) - townWorth(state, x, a, true, b)).slice(0, 4)) {
    const o = { a, b, both: ['peace'], give: [], ask: [{ kind: 'town', i }] }, w = answer(state, o);
    if (!w.no && w.score >= (b === PLAYER ? -200 : 0) && weigh(state, a, b, { both: o.both, get: o.ask, pay: [] }).score >= 0) return o;
  }
  return bargain(state, a, b, ['peace']);
}
/** A town that a would buy from b, or sell to it, at a price that suits both; or null. */
export function townDeal(state, a, b) {
  const buy = townsToCede(state, b).filter((n) => NEIGHBOURS[n].some((m) => state.towns[m.to].owner === a)).map((i) => ({ i, v: townWorth(state, i, a, true, b) + townWorth(state, i, b, false, a) })).sort((x, y) => y.v - x.v)[0];
  return buy && buy.v > -300 ? bargain(state, a, b, [], { ask: [{ kind: 'town', i: buy.i }], spare: 0.6 }) : null;
}
/** What a treaty does to a power's purse: { now, season, before, short }. `short` = in how many seasons it runs out of money, if it does before the tribute ends. */
export function purse(state, f, o) {
  const mine = o.a === f ? o.give : o.ask, theirs = o.a === f ? o.ask : o.give, of = (l, k) => l.find((t) => t.kind === k)?.n || 0;
  const now = of(theirs, 'gold') - of(mine, 'gold'), before = R.ledger(state, f).net, season = before + of(theirs, 'tribute') - of(mine, 'tribute'), left = state.treasury[f] + now;
  const n = season < 0 ? Math.floor(left / -season) : Infinity;
  return { now, before, season, short: of(mine, 'tribute') && n < TRIBUTE_SEASONS ? Math.max(0, n) : null };
}

// ---------- words ----------
/** A treaty term as it would be read out. `mine` = the reader is the one who has to keep it. */
export function termText(t) {
  return t.kind === 'gold' ? `${t.n} in silver` : t.kind === 'tribute' ? `${t.n} a season for ${count(TRIBUTE_SEASONS / 4, 'year')}` : t.kind === 'town' ? TOWNS[t.i].name : t.kind === 'march' ? `an army sent to ${TOWNS[t.i].name} within ${count(MARCH_SEASONS / 4, 'year')}` : `war on ${the(t.c)}`;
}
export const BOTH = {
  peace: { name: 'Peace', text: 'The war ends with things as they stand, and neither marches on the other for two years.' },
  trade: { name: 'Open markets', text: 'Trade between your towns is worth three quarters more to both.' },
  pact: { name: 'Sworn peace', text: `Neither marches on the other for ${PACT_SEASONS / 4} years. Whoever breaks it is remembered for it.` },
  alliance: { name: 'Alliance', text: 'Open markets, passage through each other\'s towns, and each comes when the other is attacked.' },
};
/** Why a power thinks of the player as it does: what is moving it now, and what it remembers. */
export function feelings(state, f) {
  const now = R.drift(state, f, PLAYER).map((d) => ({ why: d.why, v: d.v, now: true }));
  const past = (state.memory?.[f] || []).filter((m) => Math.abs(m.v) - 0.5 * (state.turn - m.turn) > 0.5).map((m) => ({ why: m.why, v: Math.round(Math.sign(m.v) * (Math.abs(m.v) - 0.5 * (state.turn - m.turn))) })).filter((m) => m.v);
  return [...now, ...past.sort((x, y) => Math.abs(y.v) - Math.abs(x.v))];
}
