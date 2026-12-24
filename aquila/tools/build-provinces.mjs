// Divides the land of the campaign map into one territory for each town. Each stretch of land goes to the town it is easiest to
// reach from, with mountains and rivers dear to cross, so that borders tend to follow them.
// Land too far from any town belongs to nobody. Islands are given to whoever held them (ISLES).
// Reads assets-src/geo/land.png and src/assets/land_height.png (tools/build-land.py makes both).
// Writes src/assets/provinces.png (one grey level per town) and src/campaign/borders.js (the lines between them).
//   node tools/build-provinces.mjs [--look out.png]
import sharp from 'sharp';
import fs from 'node:fs';
import { TOWNS, MAP, WILDS as WILD } from '../src/campaign/data.js';
import { RIVERS } from '../src/campaign/rivers.js';

const W = MAP.w, H = MAP.h, N = W * H, at = (f) => new URL('../' + f, import.meta.url).pathname;
const SEA = 255; // ids: the towns by number, WILD for land that is nobody's, 255 the sea
const T = (name) => TOWNS.findIndex((t) => t.name === name), ll = (lon, lat) => [(lon + 13) * 22.5, (58 - lat) * 30];
/** Seeds besides the towns: longitude, latitude, town. */
const ISLES = [[1.4, 38.98, 'Palma'], [4.1, 39.95, 'Palma'], [14.4, 35.9, 'Syracusae'], [24.4, 38.6, 'Athenae'], [25.5, 37.1, 'Athenae'], [20.6, 38.2, 'Ambracia'], [19.9, 39.6, 'Ambracia'], [26.3, 39.2, 'Pergamum'], [26.1, 38.4, 'Ephesus'], [26.9, 37.75, 'Ephesus'],
  [27.2, 36.8, 'Rhodus'], [27.15, 35.5, 'Rhodus'], [24.65, 40.7, 'Amphipolis'], [25.2, 39.9, 'Pergamum'], [10.3, 42.78, 'Arretium'], [16.6, 43.3, 'Salona'], [17, 43, 'Salona'], [14.7, 45, 'Aquileia'], [10.9, 33.8, 'Lepcis'], [-1.3, 50.68, 'Londinium'], [-4.4, 53.3, 'Deva'], [25.6, 40.45, 'Amphipolis'], [-4.5, 54.2, 'Deva']].map(([a, b, n]) => [...ll(a, b), T(n)]);

/** And places which their own shore should have, though another town is nearer over the water. */
const FAR = [[15.3, 38.05, 'Syracusae', 9], [9.1, 40.9, 'Caralis'], [-5.5, 35.7, 'Volubilis'], [-4.7, 55.4, null], [-5.4, 56.4, null], [13.5, 55.8, null], [12.3, 56.8, null]].map(([a, b, t, d = 0]) => [...ll(a, b), t ? T(t) : WILD, d]);

const grey = async (f, ch) => { const { data, info } = await sharp(at(f)).raw().toBuffer({ resolveWithObject: true }); return (i) => data[i * info.channels + ch]; };
const ground = await grey('assets-src/geo/land.png', 0), hi = await grey('src/assets/land_height.png', 0), lo = await grey('src/assets/land_height.png', 1);
const blur = async (buf, s) => (await sharp(buf, { raw: { width: W, height: H, channels: 1 } }).blur(s).raw().toBuffer({ resolveWithObject: true }));
const land = new Uint8Array(N); for (let i = 0; i < N; i++) land[i] = ground(i) > 60 ? 1 : 0;
/** Joined-up patches of one kind, each as a list of cells. */
function patches(mask, v) {
  const seen = new Uint8Array(N), out = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || mask[s] !== v) continue;
    const list = [s]; seen[s] = 1;
    for (let q = 0; q < list.length; q++) { const i = list[q], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !seen[j] && mask[j] === v) { seen[j] = 1; list.push(j); } }
    out.push(list);
  }
  return out;
}

// ---------- what it costs to cross ----------
const high = new Float32Array(N); for (let i = 0; i < N; i++) high[i] = ((hi(i) << 8) + lo(i)) / 65535 * 48 - 12;
const wet = new Uint8Array(N);
for (const [w, line] of RIVERS) { const v = line.split(' ').map(Number); if (w < 0.6) continue; for (let k = 0; k + 3 < v.length; k += 2) { const n = Math.ceil(Math.hypot(v[k + 2] - v[k], v[k + 3] - v[k + 1]) * 2); for (let s = 0; s <= n; s++) { const x = Math.round(v[k] + ((v[k + 2] - v[k]) * s) / n), y = Math.round(v[k + 1] + ((v[k + 3] - v[k + 1]) * s) / n); if (x >= 0 && y >= 0 && x < W && y < H) wet[y * W + x] = 1; } } }
const cost = new Float32Array(N);
for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0, e = high[i + (x < W - 1 ? 1 : 0)] - high[i - (x ? 1 : 0)], g = high[y < H - 1 ? i + W : i] - high[y ? i - W : i]; cost[i] = land[i] ? 1 + Math.min(9, Math.hypot(e, g) * 1.1 + Math.max(0, high[i] - 9) * 0.45) + wet[i] * 7 : 3; }

