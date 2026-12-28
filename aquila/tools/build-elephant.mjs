// Sculpts the war elephant and writes src/assets/elephant.bin. No outside model is used: the animal is one smooth
// solid put together from rounded shapes, skinned over, and cut down to as many triangles as it needs.
// It is an African elephant of the small northern kind that Carthage used, some 2.7 m at the shoulder, facing +z.
// Run: node tools/build-elephant.mjs
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { BONES } from '../src/soldier/elephant-bones.js';
import { MeshBuilder, TINT } from '../src/soldier/meshbuilder.js';
import { tileUV } from '../src/soldier/atlas.js';

const TRIS = 11500, CELL = 0.026;
const { min, max, abs, sqrt, hypot, sin, cos, exp, PI } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * h * k / 6; };
const at = (name) => BONES.findIndex((b) => b[0] === name);

// ---------- the parts: each a distance from its own surface, and the bone it goes with
/** A limb between two points, thicker at one end than the other. */
const limb = (a, b, ra, rb, wide = 1) => (x, y, z) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return hypot((px - bx * t) / wide, py - by * t, pz - bz * t) - mix(ra, rb, t);
};
/** An egg. turn: tipped about the x axis. */
const egg = (c, r, turn = 0) => { const s = sin(turn), k = cos(turn); return (x, y, z) => { const px = (x - c[0]) / r[0], y0 = y - c[1], z0 = z - c[2], py = (y0 * k + z0 * s) / r[1], pz = (z0 * k - y0 * s) / r[2], q = hypot(px, py, pz); return q < 1e-6 ? -min(...r) : (q * (q - 1)) / hypot(px / r[0], py / r[1], pz / r[2]); }; };
const both = (f) => (x, y, z) => f(abs(x), y, z);

// The line of the trunk, from between the eyes to the tip, and how thick it is
export const TRUNK = [[0, 2.36, 2.04, 0.25], [0, 2.06, 2.22, 0.205], [0, 1.72, 2.3, 0.165], [0, 1.36, 2.3, 0.135], [0, 1.0, 2.27, 0.112], [0, 0.66, 2.29, 0.094], [0, 0.42, 2.38, 0.078], [0, 0.32, 2.5, 0.066]];

