// The provinces on the campaign map: whose is a spot of ground, the tint of each power's land, and where its name is written. In the browser only.
import provincesUrl from '../assets/provinces.png?url';
import { BORDERS } from './borders.js';
import { MAP, FACTIONS, PLAYER, WILDS, TOWNS } from './data.js';

const W = MAP.w, H = MAP.h, N = W * H, SEA = 255;
let ids = null, boxes = null, loading = null;
export const loadTerritory = () => (loading ??= (async () => {
  try {
    const img = new Image(); img.src = provincesUrl; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, W, H).data, out = new Uint8Array(N);
    boxes = Array.from({ length: WILDS + 1 }, () => [W, H, 0, 0]);
    for (let i = 0; i < N; i++) { const v = Math.round(px[i * 4] / 8) - 1; out[i] = v < 0 ? SEA : v; if (v >= 0) { const b = boxes[v], x = i % W, y = (i / W) | 0; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } }
    ids = out;
  } catch (e) { console.warn('no provinces', e); }
})());
/** The province at a point of the map: the town's number, WILDS, or -1 for the sea. */
export function provinceAt(x, y) { x |= 0; y |= 0; const v = ids && x >= 0 && y >= 0 && x < W && y < H ? ids[y * W + x] : SEA; return v === SEA ? -1 : v; }

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const RELATION = { own: '#e0b64e', ally: '#6f9e52', peace: '#7d8a99', war: '#c2452f' };
/** What colour a province is in a way of looking at the map. */
const colourOf = (state, mode, t) => { const f = state.towns[t].owner; return mode === 'relations' ? RELATION[f === PLAYER ? 'own' : state.rel[PLAYER][f] || 'war'] : FACTIONS[f].colour; };

const dist = new Uint8Array(N), group = new Uint8Array(256);
/**
 * Tints a canvas of the map's own size. Each power's land is washed with its colour, deepest along its frontiers.
 * mode: 'land' (a light wash), 'powers' or 'relations' (a strong one).
 */
export function tint(canvas, state, mode) {
  const g = canvas.getContext('2d'); if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  if (!ids) return false;
  const col = []; for (let t = 0; t < WILDS; t++) { col[t] = rgb(colourOf(state, mode, t)); group[t] = state.towns[t].owner; }
  col[WILDS] = [26, 23, 18]; group[WILDS] = 90; group[SEA] = 91;
  // how far each spot is from the nearest frontier (two sweeps; the coast counts for less than a frontier)
  const D = dist; D.fill(60);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const a = group[ids[i]]; if (a === 91) { D[i] = 6; continue; }
    let d = 60; if (x) { const b = group[ids[i - 1]]; d = b === a ? D[i - 1] + 1 : b === 91 ? 6 : 0; } if (y) { const b = group[ids[i - W]], e = b === a ? D[i - W] + 1 : b === 91 ? 6 : 0; if (e < d) d = e; }
    D[i] = d > 60 ? 60 : d;
  }
  for (let y = H - 1, i = N - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, i--) {
    const a = group[ids[i]]; if (a === 91) continue;
    let d = D[i]; if (x < W - 1) { const b = group[ids[i + 1]], e = b === a ? D[i + 1] + 1 : b === 91 ? 6 : 0; if (e < d) d = e; } if (y < H - 1) { const b = group[ids[i + W]], e = b === a ? D[i + W] + 1 : b === 91 ? 6 : 0; if (e < d) d = e; }
    D[i] = d;
  }
  const strong = mode !== 'land', flat = strong ? 0.52 : 0.15, edge = strong ? 0.34 : 0.46, wide = strong ? 9 : 6, alpha = new Uint8Array(61);
  for (let d = 0; d <= 60; d++) alpha[d] = 255 * (flat + edge * Math.exp(-d / wide));
  const im = g.createImageData(W, H), px = im.data;
  for (let i = 0; i < N; i++) { const v = ids[i]; if (v === SEA) continue; const c = col[v], o = i * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = v === WILDS ? (strong ? 150 : 92) : alpha[D[i]]; }
  g.putImageData(im, 0, 0);
  return true;
}
/** Lights up one province on a canvas of its own, laid over the map where it belongs. */
export function light(canvas, t) {
  if (!ids || t < 0 || t >= WILDS) { canvas.hidden = true; return; }
  const [x0, y0, x1, y1] = boxes[t], w = x1 - x0 + 3, h = y1 - y0 + 3, g = canvas.getContext('2d'); canvas.width = w; canvas.height = h;
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x0 - 1 + x, Y = y0 - 1 + y; if (provinceAt(X, Y) !== t) continue;
    const rim = provinceAt(X - 1, Y) !== t || provinceAt(X + 1, Y) !== t || provinceAt(X, Y - 1) !== t || provinceAt(X, Y + 1) !== t, o = (y * w + x) * 4;
    im.data[o] = 255; im.data[o + 1] = 240; im.data[o + 2] = 200; im.data[o + 3] = rim ? 190 : 34;
  }
  g.putImageData(im, 0, 0); canvas.style.cssText = `left:${x0 - 1}px;top:${y0 - 1}px;width:${w}px;height:${h}px`; canvas.hidden = false;
}

