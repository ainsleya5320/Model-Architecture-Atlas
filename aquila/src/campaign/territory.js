// The territories on the campaign map: whose is a spot of ground, the tint of each power's land, how much of it the player has word from, and where its name is written. In the browser only.
import provincesUrl from '../assets/provinces.png?url';
import { BORDERS } from './borders.js';
import { MAP, FACTIONS, PLAYER, WILDS, TOWNS, NEIGHBOURS, nodeXY } from './data.js';

const W = MAP.w, H = MAP.h, N = W * H, SEA = 255;
let ids = null, loading = null;
export const loadTerritory = () => (loading ??= (async () => {
  try {
    const img = new Image(); img.src = provincesUrl; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, W, H).data, out = new Uint8Array(N);
    
    for (let i = 0; i < N; i++) { const g8 = Math.round(px[i * 4] / 2), v = g8 === 0 ? SEA : g8 === 120 ? WILDS : g8 - 1; out[i] = v; }
    ids = out;
  } catch (e) { console.warn('no provinces', e); }
})());
/** Whose territory a point of the map is in: the town's number, WILDS, or -1 for the sea. */
export function provinceAt(x, y) { x |= 0; y |= 0; const v = ids && x >= 0 && y >= 0 && x < W && y < H ? ids[y * W + x] : SEA; return v === SEA ? -1 : v; }

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const RELATION = { own: '#e0b64e', ally: '#6f9e52', peace: '#7d8a99', war: '#c2452f' };
/** What colour a province is in a way of looking at the map. */
const colourOf = (state, mode, t) => { const f = state.towns[t].owner; return mode === 'relations' ? RELATION[f === PLAYER ? 'own' : state.rel[PLAYER][f] || 'war'] : FACTIONS[f].colour; };

const dist = new Uint8Array(N), group = new Uint8Array(256), wash = new Uint8Array(N * 4);
/**
 * Works out the colour of every spot of the map: each power's land is washed with its colour, deepest along its frontiers.
 * mode: 'land' (a light wash), 'powers' or 'relations' (a strong one). Returns four bytes a unit, or null if the map is not in yet.
 */
export function wash4(state, mode) {
  if (!ids) return null;
  const col = []; for (let t = 0; t < TOWNS.length; t++) { col[t] = rgb(colourOf(state, mode, t)); group[t] = state.towns[t].owner; }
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
  const strong = mode !== 'land', flat = strong ? 0.56 : 0.13, edge = strong ? 0.3 : 0.3, wide = strong ? 9 : 5, alpha = new Uint8Array(61), px = wash;
  for (let d = 0; d <= 60; d++) alpha[d] = 255 * (flat + edge * Math.exp(-d / wide));
  for (let i = 0; i < N; i++) {
    const v = ids[i], o = i * 4; if (v === SEA) { px[o + 3] = 0; continue; }
    const c = col[v]; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = v === WILDS ? (strong ? 120 : 0) : alpha[D[i]];
  }
  return px;
}
/** The same upon a canvas of the map's own size. */
export function tint(canvas, state, mode) {
  const px = wash4(state, mode); if (!px) return false;
  if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
  const g = canvas.getContext('2d'), im = g.createImageData(W, H); im.data.set(px); g.putImageData(im, 0, 0);
  return true;
}
/** How much is known of the land: all of what the player and his allies hold and of what lies next to it, little of the rest. Half the map's size. */
export function news(state) {
  if (!ids) return null;
  const seen = new Uint8Array(256).fill(26); seen[SEA] = 0;
  const own = TOWNS.map((_, t) => { const f = state.towns[t].owner; return f === PLAYER || state.rel[PLAYER][f] === 'ally'; }), mark = (t, v) => { if (v > seen[t]) seen[t] = v; };
  own.forEach((o, t) => { if (o) mark(t, 255); }); own.forEach((o, t) => { if (o) for (const n of [...NEXT[t], ...NEIGHBOURS[t].map((x) => x.to)]) mark(n, 235); });
  for (const a of state.armies) if (a.f === PLAYER) { const p = nodeXY(a.at); const t = provinceAt(p.x, p.y); if (t >= 0) mark(t, 255); }
  if (TOWNS.some((_, t) => seen[t] > 200 && NEXT[t].has(WILDS))) seen[WILDS] = 70;
  // (the sea takes after the land near it: spread the news over it, then soften the whole)
  const w = W / 2, h = H / 2; let a = new Float32Array(w * h), k = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = ids[y * 2 * W + x * 2], i = y * w + x; if (v !== SEA) { a[i] = seen[v]; k[i] = 1; } else { a[i] = 60 * 0.004; k[i] = 0.004; } }
  const blur = (src, r) => { const run = (n, m, at) => { for (let j = 0; j < m; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[at(Math.max(0, Math.min(n - 1, i)), j)]; for (let i = 0; i < n; i++) { b[at(i, j)] = s / (2 * r + 1); s += src[at(Math.min(n - 1, i + r + 1), j)] - src[at(Math.max(0, i - r), j)]; } } src.set(b); }; run(w, h, (i, j) => j * w + i); run(h, w, (i, j) => i * w + j); };
  for (const r of [9, 9]) { blur(a, r); blur(k, r); }
  const out = new Uint8Array(w * h * 4), far = new Float32Array(w * h); for (let i = 0; i < w * h; i++) far[i] = a[i] / k[i]; blur(far, 3);
  for (let i = 0; i < w * h; i++) { out[i * 4] = far[i]; out[i * 4 + 3] = 255; }
  return { px: out, w, h };
}

