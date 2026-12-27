// Hair and beards for the men in the ranks: a thin layer over the scalp, and a hundred or so tapering locks laid over it, each
// following the skull and then hanging. The shader (HAIR in material.js) parts every lock into strands and lights it along its length.
import * as THREE from 'three';
import { readHead, lineAt } from '../career/hair.js';
import { headMetrics } from './kit.js';
import { jawOf } from './parts.js';

const TAU = Math.PI * 2, V3 = THREE.Vector3, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A lock's number and the place across it share one coordinate, below nought, where no tile of the atlas lies: `v` runs from its root (0) to its tip (1). */
const PITCH = 32, lockUV = (id, u, v) => [-(id + 1) * PITCH + 0.5 + u, v];

/**
 * How each cut lies. long: metres, at the brow, on top, at the sides and at the nape; lift: how far it stands off the head; wide: a lock's width;
 * messy: how far each lock strays; n: how many locks; line: how far back the hair begins.
 */
export const CUTS = {
  crop: { long: [0.028, 0.037, 0.026, 0.028], lift: 0.005, wide: 0.011, messy: 0.45, n: 210, rows: 2, way: 'crown' }, // short, combed forward from the crown
  shag: { long: [0.056, 0.074, 0.066, 0.068], lift: 0.009, wide: 0.0135, messy: 0.42, n: 190, rows: 4, way: 'crown', line: -0.004 }, // some months since it was cut
  back: { long: [0.42, 0.38, 0.28, 0.2], lift: 0.011, wide: 0.0155, messy: 0.2, n: 150, rows: 7, way: 'back' }, // long, drawn off the brow
  parted: { long: [0.27, 0.31, 0.25, 0.2], lift: 0.01, wide: 0.0155, messy: 0.18, n: 150, rows: 7, way: 'parted' }, // long, and falling to either side
  limed: { long: [0.1, 0.115, 0.075, 0.12], lift: 0.009, wide: 0.0115, messy: 0.22, n: 200, rows: 4, way: 'up' }, // washed in lime till it stands up like a horse's mane
  knot: { long: [0.3, 0.26, 0.2, 0.17], lift: 0.004, wide: 0.013, messy: 0.08, n: 120, rows: 5, way: 'knot' }, // gathered and tied behind the crown
  nape: { long: [0, 0, 0, 0], lift: 0, wide: 0, messy: 0, n: 0, rows: 0, way: 'shorn' }, // close-cropped, under a helmet
  under: { long: [0, 0, 0.17, 0.18], lift: 0.007, wide: 0.0135, messy: 0.16, n: 64, rows: 4, way: 'down', below: 0.008 }, // what a helmet leaves to be seen of it
};

function headOf(mb) {
  const rig = mb.rig; if (rig._skull) return rig._skull;
  const S = 0.052, A = rig.head.attributes.position, m = headMetrics(rig), P = new Float32Array(A.count * 3); let ez = 0;
  for (let i = 0; i < A.count; i++) { const x = A.getX(i) * S, y = A.getY(i) * S + 1.625, z = A.getZ(i) * S + 0.012; P.set([x, y, z], i * 3); if (Math.abs(Math.abs(x) - 0.031) < 0.012 && Math.abs(y - m.eyeY) < 0.012) ez = Math.max(ez, z); }
  const H = readHead(P, [0.031, m.eyeY, ez - 0.01]); H.tall = (H.top - m.eyeY) / 0.117;
  /** The point of the skull at a bearing (0 is the brow) and an elevation from its middle. */
  H.at = (th, ph, off, o) => { const c = Math.cos(ph), x = Math.sin(th) * c, y = Math.sin(ph), z = Math.cos(th) * c, l = H.out(H.c[0] + x * 0.1, H.c[1] + y * 0.1, H.c[2] + z * 0.1) + off; return o.set(H.c[0] + x * l, H.c[1] + y * l, H.c[2] + z * l); };
  return (rig._skull = H);
}
const HEAD = new WeakMap();
function hold(mb, y) { // the ends of long hair go with the neck
  let b = HEAD.get(mb); if (!b) HEAD.set(mb, (b = [mb.rig.boneIndex.Head, mb.rig.boneIndex.neck_01]));
  const k = ease(1.465, 1.56, y); return k > 0.999 ? [[b[0], 1]] : [[b[0], Math.max(0.12, k)], [b[1], 1 - Math.max(0.12, k)]];
}

