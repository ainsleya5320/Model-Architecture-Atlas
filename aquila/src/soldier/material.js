import { BOUNCE, WET } from '../world/bounce.js';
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

/** Shrinks away the gear a man is not using: `stow` is 1 with his sword sheathed (or his spear gone), 2 with his shield slung, 3 with both; 4 more with a spearman's sword drawn. */
export const STOWED = (stow) => `(held < 0.5 ? 1.0 : held < 1.5 ? step(mod(${stow}, 2.0), 0.5) : held < 2.5 ? step(mod(${stow}, 4.0), 1.5) : held < 3.5 ? step(0.5, mod(${stow}, 2.0)) : held < 4.5 ? step(1.5, mod(${stow}, 4.0)) : held < 5.5 ? step(3.5, ${stow}) : step(${stow}, 3.5))`;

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
    wear: { value: new THREE.Vector2(0, 0) }, // how dirty, how bloodied
  };
  mat.userData.uniforms = u;
  // where a single figure's body was a frame ago (see figure.js); a crowd's men each carry their own (see crowd.js)
  if (!instanced) Object.assign(u, { wasBones: { value: null } });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.uniforms.uNowVP = MOTION.now; sh.uniforms.uWasVP = MOTION.was; sh.uniforms.uMoving = MOTION.on; sh.uniforms.uWet = WET;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tintMask;
        ${instanced ? 'attribute vec3 iTintCloth; attribute vec3 iTintAccent; attribute vec4 iTintSkin;' : 'uniform vec3 tintCloth; uniform vec3 tintAccent; uniform vec3 tintSkin; uniform float faceIndex; uniform float stow; attribute float held;'}
        varying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear; varying vec3 vSkin;
        uniform mat4 uNowVP, uWasVP; varying vec3 vNowAt, vWasAt; vec4 wasAt;
        ${instanced ? '' : 'uniform highp sampler2D wasBones; mat4 wasBone(float i) { int w = textureSize(wasBones, 0).x, j = int(i) * 4, x = j % w, y = j / w; return mat4(texelFetch(wasBones, ivec2(x, y), 0), texelFetch(wasBones, ivec2(x + 1, y), 0), texelFetch(wasBones, ivec2(x + 2, y), 0), texelFetch(wasBones, ivec2(x + 3, y), 0)); }'}
        ${hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : ''}
        ${instanced ? '' : 'uniform vec2 wear;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = mix(vec3(1.0), ${instanced ? 'iTintCloth' : 'tintCloth'}, tintMask.x) * mix(vec3(1.0), ${instanced ? 'iTintAccent' : 'tintAccent'}, tintMask.y) * mix(vec3(1.0), ${instanced ? 'iTintSkin.rgb' : 'tintSkin'}, tintMask.z);
        ${hide ? 'vHide = tintMask.z; vMark = iTintSkin.w; vHideC = iTintSkin.rgb; vManeC = iTintAccent;' : ''}
        vRest = position; vWear = ${instanced ? 'iWear.xy' : 'wear'};
        float faceN = ${instanced ? 'iTintSkin.w' : 'faceIndex'}, faceRow = floor(faceN / 4.0 + 0.01);
        vFace = uv.x < 0.4999 && uv.y > 0.5001 ? vec3((faceN - faceRow * 4.0 + uv.x * 2.0) * 0.25, (1.0 - faceRow) * 0.5 + uv.y - 0.5, 1.0) : vec3(0.5, 0.5, 0.0);
        vSkin = vec3(uv.x - 2.0, uv.y, 1.0); if (uv.x > 1.5) vMapUv = vNormalMapUv = vRoughnessMapUv = vMetalnessMapUv = vec2(${tileUV('skin', 0.5, 0.5).map((x) => x.toFixed(5))}); else vSkin = vec3(0.5, 0.5, 0.0); // the body has a picture of its own`);
    if (!instanced) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `transformed *= ${STOWED('stow')};
      #ifdef USE_SKINNING
      { vec4 at = bindMatrix * vec4(position, 1.0); wasAt = vec4((wasBone(skinIndex.x) * at * skinWeight.x + wasBone(skinIndex.y) * at * skinWeight.y + wasBone(skinIndex.z) * at * skinWeight.z + wasBone(skinIndex.w) * at * skinWeight.w).xyz, 1.0); }
      #else
      wasAt = vec4(position, 1.0);
      #endif
      #include <project_vertex>`);
    // how far this point has moved on the screen since the last frame
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvNowAt = (uNowVP * modelMatrix * vec4(transformed, 1.0)).xyw; vWasAt = (uWasVP * wasAt).xyw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear; varying vec3 vSkin; varying vec3 vNowAt, vWasAt; uniform float uMoving, uWet; uniform sampler2D faceMap, skinMap;' + (hide ? 'varying float vHide, vMark; varying vec3 vHideC, vManeC;' : '') + SOIL)
      .replace('#include <map_fragment>', `vec4 atlasColor = mix(texture2D(map, vMapUv), texture2D(faceMap, vFace.xy), step(0.5, vFace.z));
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
    // cloth hangs in folds: long ones where it falls, short ones where it is gathered at the belt. Worked out from the place on the man
    if (!hide) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 tile = floor(vMapUv * 4.0); float cloth = vSkin.z > 0.5 || vFace.z > 0.5 ? 0.0 : (tile.x > 2.5 && tile.y > 2.5) ? 1.0 : (tile.x == 1.0 && tile.y == 0.0) ? 0.9 : (tile.x == 1.0 && tile.y == 1.0) ? 0.5 : 0.0;
        cloth *= smoothstep(26.0, 10.0, length(vViewPosition));
        float gather = smoothstep(0.22, 0.0, abs(vRest.y - 1.03)), sway = soil(vRest * 6.0 + 9.0);
        float fold = soil(vec3(vRest.x * 21.0 + sway * 3.0, (vRest.y - 1.03) * 5.0 + sway * 2.0, vRest.z * 21.0)); fold = mix(fold, 1.0 - abs(2.0 * fold - 1.0), 0.55) + mix(0.2, 0.75, gather) * soil(vRest * vec3(38.0, 30.0, 38.0) + 2.0);
        if (cloth > 0.01) {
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
