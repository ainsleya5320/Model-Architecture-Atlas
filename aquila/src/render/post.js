// From light to picture. The scene is drawn once, in linear light, with its depth and its movement on the side; then:
//   1. shade      half size: light kept out of corners and from under things (ambient occlusion), and short shadows towards the
//                 sun, marched through the depth picture, where the shadow map is too coarse or, far off, does not reach
//   2. join       puts the shade into the light: the first dims only light from the sky, the second only light from the sun
//   3. steady     temporal anti-aliasing: each frame is drawn a fraction of a pixel aside and added to those before it, moved
//                 to where things have got to, and held to the colours about the pixel so that nothing leaves a ghost.
//                 The scene may be drawn smaller than the screen (see fine()): then each frame has other dots of the full
//                 picture to give, and what is gathered from a dozen of them is nearly as sharp as if it had been drawn whole
//   4. bloom      a little of the brightest light spills over
//   5. finish     motion blur along the movement, sharpening, the filmic curve, a slight fall-off to the corners, and grain
// Rain and falling snow are drawn last, over the finished picture, or step 3 would wipe them out.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FILMIC, MIP, MOTION } from './chunks.js';

const VERT = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float; precision highp sampler2D; in vec2 vUv; layout(location = 0) out vec4 o;\n';
const LEVELS = 5; // of bloom
const NOISE = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uInvP; uniform vec2 uRange, uPx;
  float zOf(float d) { return uRange.x * uRange.y / (d * (uRange.y - uRange.x) - uRange.y); }
  vec3 at(vec2 uv) { uv = (floor(uv / uPx) + 0.5) * uPx; float d = textureLod(tDepth, uv, 0.0).r; vec4 p = uInvP * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }\n`;
// movement on the screen since the last frame: the thing's own if it told us, or else what the camera's movement makes it
const MOVE = `uniform sampler2D tAux; uniform mat4 uToWorld, uNow, uWas;
  vec2 camMove(vec2 uv, float d) { vec4 w = uToWorld * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); w /= w.w; vec4 a = uNow * w, b = uWas * w; return (a.xy / a.w - b.xy / b.w) * 0.5; }
  vec2 move(vec2 uv, float d) { vec4 m = textureLod(tAux, uv, 0.0); return m.w > 0.5 ? m.xy : camMove(uv, d); }\n`;

const SHADE = HEAD + NOISE + DEPTH + `
  uniform sampler2D tAux; uniform mat4 uP; uniform vec3 uSun; uniform float uTick;
  void main() {
    vec2 c = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx; // each stands for the first of its four pixels
    float d0 = textureLod(tDepth, c, 0.0).r; o = vec4(1.0, 0.0, 0.0, 1.0); if (d0 >= 1.0) return;
    vec3 P = at(c); float dist = -P.z; if (dist > 260.0) return;
    vec3 l = P - at(c - vec2(uPx.x, 0.0)), r = at(c + vec2(uPx.x, 0.0)) - P, b = P - at(c - vec2(0.0, uPx.y)), t = at(c + vec2(0.0, uPx.y)) - P;
    vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
    float n = ign(gl_FragCoord.xy + 5.588238 * uTick), n2 = ign(gl_FragCoord.yx + 17.3 + 5.588238 * uTick);
    // what stands about this point and keeps the sky from it
    const float R = 0.8; float ruv = min(0.16, R * uP[1][1] * 0.5 / dist);
    if (ruv > uPx.y * 1.5 && dist < 110.0) {
      float sum = 0.0;
      for (int i = 0; i < SAMPLES; i++) {
        float a = (float(i) + n) / float(SAMPLES), g = a * 18.85 + n2 * 6.2832;
        vec3 v = at(c + vec2(cos(g) * uPx.x / uPx.y, sin(g)) * ruv * max(a, 0.04)) - P; float vv = dot(v, v), f = max(R * R - vv, 0.0) / (R * R);
        sum += f * f * f * max(0.0, dot(v, N) - 0.015 - 0.0012 * dist) / (vv + 0.02);
      }
      o.r = mix(clamp(1.0 - sum * 1.9 * R / float(SAMPLES), 0.0, 1.0), 1.0, smoothstep(70.0, 110.0, dist));
    }
    // towards the sun: a hand's breadth near to, a man's height where the shadow map gives out
    float far = smoothstep(34.0, 52.0, dist), len = mix(0.3, 2.4, far), step1 = min(abs(l.z), abs(r.z)) + min(abs(b.z), abs(t.z)), slack = 0.014 + 0.0016 * dist + 1.6 * step1, // (ground seen edge on falls away fast from one pixel to the next)
       thick = slack + mix(0.2, 0.9, far);
    vec3 S = P + N * (0.008 + 0.0012 * dist); float hit = 0.0;
    if (textureLod(tAux, c, 0.0).z > 0.02) for (int i = 0; i < STEPS; i++) { // (nothing to do where no sun falls, nor on grass)
      float a = (float(i) + n) / float(STEPS); vec3 Q = S + uSun * len * a; vec4 q = uP * vec4(Q, 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5;
      if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) break;
      float gap = zOf(textureLod(tDepth, u, 0.0).r) - Q.z;
      if (gap > slack && gap < thick && textureLod(tAux, u, 0.0).z >= 0.0) { hit = 1.0 - 0.6 * a * a; break; }
    }
    o.g = hit * (1.0 - smoothstep(150.0, 260.0, dist));
  }`;
const JOIN = HEAD + DEPTH + `
  uniform sampler2D tScene, tAux, tShade; uniform float uHaze, uShade;
  void main() {
    vec3 c = min(textureLod(tScene, vUv, 0.0).rgb, vec3(60.0)); if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0);
    float d = textureLod(tDepth, vUv, 0.0).r;
    if (d < 1.0 && uShade > 0.0) {
      // the shade was worked out at half size: take it from those neighbours that are as far away as this
      float z = zOf(d); ivec2 px = ivec2(gl_FragCoord.xy), end = textureSize(tShade, 0) - 1; vec2 k = vec2(px & 1) * 0.5, s = vec2(0.0); float all = 0.0;
      for (int i = 0; i < 4; i++) {
        ivec2 q = ivec2(i & 1, i >> 1), u = min(px / 2 + q, end); vec2 b = mix(1.0 - k, k, vec2(q));
        float w = (b.x * b.y + 0.02) / (0.02 + abs(zOf(texelFetch(tDepth, u * 2, 0).r) - z) / (1.0 + 0.02 * abs(z))); s += texelFetch(tShade, u, 0).rg * w; all += w;
      }
      s /= all; float lit = textureLod(tAux, vUv, 0.0).z, sun = abs(lit), clear = exp(-uHaze * uHaze * z * z) * uShade;
      c *= 1.0 - (1.0 - s.r) * (1.0 - 0.7 * sun) * clear;
      c *= 1.0 - s.g * max(0.0, lit) * 0.88 * clear;
    }
    o = vec4(c, 1.0);
  }`;
const STEADY = HEAD + MOVE + `
  uniform sampler2D tNow, tOld, tDepth; uniform vec2 uPx, uOut, uAside; uniform float uKeep; // uPx: the size of a dot of the scene as drawn, uOut: of one on the screen
  vec3 ycc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 rgb(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
  vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
  vec3 unsquash(vec3 c) { return c / max(1e-3, 1.0 - max(c.r, max(c.g, c.b))); }
  // the old picture, read through a sharp filter so that it does not go softer with every frame
  vec3 old(vec2 uv) {
    vec2 p = uv / uOut, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w = w1 + w2, m = (c + w2 / w) * uOut, a = (c - 1.0) * uOut, b = (c + 2.0) * uOut;
    float s1 = w.x * w0.y, s2 = w0.x * w.y, s3 = w.x * w.y, s4 = w3.x * w.y, s5 = w.x * w3.y;
    vec3 r = textureLod(tOld, vec2(m.x, a.y), 0.0).rgb * s1 + textureLod(tOld, vec2(a.x, m.y), 0.0).rgb * s2 + textureLod(tOld, m, 0.0).rgb * s3 + textureLod(tOld, vec2(b.x, m.y), 0.0).rgb * s4 + textureLod(tOld, vec2(m.x, b.y), 0.0).rgb * s5;
    return max(r / (s1 + s2 + s3 + s4 + s5), 0.0);
  }
  void main() {
    vec3 now = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0); float near = 1.0, all = 0.0, best = 0.0; vec2 nuv = vUv;
    #ifdef RISE
      vec2 here = vUv / uPx - uAside, mid = (floor(here) + 0.5) * uPx; // where this dot of the screen lies among those that were drawn, a little aside, this time
    #else
      vec2 mid = vUv; now = squash(textureLod(tNow, vUv, 0.0).rgb);
    #endif
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 u = mid + vec2(x, y) * uPx; vec3 c1 = squash(textureLod(tNow, u, 0.0).rgb), c = ycc(c1); m1 += c; m2 += c * c;
      #ifdef RISE
        vec2 off = (u / uPx - here) * uPx / uOut; float w = exp(-1.9 * dot(off, off)); now += c1 * w; all += w; best = max(best, w);
      #endif
      float d = textureLod(tDepth, u, 0.0).r; if (d < near) { near = d; nuv = u; }
    }
    #ifdef RISE
      now /= max(all, 1e-6);
      if (uKeep <= 0.0) now = squash(textureLod(tNow, vUv - uAside * uPx, 0.0).rgb);
    #endif
    vec2 v = move(nuv, near), was = vUv - v; float keep = textureLod(tAux, nuv, 0.0).w > 1.5 ? 0.45 : uKeep; // (what is thin and flies is gone before many frames can agree on it)
    if (uKeep <= 0.0 || was.x < 0.0 || was.y < 0.0 || was.x > 1.0 || was.y > 1.0) { o = vec4(unsquash(now), 1.0); return; }
    m1 /= 9.0; vec3 dev = sqrt(max(m2 / 9.0 - m1 * m1, 0.0)); float px = length(v / uOut);
    #ifdef RISE
      keep = 1.0 - (1.0 - keep) * mix(0.3, 1.5, best); dev *= 1.25; // (the farther from the nearest dot drawn, the less this frame knows)
    #endif
    vec3 h = ycc(squash(old(was))), e = dev * mix(1.35, 0.85, clamp(px * 0.2, 0.0, 1.0)) + 1e-4, q = (h - m1) / e; float k = max(abs(q.x), max(abs(q.y), abs(q.z)));
    if (k > 1.0) h = m1 + (h - m1) / k;
    o = vec4(unsquash(clamp(rgb(mix(ycc(now), h, keep * mix(1.0, 0.92, clamp(px * 0.1, 0.0, 1.0)))), 0.0, 0.9999)), 1.0);
  }`;
const DOWN = HEAD + `
  uniform sampler2D tNow; uniform vec2 uPx; uniform float uFirst;
  vec3 g(float x, float y) { vec3 c = textureLod(tNow, vUv + vec2(x, y) * uPx, 0.0).rgb; return uFirst > 0.5 ? c / (1.0 + 0.25 * max(c.r, max(c.g, c.b))) : c; }
  void main() {
    vec3 c = g(0.0, 0.0) * 0.125 + (g(-2.0, -2.0) + g(2.0, -2.0) + g(-2.0, 2.0) + g(2.0, 2.0)) * 0.03125 + (g(0.0, -2.0) + g(0.0, 2.0) + g(-2.0, 0.0) + g(2.0, 0.0)) * 0.0625 + (g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.125;
    if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.55, 2.2, l); } // only what is truly bright
    o = vec4(c, 1.0);
  }`;
const UP = HEAD + `
  uniform sampler2D tNow; uniform vec2 uPx; uniform float uGain;
  vec3 g(float x, float y) { return textureLod(tNow, vUv + vec2(x, y) * uPx, 0.0).rgb; }
  void main() { o = vec4((g(0.0, 0.0) * 4.0 + (g(-1.0, 0.0) + g(1.0, 0.0) + g(0.0, -1.0) + g(0.0, 1.0)) * 2.0 + g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) / 16.0 * uGain, 1.0); }`;
// The blur follows what moves across the screen: a blade, or the ground going by under a gallop, but not a rider the camera keeps
// up with. Of the camera's turning it takes only a little: smearing the whole field at every glance is no help in a fight.
const BLURRED = MOVE + `uniform float uShutter; uniform vec3 uEye;
  vec2 smear(vec2 uv, float d) {
    vec4 w = uToWorld * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); vec3 way = w.xyz / w.w - uEye; vec4 a = uNow * vec4(way, 0.0), b = uWas * vec4(way, 0.0), m = textureLod(tAux, uv, 0.0);
    vec2 turn = (a.xy / a.w - b.xy / b.w) * 0.5; return m.w > 1.5 ? vec2(0.0) : m.w > 0.5 ? (m.xy - turn * 0.8) * uShutter : (camMove(uv, d) - turn * 0.8) * 0.6 * uShutter;
  }\n`;
const TILE = HEAD + BLURRED + `uniform sampler2D tDepth; uniform vec2 uCell, uPx;
  void main() { vec2 best = vec2(0.0); float l = 0.0; for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) { vec2 u = vUv + (vec2(x, y) - 2.0) * 0.2 * uCell; vec2 m = smear(u, textureLod(tDepth, u, 0.0).r); float k = dot(m / uPx, m / uPx); if (k > l) { l = k; best = m; } } o = vec4(best, 0.0, 1.0); }`;
const SPREAD = HEAD + `uniform sampler2D tNow; uniform vec2 uCell, uPx;
  void main() { vec2 best = vec2(0.0); float l = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 m = textureLod(tNow, vUv + vec2(x, y) * uCell, 0.0).xy; float k = dot(m / uPx, m / uPx); if (k > l) { l = k; best = m; } } o = vec4(best, 0.0, 1.0); }`;
const FINISH = HEAD + NOISE + FILMIC + BLURRED + `
  uniform sampler2D tNow, tDepth, tBloom, tTile; uniform vec2 uPx, uRange, uCell; uniform float uTick, uBloom, uBlur, uWound, uNight; uniform vec2 uFocus, uCrisp;
  float zOf(float d) { return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)); }
  float out1(float z) { return uFocus.y * clamp(abs(1.0 - uFocus.x / z) * 1.15 - 0.06, 0.0, 1.0); } // how far from sharp, in heights of the picture
  vec3 soft(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
  // how much of something that moves so fast is seen this far from where it is: none at all of what hardly moves, or its edges fray
  float reach(float speed, float off) { return smoothstep(off * 0.8, off * 1.2 + 0.7, speed) * smoothstep(1.2, 3.0, speed); }
  void main() {
    vec3 c = textureLod(tNow, vUv, 0.0).rgb; float n = ign(gl_FragCoord.xy + 5.588238 * uTick);
    { // put back the edge that steadying takes off, and more of it the fewer dots were drawn; what is thinner than a dot (a spear, a man far off) may stand out a little further than anything about it
      vec3 a = soft(textureLod(tNow, vUv + vec2(uPx.x, 0.0), 0.0).rgb), b = soft(textureLod(tNow, vUv - vec2(uPx.x, 0.0), 0.0).rgb), e = soft(textureLod(tNow, vUv + vec2(0.0, uPx.y), 0.0).rgb), f = soft(textureLod(tNow, vUv - vec2(0.0, uPx.y), 0.0).rgb), m = soft(c);
      vec3 lo = min(m, min(min(a, b), min(e, f))), hi = max(m, max(max(a, b), max(e, f))), over = (hi - lo) * uCrisp.y; m = clamp(m + (m - (a + b + e + f) * 0.25) * uCrisp.x, max(lo - over, 0.0), min(hi + over, 0.998)); c = m / max(1e-3, 1.0 - max(m.r, max(m.g, m.b)));
    }
    if (uBlur > 0.0) {
      vec2 v = textureLod(tTile, vUv + (n - 0.5) * 0.5 * uCell, 0.0).xy; float px = length(v / uPx);
      if (px > 1.5) {
        v *= min(1.0, 28.0 / px); px = min(px, 28.0);
        float d = textureLod(tDepth, vUv, 0.0).r, z = zOf(d), own = length(smear(vUv, d) / uPx), w = 1.0 / max(1.0, own); vec3 sum = c * w;
        for (int i = 0; i < 12; i++) {
          float a = (float(i) + 0.25 + 0.5 * n) / 12.0 - 0.5; vec2 u = vUv + v * a; float sd = textureLod(tDepth, u, 0.0).r, sz = zOf(sd), sl = length(smear(u, sd) / uPx), off = abs(a) * px;
          float front = clamp(1.0 + (z - sz) / (0.02 * z + 0.05), 0.0, 1.0), back = clamp(1.0 + (sz - z) / (0.02 * z + 0.05), 0.0, 1.0);
          float k = front * reach(sl, off) + back * reach(own, off); sum += textureLod(tNow, u, 0.0).rgb * k; w += k;
        }
        c = sum / w;
      }
    }
    if (uFocus.y > 0.0) { // a portrait lens: what is behind him goes soft
      float z = zOf(textureLod(tDepth, vUv, 0.0).r), own = out1(z), edge = own; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; edge = min(edge, out1(zOf(textureLod(tDepth, vUv + vec2(cos(a), sin(a)) * uPx, 0.0).r))); } vec3 sum = c; float w = 1.0; vec2 round1 = vec2(uPx.x / uPx.y, 1.0);
      for (int i = 0; i < 40; i++) { float r = sqrt((float(i) + 0.5 + 0.4 * (n - 0.5)) / 40.0), g = float(i) * 2.39996 + n * 6.2832; vec2 u = vUv + vec2(cos(g), sin(g)) * round1 * r * max(own, uFocus.y * 0.25); float sz = zOf(textureLod(tDepth, u, 0.0).r), far = r * max(own, uFocus.y * 0.25), k = smoothstep(far * 0.7, far * 1.05 + uPx.y, sz > z ? min(own, out1(sz)) : out1(sz)); sum += textureLod(tNow, u, 0.0).rgb * k; w += k; }
      c = mix(c, sum / w, smoothstep(0.0, uPx.y * 2.0, edge)); // (the pixels along his outline are left as they are, already smooth)
    }
    c += textureLod(tBloom, vUv, 0.0).rgb * uBloom;
    vec2 q = vUv - 0.5; c *= 1.0 - 0.34 * smoothstep(0.12, 0.62, dot(q, q));
    if (uWound > 0.0) { float far = smoothstep(0.03, 0.42, dot(q, q)), k = uWound * (0.4 + 0.6 * far); c = mix(c, vec3(1.06, 0.96, 0.9) * dot(c, vec3(0.3, 0.6, 0.1)), k * 0.8) * (1.0 - 0.62 * uWound * far); } // (badly hurt: the colour goes, from the edges inwards)
    if (uNight > 0.0) { // the eye makes out little colour by the moon, and what it does it sees as blue; what a fire lights keeps its own
      float l = dot(c, vec3(0.25, 0.65, 0.1)), dim = smoothstep(0.32, 0.03, l) * (1.0 - smoothstep(0.86, 1.25, c.r / max(c.g, 1e-4))); c = mix(c, vec3(0.66, 0.9, 1.42) * l, 0.72 * dim * uNight) * (1.0 + 0.4 * dim * uNight); }
    c = filmic(c);
    c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    o = vec4(c + (n - 0.5) * (1.6 / 255.0 + 0.012 * (1.0 - c)), 1.0);
  }`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 32 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export class Post {
  constructor(renderer, { sun } = {}) {
    this.renderer = renderer; this.sun = sun; this.tick = 0; this.fresh = true; this.level = 0; this.k = 1; this.beat = 0; this.blur = true; this.dt = 1 / 60;
    this.quad = new FullScreenQuad(); this.eye = new THREE.Vector3(); this.way = new THREE.Vector3(); this.v = new THREE.Vector3(); this.size = new THREE.Vector2();
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { ...half, ...o });
    this.scene = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
    this.shade = rt({ type: THREE.UnsignedByteType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lit = rt(); this.old = [rt(), rt()]; this.down = Array.from({ length: LEVELS }, () => rt()); this.tile = rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.wide = rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const depth = { value: this.scene.depthTexture }, aux = { value: this.scene.textures[1] }, v2 = () => ({ value: new THREE.Vector2() });
    const U = this.u = { tDepth: depth, tAux: aux, uInvP: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uRange: v2(), uSun: { value: new THREE.Vector3() }, uPx: v2(), uOut: v2(), uAside: v2(), uCell: v2(), uEye: { value: this.eye }, uTick: { value: 0 },
      uToWorld: { value: new THREE.Matrix4() }, uNow: MOTION.now, uWas: MOTION.was, uHaze: { value: 0 }, uShutter: { value: 0.5 } };
    const pass = (fragmentShader, own = {}, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: fragmentShader.replace('precision highp float;', ''), uniforms: { ...U, ...own }, depthTest: false, depthWrite: false, toneMapped: false, ...more });
    const shade = (n, k) => pass(SHADE, {}, { defines: { SAMPLES: n, STEPS: k } });
    this.m = {
      shade: [shade(11, 11), shade(6, 7)], join: pass(JOIN, { tScene: { value: this.scene.textures[0] }, tShade: { value: this.shade.texture }, uShade: { value: 1 } }),
      steady: [{}, { RISE: 1 }].map((defines) => pass(STEADY, { tNow: { value: this.lit.texture }, tOld: { value: null }, uKeep: { value: 0.9 } }, { defines })),
      down: pass(DOWN, { tNow: { value: null }, uPx: v2(), uFirst: { value: 0 } }), up: pass(UP, { tNow: { value: null }, uPx: v2(), uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true }),
      tile: pass(TILE, { uPx: U.uOut }), wide: pass(SPREAD, { uPx: U.uOut, tNow: { value: this.tile.texture } }),
      finish: pass(FINISH, { uPx: U.uOut, tNow: { value: null }, tBloom: { value: this.down[0].texture }, tTile: { value: this.wide.texture }, uBloom: { value: 0.09 }, uBlur: { value: 1 }, uWound: { value: 0 }, uNight: { value: 0 }, uFocus: { value: new THREE.Vector2() }, uCrisp: { value: new THREE.Vector2(0.8, 0) } }),
    };
    this.depth = depth; this.last = new THREE.Matrix4(); this.lastEye = new THREE.Vector3(); this.lastWay = new THREE.Vector3();
  }
  /** Follows the size of the canvas, and within it that of the scene (see fine). */
  resize() {
    const { x: w, y: h } = this.renderer.getDrawingBufferSize(this.size), sw = Math.max(4, Math.round(w * this.k)), sh = Math.max(4, Math.round(h * this.k));
    if (sw !== this.sw || sh !== this.sh) { this.sw = sw; this.sh = sh; this.scene.setSize(sw, sh); this.lit.setSize(sw, sh); this.shade.setSize(Math.max(1, sw >> 1), Math.max(1, sh >> 1)); this.u.uPx.value.set(1 / sw, 1 / sh); }
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.fresh = true; const tw = Math.ceil(w / 20), th = Math.ceil(h / 20);
    for (const t of this.old) t.setSize(w, h); this.tile.setSize(tw, th); this.wide.setSize(tw, th);
    this.down.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    this.u.uOut.value.set(1 / w, 1 / h); this.u.uCell.value.set(1 / tw, 1 / th);
  }
  /** From now on the scene is drawn at so much of the screen's size each way, 0.5 to 1; the rest is made up from frame to frame. */
  fine(k) { this.k = k; const less = Math.min(1, (1 - k) * 2); this.m.finish.uniforms.uCrisp.value.set(0.9 + 0.6 * less, 0.06 + 0.2 * less); }
  /** How many dots high the scene is drawn. */
  get tall() { if (!this.sh) this.resize(); return this.sh; }
  /** A lens focused at this distance, its blur in heights of the picture (none: all is sharp). */
  /** How badly hurt the one who sees this is, 0 to 1. */
  /** By night (1) or by day (0). */
  dark(k) { this.m.finish.uniforms.uNight.value = k; }
  wound(k) { this.m.finish.uniforms.uWound.value = k; }
  focus(at = 0, much = 0) { this.m.finish.uniforms.uFocus.value.set(at, this.level ? 0 : much); }
  /** Start again: the view has jumped, and the pictures before this one are no help. */
  cut() { this.fresh = true; }
  /** On a slow machine: 1 makes do with rougher shade, 2 with none, and no blur. */
  ease(n) { this.level = n; }
  pass(mat, to) { this.renderer.setRenderTarget(to); this.quad.material = mat; this.quad.render(this.renderer); }

  /** Draws `scene`, and `over` on top of the finished picture. still: nothing has moved since the last call, let the picture settle. */
  render(scene, camera, over = null, dt = 0, still = false) {
    const r = this.renderer, U = this.u, M = this.m, P = camera.projectionMatrix; this.resize(); this.tick = (this.tick + 1) % 64;
    camera.updateMatrixWorld(); camera.getWorldDirection(this.way); this.eye.setFromMatrixPosition(camera.matrixWorld);
    if (this.eye.distanceTo(this.lastEye) > 6 || this.way.dot(this.lastWay) < 0.6) this.fresh = true;
    MOTION.now.value.multiplyMatrices(P, camera.matrixWorldInverse); if (this.fresh || still) MOTION.was.value.copy(MOTION.now.value); else MOTION.was.value.copy(this.last);
    MOTION.on.value = still || this.fresh || !(dt > 0) ? 0 : 1;
    this.last.copy(MOTION.now.value); this.lastEye.copy(this.eye); this.lastWay.copy(this.way);
    // a fraction of a pixel aside
    const small = this.sw < this.w, [jx, jy] = JITTER[this.beat++ % (small ? Math.min(32, Math.ceil(8 / this.k ** 2)) : 8)], e8 = P.elements[8], e9 = P.elements[9]; P.elements[8] += (jx * 2) / this.sw; P.elements[9] += (jy * 2) / this.sh; U.uAside.value.set(jx, jy); camera.projectionMatrixInverse.copy(P).invert();
    U.uP.value.copy(P); U.uInvP.value.copy(camera.projectionMatrixInverse); U.uToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    U.uRange.value.set(camera.near, camera.far); U.uTick.value = this.tick; U.uHaze.value = scene.fog?.density || 0; U.uSun.value.copy(this.sun).transformDirection(camera.matrixWorldInverse);
    if (dt > 0) this.dt += (Math.min(0.05, dt) - this.dt) * 0.1; U.uShutter.value = Math.min(0.75, 0.0095 / this.dt); // as long as a cine camera's, whatever the frame rate

    MIP.value[0] = Math.log2(this.k); r.setRenderTarget(this.scene); r.render(scene, camera); MIP.value[0] = 0;
    P.elements[8] = e8; P.elements[9] = e9; camera.projectionMatrixInverse.copy(P).invert();
    if (this.level < 2) this.pass(M.shade[this.level], this.shade); M.join.uniforms.uShade.value = this.level < 2 ? 1 : 0;
    this.pass(M.join, this.lit);
    const [to, from] = this.tick & 1 ? this.old : [this.old[1], this.old[0]];
    const steady = M.steady[+small]; steady.uniforms.tOld.value = from.texture; steady.uniforms.uKeep.value = this.fresh ? 0 : 0.9; if (!this.warm) { this.warm = true; for (const m of M.steady) { m.uniforms.tOld.value = from.texture; this.pass(m, to); } } /* (so that neither has to be made ready in the middle of a fight) */ this.pass(steady, to); this.fresh = false;
    // bloom: smaller and smaller, then back up, each size adding its own
    let src = to; M.down.uniforms.uFirst.value = 1;
    this.down.forEach((t, i) => { M.down.uniforms.tNow.value = src.texture; M.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.pass(M.down, t); src = t; M.down.uniforms.uFirst.value = 0; });
    const auto = r.autoClear; r.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i--) { const s = this.down[i]; M.up.uniforms.tNow.value = s.texture; M.up.uniforms.uPx.value.set(1 / s.width, 1 / s.height); M.up.uniforms.uGain.value = 0.85; this.pass(M.up, this.down[i - 1]); }
    r.autoClear = auto;
    const blur = this.blur && this.level < 2 && MOTION.on.value > 0; M.finish.uniforms.uBlur.value = blur ? 1 : 0;
    if (blur) { this.pass(M.tile, this.tile); this.pass(M.wide, this.wide); }
    M.finish.uniforms.tNow.value = to.texture; this.pass(M.finish, null);
    if (over && over.children.some((c) => c.visible)) { r.autoClear = false; const shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(over, camera); r.shadowMap.autoUpdate = shadows; r.autoClear = auto; }
  }
}