// [distance, bone, how softly it runs into what is there already, and '-' if it is cut away]
const parts = [
  // the barrel: deep chest, sagging belly, high rump, hollow back
  [egg([0, 1.98, 0.42], [0.66, 0.74, 0.82], 0.06), 'Chest', 0.2],
  [egg([0, 1.86, -0.3], [0.74, 0.72, 0.95]), 'Spine', 0.3],
  [egg([0, 2.02, -0.98], [0.6, 0.66, 0.6], -0.25), 'Pelvis', 0.3],
  [limb([0, 2.5, 0.72], [0, 2.33, -0.2], 0.2, 0.2), 'Chest', 0.3], [limb([0, 2.33, -0.2], [0, 2.44, -0.95], 0.2, 0.2), 'Spine', 0.3],
  [both(egg([0.36, 2.1, 0.74], [0.27, 0.62, 0.36], -0.12)), 'Chest', 0.22], // the shoulder blade
  [both(egg([0.4, 2.3, -0.96], [0.18, 0.2, 0.26], -0.4)), 'Pelvis', 0.24], // the point of the hip
  [both(egg([0.47, 1.66, -0.38], [0.24, 0.42, 0.62])), 'Spine', 0.3],
  // the neck and the head on it
  [limb([0, 2.24, 0.85], [0, 2.38, 1.55], 0.6, 0.45, 0.86), 'Neck', 0.3],
  [egg([0, 2.52, 1.76], [0.355, 0.42, 0.4], 0.35), 'Head', 0.2],
  [both(egg([0.14, 2.76, 1.7], [0.18, 0.17, 0.2])), 'Head', 0.16], // the two domes of the skull
  [egg([0, 2.5, 2.0], [0.25, 0.3, 0.17], 0.42), 'Head', 0.16], // the forehead
  [both(limb([0.25, 2.5, 1.98], [0.33, 2.36, 1.72], 0.09, 0.1)), 'Head', 0.12], // brow and cheekbone
  [both(egg([0.24, 2.2, 1.86], [0.15, 0.2, 0.22])), 'Head', 0.14], // the cheek
  [both(limb([0.17, 2.24, 2.04], [0.215, 1.98, 2.2], 0.125, 0.098)), 'Head', 0.1], // where the tusk is rooted
  [both(egg([0.36, 2.56, 1.83], [0.1, 0.13, 0.12])), 'Head', 0.12, '-'], // the hollow of the temple
  [limb([0, 2.1, 1.66], [0, 1.9, 1.98], 0.2, 0.085), 'Jaw', 0.09], [limb([0, 1.9, 1.98], [0, 1.86, 2.1], 0.085, 0.045), 'Jaw', 0.06],
  // forelegs: a column with a heavy elbow behind it, a thick wrist and a round foot
  [both(limb([0.39, 1.95, 0.8], [0.4, 1.36, 0.72], 0.3, 0.235)), 'FrontUp', 0.2], [both(egg([0.4, 1.3, 0.6], [0.17, 0.24, 0.17])), 'FrontUp', 0.14],
  [both(limb([0.4, 1.36, 0.74], [0.4, 0.74, 0.82], 0.232, 0.172)), 'FrontUp', 0.12], [both(egg([0.4, 0.68, 0.84], [0.178, 0.17, 0.182])), 'FrontLow', 0.1],
  [both(limb([0.4, 0.68, 0.82], [0.4, 0.24, 0.8], 0.165, 0.17)), 'FrontLow', 0.08], [both(limb([0.4, 0.24, 0.8], [0.4, 0.11, 0.82], 0.172, 0.203)), 'FrontFoot', 0.16],
  // hind legs: a great thigh, a knee that bends forwards, a narrow hock
  [both(egg([0.34, 1.86, -0.96], [0.3, 0.62, 0.46], 0.12)), 'HindUp', 0.24], [both(limb([0.37, 1.6, -0.88], [0.38, 1.02, -0.76], 0.33, 0.215)), 'HindUp', 0.16],
  [both(egg([0.38, 0.98, -0.72], [0.178, 0.2, 0.18])), 'HindLow', 0.12], [both(limb([0.38, 0.96, -0.76], [0.38, 0.42, -0.98], 0.19, 0.135)), 'HindLow', 0.1],
  [both(limb([0.38, 0.42, -0.98], [0.38, 0.24, -0.95], 0.138, 0.158)), 'HindLow', 0.08], [both(limb([0.38, 0.24, -0.94], [0.38, 0.1, -0.91], 0.152, 0.184)), 'HindFoot', 0.14],
  // tail
  [limb([0, 2.34, -1.44], [0, 2.02, -1.62], 0.085, 0.05), 'Tail1', 0.12], [limb([0, 2.02, -1.62], [0, 1.52, -1.66], 0.05, 0.033), 'Tail2', 0.05], [limb([0, 1.52, -1.66], [0, 1.12, -1.63], 0.033, 0.024), 'Tail3', 0.03],
];
for (let i = 0; i < TRUNK.length - 1; i++) { const [a, b] = [TRUNK[i], TRUNK[i + 1]]; parts.push([limb(a, b, a[3], b[3], 0.96), 'Trunk' + (i + 1), i ? 0.05 : 0.14]); }

const lump = (x, y, z) => sin(x * 7.1 + 1.3 * sin(z * 3.1)) * sin(y * 6.3 + 0.7) * sin(z * 5.7 + 1.1 * sin(y * 2.3));
/** How far a point is from the skin: nothing on it, less than nothing inside. */
function skin(x, y, z) {
  let d = 9;
  for (const [f, , k, cut] of parts) { const e = f(x, y, z); d = cut ? -smin(-d, e, k) : e > d + k ? d : smin(d, e, k); }
  // rings round the trunk, folds where the legs come up to the body, and hide that hangs unevenly
  const ax = abs(x);
  if (z > 1.95 && y < 2.4) d += 0.0055 * sin(y * 58) * clamp((2.4 - y) * 4) * clamp((y - 0.42) * 5);
  d += 0.012 * lump(x, y, z) * clamp((y - 0.9) * 2) * clamp((1.5 - z) * 2);
  if (y < 1.5) d += 0.006 * sin(y * 40 + 5 * z) * clamp((y - 0.9) * 4) * clamp((1.45 - y) * 6); // loose skin at elbow and knee
  if (y < 0.6) d += 0.006 * exp(-(((y - 0.3) / 0.03) ** 2)) + 0.004 * exp(-(((y - 0.36) / 0.02) ** 2)); // creases above the foot
  const flat = y; return max(d, -flat + 0.0) + (ax > 9 ? 1 : 0); // (flat soles)
}

const globalSkin = skin;

