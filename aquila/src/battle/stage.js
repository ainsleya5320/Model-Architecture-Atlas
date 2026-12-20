// The 3D battlefield as a reusable stage: loaded once, then handed one battle at a time.
import * as THREE from 'three';
import { createWorld, heightAt } from '../world/world.js';
import { loadRig } from '../soldier/body.js';
import { loadSoldierMaps } from '../soldier/material.js';
import { buildActionClips, bakeAnimations, clipRow } from '../soldier/anim.js';
import { Crowd } from '../soldier/crowd.js';
import { makeFigure } from '../soldier/figure.js';
import { TEAM, ORDERS } from './sim.js';
import { Input } from '../game/input.js';
import { PlayerView } from '../game/player.js';
import { Hud } from '../game/hud.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const AUTO = params.has('auto'); // test mode: no pointer lock, starts at once
const STEP = 1 / 60;
const LOW = params.get('q') === 'low';
const TYPES = ['legionary', 'centurion', 'auxiliary', 'levy', 'heavy', 'tribesman', 'noble'];
const DEFAULT_LOOK = [
  { cloth: [0x8a2a22, 0x92302a, 0x7e2620, 0x8d2c1e], accent: [0x7d2a22] },
  { cloth: [0x6b7a4a, 0x7a5a3a, 0x4a5a70, 0x8a7a55, 0x6a4a3a, 0x9a8a70, 0x5a6a5a, 0x7a4038], accent: [0x9a4a3a, 0x4a6a8a, 0xb09050, 0x5a7a4a, 0xa8a090, 0x70402c] },
];
const SKIN = [0xffffff, 0xf2dccb, 0xe6cbb5, 0xfff0e6];
const lin = (hex, v = 1) => { const c = new THREE.Color(hex); return [c.r * v, c.g * v, c.b * v]; };
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

