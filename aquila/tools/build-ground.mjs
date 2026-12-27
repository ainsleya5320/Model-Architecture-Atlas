// Boils scanned rocks, a stump and a fallen trunk (CC0, Poly Haven) down to pieces light enough to strew about a battlefield:
//   ground.bin        their points: place (3 floats), which way each faces (3 signed bytes and a spare), place on the sheet (2 shorts)
//   ground.json       where each piece's points and triangles lie in it, and how big it is
//   ground_col.webp   ground_nor.webp   one sheet of their colours and relief
// usage: node tools/build-ground.mjs   (sources in assets-src/ground/<name>/)
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { MeshoptSimplifier as S } from 'meshoptimizer';
const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, 'assets-src/ground'), OUT = path.join(ROOT, 'src/assets');
// name, node, triangles to keep, and how deep it sits (part of its height below the ground)
const PIECES = [
  ['boulder', 'boulder_01', null, 620, 0.1], ['crag1', 'rock_moss_set_01', 'rock_moss_set_01_rock01', 420, 0.44], ['crag2', 'rock_moss_set_01', 'rock_moss_set_01_rock02', 420, 0.4], ['crag3', 'rock_moss_set_01', 'rock_moss_set_01_rock03', 320, 0.4],
  ['crag4', 'rock_moss_set_01', 'rock_moss_set_01_rock04', 420, 0.4], ['crag5', 'rock_moss_set_01', 'rock_moss_set_01_rock05', 420, 0.46], ['crag6', 'rock_moss_set_01', 'rock_moss_set_01_rock06', 420, 0.42], ['cobble', 'rock_07', null, 130, 0.25],
  ['trunk', 'dead_tree_trunk', null, 520, 0.08], ['stump', 'tree_stump_01', null, 620, 0.34],
];
const CELL = { rock_moss_set_01: [0, 0, 1024], boulder_01: [1024, 0, 512], rock_07: [1536, 0, 512], dead_tree_trunk: [1024, 512, 512], tree_stump_01: [1536, 512, 512] }, WIDE = 2048, TALL = 1024;
await S.ready;
const blobs = [], info = {}; let at = 0;
const push = (typed) => { const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), pad = (4 - (b.length % 4)) % 4, o = at; blobs.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
for (const [id, name, node, keep, sunk] of PIECES) {
  const g = JSON.parse(fs.readFileSync(path.join(SRC, name, name + '.gltf'))), bin = g.buffers.map((b) => fs.readFileSync(path.join(SRC, name, path.basename(b.uri))));
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || n * T.BYTES_PER_ELEMENT, b = bin[v.buffer], out = new T(a.count * n); for (let k = 0; k < a.count; k++) { const s = b.subarray(o + k * step, o + k * step + n * T.BYTES_PER_ELEMENT); out.set(new T(new Uint8Array(s).buffer), k * n); } return out; };
  const nd = g.nodes.find((n) => n.mesh !== undefined && (!node || n.name === node)), pr = g.meshes[nd.mesh].primitives[0], P = read(pr.attributes.POSITION), N = read(pr.attributes.NORMAL), U = read(pr.attributes.TEXCOORD_0), I = new Uint32Array(read(pr.indices));
  let [tri, err] = S.simplifyWithAttributes(I, P, 3, U, 2, [0.6, 0.6], null, keep * 3, 0.2, []); if (tri.length > keep * 3.6) [tri, err] = S.simplifyWithAttributes(I, P, 3, U, 2, [0.6, 0.6], null, keep * 3, 0.3, ['Permissive']); // (a scan broken into flat facets)
  const map = new Map(), order = []; for (const i of tri) if (!map.has(i)) { map.set(i, order.length); order.push(i); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of order) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  const c = [(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * sunk, (lo[2] + hi[2]) / 2], size = Math.max(hi[0] - lo[0], hi[2] - lo[2]); // one across, its middle at nought, its foot in the ground
  const [cx, cy, cs] = CELL[name], pos = new Float32Array(order.length * 3), nor = new Int8Array(order.length * 4), uv = new Uint16Array(order.length * 2); let out = 0;
  order.forEach((i, j) => { for (let k = 0; k < 3; k++) { pos[j * 3 + k] = (P[i * 3 + k] - c[k]) / size; nor[j * 4 + k] = Math.round(N[i * 3 + k] * 127); }
    let u = U[i * 2], v = U[i * 2 + 1]; if (u < -0.001 || u > 1.001 || v < -0.001 || v > 1.001) out++; u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v));
    uv[j * 2] = Math.round((cx + 2 + u * (cs - 4)) / WIDE * 65535); uv[j * 2 + 1] = Math.round((cy + 2 + v * (cs - 4)) / TALL * 65535); });
  info[id] = { n: order.length, t: tri.length / 3, pos: push(pos), nor: push(nor), uv: push(uv), idx: push(Uint16Array.from(tri, (i) => map.get(i))), high: +((hi[1] - c[1]) / size).toFixed(3), metres: +size.toFixed(2) };
  console.log(id, info[id].t, 'triangles', order.length, 'points', 'error', err.toFixed(4), out ? `${out} points off the sheet` : '');
}
fs.writeFileSync(path.join(OUT, 'ground.bin'), Buffer.concat(blobs)); fs.writeFileSync(path.join(OUT, 'ground.json'), JSON.stringify(info));
for (const [kind, file, quality] of [['diff', 'ground_col.webp', 80], ['nor_gl', 'ground_nor.webp', 82]]) {
  const parts = await Promise.all(Object.entries(CELL).map(async ([n, [x, y, s]]) => { let im = sharp(path.join(SRC, n, 'textures', `${n}_${kind}_1k.jpg`)).resize(s, s, { kernel: 'lanczos3' }); return { input: await im.png().toBuffer(), left: x, top: y }; }));
  const r = await sharp({ create: { width: WIDE, height: TALL, channels: 3, background: '#777' } }).composite(parts).webp({ quality }).toFile(path.join(OUT, file)); console.log(file, Math.round(r.size / 1024) + ' KB');
}
console.log('ground.bin', Math.round(at / 1024) + ' KB');
