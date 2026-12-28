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

// name, longitude, latitude, who holds it in 280 BC, base income, starting strength, description, province, who holds it in 100 BC (see src/career)
// The first town of a province in this list is its chief city. Saved games know towns by their place here: add new ones at the end.
const T = [
  ['Roma', 12.5, 41.9, 0, 95, 21, 'Latium · Seat of the Senate', 0, 2],
  ['Brundisium', 17.94, 40.64, 0, 65, 14, 'Apulia · Adriatic harbour', 1, 2],
  ['Mediolanum', 9.19, 45.46, 1, 83, 34, 'Cisalpine Gaul · Po valley', 2, 2],
  ['Massilia', 5.37, 43.3, 3, 86, 42, 'Provence · Trading port', 3, 2],
  ['Lutetia', 2.35, 48.86, 1, 109, 62, 'Gaul · Seine valley', 4, 1],
  ['Burdigala', -0.57, 44.84, 1, 74, 36, 'Aquitania · River port', 5, 1],
  ['Londinium', -0.1, 51.51, 1, 110, 51, 'Britannia · Thames estuary', 6, 1],
  ['Carthago', 10.32, 36.85, 2, 132, 69, 'Africa · Maritime capital', 7, 2],
  ['Gades', -6.28, 36.53, 2, 98, 46, 'Baetica · Atlantic port', 8, 2],
  ['Tarraco', 1.25, 41.12, 2, 82, 41, 'Hispania · Coastal plains', 9, 2],
  ['Olisipo', -9.14, 38.72, 1, 65, 39, 'Lusitania · Tagus estuary', 10, 5],
  ['Syracusae', 15.29, 37.07, 3, 90, 36, 'Sicilia · Fortified harbour', 11, 2],
  ['Athenae', 23.73, 37.98, 3, 116, 63, 'Attica · Aegean port', 12, 2],
  ['Byzantium', 28.97, 41, 3, 134, 62, 'Thrace · Bosporus crossing', 13, 3],
  ['Pella', 22.52, 40.76, 3, 70, 43, 'Macedonia · Lowland plain', 14, 2],
  ['Salona', 16.48, 43.54, 4, 76, 32, 'Dalmatia · Eastern Adriatic', 15, 2],
  ['Sarmizegetusa', 23.31, 45.62, 4, 92, 48, 'Dacia · Mountain fortress', 16, 4],
  ['Vindobona', 16.37, 48.21, 4, 75, 42, 'Danube · Northern frontier', 17, 4],
  ['Mogontiacum', 8.27, 50, 4, 89, 47, 'Germania · Rhine crossing', 18, 4],
  ['Cirta', 6.61, 36.37, 2, 73, 44, 'Numidia · Upland city', 19, 5],
  ['Ancyra', 32.86, 39.93, 3, 98, 44, 'Galatia · High plateau', 20, 3],
  ['Olbia', 31.91, 46.69, 4, 95, 52, 'Pontus · Black Sea port', 21, 3],
  ['Lugdunum', 4.83, 45.76, 1, 87, 43, 'Gaul · Rhône valley', 22, 1],
  ['Eboracum', -1.08, 53.96, 1, 66, 37, 'Britannia · Vale of York', 23, 1],
  ['Arretium', 11.88, 43.46, 5, 34, 30, 'Etruria · Hill city of the bronzesmiths', 0, 2],
  ['Beneventum', 14.78, 41.13, 5, 32, 28, 'Samnium · Mountain road to the south', 0, 2],
  ['Croton', 17.13, 39.08, 3, 36, 24, 'Bruttium · Old Greek harbour', 1, 2],
  ['Rhegium', 15.65, 38.11, 5, 30, 20, 'Bruttium · The strait of Sicily', 1, 2],
  ['Aquileia', 13.37, 45.77, 1, 34, 22, 'Venetia · Gate of the eastern Alps', 2, 2],
  ['Bononia', 11.34, 44.49, 1, 38, 24, 'The Po plain · Under the Apennines', 2, 2],
  ['Narbo', 3.0, 43.18, 5, 40, 26, 'Gallic coast · Lagoon harbour', 3, 2],
  ['Durocortorum', 4.03, 49.25, 1, 38, 30, 'Land of the Remi · Chalk downs', 4, 1],
  ['Gesoriacum', 1.61, 50.73, 1, 32, 24, 'Land of the Morini · The short crossing', 4, 1],
  ['Tolosa', 1.44, 43.6, 1, 42, 28, 'Upper Garonne · Gold in the lakes, they say', 5, 1],
  ['Darioritum', -2.76, 47.66, 5, 34, 30, 'Armorica · Seafarers of the Veneti', 5, 1],
  ['Isca', -3.53, 50.72, 5, 30, 24, 'Dumnonia · Tin country', 6, 5],
  ['Hadrumetum', 10.64, 35.83, 2, 44, 26, 'Byzacium · Olives and grain', 7, 2],
  ['Lepcis', 14.29, 32.64, 2, 36, 24, 'Tripolitania · Harbour of the desert roads', 7, 5],
  ['Corduba', -4.78, 37.88, 2, 44, 30, 'Upper Baetis · Horses and copper', 8, 2],
  ['Carthago Nova', -0.98, 37.6, 2, 46, 34, 'The silver coast · Deep harbour', 8, 2],
  ['Numantia', -2.44, 41.81, 5, 30, 44, 'Celtiberia · Has never opened its gates', 9, 5],
  ['Saguntum', -0.28, 39.68, 5, 38, 30, 'Iberian coast · Rock above the plain', 9, 2],
  ['Palma', 2.65, 39.57, 2, 26, 18, 'Balearic isles · Home of the slingers', 9, 2],
  ['Bracara', -8.43, 41.55, 5, 28, 26, 'Callaecia · Hill forts in the rain', 10, 5],
  ['Lilybaeum', 12.43, 37.8, 2, 42, 34, 'West of Sicily · Carthage across the water', 11, 2],
  ['Sparta', 22.43, 37.07, 5, 36, 46, 'Laconia · No walls, on principle', 12, 2],
  ['Philippopolis', 24.75, 42.15, 5, 36, 32, 'Inland Thrace · Between two mountain ranges', 13, 4],
  ['Odessus', 27.91, 43.2, 3, 36, 24, 'Black Sea coast · Greek colony', 13, 3],
  ['Amphipolis', 23.84, 40.82, 3, 38, 28, 'The Strymon · Timber and gold', 14, 2],
  ['Larissa', 22.42, 39.64, 3, 36, 24, 'Thessaly · The best horses in Greece', 14, 2],
  ['Siscia', 16.37, 45.49, 4, 32, 26, 'The Sava · River fortress', 15, 4],
  ['Napoca', 23.59, 46.77, 4, 34, 26, 'Beyond the forest · Salt mines', 16, 4],
  ['Piroboridava', 27.4, 45.9, 5, 28, 24, 'East of the Carpathians · Hill town', 16, 5],
  ['Aquincum', 19.05, 47.5, 4, 36, 28, 'Middle Danube · Hot springs and horsemen', 17, 4],
  ['Colonia', 6.96, 50.94, 5, 36, 34, 'Lower Rhine · Land of the Eburones', 18, 1],
  ['Argentorate', 7.75, 48.58, 4, 34, 26, 'Upper Rhine · The river crossing', 18, 4],
  ['Theveste', 8.12, 35.4, 5, 30, 26, 'High Numidia · Edge of the steppe', 19, 5],
  ['Iconium', 32.49, 37.87, 3, 34, 24, 'Lycaonia · Oasis on the high plain', 20, 3],
  ['Tyras', 30.35, 46.2, 5, 32, 22, 'Mouth of the Tyras · Grain and salt fish', 21, 5],
  ['Gergovia', 3.12, 45.71, 1, 36, 34, 'Land of the Arverni · Fortress on the plateau', 22, 1],
  ['Alesia', 4.5, 47.54, 1, 36, 32, 'Land of the Mandubii · Hill between rivers', 22, 1],
  ['Deva', -2.89, 53.19, 1, 28, 22, 'Land of the Cornovii · Tidal river', 23, 1],
  ['Caralis', 9.11, 39.22, 2, 56, 32, 'Sardinia · Grain and silver', 24, 2],
  ['Aleria', 9.51, 42.1, 5, 24, 18, 'Corsica · Timber and wild honey', 24, 2],
  ['Volubilis', -5.55, 34.07, 5, 60, 38, 'Mauretania · Olive groves under the Atlas', 25, 5],
  ['Icosium', 3.06, 36.77, 2, 34, 20, 'Coast of the Masaesyli · Bay of gulls', 25, 5],
  ['Cyrene', 21.86, 32.82, 3, 72, 34, 'Cyrenaica · City of doctors and silphium', 26, 5],
  ['Cnossus', 25.16, 35.3, 5, 58, 36, 'Creta · Archers and pirates', 27, 5],
  ['Pergamum', 27.18, 39.13, 3, 96, 46, 'Mysia · Library on the crag', 28, 2],
  ['Ephesus', 27.34, 37.94, 3, 48, 26, 'Ionia · Temple of Artemis', 28, 2],
  ['Rhodus', 28.22, 36.44, 5, 46, 44, 'The island · Merchants with a very good navy', 28, 5],
  ['Sinope', 35.15, 42.03, 5, 66, 38, 'Black Sea coast · Double harbour', 29, 3],
  ['Heraclea', 31.42, 41.28, 5, 34, 24, 'Bithynian shore · Timber for ships', 29, 3],
  ['Tarsus', 34.9, 36.92, 5, 70, 40, 'Cilician plain · Under the passes of the Taurus', 30, 5],
  ['Side', 31.39, 36.77, 5, 32, 24, 'Pamphylia · Slave market of the pirates', 30, 5],
  ['Salamis', 33.9, 35.18, 5, 40, 30, 'Cyprus · Copper', 30, 5],
  ['Chersonesus', 33.49, 44.61, 5, 56, 34, 'Taurica · Greeks among the Scythians', 31, 3],
  ['Naissus', 21.9, 43.32, 4, 62, 36, 'Moesia · Where the roads cross', 32, 4],
  ['Singidunum', 20.46, 44.82, 4, 36, 26, 'The Sava meets the Danube', 32, 4],
  ['Ambracia', 20.98, 39.16, 3, 64, 44, 'Epirus · Capital of the Molossian kings', 33, 2],
  ['Dyrrhachium', 19.45, 41.32, 5, 38, 30, 'Illyrian shore · Head of the road east', 33, 2],
  ['Virunum', 14.37, 46.7, 5, 60, 38, 'Noricum · The best iron in the world', 34, 5],
  ['Cambodunum', 10.31, 47.73, 5, 34, 26, 'Raetia · Northern foot of the Alps', 34, 5],
  ['Marobudum', 14.4, 50.08, 4, 62, 42, 'Boiohaemum · Forest-walled kingdom', 35, 4],
  ['Treva', 10.0, 53.55, 5, 26, 30, 'Lower Albis · Heath and marsh', 35, 5],
  ['Calisia', 18.09, 51.76, 5, 26, 28, 'The amber road', 35, 5],
  ['Eblana', -6.26, 53.35, 5, 46, 34, 'Hibernia · Cattle, mist and kings', 36, 5],
];
export const PROVINCES = ['Latium', 'Apulia', 'Cisalpine Gaul', 'Provence', 'Belgica', 'Aquitania', 'Britannia', 'Africa', 'Baetica', 'Hispania', 'Lusitania', 'Sicilia', 'Achaea', 'Thrace', 'Macedonia', 'Dalmatia', 'Dacia', 'Pannonia', 'Germania', 'Numidia', 'Galatia', 'Scythia', 'Gaul', 'Brigantia', 'Sardinia', 'Mauretania', 'Cyrenaica', 'Creta', 'Asia', 'Paphlagonia', 'Cilicia', 'Taurica', 'Moesia', 'Epirus', 'Noricum', 'Magna Germania', 'Hibernia'];
/** The number that stands for land nobody holds, in provinces.png and borders.js. */
export const WILDS = 250;
export const OWNERS_100 = T.map((t) => t[8]);
/** A power's name inside a sentence ("the Celtic Tribes"), and a verb that agrees with it. */
export const the = (f, start = false) => (FACTIONS[f].plural || FACTIONS[f].the ? (start ? 'The ' : 'the ') : f === PLAYER && AGE === 'career' ? (start ? 'Your ' : 'your ') : '') + (f === PLAYER && AGE === 'career' ? 'command' : FACTIONS[f].name);
export const verb = (f, v) => (FACTIONS[f].plural ? v : v === 'have' ? 'has' : v === 'are' ? 'is' : v + (/(ch|sh|s|x)$/.test(v) ? 'es' : 's'));

