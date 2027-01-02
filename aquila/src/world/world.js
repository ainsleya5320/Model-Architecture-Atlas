// The battlefield: rolling terrain with blended ground textures, photographic sky, sun with shadows,
// haze, grass and a distant tree line.
import { SHADE, SHADED } from './shade.js';
import { WEATHER } from './weather.js';
import { BOUNCE, SNOW, WET } from './bounce.js';
import { ATMO, SUNMAPS, AUX, CLOUDS, HDR, SUNGLOW, unfilmic } from '../render/chunks.js';
import { makeBlades } from './blades.js';
import { SWARD, TURF } from './sward.js';
import { COUNTRY, MOUNTAINS, lie, worked } from './country.js';
import { makeRain, makeSnow } from './rain.js';
import { loadTreeMaps, makeTrees, plantTrees } from './trees.js';
import { loadGround, makeDressing } from './dressing.js';
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { load } from '../bytes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSETS } from '../assets.js';
import { loadTownTextures, makeTown } from './town.js';
import { makeRampart } from '../battle/rampart.js';
import { F, TERRAINS, TOWN, fromStream, groundShape, layGround, rawHeight, sstep, vnoise, waterOver, DITCH_ROWS } from './shape.js';
import { makeWater } from './water.js';

export { TERRAINS };

const TILE = 5; // metres per ground-texture repeat
const SIZE = 900; // terrain edge length
const HAZE = new THREE.Color(0x9aa3b4);

// ---------- deterministic noise ----------
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** What the battle has done to the ground (see battle/marks.js): red, how far it is churned up; green, how far it is stained. */
export const MARKS = (() => {
  const size = 512, data = new Uint8Array(size * size * 2), texture = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.unpackAlignment = 1; texture.needsUpdate = true;
  return { size, span: 284, data, texture }; // span: metres from edge to edge
})();


