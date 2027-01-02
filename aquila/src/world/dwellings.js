// What a town is built of, piece by piece: houses with their doors, shutters, eaves and shopfronts, round houses framed in timber, and the things
// people leave against their walls. Each builder is given a Builder (see town.js), a random function, the matrix of its lot and the lot itself
// (see battle/townplan.js); a front faces local +z. Nothing here says where anything stands.
import * as THREE from 'three';

export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const rod = (r0, r1, h, n = 6, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
/** A rod from one point to another. */
const pole = (a, b, r, n = 5) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(); return new THREE.CylinderGeometry(r, r, L, n).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(...a); };
const lathe = (points, n = 9) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n);
const FLAT = () => 0, lifted = (m, y, x = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z).premultiply(m); // (G(x, z): how the ground lies about a house, from its own floor)
const rnd2 = (u) => (u * 57.31) % 1;
const mixed = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))];

/** A gable roof with its ridge along x: two slopes (returned first) and the two gable-end triangles. */
export function gable(w, d, rise, over = 0.4) {
  const hw = w / 2 + over, hd = d / 2 + over, y0 = -rise * (over / (d / 2));
  const slope = (s) => { const v = [-hw, y0, s * hd, hw, y0, s * hd, hw, rise, 0, -hw, y0, s * hd, hw, rise, 0, -hw, rise, 0]; if (s < 0) for (let i = 0; i < 18; i += 9) { for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t; } } return v; };
  const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute([...slope(1), ...slope(-1)], 3)); roof.computeVertexNormals();
  const e = w / 2, f = d / 2;
  const ends = new THREE.BufferGeometry(); ends.setAttribute('position', new THREE.Float32BufferAttribute([e, 0, f, e, 0, -f, e, rise, 0, -e, 0, -f, -e, 0, f, -e, rise, 0], 3)); ends.computeVertexNormals();
  return [roof, ends];
}
/** Four walls, cut across at the heights where the dirt and the shade of the eaves begin and end. */
function walls(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 6, 1), P = g.attributes.position, at = [0, 0.4, 1.1, Math.max(1.2, h - 0.9), h - 0.45, h - 0.15, h];
  for (let i = 0; i < P.count; i++) P.setY(i, at[Math.round((P.getY(i) / h + 0.5) * 6)]);
  return g;
}

const WOOD = [0.62, 0.52, 0.42], DARK = [0.07, 0.06, 0.052], PALE = [1.08, 1.05, 0.98], CLAY = [0.86, 0.46, 0.3];
/**
 * The colour of an opening. Where somebody is at home by night its blue is less than nothing, which is how world.js knows to light it:
 * by more than 1 for a window that stands open, by less for light that comes through the slats of a shutter.
 */
const lamp = (B, c, key, some, wide) => (B.homes && ((Math.sin(key * 12.9898) * 43758.5453) % 1 + 1) % 1 < some ? [c[0], c[1], -c[2] - (wide ? 1 : 0)] : c);
const LIME = [[1.06, 1.02, 0.94], [1.02, 0.92, 0.76], [0.98, 0.84, 0.68], [1.08, 1.05, 1.0], [0.94, 0.78, 0.62]];
const DADO = { roman: [[0.5, 0.15, 0.1], [0.46, 0.12, 0.09], [0.62, 0.4, 0.16], [0.3, 0.27, 0.25]], civilised: [[0.2, 0.3, 0.44], [0.62, 0.42, 0.2], [0.46, 0.17, 0.13], [0.85, 0.8, 0.7]] };
const SHUTTER = [[0.42, 0.33, 0.25], [0.3, 0.38, 0.36], [0.44, 0.17, 0.12], [0.27, 0.33, 0.42], [0.55, 0.46, 0.36]];
export const DYES = [[0.62, 0.13, 0.09], [0.72, 0.46, 0.14], [0.86, 0.78, 0.62], [0.24, 0.32, 0.42], [0.36, 0.4, 0.22]];

// ---------- small things ----------
export const small = {
  amphora(B, m, x, z, s = 1, y = 0) { B.add('plaster', lathe([[0.02, 0], [0.07, 0.1], [0.17, 0.34], [0.19, 0.52], [0.13, 0.7], [0.055, 0.8], [0.05, 0.96], [0.075, 1.0]].map(([r, h]) => [r * s, h * s]), 8).rotateZ(0.1).translate(x, y, z), { matrix: m, mapping: 'round', su: 1, sv: 1, tint: CLAY, grime: 0.3 }); },
  barrel(B, m, x, z, y = 0) {
    B.add('timber', lathe([[0, 0], [0.27, 0], [0.34, 0.24], [0.35, 0.45], [0.34, 0.66], [0.27, 0.9], [0.25, 0.86], [0, 0.86]], 11).translate(x, y, z), { matrix: m, mapping: 'round', su: 2.2, sv: 1.6, tint: [0.86, 0.72, 0.56], grime: 0.4 });
    for (const [h, r] of [[0.16, 0.325], [0.7, 0.335]]) B.add('timber', new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.06, 11, 1, true).translate(x, y + h, z), { matrix: m, mapping: 'round', tint: [0.12, 0.1, 0.09], grime: 0 });
  },
  sack(B, m, x, z, yaw, y = 0) { B.add('hide', new THREE.SphereGeometry(0.3, 8, 6).scale(1, 0.72, 1.3).rotateY(yaw).translate(x, y + 0.2, z), { matrix: m, mapping: 'round', su: 1.4, sv: 1, tint: [1.5, 1.35, 1.06], grime: 0.5 }); },
  basket(B, m, x, z, y = 0, full = null) {
    B.add('wattle', new THREE.CylinderGeometry(0.27, 0.21, 0.34, 10, 1, true).translate(x, y + 0.17, z), { matrix: m, mapping: 'round', su: 1.7, sv: 0.5, tint: [1.15, 0.95, 0.68], grime: 0.4 });
    if (full) B.add('earth', new THREE.SphereGeometry(0.25, 9, 4, 0, 6.3, 0, 1.5).scale(1, 0.45, 1).translate(x, y + 0.29, z), { matrix: m, mapping: 'round', tint: full, grime: 0 });
  },
  crate(B, m, x, z, yaw, s = 0.62, y = 0) { const q = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z).premultiply(m); B.add('timber', box(s, s * 0.8, s), { matrix: q, tint: [0.92, 0.78, 0.6], grime: 0.5 }); for (const k of [-1, 1]) for (const h of [0.06, s * 0.8 - 0.14]) B.add('timber', box(s + 0.05, 0.08, 0.04, 0, h, k * s / 2), { matrix: q, tint: WOOD, grime: 0 }); },
  /** Split logs stacked along local x. */
  logs(B, rnd, m, x, z, yaw, n = 5) { const q = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z).premultiply(m); for (let r = 0, y = 0.11; r < 3; r++, y += 0.19) for (let i = 0; i < n - r; i++) B.add('timber', new THREE.CylinderGeometry(0.105, 0.115, 0.85 + rnd() * 0.12, 6).rotateX(Math.PI / 2).translate((i - (n - r - 1) / 2) * 0.225, y, 0), { matrix: q, mapping: 'round', su: 0.6, sv: 0.9, tint: [0.8 + rnd() * 0.3, 0.66 + rnd() * 0.2, 0.5], grime: 0.3 }); },
  bench(B, m, x, z, w = 1.5) { B.add('timber', box(w, 0.07, 0.34, x, 0.42, z), { matrix: m, tint: [0.8, 0.7, 0.58], grime: 0 }); for (const k of [-1, 1]) B.add('timber', box(0.08, 0.42, 0.3, x + k * (w / 2 - 0.15), 0, z), { matrix: m, tint: WOOD }); },
};
/**
 * A length of barricade: whatever was nearest, and somebody's cart. It runs along local x, and its face towards the enemy is the way `out` (1 or -1)
 * along z. Every thing in it is added by itself, so that it can be thrown down by itself (see the end of town.js).
 */
