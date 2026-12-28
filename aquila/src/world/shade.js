// The daylight that men and horses keep off the ground they stand on: a soft dark patch about the feet of each, whatever the weather.
// Without it, under a grey sky or by night, they look as if they hovered. A small map of the ground before the camera, drawn afresh each frame.
import * as THREE from 'three';

const N = 160, SPAN = 56, STEP = SPAN / N, data = new Uint8Array(N * N), sum = new Float32Array(N * N);
const texture = new THREE.DataTexture(data, N, N, THREE.RedFormat);
texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.unpackAlignment = 1; texture.needsUpdate = true;
export const SHADE = { tShade: { value: texture }, uShade: { value: new THREE.Vector4(0, 0, 1 / SPAN, 0) } }; // uShade: the middle of the map, one over its span, and how dark it may grow
export const SHADED = `uniform sampler2D tShade; uniform vec4 uShade;
float shaded(vec2 at) { vec2 u = (at - uShade.xy) * uShade.z; float e = max(abs(u.x), abs(u.y)); return e > 0.5 ? 0.0 : texture2D(tShade, u + 0.5).r * uShade.w * (1.0 - smoothstep(0.4, 0.5, e)); }`;

const way = new THREE.Vector3();
let x0 = 0, z0 = 0;
function patch(x, z, r, dark) {
  const u = (x - x0) / STEP - 0.5, v = (z - z0) / STEP - 0.5, R = r / STEP; if (u < -R || v < -R || u > N + R || v > N + R) return;
  for (let j = Math.max(0, Math.ceil(v - R)); j <= Math.min(N - 1, v + R); j++) for (let i = Math.max(0, Math.ceil(u - R)); i <= Math.min(N - 1, u + R); i++) {
    const k = 1 - ((i - u) ** 2 + (j - v) ** 2) / (R * R); if (k > 0) { const o = j * N + i; sum[o] += (1 - sum[o]) * dark * k * Math.sqrt(k); }
  }
}
/** Draws them all about where the camera looks. low: whether one of them stands on the ground, and not on a wall. */
export function shadeGround(agents, horses, camera, low) {
  camera.getWorldDirection(way); const flat = Math.hypot(way.x, way.z) || 1, on = Math.min(SPAN * 0.36, 6 + 24 * flat);
  const cx = Math.round((camera.position.x + (way.x / flat) * on) / STEP) * STEP, cz = Math.round((camera.position.z + (way.z / flat) * on) / STEP) * STEP; x0 = cx - SPAN / 2; z0 = cz - SPAN / 2; sum.fill(0);
  const horse = (a) => { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); for (const d of a.dead ? [0] : [-0.62, 0, 0.62]) patch(a.x + s * d, a.z + c * d, 1.15, 0.5); };
  for (const a of agents) { if (a.gone || Math.abs(a.x - cx) > 30 || Math.abs(a.z - cz) > 30 || !low(a)) continue; if (a.beast) { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); for (const d of [-1.2, -0.2, 0.9]) patch(a.x + s * d, a.z + c * d, a.dead ? 2.1 : 1.8, 0.62); } else if (a.mounted && !a.dead) horse(a); else patch(a.x, a.z, a.dead ? 1.1 : 1.0, a.dead ? 0.6 : 0.8); }
  for (const h of horses) if (h) horse(h); // (the rider of the first is drawn already, but two patches in one place are only a little darker than one)
  for (let i = 0; i < sum.length; i++) data[i] = sum[i] * 255;
  texture.needsUpdate = true; SHADE.uShade.value.set(cx, cz, 1 / SPAN, 0.68);
}
