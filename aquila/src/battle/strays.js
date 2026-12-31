// Horses that have lost their riders. A trooper who is cut down does not always take his horse with him: more often than
// not it bolts, finds a way out of the press, gallops till it has got over its fright, and ends up standing about at the
// edge of things with any others it has met, until the fighting comes too near again.
// They are only to look at. Nothing in the rules knows that they are there, so a battle goes the same with them or without.

export const STRAY = {
  spared: 0.62, // how many outlive their riders
  bolt: 8.4, fright: [5, 11], // metres a second at first, and for how many seconds
  sees: 6.5, shies: 9, // how far ahead it looks for a way through, and how near a man may come to it once it is quiet
  herd: 45, near: 4, // how far off it will go to another loose horse, and how close it stops
  edge: 150, // off the field, as far as anybody can see
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const frac = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // (its own dice, so as not to disturb the battle's)

export class Strays {
  constructor(kick = 1) { this.kick = kick; this.of = new Map(); this.list = []; this.mid = { x: 0, z: 0, t: 0 }; }
  clear() { this.of.clear(); this.list.length = 0; this.mid.t = 0; }
  /** The horse this man was riding, if it has got away from under him. */
  get(a) { return this.of.get(a.id); }

  /** A man has been killed. Has he left a horse running? */
  heed(battle, a) {
    if (!a.mounted || a.beast || a.isPlayer || a.chief || battle.town || battle.rampart || this.of.has(a.id) || frac(a.id * 3.7 + a.seed) > STRAY.spared) return null;
    const pace = Math.min(9, Math.hypot(a.sx || 0, a.sz || 0) / 0.55), h = { id: a.id, x: a.x, y: a.y, z: a.z, yaw: a.yaw, speed: pace, hAnim: a.hLast || 'hTrot', hT: a.hLastT || 0, hPrev: 'hIdle', hPrevT: 0, hBlend: 0, hFlinch: 0,
      t: 0, fright: STRAY.fright[0] + frac(a.id * 1.3) * (STRAY.fright[1] - STRAY.fright[0]), think: 0, want: a.yaw, pace: STRAY.bolt, seed: a.seed, gone: false, kick: pace < 4 && frac(a.id * 9.1) < 0.55 ? this.kick * 0.92 : 0 };
    this.of.set(a.id, h); this.list.push(h); return h;
  }

  step(battle, dt) {
    if (!this.list.length || dt <= 0) return;
    const m = this.mid; if ((m.t -= dt) <= 0) { m.t = 1; let n = 0, x = 0, z = 0; for (const u of battle.units) if (u.alive > 0 && !u.routed) { n++; x += u.cx; z += u.cz; } if (n) { m.x = x / n; m.z = z / n; } }
    for (const h of this.list) {
      if (h.gone) continue;
      h.t += dt; h.fright -= dt; if ((h.think -= dt) <= 0) { h.think = 0.22 + frac(h.id + Math.floor(h.t * 4)) * 0.12; this.choose(battle, h); }
      const off = wrap(h.want - h.yaw), turn = (h.speed > 6 ? 1.7 : h.speed > 2.5 ? 2.2 : 1.6) * dt; h.yaw = wrap(h.yaw + (h.speed > 0.3 || h.pace > 0 ? clamp(off, -turn, turn) : 0));
      const go = Math.abs(off) > 1.1 ? Math.min(h.pace, 4.5) : h.pace, acc = (go > h.speed ? 5 : 3.2) * dt; h.speed = Math.max(0, h.speed + clamp(go - h.speed, -acc, acc));
      if (h.kick > 0) { h.kick -= dt; h.speed = 0; this.hold(h, 'hRear', dt, 0.12); continue; }
      h.x += Math.sin(h.yaw) * h.speed * dt; h.z += Math.cos(h.yaw) * h.speed * dt; h.y = battle.heightAt(h.x, h.z);
      if (Math.abs(h.x) > STRAY.edge || Math.abs(h.z) > STRAY.edge) h.gone = true;
      if (h.speed < 0.2 && h.fright < -3) this.hold(h, frac(h.id * 7.3 + Math.floor(h.t / 11 + h.seed)) < 0.7 ? 'hGraze' : 'hIdle', dt, 0.7); else battle.gait(h, dt);
    }
  }

  /** Standing at something for a while: grazing, looking about, or kicking out behind. */
  hold(h, what, dt, over) {
    if (h.hAnim !== what) { h.hPrev = h.hAnim; h.hPrevT = h.hT; h.hBlend = 1; h.hAnim = what; h.hT = what === 'hRear' ? 0 : h.seed * 3; }
    h.hT += dt; if (h.hBlend > 0) h.hBlend = Math.max(0, h.hBlend - dt / over);
  }

  /** Which way, and how fast. */
  choose(battle, h) {
    const s0 = Math.sin(h.yaw), c0 = Math.cos(h.yaw); let near = 1e9, nx = 0, nz = 0;
    battle.near(h.x, h.z, STRAY.shies, (o) => { const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < near) { near = d; nx = o.x; nz = o.z; } });
    if (near < STRAY.shies && h.fright < 1.5) h.fright = near < 5 ? 3 : 1.5; // (here they come again)
    if (h.fright > 0) {
      h.pace = h.t < 12 || near < 5 ? STRAY.bolt + frac(h.id * 5.1) * 1.4 - (h.fright < 2 ? 2.6 : 0) : 3.6;
      // out of it, by the clearest road that does not mean turning round
      const ox = h.x - this.mid.x, oz = h.z - this.mid.z, od = Math.hypot(ox, oz) || 1; let best = 1e9, want = h.yaw;
      for (const off of [0, 0.4, -0.4, 0.9, -0.9, 1.6, -1.6, 2.5, -2.5]) {
        const y = h.yaw + off, s = Math.sin(y), c = Math.cos(y); let n = Math.abs(off) * 0.7 - ((s * ox + c * oz) / od) * 0.9;
        battle.near(h.x + s * STRAY.sees * 0.55, h.z + c * STRAY.sees * 0.55, STRAY.sees * 0.5, (o) => { const rx = o.x - h.x, rz = o.z - h.z, on = rx * s + rz * c; if (on > 0.3) n += 1.6 / (1 + Math.abs(rx * c - rz * s)) * (1.4 - on / STRAY.sees); });
        for (const v of this.list) if (v !== h && !v.gone) { const rx = v.x - h.x, rz = v.z - h.z, on = rx * s + rz * c; if (on > 0 && on < 5 && Math.abs(rx * c - rz * s) < 1.3) n += 1.2; }
        const fx = h.x + s * 25, fz = h.z + c * 25; if (h.t > 8 && (Math.abs(fx) > 135 || Math.abs(fz) > 135)) n += 2.5; // (once the worst is over it stays where there is grass and company)
        if (n < best) { best = n; want = y; }
      }
      h.want = wrap(want); return;
    }
    // quiet again: to the nearest of its own kind, and there it stands
    let mate = null, md = STRAY.herd; for (const v of this.list) if (v !== h && !v.gone && v.fright <= 0) { const d = Math.hypot(v.x - h.x, v.z - h.z); if (d < md) { md = d; mate = v; } }
    const beside = this.list.some((v) => v !== h && !v.gone && (v.x - h.x) ** 2 + (v.z - h.z) ** 2 < 2.2 ** 2 && ((v.x - h.x) * s0 + (v.z - h.z) * c0) > -0.5);
    if (mate && md < 2.4) { h.want = Math.atan2(h.x - mate.x, h.z - mate.z); h.pace = h.id > mate.id ? 1.3 : 0; } // (too close: one of them moves over)
    else if (mate && md > STRAY.near + frac(h.id * 2.3) * 3) { h.want = Math.atan2(mate.x - h.x, mate.z - h.z); h.pace = beside ? 0 : md > 18 ? 3.4 : 1.5; }
    else { const graze = frac(h.id + Math.floor(h.t / 7)); h.pace = graze > 0.72 && !beside ? 1.1 : 0; h.want = h.pace ? h.yaw + (graze - 0.86) * 1.5 : h.yaw; }
  }
}
