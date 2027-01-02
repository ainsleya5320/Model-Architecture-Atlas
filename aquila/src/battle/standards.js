// The standards. Each company has one, and while it stands the company knows where it is. When the man who carries it is
// killed he drives the spike into the ground as he goes down, and there it leans until somebody comes for it. One of his
// own company will, if they can get at it; so will one of the enemy's. The player can take up either (E). A standard the
// enemy has got hold of weighs on the whole army, and most on the company that lost it, until whoever has it is cut down
// and it is brought home.

export const STANDARD = {
  near: 11, far: 6, wall: 0.3, // how far off a man of the company will go to it, and how far one of the enemy's (and how much of that at a town's wall, where he is wanted)
  slow: [0.5, 1.4], // seconds before anybody has seen what has happened
  reach: 0.95, rider: 1.9, // how near a man on foot must be, and one on a horse, who takes it up in passing
  lift: { own: 0.7, foe: 1.3, rider: 0.25, hero: 0.6, saddle: 0.2 }, // seconds to pull it out of the ground
  calm: 1.7, // he sees first to anyone nearer than this
  lost: 6, // how much harder it hits the company when the enemy has it up (over what its falling did)
  down: 3, gone: 8, host: 1.6, most: 5, // what it costs them in heart while it lies, and while the enemy has it; and all the others for each one gone, up to so much
  prize: 1.5, // heart for every company, for each of the enemy's that they hold (up to most)
  storm: 0.15, // at a town's wall they weigh this much of that: they fall at the foot of the ladders, where nobody can get at them, and men on a wall have other things to think of
  raised: 14, home: 20, // and how much it puts into the company when it goes up again, or is won back
  rear: 13, // metres behind his company he carries it
  hers: 3.4, hero: 2.6, heroUp: 3.6, // how near the player must be to one of the company to give theirs back; how near to take one up, on foot and mounted
};

export class Standards {
  constructor(battle) { this.b = battle; this.list = []; this.held = [0, 0]; this.out = [0, 0]; }

  /** A man has been killed. If he was carrying one, it stands where he fell. */
  drop(a) {
    const b = this.b; let S = a.colours; a.colours = null;
    if (!S) { if (!a.bearer || !a.unit) return null; S = { id: this.list.length, unit: a.unit, team: a.team, first: a, state: 'up', x: 0, y: 0, z: 0, yaw: 0, by: a, t: 0, wait: 0, lift: 0, hand: null, go: [null, null], up: null, mine: false, falls: 0 }; this.list.push(S); }
    const taken = S.state === 'taken'; S.state = 'down'; S.by = null; S.up = a; S.t = 0; S.lift = 0; S.hand = null; S.go[0] = S.go[1] = null; S.falls++; S.mine = false;
    S.wait = STANDARD.slow[0] + b.rand() * (STANDARD.slow[1] - STANDARD.slow[0]);
    S.x = a.x + Math.sin(a.yaw) * 0.55; S.z = a.z + Math.cos(a.yaw) * 0.55; S.yaw = a.yaw + (b.rand() - 0.5) * 1.2; S.y = b.surface(S.x, S.z);
    if (taken) b.events.push({ type: 'dropped', S, a });
    this.sum(); return S;
  }

  /** How badly a bearer's death shakes his company: the first worst, those after him less (and least of all at a wall). */
  blow(a) { const S = this.list.find((s) => s.unit === a.unit); return S && S.falls ? Math.min(0.5, this.weight) : 1; }

  /** What the standards are worth to a company's nerve just now. */
  heart(u) {
    if (!this.list.length) return 0;
    let m = Math.min(STANDARD.most, this.held[u.team] * STANDARD.prize) - Math.min(STANDARD.most, this.out[u.team] * STANDARD.host);
    for (const S of this.list) if (S.unit === u) m -= S.state === 'down' ? STANDARD.down : S.state === 'taken' || S.state === 'away' ? STANDARD.gone : 0;
    return m * this.weight;
  }
  get leash() { return this.b.rampart ? STANDARD.wall : 1; }
  get weight() { return this.b.rampart ? STANDARD.storm : 1; }
  sum() { this.held[0] = this.held[1] = this.out[0] = this.out[1] = 0; for (const S of this.list) if (S.state === 'taken' || S.state === 'away') { this.out[S.team]++; this.held[1 - S.team]++; } }

