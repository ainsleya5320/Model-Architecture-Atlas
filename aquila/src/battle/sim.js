// Battle simulation: every soldier is an agent. No rendering in here, so it can run headless.
//
// Rules carried over from the first prototype: stamina-backed guard, timed parry that opens a
// riposte, guard breaks, morale and routing, rally, and the hold / follow / advance / charge /
// shield-wall orders. New here: units that keep formation, facing-dependent defence (front, flank,
// rear), and directional attacks and blocks.

export const TEAM = { ROME: 0, GAUL: 1 };
export const ORDERS = ['hold', 'follow', 'advance', 'charge', 'wall'];
export const KINDS = ['thrust', 'slash', 'overhead', 'backhand'];
// The direction a defender must cover to meet each kind of attack cleanly.
export const BLOCK_FOR = { thrust: 'down', slash: 'left', backhand: 'right', overhead: 'up' };

/** Clip timings (seconds). Overridden with the real clip data when a renderer is attached. */
export const TIMING = {
  thrust: { duration: 1.0, chamber: 0.15, hit: 0.24 },
  slash: { duration: 1.53, chamber: 0.3, hit: 0.42 },
  overhead: { duration: 1.07, chamber: 0.2, hit: 0.27 },
  backhand: { duration: 1.13, chamber: 0.2, hit: 0.27 },
  throw: { duration: 1.3, hit: 0.55 },
  block: { duration: 0.83 }, hit: { duration: 0.33 }, hitHead: { duration: 0.43 }, stagger: { duration: 1.07 },
  death: { duration: 2.4 }, deathBack: { duration: 0.83 },
  walk: { speed: 1.25 }, jog: { speed: 2.9 }, sprint: { speed: 4.6 }, creep: { speed: 0.8 },
};

export const STATS = {
  legionary: { hp: 100, armour: 0.45, guard: 0.62, damage: 34, reach: 1.5, morale: 72, speed: 4.1, mix: [0.62, 0.26, 0.12] },
  centurion: { hp: 135, armour: 0.5, guard: 0.7, damage: 38, reach: 1.5, morale: 88, speed: 4.2, mix: [0.55, 0.3, 0.15] },
  auxiliary: { hp: 90, armour: 0.3, guard: 0.54, damage: 33, reach: 1.5, morale: 62, speed: 4.3, mix: [0.5, 0.35, 0.15] },
  tribesman: { hp: 85, armour: 0.08, guard: 0.4, damage: 39, reach: 1.72, morale: 60, speed: 4.6, mix: [0.18, 0.52, 0.3] },
  levy: { hp: 80, armour: 0.1, guard: 0.5, damage: 30, reach: 1.5, morale: 52, speed: 4.4, mix: [0.5, 0.35, 0.15] },
  heavy: { hp: 105, armour: 0.4, guard: 0.62, damage: 35, reach: 1.5, morale: 72, speed: 4.1, mix: [0.55, 0.3, 0.15] },
  noble: { hp: 112, armour: 0.33, guard: 0.55, damage: 42, reach: 1.72, morale: 76, speed: 4.4, mix: [0.2, 0.5, 0.3] },
};
// javelins each man carries (the legionary's are the heavy pilum)
const JAVELINS = { legionary: 2, centurion: 2, auxiliary: 1, tribesman: 1, levy: 1, heavy: 1, noble: 0 };
const MISSILE = { speed: 21, range: 27, min: 8, gravity: 9.8 };
const KIND_DAMAGE = { thrust: 1.0, slash: 0.9, overhead: 1.3, backhand: 0.9 };
// Overall deadliness of a landed blow; lower means longer battles.
export const TUNE = { lethality: 0.4, shockPerDeath: 1.4, lossWeight: 95, pace: 1.5, guardBonus: 0.18, missile: 0.7, standardShock: 8 };
const KIND_GUARD_COST = { thrust: 13, slash: 18, overhead: 26, backhand: 18 };

