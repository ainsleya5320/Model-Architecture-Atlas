// A stream across the field: a strip of water that follows its bends, clear at the edges and brown in the middle, with
// ripples that run with it and white water where it breaks over the fords.
import * as THREE from 'three';
import { F, fordAt, streamAt } from './shape.js';

const LONG = 300, WIDE = 14, HALF = 440;
export function makeWater(wind, noise, heightAt) {
  const geo = new THREE.BufferGeometry(), n = (LONG + 1) * (WIDE + 1), pos = new Float32Array(n * 3), info = new Float32Array(n * 3), idx = [];
  for (let i = 0; i < LONG; i++) for (let j = 0; j < WIDE; j++) { const a = i * (WIDE + 1) + j, b = a + WIDE + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('info', new THREE.BufferAttribute(info, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.62 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind; sh.uniforms.tNoise = noise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 info; varying vec3 vInfo; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info; vAt = position.xz;');
    // info: how deep, how much of a ford, and how far across (-1 to 1)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInfo; varying vec2 vAt; uniform sampler2D tNoise; uniform float uWind; float foam;')
      .replace('#include <color_fragment>', `
        float run = uWind * (0.55 + 0.8 * vInfo.y), deep = max(0.0, vInfo.x);
        float n1 = texture2D(tNoise, vec2(vAt.x * 0.05 - run * 0.05, vAt.y * 0.13)).r, n2 = texture2D(tNoise, vec2(vAt.x * 0.16 - run * 0.16, vAt.y * 0.31 + 0.3)).g;
        float n3 = texture2D(tNoise, vec2(vAt.x * 0.34 - run * 0.4, vAt.y * 0.95 + 0.6)).b, n4 = texture2D(tNoise, vec2(vAt.x * 0.9 - run * 0.9, vAt.y * 1.7)).r; // broken up small: threads and flecks, not sheets
        foam = smoothstep(0.5, 0.66, n1 * 0.2 + n2 * 0.3 + n3 * 0.3 + n4 * 0.2 + vInfo.y * 0.07 - 0.04) * smoothstep(0.36, 0.62, n4 * 0.6 + n3 * 0.4) * (0.06 + 0.62 * vInfo.y) * smoothstep(0.02, 0.12, deep);
        foam = max(foam, smoothstep(0.09, 0.03, deep) * smoothstep(0.0, 0.02, deep) * 0.35 * smoothstep(0.4, 0.6, n2)); // a line of it along the edge
        diffuseColor.rgb = mix(mix(vec3(0.07, 0.066, 0.034), vec3(0.028, 0.034, 0.02), smoothstep(0.1, 0.75, deep)), vec3(0.5, 0.53, 0.5), foam);
        diffuseColor.a = max(smoothstep(0.0, 0.05, deep) * mix(0.42, 0.93, smoothstep(0.05, 0.6, deep)), foam * 0.9);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.8, foam);')
      .replace('#include <normal_fragment_maps>', `
        vec2 q = vAt, rip = vec2(0.0);
        rip += texture2D(tNoise, vec2(q.x * 0.21 - run * 0.2, q.y * 0.3)).rg - 0.5;
        rip += (texture2D(tNoise, vec2(q.x * 0.53 - run * 0.42, q.y * 0.71 + 0.4)).gb - 0.5) * 0.7;
        rip *= 0.17 + 0.3 * vInfo.y; rip *= 1.0 - 0.7 * smoothstep(25.0, 110.0, length(vViewPosition));
        normal = normalize((viewMatrix * vec4(rip.x, 1.0, rip.y, 0.0)).xyz);`)
      .replace('#include <fog_fragment>', 'auxOut = vec4(0.0);\n#include <fog_fragment>');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.visible = false;
  mesh.rebuild = () => {
    if (!(mesh.visible = !!F.stream)) return;
    const S = F.stream, w = S.half + 3;
    for (let i = 0; i <= LONG; i++) {
      const t = i / LONG * 2 - 1, x = Math.sign(t) * Math.abs(t) ** 1.6 * HALF, c = streamAt(x), f = fordAt(x);
      for (let j = 0; j <= WIDE; j++) { const k = i * (WIDE + 1) + j, a = j / WIDE * 2 - 1, z = c + a * w; pos[k * 3] = x; pos[k * 3 + 1] = S.level; pos[k * 3 + 2] = z; info[k * 3] = S.level - heightAt(x, z); info[k * 3 + 1] = f; info[k * 3 + 2] = a; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.info.needsUpdate = true; geo.computeBoundingSphere();
  };
  return mesh;
}