// ---------- the skin drawn over it (surface nets)
const lo = [-0.95, -0.03, -1.8], hi = [0.95, 3.1, 2.75], N = lo.map((a, i) => Math.ceil((hi[i] - a) / CELL) + 1), id = (i, j, k) => i + N[0] * (j + N[1] * k);
console.log('grid', N.join(' x '));
const D = new Float32Array(N[0] * N[1] * N[2]);
for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) D[id(i, j, k)] = skin(lo[0] + i * CELL, lo[1] + j * CELL, lo[2] + k * CELL);
const cellOf = new Int32Array(D.length).fill(-1), P = [], tri = [];
for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
  let n = 0, sx = 0, sy = 0, sz = 0; const v = [];
  for (let c = 0; c < 8; c++) v.push(D[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]);
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a || v[a] < 0 === v[b] < 0) continue; const t = v[a] / (v[a] - v[b]); sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); n++; }
  if (n) { cellOf[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / n) * CELL, lo[1] + (j + sy / n) * CELL, lo[2] + (k + sz / n) * CELL); }
}
for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
  const a = D[id(i, j, k)] < 0;
  for (const [o, q] of [[id(i + 1, j, k), [[i, j - 1, k - 1], [i, j, k - 1], [i, j, k], [i, j - 1, k]]], [id(i, j + 1, k), [[i - 1, j, k - 1], [i - 1, j, k], [i, j, k], [i, j, k - 1]]], [id(i, j, k + 1), [[i - 1, j - 1, k], [i, j - 1, k], [i, j, k], [i - 1, j, k]]]]) {
    if (a === D[o] < 0) continue; const [p, r, s, t] = q.map((c) => cellOf[id(...c)]); if (a) tri.push(p, r, s, p, s, t); else tri.push(p, s, r, p, t, s);
  }
}
const grad = (x, y, z, e = 0.012) => { const gx = skin(x + e, y, z) - skin(x - e, y, z), gy = skin(x, y + e, z) - skin(x, y - e, z), gz = skin(x, y, z + e) - skin(x, y, z - e), l = hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
let pos = new Float32Array(P);
for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 2; k++) { const d = skin(pos[i], pos[i + 1], pos[i + 2]), g = grad(pos[i], pos[i + 1], pos[i + 2]); for (let c = 0; c < 3; c++) pos[i + c] -= g[c] * d * 0.9; } // on to the skin itself
console.log('drawn over', pos.length / 3, 'points', tri.length / 3, 'triangles');

