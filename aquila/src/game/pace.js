// Keeps a battle running smoothly on whatever it is played on. The picture has a ladder of rungs, from the best down, each a little cheaper than the
// one above: first the scene is drawn with fewer dots (and made up to full size again, see render/post.js), and only when that is not enough are things
// left out. This watches how long the frames take and picks the rung: down within a second when they are too long, up again when there is time to spare.
const GOAL = 16.7, LATE = 18.8; // milliseconds a frame should take, and what is too long
const AIMS = [1, 1.16, 1.34], BEARS = 25; // how many more dots each way while he aims at something far off, by steps, and how long a frame may take meanwhile
const KEY = 'aquila.pace.v1';

export class Pace {
  /**
   * rungs: how large a part of the best picture's dots each rung draws, best first. set(rung) puts one to use. first: where to begin on a machine not
   * yet known. about: what the picture is like (its size), so that what was found out last time is used only for the same. gl: to ask the card how busy it is.
   */
  constructor({ rungs, set, first = 0, about = '', gl = null, clock = gl && stopwatch(gl) }) {
    Object.assign(this, { rungs, set, about, clock, sharp: false, fps: 0, gpu: 0, last: 0, n: 0, t: 0 });
    this.still = 1.5; // seconds yet to leave out of account
    this.good = 0; this.wait = 6; this.missed = 0; // for how long there has been time to spare; how long that must last before trying a better picture; how often that was a mistake
    this.doubt = 0; this.run = null; this.tried = null; // for how many looks the card and the clock have disagreed; a run of steps down: where it began, and how slow it was then; and the last step up
    let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing kept */ }
    this.mean = 0; this.up = 0; this.most = AIMS.length - 1; this.after = 0; // how long a frame took when last looked at; the steps up he has just now, and the most this machine has turned out to stand; and how long yet before they are taken back
    this.at = kept && kept.about === about && rungs[kept.at] !== undefined ? kept.at : first; set(this.at);
  }
  go(at) {
    at = Math.max(0, Math.min(this.rungs.length - 1, at)); if (at === this.at) return;
    this.at = at; this.set(at); this.rest(0.4); this.good = 0;
    try { localStorage.setItem(KEY, JSON.stringify({ at, about: this.about })); } catch { /* not kept */ }
  }
  /**
   * Whether he is aiming at something far off, once a frame. What he looks at then is small and drawn large, so there are more dots for as long as it lasts, if this
   * machine has shown that it can stand it; and they are left for a moment after, so as not to come and go with every arrow.
   */
  aim(on, dt) {
    if (on) { this.after = 1.6; if (!this.up && this.most && this.at > 0 && this.mean > 0 && this.mean < LATE + 1.5) this.lift(this.most); } else if (this.up && (this.after -= dt) <= 0) this.lift(0);
  }
  lift(up) { this.up = up; this.set(this.at, AIMS[up]); this.rest(0.25); this.good = 0; }
  /** Leaves the next so many seconds out of account: the picture has been away, or has just changed. */
  rest(s = 1) { this.still = Math.max(this.still, s); this.last = this.n = this.t = 0; }
  begin() { this.clock?.begin(); }
  end() { this.clock?.end(); }
  /** Once a frame, with the time now in milliseconds. */
  frame(now) {
    let ms = this.last ? now - this.last : 0; this.last = now; if (this.clock) this.gpu = this.clock.read();
    const long = ms > 250, alone = long && !this.long; this.long = long; if (!(ms > 0) || alone) return; ms = Math.min(ms, 500); // (one such is a hitch, or he was away; one after another is a machine in trouble)
    this.fps = 1000 / (this.fps ? 1000 / this.fps + (ms - 1000 / this.fps) * Math.min(1, ms / 500) : ms);
    if (this.still > 0) { this.still -= ms / 1000; return; }
    this.n++; this.t += ms; if (this.t < 600 || this.n < 5) return;
    const mean = this.t / this.n, span = this.t / 1000; this.n = this.t = 0; this.judge(mean, span);
  }
  judge(mean, span) {
    // (who would rather have it sharp gives up less, as long as it can be played at all)
    if (this.up) { if (mean > BEARS) { this.most = this.up - 1; this.lift(this.most); } return; } // (too much for it: a step less, now and from now on)
    this.mean = mean;
    const { rungs, at, gpu } = this, end = this.sharp && mean < 36 ? Math.max(at, rungs.findLastIndex((r) => r > 0.4)) : rungs.length - 1, tried = this.tried; this.tried = null;
    const cost = (to) => gpu * (0.3 + 0.7 * rungs[to] / rungs[at]); // what the card would need on another rung, about
    if (mean > LATE) {
      this.good = 0;
      if (tried !== null) { this.missed++; this.wait *= 3; this.go(tried); return; } // (the better picture was too much for it)
      if (gpu > 0 && gpu < 11 && ++this.doubt < 5) return; // (the card says it is not what takes the time, so a plainer picture would not help; but some cards count wrongly, so if it goes on, find out)
      if (this.run && at - this.run.at > 1 && mean > this.run.mean * 0.93) { // (nor did it, two steps down)
        if (at < end) { this.go(end); return; } // (the last rung leaves out other things than dots: that may do it)
        const back = this.run.at; this.run = null; this.go(back); this.still = this.rue = Math.min(600, (this.rue || 22) * 2); return; // (no: have the good picture back, and leave it be for a while)
      }
      this.run ||= { at, mean }; let to = Math.min(end, at + (mean > 40 ? 3 : mean > 26 ? 2 : 1));
      if (gpu > 0) { to = Math.min(end, at + 1); while (to < Math.min(end, at + 4) && cost(to) > GOAL * 0.85) to++; }
      this.go(to); return;
    }
    this.run = null; this.doubt = 0; if (at === 0 || mean > 17.9) { this.good = 0; return; }
    this.good += span;
    if (gpu > 0 ? this.good > 2 + 12 * this.missed && cost(at - 1) < GOAL * 0.75 : this.missed < 3 && this.good > this.wait) { this.go(at - 1); this.tried = at; }
  }
}

