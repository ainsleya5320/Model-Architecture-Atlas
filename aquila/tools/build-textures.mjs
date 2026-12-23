// Builds the game's textures from CC0/CC-BY sources + procedural tiles.
//   src/assets/atlas_col.jpg, atlas_nor.jpg, atlas_orm.jpg  (2048², 512px tiles; the head scan takes the top-left 1024²)
//   src/assets/sky.jpg, src/assets/terrain_*.jpg (terrain_rough.jpg: how rough each kind of ground is)
import sharp from 'sharp';
import fs from 'node:fs';
import { eyesPng, eyesMask } from './eyes.mjs';
const PH = 'assets-src/polyhaven/';
const A = 2048, T = 512;
// Tile slots (column,row). Keep in sync with src/soldier/atlas.js
export const TILES = {
  skin: [2, 0], cloth: [3, 0], bands: [2, 1], steel: [3, 1],
  bronze: [0, 2], mail: [1, 2], leather: [2, 2], wood: [3, 2],
  hair: [0, 3], plaid: [1, 3], scutum: [2, 3], gshield: [3, 3],
};
const EYE_IRIS = +(process.env.EYE_IRIS || 13);
let seed = 1234567;
const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
const clamp = (x, a = 0, b = 255) => Math.max(a, Math.min(b, x));

// ---- small value-noise helper (tileable) ----
function noiseTile(size, cells, octaves = 4) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const c = cells << o, g = new Float32Array(c * c).map(() => rnd());
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = (x / size) * c, fy = (y / size) * c, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % c) * c + (x0 % c)], b = g[(y0 % c) * c + ((x0 + 1) % c)], d = g[((y0 + 1) % c) * c + (x0 % c)], e = g[((y0 + 1) % c) * c + ((x0 + 1) % c)];
      out[y * size + x] += amp * (a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy);
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
const rgb = (size, fn) => { const b = Buffer.alloc(size * size * 3); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const c = fn(x, y); const i = (y * size + x) * 3; b[i] = clamp(c[0]); b[i + 1] = clamp(c[1]); b[i + 2] = clamp(c[2]); } return sharp(b, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer(); };
// height field (Float32Array, 0..1) -> tangent-space normal map
const normalFromHeight = (size, h, strength) => rgb(size, (x, y) => {
  const g = (xx, yy) => h[((yy + size) % size) * size + ((xx + size) % size)];
  const dx = (g(x + 1, y) - g(x - 1, y)) * strength, dy = (g(x, y + 1) - g(x, y - 1)) * strength;
  const l = Math.hypot(dx, dy, 1);
  return [128 - (dx / l) * 127, 128 + (dy / l) * 127, 128 + (1 / l) * 127];
});
const flatNormal = (size) => rgb(size, () => [128, 128, 255]);
const constTile = (size, c) => rgb(size, () => c);
const src = (name, map, size = T) => sharp(`${PH}${name}_${map}_1k.jpg`).resize(size, size);

async function grey(input) { return sharp(await input.toBuffer()).greyscale().normalise(); }

const col = [], nor = [], orm = [];
const put = (list, buf, slot, size = T) => list.push({ input: buf, left: slot[0] * T, top: slot[1] * T });

// ---------- head scan (1024² top-left) ----------
{
  // open eyes are painted over the scan's closed lids: see eyes.mjs
  const eyes = await eyesPng(undefined, 0.85);
  const head = await sharp('assets-src/head/Map-COL.jpg').composite([{ input: eyes }]).modulate({ saturation: 0.92 }).png().toBuffer();
  col.push({ input: head, left: 0, top: 0 });
  // the eyeballs are smooth and wet; and the scan's shut lids leave no mark on them
  nor.push({ input: await sharp('assets-src/head/Infinite-Level_02_Tangent_SmoothUV.jpg').composite([{ input: await eyesMask('#8080ff', 7) }]).png().toBuffer(), left: 0, top: 0 });
  orm.push({ input: await sharp(await constTile(1024, [255, 150, 0])).composite([{ input: await eyesMask('#ff3800', -1) }]).png().toBuffer(), left: 0, top: 0 });
}
// average neck/skin tone from the scan, so body skin matches the head
const tone = await sharp('assets-src/head/Map-COL.jpg').extract({ left: 380, top: 760, width: 260, height: 120 }).stats();
const skinTone = tone.channels.slice(0, 3).map((c) => c.mean);
console.log('skin tone', skinTone.map(Math.round));

