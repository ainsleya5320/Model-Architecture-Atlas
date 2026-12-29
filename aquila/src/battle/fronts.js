// Where each company goes in. A body of foot told to charge does not run at the middle of the nearest enemy, all of them to one spot: it takes a
// stretch of him that nobody else of ours has taken (his front, or a flank, or his back), goes there in its ranks, round its friends and not
// through them, and spreads along him when it arrives. When he is broken it falls in again before it looks for somebody else. Horse are kept from
// riding through their own foot in the same way. In the open only: at a wall there is no room for any of it.

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const live = (u) => u && u.alive > 0 && !u.routed;

export const FRONT = {
  look: 0.5,                 // seconds between one look round and the next
  gap: 1.1,                  // from the edge of him to our front rank
  near: 11,                  // so close to its place (m), a company lets its men pick their own
  side: 5, back: 9,          // how many metres' walk it thinks a flank or his back is worth avoiding
  taken: 70, shut: 80,       // and a place where friends are already, or where another of the enemy stands
  stay: 12,                  // and how far it would have to be worth to change its mind
  form: [0.8, 4.2],          // seconds spent falling in again after a fight: at least, at most
  chase: 30,                 // nor does it care to run after horse who will not stand (m)
  pace: 0.97, turn: 1.9,     // of a man's best speed; radians a second
  leash: 7.5, sight: 9,      // how far (m) a man goes from his place in the ranks to get at somebody, and how far off he sees him
  crowd: 1.25,               // so many men abreast of ours, for each that can stand round him; the rest wait
  apart: 11,                 // and this far off (m)
  wide: 3.2,                 // how far to either side of his own file a man looks for work, before he thinks twice
};

export class Fronts {
  constructor(battle) { this.b = battle; this.wait = 0; this.on = true; this.shape = new Map(); }

  /** Foot that go in this way: formed, in the open, and told to charge. */
  fit(u) { return this.on && !this.b.rampart && u.order === 'charge' && u.group === 'foot' && !u.bow && !u.mates && !u.beasts && !u.hunting && !u.garrison && !u.routed && u.alive > 4 && !(u.skirmish && !u.caught); }

  /** How far a body of men reaches from its middle, in a given direction. */
  reach(u, x, z) { const s = this.shape.get(u); return s ? 1.73 * Math.sqrt(Math.max(0, s[0] * x * x + 2 * s[1] * x * z + s[2] * z * z)) + 0.4 : 2; }
  measure() {
    this.shape.clear();
    for (const u of this.b.units) {
      if (!u.alive || u.routed) continue; let n = 0, xx = 0, xz = 0, zz = 0;
      for (const a of u.agents) { if (a.dead || a.gone || a.yielded) continue; const dx = a.x - u.cx, dz = a.z - u.cz, d2 = dx * dx + dz * dz; if (d2 > 900) continue; n++; xx += dx * dx; xz += dx * dz; zz += dz * dz; }
      if (n) this.shape.set(u, [xx / n, xz / n, zz / n]);
    }
  }

  step(dt) {
    const b = this.b; if (!this.on || b.rampart || (this.wait -= dt) > 0) return;
    this.wait = FRONT.look; let any = false;
    for (const u of b.units) { if (this.fit(u)) any = true; else u.course = null; if (u.mounted && u.order === 'charge') any = true; }
    if (!any) return;
    this.measure();
    const list = b.units.filter((u) => u.course !== null || this.fit(u)).filter((u) => this.fit(u) && !u.lull);
    // those at grips have the first word, and then whoever is nearest to somebody
    list.sort((p, q) => (q.engaged ? 1 : 0) - (p.engaged ? 1 : 0) || (p.enemyDist ?? 1e9) - (q.enemyDist ?? 1e9) || p.id - q.id);
    for (const u of list) this.plan(u);
    this.share(list);
  }

  /** Whose men this company's men have hold of, mostly. */
  held(u) {
    const by = new Map(); let best = null, most = 2;
    for (const a of u.agents) { const t = a.target; if (a.dead || !t || t.dead || !t.unit || (t.x - a.x) ** 2 + (t.z - a.z) ** 2 > 9) continue; const n = (by.get(t.unit) || 0) + 1; by.set(t.unit, n); if (n > most && live(t.unit) && !t.unit.beasts) { most = n; best = t.unit; } }
    return best;
  }

