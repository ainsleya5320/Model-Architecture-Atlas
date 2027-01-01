// What stones from the besiegers' throwers have done to the wall of a town, as it is seen: battlements knocked down to stumps, the pieces of
// them tumbling to the foot of it and lying there, and pale pits in its face. Which, and where, the rules say (see battle/throwers.js).
import * as THREE from 'three';

const PITS = 92, BITS = 260, G = 9.8;
const hash = (a, b = 0) => { const v = Math.sin(a * 91.7 + b * 47.3 + 2.7) * 9341.7; return v - Math.floor(v); };

/**
 * A pit where a stone has struck, worked out point by point: a shallow bowl of flat breaks, as stone comes away, lit from above, with raw
 * paler stone in it, dust about it, and a ragged edge. Returns its picture, to lie over the wall's own stone.
 */
function pit() {
  const N = 112, D = new Uint8Array(N * N * 4), cuts = [], R1 = 1.55, at = (u, v) => { let h = -9, tone = 0; for (const c of cuts) { const q = 2 * (c[0] * u + c[1] * v) - c[2]; if (q > h) { h = q; tone = c[3]; } } return [h, tone]; };
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.95 * Math.sqrt((i + 0.4) / 26), x = Math.cos(a) * r + (hash(i, 1) - 0.5) * 0.22, y = Math.sin(a) * r + (hash(i, 2) - 0.5) * 0.22; cuts.push([x, y, x * x + y * y + (hash(i, 3) - 0.5) * 0.13, hash(i, 4)]); }
  const grain = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, h = (i, j) => hash(X + i, (Y + j) * 1.3); return (h(0, 0) * (1 - f) + h(1, 0) * f) * (1 - g) + (h(0, 1) * (1 - f) + h(1, 1) * f) * g; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = ((i + 0.5) / N * 2 - 1) * R1, v = ((j + 0.5) / N * 2 - 1) * R1, r = Math.hypot(u, v), rough = grain(u * 7 + 20, v * 7 + 20) * 0.6 + grain(u * 19 + 50, v * 19 + 50) * 0.4, [h, tone] = at(u, v), way = Math.atan2(v, u), rim = 0.5 + 0.42 * grain(Math.cos(way) * 1.9 + 9, Math.sin(way) * 1.9 + 9) + 0.34 * (rough - 0.5), e = 0.03, slope = (at(u, v + e)[0] - at(u, v - e)[0]) / (2 * e);
    const bowl = r * r * 0.75 + h * 0.25, inside = Math.max(0, Math.min(1, (rim - bowl) / 0.09)), lip = v > 0 ? Math.max(0, 1 - Math.abs(rim - bowl) / 0.3) * Math.min(1, v * 1.9) : 0; // (the upper lip throws a shadow into it)
    const light = Math.max(0.12, 0.4 - slope * 0.1 - v * 0.12) * (1 - 0.72 * lip) * (0.9 + 0.14 * tone) * (0.62 + 0.76 * rough), dust = Math.max(0, 1 - r / R1) ** 1.3 * (0.2 + 0.4 * rough), k = (j * N + i) * 4, c = inside * light + (1 - inside) * 0.56;
    D[k] = 255 * Math.min(1, c * 1.1); D[k + 1] = 255 * Math.min(1, c * 0.96); D[k + 2] = 255 * Math.min(1, c * 0.77); D[k + 3] = 255 * Math.max(inside, dust * (1 - inside));
  }
  const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * o = { R, side, front, heightAt, mats, chunk (the shape of one broken block), stumps: [{ m (one of R.merlons), cut() }] }: cut() takes that one out of the picture.
 * Returns { group, tick(now) }; `now` in seconds.
 */
