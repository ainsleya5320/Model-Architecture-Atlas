// Clothing, armour and weapons, built at historical dimensions around the body.
// Units are metres; the body is ~1.83 m tall, faces +Z, and its left side is +X.
import * as THREE from 'three';
import { TINT, HELD } from './meshbuilder.js';
import { bodyProfile, loft, surface, addProp, addShell, onBone, place } from './parts.js';

const V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const UP = new V3(0, 1, 0), FRONT = new V3(0, 0, 1), ZERO = new V3();
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;

const TORSO = ['pelvis', 'spine_01', 'spine_02', 'spine_03'];
const CHEST = [...TORSO, 'clavicle_l', 'clavicle_r', 'neck_01'];
const HIPS = ['pelvis', 'thigh_l', 'thigh_r', 'spine_01'];

function ctx(mb) {
  // Cached body cross-sections shared by all garments of this soldier.
  if (!mb._ctx) {
    const rig = mb.rig;
    mb._ctx = {
      torso: bodyProfile(rig, { origin: ZERO, axis: UP, ref: FRONT, bones: TORSO }),
      chest: bodyProfile(rig, { origin: ZERO, axis: UP, ref: FRONT, bones: CHEST }),
      hips: bodyProfile(rig, { origin: ZERO, axis: UP, ref: FRONT, bones: HIPS, smooth: 4 }),
    };
  }
  return mb._ctx;
}
const UPPER = /^(pelvis|spine_|clavicle|neck_01|upperarm|lowerarm)/;
/** Everything worn above the waist bends by the same rule, so that a collar, a sleeve and the shirt between them move as one. */
const upper = (mb) => { const r = mb.region('upper', UPPER); return (p) => mb.softWeights(p, r); };
/** And below it: breeches and trousers bend at the knee and the hip as cloth does, not as the jointed body beneath. Each leg listens only to its own bones. */
const legwear = (mb, L) => { const r = mb.region('leg_' + L, new RegExp(`^(thigh|calf)_${L}$`)); return (p) => mb.softWeights(p, r, 0.055); };
const nearest = (mb, prof) => (p) => mb.nearestWeights(p, prof.subset);
/** How far a loose garment stands off at this height: it hangs from whatever is widest above it instead of clinging to the small of the back. */
const drape = (r, t, th, top, slope = 0.3) => { let out = r(t, th); for (let y = t + 0.03; y <= top; y += 0.03) out = Math.max(out, r(y, th) - (y - t) * slope); return out; };

// ---------------------------------------------------------------- cloth
/** Knee-length tunic skirt hanging from the waist. */
export function tunicSkirt(mb, { top = 1.07, hem = 0.67, flare = 0.05, ease = 0.02, tint = TINT.cloth, tile = 'cloth', follow = 0.3 } = {}) {
  const { hips, torso } = ctx(mb);
  const B = mb.rig.boneIndex;
  const hemR = (th) => hips(0.86, th) + ease; // widest girth, kept constant below the hips so the skirt hangs
  loft(mb, {
    origin: ZERO, axis: UP, ref: FRONT, t0: top, t1: hem, rows: 9, segs: 44, tile, tint, uv: tile === 'cloth' ? [11, 5] : [5, 3],
    radius: (t, th) => {
      const fall = clamp((top - t) / (top - hem), 0, 1);
      const body = t > 0.9 ? Math.max(hips(t, th), torso(t, th)) + ease : hemR(th);
      const folds = (0.0085 * Math.sin(th * 11 + 1.6 * Math.sin(th * 2 + 1)) + 0.004 * Math.sin(th * 19 + 2)) * smooth(fall, 0.05, 0.9);
      return Math.max(body, lerp(body, hemR(th), smooth(fall, 0.25, 0.6))) + flare * fall * fall * (1 - 0.35 * smooth(Math.cos(th), 0.3, 1)) + folds;
    },
    loose: (v, th) => (tile === 'cloth' ? 0.2 : 0.05) * smooth(v, 0.3, 1) * lerp(0.15, 1, smooth(-Math.cos(th), -0.7, 0.4)), // (little in front, or his knees come through)
    weights: (p, t) => {
      if (t > 0.98) return upper(mb)(p);
      const leg = clamp((0.95 - t) / follow, 0, 0.82), l = smooth(p.x, -0.07, 0.07);
      return [[B.pelvis, 1 - leg], [B.thigh_l, leg * l], [B.thigh_r, leg * (1 - l)]];
    },
  });
}

/** Short sleeves over the upper arms. */
export function sleeves(mb, { from = 0.15, to = 0.33, ease = 0.013, tint = TINT.cloth, tile = 'cloth' } = {}) {
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r';
    const axis = new V3(s, 0, 0), origin = new V3(0, 1.441, -0.062);
    const arm = bodyProfile(mb.rig, { origin, axis, ref: UP, bones: ['upperarm_' + L, 'clavicle_' + L], segs: 20, slab: 0.04 });
    loft(mb, {
      origin, axis, ref: UP, t0: from, t1: to, rows: 6, segs: 18, tile, tint, uv: tile === 'cloth' ? [5, 3] : [2, 1],
      radius: (t, th) => { const k = (t - from) / (to - from); return Math.min(arm(t, th), lerp(0.072, 0.062, k)) + ease + 0.007 * k + 0.0025 * Math.sin(th * 6 + t * 30) * k; },
      weights: upper(mb),
    });
  }
}

/** Neck scarf (focale): hides the join between head and body. */
export function scarf(mb, { tint = TINT.cloth } = {}) {
  const B = mb.rig.boneIndex;
  loft(mb, {
    origin: new V3(0, 0, -0.012), axis: UP, ref: FRONT, t0: 1.452, t1: 1.552, rows: 4, segs: 20, tile: 'cloth', tint, uv: [5, 1.4],
    radius: (t, th) => {
      const k = (t - 1.452) / 0.1, bulge = Math.sin(k * Math.PI);
      const rx = lerp(0.098, 0.068, k), rz = lerp(0.09, 0.078, k);
      return (rx * rz) / Math.hypot(rz * Math.sin(th), rx * Math.cos(th)) + 0.008 + 0.018 * bulge + 0.004 * Math.sin(th * 7 + k * 3);
    },
    weights: () => [[B.neck_01, 0.6], [B.spine_03, 0.4]],
  });
}

/** Long trousers (bracae). */
export function trousers(mb, { tint = TINT.cloth, tile = 'plaid', ease = 0.014 } = {}) {
  const { hips } = ctx(mb);
  const B = mb.rig.boneIndex;
  // the seat: over the hips, and closed underneath between the legs (there is nothing beneath it to show through)
  const seat = (p, t) => { const leg = clamp((0.95 - t) / 0.25, 0, 0.6), l = smooth(p.x, -0.06, 0.06); return [[B.pelvis, 1 - leg], [B.thigh_l, leg * l], [B.thigh_r, leg * (1 - l)]]; };
  loft(mb, { origin: ZERO, axis: UP, ref: FRONT, t0: 1.04, t1: 0.78, rows: 8, segs: 28, tile, tint, uv: [4, 1.6], radius: (t, th) => (hips(Math.max(t, 0.86), th) + ease + 0.004) * Math.sqrt(Math.max(0.0004, 1 - smooth(0.88 - t, 0, 0.1) ** 2)), weights: seat });
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r';
    const origin = new V3(0.089 * s, 0, -0.005), soft = legwear(mb, L);
    const leg = bodyProfile(mb.rig, { origin, axis: UP, ref: FRONT, bones: ['thigh_' + L, 'calf_' + L], segs: 20, slab: 0.04 });
    const even = (t, th) => (leg(t - 0.04, th) + leg(t, th) + leg(t + 0.04, th)) / 3;
    loft(mb, {
      origin, axis: UP, ref: FRONT, t0: 0.9, t1: 0.14, rows: 18, segs: 18, tile, tint, uv: [2.4, 4.5], uvOffset: [s * 0.37, 0],
      radius: (t, th) => even(t, th) + ease + 0.012 * Math.sin(clamp((t - 0.14) / 0.76, 0, 1) * Math.PI) + 0.004 * Math.sin(th * 4 + t * 34),
      weights: (p, t) => { const hip = 0.5 * smooth(t, 0.78, 0.9); if (!hip) return soft(p); return [...soft(p).slice(0, 3).map(([b, w]) => [b, w * (1 - hip)]), [B.pelvis, hip]]; },
    });
  }
}

/** Knee breeches (feminalia) worn under the tunic. */
export function breeches(mb, { to = 0.4, color = [0.36, 0.3, 0.24] } = {}) {
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r';
    const origin = new V3(0.089 * s, 0, -0.005);
    const leg = bodyProfile(mb.rig, { origin, axis: UP, ref: FRONT, bones: ['thigh_' + L, 'calf_' + L], segs: 20, slab: 0.04 });
    loft(mb, {
      origin, axis: UP, ref: FRONT, t0: 0.69, t1: to, rows: Math.round((0.69 - to) / 0.036), segs: 16, tile: 'cloth', color, uv: [4, 5], uvOffset: [s * 0.3, 0],
      radius: (t, th) => (leg(t - 0.03, th) + leg(t, th) + leg(t + 0.03, th)) / 3 + lerp(0.013, 0.002, smooth(t, 0.48, 0.6)) + 0.002 * Math.sin(th * 5 + t * 50), // (close where the skirt covers them, or they come through it)
      weights: legwear(mb, L),
    });
  }
}

