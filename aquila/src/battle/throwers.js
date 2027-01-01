// The besiegers' stone-throwers: a single arm, sprung in twisted cord, that is wound down by hand and lobs a stone as heavy as a child at the
// wall. They stand behind the line the assault starts from and are worked by three men each, or by the player. What a stone does when it gets
// there is decided here too: battlements go, and the cover with them; men near by go down; a bolt-thrower is smashed on its tower; the gate
// is shaken. Rules only: nothing here is drawn (see world/engines.js for the machine, world/scars.js for the wall afterwards).
import { gapAt, merlonAt, wallTop } from './rampart.js';
import { outOf } from './houses.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * pace: how fast a stone goes over the ground (so how high it must be lobbed), and the least and most seconds it is in the air; near, far: how near and how far it can be thrown.
 * wind: seconds three men take to wind it; help: how many hands the player is worth, brisk: how much faster than three it can go; turn: how fast it is heaved round, and the most it can be turned.
 * miss: how wide and how long or short the crew throw, in metres, and the player. hit: how near the stone a man must be to take the whole of it, blast: and to take any.
 * harm: what it does to him; gate: and to the gate; safe: the crew do not throw where their own side stand nearer than this.
 * crew: when they look for men to fill an empty place, and from how far; flee: with an enemy nearer than this they leave it and fight; skip: how often a stone that meets open ground bounds on.
 */
export const STONE = { pace: 19, least: 2.1, most: 4.8, near: 24, far: 98, wind: 24, help: 3, brisk: 1.9, turn: 0.35, most_turn: 1.05, miss: [1.7, 2.1], mine: [0.5, 0.6], hit: 0.7, blast: 2.1, harm: 110, shock: 0.8, gate: 6, gun: 7, safe: 10, from: 42, flee: 6, skip: 0.6, load: 16 };
const G = 9.8, MEN = 3;

export class Throwers {
  constructor(battle) {
    this.b = battle; this.R = battle.rampart; this.list = this.R.throwers;
    this.list.forEach((T, i) => Object.assign(T, { crew: new Array(MEN).fill(null), hands: 0, t: 5 + i * 7, fill: 0, mark: null, look: 0, by: null, loosed: 9, yaw: this.to, z: this.Z(T.d) }));
  }
  Z(d) { const t = this.b.town; return t.front + d * t.side; }
  /** Which way the wall lies from them. */
  get to() { return this.b.town.side > 0 ? 0 : Math.PI; }
  /** Whose they are: the side that does not hold the town. */
  get side() { return this.b.home === 1 ? 0 : 1; }
  say(type, more) { this.b.events.push({ type, ...more }); }
  live(T) { return !T.burning && T.stones > 0; }

  step(dt) {
    const b = this.b, p = b.player;
    for (const T of this.list) {
      T.loosed += dt;
      if (T.burning) { T.burn += dt; if (T.burn > 14 && !T.burnt) { T.burnt = true; this.say('burnt', { kind: T.kind, team: this.side, x: T.x, z: T.z }); } continue; }
      let hands = 0;
      for (let k = 0; k < MEN; k++) {
        const a = T.crew[k]; if (!a) continue;
        if (a.dead || a.gone || a.routing || a.yielded || a.piece !== T) { if (a.piece === T) a.piece = null; T.crew[k] = null; T.fill = Math.max(T.fill, 6); } else if (a.served) hands++;
      }
      if (T.heat > 0) T.heat = Math.max(0, T.heat - dt * (0.004 + 0.004 * hands));
      if ((T.fill -= dt) <= 0) { T.fill = b.time < 1 ? 0 : 2; this.man(T); }
      const mine = !!p && p.piece === T && !p.dead; if (mine) hands += STONE.help;
      T.hands = hands; if (!hands || T.stones <= 0) { T.mark = null; continue; }
      T.t = Math.max(0, T.t - dt * Math.min(STONE.brisk, hands / MEN));
      if (b.result && !mine) continue;
      let to = null;
      if (mine) { to = b.input.mark; T.mark = null; }
      else {
        if (T.mark && !this.good(T.mark)) T.mark = null;
        if (!T.mark && T.t < 7 && b.time > T.look) { T.look = b.time + 1; T.mark = this.choose(T); }
        to = T.mark;
      }
      if (!to) continue;
      const want = Math.atan2(to.x - T.x, to.z - T.z), rate = STONE.turn * (mine ? 1.8 : 1) * dt;
      T.yaw = wrap(this.to + clamp(wrap(T.yaw + clamp(wrap(want - T.yaw), -rate, rate) - this.to), -STONE.most_turn, STONE.most_turn));
      if (T.t > 0 || Math.abs(wrap(want - T.yaw)) > 0.03 || (mine && !(b.input.attack || b.input.strike > 0))) continue;
      this.loose(T, to, mine);
    }
  }

