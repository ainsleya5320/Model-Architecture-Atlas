// Makes src/assets/skin_col.jpg: the skin of the soldiers' bodies (MakeHuman, public domain), toned to match the scanned heads.
import sharp from 'sharp';
import { relief } from './muscle.mjs';
const A = 'assets-src/npm/ara/x/package/assets/textures/', T = 2048;
const mean = async (img, box) => (await sharp(img).extract(box).stats()).channels.slice(0, 3).map((c) => c.mean);
const face = await mean('assets-src/head/Map-COL.jpg', { left: 380, top: 760, width: 260, height: 120 }); // his neck
// an older man's veins and creases, softened with a younger man's evenness
const older = await sharp(A + 'skin_old_caucasian_male_bare.jpg').removeAlpha().raw().toBuffer(), young = await sharp(A + 'skin_middleage_caucasian_male_bare.jpg').removeAlpha().raw().toBuffer();
const even = async (b) => { const at = await mean(await sharp(b, { raw: { width: T, height: T, channels: 3 } }).png().toBuffer(), { left: 500, top: 350, width: 600, height: 500 }); return at; };
const o = await even(older), y0 = await even(young), out = Buffer.alloc(T * T * 3);
// what lies under it: hollows darker and redder, what stands out paler. The shader takes the same picture for heights (see src/soldier/material.js)
const { h, skin } = relief(T), bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2)), step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** MakeHuman's man has hardly any belly muscles: the line down the middle, the ends of them at either side, and three creases across. x, y: 0..1 on the layout. */
const belly = (x, y) => {
  const across = Math.abs(x - 0.381) / 0.047, in1 = step(1.25, 0.85, across), up = step(0.33, 0.352, y) * step(0.455, 0.43, y); if (!up || across > 1.6) return 0;
  const rows = [0.361, 0.386, 0.411].reduce((r, m, i) => Math.max(r, bump(y + 0.006 * across * across, m, 0.0052) * (1 - 0.18 * i)), 0);
  return up * (0.55 * in1 - 1.1 * bump(across, 0, 0.14) - 0.85 * bump(across, 1.05 - 0.25 * step(0.4, 0.45, y), 0.22) - 0.95 * rows * in1 * step(0.02, 0.2, across));
};
for (let y = 0, i = 0; y < T; y++) for (let x = 0; x < T; x++, i++) {
  const t = h[i] || skin[i] ? Math.tanh(h[i] / 5) * 0.85 + 0.5 * belly(x / T + 0.0022 * Math.sin(y * 0.021), y / T + 0.0016 * Math.sin(x * 0.034 + 1)) : 0;
  for (let k = 0; k < 3; k++) { const v = 0.5 * older[i * 3 + k] / o[k] + 0.5 * young[i * 3 + k] / y0[k]; out[i * 3 + k] = Math.max(0, Math.min(255, face[k] * (1 + (v - 1) * 1.15) * 0.95 * (1 + [0.095, 0.165, 0.19][k] * t))); }
}
// where one piece of the layout ends its skin goes on for a little, so that no seam shows down his back when the picture is seen from farther off, or read for its heights
const has = skin.slice(); let rim = []; const beside = [-1, 1, -T, T];
for (let i = T; i < T * T - T; i++) if (!has[i] && beside.some((d) => has[i + d])) rim.push(i);
for (let round = 0; round < 40; round++) {
  const next = new Set();
  for (const i of rim) for (let k = 0; k < 3; k++) { let a = 0, n = 0; for (const d of beside) if (has[i + d]) { a += out[(i + d) * 3 + k]; n++; } out[i * 3 + k] = a / n; }
  for (const i of rim) has[i] = 1; for (const i of rim) for (const d of beside) if (i + d >= T && i + d < T * T - T && !has[i + d]) next.add(i + d); rim = [...next];
}
await sharp(out, { raw: { width: T, height: T, channels: 3 } }).jpeg({ quality: 78, mozjpeg: true }).toFile('src/assets/skin_col.jpg');
console.log('tone', face.map(Math.round));