/** Sleeveless or long-sleeved tunic body over the torso (used on its own for unarmoured warriors). */
export function tunicBody(mb, { top = 1.395, bottom = 1.05, ease = 0.016, tint = TINT.cloth, tile = 'cloth' } = {}) {
  const { chest, torso } = ctx(mb);
  loft(mb, {
    origin: ZERO, axis: UP, ref: FRONT, t0: top, t1: bottom, rows: 9, segs: 32, tile, tint, uv: tile === 'cloth' ? [11, 5] : [5, 3],
    radius: (t, th) => lerp(shirt(t, th, chest, torso), hang(t, th, torso), smooth(1.38 - t, 0, 0.08)) + ease + (0.003 + 0.004 * smooth(1.3 - t, 0, 0.2)) * Math.sin(th * 9 + 1.5 * Math.sin(th * 2) + t * 3) * smooth(1.4 - t, 0, 0.1),
    weights: upper(mb),
  });
}
// A shirt: over the shoulders above the armpits, and below them hanging loose until the belt gathers it in.
function shirt(t, th, chest, torso) {
  if (t > 1.36) return Math.min(chest(t, th), torsoCap(t, th, torso));
  return lerp(torso(t, th), drape(torso, t, th, 1.36), smooth(t, 1.05, 1.13));
}
// Loose cloth keeps to no muscle: it falls nearly straight from the chest, spans the hollows, and is drawn in at the belt.
function hang(t, th, torso) {
  let r = 0, n = 0;
  for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k); r += w * drape(torso, t, th + k * 0.2, 1.33, 0.16); n += w; }
  return lerp(torso(t, th) + 0.004, r / n, smooth(t, 1.05, 1.12));
}
// Above the armpits the chest profile runs out into the shoulders; limit how far a garment follows it.
function torsoCap(t, th, torso) {
  const lateral = Math.abs(Math.sin(th));
  return lerp(0.2, lerp(0.19, 0.115, clamp((t - 1.36) / 0.11, 0, 1)), lateral);
}

// ---------------------------------------------------------------- armour
/** Lorica segmentata: banded iron girdle, chest/back plates and shoulder guards. */
/** Height of the top of the shoulders/neck base above a point on the ground plane, read from the body mesh. */
function shoulderTop(mb) {
  if (mb._top) return mb._top;
  const { position: P, dominant, count } = mb.rig.body, names = mb.rig.bones.map((b) => b.name);
  const pts = [];
  for (let i = 0; i < count; i++) if (/^(clavicle|spine_03|neck_01|upperarm)/.test(names[dominant[i]]) && P[i * 3 + 1] > 1.3) pts.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  return (mb._top = (x, z) => {
    let best = 0, near = 1e9, nearY = 1.4;
    for (let i = 0; i < pts.length; i += 3) {
      const d = (pts[i] - x) ** 2 + (pts[i + 2] - z) ** 2;
      if (d < 0.0026 && pts[i + 1] > best) best = pts[i + 1];
      if (d < near) { near = d; nearY = pts[i + 1]; }
    }
    return best || nearY;
  });
}

/**
 * A soldier's cloak: gathered over the shoulders, pinned at the right collar-bone, and hanging free behind.
 * long: how far down it comes. seated: for a man who never gets off his horse, whose cloak lies back over its rump instead of hanging through it.
 */
export function cloak(mb, { color = [0.42, 0.07, 0.05], tile = 'cloth', long = 0.56, over = 0.02, seated = false, pelt = false } = {}) {
  const { chest, torso } = ctx(mb), top = shoulderTop(mb), B = mb.rig.boneIndex, soft = upper(mb), LAP = 0.3, open = 0.62;
  const away = (th) => (1 - Math.cos(th)) / 2, fold = (th, k) => (0.013 * Math.sin(th * 13 + 1.7 * Math.sin(th * 3)) + 0.007 * Math.sin(th * 23 + 1)) * k;
  const at = (u, v, out) => {
    const th = lerp(open, TAU - open, u), back = away(th), lat = Math.sin(th) ** 2, sx = Math.sin(th), cz = Math.cos(th);
    const edge = lerp(chest(1.4, th) + 0.05 + over, 0.238 + over * 0.4, lat), y1 = lerp(1.395, 1.425, lat), k = Math.min(1, v / LAP);
    const r = lerp(0.074, edge, k), x = sx * r, z = cz * r - 0.022, ride = Math.max(lerp(1.5, y1, k), Math.min(top(x, z), 1.54) + over + 0.026 + 0.018 * Math.sin(k * Math.PI));
    let y = lerp(ride, Math.min(ride, y1 + 0.014), smooth(k, 0.7, 1)) + fold(th, 0.6 * k); out.set(x, y, z);
    if (v <= LAP) return out;
    // past the shoulders it falls: a hand's breadth over the arms and the breast, and all the way behind
    const s = (v - LAP) / (1 - LAP), fall = lerp(0.1, 1.42 - long, smooth(back, 0.56, 0.86)) * (1 + 0.03 * Math.sin(th * 5)), down = s * fall, Y = y - down, behind = smooth(back, 0.5, 0.8);
    const body = Math.max(torso(Math.max(0.95, Y), th), torso(1.3, th) * 0.96) + over + 0.035, girth = lerp(edge + 0.012 * smooth(down, 0, 0.06) * (1 - behind), Math.max(body, edge * 0.94), smooth(down, 0, 0.2) * behind) + 0.1 * behind * smooth(down, 0.1, 0.9) + fold(th, 1 + 2.2 * s);
    out.set(sx * girth * lerp(1, 0.92, behind * smooth(down, 0, 0.3)), Y, cz * girth - 0.022);
    if (seated && Y < 1.05) { const over2 = 1.05 - Y; out.y = 1.05 - over2 * 0.12 - Math.max(0, Math.abs(out.x) - 0.07) * 1.15 * smooth(over2, 0, 0.14); out.z -= over2 * 0.9; } return out;
  };
  mb.hold = HELD.cloak;
  surface(mb, { rows: pelt ? 12 : 16, segs: 40, tile, color, uv: tile === 'hair' ? [6, 3] : [10, 6], point: at,
    loose: (u, v) => { const back = away(lerp(open, TAU - open, u)); return smooth(v, LAP + 0.04, 1) ** 1.3 * smooth(back, 0.5, 0.8); },
    weights: (p, u, v) => {
      if (v <= LAP + 0.02) return soft(p); const s = smooth(v, LAP, LAP + 0.35), w = soft(p).map(([b, k]) => [b, k * (1 - s)]);
      const low = smooth(p.y, 1.3, 0.95); w.push([B.spine_02, s * (1 - low)], [B.pelvis, s * low]); const m = new Map(); for (const [b, k] of w) m.set(b, (m.get(b) || 0) + k); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
    } });
  // the pin that holds it
  const q = at(0.985, 0.2, new V3()); addProp(mb, new THREE.SphereGeometry(0.021, 10, 6).scale(1, 1, 0.45), place([q.x, q.y, q.z + 0.012], [-0.5, 0.2, 0]), 'spine_03', 'bronze', { uvScale: [0.1, 0.1] });
  mb.hold = 0;
}

/** Collar piece spanning neck to shoulder tips, closing the gap between a garment's body and its sleeves. */
/** `under`: how far the shirt below stands off the body; the yoke's edge is then tucked in under it, where plate lies on top. */
export function yoke(mb, { tile = 'cloth', tint = TINT.none, lift = 0.014, under = null, color, uv = [3, 1] } = {}) {
  const { chest, torso } = ctx(mb), top = shoulderTop(mb), S = 28;
  let R = 6;
  const shape = (u, v, out) => {
      const th = u * TAU, lat = Math.sin(th) ** 2;
      const r1 = lerp(chest(1.4, th) + 0.03, 0.215, lat), y1 = lerp(1.4, 1.44, lat);
      const r = lerp(0.07, r1, v), x = Math.sin(th) * r, z = Math.cos(th) * r - 0.022;
      // ride on the shoulders, but never climb the neck, and drop to the garment's edge at the rim
      const ride = Math.max(lerp(1.5, y1, v), Math.min(top(x, z), 1.535) + lift);
      const y = lerp(ride, Math.min(ride, y1 + 0.012), smooth(v, 0.72, 1));
      return out.set(x, y, z);
    };
  // The body beneath is lumpy, and plates that followed every lump would look crumpled: ease the heights round
  // each ring (never below the body, so that nothing pokes through), then take the surface between those points.
  const grid = [], tmp = new V3();
  for (let j = 0; j <= R; j++) { grid.push([]); for (let i = 0; i < S; i++) grid[j].push(shape(i / S, j / R, tmp).clone()); }
  const floor = grid.map((row) => row.map((p) => p.y));
  for (let pass = 0; pass < 8; pass++) {
    const was = grid.map((row) => row.map((p) => p.y));
    for (let j = 0; j <= R; j++) for (let i = 0; i < S; i++) {
      const round = (was[j][(i + 1) % S] + was[j][(i + S - 1) % S]) / 2, along = j > 0 && j < R ? (was[j - 1][i] + was[j + 1][i]) / 2 : round;
      grid[j][i].y = Math.max(floor[j][i], (was[j][i] * 2 + round + along) / 4);
    }
  }
  if (under !== null) { // one more ring, down on the shirt itself, so that there is neither a flap nor a gap
    const ring = (y, off) => grid[R].map((_, i) => { const th = (i / S) * TAU, r = shirt(y, th, chest, torso) + under + off; return new V3(Math.sin(th) * r, y, Math.cos(th) * r); });
    for (let i = 0; i < S; i++) { const back = Math.abs(Math.cos((i / S) * TAU)), at = ring(1.41, tile === 'skin' ? 0.003 : 0.008)[i]; grid[R][i].lerp(at, smooth(back, 0.35, 0.75)); }
    grid.push(ring(1.375, -0.004)); R++;
  }
  surface(mb, {
    rows: R, segs: S, tile, tint, color, uv, weights: upper(mb),
    point: (u, v, out) => {
      const a = (((u % 1) + 1) % 1) * S, b = Math.min(R, v * R), i = Math.min(S - 1, Math.floor(a)), j = Math.min(R - 1, Math.floor(b)), fu = a - i, fv = b - j, n = (i + 1) % S;
      return out.set(0, 0, 0).addScaledVector(grid[j][i], (1 - fu) * (1 - fv)).addScaledVector(grid[j][n], fu * (1 - fv)).addScaledVector(grid[j + 1][i], (1 - fu) * fv).addScaledVector(grid[j + 1][n], fu * fv);
    },
  });
}

