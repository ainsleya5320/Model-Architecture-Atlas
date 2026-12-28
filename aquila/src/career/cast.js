// The people of the career, in the round: heads of their own (tools/build-cast.mjs), clothes that hang in folds (tools/build-clothes.mjs), faces
// that blink, talk, smile and frown, and the ways people stand, walk and sit at home.
import { PHONE } from '../phone.js';
import { AGE, ALSO } from './ages.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bytes, load } from '../bytes.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';
import { ASSETS } from '../assets.js';
import { loadRig } from '../soldier/body.js';
import { buildSoldierGeometry } from '../soldier/types.js';
import { unpack } from './unpack.js';
import { narrow } from './frame.js';
import { STYLES, dressHair } from './tresses.js';
import { jewels, ribbon } from './jewels.js';
import { CUTS, lineAt, readHead, grows, beardAt, growHair, growBrows, hairMaterial } from './hair.js';
import { loadSoldierMaps, makeSoldierMaterial } from '../soldier/material.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pack = async (url) => { const b = await bytes(url); return unpack(b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b); };
let ready = null;
/** Everything the people are made of, fetched once. */
export const loadCast = () => (ready ??= (async () => {
  const [people, clothes, rig, civic, maps] = await Promise.all([pack(ASSETS.cast), pack(ASSETS.clothes), loadRig(), load(new GLTFLoader(), ASSETS.civic), loadSoldierMaps()]);
  for (const c of civic.animations) c.tracks = c.tracks.filter((t) => !/(index|middle|pinky|ring|thumb)_/.test(t.name));
  const textures = new Map(), tex = (key, colour = true) => {
    if (!textures.has(key)) textures.set(key, createImageBitmap(new Blob([people.get(people.meta.textures[key])], { type: 'image/webp' }), { premultiplyAlpha: 'none', imageOrientation: 'flipY', colorSpaceConversion: 'none' }).then((img) => (PHONE && img.width * img.height > 1.5e6 ? createImageBitmap(img, { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then((small) => { img.close(); return small; }, () => img) : img)).then((img) => { const t = new THREE.Texture(img); t.flipY = false; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }));
    return textures.get(key);
  };
  const hers = Object.fromEntries(civic.animations.map((c) => [c.name, new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => !/\.position$/.test(t.name) || /^(root|pelvis)\./.test(t.name)))])); // (a woman's arms hang from where her own shoulders are)
  return { people, clothes, rig, hers, clips: Object.fromEntries(civic.animations.map((c) => [c.name, c])), maps, tex, weave: weave(), pores: pores(), made: new Map() };
})());

/** The weave of the cloth, as a small bump that repeats every four centimetres. */
function weave() {
  const n = 64, h = (x, y) => { const a = Math.sin(x / n * Math.PI * 16), b = Math.sin(y / n * Math.PI * 16), over = ((Math.floor(x / 4) + Math.floor(y / 4)) & 1) === 0; return over ? Math.abs(a) : Math.abs(b); }, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1), l = Math.hypot(dx, dy, 2.4); d[o] = 128 - dx / l * 127; d[o + 1] = 128 - dy / l * 127; d[o + 2] = 128 + 2.4 / l * 127; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------- geometry ----------
/** A mesh whose points are shared but whose picture is cut: normals are worked out over the points, so that no seam shows. */
function skinGeometry(K, part, points, scale, { keep = null, bones = null, slim = false } = {}) {
  const p = K.people.meta.parts[part], corner = K.people.get(p.corner), uv = K.people.get(p.uv), all = K.people.get(p.tri), n = p.points, nor = new Float32Array(n * 3), g = new THREE.BufferGeometry(), P = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) P[i] = points[i] * scale;
  for (let t = 0; t < all.length; t += 3) { const a = corner[all[t]] * 3, b = corner[all[t + 1]] * 3, c = corner[all[t + 2]] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { nor[k] += x; nor[k + 1] += y; nor[k + 2] += z; } }
  const m = corner.length, pos = new Float32Array(m * 3), nn = new Float32Array(m * 3), uu = new Float32Array(m * 2);
  for (let i = 0; i < m; i++) { const k = corner[i] * 3, l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1; const sink = part === 'skin' && P[k + 1] > 1.34 && P[k + 1] < 1.5 && Math.abs(P[k]) < 0.26 ? (slim ? 0.004 + 0.019 * Math.min(1, Math.max(0, (Math.abs(P[k]) - 0.10) / 0.05)) : 0.013) * Math.min(1, Math.max(0, (Math.hypot(P[k], P[k + 2] + 0.02) - 0.075) / 0.05)) : 0; for (let q = 0; q < 3; q++) { pos[i * 3 + q] = P[k + q] - nor[k + q] / l * sink; nn[i * 3 + q] = nor[k + q] / l; } uu[i * 2] = uv[i * 2] / 65535; uu[i * 2 + 1] = uv[i * 2 + 1] / 65535; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uu, 2));
  if (p.bone !== undefined) {
    const b = K.people.get(p.bone), w = K.people.get(p.weight), si = new Uint16Array(m * 4), sw = new Float32Array(m * 4);
    for (let i = 0; i < m; i++) { const k = corner[i] * 4; let s = 0; for (let q = 0; q < 4; q++) s += w[k + q]; for (let q = 0; q < 4; q++) { si[i * 4 + q] = bones[b[k + q]]; sw[i * 4 + q] = w[k + q] / s; } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  }
  let tri = all; if (keep) { tri = []; for (let t = 0; t < all.length; t += 3) if (keep(corner[all[t]], P) && keep(corner[all[t + 1]], P) && keep(corner[all[t + 2]], P)) tri.push(all[t], all[t + 1], all[t + 2]); }
  g.setIndex(new THREE.BufferAttribute(tri instanceof Uint16Array ? tri : Uint16Array.from(tri), 1));
  // what the face can do
  const faces = K.people.meta.faces, move = K.people.meta.move, first = new Map(); corner.forEach((c, i) => { (first.get(c) || first.set(c, []).get(c)).push(i); });
  g.morphAttributes.position = MOODS.map((name) => { const a = new Float32Array(m * 3), e = faces[name][part]; if (e) { const id = K.people.get(e[0]), d = K.people.get(e[1]); id.forEach((v, i) => { for (const c of first.get(v) || []) for (let q = 0; q < 3; q++) a[c * 3 + q] = d[i * 3 + q] * move; }); } return new THREE.BufferAttribute(a, 3); });
  g.morphTargetsRelative = true; if (!Object.values(faces).some((f) => f[part])) g.morphAttributes = {};
  return g;
}
export const MOODS = ['blink', 'talk', 'smile', 'frown', 'grief', 'wonder'];

