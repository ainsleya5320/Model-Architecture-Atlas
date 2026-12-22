// Affairs of state: matters that come before the player between seasons and want a decision. Each one looks for a place
// it could happen (`find`, which returns what it is about, or null) and offers two or three ways out, with the price of
// each stated. Only the player is troubled with them: the rival powers have clerks for this.
import { rand, pick, note, makeUnit, makeGeneral, townsOf, atWar, generalsOf, generalCap, generalIn, shift, unitsOfFaction } from './rules.js';
import { UNITS, TOWNS, FACTIONS, PLAYER, REBELS, STACK_LIMIT, unitsOf, the, verb } from './data.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const kindName = (u) => UNITS[u.kind].name.toLowerCase();
const free = (state) => townsOf(state, PLAYER).filter((i) => !state.towns[i].siege);
/** Prices grow with the state that has to pay them. */
const price = (state, n) => Math.round((n * (1 + 0.1 * Math.max(0, townsOf(state, PLAYER).length - 2))) / 10) * 10;
const pay = (state, n) => { state.treasury[PLAYER] -= n; };
const calm = (t, n) => { t.unrest = Math.max(0, t.unrest - n); };
const lose = (u, share) => { u.men = Math.max(1, Math.round(u.men * (1 - share))); };
const drill = (u, n) => { u.xp = Math.max(0, Math.min(3, u.xp + n)); };
const powers = (state, test) => FACTIONS.map((_, f) => f).filter((f) => f !== PLAYER && f !== REBELS && state.alive[f] && test(f));
const garrisons = (state, test) => free(state).flatMap((i) => state.towns[i].units.filter(test).map((u) => ({ i, id: u.id })));
const unitIn = (state, { i, id }) => state.towns[i].units.find((u) => u.id === id);