  /** Whether this man could be sent for it. */
  fit(a, S, far) {
    return !a.dead && !a.gone && !a.routing && !a.yielded && !a.isPlayer && !a.mounted && !a.beast && !a.chief && !a.mate && !a.st.bow && !a.colours && !a.bearer && !(a.climb > 0) && a.ladder == null && a.bear == null && !a.crew && !a.aloft && !a.piece && !a.toGun && a.porter == null && a.ward == null && !a.berth
      && Math.abs(a.y - S.y) < 1.3 && (a.x - S.x) ** 2 + (a.z - S.z) ** 2 < far * far;
  }
  send(S, side) {
    const b = this.b, own = side === S.team; let best = null, bd = 1e9;
    b.near(S.x, S.z, (own ? STANDARD.near : STANDARD.far) * this.leash, (a, d2) => {
      if (a.team !== side || !a.unit || (own && a.unit !== S.unit)) return; const o = a.unit.order;
      const far = (own ? STANDARD.near : o === 'charge' || o === 'advance' || a.unit.engaged ? STANDARD.far : 3.5) * this.leash; if (!this.fit(a, S, far)) return;
      const d = d2 + (a.target && !a.target.dead ? 6 : 0) + (a.state !== 'idle' ? 3 : 0); if (d < bd) { bd = d; best = a; }
    });
    return best;
  }
  /** Where a man who has been sent for one, or is making off with one, should go; null if he has no such business. */
  errand(a, out) {
    const S = a.seeks;
    if (S) { if (S.state !== 'down') { a.seeks = null; return null; } out.x = S.x; out.z = S.z; out.run = true; out.near = 0.5; return out; }
    const T = a.colours; if (!T || T.team === a.team || !a.unit) return null;
    // off behind his own people with it
    const u = a.unit, e = this.b.nearestEnemyUnit(u), dx = e ? u.cx - e.cx : -Math.sin(u.facing), dz = e ? u.cz - e.cz : -Math.cos(u.facing), d = Math.hypot(dx, dz) || 1;
    out.x = u.cx + (dx / d) * STANDARD.rear; out.z = u.cz + (dz / d) * STANDARD.rear; out.near = 1.5; out.run = Math.hypot(out.x - a.x, out.z - a.z) > 4; return out;
  }

  step(dt) {
    const b = this.b;
    for (const S of this.list) {
      S.t += dt;
      if (S.state !== 'down') {
        const a = S.by; if (!a) continue; S.x = a.x; S.z = a.z; S.y = a.y; S.yaw = a.yaw;
        if (a.gone) { S.state = a.team === S.team ? 'safe' : 'away'; S.by = null; this.sum(); }
        else if (a.isPlayer && a.team === S.team) this.giveBack(S, a, dt);
        continue;
      }
      if (b.result && !b.pursuit.on) continue;
      if (S.t < S.wait) continue;
      // somebody of either side to go and get it
      if (!b.duel.phase) for (let side = 0; side < 2; side++) {
        let a = S.go[side]; const own = side === S.team;
        if (a && (a.seeks !== S || !this.fit(a, S, (own ? STANDARD.near : STANDARD.far) * 1.4))) { if (a.seeks === S) a.seeks = null; a = S.go[side] = null; }
        if (!a && !(own && S.unit.routed) && b.tick % 9 === (S.id * 3 + side) % 9) { a = this.send(S, side); if (a) { S.go[side] = a; a.seeks = S; a.think = 0; } }
      }
      this.pull(S, dt);
    }
  }

  /** Whoever is at it, with nobody at his throat, works it out of the ground. */
  pull(S, dt) {
    const b = this.b, L = STANDARD.lift, free = (a) => a.state === 'idle' || (a.isPlayer && a.state === 'guard'); let who = S.hand, was = who;
    const at = (a, r) => (a.x - S.x) ** 2 + (a.z - S.z) ** 2 < r * r && Math.abs(a.y - S.y) < 1.3;
    if (who && (who.dead || who.gone || who.routing || !free(who) || !at(who, who.isPlayer ? STANDARD.heroUp + 0.8 : who.mounted ? STANDARD.rider + 0.6 : STANDARD.reach + 0.4))) who = null;
    if (!who) {
      for (const a of S.go) if (a && free(a) && at(a, STANDARD.reach) && !this.beset(a)) { who = a; break; }
      // a horseman takes it up as he goes by, if he is not going too fast and can spare the hand
      if (!who && b.hasMounted) b.near(S.x, S.z, STANDARD.rider, (a) => { if (!who && a.mounted && !a.beast && !a.isPlayer && !a.chief && !a.mate && !a.dead && !a.gone && !a.routing && !a.bearer && !a.colours && a.unit && a.state === 'idle' && a.speed < 5 && (a.team !== S.team || a.unit === S.unit) && !this.beset(a)) who = a; });
    }
    if (who !== was) { S.lift = 0; S.hand = who; if (was && was.isPlayer) was.stoops = null; }
    if (!who) return;
    S.lift += dt;
    if (S.lift >= (who.isPlayer ? (who.mounted ? L.saddle : L.hero) : who.mounted ? L.rider : who.team === S.team ? L.own : L.foe)) { if (who.team === S.team) this.raise(S, who); else this.take(S, who); }
  }
  beset(a) { let n = false; this.b.near(a.x, a.z, STANDARD.calm, (o) => { if (o.team !== a.team && !o.dead && !o.gone && !o.routing && !o.yielded) n = true; }); return n; }
  let(S, a) { for (const g of S.go) if (g && g.seeks === S) g.seeks = null; S.go[0] = S.go[1] = null; S.hand = null; S.lift = 0; S.t = 0; S.by = a; a.colours = S; a.seeks = null; if (a.isPlayer) a.stoops = null; }

