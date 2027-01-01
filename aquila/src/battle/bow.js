// The player's bow. He has it out in place of sword and shield, on foot or in the saddle: held back, the arrow is drawn and
// his aim settles; let go, it flies to whatever is under his eye. What it does beyond that he has to learn (see TREE in
// campaign/hero.js). Nothing here happens in a battle where he has not been given one (see Battle.armBow).
import { gapAt, stopsAt } from './rampart.js';
import { outOf } from './houses.js';

export const ARCHER = {
  arrows: 24, swap: 0.5,                                  // what he carries; seconds to change weapons
  draw: 0.78, least: 0.4, settle: 0.75, hold: 2.4,        // seconds: to full draw; the least part of it that will send an arrow anywhere; for his aim to settle; before his arm begins to tire
  speed: 50, soft: 0.55, from: 1.52, saddle: 2.38,        // metres a second at full draw, and the part of that at none; the height it leaves from, on foot and mounted
  near: 0.011, wild: 0.034, walk: 1.7, ride: 0.17,        // how far astray (radians) a settled arrow goes, how much more an unsettled one; what walking, and each m/s of the horse, do to that
  harm: 47, head: 2.5, fire: 1.15, range: 125, cost: 4, tire: 18, // what it does; a head; a burning one; how far off he can pick a mark; wind for each shot, and for each second past his strength
  gate: 5, engine: 0.05, off: [-0.75, -2.55],             // a burning arrow in a gate, or in an engine; the quarter to a rider's right he cannot shoot into
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The way up (as a slope) to send something at speed v so that it comes down d away and dy higher. far: it will not reach. */
export function loft(d, dy, v, g) {
  const A = (g * d * d) / (2 * v * v), q = d * d - 4 * A * (A + dy);
  return q < 0 || d < 0.1 ? { slope: 1, far: q < 0 } : { slope: (d - Math.sqrt(q)) / (2 * A), far: false };
}

/**
 * The first thing his eye falls on, looking from (ox, oy, oz) along (dx, dy, dz): an enemy, an engine, a wall, a roof or the ground.
 * past: how much of that line to skip (the camera hangs behind him). Returns { x, y, z, foe, E, gate, d }.
 */
export function sight(b, ox, oy, oz, dx, dy, dz, past = 4) {
  const p = b.player, out = ARCHER.range + past; let stop = out, E = null, gate = false;
  const R = b.rampart; let was = R ? b.depth(oz + dz * past) : 0;
  for (let t = past + 0.5; t < out; t += t < 40 ? 0.5 : 1) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if (R) {
      const d = b.depth(z);
      if ((was - R.face) * (d - R.face) < 0 && y < b.heightAt(x, z) + stopsAt(R, x) && !gapAt(R, x, 0)) { stop = t; gate = Math.abs(x) < R.gate + 0.3; break; }
      was = d;
      E = R.engines.find((e) => !e.done && Math.abs(x - e.x) < e.hw + 0.3 && Math.abs(d - e.d) < e.hl + 0.3 && y < b.heightAt(e.x, z) + (e.kind === 'ram' ? 2.6 : R.H + 1.3)) || null;
      if (E) { stop = t; break; }
    }
    if (b.houses && y < b.heightAt(x, z) + 9 && b.houses.by(x, z).some((h) => y < h.y + h.h && outOf(h, x, z))) { stop = t; break; }
    if (y <= b.surface(x, z)) { stop = t; break; }
  }
  // the man whose body is nearest that line, before it stops
  let foe = null, bd = 1, at = stop, high = 0;
  for (const m of b.agents) {
    if (m.team === p.team || m.dead || m.gone || m.yielded) continue;
    const vx = m.x - ox, vz = m.z - oz, flat = dx * dx + dz * dz || 1e-6, t = (vx * dx + vz * dz) / flat;
    if (t < past || t > stop + 1.2) continue;
    const off = Math.hypot(vx - dx * t, vz - dz * t), y = oy + dy * t - m.y, tall = m.beast ? 4.7 : m.mounted ? 2.7 : 1.9, r = (m.beast ? 1.35 : m.mounted ? 0.95 : 0.42) + t * 0.006;
    const over = Math.max(0, y - tall, -y); if (off > r || over > 0.25 + t * 0.006) continue;
    const s = off / r + over + t * 0.004; if (s < bd) { bd = s; foe = m; at = t; high = clamp(y, 0.35, tall - 0.12); }
  }
  if (foe) return { x: foe.x, y: foe.y + high, z: foe.z, foe, E: null, gate: false, d: Math.hypot(foe.x - p.x, foe.z - p.z), high };
  const x = ox + dx * stop, y = oy + dy * stop, z = oz + dz * stop; return { x, y, z, foe: null, E, gate, d: Math.hypot(x - p.x, z - p.z) };
}

