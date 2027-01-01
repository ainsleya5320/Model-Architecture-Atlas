// What is thrown up from the ground: the dust and turf that hooves and running feet leave behind them, the spatter of a
// wound, splinters, and water. The dust is drawn as soft billows that catch the sun on one side, keep their feet on the
// ground, tear into wisps as they thin, and hang about after whoever raised them has gone.
import * as THREE from 'three';
import { AUX } from '../render/chunks.js';
import { Pool, puff } from './fire.js';

const R = (k) => (Math.random() - 0.5) * 2 * k, U = (a, b) => a + Math.random() * (b - a);

/** A small torn lump, for clods and splinters: hard-edged, no two sides alike. */
function lump() {
  const S = 32, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath();
  [0.86, 0.6, 0.95, 0.72, 0.55, 0.9, 0.66, 0.8].forEach((r, i) => { const a = (i / 8) * Math.PI * 2; g.lineTo(16 + Math.cos(a) * r * 14, 16 + Math.sin(a) * r * 14); });
  g.closePath(); g.fill(); return new THREE.CanvasTexture(c);
}

/** Billowy noise that repeats: r the billows, g and b which way they slope. */
function billows() {
  const S = 128, h = new Float32Array(S * S), seed = Array.from({ length: 4096 }, (_, i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); });
  const at = (x, y, n, o) => { // smooth value noise, n cells to the side
    const fx = (x / S) * n, fy = (y / S) * n, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), s = (p, q) => seed[((((q % n) + n) % n) * n + (((p % n) + n) % n) + o * 997) % 4096];
    return (s(i, j) * (1 - a) + s(i + 1, j) * a) * (1 - b) + (s(i, j + 1) * (1 - a) + s(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let t = 0, w = 0.5; for (let o = 0, n = 4; o < 3; o++, n *= 2, w *= 0.42) { const v = at(x, y, n, o); t += w * (0.55 * v + 0.45 * (1 - Math.abs(2 * v - 1) ** 1.6)); } h[y * S + x] = t; } // (folded over, so that it bulges like cloud)
  let lo = 9, hi = -9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new Uint8Array(S * S * 4), H = (x, y) => (h[((y + S) % S) * S + ((x + S) % S)] - lo) / (hi - lo);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4, c = (v) => Math.max(0, Math.min(255, 128 + v * 900)); d[o] = H(x, y) * 255; d[o + 1] = c(H(x - 1, y) - H(x + 1, y)); d[o + 2] = c(H(x, y - 1) - H(x, y + 1)); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** The billows themselves. */
class Cloud {
  constructor(n) {
    this.n = n; this.at = 0; this.alive = [];
    this.p = Array.from({ length: n }, () => ({ life: 0, age: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, a: 0, seed: 0, low: 0, r: 1, g: 1, b: 1, drag: 2 }));
    const quad = new THREE.PlaneGeometry(2, 2), geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
    const at = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.where = at('where', 4); this.how = at('how', 4); this.tone = at('tone', 3); this.lie = at('lie', 3); geo.instanceCount = 0; this.ground = null; // (ground: how high the land is at a place, if anyone knows)
    this.u = { noise: { value: billows() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() }, hazeCol: { value: new THREE.Color() }, haze: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      // where: middle and half its size; how: thickness, age (0 to 1), a number of its own, how high the ground is under it; lie: which way that slopes, and how high off it the dust hangs
      vertexShader: `attribute vec4 where, how; attribute vec3 tone; attribute vec3 lie; varying vec2 vC; varying vec4 vHow; varying vec3 vTone, vW; varying float vNear, vUp, vTop;
      void main() {
        vTop = lie.z; vC = position.xy; vHow = how; vTone = tone;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vW = where.xyz + (right * position.x * 1.18 + up * position.y * 0.86) * where.w;
        vUp = vW.y - how.w - dot(lie.xy, vW.xz - where.xz);
        vec4 mv = viewMatrix * vec4(vW, 1.0); vNear = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
      fragmentShader: `${AUX}
      uniform sampler2D noise; uniform vec3 sunDir, sunCol, skyCol, hazeCol; uniform float haze; varying vec2 vC; varying vec4 vHow; varying vec3 vTone, vW; varying float vNear, vUp, vTop;
      void main() {
        float r = length(vC); if (r > 1.0) discard;
        float t = vHow.y, own = vHow.z, sn = sin(own * 6.28 + t * 0.5), cs = cos(own * 6.28 + t * 0.5); mat2 turn = mat2(cs, sn, -sn, cs);
        vec2 q = turn * vC * (0.3 - 0.07 * t) + vec2(own * 7.3, own * 3.1);
        vec3 big = texture2D(noise, q).rgb, small = texture2D(noise, q * 2.1 + vec2(t * 0.22, -t * 0.3)).rgb;
        float n = big.r * 0.7 + small.r * 0.3, body = 1.0 - r * r;
        // thick at first, then the thin places open and it goes to rags
        float a = smoothstep(0.08 + 0.34 * t, 0.86 + 0.34 * t, body * (0.62 + 0.8 * n)) * vHow.x;
        float over = max(0.0, vUp + (n - 0.5) * 0.9 * min(vTop, 2.0)) / vTop; // (thick about the feet, and less of it the higher up, but not cut off level)
        a *= smoothstep(0.03, min(0.5, 0.35 * vTop), vUp) * smoothstep(0.5, 2.6, vNear) / (1.0 + over * over * over);
        if (a < 0.004) discard;
        vec2 slope = ((big.gb - 0.5) * 1.1 + (small.gb - 0.5) * 0.4) * turn;
        vec3 N = normalize(vec3(vC * 0.85 + slope, sqrt(max(0.05, 1.0 - r * r))));
        vec3 L = (viewMatrix * vec4(sunDir, 0.0)).xyz, V = normalize(vW - cameraPosition);
        float lit = clamp(dot(N, L) * 0.62 + 0.38, 0.0, 1.0), through = pow(max(0.0, dot(V, sunDir)), 5.0) * (1.0 - 0.6 * a);
        vec3 col = vTone * (sunCol * (0.9 * lit + 0.75 * through) + skyCol * (0.62 + 0.38 * N.y));
        col = mix(col, hazeCol, 1.0 - exp(-haze * haze * vNear * vNear));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        outAux = vec4(0.0);
      }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  /** c: its colour; low: the height of the ground there; drag: how fast the air stops it; top: how high it hangs, more or less. */
  add(x, y, z, vx, vy, vz, life, s0, s1, a, c, low, drag = 2.2, top = 1e3) {
    const p = this.p[this.at]; this.at = (this.at + 1) % this.n;
    Object.assign(p, { life, age: 0, x, y, z, vx, vy, vz, s0, s1, a, seed: Math.random(), low, drag, top }); const k = U(0.88, 1.1); p.r = c.r * k; p.g = c.g * k; p.b = c.b * k;
    // the slope there, unless it was raised on something that stands on the ground (a walkway, a bank)
    const g = this.ground, h = g ? g(x, z) : 0, on = g && Math.abs(h - low) < 0.35; p.x0 = x; p.z0 = z; p.gx = on ? (g(x + 0.8, z) - h) / 0.8 : 0; p.gz = on ? (g(x, z + 0.8) - h) / 0.8 : 0;
  }
  tick(dt, eye, wind) {
    const list = this.alive; list.length = 0;
    for (const p of this.p) {
      if (p.age >= p.life) continue;
      p.age += dt; const t = Math.min(1, p.age / p.life), slow = Math.exp(-p.drag * dt), air = wind * Math.min(1, p.age * 1.4);
      p.vx *= slow; p.vz *= slow; p.vy *= Math.exp(-p.drag * 0.55 * dt);
      p.x += (p.vx + air) * dt; p.z += (p.vz + air * 0.35) * dt; p.y += (p.vy + 0.07) * dt;
      p.far = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2; list.push(p);
    }
    list.sort((a, b) => b.far - a.far); // (the furthest first, or the light and dark sides show through each other)
    const W = this.where.array, H = this.how.array, T = this.tone.array, L = this.lie.array; let k = 0;
    for (const p of list) {
      const t = Math.min(1, p.age / p.life), s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) ** 2.4); // (quick to swell, and then hardly growing)
      W[k * 4] = p.x; W[k * 4 + 1] = p.y + s * 0.42; W[k * 4 + 2] = p.z; W[k * 4 + 3] = s;
      H[k * 4] = p.a * Math.min(1, p.age * 11) * (1 - t) ** 0.9; H[k * 4 + 1] = t; H[k * 4 + 2] = p.seed; H[k * 4 + 3] = p.low + p.gx * (p.x - p.x0) + p.gz * (p.z - p.z0); L[k * 3] = p.gx; L[k * 3 + 1] = p.gz; L[k * 3 + 2] = p.top;
      T[k * 3] = p.r; T[k * 3 + 1] = p.g; T[k * 3 + 2] = p.b; k++;
    }
    this.geo.instanceCount = k; this.mesh.visible = k > 0;
    for (const a of [this.where, this.how, this.tone, this.lie]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; }
  }
  clear() { for (const p of this.p) p.age = p.life; }
}

// At what points of each gait's stride a hoof comes down: [when, left or right, fore (1) or hind (-1)].
const FALLS = {
  hGallop: [[0.04, 1, -1], [0.16, -1, -1], [0.38, 1, 1], [0.5, -1, 1]], hCanter: [[0.06, 1, -1], [0.3, -1, 0], [0.55, 1, 1]], hTrot: [[0.1, 1, 0], [0.6, -1, 0]],
};

export class Dust {
  constructor() {
    const soft = puff(), hard = lump();
    this.cloud = new Cloud(2000); this.reek = new Cloud(420); this.reek.mesh.renderOrder = 3; // (smoke: the same billows, dark and rising)
    this.spray = new Pool(240, soft, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.13, 0.008, 0.006), fall: 7 });
    this.chaff = new Pool(260, hard, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.3, 0.2, 0.11), fall: 8, hard: true });
    this.clods = new Pool(420, hard, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.1, 0.078, 0.045), fall: 9.8, hard: true });
    this.drops = new Pool(700, soft, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.55, 0.6, 0.6), fall: 8 });
    this.flakes = new Pool(160, hard, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.42, 0.27, 0.16), fall: 9, hard: true }); this.sparks = new Pool(140, hard, THREE.NormalBlending, 5, 0, { tone: new THREE.Color(5.5, 3.1, 1.1), fall: 7, hard: true });
    this.grit = new Pool(320, hard, THREE.NormalBlending, 4, 0, { tone: new THREE.Color(0.46, 0.42, 0.35), fall: 9.8, hard: true });
    this.pools = [this.grit, this.spray, this.chaff, this.clods, this.drops, this.flakes, this.sparks];
    this.group = new THREE.Group(); this.group.add(this.reek.mesh, this.cloud.mesh, ...this.pools.map((p) => p.points));
    this.earth = new THREE.Color(); this.col = new THREE.Color(); this.snow = this.rain = 0; this.last = new Map();
  }
  /** A new field: its earth gives the dust its colour, its weather how much of it there is. */
  clear({ tint = [1, 1, 1], snow = 0 } = {}, rain = 0) {
    for (const p of [this.cloud, this.reek, ...this.pools]) p.clear(); this.due = {};
    this.last.clear(); this.snow = snow; this.rain = rain;
    this.earth.setRGB(0.66 * tint[0], 0.555 * tint[1], 0.415 * tint[2]).lerp(new THREE.Color(1.0, 1.04, 1.1), snow * 0.96); if (rain) this.earth.multiplyScalar(0.7);
    this.clods.mat.uniforms.tone.value.setRGB(0.12 * tint[0], 0.092 * tint[1], 0.05 * tint[2]).lerp(new THREE.Color(0.7, 0.74, 0.8), snow * 0.8);
  }
  /** How much light there is for what flies about to be seen by (1: day). */
  shade(k) { for (const p of this.pools) if (p !== this.sparks) p.mat.uniforms.lit.value = k; }
  /** How readily this ground gives up dust (0 to 1). cover: see coverAt. */
  yields(cover) { return this.snow > 0.2 ? 0.75 : Math.min(1, 0.3 + 0.62 * cover.dirt + 0.45 * cover.dry) * (1 - 0.88 * this.rain); }
  /**
   * The feet of a horse, by its stride. key: its own; gait, u: which, and how far through the stride it is (0 to 1); (sx, sz) which
   * way it goes, v how fast; give: how readily the ground there makes dust; far: how far off it is.
   */
  hooves(key, gait, u, x, y, z, sx, sz, v, give, far) {
    const falls = FALLS[gait], was = this.last.get(key); this.last.set(key, u); if (!falls || was === undefined) return;
    let n = 0;
    for (const [at, side, end] of falls) {
      if (!(was <= u ? was < at && at <= u : at > was || at <= u)) continue;
      if (far > 55 && n++) continue; // (a long way off, once a stride is enough)
      const px = x + sx * end * 0.62 + sz * side * 0.2, pz = z + sz * end * 0.62 - sx * side * 0.2, k = Math.min(1.15, v / 8.5), c = this.cloud;
      // a jet out from under the hoof, low and backwards, and the slower cloud it feeds
      if (far < 40 && give > 0.12) c.add(px, y + 0.05, pz, -sx * v * 0.24 + R(0.7), U(0.3, 0.95) * k, -sz * v * 0.24 + R(0.7), U(0.4, 0.75), 0.1, U(0.55, 0.85) * k + 0.1, Math.min(0.62, 0.28 + 0.42 * give) * k, this.earth, y, 3.4);
      for (let i = far > 40 ? 1 : 2; i > 0; i--) if (Math.random() < 0.35 + 0.65 * give) c.add(px - sx * U(0, 1.7) + R(0.2), y + 0.1, pz - sz * U(0, 1.7) + R(0.2), sx * v * 0.1 + R(0.55), U(0.3, 0.75) * k, sz * v * 0.1 + R(0.55), U(1.6, 3.4) * (0.7 + 0.5 * give), 0.3, (U(1.0, 2.0) + (far > 55 ? 0.6 : 0)) * k, (0.1 + 0.5 * give) * k * (far > 40 ? 0.62 : 1), this.earth, y, 1.5, 1.9);
      // and turf, thrown up behind
      if (far < 32 && v > 5.5) for (let i = Math.random() < 0.55 ? U(1, 4) | 0 : 0; i > 0; i--) this.clods.add(px, y + 0.08, pz, -sx * v * U(0.05, 0.3) + R(0.9), U(1.4, 3.6) * k, -sz * v * U(0.05, 0.3) + R(0.9), U(0.45, 0.75), U(0.035, 0.085), 0.035, 1);
    }
  }
  /** A foot the width of a barrel, with four tons on it: what it does to the ground under it, by how fast it is going. */
  tramp(x, y, z, sx, sz, v, give, far) {
    const k = Math.min(1.2, 0.35 + v / 5), c = this.cloud;
    for (let i = far > 45 ? 1 : v > 3 ? 4 : 2; i > 0; i--) if (Math.random() < 0.25 + 0.75 * give) c.add(x + R(0.5), y + 0.1, z + R(0.5), sx * v * 0.08 + R(1.1) * k, U(0.2, 0.7) * k, sz * v * 0.08 + R(1.1) * k, U(1.6, 3.6) * (0.6 + 0.5 * k), 0.35, U(1.1, 2.1) * k, (0.14 + 0.34 * give) * k, this.earth, y, 1.8, 2.4);
    if (far < 45) for (let i = v > 3 ? U(3, 7) | 0 : U(0, 2) | 0; i > 0; i--) this.clods.add(x + R(0.3), y + 0.08, z + R(0.3), -sx * v * U(0, 0.35) + R(1.6), U(1, 3.4) * k, -sz * v * U(0, 0.35) + R(1.6), U(0.45, 0.8), U(0.04, 0.11), 0.04, 1);
  }
  /** One footfall of a running man. */
  foot(x, y, z, sx, sz, v, give) { if (Math.random() < 0.25 + give) this.cloud.add(x - sx * 0.15 + R(0.12), y + 0.04, z - sz * 0.15 + R(0.12), -sx * v * 0.06 + R(0.3), U(0.12, 0.34), -sz * v * 0.06 + R(0.3), U(0.7, 1.5), 0.1, U(0.32, 0.62), 0.1 + 0.34 * give, this.earth, y, 2.4, 0.8); }
  /** A foot or a hoof going through water: drops thrown up and forward, and the white of it round the leg. */
  splash(x, y, z, vx, vz, k) {
    for (let i = 0; i < 4 + 7 * k; i++) this.drops.add(x + R(0.3), y + 0.03, z + R(0.3), vx * U(0.15, 0.55) + R(1.6), 1 + Math.random() * 2.4 * (0.5 + k), vz * U(0.15, 0.55) + R(1.6), U(0.4, 0.75), U(0.045, 0.105), 0.05, 0.75);
    this.drops.add(x + R(0.2), y + 0.04, z + R(0.2), R(0.2), 0.25, R(0.2), 0.35, 0.3 + 0.3 * k, 1.1, 0.3);
  }
  /** Something heavy meeting the ground: it goes out in a ring. */
  thud(x, y, z, k) {
    const wet = 1 - 0.75 * this.rain, a0 = Math.random() * 6.28, n = Math.round(6 * k);
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.28 + R(0.3), v = U(1.1, 2.4) * Math.sqrt(k); this.cloud.add(x + Math.cos(a) * 0.3 * k, y + 0.06, z + Math.sin(a) * 0.3 * k, Math.cos(a) * v, U(0.15, 0.5), Math.sin(a) * v, U(0.8, 1.7), 0.16, U(0.5, 0.85) * Math.sqrt(k), 0.36 * wet, this.earth, y, 2.6); }
    for (let i = 0; i < 3 * k; i++) this.clods.add(x + R(0.3), y + 0.08, z + R(0.3), R(1.4), U(0.8, 2.2), R(1.4), U(0.35, 0.6), U(0.03, 0.06), 0.03, 1);
  }
  /** Splinters off a gate. `dz`: the way they fly. */
  splinters(x, y, z, dz, n) { for (let i = 0; i < n; i++) this.chaff.add(x + R(0.7), y + R(0.5), z, R(2.6), U(0.5, 3.5), dz * U(0.5, 3.5), U(0.6, 1.1), U(0.05, 0.13), 0.05, 1); this.thud(x, y - 0.4, z, 1.4); }
  /** A heavy stone striking masonry (or timber): pale dust that bursts out along the face and back off it, and chips of it flying. (nx, nz): out of the wall; k: how hard. */
  shatter(x, y, z, nx, nz, k, wood) {
    const c = wood ? { r: 0.5, g: 0.42, b: 0.32 } : { r: 0.56, g: 0.51, b: 0.44 }, wet = 1 - 0.55 * this.rain, low = y - 40;
    for (let i = 0; i < 13 * k; i++) { const a = Math.random() * 6.28, v = U(0.6, 3.2) * k, s = Math.cos(a) * v; this.cloud.add(x + nz * s * 0.12 + nx * 0.2, y + Math.sin(a) * v * 0.1, z - nx * s * 0.12 + nz * 0.2, nz * s + nx * U(0.6, 3.4), Math.sin(a) * v * 0.7 + R(0.6), -nx * s + nz * U(0.6, 3.4), U(1.1, 3.0), 0.25, U(0.9, 2.5) * k, U(0.14, 0.34) * wet, c, low, 2.1); }
    for (let i = 0; i < 24 * k; i++) (wood ? this.chaff : this.grit).add(x + R(0.35), y + R(0.3), z + R(0.35), nx * U(0.5, 5) + R(2.8), U(0.2, 4.6), nz * U(0.5, 5) + R(2.8), U(0.6, 1.3), U(0.03, 0.13), 0.03, 1);
  }
  /** Off the face of a shield: flakes of paint and wood; and where iron has met iron, sparks. (dx, dz): back towards whoever struck it. */
  chips(x, y, z, dx, dz, n, iron) {
    for (let i = 0; i < n; i++) this.flakes.add(x + R(0.1), y + R(0.16), z + R(0.1), dx * U(0.3, 1.8) + R(1.1), U(0.2, 1.9), dz * U(0.3, 1.8) + R(1.1), U(0.3, 0.6), U(0.012, 0.034), 0.01, 1);
    for (let i = iron ? 7 : Math.random() < 0.35 ? 3 : 0; i > 0; i--) this.sparks.add(x + R(0.05), y + 0.1 + R(0.1), z + R(0.05), dx * U(0.5, 2.6) + R(2.2), U(0.4, 3), dz * U(0.5, 2.6) + R(2.2), U(0.1, 0.26), U(0.012, 0.022), 0.006, 1);
  }
  wound(x, y, z, dx, dz, k) { for (let i = 0; i < 4 + 6 * k; i++) this.spray.add(x + R(0.08), y + R(0.12), z + R(0.08), dx * U(0.6, 2.2) + R(0.8), U(0.4, 1.9), dz * U(0.6, 2.2) + R(0.8), U(0.3, 0.55), 0.05, 0.1 + 0.08 * k, 0.75); }
  /** Smoke off something burning, `rate` billows a second: a column that leans with the wind and spreads as it climbs. */
  plume(key, x, y, z, k, dt, wide = 1.5, rate = 4.2) {
    let due = (this.due[key] || 0) + dt * rate * (0.4 + 0.6 * k); for (; due >= 1; due--) { const g = U(0.055, 0.13) + 0.08 * (1 - k); this.reek.add(x + R(wide), y + U(0, 1), z + R(wide), R(0.4), U(2.6, 3.9) * (0.6 + 0.4 * k), R(0.4), U(12, 18), 1.3 + 0.7 * k, U(6, 9) * (0.6 + 0.4 * k), 0.4 + 0.42 * k, { r: g, g: g * 0.96, b: g * 0.92 }, y - 4, 0.05); } this.due[key] = due;
  }
  /** What hangs over men who have been fighting on one spot: low, thin and slow to clear. */
  pall(x, y, z, give) { this.cloud.add(x + R(1.2), y + 0.1, z + R(1.2), R(0.25), U(0.08, 0.26), R(0.25), U(4.5, 8), 0.8, U(2.0, 3.6), (0.03 + 0.19 * give) * (1 - 0.7 * this.snow), this.earth, y, 1.2, 0.9); }
  /** The light it is seen by. */
  light(world) {
    for (const u of [this.cloud.u, this.reek.u]) { const s = world.scene; u.sunDir.value.copy(world.sunDir); u.sunCol.value.copy(world.sun.color).lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(world.sun.intensity / Math.PI);
    u.hazeCol.value.copy(s.fog.color); u.haze.value = s.fog.density; u.skyCol.value.setRGB(0.5, 0.56, 0.66).multiplyScalar((s.environmentIntensity ?? 1) * 0.95); }
  }
  tick(dt, camera, height, wind = 0.7) {
    const s = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.cloud.tick(dt, camera.position, wind); this.reek.tick(dt, camera.position, wind * 1.5 + 0.35); for (const p of this.pools) p.tick(dt, s);
  }
}
