// Makes src/assets/cast.bin: the people of the career, each with a head of his own. MakeHuman's body (public domain, see makehuman.mjs) is
// shaped into every one of them, laid over the game's skeleton, and all but head, throat, hands and feet is left out, because they are dressed.
// They share one skin mesh, and one mesh for each head of hair, so a person is only a list of points. Read by src/career/cast.js.
import { gzipSync } from 'node:zlib';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { shape, readPack, worn } from './makehuman.mjs';
import { layBody, BONES } from './lay-body.mjs';
import { reliefAt, shadeOf } from './relief.mjs';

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
const CARDS = new Set(['knot', 'tail']); // the heads of hair that are worn as they come; the others are grown by src/career/hair.js
const HAIR = { crop: 'short04', curls: 'short01', waves: 'short02', knot: 'rehmanpolanski_hair_bun_brown', braid: 'braid01', tail: 'ponytail01', long: 'long01' };
const UNIT = 'expression/units/caucasian/', REST = { stern: { 'eyebrows-left-down': 0.35, 'eyebrows-right-down': 0.45, 'mouth-compression': 0.35 }, dry: { 'mouth-corner-puller': 0.22, 'eyebrows-right-up': 0.3 }, warm: { 'mouth-corner-puller': 0.35, 'eye-left-slit': 0.1, 'eye-right-slit': 0.1 }, tired: { 'eye-left-slit': 0.35, 'eye-right-slit': 0.4, 'eyebrows-left-inner-up': 0.25, 'eyebrows-right-inner-up': 0.2 }, keen: { 'eyebrows-left-down': 0.2, 'eyebrows-right-down': 0.15, 'eye-left-slit': 0.12, 'eye-right-slit': 0.12, 'mouth-corner-puller': 0.08 }, proud: { 'eyebrows-left-up': 0.25, 'mouth-compression': 0.25, 'nose-left-elevation': 0.15 }, open: { 'eyebrows-left-up': 0.2, 'eyebrows-right-up': 0.25, 'mouth-corner-puller': 0.12 } };
const SOFT = { jaw: -0.35, neck: -0.45, eye: 0.25, lipUp: 0.15, lipLow: 0.2, noseWide: -0.2, browZ: -0.3, chinWide: -0.2 }, soften = (f) => { const o = { ...f }; for (const [k, v] of Object.entries(SOFT)) o[k] = Math.max(-1, Math.min(1, (o[k] || 0) + v)); return o; };
const P = (sex, old, fat, strong, features, look) => ({ mix: { ...mix(sex, old, fat, strong, sex === 'f' ? soften(features) : features), ...Object.fromEntries(Object.entries(REST[look.rest] || {}).map(([k, v]) => [UNIT + k, v])) }, sex, old, ...look }); // (nobody's face is quite at rest)
/** No face is the same on both sides: his nose a little bent, one brow and one corner of the mouth higher, one half broader. In MakeHuman's own space. */
function uneven(p, id) {
  let r = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7); const rnd = () => { r = (r * 16807) % 2147483647; return (r / 2147483647) * 2 - 1; }; for (let i = 0; i < 5; i++) rnd(); const pick = () => { const v = rnd(); return Math.sign(v) * (0.35 + 0.65 * Math.abs(v)); };
  const k = /boy|girl/.test(id) ? 0.4 : FAIR.has(id) ? 0.65 : 1, [jaw, nose, mouth, brow, eye, wide, ear, cheek] = Array.from({ length: 8 }, pick).map((v) => v * k), E = eyesAt(p), g = (x, y, a, b) => Math.exp(-((x / a) ** 2 + (y / b) ** 2));
  for (let i = 0; i < 13380; i++) { const x = p[i * 3], y = p[i * 3 + 1] - E[1], z = p[i * 3 + 2] - E[2]; if (y < -1.7) continue; const low = Math.min(1, Math.max(0, -y / 1.1)), on = Math.min(1, (y + 1.7) / 0.6);
    p[i * 3] += on * (0.017 * jaw * low * low * Math.min(1, Math.max(0, z + 1.2)) + 0.017 * nose * g(x, y + 0.36, 0.17, 0.26) * (z > 0.1 ? 1 : 0) + x * 0.013 * wide * Math.sign(x)); p[i * 3 + 1] += 0.016 * mouth * g(Math.abs(x) - 0.27, y + 0.76, 0.17, 0.2) * Math.sign(x) + 0.018 * brow * g(Math.abs(x) - 0.27, y - 0.2, 0.3, 0.13) * Math.sign(x) + 0.009 * eye * g(Math.abs(x) - 0.31, y, 0.26, 0.2) * Math.sign(x) + 0.02 * ear * (z < -0.5 && Math.abs(x) > 0.62 ? Math.sign(x) * Math.max(0, 1 - Math.abs(y + 0.2) / 0.6) : 0); p[i * 3 + 2] += 0.014 * cheek * g(Math.abs(x) - 0.42, y + 0.4, 0.25, 0.28) * Math.sign(x) * (z > -0.6 ? 1 : 0); }
  return p;
}
const FAIR = new Set(['claudia', 'chelidon', 'cornelia', 'vibia', 'aelia', 'felix']);
let eyePack; const eyesAt = (p) => { const q = worn(p, (eyePack ??= readPack('proxies/eyes_low-poly.pack'))), c = [0, 0, 0]; for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) c[k] += q[i + k] / (q.length / 3); return c; };
/** Everybody: his shape; skin (see SKINS), hair and its colour, brows (1 to 12), eyes. */
/** The same with a child's bones: so much of the way back from grown up. */
function child(p, sex, much) { const k = `macrodetails/caucasian-${sex}-young`; p.mix[`macrodetails/caucasian-${sex}-child`] = p.mix[k] * much; p.mix[k] *= 1 - much; return p; }
const PEOPLE = {
  // the great men, and Claudia
  corvinus: P('m', 0.55, -0.45, -0.2, { oval: 0.4, long: 0.5, hollow: 0.8, bone: 0.5, hump: 0.7, nose: 0.5, noseLong: 0.4, mouth: -0.2, lipUp: -0.6, lipLow: -0.4, smile: -0.5, browY: -0.4, lines: 0.6, chin: 0.2, aged: 0.4 }, { rest: 'proud', skin: 'mid', hair: 'crop', tint: '#4a453f', brows: 2, eyes: 'grey' }),
  crassipes: P('m', 0.6, 0.8, -0.3, { round: 0.7, full: 0.9, double: 0.9, cheek: 0.5, bulb: 0.5, noseWide: 0.4, eye: -0.5, bags: 0.7, smile: 0.3, lipLow: 0.4, broad: 0.4 }, { rest: 'warm', skin: 'old', hair: 'crop', tint: '#8c857a', brows: 5, eyes: 'brown' }),
  felix: P('m', 0.15, 0, 0.5, { broad: 0.2, jaw: 0.6, chin: 0.5, chinWide: 0.4, cleft: 0.7, greek: 0.4, smile: 0.4, mouth: 0.3, bone: 0.3, browY: 0.1 }, { rest: 'dry', skin: 'mid', hair: 'waves', tint: '#7a5c38', brows: 1, eyes: 'blue' }),
  naso: P('m', 0, -0.2, 0.1, { oval: 0.7, eye: 0.6, eyeOpen: 0.4, corner: 0.5, lipUp: 0.4, lipLow: 0.6, smile: 0.7, nose: 0.4, tip: 0.3, chinWide: -0.4, bone: 0.3 }, { rest: 'warm', skin: 'young2', hair: 'curls', tint: '#33241a', brows: 7, eyes: 'brown' }),
  facundus: P('m', 0.5, 0.45, -0.4, { round: 0.4, broad: 0.3, full: 0.5, double: 0.5, noseWide: 0.4, bulb: 0.6, mouth: 0.6, lipLow: 0.5, browY: 0.6, lines: 0.4, chin: -0.2 }, { rest: 'open', skin: 'old', hair: 'crop', tint: '#9a9184', brows: 4, eyes: 'grey' }),
  rufinus: P('m', 0.85, -0.05, 0.5, { oval: -0.6, jaw: 0.7, chinWide: 0.6, browZ: 0.7, browY: -0.6, bags: 0.6, hollow: 0.4, hump: 0.4, noseWide: 0.3, mouth: 0.2, lipUp: -0.5, smile: -0.4, lines: 0.7, aged: 0.4 }, { rest: 'stern', skin: 'ruddy', hair: 'crop', tint: '#c2b6a0', brows: 9, eyes: 'ice' }),
  claudia: P('f', 0.18, -0.25, 0, { oval: 0.6, bone: 0.7, corner: 0.4, greek: 0.4, noseLong: 0.2, lipUp: 0.2, smile: 0.2, browY: 0.4, chinWide: -0.2 }, { rest: 'proud', skin: 'fmid', hair: 'knot', tint: '#4a3022', brows: 6, eyes: 'green' }),
  drusus: P('m', 0, -0.3, -0.2, { oval: 0.5, long: 0.3, eye: 0.3, eyeOpen: 0.2, nose: 0.3, mouth: -0.2, browA: -0.4, chinWide: -0.3, smile: -0.2 }, { rest: 'tired', skin: 'young', hair: 'waves', tint: '#4b3524', brows: 3, eyes: 'grey' }),
  // his friends
  ferox: P('m', 0.35, 0.1, 0.9, { oval: -0.7, jaw: 0.8, chinWide: 0.7, neck: 0.7, browZ: 0.6, browY: -0.5, bulb: 0.4, hump: 0.6, noseWide: 0.4, lipUp: -0.4, smile: -0.2, eye: -0.3 }, { rest: 'stern', skin: 'mid', hair: 'crop', tint: '#3a332c', brows: 9, eyes: 'brown' }),
  dagomar: P('m', 0.05, 0.1, 1, { long: 0.4, jaw: 0.7, bone: 0.5, nose: 0.4, noseLong: 0.4, browZ: 0.5, neck: 0.8, chin: 0.4 }, { rest: 'keen', skin: 'young2', hair: 'long', tint: '#a8743a', brows: 8, eyes: 'blue' }),
  hermes: P('m', 0.35, -0.4, -0.5, { oval: 0.4, brow: 0.5, temple: -0.3, eye: 0.2, bags: 0.4, nose: 0.6, noseWide: -0.4, chinWide: -0.6, chin: -0.2, smile: 0.2, lipUp: -0.2 }, { rest: 'dry', skin: 'mid', hair: 'waves', tint: '#2a2320', brows: 11, eyes: 'brown' }),
  labeo: P('m', 0.35, 0.05, 0.3, { broad: 0.2, jaw: 0.4, hump: 0.5, nose: 0.4, browY: -0.3, mouth: -0.2, smile: -0.4, lines: 0.5, bone: 0.4 }, { rest: 'stern', skin: 'mid', hair: 'waves', tint: '#54483c', brows: 1, eyes: 'grey' }),
  varenus: P('m', 0.05, 0.2, 0.7, { broad: 0.4, round: 0.2, jaw: 0.5, neck: 0.5, smile: 0.9, mouth: 0.5, lipLow: 0.4, cheek: 0.3, noseWide: 0.3, cleft: 0.4, eye: 0.1 }, { rest: 'warm', skin: 'ruddy2', hair: 'curls', tint: '#3d2a1c', brows: 8, eyes: 'brown' }),
  philon: P('m', 0.65, -0.3, -0.3, { long: 0.5, brow: 0.6, hump: 0.4, nose: 0.3, noseLong: 0.4, bags: 0.5, smile: 0.1, hollow: 0.4 }, { rest: 'open', skin: 'old', hair: 'curls', tint: '#6b635a', brows: 4, eyes: 'brown', beard: '#756c62' }),
  bostar: P('m', 0.1, -0.2, 0.4, { oval: 0.4, bone: 0.7, noseWide: 0.5, lipUp: 0.5, lipLow: 0.6, smile: 0.3, eye: 0.2, corner: 0.3 }, { rest: 'keen', skin: 'african', hair: 'curls', tint: '#15110f', brows: 5, eyes: 'brown' }),
  sabinus: P('m', 0.2, -0.4, 0, { long: 0.3, wedge: 0.3, eye: 0.4, eyeOpen: 0.5, browY: 0.5, nose: 0.5, tip: 0.4, chin: -0.3, smile: 0.1 }, { rest: 'open', skin: 'young', hair: 'curls', tint: '#6a4a2a', brows: 3, eyes: 'brown' }),
  chelidon: P('f', 0.1, -0.1, 0, { oval: 0.4, wedge: 0.4, eye: 0.4, corner: 0.7, lipUp: 0.4, lipLow: 0.5, smile: 0.5, bone: 0.5, nose: 0.2 }, { rest: 'dry', skin: 'fyoung2', hair: 'knot', tint: '#1d1512', brows: 10, eyes: 'brown' }),
  // his house
  mother: P('f', 0.8, -0.2, -0.2, { oval: 0.3, bone: 0.5, hump: 0.3, noseLong: 0.2, lines: 0.5, browY: 0.2, bags: 0.4, lipUp: -0.3 }, { rest: 'tired', skin: 'fold', hair: 'knot', tint: '#a39a8e', brows: 6, eyes: 'grey' }),
  cornelia: P('f', 0.05, -0.15, 0, { oval: 0.7, eye: 0.4, greek: 0.5, noseLong: 0.1, browY: 0.2, lipUp: 0.1, bone: 0.3, chinWide: -0.2, neck: -0.3 }, { rest: 'open', skin: 'fyoung', hair: 'tail', tint: '#3a2417', brows: 6, eyes: 'blue' }),
  vibia: P('f', 0.15, 0.1, 0.1, { wedge: 0.3, broad: 0.1, bone: 0.4, chin: 0.3, hump: 0.2, nose: 0.2, browA: 0.3, lipLow: 0.2, smile: -0.1, eye: 0.2 }, { rest: 'keen', skin: 'fyoung2', hair: 'knot', tint: '#7d5230', brows: 6, eyes: 'green' }),
  aelia: P('f', 0, 0.15, 0, { round: 0.4, cheek: 0.3, eye: 0.5, eyeOpen: 0.3, tip: 0.4, nose: -0.2, smile: 0.7, mouth: 0.3, lipLow: 0.5, lipUp: 0.3 }, { rest: 'warm', skin: 'fyoung', hair: 'tail', tint: '#251a14', brows: 10, eyes: 'brown' }),
  boy: child(P('m', 0, -0.2, -0.5, { browY: 0.3, round: 0.2, eye: 0.35, eyeOpen: 0.25, nose: -0.3, noseLong: -0.2, tip: 0.3, chinWide: -0.3, cheek: 0.2, neck: -0.3 }, { rest: 'warm', skin: 'young', hair: 'waves', tint: '#5a4028', brows: 3, eyes: 'brown' }), 'male', 0.75),
  girl: child(P('f', 0, 0, -0.4, { round: 0.2, eye: 0.15, eyeOpen: 0.2, nose: -0.2, noseLong: -0.2, tip: 0.3, cheek: 0.2, lipLow: 0.2 }, { rest: 'warm', skin: 'fyoung', hair: 'tail', tint: '#4a2f1e', brows: 6, eyes: 'brown' }), 'female', 0.7),
  // the faces the player can choose
  hero0: P('m', 0.05, 0, 0.5, { oval: 0.3, jaw: 0.4, chin: 0.3, hump: 0.3, nose: 0.3, bone: 0.3, browY: -0.1 }, { rest: 'keen', skin: 'young', hair: 'waves', tint: '#2f2219', brows: 1, eyes: 'brown' }),
  hero1: P('m', 0.05, -0.2, 0.4, { long: 0.4, bone: 0.6, hollow: 0.4, nose: 0.5, noseLong: 0.3, hump: 0.4, lipUp: -0.1, browZ: 0.2 }, { rest: 'proud', skin: 'mid', hair: 'waves', tint: '#1c1613', brows: 11, eyes: 'grey' }),
  hero2: P('m', 0, 0.05, 0.7, { broad: 0.3, jaw: 0.7, chinWide: 0.5, cleft: 0.5, noseWide: 0.2, bulb: 0.2, smile: 0.3, mouth: 0.2, neck: 0.4 }, { rest: 'dry', skin: 'ruddy2', hair: 'curls', tint: '#4e321c', brows: 8, eyes: 'green' }),
  hero3: P('m', 0.12, -0.1, 0.5, { wedge: 0.3, bone: 0.4, corner: 0.2, greek: 0.4, chin: 0.4, browA: 0.3, lipLow: 0.2 }, { rest: 'keen', skin: 'dark', hair: 'crop', tint: '#17110e', brows: 7, eyes: 'brown' }),
  // faces for the crowd: senators, tradesmen, women in the street
  old1: P('m', 0.9, -0.2, -0.3, { long: 0.3, noseLong: 0.5, bags: 0.7, bulb: 0.3, double: 0.2, browY: 0.3 }, { rest: 'tired', skin: 'old', hair: 'crop', tint: '#d6cfc2', brows: 4, eyes: 'grey' }),
  man1: P('m', 0.3, 0.35, 0.1, { round: 0.5, full: 0.4, noseWide: 0.3, smile: 0.3, double: 0.3 }, { rest: 'warm', skin: 'ruddy2', hair: 'waves', tint: '#3b2f26', brows: 8, eyes: 'brown' }),
  man2: P('m', 0.5, -0.5, 0.2, { long: 0.5, hollow: 0.7, bone: 0.4, noseLong: 0.5, hump: 0.6, bags: 0.4, chinWide: -0.3, lipUp: -0.3 }, { rest: 'tired', skin: 'dark', hair: 'crop', tint: '#2a221c', brows: 11, eyes: 'brown' }),
  man3: P('m', 0.15, 0.3, 0.8, { broad: 0.5, jaw: 0.8, neck: 0.8, noseWide: 0.6, bulb: 0.5, browZ: 0.6, eye: -0.3, lipLow: 0.4 }, { rest: 'stern', skin: 'ruddy2', hair: 'crop', tint: '#6b4a2c', brows: 9, eyes: 'blue' }),
  man4: P('m', 0, -0.35, -0.4, { oval: 0.6, wedge: 0.4, eye: 0.5, eyeOpen: 0.4, nose: 0.3, tip: 0.5, chin: -0.4, chinWide: -0.4, neck: -0.4 }, { rest: 'open', skin: 'young2', hair: 'waves', tint: '#7d5c36', brows: 3, eyes: 'green' }),
  man5: P('m', 0.7, 0.6, 0, { round: 0.6, full: 0.7, double: 0.7, bags: 0.8, bulb: 0.8, noseWide: 0.5, browY: 0.3, lines: 0.5 }, { rest: 'open', skin: 'ruddy', hair: 'curls', tint: '#a89c8a', brows: 5, eyes: 'grey' }),
  man6: P('m', 0.25, 0, 0.3, { bone: 0.6, noseWide: 0.6, lipUp: 0.6, lipLow: 0.7, jaw: 0.3, corner: 0.2, broad: 0.2 }, { rest: 'keen', skin: 'african', hair: 'crop', tint: '#120f0d', brows: 7, eyes: 'brown' }),
  old2: P('m', 0.95, 0.1, -0.2, { wedge: 0.3, hump: 0.7, nose: 0.4, noseLong: 0.4, hollow: 0.5, bags: 0.6, lipUp: -0.7, smile: -0.2, chin: 0.4, aged: 0.5 }, { rest: 'dry', skin: 'old', hair: 'crop', tint: '#bdb3a4', brows: 9, eyes: 'brown' }),
  woman2: P('f', 0.7, -0.3, 0, { long: 0.3, bone: 0.5, hollow: 0.4, noseLong: 0.4, hump: 0.4, lipUp: -0.4, bags: 0.4 }, { rest: 'stern', skin: 'fold', hair: 'knot', tint: '#6f655b', brows: 6, eyes: 'brown' }),
  woman3: P('f', 0.1, 0.05, 0.1, { broad: 0.3, cheek: 0.3, eye: 0.3, noseWide: 0.3, lipLow: 0.4, chin: 0.2, browA: 0.2 }, { rest: 'keen', skin: 'fyoung2', hair: 'tail', tint: '#4b2c18', brows: 12, eyes: 'green' }),
  woman1: P('f', 0.4, 0.3, 0, { round: 0.4, full: 0.3, noseWide: 0.2, smile: 0.2 }, { rest: 'tired', skin: 'fmid', hair: 'knot', tint: '#3a2a20', brows: 2, eyes: 'brown' }),
};
// each man's son is mostly his father, and the rest of him his mother's people
for (const [i, by, share, look] of [[0, 'cornelia', 0.3, { hair: 'curls', tint: '#3d2a1c', eyes: 'brown', brows: 3, skin: 'young', rest: 'open' }], [1, 'drusus', 0.35, { hair: 'waves', tint: '#2a1d15', eyes: 'grey', brows: 1, skin: 'young2', rest: 'stern' }], [2, 'sabinus', 0.3, { hair: 'waves', tint: '#5d3d20', eyes: 'green', brows: 7, skin: 'young', rest: 'warm' }], [3, 'naso', 0.35, { hair: 'curls', tint: '#1a1310', eyes: 'brown', brows: 8, skin: 'dark', rest: 'dry' }]]) {
  const a = PEOPLE['hero' + i], b = by === 'cornelia' ? { mix: mix('m', 0, -0.15, 0.1, { oval: 0.7, eye: 0.4, greek: 0.5, browY: 0.2, bone: 0.3, chinWide: -0.2 }) } : PEOPLE[by], m = {}; for (const [q, w] of [[a.mix, 1 - share], [b.mix, share]]) for (const [k, v] of Object.entries(q)) if (!k.startsWith('expression')) m[k] = (m[k] || 0) + v * w; for (const [k, v] of Object.entries(REST[look.rest])) m[UNIT + k] = v; PEOPLE['hero' + (4 + i)] = { mix: m, sex: 'm', old: 0, ...look };
}
// a skin is one of MakeHuman's, warmed or browned: [file, how much of each colour]
const SKINS = {
  young: ['young_caucasian_male', [0.93, 0.86, 0.8]], young2: ['young_caucasian_male2', [0.97, 0.9, 0.84]], mid: ['middleage_caucasian_male', [0.93, 0.85, 0.77]], old: ['old_caucasian_male', [0.95, 0.87, 0.8]], ruddy: ['old_caucasian_male', [0.97, 0.84, 0.77]], ruddy2: ['middleage_caucasian_male', [0.98, 0.82, 0.74]],
  dark: ['young_caucasian_male', [0.78, 0.66, 0.55]], african: ['young_african_male_bare', [1.12, 1.08, 1.03]], fyoung: ['young_caucasian_female', [0.96, 0.87, 0.79]], fyoung2: ['young_caucasian_female2', [0.94, 0.85, 0.77]], fmid: ['middleage_caucasian_female', [0.97, 0.89, 0.82]], fold: ['old_caucasian_female', [0.96, 0.88, 0.81]],
};

