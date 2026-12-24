// The lie of the skin, sculpted by rule: the folds everybody has, and the lines that come with the years. Drawn over a plain head by its own
// landmarks (millimetres round from the middle of the face, and up from the eyes), and laid out on the cast's skin picture by build-cast.mjs.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = (t) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j); return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b) * 2 - 1; };

/** A crease: [[round, up], …], how wide and how deep in millimetres; one below nought is a ridge. on: which side only. */
const YOUNG = [
  { at: [[19, 3], [24, 7.4], [32, 9.2], [41, 7.2], [48, 0]], w: 0.8, d: 0.42 }, // the fold of the upper lid
  { at: [[20, -9], [27, -14], [36, -14.5], [45, -9]], w: 1.6, d: 0.16 },
  { at: [[18, -40], [22.5, -50], [28, -61], [32, -72]], w: 2.6, d: 0.19 }, // from nose to mouth
  { at: [[14, -33], [17.5, -39], [16, -45]], w: 1.1, d: 0.28 }, // round the wing of the nose
  { at: [[3.8, -50], [4.6, -57], [5.6, -64]], w: 1.4, d: -0.22 }, // the two ridges under the nose
  { at: [[0, -94], [10, -93], [19, -97]], w: 2.6, d: 0.14 }, // over the chin
  { at: [[27, -76.5], [30, -78]], w: 1.4, d: 0.14 },
  { at: [[7.5, 15], [9, 27]], w: 1.3, d: 0.07 }, { at: [[0, 45], [22, 47], [40, 44]], w: 1.1, d: 0.05 }, { at: [[0, 55], [20, 57], [36, 54]], w: 1.1, d: 0.05 },
  { at: [[0, -146], [30, -143], [58, -136]], w: 1.4, d: 0.22 },
];
const OLD = [
  ...[[35, 0.26], [43, 0.50], [51.5, 0.44], [60, 0.24]].map(([y, d], i) => ({ at: [[0, y - 1.6], [9, y - 0.6], [20, y + 1.8], [32, y + 1.2], [44 - i * 2, y - 3.5]], w: 1.0, d, wave: 1.3 })), // across the forehead
  { at: [[7, 11], [8, 19], [10.5, 30]], w: 1.1, d: 0.68 }, { at: [[3, 14], [3.6, 24]], w: 0.8, d: 0.30, on: 1 }, // between the brows
  { at: [[0, 6.5], [5, 6], [9, 3]], w: 0.9, d: 0.34 },
  { at: [[50, 1], [57, 5], [66, 12]], w: 0.8, d: 0.46 }, { at: [[51, -2.5], [59, -1.5], [69, 1]], w: 0.8, d: 0.52 }, { at: [[50, -6], [57, -9], [66, -13]], w: 0.8, d: 0.44 }, { at: [[47, -10], [53, -16], [59, -24]], w: 0.8, d: 0.32 }, // at the corner of the eye
  { at: [[17, -7], [23, -14], [31, -18], [41, -16.5], [48, -10]], w: 1.2, d: 0.55 }, { at: [[19, -14], [28, -23], [39, -24], [50, -18]], w: 1.6, d: 0.42 }, { at: [[24, -9.5], [33, -12], [43, -9.5]], w: 0.7, d: 0.24 },
  { at: [[15.5, -36], [22, -48], [28.5, -60], [33.5, -72], [35.5, -82]], w: 1.7, d: 1.05 }, { at: [[37, -62], [41, -73], [42, -84]], w: 1.3, d: 0.34 },
  { at: [[29, -79], [32.5, -87], [33.5, -98]], w: 1.4, d: 0.70 }, { at: [[0, -95], [11, -94], [21, -98]], w: 2.2, d: 0.40 },
  { at: [[44, -78], [47, -92], [46, -104]], w: 1.4, d: 0.24 }, { at: [[56, -34], [54, -50], [50, -64]], w: 1.2, d: 0.20 },
  ...[2, 6, 9.6, 13.4, 17.5].map((s) => ({ at: [[s, -59.5], [s * 1.05, -67]], w: 0.55, d: 0.20 })), ...[3, 8, 13].map((s) => ({ at: [[s, -87], [s * 1.08, -92]], w: 0.6, d: 0.15 })),
  { at: [[0, -138], [28, -135], [56, -128]], w: 1.3, d: 0.55 }, { at: [[0, -152], [30, -149], [60, -141]], w: 1.3, d: 0.62 }, { at: [[0, -167], [34, -163], [60, -156]], w: 1.4, d: 0.45 }, { at: [[13, -118], [15, -140], [12, -165]], w: 2.2, d: -0.55 },
];
/** Smooths a crease's corners into a curve, once. */
const curve = (c) => { const P = c.at, out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], d = P[i + 1], e = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, q = (n) => 0.5 * (2 * b[n] + (d[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * d[n] - e[n]) * t * t + (3 * b[n] - a[n] - 3 * d[n] + e[n]) * t * t * t); out.push([q(0), q(1)]); } } out.push(P[P.length - 1]); const xs = out.map((p) => p[0]), ys = out.map((p) => p[1]), m = c.w * 5 + 2; return { ...c, line: out, box: [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m] }; };
const SET = { young: YOUNG.map(curve), old: OLD.map(curve) };
function creases(list, x, s0, y) {
  let h = 0; const flat = s0 - 4 * (1 - Math.exp(-s0 / 4)) + 0.06 * x * Math.exp(-s0 / 30); for (const c of list) {
    const s = c.at[0][0] === 0 ? flat : s0; // (those that cross the middle cross it level)
    if (s < c.box[0] || s > c.box[1] || y < c.box[2] || y > c.box[3] || (c.on && Math.sign(x) !== c.on)) continue; const L = c.line; let best = 1e9, along = 0;
    for (let i = 0; i < L.length - 1; i++) { const ax = L[i][0], ay = L[i][1], bx = L[i + 1][0] - ax, by = L[i + 1][1] - ay, t = clamp(((s - ax) * bx + (y - ay) * by) / (bx * bx + by * by)), d = (s - ax - bx * t) ** 2 + (y - ay - by * t) ** 2; if (d < best) { best = d; along = (i + t) / (L.length - 1); } }
    const q = Math.sqrt(best) / c.w, end = c.at[0][0] === 0 ? 1 - ease(0.72, 1, along) : ease(0, 0.16, along) * (1 - ease(0.7, 1, along)); // (those that cross the middle do not stop there)
    const broken = c.w < 1.2 ? 0.75 + 0.25 * noise(x * 0.16 + c.d * 40, y * 0.16) : 1; h += -c.d * end * broken * (Math.exp(-q * q) - 0.34 * Math.exp(-(((q - 2.3) / 1.3) ** 2)));
  }
  return h;
}
/** How the skin lies at a point of the plain head, in millimetres. x: to his left, y: up from the eyes, z: forward of them. Returns [what everybody has, what the years add]. */
export function reliefAt(x0, y0, z) {
  const x = x0 + 0.9 * noise(x0 * 0.11 + 7, y0 * 0.11), y = y0 + 0.9 * noise(x0 * 0.10, y0 * 0.10 + 31) + 0.3 * noise(x0 * 0.45, y0 * 0.45), s = Math.atan2(Math.abs(x), z + 70) * 78;
  let a = creases(SET.young, x, s, y), b = creases(SET.old, x, s, y);
  // the lips are pleated from top to bottom
  const lip = ease(25, 18, s) * ease(-90, -84, y0) * ease(-65, -70, y0); if (lip) { const f = (k, o) => Math.abs(noise(x0 * k + o + 0.4 * noise(x0 * 0.3, y0 * 0.25), y0 * 0.05 + o)); a += lip * (0.13 * f(0.55, 3) + 0.07 * f(1.1, 9) - 0.07); }
  // and old skin is crossed all over with fine lines, thickest about the eyes
  const web = (k, u, v) => 1 - Math.abs(noise(u * k + 0.8 * noise(u * 0.2, v * 0.2), v * k * 0.28)) * 2, eye = Math.exp(-(((s - 36) / 24) ** 2 + ((y + 4) / 20) ** 2)); b -= (0.05 + 0.10 * eye) * (Math.max(0, web(0.5, x * 0.8 + y * 0.6, y * 0.8 - x * 0.6)) + Math.max(0, web(0.5, x * 0.8 - y * 0.6, y * 0.8 + x * 0.6)) - 0.8) * ease(66, 58, y);
  return [a, b];
}

