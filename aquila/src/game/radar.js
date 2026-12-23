// A small plan of the field in the corner: every man still in the fight, the wall if there is one, and the way the player
// is looking (always up). From the commander's view it can be pointed at like the ground itself.
import { TEAM } from '../battle/sim.js';

const SIZE = 172, REACH = 92, TAU = Math.PI * 2; // pixels across; metres from the middle to the rim
const INK = { mine: '#e0604c', theirs: '#8db4dc', run: 'rgba(214, 206, 188, 0.5)', me: '#f0cf74' };

export class Radar {
  constructor(el) {
    this.el = el; const k = (this.k = Math.min(2, window.devicePixelRatio || 1));
    el.width = el.height = SIZE * k; this.c = el.getContext('2d'); this.wait = 0; this.x = this.z = this.yaw = 0;
  }
  /** `eye`: { x, z, yaw } in the middle of the plan. `picked`: units to ring. */
  draw(battle, eye, picked, dt) {
    this.x = eye.x; this.z = eye.z; this.yaw = eye.yaw;
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.07;
    const c = this.c, h = SIZE / 2, m = (h - 4) / REACH, s = Math.sin(eye.yaw), o = Math.cos(eye.yaw);
    // (looking along +z the player's right hand is towards -x)
    const at = (x, z) => { const dx = x - eye.x, dz = z - eye.z; return [h - (dx * o - dz * s) * m, h - (dx * s + dz * o) * m]; };
    c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, SIZE, SIZE);
    c.save(); c.beginPath(); c.arc(h, h, h - 2, 0, TAU); c.fillStyle = 'rgba(22, 20, 14, 0.66)'; c.fill(); c.clip();
    c.strokeStyle = 'rgba(233, 226, 208, 0.1)'; c.lineWidth = 1;
    for (const r of [30, 60]) { c.beginPath(); c.arc(h, h, r * m, 0, TAU); c.stroke(); }
    const t = battle.town;
    if (t && battle.rampart) { // the wall, its gate, and the town behind it
      const a = at(-120, t.front), b = at(120, t.front), d = at(120, t.front + t.side * 90), e = at(-120, t.front + t.side * 90);
      c.fillStyle = 'rgba(190, 160, 110, 0.16)'; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.fill();
      c.strokeStyle = '#cbb48a'; c.lineWidth = 3; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
      for (const E of battle.rampart.engines) { const [x, y] = at(E.x, t.front + t.side * E.d); c.fillStyle = E.burning ? '#d8622a' : '#e8d6a4'; c.strokeStyle = '#1a140a'; c.lineWidth = 1; c.save(); c.translate(x, y); c.rotate(eye.yaw); c.beginPath(); c.rect(-3.2, -5.5, 6.4, 11); c.fill(); c.stroke(); c.restore(); }
    }
    for (const u of battle.units) {
      if (u.alive === 0) continue;
      const r = u.mounted ? 1.9 : 1.35; c.fillStyle = u.routed ? INK.run : u.team === TEAM.ROME ? INK.mine : INK.theirs;
      for (const a of u.agents) if (!a.dead && !a.gone) { const [x, y] = at(a.x, a.z); c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      if (picked?.has(u)) { const [x, y] = at(u.cx, u.cz); c.strokeStyle = INK.me; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, Math.max(8, (u.cols * u.spacing * m) / 2 + 3), 0, TAU); c.stroke(); }
    }
    if (battle.chief && !battle.chief.dead) { const [x, y] = at(battle.chief.x, battle.chief.z); c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.stroke(); }
    const p = battle.player;
    if (!p.dead) { // himself: an arrowhead the way he faces
      const [x, y] = at(p.x, p.z); c.save(); c.translate(x, y); c.rotate(eye.yaw - p.yaw);
      c.fillStyle = INK.me; c.strokeStyle = '#1a140a'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2.4); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    c.restore();
    c.strokeStyle = 'rgba(196, 164, 104, 0.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(h, h, h - 2, 0, TAU); c.stroke();
  }
  /** The point of the field under a point of the screen, if that is on the plan. */
  at(px, py) {
    const b = this.el.getBoundingClientRect(); if (!b.width) return null;
    const h = b.width / 2, u = px - b.left - h, v = py - b.top - h; if (Math.hypot(u, v) > h) return null;
    const m = (REACH * SIZE) / (SIZE - 8) / h, r = -u * m, f = -v * m, s = Math.sin(this.yaw), o = Math.cos(this.yaw);
    return { x: this.x + r * o + f * s, z: this.z - r * s + f * o };
  }
}