function clothGeometry(K, part, scale, boneIndex, girth = 0, headUp = 0) {
  const c = K.clothes, get = (k) => c.get(part[k]), P = get('pos'), n = P.length / 3, pos = new Float32Array(n * 3), uv = get('uv'), uu = new Float32Array(n * 2), ao = get('ao'), edge = get('edge'), extra = new Float32Array(n * 2), names = c.meta.bones, b = get('bone'), w = get('weight'), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) {
    let arm = 0, s = 0; for (let q = 0; q < 4; q++) { const nm = names[b[i * 4 + q]]; si[i * 4 + q] = boneIndex[nm]; s += w[i * 4 + q]; if (/arm|hand/.test(nm)) arm += w[i * 4 + q]; } for (let q = 0; q < 4; q++) sw[i * 4 + q] = w[i * 4 + q] / s;
    const x = P[i * 3] * scale, y = P[i * 3 + 1] * scale, z = P[i * 3 + 2] * scale, k = girth * (1 - arm / s) * Math.exp(-(((y - 1.1) / 0.3) ** 2)); // a stout man fills his clothes
    pos[i * 3] = x * (1 + k * 0.45); pos[i * 3 + 1] = y + headUp * Math.max(0, y - 1.6); pos[i * 3 + 2] = z * (1 + k * (z > 0 ? 1 : 0.35)); uu[i * 2] = uv[i * 2] / 320; uu[i * 2 + 1] = uv[i * 2 + 1] / 320; extra[i * 2] = ao[i] / 255; extra[i * 2 + 1] = edge[i];
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uu, 2)); g.setAttribute('aFold', new THREE.BufferAttribute(extra, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(get('tri'), 1)); g.computeVertexNormals(); return g;
}
/** A girdle round a gown or tunic: a band that lies on the cloth where it is drawn in. */
function band(cloth, y, high, rig, thick = 0.006) {
  const P = cloth.attributes.position, S = 48, R = new Float32Array(S), W = cloth.attributes.skinWeight, I = cloth.attributes.skinIndex, arms = new Set(rig.bones.map((b, i) => (/arm|hand/.test(b.name) ? i : -1)));
  for (let i = 0; i < P.count; i++) { if (Math.abs(P.getY(i) - y) > high || (arms.has(I.getX(i)) && W.getX(i) > 0.4)) continue; const a = Math.atan2(P.getX(i), P.getZ(i)), k = Math.floor((a / Math.PI / 2 + 1) * S) % S; R[k] = Math.max(R[k], Math.hypot(P.getX(i), P.getZ(i))); }
  for (let i = 0; i < S; i++) if (!R[i]) R[i] = R[(i + S - 1) % S] || 0.15; for (let t = 0; t < 2; t++) { const o = R.slice(); for (let i = 0; i < S; i++) R[i] = Math.max(o[i] * 0.98, (o[(i + S - 1) % S] + o[i] * 2 + o[(i + 1) % S]) / 4); }
  const pos = [], tri = [], prof = [[-0.5, 0], [-0.42, 1], [0.42, 1], [0.5, 0]]; for (let i = 0; i < S; i++) { const a = (i + 0.5) / S * Math.PI * 2, r = R[i]; for (const [h, o] of prof) pos.push(Math.sin(a) * (r + o * thick - 0.001), y + h * high * 2, Math.cos(a) * (r + o * thick - 0.001)); }
  for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = ((i + 1) % S) * 4 + k; tri.push(a, b, b + 1, a, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals(); const n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = rig.boneIndex[y > 1.12 ? 'spine_02' : 'spine_01']; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
/**
 * The front of a shoe, which has one toe and not five: slices across the foot, each drawn tight as a string would be, and closed at the end.
 * pts are the points of one foot. Returns { pos, tri, from }, where `from` says which point of the foot each of its own should move with.
 */
const TOE = 0.055;
function toecap(P, pts) {
  const M = 24, Q = 9, C = 5, pos = [], tri = [], from = [], tip = Math.max(...pts.map((i) => P[i * 3 + 2])), end = tip - 0.02, rings = [];
  for (let k = 0; k < Q; k++) {
    const z = TOE + (end - TOE) * k / (Q - 1), at = pts.filter((i) => Math.abs(P[i * 3 + 2] - z) < 0.013).map((i) => [P[i * 3], P[i * 3 + 1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(at), ...half(at.slice().reverse())];
    const xs = H.map((p) => p[0]), ys = H.map((p) => p[1]), c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], r = Array.from({ length: M }, (_, m) => { const a = m / M * Math.PI * 2, d = [Math.cos(a), Math.sin(a)]; let b = 0.2; H.forEach((p, j) => { const q = H[(j + 1) % H.length], n = [q[1] - p[1], p[0] - q[0]], e = n[0] * d[0] + n[1] * d[1]; if (e > 1e-9) b = Math.min(b, (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1])) / e); }); return Math.max(0.006, b); });
    rings.push({ z, c, r });
  }
  for (let it = 0; it < 3; it++) { const o = rings.map((g) => ({ ...g, c: g.c.slice(), r: g.r.slice() })); rings.forEach((g, k) => { const a = o[Math.max(0, k - 1)], b = o[k], e = o[Math.min(Q - 1, k + 1)]; for (const q of [0, 1]) g.c[q] = (a.c[q] + 2 * b.c[q] + e.c[q]) / 4; for (let m = 0; m < M; m++) g.r[m] = (a.r[m] + 2 * b.r[m] + e.r[m] + (b.r[(m + 1) % M] + b.r[(m + M - 1) % M])) / 6; }); }
  const last = rings[Q - 1]; for (let k = 1; k <= C; k++) { const t = k / C * Math.PI / 2; rings.push({ z: end + 0.028 * Math.sin(t), c: [last.c[0], last.c[1] - 0.004 * Math.sin(t)], r: last.r.map((r) => r * Math.max(0.02, Math.cos(t))) }); }
  rings.forEach((g, k) => { const fat = k === 0 ? 0.002 : k === Q + C - 1 ? -1 : 0.009; for (let m = 0; m < M; m++) { const a = m / M * Math.PI * 2, r = Math.max(0, g.r[m] + fat), x = g.c[0] + Math.cos(a) * r, y = Math.max(0.002, g.c[1] + Math.sin(a) * r); pos.push(x, y, g.z); let b = pts[0], d = 9; for (const i of pts) { const e = (P[i * 3] - x) ** 2 + (P[i * 3 + 1] - y) ** 2 + (P[i * 3 + 2] - g.z) ** 2; if (e < d) { d = e; b = i; } } from.push(b); if (k) { const p = (k - 1) * M + m, q = (k - 1) * M + (m + 1) % M; tri.push(p, q, q + M, p, q + M, p + M); } } });
  return { pos, tri, from };
}
/** Closed shoes: the foot itself, rounded off and swollen a little, with a toe-cap over the front of it. */
function shoes(skin, K, scale, points, bones, top) {
  const p = K.people.meta.parts.skin, corner = K.people.get(p.corner), tri = K.people.get(p.tri), n = p.points, P = Float32Array.from(points, (v) => v * scale), low = (i) => P[i * 3 + 1] < top, nb = Array.from({ length: n }, () => []), T = [];
  for (let t = 0; t < tri.length; t += 3) { const v = [0, 1, 2].map((k) => corner[tri[t + k]]); if (!v.every(low)) continue; T.push(...v); for (let k = 0; k < 3; k++) nb[v[k]].push(v[(k + 1) % 3], v[(k + 2) % 3]); }
  const raw = P.slice(), used = [...new Set(T)], caps = [-1, 1].map((e) => toecap(raw, used.filter((v) => raw[v * 3] * e > 0)));
  for (let it = 0; it < 90; it++) { const o = P.slice(); for (let i = 0; i < n; i++) if (nb[i].length > 6 && P[i * 3 + 2] > 0.04) for (let q = 0; q < 3; q++) { let s = 0; for (const j of nb[i]) s += o[j * 3 + q]; P[i * 3 + q] = o[i * 3 + q] * 0.4 + s / nb[i].length * 0.6; } }
  const map = new Map(), pos = [], idx = [], from = []; for (let t = 0; t < T.length; t += 3) if (![0, 1, 2].every((k) => raw[T[t + k] * 3 + 2] > TOE + 0.012)) for (const v of T.slice(t, t + 3)) { if (!map.has(v)) { map.set(v, from.length); from.push(v); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } idx.push(map.get(v)); }
  { const edge = new Map(); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3], key = Math.min(a, b) * 65536 + Math.max(a, b); edge.set(key, (edge.get(key) || 0) + 1); } for (const [key, c] of edge) if (c === 1) for (const v of [key >> 16, key & 65535]) if (pos[v * 3 + 1] > top - 0.07 && pos[v * 3 + 2] < TOE) pos[v * 3 + 1] = top; } // cut off level round the leg
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal, A = g.attributes.position; for (let i = 0; i < A.count; i++) { const f = A.getZ(i) > 0.08 ? 0.013 : 0.007; A.setXYZ(i, A.getX(i) + N.getX(i) * f, Math.max(0.002, A.getY(i) + N.getY(i) * f), A.getZ(i) + N.getZ(i) * f); }
  { const all = Array.from(A.array), ix = Array.from(g.index.array); for (const c of caps) { const o = all.length / 3; all.push(...c.pos); ix.push(...c.tri.map((i) => i + o)); from.push(...c.from); } g.setAttribute('position', new THREE.Float32BufferAttribute(all, 3)); g.setIndex(ix); g.deleteAttribute('normal'); }
  const b = K.people.get(p.bone), w = K.people.get(p.weight), si = new Uint16Array(from.length * 4), sw = new Float32Array(from.length * 4); from.forEach((v, i) => { let s = 0; for (let q = 0; q < 4; q++) s += w[v * 4 + q]; for (let q = 0; q < 4; q++) { si[i * 4 + q] = bones[b[v * 4 + q]]; sw[i * 4 + q] = w[v * 4 + q] / s; } });
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.computeVertexNormals(); return g;
}

// ---------- materials ----------
/** Woven cloth: shaded in its folds, with a border `stripe` {color, from, to} millimetres from its edge. */
export function clothMaterial(K, { color = '#d9d0bd', stripe = null, rough = 0.92, stars = 0, thin = 0, lining = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide, normalMap: K.weave, normalScale: new THREE.Vector2(0.35, 0.35) });
  const u = { uStripe: { value: new THREE.Color(stripe?.color || '#fff') }, uSpan: { value: new THREE.Vector2(stripe?.from ?? -9, stripe?.to ?? -9) }, uStars: { value: stars }, uThin: { value: thin } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFold; varying vec2 vFold; varying vec2 vCloth;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFold = aFold; vCloth = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFold; varying vec2 vCloth; uniform vec3 uStripe; uniform vec2 uSpan; uniform float uStars, uThin;\nfloat gold = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float s1 = smoothstep(uSpan.x - 1.5, uSpan.x + 0.5, vFold.y) * (1.0 - smoothstep(uSpan.y - 0.5, uSpan.y + 1.5, vFold.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, uStripe, s1);${lining < 1 ? `\n        if (gl_FrontFacing) diffuseColor.rgb *= ${lining.toFixed(2)};` : ''}
        float slub = sin(vCloth.y * 61.0 + sin(vCloth.x * 3.1) * 2.0) * sin(vCloth.y * 23.7 + 1.3) * 0.5 + sin(vCloth.x * 47.0 + 2.0) * sin(vCloth.x * 19.3) * 0.5;
        diffuseColor.rgb *= (1.0 + slub * 0.045) * mix(0.32, 1.04, vFold.x * vFold.x);
        if (uStars > 0.5) { vec2 c = fract(vCloth / 3.2 + vec2(0.0, 0.5 * mod(floor(vCloth.x / 3.2), 2.0))) - 0.5; float r = length(c), a = atan(c.y, c.x); gold = (1.0 - smoothstep(0.0, 0.03, r - 0.15 - 0.1 * pow(abs(cos(a * 4.0)), 3.0))) * (1.0 - s1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.5, 0.16), gold); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, gold);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, gold * 0.85);')
      // light comes a little way through thin cloth, and catches the nap at its edge
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse *= 1.0 + rim * 0.5; reflectedLight.directDiffuse *= 1.0 + rim * 0.25; }');
  };
  m.customProgramCacheKey = () => 'cloth' + lining; m.userData.u = u; return m;
}

