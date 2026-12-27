// The campaign map as it is seen: the land (land.js) under a leaning camera, with the towns, armies and ships on it, and the
// borders, roads and orders drawn on the ground. ui.js tells it what there is to show, and lays the names over it. In the browser only.
import { PHONE, sharpness } from '../phone.js';
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { loadTownTextures } from '../world/town.js';
import { loadLand, SUN, TOWN_R } from './land.js';
import { wash4, news, lines, names, provinceAt } from './territory.js';
import { miniatureTown, miniatureFarm } from './minitown.js';
import { MAP, TOWNS, FACTIONS, PLAYER, REBELS, ROUTES, PATHS, WILDS } from './data.js';
import { RIVERS } from './rivers.js';

const W = MAP.w, H = MAP.h, FOV = 30, TAN = Math.tan((FOV / 2) * Math.PI / 180), RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), col = (hex, a = 1) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, a]; };
const GOLD = '#ffcf6a';

// ---------- lines on the ground ----------
// Each line is a strip of the picture laid over the ground. How it looks along and across: see STYLE.
const STYLE = { solid: 0, dash: 1, fade: 2, dots: 3, march: 4, glow: 5 };
class Strips {
  constructor() { this.v = []; this.i = []; this.n = 0; }
  /** pts: x, y, x, y ...; w: half its width and off: how far to the left of the line it runs, both in pixels (or units, if the material says so); least: its least half width in pixels. */
  add(pts, colour, w, { style = 'solid', off = 0, least = 0, close = false } = {}) {
    const n = pts.length / 2; if (n < 2) return; let len = 0; const s = STYLE[style];
    for (let k = 0; k < n; k++) {
      const x = pts[k * 2], y = pts[k * 2 + 1], a = k ? k - 1 : close ? n - 2 : 0, b = k < n - 1 ? k + 1 : close ? 1 : n - 1;
      const d0 = [x - pts[a * 2], y - pts[a * 2 + 1]], d1 = [pts[b * 2] - x, pts[b * 2 + 1] - y], l0 = Math.hypot(...d0), l1 = Math.hypot(...d1);
      const u0 = l0 ? [d0[0] / l0, d0[1] / l0] : [d1[0] / (l1 || 1), d1[1] / (l1 || 1)], u1 = l1 ? [d1[0] / l1, d1[1] / l1] : u0;
      let nx = -(u0[1] + u1[1]), ny = u0[0] + u1[0]; const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m; const mitre = Math.min(1.6, 1 / Math.max(0.4, nx * -u1[1] + ny * u1[0])); nx *= mitre; ny *= mitre;
      len += l0; for (const side of [-1, 1]) this.v.push(x, y, nx, ny, len, side, w, off, least, s, ...colour);
      if (k) { const q = this.n + k * 2; this.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    }
    this.n += n * 2;
  }
  ring(x, y, r, colour, w, how = {}) { const n = 56, p = []; for (let k = 0; k <= n; k++) p.push(x + Math.cos((k / n) * 6.28319) * r, y + Math.sin((k / n) * 6.28319) * r); this.add(p, colour, w, { ...how, close: true }); }
  into(mesh) {
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(new Float32Array(this.v), 14);
    for (const [name, size, at] of [['p', 4, 0], ['q', 4, 4], ['r', 2, 8], ['c', 4, 10]]) g.setAttribute(name, new THREE.InterleavedBufferAttribute(b, size, at));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = this.n > 0;
  }
}
const stripMesh = (uniforms, units = false) => {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 p, q, c; attribute vec2 r; uniform vec4 uRect; uniform float uK, uF; varying vec4 vC; varying vec3 vL; varying float vS;
      void main() { float k = ${units ? '1.0' : '(uK / uF)'}, w = max(q.z / k, r.x * uF / uK) + 0.75 / uK, o = q.w / k; vL = vec3(q.x * uK, q.y * w * uK, w * uK); vC = c; vS = r.y;
        vec2 at = p.xy + p.zw * (o + q.y * w); gl_Position = vec4((at - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec4 vC; varying vec3 vL; varying float vS;
      void main() { float e = vL.z - abs(vL.y), a = clamp(e / 1.5, 0.0, 1.0), v = vL.y / vL.z;
        if (vS > 0.5 && vS < 1.5) a *= smoothstep(0.0, 0.12, abs(fract(vL.x / 13.0) - 0.5) - 0.16);
        else if (vS > 1.5 && vS < 2.5) a = pow(clamp(0.5 - 0.5 * v, 0.0, 1.0), 1.7) * clamp((v + 1.0) * vL.z, 0.0, 1.0);
        else if (vS > 2.5 && vS < 3.5) a *= smoothstep(0.0, 0.12, abs(fract(vL.x / 7.0) - 0.5) - 0.24);
        else if (vS > 3.5 && vS < 4.5) a *= 0.4 + 0.6 * smoothstep(0.2, 0.42, abs(fract(vL.x / 22.0 - uTime * 0.9) - 0.5));
        else if (vS > 4.5) a = pow(1.0 - abs(v), 2.2) * (0.86 + 0.14 * sin(uTime * 2.4));
        a *= vC.a; gl_FragColor = vec4(vC.rgb * a, a); }`,
  }));
  m.frustumCulled = false; return m;
};

// ---------- ships ----------
function shipGeometry() {
  const P = [], C = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }, quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const wood = [0.20, 0.115, 0.06], deck = [0.36, 0.25, 0.14], n = 10, at = (i) => { const t = i / n, z = (t - 0.5) * 2.6, w = 0.36 * Math.sin(Math.PI * clamp(t * 0.92 + 0.04, 0, 1)) ** 0.6, rise = 0.2 + 1.5 * Math.max(0, Math.abs(t - 0.5) - 0.3) ** 1.5 * (t < 0.5 ? 2.4 : 1.4); return { z, w, rise }; };
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); for (const s of [-1, 1]) quad([0, -0.12, a.z], [s * a.w, a.rise, a.z], [s * b.w, b.rise, b.z], [0, -0.12, b.z], wood); quad([-a.w, a.rise * 0.8, a.z], [a.w, a.rise * 0.8, a.z], [b.w, b.rise * 0.8, b.z], [-b.w, b.rise * 0.8, b.z], deck); }
  for (const s of [-1, 1]) quad([-0.02 * s, 0, 0.1], [0.02 * s, 0, 0.1], [0.02 * s, 1.75, 0.1], [-0.02 * s, 1.75, 0.1], wood);
  // the sail, bellied out by the wind: white here, so that it takes the colour of whoever sends the ship
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const q = (u, v) => { const x = (u / 6 - 0.5) * 1.3, y = 0.62 + (v / 4) * 1.02; return [x, y, 0.16 + 0.3 * (1 - (2 * x / 1.3) ** 2) * Math.sin(Math.PI * (0.15 + 0.7 * v / 4))]; }, k = i % 2 ? [1, 1, 1] : [2, 2, 2]; quad(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}

/**
 * canvas: where to draw; low: the lighter picture; fast: nothing moves of itself (for tests).
 * onView is called whenever the map has moved under the names.
 */
export async function createMapView({ canvas, low = false, fast = false, onView = () => {} }) {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2; renderer.setClearColor(0x14181a);
  renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; renderer.shadowMap.autoUpdate = false;
  const land = await loadLand({ low, tick }), U = land.uniforms, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 4000);
  scene.add(land.terrain, land.sea, land.woods);
  { // a plain sky for bronze and iron to reflect
    const dome = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 v; void main() { vec3 n = normalize(v); gl_FragColor = vec4(mix(vec3(0.42, 0.36, 0.27), mix(vec3(1.0, 0.95, 0.85), vec3(0.45, 0.62, 0.9), max(n.y, 0.0)), smoothstep(-0.1, 0.15, n.y)) + 9.0 * pow(max(0.0, dot(n, normalize(vec3(-0.62, 0.62, 0.3)))), 24.0) * vec3(1.0, 0.92, 0.78), 1.0); }' })); dome.add(ball);
    const make = new THREE.PMREMGenerator(renderer); scene.environment = make.fromScene(dome, 0.02).texture; scene.environmentIntensity = 0.5; make.dispose();
  }
  const sun = new THREE.DirectionalLight(0xffeccb, 3.1), sky = new THREE.HemisphereLight(0xb9cde0, 0x6d5f48, 1.15); scene.add(sun, sun.target, sky);
  if (!low) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 3; }

  // ---------- the camera ----------
  const view = { x: 420, z: 480, k: 3 }; let width = 1, height = 1, dirty = true, elev = 1, least = 1, foot = 240; // foot: how much of the screen's foot may be covered, so that the south of the map can be brought clear of it
  const lean = (k) => { const t = clamp(Math.log(k / 1.7) / Math.log(9 / 1.7), 0, 1); return (71 - 25 * t * t * (3 - 2 * t)) * RAD; };
  const ray = new THREE.Vector3();
  function place() {
    least = Math.max(width / 1290, height / 900); view.k = clamp(view.k, least, 15);
    const hw = width / 2 / view.k, hh = height / 2 / view.k, edge = (v, half, size, a, b) => { const lo = half - a, hi = size - half + b; return lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi); };
    view.x = edge(view.x, hw, W, 70 + 60 / view.k, 40 + 380 / view.k); view.z = edge(view.z, hh, H, 34 + 60 / view.k, 40 + foot / view.k);
    elev = lean(view.k); const d = height / (2 * TAN * view.k);
    camera.position.set(view.x, d * Math.sin(elev), view.z + d * Math.cos(elev)); camera.lookAt(view.x, 0, view.z); camera.near = d * 0.35; camera.far = d * 3 + 400; camera.aspect = width / height; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    land.look(view.k, 0.62 * Math.tan(elev) * 0.42);
    // how much of the ground is in sight
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [a, b] of [[0, 0], [width, 0], [0, height], [width, height]]) { const p = flat(a, b); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.z); y1 = Math.max(y1, p.z); }
    const my = 10 / Math.tan(elev) + 2; y1 += my; x0 -= 3; x1 += 3; y0 -= 2;
    U.uRect.value.set(x0, y0, x1 - x0, y1 - y0);
    const cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx, 0, cz).addScaledVector(SUN, r + 60); sun.target.updateMatrixWorld();
    const s = sun.shadow?.camera; if (s) { s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 2 * r + 120; s.updateProjectionMatrix(); }
    dirty = true; onView();
  }
  /** Where the line of sight through a point of the screen meets a level. */
  function flat(px, py, y = 0) { ray.set((px / width) * 2 - 1, 1 - (py / height) * 2, 0.5).unproject(camera).sub(camera.position); const t = (y - camera.position.y) / Math.min(-1e-4, ray.y); return { x: camera.position.x + ray.x * t, z: camera.position.z + ray.z * t }; }
  /** Where it meets the ground. */
  function pick(px, py) { let y = 0, p = flat(px, py); for (let i = 0; i < 7; i++) { y += (land.heightAt(p.x, p.z) - y) * 0.8; p = flat(px, py, y); } return p; }
  const spot = new THREE.Vector3();
  function project(x, z, up = 0) { spot.set(x, land.heightAt(x, z) + up, z).project(camera); return { x: (spot.x + 1) / 2 * width, y: (1 - spot.y) / 2 * height }; }
  let ease = 0; // how far the picture has been lightened because this computer is slow with it (see tire)
  function resize() {
    width = Math.max(2, canvas.parentElement.clientWidth); height = Math.max(2, canvas.parentElement.clientHeight);
    const fine = PHONE ? sharpness(width, height) : 1; renderer.setPixelRatio(PHONE ? Math.max(0.85, fine * [1, 0.8, 0.8, 0.65][ease]) : Math.min(devicePixelRatio || 1, [low ? 1 : 1.75, 1, 1, 0.85][ease])); renderer.setSize(width, height, false);
    const f = low ? fine : 1.5, w = Math.min(3072, Math.round(width * f)), h = Math.min(2304, Math.round(height * f * 1.25));
    marks.setSize(w, h); signs.setSize(w, h); place();
  }

  // ---------- what is drawn on the ground ----------
  const target = () => new THREE.WebGLRenderTarget(16, 16, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType });
  const marks = target(), signs = target(); U.tMarks.value = marks.texture; U.tSigns.value = signs.texture; for (const t of [marks, signs]) t.texture.anisotropy = low ? 1 : 4;
  const lineU = { uRect: U.uRect, uTime: U.uTime, uK: { value: 1 }, uF: { value: low ? 0.67 : 1 } }, still = new THREE.OrthographicCamera(), markScene = new THREE.Scene(), signScene = new THREE.Scene();
  const roads = stripMesh(lineU, true), borders = stripMesh(lineU), titles = new THREE.Group(), orders = stripMesh(lineU); markScene.add(roads); signScene.add(borders, titles, orders);
  borders.renderOrder = 0; titles.renderOrder = 1; orders.renderOrder = 2;
  { // (red: road, green: water, blue: trodden earth)
    const s = new Strips(); for (const [w, line] of RIVERS) s.add(line.split(' ').map(Number), [0, 1, 0, 1], w * 0.24, { least: w * 0.62 });
    ROUTES.forEach((r, i) => { if (!r.sea) s.add(PATHS[i].pts.flatMap((p) => [p.x, p.y]), [1, 0, 0, 1], 0.17, { least: 0.75 }); });
    TOWNS.forEach((t) => s.ring(t.x, t.y, t.chief ? 2.6 : 2, [0, 0, 1, 0.55], t.chief ? 3 : 2.3, { style: 'glow' })); s.into(roads);
  }
  const lanes = []; ROUTES.forEach((r, i) => { if (r.sea) lanes.push({ r, pts: PATHS[i].pts.flatMap((p) => [p.x, p.y]), path: PATHS[i] }); });
  function drawBorders(state, mode) {
    const s = new Strips(), strong = mode !== 'land';
    for (const l of lanes) s.add(l.pts, [0.62, 0.78, 0.85, 0.2], 0.55, { style: 'dash' });
    for (const l of lines(state)) {
      if (l.kind === 'wild') s.add(l.pts, [0.03, 0.025, 0.02, 0.6], 0.8, { style: 'dash' });
      else if (l.kind === 'town') s.add(l.pts, [0.03, 0.022, 0.012, 0.55], 0.5, { style: 'dots' });
      else if (l.kind === 'inner') s.add(l.pts, [0.03, 0.022, 0.012, 0.72], 0.75);
      else if (l.kind !== 'coast') { // each side of a frontier wears its owner's colour, brightest at the line
        for (const [f, d] of [[l.f, l.side], [l.o, -l.side]]) { const c = col(FACTIONS[f].colour, strong ? 0.6 : 0.95).map((v, i) => (i < 3 ? v * 1.25 : v)); const w = f === PLAYER ? 7 : 5.5; s.add(d > 0 ? l.pts : flip(l.pts), c, w, { style: 'fade', off: w }); }
        s.add(l.pts, [0.02, 0.014, 0.008, 0.95], l.kind === 'front' ? 1.5 : 1); if (l.kind === 'front') s.add(l.pts, [0.95, 0.42, 0.16, 0.9], 0.3);
      }
    }
    s.into(borders);
    for (const m of titles.children) { m.material.uniforms.map.value.dispose(); m.geometry.dispose(); m.material.dispose(); } titles.clear();
    if (strong) for (const n of names(state)) titles.add(title(n));
  }
  const flip = (p) => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
  /** A power's name, written across its land. */
  function title(n) {
    const c = document.createElement('canvas'), h = 96, text = FACTIONS[n.f].name.toUpperCase(); c.height = h; c.width = Math.round(h * 1.5 * n.wide / n.size); const g = c.getContext('2d');
    g.font = `${h * 0.72}px Georgia, serif`; const room = c.width * 0.95; let gap = 0, w = g.measureText(text).width; gap = Math.max(0, (room - w) / Math.max(1, text.length - 1)); let x = (c.width - Math.min(room, w + gap * (text.length - 1))) / 2; const squeeze = Math.min(1, room / w);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; for (const ch of text) { g.save(); g.translate(x, h / 2); g.scale(squeeze, 1); g.fillText(ch, 0, 0); g.restore(); x += g.measureText(ch).width * squeeze + gap; }
    const t = new THREE.CanvasTexture(c), a = n.angle * RAD, co = Math.cos(a), si = Math.sin(a), hw = n.wide / 2, hh = n.size * 0.75, y = n.y - n.size * 0.35;
    const p = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].flatMap(([u, v]) => [n.x + co * u - si * v, y + si * u + co * v]), geo = new THREE.BufferGeometry(); geo.setAttribute('p', new THREE.Float32BufferAttribute(p, 2)); geo.setAttribute('t', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...lineU, map: { value: t } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec2 p, t; uniform vec4 uRect; varying vec2 vT; void main() { vT = t; gl_Position = vec4((p - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vT; void main() { float a = texture2D(map, vT).a, s = texture2D(map, vT + vec2(-0.002, 0.03)).a; gl_FragColor = vec4(vec3(1.0, 0.94, 0.8) * a * 0.86, max(a * 0.86, s * 0.6)); }' }));
    m.frustumCulled = false; return m;
  }

  // ---------- towns ----------
  await loadTownTextures(ASSETS); await tick();
  const models = new Map(), townGroup = new THREE.Group(), stand = new THREE.Matrix4(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0); scene.add(townGroup);
  let placed = [], townKey = '', townScale = 0;
  const swell = (k) => clamp((3.3 / k) ** 0.62, 1, 1.5); // small on the screen, a town is drawn a little larger than it should be
  function setTowns(list) { // { i, culture, size, walls }
    const key = list.map((t) => `${t.culture[0]}${t.size}${t.walls}`).join(); if (key === townKey) return; townKey = key;
    townGroup.clear(); placed = []; const by = new Map();
    for (const t of list) { const k = `${t.culture}:${t.size}:${t.walls}`; (by.get(k) || by.set(k, []).get(k)).push(t); }
    for (const [k, some] of by) {
      if (!models.has(k)) { const [c, s, w] = k.split(':'); models.set(k, miniatureTown(c, +s, +w)); }
      const meshes = models.get(k).children.map((m) => { const x = new THREE.InstancedMesh(m.geometry, m.material, some.length); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; townGroup.add(x); return x; });
      placed.push({ some, meshes });
    }
    townScale = 0; dirty = true; setFarms(list);
  }
  function scaleTowns() {
    const s = swell(view.k); if (Math.abs(s - townScale) < 0.01) return; townScale = s;
    for (const { some, meshes } of placed) some.forEach((t, n) => { const T = TOWNS[t.i], k = (TOWN_R[t.size] / [23, 29, 35][t.size]) * s * (T.chief ? 1 : 0.86); turn.setFromAxisAngle(UP, ((t.i * 37) % 50 - 25) * RAD); stand.compose(spot.set(T.x, T.ground - 0.05, T.y), turn, new THREE.Vector3(k, k, k)); for (const m of meshes) { m.setMatrixAt(n, stand); m.instanceMatrix.needsUpdate = true; } });
  }
  // the country round about: farms on the ploughland, more of them round a larger town
  const farmGroup = new THREE.Group(), farmModels = new Map(); let farmKey = ''; scene.add(farmGroup);
  function setFarms(list) {
    const key = list.map((t) => t.culture[0] + t.size).join(); if (key === farmKey) return; farmKey = key; farmGroup.clear(); const by = new Map(), all = [];
    for (const t of list) {
      const T = TOWNS[t.i], want = [3, 5, 7][t.size] * (low ? 0.5 : 1); let got = 0;
      for (let n = 0; n < 90 && got < want; n++) {
        const h = (a) => { const v = Math.sin(t.i * 91.7 + n * 37.3 + a * 12.9) * 43758.5; return v - Math.floor(v); }, a = h(1) * 6.283, r = TOWN_R[t.size] * 1.45 + 2 + h(2) * 15, x = T.x + Math.cos(a) * r, z = T.y + Math.sin(a) * r * 0.9;
        if (land.tilled(x, z) < 0.34 || TOWNS.some((o) => o !== T && Math.hypot(o.x - x, o.y - z) < 11) || all.some((o) => Math.hypot(o[0] - x, o[1] - z) < 3.6) || clearOf(x, z)) continue;
        got++; all.push([x, z]); const k = `${t.culture === 'barbarian' ? 'barbarian' : t.culture}:${n % 3}`; (by.get(k) || by.set(k, []).get(k)).push([x, z, a]);
      }
    }
    for (const [k, some] of by) { if (!farmModels.has(k)) { const [c, s] = k.split(':'); farmModels.set(k, miniatureFarm(c, +s)); }
      for (const m of farmModels.get(k).children) { const x = new THREE.InstancedMesh(m.geometry, m.material, some.length); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; some.forEach(([a, b, yaw], n) => { stand.compose(spot.set(a, land.heightAt(a, b) - 0.04, b), turn.setFromAxisAngle(UP, yaw), new THREE.Vector3(0.105, 0.105, 0.105)); x.setMatrixAt(n, stand); }); farmGroup.add(x); } }
  }
  /** Whether a road runs too near a point for anyone to have built there. */
  const roadCells = new Set(); PATHS.forEach((p, i) => { if (ROUTES[i].sea) return; for (let k = 1; k < p.pts.length; k++) { const a = p.pts[k - 1], b = p.pts[k], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)); for (let j = 0; j <= n; j++) roadCells.add(Math.round(a.x + ((b.x - a.x) * j) / n) * 2000 + Math.round(a.y + ((b.y - a.y) * j) / n)); } });
  const clearOf = (x, z) => { for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (roadCells.has((Math.round(x) + u) * 2000 + Math.round(z) + v)) return true; return false; };
  /** How far a town's walls stand from its middle, as things are now drawn. */
  const townRadius = (i, size) => TOWN_R[size] * swell(view.k) * (TOWNS[i].chief ? 1 : 0.86);

  // ---------- ships: a trader on every lane that is open ----------
  const ships = new THREE.InstancedMesh(shipGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), lanes.length); ships.frustumCulled = false; ships.castShadow = !low; scene.add(ships);
  { const c = new THREE.Color(); for (let i = 0; i < lanes.length; i++) ships.setColorAt(i, c.setRGB(1, 1, 1)); }
  const along = (path, d) => { const { pts, at } = path; let i = 1; while (i < pts.length - 1 && at[i] < d) i++; const f = clamp((d - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1); return [pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f]; };
  let open = () => true;
  function sail(time) {
    const s = 1.55 * swell(view.k), tilt = new THREE.Euler();
    lanes.forEach((l, i) => {
      const L = l.path.len, gap = Math.min(L * 0.3, 11), run = L - 2 * gap, u = ((time * 1.5 + i * 53) / run) % 2, there = u < 1, d = gap + run * (there ? u : 2 - u), [x, z] = along(l.path, d), [x2, z2] = along(l.path, clamp(d + (there ? 3 : -3), 0, L)), fade = open(l.r) ? Math.min(1, Math.min(u % 1, 1 - (u % 1)) * run / 4) : 0;
      tilt.set(Math.sin(time * 1.1 + i) * 0.05, Math.atan2(x2 - x, z2 - z), Math.sin(time * 0.8 + i * 2) * 0.07, 'YXZ'); stand.compose(spot.set(x, 0.02, z), turn.setFromEuler(tilt), new THREE.Vector3(1, 1, 1).multiplyScalar(Math.max(1e-4, s * fade))); ships.setMatrixAt(i, stand);
    });
    ships.instanceMatrix.needsUpdate = true;
  }

  // ---------- armies ----------
  // a besieger's tents, and the smoke over a town that is shut in
  const tentGeo = new THREE.BufferGeometry(); tentGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1.3, 0, 1.15, -1.3, 0, 1.15, 1.3, -1, 0, -1.3, 0, 1.15, 1.3, -1, 0, 1.3, 1, 0, 1.3, 0, 1.15, 1.3, 0, 1.15, -1.3, 1, 0, 1.3, 0, 1.15, -1.3, 1, 0, -1.3, -1, 0, 1.3, 0, 1.15, 1.3, 1, 0, 1.3, 1, 0, -1.3, 0, 1.15, -1.3, -1, 0, -1.3], 3)); tentGeo.computeVertexNormals(); tentGeo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 0.5, 0.5, 0.3, 0.3].flatMap((v) => [v, v, v, v, v, v, v, v, v]), 3));
  const tents = new THREE.InstancedMesh(tentGeo, new THREE.MeshStandardMaterial({ color: 0xc2a06a, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 96); tents.castShadow = tents.receiveShadow = true; tents.frustumCulled = false; tents.count = 0; scene.add(tents);
  const PUFFS = 14, smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2b2622, transparent: true, depthWrite: false, opacity: 0.95 }), 24 * PUFFS); smoke.frustumCulled = false; smoke.count = 0; smoke.renderOrder = 5; scene.add(smoke);
  { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 3 + (i % 7) * 2.2, x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r, q = g.createRadialGradient(x, y, 0, x, y, 15); q.addColorStop(0, 'rgba(255,255,255,0.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } smoke.material.map = new THREE.CanvasTexture(c); }
  let burning = [];
  function camp(time) {
    let n = 0; const S = figureScale();
    for (const a of armies) { if (!a.camp) continue; for (let i = 0; i < 4 && n < 96; i++) { const x = a.x - Math.sign(a.camp.x - a.x || 1) * S * (0.9 + (i >> 1) * 0.95), z = a.z + (i % 2 ? 0.75 : -0.65) * S; stand.compose(spot.set(x, land.heightAt(x, z), z), turn.setFromAxisAngle(UP, Math.PI / 2 + (i - 1.5) * 0.12), new THREE.Vector3(S * 0.3, S * 0.3, S * 0.3)); tents.setMatrixAt(n++, stand); } }
    if (tents.count !== n) tents.count = n; tents.instanceMatrix.needsUpdate = true;
    n = 0; for (const b of burning.slice(0, 24)) for (let i = 0; i < PUFFS; i++) { const u = (time * 0.07 + i / PUFFS + b.x * 0.13) % 1, s = (1.2 + u * 5.5) * Math.min(1, u * 8) * Math.min(1, (1 - u) * 2.2); stand.compose(spot.set(b.x + u * 5 + Math.sin(i * 5 + time * 0.3) * 0.5 * u + ((i % 3) - 1) * 1.6, b.y + 1 + u * 11, b.z + ((i % 2) - 0.5) * 2), camera.quaternion, new THREE.Vector3(s, s, s)); smoke.setMatrixAt(n++, stand); }
    smoke.count = n; smoke.instanceMatrix.needsUpdate = true;
  }
  let armies = [], figures = null, powers = new Set();
  const figureScale = () => 3.5 * (5 / view.k) ** 0.52;
  const ready = (async () => { const { loadFigures } = await import('./figures.js'); await tick(); const F = await loadFigures(tick); await F.muster([...powers]); scene.add(F.group); figures = F; dirty = true; })().catch((e) => console.warn('no figures', e));

  // ---------- drawing ----------
  let running = false, frame = 0, last = 0, clock = 0, drew = 0, drawn = 0, livelines = false;
  function draw(now) {
    clock += Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; U.uTime.value = fast ? 5 : clock;
    lineU.uK.value = signs.width / U.uRect.value.z; scaleTowns(); sail(U.uTime.value); camp(U.uTime.value); farmGroup.visible = view.k > 2.6;
    if (figures) figures.draw(armies, figureScale(), land.heightAt, U.uTime.value, camera);
    renderer.info.reset(); const old = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearAlpha(0); renderer.setClearColor(0x000000, 0);
    if (dirty || drew === 0) { renderer.setRenderTarget(marks); renderer.clear(); renderer.render(markScene, still); }
    if (dirty || livelines || drew === 0) { renderer.setRenderTarget(signs); renderer.clear(); renderer.render(signScene, still); }
    if (dirty || armies.some((a) => a.walk) || drawn++ % (ease > 1 ? 40 : 6) === 0) renderer.shadowMap.needsUpdate = true; // (while nothing moves but sails and grass, the shadows need not be drawn every time)
    renderer.setRenderTarget(null); renderer.toneMapping = old; renderer.setClearColor(0x14181a, 1); renderer.render(scene, camera);
    dirty = false; drew = now;
  }
  // A computer that takes long over a picture is given a lighter one, a step at a time: fewer points, then fewer trees and still shadows, then little movement. (?q=high in the address keeps it as it is.)
  const keep = new URLSearchParams(location.search).get('q') === 'high'; let was = 0, slow = 0, counted = 0;
  function tire(now) {
    const took = now - was; if (!was || took > 9000) return; slow = counted ? slow * 0.85 + took * 0.15 : took;
    if (++counted < (slow > 200 ? 3 : 14) || slow < 58 || ease > 2 || keep) return; ease++; counted = 0; if (ease > 1) land.thin = 0.45; resize();
  }
  function loop(now) {
    if (!running) return; frame = requestAnimationFrame(loop); if (document.hidden) { was = 0; return; }
    // while nothing is being moved about, thirty pictures a second will do (and in the lighter picture, twelve)
    if (dirty || (!fast && now - drew > (armies.some((a) => a.walk) ? 15 : ease > 2 ? 400 : low ? 80 : 32))) { draw(now); tire(now); was = now; } else was = 0;
  }

  const api = {
    view, land, camera, renderer, ready, project, pick, flat, townRadius, figureScale, resize,
    get least() { return least; }, set foot(v) { foot = v; }, get width() { return width; }, get height() { return height; }, get tris() { return renderer.info.render.triangles; }, get calls() { return renderer.info.render.calls; },
    set(x, z, k = view.k) { view.x = x; view.z = z; view.k = k; place(); },
    /** Brings a point of the ground back under a point of the screen, at a new zoom. */
    hold(p, px, py, k = view.k) { view.k = clamp(k, least, 15); place(); for (let i = 0; i < 2; i++) { const q = flat(px, py); view.x += p.x - q.x; view.z += p.z - q.z; place(); } },
    start() { if (!running) { running = true; last = performance.now(); dirty = true; frame = requestAnimationFrame(loop); } }, stop() { running = false; cancelAnimationFrame(frame); },
    drawNow() { dirty = true; draw(performance.now()); },
    /** The land by whose it is, and the season. */
    paint(state, mode) { const px = wash4(state, mode); if (px) land.setTint(px.slice()); const n = news(state); if (n) land.setMist(n.px, n.w, n.h); drawBorders(state, mode); U.uMode.value = mode === 'land' ? 0 : 1; land.woods.visible = mode === 'land'; // (the coloured maps are to be read, and trees would stand on the writing)
      open = (r) => state.rel[state.towns[r.a].owner]?.[state.towns[r.b].owner] !== 'war'; dirty = true; },
    season(q) { U.uYear.value = q; sun.color.set([0xfff0d6, 0xffeecb, 0xffdcae, 0xe6ecf6][q]); sun.intensity = [3.0, 3.25, 2.9, 2.5][q]; sky.intensity = [1.15, 1.1, 1.05, 1.35][q]; dirty = true; },
    setTowns,
    /** Towns under siege: smoke stands over them. */
    setSieges(list) { burning = list.map((i) => ({ x: TOWNS[i].x, y: TOWNS[i].ground, z: TOWNS[i].y })); dirty = true; },
    /** list: see figures.js. Those of a power not seen before are got ready first. */
    setArmies(list) { armies = list; const fresh = [...new Set(list.map((a) => a.f))].filter((f) => !powers.has(f)); fresh.forEach((f) => powers.add(f)); if (fresh.length && figures) figures.muster(fresh).then(() => { dirty = true; }); dirty = true; },
    /** Orders and rings: draw(strips) puts them in; col, GOLD and the styles are there for its use. live: whether any of them moves. */
    setSigns(fill, live) { const s = new Strips(); fill(s); s.into(orders); livelines = live; dirty = true; },
  };
  return api;
}
export { col, GOLD };
/** The outline of a town's territory, as strips for setSigns. */
export function outline(s, state, t, colour, w) { for (const l of lines(state)) if (l.a === t || l.b === t) { const inside = l.a === t ? l.side : -l.side, p = inside > 0 ? l.pts : l.pts.flatMap((_, i, a) => (i % 2 ? [] : [a[a.length - 2 - i], a[a.length - 1 - i]])); s.add(p, colour, w, { style: 'fade', off: w }); s.add(p, colour, 0.9); } }