// The ground is drawn as a grid of triangles, finer towards the middle. Everything that stands on it must use the
// height of those triangles, not of the smooth shape behind them, or grass and feet sink in where the two part.
const SEG = 220, HALF = SIZE / 2, WARP = 1.7;
const warp = (a) => Math.sign(a) * (Math.abs(a) / HALF) ** WARP * HALF, unwarp = (a) => Math.sign(a) * (Math.abs(a) / HALF) ** (1 / WARP) * HALF;
const LINE = Float64Array.from({ length: SEG + 1 }, (_, i) => warp((i / SEG - 0.5) * SIZE)), GROUND = new Float32Array((SEG + 1) ** 2);
// Across the field the rows can be drawn together where something narrow has to be shown: the ditch of a camp.
const ROWS = LINE.slice();
function setRows(at) { // at: the z of each row that must be there, in order, or null
  ROWS.set(LINE); if (!at) return;
  const mid = (at[0] + at[at.length - 1]) / 2; let c = 0; while (LINE[c + 1] < mid) c++;
  const n = at.length, a = c - (n >> 1), lo = a - 12, hi = a + n + 11;
  at.forEach((z, i) => { ROWS[a + i] = z; });
  for (let j = lo + 1; j < a; j++) ROWS[j] = LINE[lo] + (at[0] - LINE[lo]) * (j - lo) / (a - lo);
  for (let j = a + n; j < hi; j++) ROWS[j] = at[n - 1] + (LINE[hi] - at[n - 1]) * (j - a - n + 1) / (hi - a - n + 1);
}
function rowAt(z) { let j = Math.max(0, Math.min(SEG - 1, Math.floor((unwarp(z) / SIZE + 0.5) * SEG))); while (j > 0 && ROWS[j] > z) j--; while (j < SEG - 1 && ROWS[j + 1] <= z) j++; return j; }
/** Height of the ground as drawn, in metres. */
export function heightAt(x, z) {
  if (!(Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1)) return groundShape(x, z);
  const i = Math.min(SEG - 1, Math.floor((unwarp(x) / SIZE + 0.5) * SEG)), j = rowAt(z);
  const u = (x - LINE[i]) / (LINE[i + 1] - LINE[i]), v = (z - ROWS[j]) / (ROWS[j + 1] - ROWS[j]), o = j * (SEG + 1) + i;
  const a = GROUND[o], d = GROUND[o + 1], b = GROUND[o + SEG + 1], c = GROUND[o + SEG + 2];
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

// Tileable noise (three independent channels) used both by the ground shader and for scattering.
const NOISE_N = 256;
function makeNoise() {
  const data = new Uint8Array(NOISE_N * NOISE_N * 4);
  for (let y = 0; y < NOISE_N; y++) for (let x = 0; x < NOISE_N; x++) for (let c = 0; c < 3; c++) {
    let v = 0, amp = 0.5, f = 8;
    for (let o = 0; o < 4; o++) { v += amp * vnoise((x / NOISE_N) * f, (y / NOISE_N) * f, 101 + c * 17 + o, f); amp *= 0.5; f *= 2; }
    data[(y * NOISE_N + x) * 4 + c] = Math.max(0, Math.min(255, (v / 0.9375) * 255));
    data[(y * NOISE_N + x) * 4 + 3] = 255;
  }
  return data;
}
const noiseData = makeNoise();
function noiseAt(u, v, c) {
  const fx = (((u % 1) + 1) % 1) * NOISE_N, fy = (((v % 1) + 1) % 1) * NOISE_N;
  const x0 = Math.floor(fx) % NOISE_N, y0 = Math.floor(fy) % NOISE_N, x1 = (x0 + 1) % NOISE_N, y1 = (y0 + 1) % NOISE_N, kx = fx - Math.floor(fx), ky = fy - Math.floor(fy);
  const g = (x, y) => noiseData[(y * NOISE_N + x) * 4 + c] / 255;
  return (g(x0, y0) * (1 - kx) + g(x1, y0) * kx) * (1 - ky) + (g(x0, y1) * (1 - kx) + g(x1, y1) * kx) * ky;
}
/** Ground cover at a point: { dry, dirt } in 0..1 (mirrors the shader below). */
export function coverAt(x, z) {
  const u = x / TILE, v = z / TILE;
  const n1 = noiseAt(u * 0.021, v * 0.021, 0), n2 = noiseAt(u * 0.13 + 0.37, v * 0.13 + 0.37, 1), n3 = noiseAt(u * 0.009 + 0.11, v * 0.009 + 0.11, 2);
  let dirt = sstep(0.64, 0.78, n3 * 0.62 + n2 * 0.38 + F.dirt);
  if (F.town) {
    // trodden earth inside the town and on the road out of its gate
    const t = F.town, d = (z - t.front) * t.side;
    let inside = sstep(-6, 2, d) * (1 - sstep(t.depth, t.depth + 25, d)) * (1 - sstep(t.half, t.half + 14, Math.abs(x)));
    if (t.ditch && d > -5.5 && d < 4 && Math.abs(x) < t.half) inside = 1.6;
    const road = (1 - sstep(1.4, 3.4, Math.abs(x + (n1 - 0.5) * 9))) * sstep(-78, -50, d) * (d < 4 ? 1 : 0);
    dirt = Math.max(dirt, Math.min(1, Math.max(inside, road) * (0.5 + n2 * 0.75)));
    if (t.besieged) { // where the besiegers have lived these weeks, and round their stone-throwers
      const lines = sstep(-164, -150, d) * (1 - sstep(-124, -114, d)) * (1 - sstep(70, 88, Math.abs(x))) * sstep(0.3, 0.52, n2 * 0.65 + n1 * 0.35); let spot = 0;
      for (const at of t.besieged) spot = Math.max(spot, 1 - sstep(2.6, 7, Math.hypot(x - at, d + 63.2) + (n2 - 0.5) * 5)); dirt = Math.max(dirt, Math.min(1, Math.max(lines * 0.85, spot) * (0.55 + n2 * 0.7)));
    }
  }
  let wet = 0;
  if (F.stream) { const d = fromStream(x, z); wet = waterOver(x, z, heightAt(x, z)); dirt = Math.max(dirt, 1 - sstep(F.stream.half + 0.1, F.stream.half + 0.5 + sstep(0.35, 0.8, n2) * 4, d)); }
  return { dry: sstep(0.5, 0.72, n1 * 0.65 + n2 * 0.35 + F.dry), dirt, wet };
}

async function loadTextures(urls) {
  const L = new THREE.TextureLoader();
  const files = { terrain_grass_col: urls.grassCol, terrain_grass_nor: urls.grassNor, terrain_dirt_col: urls.dirtCol, terrain_dirt_nor: urls.dirtNor, terrain_dry_col: urls.dryCol, terrain_dry_nor: urls.dryNor, terrain_rough: urls.groundRough, sky: urls.sky };
  const names = Object.keys(files);
  const tex = await Promise.all(names.map((n) => L.loadAsync(files[n])));
  const out = {};
  names.forEach((n, i) => {
    const t = tex[i];
    if (n !== 'sky') { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    if (n.endsWith('_col') || n === 'sky') t.colorSpace = THREE.SRGBColorSpace;
    out[n] = t;
  });
  out.sky.wrapS = THREE.RepeatWrapping; out.sky.wrapT = THREE.ClampToEdgeWrapping;
  return out;
}

function makeTerrain(tex) {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = LINE[i % (SEG + 1)], z = LINE[Math.floor(i / (SEG + 1))];
    P.setXYZ(i, x, 0, z);
    U.setXY(i, x / TILE, z / TILE);
  }
  const noise = new THREE.DataTexture(noiseData, NOISE_N, NOISE_N, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.magFilter = THREE.LinearFilter; noise.generateMipmaps = true; noise.needsUpdate = true; NOISE.value = noise;
  const mat = new THREE.MeshStandardMaterial({ map: tex.terrain_grass_col, normalMap: tex.terrain_grass_nor, roughness: 0.95, metalness: 0, envMapIntensity: 0.35 });
  mat.normalScale.set(0.9, 0.9);
  const uniforms = { tDirt: { value: tex.terrain_dirt_col }, tDry: { value: tex.terrain_dry_col }, tDirtN: { value: tex.terrain_dirt_nor }, tDryN: { value: tex.terrain_dry_nor }, tRough: { value: tex.terrain_rough }, tMarks: { value: MARKS.texture }, tNoise: { value: noise }, uBias: { value: new THREE.Vector2() }, uStream: { value: new THREE.Vector4() }, uBends: { value: new THREE.Vector4() }, uPhase: { value: new THREE.Vector2() }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTown: { value: new THREE.Vector4() }, uDitch: { value: 0 }, uSiege: { value: new THREE.Vector3() }, uPlots: { value: new THREE.Vector4(1, 0, 0, 0) }, uSun: ATMO };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, SHADE); sh.uniforms.uSnow = SNOW; sh.uniforms.uWet = WET; sh.uniforms.uWind = WIND;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tDirt, tDry, tDirtN, tDryN, tNoise, tRough; uniform float uWet, uWind; uniform vec2 uBias, uPhase; uniform vec4 uStream, uBends; uniform vec3 uTint; uniform vec4 uTown; uniform float uDitch; uniform vec3 uSiege; uniform sampler2D tMarks; uniform float uSnow;\n' + DRIFT + PRINTS + SHADED + COUNTRY + SWARD)
      .replace('#include <map_fragment>', `
        vec2 tuv = vMapUv;
        float n1 = texture2D(tNoise, tuv * 0.021).r, n2 = texture2D(tNoise, tuv * 0.13 + 0.37).g, n3 = texture2D(tNoise, tuv * 0.009 + 0.11).b;
        float wDry = smoothstep(0.5, 0.72, n1 * 0.65 + n2 * 0.35 + uBias.x);
        float wDirt = smoothstep(0.64, 0.78, n3 * 0.62 + n2 * 0.38 + uBias.y);
        float trod = 0.0;
        if (uTown.y != 0.0) {
          vec2 wp = tuv * ${TILE.toFixed(1)};
          float td = (wp.y - uTown.x) * uTown.y;
          float tIn = smoothstep(-6.0, 2.0, td) * (1.0 - smoothstep(uTown.w, uTown.w + 25.0, td)) * (1.0 - smoothstep(uTown.z, uTown.z + 14.0, abs(wp.x)));
          if (uDitch > 0.0) tIn = max(tIn, smoothstep(-5.9 - n2, -4.9, td) * (1.0 - step(4.0, td)) * (1.0 - smoothstep(uTown.z, uTown.z + 1.5, abs(wp.x))) * 1.6);
          float road = (1.0 - smoothstep(1.4, 3.4, abs(wp.x + (n1 - 0.5) * 9.0))) * smoothstep(-78.0, -50.0, td) * step(td, 4.0);
          wDirt = max(wDirt, min(1.0, max(tIn, road) * (0.5 + n2 * 0.75))); trod = max(tIn * smoothstep(-6.0, 3.0, td), road);
          if (uSiege.x > 0.0) {
            float lines = smoothstep(-164.0, -150.0, td) * (1.0 - smoothstep(-124.0, -114.0, td)) * (1.0 - smoothstep(70.0, 88.0, abs(wp.x))) * smoothstep(0.3, 0.52, n2 * 0.65 + n1 * 0.35);
            float away = min(distance(vec2(wp.x, td), vec2(uSiege.y, -63.2)), distance(vec2(wp.x, td), vec2(uSiege.z, -63.2))), spot = 1.0 - smoothstep(2.6, 7.0, away + (n2 - 0.5) * 5.0);
            wDirt = max(wDirt, min(1.0, max(lines * 0.85, spot) * (0.55 + n2 * 0.7))); trod = max(trod, max(lines, spot) * 0.5);
          }
        }
        float bank = 0.0, damp = 0.0;
        if (uStream.w > 0.0) { // bare, wet earth and shingle along the water
          vec2 wp = tuv * ${TILE.toFixed(1)};
          float off = abs(wp.y - uStream.x - uBends.x * sin(wp.x * uBends.y + uPhase.x) - uBends.z * sin(wp.x * uBends.w + uPhase.y));
          bank = 1.0 - smoothstep(uStream.y + 0.1, uStream.y + 0.5 + smoothstep(0.35, 0.8, n2) * 4.0, off); wDirt = max(wDirt, bank); damp = 1.0 - smoothstep(uStream.y - 0.6, uStream.y + 0.8, off);
        }
        vec2 mk = texture2D(tMarks, tuv * ${(TILE / MARKS.span).toFixed(6)} + 0.5).rg;
        wDirt = max(wDirt, smoothstep(0.12, 0.85, mk.r * (0.5 + n2 * 1.1)) * 0.92);
        wDirt = smoothstep(0.1, 0.92, wDirt + (texture2D(tNoise, tuv * 1.9 + 0.3).r * 0.6 + texture2D(tNoise, tuv * 0.6).g * 0.4 - 0.5) * 2.6 * wDirt * (1.0 - wDirt)); // (it frays into the grass)
        float wet = smoothstep(0.18, 0.7, mk.g * (0.55 + texture2D(tNoise, tuv * 0.9 + 0.2).r * 1.0));
        // each layer is sampled at two scales so the repeat does not show from a distance
        vec3 cGrass = mix(texture2D(map, tuv).rgb, texture2D(map, tuv * 0.19 + 0.3).rgb, 0.45);
        vec3 cDry = mix(texture2D(tDry, tuv * 0.8).rgb, texture2D(tDry, tuv * 0.17 + 0.6).rgb, 0.45);
        vec3 cDirt = mix(texture2D(tDirt, tuv * 0.7).rgb, texture2D(tDirt, tuv * 0.15 + 0.1).rgb, 0.4);
        cDirt = mix(cDirt, vec3(dot(cDirt, vec3(0.3, 0.5, 0.2))) * vec3(2.35, 2.2, 2.0) * (0.72 + 0.56 * n2), trod * 0.85);
        vec3 ground = mix(mix(cGrass * vec3(0.78, 0.98, 0.62), cDry * vec3(0.66, 0.7, 0.5), wDry), cDirt * mix(mix(vec3(0.72, 0.83, 0.93), vec3(0.6, 0.63, 0.66), smoothstep(0.03, 0.3, mk.r)), vec3(0.6, 0.52, 0.41), trod * 0.85), wDirt); // (paler and drier where people walk every day)
        // no two stretches of a meadow are the same green: rank and dark in one place, thin and yellow in the next
        float rank = texture2D(tNoise, tuv * 0.055 + 0.15).b, broad = texture2D(tNoise, tuv * 0.004 + 0.5).r;
        ground *= mix(vec3(0.66, 0.82, 0.62), vec3(1.34, 1.16, 0.92), smoothstep(0.3, 0.7, rank * 0.55 + broad * 0.45)) * (1.0 - wDirt * 0.25);
        ground *= mix(vec3(1.0), vec3(1.42, 1.5, 1.2), smoothstep(14.0, 46.0, length(vViewPosition)) * (1.0 - wDirt)); ground *= mix(vec3(1.0), mix(vec3(1.35, 1.32, 1.26), vec3(1.85, 1.8, 1.68), smoothstep(10.0, 46.0, length(vViewPosition))), wDirt * (1.0 - bank)); // (from afar one sees the tips of the grass, not the earth between)
        ground *= mix(0.36, 0.52, broad) * uTint; ground *= 1.0 + 0.25 * bank - 0.72 * damp;
        { vec2 at = tuv * ${TILE.toFixed(1)}; ${TURF} }
        // past the battlefield the land is worked, and there are woods on the hills (see country.js)
        vec2 afar = tuv * ${TILE.toFixed(1)}; float ro = length(afar), wild = 0.0, crop = 0.0;
        if (ro > 130.0) {
          float open = smoothstep(132.0, 160.0, ro), grain = texture2D(tNoise, tuv * 0.9).g;
          if (uTown.y != 0.0) { float td = (afar.y - uTown.x) * uTown.y; open *= 1.0 - smoothstep(-80.0, -50.0, td) * (1.0 - smoothstep(uTown.w + 30.0, uTown.w + 50.0, td)) * (1.0 - smoothstep(uTown.z + 30.0, uTown.z + 50.0, abs(afar.x))); }
          if (uStream.w > 0.0) open *= smoothstep(14.0, 26.0, abs(afar.y - uStream.x));
          vec4 plot = plotAt(afar); float inside = smoothstep(1.2, 3.0, plot.z), rows = 0.5 + 0.5 * sin(plot.w * 3.4), near = 1.0 - smoothstep(150.0, 330.0, length(vViewPosition));
          vec3 what = plot.x < 0.36 ? ground * mix(vec3(0.85, 1.0, 0.8), vec3(1.25, 1.12, 0.8), plot.y) : plot.x < 0.55 ? vec3(0.27, 0.205, 0.095) : plot.x < 0.7 ? vec3(0.33, 0.225, 0.065) : plot.x < 0.83 ? vec3(0.105, 0.07, 0.045) : vec3(0.075, 0.12, 0.032);
          if (plot.x >= 0.36) what *= (0.72 + 0.5 * grain) * (0.86 + 0.28 * plot.y) * mix(1.0, 0.7 + 0.5 * rows, near * (plot.x < 0.55 ? 0.35 : 0.8));
          crop = open * inside * (1.0 - wDirt * 0.5); ground = mix(ground, what, crop * 0.92); ground *= 1.0 - 0.4 * open * (1.0 - smoothstep(0.0, 2.4, plot.z)) * step(0.01, uPlots.z);
          // the woods: crowns from above, each lit on the side the sun is
          float w1 = texture2D(tNoise, tuv * 0.0125 + 0.27).g * 0.6 + texture2D(tNoise, tuv * 0.05).r * 0.4; wild = smoothstep(0.5, 0.56, w1 + smoothstep(230.0, 420.0, ro) * 0.13 - 0.02) * smoothstep(205.0, 245.0, ro);
          if (wild > 0.0) {
            vec2 cu = tuv * 0.22; float c0 = texture2D(tNoise, cu).r * 0.7 + texture2D(tNoise, cu * 2.7).g * 0.3, c1 = texture2D(tNoise, cu + uSun[0].xz * 0.006).r * 0.7 + texture2D(tNoise, cu * 2.7 + uSun[0].xz * 0.012).g * 0.3;
            ground = mix(ground, mix(vec3(0.034, 0.056, 0.02), vec3(0.075, 0.085, 0.026), texture2D(tNoise, tuv * 0.11).b) * clamp(0.9 + (c0 - c1) * 5.5 + (c0 - 0.5) * 1.2, 0.25, 2.2), wild);
          }
        }
        // snow lies in drifts, thin at their edges, is trodden to slush where men and horses have been and swept off the roads
        float fine = texture2D(tNoise, tuv * 0.7 + 0.4).g;
        ground = mix(ground, dot(ground, vec3(0.3, 0.55, 0.15)) * vec3(1.22, 1.0, 0.68), uSnow * 0.95); // (what shows between is last year's grass)
        float lying = drifted(uSnow, n1, n2, fine);
        // footprints: one man's track first, then so many that nothing is left between them
        float prints = 0.0, rims = 0.0;
        if (uSnow > 0.0 && mk.r > 0.002) {
          float often = 0.34 * smoothstep(0.002, 0.012, mk.r) + 0.6 * smoothstep(0.012, 0.11, mk.r), near = 1.0 - smoothstep(16.0, 42.0, length(vViewPosition));
          if (near > 0.0) { prints = printed(afar, often); rims = printed(afar + uSun[0].xz * 0.045, often) - prints; }
          prints = mix(often * 0.5, prints, near); rims *= near;
        }
        lying *= 1.0 - smoothstep(0.035, 0.32, mk.r * (0.6 + n2 * 0.9)) * 0.86;
        if (uTown.y != 0.0) lying *= 1.0 - wDirt * 0.55;
        ground = mix(ground, vec3(0.37, 0.4, 0.45) * (0.62 + 0.4 * fine + 0.34 * n2) * mix(vec3(1.0), vec3(0.46, 0.5, 0.56), prints) * (1.0 + 0.45 * rims) * (1.0 - 0.14 * smoothstep(0.012, 0.11, mk.r)), lying * (0.95 - 0.2 * prints));
        ground = mix(ground, ground * vec3(0.5, 0.24, 0.17) + vec3(0.006, 0.0, 0.0), wet * 0.8);
        // rain stands in the hollows, and more where the ground has been churned up
        float pool = 0.0;
        if (uWet > 0.0) {
          float low = texture2D(tNoise, tuv * 0.31 + 0.7).b * 0.62 + texture2D(tNoise, tuv * 0.083 + 0.2).r * 0.38 + wDirt * 0.05 + mk.r * 0.1;
          pool = smoothstep(0.635, 0.675, low) * uWet; ground *= mix(1.0 - 0.38 * uWet, 0.4, pool);
        }
        diffuseColor.rgb *= ground * (1.0 - shaded(afar));`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = dot(texture2D(tRough, tuv * 0.8).rgb, vec3((1.0 - wDry) * (1.0 - wDirt), wDirt, wDry * (1.0 - wDirt)));
        roughnessFactor = mix(clamp(roughnessFactor * 1.1, 0.76, 1.0), 0.62, max(lying * 0.7, wet * 0.6 * uWet));
        roughnessFactor = mix(roughnessFactor * (1.0 - 0.1 * uWet), 1.0, smoothstep(50.0, 160.0, length(vViewPosition))); // far off, bare earth would gleam like a lake
        roughnessFactor = mix(roughnessFactor, 0.06, pool);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor *= mix(1.0 - 0.8 * max(wDirt, wet), 1.0, max(uWet, lying)); // dry earth has no sheen: without this the blue of the sky lies on it like a film`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (pool > 0.0) { // still water, but for the drops falling in it
          vec2 rip = (texture2D(tNoise, tuv * 2.3 + vec2(uWind * 0.31, uWind * 0.17)).rg + texture2D(tNoise, tuv * 3.1 - vec2(uWind * 0.23, uWind * 0.37)).gb - 1.0) * 0.16;
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(rip.x, 1.0, rip.y, 0.0)).xyz), pool * 0.96));
        }`)
      .replace('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0', '(mix(mix(texture2D(normalMap, tuv).xyz, texture2D(tDryN, tuv * 0.8).xyz, wDry), texture2D(tDirtN, tuv * 0.7).xyz, wDirt) * 2.0 - 1.0) * vec3(vec2(1.0 - lying * 0.65), 1.0)');
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.renderOrder = 7;
  /** Re-shapes the ground for the field in use. */
  mesh.rebuild = () => {
    for (let i = 0; i < P.count; i++) { const z = ROWS[Math.floor(i / (SEG + 1))]; P.setZ(i, z); U.setY(i, z / TILE); P.setY(i, GROUND[i] = groundShape(P.getX(i), z)); }
    P.needsUpdate = U.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    uniforms.uBias.value.set(F.dry, F.dirt); uniforms.uTint.value.fromArray(F.tint);
    const S = F.stream; if (S) { uniforms.uStream.value.set(S.z, S.half, S.level, 1); uniforms.uBends.value.set(S.bends[0][0], S.bends[0][1], S.bends[1][0], S.bends[1][1]); uniforms.uPhase.value.set(S.bends[0][2], S.bends[1][2]); } else uniforms.uStream.value.set(0, 0, 0, 0);
    uniforms.uPlots.value.set(Math.cos(lie()), Math.sin(lie()), worked(), F.ox % 97);
    const t = F.town; if (t) { uniforms.uTown.value.set(t.front, t.side, t.half, t.depth); uniforms.uDitch.value = t.ditch ? 1 : 0; uniforms.uSiege.value.set(t.besieged ? 1 : 0, t.besieged?.[0] ?? 999, t.besieged?.[1] ?? 999); } else uniforms.uTown.value.set(0, 0, 0, 0);
  };
  return mesh;
}

function makeSky(tex) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex.sky }, haze: { value: HAZE.clone() }, uAtmo: ATMO, gain: { value: new THREE.Vector3(1, 1, 1) }, grey: { value: 0 }, veil: { value: 0 }, uTurn: { value: 0 }, uRange: { value: 0 }, night: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${AUX}#include <display_pars_fragment>
      ${SUNGLOW}
      uniform sampler2D map; uniform vec3 haze, gain; uniform vec4 uAtmo[3]; uniform float uTurn; uniform float grey, veil, night; varying vec3 vDir;
      ${CLOUDS}${MOUNTAINS}
      void main(){
        vec3 d = normalize(vDir);
        float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + uTurn);
        float turned = fract(u + 0.5) - 0.5; if (fwidth(turned) < fwidth(u) - 1e-5) u = turned; // where the picture's two ends meet, or a line shows there
        float v = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
        vec3 c = texture2D(map, vec2(u, clamp(v, 0.004, 0.999))).rgb;
        c = mix(c, vec3(mix(dot(c, vec3(0.3, 0.55, 0.15)), 0.42, 0.55)), grey) * gain;
        if (d.y < 0.24 && d.y > -0.05 && veil < 0.55) { vec4 m = mountains(d, haze, uAtmo[0].xyz); c = c * (1.0 - m.a) + m.rgb * mix(mix(vec3(1.0), gain, 0.7), gain * 1.6, night); }
        if (night > 0.0) { // the photograph's clouds by moonlight, with stars where it is clear, and the moon
          float cloud = smoothstep(0.24, 0.62, dot(texture2D(map, vec2(u, clamp(v, 0.004, 0.999))).rgb, vec3(0.6, 0.3, 0.1))), toMoon = max(0.0, dot(d, uAtmo[0].xyz)), high = smoothstep(0.02, 0.35, d.y);
          vec3 q = d * 210.0, cell = floor(q); float s = skyH(cell.xy + cell.z * 37.7), t = skyH(cell.yz + cell.x * 13.1); vec3 off = fract(q) - 0.3 - 0.4 * vec3(t, fract(t * 7.3), fract(t * 53.1));
          vec3 star = mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.86, 1.0), fract(t * 91.0)) * smoothstep(0.975, 1.0, s) * smoothstep(0.24, 0.05, length(off)) * (0.35 + 0.65 * fract(s * 811.0)) * 0.9;
          c += (star * high) * (1.0 - cloud) + vec3(0.05, 0.065, 0.1) * pow(toMoon, 14.0) * (0.35 + cloud) + vec3(0.32, 0.37, 0.46) * pow(toMoon, 420.0) * 0.5;
          float disc = smoothstep(0.99978, 0.99986, toMoon); c = mix(c, vec3(0.9, 0.92, 0.88) * (0.84 + 0.16 * skyN(d.xy * 260.0)), disc * (1.0 - 0.6 * cloud));
        }
        float lost = max(smoothstep(0.1 + veil * 0.5, -0.02, d.y) * mix(0.9, 1.0, veil), veil * veil * 0.8);
        gl_FragColor = vec4(mix(c, haze, lost), 1.0);
        #include <display_fragment>
        gl_FragColor.rgb += uAtmo[1].rgb * sunGlow(d, uAtmo[0].xyz) * lost;
        outAux = vec4(0.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 8; // (after all that may stand before it, as the ground is after the men and the grass: what is hidden need not be worked out)
  return mesh;
}

/** Direction to the brightest part of an equirect HDR (three.js equirect convention). */
/**
 * Takes the sun's own disc out of the picture that lights the field from all round. It gives two and a half times the light of all the rest of
 * the sky, and light from a picture throws no shadow: with it, whatever stood in shade was sunlit all the same. The sun is a light of its own here.
 */
function unsun(hdr) {
  const { data } = hdr.image, MOST = 5;
  for (let i = 0; i < data.length; i += 4) { const l = data[i] * 0.21 + data[i + 1] * 0.72 + data[i + 2] * 0.07; if (l > MOST) { const k = MOST / l; data[i] *= k; data[i + 1] *= k; data[i + 2] *= k; } }
}

function sunDirection(hdr) {
  const { data, width, height } = hdr.image;
  let best = -1, bx = 0, by = 0;
  for (let y = 0; y < height / 2; y += 2) for (let x = 0; x < width; x += 2) {
    const i = (y * width + x) * 4, l = data[i] + data[i + 1] + data[i + 2];
    if (l > best) { best = l; bx = x; by = y; }
  }
  // Data row 0 is the top of the picture for .hdr files (flipY is off for data textures).
  const u = (bx + 0.5) / width, v = 1 - (by + 0.5) / height;
  const phi = (u - 0.5) * Math.PI * 2, theta = (v - 0.5) * Math.PI;
  return new THREE.Vector3(Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi)).normalize();
}

/** Seconds, for whatever moves in the wind. */
const WIND = { value: 0 }, NOISE = { value: null }, BLADES = { value: 0 }; // (whether there are blades of grass about the camera, see blades.js)
/** Where drifts of snow lie, from the three noises a place has (0.5 on the whole). */
const DRIFT = 'float drifted(float snow, float n1, float n2, float fine) { float d = n1 * 0.42 + n2 * 0.36 + fine * 0.22, at = mix(0.68, 0.27, snow); return snow <= 0.0 ? 0.0 : smoothstep(at - 0.05, at + 0.07, d); }';
/** Footprints in snow about a point on the field (metres): 1 in the bottom of one. often: how many there are. Each lies somewhere in a square of its own, on three grids laid over each other. */
const PRINTS = `
float printed(vec2 at, float often) {
  float deep = 0.0;
  for (int i = 0; i < 3; i++) {
    float turn = float(i) * 0.9 + 0.1, c = cos(turn), s = sin(turn); vec2 q = vec2(c * at.x - s * at.y, s * at.x + c * at.y) * (2.05 + 0.27 * float(i)) + float(i) * 13.7, cell = floor(q);
    vec4 h = fract(sin(vec4(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(113.5, 271.9)), dot(cell, vec2(246.1, 124.6))) + float(i)) * 43758.5453); if (h.x > often) continue;
    vec2 p = q - cell - 0.5 - (h.yz - 0.5) * 0.4; float a = (h.w - 0.5) * 1.1 - turn; p = vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y);
    p.x += 0.35 * p.y * p.y * (h.w > 0.5 ? 1.0 : -1.0); deep = max(deep, (1.0 - smoothstep(0.5, 1.2, length(p * vec2(9.4 - 5.0 * p.y, 3.7)))) * (0.55 + 0.45 * h.y));
  }
  return deep;
}`;

function grassTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const rnd = mulberry(7);
  // Blades grow in clumps, and the ones at a clump's edge are shorter and rooted a little higher, so that a card's
  // foot is ragged: a straight line of roots shows as a hard edge wherever grass meets bare ground.
  const clumps = Array.from({ length: 9 }, (_, i) => [34 + i * 55.5 + (rnd() - 0.5) * 34, 18 + rnd() * 20, 0.55 + rnd() * 0.45]);
  const blades = [];
  for (let i = 0; i < 210; i++) {
    const [cx, cw, ch] = clumps[Math.floor(rnd() * clumps.length)], off = (rnd() + rnd() - 1) * 1.3, x = Math.max(12, Math.min(500, cx + off * cw));
    const rim = Math.min(1, Math.abs(off)), side = Math.min(1, Math.min(x, 512 - x) / 90);
    blades.push({ x, foot: 256 - rim * rim * 26 - rnd() * 16 - (1 - side) * 14, h: (50 + rnd() * rnd() * 180) * ch * (1 - rim * 0.45) * (0.5 + side * 0.5) + 14, lean: off * 34 + (rnd() - 0.5) * 34, w: 1.5 + rnd() * 2 });
  }
  blades.sort((p, q) => p.foot - q.foot);
  for (const { x, foot, h, lean, w } of blades) {
    const dry = rnd() < 0.2, v = 0.74 + rnd() * 0.4, top = Math.max(4, foot - h);
    const col = (r, gg, b) => `rgb(${Math.round(r * v)},${Math.round(gg * v)},${Math.round(b * v)})`;
    const grad = g.createLinearGradient(0, foot, 0, top);
    grad.addColorStop(0, dry ? col(112, 104, 62) : col(78, 86, 44)); grad.addColorStop(1, dry ? col(168, 158, 104) : col(112, 126, 66));
    g.fillStyle = grad;
    const mid = (k) => foot + (top - foot) * k;
    g.beginPath(); g.moveTo(x - w, foot); g.quadraticCurveTo(x - w * 0.4 + lean * 0.35, mid(0.6), x + lean, top); g.quadraticCurveTo(x + w * 0.6 + lean * 0.35, mid(0.55), x + w, foot); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeGrass(count, radius) {
  const quads = [];
  for (let k = 0; k < 3; k++) {
    // the cards of a tuft stand apart, so that from above it does not read as a star
    const q = new THREE.PlaneGeometry(0.9, 0.4); q.translate(0, 0.19, [0.22, -0.2, 0.05][k]); q.rotateY((k * Math.PI) / 3 + 0.2 + k * 0.35);
    quads.push(q);
  }
  const geo = mergeGeometries(quads);
  const N = geo.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); // lit like the ground it stands on
  const mat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.6 }); mat.defines = { ...mat.defines, LEAFY: '0.9' };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND; sh.uniforms.uBlades = BLADES; sh.uniforms.tMarks = { value: MARKS.texture }; sh.uniforms.uSnow = SNOW; sh.uniforms.tNoise = NOISE;
    // fade tufts into the ground texture with distance instead of popping
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind, uSnow, uBlades; uniform sampler2D tMarks, tNoise; varying float vSteep, vTop, vCold;\n' + DRIFT).replace('#include <project_vertex>', `
      vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float gd = distance(wp.xyz, cameraPosition);
      transformed.y *= 1.0 - smoothstep(55.0, 95.0, gd);
      if (uBlades > 0.0) { float grown = mix(1.0, smoothstep(13.0, 34.0, gd), 1.0 - smoothstep(8.0, 15.0, cameraPosition.y - wp.y)); transformed.y *= grown; transformed *= step(0.02, grown); } // (nearer, there are blades)
      vTop = uv.y; vCold = 0.0;
      if (uSnow > 0.0) { // under a drift the grass is gone
        vec2 su = wp.xz / ${TILE.toFixed(1)};
        vCold = drifted(uSnow, texture2D(tNoise, su * 0.021).r, texture2D(tNoise, su * 0.13 + 0.37).g, texture2D(tNoise, su * 0.7 + 0.4).g);
        transformed *= 1.0 - smoothstep(0.1, 0.6, vCold);
      }
      vec2 mk = texture2D(tMarks, wp.xz / ${MARKS.span.toFixed(1)} + 0.5).rg;
      float trod = max(smoothstep(0.06, 0.6, mk.r), smoothstep(0.1, 0.6, mk.g) * 0.7); // trampled flat, and thinned out
      transformed.y *= 1.0 - 0.86 * trod; transformed.xz *= 1.0 - 0.4 * trod;
      // gusts run across the field: the tops of the blades bend, their feet stay
      float gust = uWind * 1.9 - wp.x * 0.35 - wp.z * 0.26, bend = (sin(gust) + 0.5 * sin(gust * 2.3 + wp.x * 1.7) + 0.6) * 0.045 * uv.y;
      transformed.x += bend * dot(vec2(0.8, 0.6), normalize(instanceMatrix[0].xz)); transformed.z += bend * dot(vec2(0.8, 0.6), normalize(instanceMatrix[2].xz));
      // seen from above a card is only a dark line: there the blades splay away from the eye, and show their sunlit side
      vec3 look = normalize(cameraPosition - wp.xyz); vSteep = max(smoothstep(0.3, 0.85, look.y), smoothstep(7.0, 15.0, cameraPosition.y - wp.y) * 0.9);
      vec2 splay = -normalize(look.xz + vec2(1e-4)) * uv.y * vSteep * 0.34;
      transformed.x += dot(splay, normalize(instanceMatrix[0].xz)); transformed.z += dot(splay, normalize(instanceMatrix[2].xz));
      transformed *= 1.0 - 0.8 * smoothstep(0.34, 0.72, look.y) * smoothstep(6.0, 17.0, cameraPosition.y - wp.y); // (and from high up there is only the ground to see)
      #include <project_vertex>`);
    // Blades are lit as if they were the ground (straight up), whichever way a card faces.
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSteep, vTop, vCold; uniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(0.87)) * 1.03, vSteep);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.11), max(vCold * 0.85, uSnow * 0.8));\ndiffuseColor.rgb *= mix(0.95, 1.32, smoothstep(0.0, 0.55, vTop + vSteep * 0.4));' /* little light gets down to the roots */)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <fog_fragment>', 'auxOut.z = -auxOut.z;\n#include <fog_fragment>'); // (less than nothing: takes no part in the short shadows, see render/post.js)
  };
  // It is laid out in squares, so that those behind the camera, or too far off or too near to be seen, need not be drawn.
  const group = new THREE.Group(), WIDTH = 18, side = Math.ceil((radius * 2) / WIDTH), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let share = 1;
  group.material = mat;
  group.rebuild = () => {
    for (const t of group.children) { t.geometry.dispose(); t.dispose(); } group.clear();
    const rnd = mulberry(99 + F.ox), squares = Array.from({ length: side * side }, () => ({ at: [], col: [], low: 1e9, high: -1e9 }));
    let n = 0;
    for (let tries = 0; tries < count * 3 && n < count; tries++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const cov = coverAt(x, z), t = F.town; if (t && Math.abs(x) < t.half && (z - t.front) * t.side > 0 && (z - t.front) * t.side < t.depth && rnd() < 0.8) continue; // (trodden out where people live)
      if (cov.wet > 0 || rnd() < cov.dirt * 0.95 + 0.05) continue;
      let k = 0.7 + rnd() * 0.7; if (F.stream && fromStream(x, z) < F.stream.half + 7) k *= 1.35; // (it grows rank by the water)
      p.set(x, heightAt(x, z) - 0.035 * k, z); q.setFromAxisAngle(up, rnd() * 6.28); s.set(k, k * (0.6 + rnd() * 0.9), k);
      const S = squares[Math.min(side - 1, Math.floor((x + radius) / WIDTH)) + side * Math.min(side - 1, Math.floor((z + radius) / WIDTH))];
      S.at.push(...m.compose(p, q, s).elements); S.low = Math.min(S.low, p.y); S.high = Math.max(S.high, p.y);
      const v = 0.75 + rnd() * 0.4;
      S.col.push(v * (0.83 + cov.dry * 0.37) * F.tint[0], v * (0.94 + cov.dry * 0.16) * F.tint[1], v * (0.73 + cov.dry * 0.17) * F.tint[2]);
      n++;
    }
    squares.forEach((S, i) => {
      const many = S.col.length / 3; if (!many) return;
      const g = new THREE.BufferGeometry(); g.setIndex(geo.index); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      const t = new THREE.InstancedMesh(g, mat, 0), x = (i % side + 0.5) * WIDTH - radius, z = (Math.floor(i / side) + 0.5) * WIDTH - radius; t.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(S.at), 16); t.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(S.col), 3);
      t.count = Math.round(many * share); t.receiveShadow = true; t.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (S.low + S.high) / 2, z), WIDTH * 0.72 + 0.6 + (S.high - S.low) / 2); t.userData = { x, z, many }; group.add(t);
    });
  };
  /** Shows only the squares that have anything to show from here (see the distances in the shader). */
  group.follow = (camera, ground) => {
    const { x, y, z } = camera.position, near = BLADES.value > 0 && y - ground < 6.5 ? 13 : 0;
    for (const t of group.children) { const u = t.userData, dx = Math.abs(u.x - x), dz = Math.abs(u.z - z), h = WIDTH / 2; t.visible = Math.hypot(Math.max(0, dx - h), Math.max(0, dz - h)) < 94 && Math.hypot(dx + h, dz + h) > near; t.renderOrder = 5 + Math.hypot(dx, dz) * 1e-3; }
  };
  group.thin = (k) => { share = k; for (const t of group.children) t.count = Math.round(t.userData.many * k); };
  return group;
}