// ---------- the nearest town by land (a binary heap will do) ----------
const REACH = 150, dist = new Float64Array(N).fill(1e9), id = new Uint8Array(N).fill(SEA), heap = [];
const push = (d, i) => { let k = heap.length; heap.push([d, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= d) break; heap[k] = heap[p]; k = p; } heap[k] = [d, i]; };
const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[k] = heap[c]; k = c; } heap[k] = last; } return top; };
const seed = (x, y, t, d = 0) => { let best = -1, bd = 400; for (let v = -12; v <= 12; v++) for (let u = -12; u <= 12; u++) { const i = (Math.round(y) + v) * W + Math.round(x) + u; if (land[i] && u * u + v * v < bd) { bd = u * u + v * v; best = i; } } if (best < 0) { console.log('no land at', x, y); return; } dist[best] = d; id[best] = t; push(d, best); };
TOWNS.forEach((t, i) => seed(t.x, t.y, i, t.chief ? 0 : 5)); ISLES.forEach(([x, y, t]) => seed(x, y, t, 60)); FAR.forEach((f) => seed(...f));
while (heap.length) {
  const [d, i] = pop(); if (d > dist[i]) continue;
  const x = i % W, y = (i / W) | 0;
  for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
    if ((!u && !v) || x + u < 0 || x + u >= W || y + v < 0 || y + v >= H) continue;
    const j = i + v * W + u, e = d + cost[j] * (u && v ? 1.414 : 1);
    if (land[i] !== land[j] && !land[j] && d > 150) continue;
    if (e < dist[j] && e < REACH * 1.6) { dist[j] = e; id[j] = id[i]; push(e, j); }
  }
}
// wavering edge to the known world, so that it does not look drawn with compasses
const wob = (x, y) => Math.sin(x * 0.031 + y * 0.017) * 14 + Math.sin(x * 0.07 - y * 0.053) * 8 + Math.sin(y * 0.11 + x * 0.02) * 5;
const near0 = id.slice();
for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (!land[i]) id[i] = SEA; else if (id[i] === SEA || dist[i] > REACH + wob(x, y)) id[i] = WILD; }
for (const p of patches(id.map((v) => (v === WILD ? 1 : 0)), 1)) if (p.length < 6000 && !p.some((i) => i % W > W - 3 || i / W > H - 3 || i / W < 3)) for (const i of p) { const x = i % W; if (near0[i] !== SEA ) id[i] = near0[i]; } // high valleys in the midst of things belong to somebody
// take the roughness off the borders: each cell of land goes with most of those about it
for (let pass = 0; pass < 6; pass++) { const was = id.slice(), n = new Uint8Array(256); for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (was[i] === SEA) continue; n.fill(0); let best = was[i]; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (u * u + v * v < 11) { const k = was[i + v * W + u]; if (k !== SEA && ++n[k] > n[best]) best = k; } id[i] = best; } }
// scraps cut off from their province go to whoever surrounds them
for (const t of [...TOWNS.keys(), WILD]) for (const p of patches(id.map((v) => (v === t ? 1 : 0)), 1)) {
  if (p.length > 160) continue;
  const n = {}; for (const i of p) for (const j of [i - 1, i + 1, i - W, i + W]) if (id[j] !== t && id[j] !== SEA && id[j] !== undefined) n[id[j]] = (n[id[j]] || 0) + 1;
  const to = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (to) for (const i of p) id[i] = +to[0];
}

