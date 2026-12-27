// Photographs scanned trees (CC0, Poly Haven) into two sheets of sprites the battlefield can draw by the hundred:
//   trees_col.webp  colour, darkened where the crown shades itself, with the outline in alpha
//   trees_nor.webp  which way each leaf or bough faces, seen from the camera, so that the game's own sun can light it
// One row a tree, VIEWS pictures of it a row, going round it. usage: node tools/build-trees.mjs [trees | under]   (sources in assets-src/trees/<name>/ and assets-src/ground/<name>/)
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'src/assets');
const VIEWS = 8, SS = 2;
// Two sheets. trees: source, the node to use (or all), how tall it stands in the game (metres, least and most). under: what grows on the ground
// under and between them, each a clump put together from scanned plants [node, x, z, turn, scale], or from blades of our own.
const nettles = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, r = 0.034 * Math.sqrt(i); return [['nettle_plant_tall_a', 'nettle_plant_medium_a', 'nettle_plant_tall_b', 'nettle_plant_medium_b'][i % 4], Math.cos(a) * r, Math.sin(a) * r, i * 1.7, 1.15 - 0.02 * i]; });
const SETS = {
  trees: { src: 'trees', cell: 384, list: [['jacaranda_tree', null, 11, 16], ['tree_small_02', null, 7, 10], ['island_tree_02', null, 6, 9], ['searsia_lucida', 'searsia_lucida_a', 1.3, 2.8]] },
  under: { src: 'ground', cell: 256, list: [
    ['fern_02', [['fern_02_b', 0, 0, 0, 1], ['fern_02_c', 0.16, 0.08, 2, 0.95], ['fern_02_b', -0.12, 0.1, 4, 0.85], ['fern_02_c', -0.02, -0.14, 1, 0.9]], 0.5, 0.85],
    ['wild_rooibos_bush', [['wild_rooibos_bush_a', 0, 0, 0, 1], ['wild_rooibos_bush_b', 0.2, 0.1, 1.5, 0.95], ['wild_rooibos_bush_a', -0.2, 0.12, 3, 0.85], ['wild_rooibos_bush_c', 0.02, -0.22, 4.4, 1], ['wild_rooibos_bush_b', -0.12, -0.14, 2.2, 0.9]], 0.6, 1.15],
    ['searsia_burchellii', 'searsia_burchellii_medium', 1.1, 2.2], ['nettle_plant', nettles, 0.45, 0.9],
    ['reeds', { blades: 150, spread: 0.17, lean: 0.22, wide: 0.011, heads: 0.08, tones: [[62, 74, 34], [96, 116, 52], [150, 148, 88]] }, 1.3, 2.2], ['tussock', { blades: 220, spread: 0.1, lean: 0.75, wide: 0.012, heads: 0, tones: [[88, 92, 46], [150, 142, 82], [196, 178, 116]] }, 0.35, 0.7],
  ] },
};
const outline = (name) => `assets-src/${FROM}/${name}/textures/${name}_alpha_1k.png`;
const SET = process.argv[2] || 'trees', { src: FROM, cell: CELL, list: TREES } = SETS[SET], TMP = path.join(ROOT, 'assets-src', FROM, 'out');