/** Has a building material whiten where it faces the sky, by as much snow as there is about, and shine in the rain; what is pale in its picture is smoother than what is dark. */
function weathered(m) {
  if (m.userData.weathered) return; m.userData.weathered = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SNOW; sh.uniforms.uWet = WET; sh.uniforms.tNoise = NOISE;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOnField;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 onField = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        onField = instanceMatrix * onField;
      #endif
      vOnField = (modelMatrix * onField).xyz;`);
    // no two stretches of it have weathered alike: broad patches of light and dark, and long stains where the water runs down
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float homely = 0.0, ajar = 0.0;
        #if defined( USE_COLOR ) && defined( USE_FOG ) // (indoors, in the career's scenes, there is neither mist nor lamplight to look up)
        if (vColor.b < 0.0) { homely = smoothstep(3.0, 5.0, uLampAt.w); ajar = step(vColor.b, -1.0); diffuseColor.b *= ajar > 0.5 ? -(vColor.b + 1.0) / vColor.b : -1.0; } // (a door or a shutter with somebody behind it: see lamp() in dwellings.js)
        #endif
        float alongIt = vOnField.x + vOnField.z, patchy = texture2D(tNoise, vec2(alongIt, vOnField.y * 1.6) * 0.021).r * 0.6 + texture2D(tNoise, vec2(alongIt, vOnField.y) * 0.09 + 0.4).g * 0.4;
        float runs = smoothstep(0.5, 0.85, texture2D(tNoise, vec2(alongIt * 0.23, vOnField.y * 0.018)).b);
        diffuseColor.rgb *= (0.7 + 0.6 * patchy) * mix(vec3(1.0), vec3(0.74, 0.72, 0.68), runs * 0.8);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOnField; uniform sampler2D tNoise; uniform float uSnow, uWet;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * (1.06 - 0.32 * dot(diffuseColor.rgb, vec3(0.33))) * (1.0 - 0.45 * uWet), 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(1.25)) * 0.62, uWet);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (homely > 0.0) { float slat = fract(vOnField.y * 8.5), hearth = 0.8 + 0.2 * texture2D(tNoise, vOnField.xz * 0.013).g; totalEmissiveRadiance += vec3(1.0, 0.36, 0.075) * homely * hearth * mix(0.05 + 0.75 * smoothstep(0.62, 0.74, slat) * smoothstep(1.0, 0.88, slat), 0.18 + 0.5 * texture2D(tNoise, vec2(vOnField.x + vOnField.z, vOnField.y) * 0.16).r, ajar); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float flatUp = (vec4(nonPerturbedNormal, 0.0) * viewMatrix).y, up = mix(flatUp, (vec4(normal, 0.0) * viewMatrix).y, 0.42) + 0.16 * (texture2D(tNoise, vOnField.xz * 0.11 + vOnField.y * 0.07).r - 0.5); // it lies on what the builder made level, and only catches on the roughest of a wall
        float cold = 1.0;
        #ifdef USE_COLOR
        cold = smoothstep(0.13, 0.17, max(vColor.r, vColor.g)); // (the iron and the coals of a brazier are the only things painted so black)
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.56, 0.62), smoothstep(0.25, 0.6, up) * smoothstep(0.1, 0.6, uSnow) * 0.92 * cold);`);
  };
  m.needsUpdate = true;
}

