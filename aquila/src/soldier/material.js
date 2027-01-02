import { BOUNCE, WET, BREEZE, FROST } from '../world/bounce.js';
import { MOTION } from '../render/chunks.js';
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { tileUV } from './atlas.js';

let maps;
export async function loadSoldierMaps(urls = ASSETS) {
  if (maps) return maps;
  const L = new THREE.TextureLoader();
  const [col, nor, orm, faces, skin] = await Promise.all([urls.atlasCol, urls.atlasNor, urls.atlasOrm, urls.facesCol, urls.skinCol].map((f) => L.loadAsync(f)));
  col.colorSpace = faces.colorSpace = skin.colorSpace = THREE.SRGBColorSpace;
  for (const t of [col, nor, orm, faces, skin]) { t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  maps = { col, nor, orm, faces, skin };
  return maps;
}

/**
 * Where loose cloth and hair have blown to, in metres: w how loose it is there, fwd which way he faces, wind the breeze (x, z, seconds),
 * pace how fast he goes (0 to 1), own a number of his own so that no two flutter together.
 */
export const LOOSE_CLOTH = `
  float looseOf(float h) { return max(0.0, fract(h + 0.02) - 0.02) / 0.45; }
  float capeOf(float h) { return step(9.5, h) * step(h, 10.9); }
  // on a ladder he has his cloak gathered up over his right shoulder, clear of his legs (up: how far, 0 to 1)
  vec3 gathered(vec3 p, float h, float up) {
    if (up < 0.01 || capeOf(h) < 0.5) return vec3(0.0);
    float w = looseOf(h), k = smoothstep(0.02, 0.55, w) * up;
    return vec3((-0.05 + p.x * 0.34) - p.x, w * 0.46, 0.05 * w) * vec3(k, up, up);
  }
  // how a cloak lies as it streams out behind: in long folds, no two parts of the hem alike, the sides hanging lower than the middle and drawn in
  vec3 billow(vec3 p, float w, float T, float pace, float own) {
    float across = clamp(p.x / 0.27, -1.3, 1.3), up = w * w * (0.25 + 0.75 * pace);
    float fold = sin(across * 5.2 + own * 1.9 - w * 2.2 + T * 2.6) + 0.5 * sin(across * 9.5 - own + w * 3.1 - T * 4.3);
    return vec3(-p.x * 0.3 * up, (0.045 * fold - 0.13 * across * across * pace) * up, (0.075 * sin(across * 3.4 + own * 2.3 + T * 3.1) + 0.035 * fold) * up);
  }
  vec3 looseTo(float w, vec3 fwd, vec3 wind, float pace, float own, float cape) {
    float T = wind.z, side = sin(T * 5.2 + own - w * 5.0) + 0.45 * sin(T * 7.3 + own * 2.7 - w * 9.0), beat = sin(T * 10.4 - w * 5.0 + own * 1.7);
    float gust = 0.55 + 0.45 * sin(T * 0.83 + own * 0.35);
    vec3 d = -fwd * pace * (0.72 + 0.22 * beat) + vec3(wind.x, 0.0, wind.y) * gust * (1.0 - 0.7 * pace) + vec3(fwd.z, 0.0, -fwd.x) * side * (0.1 + 0.2 * pace);
    if (cape > 0.5) { float back = dot(d, -fwd); d += fwd * max(0.0, -back) * 0.85; d *= w * (0.3 + 0.42 * pace); d.y += dot(d, d) * (0.9 + 0.5 * pace) + w * 0.09 * pace * (beat + 0.5); return d; } // (never blown forward through his back)
    d *= w * 0.25; d.y += dot(d, d) * 1.6 + w * w * 0.05 * pace * (beat + 0.6); return d;
  }`;
/** Shrinks away the gear a man is not using: `stow` is 1 with his sword sheathed (or his spear gone), 2 with his shield slung, 3 with both; 4 more with a spearman's sword drawn. 10: he has thrown it all down; 20: nothing but what he threw down. */
const OTHERS = (stow) => `(${stow} > 15.0 ? step(0.5, held) * step(held, 2.5) : ${stow} > 8.0 ? step(held, 0.5) : held < 0.5 ? 1.0 : held < 1.5 ? step(mod(${stow}, 2.0), 0.5) : held < 2.5 ? step(mod(${stow}, 4.0), 1.5) : held < 3.5 ? step(0.5, mod(${stow}, 2.0)) : held < 4.5 ? step(1.5, mod(${stow}, 4.0)) : held < 5.5 ? step(3.5, ${stow}) : step(${stow}, 3.5))`;
// (32 and over: the player has his cavalry spear in his hand; what is left after taking 32 away says how he carries the rest)
// (and 64: his bow)
// (12: he had a standard, and has dropped it; the rest of him is as it was)
export const STOWED = (stow) => `(held > 9.5 ? (${stow} == 20.0 || (${stow} == 12.0 && held > 10.5) ? 0.0 : 1.0) : held > 8.5 ? step(${stow}, 63.5) : held > 7.5 ? step(63.5, ${stow}) : held > 6.5 ? step(31.5, mod(${stow}, 64.0)) : ${OTHERS(`(${stow} == 12.0 ? 0.0 : mod(${stow}, 32.0))`)})`;

// Smooth random blotches in space, 0 to 1. They are asked for a dozen times over for every dot of a man, so they lie ready in a small block of
// random numbers (one look at it does); soilFine works them out afresh, for what is seen so close that the block's own steps would show.
const BLOCK = 32, soilBlock = { value: null };
function makeSoil() {
  if (soilBlock.value) return soilBlock;
  const d = new Uint16Array(BLOCK ** 3); let s = 20011; for (let i = 0; i < d.length; i++) { s = (s * 48271) % 2147483647; d[i] = THREE.DataUtils.toHalfFloat(s / 2147483647); }
  const t = new THREE.Data3DTexture(d, BLOCK, BLOCK, BLOCK); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 2; t.needsUpdate = true;
  soilBlock.value = t; return soilBlock;
}
const SOIL = `
  uniform mediump sampler3D tSoil;
  float soil(vec3 p) { vec3 i = floor(p), f = p - i; return textureLod(tSoil, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${BLOCK.toFixed(1)}, 0.0).r; }
  float soilAt(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float soilFine(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(soilAt(i), soilAt(i + vec3(1, 0, 0)), f.x), mix(soilAt(i + vec3(0, 1, 0)), soilAt(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(soilAt(i + vec3(0, 0, 1)), soilAt(i + vec3(1, 0, 1)), f.x), mix(soilAt(i + vec3(0, 1, 1)), soilAt(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

// What campaigning has done to a man and his kit, no two alike (vOwn is a number of his own): his skin is browned by the sun, his tunic faded, with a
// border or a check woven into it; the paint of his shield is chipped and scored, his bronze tarnished. `dull` is how far his metal has lost its shine.
const LIVED_IN = `
  { vec2 tl = floor(vMapUv * 4.0), lo = fract(vMapUv * 4.0); bool mine = vSkin.z < 0.5 && vFace.z < 0.5; float seen = length(vViewPosition), o2 = fract(vOwn * 7.31), o3 = fract(vOwn * 23.7), close = smoothstep(30.0, 12.0, seen);
    float broad = soil(vRest * 3.1 + vOwn * 40.0), mid = soil(vRest * 11.0 + vOwn * 30.0), lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    if (!mine && vSkin.z > 0.5) { // hair on his chest, belly and forearms; and some of the bare-chested ones go into battle painted
      float arm = smoothstep(0.42, 0.5, abs(vRest.x)) * smoothstep(0.72, 0.66, abs(vRest.x)), breast = step(0.02, vRest.z) * smoothstep(0.13, 0.05, abs(vRest.x)) * smoothstep(1.02, 1.12, vRest.y) * smoothstep(1.43, 1.36, vRest.y) * smoothstep(0.02, 0.16, 0.03 + max(0.0, vRest.y - 1.17) * 0.9 + 0.09 * smoothstep(0.03, 0.01, abs(vRest.x)));
      float strand = soil(vec3(vRest.x * 260.0, vRest.y * 90.0, vRest.z * 260.0)); diffuseColor.rgb *= 1.0 - (0.5 * breast * smoothstep(0.25, 0.7, o3) + 0.2 * arm) * smoothstep(0.3, 0.75, strand * 0.75 + mid * 0.35) * uWorn;
      if (o2 > 0.72 && uWorn > 0.5 && vTint.b > 0.2) { vec2 q = vec2(atan(vRest.x, vRest.z) * 0.13, vRest.y) * 9.0; q += 0.8 * vec2(sin(q.y * 1.7 + vOwn * 20.0), cos(q.x * 1.9 + vOwn * 9.0)); float coil = abs(sin(length(fract(q * 0.5) - 0.5) * 22.0 + atan(fract(q.y * 0.5) - 0.5, fract(q.x * 0.5) - 0.5))), on = step(vRest.y, 1.44) * step(1.02, vRest.y) + step(0.24, abs(vRest.x)) * step(abs(vRest.x), 0.44);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.09, 0.17), smoothstep(0.5, 0.95, coil) * min(1.0, on) * smoothstep(0.42, 0.7, soil(vRest * 5.0 + vOwn * 70.0)) * (0.55 + 0.45 * strand) * 0.42); }
    }
    if (!mine) diffuseColor.rgb *= mix(mix(vec3(0.9, 0.8, 0.73), vec3(0.6, 0.47, 0.385), o2 * uWorn), vec3(0.92, 0.7, 0.62), smoothstep(0.55, 0.85, mid) * 0.35) * (0.88 + 0.2 * broad);
    else if (tl.x > 2.5 && tl.y > 2.5) { // cloth
      bool red = vTint.r > 2.3 * vTint.g; vec3 c = mix(diffuseColor.rgb, vec3(lum) * vec3(1.08, 1.0, 0.86), (0.12 + 0.3 * o2) * uWorn) * mix(1.0, (0.62 + 0.62 * broad) * (0.9 + 0.24 * o3), uWorn);
      float ring = atan(vRest.x, vRest.z), body = step(abs(vRest.x), 0.24);
      if (!red && o3 > 0.42 && uWorn > 0.5) { // a check, or stripes
        vec2 q = vec2(ring * (o2 > 0.5 ? 3.4 : 2.2), vRest.y * (o2 > 0.5 ? 13.0 : 8.0)), w = fwidth(q) + 0.02, d = abs(fract(q) - 0.5); vec2 b = smoothstep(0.15 + w, 0.15 - w, d) * body * (1.0 - smoothstep(0.25, 0.6, w));
        if (o3 > 0.8) b.x = 0.0; else if (o3 > 0.68) b.y = 0.0; c *= 1.0 - 0.42 * b.x; c = mix(c, c * 0.55 + vec3(lum) * vec3(0.75, 0.62, 0.36) * 0.5, b.y * 0.75);
      }
      if (vWear.z > 0.5) { body = 0.0; c = mix(diffuseColor.rgb, vec3(lum) * vec3(1.08, 1.0, 0.86), 0.25 * o3 * uWorn) * (0.7 + 0.5 * broad) * mix(1.0, 0.8 + 0.35 * o2, uWorn); }
      float hem = vRest.y < 0.78 ? abs(vRest.y - 0.694) : abs(vRest.y - 0.826), cuff = abs(abs(vRest.x) - 0.326) + vWear.z, fw = fwidth(vRest.y) + 0.002;
      float edge = max(smoothstep(0.013 + fw, 0.013 - fw, hem) * body, smoothstep(0.008 + fw, 0.008 - fw, cuff)); if (vOwn > 0.4) c = mix(c, o2 < 0.4 ? vec3(0.42, 0.34, 0.2) : o2 < 0.7 ? vec3(0.07, 0.05, 0.05) : vec3(0.36, 0.25, 0.07), edge * 0.8 * uWorn);
      diffuseColor.rgb = c * (1.0 - 0.3 * uWorn * smoothstep(1.36, 1.44, vRest.y) * (0.5 + mid)); // sweat at the neck
    } else if (tl.y < 0.5 && tl.x > 1.5) { // painted shields
      vec3 c = mix(diffuseColor.rgb, vec3(lum) * vec3(1.15, 1.0, 0.82), (0.1 + 0.32 * o2) * uWorn) * mix(1.0, 0.66 + 0.42 * o3, uWorn) * (0.84 + 0.34 * broad);
      vec2 s1 = vec2(lo.x * 0.8 + lo.y * 0.6, lo.y * 0.8 - lo.x * 0.6), s2 = vec2(lo.x * 0.9 - lo.y * 0.44, lo.y * 0.9 + lo.x * 0.44); float rim = min(min(lo.x, 1.0 - lo.x), min(lo.y, 1.0 - lo.y));
      float cut = max(smoothstep(0.8, 0.88, soil(vec3(s1 * vec2(4.0, 90.0), vOwn * 90.0))), smoothstep(0.82, 0.9, soil(vec3(s2 * vec2(70.0, 3.0), vOwn * 50.0 + 9.0)))) * close;
      float chip = smoothstep(0.7, 0.76, soil(vec3(lo * 13.0, vOwn * 60.0)) * 0.55 + soil(vec3(lo * 41.0, vOwn * 30.0)) * 0.35 + 0.22 * smoothstep(0.09, 0.0, rim) + 0.08 * o2);
      c = mix(c, vec3(0.26, 0.18, 0.11) * (0.6 + 0.7 * mid), max(chip * 0.85, cut * 0.7) * uWorn); diffuseColor.rgb = c * (1.0 - 0.35 * uWorn * smoothstep(0.35, 0.0, lo.y) * (0.4 + mid));
    } else if (tl.x > 2.5 && tl.y == 1.0) { // bare boards: each its own shade, a dark seam between, and the grain not too loud
      float row = lo.y * 6.0 + vOwn * 3.0, seam = abs(fract(row) - 0.5), fw = fwidth(row) + 0.01, shade = soilAt(vec3(floor(row), vOwn * 40.0, 3.0)); vec3 plain = mix(diffuseColor.rgb, vec3(0.085, 0.056, 0.034) * max(vTint, vec3(0.2)), 0.55 * uWorn);
      diffuseColor.rgb = mix(plain, vec3(dot(plain, vec3(0.3, 0.55, 0.15))) * vec3(1.12, 1.0, 0.84), 0.3 * uWorn) * mix(1.0, 0.72 + 0.45 * shade, uWorn) * (0.85 + 0.3 * broad) * (1.0 - 0.55 * uWorn * smoothstep(0.47 - fw, 0.5, seam) * smoothstep(0.6, 0.15, fw)); }
    else if ((tl.x < 0.5 && tl.y == 1.0) || (tl.x > 1.5 && tl.y == 2.0)) { // bronze and steel
      float worn = mid * 0.6 + soil(vRest * 31.0 + vOwn * 9.0) * 0.4, off = smoothstep(0.62, 0.34, worn) * uWorn; dull = off * 0.3 + 0.12 * o2 * uWorn;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), tl.x < 0.5 ? 0.3 * uWorn : 0.0) * mix(1.0, 0.45, off) * mix(1.0, 0.78, uWorn * (tl.x < 0.5 ? 1.0 : 0.3 * o3)) * mix(vec3(1.0), vec3(1.15, 0.88, 0.66), off * (tl.x < 0.5 ? 0.0 : 0.5 * o3));
    }
  }`;

// A horse's hide, worked out from the place on the animal. Its legs, muzzle and ears take the colour of its mane, as a
// bay's do; greys are dappled; and `mark` says which feet are white and whether there is a star or a blaze on the face.
// `relief` (in the model's units) is what stands up from it and lies in it that the model leaves out: muscles, nostrils, lips, the folds about the eyes.
const SEAMS = `
float seam(vec2 p, vec2 a, vec2 b, float w) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), r = length(p - a - d * t) / w, e = 2.0 * t - 1.0; return exp(-r * r) * (1.0 - 0.8 * e * e * e * e); }`;
const COAT = `
  float relief = 0.0, bare = 0.0, pit = 0.0; // (pit: how far down a hole it lies, where no light comes)
  if (vHide > 0.5) {
    vec3 h = vRest; float fur = soil(h * vec3(46.0, 13.0, 34.0)), broad = soil(h * 1.9 + 3.0), side = abs(h.x), fine = 1.0 - smoothstep(0.012, 0.045, length(fwidth(h)));
    vec3 coat = mix(vec3(dot(vHideC, vec3(0.3, 0.59, 0.11))), vHideC, 0.86) * 0.86 * (0.84 + 0.32 * broad) * (0.9 + 0.2 * fur);
    float pale = smoothstep(0.16, 0.34, vHideC.g) * (1.0 - smoothstep(0.1, 0.3, vHideC.r - vHideC.b));
    float dapple = smoothstep(0.32, 0.62, soil(h * 5.2) * 0.75 + soil(h * 11.0) * 0.25);
    coat *= mix(1.0, 0.62 + 0.55 * dapple, pale * smoothstep(1.5, 2.2, h.y) * smoothstep(2.6, 1.6, h.z));
    coat *= 1.0 + 0.28 * smoothstep(2.35, 1.95, h.y) * smoothstep(1.5, 1.8, h.y); // paler under the belly
    float down = dot(vec2(h.y - 4.35, h.z - 2.5), vec2(-0.644, 0.765)), head = step(2.25, h.z) * step(3.25, h.y), nose = head * smoothstep(0.92, 1.16, down);
    float points = max(max(smoothstep(1.75, 0.95, h.y + (broad - 0.5) * 0.5) * 0.86, nose * 0.8), smoothstep(4.45, 4.8, h.y) * 0.7);
    coat = mix(coat, vManeC * (0.8 + 0.5 * fur), points);
    float mark = floor(vMark + 0.5), face = mod(mark, 4.0), feet = floor(mark / 4.0), foot = (h.x > 0.0 ? 1.0 : 0.0) + (h.z > 0.3 ? 2.0 : 0.0);
    float white = mod(floor(feet / exp2(foot)), 2.0) * smoothstep(0.05, -0.05, h.y - 0.62 - foot * 0.09 + (soil(h * 9.0) - 0.5) * 0.35);
    float brow = smoothstep(-0.04, 0.03, h.y - 3.62 - (3.4 - h.z) * 1.02 + (soil(h * 12.0) - 0.5) * 0.07) * step(2.7, h.z), edge = (soil(h * 14.0) - 0.5) * 0.07;
    if (face > 2.5) white = max(white, brow * smoothstep(0.02, -0.02, side - 0.085 + 0.034 * down + 0.02 * soil(h * 4.0) + edge) * step(h.y, 4.42));
    else if (face > 1.5) white = max(white, brow * smoothstep(0.02, -0.02, length(vec2(side, (h.y - 4.28) * 0.8)) - 0.075 + edge));
    coat = mix(coat, vec3(0.5, 0.475, 0.43) * (0.8 + 0.25 * fur), white);
    if (fine > 0.0) {
      vec2 p = h.yz; float deep = 0.0, skull = smoothstep(2.2, 2.36, h.z) * smoothstep(3.2, 3.34, h.y); vec3 dark = mix(vec3(0.021, 0.016, 0.014), coat, 0.16);
      if (skull > 0.0) {
        // the eye: dark bare skin about it, a fold above, and the bone that runs from under it down the cheek
        vec3 e = vec3(side, p) - vec3(0.279, 4.135, 2.925); float along = dot(e, vec3(-0.3, -0.42, 0.86)), up = dot(e.yz, vec2(0.9, 0.44)), ring = length(vec2(along / 1.3, up)), out1 = smoothstep(0.1, 0.17, side);
        bare = smoothstep(0.083, 0.052, ring + (soil(h * 30.0) - 0.5) * 0.012) * out1; pit = 0.55 * bare; float fold = exp(-pow((ring - 0.112) / 0.012, 2.0)) * smoothstep(0.0, 0.06, up) * out1; relief -= 0.007 * fold; deep += 0.3 * fold;
        relief += (0.016 * seam(p, vec2(4.0, 2.83), vec2(3.8, 3.1), 0.042) - 0.014 * seam(p, vec2(3.92, 2.82), vec2(3.71, 3.08), 0.06)) * out1;
        relief += 0.02 * seam(p, vec2(4.27, 2.93), vec2(4.2, 2.8), 0.05) * out1 - 0.012 * seam(p, vec2(4.33, 2.76), vec2(4.27, 2.68), 0.075) * out1;
        relief -= 0.02 * seam(p, vec2(4.2, 2.46), vec2(3.72, 2.42), 0.07); // behind the jaw
        // the nostril: a comma, open below and drawn out above, with a rim to it
        vec2 q = p - vec2(3.635, 3.378); q = vec2(q.x * 0.94 - q.y * 0.34, q.x * 0.34 + q.y * 0.94); q.y += 5.0 * q.x * q.x - 0.012; float hole = length(vec2(q.x / 0.066, q.y / (0.034 - 0.2 * q.x))), here = smoothstep(0.06, 0.095, side);
        float open = smoothstep(1.06, 0.78, hole) * here; relief -= 0.03 * smoothstep(1.3, 0.5, hole) * here; relief += 0.01 * exp(-pow((hole - 1.6) / 0.4, 2.0)) * here; pit = max(pit, 0.94 * open);
        // the lips, and where they part
        float part = p.x - (3.452 + 0.6 * (3.345 - p.y) - 0.5 * (3.345 - p.y) * (p.y - 3.16)), lip = step(3.15, p.y) * smoothstep(0.06, 0.09, side), line = exp(-pow(part / 0.011, 2.0)) * lip;
        relief -= 0.008 * line; relief += 0.01 * exp(-pow((abs(part) - 0.034) / 0.024, 2.0)) * lip; deep += 0.75 * line; pit = max(pit, 0.8 * line);
        float skin1 = max(bare, max(smoothstep(1.7, 1.15, hole) * here, max(nose * smoothstep(1.08, 1.2, down), exp(-pow(part / 0.03, 2.0)) * lip * 0.8))); bare = skin1;
        coat = mix(coat, dark * (0.8 + 0.5 * fur), skin1 * 0.72 * (1.0 - 0.75 * white)); coat = mix(coat, vec3(0.006, 0.003, 0.003), open);
        relief += (soil(h * 34.0) - 0.5) * 0.004 * nose; // (creased at the muzzle)
      }
      if (skull < 1.0) {
        // under the skin: the groove down the neck, the shoulder blade and the arm behind it, the flank, the thigh, ribs, and the tendons of the legs
        float neck = seam(p, vec2(3.72, 2.3), vec2(2.72, 1.62), 0.085), blade = seam(p, vec2(3.52, 1.16), vec2(2.68, 1.66), 0.075), arm = seam(p, vec2(3.3, 0.72), vec2(2.42, 0.98), 0.085), chest = seam(p, vec2(2.55, 1.2), vec2(2.3, 0.82), 0.07);
        float flank = seam(p, vec2(3.02, -0.62), vec2(2.34, -0.6), 0.09), thigh = seam(p, vec2(3.25, -1.18), vec2(2.1, -1.42), 0.075), hip = seam(p, vec2(3.34, -0.55), vec2(2.86, -1.0), 0.1);
        float ribs = (sin(p.y * 34.0 + p.x * 5.0) * 0.5) * smoothstep(-0.6, -0.25, p.y) * smoothstep(0.62, 0.3, p.y) * smoothstep(2.2, 2.45, p.x) * smoothstep(3.2, 2.9, p.x), shin = smoothstep(1.35, 1.15, p.x) * smoothstep(0.42, 0.6, p.x);
        float cuts = min(1.0, neck * 0.8 + blade * 0.8 + arm + chest * 0.7 + flank + thigh * 0.9 + hip * 0.6) * smoothstep(0.1, 0.24, side); relief = mix(0.004 * ribs - 0.036 * cuts + 0.03 * (soil(h * 3.4 + 7.0) - 0.5) * smoothstep(1.4, 2.0, p.x), relief, skull); deep = mix(0.22 * cuts, deep, skull); // (and nothing on him is quite even)
      }
      relief *= fine; pit *= fine; coat *= 1.0 - deep * fine;
    }
    diffuseColor.rgb = coat;
  }`;
const MUSCLED = `
      if (vHide > 0.5 && relief != 0.0) {
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), across = cross(dy, normal), down = cross(normal, dx); float det = dot(dx, across);
        vec2 slope = vec2(dFdx(relief), dFdy(relief)) * 0.42;
        normal = normalize(abs(det) * normal - sign(det) * (slope.x * across + slope.y * down));
      }`;

// An elephant's: grey, dusty along the back, and creased all over, in rings round the trunk and a net of cracks elsewhere. What a point is
// made of comes in the same number as "hide" does: 1 for hide, less for ivory, and less again for an eye or a hair of the tail.
const ELEPHANT = `
  float crease = 0.0;
  if (vHide > 0.87) {
    vec3 h = vRest; float broad = soilFine(h * 1.7 + 2.0), mid = soilFine(h * 6.3 + 5.0), grain = soilFine(h * 41.0), nose = smoothstep(1.98, 2.14, h.z) * smoothstep(2.42, 2.2, h.y);
    // (each net of cracks lies across the last, so that none of them runs with the axes)
    vec3 warp = h + 0.09 * vec3(soilFine(h * 4.0), soilFine(h * 4.0 + 7.0), soilFine(h * 4.0 + 13.0)), p1 = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * warp, p2 = mat3(0.7, -0.5, 0.51, 0.71, 0.55, -0.44, -0.06, 0.67, 0.74) * warp;
    float a = abs(2.0 * (0.65 * soilFine(p1 * 23.0) + 0.35 * soilFine(p2 * 47.0)) - 1.0), b = abs(2.0 * (0.65 * soilFine(p2 * 37.0 + 9.0) + 0.35 * soilFine(p1 * 71.0)) - 1.0), c = abs(2.0 * soilFine(p1 * 83.0 + 4.0) - 1.0);
    float net = max(0.8 * smoothstep(0.17, 0.0, a), max(0.7 * smoothstep(0.17, 0.0, b), 0.4 * smoothstep(0.3, 0.0, c))), rings = pow(abs(sin(h.y * 46.0 + 1.6 * soilFine(h * 7.0))), 7.0);
    crease = mix(net, max(rings, 0.4 * net), nose) * (1.0 - smoothstep(0.0025, 0.011, length(fwidth(vRest))));
    vec3 coat = vHideC * vec3(1.04, 1.0, 0.95) * (0.78 + 0.42 * broad) * (0.86 + 0.28 * mid) * (0.93 + 0.14 * grain);
    coat = mix(coat, vec3(0.2, 0.155, 0.112), (0.18 + 0.4 * smoothstep(1.7, 2.8, h.y)) * smoothstep(0.35, 0.75, mid * 0.6 + broad * 0.4));
    coat *= 1.0 - 0.34 * crease;
    float hind = step(h.z, 0.0); vec2 f = vec2(abs(h.x) - mix(0.4, 0.38, hind), h.z - mix(0.83, -0.9, hind)); float way = atan(f.x, f.y), nail = smoothstep(0.36, 0.3, abs(fract(way * 1.55 + 0.5) - 0.5)) * step(abs(way), 1.35) * smoothstep(0.155, 0.135, h.y) * smoothstep(0.015, 0.035, h.y);
    coat = mix(coat, vec3(0.17, 0.138, 0.1) * (0.8 + 0.3 * mid), nail * 0.8);
    diffuseColor.rgb = coat;
  } else if (vHide > 0.62) diffuseColor.rgb = vec3(0.27, 0.205, 0.115) * (0.72 + 0.4 * soilFine(vRest * vec3(30.0, 30.0, 9.0)));
  else if (vHide > 0.37) diffuseColor.rgb = vec3(0.016, 0.011, 0.008);`;
const RUCKED = `
      if (crease > 0.0 || vHide > 0.87) {
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), across = cross(dy, normal), down = cross(normal, dx); float det = dot(dx, across);
        vec2 slope = -vec2(dFdx(crease), dFdy(crease)) * 0.0021;
        normal = normalize(abs(det) * normal - sign(det) * (slope.x * across + slope.y * down));
      }`;

// The upper lid drawn down over the painted eye, `c` of the way: 1 is shut. The shapes are those of upper() and lower() in tools/eyes.mjs, in
// pixels of a 1024-pixel face; the lid takes its colour from the skin just above the eye. How far down rides with the face's number (see lidded).
const LIDS = `
float lids(inout vec3 col, float c) {
  vec2 q = vec2(fract(vFace.x * 4.0), 1.0 - fract(vFace.y * 2.0)) * 1024.0; bool left = q.x < 516.0;
  float t = left ? (q.x - 446.0) / 29.0 : (586.0 - q.x) / 29.0, y = q.y - 293.0; if (abs(t) > 1.0 || abs(y) > 24.0) return 0.0;
  float in1 = min(1.0, (1.0 - abs(t)) * 8.0), up = 0.5 + 1.25 * (t + 1.0) - 13.0 * (1.0 - pow(abs(t + 0.05), 2.3)) * in1, lo = 0.5 + 1.25 * (t + 1.0) + 8.0 * (1.0 - pow(abs(t - 0.05), 2.2)) * in1;
  float rim = mix(up, lo + 0.6, c), on = smoothstep(up - 4.0, up - 2.5, y) * (1.0 - smoothstep(rim - 0.5, rim + 0.5, y)); 
  float row = 293.0 + up - 5.5 - 3.0 * (y - up) / max(4.0, lo - up); vec2 from = vec2(vFace.x, vFace.y + (q.y - row) / 2048.0);
  vec3 skin = textureLod(faceMap, from, 1.0).rgb * (0.9 + 0.1 * smoothstep(up - 3.0, up + 5.0, y));
  float lash = (1.0 - smoothstep(0.6, 2.2, abs(y - rim))) * smoothstep(0.1, 0.5, c);
  col = mix(mix(col, skin, on), vec3(0.035, 0.02, 0.014), lash * 0.8); return on;
}`;
/** Between the camera (which every man knows) and `at`, whoever stands in the way is seen through. at.w: how far; tick: a number that changes with each frame, if frames are added up. */
export const CLEAR = { at: { value: new THREE.Vector4(0, 0, 0, 0) }, tick: { value: 0 } };
/** The number of a face with its lids so far down and its mouth so far open (each 0 to 1), as the shader wants it. */
export const lidded = (face, lid, mouth = 0) => face + 0.9 * Math.max(0, Math.min(1, lid)) + 16 * Math.round(15 * Math.max(0, Math.min(1, mouth)));
/** Drops his jaw. face: his face's number, as above; how far each point goes with the jaw is kept, below nought, where the second colour would be (see jawOf in parts.js). */
export const JAW = `
void openMouth(inout vec3 p, inout vec3 n, float face, float with1) {
  if (with1 >= 0.0 || face < 16.0) return;
  float a = floor(face / 16.0) / 15.0 * -0.34 * with1, c = cos(a), s = sin(a); vec2 q = p.yz - vec2(1.668, 0.018);
  p.yz = vec2(c * q.x - s * q.y, c * q.y + s * q.x) + vec2(1.668, 0.018); n.yz = vec2(c * n.y - s * n.z, c * n.z + s * n.y); p.x *= 1.0 - 0.16 * a;
}`;

// Hair (see locks.js). A lock is parted into strands that end one by one, so that it has no edge of its own; a man's hair is his own shade of what his
// kind has, some of it grey; and it is lit along its length: a pale gleam near the root and a broader one of its own colour farther down.
const HAIR = `
  bool lock = vSkin.z < -0.5; float strand = 1.0;
  if (lock) {
    float id = floor(vSkin.z + 0.5), sx = vSkin.x * 7.0 + sin(vSkin.y * 4.0 + id * 5.3) * 0.5, blur = fwidth(sx), cell = floor(sx), k = fract(sin(cell * 12.9898 + id * 78.233) * 43758.5453), near = 1.0 - smoothstep(0.35, 0.9, blur);
    float end = mix(0.62, 1.06, k), half1 = 0.62 - 0.48 * smoothstep(end - 0.34, end, vSkin.y), off = abs(fract(sx) - 0.5);
    if (vSkin.y > mix(0.93, end, near)) discard; if (near > 0.02 && off > half1 + (1.0 - near) * 0.5) discard; if (id < -1.5 && id > -229.5 && abs(vSkin.x - 0.5) > 0.5 - 0.36 * smoothstep(0.55, 1.0, vSkin.y)) discard; if (id < -1.5 && id > -229.5 && vSkin.y < 0.24 * fract(k * 7.3 + 0.5 * step(near, 0.5))) discard;
    strand = mix(1.0, 0.74 + 0.46 * k, near) * mix(0.9, 1.05, smoothstep(0.0, 0.6, vSkin.y));
    float own = fract(vOwn * 41.3), grey = smoothstep(0.86, 1.0, fract(vOwn * 13.7)) * uWorn;
    diffuseColor.rgb = pow(vColor, vec3(mix(1.0, mix(0.84, 1.12, own), uWorn))) * mix(vec3(1.0), mix(vec3(0.8, 0.74, 0.7), vec3(1.25, 1.12, 0.95), fract(own * 7.7)), uWorn) * strand;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), 0.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.32, 0.3) * strand, grey * (0.35 + 0.5 * k)) / max(vColor, vec3(0.002)); // (the engine lays the colour of the points on after this)
  }`;
const GLEAM = `
  vec3 along = vec3(0.0, 1.0, 0.0), gleam = vec3(0.0);
  if (lock) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 dx = dFdx(vSkin.xy), dy = dFdy(vSkin.xy); vec3 run = py * dx.x - px * dy.x; along = normalize(run + 1e-7); normal = normalize(vNormal + along * (strand - 0.9) * 0.25); }`;
const COMBED = `if (lock) { vec3 hv = normalize(directLight.direction + geometryViewDir); float a = dot(normalize(along + normal * 0.1), hv), b = dot(normalize(along - normal * 0.12), hv); a = sqrt(max(0.0, 1.0 - a * a)); b = sqrt(max(0.0, 1.0 - b * b));
    gleam += directLight.color * smoothstep(-0.25, 0.4, dot(normal, directLight.direction)) * (vec3(0.022) * pow(a, 110.0) + diffuseColor.rgb * 0.55 * pow(b, 22.0)) * strand * smoothstep(0.22, 0.6, vSkin.y); }
    `;

/**
 * One PBR material for every soldier. Per-vertex `tintMask` (cloth, accent, skin) is multiplied by
 * three colours that come from uniforms (single figure) or instance attributes (crowd).
 * The head takes its colour from the sheet of faces instead of the atlas: which face is a uniform
 * (single figure) or rides in the fourth component of the instance's skin tint (crowd). Head
 * vertices are the ones whose UVs lie in the atlas's top-left quarter (see headUV in atlas.js).
 * far: 1 for men too far off to stand in the camera's way, 2 for those so far that a dot is wider than a ring of mail or a lock of hair.
 */
export function makeSoldierMaterial(maps, { instanced = false, tints, face = 0, hide = false, worn = instanced ? 1 : 0.35, far = 0 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, map: maps.col, normalMap: maps.nor, roughnessMap: maps.orm, metalnessMap: maps.orm, metalness: 1, roughness: 1, envMapIntensity: 1 });
  mat.normalScale.set(1, 1);
  const u = {
    tintCloth: { value: new THREE.Color(tints?.cloth ?? 0x8a2a22) },
    tintAccent: { value: new THREE.Color(tints?.accent ?? 0xffffff) },
    tintSkin: { value: new THREE.Color(tints?.skin ?? 0xffffff) },
    faceMap: { value: maps.faces }, skinMap: { value: maps.skin },
    faceIndex: { value: face },
    stow: { value: 0 },
    pace: { value: 0 }, // how fast he goes, for his loose cloth: 0 to 1
    uSeat: { value: 0 }, // whether he sits a horse
    uUp: { value: 0 }, // whether he is on a ladder
    wear: { value: new THREE.Vector2(0, 0) }, // how dirty, how bloodied
    uWorn: { value: worn }, // how far his kit shows its age: 0 to 1
  };
  mat.userData.uniforms = u;
  // where a single figure's body was a frame ago (see figure.js); a crowd's men each carry their own (see crowd.js)
  if (!instanced) Object.assign(u, { wasBones: { value: null } });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.uniforms.tSoil = makeSoil(); sh.uniforms.uNowVP = MOTION.now; sh.uniforms.uWasVP = MOTION.was; sh.uniforms.uMoving = MOTION.on; sh.uniforms.uWet = WET; sh.uniforms.uFrost = FROST; sh.uniforms.uClear = CLEAR.at; sh.uniforms.uTick = CLEAR.tick; sh.uniforms.uBreeze = BREEZE;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tintMask;
        ${instanced ? 'attribute vec3 iTintCloth; attribute vec3 iTintAccent; attribute vec4 iTintSkin;' : 'uniform vec3 tintCloth; uniform vec3 tintAccent; uniform vec3 tintSkin; uniform float faceIndex; uniform float stow; attribute float held; uniform float pace, uSeat, uUp; uniform vec3 uBreeze;' + LOOSE_CLOTH + JAW}
        varying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec3 vWear; varying vec3 vSkin; varying float vOwn;
        uniform mat4 uNowVP, uWasVP; varying vec3 vNowAt, vWasAt; vec4 wasAt;${instanced && !far ? ' uniform vec4 uClear; varying float vFade;' : ''}
        ${instanced ? '' : 'uniform highp sampler2D wasBones; mat4 wasBone(float i) { int w = textureSize(wasBones, 0).x, j = int(i) * 4, x = j % w, y = j / w; return mat4(texelFetch(wasBones, ivec2(x, y), 0), texelFetch(wasBones, ivec2(x + 1, y), 0), texelFetch(wasBones, ivec2(x + 2, y), 0), texelFetch(wasBones, ivec2(x + 3, y), 0)); }'}
        ${hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : ''}
        ${instanced ? '' : 'uniform vec2 wear;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = mix(vec3(1.0), ${instanced ? 'iTintCloth' : 'tintCloth'}, tintMask.x) * mix(vec3(1.0), ${instanced ? 'iTintAccent' : 'tintAccent'}, max(0.0, tintMask.y)) * mix(vec3(1.0), ${instanced ? 'iTintSkin.rgb' : 'tintSkin'}, tintMask.z);
        ${hide ? 'vHide = tintMask.z; vMark = iTintSkin.w; vHideC = iTintSkin.rgb; vManeC = iTintAccent;' : ''}
        vOwn = ${instanced ? 'fract(dot(iTintCloth, vec3(91.7, 37.1, 53.3)) + dot(iTintSkin.rgb, vec3(17.3, 71.9, 29.7)) + floor(mod(iAnim.w, 4.0) * 400.0 + 0.5) * 0.618)' : '0.31'};
        ${instanced && !far ? 'vFade = 0.0; if (uClear.w > 0.0) { vec3 line = uClear.xyz - cameraPosition, man = iPosYaw.xyz + vec3(0.0, 1.2, 0.0) - cameraPosition; float t = dot(man, line) / dot(line, line); float by = 0.7 * (1.0 - smoothstep(0.1, 0.4, t)); vFade = uClear.w * (1.0 - smoothstep(0.5 + by, 1.0 + by, length(man - line * t))) * (1.0 - smoothstep(0.7, 0.9, t)) * step(-0.35, t); }' : ''}
        vRest = position; vWear = vec3(${instanced ? 'mod(iWear.xy, 2.0)' : 'wear'}, step(9.5, held) * step(held, 10.9));
        float faceLid = mod(${instanced ? 'iTintSkin.w' : 'faceIndex'}, 16.0), faceN = floor(faceLid + 0.001), faceRow = floor(faceN / 4.0 + 0.01);
        vFace = uv.x > -0.5 && uv.x < 0.4999 && uv.y > 0.5001 ? vec3((faceN - faceRow * 4.0 + uv.x * 2.0) * 0.25, (1.0 - faceRow) * 0.5 + uv.y - 0.5, 1.0 + max(0.0, faceLid - faceN) / 0.9) : vec3(0.5, 0.5, 0.0);
        vSkin = vec3(uv.x - 2.0, uv.y, 1.0); if (uv.x > 1.5) vMapUv = vNormalMapUv = vRoughnessMapUv = vMetalnessMapUv = vec2(${tileUV('skin', 0.5, 0.5).map((x) => x.toFixed(5))}); else vSkin = vec3(0.5, 0.5, 0.0); // the body has a picture of its own
        if (uv.x < -0.5) { float lock = floor(uv.x / 32.0); vSkin = vec3(uv.x - lock * 32.0 - 0.5, uv.y, lock); vMapUv = vNormalMapUv = vRoughnessMapUv = vMetalnessMapUv = vec2(${tileUV('hair', 0.5, 0.5).map((x) => x.toFixed(5))}); } // hair: across the lock, along it, and which lock it is (see locks.js)`);
    if (!instanced) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 turned = vec3(0.0); openMouth(transformed, turned, faceIndex, tintMask.y); }').replace('#include <project_vertex>', `transformed *= ${STOWED('stow')}; if (held > 9.5 && uSeat > 0.0) { float lies = max(0.0, 1.05 - transformed.y) * uSeat; transformed.y += lies * 0.88 - max(0.0, abs(transformed.x) - 0.07) * 1.15 * smoothstep(0.0, 0.14, lies); transformed.z -= lies * 0.9; } // (in the saddle his cloak lies back over the horse)
      vec3 blown = looseTo(looseOf(held), vec3(0.0, 0.0, 1.0), vec3(0.0, -0.3, uBreeze.z), pace, 1.0, capeOf(held)) * (1.0 - 0.7 * uUp) + gathered(transformed, held, uUp); if (capeOf(held) > 0.5 && uUp < 0.01) blown += billow(transformed, looseOf(held), uBreeze.z, pace, 1.0); transformed += blown;
      if (held > 9.5 && held < 10.9 && uSeat > 0.0) { float off = transformed.x / 0.38, aft = max(0.0, -0.49 - transformed.z) / 0.48, in2 = 1.0 - off * off - aft * aft; if (in2 > 0.0) transformed.y = max(transformed.y, 0.55 + 0.475 * sqrt(in2)); } // (and never sinks into it: the shape of the horse's quarters, from where the rider sits)
      #ifdef USE_SKINNING
      { vec4 at = bindMatrix * vec4(position, 1.0); wasAt = vec4((wasBone(skinIndex.x) * at * skinWeight.x + wasBone(skinIndex.y) * at * skinWeight.y + wasBone(skinIndex.z) * at * skinWeight.z + wasBone(skinIndex.w) * at * skinWeight.w).xyz + blown, 1.0); }
      #else
      wasAt = vec4(position, 1.0);
      #endif
      #include <project_vertex>`);
    // how far this point has moved on the screen since the last frame
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNowAt = (uNowVP * modelMatrix * vec4(transformed, 1.0)).xyw; vWasAt = (uWasVP * wasAt).xyw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec3 vWear; varying vec3 vSkin; varying vec3 vNowAt, vWasAt; varying float vOwn; uniform float uMoving, uWet, uWorn, uFrost; uniform sampler2D faceMap, skinMap;' + (instanced && !far ? 'varying float vFade; uniform float uTick;' : '') + (hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : '') + SOIL + LIDS + (hide && hide !== 'elephant' ? SEAMS : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.62, shut);')
      .replace('#include <map_fragment>', `${instanced && !far ? 'if (vFade > 0.02 && fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTick * 5.588238, vec2(0.06711056, 0.00583715)))) < vFade * 0.76) discard;' : ''}
vec4 atlasColor = mix(texture2D(map, vMapUv), texture2D(faceMap, vFace.xy), step(0.5, vFace.z));
float shut = ${far ? '0.0' : 'vFace.z > 1.02 && vFace.z < 2.1 ? lids(atlasColor.rgb, vFace.z - 1.0) : 0.0'};
if (vSkin.z > 0.5) atlasColor = texture2D(skinMap, vSkin.xy);
diffuseColor *= atlasColor;
${hide ? '' : far > 1 ? HAIR.replace(/if \(vSkin\.y > [^\n]*discard;/, '') : HAIR}
diffuseColor.rgb *= vTint;
${hide === 'elephant' ? ELEPHANT : hide ? COAT : ''}
        float dull = 0.0;
${hide ? '' : LIVED_IN}
        // the battle on him: mud from the ground up, dust all over, and blood in splashes (vRest is where the point lies on the man at rest)
        float sn = soil(vRest * 7.0), sf = ${far > 1 ? '0.5' : 'soil(vRest * 27.0 + 5.0)'}, run = soil(vRest * vec3(19.0, 4.2, 19.0) + 9.0), skinOff = vFace.z > 0.5 ? 0.45 : 1.0;
        float mud = clamp(vWear.x * (smoothstep(0.95, 0.0, vRest.y + (sn - 0.5) * 0.7) * 1.1 + ${hide ? 'smoothstep(0.3, 0.95, soil(vRest * 2.6 + 3.0)) * (0.2 + 0.16 * sf)' : 'smoothstep(0.45, 0.8, sn * 0.6 + sf * 0.4) * 0.45'}), 0.0, 0.85) * skinOff; // (on a horse it lies as a film: spots of it look like paint)
        float gore = vWear.y < 0.01 ? 0.0 : smoothstep(0.0, 0.17, sn * 0.5 + run * 0.4 + sf * 0.1 - mix(0.78, 0.52, vWear.y)) * smoothstep(0.2, 0.75, vRest.y) * (vFace.z > 0.5 ? 0.5 : 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.115, 0.075) * (0.7 + 0.6 * sf), mud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.082, 0.0085, 0.0065) * (0.45 + 0.75 * run + 0.3 * sf), gore);`);
    // falling snow settles on whatever faces the sky: helmets, shoulders, the backs of horses and of the fallen. On skin it melts
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (uFrost > 0.0) {
        float sky = (vec4(normal, 0.0) * viewMatrix).y, lies = smoothstep(0.42, 0.86, sky + (sn - 0.5) * 0.75 + (sf - 0.5) * 0.45 - 0.22 * (1.0 - uFrost)) * uFrost * (vFace.z > 0.5 ? 0.12 : vSkin.z > 0.5 ? 0.2 : ${hide ? '0.62' : '0.94'});
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.6, 0.66), lies); roughnessFactor = mix(roughnessFactor, 0.92, lies); metalnessFactor *= 1.0 - lies;
      }`);
    if (hide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (hide === 'elephant' ? RUCKED : MUSCLED));
    // Mail: rows of rings, each row leaning the other way from the last, and here and there one that catches the light. Farther off, where
    // single rings are lost, it is worked out for patches of them, so that it never smooths out into plain cloth. It sags in folds of its own.
    // And steel is greyer than the sky it reflects.
    if (!hide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tile = floor(vMapUv * 4.0); bool own = vSkin.z < 0.5 && vFace.z < 0.5, mail = own && tile.x == 1.0 && tile.y == 1.0, steel = own && ((tile.x == 3.0 && tile.y == 2.0) || (tile.x == 2.0 && tile.y == 2.0));
        if (mail) { ${far > 1 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.7) * vec3(1.12, 1.0, 0.86) * (0.62 + 0.75 * soil(vRest * 19.0 + vOwn * 50.0)); }' : `
          float step2 = max(0.0, log2(length(vViewPosition) * 0.0032 / 0.006)), part = fract(step2), glint = 0.0, row = 0.0, ring = 0.0; vec2 tip = vec2(0.0); step2 = floor(step2);
          for (int i = 0; i < 2; i++) {
            float k = i == 0 ? 1.0 - part : part; vec2 q = vMapUv * vec2(128.0, 256.0) / exp2(step2 + float(i)); float r = floor(q.y), odd = mod(r, 2.0); q.x += odd * 0.5;
            vec2 cell = floor(q), in1 = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(113.5, 271.9)))) * 43758.5453);
            float d = length(in1 * vec2(1.0, 0.85)); tip += k * ((h.xy - 0.5) * 0.7 + in1 * 0.9); glint += k * smoothstep(0.82, 1.0, h.z); ring += k * (smoothstep(0.12, 0.3, d) - 0.8 * smoothstep(0.38, 0.56, d)); row += k * (odd - 0.5);
          }
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), sideV = normalize(cross(upV, normal) + 1e-4);
          normal = normalize(normal + sideV * tip.x * 0.55 + upV * (tip.y * 0.5 + row * 0.35));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.7) * vec3(1.12, 1.0, 0.86) * (0.5 + 1.15 * ring + 1.5 * glint + 0.2 * row);
        }`} else if (steel) diffuseColor.rgb *= vec3(1.12, 1.0, 0.84);
      }`);
    // bare skin rises over his muscles and sinks between them: his picture is darker in the hollows (see tools/build-skin.mjs), and serves for a map of heights too
    if (!hide && !far) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 sx = dFdx(vSkin.xy), sy = dFdy(vSkin.xy); vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float reach = max(length(sx), length(sy)) * 2048.0;
        if (vSkin.z > 0.5 && reach < 40.0) {
          float lod = max(3.7, log2(reach) + 0.5), e = exp2(lod) / 2048.0; const vec3 L = vec3(0.2, 0.6, 0.2);
          vec2 g = vec2(dot(textureLod(skinMap, vSkin.xy + vec2(e, 0.0), lod).rgb - textureLod(skinMap, vSkin.xy - vec2(e, 0.0), lod).rgb, L), dot(textureLod(skinMap, vSkin.xy + vec2(0.0, e), lod).rgb - textureLod(skinMap, vSkin.xy - vec2(0.0, e), lod).rgb, L)) / (2.0 * e);
          vec3 across = cross(dy, normal), down = cross(normal, dx); float det = dot(dx, across); vec2 slope = vec2(dot(g, sx), dot(g, sy)) * 0.1 * smoothstep(40.0, 12.0, reach);
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * across + slope.y * down));
        } }`);
    // cloth hangs in folds: long ones where it falls, short ones where it is gathered at the belt. Worked out from the place on the man
    if (!hide && !far) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tile = floor(vMapUv * 4.0); float cloth = vSkin.z > 0.5 || vFace.z > 0.5 ? 0.0 : (tile.x > 2.5 && tile.y > 2.5) ? 1.0 : (tile.x == 1.0 && tile.y == 0.0) ? 0.9 : (tile.x == 1.0 && tile.y == 1.0) ? 0.8 : 0.0;
        cloth *= smoothstep(26.0, 10.0, length(vViewPosition));
        if (cloth > 0.01) {
          float gather = smoothstep(0.22, 0.0, abs(vRest.y - 1.03)), sway = soilFine(vRest * 6.0 + 9.0);
          float fold = soilFine(vec3(vRest.x * 21.0 + sway * 3.0, (vRest.y - 1.03) * 5.0 + sway * 2.0, vRest.z * 21.0)); fold = mix(fold, 1.0 - abs(2.0 * fold - 1.0), 0.55) + mix(0.2, 0.75, gather) * soilFine(vRest * vec3(38.0, 30.0, 38.0) + 2.0);
          float far = smoothstep(0.12, 0.32, length(fwidth(vRest)) * 21.0); if (far > 0.0) fold = mix(fold, soil(vec3(vRest.x * 9.0, vRest.y * 4.0, vRest.z * 9.0) + 4.0), far); // (from farther off the small folds would only make specks)
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), across = cross(dy, normal), down = cross(normal, dx); float det = dot(dx, across);
          vec2 slope = vec2(dFdx(fold), dFdy(fold)) * 0.017 * cloth;
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * across + slope.y * down));
          diffuseColor.rgb *= mix(1.0, 0.72 + 0.4 * fold, cloth);
        } }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (hide === 'elephant' ? 'if (vHide > 0.87) roughnessFactor = 0.82; else if (vHide > 0.62) roughnessFactor = 0.42; else if (vHide > 0.37) roughnessFactor = 0.2;\n' : hide ? 'if (vHide > 0.5) roughnessFactor = mix(0.56, 0.7, bare); else if (vColor.r < 0.01) roughnessFactor = 0.12;\n' : '') + 'roughnessFactor = min(1.0, roughnessFactor + dull); roughnessFactor = mix(mix(roughnessFactor, 0.95, mud), 0.55, gore) * (1.0 - 0.45 * uWet);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (hide ? 'if (vHide > 0.2) metalnessFactor = 0.0;\n' : '') + 'metalnessFactor *= (1.0 - mud) * (1.0 - gore);');
    if (!hide) sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_fragment_begin>', () => GLEAM + THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', COMBED + 'RE_Direct( directLight,'))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (lock) { reflectedLight.directSpecular = gleam; reflectedLight.indirectSpecular *= 0.35; }');
    sh.uniforms.uBounce = BOUNCE; sh.fragmentShader = 'uniform float uBounce;\n' + sh.fragmentShader;
    // light thrown back up from sunlit ground and grass: without it every shaded cloak, shield and horse goes black
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float up = normalize((vec4(normal, 0.0) * viewMatrix).xyz).y;
      outgoingLight += diffuseColor.rgb * (1.0 - metalnessFactor * 0.8) * mix(vec3(0.62, 0.58, 0.44), vec3(0.34, 0.4, 0.5), up * 0.5 + 0.5) * 0.85 * uBounce;
      ${hide && hide !== 'elephant' ? 'outgoingLight *= 1.0 - pit;' : ''}
      if (vFace.z > 0.5) { float in1 = 1.0 - smoothstep(0.17, 0.75, vColor.r); outgoingLight = mix(outgoingLight, outgoingLight.r * vec3(0.3, 0.09, 0.08), in1); } // the inside of his mouth: dark, red and dull
      #include <opaque_fragment>
      auxOut.xy = (vNowAt.xy / vNowAt.z - vWasAt.xy / vWasAt.z) * 0.5 * uMoving; auxOut.w = 1.0;`);
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'soldier' + (instanced ? 'I' : 'S') + (hide === 'elephant' ? 'E' : hide ? 'H' : '') + (far || '');
  return mat;
}