const LINES = BORDERS.map(([a, b, s]) => ({ a, b, points: s.replace(/(\S+) (\S+)/g, '$1,$2') }));
/** The lines to draw between provinces, and what sort each is: 'coast', 'wild', 'inner' (one power on both sides) or 'frontier' ('front' where the two are at war). */
export const lines = (state) => LINES.map(({ a, b, points }) => { const f = state.towns[a]?.owner, o = state.towns[b]?.owner; return { points, kind: b === SEA ? 'coast' : b === WILDS ? 'wild' : f === o ? 'inner' : state.rel[f]?.[o] === 'war' ? 'frontier front' : 'frontier' }; });

const NEXT = Array.from({ length: WILDS }, () => new Set()); for (const [a, b] of BORDERS) if (b < WILDS) { NEXT[a].add(b); NEXT[b].add(a); }
/** Where to write each power's name: across every large stretch of land it holds. [{ f, x, y, angle, size, wide }] */
export function names(state) {
  if (!ids) return [];
  const seen = new Set(), part = new Int8Array(256).fill(-1), sums = [];
  for (let t = 0; t < WILDS; t++) {
    if (seen.has(t)) continue;
    const f = state.towns[t].owner, list = [t]; seen.add(t);
    for (const a of list) { part[a] = sums.length; for (const b of NEXT[a]) if (!seen.has(b) && state.towns[b].owner === f) { seen.add(b); list.push(b); } }
    sums.push({ f, n: 0 });
  }
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const k = part[ids[y * W + x]]; if (k >= 0) sums[k].n++; }
  const best = {}; for (const s of sums) if (!best[s.f] || s.n > best[s.f].n) best[s.f] = s;
  // Try the name at every spot, slope and size, and keep the largest that lies on its own land and off the towns.
  const own = (k, x, y) => x > 0 && y > 0 && x < W && y < H && part[ids[(y | 0) * W + (x | 0)]] === k, taken = TOWNS.map((T) => [T.x, T.y + 6, 24, 17]), out = [];
  sums.map((s, k) => ({ ...s, k })).filter((s) => s.n * 16 > (best[s.f].n === s.n ? 1500 : 16000)).sort((a, b) => b.n - a.n).forEach(({ f, k }) => {
    const len = FACTIONS[f].name.length; let top = null;
    for (let cy = 24; cy < H - 12; cy += 12) for (let cx = 24; cx < W - 12; cx += 12) {
      if (!own(k, cx, cy)) continue;
      for (const angle of [0, -14, 14, -28, 28]) {
        const c = Math.cos(angle / 57.3), n = Math.sin(angle / 57.3);
        for (let size = 9; size <= 26; size += 1.5) {
          const wide = Math.min(size * len * 1.35, 330), half = wide / 2; let on = 0, hit = 0;
          for (let i = -6; i <= 6; i++) { const x = cx + (c * half * i) / 6, y = cy + (n * half * i) / 6; for (const u of [-0.45, 0.45]) if (own(k, x - n * size * u, y + c * size * u)) on++; for (const [tx, ty, w, h] of taken) if (Math.abs(tx - x) < w + 3 && Math.abs(ty - y) < h + size * 0.4) hit++; }
          const v = size * (1 - (26 - on) / 7) - hit * 2.2 - Math.abs(angle) * 0.04; if (!top || v > top.v) top = { v, f, x: cx - n * size * 0.35, y: cy + c * size * 0.35, angle, size, wide };
        }
      }
    }
    if (top?.v > 3) { out.push(top); taken.push([top.x, top.y, top.wide * 0.45, top.size * 0.6]); }
  });
  return out;
}
