// Bands that come over the border while he has a command: they sit on a road near one of his towns, live off the country,
// and go home with it unless somebody stops them. Pure rules: nothing here touches the screen.
import * as R from '../campaign/rules.js';
import { TOWNS, LINKS, PLAYER, REBELS, REPUBLIC, isTown } from '../campaign/data.js';

/** Who comes, by where he is: what they are called, whose men they look like, and what they are made of (the best come last). */
const BANDS = {
  cisalpine: { name: 'Alpine raiders', kinds: ['warband', 'warband', 'hunters', 'warband', 'swords', 'riders'] },
  sicily: { name: 'Runaway slaves', kinds: ['warband', 'warband', 'hunters', 'warband', 'warband', 'swords'] },
  spain: { name: 'Lusitanian raiders', kinds: ['javelins', 'warband', 'javelins', 'swords', 'warband', 'riders'] },
  narbo: { name: 'Gallic raiders', kinds: ['warband', 'warband', 'swords', 'riders', 'hunters', 'swords'] },
  africa: { name: 'Numidian raiders', kinds: ['lancers', 'javelins', 'lancers', 'javelins', 'levy', 'lancers'] },
  hispania: { name: 'Lusitanian raiders', kinds: ['javelins', 'swords', 'warband', 'javelins', 'riders', 'swords'] },
  macedonia: { name: 'Thracian raiders', kinds: ['falxmen', 'javelins', 'warband', 'falxmen', 'riders', 'javelins'] },
  gaul: { name: 'A Germanic war band', kinds: ['swords', 'warband', 'warband', 'riders', 'swords', 'hunters', 'warband'] },
  east: { name: 'The king’s raiders', kinds: ['heavy', 'bowmen', 'lancers', 'levy', 'armoured', 'heavy', 'levy'] },
  danube: { name: 'Dacian raiders', kinds: ['falxmen', 'warband', 'hunters', 'falxmen', 'riders', 'armoured', 'warband'] },
};
const SHARE = { tribune: 0.5, quaestor: 0.5, legate: 0.58, praetor: 0.62, consul: 0.62 }; // of the strongest force he has in one place
const STAY = 3; // seasons before they have all they can carry
const near = (n) => (isTown(n) ? n : LINKS[n].map((l) => l.to).find(isTown) ?? -1);
export const bandsOf = (state) => state.armies.filter((a) => a.band);

/** The raiders' part of a season: those already here take what they like, or go; and sometimes more come. */
export function raid(state, record) {
  const c = state.career, p = c.post, mine = R.townsOf(state, PLAYER); c.raids ??= [];
  // what became of the ones he knew about
  for (const r of [...c.raids]) if (!state.armies.some((a) => a.id === r.id)) {
    c.raids.splice(c.raids.indexOf(r), 1);
    if (p && R.tally(state).killed > r.killed) { const n = 20 + 15 * r.units; state.treasury[PLAYER] += n; c.pop = Math.min(100, c.pop + 1); c.love = Math.min(100, c.love + 2); R.note(state, `The raiders near ${TOWNS[r.town].name} are broken. What they had taken, ${n} in silver, comes back in their own carts.`, 'good', r.town); record?.(state, `Breaks a raid near ${TOWNS[r.town].name}.`, 'good'); }
  }
  for (const a of bandsOf(state)) {
    const b = a.band, t = state.towns[b.town];
    if (!p || c.split || t?.owner !== PLAYER || state.turn >= b.until) {
      state.armies.splice(state.armies.indexOf(a), 1); c.raids = c.raids.filter((r) => r.id !== a.id);
      if (p && !c.split && t?.owner === PLAYER) { c.auct = Math.max(0, c.auct - 1); R.note(state, `The raiders near ${TOWNS[b.town].name} go home with everything they can drive or carry, and nobody has stopped them. The Senate hears about it from the farmers.`, 'bad', b.town); }
      continue;
    }
    for (const u of a.units) u.mp = 0;
    if (state.turn > b.since) { const n = Math.min(Math.round(state.treasury[PLAYER]), 8 + 6 * a.units.length); state.treasury[PLAYER] -= Math.max(0, n); t.unrest = Math.min(60, (t.unrest || 0) + 4); R.note(state, `Smoke over the farms near ${TOWNS[b.town].name}. The raiders are still there${n > 0 ? `, and ${n} of your silver is not` : ''}.`, 'bad', b.town); }
  }
  // and whether there are more
  if (!p || p.rome || c.split || !mine.length || p.until - state.turn < 2) return;
  const here = bandsOf(state).length, most = p.kind === 'consul' ? 2 : 1;
  if (here >= most || state.turn - (p.raided ?? p.from - 1) < 2 || R.rand(state) > (p.where === 'sicily' ? 0.5 : 0.8)) return;
  const roads = mine.filter((i) => !state.towns[i].siege).flatMap((i) => LINKS[i].filter((l) => !l.sea && !isTown(l.to) && !state.armies.some((a) => a.at === l.to)).map((l) => ({ i, n: l.to, far: LINKS[l.to].map((x) => x.to).filter((x) => x !== i) })));
  if (!roads.length) return;
  // (they come from the side that is not Roman, if there is one)
  const wild = roads.filter((r) => r.far.some((x) => { const t = isTown(x) ? x : near(x); return t < 0 || ![PLAYER, REPUBLIC].includes(state.towns[t].owner); })), r = R.pick(state, wild.length ? wild : roads);
  const stacks = [...mine.map((i) => state.towns[i].units), ...state.armies.filter((a) => a.f === PLAYER).map((a) => a.units)], strong = Math.max(0, ...stacks.map((u) => R.stackStrength(u)));
  const want = strong * (SHARE[p.kind] + 0.06 * ((state.level ?? 1) - 1) + 0.28 * R.rand(state)), B = BANDS[p.where], units = [], from = Math.floor(R.rand(state) * 3);
  for (let k = 0; k < 8 && (units.length < 2 || R.stackStrength(units) < want * 0.93); k++) units.push(R.makeUnit(state, B.kinds[(k + from) % B.kinds.length]));
  units.sort((a, b) => R.unitStrength(b) - R.unitStrength(a)); if (units.length > 2 && R.rand(state) < 0.55) units[0].gen = R.makeGeneral(state, REBELS);
  const a = { id: state.nextId++, f: REBELS, at: r.n, from: r.n, units, band: { name: B.name, town: r.i, since: state.turn, until: state.turn + STAY } };
  state.armies.push(a); p.raided = state.turn; c.raids.push({ id: a.id, town: r.i, units: units.length, killed: R.tally(state).killed });
  R.note(state, `${B.name} on the road near ${TOWNS[r.i].name}: ${units.reduce((n, u) => n + u.men, 0)} of them, driving off cattle. Nobody else is going to deal with it.`, 'bad', r.i);
}
/** Whether a band now thinks it can have the town itself: one without walls, and with too few men in it. */
export const tempted = (state, a) => { const t = state.towns[a.band.town]; return state.turn > a.band.since && t.owner === PLAYER && !t.siege && !t.b.walls && R.stackStrength(a.units) > R.stackStrength(t.units) * 1.15; };