const page_ = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const DIRS = 16, GRID = 4, DEPTH = 1024;
// a clump of blades: each a bent, tapering strip; some carry a brown head
const tuft = ({ blades, spread, lean, wide, heads, tones }) => {
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, P = [], N = [], U = [], I = [], W = 8, H = 32, px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = y / (H - 1), k = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45, a = tones[t < 0.55 ? 0 : 1], b = tones[t < 0.55 ? 1 : 2], v = 0.72 + 0.08 * x, o = (y * W + x) * 4, dry = x === 7; for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, dry ? [70, 48, 30][c] : (a[c] + (b[c] - a[c]) * k) * v); px[o + 3] = 255; }
  const map = new THREE.DataTexture(px, W, H); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.needsUpdate = true;
  const strip = (at, w, col) => { const n = at.length - 1, o = P.length / 3; for (let i = 0; i <= n; i++) { const [p, side, nn] = at[i], ww = w(i / n); for (const e of [-1, 1]) { P.push(p.x + side.x * ww * e, p.y, p.z + side.z * ww * e); N.push(nn.x, nn.y, nn.z); U.push((col + 0.5) / W, 0.02 + 0.96 * i / n); } if (i) I.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2 + 1, o + i * 2 - 2, o + i * 2 + 1, o + i * 2); } };
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283, s = Math.sqrt(rnd()) * spread, h = 0.55 + 0.45 * rnd(), out = lean * (0.3 + rnd()) * (0.4 + s / spread), d = a + (rnd() - 0.5) * 1.6, face = rnd() * 6.283, side = new THREE.Vector3(Math.cos(face), 0, Math.sin(face)), at = [], head = rnd() < heads;
    for (let i = 0; i <= 6; i++) { const t = i / 6, bend = out * t * t * h; at.push([new THREE.Vector3(Math.cos(a) * s + Math.cos(d) * bend, h * t * (1 - 0.28 * out * t), Math.sin(a) * s + Math.sin(d) * bend), side, new THREE.Vector3(-Math.sin(face), 0.45, Math.cos(face)).normalize()]); }
    strip(at, (t) => wide * 0.5 * (1 - 0.9 * t ** 1.6), Math.floor(rnd() * 7));
    if (head) { const [p] = at[6]; for (const f of [0, 1.05, 2.1]) { const sd = new THREE.Vector3(Math.cos(f), 0, Math.sin(f)), nn = new THREE.Vector3(-Math.sin(f), 0.2, Math.cos(f)); strip([0, 1, 2, 3].map((i) => [new THREE.Vector3(p.x, p.y - 0.02 + i * 0.045, p.z), sd, nn]), (t) => 0.013 * Math.sin(0.35 + t * 2.5), 7); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map }));
};
window.bake = async (url, only, VIEWS, CELL, SS, outline) => {
  const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), meshes = [];
  const gltf = only && only.blades ? { scene: new THREE.Group() } : await new GLTFLoader().loadAsync(url); gltf.scene.updateMatrixWorld(true);
  if (only && only.blades) meshes.push(tuft(only));
  else if (Array.isArray(only)) for (const [name, x, z, turn, k] of only) gltf.scene.traverse((o) => {
    if (!o.name.startsWith(name) || (o.parent && o.parent.name.startsWith(name))) return; const home = o.matrixWorld.clone().invert(), M = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(k, k, k)).setPosition(x, 0, z).multiply(home);
    o.traverse((q) => { if (q.isMesh) { const g = q.geometry.clone().applyMatrix4(M.clone().multiply(q.matrixWorld)); meshes.push(new THREE.Mesh(g, q.material)); } });
  });
  else gltf.scene.traverse((o) => { if (!o.isMesh) return; let n = o, ok = !only; while (n) { if (only && n.name.startsWith(only)) ok = true; n = n.parent; } if (ok) meshes.push(o); });
  // (some scans keep the outlines of their leaves in a picture of their own)
  if (outline) { const L = new THREE.ImageLoader(), a = await L.loadAsync(outline); for (const m of new Set(meshes.map((q) => q.material))) { if (!(m.alphaTest > 0 || m.transparent) || !m.map) continue; const c = document.createElement('canvas'), S = c.width = c.height = 1024, g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0, S, S); const A = g.getImageData(0, 0, S, S).data; g.drawImage(m.map.image, 0, 0, S, S); const D = g.getImageData(0, 0, S, S); for (let i = 0; i < D.data.length; i += 4) D.data[i + 3] = A[i]; const t = new THREE.DataTexture(new Uint8Array(D.data.buffer), S, S); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; m.map = t; } }
  const box = new THREE.Box3(), base = new THREE.Vector3();
  for (const m of meshes) { m.geometry.applyMatrix4(m.matrixWorld); m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); }
  // the trunk's foot is what stands on the spot
  let fx = 0, fz = 0, fn = 0; const H = box.max.y - Math.max(0, box.min.y);
  for (const m of meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < 0.04 * H) { fx += P.getX(i); fz += P.getZ(i); fn++; } }
  base.set(fn ? fx / fn : 0, 0, fn ? fz / fn : 0);
  let rad = 0; for (const m of meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) rad = Math.max(rad, Math.hypot(P.getX(i) - base.x, P.getZ(i) - base.z)); }
  const size = Math.max(box.max.y, rad * 2) * 1.02, mid = new THREE.Vector3(base.x, box.max.y * 0.6, base.z), R = Math.max(rad, box.max.y * 0.62) * 1.05;
  // what each direction of the sky can see: depth maps in one sheet
  const sheet = new THREE.WebGLRenderTarget(DEPTH * GRID, DEPTH * GRID, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const V = 'varying vec2 vU; varying vec3 vN, vP; void main(){ vU = uv; vN = normal; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';
  const make = (frag, uniforms = {}) => meshes.map((m) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: V, uniforms: { map: { value: m.material.map }, alphaed: { value: m.material.transparent || m.material.alphaTest > 0 ? 1 : 0 }, ...uniforms }, fragmentShader: 'uniform sampler2D map; uniform float alphaed; varying vec2 vU; varying vec3 vN, vP;' + frag }));
  const put = (mats) => { scene.clear(); meshes.forEach((m, i) => { const q = new THREE.Mesh(m.geometry, mats[i]); q.frustumCulled = false; scene.add(q); }); };
  const mats = [], dirs = [];
  put(make('void main(){ if (alphaed > 0.5 && texture2D(map, vU).a < 0.4) discard; gl_FragColor = vec4(gl_FragCoord.z); }'));
  r.setRenderTarget(sheet); r.setClearColor(0xffffff, 1); r.clear();
  for (let i = 0; i < DIRS; i++) {
    const y = 0.12 + 0.86 * (i + 0.5) / DIRS, a = i * 2.39996, h = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h);
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, R * 4); cam.position.copy(mid).addScaledVector(d, R * 2); cam.lookAt(mid); cam.updateMatrixWorld();
    sheet.viewport.set((i % GRID) * DEPTH, Math.floor(i / GRID) * DEPTH, DEPTH, DEPTH); sheet.scissor.copy(sheet.viewport); sheet.scissorTest = true; r.setRenderTarget(sheet); r.render(scene, cam);
    mats.push(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); dirs.push(d);
  }
  const col = make('uniform sampler2D sheet; uniform mat4 M[16]; void main(){ vec4 t = texture2D(map, vU); if (alphaed > 0.5 && t.a < 0.4) discard; float v = 0.0; for (int i = 0; i < 16; i++) { vec3 q = (M[i] * vec4(vP, 1.0)).xyz * 0.5 + 0.5; vec2 c = (vec2(mod(float(i), 4.0), floor(float(i) / 4.0)) + clamp(q.xy, 0.002, 0.998)) / 4.0; v += smoothstep(-0.035, -0.004, texture2D(sheet, c).r - q.z); } v /= 16.0; gl_FragColor = vec4(pow(t.rgb, vec3(1.0 / 2.2)) * mix(0.34, 1.0, pow(v, 0.8)), 1.0); }', { sheet: { value: sheet.texture }, M: { value: mats } });
  // leaves are lit partly as leaves and partly as the rounded mass of the crown they belong to
  const nor = make('uniform vec3 mid; uniform mat3 toView; void main(){ if (alphaed > 0.5 && texture2D(map, vU).a < 0.4) discard; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 o = normalize(vP - mid + vec3(0.0, 0.001, 0.0)); n = normalize(mix(n, o, alphaed > 0.5 ? 0.5 : 0.15)); gl_FragColor = vec4(normalize(toView * n) * 0.5 + 0.5, 1.0); }', { mid: { value: mid.clone().setY(box.max.y * 0.5) }, toView: { value: new THREE.Matrix3() } });
  const N = CELL * SS, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true }), buf = new Uint8Array(N * N * 4), out = [];
  for (const [kind, mm] of [['col', col], ['nor', nor]]) { put(mm);
    for (let v = 0; v < VIEWS; v++) {
      const a = (v / VIEWS) * Math.PI * 2, cam = new THREE.OrthographicCamera(-size / 2, size / 2, size, 0, 0, R * 8); cam.position.set(base.x + Math.sin(a) * R * 4, 0, base.z + Math.cos(a) * R * 4); cam.lookAt(base.x, 0, base.z); cam.updateMatrixWorld();
      for (const m of nor) m.uniforms.toView.value.setFromMatrix4(cam.matrixWorldInverse);
      r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, N, N, buf);
      let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768)); out.push([kind, v, btoa(s)]);
    } }
  r.dispose(); return { size, height: box.max.y, out };
}; window.ready = true;</script>`;
const server = http.createServer((q, s) => {
  if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end(page_); return; }
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) { s.statusCode = 404; s.end(); return; }
  s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.on('listening', ok));
fs.mkdirSync(TMP, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const only = process.argv[3], info = [];
await Promise.all(TREES.map(async ([name, node, lo, hi], row) => {
  if (only && only !== name) return;
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300))); page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction('window.ready'); page.setDefaultTimeout(0);
  const t = Date.now(), got = await page.evaluate(([u, n, v, c, s, o]) => window.bake(u, n, v, c, s, o), [`/assets-src/${FROM}/${name}/${name}.gltf`, node, VIEWS, CELL, SS, fs.existsSync(path.join(ROOT, outline(name))) ? '/' + outline(name) : null]);
  for (const [kind, v, b64] of got.out) fs.writeFileSync(path.join(TMP, `${row}_${kind}_${v}.raw`), Buffer.from(b64, 'base64'));
  info[row] = { name, frame: +(got.size / got.height).toFixed(4), lo, hi }; console.log(name, ((Date.now() - t) / 1000).toFixed(0) + 's', JSON.stringify(info[row]));
  fs.writeFileSync(path.join(TMP, `${row}.json`), JSON.stringify(info[row])); await page.close();
}));
await browser.close(); server.close();
execFileSync('python3', ['-I', path.join(ROOT, 'tools/pack-trees.py'), TMP, OUT, String(TREES.length), String(VIEWS), String(CELL), String(SS), SET], { stdio: 'inherit' });