  /** Away it goes, at (to.x, to.y, to.z), near enough. */
  loose(T, to, mine) {
    const b = this.b, off = mine ? STONE.mine : STONE.miss, r = () => b.rand() + b.rand() - 1, dx = to.x - T.x, dz = to.z - T.z, far = Math.hypot(dx, dz) || 1, reach = clamp(far, STONE.near, STONE.far), side = r() * off[0], along = r() * off[1];
    const ux = dx / far, uz = dz / far, tx = T.x + ux * (reach + along) - uz * side, tz = T.z + uz * (reach + along) + ux * side, y0 = b.heightAt(T.x, T.z) + 2.7, D = Math.hypot(tx - T.x, tz - T.z), S = clamp(D / STONE.pace, STONE.least, STONE.most);
    b.missiles.push({ rock: true, x: T.x, y: y0, z: T.z, vx: (tx - T.x) / S, vz: (tz - T.z) / S, vy: (to.y - y0 + 0.5 * G * S * S) / S, t: 0, T: S, by: mine ? b.player : null, team: this.side, spin: b.rand() * 6, skips: 0 });
    T.stones--; T.t = STONE.wind; T.loosed = 0; T.mark = null; if (mine) b.input.strike = 0;
    this.say('heave', { team: this.side, mine, x: T.x, z: T.z, left: T.stones });
  }

