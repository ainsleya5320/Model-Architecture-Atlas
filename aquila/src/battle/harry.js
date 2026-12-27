// Horse that fights at a distance. They ride round in a ring, one behind another, a cast (or a bowshot) short of the enemy; each looses
// as he comes past, on his left hand, and is away again before he can be reached. The ring moves with the enemy: it gives ground as he
// comes on, works round towards his flank, and breaks altogether when horse are sent at it. When there is nothing left to throw they
// are ordinary light cavalry. A unit doing this has u.ring = { on, tg, dir, x, z, r, turn, fly }.
const TAU = Math.PI * 2, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

/** gap: metres of ring to a horseman. cast, shot: how near its near side comes to the enemy's edge. pace: how fast they go round.
 *  far: they keep this near side of the field's edge. fly: how long they run when horse come at them, and how near is too near. */
export const RING = { gap: 3.5, least: 7, cast: 12.5, shot: 24, pace: 6.6, seek: 85, far: 112, fly: 3.6, close: 30, grip: 2.2 };

const live = (e) => e && !e.routed && e.alive > 0;
export const shafts = (u) => u.agents.reduce((n, a) => n + (a.dead || a.gone ? 0 : a.ammo + a.arrows), 0);

/** How far a body of men reaches from its middle in the direction `bearing`. */
function reach(e, bearing) { const f = bearing - e.facing, w = (Math.min(e.cols, e.alive) * e.spacing) / 2, d = (Math.ceil(e.alive / e.cols) * e.rankSpacing) / 2; return Math.hypot(Math.sin(f) * w, Math.cos(f) * d); }