export function makeScars({ R, side, front, heightAt, mats, chunk, stumps }) {
  const group = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), Z = (d) => front + side * d, col = new THREE.Color();
  const own = new THREE.MeshStandardMaterial({ map: pit(), roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const pits = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.1, 3.1).translate(0, 0, 0.012), own, PITS), bits = new THREE.InstancedMesh(chunk, mats[R.stone ? 'stone' : 'timber'], BITS);
  for (const m of [pits, bits]) { m.frustumCulled = false; m.count = 0; m.receiveShadow = true; group.add(m); } bits.castShadow = true; pits.userData.own = [pits.geometry, own, own.map]; pits.renderOrder = 1;
  let marked = 0, at = 0, n = 0; const live = []; // live: the pieces still on their way down
  const lay = (i, x, y, z, a, b, c, s) => bits.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(a, b, c)), S.set(s[0], s[1], s[2])));
  /** Broken pieces from (x, y) on the wall: they fall clear of its face and lie at the foot. still: they have been lying there for days. */
  const spill = (x, y, d, count, big, still) => {
    for (let k = 0; k < count; k++) {
      const i = at; at = (at + 1) % BITS; n = Math.min(BITS, n + 1); bits.count = n;
      const q = hash(x * 3.1 + k, y + k * 1.7), r = hash(k * 2.3, x), x1 = x + (q - 0.5) * 2.8, d1 = d - 0.3 - 1.9 * r * r, s = R.stone ? [big * (0.6 + 0.8 * q), big * (0.5 + 0.6 * r), big * (0.5 + 0.7 * hash(q, r))] : [0.8 + 0.5 * q, 0.7 + 1.1 * r, 0.8 + 0.5 * q], z1 = Z(d1), y1 = heightAt(x1, z1) + (R.stone ? 0.05 + 0.1 * s[1] : 0.06), v = 0.85 + 0.35 * q; bits.setColorAt(i, col.setRGB(v, v * 0.98, v * 0.94));
      const o = { i, x0: x + (q - 0.5) * 0.8, y0: y + heightAt(x, Z(d)) + r * 0.3, z0: Z(d - 0.15), x1, y1, z1, s, t: 0, T: Math.max(0.25, Math.sqrt((2 * Math.max(0.3, y - 0.3)) / G) * (1 + 0.15 * q)), a: R.stone ? q * 6 : 1.45 + 0.2 * q, b: r * 6, c: R.stone ? (q + r) * 3 : 0, w: 3 + 7 * r };
      for (const l of live) if (l.i === i) l.t = l.T + 1; // (its place has been taken by a newer one)
      if (still) lay(i, x1, y1, z1, o.a, o.b, o.c, s); else live.push(o);
    }
    bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  };
  const tick = (dt, first) => {
    for (const o of stumps) if (o.m.down && !o.gone) { o.gone = true; o.cut(); spill(o.m.x, R.stone ? R.H + 0.2 : 2.2, R.face, R.stone ? 8 : 4, 0.9, first); }
    if (marked !== R.marred + 1) { // (every pit is laid again: there are few of them, and it is seldom)
      const fresh = first ? 0 : R.marred - (marked - 1); marked = R.marred + 1; const list = R.scars.slice(-PITS);
      list.forEach((s, i) => { pits.setMatrixAt(i, M.compose(P.set(s.x, heightAt(s.x, Z(0)) + s.y, Z(s.d) - side * 0.012), Q.setFromEuler(E.set(0, side > 0 ? Math.PI : 0, (hash(s.x, 4) - 0.5) * 1.1)), S.set(0.5 * s.k * (1 + 0.35 * hash(s.y, s.x)), 0.5 * s.k, 1))); const v = 0.9 + 0.25 * hash(s.x, s.y); pits.setColorAt(i, col.setRGB(v, v, v)); });
      pits.count = R.stone ? list.length : 0; pits.instanceMatrix.needsUpdate = true; if (pits.instanceColor) pits.instanceColor.needsUpdate = true;
      for (const s of first ? R.scars.filter((_, i) => i % 2) : list.slice(list.length - fresh)) spill(s.x, s.y, s.d, first ? 1 : 3, 0.5, first);
    }
    for (let k = live.length - 1; k >= 0; k--) {
      const o = live[k]; o.t += dt; const f = Math.min(1, o.t / o.T), g = Math.min(1, o.t / (o.T * 1.35)), up = o.t > o.T ? 0.3 * Math.max(0, Math.sin(Math.min(1, (o.t - o.T) / 0.28) * Math.PI)) : 0; if (o.t > o.T + 0.3) { live.splice(k, 1); lay(o.i, o.x1, o.y1, o.z1, o.a, o.b, o.c, o.s); bits.instanceMatrix.needsUpdate = true; continue; }
      const spin = o.w * (1 - Math.min(1, o.t / (o.T + 0.3))); lay(o.i, o.x0 + (o.x1 - o.x0) * g, o.y0 + (o.y1 - o.y0) * f * f + up, o.z0 + (o.z1 - o.z0) * g, o.a + spin, o.b, o.c + spin * 0.6, o.s); bits.instanceMatrix.needsUpdate = true;
    }
  };
  tick(0, true);
  return { group, tick };
}