export function segmentata(mb) {
  yoke(mb, { tile: 'bands', uv: [2, 1 / 8] });
  const { torso, chest } = ctx(mb);
  const LAMES = 7, top = 1.365, bottom = 1.035, h = (top - bottom) / LAMES;
  for (let k = 0; k < LAMES; k++) {
    const y0 = top - k * h, y1 = y0 - h - 0.006;
    loft(mb, {
      origin: ZERO, axis: UP, ref: FRONT, t0: y0, t1: y1, rows: 1, segs: 32, tile: 'bands', uv: [3, 1 / 8], uvOffset: [0.13 * k, k / 8],
      radius: (t, th) => torso(t, th) + lerp(0.024, 0.036, (y0 - t) / (y0 - y1)),
      weights: upper(mb),
    });
  }
  // Upper chest and back plates, closing in toward the neck.
  for (let k = 0; k < 2; k++) {
    const y0 = 1.365 + (k + 1) * 0.052, y1 = y0 - 0.058;
    loft(mb, {
      origin: ZERO, axis: UP, ref: FRONT, t0: y0, t1: y1, rows: 2, segs: 32, tile: 'bands', uv: [3, 1 / 8], uvOffset: [0.31 * k, (k + 5) / 8],
      radius: (t, th) => Math.min(chest(t, th), torsoCap(t, th, torso)) + lerp(0.026, 0.037, (y0 - t) / (y0 - y1)),
      weights: upper(mb),
    });
  }
  // Shoulder guards: curved lames over each shoulder.
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r';
    const axis = new V3(s, 0, 0), origin = new V3(0, 1.405, -0.05);
    const arm = bodyProfile(mb.rig, { origin, axis, ref: UP, bones: ['upperarm_' + L, 'clavicle_' + L], segs: 20, slab: 0.045 });
    const N = 5, x0 = 0.075, w = 0.045;
    for (let k = 0; k < N; k++) {
      const a = x0 + k * w, b = a + w + 0.008;
      const span = lerp(1.25, 1.75, k / (N - 1)); // outer lames wrap further round the arm
      loft(mb, {
        origin, axis, ref: UP, t0: a, t1: b, rows: 1, segs: 12, arc: [-span, span], tile: 'bands', uv: [1.4, 1 / 8], uvOffset: [0.2 * k, k / 8],
        radius: (t, th) => clamp(arm(t, th), 0.062, 0.105) + lerp(0.03, 0.044, (t - a) / (b - a)) + 0.004 * (N - 1 - k),
        weights: upper(mb),
      });
    }
  }
}

/** Mail shirt (lorica hamata) to the upper thigh with short sleeves. */
export function mail(mb) {
  tunicBody(mb, { bottom: 1.04, ease: 0.024, tint: TINT.none, tile: 'mail' });
  tunicSkirt(mb, { top: 1.06, hem: 0.8, flare: 0.022, ease: 0.032, follow: 0.18, tint: TINT.none, tile: 'mail' });
  sleeves(mb, { from: 0.14, to: 0.29, ease: 0.024, tint: TINT.none, tile: 'mail' });
}

/** Bronze cuirass over a tunic, with a skirt of leather strips. */
export function cuirass(mb, gilt = null) {
  mb.wash = gilt; tunicBody(mb, { bottom: 1.04, ease: 0.026, tint: TINT.none, tile: 'bronze' }); mb.wash = null;
  tunicSkirt(mb, { top: 1.06, hem: 0.86, flare: 0.02, ease: 0.03, tint: TINT.none, tile: 'leather' });
}

/** Belt, optionally with the legionary's studded apron straps. */
export function belt(mb, { y = 1.02, apron = false, width = 0.05, over = 0.043 } = {}) {
  const { torso, hips } = ctx(mb);
  const B = mb.rig.boneIndex;
  const r = (t, th) => Math.max(torso(y, th), hips(y, th)) + over;
  loft(mb, { origin: ZERO, axis: UP, ref: FRONT, t0: y + width / 2, t1: y - width / 2, rows: 1, segs: 28, tile: 'leather', uv: [3, 0.3], radius: r, weights: nearest(mb, torso) });
  // buckle plate
  addProp(mb, new THREE.BoxGeometry(0.05, 0.042, 0.008), place([0, y, r(y, 0) + 0.003]), 'pelvis', 'bronze', { uvScale: [0.3, 0.3] });
  if (apron) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.034, th = Math.atan2(x, 0.12);
      const g = new THREE.BoxGeometry(0.026, 0.19, 0.006, 1, 4, 1);
      addProp(mb, g, place([x, y - 0.12, r(y, th) * Math.cos(th) + 0.004], [0.1, 0, 0]), 'pelvis', 'leather', { uvScale: [0.12, 0.6] });
      for (let k = 0; k < 4; k++) addProp(mb, new THREE.SphereGeometry(0.009, 6, 4), place([x, y - 0.045 - k * 0.045, r(y, th) * Math.cos(th) + 0.012 + k * 0.004], [0, 0, 0], [1, 1, 0.5]), 'pelvis', 'bronze', { uvScale: [0.1, 0.1] });
    }
  }
}