// fewer triangles, spent where they show: more about the head and the trunk
await MeshoptSimplifier.ready;
const fine = new Float32Array((pos.length / 3) * 1); for (let i = 0; i < fine.length; i++) fine[i] = clamp((pos[i * 3 + 2] - 1.4) * 2) * 0.5;
let [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(tri), pos, 3, fine, 1, [0.001], null, TRIS * 3, 0.02, []);
const remap = new Map(), keep = []; idx = idx.map((i) => { if (!remap.has(i)) { remap.set(i, keep.length); keep.push(i); } return remap.get(i); });
const n = keep.length, body = { position: new Float32Array(n * 3), skinIndex: new Uint16Array(n * 4), skinWeight: new Float32Array(n * 4), count: n };
const mb = new MeshBuilder({ boneIndex: Object.fromEntries(BONES.map((b, i) => [b[0], i])), bones: BONES.map((b) => ({ name: b[0] })), body }), V = (x, y, z) => new THREE.Vector3(x, y, z), PLAIN = tileUV('skin', 0.5, 0.5, []);
// What a point is made of, by the third of its tints, as ELEPHANT in material.js reads it
const HIDE = [0, 0, 1], IVORY = [0, 0, 0.75], EYE = [0, 0, 0.5];
// ---------- which bones move each point: those whose parts lie nearest to it, by how near they are
const legs = { FrontUp: 1, FrontLow: 1, FrontFoot: 1, HindUp: 1, HindLow: 1, HindFoot: 1 };
function moved(x, y, z) {
  const by = new Map();
  for (const [f, bone, , cut] of parts) {
    if (cut) continue; const e = max(0, f(x, y, z)), name = legs[bone] ? bone + (x > 0 ? 'L' : 'R') : bone; if (at(name) < 0) throw new Error('no bone ' + name);
    const soft = /^Trunk|^Tail/.test(bone) ? 0.028 : legs[bone] ? 0.05 : 0.09; by.set(name, max(by.get(name) || 0, exp(-((e / soft) ** 2) * 0.7)));
  }
  const list = [...by].filter((q) => q[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 4); if (!list.length) { let best = null, bd = 9; for (const [f, bone] of parts) { const e = f(x, y, z); if (e < bd) { bd = e; best = bone; } } list.push([legs[best] ? best + (x > 0 ? 'L' : 'R') : best, 1]); }
  return list.map(([b, w]) => [at(b), w]);
}
/** How much of the sky a point of the skin sees: little under the belly and between the legs. */
const open = (x, y, z, g) => { let shut = 0; for (let i = 1; i <= 6; i++) { const r = 0.0225 * i * i + 0.02; shut += max(0, r - skin(x + g[0] * r, y + g[1] * r, z + g[2] * r)) / r / 2 ** (i * 0.35); } return clamp(1.04 - shut * 0.3, 0.25, 1); };
const grey = (o) => { const c = o ** (1 / 2.2); return [c, c, c]; };
for (let v = 0; v < n; v++) {
  const [x, y, z] = [0, 1, 2].map((c) => pos[keep[v] * 3 + c]), g = grad(x, y, z), w = moved(x, y, z); body.position.set([x, y, z], v * 3);
  mb.vertex(V(x, y, z), V(...g), PLAIN, w, HIDE, grey(open(x, y, z, g)));
  for (let k = 0; k < 4; k++) { body.skinIndex[v * 4 + k] = mb.si[v * 4 + k]; body.skinWeight[v * 4 + k] = mb.sw[v * 4 + k]; }
}
mb.idx.push(...idx);

// ---------- what is put on him, each fitted to the skin
const LEGS = /^(Front|Hind)/, barrel = (x, y, z) => { let d = 9; for (const [f, b, k, cut] of parts) if (!cut && !LEGS.test(b)) d = smin(d, f(x, y, z), k); return d; };
/** Out from a point inside him, along a line, to `off` above the skin (or above what the skin would be without legs). */
function outTo(from, dir, off = 0, skin = globalSkin) { const l = hypot(...dir), d = dir.map((x) => x / l); let t = 0; for (let i = 0; i < 90; i++) { const e = skin(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t) - off; if (e > -0.0012) break; t += max(0.004, -e * 0.75); } const p = from.map((x, k) => x + d[k] * t); return { p, n: grad(...p, 0.03) }; }
/** A sheet over a grid of points: at(u, v) gives { p, n, w }. */
function sheet(nu, nv, point, uv, tint, color, back = false) {
  const base = mb.count, q = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) q.push(point(i / nu, j / nv));
  // (its own slopes, not those of what lies under it)
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const o = q[i + j * (nu + 1)], P = (a, b) => q[min(nu, max(0, a)) + min(nv, max(0, b)) * (nu + 1)].p, du = V(...P(i + 1, j)).sub(V(...P(i - 1, j))), dv = V(...P(i, j + 1)).sub(V(...P(i, j - 1))), nn = du.cross(dv).normalize(); if (nn.dot(V(...o.n)) < 0) nn.negate(); if (back) nn.negate();
    mb.loose = o.loose || 0; mb.vertex(V(...o.p), nn, uv(i / nu, j / nv, o), o.w || moved(...o.p), typeof tint === 'function' ? tint(i / nu, j / nv) : tint, typeof color === 'function' ? color(i / nu, j / nv, o) : color); mb.loose = 0;
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + i + j * (nu + 1), b = a + 1, c = a + nu + 1, d = c + 1; const o = q[i + j * (nu + 1)], e = V(...q[i + 1 + j * (nu + 1)].p).sub(V(...o.p)).cross(V(...q[i + (j + 1) * (nu + 1)].p).sub(V(...o.p))); if (e.dot(V(...o.n)) > 0 !== back) mb.tri(a, b, d), mb.tri(a, d, c); else mb.tri(a, d, b), mb.tri(a, c, d); }
}
/** A tube along a line of [x, y, z, radius]. */
function tube(line, sides, weights, tile, tint, color) {
  const curve = new THREE.CatmullRomCurve3(line.map((q) => V(q[0], q[1], q[2]))), N = (line.length - 1) * 4, base = mb.count, fr = curve.computeFrenetFrames(N, false);
  for (let i = 0; i <= N; i++) { const t = i / N, s = t * (line.length - 1), k = min(line.length - 2, Math.floor(s)), r = mix(line[k][3], line[k + 1][3], s - k), c = curve.getPoint(t); for (let j = 0; j <= sides; j++) { const a = (j / sides) * PI * 2, nn = fr.normals[i].clone().multiplyScalar(cos(a)).addScaledVector(fr.binormals[i], sin(a)); mb.vertex(c.clone().addScaledVector(nn, r), nn, tile ? tileUV(tile, t * 2, j / sides) : PLAIN, weights(c, t), tint, color(t)); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < sides; j++) { const a = base + i * (sides + 1) + j, b = a + sides + 1; mb.quad(a, a + 1, b + 1, b); }
}
const bone = (name) => [[at(name), 1]], lerp3 = (a, b, k) => a.map((x, i) => mix(x, b[i], k));
/** A smooth way through a list of points. */
const way = (list) => { const c = new THREE.CatmullRomCurve3(list.map((q) => V(...q)), false, 'centripetal'); return (t) => c.getPoint(clamp(t)).toArray(); };

// Ears: great flaps hinged down the side of the skull, hollow, with the hem in ripples
for (const s of [1, -1]) {
  const root = way([[0.3, 2.86, 1.7], [0.34, 2.64, 1.63], [0.345, 2.42, 1.62], [0.33, 2.2, 1.68]]);
  // [how far back, how high] round the edge, from the top of the root to the bottom of it
  const rim = way([[0.02, 0.27, 0], [0.24, 0.42, 0], [0.55, 0.44, 0], [0.83, 0.28, 0], [0.96, 0, 0], [0.9, -0.3, 0], [0.7, -0.58, 0], [0.5, -0.86, 0], [0.36, -0.93, 0], [0.22, -0.72, 0], [0.08, -0.45, 0], [0.02, -0.36, 0]]);
  for (const back of [false, true]) sheet(18, 9, (u, v) => {
    const r = root(u), e = rim(u), y0 = r[1], k = v, far = e[0] * k, y = mix(y0, 2.58 + e[1], k ** 0.9), swell = sin(k * PI) * 0.09 - 0.03 * k; // hollow behind
    const wave = 0.028 * sin(u * 23) * k ** 3 + 0.012 * sin(u * 9 + k * 7), out = 0.44, x = r[0] + far * out + (swell + wave) * 0.9 - (back ? 0.014 * (1 - k) ** 0.5 * min(1, u * 9) * min(1, (1 - u) * 9) : 0), z = r[2] - far * sqrt(1 - out * out) + (swell + wave) * 0.45;
    const w = clamp((k - 0.18) / 0.62), name = s > 0 ? 'L' : 'R', hold = clamp(1 - k * 7);
    return { p: [s * x, y, z], n: [s * 0.9, 0, 0.44], w: [[at('Head'), hold], [at('Ear' + name), (1 - hold) * (1 - w)], [at('Ear' + name + 'Out'), (1 - hold) * w]].filter((q) => q[1] > 0) };
  }, () => PLAIN, HIDE, (u, v) => grey(back ? 0.5 : 0.72 + 0.28 * v), back);
}
// Tusks, shod with bronze
for (const s of [1, -1]) {
  const line = [[0.19 * s, 2.02, 2.14, 0.062], [0.225 * s, 1.84, 2.32, 0.06], [0.275 * s, 1.66, 2.54, 0.053], [0.31 * s, 1.56, 2.8, 0.042], [0.31 * s, 1.58, 3.04, 0.026], [0.295 * s, 1.655, 3.2, 0.006]];
  tube(line, 9, () => bone('Head'), null, IVORY, (t) => grey(0.55 + 0.45 * clamp(t * 4)));
  tube(line.slice(3).map((q, i) => [q[0], q[1], q[2], q[3] + (i === 2 ? 0.004 : 0.006)]), 9, () => bone('Head'), 'bronze', TINT.none, (t) => (t < 0.04 ? [0.8, 0.75, 0.65] : [1.25, 1.2, 1.1]));
}
// Eyes, and the lids about them
for (const s of [1, -1]) {
  const e = outTo([0, 2.4, 1.88], [s, 0.02, 0.32]), c = e.p.map((x, k) => x - e.n[k] * 0.012);
  mb.add(new THREE.SphereGeometry(0.038, 12, 8).translate(...c), () => bone('Head'), () => PLAIN, EYE);
  for (const [a, b, r] of [[-0.25, 1.75, 0.044], [2.6, 4.2, 0.042]]) { const d = V(...e.n), side = V(0, 1, 0).cross(d).normalize(), up = d.clone().cross(side); const l = []; for (let i = 0; i <= 5; i++) { const f = -0.35 + a * 0 + mix(a, b, i / 5) + 0.6, q = V(...c).addScaledVector(side, cos(f) * r).addScaledVector(up, sin(f) * r * 0.8).addScaledVector(d, 0.012); l.push([q.x, q.y, q.z, 0.014]); } tube(l, 6, () => bone('Head'), null, HIDE, () => grey(0.62)); }
}
// The tuft of the tail
for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, b = [cos(a) * 0.016, sin(a) * 0.016]; tube([[b[0], 1.2, -1.63 + b[1], 0.011], [b[0] * 2.2, 1.02, -1.63 + b[1] * 2.2, 0.01], [b[0] * 1.6, 0.84 - 0.05 * (i % 3), -1.61 + b[1] * 1.6, 0.002]], 3, () => bone('Tail3'), null, EYE, () => grey(0.7)); }