export function barricade(B, rnd, m, lot, plain, G, out = -1, cart = null) {
  const W = lot.hw * 2, kind = Math.floor(lot.look * 4) % 4, R = (a) => (rnd() - 0.5) * a, pale = () => { const v = 0.62 + rnd() * 0.5; return [v, v * 0.92, v * 0.82]; };
  /** A beam from one point to another. */
  const beam = (a, b, t = 0.14, tint = pale()) => B.add('timber', box(t, t * (0.8 + rnd() * 0.3), Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).translate(0, -t / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), { matrix: m, tint, grime: 0.3 });
  const board = (x, y, z, w, h, lean, turn, tint = pale()) => B.add('timber', box(w, h, 0.07).rotateX(lean).rotateY(turn).translate(x, y, z), { matrix: m, tint, grime: 0.4 });
  const lift = (x) => G(x, 0);
  if (kind === 0 && cart) { // a cart on its side, the wheels to the enemy
    cart(B, new THREE.Matrix4().makeRotationY(Math.PI / 2 + R(0.1)).premultiply(new THREE.Matrix4().makeRotationX(-out * 1.36)).scale(new THREE.Vector3(0.8, 0.8, 0.92)).setPosition(R(0.2), 0.78 + lift(0), -out * 0.36).premultiply(m), true);
    for (const s of [-1, 1]) small.sack(B, m, s * (W / 2 - 0.3), -out * 0.1, rnd() * 3, lift(s)); small.barrel(B, m, W / 2 - 0.28, out * 0.2, lift(1));
  } else if (kind === 1) { // barrels, with a beam along the top of them
    const n = Math.round(W / 0.74); for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * W; if (rnd() < 0.8) small.barrel(B, m, x, R(0.16), lift(x)); else { small.sack(B, m, x, 0, rnd() * 3, lift(x)); small.sack(B, m, x + 0.05, 0.05, rnd() * 3, lift(x) + 0.32); small.sack(B, m, x, 0, 1.5, lift(x) + 0.62); } }
    beam([-W / 2 - 0.1, 0.98 + lift(-1), R(0.2)], [W / 2 + 0.1, 0.98 + lift(1), R(0.2)], 0.17); board(R(0.8), 0.06 + lift(0), out * 0.42, 1.5, 1.05, out * 0.36, R(0.2));
  } else if (kind === 2) { // crates, tables, and a door off its pins
    for (const [x, y, s] of [[-W * 0.36, 0, 0.72], [-W * 0.1, 0, 0.66], [W * 0.17, 0, 0.74], [W * 0.38, 0, 0.64], [-W * 0.22, 0.56, 0.56], [W * 0.27, 0.56, 0.58]]) small.crate(B, m, x, R(0.14), R(0.5), s, y + lift(x));
    board(-W * 0.12, 0.05 + lift(0), out * 0.44, 1.05, 1.5, out * 0.3, R(0.16), [0.52, 0.42, 0.34]); board(W * 0.33, 0.05 + lift(1), out * 0.44, 0.8, 1.2, out * 0.34, R(0.3)); small.sack(B, m, 0.05, 0, rnd() * 3, 0.55 + lift(0));
  } else { // the beams of a roof, heaped anyhow
    for (let i = 0; i < 9; i++) { const y = 0.1 + i * 0.1, a = R(0.5), e = R(0.22); beam([-W / 2 - 0.12 + rnd() * 0.3, y + lift(-1) + (i % 2) * 0.13, a], [W / 2 + 0.12 - rnd() * 0.3, y + lift(1) + ((i + 1) % 2) * 0.13, e], 0.13 + rnd() * 0.07); }
    for (const x of [-W * 0.3, W * 0.32]) for (const s of [-1, 1]) beam([x + s * 0.34, lift(x), R(0.3)], [x - s * 0.3, 1.42 + lift(x), R(0.2)], 0.11);
  }
  // stakes through it, their points to the enemy
  for (let i = 0, n = plain ? 2 : 4; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * W + R(0.2), y = 0.95 + rnd() * 0.3 + lift(x); B.add('timber', new THREE.CylinderGeometry(0.008, 0.045, 1.55, 6).rotateX(out * 1.08).rotateY(R(0.3)).translate(x, y - 0.28, out * 0.45), { matrix: m, mapping: 'round', tint: [0.95, 0.82, 0.62], grime: 0 }); }
  for (let i = 0; i < (plain ? 1 : 3); i++) { const s = 0.15 + rnd() * 0.16, v = 0.42 + rnd() * 0.16; B.add('stone', new THREE.DodecahedronGeometry(s, 0).scale(1.35, 0.62, 1).rotateY(rnd() * 6), { matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(R(W), s * 0.3 + lift(0), out * (0.5 + rnd() * 0.3))), tint: [v, v * 0.94, v * 0.84], grime: 0.4 }); }
}
/** A handful of things against a wall that runs along local x at depth z, between x0 and x1; `keep` = [x, half]: the doorway to leave clear. */
function clutter(B, rnd, at, x0, x1, z, keep, much, G = FLAT) {
  for (let i = 0; i < much; i++) {
    const x = x0 + 0.5 + rnd() * (x1 - x0 - 1), q = rnd(); if (Math.abs(x - keep[0]) < keep[1]) continue; const m = lifted(at, G(x, z + 0.4));
    if (q < 0.28) for (let k = 0; k < 2 + rnd() * 3; k++) small.amphora(B, m, x + k * 0.36, z + 0.24 + rnd() * 0.12, 0.85 + rnd() * 0.25);
    else if (q < 0.5) small.barrel(B, m, x, z + 0.42); else if (q < 0.62) small.logs(B, rnd, m, x, z + 0.55, 0, 5); else if (q < 0.74) small.bench(B, m, x, z + 0.3);
    else if (q < 0.87) { small.crate(B, m, x, z + 0.45, rnd() * 0.4); if (rnd() < 0.5) small.crate(B, m, x + 0.1, z + 0.45, rnd(), 0.45, 0.5); } else { small.sack(B, m, x, z + 0.4, rnd() * 3); small.sack(B, m, x + 0.5, z + 0.38, rnd() * 3); small.sack(B, m, x + 0.26, z + 0.4, 1.4, 0.34); }
  }
}
/** Cloth stretched from a wall down to two poles, in stripes. (x, z: the middle of its upper edge.) */
function awning(B, m, x, z, w, y0, y1, out, [a, b]) {
  const n = Math.max(3, Math.round(w / 0.42)), k = 5, P = (i, j) => { const u = i / n, v = j / k; return [x + (u - 0.5) * w, y0 + (y1 - y0) * v - Math.sin(v * Math.PI) * 0.1 - Math.sin(u * Math.PI) * 0.1 * v, z + out * v]; };
  for (const odd of [0, 1]) {
    const pos = []; for (let i = odd; i < n; i += 2) { for (let j = 0; j < k; j++) pos.push(...P(i, j), ...P(i, j + 1), ...P(i + 1, j + 1), ...P(i, j), ...P(i + 1, j + 1), ...P(i + 1, j)); const e = P(i, k), f = P(i + 1, k), c = [(e[0] + f[0]) / 2, (e[1] + f[1]) / 2 - 0.24, e[2] + 0.02], e2 = [e[0], e[1] - 0.13, e[2]], f2 = [f[0], f[1] - 0.13, f[2]]; pos.push(...e, ...e2, ...f2, ...e, ...f2, ...f, ...e2, ...c, ...f2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); B.add('cloth', g, { matrix: m, mapping: 'roof', tint: odd ? b : a, grime: 0 });
  }
  for (const s of [-1, 1]) { B.add('timber', rod(0.035, 0.045, y1 + 0.02, 6, x + s * (w / 2 - 0.05), 0, z + out - 0.03), { matrix: m, mapping: 'round', su: 0.3, sv: 2, tint: WOOD, grime: 0.4 }); }
  B.add('timber', box(w, 0.05, 0.05, x, y1 - 0.03, z + out - 0.03), { matrix: m, tint: WOOD, grime: 0 });
}
/** Fruit, bread and pots for sale along a table top. */
function wares(B, rnd, m, x0, x1, y, z) {
  for (let x = x0 + 0.25; x < x1 - 0.2; x += 0.5) { const q = rnd(); if (q < 0.55) small.basket(B, m, x, z, y, mixed([[0.62, 0.2, 0.1], [0.75, 0.55, 0.2], [0.3, 0.36, 0.12], [0.95, 0.78, 0.5], [0.3, 0.14, 0.2]], rnd())); else if (q < 0.8) for (const k of [-0.1, 0.13]) B.add('plaster', lathe([[0.02, 0], [0.1, 0.02], [0.13, 0.14], [0.07, 0.25], [0.09, 0.29]], 8).translate(x + k, y, z + k), { matrix: m, mapping: 'round', tint: CLAY, grime: 0 }); else B.add('cloth', box(0.36, 0.14, 0.3, x, y, z), { matrix: m, tint: mixed(DYES, rnd()), grime: 0 }); }
}

// ---------- the houses of a city ----------
export function cityHouse(B, rnd, m, lot, culture, plain = false, G = FLAT) {
  const w = lot.hw * 2, d = lot.hd * 2, H = lot.h, tone = mixed(LIME, lot.look).map((c) => c * (0.9 + rnd() * 0.16)), dado = mixed(DADO[culture] || DADO.roman, (lot.look * 7.3) % 1), shut = mixed(SHUTTER, (lot.look * 13.7) % 1);
  B.add('plaster', walls(w, H, d), { matrix: m, tint: tone, eaves: H }); B.add('stone', box(w + 0.1, 0.9, d + 0.1, 0, -0.84, 0), { matrix: m, tint: [0.7, 0.68, 0.64], grime: 0 });
  /** A slab on one of the walls: f(ront), b(ack), r(ight), l(eft); u along it, y its foot, `out` how far it stands off. */
  const on = (face, mat, u, y, W, h, out, tint, thick = 0.1) => B.add(mat, face === 'f' || face === 'b' ? box(W, h, thick, u, y, (face === 'f' ? 1 : -1) * (d / 2 + out - thick / 2)) : box(thick, h, W, (face === 'r' ? 1 : -1) * (w / 2 + out - thick / 2), y, u), { matrix: m, tint, grime: 0 });
  if (!plain) { // the painted band along the foot of the walls, on a course of stone
    const top = 0.95 + rnd() * 0.25, painted = rnd() < 0.8; B.add('stone', box(w + 0.14, 0.24, d + 0.14), { matrix: m, tint: [0.82, 0.8, 0.76], grime: 1 });
    if (painted) { B.add('plaster', box(w + 0.045, top, d + 0.045), { matrix: m, tint: dado, grime: 0.7 }); B.add('plaster', box(w + 0.06, 0.055, d + 0.06, 0, top, 0), { matrix: m, tint: PALE, grime: 0 }); }
  }
  const open = [], free = (f, u, r) => open.every(([g, v, q]) => g !== f || Math.abs(v - u) > r + q);
  const up = rnd2(lot.look) < 0.82 ? 0.6 : 0.12, own = (f, u, y) => lot.look * 91 + u * 3.7 + y * 1.3 + f.charCodeAt(0); // (up: whether they are awake in there)
  const hole = (f, u, y, W, h) => { on(f, 'timber', u, y, W, h, 0.03, lamp(B, DARK, own(f, u, y), up, true)); on(f, 'timber', u, y + h, W + 0.34, 0.13, 0.07, WOOD); };
  const window = (f, u, y, W = 0.62, h = 0.84) => {
    if (!free(f, u, W)) return; hole(f, u, y, W, h); if (plain) return; on(f, 'stone', u, y - 0.09, W + 0.24, 0.09, 0.1, PALE);
    const q = rnd(); if (q < 0.42) for (const s of [-1, 1]) on(f, 'timber', u + s * W * 0.25, y + 0.02, W * 0.47, h - 0.03, 0.065, lamp(B, shut, own(f, u, y), up, false), 0.05); // shut
    else for (const s of [-1, 1]) if (rnd() < 0.86) on(f, 'timber', u + s * W * 0.78, y - 0.01, W * 0.5, h + 0.02, 0.085, shut, 0.05); // folded back against the wall
  };
  // the front: a shop open to the street under its awning, or a door with a step
  const side = rnd() < 0.5 ? -1 : 1, door = lot.shop ? side * (w / 2 - 1.15) : (rnd() - 0.5) * w * 0.35;
  if (lot.shop) {
    const W = Math.min(3.4, w - 3.2), u = -side * (w / 2 - W / 2 - 0.75), gy = G(u, d / 2 + 0.6), M = lifted(m, gy); open.push(['f', u, W / 2 + 0.5]);
    on('f', 'timber', u, gy + 0.1, W, 2.3, 0.075, DARK); on('f', 'timber', u, gy + 2.4, W + 0.5, 0.24, 0.13, WOOD); for (const s of [-1, 1]) on('f', 'stone', u + s * (W / 2 + 0.1), gy - 0.2, 0.24, 2.6, 0.11, [0.92, 0.9, 0.86]);
    if (!plain) {
      const cw = W * 0.66, cx = u - side * (W - cw) / 2, z = d / 2 + 0.42; B.add('plaster', box(cw, 1.0, 0.6, cx, -0.14, z), { matrix: M, tint: dado }); B.add('stone', box(cw + 0.12, 0.08, 0.72, cx, 0.86, z), { matrix: M, tint: PALE, grime: 0 });
      wares(B, rnd, M, cx - cw / 2, cx + cw / 2, 0.94, z); for (let i = 0; i < 3; i++) if (rnd() < 0.7) small.amphora(B, M, cx + side * (cw / 2 + 0.3), z - 0.1 + i * 0.34, 0.95);
      awning(B, M, u, d / 2 + 0.12, W + 0.7, 2.85, 2.32, 1.75, [mixed(DYES, rnd()), rnd() < 0.7 ? [0.92, 0.86, 0.72] : mixed(DYES, rnd())]);
    }
  }
  const sill = G(door, d / 2 + 0.4) + 0.2; open.push(['f', door, 0.95]); on('f', 'timber', door, sill, 1.05, 2.05, 0.07, [0.46 + rnd() * 0.2, 0.36, 0.27]); on('f', 'timber', door, sill, 0.03, 2.05, 0.085, DARK);
  if (!plain) for (const s of [-1, 1]) on('f', 'stone', door + s * 0.62, sill - 0.3, 0.18, 2.4, 0.13, PALE); on('f', 'stone', door, sill + 2.06, 1.62, 0.2, 0.17, PALE); B.add('stone', box(1.5, 0.5, 0.55, door, sill - 0.5, d / 2 + 0.24), { matrix: m, tint: [0.9, 0.88, 0.83], grime: 0 });
  for (let s = 0; s < lot.storeys; s++) {
    const y = s * 2.95 + (s ? 1.0 : 1.55); for (const f of 'fbrl') { const L = f === 'f' || f === 'b' ? w : d, n = Math.floor(L / (s ? 2.3 : 3)); for (let i = 0; i < n; i++) if (rnd() < (s ? 0.86 : f === 'f' ? 0.8 : 0.5)) window(f, ((i + 0.5) / n - 0.5) * (L - 0.8), y, s ? 0.7 : 0.56, s ? 1.05 : 0.72); }
    if (s && !plain) B.add('stone', box(w + 0.1, 0.13, d + 0.1, 0, 2.98, 0), { matrix: m, tint: PALE, grime: 0 });
  }
  if (lot.storeys > 1 && !plain && rnd() < 0.45) { // a balcony over the street
    const W = w * (0.45 + rnd() * 0.3), x = (rnd() - 0.5) * (w - W - 0.4), z = d / 2, y = 3.1, D = 1.05; B.add('timber', box(W, 0.1, D, x, y, z + D / 2), { matrix: m, tint: WOOD, grime: 0 });
    for (let i = 0; i <= Math.round(W / 1.1); i++) { const px = x - W / 2 + 0.06 + (i * (W - 0.12)) / Math.round(W / 1.1); B.add('timber', box(0.08, 1.0, 0.08, px, y + 0.1, z + D - 0.06), { matrix: m, tint: WOOD, grime: 0 }); B.add('timber', pole([px, y - 0.75, z], [px, y, z + D * 0.8], 0.045), { matrix: m, mapping: 'round', tint: WOOD, grime: 0 }); }
    for (const h of [0.5, 1.05]) { B.add('timber', box(W, 0.06, 0.07, x, y + h, z + D - 0.06), { matrix: m, tint: WOOD, grime: 0 }); for (const s of [-1, 1]) B.add('timber', box(0.06, 0.06, D, x + s * (W / 2 - 0.03), y + h, z + D / 2), { matrix: m, tint: WOOD, grime: 0 }); }
    if (rnd() < 0.6) B.add('cloth', box(0.9, 0.8, 0.02, x + (rnd() - 0.5) * (W - 1.2), y + 0.3, z + D), { matrix: m, tint: mixed(DYES, rnd()), grime: 0 });
  }
  if (lot.flat) { // a flat roof with a parapet, the ends of its beams showing
    for (const [W, D, x, z] of [[w + 0.06, 0.26, 0, d / 2 - 0.1], [w + 0.06, 0.26, 0, -d / 2 + 0.1], [0.26, d, w / 2 - 0.1, 0], [0.26, d, -w / 2 + 0.1, 0]]) B.add('plaster', box(W, 0.62, D, x, H - 0.02, z), { matrix: m, tint: tone, grime: 0 });
    B.add('stone', box(w + 0.16, 0.09, 0.36, 0, H + 0.6, d / 2 - 0.1), { matrix: m, tint: PALE, grime: 0 }); B.add('earth', box(w - 0.4, 0.05, d - 0.4, 0, H, 0), { matrix: m, tint: [1.1, 1, 0.85], grime: 0 });
    for (let x = -w / 2 + 0.5; !plain && x < w / 2 - 0.3; x += 0.85) B.add('timber', new THREE.CylinderGeometry(0.075, 0.075, 0.36, 6).rotateX(Math.PI / 2).translate(x, H - 0.28, d / 2 + 0.14), { matrix: m, mapping: 'round', tint: WOOD, grime: 0 });
    if (rnd() < 0.4 && !plain) { for (const [x, z] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) B.add('timber', rod(0.045, 0.05, 2.1, 5, x, H, z), { matrix: m, mapping: 'round', tint: WOOD, grime: 0 }); awning(B, m, 0, -1.05, 2.8, H + 2.1, H + 2.0, 2.1, [[0.92, 0.84, 0.68], mixed(DYES, rnd())]); }
  } else {
    const rise = d * 0.21, over = 0.5, rt = 0.86 + rnd() * 0.3, clay = [rt, rt * (0.92 + rnd() * 0.12), rt * 0.95], [roof, ends] = gable(w, d, rise, over), low = H - rise * (over / (d / 2)), slope = Math.atan2(rise, d / 2), run = Math.hypot(d / 2 + over, rise * (1 + over / (d / 2)));
    B.add('tile', roof.translate(0, H + 0.05, 0), { matrix: m, mapping: 'roof', tint: clay, grime: 0 }); B.add('plaster', ends.translate(0, H, 0), { matrix: m, tint: tone.map((c) => c * 0.96), grime: 0 });
    if (!plain) {
      const deep = clay.map((c) => c * 0.82);
      B.add('tile', new THREE.CylinderGeometry(0.15, 0.15, w + 2 * over + 0.05, 7).rotateZ(Math.PI / 2).translate(0, H + rise + 0.05, 0), { matrix: m, mapping: 'round', su: 1, sv: w, tint: deep, grime: 0 });
      for (const s of [-1, 1]) {
        B.add('tile', box(w + 2 * over, 0.1, 0.09, 0, low - 0.05, s * (d / 2 + over)), { matrix: m, tint: deep, grime: 0 });
        for (const e of [-1, 1]) B.add('tile', new THREE.BoxGeometry(0.16, 0.12, run).rotateX(s * slope).translate(e * (w / 2 + over - 0.02), (low + H + rise) / 2 + 0.04, s * (d / 2 + over) / 2), { matrix: m, tint: deep, grime: 0 });
        for (let x = -w / 2 + 0.3; x < w / 2; x += 0.72) B.add('timber', new THREE.BoxGeometry(0.09, 0.12, over + 0.12).rotateX(s * slope).translate(x, low + 0.02, s * (d / 2 + over / 2)), { matrix: m, tint: [0.42, 0.33, 0.25], grime: 0 });
      }
    }
  }
  if (plain) return;
  // plaster that has come away from the stone behind it
  for (let i = 0; i < 3; i++) if (rnd() < 0.55) {
    const f = mixed(['f', 'b', 'r', 'l'], rnd()), L = f === 'f' || f === 'b' ? w : d, u = (rnd() - 0.5) * (L - 1.6), y = 1.3 + rnd() * (H - 2.3), r = 0.3 + rnd() * 0.45; if (!free(f, u, r + 0.2)) continue;
    const s = new THREE.Shape(), n = 11; for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, q = r * (0.6 + rnd() * 0.6); s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q * 1.3, Math.sin(a) * q); }
    const g = new THREE.ShapeGeometry(s); g.rotateY({ f: 0, b: Math.PI, r: Math.PI / 2, l: -Math.PI / 2 }[f]).translate(...{ f: [u, y, d / 2 + 0.008], b: [u, y, -d / 2 - 0.008], r: [w / 2 + 0.008, y, u], l: [-w / 2 - 0.008, y, u] }[f]);
    B.add('stone', g, { matrix: m, tint: [0.72, 0.64, 0.55], grime: 0 });
  }
  clutter(B, rnd, m, -w / 2, w / 2, d / 2, [door, 1.05], lot.shop ? 1 : 2, G);
}

