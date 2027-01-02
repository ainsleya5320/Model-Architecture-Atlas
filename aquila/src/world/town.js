// A town behind the defenders' line: houses on a terrace, behind a palisade or stone walls with an open gate.
// Everything is built from boxes, prisms and cylinders and merged into one mesh per material. Most
// materials are scans (see loadTownTextures); the rest are painted here, as all are if nobody has loaded the scans.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { merlonAt, rampartHeight, wallTop } from '../battle/rampart.js';
import { makeOnager, makeRam, makeScorpion, makeTower } from './engines.js';
import { makeScars } from './scars.js';
import { planTown } from '../battle/townplan.js';
import { folkOf } from '../battle/streets.js';
import * as D from './dwellings.js';

const { box, gable } = D;

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- painted textures (made once) ----------
function paint(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, mulberry(size + draw.length * 31 + draw.name.length));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const rgb = (r, g, b, v = 1) => `rgb(${Math.round(r * v)},${Math.round(g * v)},${Math.round(b * v)})`;
function mottle(g, S, rnd, base, n, spread, size = 26) {
  g.fillStyle = rgb(...base); g.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * size, v = 1 + (rnd() - 0.5) * spread;
    g.fillStyle = rgb(...base, v); g.globalAlpha = 0.22;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.8), rnd() * 3, 0, 6.3); g.fill(); }
  }
  g.globalAlpha = 1;
}
function streaks(g, S, rnd, n, len, tones, width = 1.4) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * S, y = rnd() * S, l = len * (0.4 + rnd()), t = tones[Math.floor(rnd() * tones.length)];
    g.strokeStyle = rgb(...t, 0.85 + rnd() * 0.3); g.lineWidth = width * (0.5 + rnd()); g.globalAlpha = 0.5 + rnd() * 0.4;
    for (const oy of [0, S, -S]) { g.beginPath(); g.moveTo(x, y + oy); g.lineTo(x + (rnd() - 0.5) * 5, y + oy + l); g.stroke(); }
  }
  g.globalAlpha = 1;
}
const PAINTERS = {
  thatch(g, S, rnd) { mottle(g, S, rnd, [116, 100, 62], 60, 0.4); streaks(g, S, rnd, 1500, 46, [[150, 132, 84], [92, 78, 48], [128, 112, 70], [70, 60, 38]]); for (let y = 0; y < S; y += S / 4) { g.fillStyle = 'rgba(40,32,18,0.28)'; g.fillRect(0, y, S, 5); } },
  wattle(g, S, rnd) { mottle(g, S, rnd, [142, 124, 94], 160, 0.3); streaks(g, S, rnd, 140, 30, [[100, 86, 62], [164, 146, 112]], 1); for (let i = 0; i < 24; i++) { g.strokeStyle = 'rgba(60,48,32,0.35)'; g.lineWidth = 1; g.beginPath(); const x = rnd() * S, y = rnd() * S; g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40); g.stroke(); } },
  plaster(g, S, rnd) { mottle(g, S, rnd, [196, 184, 158], 220, 0.2); streaks(g, S, rnd, 60, 90, [[150, 138, 112], [168, 154, 128]], 3); g.fillStyle = 'rgba(96,82,60,0.25)'; g.fillRect(0, S - 22, S, 22); },
  tile(g, S, rnd) {
    mottle(g, S, rnd, [140, 86, 62], 120, 0.35);
    const rows = 8, cols = 10, h = S / rows, w = S / cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = 0.8 + rnd() * 0.4, x = c * w + (r % 2 ? w / 2 : 0), y = r * h;
      g.fillStyle = rgb(146, 88, 64, v); g.globalAlpha = 0.6; g.fillRect(x + 1, y, w - 2, h); if (x + w > S) g.fillRect(x - S + 1, y, w - 2, h);
      g.globalAlpha = 1; g.fillStyle = 'rgba(52,26,18,0.5)'; g.fillRect(x, y, 2, h); g.fillRect(x - S, y, 2, h);
    }
    for (let r = 0; r < rows; r++) { g.fillStyle = 'rgba(48,24,16,0.55)'; g.fillRect(0, r * h, S, 3); g.fillStyle = 'rgba(214,150,116,0.3)'; g.fillRect(0, r * h + 3, S, 2); }
  },
  timber(g, S, rnd) { mottle(g, S, rnd, [104, 82, 58], 80, 0.4); streaks(g, S, rnd, 900, 80, [[74, 58, 40], [128, 104, 76], [92, 72, 50], [58, 46, 32]], 1.6); },
  // squared blocks in uneven courses, each its own shade, worn at the edges and stained a little by the weather
  stone(g, S, rnd) {
    g.fillStyle = rgb(126, 119, 105); g.fillRect(0, 0, S, S);
    const cuts = [0]; while (cuts[cuts.length - 1] < 0.9) cuts.push(cuts[cuts.length - 1] + 0.095 + rnd() * 0.05);
    const total = cuts[cuts.length - 1];
    for (let r = 0; r + 1 < cuts.length; r++) {
      const y = (cuts[r] / total) * S, h = ((cuts[r + 1] - cuts[r]) / total) * S, start = -rnd() * 60;
      for (let x = start; x < S + start;) {
        let w = 46 + rnd() * 58; if (S + start - x - w < 34) w = S + start - x;
        const v = 0.86 + rnd() * 0.2, t = rnd(), c = [176 + t * 14, 167 + t * 8, 149 - t * 6];
        for (const ox of [0, S]) {
          g.fillStyle = rgb(...c, v); g.beginPath(); g.roundRect(x + ox + 1, y + 1, w - 2, h - 2, 4); g.fill();
          g.fillStyle = 'rgba(255,248,228,0.13)'; g.fillRect(x + ox + 3, y + 1.5, w - 6, 2.5);
          g.fillStyle = 'rgba(50,42,32,0.16)'; g.fillRect(x + ox + 3, y + h - 4.5, w - 6, 3);
        }
        x += w;
      }
    }
    for (let i = 0; i < 9000; i++) { const d = rnd() < 0.5; g.fillStyle = d ? `rgba(70,62,50,${0.05 + rnd() * 0.14})` : `rgba(235,226,204,${0.05 + rnd() * 0.13})`; const w = 1 + rnd() * 3.2; g.fillRect(rnd() * S, rnd() * S, w, 1 + rnd() * 2.4); }
    g.globalCompositeOperation = 'multiply';
    for (let i = 0; i < 90; i++) {
      const x = rnd() * S, y = rnd() * S, r = 18 + rnd() * 46, a = 0.1 + rnd() * 0.16;
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { const m = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); m.addColorStop(0, `rgba(150,142,118,${a})`); m.addColorStop(1, 'rgba(150,142,118,0)'); g.fillStyle = m; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); }
    }
    g.globalCompositeOperation = 'source-over';
  },
  // raw hides, hair side out, patched and stitched
  hide(g, S, rnd) {
    g.fillStyle = rgb(112, 86, 62); g.fillRect(0, 0, S, S);
    // the colour runs from one beast to the next without an edge
    const cloud = (n, c, lo, hi, a) => { for (let i = 0; i < n; i++) { const x = rnd() * S, y = rnd() * S, r = lo + rnd() * (hi - lo), k = a * (0.5 + rnd() * 0.5); for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) { const m = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); m.addColorStop(0, `rgba(${c},${k})`); m.addColorStop(1, `rgba(${c},0)`); g.fillStyle = m; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } } };
    cloud(16, '62,44,32', 50, 130, 0.55); cloud(12, '158,130,98', 40, 110, 0.45); cloud(30, '78,56,40', 14, 40, 0.35);
    streaks(g, S, rnd, 5200, 11, [[84, 62, 44], [138, 110, 82], [64, 47, 34], [120, 94, 68]], 1);
    // seams where one is stitched to the next
    for (const [x0, y0, x1, y1] of [[0, S * 0.52, S, S * 0.52], [S * 0.46, 0, S * 0.46, S * 0.52], [S * 0.24, S * 0.52, S * 0.24, S]]) {
      g.strokeStyle = 'rgba(40,28,20,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const n = 26, dx = (x1 - x0) / n, dy = (y1 - y0) / n; g.strokeStyle = 'rgba(176,152,116,0.5)'; g.lineWidth = 1.2;
      for (let i = 0; i < n; i++) { const x = x0 + dx * (i + 0.5), y = y0 + dy * (i + 0.5); g.beginPath(); if (dx) { g.moveTo(x - 2, y - 5); g.lineTo(x + 2, y + 5); } else { g.moveTo(x - 5, y - 2); g.lineTo(x + 5, y + 2); } g.stroke(); }
    }
  },
  // plain weave, dyed by its tint and faded in folds
  cloth(g, S, rnd) { mottle(g, S, rnd, [214, 208, 196], 90, 0.16, 40); g.globalAlpha = 0.16; for (let i = 0; i < S; i += 2) { g.fillStyle = i % 4 ? '#8d8674' : '#fffaf0'; g.fillRect(i, 0, 1, S); g.fillRect(0, i, S, 1); } g.globalAlpha = 1; },
  water(g, S, rnd) { mottle(g, S, rnd, [46, 74, 72], 60, 0.4, 40); },
  // a street: many-sided blocks of dark stone, worn smooth, earth between them
  paving(g, S, rnd) {
    const n = 9, c = S / n, at = [], hue = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { at.push([(i + 0.5 + (rnd() - 0.5) * 0.66 + (j % 2) * 0.35) * c, (j + 0.5 + (rnd() - 0.5) * 0.66) * c]); hue.push([0.86 + rnd() * 0.26, rnd() * 12 - 4]); }
    const img = g.createImageData(S, S), wrap = (v) => v - S * Math.round(v / S), clamp = (v) => Math.min(1, Math.max(0, v)), blot = Array.from({ length: 26 }, () => [rnd() * S, rnd() * S, 12 + rnd() * 34, (rnd() - 0.45) * 0.3]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let a = 1e9, b = 1e9, k = 0; const row = Math.floor(y / c); // (only the stones near enough to matter)
      for (let q = row - 2; q <= row + 2; q++) for (let i = 0; i < n; i++) { const t = ((q + n) % n) * n + i, d = Math.hypot(wrap(x - at[t][0]), wrap(y - at[t][1])); if (d < a) { b = a; a = d; k = t; } else if (d < b) b = d; }
      let soil = 0; for (const [bx, by, br, ba] of blot) { const d = Math.hypot(wrap(x - bx), wrap(y - by)) / br; if (d < 1) soil += ba * (1 - d); }
      const m = clamp((b - a - 0.7 - rnd() * 0.8) / 1.5), worn = 0.8 + 0.2 * clamp((b - a - 1.5) / 6), r = 0.92 + rnd() * 0.16, v = hue[k][0] * r * worn * (1 - soil * 0.5), w = hue[k][1], o = (y * S + x) * 4;
      img.data[o] = (66 * (1 - m) + (104 + w) * m) * v; img.data[o + 1] = (56 * (1 - m) + (95 + w * 0.5) * m) * v; img.data[o + 2] = (43 * (1 - m) + (82 - w * 0.4) * m) * v; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  },
  // trodden earth of a rampart: soil with a thin skin of grass
  earth(g, S, rnd) {
    mottle(g, S, rnd, [108, 94, 66], 240, 0.5, 22);
    mottle2(g, S, rnd, [92, 102, 58], 90, 0.34);
    streaks(g, S, rnd, 60, 14, [[84, 74, 52], [120, 108, 78]], 2);
  },
};
function mottle2(g, S, rnd, tone, n, alpha) {
  for (let i = 0; i < n; i++) { const x = rnd() * S, y = rnd() * S, r = 5 + rnd() * 20; g.fillStyle = rgb(...tone, 0.85 + rnd() * 0.3); g.globalAlpha = alpha * (0.4 + rnd() * 0.6); for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.7), rnd() * 3, 0, 6.3); g.fill(); } }
  g.globalAlpha = 1;
}
const SCANS = {}, SCANNED = ['stone', 'tile', 'timber', 'thatch', 'plaster', 'earth'];
/** Loads the scanned materials. To be waited for before the first town is built. */
export async function loadTownTextures(urls) {
  const L = new THREE.TextureLoader();
  await Promise.all(SCANNED.flatMap((k) => ['Col', 'Nor'].map(async (m) => {
    const t = await L.loadAsync(urls[k + m]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (m === 'Col') t.colorSpace = THREE.SRGBColorSpace;
    (SCANS[k] ??= {})[m] = t;
  })));
}
const METRES = { thatch: 2.6, wattle: 2.4, plaster: 3.2, tile: 2.4, timber: 1.6, stone: 3.4, earth: 3, hide: 2.2, cloth: 1.2, water: 2, paving: 4.2 }; // world size of one texture repeat
const SCAN_METRES = { stone: 3.6, tile: 2.6, timber: 1.7, thatch: 1.5, plaster: 3.4, earth: 3 }, DEEP = { stone: 1.15, tile: 1, timber: 1, thatch: 1.1, plaster: 1.3, earth: 1 };
const metres = (k) => (SCANS[k]?.Nor ? SCAN_METRES[k] : METRES[k]);
const BUMP = { thatch: 3, wattle: 3, plaster: 1, tile: 4, timber: 2.5, stone: 4, earth: 2, hide: 1, cloth: 0.6, water: 0.5, paving: 4 }; // how far the painted relief stands out in the light
let mats = null;
function materials() {
  if (mats) return mats;
  mats = {};
  for (const k of Object.keys(PAINTERS)) { const scan = SCANS[k]?.Nor && SCANS[k], map = scan ? scan.Col : paint(256, PAINTERS[k]), n = DEEP[k]; mats[k] = new THREE.MeshStandardMaterial({ map, ...(scan ? { normalMap: scan.Nor, normalScale: new THREE.Vector2(n, n) } : { bumpMap: map, bumpScale: BUMP[k] ?? 2 }), vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1.25, side: k === 'thatch' || k === 'tile' || k === 'cloth' || k === 'wattle' ? THREE.DoubleSide : THREE.FrontSide }); }
  mats.water.roughness = 0.12; mats.paving.roughness = 0.82; mats.paving.polygonOffset = true; mats.paving.polygonOffsetFactor = mats.paving.polygonOffsetUnits = -1;
  return mats;
}

// ---------- geometry ----------
/** Collects pieces per material. Each piece gets UVs in metres and a vertex tint that darkens towards the ground. */
class Builder {
  constructor() { this.parts = {}; }
  /** mapping: 'box' (by facing), 'roof' (rows run along local x), 'round' (keeps the geometry's own UVs, scaled) */
  add(mat, geo, { tint = [1, 1, 1], mapping = 'box', matrix = null, su = 1, sv = 1, grime = 1, eaves = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, t = matrix && matrix.elements, uo = t ? t[12] + t[14] : 0, vo = t ? t[13] : 0, uv = g.attributes.uv ? g.attributes.uv.array : new Float32Array(n * 2), col = new Float32Array(n * 3), M = metres(mat);
    let lo = Infinity; for (let i = 0; i < n; i++) lo = Math.min(lo, P.getY(i));
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
      if (mapping === 'roof') { uv[i * 2] = x / M; uv[i * 2 + 1] = Math.abs(z) / Math.max(0.3, ay) / M; } // (how far down the slope)
      else if (mapping === 'round') { uv[i * 2] *= su / M; uv[i * 2 + 1] *= sv / M; }
      else if (ay > 0.8) { uv[i * 2] = x / M; uv[i * 2 + 1] = z / M; }
      else if (ax > az) { uv[i * 2] = (z + uo) / M; uv[i * 2 + 1] = (y + vo) / M; }
      else { uv[i * 2] = (x + uo) / M; uv[i * 2 + 1] = (y + vo) / M; } // (reckoned from where the piece stands, so that the courses run on from one to the next)
      let k = 1 - 0.3 * grime * Math.max(0, 1 - (y - lo) / 1.1) ** 2;
      if (eaves && y > eaves - 1) k *= 1 - 0.34 * Math.min(1, (y - eaves + 1) / 0.85); // (the shade under the eaves)
      col[i * 3] = tint[0] * k; col[i * 3 + 1] = tint[1] * k; col[i * 3 + 2] = tint[2] * k;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (matrix) g.applyMatrix4(matrix);
    (this.parts[mat] ??= []).push(g);
  }
  build() {
    const group = new THREE.Group(), M = materials();
    for (const [k, list] of Object.entries(this.parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), M[k]);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}
/** Builds one plain house, for the small towns of the campaign map, and returns the shape of its walls: { r } or { hw, hd }, and h, the height of the eaves. */
function house(B, rnd, m, culture) {
  const at = (g, y = 0) => g.translate(0, y, 0);
  if (culture === 'barbarian') {
    const shade = 0.8 + rnd() * 0.35, thatch = [shade, shade * 0.97, shade * 0.9];
    if (rnd() < 0.62) {
      // round house: wattle wall under a deep conical thatch
      const r = 2.5 + rnd() * 1.9, wall = 1.45, rise = 3.0 + r * 0.45;
      B.add('wattle', new THREE.CylinderGeometry(r, r, wall, 14, 1, true).translate(0, wall / 2, 0), { matrix: m, mapping: 'round', su: r * 6.28, sv: wall, tint: [shade, shade, shade] });
      B.add('thatch', new THREE.ConeGeometry(r + 0.75, rise, 16, 1, true).translate(0, wall - 0.3 + rise / 2, 0), { matrix: m, mapping: 'round', su: (r + 0.75) * 6.28, sv: Math.hypot(rise, r), tint: thatch, grime: 0.5 });
      B.add('timber', box(0.12, 1.25, 0.95, r + 0.02, 0, 0), { matrix: m, tint: [0.3, 0.28, 0.26] });
      return { r, h: wall + rise * 0.4 };
    } else {
      const w = 8 + rnd() * 6, d = 4.6 + rnd() * 1.6, wall = 1.7, rise = d * 0.52;
      B.add(rnd() < 0.5 ? 'wattle' : 'timber', box(w, wall, d), { matrix: m, tint: [shade, shade, shade] });
      const [roof, ends] = gable(w, d, rise, 0.55);
      B.add('thatch', at(roof, wall), { matrix: m, mapping: 'roof', tint: thatch, grime: 0 }); B.add('timber', at(ends, wall), { matrix: m, tint: [0.9, 0.9, 0.9], grime: 0 });
      B.add('timber', box(1.0, 1.4, 0.12, (rnd() - 0.5) * w * 0.5, 0, d / 2 + 0.02), { matrix: m, tint: [0.3, 0.28, 0.26] });
      return { hw: w / 2, hd: d / 2, h: wall + rise * 0.4 };
    }
  }
  // masonry house: plastered walls, low tiled roof, shuttered openings
  const storeys = rnd() < 0.3 ? 2 : 1, w = 7 + rnd() * 6, d = 5 + rnd() * 2.4, wall = storeys * 2.9 + 0.3, rise = d * 0.21;
  const tone = [[1, 0.98, 0.93], [1.0, 0.93, 0.8], [0.96, 0.86, 0.74], [1.03, 1, 0.96]][Math.floor(rnd() * 4)], v = 0.85 + rnd() * 0.2, rt = 0.85 + rnd() * 0.3;
  B.add('plaster', box(w, wall, d), { matrix: m, tint: tone.map((c) => c * v) });
  const [roof, ends] = gable(w, d, rise, 0.45);
  B.add('tile', at(roof, wall), { matrix: m, mapping: 'roof', tint: [rt, rt, rt], grime: 0 }); B.add('plaster', at(ends, wall), { matrix: m, tint: tone.map((c) => c * v), grime: 0 });
  const dark = [0.24, 0.21, 0.19];
  B.add('timber', box(1.05, 2.0, 0.1, (rnd() - 0.5) * w * 0.4, 0, d / 2 + 0.02), { matrix: m, tint: dark, grime: 0 });
  for (let s = 0; s < storeys; s++) for (let k = -1; k <= 1; k += 2) {
    if (rnd() < 0.25) continue;
    B.add('timber', box(0.6, 0.75, 0.1, k * w * (0.26 + rnd() * 0.1), 1.45 + s * 2.9, d / 2 + 0.02), { matrix: m, tint: dark, grime: 0 });
    B.add('timber', box(0.1, 0.75, 0.6, w / 2 + 0.02, 1.45 + s * 2.9, k * d * 0.22), { matrix: m, tint: dark, grime: 0 });
  }
  return { hw: w / 2, hd: d / 2, h: wall };
}

/** The same for its temple. */
function temple(B, m) {
  const pale = [1.04, 1.02, 0.97];
  B.add('stone', box(17, 1.3, 9.5), { matrix: m, tint: [1.05, 1.03, 0.98] });
  B.add('plaster', box(11, 5.4, 7.2, -2.4, 1.3, 0), { matrix: m, tint: pale });
  for (let i = 0; i < 4; i++) for (const x of [7.4, 4.6]) { if (x < 7 && i > 0 && i < 3) continue; B.add('plaster', new THREE.CylinderGeometry(0.36, 0.43, 5.4, 10).translate(x, 1.3 + 2.7, -3.6 + i * 2.4), { matrix: m, mapping: 'round', su: 2.5, sv: 5.4, tint: pale, grime: 0.4 }); }
  B.add('plaster', box(16.4, 0.7, 8.6, 0, 6.7, 0), { matrix: m, tint: pale, grime: 0 });
  const [roof, ends] = gable(16.4, 8.6, 2.0, 0.3);
  B.add('tile', roof.translate(0, 7.4, 0), { matrix: m, mapping: 'roof', grime: 0 }); B.add('plaster', ends.translate(0, 7.4, 0), { matrix: m, tint: pale, grime: 0 });
}

/** A leather tent for eight men, its door along local +z; for an officer, a bigger one with walls. Returns its footprint. */
function tent(B, rnd, m, big = 0) {
  const w = [3.2, 5.6, 9.5][big], d = [3.4, 5, 7][big], wall = [0.35, 1.5, 2.1][big], rise = [1.65, 1.7, 2.3][big], v = 0.78 + rnd() * 0.34, tone = big === 2 ? [1.0, 0.5, 0.42] : [v * 1.12, v, v * 0.84];
  const turn = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationY(Math.PI / 2)); // (the ridge runs back from the door)
  // the roof sags between its ridge pole and its ropes
  const n = 5, k = 4, pos = [], P = (i, j, s) => { const u = i / n, q = j / k, sag = 0.09 * Math.sin(u * Math.PI * 2 + 0.6) ** 2 + 0.16 * Math.sin(q * Math.PI) * (big ? 1.4 : 1); return [(u - 0.5) * (d + 0.3), wall + rise * (1 - q) - sag * 0.8 - (q === 1 ? 0.06 : 0), s * q * (w / 2 + 0.12)]; };
  for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = P(i, j, s), b = P(i + 1, j, s), c = P(i + 1, j + 1, s), e = P(i, j + 1, s); pos.push(...(s > 0 ? [a, e, c, a, c, b] : [a, b, c, a, c, e]).flat()); }
  const roof = new THREE.BufferGeometry(); roof.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); roof.computeVertexNormals();
  B.add('hide', roof, { matrix: turn, mapping: 'roof', tint: tone, grime: 0.5 });
  const dim = tone.map((c) => c * 0.86), ends = gable(d, w, rise, 0)[1];
  B.add('hide', ends.translate(0, wall, 0), { matrix: turn, tint: dim, grime: 0 }); B.add('hide', box(d, wall, w - 0.06), { matrix: turn, tint: dim });
  // the door, one flap thrown back; poles through the ridge; pegs and ropes
  const h = wall + rise * 0.62, dw = big ? 0.75 : 0.5;
  const door = new THREE.BufferGeometry(); door.setAttribute('position', new THREE.Float32BufferAttribute([-dw, 0, d / 2 + 0.03, dw, 0, d / 2 + 0.03, 0.04, h, d / 2 + 0.03], 3)); door.computeVertexNormals();
  B.add('hide', door, { matrix: m, tint: [0.09, 0.075, 0.06], grime: 0 });
  for (const z of [d / 2 + 0.06, -d / 2 - 0.06]) B.add('timber', new THREE.CylinderGeometry(0.04, 0.05, wall + rise + 0.22, 5).translate(0, (wall + rise + 0.22) / 2, z), { matrix: m, mapping: 'round', su: 0.4, sv: 2, grime: 0 });
  const rope = (x0, y0, z0, x1, z1) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, 0, z1), L = a.distanceTo(b); B.add('timber', new THREE.CylinderGeometry(0.012, 0.012, L, 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((x0 + x1) / 2, y0 / 2, (z0 + z1) / 2), { matrix: m, mapping: 'round', tint: [1.15, 1.05, 0.85], grime: 0 }); B.add('timber', box(0.05, 0.22, 0.05, x1, -0.02, z1), { matrix: m, grime: 0 }); };
  for (const s of [-1, 1]) { for (let i = 0; i <= (big ? 3 : 2); i++) { const z = (i / (big ? 3 : 2) - 0.5) * (d - 0.2); rope(s * (w / 2 + 0.1), wall, z, s * (w / 2 + 0.75 + big * 0.35), z); } rope(0, wall + rise, s * (d / 2 + 0.06), 0, s * (d / 2 + 1.0 + big * 0.4)); }
  return { hw: w / 2, hd: d / 2, h: wall + rise * 0.55 };
}
/** A baggage cart, tipped forward on its shafts. */
function cart(B, m, empty = false) {
  B.add('timber', box(1.5, 0.09, 2.5, 0, 0.75, 0), { matrix: m, grime: 0 });
  for (const s of [-1, 1]) {
    B.add('timber', box(0.06, 0.45, 2.5, s * 0.74, 0.8, 0), { matrix: m, grime: 0 }); B.add('timber', box(0.08, 0.08, 1.9, s * 0.4, 0.68, 2.1), { matrix: m, grime: 0 });
    const rim = new THREE.TorusGeometry(0.58, 0.05, 5, 16).rotateY(Math.PI / 2).translate(s * 0.88, 0.6, 0); B.add('timber', rim, { matrix: m, mapping: 'round', tint: [0.7, 0.66, 0.6], grime: 0 });
    for (let k = 0; k < 4; k++) B.add('timber', new THREE.BoxGeometry(0.045, 1.12, 0.06).rotateX((k * Math.PI) / 4).translate(s * 0.88, 0.6, 0), { matrix: m, tint: [0.7, 0.66, 0.6], grime: 0 });
  }
  if (!empty) for (const [x, z, r] of [[-0.3, -0.7, 0.34], [0.32, -0.5, 0.36], [0, 0.35, 0.38]]) B.add('hide', new THREE.SphereGeometry(r, 7, 5).scale(1, 0.75, 1.25).translate(x, 1.02, z), { matrix: m, mapping: 'round', su: 1.5, sv: 1, tint: [1.2, 1.08, 0.85], grime: 0 });
  return { hw: 1, hd: 1.4, h: 1.2 };
}
/** Where the men ate their dinner: a ring of stones, burnt wood, a pot on three sticks. */
function hearth(B, rnd, m) {
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + rnd() * 0.3; B.add('stone', box(0.24, 0.16, 0.2, Math.cos(a) * 0.52, -0.02, Math.sin(a) * 0.52), { matrix: m, grime: 0 }); }
  B.add('earth', new THREE.CylinderGeometry(0.42, 0.45, 0.05, 9).translate(0, 0.02, 0), { matrix: m, mapping: 'round', tint: [0.12, 0.11, 0.1], grime: 0 });
  for (let i = 0; i < 3; i++) { const a = i * 2.09, q = new THREE.CylinderGeometry(0.02, 0.025, 1.5, 4).rotateZ(0.42).translate(0.31, 0.68, 0).rotateY(a); B.add('timber', q, { matrix: m, mapping: 'round', tint: [0.7, 0.65, 0.6], grime: 0 }); }
  B.add('earth', new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.85, 1).translate(0, 0.5, 0), { matrix: m, mapping: 'round', tint: [0.1, 0.09, 0.085], grime: 0 });
}
/**
 * The inside of a marching camp. Romans, and those who learnt it from them, pitch in rows by the century with streets between,
 * the general's tent facing the gate; others pitch where they stop, with their wagons about them.
 */
