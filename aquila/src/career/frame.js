// How a woman's frame differs from the soldiers' skeleton that everybody in the career shares: her shoulders are nearer in and slope a little, and her neck is longer.
// Used where the bodies are laid (tools/lay-body.mjs), where the clothes are hung (tools/drape.mjs) and where she is put together (cast.js).
export const WOMAN = { in: 0.032, down: 0.014, neck: 0.013 };
/** Moves her upper arms in from where a soldier's are; whatever hangs from them follows. bone(name) gives an Object3D at rest. */
export function narrow(bone, THREE) {
  for (const [n, k] of [['upperarm_l', 1], ['upperarm_r', -1]]) {
    const b = bone(n), p = b.parent, d = new THREE.Vector3(-WOMAN.in * k, -WOMAN.down, 0), q = p.getWorldQuaternion(new THREE.Quaternion()).invert(), s = p.getWorldScale(new THREE.Vector3());
    b.position.add(d.applyQuaternion(q).divide(s)); b.updateMatrixWorld(true);
  }
}