// The foot points along +z, its sole on the ground; its middle runs a little outside the line of the shin.
const SOLE = 0.012, footOf = (mb, L, s) => bodyProfile(mb.rig, { origin: new V3(0.103 * s, 0.025, 0), axis: FRONT, ref: UP, bones: ['foot_' + L, 'ball_' + L], segs: 24, slab: 0.016 });
const ankleOf = (mb, L, s) => bodyProfile(mb.rig, { origin: new V3(0.096 * s, 0, -0.035), axis: UP, ref: FRONT, bones: ['calf_' + L, 'foot_' + L], segs: 20, slab: 0.02 });
const footwear = (mb, L) => { const r = mb.region('foot_' + L, new RegExp(`^(foot|ball|calf)_${L}$`)); return (p) => mb.softWeights(p, r, 0.02); };
/** A leather sole cut to the outline of the foot. */
function sole(mb, L, s, color) {
  const { position: P, dominant, count } = mb.rig.body, foot = [mb.rig.boneIndex['foot_' + L], mb.rig.boneIndex['ball_' + L]], Z0 = -0.097, Z1 = 0.168, N = 9, rows = Array.from({ length: N + 1 }, () => [9, -9]);
  for (let i = 0; i < count; i++) if (foot.includes(dominant[i]) && P[i * 3 + 1] < 0.04) { const x = P[i * 3], j = Math.round(((P[i * 3 + 2] - Z0) / (Z1 - Z0)) * N); if (rows[j]) { rows[j][0] = Math.min(rows[j][0], x); rows[j][1] = Math.max(rows[j][1], x); } }
  const side = (z, k) => { const f = clamp((z - Z0) / (Z1 - Z0), 0, 1) * N, j = Math.min(N - 1, Math.floor(f)); return lerp(rows[j][k], rows[j + 1][k], f - j); };
  // from the middle of the top, out to the rim, down, and in again underneath
  const IN = [0, 1, 1, 0], Y = [SOLE - 0.004, SOLE, -0.006, -0.006];
  surface(mb, { rows: 3, segs: 26, tile: 'leather', color, uv: [2, 0.4], weights: footwear(mb, L), point: (u, v, out) => {
    const a = u * TAU, k = v * 3, n = Math.min(2, Math.floor(k)), f = k - n, wide = lerp(IN[n], IN[n + 1], f), z = lerp(Z0, Z1, 0.5 + 0.5 * Math.cos(a)), mid = (side(z, 0) + side(z, 1)) / 2, half = (side(z, 1) - side(z, 0)) / 2;
    return out.set(mid + Math.sign(Math.sin(a)) * Math.min(1, Math.abs(Math.sin(a)) * 1.7) * (half + 0.004) * wide, lerp(Y[n], Y[n + 1], f), lerp(0.03, z + 0.004 * Math.cos(a), wide));
  } });
}
/** A soldier's open boots (caligae): a sole, a cup at the heel, and straps laced up the instep and about the ankle. */
export function caligae(mb, { color = [1, 0.86, 0.72] } = {}) {
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r', bare = footOf(mb, L, s), foot = (t, th) => Math.max(bare(t - 0.008, th), bare(t, th), bare(t + 0.008, th), bare(t, th - 0.2), bare(t, th + 0.2)), ankle = ankleOf(mb, L, s), W = footwear(mb, L), leather = { tile: 'leather', color, weights: W };
    sole(mb, L, s, color);
    const strap = (z, wide, lean, arc = 2.05) => surface(mb, { ...leather, rows: 1, segs: 12, uv: [1, 0.1], point: (u, v, out) => { const th = lerp(-arc, arc, u), t = z + (v - 0.5) * wide - lean * Math.abs(th), r = foot(t, th) + 0.0035 + 0.002 * Math.sin(v * Math.PI); return out.set(0.103 * s - Math.sin(th) * r, 0.025 + Math.cos(th) * r, t); } });
    strap(0.112, 0.014, 0.004); strap(0.086, 0.013, 0.012); strap(0.06, 0.013, 0.018); strap(0.036, 0.013, 0.022, 1.9);
    for (const [y, wide] of [[0.1, 0.014], [0.128, 0.013], [0.157, 0.016]]) loft(mb, { ...leather, origin: new V3(0.096 * s, 0, -0.035), axis: UP, ref: FRONT, t0: y + wide / 2, t1: y - wide / 2, rows: 1, segs: 16, uv: [2, 0.1], radius: (t, th) => ankle(t, th) + 0.004 });
    // the lace up the middle, and the strip up the heel
    surface(mb, { ...leather, rows: 6, segs: 2, uv: [0.12, 1], point: (u, v, out) => { const t = lerp(0.118, 0.012, v), th = (u - 0.5) * 0.36, r = foot(t, th) + 0.0055; return out.set(0.103 * s - Math.sin(th) * r, 0.025 + Math.cos(th) * r, t); } });
    for (const th0 of [0, Math.PI]) loft(mb, { ...leather, origin: new V3(0.096 * s, 0, -0.035), axis: UP, ref: FRONT, t0: 0.165, t1: th0 ? 0.05 : 0.092, rows: 4, segs: 2, arc: [th0 - 0.2, th0 + 0.2], uv: [0.12, 1], radius: (t, th) => ankle(t, th) + 0.0055 });
    addShell(mb, (bone, x, y, z) => Math.sign(x) === s && /^(foot|calf)_/.test(bone) && y < 0.07 && y > 0.004 && z < -0.045 + y * 0.35, 0.004, 'leather', { uvScale: 5, color });
  }
}
/** Closed shoes of soft hide, drawn in at the ankle. */
export function shoes(mb, { height = 0.185, color } = {}) {
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r', foot = footOf(mb, L, s), ankle = ankleOf(mb, L, s), W = footwear(mb, L), Z0 = -0.104, Z1 = 0.176;
    const even = (t, th) => { let r = 0; for (const d of [-0.016, 0, 0.016]) for (const a of [-0.3, 0, 0.3]) r += Math.min(foot(clamp(t + d, -0.09, 0.15), th + a), 0.075); return r / 9; };
    sole(mb, L, s, color);
    loft(mb, { origin: new V3(0.103 * s, 0.025, 0), axis: FRONT, ref: UP, t0: Z1, t1: Z0, rows: 12, segs: 16, tile: 'leather', color, uv: [2, 2], weights: W,
      radius: (t, th) => { const end = t > 0.13 ? (t - 0.13) / (Z1 - 0.13) : t < -0.07 ? (-0.07 - t) / (-0.07 - Z0) : 0; return (even(t, th) + 0.0075 + 0.0015 * Math.sin(t * 160 + th)) * Math.sqrt(Math.max(0.002, 1 - end * end)); } });
    loft(mb, { origin: new V3(0.096 * s, 0, -0.035), axis: UP, ref: FRONT, t0: height, t1: 0.06, rows: 6, segs: 16, tile: 'leather', color, uv: [2, 1], weights: W, radius: (t, th) => (ankle(t - 0.01, th) + ankle(t + 0.01, th)) / 2 * (t < 0.08 ? 0.93 : 1) + 0.008 + 0.0025 * Math.sin(t * 190 + th * 2) + 0.004 * smooth(t, height - 0.02, height) });
  }
}

/** Bronze greaves: a shaped plate round each shin, highest over the knee, with a rolled edge. */
export function greaves(mb) {
  for (const s of [1, -1]) {
    const L = s > 0 ? 'l' : 'r', origin = new V3(0.089 * s, 0, -0.005), calf = 'calf_' + L;
    const leg = bodyProfile(mb.rig, { origin, axis: UP, ref: FRONT, bones: [calf], segs: 20, slab: 0.04 });
    const point = (th, t, out, extra = 0) => { const r = (leg(clamp(t - 0.02, 0.13, 0.41), th) + leg(clamp(t + 0.02, 0.13, 0.41), th)) / 2 + 0.008 + extra; return out.set(origin.x + Math.sin(th) * r, t, origin.z + Math.cos(th) * r); };
    const top = (th) => 0.425 + 0.075 * smooth(Math.cos(th), 0.1, 1), low = (th) => 0.12 + 0.012 * (1 - Math.cos(th));
    surface(mb, { rows: 9, segs: 22, weights: calf, tile: 'bronze', uv: [2, 1], point: (u, v, out) => { const th = u * TAU; return point(th, lerp(top(th), low(th), v), out, 0.004 * smooth(Math.cos(th), 0.75, 1)); } });
    for (const [edge, d] of [[top, -0.012], [low, 0.012]]) surface(mb, { rows: 2, segs: 22, weights: calf, tile: 'bronze', uv: [2, 0.05], point: (u, v, out) => { const th = u * TAU; return point(th, edge(th) + d * (d < 0 ? v : 1 - v), out, 0.005 * Math.sin(v * Math.PI) + 0.003); } });
  }
}

// ---------------------------------------------------------------- head gear
/** Measurements of the fitted head scan, used to size helmets and hair. */
export function headMetrics(rig, { scale = 0.052, offset = new V3(0, 1.625, 0.012) } = {}) {
  const P = rig.head.attributes.position;
  const eyeY = 1.55 * scale + offset.y;
  let xmax = 0, zmin = 1e9, zmax = -1e9, ymax = -1e9;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * scale, y = P.getY(i) * scale + offset.y, z = P.getZ(i) * scale + offset.z;
    if (y < eyeY + 0.035) continue;
    xmax = Math.max(xmax, Math.abs(x)); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); ymax = Math.max(ymax, y);
  }
  return { eyeY, top: ymax, rx: xmax, cz: (zmin + zmax) / 2, rz: (zmax - zmin) / 2, cy: eyeY + 0.035 };
}

/**
 * Helmet. style: 'imperial' (Roman: bowl, brow band, neck guard, cheek guards) or 'montefortino' (conical bowl with knob).
 * crest: null | 'transverse' | 'fore-aft'.
 */