  plan(u) {
    const b = this.b, was = u.course; let C = was;
    if (C && !live(C.e)) C = null;
    if (u.engaged) {
      const e = this.held(u);
      if (e && C?.e !== e && (!C || Math.hypot(C.x - u.cx, C.z - u.cz) > 9)) { // stopped by somebody on the way: it is with him, then, from where they stand
        const dx = u.cx - e.cx, dz = u.cz - e.cz, d = Math.hypot(dx, dz) || 1; return this.set(u, e, dx / d, dz / d, 'go');
      }
      if (C) return;
    }
    let best = null, bd = 1e9; const mine = this.front(u);
    for (const e of b.units) {
      if (e.team === u.team || !live(e) || (u.prey && live(u.prey) && e !== u.prey)) continue;
      const far = Math.hypot(e.cx - u.cx, e.cz - u.cz); if (far > bd + 30) continue;
      const s = Math.sin(e.facing), c = Math.cos(e.facing);
      // is there room about him for anybody else?
      let there = 0; for (const v of b.units) if (v !== u && v.course && v.course.e === e && !v.course.spare) there += this.front(v);
      const packed = !(u.prey && live(u.prey)) && there > 0 && there + mine * 0.6 > this.about(e) * FRONT.crowd;
      for (let k = 0; k < 4; k++) {
        const nx = [s, c, -s, -c][k], nz = [c, -s, -c, s][k], out = this.reach(e, nx, nz) + FRONT.gap, x = e.cx + nx * out, z = e.cz + nz * out;
        let cost = Math.hypot(x - u.cx, z - u.cz) + (k === 2 ? FRONT.back : k ? FRONT.side : 0) + (e.ring?.on ? FRONT.chase : 0);
        const cos = ((u.cx - e.cx) * nx + (u.cz - e.cz) * nz) / (far || 1); if (cos < 0.5) cost += (0.5 - cos) * (this.reach(e, nz, -nx) + 12);
        const room = 2 * this.reach(e, nz, -nx); let full = 0, shut = packed;
        for (const v of b.units) {
          if (v === u || !live(v) || v.mounted) continue;
          if (v.team !== u.team) { if (v !== e && !v.beasts && this.within(v, x + nx * 2.5, z + nz * 2.5, 2.2)) { cost += FRONT.shut; shut = true; } continue; }
          const w = v.course; if (w && w.spare) continue; if (w && w.e === e) { if (w.nx * nx + w.nz * nz > 0.6) full += this.front(v); } else if (this.within(v, x + nx * 2, z + nz * 2, 1.5)) { cost += FRONT.taken; shut = true; }
        }
        if (full && full + mine * 0.6 > room * 1.15) { cost += FRONT.taken; shut = true; } else if (packed) cost += FRONT.taken;
        if (C && C.e === e) cost -= C.nx * nx + C.nz * nz > 0.7 ? FRONT.stay : FRONT.stay * 0.4;
        if (cost < bd) { bd = cost; best = [e, nx, nz, shut]; }
      }
    }
    if (!best || best[0].ring?.on) { u.course = null; return; } // (after riders like that they go as they can, all strung out, which is just what the riders want: see harry.js)
    if (C && C.e === best[0] && C.nx * best[1] + C.nz * best[2] > 0.7) { if (!u.engaged) C.spare = best[3]; return; }
    // straight in, if it has only been told to; but after a fight the ranks are to be found again first
    this.set(u, best[0], best[1], best[2], was && !C && Math.hypot(best[0].cx - u.cx, best[0].cz - u.cz) > 16 ? 'form' : 'go', best[3]);
  }
  /** How many metres of men can stand round him. */
  about(e) { const s = Math.sin(e.facing), c = Math.cos(e.facing); return 4 * (this.reach(e, c, -s) + this.reach(e, s, c)) + 4 * FRONT.gap; }
  front(u) { return Math.min(u.cols, u.alive) * u.spacing; }
  within(v, x, z, more) { const dx = x - v.cx, dz = z - v.cz, d = Math.hypot(dx, dz); return d < 1e-3 || d < this.reach(v, dx / d, dz / d) + more; }

