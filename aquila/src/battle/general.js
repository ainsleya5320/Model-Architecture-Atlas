// The enemy's general, in a battle in the open. He looks at what he has and what is against him, settles on a plan, and
// then sees to it: who goes in, who goes round, who is kept back and when they are sent. He gives the same orders the
// player can give and is bound by the same rules. With no general (the easy setting, and the balance tests) the enemy
// simply comes on and charges.

const live = (u) => u.alive > 0 && !u.routed;
const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cz - b.cz);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class General {
  constructor(battle, team) {
    this.b = battle; this.team = team; this.wait = 0; this.plan = null; this.told = new Map(); this.phase = 'wait'; this.t0 = 0; this.said = false;
    let s = battle.agents.length * 7919 + Math.floor((battle.agents[3]?.seed || 0.37) * 1e6); this.dice = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    for (const u of battle.units) if (u.team === team) u.led = true;
  }
  get own() { return this.b.units.filter((u) => u.team === this.team && live(u)); }
  get foes() { return this.b.units.filter((u) => u.team !== this.team && live(u)); }
  of(kind) { return this.own.filter((u) => u.group === kind && !u.beasts && (!u.skirmish || u.caught)); }
  /** Elephants go in first, whatever the rest are waiting for; an army that means to be attacked keeps them until the enemy is close. */
  elephants(foes) { for (const u of this.own) if (u.beasts && u.order !== 'charge' && (this.phase === 'on' || dist(u, this.nearest(u, foes)) < 62)) { this.tell(u, 'charge'); this.b.events.push({ type: 'charge', team: u.team, unit: u, beasts: true }); } }
  /** And the foot go in on their heels, before the men they have thrown about can get up and close their ranks. */
  behind(line, foes) {
    const in_ = this.own.filter((u) => u.beasts && u.order === 'charge' && dist(u, this.nearest(u, foes)) < 34); if (!in_.length) return;
    if (this.phase !== 'on') this.begin();
    for (const u of line) if ((u.order === 'hold' || u.order === 'advance') && !u.engaged && dist(u, this.nearest(u, foes)) < 85 && in_.some((h) => dist(h, u) < 80)) this.tell(u, 'charge');
  }
  /** Light javelinmen go out in front as soon as the enemy is near enough to be worth the walk, whatever the rest are waiting for. */
  loose(foes) { for (const u of this.own) if (u.skirmish && !u.caught && u.order === 'hold' && (this.phase === 'on' || dist(u, this.nearest(u, foes)) < 60)) this.tell(u, 'advance'); }

  /** An order to one unit, with no trumpet. */
  tell(u, name) { u.awake = true; u.prey = u.dest = null; u.cav = null; if (name === 'hold' && u.order !== 'hold') { u.anchor.x = u.cx; u.anchor.z = u.cz; const e = this.nearest(u); if (e) u.facing = Math.atan2(e.cx - u.cx, e.cz - u.cz); this.b.frontToCentre(u); } u.order = name; }
  go(u, x, z, facing, run) { u.awake = true; this.b.send([{ u, x, z, facing, cols: u.cols }], run, true); }
  at(u, prey) { if (u.prey === prey) return; u.awake = true; this.b.setOn([u], prey, true); if (u.mounted) this.b.events.push({ type: 'charge', team: u.team, unit: u, mounted: true }); }
  nearest(u, list = this.foes) { let best = null, bd = 1e9; for (const e of list) { const d = dist(u, e); if (d < bd) { bd = d; best = e; } } return best; }

  /** Which way the two armies lie, and how far across that each unit stands. */
  survey() {
    const mid = (list) => { let n = 0, x = 0, z = 0; for (const u of list) { n += u.alive; x += u.cx * u.alive; z += u.cz * u.alive; } return n ? { x: x / n, z: z / n } : { x: 0, z: 0 }; };
    const foot = (list) => { const f = list.filter((u) => u.group === 'foot'); return f.length ? f : list; };
    const held = new Set([...(this.kept || []), ...(this.wings || []).map((w) => w.u)]), front = foot(this.own).filter((u) => !held.has(u));
    const me = mid(front.length ? front : foot(this.own)), him = mid(foot(this.foes)), d = Math.hypot(him.x - me.x, him.z - me.z) || 1;
    return { me, him, d, fx: (him.x - me.x) / d, fz: (him.z - me.z) / d, across: (u) => (u.cx - him.x) * ((him.z - me.z) / d) - (u.cz - him.z) * ((him.x - me.x) / d) };
  }

  /** An army that means to be attacked picks its place: a little forward or back, to have the slope in its favour or water in front of it. */
  takeGround() {
    const b = this.b, G = b.ground; if (!G || !b.enemyDefends || b.time > 0 || this.placed) return; this.placed = true;
    const S = this.survey(), at = (d) => G.strength(S.me.x + S.fx * d, S.me.z + S.fz * d, S.fx, S.fz, 30); let best = 0, score = at(0) + 0.5;
    for (let d = -18; d <= 14; d += 2) { const s = at(d) - Math.abs(d) * 0.02; if (s > score) { score = s; best = d; } }
    if (best) for (const u of b.units) if (u.team === this.team) { u.anchor.x += S.fx * best; u.anchor.z += S.fz * best; u.cx += S.fx * best; u.cz += S.fz * best; for (const a of u.agents) { a.x += S.fx * best; a.z += S.fz * best; a.y = b.surface(a.x, a.z); } }
    this.perch = at(best) > 1.4; const wet = [8, 12, 16, 20, 24].some((d) => G.depth(S.me.x + S.fx * (best + d), S.me.z + S.fz * (best + d)) > 0.2); this.moat = wet;
  }

  choose() {
    const foot = this.of('foot').length, horse = this.of('horse').length, men = (list) => list.reduce((s, u) => s + u.alive, 0);
    const shots = men(this.of('bows')), theirs = men(this.foes.filter((u) => u.bow)), odds = men(this.own) / Math.max(1, men(this.foes));
    const w = this.b.enemyDefends ? { stand: 1 } : { press: odds > 1.6 ? 1.6 : 0.8, envelop: foot >= 3 ? 1.1 + 0.4 * (odds > 1.1) : 0, reserve: foot >= 3 ? 1 : 0, standoff: shots > 14 && shots >= theirs * 1.4 ? 1.6 : 0 };
    if (this.b.ground && !this.b.enemyDefends) { // nobody cares to go straight up a hill, or through a river, at men who are ready for him
      const S = this.survey(), hard = this.b.ground.strength(S.him.x, S.him.z, -S.fx, -S.fz, 25) > 1.6;
      if (hard) { w.press *= 0.5; w.envelop *= 1.5; if (shots > 10) w.standoff = Math.max(w.standoff, 1.3); }
    }
    let r = this.dice() * Object.values(w).reduce((s, v) => s + v, 0);
    for (const k in w) if ((r -= w[k]) <= 0) { this.plan = k; break; }
    this.plan ||= 'press';
    const S = this.survey(), line = this.of('foot').sort((a, b) => S.across(a) - S.across(b));
    this.wings = []; this.kept = [];
    if (this.plan === 'envelop') {
      // the end units of the line go round; with a short line only one does, on the side away from the enemy's horse
      const hisHorse = this.foes.filter((u) => u.mounted).reduce((s, u) => s + Math.sign(S.across(u)), 0);
      if (line.length >= 5) this.wings = [{ u: line[0], side: -1 }, { u: line[line.length - 1], side: 1 }];
      else this.wings = [hisHorse > 0 ? { u: line[0], side: -1 } : { u: line[line.length - 1], side: 1 }];
    } else if (this.plan === 'reserve' && line.length >= 3) { // (an army that stands to be attacked needs every man in the line)
      const mid = line.slice(1, -1).sort((a, b) => b.baseMorale - a.baseMorale); this.kept = mid.slice(0, line.length >= 6 ? 2 : 1);
    }
  }

  step(dt) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 1;
    const b = this.b, foes = this.foes; if (!foes.length || !this.own.length || b.result) return;
    if (!this.plan) this.choose();
    const S = this.survey(), special = new Set([...this.wings.map((w) => w.u), ...this.kept]), line = this.of('foot').filter((u) => !special.has(u)), gap = Math.min(...line.map((u) => dist(u, this.nearest(u, foes))), 999);

    if (this.phase === 'wait') {
      // the player sees them dressing their ranks; an army holding its ground waits to be come at, though not under arrows for ever, and not for long if they are killing it
      const shotAt = this.own.some((u) => u.alive < u.start * 0.93), near = Math.min(...this.own.map((u) => dist(u, this.nearest(u, foes))));
      if (this.plan === 'stand') { const worst = Math.min(...this.own.map((u) => u.alive / u.start)); this.shot = (this.shot || 0) + (shotAt && !b.melee ? (worst < 0.9 ? 12 : 1) : 0); if (near < 46 || b.melee || b.time > 90 || this.shot > 22) this.begin(); else this.face(); }
      else if (b.time > 7) this.begin();
      this.spread();
    }
    // bowmen and no one else: it is over, and they know it
    if (b.melee && this.own.every((u) => u.bow)) { for (const u of this.own) u.shock += 14; }
    if (this.phase === 'on') {
      if (this.plan === 'envelop') {
        // the line comes on to within a short charge and waits there for the others to get round
        const rushed = foes.some((e) => e.group === 'foot' && (e.order === 'charge' || (e.order === 'go' && e.dest.run)) && line.some((u) => dist(u, e) < 58)); // they are not waiting for us
        const ready = b.melee || rushed || b.time - this.t0 > 55 || this.wings.every((w) => w.done || w.set || !live(w.u));
        for (const u of line) if (ready) { if (u.order === 'hold') this.tell(u, 'advance'); } else if (gap < 50 && u.order === 'advance') this.tell(u, 'hold');
        // and when it is near enough to go in, everybody goes in
        if (ready && (gap < 42 || b.melee || rushed)) this.all = true;
      } else if (this.plan === 'standoff') {
        const bows = this.of('bows'), left = bows.reduce((s, u) => s + u.agents.reduce((t, a) => t + (a.dead ? 0 : a.arrows), 0), 0), had = this.arrows ||= left || 1;
        const enough = b.melee || gap < 40 || left < had * 0.35 || b.time - this.t0 > 70 || !bows.length;
        if (enough) { this.plan = 'press'; for (const u of line) this.tell(u, 'advance'); } else for (const u of line) if (gap < 62 && u.order === 'advance') this.tell(u, 'hold');
      } else if (this.plan === 'stand') for (const u of line) {
        // men who come on at the run are met with javelins from a standing line; then, all together, with a rush
        const e = this.nearest(u, foes), d = dist(u, e), rushed = e.group === 'foot' && (e.order === 'charge' || (e.order === 'go' && e.dest.run));
        if (u.volleyWait > 2 || !u.agents.some((a) => !a.dead && a.ammo > 0)) u.thrown = !u.agents.some((a) => !a.dead && a.throwAt !== undefined);
        if (u.spears) u.thrown = d < 24; // (with nothing to throw they stand with their points down until the last)
        const together = u.thrown && line.every((v) => v.thrown || v.order !== 'hold' || dist(v, this.nearest(v, foes)) > 40);
        if (u.order !== 'hold') continue;
        if (this.perch) { // they have picked their ground, and stay on it till the enemy is under their feet
          const wading = e.wading > 0.3; if (this.moat ? (d < 13 && (wading || d < 9)) || (wading && d < 17) : d < 14) this.tell(u, 'advance'); continue;
        }
        if (rushed ? b.melee || d < 15 || together : !u.engaged && d < 40) this.tell(u, rushed ? 'charge' : 'advance');
      }
      for (const u of line) if (u.order === 'hold' && b.melee && !u.engaged && (this.plan !== 'stand' || dist(u, this.nearest(u, foes)) > 32) && (!this.perch || b.time - b.meleeStart > 12)) this.tell(u, 'advance');
      this.goRound(S); this.useReserve(S, line);
    }
    this.loose(foes); this.elephants(foes); this.behind(line, foes); this.bowmen(foes, S); this.horsemen(foes, S); this.spread();
  }
  /** Foot who are being shot at, with nobody near enough to take advantage, open their ranks. (They close them by themselves: see openRanks.) */
  spread() { for (const u of this.of('foot')) if (!u.open && u.pelt > 3.5 && u.order !== 'charge' && u.order !== 'wall' && this.b.canOpen(u) && !this.b.pressed(u, 44)) this.b.setOpen(u, true); if (this.b.herd) this.lanes(); }
  /** And with elephants coming at them they make lanes for them to run down. */
  lanes() { const herds = this.foes.filter((u) => u.beasts && u.order === 'charge'); for (const u of this.of('foot')) if (!u.open && herds.some((h) => dist(u, h) < 46) && this.b.canOpen(u) && !this.b.pressed(u, 20)) { if (u.order === 'charge' || u.order === 'wall') this.tell(u, 'hold'); this.b.setOpen(u, true); } }
  begin() {
    this.phase = 'on'; this.t0 = this.b.time;
    const kept = new Set([...this.kept, ...this.wings.map((w) => w.u)]);
    const rushed = this.plan === 'stand' && this.foes.some((e) => e.group === 'foot' && (e.order === 'charge' || (e.order === 'go' && e.dest.run)));
    for (const u of this.of('foot')) if (!kept.has(u)) { if (rushed || this.perch) u.awake = true; else { const e = this.nearest(u); this.tell(u, u.pelt > 2 && e.bow && !e.garrison && dist(u, e) < 75 ? 'charge' : 'advance'); } } // (a walk into bowshot, at bowmen with nobody in front of them, is the slowest way to die)
    for (const u of this.of('bows')) this.tell(u, 'advance');
  }
  /** Standing to arms, they turn to meet whoever is coming. */
  face() { for (const u of this.of('foot')) if (u.order === 'hold') { const e = this.nearest(u); if (!e || dist(u, e) > 75) continue; const want = Math.atan2(e.cx - u.cx, e.cz - u.cz); if (Math.abs(wrap(want - u.facing)) > 0.5) { u.awake = true; this.b.send([{ u, x: u.anchor.x, z: u.anchor.z, facing: want, cols: u.cols }], false, true); } } }

  goRound(S) {
    for (const w of this.wings) {
      const u = w.u; if (w.done || !live(u)) continue;
      if (u.engaged) { w.done = true; if (!u.prey) this.tell(u, 'charge'); continue; }
      // the end of the player's line on that side, and a point well outside it and a little behind
      const foot = this.foes.filter((e) => e.group === 'foot'); if (!foot.length) { w.done = true; this.tell(u, 'advance'); continue; }
      const end = foot.sort((a, b) => w.side * (S.across(b) - S.across(a)))[0], rx = S.fz, rz = -S.fx, half = end.cols * end.spacing * 0.5;
      const x = end.cx + rx * w.side * (half + 30) + S.fx * 2, z = end.cz + rz * w.side * (half + 30) + S.fz * 2, d = Math.hypot(u.cx - x, u.cz - z), beside = w.side * S.across(u) - w.side * S.across(end);
      if (!this.said && this.b.time - this.t0 > 7) { this.said = true; const p = end.facing, right = (u.cx - end.cx) * -Math.cos(p) + (u.cz - end.cz) * Math.sin(p) > 0; this.b.events.push({ type: 'flanking', side: right ? 'right' : 'left', unit: u }); }
      if (this.all || dist(u, end) < 21) { w.done = true; this.at(u, end); u.order = 'charge'; continue; }
      if (d < 11 || w.set) { if (!w.set) { w.set = true; this.tell(u, 'hold'); } continue; } // in his place, and waiting for the line
      // out to the side first, then up: never across the front of the line
      const short = (end.cx - u.cx) * S.fx + (end.cz - u.cz) * S.fz, out = beside < half + 14 && short > 22;
      const gx = out ? end.cx + rx * w.side * (half + 30) - S.fx * Math.max(26, short * 0.55) : x, gz = out ? end.cz + rz * w.side * (half + 30) - S.fz * Math.max(26, short * 0.55) : z;
      if (!u.dest || Math.hypot(u.dest.x - gx, u.dest.z - gz) > 7) this.go(u, gx, gz, Math.atan2(end.cx - gx, end.cz - gz), true);
    }
  }

  useReserve(S, line) {
    const b = this.b, foes = this.foes;
    this.kept = this.kept.filter(live);
    if (!this.kept.length) return;
    if (!b.melee) { // keep up with the line, some way behind it
      for (const u of this.kept) { const x = S.me.x - S.fx * 15, z = S.me.z - S.fz * 15; if (line.length && this.plan !== 'stand' && Math.hypot(u.cx - x, u.cz - z) > 7 && (!u.dest || Math.hypot(u.dest.x - x, u.dest.z - z) > 5)) this.go(u, x, z, Math.atan2(S.fx, S.fz), Math.hypot(u.cx - x, u.cz - z) > 14); if (dist(u, this.nearest(u, foes)) < 22) { this.at(u, this.nearest(u, foes)); this.kept = this.kept.filter((v) => v !== u); } }
      return;
    }
    const since = b.time - b.meleeStart; if (since < 3) return;
    // somebody loose behind the line first, then a friend about to break, then the weakest place in front
    const bows = this.of('bows'), loose = foes.find((e) => !e.bow && !e.engaged && (bows.some((u) => dist(u, e) < 24) || this.kept.some((u) => dist(u, e) < 20)));
    const failing = line.find((u) => u.engaged && u.morale < 45), weak = foes.filter((e) => e.engaged).sort((p, q) => p.morale - q.morale)[0];
    const prey = loose || (failing && this.nearest(failing, foes)) || (weak && (weak.morale < 60 || since > 9) ? weak : null);
    if (prey) { const u = this.kept.shift(); this.at(u, prey); u.order = 'charge'; if (since > 16 || loose || failing) for (const v of this.kept.splice(0)) this.at(v, prey); b.events.push({ type: 'reserve', unit: u, team: this.team }); }
  }

  /** Bowmen do not wait to be ridden down or caught by the foot: they give ground and begin again. */
  bowmen(foes, S) {
    for (const u of this.of('bows')) {
      if (u.engaged || !u.awake) continue;
      const threat = this.nearest(u, foes.filter((e) => !e.bow && !e.engaged)), d = threat ? dist(u, threat) : 99;
      if (d < (threat?.mounted ? 34 : 24) && (u.fled || 0) < 3 && u.order !== 'go' && Math.max(Math.abs(u.cx), Math.abs(u.cz)) < 100) { u.fled = (u.fled || 0) + 1; const k = 34 / d; this.go(u, u.cx + (u.cx - threat.cx) * k, u.cz + (u.cz - threat.cz) * k, Math.atan2(threat.cx - u.cx, threat.cz - u.cz), true); }
      else if (u.order === 'hold' && this.phase === 'on') this.tell(u, 'advance');
    }
  }
  /** Horse: first anyone riding at our own bowmen or flanks, then bowmen left alone, then a line already fighting, from behind. */
  horsemen(foes, S) {
    const b = this.b, bows = this.of('bows');
    for (const u of this.of('horse')) {
      if (u.harry && !u.dry && !b.rampart) { if (this.phase === 'on' || this.plan === 'stand' ? u.order === 'hold' || u.order === 'charge' : false) { u.prey = null; this.tell(u, 'advance'); } if (this.phase === 'on' || this.plan === 'stand') continue; } // (light horse do as they always do: see harry.js)
      if (u.prey && live(u.prey)) continue;
      const near = this.nearest(u, foes); if (!near) continue;
      // once the lines have met, horsemen are only worth stopping close by: the backs of the enemy's foot are worth more
      const rider = foes.find((e) => e.mounted && (dist(e, u) < (b.melee ? 22 : 40) || bows.some((v) => dist(e, v) < 45) || (!b.melee && e.order === 'charge' && dist(e, u) < 80)));
      const alone = this.phase === 'on' && b.time - this.t0 > 10 ? foes.find((e) => e.bow && !e.engaged && dist(e, u) < 90 && !foes.some((f) => f.group === 'foot' && !f.engaged && dist(f, e) < 16)) : null;
      const prey = rider || alone || (dist(u, near) < 24 ? near : null);
      if (prey && this.plan !== 'stand') { this.at(u, prey); continue; }
      if (b.melee || (this.phase === 'on' && !b.footStillFar(this.team, 34))) { if (u.order !== 'charge') { this.tell(u, 'charge'); b.events.push({ type: 'charge', team: u.team, unit: u, mounted: true }); } continue; } // his captain picks his own openings
      // until then he keeps level with the line, out on the side he started from
      if (this.phase !== 'on') continue;
      if (this.plan === 'stand') { if (u.order === 'hold') this.tell(u, 'advance'); continue; } // (behind the line, till it is at grips: then for the attackers' flanks and backs)
      u.wing ||= Math.sign((u.cx - S.me.x) * S.fz - (u.cz - S.me.z) * S.fx) || 1;
      const x = S.me.x + S.fz * u.wing * 42 - S.fx * 6, z = S.me.z - S.fx * u.wing * 42 - S.fz * 6;
      if (Math.hypot(u.cx - x, u.cz - z) > 12 && (!u.dest || Math.hypot(u.dest.x - x, u.dest.z - z) > 9)) this.go(u, x, z, Math.atan2(S.fx, S.fz), false);
    }
  }
}
