// A battle made to order: from what is chosen on the quick battle page (src/quick.js) to two armies and the ground they fight on.
// Pure: no page, no drawing.
import { FACTIONS, LOOKS } from '../campaign/data.js';

/** The most men one field can hold, both sides together; past this a battle stops running smoothly. A phone holds fewer. */
export const MOST = { desk: 800, phone: 420 };
export const LEAST = { foes: 40, men: 40 };

export const KINDS = {
  hold: { name: 'Hold a town', walls: true, defend: true },
  storm: { name: 'Storm a town', walls: true, defend: false },
  field: { name: 'Open field', walls: false, defend: null },
};
export const FOES = [1, 2, 3, 4]; // Celts, Carthage, Greeks, frontier tribes (see FACTIONS)
export const WORKS = { ladders: { name: 'Ladders' }, ram: { name: 'A ram', engine: true }, tower: { name: 'Ram and towers', stone: true, engine: true }, stones: { name: 'Ram and stones', engine: true }, all: { name: 'Everything', stone: true, engine: true }, breach: { name: 'Wall down' } };
export const GUARDS = { none: { name: 'Nothing' }, pots: { name: 'Fire pots', engine: true }, all: { name: 'Pots and bolts' }, streets: { name: 'Barricades' }, full: { name: 'Everything' } };
/** Who has brought elephants. (Nobody does to a wall.) */
export const HERDS = { none: { name: 'Nobody' }, theirs: { name: 'They have' }, ours: { name: 'You have' }, both: { name: 'Both sides' } };
export const PLAIN = { kind: 'hold', foe: 1, foes: 300, men: 160, beasts: 'none', walls: 2, works: 'ram', guards: 'full', weather: 'any', terrain: 'any' };

// who turns up, in shares of the whole, and the usual size of each band
const HOSTS = {
  roman: [['legionary', 0.62, 40, 'Cohort'], ['auxiliary', 0.13, 40, 'Auxiliaries'], ['archer', 0.15, 24, 'Archers'], ['cavalry', 0.1, 16, 'Horse']],
  barbarian: [['tribesman', 0.62, 46, 'Warband'], ['noble', 0.16, 36, 'Sworn swords'], ['archer', 0.13, 24, 'Hunters'], ['cavalry', 0.09, 16, 'Riders']],
  civilised: [['levy', 0.45, 44, 'Citizen spears'], ['heavy', 0.27, 40, 'Armoured foot'], ['archer', 0.13, 24, 'Bowmen'], ['slinger', 0.06, 24, 'Slingers'], ['lighthorse', 0.09, 16, 'Light horse']],
};
const NUMERAL = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'], FEWEST = { cavalry: 8, lighthorse: 8, elephant: 6 };

/** `men` soldiers of faction f as units: of the usual sizes while there are few, and bigger ones rather than ever more of them after that. */
export function host(f, men, { most = 12, xp = 0, beasts = false } = {}) {
  const parts = beasts ? [...HOSTS[FACTIONS[f].culture], ['elephant', 0.15, 40, 'Elephants']] : HOSTS[FACTIONS[f].culture], grow = Math.max(1, men / (most * 34)), units = [];
  let left = men;
  parts.forEach(([type, share, size, name], i) => {
    const rest = i ? (type === 'elephant' ? 8 * Math.max(1, Math.min(18, Math.round((men * share) / 8))) : Math.round(men * share)) : 0; /* (eight men to an animal) */ if (!i || rest < (FEWEST[type] || 12)) return;
    const n = Math.max(1, Math.round(rest / (size * grow))); left -= rest;
    for (let k = 0; k < n; k++) units.push({ type, name, men: Math.floor(rest / n) + (k < rest % n ? 1 : 0) });
  });
  const [type, , size, name] = parts[0], n = Math.max(1, Math.round(left / (size * grow))), main = [];
  for (let k = 0; k < n; k++) main.push({ type, name, men: Math.floor(left / n) + (k < left % n ? 1 : 0) });
  const all = [...main, ...units], of = {}, count = {}; for (const u of all) of[u.name] = (of[u.name] || 0) + 1;
  return { name: FACTIONS[f].name, colour: FACTIONS[f].colour, units: all.map((u) => { const k = (count[u.name] = (count[u.name] || 0) + 1); return { ...u, name: of[u.name] > 1 ? `${u.name} ${NUMERAL[k - 1] || k}` : u.name, xp, look: LOOKS[f], fury: u.type === 'tribesman' || u.type === 'noble' }; }) };
}