  // ---------- the crew ----------
  /** Nobody on their own side within r of there. */
  clear(x, z, r) { let ok = true; this.b.near(x, z, r, (a) => { if (a.team === this.side && !a.dead && !a.gone) ok = false; }); return ok; }
  good(m) { return m.gun ? !m.gun.broken && this.clear(m.x, m.z, STONE.safe) : m.gate ? !this.R.gaps[0].open && this.clear(m.x, m.z, STONE.safe) : this.b.time < m.till && this.clear(m.x, m.z, STONE.safe); }
  /** What they throw at: a bolt-thrower that can hurt them before anything, then whatever stretch of wall has most men on it, or the gate if there is no ram to see to it; and never where their own men are. */
  choose(T) {
    const b = this.b, R = this.R; let best = null, bs = 0;
    const offer = (score, m) => { if (score > bs && this.clear(m.x, m.z, STONE.safe)) { bs = score; best = m; } };
    for (const s of R.scorpions) if (!s.broken && s.bolts > 0) offer(STONE.gun * (0.25 + b.rand()), { gun: s, x: s.x, z: this.Z(s.d), y: b.heightAt(s.x, this.Z(s.d)) + s.y + 0.4 });
    if (!R.gaps[0].open && !R.camp && !R.engines.some((E) => E.kind === 'ram' && !E.burning)) offer(3.2 * (0.5 + b.rand()), { gate: true, x: 0, z: this.Z(R.face), y: b.heightAt(0, this.Z(R.face)) + 1.9 });
    for (let k = 0; k < 18; k++) {
      const a = b.agents[Math.floor(b.rand() * b.agents.length)]; if (a.team !== b.home || a.dead || a.gone || a.routing || a.aloft || !a.in || a.y - b.heightAt(a.x, a.z) < 1) continue;
      let n = 0; b.near(a.x, a.z, 2.3, (o) => { if (o.team === b.home && !o.dead) n++; });
      offer(n * (0.6 + 0.6 * b.rand()), { x: a.x, z: this.Z(R.face + 0.3), y: b.heightAt(a.x, this.Z(R.face)) + R.H + 0.75, till: b.time + 9 });
    }
    return best;
  }
  /** Finds men for the empty places: at the start they are at it already, out of the company farthest back; later whoever is near and has nothing to do. */
  man(T) {
    const b = this.b, early = b.time < 1; if (!early && this.list.length && b.inside?.n > 20) return;
    for (let k = 0; k < MEN; k++) {
      if (T.crew[k]) continue;
      let best = null, bd = early ? 1e9 : STONE.from ** 2;
      for (const a of b.agents) {
        if (a.team !== this.side || a.dead || a.gone || a.routing || a.yielded || a.isPlayer || a.mounted || a.beast || a.bearer || a.mate || a.chief || a.st.bow || a.piece || a.crew || a.bear != null || a.in || a.climb > 0 || a.ladder != null || !a.unit) continue;
        if (!early && (a.target || a.state !== 'idle' || a.unit.engaged)) continue;
        const d2 = early ? Math.hypot(a.x - T.x, a.z - T.z) + 2 * b.depth(a.unit.anchor.z) - a.slot * 0.2 + 1e4 : (a.x - T.x) ** 2 + (a.z - T.z) ** 2;
        if (d2 < bd) { bd = d2; best = a; }
      }
      if (!best) { T.fill = 4; return; }
      T.crew[k] = best; best.piece = T; best.post = k; best.slot = 900 + k; best.target = null; best.served = early;
      if (early) { const w = this.post(T, k); best.x = w.x; best.z = w.z; best.yaw = T.yaw; }
    }
  }
  /** Where they stand: 0 and 1 side by side behind it at the windlass, 2 by the heap of stones; 3, the player, at the windlass in place of 0. */
  post(T, k) {
    const o = this._o || (this._o = { x: 0, z: 0 }), s = Math.sin(T.yaw), c = Math.cos(T.yaw), mine = this.b.player?.piece === T, back = k === 2 ? 0.5 : k === 0 && mine ? 1.1 : 2.52, side = k === 2 ? 1.75 : k === 0 && mine ? -1.7 : k === 1 ? 0.42 : -0.42;
    o.x = T.x - s * back + c * side; o.z = T.z - c * back - s * side; return o;
  }
  /** One of them, for an instant: to his place and at his work. False if he has better things to do. */
  tend(a, dt) {
    const b = this.b, T = a.piece, w = this.post(T, a.isPlayer ? 3 : a.post), dx = w.x - a.x, dz = w.z - a.z, d = Math.hypot(dx, dz);
    if (!a.isPlayer) {
      if (T.burning || T.stones <= 0) return this.quit(a);
      if (a.think <= 0) { a.think = 0.4; let foe = false; b.near(a.x, a.z, STONE.flee, (o) => { if (o.team !== a.team && !o.dead && !o.gone && !o.routing && !o.yielded) foe = true; }); if (foe) return this.quit(a); }
      if (a.state !== 'idle') { b.advanceState(a, dt); return true; }
      if (d > 1.4 && !a.served) { b.move(a, w.x, w.z, 3.4, Math.atan2(dx, dz), dt, 0.1); return true; } // (on his way there)
      a.served = true;
    }
    const go = Math.min(1, (2.6 * dt) / (d || 1)); a.x += dx * go; a.z += dz * go; a.vx = a.vz = 0; a.speed = 0;
    const face = a.post === 2 && !a.isPlayer ? T.yaw - 1.2 : T.yaw; a.yaw = wrap(a.yaw + clamp(wrap(face - a.yaw), -5 * dt, 5 * dt));
    if (a.isPlayer) return true;
    if (d > 0.25) { b.setAnim(a, 'walk', a.animT); a.animT += dt; } else if (a.post < 2 && T.t > 0.4) { b.setAnim(a, 'serve', a.post * 0.4); a.animT += dt; } else { b.setAnim(a, 'stand', a.animT); a.animT += dt; }
    return true;
  }
  quit(a) { const T = a.piece; a.piece = null; a.served = false; if (T) { const k = T.crew.indexOf(a); if (k >= 0) T.crew[k] = null; T.fill = Math.max(T.fill, 8); } return false; }
  /** It has burnt, or is burning: nobody stays by it. */
  desert(T) { for (const a of T.crew) if (a) this.quit(a); if (this.b.player?.piece === T) this.leave(this.b.player); }

