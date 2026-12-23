// Grades and packs the scanned materials that towns, walls and siege engines are made of:
//   src/assets/town_{stone,tile,timber,thatch,plaster}_{col,nor}.webp
// usage: TEX=sandstone_blocks_05,clay_roof_tiles_02,weathered_planks,thatch_roof_angled,yellow_plaster MAPS=Diffuse,nor_gl node tools/fetch-polyhaven.mjs && node tools/build-town.mjs
import fs from 'node:fs';
import sharp from 'sharp';
const PH = 'assets-src/polyhaven/';
// size: pixels to a side. sat: how much of the scan's colour is kept. gain: brings it to the shade wanted
const LIST = {
  stone: { from: 'sandstone_blocks_05', size: 1024, sat: 0.8, gain: [0.75, 0.7, 0.63] },
  tile: { from: 'clay_roof_tiles_02', size: 512, sat: 0.55, gain: [1.08, 1.1, 1.16] },
  timber: { from: 'weathered_planks', size: 512, sat: 1.2, gain: [1.32, 1.3, 1.12] },
  thatch: { from: 'thatch_roof_angled', size: 512, sat: 1.0, gain: [1.62, 1.42, 1.02] },
  plaster: { from: 'yellow_plaster', size: 512, sat: 0.6, gain: [1.5, 1.47, 1.45] },
};
for (const [name, { from, size, sat, gain }] of Object.entries(LIST)) {
  await sharp(`${PH}${from}_Diffuse_1k.jpg`).resize(size).modulate({ saturation: sat }).linear(gain, [0, 0, 0]).webp({ quality: 80 }).toFile(`src/assets/town_${name}_col.webp`);
  await sharp(`${PH}${from}_nor_gl_1k.jpg`).resize(size).webp({ quality: 82 }).toFile(`src/assets/town_${name}_nor.webp`);
  for (const k of ['col', 'nor']) console.log(`town_${name}_${k}.webp`, (fs.statSync(`src/assets/town_${name}_${k}.webp`).size / 1e3).toFixed(0) + ' KB');
}
