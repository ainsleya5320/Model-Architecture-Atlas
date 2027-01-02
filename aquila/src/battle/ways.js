// The way through the streets of a town. A man who cannot walk straight to where he is going, because there are houses between, is
// given the furthest point he can walk straight to on the shortest way round them. The ground is laid out in squares of a metre; for each
// place that somebody wants to get to, the distance to it from everywhere else is worked out once and kept, since houses do not move (and is worked out again when a barricade is broken).
import { outOf } from './houses.js';

const ROOM = 0.5, GOAL = 4, KEEP = 40, FAR = 65535; // how near a wall a man goes; how finely places are told apart, in metres; how many are remembered

export class Ways {
  /** `houses` is a houseMap; x0..x1 and z0..z1 the ground that the town stands on. */
  constructor(houses, x0, x1, z0, z1) {
    this.x0 = x0; this.z0 = z0; this.w = Math.ceil(x1 - x0); this.h = Math.ceil(z1 - z0); this.made = 0; this.fields = new Map();
    const { w, h } = this, shut = (this.shut = new Uint8Array(w * h));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + i + 0.5, z = z0 + j + 0.5; if (houses.by(x, z).some((b) => outOf(b, x, z, ROOM))) shut[j * w + i] = 1; }
  }
  /** Something that stood in the way is gone, and every way has to be thought of again. */
  reopen(houses, b) {
    const R = (b.r ?? Math.hypot(b.hw, b.hd)) + 1.5, { w, h } = this;
    for (let j = Math.max(0, Math.floor(b.z - R - this.z0)); j < Math.min(h, b.z + R - this.z0); j++) for (let i = Math.max(0, Math.floor(b.x - R - this.x0)); i < Math.min(w, b.x + R - this.x0); i++) { const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5; this.shut[j * w + i] = houses.by(x, z).some((o) => outOf(o, x, z, ROOM)) ? 1 : 0; }
    this.fields.clear();
  }
  covers(x, z) { return x >= this.x0 && z >= this.z0 && x < this.x0 + this.w && z < this.z0 + this.h; }
  cell(x, z) { const i = Math.min(this.w - 1, Math.max(0, Math.floor(x - this.x0))), j = Math.min(this.h - 1, Math.max(0, Math.floor(z - this.z0))); return j * this.w + i; }
  /** Can one walk straight from one place to the other? */
  clear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 0.5), shut = this.shut, in0 = this.covers(ax, az) && shut[this.cell(ax, az)] ? 2 : 0, in1 = this.covers(bx, bz) && shut[this.cell(bx, bz)] ? 2 : 0; // (he may be standing against a wall himself, and so may the other)
    for (let k = 1; k <= n; k++) { const x = ax + (dx * k) / n, z = az + (dz * k) / n; if (this.covers(x, z) && shut[this.cell(x, z)] && k > in0 && n - k >= in1) return false; }
    return true;
  }
  /** The nearest square to this one that is not built on. */
  open(c) {
    if (!this.shut[c]) return c; const { w, h, shut } = this, i = c % w, j = (c - i) / w; let best = -1, bd = 1e9;
    for (let r = 1; r < 12 && best < 0; r++) for (let v = Math.max(0, j - r); v <= Math.min(h - 1, j + r); v++) for (let u = Math.max(0, i - r); u <= Math.min(w - 1, i + r); u++) { const d = (u - i) ** 2 + (v - j) ** 2; if (d < bd && !shut[v * w + u]) { bd = d; best = v * w + u; } }
    return best;
  }
  /** How far it is from every square to the one this place is in, in tenths of a metre; null if there is no time for that just now. */
  field(gx, gz, may) {
    const key = Math.floor((gx - this.x0) / GOAL) * 512 + Math.floor((gz - this.z0) / GOAL); let f = this.fields.get(key);
    if (f) { this.fields.delete(key); this.fields.set(key, f); return f; } // (the one asked for longest ago is the first to be forgotten)
    if (!may) return null;
    const { w, h, shut } = this, d = new Uint16Array(w * h).fill(FAR), c0 = this.open(this.cell((Math.floor((gx - this.x0) / GOAL) + 0.5) * GOAL + this.x0, (Math.floor((gz - this.z0) / GOAL) + 0.5) * GOAL + this.z0));
    if (c0 < 0) return null;
    const ring = Array.from({ length: 16 }, () => []); d[c0] = 0; ring[0].push(c0); this.made++;
    for (let at = 0, idle = 0; idle < 16; at++) {
      const q = ring[at & 15]; if (!q.length) { idle++; continue; } idle = 0;
      for (let k = 0; k < q.length; k++) {
        const c = q[k]; if (d[c] !== at) continue; const i = c % w, j = (c - i) / w;
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
          if ((!u && !v) || i + u < 0 || j + v < 0 || i + u >= w || j + v >= h) continue; const o = c + v * w + u; if (shut[o]) continue;
          if (u && v && (shut[c + u] || shut[c + v * w])) continue; // (nobody cuts through the corner of a house)
          const e = at + (u && v ? 14 : 10); if (e < d[o]) { d[o] = e; ring[e & 15].push(o); }
        }
      }
      q.length = 0;
    }
    f = { d, x: this.x0 + (c0 % w) + 0.5, z: this.z0 + Math.floor(c0 / w) + 0.5 }; this.fields.set(key, f);
    if (this.fields.size > KEEP) this.fields.delete(this.fields.keys().next().value);
    return f;
  }
  /** The next place to make for on the way from (ax, az) to (bx, bz), written into `out`; false if he should simply go straight on. */
  next(ax, az, bx, bz, may, out) {
    if (!this.covers(ax, az) || this.clear(ax, az, bx, bz)) return false;
    if (!this.covers(bx, bz)) { bx = Math.min(this.x0 + this.w - 0.6, Math.max(this.x0 + 0.6, bx)); bz = Math.min(this.z0 + this.h - 0.6, Math.max(this.z0 + 0.6, bz)); }
    const f = this.field(bx, bz, may); if (!f) return null;
    const { w, h } = this, d = f.d; let c = this.open(this.cell(ax, az)); if (c < 0 || d[c] === FAR || d[c] < 15) return false;
    let far = -1;
    for (let n = 0; n < 16; n++) { // down the slope of the distances, as long as he can still see where that has got to
      const i = c % w, j = (c - i) / w; let best = c, bd = d[c];
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (i + u < 0 || j + v < 0 || i + u >= w || j + v >= h) continue; const o = c + v * w + u; if (d[o] < bd && !(u && v && (this.shut[c + u] || this.shut[c + v * w]))) { bd = d[o]; best = o; } }
      if (best === c) break; c = best; const x = this.x0 + (c % w) + 0.5, z = this.z0 + Math.floor(c / w) + 0.5;
      if (n > 1 && !this.clear(ax, az, x, z)) break; far = c; out.x = x; out.z = z;
    }
    return far >= 0;
  }
}
