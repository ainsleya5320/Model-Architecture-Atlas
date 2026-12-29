// Which way a man does a thing. The rules know a thrust, a cut, a block, a hurt; there are several ways of doing each (tools/build-moves.mjs), all of
// them landing at the same moment, and here every man picks one: by what he is, what is being done to him, and never the same twice running. Only to
// look at: nothing of it goes back to the rules.
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Ways of doing each thing, with how often: [name, for a drilled man (Rome, Carthage, the Greeks), for a warrior]. */
const WAYS = {
  thrust: [['thrust', 1, 1.2], ['thrustStab', 2, 1.4], ['thrustBelly', 1.8, 1], ['thrustLow', 1.4, 0.7], ['thrustHigh', 1.6, 1.4], ['thrustShove', 1.6, 0.8]],
  slash: [['slash', 0.7, 1.2], ['slashChop', 1.6, 1.8], ['slashRise', 0.8, 1.2], ['slashShort', 1.8, 1]],
  overhead: [['overhead', 0.8, 1], ['overheadChop', 2, 1.2], ['overheadHew', 1.2, 1.6], ['overheadLeap', 0, 0.7]],
  backhand: [['backhand', 1, 1], ['backhandShort', 1.3, 1]],
  stagger: [['stagger', 0.7, 0.7], ['staggerBack', 1.5, 1.5], ['staggerSide', 1.2, 1.2], ['staggerKnee', 1, 1]],
};
/** How a blow is taken on the shield, and how it is felt if it is not, by the way it was struck. */
const TAKES = {
  thrust: { block: ['block', 'blockTuck', 'blockIn', 'blockGive'], hurt: ['hit', 'hitGut', 'hitBack'] }, thrustStab: { block: ['blockTuck', 'blockIn', 'blockGive', 'block'], hurt: ['hitBack', 'hitGut', 'hit'] },
  thrustBelly: { block: ['blockLow', 'blockTuck', 'blockIn'], hurt: ['hitGut'] }, thrustLow: { block: ['blockLow'], hurt: ['hitLeg', 'hitGut'] }, thrustHigh: { block: ['blockUp', 'blockTuck'], hurt: ['hitFace', 'hitBack'] }, thrustShove: { block: ['blockGive', 'blockTuck'], hurt: ['hitBack', 'hitGut'] },
  slash: { block: ['blockOut', 'block', 'blockGive'], hurt: ['hitLeft'] }, slashChop: { block: ['blockUp', 'blockOut'], hurt: ['hitLeft', 'hitFace'] }, slashRise: { block: ['blockLow', 'blockOut'], hurt: ['hitLeg', 'hitLeft'] }, slashShort: { block: ['blockOut', 'blockTuck', 'block'], hurt: ['hitLeft'] },
  overhead: { block: ['blockUp', 'blockTuck'], hurt: ['hitHead', 'hitFace'] }, overheadLeap: { block: ['blockUp', 'blockGive'], hurt: ['hitHead', 'hitFace'] },
  backhand: { block: ['blockIn', 'blockGive'], hurt: ['hitRight'] },
  arrow: { block: ['blockTuck', 'blockUp', 'block'], hurt: ['hitBack', 'hitLeft', 'hitRight', 'hitGut', 'hitLeg'] }, stone: { block: ['blockUp'], hurt: ['hitHead', 'hitFace'] },
};
const KIND = (n) => (/^[a-z]+/.exec(n) || [''])[0], MADE = /^(block|hit|stagger)[A-Z]/, SLOW = 0.9; // (SLOW: faster than this and his feet would slide, so he shakes it off)
/** Those that want elbow room on the right: how much seldomer he does them with a comrade there. */
const WIDE = { slash: 0.1, slashRise: 0.4, backhandShort: 0.6, overheadLeap: 0.3, blockOut: 0.7, hitLeft: 0.6, staggerBack: 0.5 };
export const EASE = 0.24; // seconds a man takes to come out of one

export class Repertoire {
  /** clips: the baked table; warrior(a): whether he fights as the tribes do; tight(a): whether there is somebody at his right elbow. */
  constructor(clips, warrior, tight = () => false) { this.C = clips; this.warrior = warrior; this.tight = tight; this.of = []; }
  clear() { this.of.length = 0; }
  one(a) { return (this.of[a.id] ||= { name: '', way: '', was: '', wasWay: '', at: 0, n: 0, hint: null, last: {}, after: null, began: 0, t0: 0, wasT0: 0, free: 0 }); }