/** Beaten bronze: bright where it is rubbed, dull in the hollows, with a chased border. */
function bronzeMaterial(color = '#c08a45') {
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: 0.3, side: THREE.DoubleSide, clearcoat: 0.25, clearcoatRoughness: 0.35 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aFold; varying vec2 vFold; varying vec3 vWhere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFold = aFold; vWhere = position * 100.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vFold; varying vec3 vWhere;
      float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float wear() { return n3(vWhere * 0.35) * 0.5 + n3(vWhere * 1.3) * 0.3 + n3(vWhere * 5.0) * 0.2; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float hollow = 1.0 - vFold.x, dull = wear(), rim = 1.0 - smoothstep(9.0, 11.0, vFold.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.13, 0.07), clamp(hollow * 0.9 + (dull - 0.55) * 0.5, 0.0, 0.7)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.62, 0.30), rim * 0.55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (wear() - 0.5) * 0.34 + (1.0 - vFold.x) * 0.35 - rim * 0.06, 0.16, 0.8);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 q = vWhere * 0.75, r = vWhere * 2.3; normal = normalize(normal + 0.085 * (vec3(n3(q), n3(q + 31.7), n3(q + 67.3)) - 0.5) + 0.03 * (vec3(n3(r), n3(r + 31.7), n3(r + 67.3)) - 0.5)); }');
  };
  m.customProgramCacheKey = () => 'bronze'; return m;
}
/** Leather straps: smooth on the face, darker and stitched at the edge. */
function leatherMaterial(color = '#b79a6c') { const m = clothMaterial({ weave: null }, { color, rough: 0.58, stripe: { color: '#8a6a3c', from: -9, to: 3.2 } }); m.normalMap = null; return m; }

// ---------- what they wear ----------
export const PURPLE = '#5b1c3c', WHITE = '#d2c8b4';
/** Named outfits: which suit of clothes, its colours, and what else. */
export const DRESS = {
  toga: { suit: 'toga', tunic: ['#dbd1bd', { color: PURPLE, from: 0, to: 20 }], wrap: [WHITE], shoe: '#4a2016' },
  praetexta: { suit: 'toga', tunic: ['#dbd1bd', { color: PURPLE, from: 0, to: 26 }], wrap: [WHITE, { color: PURPLE, from: -9, to: 58 }], shoe: '#5e1a12' },
  candida: { suit: 'toga', tunic: ['#f3efe6', { color: PURPLE, from: 0, to: 20 }], wrap: ['#f1ece2'], shoe: '#4a2016' },
  pulla: { suit: 'toga', tunic: ['#6d6558'], wrap: ['#4a443d'], shoe: '#2c211a' },
  picta: { suit: 'toga', tunic: ['#5e1a3a', { color: '#a87b2e', from: 0, to: 22 }], wrap: ['#5a1636', { color: '#a87b2e', from: -9, to: 44 }], stars: 1, shoe: '#6e1f14', wreath: '#c29a3a' },
  officer: { suit: 'officer', tunic: ['#7d2018', { color: '#b58a3c', from: 6, to: 12 }], wrap: ['#7a1510', { color: '#a8803c', from: 7, to: 15 }], metal: '#c08a45', leather: '#c3a87c', sash: '#4d1836', shoe: '#5a2c1a', boot: 0.27 },
  robe: { suit: 'robe', tunic: ['#e2d8c4', { color: PURPLE, from: 0, to: 24 }], sash: '#5b3d24', shoe: '#4a2016' },
  tunic: { suit: 'tunic', tunic: ['#b7a27c'], sash: '#4b3422', shoe: '#4e3826' },
  dark: { suit: 'tunic', tunic: ['#5a4a3a'], sash: '#2f2218', shoe: '#33261b' },
  greek: { suit: 'robe', tunic: ['#c9bfa9', { color: '#3d5a6e', from: 0, to: 9 }], sash: '#6b5236', shoe: '#5a4230' },
  stola: { suit: 'stola', tunic: ['#a33f2e'], sash: '#a8823f', shoe: '#7a4a30' },
  palla: { suit: 'palla', tunic: ['#d9c9a4'], wrap: ['#3f5f57', { color: '#b58a3c', from: 5, to: 22 }], shoe: '#7a4a30' },
  veil: { suit: 'veil', tunic: ['#7b6a78'], wrap: ['#4c4552', { color: '#8d7a56', from: 4, to: 14 }], sash: '#6b5a40', shoe: '#4a3626' },
};

