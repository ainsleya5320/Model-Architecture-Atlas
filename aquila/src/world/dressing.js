// What lies and grows about a battlefield besides its grass and trees: outcrops and loose stones, a stump or a fallen trunk by the copses, and
// ferns, broom, thorn, nettles, reeds and tussock grass, each country having its own share of them. The rules know nothing of any of it, so whatever
// would stop a man stands clear of the ground the armies fight over. (The pieces are scans: see tools/build-ground.mjs and tools/build-trees.mjs.)
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { fromStream, sstep, streamAt } from './shape.js';
import { SNOW } from './bounce.js';
import { cardMaterial, shade } from './trees.js';
import SHEET from '../assets/under.json';
import PIECES from '../assets/ground.json';

const [FERN, BROOM, THORN, NETTLE, REED, TUSSOCK] = SHEET.trees.keys();
/** How much of each kind of undergrowth there is, how many outcrops, and how many loose stones; what: how the stone looks (its tint, how grey it is, how mossy). */
const LAND = {
  meadow: { grows: [[NETTLE, 0.4], [TUSSOCK, 0.25], [FERN, 0.15], [THORN, 0.2]], much: 0.6, crags: 3, stones: 60, dead: 2, stone: [2.0, 1.95, 1.84, 0.7, 0.5] },
  downs: { grows: [[TUSSOCK, 0.6], [THORN, 0.3], [NETTLE, 0.1]], much: 0.75, crags: 5, stones: 110, dead: 1, stone: [3.0, 2.95, 2.75, 0.85, 0.2] },
  hillside: { grows: [[TUSSOCK, 0.45], [BROOM, 0.35], [THORN, 0.1], [FERN, 0.1]], much: 0.9, crags: 13, stones: 210, dead: 2, stone: [2.2, 2.12, 1.98, 0.65, 0.3] },
  woodland: { grows: [[FERN, 0.7], [NETTLE, 0.2], [THORN, 0.1]], much: 1, crags: 7, stones: 80, dead: 11, stone: [1.7, 1.7, 1.58, 0.7, 0.9] },
  heath: { grows: [[BROOM, 0.5], [TUSSOCK, 0.44], [THORN, 0.06]], much: 1, crags: 9, stones: 200, dead: 2, stone: [2.3, 2.1, 1.85, 0.4, 0.1] },
  ridge: { grows: [[TUSSOCK, 0.5], [BROOM, 0.3], [THORN, 0.2]], much: 0.8, crags: 10, stones: 190, dead: 1, stone: [2.4, 2.32, 2.15, 0.75, 0.22] },
  stream: { grows: [[NETTLE, 0.5], [FERN, 0.35], [TUSSOCK, 0.15]], much: 0.75, crags: 4, stones: 90, dead: 5, stone: [1.7, 1.7, 1.64, 0.8, 0.6] },
};
const CRAGS = ['boulder', 'crag1', 'crag2', 'crag3', 'crag4', 'crag5', 'crag6'];

/** A picture at half its size, for a phone's smaller memory. */
async function halved(t) {
  if (!t) return; const { width: w, height: h } = t.image;
  try { t.image = await createImageBitmap(t.image, { resizeWidth: w >> 1, resizeHeight: h >> 1, resizeQuality: 'high', premultiplyAlpha: 'none', imageOrientation: t.flipY ? 'flipY' : 'from-image' }); t.flipY = false; t.needsUpdate = true; } catch { /* then it stays as it is */ }
}

export async function loadGround(plain) {
  const L = new THREE.TextureLoader(), [bin, col, nor, ucol, unor] = await Promise.all([fetch(ASSETS.ground).then((r) => r.arrayBuffer()), L.loadAsync(ASSETS.groundCol), plain ? null : L.loadAsync(ASSETS.groundNor), L.loadAsync(ASSETS.underCol), L.loadAsync(ASSETS.underNor)]);
  for (const t of [col, ucol]) t.colorSpace = THREE.SRGBColorSpace; for (const t of [col, nor, ucol, unor]) if (t) t.anisotropy = 4; for (const t of [col, nor]) if (t) t.flipY = false;
  if (plain) await Promise.all([col, ucol, unor].map(halved));
  const shapes = {}; for (const [id, p] of Object.entries(PIECES)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, p.pos, p.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, p.nor, p.n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, p.uv, p.n * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.idx, p.t * 3), 1)); shapes[id] = g;
  }
  return { col, nor, shapes, under: { col: ucol, nor: unor } };
}

