// The camera as a thing with weight, carried by somebody who is there: it lags a little behind what it follows, rolls with the horse and the runner, is
// knocked by blows from the side they come from, and settles again. All of it goes on top of where the player has pointed it.
import { settings } from '../settings.js';

const spring = (s, to, k, d, dt) => { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * k - s.v * d) * h; s.x += s.v * h; } return s.x; };
const zero = () => ({ x: 0, v: 0 });

export class Lens {
  constructor() { this.reset(); }
  reset() { this.at = null; this.kick = { x: zero(), y: zero(), z: zero(), roll: zero(), pitch: zero(), fov: zero() }; this.t = 0; this.off = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0, fov: 0 }; this.step = 0; }
  get much() { return settings.sway === false ? 0.25 : 1; }
  /** A blow. (dx, dz): which way it drives the view, along the ground; k: how hard, about 0 to 1. */
  knock(yaw, dx, dz, k) {
    const d = Math.hypot(dx, dz) || 1, c = Math.cos(yaw), s = Math.sin(yaw), side = (dx * c - dz * s) / d, fore = (dx * s + dz * c) / d; k *= this.much;
    this.kick.x.v += (dx / d) * k * 1.9; this.kick.z.v += (dz / d) * k * 1.9; this.kick.y.v -= k * 0.5; this.kick.roll.v += side * k * 1.1; this.kick.pitch.v += -fore * k * 0.55;
  }
  punch(k) { this.kick.fov.v -= k * 60 * this.much; }
  /**
   * What to add to the camera this frame. p: whoever it follows; shake: 0 to 1, how much the ground is trembling; gallop: how far a horse is through its stride (0 to 1), or null.
   */
  move(p, fx, fy, fz, yaw, shake, stride, dt) {
    const o = this.off, much = this.much, A = this.at; this.t += dt;
    if (!A || Math.hypot(fx - A.x, fz - A.z) > 4 || dt > 0.09) { this.at = { x: fx, y: fy, z: fz }; o.x = o.y = o.z = 0; } else if (dt > 0) {
      // it trails what it follows by about a tenth of a second, and takes the bumps of the ground more slowly still
      const k = 1 - Math.exp(-dt * 11), j = 1 - Math.exp(-dt * 7); A.x += (fx - A.x) * k; A.z += (fz - A.z) * k; A.y += (fy - A.y) * j;
    }
    const B = this.at; o.x = (B.x - fx) * 0.75 * much; o.z = (B.z - fz) * 0.75 * much; o.y = (B.y - fy) * 0.8;
    const K = this.kick; o.x += spring(K.x, 0, 130, 13, dt); o.z += spring(K.z, 0, 130, 13, dt); o.y += spring(K.y, 0, 130, 13, dt); o.roll = spring(K.roll, 0, 110, 12, dt); o.pitch = spring(K.pitch, 0, 110, 12, dt); o.fov = spring(K.fov, 0, 120, 14, dt); o.yaw = 0;
    // feet and hooves come up through it
    const v = Math.abs(p.speed || 0);
    if (stride === null) stride = this.step += (v * dt) / 1.55; // (on foot it is reckoned from the ground he covers)
    if (stride !== undefined && v > 1.2) { const amp = p.mounted ? Math.min(1, (v - 2) / 7) * 0.05 : Math.min(1, (v - 1.2) / 3.4) * 0.022, w = stride * Math.PI * 2 * (p.mounted ? 1 : 2); o.y += Math.sin(w) * amp * much; o.roll += Math.sin(p.mounted ? w : w / 2) * amp * 0.14 * much; o.pitch += Math.cos(w) * amp * 0.12 * much; }
    // it breathes; and it trembles when the ground does, smoothly, and by the square of how hard
    const q = shake * shake * much, T = this.t; o.roll += 0.0016 * Math.sin(T * 0.9) * much; o.yaw += 0.0018 * Math.sin(T * 0.61 + 2) * much; o.pitch += 0.0014 * Math.sin(T * 0.77 + 4) * much;
    if (q > 0.0005) { o.roll += q * 0.03 * (Math.sin(T * 61) + 0.6 * Math.sin(T * 97 + 1)); o.pitch += q * 0.022 * (Math.sin(T * 71 + 2) + 0.6 * Math.sin(T * 109)); o.yaw += q * 0.02 * (Math.sin(T * 67 + 4) + 0.6 * Math.sin(T * 89 + 3)); o.y += q * 0.03 * Math.sin(T * 83 + 1); }
    return o;
  }
}