/** Lays one lock: `path` its points from root to tip, `out` which way is off the head at each. */
function lay(mb, id, path, out, wide, color, { sway = 0, flat = 0.5, from = 0, root = 0.8 } = {}) {
  const n = path.length - 1, side = new V3(), d = new V3(), nn = new V3(), p = new V3(); let was = -1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = wide * 0.5 * (i === n ? 0.35 : mix(root, 1, Math.sin(Math.min(1, t * 1.8) * 1.57)));
    d.subVectors(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)]).normalize(); side.crossVectors(d, out[i]).normalize();
    mb.loose = sway * t * t; let a = -1;
    for (const e of [-1, 1]) { p.copy(path[i]).addScaledVector(side, w * e); nn.copy(out[i]).addScaledVector(side, e * flat).normalize(); const k = mb.vertex(p, nn, lockUV(id, (e + 1) / 2, mix(from, 1, t)), hold(mb, path[i].y), undefined, color); if (e < 0) a = k; }
    if (i) mb.quad(was, was + 1, a + 1, a); was = a;
  }
  mb.loose = 0;
}

/** The scalp itself, thinning out to nothing along the line of the hair. */
function scalp(mb, H, line, color, off, { top = Math.PI / 2 - 0.001, from = 0, rows = 7, segs = 26 } = {}) {
  const p = new V3(), n = new V3(), base = mb.count, bearing = (s) => mix(from, TAU - from, s / segs);
  for (let r = 0; r <= rows; r++) for (let s = 0; s <= segs; s++) {
    const th = bearing(s), low = line(th), t = r / rows, ph = r === rows ? low - 0.05 : mix(Math.max(low + 0.15, top), low + 0.1, (r / (rows - 1)) ** 0.9);
    H.at(th, ph, r === rows ? 0.0012 : off, p); n.set(p.x - H.c[0], p.y - H.c[1], p.z - H.c[2]).normalize();
    mb.vertex(p, n, lockUV(0, (s / segs) * 26, r === rows ? 1 : from && (s === 0 || s === segs) ? 0.9 : 0.36 * t), hold(mb, p.y), undefined, color);
  }
  for (let r = 0; r < rows; r++) for (let s = 0; s < segs; s++) { const a = base + r * (segs + 1) + s; mb.quad(a, a + segs + 1, a + segs + 2, a + 1); }
}