  /** Something has happened between two men: how the one struck tells how the other will take it. */
  heed(e, time) {
    const b = e.b; if (!b || b.beast || (e.type !== 'wound' && e.type !== 'block' && e.type !== 'parry')) return;
    const from = e.stone ? 'stone' : e.missile ? (e.kind === 'overhead' ? 'stone' : 'arrow') : e.a && this.of[e.a.id]?.way || e.kind || e.a?.kind; this.one(b).hint = { from, side: e.side, time };
  }

  pick(a, name, time, seat) {
    const r = this.one(a), wild = this.warrior(a) ? 2 : 1, u = hash(a.id + 1, ++r.n * 7.3); let list;
    if (name === 'block' || name === 'hit' || name === 'hitHead') {
      const h = r.hint && time - r.hint.time < 0.4 ? r.hint : null, of = h && (TAKES[h.from] || TAKES[KIND(h.from || '')]); if (!of) return name;
      list = name === 'block' ? of.block : name === 'hitHead' ? ['hitHead', 'hitFace'] : h.side === 'rear' ? ['hit', 'hitBack'] : h.side === 'flank' ? ['hitLeft', 'hitRight'] : of.hurt; list = list.map((n) => [n, 1, 1]);
    } else list = WAYS[name];
    if (!list) return name;
    list = list.filter(([n]) => !seat || n === name || this.C['m_' + n]); if (!list.length) return name; let sum = 0; const tight = !seat && this.tight(a), w = list.map((l) => { const v = l[wild] * (l[0] === r.last[name] && list.length > 1 ? 0.12 : 1) * (tight ? WIDE[l[0]] || 1 : 1); sum += v; return v; });
    let x = u * sum, i = 0; while (i < w.length - 1 && (x -= w[i]) > 0) i++;
    return (r.last[name] = list[i][0]);
  }

  /**
   * The way he does `name` now, chosen as he begins it. Call it once a frame for every man drawn, before was(). seat: he is on a horse.
   */
  now(a, name, time, seat) {
    const r = this.one(a);
    if (r.name !== name || a.stateT < r.at - 1e-6) {
      const over = this.still(a, time), before = over ? over.way : r.way, t0 = over ? r.t0 : r.began;
      if (!over && a.state === 'idle' && r.name !== name && MADE.test(r.way)) { r.after = r.way; r.t0 = r.began; r.off = 0; } else if (over && a.state === 'idle') { /* he is still getting over it */ } else r.after = null;
      if (a.state !== 'idle') r.free = time;
      if (a.prevAnim === r.name) { r.was = r.name; r.wasWay = before; r.wasT0 = t0; } r.changed = time; r.name = name; r.way = this.pick(a, name, time, seat); r.began = time - a.stateT;
    }
    r.at = a.stateT; if (a.state !== 'idle' || r.after) r.free = time; return r.way;
  }
  /** ...and the way he did what he was doing before. */
  was(a, name) { const r = this.one(a); return r.was === name && r.wasWay ? r.wasWay : name; }
  /** The time in the clip for what he does, and for what he did before: a made guard or hurt begins with the blow itself. */
  t(a, time) { const r = this.one(a); return MADE.test(r.way) ? time - r.began : a.animT; }
  wasT(a, time) { const r = this.one(a); return MADE.test(r.wasWay) ? time - r.wasT0 : a.prevT; }
  /** He is busy with something the rules know nothing of. */
  busy(a, time) { this.one(a).free = time; }
  /** How far he has settled since he last had anything to do: 0 to 1. */
  settled(a, time) { const r = this.one(a); return Math.max(0, Math.min(1, (time - Math.max(r.free || 0, (r.changed || 0) + 0.18)) / 0.45)); }
  /** A guard or a hurt that he has not quite got over, though he is free to do something else: { way, t } or null. */
  still(a, time) {
    const r = this.one(a); if (!r.after) return null; const c = this.C[r.after], t = time - r.t0; if (!r.off && Math.abs(a.speed) > SLOW) r.off = time; const left = Math.min(c ? c.duration - t : 0, r.off ? r.off + EASE - time : 9);
    if (a.state !== 'idle' || left < 0.01) { r.after = null; return null; }
    return (STILL.way = r.after, STILL.t = t, STILL.left = left, STILL);
  }
}
const STILL = { way: '', t: 0, left: 0 };

