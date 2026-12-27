// On-screen battle interface (plain DOM over the canvas).
import { say } from '../phone.js';
import { TEAM, ORDERS, BLOCK_FOR } from '../battle/sim.js';
import { Cards } from './cards.js';
import { Radar } from './radar.js';
import { faceStyle } from '../career/pictures.js';

const $ = (id) => document.getElementById(id);
const ORDER_LABEL = { hold: 'Hold', follow: 'Follow me', advance: 'Advance', charge: 'Charge', wall: 'Shield wall' };
const ROTATE = { up: 0, right: 90, down: 180, left: 270 };
const ATTACK_ARROW = { overhead: 'up', slash: 'right', backhand: 'left', thrust: 'down' };
const ATTACK_NAME = { bash: 'shoulder to the shield', throw: 'casting', overhead: 'overhead blow', slash: 'cut from the right', backhand: 'cut from the left', thrust: 'thrust' };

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
    this.defy = document.createElement('div');
    this.defy.className = 'order'; this.defy.innerHTML = '<kbd>G</kbd>Challenge'; this.defy.style.display = 'none';
    $('orders').appendChild(this.defy);
    this.foe = $('foe') || $('chief').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'foe', hidden: true, innerHTML: '<b></b><div class="bar"><i></i></div>' }));
    this.fire = document.createElement('div');
    this.fire.className = 'order'; this.fire.innerHTML = '<kbd>T</kbd>Hold fire';
    $('orders').appendChild(this.fire);
    this.ranks = document.createElement('div'); this.ranks.className = 'order'; this.ranks.innerHTML = '<kbd>6</kbd>Open order'; $('orders').insertBefore(this.ranks, this.fire);
    this.pila = document.createElement('div');
    this.pila.className = 'order own'; this.pila.innerHTML = '<kbd>F</kbd>Pilum';
    $('orders').appendChild(this.pila);
    this.arms = document.createElement('div');
    this.arms.className = 'order own'; this.arms.innerHTML = '<kbd>X</kbd><span></span>'; this.arms.style.display = 'none';
    $('orders').appendChild(this.arms);
    this.bow = document.createElement('div'); this.bow.className = 'order own'; this.bow.innerHTML = '<kbd>C</kbd><span></span>'; this.bow.style.display = 'none'; $('orders').appendChild(this.bow);
    this.mount = document.createElement('div');
    this.mount.className = 'order own'; this.mount.innerHTML = '<kbd>E</kbd>Dismount';
    $('orders').appendChild(this.mount);
    this.group = 'all';
    this.groupEl = document.createElement('div');
    this.groupEl.className = 'order group'; this.groupEl.innerHTML = '<kbd>Tab</kbd><span></span>';
    $('orders').prepend(this.groupEl);
    this.cards = new Cards($('units')); this.unitRows = this.cards.rows;
    this.radar = new Radar($('radar'));
    this.feed = [];
  }

  /** Which of the player's troops the order keys now speak to. A null label hides the chooser (one kind of troops only). */
  setGroup(group, label) {
    this.group = group;
    this.groupEl.style.display = label ? '' : 'none';
    this.groupEl.lastChild.textContent = label || '';
  }

  show(on) { this.el.hidden = !on; }

  /** At a wall: what has become of each engine, of the gate and of the ladders, so that nobody has to guess it from the smoke. */
  siege(battle, dt) {
    const R = battle.rampart, el = this.siegeEl ??= this.el.appendChild(Object.assign(document.createElement('div'), { id: 'siege' }));
    if (!R || (R.camp && !R.lanes.some((l) => l.placed))) { el.hidden = true; return; }
    if ((this.siegeT = (this.siegeT || 0) - dt) > 0) return;
    this.siegeT = 0.25; el.hidden = false;
    const mine = battle.home !== TEAM.ROME, gate = R.gaps[0], full = R.stone ? 130 : 80, bar = (k, c) => `<span class="${c}"><i style="width:${Math.round(100 * Math.max(0, Math.min(1, k)))}%"></i></span>`;
    let h = '';
    for (const E of R.engines) {
      const ram = E.kind === 'ram', hands = E.hands, few = hands < 3;
      const how = E.burning ? 'on fire and lost' : ram && gate.open ? 'the gate is down' : !ram && E.done ? 'at the wall, bridge down' : few ? (mine ? (E.mate ? 'men are coming to help you' : `nobody pushing: order Advance, or push it${say(' (E)', '')}`) : 'nobody pushing it') : E.at ? 'breaking the gate' : `${hands} of ${E.want || E.need} pushing, ${Math.max(1, Math.round(E.stop - E.d))} m to go`;
      h += `<p class="${E.burning ? 'gone' : ''}"><b>${mine ? '' : 'Their '}${ram ? 'Ram' : 'Siege tower'}</b> ${how}</p>`;
      if (!E.burning && E.heat > 0.05) h += `<div>Fire ${bar(E.heat, 'fire')}</div>`;
      if (ram && E.at && !gate.open && !E.burning) h += `<div>Gate ${bar(gate.hp / full, 'gate')}</div>`;
    }
    const all = R.lanes.filter((l) => !l.tower && l.placed), up = all.filter((l) => l.up).length;
    if (all.length) h += `<p><b>${mine ? '' : 'Their '}Ladders</b> ${up} up, ${all.length - up} ${battle.player.work?.bear != null ? 'to come, one of them in your hands' : mine && !up && battle.units.every((u) => u.team !== TEAM.ROME || u.bow || u.order === 'hold') ? 'waiting for Advance' : 'to come'}</p>`;
    if (this.siegeWas !== h) { this.siegeWas = h; el.innerHTML = h; }
  }

  reset(battle) {
    this.cards.reset(battle.units.filter((u) => u.team === TEAM.ROME && !u.mates));
    this.mates = battle.units.find((u) => u.mates)?.agents || []; this.matesEl ??= $('self').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'mates' })); this.matesEl.innerHTML = this.mates.map((a) => `<div title="${a.name}"><span style="${faceStyle(a.mate)}"></span><i><b></b></i></div>`).join('');
    $('feed').innerHTML = ''; this.feed = [];
    this.markT = this.blowT = this.hurtT = 0; this.watching = null; $('hurt').style.opacity = $('hitmark').style.opacity = $('blow').style.opacity = 0;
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

  /** What the player's own blow has just done: '' (a wound), 'stopped' (on a shield) or 'felled'. */
  landed(text, tone = '') {
    // a man killed is the end of the matter: nothing said in the same breath overwrites it
    if (tone !== 'felled' && this.markTone === 'felled' && this.markT > 0.45) return;
    this.markTone = tone; this.markT = 0.6; $('hitmark').className = $('blow').className = tone;
    $('blow').textContent = text; this.blowT = 1.3;
  }

  /** The player has been hurt from this side (radians from straight ahead, clockwise), so badly (0 to 1). */
  hurt(side, much) {
    this.hurtT = Math.min(1, 0.45 + much);
    const x = 50 - Math.sin(side) * 30, y = 50 + Math.cos(side) * 30; // the clear part of the view lies away from the blow
    $('hurt').style.background = `radial-gradient(ellipse 80% 80% at ${x}% ${y}%, transparent 42%, rgba(140, 14, 8, 0.85) 105%)`;
  }

  /** The enemy commander's name over his head, when he is near enough to make out or the field is seen from above. */
  chief(a, camera, p, above) {
    const el = $('chief');
    let on = !!a && !a.dead && !a.gone && (above || Math.hypot(a.x - p.x, a.z - p.z) < (a.champion || this.foe.hidden === false ? 200 : 60));
    if (on) { this.v ||= camera.position.clone(); this.v.set(a.x, a.y + (a.mounted ? 3.1 : 2.25), a.z).project(camera); on = this.v.z < 1 && Math.abs(this.v.x) < 1 && Math.abs(this.v.y) < 1; }
    el.hidden = !on; if (!on) return;
    if (el.textContent !== a.name) el.textContent = a.name;
    el.style.transform = `translate(-50%, -100%) translate(${((this.v.x + 1) * innerWidth) / 2}px, ${((1 - this.v.y) * innerHeight) / 2}px)`;
  }

  update(battle, input, dt) {
    const r = battle.count(TEAM.ROME), g = battle.count(TEAM.GAUL);
    this.mates.forEach((m, i) => { const d = this.matesEl.children[i]; d.classList.toggle('down', !!m.dead); d.querySelector('b').style.width = Math.max(0, (m.hp / m.maxHp) * 100) + '%'; });
    $('romeCount').textContent = r.alive; $('gaulCount').textContent = g.alive;
    const total = r.alive + g.alive || 1;
    $('romeBar').style.width = (r.alive / total) * 100 + '%'; $('gaulBar').style.width = (g.alive / total) * 100 + '%';

    let order = null;
    const spoken = (u) => this.group === 'all' || u.group === this.group;
    for (const u of this.unitRows.keys()) if (!u.routed && u.alive > 0 && spoken(u)) { order = u.order; break; }
    this.cards.update(spoken, battle.scale, dt);
    for (const o in this.orders) this.orders[o].classList.toggle('on', o === order);
    this.rally.classList.toggle('cool', battle.rallyCooldown > 0);
    this.rally.lastChild.textContent = battle.rallyCooldown > 0 ? `Rally ${Math.ceil(battle.rallyCooldown)}` : 'Rally';

    const p = battle.player, D = battle.duel;
    this.el.classList.toggle('fallen', p.dead);
    if ((this.defyT = (this.defyT || 0) - dt) <= 0) { // (looked at now and then)
      this.defyT = 0.3; const text = D.phase === 'called' ? 'Answer him' : D.on ? 'Break off' : 'Challenge', can = !!D.phase || (!battle.withdrawn && D.open());
      this.defy.style.display = can ? '' : 'none'; this.defy.classList.toggle('on', D.phase === 'called'); if (this.defy.lastChild.textContent !== text) this.defy.lastChild.textContent = text;
    }
    this.foe.hidden = !D.phase || !battle.chief; this.el.classList.toggle('duel', !this.foe.hidden);
    if (D.phase) { const C = battle.chief; this.foe.firstChild.textContent = C.name; this.foe.querySelector('i').style.width = Math.max(0, (C.hp / C.maxHp) * 100) + '%'; }
    const mark = !p.dead && battle.potMark(p, battle.input.aim), lad = p.dead ? null : p.shove || battle.ladderBy(p), gun = p.dead ? null : p.aloft || battle.gunBy(p), task = p.dead ? null : p.work || battle.taskBy(p);
    this.siege(battle, dt);
    this.pila.lastChild.textContent = mark ? `Fire pot × ${battle.rampart.pots}` : `Pilum × ${p.ammo}`; this.pila.classList.toggle('cool', !mark && p.ammo === 0);
    { // spear or sword, which is a rider's choice: the chip says what X would put in his hand
      const S = battle.lance, on = !!S && p.mounted && !p.dead; this.arms.style.display = on ? '' : 'none';
      if (on) { const text = p.lance ? 'Draw sword' : S.left ? `Spear × ${S.left}` : 'Spears gone'; if (this.arms.lastChild.textContent !== text) this.arms.lastChild.textContent = text; this.arms.classList.toggle('cool', !p.lance && !S.left); }
    }
    { // the bow, and with it out, whether his arrows are burning ones
      const A = battle.archer; this.bow.style.display = A && !p.dead ? '' : 'none';
      if (A) { const text = p.bow ? `Bow × ${A.left}` : A.left ? 'Take up bow' : 'No arrows'; if (this.bow.lastChild.textContent !== text) this.bow.lastChild.textContent = text; this.bow.classList.toggle('on', !!p.bow); this.bow.classList.toggle('cool', !A.left);
        const lit = p.bow && !mark && (A.pitch > 0 || A.lit); if (lit) { this.pila.lastChild.textContent = `${A.lit ? 'Burning' : 'Fire'} arrows × ${A.pitch}`; this.pila.classList.remove('cool'); } this.pila.classList.toggle('on', lit && A.lit); }
    }
    // the horse: how it is, and what E would do just now
    const h = p.horse;
    $('horseMeter').style.display = h && !h.dead ? '' : 'none';
    this.mount.style.display = (h || lad || gun || task) && !p.dead ? '' : 'none';
    if (lad) {
      const text = p.shove ? 'Heaving…' : 'Throw down ladder';
      if (this.mount.firstChild.textContent !== 'E') this.mount.firstChild.textContent = 'E';
      if (this.mount.lastChild.textContent !== text) this.mount.lastChild.textContent = text;
      this.mount.classList.remove('cool');
    } else if (task) {
      const what = task.E ? (task.E.kind === 'ram' ? 'ram' : 'tower') : 'ladder', text = p.work ? (task.climb != null ? 'Stop climbing' : `Let go of the ${what}`) : task.climb != null ? 'Climb the ladder' : task.E ? `Push the ${what}` : 'Carry the ladder';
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
    if ((this.fireT = (this.fireT || 0) - dt) <= 0) { // (counted now and then: it is a lot of men to ask)
      this.fireT = 0.25;
      const armed = battle.units.filter((u) => u.team === TEAM.ROME && !u.routed && (this.group === 'all' || u.group === this.group) && u.agents.some((a) => !a.dead && !a.isPlayer && (a.arrows > 0 || a.ammo > 0)));
      const kept = armed.length > 0 && armed.every((u) => u.kept), text = kept ? 'Loose' : 'Hold fire';
      this.fire.style.display = armed.length && !D.on ? '' : 'none'; this.fire.classList.toggle('on', kept);
      if (this.fire.lastChild.textContent !== text) this.fire.lastChild.textContent = text;
    }
    if (this.fireT === 0.25) {
      const foot = battle.units.filter((u) => u.team === TEAM.ROME && !u.mates && (this.group === 'all' || u.group === this.group) && battle.canOpen(u)), open = foot.length > 0 && foot.every((u) => u.open), text = open ? 'Close up' : 'Open order';
      this.ranks.style.display = foot.length && !D.on ? '' : 'none'; this.ranks.classList.toggle('on', open); if (this.ranks.lastChild.textContent !== text) this.ranks.lastChild.textContent = text;
    }
    $('hp').style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    $('stamina').style.width = Math.max(0, p.stamina) + '%';

    // armed direction, and the direction of a blow that is on its way
    const aim = $('aimDir'), threat = $('threat');
    let stance = '';
    if (p.state === 'guard') { aim.className = 'on block'; this.arrow(aim, p.blockDir, 26); stance = p.roof ? 'shield overhead' : 'shield up'; }
    else if (p.state === 'chamber' || p.state === 'attack') { const way = ATTACK_ARROW[p.kind]; aim.className = way ? 'on' : ''; if (way) this.arrow(aim, way, 26); stance = p.kind === 'shoot' ? '' : p.couched ? 'spear couched · keep him in front of you' : p.lance ? (p.kind === 'overhead' ? 'spear, overarm' : 'spear') : ATTACK_NAME[p.kind]; aim.classList.toggle('lance', !!p.couched); }
    else {
      aim.className = '';
      if (p.aloft) { const s = p.aloft; stance = s.bolts <= 0 ? 'no bolts left' : (s.t > 0 ? `winding back, ${Math.ceil(s.t)}` : 'ready to loose') + ` · ${s.bolts} bolts`; }
      else if (p.state === 'stagger') stance = 'guard broken';
      else if (p.mounted) { const v = p.speed; stance = v < -0.2 ? 'backing' : v < 0.3 ? (p.rein > 0.3 ? 'moving off' : 'halted') : p.hAnim === 'hWalk' ? 'at a walk' : p.hAnim === 'hTrot' ? 'at a trot' : p.hAnim === 'hCanter' ? 'at a canter' : 'at the gallop'; }
    }
    // a javelin at the ready: the ring closes as his aim steadies, and goes red on a man within reach
    const ring = $('cast'), c = !p.dead && p.state === 'chamber' && p.kind === 'throw' ? p.cast : null;
    ring.className = c ? (c.foe ? 'on foe' : c.far ? 'on far' : 'on') : '';
    if (c) { const r = 12 + p.steady * 42; ring.style.width = ring.style.height = `${r.toFixed(1)}px`; stance = c.far ? 'out of reach' : `${Math.round(c.d)} m · let go to throw`; }
    const A = battle.archer;
    if (!p.dead && A?.drawing && A.at) { // the bow's ring is honest: it is as wide as the arrow may stray
      const foe = A.at.foe || A.at.E || A.at.gate, r = 8 + 2 * (A.spread || 0) * innerHeight / (2 * Math.tan(((this.fov || 45) * Math.PI) / 360)) + (1 - A.power) * 60;
      ring.className = A.barred || A.far ? 'on far' : foe ? 'on foe' : 'on'; ring.style.width = ring.style.height = `${r.toFixed(1)}px`;
      stance = A.barred ? 'not to your right' : A.far ? 'out of reach' : A.power < 1 ? 'drawing' : `${Math.round(A.at.d)} m${A.at.gate ? ' · the gate' : A.at.E ? ` · the ${A.at.E.kind}` : ''} · let go to loose`;
    }
    $('stance').textContent = p.dead ? this.watching || 'you have fallen' : stance;
    let incoming = null;
    if (!p.dead) battle.near(p.x, p.z, 3, (a) => { if (a.team !== p.team && a.state === 'attack' && a.victim === p && !a.struck) incoming = a; });
    if (incoming && incoming.kind === 'bash') { threat.className = 'on barge'; threat.style.transform = ''; } else if (incoming) { threat.className = 'on'; this.arrow(threat, BLOCK_FOR[incoming.kind], 44); } else threat.className = '';
    this.threatDir = incoming && incoming.kind !== 'bash' ? BLOCK_FOR[incoming.kind] : null;

    // the marks of blows given and taken, fading
    this.markT = Math.max(0, this.markT - dt); this.blowT = Math.max(0, this.blowT - dt); this.hurtT = Math.max(0, this.hurtT - dt * 1.1);
    const k = this.markT / 0.6; $('hitmark').style.opacity = Math.min(1, k * 1.6); $('hitmark').style.transform = `rotate(45deg) scale(${(0.8 + k * 0.45).toFixed(3)})`;
    $('blow').style.opacity = Math.min(1, this.blowT * 2);
    const low = p.dead ? 0 : (Math.max(0, 0.35 - p.hp / p.maxHp) / 0.35) * 0.7;
    if (this.hurtT < low) $('hurt').style.background = 'radial-gradient(ellipse 80% 80% at 50% 50%, transparent 48%, rgba(70, 8, 5, 0.9) 118%)';
    $('hurt').style.opacity = Math.max(this.hurtT, low);

    for (const f of this.feed) { f.t -= dt; if (f.t < 0) f.p.classList.remove('on'); }
  }

  arrow(el, dir, dist) {
    const a = ROTATE[dir] ?? 0, rad = (a * Math.PI) / 180;
    el.style.transform = `translate(${Math.sin(rad) * dist}px, ${-Math.cos(rad) * dist}px) rotate(${a}deg)`;
  }
}
