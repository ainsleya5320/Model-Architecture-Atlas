// Cloth, leather and plate by the sheet: a net of guide points, drawn taut over a body and given its folds. Used by toga.mjs and officer.mjs.

import { WOMAN } from '../src/career/frame.js';
export const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth noise about nought, always the same. */
const hash = (i, j, s) => { let h = (i * 374761393 + j * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1; };
export function noise(x, y, s = 1) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); }
/** The section of a fold: a round back and a narrow valley. */
export const pleat = (p, sharp = 0.05) => { const c = Math.cos(p / 2); return (Math.sqrt(c * c + sharp) - Math.sqrt(sharp)) / (Math.sqrt(1 + sharp) - Math.sqrt(sharp)); };
/** A row of folds that are not alike: x counts them; each has its own width and depth, some are shallow, and small ones ride on the great. */
export const folds = (x, along, s) => {
  const y = x + 0.34 * noise(x * 0.9, along * 0.8, s) + 0.16 * noise(x * 2.1, along * 1.9, s + 1), i = Math.floor(y), f = y - i, deep = (k) => 0.42 + 0.58 * clamp(0.62 + 0.75 * noise(k * 1.7 + 0.5, along * 0.7, s + 2)), at = 0.5 + 0.17 * noise(i * 2.3 + 0.5, along * 0.6, s + 3), g = f < at ? f / at * 0.5 : 0.5 + (f - at) / (1 - at) * 0.5;
  return pleat((g - 0.5) * TAU) * mix(mix(deep(i), (deep(i) + deep(i - 1)) / 2, clamp(1 - f * 4)), (deep(i) + deep(i + 1)) / 2, clamp(f * 4 - 3)) + 0.1 * noise(x * 2.7, along * 3, s + 4);
};
export const cr = (a, b, c, d, f) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
/** A point on a line of guides, t from 0 to 1. */
function along(list, t, ring) { const n = list.length, m = ring ? n : n - 1, s = clamp(t, 0, 1 - 1e-9) * m, i = Math.floor(s), f = s - i, at = (k) => (ring ? list[(k + n) % n] : list[clamp(k, 0, n - 1)]); return [0, 1, 2].map((q) => cr(at(i - 1)[q], at(i)[q], at(i + 1)[q], at(i + 2)[q], f)); }

