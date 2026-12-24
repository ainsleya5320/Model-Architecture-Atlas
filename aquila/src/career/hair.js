// Hair for the cast, grown lock by lock on each man's own scalp: where it starts, which way it lies from the crown, how long and how curly.
// Also his eyebrows, the shadow of his beard, and the shader that lights hair along its length.
import * as THREE from 'three';

const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, D = Math.PI / 180;
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), c = f(z - k), h = (u, v, w) => hash(i + u, j + v, k + w); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), a), mix(h(0, 1, 0), h(1, 1, 0), a), b), mix(mix(h(0, 0, 1), h(1, 0, 1), a), mix(h(0, 1, 1), h(1, 1, 1), a), b), c) * 2 - 1; }
/** The line hair starts from: degrees round from the brow, and metres above the eyes. */
const LINE = [[0, 0.069], [18, 0.070], [32, 0.068], [44, 0.054], [55, 0.034], [63, 0.008], [69, -0.012], [78, -0.012], [86, 0.026], [100, 0.031], [112, 0.018], [122, -0.016], [136, -0.045], [160, -0.062], [180, -0.066]];
const lineAt = (deg) => { let i = 0; while (i < LINE.length - 2 && LINE[i + 1][0] < deg) i++; const [a, b] = [LINE[i], LINE[i + 1]]; return mix(a[1], b[1], ease(a[0], b[0], deg)); };

/** How each cut of hair lies. Lengths in metres; recede: how far the line has gone back; thin: how much is left on top. */
export const CUTS = {
  caesar: { top: 0.034, fringe: 0.024, side: 0.017, nape: 0.017, lift: 1, curl: 0.12, messy: 0.30, side_: 0.25, thin: 1, recede: 0 }, // combed forward from the crown
  swept: { top: 0.048, fringe: 0.040, side: 0.020, nape: 0.022, lift: 1.5, curl: 0.18, messy: 0.26, side_: 1.15, thin: 1, recede: 0.004 }, // over to one side
  curls: { top: 0.040, fringe: 0.032, side: 0.024, nape: 0.024, lift: 1.5, curl: 0.62, messy: 0.42, side_: 0.1, thin: 1, recede: 0.002 },
  close: { top: 0.015, fringe: 0.012, side: 0.009, nape: 0.009, lift: 0.6, curl: 0.05, messy: 0.25, side_: 0.1, thin: 1, recede: 0.003 },
  old: { top: 0.026, fringe: 0.020, side: 0.017, nape: 0.017, lift: 0.7, curl: 0.12, messy: 0.35, side_: 0.4, thin: 0.42, recede: 0.020 },
  worn: { top: 0.026, fringe: 0.020, side: 0.015, nape: 0.015, lift: 0.8, curl: 0.1, messy: 0.3, side_: 0.35, thin: 0.8, recede: 0.011 },
  back: { top: 0.050, fringe: 0.045, side: 0.045, nape: 0.03, lift: 0.15, curl: 0.03, messy: 0.1, side_: 0, thin: 1, recede: 0, rim: 0.016, back: 1 },
  mane: { top: 0.215, fringe: 0.20, side: 0.17, nape: 0.12, lift: 1.3, curl: 0.10, messy: 0.12, side_: 0, thin: 1, recede: 0.002, hang: 1 }, // parted in the middle and left to grow, as they do beyond the Rhine
  beard: { top: 0.024, fringe: 0.024, side: 0.024, nape: 0.024, lift: 1.1, curl: 0.3, messy: 0.3, side_: 0, thin: 1, recede: 0, beard: 1 }, // a woman's, drawn back: only the first of it, over the rest
};

