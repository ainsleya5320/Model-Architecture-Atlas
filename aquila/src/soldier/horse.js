// The horse: a rigged, animated model (see CREDITS.md) prepared for the instanced crowd.
// Its facets are smoothed, its flat material colours become a coat that can be tinted per animal,
// and a saddle cloth is added. It shares the soldiers' material and animation texture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSETS } from '../assets.js';
import { MeshBuilder, TINT } from './meshbuilder.js';
import { tileUV } from './atlas.js';

export const HORSE_SCALE = 0.42; // model units to metres: about 1.54 m at the withers
/** Where the rider's hips go, in model units, and the bone they follow as the horse moves. */
export const SEAT = { y: 3.5, z: 0.22, bone: 'Torso2' };

// name -> { src, loop, speed (ground speed in m/s the stride matches), follow }
export const HORSE_ACTIONS = {
  hIdle: { src: 'Idle', loop: true, follow: SEAT.bone },
  hWalk: { src: 'Walk', loop: true, speed: 1.7, follow: SEAT.bone },
  hGallop: { src: 'Gallop', loop: true, speed: 8.2, follow: SEAT.bone },
  hDeath: { src: 'Death', follow: SEAT.bone },
  hHit: { src: 'Idle_HitReact1', follow: SEAT.bone },
  hRear: { src: 'Attack_Kick', follow: SEAT.bone },
};

/** [coat, mane] pairs, sRGB. */
export const COATS = [
  [0x7a4524, 0x191512], [0x5a3118, 0x14110f], [0x93552a, 0x6e3f1e], [0x3a2416, 0x100e0d],
  [0x262019, 0x0e0d0c], [0xa39d92, 0x4a4743], [0x9c7646, 0x1a1613], [0x6e3b1c, 0x15120f],
];

const GIRTH = 1.13; // the model is a little narrow through the barrel

// How each of the model's materials is treated: [shade, tint channel]
const PARTS = {
  Main: [1.5, TINT.skin], Main_Dark: [1.0, TINT.skin], Main_Light: [1.8, TINT.skin], Muzzle: [0.6, TINT.skin],
  Hair: [1.6, TINT.accent], Hooves: [0.22, TINT.none], Eye_White: [0.05, TINT.none], Eye_Black: [0.03, TINT.none],
};

export async function loadHorse(url = ASSETS.horse) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const meshes = [];
  gltf.scene.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const skeleton = meshes[0].skeleton, bones = skeleton.bones;
  const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

  // merge the primitives, remembering which material each vertex came from
  let n = 0, ni = 0;
  for (const m of meshes) { n += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
  const position = new Float32Array(n * 3), skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4), index = new Uint32Array(ni), part = [];
  let o = 0, oi = 0;
  for (const m of meshes) {
    const g = m.geometry, c = g.attributes.position.count, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    for (let i = 0; i < c; i++) {
      const j = o + i;
      position[j * 3] = P.getX(i) * GIRTH; position[j * 3 + 1] = P.getY(i); position[j * 3 + 2] = P.getZ(i);
      let sum = 0;
      for (let k = 0; k < 4; k++) { skinIndex[j * 4 + k] = SI.getComponent(i, k); skinWeight[j * 4 + k] = SW.getComponent(i, k); sum += skinWeight[j * 4 + k]; }
      if (sum > 0) for (let k = 0; k < 4; k++) skinWeight[j * 4 + k] /= sum;
      part.push(m.material.name);
    }
    for (let i = 0; i < g.index.count; i++) index[oi + i] = g.index.getX(i) + o;
    o += c; oi += g.index.count;
  }

  // The model is faceted: every face has its own vertices. Share normals (and coat shade) between
  // vertices at the same place so that it shades as a smooth animal.
  const key = (i) => Math.round(position[i * 3] * 500) + ',' + Math.round(position[i * 3 + 1] * 500) + ',' + Math.round(position[i * 3 + 2] * 500);
  const acc = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  const coat = (i) => PARTS[part[i]][1] === TINT.skin;
  for (let i = 0; i < n; i++) { const k = key(i); let e = acc.get(k); if (!e) acc.set(k, (e = { n: new THREE.Vector3(), shade: 0, count: 0 })); if (coat(i)) { e.shade += PARTS[part[i]][0]; e.count++; } }
  for (let t = 0; t < ni; t += 3) {
    a.fromArray(position, index[t] * 3); b.fromArray(position, index[t + 1] * 3); c.fromArray(position, index[t + 2] * 3);
    fn.subVectors(b, a).cross(c.sub(a)); // length = twice the area, so big faces count for more
    for (let k = 0; k < 3; k++) acc.get(key(index[t + k])).n.add(fn);
  }

  const rig = { scene: gltf.scene, skeleton, bones, boneIndex, clips: gltf.animations, body: { position, skinIndex, skinWeight, count: n } };
  const mb = new MeshBuilder(rig);
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), uv = [0, 0];
  for (let i = 0; i < n; i++) {
    const e = acc.get(key(i)), [shade, tint] = PARTS[part[i]];
    p.fromArray(position, i * 3); nn.copy(e.n).normalize();
    const s = coat(i) ? e.shade / e.count : shade;
    // the coat is the atlas's plain cloth tile at a fine scale: matt, with a little tooth up close
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z);
    if (ax >= ay && ax >= az) tileUV('cloth', p.z * 0.8, p.y * 0.8, uv); else if (ay >= az) tileUV('cloth', p.z * 0.8, p.x * 0.8, uv); else tileUV('cloth', p.x * 0.8, p.y * 0.8, uv);
    mb.vertex(p, nn, [uv[0], uv[1]], mb.bodyWeights(i), tint, [s, s, s].map((v) => v ** (1 / 2.2)));
  }
  for (let t = 0; t < ni; t++) mb.idx.push(index[t]);
  saddle(mb);
  const geometry = mb.toGeometry();
  geometry.boundingSphere.radius = 3.5; geometry.boundingSphere.center.set(0, 2.4, 0.5);
  const rest = bones[boneIndex[SEAT.bone]].getWorldPosition(new THREE.Vector3()).toArray();
  for (const a of Object.values(HORSE_ACTIONS)) a.rest = rest; // the seat bone's place when the horse stands square
  return { ...rig, geometry };
}

