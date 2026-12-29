// More ways to strike, take a blow on the shield, flinch, stagger, shift the feet and fall: clips made beforehand by tools/build-moves.mjs, read here.
import * as THREE from 'three';
import { bytes } from '../bytes.js';

/** { name: clip } from the packed file: per frame the turn of each bone and the place of the hips, 16 bits to a number. */
export function unpackMoves(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), size = dv.getUint32(0, true), about = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + size))), W = about.bones.length * 4 + 3, out = {}, base = 4 + size;
  const num = (i) => dv.getInt16(base + i * 2, true);
  for (const [name, c] of Object.entries(about.clips)) {
    const times = Float32Array.from({ length: c.n }, (_, i) => (i / (c.n - 1)) * c.duration), tracks = about.bones.map((bone, k) => { const v = new Float32Array(c.n * 4); for (let i = 0; i < c.n; i++) for (let j = 0; j < 4; j++) v[i * 4 + j] = num((c.at + i) * W + k * 4 + j) / 32767; return new THREE.QuaternionKeyframeTrack(bone + '.quaternion', times, v); });
    const x = new Float32Array(c.n * 3); for (let i = 0; i < c.n; i++) for (let j = 0; j < 3; j++) x[i * 3 + j] = num((c.at + i) * W + about.bones.length * 4 + j) / 10000;
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, x));
    const { at, n, ...data } = c; out[name] = new THREE.AnimationClip(name, c.duration, tracks); out[name].userData = { ...data, name };
  }
  return out;
}
export const loadMoves = async (url) => unpackMoves(await bytes(url));
