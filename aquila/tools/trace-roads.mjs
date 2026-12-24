// Lays the roads and sea lanes of the campaign map: for each route the easiest way between its two towns, by land over gentle ground
// and along valleys (and along any road already laid, so that roads join instead of running side by side), by sea over open water.
// Reads assets-src/geo/land.png and src/assets/land_height.png (tools/build-land.py). Writes src/campaign/roads.js.
//   node tools/trace-roads.mjs
// It reads the towns from src/campaign/data.js, which itself imports roads.js: keep the old roads.js in place while re-laying.
import sharp from 'sharp';
import fs from 'node:fs';
import { TOWNS, ROUTES, MAP } from '../src/campaign/data.js';

const W = MAP.w, H = MAP.h, N = W * H, at = (f) => new URL('../' + f, import.meta.url).pathname;
const read = async (f) => { const { data, info } = await sharp(at(f)).raw().toBuffer({ resolveWithObject: true }); return (i, c = 0) => data[i * info.channels + c]; };
const g = await read('assets-src/geo/land.png'), h = await read('src/assets/land_height.png');
const high = new Float32Array(N), off = new Float32Array(N), land = new Uint8Array(N), road = new Uint8Array(N);
for (let i = 0; i < N; i++) { high[i] = (((h(i, 0) << 8) + h(i, 1)) / 65535) * 48 - 12; off[i] = (h(i, 2) - 128) / 8; land[i] = g(i) === 255 ? 1 : g(i) > 60 ? 2 : 0; }

const dist = new Float64Array(N), prev = new Int32Array(N), shy = new Float32Array(N);
function trace(A, B, sea) {
  // a road goes round a town that it is not for: one cannot march through another's gates
  shy.fill(1); if (!sea) for (const t of TOWNS) if (t !== A && t !== B) for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) { const d = Math.hypot(x, y); if (d < 14) shy[(Math.round(t.y) + y) * W + Math.round(t.x) + x] = d < 11 ? 14 : 4; }
  const start = Math.round(A.y) * W + Math.round(A.x), goal = Math.round(B.y) * W + Math.round(B.x), hk = [], hv = [];
  dist.fill(1e12); dist[start] = 0; prev[start] = -1;
  const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v0 = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return v0; };
  push(0, start);
  while (hk.length) {
    const i = pop(); if (i === goal) break;
    const x = i % W, y = (i - x) / W, d = dist[i], ends = Math.min(Math.hypot(x - A.x, y - A.y), Math.hypot(x - B.x, y - B.y));
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      if ((!u && !v) || (Math.abs(u) === 2 && Math.abs(v) !== 1) || (Math.abs(v) === 2 && Math.abs(u) !== 1)) continue; // sixteen ways to go
      const X = x + u, Y = y + v; if (X < 2 || Y < 2 || X >= W - 2 || Y >= H - 2) continue;
      const j = Y * W + X, len = Math.hypot(u, v); let c;
      if (sea) c = !land[j] ? 1 + Math.max(0, 5 + off[j]) * 0.5 : ends < 14 ? 4 : ends < 36 && high[j] < 1.4 ? 7 : 400; // (a port may lie some way up a river)
      else if (land[j] !== 1) c = land[j] === 2 ? 25 : off[j] > -4 ? 14 : 400; // (a strait can be ferried over, at a price)
      else { const up = Math.abs(high[j] - high[i]) / len; c = (1 + up * up * 9 + up * 2.2 + Math.max(0, high[j] - 8) * 0.16 + Math.max(0, 1.6 - off[j]) * 0.8) * (shy[j] > 1 ? shy[j] : road[j] ? 0.45 : 1); }
      const e = d + c * len; if (e < dist[j]) { dist[j] = e; prev[j] = i; push(e, j); }
    }
  }
  const line = []; for (let i = goal; i >= 0; i = prev[i]) line.push([i % W, (i / W) | 0]); line.reverse();
  if (!sea) for (const [x, y] of line) for (const o of [0, 1, W]) road[y * W + x + o] = 1;
  line[0] = [A.x, A.y]; line[line.length - 1] = [B.x, B.y];
  let q = line; const n = q.length;
  for (let s = 0; s < (sea ? 40 : 7); s++) q = q.map((p, i) => (i && i < n - 1 ? [p[0] / 2 + (q[i - 1][0] + q[i + 1][0]) / 4, p[1] / 2 + (q[i - 1][1] + q[i + 1][1]) / 4] : p));
  const keep = new Set([0, n - 1]), tol = sea ? 0.4 : 0.14;
  const cut = (a, b) => { let m = -1, md = tol; const [ax, ay] = q[a], dx = q[b][0] - ax, dy = q[b][1] - ay, L = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((q[i][0] - ax) * dy - (q[i][1] - ay) * dx) / L; if (d > md) { md = d; m = i; } } if (m > 0) { keep.add(m); cut(a, m); cut(m, b); } };
  cut(0, n - 1);
  return [...keep].sort((a, b) => a - b).map((i) => q[i]);
}
const out = new Array(ROUTES.length), size = (r) => Math.hypot(TOWNS[r.a].x - TOWNS[r.b].x, TOWNS[r.a].y - TOWNS[r.b].y);
for (const i of ROUTES.map((_, i) => i).sort((a, b) => size(ROUTES[a]) - size(ROUTES[b]))) { const r = ROUTES[i]; out[i] = trace(TOWNS[r.a], TOWNS[r.b], r.sea); }
fs.writeFileSync(at('src/campaign/roads.js'), '// Written by tools/trace-roads.mjs: do not edit. The line of each route in src/campaign/data.js, in the same order: x, y, x, y ...\nexport const ROADS = [\n' + out.map((l, i) => `  [${l.map((p) => p.map((v) => +v.toFixed(1)).join(', ')).join(', ')}], // ${TOWNS[ROUTES[i].a].name} - ${TOWNS[ROUTES[i].b].name}`).join('\n') + '\n];\n');
console.log(out.length, 'routes,', out.reduce((n, l) => n + l.length, 0), 'points');
