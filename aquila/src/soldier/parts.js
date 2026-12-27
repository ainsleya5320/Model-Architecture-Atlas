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

/** Body skin. `hide(boneName, x, y, z)` drops vertices covered by clothing or replaced (head). */
export function addBody(mb, hide = () => false, { bowHand = false, both = false } = {}) {
  const { position: P, normal: N, uv: U, index, dominant, count } = mb.rig.body;
  const names = mb.rig.bones.map((b) => b.name);
  let map = new Int32Array(count).fill(-1); const dead = new Uint8Array(count);
  for (let i = 0; i < count; i++) dead[i] = hide(names[dominant[i]], P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) ? 1 : 0;
  const p = new V3(), n = new V3(), uv = [0, 0];
  const get = (i) => {
    if (map[i] < 0) {
      p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); n.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      if (p.y > 1.45 && Math.abs(p.x) < 0.1) { const up = above(p.y, p.z) - 0.008 - 0.045 * THREE.MathUtils.smoothstep(-p.z, 0.03, 0.07); if (up > 0) drawIn(p, Math.min(0.03, up * 1.6)); }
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

/** The scanned head, scaled onto the Head bone. Triangles below `cutY`, and the scan's shoulders, are dropped. */
export function addHead(mb, head, { scale = 0.052, offset = new V3(0, 1.625, 0.012), cutY = 1.5, neckBlend = 0.06 } = {}) {
  const P = head.attributes.position, N = head.attributes.normal, U = head.attributes.uv, I = head.index;
  const iHead = mb.rig.boneIndex.Head, iNeck = mb.rig.boneIndex.neck_01;
  const map = new Int32Array(P.count).fill(-1);
  const p = new V3(), n = new V3(), uv = [0, 0];
  const y = (i) => P.getY(i) * scale + offset.y;
  // The scan's shoulders spread out below the jaw. What lies outside the column of the neck is drawn in to it, so that
  // the neck runs down inside the collar with no edge to be seen; what lies wholly outside is left out.
  const COLUMN = 0.081, LOW = cutY - 0.04, reach = (i) => (y(i) < 1.57 ? Math.hypot(P.getX(i) * scale * 1.13, P.getZ(i) * scale + offset.z + 0.012) : 0);
  const spare = (a, b, c) => Math.max(y(a), y(b), y(c)) < LOW || Math.min(reach(a), reach(b), reach(c)) > COLUMN + 0.004;
  const get = (i) => {
    if (map[i] < 0) {
      p.fromBufferAttribute(P, i).multiplyScalar(scale).add(offset);
      n.fromBufferAttribute(N, i);
      // drawn in gently as it nears the column's edge, so that the slope of the shoulder leaves no ledge
      const soft = 0.02, r = Math.hypot(p.x * 1.13, p.z + 0.012), on = 1 - THREE.MathUtils.smoothstep(p.y, 1.55, 1.605), past = (r - COLUMN + soft) / soft;
      if (past > 0 && on > 0) {
        const to = COLUMN - soft * Math.exp(-past), k = 1 + (to / r - 1) * on, turn = on * (1 - Math.exp(-past * 0.8)), l = Math.hypot(p.x, p.z + 0.012) || 1;
        n.set(n.x + (p.x / l - n.x) * turn, n.y * (1 - turn), n.z + ((p.z + 0.012) / l - n.z) * turn).normalize();
        p.x *= k; p.z = (p.z + 0.012) * k - 0.012; p.y -= Math.max(0, r - to) * 0.8 * on;
      }
      { const up = above(p.y, p.z); if (up < 0) drawIn(p, Math.min(0.045, -up * 1.6)); }
      // lower neck follows the neck bone so the collar doesn't tear when the head turns
      const k = THREE.MathUtils.clamp((p.y - cutY) / neckBlend, 0, 1);
      map[i] = mb.vertex(p, n, headUV(U.getX(i), U.getY(i), uv), [[iHead, k], [iNeck, 1 - k]], TINT.skin);
    }
    return map[i];
  };
  for (let t = 0; t < I.count; t += 3) {
    const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2);
    if (spare(a, b, c)) continue;
    mb.tri(get(a), get(b), get(c));
  }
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
