// What the lie of the land does to a fight. Men and horses toil uphill and lose their wind at it, and go a little faster down;
// a man who stands higher than his enemy strikes harder and is harder to get at; bows and javelins carry further from above;
// a charge down a slope hits harder than one up it. Water slows everybody, and spoils a man's footing. Men know good ground when
// they are standing on it. In the open only: at a wall there is quite enough going on.

const STEP = 2, N = 161, HALF = 160;
export const GROUND = {
  up: { foot: 1.7, horse: 2.1 },     // pace lost for each metre up in a metre along
  down: { foot: 0.45, horse: 0.6, most: 0.08 }, // and gained going down
  least: 0.45,                       // the slowest a slope makes anybody
  wade: { foot: 0.7, horse: 0.55 },  // pace lost in water a metre deep
  steep: 0.2,                        // the slope between two men at which the one above has all the good of it
  guard: 0.08, blow: 0.13, tire: 2.5,   // that good: off the other's guard, on to the blow; and what running uphill adds to a man's effort
  slip: 0.22, splash: 0.16,          // what a man knee deep loses of his guard, and of his blow
  shoot: 1.5, far: 15, cast: 0.9, long: 5, // metres of bowshot and of throw for each metre of height, and the most of each
  charge: 1.5,                       // a horse's weight behind it, for each metre down in a metre along
  heart: 1, most: 3, near: 46,     // nerve for each metre a unit stands above the nearest enemy, the most, and how near he must be
};
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Ground {
  /** water: { depth(x, z), level } or null. */
  constructor(battle, water = null) {
    this.b = battle; this.water = water;
    const h = new Float32Array(N * N), s = new Float32Array(N * N), w = (this.w = water ? new Float32Array(N * N) : null);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * STEP - HALF, z = j * STEP - HALF, y = battle.heightAt(x, z); h[j * N + i] = y; if (w) w[j * N + i] = water.depth(x, z); }
    // smoothed a little: it is the slope that matters, not every tussock
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let t = 0, n = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const a = i + p, c = j + q; if (a < 0 || c < 0 || a >= N || c >= N) continue; const k = (p ? 1 : 2) * (q ? 1 : 2); t += h[c * N + a] * k; n += k; } s[j * N + i] = t / n; }
    this.h = s; this.wait = 0;
  }
  sample(f, x, z) {
    const a = clamp((x + HALF) / STEP, 0, N - 1.001), c = clamp((z + HALF) / STEP, 0, N - 1.001), i = a | 0, j = c | 0, u = a - i, v = c - j, o = j * N + i;
    return (f[o] * (1 - u) + f[o + 1] * u) * (1 - v) + (f[o + N] * (1 - u) + f[o + N + 1] * u) * v;
  }
  height(x, z) { return this.sample(this.h, x, z); }
  depth(x, z) { return this.w ? this.sample(this.w, x, z) : 0; }
  /** How steeply the ground rises that way, (ux, uz) being a unit's length. */
  rise(x, z, ux, uz) { return (this.height(x + ux * 2, z + uz * 2) - this.height(x - ux * 2, z - uz * 2)) / 4; }

  /** What is left of a pace of `v` for a man or a horse going that way over this ground. */
  pace(x, z, ux, uz, v, horse) {
    const g = this.rise(x, z, ux, uz), kind = horse ? 'horse' : 'foot', walk = horse ? 2.5 : 1.6;
    if (v > walk) v = walk + (v - walk) * (g > 0 ? Math.max(GROUND.least, 1 - g * GROUND.up[kind]) : 1 + Math.min(GROUND.down.most, -g * GROUND.down[kind]));
    if (g > 0.05) v *= Math.max(0.7, 1 - (g - 0.05) * 0.8); // (a real slope slows even a walk)
    if (this.w) { const d = this.depth(x, z); if (d > 0.05) v *= Math.max(0.4, 1 - d * GROUND.wade[kind]); }
    return v;
  }
  /** How much harder it is on his wind to run as he is running. */
  toil(a) { const v = a.speed || 1, g = this.rise(a.x, a.z, a.vx / v, a.vz / v); return Math.max(0.7, 1 + g * GROUND.tire) + this.depth(a.x, a.z); }
  /** Whether a has the better of the ground against b: 1 well above him, -1 well below, 0 on the level. */
  above(a, b) { const d = Math.max(1.3, Math.hypot(a.x - b.x, a.z - b.z)); return clamp((this.height(a.x, a.z) - this.height(b.x, b.z)) / d / GROUND.steep, -1, 1); }
  /** How much of his footing a man has lost to the water: 0 to 1. */
  wet(a) { return this.w ? clamp(this.depth(a.x, a.z) / 0.6, 0, 1) : 0; }
  /** Metres of range gained (or lost) shooting from one place at another. */
  reach(from, x, z, arrow) { const d = this.height(from.x, from.z) - this.height(x, z); return arrow ? clamp(d * GROUND.shoot, -GROUND.far, GROUND.far) : clamp(d * GROUND.cast, -GROUND.long, GROUND.long); }
  /** What a slope does for a horse going down it (over 1) or up. */
  weight(a) { return clamp(1 - this.rise(a.x, a.z, Math.sin(a.yaw), Math.cos(a.yaw)) * GROUND.charge, 0.6, 1.35); }

  /** Looks at how each unit stands: u.lift, metres above the nearest enemy near enough to matter; u.wading, how many of it are in the water. */
  step(dt) {
    if ((this.wait -= dt) > 0) return; this.wait = 0.5;
    const units = this.b.units.filter((u) => u.alive > 0);
    for (const u of units) u.stood = this.height(u.cx, u.cz);
    for (const u of units) {
      let e = null, bd = GROUND.near; for (const o of units) if (o.team !== u.team && !o.routed) { const d = Math.hypot(o.cx - u.cx, o.cz - u.cz); if (d < bd) { bd = d; e = o; } }
      // measured between the men who will meet, or are meeting: from the front of one to the front of the other
      if (e) { const d = bd || 1, k = Math.min(0.42, 5 / d); u.lift = this.height(u.cx + (e.cx - u.cx) * k, u.cz + (e.cz - u.cz) * k) - this.height(e.cx + (u.cx - e.cx) * k, e.cz + (u.cz - e.cz) * k); u.facingFoe = e; } else { u.lift = 0; u.facingFoe = null; }
      let n = 0; if (this.w) for (const a of u.agents) if (!a.dead && !a.gone && this.depth(a.x, a.z) > 0.12) n++;
      u.wading = n / u.alive;
    }
    this.tell(units);
  }
  /** What a man with eyes in his head would point out to the player, once in a while. */
  tell(units) {
    const b = this.b, once = (id, again, on) => { this.said ||= {}; if (on && b.time > 2 && (this.said[id] === undefined || b.time - this.said[id] > again)) { this.said[id] = b.time; b.events.push({ type: 'ground', id }); } };
    if (b.result) return;
    let near = 0, lift = 0, ours = 0, theirs = 0;
    for (const u of units) {
      if (u.routed || u.mates || u.mounted) continue;
      if (u.team === 0 && u.facingFoe && !u.bow) { near += u.alive; lift += u.lift * u.alive; }
      if (u.wading > 0.35) { if (u.team === 0) ours += u.alive; else if (u.facingFoe) theirs += u.alive; }
    }
    lift = near ? lift / near : 0;
    once('above', 60, lift > 1.1); once('below', 60, lift < -1.1); once('wading', 45, ours > 12 && ours > theirs); once('caught', 45, theirs > 12 && theirs > ours * 1.5);
  }
  heart(u) { return clamp((u.lift || 0) * GROUND.heart, -GROUND.most, GROUND.most) - 4 * (u.wading || 0); }

  /** How good a place this is to stand and be attacked from the direction (fx, fz): how far it looks down on them, and whether they must wade. */
  strength(x, z, fx, fz, half = 20) {
    let s = 0, n = 0;
    for (const o of [-half, -half / 2, 0, half / 2, half]) {
      const px = x + fz * o, pz = z - fx * o, y = this.height(px, pz); let wet = 0;
      if (this.depth(px, pz) > 0.1) s -= 3; // (not with their own feet in it)
      for (let d = 6; d <= 24; d += 3) wet = Math.max(wet, this.depth(px + fx * d, pz + fz * d));
      s += (y - this.height(px + fx * 9, pz + fz * 9)) * 1.1 + (y - this.height(px + fx * 20, pz + fz * 20)) * 0.6 + Math.min(1, wet * 1.6) * 2.2; n++;
    }
    return s / n;
  }
}
