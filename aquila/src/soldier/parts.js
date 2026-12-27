// Low-level builders used to dress the body: body skin, head scan, lofted garments that wrap the
// body's own cross-section, and rigid props attached to a single bone. Everything is in bind space.
import * as THREE from 'three';
import { tileUV, headUV, skinUV } from './atlas.js';
import { TINT } from './meshbuilder.js';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const WRIST = new V3(0, 1.441, -0.065), OUT = new V3(1, 0, 0);

// The scanned neck and the body's own cross in one clean line round the throat, along the slope a torc lies at: above it
// the body's is drawn in out of sight, below it the scan's.
const above = (y, z) => y - (1.503 - 0.3 * (z + 0.022));
const drawIn = (p, by) => { const r = Math.hypot(p.x, p.z + 0.022), k = Math.max(0.3, 1 - by / Math.max(r, 0.001)); p.x *= k; p.z = (p.z + 0.022) * k - 0.022; };

// A bare-chested man's neck is there to be seen. The scan's stands too far back for this body, and ends in a ragged edge: its foot is brought forward
// and tucked in, the body's own stump is pressed down, and a piece of skin is laid from the one to the other (addNeck), out to where the shoulders begin.
const NAPE = { z: 0.004, top: 1.549, foot: [0.073, 0.077, 0.084, 0.098, 0.094, 0.074, 0.064] }; // foot: how far out it ends, every 30 degrees from the throat to the nape
const round = (list, th) => { const a = Math.min(5.9999, (Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) / Math.PI) * 6), i = Math.floor(a), f = a - i; return list[i] + (list[i + 1] - list[i]) * f * f * (3 - 2 * f); };
/** The body's height at a place about the neck, seen from above. */
function shoulderAt(body, x, z) {
  const { position: P, index: I } = body; let best = 1.4;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (P[a + 1] < 1.36 || Math.abs(P[a]) > 0.2) continue;
    const D = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(D) < 1e-10) continue;
    const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / D, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / D; if (u < 0 || v < 0 || u + v > 1) continue;
    best = Math.max(best, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]);
  }
  return best;
}
const landing = (body) => (body.landing ??= Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI, r = NAPE.foot[i]; return shoulderAt(body, Math.sin(a) * r, NAPE.z + Math.cos(a) * r); }));
/** Lays skin from the foot of the scanned neck to the shoulders. girth: how thick the scan is there, every 30 degrees. */
function addNeck(mb, girth) {
  const body = mb.rig.body, land = landing(body), iHead = mb.rig.boneIndex.Head, iNeck = mb.rig.boneIndex.neck_01, ROWS = 9, SEGS = 32, grid = [], p = new V3(), n = new V3(), e = new V3(), f = new V3(), uv = [0, 0];
  let near = 0, d0 = 9; for (let i = 0; i < body.count; i++) { const d = Math.hypot(body.position[i * 3] - 0.11, body.position[i * 3 + 1] - 1.47, body.position[i * 3 + 2] + 0.02); if (d < d0) { d0 = d; near = i; } } // (a plain patch of skin to take its picture from)
  const at = (row, th, out) => { const v = Math.max(0, row / (ROWS - 1)), R = round(NAPE.foot, th), y0 = round(land, th) - 0.001, g = round(girth, th), a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th))), cord = Math.exp(-(((a - 1.55 + 1.27 * v) / 0.2) ** 2)) * Math.sin(Math.PI * Math.min(1, 0.1 + 0.85 * v)), pit = Math.exp(-((a / 0.2) ** 2)) * v * v,
    r = row < 0 ? g - 0.0025 : g + (R - g) * v + 0.0004 * (1 - v) + 0.0045 * cord - 0.006 * pit * (1 - v) * 4; at.shade = 1 + 0.1 * v - 0.08 * pit - 0.1 * v * Math.exp(-(((a - 1.0) / 0.3) ** 2)) * (1 - cord); return out.set(Math.sin(th) * r, row < 0 ? NAPE.top + 0.012 : y0 + (NAPE.top - y0) * (1 - v) ** 1.7, NAPE.z + Math.cos(th) * r); };
  for (let j = -1; j < ROWS; j++) for (let i = 0; i <= SEGS; i++) {
    const th = (i / SEGS) * TAU, v = Math.max(0, j / (ROWS - 1)); at(j, th, p);
    e.subVectors(at(j, th + 0.02, f), at(j, th - 0.02, n)); f.subVectors(at(Math.min(ROWS - 1, j + 0.5), th, f), at(Math.max(-1, j - 0.5), th, n)); n.crossVectors(f, e).normalize(); if (j < 0) n.set(Math.sin(th), 0, Math.cos(th)); at(j, th, p); const shade = at.shade;
    const k = THREE.MathUtils.clamp((p.y - 1.5) / 0.06, 0, 1), own = mb.nearestWeights(p), w = v * v * (3 - 2 * v), bones = [[iHead, k * (1 - w)], [iNeck, (1 - k) * (1 - w)], ...own.map(([b, x]) => [b, x * w])], sum = new Map(); for (const [b, x] of bones) if (x > 0) sum.set(b, (sum.get(b) || 0) + x);
    grid.push(mb.vertex(p, n, skinUV(body.uv[near * 2] + 0.01 * Math.cos(th), body.uv[near * 2 + 1] + 0.012 * v + 0.006 * Math.sin(th), uv), [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4), TINT.skin, [shade, shade * 0.985, shade * 0.98]));
  }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEGS; i++) { const a = j * (SEGS + 1) + i; mb.quad(grid[a], grid[a + SEGS + 1], grid[a + SEGS + 2], grid[a + 1]); }
}

