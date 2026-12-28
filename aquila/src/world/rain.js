// Rain: a box of falling streaks that travels with the eye. Each drop keeps its place in the world and wraps round the box.
import * as THREE from 'three';
// (with the full pipeline these are drawn over the finished picture, and look up for themselves what stands in front of them)
export const FRONT = { tDepth: { value: null }, uFar: { value: 0 }, uPart: { value: 1 } }; // uPart: how much smaller than the screen the scene was drawn (see render/post.js)
const HIDDEN = 'uniform highp sampler2D tDepth; uniform float uFar, uPart; float seen() { return uFar > 0.5 && texelFetch(tDepth, ivec2(gl_FragCoord.xy * uPart), 0).r < gl_FragCoord.z ? 0.0 : 1.0; }\n';
const BOX = [26, 14, 26];
export function makeRain(time, n = 5200) {
  const at = new Float32Array(n * 6), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); at.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3)); geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FRONT, uTime: time, eye: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...BOX) } },
    vertexShader: `uniform float uTime; uniform vec3 eye, box; attribute float end; varying float vA;
      void main(){
        float speed = 10.5 + fract(position.x * 91.7) * 3.0;
        vec3 fall = vec3(1.7, -speed, 0.9);
        vec3 p = position * box + fall * uTime;
        p = mod(p - eye + box * 0.5, box) - box * 0.5 + eye; // the box follows the eye, the drops do not
        p -= fall * end * 0.03;
        float d = distance(p.xz, eye.xz);
        vA = (1.0 - end * 0.7) * smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(9.0, 13.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: HIDDEN + 'varying float vA; void main(){ gl_FragColor = vec4(0.74, 0.78, 0.82, vA * 0.34 * seen()); }',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 20;
  mesh.follow = (camera) => mat.uniforms.eye.value.copy(camera.position);
  return mesh;
}
/** Falling snow: the same travelling box, filled with flakes that come down slowly and wander on the way. */
export function makeSnow(time, n = 9000) {
  const at = new Float32Array(n * 3); for (let i = 0; i < at.length; i++) at[i] = Math.random();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FRONT, uTime: time, eye: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(30, 14, 30) }, px: { value: 720 } },
    vertexShader: `uniform float uTime, px; uniform vec3 eye, box; varying float vA;
      void main(){
        float own = fract(position.x * 91.7 + position.z * 37.3);
        vec3 p = position * box + vec3(0.9, -1.25 - own * 0.7, 0.5) * uTime;
        p.xz += vec2(sin(uTime * (0.7 + own) + own * 40.0), cos(uTime * (0.9 - own * 0.4) + own * 70.0)) * 0.35;
        p = mod(p - eye + box * 0.5, box) - box * 0.5 + eye;
        float d = distance(p, eye);
        vA = smoothstep(0.8, 2.4, d) * (1.0 - smoothstep(10.0, 15.0, d));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = max(1.2, (0.02 + own * 0.026) * px * projectionMatrix[1][1] / gl_Position.w);
      }`,
    fragmentShader: HIDDEN + 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(0.9, 0.93, 0.97, vA * 0.95 * smoothstep(1.0, 0.35, r) * seen()); }',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 20;
  const size = new THREE.Vector2();
  mesh.onBeforeRender = (renderer) => { mat.uniforms.px.value = renderer.getDrawingBufferSize(size).y * 0.5; };
  mesh.follow = (camera) => mat.uniforms.eye.value.copy(camera.position);
  return mesh;
}
