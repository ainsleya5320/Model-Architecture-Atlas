// Hangs cloth on a body and lets it fall, so that the clothes of the career have real folds. Used by build-clothes.mjs.
// The cloth is a net of points joined by threads (position-based dynamics in small steps); the body is a field of distances to its skin.
import { NodeIO } from '@gltf-transform/core';
import * as THREE from 'three';
import { narrow } from '../src/career/frame.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- a body that can be posed ----------
/** laid: from layBody; bones: the names its weights refer to. pose(fn, t) bends a fresh skeleton and returns the skin's points. */
export async function mannequin(laid, bones, woman = false) {
  const doc = await new NodeIO().read('src/assets/soldier.glb'), map = new Map(), root = doc.getRoot().listScenes()[0].listChildren();
  const make = (n, parent) => { const o = new THREE.Object3D(); o.name = n.getName(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); parent.add(o); map.set(o.name, o); n.listChildren().forEach((c) => make(c, o)); };
  const scene = new THREE.Object3D(); root.forEach((n) => make(n, scene)); scene.updateMatrixWorld(true); if (woman) narrow((n) => map.get(n), THREE);
  const rest = new Map([...map].map(([k, o]) => [k, [o.matrixWorld.clone().invert(), o.quaternion.clone()]]));
  const world = (n) => map.get(n).getWorldPosition(V());
  /** Turns a bone so that the next joint lies in the direction d, by the shortest way. */
  const aim = (bone, next, d) => { const o = map.get(bone), a = world(next).sub(world(bone)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(a, V(...d).normalize()); turn(o, q); };
  const turn = (o, q) => { const pw = o.parent.getWorldQuaternion(new THREE.Quaternion()), w = o.getWorldQuaternion(new THREE.Quaternion()); o.quaternion.copy(pw.invert().multiply(q).multiply(w)); o.updateMatrixWorld(true); };
  const twist = (bone, axis, deg) => turn(map.get(bone), new THREE.Quaternion().setFromAxisAngle(V(...axis).normalize(), deg * Math.PI / 180));
  const p = V(), s = V();
  return {
    world,
    pose(fn) {
      for (const [k, o] of map) o.quaternion.copy(rest.get(k)[1]); scene.updateMatrixWorld(true); fn({ aim, twist, world });
      const M = bones.map((b) => new THREE.Matrix4().multiplyMatrices(map.get(b).matrixWorld, rest.get(b)[0])), n = 13380, out = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { s.set(0, 0, 0); for (const [b, w] of laid.weights[i]) s.addScaledVector(p.set(laid.P[i * 3], laid.P[i * 3 + 1], laid.P[i * 3 + 2]).applyMatrix4(M[b]), w); out.set([s.x, s.y, s.z], i * 3); }
      return out;
    },
    /** Every bone's place in the pose it was last bent to, for binding the cloth. */
    matrices: () => Object.fromEntries([...map].map(([k, o]) => [k, o.matrixWorld.toArray()])),
  };
}

// ---------- how far a point is from the skin ----------
const LO = [-0.95, -0.03, -0.62], SIZE = [1.9, 2.0, 1.24], H = 0.0125, NX = Math.ceil(SIZE[0] / H), NY = Math.ceil(SIZE[1] / H), NZ = Math.ceil(SIZE[2] / H), R = 4;
export class Field {
  constructor() { this.d = new Float32Array(NX * NY * NZ); }
  /** pts, tris: a closed skin. */
  body(pts, tris) {
    const d = this.d.fill(9), s = this.s = new Int8Array(d.length);
    splat(pts, tris, (i, dist, side) => { if (dist < d[i] - 1e-6) { d[i] = dist; s[i] = side < 0 ? -1 : 1; } });
    // what the outside air cannot reach is inside him
    const out = new Uint8Array(d.length), stack = [0]; out[0] = 1; const step = [1, -1, NX, -NX, NX * NY, -NX * NY];
    while (stack.length) { const i = stack.pop(); for (const k of step) { const j = i + k; if (j < 0 || j >= d.length || out[j] || (d[j] < 9 && s[j] < 0)) continue; out[j] = 1; stack.push(j); } }
    for (let i = 0; i < d.length; i++) d[i] = d[i] < 9 ? d[i] * s[i] : out[i] ? (R + 1) * H : -0.06;
    return this;
  }
  /** Adds a cloth that already hangs there, as thick as `thick` on either side. */
  cloth(pts, tris, thick = 0.004) { const d = this.d; splat(pts, tris, (i, dist) => { d[i] = Math.min(d[i], dist - thick); }); return this; }
  at(x, y, z) {
    const fx = (x - LO[0]) / H, fy = (y - LO[1]) / H, fz = (z - LO[2]) / H, i = fx | 0, j = fy | 0, k = fz | 0; if (i < 0 || j < 0 || k < 0 || i >= NX - 1 || j >= NY - 1 || k >= NZ - 1) return 0.1;
    const a = fx - i, b = fy - j, c = fz - k, d = this.d, o = i + NX * (j + NY * k), q = NX * NY;
    return ((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + NX] * (1 - a) + d[o + NX + 1] * a) * b) * (1 - c) + ((d[o + q] * (1 - a) + d[o + q + 1] * a) * (1 - b) + (d[o + q + NX] * (1 - a) + d[o + q + NX + 1] * a) * b) * c;
  }
}
function splat(P, T, put) {
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const m = Math.min(12, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / 0.012)));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const x = P[a] + (ux * i + vx * j) / m, y = P[a + 1] + (uy * i + vy * j) / m, z = P[a + 2] + (uz * i + vz * j) / m, X = Math.round((x - LO[0]) / H), Y = Math.round((y - LO[1]) / H), Z = Math.round((z - LO[2]) / H);
      for (let k = Math.max(1, Z - R); k <= Math.min(NZ - 2, Z + R); k++) for (let q = Math.max(1, Y - R); q <= Math.min(NY - 2, Y + R); q++) for (let w = Math.max(1, X - R); w <= Math.min(NX - 2, X + R); w++) {
        const dx = LO[0] + w * H - x, dy = LO[1] + q * H - y, dz = LO[2] + k * H - z; put(w + NX * (q + NY * k), Math.sqrt(dx * dx + dy * dy + dz * dz), dx * nx + dy * ny + dz * nz);
      }
    }
  }
}

