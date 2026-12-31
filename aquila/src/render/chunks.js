// What every material in the game shares, put into three.js's own shader pieces so that nothing is left out:
//  - a second output beside the colour (`auxOut`): how far the point has moved on the screen since the last frame (xy), how
//    much of its light comes straight from the sun (z; negative for grass, which neither casts nor takes the short shadows), and whether the movement is its own (w: 1; 2 if it is small and flies) or only the camera's (0);
//  - haze that lies low, thins with height, and glows towards the sun.
// The full pipeline (post.js) draws the scene in linear light and turns it into a picture afterwards. With the lighter
// graphics setting the scene is drawn straight to the screen, and the second output goes nowhere.
import * as THREE from 'three';
import { settings } from '../settings.js';

const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('q');
/** Can this machine draw into the kind of picture the full pipeline needs? */
function able() {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2'), ok = !!gl?.getExtension('EXT_color_buffer_float');
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); return ok;
}
/** Is the scene drawn in linear light, to be finished by post.js? Settled once, when the page loads. */
export const HDR = (asked || settings.quality) !== 'low' && able();
export const EXPOSURE = 0.82;

/**
 * Shared by every material that knows about haze: [direction to the sun, how fast haze thins with height], [colour of the glow about
 * the sun, how grey the sky is], [how dark the shadows of clouds are, how far they have drifted (x, z), nothing]. The last four are for the
 * battlefield alone: whoever else sets the rest leaves them at 0.
 */
export const ATMO = { value: new Float32Array(12) };
/**
 * Firelight (see world/lamps.js): a map of the field from above, and where it lies: [middle x, z, one over its width, how much firelight counts for].
 * With the last at 0, by day, nothing is looked up.
 */
export const LAMPAT = { value: new Float32Array(4) }, LAMPS = { value: new THREE.DataTexture(new Uint16Array(160 * 160 * 4), 160, 160, THREE.RGBAFormat, THREE.HalfFloatType) };
{ const t = LAMPS.value; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.clone = () => t; } // (one map for all: three.js would give every material a copy)
/** The camera's unjittered view-projection now and a frame ago, and 0 when movement is to be ignored (a picture being left to settle). */
export const MOTION = { now: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() }, on: { value: 1 } };

/**
 * How much finer than it would by itself the graphics card is to read every picture on every surface, in halvings (0 as it comes, -1 twice as fine). When the
 * scene is drawn with fewer dots than the screen has, the card takes coarser pictures to match, and what they have lost cannot be gathered again from frame to
 * frame (see post.js); so then they are read as finely as for the whole screen. (Four numbers, as an array is what three.js does not copy for each material.)
 */
export const MIP = { value: new Float32Array(4) };

// ---------- the filmic curve (three.js's ACES fit) and its inverse ----------
const IN = [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777], OUT = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
const inverse = (m) => new THREE.Matrix3().set(...m).invert(), toIN = inverse(IN), toOUT = inverse(OUT);
const glsl = (m) => `mat3(${m.elements.map((v) => v.toFixed(7)).join(', ')})`, rows = (m) => glsl(new THREE.Matrix3().set(...m));
export const FILMIC = `
  vec3 filmic(vec3 c) {
    c = ${rows(IN)} * (c * ${(EXPOSURE / 0.6).toFixed(5)});
    c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
    return clamp(${rows(OUT)} * c, 0.0, 1.0);
  }`;
/** The light that comes out of the filmic curve as a given colour: for things painted as they should look on the screen. */
export const UNFILMIC = `
  vec3 unfilmic(vec3 c) {
    vec3 y = clamp(${glsl(toOUT)} * min(c, vec3(0.97)), 0.0, 0.975);
    vec3 a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.4329510 * y, k = -0.000090537 - 0.238081 * y;
    return max(${glsl(toIN)} * ((-b + sqrt(b * b - 4.0 * a * k)) / (2.0 * a)), 0.0) * ${(0.6 / EXPOSURE).toFixed(5)};
  }`;
