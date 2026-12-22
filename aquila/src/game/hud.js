// On-screen battle interface (plain DOM over the canvas).
import { TEAM, ORDERS, BLOCK_FOR } from '../battle/sim.js';

const $ = (id) => document.getElementById(id);
const ORDER_LABEL = { hold: 'Hold', follow: 'Follow me', advance: 'Advance', charge: 'Charge', wall: 'Shield wall' };
const ROTATE = { up: 0, right: 90, down: 180, left: 270 };
const ATTACK_ARROW = { overhead: 'up', slash: 'right', backhand: 'left', thrust: 'down' };
const ATTACK_NAME = { overhead: 'overhead blow', slash: 'cut from the right', backhand: 'cut from the left', thrust: 'thrust' };

export class Hud {
  constructor() {
    this.el = $('hud');
    this.orders = {};
    $('orders').innerHTML = '';
    ORDERS.forEach((o, i) => {
      const d = document.createElement('div');
      d.className = 'order'; d.innerHTML = `<kbd>${i + 1}</kbd>${ORDER_LABEL[o]}`;
      $('orders').appendChild(d); this.orders[o] = d;
    });
    this.rally = document.createElement('div');
    this.rally.className = 'order'; this.rally.innerHTML = '<kbd>R</kbd>Rally';
    $('orders').appendChild(this.rally);
    this.pila = document.createElement('div');
    this.pila.className = 'order'; this.pila.innerHTML = '<kbd>F</kbd>Pilum';
    $('orders').appendChild(this.pila);
    this.mount = document.createElement('div');
    this.mount.className = 'order'; this.mount.innerHTML = '<kbd>E</kbd>Dismount';
    $('orders').appendChild(this.mount);
    this.group = 'all';
    this.groupEl = document.createElement('div');
    this.groupEl.className = 'order group'; this.groupEl.innerHTML = '<kbd>Tab</kbd><span></span>';
    $('orders').prepend(this.groupEl);
    this.unitRows = new Map();
    this.feed = [];
  }

  /** Which of the player's troops the order keys now speak to. A null label hides the chooser (one kind of troops only). */
  setGroup(group, label) {
    this.group = group;
    this.groupEl.style.display = label ? '' : 'none';
    this.groupEl.lastChild.textContent = label || '';
  }

  show(on) { this.el.hidden = !on; }

  reset(battle) {
    $('units').innerHTML = ''; this.unitRows.clear();
    for (const u of battle.units) {
      if (u.team !== TEAM.ROME) continue;
      const row = document.createElement('div');
      row.className = 'unit'; row.innerHTML = `<span class="n">${u.name}</span><span class="c"></span><span class="m"></span>`;
      $('units').appendChild(row); this.unitRows.set(u, row);
    }
    $('feed').innerHTML = ''; this.feed = [];
    $('nameA').textContent = battle.sides?.[0] || 'Rome'; $('nameB').textContent = battle.sides?.[1] || 'Gauls';
  }

  say(text, tone = '') {
    const p = document.createElement('p');
    p.textContent = text; p.className = tone;
    $('feed').appendChild(p);
    requestAnimationFrame(() => p.classList.add('on'));
    const item = { p, t: 5.5 };
    this.feed.push(item);
    while (this.feed.length > 4) this.feed.shift().p.remove();
  }