/** Body skin. `hide(boneName, x, y, z)` drops vertices covered by clothing or replaced (head). */
export function addBody(mb, hide = () => false, { bowHand = false, both = false, bare = false } = {}) {
  const { position: P, normal: N, uv: U, index, dominant, count } = mb.rig.body;
  const names = mb.rig.bones.map((b) => b.name);
  let map = new Int32Array(count).fill(-1); const dead = new Uint8Array(count);
  for (let i = 0; i < count; i++) dead[i] = hide(names[dominant[i]], P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) ? 1 : 0;
  const p = new V3(), n = new V3(), uv = [0, 0];
  const get = (i) => {
    if (map[i] < 0) {
      p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); n.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      if (bare && p.y > 1.4) { const r = Math.hypot(p.x, p.z - NAPE.z), th = Math.atan2(p.x, p.z - NAPE.z), R = round(NAPE.foot, th), y0 = round(landing(mb.rig.body), th), v = THREE.MathUtils.clamp((r - 0.062) / Math.max(0.004, R - 0.062), 0, 1); if (r < R) p.y = Math.min(p.y, y0 + (NAPE.top - y0) * (1 - v) ** 1.7 - 0.008 - 0.022 * (1 - v)); }
      else if (p.y > 1.45 && Math.abs(p.x) < 0.1) { const up = above(p.y, p.z) - 0.008 - 0.045 * THREE.MathUtils.smoothstep(-p.z, 0.03, 0.07); if (up > 0) drawIn(p, Math.min(0.03, up * 1.6)); }
      if (bowHand && p.x > 0.5) { const roll = -(Math.PI / 2) * THREE.MathUtils.smoothstep(p.x, 0.5, 0.735); p.sub(WRIST).applyAxisAngle(OUT, roll).add(WRIST); n.applyAxisAngle(OUT, roll); } // he turns his forearm so that his palm meets the stave
      map[i] = mb.vertex(p, n, skinUV(U[i * 2], U[i * 2 + 1], uv), mb.bodyWeights(i), TINT.skin);
    }
    return map[i];
  };
  // both: a man who changes from shield to bow has two left forearms, of which one is ever to be seen
  const rounds = both ? [[0, false], [9, false], [8, true]] : [[0, bowHand]];
  for (const [hold, turned] of rounds) {
    bowHand = turned; mb.hold = hold; if (hold) map = new Int32Array(count).fill(-1);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], c = index[t + 2];
      if (dead[a] || dead[b] || dead[c] || (both && (Math.max(P[a * 3], P[b * 3], P[c * 3]) > 0.5) !== hold > 0)) continue;
      mb.tri(get(a), get(b), get(c));
    }
  }
  mb.hold = 0;
}

