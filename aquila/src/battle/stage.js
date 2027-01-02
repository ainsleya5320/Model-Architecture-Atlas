// The 3D battlefield as a reusable stage: loaded once, then handed one battle at a time.
import { BEATING, Bluster, CHEER, JEER } from '../game/bluster.js';
import { sight, loft } from './bow.js';
import { battleOutcome, bestUnit } from './scenario.js';
import { settings, onSettings, openSettings } from '../settings.js';
import * as THREE from 'three';
import { Fire } from '../world/fire.js';
import { Dust } from '../world/dust.js';
import { Crows } from '../world/crows.js';
import { WEATHER } from '../world/weather.js';
import { Banners } from './banners.js';
import { Pins, poised } from './pins.js';
import { Lamps } from '../world/lamps.js';
import { LANCE } from './lance.js';
import { lanceClips } from '../soldier/lancework.js';
import { LANCE as SHAFT } from '../soldier/kit.js';
import { HDR, EXPOSURE, tracked } from '../render/chunks.js';
import { Post } from '../render/post.js';
import { FRONT } from '../world/rain.js';
import { createWorld, heightAt, coverAt, TERRAINS } from '../world/world.js';
import { FROST } from '../world/bounce.js';
import { loadRig } from '../soldier/body.js';
import { loadMoves } from '../soldier/moves.js';
import { ASSETS } from '../assets.js';
import { shadeGround } from '../world/shade.js';
import { loadSoldierMaps, lidded, CLEAR } from '../soldier/material.js';
import { FACES } from '../soldier/atlas.js';
import { gapAt } from './rampart.js';
import { outOf } from './houses.js';
import { Marks } from './marks.js';
import { HerdArt, dressed } from './herdart.js';
import { loadElephant, elephantClips } from '../soldier/elephant.js';
import { Jolts } from './jolt.js';
import { Repertoire, Elbows, fallOf, EASE } from './repertoire.js';
import { Poise } from './poise.js';
import { Lens } from '../game/lens.js';
import { Opening, Staging, closing, clearest } from '../game/opening.js';
import { Hands, UPRIGHT } from './hands.js';
import { buildActionClips, bakeAnimations, plainClips, clipRow, clipFrame, BOWMAN, OWN } from '../soldier/anim.js';
import { CARRY, STOW, LEVEL } from '../soldier/labour.js';
import { waits } from '../soldier/waiting.js';
import { does, theirs, whose, first } from './names.js';
import { Strays } from './strays.js';
import { loadHorse, HORSE_ACTIONS, HORSE_SCALE, COATS, seatOffset } from '../soldier/horse.js';
import { arrowParts } from '../soldier/archery.js';
import { Crowd } from '../soldier/crowd.js';
import { TYPES, MODELS, buildSoldierGeometry } from '../soldier/types.js';
import { SKILLS, SLOTS, newHero, outfit, worth, TREE } from '../campaign/hero.js';
import { SPEECHES } from './speech.js';
import { makeFigure } from '../soldier/figure.js';
import { TEAM, ORDERS, GROUPS } from './sim.js';
import { Input } from '../game/input.js';
import { PlayerView } from '../game/player.js';
import { vaultClips } from '../soldier/vault.js';
import { Hud } from '../game/hud.js';
import { Tips } from '../game/tips.js';
import { Command } from '../game/command.js';
import { BattleAudio } from '../game/audio.js';
import { PHONE, say, sharpness } from '../phone.js';
import { Pace, Meter } from '../game/pace.js';
import { Touch } from '../game/touch.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const AUTO = params.has('auto'); // test mode: no pointer lock, starts at once
const STEP = 1 / 60, LONGEST = 1 / 28; // seconds the battle moves on at a time, when nobody is looking; and the most it may at once
const LOW = (params.get('q') || settings.quality) === 'low';
/** How each of the player's companions turns out: mounted, and on foot. */
const MATES = { ferox: ['veteran', 'veteran'], labeo: ['chief_civ', 'chief_civ'], varenus: ['eques', 'legionary'], dagomar: ['horseman', 'noble'], bostar: ['rider', 'auxiliary'] };
const DEFAULT_LOOK = [
  { cloth: [0x8a2a22, 0x92302a, 0x7e2620, 0x8d2c1e], accent: [0x7d2a22], bearer: 'aquilifer', faces: [0, 1, 2, 2, 3, 3, 5, 6, 7, 7] },
  { cloth: [0x6b7a4a, 0x7a5a3a, 0x4a5a70, 0x8a7a55, 0x6a4a3a, 0x9a8a70, 0x5a6a5a, 0x7a4038], accent: [0x9a4a3a, 0x4a6a8a, 0xb09050, 0x5a7a4a, 0xa8a090, 0x70402c], bearer: 'standard_gaul', models: { cavalry: ['horseman', 'horseman_b'], lighthorse: ['horseman_b'], archer: ['archer_gaul', 'archer_gaul_b'] }, faces: [0, 1, 3, 4, 4, 4, 5, 6, 6] },
];
const SKIN = [0xf6dfca, 0xeed2b8, 0xe2c0a2, 0xf0d6be], FAIR = [0xfff2e6, 0xf8e4d4, 0xf2dccb]; // men of the south, and of the north
const ANY_FACE = Array.from({ length: FACES }, (_, i) => i); // a look may name its own mix of faces (see tools/build-faces.mjs for who is who)
const LOOSE = 1; // the reins lie knotted on the horse's neck. Always, so far: every rider has a sword in one hand and a shield in the other (0 would run them to his left hand)
const GROUP_LABEL = { all: 'All troops', foot: 'Infantry', bows: 'Archers', horse: 'Cavalry' };
const lin = (hex, v = 1) => { const c = new THREE.Color(hex); return [c.r * v, c.g * v, c.b * v]; };
const horseOf = (h) => ({ skin: lin(h.coat), accent: lin(h.mane), cloth: lin(h.cloth), face: h.marks ?? 0 });
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

