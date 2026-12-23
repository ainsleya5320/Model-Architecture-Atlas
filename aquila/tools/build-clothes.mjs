// Makes src/assets/clothes.bin: tunic, toga, stola and veil, hung on a body by drape.mjs and left to fall. Read by src/career/cast.js.
//   for n in tunic robe toga stola palla veil; do node tools/build-clothes.mjs one $n & done; wait; node tools/build-clothes.mjs join
//   OUT=file.json node tools/build-clothes.mjs try toga   writes one for looking at
import { gzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { shape, baseMesh } from './makehuman.mjs';
import { layBody, BONES } from './lay-body.mjs';
import { mannequin, Field, Cloth } from './drape.mjs';

const DIR = 'assets-src/clothes/', ME = 'macrodetails/', body = (s) => shape({ [`${ME}caucasian-${s}-young`]: 1, [`${ME}universal-${s}-young-averagemuscle-averageweight`]: s === 'male' ? 0.5 : 1, ...(s === 'male' ? { [`${ME}universal-male-young-maxmuscle-averageweight`]: 0.5 } : {}) });
const F = baseMesh().faceVerts, TRI = []; for (let f = 0; f < F.length; f += 4) { const v = [F[f], F[f + 1], F[f + 2], F[f + 3]]; if (v.some((i) => i >= 13380)) continue; TRI.push(v[0], v[1], v[2]); if (v[3] !== v[2] && v[3] !== v[0]) TRI.push(v[0], v[2], v[3]); }
const men = await layBody(body('male'), { fist: false, fit: true }), women = await layBody(body('female'), { fist: false, fit: true }), who = { man: await mannequin(men, BONES), woman: await mannequin(women, BONES) }, laid = { man: men, woman: women };

// ---------- how they stand while they are dressed ----------
const mixd = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);
/** arms down by the sides, a little away from him; t from 0 (straight out) to 1 */
const easy = (t) => ({ aim }) => { for (const [s, k] of [['l', 1], ['r', -1]]) { const a = Math.sin(t * 1.2), d = [k * Math.cos(t * 1.2), -a, 0.02 * t]; aim('upperarm_' + s, 'lowerarm_' + s, d); aim('lowerarm_' + s, 'hand_' + s, mixd(d, [k * 0.2, -0.95, 0.3], t)); } };
/** the left forearm carried level in front of him, to hold the toga's folds */
const carry = (t) => (o) => { easy(t)(o); const d = [Math.cos(t * 1.25), -Math.sin(t * 1.25), 0.05]; o.aim('upperarm_l', 'lowerarm_l', d); o.aim('lowerarm_l', 'hand_l', mixd(d, [0.02, 0.06, 1], t)); };

