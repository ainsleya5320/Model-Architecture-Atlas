// Traces the roads painted on the campaign map, so that armies march along what the player sees.
// For each route it finds the cheapest path between its two towns over the map image: on land,
// painted road is cheap and open country dear; at sea, the shortest course over open water (the
// dashed lanes painted on the map are not followed). Writes src/campaign/roads.js.
//   node tools/trace-roads.mjs [--mask out.png]     (--mask also saves what it took for road and water)
// It reads the town positions from src/campaign/data.js, which itself imports roads.js: keep the
// old roads.js in place while re-tracing.
import sharp from 'sharp';
import fs from 'node:fs';
import { TOWNS, ROUTES, MAP } from '../src/campaign/data.js';

const SRC = new URL('../src/assets/campaign_map.jpg', import.meta.url).pathname;
const W = 1320, H = 960, K = W / MAP.w; // work at half the image's size: a road is still two or three pixels wide
const { data } = await sharp(SRC).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const at = (x, y) => (y * W + x) * 3;
const road = new Uint8Array(W * H), water = new Uint8Array(W * H), lane = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = at(x, y), r = data[o], g = data[o + 1], b = data[o + 2];
  if (b > r + 30 && b >= g - 5) water[y * W + x] = 1;
  if (r > 196 && g > 172 && b > 105 && b < 200 && r - b > 34 && r - g < 42 && r >= g) road[y * W + x] = 1;
  if (r > 140 && g > 185 && b > 140 && g > r) lane[y * W + x] = 1; // the pale dashes of a sea lane
}
// the pale line along a shore is not a road: drop anything with water close by. A lane's dashes must have water all round.
const near = (mask, x, y, R) => { let n = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H && mask[Y * W + X]) n++; } return n; };
const road2 = new Uint8Array(W * H), lane2 = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  if (road[i] && !near(water, x, y, 3) && near(road, x, y, 3) <= 24) road2[i] = 1; // (and a road is a thin line: a pale mountainside is not one)
  if (lane[i] && near(water, x, y, 4) > 50) lane2[i] = 1;
}

if (process.argv.includes('--mask')) {
  const out = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { out[i * 3] = road2[i] ? 255 : 0; out[i * 3 + 1] = lane2[i] ? 255 : 0; out[i * 3 + 2] = water[i] ? 120 : 0; }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(process.argv[process.argv.indexOf('--mask') + 1]);
}

// ---------- cheapest path between two towns ----------
class Heap {
  constructor() { this.k = []; this.v = []; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() {
    const K = this.k, V = this.v, top = V[0], k = K.pop(), v = V.pop(), n = K.length;
    if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
    return top;
  }
  get size() { return this.k.length; }
}
const dist = new Float32Array(W * H), prev = new Int32Array(W * H);
function trace(ax, ay, bx, by, cost) {
  const m = 170, x0 = Math.max(0, Math.min(ax, bx) - m), x1 = Math.min(W - 1, Math.max(ax, bx) + m), y0 = Math.max(0, Math.min(ay, by) - m), y1 = Math.min(H - 1, Math.max(ay, by) + m);
  dist.fill(Infinity);
  const heap = new Heap(), start = ay * W + ax, goal = by * W + bx;
  dist[start] = 0; prev[start] = -1; heap.push(0, start);
  while (heap.size) {
    const i = heap.pop();
    if (i === goal) break;
    const x = i % W, y = (i - x) / W, d = dist[i];
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      if (!j && !k) continue;
      const X = x + k, Y = y + j;
      if (X < x0 || X > x1 || Y < y0 || Y > y1) continue;
      const n = Y * W + X, nd = d + cost[n] * (j && k ? 1.4142 : 1);
      if (nd < dist[n]) { dist[n] = nd; prev[n] = i; heap.push(nd, n); }
    }
  }
  const out = [];
  for (let i = goal; i >= 0; i = prev[i]) out.push([i % W, Math.floor(i / W)]);
  return out.reverse();
}
/** Douglas-Peucker. */
function simplify(pts, eps) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * (by - ay) - (pts[i][1] - ay) * (bx - ax)) / L; if (d > worst) { worst = d; at = i; } }
    if (worst > eps) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
/** Rounds the corners of a polyline (Chaikin), keeping its ends. */
const smooth = (pts) => [pts[0], ...pts.slice(0, -1).flatMap((p, i) => { const q = pts[i + 1]; return [[p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]]; }), pts[pts.length - 1]];
const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

// by land a painted road is much the cheapest going, and the sea is all but barred; by sea it is the other way about,
// with a little help to the open water so that a lane does not hug the shore
const land = new Float32Array(W * H), sea = new Float32Array(W * H), rough = new Float32Array(W * H), portage = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  land[i] = water[i] ? 70 : road2[i] ? 1 : 16;
  sea[i] = water[i] ? (near(water, x, y, 4) > 76 ? 1 : 2.2) : 30;
  rough[i] = water[i] ? 70 : road2[i] ? 1 : 5; // for a route the painting has no road of its own for: use what roads lie along the way
  portage[i] = water[i] ? sea[i] : 6; // for a crossing between towns that stand inland
}
const roads = [], report = [];
ROUTES.forEach((r, ri) => {
  const A = TOWNS[r.a], B = TOWNS[r.b], ax = Math.round(A.x * K), ay = Math.round(A.y * K), bx = Math.round(B.x * K), by = Math.round(B.y * K);
  const straight = Math.hypot(bx - ax, by - ay), measure = (p) => [p.filter(([x, y]) => (r.sea ? water : road2)[y * W + x]).length / p.length, lengthOf(p) / straight];
  let raw = trace(ax, ay, bx, by, r.sea ? sea : land), [on, ratio] = measure(raw), how = '';
  // near enough: a path that is mostly painted road, and not a wild detour; a ship may go the long way round a cape
  let good = r.sea ? on > 0.9 && ratio < 4.5 : on > 0.55 && ratio < 2.1;
  if (!good) { raw = trace(ax, ay, bx, by, r.sea ? portage : rough); [on, ratio] = measure(raw); good = ratio < (r.sea ? 2 : 1.5); how = r.sea ? ' (part overland)' : ' (part off the roads)'; }
  let pts = good ? smooth(simplify(raw, 1.6)).map(([x, y]) => [x / K, y / K]) : [[A.x, A.y], [B.x, B.y]];
  pts[0] = [A.x, A.y]; pts[pts.length - 1] = [B.x, B.y];
  roads.push(pts);
  report.push(`${String(ri).padStart(2)} ${(A.name + ' – ' + B.name).padEnd(28)} ${r.sea ? 'sea ' : 'land'} on ${(on * 100).toFixed(0).padStart(3)}%  x${ratio.toFixed(2)}  ${good ? pts.length + ' points' + how : 'STRAIGHT'}`);
});
console.log(report.join('\n'));
const body = roads.map((pts) => '  [' + pts.map(([x, y]) => `${+x.toFixed(1)},${+y.toFixed(1)}`).join(', ') + '],').join('\n');
fs.writeFileSync(new URL('../src/campaign/roads.js', import.meta.url), `// Written by tools/trace-roads.mjs from the painted map: for each route (in the order of ROUTES in data.js) the line it\n// follows on the map, as x, y pairs from its first town to its second. Do not edit by hand.\nexport const ROADS = [\n${body}\n];\n`);
