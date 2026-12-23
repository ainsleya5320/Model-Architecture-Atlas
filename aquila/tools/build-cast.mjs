// Makes src/assets/cast.bin: the people of the career, each with a head of his own. MakeHuman's body (public domain, see makehuman.mjs) is
// shaped into every one of them, laid over the game's skeleton, and all but head, throat, hands and feet is left out, because they are dressed.
// They share one skin mesh, and one mesh for each head of hair, so a person is only a list of points. Read by src/career/cast.js.
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { shape, readPack, worn } from './makehuman.mjs';
import { layBody, BONES } from './lay-body.mjs';

const TEX = 'assets-src/npm/ara/x/package/assets/textures/';
/** A shape: sex and years first ('m', 0 young to 1 old), then how heavy (-1 to 1) and how strong, then the features one by one. */
function mix(sex, old, fat, strong, features = {}) {
  const s = sex === 'f' ? 'female' : 'male', M = {}, put = (k, v) => { if (v > 0.001) M[k] = (M[k] || 0) + v; };
  for (const [age, a] of [['young', 1 - old], ['old', old]]) {
    put(`macrodetails/caucasian-${s}-${age}`, a);
    for (const [mus, b] of [['averagemuscle', 1 - Math.abs(strong)], [strong > 0 ? 'maxmuscle' : 'minmuscle', Math.abs(strong)]]) for (const [wt, c] of [['averageweight', 1 - Math.abs(fat)], [fat > 0 ? 'maxweight' : 'minweight', Math.abs(fat)]]) put(`macrodetails/universal-${s}-${age}-${mus}-${wt}`, a * b * c);
  }
  // a feature is [part, name, how much]; one below nought means its opposite. Those with a left and a right are done to both
  for (const [k, v] of Object.entries(features)) for (const side of ['', 'l-', 'r-']) {
    const [part, name, less, more] = FEATURES[k], full = `${part}/${side}${name}-${v < 0 ? less : more}`; if (HAS[full]) put(full, Math.abs(v));
  }
  return M;
}
const HAS = readPack('targets.pack').meta.targets;
const FEATURES = {
  oval: ['head', 'head', 'square', 'oval'], round: ['head', 'head', 'rectangular', 'round'], wedge: ['head', 'head', 'triangular', 'invertedtriangular'], full: ['head', 'head-fat', 'decr', 'incr'], aged: ['head', 'head-age', 'decr', 'incr'], long: ['head', 'head-scale-vert', 'decr', 'incr'], broad: ['head', 'head-scale-horiz', 'decr', 'incr'],
  brow: ['forehead', 'forehead-nubian', 'decr', 'incr'], temple: ['forehead', 'forehead-temple', 'decr', 'incr'], browY: ['eyebrows', 'eyebrows-trans', 'down', 'up'], browA: ['eyebrows', 'eyebrows-angle', 'down', 'up'], browZ: ['eyebrows', 'eyebrows-trans', 'backward', 'forward'],
  eye: ['eyes', 'eye-scale', 'decr', 'incr'], eyeOpen: ['eyes', 'eye-height2', 'decr', 'incr'], bags: ['eyes', 'eye-bag', 'decr', 'incr'], eyeOut: ['eyes', 'eye-trans', 'in', 'out'], corner: ['eyes', 'eye-corner2', 'down', 'up'],
  bone: ['cheek', 'cheek-bones', 'decr', 'incr'], cheek: ['cheek', 'cheek-volume', 'decr', 'incr'], hollow: ['cheek', 'cheek-inner', 'incr', 'decr'],
  hump: ['nose', 'nose-hump', 'decr', 'incr'], nose: ['nose', 'nose-scale-depth', 'decr', 'incr'], noseLong: ['nose', 'nose-scale-vert', 'decr', 'incr'], noseWide: ['nose', 'nose-scale-horiz', 'decr', 'incr'], tip: ['nose', 'nose-point', 'down', 'up'], greek: ['nose', 'nose-greek', 'decr', 'incr'], bulb: ['nose', 'nose-volume', 'decr', 'incr'],
  mouth: ['mouth', 'mouth-scale-horiz', 'decr', 'incr'], lipUp: ['mouth', 'mouth-upperlip-height', 'decr', 'incr'], lipLow: ['mouth', 'mouth-lowerlip-height', 'decr', 'incr'], smile: ['mouth', 'mouth-angles', 'down', 'up'], lines: ['mouth', 'mouth-laugh-lines', 'out', 'in'],
  chin: ['chin', 'chin-prominent', 'decr', 'incr'], chinWide: ['chin', 'chin-width', 'decr', 'incr'], chinLong: ['chin', 'chin-height', 'decr', 'incr'], jaw: ['chin', 'chin-bones', 'decr', 'incr'], cleft: ['chin', 'chin-cleft', 'decr', 'incr'], double: ['neck', 'neck-double', 'decr', 'incr'], neck: ['neck', 'neck-scale-horiz', 'decr', 'incr'],
};
const HAIR = { crop: 'short04', curls: 'short01', waves: 'short02', cap: 'short03', bun: 'elvs_reverse_french_braid_bun', knot: 'rehmanpolanski_hair_bun_brown', braid: 'braid01', tail: 'ponytail01', long: 'long01' };
const P = (sex, old, fat, strong, features, look) => ({ mix: mix(sex, old, fat, strong, features), sex, ...look });
/** Everybody: his shape; skin (see SKINS), hair and its colour, brows (1 to 12), eyes. */
const PEOPLE = {
  // the great men, and Claudia
  corvinus: P('m', 0.55, -0.45, -0.2, { oval: 0.4, long: 0.5, hollow: 0.8, bone: 0.5, hump: 0.7, nose: 0.5, noseLong: 0.4, mouth: -0.2, lipUp: -0.6, lipLow: -0.4, smile: -0.5, browY: -0.4, lines: 0.6, chin: 0.2, aged: 0.4 }, { skin: 'mid', hair: 'cap', tint: '#4a453f', brows: 2, eyes: 'grey' }),
  crassipes: P('m', 0.6, 0.8, -0.3, { round: 0.7, full: 0.9, double: 0.9, cheek: 0.5, bulb: 0.5, noseWide: 0.4, eye: -0.5, bags: 0.7, smile: 0.3, lipLow: 0.4, broad: 0.4 }, { skin: 'old', hair: 'crop', tint: '#8c857a', brows: 5, eyes: 'brown' }),
  felix: P('m', 0.15, 0, 0.5, { broad: 0.2, jaw: 0.6, chin: 0.5, chinWide: 0.4, cleft: 0.7, greek: 0.4, smile: 0.4, mouth: 0.3, bone: 0.3, browY: 0.1 }, { skin: 'mid', hair: 'waves', tint: '#7a5c38', brows: 1, eyes: 'blue' }),
  naso: P('m', 0, -0.2, 0.1, { oval: 0.7, eye: 0.6, eyeOpen: 0.4, corner: 0.5, lipUp: 0.4, lipLow: 0.6, smile: 0.7, nose: 0.4, tip: 0.3, chinWide: -0.4, bone: 0.3 }, { skin: 'young2', hair: 'curls', tint: '#33241a', brows: 7, eyes: 'brown' }),
  facundus: P('m', 0.5, 0.45, -0.4, { round: 0.4, broad: 0.3, full: 0.5, double: 0.5, noseWide: 0.4, bulb: 0.6, mouth: 0.6, lipLow: 0.5, browY: 0.6, lines: 0.4, chin: -0.2 }, { skin: 'old', hair: 'cap', tint: '#9a9184', brows: 4, eyes: 'grey' }),
  rufinus: P('m', 0.85, -0.05, 0.5, { oval: -0.6, jaw: 0.7, chinWide: 0.6, browZ: 0.7, browY: -0.6, bags: 0.6, hollow: 0.4, hump: 0.4, noseWide: 0.3, mouth: 0.2, lipUp: -0.5, smile: -0.4, lines: 0.7, aged: 0.4 }, { skin: 'ruddy', hair: 'crop', tint: '#c2b6a0', brows: 9, eyes: 'ice' }),
  claudia: P('f', 0.35, -0.1, 0, { oval: 0.6, bone: 0.7, corner: 0.4, greek: 0.4, noseLong: 0.2, lipUp: 0.2, smile: 0.2, browY: 0.4, chinWide: -0.2 }, { skin: 'fmid', hair: 'bun', tint: '#4a3022', brows: 6, eyes: 'green' }),
  drusus: P('m', 0, -0.3, -0.2, { oval: 0.5, long: 0.3, eye: 0.3, eyeOpen: 0.2, nose: 0.3, mouth: -0.2, browA: -0.4, chinWide: -0.3, smile: -0.2 }, { skin: 'young', hair: 'waves', tint: '#4b3524', brows: 3, eyes: 'grey' }),
  // his friends
  ferox: P('m', 0.35, 0.1, 0.9, { oval: -0.7, jaw: 0.8, chinWide: 0.7, neck: 0.7, browZ: 0.6, browY: -0.5, bulb: 0.4, hump: 0.6, noseWide: 0.4, lipUp: -0.4, smile: -0.2, eye: -0.3 }, { skin: 'mid', hair: 'crop', tint: '#3a332c', brows: 9, eyes: 'brown' }),
  dagomar: P('m', 0.05, 0.1, 1, { long: 0.4, jaw: 0.7, bone: 0.5, nose: 0.4, noseLong: 0.4, browZ: 0.5, neck: 0.8, chin: 0.4 }, { skin: 'young2', hair: 'long', tint: '#a8743a', brows: 8, eyes: 'blue' }),
  hermes: P('m', 0.35, -0.4, -0.5, { oval: 0.4, brow: 0.5, temple: -0.3, eye: 0.2, bags: 0.4, nose: 0.6, noseWide: -0.4, chinWide: -0.6, chin: -0.2, smile: 0.2, lipUp: -0.2 }, { skin: 'mid', hair: 'cap', tint: '#2a2320', brows: 11, eyes: 'brown' }),
  labeo: P('m', 0.35, 0.05, 0.3, { broad: 0.2, jaw: 0.4, hump: 0.5, nose: 0.4, browY: -0.3, mouth: -0.2, smile: -0.4, lines: 0.5, bone: 0.4 }, { skin: 'mid', hair: 'waves', tint: '#54483c', brows: 1, eyes: 'grey' }),
  varenus: P('m', 0.05, 0.2, 0.7, { broad: 0.4, round: 0.2, jaw: 0.5, neck: 0.5, smile: 0.9, mouth: 0.5, lipLow: 0.4, cheek: 0.3, noseWide: 0.3, cleft: 0.4, eye: 0.1 }, { skin: 'ruddy2', hair: 'curls', tint: '#3d2a1c', brows: 8, eyes: 'brown' }),
  philon: P('m', 0.65, -0.3, -0.3, { long: 0.5, brow: 0.6, hump: 0.4, nose: 0.3, noseLong: 0.4, bags: 0.5, smile: 0.1, hollow: 0.4 }, { skin: 'old', hair: 'cap', tint: '#6b635a', brows: 4, eyes: 'brown', beard: '#756c62' }),
  bostar: P('m', 0.1, -0.2, 0.4, { oval: 0.4, bone: 0.7, noseWide: 0.5, lipUp: 0.5, lipLow: 0.6, smile: 0.3, eye: 0.2, corner: 0.3 }, { skin: 'african', hair: 'cap', tint: '#15110f', brows: 5, eyes: 'brown' }),
  sabinus: P('m', 0.2, -0.4, 0, { long: 0.3, wedge: 0.3, eye: 0.4, eyeOpen: 0.5, browY: 0.5, nose: 0.5, tip: 0.4, chin: -0.3, smile: 0.1 }, { skin: 'young', hair: 'curls', tint: '#6a4a2a', brows: 3, eyes: 'brown' }),
  chelidon: P('f', 0.1, -0.1, 0, { oval: 0.4, wedge: 0.4, eye: 0.4, corner: 0.7, lipUp: 0.4, lipLow: 0.5, smile: 0.5, bone: 0.5, nose: 0.2 }, { skin: 'fyoung2', hair: 'braid', tint: '#1d1512', brows: 10, eyes: 'brown' }),
  // his house
  mother: P('f', 0.8, -0.2, -0.2, { oval: 0.3, bone: 0.5, hump: 0.3, noseLong: 0.2, lines: 0.5, browY: 0.2, bags: 0.4, lipUp: -0.3 }, { skin: 'fold', hair: 'knot', tint: '#a39a8e', brows: 6, eyes: 'grey' }),
  cornelia: P('f', 0.05, -0.15, 0, { oval: 0.7, eye: 0.4, greek: 0.5, noseLong: 0.1, browY: 0.2, lipUp: 0.1, bone: 0.3, chinWide: -0.2, neck: -0.3 }, { skin: 'fyoung', hair: 'bun', tint: '#3a2417', brows: 12, eyes: 'blue' }),
  vibia: P('f', 0.15, 0.1, 0.1, { wedge: 0.3, broad: 0.1, bone: 0.4, chin: 0.3, hump: 0.2, nose: 0.2, browA: 0.3, lipLow: 0.2, smile: -0.1, eye: 0.2 }, { skin: 'fyoung2', hair: 'knot', tint: '#7d5230', brows: 6, eyes: 'green' }),
  aelia: P('f', 0, 0.15, 0, { round: 0.4, cheek: 0.3, eye: 0.5, eyeOpen: 0.3, tip: 0.4, nose: -0.2, smile: 0.7, mouth: 0.3, lipLow: 0.5, lipUp: 0.3 }, { skin: 'fyoung', hair: 'braid', tint: '#251a14', brows: 10, eyes: 'brown' }),
  boy: P('m', 0, 0, -0.6, { round: 0.5, eye: 1, eyeOpen: 0.4, nose: -0.8, noseLong: -0.6, tip: 0.6, chin: -0.5, jaw: -0.8, chinWide: -0.6, cheek: 0.7, mouth: -0.4, neck: -0.7 }, { skin: 'young', hair: 'waves', tint: '#5a4028', brows: 7, eyes: 'brown' }),
  girl: P('f', 0, 0, -0.6, { round: 0.6, eye: 1, eyeOpen: 0.4, nose: -0.7, noseLong: -0.6, tip: 0.6, chin: -0.5, jaw: -0.6, chinWide: -0.4, cheek: 0.7, mouth: -0.3, neck: -0.5 }, { skin: 'fyoung', hair: 'braid', tint: '#4a2f1e', brows: 6, eyes: 'brown' }),
  // the faces the player can choose
  hero0: P('m', 0.05, 0, 0.5, { oval: 0.3, jaw: 0.4, chin: 0.3, hump: 0.3, nose: 0.3, bone: 0.3, browY: -0.1 }, { skin: 'young', hair: 'waves', tint: '#2f2219', brows: 1, eyes: 'brown' }),
  hero1: P('m', 0.05, -0.2, 0.4, { long: 0.4, bone: 0.6, hollow: 0.4, nose: 0.5, noseLong: 0.3, hump: 0.4, lipUp: -0.1, browZ: 0.2 }, { skin: 'mid', hair: 'cap', tint: '#1c1613', brows: 11, eyes: 'grey' }),
  hero2: P('m', 0, 0.05, 0.7, { broad: 0.3, jaw: 0.7, chinWide: 0.5, cleft: 0.5, noseWide: 0.2, bulb: 0.2, smile: 0.3, mouth: 0.2, neck: 0.4 }, { skin: 'ruddy2', hair: 'curls', tint: '#6b4524', brows: 8, eyes: 'green' }),
  hero3: P('m', 0.12, -0.1, 0.5, { wedge: 0.3, bone: 0.4, corner: 0.2, greek: 0.4, chin: 0.4, browA: 0.3, lipLow: 0.2 }, { skin: 'dark', hair: 'crop', tint: '#17110e', brows: 7, eyes: 'brown' }),
  // faces for the crowd: senators, tradesmen, women in the street
  old1: P('m', 0.9, -0.2, -0.3, { long: 0.3, noseLong: 0.5, bags: 0.7, bulb: 0.3, double: 0.2, browY: 0.3 }, { skin: 'old', hair: 'crop', tint: '#d6cfc2', brows: 4, eyes: 'grey' }),
  man1: P('m', 0.3, 0.35, 0.1, { round: 0.5, full: 0.4, noseWide: 0.3, smile: 0.3, double: 0.3 }, { skin: 'ruddy2', hair: 'cap', tint: '#3b2f26', brows: 8, eyes: 'brown' }),
  woman1: P('f', 0.4, 0.3, 0, { round: 0.4, full: 0.3, noseWide: 0.2, smile: 0.2 }, { skin: 'fmid', hair: 'knot', tint: '#3a2a20', brows: 2, eyes: 'brown' }),
};
// a skin is one of MakeHuman's, warmed or browned: [file, how much of each colour]
const SKINS = {
  young: ['young_caucasian_male', [0.93, 0.86, 0.8]], young2: ['young_caucasian_male2', [0.97, 0.9, 0.84]], mid: ['middleage_caucasian_male', [0.93, 0.85, 0.77]], old: ['old_caucasian_male', [0.95, 0.87, 0.8]], ruddy: ['old_caucasian_male', [1.02, 0.8, 0.72]], ruddy2: ['middleage_caucasian_male', [0.98, 0.82, 0.74]],
  dark: ['young_caucasian_male', [0.78, 0.66, 0.55]], african: ['young_african_male', [1, 0.97, 0.92]], fyoung: ['young_caucasian_female', [1, 0.94, 0.89]], fyoung2: ['young_caucasian_female2', [0.94, 0.85, 0.77]], fmid: ['middleage_caucasian_female', [0.97, 0.89, 0.82]], fold: ['old_caucasian_female', [0.96, 0.88, 0.81]],
};

