// The player's own soldier: a normally skinned figure whose legs and upper body are animated
// separately, so you can walk while winding up a cut or holding a block.
import * as THREE from 'three';
import { splitClip, RIDE_LEAN } from '../soldier/anim.js';
import { VAULT as LEAP, vaultWay } from '../soldier/vault.js';
import { STOW, CARRY } from '../soldier/labour.js';
import { WITH_LANCE, TAKE } from '../soldier/lancework.js';
import { LANCE } from '../battle/lance.js';
import { BOWMAN } from '../soldier/anim.js';
import { DRAW, OUT } from '../battle/hands.js';
import { MINE } from '../battle/repertoire.js';
import { CLIMB } from '../battle/rampart.js';

const CHANGE = 0.5, BEHIND = 2.75; // seconds to change bow for sword; which way he faces to shoot over the tail
const SHEATHE = 0.24; // seconds to put the sword up when he reaches for a javelin
const FADE = 0.14, VAULT = 0.42; // seconds: blending between clips; getting into or out of the saddle
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3();
const SPRING = { from: 0.5, time: 0.4, up: 1 }; // where in the recorded jump his feet leave the ground, how long he is seen springing, and how much of the landing it takes him to get up
const WAY = {}, HERE = new THREE.Vector3();
const FULL_BODY = new Set(['hit', 'hitHead', 'stagger', 'death', 'deathBack']);

export class PlayerView {
  constructor(figure, clips) {
    this.root = figure;
    this.mixer = new THREE.AnimationMixer(figure);
    this.layers = { lower: {}, upper: {} };
    this.info = {};
    for (const [name, clip] of Object.entries(clips)) {
      const parts = splitClip(clip);
      this.info[name] = clip.userData;
      for (const layer of ['lower', 'upper']) {
        const action = this.mixer.clipAction(parts[layer]);
        action.play(); action.setEffectiveWeight(0); action.timeScale = 0;
        this.layers[layer][name] = { action, weight: 0 };
      }
    }
    this.drawT = 9; this.takeT = 9; this.lance = false; this.glad = false; this.talk = null;
    this.legT = 0; this.twist = 0; this.lean = 0; this.bowed = null; this.bowT = 9; this.rise = 0; this.slope = 0; this.swing = 0;
    this.spine = ['spine_01', 'spine_02', 'spine_03'].map((n) => figure.getObjectByName(n)).filter(Boolean);
    this.neck = figure.getObjectByName('neck_01');
    // the bones this view turns by hand, each with the pose the clips last gave it (see update)
    this.turned = [...this.spine, this.neck].filter(Boolean).map((bone) => ({ bone, pose: new THREE.Quaternion(), on: false }));
    this.seated = null; this.vault = 1; this.from = new THREE.Vector3(); this.fromYaw = 0; this.leap = null; this.was = new THREE.Vector3(); this.wasYaw = 0;
    this.set('lower', 'stand', 0, 1); this.set('upper', 'stand', 0, 1);
  }

  /** Makes `name` the target clip of a layer at time t; other clips of that layer fade out. */
  set(layer, name, t, dt) {
    const set = this.layers[layer], k = dt / FADE;
    let sum = 0;
    for (const n in set) {
      const e = set[n];
      e.weight = n === name ? Math.min(1, e.weight + k) : Math.max(0, e.weight - k);
      sum += e.weight;
    }
    const info = this.info[name], d = info.duration;
    for (const n in set) {
      const e = set[n];
      e.action.setEffectiveWeight(sum > 0 ? e.weight / sum : 0);
      if (n === name) e.action.time = info.loop ? ((t % d) + d) % d : Math.min(Math.max(t, 0), d - 1e-3);
    }
  }

