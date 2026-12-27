// The stage behind the career's pages: one canvas on which a place is lit and peopled. It shows a scene's setting, plays the cut scenes,
// and lets him walk about his own house.
import { PHONE, sharpness } from '../phone.js';
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { load } from '../bytes.js';
import { ASSETS } from '../assets.js';
import { HDR, EXPOSURE, ATMO, AUX, unfilmic } from '../render/chunks.js';
import { Post } from '../render/post.js';
import { loadTreeMaps, plantTrees } from '../world/trees.js';
import { settings } from '../settings.js';
import { makePerson, loadCast, bakeCrowd } from './cast.js';
import { buildPlace } from './places.js';
import { jet, steam } from './spray.js';
import { ANCESTORS } from './villa.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
// ---------- light ----------
// sun: [direction, strength, colour]; sky: how much comes from all round, and its tint; dome: colours overhead and at the horizon, and how much of the photographed sky; stars
export const LIGHT = {
  day: { sun: [0.5, 0.72, 0.42], power: 3.6, sunCol: 0xfff0d6, sky: 0.8, top: 0x3f6fae, low: 0xb9c6d2, photo: 0.85, fog: 0.0035, haze: 0xaab2bb, glow: 0.25 },
  noon: { sun: [0.28, 0.9, 0.2], power: 3.9, sunCol: 0xfff4e0, sky: 0.85, top: 0x3a6cb0, low: 0xc2cdd6, photo: 0.8, fog: 0.003, haze: 0xb2b9c0, glow: 0.2 },
  dusk: { sun: [0.72, 0.24, 0.55], power: 3.5, sunCol: 0xffa35c, sky: 0.42, top: 0x34466e, low: 0xe0935c, photo: 0.25, fog: 0.007, haze: 0xc08a66, glow: 1.1 },
  dawn: { sun: [0.62, 0.13, -0.77], power: 2.5, sunCol: 0xffb487, sky: 0.36, top: 0x2f4468, low: 0xe5a681, photo: 0.15, fog: 0.012, haze: 0xa89a98, glow: 1.3 },
  grey: { sun: [0.4, 0.8, 0.3], power: 0.9, sunCol: 0xe6ecf2, sky: 0.85, top: 0x7d8792, low: 0xb4bac0, photo: 0.1, fog: 0.008, haze: 0x9ba1a7, glow: 0, grey: 0.8 },
  night: { sun: [-0.42, 0.72, 0.5], power: 0.34, sunCol: 0x9db8ff, sky: 0.045, top: 0x04070f, low: 0x141d2e, photo: 0, fog: 0.012, haze: 0x0c121d, glow: 0, stars: 1 },
};
const ROOMS = 16, U = { uRoomLo: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4()) }, uRoomHi: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4()) }, uRoomN: { value: 0 } };
/** Under a roof the sky's light comes only by the doors: this has a material know it. */
export function roofed(m) {
  if (!m || m.userData.roofed || !(m.isMeshStandardMaterial)) return m; m.userData.roofed = true; const own = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = function (s, r) {
    own?.call(m, s, r); Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uRoomLo[${ROOMS}], uRoomHi[${ROOMS}]; uniform int uRoomN;
      float roofShade(vec3 p) { float l = 1.0; for (int i = 0; i < ${ROOMS}; i++) { if (i >= uRoomN) break; vec3 a = p - uRoomLo[i].xyz, b = uRoomHi[i].xyz - p; float s = uRoomHi[i].w, d = min(min(min(a.x, b.x), min(a.z, b.z)), min(a.y, b.y)); if (d > -0.3) l = min(l, mix(1.0, uRoomLo[i].w, smoothstep(-0.3, s, d))); } return l; }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { float roof = roofShade((vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition); vec3 warm = mix(vec3(1.12, 0.98, 0.82), vec3(1.0), roof);
      #if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
        iblIrradiance *= roof * warm;
      #endif
      #if defined( RE_IndirectSpecular ) && defined( USE_ENVMAP )
        radiance *= roof * roof; clearcoatRadianceDim
      #endif
      }`.replace('clearcoatRadianceDim', ''));
  };
  m.customProgramCacheKey = () => 'roof ' + key + (own ? own.toString().length : ''); m.needsUpdate = true; return m;
}

function dome(tex) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { map: { value: tex }, top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, photo: { value: 0 }, stars: { value: 0 }, grey: { value: 0 }, sun: { value: V(0, 1, 0) }, glow: { value: new THREE.Color() }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${AUX}#include <display_pars_fragment>
      uniform sampler2D map; uniform vec3 top, low, sun, glow; uniform float photo, stars, grey, uTime; varying vec3 vDir;
      float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() { vec3 d = normalize(vDir); float y = max(0.0, d.y); vec3 c = mix(low, top, pow(y, 0.45));
        vec3 ph = texture2D(map, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.01, 0.99))).rgb; ph = mix(ph, vec3(dot(ph, vec3(0.3, 0.55, 0.15))), grey); c = mix(c, ph, photo * smoothstep(0.0, 0.12, d.y));
        float k = max(0.0, dot(d, sun)); c += glow * (0.25 * pow(k, 5.0) + 0.5 * pow(k, 60.0));
        if (stars > 0.0 && d.y > 0.0) { vec3 q = floor(d * 190.0); float s = h(q); vec3 f = fract(d * 190.0) - 0.5; c += stars * smoothstep(0.9965, 1.0, s) * smoothstep(0.35, 0.0, length(f)) * (0.5 + 0.5 * h(q + 1.0)) * smoothstep(0.02, 0.3, d.y); float mn = dot(d, sun); c += stars * (smoothstep(0.99935, 0.9995, mn) * vec3(0.95, 0.94, 0.86) + pow(max(0.0, mn), 260.0) * vec3(0.12, 0.14, 0.2)); }
        gl_FragColor = vec4(c, 1.0);
        #include <display_fragment>
        outAux = vec4(0.0); }` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), m); o.frustumCulled = false; o.renderOrder = -10; return o;
}
/** Lamp flames and braziers: teardrops that lick. */
function flames(list) {
  const pos = [], dat = []; list.forEach((f, i) => { const n = f.size > 0.1 ? 7 : 1; for (let k = 0; k < n; k++) { const a = k * 2.4, r = n > 1 ? f.size * 0.75 * Math.sqrt(k / n) : 0; pos.push(f.x + Math.cos(a) * r, f.y + (n > 1 ? f.size * (0.9 - k * 0.06) : f.size), f.z + Math.sin(a) * r); dat.push(f.size * (n > 1 ? 2.4 - k * 0.14 : 2.6), i * 1.7 + k * 2.3, n > 1 ? 1 : 0); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { scale: { value: 800 }, t: { value: 0 } },
    vertexShader: 'attribute vec3 dat; uniform float scale; varying vec2 vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = dat.yz; gl_Position = projectionMatrix * mv; gl_PointSize = min(700.0, dat.x * scale / -mv.z); }',
    fragmentShader: `${AUX} uniform float t; varying vec2 vD; float n1(float x) { return sin(x) * 0.6 + sin(x * 2.3 + 1.0) * 0.4; }
      void main() { vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y; float h = p.y * 0.5 + 0.5; p.x += n1(t * (7.0 + vD.y * 3.0) + vD.x - h * (3.0 + vD.y * 3.0)) * 0.22 * h * h * (1.0 + vD.y); float tall = 0.86 + 0.14 * n1(t * 9.0 + vD.x * 3.0), w = 0.42 * pow(clamp(h * 3.2, 0.0, 1.0), 0.6) * pow(clamp(1.0 - h / tall, 0.0, 1.0), 0.75); float d = 1.0 - smoothstep(w * 0.35, w + 0.02, abs(p.x)); d *= step(h, tall); float core = 1.0 - smoothstep(0.0, w * 0.6 + 0.01, abs(p.x)); vec3 c = mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.78, 0.36), core * (1.0 - h * 0.7)) * (1.6 + core * 2.6);
        float halo = exp(-dot(p, p) * 3.0) * 0.1; gl_FragColor = vec4(c * d * mix(1.0, 0.6, vD.y) + vec3(1.0, 0.5, 0.2) * halo, 1.0); outAux = vec4(0.0); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}
function ripples() { const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N), f = (x, y) => { let s = 0; for (let k = 1; k < 9; k++) { const a = k * 2.399, m = 1 + (k % 4) * 2; s += Math.sin(((Math.round(Math.cos(a) * m) * x + Math.round(Math.sin(a) * m) * y) / N) * TAU + k * 1.7) / (1 + k * 0.3); } return s; }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; d.data[o] = 128 + (f(x + 1, y) - f(x - 1, y)) * 160; d.data[o + 1] = 128 + (f(x, y + 1) - f(x, y - 1)) * 160; d.data[o + 2] = 255; d.data[o + 3] = 255; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

export async function createTheatre(canvas) {
  const LOW = !HDR, renderer = new THREE.WebGLRenderer({ canvas, antialias: LOW, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPOSURE; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.localClippingEnabled = true;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.08, 900), scene = new THREE.Scene(), sunDir = V(0, 1, 0), clock = { t: 0, last: 0 }, loader = new THREE.TextureLoader();
  const [hdr, skyTex, treeMaps] = await Promise.all([load(new RGBELoader().setDataType(THREE.FloatType), ASSETS.skyHdr), loader.loadAsync(ASSETS.sky), loadTreeMaps(), loadCast()]); skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.RepeatWrapping;
  hdr.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; pm.dispose(); hdr.dispose(); scene.fog = new THREE.FogExp2(0x999999, 0.004);
  const sky = dome(skyTex), sun = new THREE.DirectionalLight(0xffffff, 3), post = HDR ? new Post(renderer, { sun: sunDir }) : null, wave = ripples(), wind = { value: 0 }; scene.add(sky, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; if (post) post.blur = false;
  const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(0xffa050, 0, 10, 1.7); scene.add(l); return l; });
  const fill = new THREE.PointLight(0xffe9d0, 0, 11, 1.1); scene.add(fill); // a little light from beside the camera, so that nobody's face is lost
  // the lights of a portrait: one large and warm from beside the camera, one from behind to part him from what is behind him. They come up as the camera comes near.
  const key = new THREE.SpotLight(0xffffff, 0, 0, 0.3, 0.75, 0), rim = new THREE.SpotLight(0xffffff, 0, 0, 0.34, 0.8, 0); for (const l of [key, rim]) scene.add(l, l.target); key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035; key.shadow.radius = 5; key.shadow.camera.near = 0.6; key.shadow.camera.far = 7;
  const PORTRAIT = { day: [1.75, 0xffe6cc, 2.4, 0xdfeaff, 0.75], noon: [2.0, 0xfff0dc, 2.2, 0xe6eeff, 0.8], dusk: [1.9, 0xffc48c, 3.0, 0xff9a58, 0.7], dawn: [1.7, 0xffd2ac, 2.8, 0xffb48a, 0.7], grey: [1.9, 0xf3efe8, 1.8, 0xd5e2f2, 0.8], night: [1.25, 0xffb877, 0.9, 0x86a4ff, 0.8] };
  const facing = new THREE.Vector3(); let nearest = 99;
  let place = null, held = new Map(), people = [], extras = [], light = null, look = 'day', running = false, fade = null, still = 0, shot = null, walk = null, onFrame = null, frames = 0;
  const target = V(0, 1.4, 0);

  function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, most = 2.6e6, pr = (PHONE ? sharpness(w, h) : Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(most / (w * h)))) * api.scale; if (w === resize.w && h === resize.h && pr === resize.p) return; Object.assign(resize, { w, h, p: pr }); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post?.cut(); }
  function setLight(name, over = {}) {
    const L = light = { ...LIGHT[name], ...over }; look = name; sunDir.set(...L.sun).normalize(); sun.intensity = L.power; sun.color.set(L.sunCol); scene.environmentIntensity = L.sky; scene.fog.color.set(L.haze); if (HDR) unfilmic(scene.fog.color); scene.fog.density = L.fog;
    const c = new THREE.Color(L.sunCol), A = ATMO.value, u = sky.material.uniforms, k = HDR ? L.glow || 0 : 0; A.set([sunDir.x, sunDir.y, sunDir.z, 0.03, c.r * k * 0.5, c.g * k * 0.5, c.b * k * 0.5, L.grey || 0, 0, 0, 0, 0]); u.top.value.set(L.top); u.low.value.set(L.low); u.photo.value = L.photo; u.stars.value = L.stars || 0; u.grey.value = L.grey || 0; u.sun.value.copy(sunDir); u.glow.value.copy(c).multiplyScalar(L.stars ? 0 : L.glow || 0);
    scene.environmentRotation?.set(0, Math.atan2(sunDir.x, sunDir.z), 0);
  }
  /** Where the shadows are drawn: about this point, this far out. */
  function shadowsAbout(x, z, r) { const c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 160; c.updateProjectionMatrix(); } const q = r / 1024 * 4; sun.target.position.set(Math.round(x / q) * q, 0, Math.round(z / q) * q); sun.position.copy(sun.target.position).addScaledVector(sunDir, 80); sun.target.updateMatrixWorld(); }

  /** Sets the stage: { place, key, opts, light }. A place already standing is used again. */
  async function set(name, opts = {}, key = name) {
    if (place?.key === key) return place;
    let P = held.get(key);
    if (!P) {
      if (name === 'villa') for (const [k, p] of held) if (p.name === 'villa') { drop(p); held.delete(k); }
      while (held.size > 3) { const [k, p] = held.entries().next().value; drop(p); held.delete(k); }
      const S = await buildPlace(name, opts); P = { key, name, S, group: new THREE.Group(), people: [], ticks: [...S.ticks] }; P.group.add(S.group);
      if (S.flames.length) { const f = flames(S.flames); P.group.add(f); P.ticks.push((dt, t) => { f.material.uniforms.t.value = t; f.material.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); }); }
      for (const w of S.water || []) { const m = new THREE.MeshPhysicalMaterial({ color: w.color || 0x2c4a48, roughness: 0.07, metalness: 0, transparent: true, opacity: w.deep ? 1 : 0.72, normalMap: wave.clone(), normalScale: new THREE.Vector2(0.12, 0.12).multiplyScalar(w.rough || 1), envMapIntensity: 1.4 }); m.normalMap.repeat.set(w.w / (w.wave || 2), w.d / (w.wave || 2)); const o = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.d, w.deep ? 60 : 1, w.deep ? 60 : 1).rotateX(-Math.PI / 2), m); o.position.set(w.x, w.y, w.z); o.receiveShadow = true; P.group.add(o); P.ticks.push((dt, t) => m.normalMap.offset.set(t * 0.012 * (w.flow || 1), t * 0.02 * (w.flow || 1))); }
      if (S.trees?.length) P.group.add(plantTrees(treeMaps, S.trees, wind));
      if (S.crowd) { const g = await bakeCrowd(S.crowd, LOW ? 0.5 : 1); P.group.add(g); }
      for (const [f, at] of [[jet, S.jet], [steam, S.steam]]) if (at) { const q = f(at); P.group.add(q.o); P.ticks.push((dt, t) => { q.lit(0.15 + 0.85 * Math.min(1, light.sky + light.power * 0.08)); q.tick(dt, t, camera, renderer.domElement.height); }); }
      if (name === 'villa') for (const [i, id] of ['facundus', 'old1', 'rufinus'].entries()) { const p = await makePerson(id, 'tunic', {}), [x, y, z] = ANCESTORS[i], cut = new THREE.Plane(V(0, 1, 0), -(y - 0.04)); P.people.push(p); p.root.position.set(x, y - 0.04 - 1.475 * p.root.scale.y, z); p.root.rotation.y = Math.PI / 2; p.play('Idle_Loop', { fade: 0, at: 0.4 + i }); p.settle(); turnToStone(p, 'wax'); p.root.traverse((q) => { for (const m of [].concat(q.material || [])) { m.clippingPlanes = [cut]; m.clipShadows = true; } }); P.group.add(p.root); }
      for (const f of S.figures || []) { const p = await makePerson(f.id, f.dress, { ...f.opts }); P.people.push(p); p.root.position.set(f.x, f.y, f.z); p.root.rotation.y = f.ry || 0; p.root.scale.multiplyScalar(f.size || 1); p.play(f.clip || 'Idle_Loop', { fade: 0, at: f.at ?? 0.5 }); p.settle(); if (f.stone) turnToStone(p, f.stone); P.group.add(p.root); }
      P.group.traverse((o) => { for (const m of [].concat(o.material || [])) roofed(m); }); held.set(key, P); scene.add(P.group);
    } else { held.delete(key); held.set(key, P); }
    for (const q of held.values()) q.group.visible = q === P; place = P; const rooms = P.S.rooms || []; U.uRoomN.value = Math.min(ROOMS, rooms.length); rooms.slice(0, ROOMS).forEach((r, i) => { U.uRoomLo.value[i].set(...r.lo, r.level); U.uRoomHi.value[i].set(...r.hi, r.soft); }); post?.cut(); return P;
  }
  function drop(p) { for (const q of p.people) q.dispose(); p.group.traverse((o) => { if (o.isSkinnedMesh) return; o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (p.S.water?.length) for (const m of [].concat(o.material || [])) if (m.normalMap?.source === wave.source) m.normalMap.dispose(); }); scene.remove(p.group); }
  function clearPeople() { for (const p of people) p.dispose(); people = []; }
  /** Brings on the players: [{ id, dress, at: [x, z] or [x, y, z], turn, clip, mood, look, say, opts }]. */
  async function cast(list) {
    const fresh = await Promise.all(list.map(async (a) => { const p = await makePerson(a.id, a.dress || 'toga', a.opts || {}), q = a.at.length === 3 ? a.at : [a.at[0], 0, a.at[1]]; p.root.position.set(...q); p.root.rotation.y = a.turn || 0; p.name = a.name || a.id; p.info = a; p.close = a.close ?? (/Idle_(Loop|Talking|Fold)/.test(a.clip || 'Idle_Loop') ? 0.055 : 0); p.play(a.clip || 'Idle_Loop', { fade: 0, speed: a.speed || 0.9 }); p.face(a.mood ? (typeof a.mood === 'string' ? { [a.mood]: 0.8 } : a.mood) : {}); p.root.traverse((o) => { for (const m of [].concat(o.material || [])) roofed(m); }); return p; }));
    clearPeople(); people = fresh; for (const p of people) scene.add(p.root); for (const p of people) { const l = p.info.look; p.look(l === 'camera' ? camera.position : Array.isArray(l) ? V(...l) : l ? headOf(l) : null); } for (const p of people) p.settle(); return people;
  }
  const person = (n) => people.find((p) => p.name === n || p.id === n), headOf = (n) => { const p = person(n); return p ? p.root.position.clone().add(V(0, 1.68 * p.root.scale.y, 0)) : null; };
  /** Points the camera: { eye, at, fov, to: { eye, at, fov }, t: seconds it takes, ease }. */
  function frame(s) { shot = { ...s, age: 0 }; aim(0); post?.cut(); still = 0; }
  const A = V(0, 0, 0), B = V(0, 0, 0);
  function aim(dt) {
    if (!shot) return; shot.age += dt; const k0 = shot.to ? Math.min(1, shot.age / (shot.t || 8)) : 0, k = shot.ease === false ? k0 : k0 * k0 * (3 - 2 * k0), e = shot.eye, a = shot.at, E = shot.to?.eye || e, T = shot.to?.at || a, n = clock.t;
    A.set(e[0] + (E[0] - e[0]) * k, e[1] + (E[1] - e[1]) * k, e[2] + (E[2] - e[2]) * k); B.set(a[0] + (T[0] - a[0]) * k, a[1] + (T[1] - a[1]) * k, a[2] + (T[2] - a[2]) * k); const s = (shot.shake ?? 1) * A.distanceTo(B) * 0.0016; B.x += Math.sin(n * 0.53) * s; B.y += Math.sin(n * 0.71 + 1) * s; if (shot.rise !== false) { const f = shot.fov || 38, wide = shot.wide === false ? 1 : Math.max(1, 1.6 / camera.aspect); camera.fov = Math.min(75, (f + ((shot.to?.fov || f) - f) * k) * wide); camera.updateProjectionMatrix(); }
    camera.position.copy(A); if (shot.side && !(PHONE && innerHeight > innerWidth)) shift(shot.side * (PHONE ? 1.75 : 1)); // (held upright, the page is under the picture and not beside it)
    camera.lookAt(B);
  }
  /** Moves what is looked at off to one side of the picture, clear of a panel. */
  function shift(s) { const d = B.clone().sub(A), r = V(-d.z, 0, d.x).normalize().multiplyScalar(d.length() * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * s); B.sub(r); }
  const FILL = { villa: 2.6, curia: 2.6, camp: 2.2, river: 2.4, sea: 1.6, studio: 0, forum: 1.1, tribunal: 1.3, road: 1.3, arena: 0.8 };
  function fillIn() { const d = V(B.x - camera.position.x, 0, B.z - camera.position.z).normalize(); fill.position.copy(camera.position).addScaledVector(V(-d.z, 0, d.x), look === 'night' ? -0.9 : 0.7); fill.position.y += 0.35; const far = Math.min(6, camera.position.distanceTo(walk ? walk.at : B)); fill.intensity = (shot?.fill ?? FILL[place?.name] ?? 1) * (look === 'night' ? 0.42 : look === 'dusk' ? 0.8 : 1) * (0.35 + far * 0.42) * (walk ? 0.55 : 1); fill.color.set(look === 'night' ? 0xffc890 : 0xffecd8); }
  const H1 = V(0, 0, 0), H2 = V(0, 0, 0);
  function portrait() {
    const f = V(0, 0, 0); camera.getWorldDirection(f); let best = null, far = 9; for (const p of walk ? [] : people) { H1.copy(p.root.position); H1.y += 1.55 * p.root.scale.y; const d = H1.distanceTo(camera.position), side = H2.copy(H1).sub(camera.position).normalize().dot(f); if (side > 0.86 && d < far) { far = d; best = p; } }
    nearest = best ? far : 99; const k = best ? Math.min(1, Math.max(0, (6.2 - far) / 2.4)) * (shot?.key ?? 1) : 0; if (!k) { key.intensity = rim.intensity = 0; post?.focus(); return; }
    let n = 1; H1.copy(best.root.position); for (const p of people) if (p !== best && p.root.position.distanceTo(best.root.position) < 1.9 && camera.position.distanceTo(p.root.position) < 7) { H1.add(p.root.position); n++; } H1.divideScalar(n); H1.y += 1.36; const T = V(camera.position.x - H1.x, 0, camera.position.z - H1.z).normalize(), R = V(T.z, 0, -T.x), side = shot?.keySide || 1, L = PORTRAIT[look] || PORTRAIT.day, wide = 1 + (n - 1) * 0.35;
    key.position.copy(H1).addScaledVector(T, 2.1 * wide).addScaledVector(R, 1.7 * side * wide); key.position.y += 1.25; key.target.position.copy(H1); { const n1 = Math.max(0.4, key.position.distanceTo(H1) - 1.0), sc = key.shadow.camera; if (Math.abs(sc.near - n1) > 0.05) { sc.near = n1; sc.updateProjectionMatrix(); } } key.angle = 0.42; key.intensity = L[0] * k; key.color.set(L[1]); rim.position.copy(H1).addScaledVector(T, -2.3).addScaledVector(R, -0.95 * side); rim.position.y += 1.5; rim.target.position.copy(H1); rim.angle = 0.5; rim.intensity = L[2] * k; rim.color.set(L[3]); key.target.updateMatrixWorld(); rim.target.updateMatrixWorld();
    scene.environmentIntensity = light.sky * (1 - (1 - L[4]) * k); post?.focus(far, shot?.blur === false ? 0 : 0.011 * k);
  }
  function lampsNear(p, dt) { const L = place?.S.lamps || [], day = 1; const near = L.map((l) => [Math.hypot(l.x - p.x, l.z - p.z), l]).sort((a, b) => a[0] - b[0]).slice(0, lamps.length); lamps.forEach((o, i) => { const n = near[i]; if (!n) { o.intensity = 0; return; } const l = n[1], f = 0.86 + 0.1 * Math.sin(clock.t * 11 + l.x * 7) * Math.sin(clock.t * 7.3 + l.z * 3) + 0.05 * Math.sin(clock.t * 23 + l.x); o.position.set(l.x, l.y + 0.05, l.z); o.color.set(l.color); o.distance = l.reach; const far = near.length > lamps.length - 1 ? THREE.MathUtils.clamp((near[lamps.length - 1][0] - n[0]) / 3, i === lamps.length - 1 ? 0 : 0.0, 1) : 1; o.intensity = l.power * f * day * (i === lamps.length - 1 && L.length > lamps.length ? 0 : far > 0 ? Math.min(1, far + 0.25) : 0.25); }); }

  function step(now) {
    if (!running) return; requestAnimationFrame(step); const dt = Math.min(0.06, Math.max(0.001, (now - clock.last) / 1000)); clock.last = now; tick(dt); }
  function tick(dt) {
    clock.t += dt; wind.value = clock.t; resize(); walk?.step(dt); if (!walk) aim(dt); onFrame?.(dt);
    for (const p of people) { const l = p.info.look; if (l === 'camera') p.look(camera.position); p.update(dt); }
    for (const f of place?.ticks || []) f(dt, clock.t, camera);
    if (place) for (const f of (place.splits ||= (() => { const l = []; place.group.traverse((o) => { if (o.userData.split) l.push(o.userData.split); }); return l; })())) f(camera.position, camera.getWorldDirection(facing));
    sky.position.copy(camera.position); target.copy(walk ? walk.at : B); fillIn(); portrait(); if (key.intensity) fill.intensity *= 0.45; lampsNear(target, dt); const near = key.intensity > 0.5 && nearest < 3.6, r = near ? 5 : shot?.shadow || place?.S.shadow || (walk ? 14 : 16); shadowsAbout(near ? H1.x : target.x, near ? H1.z : target.z, r); // (a fine shadow for a man seen close)
    if (post) post.render(scene, camera, null, dt, false); else renderer.render(scene, camera); frames++;
  }

  const api = {
    scale: +(new URLSearchParams(location.search).get('stage') || 1), // (a test may ask for a coarser picture)
    scene, camera, renderer, set, cast, frame, setLight, person, headOf, LIGHT, tick,
    get people() { return people; }, get place() { return place; }, get frames() { return frames; }, get running() { return running; }, get walking() { return walk; },
    set onFrame(f) { onFrame = f; },
    start() { if (running) return; running = true; clock.last = performance.now(); requestAnimationFrame(step); }, stop() { running = false; },
    /** Puts someone on or takes him off without disturbing the rest. */
    async add(a) { const old = people; people = []; const [p] = await cast([a]); people = [...old, p]; return p; },
    clearPeople, cutTo: () => post?.cut(),
    /** Lets him walk: { who: a person already on, at, turn, onNear(spot) }. See walk.js. */
    set walk(w) { walk = w; if (!w) { camera.fov = 42; camera.updateProjectionMatrix(); } post?.cut(); }, V,
    forget(name) { for (const [k, p] of held) if (p.name === name && p !== place) { drop(p); held.delete(k); } },
  };
  setLight('day'); void extras; void fade; void still; void settings; return api;
}
const STONE = { marble: { color: 0xd8d0c0, roughness: 0.42 }, bronze: { color: 0x6b4a26, metalness: 0.85, roughness: 0.38 }, wax: { color: 0xc9b083, roughness: 0.5 } };
/** Makes a statue of someone. */
export function turnToStone(p, kind = 'marble') { const m = new THREE.MeshStandardMaterial(STONE[kind]); m.side = THREE.DoubleSide; p.root.traverse((o) => { if (o.material) { if ([].concat(o.material)[0].alphaTest > 0.2) { const k = [].concat(o.material)[0].clone(); k.color.set(STONE[kind].color).multiplyScalar(1.1); k.metalness = STONE[kind].metalness || 0; k.roughness = 0.5; k.onBeforeCompile = () => {}; k.map = null; o.visible = !!o.userData.hair; if (o.visible) o.material = m; } else o.material = m; } }); return p; }