/** Stone (or dead wood): greyed and mossed over as the country has it, darker where it meets the ground, white on top in snow. */
function stony(maps, stone, wood) {
  const m = new THREE.MeshStandardMaterial({ map: maps.col, normalMap: maps.nor, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.93, metalness: 0, envMapIntensity: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SNOW; sh.uniforms.uStone = { value: stone }; sh.uniforms.uWood = { value: wood ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; varying vec4 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvUp = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vAt = vec4((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz, transformed.y * length(instanceMatrix[1].xyz));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vUp; varying vec4 vAt; uniform float uSnow, uWood; uniform float uStone[5];
      float speck(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = vec4(0.0, 57.0, 113.0, 170.0) + i.x + i.y * 57.0 + i.z * 113.0; vec4 a = fract(sin(h) * 43758.5453), b = fract(sin(h + 1.0) * 43758.5453); vec4 c = mix(a, b, f.x); vec2 d = mix(c.xz, c.yw, f.y); return mix(d.x, d.y, f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)), up = normalize(vUp).y, n = speck(vAt.xyz * 2.7) * 0.6 + speck(vAt.xyz * 9.0) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), uStone[3] * (1.0 - uWood)) * mix(vec3(uStone[0], uStone[1], uStone[2]), vec3(1.25), uWood);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.58, 0.38) * (0.35 + lum), smoothstep(0.66, 0.74, speck(vAt.xyz * 6.0 + 7.0)) * 0.35 * (1.0 - uWood)); // lichen
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.072, 0.022) * (0.5 + 2.2 * lum + n * 0.6), uStone[4] * smoothstep(0.1, 0.75, up + (n - 0.5) * 1.1) * 0.85);
        diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.02, 0.22, vAt.w)) * (0.85 + 0.3 * n);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.72), uSnow * smoothstep(0.25, 0.7, up + (n - 0.5) * 0.5)); }`);
  };
  return m;
}

/** plain: for a phone or a slow machine, less of everything. copses(): where the trees stand together, [x, z, how wide]. */
export function makeDressing(maps, { F, heightAt, coverAt, rng, wind, plain = false, copses = () => [] }) {
  const group = new THREE.Group(), stone = new Array(5).fill(1), mats = { stone: stony(maps, stone, false), wood: stony(maps, stone, true) }, most = { cobble: 260, boulder: 40, trunk: 14, stump: 18 };
  const strewn = Object.fromEntries(Object.keys(PIECES).map((id) => { const m = new THREE.InstancedMesh(maps.shapes[id], id === 'trunk' || id === 'stump' ? mats.wood : mats.stone, most[id] || 40); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = id !== 'cobble'; m.count = 0; group.add(m); return [id, m]; }));
  const LOTS = plain ? 380 : 1900, card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), where = new THREE.InstancedBufferAttribute(new Float32Array(LOTS * 4), 4), kind = new THREE.InstancedBufferAttribute(new Float32Array(LOTS), 1); card.setAttribute('iTree', where); card.setAttribute('iKind', kind);
  const under = new THREE.InstancedMesh(card, cardMaterial(maps.under, wind, { sheet: SHEET, cell: 256, low: true }), LOTS), patch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade(), LOTS); under.frustumCulled = patch.frustumCulled = false; under.receiveShadow = true; patch.renderOrder = 1; group.add(patch, under);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), n3 = new THREE.Vector3(), col = new THREE.Color();
  const lean = (x, z) => n3.set(heightAt(x - 0.7, z) - heightAt(x + 0.7, z), 1.4, heightAt(x, z - 0.7) - heightAt(x, z + 0.7)).normalize();
  group.wet = (rain) => { for (const k of [mats.stone, mats.wood]) { k.color.setScalar(1 - 0.35 * rain); k.roughness = 0.93 - 0.4 * rain; } };
  group.rebuild = () => {
    const rnd = rng(977 + F.ox * 3 + F.oz), L = LAND[F.kind] || LAND.meadow, t = F.town, less = plain ? 0.35 : 1; L.stone.forEach((v, i) => { stone[i] = v; });
    const inTown = (x, z, pad = 0) => { if (!t) return false; const d = (z - t.front) * t.side; return d > -16 - pad && d < t.depth + 20 && Math.abs(x) < t.half + 16; }, road = (x, z) => t && Math.abs(x) < 8;
    const fought = (x, z) => Math.abs(x) < 66 && z > -80 && z < 100, wet = (x, z, pad) => F.stream && fromStream(x, z) < F.stream.half + pad;
    for (const k of Object.values(strewn)) k.count = 0; let n = 0;
    const put = (id, x, z, metres, sink = 0, squash = 1) => { // one piece, lying with the ground
      const o = strewn[id]; if (o.count >= o.instanceMatrix.count) return; lean(x, z); q.setFromUnitVectors(up, n3); q2.setFromAxisAngle(up, rnd() * 6.283); o.setMatrixAt(o.count, m.compose(p.set(x, heightAt(x, z) - sink * metres, z), q.multiply(q2), s.set(metres, metres * squash, metres)));
      const v = 0.82 + rnd() * 0.36, w = (rnd() - 0.5) * 0.08; o.setColorAt(o.count++, col.setRGB(v * (1 + w), v, v * (1 - w)));
    };
    const grow = (k, x, z, big = 1) => {
      if (n >= LOTS || (F.snow > 0.5 && k !== REED && k !== THORN && rnd() < 0.7)) return; const K = SHEET.trees[k], h = (K.lo + rnd() * (K.hi - K.lo)) * big, y = heightAt(x, z), size = h * K.frame, v = (0.85 + rnd() * 0.35) * (k === TUSSOCK ? 0.95 : 1.5), warm = (rnd() - 0.5) * 0.12, dry = k === BROOM || k === TUSSOCK ? 0 : 1;
      // (its foot goes down to the lowest ground under its card, or on a bank the cut edge of the picture shows)
      const g = size * 0.36, foot = Math.max(y - 0.7, Math.min(y, heightAt(x + g, z), heightAt(x - g, z), heightAt(x, z + g), heightAt(x, z - g)));
      where.setXYZW(n, x, foot - 0.03, z, rnd() * 6.283); kind.setX(n, k); under.setMatrixAt(n, m.makeScale(size, size, size)); under.setColorAt(n, col.setRGB(v * (1 + warm) * F.tint[0] * (k === BROOM ? 0.95 : 1), v * F.tint[1] * (k === BROOM ? 1.35 : 1), v * (1 - warm) * F.tint[2] * (dry ? 0.85 : 0.95)));
      const wide = k === REED ? 0.55 * h : k === TUSSOCK ? h * 1.1 : h * (k === THORN ? 1.1 : 1.5); lean(x, z); patch.setMatrixAt(n, m.compose(p.set(x, y + 0.04, z), q.setFromUnitVectors(up, n3), s.set(wide, 1, wide))); n++;
    };
    const pick = () => { let u = rnd(); for (const [k, w] of L.grows) if ((u -= w) <= 0) return k; return L.grows[0][0]; };
    // outcrops: a few big ones leaning together, rubble about their feet, and whatever likes their shelter
    for (let i = 0, tries = 0; i < Math.round(L.crags * (plain ? 0.6 : 1)) && tries < 200; tries++) {
      const a = rnd() * 6.283, r = 72 + rnd() * 90, x = Math.cos(a) * r, z = Math.sin(a) * r + 10; if (fought(x, z) || inTown(x, z, 12) || wet(x, z, 7) || road(x, z)) continue; i++;
      const big = 2.4 + rnd() * rnd() * 5.2, many = 2 + Math.floor(rnd() * 4);
      for (let k = 0; k < many; k++) { const b = rnd() * 6.283, d = k ? big * (0.45 + rnd() * 0.6) : 0; put(CRAGS[Math.floor(rnd() * CRAGS.length)], x + Math.cos(b) * d, z + Math.sin(b) * d, k ? big * (0.3 + rnd() * 0.5) : big, rnd() * 0.05, 1 + rnd() * 0.7); }
      for (let k = 0; k < 9; k++) { const b = rnd() * 6.283, d = big * (0.6 + rnd() * 0.9); put('cobble', x + Math.cos(b) * d, z + Math.sin(b) * d, 0.2 + rnd() * rnd() * 0.9); }
      for (let k = 0; k < 7 * less; k++) { const b = rnd() * 6.283, d = big * (0.6 + rnd() * 0.7); grow(pick(), x + Math.cos(b) * d, z + Math.sin(b) * d); }
    }
    // loose stones, in scatters, small enough to step over where men fight
    for (let i = 0; i < L.stones * less;) { const x0 = (rnd() - 0.5) * 230, z0 = (rnd() - 0.5) * 230 + 10, k = 1 + Math.floor(rnd() * rnd() * 9); for (let j = 0; j < k; j++, i++) { const x = x0 + (rnd() - 0.5) * 5, z = z0 + (rnd() - 0.5) * 5; if (inTown(x, z)) continue; put('cobble', x, z, (0.1 + rnd() * rnd() * 0.34) * (fought(x, z) ? 0.8 : 1.5), 0.02); } }
    if (F.stream) { // stones along the water's edge and standing in it
      for (let i = 0; i < 90 * less; i++) { const x = (rnd() - 0.5) * 260, side = rnd() < 0.5 ? -1 : 1, d = F.stream.half + (rnd() - 0.6) * 3; put('cobble', x, streamAt(x) + side * d, 0.16 + rnd() * rnd() * 0.75, 0.05); }
      // reeds, in stands, with gaps between them where the bank has been trodden down
      for (let b = 0; b < (plain ? 22 : 62); b++) { const x0 = (rnd() - 0.5) * 300, side = rnd() < 0.5 ? -1 : 1, long = 1.5 + rnd() * 5, many = (4 + rnd() * 10) * (plain ? 0.5 : 1); if (Math.abs(x0) < 60 && rnd() < 0.45) continue; for (let k = 0; k < many; k++) { const x = x0 + (rnd() - 0.5) * 2 * long; grow(REED, x, streamAt(x) + side * (F.stream.half - 0.5 + rnd() * 1.3), 0.7 + 0.45 * rnd()); } }
    }
    // dead wood, and the ferns and nettles under the trees
    const C = copses().filter(([x, z]) => !inTown(x, z, 20) && Math.hypot(x, z) < 170); if (C.length) {
      for (let i = 0; i < L.dead; i++) { const c = C[Math.floor(rnd() * C.length)], a = rnd() * 6.283, r = c[2] * (0.6 + rnd() * 0.6), x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r; if (fought(x, z) || wet(x, z, 4) || inTown(x, z)) continue; if (rnd() < 0.45) put('trunk', x, z, 3.2 + rnd() * 2.6, 0, 1.25); else put('stump', x, z, 1 + rnd() * 0.7); for (let k = 0; k < 4; k++) grow(rnd() < 0.6 ? FERN : NETTLE, x + (rnd() - 0.5) * 3, z + (rnd() - 0.5) * 3); }
    }
    for (let tries = 0; tries < LOTS * 3 && n < LOTS * L.much; tries++) {
      let x, z, k = pick(); const u = rnd();
      if (u < 0.3 && C.length) { const c = C[Math.floor(rnd() * C.length)], a = rnd() * 6.283, r = c[2] * Math.sqrt(rnd()) * 1.15; x = c[0] + Math.cos(a) * r; z = c[1] + Math.sin(a) * r; } else { const a = rnd() * 6.283, r = u < 0.55 ? 4 + Math.sqrt(rnd()) * 66 : 8 + Math.sqrt(rnd()) * 150; x = Math.cos(a) * r; z = Math.sin(a) * r + 10; }
      if (inTown(x, z) || road(x, z) && t || wet(x, z, 0.6)) continue; const open = fought(x, z); if (open && (k === THORN || (k === BROOM && rnd() < 0.4) || rnd() < 0.2)) continue;
      const c = coverAt(x, z); if (rnd() < c.dirt * 0.9) continue; if ((k === FERN || k === NETTLE) && rnd() < c.dry) k = L.grows.some((g) => g[0] === TUSSOCK) ? TUSSOCK : k;
      const clump = k === THORN ? 1 : 1 + Math.floor(rnd() * (open ? 3 : 6)); for (let i = 0; i < clump; i++) grow(k, x + (rnd() - 0.5) * 2.6, z + (rnd() - 0.5) * 2.6, (open && k !== TUSSOCK ? 0.72 : 1.1) * (i ? 0.6 + 0.4 * rnd() : 1));
    }
    under.count = patch.count = n; for (const a of [where, kind, under.instanceMatrix, under.instanceColor, patch.instanceMatrix]) a.needsUpdate = true;
    for (const o of Object.values(strewn)) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; o.visible = o.count > 0; }
  };
  group.spots = () => { const o = {}; for (const [id, k] of Object.entries(strewn)) o[id] = Array.from({ length: k.count }, (_, i) => { k.getMatrixAt(i, m); return [m.elements[12], m.elements[14]].map((v) => +v.toFixed(1)); }); SHEET.trees.forEach((t, k) => { o[t.name] = []; for (let i = 0; i < under.count; i++) if (kind.getX(i) === k) o[t.name].push([+where.getX(i).toFixed(1), +where.getZ(i).toFixed(1)]); }); return o; }; // (for looking at)
  return group;
}
