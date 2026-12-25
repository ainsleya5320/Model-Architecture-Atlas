// Fire and smoke: two pools of camera-facing pieces, flames drawn as ragged tongues that glow, and soft puffs of smoke that do not.
import * as THREE from 'three';
import { AUX } from '../render/chunks.js';

/** A soft, slightly ragged puff. */
function puff() {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  for (const [x, y, r, a] of [[32, 34, 26, 0.55], [25, 28, 16, 0.4], [40, 27, 15, 0.4], [33, 20, 13, 0.35], [24, 41, 14, 0.35], [41, 42, 14, 0.35]]) {
    const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,255,255,${a})`); k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k; g.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(c);
}

class Pool {
  constructor(n, map, blending, order, wind, { tone = null, fall = 0 } = {}) {
    this.n = n; this.fall = fall; this.wind = wind; this.at = 0;
    this.p = Array.from({ length: n }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, a: 0, spin: 0 }));
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.dat = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    geo.setAttribute('position', this.pos); geo.setAttribute('dat', this.dat); geo.setDrawRange(0, 0);
    const flame = blending === THREE.AdditiveBlending;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 800 }, tone: { value: tone || new THREE.Color() } }, transparent: true, depthWrite: false,
      // flames cover part of what is behind them as well as adding light, or they would turn green over grass
      ...(flame ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending }),
      vertexShader: 'attribute vec4 dat; varying vec3 vDat; uniform float scale; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vDat = dat.yzw; gl_Position = projectionMatrix * mv; gl_PointSize = dat.x * scale / max(0.3, -mv.z); }',
      fragmentShader: `${AUX}#include <display_pars_fragment>
      uniform sampler2D map; uniform vec3 tone; varying vec3 vDat;
      ${flame ? `float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }` : ''}
      void main() {
        vec2 c = gl_PointCoord - 0.5; float s = sin(vDat.z), k = cos(vDat.z); float a = texture2D(map, vec2(c.x * k - c.y * s, c.x * s + c.y * k) + 0.5).a * vDat.x; float t = vDat.y;
        ${flame ? `// a tongue: broad near its foot, drawn out to a point, torn at the edges, hottest low down in the middle of it
        float v = 0.5 - c.y, k0 = vDat.z * 9.0, n = 0.65 * n2(vec2(c.x * 6.0 + k0, v * 5.0 - t * 5.0 + k0)) + 0.35 * n2(vec2(c.x * 15.0 - k0, v * 11.0 - t * 9.0));
        float wide = 0.4 * pow(max(v, 0.0), 0.4) * pow(max(1.0 - v, 0.0), 0.75) * 1.5, off = abs(c.x + (n - 0.5) * 0.5 * v) / max(wide, 0.02);
        a = smoothstep(1.0, 0.25, off) * smoothstep(0.0, 0.16, v) * smoothstep(0.25, 0.62, n + 0.45 * (1.0 - v)) * vDat.x;
        float heat = clamp((1.0 - off) * (1.15 - 0.9 * v) * (1.0 - 0.6 * t) * (0.6 + 0.8 * n), 0.0, 1.0);
        vec3 col = mix(vec3(0.75, 0.09, 0.012), vec3(1.0, 0.34, 0.05), smoothstep(0.02, 0.35, heat)); col = mix(col, vec3(1.0, 0.72, 0.3), smoothstep(0.35, 0.8, heat)) * 1.7;` : tone ? 'vec3 col = tone;' : 'vec3 col = mix(vec3(0.05, 0.045, 0.04), vec3(0.24, 0.235, 0.23), t);'}
        gl_FragColor = vec4(col, a);
        #include <display_fragment>
        outAux = vec4(0.0);
        ${flame ? 'gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.6);' : ''}
      }`,
    });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = order;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, a) {
    const p = this.p[this.at]; this.at = (this.at + 1) % this.n;
    p.life = life; p.age = 0; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s0 = s0; p.s1 = s1; p.a = a; p.spin = Math.random() * 6.28;
  }
  tick(dt, scale) {
    let k = 0;
    for (const p of this.p) {
      if (p.age >= p.life) continue;
      p.age += dt; const t = Math.min(1, p.age / p.life);
      p.x += (p.vx + this.wind * t) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy = p.vy * (1 - 0.3 * dt) - this.fall * dt;
      this.pos.setXYZ(k, p.x, p.y, p.z); this.dat.setXYZW(k, p.s0 + (p.s1 - p.s0) * t, p.a * Math.min(1, t * 7) * (1 - t) ** 0.8, t, p.spin + t * 0.8); k++;
    }
    this.points.geometry.setDrawRange(0, k); this.pos.needsUpdate = this.dat.needsUpdate = true; this.points.visible = k > 0;
    this.mat.uniforms.scale.value = scale;
  }
  clear() { for (const p of this.p) p.age = p.life; }
}

const R = (k) => (Math.random() - 0.5) * 2 * k;

export class Fire {
  constructor() {
    const map = puff();
    this.smoke = new Pool(700, map, THREE.NormalBlending, 5, 1.6); this.flame = new Pool(1300, map, THREE.AdditiveBlending, 6, 0.5);
    this.group = new THREE.Group(); this.group.add(this.smoke.points, this.flame.points);
    this.due = new Map();
  }
  clear() { this.flame.clear(); this.smoke.clear(); this.due.clear(); }
  /** How many of something that comes `rate` times a second are due from this source by now. */
  count(key, rate, dt) { const v = (this.due.get(key) || 0) + rate * dt, n = Math.floor(v); this.due.set(key, v - n); return n; }
  /** A burning thing in flight. */
  trail(m) {
    const s = m.pot ? 1 : 0.55;
    this.flame.add(m.x, m.y, m.z, R(0.2), 0.5, R(0.2), 0.18, 0.7 * s, 0.35 * s, 0.95);
    if (Math.random() < 0.25) this.smoke.add(m.x, m.y, m.z, R(0.2), 0.6, R(0.2), 0.9, 0.2 * s, 0.8 * s, 0.25);
  }
  /** A fire pot bursting. */
  burst(x, y, z) {
    for (let i = 0; i < 26; i++) this.flame.add(x + R(0.5), y + Math.random() * 0.4, z + R(0.5), R(1.6), 1 + Math.random() * 2.4, R(1.6), 0.4 + Math.random() * 0.6, 1.3, 0.5, 0.85);
    for (let i = 0; i < 7; i++) this.smoke.add(x + R(0.6), y + 0.5, z + R(0.6), R(0.5), 1.3 + Math.random(), R(0.5), 2 + Math.random() * 1.6, 0.7, 2.8, 0.35);
  }
  /** An engine: licked by flames as its heat rises, then well alight, then a smouldering heap. (x, y, z) is the middle of its base. */
  engine(E, i, x, y, z, height, dt) {
    let k = E.burnt ? Math.max(0.12, 0.9 - (E.burn - 14) * 0.05) : E.burning ? 0.35 + 0.65 * Math.min(1, E.burn / 3) : 0;
    if (!E.burning && E.heat > 0.05) this.singe(E, i, x, y, z, height, dt);
    if (!k) return;
    const h = E.burnt ? height * 0.4 : height, big = E.burning ? 1 : 0.6;
    const spot = () => [x + R(E.hw), y + (E.burning ? Math.random() ** 1.3 : 0.6 + 0.4 * Math.random()) * h, z + R(E.hl)];
    for (let n = this.count('f' + i, 330 * k * (E.kind === 'tower' ? 1.25 : 1), dt); n > 0; n--) { const [a, b, c] = spot(); this.flame.add(a, b, c, R(0.35), 1.6 + Math.random() * 2.4, R(0.35), 0.5 + Math.random() * 0.6, (1.6 + Math.random() * 1.5) * big, 0.7 * big, 0.7); }
    for (let n = this.count('e' + i, 20 * k, dt); n > 0; n--) { const [a, b, c] = spot(); this.flame.add(a, b + 0.4, c, R(1.1), 2.6 + Math.random() * 2.6, R(1.1), 0.9 + Math.random() * 0.9, 0.1, 0.05, 1); } // sparks
    for (let n = this.count('s' + i, 26 * Math.max(k, E.burnt ? 0.5 : 0), dt); n > 0; n--) { const [a, , c] = spot(); this.smoke.add(a, y + h * (0.7 + Math.random() * 0.4), c, R(0.4), 1.8 + Math.random() * 1.3, R(0.4), 5 + Math.random() * 3, 1.3 * big, 6, 0.42); }
  }
  /** Not yet alight: here and there a patch has caught and is being beaten out, more of them and bigger the nearer it is to being lost. */
  singe(E, i, x, y, z, height, dt) {
    const n = Math.ceil(E.heat * 5);
    for (let k = 0; k < n; k++) {
      const size = Math.min(1, E.heat * 5 - k), a = x + Math.sin(k * 2.4 + 1) * E.hw * 0.75, c = z + Math.cos(k * 1.9 + 0.6) * E.hl * 0.8, b = E.kind === 'ram' ? y + 2.86 - 0.56 * Math.abs(a - x) : y + height * (0.72 + 0.2 * Math.sin(k * 3.1)); // (on the slope of a ram's roof; on the face of a tower)
      for (let m = this.count(`g${i}.${k}`, 46 * (0.3 + 0.7 * size), dt); m > 0; m--) this.flame.add(a + R(0.2 + 0.2 * size), b - 0.05, c + R(0.2 + 0.3 * size), R(0.12), 0.5 + Math.random() * 1.1, R(0.12), 0.3 + Math.random() * 0.4, 0.5 + 0.55 * size, 0.2, 0.55);
      for (let m = this.count(`h${i}.${k}`, 2.2 * size, dt); m > 0; m--) this.smoke.add(a, b + 0.3, c, R(0.2), 1 + Math.random() * 0.6, R(0.2), 2.4 + Math.random(), 0.35, 1.7, 0.2);
    }
  }
  tick(dt, camera, height) {
    const s = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.smoke.tick(dt, s); this.flame.tick(dt, s);
  }
}

/** Dust kicked up by hooves and running feet, clods where missiles land, and the spatter of a wound. */
export class Dust {
  constructor() {
    const map = puff(); this.tone = new THREE.Color(0.4, 0.34, 0.24);
    this.cloud = new Pool(1800, map, THREE.NormalBlending, 4, 0.9, { tone: this.tone });
    this.spray = new Pool(240, map, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.13, 0.008, 0.006), fall: 7 });
    this.chaff = new Pool(260, map, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.3, 0.2, 0.11), fall: 8 });
    this.drops = new Pool(700, map, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.55, 0.6, 0.6), fall: 8 });
    this.group = new THREE.Group(); this.group.add(this.cloud.points, this.spray.points, this.chaff.points, this.drops.points);
  }
  /** The field's earth gives the dust its colour. */
  clear(tint = [1, 1, 1]) { this.cloud.clear(); this.spray.clear(); this.chaff.clear(); this.drops.clear(); this.tone.setRGB(0.66 * tint[0], 0.58 * tint[1], 0.45 * tint[2]); }
  /** One footfall's worth. k: 1 for a galloping horse, less for a man. (vx, vz) is how fast he was going. */
  kick(x, y, z, vx, vz, k) { this.cloud.add(x + R(0.35), y + 0.12, z + R(0.35), vx * 0.18 + R(0.4), 0.35 + Math.random() * 0.5 * k, vz * 0.18 + R(0.4), 1 + Math.random() * 1.6 * k, 0.35 * k + 0.12, 2.3 * k + 0.4, 0.22 + 0.4 * k); }
  /** A foot or a hoof going through water: drops thrown up and forward, and the white of it round the leg. */
  splash(x, y, z, vx, vz, k) {
    for (let i = 0; i < 4 + 7 * k; i++) this.drops.add(x + R(0.3), y + 0.03, z + R(0.3), vx * (0.15 + Math.random() * 0.4) + R(1.6), 1 + Math.random() * 2.4 * (0.5 + k), vz * (0.15 + Math.random() * 0.4) + R(1.6), 0.4 + Math.random() * 0.35, 0.045 + Math.random() * 0.06, 0.05, 0.75);
    this.drops.add(x + R(0.2), y + 0.04, z + R(0.2), R(0.2), 0.25, R(0.2), 0.35, 0.3 + 0.3 * k, 1.1, 0.3);
  }
  /** Something heavy meeting the ground. */
  thud(x, y, z, k) { for (let i = 0; i < 5 * k; i++) this.cloud.add(x + R(0.5 * k), y + 0.1, z + R(0.5 * k), R(0.9), 0.3 + Math.random() * 0.5, R(0.9), 0.8 + Math.random(), 0.25, 1.5 * k, 0.3); }
  /** Splinters off a gate. `dz`: the way they fly. */
  splinters(x, y, z, dz, n) { for (let i = 0; i < n; i++) this.chaff.add(x + R(0.7), y + R(0.5), z, R(2.6), 0.5 + Math.random() * 3, dz * (0.5 + Math.random() * 3), 0.6 + Math.random() * 0.5, 0.05 + Math.random() * 0.08, 0.05, 1); this.thud(x, y - 0.4, z, 1.4); }
  wound(x, y, z, dx, dz, k) { for (let i = 0; i < 4 + 6 * k; i++) this.spray.add(x + R(0.08), y + R(0.12), z + R(0.08), dx * (0.6 + Math.random() * 1.6) + R(0.8), 0.4 + Math.random() * 1.5, dz * (0.6 + Math.random() * 1.6) + R(0.8), 0.3 + Math.random() * 0.25, 0.05, 0.1 + 0.08 * k, 0.75); }
  tick(dt, camera, height) { const s = height / (2 * Math.tan((camera.fov * Math.PI) / 360)); this.cloud.tick(dt, s); this.spray.tick(dt, s); this.chaff.tick(dt, s); this.drops.tick(dt, s); }
}
