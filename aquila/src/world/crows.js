// Crows: a few turning high over the field from the first, more once blood is spilt, lower and nearer the dead as those pile up. When the lines first
// meet, the rest of them burst out of the trees. None by night, none in the rain; only for looks, and nothing on the field takes notice of them.
import * as THREE from 'three';
import { tracked } from '../render/chunks.js';
import { heightAt } from './world.js';

const MOST = 46, TAU = Math.PI * 2, U = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;

/** One bird, a metre across (they are drawn rather bigger than life, or nobody would see them), flying toward +z: a body, a fanned tail, and wings of two joints each. span: how far out along the wing a corner is, 0 to 1. */
function bird() {
  const pos = [], span = [], tri = (...p) => { for (const q of p) { pos.push(q[0], q[1], q[2]); span.push(q[3] || 0); } };
  const nose = [0, 0.005, 0.25], beak = [0, -0.012, 0.31], top = [0, 0.055, 0.03], keel = [0, -0.06, 0.04], rump = [0, 0.005, -0.18];
  for (const s of [1, -1]) {
    const side = [0.055 * s, 0, 0.05]; tri(nose, side, top); tri(nose, keel, side); tri(top, side, rump); tri(side, keel, rump); { const cheek = [0.036 * s, 0.006, 0.2], crown = [0, 0.042, 0.2], chin = [0, -0.03, 0.2]; tri(nose, cheek, crown); tri(nose, chin, cheek); tri(cheek, side, crown); tri(crown, side, top); tri(chin, side, cheek); tri(chin, keel, side); } tri(beak, [0.018 * s, 0, 0.24], nose);
    tri([0, 0.01, -0.06], [0.04 * s, 0.005, -0.08], [0, 0, -0.37]); tri([0.04 * s, 0.005, -0.08], [0.08 * s, 0, -0.34], [0, 0, -0.37]);
    const a = [0.04 * s, 0.02, 0.13, 0.04 * s], b = [0.04 * s, 0.02, -0.08, 0.04 * s], c = [0.27 * s, 0.02, 0.17, 0.5 * s], d = [0.25 * s, 0.02, -0.09, 0.5 * s];
    tri(a, c, b); tri(c, d, b);
    // the hand: long feathers in one broad blade, parted a little at the tip
    const e = [0.4 * s, 0.02, 0.14, 0.8 * s], f = [0.38 * s, 0.02, -0.07, 0.8 * s]; tri(c, e, d); tri(e, f, d);
    [[0.5, 0.1], [0.53, 0.045], [0.52, -0.02], [0.47, -0.075]].forEach(([x, z], i) => { const at = (k) => [mix(e[0], f[0], k), 0.02, mix(e[2], f[2], k), 0.8 * s]; tri(at(i / 4), [x * s, 0.02, z, s], at((i + 1) / 4)); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('span', new THREE.Float32BufferAttribute(span, 1)); g.computeVertexNormals(); return g;
}

export class Crows {
  constructor() {
    const geo = bird(), mat = new THREE.MeshStandardMaterial({ color: 0x0d0e12, roughness: 0.55, side: THREE.DoubleSide, flatShading: true });
    this.beat = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('beat', this.beat); // where in the stroke, and how deep it is
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float span; attribute vec2 beat;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float out1 = min(abs(span), 0.5) * 2.0, out2 = max(abs(span) - 0.5, 0.0) * 2.0, side = span < 0.0 ? -1.0 : 1.0; // the arm, and the hand a little behind it
          float arm = 0.1 + beat.y * 0.75 * sin(beat.x), hand = arm - 0.06 + beat.y * 0.75 * sin(beat.x - 1.1) - beat.y * 0.25; vec2 elbow = vec2(0.25 * cos(arm), 0.25 * sin(arm));
          float reach = abs(transformed.x) - 0.25; if (out2 > 0.0) { transformed.x = side * (elbow.x + reach * cos(hand)); transformed.y += elbow.y + reach * sin(hand); } else if (out1 > 0.0) { float r = abs(transformed.x); transformed.x = side * r * cos(arm); transformed.y += r * sin(arm); }
          transformed.y -= beat.y * 0.03 * sin(beat.x); }`);
    };
    this.mesh = tracked(new THREE.InstancedMesh(geo, mat, MOST)); this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.birds = []; this.at = new THREE.Vector3(); this.m = new THREE.Matrix4(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  /** A new field. weather: what sort of day it is; none fly by night or in the rain, fewer in snow. */
  begin(weather) {
    this.none = weather.night || weather.rain > 0.3; this.share = weather.snow ? 0.6 : 1; this.risen = false; this.birds.length = 0; this.focus = { x: 0, z: 0, low: 0 }; this.count = 0;
    if (!this.none) for (let i = 0; i < 6 * this.share; i++) this.join({ x: U(-90, 90), z: U(-90, 90), h: U(14, 30) });
  }
  join({ x, z, h, rising = false }) {
    if (this.birds.length >= MOST) return; const yaw = U(0, TAU), v = U(7.5, 10);
    this.birds.push({ x, y: heightAt(x, z) + h, z, px: x, py: 0, pz: z, yaw, v, bank: 0, pitch: 0, turn: Math.random() < 0.5 ? 1 : -1, r: U(14, 40), up: U(0, 1), ox: U(-34, 34), oz: U(-34, 34), stroke: U(0, TAU), flap: rising ? 1 : 0, bout: rising ? U(3, 6) : U(0, 3), size: U(1.15, 1.5), new: true });
  }
  /** The lines have met: they go up out of the trees on one side of the field. trees: places [x, z] where there are some, if any are known. */
  rise(trees = []) {
    if (this.risen || this.none) return; this.risen = true; const a = U(0, TAU), [x, z] = trees.length ? trees[Math.floor(Math.random() * trees.length)] : [Math.sin(a) * 95, Math.cos(a) * 95];
    for (let i = 0; i < 16 * this.share; i++) this.join({ x: x + U(-9, 9), z: z + U(-9, 9), h: U(4, 9), rising: true });
  }
  /** dead: how many lie on the field, mx, mz: about where; over: the fighting is done, and they come down for a nearer look. */
  tick(dt, { dead = 0, mx = 0, mz = 0, over = false } = {}) {
    const B = this.birds, F = this.focus; if (!B.length) { this.mesh.count = 0; return; }
    const k = Math.min(1, dt * 0.25), low = clamp(dead / 160, 0, 0.75) + (over ? 0.25 : 0); F.x += (mx * Math.min(1, dead / 12) - F.x) * k; F.z += (mz * Math.min(1, dead / 12) - F.z) * k; F.low += (low - F.low) * k;
    if (dt > 0 && this.risen && B.length < Math.min(MOST, 22 + dead / 9) * this.share && Math.random() < dt * 0.6) { const a = U(0, TAU); this.join({ x: Math.sin(a) * 135, z: Math.cos(a) * 135, h: U(12, 26) }); }
    B.forEach((b, i) => {
      if (dt > 0) {
        // round his own place in the wheel: outside it he turns in, inside it he carries on round
        const cx = F.x + b.ox * (1 - 0.35 * F.low), cz = F.z + b.oz * (1 - 0.35 * F.low), dx = cx - b.x, dz = cz - b.z, d = Math.hypot(dx, dz) || 1, r = b.r * (1 - 0.35 * F.low);
        const round = Math.atan2(dx, dz) - b.turn * (Math.PI / 2) * clamp(1.6 - (d / r - 0.4) / 0.9, 0, 1.25); let off = round - b.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
        const rate = clamp(off * 1.4, -0.95, 0.95); b.yaw += rate * dt; b.bank += (-rate * 0.75 - b.bank) * Math.min(1, dt * 2.5);
        const want = heightAt(b.x, b.z) + (13 + 17 * b.up) * (1 - F.low) + (5 + 10 * b.up) * F.low, climb = clamp((want - b.y) * 0.35, -2.6, b.flap > 0.3 ? 3.4 : 0.2); b.pitch += (-climb / b.v - b.pitch) * Math.min(1, dt * 1.8);
        b.px = b.x; b.py = b.y; b.pz = b.z; b.x += Math.sin(b.yaw) * b.v * dt; b.z += Math.cos(b.yaw) * b.v * dt; b.y += -b.pitch * b.v * dt; if (b.new) { b.new = false; b.px = b.x; b.py = b.y; b.pz = b.z; }
        // a few strokes, then a glide; he beats all the way when he has height to win
        b.bout -= dt; if (b.bout < 0) { b.beating = !b.beating; b.bout = b.beating ? U(1.2, 3.2) : U(1, 3.5); } const hard = want - b.y > 3 || b.beating ? 1 : 0.06; b.flap += (hard - b.flap) * Math.min(1, dt * 4); b.stroke += dt * (3 + 20 * b.flap * (0.85 + 0.15 * b.size));
      } else { b.px = b.x; b.py = b.y; b.pz = b.z; }
      this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.pitch, b.yaw, b.bank)), this.s.setScalar(b.size)); this.mesh.setMatrixAt(i, this.m); this.mesh.moved(i, b.x - b.px, b.y - b.py, b.z - b.pz); this.beat.setXY(i, b.stroke, b.flap);
    });
    this.mesh.count = B.length; this.mesh.instanceMatrix.needsUpdate = true; this.beat.needsUpdate = true;
  }
}
