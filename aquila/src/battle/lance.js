// The player's cavalry spear. He carries it in the saddle only: on foot he has his sword, and takes it up again when he
// mounts. Drawn back and let go it is a long thrust; held back while the horse is moving well, it comes down level under
// his arm, and the first man it meets takes the weight of the horse behind it. Shafts break, and he has one to spare.
// Nothing here happens in a battle where he has not been given one (see Battle.arm), so the rules without it are as they were.

export const LANCE = {
  shafts: 2, swap: 0.55, // how many he starts with; seconds to change weapons
  pace: 4.8, ready: 0.32, reach: 3.25, wide: 0.5, swing: 0.6, across: 0.22, // couched: how fast the horse must go (m/s), how long the arm must have been back, how far off the point is, how near its line a man must be, how far out to his right it can be pointed, and how far across the horse's neck
  harm: 190, tire: 5, checks: 0.86, stopped: 0.5, // what it does at the gallop; what holding it level costs in wind each second; how much of its speed the horse keeps
  thrust: 0.95, arc: 0.3, near: 1.35, cramped: 0.45, horse: 1.3, worth: 1.12, after: 0.16, // by hand: how much further it reaches than a sword, how true it must be aimed, inside what distance it is a nuisance to its owner, and how much longer he takes over the next
  snaps: 0.16, blocked: 0.34, prods: 0.02, // how often a shaft breaks: in a man, on a shield, in an ordinary thrust
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Horsemen who carry spears, meeting other horsemen at the gallop. wide: how far off his line the point still finds a man; again: seconds before he has another chance at it. */
export const TILT = { pace: 5.4, reach: 3, wide: 0.85, harm: 48, player: 36, cost: 30, again: 9, breath: 2.5, shield: 0.8 };
/** A trooper with his spear down rides at the first enemy horseman on his line. A shield turned to him in time will take it. */
export function tilt(b, a) {
  if (b.time - (a.tilted ?? -99) < TILT.again) return;
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw); let m = null, bd = TILT.reach;
  b.near(a.x + s * 1.7, a.z + c * 1.7, 2, (o) => {
    if (!o.mounted || o.beast || o.team === a.team || o.dead || o.gone || b.time - (o.jousted ?? -99) < TILT.breath) return;
    const dx = o.x - a.x, dz = o.z - a.z, along = dx * s + dz * c;
    if (along > 0.8 && along < bd && Math.abs(dx * c - dz * s) < TILT.wide) { m = o; bd = along; }
  });
  if (!m) return;
  a.tilted = m.jousted = b.time;
  const from = Math.abs(wrap(Math.atan2(a.x - m.x, a.z - m.z) - b.look(m))), side = from < 1.25 ? 'front' : from < 2.3 ? 'flank' : 'rear';
  const power = clamp((a.speed + (side === 'front' ? Math.max(0, m.speed) * 0.4 : 0)) / 9.4, 0.5, 1.25) * (b.ground ? b.ground.weight(a) : 1);
  const blocked = m.isPlayer ? m.state === 'guard' && from < 1.6 : side === 'front' && !m.routing && m.state !== 'stagger' && b.rand() < m.st.guard * TILT.shield;
  b.events.push({ type: 'lance', what: blocked ? 'turned' : 'struck', a, b: m, power });
  a.speed *= 0.8;
  if (blocked) {
    m.stamina = Math.max(m.isPlayer ? 6 : 10, m.stamina - TILT.cost * power * (m.isPlayer ? m.worth.guard : 1));
    b.events.push({ type: 'block', a, b: m }); if (!m.isPlayer) { m.state = 'block'; m.stateT = 0; b.setAnim(m, 'block', 0); }
    return;
  }
  const harm = (m.isPlayer ? TILT.player : TILT.harm) * power * (0.8 + b.rand() * 0.4) * (1 - m.st.armour * 0.5) * (side === 'rear' ? 1.3 : 1);
  if (m.unit) m.unit.shock += 0.35 * power;
  m.hp -= harm; m.lastHitBy = a; m.speed *= 0.6;
  b.events.push({ type: 'wound', a, b: m, dmg: harm, side, kind: 'thrust' });
  if (m.hp <= 0) b.kill(m, a, side, 'lance'); else { m.state = 'hit'; m.stateT = 0; b.setAnim(m, 'hit', 0); }
}

