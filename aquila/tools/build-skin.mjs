// Makes src/assets/skin_col.jpg: the skin of the soldiers' bodies (MakeHuman, public domain), toned to match the scanned heads.
import sharp from 'sharp';
const A = 'assets-src/npm/ara/x/package/assets/textures/', T = 2048;
const mean = async (img, box) => (await sharp(img).extract(box).stats()).channels.slice(0, 3).map((c) => c.mean);
const face = await mean('assets-src/head/Map-COL.jpg', { left: 380, top: 760, width: 260, height: 120 }); // his neck
// an older man's veins and creases, softened with a younger man's evenness
const older = await sharp(A + 'skin_old_caucasian_male_bare.jpg').removeAlpha().raw().toBuffer(), young = await sharp(A + 'skin_middleage_caucasian_male_bare.jpg').removeAlpha().raw().toBuffer();
const even = async (b) => { const at = await mean(await sharp(b, { raw: { width: T, height: T, channels: 3 } }).png().toBuffer(), { left: 500, top: 350, width: 600, height: 500 }); return at; };
const o = await even(older), y = await even(young), out = Buffer.alloc(T * T * 3);
for (let i = 0; i < T * T; i++) for (let k = 0; k < 3; k++) { const v = 0.5 * older[i * 3 + k] / o[k] + 0.5 * young[i * 3 + k] / y[k]; out[i * 3 + k] = Math.max(0, Math.min(255, face[k] * (1 + (v - 1) * 1.15) * 0.97)); }
await sharp(out, { raw: { width: T, height: T, channels: 3 } }).jpeg({ quality: 78, mozjpeg: true }).toFile('src/assets/skin_col.jpg');
console.log('tone', face.map(Math.round));