/** The lines between territories as they are drawn: their corners rounded off, and side: 1 if the first town's land lies to the left as one goes along, otherwise -1. */
let LINES = null;
function smooth(v) { for (let r = 0; r < 2; r++) { const o = [v[0], v[1]]; for (let i = 0; i + 3 < v.length; i += 2) { const a = v[i], b = v[i + 1], c = v[i + 2], d = v[i + 3]; if (i) o.push(a * 0.75 + c * 0.25, b * 0.75 + d * 0.25); if (i + 5 < v.length) o.push(a * 0.25 + c * 0.75, b * 0.25 + d * 0.75); } o.push(v[v.length - 2], v[v.length - 1]); v = o; } return v; }
export function lines(state) {
  if (!ids) return [];
  LINES ??= BORDERS.map(([a, b, s]) => {
    const v = smooth(s.split(' ').map(Number)); let vote = 0;
    for (let i = 0; i + 3 < v.length; i += 2) { const dx = v[i + 2] - v[i], dy = v[i + 3] - v[i + 1], l = Math.hypot(dx, dy) || 1, x = (v[i] + v[i + 2]) / 2, y = (v[i + 1] + v[i + 3]) / 2; for (const d of [0.8, 1.8]) { if (provinceAt(x - (dy / l) * d, y + (dx / l) * d) === a) vote++; if (provinceAt(x + (dy / l) * d, y - (dx / l) * d) === a) vote--; } }
    return { a, b, pts: v, side: vote >= 0 ? 1 : -1 };
  });
  // what sort each is: 'coast', 'wild', 'town' (inside one province), 'inner' (between two provinces of one power) or 'frontier' ('front' where the two are at war)
  return LINES.map((l) => { const f = state.towns[l.a]?.owner, o = state.towns[l.b]?.owner; return { ...l, f, o, kind: l.b === SEA ? 'coast' : l.b === WILDS ? 'wild' : f !== o ? (state.rel[f]?.[o] === 'war' ? 'front' : 'frontier') : TOWNS[l.a].prov === TOWNS[l.b].prov ? 'town' : 'inner' }; });
}

const NEXT = TOWNS.map(() => new Set()); for (const [a, b] of BORDERS) if (b !== SEA) { NEXT[a].add(b); NEXT[b]?.add(a); }
/** Where to write each power's name: across every large stretch of land it holds. [{ f, x, y, angle, size, wide }] */
export function names(state) {
  if (!ids) return [];
  const seen = new Set(), part = new Int8Array(256).fill(-1), sums = [];
  for (let t = 0; t < TOWNS.length; t++) {
    if (seen.has(t)) continue;
    const f = state.towns[t].owner, list = [t]; seen.add(t);
    for (const a of list) { part[a] = sums.length; for (const b of NEXT[a]) if (b !== WILDS && !seen.has(b) && state.towns[b].owner === f) { seen.add(b); list.push(b); } }
    sums.push({ f, n: 0 });
  }
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const k = part[ids[y * W + x]]; if (k >= 0) sums[k].n++; }
  const best = {}; for (const s of sums) if (!best[s.f] || s.n > best[s.f].n) best[s.f] = s;
  // Try the name at every spot, slope and size, and keep the largest that lies on its own land and off the towns.
  const own = (k, x, y) => x > 0 && y > 0 && x < W && y < H && part[ids[(y | 0) * W + (x | 0)]] === k, taken = TOWNS.map((T) => [T.x, T.y + 3, T.chief ? 13 : 8, T.chief ? 10 : 6]), out = [];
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