/** The one great building: a temple on a stepped podium, fluted columns under a painted gable, its porch at local +x. */
export function cityTemple(B, rnd, m, culture) {
  const pale = [1.1, 1.08, 1.03], trim = culture === 'roman' ? [0.52, 0.14, 0.1] : [0.2, 0.32, 0.5];
  B.add('stone', box(17, 1.3, 9.5), { matrix: m, tint: [1.08, 1.06, 1.0] }); B.add('stone', box(17.3, 0.2, 9.8, 0, 1.12, 0), { matrix: m, tint: PALE, grime: 0 }); B.add('stone', box(17.4, 0.25, 9.9), { matrix: m, tint: [0.9, 0.88, 0.84] });
  for (let i = 0; i < 6; i++) B.add('stone', box(0.42, 1.3 - (i + 1) * 0.2, 6.2, 8.5 + 0.2 + i * 0.4, 0, 0), { matrix: m, tint: [1.02, 1.0, 0.95], grime: 0.4 });
  B.add('plaster', walls(11, 5.4, 7.2).translate(-2.4, 1.3, 0), { matrix: m, tint: pale, eaves: 6.7, grime: 0.4 }); B.add('plaster', box(11.06, 1.2, 7.26, -2.4, 1.3, 0), { matrix: m, tint: trim, grime: 0 });
  B.add('timber', box(0.1, 3.7, 2.0, 3.12, 1.3, 0), { matrix: m, tint: [0.5, 0.36, 0.2], grime: 0 }); B.add('timber', box(0.12, 3.7, 0.05, 3.13, 1.3, 0), { matrix: m, tint: DARK, grime: 0 }); for (const k of [-1, 1]) B.add('stone', box(0.22, 4.0, 0.3, 3.16, 1.3, k * 1.15), { matrix: m, tint: PALE, grime: 0 }); B.add('stone', box(0.3, 0.32, 2.9, 3.18, 5.2, 0), { matrix: m, tint: PALE, grime: 0 });
  // columns: a base, a shaft that swells a little and is fluted, and a capital
  const flutes = 14, column = (x, z) => {
    B.add('stone', box(1.02, 0.16, 1.02, x, 1.3, z), { matrix: m, tint: PALE, grime: 0 }); B.add('plaster', new THREE.TorusGeometry(0.43, 0.09, 6, 14).rotateX(Math.PI / 2).translate(x, 1.54, z), { matrix: m, mapping: 'round', tint: pale, grime: 0 });
    const g = new THREE.CylinderGeometry(1, 1, 4.55, flutes * 2, 4, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), t = P.getY(i) / 4.55 + 0.5, r = (0.43 - 0.075 * t + 0.02 * Math.sin(t * Math.PI)) * (Math.round((a / 6.2832) * flutes * 2 + flutes * 4) % 2 ? 0.93 : 1.0); P.setXYZ(i, Math.cos(a) * r, P.getY(i), Math.sin(a) * r); } g.computeVertexNormals();
    B.add('plaster', g.translate(x, 1.6 + 2.275, z), { matrix: m, mapping: 'round', su: 2.5, sv: 4.5, tint: pale, grime: 0.3 });
    B.add('plaster', lathe([[0.36, 0], [0.38, 0.08], [0.42, 0.14], [0.5, 0.3], [0.44, 0.34]], 14).translate(x, 6.13, z), { matrix: m, mapping: 'round', tint: pale, grime: 0 }); B.add('stone', box(1.0, 0.16, 1.0, x, 6.46, z), { matrix: m, tint: PALE, grime: 0 });
  };
  for (let i = 0; i < 4; i++) for (const x of [7.4, 4.6]) { if (x < 7 && i > 0 && i < 3) continue; column(x, -3.6 + i * 2.4); }
  B.add('plaster', box(16.4, 0.55, 8.6, 0, 6.62, 0), { matrix: m, tint: pale, grime: 0 }); B.add('plaster', box(16.45, 0.42, 8.65, 0, 7.17, 0), { matrix: m, tint: trim, grime: 0 }); B.add('stone', box(16.9, 0.16, 9.1, 0, 7.59, 0), { matrix: m, tint: PALE, grime: 0 });
  for (let i = 0; i < 9; i++) B.add('plaster', box(0.08, 0.4, 0.42, 8.23, 7.18, -3.9 + i * 0.975), { matrix: m, tint: pale, grime: 0 });
  const [roof, ends] = gable(16.4, 8.6, 2.0, 0.35); B.add('tile', roof.translate(0, 7.8, 0), { matrix: m, mapping: 'roof', grime: 0, tint: [1.02, 1, 0.98] }); B.add('plaster', ends.translate(0, 7.75, 0), { matrix: m, tint: trim, grime: 0 });
  const slope = Math.atan2(2, 4.3); for (const s of [-1, 1]) for (const e of [-1, 1]) B.add('stone', new THREE.BoxGeometry(0.42, 0.24, 5.1).rotateX(s * slope).translate(e * 8.35, 8.72, s * 2.3), { matrix: m, tint: PALE, grime: 0 });
  B.add('plaster', new THREE.CylinderGeometry(0.75, 0.75, 0.1, 18).rotateZ(Math.PI / 2).translate(8.24, 8.55, 0), { matrix: m, mapping: 'round', tint: [0.86, 0.62, 0.24], grime: 0 });
  for (const [x, z, y] of [[8.4, 0, 9.95], [8.4, 4.6, 7.8], [8.4, -4.6, 7.8]]) B.add('plaster', lathe([[0.22, 0], [0.1, 0.1], [0.2, 0.3], [0.13, 0.55], [0, 0.72]], 7).translate(x, y, z), { matrix: m, mapping: 'round', tint: [0.86, 0.62, 0.24], grime: 0 });
  // the altar before the steps
  B.add('stone', box(1.0, 1.0, 1.5, 12.4, 0, 0), { matrix: m, tint: PALE }); B.add('stone', box(1.25, 0.16, 1.75, 12.4, 1.0, 0), { matrix: m, tint: PALE, grime: 0 });
}
export function fountain(B, rnd, m) {
  const n = 8; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; B.add('stone', box(1.42, 0.72, 0.24, 0, 0, 1.6).rotateY(a), { matrix: m, tint: [0.98, 0.95, 0.9] }); B.add('stone', box(1.52, 0.1, 0.4, 0, 0.72, 1.6).rotateY(a), { matrix: m, tint: PALE, grime: 0 }); }
  B.add('water', new THREE.CylinderGeometry(1.55, 1.55, 0.02, 16).translate(0, 0.56, 0), { matrix: m, mapping: 'round', grime: 0 });
  B.add('stone', rod(0.3, 0.38, 1.5, 10), { matrix: m, mapping: 'round', su: 2, sv: 1.5, tint: PALE }); B.add('stone', lathe([[0.12, 0], [0.5, 0.12], [0.72, 0.3], [0.64, 0.3], [0, 0.22]], 14).translate(0, 1.45, 0), { matrix: m, mapping: 'round', su: 2, sv: 0.6, tint: PALE, grime: 0 });
  B.add('plaster', lathe([[0.12, 0], [0.16, 0.12], [0.08, 0.3], [0.14, 0.46], [0, 0.6]], 9).translate(0, 1.7, 0), { matrix: m, mapping: 'round', tint: [0.7, 0.55, 0.32], grime: 0 });
}
export function stall(B, rnd, m, lot) {
  const w = lot.hw * 2; B.add('timber', box(w - 0.2, 0.07, 0.9, 0, 0.86, 0), { matrix: m, tint: [0.85, 0.72, 0.56], grime: 0 }); B.add('cloth', box(w - 0.26, 0.5, 0.02, 0, 0.36, 0.44), { matrix: m, tint: mixed(DYES, (lot.look * 3.3) % 1), grime: 0.5 });
  for (const x of [-1, 1]) for (const z of [-0.36, 0.36]) B.add('timber', box(0.07, 0.86, 0.07, x * (w / 2 - 0.2), 0, z), { matrix: m, tint: WOOD });
  wares(B, rnd, m, -w / 2 + 0.1, w / 2 - 0.1, 0.93, -0.12); wares(B, rnd, m, -w / 2 + 0.3, w / 2 - 0.2, 0.93, 0.22);
  for (const x of [-1, 1]) B.add('timber', rod(0.04, 0.045, 2.35, 5, x * (w / 2), 0, -0.6), { matrix: m, mapping: 'round', tint: WOOD, grime: 0.3 });
  awning(B, m, 0, -0.6, w + 0.1, 2.35, 2.0, 1.7, [mixed(DYES, lot.look), [0.92, 0.85, 0.7]]);
  small.sack(B, m, w / 2 + 0.4, -0.3, 0.3); small.basket(B, m, -w / 2 - 0.35, 0.1, 0, [0.72, 0.5, 0.2]); if (rnd() < 0.6) small.barrel(B, m, w / 2 + 0.45, 0.45);
}

