// base.mjs out key=value,... : a shaped head with its eyes, for fitting
import { shape, readPack, worn } from '../makehuman.mjs'; import { writeFileSync } from 'node:fs';
const [out, mix] = process.argv.slice(2), P = shape(JSON.parse(mix)); writeFileSync(out + '.f32', Buffer.from(P.buffer)); const p = readPack('proxies/eyes_low-poly.pack'), e = worn(P, p); writeFileSync(out + '.eyes.f32', Buffer.from(e.buffer));
let f = [], at = 0; for (const n of p.faceSizes) { const c = p.faceVerts.slice(at, at + 4); f.push(c[0], c[1], c[2]); if (n === 4 && c[3] !== c[2] && c[3] !== c[0]) f.push(c[0], c[2], c[3]); at += n === 3 && p.faceVerts.length === p.faceSizes.length * 4 ? 4 : n; } writeFileSync(out + '.eyetri.u32', Buffer.from(Uint32Array.from(f).buffer));