/** A saddle cloth in the rider's colours with a leather pad on top, wrapped over the barrel. */
function saddle(mb) {
  const P = mb.rig.body.position, n = mb.rig.body.count;
  // the back's outline at a given z: for each bearing from straight up, the furthest the body reaches
  const cy = 2.85;
  const radius = (z, ang) => {
    let best = 0;
    for (let i = 0; i < n; i++) {
      const dz = P[i * 3 + 2] - z; if (Math.abs(dz) > 0.3) continue;
      const x = P[i * 3], y = P[i * 3 + 1] - cy, r = Math.hypot(x, y); if (r < 0.2 || y < -0.5) continue;
      const d = Math.abs(Math.atan2(x, y) - ang); if (d < 0.22 && r > best) best = r;
    }
    return best || 0.55;
  };
  const sheet = (z0, z1, spread, lift, tile, tint, color, uvScale) => {
    const nz = 6, na = 12, base = mb.count, p = new THREE.Vector3(), nn = new THREE.Vector3();
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + ((z1 - z0) * iz) / nz;
      for (let ia = 0; ia <= na; ia++) {
        const ang = (ia / na - 0.5) * 2 * spread, r = radius(z, ang) + lift;
        p.set(Math.sin(ang) * r, cy + Math.cos(ang) * r, z); nn.set(Math.sin(ang), Math.cos(ang), 0);
        mb.vertex(p, nn, tileUV(tile, (ia / na) * uvScale[0], (iz / nz) * uvScale[1]), mb.nearestWeights(p), tint, color);
      }
    }
    for (let iz = 0; iz < nz; iz++) for (let ia = 0; ia < na; ia++) { const q = base + iz * (na + 1) + ia; mb.quad(q, q + 1, q + na + 2, q + na + 1); }
  };
  sheet(-0.8, 1.0, 1.7, 0.035, 'cloth', TINT.cloth, [1, 1, 1], [2, 2]);
  sheet(-0.28, 0.72, 0.62, 0.065, 'leather', TINT.none, [1.25, 1.2, 1.15], [1, 1]);
}

const RIDER_HIP = 0.9; // how far above his own origin a seated rider's seat is

/**
 * Where a rider sits on a horse drawn at (y, yaw) with the given clip and time: fills out.x/y/z with
 * the offset from the horse's position. C is the bake's clip table, k the horse's scale.
 */
export function seatOffset(C, clip, frame, yaw, k, riderScale, out) {
  const tr = C[clip].track;
  const ty = tr ? tr[frame * 3 + 1] - C[clip].rest[1] : 0, tz = tr ? tr[frame * 3 + 2] - C[clip].rest[2] : 0;
  const fwd = (SEAT.z + tz) * k;
  out.x = Math.sin(yaw) * fwd; out.z = Math.cos(yaw) * fwd;
  out.y = (SEAT.y + ty) * k - RIDER_HIP * riderScale;
  return out;
}