/** What is needed to know about a head: its eyes, its middle, how far out the skull is in every direction. P: points in metres; n of them. */
export function readHead(P, eyes) {
  let ex = 0, ey = 0, ez = 0, m = 0; for (let i = 0; i < eyes.length; i += 3) if (eyes[i] > 0) { ex += eyes[i]; ey += eyes[i + 1]; ez += eyes[i + 2]; m++; } ex /= m; ey /= m; ez /= m;
  let top = 0, back = 9; const pts = []; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > ey - 0.13) { pts.push(P[i], P[i + 1], P[i + 2]); if (P[i + 1] > ey) { top = Math.max(top, P[i + 1]); back = Math.min(back, P[i + 2]); } }
  const c = [0, ey + 0.03, (back + ez + 0.012) / 2], A = 72, B = 40, R = new Float32Array(A * B), dirs = [], rs = []; for (let i = 0; i < pts.length; i += 3) { const d = [pts[i] - c[0], pts[i + 1] - c[1], pts[i + 2] - c[2]], l = Math.hypot(...d); if (l < 0.05) continue; dirs.push(d[0] / l, d[1] / l, d[2] / l); rs.push(l); }
  for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) { const th = a / A * Math.PI * 2, ph = (b / (B - 1) - 0.5) * Math.PI, x = Math.sin(th) * Math.cos(ph), y = Math.sin(ph), z = Math.cos(th) * Math.cos(ph); let s = 0, w = 0; for (let i = 0; i < rs.length; i++) { const q = 1 - (x * dirs[i * 3] + y * dirs[i * 3 + 1] + z * dirs[i * 3 + 2]); if (q > 0.03 && w) continue; const k = 1 / (q * q + 1e-6); s += rs[i] * k; w += k; } R[b * A + a] = s / w; }
  const out = (x, y, z) => { const l = Math.hypot(x - c[0], y - c[1], z - c[2]) || 1, a = ((Math.atan2(x - c[0], z - c[2]) / Math.PI / 2 + 1) % 1) * A, b = clamp(Math.asin(clamp((y - c[1]) / l, -1, 1)) / Math.PI + 0.5) * (B - 1), i = Math.floor(a), j = Math.min(B - 2, Math.floor(b)), f = a - i, g = b - j, at = (u, v) => R[v * A + (u % A)]; return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g); };
  return { eye: [ex, ey, ez], top, c, out };
}
/** How much hair grows at a point of the scalp (0 to 1), for a cut. */
export function grows(H, cut, x, y, z) { const deg = Math.atan2(Math.abs(x), z - H.c[2]) / D, tall = (H.top - H.eye[1]) / 0.117, front = ease(70, 40, deg), line = H.eye[1] + (lineAt(deg) + cut.recede * front * (1 + 0.9 * ease(12, 34, deg))) * tall + 0.0045 * noise(x * 70, y * 70, z * 70) + 0.002 * noise(x * 260, y * 260, z * 260); return ease(-0.005, cut.rim ? 0.008 : 0.015, y - line); }
/** Where a man's beard would be. */
export function beardAt(H, x, y, z) { const u = y - H.eye[1], deg = Math.atan2(Math.abs(x), z - H.c[2]) / D, jaw = ease(-0.040, -0.062, u + 0.028 * ease(20, 60, deg) * -1) * ease(-0.150, -0.118, u), lips = Math.exp(-(((x / 0.026) ** 2 + ((u + 0.068) / 0.0085) ** 2) ** 2)); return z > H.c[2] - 0.01 ? jaw * (1 - lips) * ease(92, 76, deg) : 0; }