const b0 = (t) => t > 0 && t < 1.2; // how long a change he asked for in the middle of a blow is remembered
export class Lance {
  constructor(battle, p, inHand) { this.b = battle; this.p = p; this.left = LANCE.shafts + (p.worth.shafts || 0); this.swapT = 0; this.keeps = inHand; p.lance = inHand && p.mounted; p.couched = false; this.level = 0; }
  say(what, more) { this.b.events.push({ type: 'lance', what, a: this.p, ...more }); }
  /** Changes one weapon for the other. */
  swap() {
    const p = this.p; if (this.swapT > 0 || p.saddling > 0 || (p.state !== 'idle' && p.state !== 'guard' && p.state !== 'chamber')) { this.asked = this.b.time; return; } // (busy: as soon as his hands are free)
    this.asked = -9;
    if (!p.lance) { if (!p.mounted) return this.say('foot'); if (!this.left) return this.say('none'); }
    p.lance = this.keeps = !p.lance; p.couched = false; this.swapT = LANCE.swap; if (p.state === 'chamber') p.state = 'idle'; this.say(p.lance ? 'spear' : 'sword');
  }
  /** Where the point is aimed, as near to where he is looking as the horse's neck allows. */
  line() { const p = this.p; return p.yaw + clamp(wrap(this.b.input.aim - p.yaw), -LANCE.swing, LANCE.across); }
  /** Before the player's own turn: true while his hands are too busy changing over to fight. */
  step(dt) {
    const p = this.p; this.swapT = Math.max(0, this.swapT - dt);
    if (b0(this.b.time - this.asked) && p.mounted && p.state === 'idle' && this.swapT <= 0) this.swap();
    if (!p.mounted) { p.lance = p.couched = false; return; }
    if (this.off && !(p.saddling > 0)) { this.off = false; if (this.keeps && this.left) { p.lance = true; this.swapT = LANCE.swap; } } // back in the saddle, he takes it up again
    const at = p.lance && p.state === 'chamber' && p.kind !== 'throw' && p.stateT > LANCE.ready && p.speed > (p.couched ? LANCE.pace - 0.8 : LANCE.pace) && p.stamina > 3 && Math.abs(wrap(this.b.input.aim - p.yaw)) < (p.couched ? 1.5 : 1.1);
    if (at !== p.couched) { p.couched = at; if (at) this.say('couched'); }
    if (at) { p.stateT = Math.min(p.stateT, 2); p.stamina = Math.max(0, p.stamina - LANCE.tire * p.worth.wind * dt); this.run(); }
  }
  /** The point goes forward with the horse: whoever is first on its line has it. */
  run() {
    const p = this.p, b = this.b, a = this.line(), s = Math.sin(a), c = Math.cos(a); let best = null, bd = LANCE.reach;
    b.near(p.x + s * 1.6, p.z + c * 1.6, b.herd ? 4 : 2.4, (m) => {
      if (m.team === p.team || m.dead || m.gone || m.yielded || m.aloft || Math.abs(m.y - p.y) > 1.6) return;
      if (m.beast) { const g = b.herd.gap(m, p.x + s * 1.6, p.z + c * 1.6) - 0.36; if (g < 0.6 && 1.4 + g < bd) { best = m; bd = 1.4 + g; } return; }
      const dx = m.x - p.x, dz = m.z - p.z, along = dx * s + dz * c, off = Math.abs(dx * c - dz * s) - (m.mounted ? 0.35 : 0);
      if (along > 0.9 && along - (m.mounted ? 0.5 : 0) < bd && off < LANCE.wide) { best = m; bd = along - (m.mounted ? 0.5 : 0); }
    });
    if (best) this.home(best, a);
  }
  home(m, a) {
    const p = this.p, b = this.b, w = p.worth, u = m.unit, G = b.ground, s = Math.sin(a), c = Math.cos(a), pace = p.speed;
    const from = Math.abs(wrap(Math.atan2(p.x - m.x, p.z - m.z) - m.yaw)), side = from < 1.25 ? 'front' : from < 2.3 ? 'flank' : 'rear', meets = m.mounted && side === 'front' ? Math.abs(m.speed) * 0.5 : 0;
    const power = clamp((pace + meets) / 9.4, 0.45, 1.25) * (G ? G.weight(p) : 1);
    let guard = side !== 'front' || m.routing || m.state === 'stagger' || m.state === 'hit' ? 0 : m.st.guard * (0.5 + m.stamina / 200) * (m.state === 'attack' ? 0.4 : 0.8) + (u?.order === 'wall' ? 0.22 : 0);
    if (m.champion) guard = Math.max(guard, 0.35);
    const blocked = b.rand() < guard;
    let harm = LANCE.harm * power ** 1.6 * w.lance * (1 + (w.charge - 1) * 0.5) * (0.88 + b.rand() * 0.24) * (1 - m.st.armour * 0.5) * (side === 'rear' ? 1.25 : 1) * (blocked ? 0.3 : 1);
    if (m.champion) harm *= m.champion.hurt;
    p.state = 'attack'; p.stateT = b.T.thrust.hit; p.rate = 1; p.struck = true; p.stopped = blocked; p.landed = blocked ? 'block' : 'wound'; p.hitch = 0.05; p.couched = false; p.drove = p.stateT; p.kind = 'thrust'; p.animT = p.stateT; this.level = 1;
    p.stamina = Math.max(0, p.stamina - 8 * w.wind); p.speed *= blocked ? LANCE.stopped : m.mounted ? 0.7 : LANCE.checks; m.bumped = b.time;
    this.say(blocked ? 'held' : 'home', { b: m, power, pace });
    if (u) { u.shock += 0.4 * power * (blocked ? 0.5 : 1); if (side !== 'front') { m.flanked = 4; u.shock += 0.2; } }
    if (m.beast) { p.speed *= 0.3; b.events.push({ type: 'wound', a: p, b: m, dmg: harm, side, kind: 'thrust' }); b.herd.hurt(m, p, harm, side, null); return this.strain(LANCE.blocked); }
    m.hp -= harm; m.lastHitBy = p;
    if (blocked) b.events.push({ type: 'block', a: p, b: m }); else b.events.push({ type: 'wound', a: p, b: m, dmg: harm, side, kind: 'thrust' });
    if (m.hp <= 0) { b.kill(m, p, side, 'lance'); if (!m.mounted) { m.sx = s * pace * 0.55; m.sz = c * pace * 0.55; m.hop = 0.15 + 0.22 * power; } }
    else { if (!m.mounted) { m.vx += s * pace * 0.55; m.vz += c * pace * 0.55; } else m.speed *= 0.4; m.stamina = Math.max(4, m.stamina - 30); m.state = 'stagger'; m.stateT = 0; b.setAnim(m, 'stagger', 0); }
    this.strain(blocked ? LANCE.blocked : LANCE.snaps);
  }
  /** What a thrust by hand is worth against this man. */
  prod(b) { const p = this.p, d = this.b.away(p, b); return LANCE.worth * p.worth.lance * (d < LANCE.near ? LANCE.cramped : 1) * (b.mounted ? LANCE.horse : 1); }
  /** The shaft may go. */
  strain(chance) {
    const p = this.p; if (!p.lance || this.b.rand() >= chance * (p.worth.shaft ?? 1)) return;
    this.left--; p.lance = this.keeps = false; p.couched = false; this.swapT = LANCE.swap; this.say('snapped', { left: this.left });
  }
}