// ---------- the lines between provinces ----------
// Walk the edges between cells; a corner where more than two meet ends a line.
const cell = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : id[y * W + x]), key = (x, y) => y * (W + 1) + x;
const links = new Map(), add = (a, b, p) => { (links.get(a) || links.set(a, []).get(a)).push({ to: b, p, used: false }); };
for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
  const l = cell(x - 1, y), c = cell(x, y), u = cell(x, y - 1);
  const pair = (a, b) => (a === b || a < 0 || b < 0 ? null : Math.min(a, b) + ',' + Math.max(a, b));
  const v = pair(l, c), h = pair(u, c); // the edge down the left of this cell, and the one along its top
  if (v) { add(key(x, y), key(x, y + 1), v); add(key(x, y + 1), key(x, y), v); }
  if (h) { add(key(x, y), key(x + 1, y), h); add(key(x + 1, y), key(x, y), h); }
}
const lines = [];
const walk = (from, e) => {
  const pts = [from], p = e.p; let a = from, l = e;
  for (;;) {
    l.used = true; const back = links.get(l.to).find((q) => q.to === a && q.p === p); back.used = true;
    pts.push(l.to); a = l.to;
    const on = links.get(a); if (on.length !== 2) break;
    const next = on.find((q) => !q.used); if (!next) break; l = next;
  }
  lines.push({ p, pts: pts.map((k) => [k % (W + 1), (k / (W + 1)) | 0]) });
};
for (const [k, l] of links) if (l.length !== 2) for (const e of l) if (!e.used) walk(k, e);
for (const [k, l] of links) for (const e of l) if (!e.used) walk(k, e);
/** Rounds off the steps of the grid, then drops the points that make no difference. */
function tidy(pts) {
  const loop = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  let q = pts.map((p) => p.slice());
  for (let s = 0; s < 5; s++) { const r = q.map((p) => p.slice()), n = q.length; for (let i = loop ? 0 : 1; i < n - 1; i++) { const a = q[i ? i - 1 : n - 2], b = q[i + 1]; r[i] = [q[i][0] / 2 + (a[0] + b[0]) / 4, q[i][1] / 2 + (a[1] + b[1]) / 4]; } if (loop) r[n - 1] = r[0].slice(); q = r; }
  const keep = new Set([0, q.length - 1]);
  const cut = (a, b) => { let m = -1, md = 0.3; const [ax, ay] = q[a], dx = q[b][0] - ax, dy = q[b][1] - ay, L = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const d = L < 0.01 ? Math.hypot(q[i][0] - ax, q[i][1] - ay) : Math.abs((q[i][0] - ax) * dy - (q[i][1] - ay) * dx) / L; if (d > md) { md = d; m = i; } } if (m > 0) { keep.add(m); cut(a, m); cut(m, b); } };
  cut(0, q.length - 1);
  return [...keep].sort((a, b) => a - b).map((i) => q[i]);
}
const out = lines.filter((l) => l.pts.length > 5).map((l) => { const [a, b] = l.p.split(',').map(Number); return [a, b, tidy(l.pts).map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join(' ')]; });
fs.writeFileSync(at('src/campaign/borders.js'), `// Written by tools/build-provinces.mjs: do not edit. Lines between the towns' territories: [town, town (${WILD}: nobody's land, ${SEA}: the sea), points].\nexport const BORDERS = [\n${out.map((l) => `  [${l[0]}, ${l[1]}, '${l[2]}'],`).join('\n')}\n];\n`);
/** Grey levels a step apart, so that nothing can blur one into the next: town n is (n + 1) * 2, nobody's land 240, the sea 0. */
await sharp(Buffer.from(id.map((v) => (v === SEA ? 0 : v === WILD ? 240 : (v + 1) * 2))), { raw: { width: W, height: H, channels: 1 } }).png({ compressionLevel: 9 }).toFile(at('src/assets/provinces.png'));

const area = new Array(256).fill(0); for (const v of id) if (v !== SEA) area[v]++;
console.log(TOWNS.map((t, i) => `${t.name} ${area[i]}`).join(', '), '| nobody', area[WILD], '| lines', out.length, 'points', out.reduce((n, l) => n + l[2].split(' ').length / 2, 0));
const near = {}; for (const [a, b] of out) if (b < WILD) { (near[a] ??= new Set()).add(b); (near[b] ??= new Set()).add(a); }
const li = process.argv.indexOf('--look');
if (li > 0) {
  const c = [[200, 60, 50], [40, 150, 130], [150, 80, 160], [60, 110, 190], [180, 120, 40], [110, 160, 60], [220, 170, 60]], o = await sharp(at('src/assets/land_ground.webp')).resize(W, H).removeAlpha().raw().toBuffer();
  for (let i = 0; i < N; i++) { const v = id[i]; if (v === SEA) continue; const k = v === WILD ? [40, 40, 40] : c[TOWNS[v].prov % 7]; for (let j = 0; j < 3; j++) o[i * 3 + j] = o[i * 3 + j] * 0.4 + k[j] * 0.6; }
  const svg = `<svg width="${W}" height="${H}">${out.map((l) => { const p = l[2].split(' '); return `<polyline points="${p.map((v, i) => v + (i % 2 ? ' ' : ',')).join('')}" fill="none" stroke="${l[1] === SEA ? '#fff' : '#000'}" stroke-width="1"/>`; }).join('')}${TOWNS.map((t) => `<circle cx="${t.x}" cy="${t.y}" r="3"/><text x="${t.x + 4}" y="${t.y}" font-size="11">${t.name}</text>`).join('')}</svg>`;
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(process.argv[li + 1]);
}