/** Grows it. Returns a geometry of tapering locks. geometry: his skin. */
export function growHair(geometry, H, cut, { seed = 1, dense = 1, grey = 0 } = {}) {
  let r = seed * 7919 + 13; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), much = cut.beard ? (x, y, z) => beardAt(H, x, y, z) : (x, y, z) => grows(H, cut, x, y, z), A = geometry.attributes.position, idx = geometry.index.array, tris = [], area = []; let sum = 0;
  for (let t = 0; t < idx.length; t += 3) { const v = [idx[t], idx[t + 1], idx[t + 2]]; if (A.getY(v[0]) < H.eye[1] - (cut.beard ? 0.16 : 0.09)) continue; const p = v.map((k) => [A.getX(k), A.getY(k), A.getZ(k)]), g = Math.max(...p.map((q) => much(...q))); if (g <= 0.01) continue; const u = p[1].map((q, k) => q - p[0][k]), w = p[2].map((q, k) => q - p[0][k]), a = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; tris.push(p); if (cut.beard) p.N = [0, 1, 2].map((k) => v.reduce((q, c) => q + geometry.attributes.normal.getComponent(c, k), 0) / 3); sum += a; area.push(sum); }
  const count = Math.round((cut.hang ? 8500 : cut.rim ? 17000 : cut.beard ? 6500 : 15000) * dense), CELL = cut.curl > 0.5 ? 0.013 : cut.beard ? 0.007 : 0.010, seg = cut.hang ? (dense < 0.5 ? 5 : 10) : dense < 0.5 ? 2 : 4, pos = [], nor = [], col = [], uv = [], ind = []; if (!tris.length) return new THREE.BufferGeometry(); const crown = [0.010, H.c[1] + (H.top - H.c[1]) * 0.86, H.c[2] - 0.052], side = cut.part || 1;
  for (let n = 0; n < count; n++) {
    const pick = rnd() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < pick) lo = m + 1; else hi = m; } let a = Math.sqrt(rnd()), b = rnd(); const T = tris[lo], p = [0, 1, 2].map((k) => T[0][k] * (1 - a) + T[1][k] * a * (1 - b) + T[2][k] * a * b), g = much(...p); if (rnd() > g) continue;
    const up = (p[1] - H.eye[1]) * 0.117 / (H.top - H.eye[1]), high = ease(0.045, 0.085, up), deg = Math.atan2(Math.abs(p[0]), p[2] - H.c[2]) / D, front = ease(62, 30, deg); if (rnd() > mix(1, cut.thin, ease(0.07, 0.10, up))) continue;
    if (cut.rim) { const line = lineAt(deg) + 0.0; if (up - line > cut.rim * (0.4 + rnd()) || deg > 80) continue; }
    const N = p.map((v, k) => v - H.c[k]), nl = Math.hypot(...N); for (let k = 0; k < 3; k++) N[k] /= nl; if (cut.beard) { const l = Math.hypot(...T.N); for (let k = 0; k < 3; k++) N[k] = T.N[k] / l; }
    // which way it lies: away from the crown, and to one side on top
    let f = cut.hang ? [(p[0] + 0.006 * noise(p[2] * 90, 3, seed) > 0 ? 1 : -1), -0.35, deg < 60 ? -0.55 : -0.25] : cut.beard ? [p[0] * 0.25, -0.1, 0.02] : cut.back ? [-p[0] * 0.7, 0.05 - up * 0.3, -0.1] : p.map((v, k) => v - crown[k]); const spin = noise(p[0] * 42 + seed, p[1] * 42, p[2] * 42) * cut.messy * 1.6 + (rnd() - 0.5) * cut.messy; if (!cut.back && !cut.beard && !cut.hang) { const s = cut.side_ * high * 0.045; f[0] += side * s; f[1] -= 0.012 * (1 - high); if (high < 0.5) f[2] += (deg < 90 ? 0.012 : -0.004) * (1 - high); }
    const flat = (v, m) => { const d = v[0] * m[0] + v[1] * m[1] + v[2] * m[2], q = v.map((x, k) => x - m[k] * d), l = Math.hypot(...q) || 1; return q.map((x) => x / l); }; f = flat(f, N); const across = [N[1] * f[2] - N[2] * f[1], N[2] * f[0] - N[0] * f[2], N[0] * f[1] - N[1] * f[0]], cs = Math.cos(spin), sn = Math.sin(spin); f = f.map((v, k) => v * cs + across[k] * sn);
    const cell = p.map((v) => Math.floor(v / CELL)), tuft = [0, 1, 2, 3].map((k) => hash(cell[0] + k * 17 + seed, cell[1], cell[2])), pull = flat([0, 1, 2].map((k) => (cell[k] + 0.2 + 0.6 * tuft[k]) * CELL - p[k]), N), reach = dense < 0.5 || cut.rim ? 0 : Math.min(CELL, Math.hypot(...[0, 1, 2].map((k) => (cell[k] + 0.2 + 0.6 * tuft[k]) * CELL - p[k]))) * (cut.beard ? 0.5 : 0.62); // locks draw together towards their ends
    const near = cut.beard ? 1 : clamp((up - lineAt(deg) - cut.recede) / 0.022), long = mix(deg > 118 ? cut.nape : cut.side, mix(cut.top, cut.fringe, front * (1 - near)), high) * mix(0.75, 1.45, rnd()) * (dense < 0.5 ? 1 : mix(0.72, 1.2, tuft[3])) * (cut.beard || cut.rim || cut.hang ? 1 : 1 - 0.6 * ease(50, 58, deg) * ease(88, 80, deg) * ease(0.030, 0.004, up)) * (cut.beard ? mix(0.42, 1, ease(-0.066, -0.088, p[1] - H.eye[1] + Math.max(0, Math.abs(p[0]) - 0.028) * -1.4)) : 1), layer = rnd(), lift = (0.0012 + layer * 0.0075 * cut.lift * mix(0.45, 1, high)) * mix(0.5, 1, near), fine = rnd() < 0.10, edge = cut.beard ? 1 : mix(0.45, 1, near), wide = (fine ? 0.0004 : mix(0.0008, 0.0019, rnd()) * edge) * (dense < 0.5 ? 3.9 : 1) * (cut.rim ? 0.34 : cut.curl > 0.5 ? 1.2 : 1), turnBy = noise(p[0] * 75 + seed, p[1] * 75, p[2] * 75) * 1.7 + (rnd() - 0.5) * 0.5, wave = noise(p[0] * 60, p[1] * 60 + seed, p[2] * 60) * 6 + rnd() * 0.8, at = pos.length / 3, shade = mix(0.72, 1.22, rnd()) * (0.82 + 0.36 * layer), white = rnd() < grey * 0.8 ? mix(0.5, 1, rnd()) : grey * 0.25;
    let q = p.slice(), d = f.map((v, k) => v * 0.8 + N[k] * (0.55 + 0.35 * cut.lift * high)); const dl = Math.hypot(...d); d = d.map((v) => v / dl);
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, m = q.map((v, k) => v - H.c[k]), ml = Math.hypot(...m), M = cut.beard ? N : m.map((v) => v / ml), w = wide * (i === seg ? (dense < 0.5 ? 0.12 : 0.4) : mix(cut.rim ? 0.1 : 0.75, 1, Math.sin(Math.min(1, t * 1.6) * 1.57)) * (1 - 0.55 * t * t)), S = (() => { const c = [d[1] * M[2] - d[2] * M[1], d[2] * M[0] - d[0] * M[2], d[0] * M[1] - d[1] * M[0]], l = Math.hypot(...c) || 1; return c.map((v) => v / l); })();
      for (const e of [-1, 1]) { pos.push(q[0] + S[0] * w * e, q[1] + S[1] * w * e, q[2] + S[2] * w * e); const nn = [0, 1, 2].map((k) => M[k] + S[k] * e * 0.55 + d[k] * -0.25), l = Math.hypot(...nn); nor.push(nn[0] / l, nn[1] / l, nn[2] / l); col.push(shade * mix(0.42, 1.08, ease(0, 0.55, t)), white, n * 0.6180339 % 1); uv.push(e * 0.5 + 0.5, t); }
      if (i) { const o = at + i * 2; ind.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); }
      const step = long / seg, draw = reach * (((i + 1) / seg) ** 1.4 - t ** 1.4); q = q.map((v, k) => v + d[k] * step + (i < seg ? pull[k] * draw : 0)); if (cut.beard) { d = [0, 1, 2].map((k) => d[k] * 0.55 + f[k] * 0.4 + N[k] * 0.12 + [turnBy * 0.12, -0.28, 0.06][k]); const l = Math.hypot(...d); d = d.map((v) => v / l); continue; } // on along itself, bending to the way it lies, never into the skull
      if (cut.hang && q[1] < H.c[1] + 0.012) { // below the ears it hangs, clear of the neck
        const fall = ease(H.c[1] + 0.012, H.c[1] - 0.05, q[1]), s = Math.sin(wave + t * 9) * 0.10; d = [d[0] * (1 - fall) + s * 0.6, d[1] * (1 - fall) - fall, d[2] * (1 - fall) + s - 0.05 * fall]; const l = Math.hypot(...d); d = d.map((v) => v / l); const X = q[0], Z = q[2] - H.c[2] + 0.004, w = Math.hypot(X, Z) || 1, out = 0.072 + lift * 1.3 + (q[1] < H.eye[1] - 0.17 ? 0.02 : 0); { const far = Math.min(Math.max(w, out), Math.max(out, mix(w, out + 0.012 * layer, 0.45))); q[0] = X / w * far; q[2] += Z / w * far - Z; } if (q[2] > H.eye[2] - 0.045) q[2] = H.eye[2] - 0.045; continue;
      }
      const mm = q.map((v, k) => v - H.c[k]), l2 = Math.hypot(...mm), U = mm.map((v) => v / l2), floor = H.out(...q) + lift * mix(0.7, 1, t); let lean = flat(d, U).map((v, k) => v + f[k] * 0.35); lean = flat(lean, U); const S2 = [U[1] * lean[2] - U[2] * lean[1], U[2] * lean[0] - U[0] * lean[2], U[0] * lean[1] - U[1] * lean[0]], bend = (turnBy * 0.35 + Math.sin(wave + t * 5) * 0.9 * cut.curl + turnBy * cut.curl * 1.4);
      d = lean.map((v, k) => v + S2[k] * bend * 0.6 + U[k] * (cut.curl > 0.5 ? Math.cos(wave + t * 6) * 0.6 : 0.02)); { const l = Math.hypot(...d); d = d.map((v) => v / l); } if (l2 < floor || cut.curl < 0.5) { const to = l2 < floor ? floor : mix(l2, floor, 0.6); q = U.map((v, k) => H.c[k] + v * to); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aLock', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); return g;
}