const chiefs = new Set(), CHIEF = T.map((t) => !chiefs.has(t[7]) && !!chiefs.add(t[7]));
/** `chief` is set for the chief city of a province; the others are lesser towns, with less room to build. */
export const TOWNS = T.map(([name, lon, lat, owner, income, strength, blurb, prov], id) => { const [x, y] = px(lon, lat); return { id, name, x, y, owner, income, strength, blurb, prov, chief: CHIEF[id] }; });
/** The towns of each province, its chief city first. */
export const TOWNS_OF = PROVINCES.map((_, p) => TOWNS.filter((t) => t.prov === p).map((t) => t.id));
export const chiefOf = (i) => TOWNS_OF[TOWNS[i].prov][0];

// Which towns are joined, by road and by sea. (src/campaign/roads.js has the line of each, in this order: npm run roads after a change.)
const BY_ROAD = `Roma-Arretium Arretium-Bononia Bononia-Mediolanum Bononia-Aquileia Mediolanum-Aquileia Roma-Brundisium Roma-Beneventum Beneventum-Brundisium Beneventum-Rhegium Brundisium-Croton Croton-Rhegium
  Mediolanum-Massilia Mediolanum-Lugdunum Mediolanum-Cambodunum Aquileia-Siscia Aquileia-Virunum Aquileia-Salona Syracusae-Lilybaeum
  Narbo-Massilia Narbo-Tolosa Narbo-Tarraco Tolosa-Burdigala Burdigala-Darioritum Burdigala-Lutetia Burdigala-Gergovia Burdigala-Numantia Gergovia-Lugdunum Massilia-Lugdunum Lugdunum-Alesia Alesia-Lutetia Alesia-Argentorate Alesia-Durocortorum
  Lutetia-Darioritum Lutetia-Durocortorum Lutetia-Gesoriacum Durocortorum-Mogontiacum Durocortorum-Colonia Gesoriacum-Colonia Argentorate-Mogontiacum Argentorate-Cambodunum Mogontiacum-Colonia
  Londinium-Isca Londinium-Eboracum Londinium-Deva Eboracum-Deva
  Gades-Corduba Gades-Olisipo Gades-Carthago_Nova Corduba-Carthago_Nova Corduba-Olisipo Corduba-Numantia Carthago_Nova-Saguntum Saguntum-Tarraco Tarraco-Numantia Numantia-Bracara Olisipo-Bracara
  Carthago-Hadrumetum Hadrumetum-Lepcis Hadrumetum-Theveste Carthago-Cirta Cirta-Theveste Cirta-Icosium Icosium-Volubilis
  Virunum-Vindobona Virunum-Cambodunum Cambodunum-Vindobona Vindobona-Marobudum Vindobona-Aquincum Marobudum-Mogontiacum Marobudum-Calisia Marobudum-Treva Treva-Colonia Treva-Calisia Calisia-Aquincum
  Siscia-Salona Siscia-Singidunum Siscia-Aquincum Aquincum-Singidunum Aquincum-Napoca Napoca-Sarmizegetusa Napoca-Piroboridava Sarmizegetusa-Singidunum Sarmizegetusa-Naissus Sarmizegetusa-Piroboridava Singidunum-Naissus Naissus-Philippopolis Naissus-Pella
  Salona-Dyrrhachium Dyrrhachium-Pella Dyrrhachium-Ambracia Ambracia-Larissa Pella-Larissa Pella-Amphipolis Larissa-Athenae Athenae-Sparta Amphipolis-Byzantium Amphipolis-Philippopolis Philippopolis-Byzantium Odessus-Philippopolis Odessus-Byzantium Odessus-Piroboridava Piroboridava-Tyras Tyras-Olbia Olbia-Chersonesus
  Byzantium-Heraclea Byzantium-Pergamum Byzantium-Ancyra Heraclea-Sinope Heraclea-Ancyra Ancyra-Sinope Ancyra-Iconium Ancyra-Pergamum Pergamum-Ephesus Ephesus-Iconium Side-Iconium Side-Tarsus Iconium-Tarsus`;