const CELL = 2, GRID = 160, HALF = (GRID * CELL) / 2;
const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Battle {
  constructor({ seed = 1, heightAt = () => 0, timing = {} } = {}) {
    this.rand = rng(seed);
    this.heightAt = heightAt;
    this.T = { ...TIMING };
    for (const k in timing) this.T[k] = { ...this.T[k], ...timing[k] };
    this.agents = []; this.units = [];
    this.time = 0; this.events = [];
    this.player = null;
    this.cellHead = new Int32Array(GRID * GRID); this.next = new Int32Array(0);
    this.town = null; // { side, front, gate, walled } when the battle is fought before a town
    this.result = null; // 'victory' | 'defeat'
    this.melee = false; // set once the lines first meet
    this.input = { mx: 0, mz: 0, sprint: false, aim: 0, attack: false, attackDir: 'slash', block: false, blockDir: 'down', rally: false };
    this.rallyCooldown = 0;
    this.missiles = []; // javelins in the air
    this.stuck = []; // and those that found only the ground
  }

  // ---------- setup ----------
  addUnit({ team, name, type, count, cols, x, z, facing, spacing = 0.95, rankSpacing = 1.1, order = 'hold', mix = null, loose = 0, quality = 1, fury = false, look = null, ref = null }) {
    const unit = { id: this.units.length, team, name, type, cols, spacing, rankSpacing, loose, order, anchor: { x, z }, facing, agents: [], start: count, baseMorale: STATS[type].morale * (0.9 + 0.1 * quality) + (quality - 1) * 30, fury, look, ref, quality, morale: STATS[type].morale, shock: 0, rally: 0, routed: false, wavering: false, engaged: false, speed: 1.5, cx: x, cz: z, alive: count, awake: team === TEAM.ROME };
    this.units.push(unit);
    for (let i = 0; i < count; i++) {
      const t = mix && this.rand() < mix.chance ? mix.type : type;
      const a = this.spawn(t, team, 0, 0, facing, quality);
      a.unit = unit; a.slot = i; unit.agents.push(a);
      const s = this.slotPos(unit, i);
      a.x = s.x + (this.rand() - 0.5) * loose; a.z = s.z + (this.rand() - 0.5) * loose;
      a.jx = (this.rand() - 0.5) * loose; a.jz = (this.rand() - 0.5) * loose;
    }
    // one man in the middle of the second rank carries the unit's standard
    if (count >= 12) { const b = unit.agents[Math.min(count - 1, cols + Math.floor(cols / 2))]; b.bearer = true; b.ammo = 0; unit.bearer = b; }
    return unit;
  }

  spawn(type, team, x, z, yaw, quality = 1) {
    // quality (1 = ordinary, about 1.3 = veteran) scales toughness and guard
    const base = STATS[type], st = quality === 1 ? base : { ...base, hp: base.hp * quality, guard: Math.min(0.85, base.guard * (0.7 + 0.3 * quality)), damage: base.damage * (0.8 + 0.2 * quality) };
    const a = {
      id: this.agents.length, type, team, x, z, y: 0, yaw, vx: 0, vz: 0, speed: 0,
      hp: st.hp, maxHp: st.hp, stamina: 100, st,
      state: 'idle', stateT: 0, kind: 'thrust', rate: 1, struck: false, cooldown: 0.5 + this.rand() * 2,
      target: null, think: this.rand() * 0.4, unit: null, slot: 0, jx: 0, jz: 0,
      anim: 'stand', animT: this.rand() * 3, prevAnim: 'stand', prevT: 0, blend: 0,
      dead: false, gone: false, routing: false, isPlayer: false, lastHitBy: null, flanked: 0,
      scale: 0.96 + this.rand() * 0.08, seed: this.rand(), blockDir: 'down', blockT: 0, held: false, kills: 0, harried: 0, ammo: JAVELINS[type] ?? 0,
    };
    this.agents.push(a);
    return a;
  }

  addPlayer(x, z, yaw, type = 'centurion') {
    const p = this.spawn(type, TEAM.ROME, x, z, yaw);
    p.isPlayer = true; p.hp = p.maxHp = 160; p.scale = 1.0;
    this.player = p;
    return p;
  }

  slotPos(unit, i, out = {}) {
    const col = i % unit.cols, rank = Math.floor(i / unit.cols);
    const rowCount = Math.min(unit.cols, unit.alive - rank * unit.cols);
    const lx = (col - (Math.max(1, rowCount) - 1) / 2) * unit.spacing * (unit.order === 'wall' ? 0.78 : 1), lz = -rank * unit.rankSpacing * (unit.order === 'wall' ? 0.85 : 1);
    const s = Math.sin(unit.facing), c = Math.cos(unit.facing);
    out.x = unit.anchor.x + lx * c + lz * s; out.z = unit.anchor.z - lx * s + lz * c;
    return out;
  }

  // ---------- spatial grid ----------
  rebuildGrid() {
    const n = this.agents.length;
    if (this.next.length < n) this.next = new Int32Array(n);
    this.cellHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const a = this.agents[i];
      if (a.dead || a.gone) continue;
      const cx = clamp(Math.floor((a.x + HALF) / CELL), 0, GRID - 1), cz = clamp(Math.floor((a.z + HALF) / CELL), 0, GRID - 1);
      const k = cz * GRID + cx;
      this.next[i] = this.cellHead[k]; this.cellHead[k] = i;
    }
  }
  /** Calls fn(agent, dist2) for living agents within r of (x, z). */
  near(x, z, r, fn) {
    const x0 = clamp(Math.floor((x - r + HALF) / CELL), 0, GRID - 1), x1 = clamp(Math.floor((x + r + HALF) / CELL), 0, GRID - 1);
    const z0 = clamp(Math.floor((z - r + HALF) / CELL), 0, GRID - 1), z1 = clamp(Math.floor((z + r + HALF) / CELL), 0, GRID - 1), r2 = r * r;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      for (let i = this.cellHead[cz * GRID + cx]; i >= 0; i = this.next[i]) {
        const a = this.agents[i], dx = a.x - x, dz = a.z - z, d2 = dx * dx + dz * dz;
        if (d2 <= r2) fn(a, d2);
      }
    }
  }

  // ---------- orders ----------
  order(name, units = null) {
    for (const u of units || this.units.filter((u) => u.team === TEAM.ROME)) {
      if (u.routed) continue;
      if (name === 'hold' || name === 'wall') {
        // halt where the unit stands, facing the enemy
        u.anchor.x = u.cx; u.anchor.z = u.cz;
        const e = this.nearestEnemyUnit(u);
        if (e) u.facing = Math.atan2(e.cx - u.cx, e.cz - u.cz);
        this.frontToCentre(u);
      }
      u.order = name;
    }
    this.events.push({ type: 'order', name });
  }
  /** The anchor is the front-rank centre; after a halt, put it ahead of the unit's centre of mass. */
  frontToCentre(u) {
    const depth = (Math.ceil(u.alive / u.cols) - 1) * u.rankSpacing * 0.5;
    u.anchor.x += Math.sin(u.facing) * depth; u.anchor.z += Math.cos(u.facing) * depth;
  }
  nearestEnemyUnit(u) {
    let best = null, bd = Infinity;
    for (const e of this.units) {
      if (e.team === u.team || e.alive === 0) continue;
      const d = (e.cx - u.cx) ** 2 + (e.cz - u.cz) ** 2 + (e.routed ? 1e5 : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------- main step ----------
  step(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.rebuildGrid();
    for (const u of this.units) this.updateUnit(u, dt);
    for (const a of this.agents) {
      if (a.gone) continue;
      if (a.dead) { a.stateT += dt; a.animT = a.stateT; if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.15); continue; }
      if (a.isPlayer) this.updatePlayer(a, dt); else this.updateSoldier(a, dt);
      if (this.town) this.townEdge(a);
      a.y = this.heightAt(a.x, a.z);
      if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.18);
    }
    this.updateMissiles(dt);
    this.rallyCooldown = Math.max(0, this.rallyCooldown - dt);
    this.checkResult();
  }

  setAnim(a, name, t = 0) {
    if (a.anim === name) return;
    a.prevAnim = a.anim; a.prevT = a.animT; a.blend = 1;
    a.anim = name; a.animT = t;
  }

  // ---------- units ----------
  updateUnit(u, dt) {
    let n = 0, sx = 0, sz = 0;
    for (const a of u.agents) if (!a.dead && !a.gone) { n++; sx += a.x; sz += a.z; }
    u.alive = n;
    if (!n) { u.routed = true; return; }
    u.cx = sx / n; u.cz = sz / n;
    u.shock = Math.max(0, u.shock - dt * 1.1);
    u.rally = Math.max(0, u.rally - dt * 1.2);

    // Keep ranks filled: every couple of seconds survivors close up towards the front.
    u.tidy = (u.tidy || 0) - dt;
    if (u.tidy <= 0) {
      u.tidy = 2;
      const live = u.agents.filter((a) => !a.dead && !a.gone).sort((p, q) => p.slot - q.slot);
      live.forEach((a, i) => { a.slot = i; });
      this.updateMorale(u);
    }
    if (u.routed) return;

    const enemy = this.nearestEnemyUnit(u);
    const dist = enemy ? Math.hypot(enemy.cx - u.cx, enemy.cz - u.cz) : 1e9;
    u.enemyDist = dist;
    this.volley(u, enemy, dist, dt);

    if (u.team === TEAM.GAUL) {
      // The enemy waits, comes on at a walk, then breaks into a charge. A defending enemy stands
      // its ground until the player's line comes close (or patience runs out).
      const wake = this.enemyDefends ? (dist < 48 || this.time > 80 ? 0 : 1e9) : (u.wake ?? 6);
      if (!u.awake) { if (this.time > wake) { u.awake = true; u.order = 'advance'; } }
      else if (u.order === 'advance' && dist < 38) { u.order = 'charge'; this.events.push({ type: 'charge', team: u.team, unit: u }); }
    }
    const p = this.player;
    if (u.order === 'follow' && p && !p.dead) {
      const idx = this.units.filter((x) => x.team === u.team).indexOf(u), row = (idx - 1) * 11;
      u.facing = p.yaw;
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      const tx = p.x - s * 4 + c * row, tz = p.z - c * 4 - s * row;
      this.moveAnchor(u, tx, tz, 4.2, dt);
    } else if (u.order === 'advance' && enemy) {
      const want = Math.atan2(enemy.cx - u.cx, enemy.cz - u.cz);
      u.facing += clamp(wrap(want - u.facing), -0.4 * dt, 0.4 * dt);
      if (!u.engaged) this.moveAnchor(u, enemy.cx, enemy.cz, 1.45, dt);
    }
  }
  moveAnchor(u, tx, tz, speed, dt) {
    const dx = tx - u.anchor.x, dz = tz - u.anchor.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const k = Math.min(d, speed * dt) / d;
    u.anchor.x += dx * k; u.anchor.z += dz * k;
  }

  updateMorale(u) {
    const base = u.baseMorale + (this.moraleBonus?.[u.team] || 0);
    const lost = 1 - u.alive / u.start;
    let allies = 0, foes = 0, engaged = 0;
    this.near(u.cx, u.cz, 16, (a) => { if (a.routing) return; if (a.team === u.team) allies++; else foes++; });
    for (const a of u.agents) if (!a.dead && a.target && !a.target.dead && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 9) engaged++;
    u.engaged = engaged > 0;
    if (u.engaged && !this.melee) { this.melee = true; this.meleeStart = this.time; this.events.push({ type: 'clash' }); }
    let m = base - TUNE.lossWeight * lost - u.shock;
    m -= 8 * clamp((foes - allies) / Math.max(4, allies), 0, 1.5);
    let routedFriends = 0, routedFoes = 0;
    for (const o of this.units) { if (o === u || !o.routed) continue; if (o.team === u.team) routedFriends++; else routedFoes++; }
    m += 9 * routedFoes - 9 * routedFriends;
    if (u.team === TEAM.ROME) {
      const p = this.player;
      if (p && p.dead) m -= 14; else if (p && (p.x - u.cx) ** 2 + (p.z - u.cz) ** 2 < 45 * 45) m += 7;
      if (u.order === 'wall') m += 6;
    }
    if (u.fury && this.melee && this.time - this.meleeStart < 25) m += 10; // the fury of the first rush
    m += u.rally;
    u.morale = clamp(m, 0, 100);
    u.wavering = u.morale < 34;
    if (!u.routed && u.morale < 20) {
      u.routed = true;
      for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; }
      this.events.push({ type: 'rout', team: u.team, unit: u });
    } else if (u.routed && u.alive > 4 && u.morale > 42 && u.rally > 5) {
      u.routed = false; u.order = 'hold'; u.anchor.x = u.cx; u.anchor.z = u.cz;
      for (const a of u.agents) a.routing = false;
      this.events.push({ type: 'rallied', team: u.team, unit: u });
    }
  }

  rallyCall() {
    const p = this.player;
    if (!p || p.dead || this.rallyCooldown > 0) return false;
    this.rallyCooldown = 30;
    for (const u of this.units) if (u.team === TEAM.ROME && (u.cx - p.x) ** 2 + (u.cz - p.z) ** 2 < 40 * 40) { u.rally = 30; u.shock *= 0.4; u.tidy = 0; }
    this.events.push({ type: 'rally' });
    return true;
  }

  // ---------- soldiers ----------
  updateSoldier(a, dt) {
    const u = a.unit, st = a.st;
    a.stateT += dt; a.cooldown -= dt; a.think -= dt; a.flanked = Math.max(0, a.flanked - dt);
    if (a.state === 'idle') a.stamina = Math.min(100, a.stamina + 7 * dt);

    if (a.routing) return this.flee(a, dt);

    // --- perception ---
    if (a.think <= 0) {
      a.think = 0.3 + this.rand() * 0.2;
      const range = u.order === 'charge' ? 60 : u.order === 'advance' ? 9 : 4.5;
      let best = null, bd = Infinity;
      this.near(a.x, a.z, Math.min(range, 14), (b, d2) => {
        if (b.team === a.team) return;
        const score = d2 + (b.routing ? 40 : 0) + (b === a.target ? -1.5 : 0);
        if (score < bd) { bd = score; best = b; }
      });
      if (!best && range > 14 && u.awake) {
        // nobody close: head for the nearest enemy unit and pick someone when we get there
        const e = this.nearestEnemyUnit(u);
        if (e) { a.gx = e.cx; a.gz = e.cz; }
      }
      a.target = best;
    }
    let t = a.target;
    if (t && (t.dead || t.gone)) t = a.target = null;

    // --- where to stand ---
    let gx, gz, face = u.facing, maxSpeed = 1.5, engaging = false;
    const slot = this.slotPos(u, a.slot, a._s || (a._s = {}));
    slot.x += a.jx; slot.z += a.jz;
    if (t) {
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
      face = Math.atan2(dx, dz);
      const leash = u.order === 'charge' ? 1e9 : u.order === 'advance' ? 7 : u.order === 'wall' ? 1.7 : 2.6;
      const fromSlot = Math.hypot(slot.x - t.x, slot.z - t.z);
      if (fromSlot < leash + st.reach) {
        engaging = true;
        const stand = st.reach * 0.82;
        gx = t.x - (dx / d) * stand; gz = t.z - (dz / d) * stand;
        // in formation, do not step further from the slot than the leash allows
        if (u.order !== 'charge') { const ox = gx - slot.x, oz = gz - slot.z, od = Math.hypot(ox, oz); if (od > leash) { gx = slot.x + (ox / od) * leash; gz = slot.z + (oz / od) * leash; } }
        maxSpeed = u.order === 'charge' ? (d > 5 ? st.speed : 2.6) : 2.2;
      }
    }
    if (!engaging) {
      if (u.order === 'charge' && a.gx !== undefined && !t) { gx = a.gx + (a.seed - 0.5) * 14; gz = a.gz + (a.jx) * 6; maxSpeed = st.speed; face = Math.atan2(gx - a.x, gz - a.z); }
      else {
        gx = slot.x; gz = slot.z;
        const d = Math.hypot(gx - a.x, gz - a.z);
        maxSpeed = u.order === 'wall' ? 1.0 : u.order === 'follow' ? (d > 3 ? 4.2 : 2.4) : d > 6 ? 3.4 : d > 1.5 ? 2.2 : 1.5;
        if (d > 1.2) face = Math.atan2(gx - a.x, gz - a.z);
      }
    }

    if (a.state === 'attack' && a.kind === 'throw' && a.aim) face = Math.atan2(a.aim.x - a.x, a.aim.z - a.z);

    // --- act ---
    const busy = a.state !== 'idle';
    if (busy) this.advanceState(a, dt);
    if (a.dead) return;
    if (a.state !== 'idle') maxSpeed *= a.state === 'attack' ? 0.25 : 0.1;

    if (!busy && a.throwAt !== undefined && this.time >= a.throwAt) {
      const foe = a.throwFoe; a.throwAt = undefined;
      if (!engaging && a.ammo > 0 && foe && foe.alive > 0) this.startThrow(a, foe);
    } else if (!busy && t && engaging) {
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz);
      const off = Math.abs(wrap(Math.atan2(dx, dz) - a.yaw));
      // no more than two men press one opponent at a time; the rest wait for an opening
      if (d < st.reach + 0.15 && off < 0.6 && a.cooldown <= 0) { if (t.isPlayer ? t.harried <= 0 : this.pressing(t) < 2) this.startAttack(a, t); else a.cooldown = 0.4 + this.rand() * 0.8; }
    }

    this.move(a, gx, gz, maxSpeed, face, dt, engaging ? 0.25 : 0.12);

    // --- animation ---
    if (a.state === 'idle') {
      const v = a.speed;
      if (u.order === 'wall' && !engaging) this.setAnim(a, v > 0.25 ? 'creep' : 'crouch', a.animT);
      else if (v > 3.7) this.setAnim(a, 'sprint', a.animT);
      else if (v > 1.9) this.setAnim(a, 'jog', a.animT);
      else if (v > 0.3) this.setAnim(a, 'walk', a.animT);
      else this.setAnim(a, t || (u.enemyDist < 30 && a.slot < u.cols * 2) ? 'guard' : a.slot < u.cols ? 'ready' : 'stand', a.animT);
      const info = this.T[a.anim];
      a.animT += dt * (info && info.speed ? clamp(v / info.speed, 0.5, 1.5) : 1);
    }
  }

  flee(a, dt) {
    // away from the enemy, towards the side the unit came from
    const dir = a.team === TEAM.ROME ? -1 : 1;
    if (a.state !== 'idle') { this.advanceState(a, dt); if (a.dead) return; }
    let gx = a.x + (a.seed - 0.5) * 30, gz = a.z + dir * 40;
    // men running for a walled town make for its gate
    const t = this.town;
    if (t && t.walled && t.side === dir && (t.front - a.z) * dir > -6) { gx = clamp(a.x, -t.gate + 1.3, t.gate - 1.3); gz = t.front + dir * 8; }
    this.move(a, gx, gz, a.st.speed * 1.02, Math.atan2(gx - a.x, gz - a.z), dt, 0.1);
    if (a.state === 'idle') { this.setAnim(a, 'sprint', a.animT); a.animT += dt * clamp(a.speed / this.T.sprint.speed, 0.5, 1.5); }
    if (Math.abs(a.z) > 150 || Math.abs(a.x) > 150) a.gone = true;
  }

  /** A town's wall stops everyone except at the gate; its own men are safe once they are inside. */
  townEdge(a) {
    const t = this.town, d = (a.z - t.front) * t.side;
    if (a.routing && !a.isPlayer && d > (t.walled ? 4 : 12) && a.team === (t.side > 0 ? TEAM.GAUL : TEAM.ROME)) { a.gone = true; return; }
    if (t.walled && d > -0.9 && d < 2 && Math.abs(a.x) > t.gate - 0.4) { a.z = t.front - t.side * 0.9; a.vz = 0; }
  }

  move(a, gx, gz, maxSpeed, face, dt, arrive) {
    let dx = gx - a.x, dz = gz - a.z;
    const d = Math.hypot(dx, dz);
    let wantX = 0, wantZ = 0;
    if (d > arrive) { const sp = Math.min(maxSpeed, d * 3); wantX = (dx / d) * sp; wantZ = (dz / d) * sp; }
    // keep clear of neighbours
    let px = 0, pz = 0;
    this.near(a.x, a.z, 1.0, (b, d2) => {
      if (b === a) return;
      const min = b.team === a.team ? 0.72 : 0.85, dd = Math.sqrt(d2);
      if (dd >= min) return;
      const k = (min - dd) / min;
      if (dd < 1e-3) { px += a.seed - 0.5; pz += 0.5 - a.seed; } else { px += ((a.x - b.x) / dd) * k; pz += ((a.z - b.z) / dd) * k; }
    });
    wantX += px * 3.2; wantZ += pz * 3.2;
    const acc = 9 * dt;
    a.vx += clamp(wantX - a.vx, -acc, acc); a.vz += clamp(wantZ - a.vz, -acc, acc);
    a.x += a.vx * dt; a.z += a.vz * dt;
    a.speed = Math.hypot(a.vx, a.vz);
    const turn = (a.state === 'attack' ? 2.5 : 7) * dt;
    a.yaw = wrap(a.yaw + clamp(wrap(face - a.yaw), -turn, turn));
  }

  pressing(t) {
    let n = 0;
    this.near(t.x, t.z, 2.4, (b) => { if (b.state === 'attack' && b.victim === t) n++; });
    return n;
  }

  // ---------- combat ----------
  startAttack(a, target) {
    const r = this.rand(), m = a.st.mix;
    a.kind = r < m[0] ? 'thrust' : r < m[0] + m[1] ? 'slash' : 'overhead';
    if (a.unit && a.unit.order === 'wall') a.kind = 'thrust';
    a.state = 'attack'; a.stateT = 0; a.struck = false; a.victim = target;
    // Against the player blows come one at a time and a little slower, so each can be read and answered.
    if (target.isPlayer) { a.rate = 0.6; target.harried = 1.5 + this.rand() * 0.6; } else a.rate = 0.9 + this.rand() * 0.2;
    a.stamina = Math.max(0, a.stamina - 9);
    this.setAnim(a, a.kind, 0);
    this.events.push({ type: 'swing', a });
  }

  advanceState(a, dt) {
    const T = this.T;
    if (a.state === 'attack') {
      const t = a.stateT * a.rate, info = T[a.kind];
      a.animT = t;
      if (!a.struck && t >= info.hit) { a.struck = true; if (a.kind === 'throw') this.release(a); else this.resolveStrike(a); }
      if (t >= info.duration * 0.92) { a.state = 'idle'; a.cooldown = a.isPlayer ? 0 : (2.2 + this.rand() * 4.5) * TUNE.pace; }
    } else if (a.state === 'block') {
      a.animT = Math.min(a.stateT + 0.12, T.block.duration);
      if (a.stateT > 0.5) a.state = 'idle';
    } else if (a.state === 'hit') {
      a.animT = a.stateT;
      if (a.stateT > T[a.anim].duration) a.state = 'idle';
    } else if (a.state === 'stagger') {
      a.animT = a.stateT;
      if (a.stateT > T.stagger.duration * 0.9) a.state = 'idle';
    }
  }

  /** The blade lands: who is in the way and do they stop it? */
  resolveStrike(a) {
    const reach = a.st.reach + (a.kind === 'thrust' ? 0.25 : 0.1);
    const arc = a.kind === 'slash' || a.kind === 'backhand' ? 0.95 : 0.5;
    const max = a.isPlayer && (a.kind === 'slash' || a.kind === 'backhand') ? 2 : 1;
    const hits = [];
    this.near(a.x, a.z, reach + 0.4, (b, d2) => {
      if (b.team === a.team || b === a) return;
      const d = Math.sqrt(d2);
      if (d > reach + 0.35) return;
      const off = Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw));
      if (off > arc) return;
      hits.push([b, off + d * 0.3 + (b === a.victim ? -1 : 0)]);
    });
    hits.sort((p, q) => p[1] - q[1]);
    if (!hits.length) { if (a.isPlayer) this.events.push({ type: 'miss' }); return; }
    for (let i = 0; i < Math.min(max, hits.length); i++) this.strike(a, hits[i][0], i > 0 ? 0.7 : 1);
  }

  strike(a, b, scale) {
    // angle of the attack relative to where the defender is looking: 0 = from the front
    const from = Math.abs(wrap(Math.atan2(a.x - b.x, a.z - b.z) - b.yaw));
    let side = from < 1.25 ? 'front' : from < 2.3 ? 'flank' : 'rear';
    // Men standing in formation cover each other's sides; only a blow from behind gets past that.
    if (side === 'flank' && b.unit && !b.unit.routed && b.unit.order !== 'charge' && !b.isPlayer) side = 'front';
    let blocked = false, parried = false, cost = KIND_GUARD_COST[a.kind];
    const charge = a.isPlayer ? a.charge ?? 1 : 1;

    if (b.isPlayer) {
      if (b.state === 'guard' && side !== 'rear' && (side === 'front' || from < 1.6)) {
        blocked = true;
        const right = b.blockDir === BLOCK_FOR[a.kind];
        // A shield stops a blow from any side; meeting it from the right direction costs far less,
        // and doing so at the last moment turns it aside altogether.
        if (right && b.stateT < 0.4) parried = true;
        else cost *= right ? 0.25 : 0.6;
      }
    } else if (!b.routing && b.state !== 'stagger') {
      let chance = (b.st.guard + TUNE.guardBonus) * (0.5 + 0.5 * (b.stamina / 100));
      if (side === 'flank') chance *= 0.45; else if (side === 'rear') chance = 0;
      if (b.state === 'attack') chance *= 0.35; else if (b.state === 'hit') chance *= 0.5;
      if (b.unit && b.unit.order === 'wall' && side === 'front') chance = Math.min(0.93, chance + 0.3);
      if (a.isPlayer) chance *= 0.62 / charge;
      if (a.kind === 'overhead') chance *= 0.9;
      blocked = this.rand() < chance;
      if (blocked && this.rand() < 0.1) parried = true;
    }

    if (blocked) {
      if (parried) {
        a.state = 'stagger'; a.stateT = 0; this.setAnim(a, 'stagger', 0);
        this.events.push({ type: 'parry', a, b });
        if (!b.isPlayer) { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); b.cooldown = 0; }
        return;
      }
      b.stamina -= cost * (a.isPlayer ? charge : 1);
      if (b.stamina <= 0) {
        b.stamina = 12; b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0);
        this.events.push({ type: 'guardbreak', a, b });
      } else {
        if (!b.isPlayer) { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); }
        this.events.push({ type: 'block', a, b });
      }
      return;
    }

    let dmg = a.st.damage * KIND_DAMAGE[a.kind] * (0.8 + this.rand() * 0.4) * scale * charge * TUNE.lethality;
    dmg *= 1 - b.st.armour * (a.kind === 'thrust' ? 0.8 : 1);
    if (side === 'rear') dmg *= 1.5; else if (side === 'flank') dmg *= 1.2;
    if (b.routing) dmg *= 1.4;
    if (a.isPlayer) dmg *= 2.6; // the player's blows are worth two or three of anyone else's
    b.hp -= dmg; b.lastHitBy = a;
    if (side !== 'front' && b.unit) { b.flanked = 4; b.unit.shock += 0.25; }
    this.events.push({ type: 'wound', a, b, dmg, side, kind: a.kind });
    if (b.hp <= 0) return this.kill(b, a, side);
    if (b.state !== 'attack' || dmg > 18 || b.isPlayer) {
      b.state = 'hit'; b.stateT = 0;
      this.setAnim(b, a.kind === 'overhead' ? 'hitHead' : 'hit', 0);
    }
  }

  kill(b, by, side) {
    b.dead = true; b.state = 'dead'; b.stateT = 0; b.hp = 0; b.target = null;
    b.deathClip = side === 'front' && this.rand() < 0.4 ? 'deathBack' : 'death';
    this.setAnim(b, b.deathClip, 0);
    if (by) by.kills++;
    if (b.unit) { b.unit.shock += TUNE.shockPerDeath; b.unit.alive--; }
    if (b.bearer && b.unit && !b.unit.routed) { b.unit.shock += TUNE.standardShock; this.events.push({ type: 'standard', unit: b.unit, team: b.team }); }
    this.events.push({ type: 'death', a: by, b });
  }

  // ---------- javelins ----------
  /** A unit that comes within a cast of the enemy lets fly together, front to back over a second or so. */
  volley(u, enemy, dist, dt) {
    u.volleyWait = (u.volleyWait ?? 1 + this.rand() * 2) - dt;
    if (u.volleyWait > 0 || !enemy || enemy.routed || u.engaged || !u.awake || u.order === 'follow' || u.order === 'wall') return;
    if (dist > MISSILE.range + 4 || dist < MISSILE.min + 3) return;
    let any = false;
    for (const a of u.agents) if (!a.dead && !a.routing && a.ammo > 0 && a.state === 'idle') { a.throwAt = this.time + this.rand() * 1.1; a.throwFoe = enemy; any = true; }
    u.volleyWait = any ? 4.5 + this.rand() : 1e9;
    if (any) this.events.push({ type: 'volley', unit: u, team: u.team });
  }

  startThrow(a, foe) {
    // pick a man in the enemy unit, the nearer ones more likely
    let aim = null, bd = 1e9;
    for (let i = 0; i < 4; i++) { const b = foe.agents[Math.floor(this.rand() * foe.agents.length)]; if (b.dead || b.gone) continue; const d = (b.x - a.x) ** 2 + (b.z - a.z) ** 2; if (d < bd) { bd = d; aim = b; } }
    if (!aim || bd > (MISSILE.range + 2) ** 2 || bd < MISSILE.min ** 2) return;
    a.aim = aim; a.ammo--;
    a.state = 'attack'; a.kind = 'throw'; a.stateT = 0; a.struck = false; a.rate = 0.95 + this.rand() * 0.15; a.victim = null;
    this.setAnim(a, 'throw', 0);
    this.events.push({ type: 'throw', a });
  }

  /** The javelin leaves the hand: a lobbed flight to where the target will be, give or take. */
  release(a) {
    const t = a.aim; a.aim = null;
    if (!t) return;
    const spread = a.isPlayer ? 0.5 : 1.6;
    let tx = t.x, tz = t.z;
    const d0 = Math.hypot(tx - a.x, tz - a.z), T = Math.max(0.45, d0 / MISSILE.speed + 0.2);
    tx += (t.vx || 0) * T * 0.8 + (this.rand() - 0.5) * 2 * spread; tz += (t.vz || 0) * T * 0.8 + (this.rand() - 0.5) * 2 * spread;
    const y0 = a.y + 1.85, y1 = this.heightAt(tx, tz) + 1.0;
    this.missiles.push({ x: a.x, y: y0, z: a.z, vx: (tx - a.x) / T, vz: (tz - a.z) / T, vy: (y1 - y0 + 0.5 * MISSILE.gravity * T * T) / T, t: 0, T, by: a, team: a.team, heavy: a.type === 'legionary' || a.type === 'centurion' });
  }

  updateMissiles(dt) {
    const list = this.missiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      m.t += dt; m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt; m.vy -= MISSILE.gravity * dt;
      const ground = this.heightAt(m.x, m.z);
      if (m.t >= m.T - 0.06 && !m.spent) {
        // coming down at body height: does it find anyone?
        let hit = null, hd = 0.75 * 0.75;
        this.near(m.x, m.z, 0.9, (b, d2) => { if (b.team !== m.team && !b.dead && d2 < hd) { hd = d2; hit = b; } });
        m.spent = true;
        if (hit) { this.missileHit(m, hit); list.splice(i, 1); continue; }
      }
      if (m.y <= ground + 0.25) {
        list.splice(i, 1);
        this.stuck.push({ x: m.x, y: ground, z: m.z, yaw: Math.atan2(m.vx, m.vz), pitch: Math.atan2(-m.vy, Math.hypot(m.vx, m.vz)) });
        if (this.stuck.length > 260) this.stuck.shift();
      }
    }
  }

  missileHit(m, b) {
    const by = m.by, from = Math.abs(wrap(Math.atan2(-m.vx, -m.vz) - b.yaw)), front = from < 1.3;
    let blocked;
    if (b.isPlayer) blocked = b.state === 'guard' && front;
    else {
      let chance = front && !b.routing ? 0.5 + (b.st.guard - 0.5) * 0.5 + (b.unit && b.unit.order === 'wall' ? 0.36 : 0) : 0.04;
      if (b.state === 'attack') chance *= 0.5;
      blocked = this.rand() < chance;
    }
    if (blocked) {
      // a pilum in the shield drags the arm down
      b.stamina = Math.max(5, b.stamina - (m.heavy ? 18 : 9));
      if (!b.isPlayer && b.state === 'idle') { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); }
      this.events.push({ type: 'block', a: by, b, missile: true });
      return;
    }
    let dmg = (26 + this.rand() * 14) * (m.heavy ? 1.25 : 1) * (1 - b.st.armour * 0.75) * TUNE.missile;
    if (by.isPlayer) dmg *= 2.4;
    b.hp -= dmg; b.lastHitBy = by;
    if (b.unit) b.unit.shock += 0.3;
    this.events.push({ type: 'wound', a: by, b, dmg, side: front ? 'front' : 'rear', kind: 'throw', missile: true });
    if (b.hp <= 0) return this.kill(b, by, 'front');
    if (b.state !== 'attack' || b.isPlayer) { b.state = 'hit'; b.stateT = 0; this.setAnim(b, 'hit', 0); }
  }

  // ---------- player ----------
  updatePlayer(p, dt) {
    const I = this.input, T = this.T;
    p.stateT += dt; p.harried -= dt;
    if (I.rally) { I.rally = false; this.rallyCall(); }

    if (p.state === 'attack' || p.state === 'hit' || p.state === 'stagger') {
      this.advanceState(p, dt);
    } else if (p.state === 'chamber') {
      // weapon drawn back; holding longer adds weight to the blow, up to a point
      const info = T[p.kind];
      p.animT = Math.min(p.stateT, info.chamber);
      p.charge = 0.85 + 0.45 * clamp((p.stateT - info.chamber) / 0.7, 0, 1);
      if (I.block) { p.state = 'guard'; p.stateT = 0; p.blockDir = I.blockDir; }
      else if (!I.attack && p.stateT >= info.chamber) {
        p.state = 'attack'; p.rate = 1; p.struck = false; p.victim = null;
        p.stateT = info.chamber; p.stamina = Math.max(0, p.stamina - 12);
      } else if (p.stateT > 3.5) p.state = 'idle';
    } else if (p.state === 'guard') {
      p.stamina = Math.min(100, p.stamina + 5 * dt);
      if (!I.block) p.state = 'idle';
    } else {
      p.stamina = Math.min(100, p.stamina + (I.sprint && p.speed > 3 ? -9 : 11) * dt);
      if (I.block) { p.state = 'guard'; p.stateT = 0; p.blockDir = I.blockDir; }
      else if (I.throw && p.ammo > 0) {
        // a pilum goes where you are looking: at the nearest enemy in that direction, or else a fair cast ahead
        let best = null, bs = 1e9;
        for (const b of this.agents) {
          if (b.team === p.team || b.dead || b.gone) continue;
          const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), off = Math.abs(wrap(Math.atan2(dx, dz) - I.aim));
          if (d > 5 && d < MISSILE.range + 4 && off < 0.3 && d + off * 60 < bs) { bs = d + off * 60; best = b; }
        }
        p.aim = best || { x: p.x + Math.sin(I.aim) * 20, z: p.z + Math.cos(I.aim) * 20, vx: 0, vz: 0, y: null };
        p.state = 'attack'; p.kind = 'throw'; p.stateT = 0; p.rate = 1; p.struck = false; p.victim = null; p.ammo--; p.stamina = Math.max(0, p.stamina - 10);
        this.events.push({ type: 'throw', a: p });
      }
      else if (I.attack && p.stamina > 8) { p.state = 'chamber'; p.stateT = 0; p.kind = I.attackDir; p.charge = 1; }
      I.throw = false;
    }

    const moving = Math.hypot(I.mx, I.mz) > 0.05;
    let max = I.sprint && p.stamina > 5 && p.state === 'idle' ? 5.0 : 3.1;
    if (p.state === 'guard' || p.state === 'chamber') max = 1.8; else if (p.state === 'attack') max = 1.5; else if (p.state === 'hit' || p.state === 'stagger') max = 0.5;
    const gx = p.x + I.mx * 4, gz = p.z + I.mz * 4;
    const fighting = p.state !== 'idle';
    const face = fighting || !moving ? I.aim : Math.atan2(I.mx, I.mz);
    // forward = +1 when moving the way the body faces; lets the view play the stride backwards when backing off
    p.forward = moving ? Math.cos(wrap(Math.atan2(I.mx, I.mz) - p.yaw)) : 1;
    this.move(p, moving ? gx : p.x, moving ? gz : p.z, max, moving || fighting ? face : p.yaw, dt, 0.01);
    if (fighting) p.yaw = wrap(p.yaw + clamp(wrap(I.aim - p.yaw), -10 * dt, 10 * dt));
    p.x = clamp(p.x, -140, 140); p.z = clamp(p.z, -140, 140);
  }

  // ---------- outcome ----------
  /** The player's side quits the field. */
  withdraw() { if (!this.result) { this.result = 'defeat'; this.withdrawn = true; this.events.push({ type: 'result', result: 'defeat' }); } }

  checkResult() {
    if (this.result) return;
    let rome = 0, gaul = 0;
    for (const u of this.units) if (!u.routed && u.alive > 0) { if (u.team === TEAM.ROME) rome++; else gaul++; }
    if (gaul === 0) { this.result = 'victory'; this.events.push({ type: 'result', result: 'victory' }); }
    else if (rome === 0) { this.result = 'defeat'; this.events.push({ type: 'result', result: 'defeat' }); }
  }

  count(team) {
    let n = 0, start = 0, morale = 0, units = 0;
    for (const u of this.units) if (u.team === team) { start += u.start; if (!u.routed) { n += u.alive; morale += u.morale; units++; } }
    return { alive: n, start, morale: units ? morale / units : 0 };
  }
}

/** The opening scenario: three centuries against four warbands across a shallow dip. */
export function standardBattle(opts = {}) {
  const b = new Battle(opts);
  const R = TEAM.ROME, G = TEAM.GAUL;
  const names = ['I Century', 'II Century', 'III Century'];
  for (let i = 0; i < 3; i++) b.addUnit({ team: R, name: names[i], type: 'legionary', count: 40, cols: 10, x: (i - 1) * 12.5, z: -26, facing: 0 });
  b.addPlayer(0, -22.5, 0);
  const bands = ['Arverni warband', 'Aedui warband', 'Sequani warband', 'Helvetii warband'];
  for (let i = 0; i < 4; i++) {
    const u = b.addUnit({ team: G, name: bands[i], type: 'tribesman', fury: true, count: 42, cols: 11, x: (i - 1.5) * 14, z: 52 + (i % 2) * 3, facing: Math.PI, spacing: 1.15, rankSpacing: 1.35, loose: 0.7, mix: { type: 'noble', chance: 0.14 } });
    u.wake = 7 + i * 0.8;
  }
  return b;
}
