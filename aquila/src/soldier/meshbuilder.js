import * as THREE from 'three';
import { tileUV } from './atlas.js';

const WHITE = [1, 1, 1];
export const TINT = { none: [0, 0, 0], cloth: [1, 0, 0], accent: [0, 1, 0], skin: [0, 0, 1] };

/** Gear that comes and goes: a man with his hands full has the sword in its scabbard and the shield on his back. */
export const HELD = { sword: 1, shield: 2, hilt: 3, slung: 4, second: 5, kept: 6, lance: 7, bow: 8, back: 9, cloak: 10, staff: 11 }; // (bow, back: the player's own, in his hand or slung behind him; staff: a standard, which its bearer keeps upright, see crowd.js; cloak: always worn, but it swings more freely than the rest)

/** Accumulates skinned geometry for one soldier type (everything in bind/T-pose space). */
export class MeshBuilder {
  constructor(rig) {
    this.rig = rig;
    this.pos = []; this.nor = []; this.uv = []; this.si = []; this.sw = []; this.tint = []; this.col = []; this.held = []; this.idx = [];
    this.wash = null; // a colour laid over the metal of what is added next (gilding, silver)
    this.loose = 0; this.sway = []; // how freely what is added next swings: 0 for what is fast to him, 1 for the end of a flag (see LOOSE_CLOTH in material.js)
    this.hold = 0; // what the vertices added next belong to: see HELD
    this.jaw = 0; // how far what is added next goes with his jaw: 0 for none of the way, 1 for his chin (see jawOf in parts.js)
  }
  get count() { return this.pos.length / 3; }
  /** bones: [[boneIndex, weight], ...] (max 4) */
  vertex(p, n, uv, bones, tint = TINT.none, color = WHITE) {
    const i = this.count;
    if (this.wash) color = color.map((c, k) => c * this.wash[k]);
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(uv[0], uv[1]);
    if (bones.length > 1) bones = [...bones].sort((a, b) => b[1] - a[1]); // heaviest first: far LODs use only the first two
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += bones[k]?.[1] ?? 0;
    for (let k = 0; k < 4; k++) { this.si.push(bones[k]?.[0] ?? 0); this.sw.push((bones[k]?.[1] ?? 0) / (sum || 1)); }
    this.tint.push(tint[0], this.jaw ? -this.jaw : tint[1], tint[2]); /* (nothing on the jaw takes the second colour, so its place is free) */ this.held.push(this.hold); this.sway.push(this.loose);
    this.col.push(color[0] ** 2.2, color[1] ** 2.2, color[2] ** 2.2); // given as sRGB, stored linear
    return i;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  bodyWeights(i) {
    const { skinIndex, skinWeight } = this.rig.body, out = [];
    for (let k = 0; k < 4; k++) if (skinWeight[i * 4 + k] > 0) out.push([skinIndex[i * 4 + k], skinWeight[i * 4 + k]]);
    return out;
  }
  /** Weights copied from the closest body vertex (optionally restricted to a subset). */
  nearestWeights(p, subset) {
    const P = this.rig.body.position;
    let best = -1, bd = Infinity;
    const test = (i) => { const dx = P[i * 3] - p.x, dy = P[i * 3 + 1] - p.y, dz = P[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } };
    if (subset) for (const i of subset) test(i); else for (let i = 0; i < this.rig.body.count; i++) test(i);
    return this.bodyWeights(best);
  }
  /**
   * Weights averaged over the patch of body about a point. The body's own joints are all but rigid, and a sleeve
   * that copied the single nearest point would tear where the shoulder ends and the arm begins.
   */
  softWeights(p, subset, reach = 0.04) {
    const { position: P, skinIndex, skinWeight, count } = this.rig.body, n = subset ? subset.length : count, k2 = 1 / (2 * reach * reach);
    let least = Infinity; const far = (this._d2 ??= new Float32Array(count));
    for (let j = 0; j < n; j++) { const i = subset ? subset[j] : j, dx = P[i * 3] - p.x, dy = P[i * 3 + 1] - p.y, dz = P[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz; far[j] = d; if (d < least) least = d; }
    const sum = new Map(), limit = least + 9 * reach * reach;
    for (let j = 0; j < n; j++) {
      if (far[j] > limit) continue;
      const i = subset ? subset[j] : j, w = Math.exp((least - far[j]) * k2);
      for (let k = 0; k < 4; k++) { const s = skinWeight[i * 4 + k]; if (s > 0) { const b = skinIndex[i * 4 + k]; sum.set(b, (sum.get(b) || 0) + s * w); } }
    }
    return [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }
  /** The body's points that belong mostly to these bones. */
  region(key, bones) {
    const R = (this._regions ??= {}); if (R[key]) return R[key];
    const { dominant, count } = this.rig.body, names = this.rig.bones.map((b) => b.name), out = [];
    for (let i = 0; i < count; i++) if (bones.test(names[dominant[i]])) out.push(i);
    return (R[key] = out);
  }
  bone(name) { return [[this.rig.boneIndex[name], 1]]; }

  /**
   * Adds a three.js BufferGeometry (already positioned in bind space).
   * weights: bone name | fn(position) -> [[idx,w],...]
   * uv: tile name (uses the geometry's own uv, scaled by uvScale) | fn(pos, normal, uv) -> [u,v] atlas coords
   */
  add(geometry, weights, uv, tint = TINT.none, uvScale = [1, 1], color = WHITE) {
    const g = geometry.index ? geometry : geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const base = this.count, p = new THREE.Vector3(), n = new THREE.Vector3(), t = [0, 0];
    const fixed = typeof weights === 'string' ? this.bone(weights) : null;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      const gu = U ? U.getX(i) : 0, gv = U ? U.getY(i) : 0;
      const a = typeof uv === 'string' ? tileUV(uv, gu * uvScale[0], (1 - gv) * uvScale[1], t) : uv(p, n, gu, gv);
      this.vertex(p, n, a, fixed || weights(p), tint, color);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    return this;
  }

  /**
   * Darkens what little light reaches: under the skirt and the cheek-guards, inside the collar, behind the belt. The figure
   * is cut into small cubes, and each point looks out along a fan of lines for others in the way. What he holds or slings is left out.
   */
  shade(cell = 0.02, reach = 6) {
    const N = 128, at = (x, y, z) => (x + 64) + N * (y + N * (z + 64)), full = new Uint8Array(N * N * N), n = this.count, P = this.pos, q = [0, 0, 0];
    const key = (x) => Math.round(x / cell), fits = (x, y, z) => x > -64 && x < 64 && y >= 0 && y < N && z > -64 && z < 64;
    for (let t = 0; t < this.idx.length; t += 3) { // points alone would leave holes in the larger faces
      if (this.held[this.idx[t]]) continue;
      for (const [a, b] of [[1, 0], [0, 1], [0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.33, 0.33]]) { for (let k = 0; k < 3; k++) { const o = P[this.idx[t] * 3 + k]; q[k] = key(o + (P[this.idx[t + 1] * 3 + k] - o) * a + (P[this.idx[t + 2] * 3 + k] - o) * b); } if (fits(...q)) full[at(...q)] = 1; }
    }
    const fan = []; for (let i = 0; i < 22; i++) { const y = 1 - (2 * i + 1) / 22, r = Math.sqrt(1 - y * y), a = i * 2.39996; fan.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    for (let i = 0; i < n; i++) {
      if (this.held[i] || this.uv[i * 2] < -0.5) continue; // (hair is shaded by its own shader)
      const nx = this.nor[i * 3], ny = this.nor[i * 3 + 1], nz = this.nor[i * 3 + 2], px = P[i * 3] / cell + nx * 1.6, py = P[i * 3 + 1] / cell + ny * 1.6, pz = P[i * 3 + 2] / cell + nz * 1.6; let open = 0, all = 0;
      for (const [x, y, z] of fan) {
        const w = x * nx + y * ny + z * nz; if (w < 0.12) continue; all += w; let see = 1;
        for (let k = 1; k <= reach; k++) { const X = Math.round(px + x * k * 1.3), Y = Math.round(py + y * k * 1.3), Z = Math.round(pz + z * k * 1.3); if (fits(X, Y, Z) && full[at(X, Y, Z)]) { see = (k - 1) / reach; break; } }
        open += w * see;
      }
      let lit = 0.42 + 0.58 * Math.min(1, (all ? open / all : 1) * 1.12);
      const X = P[i * 3], Y = P[i * 3 + 1]; if (Y > 1.44 && Y < 1.57 && Math.abs(X) < 0.1) lit = Math.max(lit, 0.9); // (the neck is two skins, one inside the other)
      for (let k = 0; k < 3; k++) this.col[i * 3 + k] *= lit;
    }
    return this;
  }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('tintMask', new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute('held', new THREE.Float32BufferAttribute(this.held.map((h, i) => h + Math.max(0, Math.min(1, this.sway[i])) * 0.45), 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.boundingSphere.radius = 1.6; g.boundingSphere.center.set(0, 0.95, 0);
    return g;
  }
}
