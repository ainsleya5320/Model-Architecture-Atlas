// What a man has in his right hand. Until he comes to blows he carries his javelin, point up, with the sword in its
// scabbard; once it is thrown, or the enemy is on him, he draws. Only for show: the rules know nothing of it, and a
// blow that comes in the middle of a draw simply finds the sword already out.
import { STOW } from '../soldier/labour.js';
import { poised } from './pins.js';

export const DRAW = 0.62, OUT = 0.4; // seconds to draw; how far through it the blade leaves the scabbard
const CALM = 3.5; // seconds without an enemy near before he takes up a javelin again
/** What a man with a javelin at the upright does in place of the ordinary gaits. */
export const UPRIGHT = { stand: 'j_stand', ready: 'j_stand', guard: 'j_stand', walk: 'j_walk', jog: 'j_jog', sprint: 'j_jog' };

const RUNNING = new Set(['walk', 'jog', 'sprint']);
const SECOND = 5; // his spear is gone and the sword is in his hand

export class Hands {
  /** clips: how long the gaits are, by name. lancer(a): whether this horseman goes in with a spear. */
  clear(agents, clips, lancer = () => false, torch = () => false) {
    this.tor = new Uint8Array(agents.map((a) => +torch(a))); this.torT = new Float32Array(agents.length); // 1: he carries a torch; 2: he has thrown it down for his sword

    this.lan = new Uint8Array(agents.map((a) => (a.mounted && !a.bearer && !(a.ammo > 0) && lancer(a) ? 1 : 0))); // 1: he has his spear in his hand; 2: he has let it go for the sword
    this.clips = clips; this.from = new Float64Array(agents.length).fill(-1); // when a man on the move began (or will begin) to draw, by the clock of his stride
    this.jav = new Uint8Array(agents.map((a) => (a.ammo > 0 && !a.bearer && !a.st.bow ? 1 : 0)));
    this.t = new Float32Array(agents.length).fill(-1); this.low = new Float32Array(agents.length); this.calm = new Float32Array(agents.length).fill(9);
    this.hung = new Uint8Array(agents.length); // he is on a ladder, or was a moment ago, with his sword put up
    this.out = { stow: 0, draw: -1, pitch: null, carry: false, low: 0, knife: false, gait: '', lance: false, torch: false, dropped: false };
  }
  /** He begins to draw: at once if he is standing, and if he is on the move, with his next stride. */
  begin(a, i, still = 1.6) {
    this.t[i] = this.from[i] = -1; if (a.state !== 'idle') return;
    if (Math.abs(a.speed) < still || a.mounted || !RUNNING.has(a.anim)) { if (Math.abs(a.speed) < still) this.t[i] = 0; return; }
    const d = this.clips[a.anim].duration; this.from[i] = Math.ceil(a.animT / d) * d;
  }
  /** Moves a draw on: true while the blade is still to come out. */
  drawing(a, i, dt, o) {
    if (this.from[i] >= 0) {
      const u = (a.animT - this.from[i]) / DRAW;
      if (u >= 1 || u < -3 || a.state !== 'idle' || a.climb > 0) { this.from[i] = -1; return false; }
      if (u >= 0) { o.draw = u; o.gait = RUNNING.has(a.anim) ? '_' + a.anim : ''; } return u < OUT;
    }
    if (this.t[i] < 0) return false;
    this.t[i] += dt / DRAW; if (this.t[i] >= 1 || a.state !== 'idle' || a.climb > 0) { this.t[i] = -1; return false; }
    o.draw = this.t[i]; return o.draw < OUT;
  }
  /** A horseman with his spear: upright as he comes on, down for the last of the charge, and gone (for the sword) once he has been in among them. */
  spear(a, i, dt, o) {
    if (a.dead) { o.stow = 1; return o; }
    const u = a.unit, d = a.target ? Math.hypot(a.target.x - a.x, a.target.z - a.z) : Infinity, v = Math.abs(a.speed || 0);
    this.calm[i] = d < 2.7 && v < 3.4 ? this.calm[i] + dt : 0; // (here: how long he has been brought to a stand)
    if (!a.mounted || a.state !== 'idle' || this.calm[i] > 0.35) { this.lan[i] = 2; this.calm[i] = 0; this.low[i] = 0; if (a.mounted) this.begin(a, i); o.stow = 1; return o; }
    const down = !a.routing && u && !u.routed && v > 4.4 && (d < 24 || (u.order === 'charge' && u.enemyDist < 26));
    this.low[i] = Math.max(0, Math.min(1, this.low[i] + (down ? dt / (0.4 + 0.35 * a.seed) : -dt / 0.6)));
    o.stow = 33; o.lance = true; o.low = this.low[i]; return o;
  }
  /** By night: a man with a torch holds it up until there is somebody at him, or he has a ladder to climb. Then it goes on the ground. */
  torch(a, i, dt, o) {
    const busy = !!STOW[a.anim] || a.carry || a.crew || a.aloft || a.piece || a.climb > 0 || a.raise != null || a.mounted, near = a.target && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 10;
    const quiet = !a.dead && a.state === 'idle' && !near && !a.routing && !busy;
    if (this.tor[i] === 1) {
      if (quiet) { o.stow = 1; o.pitch = -1.12 - 0.12 * Math.sin(i * 7.3); o.carry = o.torch = true; return true; }
      this.tor[i] = 2; this.torT[i] = 0; o.dropped = true; if (!a.dead && !busy) this.begin(a, i); return false;
    }
    this.torT[i] = quiet && !a.target ? this.torT[i] + dt : 0; if (this.torT[i] > 7) this.tor[i] = 1; return false; // (somebody hands him another)
  }
  /** Moves one man on by dt and says how to draw him: what is put away, how far through a draw he is, and the pitch of the javelin in his fist (null: none). */
  step(a, dt) {
    const o = this.out, i = a.id; o.stow = 0; o.draw = -1; o.pitch = null; o.carry = false; o.low = 0; o.knife = false; o.gait = ''; o.lance = o.torch = o.dropped = false;
    if (a.bearer) return o;
    if (this.tor[i] && this.torch(a, i, dt, o)) return o;
    if (this.lan[i] === 1) return this.spear(a, i, dt, o);
    if (a.st.bow || a.st.shoots) { // the bow, until somebody is close enough to be past arguing with: then it goes over his shoulder and out comes the knife
      if (a.dead) { o.stow = this.jav[i] ? 2 : 1; return o; }
      const near = !a.routing && a.kind !== 'shoot' && a.target && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 14, blow = a.state === 'attack' && a.kind !== 'shoot';
      this.calm[i] = near || blow ? 0 : this.calm[i] + dt;
      const want = !(a.state === 'attack' && a.kind === 'shoot') && !STOW[a.anim] && (near || blow || (this.jav[i] && this.calm[i] < 1.6)) ? 1 : 0;
      if (want !== this.jav[i]) { this.jav[i] = want; if (want) this.begin(a, i); else this.t[i] = this.from[i] = -1; }
      const yet = this.drawing(a, i, dt, o); o.stow = !want ? 1 : yet ? 3 : 2; o.knife = !!want; return o;
    }
    // over the top of a ladder (or with his hands free again) he draws
    const hung = !a.dead && (a.climb > 0 || a.raise != null || (!!STOW[a.anim] && !a.carry)) ? 1 : 0, off = this.hung[i] && !hung && !a.dead && !a.routing; this.hung[i] = hung;
    if (a.sword) { // the shaft is broken, or left at the foot of a ladder: out comes the sword
      if (this.low[i] > -1) { this.low[i] = -1; if (!(a.climb > 0 || a.dead)) this.begin(a, i, 2.4); } else if (off) this.begin(a, i, 9);
      o.stow = this.drawing(a, i, dt, o) ? 1 : SECOND; return o;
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
      this.jav[i] = 1; this.t[i] = this.from[i] = -1; this.calm[i] = 0;
      o.stow = 1; if (poised(a)) o.pitch = -0.22;
      return o;
    }
    const busy = !!STOW[a.anim] || a.carry || a.crew || a.aloft || a.piece || a.climb > 0 || a.raise != null;
    const quiet = a.ammo > 0 && !a.target && !a.routing && !busy && a.state !== 'attack';
    if (this.jav[i] && !quiet) { this.jav[i] = 0; this.calm[i] = 0; if (!busy && !a.routing) this.begin(a, i); }
    else if (!this.jav[i] && quiet) { if ((this.calm[i] += dt) > CALM) { this.jav[i] = 1; this.t[i] = this.from[i] = -1; } } else this.calm[i] = 0;
    if (this.lan[i] === 2 && a.mounted) { if (!a.target && a.state === 'idle' && !a.routing) { if ((this.calm[i] += dt) > CALM) { this.lan[i] = 1; this.calm[i] = 0; this.t[i] = this.from[i] = -1; } } else this.calm[i] = 0; } // his groom has another for him
    if (busy || (this.t[i] >= 0 && Math.abs(a.speed) > 2.4)) this.t[i] = this.from[i] = -1; else { if (off && !this.jav[i]) this.begin(a, i, 9); o.stow = this.drawing(a, i, dt, o) ? 1 : 0; }
    if (this.jav[i]) { o.stow = 1; o.pitch = pitch; o.carry = true; }
    return o;
  }
}