function pitch(B, rnd, { half, depth, inside, tidy, facing, place, stand, fires }) {
  const put = (what, x, d, yaw, ...more) => stand(x, d, yaw, what(B, rnd, place(x, d, yaw, 0.04), ...more)), wagon = (x, d, yaw) => stand(x, d, yaw, cart(B, place(x, d, yaw, 0.02)));
  const out = facing > 0 ? Math.PI : 0, first = inside + 11, spots = [];
  if (tidy) {
    const hq = first + 21; put(tent, 0, hq, out, 2); spots.push([0, hq, 11]);
    for (const k of [-1, 1]) { put(tent, k * 13, hq - 0.5, out, 1); put(tent, k * 21.5, hq - 0.5, out, 1); }
    for (let b = 0; b < 5; b++) for (const k of [-1, 1]) for (let row = 0; row < 7; row++) {
      const d = first + row * 7.4; if (d > depth - 4 || (b < 2 && Math.abs(d - hq) < 8)) continue;
      for (let i = 0; i < 3; i++) { const x = k * (8 + b * 19 + i * 5.1); if (Math.abs(x) > half - 6 || rnd() < 0.05) continue; put(tent, x + (rnd() - 0.5) * 0.25, d + (rnd() - 0.5) * 0.2, (row % 2 ? 0 : Math.PI) + (rnd() - 0.5) * 0.05); }
      if (row % 2 === 0 && rnd() < 0.7) { const x = k * (13 + b * 19), z = d + 3.7; hearth(B, rnd, place(x, z, rnd() * 6, 0)); if (rnd() < 0.45) fires.push([x, z]); }
    }
    for (let i = 0; i < 9; i++) wagon((rnd() < 0.5 ? -1 : 1) * (half - 5 - rnd() * 3), first + 3 + i * 5.5, rnd() * 0.5);
  } else {
    put(tent, 0, first + 20, out, 2); spots.push([0, first + 20, 9]);
    for (let t = 0; t < 3000 && spots.length < 105; t++) {
      const x = (rnd() * 2 - 1) * (half - 7), d = first - 1 + rnd() * (depth - 5 - first); if (Math.abs(x) < 4.5 && d < first + 14) continue;
      if (spots.some((s) => Math.hypot(s[0] - x, s[1] - d) < (s[2] || 6.4))) continue; spots.push([x, d]);
      const q = rnd(); if (q < 0.7) put(tent, x, d, rnd() * 6.28, q < 0.08 ? 1 : 0); else if (q < 0.86) wagon(x, d, rnd() * 6.28); else { hearth(B, rnd, place(x, d, 0, 0)); if (rnd() < 0.6) fires.push([x, d]); }
    }
  }
}