const LAP = { wide: 0.72, deep: 0.24, back: 0.66, most: 0.14 };
/** Who has room at his right elbow: looked into for each man a couple of times a second. */
export class Elbows {
  clear(n) { this.at = new Float32Array(n).fill(-1); this.free = new Uint8Array(n); this.k = new Float32Array(n); this.fore = new Float32Array(n); this.side = new Float32Array(n); this.want = new Float32Array(n * 2); }
  room(battle, a) {
    const i = a.id, t = battle.time; if (this.at[i] >= 0 && t - this.at[i] < 0.45 && t >= this.at[i]) return !!this.free[i];
    this.at[i] = t; const s = Math.sin(a.yaw), c = Math.cos(a.yaw); let free = 1, fore = 0, side = 0;
    battle.near(a.x, a.z, 1.5, (o) => {
      if (o === a || o.dead || o.gone || o.mounted || o.beast || o.team !== a.team) return; const dx = o.x - a.x, dz = o.z - a.z, right = -(dx * c - dz * s), ahead = dx * s + dz * c, w = Math.abs(right), d = Math.abs(ahead);
      if (right > 0.15 && right < 1.25 && ahead > -0.95 && ahead < 0.75) free = 0;
      if (w > 0.25 && w < LAP.wide && d < LAP.deep) { fore += (ahead > 0.02 || (d <= 0.02 && o.id > a.id) ? -1 : 1) * (LAP.deep - d) * 0.5; side += Math.sign(right) * (LAP.wide - w) * 0.3; } // (shoulder to shoulder: one shield laps over the other)
      else if (w <= 0.4 && ahead > 0.2 && ahead < LAP.back) fore -= (LAP.back - ahead) * 0.5; else if (w <= 0.4 && ahead < -0.2 && ahead > -LAP.back) fore += (LAP.back + ahead) * 0.3; // (and off the back of the man in front)
    });
    const k = Math.min(1, LAP.most / (Math.hypot(fore, side) || 1)); this.want[i * 2] = fore * k; this.want[i * 2 + 1] = side * k; this.free[i] = free; return !!free;
  }
  /** How far he is drawn from where the rules have him, so that his shield does not run through the next man's: this.fore metres ahead and this.side to his left. */
  give(battle, a, dt, busy = false) { this.room(battle, a); const i = a.id, k = Math.min(1, dt * 3.5), on = busy ? 0 : 1; this.fore[i] += (this.want[i * 2] * on - this.fore[i]) * k; this.side[i] += (this.want[i * 2 + 1] * on - this.side[i]) * k; }
  /** The same, eased: 0 (none) to 1. */
  ease(battle, a, dt) { const to = +this.room(battle, a); return (this.k[a.id] += (to - this.k[a.id]) * Math.min(1, dt * 4)); }
}

/** Ways for the player's own figure: what he does himself he does the same way often enough to know it by, so there are fewer of them. */
export const MINE = { thrust: ['thrust', 'thrustStab', 'thrustHigh'], slash: ['slash', 'slashShort', 'slashChop'], overhead: ['overheadChop', 'overhead'], backhand: ['backhand', 'backhandShort'] };

/** Which fall a dying man has: one of the two recorded for the game, or one put together or made. how: a number of his own, 0 to 1; hard: thrown down by a horse or a great blow. */
const DYING = [['deathKnees', 0.12], ['deathReel', 0.09], ['deathClutch', 0.1], ['deathDrop', 0.12], ['deathSit', 0.13], ['deathSide', 0.13], ['deathFold', 0.14], ['deathRoll', 0.08], ['death', 0.09]], BACK = [['deathBack', 0.26], ['deathReel', 0.2], ['deathSwept', 0.26], ['deathSit', 0.16], ['deathRoll', 0.12]], HARD = [['', 0.55], ['deathSwept', 0.45]];
export function fallOf(clip, how, hard) { let x = how; for (const [n, w] of hard ? HARD : clip === 'deathBack' ? BACK : DYING) if ((x -= w) < 0) return n || clip; return clip; }
