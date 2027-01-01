// Trees and scrub around the field. Each is a card turned to the camera, showing the photograph (of eight taken
// round the real model, see tools/build-trees.mjs) nearest the side it is seen from, and lit by the field's own sun.
import { fromStream, sstep } from './shape.js';
import { PLOT, fromPlot, outside, plotHash, worked } from './country.js';
import * as THREE from 'three';
import { ASSETS } from '../assets.js';
import { BOUNCE, SNOW } from './bounce.js';
import SHEET from '../assets/trees.json';

const SCRUB = SHEET.trees.length - 1;
/** How much of each kind grows on each sort of ground; the last kind is scrub, which is planted by itself. */
const MIX = { meadow: [0.42, 0.3, 0.28], downs: [0.3, 0.3, 0.4], hillside: [0.2, 0.25, 0.55], woodland: [0.62, 0.28, 0.1], heath: [0.06, 0.2, 0.74] };

export async function loadTreeMaps() {
  const L = new THREE.TextureLoader();
  const [col, nor] = await Promise.all([ASSETS.treesCol, ASSETS.treesNor].map((f) => L.loadAsync(f)));
  col.colorSpace = THREE.SRGBColorSpace; col.anisotropy = nor.anisotropy = 4;
  return { col, nor };
}

/** shadow: for the picture the sun takes of them, in which each card faces the sun. sheet, cell: which sheet of pictures, and how many pixels across each is. */
export function cardMaterial(maps, wind, { shadow = false, sheet = SHEET, cell = 384, low = false } = {}) {
  const V = sheet.views, ROWS = sheet.trees.length;
  const mat = shadow ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: maps.col, alphaTest: 0.42, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: maps.col, normalMap: maps.nor, roughness: 0.9, metalness: 0, envMapIntensity: 0.75, alphaTest: 0.42, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => `card ${shadow} ${V} ${ROWS} ${cell} ${low}`; // (or one sheet would be cut up by the other's pattern)
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind; sh.uniforms.uBounce = BOUNCE; sh.uniforms.uSnow = SNOW;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 iTree; attribute float iKind; varying vec4 vPick; varying vec2 vCard; varying vec3 vRight, vToCam; varying float vFrom; uniform float uWind;`)
      .replace('#include <project_vertex>', `
        // iTree: where its foot is, and which way it faces; the instance's scale is the size of its card
        vec3 to = cameraPosition - iTree.xyz; to.y = 0.0; to = normalize(to + vec3(1e-4, 0.0, 0.0));
        vec3 rt = vec3(to.z, 0.0, -to.x);
        float size = instanceMatrix[0][0];
        // looked down upon, a picture taken from the side would be squashed flat: so it leans back from the eye, a low plant further than a tree
        vec3 down = normalize(cameraPosition - iTree.xyz); float steep = smoothstep(0.45, 0.85, down.y) * ${low ? '0.9' : '0.45'}; vec3 stem = normalize(mix(vec3(0.0, 1.0, 0.0), cross(down, rt), steep));
        vec3 wpos = iTree.xyz + rt * position.x * size + ${shadow ? 'vec3(0.0, position.y * size, 0.0)' : 'stem * position.y * size'}${shadow ? ' - to * size * 0.12' : ''};
        // the crown leans and comes back in the wind, each tree in its own time, the foot staying put
        float gust = uWind * 1.15 + iTree.x * 0.11 + iTree.z * 0.07;
        wpos.xz += vec2(0.8, 0.6) * (sin(gust) + 0.4 * sin(gust * 2.7 + 1.3) + 0.5) * 0.011 * size * position.y * position.y;
        float turn = fract((atan(to.x, to.z) - iTree.w) / 6.2831853 + 2.0) * ${V}.0;
        float a = floor(turn), k = smoothstep(0.4, 0.6, turn - a);
        vPick = vec4(a, mod(a + 1.0, ${V}.0), k, iKind); vCard = vec2(position.x + 0.5, position.y); vRight = rt; vToCam = to; vFrom = steep;
        vec4 mvPosition = viewMatrix * vec4(wpos, 1.0);
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(wpos, 1.0);');
    if (shadow) sh.vertexShader = sh.vertexShader.replace('#include <worldpos_vertex>', ''); // (its position is all that is wanted)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vPick; varying vec2 vCard; varying vec3 vRight, vToCam; varying float vFrom; uniform float uWind, uBounce, uSnow;
        vec2 cell(float v) { return vec2((v + clamp(vCard.x + sin(uWind * 2.3 + vCard.y * 21.0 + vCard.x * 9.0) * 0.0022 * vCard.y, 0.004, 0.996)) / ${V}.0, (${ROWS - 1}.0 - floor(vPick.w + 0.5) + clamp(vCard.y, 0.004, 0.996)) / ${ROWS}.0); }`)
      .replace('#include <map_fragment>', `
        vec2 px = vCard * ${cell}.0; float lod = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
        lod = clamp(lod - 0.9, 0.0, 5.0);
        vec4 leaf = mix(textureLod(map, cell(vPick.x), lod), textureLod(map, cell(vPick.y), lod), vPick.z);
        leaf.a *= 1.0 + lod * 0.22; // shrinking the picture thins the leaves; this keeps far crowns full
        diffuseColor *= leaf; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (1.0 + 1.5 * (1.0 - smoothstep(0.03, 0.2, dot(diffuseColor.rgb, vec3(0.33))))) * vec3(0.98, 1.0, 0.86), vFrom${low ? '' : ' * 0.6'}); // (from above one sees the upper side of its leaves, not the shade between them)`)
      .replace('#include <normal_fragment_maps>', `
        vec3 tn = mix(textureLod(normalMap, cell(vPick.x), max(0.0, lod - 1.0)).xyz, textureLod(normalMap, cell(vPick.y), max(0.0, lod - 1.0)).xyz, vPick.z) * 2.0 - 1.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) * vec3(1.06, 0.92, 0.72), uSnow * 0.7); // (winter has had the green out of it)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.54, 0.6), uSnow * (0.1 + 0.75 * smoothstep(-0.05, 0.6, tn.y)));
        normal = normalize((viewMatrix * vec4(vRight * tn.x + vec3(0.0, tn.y, 0.0) + vToCam * tn.z + vec3(0.0, 0.55 + vFrom, 0.0), 0.0)).xyz);`)
      // sunlight comes through leaves, so the shaded side of a crown is never black
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.5, 0.52, 0.34) * 0.75 * uBounce;\n#include <opaque_fragment>');
  };
  return mat;
}

