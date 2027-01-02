// Standards that are not where they began (see standards.js for what becomes of them). A company's first bearer has his as
// part of himself; from the moment he is killed it is drawn here instead: spiked into the ground where he fell, upright in
// the left fist of the man who has taken it up, over the shoulder of an enemy making off with it, or slung on the player's
// back.
import * as THREE from 'three';
import { MeshBuilder } from '../soldier/meshbuilder.js';
import { standard } from '../soldier/kit.js';
import { TYPES, shieldMatrix } from '../soldier/types.js';
import { BREEZE } from '../world/bounce.js';
import { tracked } from '../render/chunks.js';

const KINDS = ['eagle', 'boar', 'disc'], MOST = 30, FOOT = 0.985, SUNK = 0.17; // (how far the spike is below the grip, and how deep it goes in)
const LEAN = 0.27, FALL = 0.34, SHIFT = 0.28; // radians off the upright, once it is in the ground; seconds to get there; and to go from there to a hand
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = V().set(0, 1, 0);

export class Banners {
  constructor(rig, maps, scene, pins, ground) {
    this.pins = pins; this.ground = ground; this.hand = shieldMatrix(rig); this.fist = V().setFromMatrixPosition(this.hand); this.staff = V().setFromMatrixColumn(this.hand, 1).normalize();
    this.sets = Object.fromEntries(KINDS.map((kind) => {
      const mb = new MeshBuilder(rig); standard(mb, new THREE.Matrix4(), 'hand_l', kind);
      const geo = new THREE.BufferGeometry(), put = (name, data, n) => geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), n));
      put('position', mb.pos, 3); put('normal', mb.nor, 3); put('uv', mb.uv, 2); put('color', mb.col, 3); put('tintMask', mb.tint, 3); put('sway', mb.sway, 1); geo.setIndex(mb.idx);
      const cloth = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3), accent = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3); geo.setAttribute('iCloth', cloth); geo.setAttribute('iAccent', accent);
      const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, map: maps.col, normalMap: maps.nor, roughnessMap: maps.orm, metalnessMap: maps.orm, metalness: 1, roughness: 1 });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uBreeze = BREEZE;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tintMask, iCloth, iAccent; attribute float sway; uniform vec3 uBreeze;')
          .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), iCloth, tintMask.x) * mix(vec3(1.0), iAccent, max(0.0, tintMask.y));')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            { float T = uBreeze.z, own = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, side = sin(T * 5.2 + own - sway * 5.0) + 0.45 * sin(T * 7.3 + own * 2.7 - sway * 9.0), gust = 0.55 + 0.45 * sin(T * 0.83 + own * 0.35);
              vec3 blown = vec3(uBreeze.x, 0.0, uBreeze.y) * gust + vec3(uBreeze.y, 0.0, -uBreeze.x) * side * 0.2; transformed += (blown * mat3(instanceMatrix)) * sway * 0.27; transformed.y += sway * sway * 0.03; }`);
      };
      const mesh = new THREE.InstancedMesh(geo, mat, MOST); mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0; scene.add(mesh); tracked(mesh);
      return [kind, { mesh, cloth, accent }];
    }));
    this.m = new THREE.Matrix4(); this.p = V(); this.q = Q(); this.t = V(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.s = V().set(1, 1, 1); this.y = V(); this.x = V(); this.z = V(); this.seen = new Map();
  }
  clear() { this.seen.clear(); for (const k of KINDS) this.sets[k].mesh.count = 0; }
  /** dt: how long since the last frame. */
  begin(dt) { this.dt = dt; for (const k of KINDS) this.sets[k].mesh.count = 0; }

  /** Whether the standard of a man who has been killed has gone from his hand. */
  gone(a, type) { return a.dead && !!TYPES[type]?.standard; }
  /** Whether this man has one in his fist that was not there to begin with, and so has his shield on his back. */
  holds(a) { return a.colours && a.colours.first !== a; }

  /** Upright in a man's left fist, or over his shoulder if it is not his side's. He is posed as crowd.js poses him. */
  held(a, x, y, z, yaw, rowA, rowB, blend, scale) {
    const S = a.colours, m = this.pins.bonePose('hand_l', x, y, z, yaw, rowA, rowB, blend, scale), ours = S.team === a.team, s = Math.sin(yaw), c = Math.cos(yaw);
    this.p.copy(this.fist).applyMatrix4(m); this.y.copy(this.staff).transformDirection(m);
    // (the fist keeps near where a man carries such a thing, whatever else his arms are doing, as it does in crowd.js)
    const seat = a.mounted ? 0 : 0.7, up = (ours ? 1.12 : 1.22) * scale; this.p.y += (y + up - this.p.y) * seat; this.p.x += (x + (0.3 * c + 0.2 * s) * scale - this.p.x) * 0.35 * (a.mounted ? 0 : 1); this.p.z += (z + (-0.3 * s + 0.2 * c) * scale - this.p.z) * 0.35 * (a.mounted ? 0 : 1);
    if (ours) this.y.set(this.y.x * 0.13, 1, this.y.z * 0.13); else this.y.set(-s * 0.62 + c * 0.16, 1, -c * 0.62 - s * 0.16); // (over his shoulder, and out behind him)
    this.basis(s, c); this.at(S, this.p, this.q);
  }
  basis(s, c) { this.y.normalize(); this.x.crossVectors(this.y, this.z.set(s, 0, c)).normalize(); this.z.crossVectors(this.x, this.y); this.q.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z)); }

  /** On the player's back, aslant, its head over his left shoulder. */
  slung(p, figure) {
    const { bones, boneInverses } = figure.userData.skeleton, i = this.pins.bone.spine_03 ?? this.pins.bone.spine_02; figure.updateMatrixWorld(); this.m.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
    this.p.set(0.13, 1.16, -0.235).applyMatrix4(this.m); this.y.set(0.5, 1, -0.12).transformDirection(this.m); this.z.set(0, 0, -1).transformDirection(this.m); this.x.crossVectors(this.y, this.z).normalize(); this.z.crossVectors(this.x, this.y); this.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.x, this.y, this.z));
    this.at(p.colours, this.p, this.q);
  }

  /** Those in the ground. */
  fallen(battle) {
    for (const S of battle.standards.list) {
      if (S.state !== 'down') continue;
      let W = this.seen.get(S);
      if (!W) { const a = S.first, s = Math.sin(a.yaw), c = Math.cos(a.yaw); W = this.note(S); W.p.set(a.x + 0.3 * c + 0.2 * s, a.y + 1.12, a.z - 0.3 * s + 0.2 * c); W.q.setFromEuler(this.e.set(0, a.yaw, 0)); } // (as he was holding it)
      // it is worked loose, and comes upright, as somebody pulls at it
      const pull = S.hand ? Math.min(1, S.lift / 0.7) : 0, rock = pull * Math.sin(battle.time * 17) * 0.05;
      this.q.setFromEuler(this.e.set(LEAN * (1 - 0.55 * pull) + rock, S.yaw, rock * 0.7)); this.y.copy(UP).applyQuaternion(this.q);
      this.p.set(S.x, this.ground(S.x, S.z), S.z); this.p.y = Math.max(this.p.y, S.y) - SUNK + pull * pull * 0.1; this.p.addScaledVector(this.y, FOOT);
      this.at(S, this.p, this.q, FALL);
    }
  }

  note(S) { const W = { p: V(), q: Q(), from: V(), turn: Q(), state: null, by: null, k: 1, over: SHIFT, last: V() }; this.seen.set(S, W); return W; }
  /** Puts one where it should be, by way of wherever it was before it changed hands. */
  at(S, p, q, over = SHIFT) {
    let W = this.seen.get(S); const fresh = !W; W ||= this.note(S);
    if (fresh) { W.p.copy(p); W.q.copy(q); W.last.copy(p); W.state = S.state; W.by = S.by; }
    if (W.state !== S.state || W.by !== S.by) { W.state = S.state; W.by = S.by; W.from.copy(W.p); W.turn.copy(W.q); W.k = 0; W.over = over; }
    if (W.k < 1) { W.k = Math.min(1, W.k + this.dt / W.over); const k = S.state === 'down' ? W.k * W.k : W.k * W.k * (3 - 2 * W.k); W.p.lerpVectors(W.from, p, k); W.q.slerpQuaternions(W.turn, q, k); } else { W.p.copy(p); W.q.copy(q); }
    const look = S.look ||= this.lookOf(S), set = this.sets[look.kind], i = set.mesh.count; if (i >= MOST) return;
    set.mesh.setMatrixAt(i, this.m.compose(W.p, W.q, this.s)); set.mesh.moved(i, W.p.x - W.last.x, W.p.y - W.last.y, W.p.z - W.last.z); W.last.copy(W.p);
    set.cloth.setXYZ(i, ...look.cloth); set.accent.setXYZ(i, ...look.accent); set.mesh.count = i + 1; set.dirty = true;
  }
  end() { for (const k of KINDS) { const s = this.sets[k]; if (s.dirty) { s.mesh.instanceMatrix.needsUpdate = s.cloth.needsUpdate = s.accent.needsUpdate = true; s.dirty = false; } } }
}