/**
 * How far a point of the head goes with the jaw when he opens his mouth: 0 to 1. The scan's lips are parted, with the inside of a mouth behind
 * them. Between its corners the lips part cleanly; beyond them the cheek stretches. up: which way the surface looks, for what lies on the very seam.
 */
export function jawOf(x, y, z, up = 0) {
  const { smoothstep } = THREE.MathUtils, side = Math.abs(x), seam = 1.6482 - 7 * side * side;
  const lip = smoothstep(-(y - seam - 0.004 * up), -0.0008, 0.0008), cheek = 1 - smoothstep(y, 1.612, 1.664), at = smoothstep(side, 0.013, 0.024);
  return (lip + (cheek - lip) * at) * smoothstep(z + Math.max(0, y - 1.59), 0.066, 0.1);
}
const THROAT = new V3(0, 1.642, 0.08);

/** The scanned head, scaled onto the Head bone. Triangles below `cutY`, and the scan's shoulders, are dropped. */
export function addHead(mb, head, { scale = 0.052, offset = new V3(0, 1.625, 0.012), cutY = 1.5, neckBlend = 0.06, bare = false } = {}) {
  const P = head.attributes.position, N = head.attributes.normal, U = head.attributes.uv, I = head.index;
  const iHead = mb.rig.boneIndex.Head, iNeck = mb.rig.boneIndex.neck_01;
  const map = new Int32Array(P.count).fill(-1);
  const p = new V3(), n = new V3(), to = new V3(), uv = [0, 0];
  const y = (i) => P.getY(i) * scale + offset.y;
  // The scan's shoulders spread out below the jaw. What lies outside the column of the neck is drawn in to it, so that
  // the neck runs down inside the collar with no edge to be seen; what lies wholly outside is left out.
  const COLUMN = 0.081, LOW = cutY - 0.04, reach = (i) => (y(i) < 1.57 ? Math.hypot(P.getX(i) * scale * 1.13, P.getZ(i) * scale + offset.z + 0.012) : 0);
  const spare = (a, b, c) => Math.max(y(a), y(b), y(c)) < LOW || Math.min(reach(a), reach(b), reach(c)) > COLUMN + 0.004;
  const seen = Array.from({ length: 7 }, () => [0, 0]);
  const get = (i) => {
    if (map[i] < 0) {
      p.fromBufferAttribute(P, i).multiplyScalar(scale).add(offset);
      n.fromBufferAttribute(N, i);
      // drawn in gently as it nears the column's edge, so that the slope of the shoulder leaves no ledge
      const soft = 0.02, r = Math.hypot(p.x * 1.13, p.z + 0.012), on = 1 - THREE.MathUtils.smoothstep(p.y, 1.55, 1.605), past = (r - COLUMN + soft) / soft;
      if (past > 0 && on > 0) {
        const edge = COLUMN - soft * Math.exp(-past), k = 1 + (edge / r - 1) * on, turn = on * (1 - Math.exp(-past * 0.8)), l = Math.hypot(p.x, p.z + 0.012) || 1;
        n.set(n.x + (p.x / l - n.x) * turn, n.y * (1 - turn), n.z + ((p.z + 0.012) / l - n.z) * turn).normalize();
        p.x *= k; p.z = (p.z + 0.012) * k - 0.012; p.y -= Math.max(0, r - edge) * 0.8 * on;
      }
      if (bare && p.y < 1.63) {
        const w = THREE.MathUtils.smoothstep(1.625 - p.y, 0, 0.075), s = Math.sign(p.x), x = Math.abs(p.x); if (p.z < -0.03) p.z = -0.03 + (p.z + 0.03) * (1 - 0.35 * w); p.z += 0.026 * w; if (x > 0.055) p.x = s * (0.055 + (x - 0.055) * (1 - 0.6 * w));
        if (Math.abs(p.y - NAPE.top - 0.002) < 0.009) { const r = Math.hypot(p.x, p.z - NAPE.z), a = (Math.abs(Math.atan2(p.x, p.z - NAPE.z)) / Math.PI) * 6; for (let k = 0; k < 7; k++) { const g = Math.exp(-((a - k) ** 2) * 5); seen[k][0] += g * r; seen[k][1] += g; } }
        const in1 = 1 - 0.4 * THREE.MathUtils.smoothstep(NAPE.top - p.y, 0, 0.022); p.x *= in1; p.z = NAPE.z + (p.z - NAPE.z) * in1;
      } else if (!bare) { const up = above(p.y, p.z); if (up < 0) drawIn(p, Math.min(0.045, -up * 1.6)); }
      // lower neck follows the neck bone so the collar doesn't tear when the head turns
      const k = THREE.MathUtils.clamp((p.y - cutY) / neckBlend, 0, 1), inside = Math.abs(p.x) < 0.046 && Math.abs(p.y - THROAT.y) < 0.034 && p.z > 0.02 && n.dot(to.subVectors(THROAT, p)) > 0;
      mb.jaw = jawOf(p.x, p.y, p.z, n.y);
      map[i] = mb.vertex(p, n, headUV(U.getX(i), U.getY(i), uv), [[iHead, k], [iNeck, 1 - k]], TINT.skin, inside ? [0.42, 0.2, 0.18] : undefined);
      mb.jaw = 0;
    }
    return map[i];
  };
  for (let t = 0; t < I.count; t += 3) {
    const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2);
    if (spare(a, b, c)) continue;
    mb.tri(get(a), get(b), get(c));
  }
  if (bare) addNeck(mb, seen.map(([r, g]) => r / g));
  // his teeth, which the scan has none of: an arch above and one below
  const white = tileUV('cloth', 0.5, 0.5), row = (top, foot, jaw, tall) => {
    const base = mb.count, N = 10; mb.jaw = jaw;
    for (let i = 0; i <= N; i++) { const a = THREE.MathUtils.lerp(-1.15, 1.15, i / N), x = Math.sin(a) * 0.0235, z = 0.0915 - jaw * 0.0025 + Math.cos(a) * 0.0265; n.set(Math.sin(a), 0, Math.cos(a)); for (const up of [1, 0]) mb.vertex(p.set(x, up ? top : foot + tall * Math.abs(a), z), n, white, [[iHead, 1]], TINT.none, up === (jaw ? 0 : 1) ? [0.62, 0.4, 0.36] : [0.93, 0.88, 0.76]); }
    for (let i = 0; i < N; i++) { const a = base + i * 2; mb.quad(a, a + 1, a + 3, a + 2); }
    mb.jaw = 0;
  };
  row(1.6585, 1.6432, 0, 0.0022); row(1.6462, 1.6365, 1, 0);
}

