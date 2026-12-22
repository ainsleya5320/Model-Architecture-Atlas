// What a man has in his right hand. Until he comes to blows he carries his javelin, point up, with the sword in its
// scabbard; once it is thrown, or the enemy is on him, he draws. Only for show: the rules know nothing of it, and a
// blow that comes in the middle of a draw simply finds the sword already out.
import { STOW } from '../soldier/labour.js';
import { poised } from './pins.js';

export const DRAW = 0.62, OUT = 0.4; // seconds to draw; how far through it the blade leaves the scabbard
const CALM = 3.5; // seconds without an enemy near before he takes up a javelin again
/** What a man with a javelin at the upright does in place of the ordinary gaits. */
export const UPRIGHT = { stand: 'j_stand', ready: 'j_stand', guard: 'j_stand', walk: 'j_walk', jog: 'j_jog', sprint: 'j_jog' };

const SECOND = 5; // his spear is gone and the sword is in his hand

export class Hands {
  clear(agents) {
    this.jav = new Uint8Array(agents.map((a) => (a.ammo > 0 && !a.bearer && !a.st.bow ? 1 : 0)));
    this.t = new Float32Array(agents.length).fill(-1); this.low = new Float32Array(agents.length); this.calm = new Float32Array(agents.length).fill(9);
    this.out = { stow: 0, draw: -1, pitch: null, carry: false, low: 0, knife: false };
  }
  /** Moves one man on by dt and says how to draw him: what is put away, how far through a draw he is, and the pitch of the javelin in his fist (null: none). */
  step(a, dt) {
    const o = this.out, i = a.id; o.stow = 0; o.draw = -1; o.pitch = null; o.carry = false; o.low = 0; o.knife = false;
    if (a.bearer) return o;
    if (a.st.bow) { // the bow, until somebody is close enough to be past arguing with: then it goes over his shoulder and out comes the knife
      if (a.dead) { o.stow = this.jav[i] ? 2 : 1; return o; }
      const near = !a.routing && a.kind !== 'shoot' && a.target && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 14, blow = a.state === 'attack' && a.kind !== 'shoot';
      this.calm[i] = near || blow ? 0 : this.calm[i] + dt;
      const want = !(a.state === 'attack' && a.kind === 'shoot') && !STOW[a.anim] && (near || blow || (this.jav[i] && this.calm[i] < 1.6)) ? 1 : 0;
      if (want !== this.jav[i]) { this.jav[i] = want; this.t[i] = want && a.state === 'idle' && Math.abs(a.speed) < 1.6 ? 0 : -1; }
      if (this.t[i] >= 0) { this.t[i] += dt / DRAW; if (this.t[i] >= 1 || a.state !== 'idle') this.t[i] = -1; else o.draw = this.t[i]; }
      o.stow = !want ? 1 : o.draw >= 0 && o.draw < OUT ? 3 : 2; o.knife = !!want; return o;
    }
    if (a.sword) { // the shaft is broken, or left at the foot of a ladder: out comes the sword
      if (this.low[i] > -1) { this.low[i] = -1; this.t[i] = a.climb > 0 || a.dead ? -1 : 0; }
      if (this.t[i] >= 0) { this.t[i] += dt / DRAW; if (this.t[i] >= 1 || a.state !== 'idle' || a.climb > 0) this.t[i] = -1; else o.draw = this.t[i]; }
      o.stow = o.draw >= 0 && o.draw < OUT ? 1 : SECOND; return o;
    }
    if (a.st.spear) { // upright until there is somebody to point it at: then the front two ranks bring it down (and the rest as they are needed)
      const u = a.unit, near = u && !u.routed && (a.target || (a.slot < u.cols * 2 && u.enemyDist < (u.order === 'charge' ? 16 : 32)));
      this.calm[i] = near || a.state !== 'idle' ? 0 : this.calm[i] + dt;
      const down = !a.routing && !a.waits && (this.calm[i] < 1.5 && (near || this.low[i] > 0)); // (not up again the moment his man is down; and a man waiting behind the front ranks keeps his up)
      this.low[i] = a.state !== 'idle' ? 1 : Math.max(0, Math.min(1, this.low[i] + (down ? dt : -dt) / (0.32 + 0.2 * a.seed)));
      o.low = this.low[i]; return o;
    }
    const pitch = -1.42 + 0.09 * Math.min(5, Math.abs(a.speed || 0));
    if (a.dead) { if (this.jav[i] && a.ammo > 0) { o.stow = 1; o.pitch = pitch * Math.max(0, 1 - a.stateT * 1.6); } return o; }
    if (a.state === 'attack' && a.kind === 'throw') {
      this.jav[i] = 1; this.t[i] = -1; this.calm[i] = 0;
      o.stow = 1; if (poised(a)) o.pitch = -0.22;
      return o;
    }
    const busy = !!STOW[a.anim] || a.carry || a.crew || a.aloft || a.climb > 0;
    const quiet = a.ammo > 0 && !a.target && !a.routing && !busy && a.state !== 'attack';
    if (this.jav[i] && !quiet) { this.jav[i] = 0; this.calm[i] = 0; if (a.state === 'idle' && Math.abs(a.speed) < 1.6 && !busy && !a.routing) this.t[i] = 0; }
    else if (!this.jav[i] && quiet) { if ((this.calm[i] += dt) > CALM) { this.jav[i] = 1; this.t[i] = -1; } } else this.calm[i] = 0;
    if (this.t[i] >= 0) {
      this.t[i] += dt / DRAW;
      if (this.t[i] >= 1 || a.state !== 'idle' || Math.abs(a.speed) > 2.4 || busy) this.t[i] = -1;
      else { o.draw = this.t[i]; o.stow = o.draw < OUT ? 1 : 0; }
    }
    if (this.jav[i]) { o.stow = 1; o.pitch = pitch; o.carry = true; }
    return o;
  }
}