export function hair(mb, { cut = 'crop', color = [0.3, 0.2, 0.12], seed = 1, long = 1, bald = 0 } = {}) {
  const C = CUTS[cut], H = headOf(mb), E = H.eye[1]; let r = seed * 7919 + 17; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  // the lowest elevation at which hair grows, for each bearing
  const p = new V3(), LINE = Array.from({ length: 73 }, (_, i) => {
    const th = (i / 72) * TAU - Math.PI, deg = Math.abs(th) * 180 / Math.PI, front = ease(75, 30, deg), y = E + (lineAt(deg) + ((C.line || 0) + bald * (0.4 + 0.9 * ease(10, 34, deg))) * front) * H.tall + 0.003 * Math.sin(th * 11 + seed) + 0.002 * Math.sin(th * 23 + seed * 3);
    let lo = -1.3, hi = 1.5; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; H.at(th, m, 0, p); if (p.y < y) lo = m; else hi = m; } return lo;
  });
  const line = (th) => { const a = (((th + Math.PI) / TAU) % 1 + 1) % 1 * 72, i = Math.floor(a); return mix(LINE[i], LINE[Math.min(72, i + 1)], a - i); };
  const under = C.below !== undefined, dark = color.map((c) => c * (C.way === 'up' ? 0.7 : 0.94));
  if (C.way === 'shorn') return scalp(mb, H, line, dark, 0.003, { top: 0.28, from: 1.32, rows: 4, segs: 18 });
  if (!under) scalp(mb, H, line, dark, 0.0036 + C.lift * 0.15, { rows: 9 });
  const crown = new V3(H.c[0] + 0.012, H.top, H.c[2] - 0.045), tie = H.at(Math.PI, 0.42, 0.014, new V3()), N = new V3(), f = new V3(), d = new V3(), q = new V3(), U = new V3(), side = new V3();
  const away = (v, n) => v.addScaledVector(n, -v.dot(n)).normalize();
  for (let i = 0; i < C.n; i++) {
    const edge = i < C.n * 0.3, th = ((i * 0.754877666 + 0.13) % 1) * TAU - Math.PI, low = line(th), g = edge ? 0.02 + 0.1 * rnd() : (i * 0.569840291 + 0.4) % 1, sin = mix(Math.sin(low), 1, g), back = ease(0.9, 2.2, Math.abs(th)), high = clamp((Math.asin(sin) - low) / (Math.PI / 2 - low));
    H.at(th, Math.asin(clamp(sin, -1, 1)), -0.001, p);
    if (under) { const b = (i % 2 ? 1 : -1) * mix(1.8, Math.PI, ((i * 0.754877666) % 1) ** 0.8), l0 = line(b); H.at(b, mix(l0, Math.max(l0, Math.asin(clamp((E + C.below - H.c[1]) / 0.09, -1, 1))), rnd()), 0.001, p); }
    N.set(p.x - H.c[0], p.y - H.c[1], p.z - H.c[2]).normalize();
    const brow = under ? 0 : 1 - ease(0.6, 1.2, Math.abs(th)), L = long * mix(mix(mix(C.long[2], C.long[3], back), C.long[0], brow), C.long[1], ease(0.25, 0.8, high)) * mix(0.72, 1.25, rnd());
    // which way it lies
    if (C.way === 'crown') f.subVectors(p, crown); else if (C.way === 'back') f.set(p.x * 2.2 + (p.x > 0 ? 0.12 : -0.12), -0.25, -1); else if (C.way === 'parted') f.set(p.x + 0.008 > 0 ? 1 : -1, -0.4, -0.75 + 0.5 * back); else if (C.way === 'up') f.set(p.x * 2, 0.25, -1); else if (under) f.set(p.x, -1, -0.15); else f.subVectors(tie, p);
    away(f, N); side.crossVectors(N, f); const stray = (rnd() - 0.5) * 2 * C.messy, curl = (rnd() - 0.5) * C.messy * 1.6; f.multiplyScalar(Math.cos(stray)).addScaledVector(side, Math.sin(stray));
    const rows = C.rows, step = L / rows, path = [p.clone()], out = [N.clone()], lift = C.lift * mix(0.5, 1.5, rnd()), root = p.y; d.copy(f).addScaledVector(N, C.way === 'up' ? mix(0.35, 0.95, rnd()) : 0.5).normalize(); q.copy(p); let done = false;
    for (let k = 1; k <= rows; k++) {
      if (!done) q.addScaledVector(d, step); const free = ease(E - 0.012, E - 0.055, q.y) * (C.way === 'up' ? 0.4 : 1);
      U.set(q.x - H.c[0], q.y - H.c[1], q.z - H.c[2]); let l = U.length(); U.divideScalar(l); const t = k / rows;
      // on the head it keeps to the skull; upper locks lie over lower ones; past the ears it hangs clear of the neck
      const floor = H.out(q.x, q.y, q.z) + lift * (C.way === 'up' ? 0.3 + 1.4 * t : 0.5 + 0.5 * t) + clamp((root - q.y) / 0.2) * 0.012; if (l < floor || (C.way !== 'up' && free < 0.5)) { l = l < floor ? floor : mix(l, floor, 0.75); q.set(H.c[0] + U.x * l, H.c[1] + U.y * l, H.c[2] + U.z * l); }
      if (free > 0) { const R = 0.078 + 0.03 * clamp((1.56 - q.y) / 0.08) + lift * 0.6, X = q.x, Z = q.z + 0.018, w = Math.hypot(X, Z); if (w < R && q.y < E - 0.03) { const to = Math.min(R, w + step * 0.3); q.x = X / w * to; q.z = Z / w * to - 0.018; } U.y *= 1 - free; U.normalize(); }
      path.push(q.clone()); out.push(U.clone());
      if (C.way === 'knot' && q.distanceTo(tie) < step * 1.1) { q.copy(tie); path[k].copy(tie); done = true; continue; }
      if (C.way === 'crown') f.lerp(away(side.subVectors(q, crown), U), 0.5); else if (C.way === 'knot') f.subVectors(tie, q);
      away(f, U); side.crossVectors(U, f); d.copy(f).addScaledVector(side, curl * t).addScaledVector(U, C.way === 'up' ? 0.55 - 0.55 * t : 0.05); d.y -= free * 1.6; if (free > 0.3) { d.x *= 1 - 0.6 * free; d.z *= 1 - 0.6 * free; } d.normalize();
      if (C.way === 'crown' && brow > 0.5) { d.y -= 0.25; d.normalize(); }
    }
    if (done) path.length = out.length = path.findIndex((v) => v.equals(tie)) + 1;
    if (path.length < 2) continue;
    const tone = mix(0.94, 1.06, rnd()); lay(mb, 1 + i, path, out, C.wide * mix(0.8, 1.25, rnd()), color.map((c) => c * tone), { flat: C.long[1] > 0.12 ? 0.25 : 0.4, sway: C.long[1] > 0.12 || under ? 0.16 : 0.02, root: C.way === 'crown' ? 0.22 : 0.5 });
  }
  if (C.way === 'knot') { // the tie, and the tail that falls from it
    const ball = new THREE.TorusGeometry(0.013, 0.009, 6, 10).rotateX(0.5).translate(tie.x, tie.y + 0.002, tie.z - 0.012); mb.add(ball, 'Head', 'leather', undefined, [1, 1], [0.5, 0.36, 0.24]);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * TAU, s = rnd() * 0.012, L = 0.2 * mix(0.75, 1.15, rnd()), path = [], out = [], o = new V3(Math.cos(a), 0.1, Math.sin(a) - 0.5).normalize();
      for (let k = 0; k <= 5; k++) { const t = k / 5; path.push(new V3(tie.x + Math.cos(a) * s * (0.6 + 1.3 * Math.sin(t * 2.6)), tie.y + 0.012 * Math.sin(t * 5) - L * t ** 1.25, tie.z - 0.014 - 0.03 * Math.sin(Math.min(1, t * 2) * 1.57) - Math.sin(a) * s - 0.006 * t)); out.push(o); }
      const tone = mix(0.8, 1.2, rnd()); lay(mb, 200 + i, path, out, 0.013, color.map((c) => c * tone), { sway: 0.3 });
    }
  }
}

