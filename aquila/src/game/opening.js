// How a battle opens and closes: before it, three looks at the field (over his own men, along the enemy's front rank, along
// his own) with the names of the place and the two armies; after it, the view comes round to him among his men. Time stands
// still in the first, except that men and horses breathe. Any key, click or tap moves on.
import { TEAM } from '../battle/sim.js';

const ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k, clamp = (v) => Math.max(0, Math.min(1, v));
const middle = (list) => { let x = 0, y = 0, z = 0; for (const a of list) { x += a.x; y += a.y; z += a.z; } const n = list.length || 1; return { x: x / n, y: y / n, z: z / n }; };

/** The words across the picture, and the dark bars above and below it. */
export class Staging {
  constructor() {
    const el = this.el = document.createElement('div'); el.id = 'staged'; el.hidden = true;
    el.innerHTML = '<i></i><i></i><div class="words"><b></b><span></span></div>'; document.body.append(el);
    this.words = el.querySelector('.words'); this.name = el.querySelector('b'); this.line = el.querySelector('span');
  }
  /** where: 'middle' for the name of the place, 'low' for an army, 'end' for how it came out. */
  say(name, line = '', where = 'middle', colour = '') {
    this.el.hidden = false; this.name.textContent = name; this.line.textContent = line; this.words.style.setProperty('--of', colour || 'var(--gold)');
    this.words.className = 'words'; void this.words.offsetWidth; this.words.className = `words on ${where}`;
  }
  bars(on) { this.el.hidden = false; requestAnimationFrame(() => this.el.classList.toggle('on', on)); }
  clear() { this.el.hidden = true; this.el.classList.remove('on'); this.words.className = 'words'; }
}