  update(battle, input, dt) {
    const r = battle.count(TEAM.ROME), g = battle.count(TEAM.GAUL);
    $('romeCount').textContent = r.alive; $('gaulCount').textContent = g.alive;
    const total = r.alive + g.alive || 1;
    $('romeBar').style.width = (r.alive / total) * 100 + '%'; $('gaulBar').style.width = (g.alive / total) * 100 + '%';

    let order = null;
    for (const [u, row] of this.unitRows) {
      row.children[1].textContent = u.alive;
      row.children[2].textContent = u.alive === 0 ? 'destroyed' : u.routed ? 'routing' : u.wavering ? 'wavering' : u.morale > 70 ? 'eager' : 'steady';
      const mine = this.group === 'all' || u.group === this.group;
      row.className = 'unit' + (u.routed ? ' rout' : u.wavering ? ' waver' : '') + (mine ? '' : ' aside');
      if (!u.routed && mine && u.alive > 0) order = order ?? u.order;
    }
    for (const o in this.orders) this.orders[o].classList.toggle('on', o === order);
    this.rally.classList.toggle('cool', battle.rallyCooldown > 0);
    this.rally.lastChild.textContent = battle.rallyCooldown > 0 ? `Rally ${Math.ceil(battle.rallyCooldown)}` : 'Rally';

    const p = battle.player;
    const mark = !p.dead && battle.potMark(p, battle.input.aim), lad = p.dead ? null : p.shove || battle.ladderBy(p), gun = p.dead ? null : p.aloft || battle.gunBy(p);
    this.pila.lastChild.textContent = mark ? `Fire pot × ${battle.rampart.pots}` : `Pilum × ${p.ammo}`; this.pila.classList.toggle('cool', !mark && p.ammo === 0);
    // the horse: how it is, and what E would do just now
    const h = p.horse;
    $('horseMeter').style.display = h && !h.dead ? '' : 'none';
    this.mount.style.display = (h || lad || gun) && !p.dead ? '' : 'none';
    if (lad) {
      const text = p.shove ? 'Heaving…' : 'Throw down ladder';
      if (this.mount.firstChild.textContent !== 'E') this.mount.firstChild.textContent = 'E';
      if (this.mount.lastChild.textContent !== text) this.mount.lastChild.textContent = text;
      this.mount.classList.remove('cool');
    } else if (gun) {
      const text = p.aloft ? 'Leave bolt-thrower' : 'Man bolt-thrower';
      if (this.mount.firstChild.textContent !== 'E') this.mount.firstChild.textContent = 'E';
      if (this.mount.lastChild.textContent !== text) this.mount.lastChild.textContent = text;
      this.mount.classList.remove('cool');
    } else if (h) {
      $('horseHp').style.width = Math.max(0, (h.hp / h.maxHp) * 100) + '%';
      // E gets up and down; out of reach of the horse the chip turns into Q, which whistles it up
      const d = Math.hypot(h.x - p.x, h.z - p.z), far = !p.mounted && !h.dead && d >= 3;
      const key = far ? 'Q' : 'E', text = p.mounted ? (p.getDown ? 'Reining in' : 'Dismount') : h.dead ? 'Horse killed' : far ? (h.called ? `Horse coming, ${Math.round(d)} m` : `Call horse, ${Math.round(d)} m`) : 'Mount';
      if (this.mount.firstChild.textContent !== key) this.mount.firstChild.textContent = key;
      if (this.mount.lastChild.textContent !== text) this.mount.lastChild.textContent = text;
      this.mount.classList.toggle('cool', !p.mounted && h.dead);
    }
    $('hp').style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    $('stamina').style.width = Math.max(0, p.stamina) + '%';

    // armed direction, and the direction of a blow that is on its way
    const aim = $('aimDir'), threat = $('threat');
    let stance = '';
    if (p.state === 'guard') { aim.className = 'on block'; this.arrow(aim, p.blockDir, 26); stance = 'shield up'; }
    else if (p.state === 'chamber' || p.state === 'attack') { aim.className = 'on'; this.arrow(aim, ATTACK_ARROW[p.kind], 26); stance = ATTACK_NAME[p.kind]; }
    else {
      aim.className = '';
      if (p.aloft) { const s = p.aloft; stance = s.bolts <= 0 ? 'no bolts left' : (s.t > 0 ? `winding back, ${Math.ceil(s.t)}` : 'ready to loose') + ` · ${s.bolts} bolts`; }
      else if (p.state === 'stagger') stance = 'guard broken';
      else if (p.mounted) { const v = p.speed; stance = v < -0.2 ? 'backing' : v < 0.3 ? (p.rein > 0.3 ? 'moving off' : 'halted') : p.hAnim === 'hWalk' ? 'at a walk' : v < 7.6 ? 'at a canter' : 'at the gallop'; }
    }
    $('stance').textContent = p.dead ? 'you have fallen' : stance;
    let incoming = null;
    if (!p.dead) battle.near(p.x, p.z, 3, (a) => { if (a.team !== p.team && a.state === 'attack' && a.victim === p && !a.struck) incoming = a; });
    if (incoming) { threat.className = 'on'; this.arrow(threat, BLOCK_FOR[incoming.kind], 44); } else threat.className = '';

    for (const f of this.feed) { f.t -= dt; if (f.t < 0) f.p.classList.remove('on'); }
  }

  arrow(el, dir, dist) {
    const a = ROTATE[dir] ?? 0, rad = (a * Math.PI) / 180;
    el.style.transform = `translate(${Math.sin(rad) * dist}px, ${-Math.cos(rad) * dist}px) rotate(${a}deg)`;
  }
}