  // ---------- the player ----------
  offer(p) {
    if (p.piece) return { what: 'unpiece', text: 'Leave stone-thrower' };
    if (p.team !== this.side || p.in || p.mounted || p.work || p.ladder != null || p.climb > 0 || p.shove) return null;
    const T = this.list.find((t) => !t.burning && Math.hypot(p.x - t.x, p.z - t.z) < 3.7); return T ? { what: 'piece', T, text: 'Work stone-thrower' } : null;
  }
  take(p, T) {
    this.b.walls.busy(p); p.piece = T; T.by = p; T.mark = null; p.mountWait = 0.4; p.yaw = T.yaw; this.away = 0; if (T.t > STONE.wind * 0.6) T.t = STONE.wind * 0.6;
    this.say('piece', { up: true, left: T.stones });
  }
  leave(p) { const T = p.piece; p.piece = null; if (T) T.by = null; p.vx = p.vz = 0; p.mountWait = 0.4; this.say('piece', { up: false }); }
  /** His turn while he is at it: it follows his eye, the attack button looses it, and E or walking off leaves it. */
  turn(p, dt) {
    const b = this.b, I = b.input, down = I.mount && p.mountWait <= 0; p.mountWait -= dt; I.mount = I.call = I.throw = false;
    if (p.state === 'hit' || p.state === 'stagger') b.advanceState(p, dt); else p.state = 'idle';
    p.stamina = Math.min(100, p.stamina + 11 * p.worth.breath * dt); this.away = Math.hypot(I.mx || 0, I.mz || 0) > 0.5 ? (this.away || 0) + dt : 0;
    if (down || this.away > 0.3) return this.leave(p);
    this.tend(p, dt);
  }