// ---------- the houses of a tribe ----------
const POST = [0.72, 0.6, 0.48];
/** Thatch over a round wall: cut thick at the eaves, a little hollow in its slope, tied off in a tuft. */
const cone = (B, m, r, low, rise, tint) => {
  const at = (k) => [r * (1 - k) + 0.1 * k, low + rise * (k + 0.07 * Math.sin(k * Math.PI) * -1)], p = [0, 0.16, 0.34, 0.54, 0.74, 0.9, 1].map(at);
  B.add('thatch', lathe([[r - 0.42, low + 0.02], [r - 0.06, low - 0.26], ...p], 20), { matrix: m, mapping: 'round', su: r * 6.28, sv: Math.hypot(rise, r) * 1.1, tint, grime: 0, under: low });
  B.add('thatch', lathe([[0.34, 0], [0.4, 0.16], [0.18, 0.5], [0.06, 0.95], [0, 1.0]], 9).translate(0, low + rise - 0.32, 0), { matrix: m, mapping: 'round', su: 2, sv: 1.2, tint: tint.map((c) => c * 0.8), grime: 0 });
  for (const k of [0.3, 0.62]) { const [q, y] = at(k); B.add('timber', new THREE.TorusGeometry(q + 0.03, 0.028, 4, 20).rotateX(Math.PI / 2).translate(0, y + 0.02, 0), { matrix: m, mapping: 'round', tint: [0.6, 0.5, 0.36], grime: 0 }); }
};
export function roundHouse(B, rnd, m, lot, plain = false, G = FLAT) {
  const r = lot.r, wall = 1.7, v = 0.84 + rnd() * 0.34, thatch = [v, v * 0.96, v * 0.86], lime = lot.look < 0.5 ? [1.5, 1.42, 1.24] : [1.12, 1.0, 0.82], n = Math.round(r * 3.4), gap = 0.62 / r;
  B.add('wattle', new THREE.CylinderGeometry(r, r + 0.05, wall, 20, 3, true, gap, 6.2832 - gap * 2).translate(0, wall / 2, 0), { matrix: m, mapping: 'round', su: r * 6.28, sv: wall, tint: lime, eaves: wall + 0.1 });
  B.add('earth', new THREE.CylinderGeometry(r + 0.12, r + 0.5, 0.6, 18, 1, true).translate(0, -0.2, 0), { matrix: m, mapping: 'round', su: r * 6, sv: 0.6, tint: [0.62, 0.52, 0.4], grime: 0 });
  for (let i = 0; i <= n && !plain; i++) { const a = gap + (i / n) * (6.2832 - gap * 2); B.add('timber', rod(0.075, 0.09, wall + 0.05, 5, Math.sin(a) * (r + 0.04), 0, Math.cos(a) * (r + 0.04)), { matrix: m, mapping: 'round', su: 0.4, sv: 1.7, tint: POST }); }
  if (lot.look > 0.3 && lot.look < 0.72) for (let i = 0; i < 26; i++) { const a = gap + 0.1 + (i / 26) * (6.2832 - gap * 2 - 0.2); B.add('plaster', new THREE.BoxGeometry(0.34, 0.34, 0.03).rotateZ(Math.PI / 4).translate(0, 0.72, r + 0.035).rotateY(a), { matrix: m, tint: i % 2 ? [0.5, 0.16, 0.1] : [0.2, 0.16, 0.13], grime: 0 }); } // painted
  cone(B, m, r + 0.78, wall - 0.12, 2.6 + r * 0.62, thatch);
  // the way in: a porch of two posts with its own bit of thatch, a hide or a hurdle for a door, and the dark inside
  B.add('timber', box(1.2, 1.72, 0.1, 0, 0, r - 0.2), { matrix: m, tint: lamp(B, [0.035, 0.03, 0.027], lot.look * 77 + r, 0.5, true), grime: 0 });
  for (const s of [-1, 1]) { B.add('timber', rod(0.1, 0.12, 1.95, 6, s * 0.66, 0, r + 0.62), { matrix: m, mapping: 'round', su: 0.6, sv: 2, tint: POST }); B.add('timber', rod(0.09, 0.1, 1.8, 6, s * 0.64, 0, r), { matrix: m, mapping: 'round', su: 0.6, sv: 2, tint: POST }); }
  B.add('timber', box(1.7, 0.16, 0.18, 0, 1.9, r + 0.62), { matrix: m, tint: POST, grime: 0 });
  const [hood] = gable(1.5, 1.8, 0.55, 0.12); B.add('thatch', hood.rotateY(Math.PI / 2).translate(0, 2.02, r + 0.25), { matrix: m, mapping: 'roof', tint: thatch.map((c) => c * 0.94), grime: 0 });
  if (rnd() < 0.55) B.add('wattle', box(1.05, 1.6, 0.06).rotateY(-0.5).translate(1.18, 0.02, r + 0.42), { matrix: m, tint: [0.9, 0.72, 0.5] }); else B.add('hide', box(0.62, 1.55, 0.04, -0.3, 0.12, r + 0.05), { matrix: m, tint: [1.1, 1, 0.9], grime: 0 });
  for (let i = 0; i < 3 && !plain; i++) { const a = 0.7 + rnd() * 4.9, q = new THREE.Matrix4().makeRotationY(a).setPosition(0, G(Math.sin(a) * (r + 0.5), Math.cos(a) * (r + 0.5)), 0).premultiply(m), k = rnd(); if (k < 0.4) small.logs(B, rnd, q, 0, r + 0.5, 0, 5); else if (k < 0.6) small.barrel(B, q, 0, r + 0.42); else if (k < 0.8) { small.basket(B, q, 0, r + 0.4); small.basket(B, q, 0.55, r + 0.42, 0, [0.7, 0.55, 0.25]); } else for (let j = 0; j < 3; j++) small.amphora(B, q, j * 0.4, r + 0.35, 0.7); }
}
export function longHouse(B, rnd, m, lot, plain = false, G = FLAT) {
  const hall = lot.kind === 'hall';
  const w = lot.hw * 2, d = lot.hd * 2, wall = hall ? 2.5 : 1.75, rise = d * (hall ? 0.62 : 0.6), over = hall ? 0.95 : 0.65, v = 0.84 + rnd() * 0.3, thatch = [v, v * 0.96, v * 0.86], lime = hall ? [0.98, 0.84, 0.66] : lot.look < 0.5 ? [1.45, 1.36, 1.18] : [1.08, 0.96, 0.78], frame = hall ? [0.62, 0.44, 0.32] : POST;
  B.add(hall ? 'timber' : 'wattle', walls(w, wall, d), { matrix: m, tint: lime, eaves: wall + 0.1 });
  B.add('stone', box(w + 0.24, 0.8, d + 0.24, 0, -0.74, 0), { matrix: m, tint: [0.66, 0.62, 0.55], grime: 0 });
  const n = Math.round(w / 1.6), k = Math.max(2, Math.round(d / 1.6)), t = hall ? 0.26 : 0.17;
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) B.add('timber', box(t, wall + 0.04, t, (i / n - 0.5) * w, 0, s * (d / 2)), { matrix: m, tint: frame }); for (let i = 1; i < k; i++) for (const s of [-1, 1]) B.add('timber', box(t, wall, t, s * w / 2, 0, (i / k - 0.5) * d), { matrix: m, tint: frame });
  for (const s of [-1, 1]) for (const y of [0.05, wall - 0.12]) B.add('timber', box(w + 0.2, 0.16, 0.14, 0, y, s * (d / 2 + 0.05)), { matrix: m, tint: frame, grime: 0.3 });
  const [roof, ends] = gable(w, d, rise, over), low = wall - rise * (over / (d / 2)), slope = Math.atan2(rise, d / 2), run = Math.hypot(d / 2 + over, rise * (1 + over / (d / 2)));
  const outer = roof.clone().translate(0, wall + 0.24, 0); B.add('thatch', roof.translate(0, wall, 0), { matrix: m, mapping: 'roof', tint: thatch.map((c) => c * 0.4), grime: 0 }); B.add('thatch', outer, { matrix: m, mapping: 'roof', tint: thatch, grime: 0 });
  B.add('timber', ends.translate(0, wall, 0), { matrix: m, tint: frame.map((c) => c * 0.9), grime: 0 });
  for (const s of [-1, 1]) {
    B.add('thatch', box(w + 2 * over, 0.27, 0.06, 0, low - 0.01, s * (d / 2 + over)), { matrix: m, tint: thatch.map((c) => c * 0.72), grime: 0 });
    for (const e of [-1, 1]) { // the ends of the thatch, and before them the crossed boards of the gable
      B.add('thatch', new THREE.BoxGeometry(0.08, 0.27, run).rotateX(s * slope).translate(e * (w / 2 + over), (low + wall + rise) / 2 + 0.13, s * (d / 2 + over) / 2), { matrix: m, tint: thatch.map((c) => c * 0.72), grime: 0 });
      const y0 = low - 0.05, y1 = wall + rise + 0.24, z0 = s * (d / 2 + over), up = hall ? 0.34 : 0.2; B.add('timber', pole([e * (w / 2 + over + 0.07), y0, z0], [e * (w / 2 + over + 0.07), y1 + (y1 - y0) * up * 0.6, -z0 * up * 0.6], hall ? 0.1 : 0.065, 5), { matrix: m, mapping: 'round', su: 0.5, sv: run, tint: frame, grime: 0 });
    }
    for (const q of [0.35, 0.7]) B.add('timber', box(w + 2 * over + 0.1, 0.06, 0.06, 0, low + 0.28 + (wall + rise - low) * q, s * (d / 2 + over) * (1 - q)), { matrix: m, tint: [0.6, 0.5, 0.36], grime: 0 });
  }
  B.add('thatch', new THREE.CylinderGeometry(0.24, 0.24, w + 2 * over + 0.05, 7).rotateZ(Math.PI / 2).translate(0, wall + rise + 0.2, 0), { matrix: m, mapping: 'round', su: 1.6, sv: w, tint: thatch.map((c) => c * 0.82), grime: 0 });
  // the door
  const x = hall ? 0 : (rnd() - 0.5) * w * 0.4, W = hall ? 1.9 : 1.1, h = hall ? 2.1 : 1.55, z = d / 2; B.add('timber', box(W, h, 0.1, x, 0, z + 0.05), { matrix: m, tint: [0.035, 0.03, 0.027], grime: 0 });
  for (const s of [-1, 1]) B.add('timber', box(0.2, h + 0.1, 0.24, x + s * (W / 2 + 0.08), 0, z + 0.1), { matrix: m, tint: frame }); B.add('timber', box(W + 0.7, 0.2, 0.28, x, h + 0.02, z + 0.1), { matrix: m, tint: frame, grime: 0 });
  if (hall) {
    for (const s of [-1, 1]) { B.add('timber', box(0.9, h - 0.05, 0.09).rotateY(s * 0.5).translate(x + s * (W / 2 + 0.55), 0.02, z + 0.42), { matrix: m, tint: [0.62, 0.36, 0.24] }); B.add('timber', rod(0.16, 0.2, 4.1, 7, s * 2.6, 0, z + 1.6), { matrix: m, mapping: 'round', su: 1, sv: 4, tint: [0.66, 0.4, 0.28] }); }
    // shields hung along the front, and the skulls of beasts over the door
    for (let i = 0; i < 8; i++) { const sx = (i < 4 ? -1 : 1) * (2.6 + (i % 4) * 1.35); if (Math.abs(sx) < w / 2 - 0.5) { B.add('timber', new THREE.CylinderGeometry(0.46, 0.46, 0.05, 14).scale(0.72, 1, 1).rotateX(Math.PI / 2).translate(sx, 1.45, z + 0.2), { matrix: m, mapping: 'round', tint: mixed([[0.7, 0.2, 0.12], [0.24, 0.4, 0.34], [0.8, 0.6, 0.24], [0.2, 0.26, 0.4]], rnd()), grime: 0 }); B.add('plaster', new THREE.SphereGeometry(0.1, 7, 5).translate(sx, 1.45, z + 0.25), { matrix: m, mapping: 'round', tint: [0.42, 0.4, 0.38], grime: 0 }); } }
    B.add('plaster', new THREE.SphereGeometry(0.17, 8, 6).scale(0.8, 1.25, 0.8).translate(x, h + 0.55, z + 0.24), { matrix: m, mapping: 'round', tint: [1, 0.95, 0.82], grime: 0 }); for (const s of [-1, 1]) B.add('plaster', pole([x + s * 0.1, h + 0.7, z + 0.24], [x + s * 0.5, h + 1.02, z + 0.3], 0.035), { matrix: m, mapping: 'round', tint: [0.8, 0.74, 0.6], grime: 0 });
  }
  if (!plain) clutter(B, rnd, m, -w / 2, w / 2, d / 2 + 0.1, [x, 1.2 + (hall ? 0.8 : 0)], hall ? 3 : 2, G);
}
export function granary(B, rnd, m, lot) {
  const s = lot.hw, floor = 1.05, v = 0.9 + rnd() * 0.25; for (const x of [-1, 1]) for (const z of [-1, 1]) { B.add('timber', rod(0.11, 0.13, floor, 6, x * (s - 0.2), 0, z * (s - 0.2)), { matrix: m, mapping: 'round', su: 0.6, sv: 1, tint: POST }); B.add('stone', new THREE.CylinderGeometry(0.3, 0.3, 0.08, 8).translate(x * (s - 0.2), floor - 0.06, z * (s - 0.2)), { matrix: m, mapping: 'round', grime: 0 }); }
  B.add('timber', box(s * 2, 0.14, s * 2, 0, floor, 0), { matrix: m, tint: POST, grime: 0 }); B.add('wattle', box(s * 1.8, 1.35, s * 1.8, 0, floor + 0.14, 0), { matrix: m, tint: [1.1, 0.96, 0.76], grime: 0 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) B.add('timber', box(0.13, 1.4, 0.13, x * s * 0.9, floor + 0.12, z * s * 0.9), { matrix: m, tint: POST, grime: 0 });
  const [roof, ends] = gable(s * 1.9, s * 1.9, 1.3, 0.45); B.add('thatch', roof.translate(0, floor + 1.55, 0), { matrix: m, mapping: 'roof', tint: [v, v * 0.96, v * 0.86], grime: 0 }); B.add('timber', ends.translate(0, floor + 1.48, 0), { matrix: m, tint: POST, grime: 0 });
  B.add('timber', box(0.7, 0.9, 0.06, 0, floor + 0.3, s * 0.92), { matrix: m, tint: [0.4, 0.3, 0.22], grime: 0 }); for (const x of [-0.24, 0.24]) B.add('timber', pole([x, 0, s + 0.75], [x, floor + 0.2, s], 0.04), { matrix: m, mapping: 'round', tint: POST, grime: 0 }); for (let i = 1; i < 4; i++) B.add('timber', box(0.5, 0.05, 0.05, 0, i * 0.28, s + 0.75 - i * 0.2), { matrix: m, tint: POST, grime: 0 });
}
export function stack(B, rnd, m, lot) {
  const h = lot.h, r = lot.r; B.add('thatch', lathe([[r * 0.82, 0], [r, 0.7], [r * 1.02, h * 0.42], [r * 0.72, h * 0.68], [r * 0.3, h * 0.92], [0, h]], 13), { matrix: m, mapping: 'round', su: r * 6, sv: h * 1.3, tint: [1.2, 1.1, 0.82] }); B.add('timber', rod(0.04, 0.05, 0.6, 5, 0, h - 0.15, 0), { matrix: m, mapping: 'round', tint: POST, grime: 0 });
}
/** Hurdles: woven panels between stakes. */
export function hurdle(B, rnd, m, x0, z0, x1, z1, h = 1.05) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5)), a = -Math.atan2(z1 - z0, x1 - x0); for (let i = 0; i <= n; i++) B.add('timber', rod(0.035, 0.05, h + 0.14 + rnd() * 0.12, 5, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n), { matrix: m, mapping: 'round', tint: POST });
  B.add('wattle', new THREE.BoxGeometry(L, h - 0.12, 0.05).rotateY(a).translate((x0 + x1) / 2, h / 2 + 0.04, (z0 + z1) / 2), { matrix: m, tint: [0.82, 0.66, 0.46] });
}
export function pen(B, rnd, m, lot) {
  const { hw, hd } = lot; hurdle(B, rnd, m, -hw, -hd, hw, -hd); hurdle(B, rnd, m, hw, -hd, hw, hd); hurdle(B, rnd, m, -hw, -hd, -hw, hd); hurdle(B, rnd, m, -hw, hd, hw * 0.2, hd); hurdle(B, rnd, m, hw * 0.2, hd, hw, hd + 0.5);
  B.add('timber', box(1.5, 0.35, 0.45, 0, 0, -hd + 0.5), { matrix: m, tint: WOOD }); B.add('thatch', new THREE.SphereGeometry(0.6, 9, 5).scale(1.2, 0.5, 0.9).translate(-hw * 0.4, 0.1, hd * 0.2), { matrix: m, mapping: 'round', su: 3, sv: 1.5, tint: [1.2, 1.1, 0.8], grime: 0 });
}

