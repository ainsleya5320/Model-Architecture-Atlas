// On-screen battle interface (plain DOM over the canvas).
import { say } from '../phone.js';
import { TEAM, ORDERS, BLOCK_FOR } from '../battle/sim.js';
import { Cards, DOING, KEPT } from './cards.js';
import { Radar } from './radar.js';
import { faceStyle } from '../career/pictures.js';

const $ = (id) => document.getElementById(id);
const ORDER_LABEL = { hold: 'Hold', follow: 'Follow me', advance: 'Advance', charge: 'Charge', wall: 'Shield wall' };
const ROTATE = { up: 0, right: 90, down: 180, left: 270 };
const ATTACK_ARROW = { overhead: 'up', slash: 'right', backhand: 'left', thrust: 'down' };
const ATTACK_NAME = { bash: 'shoulder to the shield', throw: 'casting', overhead: 'overhead blow', slash: 'cut from the right', backhand: 'cut from the left', thrust: 'thrust' };

const svg = (d) => `<svg viewBox="0 0 16 16"><path d="${d}"/></svg>`;
const GLYPH = { // what each key does, small enough to leave on the screen when its name is not
  ...DOING, rally: svg('M3 1h1.500v14H3zM5.500 2c3-1.200 5 1.200 8.500 0v6.500c-3.500 1.200-5.500-1.200-8.500 0z'), open: svg('M2 3h2v2H2zM7 3h2v2H7zM12 3h2v2h-2zM4.500 7.500h2v2h-2zM9.500 7.500h2v2h-2zM2 12h2v2H2zM7 12h2v2H7zM12 12h2v2h-2z'), fire: KEPT,
  defy: svg('M2 1l5 5.800L5.700 8 1 2.500zM14 1l1 1.500-9 10L7 14l-1 1-1.600-1.700L2.300 15 1 13.700l1.800-2L1.200 10l1-1 1.500 1zM9.500 9.300l1.300-1.200 1.500 1.700L14 9l.9 1-1.600 1.600 1.800 2L13.700 15l-2-1.800L10 15l-1-1 1.500-1.500z'),
  retire: svg('M8 1 15 5v1.500H1V5zM2.500 7.500h1.800v5H2.500zM7.100 7.500h1.800v5H7.100zM11.700 7.500h1.800v5h-1.800zM1 13.500h14V15H1z'),
  sortie: svg('M7 8.500h2L8.600 15H7.400zM8 .5c.4 1.700 2.800 2.700 2.800 5.100A2.700 2.700 0 0 1 8 8a2.700 2.700 0 0 1-2.800-2.600C5.200 4 6.300 3.500 6.500 2.300 7.200 2.700 7.400 3.300 7.400 4 8 3 8.200 1.800 8 .5z'),
  gate: svg('M2 15V7a6 6 0 0 1 12 0v8h-1.500V7.200a4.500 4.500 0 0 0-3.700-4.400V15H7.200V2.800A4.500 4.500 0 0 0 3.500 7.200V15zM5.200 8.500h1V10h-1zM9.800 8.500h1V10h-1z'), over: svg('M1 5h6v10H1zM8.200 3.600c2.800-1.400 4.900.4 4.900 3.700v3h2.100L12.400 14 9.600 10.300h2.100v-3c0-2-1-3-2.800-2.200z'),
  pilum: svg('M15 1l-2.200 4.700-1.200-.2L2 15l-1-1 9.500-9.600-.2-1.200z'), arms: svg('M14.500 1.500 7 9l1.200 1.200-1 1-1.500-1.400L2.500 13 3 14l-1 1-1-1 1-1 3-3.300L3.600 8.200l1-1L6 8.300l7-7.300z'), bow: svg('M4 1c6 2 9 5 9 7s-3 5-9 7l-.5-1C8 12 11 9.800 11 8S8 4 3.500 2zM3.600 2h.8v12h-.8zM1 7.500h12v1H1z'),
  horse: svg('M4 15c0-4 2-5 2-7-1 .5-2.500 1-3.500.8L1.500 7.500 4 4l1-2.500 1.200 1C10 2.500 13 5.500 13 10v5z'), who: svg('M8 1.500a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 0 1 0-4.600zM3 5a1.800 1.800 0 1 1 0 3.600A1.800 1.800 0 0 1 3 5zm10 0a1.800 1.800 0 1 1 0 3.600A1.800 1.800 0 0 1 13 5zM4 14c0-4.500 1.500-6.800 4-6.800s4 2.300 4 6.800zM0 14c0-3 1-4.600 2.900-4.600.3 0 .5 0 .7.1C3 10.800 2.800 12.300 2.800 14zM13.200 14c0-1.700-.2-3.200-.8-4.500.2-.1.400-.1.700-.1 1.900 0 2.900 1.600 2.900 4.600z'),
};
const chip = (key, glyph, text, own = '') => { const d = document.createElement('div'); d.className = `order${own}`; d.innerHTML = `<kbd>${key}</kbd><i>${GLYPH[glyph]}</i><span>${text}</span>`; return d; };