/** The same for a THREE.Color. */
export function unfilmic(col) {
  const v = new THREE.Vector3(Math.min(0.97, col.r), Math.min(0.97, col.g), Math.min(0.97, col.b)).applyMatrix3(toOUT);
  for (const k of ['x', 'y', 'z']) { const y = Math.max(0, Math.min(0.975, v[k])), a = 1 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -0.000090537 - 0.238081 * y; v[k] = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a); }
  v.applyMatrix3(toIN).multiplyScalar(0.6 / EXPOSURE); return col.setRGB(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z));
}

export const SUNGLOW = 'float sunGlow(vec3 dir, vec3 sun) { float k = max(0.0, dot(dir, sun)); return 0.35 * k * k * k * k + 0.65 * pow(k, 48.0); }';
/** How much of the sun reaches a place on the field (1 all of it) past the clouds, whose shadows cross it on the wind. */
export const CLOUDS = `
  float skyH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
  float skyN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(skyH(i), skyH(i + vec2(1.0, 0.0)), f.x), mix(skyH(i + vec2(0.0, 1.0)), skyH(i + vec2(1.0, 1.0)), f.x), f.y); }
  float cloudShade(vec3 at) {
    if (uAtmo[2].x <= 0.0) return 1.0;
    vec2 p = (at.xz - uAtmo[0].xz / max(0.2, uAtmo[0].y) * at.y + uAtmo[2].yz) / 150.0;
    float n = skyN(p) * 0.6 + skyN(p * 2.3 + 7.0) * 0.28 + skyN(p * 5.1 + 3.0) * 0.12;
    return 1.0 - uAtmo[2].x * smoothstep(0.54, 0.68, n);
  }`;
/** For a shader of our own that is part of the scene: declares the second output. It says nothing there unless it writes `auxOut`. */
export const AUX = 'layout(location = 1) out highp vec4 outAux;\n';

/**
 * The sun's two shadow maps on the battlefield (near, far), as depth pictures that the graphics card itself compares a depth with, four dots at a time.
 * Whoever draws with them says so by asking the renderer for plain PCF shadows, which nobody else in the game does; world.js puts them to use.
 */
export const SUNMAPS = [0, 1].map(() => { const t = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; t.clone = () => t; return { value: t }; });

const C = THREE.ShaderChunk;
// (`attribute` is a word that three.js gives only to vertex shaders, where a picture has no finer or coarser)
C.common += `
#ifndef attribute
  uniform vec4 uMip;
  #undef texture2D
  #define texture2D(s, uv) texture(s, uv, uMip.x)
#endif`;
// (for shaders of our own whose colours are meant as seen on the screen)
C.display_pars_fragment = HDR ? UNFILMIC : '';
C.display_fragment = HDR ? 'gl_FragColor.rgb = unfilmic(gl_FragColor.rgb);' : '#include <colorspace_fragment>';
C.fog_pars_vertex = '#ifdef USE_FOG\n  varying vec3 vFogPos;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n  vFogPos = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `
  ${AUX}
  vec4 auxOut = vec4(0.0);
  #ifdef USE_FOG
    uniform vec3 fogColor; varying vec3 vFogPos; uniform vec4 uAtmo[3]; uniform sampler2D uLamps; uniform vec4 uLampAt;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear, fogFar;
    #endif
    ${SUNGLOW}
    ${CLOUDS}
  #endif`;
C.fog_fragment = `
  #ifdef USE_FOG
    float fogLen = max(1e-3, length(vFogPos)); vec3 fogDir = (vec4(vFogPos / fogLen, 0.0) * viewMatrix).xyz;
    #ifdef FOG_EXP2
      float fogLow = exp(-clamp(uAtmo[0].w * (cameraPosition.y + 0.5 * fogLen * fogDir.y), -0.5, 6.0));
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogLen * fogLen * fogLow);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, fogLen);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uAtmo[1].rgb * sunGlow(fogDir, uAtmo[0].xyz), fogFactor);
  #endif
  outAux = auxOut;`;