export class Bow {
  constructor(battle, p) { this.b = battle; this.p = p; this.left = ARCHER.arrows + p.worth.arrows; this.most = this.left; this.pitch = p.worth.pitch; this.lit = false; this.swapT = 0; this.eased = false; this.steady = 1; this.power = 0; this.shots = this.hits = 0; p.bow = false; }
  say(what, more) { this.b.events.push({ type: 'bow', what, a: this.p, ...more }); }
  get drawing() { return this.p.bow && this.p.state === 'chamber' && this.p.kind === 'shoot'; }

  /** Takes the bow in place of whatever he has in hand, or puts it back. */
  swap() {
    const p = this.p; if (p.bow) return this.away(true);
    if (p.aloft) this.b.takeGun(p, null); if (p.piece) this.b.throwers.leave(p); // (he lets go of the bolt-thrower for it)
    if (this.swapT > 0 || p.saddling > 0 || p.work || p.climb > 0 || p.rung || p.leap || p.landT > 0 || (p.state !== 'idle' && p.state !== 'guard' && p.state !== 'chamber')) return;
    if (this.b.duel.on) return this.say('duel'); if (!this.left) return this.say('none');
    const L = this.b.lance; this.spear = !!p.lance; if (L) { L.off = false; L.asked = -9; } p.lance = p.couched = false;
    p.bow = true; p.state = 'idle'; p.stateT = 0; this.swapT = ARCHER.swap; this.lit = false; this.eased = this.b.input.block; this.say('out');
  }
  away(told) {
    const p = this.p, L = this.b.lance; if (!p.bow) return;
    p.bow = false; this.lit = false; this.swapT = ARCHER.swap; if (p.kind === 'shoot' && (p.state === 'chamber' || p.state === 'attack')) p.state = 'idle';
    if (L && p.mounted && L.keeps && L.left) p.lance = true; if (told) this.say('away');
  }
  /** Before the player's own turn. */
  step(dt) {
    const p = this.p, I = this.b.input; this.swapT = Math.max(0, this.swapT - dt);
    if (I.bow) { I.bow = false; this.swap(); }
    if (!I.block) this.eased = false;
    if (p.worth.glean && this.left < this.most) this.glean();
    if (!p.bow) return;
    if (p.lance) p.lance = false; // (mounting, he would take it up again)
    if (p.work || p.aloft || p.piece || p.climb > 0 || p.dead) this.away(); else if (this.b.duel.on) { this.away(); this.say('duel'); }
    else if (!this.left && p.state === 'idle') { this.away(); this.say('spent'); }
  }
  /** He picks up what is sticking in the ground as he goes by. */
  glean() {
    const S = this.b.stuck, p = this.p; if (p.mounted || (this.gleanT = (this.gleanT || 0) + 1) % 6) return;
    for (let i = S.length - 1, n = 0; i >= 0 && n < 2 && this.left < this.most; i--) if (S[i].arrow && (S[i].x - p.x) ** 2 + (S[i].z - p.z) ** 2 < 1.9 && Math.abs(S[i].y - p.y) < 1.4) { S.splice(i, 1); this.left++; n++; }
  }
  /** Whether his next arrow is a burning one. */
  light() { if (!this.pitch) return this.say('nofire'); this.lit = !this.lit; this.say(this.lit ? 'lit' : 'unlit'); }