  /** seat: where the saddle is relative to the horse's feet, when the player is mounted. aim: where he is looking. */
  update(p, dt, enemyNear, seat = null, aim = 0, tilt = null, perch = null) {
    // getting up or down (or being thrown) carries the body between the ground and the saddle in a short arc
    const up = !!seat;
    if (this.seated !== null && this.seated !== up) { this.from.copy(this.root.position); this.fromYaw = this.root.rotation.y; this.vault = 0; this.leap = null;
      if (p.saddling > 0 && perch && !p.dead) { // from whichever side of the horse he is on
        const side = up ? Math.sign(Math.cos(perch.yaw) * (this.from.x - perch.x) - Math.sin(perch.yaw) * (this.from.z - perch.z)) || 1 : 1;
        this.leap = { up, side, t: 0, ground: this.from.y, clip: side > 0 ? 'vault' : 'vaultR' };
      }
    }
    this.seated = up;
    this.root.position.set(p.x + (seat ? seat.x : 0), p.y + (seat ? seat.y : 0), p.z + (seat ? seat.z : 0));
    this.root.rotation.set(seat && tilt && !p.dead ? tilt.pitch : 0, p.yaw, seat && tilt && !p.dead ? tilt.roll : 0, 'YXZ'); // he goes over with his horse in a turn
    if (this.leap && (p.dead || !perch || !(p.saddling > 0) && this.leap.t < 0.8 || p.state === 'hit' || p.state === 'stagger')) { this.from.copy(this.was); this.fromYaw = this.wasYaw; this.vault = 0; this.leap = null; } // knocked off it half way
    if (this.leap) this.leapOn(p, dt, perch);
    else if (this.vault < 1) {
      this.vault = Math.min(1, this.vault + dt / VAULT);
      const f = this.vault, e = f * f * (3 - 2 * f), turn = Math.atan2(Math.sin(p.yaw - this.fromYaw), Math.cos(p.yaw - this.fromYaw));
      this.root.position.lerpVectors(this.from, this.root.position, e);
      this.root.position.y += Math.sin(Math.PI * f) * 0.28;
      this.root.rotation.y = this.fromYaw + turn * e;
    }

    let lower, upper, upperT;
    const v = p.speed;
    if (v > 3.7) lower = 'sprint'; else if (v > 1.9) lower = 'jog'; else if (v > 0.3) lower = 'walk'; else lower = enemyNear || p.state !== 'idle' ? 'guard' : 'stand';
    const li = this.info[lower];
    this.legT += dt * (li.speed ? Math.max(0.5, Math.min(1.5, v / li.speed)) * (p.forward < -0.3 ? -1 : 1) : 1);
    let lowerT = this.legT;

    if (p.dead || FULL_BODY.has(p.anim) && (p.state === 'hit' || p.state === 'stagger')) {
      lower = upper = p.anim; lowerT = upperT = p.dead ? p.stateT : p.animT; const w = this.hurt; // (hurt: how the rest would take the same blow, from battle/repertoire.js)
      if (!p.dead && w && w.way !== p.anim && this.info[w.way]) { lower = upper = w.way; lowerT = upperT = w.t; if (seat && this.info['m_' + w.way]) upper = 'm_' + w.way; }
    } else if (p.state === 'chamber' || p.state === 'attack') {
      upper = p.kind; upperT = p.animT;
      if (p.kind === 'bash' && !seat) { lower = 'bash'; lowerT = p.animT; }
      // each blow is struck in one of a few ways; standing still his legs drive it as well
      if (MINE[p.kind] && !p.lance && !p.bow) {
        if (p.stateT < this.struckT || !this.mine || this.mineOf !== p.kind) if (p.state === 'chamber' || this.mineOf !== p.kind || !this.mine) { const list = MINE[p.kind].filter((n) => n !== this.last); this.mineOf = p.kind; this.last = this.mine = list[Math.floor(Math.random() * list.length)]; }
        const still = !seat && Math.abs(p.speed) < 0.5 && !(p.climb > 0); if (still && this.info[this.mine]) { upper = lower = this.mine; lowerT = p.animT; } else if (this.info['m_' + this.mine]) upper = 'm_' + this.mine;
      }
    } else if (p.state === 'guard') {
      upper = 'block'; upperT = Math.min(0.3, p.stateT * 1.6);
      if (this.took && this.info['m_' + this.took.way]) { upper = 'm_' + this.took.way; upperT = this.took.t; } // (and gives under the blow, as the rest do)
      if (p.roof && !seat) { upper = 'roof'; upperT = p.stateT; } // under a wall it goes over his head
    } else {
      if (p.stoops && !seat && this.info.crouch) { lower = 'crouch'; lowerT = p.animT; }
      upper = lower; upperT = lowerT;
    }
    this.struckT = p.state === 'chamber' || p.state === 'attack' ? p.stateT : 9; if (this.struckT === 9) this.mine = null;
    // in the saddle the legs stay put, and the body turns from the waist towards whatever the rider is dealing with
    if (seat && !p.dead) { lower = 'm_stand'; lowerT = 0; if (upper === 'walk' || upper === 'jog' || upper === 'sprint') { upper = enemyNear ? 'guard' : 'stand'; } }
    // on a ladder: hand over hand, facing it, unless he has a blow or his guard in hand
    if (p.climb > 0 && !p.span && !p.dead && !seat) { if (upper === lower) { upper = 'climb'; upperT = p.climbT; } lower = 'climb'; lowerT = p.climbT; this.root.rotation.y = p.wallYaw; }
    // up the back of a tower: that ladder stands straight up, and he with it
    if (p.rung && !p.dead) { if (p.climb > 0) this.root.rotation.x = -CLIMB.lean * 0.8; else { lower = upper = 'walk'; lowerT = upperT = this.legT; this.root.rotation.y = p.wallYaw; } }
    // over the edge, and down
    if (!p.dead && !seat && (p.leap || p.landT > 0)) {
      if (p.leap) { const t = p.leap.t; if (t < SPRING.time && !p.leap.off) { lower = upper = 'leapUp'; lowerT = upperT = SPRING.from + t; } else { lower = upper = 'leapAir'; lowerT = upperT = t * 1.2; } this.landed = 0; }
      else { lower = upper = 'leapDown'; this.landed = (this.landed || 0) + dt; lowerT = upperT = Math.min(SPRING.up, this.landed * (SPRING.up / Math.max(0.3, p.landH + 0.12))); }
    }
    // working a bolt-thrower, or with his shoulder to a ladder
    if (!p.dead && !seat && p.state === 'idle') {
      if (p.hauling && Math.abs(p.speed) < 0.6) { lower = upper = 'heave'; this.workT = (this.workT || 0) + dt; lowerT = upperT = this.workT; this.root.rotation.y = p.haulYaw; }
      if (p.aloft) { lower = upper = 'serve'; this.workT = p.aloft.t > 0.3 && p.aloft.bolts > 0 ? (this.workT || 0) + dt : 0; lowerT = upperT = this.workT; this.root.rotation.y = p.aloft.yaw; }
      else if (p.piece) { lower = upper = 'serve'; this.workT = p.piece.t > 0.4 && p.piece.stones > 0 ? (this.workT || 0) + dt : 0; lowerT = upperT = this.workT; this.root.rotation.y = p.piece.yaw; }
      else if (p.shove) { lower = upper = 'heave'; this.workT = (this.workT || 0) + dt; lowerT = upperT = this.workT; this.root.rotation.y = p.shoveYaw; }
    }
    // pushing an engine, or with a ladder on his arm
    if (!p.dead && !seat && p.state === 'idle' && p.work) {
      const E = p.work.E;
      if (E && p.station) { const beat = E.at && E.kind === 'ram'; lower = upper = beat ? 'swing' : 'push'; if (!beat) this.workT = (this.workT || 0) + (dt * E.v) / 1.25; lowerT = upperT = beat ? (E.swing + 1) / 2 : this.workT; }
      else if (p.carry && CARRY[lower]) { lower = upper = CARRY[lower]; upperT = lowerT; }
    }
    if (this.leap) { lower = upper = this.leap.clip; lowerT = upperT = this.leap.u; }
    // the spear taken up from where it hangs by the saddle, or put back and the sword drawn
    const driven = p.lance && p.state === 'attack' && p.drove && p.stateT < p.drove + 0.3; if (p.state !== 'attack') p.drove = 0; // (the spear has just gone home with the horse behind it: he holds it in and takes the shock)
    if (this.lance === null) { this.lance = !!p.lance; this.takeT = 9; } // (a new battle: he has it already)
    if (this.lance !== !!p.lance) { this.lance = !!p.lance; if (seat && !p.dead) { if (p.lance) this.takeT = 0; else { this.takeT = 9; this.drawT = 0; } } }
    // the javelin gone, he draws his sword; and with the enemy running and nothing else to do, he raises it
    const threw = (p.state === 'attack' || p.state === 'chamber') && p.kind === 'throw';
    if (threw && !this.threw && !(this.drawT < DRAW * OUT)) this.sheathT = SHEATHE;
    this.threw = threw; this.sheathT = threw && p.state === 'chamber' ? Math.max(0, (this.sheathT || 0) - dt) : 0; // the sword goes home before the javelin comes up
    if (threw) this.drawT = 0; else if (p.dead || p.state !== 'idle' || this.leap || upper === 'serve' || upper === 'heave' || upper === 'climb' || p.leap || p.rung || p.work || p.lance) this.drawT = 9;
    const drawing = this.drawT < DRAW && !threw;
    if (this.sheathT > 0) { upper = 'drawR'; upperT = DRAW * (OUT + 0.35 * (this.sheathT / SHEATHE)); }
    else if (drawing) { upper = 'drawR'; upperT = this.drawT; this.drawT += dt; }
    else if (this.glad && !p.dead && p.state === 'idle' && Math.abs(p.speed) < 0.5 && (upper === 'stand' || upper === 'guard')) { upper = 'cheer'; upperT = this.cheerT = (this.cheerT || 0) + dt; }
    if (this.talk !== null && !p.dead && p.state === 'idle') { upper = 'speak'; upperT = this.talk; if (!seat) { lower = 'speak'; lowerT = this.talk; } this.drawT = 0; }
    let spear = 0;
    if (p.lance && !p.dead && !threw && upper !== 'speak' && !this.leap) {
      if (this.takeT < TAKE.time && (p.state === 'idle' || p.state === 'guard')) { upper = 'x_take'; upperT = this.takeT; spear = this.takeT > TAKE.time * TAKE.has ? 32 : 0; this.takeT += dt; }
      else { spear = 32; this.takeT = 9; if (p.couched || driven) { upper = 'x_couch'; upperT = this.legT; } else upper = upper === 'cheer' ? upper : WITH_LANCE[upper] || upper; }
    }
    // his bow: out in place of the rest, sword sheathed and shield on his back
    let bowed = 0;
    if (this.bowed === null) { this.bowed = !!p.bow; this.bowT = 9; }
    if (this.bowed !== !!p.bow) { this.bowed = !!p.bow; this.bowT = 0; if (!p.bow && !p.lance) this.drawT = 9; }
    this.bowT += dt; this.swing = 0;
    const changing = this.bowT < CHANGE && !p.dead && !this.leap && p.state === 'idle';
    if (changing) { upper = 'drawR'; upperT = p.bow ? DRAW * (1 - this.bowT / CHANGE) * 0.8 : DRAW * (0.2 + 0.8 * this.bowT / CHANGE); }
    if ((p.bow ? this.bowT > CHANGE * 0.45 : this.bowT < CHANGE * 0.45) && !p.dead && !threw && upper !== 'speak') bowed = 67;
    if (p.bow && !p.dead && !changing && !threw && upper !== 'speak' && !this.leap) {
      const shot = p.kind === 'shoot' && (p.state === 'chamber' || p.state === 'attack');
      if (shot) {
        const side = seat ? Math.atan2(Math.sin(aim - p.yaw), Math.cos(aim - p.yaw)) : 0;
        if (seat) { this.over = p.state === 'chamber' && p.stateT < dt * 1.5 || this.over === undefined ? (Math.abs(side) > 2.1 ? 'B' : side > 0.85 ? 'L' : 'F') : this.over === 'F' && side > 1.05 ? 'L' : this.over === 'L' && side < 0.65 ? 'F' : this.over !== 'B' && Math.abs(side) > 2.35 ? 'B' : this.over === 'B' && Math.abs(side) < 1.9 ? 'L' : this.over; }
        const still = !seat && Math.abs(p.speed) < 0.35; upper = seat ? 'm_shoot' + this.over : still ? 'shoot' : 'm_shootF'; upperT = p.animT; if (still) { lower = 'shoot'; lowerT = p.animT; }
        this.swing = seat ? (this.over === 'B' ? Math.atan2(Math.sin(side - BEHIND), Math.cos(side - BEHIND)) : side - (this.over === 'L' ? Math.PI / 2 : 0.2)) : still ? 0 : -0.2;
      } else if (upper === 'cheer') upper = 'b_cheer'; else if (seat) upper = 'm_b_stand', upperT = this.legT; else if (BOWMAN[upper]) { upper = BOWMAN[upper]; if (lower === 'guard') lower = 'b_stand'; }
    }
    const stow = p.dead ? 0 : bowed ? bowed : p.lance ? spear + (upper === 'speak' ? 3 : 1) : drawing && this.drawT < DRAW * OUT ? 1 : upper === 'speak' ? 3 : STOW[upper] || (threw && !(this.sheathT > 0) ? 1 : 0);
    this.root.userData.mesh.material.userData.uniforms.stow.value = stow;
    if (this.held) [upper, upperT] = this.held; // test: one pose, held
    const cut = this.held ? 1 : this.leap && this.leap.first ? 1 : dt; // (the clip begins where he stands, so it is not faded into)
    this.set('lower', lower, lowerT, cut);
    this.set('upper', upper, upperT, cut);
    if (this.leap) { this.leap.first = false; if (this.leap.t >= 1) { this.leap = null; this.vault = 1; this.drawT = 0; } }
    this.was.copy(this.root.position); this.wasYaw = this.root.rotation.y;
    // Take last frame's turns of the spine and neck off again before the clips are applied. The mixer writes a bone only
    // when its blended value has changed, so under a held pose (a guard, a block) it would leave last frame's turn in
    // place, the next one would go on top of it, and the rider's body would wind round and round.
    for (const t of this.turned) if (t.on) { t.bone.quaternion.copy(t.pose); t.on = false; }
    this.mixer.update(0);
    let want = 0;
    if (bowed && p.kind === 'shoot' && (p.state === 'chamber' || p.state === 'attack')) want = Math.max(-1.1, Math.min(1.1, this.swing));
    else if (seat && !p.dead && !this.leap && (p.state !== 'idle' || enemyNear)) { let d = aim - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); want = p.couched || driven ? Math.max(-LANCE.swing, Math.min(LANCE.across, d)) : Math.max(-1.5, Math.min(1.5, d)); }
    this.twist += (want - this.twist) * Math.min(1, dt * 9);
    // he leans into the gallop, less so with a blow in hand, and keeps his head up
    const fast = seat && !p.dead ? Math.max(0, Math.min(1, (Math.abs(p.speed) - 3.5) / 4.5)) : 0;
    this.lean += (fast * RIDE_LEAN * (p.state === 'idle' ? 1 : p.couched ? 0.2 : 0.45) - this.lean) * Math.min(1, dt * 4);
    if (this.lean > 0.005 && this.spine.length) {
      SIDE.set(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
      this.turn(this.spine[0], SIDE, this.lean);
      if (this.neck) this.turn(this.neck, SIDE, -this.lean * 0.65);
    }
    // drawing on somebody above or below him, he leans back or bends to it
    const steep = bowed && p.state === 'chamber' && p.kind === 'shoot' && this.slope ? Math.max(-0.6, Math.min(0.7, this.slope)) : 0; this.rise += (steep - this.rise) * Math.min(1, dt * 7);
    if (Math.abs(this.rise) > 0.01 && this.spine.length) { const y = seat ? aim : this.root.rotation.y; SIDE.set(Math.cos(y), 0, -Math.sin(y)); for (const b of this.spine) this.turn(b, SIDE, -this.rise / this.spine.length); }
    if (Math.abs(this.twist) > 0.01 && this.spine.length) {
      // a turn about the vertical, shared between the spine bones
      for (const b of this.spine) this.turn(b, UP, this.twist / this.spine.length);
    }
  }