/** How shut in each point is (0 to 1), and how it curves (below nought in a hollow), from the triangles themselves. P: metres; T: triangles; more: other solid triangles ([P, T]). */
export function shadeOf(P, T, more = [], { rays = 72, reach = 0.05 } = {}) {
  const n = P.length / 3, N = new Float32Array(n * 3), tris = [];
  for (const [Q, U] of [[P, T], ...more]) for (let t = 0; t < U.length; t += 3) { const [a, b, c] = [U[t] * 3, U[t + 1] * 3, U[t + 2] * 3]; tris.push(Q[a], Q[a + 1], Q[a + 2], Q[b] - Q[a], Q[b + 1] - Q[a + 1], Q[b + 2] - Q[a + 2], Q[c] - Q[a], Q[c + 1] - Q[a + 1], Q[c + 2] - Q[a + 2]); if (Q === P) { const o = tris.length - 6, x = tris[o + 1] * tris[o + 5] - tris[o + 2] * tris[o + 4], y = tris[o + 2] * tris[o + 3] - tris[o] * tris[o + 5], z = tris[o] * tris[o + 4] - tris[o + 1] * tris[o + 3]; for (const k of [a, b, c]) { N[k] += x; N[k + 1] += y; N[k + 2] += z; } } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
  // a grid of boxes, each with the triangles that touch it
  const C = 0.006, grid = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512), F = Math.floor;
  for (let t = 0; t < tris.length; t += 9) { const lo = [], hi = []; for (let k = 0; k < 3; k++) { const a = tris[t + k], b = a + tris[t + 3 + k], c = a + tris[t + 6 + k]; lo.push(F(Math.min(a, b, c) / C)); hi.push(F(Math.max(a, b, c) / C)); } for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = key(i, j, k); (grid.get(q) || grid.set(q, []).get(q)).push(t); } }
  const hit = (ox, oy, oz, dx, dy, dz) => { let near = reach, last = -1; for (let s = 0; s < near + C; s += C * 0.5) { const q = key(F((ox + dx * s) / C), F((oy + dy * s) / C), F((oz + dz * s) / C)); if (q === last) continue; last = q; const L = grid.get(q); if (!L) continue; for (const t of L) { const ax = tris[t + 3], ay = tris[t + 4], az = tris[t + 5], bx = tris[t + 6], by = tris[t + 7], bz = tris[t + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-14) continue; const tx = ox - tris[t], ty = oy - tris[t + 1], tz = oz - tris[t + 2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue; const d = (bx * qx + by * qy + bz * qz) / det; if (d > 0.0002 && d < near) near = d; } } return near / reach; };
  const open = new Float32Array(n), dirs = Array.from({ length: rays }, (_, i) => { const r = Math.sqrt((i + 0.5) / rays), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
  for (let i = 0; i < n; i++) { const x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2], s = Math.sign(z) || 1, a = -1 / (s + z), b = x * y * a, U = [1 + s * x * x * a, s * b, -s * x], W = [b, s + y * y * a, -y]; let sum = 0; for (const [p, q, r] of dirs) { const h = hit(P[i * 3] + x * 0.0006, P[i * 3 + 1] + y * 0.0006, P[i * 3 + 2] + z * 0.0006, U[0] * p + W[0] * q + x * r, U[1] * p + W[1] * q + y * r, U[2] * p + W[2] * q + z * r); sum += h ** 0.7; } open[i] = sum / rays; }
  const bend = new Float32Array(n), many = new Float32Array(n); for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + (e + 1) % 3]; const d = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, c = ((N[b * 3] - N[a * 3]) * d[0] + (N[b * 3 + 1] - N[a * 3 + 1]) * d[1] + (N[b * 3 + 2] - N[a * 3 + 2]) * d[2]) / l; bend[a] += c; bend[b] += c; many[a]++; many[b]++; }
  for (let i = 0; i < n; i++) bend[i] /= many[i] || 1; return { open, bend }; // bend: one over the radius, in metres
}
