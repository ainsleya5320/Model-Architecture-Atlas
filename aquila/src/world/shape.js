// The lie of the land a battle is fought over: how high the ground is at any point, and where there is water on it. Nothing
// here draws anything, so that the rules can be tried without a picture (see tools/ground-test.mjs).

import { ditchAt, DITCH } from '../battle/rampart.js';

function hash2(ix, iz, seed) { let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, z, seed, period = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const w = (a) => (period ? ((a % period) + period) % period : a);
  const a = hash2(w(ix), w(iz), seed), b = hash2(w(ix + 1), w(iz), seed), c = hash2(w(ix), w(iz + 1), seed), d = hash2(w(ix + 1), w(iz + 1), seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Kinds of ground a battle can be fought on. roll/fine: height of the swells in metres; slope: rise towards the
 * defender; dry/dirt: bias of the ground cover; tint: colour cast; copses: how close the woods come; fog: haze density.
 */
export const TERRAINS = {
  meadow: { label: 'open meadow', roll: 5, fine: 1.1, slope: 0, dry: 0, dirt: 0, tint: [1, 1, 1], copses: 0, fog: 0.0026 },
  downs: { label: 'rolling downland', roll: 10, fine: 1.7, slope: 0, dry: 0.1, dirt: -0.03, tint: [1.05, 1, 0.92], copses: 0, fog: 0.0023 },
  hillside: { label: 'a long hillside', roll: 3, fine: 0.9, slope: 0.07, dry: 0.04, dirt: 0, tint: [1.02, 1, 0.96], copses: 0, fog: 0.0025 },
  woodland: { label: 'a clearing among the woods', roll: 4, fine: 1.4, slope: 0, dry: -0.12, dirt: 0.02, tint: [0.9, 1.0, 0.9], copses: 1, fog: 0.0036 },
  heath: { label: 'a dry, open heath', roll: 2.4, fine: 0.8, slope: 0, dry: 0.3, dirt: 0.07, tint: [1.12, 1.0, 0.84], copses: 0, fog: 0.0021 },
  // a long low rise across the field, with the defender along the top of it; it comes down to nothing at either end
  ridge: { label: 'a low ridge', roll: 3, fine: 0.9, slope: 0, dry: 0.06, dirt: 0, tint: [1.03, 1, 0.94], copses: 0, fog: 0.0024, crest: 3.8 },
  // and a stream across it, that the attacker has to wade. half: from the middle to the edge of the water; deep: in the middle
  stream: { label: 'the banks of a stream', roll: 3.6, fine: 1, slope: 0, dry: -0.08, dirt: 0, tint: [0.94, 1.01, 0.88], copses: 0, fog: 0.003, water: { half: 4.6, deep: 0.8 } },
};
// The field in use. `town` (when a battle is fought before one) = { side, front, half, depth, level, rise, walled, gate }.
export const F = { ...TERRAINS.meadow, kind: 'meadow', ox: 0, oz: 0, uphill: 1, town: null, crest: 0, water: null, stream: null };
/** Where the ground needs a row of its own to show a camp's ditch: its lips and the edges of its floor. */
export const DITCH_ROWS = [DITCH.a - 0.5, DITCH.a, DITCH.a + 0.37 * (DITCH.b - DITCH.a), DITCH.a + 0.63 * (DITCH.b - DITCH.a), DITCH.b, DITCH.b + 0.5];
export const TOWN = { half: 108, depth: 74, rise: 0.075, gate: 3.6 };

/** Chooses the field: a kind of ground, a seed for its hills, and which side (+1 far, -1 near) is to be attacked there. */
export function layGround({ terrain: kind = 'meadow', seed = 0, defender = 1, road = false }, rnd) {
  Object.assign(F, { crest: 0, water: null, stream: null }, TERRAINS[kind] || TERRAINS.meadow, { kind: TERRAINS[kind] ? kind : 'meadow', ox: seed ? Math.floor(rnd() * 4000) : 0, oz: seed ? Math.floor(rnd() * 4000) : 0, uphill: defender, town: null });
  if (F.water) {
    // it winds, but not so far as to run through either army; two or three places are shallow enough to run through
    const z = defender > 0 ? 34 : -4, q = (n) => vnoise(F.ox * 0.37 + n * 9.1, F.oz * 0.41 + n * 3.7, 77);
    F.stream = { z, bends: [[5, 0.026, q(1) * 6.28], [1.8, 0.071, q(2) * 6.28]], fords: [-52 + q(3) * 26, road ? 0 : q(4) * 26 - 13, 30 + q(5) * 26], half: F.water.half, deep: F.water.deep, level: 0 };
    let sum = 0, n = 0; for (let x = -80; x <= 80; x += 8) { sum += rawHeight(x, streamAt(x)); n++; }
    F.stream.level = sum / n - 1.1;
  }
}
/** Where the middle of the stream is, across from x. */
export function streamAt(x) { const S = F.stream; let z = S.z; for (const [a, k, p] of S.bends) z += a * Math.sin(x * k + p); return z; }
/** How shallow it is there: 0 as deep as it gets, 1 at a ford. */
export function fordAt(x) { let f = 0; for (const c of F.stream.fords) f = Math.max(f, 1 - sstep(3, 9, Math.abs(x - c))); return f; }
/** How far a point is from the middle of the stream. (Its bends are long: the way straight across is near enough.) */
export const fromStream = (x, z) => Math.abs(z - streamAt(x));

/** How far inside the town's footprint a point is: 0 outside, 1 within. */
function townWeight(x, z) {
  const t = F.town, d = (z - t.front) * t.side;
  return sstep(-16, -2, d) * (1 - sstep(t.depth + 10, t.depth + 60, d)) * (1 - sstep(t.half + 8, t.half + 45, Math.abs(x)));
}
export function rawHeight(x, z) {
  const r = Math.hypot(x, z), X = x + F.ox, Z = z + F.oz;
  const roll = (vnoise(X / 70, Z / 70, 11) - 0.5) * F.roll + (vnoise(X / 28, Z / 28, 23) - 0.5) * F.fine;
  const far = Math.max(0, r - 170);
  const ridge = far * far * 0.00032 * (0.3 + vnoise(X / 160, Z / 160, 5) * 1.4) + (far > 0 ? (vnoise(X / 45, Z / 45, 31) - 0.5) * Math.min(8, far * 0.05) : 0);
  return roll + ridge + F.slope * 55 * Math.tanh(z / 55) * F.uphill;
}
/** The shape of the ground in metres. Gentle in the middle where the fighting happens, rising to ridges far out; a town stands on a levelled terrace. */
export function groundShape(x, z) {
  let h = rawHeight(x, z);
  if (F.crest) { // steep towards whoever has to come up it, easy behind
    const d = (z - (F.uphill > 0 ? 56 : -31)) * F.uphill, wander = (vnoise((x + F.ox) / 40, 3.3, 61) - 0.5) * 7;
    h += F.crest * (d < 0 ? sstep(-27, -1, d + wander) : 1 - sstep(8, 60, d)) * (1 - sstep(52, 96, Math.abs(x + (vnoise(F.ox, 1.7, 62) - 0.5) * 24)));
  }
  if (F.stream) {
    const S = F.stream, d = fromStream(x, z), out = Math.max(0, Math.hypot(x, z) - 150), w = sstep(9, 32 + out * 0.4, d);
    h = S.level + 0.55 + Math.max(0, d - S.half) * 0.035 + (h - S.level - 0.55 - Math.max(0, d - S.half) * 0.035) * w;
    if (d < S.half + 2.2) { const f = fordAt(x), k = 1 - sstep(S.half * 0.35, S.half + 2.2, d); h -= (0.55 + S.deep * (1 - 0.66 * f)) * k; }
  }
  if (F.town) { const w = townWeight(x, z); if (w > 0) h += (F.town.level + F.town.rise * Math.max(0, (z - F.town.front) * F.town.side) - h) * w; }
  if (F.town?.ditch) h -= ditchAt(x, (z - F.town.front) * F.town.side, F.town.gate, F.town.half, F.town.ditch.short);
  return h;
}
/** How deep the water is at a point where the ground is `h` high, in metres. */
export const waterOver = (x, z, h) => (F.stream && fromStream(x, z) < F.stream.half + 3 ? Math.max(0, F.stream.level - h) : 0);
