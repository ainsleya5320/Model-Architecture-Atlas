// The wall of a town under storm, as the battle rules and the scenery both need it: how high a man
// stands at any point behind it, where ladders can go up, where it is open (a broken gate, a breach)
// and where the garrison mans it. Everything is in "wall space": x along the wall, d the depth into
// the town from the wall line (negative = outside). No three.js here, so that it also runs headless.

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * walls: 1 = palisade with a fighting step, 2 = stone curtain backed by an earth bank.
 * breach: how far the siege works have got (0 to 0.6): 0.4 has broken the gate, 0.6 has also opened the wall.
 */
export function makeRampart({ walls, gate, half, breach = 0, seed = 1 }) {
  const stone = walls >= 2;
  const R = stone
    ? { stone, H: 5.6, d0: -1.1, d1: 2.7, B: 8, run: 2.0, Rx: 5.6, pace: 0.43, cap: 3, guard: 1 }
    : { stone, H: 2.4, d0: 0.25, d1: 2.85, B: 4, run: 1.0, Rx: 3.5, pace: 0.5, cap: 2, guard: 1.7 } // (guard: how well a man coming over can cover himself, against the usual for a ladder);
  R.walls = walls; R.half = half; R.gate = gate; R.breach = breach;
  // ladders either side of the gate, where the best of the garrison stands: a palisade is low enough to be rushed in more places
  R.slope = Math.hypot(R.run, R.H) / R.H; // metres of ladder for each metre of height
  R.lanes = (stone ? [13.5, 20.5, 27.5] : [8.5, 13.5, 18.5, 23.5, 28.5]).flatMap((x) => [x, -x]).map((x) => ({ x, up: false, t: 0, k: 0, n: 0, low: 9, was: 0, wasLow: 9, has: false, placed: false, grip: false, fx: 0, fz: 0, yaw: 0, lift: 0, b0: null, b1: null }));
  // a ladder is carried up by two men (lane.b0 at its foot end, lane.b1 further back) and lies where it is dropped if they fall:
  // fx, fz = where its foot end is, yaw = the way it points, lift = 1 while it is off the ground in their hands
  R.ladder = Math.hypot(R.run, R.H) + 0.8; // its length
  R.face = stone ? R.d0 : 0; R.top = stone ? R.H + 0.45 : 3.4; // where the wall's outer face stands and how high it stops a missile
  // openings at ground level: the gateway (shut unless the siege has broken it) and any breach
  const sign = seed % 2 ? 1 : -1;
  R.gaps = [{ x: 0, half: gate, open: breach >= 0.39, gate: true }];
  if (breach >= 0.59) R.gaps.push({ x: sign * (stone ? 50 : 38), half: 3.4, open: true, gate: false });
  // towers a man on the wall has to go round the back of
  R.blocks = stone ? [gate + 2.7, -gate - 2.7, half * 0.33, -half * 0.33, half * 0.66, -half * 0.66].map((x, i) => ({ x, hw: i < 2 ? 3.1 : 2.9, d: i < 2 ? 1.5 : 3.1 })) : [];
  // stretches of walkway a unit can man: the two beside the gate, then the two beyond
  R.berths = stone
    ? [{ x: 21.3, len: 22 }, { x: -21.3, len: 22 }, { x: 53.5, len: 28 }, { x: -53.5, len: 28 }]
    : [{ x: 18, len: 24 }, { x: -18, len: 24 }, { x: 43, len: 22 }, { x: -43, len: 22 }];
  R.inside = R.d1 + R.B; // where the bank meets the street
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
  return R.H * clamp((d - (R.d0 - R.run)) / R.run, 0, 1);
}
