// A place under construction: pieces are thrown together by surface and joined at the end, so that a whole house is a few dozen meshes.
// Sizes are metres; a piece's picture co-ordinates are metres too (see paint.js). Also keeps what a walker cannot walk through.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from './paint.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), TAU = Math.PI * 2;
/** Gives a geometry picture co-ordinates in metres, thrown on from whichever side it faces. */
export function metres(g) {
  if (g.index) g = g.toNonIndexed(); const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) { // by the face, not by the point, or the picture is torn
    const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); uv[k * 2] = ay > ax && ay > az ? x : ax > az ? z : x; uv[k * 2 + 1] = ay > ax && ay > az ? z : y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export class Site {
  constructor() { this.group = new THREE.Group(); this.bins = new Map(); this.solids = []; this.lamps = []; this.flames = []; this.rooms = []; this.ticks = []; this.pieces = []; }
  /** Adds a geometry that has picture co-ordinates of its own. */
  raw(surf, g, x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k); g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : ONE.clone().multiplyScalar(s))); (this.bins.get(surf) || this.bins.set(surf, []).get(surf)).push(g); return this; }
  put(surf, g, x, y, z, ry, s, rx, rz) { this.raw(surf, g, x, y, z, ry, s, rx, rz); const l = this.bins.get(surf); l[l.length - 1] = metres(l[l.length - 1]); return this; }
  /** A block: its middle on the ground at x, y, z. */
  box(surf, x, y, z, w, h, d, ry = 0, solid = false) { this.put(surf, new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, ry); if (solid) this.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2); return this; }
  solid(x0, z0, x1, z1, tall = false) { this.solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), tall]); return this; }
  floor(surf, x0, z0, x1, z1, y = 0) { return this.box(surf, (x0 + x1) / 2, y - 0.2, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0); }
  /** A wall along x or along z, `h` high, with doorways [{ at: metres from its start, w, h }] and one surface on each side. */
  wall(x0, z0, x1, z1, { h = 4, t = 0.4, a = 'plaster', b = a, y = 0, gaps = [], trim = 'marble:#cfc5b0' } = {}) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, parts = [], g = [...gaps].sort((p, q) => p.at - q.at); let s = 0;
    for (const d of g) { parts.push([s, d.at - d.w / 2, 0, h]); parts.push([d.at - d.w / 2, d.at + d.w / 2, d.y0 ? 0 : d.h, d.y0 || h]); if (d.y0) parts.push([d.at - d.w / 2, d.at + d.w / 2, d.y0 + d.h, h]); s = d.at + d.w / 2; } parts.push([s, L, 0, h]);
    for (const [p, q, lo, hi] of parts) { if (q - p < 0.01 || hi - lo < 0.01) continue; const m = (p + q) / 2;
      for (const [k, surf] of [[1, a], [-1, b]]) { const geo = new THREE.BoxGeometry(alongX ? q - p : t / 2, hi - lo, alongX ? t / 2 : q - p); this.put(surf, geo, alongX ? x0 + m : x0 + k * t / 4, y + (lo + hi) / 2, alongX ? z0 + k * t / 4 : z0 + m); }
      if (lo < 1 && hi > 1) { if (alongX) this.solid(x0 + p, z0 - t / 2, x0 + q, z0 + t / 2, true); else this.solid(x0 - t / 2, z0 + p, x0 + t / 2, z0 + q, true); } }
    if (trim) for (const d of g) { const w = 0.14, D = t + 0.1; for (const k of [-1, 1]) { const at = d.at + k * (d.w / 2 + w / 2 - 0.04); this.box(trim, alongX ? x0 + at : x0, y + (d.y0 || 0), alongX ? z0 : z0 + at, alongX ? w : D, d.h, alongX ? D : w); } this.box(trim, alongX ? x0 + d.at : x0, y + (d.y0 || 0) + d.h - 0.02, alongX ? z0 : z0 + d.at, alongX ? d.w + 2 * w : D, 0.2, alongX ? D : d.w + 2 * w); }
    return this;
  }
  /** A column. kind: doric, corinthian or plain; foot: the colour of its lowest third, if it is painted. */
  column(x, z, h, r, { y = 0, surf = 'marble', kind = 'doric', foot = null, fluted = true, solid = true, sides = 120, turn = 0 } = {}) {
    const cap = kind === 'corinthian' ? r * 2.3 : r * 0.8, base = kind === 'plain' ? 0 : r * 0.55, H = h - cap - base;
    const shaft = (y0, y1, s) => { const g = new THREE.CylinderGeometry(1, 1, y1 - y0, sides, 5, true).translate(0, (y0 + y1) / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i)) / H, a = Math.atan2(p.getZ(i), p.getX(i)), f = fluted && sides >= 100 ? 1 - 0.055 * Math.pow(Math.abs(Math.sin(a * 10)), 0.6) : 1, R = r * (1 - 0.16 * t * t) * f; p.setXYZ(i, Math.cos(a) * R, p.getY(i), Math.sin(a) * R); } g.computeVertexNormals(); this.raw(s, metresRound(g, r), x, y + base, z, turn); };
    if (foot) { shaft(0, H * 0.34, foot); shaft(H * 0.34, H, surf); } else shaft(0, H, surf);
    if (base) { this.box(surf, x, y, z, r * 2.7, base * 0.45, r * 2.7, turn); this.put(surf, new THREE.TorusGeometry(r * 1.06, base * 0.28, 8, 32).rotateX(Math.PI / 2), x, y + base * 0.72, z); }
    const top = y + base + H, rt = r * 0.84;
    if (kind === 'corinthian') {
      this.put(surf, new THREE.LatheGeometry([[rt * 0.98, 0], [rt * 1.0, cap * 0.5], [rt * 1.25, cap * 0.8], [rt * 1.6, cap * 0.9]].map((p) => new THREE.Vector2(...p)), 24), x, top, z);
      for (const [n, h0, s, o] of [[8, 0, 0.55, 0], [8, 0.12, 0.72, TAU / 16]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + o + turn, L = cap * s, g = new THREE.PlaneGeometry(rt * 0.78, L, 2, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const v = p.getY(k) / L + 0.5, w = p.getX(k); p.setXYZ(k, w * (1 - v * v * 0.55), v * L - Math.max(0, v - 0.8) * L * 0.9, rt * 1.04 + Math.pow(v, 3) * rt * 0.55 - Math.abs(w) * 0.25); } g.computeVertexNormals(); this.put(surf, g, x, top + cap * h0, z, a); }
      for (const a of [0.25, 0.75, 1.25, 1.75]) this.put(surf, new THREE.TorusGeometry(rt * 0.28, rt * 0.11, 6, 12), x + Math.cos(a * Math.PI) * rt * 1.5, top + cap * 0.76, z + Math.sin(a * Math.PI) * rt * 1.5, -a * Math.PI + Math.PI / 2 + turn);
      this.box(surf, x, top + cap * 0.88, z, rt * 3.0, cap * 0.12, rt * 3.0, turn);
    } else { this.put(surf, new THREE.LatheGeometry([[rt, 0], [rt * 1.03, cap * 0.2], [rt * 1.35, cap * 0.5], [rt * 1.42, cap * 0.55]].map((p) => new THREE.Vector2(...p)), 28), x, top, z); this.box(surf, x, top + cap * 0.52, z, r * 2.6, cap * 0.48, r * 2.6, turn); }
    if (solid) this.solid(x - r * 1.2, z - r * 1.2, x + r * 1.2, z + r * 1.2); return this;
  }
  /** A run of beams on top of columns, moulded. */
  beam(x0, z0, x1, z1, { y, h = 0.5, d = 0.6, surf = 'marble', band = null } = {}) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, B = (s, yy, hh, dd, e = 0) => this.box(s, cx, y + yy, cz, alongX ? L + e : dd, hh, alongX ? dd : L + e);
    B(surf, 0, h * 0.42, d, 0); B(band || surf, h * 0.42, h * 0.34, d * 0.96, 0); B(surf, h * 0.76, h * 0.12, d * 1.25, d * 0.3); B(surf, h * 0.88, h * 0.12, d * 1.45, d * 0.5); return this;
  }
  /** Flat sheet between four corners (a roof slope). */
  slope(surf, a, b, c, d, thick = 0.12) { const g = new THREE.BufferGeometry(), v = [a, b, c, d].map((p) => new THREE.Vector3(...p)), n = v[1].clone().sub(v[0]).cross(v[3].clone().sub(v[0])).normalize(), u = v[1].clone().sub(v[0]), L = u.length(); u.normalize(); const w = n.clone().cross(u), pos = [], uv = [], nor = [], tri = (l, N) => { for (const p of l) { pos.push(...p.toArray()); nor.push(...N.toArray()); const q = p.clone().sub(v[0]); uv.push(q.dot(u), q.dot(w)); } }; void L; const low = v.map((p) => p.clone().addScaledVector(n, -thick)); tri([v[0], v[1], v[2], v[0], v[2], v[3]], n); tri([low[0], low[2], low[1], low[0], low[3], low[2]], n.clone().negate()); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, N = v[j].clone().sub(v[i]).cross(n).normalize(); tri([v[i], low[i], low[j], v[i], low[j], v[j]], N); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return this.raw(surf, g); }
  /** Turned on a wheel: profile [[radius, height]...]. */
  lathe(surf, x, y, z, prof, seg = 20, s = 1) { return this.put(surf, new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), seg), x, y, z, 0, s); }
  /** Hanging cloth between two points, `drop` long. */
  curtain(color, x0, z0, x1, z1, y, drop, { full = 1, part = 0 } = {}) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L * 26), g = new THREE.PlaneGeometry(1, 1, n, 10), p = g.attributes.position, a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = 0.5 - p.getY(i), f = Math.sin(u * L * 24 * full + Math.sin(u * 9) * 1.5) * 0.035 * (0.5 + v * 0.7), tie = part ? 1 - part * Math.exp(-(((v - 0.62) / 0.25) ** 2)) : 1; p.setXYZ(i, u * L * tie, -v * drop, f); } g.computeVertexNormals(); return this.raw('cloth:' + color, g, x0, y, z0, a); }
  /** A lamp or a fire: a flame that is drawn, and a light if `power`. size: a lamp's flame is 0.03, a brazier's 0.25. */
  flame(x, y, z, size = 0.03, power = 0, color = 0xffb070, reach = 9) { this.flames.push({ x, y, z, size }); if (power) this.lamps.push({ x, y: y + size, z, power, color, reach }); return this; }
  /** A room: the light of the sky reaches it only so much. */
  room(x0, z0, x1, z1, level = 0.2, y1 = 6, soft = 1.2) { this.rooms.push({ lo: [x0, -1, z0], hi: [x1, y1, z1], level, soft }); return this; }

  // ---------- furniture ----------
  /** A model of its own (see pieces.js), its foot at x, y, z. o: h, w, d in metres, tilt. */
  piece(name, x, z, ry = 0, y = 0, o = {}) { this.pieces.push({ name, x, y, z, ry, ...o }); return this; }
  candelabrum(x, z, y = 0, h = 1.45, power = 3, ry = 0) { const g = h + 0.07; this.piece('lampstand', x, z, ry, y, { h: g }); this.flame(x + Math.cos(ry) * 0.065 * h, y + g * 0.985, z - Math.sin(ry) * 0.065 * h, 0.03, power); this.solid(x - 0.14, z - 0.14, x + 0.14, z + 0.14); return this; }
  brazier(x, z, y = 0, power = 9) { this.piece('brazier', x, z, x * 1.7 + z, y, { h: 0.86 }); this.flame(x, y + 0.86, z, 0.22, power, 0xffa05c, 11); this.solid(x - 0.35, z - 0.35, x + 0.35, z + 0.35); return this; }
  /** A fire on the ground, and what there is to sit on round it: logs in the field, benches at home. seats: where, in turns from +z towards +x. */
  hearth(x, z, { y = 0, r = 1.62, seats = [], bench = false, power = 26 } = {}) {
    for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, s = 0.085 + 0.04 * ((i * 7) % 5) / 5; this.put('flat:#4c463f:0.95', new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.8, 1), x + Math.sin(a) * 0.5, y + s * 0.4, z + Math.cos(a) * 0.5, i * 1.7); }
    this.put('flat:#1c1713:1', new THREE.CylinderGeometry(0.46, 0.48, 0.05, 20), x, y + 0.02, z); this.put('glow:#ff6a22', new THREE.CylinderGeometry(0.2, 0.26, 0.06, 9), x, y + 0.05, z);
    for (let i = 0; i < 6; i++) this.put(i & 1 ? 'flat:#241a13:0.95' : 'wood:#3a2718:0.8', new THREE.CylinderGeometry(0.045, 0.06, 0.78, 8).rotateZ(1.12 + 0.12 * (i % 3)), x + Math.sin(i * 1.05) * 0.1, y + 0.17, z + Math.cos(i * 1.05) * 0.1, i * 1.05);
    for (const [a, b, h, s, p] of [[0.02, 0, 0.17, 0.34, power], [0.19, 0.06, 0.1, 0.17, 0], [-0.2, 0.03, 0.1, 0.19, 0]]) this.flame(x + a, y + h, z + b, s, p, 0xff9a50, 13);
    for (const t of seats) { const a = t * TAU, R = bench ? r : r + 0.17, sx = x + Math.sin(a) * R, sz = z + Math.cos(a) * R; if (bench) { this.box('wood:#5a3d24:0.55', sx, y + 0.4, sz, 1.0, 0.06, 0.36, a); for (const e of [-0.4, 0.4]) this.box('wood:#4a301c:0.6', sx + Math.cos(a) * e, y, sz - Math.sin(a) * e, 0.07, 0.4, 0.3, a); } else { this.put('wood:#4a3524:0.95', new THREE.CylinderGeometry(0.2, 0.215, 1.25, 11).rotateZ(Math.PI / 2), sx, y + 0.21, sz, a); for (const e of [-1, 1]) this.put('wood:#b58a55:0.9', new THREE.CylinderGeometry(0.178, 0.178, 0.012, 11).rotateZ(Math.PI / 2), sx + Math.cos(a) * 0.63 * e, y + 0.21, sz - Math.sin(a) * 0.63 * e, a); } }
    this.solid(x - 0.6, z - 0.6, x + 0.6, z + 0.6); return this;
  }
  /** A dining couch along its own x. */
  couch(x, z, ry = 0, y = 0) { const c = Math.cos(ry), s = Math.sin(ry); this.piece('couch', x, z, ry, y, { w: 2.15 }); this.solid(x - Math.abs(c) - 0.35 * Math.abs(s) - 0.05, z - Math.abs(s) - 0.4 * Math.abs(c) - 0.05, x + Math.abs(c) + 0.35 * Math.abs(s) + 0.05, z + Math.abs(s) + 0.4 * Math.abs(c) + 0.05); return this; }
  table(x, z, { y = 0, w = 0.9, d = 0.9, h = 0.5, round = true, top = 'marble:#c9b48f:0.3', leg = 'metal:#7a5a2c', ry = 0 } = {}) { if (round) this.piece('table', x, z, ry, y, { w, h: h + 0.02 }); else { this.box(top, x, y + h - 0.05, z, w, 0.05, d, ry); const c = Math.cos(ry), s = Math.sin(ry); for (const a of [-1, 1]) for (const b of [-1, 1]) { const lx = a * (w / 2 - 0.06), lz = b * (d / 2 - 0.06); this.box(leg, x + lx * c + lz * s, y, z - lx * s + lz * c, 0.06, h - 0.05, 0.06, ry); } } this.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2); return this; }
  /** The folding ivory chair of a magistrate: crossed legs, no back. */
  curule(x, z, ry = 0, y = 0, high = 0.46) { return this.piece('curule', x, z, ry - Math.PI / 2, y, { h: high + 0.05 }); }
  chest(x, z, ry = 0, w = 0.9, y = 0) { this.piece('strongbox', x, z, ry, y, { w, h: 0.62, d: 0.55 }); this.solid(x - w / 2, z - 0.3, x + w / 2, z + 0.3); return this; }
  amphora(x, z, s = 1, y = 0, surf = 'flat:#a5633d') { this.lathe(surf, x, y, z, [[0.03, 0], [0.05, 0.03], [0.16, 0.28], [0.19, 0.5], [0.15, 0.68], [0.055, 0.78], [0.05, 0.92], [0.075, 0.95], [0.06, 0.96]], 20, s); for (const k of [0, Math.PI]) this.put(surf, new THREE.TorusGeometry(0.1, 0.014, 6, 12, 2.6).rotateZ(-0.6).translate(0.07, 0.8, 0), x, y, z, k, s); return this; }
  vase(x, z, y = 0, s = 1, surf = 'metal:#8a6a34') { return this.lathe(surf, x, y, z, [[0.1, 0], [0.1, 0.03], [0.04, 0.06], [0.05, 0.1], [0.2, 0.26], [0.22, 0.36], [0.14, 0.46], [0.13, 0.5], [0.24, 0.58], [0.23, 0.58], [0.1, 0.5], [0, 0.48]], 24, s); }
  scrolls(x, y, z, w, h, ry = 0) { const c = Math.cos(ry), s = Math.sin(ry); this.box('wood:#4a2c1a:0.5', x - 0.17 * s, y, z - 0.17 * c, w, h, 0.03, ry); const n = Math.round(w / 0.5), m = Math.round(h / 0.36); for (let i = 0; i <= n; i++) this.box('wood:#4a2c1a:0.5', x + (i / n - 0.5) * w * c, y, z - (i / n - 0.5) * w * s, 0.03, h, 0.34, ry); for (let j = 0; j <= m; j++) this.box('wood:#4a2c1a:0.5', x, y + j / m * h - 0.015, z, w, 0.03, 0.34, ry); let k = 0; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (let q = 0; q < 9; q++) { k++; const a = (i + 0.14 + (q % 4) * 0.22 + (q > 3 && q < 8 ? 0.08 : 0)) / n - 0.5, b = j / m * h + 0.045 + Math.floor(q / 4) * 0.06; if ((k * 7) % 11 < 2) continue; this.put(k % 3 ? 'flat:#cdb98f' : 'flat:#b79c6c', new THREE.CylinderGeometry(0.027, 0.027, 0.3, 8).rotateX(Math.PI / 2), x + a * w * c + 0.02 * s, y + b, z - a * w * s + 0.02 * c, ry); } return this; }
  /** A line of clipped box. */
  hedge(x0, z0, x1, z1, h = 0.5, w = 0.45, solid = true) { const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = Math.hypot(x1 - x0, z1 - z0), g = new THREE.BoxGeometry(alongX ? L : w, h, alongX ? w : L, alongX ? Math.ceil(L * 6) : 4, 4, alongX ? 4 : Math.ceil(L * 6)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 13.1 + p.getZ(i) * 7.7) * Math.sin(p.getY(i) * 17 + p.getZ(i) * 11.3); p.setXYZ(i, p.getX(i) + n * 0.03, p.getY(i) + (p.getY(i) > 0 ? n * 0.03 : 0), p.getZ(i) + n * 0.03); } g.computeVertexNormals(); this.put('hedge', g, (x0 + x1) / 2, h / 2, (z0 + z1) / 2); if (solid) this.solid(Math.min(x0, x1) - w / 2, Math.min(z0, z1) - w / 2, Math.max(x0, x1) + w / 2, Math.max(z0, z1) + w / 2); return this; }
  cypress(x, z, h = 6, y = 0) { const g = new THREE.ConeGeometry(h * 0.13, h * 0.95, 18, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const Y = p.getY(i) / h + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), r = h * 0.13 * Math.pow(Math.sin(Math.min(1, (1 - Y) * 1.02) * Math.PI * 0.62), 0.8) * (0.85 + 0.22 * Math.sin(a * 5 + Y * 31) * Math.sin(a * 3 - Y * 17)); p.setX(i, Math.cos(a) * r); p.setZ(i, Math.sin(a) * r); } g.computeVertexNormals(); this.put('hedge:#2c4424', g, x, y + h * 0.52, z); return this; }

  /** Joins everything up. Returns the group. */
  finish() {
    for (const [name, list] of this.bins) { const g = mergeGeometries(list.map((x) => { if (!x.attributes.normal) x.computeVertexNormals(); return x; }), false), m = new THREE.Mesh(g, surface(name)); m.castShadow = !/^glow/.test(name); m.receiveShadow = true; this.group.add(m); }
    this.bins.clear(); return this.group;
  }
}
/** Round a shaft: metres about it and up it. */
function metresRound(g, r) { g = g.toNonIndexed(); const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i += 3) { const a = [0, 1, 2].map((k) => Math.atan2(p.getZ(i + k), p.getX(i + k))); if (Math.max(...a) - Math.min(...a) > 3) a.forEach((v, k) => { if (v < 0) a[k] += TAU; }); a.forEach((v, k) => { uv[(i + k) * 2] = v * r; uv[(i + k) * 2 + 1] = p.getY(i + k); }); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; }
