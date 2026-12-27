// Firelight. Every torch, brazier and burning thing near the camera is laid into one small map of the field seen from above, and every
// surface looks itself up in it (see render/chunks.js): so a hundred torches cost no more to draw by than one, and they light men,
// walls and grass alike, from the side the flame is on. For each place the map holds how much firelight falls there, and where on
// the whole it comes from: the height of it, and how far off it is along x and z.
import * as THREE from 'three';
import { LAMPS, LAMPAT } from '../render/chunks.js';

const N = LAMPS.value.image.width, SPAN = 220, TEXEL = SPAN / N; // the map's size, and how many metres it covers
const FEEL = 0.09; // seconds between one flicker and the next
const OFF = 8; // metres that a distance of 1 in the map stands for

export class Lamps {
  constructor() {
    this.map = LAMPS.value; this.sum = new Float32Array(N * N * 4); this.half = this.map.image.data; this.list = []; this.t = 0;
  }
  /** Begins a frame: whatever burns is then told to `at`. gain: how much firelight counts for (0: broad daylight, nothing is done). */
  begin(gain) { this.gain = gain; this.list.length = 0; }
  /** Something burning. k: how strong (a torch 1, a burning engine 6 or more); r: how far it carries, in metres; key: a number of its own, to flicker by. */
  at(x, y, z, k, r, key = 0) { if (this.gain > 0) this.list.push(x, y, z, k, r, key); }
  /** Lays them all into the map about a place. */
  lay(focus, time, dt) {
    if (!(this.gain > 0) || !this.list.length) { LAMPAT.value[3] = 0; return; }
    this.t -= dt; if (this.t > 0 && LAMPAT.value[3] > 0) return; this.t = FEEL * 0.35;
    const cx = Math.round(focus.x / TEXEL) * TEXEL, cz = Math.round(focus.z / TEXEL) * TEXEL, S = this.sum, L = this.list; S.fill(0);
    for (let i = 0; i < L.length; i += 6) {
      const x = L[i], y = L[i + 1], z = L[i + 2], r = L[i + 4], n = L[i + 5] * 12.9898, k = L[i + 3] * (0.86 + 0.1 * Math.sin(time * 9.1 + n) + 0.08 * Math.sin(time * 17.3 + n * 1.7));
      const u = (x - cx) / TEXEL + N / 2 - 0.5, v = (z - cz) / TEXEL + N / 2 - 0.5, m = r / TEXEL;
      const u0 = Math.max(1, Math.ceil(u - m)), u1 = Math.min(N - 2, Math.floor(u + m)), v0 = Math.max(1, Math.ceil(v - m)), v1 = Math.min(N - 2, Math.floor(v + m));
      for (let b = v0; b <= v1; b++) for (let a = u0; a <= u1; a++) {
        const dx = (u - a) * TEXEL, dz = (v - b) * TEXEL, d2 = dx * dx + dz * dz, w = 1 - d2 / (r * r); if (w <= 0) continue;
        const I = (k * w * w) / (1 + d2 * 0.16), o = (b * N + a) * 4; S[o] += I; S[o + 1] += I * y; S[o + 2] += (I * dx) / OFF; S[o + 3] += (I * dz) / OFF;
      }
    }
    const H = this.half, half = THREE.DataUtils.toHalfFloat; for (let i = 0; i < S.length; i++) H[i] = S[i] === 0 ? 0 : half(S[i]);
    this.map.needsUpdate = true; LAMPAT.value[0] = cx; LAMPAT.value[1] = cz; LAMPAT.value[2] = 1 / SPAN; LAMPAT.value[3] = this.gain;
  }
  off() { LAMPAT.value[3] = 0; }
}
