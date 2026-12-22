// Photographs the campaign's miniatures (tools/thumbs.html) and packs them into sprite sheets: src/assets/cards.webp (troops),
// portraits.webp (commanders), armies.webp and towns.webp (the pieces on the map), works.webp (buildings). src/campaign/thumbs.js knows the order.
//   npm run dev, and then: node tools/build-thumbs.mjs [http://localhost:5173] [cards,portraits,armies,towns,works]
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { SHEETS } from '../src/campaign/thumbs.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = (process.argv[2] || 'http://localhost:5173').replace(/\/+$/, ''), only = process.argv[3]?.split(',');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 400)));
for (const [name, S] of Object.entries(SHEETS)) {
  if (only && !only.includes(name)) continue;
  // (afresh for each sheet: saving one makes the dev server reload the page)
  await page.goto(base + '/tools/thumbs.html'); await page.waitForFunction('window.READY===true', null, { timeout: 90000 });
  const parts = [], K = 2; // (each picture is taken at twice its size and brought down, for smooth edges)
  for (const [i, shot] of S.shots.entries()) {
    const png = Buffer.from((await page.evaluate((s) => window.shoot(s), { ...shot, w: S.w * K, h: S.h * K })).split(',')[1], 'base64');
    let im = sharp(await sharp(png).resize(S.w, S.h, { kernel: 'lanczos3' }).toBuffer()).sharpen({ sigma: 0.7 });
    parts.push({ input: await im.png().toBuffer(), left: (i % S.cols) * S.w, top: Math.floor(i / S.cols) * S.h });
  }
  const w = S.cols * S.w, h = Math.ceil(S.shots.length / S.cols) * S.h, out = new URL(`../src/assets/${S.file}`, import.meta.url).pathname;
  const info = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(parts).webp({ quality: 86, alphaQuality: 90 }).toFile(out);
  console.log(name, S.shots.length, 'pictures', `${w}x${h}`, Math.round(info.size / 1024) + ' KB');
}
await browser.close();
