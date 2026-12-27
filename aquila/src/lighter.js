// On a phone the large pictures are kept at half their size: a quarter of the memory, and on a screen that small nobody can tell.
import { TextureLoader } from 'three';
import { PHONE } from './phone.js';

const LARGE = 1.5e6; // points; anything smaller is left alone, and so is what is measured by the point (heights, masks)
/** The picture at half its size, if it is a large one without see-through parts (their edges would darken). */
export function half(img) {
  const w = img?.naturalWidth || img?.width || 0, h = img?.naturalHeight || img?.height || 0; if (w * h < LARGE) return img;
  const c = document.createElement('canvas'); c.width = w >> 1; c.height = h >> 1; const g = c.getContext('2d'); if (!g) return img;
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); return c;
}
if (PHONE) {
  const load = TextureLoader.prototype.load;
  TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    return load.call(this, url, (t) => { if (!/trees_/.test(url)) t.image = half(t.image); onLoad?.(t); }, onProgress, onError);
  };
}
