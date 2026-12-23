// Builds src/assets/faces_col.jpg: eight face textures (4096x2048, 1024² each, 4 across) for the one head mesh.
// Slot 0 is the head scan itself. The others are edits of the scan's texture made with an image model
// (sources in assets-src/faces/, see CREDITS.md). An edit keeps the scan's layout only roughly, so each one is
//   1. warped so its eyes and mouth land where the mesh has them,
//   2. evened out against the scan's broad colour (the edits come back with portrait shading and their own tan),
//   3. blended into the scan through a soft mask over the face, which keeps the scan's ears, scalp and neck,
// and then given open eyes like the scan (eyes.mjs). Keep the slot count in sync with FACES in src/soldier/atlas.js.
import sharp from 'sharp';
import { eyesPng, EYES } from './eyes.mjs';

const N = 1024, SRC = 'assets-src/head/Map-COL.jpg', DIR = 'assets-src/faces/';
const TARGET = { eyes: [440, EYES[1]], lash: 303, mouth: 477 }; // lash line under the painted lower lid
const MASK = { cx: 512, cy: 410, rx: 215, ry: 300 };
// eyes: x of the closed eyes' centres; lash, mouth: y of the lash line and of the line between the lips (in the 1024² edit)
// even: how far to pull the broad colour back to the scan's (0..1); iris: eye colour
const FACES = [
  { file: 'face0.png', name: 'weathered', eyes: [424, 595], lash: 317, mouth: 482, iris: '#5a5f5c' },
  { file: 'face2.png', name: 'black-browed', eyes: [417, 603], lash: 320, mouth: 496, iris: '#2c1d12', even: 0.25 },
  { file: 'face3.png', name: 'scarred', eyes: [423, 600], lash: 318, mouth: 476, iris: '#4b3725' },
  { file: 'face4.png', name: 'ruddy', eyes: [419, 602], lash: 316, mouth: 483, iris: '#56707a', even: 0.3 },
  { file: 'face5.png', name: 'gaunt', eyes: [424, 598], lash: 316, mouth: 482, iris: '#3d2c1c' },
  { file: 'face6.png', name: 'heavy', eyes: [418, 608], lash: 320, mouth: 491, iris: '#5b4a2c' },
  { file: 'face7.png', name: 'hawk', eyes: [416, 603], lash: 340, mouth: 522, iris: '#33230f', even: 0.8 },
];

/** Monotone cubic through (xs, ys): a smooth stretch with no kinks at the anchor points. */
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0] + (x - xs[0]); if (x >= xs[n - 1]) return ys[n - 1] + (x - xs[n - 1]);
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
const raw = async (img) => new Float32Array((await img.removeAlpha().raw().toBuffer()));
const blurred = async (px, sigma) => raw(sharp(Buffer.from(Uint8Array.from(px, (v) => Math.max(0, Math.min(255, v)))), { raw: { width: N, height: N, channels: 3 } }).blur(sigma));

const scan = await raw(sharp(SRC).resize(N, N));
const scanLow = await blurred(scan, 36);
const mask = new Float32Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const d = ((x - MASK.cx) / MASK.rx) ** 2 + ((y - MASK.cy) / MASK.ry) ** 2, t = Math.max(0, Math.min(1, (1 - d) / 0.42));
  mask[y * N + x] = t * t * (3 - 2 * t);
}

async function build(f) {
  const src = await raw(sharp(DIR + f.file).resize(N, N, { fit: 'fill' }));
  // where each pixel of the result comes from in the edit: fixed at the mask's edge, eyes and mouth moved onto the mesh's
  const x0 = MASK.cx - MASK.rx, x1 = MASK.cx + MASK.rx, y0 = MASK.cy - MASK.ry, y1 = MASK.cy + MASK.ry;
  const fx = pchip([x0, TARGET.eyes[0], TARGET.eyes[1], x1], [x0, f.eyes[0], f.eyes[1], x1]);
  const fy = pchip([y0, TARGET.lash, TARGET.mouth, y1], [y0, f.lash, f.mouth, y1]);
  const sx = new Float32Array(N), sy = new Float32Array(N);
  for (let i = 0; i < N; i++) { sx[i] = Math.max(0, Math.min(N - 1.001, fx(i))); sy[i] = Math.max(0, Math.min(N - 1.001, fy(i))); }
  const warped = new Float32Array(N * N * 3);
  for (let y = 0; y < N; y++) {
    const yi = Math.floor(sy[y]), ty = sy[y] - yi;
    for (let x = 0; x < N; x++) {
      const xi = Math.floor(sx[x]), tx = sx[x] - xi, a = (yi * N + xi) * 3, o = (y * N + x) * 3;
      for (let c = 0; c < 3; c++) warped[o + c] = (src[a + c] * (1 - tx) + src[a + 3 + c] * tx) * (1 - ty) + (src[a + N * 3 + c] * (1 - tx) + src[a + N * 3 + 3 + c] * tx) * ty;
    }
  }
  const low = await blurred(warped, 36), even = f.even ?? 0.45, out = new Float32Array(N * N * 3);
  for (let i = 0; i < N * N; i++) {
    const m = mask[i], o = i * 3;
    const r = warped[o] * (1 + even * (scanLow[o] / (low[o] + 1) - 1)), g = warped[o + 1] * (1 + even * (scanLow[o + 1] / (low[o + 1] + 1) - 1)), b = warped[o + 2] * (1 + even * (scanLow[o + 2] / (low[o + 2] + 1) - 1));
    out[o] = scan[o] * (1 - m) + r * m; out[o + 1] = scan[o + 1] * (1 - m) + g * m; out[o + 2] = scan[o + 2] * (1 - m) + b * m;
  }
  return sharp(Buffer.from(Uint8Array.from(out, (v) => Math.max(0, Math.min(255, Math.round(v))))), { raw: { width: N, height: N, channels: 3 } }).png().toBuffer();
}

const tiles = [{ skin: await sharp(SRC).resize(N, N).png().toBuffer(), iris: '#4b3725', duct: 0.85 }];
for (const f of FACES) tiles.push({ skin: await build(f), iris: f.iris });
const placed = [];
for (const [i, t] of tiles.entries()) placed.push({ input: await sharp(t.skin).composite([{ input: await eyesPng(t.iris, t.duct) }]).modulate({ saturation: 0.92 }).png().toBuffer(), left: (i % 4) * N, top: Math.floor(i / 4) * N });
await sharp({ create: { width: N * 4, height: N * 2, channels: 3, background: '#d9a98f' } }).composite(placed).jpeg({ quality: 84 }).toFile('src/assets/faces_col.jpg');
console.log('faces_col.jpg', tiles.length, 'faces');