// some have been taken from portraits (tools/likeness): the shape of the whole body, and a skin of their own
const LIKE = 'assets-src/likeness/', drawn = new Set(Object.keys(PEOPLE).filter((id) => existsSync(LIKE + `t_${id}.png`)));
const shaped = (id) => { if (!drawn.has(id)) return uneven(shape(PEOPLE[id].mix), id); const b = readFileSync(LIKE + `p_${id}.f32`); const P = new Float32Array(new Uint8Array(b).buffer), up = JSON.parse(readFileSync(LIKE + `p_${id}.json`)).up || 0; if (up) for (let i = 1; i < P.length; i += 3) P[i] -= up;
  if (PEOPLE[id].sex === 'm') { const own = shape(PEOPLE[id].mix), e = eyesAt(P)[1]; for (let i = 0; i < 13380; i++) { const t = Math.min(1, Math.max(0, (P[i * 3 + 1] - e + 2.25) / 1.05)), k = 1 - t * t * (3 - 2 * t); for (let q = 0; q < 3; q++) P[i * 3 + q] += (own[i * 3 + q] - P[i * 3 + q]) * k; }
    const w = new Float32Array(13380); for (let i = 0; i < 13380; i++) { const y = P[i * 3 + 1] - e; w[i] = ramp(-2.4, -2.1, y) * ramp(-1.12, -1.35, y) * ramp(1.1, 0.8, Math.abs(P[i * 3])); }
    for (let t = 0; t < 45; t++) { const o = P.slice(0, 40140); for (let i = 0; i < 13380; i++) if (w[i] > 0.01 && nextTo[i].length) for (let q = 0; q < 3; q++) { let s = 0; for (const k of nextTo[i]) s += o[k * 3 + q]; P[i * 3 + q] = o[i * 3 + q] + (s / nextTo[i].length - o[i * 3 + q]) * w[i] * 0.7; } } } // (from the collar down a man keeps the body his armour was made for)
  return P; };