/** How long the graphics card itself is at work on a frame, in milliseconds, where the browser will say (0 where it will not). */
function stopwatch(gl) {
  const X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!X) return null;
  const free = [], out = []; let on = null, ms = 0, odd = 0;
  return {
    begin() { if (odd > 8 || out.length > 5) return; on = free.pop() || gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, on); },
    end() { if (on) { gl.endQuery(X.TIME_ELAPSED_EXT); out.push(on); on = null; } },
    read() {
      while (out.length && gl.getQueryParameter(out[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = out.shift(), t = gl.getParameter(X.GPU_DISJOINT_EXT) ? 0 : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; free.push(q);
        if (t > 0.2 && t < 400) ms += (t - ms) * (ms ? 0.12 : 1); else if (++odd > 8) ms = 0;
      }
      return ms;
    },
  };
}

/** The frames a second, in a corner, for whoever asks for them in the settings. */
export class Meter {
  constructor() { this.el = document.createElement('div'); this.el.id = 'fps'; this.el.hidden = true; document.body.append(this.el); this.on = false; this.t = 0; }
  show(pace, dt) {
    if (this.el.hidden === this.on) this.el.hidden = !this.on; if (!this.on || (this.t -= dt) > 0) return; this.t = 0.5;
    const dots = Math.round(100 * (pace.drawn || Math.sqrt(pace.rungs[pace.at]))); this.el.textContent = `${Math.round(pace.fps)} frames a second · drawn at ${dots}%${pace.gpu ? ` · graphics ${pace.gpu.toFixed(0)} ms` : ''}`;
  }
  hide() { this.el.hidden = true; }
}
