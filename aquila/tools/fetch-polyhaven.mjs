// Downloads the CC0 Poly Haven assets the game uses into assets-src/polyhaven/.
// usage: node tools/fetch-polyhaven.mjs            (everything in LIST)
//        node tools/fetch-polyhaven.mjs name map    (one map, e.g. grass_path_2 Diffuse)
import fs from 'node:fs';
const UA = 'aquila-prototype-asset-fetch/0.1';
const OUT = 'assets-src/polyhaven';
fs.mkdirSync(OUT, { recursive: true });
const get = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r;
};
export async function files(id) {
  return (await get('https://api.polyhaven.com/files/' + id)).json();
}
async function save(url, name) {
  const p = OUT + '/' + name;
  if (fs.existsSync(p)) return p;
  fs.writeFileSync(p, Buffer.from(await (await get(url)).arrayBuffer()));
  console.log('saved', p, (fs.statSync(p).size / 1e6).toFixed(2) + 'MB');
  return p;
}
const TEX = (process.env.TEX || '').split(',').filter(Boolean);
const MAPS = (process.env.MAPS || 'Diffuse,nor_gl,arm').split(',');
const RES = process.env.RES || '1k';
for (const id of TEX) {
  const f = await files(id);
  for (const m of MAPS) {
    const e = f[m]?.[RES]?.jpg;
    if (!e) { console.log('missing', id, m, Object.keys(f)); continue; }
    await save(e.url, `${id}_${m}_${RES}.jpg`);
  }
}
if (process.env.HDRI) {
  const id = process.env.HDRI;
  const f = await files(id);
  await save(f.hdri['1k'].hdr.url, id + '_1k.hdr');
  await save(f.tonemapped.url, id + '_tonemapped.jpg');
}