/** A beard along the jaw from ear to ear, up to the lip. long: how far it hangs. */
export function beard(mb, { color = [0.3, 0.2, 0.12], length = 0.02, seed = 3 } = {}) {
  const H = headOf(mb), E = H.eye[1], N = Math.round(120 + length * 1500); let r = seed * 6007 + 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, S = face(mb), p = new V3(), q = new V3(), o = new V3(), d = new V3();
  const span = (a) => [mix(E - 0.068, E - 0.0136, ease(0.3, 1.4, a)), mix(E - 0.121, E - 0.074, ease(0.35, 1.6, a))]; // how high and how low it grows, by bearing
  { const base = mb.count, R = 6, G = 22; for (let k = 0; k <= R; k++) for (let i = 0; i <= G; i++) { const th = mix(-1.66, 1.66, i / G), [hi, lo] = span(Math.abs(th)), t = k / R, y = mix(hi + 0.007, lo, t), rim = k === 0 || i === 0 || i === G; S(th, y, rim ? 0.0004 : 0.0022 + length * 0.12 * Math.sin(t * 3), p); mb.jaw = jawOf(p.x, p.y, p.z, 1); o.set(Math.sin(th), 0.2 - 0.5 * t, Math.cos(th)).normalize(); mb.vertex(p, o, lockUV(229, (i / G) * 24, rim ? 1 : k === 1 ? 0.45 : 0.3), hold(mb, y), undefined, color.map((c) => c * 0.86)); }
    for (let k = 0; k < R; k++) for (let i = 0; i < G; i++) { const a = base + k * (G + 1) + i; mb.quad(a, a + G + 1, a + G + 2, a + 1); } }
  for (let i = 0; i < N; i++) {
    const th = mix(-1.62, 1.62, (i * 0.754877666 + 0.3) % 1), a = Math.abs(th), [top, low] = span(a), y = mix(low, top, (i * 0.569840291 + 0.7) % 1);
    const L = (0.012 + length * mix(0.5, 1.25, ease(0.9, 0.1, a))) * mix(0.7, 1.3, rnd()), path = [], out = []; S(th, y, 0.0004, p); o.set(Math.sin(th), -0.15, Math.cos(th)).normalize(); d.set(Math.sin(th) * 0.35, -1, Math.cos(th) * 0.35).normalize();
    for (let k = 0; k <= 2; k++) { const t = k / 2; q.copy(p).addScaledVector(d, L * t).addScaledVector(o, (0.003 + length * 0.12) * Math.sin(t * 2.4)); q.x += (rnd() - 0.5) * 0.004 * t; path.push(q.clone()); out.push(o.clone()); }
    const tone = mix(0.85, 1.12, rnd()); mb.jaw = jawOf(p.x, p.y, p.z, 1); /* (a lock goes with its root) */ lay(mb, 230 + (i % 200), path, out, mix(0.006, 0.0095, rnd()), color.map((c) => c * tone), { flat: 0.3, from: 0.18, root: 0.3 });
  }
  mb.jaw = 0;
}