/** Eyebrows, hair by hair, on the brow that is there already (its cards tell where), moving as the face moves. */
export function growBrows(card, seed = 1, { heavy = 1, grey = 0 } = {}) {
  let r = seed * 104729 + 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), A = card.attributes.position, morph = card.morphAttributes.position || [], pos = [], nor = [], col = [], uv = [], ind = [], moved = morph.map(() => []);
  for (const s of [1, -1]) { // each brow as a run of points from its inner end to its outer, with its height at each
    let x0 = 9, x1 = 0; for (let i = 0; i < A.count; i++) { const x = A.getX(i) * s; if (x > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } } const B = 14, run = Array.from({ length: B }, () => ({ n: 0, y0: 9, y1: -9, z: 0, m: morph.map(() => [0, 0, 0]) }));
    for (let i = 0; i < A.count; i++) { const x = A.getX(i) * s; if (x <= 0) continue; const k = Math.min(B - 1, Math.floor((x - x0) / (x1 - x0) * B)), o = run[k]; o.n++; o.y0 = Math.min(o.y0, A.getY(i)); o.y1 = Math.max(o.y1, A.getY(i)); o.z += A.getZ(i); morph.forEach((m, j) => { o.m[j][0] += m.getX(i); o.m[j][1] += m.getY(i); o.m[j][2] += m.getZ(i); }); }
    for (const o of run) if (o.n) { o.z /= o.n; for (const m of o.m) for (let c = 0; c < 3; c++) m[c] /= o.n; } for (let k = 0; k < B; k++) if (!run[k].n) run[k] = { ...(run[k - 1] || run.find((o) => o.n)) }; for (let q = 0; q < 3; q++) { const old = run.map((o) => ({ ...o })); for (let k = 0; k < B; k++) for (const f of ['y0', 'y1', 'z']) { const a = old[Math.max(0, k - 1)][f], b = old[k][f], c = old[Math.min(B - 1, k + 1)][f]; run[k][f] = k && k < B - 1 ? (a + 2 * b + c) / 4 : b; } } const at = (t, f) => { const k = clamp(t) * (B - 1), i = Math.min(B - 2, Math.floor(k)); return mix(f(run[i]), f(run[i + 1]), k - i); };
    for (let n = 0; n < 420 * heavy; n++) {
      const t = 0.05 + 0.80 * rnd(), v = (rnd() + rnd()) / 2, mid = at(t, (o) => (o.y0 + o.y1) / 2), half = at(t, (o) => (o.y1 - o.y0) / 2) * 0.66 * mix(0.8, 1, ease(0, 0.2, t)) * (1 - 0.62 * ease(0.55, 1, t)), x = mix(x0, x1, t), y = mid + (v * 2 - 1) * half, slope = at(t + 0.04, (o) => (o.y0 + o.y1) / 2) - at(t - 0.04, (o) => (o.y0 + o.y1) / 2), zAt = (q) => at((q - x0) / (x1 - x0), (o) => o.z), z = zAt(x) - 0.0006;
      const long = mix(0.0045, 0.0085, rnd()), ang = mix(1.0, 0.08, ease(0, 0.4, t)) - (v - 0.5) * 0.9 + Math.atan2(slope, (x1 - x0) * 0.08) * 0.8 + (rnd() - 0.5) * 0.3, o = pos.length / 3, shade = mix(0.6, 1.05, rnd()), white = rnd() < grey ? 0.8 : 0;
      for (let i = 0; i < 4; i++) { const q = i / 3, X = x + Math.cos(ang) * long * q, Y = y + Math.sin(ang) * long * q - 0.0009 * q * q, Z = Math.min(z, zAt(X)) + 0.0010 + 0.0011 * Math.sin(q * 2.4), w = 0.00019 * (1 - 0.8 * q); for (const e of [-1, 1]) { pos.push((X - Math.sin(ang) * w * e) * s, Y + Math.cos(ang) * w * e, Z); nor.push(0.25 * s, 0.25, 0.93); col.push(shade, white, rnd()); uv.push(e * 0.5 + 0.5, q); morph.forEach((_, j) => { for (let c = 0; c < 3; c++) moved[j].push(at(t, (u) => u.m[j][c])); }); } if (i) { const a = o + i * 2; ind.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aLock', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); if (morph.length) { g.morphAttributes.position = moved.map((m) => new THREE.Float32BufferAttribute(m, 3)); g.morphTargetsRelative = true; } return g;
}

/** Hair is lit along its length: a tight pale gleam and a broad coloured one, across the way it lies. */
export function hairMaterial(color, split = 0) { // split: how many hairs each lock parts into towards its end, when seen near
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, specularIntensity: 0.3, anisotropy: 0.7, envMapIntensity: 0.45 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSplit = { value: split };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLock; varying vec3 vLock; varying vec2 vHair;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLock = aLock; vHair = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLock; varying vec2 vHair; uniform float uSplit;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (uSplit > 0.5) { float sx = vHair.x * uSplit + sin(vHair.y * 5.0 + vLock.z * 50.0) * 0.35, blur = fwidth(sx), k = fract(sin(floor(sx) * 12.99 + vLock.z * 418.7) * 43758.55), end = mix(0.55, 1.05, k), half_ = mix(0.62, 0.10, smoothstep(0.22, 1.0, vHair.y / end)) + blur * 0.55; if (blur < 0.8 ? (abs(fract(sx) - 0.5) > half_ || vHair.y > end + blur) : abs(vHair.x - 0.5) > mix(0.55, 0.10, smoothstep(0.35, 1.0, vHair.y))) discard; }\nfloat hairs = 0.5 + 0.5 * sin(vHair.x * 19.0 + vLock.z * 40.0 + sin(vHair.y * 4.0 + vLock.z * 17.0) * 1.2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.255, 0.235), vLock.y) * vLock.x * mix(0.68, 1.18, hairs);')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0); reflectedLight.directDiffuse *= 1.0 + rim * 0.5; reflectedLight.directSpecular = min(reflectedLight.directSpecular, diffuseColor.rgb * 1.6 + 0.05); }');
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}