/** Choices put right: nothing out of range, nothing that does not go together. `most` = men the field holds here. */
export function settle(choice, most = MOST.desk) {
  const c = { ...PLAIN, ...choice }, number = (v, or) => (Number.isFinite(+v) ? Math.round(+v / 10) * 10 : or);
  if (!KINDS[c.kind]) c.kind = PLAIN.kind; if (!FOES.includes(+c.foe)) c.foe = PLAIN.foe; c.foe = +c.foe;
  c.walls = +c.walls === 1 ? 1 : 2; if (!WORKS[c.works] || (WORKS[c.works].stone && c.walls < 2)) c.works = 'ram'; if (!GUARDS[c.guards]) c.guards = PLAIN.guards;
  if (KINDS[c.kind].walls && /ridge|stream/.test(c.terrain)) c.terrain = 'any'; // (no town stands on either)
  if (!HERDS[c.beasts] || KINDS[c.kind].walls) c.beasts = 'none';
  if (GUARDS[c.guards].engine && !WORKS[c.works].engine) c.guards = 'none'; // (pots are for throwing at engines)
  c.foes = Math.max(LEAST.foes, Math.min(most - LEAST.men, number(c.foes, PLAIN.foes))); c.men = Math.max(LEAST.men, Math.min(most - c.foes, number(c.men, PLAIN.men)));
  return c;
}

/** Everything the battle needs that the choices decide: { mine, theirs, attack, moraleBonus, town, storm }. */
export function muster(choice) {
  const c = settle(choice, 1e9), K = KINDS[c.kind], attack = c.kind !== 'hold', nerve = K.walls ? 3 + 5 * c.walls : 0;
  const all = c.works === 'all', works = { ram: +(!!WORKS[c.works].engine), tower: c.works === 'tower' || all ? 2 : 0, mine: +(c.works === 'breach'), onager: c.works === 'stones' ? c.walls : all ? 2 : 0 };
  const has = (...k) => +k.includes(c.guards), ready = { pitch: has('pots', 'all', 'full'), scorpion: has('all', 'full'), barricade: has('streets', 'full') };
  return {
    mine: host(0, c.men, { most: 10, beasts: /ours|both/.test(c.beasts) }), theirs: host(c.foe, c.foes, { most: 14, beasts: /theirs|both/.test(c.beasts) }), attack, moraleBonus: attack ? [0, nerve] : [nerve, 0],
    town: K.walls ? { culture: attack ? FACTIONS[c.foe].culture : 'roman', walls: c.walls } : null,
    storm: K.walls ? { breach: works.mine ? 0.65 : 0, works, defences: ready } : null,
  };
}

/** How the numbers stand, in a few words. */
export function odds(choice) {
  const c = choice, r = c.foes / c.men, times = (x) => { const n = Math.floor(x + 0.25), said = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' }[n] || n; return `${n > x + 0.02 ? 'nearly ' : x > n + 0.1 ? 'more than ' : ''}${said}`; };
  const by = r >= 1.75 ? `They outnumber you ${times(r)} to one.` : r > 1.15 ? 'There are rather more of them than of you.' : r > 0.87 ? 'The numbers are even.' : r > 0.57 ? 'There are rather more of you than of them.' : `You outnumber them ${times(1 / r)} to one.`;
  if (c.kind === 'hold') return `${by} ${r > 6 ? 'The wall will help, but not that much.' : r >= 1.75 ? 'That is what the wall is for.' : 'And you have the wall.'}`;
  if (c.kind === 'storm') return `${by} ${r > 0.87 ? 'And they have the wall.' : 'But they have the wall.'}`;
  return by;
}