export function helmet(mb, { style = 'imperial', tile = 'steel', crest = null, crestColor = [0.62, 0.12, 0.1], pad = 0.014, color = null } = {}) {
  mb.wash = color;
  const m = headMetrics(mb.rig);
  const c = new V3(0, m.cy, m.cz);
  const rx = m.rx + pad, rz = m.rz + pad, ry = m.top - m.cy + pad + (style === 'montefortino' ? 0.035 : 0.004);
  const browY = m.cy + 0.012, napeY = m.cy - 0.062, earY = m.cy - 0.012;
  const rim = (th) => { const back = (1 - Math.cos(th)) / 2; return lerp(lerp(browY, earY, smooth(back, 0.15, 0.5)), napeY, smooth(back, 0.55, 0.95)); };
  const shell = (th, y, out, extra = 0) => {
    const k = clamp((y - c.y) / ry, -1, 1);
    const ring = Math.sqrt(Math.max(0, 1 - Math.max(0, k) ** (style === 'montefortino' ? 1.6 : 2)));
    const r = ((rx * rz) / Math.hypot(rz * Math.sin(th), rx * Math.cos(th))) * ring + extra;
    return out.set(c.x + Math.sin(th) * r, y, c.z + Math.cos(th) * r);
  };
  // bowl
  surface(mb, { rows: 9, segs: 28, weights: 'Head', tile, uv: [2, 1], point: (u, v, out) => { const th = u * TAU; return shell(th, lerp(c.y + ry * 0.999, rim(th), v ** 1.6), out); } });
  // brow reinforcement and rim trim
  surface(mb, { rows: 2, segs: 28, weights: 'Head', tile: 'bronze', uv: [2, 0.1], point: (u, v, out) => { const th = u * TAU; return shell(th, rim(th) + 0.014 * (1 - v), out, 0.004 + 0.003 * Math.sin(v * Math.PI)); } });
  // neck guard: flange sweeping out and down from the back rim
  const guard = style === 'imperial' ? 0.075 : 0.035;
  surface(mb, {
    rows: 3, segs: 14, weights: 'Head', tile, uv: [1, 0.3],
    point: (u, v, out) => { const th = lerp(Math.PI * 0.6, Math.PI * 1.4, u); const taper = Math.sin(u * Math.PI); shell(th, rim(th), out); out.y -= v * 0.03 * taper; const o = v * guard * taper; out.x += Math.sin(th) * o; out.z += Math.cos(th) * o; return out; },
  });
  // cheek guards
  for (const s of [1, -1]) {
    surface(mb, {
      rows: 5, segs: 6, weights: 'Head', tile, uv: [0.5, 0.5], flip: s < 0,
      point: (u, v, out) => {
        const th = s * lerp(0.62, 1.5, u);
        const drop = (style === 'imperial' ? 0.125 : 0.1) * Math.sin(lerp(0.12, 1, u) * Math.PI * 0.86) ** 0.6;
        const y = rim(th) - v * drop;
        shell(th, Math.max(y, c.y), out, 0.002);
        // below the bowl's equator follow the face inward toward the jaw
        const below = clamp((c.y - y) / 0.13, 0, 1);
        out.y = y; out.x *= 1 - 0.2 * below; out.z -= 0.012 * below;
        return out;
      },
    });
  }
  if (style === 'montefortino') addProp(mb, new THREE.SphereGeometry(0.014, 8, 6), place([c.x, c.y + ry + 0.006, c.z]), 'Head', 'bronze', { uvScale: [0.1, 0.1] });
  mb.wash = null;
  if (crest) {
    // Horsehair crest: a fan standing on the bowl.
    const across = crest === 'transverse';
    for (const side of [1, -1]) {
      surface(mb, {
        rows: 3, segs: 14, weights: 'Head', tile: 'hair', color: crestColor, uv: [3, 1], flip: side < 0, loose: (u, v) => 0.13 * v * v,
        point: (u, v, out) => {
          const a = lerp(-1.15, 1.15, u), k = Math.cos(a), sgn = Math.sin(a);
          const base = across ? shell(sgn > 0 ? Math.PI / 2 : -Math.PI / 2, c.y + ry * k, out) : shell(sgn > 0 ? 0 : Math.PI, c.y + ry * k, out);
          const h = (0.035 + 0.075 * v) * (0.75 + 0.25 * k);
          const dir = across ? new V3(sgn * Math.sqrt(1 - k * k) * 0.9, k, 0) : new V3(0, k, sgn * Math.sqrt(1 - k * k) * 0.9);
          out.addScaledVector(dir.normalize(), h);
          if (across) out.z += side * 0.012 * (1 - v * 0.4); else out.x += side * 0.012 * (1 - v * 0.4);
          return out;
        },
      });
    }
  }
}

/**
 * Hair as a cap over the scalp (the scan is bald). length: how far it falls behind; hang: 0 hugs the neck, 1 falls
 * straight; lift: extra height on top; spikes: stiff, swept-back locks; fringe: how low it comes on the brow.
 */
export function hair(mb, { length = 0.03, color = [0.2, 0.14, 0.09], hang = 0, lift = 0, spikes = 0, fringe = 0.036 } = {}) {
  const m = headMetrics(mb.rig);
  const c = new V3(0, m.cy, m.cz);
  const rx = m.rx + 0.009, rz = m.rz + 0.013, ry = m.top - m.cy + 0.012 + lift;
  const line = (th) => {
    const back = (1 - Math.cos(th)) / 2;
    // the hairline climbs at the temples and is ragged all round
    return lerp(m.cy + fringe + 0.012 * Math.sin(th * 2) ** 2, m.cy - 0.05 - length, smooth(back, 0.12, 0.55)) + 0.005 * Math.sin(th * 7) + 0.003 * Math.sin(th * 17 + 1);
  };
  const head = [[mb.rig.boneIndex.Head, 1]], nape = [[mb.rig.boneIndex.Head, 0.55], [mb.rig.boneIndex.neck_01, 0.45]];
  const weights = length > 0.08 ? (p) => (p.y < 1.53 ? nape : head) : () => head;
  const cap = (u, v, out) => {
      const th = u * TAU, y = lerp(c.y + ry * 0.999, line(th), v ** 1.5), k = clamp((y - c.y) / ry, -1, 1);
      const ring = Math.sqrt(Math.max(0, 1 - Math.max(0, k) ** 2));
      const below = y < c.y ? clamp((c.y - y) / 0.12, 0, 1) : 0, back = (1 - Math.cos(th)) / 2;
      const locks = spikes * (0.5 + 0.5 * Math.sin(th * 9 + v * 4)) * smooth(v, 0.1, 0.5) * (0.4 + 0.6 * back);
      const r = ((rx * rz) / Math.hypot(rz * Math.sin(th), rx * Math.cos(th))) * ring * (1 - 0.25 * (1 - hang) * below) + 0.004 * Math.sin(th * 13 + v * 5) + locks + hang * 0.012 * below * Math.sin(th * 5 + 1) ** 2;
      return out.set(Math.sin(th) * r, y + locks * 0.5, c.z + Math.cos(th) * r - (y < c.y ? 0.01 : 0) - locks * 0.8 * back);
  };
  surface(mb, { rows: length > 0.08 ? 12 : 9, segs: 28, weights, tile: 'hair', color, uv: [3, 1 + length * 6], point: cap });
  // The cap by itself ends like a cut mat. Locks of uneven length lie over its edge and run out to points.
  const N = 64, A = new V3(), Z = new V3(), D = new V3(), OUT = new V3(), SIDE = new V3();
  const chance = (i, k) => { const s = Math.sin(i * 57.3 + k * 91.1 + length * 700) * 4373.1; return s - Math.floor(s); };
  for (let i = 0; i < N; i++) {
    const u = (i + 0.7 * chance(i, 1)) / N, back = (1 - Math.cos(u * TAU)) / 2, from = 0.62 + 0.24 * chance(i, 2);
    cap(u, from, A); cap(u, 1, Z); D.subVectors(Z, A);
    const run = D.length() + 0.007 + chance(i, 3) * lerp(0.012, 0.022 + length * 0.12, back), w = lerp(0.0045, 0.0085, chance(i, 4));
    D.normalize(); OUT.set(Math.sin(u * TAU), 0, Math.cos(u * TAU)); SIDE.crossVectors(D, OUT).normalize(); OUT.crossVectors(SIDE, D).normalize();
    const sway = (chance(i, 5) - 0.5) * 0.022, tone = 0.8 + 0.4 * chance(i, 6);
    surface(mb, {
      rows: 3, segs: 2, weights, tile: 'hair', color: color.map((x) => x * tone), uv: [0.25, 0.6], uvOffset: [chance(i, 7), 0],
      point: (a, b, out) => {
        const half = w * (1 - 0.94 * b ** 2.2), s = (a - 0.5) * 2, lift = 0.0015 + 0.0045 * Math.sin(Math.PI * Math.min(1, 0.12 + b * 0.8)) * (1 - 0.8 * s * s);
        return out.copy(A).addScaledVector(D, run * b).addScaledVector(SIDE, s * half + sway * b * b).addScaledVector(OUT, lift);
      },
    });
  }
}

/** How far the face stands from the head's vertical axis, by bearing (0 = straight ahead) and height: read from the scan and smoothed. */
function faceSurface(mb) {
  if (mb._face) return mb._face;
  const m = headMetrics(mb.rig), P = mb.rig.head.attributes.position, S = 0.052, pts = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) * S, y = P.getY(i) * S + 1.625, z = P.getZ(i) * S + 0.012 - m.cz;
    if (y > 1.56 && y < 1.74 && z > -0.03) pts.push(Math.atan2(x, z), y, Math.hypot(x, z));
  }
  const r = (th, y) => {
    // the scan has geometry inside the head (mouth, eyes): find the outermost surface nearby, then average only what lies on it
    let rmax = 0;
    for (let i = 0; i < pts.length; i += 3) { const a = (pts[i] - th) * 0.085, b = pts[i + 1] - y; if (a * a + b * b < 0.0001 && pts[i + 2] > rmax) rmax = pts[i + 2]; }
    let sw = 0, sr = 0;
    for (let i = 0; i < pts.length; i += 3) { if (pts[i + 2] < rmax - 0.012) continue; const a = (pts[i] - th) * 0.085, b = pts[i + 1] - y, w = Math.exp(-(a * a + b * b) / 0.00012); sw += w; sr += w * pts[i + 2]; }
    return sw > 1e-9 ? sr / sw : m.rx;
  };
  return (mb._face = { r, cz: m.cz });
}
const LIP = 1.644, CHIN = 1.602; // heights of the lower lip and the point of the chin on the fitted head

/** Beard along the jaw from ear to ear. length: how far it hangs below the chin. */
export function beard(mb, { color = [0.2, 0.14, 0.09], length = 0.02 } = {}) {
  const F = faceSurface(mb);
  surface(mb, {
    rows: 8, segs: 20, weights: 'Head', tile: 'hair', color, uv: [2, 1],
    point: (u, v, out) => {
      const th = lerp(-1.62, 1.62, u), a = Math.abs(th);
      const top = lerp(LIP - 0.005, 1.692, smooth(a, 0.26, 1.4)) + 0.002 * Math.sin(th * 23); // under the lip, round the mouth, up to the ear
      const bot = lerp(CHIN - 0.014 - length, 1.632, smooth(a, 0.3, 1.62));
      const y = lerp(top, bot, v), ys = Math.max(y, CHIN + 0.006); // below the chin it hangs, and does not follow the throat in
      const thick = 0.002 + 0.011 * Math.sin(Math.PI * Math.min(1, v * 1.1)) ** 0.7 * (1 - 0.55 * smooth(a, 0.8, 1.62));
      const r = F.r(th, ys) * (1 - (ys - y) * 4.5) + thick + 0.0015 * Math.sin(th * 31 + v * 9);
      return out.set(Math.sin(th) * r, y, F.cz + Math.cos(th) * r);
    },
  });
}

