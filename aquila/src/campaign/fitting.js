// The player's own figure, turned about by hand, for the page about himself: the same man the battle draws. Loaded when the page is first opened.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { load } from '../bytes.js';
import { ASSETS } from '../assets.js';
import { loadRig } from '../soldier/body.js';
import { buildActionClips } from '../soldier/anim.js';
import { buildSoldierGeometry } from '../soldier/types.js';
import { makeFigure } from '../soldier/figure.js';
import { outfit, newHero } from './hero.js';

const W = 270, H = 440;
/** Returns { canvas, wear(hero), stop() }. He stands and breathes for as long as the canvas is on the page. */
export async function createFitting() {
  const canvas = document.createElement('canvas'); canvas.className = 'fitting'; canvas.title = 'Drag to turn him about';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 20);
  camera.position.set(0, 1.35, 5.4); camera.lookAt(0, 1.03, 0);
  const [rig, hdr] = await Promise.all([loadRig(), load(new RGBELoader().setDataType(THREE.FloatType), ASSETS.skyHdr)]);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(hdr).texture; scene.environmentIntensity = 0.75; hdr.dispose();
  const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.position.set(-2.6, 4.6, 4.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -1.3, right: 1.3, top: 1.6, bottom: -1.6, near: 1, far: 12 }); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.64, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a3c28, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
  let on = outfit(newHero());
  const man = await makeFigure(rig, 'centurion', { tints: { cloth: on.cloth, accent: on.accent, skin: 0xf0d6be }, face: 3, def: on.def }); scene.add(man);
  const mixer = new THREE.AnimationMixer(man); mixer.clipAction(buildActionClips(rig).stand).play();
  let yaw = 0.8, held = null, last = 0, going = false;
  canvas.onpointerdown = (e) => { held = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (held !== null) { yaw += (e.clientX - held) * 0.011; held = e.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => { held = null; };
  const frame = (t) => {
    if (!canvas.isConnected || !canvas.offsetParent) { going = false; return; } // (the page has been closed)
    requestAnimationFrame(frame);
    mixer.update(Math.min(0.05, (t - last) / 1000 || 0)); last = t; man.rotation.y = yaw;
    renderer.render(scene, camera);
  };
  return {
    canvas,
    wear(hero) {
      const o = outfit(hero), mesh = man.userData.mesh;
      if (o.key.slice(0, 4) !== on.key.slice(0, 4) || o.key[6] !== on.key[6]) { mesh.geometry.dispose(); mesh.geometry = buildSoldierGeometry(rig, 'centurion', { def: o.def }); mesh.material.userData.uniforms.tintAccent.value.set(o.accent); }
      on = o;
      if (!going) { going = true; requestAnimationFrame(frame); }
    },
  };
}