for (const id of drawn) PEOPLE[id].skin = id;
// ---------- what is kept of the skin ----------
const first = shape(PEOPLE.hero0.mix), L0 = await layBody(first, { fist: false, fit: true }), { F, U, weights, N, mesh } = L0, name = (b) => BONES[b];
const main = (v) => name(weights[v][0][0]);
const wanted = (v) => { const b = main(v), x = L0.P[v * 3], y = L0.P[v * 3 + 1]; return /^(Head|neck_01|lowerarm|hand|foot|ball)/.test(b) || (/^(spine_03|clavicle)/.test(b) && y > 1.33 && Math.abs(x) < 0.2) || (/^upperarm/.test(b) && Math.abs(x) > 0.3) || (/^(calf|thigh)/.test(b) && y < 0.62); };
const lift = { head: [1290, 340, 758, 1430], hands: [720, 1590, 880, 458], feet: [40, 1640, 720, 408] }, W = 760, H = 2230;
const PLACE = { head: [0, 0], hands: [0, 1430], feet: [0, 1840] }, small = { head: 1, hands: 0.86, feet: 0.86 };
const uvAt = (u) => { // where a point of the old picture lies on the new one
  const x = mesh.uvs[u * 2] * 2048, y = (1 - mesh.uvs[u * 2 + 1]) * 2048;
  for (const k of ['head', 'hands', 'feet']) { const [l, t, w, h] = lift[k]; if (x >= l && x <= l + w && y >= t && y <= t + h) return [(PLACE[k][0] + (x - l) * small[k]) / W, 1 - (PLACE[k][1] + (y - t) * small[k]) / H]; }
  return null;
};
// the arms and shins lie on the part of the picture that is left out: they borrow a plain patch of the back of the hand
const PLAIN = [(PLACE.head[0] + 722) / W, 1 - (PLACE.head[1] + 48) / H];
const seen = new Map(), corner = [], cuv = [], tri = [], vert = new Map(), verts = [];
const V = (v) => { if (!vert.has(v)) { vert.set(v, verts.length); verts.push(v); } return vert.get(v); };
for (let f = 0; f < F.length; f += 4) {
  const v = [F[f], F[f + 1], F[f + 2], F[f + 3]], u = [U[f], U[f + 1], U[f + 2], U[f + 3]]; if (v.some((i) => i >= 13380) || !v.some(wanted)) continue;
  const inside = u.map(uvAt), plain = inside.some((x) => !x);
  const c = v.map((x, k) => { const key = x * 65536 + (plain ? 0 : u[k] + 1); if (!seen.has(key)) { seen.set(key, corner.length); corner.push(V(x)); cuv.push(...(plain ? [PLAIN[0] + Math.sin(L0.P[x * 3 + 2] * 14) * 0.03, PLAIN[1] + Math.sin(L0.P[x * 3 + 1] * 9 + L0.P[x * 3] * 9) * 0.012] : inside[k])); } return seen.get(key); });
  tri.push(c[0], c[1], c[2]); if (v[3] !== v[2] && v[3] !== v[0]) tri.push(c[0], c[2], c[3]);
}
let reliefPicture = null; const out = { meta: { bones: BONES, scale: 2.2 / 32767, parts: {}, people: {}, textures: {} }, arrays: [] };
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
// (below the neck every woman is the one the gowns are cut for, so that a neckline lies as close on one as on another)
// (and where the two meet, the pit of the throat is drawn out smooth)
const nextTo = (() => { const nb = Array.from({ length: 13380 }, () => new Set()), f = mesh.faceVerts; for (let i = 0; i < f.length; i += 4) { const v = [f[i], f[i + 1], f[i + 2], f[i + 3]]; if (v.some((k) => k >= 13380)) continue; for (let k = 0; k < 4; k++) if (v[k] !== v[(k + 1) % 4]) { nb[v[k]].add(v[(k + 1) % 4]); nb[v[(k + 1) % 4]].add(v[k]); } } return nb.map((s) => [...s]); })();
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function easeThroat(P) { const w = new Float32Array(13380); for (let i = 0; i < 13380; i++) { const y = P[i * 3 + 1], z = P[i * 3 + 2]; if (Math.abs(P[i * 3]) < 0.10) w[i] = ramp(1.435, 1.46, y) * ramp(1.545, 1.515, y) * ramp(0.0, 0.03, z) * ramp(0.1, 0.06, Math.abs(P[i * 3])); } for (let t = 0; t < 40; t++) { const o = P.slice(0, 40140); for (let i = 0; i < 13380; i++) if (w[i] > 0.01 && nextTo[i].length) for (let q = 0; q < 3; q++) { let s = 0; for (const k of nextTo[i]) s += o[k * 3 + q]; P[i * 3 + q] = o[i * 3 + q] + (s / nextTo[i].length - o[i * 3 + q]) * w[i] * 0.7; } } }
const DUMMY = await layBody(shape({ 'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-averagemuscle-averageweight': 1 }), { fist: false, fit: true, woman: true });
for (const [id, who] of Object.entries(PEOPLE)) {
  const pts = shaped(id), L = await layBody(pts, { fist: false, fit: true, woman: who.sex === 'f' }), skin = new Float32Array(verts.length * 3);
  if (who.sex === 'f') for (let i = 0; i < 13380; i++) { const t = Math.min(1, Math.max(0, (DUMMY.P[i * 3 + 1] - 1.475) / 0.055)), k = 1 - t * t * (3 - 2 * t); for (let q = 0; q < 3; q++) L.P[i * 3 + q] += (DUMMY.P[i * 3 + q] - L.P[i * 3 + q]) * k; }
  if (who.sex === 'f') easeThroat(L.P);
  verts.forEach((v, i) => { for (let k = 0; k < 3; k++) skin[i * 3 + k] = L.P[v * 3 + k]; });
  const fit = (p) => { const q = worn(pts, p); for (let i = 0; i < q.length; i += 3) { const r = L.onHead(q[i], q[i + 1], q[i + 2]); q[i] = r[0]; q[i + 1] = r[1]; q[i + 2] = r[2]; } return store(i16(q)); };
  const e = { sex: who.sex, skin: who.skin, tint: who.tint, eyes: who.eyes, hair: who.hair, brows: 'brow' + who.brows, beard: who.beard, at: {} };
  e.at.skin = store(i16(skin)); e.at.eyes = fit(part('eyes', 'eyes_low-poly')); e.at.lash = fit(part('lash', 'eyelashes_eyelashes01')); e.at.brow = fit(part(e.brows, `eyebrows_eyebrow${String(who.brows).padStart(3, '0')}`)); if (CARDS.has(who.hair)) e.at.hair = fit(part(who.hair, 'hair_' + HAIR[who.hair]));
  { const all = Float32Array.from(skin), balls = new Float32Array(out.arrays[e.at.eyes]).map((v) => v * out.meta.scale), BP = out.meta.parts.eyes, bc = out.arrays[BP.corner], bt = Uint32Array.from(out.arrays[BP.tri], (i) => bc[i]), { open, bend } = shadeOf(all, Uint32Array.from(tri, (i) => corner[i]), [[balls, bt]]); // how shut in, and how curved, for the light
    e.at.shade = store(Uint8Array.from({ length: verts.length * 2 }, (_, i) => Math.max(0, Math.min(255, Math.round(i & 1 ? 128 + bend[i >> 1] * 0.8 : open[i >> 1] * 255))))); }
  if (drawn.has(id)) { e.drawn = 1; const l = JSON.parse(readFileSync(`${LIKE}t_${id}.json`)).line; if (l && l[0] > 0.06) e.line = l.slice(0, 8); /* where her hair starts, from her portrait */ } e.old = who.old; out.meta.people[id] = e;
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
// ---------- the lie of the skin (relief.mjs), laid out on the skin's picture: what everybody has above, what the years add below ----------
{
  const plain = await layBody(shape(mix('m', 0, 0, 0)), { fist: false, fit: true }), E = [0, 0, 0], q = worn(shape(mix('m', 0, 0, 0)), readPack('proxies/eyes_low-poly.pack')); for (let i = 0; i < q.length; i += 3) { const r = plain.onHead(q[i], q[i + 1], q[i + 2]); for (let k = 0; k < 3; k++) E[k] += r[k] / (q.length / 3); }
  const at = (c, k) => (plain.P[verts[corner[c]] * 3 + k] - E[k]) * 1000, face = (c) => at(c, 1) > -178 && at(c, 1) < 78 && at(c, 2) > -78, T = []; let u0 = 1, u1 = 0, v0 = 1, v1 = 0, mm = 0, px = 0;
  const vs = [...corner.keys()].filter(face).map((i) => cuv[i * 2 + 1]).sort((a, b) => a - b), vm = vs[vs.length >> 1];
  for (let t = 0; t < tri.length; t += 3) { const c = [tri[t], tri[t + 1], tri[t + 2]]; if (!c.every((i) => face(i) && Math.abs(cuv[i * 2 + 1] - vm) * H < 300 && Math.abs(cuv[i * 2] - PLAIN[0]) > 1e-3)) continue; const ys = c.map((i) => cuv[i * 2 + 1]), xs = c.map((i) => cuv[i * 2]); if (Math.min(...ys) < 1 - 1430 / H) continue; T.push(c); for (const i of c) { u0 = Math.min(u0, cuv[i * 2]); u1 = Math.max(u1, cuv[i * 2]); v0 = Math.min(v0, cuv[i * 2 + 1]); v1 = Math.max(v1, cuv[i * 2 + 1]); } mm += Math.hypot(...[0, 1, 2].map((k) => at(c[0], k) - at(c[1], k))); px += Math.hypot((xs[0] - xs[1]) * W, (ys[0] - ys[1]) * H); }
  const Z = 1.9, w = Math.ceil((u1 - u0) * W * Z), h = Math.ceil((v1 - v0) * H * Z), A = [0, 1].map(() => new Float32Array(w * h)), full = new Uint8Array(w * h); console.log('  relief', w, 'x', h, (mm / px).toFixed(3), 'mm to a pixel');
  for (const c of T) { const p = c.map((i) => [(cuv[i * 2] - u0) * W * Z, (v1 - cuv[i * 2 + 1]) * H * Z]), D = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (Math.abs(D) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...p.map((k) => k[1])) - 1)); y <= Math.min(h - 1, Math.max(...p.map((k) => k[1])) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...p.map((k) => k[0])) - 1)); x <= Math.min(w - 1, Math.max(...p.map((k) => k[0])) + 1); x++) { const b = ((x + 0.5 - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (y + 0.5 - p[0][1])) / D, g = ((p[1][0] - p[0][0]) * (y + 0.5 - p[0][1]) - (x + 0.5 - p[0][0]) * (p[1][1] - p[0][1])) / D, a = 1 - b - g, out = Math.min(a, b, g); if (out < -0.12 || (out < 0 && full[y * w + x])) continue; const at3 = [0, 1, 2].map((k) => at(c[0], k) * a + at(c[1], k) * b + at(c[2], k) * g), r = reliefAt(...at3), edge = Math.min(1, Math.max(0, (at3[1] + 176) / 12)) * Math.min(1, Math.max(0, (at3[2] + 74) / 20)); A[0][y * w + x] = r[0] * edge; A[1][y * w + x] = r[1] * edge; full[y * w + x] = 1; } }
  const g = Buffer.alloc(w * h * 2); A.forEach((a, k) => a.forEach((v, i) => { g[k * w * h + i] = Math.round(127.5 + 127.5 * Math.sign(v) * Math.min(1, Math.sqrt(Math.abs(v) / 1.2))); })); { let best = 1e9; verts.forEach((v, i) => { const d = Math.hypot(plain.P[v * 3] - E[0], (plain.P[v * 3 + 1] - E[1]) * 1 + 0.0765, (plain.P[v * 3 + 2] - E[2]) - 0.020); if (d < best) { best = d; out.meta.parts.skin.mouth = i; } }); } out.meta.relief = { box: [u0, v0, u1 - u0, v1 - v0], mm: [W * mm / px, H * mm / px] };
  reliefPicture = sharp(g, { raw: { width: w, height: h * 2, channels: 1 } }); if (process.env.SEE) await reliefPicture.clone().png().toFile(process.env.SEE);
}
// ---------- pictures ----------
const tex = async (key, img, quality = 80) => { const b = await img.webp({ quality, alphaQuality: 85 }).toBuffer(); out.meta.textures[key] = store(new Uint8Array(b)); console.log(' ', key, (b.length / 1024).toFixed(0) + ' KB'); };
for (const key of new Set(Object.values(PEOPLE).map((w) => w.skin))) if (drawn.has(key)) {
  // her own: the head as it was photographed, and her hands and feet brought to the colour of her face
  const Z = 1.5, t = JSON.parse(readFileSync(LIKE + `t_${key}.json`)), of = PEOPLE[key].old > 0.55 ? 'old' : PEOPLE[key].old > 0.4 ? 'middleage' : 'young', src = TEX + `skin_${of}_caucasian_${PEOPLE[key].sex === 'f' ? 'female' : 'male'}.jpg`, r = t.skin.map((v, k) => v / t.plain[k]), cut = [{ input: await sharp(LIKE + `t_${key}.png`).toBuffer(), left: 0, top: 0 }];
  for (const k of ['hands', 'feet']) { const [left, top, width, height] = lift[k]; cut.push({ input: await sharp(src).extract({ left, top, width, height }).resize(Math.round(width * small[k] * Z), Math.round(height * small[k] * Z)).linear(r, [0, 0, 0]).png().toBuffer(), left: Math.round(PLACE[k][0] * Z), top: Math.round(PLACE[k][1] * Z) }); }
  const flat = await sharp({ create: { width: W * Z, height: H * Z, channels: 3, background: { r: Math.round(t.skin[0]), g: Math.round(t.skin[1]), b: Math.round(t.skin[2]) } } }).composite(cut).png().toBuffer();
  await tex('skin_' + key, sharp(flat), 82);
} else {
  const [file, tone] = SKINS[key], src = TEX + `skin_${file}.jpg`, cut = [];
  for (const k of ['head', 'hands', 'feet']) { const [left, top, width, height] = lift[k]; cut.push({ input: await sharp(src).extract({ left, top, width, height }).resize(Math.round(width * small[k]), Math.round(height * small[k])).png().toBuffer(), left: PLACE[k][0], top: PLACE[k][1] }); }
  const flat = await sharp({ create: { width: W, height: H, channels: 3, background: '#c79a7c' } }).composite(cut).png().toBuffer();
  await tex('skin_' + key, sharp(flat).linear(tone, [0, 0, 0]), 86);
}
for (const key of new Set(Object.values(PEOPLE).map((w) => w.hair).filter((h) => CARDS.has(h)))) { // hair in greys, so that it can be dyed any colour
  const src = sharp(TEX + `hair_${HAIR[key]}.png`).ensureAlpha().resize(768, 768), a = await src.clone().extractChannel(3).raw().toBuffer(), g = await src.clone().removeAlpha().greyscale().raw().toBuffer();
  let sum = 0, n = 0; for (let i = 0; i < g.length; i++) if (a[i] > 128) { sum += g[i]; n++; } const mean = sum / n, rgba = Buffer.alloc(g.length * 4);
  for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, 128 + (g[i] - mean) * Math.min(2.4, 62 / mean + 0.6))); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = a[i]; }
  await tex('hair_' + key, sharp(rgba, { raw: { width: 768, height: 768, channels: 4 } }), 72);
}
await tex('lash', sharp(TEX + 'eyelashes_eyelashes01.png').ensureAlpha().resize(256, 256, { fit: 'fill' }), 80);

await tex('relief', reliefPicture, 90);

// ---------- one file: the length of the notes, the notes, then the arrays ----------
let at = 0; const KIND = { Uint8Array: 0, Uint16Array: 1, Int16Array: 2 };
out.meta.list = out.arrays.map((a) => { const r = [KIND[a.constructor.name], at, a.length]; at += a.byteLength + ((4 - (a.byteLength % 4)) % 4); return r; });
const notes = Buffer.from(JSON.stringify(out.meta)), body = Buffer.alloc(at); out.arrays.forEach((a, i) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(body, out.meta.list[i][1]));
const lead = Buffer.alloc(4); lead.writeUInt32LE(notes.length); const file = gzipSync(Buffer.concat([lead, notes, body]), { level: 9 });
writeFileSync('src/assets/cast.bin', file);
console.log(Object.keys(PEOPLE).length, 'people;', verts.length, 'points and', tri.length / 3, 'triangles of skin;', (file.length / 1048576).toFixed(2), 'MB');
