// The land of the campaign map: a mesh of the real relief, the ground laid on it, the sea about it and the woods upon it.
// x and z are the units of the map (see data.js); y is height. Everything drawn flat on the ground (roads, rivers, borders,
// rings) comes from two pictures that mapview.js makes afresh for whatever part of the map is in sight. In the browser only.
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import heightUrl from '../assets/land_height.png?url';
import groundUrl from '../assets/land_ground.webp?url';
import masksUrl from '../assets/land_masks.webp?url';
import lakesUrl from '../assets/land_lakes.webp?url';
import reliefUrl from '../assets/land_relief.webp?url';
import SHEET from '../assets/trees.json';
import { MAP, TOWNS, PATHS, ROUTES } from './data.js';
import { RIVERS } from './rivers.js';
import { BORDERS } from './borders.js';

const W = MAP.w, H = MAP.h, N = W * H, VW = W + 1, VH = H + 1;
export const SUN = new THREE.Vector3(-0.62, 0.62, -0.42).normalize(); // from the upper left, as mapmakers have always lit their hills
/** How much ground a town takes up, by its size. */
export const TOWN_R = [5, 6.1, 7.2];

async function pixels(url, w = W, h = H) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}
function hash(i) { let t = (i + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

// what all the shaders here share: the season, the hour of the clouds, the pictures of what lies on the ground, and the edge of the map
const GLSL = /* glsl */`
  uniform sampler2D tMarks, tSigns, tMist, tNoise; uniform vec4 uRect; uniform float uTime, uYear, uMode, uFine;
  float noise1(vec2 p) { return texture2D(tNoise, p).r; }
  vec2 onRect(vec2 p) { return (p - uRect.xy) / uRect.zw; }
  float within(vec2 p) { vec2 e = min(p + 34.0, vec2(${W}.0, ${H}.0) + 34.0 - p); return smoothstep(0.0, 46.0, min(e.x, e.y) + 10.0 * (noise1(p * 0.011) - 0.5)); }
  // from the third season on, and into the first, the snow comes down: how high ground must be to lie under it
  float snowline(vec2 p) { float north = 1.0 - p.y / ${H}.0, w = uYear > 2.5 ? 1.0 : uYear < 0.5 ? 0.34 : uYear > 1.5 ? 0.2 : 0.0; return mix(13.0 - 3.5 * north, 7.6 - 13.0 * smoothstep(0.34, 0.72, north), w); }
  float cloud(vec2 p) { vec2 q = p * 0.0021 + vec2(uTime * 0.0011, uTime * 0.0004); return smoothstep(0.54, 0.74, noise1(q) * 0.72 + noise1(q * 2.9 + 0.3) * 0.28); }
  const vec3 FAR = vec3(0.105, 0.115, 0.12);
  vec3 aged(vec3 c, float seen, vec2 p) { // land nobody has word from: what an old map says of it, with mist over it
    float l = dot(c, vec3(0.3, 0.59, 0.11)), m = noise1(p * 0.006 + uTime * 0.0006) * 0.65 + noise1(p * 0.017 - uTime * 0.0009) * 0.35;
    vec3 old = mix(vec3(0.05, 0.045, 0.037), vec3(0.60, 0.52, 0.39), clamp(l * 1.75, 0.0, 1.0)); old = mix(old, c * 0.82, 0.42);
    old = mix(old, vec3(0.40, 0.41, 0.41), smoothstep(0.5, 0.82, m) * 0.5);
    return mix(old, c, seen);
  }
`;

export async function loadLand({ low = false, tick = () => Promise.resolve() } = {}) {
  const L = new THREE.TextureLoader(), get = async (url, srgb, wrap) => { const t = await L.loadAsync(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 2 : 8; return t; };
  const [lakes, hp, mp, ground, relief, grass, dry, dirt, fineNor, treeCol, treeNor] = await Promise.all([get(lakesUrl), pixels(heightUrl), pixels(masksUrl), get(groundUrl, true), get(reliefUrl), get(ASSETS.grassCol, true, true), get(ASSETS.dryCol, true, true), get(ASSETS.dirtCol, true, true), get(ASSETS.dirtNor, false, true), get(ASSETS.treesCol, true), get(ASSETS.treesNor)]);
  ground.flipY = relief.flipY = lakes.flipY = false; lakes.needsUpdate = true; relief.generateMipmaps = ground.generateMipmaps = true; ground.needsUpdate = relief.needsUpdate = true;
  await tick();

  // ---------- heights ----------
  const raw = new Float32Array(N), coast = new Float32Array(N), masks = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    raw[i] = (((hp[i * 4] << 8) + hp[i * 4 + 1]) / 65535) * 48 - 12; coast[i] = (hp[i * 4 + 2] - 128) / 8;
    masks[i * 4] = mp[i * 4]; masks[i * 4 + 1] = mp[i * 4 + 1]; masks[i * 4 + 2] = mp[i * 4 + 2]; masks[i * 4 + 3] = hp[i * 4 + 2];
  }
  // the corners of the mesh lie between the cells
  const V = new Float32Array(VW * VH), row = new Float32Array(VW * H), q = (a, b, c, d) => (9 * (b + c) - a - d) / 16, cl = (v, m) => (v < 0 ? 0 : v > m ? m : v);
  for (let y = 0; y < H; y++) for (let x = 0; x < VW; x++) row[y * VW + x] = q(raw[y * W + cl(x - 2, W - 1)], raw[y * W + cl(x - 1, W - 1)], raw[y * W + cl(x, W - 1)], raw[y * W + cl(x + 1, W - 1)]);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) V[y * VW + x] = q(row[cl(y - 2, H - 1) * VW + x], row[cl(y - 1, H - 1) * VW + x], row[cl(y, H - 1) * VW + x], row[cl(y + 1, H - 1) * VW + x]);
  // the lone sharp hill is worn down, long ridges and high ranges are not
  { const soft = V.slice(), t = new Float32Array(V.length); for (let n = 0; n < 3; n++) { for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const k = y * VW + x; t[k] = (soft[y * VW + cl(x - 1, VW - 1)] + 2 * soft[k] + soft[y * VW + cl(x + 1, VW - 1)]) / 4; } for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const k = y * VW + x; soft[k] = (t[cl(y - 1, VH - 1) * VW + x] + 2 * t[k] + t[cl(y + 1, VH - 1) * VW + x]) / 4; } }
    for (let k = 0; k < V.length; k++) { if (V[k] < 0.5) continue; const f = Math.min(1, (V[k] - 0.5) / 0.8), keep = 0.42 + 0.3 * Math.max(0, Math.min(1, (soft[k] - 5) / 5)); V[k] += (soft[k] + (V[k] - soft[k]) * keep - V[k]) * f; V[k] = 0.5 + (V[k] - 0.5) * (1 - 0.14 * f); } }
  const at = (x, z) => { x = Math.max(0, Math.min(W - 0.001, x)); z = Math.max(0, Math.min(H - 0.001, z)); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * VW + i; return u + v <= 1 ? V[k] + (V[k + 1] - V[k]) * u + (V[k + VW] - V[k]) * v : V[k + VW + 1] + (V[k + VW] - V[k + VW + 1]) * (1 - u) + (V[k + 1] - V[k + VW + 1]) * (1 - v); };
  /** The height of the ground, or of the sea. */
  const heightAt = (x, z) => Math.max(0, at(x, z));
  // a town stands on level ground of its own
  for (const t of TOWNS) {
    const r = (t.chief ? 6.6 : 5) + 0.6, out = r * 1.75, lv = Math.max(0.5, [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].reduce((s, [a, b]) => s + Math.max(0.35, at(t.x + a, t.y + b)), 0) / 5);
    for (let y = Math.ceil(t.y - out); y <= t.y + out; y++) for (let x = Math.ceil(t.x - out); x <= t.x + out; x++) {
      if (x < 0 || y < 0 || x >= VW || y >= VH) continue; const d = Math.hypot(x - t.x, y - t.y), k = y * VW + x; if (d > out || V[k] < 0.02) continue;
      const f = d < r ? 1 : 1 - (d - r) / (out - r), s = f * f * (3 - 2 * f); V[k] += (lv - V[k]) * s;
    }
    t.ground = lv;
  }
  await tick();

  // ---------- shared textures ----------
  const data = (px, w, h, linear = true) => { const t = new THREE.DataTexture(px, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = linear ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !linear; t.needsUpdate = true; return t; };
  const noise = (() => { // soft noise that repeats, and the slopes of the same for the swell of the sea
    const S = 256, f = new Float32Array(S * S), g = (n, s) => { const a = Array.from({ length: n * n }, (_, i) => hash(i * 7 + s)); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = (x / S) * n, Y = (y / S) * n, i = X | 0, j = Y | 0, u = X - i, v = Y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), p = (a0, b0) => a[((b0 + n) % n) * n + ((a0 + n) % n)]; f[y * S + x] += (p(i, j) * (1 - su) + p(i + 1, j) * su) * (1 - sv) / n ** 0.75 + (p(i, j + 1) * (1 - su) + p(i + 1, j + 1) * su) * sv / n ** 0.75; } };
    for (const [n, s] of [[4, 1], [8, 900], [16, 3100], [32, 9000], [64, 40000]]) g(n, s);
    let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const px = new Uint8Array(S * S * 4), e = (x, y) => f[((y + S) % S) * S + ((x + S) % S)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4, k = 900 / (hi - lo) * 1.6; px[o] = ((e(x, y) - lo) / (hi - lo)) * 255; px[o + 1] = cl(128 + (e(x + 1, y) - e(x - 1, y)) * k, 255); px[o + 2] = cl(128 + (e(x, y + 1) - e(x, y - 1)) * k, 255); px[o + 3] = 255; }
    const t = data(px, S, S, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const maskTex = data(masks, W, H), blank = data(new Uint8Array(4), 1, 1);
  const U = { tMarks: { value: blank }, tSigns: { value: blank }, tMist: { value: data(new Uint8Array([255, 255, 255, 255]), 1, 1) }, tNoise: { value: noise }, uRect: { value: new THREE.Vector4(0, 0, W, H) }, uTime: { value: 0 }, uYear: { value: 1 }, uMode: { value: 0 }, uFine: { value: 1 } };
  const tint = { value: blank };

  // ---------- the ground ----------
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { tTint: tint, tGround: { value: ground }, tMasks: { value: maskTex }, tLakes: { value: lakes }, tRelief: { value: relief }, tGrass: { value: grass }, tDry: { value: dry }, tDirt: { value: dirt }, tFine: { value: fineNor } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt; uniform sampler2D tTint, tGround, tMasks, tLakes, tRelief, tGrass, tDry, tDirt, tFine;\n${GLSL}
        vec4 gMarks, gSigns, gMask; vec3 gSlope; float gSnow, gRiver, gSeen;
        // the grain of a scanned ground, without its own colour
        vec3 grain(sampler2D t, vec2 p) { vec3 m = textureLod(t, vec2(0.5), 12.0).rgb; return texture2D(t, p).rgb / max(m, vec3(0.02)); }
        float slopeOf(vec2 uv) { uv.x = clamp(uv.x, 0.001, 0.999); float v = texture2D(tRelief, uv).r * 2.0 - 1.0; return sign(v) * v * v * 4.0; }`)
      .replace('#include <map_fragment>', `
        vec2 p = vAt.xz, uv = p / vec2(${W}.0, ${H}.0);
        gMask = texture2D(tMasks, uv);
        gSlope = normalize(vec3(-slopeOf(vec2(uv.x, clamp(uv.y, 0.0, 0.998) * 0.5)) * 0.86, 1.0, -slopeOf(vec2(uv.x, 0.5 + clamp(uv.y, 0.002, 1.0) * 0.5)) * 0.86));
        vec3 c = texture2D(tGround, uv).rgb; float steep = 1.0 - gSlope.y, wild = noise1(p * 0.045);
        // close to, the picture is given the grain of real ground: grass, dry grass, bare earth
        vec3 near = mix(grain(tGrass, p * 0.17), grain(tDry, p * 0.17), smoothstep(0.25, 0.6, gMask.b)), rough = grain(tDirt, p * 0.23);
        float bare = clamp(smoothstep(0.16, 0.42, steep + (wild - 0.5) * 0.18) + smoothstep(7.5, 11.0, vAt.y + (wild - 0.5) * 4.0) * 0.7, 0.0, 1.0);
        c = mix(c, mix(vec3(0.21, 0.185, 0.15), vec3(0.33, 0.255, 0.165), gMask.b), bare * 0.62);
        c *= mix(vec3(1.0), mix(near, rough, bare), 0.72 * uFine);
        c *= 0.86 + 0.3 * noise1(p * 0.021 + 0.37);
        // the year: green in spring, bleached in summer, brown in autumn
        float leafy = gMask.r * (1.0 - bare);
        c *= uYear < 0.5 ? vec3(0.93, 1.09, 0.88) : uYear < 1.5 ? vec3(1.05, 1.0, 0.9) : uYear < 2.5 ? mix(vec3(1.05, 0.95, 0.78), vec3(1.22, 0.86, 0.52), leafy * 0.8) : vec3(0.86, 0.84, 0.82);
        gSnow = smoothstep(0.0, 1.6, vAt.y - snowline(p) + (wild - 0.5) * 3.4 + (noise1(p * 0.19) - 0.5) * 1.6) * smoothstep(0.52, 0.25, steep) * step(0.05, vAt.y);
        c = mix(c, vec3(0.80, 0.83, 0.88), gSnow * 0.94);
        // whose it is
        vec4 w = texture2D(tTint, uv); float l = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(c, w.rgb * mix(0.34 + l * 2.1, 1.0, 0.25 * uMode), w.a);
        gMarks = texture2D(tMarks, onRect(p)); gSigns = texture2D(tSigns, onRect(p));
        float lake = (texture2D(tLakes, uv).r - 128.0 / 255.0) * 7.97 + (noise1(p * 1.7) - 0.5) * 0.35; gRiver = max(smoothstep(0.25, 0.8, gMarks.g) * step(0.05, vAt.y + 0.3), smoothstep(-0.12, 0.12, lake));
        c = mix(c, vec3(0.42, 0.37, 0.25), smoothstep(-0.9, -0.15, lake) * 0.55 * (1.0 - gSnow));
        c = mix(c, mix(mix(vec3(0.07, 0.15, 0.165), vec3(0.03, 0.095, 0.125), smoothstep(0.0, 2.0, lake)), vec3(0.5, 0.56, 0.6), gSnow * 0.5), gRiver * 0.93);
        c = mix(c, vec3(0.46, 0.375, 0.25) * (0.75 + 0.5 * rough.g * uFine + 0.35 * (1.0 - uFine)), gMarks.r * 0.8 * (1.0 - gRiver));
        c = mix(c, vec3(0.20, 0.15, 0.10) * rough, gMarks.b * 0.75);
        c *= 1.0 - 0.34 * cloud(p);
        gSeen = texture2D(tMist, uv).r;
        diffuseColor.rgb = c;`)
      .replace('#include <lights_fragment_maps>', '') // (the sky is for the figures and the towns; the land has light enough)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.95, 0.6, gSnow), 0.22, gRiver);')
      .replace('#include <normal_fragment_maps>', `
        vec3 fine = (texture2D(tFine, vAt.xz * 0.23).xyz * 2.0 - 1.0) * vec3(0.42, 0.42, 1.0) * uFine * (1.0 - gRiver) * (1.0 - 0.6 * gSnow);
        normal = normalize((viewMatrix * vec4(normalize(gSlope + vec3(fine.x, 0.0, fine.y)), 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight = aged(outgoingLight, gSeen, vAt.xz);
        outgoingLight = outgoingLight * (1.0 - gSigns.a) + gSigns.rgb;
        outgoingLight = mix(FAR, outgoingLight, within(vAt.xz));
        #include <opaque_fragment>`);
  };
  const terrain = new THREE.Group(), C = 50, step = low ? 2 : 1, per = C + 1, idx = (low ? [2, 5] : [1, 2]).map((s) => { const out = []; for (let y = 0; y < C; y += s) for (let x = 0; x < C; x += s) { const a = y * per + x, b = a + s, c = a + s * per, d = c + s; out.push(a, c, b, b, c, d); } return new THREE.BufferAttribute(new Uint16Array(out), 1); });
  const up = new THREE.BufferAttribute(new Int8Array(per * per * 3).map((_, i) => (i % 3 === 1 ? 127 : 0)), 3, true), chunks = [];
  for (let cy = 0; cy < H / C; cy++) for (let cx = 0; cx < W / C; cx++) {
    const pos = new Float32Array(per * per * 3); let top = -99;
    for (let y = 0; y < per; y++) for (let x = 0; x < per; x++) { const o = (y * per + x) * 3, X = cx * C + x, Y = cy * C + y, h = V[Y * VW + X]; pos[o] = X; pos[o + 1] = h; pos[o + 2] = Y; if (h > top) top = h; }
    if (top < -4) continue; // (nothing there but deep water)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', up); g.setIndex(idx[0]);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * C, top / 2 - 2, (cy + 0.5) * C), C * 0.72 + top / 2 + 4);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; terrain.add(m); chunks.push(m);
  }
  let level = 0; const coarse = (n) => { if (n === level) return; level = n; for (const m of chunks) m.geometry.setIndex(idx[n]); };
  await tick();

  // ---------- the sea ----------
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 5000).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...U, tMasks: { value: maskTex }, tTint: tint, uSun: { value: SUN } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vAt; uniform sampler2D tMasks; uniform vec3 uSun;\n${GLSL}
      void main() {
        vec2 p = vAt.xz, uv = p / vec2(${W}.0, ${H}.0); bool on = uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0;
        float d = on ? max(0.0, (128.0 / 255.0 - texture2D(tMasks, uv).a) * 31.875) : 16.0, t = uTime;
        vec2 a = texture2D(tNoise, p * 0.021 + vec2(t * 0.0032, t * 0.0021)).gb + texture2D(tNoise, p * 0.057 - vec2(t * 0.0047, -t * 0.0036)).gb + texture2D(tNoise, p * 0.16 + vec2(-t * 0.007, t * 0.009)).gb * uFine + (1.0 - uFine) * 0.5 - 1.5;
        float calm = smoothstep(0.0, 9.0, 1.0 / max(1e-4, fwidth(p.x))); vec3 n = normalize(vec3(a.x, 7.5 - 3.6 * calm, a.y)), v = normalize(cameraPosition - vAt);
        float deep = 1.0 - exp(-d * 0.24), big = noise1(p * 0.0045 + 0.2);
        vec3 c = mix(vec3(0.115, 0.26, 0.255), mix(vec3(0.022, 0.070, 0.098), vec3(0.030, 0.092, 0.115), big), deep);
        c *= uYear > 2.5 ? vec3(0.86, 0.9, 0.96) : vec3(1.0);
        float up = max(0.0, dot(n, v)), f = 0.03 + 0.5 * pow(1.0 - up, 4.0);
        c = c * (0.62 + 0.75 * max(0.0, dot(n, uSun))) + vec3(0.36, 0.45, 0.52) * f;
        float g = max(0.0, dot(n, normalize(uSun + v))); c += vec3(1.0, 0.9, 0.72) * (pow(g, 90.0) * 0.16 + pow(g, 14.0) * 0.05);
        // surf: lines of it come in and break along the shore
        float w = noise1(p * 0.13 + t * 0.004), beat = sin(d * 4.4 + t * 0.8 + w * 9.0);
        float surf = smoothstep(0.55, 0.0, d + (w - 0.5) * 0.5) * 0.55 + smoothstep(0.62, 1.0, beat) * smoothstep(1.7, 0.3, d) * (0.18 + 0.5 * w);
        c = mix(c, vec3(0.72, 0.78, 0.78), clamp(surf, 0.0, 0.8));
        c *= 1.0 - 0.26 * cloud(p);
        c = aged(c, 0.45 + 0.55 * texture2D(tMist, uv).r, p);
        vec4 s = texture2D(tSigns, onRect(p)); c = c * (1.0 - s.a) + s.rgb;
        gl_FragColor = vec4(mix(FAR, c, on ? within(p) : within(p)), on ? 0.62 + 0.38 * smoothstep(0.0, 1.5, d) : 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.frustumCulled = false; sea.renderOrder = 1;

  // ---------- the woods ----------
  // no tree stands in a road, a river, a town or on a border
  const open = new Uint8Array(N), clear = (v, r) => { for (let k = 0; k + 3 < v.length; k += 2) { const n = Math.ceil(Math.hypot(v[k + 2] - v[k], v[k + 3] - v[k + 1]) * 1.5) || 1; for (let s = 0; s <= n; s++) { const x = v[k] + ((v[k + 2] - v[k]) * s) / n, y = v[k + 1] + ((v[k + 3] - v[k + 1]) * s) / n; for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) if (a >= 0 && b >= 0 && a < W && b < H && (a + 0.5 - x) ** 2 + (b + 0.5 - y) ** 2 < r * r) open[b * W + a] = 1; } } };
  ROUTES.forEach((r, i) => { if (!r.sea) clear(PATHS[i].pts.flatMap((p) => [p.x, p.y]), 1.25); });
  for (const [w, line] of RIVERS) clear(line.split(' ').map(Number), 0.6 + w * 0.5);
  for (const [, b, line] of BORDERS) if (b !== 255) clear(line.split(' ').map(Number), 0.9);
  const VIEWS = SHEET.views, ROWS = SHEET.trees.length, BLOCK = 100, blocks = Array.from({ length: (W / BLOCK) * (H / BLOCK) }, () => []);
  const gap = low ? 1.9 : 1.25; let seed = 0;
  for (let y = 1; y < H - 1; y += gap) for (let x = 1; x < W - 1; x += gap) {
    seed += 4; const X = x + (hash(seed) - 0.5) * gap * 1.5, Y = y + (hash(seed + 1) - 0.5) * gap * 1.5, i = cl(Y | 0, H - 1) * W + cl(X | 0, W - 1);
    const wood = masks[i * 4] / 255, arid = masks[i * 4 + 2] / 255, r = hash(seed + 2);
    if (open[i] || raw[i] < 0.3 || r > Math.max(wood * 1.35 - 0.12, 0.022 * (1 - arid))) continue;
    if (TOWNS.some((t) => Math.abs(t.x - X) < 11 && Math.hypot(t.x - X, t.y - Y) < (t.chief ? 9 : 7))) continue;
    const u = hash(seed + 3), south = arid > 0.4 || Y > 480, kind = south ? (u < 0.72 ? 2 : u < 0.8 ? 1 : 3) : u < 0.72 ? 0 : u < 0.86 ? 1 : 2;
    const tall = [2.0, 1.75, 1.45, 0.95][kind] * (0.75 + 0.5 * hash(seed + 5)) * (raw[i] > 7 ? 0.8 : 1);
    blocks[((Y / BLOCK) | 0) * (W / BLOCK) + ((X / BLOCK) | 0)].push([r, X, at(X, Y) - 0.06, Y, tall * SHEET.trees[kind].frame, kind + hash(seed + 6) * 0.98, 0.8 + 0.42 * hash(seed + 7), wood, arid]);
  }
  await tick();
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), leaves = new THREE.ShaderMaterial({
    uniforms: { ...U, tCol: { value: treeCol }, tNor: { value: treeNor }, uSun: { value: SUN }, uLean: { value: 0 }, uGrow: { value: 1 } },
    vertexShader: `attribute vec4 iAt; attribute vec4 iHow; uniform float uLean, uGrow; varying vec2 vCard; varying vec3 vPick; varying vec3 vRight, vTo, vAt; varying vec4 vHow;
      uniform float uTime;
      void main() {
        vec3 to = cameraPosition - iAt.xyz; to.y = 0.0; to = normalize(to); vec3 rt = vec3(to.z, 0.0, -to.x);
        // seen from high up, a card is laid back a little to show its crown
        vec3 up = normalize(vec3(-to.x * uLean, 1.0, -to.z * uLean)); float s = iAt.w * uGrow;
        vec3 w = iAt.xyz + rt * position.x * s + up * position.y * s; w.x += sin(uTime * 1.1 + iAt.x * 0.4 + iAt.z * 0.3) * 0.022 * s * position.y * position.y;
        float turn = (atan(to.x, to.z) / 6.2831853 + fract(iHow.x) + 1.0) * ${VIEWS}.0; vPick = vec3(mod(floor(turn + 0.5), ${VIEWS}.0), floor(iHow.x), 0.0);
        vCard = vec2(position.x + 0.5, position.y); vRight = rt; vTo = to; vAt = iAt.xyz; vHow = iHow;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform sampler2D tCol, tNor; uniform vec3 uSun; varying vec2 vCard; varying vec3 vPick; varying vec3 vRight, vTo, vAt; varying vec4 vHow;\n${GLSL}
      void main() {
        vec2 px = vCard * 384.0; float lod = clamp(0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))) - 0.7, 0.0, 5.5);
        vec2 at = vec2((vPick.x + clamp(vCard.x, 0.01, 0.99)) / ${VIEWS}.0, (${ROWS - 1}.0 - vPick.y + clamp(vCard.y, 0.01, 0.99)) / ${ROWS}.0);
        vec4 c = textureLod(tCol, at, lod); if (c.a * (1.0 + lod * 0.24) < 0.4) discard;
        vec3 t = textureLod(tNor, at, max(0.0, lod - 1.0)).xyz * 2.0 - 1.0, n = normalize(vRight * t.x + vec3(0.0, t.y + 0.62, 0.0) + vTo * t.z);
        vec3 k = c.rgb * 2.05 * vHow.y; float north = 1.0 - vAt.z / ${H}.0;
        k = mix(k, k * vec3(0.72, 0.86, 0.74), smoothstep(5.0, 9.0, vAt.y) * 0.7 + 0.35 * north); // darker woods up in the hills and in the north
        float turns = smoothstep(0.35, 0.6, north) * (1.0 - smoothstep(0.4, 0.7, vHow.w)), h = fract(vHow.x * 7.3);
        if (uYear > 1.5 && uYear < 2.5) k = mix(k, dot(k, vec3(0.35, 0.5, 0.15)) * mix(vec3(2.1, 1.05, 0.28), vec3(1.7, 1.35, 0.45), h), turns * step(0.22, h) * 0.9);
        if (uYear > 2.5) k = mix(k, dot(k, vec3(0.35, 0.5, 0.15)) * vec3(1.15, 1.0, 0.86), turns * 0.75);
        float snow = smoothstep(0.0, 2.0, vAt.y - snowline(vAt.xz) + 1.2); k = mix(k, vec3(0.74, 0.78, 0.84), snow * smoothstep(0.2, 0.9, t.y + 0.3) * 0.6);
        vec3 lit = k * (vec3(1.0, 0.93, 0.8) * max(0.0, dot(n, uSun)) * 1.12 + mix(vec3(0.19, 0.17, 0.13), vec3(0.33, 0.38, 0.44), 0.5 + 0.5 * n.y) * (0.42 + 0.58 * vCard.y));
        lit *= 1.0 - 0.34 * cloud(vAt.xz);
        lit = aged(lit, texture2D(tMist, vAt.xz / vec2(${W}.0, ${H}.0)).r, vAt.xz);
        gl_FragColor = vec4(mix(FAR, lit, within(vAt.xz)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const woods = new THREE.Group();
  blocks.forEach((list, b) => {
    if (!list.length) return;
    list.sort((p, r) => p[0] - r[0]); // (the ones that would stand anywhere first, so that a thinned wood keeps its shape)
    const g = new THREE.InstancedBufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position);
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => [t[1], t[2], t[3], t[4]])), 4)); g.setAttribute('iHow', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => [t[5], t[6], t[7], t[8]])), 4));
    g.instanceCount = list.length; const bx = (b % (W / BLOCK) + 0.5) * BLOCK, by = (((b / (W / BLOCK)) | 0) + 0.5) * BLOCK;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(bx, 4, by), BLOCK * 0.75); const m = new THREE.Mesh(g, leaves); m.userData.all = list.length; woods.add(m);
  });
  const count = blocks.reduce((n, l) => n + l.length, 0);

  /** How much of the ground about a point is under the plough, 0 to 1. */
  const tilled = (x, z) => { const X = cl(Math.round(x), W - 1), Y = cl(Math.round(z), H - 1), i = Y * W + X; return X > 0 && Y > 0 && coast[i] > 1.2 ? masks[i * 4 + 1] / 255 : 0; };
  return {
    thin: 1, tilled, terrain, sea, woods, uniforms: U, heightAt, trees: count, ground,
    setTint(px) { tint.value.dispose?.(); tint.value = data(px, W, H); },
    setMist(px, w, h) { U.tMist.value.dispose(); U.tMist.value = data(px, w, h); },
    /** k: how many pixels of the screen a unit takes; lean: how far the cards of the trees lie back. */
    look(k, lean) {
      coarse(k < 3.4 ? 1 : 0); U.uFine.value = Math.max(0, Math.min(1, (k - 2.2) / 3)); leaves.uniforms.uLean.value = lean;
      const share = k < 2.4 ? 0.5 : k < 3.4 ? 0.75 : 1; leaves.uniforms.uGrow.value = k < 2.4 ? 1.45 : k < 3.4 ? 1.2 : 1;
      for (const m of woods.children) m.geometry.instanceCount = Math.ceil(m.userData.all * share * this.thin);
    },
  };
}
