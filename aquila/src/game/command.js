// The commander's view: the field from above, with time slowed, where units are picked out one by one and sent about.
// The mouse stays locked to the game, so the pointer here is our own.
import { theirs } from '../battle/names.js';
import * as THREE from 'three';
import { HDR } from '../render/chunks.js';
import { PHONE, say } from '../phone.js';
import { TEAM, BLOCK_FOR } from '../battle/sim.js';
import { gather, line } from '../battle/formation.js';

const SLOW = 0.22, EDGE = 26, DRAG = 7; // how time runs up here; the margin that scrolls the view; pixels before a press counts as a drag
const DISCS = 900, BLOWS = ['slash', 'backhand', 'thrust', 'overhead'];
const GOLD = new THREE.Color(0xe8c25a), PALE = new THREE.Color(0xe9e2d0), GREEN = new THREE.Color(0x9fc46a), RED = new THREE.Color(0xd2573f);
const ICON = {
  foot: '<path d="M8 1 6.6 3.4v6.4H4.4v1.5h2.8V15h1.6v-3.7h2.8V9.8H9.4V3.4z"/>',
  bows: '<path d="M4 1.5c6 2 6 11 0 13l-.7-1.2C7.700 11 7.700 5 3.300 2.700zM5 7.300h7V5.600L15 8l-3 2.400V8.700H5z"/>',
  horse: '<path d="M3 15c0-4 1-5 1-8 0-3 2-5 5-5.500L9.500 0l1.500 2 3 4.500-1.500 2-3-1.500c0 3 2 4 2 8z"/>',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Command {
  constructor({ camera, scene, input, hud, heightAt }) {
    Object.assign(this, { camera, input, hud, heightAt });
    this.on = false; this.k = 0; this.paused = false; this.selected = new Set(); this.over = null; this.overFoe = null;
    this.x = 0; this.z = 0; this.yaw = 0; this.far = 52; this.farNow = 52; this.px = 0; this.py = 0; this.press = null; this.plan = null; this.clicked = { t: -9, x: 0, y: 0 };
    this.eye = new THREE.Vector3(); this.at = new THREE.Vector3(); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.m = new THREE.Matrix4();
    // a disc under each man picked out, and on each place he is bound for
    const g = new THREE.RingGeometry(0.62, 1, 20, 1).rotateX(-Math.PI / 2), heart = new THREE.CircleGeometry(0.62, 16).rotateX(-Math.PI / 2);
    const both = new THREE.BufferGeometry(), a = g.toNonIndexed().attributes.position.array, b = heart.toNonIndexed().attributes.position.array, pos = new Float32Array(a.length + b.length), dim = new Float32Array(pos.length / 3);
    pos.set(a); pos.set(b, a.length); dim.fill(1, 0, a.length / 3); dim.fill(0.28, a.length / 3);
    both.setAttribute('position', new THREE.BufferAttribute(pos, 3)); both.setAttribute('dim', new THREE.BufferAttribute(dim, 1));
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, opacity: 0.8, toneMapped: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float dim; varying float vDim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDim = dim;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDim;\n#include <display_pars_fragment>').replace('#include <tonemapping_fragment>', HDR ? '#include <display_fragment>' : '').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vDim;');
    };
    this.discs = new THREE.InstancedMesh(both, mat, DISCS);
    this.discs.setColorAt(0, GOLD); this.discs.count = 0; this.discs.frustumCulled = false; this.discs.renderOrder = 2;
    scene.add(this.discs);
    this.el = document.getElementById('command'); this.flagsEl = this.el.querySelector('.flags'); this.dot = this.el.querySelector('.pointer'); this.box = this.el.querySelector('.box'); this.tip = this.el.querySelector('.tip'); this.name = this.el.querySelector('.name');
    this.flags = new Map();
  }

  reset(battle) {
    this.battle = battle; this.close(true); this.selected.clear(); this.flagsEl.innerHTML = ''; this.flags.clear();
    for (const u of battle.units) {
      const d = document.createElement('div'); d.className = `flag ${u.team === TEAM.ROME ? 'mine' : 'theirs'}`;
      d.innerHTML = `<svg viewBox="0 0 16 16">${ICON[u.group]}</svg><b></b><i><u></u></i>`; this.flagsEl.appendChild(d); this.flags.set(u, { d, n: d.children[1], bar: d.querySelector('u') });
    }
  }
  /** Up above the field, or back into the commander's own boots. */
  toggle() { if (this.deploying) this.start(); else if (this.on) this.close(); else this.open(); }
  /** Before the battle: time stands still, and units go straight to where they are sent. `then` is called when it begins. */
  deploy(then) {
    if (this.battle.deployLine === null) return false;
    this.open(); this.deploying = true; this.then = then; this.far = 74; this.el.classList.add('deploy');
    const f = this.battle.units.filter((u) => u.team === TEAM.ROME); this.x = 0; this.z = f.reduce((s, u) => s + u.cz, 0) / f.length + Math.cos(this.yaw) * 16;
    return true;
  }
  start() { if (!this.deploying) return; this.close(); this.then?.(); }
  open() {
    const p = this.battle.player;
    this.on = true; this.paused = false; this.press = this.plan = null; this.input.grab = this;
    this.yaw = this.battle.rampart || !this.k ? this.homeYaw() : this.yaw;
    this.sent = true; this.x = p.x + Math.sin(this.yaw) * 17; this.z = p.z + Math.cos(this.yaw) * 17; this.far = this.farNow = 60;
    this.px = innerWidth / 2; this.py = innerHeight / 2; this.input.attack = this.input.block = false;
    if (p.mounted) p.rein = 0;
    this.el.hidden = false; this.hud.el.classList.add('above');
  }
  close(now = false) {
    this.on = this.deploying = false; this.el.classList.remove('deploy'); this.press = this.plan = null; this.input.grab = null; if (now) this.k = 0;
    this.el.hidden = true; this.hud.el.classList.remove('above'); this.discs.count = 0;
  }
  /** Looking the way his own men face. */
  homeYaw() { const t = this.battle.town; return this.battle.rampart && this.battle.home === TEAM.ROME ? (t.side > 0 ? Math.PI : 0) : 0; }
  get pace() { return this.deploying ? 0 : !this.on || this.battle.result ? 1 : this.paused ? 0 : SLOW; }

  /** While he is looking down on the field his man fights for himself, no better than he must: he meets the blow that is coming, and strikes when none is. */
  mind(I, p) {
    I.mx = I.mz = I.fwd = I.turn = 0; I.attack = I.sprint = false; I.block = false;
    if (p.dead) return;
    const now = this.battle.time; if (!(this.next <= now + 3)) this.next = now + 0.6;
    let near = null, bd = 12, blow = null;
    this.battle.near(p.x, p.z, 3.5, (a, d2) => { if (a.team === p.team || a.routing) return; if (d2 < bd) { bd = d2; near = a; } if (a.state === 'attack' && a.victim === p && !a.struck) blow = a; });
    if (!near) { I.aim = p.yaw; return; }
    const to = blow || near, d = Math.hypot(to.x - p.x, to.z - p.z), afoot = !p.mounted && !p.aloft && !p.piece && !(p.climb > 0);
    I.aim = Math.atan2(to.x - p.x, to.z - p.z);
    if (blow) { I.block = true; I.blockDir = BLOCK_FOR[blow.kind] || 'down'; }
    else if (now >= this.next && p.stamina > 35 && d < p.st.reach + (p.mounted ? 0.4 : 0.1)) { I.attackDir = BLOWS[Math.floor(Math.random() * BLOWS.length)]; I.strike = 0.4; this.next = now + 1.7 + Math.random() * 0.8; }
    else if (p.state !== 'chamber' && p.state !== 'attack' && !(I.strike > 0)) { // (a blow asked for is not taken back: up here several frames go by to one step of the battle)
      I.block = now < this.next - 0.4; I.blockDir = 'down';
      if (afoot && d > p.st.reach * 0.85) { I.mx = Math.sin(I.aim) * 0.6; I.mz = Math.cos(I.aim) * 0.6; }
    }
  }

  // ---------- the pointer ----------
  move(dx, dy) { this.px = clamp(this.px + dx, 0, innerWidth - 1); this.py = clamp(this.py + dy, 0, innerHeight - 1); }
  wheel(dy) { this.far = clamp(this.far * Math.exp(Math.sign(dy) * 0.16), 16, 105); }
  /** By touch: the field dragged by so many pixels, and brought nearer or sent farther off. */
  pan(dx, dy) {
    const m = (2 * this.farNow * Math.tan((this.camera.fov * Math.PI) / 360)) / innerHeight, f = (dy * m) / 0.8, r = -dx * m, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.x = clamp(this.x + s * f - c * r, -110, 110); this.z = clamp(this.z + c * f + s * r, -110, 110);
  }
  zoom(k) { this.far = this.farNow = clamp(this.far * k, 16, 130); }
  /** A tap: one of his own units is picked out (or let go again), anything else is where those picked out should go. Once they have been sent, the next unit tapped begins afresh. */
  tap(x, y) {
    this.px = x; this.py = y; const on = this.hud.radar.at(x, y); if (on) { this.x = clamp(on.x, -110, 110); this.z = clamp(on.z, -110, 110); return; }
    const u = this.unitAt(x, y);
    if (u && u.team === TEAM.ROME && !u.routed && !u.mates) { if (this.sent) { this.sent = false; if (!this.selected.has(u)) this.selected.clear(); } if (this.selected.has(u)) this.selected.delete(u); else this.selected.add(u); this.onPick?.(); return; }
    if (!this.selected.size) return;
    this.down(2); this.up(2); this.sent = true;
  }
  down(button) {
    const on = this.hud.radar.at(this.px, this.py), g = on || this.ground(this.px, this.py);
    if (this.press) { this.press = this.plan = null; return; } // the other button thinks better of it
    this.press = { button, x: this.px, y: this.py, g: g && { ...g }, drag: false, map: !!on };
  }
  up(button) {
    const P = this.press; if (!P || P.button !== button) return;
    this.press = null;
    const add = this.input.keys.has('ShiftLeft') || this.input.keys.has('ShiftRight') || this.input.keys.has('ControlLeft');
    if (button === 0) {
      if (P.map) { this.x = clamp(P.g.x, -110, 110); this.z = clamp(P.g.z, -110, 110); return; } // the plan in the corner: look there
      const chip = this.chipAt(this.px, this.py); if (chip && !P.drag) { this.onChip?.(chip); return; }
      if (!add) this.selected.clear();
      if (P.drag) {
        const [x0, x1] = [P.x, this.px].sort((a, b) => a - b), [y0, y1] = [P.y, this.py].sort((a, b) => a - b);
        for (const u of this.mine()) { const s = this.screen(u); if (s && s.x > x0 && s.x < x1 && s.y > y0 && s.y < y1 + 20) this.selected.add(u); }
      } else { const u = this.unitAt(this.px, this.py); if (u && u.team === TEAM.ROME && !u.routed) { if (add && this.selected.has(u)) this.selected.delete(u); else this.selected.add(u); } }
      this.onPick?.();
    } else if (button === 2 && this.selected.size) {
      const units = this.picked(), foe = !P.drag && !P.map && this.unitAt(P.x, P.y), quick = performance.now() / 1000 - this.clicked.t < 0.4 && Math.hypot(this.clicked.x - P.x, this.clicked.y - P.y) < 12;
      this.clicked = { t: performance.now() / 1000, x: P.x, y: P.y };
      if (foe && foe.team !== TEAM.ROME && !foe.routed) { if (this.battle.setOn(units, foe)) this.hud.say(`${this.calls(units)} at the enemy ${theirs(foe)}.`); }
      else if (P.g) {
        const plan = this.plan || gather(units, P.g.x, P.g.z, this.foes());
        if (this.deploying) this.battle.place(plan);
        else if (units.every((u) => u.garrison)) {
          const g = this.ground(this.px, this.py) || P.g, x = P.drag ? (P.g.x + g.x) / 2 : P.g.x, d = this.battle.depth(P.g.z), n = this.battle.post(units, x, d);
          this.hud.say(n ? `${this.calls(units)} ${d < this.battle.rampart.d1 + 1.2 ? 'to man the wall there' : 'to stand in the street'}.` : 'They will not leave the walls. Point to a place on the wall, or behind it.');
        }
        else if (this.battle.send(plan, quick || (P.drag && add))) this.hud.say(`${this.calls(units)} ${P.drag ? 'to form line' : quick ? 'to go at the run' : 'to move up'}.`.replace('to move up', 'to move'));
      }
      this.plan = null;
    }
  }
  calls(units) { return units.length === 1 ? units[0].name : units.length === this.mine().length ? 'All troops' : `${units.length} units`; }
  mine() { return this.battle.units.filter((u) => u.team === TEAM.ROME && !u.mates && u.alive > 0 && !u.routed); }
  foes() { return this.battle.units.filter((u) => u.team === TEAM.GAUL && u.alive > 0 && !u.routed); }
  picked() { for (const u of this.selected) if (u.alive <= 0 || u.routed) this.selected.delete(u); return [...this.selected]; }
  /** The order keys speak to whoever is picked out; to everybody if nobody is. */
  order(name) { const u = this.picked(); this.battle.order(name, u.length ? u : null, u.length ? 'picked' : 'all'); }
  pick(group) { this.selected.clear(); for (const u of this.mine()) if (group === 'all' || u.group === group) this.selected.add(u); }

  /** The point of the field under a point of the screen. */
  ground(px, py) {
    const up = this.battle?.rampart ? (x, z) => this.battle.surface(x, z) : this.heightAt; // (men on a wall are pointed at where they stand)
    const o = this.camera.position, v = this.v.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(this.camera).sub(o).normalize();
    if (v.y > -0.02) return null;
    let lo = 0, hi = 0;
    for (let d = 1; d < 420; d += 2) { if (o.y + v.y * d <= up(o.x + v.x * d, o.z + v.z * d)) { hi = d; break; } lo = d; }
    if (!hi) return null;
    for (let i = 0; i < 10; i++) { const d = (lo + hi) / 2; if (o.y + v.y * d <= up(o.x + v.x * d, o.z + v.z * d)) hi = d; else lo = d; }
    return { x: o.x + v.x * hi, z: o.z + v.z * hi };
  }
  screen(u) {
    if (u.alive <= 0) return null;
    const v = this.v.set(u.cx, this.battle.surface(u.cx, u.cz) + (u.beasts ? 6 : u.mounted ? 4 : 3.1), u.cz).project(this.camera);
    return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.15 ? null : { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }
  unitAt(px, py) {
    if (this.hud.radar.at(px, py)) return null;
    const row = [...this.hud.unitRows].find(([, r]) => { const b = r.getBoundingClientRect(); return px >= b.left && px <= b.right && py >= b.top && py <= b.bottom; }); if (row) return row[0];
    let best = null, bd = PHONE ? 34 : 24;
    for (const u of this.battle.units) { const s = this.screen(u); if (!s) continue; const d = Math.hypot(s.x - px, s.y - 14 - py); if (d < bd) { bd = d; best = u; } }
    if (best) return best;
    const g = this.ground(px, py); if (!g) return null;
    let near = null, nd = 4.5;
    this.battle.near(g.x, g.z, 2.2, (a, d2) => { if (a.dead || a.gone || !a.unit) return; if (d2 < nd) { nd = d2; near = a.unit; } });
    return near;
  }
  chipAt(px, py) { for (const c of document.querySelectorAll('#orders .order')) { const b = c.getBoundingClientRect(); if (b.width && px >= b.left && px <= b.right && py >= b.top && py <= b.bottom) return c; } return null; }

  /** Once a frame: scroll, zoom, and set the camera between the commander's own view (as it now stands) and this one. */
  update(dt) {
    this.k = clamp(this.k + (this.on ? dt : -dt) * 2.6, 0, 1);
    if (this.k <= 0) return;
    if (this.on) {
      const K = this.input.keys, has = (...c) => c.some((k) => K.has(k)), live = !PHONE && this.input.locked && !this.press?.drag;
      const r = (has('KeyD', 'ArrowRight') || (live && this.px > innerWidth - EDGE) ? 1 : 0) - (has('KeyA', 'ArrowLeft') || (live && this.px < EDGE) ? 1 : 0), f = (has('KeyW', 'ArrowUp') || (live && this.py < EDGE) ? 1 : 0) - (has('KeyS', 'ArrowDown') || (live && this.py > innerHeight - EDGE) ? 1 : 0);
      this.yaw += ((has('KeyQ') ? 1 : 0) - (has('KeyE') ? 1 : 0)) * dt * 1.5;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), v = dt * (10 + this.farNow * 0.75);
      this.x = clamp(this.x + (s * f - c * r) * v, -110, 110); this.z = clamp(this.z + (c * f + s * r) * v, -110, 110);
      this.farNow += (this.far - this.farNow) * Math.min(1, dt * 9);
      const P = this.press;
      if (P && !P.drag && !P.map && Math.hypot(this.px - P.x, this.py - P.y) > DRAG) P.drag = true;
    }
    const tilt = 0.62 + 0.42 * clamp((this.farNow - 16) / 70, 0, 1), h = Math.sin(tilt) * this.farNow, b = Math.cos(tilt) * this.farNow;
    this.at.set(this.x, this.heightAt(this.x, this.z) + 1, this.z);
    this.eye.set(this.x - Math.sin(this.yaw) * b, this.at.y + h, this.z - Math.cos(this.yaw) * b);
    this.eye.y = Math.max(this.eye.y, this.heightAt(this.eye.x, this.eye.z) + 6);
    this.m.lookAt(this.eye, this.at, this.camera.up); this.q.setFromRotationMatrix(this.m);
    const k = this.k * this.k * (3 - 2 * this.k);
    this.camera.position.lerp(this.eye, k); this.camera.quaternion.slerp(this.q, k); this.camera.updateMatrixWorld();
  }

  /** The flags, the discs and the pointer, once the camera is where it is going to be. */
  draw() {
    if (!this.on) { this.discs.count = 0; return; }
    const D0 = this.press;
    if (D0?.drag && D0.button === 2 && D0.g) { const g = this.ground(this.px, this.py), u = this.picked().filter((x) => !x.garrison); this.plan = g && u.length && Math.hypot(g.x - D0.g.x, g.z - D0.g.z) > 3 ? line(u, D0.g, g) : null; if (this.plan && this.deploying) this.plan = this.battle.fit(this.plan); }
    const sel = new Set(this.picked()), under = this.press || PHONE ? null : this.unitAt(this.px, this.py);
    this.over = under;
    for (const [u, f] of this.flags) {
      const s = u.alive > 0 ? this.screen(u) : null; f.d.style.display = s ? '' : 'none'; if (!s) continue;
      f.d.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
      f.d.classList.toggle('on', sel.has(u)); f.d.classList.toggle('over', u === under); f.d.classList.toggle('rout', u.routed);
      f.n.textContent = u.beasts ? u.alive : Math.round(u.alive * (this.battle.scale || 1)); f.bar.style.width = `${Math.round(clamp(u.morale, 0, 100))}%`; f.bar.className = u.wavering ? 'low' : '';
    }
    for (const [u, r] of this.hud.unitRows) r.classList.toggle('picked', sel.has(u));
    let n = 0; const m = this.m, D = this.discs;
    const put = (x, z, r, c) => { if (n >= DISCS) return; m.makeScale(r, 1, r); m.setPosition(x, this.battle.surface(x, z) + 0.1, z); D.setMatrixAt(n, m); D.setColorAt(n++, c); };
    const men = (u, c) => { for (const a of u.agents) if (!a.dead && !a.gone) put(a.x, a.z, u.beasts ? 1.8 : u.mounted ? 1 : 0.5, c); };
    for (const u of sel) men(u, GOLD);
    if (under && !sel.has(under) && !under.routed) men(under, under.team === TEAM.ROME ? PALE : RED);
    const marked = new Set(); for (const u of sel) if (u.prey && u.prey !== under && !marked.has(u.prey)) { marked.add(u.prey); men(u.prey, RED); }
    const spot = {}, places = (u, x, z, facing, cols, c) => { const ghost = { cols, alive: u.alive, spacing: u.spacing, rankSpacing: u.rankSpacing, order: 'hold', facing, anchor: { x, z } }; for (let i = 0; i < u.alive; i++) { this.battle.slotPos(ghost, i, spot); put(spot.x, spot.z, u.mounted ? 0.8 : 0.34, c); } };
    if (this.plan) for (const p of this.plan) places(p.u, p.x, p.z, p.facing, p.cols, PALE);
    else for (const u of sel) if (u.posted && Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) > 3) places(u, u.anchor.x, u.anchor.z, u.facing, u.cols, GREEN); else if (u.dest) places(u, u.dest.x, u.dest.z, u.dest.facing, u.cols, GREEN);
    if (this.deploying) { const z = this.battle.deployLine; for (let x = -76; x <= 76; x += 2.5) put(x, z, 0.35, PALE); }
    D.count = n; D.instanceMatrix.needsUpdate = true; if (D.instanceColor) D.instanceColor.needsUpdate = true;
    const foe = under && under.team !== TEAM.ROME;
    this.dot.style.transform = `translate(${this.px}px, ${this.py}px)`; this.dot.className = `pointer${foe && sel.size ? ' foe' : ''}`;
    const P = this.press, box = P?.drag && P.button === 0; this.box.style.display = box ? '' : 'none';
    if (box) Object.assign(this.box.style, { left: `${Math.min(P.x, this.px)}px`, top: `${Math.min(P.y, this.py)}px`, width: `${Math.abs(P.x - this.px)}px`, height: `${Math.abs(P.y - this.py)}px` });
    this.name.style.display = under ? '' : 'none';
    if (under) { this.name.style.transform = `translate(${this.px + 16}px, ${this.py + 18}px)`; this.name.textContent = `${under.name} · ${under.routed ? 'routing' : under.wavering ? 'wavering' : under.engaged ? 'fighting' : this.doing(under)}`; }
    else if (sel.size && this.battle.ground && !PHONE) { // how the place pointed at lies, for the men who would be sent there
      const g = this.press ? null : this.ground(this.px, this.py), text = g && this.lie(g, sel); if (text) { this.name.style.display = ''; this.name.style.transform = `translate(${this.px + 16}px, ${this.py + 18}px)`; this.name.textContent = text; }
    }
    this.tip.innerHTML = this.deploying ? `<b>${sel.size ? this.calls([...sel]) : 'Draw up your army'}</b> ${sel.size ? say('Right-click where they should stand, or hold right and drag to draw their line, left to right.', 'Tap where they should stand. Or hold a finger still, then drag it, to draw their line from left to right.') : say('Click a unit, or drag a box round several.', 'Tap a unit, or several.')} Nobody may stand beyond the dotted line.${say(' Press Enter when you are ready.', '')}`
      : sel.size && [...sel].every((u) => u.garrison)
      ? `<b>${this.calls([...sel])}</b> ${say('Right-click', 'Tap')} a stretch of the wall to man it, or the street behind to come down.`
      : sel.size
      ? `<b>${this.calls([...sel])}</b> ${say('Right-click a place to march there (twice to run), an enemy to attack him. Hold right and drag to draw the line they form.', 'Tap a place to march there (twice to run), or an enemy to attack him. Hold a finger still, then drag, to draw their line.')}`
      : say('Click a unit, or drag a box round several. Tab goes through your troops by kind.', 'Tap a unit, or several. One finger moves the view, two turn it and bring it nearer.');
    this.el.querySelector('.time').textContent = this.deploying ? 'Before the battle' : this.paused ? 'Time stopped' : 'Time slowed';
  }
  lie(g, sel) {
    const G = this.battle.ground; if (G.depth(g.x, g.z) > 0.1) return G.depth(g.x, g.z) > 0.45 ? 'Deep water' : 'A ford';
    let y = 0, n = 0; for (const u of sel) { y += G.height(u.cx, u.cz); n++; } const d = G.height(g.x, g.z) - y / n;
    return Math.abs(d) < 1 ? '' : `${Math.abs(d).toFixed(0)} m ${d > 0 ? 'higher' : 'lower'} than ${n > 1 ? 'they are' : 'they stand'}`;
  }
  doing(u) { return u.team !== TEAM.ROME ? 'enemy' : this.deploying && !u.prey && u.order === 'hold' ? 'will hold' : u.prey ? `at the ${theirs(u.prey)}` : { go: 'on the march', hold: 'holding', wall: 'shields locked', follow: 'following you', advance: 'advancing', charge: 'charging' }[u.order]; }
}