// ---------- what is kept of the skin ----------
const first = shape(PEOPLE.hero0.mix), L0 = await layBody(first, { fist: false, fit: true }), { F, U, weights, N, mesh } = L0, name = (b) => BONES[b];
const main = (v) => name(weights[v][0][0]);
const wanted = (v) => { const b = main(v), x = L0.P[v * 3], y = L0.P[v * 3 + 1]; return /^(Head|neck_01|lowerarm|hand|foot|ball)/.test(b) || (/^(spine_03|clavicle)/.test(b) && y > 1.33 && Math.abs(x) < 0.2) || (/^upperarm/.test(b) && Math.abs(x) > 0.3) || (/^calf/.test(b) && y < 0.35); };
const lift = { head: [1290, 340, 758, 1430], hands: [720, 1590, 880, 458], feet: [40, 1640, 720, 408] }, W = 760, H = 2230;
const PLACE = { head: [0, 0], hands: [0, 1430], feet: [0, 1840] }, small = { head: 1, hands: 0.86, feet: 0.86 };
const uvAt = (u) => { // where a point of the old picture lies on the new one
  const x = mesh.uvs[u * 2] * 2048, y = (1 - mesh.uvs[u * 2 + 1]) * 2048;
  for (const k of ['head', 'hands', 'feet']) { const [l, t, w, h] = lift[k]; if (x >= l && x <= l + w && y >= t && y <= t + h) return [(PLACE[k][0] + (x - l) * small[k]) / W, 1 - (PLACE[k][1] + (y - t) * small[k]) / H]; }
  return null;
};
// the arms and shins lie on the part of the picture that is left out: they borrow a plain patch of the back of the hand
const PLAIN = [(PLACE.head[0] + 420) / W, 1 - (PLACE.head[1] + 330) / H];
const seen = new Map(), corner = [], cuv = [], tri = [], vert = new Map(), verts = [];
const V = (v) => { if (!vert.has(v)) { vert.set(v, verts.length); verts.push(v); } return vert.get(v); };
for (let f = 0; f < F.length; f += 4) {
  const v = [F[f], F[f + 1], F[f + 2], F[f + 3]], u = [U[f], U[f + 1], U[f + 2], U[f + 3]]; if (v.some((i) => i >= 13380) || !v.some(wanted)) continue;
  const inside = u.map(uvAt), plain = inside.some((x) => !x);
  const c = v.map((x, k) => { const key = x * 65536 + (plain ? 0 : u[k] + 1); if (!seen.has(key)) { seen.set(key, corner.length); corner.push(V(x)); cuv.push(...(plain ? [PLAIN[0] + (L0.P[x * 3 + 2]) * 0.3, PLAIN[1] + (L0.P[x * 3 + 1]) * 0.05] : inside[k])); } return seen.get(key); });
  tri.push(c[0], c[1], c[2]); if (v[3] !== v[2] && v[3] !== v[0]) tri.push(c[0], c[2], c[3]);
}
const out = { meta: { bones: BONES, scale: 2.2 / 32767, parts: {}, people: {}, textures: {} }, arrays: [] };
const store = (a) => { out.arrays.push(a); return out.arrays.length - 1; };
const uv16 = (l) => Uint16Array.from(l, (x) => Math.max(0, Math.min(65535, Math.round(x * 65535))));
out.meta.parts.skin = { points: verts.length, corner: store(Uint16Array.from(corner)), uv: store(uv16(cuv)), tri: store(Uint16Array.from(tri)), bone: store(Uint8Array.from(verts.flatMap((v) => [0, 1, 2, 3].map((k) => weights[v][k]?.[0] ?? 0)))), weight: store(Uint8Array.from(verts.flatMap((v) => [0, 1, 2, 3].map((k) => Math.round((weights[v][k]?.[1] ?? 0) * 255))))) };
/** Something worn, as a shared mesh: its points are fitted to every head afresh. */
const packs = {};
function part(key, file) {
  if (packs[key]) return packs[key];
  const p = readPack('proxies/' + file + '.pack'), m = new Map(), co = [], uv = [], t = []; let at = 0;
  for (const n of p.faceSizes) { const c = []; for (let k = 0; k < n; k++) { const v = p.faceVerts[at + k], u = p.faceUVs[at + k], id = v * 65536 + u; if (!m.has(id)) { m.set(id, co.length); co.push(v); uv.push(((p.uvs[u * 2] % 1) + 1) % 1, ((p.uvs[u * 2 + 1] % 1) + 1) % 1); } c.push(m.get(id)); } for (let k = 2; k < n; k++) if (c[0] !== c[k]) t.push(c[0], c[k - 1], c[k]); at += n === 3 && p.faceVerts.length === p.faceSizes.length * 4 ? 4 : n; }
  out.meta.parts[key] = { points: p.meta.vertexCount, corner: store(Uint16Array.from(co)), uv: store(uv16(uv)), tri: store(Uint16Array.from(t)) };
  return (packs[key] = p);
}
const i16 = (a) => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(-32767, Math.min(32767, Math.round(a[i] / out.meta.scale))); return o; };
for (const [id, who] of Object.entries(PEOPLE)) {
  const pts = shape(who.mix), L = await layBody(pts, { fist: false, fit: true }), skin = new Float32Array(verts.length * 3);
  verts.forEach((v, i) => { for (let k = 0; k < 3; k++) skin[i * 3 + k] = L.P[v * 3 + k]; });
  const fit = (p) => { const q = worn(pts, p); for (let i = 0; i < q.length; i += 3) { const r = L.onHead(q[i], q[i + 1], q[i + 2]); q[i] = r[0]; q[i + 1] = r[1]; q[i + 2] = r[2]; } return store(i16(q)); };
  const e = { sex: who.sex, skin: who.skin, tint: who.tint, eyes: who.eyes, hair: who.hair, brows: 'brow' + who.brows, beard: who.beard, at: {} };
  e.at.skin = store(i16(skin)); e.at.eyes = fit(part('eyes', 'eyes_low-poly')); e.at.lash = fit(part('lash', 'eyelashes_eyelashes01')); e.at.brow = fit(part(e.brows, `eyebrows_eyebrow${String(who.brows).padStart(3, '0')}`)); e.at.hair = fit(part(who.hair, 'hair_' + HAIR[who.hair]));
  out.meta.people[id] = e;
}
// ---------- what the faces can do: how far each point moves, the same for everybody ----------
const EX = 'expression/units/caucasian/', FACE = {
  blink: { 'eye-left-closure': 1, 'eye-right-closure': 1 }, talk: { 'mouth-open': 0.75, 'mouth-part-later': 0.25 }, smile: { 'mouth-corner-puller': 0.8, 'eye-left-slit': 0.25, 'eye-right-slit': 0.25 },
  frown: { 'eyebrows-left-down': 0.9, 'eyebrows-right-down': 0.9, 'mouth-depression': 0.4, 'mouth-compression': 0.4 }, grief: { 'eyebrows-left-inner-up': 1, 'eyebrows-right-inner-up': 1, 'mouth-depression': 0.8, 'eye-left-slit': 0.3, 'eye-right-slit': 0.3 }, wonder: { 'eyebrows-left-up': 0.9, 'eyebrows-right-up': 0.9, 'eye-left-opened-up': 0.5, 'eye-right-opened-up': 0.5 },
};
out.meta.move = 0.05 / 32767; out.meta.faces = {};
for (const [name, units] of Object.entries(FACE)) {
  const a = shape(PEOPLE.hero0.mix), b = shape({ ...PEOPLE.hero0.mix, ...Object.fromEntries(Object.entries(units).map(([k, v]) => [EX + k, v])) }), e = (out.meta.faces[name] = {});
  const put = (part, A, B, n, scale) => { const id = [], d = []; for (let i = 0; i < n; i++) { const m = [0, 1, 2].map((k) => (B[i * 3 + k] - A[i * 3 + k]) * scale); if (Math.hypot(...m) > 0.00015) { id.push(i); d.push(...m.map((v) => Math.max(-32767, Math.min(32767, Math.round(v / out.meta.move))))); } } if (id.length) e[part] = [store(Uint16Array.from(id)), store(Int16Array.from(d))]; };
  const S = 0.104, A = new Float32Array(verts.length * 3), B = new Float32Array(verts.length * 3); verts.forEach((v, i) => { for (let k = 0; k < 3; k++) { A[i * 3 + k] = a[v * 3 + k]; B[i * 3 + k] = b[v * 3 + k]; } }); put('skin', A, B, verts.length, S);
  for (const part of Object.keys(packs)) if (/^(lash|brow)/.test(part)) put(part, worn(a, packs[part]), worn(b, packs[part]), packs[part].meta.vertexCount, S);
}
// ---------- pictures ----------
const tex = async (key, img, quality = 80) => { const b = await img.webp({ quality, alphaQuality: 85 }).toBuffer(); out.meta.textures[key] = store(new Uint8Array(b)); console.log(' ', key, (b.length / 1024).toFixed(0) + ' KB'); };
for (const key of new Set(Object.values(PEOPLE).map((w) => w.skin))) {
  const [file, tone] = SKINS[key], src = TEX + `skin_${file}.jpg`, cut = [];
  for (const k of ['head', 'hands', 'feet']) { const [left, top, width, height] = lift[k]; cut.push({ input: await sharp(src).extract({ left, top, width, height }).resize(Math.round(width * small[k]), Math.round(height * small[k])).png().toBuffer(), left: PLACE[k][0], top: PLACE[k][1] }); }
  const flat = await sharp({ create: { width: W, height: H, channels: 3, background: '#c79a7c' } }).composite(cut).png().toBuffer();
  await tex('skin_' + key, sharp(flat).linear(tone, [0, 0, 0]), 78);
}
for (const key of new Set(Object.values(PEOPLE).map((w) => w.hair))) { // hair in greys, so that it can be dyed any colour
  const src = sharp(TEX + `hair_${HAIR[key]}.png`).ensureAlpha().resize(768, 768), a = await src.clone().extractChannel(3).raw().toBuffer(), g = await src.clone().removeAlpha().greyscale().raw().toBuffer();
  let sum = 0, n = 0; for (let i = 0; i < g.length; i++) if (a[i] > 128) { sum += g[i]; n++; } const mean = sum / n, rgba = Buffer.alloc(g.length * 4);
  for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, 128 + (g[i] - mean) * Math.min(2.4, 62 / mean + 0.6))); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = a[i]; }
  await tex('hair_' + key, sharp(rgba, { raw: { width: 768, height: 768, channels: 4 } }), 72);
}
for (const b of new Set(Object.values(PEOPLE).map((w) => w.brows))) await tex('brow' + b, sharp(TEX + `eyebrows_eyebrow${String(b).padStart(3, '0')}.png`).ensureAlpha().resize(256, 256, { fit: 'fill' }), 80);
for (const e of new Set(Object.values(PEOPLE).map((w) => w.eyes))) await tex('eyes_' + e, sharp(TEX + `eyes_${e}.png`).removeAlpha().resize(512, 512, { fit: 'fill' }), 82);
await tex('lash', sharp(TEX + 'eyelashes_eyelashes01.png').ensureAlpha().resize(256, 256, { fit: 'fill' }), 80);

// ---------- one file: the length of the notes, the notes, then the arrays ----------
let at = 0; const KIND = { Uint8Array: 0, Uint16Array: 1, Int16Array: 2 };
out.meta.list = out.arrays.map((a) => { const r = [KIND[a.constructor.name], at, a.length]; at += a.byteLength + ((4 - (a.byteLength % 4)) % 4); return r; });
const notes = Buffer.from(JSON.stringify(out.meta)), body = Buffer.alloc(at); out.arrays.forEach((a, i) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(body, out.meta.list[i][1]));
const lead = Buffer.alloc(4); lead.writeUInt32LE(notes.length); const file = gzipSync(Buffer.concat([lead, notes, body]), { level: 9 });
writeFileSync('src/assets/cast.bin', file);
console.log(Object.keys(PEOPLE).length, 'people;', verts.length, 'points and', tri.length / 3, 'triangles of skin;', (file.length / 1048576).toFixed(2), 'MB');