/**
 * Radial cross-section of the body around an axis, built from the body's own vertices.
 * Returns sample(t, theta) -> radius. theta=0 points along `ref`; increases toward axis × ref.
 */
export function bodyProfile(rig, { origin, axis, ref, bones, segs = 36, slab = 0.035, smooth = 2 }) {
  const { position: P, dominant, count } = rig.body;
  const names = rig.bones.map((b) => b.name);
  const want = new Set(bones);
  const side = new V3().crossVectors(axis, ref).normalize();
  const along = [], rad = [], ang = [], subset = [];
  const p = new V3();
  for (let i = 0; i < count; i++) {
    if (!want.has(names[dominant[i]])) continue;
    p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(origin);
    const a = p.dot(axis);
    p.addScaledVector(axis, -a);
    along.push(a); rad.push(p.length()); ang.push(Math.atan2(p.dot(side), p.dot(ref))); subset.push(i);
  }
  const cache = new Map();
  const ring = (t) => {
    const key = Math.round(t * 200);
    let r = cache.get(key);
    if (r) return r;
    r = new Float32Array(segs).fill(-1);
    let widen = slab;
    for (let tries = 0; tries < 4; tries++) {
      for (let i = 0; i < along.length; i++) {
        const d = Math.abs(along[i] - t);
        if (d > widen) continue;
        const b = ((Math.round((ang[i] / TAU) * segs) % segs) + segs) % segs;
        if (rad[i] > r[b]) r[b] = rad[i];
      }
      if (r.some((x) => x >= 0)) break;
      widen *= 2;
    }
    // fill empty bins from neighbours, then smooth around the ring
    for (let pass = 0; pass < segs; pass++) {
      let holes = 0;
      for (let b = 0; b < segs; b++) if (r[b] < 0) {
        const l = r[(b + segs - 1) % segs], rr = r[(b + 1) % segs];
        if (l >= 0 && rr >= 0) r[b] = (l + rr) / 2; else if (l >= 0) r[b] = l; else if (rr >= 0) r[b] = rr; else holes++;
      }
      if (!holes) break;
    }
    for (let s = 0; s < smooth; s++) {
      const c = r.slice();
      for (let b = 0; b < segs; b++) r[b] = Math.max(c[b] * 0.5 + (c[(b + 1) % segs] + c[(b + segs - 1) % segs]) * 0.25, c[b] * 0.96);
    }
    cache.set(key, r);
    return r;
  };
  const sample = (t, theta) => {
    const r = ring(t), f = ((theta / TAU) % 1 + 1) % 1 * segs, b = Math.floor(f), k = f - b;
    return r[b % segs] * (1 - k) + r[(b + 1) % segs] * k;
  };
  sample.subset = subset; sample.origin = origin; sample.axis = axis; sample.ref = ref; sample.side = side;
  return sample;
}