const nor = (x, y, z, F0) => { const e = 0.012, g = [F0.at(x + e, y, z) - F0.at(x - e, y, z), F0.at(x, y + e, z) - F0.at(x, y - e, z), F0.at(x, y, z + e) - F0.at(x, y, z - e)], l = Math.hypot(...g) || 1; return g.map((v) => v / l); };
/** Pulls whatever is near a height in against the body, like a girdle. */
const girdle = (y, half, tight, from = 0, bow = null) => (x, f, F0) => {
  const k = Math.min(1, Math.max(0, (f - from) / 30)); if (!k) return;
  for (let o = 0; o < x.length; o += 3) { const h = Math.abs(x[o + 1] - y - (bow ? bow(x[o], x[o + 2]) : 0)); if (h > half || Math.abs(x[o]) > 0.25) continue; const d = F0.at(x[o], x[o + 1], x[o + 2]) - tight; if (d <= 0) continue; const n = nor(x[o], x[o + 1], x[o + 2], F0), m = Math.min(d, 0.004) * k; x[o] -= n[0] * m; x[o + 1] -= n[1] * m * 0.3; x[o + 2] -= n[2] * m; }
};
/** Two sheets sewn along the shoulders and down the sides, put over his head with his arms out, which he then lowers. */
function tunic({ sex, width, length, neck, dip = 0.05, arm, belt, pose, waist = 0.78, hem = 0.95, step = 0.0125, settle = 60, tight = 0.009, top = 1.475 }) {
  const c = new Cloth(), nu = Math.round(width / step) | 1, nv = Math.round(length / step), m = (nu - 1) / 2;
  // a T: as wide as his elbows at the top, drawn in below the arms, wider again at the hem
  const wide = (v) => (v < arm ? 1 : v < arm + 0.12 ? 1 + (waist - 1) * ((v - arm) / 0.12) : waist + (hem - waist) * ((v - arm - 0.12) / (length - arm - 0.12)));
  const y = (U) => top - Math.max(0, Math.abs(U) - 0.16) * 0.04 + (Math.abs(U) < 0.16 ? (0.16 - Math.abs(U)) * 0.32 : 0);
  const side = (z) => (i, j, flat) => {
    const u0 = (i - m) * step, cut = Math.abs(u0) < neck ? dip * (z > 0 ? 1.7 : 0.6) * Math.sqrt(1 - (u0 / neck) ** 2) : 0, v = cut + (length - cut) * j / (nv - 1), U = u0 * wide(v), out = (0.17 + 0.03 * Math.max(0, 1 - Math.abs(U) * 4)) * Math.min(1, 0.25 + j * 0.25);
    return [U, y(U) - v, z * (out + 0.006 * Math.sin(u0 * 70 + z) * Math.min(1, j * 0.05)), flat ? U : U + (z < 0 ? 3 : 0), v];
  };
  const front = c.sheet(nu, nv, side(1)), back = c.sheet(nu, nv, (i, j, flat) => (flat ? side(-1)(i, j, true) : (j === 0 && Math.abs((i - m) * step) >= neck) || ((i === 0 || i === nu - 1) && j * step > arm) ? front[j][i] : side(-1)(i, j)), { flip: true });
  void back; const b = who[sex]; let F0 = null, was = -1;
  const field = (f) => { const t = Math.min(1, Math.max(0, (f - 10) / 50)), k = t * t * (3 - 2 * t); if (k !== was) { was = k; F0 = (F0 || new Field()).body(b.pose(pose(k)), TRI); } return F0; };
  c.start(); c.run(60 + settle, field, { each: belt ? girdle(belt, 0.022, tight, 40) : null, steps: 12 });
  return { c, field: F0, bind: b.matrices() };
}
/** What a cloth lies on: the body in its pose and the cloths under it. */
const under = (sex, pose, ...layers) => { const f = new Field().body(who[sex].pose(pose(1)), TRI); for (const l of layers) f.cloth(l.c.x, l.c.tri, 0.005); return f; };
const bez = (pts, t) => { // a smooth line through points, by distance along the list
  const n = pts.length - 1, s = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(s), f = s - i, P = (k) => pts[Math.min(n, Math.max(0, k))]; return [0, 1, 2].map((k) => 0.5 * (2 * P(i)[k] + (P(i + 1)[k] - P(i - 1)[k]) * f + (2 * P(i - 1)[k] - 5 * P(i)[k] + 4 * P(i + 1)[k] - P(i + 2)[k]) * f * f + (3 * P(i)[k] - P(i - 1)[k] - 3 * P(i + 1)[k] + P(i + 2)[k]) * f * f * f));
};

/** The nearest place under a point that is clear of the body. */
const land = (field, x, y, z, clear) => { while (y > 0.5 && field.at(x, y - 0.002, z) > clear) y -= 0.002; return y; };
/** Cloth thrown over the left shoulder and along the forearm, falling outside the arm for `long` metres. */
function thrown(field, wr, long, wide = 0.95, sh = 0.1) {
  const over = new Cloth(), nw = 66, nl = 80, line = Array.from({ length: nw }, (_, i) => { const s = i / (nw - 1), q = [sh + (wr[0] + 0.005 - sh) * s, 1.56 + (wr[1] + 0.05 - 1.56) * Math.pow(s, 0.75), -0.085 + (wr[2] - 0.03 + 0.085) * s]; if (s < 0.4) q[1] = Math.max(land(field, ...q, 0.01), 1.4 - s); return q; }), ridge = over.sheet(nw, nl, (i, j, flat) => {
    const s = i / (nw - 1), d = j / (nl - 1) * (long + 0.05) - 0.05, u = s * wide; if (flat) return [0, 0, 0, u, d];
    const top = line[i];
    return [top[0] + (d < 0 ? -0.5 : 0.62) * Math.abs(d) + 0.006 * Math.sin(i * 1.3), top[1] + 0.008 - Math.abs(d) * (d < 0 ? 0.8 : 0.62), top[2] - (d > 0 ? d * 0.38 * (1 - s) : 0) + 0.01 * Math.sin(i * 1.3) * Math.abs(d), u, d];
  }, { flip: true });
  const jr = Math.round(0.05 / (long + 0.05) * (nl - 1)); for (let i = 0; i < nw; i++) over.w[ridge[jr][i]] = 0;
  over.start(); over.run(90, field, { steps: 11, rub: 0.3, floor: 0.12 }); return over;
}
const gown = (pose) => tunic({ sex: 'woman', width: 1.0, length: 1.455, neck: 0.105, dip: 0.06, arm: 0.3, belt: 1.2, pose, waist: 0.66, hem: 1.02, step: 0.0145, settle: 40, tight: 0.008, top: 1.5 });

