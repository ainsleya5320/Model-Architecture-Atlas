// The player's units along the foot of the screen: a picture of the troops, how many are left, how they are bearing up,
// what they have been told to do, and what they have left to throw.
import { UNITS } from '../campaign/data.js';
import { cardOf } from '../campaign/thumbs.js';
import { pic, loadPics } from '../campaign/pics.js';

const svg = (d) => `<svg viewBox="0 0 16 16"><path d="${d}"/></svg>`;
export const DOING = {
  hold: svg('M3 2h10v6c0 3-2 5-5 6.500C5 13 3 11 3 8z'),
  wall: svg('M1 3h4v10H1zM6 3h4v10H6zM11 3h4v10h-4z'),
  follow: svg('M8 1a2.600 2.600 0 1 1 0 5.200A2.600 2.600 0 0 1 8 1zM3 15c0-5 2-7.500 5-7.500s5 2.500 5 7.500z'),
  advance: svg('M8 2l6 7h-3.500v5h-5V9H2z'),
  charge: svg('M8 1l6 6H2zM8 5.500l6 6H2zM8 10l5 5H3z'),
  go: svg('M3 1h1.500v14H3zM5 2h9l-3 3.500L14 9H5z'),
};
const SWORDS = svg('M2 1l8 8 1.500-1.500 1 1L11 10l3 3-1.200 1.200-3-3-1.500 1.500-1-1L8.800 10 1 2zM14 1l1 1-5.200 5.200-1-1zM5.500 8.500l1.800 1.800-1.100 1.100 1 1-1 1L4.700 12l-2.500 2.500L1 13.300l2.500-2.500L2.200 9.300l1-1 1.200 1.300z');
export const KEPT = svg('M2 8a6 6 0 1 1 12 0A6 6 0 0 1 2 8zm1.600 0a4.400 4.400 0 0 0 7.100 3.500L4.500 5.300A4.400 4.400 0 0 0 3.600 8zm8.800 0a4.400 4.400 0 0 0-7.100-3.500l6.200 6.200a4.400 4.400 0 0 0 .9-2.700z'); // told to keep their shafts
const WIND = svg('M1 5h8.500a1.700 1.700 0 1 0-1.700-1.700H6.300A3.200 3.200 0 1 1 9.500 6.500H1zM1 8h11.500a2.500 2.500 0 1 1-2.500 2.500h1.500a1 1 0 1 0 1-1H1zM1 11h6.500a2 2 0 1 1-2 2H7a.5.5 0 1 0 .5-.5H1z'); // getting their breath
const FLAG = svg('M3 1h1.500v14H3zM5 2c3-1.500 5 1.500 9 0v7c-4 1.500-6-1.500-9 0z');
const clamp = (v) => Math.max(0, Math.min(1, v));

/** The picture for a body of troops: by its kind in the campaign, or for a battle on its own by what its men are. */
export function pictureOf(u, f = 0) {
  let kind = u.ref?.kind;
  if (!kind || UNITS[kind]?.type !== u.type) { const all = Object.keys(UNITS).filter((k) => UNITS[k].type === u.type), own = f ? 'barbarian' : 'roman'; kind = all.find((k) => UNITS[k].culture === own) || all[0]; }
  return kind ? pic('cards', cardOf(kind, f)) : null;
}

export class Cards {
  constructor(el) { this.el = el; this.rows = new Map(); }
  reset(units) {
    this.el.innerHTML = ''; this.rows.clear(); this.wait = 0;
    for (const u of units) {
      const d = document.createElement('div'), num = (u.name.match(/(?:^|\s)([IVX]+|\d+)(?:\s|$)/) || [])[1] || '';
      d.className = 'unit';
      d.innerHTML = `<img alt=""><span class="num">${num}</span><span class="state"></span><span class="foot"><i class="doing"></i><b></b></span><span class="nerve"><i></i></span><span class="shot"><i></i></span>`;
      const q = (s) => d.querySelector(s);
      this.el.appendChild(d);
      this.rows.set(u, d); d.parts = { state: q('.state'), doing: q('.doing'), n: q('b'), nerve: q('.nerve i'), shot: q('.shot'), left: q('.shot i') };
      d.shots = u.agents.reduce((n, a) => n + (a.arrows || 0) + (a.ammo || 0), 0); d.parts.shot.style.display = d.shots ? '' : 'none'; d.had = u.alive; d.loss = 0;
    }
    this.el.style.setProperty('--n', this.rows.size);
    loadPics().then(() => { for (const [u, d] of this.rows) { const p = pictureOf(u); if (p) d.firstChild.src = p; } });
  }
  /** `spoken(u)`: whether the order keys speak to this unit. */
  update(spoken, scale, dt) {
    this.wait -= dt;
    const slow = this.wait <= 0; if (slow) this.wait = 0.2;
    for (const [u, d] of this.rows) {
      const P = d.parts, gone = u.alive === 0;
      if (u.alive < d.had) { d.had = u.alive; d.loss = 0.3; }
      d.loss = Math.max(0, d.loss - dt);
      const cls = `unit${gone ? ' gone' : u.routed ? ' rout' : u.wavering ? ' waver' : ''}${spoken(u) ? '' : ' aside'}${d.loss > 0 ? ' loss' : ''}${d.classList.contains('picked') ? ' picked' : ''}`;
      if (d.className !== cls) d.className = cls;
      if (!slow) continue;
      const set = (el, k, html) => { if (el.k !== k) { el.k = k; el.innerHTML = html; } };
      const n = u.beasts ? u.alive : Math.round(u.alive * (scale || 1)); if (P.n.k !== n) { P.n.k = n; P.n.textContent = gone ? '' : n; }
      const s = u.routed || gone ? 'rout' : u.lull ? 'wind' : u.engaged ? 'fight' : u.kept ? 'kept' : ''; set(P.state, s, s === 'rout' ? FLAG : s === 'kept' ? KEPT : s === 'wind' ? WIND : s ? SWORDS : '');
      set(P.doing, u.routed ? '' : u.order, u.routed ? '' : DOING[u.order] || '');
      const m = gone ? 0 : clamp(u.morale / 100); P.nerve.style.width = `${Math.round(m * 100)}%`; P.nerve.className = m < 0.3 ? 'low' : m < 0.5 ? 'mid' : '';
      if (d.shots) P.left.style.height = `${Math.round((100 * u.agents.reduce((k, a) => k + (a.dead || a.gone ? 0 : (a.arrows || 0) + (a.ammo || 0)), 0)) / d.shots)}%`;
    }
  }
}