const LOWTREES = (grass) => (grass < 50000 ? 320 : 460);

export async function createWorld(renderer, { assets = ASSETS, grass = 70000, shadowSize = 2048 } = {}) {
  const [tex, treeMaps, hdr, , groundMaps] = await Promise.all([loadTextures(assets), loadTreeMaps(), load(new RGBELoader().setDataType(THREE.FloatType), assets.skyHdr), loadTownTextures(assets), loadGround(grass < 40000)]);
  const scene = new THREE.Scene();
  const noonAt = sunDirection(hdr); unsun(hdr);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();
  scene.fog = new THREE.FogExp2(HAZE, 0.0026);

  const sky = makeSky(tex); scene.add(sky);
  const terrain = makeTerrain(tex); scene.add(terrain);
  const grassMesh = makeGrass(grass, 110); scene.add(grassMesh);
  const blades = grass > 40000 ? makeBlades({ wind: WIND, noise: NOISE, marks: MARKS, drift: DRIFT, heightAt, coverAt, F, tile: TILE }) : null; if (blades) { scene.add(blades); BLADES.value = 1; }
  // (the same sums as the ground's shader does for the woods on the hills)
  const wooded = (x, z) => { const u = x / TILE, v = z / TILE, r = Math.hypot(x, z); return sstep(0.5, 0.56, noiseAt(u * 0.0125 + 0.27, v * 0.0125 + 0.27, 1) * 0.6 + noiseAt(u * 0.05, v * 0.05, 0) * 0.4 + sstep(230, 420, r) * 0.13 - 0.02) * sstep(205, 245, r); };
  const trees = makeTrees(treeMaps, LOWTREES(grass), { F, heightAt, rng: mulberry, wind: WIND, country: blades ? 1100 : 0, wooded }); scene.add(trees);
  const dressing = makeDressing(groundMaps, { F, heightAt, coverAt, rng: mulberry, wind: WIND, plain: grass < 40000, copses: () => trees.copses || [] }); scene.add(dressing);
  const water = makeWater(WIND, NOISE, heightAt); scene.add(water);
  let town = null;
  /**
   * Lays out the ground for a battle. field = { terrain, seed, defender: +1 (the enemy holds the far side) | -1,
   * town: { culture, walls } | null }. Returns what the battle rules need to know about the town, or null.
   */
  function setField({ terrain: kind = 'meadow', seed = 0, defender = 1, town: settlement = null, storm = null, weather = 'fair', snow = 0 } = {}) {
    const rnd = mulberry(seed * 7919 + 17);
    let rampart = null;
    layGround({ terrain: settlement && TERRAINS[kind]?.crest ? 'downs' : storm && TERRAINS[kind]?.water ? 'meadow' : kind, road: !!settlement, seed, defender }, rnd);
    if (settlement) {
      // (a town being stormed stands close: the fight is at its wall, not in front of it)
      const assault = storm && settlement.walls > 0, front = assault ? (defender > 0 ? 60 : -30) : defender > 0 ? 96 : -68;
      rampart = assault ? makeRampart({ walls: settlement.walls, gate: TOWN.gate, half: TOWN.half, breach: storm.breach || 0, works: storm.works || null, defences: storm.defences || null, seed: seed || 1, camp: !!settlement.camp }) : null;
      let level = 0; for (let i = -4; i <= 4; i++) level += rawHeight(i * 20, front) / 9;
      F.town = { ...TOWN, side: defender, front, level, walled: settlement.walls > 0, ditch: rampart?.ditch ? { short: rampart.gaps[1].x } : null, besieged: rampart && !rampart.camp ? rampart.throwers.map((T) => T.x) : null };
    }
    setRows(F.town?.ditch ? DITCH_ROWS.map((d) => F.town.front + F.town.side * d).sort((a, b) => a - b) : null);
    // Where the sun stands: to one side and a little ahead of whoever comes up the field, so that men are lit across, with shadows to stand on. A wall
    // is lit along its face, which shows its stones, by whichever way it faces.
    { const r = rnd(), side = rnd() < 0.5 ? -1 : 1; F.sunAt = side * (settlement ? (defender > 0 ? 1.75 + 0.35 * r : 1.05 + 0.35 * r) : 0.95 + 0.5 * r); }
    SNOW.value = WEATHER[weather]?.snow ? Math.max(0.6, snow) : snow; F.snow = SNOW.value;
    setWeather(weather);
    terrain.rebuild(); water.rebuild(); grassMesh.rebuild(); blades?.rebuild(); trees.rebuild(); dressing.rebuild(); sky.material.uniforms.uRange.value = F.ox * 0.31 + seed % 50;
    if (town) { scene.remove(town); town.dispose(); town = null; }
    if (settlement) { town = makeTown({ ...F.town, culture: settlement.culture, walls: settlement.walls, camp: settlement.camp, seed, heightAt, rampart, plain: grass < 40000 }); scene.add(town);
      // walls and houses get more of the sky's light than the ground does, so that their shaded sides are not black
      town.traverse((o) => { for (const m of o.material ? [o.material].flat() : []) if (m.isMeshStandardMaterial) { m.envMap = scene.environment; m.envMapIntensity = 1.9 * Math.min(1, scene.environmentIntensity / 1.05); weathered(m); } }); turnTown();
      if (town.grove.length) { const g = plantTrees(treeMaps, town.grove.map((o, i) => ({ ...o, kind: o.tall ? 1 : 1 + (i % 2), height: o.tall ? 8 + (i % 3) : 5 + (i % 4) * 0.7, tint: 1.3 })), WIND); g.children.forEach((c) => { c.userData.grove = true; }); town.add(g); }
    }
    return F.town && { side: F.town.side, front: F.town.front, gate: F.town.gate, walled: F.town.walled, rampart, houses: town.houses, heart: town.heart, fires: town.fires, blazes: town.blazes, folk: town.folk };
  }
  const turnTown = () => town.traverse((o) => { if (o.userData.grove) return; for (const m of o.material ? [o.material].flat() : []) if (m.isMeshStandardMaterial) m.envMapRotation.copy(scene.environmentRotation); });
  const sunDir = noonAt;
  if (sunDir.y < 0.35) { sunDir.y = 0.35; sunDir.normalize(); } // keep shadows a readable length
  const noon = sunDir.clone();
  hdr.dispose();
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const R = 46;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  // The same sun once more, giving no light, for the shadows of all that is farther off (see render/chunks.js). They are coarse, and drawn every other frame.
  const FAR = 128, far = shadowSize > 1024 ? new THREE.DirectionalLight(0x000000, 1) : null;
  if (far) {
    far.castShadow = true; far.shadow.mapSize.set(2048, 2048); Object.assign(far.shadow.camera, { left: -FAR, right: FAR, top: FAR, bottom: -FAR, near: 1, far: 460 });
    far.shadow.bias = -0.00022; far.shadow.normalBias = 0.12; far.shadow.radius = 0.7; far.shadow.autoUpdate = false; scene.add(far, far.target);
  }
  // (each map keeps its depth as a picture of its own: see SUNMAPS)
  [sun, far].forEach((l, i) => { if (!l) return; const { x, y } = l.shadow.mapSize; l.shadow.map = new THREE.WebGLRenderTarget(x, y, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: SUNMAPS[i].value }); l.shadow.camera.updateProjectionMatrix(); });
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let beat = 0;

  const texel = (R * 2) / shadowSize;
  const tint = new THREE.Color(), right = new THREE.Vector3(), upv = new THREE.Vector3();
  const rain = makeRain(WIND), flakes = makeSnow(WIND); 
  // with the full pipeline whatever falls is drawn over the finished picture (see render/post.js)
  const front = new THREE.Scene(); (HDR ? front : scene).add(rain, flakes);
  /** The kind of day: where the sun stands and how strong it is, the sky, the haze and the rain (see weather.js). */
  function setWeather(kind) {
    const w = WEATHER[kind] || WEATHER.fair, u = sky.material.uniforms;
    F.weather = WEATHER[kind] ? kind : 'fair';
    const low = w.low ?? noon.y, flat = Math.sqrt(1 - low * low), turn = F.sunAt - Math.atan2(noon.x, noon.z); // (the sky and all its light are turned with it)
    sunDir.set(Math.sin(F.sunAt) * flat, low, Math.cos(F.sunAt) * flat); u.uTurn.value = turn / (Math.PI * 2); scene.environmentRotation.set(0, turn, 0);
    if (town) turnTown();
    right.set(0, 1, 0).cross(sunDir).normalize(); upv.copy(sunDir).cross(right).normalize();
    sun.intensity = w.sun; sun.color.set(w.sunCol);
    scene.environmentIntensity = w.sky; BOUNCE.value = w.bounce * (1 + 0.35 * SNOW.value);
    scene.fog.color.set(w.haze); if (HDR) unfilmic(scene.fog.color); scene.fog.density = F.fog * w.fog; WET.value = w.rain;
    const glow = HDR ? w.glow || 0.05 : 0, A = ATMO.value; tint.set(w.sunCol); A.set([sunDir.x, sunDir.y, sunDir.z, w.low_lying || 0.012, tint.r * glow, tint.g * glow, tint.b * glow, w.grey, w.clouds || 0, 0, 0, 0]);
    u.haze.value.set(w.haze); u.gain.value.set(...w.tint); u.grey.value = w.grey; u.veil.value = w.veil; u.night.value = w.night ? 1 : 0;
    rain.visible = w.rain > 0; flakes.visible = !!w.snow;
    // wet earth and grass are darker
    for (const m of [terrain.material, grassMesh.material]) m.color.setScalar(1 - 0.3 * w.rain); dressing.wet(w.rain);
  }
  const tmp = new THREE.Vector3();
  /** Keeps the shadowed area centred ahead of the camera, snapped to shadow texels so edges do not shimmer. */
  function update(camera, focus, still = false) {
    WIND.value = (performance.now() / 1000) % 3600;
    if (town) town.tick(); blades?.follow(camera); grassMesh.follow(camera, heightAt(camera.position.x, camera.position.z));
    sky.position.copy(camera.position); if (rain.visible) rain.follow(camera); if (flakes.visible) flakes.follow(camera);
    tmp.copy(focus);
    const a = Math.round(tmp.dot(right) / texel) * texel, b = Math.round(tmp.dot(upv) / texel) * texel, c = tmp.dot(sunDir);
    tmp.set(0, 0, 0).addScaledVector(right, a).addScaledVector(upv, b).addScaledVector(sunDir, c);
    sun.target.position.copy(tmp);
    sun.position.copy(tmp).addScaledVector(sunDir, 120);
    sun.target.updateMatrixWorld();
    if (far && (beat++ % (eased > 1 ? 5 : 2) === 0 || still)) {
      const wide = (FAR * 2) / 2048, p = Math.round(focus.dot(right) / wide) * wide, q = Math.round(focus.dot(upv) / wide) * wide;
      far.target.position.set(0, 0, 0).addScaledVector(right, p).addScaledVector(upv, q).addScaledVector(sunDir, c);
      far.position.copy(far.target.position).addScaledVector(sunDir, 230); far.target.updateMatrixWorld(); far.shadow.needsUpdate = true;
    }
    const A = ATMO.value; A[9] = WIND.value * 6.5; A[10] = WIND.value * 4.1 + F.ox;
  }
  /** For a machine that cannot keep up: thinner grass about the camera, then none but the old cards, and the far shadows drawn less often. */
  let eased = 0;
  /** For a slow machine: 0 leaves nothing out, 3 the most. */
  const ease = (n) => { eased = n; if (blades) { blades.thin([1, 0.8, 0.55, 0][n]); BLADES.value = n > 2 ? 0 : 1; } };
  /** Leaves nothing behind that would darken another scene. */
  const calm = () => ATMO.value.fill(0, 8);
  setField();
  /** The water on the field, as the rules want to know it. */
  const waterHere = () => (F.stream ? { depth: (x, z) => waterOver(x, z, heightAt(x, z)), level: F.stream.level, at: F.stream } : null);
  return { scene, dressing, copses: () => (trees.copses || []).filter(([x, z]) => Math.hypot(x, z) < 190), front, calm, ease, waterHere, sun, far, sunDir, terrain, sky, grass: grassMesh, blades, update, heightAt, coverAt, haze: HAZE, setField, field: F };
}