/** Moustache over the upper lip; droop carries its ends down past the corners of the mouth. */
export function moustache(mb, { color = [0.2, 0.14, 0.09], droop = 0.03 } = {}) {
  const F = faceSurface(mb);
  surface(mb, {
    rows: 3, segs: 14, weights: 'Head', tile: 'hair', color, uv: [1, 0.4],
    point: (u, v, out) => {
      const th = lerp(-0.46, 0.46, u), a = Math.abs(th) / 0.46;
      const mid = lerp(1.663, 1.655 - droop, a ** 1.7), y = mid + (0.5 - v) * lerp(0.016, 0.0015, a ** 1.6); // full under the nose, drawn out to a point
      const r = F.r(th * (1 - 0.12 * v * a), Math.max(y, LIP + 0.006)) + 0.001 + 0.007 * Math.sin(Math.PI * (0.1 + 0.8 * v)) * (1 - 0.7 * a);
      return out.set(Math.sin(th) * r, y, F.cz + Math.cos(th) * r);
    },
  });
}

/** Neck ring of twisted bronze with ball terminals at the throat. */
export function torc(mb) {
  const ring = new THREE.TorusGeometry(0.09, 0.011, 7, 24, TAU * 0.9).rotateZ(Math.PI / 2 + TAU * 0.05).rotateX(Math.PI / 2 + 0.3).scale(0.95, 1, 1.05);
  addProp(mb, ring, place([0, 1.508, -0.022]), 'neck_01', 'bronze', { uvScale: [3, 0.3] });
  for (const sx of [1, -1]) addProp(mb, new THREE.SphereGeometry(0.017, 8, 6), place([sx * 0.027, 1.48, 0.068]), 'neck_01', 'bronze', { uvScale: [0.2, 0.2] });
}

/**
 * A standard carried in the shield hand. matrix: the shield-hand frame (y runs up the staff).
 * kind: 'eagle' (gilded eagle over a red flag), 'boar' (bronze boar over streamers), 'disc' (banner under a disc).
 */
export function standard(mb, matrix, bone, kind = 'eagle') {
  const M = (pos, rot, scale) => new THREE.Matrix4().multiplyMatrices(matrix, place(pos, rot, scale));
  const L = 2.55, grip = 0.9, top = L - grip, z = -0.045;
  addProp(mb, new THREE.CylinderGeometry(0.015, 0.017, L, 7), M([0, L / 2 - grip, z]), bone, 'wood', { uvScale: [0.2, 3] });
  addProp(mb, new THREE.ConeGeometry(0.017, 0.09, 6).rotateX(Math.PI), M([0, -grip - 0.04, z]), bone, 'steel', { uvScale: [0.1, 0.1] });
  const ball = (pos, scale, tile = 'bronze') => addProp(mb, new THREE.SphereGeometry(0.5, 10, 7), M(pos, [0, 0, 0], scale), bone, tile, { uvScale: [0.3, 0.3] });
  const flag = (y, w, h, tint) => {
    addProp(mb, new THREE.CylinderGeometry(0.011, 0.011, w + 0.06, 6).rotateZ(Math.PI / 2), M([0, y, z]), bone, 'wood', { uvScale: [0.5, 0.1] });
    // hangs with a slight belly so it catches the light
    surface(mb, { rows: 6, segs: 6, weights: bone, tile: 'cloth', tint, color: [1.45, 1.4, 1.35], uv: [1.2, 1.4], loose: (u, v) => 0.75 * v ** 1.4, point: (u, v, out) => out.set((u - 0.5) * w, y - 0.012 - v * h, z + 0.014 + 0.03 * Math.sin(v * 2.6) * Math.sin(u * Math.PI)).applyMatrix4(matrix) });
    // a border and a wreath in yellow thread, and a fringe
    const thread = (a) => surface(mb, { rows: 6, segs: 3, weights: bone, tile: 'cloth', color: [0.9, 0.68, 0.26], uv: [0.5, 0.5], ...a }), hung = (x, v, out, off) => out.set(x, y - 0.012 - v * h, z + 0.014 + 0.03 * Math.sin(v * 2.6) + off).applyMatrix4(matrix);
    for (const off of [0.004, -0.004]) {
      for (const sx of [-1, 1]) thread({ loose: (u, v) => 0.75 * v ** 1.4, point: (u, v, out) => hung(sx * (w * 0.44) + (u - 0.5) * 0.014, 0.03 + v * 0.93, out, off) });
      thread({ rows: 2, loose: (u, v) => 0.75 * (0.94 + 0.04 * v) ** 1.4, segs: 6, point: (u, v, out) => hung((u - 0.5) * w * 0.9, 0.93 + 0.04 * v, out, off) });
      thread({ rows: 1, segs: 18, loose: (u) => 0.75 * (0.5 + 0.26 * Math.sin(u * TAU)) ** 1.4, point: (u, v, out) => hung(Math.cos(u * TAU) * h * (0.24 + 0.035 * v), 0.5 + Math.sin(u * TAU) * (0.24 + 0.035 * v), out, off) });
    }
    thread({ rows: 1, segs: 24, loose: () => 0.75, point: (u, v, out) => hung((u - 0.5) * w, 1 + 0.09 * v * (0.75 + 0.25 * Math.sin(u * 150)), out, 0) });
    for (const sx of [-1, 1]) ball([sx * (w / 2 + 0.03), y, z], [0.03, 0.03, 0.03]);
  };
  if (kind === 'eagle') {
    flag(top - 0.42, 0.34, 0.36, TINT.cloth);
    addProp(mb, new THREE.BoxGeometry(0.11, 0.035, 0.07), M([0, top - 0.02, z]), bone, 'bronze', { uvScale: [0.2, 0.1] });
    ball([0, top + 0.075, z], [0.085, 0.14, 0.09]); // body
    ball([0, top + 0.165, z + 0.03], [0.05, 0.05, 0.06]); // head
    addProp(mb, new THREE.ConeGeometry(0.012, 0.045, 5).rotateX(Math.PI / 2 + 0.5), M([0, top + 0.155, z + 0.07]), bone, 'bronze', { uvScale: [0.1, 0.1] });
    for (const sx of [1, -1]) surface(mb, { rows: 2, segs: 4, weights: bone, tile: 'bronze', uv: [0.6, 0.4], flip: sx < 0, point: (u, v, out) => out.set(sx * (0.03 + u * 0.24), top + 0.06 + u * 0.15 + (0.5 - v) * 0.13 * (1 - 0.55 * u), z - 0.01 - 0.05 * u * u).applyMatrix4(matrix) });
  } else if (kind === 'boar') {
    for (let i = 0; i < 3; i++) surface(mb, { rows: 4, segs: 2, weights: bone, tile: 'cloth', ...(i === 1 ? { tint: TINT.accent, color: [1.9, 1.8, 1.65] } : { color: [1.35, 0.98, 0.42] }), uv: [0.3, 1.2], loose: (u, v) => 0.95 * v ** 1.3, point: (u, v, out) => out.set((i - 1) * 0.085 + (u - 0.5) * 0.08 * (1 - 0.35 * v), top - 0.1 - v * (0.42 + i * 0.07), z + 0.03 + 0.03 * Math.sin(v * 3 + i)).applyMatrix4(matrix) });
    addProp(mb, new THREE.BoxGeometry(0.27, 0.02, 0.05), M([0, top - 0.09, z]), bone, 'bronze', { uvScale: [0.3, 0.05] });
    ball([0, top + 0.07, z], [0.085, 0.1, 0.25]); // body, snout to the front
    ball([0, top + 0.06, z + 0.14], [0.06, 0.07, 0.12]);
    surface(mb, { rows: 1, segs: 8, weights: bone, tile: 'bronze', uv: [1, 0.2], point: (u, v, out) => out.set(0, top + 0.11 + v * 0.045 * Math.sin(u * Math.PI) * (1 + 0.3 * Math.sin(u * 40)), z - 0.1 + u * 0.22).applyMatrix4(matrix) });
    for (const sx of [1, -1]) for (const sz of [-0.07, 0.08]) addProp(mb, new THREE.BoxGeometry(0.018, 0.07, 0.022), M([sx * 0.028, top - 0.0, z + sz]), bone, 'bronze', { uvScale: [0.05, 0.1] });
  } else {
    flag(top - 0.3, 0.4, 0.44, TINT.accent);
    addProp(mb, new THREE.CylinderGeometry(0.085, 0.085, 0.014, 18).rotateX(Math.PI / 2), M([0, top - 0.12, z]), bone, 'bronze', { uvScale: [0.4, 0.4] });
    addProp(mb, new THREE.TorusGeometry(0.06, 0.012, 6, 14, Math.PI).rotateZ(Math.PI), M([0, top + 0.07, z]), bone, 'bronze', { uvScale: [0.4, 0.1] });
    addProp(mb, new THREE.ConeGeometry(0.02, 0.1, 6), M([0, top + 0.02, z]), bone, 'bronze', { uvScale: [0.1, 0.1] });
  }
}

