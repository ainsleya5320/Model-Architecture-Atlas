// The packed lists of numbers in cast.bin and clothes.bin: [kind, where it starts, how many, how it was packed (see tools/squeeze.mjs)].
const KIND = [Uint8Array, Uint16Array, Int16Array];
export function unpack(raw) {
  const n = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), body = new Uint8Array(raw.subarray(4 + n)), made = new Map();
  const get = (i) => {
    const [k, at, len, way = 0] = meta.list[i]; if (!way) return new KIND[k](body.buffer, at, len);
    let a = made.get(i); if (a) return a;
    a = new KIND[k](len); const step = (way - 1) >> 1, fold = (way - 1) & 1;
    for (let j = 0; j < len; j++) { let d = body[at + j] | (body[at + len + j] << 8); if (fold) d = (d >>> 1) ^ (d & 1 ? 65535 : 0); a[j] = step && j >= step ? d + a[j - step] : d; }
    made.set(i, a); return a;
  };
  return { meta, get };
}