const MADE = {
  /** a woman's long gown, girdled high */
  stola: () => { const t = gown(easy); return { sex: 'woman', pose: 'easy', parts: { tunic: t.c }, bind: t.bind }; },
  /** the same with a mantle over the left arm */
  palla: () => { const t = gown(carry), bent = who.woman.matrices(), f1 = under('woman', carry, t), h = bent.hand_l; return { sex: 'woman', pose: 'carry', parts: { tunic: t.c, over: thrown(f1, [h[12], h[13], h[14]], 0.86, 0.9, 0.085) }, bind: t.bind }; },
  /** and with the mantle drawn over the head */
  veil: () => {
    const t = gown(easy), f1 = under('woman', easy, t), v = new Cloth(), nu = 96, nv = 88, wide = 1.24, long = 1.2;
    const id = v.sheet(nu, nv, (i, j, flat) => { const u = (i / (nu - 1) - 0.5) * wide, d = j / (nv - 1) * long; if (flat) return [0, 0, 0, u, d]; const a = Math.min(1, Math.abs(u) / 0.12), side = Math.max(0, Math.abs(u) - 0.1); return [Math.sign(u) * (0.1 * a + side * 0.42), 1.812 - 0.02 * a - side * 0.86 - Math.max(0, d - 0.2) * 0.72, 0.068 - Math.min(d, 0.2) - Math.max(0, d - 0.2) * 0.5 - side * 0.1, u, d]; });
    for (let i = 41; i < 55; i++) { const k = id[0][i], p = v.p; v.w[k] = 0; p[k * 3 + 1] = land(f1, p[k * 3], 1.95, p[k * 3 + 2], 0.022); } v.start(); v.run(60, f1, { steps: 11, rub: 0.5, thick: 0.007, crown: 0.013 }); v.run(40, f1, { steps: 11, rub: 0.5, thick: 0.007, crown: 0.013 });
    return { sex: 'woman', pose: 'easy', parts: { tunic: t.c, veil: v }, bind: t.bind };
  },
  /** a plain man's tunic to the knee */
  tunic: () => { const t = tunic({ sex: 'man', width: 1.06, length: 1.02, neck: 0.115, arm: 0.27, belt: 1.03, pose: easy }); return { sex: 'man', pose: 'easy', parts: { tunic: t.c }, bind: t.bind }; },
  /** a rich man's, to the shin, for the house */
  robe: () => { const t = tunic({ sex: 'man', width: 1.2, length: 1.27, neck: 0.12, arm: 0.3, belt: 1.05, pose: easy }); return { sex: 'man', pose: 'easy', parts: { tunic: t.c }, bind: t.bind }; },
  toga: () => {
    const t = tunic({ sex: 'man', width: 0.98, length: 0.72, neck: 0.1, arm: 0.27, belt: 1.03, pose: carry, step: 0.0145, waist: 0.6, hem: 0.56, settle: 30 }), bent = who.man.matrices(), at = (n) => [bent[n][12], bent[n][13], bent[n][14]];
    // the skirts of it: a great tube hung from a line that climbs from under his right arm to his left shoulder, before and behind
    const line = [[0.115, 1.505, 0.03], [0.075, 1.45, 0.125], [0.0, 1.35, 0.17], [-0.09, 1.25, 0.165], [-0.175, 1.18, 0.1], [-0.2, 1.16, -0.01], [-0.165, 1.2, -0.12], [-0.06, 1.3, -0.18], [0.04, 1.42, -0.165], [0.1, 1.495, -0.09], [0.12, 1.52, -0.03]];
    const nu = 200, nv = 80, full = 2.6, skirt = new Cloth(), ids = [];
    const hang = skirt.sheet(nu, nv, (i, j, flat) => {
      if (!flat && i === nu - 1) return ids[j]; const q = bez(line, i / (nu - 1)), v = j / (nv - 1), drop = (q[1] - 0.09) * v, a = i / (nu - 1) * Math.PI * 2, k = Math.min(1, v * 2.4), f = 0.018 * Math.min(1, v * 5);
      if (!flat && i === 0) ids[j] = skirt.w.length; const th = Math.atan2(q[0] - 0.01, q[2] + 0.01), rx = 0.225 + f * Math.sin(a * 24), rz = 0.215 + f * Math.sin(a * 24);
      return [q[0] * (1 - k) + rx * Math.sin(th) * k, q[1] - drop, q[2] * (1 - k) + rz * Math.cos(th) * k, i / (nu - 1) * full, drop];
    }, { flip: true });
    const f1 = under('man', carry, t); for (const i of hang[0]) skirt.w[i] = 0; skirt.start(); skirt.run(70, f1, { steps: 11 });
    // the swag: a deep fold slung from his left shoulder, across him and round behind his right hip
    const swag = new Cloth(), mu = 84, mv = 60, wide = 0.62, spot = (s, v) => {
      const A = [0.07 + v * 0.09, 1.523 - Math.abs(v - 0.45) * 0.02, -0.05 + 0.07 * (1 - v)], B = [-0.18 + 0.02 * v, 1.19 - v * 0.2, -0.15 + v * 0.01], sag = Math.sin(s * Math.PI), a = s * Math.PI * 1.02;
      return [A[0] * (1 - s) + B[0] * s - 0.07 * sag * sag, A[1] * (1 - s) + B[1] * s - sag * (0.05 + v * 0.6), A[2] * (1 - s) + B[2] * s + (0.25 + 0.05 * v) * Math.pow(Math.max(0, Math.sin(a)), 0.7)];
    }, long = Array.from({ length: mv }, (_, j) => { let l = 0; for (let i = 1; i < mu; i++) l += Math.hypot(...spot(i / (mu - 1), j / (mv - 1)).map((x, k) => x - spot((i - 1) / (mu - 1), j / (mv - 1))[k])); return l * 0.99; }), slung = swag.sheet(mu, mv, (i, j, flat) => {
      const s = i / (mu - 1), v = j / (mv - 1), u = (s - 0.5) * long[j]; if (flat) return [0, 0, 0, u, v * wide]; const q = spot(s, v), ends = Math.pow(Math.abs(s - 0.5) * 2, 3), f = 0.012 * Math.sin(v * 44) * (0.3 + 0.7 * ends); // the folds are laid ready, running from anchor to anchor
      return [q[0] + f * 0.3, q[1] + f * 0.3, q[2] + f, u, v * wide];
    }, { flip: true, bend: 3e-8 });
    for (const r of slung) { swag.w[r[0]] = swag.w[r[mu - 1]] = 0; }
    f1.cloth(skirt.x, skirt.tri, 0.005); swag.start(); swag.run(80, f1, { steps: 12, rub: 0.3 });
    // and the end of it, thrown over the shoulder and the forearm
    f1.cloth(swag.x, swag.tri, 0.005); const over = thrown(f1, at('hand_l'), 1.02);
    return { sex: 'man', pose: 'carry', parts: { tunic: t.c, skirt, swag, over }, bind: t.bind };
  },
};
export { MADE, tunic, under, bez, carry, easy, who, TRI, BONES, laid, girdle };
if (process.argv[2] === 'try') { const W = process.env.OUT, t0 = Date.now(), r = MADE[process.argv[3]](); const o = Object.entries(r.parts).map(([k, c]) => ({ k, x: Array.from(c.x, (v) => +v.toFixed(4)), tri: c.tri })); writeFileSync(W, JSON.stringify({ parts: o, body: Array.from(who[r.sex].pose(r.pose === 'easy' ? easy(1) : carry(1)), (v) => +v.toFixed(4)), tri: TRI })); console.log((Date.now() - t0) / 1000, 's', o.map((p) => p.k + ' ' + p.x.length / 3)); }