/**
 * Generic parametric surface. point(u, v, out) with u,v in 0..1. Normals come from finite differences,
 * and triangle winding always agrees with them (so double-sided lighting is correct).
 * weights: bone name | fn(pos, u, v). uv: [repeatU, repeatV] in tile space, uvOffset shifts it.
 */
export function surface(mb, { point, rows = 8, segs = 16, weights, tile, uv = [1, 1], uvOffset = [0, 0], tint = TINT.none, flip = false, color, loose = null }) {
  const fixed = typeof weights === 'string' ? mb.bone(weights) : null;
  // The pattern turns back on itself at the edge of its tile. That must fall on a line of the mesh, or the strip it falls in is smeared.
  const fit = (n, k, off) => (k > 1 && off === 0 ? n / Math.max(1, Math.round(n / k)) : k);
  const wide = uv[0] > 1 && uvOffset[0] === 0, tall = uv[1] > 1 && uvOffset[1] === 0;
  uv = [fit(segs, uv[0], uvOffset[0]), fit(rows, uv[1], uvOffset[1])];
  const within = (x) => 0.06 + 0.88 * Math.abs(x - 2 * Math.round(x / 2)); // and turns a little short of the edge, where the next tile would show through
  const p = new V3(), pa = new V3(), pb = new V3(), du = new V3(), dv = new V3(), n = new V3(), tuv = [0, 0];
  const e = 0.004, grid = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, row = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      point(u, v, p);
      const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
      du.subVectors(point(u1, v, pa), point(u0, v, pb));
      dv.subVectors(point(u, v1, pa), point(u, v0, pb));
      n.crossVectors(du, dv);
      if (n.lengthSq() < 1e-16) n.set(0, 1, 0); else n.normalize();
      if (flip) n.negate();
      if (loose) mb.loose = loose(u, v);
      row.push(mb.vertex(p, n, tileUV(tile, wide ? within(u * uv[0]) : uvOffset[0] + u * uv[0], tall ? within(v * uv[1]) : uvOffset[1] + v * uv[1], tuv), fixed || weights(p, u, v), tint, color));
    }
    grid.push(row); mb.loose = 0;
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) {
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
    if (flip) mb.quad(a, d, c, b); else mb.quad(a, b, c, d);
  }
}