/** One sheet of cloth, nu by nv points. net[k] is a line of guides across it; lines are given from its top edge to its hem. */
/** A guide point of a man's garment, where it goes on a woman's shoulders. k: 0 along the neckline. */
export function hers([x, y, z], k) { const t = ease(0.06, 0.17, Math.abs(x)); return [x - Math.sign(x) * WOMAN.in * t + (k === 0 ? Math.sign(x) * 0.006 : 0), y - WOMAN.down * t - (k === 0 ? 0.012 * ease(0.02, -0.05, z) : 0), z]; }
export class Sheet {
  constructor(net, nu, nv, ring = false) {
    this.nu = nu; this.nv = nv; this.ring = ring; const n = nu * nv; this.x = new Float64Array(n * 3); this.w = { length: n };
    for (let i = 0; i < nu; i++) { const t = ring ? i / nu : i / (nu - 1), rows = net.map((l) => along(l, t, ring)); for (let j = 0; j < nv; j++) this.x.set(along(rows, j / (nv - 1), false), (j * nu + i) * 3); }
    this.join();
  }
  id(i, j) { return j * this.nu + (this.ring ? (i + this.nu) % this.nu : clamp(i, 0, this.nu - 1)); }
  join() { const { nu, nv, ring } = this, t = [], e = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const last = i === nu - 1 && !ring; if (!last) e.push([this.id(i, j), this.id(i + 1, j), 0, 0]); if (j < nv - 1) e.push([this.id(i, j), this.id(i, j + 1), 0, 0]); if (last || j === nv - 1) continue; const a = this.id(i, j), b = this.id(i + 1, j), c = this.id(i + 1, j + 1), d = this.id(i, j + 1); t.push(a, c, d, a, b, c); } this.tri = t; this.e = e; }
  /** Which way is out. */
  normals() { const { x, tri } = this, N = new Float64Array(x.length); for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], q = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i + k] += q[k]; } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
  /** Draws it taut and keeps it clear of what lies beneath. */
  lay(field, clear, turns, pull = 0.02) {
    const { x, nu, nv, ring } = this, first = x.slice(); for (let it = 0; it < turns; it++) {
      const o = x.slice(); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const k = (j * nu + i) * 3, side = !ring && (i === 0 || i === nu - 1), end = j === 0 || j === nv - 1; if (side && end) continue;
        const nb = [...(side ? [] : [this.id(i - 1, j), this.id(i + 1, j)]), ...(end ? [] : [this.id(i, j - 1), this.id(i, j + 1)])]; for (let q = 0; q < 3; q++) { let s = 0; for (const b of nb) s += o[b * 3 + q]; x[k + q] = mix(o[k + q], s / nb.length, 0.5) + (first[k + q] - o[k + q]) * pull; }
      } this.clear(field, clear);
    } return this;
  }
  clear(field, d0) { const { x } = this, e = 0.012; for (let k = 0; k < x.length; k += 3) { const d = field.at(x[k], x[k + 1], x[k + 2]) - (typeof d0 === 'function' ? d0(k / 3) : d0); if (d >= 0) continue; const g = [field.at(x[k] + e, x[k + 1], x[k + 2]) - field.at(x[k] - e, x[k + 1], x[k + 2]), field.at(x[k], x[k + 1] + e, x[k + 2]) - field.at(x[k], x[k + 1] - e, x[k + 2]), field.at(x[k], x[k + 1], x[k + 2] + e) - field.at(x[k], x[k + 1], x[k + 2] - e)], l = Math.hypot(...g) || 1, m = Math.max(d, -0.015); for (let q = 0; q < 3; q++) x[k + q] -= g[q] / l * m; } }
  /** Brings its top edge down on what it lies on, so that a neckline does not stand away: `rows` deep, less and less. */
  snug(field, clear, rows) {
    const { x, nu, nv } = this, e = 0.008; for (let it = 0; it < 10; it++) {
      for (let j = 0; j < Math.min(rows, nv); j++) { const t = 1 - j / rows, w = t * t * (3 - 2 * t) * 0.6; for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, d = field.at(x[k], x[k + 1], x[k + 2]) - clear; if (d <= 0) continue; const g = [0, 1, 2].map((q) => { const a = [x[k], x[k + 1], x[k + 2]], b = [...a]; a[q] += e; b[q] -= e; return field.at(...a) - field.at(...b); }), l = Math.hypot(...g) || 1; for (let q = 0; q < 3; q++) x[k + q] -= g[q] / l * Math.min(d, 0.012) * w; } }
      const o = x.slice(); for (let j = 0; j < Math.min(rows, nv - 1); j++) for (let i = 0; i < nu; i++) { const nb = [this.id(i - 1, j), this.id(i + 1, j), ...(j ? [this.id(i, j - 1), this.id(i, j + 1)] : [])]; for (let q = 0; q < 3; q++) { let s = 0; for (const b of nb) s += o[b * 3 + q]; x[(j * nu + i) * 3 + q] = mix(o[(j * nu + i) * 3 + q], s / nb.length, 0.4); } }
    } return this.clear(field, clear * 0.8), this;
  }
  /** Carries the front of a woman's gown from shoulder to girdle over what lies beneath, as woven cloth does, instead of into every hollow. */
  bridge(R, pad, low = 1.1) {
    const { x, nu, nv } = this, w = new Float64Array(nu * nv), want = new Float64Array(nu * nv); for (let k = 0; k < nu * nv; k++) { const X = x[k * 3], y = x[k * 3 + 1], th = Math.atan2(X, x[k * 3 + 2]); w[k] = ease(0.165, 0.10, Math.abs(X)) * ease(1.45, 1.36, y) * ease(low - 0.06, low, y); let m = 0; for (let d = -5; d <= 5; d++) m = Math.max(m, R(th, y + d * 0.014) - Math.abs(d) * 0.0022); want[k] = m + pad; }
    for (let k = 0; k < nu * nv; k++) { const r = Math.hypot(x[k * 3], x[k * 3 + 2]) || 1e-6, t = mix(r, Math.max(r, want[k]), w[k]) / r; x[k * 3] *= t; x[k * 3 + 2] *= t; }
    for (let it = 0; it < 14; it++) { const o = x.slice(); for (let j = 1; j < nv - 1; j++) for (let i = 0; i < nu; i++) { const k = j * nu + i; if (w[k] < 0.01) continue; for (let q = 0; q < 3; q++) x[k * 3 + q] = mix(o[k * 3 + q], (o[this.id(i - 1, j) * 3 + q] + o[this.id(i + 1, j) * 3 + q] + o[(k - nu) * 3 + q] + o[(k + nu) * 3 + q]) / 4, w[k] * 0.6); } } return this;
  }
  /** The same sheet a little way out: what the next one lies on, without its folds. */
  swollen(d) { const N = this.normals(); return Float64Array.from(this.x, (v, i) => v + N[i] * d); }
  /** Raises the folds: high(u, v, i, j) metres outward, smoothed ground beneath. */
  fold(high) { const N = this.normals(), { x, nu, nv, ring } = this; for (let t = 0; t < 6; t++) { const o = N.slice(); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (let q = 0; q < 3; q++) { let s = 0; for (const b of [this.id(i - 1, j), this.id(i + 1, j), this.id(i, Math.max(0, j - 1)), this.id(i, Math.min(nv - 1, j + 1))]) s += o[b * 3 + q]; N[(j * nu + i) * 3 + q] = s / 4; } } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, h = high(ring ? i / nu : i / (nu - 1), j / (nv - 1), i, j), l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; for (let q = 0; q < 3; q++) x[k + q] += N[k + q] / l * h; } return this; }
  /** How far apart neighbours lie across it (for folds that gather) at a point. */
  gap(i, j, dv = true) { const a = dv ? this.id(i, Math.max(0, j - 1)) : this.id(i - 1, j), b = dv ? this.id(i, Math.min(this.nv - 1, j + 1)) : this.id(i + 1, j), x = this.x; return Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]) / 2; }
  /** Metres along the cloth, for the weave; and how far each point is from the hem that carries the border. */
  finish({ hem = 'v1' } = {}) {
    const { nu, nv } = this, uv = new Float64Array(nu * nv * 2), edge = (this.edge = new Float64Array(nu * nv)); let mid = 0; const across = [0]; for (let i = 1; i < nu; i++) across.push((mid += this.gap(i, nv >> 1, false)));
    for (let i = 0; i < nu; i++) { let d = 0; const l = [0]; for (let j = 1; j < nv; j++) { const a = this.id(i, j - 1) * 3, b = this.id(i, j) * 3; d += Math.hypot(this.x[a] - this.x[b], this.x[a + 1] - this.x[b + 1], this.x[a + 2] - this.x[b + 2]); l.push(d); } for (let j = 0; j < nv; j++) { const k = j * nu + i; uv[k * 2] = across[i]; uv[k * 2 + 1] = l[j]; edge[k] = hem === 'v1' ? d - l[j] : hem === 'v0' ? l[j] : 9; } } this.uv = uv; return this;
  }
  /** Turns the hem under, so that the edge has the thickness of cloth. sides: which edges. */
  hem(depth = 0.006, inward = 0.02, sides = ['v1']) {
    const { nu, nv, ring } = this, N = this.normals(), X = [...this.x], UV = [...this.uv], E = [...this.edge]; let n = nu * nv; const strip = (ids, dir, flip) => { let prev = ids; for (const [d, t] of [[0.55, -0.15], [1, 0.5], [1, 1]]) { const row = ids.map((k) => { const q = dir(k), l = Math.hypot(...q) || 1; for (let a = 0; a < 3; a++) X.push(this.x[k * 3 + a] - N[k * 3 + a] * depth * d + q[a] / l * inward * t); UV.push(UV[k * 2], UV[k * 2 + 1]); E.push(E[k]); return n++; }); const m = ids.length, last = ids.closed ? m : m - 1; for (let i = 0; i < last; i++) { const a = prev[i], b = prev[(i + 1) % m], c = row[(i + 1) % m], e = row[i]; if (flip) this.tri.push(a, c, b, a, e, c); else this.tri.push(a, b, c, a, c, e); this.e.push([a, e, 0, 0]); } prev = row; } };
    const at = (k) => [this.x[k * 3], this.x[k * 3 + 1], this.x[k * 3 + 2]], to = (a, b) => at(a).map((v, q) => at(b)[q] - v); for (const s of sides) {
      if (s[0] === 'v') { const j = s === 'v1' ? nv - 1 : 0, ids = Array.from({ length: nu }, (_, i) => j * nu + i); ids.closed = ring; strip(ids, (k) => to(k, s === 'v1' ? k - nu : k + nu), s === 'v0'); }
      else { const i = s === 'u1' ? nu - 1 : 0, ids = Array.from({ length: nv }, (_, j) => j * nu + i); strip(ids, (k) => to(k, s === 'u1' ? k - 1 : k + 1), s === 'u1'); }
    } this.x = Float64Array.from(X); this.uv = Float64Array.from(UV); this.edge = Float64Array.from(E); this.w = { length: n }; return this;
  }
}