  /** Carries his body up to the horse and into the saddle, or out of it and down again: the clip poses him, this moves him. */
  leapOn(p, dt, perch) {
    const L = this.leap; L.first = L.t === 0; L.t = Math.min(1, L.t + dt / (L.up ? LEAP.up : LEAP.down));
    const u = L.u = L.up ? L.t : 1 - L.t, w = vaultWay(u, L.side, WAY), c = Math.cos(perch.yaw), s = Math.sin(perch.yaw), root = this.root;
    // on the ground he goes between where he stood (or is to stand) and the horse's side
    const g = L.up ? this.from : HERE.set(p.x, p.y, p.z), k = Math.max(0, 1 - u / 0.26), near = k * k * (3 - 2 * k), low = L.up ? L.ground : p.y;
    root.position.set(perch.x + c * w.x + s * w.z, low + (perch.y - low) * w.h, perch.z - s * w.x + c * w.z).lerp(g, near);
    const yaw = perch.yaw + w.yaw, to = L.up ? this.fromYaw : p.yaw;
    root.rotation.set(0, yaw + Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * near, 0, 'YXZ');
  }

  /** Turns a bone about an axis given in the world, on top of whatever the clips have just set. Only for the bones in this.turned. */
  turn(b, axis, angle) {
    const t = this.turned.find((e) => e.bone === b);
    if (!t.on) { t.pose.copy(b.quaternion); t.on = true; }
    b.parent.updateWorldMatrix(true, false);
    const pq = b.parent.getWorldQuaternion(Q1), local = Q2.copy(pq).invert().multiply(Q3.setFromAxisAngle(axis, angle)).multiply(pq);
    b.quaternion.premultiply(local);
  }
}
