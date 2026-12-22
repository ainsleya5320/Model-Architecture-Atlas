// Checks the provinces: every town stands in its own, each is one the map can show, and the borders join real neighbours.
import sharp from 'sharp';
import { TOWNS, MAP, PROVINCES, WILDS, FACTIONS, UNITS, BUILDINGS } from '../src/campaign/data.js';
import { BORDERS } from '../src/campaign/borders.js';
import { SHEETS, cardOf, armyOf, townOf, workOf, faceOf } from '../src/campaign/thumbs.js';
import * as R from '../src/campaign/rules.js';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const { data, info } = await sharp(new URL('../src/assets/provinces.png', import.meta.url).pathname).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
check('the picture of the provinces is the size of the map', info.width === MAP.w && info.height === MAP.h);
const at = (x, y) => data[Math.round(y) * MAP.w + Math.round(x)] / 8 - 1, seen = new Set(data);
check('every cell is sea, a town’s or nobody’s', [...seen].every((v) => v % 8 === 0 && v / 8 - 1 <= WILDS), `${seen.size} kinds`);
const lost = TOWNS.filter((t, i) => { for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (at(t.x + x, t.y + y) === i) return false; return true; });
check('every town stands in its own province', !lost.length, lost.map((t) => t.name).join(', '));
check('every province has a name of its own', new Set(PROVINCES).size === TOWNS.length);
check('borders run between real provinces', BORDERS.every(([a, b, s]) => a < b && a < WILDS + 1 && (b <= WILDS || b === 255) && s.split(' ').length >= 4 && s.split(' ').every((v) => v >= 0 && v <= MAP.w)));
check('every province has a border', TOWNS.every((_, i) => BORDERS.some(([a, b]) => a === i || b === i)));
// a picture for everything the campaign can show
const has = (sheet, n) => Number.isInteger(n) && n >= 0 && n < SHEETS[sheet].shots.length, none = [];
const s = R.newCampaign(4);
FACTIONS.forEach((F, f) => {
  for (const k of Object.keys(UNITS)) if (!has('cards', cardOf(k, f))) none.push(`${k} of ${F.name}`);
  for (const led of [false, true]) if (!has('armies', armyOf(f, led))) none.push(`army of ${F.name}`);
  for (let z = 0; z < 3; z++) for (let w = 0; w <= 2; w++) if (!has('towns', townOf(F.culture, z, w))) none.push(`town ${F.culture} ${z} ${w}`);
  for (const b of Object.keys(BUILDINGS)) if (!has('works', workOf(b, F.culture))) none.push(`${b} ${F.culture}`);
  for (const u of R.generalsOf(s, f)) if (!has('portraits', faceOf(u.gen, f))) none.push(u.gen.name);
});
check('there is a picture for every unit, army, town, building and commander', !none.length, none.slice(0, 6).join('; '));
for (const [name, S] of Object.entries(SHEETS)) { const m = await sharp(new URL(`../src/assets/${name}.webp`, import.meta.url).pathname).metadata(); check(`${name}.webp holds ${S.shots.length} pictures`, m.width === S.w * S.cols && m.height === S.h * Math.ceil(S.shots.length / S.cols)); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