/** Whom to ride at: whoever is near, foot rather than horse, and nobody who is at grips with our own men (they would be hit too). */
function mark(b, u) {
  if (live(u.prey)) return u.prey;
  let best = null, bd = 1e9;
  for (const e of b.units) {
    if (e.team === u.team || !live(e)) continue;
    let d = Math.hypot(e.cx - u.cx, e.cz - u.cz) + (e.mounted ? 30 : 0) + (e.bow ? 12 : 0) - (e === u.ring?.tg ? 14 : 0);
    if (e.engaged) { let mixed = false; b.near(e.cx, e.cz, 9, (o) => { if (o.team === u.team && !o.mounted) mixed = true; }); if (mixed) d += 90; }
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/** Moves a unit's ring on. False when it has nothing to throw, or no business throwing it: then they are to be led like anyone else. */
export function harry(b, u, dt) {
  if (u.dry || b.rampart || u.kept) return false;
  const left = shafts(u), R = u.ring || (u.ring = { on: false, tg: null, dir: 0, x: u.cx, z: u.cz, r: RING.least, turn: 0, fly: 0, grip: 0 });
  if (left < u.alive * 0.35) { u.dry = true; if (u.led || u.team !== 0 || (u.escort && b.melee)) u.order = b.melee ? 'charge' : 'hold'; else {
      // away out of reach, and there they wait to be told what to do next
      const e = b.nearestEnemyUnit(u), d = e ? Math.hypot(u.cx - e.cx, u.cz - e.cz) || 1 : 1, k = e && d < 60 ? (60 - d) / d : 0, at = (v) => clamp(v, -110, 110);
      b.send([{ u, x: at(u.cx + (e ? (u.cx - e.cx) * k : 0)), z: at(u.cz + (e ? (u.cz - e.cz) * k : 0)), facing: e ? Math.atan2(e.cx - u.cx, e.cz - u.cz) : u.facing, cols: u.cols }], true, true);
      b.events.push({ type: 'spent', unit: u });
    }
    return false;
  }
  const tg = mark(b, u); if (!tg) return false;
  if (tg.bow && u.agents[0].ammo !== undefined && !u.agents[0].st.shoots && Math.hypot(tg.cx - u.cx, tg.cz - u.cz) < 60) { u.prey = tg; u.order = 'charge'; u.cav = null; return false; } // (bowmen have no shields and the longer reach: there is nothing to be gained by standing off)
  if (tg !== R.tg) { R.tg = tg; R.dir = Math.atan2(u.cx - tg.cx, u.cz - tg.cz); }
  if (!R.met && Math.hypot(tg.cx - u.cx, tg.cz - u.cz) > RING.seek) return false; // (too far off yet: they come on with everybody else)
  if (!R.met) { R.met = true; R.x = u.cx; R.z = u.cz; b.events.push({ type: 'harry', unit: u, team: u.team, target: tg }); }
  R.on = true; R.r = Math.max(RING.least, (u.alive * RING.gap) / TAU); R.turn = wrap(R.turn - (RING.pace / R.r) * dt); // (left hand to the enemy)

  // horse coming at them, or somebody among them: they break, and gather again further off
  let by = null; for (const e of b.units) if (e.team !== u.team && live(e) && e.mounted && !e.ring?.on && Math.hypot(e.cx - u.cx, e.cz - u.cz) < RING.close + (e.cav?.target === u ? 12 : 0)) by = e;
  R.grip = u.engaged ? R.grip + dt : Math.max(0, R.grip - dt);
  if ((by || R.grip > RING.grip) && R.fly <= 0) { R.fly = RING.fly; R.grip = 0; }
  if (by && u.agents[0].st.shoots) R.tg = by; // (what is behind them is what they shoot at)
  const from = by || tg, edge = Math.max(Math.abs(u.cx), Math.abs(u.cz)) > RING.far + 6;
  if (R.fly > 0) {
    R.fly -= dt; if (by && R.fly < 0.5) R.fly = 0.5;
    if (by && edge) { u.order = 'charge'; u.prey = by; R.on = false; u.cav = null; return false; } // (nowhere left to run: they turn and fight)
    const d = Math.hypot(u.cx - from.cx, u.cz - from.cz) || 1; let ax = (u.cx - from.cx) / d, az = (u.cz - from.cz) / d;
    if (Math.max(Math.abs(u.cx), Math.abs(u.cz)) > RING.far - 22) { const h = Math.hypot(u.cx, u.cz) || 1, s = Math.sign(ax * u.cz - az * u.cx) || 1; ax = ax * 0.3 + (s * u.cz) / h - (u.cx / h) * 0.35; az = az * 0.3 - (s * u.cx) / h - (u.cz / h) * 0.35; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; } // along the edge, not over it
    R.x = u.cx + ax * 26; R.z = u.cz + az * 26; R.dir = Math.atan2(R.x - tg.cx, R.z - tg.cz);
  } else {
    // where the ring ought to be: off the enemy's edge, a little further round towards his flank all the time
    const off = wrap(R.dir - tg.facing), gap = (u.agents[0].st.shoots ? RING.shot : RING.cast) + R.r;
    let go = Math.abs(off) < 2.2 ? 0.05 * (Math.sign(off) || 1) : 0, x, z;
    const at = (dir) => { const k = reach(tg, dir) + gap; x = tg.cx + Math.sin(dir) * k; z = tg.cz + Math.cos(dir) * k; }; at(R.dir);
    if (Math.max(Math.abs(x), Math.abs(z)) > RING.far) go = 0.6 * Math.sign(wrap(Math.atan2(-tg.cx, -tg.cz) - R.dir) || 1);
    else for (const f of b.units) if (f.team === u.team && f !== u && !f.mounted && live(f) && Math.hypot(f.cx - x, f.cz - z) < R.r + 7) { go = -0.35 * Math.sign(wrap(Math.atan2(f.cx - tg.cx, f.cz - tg.cz) - R.dir) || 1); break; } // (not through our own foot)
    R.dir = wrap(R.dir + go * dt); at(R.dir);
    const dx = x - R.x, dz = z - R.z, d = Math.hypot(dx, dz), k = d > 1e-3 ? Math.min(1, ((d > 22 ? 9 : 6.2) * dt) / d) : 0; R.x += dx * k; R.z += dz * k;
  }
  u.anchor.x = R.x; u.anchor.z = R.z; u.facing = wrap(R.dir + Math.PI);
  return true;
}

/** Where one of them is to ride, and whether he is where he can loose. Returns { x, z, pace, loose }. */
export function place(a, u, out) {
  const R = u.ring, n = Math.max(1, u.alive), mine = Math.atan2(a.x - R.x, a.z - R.z), d = Math.hypot(a.x - R.x, a.z - R.z);
  if (R.fly > 0) { const s = (a.slot % 4) - 1.5; out.x = R.x + Math.cos(R.dir) * s * 4; out.z = R.z - Math.sin(R.dir) * s * 4; out.pace = a.st.speed; out.loose = a.st.shoots && a.speed > 6 && Math.abs(wrap(Math.atan2(R.tg.cx - a.x, R.tg.cz - a.z) - a.yaw)) > 2; return out; } // (and shoot over the horse's tail as they go)
  // he keeps his place in the ring by going faster or slower: he always rides for a point a little further round than he is
  const his = wrap(R.turn + (a.slot * TAU) / n), late = wrap(mine - his), lead = d > R.r * 2.2 ? 0 : 5 / R.r, to = d > R.r * 2.2 ? his : mine - lead;
  out.x = R.x + Math.sin(to) * R.r; out.z = R.z + Math.cos(to) * R.r;
  out.pace = d > R.r * 2.2 ? a.st.speed : clamp(RING.pace + late * 2.4, 4.6, a.st.speed);
  const before = wrap(mine - (R.dir + Math.PI)); // how much of the ring he has to go before he is at his nearest to them
  out.loose = d < R.r + 5 && (a.st.shoots ? before < 1.15 && before > -0.75 : before < 0.95 && before > 0.1);
  return out;
}