/** How each woman wears her hair (tresses.js). */
const WORN = { claudia: 'waves', cornelia: 'crown', vibia: 'melon', aelia: 'tail', chelidon: 'high', mother: 'matron', girl: 'tail', woman1: 'waves', woman2: 'matron', woman3: 'plain' };
/** How each man's hair is cut, how grey he is, and how dark his chin. (Those not here are cut by the head of hair they were given.) */
const CUT = { hero0: ['caesar', 0, 0.55], hero1: ['swept', 0, 0.75], hero2: ['curls', 0, 0.6], hero3: ['close', 0, 0.7], corvinus: ['worn', 0.35, 0.5], crassipes: ['old', 0.6, 0.35], felix: ['swept', 0, 0.5], naso: ['curls', 0, 0.3], facundus: ['old', 0.7, 0.3], rufinus: ['worn', 0.75, 0.5], drusus: ['caesar', 0, 0.25], ferox: ['close', 0.2, 0.9], hermes: ['caesar', 0, 0.4], labeo: ['worn', 0.25, 0.8], varenus: ['curls', 0, 0.8], philon: ['old', 0.6, 0.2], bostar: ['curls', 0, 0.4], sabinus: ['curls', 0, 0.2], boy: ['caesar', 0, 0], old1: ['old', 0.9, 0.3], man1: ['worn', 0.15, 0.7], hero4: ['curls', 0, 0.3], hero5: ['caesar', 0, 0.35], hero6: ['swept', 0, 0.3], hero7: ['curls', 0, 0.35], man2: ['close', 0.1, 0.8], man3: ['close', 0, 0.75], man4: ['swept', 0, 0.12], man5: ['old', 0.7, 0.45], man6: ['close', 0, 0.45], old2: ['worn', 0.95, 0.35] };
const IRIS = { brown: ['#3a1f0e', '#6b3d1c'], grey: ['#3a4040', '#666b63'], green: ['#333a24', '#605f3c'], blue: ['#26384a', '#546a78'], ice: ['#485860', '#7c8a8c'] };
/** Pores: a patch of skin 14 mm across that repeats, as heights. */
function pores() {
  const n = 256, C = 30, d = new Uint8Array(n * n * 4), rnd = (i, j, k) => { const s = Math.sin(((i + C) % C) * 127.1 + ((j + C) % C) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n * C, v = y / n * C, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, big = 0; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const l = Math.hypot(i + q + rnd(i + q, j + w, 0) - u, j + w + rnd(i + q, j + w, 1) - v); if (l < a) { b = a; a = l; big = rnd(i + q, j + w, 2); } else if (l < b) b = l; }
    const pit = Math.exp(-((a / (0.16 + 0.16 * big)) ** 2)) * (0.35 + 0.65 * big), line = Math.exp(-(((b - a) / 0.10) ** 2)) * 0.32, o = (y * n + x) * 4; d[o] = 220 * (1 - Math.min(1, pit + line)) + 20; d[o + 1] = 255 * rnd(i, j, 5); d[o + 2] = 255 * pit; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/** How much the years have marked each of them (0 to 1.2), where that is not to be read from his age. */
const LINED = { ferox: 0.75, labeo: 0.7, hermes: 0.5, corvinus: 0.72, rufinus: 1.05, claudia: 0.10, mother: 0.7, crassipes: 0.6, facundus: 0.65, man3: 0.45, hero3: 0.18, hero1: 0.15 };
/**
 * Skin: its creases (tools/relief.mjs) and pores, light that goes a little way in and comes out red, the shade in its hollows, the places where
 * the blood is near, the wet edge of the lids, the roots of his hair, and the shadow on his chin.
 */
function skinMaterial(K, map, relief, { hair, chin, lined, marks, fair, drawn }) {
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.5, specularIntensity: 0.5 }), R = K.people.meta.relief, u = { uHair: { value: hair }, uChin: { value: chin }, uRelief: { value: relief }, uBox: { value: new THREE.Vector4(...R.box) }, uPores: { value: K.pores }, uTile: { value: new THREE.Vector2(R.mm[0] / 14, R.mm[1] / 14) }, uLined: { value: lined }, uFair: { value: fair }, uDrawn: { value: drawn ? 1 : 0 }, uEye: { value: marks.eyes }, uNose: { value: marks.nose }, uMouth: { value: marks.mouth } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGrow; attribute vec2 aShade; varying vec3 vGrow; varying vec2 vShade; varying vec3 vWhere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrow = aGrow; vShade = aShade;').replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvWhere = transformed * 100.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGrow; varying vec2 vShade; varying vec3 vWhere; uniform vec3 uHair, uEye[2], uNose, uMouth; uniform float uChin, uLined, uFair, uDrawn; uniform sampler2D uRelief, uPores; uniform vec4 uBox; uniform vec2 uTile;
      float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float raised(float t) { t = t * 2.0 - 1.004; return sign(t) * t * t * 1.2; }
      // how far the skin stands up, in millimetres: his folds and the marks of his years
      float folds(vec2 uv) { vec2 q = (uv - uBox.xy) / uBox.zw; if (q.x < 0.002 || q.x > 0.998 || q.y < 0.002 || q.y > 0.998) return 0.0; float throat = mix(1.0, smoothstep(uMouth.y - 6.5, uMouth.y - 4.5, vWhere.y), max(uFair, uDrawn)); return throat * raised(texture2D(uRelief, vec2(q.x, 0.5 + q.y * 0.5)).r) + uLined * raised(texture2D(uRelief, vec2(q.x, q.y * 0.5)).r); }
      float near(vec3 at, vec3 size) { vec3 d = (vWhere - at) / size; return exp(-dot(d, d)); }
      vec3 lean(vec3 n, vec3 p, vec2 dh, float face) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face; return normalize(abs(det) * n - sign(det) * (dh.x * r1 + dh.y * r2)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(textureLod(map, vec2(0.95, 0.9785), 4.0).rgb, diffuseColor.rgb, smoothstep(66.0, 72.0, vWhere.y)); // the legs are one plain colour: the picture was never drawn for them
        float far = length(fwidth(vWhere)), fine = 1.0 - smoothstep(0.03, 0.12, far), dots = n3(vWhere * 14.0), side = abs(vWhere.x - uNose.x);
        vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); if (abs(ux.x) + abs(ux.y) + abs(uy.x) + abs(uy.y) > 0.05) { ux = vec2(0.0); uy = vec2(0.0); }
        float fold = folds(vMapUv) * (1.0 - 0.6 * uDrawn), shut = vShade.x, tip = near(uNose, vec3(1.7, 1.5, 1.6)), cheek = near(vec3(sign(vWhere.x) * 4.3, mix(uNose.y, uMouth.y, 0.1), uNose.z - 4.2), vec3(2.3, 1.7, 3.0)), brow = near(vec3(0.0, uEye[0].y + 4.6, uNose.z - 3.0), vec3(4.5, 1.6, 4.0));
        vec2 md = vec2(side / 2.75, (vWhere.y - uMouth.y + 0.05) / 1.08); float lips = (1.0 - smoothstep(0.7, 1.1, dot(md, md))) * smoothstep(0.02, 0.09, (diffuseColor.r - diffuseColor.g) / max(diffuseColor.r, 0.01) - 0.44);
        vec3 asDrawn = diffuseColor.rgb; asDrawn = pow(asDrawn, vec3(0.80)) * vec3(1.02, 0.98, 0.93); // (hers is a photograph: it has its own blood in it, and a little of the shade of the room)
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.88);
        diffuseColor.g = min(diffuseColor.g, diffuseColor.r * 0.66); diffuseColor.b = min(diffuseColor.b, diffuseColor.g * mix(0.82, 0.92, lips)); // (the photographs were lit by a blue sky)
        diffuseColor.rgb *= 1.0 + (n3(vWhere * 0.8) - 0.5) * vec3(0.06, 0.14, 0.13) + (n3(vWhere * 6.0) - 0.5) * vec3(0.05, 0.10, 0.10) * (0.4 + 0.6 * fine);
        { float blotch = 0.7 + 0.6 * n3(vWhere * 1.9 + 11.0); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.80, 0.76), clamp((tip * 0.75 + cheek * 0.62) * blotch, 0.0, 1.0) * mix(1.0, 0.6, uFair)); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.03, 1.0, 0.92), brow * 0.6); } // where the blood is near, and where it is not
        { float spot = smoothstep(0.86, 0.95, n3(vWhere * 2.3 + 40.0)) * smoothstep(0.45, 1.0, uLined); diffuseColor.rgb *= 1.0 - spot * vec3(0.10, 0.17, 0.21); }
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1)) * mix(vec3(1.42, 0.68, 0.52), vec3(1.50, 0.56, 0.48), uFair), lips * 0.8); diffuseColor.rgb *= 1.0 - lips * 0.14;
        diffuseColor.rgb = mix(diffuseColor.rgb, asDrawn, uDrawn);
        diffuseColor.rgb *= exp(min(fold, 0.0) * vec3(0.55, 0.95, 1.05)) * (1.0 + 0.10 * max(fold, 0.0)); // a crease is darker, and redder, at the bottom
        float pore = texture2D(uPores, vMapUv * uTile).b * fine * (0.35 + 0.9 * tip + 0.6 * cheek) * (1.0 - lips); diffuseColor.rgb *= 1.0 - pore * vec3(0.10, 0.16, 0.17);
        // the edge of the lids: the ball of the eye is 1.54 cm through, and what lies close upon it is wet and red
        float rimmed = 0.0, lash = 0.0; for (int k = 0; k < 2; k++) { vec3 e = vWhere - uEye[k]; float r = length(e.xy * vec2(0.92, 1.0)); if (e.z > 0.2) { float d = length(e); rimmed = max(rimmed, (1.0 - smoothstep(1.02, 1.12, d)) * smoothstep(1.35, 1.2, r)); lash = max(lash, (1.0 - smoothstep(1.06, 1.17, d)) * smoothstep(-0.05, 0.14, e.y) * smoothstep(1.4, 1.2, r)); } }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.56, 0.50), rimmed * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.34, 0.25, 0.21), vec3(0.12, 0.09, 0.08), uFair), lash * 0.9);
        float stubble = vGrow.y * uChin * (1.0 - lips) * (0.50 + 0.55 * smoothstep(0.35, 0.7, dots) * fine + 0.2 * (1.0 - fine));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.56, 0.56, 0.57), stubble * 0.62);
        float roots = smoothstep(0.10, 0.95, vGrow.x + (dots - 0.5) * 0.75 * fine); diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.55, roots * 0.93); diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.8 + diffuseColor.rgb * 0.12, smoothstep(0.25, 0.95, vGrow.z + (dots - 0.5) * 0.5 * fine) * 0.62);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (n3(vWhere * 5.0) - 0.5) * 0.14 - 0.09 * tip - 0.05 * brow + 0.06 * cheek + 0.05 * uLined + pore * 0.2 - lips * 0.10 - rimmed * 0.28 + roots * 0.3 + stubble * 0.12 + max(-fold, 0.0) * 0.25, 0.2, 0.95);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 t = uTile, dh = vec2(folds(vMapUv + ux) * (1.0 - 0.6 * uDrawn) - fold, folds(vMapUv + uy) * (1.0 - 0.6 * uDrawn) - fold) * 0.001; float p0 = texture2D(uPores, vMapUv * t).r, deep = 0.000055 * (0.55 + 0.7 * tip + 0.45 * cheek) * (1.0 - 0.6 * lips) * (1.0 + 0.4 * uLined) * mix(1.0, 0.55, uFair); dh += vec2(texture2D(uPores, (vMapUv + ux) * t).r - p0, texture2D(uPores, (vMapUv + uy) * t).r - p0) * deep; normal = lean(normal, -vViewPosition, dh, faceDirection); vec3 r = vWhere * 2.6; normal = normalize(normal + 0.05 * (vec3(n3(r), n3(r + 31.7), n3(r + 67.3)) - 0.5)); }`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'float thin = clamp(vShade.y * 2.0 - 1.0, 0.0, 1.0); vec3 deep = mix(vec3(0.17, 0.085, 0.058), vec3(0.50, 0.16, 0.08), thin), soft = clamp((dot(geometryNormal, directLight.direction) + deep) / (1.0 + deep), 0.0, 1.0); soft *= soft * 0.25 + 0.75; reflectedLight.directDiffuse += soft * directLight.color * BRDF_Lambert( material.diffuseColor );'))
      // what is shut in gets less of the sky, and what it does get has come off more skin
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float o = clamp(vShade.x * 1.12, 0.0, 1.0); reflectedLight.indirectDiffuse *= pow(vec3(o), vec3(1.0, 1.35, 1.5)) * vec3(1.04, 0.96, 0.74); reflectedLight.directDiffuse *= pow(vec3(o), vec3(0.32, 0.5, 0.58)); float g = smoothstep(0.15, 0.9, o) * (1.0 - 0.5 * pore) * (1.0 - 0.6 * stubble); reflectedLight.indirectSpecular *= g * g * vec3(0.62, 0.56, 0.50); float bridge = near(uNose + vec3(0.0, 1.6, -0.9), vec3(2.0, 3.4, 2.4)) * smoothstep(0.75, 0.35, abs(dot(normal, normalize(vViewPosition)))); reflectedLight.directSpecular *= g * (1.0 - 0.92 * bridge); reflectedLight.indirectSpecular *= 1.0 - 0.8 * bridge; }'); // (the lamp behind his head does not shine through it on to his nose)
  };
  m.customProgramCacheKey = () => 'skin'; return m;
}
/**
 * An eye drawn on the ball itself: the iris with its fibres and dark rim, and a white that is never white, but lies in the shade of the lids and reddens
 * towards the corners. The shade stays where the lids are when the ball turns (uTurn), and there is always a window somewhere to shine in it.
 */
function eyeMaterial(kind) {
  const [deep, pale] = IRIS[kind] || IRIS.brown, m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.18, specularIntensity: 0.25 }), u = { uDeep: { value: new THREE.Color(deep) }, uPale: { value: new THREE.Color(pale) }, uTurn: { value: new THREE.Matrix3() }, uLid: { value: 0 } };
  m.userData.turn = u.uTurn.value; m.userData.lid = u.uLid;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall, vSet; uniform mat3 uTurn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position; vSet = uTurn * position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall, vSet; uniform vec3 uDeep, uPale; uniform float uLid; float shine;').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 b = normalize(vBall), f = normalize(vSet); float a = acos(clamp(b.z, -1.0, 1.0)), w = atan(b.y, b.x), px = min(fwidth(a), 0.10) + 0.012;
      float fibre = 0.5 + 0.28 * sin(w * 23.0 + sin(w * 7.0) * 2.0 + a * 6.0) + 0.22 * sin(w * 41.0 + sin(w * 11.0) * 3.0);
      vec3 iris = mix(uPale, uDeep, clamp(smoothstep(0.22, 0.48, a) * 0.7 + fibre * 0.45 - 0.2 + 0.3 * (1.0 - smoothstep(0.19, 0.29, a)), 0.0, 1.0)); iris *= mix(1.0, 0.30, smoothstep(0.40, 0.52, a)); iris *= 1.05 - 0.40 * smoothstep(-0.25, 0.40, f.y);
      float corner = smoothstep(0.30, 0.78, abs(f.x)); vec3 white = mix(vec3(0.62, 0.53, 0.46), vec3(0.34, 0.19, 0.15), corner); white *= 1.0 - 0.25 * smoothstep(0.44, 0.60, 1.10 - a) * smoothstep(0.62, 0.5, a);
      diffuseColor.rgb = mix(iris, white, smoothstep(0.485 - px, 0.525 + px, a)); diffuseColor.rgb = mix(vec3(0.004), diffuseColor.rgb, smoothstep(0.185 - px, 0.20 + px, a));
      float roof = smoothstep(-0.04, 0.30, f.y + uLid * 0.3); float shade = mix(1.0, 0.42, roof) * mix(1.0, 0.70, smoothstep(0.16, 0.42, -f.y)) * mix(1.0, 0.62, corner); diffuseColor.rgb *= shade; shine = shade * smoothstep(0.62, 0.45, a);`)
      .replace('#include <opaque_fragment>', `{ vec3 r = reflect(-normalize(vViewPosition), normalize(vNormal)); float c = smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.34, 0.40, 0.85)))); outgoingLight = outgoingLight * (1.0 - 0.6 * c * shine) + vec3(0.62, 0.58, 0.50) * c * (0.25 + 0.75 * shine) * 0.8; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'eye2'; return m;
}
let count = 0;
/** How far the years have turned his hair (0 to 1), and how fast it leaves him: that runs in families. */
const turned = (grey, years, her) => Math.min(0.88, grey + [0, 0.16, 0.42, 0.7][years] * (her ? 0.75 : 1)), thins = (id) => [0.0012, 0.0045, 0.002, 0.0055, 0.0008, 0.0035, 0.0025, 0.005][(id.charCodeAt(id.length - 1) + id.length) % 8];
/** Makes one of the cast. id: his name in cast.bin; dress: one of DRESS, or { armour: a soldier's type, def } for a man in harness. */
export async function makePerson(id, dress = 'toga', opts = {}) {
  const other = ALSO[id]; if (other) { opts = { ...other.opts, ...opts }; } const years = opts.years ?? AGE.of(id); if (other) id = other.id;
  const K = await loadCast(), who = K.people.meta.people[id] || K.people.meta.people.man1, D = typeof dress === 'string' ? DRESS[dress] : { ...(DRESS[dress.base] || {}), ...dress }, rig = K.rig, scale = K.people.meta.scale, bones = K.people.meta.bones.map((b) => rig.boneIndex[b]);
  const root = new THREE.Group(), body = SkeletonUtils.clone(rig.scene); let skeleton, old = []; body.traverse((o) => { if (o.isSkinnedMesh) { skeleton = o.skeleton; old.push(o); } }); const holder = old[0].parent; old.forEach((o) => o.parent.remove(o)); if (who.sex === 'f') { body.updateMatrixWorld(true); narrow((n) => skeleton.bones[rig.boneIndex[n]], THREE); skeleton = new THREE.Skeleton(skeleton.bones); } root.add(body);
  const bone = (n) => skeleton.bones[rig.boneIndex[n]], points = K.people.get(who.at.skin), meshes = [], morphs = [];
  const add = (g, m, sk = skeleton) => { const o = new THREE.SkinnedMesh(g, m); o.bind(sk, new THREE.Matrix4()); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; holder.add(o); meshes.push(o); return o; };

  // skin: what the clothes leave bare
  const long = D.suit && !/^(tunic|robe)$/.test(D.suit), top = D.armour ? 9 : 0, mainOf = K.people.get(K.people.meta.parts.skin.bone), nameOf = K.people.meta.bones;
  const keep = D.suit === 'officer' ? (v, P) => (P[v * 3 + 1] < 0.8 && P[v * 3 + 1] > 0.13) || /^(Head|neck|lowerarm|hand|upperarm)/.test(nameOf[mainOf[v * 4]]) || (P[v * 3 + 1] > 1.36 && Math.abs(P[v * 3]) < 0.13) : D.armour ? (v, P) => /^(Head|neck_01)$/.test(nameOf[mainOf[v * 4]]) || (P[v * 3 + 1] > 1.41 && Math.abs(P[v * 3]) < 0.13) : (v, P) => !(P[v * 3 + 1] < 0.07 && D.shoe) && !(long && P[v * 3 + 1] < 0.3 && P[v * 3 + 1] > 0.2) && (P[v * 3 + 1] < 1.0 || /^(Head|neck|lowerarm|hand|upperarm)/.test(nameOf[mainOf[v * 4]]) || (P[v * 3 + 1] > 1.37 && Math.abs(P[v * 3]) < 0.2)); void top;
const tint = new THREE.Color(opts.hair || who.tint), [cutName, grey0, chin] = CUT[id] || [who.hair === 'long' ? 'mane' : who.sex === 'f' ? 'back' : { curls: 'curls', crop: 'close' }[who.hair] || 'caesar', who.hair === 'crop' ? 0.2 : 0, who.sex === 'f' ? 0 : 0.5], grey = turned(grey0, years, who.sex === 'f'), style = years && who.sex !== 'f' && CUTS[cutName].recede !== undefined ? { ...CUTS[cutName], recede: CUTS[cutName].recede + thins(id) * years, thin: CUTS[cutName].thin * (1 - thins(id) * 22 * years) } : CUTS[cutName], skull = readHead(Float32Array.from(points, (v) => v * scale), Float32Array.from(K.people.get(who.at.eyes), (v) => v * scale)), covered = D.armour && (D.def?.helmet ?? true) && !D.bareheaded, bald = opts.bald || covered;
  const reliefMap = await K.tex('relief', false), eyeAt = eyesOf(K.people.get(who.at.eyes), scale * 100);
  const skinMat = skinMaterial(K, await K.tex('skin_' + who.skin), reliefMap, { hair: tint.clone().lerp(new THREE.Color('#8d877d'), grey * 0.7).multiplyScalar(style.rim ? 0.6 : 1), chin: opts.shaven === false ? 0 : chin, lined: Math.min(1.2, (opts.lined ?? LINED[id] ?? Math.max(0.04, ((who.old || 0) - 0.05) * 1.1) * (who.sex === 'f' ? 0.75 : 1)) + [0, 0.22, 0.5, 0.78][years] * (who.sex === 'f' ? 0.8 : 1)), drawn: who.drawn, fair: who.sex === 'f' ? 1 : /^(boy|girl)$/.test(id) ? 0.7 : 0, marks: { eyes: eyeAt, nose: noseOf(points, scale * 100, eyeAt), mouth: V(0, 0, 0).fromArray(points, K.people.meta.parts.skin.mouth * 3).multiplyScalar(scale * 100) } });
  const skin = add(skinGeometry(K, 'skin', points, scale, { keep, bones, slim: who.sex === 'f' }), skinMat); morphs.push(skin);
  { const A = skin.geometry.attributes.position, G = new Float32Array(A.count * 3); for (let i = 0; i < A.count; i++) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i); if (y < skull.eye[1] - 0.16) continue; G[i * 3] = opts.bald || who.drawn ? 0 : grows(skull, style, x, y, z) * (style.thin < 0.6 ? 1 - 0.55 * Math.min(1, Math.max(0, (y - skull.eye[1] - 0.085) / 0.02)) : 1) ; G[i * 3 + 1] = who.sex === 'f' ? 0 : beardAt(skull, x, y, z); } skin.geometry.setAttribute('aGrow', new THREE.BufferAttribute(G, 3)); const S = K.people.get(who.at.shade), C = K.people.get(K.people.meta.parts.skin.corner), Q = new Uint8Array(C.length * 2); C.forEach((c, i) => { Q[i * 2] = (who.sex === 'f' || who.drawn) && points[c * 3 + 1] * scale < skull.eye[1] - 0.115 ? 255 - (255 - S[c * 2]) * 0.2 : S[c * 2]; Q[i * 2 + 1] = S[c * 2 + 1]; }); skin.geometry.setAttribute('aShade', new THREE.BufferAttribute(Q, 2, true)); }

  // what sits on the head turns with it
  const head = new THREE.Group(), H = bone('Head'), inv = rig.boneMat.Head.clone().invert(); head.applyMatrix4(inv); H.add(head);
  const cut = async (key, extra = {}) => new THREE.MeshStandardMaterial({ map: await K.tex(key), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62, ...extra });
  const wear = (part, m) => { const o = new THREE.Mesh(skinGeometry(K, part, K.people.get(who.at[part === who.hair ? 'hair' : /^brow/.test(part) ? 'brow' : part]), scale), m); o.castShadow = part === who.hair; o.receiveShadow = true; head.add(o); if (o.geometry.morphAttributes.position) morphs.push(o); return o; };
  const eyes = wear('eyes', eyeMaterial(who.eyes)), balls = splitEyes(eyes, head, who.eyes), lash = wear('lash', await cut('lash', { color: 0x1a120c, alphaTest: 0.3 })); { // only the upper lashes are ever seen
    const g = lash.geometry, P = g.attributes.position, T = g.index.array, up = []; for (let i = 0; i < T.length; i += 3) if (P.getY(T[i]) + P.getY(T[i + 1]) + P.getY(T[i + 2]) > skull.eye[1] * 3 + 0.004) up.push(T[i], T[i + 1], T[i + 2]); g.setIndex(up); lash.visible = who.sex === 'f'; }
  // hair that goes under a veil lies flat beneath it
  const tuck = (o) => { const P = (o.geometry = o.geometry.clone()).attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i) - skull.c[2], y = P.getY(i) - skull.c[1]; if (z < -0.085) P.setZ(i, skull.c[2] - 0.05); else if (z < 0.045) { const t = Math.min(1, (0.045 - z) / 0.05); P.setXYZ(i, P.getX(i) * (1 - 0.14 * t), skull.c[1] + y * (1 - (y > 0 ? 0.26 : 0) * t), skull.c[2] + z * (1 - 0.14 * t)); } } };
  const dye = tint.clone().multiplyScalar(1.05), locks = hairMaterial(dye, opts.few ? 0 : style.rim ? 3 : 6), put = (g, m, shadow) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; head.add(o); if (g.morphAttributes.position) morphs.push(o); return o; }, few = opts.few ? 0.08 : 1;
  { const card = skinGeometry(K, who.brows, K.people.get(who.at.brow), scale); const b = put(growBrows(card, 3 + id.length, { heavy: (who.sex === 'f' ? 0.7 : who.drawn ? 0.75 : 1.6) * (opts.few ? 0.4 : 1), grey: grey * 0.6 }), hairMaterial(tint.clone().lerp(new THREE.Color('#7a5a44'), 0.22), 0), false); b.userData.brow = true;
    const B = b.geometry.attributes.position, A = skin.geometry.attributes.position, G = skin.geometry.attributes.aGrow; for (let i = 0; i < A.count; i++) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i); if (y < skull.eye[1] || y > skull.eye[1] + 0.045 || z < skull.eye[2] - 0.03) continue; let n = 0; for (let k = 0; k < B.count; k += 32) n += Math.exp(-((B.getX(k) - x) ** 2 + (B.getY(k) - y) ** 2) / 0.0036 ** 2); G.setZ(i, Math.min(1, n / (B.count / 32) * 14)); } } // the skin is dark between the hairs of a brow
  if (!bald && who.sex === 'f') {
    const worn = STYLES[opts.style || WORN[id] || 'waves'], veiled = D.suit === 'veil', key = 'tress' + id + (opts.style || '') + few + veiled + years, own = who.line, line = (deg) => { const std = lineAt(deg) * (skull.top - skull.eye[1]) / 0.117; if (!own) return std; const k = Math.min(own.length - 1.001, Math.max(0, deg / 10)), i = Math.floor(k); return THREE.MathUtils.lerp(own[i] + (own[i + 1] - own[i]) * (k - i), std, THREE.MathUtils.smoothstep(deg, 62, 78)); };
    const g = K.made.get(key) || dressHair(skull, worn, line, { seed: 3 + id.length * 7 + id.charCodeAt(id.length - 1), dense: few, veiled, grey }); K.made.set(key, g); locks.color.multiplyScalar(0.8); put(g, locks, true).userData.hair = true; if (g.userData.ribbon) head.add(ribbon(g.userData));
    const J = opts.few || opts.bare ? null : jewels(id, Float32Array.from(points, (v) => v * scale), skull.eye); if (J) { if (!veiled) head.add(J.head); const chest = bone('spine_03'), hung = new THREE.Group(); hung.applyMatrix4(rig.boneMat.spine_03.clone().invert()); hung.add(J.neck); chest.add(hung); }
  } else if (!bald) {
    if (style.rim) { const m = await cut('hair_' + who.hair, { color: tint, roughness: 0.6, alphaTest: 0.3 }); m.color.multiplyScalar(2.1); const o = wear(who.hair, m); o.userData.hair = true; if (D.suit === 'veil') tuck(o); } // the greys were spread about the middle, so the dye must be strong
    const key = 'hair' + id + cutName + few + years, g = K.made.get(key) || growHair(skin.geometry, skull, style, { seed: 3 + id.length * 7 + id.charCodeAt(id.length - 1), dense: few, grey }); K.made.set(key, g); if (style.rim) locks.color.multiplyScalar(0.72); { const o = put(g, locks, true); o.userData.hair = true; if (D.suit === 'veil') tuck(o); }
  }
  if (who.beard && !opts.shaven) { const key = 'beard' + id + few, g = K.made.get(key) || growHair(skin.geometry, skull, CUTS.beard, { seed: 5, dense: few, grey: 0.7 }); K.made.set(key, g); put(g, hairMaterial(new THREE.Color(who.beard).multiplyScalar(0.7), opts.few ? 0 : 5), true).userData.hair = true; }
  if (D.wreath) head.add(wreath(D.wreath, points, K, scale));

  // clothes, hung on a second set of bones that remembers how he stood while he was dressed
  let hold = null, aside = null; const paint = [];
  if (D.suit) {
    const suit = K.clothes.meta.suits[D.suit], inverses = skeleton.bones.map((b) => (suit.bind[b.name] ? new THREE.Matrix4().fromArray(suit.bind[b.name]).invert() : new THREE.Matrix4())), sk = new THREE.Skeleton(skeleton.bones, inverses), girth = opts.girth ?? (id === 'crassipes' ? 0.42 : id === 'facundus' ? 0.2 : id === 'man1' ? 0.15 : 0);
    let belly = null;
    for (const [name, part] of Object.entries(suit.parts)) {
      const key = D.suit + name + girth, made = K.made.get(key), g = made || clothGeometry(K, part, K.clothes.meta.scale, rig.boneIndex, girth); K.made.set(key, g); const inner = !!D.wrap && D.suit !== 'officer' && /^(tunic|skirt)$/.test(name); if (!made && D.suit === 'veil' && inner) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), y = P.getY(i); if (z < 0.05 && y > 0.7) P.setXYZ(i, P.getX(i) * 0.97, y, z + 0.045 * Math.min(1, Math.max(0, -z - 0.03) / 0.05)); } }
      if (!made && name === 'veil') { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = Math.max(0, Math.min(1, (y - 1.46) / 0.08)), e = k * k * (3 - 2 * k); if (k) P.setXYZ(i, P.getX(i) * (1 + 0.11 * e), y + 0.014 * Math.max(0, Math.min(1, (y - 1.55) / 0.08)), P.getZ(i) - 0.011 * e); } }
      if (!made && D.suit === 'toga' && name === 'tunic') { const F = g.attributes.aFold, P = g.attributes.position; for (let i = 0; i < F.count; i++) if (P.getX(i) > 0.02) F.setY(i, 999); } // (the stripe under the toga stays under it, however he moves)
      if (name === 'tunic') belly = g;
      const own = /^(tunic|skirt|sleeves)$/.test(name) && (/^(officer|palla|stola|veil|tunic|robe)$/.test(D.suit) || name === 'tunic') ? D.tunic : name === 'sash' ? [D.sash] : D.wrap || D.tunic, m = name === 'cuirass' ? bronzeMaterial(D.metal) : name === 'pins' ? bronzeMaterial('#d9ab55') : /^(kilt|pauldron)$/.test(name) ? leatherMaterial(D.leather) : clothMaterial(K, { color: own[0], stripe: own[1], lining: name === 'veil' ? 0.22 : 1, stars: name === 'tunic' ? 0 : D.stars || 0, rough: D.rough }); paint.push(m); add(g, m, sk).userData.inner = inner;
    }
    if (D.belt) { const key = D.suit + 'belt' + girth, high = who.sex === 'f' ? 0.014 : 0.016, g = K.made.get(key) || band(belly, who.sex === 'f' ? 1.2 : D.suit === 'robe' ? 1.05 : 1.03, high, rig); K.made.set(key, g); add(g, new THREE.MeshStandardMaterial({ color: D.belt, roughness: 0.55, metalness: who.sex === 'f' ? 0.4 : 0 }), sk); }
    if (suit.pose === 'carry') { const M = (n) => new THREE.Matrix4().fromArray(suit.bind[n]); hold = [['upperarm_l', 'clavicle_l'], ['lowerarm_l', 'upperarm_l'], ['hand_l', 'lowerarm_l']].map(([b, p]) => [bone(b), new THREE.Quaternion().setFromRotationMatrix(M(p).invert().multiply(M(b)))]); aside = bone('upperarm_r'); }
  }
  if (D.shoe) add(shoes(skin.geometry, K, scale, points, bones, D.boot || (long || who.sex === 'f' ? 0.13 : 0.135)), new THREE.MeshStandardMaterial({ color: D.shoe, roughness: 0.62 }));
  if (D.armour) { // a soldier's harness from the battlefield, with this man's own head in it
    const g = buildSoldierGeometry(rig, D.armour, { def: { ...D.def, ...(D.bareheaded ? { helmet: null } : {}) }, headless: true }), m = makeSoldierMaterial(K.maps, { tints: D.tints }); const o = add(g, m); o.userData.soldier = true;
  }
  const size = opts.size ?? (id === 'boy' ? 0.68 : id === 'girl' ? 0.66 : who.sex === 'f' ? 0.93 : 1); root.scale.setScalar(size); const small = id === 'boy' || id === 'girl' ? { head: bone('Head'), at: bone('Head').position.clone().multiplyScalar(0.62) } : null; if (small) { root.scale.multiply(V(0.86, 1, 0.9)); small.head.scale.set(1.24 / 0.86, 1.24, 1.24 / 0.9); } // (a child: narrow, with a big head on a short neck)

  // ---------- life ----------
  const mixer = new THREE.AnimationMixer(body), seed = (count++ * 0.6180339) % 1; let now = null, blink = 1 + seed * 4, talk = 0, t = seed * 60, gaze = null; const dart = { left: 0, x: 0, y: 0 }, inQ = new THREE.Quaternion(), eyeP = V(0, 0, 0), aimed = V(0, 0, 0), mood = {}, want = {}, turn = { y: 0, x: 0 }, qa = new THREE.Quaternion(), qp = new THREE.Quaternion(), qe = new THREE.Quaternion(), rootQ = new THREE.Quaternion(), e = new THREE.Euler(), legs = ['thigh_l', 'thigh_r'].map(bone);
  const person = {
    id, root, head, mixer, skeleton, meshes, paint, sex: who.sex, size, bone,
    /** Moves him into one of the motions in civic.glb. */
    play(name, { fade = 0.35, speed = 1, once = false, at = null } = {}) { const c = (who.sex === 'f' ? K.hers : K.clips)[name]; if (!c) return person; const a = mixer.clipAction(c); if (now === a) { a.timeScale = speed; return person; } a.reset(); a.timeScale = speed; a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.time = at ?? (once ? 0 : seed * c.duration); a.fadeIn(now ? fade : 0).play(); now?.fadeOut(fade); now = a; person.clip = name; person.close = /^(Idle|Spell|Yes)/.test(name) ? 0.075 : 0; person.elbow = /^(Idle_Loop|Walk)/.test(name) ? 0.17 : 0.05; return person; },
    face(m) { for (const k of MOODS) want[k] = m?.[k] || 0; return person; },
    say(seconds) { talk = seconds; return person; },
    /** Looks at a point in the world, or straight ahead. */
    look(p) { gaze = p; return person; },
    settle() { for (const k of MOODS) mood[k] = want[k] || 0; person.update(0.0001); person.update(0.4, true); return person; },
    update(dt, snap = false) {
      t += dt; mixer.update(dt); if (small) small.head.position.copy(small.at); if (hold && !person.free) for (const [b, q] of hold) b.quaternion.slerp(q, 0.94);
      if (person.close) legs.forEach((b, i) => { b.parent.getWorldQuaternion(qp); root.getWorldQuaternion(rootQ); qe.setFromAxisAngle(V(0, 0, 1).applyQuaternion(rootQ), (i ? 1 : -1) * person.close); const q = qe.multiply(b.getWorldQuaternion(qa)); b.quaternion.copy(qp.invert().multiply(q)); }); // the motions stand like fighting men: feet nearer together
      if (aside && !person.free && person.elbow) { aside.parent.getWorldQuaternion(qp); root.getWorldQuaternion(rootQ); qe.setFromAxisAngle(V(0, 0, 1).applyQuaternion(rootQ), -person.elbow); const q = qe.multiply(aside.getWorldQuaternion(qa)); aside.quaternion.copy(qp.invert().multiply(q)); aside.updateMatrixWorld(true); } // the hand that hangs is kept clear of the folds
      const k = snap ? 1 : 1 - Math.exp(-dt * 5); let wy = Math.sin(t * 0.31 + seed * 9) * 0.05, wx = Math.sin(t * 0.23 + seed * 5) * 0.025;
      if (gaze) { root.updateWorldMatrix(true, false); const h = V(0, 1.68, 0).applyMatrix4(root.matrixWorld), d = gaze.clone().sub(h), inv = root.getWorldQuaternion(qa).invert(); d.applyQuaternion(inv); wy = Math.atan2(d.x, d.z); wx = -Math.atan2(d.y, Math.hypot(d.x, d.z)); if (Math.abs(wy) > 2) wy = 0; }
      turn.y += (wy - turn.y) * k; turn.x += (wx - turn.x) * k; const hy = THREE.MathUtils.clamp(turn.y * 0.75, -0.95, 0.95), hx = THREE.MathUtils.clamp(turn.x * 0.7, -0.4, 0.45); body.updateWorldMatrix(true, false);
      root.getWorldQuaternion(rootQ); // his head is held level, whatever his back is doing, and turned to what he looks at
      for (const [n, s, own] of [['neck_01', 0.45, 0.6], ['Head', 1, 0.86]]) { const b = bone(n); b.parent.getWorldQuaternion(qp); qa.copy(rootQ).multiply(qe.setFromEuler(e.set(hx * s + (n === 'Head' ? -0.02 : 0.06), hy * s, 0, 'YXZ'))).multiply(rig.boneQuat[n]); qa.premultiply(qp.invert()); b.quaternion.slerp(qa, own); b.updateWorldMatrix(false, false); }
      // his eyes meet on what he looks at, whatever his head is doing; they rest on it, flick a little way off, and come back
      if ((dart.left -= dt) < 0) { const n = Math.sin(t * 91.7 + seed * 50), off = Math.sin(t * 37.3 + seed * 20) > 0.35; dart.left = off ? 0.35 + 0.4 * Math.abs(n) : 1.1 + 2.2 * Math.abs(n); dart.x = off ? n * (gaze ? 0.05 : 0.14) : 0; dart.y = off ? Math.cos(t * 53.1) * (gaze ? 0.025 : 0.05) : 0; }
      head.updateWorldMatrix(true, false); head.getWorldQuaternion(qp); inQ.copy(qp).invert(); if (gaze) aimed.copy(gaze); else aimed.set(Math.sin(turn.y) * 3, 1.6 - Math.sin(turn.x) * 3, 3).applyMatrix4(root.matrixWorld);
      for (const b of balls) { b.getWorldPosition(eyeP); eyeP.subVectors(aimed, eyeP).applyQuaternion(inQ); const y = Math.atan2(eyeP.x, eyeP.z), x = -Math.atan2(eyeP.y, Math.hypot(eyeP.x, eyeP.z)), ahead = Math.abs(y) < 1.3; b.rotation.set(THREE.MathUtils.clamp((ahead ? x : 0) + dart.y, -0.2, 0.26), THREE.MathUtils.clamp((ahead ? y : 0) + dart.x, -0.42, 0.42), 0, 'YXZ'); b.updateMatrix(); b.material.userData.turn.setFromMatrix4(b.matrix); }
      blink -= dt; if (blink < -0.16) blink = 1.6 + ((t * 7.13 + seed) % 1) * 4.2; if (talk > 0) talk -= dt;
      const shut = blink < 0 ? Math.sin(-blink / 0.16 * Math.PI) : 0, jaw = talk > 0 ? Math.max(0, Math.sin(t * 13 + seed) * 0.35 + Math.sin(t * 21.7) * 0.25 + Math.sin(t * 5.3) * 0.2 + 0.18) : 0;
      const rest = Math.max(0, (who.sex === 'f' ? 0.10 : 0.02) + (balls[0]?.rotation.x || 0) * 0.45 - (mood.wonder || 0) * 0.15 - (mood.smile || 0) * 0.05);
      for (const m of MOODS) mood[m] = (mood[m] || 0) + ((want[m] || 0) - (mood[m] || 0)) * (1 - Math.exp(-dt * 6)); for (const o of morphs) MOODS.forEach((m, i) => { o.morphTargetInfluences[i] = m === 'blink' ? Math.max(mood.blink, shut, rest) : m === 'talk' ? Math.max(mood.talk, jaw) : mood[m]; });
      person.onUpdate?.(dt);
    },
    /** Gives back what the graphics card holds of him: his shapes, and the textures his bones and expressions are kept in. (Materials are left: their programs are shared.) */
    dispose() {
      const shared = new Set(K.made.values()); root.traverse((o) => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose(); }); for (const s of new Set([skeleton, ...meshes.map((o) => o.skeleton)])) s.dispose();
      mixer.stopAllAction(); mixer.uncacheRoot(body); root.removeFromParent();
    },
  };
  return person;
}
/** The two eyeballs apart, each on its own pivot, so that they can turn. */
function splitEyes(mesh, head, kind) {
  const g = mesh.geometry, P = g.attributes.position, idx = g.index.array, out = []; head.remove(mesh);
  for (const s of [1, -1]) {
    const tri = []; let c = V(0, 0, 0), n = 0; for (let i = 0; i < idx.length; i += 3) if (P.getX(idx[i]) * s > 0) tri.push(idx[i], idx[i + 1], idx[i + 2]); const box = new THREE.Box3(); for (const i of tri) { box.expandByPoint(V(P.getX(i), P.getY(i), P.getZ(i))); n++; } box.getCenter(c); void n;
    const h = new THREE.BufferGeometry(); for (const k of ['normal', 'uv']) h.setAttribute(k, g.attributes[k]); const p = P.clone(); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - c.x, p.getY(i) - c.y, p.getZ(i) - c.z); h.setAttribute('position', p); h.setIndex(tri); const o = new THREE.Mesh(h, eyeMaterial(kind)); o.receiveShadow = true; o.position.copy(c); head.add(o); out.push(o);
  }
  return out;
}
/** The middles of his two eyes, left and right. */
function eyesOf(E, k) { return [1, -1].map((s) => { const b = new THREE.Box3(); for (let i = 0; i < E.length; i += 3) if (E[i] * s > 0) b.expandByPoint(V(E[i] * k, E[i + 1] * k, E[i + 2] * k)); const c = b.getCenter(V(0, 0, 0)), r = (b.max.x - b.min.x) / 2; c.z = b.max.z - r; return c; }); }
/** The end of his nose: what stands out furthest below the eyes. */
function noseOf(P, k, [e]) { const c = V(0, 0, -99); for (let i = 0; i < P.length; i += 3) { const x = P[i] * k, y = P[i + 1] * k, z = P[i + 2] * k; if (Math.abs(x) < 1 && y < e.y - 2 && y > e.y - 6 && z > c.z) c.set(x, y, z); } return c; }
/** A short beard: thin shells over the jaw, each with fewer hairs than the one beneath. */
/** A wreath of laurel. */
function wreath(color, points, K, scale) {
  const id = K.people.meta.parts.skin.points; let y1 = 0, z1 = -1, z0 = 1, x1 = 0; for (let i = 0; i < id; i++) { const y = points[i * 3 + 1] * scale; if (y > y1) y1 = y; } const at = y1 - 0.062; for (let i = 0; i < id; i++) { const y = points[i * 3 + 1] * scale; if (Math.abs(y - at) > 0.012) continue; const x = points[i * 3] * scale, z = points[i * 3 + 2] * scale; z1 = Math.max(z1, z); z0 = Math.min(z0, z); x1 = Math.max(x1, Math.abs(x)); }
  const leaf = new THREE.SphereGeometry(1, 6, 5).scale(0.0085, 0.0028, 0.024), n = 46, m = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: color === '#c29a3a' ? 0.85 : 0 }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), rx = x1 + 0.014, rz = (z1 - z0) / 2 + 0.014, cz = (z1 + z0) / 2;
  for (let i = 0; i < n; i++) { const k = (i >> 1) / (n / 2), s = i & 1 ? 1 : -1, a = Math.PI * (1 - k * 0.93) * s, p = V(Math.sin(a) * rx, at - Math.cos(a) * -0.016 + (i % 4 < 2 ? 0.006 : -0.006), cz + Math.cos(a) * rz), dir = V(Math.cos(a) * rx * -s, 0.25 * rx * (i % 4 < 2 ? 1 : -1) + 0.02, -Math.sin(a) * rz * -s).normalize(); q.setFromUnitVectors(V(0, 0, 1), dir); M.compose(p, q, V(1, 1, 1)); m.setMatrixAt(i, M); }
  m.castShadow = true; return m;
}

/**
 * People enough to fill a square: a few of them posed, set still, and repeated.
 * crowd: { kinds: [{ id, dress, clip, at, opts }], spots: [[x, y, z, turn]], tints: [colours for their clothes] }
 */
/** The same shape in far fewer triangles, for people who are only ever one of many: points that share a small box and face the same way become one. */
function coarser(g, out_ = 0) {
  const F = g.attributes.aFold, P = g.attributes.position, N = g.attributes.normal, I = g.index.array, n = P.count, to = new Int32Array(n), box = new Map(), first = [], sum = [], fine = (y) => (y > 1.47 ? 0.018 : 0.05);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), c = fine(y), k = `${Math.round(x / c)},${Math.round(y / c)},${Math.round(z / c)},${N.getX(i) > 0 ? 1 : 0}${N.getZ(i) > 0 ? 1 : 0}${c}`; let j = box.get(k); if (j === undefined) { box.set(k, (j = first.length)); first.push(i); sum.push([0, 0, 0, 0, 0, 0, 0, 0, 0]); } to[i] = j; const s = sum[j]; s[0] += x; s[1] += y; s[2] += z; s[3] += N.getX(i); s[4] += N.getY(i); s[5] += N.getZ(i); s[6]++; if (F) { s[7] += F.getX(i); s[8] += F.getY(i); } }
  const tri = [], out = new THREE.BufferGeometry(); for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t + 1]], c = to[I[t + 2]]; if (a !== b && b !== c && a !== c) tri.push(a, b, c); }
  for (const k in g.attributes) { const A = g.attributes[k], q = A.itemSize, d = new Float32Array(first.length * q); first.forEach((i, j) => { for (let c = 0; c < q; c++) d[j * q + c] = A.getComponent(i, c); }); out.setAttribute(k, new THREE.BufferAttribute(d, q)); }
  sum.forEach((s, j) => { const l = Math.hypot(s[3], s[4], s[5]) || 1; out.attributes.position.setXYZ(j, s[0] / s[6] + s[3] / l * out_, s[1] / s[6], s[2] / s[6] + s[5] / l * out_); out.attributes.normal.setXYZ(j, s[3] / l, s[4] / l, s[5] / l); if (F) out.attributes.aFold.setXY(j, s[7] / s[6], s[8] / s[6]); });
  out.setIndex(tri); g.dispose(); return out;
}
export async function bakeCrowd({ kinds, spots, tints = null, seed = 1 }, share = 1) {
  const tiers = [], group = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), S = V(1, 1, 1), P = V(0, 0, 0), v = V(0, 0, 0), col = new THREE.Color(), list = spots.filter((_, i) => ((i * 0.6180339) % 1) < share);
  let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  await Promise.all(kinds.map(async (k, ki) => {
    const mine = list.filter((_, i) => i % kinds.length === ki); if (!mine.length) return; const p = await makePerson(k.id, k.dress, { few: true, ...(k.opts || {}) }); p.play(k.clip || 'Idle_Loop', { fade: 0, at: k.at ?? 0.5 }); p.close = k.close ?? 0.05; if (k.mood) p.face({ [k.mood]: 0.9 }); p.settle(); p.root.updateMatrixWorld(true);
    const turns = mine.map((q) => { const s = 0.96 + rnd() * 0.08; return M.compose(P.set(q[0], q[1], q[2]), Q.setFromAxisAngle(Y, q[3] + (rnd() - 0.5) * 0.35), S.set(s, s, s)).clone(); }), shades = mine.map(() => (tints ? tints[Math.floor(rnd() * tints.length)] : null));
    const inv = p.root.matrixWorld.clone().invert(), scaled = new THREE.Matrix4().makeScale(p.root.scale.x, p.root.scale.y, p.root.scale.z);
    p.root.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isInstancedMesh) return; let g = o.geometry.clone(), A = g.attributes.position; o.updateWorldMatrix(true, false);
      const pos = new Float32Array(A.count * 3), W = scaled.clone().multiply(inv).multiply(o.matrixWorld);
      for (let i = 0; i < A.count; i++) { if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(A, i); v.applyMatrix4(W); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      const n0 = g.attributes.normal; g.morphAttributes = {}; g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (o.isSkinnedMesh) { const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, B = o.skeleton.bones.map((b, i) => new THREE.Matrix3().setFromMatrix4(M.multiplyMatrices(b.matrixWorld, o.skeleton.boneInverses[i]).premultiply(inv))), nn = new Float32Array(A.count * 3), t = V(0, 0, 0), q = V(0, 0, 0); for (let i = 0; i < A.count; i++) { q.set(0, 0, 0); for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > 0) q.addScaledVector(t.fromBufferAttribute(n0, i).applyMatrix3(B[si.getComponent(i, c)]), w); } q.normalize(); q.toArray(nn, i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); }
      else g.applyNormalMatrix ? null : null;
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      const low = g.index && g.index.count > 4500 && !g.attributes.aLock ? coarser(g.clone(), g.attributes.aFold ? (o.userData.inner ? -0.02 : 0.012) : 0) : null;
      if (tints && p.paint.includes(o.material)) o.material.color.set('#ffffff');
      const put = (geo) => { const m = new THREE.InstancedMesh(geo, o.material, mine.length); m.castShadow = o.castShadow; m.receiveShadow = true; turns.forEach((t, i) => m.setMatrixAt(i, t)); if (tints && p.paint.includes(o.material)) shades.forEach((c, i) => m.setColorAt(i, col.set(c))); m.computeBoundingSphere(); group.add(m); return m; };
      const near = put(g); if (low) tiers.push({ near, far: put(low), turns, shades: near.instanceColor ? shades : null });
    });
    p.mixer.stopAllAction(); p.root.removeFromParent();
  }));
  // whoever is near the camera is drawn whole, and the rest in few triangles
  const at = V(0, 1e6, 0), way = V(0, 0, 0), split = (cam, dir, reach = 5.5) => { if (at.distanceToSquared(cam) < 0.5 && dir.dot(way) > 0.97) return; at.copy(cam); way.copy(dir); for (const t of tiers) { let n = 0, f = 0; t.turns.forEach((m, i) => { const e = m.elements, dx = e[12] - cam.x, dz = e[14] - cam.z, close = dx * dx + dz * dz < reach * reach && dx * dir.x + dz * dir.z > -0.6, to = close ? t.near : t.far, k = close ? n++ : f++; to.setMatrixAt(k, m); if (t.shades) to.setColorAt(k, col.set(t.shades[i])); }); for (const [m, c] of [[t.near, n], [t.far, f]]) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } } };
  split(V(1e5, 0, 0), V(0, 0, 1)); group.userData.split = split;
  return group;
}