export const AFFAIRS = {
  veterans: {
    find: (s) => pick(s, garrisons(s, (u) => u.xp >= 1.5 && !UNITS[u.kind].role)),
    tell(s, x) {
      const u = unitIn(s, x), name = TOWNS[x.i].name, n = price(s, 110);
      return { title: 'The veterans want their land', text: `The ${kindName(u)} at ${name} has served through more seasons than it was promised. A deputation is standing in the yard, and it is not going away.`, options: [
        { label: 'Give them land', small: 'The town will be quieter with them in it, and the rest will fight the harder.', cost: n, act: () => { pay(s, n); calm(s.towns[x.i], 14); drill(u, 0.5); return `The oldest of the ${kindName(u)} have their farms outside ${name}.`; } },
        { label: 'Promise it for next year', small: 'Costs nothing today. Some of them have heard that before.', act: () => { if (rand(s) < 0.5) { lose(u, 0.25); return `A quarter of the ${kindName(u)} at ${name} walked off in the night.`; } return 'They grumble, and go back to barracks.'; } }] };
    },
  },
  corn: {
    find: (s) => { const l = free(s).filter((i) => s.towns[i].pop > 3000); return l.length ? { i: pick(s, l) } : null; },
    tell(s, x) {
      const t = s.towns[x.i], name = TOWNS[x.i].name, n = price(s, 70);
      return { title: `Corn at ${name}`, text: `The dealers at ${name} are sitting on their grain until the price goes up. The price is going up. So is the noise in the forum.`, options: [
        { label: 'Buy it and hand it out', small: 'The town will bless your name for a season or two.', cost: n, act: () => { pay(s, n); calm(t, 14); return `Cheap bread at ${name}, and quiet streets.`; } },
        { label: 'Break open the granaries', small: 'Fills your purse and their bellies. The dealers will leave, and take their trade with them.', gain: Math.round(n * 0.6), act: () => { pay(s, -Math.round(n * 0.6)); calm(t, 6); t.pop = Math.round(t.pop * 0.94); return `The granaries at ${name} are opened with axes. Some of the best houses in town are up for sale.`; } },
        { label: 'Leave it to the market', small: 'It will settle itself, loudly.', act: () => { t.unrest += 12; return `Bread is dear at ${name}, and there are stones in the street.`; } }] };
    },
  },
  farmers: {
    find: (s) => { const l = free(s).filter((i) => s.towns[i].unrest < 12); return l.length ? { i: pick(s, l) } : null; },
    tell(s, x) {
      const t = s.towns[x.i], name = TOWNS[x.i].name, n = Math.round((TOWNS[x.i].income * 1.4) / 10) * 10;
      return { title: 'A contractor calls', text: `A gentleman with clean hands offers ${n}, today, for the right to collect what ${name} owes. He would rather you did not ask how.`, options: [
        { label: 'Take his money', small: `${name} will hate you for it.`, gain: n, act: () => { pay(s, -n); t.unrest += 16; return `The contractor's men are going from door to door in ${name}.`; } },
        { label: 'Show him the door', small: 'Word gets about, and does you no harm.', act: () => { calm(t, 4); return 'He leaves, still smiling.'; } }] };
    },
  },
  hired: {
    find(s) { const i = free(s).find((k) => s.towns[k].units.length < STACK_LIMIT); if (i === undefined) return null; const foes = powers(s, (f) => atWar(s, f, PLAYER)); const kinds = unitsOf(FACTIONS[PLAYER].culture).filter((k) => UNITS[k].role); return { i, kind: pick(s, kinds), foe: foes.length ? pick(s, foes) : -1 }; },
    tell(s, x) {
      const k = UNITS[x.kind], n = price(s, Math.round(k.cost * 1.25)), foe = x.foe;
      return { title: 'Swords for hire', text: `A band of ${k.men} ${k.role === 'horse' ? 'horsemen' : 'bowmen'} is camped outside ${TOWNS[x.i].name}, between employers. They have done this before, and it shows.`, options: [
        { label: 'Hire them', small: `Seasoned men, ready now at ${TOWNS[x.i].name}. They draw the usual pay after that.`, cost: n, act: () => { pay(s, n); s.towns[x.i].units.push(makeUnit(s, x.kind, k.men, 1.5)); return `The hired ${k.role === 'horse' ? 'horse' : 'bows'} march into ${TOWNS[x.i].name}.`; } },
        { label: 'Send them on their way', small: foe >= 0 ? `${the(foe, true)} may well have work for them.` : 'They will find someone.', act: () => {
          const t = foe >= 0 && s.towns.find((q) => q.owner === foe && !q.siege && q.units.length < STACK_LIMIT), kind = t && unitsOf(FACTIONS[foe].culture).find((q) => UNITS[q].role === k.role);
          if (kind && s.treasury[foe] > 100 && rand(s) < 0.5) { s.treasury[foe] -= 100; t.units.push(makeUnit(s, kind, UNITS[kind].men, 1.5)); return `The hired men have taken service with ${the(foe)}.`; }
          return 'They strike their tents and go.'; } }] };
    },
  },
  clerk: {
    find: (s) => { const l = powers(s, (f) => atWar(s, f, PLAYER)); return l.length ? { f: pick(s, l) } : null; },
    tell(s, x) {
      const n = price(s, 80), f = x.f;
      return { title: 'A clerk with something to sell', text: `A man who copies letters for ${the(f)} has turned up at the back gate. He says he knows where the next blow is meant to fall.`, options: [
        { label: 'Pay him', small: 'He does seem nervous enough to be genuine.', cost: n, act: () => {
          pay(s, n); const p = (s.plans?.[f] || []).filter((q) => q.target !== undefined).sort((a, b) => (s.towns[b.target].owner === PLAYER) - (s.towns[a.target].owner === PLAYER))[0];
          return !p ? `${the(f, true)} ${verb(f, 'have')} no attack in hand, by his account.` : s.towns[p.target].owner === PLAYER ? `${the(f, true)} ${verb(f, 'mean')} to march on ${TOWNS[p.target].name}, gathering at ${TOWNS[p.muster].name}.` : `${the(f, true)} ${verb(f, 'have')} their eyes on ${TOWNS[p.target].name}, not on you.`; } },
        { label: 'Send his head back', small: `${the(f, true)} will take it as a courtesy.`, act: () => { shift(s, f, PLAYER, 5, 'You sent back a traitor'); return `The clerk goes home to ${the(f)}, in part.`; } }] };
    },
  },
  turncoat: {
    find(s) {
      if (generalsOf(s, PLAYER).length >= generalCap(s, PLAYER) + 1) return null;
      const i = free(s).find((k) => s.towns[k].units.some((u) => !u.gen)); if (i === undefined) return null;
      const l = powers(s, (f) => atWar(s, f, PLAYER)).flatMap((f) => generalsOf(s, f).filter((u) => u.gen.cmd >= 2).map((u) => ({ f, id: u.id, i }))); return l.length ? pick(s, l) : null;
    },
    tell(s, x) {
      const u = unitsOfFaction(s, x.f).find((v) => v.id === x.id), g = u.gen, n = price(s, 90 + 60 * g.cmd);
      return { title: `A letter from ${g.name}`, text: `${g.name}, who commands for ${the(x.f)}, feels he has not been appreciated. He wonders whether Rome might appreciate him, and has thought of a figure.`, options: [
        { label: 'Meet his price', small: `A general of ${g.cmd} stars changes sides, at ${TOWNS[x.i].name}. ${the(x.f, true)} will not forgive it.`, cost: n, act: () => { pay(s, n); delete u.gen; const to = s.towns[x.i].units.filter((v) => !v.gen).sort((a, b) => b.men * UNITS[b.kind].power - a.men * UNITS[a.kind].power)[0]; to.gen = { ...g, wins: 0 }; shift(s, x.f, PLAYER, -12, 'You bought one of our generals'); return `${g.name} rides into ${TOWNS[x.i].name} by night, and takes command.`; } },
        { label: 'Let his masters see the letter', small: 'They may deal with him for you.', act: () => { if (rand(s) < 0.5) { delete u.gen; return `${the(x.f, true)} ${verb(x.f, 'have')} had ${g.name} put to death.`; } return `${the(x.f, true)} ${verb(x.f, 'take')} the letter for a forgery.`; } }] };
    },
  },
  bandits: {
    find(s) { const l = garrisons(s, (u) => u.men >= UNITS[u.kind].men * 0.6 && UNITS[u.kind].role !== 'bows' && !u.gen); return l.length ? pick(s, l) : null; },
    tell(s, x) {
      const u = unitIn(s, x), t = s.towns[x.i], name = TOWNS[x.i].name, n = price(s, 60);
      return { title: `Bandits on the roads by ${name}`, text: `Nobody has come in to market at ${name} for three weeks, and one cart came in without its driver.`, options: [
        { label: `Send the ${kindName(u)}`, small: 'It will cost some men. The rest will have learned something, and there will be loot.', gain: n, act: () => { const was = u.men; lose(u, 0.08 + 0.14 * rand(s)); drill(u, 0.75); pay(s, -n); calm(t, 6); return `The roads by ${name} are clear. ${was - u.men} of the ${kindName(u)} did not come back.`; } },
        { label: 'Pay them to go elsewhere', small: 'They will, for now.', cost: n, act: () => { pay(s, n); return `The bandits by ${name} have come into money.`; } },
        { label: 'It is a local matter', small: 'The locals will see it differently.', act: () => { t.unrest += 12; t.pop = Math.round(t.pop * 0.97); return `The farms round ${name} are emptying.`; } }] };
    },
  },
  refugees: {
    find(s) { const f = powers(s, (g) => !atWar(s, g, PLAYER) && FACTIONS.some((_, h) => h !== g && h !== REBELS && s.alive[h] && atWar(s, g, h))), l = free(s); return f.length && l.length ? { i: pick(s, l), f: pick(s, f), n: 400 + 100 * Math.floor(rand(s) * 8) } : null; },
    tell(s, x) {
      const t = s.towns[x.i], name = TOWNS[x.i].name;
      return { title: `Strangers at the gates of ${name}`, text: `${x.n} people from the lands of ${the(x.f)} have walked here to get away from the war. They have handcarts, children and one goat.`, options: [
        { label: 'Open the gates', small: `${name} grows by ${x.n}. Its people will complain, and ${the(x.f)} will be grateful.`, act: () => { t.pop += x.n; t.unrest += 8; shift(s, x.f, PLAYER, 8, 'You took in our people'); return `${name} makes room.`; } },
        { label: 'Take only the able men', small: 'They fill the gaps in the garrison. The rest go on.', act: () => { let k = Math.round(x.n * 0.05), was = k; for (const u of t.units) { const add = Math.min(k, UNITS[u.kind].men - u.men); u.men += add; k -= add; } shift(s, x.f, PLAYER, -4, 'You picked over our people like cattle'); return was - k ? `${was - k} of them are under arms at ${name} by nightfall.` : `The garrison of ${name} has no gaps to fill.`; } },
        { label: 'Turn them away', small: `${the(x.f, true)} will hear of it.`, act: () => { shift(s, x.f, PLAYER, -6, 'You turned away our people'); return 'They go on down the road. The goat stays.'; } }] };
    },
  },
  omens: {
    find(s) { const l = free(s).filter((i) => generalIn(s.towns[i].units)); return l.length ? { i: pick(s, l) } : null; },
    tell(s, x) {
      const t = s.towns[x.i], g = generalIn(t.units).gen, name = TOWNS[x.i].name, n = price(s, 50);
      return { title: 'The chickens will not eat', text: `The sacred chickens at ${name} have refused their corn. ${g.name} is for drowning them. The priests are for a large and expensive sacrifice.`, options: [
        { label: 'Hold the sacrifice', small: 'The town will feel better, and the priests will feel much better.', cost: n, act: () => { pay(s, n); calm(t, 10); return `The gods are content at ${name}, or at any rate the priests are.`; } },
        { label: 'If they will not eat, let them drink', small: 'The men will either love it or talk of nothing else until something goes wrong.', act: () => { if (rand(s) < 0.5) { for (const u of t.units) drill(u, 0.25); return `The garrison of ${name} thinks it the best thing ${g.name} ever did.`; } t.unrest += 12; return `${name} is waiting for the sky to fall.`; } }] };
    },
  },
  builder: {
    find: (s) => { const l = free(s).filter((i) => s.towns[i].build && s.towns[i].build.left >= 2); return l.length ? { i: pick(s, l) } : null; },
    tell(s, x) {
      const t = s.towns[x.i], name = TOWNS[x.i].name, n = price(s, 60);
      return { title: 'A Greek with a crane', text: `An engineer passing through ${name} has looked over the works there and laughed. He says he could save you a season.`, options: [
        { label: 'Hire him', small: 'The building will be done a season sooner.', cost: n, act: () => { pay(s, n); if (t.build) t.build.left--; return `The works at ${name} go up as if by themselves.`; } },
        { label: 'Our own men will manage', small: 'As they have been telling you.', act: () => `The engineer leaves ${name}, still laughing.` }] };
    },
  },
};

/** Is there something for the player to decide this season? Returns { id, x } or null. */
export function nextAffair(state) {
  const A = (state.affairs ||= { last: state.turn, seen: {} });
  if (state.over || !state.alive[PLAYER] || state.turn < 3 || state.turn - A.last < 2 || rand(state) > 0.34) return null;
  const ids = Object.keys(AFFAIRS).filter((id) => state.turn - (A.seen[id] ?? -99) >= 14);
  while (ids.length) { const id = ids.splice(Math.floor(rand(state) * ids.length), 1)[0], x = AFFAIRS[id].find(state); if (x) { A.last = A.seen[id] = state.turn; return { id, x }; } }
  return null;
}
/** The matter in words, with its options; those the treasury cannot cover are marked. */
export function describe(state, a) {
  const d = AFFAIRS[a.id].tell(state, a.x);
  for (const o of d.options) o.off = o.cost > 0 && state.treasury[PLAYER] < o.cost;
  return d;
}
export function settle(state, a, k) {
  const o = describe(state, a).options[k];
  if (!o || o.off) return null;
  const text = cap(o.act());
  note(state, text, '', a.x.i ?? -1);
  return text;
}
