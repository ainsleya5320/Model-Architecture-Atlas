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
    if (battle.ground && !battle.town) this.relief(battle.ground, eye, at, m, h);
    const t = battle.town;
    if (t && battle.rampart) { // the wall, its gate, and the town behind it
      const a = at(-120, t.front), b = at(120, t.front), d = at(120, t.front + t.side * 90), e = at(-120, t.front + t.side * 90);
      c.fillStyle = 'rgba(190, 160, 110, 0.16)'; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.lineTo(...e); c.fill();
      c.strokeStyle = '#cbb48a'; c.lineWidth = 3; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
      if (battle.rampart.camp) { c.strokeStyle = '#0d0b08'; c.lineWidth = 5; for (const g of battle.rampart.gaps) { c.beginPath(); c.moveTo(...at(g.x - g.half, t.front)); c.lineTo(...at(g.x + g.half, t.front)); c.stroke(); } }
      if (battle.houses) { // its houses, and where its people would make a stand
        c.fillStyle = 'rgba(203, 178, 132, 0.34)'; c.beginPath();
        for (const q of battle.houses.list) { if (q.h < 1.4 || (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 > (REACH + 9) ** 2) continue; const e = Math.cos(q.yaw || 0), f = Math.sin(q.yaw || 0), w = q.r ? q.r * 0.88 : q.hw, l = q.r ? q.r * 0.88 : q.hd; [[-w, -l], [w, -l], [w, l], [-w, l]].forEach(([u, v], i) => { const p = at(q.x + u * e + v * f, q.z - u * f + v * e); if (i) c.lineTo(...p); else c.moveTo(...p); }); c.closePath(); }
        c.fill(); if (battle.streets?.bars.length) { c.strokeStyle = '#e8c27a'; c.lineWidth = 2; c.beginPath(); for (const q of battle.streets.bars) if (!q.down) { c.moveTo(...at(q.x - q.ux * q.hw, q.z - q.uz * q.hw)); c.lineTo(...at(q.x + q.ux * q.hw, q.z + q.uz * q.hw)); } c.stroke(); }
        const H = t.heart; if (H) { const [x, y] = at(H.x[0], t.front + t.side * H.d); c.strokeStyle = 'rgba(240, 207, 116, 0.75)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 5, y); c.lineTo(x, y + 5); c.lineTo(x - 5, y); c.closePath(); c.stroke(); }
      }
      for (const E of battle.rampart.engines) { const [x, y] = at(E.x, t.front + t.side * E.d); c.fillStyle = E.burning ? '#d8622a' : '#e8d6a4'; c.strokeStyle = '#1a140a'; c.lineWidth = 1; c.save(); c.translate(x, y); c.rotate(eye.yaw); c.beginPath(); c.rect(-3.2, -5.5, 6.4, 11); c.fill(); c.stroke(); c.restore(); }
    }
    for (const u of battle.units) {
      if (u.alive === 0) continue;
      const r = u.beasts ? 2.7 : u.mounted ? 1.9 : 1.35; c.fillStyle = u.routed ? INK.run : u.team === TEAM.ROME ? INK.mine : INK.theirs;
      for (const a of u.agents) if (!a.dead && !a.gone) { const [x, y] = at(a.x, a.z); c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      if (picked?.has(u)) { const [x, y] = at(u.cx, u.cz); c.strokeStyle = INK.me; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, Math.max(8, (u.cols * u.spacing * m) / 2 + 3), 0, TAU); c.stroke(); }
    }
    if (battle.chief && !battle.chief.dead) { const [x, y] = at(battle.chief.x, battle.chief.z); c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.stroke(); }
    for (const S of battle.standards.list) { // a little flag where one has fallen, and where one is being carried off
      if (S.state !== 'down' && S.state !== 'taken') continue; if (S.state === 'taken' && S.team !== TEAM.ROME) continue;
      const [x, y] = at(S.x, S.z); c.fillStyle = S.team !== TEAM.ROME ? '#cfc6b2' : S.state === 'taken' ? '#e0533a' : '#f0c24e'; c.strokeStyle = '#1a140a'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x, y - 8); c.lineTo(x + 7, y - 5.5); c.lineTo(x, y - 3); c.stroke(); c.fill();
    }
    const p = battle.player;
    if (!p.dead) { // himself: an arrowhead the way he faces
      const [x, y] = at(p.x, p.z); c.save(); c.translate(x, y); c.rotate(eye.yaw - p.yaw);
      c.fillStyle = INK.me; c.strokeStyle = '#1a140a'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2.4); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    c.restore();
    c.strokeStyle = 'rgba(196, 164, 104, 0.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(h, h, h - 2, 0, TAU); c.stroke();
  }
  /** The lie of the land under it all: lit from one side, paler the higher it is, a line for every metre and a half, and the water. */
  relief(G, eye, at, m, h) {
    if (this.lay !== G) {
      this.lay = G; const n = 160, k = (this.map = document.createElement('canvas')); k.width = k.height = n; const g = k.getContext('2d'), d = g.createImageData(n, n), H = (i, j) => G.height(i * 2 - 159, j * 2 - 159);
      let lo = 1e9, hi = -1e9; for (let j = 20; j < n - 20; j++) for (let i = 20; i < n - 20; i++) { const y = H(i, j); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const span = Math.max(5, hi - lo);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const y = H(i, j), a = H(i + 1, j) - y, b = H(i, j + 1) - y, line = Math.floor(y / 1.5) !== Math.floor((y + a) / 1.5) || Math.floor(y / 1.5) !== Math.floor((y + b) / 1.5), o = (j * n + i) * 4, wet = G.depth(i * 2 - 159, j * 2 - 159);
        const v = Math.max(0, Math.min(1, (y - lo) / span)), lit = Math.max(0.55, Math.min(1.5, 1 + (a + b) * 1.1)) * (line ? 1.28 : 1);
        d.data.set(wet > 0.05 ? [52, 88, 108, 235] : [(44 + 78 * v) * lit, (46 + 60 * v) * lit, (27 + 34 * v) * lit, 215], o);
      }
      g.putImageData(d, 0, 0);
    }
    const c = this.c, [x0, y0] = at(-160, -160), [x1, y1] = at(160, -160), [x2, y2] = at(-160, 160); // (one corner, and where the two edges from it go)
    c.save(); c.transform((x1 - x0) / 160, (y1 - y0) / 160, (x2 - x0) / 160, (y2 - y0) / 160, x0, y0); c.drawImage(this.map, 0, 0); c.restore();
  }
  /** The point of the field under a point of the screen, if that is on the plan. */
  at(px, py) {
    const b = this.el.getBoundingClientRect(); if (!b.width) return null;
    const h = b.width / 2, u = px - b.left - h, v = py - b.top - h; if (Math.hypot(u, v) > h) return null;
    const m = (REACH * SIZE) / (SIZE - 8) / h, r = -u * m, f = -v * m, s = Math.sin(this.yaw), o = Math.cos(this.yaw);
    return { x: this.x + r * o + f * s, z: this.z - r * s + f * o };
  }
}
