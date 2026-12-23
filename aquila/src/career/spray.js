// The fountain's jet, and the steam over a hot bath: points that rise and fall in the shader.
import * as THREE from 'three';
import { AUX } from '../render/chunks.js';
function points(n, at, vertex, fragment, add) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos.set(at, i * 3); seed.set([(i * 0.618034) % 1, (i * 0.754877) % 1, (i * 0.569840) % 1], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: 0 }, scale: { value: 800 }, lit: { value: 1 } }, vertexShader: `attribute vec3 seed; uniform float t, scale; varying float vA; void main() { vec3 p = position; float size; ${vertex} vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(500.0, size * scale / -mv.z); }`, fragmentShader: `${AUX} uniform float lit; varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; ${fragment} outAux = vec4(0.0); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; return { o, tick(dt, t, camera, height) { m.uniforms.t.value = t; m.uniforms.scale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360)); }, lit(k) { m.uniforms.lit.value = k; } };
}
/** Water thrown up from `at` and falling back about it. */
export const jet = (at) => points(420, at, 'float k = fract(t * 0.95 + seed.x), a = seed.y * 6.2832, r = 0.06 + seed.z * 0.4, v = 3.3 - seed.z * 0.9; float s = k * 0.78; p.y += v * s - 4.9 * s * s; p.x += cos(a) * r * k; p.z += sin(a) * r * k; if (p.y < position.y - 0.12) p.y = -9.0; size = 0.014 + 0.012 * seed.y; vA = 0.75 - 0.4 * k;', 'gl_FragColor = vec4(vec3(0.72, 0.82, 0.88) * lit, vA * (1.0 - d));');
/** Steam over a pool about four metres square. */
export const steam = (at) => points(46, at, 'float k = fract(t * 0.07 + seed.x); p.x += (seed.y - 0.5) * 3.8 + sin(t * 0.3 + seed.z * 9.0) * 0.25 * k; p.z += (seed.z - 0.5) * 4.2; p.y += k * 1.9; size = 0.7 + k * 1.5; vA = 0.085 * sin(k * 3.1416);', 'gl_FragColor = vec4(vec3(0.8, 0.8, 0.78) * lit, vA * (1.0 - d) * (1.0 - d));');
