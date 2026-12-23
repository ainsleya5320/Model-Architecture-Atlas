// Static campaign data: the map, the powers on it, what they can raise and build.

import { ROADS } from './roads.js';

export const MAP = { w: 1100, h: 800 };
const px = (lon, lat) => [(lon + 13) * 22.5, (58 - lat) * 30];

export const PLAYER = 0, REBELS = 5;

/** culture decides which troops a power raises and how they look and fight on the field */
export const FACTIONS = [
  { name: 'Rome', people: 'Roman', colour: '#ad2a21', culture: 'roman', capital: 0 },
  { name: 'Celtic Tribes', plural: true, people: 'Celtic', colour: '#1f7a6c', culture: 'barbarian', capital: 4 },
  { name: 'Carthage', people: 'Carthaginian', colour: '#84468a', culture: 'civilised', capital: 7 },
  { name: 'Greek Cities', plural: true, people: 'Greek', colour: '#2f5fa8', culture: 'civilised', capital: 12 },
  { name: 'Frontier Tribes', plural: true, people: 'Frontier', colour: '#96601f', culture: 'barbarian', capital: 16 },
  { name: 'Rebels', plural: true, people: 'Rebel', colour: '#6b665c', culture: 'barbarian', capital: -1 },
];

// name, longitude, latitude, starting owner, base income, starting strength, description
const T = [
  ['Roma', 12.5, 41.9, 0, 95, 21, 'Latium · Seat of the Senate'], ['Brundisium', 17.94, 40.64, 0, 65, 14, 'Apulia · Adriatic harbour'],
  ['Mediolanum', 9.19, 45.46, 1, 83, 34, 'Cisalpine Gaul · Po valley'], ['Massilia', 5.37, 43.3, 3, 86, 42, 'Provence · Trading port'],
  ['Lutetia', 2.35, 48.86, 1, 109, 62, 'Gaul · Seine valley'], ['Burdigala', -0.57, 44.84, 1, 74, 36, 'Aquitania · River port'],
  ['Londinium', -0.1, 51.51, 1, 110, 51, 'Britannia · Thames estuary'], ['Carthago', 10.32, 36.85, 2, 132, 69, 'Africa · Maritime capital'],
  ['Gades', -6.28, 36.53, 2, 98, 46, 'Baetica · Atlantic port'], ['Tarraco', 1.25, 41.12, 2, 82, 41, 'Hispania · Coastal plains'],
  ['Olisipo', -9.14, 38.72, 1, 65, 39, 'Lusitania · Tagus estuary'], ['Syracusae', 15.29, 37.07, 3, 90, 36, 'Sicilia · Fortified harbour'],
  ['Athenae', 23.73, 37.98, 3, 116, 63, 'Attica · Aegean port'], ['Byzantium', 28.97, 41, 3, 134, 62, 'Thrace · Bosporus crossing'],
  ['Pella', 22.52, 40.76, 3, 70, 43, 'Macedonia · Lowland plain'], ['Salona', 16.48, 43.54, 4, 76, 32, 'Dalmatia · Eastern Adriatic'],
  ['Sarmizegetusa', 23.31, 45.62, 4, 92, 48, 'Dacia · Mountain fortress'], ['Vindobona', 16.37, 48.21, 4, 75, 42, 'Danube · Northern frontier'],
  ['Mogontiacum', 8.27, 50, 4, 89, 47, 'Germania · Rhine crossing'], ['Cirta', 6.61, 36.37, 2, 73, 44, 'Numidia · Upland city'],
  ['Ancyra', 32.86, 39.93, 3, 98, 44, 'Galatia · High plateau'], ['Olbia', 31.91, 46.69, 4, 95, 52, 'Pontus · Black Sea port'],
  ['Lugdunum', 4.83, 45.76, 1, 87, 43, 'Gaul · Rhône valley'], ['Eboracum', -1.08, 53.96, 1, 66, 37, 'Britannia · Vale of York'],
];
/** What each town's province is called (the ground it holds: see borders.js), and the number that stands for land nobody holds. */
export const PROVINCES = ['Latium', 'Apulia', 'Cisalpine Gaul', 'Provence', 'Belgica', 'Aquitania', 'Britannia', 'Africa', 'Baetica', 'Hispania', 'Lusitania', 'Sicilia', 'Achaea', 'Thrace', 'Macedonia', 'Dalmatia', 'Dacia', 'Pannonia', 'Germania', 'Numidia', 'Galatia', 'Scythia', 'Gaul', 'Brigantia'];
export const WILDS = 24;
/** A power's name inside a sentence ("the Celtic Tribes"), and a verb that agrees with it. */
export const the = (f, start = false) => (FACTIONS[f].plural || FACTIONS[f].the ? (start ? 'The ' : 'the ') : f === PLAYER && AGE === 'career' ? (start ? 'Your ' : 'your ') : '') + (f === PLAYER && AGE === 'career' ? 'command' : FACTIONS[f].name);
export const verb = (f, v) => (FACTIONS[f].plural ? v : v === 'have' ? 'has' : v === 'are' ? 'is' : v + (/(ch|sh|s|x)$/.test(v) ? 'es' : 's'));

