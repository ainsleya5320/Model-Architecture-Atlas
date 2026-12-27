import { BOUNCE, WET, BREEZE } from '../world/bounce.js';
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
  vec3 looseTo(float w, vec3 fwd, vec3 wind, float pace, float own) {
    float T = wind.z, side = sin(T * 5.2 + own - w * 5.0) + 0.45 * sin(T * 7.3 + own * 2.7 - w * 9.0), beat = sin(T * 10.4 - w * 5.0 + own * 1.7);
    float gust = 0.55 + 0.45 * sin(T * 0.83 + own * 0.35);
    vec3 d = -fwd * pace * (0.72 + 0.22 * beat) + vec3(wind.x, 0.0, wind.y) * gust * (1.0 - 0.7 * pace) + vec3(fwd.z, 0.0, -fwd.x) * side * (0.1 + 0.2 * pace);
    d *= w * 0.25; d.y += dot(d, d) * 1.6 + w * w * 0.05 * pace * (beat + 0.6); return d;
  }`;
/** Shrinks away the gear a man is not using: `stow` is 1 with his sword sheathed (or his spear gone), 2 with his shield slung, 3 with both; 4 more with a spearman's sword drawn. 10: he has thrown it all down; 20: nothing but what he threw down. */
const OTHERS = (stow) => `(${stow} > 15.0 ? step(0.5, held) * step(held, 2.5) : ${stow} > 8.0 ? step(held, 0.5) : held < 0.5 ? 1.0 : held < 1.5 ? step(mod(${stow}, 2.0), 0.5) : held < 2.5 ? step(mod(${stow}, 4.0), 1.5) : held < 3.5 ? step(0.5, mod(${stow}, 2.0)) : held < 4.5 ? step(1.5, mod(${stow}, 4.0)) : held < 5.5 ? step(3.5, ${stow}) : step(${stow}, 3.5))`;
// (32 and over: the player has his cavalry spear in his hand; what is left after taking 32 away says how he carries the rest)
// (and 64: his bow)
export const STOWED = (stow) => `(held > 8.5 ? step(${stow}, 63.5) : held > 7.5 ? step(63.5, ${stow}) : held > 6.5 ? step(31.5, mod(${stow}, 64.0)) : ${OTHERS(`mod(${stow}, 32.0)`)})`;

// smooth random blotches in space, 0..1
const SOIL = `
  float soilAt(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float soil(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(soilAt(i), soilAt(i + vec3(1, 0, 0)), f.x), mix(soilAt(i + vec3(0, 1, 0)), soilAt(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(soilAt(i + vec3(0, 0, 1)), soilAt(i + vec3(1, 0, 1)), f.x), mix(soilAt(i + vec3(0, 1, 1)), soilAt(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

// A horse's hide, worked out from the place on the animal. Its legs, muzzle and ears take the colour of its mane, as a
// bay's do; greys are dappled; and `mark` says which feet are white and whether there is a star or a blaze on the face.
const COAT = `
  if (vHide > 0.5) {
    vec3 h = vRest; float fur = soil(h * vec3(46.0, 13.0, 34.0)), broad = soil(h * 1.9 + 3.0), side = abs(h.x);
    vec3 coat = mix(vec3(dot(vHideC, vec3(0.3, 0.59, 0.11))), vHideC, 0.86) * 0.86 * (0.84 + 0.32 * broad) * (0.9 + 0.2 * fur);
    float pale = smoothstep(0.16, 0.34, vHideC.g) * (1.0 - smoothstep(0.1, 0.3, vHideC.r - vHideC.b));
    float dapple = smoothstep(0.32, 0.62, soil(h * 5.2) * 0.75 + soil(h * 11.0) * 0.25);
    coat *= mix(1.0, 0.62 + 0.55 * dapple, pale * smoothstep(1.5, 2.2, h.y) * smoothstep(2.6, 1.6, h.z));
    coat *= 1.0 + 0.28 * smoothstep(2.35, 1.95, h.y) * smoothstep(1.5, 1.8, h.y); // paler under the belly
    float points = max(max(smoothstep(1.75, 0.95, h.y + (broad - 0.5) * 0.5) * 0.86, smoothstep(3.0, 3.42, h.z) * 0.72), smoothstep(4.45, 4.8, h.y) * 0.7);
    coat = mix(coat, vManeC * (0.8 + 0.5 * fur), points);
    float mark = floor(vMark + 0.5), face = mod(mark, 4.0), feet = floor(mark / 4.0), foot = (h.x > 0.0 ? 1.0 : 0.0) + (h.z > 0.3 ? 2.0 : 0.0);
    float white = mod(floor(feet / exp2(foot)), 2.0) * smoothstep(0.05, -0.05, h.y - 0.62 - foot * 0.09 + (soil(h * 9.0) - 0.5) * 0.35);
    float brow = step(3.6 + (3.4 - h.z) * 1.02, h.y) * step(2.7, h.z), edge = (soil(h * 14.0) - 0.5) * 0.07;
    if (face > 2.5) white = max(white, brow * smoothstep(0.02, -0.02, side - 0.075 + edge) * step(h.y, 4.42));
    else if (face > 1.5) white = max(white, brow * smoothstep(0.02, -0.02, length(vec2(side, (h.y - 4.28) * 0.8)) - 0.075 + edge));
    coat = mix(coat, vec3(0.5, 0.475, 0.43) * (0.8 + 0.25 * fur), white);
    diffuseColor.rgb = coat;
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
/** The number of a face with its lids so far down (0 to 1), as the shader wants it. */
export const lidded = (face, lid) => face + 0.9 * Math.max(0, Math.min(1, lid));

/**
 * One PBR material for every soldier. Per-vertex `tintMask` (cloth, accent, skin) is multiplied by
 * three colours that come from uniforms (single figure) or instance attributes (crowd).
 * The head takes its colour from the sheet of faces instead of the atlas: which face is a uniform
 * (single figure) or rides in the fourth component of the instance's skin tint (crowd). Head
 * vertices are the ones whose UVs lie in the atlas's top-left quarter (see headUV in atlas.js).
 */
export function makeSoldierMaterial(maps, { instanced = false, tints, face = 0, hide = false } = {}) {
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
    wear: { value: new THREE.Vector2(0, 0) }, // how dirty, how bloodied
  };
  mat.userData.uniforms = u;
  // where a single figure's body was a frame ago (see figure.js); a crowd's men each carry their own (see crowd.js)
  if (!instanced) Object.assign(u, { wasBones: { value: null } });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.uniforms.uNowVP = MOTION.now; sh.uniforms.uWasVP = MOTION.was; sh.uniforms.uMoving = MOTION.on; sh.uniforms.uWet = WET; sh.uniforms.uBreeze = BREEZE;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tintMask;
        ${instanced ? 'attribute vec3 iTintCloth; attribute vec3 iTintAccent; attribute vec4 iTintSkin;' : 'uniform vec3 tintCloth; uniform vec3 tintAccent; uniform vec3 tintSkin; uniform float faceIndex; uniform float stow; attribute float held; uniform float pace; uniform vec3 uBreeze;' + LOOSE_CLOTH}
        varying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear; varying vec3 vSkin;
        uniform mat4 uNowVP, uWasVP; varying vec3 vNowAt, vWasAt; vec4 wasAt;
        ${instanced ? '' : 'uniform highp sampler2D wasBones; mat4 wasBone(float i) { int w = textureSize(wasBones, 0).x, j = int(i) * 4, x = j % w, y = j / w; return mat4(texelFetch(wasBones, ivec2(x, y), 0), texelFetch(wasBones, ivec2(x + 1, y), 0), texelFetch(wasBones, ivec2(x + 2, y), 0), texelFetch(wasBones, ivec2(x + 3, y), 0)); }'}
        ${hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : ''}
        ${instanced ? '' : 'uniform vec2 wear;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = mix(vec3(1.0), ${instanced ? 'iTintCloth' : 'tintCloth'}, tintMask.x) * mix(vec3(1.0), ${instanced ? 'iTintAccent' : 'tintAccent'}, tintMask.y) * mix(vec3(1.0), ${instanced ? 'iTintSkin.rgb' : 'tintSkin'}, tintMask.z);
        ${hide ? 'vHide = tintMask.z; vMark = iTintSkin.w; vHideC = iTintSkin.rgb; vManeC = iTintAccent;' : ''}
        vRest = position; vWear = ${instanced ? 'mod(iWear.xy, 2.0)' : 'wear'};
        float faceLid = ${instanced ? 'iTintSkin.w' : 'faceIndex'}, faceN = floor(faceLid + 0.001), faceRow = floor(faceN / 4.0 + 0.01);
        vFace = uv.x < 0.4999 && uv.y > 0.5001 ? vec3((faceN - faceRow * 4.0 + uv.x * 2.0) * 0.25, (1.0 - faceRow) * 0.5 + uv.y - 0.5, 1.0 + max(0.0, faceLid - faceN) / 0.9) : vec3(0.5, 0.5, 0.0);
        vSkin = vec3(uv.x - 2.0, uv.y, 1.0); if (uv.x > 1.5) vMapUv = vNormalMapUv = vRoughnessMapUv = vMetalnessMapUv = vec2(${tileUV('skin', 0.5, 0.5).map((x) => x.toFixed(5))}); else vSkin = vec3(0.5, 0.5, 0.0); // the body has a picture of its own`);
    if (!instanced) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `transformed *= ${STOWED('stow')};
      vec3 blown = looseTo(looseOf(held), vec3(0.0, 0.0, 1.0), vec3(0.0, -0.3, uBreeze.z), pace, 1.0); transformed += blown;
      #ifdef USE_SKINNING
      { vec4 at = bindMatrix * vec4(position, 1.0); wasAt = vec4((wasBone(skinIndex.x) * at * skinWeight.x + wasBone(skinIndex.y) * at * skinWeight.y + wasBone(skinIndex.z) * at * skinWeight.z + wasBone(skinIndex.w) * at * skinWeight.w).xyz + blown, 1.0); }
      #else
      wasAt = vec4(position, 1.0);
      #endif
      #include <project_vertex>`);
    // how far this point has moved on the screen since the last frame
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNowAt = (uNowVP * modelMatrix * vec4(transformed, 1.0)).xyw; vWasAt = (uWasVP * wasAt).xyw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear; varying vec3 vSkin; varying vec3 vNowAt, vWasAt; uniform float uMoving, uWet; uniform sampler2D faceMap, skinMap;' + (hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : '') + SOIL + LIDS)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.62, shut);')
      .replace('#include <map_fragment>', `vec4 atlasColor = mix(texture2D(map, vMapUv), texture2D(faceMap, vFace.xy), step(0.5, vFace.z));
float shut = vFace.z > 1.02 && vFace.z < 2.1 ? lids(atlasColor.rgb, vFace.z - 1.0) : 0.0;
if (vSkin.z > 0.5) atlasColor = texture2D(skinMap, vSkin.xy);
diffuseColor *= atlasColor;
diffuseColor.rgb *= vTint;
${hide ? COAT : ''}
        // the battle on him: mud from the ground up, dust all over, and blood in splashes (vRest is where the point lies on the man at rest)
        float sn = soil(vRest * 7.0), sf = soil(vRest * 27.0 + 5.0), skinOff = vFace.z > 0.5 ? 0.45 : 1.0;
        float mud = clamp(vWear.x * (smoothstep(0.95, 0.0, vRest.y + (sn - 0.5) * 0.7) * 1.1 + smoothstep(0.45, 0.8, sn * 0.6 + sf * 0.4) * 0.45), 0.0, 0.85) * skinOff;
        float gore = vWear.y < 0.01 ? 0.0 : smoothstep(0.0, 0.16, sn * 0.62 + sf * 0.38 - mix(0.8, 0.52, vWear.y)) * smoothstep(0.2, 0.75, vRest.y) * (vFace.z > 0.5 ? 0.5 : 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.115, 0.075) * (0.7 + 0.6 * sf), mud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.092, 0.009, 0.007) * (0.6 + 0.8 * sf), gore);`);
    // Mail: rows of rings, each row leaning the other way from the last, and here and there one that catches the light. Farther off, where
    // single rings are lost, it is worked out for patches of them, so that it never smooths out into plain cloth. It sags in folds of its own.
    // And steel is greyer than the sky it reflects.
    if (!hide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tile = floor(vMapUv * 4.0); bool own = vSkin.z < 0.5 && vFace.z < 0.5, mail = own && tile.x == 1.0 && tile.y == 1.0, steel = own && ((tile.x == 3.0 && tile.y == 2.0) || (tile.x == 2.0 && tile.y == 2.0));
        if (mail) {
          float step2 = max(0.0, log2(length(vViewPosition) * 0.0032 / 0.006)), part = fract(step2), glint = 0.0, row = 0.0, ring = 0.0; vec2 tip = vec2(0.0); step2 = floor(step2);
          for (int i = 0; i < 2; i++) {
            float k = i == 0 ? 1.0 - part : part; vec2 q = vMapUv * vec2(128.0, 256.0) / exp2(step2 + float(i)); float r = floor(q.y), odd = mod(r, 2.0); q.x += odd * 0.5;
            vec2 cell = floor(q), in1 = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(113.5, 271.9)))) * 43758.5453);
            float d = length(in1 * vec2(1.0, 0.85)); tip += k * ((h.xy - 0.5) * 0.7 + in1 * 0.9); glint += k * smoothstep(0.82, 1.0, h.z); ring += k * (smoothstep(0.12, 0.3, d) - 0.8 * smoothstep(0.38, 0.56, d)); row += k * (odd - 0.5);
          }
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), sideV = normalize(cross(upV, normal) + 1e-4);
          normal = normalize(normal + sideV * tip.x * 0.55 + upV * (tip.y * 0.5 + row * 0.35));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))), 0.7) * vec3(1.12, 1.0, 0.86) * (0.5 + 1.15 * ring + 1.5 * glint + 0.2 * row);
        } else if (steel) diffuseColor.rgb *= vec3(1.12, 1.0, 0.84);
      }`);
    // cloth hangs in folds: long ones where it falls, short ones where it is gathered at the belt. Worked out from the place on the man
    if (!hide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tile = floor(vMapUv * 4.0); float cloth = vSkin.z > 0.5 || vFace.z > 0.5 ? 0.0 : (tile.x > 2.5 && tile.y > 2.5) ? 1.0 : (tile.x == 1.0 && tile.y == 0.0) ? 0.9 : (tile.x == 1.0 && tile.y == 1.0) ? 0.8 : 0.0;
        cloth *= smoothstep(26.0, 10.0, length(vViewPosition));
        if (cloth > 0.01) {
          float gather = smoothstep(0.22, 0.0, abs(vRest.y - 1.03)), sway = soil(vRest * 6.0 + 9.0);
          float fold = soil(vec3(vRest.x * 21.0 + sway * 3.0, (vRest.y - 1.03) * 5.0 + sway * 2.0, vRest.z * 21.0)); fold = mix(fold, 1.0 - abs(2.0 * fold - 1.0), 0.55) + mix(0.2, 0.75, gather) * soil(vRest * vec3(38.0, 30.0, 38.0) + 2.0);
          float far = smoothstep(0.12, 0.32, length(fwidth(vRest)) * 21.0); if (far > 0.0) fold = mix(fold, soil(vec3(vRest.x * 9.0, vRest.y * 4.0, vRest.z * 9.0) + 4.0), far); // (from farther off the small folds would only make specks)
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), across = cross(dy, normal), down = cross(normal, dx); float det = dot(dx, across);
          vec2 slope = vec2(dFdx(fold), dFdy(fold)) * 0.017 * cloth;
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * across + slope.y * down));
          diffuseColor.rgb *= mix(1.0, 0.72 + 0.4 * fold, cloth);
        } }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (hide ? 'if (vHide > 0.5) roughnessFactor = 0.56; else if (vColor.r < 0.01) roughnessFactor = 0.12;\n' : '') + 'roughnessFactor = mix(mix(roughnessFactor, 0.95, mud), 0.55, gore) * (1.0 - 0.45 * uWet);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (hide ? 'if (vHide > 0.5) metalnessFactor = 0.0;\n' : '') + 'metalnessFactor *= (1.0 - mud) * (1.0 - gore);');
    sh.uniforms.uBounce = BOUNCE; sh.fragmentShader = 'uniform float uBounce;\n' + sh.fragmentShader;
    // light thrown back up from sunlit ground and grass: without it every shaded cloak, shield and horse goes black
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float up = normalize((vec4(normal, 0.0) * viewMatrix).xyz).y;
      outgoingLight += diffuseColor.rgb * (1.0 - metalnessFactor * 0.8) * mix(vec3(0.62, 0.58, 0.44), vec3(0.34, 0.4, 0.5), up * 0.5 + 0.5) * 0.85 * uBounce;
      #include <opaque_fragment>
      auxOut.xy = (vNowAt.xy / vNowAt.z - vWasAt.xy / vWasAt.z) * 0.5 * uMoving; auxOut.w = 1.0;`);
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'soldier' + (instanced ? 'I' : 'S') + (hide ? 'H' : '');
  return mat;
}
