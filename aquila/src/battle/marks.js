// What a battle leaves behind it: ground churned up by feet and hooves, stains where men went down, and dirt and
// blood on the men themselves. Only for show; the rules know nothing of it, and it draws on no random numbers of theirs.
import { settings, change, onSettings } from '../settings.js';
import { MARKS } from '../world/world.js';

const N = MARKS.size, SPAN = MARKS.span, TICK = 0.2;
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export class Marks {
  constructor() {
    this.churn = new Float32Array(N * N); this.stain = new Float32Array(N * N);
    this.gore = settings.blood; this.clear(0);
    onSettings((s) => { this.gore = s.blood; this.dirty = true; });
  }
  clear(men) {
    this.churn.fill(0); this.stain.fill(0); MARKS.data.fill(0); MARKS.texture.needsUpdate = true;
    this.dirt = new Float32Array(men).map((_, i) => 0.1 + 0.22 * hash(i)); this.blood = new Float32Array(men);
    this.pools = []; this.t = 0; this.dirty = false; this.sent = 0;
  }
  /** Before a storm: the ground under the walls has been fought over for weeks already, most of all before the gate and where ladders have gone up. */
  besieged(town) {
    const R = town.rampart, Z = (d) => town.front + town.side * d; if (!R) return;
    for (let x = -62, n = 0; x < 62; x += 1.7, n++) this.splat(this.churn, x + hash(n) * 2, Z(R.d0 - 0.6 - 3.2 * hash(n + 0.5)), 1.6 + 1.8 * hash(n * 3), 0.2 + 0.3 * hash(n * 7), 0.6);
    for (const l of R.lanes) for (let k = 0; k < 7; k++) this.splat(this.churn, l.x + 3 * (hash(l.x + k) - 0.5), Z(R.d0 - 1.4 - k * 1.3), 1.9, 0.3 + 0.2 * hash(k + l.x * 3), 0.75);
    for (let k = 0; k < 16; k++) this.splat(this.churn, 6 * (hash(k * 5) - 0.5), Z(R.d0 - 1 - k * 1.2), 2.2, 0.35, 0.8);
  }
  toggle() { change({ blood: !settings.blood }); return this.gore; }
  bloodOn(id) { return this.gore ? this.blood[id] : 0; }

  /** Adds to a map in a soft disc about a point on the field. */
  splat(map, x, z, r, amount, most = 1) {
    const k = N / SPAN, u = (x / SPAN + 0.5) * N - 0.5, v = (z / SPAN + 0.5) * N - 0.5, R = r * k;
    for (let j = Math.max(1, Math.ceil(v - R)); j <= Math.min(N - 2, v + R); j++) for (let i = Math.max(1, Math.ceil(u - R)); i <= Math.min(N - 2, u + R); i++) {
      const d = Math.hypot(i - u, j - v) / R; if (d >= 1) continue;
      const o = j * N + i; if (map[o] < most) map[o] = Math.min(most, map[o] + amount * (1 - d * d));
    }
    this.dirty = true;
  }

  event(e, ground) {
    const { a, b } = e;
    if (e.type === 'wound' && b) {
      const part = Math.min(1, (e.dmg || 10) / (b.maxHp || 100));
      this.blood[b.id] = Math.min(1, this.blood[b.id] + part * 0.75);
      if (a && !e.missile && !a.mounted) this.blood[a.id] = Math.min(0.8, this.blood[a.id] + 0.05);
      if (!ground(b) || (b.beast && hash(b.id + this.t * 7) > 0.35)) return;
      this.splat(this.stain, b.x + (hash(b.id + this.t) - 0.5) * 0.8, b.z + (hash(b.id * 3 + this.t) - 0.5) * 0.8, 0.8, part * 0.5, 0.5);
    } else if (e.type === 'death' && b) {
      this.blood[b.id] = Math.max(this.blood[b.id], e.cause === 'impact' ? 0.3 : 0.7); this.dirt[b.id] = Math.min(1, this.dirt[b.id] + 0.3);
      if (a && !a.mounted && e.cause === 'blade') this.blood[a.id] = Math.min(0.8, this.blood[a.id] + 0.12);
      if (ground(b)) this.pools.push({ x: b.x, z: b.z, t: 0, r: b.beast ? 2.3 : (e.cause === 'impact' ? 0.55 : 0.8) + 0.5 * hash(b.id + 5) });
    }
  }

  /** Moves everything on by `dt` seconds of battle. */
  update(battle, dt, ground) {
    this.t += dt; if (this.t < TICK) return;
    const T = this.t; this.t = 0;
    const tread = (x, z, v, w, r) => this.splat(this.churn, x, z, r, w * T * v, 0.95);
    for (const a of battle.agents) {
      if (a.dead || a.gone) continue;
      const v = Math.abs(a.speed || 0), busy = a.state !== 'idle';
      if (v < 0.25 && !busy) continue;
      this.dirt[a.id] = Math.min(0.9, this.dirt[a.id] + T * (busy ? 0.006 : 0.0015 * v));
      // feet that stand and shove dig deeper than feet that pass
      if (ground(a)) { if (a.beast) tread(a.x, a.z, Math.max(v, 1), 0.05, 1.5); else if (a.mounted) tread(a.x, a.z, v, 0.022, 1.0); else tread(a.x, a.z, Math.min(v, 2.5) + (busy ? 3.5 : 0), 0.0085, 0.85); }
    }
    // the wheels of an engine cut deep
    const w = battle.rampart; if (w) for (const E of w.engines) if (E.v > 0.05) for (const s of [-1, 1]) for (const e of [-0.8, 0.8]) this.splat(this.churn, E.x + s * E.hw, battle.town.front + battle.town.side * (E.d + e * E.hl), 0.75, 0.9 * T * E.v, 0.95);
    for (const p of this.pools) if (p.t < 14) { p.t += T; this.splat(this.stain, p.x, p.z, p.r * Math.min(1, 0.45 + p.t / 16), 0.09 * T, 0.95); }
    this.pools = this.pools.filter((p) => p.t < 14);
  }

  /** Hands the maps to the ground and grass, at most twice a second. */
  send(now) {
    if (!this.dirty || now - this.sent < 0.5) return;
    this.sent = now; this.dirty = false;
    const D = MARKS.data, C = this.churn, S = this.stain, g = this.gore ? 255 : 0;
    for (let i = 0, o = 0; i < C.length; i++, o += 2) { D[o] = C[i] * 255; D[o + 1] = S[i] * g; }
    MARKS.texture.needsUpdate = true;
  }
}
