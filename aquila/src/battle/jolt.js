// What a blow does to the body it lands on: he is rocked away from it and rights himself, and a dead man goes the way he was struck.
// Only to look at. The rules move nobody by this, and it draws on none of their random numbers.
const STIFF = 105, DAMP = 11.5;

export class Jolts {
  constructor(n) { this.v = new Float32Array(n * 6); this.on = new Set(); this.fall = new Float32Array(n * 3); this.roll = 0; this.pitch = 0; this.twist = 0; this.dx = 0; this.dz = 0; }
  /** He is struck from the direction (dx, dz points the way the blow is going): lean, in radians a second or so. */
  hit(m, dx, dz, k, twist = 0) {
    const d = Math.hypot(dx, dz) || 1, c = Math.cos(m.yaw), s = Math.sin(m.yaw), side = (dx * c - dz * s) / d, fore = (dx * s + dz * c) / d, o = m.id * 6;
    this.v[o + 1] -= side * k * 3.4; this.v[o + 3] += fore * k * 3.4; this.v[o + 5] += twist * k * 4; this.on.add(m.id);
  }
  /** Killed: how far the blow carries him, in metres. */
  fell(m, dx, dz, far) { const d = Math.hypot(dx, dz) || 1, o = m.id * 3; this.fall[o] = (dx / d) * far; this.fall[o + 1] = (dz / d) * far; }
  step(dt) {
    if (dt <= 0) return; const V = this.v, n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
    for (const id of this.on) {
      const o = id * 6; let e = 0;
      for (let k = 0; k < 3; k++) { let x = V[o + k * 2], v = V[o + k * 2 + 1]; for (let i = 0; i < n; i++) { v += (-STIFF * x - DAMP * v) * h; x += v * h; } V[o + k * 2] = Math.max(-0.5, Math.min(0.5, x)); V[o + k * 2 + 1] = v; e += Math.abs(x) + Math.abs(v) * 0.05; }
      if (e < 0.002) { V.fill(0, o, o + 6); this.on.delete(id); }
    }
  }
  /** Reads off how one man is leaning just now: roll, pitch, twist, and where he has been knocked to. */
  read(m) {
    const o = m.id * 6, f = m.id * 3; this.roll = this.v[o]; this.pitch = this.v[o + 2]; this.twist = this.v[o + 4]; this.dx = this.dz = 0;
    if (m.dead) { const k = Math.min(1, m.stateT / 0.6), e = 1 - (1 - k) ** 2.4; this.dx = this.fall[f] * e; this.dz = this.fall[f + 1] * e; const up = Math.max(0, 1 - m.stateT * 2.2); this.roll *= up; this.pitch *= up; }
    return this;
  }
}
