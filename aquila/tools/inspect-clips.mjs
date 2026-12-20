// Prints sword-tip trajectories for attack clips, and stride speeds for locomotion clips.
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
globalThis.self = globalThis;
const buf = fs.readFileSync('src/assets/soldier.glb');
const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
const bone = (n) => gltf.scene.getObjectByName(n);
const mixer = new THREE.AnimationMixer(gltf.scene);
const hand = bone('hand_r'), pelvis = bone('pelvis'), footL = bone('foot_l');
const f = (v) => v.toArray().map((n) => n.toFixed(2).padStart(5)).join(' ');
for (const name of process.argv.slice(2)) {
  const clip = gltf.animations.find((c) => c.name === name);
  mixer.stopAllAction(); const a = mixer.clipAction(clip); a.reset().play();
  console.log('==', name, clip.duration.toFixed(2) + 's');
  let prev = null; const dt = 1 / 30; let zmin = 1e9, zmax = -1e9;
  for (let t = 0; t <= clip.duration + 1e-6; t += dt) {
    mixer.setTime(t); gltf.scene.updateMatrixWorld(true);
    const h = hand.getWorldPosition(new THREE.Vector3());
    const tip = new THREE.Vector3(-0.03, 0.085, 0.55).applyMatrix4(hand.matrixWorld); // blade runs along the hand's local +Z
    const p = pelvis.getWorldPosition(new THREE.Vector3());
    const fz = footL.getWorldPosition(new THREE.Vector3()).z; zmin = Math.min(zmin, fz); zmax = Math.max(zmax, fz);
    const speed = prev ? tip.distanceTo(prev) / dt : 0; prev = tip.clone();
    if (!process.env.QUIET) console.log(t.toFixed(2), 'tip', f(tip), 'spd', speed.toFixed(1).padStart(5), 'hand', f(h), 'pelvis', f(p), '#'.repeat(Math.min(40, Math.round(speed * 2))));
  }
  console.log('  foot z travel', (zmax - zmin).toFixed(2), '=> stride speed ~', ((zmax - zmin) * 2 / clip.duration).toFixed(2), 'm/s');
}