export async function createStage() {
  const canvas = $('view'), overlay = $('overlay');
  const status = (text, frac) => { $('status').textContent = text; $('progress').firstElementChild.style.width = Math.round(frac * 100) + '%'; };
  overlay.hidden = false; canvas.hidden = false;
  $('progress').style.display = ''; $('status').style.display = ''; $('help').style.display = 'none'; $('begin').style.display = 'none'; $('leave').style.display = 'none';
  $('overlaySub').textContent = 'Marching to the field'; $('fine').textContent = ''; $('tally')?.remove();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !HDR, powerPreference: 'high-performance', preserveDrawingBuffer: AUTO });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true;
  const MOST = 3.7e6; // the full pipeline keeps several copies of the picture: no more than this many pixels, however big the screen
  let pixelRatio = PHONE ? sharpness(window.innerWidth, window.innerHeight) : Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.5);
  let part = 1; // how much of that the picture is drawn with, when the machine is slow (see game/pace.js)
  const camera = new THREE.PerspectiveCamera(58, 1, 0.15, 1600);
  function resize() {
    if (PHONE) pixelRatio = Math.min(pixelRatio, sharpness(window.innerWidth, window.innerHeight)); // (as sharp as a small screen needs: see phone.js)
    renderer.setPixelRatio(HDR ? Math.min(pixelRatio, Math.max(0.75, Math.sqrt(MOST / (window.innerWidth * window.innerHeight)))) : pixelRatio * part);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  status('Surveying the ground…', 0.1); await nextFrame();
  const world = await createWorld(renderer, { grass: LOW ? 30000 : 70000, shadowSize: LOW ? 1024 : 2048 });
  const post = HDR ? new Post(renderer, { sun: world.sunDir }) : null; // from light to picture; without it the scene is drawn straight to the screen
  if (post) { FRONT.tDepth.value = post.depth.value; FRONT.uFar.value = 1; onSettings((s) => { post.blur = s.blur; }); } // (test: fine=0.67)
  status('Mustering the cohorts…', 0.45); await nextFrame();
  const [rig, maps, horse, elephant, moves] = await Promise.all([loadRig(), loadSoldierMaps(), loadHorse(), loadElephant(), loadMoves(ASSETS.moves), Crowd.ready()]); rig.moves = moves;
  const clips = buildActionClips(rig);
  status('Drilling…', 0.6); await nextFrame();
  const spears = lanceClips(rig, clips); // the player's, and what the ranks need of it
  const ranks = { ...clips }; for (const n of OWN) delete ranks[n];
  const bake = bakeAnimations(rig, { ...ranks, x_carry: spears.x_carry, x_couch: spears.x_couch }, [{ rig: horse, clips: plainClips(horse, HORSE_ACTIONS) }, { rig: elephant, clips: elephantClips() }]);
  status('Issuing arms…', 0.75); await nextFrame();
  const crowd = new Crowd(rig, maps, bake, { horse: { capacity: 260, geometry: horse.geometry, hide: true }, elephant: { capacity: 48, geometry: elephant.geometry, hide: 'elephant', big: 5 }, ...Object.fromEntries(Object.keys(TYPES).map((t) => [t, t === 'mahout' ? 48 : t === 'crewman' ? 96 : t === 'centurion' || t.startsWith('chief') ? 12 : TYPES[t].standard ? 24 : settings.quality === 'low' ? 420 : 640])) });
  world.scene.add(crowd.group); crowd.shadows(renderer, world.sun, world.far);
  // What a slow machine gives up, a rung at a time: first dots, each way so much of what the screen has, and then other things (0 none, 3 the most).
  const RUNGS = post ? [[1, 0], [0.88, 0], [0.77, 0], [0.67, 0], [0.58, 1], [0.5, 2], [0.5, 3]] : [[1, 0], [0.88, 0], [0.78, 1], [0.68, 2], [0.6, 3]], AMPLE = 1.7e6; // (AMPLE: so many dots any machine that is not yet known may begin with)
  let paced = null; // (the watcher itself, once there is one)
  const useRung = (i, more = 1) => { // (more: so many times the dots each way, while he aims: see pace.js)
    const less = RUNGS[i][1], k = post ? Math.min(1, RUNGS[i][0] * more) : RUNGS[i][0]; world.ease(less); if (paced) paced.drawn = k; crowd.thrift = Math.min(2, less);
    if (post) { post.fine(k); post.ease(Math.max(0, less - 1)); FRONT.uPart.value = k; } else if (part !== k) { part = k; resize(); }
  };
  const seen = renderer.getDrawingBufferSize(new THREE.Vector2()), pace = new Pace({ rungs: RUNGS.map(([k, less]) => k * k * (1 - less * 0.08)), first: post ? Math.max(0, RUNGS.findIndex(([k]) => k * k * seen.x * seen.y <= AMPLE)) : 0, about: `${LOW ? 'low' : 'high'} ${seen.x} ${seen.y}`, gl: AUTO && !params.has('pace') ? null : renderer.getContext(), set: useRung }); paced = pace; pace.drawn = RUNGS[pace.at][0];
  if (AUTO && !params.has('pace')) { RUNGS[0][0] = +params.get('fine') || 1; RUNGS[0][1] = +params.get('less') || 0; useRung(0); } // (test: fine=0.67, less=2)
  const meter = new Meter(); onSettings((s) => { pace.sharp = s.pace === 'sharp'; meter.on = s.meter; });
  let worn = outfit(newHero()), myHorse = horseOf(worn.horse);
  const figure = await makeFigure(rig, 'centurion', { tints: { cloth: worn.cloth, accent: worn.accent, skin: 0xf0d6be }, face: 3, def: worn.def });
  let myFace = null; // which face he chose in a career, if this is one: the nearest of the soldiers' heads to it, and his colouring
  const FACE_OF = [0, 3, 4, 7, 3, 0, 4, 7], DARK = new Set([3, 7]);
  /** Puts the player into what he owns: his figure is made afresh when any of it has changed since the last battle. */
  const dress = (o) => {
    if (o.key === worn.key) return;
    const mesh = figure.userData.mesh, u = mesh.material.userData.uniforms; mesh.geometry.dispose();
    mesh.geometry = buildSoldierGeometry(rig, 'centurion', { def: o.def });
    u.tintCloth.value.set(o.cloth); u.tintAccent.value.set(o.accent); myHorse = horseOf(o.horse); worn = o;
  };
  world.scene.add(figure);
  const view = new PlayerView(figure, { ...clips, ...vaultClips(rig, clips), ...spears });

  // javelins, in flight and stuck in the turf: one instanced mesh
  const JAVELINS = 1100;
  const javelins = (() => {
    const shaft = new THREE.CylinderGeometry(0.011, 0.013, 1.5, 5).rotateX(Math.PI / 2), shank = new THREE.CylinderGeometry(0.004, 0.008, 0.55, 4).rotateX(Math.PI / 2).translate(0, 0, 1.0);
    const paint = (g, r, gr, b) => { const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = gr; c[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g.toNonIndexed(); };
    const parts = [paint(shaft, 0.17, 0.105, 0.052), paint(shank, 0.13, 0.13, 0.14)], geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const n = parts.reduce((s, g) => s + g.attributes[k].count, 0), arr = new Float32Array(n * 3); let o = 0; for (const g of parts) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } geo.setAttribute(k, new THREE.BufferAttribute(arr, 3)); }
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 }), JAVELINS);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
    world.scene.add(mesh);
    return tracked(mesh);
  })();
  // torches: a stick with its head bound in pitch and rag; the flame is drawn by world/fire.js
  const TORCHES = 260;
  const torches = (() => {
    const paint = (g, r, gr, b) => { const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = r; c[i + 1] = gr; c[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g.toNonIndexed(); };
    const parts = [paint(new THREE.CylinderGeometry(0.019, 0.014, 0.62, 6).rotateX(Math.PI / 2).translate(0, 0, 0.13), 0.12, 0.08, 0.045), paint(new THREE.CylinderGeometry(0.033, 0.026, 0.15, 7).rotateX(Math.PI / 2).translate(0, 0, 0.44), 0.025, 0.02, 0.016)], geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const n = parts.reduce((s, g) => s + g.attributes[k].count, 0), arr = new Float32Array(n * 3); let o = 0; for (const g of parts) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } geo.setAttribute(k, new THREE.BufferAttribute(arr, 3)); }
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), TORCHES); mesh.frustumCulled = false; mesh.count = 0; world.scene.add(mesh); return tracked(mesh);
  })();
  // his cavalry spear, slung on the off side of the saddle whenever it is not in his hand
  const slung = (() => {
    const g = new THREE.Group(), add = (geo, color, metalness, roughness) => { const m = new THREE.Mesh(geo.rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color, metalness, roughness })); m.castShadow = true; g.add(m); };
    const L = SHAFT.fore + SHAFT.aft; add(new THREE.CylinderGeometry(0.0125, 0.0165, L, 8), 0x5f4429, 0, 0.7); add(new THREE.ConeGeometry(0.022, 0.34, 4).scale(1, 1, 0.35).translate(0, L / 2 + 0.2, 0), 0x8b8d90, 0.9, 0.35); add(new THREE.ConeGeometry(0.018, 0.17, 8).rotateX(Math.PI).translate(0, -L / 2 - 0.08, 0), 0x8a6a34, 0.9, 0.4);
    add(new THREE.CylinderGeometry(0.027, 0.03, 0.34, 8, 1, true).translate(0, -0.25, 0), 0x2f2016, 0, 0.9);
    g.visible = false; world.scene.add(g); return g;
  })();
  // arrows likewise; drawn stouter than life at a distance so that a volley can be seen at all
  const ARROWS = 1300;
  const arrows = (() => {
    const shade = { wood: [0.4, 0.29, 0.17], steel: [0.25, 0.25, 0.27], cloth: [0.44, 0.39, 0.31] }, parts = arrowParts().map((p) => ({ g: (p.tile === 'cloth' ? p.geometry.scale(0.6, 0.6, 1) : p.geometry.scale(2.2, 2.2, 1)).toNonIndexed(), c: shade[p.tile] })); // stout shaft, modest fletching
    const count = parts.reduce((s, p) => s + p.g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
    let o = 0;
    for (const { g, c } of parts) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); for (let i = 0; i < g.attributes.position.count; i++) col.set(c, o + i * 3); o += g.attributes.position.array.length; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { // near to, the shafts and heads go down to their true thickness
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.xy *= mix(color.r < 0.42 ? 0.42 : 0.5, 1.0, smoothstep(2.0, 24.0, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz)));`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, ARROWS);
    mesh.frustumCulled = false; mesh.count = 0;
    world.scene.add(mesh);
    return tracked(mesh);
  })();
  // stones pitched down from the walls
  const FOLK = ['slinger', 'mahout', 'slinger_b'], tunics = [[1.05, 0.98, 0.86], [0.8, 0.62, 0.5], [0.72, 0.74, 0.7], [1, 0.86, 0.6], [0.62, 0.5, 0.44]].map((cloth, i) => ({ cloth, accent: [0.5, 0.36, 0.24], skin: [[1, 1, 1], [0.86, 0.8, 0.76], [0.94, 0.9, 0.86]][i % 3], face: i % 4 })); // the men on the roofs of a town
  const STONES = 240;
  const stones = (() => {
    const g = new THREE.IcosahedronGeometry(0.17, 1), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = 0.85 + 0.3 * Math.abs(Math.sin(P.getX(i) * 91 + P.getY(i) * 57 + P.getZ(i) * 33)); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k * 0.8, P.getZ(i) * k); }
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x7a6f60, roughness: 1, flatShading: true }), STONES);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
    world.scene.add(mesh);
    return tracked(mesh);
  })();
  // tiles off the roofs: whole ones on their way down, and what is left of them on the ground
  const TILES = 190;
  const tiles = (() => {
    const g = new THREE.BoxGeometry(0.36, 0.035, 0.5, 4, 1, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) - P.getX(i) ** 2 * 2.6);
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x9c5232, roughness: 0.95 }), TILES); mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
    world.scene.add(mesh); return tracked(mesh);
  })();
  const fire = new Fire(), lamps = new Lamps(), dust = new Dust(), crows = new Crows(), pins = new Pins(rig, bake), banners = new Banners(rig, maps, world.scene, pins, heightAt), marks = new Marks(), hands = new Hands(); dust.cloud.ground = world.heightAt;
  const herdart = new HerdArt({ crowd, bake, beast: elephant, pins, ground: heightAt });
  const onGround = (a) => a.y < heightAt(a.x, a.z) + 0.6; // and not up on a wall
  /** A number between 0 and 1 that belongs to this man, for telling him from his neighbour. */
  const own = (id, k) => { const v = Math.sin(id * 91.7 + k * 47.3) * 9341.7; return v - Math.floor(v); };
  world.scene.add(fire.group, dust.group, crows.mesh);
  const jm = new THREE.Matrix4(), jq = new THREE.Quaternion(), je = new THREE.Euler(0, 0, 0, 'YXZ'), jp = new THREE.Vector3(), js = new THREE.Vector3(1, 1, 1);
  const flying = new THREE.Vector3(1.25, 1.25, 1.2), fast = new THREE.Vector3(1, 1, 1), heavy = new THREE.Vector3(2.6, 2.6, 1.7), shot = new THREE.Vector3(0.34, 0.34, 0.34), boulder = new THREE.Vector3(1.7, 1.9, 1.7), shard = new THREE.Vector3(); // (a sling's shot is drawn several times its size, or nobody would know what had hit him)
  const rubble = [], shards = []; // stones lying where they fell, and bits of tile
  function drawJavelins() {
    let n = 0, k = 0;
    // how far a missile has come since it was last drawn
    const flown = (mesh, i, m) => { const w = m.drawn; if (w) { mesh.moved(i, m.x - w[0], m.y - w[1], m.z - w[2]); w[0] = m.x; w[1] = m.y; w[2] = m.z; } else { mesh.moved(i, m.vx / 60, m.vy / 60, m.vz / 60); m.drawn = [m.x, m.y, m.z]; } };
    const put = (x, y, z, yaw, pitch) => { if (n >= JAVELINS) return; je.set(pitch, yaw, 0); jq.setFromEuler(je); jp.set(x, y, z); jm.compose(jp, jq, js); javelins.setMatrixAt(n, jm); javelins.moved(n++); };
    const arrow = (x, y, z, yaw, pitch, scale) => { if (k >= ARROWS) return; je.set(pitch, yaw, 0); jq.setFromEuler(je); jp.set(x, y, z); jm.compose(jp, jq, scale); arrows.setMatrixAt(k, jm); arrows.moved(k++); };
    let r = 0, l = 0;
    for (const m of battle.missiles) {
      if (m.rock) { if (r < STONES) { je.set(m.t * 2.6 + m.spin, m.spin, 0); jq.setFromEuler(je); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, boulder); stones.setMatrixAt(r, jm); flown(stones, r++, m); } continue; }
      if (m.stone || m.pot) { if (r < STONES) { je.set(m.t * 5 + m.spin, m.spin, 0); jq.setFromEuler(je); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, js); stones.setMatrixAt(r, jm); flown(stones, r++, m); } continue; }
      const yaw = Math.atan2(m.vx, m.vz), pitch = Math.atan2(-m.vy, Math.hypot(m.vx, m.vz));
      if (m.tile) { if (l < TILES) { je.set(m.t * 9 + m.spin, m.spin, m.t * 4); jq.setFromEuler(je); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, js); tiles.setMatrixAt(l, jm); flown(tiles, l++, m); } continue; }
      if (m.lead) { if (r < STONES) { jq.identity(); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, shot); stones.setMatrixAt(r, jm); flown(stones, r++, m); } continue; }
      if (m.arrow || m.bolt) { arrow(m.x, m.y, m.z, yaw, pitch, m.bolt ? heavy : flying); flown(arrows, k - 1, m); } else { put(m.x, m.y, m.z, yaw, pitch); flown(javelins, n - 1, m); }
    }
    for (let i = 0; i < rubble.length && r < STONES; i++) { const m = rubble[i]; je.set(m.a, m.b, 0); jq.setFromEuler(je); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, m.big ? boulder : js); stones.setMatrixAt(r, jm); stones.moved(r++); }
    for (let i = 0; i < shards.length && l < TILES; i++) { const m = shards[i]; je.set(m.tip, m.turn, 0); jq.setFromEuler(je); jp.set(m.x, m.y, m.z); jm.compose(jp, jq, shard.set(m.w, 1, m.l)); tiles.setMatrixAt(l, jm); tiles.moved(l++); }
    for (const s of battle.stuck) {
      if (!s.arrow) {
        // no two of them stand alike: most are in by the point, at whatever angle they came or sagging since; one that struck flat has skidded and lies in the grass
        const h = Math.sin(s.x * 91.7 + s.z * 47.3) * 9341.7, f = h - Math.floor(h), e = (f * 7.31) % 1;
        if (f < 0.24 && onGround(s)) { const yaw = s.yaw + (e - 0.5) * 1.9, dx = Math.sin(yaw), dz = Math.cos(yaw), a = heightAt(s.x - dx * 0.75, s.z - dz * 0.75), b = heightAt(s.x + dx * 1.2, s.z + dz * 1.2); put(s.x, a + (b - a) * 0.385 + 0.045, s.z, yaw, -Math.atan2(b - a, 1.95)); continue; }
        const lean = !onGround(s) ? s.pitch : Math.max(0.42, Math.min(1.25, s.pitch * 0.6 + 0.25 + e * 0.55)), back = 1.27 - 0.1 - f * 0.22, c = Math.cos(lean), yaw = s.yaw + (f - 0.62) * 0.5;
        put(s.x - Math.sin(yaw) * c * back, s.y + Math.sin(lean) * back, s.z - Math.cos(yaw) * c * back, yaw, lean); continue;
      }
      // an arrow is modelled from its nock: set it back along its line so that only the head is buried
      const pitch = Math.max(0.45, s.pitch), back = 0.74, c = Math.cos(pitch);
      arrow(s.x - Math.sin(s.yaw) * c * back, s.y + Math.sin(pitch) * back, s.z - Math.cos(s.yaw) * c * back, s.yaw, pitch, fast);
    }
    for (let i = 0; i < pins.used.arrow && k < ARROWS; i++) { arrows.setMatrixAt(k, pins.out.arrow[i]); arrows.moved(k++); }
    for (let i = 0; i < pins.used.javelin && n < JAVELINS; i++) { javelins.setMatrixAt(n, pins.out.javelin[i]); javelins.moved(n++); }
    stones.count = r; stones.instanceMatrix.needsUpdate = true; tiles.count = l; tiles.instanceMatrix.needsUpdate = true;
    javelins.count = n; javelins.instanceMatrix.needsUpdate = true;
    { const u = Math.min(TORCHES, pins.used.torch); for (let i = 0; i < u; i++) { torches.setMatrixAt(i, pins.out.torch[i]); torches.moved(i); } torches.count = u; torches.instanceMatrix.needsUpdate = true; }
    arrows.count = k; arrows.instanceMatrix.needsUpdate = true;
  }
  /** By night: torches on poles along the wall, and by the lines of two armies that have found each other in the dark. */
  let watch_ = []; const gaze = new THREE.Vector3();
  function lightUp() {
    watch_ = []; const W = battle.weather; fire.smoke.mat.uniforms.lit.value = W.night ? 0.13 : Math.min(1, 0.55 + 0.1 * W.sun); dust.shade(W.night ? 0.16 : 1); crows.begin(W); fallen.t = fallen.dead = 0; post?.dark(W.night ? 1 : 0); if (!W.night) return;
    const put = (x, z, up, long) => { const y = battle.surface(x, z) + up; watch_.push({ x, y, z, yaw: own(x * 3.1, 2) * 6.28, long }); };
    const t = battle.town, R = battle.rampart;
    if (R) for (let x = -R.half + 5; x < R.half; x += 11.5) { if (Math.abs(x) < R.gate + 5 || R.gaps.some((g) => Math.abs(x - g.x) < g.half + 2) || R.blocks.some((b) => Math.abs(x - b.x) < b.hw + 1)) continue; put(x, t.front + t.side * (R.d1 - 0.2), 2.15, 3.2); }
    if (R) for (const x of [-R.gate - 2.4, R.gate + 2.4]) put(x, t.front + t.side * (R.d1 + 3), 2.4, 3.4);
    const by = new Map(); for (const u of battle.units) { const s = u.team, l = by.get(s) || by.set(s, { z: 0, n: 0 }).get(s); if (R && s === battle.home) continue; l.z += u.cz ?? u.anchor.z; l.n++; }
    for (const { z, n } of by.values()) if (n) for (const x of [-52, -31, -11, 11, 31, 52]) put(x + own(x, 5) * 5, z / n + (own(x, 6) - 0.5) * 7, 1.75, 2.7);
  }
  /** Burning arrows and pots, and whatever engine has caught. */
  function drawFire(dt) {
    const W = battle.weather, t = battle.town, eye = camera.position; lamps.begin((W.lit ?? 0.15) * 5);
    if (dt > 0) fire.spilt(dt);
    for (const P of fire.pools) { const left = 1 - P.t / P.life; lamps.at(P.x, P.y + 0.4, P.z, (P.rate ? 0.6 : 1.7) * Math.min(1, left * 2), P.rate ? 7 : 11, P.life); if (P.rate) pins.stick(P.x - Math.sin(P.yaw) * 0.42, P.y + 0.02, P.z - Math.cos(P.yaw) * 0.42, P.yaw, 0); }
    for (let i = 0, H = pins.heads; i < H.length; i += 4) { const far = Math.hypot(H[i] - eye.x, H[i + 2] - eye.z) > 55; if (dt > 0) fire.torch('t' + H[i + 3], H[i], H[i + 1], H[i + 2], dt, far); lamps.at(H[i], H[i + 1], H[i + 2], 1, 11, H[i + 3]); }
    for (const T of watch_) { pins.stick(T.x, T.y - (T.long ? 0.5 * T.long : 0.5), T.z, T.yaw, -1.53, T.long || 1); if (dt > 0) fire.torch(T, T.x, T.y, T.z, dt, Math.hypot(T.x - eye.x, T.z - eye.z) > 55); lamps.at(T.x, T.y, T.z, 1.15, 12, T.yaw * 9); }
    for (const m of battle.missiles) if (m.fire) lamps.at(m.x, m.y, m.z, 0.7, 7, 3);
    if (t?.fires) for (const f of t.fires) lamps.at(f.x, f.y + 0.5, f.z, f.hot ? 1.5 : 1, f.hot ? 11 : 9, f.x);
    if (dt > 0) for (const m of battle.missiles) if (m.fire) for (let k = fire.count('m', 45, dt) || (Math.random() < 0.5 ? 1 : 0); k > 0; k--) fire.trail(m);
    if (battle.rampart && dt > 0) {
      const t = battle.town;
      if (t.fires?.length) fire.hearths(t.fires, dt);
      [...battle.rampart.engines, ...battle.rampart.throwers].forEach((E, i) => {
        const z = t.front + t.side * E.d, y = heightAt(E.x, z), h = E.kind === 'onager' ? 1.9 : E.kind === 'ram' ? 2.8 : battle.rampart.H + 1.2; fire.engine(E, i, E.x, y, z, h, dt); burnt(E, y, z, h);
        const k = E.burnt ? Math.max(0.15, 0.8 - (E.burn - 14) * 0.03) : E.burning ? 0.35 + 0.65 * Math.min(1, E.burn / 4) : 0; if (k) dust.plume('e' + i, E.x, y + h * 0.8, z, k, dt, 1.1, 5);
      });
      (t.blazes || []).forEach((b, i) => { const k = Math.min(1, (battle.time - b.at) / 28); if (k > 0) { lamps.at(b.x, b.y + b.h + 1, b.z, 9 * k, 34, i); fire.roof(b, i, k, dt); dust.plume('b' + i, b.x, b.y + b.h + 1, b.z, k, dt, Math.min(b.hw, 3)); } });
    }
    { const at = camera.getWorldDirection(gaze), n = 62 / Math.max(0.35, Math.hypot(at.x, at.z)); lamps.lay({ x: eye.x + at.x * n, z: eye.z + at.z * n }, battle.time, dt || 1); } // (what he is looking at)
    fire.tick(dt * calm, camera, post ? post.tall : renderer.domElement.height);
  }
  /** What a burning engine throws on the men and the wall about it. */
  function burnt(E, y, z, h) {
    const k = E.burnt ? 2.4 : E.burning ? 3 + 5 * Math.min(1, E.burn / 4) : E.heat > 0.05 ? 1.8 * E.heat : 0; if (k) lamps.at(E.x, y + h * 0.75, z, k, 12 + 2.6 * k, E.x);
  }
  /** The birds, which look to where the dead lie thickest. */
  function drawCrows(dt) {
    if (dt > 0 && (fallen.t -= dt) < 0) { fallen.t = 1; let n = 0, x = 0, z = 0; for (const a of battle.agents) if (a.dead) { n++; x += a.x; z += a.z; } fallen.dead = n; if (n) { fallen.mx = x / n; fallen.mz = z / n; } if (n > 2 || chargeAnnounced) crows.rise(world.copses?.() || []); }
    fallen.over = !!battle.result; crows.tick(dt * calm, fallen);
  }
  const fallen = { t: 0, dead: 0, mx: 0, mz: 0, over: false };
  /** Dust behind whoever is running or riding near enough to see, thicker where the ground is bare. */
  function drawDust(dt) {
    if (dt > 0) {
      dust.light(world);
      for (const a of battle.agents) {
        if (a.gone || a.dead || a.climb > 0) continue;
        if (a.target && !a.target.dead && !a.mounted && a.y < heightAt(a.x, a.z) + 1 && Math.random() < dt * 0.24 && Math.hypot(a.target.x - a.x, a.target.z - a.z) < 3 && Math.hypot(a.x - camera.position.x, a.z - camera.position.z) < 130) dust.pall(a.x, a.y, a.z, dust.yields(coverAt(a.x, a.z)));
        const v = Math.abs(a.speed || 0), w = battle.ground?.w ? battle.ground.depth(a.x, a.z) : 0;
        if (a.beast) { const away = Math.hypot(a.x - camera.position.x, a.z - camera.position.z); if (away < 130) herdart.feet(a, (x, y, z) => { if (w > 0.06) { dust.splash(x, a.y + w, z, 0, 0, 1.6); audio.splash(x, z, 1.4); } else dust.tramp(x, y, z, Math.sin(a.yaw), Math.cos(a.yaw), v, dust.yields(coverAt(x, z)), away); if (!skipping && audio.clips.stomp) audio.play('stomp', x, z, 0.35 + 0.16 * Math.min(5, v), { gapMs: 45 }); }); continue; }
        if (v < (a.mounted ? 2.4 : 2.6) && !(v > 0.7 && w > 0.1)) continue;
        const far = Math.hypot(a.x - camera.position.x, a.z - camera.position.z); if (far > 110 || a.y > heightAt(a.x, a.z) + 1) continue;
        const sx = Math.sin(a.yaw), sz = Math.cos(a.yaw);
        if (w > 0.06) { if (Math.random() < dt * (a.mounted ? 2.2 * v : 3.6)) { dust.splash(a.x, a.y + w, a.z, sx * v, sz * v, a.mounted ? 1 : 0.45); if (Math.random() < 0.5) audio.splash(a.x, a.z, a.mounted ? 1 : 0.5); } continue; }
        if (a.mounted) hoofDust(a.id, a, a.hAnim, a.hT, sx, sz, v, far);
        else if (far < 45 && Math.random() < dt * 2.6) dust.foot(a.x, a.y, a.z, sx, sz, v, dust.yields(coverAt(a.x, a.z)));
      }
      for (const h of strays.list) if (!h.gone && h.speed > 2.4) { const far = Math.hypot(h.x - camera.position.x, h.z - camera.position.z); if (far < 110) hoofDust(h.id, h, h.hAnim, h.hT, Math.sin(h.yaw), Math.cos(h.yaw), h.speed, far); }
      const h = battle.player.horse; if (h && !battle.player.mounted && !h.dead && h.speed > 2.4) hoofDust(-1, h, h.hAnim, h.hT, Math.sin(h.yaw), Math.cos(h.yaw), h.speed, Math.hypot(h.x - camera.position.x, h.z - camera.position.z));
    }
    dust.tick(dt * calm, camera, post ? post.tall : renderer.domElement.height, 0.6 * (battle.weather.wind || 1));
  }
  function hoofDust(key, a, gait, t, sx, sz, v, far) {
    const c = bake.clips[gait]; if (!c) return; const u = t / c.duration; dust.hooves(key, gait, u - Math.floor(u), a.x, a.y ?? heightAt(a.x, a.z), a.z, sx, sz, v, dust.yields(coverAt(a.x, a.z)), far);
  }
  /** What a blow or a missile leaves behind it. */
  /** The body goes the way it is struck: a cut from the right takes him to the left of the man who made it, a thrust drives him straight back. */
  const LEFTWARD = { slash: 0.95, backhand: -0.95 };
  function jolt(e) {
    const { a, b } = e; if (!a || !b) return; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const hand = !e.missile && !e.arrow && e.type !== 'impact' && e.type !== 'bash' ? LEFTWARD[e.kind || a.kind] || 0 : 0, ox = dx * (1 - 0.45 * Math.abs(hand)) + dz * hand, oz = dz * (1 - 0.45 * Math.abs(hand)) - dx * hand; // (across, as seen by whoever struck)
    const y = b.y + (b.mounted ? 1.9 : 1.2);
    if (e.type === 'wound') { const k = e.arrow ? 0.4 : Math.min(1.15, 0.45 + e.dmg / 55); jolts.hit(b, ox, oz, k, hand * 0.5); if (b === battle.player) lens.knock(input.yaw, ox, oz, 0.5 + k * 0.6); else if (a === battle.player && !e.missile) lens.knock(input.yaw, ox, oz, 0.22); }
    else if (e.type === 'block' || e.type === 'guardbreak') { const k = e.type === 'block' ? 0.34 : 0.85; jolts.hit(b, dx, dz, k); if (!e.missile) { jolts.hit(a, -dx, -dz, 0.26); dust.chips(b.x - dx * 0.42, y, b.z - dz * 0.42, -dx, -dz, e.type === 'block' ? 4 : 9, false); } if (b === battle.player) lens.knock(input.yaw, ox, oz, 0.3 + k * 0.4); else if (a === battle.player && !e.missile) lens.knock(input.yaw, -ox, -oz, 0.3); }
    else if (e.type === 'parry') { jolts.hit(a, -dx * 0.5 + dz * 0.9, -dz * 0.5 - dx * 0.9, 0.7, 0.6); dust.chips(b.x - dx * 0.5, y + 0.15, b.z - dz * 0.5, -dx, -dz, 9, true); if (b === battle.player) lens.knock(input.yaw, -ox, -oz, 0.35); }
    else if (e.type === 'bash') { jolts.hit(b, dx, dz, e.held ? 0.5 : 1.1); dust.chips(b.x - dx * 0.4, y, b.z - dz * 0.4, -dx, -dz, 4, false); if (a === battle.player) lens.knock(input.yaw, -dx, -dz, 0.6); }
    else if (e.type === 'impact' && b.hp > 0) { jolts.hit(b, Math.sin(a.yaw), Math.cos(a.yaw), 1.2 * (e.power || 0.5)); if (b === battle.player) lens.knock(input.yaw, Math.sin(a.yaw), Math.cos(a.yaw), 1.4); }
    else if (e.type === 'death' && b.sx === undefined && !b.mounted) jolts.fell(b, ox, oz, (e.cause === 'arrow' ? 0.12 : 0.22 + 0.3 * own(b.id, 34)) * (a === battle.player ? 1.5 : 1));
  }
  function mark(e) {
    if (e.b.beast) { if (e.missile && !e.lead) herdart.stick(e.b, e.arrow ? 'arrow' : 'javelin', e.a); const b = e.b, dx = e.a ? b.x - e.a.x : 0, dz = e.a ? b.z - e.a.z : 1, d = Math.hypot(dx, dz) || 1; if (e.type === 'wound' && !skipping && d < 90) dust.wound(b.x - (dx / d) * Math.min(0.85, d), b.y + (e.missile ? 2.1 : 1.35), b.z - (dz / d) * Math.min(0.85, d), dx / d, dz / d, Math.min(1, e.dmg / 40)); return; }
    const b = e.b, near = !skipping && (b.x - camera.position.x) ** 2 + (b.z - camera.position.z) ** 2 < 900;
    if (e.missile && !e.lead && e.kind !== 'overhead' && !(e.type === 'wound' && !e.arrow && b.hp > 0)) pins.add(b.id, b === battle.player ? 'centurion' : models[b.id], e.arrow ? 'arrow' : 'javelin', e.type === 'block' ? 'shield' : e.side === 'front' ? 'front' : 'rear'); // (a javelin that does not kill is pulled out)
    if (near) jolt(e);
    if (e.type === 'wound' && near) { const dx = e.a ? b.x - e.a.x : e.dx || 0, dz = e.a ? b.z - e.a.z : e.dz || 0, // (a bolt-thrower that nobody we know is working has no man behind it: the bolt says which way it flew)
       d = Math.hypot(dx, dz) || 1; dust.wound(b.x - dx / d * 0.15, b.y + (b.mounted ? 1.9 : 1.2), b.z - dz / d * 0.15, dx / d, dz / d, Math.min(1, e.dmg / 50)); }
  }
  const timing = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, { duration: c.duration, ...(c.userData.hit ? { hit: c.userData.hit, chamber: c.userData.chamber } : {}), ...(c.userData.speed ? { speed: c.userData.speed } : {}) }]));
  status('', 1);

  const hud = new Hud();
  const audio = new BattleAudio(), tips = new Tips();
  const input = new Input(canvas);
  const command = new Command({ camera, scene: world.scene, input, hud, heightAt }), pad = PHONE ? new Touch({ input, hud, command }) : null;
  /** Opens the ranks of whoever is listening, or closes them. */
  function openOrder() {
    const up = command.on && command.picked(), { n, on, near } = battle.openRanks(up && up.length ? up : null, command.on ? 'all' : group);
    hud.fireT = 0;
    if (n >= 0) hud.say(near && !n ? 'Not with the enemy so close!' : !n ? 'Only foot in the line can open their ranks.' : on ? 'Open order! Let it fall between you.' : 'Close up! Shoulder to shoulder.');
  }
  command.onChip = (chip) => { const o = ORDERS.find((k) => hud.orders[k] === chip); if (o) command.order(o); else if (chip === hud.ranks) openOrder(); else if (chip === hud.rally) battle.input.rally = true; else if (chip === hud.groupEl) nextGroup(); };
  function nextGroup() { if (groups.length > 2) { group = groups[(groups.indexOf(group) + 1) % groups.length]; hud.setGroup(group, GROUP_LABEL[group]); } if (command.on) command.pick(group); }
  let lullSaid = false, lullAt = -99, ladderSaid = false, engineSaid = false, ramSaid = false, shovedSaid = false, boltSaid = false, rockSaid = false, tileSaid = false, gapSaid = false, harrySaid = false, wallHint = 0;
  let battle = null, tints = [], models = [], coats = [], group = 'all', groups = ['all'], arrowsAnnounced = false, overSaid = null, horseSaid = -99, spitSaid = -99, shiverSaid = -99, horseWarned = false, camLift = 0, camAside = 0, camLance = 0, camBow = 0, fovNow = 58, leans = new Float32Array(0), looks = new Float32Array(0), joy = new Float32Array(0), joyT = new Float32Array(0), joyHow = new Uint8Array(0), sets = new Float32Array(0), mode = 'idle', acc = 0, shake = 0, resultTimer = 0, orbit = 0, opts = null, done = null, running = false, chargeAnnounced = false, volleyAnnounced = false;
  let seed = +(params.get('seed') || 0) || (Date.now() % 100000), skipping = false;

  /** Test helper: drives the player at the nearest enemy and swings. */
  function bot() {
    const p = battle.player, I = battle.input;
    if (params.has('duel') && battle.time > +params.get('duel') && !battle.duel.done && !battle.duel.phase) battle.duel.call();
    let best = null, bd = 1e9;
    for (const a of battle.agents) if (a.team !== p.team && !a.dead && !a.gone) { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } }
    if (battle.duel.on) { best = battle.chief; bd = (best.x - p.x) ** 2 + (best.z - p.z) ** 2; }
    else if (!best || bd > (params.has('couch') ? 70 : 14) ** 2) { I.mx = I.mz = 0; I.attack = I.block = false; return; }
    const d = Math.sqrt(bd), yaw = Math.atan2(best.x - p.x, best.z - p.z);
    input.yaw = I.aim = yaw;
    I.mx = d > 1.4 ? Math.sin(yaw) : 0; I.mz = d > 1.4 ? Math.cos(yaw) : 0; I.sprint = d > 8;
    if (p.mounted) { const off = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)); I.turn = Math.max(-1, Math.min(1, -off * 2)); const pace = d > 14 ? 9.4 : d > 2.2 ? 6.2 : 0; I.fwd = p.rein < pace - 0.4 ? 1 : p.rein > pace + 0.4 ? -1 : 0; }
    if (params.has('couch') && p.mounted) { I.attack = p.lance && d < 40; I.attackDir = params.get('couch') === 'over' ? 'overhead' : 'thrust'; I.block = false; I.fwd = p.rein < 9.4 ? 1 : 0; return; } // test: rides them down with the spear
    const phase = (battle.time % 2.4) / 2.4;
    I.attack = d < 2.2 && phase < 0.3; I.attackDir = ['slash', 'thrust', 'overhead', 'backhand'][Math.floor(battle.time / 2.4) % 4];
    I.block = d < 3 && phase > 0.6; I.blockDir = 'left';
  }

  /** What the report says of the standards. */
  const polesSaid = ({ mine, lost }) => {
    const list = (l) => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0], own = mine.filter((x) => x.hand), men = mine.filter((x) => !x.hand), say = [];
    if (own.length) say.push(`You took ${own.length > 1 ? 'the standards' : 'the standard'} of ${list(own.map((x) => `the ${theirs(x)}`))} with your own hand.`);
    if (men.length) say.push(`Your men ${own.length ? 'have' : 'took'} ${men.length > 1 ? 'the standards' : 'the standard'} of ${list(men.map((x) => `the ${theirs(x)}`))}${own.length ? ' too' : ''}.`);
    if (lost.length) say.push(`${list(lost.map((x) => x.name))} ${lost.length > 1 ? 'have lost their standards' : does(lost[0], 'has lost its standard', 'have lost their standard')}.`);
    return say.length ? `<p class="poles">${say.join(' ')}</p>` : '';
  };

  function showOverlay(kind) {
    overlay.hidden = false;
    $('progress').style.display = 'none'; $('status').style.display = 'none';
    const sub = $('overlaySub'), btn = $('begin'), fine = $('fine'), help = $('help'), leave = $('leave');
    $('tally')?.remove(); $('words')?.remove(); overlay.firstElementChild.classList.remove('report'); overlay.classList.remove('after'); const head = overlay.querySelector('h1'); head.textContent = 'AQUILA'; head.className = '';
    if (kind === 'start') offerWords(btn);
    btn.style.display = ''; leave.style.display = 'none'; $('options').style.display = kind === 'start' || kind === 'pause' ? '' : 'none';
    if (kind === 'start') { sub.textContent = opts.intro?.sub || 'A field battle'; fine.textContent = [opts.intro?.fine, battle.weather.says || (battle.heavy.deep > 0.25 ? 'Snow lies on the field: nobody runs far in it, and a horse least of all.' : '')].filter(Boolean).join(' '); btn.textContent = 'Take the field'; help.style.display = ''; }
    else if (kind === 'pause') {
      sub.textContent = 'Paused'; btn.textContent = 'Return to the field'; help.style.display = ''; fine.textContent = '';
      leave.style.display = ''; leave.textContent = opts.withdraw || 'Quit the field';
    } else {
      const p = battle.player, scale = battle.scale || 1, dead = (t) => Math.round(battle.agents.filter((a) => a.team === t && a.dead && a !== p).length * scale);
      head.textContent = kind === 'victory' ? 'Victory' : battle.withdrawn ? 'Withdrawn' : 'Defeat'; head.className = kind === 'victory' ? 'won' : 'lost'; overlay.classList.add('after');
      sub.textContent = `${opts.intro?.sub || 'A field battle'} · ${kind === 'victory' ? 'the enemy is broken' : battle.withdrawn ? 'you quit the field' : 'your line has broken'}`;
      help.style.display = 'none';
      const tally = document.createElement('div'); tally.id = 'tally'; tally.className = 'tally';
      const best = bestUnit(battle), of = (n) => Math.round(n * scale), side = (t) => `<table><caption>${battle.sides[t]}<b>${dead(t)} dead</b></caption><tr><th></th><th>Went in</th><th>Fell</th><th>Killed</th></tr>${battle.units.filter((u) => u.team === t && !u.mates).map((u) => `<tr${u === best ? ' class="best"' : ''}><td>${u.name}${u.routed ? ' <i>broke</i>' : ''}</td><td>${of(u.start)}</td><td>${of(u.agents.filter((a) => a.dead).length)}</td><td>${of(u.kills || 0)}</td></tr>`).join('')}</table>`;
      tally.innerHTML = `<div class="sides">${side(TEAM.ROME)}${side(TEAM.GAUL)}</div><p>${p.kills ? `You killed ${p.kills} with your own hand.` : 'You drew no blood yourself.'}${p.dead ? ' You were carried from the field.' : ''}${kind === 'victory' ? ((n) => (n ? ` ${n} of them ${n > 1 ? 'are prisoners' : 'is a prisoner'}${battle.pursuit.slain ? `, not counting the ${battle.pursuit.slain} you killed on their knees` : ''}.` : ''))(battleOutcome(battle).taken) : ''}${best ? ` The day belongs to ${best.name}.` : ''}</p>${polesSaid(battle.standards.tally(kind === 'victory'))}${battle.units.some((u) => u.mates) ? `<p class="beside">Beside you: ${battle.units.find((u) => u.mates).agents.map((a) => `${a.name} killed ${a.kills || 'nobody'}${a.dead ? ' and was carried off' : ''}`).join(', ')}.</p>` : ''}`;
      overlay.firstElementChild.classList.add('report'); btn.before(tally);
      btn.textContent = opts.exit || 'Leave the field'; fine.textContent = '';
    }
    btn.disabled = false;
  }
  /** What he might say to them, on the card before the battle. He need not say anything. */
  let words = null, talk = null, yieldSaid = false, oursSaid = -99;
  const caption = document.createElement('div'); caption.id = 'caption'; caption.hidden = true; $('hud').parentNode.insertBefore(caption, overlay);
  const chaseEl = document.createElement('div'); let chaseText = ''; chaseEl.id = 'chase'; chaseEl.hidden = true; if (PHONE) chaseEl.addEventListener('pointerdown', (e) => { e.preventDefault(); input.pressed.push('Enter'); }); $('hud').append(chaseEl); // how the chase is going
  function offerWords(btn) {
    words = null; const said = opts.hero?.said, box = document.createElement('div'); box.id = 'words';
    box.innerHTML = `<h2>Say something to your men?</h2><div class="picks">${battle.speech.offers().map((id) => { const S = SPEECHES[id]; return `<button type="button" data-say="${id}"><b>${S.name}</b><small>${said === id ? 'They heard this one last time, and it will not go down so well. ' : ''}${S.told}</small></button>`; }).join('')}</div>`;
    box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; words = words === b.dataset.say ? null : b.dataset.say; for (const x of box.querySelectorAll('button')) x.classList.toggle('on', x.dataset.say === words); };
    btn.before(box);
  }
  /** He turns to them and says it: the view comes round to his face, with the army behind him, until he has done or the player clicks. */
  const LINE = 2.7, takes = (i) => { const d = audio.length(talk.id, i); return d ? d + 0.45 : LINE; }; // (as long as it takes to say)
  function speak(id) { if (!SPEECHES[id] || battle.player.dead) return; talk = { id, t: 0, i: -1, lines: SPEECHES[id].says, yaw: input.yaw }; input.strike = false; hud.el.classList.add('talk'); }
  function hush() {
    if (!talk) return; if (talk.i < talk.lines.length - 1 || talk.t < talk.next) audio.event({ type: 'hush' }, battle); const { id, yaw } = talk; talk = null; caption.hidden = true; hud.el.classList.remove('talk'); input.yaw = yaw; input.pitch = 0.2; input.strike = false;
    battle.speech.give(id, opts.hero?.said === id); if (opts.hero) opts.hero.said = id;
  }
  function talking(dt) {
    talk.t += dt; if (talk.next === undefined) talk.next = 0; const i = talk.t >= talk.next ? talk.i + 1 : talk.i;
    if (i !== talk.i && i < talk.lines.length) { talk.i = i; caption.textContent = talk.lines[i]; caption.hidden = false; caption.classList.remove('on'); void caption.offsetWidth; caption.classList.add('on'); audio.event({ type: 'line', id: talk.id, i }, battle); talk.next = talk.t + takes(i); }
    if (i >= talk.lines.length || (talk.t > 0.5 && input.strike)) hush();
  }
  function finish() {
    running = false; mode = 'idle'; meter.hide(); world.calm(); staging.clear();
    audio.quiet();
    input.unlock();
    overlay.hidden = true; hud.show(false); canvas.hidden = true;
    const b = battle, d = done; done = null;
    d?.(b);
  }
  $('begin').addEventListener('click', () => {
    if (mode === 'result') return finish();
    if (mode !== 'ready' && mode !== 'pause') return;
    const first = mode === 'ready';
    mode = 'play'; overlay.hidden = true; hud.show(true);
    input.lock();
    const ready = audio.unlock(), begun = () => { audio.begin(battle); if (words) { speak(words); words = null; } if (battle.player.mounted) hud.say(say('You are mounted. Hold W to let the horse out, S to rein in. E to get down.', 'You are mounted. Push the stick up to let the horse out, down to rein in, and to the side to turn.')); };
    const drawUp = () => { if (!command.deploy(begun)) ready.then(begun); }; // (men on a wall have their places already)
    if (first && settings.openings) open(drawUp); else if (first) drawUp();
  });
  $('options').addEventListener('click', openSettings);
  $('leave').addEventListener('click', () => {
    if (mode !== 'pause') return;
    battle.withdraw(); handleEvents(); resultTimer = 0;
    mode = 'result'; showOverlay('defeat');
  });
  input.onLockChange = (locked) => { if (!locked && mode === 'play' && !AUTO) { mode = 'pause'; showOverlay('pause'); } };

  /** The looks at the field before a battle, and the one after it. */
  const staging = new Staging(); let opening = null, ending = null, still = 0;
  function open(then) {
    const css = getComputedStyle(hud.el), of = (k) => css.getPropertyValue(k).trim(), title = (opts.intro?.sub || 'A field battle');
    hud.el.classList.add('talk'); input.strike = false;
    opening = new Opening({ battle, name: title, line: [opts.intro?.when, WEATHER[world.field.weather]?.label].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()), colours: [of('--rome'), of('--gaul')], ground: (x, z) => Math.max(heightAt(x, z), battle.ground?.w ? battle.ground.depth(x, z) + heightAt(x, z) : -99), staging, then: () => { opening = null; hud.el.classList.remove('talk'); post?.focus(); post?.cut?.(); input.strike = false; input.pressed.length = 0; then(); } });
  }
  function close() {
    const won = battle.result === 'victory', p = battle.player, n = Math.round(p.kills);
    ending = { t: 0, won, swing: clearest(battle, p, input.yaw, p.mounted ? 5.4 : 3.3) }; resultTimer = 6.4; if (p.mounted) p.rein = 0; input.strike = false; hud.el.classList.add('talk'); chaseEl.hidden = true;
    staging.bars(true); staging.say(won ? 'Victory' : 'Defeat', won ? (p.dead ? 'Your men have won the field without you.' : n > 11 ? 'They will be talking about you for years.' : 'The field is yours.') : p.dead ? 'You did not see the end of it.' : 'The line is gone, and the day with it.', 'end', won ? 'var(--gold)' : '#c2604c');
    if (settings.slow) { calmTo = 0.45; calmT = 2.2; }
  }
  /** While nothing has begun yet, men and horses still shift and breathe. */
  function breathe(dt) { still += dt; for (const a of battle.agents) if (!a.dead && !a.gone) { a.animT += dt; if (a.mounted) a.hT += dt; } const h = battle.player.horse; if (h && !battle.player.mounted && !h.dead) h.hT += dt; }

  /** What has become of his spear. */
  let tiltSaid = false; const ridden = new Set();
  /** What the player ought to be told about his bow. */
  function bowSaid(e) {
    if (skipping) return; const A = battle.archer;
    if (e.what === 'none') hud.say('You have no arrows left.'); else if (e.what === 'spent') hud.say('That was your last arrow.', 'bad');
    else if (e.what === 'duel') hud.say('Not against a man who has come out to fight you hand to hand.');
    else if (e.what === 'tired') hud.say('Your arm gives out. Loose sooner, or get your breath first.');
    else if (e.what === 'side') hud.say('You cannot shoot to your right from the saddle. Turn the horse, or shoot to the left, ahead or behind.');
    else if (e.what === 'nofire') hud.say('You have no fire arrows left.'); else if (e.what === 'lit') hud.say(`Fire arrows: ${A.pitch} left.`); else if (e.what === 'unlit') hud.say('Plain arrows.');
    else if (e.what === 'gate') hud.landed('burning in the gate'); else if (e.what === 'burns') hud.landed('burning in it');
  }
  function lanceSaid(e) {
    if (skipping) return;
    if (e.what === 'struck' || e.what === 'turned') { // a trooper's: only worth a word if it was meant for him
      if (e.b !== battle.player) return;
      shake = Math.min(1, shake + 0.35 * e.power); hud.landed(e.what === 'turned' ? 'spear turned aside' : 'a spear past your shield');
      if (e.what === 'struck' && !tiltSaid) { tiltSaid = true; hud.say('Their horse carry spears too. Face him and raise your shield, or get out of his line.'); } return; }
    if (e.what === 'foot') hud.say('The spear is for the saddle. On foot you have your sword.'); else if (e.what === 'none') hud.say('You have no spears left.');
    else if (e.what === 'snapped') hud.say(e.left > 0 ? `Your spear has snapped. ${e.left === 1 ? 'One' : e.left} left${say(': X to take it up.', ' to take up.')}` : 'Your last spear has snapped.', e.left > 0 ? '' : 'bad');
    else if (e.what === 'home' || e.what === 'held') { shake = Math.min(1, shake + 0.22 + 0.3 * e.power); }
  }
  /** Tells the player what his own blow came to. */
  const WHERE = { front: '', flank: ' in the side', rear: ' in the back' };
  let stops = 0, skulled = null;
  function mine(e) {
    const p = battle.player;
    if (skipping || p.dead || e.a !== p || e.b === p) return;
    if (e.type === 'wound') { skulled = e.head ? e.b : null; if (e.b.hp > 0) hud.landed(e.head ? 'on the helmet' : (e.arrow ? 'arrow home' : e.missile ? 'pilum home' : 'wounded') + (WHERE[e.side] || '')); if (!e.missile) shake = Math.min(1, shake + 0.12); }
    else if (e.type === 'death') { hud.landed(e.cause === 'impact' ? 'ridden down' : e.cause === 'lance' ? 'run through' : skulled === e.b ? 'through the head' : e.cause === 'arrow' ? 'shot down' : 'felled', 'felled'); shake = Math.min(1, shake + 0.1); }
    else if (e.type === 'guardbreak') hud.landed('guard beaten down');
    else if (e.type === 'parry') hud.landed('turned aside', 'stopped');
    else if (e.type === 'bash') { hud.landed(e.braced ? 'he stood his ground' : e.held ? 'the horse stands firm' : 'staggered', e.held ? 'stopped' : ''); shake = Math.min(1, shake + 0.3); }
    else if (e.type === 'block') {
      hud.landed(e.missile ? (e.arrow ? 'in his shield' : 'pilum in his shield') : e.stale ? 'he was ready for that' : 'on his shield', 'stopped');
      if (e.missile) return;
      shake = Math.min(1, shake + 0.12);
      if (++stops === 2) hud.say(`His shield is in the way. Space ${p.mounted ? 'puts your horse at him' : 'barges it aside'}; or cut from another side.`);
    }
  }
  /** Reddens the edge of the view on the side the player has been hit from. */
  function hurtFrom(e) { if (!skipping) hud.hurt((e.a ? Math.atan2(e.a.x - e.b.x, e.a.z - e.b.z) : Math.atan2(-(e.dx || 0), -(e.dz || 0))) * -1 + input.yaw, e.dmg / 60); }

  // Once the player is down: the unit whose fight he watches, and whether the battle is being hurried on.
  let watch = null, hurry = false, downT = 0;
  function watchNext() {
    const live = battle.units.filter((u) => u.team === TEAM.ROME && u.alive > 0 && !u.routed);
    const u = live.length ? live[(live.indexOf(watch?.u) + 1) % live.length] : null;
    watch = u && { u, x: watch?.x ?? battle.player.x, y: watch?.y ?? battle.player.y, z: watch?.z ?? battle.player.z };
    input.yaw = u ? u.facing : input.yaw; input.pitch = 0.3;
  }

  /** Men with nobody left to fight throw up their arms: joyT is when each of them leaves off. */
  function gladden(team, x, z, within, secs) {
    for (const a of battle.agents) {
      if (a.team !== team || a.dead || a.gone || a.routing || Math.hypot(a.x - x, a.z - z) > within) continue;
      joyT[a.id] = Math.max(joyT[a.id], battle.time + secs * (0.6 + 0.6 * own(a.id, 3))); joyHow[a.id] = CHEER;
    }
  }
  /** Before the lines meet, some of the men of a unit beat their shields or call names (see game/bluster.js). */
  const bluster = new Bluster(), noise = {
    start(u, how, secs, share) {
      for (const a of u.agents) if (!a.dead && !a.gone && !a.bearer && !(a.climb > 0) && own(a.id + Math.floor(battle.time), 17) < share && joyT[a.id] < battle.time) { joyT[a.id] = battle.time + secs * (how === BEATING ? 1 : 0.5 + 0.5 * own(a.id, 3)); joyHow[a.id] = how; }
      audio.bluster(u, how === BEATING);
    },
    beat: (u, k) => audio.shields(u, k),
  };

  /** Single combat between the lines (see challenge.js): what is said of it, and the two armies looking on. */
  let barredSaid = -9;
  function duelling(e) {
    const C = battle.chief, name = C?.name, all = (team, secs) => gladden(team, 0, 0, 1e9, secs), us = TEAM.ROME, them = TEAM.GAUL;
    const say = {
      called: [`${name} rides out between the lines and shouts for you by name. G to answer him.`, 'bad'], accepted: [`${name} comes out to meet you. Go to him: both armies are standing back.`, 'good'], taken: ['You will meet him. Both armies stand back.', 'good'],
      refused: [`You call ${name} out in front of everybody. He finds that he is needed elsewhere.`, 'good'], begin: [`You and ${name}, and nobody else.${C && !C.mounted && battle.player.mounted ? ' He is on foot. It will count for more if you are too: E to get down.' : ''}`, ''], straying: ['You are backing away from him, and both armies can see it.', 'bad'],
      won: [battle.duel.fair ? `${name} is dead between the lines, by your hand. There is no sound at all from his side.` : `${name} is dead. Your men cheer, though some of them had noticed you were on a horse.`, 'good'], lost: [`${name} stands over you with his arms up, and his whole army roars.`, 'bad'], ignored: [`${name} waits, laughs, and goes back. Your men look at the ground.`, 'bad'],
      fled: ['You have broken it off. Nobody says anything, which is worse.', 'bad'], parted: ['Neither of you can finish it. The heralds call you both back, to cheers.', 'good'], barred: ['Your men will not stir while the two of you fight. G breaks it off.', ''],
    }[e.what];
    if (e.what === 'barred') { if (battle.time - barredSaid < 4) return; barredSaid = battle.time; }
    if (e.what === 'called' && !C.mounted) say[0] = say[0].replace('rides', 'walks');
    if (say) hud.say(...say);
    if (e.what === 'called' || e.what === 'begin' || e.what === 'accepted') all(them, 3); if (e.what === 'begin' || e.what === 'taken' || e.what === 'refused') all(us, 3);
    if (e.what === 'won') { all(us, 9); shake = Math.min(1, shake + 0.3); } else if (e.what === 'lost') all(them, 9); else if (e.what === 'ignored' || e.what === 'fled') all(them, 5); else if (e.what === 'parted') { all(us, 4); all(them, 4); }
  }

  let beastSaid = {};
  /** The middle of the town, in words: 'the square'; with `how`, where men stand in it: 'in the square'. `or`: what to say where there is none. */
  const heartOf = (or, how) => { const H = battle.town?.heart; return !H ? or : H.name === 'hall' ? (how ? 'before the hall' : 'the hall') : how ? 'in the square' : 'the square'; };
  /** What is said about elephants: ours or theirs, and not every time. */
  function beastly(e) {
    const p = battle.player, theirs = e.team !== p.team, a = e.a, near = Math.hypot(a.x - p.x, a.z - p.z), once = (key, rest) => { if (battle.time - (beastSaid[key] ?? -99) < rest) return false; beastSaid[key] = battle.time; return true; };
    if (near < 45 && !skipping) shake = Math.min(1, shake + ({ mad: 0.35, dead: 0.3, gore: near < 8 ? 0.25 : 0 }[e.what] || 0) * (1 - near / 45));
    if (e.what === 'charge') { if (theirs ? once('in', 45) : once('out', 20)) hud.say(theirs ? (battle.units.some((u) => u.team === p.team && u.open) ? 'Here they come. Stand still, and let them go by!' : `Elephants! ${say('6 opens the ranks', 'Open the ranks')}, and they will run straight through.`) : 'The elephants go in, and the ground goes with them.', theirs ? 'bad' : 'good'); }
    else if (e.what === 'mad') { if (!theirs) hud.say('One of our elephants has run mad. Get out of its way!', 'bad'); else { hud.say(e.mine ? 'You have sent it mad! It does not care whose side it is on now.' : 'One of their elephants has run mad! It does not care whose side it is on now.', 'good'); if (e.mine) linger(1.1, 0.35); gladden(p.team, a.x, a.z, 40, 2.5); } }
    else if (e.what === 'driver') hud.say(theirs ? 'Its driver is shot off its neck. Nobody is telling it where to go.' : 'One of our drivers is down, and nobody is telling his elephant where to go.', theirs ? 'good' : 'bad');
    else if (e.what === 'slain') hud.say(theirs ? 'Its own driver has killed it, with a chisel, before it could do them any more harm.' : 'Our driver has had to kill his own elephant. He is not looking at anybody.', theirs ? 'good' : 'bad');
    else if (e.what === 'dead') { if (e.by === p) { linger(1.5, 0.24); hud.say('You have brought down an elephant!', 'good'); gladden(p.team, a.x, a.z, 60, 4); } else if (once('down' + e.team, 6)) hud.say(theirs ? 'One of their elephants is down!' : 'We have lost an elephant.', theirs ? 'good' : 'bad'); if (theirs) gladden(p.team, a.x, a.z, 30, 3); }
    else if (e.what === 'shy' && once('shy', 25)) hud.say(`Your horse will not go near that. ${say('E gets you down', 'Get down')}, if you want a closer look.`, 'bad');
  }
  function handleEvents() {
    const p = battle.player;
    for (const e of battle.events.splice(0)) { // (taken off the list first: one that went wrong would else come round again with every picture, and the battle would stand still for good)
      ways.heed(e, battle.time); if (e.type === 'block' && e.b === battle.player) took = { way: ways.pick(e.b, 'block', battle.time, e.b.mounted), at: battle.time };
      if (!skipping) audio.event(e, battle);
      mine(e); marks.event(e, onGround);
      switch (e.type) {
        case 'volley':
          if (e.team !== TEAM.GAUL) { if (e.over && overSaid !== battle) { overSaid = battle; hud.say(`${e.unit.name} ${does(e.unit, 'shoots', 'shoot')} over our heads, at the men behind.`, 'good'); } break; }
          if (e.arrows) { if (!arrowsAnnounced) { arrowsAnnounced = true; hud.say(e.unit.agents[0].st.sling ? 'Slingers! Mail will not stop lead. Shields up.' : 'Their archers are loosing. Shields up.', 'bad'); } }
          else if (!volleyAnnounced) { volleyAnnounced = true; hud.say('Javelins! Shields up.', 'bad'); }
          break;
        case 'shiver': if (battle.time - shiverSaid < 60 || !e.a.unit || e.a.unit.agents.filter((m) => m.sword && !m.dead).length < e.a.unit.alive * 0.3) break; shiverSaid = battle.time; hud.say(`${e.a.team === TEAM.ROME ? e.a.unit.name + '’s' : 'Their'} spears are breaking. They draw swords.`); break;
        case 'counter': horseSaid = battle.time; hud.say(`${e.unit.name} ${does(e.unit, 'rides', 'ride')} out to meet their horse.`); break;
        case 'spitted':
          if (e.a.team === e.b.team || battle.time - spitSaid < 25) break;
          spitSaid = battle.time;
          if (e.a.isPlayer) hud.say('They have their spears set. Go round and take them in the side.', 'bad');
          else if (e.a.unit) hud.say(e.a.team === TEAM.ROME ? `${e.a.unit.name} ${does(e.a.unit, 'has', 'have')} ridden on to their spears!` : `Their horse breaks on the spears of ${e.b.unit.name}.`, e.a.team === TEAM.ROME ? 'bad' : 'good');
          break;
        case 'cavcharge':
          if (battle.time - horseSaid < 9) break;
          horseSaid = battle.time;
          if (e.team === TEAM.GAUL) hud.say(e.target.mounted ? 'Their horse rides at ours.' : `Enemy horse is riding down on ${e.target.name}!`, 'bad');
          else hud.say(`${e.unit.name} ${does(e.unit, 'goes', 'go')} in at the gallop.`, 'good');
          break;
        case 'beast': beastly(e); break;
        case 'impact': mark(e); if (e.beast) { if (!skipping && Math.hypot(e.b.x - camera.position.x, e.b.z - camera.position.z) < 60) dust.thud(e.b.x, e.b.y, e.b.z, 0.9); if (audio.clips.stomp) audio.play('stomp', e.b.x, e.b.z, 0.9, { rate: 1.3, gapMs: 90 }); } if (e.b === p) shake = Math.min(1, shake + 0.6); else if (e.a === p) shake = Math.min(1, shake + 0.2); break;
        case 'horsehit': shake = Math.min(1, shake + 0.2); if (p.horse.hp > 0 && p.horse.hp < p.horse.maxHp * 0.35 && !horseWarned) { horseWarned = true; hud.say('Your horse is badly hurt.', 'bad'); } break;
        case 'unhorsed': shake = 1; hud.say('Your horse is killed under you.', 'bad'); break;
        case 'mount': if (e.reining) hud.say('You rein in to get down.'); else if (e.refused === 'far') hud.say(`Your horse is too far off.${say(' Q to call it.', '')}`); break;
        case 'call': hud.say(e.refused ? 'Your horse is dead.' : 'You whistle for your horse.'); break;
        case 'lance': lanceSaid(e); break;
        case 'bow': bowSaid(e); break;
        case 'harry': if (!harrySaid && e.team === TEAM.GAUL) { harrySaid = true; hud.say(e.unit.agents[0].st.shoots ? 'Horse archers! They mean to ride round us and shoot. Shields up.' : 'Their light horse are riding round us to throw. Shields up.', 'bad'); } break;
        case 'spent': hud.say(`${e.unit.name} ${e.unit.agents[0].st.shoots ? 'have shot the last of their arrows' : 'have thrown the last of their javelins'}.`); break;
        case 'mate': hud.say(`${e.a.name} is down!`, 'bad'); break;
        case 'spared': linger(1.3, 0.3); hud.say(`${e.a.name} takes the blow that was meant for you!`, 'good'); break;
        case 'duel': duelling(e); break;
        case 'chief': if (e.by === p) linger(1.5, 0.24); if (battle.duel.phase || battle.duel.outcome === 'won') break; gladden(TEAM.ROME, e.a.x, e.a.z, 40, 4); hud.say(e.by === p ? `${e.a.name} falls to your own hand! His whole army feels it.` : `${e.a.name} is down! His whole army feels it.`, 'good'); break;
        case 'standard': if (e.team === TEAM.GAUL) { if (battle.standards.list.filter((S) => S.state === 'down' && S.team === TEAM.GAUL).length < 2) hud.say(`${first(whose(e.unit, true))} standard is down!`, 'good'); } else hud.say(`${first(whose(e.unit))} standard is down!`, 'bad'); break;
        case 'raised': if (e.a === p) hud.say(`You have ${whose(e.unit)} standard. Take it back to them!`, 'good'); else if (e.team === TEAM.ROME) { hud.say(`${first(whose(e.unit))} standard is up again.`, 'good'); gladden(TEAM.ROME, e.a.x, e.a.z, 12, 2); } break;
        case 'handed': hud.say(`${e.unit.name} ${does(e.unit, 'has its', 'have their')} standard back.`, 'good'); gladden(TEAM.ROME, e.a.x, e.a.z, 22, 3.5); break;
        case 'wonback': if (e.a === p) { linger(1.1, 0.35); hud.say(`You have won back ${whose(e.unit)} standard. Take it to them!`, 'good'); } else if (e.team === TEAM.ROME) hud.say(`${first(whose(e.unit))} standard is won back!`, 'good'); else hud.say(`${first(whose(e.unit, true))} standard is back in their hands.`); gladden(e.team, e.a.x, e.a.z, e.a === p ? 30 : 18, 3.5); break;
        case 'taken': if (e.a === p) linger(1.2, 0.3); gladden(1 - e.team, e.a.x, e.a.z, e.a === p ? 45 : 20, e.a === p ? 5 : 3.5);
          if (e.team === TEAM.ROME) hud.say(`They have taken ${whose(e.unit)} standard! Cut down the man who has it.`, 'bad'); else hud.say(e.a === p ? `You have taken ${whose(e.unit, true)} standard!` : `${e.a.unit.name} ${does(e.a.unit, 'takes', 'take')} ${whose(e.unit, true)} standard!`, 'good'); break;
        case 'dropped': if (e.S.team === TEAM.ROME) hud.say(`The man with ${whose(e.S.unit)} standard is down. Somebody get to it!`, 'good'); break;
        case 'speech': {
          gladden(TEAM.ROME, 0, 0, 1e9, e.mean > 4 ? 4 : e.mean > 1.5 ? 2.6 : 1.2);
          const u = e.worst?.[0] < 0 ? e.worst[1] : null;
          hud.say(e.stale ? 'A few of them finish the last line for you.' : e.mean > 4 ? 'They roar until the horses shy.' : e.mean > 1.5 ? 'They beat their shields.' : e.mean > 0 ? 'A cheer goes up, here and there.' : 'It is very quiet.', e.mean > 1.5 ? 'good' : e.mean > 0 ? '' : 'bad');
          if (u && e.best[0] > 0) hud.say(`The men of ${u.name.replace(/^The /, "the ")} look at their feet.`, 'bad');
          if (e.id === 'front') hud.say('Now you have to do it. Two men, by your own hand.'); break; }
        case 'vow': hud.say(e.kept ? 'He said he would be in front, and there he is! The men take heart.' : 'You told them you would be in front. They have noticed that you are not.', e.kept ? 'good' : 'bad'); if (e.kept) gladden(TEAM.ROME, p.x, p.z, 30, 2.5); break;
        case 'ground': { const [text, tone] = { above: ['We have the slope of them. Every blow of ours comes down, and every one of theirs up.', 'good'], below: ['They are above us, and our men are climbing to get at them. There may be a way round.', 'bad'], wading: ['Our men are in the water, and it drags at their legs and their shields.', 'bad'], caught: ['They are in the water! Hit them while they wade.', 'good'] }[e.id]; hud.say(text, tone); break; }
        case 'lull': if (battle.time - lullAt < 9) break; lullAt = battle.time; hud.say(lullSaid ? 'The lines draw apart.' : 'Both lines draw back, winded. They will go in again when they have their breath.'); lullSaid = true; break;
        case 'weigh': // the shouting begins; and he can see for himself who is the more blown
          for (const u of [...e.ours, ...e.theirs]) for (const a of u.agents) if (!a.dead && own(a.id + Math.floor(battle.time), 14) < 0.42) joyT[a.id] = Math.max(joyT[a.id], battle.time + 1 + 2.6 * own(a.id, 15));
          if (e.odds > 7) hud.say('They are blowing harder than we are. Now is the time to charge!', 'good'); else if (e.odds < -7) hud.say('Our men need this rest more than theirs do.', 'bad'); break;
        case 'press': hud.say(e.team === TEAM.GAUL ? 'They come on again before we are ready!' : e.edge > 0.25 ? 'In at them, before they have their breath!' : e.edge < -0.25 ? 'Our men go in again half winded.' : 'In at them again!', e.team === TEAM.GAUL || e.edge < -0.25 ? 'bad' : 'good'); break;
        case 'again': if (Math.hypot(e.x - p.x, e.z - p.z) < 70) hud.say('The lines close again.'); break;
        case 'dared': gladden(TEAM.ROME, e.x, e.z, 34, 2.5); hud.say('Between the lines, with everyone watching! The men roar.', 'good'); break;
        case 'yield': if (e.a.team === TEAM.GAUL && !yieldSaid) { yieldSaid = true; hud.say('He throws down his arms. Men who are caught running will give themselves up, and are yours afterwards.', 'good'); } else if (e.a.team === TEAM.ROME && battle.time - oursSaid > 20) { oursSaid = battle.time; hud.say('Some of yours are giving themselves up.', 'bad'); } break;
        case 'butchered': hud.say(e.n === 1 ? 'He had put down his sword. The others have seen it, and will be slower to kneel.' : e.n === 3 ? 'Your own men have stopped looking at you.' : 'He was on his knees.', 'bad'); break;
        case 'pursuit': resultTimer = 60; if (e.lost) { hud.say(e.horse ? 'Your line has gone, and their horse are riding your men down. Stand in their road and more will get away. ' + say('Enter to save yourself.', 'Or save yourself.') : 'Your line has gone, and they are after your men. Stand in their road and more will get away. ' + say('Enter to save yourself.', 'Or save yourself.'), 'bad'); break; } hud.say(`${e.horse ? 'Your horse are after them. ' : ''}${say('4 sends the rest: whoever is caught is a prisoner. Enter to call it a day.', 'Order a charge to send the rest: whoever is caught is a prisoner.')}`, 'good'); break;
        case 'pursued': resultTimer = Math.min(resultTimer, 3.5); if (e.lost) { hud.say(battle.player.dead ? 'You are down, and there is nobody left to stand.' : e.stopped ? `The rest are clear. You stopped ${e.stopped} of them on the road.` : 'It is over. Those who could run have run.', e.stopped && !battle.player.dead ? 'good' : ''); break; } hud.say(e.n ? `The chase is over. ${Math.round(e.n * (battle.scale || 1))} of them are on their knees.` : 'The chase is over. They have got clean away.', e.n ? 'good' : ''); break;
        case 'rout': gladden(1 - e.unit.team, e.unit.cx, e.unit.cz, 26, 3); hud.say(e.team === TEAM.GAUL ? `The enemy ${theirs(e.unit)} ${does(e.unit, 'breaks and runs', 'break and run')}.` : `${e.unit.name} ${does(e.unit, 'is', 'are')} routing!`, e.team === TEAM.GAUL ? 'good' : 'bad'); break;
        case 'retire': hud.say(e.n ? `Leave the wall! Back to ${heartOf('the open ground behind the gate')}, and stand there!` : 'There is nobody left on the wall to call back.', e.n ? '' : 'bad'); break;
        case 'fallback': if (e.team === TEAM.ROME) { gladden(TEAM.GAUL, e.unit.cx, e.unit.cz, 26, 3); hud.say(`${e.unit.name} ${does(e.unit, 'is', 'are')} driven off the wall, and ${does(e.unit, 'runs', 'run')} for ${heartOf('the town')}.`, 'bad'); break; } gladden(TEAM.ROME, e.unit.cx, e.unit.cz, 26, 3); hud.say(`The enemy ${theirs(e.unit)} ${does(e.unit, 'gives up the wall and runs', 'give up the wall and run')} for the town.`, 'good'); break;
        case 'laststand': if (e.team === TEAM.ROME) { hud.say(`${e.unit.name} ${does(e.unit, 'has', 'have')} turned about, and ${does(e.unit, 'stands', 'stand')} ${heartOf('in the street', 'in')}. Go to them!`, 'good'); break; } hud.say(`They are not finished: the ${theirs(e.unit)} ${does(e.unit, 'is', 'are')} drawn up again ${heartOf('in the street', 'in')}${battle.chief && !battle.chief.dead ? ', and their chief is still on his feet' : ''}.`, 'bad'); break;
        case 'rallied': hud.say(e.foe ? `The enemy ${theirs(e.unit)} ${does(e.unit, 'has', 'have')} rallied, and ${does(e.unit, 'is', 'are')} coming back!` : `${e.unit.name} ${does(e.unit, 'rallies', 'rally')}.`, e.unit.team === TEAM.ROME ? 'good' : e.foe ? 'bad' : ''); break;
        case 'charge': if (!chargeAnnounced) { chargeAnnounced = true; hud.say('The enemy breaks into a charge.'); } break;
        case 'rally': hud.say('The men take heart at your call.', 'good'); break;
        case 'wound': if (battle.duel.on) for (const a of battle.agents) if (e.a && a.team === e.a.team && !a.dead && own(a.id + Math.floor(battle.time) * 3.1, 12) < 0.4) joyT[a.id] = Math.max(joyT[a.id], battle.time + 0.7 + own(a.id, 13)); mark(e); if (e.b === p) { shake = Math.min(1, shake + 0.25 + e.dmg / 60); hurtFrom(e); } break;
        case 'bash': mark(e); if (e.b === p) { shake = 1; hud.say('He has barged you off your guard. Keep moving, or strike first.', 'bad'); } break;
        case 'block': mark(e); if (e.b === p) shake = Math.min(1, shake + 0.08); break;
        case 'parry': mark(e); if (e.b === p) hud.say('Turned aside — strike now.', 'good'); break;
        case 'guardbreak': mark(e); if (e.b === p) hud.say('Your guard is beaten down.', 'bad'); break;
        case 'death': { const run = strays.heed(battle, e.b); if (run && !skipping && Math.hypot(run.x - p.x, run.z - p.z) < 60) audio.play('neigh', run.x, run.z, 0.7, { rate: 0.94 + 0.16 * run.seed, gapMs: 2600 }); }
          mark(e); if (!skipping && e.a === p && !e.missile && e.cause !== 'arrow') linger(0.16, 0.35); if (e.b === p) linger(1.3, 0.3); if (!skipping) dust.thud(e.b.x, e.b.y, e.b.z, e.b.mounted && !strays.get(e.b) ? 2 : 1); if (e.b === p) hud.say('You have fallen. The line fights on without you.', 'bad'); break;
        case 'ladder': if (!ladderSaid) { ladderSaid = true; hud.say(e.team === TEAM.ROME ? 'The ladders are going up.' : battle.rampart?.camp ? 'They have ladders against the palisade!' : 'They have ladders against the wall!', e.team === TEAM.ROME ? 'good' : 'bad'); } break;
        case 'overwall': hud.say(battle.rampart?.camp ? (e.team === TEAM.GAUL ? 'Our men are into the camp!' : 'The enemy is into the camp!') : e.team === TEAM.GAUL ? 'Our men are on the wall!' : 'The enemy is over the wall!', e.team === TEAM.GAUL ? 'good' : 'bad'); break;
        case 'engine': if (!engineSaid) { engineSaid = true; hud.say(e.team === TEAM.ROME ? 'The engines are moving up.' : battle.rampart.engines.length > 1 ? 'Their engines are coming on.' : 'They are bringing up a ram.', e.team === TEAM.ROME ? '' : 'bad'); } break;
        case 'pot': fire.burst(e.x, e.y, e.z); break;
        case 'lead': if (!skipping && (e.x - camera.position.x) ** 2 + (e.z - camera.position.z) ** 2 < 1600) dust.thud(e.x, heightAt(e.x, e.z), e.z, 0.16); break;
        case 'stone': {
          for (const E of battle.rampart?.engines || []) { // (off the roof of the ram they roll to one side or the other)
            const d = battle.town.side * (e.z - battle.town.front); if (Math.abs(e.x - E.x) < E.hw + 0.2 && Math.abs(d - E.d) < E.hl + 0.2) e.x = E.x + (e.x < E.x ? -1 : 1) * (E.hw + 0.3 + 0.9 * Math.abs(Math.sin(e.z * 91)));
          }
          const y = heightAt(e.x, e.z); if (e.tile) { for (let k = 0; k < 4; k++) { const a = Math.random() * 6.3, d = 0.08 + Math.random() * 0.4; shards.push({ x: e.x + Math.sin(a) * d, y: y + 0.035, z: e.z + Math.cos(a) * d, tip: (Math.random() - 0.5) * 0.5, turn: a * 3, w: 0.3 + Math.random() * 0.35, l: 0.2 + Math.random() * 0.4 }); } shards.splice(0, shards.length - 150); } else { rubble.push({ x: e.x, y: y + 0.07, z: e.z, a: e.x * 7, b: e.z * 5 }); if (rubble.length > 200) rubble.shift(); } if (!skipping) dust.thud(e.x, y, e.z, 0.8); break; }
        case 'rock': struckBy(e); break;
        case 'hew': if (!skipping && (e.x - camera.position.x) ** 2 + (e.z - camera.position.z) ** 2 < 1600) dust.splinters(e.x + (own(battle.tick, 3) - 0.5) * 1.6, heightAt(e.x, e.z) + 0.9, e.z, e.bar.nz, 6); if (e.player) shake = Math.min(1, shake + 0.12); break;
        case 'bar': if (!skipping) { dust.splinters(e.x, heightAt(e.x, e.z) + 0.7, e.z, e.bar.nz, 46); for (const k of [-1, 0, 1]) dust.thud(e.x + e.bar.ux * k, heightAt(e.x, e.z), e.z + e.bar.uz * k, 1.2); } if (e.by === p) shake = Math.min(1, shake + 0.3); if (e.first) hud.say(e.team === TEAM.GAUL ? 'There is a way open through the barricade!' : 'They are breaking through the barricade!', e.team === TEAM.GAUL ? 'good' : 'bad'); break;
        case 'barred': hud.say(e.team === TEAM.GAUL ? `They have barred the way to ${heartOf('the square')}. Break it up, or go in by the gaps.` : 'They have reached the barricade.', e.team === TEAM.GAUL ? '' : 'bad'); break;
        case 'tile': if (!tileSaid && Math.hypot(e.x - p.x, e.z - p.z) < 26) { tileSaid = true; hud.say(battle.home === TEAM.GAUL ? 'They are throwing tiles from the roofs!' : 'The people are up on their roofs, throwing tiles down on them.', battle.home === TEAM.GAUL ? 'bad' : 'good'); } break;
        case 'roofman': if (e.mine && e.dead) hud.say('One fewer on the roofs.', 'good'); break;
        case 'catch': hud.say(battle.home === TEAM.GAUL ? 'The houses are catching fire.' : 'They have set fire to the houses!', battle.home === TEAM.GAUL ? '' : 'bad'); break;
        case 'heave': if (!skipping) { const y = heightAt(e.x, e.z); dust.thud(e.x, y, e.z, 1.3); } if (e.mine) shake = Math.min(1, shake + 0.3); else if (!rockSaid) { rockSaid = true; hud.say(e.team === TEAM.ROME ? 'Our stone-throwers are at work.' : 'Stone-throwers! Do not bunch up on the wall.', e.team === TEAM.ROME ? '' : 'bad'); } break;
        case 'piece': if (e.up) hud.say(say('Look where you want the stone to fall, and loose with the left button. E leaves it.', 'Look where you want the stone to fall, and strike to loose it. Walk away to leave it.')); break;
        case 'ownmen': hud.say(e.n > 1 ? 'Those were our own men!' : 'That was one of ours!', 'bad'); break;
        case 'alight': { const what = e.kind === 'ram' ? 'ram' : e.kind === 'onager' ? 'stone-thrower' : 'tower'; if (e.kind === 'onager') { hud.say(e.team === TEAM.ROME ? 'They have burnt one of our stone-throwers!' : 'Their stone-thrower is burning!', e.team === TEAM.ROME ? 'bad' : 'good'); break; } hud.say(e.team === TEAM.ROME ? `Our ${what} is well alight and lost! The crew have left it. The ladders are still yours to climb.` : `Their ${what} is burning!`, e.team === TEAM.ROME ? 'bad' : 'good'); break; }
        case 'weary': hud.say(e.team === TEAM.ROME ? 'Ladder after ladder comes down. The men are losing heart: find another way in, or call it off.' : 'Ladder after ladder goes over. They are losing heart.', e.team === TEAM.ROME ? 'bad' : 'good'); break;
        case 'shoved': if (e.mine) { shake = Math.min(1, shake + 0.3); hud.say('Over it goes.', 'good'); } else if (!shovedSaid) { shovedSaid = true; hud.say(e.team === TEAM.ROME ? 'Our men have thrown a ladder down.' : `They have thrown down a ladder! ${say('E beside it takes', 'Go to it and you can take')} it up again.`, e.team === TEAM.ROME ? 'good' : 'bad'); } break;
        case 'work': hud.say(e.kind === 'ram' ? `Shoulder to the ram! Men are coming to help.${say(' (E lets go.)', '')}` : e.kind === 'tower' ? `Shoulder to the tower! Men are coming to help.${say(' (E lets go.)', '')}` : e.kind === 'ladder' ? `You take the ladder to the wall. Once it is up, ${say('E climbs it', 'you can climb it')}.` : 'Up you go. You can strike and guard on the way.', 'good'); break;
        case 'shove': if (e.refused) hud.say('They are too near the top. Fight them off first.'); break;
        case 'flanking': hud.say(`They are working round our ${e.side}!`, 'bad'); break;
        case 'reserve': hud.say('The enemy sends in his reserve.', 'bad'); break;
        case 'gun': hud.say(e.up ? say('Look where you want the bolt to go, and loose with the left button. E leaves it; C takes up your bow.', 'Look where you want the bolt to go, and strike to loose it.') : 'You are still on the tower.'); break;
        case 'perch': if (!(wallHint & 64)) { wallHint |= 64; hud.say(say(`${e.gun ? 'E works the bolt-thrower, C takes up your bow' : 'C takes up your bow'}. The ladder at the back takes you down.`, 'You can shoot from here. The ladder at the back takes you down.')); } break;
        case 'rung': if (e.ladder) hud.say(say('Down you go. S or a blow stops you; Space lets go.', 'Down you go. Pull back to stop.')); break;
        case 'land': shake = Math.min(1, shake + Math.min(0.6, e.h * 0.09)); if (e.harm > 0) hud.hurt?.(Math.PI, Math.min(0.8, e.harm / 60)); break;
        case 'sortie': {
          const ours = e.team === TEAM.ROME, what = e.kind === 'ram' ? 'ram' : 'tower';
          const text = ours
            ? { form: `Torches, and form up behind the gate! ${e.n > 1 ? `${e.n} of you` : 'You'} for that ${what}.`, out: `Out! Burn it, and get back.`, lit: `They are at the ${what} with their torches.`, back: e.how === 'done' ? 'It will burn. Back to the gate!' : e.how === 'late' ? 'There is nothing left out there to burn. Stand easy.' : 'They cannot hold out there any longer. Back!', barred: `The enemy is at the gate, and your men are outside it. ${say('O opens it to them all the same.', 'You can open it to them all the same.')}`, in: e.how === 'done' ? 'They are in, and the gate is shut behind them.' : '', cut: 'The gate stays shut on them. They will sell themselves dear.', dead: 'None of them will be coming back.', refused: { out: 'They are out there already.', gate: 'There is no gate to send them out by.', nothing: 'There is nothing out there to burn.', nobody: 'There is nobody free to go.' }[e.why] }[e.what]
            : { out: `Their gate is open! They are coming out with torches, for the ${what}!`, lit: `They are burning the ${what}! Cut them down!`, back: e.how === 'done' ? '' : 'They have had enough. They are running for the gate.', cut: 'Their own gate is shut on them.' }[e.what];
          if (text) hud.say(text, ours ? (e.what === 'back' && e.how === 'done') || e.what === 'in' ? 'good' : ['barred', 'cut', 'dead', 'refused'].includes(e.what) || (e.what === 'back' && e.how === 'failed') ? 'bad' : undefined : ['back', 'cut'].includes(e.what) ? 'good' : 'bad'); break;
        }
        case 'doors': if (battle.walls.sortie.party && !e.refused) break; hud.say(e.refused === 'broken' ? 'There is no gate left to shut.' : e.refused === 'foes' ? 'They are in the gateway! Clear it, and it will shut.' : e.word ? (e.open ? 'Open the gate!' : 'Shut the gate!') : e.open ? 'The gate is open. Your men can go out by it, and theirs can come in.' : 'The gate is shut and barred.', e.refused ? 'bad' : e.word ? undefined : 'good'); break;
        case 'bolt': if (e.mine) shake = Math.min(1, shake + 0.25); else if (e.team === TEAM.GAUL && !boltSaid) { boltSaid = true; hud.say('Bolt-throwers on the gate towers! Do not stand about in the open.', 'bad'); } break;
        case 'bridge': hud.say(e.team === TEAM.ROME ? 'The tower is at the wall. The bridge is down!' : 'Their tower is at the wall!', e.team === TEAM.ROME ? 'good' : 'bad'); break;
        case 'ram': { if (!skipping) dust.splinters(e.x, heightAt(e.x, e.z) + 1.5, e.z - battle.town.side * 0.2, -battle.town.side, e.left > 0 ? 14 : 60); const near = Math.hypot(e.x - p.x, e.z - p.z); if (near < 16) shake = Math.min(1, shake + 0.3 * (1 - near / 16)); if (!ramSaid) { ramSaid = true; hud.say(e.team === TEAM.ROME ? 'The ram is at the gate.' : 'The ram is at our gate!', e.team === TEAM.ROME ? 'good' : 'bad'); } break; }
        case 'gate': hud.say(e.broken ? (e.team === TEAM.GAUL ? 'The gate is down!' : 'They have broken the gate!') : e.team === TEAM.GAUL ? 'The gate is open!' : 'They have opened the gate!', e.team === TEAM.GAUL ? 'good' : 'bad'); break;
        case 'result': resultTimer = 6; if (!battle.withdrawn) gladden(e.result === 'victory' ? TEAM.ROME : TEAM.GAUL, 0, 0, 1e9, 60); break;
      }
    }
    if (battle.rampart && !p.dead && p.team === battle.home) {
      // and, holding a wall, the first time there is a ladder to heave away or an engine to burn
      if (!(wallHint & 8) && battle.ladderBy(p)) { wallHint |= 8; hud.say('E puts your shoulder to the ladder and heaves it off the wall.'); }
      if (!(wallHint & 32) && battle.walls.offer(p)?.what === 'up') { wallHint |= 32; hud.say(battle.walls.offer(p).T.gun ? `There is a bolt-thrower on this tower. ${say('E takes you up to it.', 'You can go up to it.')}` : `${say('E takes you up this tower.', 'You can go up this tower.')} It is a good place to shoot from.`); }
      if (p.torching && !(wallHint & 128)) { wallHint |= 128; hud.say(`You have a torch to the ${p.torching.kind === 'ram' ? 'ram' : 'tower'}. Stand still beside it until it catches.`); }
      if (!(wallHint & 16) && battle.potMark(p, battle.input.aim)) { wallHint |= 16; hud.say('F throws a pot of burning pitch at the engine you are looking at.'); }
    }
    if (battle.rampart && wallHint < 7 && !p.dead && p.team !== battle.home) {
      // the first time he rides up under a wall, and the first time he stands by a ladder: how it is done
      const R = battle.rampart, d = battle.depth(p.z);
      if (!(wallHint & 1) && p.mounted && d > R.face - 12 && d < R.face && !gapAt(R, p.x, -8)) { wallHint |= 1; hud.say(say('A horse cannot climb. E gets you down; then E again, beside a ram or a ladder, puts your hands to it.', 'A horse cannot climb. Get down, and go to a ram or a ladder to put your hands to it.')); }
      if (!(wallHint & 2) && !p.mounted && d > R.face - R.run - 5 && d < R.face && R.lanes.some((l) => l.up && !l.tower && Math.abs(l.x - p.x) < 4)) { wallHint |= 2; hud.say('E climbs the ladder. You can strike and guard from it.'); }
      if (!(wallHint & 4) && !p.mounted && d > R.face - 13 && d < R.face - 4 && R.lanes.some((l) => l.up && l.tower && Math.abs(l.tower.x - p.x) < 5)) { wallHint |= 4; hud.say('E at the back of the tower takes you up inside it; the bridge at the top leads onto the wall.'); }
    }
  }

  /** Where on the ground the middle of the view falls: what a bolt-thrower is laid on. */
  const ray = new THREE.Vector3(), markAt = { x: 0, y: 0, z: 0 };
  function groundMark() {
    camera.getWorldDirection(ray);
    let x = camera.position.x, y = camera.position.y, z = camera.position.z;
    for (let d = 0; d < 110; d += 0.5) { x += ray.x * 0.5; y += ray.y * 0.5; z += ray.z * 0.5; if (d > 6 && y <= heightAt(x, z)) break; }
    markAt.x = x; markAt.y = heightAt(x, z); markAt.z = z;
    return markAt;
  }

  /** The same for a stone-thrower, which is laid on the wall as often as on the ground: on its face or the edge of its top, or on a tower. */
  function wallMark() {
    camera.getWorldDirection(ray); const t = battle.town, R = battle.rampart; let x = camera.position.x, y = camera.position.y, z = camera.position.z;
    for (let d = 0; d < 190; d += 0.4) {
      x += ray.x * 0.4; y += ray.y * 0.4; z += ray.z * 0.4; if (d < 8) continue; const g = heightAt(x, z), deep = (z - t.front) * t.side; if (y <= g) break;
      if (deep > R.face && deep < R.d1 && y < g + R.H + 1.1 && !gapAt(R, x, 0)) break; if (R.towers.some((T) => Math.abs(x - T.x) < T.half + 0.8 && Math.abs(deep - T.d) < T.half + 0.8 && y < g + T.y + 1.2)) break;
    }
    markAt.x = x; markAt.y = Math.max(y, heightAt(x, z)); markAt.z = z; return markAt;
  }
  /** A stone has come down: what it raises, and what is said of it. */
  function struckBy(e) {
    const p = battle.player, near = Math.hypot(e.x - p.x, e.z - p.z), wood = !battle.rampart.stone, out = -battle.town.side;
    if (!skipping) {
      if (e.what === 'ground') { const y = heightAt(e.x, e.z); dust.thud(e.x, Math.max(y, e.y), e.z, e.skip ? 2.2 : 2.8); for (let i = 0; i < 14; i++) dust.clods.add(e.x, e.y + 0.1, e.z, (Math.random() - 0.5) * 5, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 5, 0.9, 0.05 + Math.random() * 0.1, 0.04, 1); }
      else if (e.what === 'gate') dust.splinters(e.x, e.y, e.z, out, 46); else dust.shatter(e.x, e.y, e.z, 0, out, e.what === 'merlon' || e.what === 'gun' ? 1.5 : e.what === 'roof' || e.what === 'deck' ? 0.9 : 1.1, wood || e.what === 'gun' || e.what === 'roof');
      if (e.what === 'gun') dust.splinters(e.x, e.y + 0.6, e.z, out, 40);
      if (near < 26) shake = Math.min(1, shake + 0.7 * (1 - near / 26));
    }
    if (e.what === 'ground' && !e.skip && e.y - heightAt(e.x, e.z) < 0.6) { rubble.push({ x: e.x, y: heightAt(e.x, e.z) + 0.16, z: e.z, a: e.x * 7, b: e.z * 5, big: true }); if (rubble.length > 200) rubble.shift(); }
    const ours = e.team === TEAM.ROME;
    if (e.what === 'gun') hud.say(ours ? 'Their bolt-thrower is smashed!' : 'They have smashed one of our bolt-throwers!', ours ? 'good' : 'bad');
    else if (e.what === 'merlon' && e.n && !gapSaid) { gapSaid = true; hud.say(ours ? 'The battlements are coming down. There is no cover for them there now.' : 'The battlements are going! Keep away from the gaps.', ours ? 'good' : 'bad'); }
    else if (e.mine && e.what === 'gate') hud.say(e.left > 0 ? `Square on the gate. It is ${e.left > 0.66 ? 'scarcely marked' : e.left > 0.33 ? 'splitting' : 'nearly through'}.` : 'The gate is down!', 'good');
  }

  /** What weeks of shooting at a wall have left on the grass before it, and in its face: old arrows, for whoever wants them. */
  function litter() {
    const t = battle.town, R = battle.rampart; if (!R || R.camp) return; let q = 0.37 + R.half * 0.01 + battle.agents.length * 0.013; const rnd = () => { q = Math.sin(q * 91.7 + 2.3) * 9341.7; return (q -= Math.floor(q)); };
    for (let i = 0; i < 170; i++) {
      const wall = i >= 125, x = (rnd() + rnd() - 1) * 56, d = wall ? R.face - 0.02 : -3 - 40 * rnd() * (0.3 + 0.7 * rnd()); if (Math.abs(x) < (wall ? R.gate + 6 : 3) || gapAt(R, x, 2)) continue;
      const z = t.front + t.side * d, out = !wall && rnd() < 0.3, to = (t.side > 0) !== out ? 0 : Math.PI;
      battle.stuck.push({ x, y: heightAt(x, z) + (wall ? 1 + 4 * rnd() * (R.stone ? 1 : 0.5) : 0), z, yaw: to + (rnd() - 0.5) * (wall ? 0.5 : 0.9), pitch: wall ? 0.1 + 0.3 * rnd() : 0.7 + 0.5 * rnd(), arrow: true });
    }
  }

  /** What lies under the middle of the view, for an archer. */
  function eye() {
    camera.getWorldDirection(ray); const c = camera.position, p = battle.player;
    return sight(battle, c.x, c.y, c.z, ray.x, ray.y, ray.z, Math.hypot(c.x - p.x, c.z - p.z) + (p.mounted ? 1.4 : 0.6));
  }

  const focus = new THREE.Vector3(), look = new THREE.Vector3(), tmpV = new THREE.Vector3(), seat = { x: 0, y: 0, z: 0 }, seatWas = { x: 0, y: 0, z: 0 }, perch = { x: 0, y: 0, z: 0, yaw: 0 };
  const JOLT = 0.045;
  /** Where a horse's saddle is just now (into `seat`), carried smoothly through a change of gait. */
  // Horses lean into a turn, the more the faster they go, and stand to the slope of the ground.
  const strays = new Strays(bake.clips.hRear?.duration); // horses that have lost their riders
  const tilt = { roll: 0, pitch: 0 }, lens = new Lens(), warrior = (a) => TYPES[models[a.id]]?.faction === 'gaul', elbows = new Elbows(), ways = new Repertoire(bake.clips, warrior, (a) => !elbows.room(battle, a)), poise = new Poise(), under = (a, w, row) => { ways.busy(a, battle.time); return poise.under(a, w, row); }; let took = null /* the last blow the player caught on his shield */, jolts = new Jolts(1), tremble = 0, faint = 0, calm = 1, calmT = 0, calmTo = 1;
  /** Time drags for a moment: for so many seconds, at such a pace. */
  function linger(secs, pace) { if (skipping || !settings.slow || command.on) return; if (calmT > 0 && calmTo < pace) return; calmT = secs; calmTo = pace; }
  function lie(h, t, dt, most) {
    if (dt > 0) {
      const w = t.yaw === undefined ? 0 : Math.atan2(Math.sin(h.yaw - t.yaw), Math.cos(h.yaw - t.yaw)) / dt; t.yaw = h.yaw;
      const want = h.dead ? 0 : Math.max(-most, Math.min(most, -w * Math.abs(h.speed || 0) * 0.036)), s = Math.sin(h.yaw) * 0.8, c = Math.cos(h.yaw) * 0.8;
      t.roll += (want - t.roll) * Math.min(1, dt * 4.5);
      t.pitch += (Math.atan((heightAt(h.x - s, h.z - c) - heightAt(h.x + s, h.z + c)) / 1.6) - t.pitch) * (t.set ? Math.min(1, dt * 6) : 1); t.set = true;
    }
    tilt.roll = t.roll; tilt.pitch = t.pitch;
  }
  /** Takes the seat round with the horse. */
  function sway(yaw) {
    const s = Math.sin(yaw), c = Math.cos(yaw), f = seat.x * s + seat.z * c, x = -Math.sin(tilt.roll) * seat.y, u = Math.cos(tilt.roll) * seat.y;
    const y = Math.cos(tilt.pitch) * u - Math.sin(tilt.pitch) * f, z = Math.sin(tilt.pitch) * u + Math.cos(tilt.pitch) * f;
    seat.x = c * x + s * z; seat.y = y; seat.z = -s * x + c * z;
  }
  function saddle(h, yaw, k, riderScale) {
    const C = bake.clips;
    seatOffset(C, h.hAnim, clipFrame(C[h.hAnim], h.hT), yaw, k, riderScale, seat);
    if (h.hAnim === 'hTrot') seat.y += JOLT * (0.5 - 0.5 * Math.cos(4 * Math.PI * (h.hT / C.hTrot.duration) + 0.9)) * (1 - h.hBlend); // no stirrups: each stride of a trot throws him up twice
    if (h.hBlend > 0) {
      seatOffset(C, h.hPrev, clipFrame(C[h.hPrev], h.hPrevT), yaw, k, riderScale, seatWas);
      seat.x += (seatWas.x - seat.x) * h.hBlend; seat.y += (seatWas.y - seat.y) * h.hBlend; seat.z += (seatWas.z - seat.z) * h.hBlend;
    }
  }
  const seat0 = seatOffset(bake.clips, 'hIdle', 0, 0, 1, 0, {}).y; // height of the saddle, in the horse's own units
  let last = performance.now(), frames = 0, odd = false;
  const FREEZE = AUTO && params.has('freeze') ? +params.get('freeze') || 3 : 0; // test mode: stop after this many frames
  const mix3 = (a, b) => a + (b - a) * 0.6;
  function frame(at) {
    if (!running) return;
    if (!FREEZE || frames < FREEZE - 1) requestAnimationFrame(frame);
    const now = at || performance.now(); // (when this picture is due on the screen, which comes round more evenly than the script is called)
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = Math.max(last, now);
    const p = battle.player;

    if (mode === 'play') {
      const pressed = input.poll(dt);
      if (opening) { opening.step(dt, pressed.length > 0 || input.strike); pressed.length = 0; input.strike = false; }
      if (talk) { talking(dt); if (talk) { pressed.length = 0; } input.strike = false; }
      if (ending) { ending.t += dt; if (ending.t > 1 && (input.strike || pressed.length)) resultTimer = Math.min(resultTimer, 0.01); pressed.length = 0; input.strike = false; }
      for (const code of pressed) {
        const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(code); if (n >= 0 || ['Digit6', 'Tab', 'KeyT', 'KeyR', 'KeyV'].includes(code)) hud.wake();
        if (code === 'KeyV' && !battle.result) command.toggle();
        if (command.deploying && (code === 'Enter' || code === 'NumpadEnter')) command.start();
        if (command.on && ['Space', 'KeyF', 'KeyE', 'KeyQ'].includes(code)) { if (code === 'Space' && !command.deploying) command.paused = !command.paused; continue; } // (E and Q turn the view up there)
        if (n >= 0) { if (command.on) command.order(ORDERS[n]); else battle.order(ORDERS[n], null, group); }
        if (code === 'Tab') nextGroup();
        if (code === 'Digit6') openOrder();
        if (code === 'KeyT') {
          const up = command.on && command.picked(), { n, on } = battle.keepFire(up && up.length ? up : null, command.on ? 'all' : group);
          hud.fireT = 0;
          if (n >= 0) hud.say(!n ? 'Nobody there has anything left to throw.' : on ? 'Hold! Keep your shafts for the word.' : 'Loose when you have a mark.');
        }
        if (code === 'KeyG' && !command.deploying && !p.dead && !battle.duel.call()) hud.say(battle.duel.done ? 'That has been settled for today.' : battle.melee ? 'It is too late for that. The lines have met.' : battle.rampart ? battle.rampart.camp ? 'Nobody leaves his camp for that.' : 'Nobody comes out from behind a wall for that.' : !battle.chief || battle.chief.dead ? 'There is nobody over there to call out.' : 'The lines are too close for that now.');
        if (battle.pursuit.on && !battle.pursuit.over && (code === 'Enter' || code === 'NumpadEnter')) { battle.pursuit.end(battle.pursuit.lost); resultTimer = 0.05; }
        if (code === 'KeyO') battle.input.gate = true;
        if (code === 'KeyY' && battle.walls) { const up = command.on && command.picked(); battle.input.sortie = up && up.length ? up : true; }
        if (code === 'KeyH' && battle.walls && battle.home === TEAM.ROME) { const up = command.on && command.picked(); battle.input.retire = up && up.length ? up : true; }
        if (code === 'KeyR') battle.input.rally = true;
        if (code === 'Space') { if (p.dead) hurry = !hurry; else battle.input.bash = true; }
        if (code === 'KeyF') battle.input.throw = true;
        if (code === 'KeyE') battle.input.mount = true;
        if (code === 'KeyQ') battle.input.call = true;
        if (code === 'KeyX') battle.input.swap = true;
        if (code === 'KeyC') battle.input.bow = true;
        if (code === 'KeyB') hud.say(marks.toggle() ? 'Blood shown.' : 'Blood hidden.');
        if (code === 'KeyM') hud.say(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
      }
      if (talk || opening || ending) Object.assign(battle.input, { fwd: 0, turn: 0, mx: 0, mz: 0, attack: false, block: false, run: false });
      else if (params.has('bot')) bot();
      else if (command.on) command.mind(battle.input, p);
      else {
        input.move(battle.input); battle.input.poise = input.keys.has('KeyF');
        Object.assign(battle.input, { aim: input.yaw, attack: input.attack, attackDir: input.attackDir, block: input.block, blockDir: input.blockDir });
        if (input.strike) { input.strike = false; if (p.dead) { if (downT > 1.5) watchNext(); } else battle.input.strike = 0.4; }
      }
      battle.input.mark = p.piece ? wallMark() : p.aloft || (p.state === 'chamber' && p.kind === 'throw') ? groundMark() : null; battle.input.sight = p.bow && !p.dead ? eye() : null;
      if (p.dead && (downT += dt) > 6 && !watch) watchNext(); // first he sees where he fell
      if (watch && (watch.u.alive <= 0 || watch.u.routed)) watchNext();
      hud.watching = p.dead && downT > 1.5 ? `${watch ? `with ${watch.u.name}` : 'you have fallen'}${say(` · click for another unit · Space ${hurry ? 'for the usual pace' : 'to hurry on'} · V to see the field`, ' · tap for another unit')}` : null;
      { const P = battle.pursuit; if (P.on && !P.over) { const n = (x) => Math.round(x * (battle.scale || 1)), text = P.lost ? `<b>${n(P.runners.length)}</b> of yours running, <b>${n(P.taken[0])}</b> taken<small>${P.stopped ? `You have stopped ${P.stopped}` : 'Stop their riders'} · ${say('Enter saves yourself', 'tap here to save yourself')}</small>` : `<b>${n(P.taken[1])}</b> taken, <b>${n(P.runners.length)}</b> still running<small>${say('4 after them · 1 let them go · Enter ends the day', 'Orders: Charge after them, or Hold to let them go · tap here to end the day')}</small>`; if (chaseEl.hidden || chaseText !== text) { chaseEl.innerHTML = chaseText = text; chaseEl.hidden = false; } } else chaseEl.hidden = true; }
      if (battle.result && command.on) command.close();
      if (calmT > 0) calmT -= dt; calm += ((calmT > 0 && !command.on && !hurry ? calmTo : 1) - calm) * Math.min(1, dt * (calmT > 0 ? 22 : 6));
      const pace = opening ? 0 : (command.on ? command.pace : p.dead && hurry && !battle.result ? 3 : 1) * calm;
      acc += dt * pace; if (opening || command.deploying) breathe(dt);
      const rode = p.mounted, yaw0 = p.yaw;
      // the battle moves on by just the time this picture stands for, so that nothing stutters; on a fast screen a big one moves at every other picture
      odd = !odd; if (acc > 3e-4 && !(odd && dt < 1 / 85 && battle.agents.length > 450)) { const n = Math.ceil(acc / LONGEST); for (let i = 0; i < n; i++) { battle.step(acc / n); marks.update(battle, acc / n, onGround); strays.step(battle, acc / n); } acc = 0; }
      // the view turns with the horse, so the rider keeps looking the same way over its ears
      if (rode && p.mounted && !params.has('bot')) input.yaw += Math.atan2(Math.sin(p.yaw - yaw0), Math.cos(p.yaw - yaw0));
      handleEvents();
      if (battle.result && !ending && !battle.withdrawn && resultTimer > 0 && resultTimer < 5.6 && (!battle.pursuit.on || battle.pursuit.over) && (!AUTO || params.has('ending'))) close();
      if (resultTimer > 0 && (resultTimer -= dt) <= 0) {
        if (!AUTO) { mode = 'result'; staging.clear(); hud.el.classList.add('talk'); document.exitPointerLock?.(); showOverlay(battle.result); }
        else if (params.has('finish')) return finish(); // test: hand the result straight back
      }
    }

    if (AUTO && params.get('pstate')) { const [st, kind, t] = params.get('pstate').split(','); p.state = st; p.kind = kind; p.stateT = p.animT = +t; } // test: hold a pose
    // camera: over the right shoulder, or circling the body once the player is down
    camAside += ((p.piece ? 1 : 0) - camAside) * Math.min(1, (dt || 0.016) * 4); // (clear of the arm of a stone-thrower)
    camLift += ((p.mounted ? 1 : p.piece ? 0.9 : p.aloft || p.perch ? 0.55 : 0) - camLift) * Math.min(1, (dt || 0.016) * 5); // higher and further back in the saddle
    let yaw = input.yaw, pitch = input.pitch, dist = 3.5 + camLift * 1.6 + camAside * 1.6 + (fovNow - 58) * 0.12, side = 0.5 - camAside * 2.1 + camLift * 0.25 + (camLance += ((p.couched ? 1 : 0) - camLance) * Math.min(1, (dt || 0.016) * 4)) * 0.5; if (AUTO && !dt) camLance = p.couched ? 1 : 0; // (with the spear down, from further out to the side, along the shaft)
    const drawn = battle && !p.dead && battle.archer?.drawing; camBow += ((drawn ? 1 : 0) - camBow) * Math.min(1, (dt || 0.016) * 5); if (AUTO && !dt) camBow = drawn ? 1 : 0; side += camBow * 0.3; dist -= camBow * 0.7; // (from closer behind his shoulder, and clear of the bow)
    if (camLance > 0.01) dist -= 0.5 * camLance; // and it falls back a little more at the gallop
    if (p.dead && !watch) { orbit += dt * 0.12; yaw += orbit; pitch = 0.42; dist = 9; side = 0; }
    else if (watch) {
      // over the heads of the unit he is watching, wherever its men have got to
      const k = Math.min(1, dt * 1.6), near = watch.u.agents.filter((a) => !a.dead && !a.gone && (a.x - watch.u.cx) ** 2 + (a.z - watch.u.cz) ** 2 < 900);
      if (near.length) { let y = 0; for (const a of near) y += a.y; watch.x += (watch.u.cx - watch.x) * k; watch.z += (watch.u.cz - watch.z) * k; watch.y += (y / near.length - watch.y) * k; }
      dist = 13; side = 0; pitch = Math.max(0.12, pitch);
    }
    if (talk) { yaw = p.yaw + Math.PI - 0.5 + talk.t * 0.04; pitch = p.mounted ? -0.05 : battle.rampart && p.team === battle.home ? 0.24 : 0.02; dist = (p.mounted ? 2.9 : 1.9) + talk.t * 0.06; side = -0.5; }
    if (ending) { const V = closing(ending, { yaw, pitch, dist, side }, p, ending.won); ({ yaw, pitch, dist, side } = V); }
    const testCam = AUTO && window.__cam ? window.__cam : params.get('cam') ? params.get('cam').split(',').map(Number) : null;
    if (testCam) { yaw = testCam[0]; pitch = testCam[1]; dist = testCam[2]; side = testCam[3] ?? side; }
    const sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    shake = Math.max(Math.min(0.5, tremble), shake - dt * 2.2);
    let fx = watch ? watch.x : p.x, fy = watch ? watch.y : p.y, fz = watch ? watch.z : p.z;
    if (testCam && testCam.length > 5) { fx = testCam[4]; fz = testCam[5]; fy = heightAt(fx, fz) + (testCam[6] || 0); } // test: look from somewhere other than the player
    if (testCam && params.get('follow')) { const u = battle.units.find((v) => v.name.toLowerCase().includes(params.get('follow'))), m = u?.agents.filter((x) => !x.gone); if (m?.length) { fx = m.reduce((t, x) => t + x.x, 0) / m.length; fz = m.reduce((t, x) => t + x.z, 0) / m.length; fy = heightAt(fx, fz); } } // test: look at a unit
    if (!testCam || testCam.length < 6) fy += camLift * 0.9 - camLance * 0.22;
    const sways = !testCam || params.has('lens'), o = sways ? lens.move(watch ? { speed: 0 } : p, fx, fy, fz, yaw, shake, p.dead || watch ? undefined : p.mounted && p.horse ? p.horse.hT / (bake.clips[p.horse.hAnim]?.duration || 1) : null, mode === 'play' ? dt : 0) : null; if (o) { fx += o.x; fy += o.y; fz += o.z; }
    camera.position.set(fx - sy * cp * dist - cy * side, fy + 1.95 + sp * dist, fz - cy * cp * dist + sy * side);
    if (battle && battle.rampart && !testCam) {
      // under a wall the camera stays on his side of it (it would otherwise be carried through the stonework and up onto the top)
      const R = battle.rampart, lim = R.face - 0.5, dp = battle.depth(fz), dc = battle.depth(camera.position.z);
      if (dp < lim && dc > lim && !gapAt(R, camera.position.x, -0.5)) { look.set(fx, fy + 1.9, fz); camera.position.sub(look).multiplyScalar(Math.max(0.1, (lim - dp) / (dc - dp))).add(look); }
    }
    if (battle && battle.houses && !testCam) {
      // and among houses it comes in close behind him before it would pass through a wall or a roof
      look.set(fx - cy * side * 0.4, fy + 1.9, fz + sy * side * 0.4); tmpV.copy(camera.position).sub(look);
      const far = tmpV.length(), n = Math.ceil(far / 0.25);
      for (let i = 1; i <= n; i++) {
        const k = i / n, x = look.x + tmpV.x * k, y = look.y + tmpV.y * k, z = look.z + tmpV.z * k;
        if (battle.houses.by(x, z).some((b) => y < b.y + b.h + 0.6 && outOf(b, x, z, 0.3))) { camera.position.copy(look).addScaledVector(tmpV, Math.max(0.12, (i - 1) / n)); break; }
      }
    }
    camera.position.y = Math.max(camera.position.y, (battle ? battle.surface(camera.position.x, camera.position.z) : heightAt(camera.position.x, camera.position.z)) + 0.35);
    look.set(fx - cy * side + sy * 12, fy + 1.75 - sp * 12 * 0.9, fz + sy * side + cy * 12);
    camera.lookAt(look); CLEAR.at.value.set(p.x, p.y + (p.mounted ? 1.9 : 1.25), p.z, sways && !p.dead && !watch && !talk && !opening && !ending && !(command.k > 0.02) ? 1 : 0); CLEAR.tick.value = post && post.level > 0 ? (CLEAR.tick.value + 1) % 8 : 0; if (o) { camera.rotateY(o.yaw); camera.rotateX(o.pitch); camera.rotateZ(o.roll); }
    // the field of view opens a little at the gallop
    fovNow += (58 - (p.state === 'chamber' && p.kind === 'throw' ? 13 : 0) - camBow * (15 + 12 * (p.worth?.zoom || 0)) + (p.mounted ? 7 * Math.max(0, Math.min(1, (Math.abs(p.speed) - 4) / 5)) : 0) - fovNow) * Math.min(1, (dt || 0.016) * 3);
    const fov = fovNow + (o ? o.fov : 0) + (camera.aspect < 1 ? (1 - camera.aspect) * 30 : 0); // (a screen held upright sees taller, or it would see next to nothing)
    const V = opening?.view(); // (or none of that: the looks at the field before it begins)
    if (V) { camera.position.set(V.x, Math.max(V.y, heightAt(V.x, V.z) + 0.4), V.z); camera.up.set(0, 1, 0); camera.lookAt(look.set(V.lx, V.ly, V.lz)); post?.focus(V.near, V.blur); if (opening.cut) { opening.cut = false; post?.cut?.(); } }
    { const to = V ? V.fov + (camera.aspect < 1 ? (1 - camera.aspect) * 30 : 0) : fov; if (Math.abs(camera.fov - to) > 0.05) { camera.fov = to; camera.updateProjectionMatrix(); } }

    if (mode === 'play') { if (pad) { pad.hurry = hurry; pad.update(battle, dt, !!(talk || opening || ending)); } command.update(dt || 0.016); }

    let enemyNear = false, hand = null, rider = false; tremble = 0;
    FROST.value = world.field.weather === 'snow' ? 0.45 + 0.55 * Math.min(1, battle.time / 150) : 0; // (they marched here in it)
    crowd.begin(camera, battle.time + still); pins.begin(camera.position, CLEAR.at.value); banners.begin(mode === 'play' ? dt * calm : AUTO && !dt ? 9 : 0); banners.fallen(battle); jolts.step(mode === 'play' ? dt * calm : 0);
    /** Which way his eyes are: on the man he is fighting, or about him while he waits. The dead lie with their heads as they fell. */
    const glance = (a) => {
      let to = 0, quick = 3;
      if (a.dead) to = looks[a.id] || (own(a.id, 8) - 0.5) * 1.5;
      else if (battle.duel.on && !a.isPlayer && a !== battle.chief) { const m = own(a.id, 14) < 0.5 ? battle.chief : battle.player, d = Math.atan2(m.x - a.x, m.z - a.z) - a.yaw; to = Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)))); } // (nobody is looking at anything else)
      else if (a.target && !a.routing) { const d = Math.atan2(a.target.x - a.x, a.target.z - a.z) - a.yaw; to = Math.atan2(Math.sin(d), Math.cos(d)); to = Math.abs(to) > 2.2 ? 0 : Math.max(-1, Math.min(1, to)); quick = 7; }
      else if (a.state === 'idle' && !(a.climb > 0) && !a.crew) {
        const k = battle.time / (2.2 + 3 * own(a.id, 9)) + own(a.id, 10) * 50, n = Math.floor(k), r = own(a.id + n * 7.3, 11); // each keeps his own time: half of it straight ahead
        to = r < 0.5 ? (r - 0.25) * 0.3 : (r - 0.75) * (a.routing ? 0 : 3.2) * (a.speed > 1 ? 0.5 : 1);
      }
      if (Number.isNaN(looks[a.id])) return (looks[a.id] = to);
      return (looks[a.id] += (to - looks[a.id]) * Math.min(1, (mode === 'play' ? dt || 0.016 : 0) * quick));
    };
    /** How far his eyes are shut: a blink every few seconds, screwed up at a blow, and closed (or nearly) when he is dead. */
    const lid = (a) => {
      if (a.dead) return Math.min(1, a.stateT * 1.3) * (own(a.id, 12) < 0.3 ? 0.5 : 1);
      if (a.state === 'hit' || a.state === 'stagger') return 0.8;
      const every = 2.2 + 3.4 * own(a.id, 13), t = ((battle.time / every + own(a.id, 14)) % 1) * every, wink = Math.max(0, 1 - Math.abs(t - 0.09) / 0.09);
      return Math.max(wink, a.state === 'attack' ? 0.3 : 0);
    };
    /** How far his mouth is open: a shout as he strikes or charges, a cry when he is hurt, panting when he is spent, and slack in death. */
    const mouth = (a) => {
      const loud = own(a.id, 15); if (a.dead) return a.stateT < 0.7 ? 0.75 * Math.max(0, 1 - Math.max(0, a.stateT - 0.25) / 0.45) + 0.14 * loud : 0.14 + 0.28 * loud * (loud > 0.4);
      if (a.state === 'hit' || a.state === 'stagger') return 0.45 + 0.5 * loud;
      if (a.state === 'attack') return (loud > 0.2) * (0.5 + 0.5 * loud) * Math.min(1, a.stateT * 5);
      const t = battle.time / (1.6 + 2.2 * own(a.id, 16)) + loud * 40, turn = own(a.id + Math.floor(t) * 3.1, 17), swell = Math.sin(Math.min(1, (t % 1) * 1.35) * Math.PI) ** 0.6;
      if (a.speed > 2.9 && !a.routing) return turn < 0.75 ? (0.65 + 0.35 * loud) * swell : 0.12; // (running at them, most of them roar)
      if (a.target && !a.routing && turn < 0.35) return (0.4 + 0.5 * loud) * swell;
      return a.speed > 2.4 || a.routing ? 0.16 + 0.12 * Math.sin(battle.time * 7 + a.id) : 0;
    };
    const show = (a, x, y, z, rowA, rowB, blend, stow) => { poise.shown(a.id, rowA, rowB, blend); crowd.look = glance(a); crowd.lid = lid(a); crowd.mouth = mouth(a); const J = jolts.read(a), yw = a.dead ? a.yaw + (own(a.id, 1) - 0.5) * 1.3 * Math.min(1, a.stateT * 1.4) : a.yaw + J.twist; if (!rider) { const f = elbows.fore[a.id], d = elbows.side[a.id]; if (f || d) { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); x += f * s + d * c; z += f * c - d * s; } x += J.dx; z += J.dz; if (a.dead && !a.aloft && !a.piece && !battle.town) y += heightAt(x, z) - heightAt(x - J.dx, z - J.dz); } if (banners.gone(a, models[a.id])) stow = 12; else if (banners.holds(a)) stow |= 2; crowd.who = a.id; crowd.up = (a.climb > 0 && !a.span) || (a.aloft && a.rise < 1); crowd.add(models[a.id], x, y, z, yw, rowA, rowB, blend, a.scale, tints[a.id], stow, marks.dirt[a.id], marks.bloodOn(a.id), rider ? tilt.roll : J.roll, rider ? tilt.pitch : J.pitch); if (hand.pitch !== null || pins.has(a.id)) pins.crowd(a.id, camera.position, x, y, z, yw, rowA, rowB, blend, a.scale, stow, hand.pitch, hand.torch); if (a.colours && banners.holds(a)) banners.held(a, x, y, z, yw, rowA, rowB, blend, a.scale); if (hand.dropped && !skipping) fire.drop(a.x + Math.cos(a.yaw) * 0.4, a.y, a.z - Math.sin(a.yaw) * 0.4); };
    const spearAt = (a) => a.st.spear && !a.bearer && !a.sword && hand.low >= 0.5;
    const C = bake.clips, STANCES = { guard: ['shift1', 'ready', 'shift2', 'crouch', 'shift3', '', 'shift4', 'shift2', 'shift1'], stand: ['ready', '', '', ''], wild: ['shift1', 'guardLoose', 'shift2', 'guardLoose', 'crouch', 'shift3', 'guardLoose', 'shift4', '', 'shift1'] }; // (wild: a warrior lets his sword swing, if there is room for it)
    // foot who see horse coming at them set their shields and get down behind them (only to look at: what it is worth is in rideDown)
    ridden.clear();
    for (const u of battle.units) { const c = u.cav, g = c && c.phase === 'charge' && !u.routed && c.target; if (g && !g.mounted && !g.bow && !g.spears && !g.routed && (u.cx - g.cx) ** 2 + (u.cz - g.cz) ** 2 < 30 ** 2) ridden.add(g); }
    if (p.mounted && !p.dead && p.speed > 6) for (const u of battle.units) { // (and when it is the player who is coming)
      const dx = u.cx - p.x, dz = u.cz - p.z, d = Math.hypot(dx, dz); if (u.team !== p.team && u.alive > 0 && !u.mounted && !u.bow && !u.spears && !u.routed && d < 26 && (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) > d * 0.75) ridden.add(u); }
    for (const a of battle.agents) {
      if (a.gone || a === p) continue;
      if (!enemyNear && a.team !== p.team && !a.dead && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 144) enemyNear = true;
      if (a.beast) {
        lie(a, coats[a.id].tilt ||= { roll: 0, pitch: 0 }, mode === 'play' ? dt : 0, 0.05); herdart.draw(a, mode === 'play' ? dt * calm : 0, tilt, coats[a.id], marks, battle.time + still, camera.position);
        const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < 17 && a.speed > 0.8 && !a.dead) tremble = Math.max(tremble, 0.62 * (1 - d / 17) * Math.min(1, a.speed / 4)); continue;
      }
      if (a.unit?.sortie) hands.tor[a.id] ||= 1; else if (hands.tor[a.id] && !battle.weather.night) hands.tor[a.id] = 0; // (men going out to burn an engine have torches, whatever the hour)
      hand = hands.step(a, mode === 'play' ? dt * calm : 0); rider = a.mounted && !a.dead;
      if (rider && a.speed > 5) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < 11) tremble = Math.max(tremble, 0.5 * (1 - d / 11) * Math.min(1, a.speed / 9)); }
      if (!a.dead && !a.mounted) elbows.give(battle, a, AUTO && dt < 0.004 ? 1 : mode === 'play' ? dt * calm : 0, a.climb > 0 || a.crew || a.work || a.carry || a.aloft || a.piece || a.raise != null || (battle.town && a.y > heightAt(a.x, a.z) + 0.3));
      poise.look(a); const way = ways.now(a, a.anim, battle.time, a.mounted), before = ways.was(a, a.prevAnim), nowT = ways.t(a, battle.time), wasT = ways.wasT(a, battle.time);
      let x = a.x, y = a.y, z = a.z, now = C[way], was = C[before];
      if (a.mounted) {
        // the horse, and the man on its back (or coming off it)
        const h = (a.dead && strays.get(a)) || a; // (his own under him; or, if it has got away from under him, wherever it has got to)
        lie(h, coats[a.id].tilt ||= { roll: 0, pitch: 0 }, mode === 'play' ? dt : 0, 0.24);
        const coat = coats[a.id], k = HORSE_SCALE * coat.size, row = clipRow(C[h.hAnim], h.hT);
        crowd.who = 2048 + a.id; if (!h.gone) crowd.add('horse', h.x, h.y, h.z, h.yaw, row, h.hBlend > 0 ? clipRow(C[h.hPrev], h.hPrevT) : row, h.hBlend, k, coat, LOOSE, marks.dirt[a.id] * 0.9, marks.bloodOn(a.id) * 0.5, tilt.roll, tilt.pitch);
        saddle(a, a.yaw, k, a.scale); sway(a.yaw);
        const shoots = a.st.shoots && !hand.knife, inSaddle = (n) => (n === 'throw' && a.turned > 0.45 ? C.m_throwL : n === 'shoot' ? (Math.abs(a.turned) > 2.1 ? C.m_shootB : a.turned > 0.85 ? C.m_shootL : C.m_shootF) : shoots && BOWMAN[n] ? C.m_b_stand : C['m_' + n]);
        was = inSaddle(before) || (shoots ? C.m_b_stand : C.m_ready);
        if (a.dead) {
          const f = Math.min(1, a.stateT / 0.55), out = f * (2 - f) * 1.25 * coat.side;
          x += Math.cos(a.yaw) * out; z -= Math.sin(a.yaw) * out; y = heightAt(x, z) + (a.y - heightAt(a.x, a.z)) + seat0 * k * (1 - f * f);
        } else {
          x += seat.x; y += seat.y; z += seat.z; now = inSaddle(way);
          if (hand.lance) { const e = hand.low * hand.low * (3 - 2 * hand.low); show(a, x, y, z, clipRow(C.x_couch, a.animT), clipRow(C.x_carry, a.animT), 1 - e, hand.stow); continue; }
          // riding with nothing else to do, he leans into the gallop
          const easy = !now || a.anim === 'ready' || a.anim === 'stand', lean = leans[a.id] += ((easy && a.speed > 5 ? 1 : 0) - leans[a.id]) * Math.min(1, (dt || 0.016) * 4);
          now ||= shoots ? C.m_b_stand : C.m_ready;
          if (lean > 0.02 && a.blend <= 0 && easy && !hand.carry && hand.draw < 0) {
            show(a, x, y, z, clipRow(shoots ? C.m_b_ride : C.m_ride, a.animT), under(a, lean, clipRow(now, a.animT)), 1 - lean, hand.stow);
            continue;
          }
        }
      } else if (a.yielded) {
        // down on his knees, and what he was carrying lies where he threw it; after a while his arms get tired
        const t = battle.time - a.yielded, low = Math.max(0, Math.min(1, (t - 7 - 9 * own(a.id, 5)) / 1.1)), ease = (k) => k * k * (3 - 2 * k), d = a.st.bow ? C.deathBack : C.death;
        if (t < 0.7) show(a, x, y, z, clipRow(C.yield, a.animT), clipRow(C.jog, a.prevT || 0), 1 - ease(Math.max(0, Math.min(1, t / 0.7))), 10);
        else show(a, x, y, z, clipRow(C.yieldLow, a.animT), clipRow(C.yield, a.animT), 1 - ease(low), 10);
        crowd.who = -1; const row = clipRow(d, d.duration * Math.min(1, 0.45 + t)), gx = x + Math.sin(a.yaw) * 0.7, gz = z + Math.cos(a.yaw) * 0.7;
        crowd.add(models[a.id], gx, heightAt(gx, gz) + 0.06, gz, a.yaw + (own(a.id, 7) - 0.5) * 1.6 + 2.6, row, row, 0, a.scale, tints[a.id], 20, marks.dirt[a.id], marks.bloodOn(a.id)); continue;
      } else if (a.st.bow) { const free = (n) => C[n === 'shoot' && a.st.sling ? 'sling' : (hand.knife && (n === 'ready' || n === 'guard') ? '' : BOWMAN[n]) || n]; now = free(way); was = free(before); } // (on his guard with a knife, he stands like anybody else)
      let stow = a.dead ? hand.stow : STOW[a.anim] || (a.piece && a.served ? 3 : hand.stow);
      if (a.st.spear && !a.bearer && !a.sword) {
        const up = C[UPRIGHT[a.anim]], lev = C['l_' + way] || C[LEVEL[a.anim]];
        if (up && hand.low < 1 && a.blend <= 0 && !a.dead && !a.carry && joy[a.id] <= 0 && !(joyT[a.id] > battle.time)) { show(a, x, y, z, clipRow(up, a.animT), clipRow(lev || up, a.animT), hand.low, stow); continue; }
        now = hand.low < 0.5 && up ? up : lev || now;
        const w = C[UPRIGHT[a.prevAnim]]; was = hand.low < 0.5 && w ? w : C['l_' + before] || C[LEVEL[a.prevAnim]] || was;
      }
      if (hand.carry) { const m = a.mounted ? 'm_' : ''; if (a.mounted ? UPRIGHT[a.anim] || !C['m_' + a.anim] : UPRIGHT[a.anim]) now = C[m + (a.mounted ? 'j_stand' : UPRIGHT[a.anim])]; if (!a.mounted && UPRIGHT[a.prevAnim]) was = C[UPRIGHT[a.prevAnim]]; }
      if (a.carry && !a.dead && CARRY[a.anim]) { now = C[CARRY[a.anim]]; was = C[CARRY[a.prevAnim] || a.prevAnim]; stow = 1; }
      if (a.dead) { // no two fall quite alike: half of them the other way about, some slower than others
        const way = fallOf(a.anim, own(a.id, 33), a.sx !== undefined || a.mounted || a.drop > 0 || a.aloft), fall = (a.st.spear && !a.bearer && !a.sword ? 'l_' : '') + way; now = C[fall] || now; if (own(a.id, 2) < 0.5 && C[fall + 'L']) now = C[fall + 'L'];
        const rowA = clipRow(now, a.animT * (0.82 + 0.36 * own(a.id, 4)));
        show(a, x, y, z, rowA, a.blend > 0 ? poise.prior(a, clipRow(was, wasT)) : rowA, a.blend, stow); continue;
      }
      // the blow is over as far as the rules go, but he has not got over it yet
      const over = hand.draw < 0 && joy[a.id] <= 0.01 && sets[a.id] <= 0.01 && !a.carry ? ways.still(a, battle.time) : null;
      if (over) { const spear = a.st.spear && !a.bearer && !a.sword, c = C[(a.mounted ? 'm_' : spear ? (hand.low < 0.5 ? '-' : 'l_') : '') + over.way]; if (c) { const k = Math.min(1, over.left / EASE); show(a, x, y, z, clipRow(c, over.t), clipRow(now, nowT), 1 - k * k * (3 - 2 * k), stow); continue; } }
      const how = joyHow[a.id], beating = how === BEATING && !a.st.bow && !a.mounted, glad = a.state === 'idle' && joyT[a.id] > battle.time && Math.abs(a.speed) < (beating ? 2.2 : 0.8) && !a.carry && !a.crew && !(a.climb > 0) && !a.aloft && !a.piece && a.blend <= 0;
      if (joy[a.id] > 0 || glad) joy[a.id] = Math.max(0, Math.min(1, joy[a.id] + (glad ? 3 : -5) * (dt || 0.016)));
      if (joy[a.id] > 0.01 && a.blend <= 0) {
        if (beating) { const going = Math.abs(a.speed) > 0.5; show(a, x, y, z, going ? clipRow(C.beatWalk, a.animT * (C.beatWalk.duration / C.walk.duration)) : clipRow(C.beat, battle.time + 0.07 * own(a.id, 6)), under(a, joy[a.id], clipRow(now, a.animT)), 1 - joy[a.id], stow); continue; }
        const c = a.mounted ? (a.st.shoots ? C.m_b_cheer : C.m_cheer) : a.st.bow ? C.b_cheer : how === JEER ? C.jeer : C.cheer;
        show(a, x, y, z, clipRow(c, battle.time * (0.85 + 0.3 * own(a.id, 5)) + own(a.id, 6) * 3), under(a, joy[a.id], clipRow(now, a.animT)), 1 - joy[a.id], stow); continue;
      }
      if (hand.draw >= 0 && a.blend <= 0) { // eased in from whatever he was doing, and out again
        const c = C[(a.mounted ? 'm_' : '') + (TYPES[models[a.id]]?.faction === 'rome' ? 'drawR' : 'drawL') + hand.gait], u = hand.draw;
        show(a, x, y, z, clipRow(c, u * c.duration), under(a, Math.min(1, u * 7), clipRow(now, a.animT)), Math.max(0, 1 - u * 7, (u - 0.82) / 0.18), stow); continue;
      }
      const down = !a.mounted && a.state === 'idle' && a.unit && ridden.has(a.unit) && Math.abs(a.speed) < 1.4 && a.slot < a.unit.cols * 2 && !a.bearer && !a.crew && !a.aloft && !a.piece && !a.work && !(a.climb > 0) && !a.st.bow && !a.routing;
      const pulls = !a.mounted && a.seeks !== null && a.seeks.hand === a; // (down on one knee to work a standard out of the ground)
      if (sets[a.id] > 0 || down || pulls) sets[a.id] = Math.max(0, Math.min(1, sets[a.id] + (pulls ? 5 : down ? 1 / (0.3 + 0.4 * own(a.id, 21)) : -4) * (dt || 0.016))); if (AUTO && !dt) sets[a.id] = +(down || pulls);
      if (sets[a.id] > 0.01 && a.blend <= 0 && a.anim !== 'crouch') { const k = sets[a.id]; show(a, x, y, z, clipRow(C.crouch, a.animT), under(a, k, clipRow(now, a.animT)), 1 - k * k * (3 - 2 * k), stow); continue; }
      // on his guard, or waiting in the ranks, each has a stance of his own, and shifts in and out of it in his own time
      const rowA = clipRow(now, nowT), stance = !a.mounted && !a.carry && !a.crew && !a.aloft && !a.piece && !a.work && !(a.climb > 0) ? STANCES[a.anim] || (a.blend > 0 && STANCES[a.prevAnim]) : null;
      if (stance && a.st.bow && !a.st.sling && !a.bearer && !hand.knife && !a.isPlayer) { // a bowman stands as he likes to, and goes back to it after every shot
        const mine = C[waits(own(a.id, 31), a.arrows > 0)], row = clipRow(mine, battle.time * (0.85 + 0.3 * own(a.id, 5)) + own(a.id, 6) * 9), into = STANCES[a.anim];
        show(a, x, y, z, into ? row : rowA, a.blend > 0 ? (STANCES[a.prevAnim] ? row : poise.prior(a, clipRow(was, wasT))) : into ? row : rowA, a.blend, stow); continue;
      }
      if (stance && (!a.st.bow || hand.knife)) {
        // (on his guard he shifts his feet and weighs his man up for most of the time; standing in the ranks he eases his weight now and then)
        const o = own(a.id, 31), of = stance === STANCES.guard && warrior(a) ? STANCES.wild : stance, name = of[Math.floor(o * of.length)], alt = name && C[(spearAt(a) ? 'l_' : '') + name], moves = name.startsWith('shift'), s = Math.sin(battle.time * (0.3 + 0.35 * own(a.id, 32)) + o * 40);
        const w = alt ? Math.max(0, Math.min(1, (s + (moves ? 0.85 : 0.35)) * 1.6)) * (name === 'crouch' ? 0.5 : moves ? 1 : name === 'guardLoose' ? elbows.ease(battle, a, dt || 0.016) : 0.92) * ways.settled(a, battle.time) : 0, altT = moves ? battle.time * (0.85 + 0.3 * own(a.id, 5)) + own(a.id, 6) * 9 : a.animT;
        if (w > 0.02 && a.blend <= 0) { show(a, x, y, z, clipRow(alt, altT), rowA, 1 - w * w * (3 - 2 * w), stow); continue; }
      }
      show(a, x, y, z, rowA, a.blend > 0 ? poise.prior(a, clipRow(was, wasT)) : rowA, a.blend, stow);
    }
    // the men on the roofs of the town
    for (const f of battle.streets?.folk || []) {
      crowd.who = -1; const C0 = f.dead ? C.deathBack : f.state === 'throw' ? C.throw : C.stand, t = f.state === 'idle' ? battle.time * 0.9 + f.look * 7 : f.stateT, row = clipRow(C0, Math.min(t, f.state === 'idle' ? 1e9 : C0.duration)), ease = f.dead ? Math.min(1, f.stateT / 0.15) : f.state === 'throw' ? Math.min(1, f.stateT / 0.2, (C0.duration - f.stateT) / 0.25) : 1 - f.low;
      crowd.add(FOLK[f.id % FOLK.length], f.x, f.y, f.z, f.yaw, row, clipRow(f.low > 0 && !f.dead ? C.crouch : C.stand, battle.time), 1 - Math.max(0, ease), 0.95 + 0.1 * f.look, tunics[f.id % tunics.length], 10, 0.2, 0);
    }
    // the player's own horse, under him or standing where he left it
    const ph = p.horse;
    if (ph) {
      lie(ph, ph.tilt ||= { roll: 0, pitch: 0 }, mode === 'play' ? dt : 0, 0.3);
      const k = HORSE_SCALE * 1.03, row = clipRow(C[ph.hAnim], ph.hT);
      crowd.who = 4095; crowd.add('horse', ph.x, ph.y ?? heightAt(ph.x, ph.z), ph.z, ph.yaw, row, ph.hBlend > 0 ? clipRow(C[ph.hPrev], ph.hPrevT) : row, ph.hBlend, k, myHorse, LOOSE, marks.dirt[p.id] * 0.9, marks.bloodOn(p.id) * 0.4, tilt.roll, tilt.pitch);
      saddle(ph, ph.yaw, k, 1); sway(ph.yaw); perch.x = ph.x + seat.x; perch.y = (ph.y ?? heightAt(ph.x, ph.z)) + seat.y; perch.z = ph.z + seat.z; perch.yaw = ph.yaw;
    }
    if (AUTO && params.get('lineup')) { // test: one man with each face, shoulder to shoulder, turned to face along -z
      const [type, lx, lz] = params.get('lineup').split(','); crowd.who = -1; const film = C[params.get('clip')]; let row = clipRow(/^archer|^slinger/.test(type) ? C.b_stand : C.stand, 0.5);
      for (let f = 0; f < FACES; f++) { const x = +lx + (f - (FACES - 1) / 2) * (film ? 1.5 : 0.62); if (film) row = clipRow(film, (film.duration * f) / (FACES - 1)); /* (clip=name: one motion, from its beginning to its end) */ if (params.has('lids')) crowd.lid = f / (FACES - 1); if (params.has('mouths')) crowd.mouth = f / (FACES - 1); crowd.add(type, x, heightAt(x, +lz), +lz, film ? Math.PI / 2 : Math.PI, row, row, 0, 1, { cloth: lin(0x8a2a22), accent: lin(0x7d2a22), skin: lin(SKIN[f % SKIN.length]), face: f }); }
    }
    // (the sun's shadow maps are laid out first: who is drawn on them depends on where they lie)
    if (V) focus.set(mix3(camera.position.x, look.x), 0, mix3(camera.position.z, look.z)); else if (command.k > 0.5) focus.set(command.x, 0, command.z); else focus.set((testCam ? fx : watch ? watch.x : p.x) + sy * 16, 0, (testCam ? fz : watch ? watch.z : p.z) + cy * 16);
    world.update(camera, focus, !!FREEZE);
    crowd.end(); { const U = figure.userData.mesh.material.userData.uniforms, u = U.pace, go = Math.min(1, Math.abs(p.speed) / 9); U.uSeat.value = p.mounted && !p.dead ? 1 : 0; const up = !p.dead && (p.rung || (p.climb > 0 && !p.span)) ? 1 : 0; U.uUp.value += (up - U.uUp.value) * Math.min(1, AUTO && !dt ? 1 : (mode === 'play' ? dt : 0) * 7); u.value += (go - u.value) * Math.min(1, (mode === 'play' ? dt : 0) * 3); }
    marks.send(performance.now() / 1000); shadeGround(battle.agents, [p.horse], camera, onGround);
    figure.userData.mesh.material.userData.uniforms.wear.value.set(marks.dirt[p.id], marks.bloodOn(p.id));
    drawFire(mode === 'play' ? Math.min(dt, 0.1) : 0);
    if (mode === 'play') bluster.tick(battle, noise);
    drawDust(mode === 'play' ? Math.min(dt, 0.1) : 0); drawCrows(mode === 'play' ? Math.min(dt, 0.1) : 0);
    figure.userData.mesh.material.userData.uniforms.faceIndex.value = lidded(FACE_OF[myFace] ?? 3, lid(p), mouth(p));
    if (AUTO && params.get('pose')) { const [n, t = 0] = params.get('pose').split(','); view.held = [n, +t]; } // test: pose=x_thrust,0.2
    { const way = ways.now(p, p.anim, battle.time, p.mounted); view.hurt = p.state === 'hit' || p.state === 'stagger' ? { way, t: ways.t(p, battle.time) } : null; view.took = took && p.state === 'guard' && battle.time - took.at < 0.6 ? { way: took.way, t: battle.time - took.at } : null; }
    view.talk = talk ? talk.t : null; view.glad = joyT[p.id] > battle.time;
    { const A = battle.archer; view.slope = A?.drawing && A.at ? loft(A.at.d, A.at.y - p.y - (p.mounted ? 2.3 : 1.5), A.v || 50, 9.8).slope : 0; }
    view.update(p, mode === 'play' ? dt * calm : 0, enemyNear, p.mounted ? seat : null, yaw, tilt, ph && !ph.dead ? perch : null);
    const up = poised(p) && !(view.sheathT > 0); if (up || pins.has(p.id)) pins.figure(p.id, figure, p.y, figure.userData.mesh.material.userData.uniforms.stow.value, up ? p.yaw : null);
    if (p.colours && !p.dead) banners.slung(p, figure); banners.end();
    slung.visible = !!ph && !ph.dead && !!battle.lance && battle.lance.left > 0 && figure.userData.mesh.material.userData.uniforms.stow.value < 32;
    if (slung.visible) { slung.position.set(-0.45, 0.5, -0.35).applyEuler(slung.rotation.set(tilt.pitch, ph.yaw, tilt.roll, 'YXZ')).add(perch); slung.rotation.set(-tilt.pitch - 0.72, ph.yaw + Math.PI - 0.05, -tilt.roll, 'YXZ'); }
    drawJavelins();
    audio.frame(battle, camera, yaw, dt || 0.016, mode === 'play');

    command.draw();
    if (mode === 'play') { hud.radar.draw(battle, command.k > 0.5 ? command : { x: (watch || p).x, z: (watch || p).z, yaw }, command.on ? command.selected : null, dt || 0.016); hud.fov = fovNow; hud.update(battle, input, dt); if (!AUTO || params.has('tips')) tips.update(battle, dt, command.on || !!opening || !!ending); }
    hud.standards(mode === 'play' && !testCam && !opening && !ending ? battle : null, camera, p, command.on);
    hud.chief(mode === 'play' && !testCam && !opening && !ending ? battle.chief : null, camera, p, command.on);
    if (!params.has('norender') || window.__draw) { // test: run the battle at full speed without drawing it
      if (post) { const low = p.dead ? (watch ? 0 : 0.8) : Math.max(0, 0.38 - p.hp / p.maxHp) / 0.38; faint += (low * (1 + (p.dead ? 0 : 0.16 * Math.sin(battle.time * 7.5) * low)) - faint) * (AUTO && !dt ? 1 : Math.min(1, dt * (p.dead ? 1.5 : 3))); post.wound(command.k > 0.5 || battle.result ? 0 : Math.min(1, faint)); }
      pace.begin(); if (post) post.render(world.scene, camera, world.front, dt, mode !== 'play'); else renderer.render(world.scene, camera); pace.end();
      if (post && AUTO && frames + 1 === (FREEZE || 3) && params.get('settle') !== '0') for (let i = 0; i < +(params.get('settle') || 9); i++) post.render(world.scene, camera, world.front, 0, true); // test: let a still picture settle
      figure.userData.keep();
    }

    if (mode === 'play' && (!AUTO || params.has('pace'))) { if (post) pace.aim(!!drawn, dt); pace.frame(now); meter.show(pace, dt); } else pace.rest(0.5);
    if (++frames === (FREEZE || 3)) window.DONE = true;
  }

  /**
   * Fight one battle. options: build({ seed, heightAt, timing, town }) -> Battle, field (see world.setField), intro { sub, fine },
   * exit (label of the button that ends it), withdraw (label for quitting from the pause screen).
   * Resolves with the finished Battle.
   */
  function run(options) {
    opts = options;
    const field = { seed, ...options.field };
    if (AUTO && params.get('town')) { const [culture, walls, side, camp] = params.get('town').split(','); field.town = { culture, walls: +walls, camp: camp === 'camp' }; field.defender = +side || 1; } // test: put a town on the field
    const town = world.setField(field);
    battle = options.build({ seed: seed++, heightAt, timing, town });
    battle.setTown(town); battle.setGround(world.waterHere()); battle.setWeather(WEATHER[world.field.weather], world.field.snow);
    let hero = options.hero || newHero();
    if (params.get('hero')) { const [g, k = 0] = params.get('hero').split(','); hero = newHero(); SLOTS.forEach((s, i) => (hero.gear[s] = +(g[i] ?? g[0]))); for (const s in SKILLS) hero.skills[s] = +k; for (const s in TREE) hero.bow[s] = +k > 1 ? 1 : 0; } // test: hero=33333,2 sword, shield, armour, helmet and horse, and a rank in every skill
    const mates = options.mates || (params.get('mates') ? params.get('mates').split(',').map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), skill: 3 })) : []); if (mates.length) battle.addMates(mates); // (test: mates=ferox,dagomar)
    dress(outfit(hero)); battle.equip(worth(hero)); battle.arm(params.get('arms') !== 'sword'); battle.armBow(); view.lance = view.bowed = null;
    if (params.has('bow')) { battle.archer.swap(); battle.archer.swapT = 0; } // test: with the bow out
    myFace = options.face ?? (params.has('face') ? +params.get('face') : null); figure.userData.mesh.material.userData.uniforms.tintSkin.value.set(DARK.has(myFace) ? 0xbf9474 : 0xf0d6be);
    battle.setLevel(params.has('level') ? +params.get('level') : settings.battle);
    battle.fame = hero.level; battle.heralds = !AUTO || params.has('heralds'); // (the enemy's commander may call out a player who is there to hear it)
    battle.sides ??= ['Rome', 'Gauls'];
    for (const [i, name] of ['--rome', '--gaul'].entries()) { if (battle.colours?.[i]) hud.el.style.setProperty(name, battle.colours[i]); else hud.el.style.removeProperty(name); }
    tints = battle.agents.map((a) => {
      const h = (n) => Math.floor(((a.seed * 9973 * n) % 1) * 1000), lk = a.unit?.look || DEFAULT_LOOK[a.team];
      return { cloth: a.chief ? lin(lk.bearer && lk.bearer !== 'standard_gaul' ? 0xe4dcc6 : 0xb5852e) : lin(lk.cloth[h(1) % lk.cloth.length], 0.82 + (h(2) % 32) / 100), accent: lin(lk.accent[h(4) % lk.accent.length]), skin: lin((lk.bearer === 'standard_gaul' ? FAIR : SKIN)[h(3) % (lk.bearer === 'standard_gaul' ? FAIR : SKIN).length]), face: (lk.faces || ANY_FACE)[h(5) % (lk.faces || ANY_FACE).length] };
    });
    banners.lookOf = (S) => ({ kind: TYPES[models[S.first.id]]?.standard || 'disc', cloth: tints[S.first.id].cloth, accent: tints[S.first.id].accent });
    // which model each man wears: the unit's standard bearer, or one of the variants of his troop type
    models = battle.agents.map((a) => {
      if (a.beast) return 'mahout';
      const lk = a.unit?.look || DEFAULT_LOOK[a.team];
      if (a.chief && !a.st.bow) return (lk.bearer || DEFAULT_LOOK[a.team].bearer) === 'standard_gaul' ? 'chief_gaul' : 'chief_civ';
      if (a.mate) return MATES[a.mate]?.[a.mounted ? 0 : 1] || (a.mounted ? 'eques' : 'centurion');
      if (a.type === 'legionary' && !a.bearer && a.unit.quality >= 1.19) return a.seed < 0.7 ? 'veteran' : 'veteran_b'; // (men who have seen it all before put their plumes on for it)
      if (a.bearer) return lk.bearer || DEFAULT_LOOK[a.team].bearer;
      const list = lk.models?.[a.type] || MODELS[a.type];
      return list ? list[Math.floor(a.seed * 9973) % list.length] : a.type;
    });
    // each horse: its coat and mane, the unit's colour for the saddle cloth, its size, and the side its rider comes off
    coats = battle.agents.map((a, i) => {
      if (!a.mounted) return null;
      if (a.beast) return dressed(a.unit?.look || DEFAULT_LOOK[a.team], Math.floor(a.seed * 97), lin);
      const h = (n) => Math.floor(((a.seed * 7919 * n) % 1) * 1000), [coat, mane] = COATS[h(1) % COATS.length];
      return { skin: lin(coat), accent: lin(mane), cloth: tints[i].cloth, face: (h(5) % 4) + 4 * (h(7) % 3 ? h(11) & h(13) & 15 : 0), size: 0.96 + (h(2) % 9) / 100, side: h(3) % 2 ? 1 : -1 };
    });
    groups = GROUPS.filter((g) => g === 'all' || battle.units.some((u) => u.team === TEAM.ROME && u.group === g));
    group = 'all';
    input.yaw = 0; input.pitch = 0.2;
    hud.reset(battle); tips.reset(); command.reset(battle);
    hud.setGroup(group, groups.length > 2 ? GROUP_LABEL[group] : null);
    watch = null; hurry = false; downT = 0; stops = 0; input.strike = false;
    resultTimer = 0; orbit = 0; acc = 0; shake = 0; tremble = 0; faint = 0; calm = 1; calmT = 0; lens.reset(); jolts = new Jolts(battle.agents.length); took = null; ways.clear(); strays.clear(); banners.clear(); poise.clear(battle.agents.length); elbows.clear(battle.agents.length); chargeAnnounced = false; beastSaid = {}; opening?.drop(); talk = opening = ending = null; still = 0; staging.clear(); caption.hidden = chaseEl.hidden = true; hud.el.classList.remove('talk'); lullAt = -99; oursSaid = -99; yieldSaid = lullSaid = ladderSaid = engineSaid = ramSaid = shovedSaid = boltSaid = tileSaid = rockSaid = gapSaid = harrySaid = false; fire.clear(); rubble.length = shards.length = 0; pins.clear(); herdart.clear(); dust.clear(world.field, WEATHER[world.field.weather]?.rain || 0); wallHint = 0; volleyAnnounced = false; arrowsAnnounced = false; horseSaid = -99; spitSaid = -99; horseWarned = false; camLift = 0; frames = 0; leans = new Float32Array(battle.agents.length); looks = new Float32Array(battle.agents.length).fill(NaN); joy = new Float32Array(battle.agents.length); joyT = new Float32Array(battle.agents.length); joyHow = new Uint8Array(battle.agents.length); bluster.clear(); sets = new Float32Array(battle.agents.length); marks.clear(battle.agents.length); if (battle.rampart) marks.besieged(battle.town); hands.clear(battle.agents, bake.clips, (a) => !!TYPES[models[a.id]]?.lance, (a) => battle.weather.night && !a.isPlayer && !a.mounted && !a.st.bow && !a.bearer && !a.crew && !a.chief && !a.mate && own(a.id, 41) < 0.18); lightUp();
    litter();
    if (params.has('foot')) battle.unhorse(battle.player, 'down'); // test: begin on foot
    if (params.get('ride')) battle.player.rein = +params.get('ride'); // test: begin with the horse put to this pace
    if (params.get('order')) for (const part of params.get('order').split(',')) { const [o, g] = part.split(':').reverse(); if (o === 'open') battle.openRanks(null, g || 'all'); else battle.order(o, null, g || 'all'); } // test: order=charge or order=foot:hold,horse:charge
    const skip = +(params.get('skip') || 0);
    skipping = true;
    let [until, more] = (params.get('until') || '').split(','); // test: until=alight,6 skips to six seconds after the first such event
    for (let t = 0; until ? t < 240 && (until !== '-' || (more -= STEP) > 0) : t < skip; t += STEP) { if (params.has('bot')) bot(); battle.step(STEP); marks.update(battle, STEP, onGround); strays.step(battle, STEP); if (until ? until === '-' && more < 4 : t > skip - 4) { camera.position.set(battle.player.x + 6, battle.player.y + 2, battle.player.z); drawDust(STEP); } if (t % 0.1 < STEP) drawCrows(0.1); if (until && battle.events.some((e) => e.type === until || ((e.type === 'lance' || e.type === 'beast') && e.what === until))) until = '-'; if (params.has('chase') && battle.events.some((e) => e.type === 'pursuit')) battle.order('charge'); /* test: chase=1 sends everybody after them */ handleEvents(); }
    if (params.has('stone') && battle.throwers?.list[+params.get('stone')]) { battle.step(STEP); if (battle.player.mounted) battle.unhorse(battle.player, 'down'); battle.step(STEP); { const p = battle.player, T = battle.throwers.list[+params.get('stone')], w = battle.throwers.post(T, 3); p.x = w.x; p.z = w.z; battle.throwers.take(p, T); } battle.step(STEP); } // test: put the player at a stone-thrower
    if (params.has('gun') && battle.rampart?.scorpions[+params.get('gun')]) { battle.step(STEP); battle.takeGun(battle.player, battle.rampart.scorpions[+params.get('gun')]); for (let t = 0; t < 2; t += STEP) battle.step(STEP); } // test: put the player at a bolt-thrower
    if (skip || until) for (let k = 0; k < 30; k++) for (const a of battle.agents) if (!a.gone) hands.step(a, 1 / 30); // (their hands as they would be by now)
    skipping = false;
    canvas.hidden = false; resize();
    window.__game = { banners, figure, noise, crows, strays, air(t) { for (; t > 0; t -= 0.1) { drawFire(0.1); drawDust(0.1); drawCrows(0.1); } }, stage(kind, t = 0) { opening = ending = null; if (kind === 'opening') { open(() => {}); for (; t > 0; t -= 0.1) { opening?.step(0.1, false); breathe(0.1); } } else { battle.result = kind; battle.endedAt ??= battle.time; close(); ending.t = t; } }, redraw: (cam, settle = 5) => { window.__cam = cam; frames = Math.max(0, FREEZE - 1); last = performance.now(); acc = 0; params.set('settle', settle); frame(); }, post, pad, command, hud, get dust() { return dust; }, get pins() { return pins; }, get marks() { return marks; }, battle, crowd, world, renderer, camera, input, view, audio, command };
    if (AUTO && params.get('say')) { const [id, t = 0] = params.get('say').split(','); speak(id); talk.t = +t; } // test: say=front,3 has him three seconds into it
    if (AUTO) { mode = 'play'; overlay.hidden = true; hud.show(!params.has('nohud')); if (params.has('sound')) audio.unlock().then(() => audio.begin(battle)); }
    else { mode = 'ready'; showOverlay('start'); }
    running = true; last = performance.now();
    requestAnimationFrame(frame);
    return new Promise((resolve) => { done = resolve; });
  }

  return { run, heightAt, terrains: TERRAINS, get battle() { return battle; } };
}