// ---------- what stands ready behind a wall ----------
export function stones(B, rnd, m) { for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.8, y = Math.max(0, (0.78 - r) * 0.55) * rnd(), s = 0.13 + rnd() * 0.09; B.add('stone', new THREE.DodecahedronGeometry(s).scale(1, 0.8, 1.1).rotateY(rnd() * 6).translate(Math.cos(a) * r, y + s * 0.7, Math.sin(a) * r), { matrix: m, tint: [0.86 + rnd() * 0.2, 0.84 + rnd() * 0.16, 0.8 + rnd() * 0.14], grime: 0 }); } small.basket(B, m, 1.15, 0.2, 0, [0.7, 0.68, 0.64]); }
export function javelins(B, rnd, m) {
  for (const x of [-0.6, 0.6]) for (const s of [-1, 1]) B.add('timber', pole([x, 0, s * 0.34], [x, 1.15, -s * 0.06], 0.035), { matrix: m, mapping: 'round', tint: WOOD, grime: 0 }); B.add('timber', box(1.5, 0.07, 0.07, 0, 1.0, 0), { matrix: m, tint: WOOD, grime: 0 });
  for (let i = 0; i < 13; i++) { const x = -0.62 + i * 0.103, s = i % 2 ? 1 : -1, k = rnd() * 0.05; B.add('timber', pole([x, 0.02, s * 0.42], [x + k, 1.72, -s * 0.2], 0.014, 4), { matrix: m, mapping: 'round', tint: [0.95, 0.8, 0.6], grime: 0 }); B.add('stone', new THREE.ConeGeometry(0.022, 0.2, 4).translate(x + k, 1.8, -s * 0.22), { matrix: m, mapping: 'round', tint: [0.4, 0.4, 0.42], grime: 0 }); }
}
export function brazier(B, rnd, m) { for (let i = 0; i < 3; i++) { const a = i * 2.094; B.add('timber', pole([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [Math.cos(a) * 0.2, 0.8, Math.sin(a) * 0.2], 0.022), { matrix: m, mapping: 'round', tint: [0.12, 0.1, 0.09], grime: 0 }); } B.add('timber', lathe([[0.12, 0.62], [0.3, 0.74], [0.38, 0.96], [0.34, 0.96], [0.1, 0.72]], 10), { matrix: m, mapping: 'round', tint: [0.13, 0.11, 0.1], grime: 0 }); B.add('earth', new THREE.CylinderGeometry(0.33, 0.3, 0.06, 9).translate(0, 0.9, 0), { matrix: m, mapping: 'round', tint: [0.1, 0.07, 0.05], grime: 0 }); }