// ---------------------------------------------------------------- shields
const BACK = [1.5, 1.4, 1.22], BATTEN = [1.05, 0.95, 0.82]; // the plain boards at the back of a shield, and what holds them together
/** Roman scutum: curved rectangular shield ~1.05 x 0.66 m with a central iron boss. */
export function scutum(mb, matrix, bone) {
  const H = 1.05, R = 0.42, half = 0.86; // half-angle of the curve; chord ≈ 2 R sin(half) ≈ 0.64 m
  const P = (u, v, out, d = 0) => { const a = lerp(-half, half, u); return out.set(Math.sin(a) * (R + d), lerp(H / 2, -H / 2, v), Math.cos(a) * (R + d) - R).applyMatrix4(matrix); };
  surface(mb, { rows: 6, segs: 12, weights: bone, tile: 'scutum', point: (u, v, out) => P(u, v, out, 0) });
  surface(mb, { rows: 6, segs: 12, weights: bone, tile: 'wood', uv: [1, 1.5], flip: true, color: BACK, point: (u, v, out) => P(u, v, out, -0.012) });
  for (const x of [0.12, 0.5, 0.88]) surface(mb, { rows: 5, segs: 1, weights: bone, tile: 'wood', uv: [0.1, 1.5], flip: true, color: BATTEN, point: (u, v, out) => P(x + (u - 0.5) * 0.06, lerp(0.03, 0.97, v), out, -0.02) }); // battens
  // bronze edge binding
  const edge = (fn) => surface(mb, { rows: 1, segs: 12, weights: bone, tile: 'bronze', uv: [1, 0.05], point: fn });
  edge((u, v, out) => P(u, 0, out, v ? -0.014 : 0.003));
  edge((u, v, out) => P(1 - u, 1, out, v ? -0.014 : 0.003));
  edge((u, v, out) => P(0, 1 - u, out, v ? -0.014 : 0.003));
  edge((u, v, out) => P(1, u, out, v ? -0.014 : 0.003));
  // boss: square plate with a domed centre
  const boss = new THREE.SphereGeometry(0.085, 14, 8, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.75);
  addProp(mb, boss, new THREE.Matrix4().multiplyMatrices(matrix, place([0, 0, 0.004])), bone, 'steel', { uvScale: [0.3, 0.3] });
  surface(mb, { rows: 2, segs: 2, weights: bone, tile: 'steel', uv: [0.25, 0.25], point: (u, v, out) => P(lerp(0.36, 0.64, u), lerp(0.4, 0.6, v), out, 0.005) });
  // horizontal grip bar behind the boss
  addProp(mb, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6).rotateZ(Math.PI / 2), new THREE.Matrix4().multiplyMatrices(matrix, place([0, 0, -0.05])), bone, 'wood', { uvScale: [0.2, 0.2] });
}

/** Gallic shield: flat oval ~1.1 x 0.55 m with a wooden spine and an iron boss strap. */
export function ovalShield(mb, matrix, bone, { h = 1.08, w = 0.54, style = null } = {}) {
  // front (uv mapped planar so the painted motif reads correctly)
  const M = (...a) => new THREE.Matrix4().multiplyMatrices(matrix, place(...a));
  if (style) mb.wash = style.faceColor || null;
  addProp(mb, new THREE.CircleGeometry(1, 28).scale(w / 2, h / 2, 1), M([0, 0, 0.012]), bone, style ? style.face || 'cloth' : 'gshield', { tint: style?.face ? TINT.none : TINT.accent, uvScale: style?.face ? [0.8, 0.8] : style ? [1.5, 2] : [1, 1] });
  mb.wash = null;
  addProp(mb, new THREE.CircleGeometry(1, 28).scale(w / 2, h / 2, 1).rotateY(Math.PI), matrix, bone, 'wood', { uvScale: [1, 1.5], color: BACK });
  for (const y of [-0.24, 0.24]) addProp(mb, new THREE.BoxGeometry(w * 0.82, 0.035, 0.012), M([0, y * h, -0.007]), bone, 'wood', { uvScale: [1, 0.1], color: BATTEN });
  const rim = style?.rim; mb.wash = (rim && style.color) || null;
  surface(mb, { rows: 1, segs: 28, weights: bone, tile: rim || 'leather', uv: [3, 0.05], point: (u, v, out) => { const a = u * TAU; return out.set(Math.cos(a) * w / 2, Math.sin(a) * h / 2, v * 0.012).applyMatrix4(matrix); } });
  // a bound edge laps over on to the face
  if (rim) surface(mb, { rows: 1, segs: 40, weights: bone, tile: rim, uv: [4, 0.05], point: (u, v, out) => { const a = u * TAU, k = 1 - 0.045 * v; return out.set(Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * (1 - 0.024 * v), 0.0165).applyMatrix4(matrix); } });
  mb.wash = null;
  // spine and boss
  if (!style) addProp(mb, new THREE.BoxGeometry(0.04, h * 0.86, 0.028), M([0, 0, 0.022]), bone, 'wood', { uvScale: [0.1, 1] });
  else devices(mb, M, bone, h, w, style);
  mb.wash = (style?.boss && style.color) || null;
  addProp(mb, new THREE.SphereGeometry(0.075, 14, 8, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(style ? 1 : 1.2, 1, 0.8), M([0, 0, style ? 0.014 : 0.03]), bone, style?.boss || 'steel', { uvScale: [0.3, 0.3] });
  if (style) addProp(mb, new THREE.CylinderGeometry(0.1, 0.1, 0.005, 20).rotateX(Math.PI / 2), M([0, 0, 0.0155]), bone, style.boss || 'steel', { uvScale: [0.3, 0.3] });
  mb.wash = null;
  addProp(mb, new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6), M([0, 0, -0.04]), bone, 'wood', { uvScale: [0.2, 0.2] });
}
/** What is painted on a horseman's shield: a pale line inside the rim, and on the better ones a pair of thunderbolts between wings. */
function devices(mb, M, bone, h, w, style) {
  const paint = style.bolts || [0.86, 0.74, 0.5], flat = (g, x, y, r, z = 0.0145) => {
    const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 0, 1); // (a mirrored piece would face the other way)
    addProp(mb, g, M([x, y, z], [0, 0, r]), bone, 'cloth', { uvScale: [3, 3], color: paint.map((c) => c * 1.25) });
  };
  const ring = new THREE.RingGeometry(0.955, 1, 40).scale(w / 2 * 0.86, h / 2 * 0.93, 1); flat(ring, 0, 0, 0);
  if (!style.bolts) { for (const s of [1, -1]) flat(new THREE.RingGeometry(0.105, 0.128, 24, 1, 0.5, Math.PI - 1), 0, s * 0.13, s > 0 ? 0 : Math.PI); return; }
  const bolt = new THREE.Shape([[-0.012, 0], [0.012, 0], [0.028, 0.11], [0.005, 0.1], [0.024, 0.22], [0.006, 0.21], [0, 0.33], [-0.016, 0.17], [0.002, 0.18], [-0.022, 0.07], [-0.002, 0.08]].map((p) => new THREE.Vector2(...p)));
  const wing = new THREE.Shape([[0, 0], [0.05, 0.05], [0.13, 0.075], [0.105, 0.045], [0.125, 0.03], [0.095, 0.012], [0.105, -0.008], [0.06, -0.012]].map((p) => new THREE.Vector2(...p)));
  for (const s of [1, -1]) {
    for (const r of [0, 0.3, -0.3]) flat(new THREE.ShapeGeometry(bolt).scale(1, r ? 0.68 : 1, 1), Math.sin(-r) * s * 0.1, Math.cos(r) * s * 0.1, (s > 0 ? 0 : Math.PI) + r);
    for (const y of [1, -1]) flat(new THREE.ShapeGeometry(wing).scale(s * 0.95, y, 1), s * 0.095, y * 0.05, 0);
  }
}

