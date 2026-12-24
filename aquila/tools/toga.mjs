// The toga, sculpted rather than dropped: each sheet is laid over the body on a net of guide points, drawn taut over whatever lies under it,
// and then given its folds, which run where a toga's run: round him from the left shoulder, and straight down from the hip and the arm.
// Because the sheets lie one over another and folds only ever stand outward, none can come through its neighbour. Used by build-clothes.mjs.
import { Field } from './drape.mjs';
import { WOMAN } from '../src/career/frame.js';
import { Sheet, hers, noise, folds, pleat, outline, mix, ease, clamp, TAU } from './sheet.mjs';
void pleat; void clamp;

/** The tunic, as much of it as a toga shows: one sheet, from the neck out over the breast, the back and the right arm. */
function tunic(P, T, drawn, woman = false) {
  const st = [ // from the neckline outward, round him from the breastbone by his right arm and his back
    [[0, 1.462, 0.084], [0, 1.37, 0.135], [0, 1.25, 0.14], [0, 1.12, 0.135]], [[-0.052, 1.474, 0.07], [-0.07, 1.375, 0.13], [-0.08, 1.25, 0.135], [-0.085, 1.10, 0.125]], [[-0.080, 1.490, 0.042], [-0.125, 1.41, 0.09], [-0.15, 1.30, 0.10], [-0.15, 1.10, 0.075]], [[-0.092, 1.500, 0.018], [-0.165, 1.445, 0.04], [-0.192, 1.31, 0.048], [-0.176, 1.185, 0.02]],
    [[-0.096, 1.505, 0.005], [-0.195, 1.46, 0.005], [-0.262, 1.33, 0.012], [-0.275, 1.215, 0.012]], [[-0.097, 1.509, -0.008], [-0.21, 1.475, -0.045], [-0.305, 1.35, -0.045], [-0.338, 1.215, -0.05]], [[-0.095, 1.512, -0.022], [-0.195, 1.46, -0.10], [-0.265, 1.33, -0.115], [-0.28, 1.215, -0.108]], [[-0.086, 1.515, -0.038], [-0.155, 1.43, -0.115], [-0.186, 1.30, -0.11], [-0.17, 1.185, -0.072]],
    [[-0.055, 1.518, -0.06], [-0.09, 1.42, -0.135], [-0.10, 1.28, -0.13], [-0.10, 1.12, -0.10]], [[0, 1.52, -0.074], [0, 1.42, -0.13], [0, 1.28, -0.12], [0, 1.14, -0.10]], [[0.06, 1.516, -0.06], [0.09, 1.42, -0.13], [0.13, 1.34, -0.125], [0.14, 1.26, -0.11]], [[0.096, 1.505, -0.005], [0.118, 1.50, -0.01], [0.135, 1.48, -0.01], [0.15, 1.46, -0.01]], [[0.058, 1.474, 0.068], [0.08, 1.40, 0.12], [0.115, 1.32, 0.115], [0.125, 1.22, 0.105]],
  ], nu = 170, nv = 56, t = new Sheet([0, 1, 2, 3].map((k) => st.map((s) => (woman ? hers(s[k], k) : s[k]))), nu, nv, true), f = new Field().body(P, T);
  t.lay(f, woman ? 0.007 : 0.009, 45, 0.05); if (woman) t.snug(f, 0.004, 16); if (drawn) t.bridge(drawn, 0.010); const stripe = Float64Array.from({ length: nu * nv }, (_, k) => (t.x[k * 3 + 2] > -0.01 || t.x[k * 3 + 1] < 1.5 ? Math.abs(Math.abs(t.x[k * 3]) - 0.082) : 9));
  t.fold((u, v) => { const arm = Math.exp(-(((u - 0.385) / 0.09) ** 2)), k = ease(0.06, 0.5, v); return 0.0008 + k * (Math.max(0, folds(u * 34 + 0.3, v * 1.1, 61)) * (0.0035 + 0.006 * arm * v) + 0.003 * noise(u * 9, v * 3, 65)); });
  t.finish({ hem: 'none' }); t.edge = stripe; return t.hem(0.004, 0.012, ['v0', 'v1']);
}
/** Every sheet of a toga. P: the body's points with the left forearm carried; T: its triangles; isArm(i): whether a point belongs to an arm. */
export function toga(P, T, isArm, woman = false) {
  const bare = []; for (let t = 0; t < T.length; t += 3) if (![T[t], T[t + 1], T[t + 2]].some((k) => isArm(k) && P[k * 3] < -0.2)) bare.push(T[t], T[t + 1], T[t + 2]); // the right arm is let out of the way while he is wrapped
  const R = outline(P, isArm), under = tunic(P, T, woman && R, woman), low = (c, y) => { const t = []; for (let i = 0; i < c.tri.length; i += 3) if ([0, 1, 2].every((k) => c.x[c.tri[i + k] * 3 + 1] < y)) t.push(c.tri[i], c.tri[i + 1], c.tri[i + 2]); return t; }, base = (tri) => new Field().body(P, tri); // (what is under the wrap is allowed for in how far off him it lies: the edge of a sheet beneath would mark it)
  // ---------- the skirts: cloth hangs straight from whatever stands out furthest above it ----------
  const START = TAU / 3, nu = 270, nv = 54, topY = (th) => 1.16 + 0.22 * Math.exp(-((Math.atan2(Math.sin(th - 1.6), Math.cos(th - 1.6)) / 0.62) ** 4)), hemY = (th) => 0.125 + 0.018 * Math.cos(th - 0.5) + 0.006 * noise(th * 2, 0, 3), out = Array.from({ length: nu }, () => new Float64Array(nv)); for (let i = 0; i < nu; i++) { const th = i / nu * TAU; let m = 0; for (let j = 0; j < nv; j++) { const y = mix(topY(th), hemY(th), j / (nv - 1)); m = Math.max(m * 0.9995, R(th, y)); out[i][j] = m + 0.014 + 0.038 * ease(0.95, 0.1, y) * (0.75 + 0.25 * Math.cos(2 * th)); } }
  for (let t = 0; t < 14; t++) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) out[i][j] = Math.max(R(i / nu * TAU, mix(topY(i / nu * TAU), hemY(i / nu * TAU), j / (nv - 1))) + 0.013, (out[(i + 1) % nu][j] + out[(i + nu - 1) % nu][j] + out[i][Math.max(0, j - 1)] + out[i][Math.min(nv - 1, j + 1)]) / 4);
  const skirt = new Sheet([[[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]], nu, nv, true); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const th = START - i / nu * TAU, k = ((Math.round((START / TAU) * nu) - i) % nu + nu) % nu, r = out[k][j]; skirt.x.set([Math.sin(th) * r, mix(topY(th), hemY(th + TAU), j / (nv - 1)), Math.cos(th) * r], (j * nu + i) * 3); }
  skirt.fold((u, v) => { const th = START - u * TAU, lean = -u - 0.075 * v, y = mix(topY(th), 0.13, v), full = ease(0.98, 0.2, y), knee = 1 - 0.6 * Math.exp(-((Math.atan2(Math.sin(th + 0.42), Math.cos(th + 0.42)) / 0.36) ** 2)) * ease(0.95, 0.4, y), n = 24, x = ((lean % 1) + 1) % 1 * n, seam = clamp(Math.min(x, n - x) * 1.5); return 0.001 + Math.max(0, folds(x, v * 1.4, 5)) * (0.002 + 0.030 * full * knee) * mix(0.25, 1, seam); });
  skirt.finish().hem(0.004, 0.014);
  // ---------- the wrap: from his left shoulder across him, under his right arm, round his back and up to the shoulder again ----------
  const f1 = base(bare); f1.cloth(skirt.x, low(skirt, 1.12), 0.004);
  const st = [
    [[0.080, 1.515, -0.03], [0.128, 1.512, -0.04], [0.178, 1.49, -0.05]], [[0.062, 1.45, 0.095], [0.115, 1.43, 0.095], [0.172, 1.39, 0.065]], [[0.012, 1.35, 0.14], [0.085, 1.24, 0.155], [0.170, 1.12, 0.125]], [[-0.055, 1.27, 0.15], [0.03, 1.04, 0.17], [0.135, 0.84, 0.175]], [[-0.125, 1.215, 0.12], [-0.055, 0.945, 0.17], [0.02, 0.70, 0.205]],
    [[-0.175, 1.205, 0.05], [-0.15, 0.945, 0.115], [-0.105, 0.715, 0.175]], [[-0.186, 1.20, -0.035], [-0.2, 0.97, 0.015], [-0.2, 0.785, 0.06]], [[-0.14, 1.212, -0.115], [-0.17, 1.0, -0.115], [-0.195, 0.83, -0.08]], [[-0.045, 1.265, -0.145], [-0.065, 1.05, -0.165], [-0.095, 0.86, -0.175]], [[0.025, 1.37, -0.14], [0.04, 1.15, -0.165], [0.045, 0.92, -0.185]], [[0.068, 1.475, -0.105], [0.115, 1.35, -0.14], [0.155, 1.16, -0.155]],
  ], WU = 210, WV = 112, wrap = new Sheet([0, 1, 2].map((k) => st.map((s) => (woman ? hers(s[k], 1) : s[k]))), WU, WV, true);
  wrap.lay(f1, 0.024, 60, 0.03); if (woman) wrap.bridge(R, 0.026, 0.9); const swell = wrap.swollen(0.02), flat = [...wrap.tri];
  const count = 9, wide = Array.from({ length: WU * WV }, (_, k) => wrap.gap(k % WU, Math.floor(k / WU)) * (WV - 1)); wrap.fold((u, v, i, j) => {
    const g = wide[j * WU + i] / count, a = u < 0.5 ? u : 1 - u, roll = Math.exp(-(((v - 0.05) / 0.06) ** 2)) * 0.013 * (0.8 + 0.3 * noise(a * 26, v * 9, 41)), x = Math.pow(v, 0.92) * count + 0.5 * noise(u * 5, 3, 21) * v;
    return 0.002 + roll + Math.max(0, folds(x + 40, a * 7 + (u < 0.5 ? 0 : 3 * ease(0.5, 0.42, a)), 21)) * Math.min(0.027, g * 0.6) * (0.8 + 0.3 * ease(0.65, 0.35, u)); });
  wrap.finish().hem(0.004, 0.014, ['v1', 'v0']);
  // ---------- what is thrown over his left arm, and hangs from it ----------
  const f2 = base(T); f2.cloth(skirt.x, skirt.tri, 0.004); f2.cloth(swell, flat, 0.004);
  const arm = [
    [[0.080, 1.435, -0.15], [0.080, 1.30, -0.19], [0.08, 0.9, -0.215], [0.08, 0.50, -0.215]], [[0.098, 1.495, -0.085], [0.17, 1.33, -0.17], [0.185, 0.9, -0.185], [0.18, 0.48, -0.19]], [[0.122, 1.512, -0.02], [0.265, 1.36, -0.135], [0.285, 0.9, -0.13], [0.28, 0.455, -0.14]], [[0.128, 1.485, 0.05], [0.305, 1.35, -0.07], [0.345, 0.9, -0.055], [0.335, 0.43, -0.065]],
    [[0.128, 1.42, 0.105], [0.315, 1.29, 0.0], [0.358, 0.88, 0.015], [0.35, 0.41, 0.01]], [[0.145, 1.32, 0.135], [0.345, 1.215, 0.065], [0.362, 0.86, 0.075], [0.355, 0.40, 0.07]], [[0.205, 1.245, 0.155], [0.345, 1.19, 0.13], [0.36, 0.85, 0.135], [0.355, 0.40, 0.13]], [[0.238, 1.228, 0.19], [0.34, 1.18, 0.19], [0.352, 0.85, 0.19], [0.345, 0.42, 0.185]],
  ], OU = 170, OV = 66, over = new Sheet([0, 1, 2, 3].map((k) => arm.map((s) => (woman ? hers(s[k], 1) : s[k]))), OU, OV);
  over.lay(f2, 0.014, 80, 0.03);
  const wideU = Array.from({ length: OU * OV }, (_, k) => over.gap(k % OU, Math.floor(k / OU), false) * (OU - 1)), pl = 10; over.fold((u, v, i, j) => { const g = wideU[j * OU + i] / pl, full = 0.22 + 0.78 * ease(0.15, 0.62, v); return 0.002 + Math.max(0, folds(u * pl + 80.25, v * 1.6, 31)) * Math.min(0.04, g * 0.72) * full * mix(ease(0, 0.12, v), 1, ease(0.75, 0.9, u)); });
  over.finish().hem(0.004, 0.014, ['v1', 'u1', 'v0']);
  // which bones each follows: the arm piece hangs from the arm and trails after the hips; the tunic's sleeve goes with the right arm
  over.follow = (x, y, z) => { const k = ease(1.12, 0.42, y) * 0.6, a = ease(0.1, 0.2, x + near); return { pelvis: k, spine_03: (1 - k) * (1 - a), upperarm_l: (1 - k) * a }; };
  const near = woman ? WOMAN.in : 0; under.follow = (x, y, z) => { const a = ease(-0.15, -0.235, x - near + 0.12 * (1.44 - y)), s = ease(1.34, 1.2, y); return { upperarm_r: a, spine_03: (1 - a) * (1 - s), spine_02: (1 - a) * s }; };
  return { tunic: under, skirt, swag: wrap, over };
}
