// Cuts the sprite sheets of miniatures into single pictures the campaign screen can show. In the browser only.
import cards from '../assets/cards.webp?url';
import portraits from '../assets/portraits.webp?url';
import armies from '../assets/armies.webp?url';
import gear from '../assets/gear.webp?url';
import towns from '../assets/towns.webp?url';
import works from '../assets/works.webp?url';
import { SHEETS } from './thumbs.js';

const URLS = { cards, portraits, armies, towns, gear, works }, NONE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', cut = {};
/** The address of picture n of a sheet (a blank until the sheets are in). */
export const pic = (sheet, n) => cut[sheet]?.[n] || NONE;
let loading = null;
/** Loads and cuts every sheet, once. A sheet that cannot be read leaves its pictures blank: the game plays on without them. */
export const loadPics = () => (loading ??= Promise.all(Object.entries(SHEETS).map(async ([name, S]) => {
  try {
    const img = new Image(); img.src = URLS[name]; await img.decode();
    cut[name] = await Promise.all(S.shots.map((_, i) => { const c = document.createElement('canvas'); c.width = S.w; c.height = S.h; c.getContext('2d').drawImage(img, -(i % S.cols) * S.w, -Math.floor(i / S.cols) * S.h); return new Promise((done) => c.toBlob((b) => done(b ? URL.createObjectURL(b) : NONE))); }));
  } catch (e) { console.warn('no pictures from', name, e); }
})));