export class Hud {
  constructor() {
    this.el = $('hud');
    this.orders = {};
    $('orders').innerHTML = ''; const own = this.kit = $('kit') || $('orders').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'kit' })); own.innerHTML = '';
    ORDERS.forEach((o, i) => $('orders').appendChild(this.orders[o] = chip(i + 1, o, ORDER_LABEL[o])));
    this.ranks = chip(6, 'open', 'Open order'); this.fire = chip('T', 'fire', 'Hold fire'); this.rally = chip('R', 'rally', 'Rally'); this.defy = chip('G', 'defy', 'Challenge'); this.gate = chip('O', 'gate', 'Open gate'); this.sally = chip('Y', 'sortie', 'Burn engines'); this.back = chip('H', 'retire', 'Fall back'); this.defy.style.display = this.gate.style.display = this.sally.style.display = this.back.style.display = 'none';
    $('orders').append(this.ranks, this.fire, this.rally, this.defy, this.gate, this.sally, this.back);
    this.foe = $('foe') || $('chief').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'foe', hidden: true, innerHTML: '<b></b><div class="bar"><i></i></div>' }));
    // what he does himself: what is in his hands, and his horse
    this.pila = chip('F', 'pilum', 'Pilum', ' own'); this.arms = chip('X', 'arms', '', ' own'); this.bow = chip('C', 'bow', '', ' own'); this.mount = chip('E', 'horse', 'Dismount', ' own'); this.arms.style.display = this.bow.style.display = 'none';
    this.over = chip('Space', 'over', 'Jump down', ' own now'); this.over.style.display = 'none'; // at the edge of a wall
    own.append(this.mount, this.over, this.pila, this.arms, this.bow);
    this.awake = 0; // seconds for which the names of the orders stay up
    this.group = 'all';
    this.groupEl = chip('Tab', 'who', '', ' group');
    $('orders').prepend(this.groupEl);
    this.cards = new Cards($('units')); this.unitRows = this.cards.rows;
    this.radar = new Radar($('radar'));
    this.feed = [];
  }

  /** The names of the orders come up beside their signs for a while. */
  wake(secs = 5) { this.awake = Math.max(this.awake, secs); }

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
      const how = E.burning ? 'on fire and lost' : ram && gate.open ? (gate.broken ? 'the gate is down' : 'the gate stands open') : !ram && E.done ? 'at the wall, bridge down' : few ? (mine ? (E.mate ? 'men are coming to help you' : `nobody pushing: order Advance, or push it${say(' (E)', '')}`) : 'nobody pushing it') : E.at ? (ram ? 'breaking the gate' : 'at the wall, its bridge coming down') : `${hands} of ${E.want || E.need} pushing, ${Math.max(1, Math.round(E.stop - E.d))} m to go`;
      h += `<p class="${E.burning ? 'gone' : ''}"><b>${mine ? '' : 'Their '}${ram ? 'Ram' : 'Siege tower'}</b> ${how}</p>`;
      if (!E.burning && E.heat > 0.05) h += `<div>Fire ${bar(E.heat, 'fire')}</div>`;
      if (ram && E.at && !gate.open && !E.burning) h += `<div>Gate ${bar(gate.hp / full, 'gate')}</div>`;
    }
    if (R.throwers.length) {
      const all = R.throwers, live = all.filter((T) => !T.burning && T.stones > 0), two = all.length > 1, burnt = all.filter((T) => T.burning).length, left = live.reduce((n, T) => n + T.stones, 0), held = battle.player.piece;
      h += `<p class="${live.length ? '' : 'gone'}"><b>${mine ? '' : 'Their '}Stone-thrower${two ? 's' : ''}</b> ${!live.length ? (burnt === all.length ? (two ? 'both burnt' : 'on fire and lost') : 'out of stones') : `${held ? (two ? 'one in your hands, ' : 'in your hands, ') : live.some((T) => T.hands) ? '' : 'nobody at work, '}${two && burnt ? 'one burnt, ' : ''}${left} stone${left === 1 ? '' : 's'} left`}</p>`;
    }
    const all = R.lanes.filter((l) => !l.tower && l.placed), up = all.filter((l) => l.up).length;
    if (all.length) h += `<p><b>${mine ? '' : 'Their '}Ladders</b> ${up} up, ${all.length - up} ${battle.player.work?.bear != null ? 'to come, one of them in your hands' : mine && !up && battle.units.every((u) => u.team !== TEAM.ROME || u.bow || u.order === 'hold') ? 'waiting for Advance' : 'to come'}</p>`;
    if (this.siegeWas !== h) { this.siegeWas = h; el.innerHTML = h; }
  }

  reset(battle) {
    this.cards.reset(battle.units.filter((u) => u.team === TEAM.ROME && !u.mates));
    this.mates = battle.units.find((u) => u.mates)?.agents || []; this.matesEl ??= $('self').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'mates' })); this.matesEl.innerHTML = this.mates.map((a) => `<div title="${a.name}"><span style="${faceStyle(a.mate)}"></span><i><b></b></i></div>`).join('');
    $('feed').innerHTML = ''; this.feed = []; this.awake = 16; this.busyT = 0;
    this.markT = this.blowT = this.hurtT = 0; this.watching = null; $('hurt').style.opacity = $('hitmark').style.opacity = $('blow').style.opacity = 0;
    $('nameA').textContent = battle.sides?.[0] || 'Rome'; $('nameB').textContent = battle.sides?.[1] || 'Gauls';
  }

  say(text, tone = '') {
    const same = this.feed.findIndex((f) => f.p.textContent === text); if (same >= 0) this.feed.splice(same, 1)[0].p.remove(); // (said again while it is still up: once is enough)
    const p = document.createElement('p');
    p.textContent = text; p.className = tone;
    $('feed').appendChild(p);
    requestAnimationFrame(() => p.classList.add('on'));
    const item = { p, t: 5.5 };
    this.feed.push(item);
    while (this.feed.length > 3) this.feed.shift().p.remove();
    this.feed.forEach((f, i) => f.p.classList.toggle('old', i < this.feed.length - 1));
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

  /** Where the standards are that somebody ought to be going after: one of ours that has fallen or been carried off, and one of theirs there for the taking. */
  standards(battle, camera, p, above) {
    const box = this.flags ||= $('chief').parentNode.appendChild(Object.assign(document.createElement('div'), { id: 'flags' })), list = battle && battle.standards.list; let n = 0;
    if (list && list.length && !p.dead) for (const S of list) {
      const ours = S.team === p.team, gone = S.state === 'taken'; if (S.by === p ? true : ours ? S.state !== 'down' && !gone : S.state !== 'down') continue;
      const d = Math.hypot(S.x - p.x, S.z - p.z); if (!above && d > (ours ? (gone ? 90 : 60) : 22)) continue; if (n > 5) break;
      this.v ||= camera.position.clone(); this.v.set(S.x, S.y + 2.35, S.z).project(camera); if (this.v.z >= 1) continue; const x = Math.max(-0.94, Math.min(0.94, this.v.x)), y = Math.max(-0.8, Math.min(0.78, this.v.y)); if (!ours && (x !== this.v.x || y !== this.v.y)) continue;
      const el = box.children[n] || box.appendChild(document.createElement('div')); n++; const text = `${ours ? gone ? 'Our standard, taken' : 'Our standard' : 'Their standard'}${d > 12 && !above ? `, ${Math.round(d)} m` : ''}`;
      el.hidden = false; el.className = ours ? gone ? 'lost' : 'ours' : 'theirs'; if (el.textContent !== text) el.textContent = text; el.style.transform = `translate(-50%, -100%) translate(${((x + 1) * innerWidth) / 2}px, ${((1 - y) * innerHeight) / 2}px)`;
    }
    for (let i = n; i < box.children.length; i++) box.children[i].hidden = true;
  }

  update(battle, input, dt) {
    const r = battle.count(TEAM.ROME), g = battle.count(TEAM.GAUL);
    // what is not needed just now stands back: the names of the orders, his own state while he is whole and nobody is near, the kit he is not using
    this.awake = Math.max(0, this.awake - dt); if ((this.lookT = (this.lookT || 0) - dt) <= 0) { this.lookT = 0.4; const p = battle.player; let foes = false; battle.near(p.x, p.z, 14, (a) => { if (a.team !== p.team && !a.dead) foes = true; }); this.busy = foes || p.hp < p.maxHp * 0.97 || p.stamina < 90 || p.state !== 'idle'; if (this.busy) this.busyT = 4; }
    this.busyT = Math.max(0, (this.busyT || 0) - dt); this.el.classList.toggle('quiet', !(this.awake > 0)); this.el.classList.toggle('easy', !(this.busyT > 0));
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
    const mark = !p.dead && battle.potMark(p, battle.input.aim), lad = p.dead ? null : p.shove || battle.ladderBy(p), wall = battle.walls, gun = lad || !wall ? null : wall.offer(p), edge = wall && !p.dead ? wall.edge(p) : null, task = p.dead ? null : p.work || battle.taskBy(p), pole = p.dead ? null : p.stoops || battle.standards.by(p);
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
    if (this.edgeText !== (edge?.text || '')) { this.edgeText = edge?.text || ''; this.over.style.display = edge ? '' : 'none'; if (edge) this.over.lastChild.textContent = edge.text; }
    { // the gate, for whoever is holding the town
      const on = !!wall && wall.works && p.team === battle.home && !p.dead; if (this.gateOn !== on) { this.gateOn = on; this.gate.style.display = on ? '' : 'none'; }
      if (on) { const g = wall.gate, busy = wall.wanted !== g.open, text = busy ? (wall.wanted ? 'Opening…' : 'Shutting…') : g.open ? 'Shut gate' : 'Open gate'; if (this.gate.lastChild.textContent !== text) this.gate.lastChild.textContent = text; this.gate.classList.toggle('on', g.open); }
      const last = !!wall && !battle.rampart.camp && p.team === battle.home && !p.dead; if (this.backOn !== last) { this.backOn = last; this.back.style.display = last ? '' : 'none'; } // the wall given up, and the town held from the middle of it
      const S = wall?.sortie, able = on && !!(S.party || S.mark()); if (this.sallyOn !== able) { this.sallyOn = able; this.sally.style.display = able ? '' : 'none'; } // men to go out and burn an engine, while there is one to burn
      if (able) { const text = !S.party ? 'Burn engines' : S.party.phase === 'form' ? 'Forming up…' : S.party.phase === 'out' ? 'They are out' : 'Coming back'; if (this.sally.lastChild.textContent !== text) this.sally.lastChild.textContent = text; this.sally.classList.toggle('on', !!S.party); }
    }
    // the horse: how it is, and what E would do just now
    const h = p.horse;
    $('horseMeter').style.display = h && !h.dead ? '' : 'none';
    this.mount.style.display = (h || lad || gun || task || pole) && !p.dead ? '' : 'none'; this.mount.classList.toggle('now', !!(pole || lad || (gun && gun.what !== 'unpiece') || task) || (!!h && !h.dead && !p.mounted && Math.hypot(h.x - p.x, h.z - p.z) < 3));
    if (pole) {
      const text = p.stoops ? 'Pulling it up…' : pole.team === p.team ? 'Take up our standard' : 'Take their standard';
      if (this.mount.firstChild.textContent !== 'E') this.mount.firstChild.textContent = 'E';
      if (this.mount.lastChild.textContent !== text) this.mount.lastChild.textContent = text;
      this.mount.classList.remove('cool');
    } else if (lad) {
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
      const text = gun.text;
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
      if (p.piece) { const T = p.piece; stance = T.stones <= 0 ? 'no stones left' : (T.t > 0 ? `winding down, ${Math.ceil(T.t / Math.min(1.9, Math.max(1, T.hands) / 3))}` : 'ready to loose') + ` · ${T.stones} stones`; }
      else if (p.aloft) { const s = p.aloft; stance = s.broken ? 'smashed' : s.bolts <= 0 ? 'no bolts left' : (s.t > 0 ? `winding back, ${Math.ceil(s.t)}` : 'ready to loose') + ` · ${s.bolts} bolts`; }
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