/**
 * The besiegers' own lines, a long bowshot behind where the assault forms up: their tents, a row of stakes with a wide gap in it, carts, and the
 * screens of wattle they have been working behind.
 */
function siegeLines(B, rnd, { R, side, place, stand, fires, tidy, plain }) {
  const put = (what, x, d, yaw, ...more) => stand(x, d, yaw, what(B, rnd, place(x, d, yaw, 0.04), ...more)), few = plain ? 0.5 : 1;
  if (tidy) { for (const k of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 7 * few; i++) if (rnd() > 0.06) put(tent, k * (19 + i * 7.4) + (rnd() - 0.5) * 0.3, -131 - row * 8.2 + (rnd() - 0.5) * 0.3, (row % 2 ? 0 : Math.PI) + (rnd() - 0.5) * 0.05, row === 1 && i === 0 ? 1 : 0); }
  else { const spots = []; for (let n = 0; n < 600 && spots.length < 36 * few; n++) { const x = (rnd() * 2 - 1) * 72, d = -128 - rnd() * 24; if (Math.abs(x) < 12 || spots.some((s) => Math.hypot(s[0] - x, s[1] - d) < 7)) continue; spots.push([x, d]); put(tent, x, d, rnd() * 6.28, rnd() < 0.12 ? 1 : 0); } }
  for (const [x, d] of [[-24, -125], [31, -124.5], [57, -126], [-55, -125.5]]) { hearth(B, rnd, place(x, d, rnd() * 6, 0)); fires.push([x, d]); }
  for (const [x, d] of [[-15, -123], [44, -123], [-70, -124]]) stand(x, d, rnd() * 3, cart(B, place(x, d, rnd() * 3, 0.02)));
  // wattle screens: a pair before each stone-thrower, with its stones by it, and others left standing about where the archers have been
  for (const T of R.throwers) {
    for (const k of [-1, 1]) screen(B, rnd, place(T.x + k * 2.1, T.d + 3.5 + rnd() * 0.3, k * side * 0.3, 0.06), side);
    for (let i = 0; i < 11; i++) { const low = i < 7, a = i * 0.9 + rnd() * 0.3, r = low ? (i ? 0.52 : 0) : 0.25; B.add('stone', new THREE.IcosahedronGeometry(0.2 + 0.07 * rnd(), 1), { matrix: place(T.x + side * 2.95 + Math.cos(a) * r, T.d - 0.7 + Math.sin(a) * r, rnd() * 6, low ? -0.14 : -0.44), mapping: 'round', grime: 0.5 }); }
  }
  for (let i = 0; i < 7; i++) { const k = i % 2 ? 1 : -1; screen(B, rnd, place(k * (42 + rnd() * 24), -45 - rnd() * 14, (rnd() - 0.5) * 0.9, 0.06), side); }
  // stakes, sharpened, leaning towards the town
  for (const k of [-1, 1]) for (let x = 37; x < 84; x += 0.95 / few) { const h = 1.5 + rnd() * 0.4, m = place(k * (x + (rnd() - 0.5) * 0.3), -119 + (rnd() - 0.5) * 0.4, tidy ? 0 : Math.PI, 0.15), g = new THREE.CylinderGeometry(0.05, 0.085, h, 5).translate(0, h / 2, 0); g.rotateX(0.5 + (rnd() - 0.5) * 0.24).rotateZ((rnd() - 0.5) * 0.4); B.add('timber', g, { matrix: m, mapping: 'round', tint: [0.9, 0.82, 0.7], grime: 0 }); }
}
/** A screen of woven withies on a frame, propped from behind, for men to work behind within bowshot of a wall. `to`: which way along z the wall lies. */
function screen(B, rnd, m, to) {
  const lean = -0.2 * to, W = 1.9, H = 1.75; for (const x of [-W / 2, 0, W / 2]) B.add('timber', box(0.08, H + 0.12, 0.08, x, 0, 0).rotateX(lean), { matrix: m, tint: [0.66, 0.58, 0.5], grime: 0.4 });
  for (let i = 0; i < 18; i++) { const v = 0.72 + 0.5 * rnd(); for (const [x, k] of [[-W / 4, i % 2 ? 1 : -1], [W / 4, i % 2 ? -1 : 1]]) B.add('timber', box(W / 2 + 0.06 + 0.07 * rnd(), 0.1, 0.05, x, 0.06 + i * 0.095, 0.035 * k).rotateX(lean), { matrix: m, tint: [v * 1.05, v * 0.94, v * 0.76], grime: 0.3 }); }
  for (const x of [-0.7, 0.7]) { const g = new THREE.CylinderGeometry(0.035, 0.045, 1.75, 5).translate(0, 0.875, 0); g.rotateX(0.72 * to); g.translate(x, 0, -1.25 * to); B.add('timber', g, { matrix: m, mapping: 'round', tint: [0.8, 0.72, 0.62], grime: 0 }); }
}