export class Opening {
  /** name, line: the place and what is said of it; colours: of the two sides; ground(x, z): the height a camera has to clear. */
  constructor({ battle, name, line, colours = [], ground, staging, then }) {
    Object.assign(this, { battle, ground, staging, then }); this.t = 0; this.i = -1; this.v = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, fov: 50, near: 0, blur: 0 };
    const of = (t) => battle.units.filter((u) => u.team === t && u.alive > 0 && !u.mates), men = (t) => Math.round(battle.agents.filter((a) => a.team === t && !a.dead).length * (battle.scale || 1)).toLocaleString('en');
    const A = middle(battle.agents.filter((a) => a.team === TEAM.ROME)), B = middle(battle.agents.filter((a) => a.team === TEAM.GAUL)), d = Math.hypot(B.x - A.x, B.z - A.z) || 1;
    this.f = { x: (B.x - A.x) / d, z: (B.z - A.z) / d }; // the way his own army faces
    const chief = battle.chief, line2 = (t) => (t === TEAM.GAUL ? `${men(t)} men${chief?.name ? `, under ${chief.name}` : ''}` : `${men(t)} men, and you`);
    const [one, two] = [this.along(of(TEAM.GAUL), -1, chief), this.along(of(TEAM.ROME), 1, null)];
    this.shots = [{ long: 5, at: this.over(A, B, d), say: [name, line, 'middle'] }, one && { long: 3.7, at: one, say: [battle.sides[1], line2(TEAM.GAUL), 'low', colours[1]] }, two && { long: 3.5, at: two, say: [battle.sides[0], line2(TEAM.ROME), 'low', colours[0]] }].filter(Boolean);
    this.ask = (e) => { if (e.type === 'pointerdown' || !/^(Escape|F\d+|Alt|Control|Meta|Shift)/.test(e.key)) this.asked = true; }; for (const k of ['pointerdown', 'keydown']) window.addEventListener(k, this.ask, true); // (whether or not the mouse has been handed over yet)
    staging.bars(true); this.next();
  }
  /** Down over the heads of his own men, towards the enemy. */
  over(A, B, d) {
    const { f } = this, walled = this.battle.rampart && this.battle.home === TEAM.ROME, up = walled ? this.battle.rampart.H + 3 : 0, side = 9;
    return (k) => {
      const e = ease(k), back = mix(walled ? 24 : 34, walled ? 14 : 17, e), s = mix(side, side - 7, e), V = this.v;
      V.x = A.x - f.x * back - f.z * s; V.z = A.z - f.z * back + f.x * s; V.y = this.ground(V.x, V.z) + up + mix(15, 6.2, e);
      const far = mix(0.35, 0.75, e); V.lx = mix(A.x, B.x, far); V.lz = mix(A.z, B.z, far); V.ly = this.ground(V.lx, V.lz) + mix(0, 3.4, e); V.fov = 50; V.near = 0; V.blur = 0;
    };
  }
  /** Along a front rank, close to it: of the unit in the middle of the line, or the one its commander stands with. way: 1 for a line that faces as he does, -1 for one that faces him. */
  along(units, way, chief) {
    if (!units.length) return null; const { f, battle } = this, fx = f.x * way, fz = f.z * way, px = fz, pz = -fx;
    const mid = middle(units.map((u) => middle(u.agents.filter((a) => !a.dead)))), foot = units.filter((u) => !u.bow && !u.mounted && u.alive > 6), from = foot.length ? foot : units;
    const c = chief && !chief.dead ? chief : null, U = c && units.includes(c.unit) ? c.unit : from.map((u) => [u, middle(u.agents)]).sort((a, b) => Math.hypot(a[1].x - mid.x, a[1].z - mid.z) - Math.hypot(b[1].x - mid.x, b[1].z - mid.z))[0][0];
    const list = U.agents.filter((a) => !a.dead && !a.gone), m = middle(list), out = list.map((a) => (a.x - m.x) * fx + (a.z - m.z) * fz).sort((a, b) => b - a), front = out[Math.floor(out.length * 0.12)] || 0;
    const high = list.some((a) => a.mounted) ? 2 : 1.45, wide = Math.min(7, Math.max(2.5, ...list.map((a) => Math.abs((a.x - m.x) * px + (a.z - m.z) * pz)))), aloft = m.y > this.ground(m.x + fx * 14, m.z + fz * 14) + 2.5, off = aloft ? 12 : list[0].mounted ? 6.4 : 4.6;
    const at = c ? { x: c.x, z: c.z } : { x: m.x + fx * front, z: m.z + fz * front };
    return (k) => {
      const e = mix(k, ease(k), 0.6), s = mix(-wide, wide * 0.25, e), V = this.v; // (he is passed from one side to the other, looked at a little aslant)
      V.x = at.x + fx * (off - e * 0.7) + px * s; V.z = at.z + fz * (off - e * 0.7) + pz * s; V.y = aloft ? m.y + 0.6 - 1.2 * (1 - e) : Math.max(this.ground(V.x, V.z) + 0.6, m.y + high + 0.2 - 0.35 * e);
      const s2 = s + 2.2 - e * 1.9; V.lx = at.x + px * s2; V.lz = at.z + pz * s2; V.ly = m.y + high - 0.1; V.fov = aloft ? 32 : 38; V.near = Math.hypot(V.lx - V.x, V.lz - V.z); V.blur = aloft ? 0 : 0.007;
    };
  }
  next() { this.i++; this.t = 0; const S = this.shots[this.i]; if (!S) { this.end(); return; } this.cut = true; this.staging.say(...S.say); }
  end() { if (this.over_) return; this.over_ = true; this.drop(); this.staging.clear(); this.then(); }
  drop() { for (const k of ['pointerdown', 'keydown']) window.removeEventListener(k, this.ask, true); }
  get done() { return !!this.over_; }
  step(dt, skip) {
    if (this.done) return; this.t += dt; if ((skip || this.asked) && (this.i > 0 || this.t > 0.12)) { this.end(); return; }
    if (this.t >= this.shots[this.i].long) this.next();
  }
  /** Where to look from now: { x, y, z, lx, ly, lz, fov, near, blur }. */
  view() { const S = this.shots[this.i]; if (S) S.at(clamp(this.t / S.long)); return this.v; }
}

/** How far round to come to see his face with the fewest men and horses in the way. */
export function clearest(battle, p, yaw, dist) {
  let best = 2.55, few = 1e9;
  for (const s of [2.55, -2.55, 2.1, -2.1, 3, -3, 1.7, -1.7]) {
    const x = -Math.sin(yaw + s), z = -Math.cos(yaw + s); let n = Math.abs(Math.abs(s) - 2.55) * 0.5;
    battle.near(p.x, p.z, dist + 2.5, (a) => { if (a === p || a.gone || a.dead) return; const dx = a.x - p.x, dz = a.z - p.z, on = dx * x + dz * z, off = Math.abs(dx * z - dz * x), wide = 0.5 + (a.mounted ? 1.3 : 0.35) + Math.max(0, on) * 0.14; if (on > 0.3 && on < dist + 1.5 && off < wide) n += 1 + (on > dist * 0.5 ? 1.5 : 0); });
    if (n < few) { few = n; best = s; }
  }
  return best;
}

/** How the view leaves him once it is over: round to his face and down, if he won; up and away from where he lies, if he did not. */
export function closing(E, V, p, won) {
  const k = ease(clamp(E.t / 4.2));
  if (p.dead) { V.dist += 7 * k; V.pitch += 0.2 * k; return V; }
  V.yaw += (won ? E.swing ?? 2.55 : 0.5) * k; V.pitch = mix(V.pitch, won ? (p.mounted ? -0.04 : 0.03) : 0.34, k); V.dist = mix(V.dist, won ? (p.mounted ? 5.4 : 3.3) : 7.5, k); V.side = mix(V.side, won ? -0.75 : 0, k);
  return V;
}