// ---------- the bones each point follows, and the shade in the folds ----------
const LEFT = /_l$/, ARM = /^(upperarm|lowerarm|hand|clavicle)/;
const ALLOW = { // which bones a part may follow
  tunic: (b, u, v) => !ARM.test(b) || /^clavicle/.test(b) || (Math.abs(u) > 0.19 && v < 0.34), skirt: (b) => !ARM.test(b), swag: (b) => !ARM.test(b) || b === 'clavicle_l', over: (b) => !/_r$/.test(b) || !ARM.test(b), veil: () => true,
};
const EDGE = { tunic: (u, v, w, l) => Math.min(Math.abs(Math.abs(u) - 0.085), 9) + 0 * (v + w + l), skirt: (u, v, w, l) => l - v, swag: (u, v, w, l) => l - v, over: (u, v, w, l) => l - v, veil: (u, v, w, l) => Math.min(v, w / 2 - Math.abs(u), l - v) };
function finish(name, r) {
  const skin = who[r.sex].pose(r.pose === 'easy' ? easy(1) : carry(1)), W8 = laid[r.sex].weights, cell = 0.05, map = new Map(), key = (x, y, z) => (Math.floor(x / cell) + 64) * 16384 + (Math.floor(y / cell) + 8) * 128 + Math.floor(z / cell) + 64, parts = {}, all = under(r.sex, r.pose === 'easy' ? easy : carry);
  for (let i = 0; i < 13380; i++) { const k = key(skin[i * 3], skin[i * 3 + 1], skin[i * 3 + 2]); (map.get(k) || map.set(k, []).get(k)).push(i); }
  for (const c of Object.values(r.parts)) all.cloth(c.x, c.tri, 0.001);
  for (const [part, c] of Object.entries(r.parts)) {
    const n = c.w.length, nb = BONES.length, w = new Float32Array(n * nb), sew = (u) => (u > 1.5 ? u - 3 : u); let wide = 0, tall = 0; for (let i = 0; i < n; i++) { wide = Math.max(wide, Math.abs(sew(c.uv[i * 2])) * 2); tall = Math.max(tall, c.uv[i * 2 + 1]); }
    for (let i = 0; i < n; i++) {
      const X = c.x[i * 3], Y = c.x[i * 3 + 1], Z = c.x[i * 3 + 2], u = sew(c.uv[i * 2]), v = c.uv[i * 2 + 1], near = [];
      for (let ring = 1; ring < 9 && near.length < 8; ring++) { near.length = 0; for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) for (let d = -ring; d <= ring; d++) for (const k of map.get(key(X + a * cell, Y + b * cell, Z + d * cell)) || []) { const bone = BONES[W8[k][0][0]]; if (ALLOW[part](bone, u, v)) near.push([Math.hypot(skin[k * 3] - X, skin[k * 3 + 1] - Y, skin[k * 3 + 2] - Z), k]); } }
      near.sort((a, b) => a[0] - b[0]); let sum = 0; for (const [d, k] of near.slice(0, 10)) for (const [b, q] of W8[k]) { const nm = BONES[b]; if (!ALLOW[part](nm, u, v)) continue; const to = /^(foot|ball)/.test(nm) ? BONES.indexOf('calf_' + nm.at(-1)) : /^hand/.test(nm) ? BONES.indexOf('lowerarm_' + nm.at(-1)) : b, g = q / (d * d + 1e-4); w[i * nb + to] += g; sum += g; }
      if (!sum) { w[i * nb + BONES.indexOf('spine_03')] = 1; sum = 1; } for (let b = 0; b < nb; b++) w[i * nb + b] /= sum;
    }
    const nbr = Array.from({ length: n }, () => []); for (const [a, b, , soft] of c.e) if (!soft) { nbr[a].push(b); nbr[b].push(a); }
    for (let it = 0; it < 26; it++) { const o = w.slice(); for (let i = 0; i < n; i++) if (nbr[i].length) for (let b = 0; b < nb; b++) { let s = 0; for (const k of nbr[i]) s += o[k * nb + b]; w[i * nb + b] = o[i * nb + b] * 0.4 + s / nbr[i].length * 0.6; } }
    const bone = new Uint8Array(n * 4), wt = new Uint8Array(n * 4), pos = new Int16Array(n * 3), uv = new Int16Array(n * 2), ao = new Uint8Array(n), edge = new Uint8Array(n), nor = new Float32Array(n * 3), T = c.tri, x = c.x;
    for (let t = 0; t < T.length; t += 3) { const [a, b, d] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[d] - x[a], vy = x[d + 1] - x[a + 1], vz = x[d + 2] - x[a + 2], N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const k of [a, b, d]) for (let q = 0; q < 3; q++) nor[k + q] += N[q]; }
    for (let i = 0; i < n; i++) {
      const top = Array.from({ length: nb }, (_, b) => [b, w[i * nb + b]]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0), l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; top.forEach(([b, q], k) => { bone[i * 4 + k] = b; wt[i * 4 + k] = Math.round(q / s * 255); });
      let open = 0; for (const h of [0.02, 0.035, 0.05]) { const N = [0, 1, 2].map((k) => nor[i * 3 + k] / l); let q = 0; for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) { const T1 = [N[2], 0, -N[0]], tl = Math.hypot(...T1) || 1, D = [N[0] + a * T1[0] / tl, N[1] + b, N[2] + a * T1[2] / tl], dl = Math.hypot(...D) || 1; q += Math.min(1, Math.max(0, all.at(x[i * 3] + D[0] / dl * h, x[i * 3 + 1] + D[1] / dl * h, x[i * 3 + 2] + D[2] / dl * h) / (h * 0.85))); } open += q / 15; }
      ao[i] = Math.round(255 * Math.min(1, open)); const u = sew(c.uv[i * 2]), v = c.uv[i * 2 + 1]; edge[i] = Math.min(255, Math.max(0, Math.round(EDGE[part](u, v, wide, tall) * 1000)));
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = Math.round(x[i * 3 + k] / (2.2 / 32767)); uv[i * 2] = Math.round(u * 8000); uv[i * 2 + 1] = Math.round(v * 8000);
    }
    for (let it = 0; it < 2; it++) { const o = ao.slice(); for (let i = 0; i < n; i++) if (nbr[i].length) { let s = 0; for (const k of nbr[i]) s += o[k]; ao[i] = Math.round(o[i] * 0.5 + s / nbr[i].length * 0.5); } }
    parts[part] = { pos, uv, ao, edge, bone, weight: wt, tri: Uint16Array.from(T) };
  }
  const bind = Object.fromEntries(BONES.map((b) => [b, r.bind[b].map((v) => +v.toFixed(5))])); return { name, sex: r.sex, pose: r.pose, bind, parts };
}
const KIND = ['Uint8Array', 'Uint16Array', 'Int16Array'];
if (process.argv[2] === 'one') { // one suit of clothes, left for `join` to gather up
  const name = process.argv[3], s = finish(name, MADE[name]()), list = []; let at = 0; const bufs = [];
  for (const p of Object.values(s.parts)) for (const k in p) { const a = p[k]; list.push([KIND.indexOf(a.constructor.name), at, a.length]); bufs.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); const pad = (4 - (a.byteLength % 4)) % 4; bufs.push(Buffer.alloc(pad)); at += a.byteLength + pad; p[k] = list.length - 1; }
  mkdirSync(DIR, { recursive: true }); writeFileSync(DIR + name + '.json', JSON.stringify({ ...s, list })); writeFileSync(DIR + name + '.bin', Buffer.concat(bufs)); console.log(name, (at / 1024).toFixed(0), 'KB');
} else if (process.argv[2] === 'join') {
  const suits = {}, list = [], bufs = []; let at = 0;
  for (const name of Object.keys(MADE)) { const s = JSON.parse(readFileSync(DIR + name + '.json')), b = readFileSync(DIR + name + '.bin'), from = list.length; for (const [k, a, n] of s.list) list.push([k, a + at, n]); for (const p of Object.values(s.parts)) for (const k in p) p[k] += from; delete s.list; suits[name] = s; bufs.push(b); at += b.length; }
  const notes = Buffer.from(JSON.stringify({ bones: BONES, scale: 2.2 / 32767, suits, list })), lead = Buffer.alloc(4); lead.writeUInt32LE(notes.length); const file = gzipSync(Buffer.concat([lead, notes, ...bufs]), { level: 9 }); writeFileSync('src/assets/clothes.bin', file); console.log(Object.keys(suits).join(' '), (file.length / 1048576).toFixed(2), 'MB');
}
