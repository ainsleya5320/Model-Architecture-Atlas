// The country round the field: past where men fight, the land is worked. There are pastures, stubble, ripe corn, ploughland and green crops with hedges
// between them, woods on the hills, and mountains along the sky. The ground's shader draws the fields; the same sums here say where hedges and woods are planted.
import { F, sstep } from './shape.js';

export const PLOT = { wide: 112, deep: 70 };
/** How much of the land is worked, by kind of ground. */
const WORKED = { meadow: 1, downs: 0.85, hillside: 0.75, woodland: 0.3, heath: 0.4, ridge: 0.85, stream: 1 };
export const worked = () => WORKED[F.kind] ?? 0.8;
/** How the plots lie: the angle of their rows. */
export const lie = () => 0.35 + ((F.ox * 0.013) % 1) * 0.9;
const fr = (v) => v - Math.floor(v);
export const plotHash = (a, b) => { let x = fr(a * 0.1031), y = fr(b * 0.103); const d = x * (y + 33.33) + y * (x + 33.33); x += d; y += d; return fr((x + y) * y); };
/** Of the plots' own axes, back to the field's. */
export function fromPlot(u, v) { const a = lie(), c = Math.cos(a), s = Math.sin(a); return [u * c - v * s, u * s + v * c]; }
/** How far out the country begins at a point (0 on the battlefield, 1 beyond it). */
export function outside(x, z) {
  let w = sstep(132, 160, Math.hypot(x, z)); const t = F.town;
  if (t) { const d = (z - t.front) * t.side; w *= 1 - (sstep(-80, -50, d) * (1 - sstep(t.depth + 30, t.depth + 50, d)) * (1 - sstep(t.half + 30, t.half + 50, Math.abs(x)))); }
  if (F.stream) w *= sstep(14, 26, Math.abs(z - F.stream.z)); return w;
}
/** For the ground's shader. uPlots: the lie of the plots (cosine, sine), how much of the land is worked, a number of the field's own. */
export const COUNTRY = `
  uniform vec4 uPlots, uSun[3];
  float plotHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
  // the plot a place is in: what grows there (0 to 1), a number of its own, how far in from its edge, and how far along its rows
  vec4 plotAt(vec2 p) {
    vec2 q = vec2(p.x * uPlots.x + p.y * uPlots.y, -p.x * uPlots.y + p.y * uPlots.x); float row = floor(q.y / ${PLOT.deep.toFixed(1)}); q.x += plotHash(vec2(row + 7.0, 3.0)) * ${PLOT.wide.toFixed(1)};
    vec2 c = vec2(floor(q.x / ${PLOT.wide.toFixed(1)}), row), in01 = vec2(q.x / ${PLOT.wide.toFixed(1)} - c.x, q.y / ${PLOT.deep.toFixed(1)} - row), e = min(in01, 1.0 - in01) * vec2(${PLOT.wide.toFixed(1)}, ${PLOT.deep.toFixed(1)});
    float own = plotHash(c + uPlots.w + 40.0); return vec4(plotHash(c + uPlots.w + 91.0) < uPlots.z ? own : 0.0, fract(own * 57.0), min(e.x, e.y), mod(row, 2.0) < 1.0 ? q.x : q.y);
  }`;
/** For the sky's: mountains along it. d: which way one looks; fair: the colour of the haze. */
export const MOUNTAINS = `
  uniform float uRange;
  float peaks(vec2 at, float rough) { float h = 0.0, a = 0.5, f = 1.0; for (int i = 0; i < 5; i++) { float n = skyN(at * f + float(i) * 17.3); h += a * (1.0 - abs(n * 2.0 - 1.0)); f *= rough; a *= 0.47; } return h; }
  // the line of the crests. The big shapes are shoulders, not points, and the small ones break them up: a ridge that came to a point by itself looked like a pyramid
  float skyline(vec2 at, vec2 side) {
    at += side * ((skyN(at * 1.6 + 5.0) - 0.5) * 0.55 + (skyN(at * 5.3 + 2.0) - 0.5) * 0.12); float h = 0.0, a = 0.4, f = 1.0, e = 0.16;
    for (int i = 0; i < 6; i++) { float n = skyN(at * f + float(i) * 17.3) * 2.0 - 1.0; h += a * (1.0 - sqrt(n * n + e)); f *= 2.17; a *= i < 2 ? 0.52 : 0.42; e *= 0.5; } return h * 1.38;
  }
  vec4 mountains(vec3 d, vec3 fair, vec3 sun) {
    vec2 way = normalize(d.xz); vec4 c = vec4(0.0); float el = d.y / max(0.2, length(d.xz)), aa = max(0.0007, fwidth(el));
    for (int i = 0; i < 2; i++) { // the farther range first, high and pale; then the foothills
      float far = i == 0 ? 1.0 : 0.0; vec2 side = vec2(-way.y, way.x), at = way * (i == 0 ? 3.1 : 4.7) + uRange * 0.37 + float(i) * 50.0;
      float crest = i == 0 ? 0.03 + 0.15 * pow(skyline(at, side), 1.45) * (0.35 + skyN(way * 1.3 + uRange) * 0.95) : 0.032 + 0.05 * smoothstep(0.25, 0.9, skyline(at, side));
      float in01 = clamp(el / crest, 0.0, 1.0);
      // spurs and gullies run down from the crest, one flank of each in the sun
      float turn = dot(way, vec2(0.6, 0.8)), wind = skyN(at * 9.0 + el * 14.0) * 0.07; float slant = (skyN(at * 2.6 + 9.0) - 0.5) * 9.0; vec2 q = at + side * (wind + el * slant); float s1 = peaks(q * 3.4 + way * el * 24.0, 2.2), s2 = peaks((q + side * 0.02) * 3.4 + way * (el + 0.0012) * 24.0, 2.2);
      float lit = clamp(0.5 + (s1 - s2) * 6.0 * sign(dot(side, sun.xz) + 1e-3), 0.0, 1.0);
      vec3 rock = mix(vec3(0.13, 0.19, 0.17) * (0.75 + 0.55 * lit), vec3(0.17, 0.23, 0.31) * (0.72 + 0.5 * lit), far);
      rock = mix(rock, vec3(0.78, 0.82, 0.9) * (0.66 + 0.36 * lit), far * smoothstep(0.082, 0.1, el + (s1 - 0.5) * 0.05) * 0.5);
      vec3 seen = mix(rock, fair, mix(0.4, 0.6, far) + 0.26 * smoothstep(0.8, 0.0, in01)); float m = smoothstep(crest + aa, crest - aa, el); c = mix(c, vec4(seen, 1.0), m);
    }
    return c;
  }`;
