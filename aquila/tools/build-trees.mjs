// Photographs scanned trees (CC0, Poly Haven) into two sheets of sprites the battlefield can draw by the hundred:
//   trees_col.webp  colour, darkened where the crown shades itself, with the outline in alpha
//   trees_nor.webp  which way each leaf or bough faces, seen from the camera, so that the game's own sun can light it
// One row a tree, VIEWS pictures of it a row, going round it. usage: node tools/build-trees.mjs   (sources in assets-src/trees/<name>/)
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'src/assets'), TMP = path.join(ROOT, 'assets-src/trees/out');
const VIEWS = 8, CELL = 384, SS = 2;
// source, the node to use (or all), how tall it stands in the game (metres, least and most)
const TREES = [['jacaranda_tree', null, 11, 16], ['tree_small_02', null, 7, 10], ['island_tree_02', null, 6, 9], ['searsia_lucida', 'searsia_lucida_a', 1.3, 2.8]];

const page_ = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const DIRS = 16, GRID = 4, DEPTH = 1024;
window.bake = async (url, only, VIEWS, CELL, SS) => {
  const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const gltf = await new GLTFLoader().loadAsync(url); gltf.scene.updateMatrixWorld(true);
  const scene = new THREE.Scene(), meshes = [];
  gltf.scene.traverse((o) => { if (!o.isMesh) return; let n = o, ok = !only; while (n) { if (only && n.name.startsWith(only)) ok = true; n = n.parent; } if (ok) meshes.push(o); });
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
const only = process.argv[2], info = [];
await Promise.all(TREES.map(async ([name, node, lo, hi], row) => {
  if (only && only !== name) return;
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300))); page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction('window.ready'); page.setDefaultTimeout(0);
  const t = Date.now(), got = await page.evaluate(([u, n, v, c, s]) => window.bake(u, n, v, c, s), [`/assets-src/trees/${name}/${name}.gltf`, node, VIEWS, CELL, SS]);
  for (const [kind, v, b64] of got.out) fs.writeFileSync(path.join(TMP, `${row}_${kind}_${v}.raw`), Buffer.from(b64, 'base64'));
  info[row] = { name, frame: +(got.size / got.height).toFixed(4), lo, hi }; console.log(name, ((Date.now() - t) / 1000).toFixed(0) + 's', JSON.stringify(info[row]));
  fs.writeFileSync(path.join(TMP, `${row}.json`), JSON.stringify(info[row])); await page.close();
}));
await browser.close(); server.close();
execFileSync('python3', ['-I', path.join(ROOT, 'tools/pack-trees.py'), TMP, OUT, String(TREES.length), String(VIEWS), String(CELL), String(SS)], { stdio: 'inherit' });