// under a grey sky the light from all round, and what armour and water reflect of it, is grey too
C.lights_fragment_maps += `
  #if defined( USE_FOG ) && defined( RE_IndirectDiffuse )
    iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(0.3, 0.55, 0.15))), uAtmo[1].w * 0.8);
  #endif
  #if defined( USE_FOG ) && defined( RE_IndirectSpecular )
    radiance = mix(radiance, vec3(dot(radiance, vec3(0.3, 0.55, 0.15))), uAtmo[1].w * 0.8) * (1.0 - 0.55 * uAtmo[1].w);
  #endif`;
// The sun's shadows: sharp ones about the camera, and beyond them a second, coarser picture of the whole field, carried by a second light that
// gives none of its own. And its light comes and goes with the clouds. (A material may define LEAFY: how much light comes through it from behind.)
{
  const was = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;', src = C.lights_fragment_begin;
  if (!src.includes(was)) console.warn('the sun has no far shadows: three.js has changed its lights');
  // (the same soft edge as three.js's own soft shadows, three dots wide and smooth between them, out of four looks instead of sixteen)
  C.shadowmap_pars_fragment += `
  #if defined( USE_SHADOWMAP ) && defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform highp sampler2DShadow uSunMap0;
    #if NUM_DIR_LIGHT_SHADOWS > 1
      uniform highp sampler2DShadow uSunMap1;
    #endif
    float sunOn(highp sampler2DShadow map, float size, vec3 c) {
      vec2 p = c.xy * size + 0.5, k = floor(p), f = p - k, a = 2.0 - f, b = 1.0 + f, u = (k - 1.5 + 1.0 / a) / size, v = (k + 0.5 + f / b) / size;
      return (textureLod(map, vec3(u, c.z), 0.0) * a.x * a.y + textureLod(map, vec3(v.x, u.y, c.z), 0.0) * b.x * a.y + textureLod(map, vec3(u.x, v.y, c.z), 0.0) * a.x * b.y + textureLod(map, vec3(v, c.z), 0.0) * b.x * b.y) / 9.0;
    }
  #endif`;
  const map = (n) => `sunOn( uSunMap${n}, directionalLightShadows[ ${n} ].shadowMapSize.x, vec3( sc.xy, sc.z + directionalLightShadows[ ${n} ].shadowBias ) )`;
  C.lights_fragment_begin = src.replace(was, `
    #if defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF )
      #if UNROLLED_LOOP_INDEX == 0
      if (receiveShadow) {
        vec3 sc = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w; float out1 = max(abs(sc.x - 0.5), abs(sc.y - 0.5)), edge = smoothstep(0.42, 0.49, out1), on = 1.0;
        if (edge < 1.0) on = ${map(0)};
        #if NUM_DIR_LIGHT_SHADOWS > 1
        if (edge > 0.0) { sc = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w; on = mix(on, max(abs(sc.x - 0.5), abs(sc.y - 0.5)) < 0.499 ? ${map(1)} : 1.0, edge); }
        #else
        on = mix(on, 1.0, edge);
        #endif
        directLight.color *= on;
      }
      #endif
    #else
    ${was}
    #endif`);
  const at = C.lights_fragment_begin.indexOf('directionalLight = directionalLights[ i ];'), call = /RE_Direct\( directLight,[^;]*;/;
  if (at > 0) C.lights_fragment_begin = C.lights_fragment_begin.slice(0, at) + C.lights_fragment_begin.slice(at).replace(call, (all) => `
    #if defined( USE_FOG ) && UNROLLED_LOOP_INDEX == 0
      directLight.color *= cloudShade((vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition);
      #ifdef LEAFY
        { float through = max(0.0, dot(-geometryViewDir, directLight.direction)); reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.05, 1.1, 0.6) * (LEAFY) * 0.32 * (0.25 + through * through * through); }
      #endif
    #endif
    #if ! ( defined( USE_FOG ) && defined( SHADOWMAP_TYPE_PCF ) && UNROLLED_LOOP_INDEX == 1 )
    ${all}
    #endif`);
  if (!C.lights_fragment_begin.includes('cloudShade')) console.warn('the clouds throw no shadows: three.js has changed its lights');
}
// Firelight: one lamp that stands wherever, on the whole, the fires about this place stand.
C.lights_fragment_begin += `
  #if defined( USE_FOG ) && defined( RE_Direct )
    if (uLampAt.w > 0.0) {
      vec3 lampOn = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition; vec4 lit = texture2D(uLamps, (lampOn.xz - uLampAt.xy) * uLampAt.z + 0.5);
      if (lit.r > 0.003) {
        vec3 to = vec3(lit.b / lit.r * 8.0, lit.g / lit.r - lampOn.y, lit.a / lit.r * 8.0); float up = max(0.0, abs(to.y) - 1.6) / 4.5;
        IncidentLight lamp; lamp.visible = true; lamp.color = vec3(1.0, 0.47, 0.17) * lit.r * uLampAt.w / (1.0 + up * up);
        lamp.direction = normalize((viewMatrix * vec4(normalize(to + vec3(0.0, 0.35, 0.0)), 0.0)).xyz);
        RE_Direct( lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        reflectedLight.indirectDiffuse += lamp.color * diffuseColor.rgb * 0.07; // (and what the ground and his neighbours throw back)
      }
    }
  #endif`;
for (const lib of Object.values(THREE.ShaderLib)) if (lib.fragmentShader?.includes('<fog_pars_fragment>')) { lib.uniforms.uMip = MIP; lib.uniforms.uAtmo = ATMO; lib.uniforms.uLamps = LAMPS; lib.uniforms.uLampAt = LAMPAT; lib.uniforms.uSunMap0 = SUNMAPS[0]; lib.uniforms.uSunMap1 = SUNMAPS[1]; }
// how much of the light on this point is the sun's: shade from what is around it takes from the rest, contact shadows from this
for (const k of ['physical', 'standard']) THREE.ShaderLib[k].fragmentShader = THREE.ShaderLib[k].fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
  { const vec3 W = vec3(0.21, 0.72, 0.07); auxOut.z = clamp(dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, W) / max(1e-4, dot(outgoingLight, W)), 0.0, 1.0); }`);

/**
 * Has an instanced mesh tell how each of its pieces moves, so that thin things in flight are not taken for flicker and wiped
 * out: call mesh.moved(i, dx, dy, dz) with how far piece i has come since the last frame.
 */
export function tracked(mesh) {
  const move = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 3), 3).setUsage(THREE.DynamicDrawUsage), mat = mesh.material, own = mat.onBeforeCompile;
  mesh.geometry.setAttribute('iMove', move);
  mesh.moved = (i, x = 0, y = 0, z = 0) => { const a = move.array; a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z; move.needsUpdate = true; };
  mat.onBeforeCompile = (sh, r) => {
    own.call(mat, sh, r); sh.uniforms.uNowVP = MOTION.now; sh.uniforms.uWasVP = MOTION.was; sh.uniforms.uMoving = MOTION.on;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iMove; uniform mat4 uNowVP, uWasVP; varying vec3 vNowAt, vWasAt; varying float vFlies;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 at = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vNowAt = (uNowVP * at).xyw; vWasAt = (uWasVP * vec4(at.xyz - iMove, 1.0)).xyw; vFlies = dot(iMove, iMove) > 0.0 ? 2.0 : 1.0; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNowAt, vWasAt; varying float vFlies; uniform float uMoving;')
      .replace('#include <fog_fragment>', 'auxOut.xy = (vNowAt.xy / vNowAt.z - vWasAt.xy / vWasAt.z) * 0.5 * uMoving; auxOut.w = vFlies;\n#include <fog_fragment>');
  };
  mat.customProgramCacheKey = () => 'tracked ' + own.toString();
  return mesh;
}