/**
 * Tube (or open strip, with arc=[a0,a1]) around an axis: radius(t, theta) from t0 to t1.
 * weights(pos, t, theta) -> bone weights.
 */
export function loft(mb, { origin, axis, ref, t0, t1, rows = 8, segs = 28, radius, weights, tile, uv = [1, 1], uvOffset = [0, 0], tint = TINT.none, arc = null, color, loose = null }) {
  const side = new V3().crossVectors(axis, ref).normalize();
  const a0 = arc ? arc[0] : 0, a1 = arc ? arc[1] : TAU;
  surface(mb, {
    rows, segs, tile, uv, uvOffset, tint, color, flip: t1 < t0, loose: loose && ((u, v) => loose(v, a0 + (a1 - a0) * u)),
    point: (u, v, out) => {
      const th = a0 + (a1 - a0) * u, t = t0 + (t1 - t0) * v, r = radius(t, th);
      return out.copy(origin).addScaledVector(axis, t).addScaledVector(ref, Math.cos(th) * r).addScaledVector(side, Math.sin(th) * r);
    },
    weights: typeof weights === 'string' ? weights : (p, u, v) => weights(p, t0 + (t1 - t0) * v, a0 + (a1 - a0) * u),
  });
}

/** Copies part of the body surface, pushed out along its normals (close-fitting layers like sandals). */
export function addShell(mb, select, offset, tile, { tint = TINT.none, uvScale = 4, color } = {}) {
  const { position: P, normal: N, index, dominant, count } = mb.rig.body;
  const names = mb.rig.bones.map((b) => b.name);
  const map = new Int32Array(count).fill(-1), on = new Uint8Array(count);
  for (let i = 0; i < count; i++) on[i] = select(names[dominant[i]], P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) ? 1 : 0;
  const p = new V3(), n = new V3(), uv = [0, 0];
  const get = (i) => {
    if (map[i] < 0) {
      n.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).addScaledVector(n, offset);
      map[i] = mb.vertex(p, n, tileUV(tile, (p.x + p.z) * uvScale, p.y * uvScale, uv), mb.bodyWeights(i), tint, color);
    }
    return map[i];
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (on[a] && on[b] && on[c]) mb.tri(get(a), get(b), get(c));
  }
}

/** Rigid prop: a three.js geometry placed by `matrix` (bind space) and bound to one bone. */
export function addProp(mb, geometry, matrix, bone, tile, { tint = TINT.none, uvScale = [1, 1], color } = {}) {
  const g = geometry.clone();
  g.applyMatrix4(matrix);
  mb.add(g, bone, tile, tint, uvScale, color);
  g.dispose();
}

/** Transform that places something in a bone's local frame (position + euler) into bind space. */
export function onBone(rig, bone, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const m = new THREE.Matrix4().compose(new V3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'XYZ')), new V3(scale, scale, scale));
  return new THREE.Matrix4().multiplyMatrices(rig.boneMat[bone], m);
}
export const place = (pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) =>
  new THREE.Matrix4().compose(new V3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'XYZ')), new V3(...(Array.isArray(scale) ? scale : [scale, scale, scale])));

/** Like onBone, but the local orientation is given as three axes expressed in the bone's frame. */
export function onBoneBasis(rig, bone, pos, x, y, z) {
  const m = new THREE.Matrix4().makeBasis(new V3(...x), new V3(...y), new V3(...z)).setPosition(...pos);
  return new THREE.Matrix4().multiplyMatrices(rig.boneMat[bone], m);
}