  nock() {
    const p = this.p; if (this.swapT > 0 || !this.left) return; this.b.input.strike = 0;
    p.state = 'chamber'; p.kind = 'shoot'; p.stateT = 0; p.charge = 1; this.steady = 1; this.power = 0; this.at = null;
  }
  /** An arrow on the string: he draws, settles, tires, and lets go when the button is let go. */
  drawn(dt) {
    const p = this.p, b = this.b, I = b.input, w = p.worth, full = ARCHER.draw / w.nock, t = p.stateT, k = Math.min(1, t / full);
    this.power = k; const settled = clamp((t - full) * w.sight / ARCHER.settle, 0, 1), over = Math.max(0, t - full - ARCHER.hold - w.hold);
    this.steady = clamp(1 - 0.9 * settled + over * 0.4, 0.1, 1.2);
    const moving = p.mounted ? 1 + Math.abs(p.speed) * ARCHER.ride * w.saddle * (w.parth && this.behind ? 0.3 : 1) : 1 + (ARCHER.walk - 1) * Math.min(1, p.speed / 1.6) * w.sway;
    this.spread = (ARCHER.near / w.sight + ARCHER.wild * this.steady) * moving * (1 + (b.weather.spread - 1) * 0.6);
    p.animT = k < 1 ? 0.3 + 0.72 * k : 1.02 + Math.min(0.2, (t - full) * 0.1);
    if (over > 0) p.stamina = Math.max(0, p.stamina - ARCHER.tire * dt);
    const side = p.mounted ? wrap(I.aim - p.yaw) : 0; this.side = side; this.behind = p.mounted && Math.abs(side) > 1.9; this.barred = p.mounted && side < ARCHER.off[0] && side > ARCHER.off[1];
    this.at = I.sight || this.guess(); this.v = ARCHER.speed * w.bowFly * (ARCHER.soft + (1 - ARCHER.soft) * k); this.far = loft(this.at.d, this.at.y - p.y - 1.5, this.v, 9.8).far;
    if (I.block) { this.eased = true; p.state = 'idle'; return; } // eased off again
    if (over > 0 && p.stamina < 4) { p.state = 'idle'; return this.say('tired'); }
    if (!I.attack && k >= ARCHER.least) { if (this.barred) { if (t > full + 0.6) p.state = 'idle'; if (!this.toldSide) { this.toldSide = true; this.say('side'); } return; }
      p.state = 'attack'; p.rate = 1; p.struck = p.stopped = false; p.landed = null; p.victim = null; p.stateT = b.T.shoot.hit; }
  }
  /** With nobody at the mouse (a test, or no camera): the nearest man ahead. */
  guess() {
    const b = this.b, p = this.p; let best = null, bs = 1e9;
    for (const m of b.agents) { if (m.team === p.team || m.dead || m.gone || m.yielded) continue; const d = Math.hypot(m.x - p.x, m.z - p.z), off = Math.abs(wrap(Math.atan2(m.x - p.x, m.z - p.z) - b.input.aim)); if (off < 0.25 && d < ARCHER.range && d + off * 80 < bs) { bs = d + off * 80; best = m; } }
    if (best) return { x: best.x, y: best.y + 1.15, z: best.z, foe: best, d: Math.hypot(best.x - p.x, best.z - p.z), high: 1.15 };
    const x = p.x + Math.sin(b.input.aim) * 40, z = p.z + Math.cos(b.input.aim) * 40; return { x, y: b.surface(x, z) + 1, z, foe: null, d: 40 };
  }
  /** It leaves the string. */
  loose() {
    const p = this.p, b = this.b, w = p.worth, at = this.at || this.guess(), lit = this.lit && this.pitch > 0; if (!this.left) return;
    this.left--; this.shots++; if (lit && !--this.pitch) this.lit = false; p.stamina = Math.max(0, p.stamina - ARCHER.cost);
    const x0 = p.x, y0 = p.y + (p.mounted ? ARCHER.saddle : ARCHER.from), z0 = p.z, v = this.v || ARCHER.speed; let tx = at.x, tz = at.z, d = Math.hypot(tx - x0, tz - z0);
    if (at.foe) { const T = d / v; tx += (at.foe.vx || 0) * T * 0.9; tz += (at.foe.vz || 0) * T * 0.9; d = Math.hypot(tx - x0, tz - z0); } // (he allows for a man who is moving, as anybody would)
    const s = this.spread ?? 0.02, stray = () => (b.rand() + b.rand() - 1) * s, yaw = Math.atan2(tx - x0, tz - z0) + stray(), up = Math.atan(loft(d, at.y - y0, v, 9.8).slope) + stray() * 0.7, h = Math.cos(up) * v;
    const run = p.mounted ? Math.max(0, p.speed) / 9.4 : 0;
    b.missiles.push({ mine: true, arrow: true, fire: lit, out: !p.in, x: x0, y: y0, z: z0, vx: Math.sin(yaw) * h, vz: Math.cos(yaw) * h, vy: Math.sin(up) * v, t: 0, T: 99, by: p, team: p.team, pierce: w.pierce, harm: ARCHER.harm * w.bowDmg * (0.35 + 0.65 * this.power) * (1 + w.bowRun * run) * (this.behind && w.parth ? 1 + w.parth : 1), skull: ARCHER.head + w.bowHead });
    b.events.push({ type: 'loose', a: p, fire: lit });
  }
  /** Follows one of his arrows through the air between one step and the next: whoever it passes through has it. */
  fly(m, dt) {
    const b = this.b, sx = m.vx * dt, sz = m.vz * dt, len2 = sx * sx + sz * sz || 1e-9; let hit = null, bk = 2, high = 0;
    b.near(m.x - sx / 2, m.z - sz / 2, b.herd ? 3.2 : 2.2, (a) => {
      if (a.team === m.team || a.dead || a.gone || a.yielded || a.aloft) return;
      const ox = m.x - sx, oz = m.z - sz, k = clamp(((a.x - ox) * sx + (a.z - oz) * sz) / len2, 0, 1), off = a.beast ? b.herd.gap(a, ox + sx * k, oz + sz * k) - 0.36 : Math.hypot(a.x - ox - sx * k, a.z - oz - sz * k), y = m.y - m.vy * dt * (1 - k) - a.y;
      if (a.beast) { // the animal up to its back; its driver, astride its neck; and the tower
        if (k > bk || y < 0.05) return; const px = ox + sx * k - a.x, pz = oz + sz * k - a.z, s = Math.sin(a.yaw), c = Math.cos(a.yaw), on = px * s + pz * c, side = Math.abs(px * c - pz * s);
        if (a.driver && y > 2.95 && y < 4.15 && on > 0.55 && on < 1.65 && side < 0.5) { bk = k; hit = a; high = 9; } else if (off < 0.05 && y < 3.1) { bk = k; hit = a; high = 1; }
        return;
      }
      if (k < bk && off < (a.mounted ? 0.85 : 0.4) && y > 0.05 && y < (a.mounted ? 2.75 : 1.92)) { bk = k; hit = a; high = y; }
    });
    if (!hit) return false;
    m.head = high > (hit.mounted ? 2.35 : 1.55); this.hits++; b.missileHit(m, hit); return true;
  }
  /** One that burns, home in an engine or the leaves of a gate. */
  burns(m, E) { if (m.fire) { if (E) this.b.scorch(E, ARCHER.engine); this.say('burns', { E }); } }
}
