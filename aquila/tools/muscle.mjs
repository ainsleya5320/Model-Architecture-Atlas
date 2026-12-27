// How a muscular man's skin rises and falls over what lies under it, as a picture on the body's own layout: MakeHuman's most muscular lean
// man, less the same man smoothed over, and less whatever a man without muscle has of it (so that a limb's roundness is not taken for relief).
import { baseMesh, shape } from './makehuman.mjs';

const BODY = 13380, ME = 'macrodetails/';
function risen(P, rounds, nb) {
  let S = P.slice(0, BODY * 3); const N = new Float32Array(BODY * 3), { faceVerts: F } = baseMesh();
  for (let k = 0; k < rounds; k++) { const T = S.slice(); for (let v = 0; v < BODY; v++) { const l = nb[v]; if (!l) continue; for (let a = 0; a < 3; a++) { let s = 0; for (const w of l) s += S[w * 3 + a]; T[v * 3 + a] = (S[v * 3 + a] + s / l.length) / 2; } } S = T; }
  for (let f = 0; f < F.length; f += 4) { // which way is out
    const [a, b, c, d] = F.subarray(f, f + 4); if (a >= BODY || b >= BODY || c >= BODY || d >= BODY) continue;
    const e = [0, 1, 2].map((k) => S[c * 3 + k] - S[a * 3 + k]), g = [0, 1, 2].map((k) => S[d * 3 + k] - S[b * 3 + k]), n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    for (const v of [a, b, c, d]) for (let k = 0; k < 3; k++) N[v * 3 + k] += n[k];
  }
  const h = new Float32Array(BODY); for (let v = 0; v < BODY; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) h[v] += (S[v * 3 + k] - P[v * 3 + k]) * N[v * 3 + k] / l; } // (their faces wind the other way about)
  return h; // decimetres
}
/** Heights in millimetres, T x T, softened over `soft` dots; and a mask of where there is skin at all. */
export function relief(T, soft = 7) {
  const { faceVerts: F, faceUVs: U, uvs } = baseMesh(), nb = new Array(BODY);
  for (let f = 0; f < F.length; f += 4) for (let k = 0; k < 4; k++) { const a = F[f + k], b = F[f + (k + 1) % 4]; if (a === b || a >= BODY || b >= BODY) continue; (nb[a] ??= new Set()).add(b); (nb[b] ??= new Set()).add(a); }
  for (let v = 0; v < BODY; v++) nb[v] &&= [...nb[v]];
  const strong = shape({ [ME + 'caucasian-male-young']: 1, [ME + 'universal-male-young-maxmuscle-minweight']: 1 }), slack = shape({ [ME + 'caucasian-male-young']: 1, [ME + 'universal-male-young-minmuscle-averageweight']: 1 });
  const H = new Float32Array(BODY); for (const [rounds, w] of [[2, 2.4], [6, 1], [16, 0.25]]) { const a = risen(strong, rounds, nb), b = risen(slack, rounds, nb); for (let v = 0; v < BODY; v++) H[v] += (a[v] - b[v]) * 100 * w; }
  let h = new Float32Array(T * T), m = new Float32Array(T * T);
  const tri = (p) => { // one triangle of the layout
    const [[ax, ay, ah], [bx, by, bh], [cx, cy, ch]] = p, D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-9) return;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(T - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(T - 1, Math.max(ax, bx, cx)); x++) {
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D, w = 1 - u - v; if (u < -0.02 || v < -0.02 || w < -0.02) continue; h[y * T + x] = u * ah + v * bh + w * ch; m[y * T + x] = 1;
    }
  };
  for (let f = 0; f < F.length; f += 4) { if ([0, 1, 2, 3].some((k) => F[f + k] >= BODY)) continue; const q = [0, 1, 2, 3].map((k) => [uvs[U[f + k] * 2] * T, (1 - uvs[U[f + k] * 2 + 1]) * T, H[F[f + k]]]); tri([q[0], q[1], q[2]]); tri([q[0], q[2], q[3]]); }
  const R = Math.ceil(soft * 2.5), G = Array.from({ length: R * 2 + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * soft * soft))), skin = m.slice(); // (softened without letting one piece of the layout run into the next)
  for (let i = 0; i < h.length; i++) h[i] *= m[i];
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const h2 = new Float32Array(T * T), m2 = new Float32Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { let a = 0, b = 0; for (let k = -R; k <= R; k++) { const X = x + k * dx, Y = y + k * dy; if (X < 0 || Y < 0 || X >= T || Y >= T) continue; const o = Y * T + X; a += h[o] * G[k + R]; b += m[o] * G[k + R]; } h2[y * T + x] = a; m2[y * T + x] = b; } h = h2; m = m2; }
  for (let i = 0; i < h.length; i++) h[i] = m[i] > 1e-4 ? h[i] / m[i] : 0;
  return { h, skin };
}