/** A moustache: locks from under the nose out along the lip and down past the corners of the mouth. */
export function moustache(mb, { color = [0.3, 0.2, 0.12], droop = 0.03, seed = 5 } = {}) {
  const E = headOf(mb).eye[1], S = face(mb); let r = seed * 4001 + 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, p = new V3();
  for (let i = 0; i < 44; i++) {
    const s = i % 2 ? 1 : -1, a0 = 0.02 + 0.26 * rnd(), a1 = Math.min(0.56, a0 + mix(0.22, 0.36, rnd())), y0 = E - 0.0405 - 0.005 * rnd(), end = droop * ease(0.3, 0.55, a1) * mix(0.7, 1.15, rnd()), path = [], out = [], fat = 0.0035 + 0.003 * rnd();
    for (let k = 0; k <= 4; k++) { const t = k / 4, a = mix(a0, a1, t ** 0.8) * s, y = y0 - 0.009 * t - end * t ** 2.2; S(a, y, 0.0008 + fat * Math.sin(0.3 + t * 2.5), p); path.push(p.clone()); out.push(new V3(Math.sin(a), 0.15, Math.cos(a)).normalize()); }
    const tone = mix(0.88, 1.12, rnd()); lay(mb, 440 + i, path, out, mix(0.0045, 0.0075, rnd()), color.map((c) => c * tone), { flat: 0.35, from: 0.12 });
  }
}

/** How far the face stands out, by bearing from the upright through the head and by height: the outermost of the scan thereabouts, smoothed. */
function face(mb) {
  const rig = mb.rig; if (rig._face) return rig._face;
  const m = headMetrics(rig), A = rig.head.attributes.position, S = 0.052, pts = [], T = 40, Y = 44, y0 = 1.5, y1 = 1.74, t1 = 1.9, G = new Float32Array(T * Y);
  for (let i = 0; i < A.count; i++) { const x = A.getX(i) * S, y = A.getY(i) * S + 1.625, z = A.getZ(i) * S + 0.012 - m.cz, th = Math.atan2(x, z); if (y > y0 - 0.02 && y < y1 + 0.02 && Math.abs(th) < t1 + 0.2) pts.push(th, y, Math.hypot(x, z)); }
  for (let j = 0; j < Y; j++) for (let i = 0; i < T; i++) {
    const th = mix(-t1, t1, i / (T - 1)), y = mix(y0, y1, j / (Y - 1)); let far = 0, sw = 0, sr = 0;
    for (let k = 0; k < pts.length; k += 3) { const a = (pts[k] - th) * 0.085, b = pts[k + 1] - y; if (a * a + b * b < 0.0001 && pts[k + 2] > far) far = pts[k + 2]; }
    for (let k = 0; k < pts.length; k += 3) { if (pts[k + 2] < far - 0.012) continue; const a = (pts[k] - th) * 0.085, b = pts[k + 1] - y, w = Math.exp(-(a * a + b * b) / 0.00005); sw += w; sr += w * pts[k + 2]; }
    G[j * T + i] = sw > 1e-9 ? sr / sw : m.rx;
  }
  return (rig._face = (th, y, off, o) => {
    const a = clamp((th + t1) / (2 * t1)) * (T - 1.001), b = clamp((y - y0) / (y1 - y0)) * (Y - 1.001), i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, R = mix(mix(G[j * T + i], G[j * T + i + 1], f), mix(G[(j + 1) * T + i], G[(j + 1) * T + i + 1], f), g) + off;
    return o.set(Math.sin(th) * R, y, m.cz + Math.cos(th) * R);
  });
}