// The blanket: down both flanks to a hem that dips in the middle, with a border in the second colour and a fringe
const Z0 = -1.16, Z1 = 0.74, CLOTH = [1, 0, 0], TRIM = [0, 1, 0];
const drape = (u, v, off) => { // u: from his left hem over the back to the right; v: from tail to shoulders
  const z = mix(Z0, Z1, v), f = (u * 2 - 1), hem = 0.98 + 0.12 * cos(v * PI * 2), a = f * (PI / 2 + 0.34 * hem + 0.02 * sin(v * 40)), q = outTo([0, 1.92, z], [sin(a), cos(a), 0], off + 0.014 * sin(v * 31 + f * 3) * clamp((abs(f) - 0.45) * 3));
  return { ...q, loose: 0.1 * clamp((abs(f) - 0.7) * 3.3), w: moved(...q.p).filter(([b]) => !/Up|Low|Foot/.test(BONES[b][0])).concat([[at('Spine'), 0.05]]) };
};
const wv = (u, v) => tileUV('cloth', u * 4.2, v * 2.6);
sheet(44, 22, (u, v) => drape(u, v, 0.03), wv, CLOTH, (u, v, o) => grey(0.55 + 0.45 * clamp(open(...o.p, o.n) * 1.1 - 0.1)));
sheet(44, 1, (u, v) => { const q = drape(u, v * 0.075, 0.037); return q; }, wv, TRIM, grey(0.85)); sheet(44, 1, (u, v) => drape(u, 1 - v * 0.075, 0.037), wv, TRIM, grey(0.85));
for (const s of [0, 1]) sheet(1, 22, (u, v) => drape(s ? 1 - u * 0.055 : u * 0.055, v, 0.037), wv, TRIM, grey(0.85));
for (const s of [1, -1]) for (let i = 0; i < 24; i++) { // the fringe
  const q = drape(s > 0 ? 1 : 0, (i + 0.5) / 24, 0.033), base = mb.count, [x, y, z] = q.p; mb.loose = 0.32;
  for (const [dz, dy] of [[-0.028, 0.01], [0.028, 0.01], [0.02, -0.12], [-0.02, -0.12]]) mb.vertex(V(x + s * 0.004, y + dy, z + dz), V(s, 0, 0), tileUV('cloth', 0.3 + dz * 6, 0.2 - dy), q.w, i % 2 ? TRIM : CLOTH, grey(dy < 0 ? 0.6 : 0.8)); mb.loose = 0; mb.quad(base, base + 1, base + 2, base + 3); }

