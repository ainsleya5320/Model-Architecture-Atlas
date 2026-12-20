// The player's own soldier: a normally skinned figure whose legs and upper body are animated
// separately, so you can walk while winding up a cut or holding a block.
import * as THREE from 'three';
import { splitClip } from '../soldier/anim.js';

const FADE = 0.14;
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
    this.legT = 0;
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

  update(p, dt, enemyNear) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = p.yaw;

    let lower, upper, upperT;
    const v = p.speed;
    if (v > 3.7) lower = 'sprint'; else if (v > 1.9) lower = 'jog'; else if (v > 0.3) lower = 'walk'; else lower = enemyNear || p.state !== 'idle' ? 'guard' : 'stand';
    const li = this.info[lower];
    this.legT += dt * (li.speed ? Math.max(0.5, Math.min(1.5, v / li.speed)) * (p.forward < -0.3 ? -1 : 1) : 1);
    let lowerT = this.legT;

    if (p.dead || FULL_BODY.has(p.anim) && (p.state === 'hit' || p.state === 'stagger')) {
      lower = upper = p.anim; lowerT = upperT = p.dead ? p.stateT : p.animT;
    } else if (p.state === 'chamber' || p.state === 'attack') {
      upper = p.kind; upperT = p.animT;
    } else if (p.state === 'guard') {
      upper = 'block'; upperT = Math.min(0.3, p.stateT * 1.6);
    } else {
      upper = lower; upperT = lowerT;
    }
    this.set('lower', lower, lowerT, dt);
    this.set('upper', upper, upperT, dt);
    this.mixer.update(0);
  }
}
