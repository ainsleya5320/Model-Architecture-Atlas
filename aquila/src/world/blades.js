// The grass at one's feet: blades with a shape of their own, about the camera only. Farther off, where a blade is less than a dot on the
// screen, the cards of world.js take over. There is one patch of it, which goes along with the camera: a clump that falls out of it behind comes
// back in ahead, always at a place where a clump would have stood (so nothing is seen to move), and finds its height and its growth in a map of the field.
import * as THREE from 'three';
import { SHADE, SHADED } from './shade.js';
import { SNOW } from './bounce.js';

const SPAN = 330, N = 440; // the map of the field: metres from edge to edge, and dots

/** One clump: blades standing about a middle, each bent its own way. rows: how many joints a blade has. */
function clump(blades, rows, spread, seed) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const at = [], root = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * spread, turn = rnd() * 6.283, lean = 0.25 + rnd() * 0.75, tall = 0.55 + rnd() * 0.45, first = at.length / 3;
    for (let k = 0; k <= rows; k++) for (const side of k === rows ? [0] : [-1, 1]) { at.push(side, k / rows, tall); root.push(Math.cos(a) * r, Math.sin(a) * r, turn, lean); }
    for (let k = 0; k < rows; k++) { const o = first + k * 2; if (k === rows - 1) idx.push(o, o + 1, o + 2); else idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 4)); g.setIndex(idx);
  return g;
}

