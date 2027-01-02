// Arrows and javelins that stay where they struck: in a shield, or in a man. Each is fixed to a bone, so it goes
// where the shield goes and falls with the man. Only for show; the rules know nothing of it.
import * as THREE from 'three';
import { bakedAt, glide } from '../soldier/anim.js';
import { TYPES, shieldMatrix, gripMatrix } from '../soldier/types.js';

const MOST = 5, FAR = 70 ** 2; // how many a man carries about with him, and how far off they are still drawn
const TIP = { arrow: 0.74, javelin: 1.2 }; // from the model's origin to where it enters
const V = () => new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);

/** Whether a man is about to throw a javelin, and so has one in his hand and his sword put away. */
export const poised = (a) => a.kind === 'throw' && (a.state === 'chamber' || (a.state === 'attack' && !a.struck && !!a.aim && !a.aim.pot));

export class Pins {
  constructor(rig, bake) {
    this.rig = rig; this.bake = bake; this.by = new Map();
    this.shields = {};
    this.bone = Object.fromEntries(rig.skeleton.bones.map((b, i) => [b.name, i]));
    this.out = { arrow: [], javelin: [], torch: [] }; this.used = { arrow: 0, javelin: 0, torch: 0 }; this.heads = []; // (heads: where the torches burn, as x, y, z, whose)
    this.e = new THREE.Euler(); this.inst = new THREE.Matrix4(); this.pose = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = V().set(0, 1, 0); this.p = V(); this.s = V(); this.l = V(); this.o = V();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.fist = V().setFromMatrixPosition(gripMatrix(rig));
  }
  clear() { this.by.clear(); }
  begin(eye = null, at = null) { this.eye = eye; this.subject = at && at.w > 0 ? at : null; this.used.arrow = this.used.javelin = this.used.torch = this.heads.length = 0; }