/** The pieces a town is made of, for whoever wants to build a small one (see tools/thumbs.html). */
export const PIECES = { Builder, box, house, temple, materials, mulberry };

/**
 * Builds the town. t = { side, front, half, depth, gate, culture, walls, seed, heightAt }: `front` is the z of the wall line,
 * `side` the direction (±1) the town lies in from there. With t.rampart (see battle/rampart.js) the wall is one
 * being stormed: it gets its walkway and bank, ladders that go up as the rules raise them, gates that
 * stand shut until they are opened, and whatever breaches the siege has made. Returns a Group with .dispose() and .tick().
 */
export function makeTown(t) {
  const { side, front, half, depth, gate, culture, walls, heightAt } = t, R = t.rampart || null;
  const rnd = mulberry(1000 + t.seed * 31), B = new Builder(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0); B.homes = true;
  const place = (x, d, yaw = 0, sink = 0.25) => { const z = front + side * d; return new THREE.Matrix4().compose(P.set(x, heightAt(x, z) - sink, z), Q.setFromAxisAngle(UP, yaw), S); };
  
  // houses, kept off the street that runs in from the gate
  const houses = []; // houses: their footprints, for the rules (see battle/houses.js)
  const stand = (x, d, yaw, shape) => { const z = front + side * d; houses.push({ x, z, y: heightAt(x, z), yaw, ...shape }); };
  const masonry = culture !== 'barbarian' && !t.camp, fires = [];
  if (t.camp) pitch(B, rnd, { half, depth, inside: R ? R.inside : 3, tidy: culture !== 'barbarian', facing: side, place, stand, fires });
  const plan = t.camp ? null : planTown({ side, half, depth, culture, walls, seed: t.seed, inside: R ? R.inside : null, barred: !!R?.barred }), paved = [], bars = []; // (bars: the pieces of the barricade, and which parts of the picture each is)
  for (const l of plan?.lots || []) {
    const z = front + side * l.d, y0 = heightAt(l.x, z), m = place(l.x, l.d, l.yaw, 0), c = Math.cos(l.yaw), n = Math.sin(l.yaw), G = (u, v) => heightAt(l.x + u * c + v * n, z - u * n + v * c) - y0;
    const own = mulberry(Math.floor((l.look ?? 0.5) * 1e6) + 7);
    if (l.kind === 'bar') {
      const from = Object.fromEntries(Object.keys(B.parts).map((k) => [k, B.parts[k].length])); D.barricade(B, own, m, l, t.plain, G, -side, cart);
      bars.push({ h: null, i: houses.length, runs: Object.keys(B.parts).filter((k) => B.parts[k].length > (from[k] || 0)).map((k) => ({ kind: k, from: from[k] || 0, to: B.parts[k].length })), at: 0 });
    } else if (l.kind === 'house') D.cityHouse(B, own, m, l, culture, t.plain, G); else if (l.kind === 'temple') D.cityTemple(B, own, place(l.x, l.d, l.yaw, 0.1), culture);
    else ({ round: D.roundHouse, long: D.longHouse, hall: D.longHouse, granary: D.granary, stack: D.stack, pen: D.pen, fountain: D.fountain, stall: D.stall, stones: D.stones, javelins: D.javelins, brazier: D.brazier, cart: (b, r, q) => cart(b, q), hearth: (b, r, q) => hearth(b, r, q) })[l.kind](B, own, m, l, t.plain, G);
    if (l.kind === 'hearth') fires.push([l.x, l.d]); if (l.kind === 'brazier') fires.push([l.x, l.d, 0.9]);
    stand(l.x, l.d, l.yaw, { hw: l.hw, hd: l.hd, r: l.r, h: l.h, ...(l.bar && { bar: true }) }); if (l.bar) bars[bars.length - 1].h = houses[houses.length - 1];
  }
  // the streets, laid over the ground as it lies, with a kerb along the one from the gate
  for (const q of masonry ? plan.streets : []) {
    const L = Math.hypot(q.x1 - q.x0, q.d1 - q.d0), ux = (q.x1 - q.x0) / L, ud = (q.d1 - q.d0) / L, n = Math.ceil(L / 1.0), k = Math.max(2, Math.ceil((q.half * 2) / 1.0)), up = q.main ? 0.085 : 0.075;
    const top = (x, z) => { let y = heightAt(x, z); for (const [u, v] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) y = Math.max(y, (y + heightAt(x + u, z + v)) / 2, heightAt(x + u, z + v) - 0.05); return y; }; // (never under a hump between two corners)
    const at = (i, j) => { const a = (i / n) * L, b = (j / k - 0.5) * 2 * (q.half + (j === 0 || j === k ? 0.12 * Math.sin(a * 2.3) + 0.1 * Math.sin(a * 5.1) : 0)), x = q.x0 + ux * a - ud * b, z = front + side * (q.d0 + ud * a + ux * b); return [x, top(x, z) + up, z]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), e = at(i, j + 1); paved.push(...(side > 0 ? [a, c, b, a, e, c] : [a, b, c, a, c, e]).flat()); }
    if (q.main && !t.plain) for (const s of [-1, 1]) for (let d = R ? R.inside + 1.5 : 2; d < q.d1 - 1; d += 1.55) { if (plan.streets.some((o) => o !== q && d > Math.min(o.d0, o.d1) - o.half - 0.6 && d < Math.max(o.d0, o.d1) + o.half + 0.6 && (!o.square || Math.sign(o.x1) === s))) continue; const v = 0.86 + rnd() * 0.22; B.add('stone', box(0.34, 0.42, 1.5), { matrix: place(s * (q.half + 0.18) + (rnd() - 0.5) * 0.04, d, (rnd() - 0.5) * 0.03, 0.24), tint: [v, v * 0.98, v * 0.94], grime: 0.5 }); }
  }
  if (paved.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(paved, 3)); g.computeVertexNormals(); B.add('paving', g, { grime: 0 }); }
  const group = new THREE.Group(), stumps = []; // stumps: the lengths of battlement that can be knocked down (see scars.js)
  if (R && !R.camp) siegeLines(B, rnd, { R, side, place, stand, fires, tidy: side > 0, plain: t.plain });

  const span = (x0, x1) => [Math.min(x0, x1), Math.abs(x1 - x0)];
  if (walls >= 2) {
    // stone curtain wall with a parapet, square towers and a gatehouse
    const H = 5.6, T = 2.2;
    const merlon = (m, x, y, z) => { B.add('stone', box(1.0, 0.8, 0.5, x, y, z), { matrix: m, grime: 0 }); B.add('stone', box(1.1, 0.1, 0.62, x, y + 0.8, z), { matrix: m, tint: [1.1, 1.08, 1.04], grime: 0 }); };
    const run = (ax, ad, bx, bd) => {
      const len = Math.hypot(bx - ax, bd - ad), along = Math.abs(bx - ax) > Math.abs(bd - ad), n = Math.max(1, Math.round(len / 12));
      for (let i = 0; i < n; i++) {
        // short lengths, each seated on its own patch of ground
        const f0 = i / n, f1 = (i + 1) / n, x = ax + (bx - ax) * (f0 + f1) / 2, d = ad + (bd - ad) * (f0 + f1) / 2, l = len / n + 0.05;
        const m = place(x, d, along ? 0 : Math.PI / 2, 1.2);
        B.add('stone', box(l, H + 1.2, T), { matrix: m, grime: 1.4 });
        for (let k = 0; k < Math.floor(l / 1.9); k++) merlon(m, -l / 2 + 0.95 + k * 1.9, H + 1.2, along ? -side * (T / 2 - 0.25) : (bx > 0 ? 1 : -1) * (T / 2 - 0.25));
      }
    };
    const tower = (x, d, h = 8.6, w = 5.4) => {
      const m = place(x, d, 0, 1.2), pale = [1.08, 1.06, 1.02], e = w / 2;
      B.add('stone', box(w, h + 1.2, w), { matrix: m, tint: [0.97, 0.97, 0.97], grime: 1.4 });
      B.add('stone', box(w + 0.36, 1.2 + 0.85, w + 0.36), { matrix: m, tint: [0.82, 0.81, 0.79], grime: 1 }); // the footing it stands on
      for (const y of [h * 0.62, h - 0.28]) B.add('stone', box(w + 0.26, 0.24, w + 0.26, 0, y + 1.2, 0), { matrix: m, tint: pale, grime: 0 });
      // loopholes, towards the field and to either side
      for (const [y, off] of [[h * 0.36, 0], [h * 0.76, -1.1], [h * 0.76, 1.1]]) for (const [ox, oz, bw, bd] of [[off, -side * e, 0.17, 0.05], [e, off, 0.05, 0.17], [-e, off, 0.05, 0.17]]) B.add('stone', box(bw, 1.05, bd, ox, y + 1.2, oz), { matrix: m, tint: [0.05, 0.05, 0.05], grime: 0 });
      for (let k = 0; k < 3; k++) for (const [ox, oz, bw, bd] of [[(k - 1) * (e - 0.5), e - 0.25, 1.0, 0.5], [(k - 1) * (e - 0.5), -(e - 0.25), 1.0, 0.5], [e - 0.25, (k - 1) * (e - 0.5), 0.5, 1.0], [-(e - 0.25), (k - 1) * (e - 0.5), 0.5, 1.0]]) { if (R && ox === 0 && oz * side > 0) continue; /* (where the ladder comes up) */ B.add('stone', box(bw, 0.82, bd, ox, h + 1.2, oz), { matrix: m, grime: 0 }); B.add('stone', box(bw + 0.1, 0.1, bd + 0.1, ox, h + 2.02, oz), { matrix: m, tint: pale, grime: 0 }); }
    };
    /** The front of the gatehouse: an arch from tower to tower with its ring of wedge-shaped stones, a moulding and battlements. */
    const archway = (hw, spring, crown, top, d0, deep) => {
      const m = place(0, d0 + deep / 2, 0, 0), rise = crown - spring, r = (hw * hw + rise * rise) / (2 * rise), cy = crown - r, a0 = Math.asin(hw / r), N = 15;
      const shape = new THREE.Shape(); shape.moveTo(-hw, spring); shape.lineTo(-hw, top); shape.lineTo(hw, top); shape.lineTo(hw, spring);
      for (let i = 1; i < 24; i++) { const q = a0 - (2 * a0 * i) / 24; shape.lineTo(Math.sin(q) * r, cy + Math.cos(q) * r); }
      B.add('stone', new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }).translate(0, 0, -deep / 2), { matrix: m, grime: 0 });
      for (let i = 0; i < N; i++) {
        const q = -a0 + (2 * a0 * (i + 0.5)) / N, tall = i === (N - 1) / 2 ? 0.95 : 0.66, v = 1.02 + rnd() * 0.24;
        B.add('stone', new THREE.BoxGeometry((2 * a0 * r) / N - 0.035, tall, 0.36).translate(0, r + tall / 2 - 0.03, 0).rotateZ(-q).translate(0, cy, -side * (deep / 2 + 0.0)), { matrix: m, tint: [v, v * 0.985, v * 0.95], mapping: 'round', su: 0.62, sv: 0.6, grime: 0 });
      }
      B.add('stone', box(hw * 2, 0.24, 0.16, 0, top - 0.5, -side * (deep / 2 + 0.06)), { matrix: m, tint: [1.08, 1.06, 1.02], grime: 0 });
      for (let k = -1; k <= 1; k++) merlon(m, k * 1.95, top, -side * (deep / 2 - 0.25));
    };
    // the wall that is being stormed: built in short lengths, so that it can stand broken down at a breach
    // and leave an embrasure where each ladder will come up
    const stormed = (ax, bx) => {
      const n = Math.round((bx - ax) / 1.9), w = (bx - ax) / n;
      for (let i = 0; i < n; i++) {
        const x = ax + (i + 0.5) * w, k = wallTop(R, x);
        if (k <= 0.03) continue;
        const m = place(x, 0, 0, 1.2), h = k < 1 ? H * Math.max(0.1, k - rnd() * 0.14) : H;
        B.add('stone', box(w + 0.03, h + 1.2, T), { matrix: m, grime: 1.4 });
        if (k >= 1) B.add('stone', box(w + 0.03, 0.2, 0.16, 0, H + 1.2 - 0.3, -side * (T / 2 + 0.06)), { matrix: m, tint: [1.08, 1.06, 1.02], grime: 0 });
        const own = merlonAt(R, x); if (own) { const from = B.parts.stone.length; merlon(m, 0, H + 1.2, -side * (T / 2 - 0.25)); stumps.push({ m: own, from, to: B.parts.stone.length, y: m.elements[13] + H + 1.2 }); }
      }
    };
    const G = gate + 2.7;
    if (R) { stormed(-half, -G); stormed(G, half); } else { run(-half, 0, -G, 0); run(G, 0, half, 0); }
    run(-half, 0, -half, depth); run(half, 0, half, depth);
    // fallen stone where the wall has been brought down
    if (R) for (const g of R.gaps) if (!g.gate) for (let i = 0; i < 26; i++) {
      const w = 0.4 + rnd() * 0.9;
      B.add('stone', box(w, 0.2 + rnd() * 0.45, 0.4 + rnd() * 0.8), { matrix: place(g.x + (rnd() * 2 - 1) * (g.half + 2.5), (rnd() * 2 - 1) * 3.6, rnd() * 3.1, 0.12), tint: [0.92, 0.92, 0.9], grime: 0.5 });
    }
    for (const x of [-half, -half * 0.66, -half * 0.33, half * 0.33, half * 0.66, half]) tower(x, 0);
    for (const x of [-half, half]) for (const d of [depth * 0.5, depth]) tower(x, d);
    tower(-G, 0.4, 10.2, 5.8); tower(G, 0.4, 10.2, 5.8);
    archway(gate + 0.1, 2.75, 4.42, 7.8, -1.3, 1.2);
    // long banners down the towers of the gate, on the side towards the field
    for (const k of [-1, 1]) {
      const m = place(k * G, 0.4 - 2.9 - 0.1, 0, 0), [dye, edge] = culture === 'roman' ? [[0.5, 0.07, 0.05], [0.85, 0.62, 0.24]] : [[0.2, 0.26, 0.46], [0.88, 0.8, 0.62]], fold = (w, h, x, y, out) => { const g = new THREE.PlaneGeometry(w, h, 8, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.045 * Math.sin(P.getX(i) * 7 + P.getY(i) * 0.7) * (0.6 - P.getY(i) / h) + out); if (side > 0) g.rotateY(Math.PI); g.translate(x, y, 0); g.computeVertexNormals(); return g; };
      B.add('cloth', fold(1.5, 4.1, 0, 6.35, 0.06), { matrix: m, tint: dye, grime: 0 }); for (const e of [-1, 1]) B.add('cloth', fold(0.12, 4.1, e * 0.66, 6.35, 0.075), { matrix: m, tint: edge, grime: 0 }); B.add('cloth', fold(1.5, 0.22, 0, 4.42, 0.075), { matrix: m, tint: edge, grime: 0 });
      B.add('cloth', new THREE.RingGeometry(0.28, 0.4, 20).rotateY(side > 0 ? Math.PI : 0).translate(0, 6.9, -side * 0.13), { matrix: m, tint: edge, grime: 0 }); B.add('timber', new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6).rotateZ(Math.PI / 2).translate(0, 8.42, -side * 0.06), { matrix: m, mapping: 'round', tint: [0.6, 0.5, 0.4], grime: 0 });
    }
    B.add('stone', box(gate * 2 + 0.2, 3.4, 2.2, 0, 4.4, 0), { matrix: place(0, 1.0, 0, 0), grime: 0 });
    if (!R) for (const k of [-1, 1]) B.add('timber', box(0.22, 4.3, gate - 0.2, 0, 0, 0), { matrix: place(k * (gate - 0.15), 2.6 + gate / 2, 0, 0.1), tint: [0.7, 0.66, 0.6] });
  } else if (walls === 1) {
    // gate towers of a timber palisade: four posts, a fighting platform, a thatched cap
    for (const k of [-1, 1]) {
      const m = place(k * (gate + 1.6), 0.6, 0, 0.3);
      for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) B.add('timber', new THREE.CylinderGeometry(0.17, 0.2, 7.4, 7).translate(x, 3.7, z), { matrix: m, mapping: 'round', su: 1.2, sv: 7.4 });
      B.add('timber', box(3.6, 0.22, 3.6, 0, 4.3, 0), { matrix: m, grime: 0 });
      for (const [x, z, w, d] of [[0, -1.75 * side, 3.6, 0.1], [-1.15, 1.75 * side, 1.3, 0.1], [1.15, 1.75 * side, 1.3, 0.1] /* (between them the ladder comes up) */, [-1.75, 0, 0.1, 3.6], [1.75, 0, 0.1, 3.6]]) B.add('timber', box(w, 1.1, d, x, 4.5, z), { matrix: m, tint: [0.9, 0.88, 0.84], grime: 0 });
      if (!t.camp) B.add('thatch', new THREE.ConeGeometry(3.3, 2.1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 7.4 + 1.0, 0), { matrix: m, mapping: 'round', su: 14, sv: 3.4, grime: 0 });
      if (!R) B.add('timber', box(0.2, 3.3, gate - 0.3, 0, 0, 0), { matrix: place(k * (gate - 0.2), 2.4 + gate / 2, 0, 0.1), tint: [0.8, 0.76, 0.7] });
    }
    B.add('timber', box(gate * 2 + 1.2, 0.4, 0.4, 0, 4.0, 0), { matrix: place(0, 0, 0, 0), grime: 0 });
  }
  const solid = B.build(); group.add(solid);
  if (stumps.length) {
    // each battlement is a run of points in the one big mesh: to knock it down, its points are brought down to a broken edge
    const mesh = solid.children.find((o) => o.material === materials().stone), P = mesh.geometry.attributes.position, starts = []; let at = 0; for (const g of B.parts.stone) { starts.push(at); at += g.attributes.position.count; }
    for (const s of stumps) s.cut = () => {
      const a = starts[s.from], b = starts[s.to] ?? at, cap = starts[s.to - 1];
      for (let i = a; i < b; i++) { const x = P.getX(i), z = P.getZ(i), q = Math.sin(Math.round(x * 20) * 12.9 + Math.round(z * 20) * 7.7) * 437.5; P.setY(i, i >= cap ? s.y - 0.3 : Math.min(P.getY(i), s.y + 0.04 + 0.42 * (q - Math.floor(q)))); }
      P.addUpdateRange(a * 3, (b - a) * 3); P.needsUpdate = true; mesh.geometry.userData.cut = true;
    };
  }

  // the barricade: each thing in it is a run of points in one of the big meshes, and when that length of it goes each is turned over and thrown down by itself
  const heap = bars.length ? (() => {
    const mats = materials(), starts = {}, V = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3(), things = new Map();
    for (const k of new Set(bars.flatMap((b) => b.runs.map((r) => r.kind)))) { const mesh = solid.children.find((o) => o.material === mats[k]); if (!mesh) continue; let n = 0; starts[k] = { mesh, P: mesh.geometry.attributes.position, N: mesh.geometry.attributes.normal, s: [...B.parts[k].map((g) => { const a = n; n += g.attributes.position.count; return a; }), n] }; }
    for (const b of bars) things.set(b, b.runs.filter((r) => starts[r.kind]).flatMap((r) => { const S = starts[r.kind], out = []; for (let j = r.from; j < r.to; j++) {
      const a = S.s[j], e = S.s[j + 1], p = S.P.array.slice(a * 3, e * 3), nor = S.N.array.slice(a * 3, e * 3), c = [0, 0, 0]; let low = 1e9, high = -1e9, wide = 0; for (let i = 0; i < p.length; i += 3) { c[0] += p[i]; c[1] += p[i + 1]; c[2] += p[i + 2]; low = Math.min(low, p[i + 1]); high = Math.max(high, p[i + 1]); } for (let i = 0; i < 3; i++) c[i] /= p.length / 3;
      for (let i = 0; i < p.length; i += 3) wide = Math.max(wide, Math.hypot(p[i] - c[0], p[i + 1] - c[1], p[i + 2] - c[2])); const u = (x) => { const v = Math.sin(j * 12.9 + x * 78.2 + a) * 43758.5; return v - Math.floor(v); };
      out.push({ S, a, e, p, nor, c, flat: Math.min(0.24, (high - low) / 2, wide * 0.4), dx: (u(1) - 0.5) * 1.1, dz: (u(2) - 0.35) * 1.5 * side, turn: (u(3) - 0.5) * 2.6, tip: (u(4) - 0.5) * 2.2, late: u(5) * 0.35 }); } return out; }));
    return (dt) => { for (const b of bars) {
      const want = b.h.down ? 1 : b.h.left === undefined ? 0 : Math.floor((1 - b.h.left) * 5) * 0.05; if (want <= b.at) continue; b.at = want === 1 ? Math.min(1, Math.max(0.2, b.at) + dt / 0.75) : want;
      for (const o of things.get(b)) {
        const f = b.at >= 1 ? 1 : Math.max(0, Math.min(1, (b.at * 1.35 - o.late) / 1)), k = want === 1 ? f * f * (3 - 2 * f) : b.at * 0.5, y1 = heightAt(o.c[0] + o.dx, o.c[2] + o.dz) + o.flat; q.setFromAxisAngle(ax.set(Math.sin(o.turn * 3), 0, Math.cos(o.turn * 3)), o.tip * k); O.set(0, o.turn * k, 0); const r = Math.cos(O.y), t1 = Math.sin(O.y);
        for (let i = o.a; i < o.e; i++) { const j = (i - o.a) * 3; V.set(o.p[j] - o.c[0], o.p[j + 1] - o.c[1], o.p[j + 2] - o.c[2]).applyQuaternion(q); o.S.P.setXYZ(i, o.c[0] + o.dx * k + V.x * r + V.z * t1, o.c[1] + (Math.min(y1, o.c[1]) - o.c[1]) * k + V.y * (1 - 0.3 * k), o.c[2] + o.dz * k - V.x * t1 + V.z * r); C.set(o.nor[j], o.nor[j + 1], o.nor[j + 2]).applyQuaternion(q); o.S.N.setXYZ(i, C.x * r + C.z * t1, C.y, -C.x * t1 + C.z * r); }
        for (const A of [o.S.P, o.S.N]) { A.addUpdateRange(o.a * 3, (o.e - o.a) * 3); A.needsUpdate = true; } o.S.mesh.geometry.userData.cut = true;
      }
    } };
  })() : null;

  if (walls === 1) {
    // the palisade itself: sharpened logs set side by side, each on its own bit of ground
    const log = mergeGeometries([new THREE.CylinderGeometry(0.15, 0.185, 3.5, 6).translate(0, 1.75, 0), new THREE.ConeGeometry(0.15, 0.55, 6).translate(0, 3.5 + 0.27, 0)]);
    const U = log.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 0.7, U.getY(i) * 2.2);
    const line = [];
    const run = (ax, ad, bx, bd) => { const len = Math.hypot(bx - ax, bd - ad), n = Math.round(len / 0.36); for (let i = 0; i <= n; i++) line.push([ax + (bx - ax) * i / n, ad + (bd - ad) * i / n]); };
    const G = gate + 0.2;
    run(-half, depth, -half, 0); run(-half, 0, -G, 0); run(G, 0, half, 0); run(half, 0, half, depth);
    const mat = materials().timber.clone(); mat.vertexColors = false;
    // under storm: no logs where the palisade has been pulled down, stumps beside that, and a notch where each ladder comes over
    const stand = R ? line.filter(([x, d]) => d !== 0 || wallTop(R, x) > 0.03) : line;
    const mesh = new THREE.InstancedMesh(log, mat, stand.length), col = new THREE.Color(), lengths = new Map();
    stand.forEach(([x, d], i) => {
      const z = front + side * d;
      let k = 0.85 + rnd() * 0.3;
      if (R && d === 0) { const w = wallTop(R, x); if (w < 1) k *= 0.2 + 0.8 * w * (0.6 + rnd() * 0.4); else if (R.lanes.some((l) => Math.abs(l.x - x) < 0.5)) k = 0.68; }
      Q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06));
      mesh.setMatrixAt(i, M.compose(P.set(x + (rnd() - 0.5) * 0.05, heightAt(x, z) - 0.3, z + (rnd() - 0.5) * 0.05), Q, S.set(1, k, 1)));
      const own = R && d === 0 ? merlonAt(R, x) : null; if (own) { let s = lengths.get(own); if (!s) { const at = []; lengths.set(own, s = { m: own, at, cut: () => { for (const j of at) { mesh.getMatrixAt(j, M); const e = M.elements, f = 0.6 + 0.16 * Math.sin(j * 12.9); e[4] *= f; e[5] *= f; e[6] *= f; mesh.setMatrixAt(j, M); } mesh.instanceMatrix.needsUpdate = true; } }); stumps.push(s); } s.at.push(i); }
      const v = 0.75 + rnd() * 0.4; mesh.setColorAt(i, col.setRGB(v, v * 0.97, v * 0.92));
    });
    S.set(1, 1, 1);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.userData.own = [log, mat];
    group.add(mesh);
  }

  group.tick = () => {};
  if (R) {
    const mats = materials();
    // --- the bank behind the wall, with the walkway along its top ---
    const xs = [];
    for (let x = -half + 1.5; x <= half - 1.49; x += 1.5) xs.push(x);
    for (const g of R.gaps) for (const k of [-1, 1]) xs.push(g.x + k * g.half, g.x + k * (g.half + R.Rx));
    xs.sort((a, b) => a - b);
    const dA = R.stone ? 1.05 : R.d0 + 0.03, ds = [dA, dA, R.d1, ...[1, 2, 3, 4, 5, 6].map((k) => R.d1 + R.B * k / 7), R.inside + 0.35], nd = ds.length;
    const turf = (x, d) => { const n = Math.sin(x * 0.41 + 1.3 * Math.sin(d * 0.7)) + Math.sin(x * 1.13 + d * 0.9 + 2) * 0.7 + Math.sin(x * 2.9 - d * 1.7) * 0.45; return Math.max(0, Math.min(1, 0.55 + n * 0.3)); }; // (how much of the grass has lived: it goes where men scramble up)
    const pos = [], uv = [], col = [], idx = [];
    xs.forEach((x, i) => ds.forEach((d, j) => {
      const z = front + side * d, up = j === 0 || j === nd - 1 ? 0 : rampartHeight(R, x, Math.min(d, R.inside - 0.01)), top = up < 0.06 ? up - 0.2 : up; // (level with the ground it goes under it)
      pos.push(x, heightAt(x, z) + top, z); uv.push(x / 3, (d + (j === 0 ? -top : 0)) / 3);
      const v = j === 0 ? 0.62 : j <= 2 ? 0.95 : 0.85; { const g = R.camp || j <= 2 ? 0.35 : turf(x, d), q = (SCANS.earth?.Nor ? [0.43 - 0.06 * g, 0.35 + 0.1 * g, 0.27 - 0.01 * g] : [0.9, 0.9, 0.9]).map((v) => (R.camp ? v * 1.5 : v)); const w = R.camp ? [0.54, 0.385, 0.28] : [1, 1, 1], u = R.camp ? 0.86 + 0.28 * ((Math.sin(x * 1.7 + j * 2.1) + Math.sin(x * 0.63 + j)) * 0.25 + 0.5) : 1; col.push(v * q[0] * w[0] * u, v * q[1] * w[1] * u, v * q[2] * w[2] * u); } // (a camp's was dug this evening)
      if (i && j) { const a = (i - 1) * nd + j - 1, b = a + 1, c = a + nd, e = c + 1; if (side > 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e); }
    }));
    const bank = new THREE.BufferGeometry();
    bank.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bank.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bank.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    bank.setIndex(idx); bank.computeVertexNormals();
    const bankMesh = new THREE.Mesh(bank, mats.earth);
    bankMesh.castShadow = true; bankMesh.receiveShadow = true;
    group.add(bankMesh);

    // --- ladders: carried up by two men, then raised against the wall (the rules say where each one is) ---
    const wood = mats.timber.clone(); wood.vertexColors = false; wood.color.setRGB(1.25, 1.12, 0.9);
    const L = Math.hypot(R.run, R.H) + 0.8, lean = Math.atan2(R.run, R.H), flat = -(Math.PI / 2 - 0.04);
    const rungs = [box(0.07, L, 0.07, -0.26, 0, 0), box(0.07, L, 0.07, 0.26, 0, 0)];
    for (let y = 0.35; y < L - 0.1; y += 0.32) rungs.push(box(0.56, 0.045, 0.045, 0, y, 0));
    const ladderGeo = mergeGeometries(rungs);
    const U = ladderGeo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * 0.2, U.getY(i) * 2);
    const ladders = R.lanes.filter((l) => !l.tower).map((l, i) => {
      const mesh = new THREE.Mesh(ladderGeo, wood), pivot = new THREE.Group(), z = front + side * (R.d0 - R.run);
      mesh.castShadow = true; if (!i) mesh.userData.own = [ladderGeo, wood];
      pivot.position.set(l.x, heightAt(l.x, z) + 0.03, z); pivot.rotation.y = side > 0 ? 0 : Math.PI; pivot.add(mesh); group.add(pivot);
      return { l, mesh, pivot };
    });

    // --- the gate: two leaves that stand shut until it is broken or thrown open ---
    const gap = R.gaps[0], gh = R.stone ? 4.3 : 3.3, gd = R.stone ? 0.4 : 0.05;
    const door = mats.timber.clone(), iron = mats.timber.clone(); door.color.setRGB(0.95, 0.88, 0.78); iron.map = iron.normalMap = iron.bumpMap = null; iron.color.setRGB(0.05, 0.036, 0.026); iron.metalness = 0; iron.roughness = 0.9; iron.vertexColors = false;
    // Where each plank gives, from the hinge to the middle, as the damage goes from none (0) to all it can take (1): the ones the ram strikes go first.
    const GIVES = [0.93, 0.8, 0.62, 0.44, 0.27, 0.12], SPLIT = R.stone ? 1.75 : 1.5;
    const quake = (p, j) => { const v = Math.sin(p * 37.7 + j * 91.3 + 4.1) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };
    /** One leaf, hinge at x = 0. `into`: which way along z the town lies. */
    const leafGeo = (k, harm, into) => {
      const wood = [], strap = [], n = GIVES.length, w = gate / n, e = new THREE.Euler(), Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
      for (let p = 0; p < n; p++) {
        const b = Math.max(0, Math.min(1, (harm - GIVES[p]) / 0.2)), cut = SPLIT + 0.35 * quake(p + k * 9, 1);
        for (const up of [0, 1]) {
          const h = up ? gh - cut : cut, g = new THREE.BoxGeometry(w - 0.012, h, 0.13, 3, 1, 1), P = g.attributes.position, V = g.attributes.uv, N = g.attributes.normal;
          for (let i = 0; i < P.count; i++) {
            const x = P.getX(i), y = P.getY(i), end = (up ? -y : y) > 0;
            if (N.getY(i) ** 2 < 0.5) V.setXY(i, 0.027 + ((p + (k > 0 ? 3 : 0)) % 8 + (x / w + 0.5) * 0.98) * 0.1112, (y + (up ? cut + h / 2 : h / 2)) / 1.7); else V.setXY(i, 0.05, 0.05);
            // where it breaks it breaks in long splinters, that fit together until it does
            if (end) P.setY(i, y + 0.3 * quake(p * 5 + Math.round((x / w) * 3), 7 + k) * (b > 0 ? 1 : 0));
          }
          const v = 0.86 + 0.14 * quake(p + k * 5, 3), col = new Float32Array(P.count * 3);
          for (let i = 0; i < P.count; i++) { const raw = b > 0 && ((up ? -P.getY(i) : P.getY(i)) > h / 2 - 0.35); for (let c = 0; c < 3; c++) col[i * 3 + c] = raw ? [1.9, 1.6, 1.15][c] : v; }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          // it hangs on by its far end, driven in and twisted
          const pin = up ? h / 2 : -h / 2, lean = b * (0.3 + 0.28 * quake(p, 11 + up)) * (up ? 1 : -1);
          g.translate(0, -pin, 0);
          e.set(-into * lean * -1, 0, b * 0.16 * quake(p, 5 + up)); q.setFromEuler(e);
          g.applyMatrix4(Mx.compose(new THREE.Vector3((p + 0.5) * w, up ? gh : 0, into * 0.04 * b), q, one));
          wood.push(g);
        }
      }
      // ledges across the back, and iron straps with their nails across the front
      const bow = Math.max(0, harm - 0.35) * 0.3;
      for (const y of [gh * 0.16, gh * 0.5, gh * 0.84]) {
        const r = new THREE.BoxGeometry(gate - 0.06, 0.24, 0.12, 6, 1, 1), P = r.attributes.position, V = r.attributes.uv, mid = y > gh * 0.3 && y < gh * 0.7 ? 1 : 0.35;
        for (let i = 0; i < P.count; i++) { V.setXY(i, 0.06 + P.getY(i) * 0.3, P.getX(i) / 1.7); const f = P.getX(i) / gate + 0.5; P.setZ(i, P.getZ(i) + into * bow * mid * f * f); }
        r.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(0.75), 3)); r.translate(gate / 2, y, into * 0.12); wood.push(r);
        if (y > gh * 0.3 && y < gh * 0.7) continue;
        const s = new THREE.BoxGeometry(gate * 0.86, 0.13, 0.025, 6, 1, 1), Q2 = s.attributes.position; for (let i = 0; i < Q2.count; i++) { const f = Q2.getX(i) / gate + 0.5; Q2.setZ(i, Q2.getZ(i) + into * bow * mid * f * f); }
        s.translate(gate * 0.43, y, -into * 0.075); strap.push(s);
        for (let p = 0; p < 5; p++) strap.push(new THREE.BoxGeometry(0.07, 0.07, 0.05).translate((p + 0.5) * w, y, -into * 0.095));
      }
      return [mergeGeometries(wood), mergeGeometries(strap)];
    };
    const leaves = (R.camp ? [] : [-1, 1]).map((k) => { // (a camp's gate has none)
      const z = front + side * gd, into = k < 0 ? side : -side, [g0, g1] = leafGeo(k, 0, into), mesh = new THREE.Mesh(g0, door), bands = new THREE.Mesh(g1, iron);
      for (const o of [mesh, bands]) { o.castShadow = true; o.receiveShadow = true; } if (k < 0) { mesh.userData.own = [g0, door]; bands.userData.own = [g1, iron]; }
      mesh.position.set(k * gate, heightAt(0, z) - 0.1, z); mesh.add(bands); group.add(mesh);
      return { k, mesh, bands, into };
    });
    let harmed = 0; // how much of the damage has been put into the picture, in eighths
    const splinter = () => {
      const now = gap.broken && gap.ram ? 8 : gap.hp === undefined ? 0 : Math.min(8, Math.floor(8.4 * (1 - gap.hp / gap.full)));
      if (now <= harmed) return; harmed = now;
      for (const l of leaves) { const [g0, g1] = leafGeo(l.k, now / 8, l.into); l.mesh.geometry.dispose(); l.bands.geometry.dispose(); l.mesh.geometry = g0; l.bands.geometry = g1; }
    };
    // --- the engines, where the rules have got them to; dressed by the tilt of the ground under them ---
    const engines = R.engines.map((E) => {
      const m = (E.kind === 'ram' ? makeRam : makeTower)(E, R, () => new Builder()), pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ'; pivot.rotation.y = side > 0 ? 0 : Math.PI; pivot.add(m.group); group.add(pivot);
      return { E, m, pivot, burn: null };
    });
    // fire: the timber blackens, the hides go, and what is left settles into itself
    const char = (e) => {
      const { E, m } = e;
      if (!e.burn) {
        e.burn = [];
        m.group.traverse((o) => { if (!o.isMesh) return; const hide = o.material === mats.hide, own = o.material.clone(); o.material = own; o.userData.own = [null, own]; e.burn.push({ o, hide }); });
      }
      const k = Math.min(1, E.burn / 9), v = 1 - 0.9 * k, s = Math.max(0, Math.min(1, (E.burn - 11) / 5)), f = s * s;
      for (const { o, hide } of e.burn) { o.material.color.setRGB(v, v * (1 - 0.08 * k), v * (1 - 0.12 * k)); if (hide && k >= 0.85) o.visible = false; }
      m.group.scale.y = 1 - (E.kind === 'ram' ? 0.5 : 0.38) * f; m.group.rotation.z = (E.x > 0 ? -1 : 1) * 0.09 * f;
    };
    // the way up the towers of the gate: a ladder at the back of each
    for (const T of R.towers) {
      const z = front + side * (T.back - 0.27), y0 = heightAt(T.x, z) + rampartHeight(R, T.x, T.back - 0.27), top = heightAt(T.x, front + side * T.d) + T.y + 0.95, n = Math.floor((top - y0) / 0.32), bits = [box(0.07, top - y0, 0.07, -0.26, 0, 0), box(0.07, top - y0, 0.07, 0.26, 0, 0)];
      for (let k = 1; k < n - 2; k++) bits.push(box(0.56, 0.045, 0.045, 0, k * 0.32, 0));
      const g = mergeGeometries(bits), mesh = new THREE.Mesh(g, wood); mesh.position.set(T.x, y0, z); mesh.castShadow = true; group.add(mesh);
    }
    const scorpions = R.scorpions.map((s) => { const m = makeScorpion(() => new Builder()); m.group.position.set(s.x, heightAt(s.x, front + side * s.d) + s.y, front + side * s.d); group.add(m.group); return { s, m }; });
    const settle = ({ E, m, pivot }) => {
      const z = front + side * E.d, a = heightAt(E.x, z - side * E.hl * 0.8), b = heightAt(E.x, z + side * E.hl * 0.8);
      pivot.position.set(E.x, (a + b) / 2 + 0.02, z); pivot.rotation.x = -Math.atan2(b - a, E.hl * 1.6) * (E.kind === 'ram' ? 1 : 0.5);
      m.tick(E);
    };
    // the stone-throwers, each turning to its mark, with a heap of stones beside it and screens in front
    const throwers = R.throwers.map((T) => { const m = makeOnager(() => new Builder()), pivot = new THREE.Group(), z = front + side * T.d; pivot.rotation.order = 'YXZ'; pivot.position.set(T.x, heightAt(T.x, z) + 0.01, z); pivot.add(m.group); group.add(pivot); return { E: T, m, pivot, burn: null, yaw: null }; });
    const chunk = (() => { const C = new Builder(); if (R.stone) { const g = new THREE.BoxGeometry(0.5, 0.42, 0.5, 2, 2, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = (a) => { const v = Math.sin(P.getX(i) * 71 + P.getY(i) * 37 + P.getZ(i) * 53 + a) * 4375.5; return (v - Math.floor(v) - 0.5) * 0.13; }; P.setXYZ(i, P.getX(i) + k(0), P.getY(i) + k(1), P.getZ(i) + k(2)); } const f = g.toNonIndexed(); f.computeVertexNormals(); C.add('stone', f, { grime: 0, tint: [1.12, 1.08, 1.0] }); } else C.add('timber', new THREE.CylinderGeometry(0.11, 0.15, 1.0, 6), { mapping: 'round', grime: 0 }); return C.build().children[0].geometry; })();
    const scars = R.camp ? null : makeScars({ R, side, front, heightAt, mats, chunk, stumps }); if (scars) group.add(scars.group);
    let fallen = gap.broken ? 1 : 0;
    let swing = gap.open ? 1 : 0, last = performance.now();
    group.tick = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      for (const { l, mesh, pivot } of ladders) {
        const e = l.k * l.k * (3 - 2 * l.k);
        pivot.visible = l.placed;
        if (!l.placed) continue;
        // in the hands it rides at the hip, beside the men; dropped, it lies on the grass
        pivot.position.set(l.fx, heightAt(l.fx, l.fz) + 0.05 + 0.92 * l.lift, l.fz); pivot.rotation.y = l.yaw;
        mesh.position.x = -0.62 * l.lift; mesh.rotation.x = flat + (lean - flat) * e; // (heaved off, it goes over backwards)
      }
      for (const e of engines) { settle(e); if (e.E.burning) char(e); }
      for (const { s, m } of scorpions) m.tick(s, side, dt);
      for (const e of throwers) { const T = e.E, to = T.yaw ?? (side > 0 ? 0 : Math.PI); if (e.yaw === null) e.yaw = to; e.yaw += Math.atan2(Math.sin(to - e.yaw), Math.cos(to - e.yaw)) * Math.min(1, dt * 10); e.pivot.rotation.y = e.yaw; e.m.tick(T.loosed === undefined ? { ...T, t: 0, loosed: 9 } : T); if (T.burning) char(e); }
      scars?.tick(dt); heap?.(dt);
      splinter();
      if (gap.broken && gap.ram) {
        // beaten in: the bar gives, and the leaves are torn off their pins and thrown down inside
        fallen = Math.min(1, fallen + dt / 0.75);
        const f = fallen * fallen;
        for (const { k, mesh } of leaves) { mesh.rotation.order = 'YXZ'; mesh.rotation.y = (k < 0 ? 0 : Math.PI) + 0.12 * k * f; mesh.rotation.x = (k < 0 ? 1 : -1) * side * (Math.PI / 2 - 0.06) * f; mesh.position.y = heightAt(0, front + side * gd) - 0.1 + 0.16 * f; }
        return;
      }
      // shaken by each stroke of the ram
      const ram = R.engines.find((e) => e.kind === 'ram' && e.at && !e.done), jar = ram && ram.t % 1 < 0.09 ? 0.035 * side : 0;
      for (const { mesh } of leaves) mesh.position.z = front + side * gd + jar;
      // worked by hand it goes as they push it, once the bar is out of the way; thrown open, all at once
      const work = gap.want !== undefined && gap.want !== gap.open ? gap.turn || 0 : 0, goal = gap.open ? 1 - work * 0.96 : Math.max(0, (work - 0.3) / 0.7) * 0.96;
      swing += Math.max(-dt / 1.3, Math.min(dt / 1.3, goal - swing));
      const e = swing * swing * (3 - 2 * swing) * 0.93; // (see goal)
      for (const { k, mesh } of leaves) mesh.rotation.y = k < 0 ? -side * (Math.PI / 2) * e : Math.PI + side * (Math.PI / 2) * e;
    };
    group.tick();
  }

  group.dispose = () => group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.own) o.userData.own[1].dispose(); } });
  group.houses = houses; group.heart = plan?.heart || null; group.folk = plan ? folkOf(plan, front, side, heightAt) : []; group.fires = fires.map(([x, d, up = 0]) => { const z = front + side * d; return { x, y: heightAt(x, z) + up, z, hot: up > 0 }; });
  group.blazes = (plan?.blazes || []).map(({ lot: l, at }) => { const z = front + side * l.d; return { x: l.x, y: heightAt(l.x, z), z, yaw: l.yaw, hw: l.r ? l.r * 0.7 : l.hw, hd: l.r ? l.r * 0.7 : l.hd, h: l.h, at }; });
  group.grove = (plan?.trees || []).map(({ x, d, kind }) => { const z = front + side * d; return { x, y: heightAt(x, z), z, tall: kind === 'tall' }; });
  return group;
}
