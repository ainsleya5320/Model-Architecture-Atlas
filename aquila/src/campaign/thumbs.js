// Where each miniature is on the sprite sheets that tools/build-thumbs.mjs makes, and which one a thing on the map or in a panel is shown by.
import { UNITS, FACTIONS, dressOf } from './data.js';
import { GEAR, SLOTS } from './hero.js';

const raisedBy = (kind) => FACTIONS.map((_, f) => f).filter((f) => FACTIONS[f].culture === UNITS[kind].culture);
const CULTURES = ['roman', 'barbarian', 'civilised'], WORKS = ['farms', 'market', 'barracks', 'walls', 'temple'], FACES = 4;
/** Each sheet: its file, the size of a picture, how many to a row, and what is on it in order. */
export const SHEETS = {
  cards: { file: 'cards.webp', w: 120, h: 150, cols: 6, shots: Object.keys(UNITS).flatMap((kind) => raisedBy(kind).map((f) => ({ what: 'unit', kind, f }))) },
  portraits: { file: 'portraits.webp', w: 112, h: 112, cols: 8, shots: FACTIONS.flatMap((_, f) => Array.from({ length: FACES }, (__, i) => ({ what: 'face', f, i }))) },
  armies: { file: 'armies.webp', w: 132, h: 160, cols: 6, shots: FACTIONS.flatMap((_, f) => [false, true].map((led) => ({ what: 'army', f, led }))) },
  towns: { file: 'towns.webp', w: 200, h: 160, cols: 6, shots: CULTURES.flatMap((culture) => [0, 1, 2].flatMap((size) => [0, 1, 2].map((walls) => ({ what: 'town', culture, size, walls })))) },
  gear: { file: 'gear.webp', w: 120, h: 120, cols: 4, shots: SLOTS.flatMap((slot) => GEAR[slot].tiers.map((_, tier) => ({ what: 'gear', slot, tier }))) },
  works: { file: 'works.webp', w: 144, h: 108, cols: 5, shots: CULTURES.flatMap((culture) => WORKS.map((key) => ({ what: 'building', key, culture }))) },
};
/** The troops of a kind as a power dresses them; hired men and captured drill grounds show the people they come from. */
export const cardOf = (kind, f) => { f = dressOf(f); const l = SHEETS.cards.shots, own = l.findIndex((s) => s.kind === kind && s.f === f); return own >= 0 ? own : l.findIndex((s) => s.kind === kind); };
/** A commander keeps his face for life: it goes by his name. */
export const faceOf = (g, f) => { let h = 7; for (const c of g.name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return dressOf(f) * FACES + (h % FACES); };
export const gearOf = (slot, tier) => SHEETS.gear.shots.findIndex((s) => s.slot === slot && s.tier === tier);
export const armyOf = (f, led) => dressOf(f) * 2 + (led ? 1 : 0);
export const townOf = (culture, size, walls) => CULTURES.indexOf(culture) * 9 + size * 3 + walls;
export const workOf = (key, culture) => CULTURES.indexOf(culture) * WORKS.length + WORKS.indexOf(key);
/** How a town looks from afar: villages, towns and cities, by how many live there. */
export const sizeOf = (pop) => (pop < 8500 ? 0 : pop < 13000 ? 1 : 2);
