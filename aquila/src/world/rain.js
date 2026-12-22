// Rain: a box of falling streaks that travels with the eye. Each drop keeps its place in the world and wraps round the box.
import * as THREE from 'three';
const BOX = [26, 14, 26];
export function makeRain(time, n = 5200) {
  const at = new Float32Array(n * 6), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); at.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3)); geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: time, eye: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(...BOX) } },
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
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.74, 0.78, 0.82, vA * 0.34); }',
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 20;
  mesh.follow = (camera) => mat.uniforms.eye.value.copy(camera.position);
  return mesh;
}
