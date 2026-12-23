// Packs cast.bin and clothes.bin tighter without losing anything: each list of 16-bit numbers is stored as the steps between its
// neighbours, low bytes first and high bytes after, whichever way gzip likes best. Read back by unpack() in src/career/unpack.js.
// Run after build-cast.mjs or build-clothes.mjs: node tools/squeeze.mjs [file...]
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { unpack } from '../src/career/unpack.js';
for (const f of process.argv.length > 2 ? process.argv.slice(2) : ['src/assets/cast.bin', 'src/assets/clothes.bin']) {
  const old = readFileSync(f), was = unpack(gunzipSync(old)), chunks = []; let at = 0;
  const meta = { ...was.meta, list: was.meta.list.map(([kind], i) => {
    const a = was.get(i), raw = Buffer.from(a.buffer, a.byteOffset, a.byteLength); let best = { way: 0, data: raw, size: gzipSync(raw, { level: 9 }).length };
    if (kind) for (let step = 0; step <= 4; step++) for (const fold of [0, 1]) {
      const n = a.length, out = Buffer.alloc(2 * n);
      for (let j = 0; j < n; j++) { let d = (a[j] - (step && j >= step ? a[j - step] : 0)) & 65535; if (fold) d = ((d << 1) ^ (d & 32768 ? 65535 : 0)) & 65535; out[j] = d & 255; out[n + j] = d >> 8; }
      const size = gzipSync(out, { level: 9 }).length; if (size < best.size) best = { way: 1 + step * 2 + fold, data: out, size };
    }
    const row = [kind, at, a.length, best.way]; chunks.push(best.data); at += best.data.length; if (at % 2) { chunks.push(Buffer.alloc(1)); at++; } return row;
  }) };
  const head = Buffer.from(JSON.stringify(meta)), size = Buffer.alloc(4); size.writeUInt32LE(head.length); const file = gzipSync(Buffer.concat([size, head, ...chunks]), { level: 9 });
  const now = unpack(gunzipSync(file)); was.meta.list.forEach((_, i) => { const a = was.get(i), b = now.get(i); if (a.length !== b.length || a.constructor !== b.constructor || a.some((v, j) => v !== b[j])) throw new Error(`${f}: list ${i} did not come back the same`); });
  writeFileSync(f, file); console.log(f, old.length, '->', file.length);
}
