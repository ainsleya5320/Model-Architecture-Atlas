// Checks the lands of the towns: every town stands in its own, the towns of a province lie together, no road runs through another's gates, and the borders join real neighbours.
import sharp from 'sharp';
import { TOWNS, TOWNS_OF, ROUTES, PATHS, WAYPOINTS, MAP, PROVINCES, WILDS, FACTIONS, UNITS, BUILDINGS } from '../src/campaign/data.js';
import { BORDERS } from '../src/campaign/borders.js';
import { SHEETS, cardOf, townOf, workOf, faceOf } from '../src/campaign/thumbs.js';
import * as R from '../src/campaign/rules.js';
let bad = 0; const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, more); };
const { data, info } = await sharp(new URL('../src/assets/provinces.png', import.meta.url).pathname).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
check('the picture of the provinces is the size of the map', info.width === MAP.w && info.height === MAP.h);
const at = (x, y) => data[Math.round(y) * MAP.w + Math.round(x)] / 2 - 1, seen = new Set(data), cells = new Array(TOWNS.length).fill(0); for (const v of data) if (v && v / 2 <= TOWNS.length) cells[v / 2 - 1]++;
check('every cell is sea, a town’s or nobody’s', [...seen].every((v) => v % 2 === 0 && (v === 0 || v === 240 || v / 2 <= TOWNS.length)), `${seen.size} kinds`);
const lost = TOWNS.filter((t, i) => { for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (at(t.x + x, t.y + y) === i) return false; return true; });
check('every town stands on its own land', !lost.length, lost.map((t) => t.name).join(', '));
check('every province has a name of its own', new Set(PROVINCES).size === PROVINCES.length);
check('every province has one to five towns, and one chief city', TOWNS_OF.every((l) => l.length >= 1 && l.length <= 5 && l.filter((i) => TOWNS[i].chief).length === 1));
check('no town is left with a mere speck of land', cells.every((n) => n > 60), `least ${Math.min(...cells)} cells, ${TOWNS[cells.indexOf(Math.min(...cells))].name}`);
const joined = (l) => { const got = new Set([l[0]]); for (let k = 0; k < l.length; k++) for (const [a, b] of BORDERS) { if (got.has(a) && l.includes(b)) got.add(b); if (got.has(b) && l.includes(a)) got.add(a); } for (const r of ROUTES) for (let k = 0; k < 2; k++) { if (got.has(r.a) && l.includes(r.b)) got.add(r.b); if (got.has(r.b) && l.includes(r.a)) got.add(r.a); } return got.size === l.length; };
check('the towns of a province lie together', TOWNS_OF.every(joined), TOWNS_OF.map((l, p) => (joined(l) ? '' : PROVINCES[p])).filter(Boolean).join(', '));
const through = ROUTES.flatMap((r, i) => (r.sea ? [] : TOWNS.filter((t, n) => n !== r.a && n !== r.b && PATHS[i].pts.some((p) => Math.hypot(p.x - t.x, p.y - t.y) < 8)).map((t) => `${TOWNS[r.a].name}-${TOWNS[r.b].name} by ${t.name}`)));
check('no road runs through a town it is not for', !through.length, through.join('; '));
check('no halt lies under the walls of a town', WAYPOINTS.every((w) => TOWNS.every((t) => Math.hypot(w.x - t.x, w.y - t.y) > 10)));
{ const got = new Set([0]); for (let k = 0; k < 40; k++) for (const r of ROUTES) { if (got.has(r.a)) got.add(r.b); if (got.has(r.b)) got.add(r.a); } check('every town can be marched or sailed to', got.size === TOWNS.length); }
check('borders run between real provinces', BORDERS.every(([a, b, s]) => a < b && (a < TOWNS.length || a === WILDS) && (b < TOWNS.length || b >= WILDS) && s.split(' ').length >= 4 && s.split(' ').every((v) => v >= 0 && v <= MAP.w)));
check('every town has a border', TOWNS.every((_, i) => BORDERS.some(([a, b]) => a === i || b === i)));
// a picture for everything the campaign can show
const has = (sheet, n) => Number.isInteger(n) && n >= 0 && n < SHEETS[sheet].shots.length, none = [];
const s = R.newCampaign(4);
FACTIONS.forEach((F, f) => {
  for (const k of Object.keys(UNITS)) if (!has('cards', cardOf(k, f))) none.push(`${k} of ${F.name}`);
  for (let z = 0; z < 3; z++) for (let w = 0; w <= 2; w++) if (!has('towns', townOf(F.culture, z, w))) none.push(`town ${F.culture} ${z} ${w}`);
  for (const b of Object.keys(BUILDINGS)) if (!has('works', workOf(b, F.culture))) none.push(`${b} ${F.culture}`);
  for (const u of R.generalsOf(s, f)) if (!has('portraits', faceOf(u.gen, f))) none.push(u.gen.name);
});
check('there is a picture for every unit, army, town, building and commander', !none.length, none.slice(0, 6).join('; '));
for (const [name, S] of Object.entries(SHEETS)) { const m = await sharp(new URL(`../src/assets/${name}.webp`, import.meta.url).pathname).metadata(); check(`${name}.webp holds ${S.shots.length} pictures`, m.width === S.w * S.cols && m.height === S.h * Math.ceil(S.shots.length / S.cols)); }
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