  /** One of their own has it up again. */
  raise(S, a) {
    const b = this.b, u = S.unit, back = S.lost; S.lost = false; this.let(S, a); S.state = 'up';
    if (!a.isPlayer) { a.bearer = true; a.ammo = 0; if (a.st.spear) a.sword = true; u.bearer = a; }
    u.rally = Math.max(u.rally, (back ? STANDARD.home : STANDARD.raised) * (a.isPlayer ? 1 : this.weight));
    if (a.isPlayer) for (const o of b.units) if (o.team === a.team && !o.routed && (o.cx - a.x) ** 2 + (o.cz - a.z) ** 2 < 900) o.rally = Math.max(o.rally, 10);
    this.sum(); b.events.push({ type: back ? 'wonback' : 'raised', S, a, unit: u, team: S.team });
  }
  /** The enemy has it. */
  take(S, a) {
    const b = this.b, u = S.unit, again = S.lost; this.let(S, a); S.state = 'taken'; S.lost = true; S.mine = a.isPlayer; if (!a.isPlayer && a.st.spear) a.sword = true;
    if (!again && !u.routed) u.shock += STANDARD.lost * this.weight;
    if (a.isPlayer) { for (const o of b.units) if (o.team === a.team && !o.routed && (o.cx - a.x) ** 2 + (o.cz - a.z) ** 2 < 1600) o.rally = Math.max(o.rally, 14); } else a.unit.rally = Math.max(a.unit.rally, 10 * this.weight);
    this.sum(); b.events.push({ type: 'taken', S, a, unit: u, team: S.team });
  }

  // ---------- the player ----------
  /** One he could take up from where he is. */
  by(p) {
    if (!this.list.length || p.dead || p.colours || p.work || p.aloft || p.piece || p.perch || p.climb > 0 || p.ladder != null || p.saddling > 0) return null; let best = null, bd = p.mounted ? STANDARD.heroUp : STANDARD.hero;
    for (const S of this.list) { if (S.state !== 'down' || Math.abs(p.y - S.y) > 1.4) continue; const d = Math.hypot(S.x - p.x, S.z - p.z); if (d < bd) { bd = d; best = S; } }
    return best;
  }
  /** E: he goes down for it. */
  stoop(p, S) { if (p.state === 'guard') p.state = 'idle'; if (p.bow) this.b.archer.away(); S.hand = p; S.lift = 0; S.wait = 0; p.stoops = S; }
  /** One of his own companies' goes to the first man of that company he comes up to. */
  giveBack(S, p, dt) {
    const u = S.unit; if (u.routed || p.dead) { S.lift = 0; return; }
    let best = null, bd = STANDARD.hers ** 2; for (const a of u.agents) { if (a.dead || a.gone || a.routing || a.yielded || a.bearer || a.st.bow || a.beast || a.climb > 0 || a.ladder != null || a.berth || Math.abs(a.y - p.y) > 1.3) continue; const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd && !(a.state !== 'idle' && a.state !== 'guard')) { bd = d; best = a; } }
    if (!best) { S.lift = 0; return; }
    S.lift += dt; if (S.lift < 0.7) return;
    p.colours = null; this.let(S, best); best.bearer = true; best.ammo = 0; if (best.st.spear) best.sword = true; u.bearer = best; u.rally = Math.max(u.rally, STANDARD.raised); this.b.events.push({ type: 'handed', S, a: best, unit: u, team: S.team });
  }

  /** Who has what when it is over: those still lying there go to whoever keeps the field. */
  tally(won) {
    const mine = [], lost = [];
    for (const S of this.list) {
      const ours = S.team === 0, kept = S.state === 'taken' || S.state === 'away';
      if (ours ? kept ? S.state === 'away' || !won || !!(S.by && !S.by.dead && !S.by.yielded) : S.state === 'down' && !won : false) lost.push({ ref: S.unit.ref, name: S.unit.name });
      if (!ours && (kept ? !(S.by?.isPlayer && S.by.dead) : S.state === 'down' && won)) mine.push({ name: S.unit.name, look: S.unit.look?.bearer || null, hand: S.mine });
    }
    return { mine, lost };
  }
}