/** A strap round him in an upright plane at z (tipped forward by lean at the bottom), from angle a to b. */
const girth = (z, foot, width, off, tile, tint, color) => sheet(56, 2, (u, v) => { const f = mix(-PI, PI, u), d = (v - 0.5) * width, q = outTo([0, 1.92, mix(foot, z, 0.5 + 0.5 * cos(f)) + d], [sin(f), cos(f), 0], (abs(f) > 1.9 ? 0.012 : off) + (v === 0.5 ? 0.012 : 0), barrel); q.w = moved(...q.p).filter(([b]) => !/Up|Low|Foot/.test(BONES[b][0])).concat([[at('Spine'), 0.05]]); return q; }, (u, v) => tileUV(tile, u * 6, 0.4 + v * 0.2), tint, color);
girth(0.36, 0.2, 0.1, 0.05, 'leather', TINT.none, [1.2, 1.12, 1.05]); girth(-0.6, -0.26, 0.1, 0.05, 'leather', TINT.none, [1.2, 1.12, 1.05]);
for (const s of [1, -1]) for (const [z, foot] of [[0.36, 0.2], [-0.6, -0.26]]) { const f = 1.72 * s, q = outTo([0, 1.92, mix(foot, z, 0.5 + 0.5 * cos(f))], [sin(f), cos(f), 0], 0.066, barrel), g = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...q.n))).translate(...q.p); mb.add(g, () => q.w || moved(...q.p), 'bronze', TINT.none, [0.4, 0.4]); }
// the breast strap, hung with bells, and the band under the tail
const around = (y, from, to, drop, off, width, steps, tile, tint, color, z) => sheet(steps, 2, (u, v) => { const f = mix(from, to, u); return outTo([0, y - drop * sin(u * PI) + (v - 0.5) * width, z], [sin(f), 0, cos(f)], off * (1 - max(0, abs(u * 2 - 1) - 0.8) * 5) + (v === 0.5 ? 0.012 : 0)); }, (u, v) => tileUV(tile, u * 5, 0.4 + v * 0.2), tint, color);
around(2.02, -1.9, 1.9, 0.34, 0.03, 0.12, 40, 'cloth', TRIM, grey(0.8), 0.7); around(2.1, PI - 1.9, PI + 1.9, 0.02, 0.03, 0.1, 40, 'leather', TINT.none, [1.2, 1.12, 1.05], -0.75);
for (const u of [0.26, 0.38, 0.5, 0.62, 0.74]) { const f = mix(-1.9, 1.9, u), q = outTo([0, 2.02 - 0.34 * sin(u * PI) - 0.1, 0.7], [sin(f), 0, cos(f)], 0.05), g = new THREE.LatheGeometry([[0.001, 0.075], [0.022, 0.07], [0.036, 0.035], [0.042, 0], [0.056, -0.022]].map((p) => new THREE.Vector2(...p)), 10).translate(...q.p); mb.add(g, () => moved(...q.p), 'bronze', TINT.none, [0.5, 0.4]); }

