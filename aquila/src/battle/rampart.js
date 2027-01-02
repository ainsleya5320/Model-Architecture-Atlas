// The wall of a town under storm, as the battle rules and the scenery both need it: how high a man
// stands at any point behind it, where ladders can go up, where it is open (a broken gate, a breach)
// and where the garrison mans it. Everything is in "wall space": x along the wall, d the depth into
// the town from the wall line (negative = outside). No three.js here, so that it also runs headless.

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---------- siege engines ----------
// Both are pushed by a crew from where they were built to their mark at the wall. d is the depth of the middle of the
// engine, hl and hw half its length and width, `need` the hands it takes to go at its full pace.
export const ENGINES = {
  ram: { hl: 3, hw: 1.35, need: 8, pace: 1.3, stations: [2.1, 0.7, -0.7, -2.1].flatMap((d) => [[-0.8, d], [0.8, d]]) },
  tower: { hl: 2.2, hw: 1.95, need: 10, pace: 1.05, stations: [...[-1.35, -0.45, 0.45, 1.35].flatMap((x) => [[x, -2.75], [x, -1.7]]), [-1.2, 0.9], [1.2, 0.9]] },
};
export const RAM_BEAT = 2.5; // seconds from one stroke of a fully manned ram to the next
const START = -46; // where the engines stand when the storm begins
const SPAN = 1.6; // the level part of a tower's way in: its upper floor and the bridge

/**
 * The ditch before a marching camp: an evening's digging, from depth a to depth b, cut away where the road goes in at the gate.
 * Men go down into it and up again at `slow` of their pace.
 */
export const DITCH = { a: -4.7, b: -1.25, deep: 1.2, gate: 1.2, slow: 0.55 };
/** Where along the front of a camp, from the gate, they had not finished when they were called to arms. */
export const CAMP_SHORT = 36;
/** How far below the ground around it the bottom of the ditch is at (x, d); `short`: where it has not been dug yet. */
export function ditchAt(x, d, gate, half, short = 1e9) {
  if (d <= DITCH.a || d >= DITCH.b) return 0;
  const e = (d - DITCH.a) / (DITCH.b - DITCH.a), ends = Math.min(clamp((Math.abs(x - short) - 5) / 2.5, 0, 1), clamp((Math.abs(x) - gate - DITCH.gate) / 1.2, 0, 1), clamp((half - Math.abs(x)) / 1.5, 0, 1));
  return DITCH.deep * Math.min(1, Math.min(e, 1 - e) * 2.7) * ends;
}

/**
 * camp: the wall is that of a marching camp, thrown up in an evening: a palisade behind a ditch, and for a gate a gap that is kept by whoever stands in it.
 * walls: 1 = palisade with a fighting step, 2 = stone curtain backed by an earth bank.
 * works = { ram, tower, mine, onager }: what the besiegers have built. A ram has still to break the gate and a tower to reach
 * the wall; a mine has already brought a length of the wall down. (breach, 0 to 0.6, is an older way of saying how far
 * the siege had got, kept for tests: 0.4 has broken the gate before the battle, 0.6 has also opened the wall.)
 * defences = { pitch, scorpion, barricade }: what the garrison has made ready: fire pots to throw at the engines, and bolt-throwers
 * on the two towers of the gate.
 */
