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
  };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tintMask;
        ${instanced ? 'attribute vec3 iTintCloth; attribute vec3 iTintAccent; attribute vec4 iTintSkin;' : 'uniform vec3 tintCloth; uniform vec3 tintAccent; uniform vec3 tintSkin; uniform float faceIndex; uniform float stow; attribute float held;'}
        varying vec3 vTint; varying vec3 vFace;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = mix(vec3(1.0), ${instanced ? 'iTintCloth' : 'tintCloth'}, tintMask.x) * mix(vec3(1.0), ${instanced ? 'iTintAccent' : 'tintAccent'}, tintMask.y) * mix(vec3(1.0), ${instanced ? 'iTintSkin.rgb' : 'tintSkin'}, tintMask.z);
        float faceN = ${instanced ? 'iTintSkin.w' : 'faceIndex'}, faceRow = floor(faceN / 4.0 + 0.01);
        vFace = uv.x < 0.4999 && uv.y > 0.5001 ? vec3((faceN - faceRow * 4.0 + uv.x * 2.0) * 0.25, (1.0 - faceRow) * 0.5 + uv.y - 0.5, 1.0) : vec3(0.5, 0.5, 0.0);`);
    if (!instanced) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `transformed *= ${STOWED('stow')};\n#include <project_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vFace; uniform sampler2D faceMap;')
      .replace('#include <map_fragment>', 'vec4 atlasColor = mix(texture2D(map, vMapUv), texture2D(faceMap, vFace.xy), step(0.5, vFace.z));\ndiffuseColor *= atlasColor;\ndiffuseColor.rgb *= vTint;');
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