const BY_SEA = `Roma-Massilia Roma-Syracusae Roma-Caralis Roma-Aleria Rhegium-Syracusae Brundisium-Syracusae Brundisium-Dyrrhachium Brundisium-Ambracia Brundisium-Salona Aleria-Massilia Aleria-Caralis Caralis-Carthago Caralis-Palma Lilybaeum-Carthago Syracusae-Sparta Syracusae-Lepcis
  Massilia-Tarraco Palma-Tarraco Palma-Saguntum Palma-Icosium Icosium-Carthago_Nova Volubilis-Gades Gesoriacum-Londinium Isca-Darioritum Deva-Eblana Eboracum-Treva
  Athenae-Byzantium Athenae-Ephesus Athenae-Cnossus Sparta-Cnossus Cnossus-Rhodus Cnossus-Cyrene Cyrene-Lepcis Ephesus-Rhodus Rhodus-Side Rhodus-Salamis Salamis-Side Salamis-Tarsus Byzantium-Olbia Odessus-Chersonesus Chersonesus-Sinope`;
const byName = (n) => { const i = T.findIndex((t) => t[0] === n.replace('_', ' ')); if (i < 0) throw new Error('no town ' + n); return i; };
const R = [[BY_ROAD, 0], [BY_SEA, 1]].flatMap(([list, sea]) => list.trim().split(/\s+/).map((r) => [...r.split('-').map(byName), sea]));
export const ROUTES = R.map(([a, b, sea]) => ({ a, b, sea: !!sea }));
export const NEIGHBOURS = TOWNS.map((t) => ROUTES.filter((r) => r.a === t.id || r.b === t.id).map((r) => ({ to: r.a === t.id ? r.b : r.a, sea: r.sea })));
export const routeBetween = (a, b) => NEIGHBOURS[a].find((n) => n.to === b);