export async function createStage() {
  const canvas = $('view'), overlay = $('overlay');
  const status = (text, frac) => { $('status').textContent = text; $('progress').firstElementChild.style.width = Math.round(frac * 100) + '%'; };
  overlay.hidden = false; canvas.hidden = false;
  $('progress').style.display = ''; $('status').style.display = ''; $('help').style.display = 'none'; $('begin').style.display = 'none'; $('leave').style.display = 'none';
  $('overlaySub').textContent = 'Marching to the field'; $('fine').textContent = ''; $('tally')?.remove();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: AUTO });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.5);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.15, 1600);
  function resize() {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  status('Surveying the ground…', 0.1); await nextFrame();
  const world = await createWorld(renderer, { grass: LOW ? 30000 : 70000, shadowSize: LOW ? 1024 : 2048 });
  status('Mustering the cohorts…', 0.45); await nextFrame();
  const [rig, maps] = await Promise.all([loadRig(), loadSoldierMaps(), Crowd.ready()]);
  const clips = buildActionClips(rig);
  status('Drilling…', 0.6); await nextFrame();
  const bake = bakeAnimations(rig, clips);
  status('Issuing arms…', 0.75); await nextFrame();
  const crowd = new Crowd(rig, maps, bake, Object.fromEntries(TYPES.map((t) => [t, t === 'centurion' ? 8 : 420])));
  world.scene.add(crowd.group);
  const figure = await makeFigure(rig, 'centurion', { tints: { cloth: 0x8f2a20, accent: 0xffffff, skin: 0xffffff } });
  world.scene.add(figure);
  const view = new PlayerView(figure, clips);
  const timing = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, { duration: c.duration, ...(c.userData.hit ? { hit: c.userData.hit, chamber: c.userData.chamber } : {}), ...(c.userData.speed ? { speed: c.userData.speed } : {}) }]));
  status('', 1);

  const hud = new Hud();
  const input = new Input(canvas);
  let battle = null, tints = [], mode = 'idle', acc = 0, shake = 0, resultTimer = 0, orbit = 0, opts = null, done = null, running = false, chargeAnnounced = false;
  let seed = +(params.get('seed') || 0) || (Date.now() % 100000);

  /** Test helper: drives the player at the nearest enemy and swings. */
  function bot() {
    const p = battle.player, I = battle.input;
    let best = null, bd = 1e9;
    for (const a of battle.agents) if (a.team !== p.team && !a.dead && !a.gone) { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } }
    if (!best || bd > 14 * 14) { I.mx = I.mz = 0; I.attack = I.block = false; return; }
    const d = Math.sqrt(bd), yaw = Math.atan2(best.x - p.x, best.z - p.z);
    input.yaw = I.aim = yaw;
    I.mx = d > 1.4 ? Math.sin(yaw) : 0; I.mz = d > 1.4 ? Math.cos(yaw) : 0; I.sprint = d > 8;
    const phase = (battle.time % 2.4) / 2.4;
    I.attack = d < 2.2 && phase < 0.3; I.attackDir = ['slash', 'thrust', 'overhead', 'backhand'][Math.floor(battle.time / 2.4) % 4];
    I.block = d < 3 && phase > 0.6; I.blockDir = 'left';
  }

  function showOverlay(kind) {
    overlay.hidden = false;
    $('progress').style.display = 'none'; $('status').style.display = 'none';
    const sub = $('overlaySub'), btn = $('begin'), fine = $('fine'), help = $('help'), leave = $('leave');
    $('tally')?.remove();
    btn.style.display = ''; leave.style.display = 'none';
    if (kind === 'start') { sub.textContent = opts.intro?.sub || 'A field battle'; fine.textContent = opts.intro?.fine || ''; btn.textContent = 'Take the field'; help.style.display = ''; }
    else if (kind === 'pause') {
      sub.textContent = 'Paused'; btn.textContent = 'Return to the field'; help.style.display = ''; fine.textContent = '';
      leave.style.display = ''; leave.textContent = opts.withdraw || 'Quit the field';
    } else {
      const p = battle.player, scale = battle.scale || 1, dead = (t) => Math.round(battle.agents.filter((a) => a.team === t && a.dead && a !== p).length * scale);
      sub.textContent = kind === 'victory' ? 'Victory — the enemy is broken' : battle.withdrawn ? 'You quit the field' : 'Defeat — your line has broken';
      help.style.display = 'none';
      const tally = document.createElement('p'); tally.id = 'tally'; tally.className = 'tally';
      tally.innerHTML = `${battle.sides[0]} dead: ${dead(TEAM.ROME)}<br>${battle.sides[1]} dead: ${dead(TEAM.GAUL)}<br>Felled by your own hand: ${p.kills}${p.dead ? '<br><i>You were carried from the field.</i>' : ''}`;
      btn.before(tally);
      btn.textContent = opts.exit || 'Leave the field'; fine.textContent = '';
    }
    btn.disabled = false;
  }
  function finish() {
    running = false; mode = 'idle';
    document.exitPointerLock?.();
    overlay.hidden = true; hud.show(false); canvas.hidden = true;
    const b = battle, d = done; done = null;
    d?.(b);
  }
  $('begin').addEventListener('click', () => {
    if (mode === 'result') return finish();
    if (mode !== 'ready' && mode !== 'pause') return;
    mode = 'play'; overlay.hidden = true; hud.show(true);
    input.lock();
  });
  $('leave').addEventListener('click', () => {
    if (mode !== 'pause') return;
    battle.withdraw(); handleEvents(); resultTimer = 0;
    mode = 'result'; showOverlay('defeat');
  });
  input.onLockChange = (locked) => { if (!locked && mode === 'play' && !AUTO) { mode = 'pause'; showOverlay('pause'); } };

  function handleEvents() {
    const p = battle.player;
    for (const e of battle.events) {
      switch (e.type) {
        case 'rout': hud.say(e.team === TEAM.GAUL ? `The enemy ${e.unit.name.toLowerCase()} breaks and runs.` : `${e.unit.name} is routing!`, e.team === TEAM.GAUL ? 'good' : 'bad'); break;
        case 'rallied': hud.say(`${e.unit.name} rallies.`, e.unit.team === TEAM.ROME ? 'good' : ''); break;
        case 'charge': if (!chargeAnnounced) { chargeAnnounced = true; hud.say('The enemy breaks into a charge.'); } break;
        case 'rally': hud.say('The men take heart at your call.', 'good'); break;
        case 'wound': if (e.b === p) shake = Math.min(1, shake + 0.25 + e.dmg / 60); break;
        case 'block': if (e.b === p) shake = Math.min(1, shake + 0.08); break;
        case 'parry': if (e.b === p) hud.say('Turned aside — strike now.', 'good'); break;
        case 'guardbreak': if (e.b === p) hud.say('Your guard is beaten down.', 'bad'); break;
        case 'death': if (e.b === p) hud.say('You have fallen. The line fights on without you.', 'bad'); break;
        case 'result': resultTimer = 4; break;
      }
    }
    battle.events.length = 0;
  }

  const focus = new THREE.Vector3(), look = new THREE.Vector3();
  let last = performance.now(), slow = 0, frames = 0;
  const FREEZE = AUTO && params.has('freeze') ? +params.get('freeze') || 3 : 0; // test mode: stop after this many frames
  function frame() {
    if (!running) return;
    if (!FREEZE || frames < FREEZE - 1) requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    const p = battle.player;

    if (mode === 'play') {
      const pressed = input.poll(dt);
      for (const code of pressed) {
        const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(code);
        if (n >= 0) battle.order(ORDERS[n]);
        if (code === 'KeyR') battle.input.rally = true;
      }
      if (params.has('bot')) bot();
      else {
        input.move(battle.input);
        Object.assign(battle.input, { aim: input.yaw, attack: input.attack, attackDir: input.attackDir, block: input.block, blockDir: input.blockDir });
      }
      acc += dt;
      for (let i = 0; i < 4 && acc >= STEP; i++) { battle.step(STEP); acc -= STEP; }
      if (acc > STEP) acc = 0;
      handleEvents();
      if (resultTimer > 0 && (resultTimer -= dt) <= 0) {
        if (!AUTO) { mode = 'result'; document.exitPointerLock?.(); showOverlay(battle.result); }
        else if (params.has('finish')) return finish(); // test: hand the result straight back
      }
    }

    if (AUTO && params.get('pstate')) { const [st, kind, t] = params.get('pstate').split(','); p.state = st; p.kind = kind; p.stateT = p.animT = +t; } // test: hold a pose
    // camera: over the right shoulder, or circling the body once the player is down
    let yaw = input.yaw, pitch = input.pitch, dist = 3.5, side = 0.5;
    if (p.dead) { orbit += dt * 0.12; yaw += orbit; pitch = 0.42; dist = 9; side = 0; }
    const testCam = params.get('cam') ? params.get('cam').split(',').map(Number) : null;
    if (testCam) { yaw = testCam[0]; pitch = testCam[1]; dist = testCam[2]; side = testCam[3] ?? side; }
    const sy = Math.sin(yaw), cy = Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    shake = Math.max(0, shake - dt * 2.5);
    const jx = (Math.random() - 0.5) * shake * 0.12, jy = (Math.random() - 0.5) * shake * 0.12;
    let fx = p.x, fy = p.y, fz = p.z;
    if (testCam && testCam.length > 5) { fx = testCam[4]; fz = testCam[5]; fy = heightAt(fx, fz); } // test: look from somewhere other than the player
    camera.position.set(fx - sy * cp * dist - cy * side + jx, fy + 1.95 + sp * dist + jy, fz - cy * cp * dist + sy * side);
    camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.35);
    look.set(fx - cy * side + sy * 12, fy + 1.75 - sp * 12 * 0.9, fz + sy * side + cy * 12);
    camera.lookAt(look);

    let enemyNear = false;
    crowd.begin(camera);
    const C = bake.clips;
    for (const a of battle.agents) {
      if (a.gone || a === p) continue;
      if (!enemyNear && a.team !== p.team && !a.dead && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 144) enemyNear = true;
      const rowA = clipRow(C[a.anim], a.animT);
      crowd.add(a.type, a.x, a.y, a.z, a.yaw, rowA, a.blend > 0 ? clipRow(C[a.prevAnim], a.prevT) : rowA, a.blend, a.scale, tints[a.id]);
    }
    crowd.end();
    view.update(p, mode === 'play' ? dt : 0, enemyNear);

    focus.set(p.x + sy * 16, 0, p.z + cy * 16);
    world.update(camera, focus);
    if (mode === 'play') hud.update(battle, input, dt);
    renderer.render(world.scene, camera);

    // If the machine is struggling, give up resolution before anything else.
    if (mode === 'play' && !AUTO) {
      slow = dt > 0.03 ? slow + dt : Math.max(0, slow - dt * 2);
      if (slow > 3 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); slow = 0; }
    }
    if (++frames === (FREEZE || 3)) window.DONE = true;
  }

  /**
   * Fight one battle. options: build({ seed, heightAt, timing }) -> Battle, intro { sub, fine },
   * exit (label of the button that ends it), withdraw (label for quitting from the pause screen).
   * Resolves with the finished Battle.
   */
  function run(options) {
    opts = options;
    battle = options.build({ seed: seed++, heightAt, timing });
    battle.sides ??= ['Rome', 'Gauls'];
    for (const [i, name] of ['--rome', '--gaul'].entries()) { if (battle.colours?.[i]) hud.el.style.setProperty(name, battle.colours[i]); else hud.el.style.removeProperty(name); }
    tints = battle.agents.map((a) => {
      const h = (n) => Math.floor(((a.seed * 9973 * n) % 1) * 1000), lk = a.unit?.look || DEFAULT_LOOK[a.team];
      return { cloth: lin(lk.cloth[h(1) % lk.cloth.length], 0.82 + (h(2) % 32) / 100), accent: lin(lk.accent[h(4) % lk.accent.length]), skin: lin(SKIN[h(3) % SKIN.length]) };
    });
    input.yaw = 0; input.pitch = 0.2;
    hud.reset(battle);
    resultTimer = 0; orbit = 0; acc = 0; shake = 0; chargeAnnounced = false; frames = 0;
    if (params.get('order')) battle.order(params.get('order'));
    const skip = +(params.get('skip') || 0);
    for (let t = 0; t < skip; t += STEP) { if (params.has('bot')) bot(); battle.step(STEP); handleEvents(); }
    canvas.hidden = false; resize();
    window.__game = { battle, crowd, world, renderer, camera, input, view };
    if (AUTO) { mode = 'play'; overlay.hidden = true; hud.show(!params.has('nohud')); }
    else { mode = 'ready'; showOverlay('start'); }
    running = true; last = performance.now();
    requestAnimationFrame(frame);
    return new Promise((resolve) => { done = resolve; });
  }

  return { run, heightAt };
}