  /** Something has struck a man. where: 'shield', 'front' or 'rear'. */
  add(id, type, kind, where) {
    const def = TYPES[type]; let bone, at = V(), into = V();
    if (where === 'shield') {
      if (!def.shield) return;
      const m = this.shields[type] ||= shieldMatrix(this.rig);
      bone = 'hand_l';
      if (def.shield === 'scutum') { const a = rnd(-0.7, 0.7), R = 0.42; at.set(Math.sin(a) * R, rnd(-0.42, 0.46), Math.cos(a) * R - R); into.set(-Math.sin(a) * 0.5, 0, -1); }
      else { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * 0.8, h = def.shield === 'round' ? 0.45 : 0.54, w = def.shield === 'round' ? 0.45 : 0.27; at.set(Math.cos(a) * r * w, Math.sin(a) * r * h, 0.01); into.set(0, 0, -1); }
      at.applyMatrix4(m); into.x += rnd(-0.22, 0.22); into.y += rnd(-0.5, 0.05); into.normalize().transformDirection(m);
    } else {
      // in the trunk or a thigh, from before or behind (the man at rest faces +z)
      const s = where === 'rear' ? -1 : 1, leg = kind === 'arrow' && Math.random() < 0.25;
      if (leg) { const k = Math.random() < 0.5 ? 1 : -1; bone = k > 0 ? 'thigh_l' : 'thigh_r'; at.set(k * 0.1, rnd(0.62, 0.78), s * 0.07); }
      else { bone = 'spine_02'; at.set(rnd(-0.12, 0.12), rnd(1.08, 1.32), s * 0.12); }
      into.set(rnd(-0.3, 0.3), rnd(-0.45, -0.05), -s).normalize();
    }
    const i = this.bone[bone]; if (i === undefined) return;
    const local = new THREE.Matrix4().compose(at.addScaledVector(into, -TIP[kind]), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), into), new THREE.Vector3(1, 1, 1));
    const list = this.by.get(id) || []; this.by.set(id, list);
    list.push({ kind, bone: i, local, shield: where === 'shield' });
    if (list.length > MOST) list.shift();
  }
  /** Something has stuck in a body that is not a man's. bone, at, out: where on it, and the way out of the skin there. */
  into(id, kind, bone, at, out) {
    const into = V().set(-out[0] + rnd(-0.35, 0.35), -out[1] + rnd(-0.7, -0.1), -out[2] + rnd(-0.35, 0.35)).normalize(), list = this.by.get(id) || []; this.by.set(id, list);
    list.push({ kind, bone, local: new THREE.Matrix4().compose(V().set(...at).addScaledVector(into, -TIP[kind] + 0.06), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), into), new THREE.Vector3(1, 1, 1)), shield: false });
    if (list.length > MOST * 5) list.shift();
  }
  /** Whether something held here would stand between the eye and the player: the man himself is faded out there (see material.js), and what he holds is left out. */
  inTheWay(p) {
    if (!this.subject) return false; const L = this.l.copy(this.subject).sub(this.eye), M = this.o.copy(p).sub(this.eye), t = M.dot(L) / L.lengthSq(); if (t < -0.35 || t > 0.8) return false;
    const near = Math.max(0, Math.min(1, (0.4 - t) / 0.3)); return M.addScaledVector(L, -t).setY(0).length() < 0.75 + 0.7 * near;
  }
  /** The javelin in the fist of a man about to throw: held at its balance, point towards the enemy. m: his hand, bind to world. */
  hold(m, yaw, pitch, floor = -1e9) {
    const list = this.out.javelin, o = list[this.used.javelin] ||= new THREE.Matrix4();
    this.p.copy(this.fist).applyMatrix4(m); this.p.y = Math.max(this.p.y, floor + 0.03); if (this.inTheWay(this.p)) return;
    this.q.setFromEuler(this.e.set(pitch, yaw, 0));
    // carried upright it is held well down the shaft, so that the points stand clear of the helmets
    const slide = 0.34 * Math.max(0, Math.min(1, (-pitch - 0.5) * 2)); if (slide) this.p.add(this.s.set(0, 0, slide).applyQuaternion(this.q));
    o.compose(this.p, this.q, this.s.setScalar(1)); this.used.javelin++;
  }
  /** A torch in his fist, held up and away from his face. */
  light(m, yaw, pitch, id) {
    this.p.copy(this.fist).applyMatrix4(m); this.stick(this.p.x, this.p.y, this.p.z, yaw + 0.12, pitch);
    this.s.set(0, 0, 0.5).applyQuaternion(this.q); this.heads.push(this.p.x + this.s.x, this.p.y + this.s.y, this.p.z + this.s.z, id);
  }
  /** A torch wherever it is: gripped, stuck on a pole (long: how many times its own length) or lying in the grass. */
  stick(x, y, z, yaw, pitch, long = 1) {
    const list = this.out.torch, o = list[this.used.torch] ||= new THREE.Matrix4();
    o.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, yaw, 0)), this.s.set(1, 1, long)); this.used.torch++;
  }
  has(id) { return this.by.has(id); }

  put(pin, m, floor) {
    const k = pin.kind, list = this.out[k], o = list[this.used[k]] ||= new THREE.Matrix4();
    o.multiplyMatrices(m, pin.local);
    // the far end would be in the ground under a fallen man: he has snapped it off
    const e = o.elements, back = k === 'javelin' ? -0.75 : 0;
    if (e[13] + e[9] * back < floor + 0.02) return;
    this.used[k]++;
  }
  /** Where a bone of a man of the crowd has carried whatever is fixed to it: bind to world. (The matrix is used again at the next call.) */
  bonePose(name, x, y, z, yaw, rowA, rowB, blend, scale) {
    const { bake } = this, { image: { data } } = bake.texture, bone = this.bone[name]; ({ a: rowA, b: rowB, w: blend } = glide(rowA, rowB, blend));
    this.inst.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, 0, 'YXZ')), this.s.setScalar(scale));
    const a = bakedAt(bake, rowA, bake.col[bone]), b = bakedAt(bake, rowB, bake.col[bone]), e = this.pose.elements;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = data[a + r * 4 + c] * (1 - blend) + data[b + r * 4 + c] * blend;
    e[3] = e[7] = e[11] = 0; e[15] = 1; return this.pose.premultiply(this.inst);
  }
  /** One of the crowd, posed as crowd.js poses him. */
  crowd(id, camera, x, y, z, yaw, rowA, rowB, blend, scale, stow, pitch = null, torch = false) {
    if ((x - camera.x) ** 2 + (z - camera.z) ** 2 > (pitch === null ? FAR : FAR * 4)) return;
    const { bake } = this, { image: { data } } = bake.texture; ({ a: rowA, b: rowB, w: blend } = glide(rowA, rowB, blend));
    this.inst.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, 0, 'YXZ')), this.s.setScalar(scale));
    const pose = (bone) => {
      const a = bakedAt(bake, rowA, bake.col[bone]), b = bakedAt(bake, rowB, bake.col[bone]), e = this.pose.elements;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) e[c * 4 + r] = data[a + r * 4 + c] * (1 - blend) + data[b + r * 4 + c] * blend;
      e[3] = e[7] = e[11] = 0; e[15] = 1;
      return this.pose.premultiply(this.inst);
    };
    for (const pin of this.by.get(id) || []) if (!(pin.shield && stow & 2)) this.put(pin, pose(pin.bone), y);
    if (pitch !== null) { const m = pose(this.bone.hand_r); if (torch) this.light(m, yaw, pitch, id); else this.hold(m, yaw, pitch, y); }
  }
  /** The player, whose figure has a skeleton of its own. */
  figure(id, figure, y, stow, yaw = null) {
    const { bones, boneInverses } = figure.userData.skeleton;
    figure.updateMatrixWorld();
    const pose = (i) => this.pose.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]);
    for (const pin of this.by.get(id) || []) if (!(pin.shield && stow & 2)) this.put(pin, pose(pin.bone), y);
    if (yaw !== null) this.hold(pose(this.bone.hand_r), yaw, -0.22);
  }
}