  // ---------- the stone ----------
  /** Where this one has got to. True if that is the end of it. */
  fly(m, dt) {
    const b = this.b, R = this.R, d = b.depth(m.z), was = m.pd ?? d, face = R.face, x = m.x; m.pd = d;
    const hit = (what, more) => { this.say('rock', { what, team: m.team, mine: !!m.by, x: m.x, y: m.y, z: m.z, vx: m.vx, vz: m.vz, ...more }); return true; };
    if (R.stone) {
      // the towers, those of the gate and those along the wall
      for (const K of R.blocks) {
        const own = Math.abs(K.x) < R.gate + 4, T = own ? R.towers.find((t) => t.x === K.x) : null, mid = own ? 0.4 : 0, e = own ? 2.9 : 2.7, top = own ? 10.2 : 8.6;
        if (Math.abs(x - K.x) >= e || d < mid - e || d > mid + e) continue;
        const h = m.y - b.heightAt(K.x, this.Z(mid)); if (h > top + 0.95) continue;
        if (was < mid - e && h < top - 0.1) { this.mar(m.x, h, mid - e); m.z = this.Z(mid - e); return hit('wall'); }
        this.smash(m, m.x, m.y, m.z, top > 0 && T); const s = T?.gun;
        if (s && !s.broken && Math.hypot(m.x - s.x, d - s.d) < 1.9) { s.broken = true; s.bolts = 0; s.mark = null; return hit('gun'); }
        return hit('tower');
      }
    }
    if (was < face && d >= face) {
      const f = (face - was) / (d - was), y = m.y - m.vy * dt * (1 - f), zf = this.Z(face), h = y - b.heightAt(x, zf), gate = R.gaps[0], at = Math.abs(x) < R.gate + 0.3;
      if (at && !R.camp) {
        if (h < (R.stone ? 4.3 : 3.3)) { if (!gate.open) { m.y = y; m.z = zf; b.charGate(STONE.gate * (0.8 + 0.4 * b.rand())); return hit('gate', { left: Math.max(0, gate.hp / gate.full) }); } }
        else if (h < (R.stone ? 8.5 : 4.2)) { m.y = y; m.z = zf; if (R.stone) this.mar(x, h, face - 0.25); return hit(R.stone ? 'wall' : 'logs'); }
      } else if (!gapAt(R, x, 0)) {
        const top = (R.stone ? R.H : 2.5) * wallTop(R, x), c = merlonAt(R, x), up = c && !c.down ? 0.95 : 0;
        if (h < top + up) {
          m.y = y; m.z = zf;
          if (h < top - 0.45) { if (R.stone) this.mar(x, h, face); return hit(R.stone ? 'wall' : 'logs'); }
          const gone = []; for (const o of R.merlons) if (!o.down && Math.abs(o.x - x) < o.w / 2 + 0.3) { o.down = true; o.at = b.time; gone.push(o); } R.fallen = (R.fallen || 0) + gone.length;
          this.smash(m, x, b.surface(x, this.Z(R.d0 + 0.8)), this.Z(R.d0 + 0.8)); return hit('merlon', { n: gone.length });
        }
      }
    }
    if (b.houses) { const g = b.surface(m.x, m.z); if (m.y < g + 9) { const o = b.houses.by(m.x, m.z).find((q) => m.y < q.y + q.h && outOf(q, m.x, m.z)); if (o) return hit('roof'); } }
    const ground = b.surface(m.x, m.z); if (m.y > ground + 0.2) return false;
    this.smash(m, m.x, ground, m.z);
    const v = Math.hypot(m.vx, m.vz); if (m.skips < 2 && v > 7 && m.y - b.heightAt(m.x, m.z) < 0.6 && b.rand() < STONE.skip) { hit('ground', { skip: true }); m.skips++; m.y = ground + 0.22; m.vy = 2.2 + 1.6 * b.rand(); m.vx *= 0.5; m.vz *= 0.5; return false; } // (it bounds on through whoever is behind)
    return hit(R.stone && ground - b.heightAt(m.x, m.z) > 2 && d < R.d1 + 0.5 ? 'deck' : 'ground'); // (on the walkway of a stone wall there is no earth to throw up)
  }
  /** It has marked the face of the wall, at this height and this far out. */
  mar(x, y, d) { const S = this.R.scars; S.push({ x, y, d, k: 0.7 + 0.5 * this.b.rand() }); this.R.marred = (this.R.marred || 0) + 1; if (S.length > 90) S.shift(); }
  /** Everybody near where it lands, of whichever side. */
  smash(m, x, y, z, tower) {
    const b = this.b, hitBy = m.by; let own = 0, n = 0;
    b.near(x, z, STONE.blast, (a, d2) => {
      if (a.dead || a.gone || a.yielded || (m.done || (m.done = [])).includes(a)) return; if (Math.abs(a.y - y) > (tower ? 3 : 2)) return;
      m.done.push(a); const d = Math.sqrt(d2), full = d < STONE.hit, k = full ? 1 : 0.3 * (1 - (d - STONE.hit) / (STONE.blast - STONE.hit)); if (!full && b.rand() > 0.6) return;
      const dmg = STONE.harm * k * (0.8 + 0.5 * b.rand()) * (1 - a.st.armour * 0.15) * (a.isPlayer ? 0.42 : 1); if (a.unit) a.unit.shock += STONE.shock * (full ? 1 : 0.3);
      if (a.beast) return b.herd.hurt(a, hitBy, dmg * 1.6, 'front', 'stone');
      a.hp -= dmg; a.lastHitBy = hitBy; this.say('wound', { a: null, b: a, dmg, side: 'front', kind: 'throw', missile: true, stone: true, dx: m.vx, dz: m.vz });
      if (a.hp <= 0) { const foe = a.team !== m.team; b.kill(a, foe ? hitBy : null, 'front', 'stone'); if (foe) n++; else own++; }
      else if (a.state !== 'attack' || a.isPlayer) { a.state = full || k > 0.25 ? 'stagger' : 'hit'; a.stateT = 0; b.setAnim(a, a.state, 0); }
    });
    if (hitBy && own) this.say('ownmen', { n: own });
  }
}
