// Models and packed data, fetched. Some places that will host the game serve only text, pictures and sound, so the
// build made for them (npm run build:artifact) carries these files as base64 text; this is where that is undone.
import { Cache, TextureLoader } from 'three';

const written = (url) => /\.txt$/.test(url);
const decode = (s) => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };
export async function bytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return written(url) ? decode(await r.text()) : new Uint8Array(await r.arrayBuffer());
}
// (such places also forbid fetching the pictures inside a model once it is unpacked; an <img> may still show them)
const byImage = (parser) => { parser.textureLoader = new TextureLoader(parser.options.manager); return { name: 'pictures by <img>' }; };
/** loader.loadAsync(url), for a model or a sky that may have been written out as text. */
export async function load(loader, url) {
  if (!written(url)) return loader.loadAsync(url);
  const b = await bytes(url), was = Cache.enabled; loader.register?.(byImage);
  Cache.enabled = true; Cache.add(url, b.buffer); // a loader looks here first, and does so at once
  try { return await loader.loadAsync(url); } finally { Cache.remove(url); Cache.enabled = was; }
}