// ---------- cloth ----------
/** A net: add points, then threads between them with the length they ought to have. */
export class Cloth {
  constructor() { this.p = []; this.uv = []; this.tri = []; this.w = []; this.e = []; this.pins = new Map(); this.sew = new Map(); }
  point(x, y, z, u, v) { this.p.push(x, y, z); this.uv.push(u, v); this.w.push(1); return this.w.length - 1; }
  thread(a, b, len, soft = 0) { if (a !== b) this.e.push([a, b, len, soft]); }
  /** A sheet of nu by nv points: at(i, j) -> [x, y, z, u, v] or the number of a point that exists; threads get their length from u and v (metres). */
  sheet(nu, nv, at, { flip = false, bend = 2e-7, keep = () => true } = {}) {
    const id = Array.from({ length: nv }, (_, j) => Array.from({ length: nu }, (_, i) => { const q = at(i, j); return Array.isArray(q) ? this.point(...q) : q; })), U = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = at(i, j, true); U.push(q[3], q[4]); }
    const len = (a, b, c, d) => Math.hypot(U[(b * nu + a) * 2] - U[(d * nu + c) * 2], U[(b * nu + a) * 2 + 1] - U[(d * nu + c) * 2 + 1]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const go = (di, dj, soft) => { const x = i + di, y = j + dj; if (x < 0 || x >= nu || y >= nv) return; this.thread(id[j][i], id[y][x], len(i, j, x, y), soft); };
      go(1, 0, 0); go(0, 1, 0); go(1, 1, 3e-8); go(-1, 1, 3e-8); go(2, 0, bend); go(0, 2, bend);
      if (i < nu - 1 && j < nv - 1 && keep(i, j)) { const a = id[j][i], b = id[j][i + 1], c = id[j + 1][i + 1], d = id[j + 1][i]; if (flip) this.tri.push(a, b, c, a, c, d); else this.tri.push(a, c, b, a, d, c); }
    }
    return id;
  }
  start() {
    this.x = Float64Array.from(this.p); this.prev = Float64Array.from(this.p); this.vel = new Float64Array(this.p.length); const E = [...this.e]; // shuffled, so that the pull has no grain to it
    let s = 7; for (let i = E.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [E[i], E[j]] = [E[j], E[i]]; }
    this.ea = Int32Array.from(E, (e) => e[0]); this.eb = Int32Array.from(E, (e) => e[1]); this.el = Float64Array.from(E, (e) => e[2]); this.es = Float64Array.from(E, (e) => e[3]);
    this.near = []; for (let i = 0; i < this.w.length; i++) this.near.push(new Set()); for (const [a, b] of this.e) { this.near[a].add(b); this.near[b].add(a); }
  }
  /** frames of 1/60 s. field: what it lies on; each(x, frame): anything else that holds it. */
  run(frames, field, { steps = 14, thick = 0.006, rub = 0.5, drag = 0.985, gravity = 9.8, each = null, apart = 0.009, floor = 0.004, crown = 0 } = {}) {
    const { x, prev, vel, ea, eb, el, es, w } = this, n = w.length, h = 1 / 60 / steps, h2 = h * h;
    for (let f = 0; f < frames; f++) {
      const F = typeof field === 'function' ? field(f) : field, pairs = apart ? this.pairs(apart) : [];
      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < n; i++) { const o = i * 3; prev[o] = x[o]; prev[o + 1] = x[o + 1]; prev[o + 2] = x[o + 2]; if (!w[i]) continue; vel[o + 1] -= gravity * h; x[o] += vel[o] * h; x[o + 1] += vel[o + 1] * h; x[o + 2] += vel[o + 2] * h; }
        for (let k = 0; k < ea.length; k++) {
          const a = ea[k], b = eb[k], W = w[a] + w[b]; if (!W) continue; const A = a * 3, B = b * 3, dx = x[B] - x[A], dy = x[B + 1] - x[A + 1], dz = x[B + 2] - x[A + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
          const c = (l - el[k]) / (W + es[k] / h2) / l; x[A] += dx * c * w[a]; x[A + 1] += dy * c * w[a]; x[A + 2] += dz * c * w[a]; x[B] -= dx * c * w[b]; x[B + 1] -= dy * c * w[b]; x[B + 2] -= dz * c * w[b];
        }
        for (let k = 0; k < pairs.length; k += 2) {
          const a = pairs[k], b = pairs[k + 1], A = a * 3, B = b * 3, dx = x[B] - x[A], dy = x[B + 1] - x[A + 1], dz = x[B + 2] - x[A + 2], l2 = dx * dx + dy * dy + dz * dz; if (l2 >= apart * apart || l2 < 1e-12) continue;
          const l = Math.sqrt(l2), c = (l - apart) / l * 0.35; x[A] += dx * c * w[a]; x[A + 1] += dy * c * w[a]; x[A + 2] += dz * c * w[a]; x[B] -= dx * c * w[b]; x[B + 1] -= dy * c * w[b]; x[B + 2] -= dz * c * w[b];
        }
        each?.(x, f, F);
        for (let i = 0; i < n; i++) {
          if (!w[i]) continue; const o = i * 3; let d = F.at(x[o], x[o + 1], x[o + 2]) - thick - (x[o + 1] > 1.6 ? crown : 0);
          if (d < 0) {
            const e = 0.006, gx = F.at(x[o] + e, x[o + 1], x[o + 2]) - F.at(x[o] - e, x[o + 1], x[o + 2]), gy = F.at(x[o], x[o + 1] + e, x[o + 2]) - F.at(x[o], x[o + 1] - e, x[o + 2]), gz = F.at(x[o], x[o + 1], x[o + 2] + e) - F.at(x[o], x[o + 1], x[o + 2] - e), g = Math.hypot(gx, gy, gz) || 1;
            d = Math.max(d, -0.02); x[o] -= gx / g * d; x[o + 1] -= gy / g * d; x[o + 2] -= gz / g * d;
            x[o] += (prev[o] - x[o]) * rub * 0.4; x[o + 1] += (prev[o + 1] - x[o + 1]) * rub * 0.4; x[o + 2] += (prev[o + 2] - x[o + 2]) * rub * 0.4;
          }
          if (x[o + 1] < floor) { x[o + 1] = floor; x[o] += (prev[o] - x[o]) * 0.6; x[o + 2] += (prev[o + 2] - x[o + 2]) * 0.6; }
        }
        const damp = Math.pow(drag, 1 / steps); for (let o = 0; o < n * 3; o++) { let v = (x[o] - prev[o]) / h * damp; vel[o] = v > 4 ? 4 : v < -4 ? -4 : v; }
      }
    }
  }
  pairs(d) { // points that have come close without being neighbours
    const { x, near } = this, n = this.w.length, c = d * 1.5, map = new Map(), out = [], key = (a, b, e) => (a + 512) * 1048576 + (b + 512) * 1024 + e + 512;
    for (let i = 0; i < n; i++) { const k = key(Math.floor(x[i * 3] / c), Math.floor(x[i * 3 + 1] / c), Math.floor(x[i * 3 + 2] / c)); const l = map.get(k); if (l) l.push(i); else map.set(k, [i]); }
    for (let i = 0; i < n; i++) { const a = Math.floor(x[i * 3] / c), b = Math.floor(x[i * 3 + 1] / c), e = Math.floor(x[i * 3 + 2] / c); for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const j of map.get(key(a + p, b + q, e + r)) || []) if (j > i && !near[i].has(j) && Math.hypot(x[j * 3] - x[i * 3], x[j * 3 + 1] - x[i * 3 + 1], x[j * 3 + 2] - x[i * 3 + 2]) < c) out.push(i, j); }
    return Int32Array.from(out);
  }
}