/** How far out a man's body stands in each direction at each height, as cloth sees it: hollows bridged. */
export function outline(P, isArm) {
  const A = 180, Y0 = 0.05, DY = 0.01, NY = 150, R = Array.from({ length: NY }, () => new Float64Array(A)); for (let r = 0; r < NY; r++) {
    const y = Y0 + r * DY, near = []; for (let i = 0; i < 13380; i++) if (Math.abs(P[i * 3 + 1] - y) < 0.022 && !isArm(i)) near.push([P[i * 3], P[i * 3 + 2]]); const h = new Float64Array(A); for (let a = 0; a < A; a++) { const s = Math.sin(a / A * TAU), c = Math.cos(a / A * TAU); let m = 0; for (const [x, z] of near) m = Math.max(m, x * s + z * c); h[a] = m; }
    for (let a = 0; a < A; a++) { let m = 9; for (let b = -40; b <= 40; b++) m = Math.min(m, h[(a + b + A) % A] / Math.cos(b / A * TAU)); R[r][a] = m; }
  }
  return (th, y) => { const f = clamp((y - Y0) / DY, 0, NY - 1.001), r = Math.floor(f), g = f - r, a = ((th / TAU) % 1 + 1) % 1 * A, i = Math.floor(a), k = a - i, at = (q) => mix(R[q][i % A], R[q][(i + 1) % A], k); return mix(at(r), at(r + 1), g); };
}

