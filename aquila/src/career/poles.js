// The enemy's standards, as they stand in his hall: the same things that were carried on the field (see soldier/kit.js), sorted into the stuffs
// that a place is built of.
import * as THREE from 'three';
import { MeshBuilder } from '../soldier/meshbuilder.js';
import { standard } from '../soldier/kit.js';
import { TILES } from '../soldier/atlas.js';

const CELL = Object.fromEntries(Object.entries(TILES).map(([k, [c, r]]) => [c + ',' + r, k])), made = new Map();
/** One kind of standard ('eagle', 'boar' or 'disc') as plain shapes: [[stuff, shape]...]. y runs up the staff from the grip; stuff is 'bronze', 'wood', 'steel', 'cloth' (of their colour) or 'thread'. */
export function poleParts(kind) {
  if (made.has(kind)) return made.get(kind);
  const mb = new MeshBuilder({ boneIndex: { hand_l: 0 } }), out = {}; standard(mb, new THREE.Matrix4(), 'hand_l', kind);
  for (let i = 0; i < mb.idx.length; i += 3) {
    const a = mb.idx[i], tile = CELL[Math.min(3, Math.floor(mb.uv[a * 2] * 4)) + ',' + Math.min(3, Math.floor((1 - mb.uv[a * 2 + 1]) * 4))] || 'wood', dyed = mb.tint[a * 3] + mb.tint[a * 3 + 1] > 0, stuff = tile === 'cloth' ? (dyed ? 'cloth' : 'thread') : tile, o = (out[stuff] ||= { p: [], n: [], u: [] });
    for (const v of [a, mb.idx[i + 1], mb.idx[i + 2]]) { o.p.push(mb.pos[v * 3], mb.pos[v * 3 + 1], mb.pos[v * 3 + 2]); o.n.push(mb.nor[v * 3], mb.nor[v * 3 + 1], mb.nor[v * 3 + 2]); o.u.push(mb.uv[v * 2], mb.uv[v * 2 + 1]); }
  }
  const list = Object.entries(out).map(([stuff, o]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return [stuff, g]; });
  made.set(kind, list); return list;
}