export const TOWNS = T.map(([name, lon, lat, owner, income, strength, blurb], id) => { const [x, y] = px(lon, lat); return { id, name, x, y, owner, income, strength, blurb }; });

// a, b, 1 = by sea
const R = [[0, 1], [0, 2], [0, 3, 1], [0, 11, 1], [0, 15, 1], [1, 11, 1], [1, 14, 1], [1, 15, 1], [2, 3], [2, 22], [2, 17], [2, 15], [3, 22], [3, 5], [3, 9, 1], [4, 5], [4, 6, 1], [4, 18], [4, 22], [5, 9], [5, 10], [6, 23], [6, 18, 1], [7, 11, 1], [7, 19], [7, 9, 1], [8, 19, 1], [8, 9], [8, 10], [9, 10], [11, 12, 1], [12, 14], [12, 13, 1], [13, 14], [13, 16], [13, 20], [13, 21, 1], [14, 15], [14, 16], [15, 17], [15, 16], [16, 17], [16, 21], [17, 18], [18, 22]];
export const ROUTES = R.map(([a, b, sea]) => ({ a, b, sea: !!sea }));
export const NEIGHBOURS = TOWNS.map((t) => ROUTES.filter((r) => r.a === t.id || r.b === t.id).map((r) => ({ to: r.a === t.id ? r.b : r.a, sea: r.sea })));
export const routeBetween = (a, b) => NEIGHBOURS[a].find((n) => n.to === b);