// The frontlet: bronze over the forehead and down on to the trunk, edged, with a crest of dyed horsehair
const plate = (u, v, off) => { const a = (u * 2 - 1) * mix(0.62, 0.3, v ** 1.5) * (v < 0.12 ? 0.55 + v * 3.75 : 1), y = mix(2.86, 2.1, v), c = [0, mix(2.6, 2.1, v), mix(1.72, 1.95, v)]; return { ...outTo([0, c[1], c[2]], [sin(a), mix(0.75, 0.05, v ** 0.7), cos(a)], off), w: v > 0.75 ? [[at('Head'), 1 - (v - 0.75) * 1.6], [at('Trunk1'), (v - 0.75) * 1.6]] : bone('Head'), y }; };
sheet(14, 16, (u, v) => plate(u, v, 0.022 + 0.01 * exp(-(((u - 0.5) / 0.07) ** 2))), (u, v) => tileUV('bronze', u * 1.4, v * 1.6), TINT.none, (u, v) => (u < 0.08 || u > 0.92 || v < 0.07 || v > 0.94 ? [0.62, 0.55, 0.42] : [1, 0.96, 0.88]));
{ const N = 26; for (let i = 0; i < N; i++) { const t = i / (N - 1), z = mix(1.95, 1.56, t), q = outTo([0, 2.5, 1.74], [0, 1, (z - 1.74) * 2.1], 0.02), h = 0.17 + 0.07 * sin(t * PI), a = ((i * 7919) % 13) / 13 - 0.5; tube([[0, q.p[1], q.p[2], 0.022], [a * 0.05, q.p[1] + h * 0.6, q.p[2] - 0.02, 0.026], [a * 0.12, q.p[1] + h, q.p[2] - 0.07, 0.004]], 4, () => bone('Head'), 'hair', TRIM, (k) => grey(0.35 + 0.5 * k)); } }