// ---------- skin ----------
{
  const n = noiseTile(T, 6, 4), n2 = noiseTile(T, 48, 2);
  put(col, await rgb(T, (x, y) => { const v = 0.9 + 0.16 * n[y * T + x] + 0.05 * (n2[y * T + x] - 0.5); return [skinTone[0] * v, skinTone[1] * v * 0.985, skinTone[2] * v * 0.97]; }), TILES.skin);
  put(nor, await flatNormal(T), TILES.skin);
  put(orm, await constTile(T, [255, 158, 0]), TILES.skin);
}
// ---------- cloth (neutral, tinted per soldier) ----------
{
  const g = await (await grey(src('hessian_230', 'Diffuse'))).raw().toBuffer();
  const n = noiseTile(T, 5, 3);
  put(col, await rgb(T, (x, y) => { const v = 178 + (g[y * T + x] - 128) * 0.55 + 30 * (n[y * T + x] - 0.3); return [v, v, v]; }), TILES.cloth);
  put(nor, await src('hessian_230', 'nor_gl').png().toBuffer(), TILES.cloth);
  put(orm, await constTile(T, [255, 240, 0]), TILES.cloth);
}
// ---------- steel: wear mask shared by plate tiles ----------
const wear = await (await grey(src('rusty_metal_02', 'Diffuse'))).raw().toBuffer();
const streak = noiseTile(T, 64, 2);
const blotch = noiseTile(T, 4, 4);
// ---------- lorica segmentata lames: 8 horizontal bands per tile ----------
{
  const BANDS = 8, bh = T / BANDS;
  const h = new Float32Array(T * T);
  const c = await rgb(T, (x, y) => {
    const t = (y % bh) / bh; // 0 top of lame .. 1 bottom edge
    let v = 122 + 34 * Math.sin(t * Math.PI * 0.9 + 0.2) - (t > 0.9 ? 85 * (t - 0.9) / 0.1 : 0) + (t < 0.06 ? 30 : 0);
    v += (streak[((y * 7) % T) * T + x] - 0.5) * 26 + (blotch[y * T + x] - 0.5) * 34;
    const w = wear[y * T + x] / 255; // darker = rust spots in source
    const rust = Math.max(0, 0.42 - w) * 1.6;
    // rivets along each lame near its lower edge
    const rx = (x % 64) - 32, ry = (y % bh) - bh * 0.72, rd = Math.hypot(rx, ry);
    const rivet = rd < 4.2 ? 1 : 0;
    h[y * T + x] = (t < 0.92 ? 0.55 + 0.25 * t : 0.1) + (rivet ? 0.25 : 0);
    if (rivet) return [182, 150, 84];
    return [v * (1 - rust) + 96 * rust, v * (1 - rust) + 66 * rust, (v + 4) * (1 - rust) + 44 * rust];
  });
  put(col, c, TILES.bands);
  put(nor, await normalFromHeight(T, h, 5), TILES.bands);
  put(orm, await rgb(T, (x, y) => { const w = wear[y * T + x] / 255; const rust = Math.max(0, 0.42 - w) * 1.6; return [255, 92 + 90 * rust + 40 * (blotch[y * T + x] - 0.5), 255 * (1 - 0.8 * rust)]; }), TILES.bands);
}
// ---------- plain steel (helmets, blades) ----------
{
  put(col, await rgb(T, (x, y) => { let v = 150 + (streak[y * T + ((x * 5) % T)] - 0.5) * 22 + (blotch[y * T + x] - 0.5) * 40; const w = wear[y * T + x] / 255; const rust = Math.max(0, 0.36 - w) * 1.3; return [v * (1 - rust) + 92 * rust, v * (1 - rust) + 64 * rust, (v + 5) * (1 - rust) + 44 * rust]; }), TILES.steel);
  put(nor, await normalFromHeight(T, streak, 0.6), TILES.steel);
  put(orm, await rgb(T, (x, y) => { const w = wear[y * T + x] / 255; const rust = Math.max(0, 0.36 - w) * 1.3; return [255, 84 + 100 * rust + 46 * (blotch[y * T + x] - 0.5), 255 * (1 - 0.8 * rust)]; }), TILES.steel);
}
// ---------- bronze / brass ----------
{
  put(col, await rgb(T, (x, y) => { const v = 0.82 + 0.3 * (blotch[y * T + x] - 0.5) + 0.12 * (streak[y * T + x] - 0.5); const w = wear[(y * T + x)] / 255; const pat = Math.max(0, 0.3 - w) * 1.5; return [176 * v * (1 - pat) + 70 * pat, 132 * v * (1 - pat) + 84 * pat, 62 * v * (1 - pat) + 62 * pat]; }), TILES.bronze);
  put(nor, await normalFromHeight(T, blotch, 0.8), TILES.bronze);
  put(orm, await rgb(T, (x, y) => [255, 96 + 50 * (blotch[y * T + x] - 0.5), 255]), TILES.bronze);
}
// ---------- mail (lorica hamata) ----------
{
  const h = new Float32Array(T * T), P = 16;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const row = Math.floor(y / (P / 2)), ox = (row % 2) * (P / 2);
    const cx = ((x + ox) % P) - P / 2, cy = (y % (P / 2)) - P / 4;
    const d = Math.abs(Math.hypot(cx, cy * 1.7) - P * 0.33);
    h[y * T + x] = Math.max(0, 1 - d / 2.4);
  }
  put(col, await rgb(T, (x, y) => { const v = 52 + 112 * h[y * T + x] + 26 * (blotch[y * T + x] - 0.5); return [v, v, v + 3]; }), TILES.mail);
  put(nor, await normalFromHeight(T, h, 2.2), TILES.mail);
  put(orm, await rgb(T, (x, y) => [255, 120 + 70 * (1 - h[y * T + x]), 150 + 105 * h[y * T + x]]), TILES.mail);
}
// ---------- leather ----------
put(col, await src('brown_leather', 'Diffuse').modulate({ brightness: 0.72, saturation: 0.8 }).png().toBuffer(), TILES.leather);
put(nor, await src('brown_leather', 'nor_gl').png().toBuffer(), TILES.leather);
put(orm, await constTile(T, [255, 150, 0]), TILES.leather);
// ---------- wood ----------
put(col, await src('dark_wood', 'Diffuse').modulate({ brightness: 0.8, saturation: 0.55 }).png().toBuffer(), TILES.wood);
put(nor, await src('dark_wood', 'nor_gl').png().toBuffer(), TILES.wood);
put(orm, await constTile(T, [255, 190, 0]), TILES.wood);
// ---------- hair / horsehair (neutral, tinted) ----------
{
  const fine = noiseTile(T, 128, 2), n = noiseTile(T, 6, 3);
  const h = new Float32Array(T * T);
  put(col, await rgb(T, (x, y) => { const s = fine[(Math.floor(y / 12) % T) * T + x]; h[y * T + x] = s; const v = 95 + 150 * s * (0.6 + 0.6 * n[y * T + x]); return [v, v, v]; }), TILES.hair);
  put(nor, await normalFromHeight(T, h, 2.5), TILES.hair);
  put(orm, await constTile(T, [255, 170, 0]), TILES.hair);
}
// ---------- plaid wool (neutral-ish, tinted) ----------
{
  const weave = await (await grey(src('hessian_230', 'Diffuse'))).raw().toBuffer();
  const stripe = (p) => { const m = p % 128; return (m < 14 ? 0.55 : m < 20 ? 1.08 : m < 54 ? 0.9 : m < 62 ? 0.62 : m < 70 ? 0.9 : m < 78 ? 0.62 : 0.9); };
  put(col, await rgb(T, (x, y) => { const v = 205 * stripe(x) * stripe(y + 31) * (0.9 + (weave[y * T + x] - 128) / 700); return [v, v, v]; }), TILES.plaid);
  put(nor, await src('hessian_230', 'nor_gl').png().toBuffer(), TILES.plaid);
  put(orm, await constTile(T, [255, 242, 0]), TILES.plaid);
}
// ---------- shield faces (SVG paint over a worn base) ----------
async function painted(svgBody, base, slot, tintable) {
  const scuff = noiseTile(T, 10, 4), fine = noiseTile(T, 90, 2);
  const art = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}" viewBox="0 0 512 512"><rect width="512" height="512" fill="${base}"/>${svgBody}</svg>`)).removeAlpha().raw().toBuffer();
  const h = new Float32Array(T * T);
  put(col, await rgb(T, (x, y) => {
    const i = (y * T + x) * 3, s = scuff[y * T + x], f = fine[y * T + x];
    const chip = s > 0.66 && f > 0.52 ? 0.45 : 0; // chipped paint shows pale wood/linen
    const v = 0.78 + 0.34 * s; h[y * T + x] = chip ? 0 : 0.5 + f * 0.1;
    return [art[i] * v * (1 - chip) + 150 * chip, art[i + 1] * v * (1 - chip) + 128 * chip, art[i + 2] * v * (1 - chip) + 100 * chip];
  }), slot);
  put(nor, await normalFromHeight(T, h, 1.6), slot);
  put(orm, await constTile(T, [255, 175, 0]), slot);
}
{
  // Roman scutum: red field, ochre wings and thunderbolts around the boss (a common historical motif), thin border.
  const O = '#c79a3a';
  const wing = (sx, sy) => `<g transform="translate(256 256) scale(${sx} ${sy})">${[0, 1, 2, 3, 4].map((k) => `<path d="M34 ${-6 + k * 9} q ${60 + k * 4} ${-34 + k * 5} ${118 - k * 12} ${-58 + k * 16} q ${-36 + k * 3} ${30 - k * 2} ${-112 + k * 12} ${70 - k * 12} z" fill="${O}"/>`).join('')}</g>`;
  const bolt = (r) => `<g transform="translate(256 256) rotate(${r})"><path d="M-7 62 L-7 150 L-20 150 L0 196 L20 150 L7 150 L7 62 Z" fill="${O}"/><path d="M-26 92 L-48 150 M26 92 L48 150" stroke="${O}" stroke-width="7" fill="none"/></g>`;
  await painted(`<rect x="14" y="14" width="484" height="484" fill="none" stroke="${O}" stroke-width="9"/>${wing(1, 1)}${wing(-1, 1)}${wing(1, -1)}${wing(-1, -1)}${bolt(0)}${bolt(180)}<rect x="196" y="196" width="120" height="120" fill="none" stroke="${O}" stroke-width="7"/>`, '#7c1f1a', TILES.scutum);
  // Gallic shield: pale field (tinted per warrior) with dark curvilinear motifs.
  const D = '#3b3a36';
  const curl = (r) => `<g transform="translate(256 256) rotate(${r})"><path d="M0 -70 C 70 -120 120 -190 40 -220 C -10 -236 -40 -196 -14 -176 C 4 -162 24 -178 14 -192" fill="none" stroke="${D}" stroke-width="13" stroke-linecap="round"/><circle cx="0" cy="-232" r="9" fill="${D}"/></g>`;
  await painted(`<ellipse cx="256" cy="256" rx="236" ry="236" fill="none" stroke="${D}" stroke-width="12"/>${curl(0)}${curl(180)}<path d="M256 20 V492" stroke="${D}" stroke-width="16"/><path d="M60 256 H196 M316 256 H452" stroke="${D}" stroke-width="8"/>`, '#d9d4c4', TILES.gshield);
}
const base = (c) => sharp({ create: { width: A, height: A, channels: 3, background: c } });
await base('#808080').composite(col).jpeg({ quality: 88 }).toFile('src/assets/atlas_col.jpg');
await base({ r: 128, g: 128, b: 255 }).composite(nor).jpeg({ quality: 90 }).toFile('src/assets/atlas_nor.jpg');
await base({ r: 255, g: 180, b: 0 }).composite(orm).jpeg({ quality: 85 }).toFile('src/assets/atlas_orm.jpg');