export function makeRampart({ walls, gate, half, breach = 0, works = null, defences = null, seed = 1, camp = false }) {
  const stone = walls >= 2;
  const R = stone
    ? { stone, H: 5.6, d0: -1.1, d1: 2.7, B: 8, run: 2.0, Rx: 5.6, pace: 0.43, cap: 3, guard: 0.25, few: 8 }
    : { stone, H: 2.4, d0: 0.25, d1: 2.85, B: 4, run: 1.0, Rx: 3.5, pace: 0.5, cap: 2, guard: 1.7, few: 5 } // (few: how many of the garrison press in on one man at a time; guard: how well a man coming over can cover himself, against the usual for a ladder);
  R.camp = camp; if (camp) R.ditch = DITCH;
  R.walls = walls; R.half = half; R.gate = gate; R.breach = breach;
  // ladders either side of the gate, where the best of the garrison stands: a palisade is low enough to be rushed in more places
  R.slope = Math.hypot(R.run, R.H) / R.H; // metres of ladder for each metre of height
  R.lanes = (stone ? [13.5, 20.5, 27.5] : [8.5, 13.5, 18.5, 23.5, 28.5]).flatMap((x) => [x, -x]).map((x) => ({ x, up: false, t: 0, k: 0, n: 0, low: 9, was: 0, wasLow: 9, has: false, placed: false, grip: false, fx: 0, fz: 0, yaw: 0, lift: 0, b0: null, b1: null, men: [], next: [], run: R.run, foot: R.d0 - R.run, cap: R.cap, pace: R.pace, tower: null }));
  // a ladder is carried up by two men (lane.b0 at its foot end, lane.b1 further back) and lies where it is dropped if they fall:
  // fx, fz = where its foot end is, yaw = the way it points, lift = 1 while it is off the ground in their hands
  R.ladder = Math.hypot(R.run, R.H) + 0.8; // its length
  R.face = stone ? R.d0 : 0; R.top = stone ? R.H + 0.45 : 3.4; // where the wall's outer face stands and how high it stops a missile
  // openings at ground level: the gateway (shut unless the siege has broken it) and any breach
  const sign = seed % 2 ? 1 : -1;
  const mined = works ? works.mine > 0 : breach >= 0.59;
  R.gaps = [{ x: 0, half: gate, open: camp || (!works && breach >= 0.39), broken: camp || (!works && breach >= 0.39), gate: true, hp: stone ? 130 : 80, full: stone ? 130 : 80 }];
  if (mined || camp) R.gaps.push({ x: sign * (stone ? 50 : camp ? CAMP_SHORT : 38), half: camp ? 4.5 : 3.4, open: true, gate: false }); // (in a camp: a length of it that is not finished)
  // towers a man on the wall has to go round the back of
  R.blocks = stone ? [gate + 2.7, -gate - 2.7, half * 0.33, -half * 0.33, half * 0.66, -half * 0.66].map((x, i) => ({ x, hw: i < 2 ? 3.1 : 2.9, d: i < 2 ? 1.5 : 3.1 })) : [];
  // stretches of walkway a unit can man: the two beside the gate, then the two beyond
  R.berths = stone
    ? [{ x: 21.3, len: 22 }, { x: -21.3, len: 22 }, { x: 53.5, len: 28 }, { x: -53.5, len: 28 }]
    : [{ x: 18, len: 24 }, { x: -18, len: 24 }, { x: 43, len: 22 }, { x: -43, len: 22 }];
  R.inside = R.d1 + R.B; // where the bank meets the street
  // engines: the ram makes for the gate; a tower for the mark of one of the ladders, whose place it takes
  R.engines = [];
  const engine = (kind, x, stop) => { const E = { kind, ...ENGINES[kind], x, d: START, stop, crew: [], hands: 0, heat: 0, burning: false, burn: 0, burnt: false, potT: 1, v: 0, at: false, done: false, t: 0, swing: 0, bridge: 0, roll: 0, stoneT: 0 }; R.engines.push(E); return E; };
  R.gateAt = stone ? 0.4 : 0.05; // where the leaves of the gate hang
  if (works?.ram) engine('ram', 0, R.gateAt - 1.3 - ENGINES.ram.hl);
  if (stone) for (let i = 0; i < Math.min(2, works?.tower || 0); i++) {
    const x = 20.5 * sign * (i ? 1 : -1), E = engine('tower', x, R.d0 - 0.3 - ENGINES.tower.hl); // (the first on the side away from the mine)
    R.lanes = R.lanes.filter((l) => l.x !== x);
    // two ladders side by side inside it, up to the floor the bridge drops from
    for (const k of [-0.65, 0.65]) R.lanes.push({ x: x + k, up: false, t: 0, k: 0, n: 0, low: 9, was: 0, wasLow: 9, has: false, placed: false, grip: false, fx: 0, fz: 0, yaw: 0, lift: 0, b0: null, b1: null, men: [], next: [], run: R.run, foot: R.d0 - R.run - SPAN, cap: 7, pace: 0.62, tower: E });
  }
  R.ladders = R.lanes.filter((l) => !l.tower).length; // (tower lanes come last)
  // stone-throwers, behind where the assault forms up (see throwers.js); they can be burnt like any other engine
  R.throwers = Array.from({ length: camp ? 0 : Math.min(2, works?.onager || 0) }, (_, i) => ({ kind: 'onager', hl: 2.1, hw: 1.15, x: (i ? -1 : 1) * sign * 32, d: -62, stones: 16, heat: 0, burning: false, burn: 0, burnt: false }));
  // the battlements, a length for every two paces, each there until a stone takes it away; and where the face of the wall has been struck: { x, y, d (how far out), k (how big) }
  R.merlons = []; R.scars = []; R.fallen = R.marred = 0;
  const G = stone ? gate + 2.7 : gate + 0.2;
  for (const [a, b] of [[-half, -G], [G, half]]) { const n = Math.round((b - a) / 1.9), w = (b - a) / n; for (let i = 0; i < n; i++) { const x = a + (i + 0.5) * w; if (wallTop(R, x) >= 1 && !(stone && R.lanes.some((l) => Math.abs(l.x - x) < 1.0))) R.merlons.push({ x, w, down: false, at: -99 }); } }
  // what they have done already in the weeks before
  if (R.throwers.length) {
    let q = seed * 7.13 + 3.1; const rnd = () => { q = Math.sin(q * 91.7 + 1.3) * 9341.7; q -= Math.floor(q); return q; };
    const near = R.merlons.filter((m) => Math.abs(m.x) < 58); for (let i = R.throwers.length * 3; i > 0; i--) { const m = near[Math.floor(rnd() * near.length)]; if (!m.down) { m.down = true; R.fallen++; } }
    if (stone) for (let i = R.throwers.length * 13; i > 0; i--) { const x = (rnd() + rnd() - 1) * 58; if (Math.abs(x) > gate + 6 && !R.blocks.some((b) => Math.abs(b.x - x) < 3.4) && wallTop(R, x) >= 1) R.scars.push({ x, y: 1.2 + 3.9 * rnd(), d: R.face, k: 0.6 + 0.6 * rnd() }); }
  }
  R.pots = defences?.pitch ? 12 : 0; R.barred = !camp && !!defences?.barricade; // (barred: a barricade about the square, see streets.js)
  // the two towers of the gate, which a man can go up: by a ladder at the back (at depth `back`) onto a platform `half` to every side of its middle
  R.towers = [-1, 1].map((k) => ({ x: k * (gate + (stone ? 2.7 : 1.6)), d: stone ? 0.4 : 0.6, y: stone ? 10.2 : 4.6, half: stone ? 2.05 : 1.25, back: stone ? 3.72 : 2.95, gun: null }));
  R.scorpions = defences?.scorpion ? [-1, 1].map((k) => ({ x: k * (gate + (stone ? 2.7 : 1.6)), d: stone ? -0.6 : -0.5, y: stone ? 10.2 : 4.6, yaw: 0, pitch: 0, t: 4 + (k > 0 ? 3.5 : 0), kick: 0, bolts: 16, by: null })) : [];
  R.scorpions.forEach((s, i) => { R.towers[i].gun = s; s.tower = R.towers[i]; });
  return R;
}