// ---------- places an army can stand ----------
// Nodes 0..23 are the towns. After them come the waypoints: one or two halts on every road. A sea lane has none: it is crossed in one go.
export const WAYPOINTS = [];
// Each route follows the road (or sea lane) painted on the map: ROADS has its line, traced from the painting. A route with no
// line of its own there runs straight. PATHS[route] = { pts: [{ x, y }], at: [distance along it to each point], len }.
export const PATHS = ROUTES.map((r, ri) => {
  const flat = ROADS[ri], A = TOWNS[r.a], B = TOWNS[r.b], pts = [];
  if (flat && flat.length >= 4) for (let i = 0; i < flat.length; i += 2) pts.push({ x: flat[i], y: flat[i + 1] }); else pts.push({ x: A.x, y: A.y }, { x: B.x, y: B.y });
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, at, len: at[at.length - 1] };
});
/** The point a given distance along a route's line. */
function along(path, d) {
  const { pts, at } = path;
  let i = 1;
  while (i < pts.length - 1 && at[i] < d) i++;
  const t = Math.max(0, Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
}
/** The stretch of a route's line between two distances along it (either way round), as points. */
function stretch(path, d0, d1) {
  const lo = Math.min(d0, d1), hi = Math.max(d0, d1), out = [along(path, lo)];
  path.pts.forEach((p, i) => { if (path.at[i] > lo + 0.01 && path.at[i] < hi - 0.01) out.push(p); });
  out.push(along(path, hi));
  return d0 <= d1 ? out : out.reverse();
}
ROUTES.forEach((r, ri) => {
  if (r.sea) return;
  // (how many halts a road has goes by the straight distance between its towns, as it did before the roads were traced:
  // the places an army can stand, and so a saved campaign, do not change with the tracing)
  const A = TOWNS[r.a], B = TOWNS[r.b], n = Math.hypot(B.x - A.x, B.y - A.y) > 165 ? 2 : 1, path = PATHS[ri];
  for (let k = 1; k <= n; k++) { const d = (path.len * k) / (n + 1), p = along(path, d); WAYPOINTS.push({ id: TOWNS.length + WAYPOINTS.length, route: ri, a: r.a, b: r.b, k, n, d, x: p.x, y: p.y }); }
});
export const NODE_COUNT = TOWNS.length + WAYPOINTS.length;
export const isTown = (n) => n < TOWNS.length;
export const waypoint = (n) => WAYPOINTS[n - TOWNS.length];
export const nodeXY = (n) => (isTown(n) ? TOWNS[n] : waypoint(n));
/** LINKS[node] = [{ to, cost, sea }]: a stage of road costs one march, a sea crossing two. */
export const LINKS = Array.from({ length: NODE_COUNT }, () => []);
ROUTES.forEach((r, ri) => {
  const link = (a, b, cost, sea) => { LINKS[a].push({ to: b, cost, sea }); LINKS[b].push({ to: a, cost, sea }); };
  if (r.sea) return link(r.a, r.b, 2, true);
  const chain = [r.a, ...WAYPOINTS.filter((w) => w.route === ri).map((w) => w.id), r.b];
  for (let i = 0; i + 1 < chain.length; i++) link(chain[i], chain[i + 1], 1, false);
});
export const linkBetween = (a, b) => LINKS[a].find((l) => l.to === b);
/** The line on the map from one place to the next along a route (the two must be neighbours), as points from a to b. */
export function linkPath(a, b) {
  const wa = isTown(a) ? null : waypoint(a), wb = isTown(b) ? null : waypoint(b);
  const ri = wa ? wa.route : wb ? wb.route : ROUTES.findIndex((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
  if (ri < 0) return [nodeXY(a), nodeXY(b)];
  const path = PATHS[ri], r = ROUTES[ri], dist = (n, w) => (w ? w.d : n === r.a ? 0 : path.len);
  return stretch(path, dist(a, wa), dist(b, wb));
}
/** The town nearest a place: itself for a town, the nearer end of the road for a waypoint. */
export const nearestTown = (n) => { if (isTown(n)) return n; const w = waypoint(n); return w.k - 0.5 <= w.n / 2 ? w.a : w.b; };
export const nodeName = (n) => {
  if (isTown(n)) return TOWNS[n].name;
  const w = waypoint(n);
  return w.n === 1 ? `the road between ${TOWNS[w.a].name} and ${TOWNS[w.b].name}` : `the road from ${TOWNS[w.k === 1 ? w.a : w.b].name} to ${TOWNS[w.k === 1 ? w.b : w.a].name}`;
};
/** How many marches a unit has in a season: horse outpaces foot. */
export const speedOf = (kind) => (UNITS[kind].role === 'horse' ? 3 : 2);

/**
 * Troops. `type` is the soldier model used on the field; `power` is one man's worth when a battle is settled off the field.
 * `barracks` is the level of drill ground needed to raise them. `role` is 'bows' or 'horse' for troops that are not line infantry.
 */
export const UNITS = {
  watch: { name: 'Town watch', short: 'Watch', culture: 'roman', type: 'levy', men: 40, cost: 70, upkeep: 7, barracks: 0, power: 0.6, turns: 1 },
  auxilia: { name: 'Auxiliary spearmen', short: 'Auxilia', culture: 'roman', type: 'auxiliary', men: 40, cost: 140, upkeep: 15, barracks: 1, power: 1.05, turns: 1 },
  legion: { name: 'Legionary cohort', short: 'Legionaries', culture: 'roman', type: 'legionary', men: 40, cost: 230, upkeep: 24, barracks: 2, power: 1.5, turns: 2 },
  warband: { name: 'Warband', short: 'Warband', culture: 'barbarian', type: 'tribesman', men: 46, cost: 80, upkeep: 10, barracks: 0, power: 0.75, turns: 1, fury: true },
  swords: { name: 'Sworn swords', short: 'Sworn swords', culture: 'barbarian', type: 'noble', men: 36, cost: 200, upkeep: 23, barracks: 1, power: 1.35, turns: 2, fury: true },
  archers: { name: 'Auxiliary archers', short: 'Archers', culture: 'roman', type: 'archer', role: 'bows', men: 24, cost: 110, upkeep: 12, barracks: 1, power: 0.8, turns: 1 },
  equites: { name: 'Allied horse', short: 'Horse', culture: 'roman', type: 'cavalry', role: 'horse', men: 16, cost: 220, upkeep: 24, barracks: 2, power: 3.2, turns: 2 },
  hunters: { name: 'Hunters', short: 'Hunters', culture: 'barbarian', type: 'archer', role: 'bows', men: 24, cost: 70, upkeep: 8, barracks: 0, power: 0.65, turns: 1 },
  riders: { name: 'Noble horse', short: 'Noble horse', culture: 'barbarian', type: 'cavalry', role: 'horse', men: 16, cost: 210, upkeep: 22, barracks: 1, power: 3.0, turns: 2 },
  bowmen: { name: 'Bowmen', short: 'Bowmen', culture: 'civilised', type: 'archer', role: 'bows', men: 24, cost: 100, upkeep: 11, barracks: 0, power: 0.75, turns: 1 },
  lancers: { name: 'Light horse', short: 'Light horse', culture: 'civilised', type: 'lighthorse', role: 'horse', men: 16, cost: 150, upkeep: 17, barracks: 1, power: 2.3, turns: 1 },
  levy: { name: 'Citizen spears', short: 'Levy', culture: 'civilised', type: 'levy', men: 44, cost: 75, upkeep: 10, barracks: 0, power: 0.65, turns: 1 },
  heavy: { name: 'Armoured spearmen', short: 'Armoured foot', culture: 'civilised', type: 'heavy', men: 40, cost: 190, upkeep: 23, barracks: 1, power: 1.3, turns: 2 },
  veterans: { name: 'Recalled veterans', short: 'Veterans', culture: 'roman', type: 'legionary', men: 36, cost: 240, upkeep: 26, barracks: 2, power: 1.55, turns: 1, hire: true, xp: 3 },
  javelins: { name: 'Light javelinmen', short: 'Javelins', culture: 'civilised', type: 'skirmisher', men: 30, cost: 95, upkeep: 11, barracks: 1, power: 0.95, turns: 1, hire: true, says: 'throw, fall back and throw again; order them to advance' },
  falxmen: { name: 'Falxmen', short: 'Falxmen', culture: 'barbarian', type: 'falxman', men: 32, cost: 190, upkeep: 21, barracks: 1, power: 1.5, turns: 1, hire: true, fury: true, says: 'hooked blades that come over a shield and through mail' },
  armoured: { name: 'Armoured horse', short: 'Armoured horse', culture: 'civilised', type: 'cataphract', role: 'horse', men: 14, cost: 300, upkeep: 31, barracks: 2, power: 4.4, turns: 2, hire: true, says: 'slower than other horse, and very hard to kill' },
};
/**
 * Soldiers for hire. Each company is made up in one of these countries: [troop kind, what they are called]; a town not named here has whatever
 * its people's neighbours sell. Some kinds of troops (`hire` above) can be had in no other way.
 */
export const COMPANIES = {
  roman: [['auxilia', 'Samnite foot'], ['equites', 'Campanian horse'], ['veterans', 'Discharged veterans']],
  barbarian: [['swords', 'Gaesatae'], ['riders', 'Horse of the plains'], ['hunters', 'Forest hunters']],
  civilised: [['heavy', 'Spears for hire'], ['bowmen', 'Island bowmen'], ['lancers', 'Desert horse']],
};
export const COUNTRY = {
  Roma: [['veterans', 'Discharged veterans'], ['equites', 'Campanian horse']], Brundisium: [['auxilia', 'Samnite foot'], ['javelins', 'Lucanian javelins'], ['veterans', 'Discharged veterans']], Mediolanum: [['swords', 'Swords of the Po'], ['veterans', 'Discharged veterans']],
  Syracusae: [['heavy', 'Campanians of Sicily'], ['bowmen', 'Island bowmen']], Carthago: [['lancers', 'Numidian horse'], ['heavy', 'Libyan spears'], ['javelins', 'Moorish javelins']], Cirta: [['lancers', 'Numidian horse'], ['javelins', 'Moorish javelins']],
  Gades: [['javelins', 'Iberian javelins'], ['heavy', 'Spears for hire']], Tarraco: [['javelins', 'Iberian javelins'], ['swords', 'Celtiberians']], Olisipo: [['javelins', 'Lusitanian javelins'], ['swords', 'Celtiberians']],
  Massilia: [['swords', 'Gaesatae'], ['hunters', 'Ligurian hunters']], Mogontiacum: [['riders', 'Horse from over the Rhine'], ['swords', 'Swords from over the Rhine']], Vindobona: [['riders', 'Horse of the plains'], ['falxmen', 'Falxmen of the mountains']],
  Sarmizegetusa: [['falxmen', 'Falxmen of the mountains'], ['armoured', 'Armoured horse of the steppe']], Salona: [['javelins', 'Illyrian javelins'], ['falxmen', 'Falxmen of the mountains']], Byzantium: [['falxmen', 'Thracian falxmen'], ['javelins', 'Thracian javelins']],
  Pella: [['javelins', 'Thracian javelins'], ['heavy', 'Macedonian spears']], Athenae: [['bowmen', 'Cretan bowmen'], ['heavy', 'Spears for hire']], Ancyra: [['armoured', 'Armoured horse of the East'], ['swords', 'Galatian swords']], Olbia: [['armoured', 'Armoured horse of the steppe'], ['bowmen', 'Scythian bowmen']],
};
/** What a company's captain is known for: what it does to the price and to his men's nerve, and `text` for the bargain. */
export const QUIRKS = {
  proud: { name: 'Proud', cost: 1.25, nerve: 8, text: 'Expensive, and will not be the first to run.' },
  cheap: { name: 'Hungry', cost: 0.7, nerve: -8, text: 'Cheap. There is a reason.' },
  loyal: { name: 'Man of his word', cost: 1.1, nerve: 2, text: 'Stays to the end of the contract, paid or not.' },
  raider: { name: 'Raider', cost: 1, nerve: 0, loot: 45, text: 'Strips every field you win, and sends you your share: 45 silver.' },
  plain: { name: 'Plain dealer', cost: 1, nerve: 0, text: 'No surprises. Rarer than it sounds.' },
};
export const CAPTAINS = { roman: ['Vibius', 'Orbilius', 'Pacuvius', 'Statius', 'Herennius', 'Trebius'], barbarian: ['Brennac', 'Dumno', 'Litavix', 'Ambatus', 'Oriso', 'Scorilo', 'Harudo'], civilised: ['Hanno', 'Xenias', 'Mastan', 'Philokles', 'Gisco', 'Aristion', 'Kotys', 'Tigran'] };
export const unitsOf = (culture) => Object.keys(UNITS).filter((k) => UNITS[k].culture === culture && !UNITS[k].hire); // (what a drill ground of theirs can raise)
export const roleOf = (kind) => UNITS[kind].role || 'foot';

export const BUILDINGS = {
  farms: { name: 'Farms', max: 3, cost: 120, turns: 2, levels: ['Cleared fields', 'Estates', 'Irrigated estates'], effect: 'More people and a little more tax each level' },
  market: { name: 'Market', max: 3, cost: 160, turns: 2, levels: ['Market', 'Forum', 'Great emporium'], effect: 'A fifth more income each level' },
  barracks: { name: 'Drill ground', max: 2, cost: 200, turns: 3, levels: ['Drill ground', 'Barracks'], effect: 'Raises better troops and refits worn units faster' },
  walls: { name: 'Walls', max: 2, cost: 180, turns: 3, levels: ['Palisade', 'Stone walls'], effect: 'Defenders fight harder; steadier public order' },
  temple: { name: 'Temple', max: 2, cost: 140, turns: 2, levels: ['Shrine', 'Temple'], effect: 'Calmer townsfolk' },
};
export const buildCost = (key, level) => BUILDINGS[key].cost * (level + 1);
export const buildTurns = (key, level) => BUILDINGS[key].turns + level;

export const TAXES = [
  { name: 'Light', income: 0.75, order: 12 },
  { name: 'Fair', income: 1, order: 0 },
  { name: 'Heavy', income: 1.3, order: -18 },
];

/** Names for each power's generals: a first part and a second, put together at random. */
export const NAMES = [
  { first: ['Gaius', 'Lucius', 'Marcus', 'Publius', 'Quintus', 'Titus', 'Gnaeus', 'Aulus', 'Decimus', 'Manius', 'Servius', 'Appius'], second: ['Fabius', 'Cornelius', 'Valerius', 'Aemilius', 'Claudius', 'Sempronius', 'Atilius', 'Manlius', 'Papirius', 'Sulpicius', 'Furius', 'Postumius', 'Decius', 'Curius'] },
  { first: ['Brennos', 'Vercas', 'Dumnorix', 'Ambiorix', 'Luernos', 'Catumaros', 'Orgetos', 'Bolgios', 'Segovax', 'Tasgetos', 'Viridomar', 'Caratacos'], second: ['the Red', 'the Tall', 'of the Aedui', 'of the Arverni', 'of the Senones', 'the Boar', 'Oak-shield', 'the Grey', 'of the Insubres', 'Long-arm'] },
  { first: ['Hanno', 'Hamilcar', 'Mago', 'Hasdrubal', 'Bomilcar', 'Gisco', 'Adherbal', 'Maharbal', 'Himilco', 'Carthalo'], second: ['son of Gisco', 'the Elder', 'son of Hanno', 'of Utica', 'the Fair', 'son of Mago', 'the Sufete', 'of Hadrumetum'] },
  { first: ['Nikandros', 'Kleitos', 'Demetrios', 'Philon', 'Aristodemos', 'Lysandros', 'Kallias', 'Xenon', 'Timoleon', 'Pausanias', 'Leonidas', 'Antigonos'], second: ['of Corinth', 'of Argos', 'of Thebes', 'of Rhodes', 'of Pella', 'of Ephesos', 'the Lame', 'of Chalkis', 'of Megara'] },
  { first: ['Berebistas', 'Dromichaites', 'Ariovist', 'Maroboduos', 'Skorilo', 'Cotiso', 'Rholes', 'Zalmodegikos', 'Ermanaric', 'Sigimer'], second: ['the Wolf', 'of the Getae', 'of the Marcomanni', 'Iron-hand', 'the Old', 'of the Bastarnae', 'the Silent', 'of the Suebi'] },
  { first: ['Spartakos', 'Viriathos', 'Salvius', 'Drimakos', 'Eunus', 'Athenion', 'Kleon'], second: ['the Outlaw', 'the Shepherd', 'the Runaway', 'of the Hills', 'the Deserter'] },
];

export const STACK_LIMIT = 8;
export const WIN_TOWNS = 14;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export let START_YEAR = -280;

const BARBARIAN = { cavalry: ['horseman', 'horseman_b'], archer: ['archer_gaul', 'archer_gaul_b'] };
/** Cloth and shield colours for each power's soldiers on the field. */
export const LOOKS = [
  { cloth: [0x8a2a22, 0x92302a, 0x7e2620, 0x8d2c1e], accent: [0x7d2a22, 0x86302a], bearer: 'aquilifer', faces: [0, 1, 2, 2, 3, 3, 5, 6, 7, 7] },
  { cloth: [0x6b7a4a, 0x7a5a3a, 0x4a5a70, 0x8a7a55, 0x6a4a3a, 0x5a6a5a], accent: [0x2f7a6c, 0x9a4a3a, 0xb09050, 0x4a6a8a, 0x2f7a6c], bearer: 'standard_gaul', models: { ...BARBARIAN }, faces: [0, 1, 3, 4, 4, 4, 5, 6, 6] },
  { cloth: [0xd8d0bc, 0xcfc4a8, 0xbfae90, 0x8a5a8a], accent: [0x84468a, 0x74407a, 0xd8cfb8], bearer: 'standard_civ', models: { levy: ['levy_b'], heavy: ['heavy', 'heavy_b'], archer: ['archer_civ'] }, faces: [0, 1, 2, 2, 3, 5, 7, 7] },
  { cloth: [0xd8d2c0, 0xc8c0aa, 0x9aa6b8, 0xb8b09a], accent: [0x2f5fa8, 0x3a68b0, 0xc9a45c], bearer: 'standard_civ', models: { levy: ['levy_b', 'levy'], heavy: ['hoplite'], archer: ['archer_civ'] }, faces: [0, 1, 2, 2, 3, 5, 6, 7, 7] },
  { cloth: [0x6a5a44, 0x7a6a50, 0x554a3c, 0x8a7458, 0x5a5a4a], accent: [0x96601f, 0x70402c, 0xa8a090, 0x96601f], bearer: 'standard_gaul', models: { tribesman: ['tribesman_c', 'tribesman', 'tribesman_c', 'tribesman_b'], ...BARBARIAN }, faces: [0, 1, 3, 4, 4, 5, 5, 6] },
  { cloth: [0x6a6258, 0x7a7060, 0x5a5448, 0x80705a], accent: [0x6b665c, 0x8a8070, 0x5a4a3a], bearer: 'standard_gaul', models: { ...BARBARIAN }, faces: [0, 1, 3, 4, 4, 4, 5, 6, 6] },
];
/** Hired men wear what they wore at home, and carry their paymaster's colours. */
export function hiredLook(kind, f) {
  const home = { roman: 0, barbarian: 1, civilised: 2 }[UNITS[kind]?.culture];
  return home === undefined || home === f ? LOOKS[f] : { ...LOOKS[home], accent: LOOKS[f].accent, bearer: LOOKS[f].bearer };
}

// ---------- the two ages the game is set in ----------
// The old campaign opens in 280 BC with Rome against the world. A career (see src/career) opens in 100 BC: Carthage is long gone,
// and its place among the powers is taken by the Republic itself, of which the player commands only what he is given.
export const REPUBLIC = 2;
const AGES = {
  campaign: { year: START_YEAR, powers: FACTIONS.map((f) => ({ ...f })), names: NAMES.slice(), looks: LOOKS.slice() },
  career: {
    year: -100,
    powers: [
      { name: 'Your command', people: 'your', colour: '#d09a35', culture: 'roman', capital: -1 },
      { name: 'Gauls', plural: true, people: 'Gallic', colour: '#1f7a6c', culture: 'barbarian', capital: 4 },
      { name: 'Republic', the: true, people: 'Roman', colour: '#a32c22', culture: 'roman', capital: 0 },
      { name: 'Pontus', people: 'Pontic', colour: '#5b4a9c', culture: 'civilised', capital: 20 },
      { name: 'Danube Tribes', plural: true, people: 'tribal', colour: '#96601f', culture: 'barbarian', capital: 16 },
      { name: 'Rebels', plural: true, people: 'rebel', colour: '#6b665c', culture: 'barbarian', capital: -1 },
    ],
    names: [NAMES[0], NAMES[1], NAMES[0], { first: ['Archelaos', 'Dorylaos', 'Neoptolemos', 'Taxiles', 'Diophantos', 'Metrophanes', 'Menandros', 'Pelopidas', 'Gordios', 'Kallistratos'], second: ['of Amisos', 'of Sinope', 'the Cappadocian', 'the Eunuch', 'son of Philip', 'the King’s cousin', 'of Amaseia', 'the Tall'] }, NAMES[4], NAMES[5]],
    looks: [LOOKS[0], LOOKS[1], { ...LOOKS[0], cloth: [0x9aa0a4, 0x8d9296, 0xa7a59a, 0x848b92], accent: [0x3a4f6e, 0x33475f] }, LOOKS[3], LOOKS[4], LOOKS[5]],
  },
};
export let AGE = 'campaign';
/** Dress the powers for one age or the other. Everything that reads FACTIONS, NAMES, LOOKS or START_YEAR sees the change. */
export function setAge(age) {
  if (age === AGE) return;
  AGE = age; const A = AGES[age]; START_YEAR = A.year;
  A.powers.forEach((p, f) => { for (const k in FACTIONS[f]) delete FACTIONS[f][k]; Object.assign(FACTIONS[f], p); NAMES[f] = A.names[f]; LOOKS[f] = A.looks[f]; });
}
/** Which power's miniatures stand for this one: the Republic's men are painted as Rome's. */
export const dressOf = (f) => (AGE === 'career' && f === REPUBLIC ? PLAYER : f);