// ---------- sky (upper part of the equirect only) + terrain ----------
const skySrc = PH + 'kloofendal_48d_partly_cloudy_puresky_tonemapped.jpg';
const meta = await sharp(skySrc, { limitInputPixels: false }).metadata();
await sharp(skySrc, { limitInputPixels: false }).extract({ left: 0, top: 0, width: meta.width, height: Math.round(meta.height * 0.5) }).resize(4096, 1024).jpeg({ quality: 84 }).toFile('src/assets/sky.jpg');
for (const [out, name] of [['grass', 'forrest_ground_01'], ['dirt', 'brown_mud_dry'], ['dry', 'grass_path_2']]) {
  await sharp(`${PH}${name}_Diffuse_1k.jpg`).jpeg({ quality: 82 }).toFile(`src/assets/terrain_${out}_col.jpg`);
  await sharp(`${PH}${name}_nor_gl_1k.jpg`).jpeg({ quality: 84 }).toFile(`src/assets/terrain_${out}_nor.jpg`);
}
// how rough each sort of ground is, packed into one picture: red the grass, green the dirt, blue the dry grass
const rough = await Promise.all(['forrest_ground_01', 'brown_mud_dry', 'grass_path_2'].map((n) => sharp(`${PH}${n}_arm_1k.jpg`).extractChannel(1).resize(512).raw().toBuffer()));
const packed = Buffer.alloc(512 * 512 * 3); for (let i = 0; i < 512 * 512; i++) for (let c = 0; c < 3; c++) packed[i * 3 + c] = rough[c][i];
await sharp(packed, { raw: { width: 512, height: 512, channels: 3 } }).jpeg({ quality: 84, chromaSubsampling: '4:4:4' }).toFile('src/assets/terrain_rough.jpg');
for (const f of fs.readdirSync('src/assets')) console.log(f.padEnd(26), (fs.statSync('src/assets/' + f).size / 1e6).toFixed(2) + ' MB');
