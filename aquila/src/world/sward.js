// Grass seen from above. At a man's height there are blades (blades.js) and tufts (world.js); from the commander's view neither shows as
// more than a thin dark line, and the photograph of turf beneath them is too even to look like anything but a carpet. So from up there the
// ground draws its own tussocks: each a low dome of blades that part from its middle, lit on the side the sun is, with the dark between them.
export const SWARD = `
vec2 swardH(vec2 c) { vec3 q = fract(vec3(c.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
/** x: how high the grass stands here (0 the earth between, 1 a tip), y: how far this side of its tussock faces the sun, z: a number of the tussock's own */
vec3 sward(vec2 p, float per, vec2 sun) {
  p *= per; vec2 cell = floor(p), f = fract(p); vec3 best = vec3(0.0, 0.0, 0.5);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 at = vec2(float(i), float(j)), h = swardH(cell + at), r = at + 0.15 + 0.7 * h - f; float own = fract(h.x * 7.3 + h.y * 3.1), size = 0.62 + 0.5 * own, d = length(r) / size;
    if (d > 1.0) continue;
    float a = atan(r.y, r.x), blade = sin(a * (9.0 + floor(own * 5.0)) + own * 40.0 + d * 2.0) * 0.5 + sin(a * 23.0 + own * 90.0 - d * 3.0) * 0.5; // (they part from the middle)
    float up = (1.0 - d * d) * (0.62 + 0.38 * own) + blade * 0.16 * d * (1.0 - d * 0.5);
    if (up > best.x) best = vec3(up, dot(-r / size, sun) + blade * 0.22, own);
  }
  return best;
}`;
/** Goes into the ground's colour. Wants: tuv, afar's metres in \`at\`, ground, wDirt, wDry, uSun. */
export const TURF = `
  vec3 toEye = (vec4(vViewPosition, 0.0) * viewMatrix).xyz; float aloft = smoothstep(7.0, 15.0, toEye.y) * smoothstep(0.22, 0.55, toEye.y / length(toEye));
  if (aloft > 0.0) {
    float dot_ = max(length(dFdx(at)), length(dFdy(at))), fineOn = 1.0 - smoothstep(0.07, 0.2, dot_), broadOn = 1.0 - smoothstep(0.2, 0.55, dot_);
    vec2 sunward = normalize(uSun[0].xz + 1e-4), warp = (texture2D(tNoise, at * 0.011).rg - 0.5) * 3.0 + (texture2D(tNoise, at * 0.05).gb - 0.5) * 0.7;
    float thick = smoothstep(0.32, 0.66, texture2D(tNoise, at * 0.016 + 0.6).r * 0.6 + texture2D(tNoise, at * 0.07).b * 0.4); // (rank in one place, cropped in the next)
    vec3 big = sward(at + warp, 0.95, sunward), small = sward(at * mat2(0.8, 0.6, -0.6, 0.8) + warp, 2.7, sunward);
    float shade = (big.x * 0.9 - 0.42 + big.y * 0.4) * broadOn * thick * 0.4 + (small.x * 0.8 - 0.36 + small.y * 0.36) * fineOn * 0.45;
    vec3 tone = mix(vec3(0.86, 1.02, 0.8), mix(vec3(1.26, 1.13, 0.86), vec3(1.0, 1.1, 0.84), step(0.4, big.z)), broadOn * thick * 0.7 * smoothstep(0.0, 0.3, big.x) * (0.4 + 0.6 * big.z));
    float grassy = aloft * (1.0 - wDirt) ; ground *= mix(vec3(1.0), tone * clamp(1.0 + shade, 0.5, 1.7), grassy);
  }`;