// ---------------------------------------------------------------- weapons
function bladeGeometry(length, width, thick, tip, rows = 6) {
  // Diamond-section blade along +Y from y=0, tapering to a point over `tip`.
  const g = new THREE.BufferGeometry(), pos = [], idx = [], uv = [];
  for (let j = 0; j <= rows; j++) {
    const y = j < rows ? (length - tip) * (j / (rows - 1)) : length;
    const k = j < rows ? 1 - 0.1 * (j / (rows - 1)) : 0.02;
    pos.push(-width / 2 * k, y, 0, 0, y, thick / 2 * k, width / 2 * k, y, 0, 0, y, -thick / 2 * k);
    for (let i = 0; i < 4; i++) uv.push(0.3 + i * 0.1, y / length);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < 4; i++) {
    const a = j * 4 + i, b = j * 4 + ((i + 1) % 4), c = a + 4, d = b + 4;
    idx.push(a, b, d, a, d, c);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  return flat;
}

/** Sword built along local +Y with the grip centred on the origin. kind: 'gladius', 'long' (the Gauls' slashing sword) or 'spatha' (a trooper's). style: { hilt: tile, color: laid over it, grip: 'wood'|'ivory', eagle } */
/** The long knife an archer keeps for when his bow is no use to him. */
export const KNIFE = 0.36;
export function sword(mb, matrix, bone, kind = 'gladius', style = {}) {
  const M = (pos, rot, scale) => new THREE.Matrix4().multiplyMatrices(matrix, place(pos, rot, scale));
  const long = kind !== 'gladius' && kind !== 'knife', horse = kind === 'spatha';
  const grip = 0.09, blade = horse ? 0.74 : long ? 0.78 : kind === 'knife' ? KNIFE : 0.52, width = horse ? 0.045 : long ? 0.048 : 0.058;
  if (kind === 'falx') { // straight for a hand's breadth and a half, and then it hooks forward: the edge is on the inside
    const g = bladeGeometry(0.72, 0.046, 0.009, 0.06, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.max(0, y - 0.2), t = k * 1.75, r = 1 / 1.75, x = p.getX(i); if (k > 0) { p.setY(i, 0.2 + Math.sin(t) * (r - x)); p.setX(i, r - Math.cos(t) * (r - x)); } }
    p.needsUpdate = true; g.computeVertexNormals(); addProp(mb, g, M([0, grip / 2 + 0.018, 0]), bone, 'steel', { uvScale: [1, 1] }); return hilt(mb, M, bone, kind, style, grip);
  }
  addProp(mb, bladeGeometry(blade, width, 0.009, horse ? 0.1 : long ? 0.07 : 0.13), M([0, grip / 2 + 0.018, 0]), bone, 'steel', { uvScale: [1, 1] });
  hilt(mb, M, bone, kind, style, grip);
}
/** Grip, guard and pommel, the middle of the grip at the origin. */
function hilt(mb, M, bone, kind, style, grip = 0.09) {
  const long = kind !== 'gladius' && kind !== 'knife', metal = style.hilt || (long ? (kind === 'spatha' ? 'wood' : 'bronze') : 'wood'), ivory = style.grip === 'ivory';
  addProp(mb, new THREE.CylinderGeometry(0.0135, 0.015, grip, 8), M([0, 0, 0]), bone, ivory || style.grip ? 'wood' : long ? 'leather' : 'wood', { uvScale: [0.3, 0.3], color: ivory ? [1.9, 1.95, 2] : undefined });
  if (ivory) for (const y of [-0.022, 0, 0.022]) addProp(mb, new THREE.TorusGeometry(0.0145, 0.0022, 5, 10).rotateX(Math.PI / 2), M([0, y, 0]), bone, 'wood', { uvScale: [0.2, 0.2], color: [1.2, 1.1, 0.95] });
  mb.wash = style.color || null;
  addProp(mb, new THREE.SphereGeometry(0.5, 10, 6), M([0, grip / 2 + 0.008, 0], [0, 0, 0], long ? [0.1, 0.022, 0.03] : [0.085, 0.034, 0.042]), bone, metal, { uvScale: [0.3, 0.3] });
  if (style.eagle) {
    // the pommel is an eagle's head: a round skull, and a beak that hooks forward over the hand
    addProp(mb, new THREE.SphereGeometry(0.5, 10, 8), M([0.004, -grip / 2 - 0.02, 0], [0, 0, 0], [0.05, 0.05, 0.038]), bone, metal, { uvScale: [0.3, 0.3] });
    addProp(mb, new THREE.ConeGeometry(0.014, 0.045, 7), M([0.034, -grip / 2 - 0.026, 0], [0, 0, -2.0]), bone, metal, { uvScale: [0.3, 0.3] });
  } else addProp(mb, new THREE.SphereGeometry(0.5, 10, 6), M([0, -grip / 2 - 0.016, 0], [0, 0, 0], long ? [0.05, 0.04, 0.036] : [0.052, 0.046, 0.046]), bone, metal, { uvScale: [0.3, 0.3] });
  mb.wash = null;
}
/** A thrusting spear, gripped a little behind its middle: a leaf of iron at one end and a spike at the other. */
export const SPEAR = { fore: 1.42, aft: 0.78 };
export function spear(mb, matrix, bone) {
  const part = (g, y, tile, scale) => addProp(mb, g, new THREE.Matrix4().multiplyMatrices(matrix, place([0, y, 0], [0, 0, 0], scale)), bone, tile, { uvScale: [0.3, 1] });
  part(new THREE.CylinderGeometry(0.0115, 0.0145, SPEAR.fore + SPEAR.aft, 7), (SPEAR.fore - SPEAR.aft) / 2, 'wood');
  part(new THREE.CylinderGeometry(0.0125, 0.0165, 0.1, 7), SPEAR.fore, 'steel');
  part(bladeGeometry(0.24, 0.052, 0.013, 0.15), SPEAR.fore + 0.04, 'steel');
  part(new THREE.ConeGeometry(0.015, 0.13, 7).rotateX(Math.PI), -SPEAR.aft - 0.05, 'bronze');
  part(new THREE.CylinderGeometry(0.0165, 0.0165, 0.13, 7), 0, 'leather');
}

/** The player's cavalry spear: longer than a foot soldier's, and gripped nearer its middle so that it can be carried upright. style: see LOOKS in campaign/hero.js */
export const LANCE = { fore: 2.08, aft: 1.0 };
export function lance(mb, matrix, bone, style = {}) {
  const wood = style.wood || [0.95, 0.84, 0.68], metal = style.color ? 'bronze' : 'steel', at = (y, rot, scale) => new THREE.Matrix4().multiplyMatrices(matrix, place([0, y, 0], rot || [0, 0, 0], scale));
  const part = (g, y, tile, more = {}) => addProp(mb, g, at(y, more.rot, more.scale), bone, tile, { uvScale: more.uv || [0.3, 1], color: more.color });
  part(new THREE.CylinderGeometry(0.0135, 0.0175, LANCE.fore + LANCE.aft, 9), (LANCE.fore - LANCE.aft) / 2, 'wood', { color: wood, uv: [0.3, 2] });
  mb.wash = style.color || null; part(new THREE.CylinderGeometry(0.0145, 0.019, 0.15, 9), LANCE.fore, metal); mb.wash = null;
  part(bladeGeometry(0.31, 0.047, 0.014, 0.2), LANCE.fore + 0.06, 'steel');
  if (style.lugs) for (const s of [1, -1]) part(new THREE.ConeGeometry(0.0085, 0.075, 6), LANCE.fore + 0.02, 'bronze', { rot: [0, 0, -s * 1.25], scale: undefined });
  part(new THREE.ConeGeometry(0.018, 0.17, 8).rotateX(Math.PI), -LANCE.aft - 0.07, 'bronze');
  part(new THREE.CylinderGeometry(0.019, 0.019, 0.17, 9), 0, 'leather');
  if (style.pennon) { // a swallowtail below the head, trailing back along the shaft: it hangs when the spear is up, and streams when it is down
    const o = new THREE.Vector3(); mb.wash = style.pennon;
    surface(mb, { rows: 7, segs: 3, weights: bone, tile: 'cloth', tint: TINT.none, uv: [0.6, 0.9], loose: (u, v) => 0.7 * v ** 1.3, point: (u, v, out) => { const w = 0.075 * (1 - 0.35 * v), fork = 0.1 * v * v * Math.abs(u - 0.5) * 2; o.set(0.004 * Math.sin(v * 7), LANCE.fore - 0.13 + (0.5 - u) * w * 2.3 - v * 0.27 - fork * 0.8, -0.018 - v * 0.17 - fork * 0.5).applyMatrix4(matrix); return out.copy(o); } });
    mb.wash = null;
  }
}

/** The empty scabbard at his hip, and in it the hilt that shows only while the sword is put away. */
export function scabbard(mb, { side = -1, length = 0.5, sword = 'gladius', kept = false, style = {} } = {}) {
  const at = place([side * 0.19, 1.0 - length / 2, -0.01], [0.1, 0, side * 0.03]);
  const hung = [...mb.bone('pelvis').map(([b]) => [b, 0.45]), [mb.rig.boneIndex[side > 0 ? 'thigh_l' : 'thigh_r'], 0.55]], hangs = () => hung; // it swings with the leg it hangs beside
  const M = (pos, rot, scale) => new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().multiplyMatrices(at, place([0, length / 2 + 0.065, 0], [Math.PI, 0, 0])), place(pos, rot, scale));
  mb.hold = kept ? HELD.kept : HELD.hilt; // (a spearman's stays where it is until his spear is gone)
  hilt(mb, M, hangs, sword, style);
  mb.hold = 0;
  const metal = style.hilt === 'steel' ? 'steel' : 'bronze', part = (g, y, tile, uvScale) => addProp(mb, g, new THREE.Matrix4().multiplyMatrices(at, place([0, y, 0])), hangs, tile, { uvScale });
  part(new THREE.BoxGeometry(0.058, length, 0.02), 0, 'leather', [0.2, 1]);
  mb.wash = style.color || null;
  part(new THREE.BoxGeometry(0.064, 0.03, 0.026), length / 2 - 0.015, metal, [0.2, 0.1]);
  part(new THREE.BoxGeometry(0.064, 0.05, 0.026), -length / 2 + 0.025, metal, [0.2, 0.1]);
  mb.wash = null;
}

export { onBone, place };
