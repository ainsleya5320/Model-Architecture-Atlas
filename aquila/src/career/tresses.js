// How the women's hair is dressed: combed back in strands from each one's own hairline, waved, plaited or twisted, and put up in a knot.
// The strands have the same form as the men's (hair.js) and are lit by the same material.
import * as THREE from 'three';

const TAU = Math.PI * 2, D = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/**
 * comb: how it goes back from the brow: 'part' (from a middle parting, down over the temples), 'back' (straight), 'twist' (in ropes).
 * wave: how deep the waves; full: how far it stands off her head; knot: { kind: 'plait' | 'coil' | 'tail', at: [height, how far back it stands], size }
 */
export const STYLES = {
  waves: { comb: 'part', wave: 1, full: 0.013, knot: { kind: 'plait', high: -0.030, size: 0.044 }, wisps: 1 },
  crown: { comb: 'part', wave: 0.3, full: 0.008, knot: { kind: 'coil', high: -0.022, size: 0.036 }, crown: 1, wisps: 1.4 },
  melon: { comb: 'twist', wave: 0, full: 0.004, knot: { kind: 'plait', high: -0.014, size: 0.047 }, wisps: 0.6 },
  high: { comb: 'back', wave: 0.35, full: 0.010, knot: { kind: 'coil', high: 0.072, size: 0.041 }, ribbon: '#b9a06c', wisps: 1.4 },
  tail: { comb: 'part', wave: 0.55, full: 0.010, knot: { kind: 'tail', high: -0.035, size: 0.020 }, wisps: 1.2 },
  plain: { comb: 'back', wave: 0.15, full: 0.006, knot: { kind: 'coil', high: -0.015, size: 0.038 }, wisps: 0.5 },
  matron: { comb: 'part', wave: 0.8, full: 0.009, knot: { kind: 'coil', high: -0.03, size: 0.036 }, wisps: 0.3 },
};
/** H: her head (readHead); line(deg): how far above her eyes her hair starts, all the way round. */
export function dressHair(H, style, line, { seed = 1, dense = 1, veiled = false, grey = 0 } = {}) {
  let r = seed * 7919 + 13; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), few = dense < 0.5, pos = [], nor = [], col = [], uv = [], ind = [], C = H.c, EY = H.eye[1];
  const at = (d, lift = 0) => { const l = H.out(...add(C, d, 0.1)) + lift; return add(C, d, l); };
  /** The direction from the middle of her head to a place `deg` round from her brow, `high` metres above her eyes. */
  const dirAt = (deg, high, s) => { const th = deg * D * s; let ph = 0.4; for (let i = 0; i < 6; i++) { const d = [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)]; ph = Math.asin(clamp((EY + high - C[1]) / H.out(...add(C, d, 0.1)), -0.98, 0.98)); } return [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)]; };
  /** One lock: points down its length, which way is out at each, how wide. */
  const lock = (P, N, wide, { shade = 1, from = 0, to = 0.5, taper = 0.3, tip = 1, dark = null, core = false } = {}) => {
    const o = pos.length / 3, n = P.length, id = core ? -1 : rnd(), white = core ? grey * 0.5 : rnd() < grey * 0.8 ? mix(0.5, 1, rnd()) : grey * 0.25; for (let i = 0; i < n; i++) {
      const t = i / (n - 1), T = unit(add(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)], -1)), S = unit(cross(T, N[i])), w = wide * mix(taper, 1, ease(0, 0.16, t)) * mix(1, tip, ease(0.75, 1, t));
      for (const e of [-1, 1]) { pos.push(...add(P[i], S, w * e)); nor.push(...unit(add(add(N[i], S, e * 0.45), T, -0.12))); col.push(shade * (dark ? dark[i] : 1), white, id); uv.push(e * 0.5 + 0.5, mix(from, to, t)); }
      if (i) { const a = o + i * 2; ind.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); }
    }
  };
  /** A strand of a plait or a rope: hairs laid round a line. c(t), out(t): its middle and which way is up; rad(t). */
  const tube = (c, out, rad, { n = 24, hairs = 11, twist = 0, shade = 1, dark = null } = {}) => {
    const m = few ? 5 : hairs, N = few ? Math.max(6, n >> 1) : n, mid = Array.from({ length: N + 1 }, (_, i) => c(i / N)), frames = mid.map((p, i) => { const T = unit(add(mid[Math.min(N, i + 1)], mid[Math.max(0, i - 1)], -1)), S = unit(cross(T, out(i / N))); return [S, cross(S, T), rad(i / N)]; }), dk = dark && mid.map((_, i) => dark(i / N));
    const ring = (a, i, k) => { const [S, U] = frames[i], q = a + twist * i / N; return unit(add(S.map((v) => v * Math.cos(q)), U, Math.sin(q))).map((v) => v * k); };
    { const o = pos.length / 3, M = 7; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const d = ring(j / M * TAU, i, 1); pos.push(...add(mid[i], d, frames[i][2] * 0.9)); nor.push(...d); col.push(0.5 * shade * (dk ? dk[i] : 1), grey * 0.5, -1); uv.push(0.5, 0.1); if (i && j) { const a = o + i * (M + 1) + j; ind.push(a - M - 2, a - M - 1, a, a - M - 2, a, a - 1); } } } // (dark within, so that nothing shows through)
    for (let j = 0; j < m; j++) { const a = (j + rnd() * 0.5) / m * TAU, swell = 1 + (rnd() - 0.4) * 0.14, sh = shade * mix(0.74, 1.2, rnd()); lock(mid.map((p, i) => add(p, ring(a, i, 1), frames[i][2] * swell)), mid.map((_, i) => ring(a, i, 1)), rad(0.5) * Math.PI / m * 1.55, { shade: sh, from: 0.05, to: 0.3, taper: 0.8, dark: dk }); }
  };
  /** Three strands plaited along a line. */
  const plait = (c, out, size, long, o = {}) => { const turns = long / (size * 3.4), P = (t) => c(t); for (let k = 0; k < 3; k++) { const th = (t) => t * turns * TAU + k * TAU / 3, sz = (t) => (typeof size === 'function' ? size(t) : size) * (o.tip ? mix(1, o.tip, t * t) : 1); tube((t) => { const T = unit(add(P(Math.min(1, t + 0.01)), P(Math.max(0, t - 0.01)), -1)), U = out(t), S = unit(cross(T, U)), z = sz(t); return add(add(P(t), S, Math.sin(th(t)) * z * 0.78), U, Math.sin(2 * th(t)) * z * 0.34); }, out, (t) => sz(t) * 0.56 * (0.86 + 0.14 * Math.cos(2 * th(t))), { n: Math.max(20, Math.round(turns * 11)), hairs: 9, twist: 1.2, dark: (t) => 0.80 + 0.26 * Math.sin(2 * th(t)), ...o }); } };

  // ---------- where the knot is ----------
  const kn = style.knot, G = dirAt(180, kn.high, 1), KN = at(G, kn.kind === 'tail' ? 0.004 : kn.size * 0.42), axis = unit(add(G, [0, kn.high > 0.03 ? 0.35 : -0.10, 0])), side = [1, 0, 0], up = unit(cross(axis, side));
  // ---------- combed back from the hairline and the parting ----------
  const full = veiled ? style.full * 0.35 : style.full, strands = Math.round((few ? 420 : 3000) * (style.comb === 'twist' ? 0.7 : 1)), seg = few ? 7 : 18, wide = few ? 0.0052 : 0.0021, crownDir = dirAt(180, 0.10, 1);
  for (let n = 0; n < strands; n++) {
    const s = rnd() < 0.5 ? 1 : -1, layer = rnd(), parting = style.comb === 'part', kind = rnd(), parted = parting && kind < 0.40, over = parting && kind > 0.78; let root, way, deg;
    if (parted) { const k = rnd(), f = dirAt(0, line(0), 1); root = unit(lerp(f, crownDir, k * 0.95)); root = unit(add(root, [s * (0.012 + 0.018 * rnd()), 0, 0])); deg = 0; const low = mix(66, 135, k), h = mix(0.030, 0.052, k); way = dirAt(low, h, s).map((v) => v * mix(1.5, 1.1, k)); }
    else if (over) { const k = rnd(); deg = 170; root = unit(add(lerp(crownDir, dirAt(118, 0.062, s), k), [0, 0.10 * rnd(), 0.16 + 0.12 * rnd()])); way = unit(add(lerp(root, G, 0.5), [s * 0.10 * k, 0.10, 0])); } // (over the back of her head, from the crown)
    else { deg = rnd() < 0.62 ? rnd() * 100 : 100 + rnd() * 80; const inward = rnd() ** 1.7 * 0.016 - 0.0025; root = dirAt(deg, line(deg) + inward + 0.0014 * Math.sin(deg * 0.9 + s) + 0.001 * Math.sin(deg * 2.3), s); way = style.comb === 'part' ? (deg < 90 ? dirAt(mix(70, 118, deg / 90), mix(0.030, 0.022, deg / 90), s) : unit(lerp(root, G, 0.5))) : unit(add(lerp(root, G, 0.5), [0, deg < 90 ? 0.32 : 0, 0])); if (style.comb === 'part' && deg < 60) way = way.map((v) => v * 1.25); }
    const P = [], N = [], ph = rnd() * 0.5, body = full * mix(0.55, 1, layer), dark = [], loose = (rnd() - 0.5) * 0.006, stop = deg > 100 ? 1 : mix(0.9, 1, rnd()); let run = 0, last = null;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * stop, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; let d = unit([0, 1, 2].map((q) => root[q] * a + way[q] * b + G[q] * c)); const e = 0.02, dn = unit([0, 1, 2].map((q) => root[q] * (1 - t - e) ** 2 + way[q] * 2 * (t + e) * (1 - t - e) + G[q] * (t + e) ** 2)), T = unit(add(dn, d, -1)), S = cross(d, T); let p = at(d); if (last) run += Math.hypot(...add(p, last, -1)); last = p;
      const w = style.wave * ease(0.01, 0.05, run) * ease(1, 0.72, t), f = run / 0.040 * TAU + ph, rise = (parted ? mix(0.5, 1, ease(0, 0.03, run)) : ease(0, 0.03, run)) * ease(1.02, 0.8, t); p = add(p, S, (Math.sin(f) * 0.0055 * w + loose * Math.sin(t * 3.1))); p = add(p, d, 0.0010 + 0.0028 * layer + body * rise + w * 0.0038 * Math.cos(f + 0.6)); if (t > 0.86) p = lerp(p, add(KN, S, loose * 0.8), ease(0.86, 1, t) * 0.75); P.push(p); N.push(unit(add(d, T, w * 0.55 * Math.sin(f + 0.6)))); dark.push((0.86 + 0.22 * w * Math.cos(f + 0.6)) * mix(0.72, 1, layer));
    }
    lock(P, N, wide * mix(0.7, 1.25, rnd()), { shade: mix(0.78, 1.18, rnd()), to: 0.34, taper: 0.06, dark });
  }
  // ---------- ropes twisted back from the brow ----------
  if (style.comb === 'twist') for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
    const deg = 9 + k * 19, a = dirAt(deg, line(deg) + 0.004, s), way = unit(add(lerp(a, G, 0.5), [s * 0.10, 0.34 - k * 0.09, 0])), end = unit(add(G, [s * (0.10 + 0.05 * k), 0.24 - 0.13 * k, 0])), c = (t) => at(unit([0, 1, 2].map((q) => a[q] * (1 - t) ** 2 + way[q] * 2 * t * (1 - t) + end[q] * t * t)), 0.0055 + 0.002 * ease(0, 0.2, t)), out = (t) => unit(add(c(t), C, -1));
    for (const j of [0, 1]) { const th = (t) => t * 3.6 * TAU + j * Math.PI; tube((t) => { const T = unit(add(c(Math.min(1, t + 0.01)), c(Math.max(0, t - 0.01)), -1)), U = out(t), S = unit(cross(T, U)), w = 0.0046 * ease(-0.05, 0.12, t); return add(add(c(t), S, Math.cos(th(t)) * w), U, Math.sin(th(t)) * w * 0.8); }, out, (t) => 0.0058 * mix(0.75, 1, ease(0, 0.15, t)), { n: 40, hairs: 9, twist: 8, dark: (t) => 0.86 + 0.2 * Math.sin(th(t)) }); }
  }
  // ---------- a plait laid over the top of her head, from ear to ear ----------
  if (style.crown && !veiled) { const low = dirAt(112, 0.006, 1), top = dirAt(0, line(0) + 0.018, 1), c = (t) => { const a = (t * 2 - 1) * 1.62, u = [Math.sin(a) * 1.0, mix(low[1], top[1], Math.cos(a) * 0.5 + 0.5), mix(low[2], top[2], ease(0, 1, Math.cos(a) * 0.5 + 0.5))]; return at(unit(u), full + 0.007); }; plait(c, (t) => unit(add(c(t), C, -1)), 0.0125, 0.36); }
  // ---------- the knot ----------
  if (!veiled) {
    const spiral = (turns, R0, fat, bulge) => (t) => { const a = t * turns * TAU + 0.6, q = mix(R0, fat * 0.25, t ** 0.85); return add(add(add(KN, side, Math.cos(a) * q), up, Math.sin(a) * q), axis, bulge * (1 - (q / R0) ** 2) + fat * 0.3); }, face = (c, k) => (t) => unit(add(unit(add(c(t), KN, -1)), axis, k));
    if (kn.kind === 'plait') { const c = spiral(2.1, kn.size * 0.78, 0.011, 0.014); plait(c, face(c, 1.5), 0.0125, TAU * 2.1 * kn.size * 0.5); }
    else if (kn.kind === 'coil') { const fat = kn.size * 0.44, c = spiral(1.9, kn.size * 0.62, fat, 0.012); for (const j of [0, 1]) { const th = (t) => t * 3.2 * TAU + j * Math.PI, o = face(c, 1.0); tube((t) => { const T = unit(add(c(Math.min(1, t + 0.01)), c(Math.max(0, t - 0.01)), -1)), U = o(t), S = unit(cross(T, U)); return add(add(c(t), S, Math.cos(th(t)) * fat * 0.42), U, Math.sin(th(t)) * fat * 0.36); }, o, (t) => fat * mix(0.72, 0.55, t), { n: 44, hairs: 15, twist: 4, dark: (t) => 0.88 + 0.16 * Math.sin(th(t)) }); } }
    else { const a = KN, L = 0.27, c = (t) => [a[0] + 0.012 * Math.sin(t * 2.2), a[1] - 0.004 - L * t, a[2] - 0.010 - 0.028 * ease(0, 0.18, t) - 0.018 * ease(0.2, 0.6, t)]; plait(c, () => [0, 0, -1], kn.size, L, { tip: 0.6 }); for (let i = 0; i < (few ? 6 : 60); i++) { const e = c(1), P = [], N = []; const dx = (rnd() - 0.5) * 0.016, dz = (rnd() - 0.5) * 0.014; for (let j = 0; j < 6; j++) { const t = j / 5; P.push([e[0] + dx * (0.4 + Math.sin(t * 2.6)), e[1] + 0.006 - 0.05 * t, e[2] + dz * (0.4 + Math.sin(t * 2.6))]); N.push(unit([dx, 0, dz - 0.002])); } lock(P, N, 0.0016, { shade: mix(0.7, 1.1, rnd()), to: 1, tip: 0.3 }); } }
  }
  // ---------- what will not stay up ----------
  // one loose curl before each ear, of a few hairs that fall together, and a little down at the nape
  const strand = (deg, s, L, turn, b, wide, off, back) => { const d = dirAt(deg, line(deg) + 0.004, s), p0 = at(d, 0.002), P = [], N = []; for (let j = 0; j < 10; j++) { const t = j / 9, c = turn * t * (1.15 - 0.3 * t); let q = [p0[0] + s * (0.002 + 0.003 * t) + (Math.sin(b + t * 5.2) - Math.sin(b)) * c * 0.5 + off[0] * (1 - 0.7 * t), p0[1] - L * t, p0[2] + (back ? -0.004 : 0.001) + (Math.cos(b + t * 5.2) - Math.cos(b)) * c + off[1] * (1 - 0.7 * t)]; const v = add(q, C, -1), l = Math.hypot(...v), o = H.out(...q) + 0.0014; if (l < o) q = add(C, v, o / l); P.push(q); N.push(unit(add(v, [0, 0, 0.03]))); } lock(P, N, wide, { shade: mix(0.95, 1.35, rnd()), to: 1, tip: 0.35 }); };
  if (!few && style.wisps > 0.4) for (const s of [-1, 1]) { const deg = 62 + rnd() * 7, L = mix(0.040, 0.058, rnd()) * Math.min(1.15, 0.8 + 0.25 * style.wisps), b = rnd() * 6; for (let i = 0; i < 9; i++) strand(deg + (rnd() - 0.5) * 3, s, L * mix(0.72, 1, rnd()), 0.0042, b, mix(0.0007, 0.0012, rnd()), [(rnd() - 0.5) * 0.003, (rnd() - 0.5) * 0.004]); }
  if (!few) for (let i = 0; i < 16; i++) strand(148 + rnd() * 32, i & 1 ? 1 : -1, mix(0.008, 0.020, rnd()), 0.002, rnd() * 6, mix(0.0005, 0.0009, rnd()), [0, 0], true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aLock', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
  g.userData = { knot: KN, axis, size: kn.size, ribbon: veiled ? null : style.ribbon }; return g;
}
