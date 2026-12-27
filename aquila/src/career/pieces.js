// Furniture, statues and trophies that are models of their own (src/assets/pieces). A place under construction notes what it wants and where
// (see Site.piece); once it is built they are brought in here, every chair of a kind drawn at one go.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { load } from '../bytes.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FILES = import.meta.glob('../assets/pieces/*.glb', { query: '?url', import: 'default', eager: true }), held = new Map(), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** One of them, as parts [{ geometry, material, matrix }] standing on the ground with its middle at 0, and how big it is. */
function piece(name) {
  if (!held.has(name)) held.set(name, load(loader, FILES[`../assets/pieces/${name}.glb`]).then(({ scene }) => {
    scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scene, true), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), down = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z), parts = [];
    scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; m.name = 'piece:' + name; m.envMapIntensity = 1; for (const t of [m.map, m.normalMap, m.metalnessMap]) if (t) t.anisotropy = 4; parts.push({ geometry: o.geometry, material: m, matrix: down.clone().multiply(o.matrixWorld) }); }); return { parts, size };
  }));
  return held.get(name);
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S3 = new THREE.Vector3();
/** Brings in everything the place asked for. h, w, d: metres high, wide and deep; whichever are left out follow from the first that is given. */
export async function furnish(S) {
  const by = new Map(); for (const p of S.pieces) { if (!by.has(p.name)) by.set(p.name, []); by.get(p.name).push(p); } S.pieces.length = 0;
  await Promise.all([...by].map(async ([name, list]) => {
    const { parts, size } = await piece(name);
    for (const part of parts) { const m = new THREE.InstancedMesh(part.geometry, part.material, list.length); m.castShadow = m.receiveShadow = true; m.name = name;
      list.forEach((p, i) => { const k = p.h ? p.h / size.y : p.w ? p.w / size.x : p.d ? p.d / size.z : 1; S3.set(p.w ? p.w / size.x : k, p.h ? p.h / size.y : k, p.d ? p.d / size.z : p.w && p.h ? p.w / size.x : k); m.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.tilt || 0, p.ry || 0, 0, 'YXZ')), S3).multiply(part.matrix)); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); S.group.add(m); }
  }));
}