// ---------- places an army can stand ----------
// The first nodes are the towns. After them come the waypoints: the halts along every road, about a season's half-march apart. A sea lane has none: it is crossed in one go.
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
const haltsOn = (d) => Math.max(0, Math.round(d / 56) - 1);
ROUTES.forEach((r, ri) => {
  if (r.sea) return;
  // (how many halts a road has goes by the straight distance between its towns, so that they do not change when a road is drawn anew)
  const A = TOWNS[r.a], B = TOWNS[r.b], n = haltsOn(Math.hypot(B.x - A.x, B.y - A.y)), path = PATHS[ri];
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
  return w.n === 1 || (w.k > 1 && w.k < w.n) ? `the road between ${TOWNS[w.a].name} and ${TOWNS[w.b].name}` : `the road from ${TOWNS[w.k === 1 ? w.a : w.b].name} to ${TOWNS[w.k === 1 ? w.b : w.a].name}`;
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
  lancers: { name: 'Light horse', short: 'Light horse', culture: 'civilised', type: 'lighthorse', role: 'horse', men: 16, cost: 150, upkeep: 17, barracks: 1, power: 2.3, turns: 1, says: 'ride round out of reach and throw javelins; order them to advance, and to charge only when a back is turned' },
  levy: { name: 'Citizen spears', short: 'Levy', culture: 'civilised', type: 'levy', men: 44, cost: 75, upkeep: 10, barracks: 0, power: 0.65, turns: 1 },
  heavy: { name: 'Armoured spearmen', short: 'Armoured foot', culture: 'civilised', type: 'heavy', men: 40, cost: 190, upkeep: 23, barracks: 1, power: 1.3, turns: 2 },
  veterans: { name: 'Recalled veterans', short: 'Veterans', culture: 'roman', type: 'legionary', men: 36, cost: 240, upkeep: 26, barracks: 2, power: 1.55, turns: 1, hire: true, xp: 3 },
  elephants: { name: 'War elephants', short: 'Elephants', culture: 'civilised', type: 'elephant', role: 'beasts', men: 40, cost: 460, upkeep: 46, barracks: 1, power: 2.4, turns: 3, lands: ['Carthago', 'Cirta', 'Hadrumetum', 'Ancyra', 'Pergamum'], says: 'five of them, and the men who serve them: they walk over close ranks, and horses will not go near them; open ranks let them run through, and wounds send them mad. They are no use at a wall' },
  javelins: { name: 'Light javelinmen', short: 'Javelins', culture: 'civilised', type: 'skirmisher', men: 30, cost: 95, upkeep: 11, barracks: 1, power: 0.95, turns: 1, hire: true, says: 'throw, fall back and throw again; order them to advance' },
  falxmen: { name: 'Falxmen', short: 'Falxmen', culture: 'barbarian', type: 'falxman', men: 32, cost: 190, upkeep: 21, barracks: 1, power: 1.5, turns: 1, hire: true, fury: true, says: 'hooked blades that come over a shield and through mail' },
  armoured: { name: 'Armoured horse', short: 'Armoured horse', culture: 'civilised', type: 'cataphract', role: 'horse', men: 14, cost: 300, upkeep: 31, barracks: 2, power: 4.4, turns: 2, hire: true, says: 'slower than other horse, and very hard to kill' },
  slingers: { name: 'Slingers', short: 'Slingers', culture: 'civilised', type: 'slinger', role: 'bows', men: 24, cost: 120, upkeep: 13, barracks: 0, power: 0.85, turns: 1, hire: true, says: 'outrange any bow, rain or shine, and hurt men in armour; a line of shields stops them, and horse rides them down' },
  horsebows: { name: 'Horse archers', short: 'Horse archers', culture: 'barbarian', type: 'horsearcher', role: 'horse', men: 16, cost: 260, upkeep: 28, barracks: 1, power: 2.9, turns: 2, hire: true, says: 'shoot from the saddle and will not be caught; keep them away from bowmen, and out of a fight at close quarters' },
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
  Syracusae: [['heavy', 'Campanians of Sicily'], ['bowmen', 'Island bowmen']], Carthago: [['elephants', 'Elephants of the forest'], ['slingers', 'Balearic slingers'], ['lancers', 'Numidian horse'], ['heavy', 'Libyan spears'], ['javelins', 'Moorish javelins']], Cirta: [['elephants', 'The king’s elephants'], ['lancers', 'Numidian horse'], ['javelins', 'Moorish javelins']],
  Gades: [['javelins', 'Iberian javelins'], ['heavy', 'Spears for hire']], Tarraco: [['javelins', 'Iberian javelins'], ['swords', 'Celtiberians']], Olisipo: [['javelins', 'Lusitanian javelins'], ['swords', 'Celtiberians']],
  Massilia: [['swords', 'Gaesatae'], ['hunters', 'Ligurian hunters']], Mogontiacum: [['riders', 'Horse from over the Rhine'], ['swords', 'Swords from over the Rhine']], Vindobona: [['riders', 'Horse of the plains'], ['falxmen', 'Falxmen of the mountains']],
  Sarmizegetusa: [['falxmen', 'Falxmen of the mountains'], ['armoured', 'Armoured horse of the steppe'], ['horsebows', 'Horse archers of the steppe']], Salona: [['javelins', 'Illyrian javelins'], ['falxmen', 'Falxmen of the mountains']], Byzantium: [['falxmen', 'Thracian falxmen'], ['javelins', 'Thracian javelins']],
  Palma: [['slingers', 'Balearic slingers'], ['bowmen', 'Island bowmen']], Numantia: [['swords', 'Celtiberians'], ['javelins', 'Iberian javelins']], Volubilis: [['lancers', 'Moorish horse'], ['javelins', 'Moorish javelins']], Cnossus: [['bowmen', 'Cretan bowmen']], Rhodus: [['slingers', 'Rhodian slingers'], ['bowmen', 'Island bowmen'], ['heavy', 'Spears for hire']],
  Larissa: [['lancers', 'Thessalian horse']], Philippopolis: [['falxmen', 'Thracian falxmen'], ['javelins', 'Thracian javelins']], Sparta: [['heavy', 'Spartans abroad']], Virunum: [['swords', 'Swords of Noricum'], ['auxilia', 'Mountain spearmen']], Colonia: [['riders', 'Horse from over the Rhine'], ['swords', 'Swords from over the Rhine']],
  Pergamum: [['heavy', 'Spears for hire'], ['swords', 'Galatian swords']], Tarsus: [['javelins', 'Cilician pirates'], ['armoured', 'Armoured horse of the East']], Chersonesus: [['horsebows', 'Scythian horse archers'], ['bowmen', 'Scythian bowmen'], ['armoured', 'Armoured horse of the steppe']], Beneventum: [['auxilia', 'Samnite foot']], Eblana: [['swords', 'Swords of the western isle'], ['hunters', 'Forest hunters']],
  Pella: [['javelins', 'Thracian javelins'], ['heavy', 'Macedonian spears']], Athenae: [['bowmen', 'Cretan bowmen'], ['heavy', 'Spears for hire']], Ancyra: [['armoured', 'Armoured horse of the East'], ['elephants', 'Elephants of the East'], ['horsebows', 'Horse archers of the East'], ['swords', 'Galatian swords']], Olbia: [['horsebows', 'Scythian horse archers'], ['armoured', 'Armoured horse of the steppe'], ['bowmen', 'Scythian bowmen']],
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
/** Whether troops of a kind can be raised in this town at all: some are only to be had where they live. */
export const nativeTo = (kind, town) => !UNITS[kind].lands || UNITS[kind].lands.includes(TOWNS[town].name);
export const roleOf = (kind) => UNITS[kind].role || 'foot';

export const BUILDINGS = {
  farms: { name: 'Farms', max: 3, cost: 120, turns: 2, levels: ['Cleared fields', 'Estates', 'Irrigated estates'], effect: 'More people and a little more tax each level' },
  market: { name: 'Market', max: 3, cost: 160, turns: 2, levels: ['Market', 'Forum', 'Great emporium'], effect: 'A fifth more income each level' },
  barracks: { name: 'Drill ground', max: 2, cost: 200, turns: 3, levels: ['Drill ground', 'Barracks'], effect: 'Raises better troops and refits worn units faster' },
  walls: { name: 'Walls', max: 2, cost: 180, turns: 3, levels: ['Palisade', 'Stone walls'], effect: 'Defenders fight harder; steadier public order' },
  temple: { name: 'Temple', max: 2, cost: 140, turns: 2, levels: ['Shrine', 'Temple'], effect: 'Calmer townsfolk' },
};
/** How far a building can go up in a town: a lesser one has no room for the greatest works. */
const LESSER = { farms: 2, market: 1, barracks: 1, walls: 1, temple: 1 };
export const mostOf = (i, key) => (TOWNS[i].chief ? BUILDINGS[key].max : LESSER[key]);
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
/** How many chief cities the player must hold to win. */
export const WIN_CITIES = 14;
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
