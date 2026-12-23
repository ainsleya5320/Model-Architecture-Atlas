// Reads MakeHuman's public-domain body (as packed in the npm package ara3d-data, CC0) from assets-src/npm/ara/x.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const DIR = 'assets-src/npm/ara/x/package/assets/';
const KINDS = { Uint8Array, Uint16Array, Uint32Array, Float32Array };

/** One .pack file: a line of JSON, then its arrays one after another. */
export function readPack(file) {
  const b = gunzipSync(readFileSync(DIR + file)), n = b.readUInt32LE(4), { meta, arrays } = JSON.parse(b.subarray(8, 8 + n).toString());
  const data = b.subarray(8 + n), out = { meta };
  for (const a of arrays) { const T = KINDS[a.type], bytes = data.subarray(a.offset, a.offset + a.length * T.BYTES_PER_ELEMENT); out[a.name] = new T(new Uint8Array(bytes).buffer); }
  return out;
}

let base, targets;
/** The body's points with these shape targets mixed in: { 'chin/chin-width-incr': 0.4, … }. In MakeHuman's own space (decimetres, y up). */
export function shape(mix) {
  base ??= readPack('base.pack'); targets ??= readPack('targets.pack');
  const P = Float32Array.from(base.positions), T = targets;
  const s16 = (lo, hi, i) => ((lo[i] | (hi[i] << 8)) << 16) >> 16;
  for (const [name, w] of Object.entries(mix)) {
    const t = T.meta.targets[name]; if (!t) throw new Error('no target ' + name);
    // point numbers and offsets alike are written as the difference from the one before
    let at = 0, x = 0, y = 0, z = 0; const [from, n, unit] = t;
    for (let i = from; i < from + n; i++) {
      at += T.idx[i]; x += s16(T.xlo, T.xhi, i); y += s16(T.ylo, T.yhi, i); z += s16(T.zlo, T.zhi, i);
      P[at * 3] += x * unit * w; P[at * 3 + 1] += y * unit * w; P[at * 3 + 2] += z * unit * w;
    }
  }
  return P;
}
export const baseMesh = () => (base ??= readPack('base.pack'));
/** Where a joint lies in a shaped body: the middle of the little cube of points that marks it. */
export function joint(P, name) {
  const at = [0, 0, 0], ids = baseMesh().meta.joints[name]; if (!ids) throw new Error('no joint ' + name);
  for (const i of ids) for (let k = 0; k < 3; k++) at[k] += P[i * 3 + k] / ids.length;
  return at;
}
/** Something that is worn on the body (eyes, hair, brows): its points follow the body's. */
export function worn(P, pack) {
  const { refs, weights, offsets, meta } = pack, n = meta.vertexCount, out = new Float32Array(n * 3);
  const size = meta.scale.map(([a, b, d], k) => Math.abs(P[a * 3 + k] - P[b * 3 + k]) / d);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { let v = offsets[i * 3 + k] * size[k]; for (let c = 0; c < 3; c++) v += P[refs[i * 3 + c] * 3 + k] * weights[i * 3 + c]; out[i * 3 + k] = v; }
  return out;
}