  set(u, e, nx, nz, phase, spare = false) {
    const old = u.course; u.course = { e, nx, nz, x: e.cx, z: e.cz, at: 0, phase, t: 0, v: 0, far: true, round: null, spare };
    if (phase === 'form' || !old || Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) > 7) this.dress(u, Math.atan2(e.cx - u.cx, e.cz - u.cz));
  }
  /** Two companies on one side of him stand side by side there. */
  share(list) {
    const done = new Set();
    for (const u of list) {
      const C = u.course; if (!C || C.spare || done.has(u)) continue;
      const on = list.filter((v) => v.course && !v.course.spare && v.course.e === C.e && v.course.nx * C.nx + v.course.nz * C.nz > 0.6); for (const v of on) done.add(v);
      if (on.length < 2) { C.at = 0; continue; }
      const px = C.nz, pz = -C.nx, along = (v) => (v.cx - C.e.cx) * px + (v.cz - C.e.cz) * pz; on.sort((p, q) => along(p) - along(q));
      let w = -on.reduce((s, v) => s + this.front(v) + 1, 0) / 2; for (const v of on) { const f = this.front(v) + 1; v.course.at = w + f / 2; v.course.px = px; v.course.pz = pz; w += f; }
    }
  }

  /** Fall in where they are, facing that way: whoever is in front goes to the front rank, and nobody crosses in front of anybody. */
  dress(u, facing) {
    const s = Math.sin(facing), c = Math.cos(facing), on = u.agents.filter((a) => !a.dead && !a.gone && !a.yielded && !a.mad), along = (a) => a.x * s + a.z * c, across = (a) => a.x * c - a.z * s;
    u.facing = facing; u.anchor.x = u.cx; u.anchor.z = u.cz; this.b.frontToCentre(u);
    on.sort((p, q) => along(q) - along(p) - (p.bearer ? 3 : 0) + (q.bearer ? 3 : 0));
    for (let r = 0; r < on.length; r += u.cols) on.slice(r, r + u.cols).sort((p, q) => across(p) - across(q)).forEach((a, i) => { a.slot = r + i; });
    if (u.bearer && !u.bearer.dead && on.length > u.cols) { const want = Math.min(on.length - 1, u.cols + Math.floor(Math.min(u.cols, on.length - u.cols) / 2)), o = on.find((a) => a.slot === want); if (o && o !== u.bearer) { o.slot = u.bearer.slot; u.bearer.slot = want; } }
    u.tidy = 2;
  }

  /** The company's front, this step. */
  move(u, dt) {
    const C = u.course, e = C.e, st = u.agents[0].st, out = this.reach(e, C.nx, C.nz) + FRONT.gap; C.t += dt;
    C.x = e.cx + C.nx * out + (C.px || 0) * C.at; C.z = e.cz + C.nz * out + (C.pz || 0) * C.at;
    let tx = C.x, tz = C.z; const ax = u.anchor.x, az = u.anchor.z, d = Math.hypot(tx - ax, tz - az), close = Math.hypot(e.cx - u.cx, e.cz - u.cz);
    if (C.phase === 'form') { // falling in
      C.v = 0; C.far = close > 20;
      let n = 0, near = 0; const s = {}; for (const a of u.agents) { if (a.dead || a.gone) continue; n++; this.b.slotPos(u, a.slot, s); if ((a.x - s.x) ** 2 + (a.z - s.z) ** 2 < 5) near++; }
      if (close < 20 || C.t > FRONT.form[1] || (C.t > FRONT.form[0] && near > n * 0.75)) { C.phase = 'go'; C.t = 0; } else return;
    }
    if (C.spare && !u.engaged) return this.standBy(u, C, dt);
    // round the corner of him first, if his flank or his back is what they are after
    const cos = ((ax - e.cx) * C.nx + (az - e.cz) * C.nz) / (Math.hypot(ax - e.cx, az - e.cz) || 1); let via = false;
    if (d > 9 && cos < 0.55) {
      const px = C.nz, pz = -C.nx, k = (ax - e.cx) * px + (az - e.cz) * pz >= 0 ? 1 : -1, w = this.reach(e, px, pz) + 9; via = true;
      if (cos < -0.2) { tx = e.cx + px * k * w; tz = e.cz + pz * k * w; } else { tx += C.nx * 8; tz += C.nz * 8; }
    }
    if (d > 8) { const w = this.round(u, ax, az, tx, tz, e, C); if (w) { tx = w.x; tz = w.z; via = true; } }
    C.far = via || d > FRONT.near;
    const go = Math.hypot(tx - ax, tz - az), want = go > 7 && C.far ? Math.atan2(tx - ax, tz - az) : Math.atan2(-C.nx, -C.nz), off = wrap(want - u.facing);
    if (Math.abs(off) > 1.5 && C.far && !u.engaged && C.t > 1) { C.t = 0; this.dress(u, want); } else u.facing += clamp(off, -FRONT.turn * dt, FRONT.turn * dt);
    // the front waits for the rest, so that they arrive as a body
    const depth = (Math.ceil(u.alive / u.cols) - 1) * u.rankSpacing * 0.5, lag = Math.hypot(u.cx + Math.sin(u.facing) * depth - u.anchor.x, u.cz + Math.cos(u.facing) * depth - u.anchor.z);
    C.v = u.engaged ? 1.3 : st.speed * FRONT.pace * (lag > 7 ? 0.35 : lag > 4 ? 0.75 : 1);
    this.b.moveAnchor(u, tx, tz, C.v, dt);
  }

  /** No room for them: they stand to, in their ranks and clear of the rest, near enough to go in when there is. */
  standBy(u, C, dt) {
    const e = C.e, ux = u.cx - e.cx, uz = u.cz - e.cz, d = Math.hypot(ux, uz) || 1, nx = ux / d, nz = uz / d, off = this.reach(e, nx, nz) + FRONT.apart; C.far = true; C.v = 2.6; let x = u.anchor.x, z = u.anchor.z;
    if (d > off + 7 || d < off - 4) { x = e.cx + nx * off; z = e.cz + nz * off; }
    for (const v of this.b.units) if (v !== u && v.team === u.team && live(v) && !v.mates && !v.mounted && this.within(v, x, z, 2.5)) { const px = x - v.cx, pz = z - v.cz, k = nz * px - nx * pz >= 0 ? 1 : -1; x += nz * k * 5 + nx * 4; z += -nx * k * 5 + nz * 4; break; }
    u.facing += clamp(wrap(Math.atan2(-nx, -nz) - u.facing), -FRONT.turn * dt, FRONT.turn * dt); this.b.moveAnchor(u, x, z, C.v, dt);
  }

  /** The first body standing across the way from one place to another, and a point beside it to make for instead. foes: go round them as well (all but `mark`). */
  round(u, x, z, tx, tz, mark, memo, foes = true, room = 2) {
    const L = Math.hypot(tx - x, tz - z); if (L < 4) return null; const ux = (tx - x) / L, uz = (tz - z) / L, mine = this.front(u) * 0.36; let hit = null, at = 1e9, off = 0, wide = 0;
    for (const v of this.b.units) {
      if (v === u || v === mark || !live(v) || v.mates || (v.team === u.team ? v.mounted : !foes || v.mounted)) continue;
      const rx = v.cx - x, rz = v.cz - z, on = rx * ux + rz * uz, side = rx * uz - rz * ux, deep = this.reach(v, ux, uz); if (on < Math.max(3, deep * 0.6) || on > L + deep * 0.5) continue;
      const w = this.reach(v, uz, -ux) + mine; if (Math.abs(side) < w && on < at) { at = on; hit = v; off = side; wide = w; }
    }
    if (!hit) { if (memo) memo.round = null; return null; }
    let k = off >= 0 ? -1 : 1; if (memo) { if (memo.round?.v === hit) k = memo.round.k; else memo.round = { v: hit, k }; } // (having made up its mind which way, it keeps to it)
    const w = wide + room; return { x: hit.cx + uz * k * w, z: hit.cz - ux * k * w };
  }
  /** Would horse riding from here to there go through their own foot? */
  barred(u, x, z, tx, tz, short = 0) {
    const L = Math.hypot(tx - x, tz - z) - short; if (L < 3) return false; const ux = (tx - x) / (L + short), uz = (tz - z) / (L + short);
    return this.b.units.some((v) => { if (v === u || v.team !== u.team || v.mounted || v.mates || !live(v)) return false; const rx = v.cx - x, rz = v.cz - z, on = rx * ux + rz * uz; return on > 2 && on < L + this.reach(v, ux, uz) * 0.4 && Math.abs(rx * uz - rz * ux) < this.reach(v, uz, -ux) + 1.5; });
  }
}