/** The soft dark patch under a crown or bush, which seats it on the ground. */
export function shade() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(12,14,6,0.62)'); r.addColorStop(0.55, 'rgba(12,14,6,0.36)'); r.addColorStop(1, 'rgba(12,14,6,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/**
 * count: how many trees at most; F: the field's settings (see world.js); rng(seed) gives a random function.
 * The group's rebuild() plants them afresh for the field in use.
 */
export function makeTrees(maps, count, { F, heightAt, rng, wind, country = 0, wooded = () => 0 }) {
  const bushes = Math.round(count * 0.75), total = count + bushes + country;
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const where = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4), kind = new THREE.InstancedBufferAttribute(new Float32Array(total), 1);
  card.setAttribute('iTree', where); card.setAttribute('iKind', kind);
  const mesh = new THREE.InstancedMesh(card, cardMaterial(maps, wind), total); mesh.frustumCulled = false; if (country) { mesh.castShadow = true; mesh.customDepthMaterial = cardMaterial(maps, wind, { shadow: true }); }
  const patch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade(), total); patch.frustumCulled = false; patch.renderOrder = 1;
  const group = new THREE.Group(); group.add(patch, mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), n3 = new THREE.Vector3(), col = new THREE.Color();
  group.rebuild = () => {
    const rnd = rng(4242 + F.ox), t = F.town;
    const inTown = (x, z, pad) => { if (!t) return false; const d = (z - t.front) * t.side; return d > -75 && d < t.depth + 18 + pad && Math.abs(x) < (d > -14 ? t.half + 14 + pad : 9 + pad); };
    const lines = (x, z) => { if (!t?.besieged) return false; const d = (z - t.front) * t.side; return d < -110 && d > -164 && Math.abs(x) < 92; }; // (the besiegers have had every stick of it)
    const clear = (x, z) => !lines(x, z) && !(F.stream && fromStream(x, z) < F.stream.half + 3) && !(Math.abs(x) < 52 && z > -62 && z < 88) && !inTown(x, z, 0);
    const copses = [];
    for (let i = 0; i < 30; i++) { const a = rnd() * 6.28, r = 130 + rnd() * 230; copses.push([Math.cos(a) * r, Math.sin(a) * r, 12 + rnd() * 40]); }
    // woodland: the trees close in on both flanks and behind
    if (F.copses) for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, r = 78 + rnd() * 70; copses.push([Math.cos(a) * r * 1.05, Math.sin(a) * r, 14 + rnd() * 26]); }
    group.copses = copses.filter(([x, z]) => clear(x, z));
    const mix = MIX[F.kind] || MIX.meadow;
    let n = 0;
    const plant = (x, z, k, height) => {
      const y = heightAt(x, z), size = height * SHEET.trees[k].frame, v = (0.82 + rnd() * 0.32) * (k === SCRUB ? 0.78 : 0.86), warm = (rnd() - 0.5) * 0.14;
      where.setXYZW(n, x, y - (k === SCRUB ? 0.2 * height : 0.12), z, rnd() * 6.28); kind.setX(n, k);
      mesh.setMatrixAt(n, m.makeScale(size, size, size));
      mesh.setColorAt(n, col.setRGB(v * (1 + warm) * F.tint[0] * (k === SCRUB ? 1.55 : 1.75), v * F.tint[1] * (k === SCRUB ? 1.95 : 1.75), v * (1 - warm) * (k === SCRUB ? 0.75 : 0.95) * F.tint[2] * 1.75));
      n3.set(heightAt(x - 1, z) - heightAt(x + 1, z), 2, heightAt(x, z - 1) - heightAt(x, z + 1)).normalize();
      const w = height * (k === SCRUB ? 1.15 : 1.05);
      patch.setMatrixAt(n, m.compose(p.set(x, y + 0.05, z), q.setFromUnitVectors(up, n3), s.set(w, 1, w)));
      n++;
    };
    for (let tries = 0; tries < count * 4 && n < count; tries++) {
      const cp = copses[Math.floor(rnd() * copses.length)], a = rnd() * 6.28, r = Math.sqrt(rnd()) * cp[2];
      const x = cp[0] + Math.cos(a) * r, z = cp[1] + Math.sin(a) * r;
      if (!clear(x, z)) continue;
      let u = rnd(), k = 0; while (k < SCRUB - 1 && (u -= mix[k]) > 0) k++;
      const T = SHEET.trees[k]; plant(x, z, k, T.lo + rnd() * (T.hi - T.lo));
    }
    // scrub: thick about the copses' edges, and in ones and twos over the open ground beyond the fighting
    const trees = n, T = SHEET.trees[SCRUB];
    for (let tries = 0; tries < bushes * 4 && n < trees + bushes; tries++) {
      let x, z;
      if (rnd() < 0.62) { const cp = copses[Math.floor(rnd() * copses.length)], a = rnd() * 6.28, r = cp[2] * (0.7 + rnd() * 0.5); x = cp[0] + Math.cos(a) * r; z = cp[1] + Math.sin(a) * r; }
      else { const a = rnd() * 6.28, r = 58 + rnd() * 150; x = Math.cos(a) * r; z = Math.sin(a) * r + 12; }
      // (in clumps, a tall one and smaller ones leaning on it: a bush by itself looks from afar like a boulder)
      const h = T.lo + rnd() * rnd() * (T.hi - T.lo);
      for (let i = 0, more = Math.floor(rnd() * 4.4); i <= more && n < trees + bushes; i++) { const a = rnd() * 6.28, r = i ? h * (0.45 + rnd() * 0.65) : 0, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r; if (clear(bx, bz) && !inTown(bx, bz, 3)) plant(bx, bz, SCRUB, i ? h * (0.4 + rnd() * 0.45) : h); }
    }
    // the country beyond: hedges along the plots, with a tree in them here and there, and the near edges of the woods on the hills (see country.js)
    if (country && worked()) for (let row = -6; row <= 6; row++) for (let k = 0; k < 230 && n < total; k++) {
      const along = k % 2 === 0, u = (k / 230 - 0.5) * 700 + (rnd() - 0.5) * 3; let p;
      if (along) { if (plotHash(row + 3, Math.floor(u / 60) + 11) > 0.62) continue; p = [u, row * PLOT.deep + (rnd() - 0.5) * 1.6]; }
      else { const side = Math.floor(u / PLOT.wide), up = rnd(); if (plotHash(side + 19, row + 5) > 0.5) continue; p = [side * PLOT.wide - plotHash(row + 7, 3) * PLOT.wide + (rnd() - 0.5) * 1.6, (row + up) * PLOT.deep]; }
      const [x, z] = fromPlot(...p), r = Math.hypot(x, z); if (r > 330 || rnd() > outside(x, z) * (1.15 - r / 420) * (0.35 + worked() * 0.65)) continue;
      const tall = rnd() < 0.13, kk = tall ? Math.floor(rnd() * SCRUB) : SCRUB, K = SHEET.trees[kk]; plant(x, z, kk, tall ? K.lo + rnd() * (K.hi - K.lo) * 0.8 : K.lo + (0.35 + rnd() * 0.65) * (K.hi - K.lo) * 1.15);
    }
    for (let tries = 0; country && tries < country * 5 && n < total; tries++) {
      const a = rnd() * 6.28, r = 205 + Math.sqrt(rnd()) * 200, x = Math.cos(a) * r, z = Math.sin(a) * r; if (wooded(x, z) < 0.35 || !clear(x, z)) continue;
      const k = rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * (SCRUB - 1)), K = SHEET.trees[k]; plant(x, z, k, K.lo + rnd() * (K.hi - K.lo));
    }
    mesh.count = patch.count = n;
    for (const a of [where, kind, mesh.instanceMatrix, mesh.instanceColor, patch.instanceMatrix]) a.needsUpdate = true;
  };
  return group;
}

/** A few trees where they are wanted, for the career's scenes. list: {x, y, z, kind 0-3, height, tint}. */
export function plantTrees(maps, list, wind = { value: 0 }) {
  const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), n = list.length, where = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), kind = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), m = new THREE.Matrix4(), col = new THREE.Color();
  card.setAttribute('iTree', where); card.setAttribute('iKind', kind); const mesh = new THREE.InstancedMesh(card, cardMaterial(maps, wind), n), patch = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade(), n), group = new THREE.Group(); mesh.frustumCulled = patch.frustumCulled = false; patch.renderOrder = 1; group.add(patch, mesh);
  list.forEach((t, i) => { const size = t.height * SHEET.trees[t.kind].frame, v = t.tint ?? 1.2; where.setXYZW(i, t.x, (t.y || 0) - 0.05, t.z, i * 2.4); kind.setX(i, t.kind); mesh.setMatrixAt(i, m.makeScale(size, size, size)); mesh.setColorAt(i, col.setRGB(v, v, v * 0.95)); patch.setMatrixAt(i, m.makeScale(t.height, 1, t.height).setPosition(t.x, (t.y || 0) + 0.03, t.z)); });
  return group;
}
