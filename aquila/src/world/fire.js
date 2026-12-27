// Fire and smoke: two pools of camera-facing pieces, flames drawn as ragged tongues that glow, and soft puffs of smoke that do not.
import * as THREE from 'three';
import { AUX } from '../render/chunks.js';

/** A soft, slightly ragged puff. */
export function puff() {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  for (const [x, y, r, a] of [[32, 34, 26, 0.55], [25, 28, 16, 0.4], [40, 27, 15, 0.4], [33, 20, 13, 0.35], [24, 41, 14, 0.35], [41, 42, 14, 0.35]]) {
    const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,255,255,${a})`); k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k; g.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(c);
}

/** Pieces that fly, each a small square facing the camera. tone: a flat colour in place of fire or smoke; hard: solid, with a sharp edge. */
export class Pool {
  constructor(n, map, blending, order, wind, { tone = null, fall = 0, hard = false } = {}) {
    this.n = n; this.fall = fall; this.wind = wind; this.at = 0;
    this.p = Array.from({ length: n }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, a: 0, spin: 0 }));
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.dat = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    geo.setAttribute('position', this.pos); geo.setAttribute('dat', this.dat); geo.setDrawRange(0, 0);
    const flame = blending === THREE.AdditiveBlending;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 800 }, lit: { value: 1 }, tone: { value: tone || new THREE.Color() } }, transparent: true, depthWrite: false,
      // flames cover part of what is behind them as well as adding light, or they would turn green over grass
      ...(flame ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending }),
      vertexShader: `attribute vec4 dat; varying vec3 vDat; uniform float scale; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); ${flame ? 'mv.xyz += (viewMatrix * vec4(0.0, dat.x * 0.42, 0.0, 0.0)).xyz; /* (a flame stands on its point, or the ground would cut its foot off) */ ' : ''}vDat = dat.yzw; gl_Position = projectionMatrix * mv; gl_PointSize = dat.x * scale / max(0.3, -mv.z); }`,
      fragmentShader: `${AUX}#include <display_pars_fragment>
      uniform sampler2D map; uniform vec3 tone; uniform float lit; varying vec3 vDat;
      ${flame ? `float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }` : ''}
      void main() {
        vec2 c = gl_PointCoord - 0.5; float s = sin(vDat.z), k = cos(vDat.z); float a = texture2D(map, vec2(c.x * k - c.y * s, c.x * s + c.y * k) + 0.5).a * vDat.x; float t = vDat.y;
        ${flame ? `// a tongue: broad near its foot, drawn out to a point, torn at the edges, hottest low down in the middle of it
        float v = 0.5 - c.y, k0 = vDat.z * 9.0, n = 0.65 * n2(vec2(c.x * 6.0 + k0, v * 5.0 - t * 5.0 + k0)) + 0.35 * n2(vec2(c.x * 15.0 - k0, v * 11.0 - t * 9.0));
        float wide = 0.43 * pow(max(v, 0.0), 0.35) * pow(max(1.0 - v, 0.0), 0.9), off = abs(c.x + (n - 0.5) * 0.62 * v) / max(wide, 0.02);
        a = smoothstep(1.0, 0.2, off) * smoothstep(0.0, 0.2, v) * smoothstep(0.34, 0.66, n + 0.4 * (1.0 - v)) * vDat.x;
        float heat = clamp((1.0 - off) * (1.0 - 0.95 * v) * (1.0 - 0.65 * t) * (0.35 + 1.0 * n), 0.0, 1.0);
        vec3 col = mix(vec3(0.5, 0.045, 0.006), vec3(1.0, 0.27, 0.03), smoothstep(0.0, 0.3, heat)); col = mix(col, vec3(1.0, 0.62, 0.2), smoothstep(0.34, 0.85, heat)) * 1.75;` : tone ? (hard ? 'if (a < 0.4) discard; a = 1.0; vec3 col = tone * (0.75 + 0.5 * fract(vDat.z * 3.7)) * (1.0 - 0.45 * c.y);' : 'vec3 col = tone;') : 'vec3 col = mix(vec3(0.05, 0.045, 0.04), vec3(0.24, 0.235, 0.23), t);'}
        gl_FragColor = vec4(col${flame ? '' : ' * lit'}, a);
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
    this.smoke = new Pool(700, map, THREE.NormalBlending, 5, 1.6); this.flame = new Pool(1900, map, THREE.AdditiveBlending, 6, 0.5);
    this.group = new THREE.Group(); this.group.add(this.smoke.points, this.flame.points);
    this.due = new Map(); this.pools = [];
  }
  clear() { this.pools.length = 0; this.flame.clear(); this.smoke.clear(); this.due.clear(); }
  /** How many of something that comes `rate` times a second are due from this source by now. */
  count(key, rate, dt) { const v = (this.due.get(key) || 0) + rate * dt, n = Math.floor(v); this.due.set(key, v - n); return n; }
  /** A burning thing in flight. */
  trail(m) {
    const s = m.pot ? 1 : 0.55;
    this.flame.add(m.x, m.y - 0.22 * s, m.z, R(0.2), 0.5, R(0.2), 0.18, 0.7 * s, 0.35 * s, 0.95);
    if (Math.random() < 0.25) this.smoke.add(m.x, m.y, m.z, R(0.2), 0.6, R(0.2), 0.9, 0.2 * s, 0.8 * s, 0.25);
  }
  /** A fire pot bursting. */
  burst(x, y, z) {
    this.pools.push({ x, y: y - 0.05, z, t: 0, life: 6 + Math.random() * 5, bits: Array.from({ length: 7 }, (_, i) => { const a = Math.random() * 6.28, r = i ? 0.25 + Math.random() * 0.95 : 0; return [Math.cos(a) * r, Math.sin(a) * r, 0.45 + Math.random() * 0.55]; }) }); if (this.pools.length > 60) this.pools.shift();
    for (let i = 0; i < 26; i++) this.flame.add(x + R(0.5), y + Math.random() * 0.4, z + R(0.5), R(1.6), 1 + Math.random() * 2.4, R(1.6), 0.4 + Math.random() * 0.6, 1.3, 0.5, 0.85);
    for (let i = 0; i < 7; i++) this.smoke.add(x + R(0.6), y + 0.5, z + R(0.6), R(0.5), 1.3 + Math.random(), R(0.5), 2 + Math.random() * 1.6, 0.7, 2.8, 0.35);
  }
  /** Pitch burning where a pot broke: a dozen licks of flame that die down one by one, under a string of black smoke. */
  spilt(dt) {
    for (let j = this.pools.length - 1; j >= 0; j--) {
      const P = this.pools[j]; P.t += dt; const left = 1 - P.t / P.life; if (left <= 0) { this.pools.splice(j, 1); continue; }
      P.due = (P.due || 0) + (P.rate || 62) * Math.min(1, left * 1.6) * dt; P.reek = (P.reek || 0) + (P.rate ? 0.5 : 3.2) * dt;
      for (; P.due >= 1; P.due--) { const [bx, bz, k] = P.bits[Math.floor(Math.random() * P.bits.length)], big = k * Math.min(1, left * 2.2 - (1 - k) * 0.5); if (big > 0.08) this.flame.add(P.x + bx + R(0.13), P.y, P.z + bz + R(0.13), R(0.1), 0.35 + Math.random() * 0.9 * big, R(0.1), 0.35 + Math.random() * 0.4, 1.25 * big, 0.4 * big, 0.85); }
      for (; P.reek >= 1; P.reek--) this.smoke.add(P.x + R(0.6), P.y + 0.7, P.z + R(0.6), R(0.2), 1.1 + Math.random() * 0.7, R(0.2), 2.6 + Math.random() * 1.6, 0.4, 2.3, 0.3 * Math.min(1, left * 2));
    }
  }
  /** A torch, at its head; and one that has been dropped, which gutters out where it lies. */
  torch(key, x, y, z, dt, far) { for (let n = this.count(key, far ? 7 : 20, dt); n > 0; n--) this.flame.add(x + R(0.025), y - 0.03, z + R(0.025), R(0.06), 0.35 + Math.random() * 0.75, R(0.06), far ? 0.5 : 0.22 + Math.random() * 0.24, far ? 0.5 : 0.36, far ? 0.4 : 0.1, 0.85); if (!far && Math.random() < dt * 1.6) this.flame.add(x, y + 0.2, z, R(0.4), 0.9 + Math.random(), R(0.4), 0.7, 0.035, 0.02, 1); }
  drop(x, y, z) { this.pools.push({ x, y: y + 0.02, z, t: 0, life: 45 + Math.random() * 50, rate: 13, yaw: Math.random() * 6.28, bits: [[0, 0, 0.34], [0.07, 0.03, 0.24]] }); if (this.pools.length > 60) this.pools.shift(); }
  /** The men's cooking fires in a camp, and the braziers behind a wall: a small flame each, and smoke that shows where they are from across the field. */
  hearths(list, dt) {
    list.forEach((f, i) => {
      if (f.hot) { for (let n = this.count('c' + i, 26, dt); n > 0; n--) this.flame.add(f.x + R(0.2), f.y + 0.1, f.z + R(0.2), R(0.1), 0.7 + Math.random() * 0.9, R(0.1), 0.3 + Math.random() * 0.35, 0.62, 0.16, 0.8); if (this.count('e' + i, 1.6, dt)) this.flame.add(f.x, f.y + 0.4, f.z, R(0.5), 1.4 + Math.random(), R(0.5), 0.8, 0.07, 0.04, 1); return; }
      for (let n = this.count('c' + i, 13, dt); n > 0; n--) this.flame.add(f.x + R(0.2), f.y + 0.1, f.z + R(0.2), R(0.08), 0.5 + Math.random() * 0.6, R(0.08), 0.3 + Math.random() * 0.3, 0.42, 0.12, 0.7);
      for (let n = this.count('d' + i, 1.5, dt); n > 0; n--) this.smoke.add(f.x + R(0.2), f.y + 0.9, f.z + R(0.2), R(0.15), 1.1 + Math.random() * 0.5, R(0.15), 5 + Math.random() * 3, 0.35, 2.6, 0.17);
    });
  }
  /** A roof on fire. b: { x, y, z, yaw, hw, hd, h }; k: how well alight (0 to 1). */
  roof(b, i, k, dt) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), rise = b.hd * 0.45, reach = 0.25 + 0.75 * k; // (it runs along the ridge from one end)
    const spot = () => { const u = b.hw * (-1 + 2 * reach * Math.random()), v = R(b.hd * 0.85); return [b.x + u * c + v * s, b.y + b.h + rise * (1 - Math.abs(v) / b.hd) - 0.15, b.z - u * s + v * c]; };
    for (let n = this.count('r' + i, 170 * k, dt); n > 0; n--) { const [x, y, z] = spot(), big = 0.7 + 0.6 * Math.random() * k; this.flame.add(x, y, z, 0.3 + R(0.4), 1.4 + Math.random() * 2.6, R(0.4), 0.5 + Math.random() * 0.7, 2.3 * big, 0.8, 0.75); }
    for (let n = this.count('q' + i, 9 * k, dt); n > 0; n--) { const [x, y, z] = spot(); this.flame.add(x, y + 0.6, z, 0.6 + R(1.3), 2.6 + Math.random() * 3, R(1.3), 1.2 + Math.random() * 1.4, 0.13, 0.06, 1); }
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
    for (let n = this.count('s' + i, 9 * Math.max(k, E.burnt ? 0.5 : 0), dt); n > 0; n--) { const [a, , c] = spot(); this.smoke.add(a, y + h * (0.7 + Math.random() * 0.4), c, R(0.4), 1.8 + Math.random() * 1.3, R(0.4), 5 + Math.random() * 3, 1.3 * big, 6, 0.42); }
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
