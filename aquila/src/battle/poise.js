// What each man was last seen doing. A man is drawn from two poses at most, and much of what he does is laid over what the rules say of him (he shifts
// his feet on guard, cheers, crouches, takes his time to get over a blow), so whatever comes next has to start from the pose he was really in, or he
// jumps. Rows are rows of the baked poses (soldier/anim.js).
export class Poise {
  constructor() { this.clear(0); }
  clear(n) { this.last = new Float32Array(n).fill(-1); this.from = new Float32Array(n).fill(-1); this.base = new Float32Array(n).fill(-1); this.blend = new Float32Array(n); this.on = new Uint8Array(n); this.anim = []; this.prev = []; }

  /** Once a picture for each man, before he is drawn: has he begun on something new? */
  look(a) {
    const i = a.id, was = this.blend[i];
    if (a.anim !== this.anim[i] || a.blend > was + 0.3) {
      if (was > 0 && a.blend < 0.8 && a.anim === this.prev[i] && a.prevAnim === this.anim[i]) this.from[i] = -1; // (he has turned back half way: see Battle.setAnim)
      else if (!(was > 0.5 && a.blend <= was && a.prevAnim === this.prev[i])) this.from[i] = this.last[i]; // (or else he goes on to the third from where he was)
    }
    if (a.blend <= 0) this.from[i] = -1;
    this.anim[i] = a.anim; this.prev[i] = a.prevAnim; this.blend[i] = a.blend; this.on[i] >>= 1; // (bit 1: something is laid over him in this picture; bit 0: it was in the last)
  }
  /** The pose he is coming from, while a.blend runs down. row: what the rules make of it. */
  prior(a, row) { const f = this.from[a.id]; return f >= 0 ? f : row; }
  /** The pose beneath something laid over him with weight w: where he was when it began, until it has him altogether; and then what the rules say, for when it lets him go. */
  under(a, w, row) { const i = a.id; if (!this.on[i]) this.base[i] = this.last[i]; this.on[i] |= 2; if (w > 0.98) this.base[i] = -1; const b = this.base[i]; return b >= 0 ? b : row; }
  /** He has been drawn so. */
  shown(id, rowA, rowB, blend) { this.last[id] = blend > 0.5 ? rowB : rowA; }
}
