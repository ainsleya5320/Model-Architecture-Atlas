import { readPack, shape, baseMesh } from '../makehuman.mjs';
import { writeFileSync } from 'node:fs';
const T = readPack('targets.pack'), b = baseMesh(), out = process.argv[2];
const cats = {}; for (const k of Object.keys(T.meta.targets)) { const c = k.split('/')[0]; (cats[c] ||= []).push(k.slice(c.length + 1)); }
console.log(Object.entries(cats).map(([c, l]) => c + ' ' + l.length).join(', '));
const face = Object.keys(T.meta.targets).filter((k) => /^(head|forehead|eyebrows|eyes|nose|mouth|ears|chin|cheek|neck)\//.test(k) && !/asym/.test(k));
// a left and a right one are used together
const groups = new Map(); for (const k of face) { const g = k.replace(/\/(l|r)-/, '/'); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); }
const base = shape({}), n = 19158, names = [...groups.keys()], D = new Float32Array(names.length * n * 3);
names.forEach((g, i) => { const s = shape(Object.fromEntries(groups.get(g).map((k) => [k, 1]))); for (let j = 0; j < n * 3; j++) D[i * n * 3 + j] = s[j] - base[j]; });
writeFileSync(out + '/targets.f32', Buffer.from(D.buffer)); writeFileSync(out + '/faces.u32', Buffer.from(Uint32Array.from(b.faceVerts).buffer)); writeFileSync(out + '/faceuvs.u32', Buffer.from(Uint32Array.from(b.faceUVs).buffer)); writeFileSync(out + '/uvs.f32', Buffer.from(Float32Array.from(b.uvs).buffer));
writeFileSync(out + '/names.json', JSON.stringify({ names, groups: [...groups.values()], joints: Object.keys(b.meta.joints).slice(0, 80), n: b.positions.length / 3 }));
console.log(names.length, 'shapes', b.positions.length / 3, 'points', b.faceVerts.length / 4, 'faces'); console.log(names.join(' ').slice(0, 5000));
