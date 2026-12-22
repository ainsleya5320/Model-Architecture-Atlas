import * as THREE from 'three';
import { ASSETS } from '../assets.js';

let maps;
export async function loadSoldierMaps(urls = ASSETS) {
  if (maps) return maps;
  const L = new THREE.TextureLoader();
  const [col, nor, orm, faces] = await Promise.all([urls.atlasCol, urls.atlasNor, urls.atlasOrm, urls.facesCol].map((f) => L.loadAsync(f)));
  col.colorSpace = faces.colorSpace = THREE.SRGBColorSpace;
  for (const t of [col, nor, orm, faces]) { t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  maps = { col, nor, orm, faces };
  return maps;
}

/** Shrinks away the gear a man is not using: `stow` is 1 with his sword sheathed, 2 with his shield slung, 3 with both. */
export const STOWED = (stow) => `(held < 0.5 ? 1.0 : held < 1.5 ? step(mod(${stow}, 2.0), 0.5) : held < 2.5 ? step(${stow}, 1.5) : held < 3.5 ? step(0.5, mod(${stow}, 2.0)) : step(1.5, ${stow}))`;

// smooth random blotches in space, 0..1
const SOIL = `
  float soilAt(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float soil(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(soilAt(i), soilAt(i + vec3(1, 0, 0)), f.x), mix(soilAt(i + vec3(0, 1, 0)), soilAt(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(soilAt(i + vec3(0, 0, 1)), soilAt(i + vec3(1, 0, 1)), f.x), mix(soilAt(i + vec3(0, 1, 1)), soilAt(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;

/**
 * One PBR material for every soldier. Per-vertex `tintMask` (cloth, accent, skin) is multiplied by
 * three colours that come from uniforms (single figure) or instance attributes (crowd).
 * The head takes its colour from the sheet of faces instead of the atlas: which face is a uniform
 * (single figure) or rides in the fourth component of the instance's skin tint (crowd). Head
 * vertices are the ones whose UVs lie in the atlas's top-left quarter (see headUV in atlas.js).
 */
export function makeSoldierMaterial(maps, { instanced = false, tints, face = 0 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, map: maps.col, normalMap: maps.nor, roughnessMap: maps.orm, metalnessMap: maps.orm, metalness: 1, roughness: 1, envMapIntensity: 1 });
  mat.normalScale.set(1, 1);
  const u = {
    tintCloth: { value: new THREE.Color(tints?.cloth ?? 0x8a2a22) },
    tintAccent: { value: new THREE.Color(tints?.accent ?? 0xffffff) },
    tintSkin: { value: new THREE.Color(tints?.skin ?? 0xffffff) },
    faceMap: { value: maps.faces },
    faceIndex: { value: face },
    stow: { value: 0 },
    wear: { value: new THREE.Vector2(0, 0) }, // how dirty, how bloodied
  };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tintMask;
        ${instanced ? 'attribute vec3 iTintCloth; attribute vec3 iTintAccent; attribute vec4 iTintSkin;' : 'uniform vec3 tintCloth; uniform vec3 tintAccent; uniform vec3 tintSkin; uniform float faceIndex; uniform float stow; attribute float held;'}
        varying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear;
        ${instanced ? 'attribute vec2 iWear;' : 'uniform vec2 wear;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = mix(vec3(1.0), ${instanced ? 'iTintCloth' : 'tintCloth'}, tintMask.x) * mix(vec3(1.0), ${instanced ? 'iTintAccent' : 'tintAccent'}, tintMask.y) * mix(vec3(1.0), ${instanced ? 'iTintSkin.rgb' : 'tintSkin'}, tintMask.z);
        vRest = position; vWear = ${instanced ? 'iWear' : 'wear'};
        float faceN = ${instanced ? 'iTintSkin.w' : 'faceIndex'}, faceRow = floor(faceN / 4.0 + 0.01);
        vFace = uv.x < 0.4999 && uv.y > 0.5001 ? vec3((faceN - faceRow * 4.0 + uv.x * 2.0) * 0.25, (1.0 - faceRow) * 0.5 + uv.y - 0.5, 1.0) : vec3(0.5, 0.5, 0.0);`);
    if (!instanced) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `transformed *= ${STOWED('stow')};\n#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vFace; varying vec3 vRest; varying vec2 vWear; uniform sampler2D faceMap;' + SOIL)
      .replace('#include <map_fragment>', `vec4 atlasColor = mix(texture2D(map, vMapUv), texture2D(faceMap, vFace.xy), step(0.5, vFace.z));
diffuseColor *= atlasColor;
diffuseColor.rgb *= vTint;
        // the battle on him: mud from the ground up, dust all over, and blood in splashes (vRest is where the point lies on the man at rest)
        float sn = soil(vRest * 7.0), sf = soil(vRest * 27.0 + 5.0), skinOff = vFace.z > 0.5 ? 0.45 : 1.0;
        float mud = clamp(vWear.x * (smoothstep(0.95, 0.0, vRest.y + (sn - 0.5) * 0.7) * 1.1 + smoothstep(0.45, 0.8, sn * 0.6 + sf * 0.4) * 0.45), 0.0, 0.85) * skinOff;
        float gore = vWear.y < 0.01 ? 0.0 : smoothstep(0.0, 0.16, sn * 0.62 + sf * 0.38 - mix(0.8, 0.52, vWear.y)) * smoothstep(0.2, 0.75, vRest.y) * (vFace.z > 0.5 ? 0.5 : 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.115, 0.075) * (0.7 + 0.6 * sf), mud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.092, 0.009, 0.007) * (0.6 + 0.8 * sf), gore);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.95, mud), 0.55, gore);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= (1.0 - mud) * (1.0 - gore);');
    // light thrown back up from sunlit ground and grass: without it every shaded cloak, shield and horse goes black
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float up = normalize((vec4(normal, 0.0) * viewMatrix).xyz).y;
      outgoingLight += diffuseColor.rgb * (1.0 - metalnessFactor * 0.8) * mix(vec3(0.62, 0.58, 0.44), vec3(0.34, 0.4, 0.5), up * 0.5 + 0.5) * 0.85;
      #include <opaque_fragment>`);
    mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => 'soldier' + (instanced ? 'I' : 'S');
  return mat;
}