/** How far the walkway stands above the ground at (x, d): 0 outside the wall, in a gateway or breach, and beyond the foot of the bank. */
export function rampartHeight(R, x, d) {
  if (d < R.d0 || d >= R.inside) return 0;
  let k = 1;
  for (const g of R.gaps) { const ax = Math.abs(x - g.x) - g.half; if (ax < R.Rx) k = Math.min(k, ax <= 0 ? 0 : ax / R.Rx); }
  if (!k) return 0;
  const fd = d <= R.d1 ? 1 : 1 - (d - R.d1) / R.B;
  return R.H * k * fd;
}

/** How high the wall itself stands at x (it steps down into a breach, and is whole over a gateway). */
export function wallTop(R, x) {
  let k = 1;
  for (const g of R.gaps) { if (g.gate) continue; const ax = Math.abs(x - g.x) - g.half; if (ax < R.Rx) k = Math.min(k, ax <= 0 ? 0 : ax / R.Rx); }
  return k;
}

/** The length of battlement at x, if there is meant to be one there; and how high the wall stops a missile, whether it is still standing or not. */
export function merlonAt(R, x) { for (const m of R.merlons) if (Math.abs(m.x - x) < m.w / 2) return m; return null; }
export function stopsAt(R, x) { return R.fallen && merlonAt(R, x)?.down ? (R.stone ? R.H + 0.02 : 2.5) : R.top * wallTop(R, x); }

/** The opening a point on the wall line lies in, if it is one a man can walk through. */
export function gapAt(R, x, margin = 0.2) {
  for (const g of R.gaps) if (g.open && Math.abs(x - g.x) < g.half - margin) return g;
  return null;
}

/**
 * The climbing animation is one stride long, in which each foot goes up two rungs; its time comes
 * from how far up the ladder a man is, so that his feet stay on the rungs. `offset` is how far up
 * he is when a foot first lands on the bottom rung.
 */
export const CLIMB = { duration: 1, stride: 0.64, offset: 0.13, lean: 0.36 };
/** Where in the climbing stride a man is who stands `climb` metres above the ladder's foot. */
export function climbTime(R, climb) { return ((climb * R.slope - CLIMB.offset) / CLIMB.stride) * CLIMB.duration; }

/** Height of a man on a ladder: 0 at its foot, the wall's height as he steps onto it. */
export function ladderHeight(R, lane, d) {
  return R.H * clamp((d - lane.foot) / lane.run, 0, 1);
}

/** The engine in whose way (or inside whose walls) a point lies, grown by a margin; a docked tower can be entered from behind. */
export function engineAt(R, x, d, margin) {
  for (const E of R.engines) {
    const ax = Math.abs(x - E.x);
    if (ax >= E.hw + margin || Math.abs(d - E.d) >= E.hl + margin) continue;
    if (E.kind === 'tower' && E.done && !E.burning && ax < 1.3) continue;
    return E;
  }
  for (const E of R.throwers) if (Math.abs(x - E.x) < E.hw + margin && Math.abs(d - E.d) < E.hl + margin) return E;
  return null;
}