/** wind, noise, marks: the field's shared values (see world.js). */
export function makeBlades({ wind, noise, marks, drift, heightAt, coverAt, F, tile }) {
  const map = new THREE.DataTexture(new Float32Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.FloatType), tint = { value: new THREE.Vector3(1, 1, 1) };
  map.minFilter = map.magFilter = THREE.NearestFilter;
  const layer = ({ span, perMetre, blades, rows, spread, thick, tall, seed, lead, above = false }) => {
    const mid = { value: new THREE.Vector2() };
    const g = clump(blades, rows, spread, seed), side = Math.round(Math.sqrt(perMetre) * span), n = side * side, at = new Float32Array(n * 3);
    let s = seed; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) { at[i * 3] = ((i % side) + rnd()) / side; at[i * 3 + 1] = (Math.floor(i / side) + rnd()) / side; at[i * 3 + 2] = rnd(); }
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 3)); g.instanceCount = n;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.55, side: THREE.DoubleSide }); mat.defines = { ...mat.defines, LEAFY: '1.0' };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uWind: wind, uSnow: SNOW, tNoise: noise, tMarks: { value: marks.texture }, tField: { value: map }, uMid: mid, uTint: tint }, SHADE);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aRoot; attribute vec3 iAt; uniform float uWind, uSnow; uniform sampler2D tNoise, tMarks, tField; uniform vec2 uMid; uniform vec3 uTint; varying vec3 vTone; varying float vUp;
        ${drift}
        ${SHADED}
        vec4 fieldAt(vec2 p) { vec2 q = clamp((p / ${SPAN.toFixed(1)} + 0.5) * ${N.toFixed(1)} - 0.5, 0.0, ${(N - 1.001).toFixed(3)}); ivec2 i = ivec2(q); vec2 f = fract(q);
          return mix(mix(texelFetch(tField, i, 0), texelFetch(tField, i + ivec2(1, 0), 0), f.x), mix(texelFetch(tField, i + ivec2(0, 1), 0), texelFetch(tField, i + ivec2(1, 1), 0), f.x), f.y); }`)
        .replace('#include <beginnormal_vertex>', `
          vec2 clumpAt = uMid + (fract(iAt.xy - uMid / ${span.toFixed(1)}) - 0.5) * ${span.toFixed(1)};
          float spin = iAt.z * 6.2831853, cs = cos(spin), sn = sin(spin), t = position.y;
          vec2 at = clumpAt + mat2(cs, sn, -sn, cs) * aRoot.xy; vec4 here = fieldAt(at);
          float off = distance(clumpAt, uMid) / ${(span / 2).toFixed(1)}, far = distance(at, cameraPosition.xz);
          vec2 mk = texture2D(tMarks, at / ${marks.span.toFixed(1)} + 0.5).rg; float trod = max(smoothstep(0.05, 0.5, mk.r), smoothstep(0.1, 0.6, mk.g) * 0.7);
          float big = texture2D(tNoise, at * 0.031).g, fine = texture2D(tNoise, at * 0.17 + 0.3).r;
          float grow = here.y * (1.0 - smoothstep(0.62 + 0.3 * fract(iAt.z * 7.13), 0.72 + 0.28 * fract(iAt.z * 7.13), off)) * smoothstep(0.35, 0.9, far + 0.1);
          grow *= step(fract(iAt.z * 13.7), here.y * 1.35);
          if (uSnow > 0.0) { vec2 su = at / ${tile.toFixed(1)}; grow *= 1.0 - smoothstep(0.1, 0.6, drifted(uSnow, texture2D(tNoise, su * 0.021).r, texture2D(tNoise, su * 0.13 + 0.37).g, texture2D(tNoise, su * 0.7 + 0.4).g)); }
          float H = ${tall.toFixed(3)} * position.z * grow * mix(0.45, 1.5, smoothstep(0.32, 0.72, big * 0.6 + fine * 0.4)) * (1.0 - 0.8 * trod);
          // it leans its own way, and all of it with the gusts that run over the field
          float dir = aRoot.z + spin, gust = uWind * 1.9 - at.x * 0.35 - at.y * 0.26, sway = (sin(gust) + 0.5 * sin(gust * 2.3 + at.x * 1.7) + 0.6) * 0.16 + sin(uWind * 5.1 + aRoot.z * 9.0 + at.x) * 0.035;
          vec2 own = vec2(cos(dir), sin(dir)), bend = own * aRoot.w * (0.55 + 1.3 * trod) + vec2(0.8, 0.6) * sway;
          ${above ? 'float up = cameraPosition.y - here.x; bend = own * (0.7 + 0.9 * aRoot.w) + vec2(0.8, 0.6) * (0.35 + sway); H *= smoothstep(9.0, 15.0, up) * (1.0 - smoothstep(38.0, 62.0, up));' : ''}
          vec2 eye = normalize(cameraPosition.xz - at + 1e-4), across = normalize(mix(vec2(-own.y, own.x), vec2(-eye.y, eye.x) * (dot(vec2(-own.y, own.x), vec2(-eye.y, eye.x)) < 0.0 ? -1.0 : 1.0), 0.6));
          // a stalk here and there carries a flower or a head of seed
          float kind = fract(iAt.z * 31.7 + aRoot.x * 5.0), head = step(0.965, kind) * step(0.5, big) * step(uSnow, 0.01) * (1.0 - trod);
          float wide = max(${thick.toFixed(5)}, far * 0.00105) * (1.0 - t * t * 0.86) * step(0.001, grow); if (head > 0.0) { H *= 1.35; wide = max(${thick.toFixed(5)} * 0.5, far * 0.0009) * (1.0 + step(0.6, t) * 2.2); }
          vec3 stand = vec3(at.x, here.x - 0.012, at.y) + vec3(bend.x * t * t * H, H * t * (1.0 - 0.16 * dot(bend, bend) * t), bend.y * t * t * H) + vec3(across.x, 0.0, across.y) * position.x * wide;
          vec3 objectNormal = normalize(vec3(bend.x * 0.35, 1.0, bend.y * 0.35) + vec3(across.x, 0.0, across.y) * position.x * 0.35);
          vUp = t; float dry = clamp(here.z * 1.1 + (kind - 0.5) * 0.5 + uSnow * 0.8, 0.0, 1.0);
          vTone = mix(mix(vec3(0.115, 0.185, 0.035), vec3(0.17, 0.225, 0.055), kind), vec3(0.36, 0.29, 0.13), dry) * uTint * (0.72 + 0.5 * fract(kind * 17.0));
          vTone = mix(vTone, dot(vTone, vec3(0.3, 0.55, 0.15)) * vec3(1.3, 1.02, 0.66), uSnow);
          vTone *= mix(vec3(1.0), vec3(0.86, 0.8, 0.78), smoothstep(16.0, 44.0, far));
          vTone *= 1.0 - shaded(at) * (1.0 - 0.45 * t);
          if (head > 0.0 && t > 0.7) vTone = kind > 0.99 ? vec3(0.55, 0.05, 0.03) : kind > 0.98 ? vec3(0.75, 0.6, 0.08) : vec3(0.62, 0.6, 0.52);`)
        .replace('#include <begin_vertex>', 'vec3 transformed = stand;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying float vUp;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTone * mix(0.3, 1.18, smoothstep(0.0, 0.75, vUp));')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // (lit alike from either side)
        .replace('#include <fog_fragment>', 'auxOut.z = -auxOut.z;\n#include <fog_fragment>');
    };
    mat.customProgramCacheKey = () => `blades${span}`;
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData = { mid: mid.value, lead }; return mesh;
  };
  const group = new THREE.Group(), near = layer({ span: 20, perMetre: 10, blades: 9, rows: 3, spread: 0.2, thick: 0.0036, tall: 0.34, seed: 1234, lead: 6.5 }), wide = layer({ span: 58, perMetre: 4.2, blades: 7, rows: 2, spread: 0.3, thick: 0.0048, tall: 0.36, seed: 777, lead: 19 });
  // and for the commander's view a third, broad and thin: blades laid over every way, as one sees them from above
  const high = layer({ span: 150, perMetre: 1.15, blades: 9, rows: 2, spread: 0.62, thick: 0.009, tall: 0.62, seed: 4242, lead: 30, above: true });
  group.add(near, wide, high); const ahead = new THREE.Vector3();
  group.rebuild = () => {
    const d = map.image.data; tint.value.fromArray(F.tint);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * SPAN, z = ((j + 0.5) / N - 0.5) * SPAN, o = (j * N + i) * 4, c = coverAt(x, z), out = Math.max(0, Math.min(1, (Math.hypot(x, z) - 122) / 38)); // (it thins out towards the edge of the map, and has no edge of its own)
      d[o] = heightAt(x, z); d[o + 1] = c.wet > 0 ? 0 : Math.max(0, 1 - c.dirt * 1.15) * (1 - out * out * (3 - 2 * out)); d[o + 2] = c.dry; d[o + 3] = 0;
    }
    map.needsUpdate = true;
  };
  /** Moves the patch to where it is wanted: about the camera, and more before it than behind. */
  group.follow = (camera) => {
    camera.getWorldDirection(ahead); const k = Math.hypot(ahead.x, ahead.z) || 1, up = camera.position.y - heightAt(camera.position.x, camera.position.z);
    near.visible = up < 5; wide.visible = up < 16; high.visible = up > 9 && up < 62;
    for (const { userData: u } of group.children) u.mid.set(camera.position.x + ahead.x / k * u.lead, camera.position.z + ahead.z / k * u.lead);
  };
  return group;
}