// The tower: a floor on a pad, four plank walls with teeth, corner posts, and shields hung along the sides
const W = 0.6, ZF = 0.5, ZB = -0.78, Y0 = 2.8, H = 0.78, box = (w, h, d, x, y, z, tile, color, uv = [1, 1], tint = TINT.none) => mb.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), () => bone('Spine'), tile, tint, uv, color);
const zm = (ZF + ZB) / 2, deep = ZF - ZB, OAK = [1.12, 1.02, 0.9];
box(W * 2 + 0.12, 0.07, deep + 0.12, 0, Y0, zm, 'wood', OAK, [1, 2]);
for (const s of [1, -1]) mb.add(new THREE.CapsuleGeometry(0.1, deep - 0.05, 4, 10).rotateX(PI / 2).translate(s * (W - 0.1), Y0 - 0.12, zm), () => bone('Spine'), 'leather', TINT.none, [2, 1], [1.2, 1.1, 1]);
for (const y of [0, 1, 2]) for (const s of [1, -1]) { const h = H / 3; const k = 0.92 + 0.12 * ((y * 5 + s) % 3) / 3; box(0.045, h - 0.008, deep, s * W, Y0 + 0.04 + h * (y + 0.5), zm, 'wood', OAK.map((c) => c * k), [2, 0.3]); box(W * 2, h - 0.008, 0.045, 0, Y0 + 0.04 + h * (y + 0.5), s > 0 ? ZF : ZB, 'wood', OAK.map((c) => c * k * 0.97), [2, 0.3]); }
for (const sx of [1, -1]) for (const z of [ZF, ZB]) { box(0.1, H + 0.3, 0.1, sx * W, Y0 + 0.04 + (H + 0.3) / 2, z, 'wood', [0.9, 0.8, 0.7], [0.3, 1]); mb.add(new THREE.ConeGeometry(0.075, 0.12, 6).translate(sx * W, Y0 + H + 0.4, z), () => bone('Spine'), 'bronze', TINT.none, [0.4, 0.4]); }
for (const s of [1, -1]) { for (const k of [-0.5, 0, 0.5]) box(0.05, 0.17, 0.26, s * W, Y0 + H + 0.12, zm + k * deep * 0.62, 'wood', OAK, [0.4, 0.3]); for (const k of [-0.42, 0.42]) box(0.3, 0.17, 0.05, k * W, Y0 + H + 0.12, s > 0 ? ZF : ZB, 'wood', OAK, [0.4, 0.3]); }
for (const s of [1, -1]) box(0.03, 0.09, deep + 0.1, s * (W + 0.03), Y0 + 0.1, zm, 'leather', [1.3, 1.15, 1], [3, 0.3]); // a band about the foot of the walls
for (const [x, z, turn] of [[W + 0.05, zm - 0.31, PI / 2], [W + 0.05, zm + 0.31, PI / 2], [-W - 0.05, zm - 0.31, -PI / 2], [-W - 0.05, zm + 0.31, -PI / 2], [0, ZF + 0.05, 0]]) {
  const face = new THREE.SphereGeometry(0.5, 22, 7, 0, PI * 2, 0, 0.6).rotateX(PI / 2).translate(0, 0, -0.5 * cos(0.6)), rim = new THREE.TorusGeometry(0.5 * sin(0.6), 0.014, 5, 24), k = 1; for (const [g, tile, tint, c] of [[face, 'leather', CLOTH, [1.6, 1.6, 1.6]], [rim, 'bronze', TINT.none, [1, 1, 1]], [new THREE.SphereGeometry(0.075, 12, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).translate(0, 0, 0.075), 'bronze', TINT.none, [1.1, 1.05, 1]]]) mb.add(g.rotateY(turn).scale(k, k, k).translate(x, Y0 + H * 0.56, z), () => bone('Spine'), tile, tint, [1, 1], c); }
// ropes from the corners of the tower to the girths
for (const s of [1, -1]) for (const [z, zz] of [[ZF, 0.38], [ZB, -0.62]]) { const q = outTo([0, 1.92, zz], [s * sin(1.3), cos(1.3), 0], 0.07); tube([[s * W, Y0 + 0.05, z, 0.017], lerp3([s * W, Y0 + 0.05, z], q.p, 0.5).map((x, i) => x + (i === 0 ? s * 0.09 : 0)).concat(0.017), [...q.p, 0.017]], 5, () => bone('Spine'), 'leather', TINT.none, () => [1.5, 1.4, 1.2]); }

// ---------- written down: a line of JSON saying what follows, then the numbers
const q16 = (a, s) => Int16Array.from(a, (x) => Math.round(x * s)), q8 = (a, s) => Uint8Array.from(a, (x) => Math.round(clamp(x) * s)), count = mb.count;
if (count > 65535) throw new Error('too many points');
const sw = q8(mb.sw, 255); for (let i = 0; i < count; i++) { sw[i * 4] += 255 - sw[i * 4] - sw[i * 4 + 1] - sw[i * 4 + 2] - sw[i * 4 + 3]; }
const blocks = { position: q16(mb.pos, 8000), normal: Int8Array.from(mb.nor, (x) => Math.round(clamp(x, -1, 1) * 127)), uv: Uint16Array.from(mb.uv, (x) => Math.round(clamp(x) * 65535)), skinIndex: Uint8Array.from(mb.si), skinWeight: sw, tintMask: q8(mb.tint, 4), sway: q8(mb.sway, 255), color: Uint8Array.from(mb.col, (x) => Math.round(clamp(sqrt(x / 4)) * 255)), index: Uint16Array.from(mb.idx) };
const about = { count, hide: idx.length }; let size = 0; const chunks = [];
for (const [k, a] of Object.entries(blocks)) { size = Math.ceil(size / 4) * 4; about[k] = [size, a.length]; chunks.push([size, Buffer.from(a.buffer, a.byteOffset, a.byteLength)]); size += a.byteLength; }
const json = Buffer.from(JSON.stringify(about).padEnd(508)), file = Buffer.alloc(512 + size); if (json.length > 508) throw new Error('head too long'); file.write('ELEP'); json.copy(file, 4); for (const [o, c] of chunks) c.copy(file, 512 + o);
fs.writeFileSync('src/assets/elephant.bin', file);
console.log('src/assets/elephant.bin', (file.length / 1e3).toFixed(0) + ' kB', count, 'points', mb.idx.length / 3, 'triangles');
