// Instanced army renderer. Every soldier of a troop type shares one geometry; the pose comes from
// the baked animation texture, so a few hundred soldiers cost a handful of draw calls.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { buildSoldierGeometry, shieldMatrix } from './types.js';
import { makeSoldierMaterial, STOWED, LOOSE_CLOTH, JAW, lidded } from './material.js';
import { BREEZE } from '../world/bounce.js';

const LOD_RATIO = [0.6, 0.255, 0.12];
export const LOD_BUDGET = [26, 110]; // how many soldiers may use the best and the middle detail level at once
const PACE = 9; // metres a second at which cloth streams straight out
export const LOD_DIST = [10, 30]; // metres: best detail inside the first, lowest beyond the second

const SKIN_PARS = LOOSE_CLOTH + JAW + `
  uniform vec3 uBreeze;
  uniform highp sampler2D animTex;
  attribute vec4 skinIndex; attribute vec4 skinWeight;
  attribute vec4 iPosYaw;   // x, y, z, yaw
  attribute vec4 iAnim;     // row A, row B, blend, height scale + 4 x what he has put away (see STOWED)
  attribute vec4 iWear;       // dirt + 2 x how fast he goes (in 63rds), blood + 2 x how far his head is turned (31 for not at all, in steps of 0.04), then roll and pitch about his feet, in radians: a horse leaning into a turn or standing on a slope
  #ifndef CROWD_DEPTH
    attribute vec4 iWas, iWasAnim; // place and pose a frame ago (row A, row B, blend, and whether the pose is worth working out)
  #endif
  attribute float held;
  mat4 boneMat(float bone, float row) {
    int x = int(bone) * 3, y = int(row);
    vec4 a = texelFetch(animTex, ivec2(x, y), 0), b = texelFetch(animTex, ivec2(x + 1, y), 0), c = texelFetch(animTex, ivec2(x + 2, y), 0);
    return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
  }
  mat4 poseMat(float row) {
    #ifdef CROWD_FAR
      return boneMat(skinIndex.x, row) * skinWeight.x + boneMat(skinIndex.y, row) * (1.0 - skinWeight.x);
    #else
      return boneMat(skinIndex.x, row) * skinWeight.x + boneMat(skinIndex.y, row) * skinWeight.y + boneMat(skinIndex.z, row) * skinWeight.z + boneMat(skinIndex.w, row) * skinWeight.w;
    #endif
  }
  mat4 standing(vec4 at, float k) {
    float c = cos(at.w), s = sin(at.w);
    float g = k * (1.0 + 0.055 * sin(k * 157.0)); // broad men and spare ones: it goes with his height by no rule anyone could see
    mat4 inst = mat4(c * g, 0.0, -s * g, 0.0, 0.0, k, 0.0, 0.0, s * g, 0.0, c * g, 0.0, at.x, at.y, at.z, 1.0);
    if (iWear.z != 0.0 || iWear.w != 0.0) {
      float cr = cos(iWear.z), sr = sin(iWear.z), cp = cos(iWear.w), sp = sin(iWear.w);
      inst = inst * mat4(cr, cp * sr, sp * sr, 0.0, -sr, cp * cr, sp * cr, 0.0, 0.0, -sp, cp, 0.0, 0.0, 0.0, 0.0, 1.0);
    }
    return inst;
  }
  uniform vec4 uHead; // which bones are his head and neck, and where they join (y, z)
  /** Turns his head on his neck, before anything else moves him. */
  void faceAbout(inout vec3 p, inout vec3 n) {
    float a = (floor(iWear.y * 0.5) - 31.0) * 0.04; if (a == 0.0) return;
    vec4 h = vec4(equal(skinIndex, vec4(uHead.x))) + 0.5 * vec4(equal(skinIndex, vec4(uHead.y))); a *= dot(h, skinWeight); if (a == 0.0) return;
    float c = cos(a), s = sin(a), z = p.z - uHead.w; p.xz = vec2(c * p.x + s * z, c * z - s * p.x + uHead.w); n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
  }
  uniform mat4 uStaff, uStaffInv; // where a standard's staff is with the man at rest, and the way back
  /** A standard does not go about with the arm that holds it: whatever that does, its staff stands up from his fist and faces the way he goes, till he falls. */
  mat4 upheld(mat4 m, float rowA, float rowB, float part) {
    if (held < 10.5) return m;
    vec3 lean = mat3(m) * uStaff[1].xyz; float tall = boneMat(uHead.y, rowA)[1].y; if (part > 0.003) tall = mix(tall, boneMat(uHead.y, rowB)[1].y, part);
    float w = smoothstep(0.35, 0.8, tall); vec3 y = normalize(mix(lean, vec3(lean.x * 0.13, 1.0, lean.z * 0.13 + 0.03), w)), x = normalize(cross(y, mix(mat3(m) * uStaff[2].xyz, vec3(0.0, 0.0, 1.0), w)));
    vec4 fist = m * vec4(uStaff[3].xyz, 1.0); fist.y = mix(fist.y, 1.12, 0.7 * w); fist.xz = mix(fist.xz, vec2(0.3, 0.2), 0.35 * w); // (nor does it bob about with every parry)
    return mat4(vec4(x, 0.0), vec4(y, 0.0), vec4(cross(x, y), 0.0), fist) * uStaffInv;
  }
  mat4 crowdPose;
  mat4 crowdMat() {
    mat4 m = poseMat(iAnim.x);
    #ifndef CROWD_FAR
      if (iAnim.z > 0.003) { mat4 n = poseMat(iAnim.y); m = m * (1.0 - iAnim.z) + n * iAnim.z; }
    #endif
    #ifdef CROWD_FAR
      m = upheld(m, iAnim.x, iAnim.x, 0.0);
    #else
      m = upheld(m, iAnim.x, iAnim.y, iAnim.z);
    #endif
    crowdPose = m; return standing(iPosYaw, mod(iAnim.w, 4.0)) * m;
  }
  #ifndef CROWD_DEPTH
  /** Where the same point of him was a frame ago. */
  vec4 crowdWas(vec3 p) {
    mat4 m = crowdPose;
    #ifndef CROWD_FAR
      if (iWasAnim.w > 0.5) { m = poseMat(iWasAnim.x); if (iWasAnim.z > 0.003) m = m * (1.0 - iWasAnim.z) + poseMat(iWasAnim.y) * iWasAnim.z; m = upheld(m, iWasAnim.x, iWasAnim.y, iWasAnim.z); }
    #endif
    return standing(iWas, mod(iAnim.w, 4.0)) * m * vec4(p, 1.0);
  }
  #endif
`;

function patchSkinning(mat, uniforms, far, depth = false) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    prev?.(sh, renderer);
    sh.uniforms.animTex = uniforms.animTex; sh.uniforms.uBreeze = BREEZE; sh.uniforms.uHead = uniforms.uHead; sh.uniforms.uStaff = uniforms.uStaff; sh.uniforms.uStaffInv = uniforms.uStaffInv;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + (far ? '#define CROWD_FAR\n' : '') + (depth ? '#define CROWD_DEPTH\n' : '') + SKIN_PARS)
      .replace('#include <begin_vertex>', (depth ? 'mat4 crowdM = crowdMat(); vec3 facing = vec3(0.0);\n' : '') + '#include <begin_vertex>\n{ ' + (depth ? 'faceAbout(transformed, facing);' : 'transformed = turned;') + ' float worn = ' + STOWED('floor(iAnim.w * 0.25)') + '; ' + (depth ? '' : 'wasAt = vec4(crowdWas(turned).xyz * worn, 1.0); ') + 'transformed = (crowdM * vec4(transformed, 1.0)).xyz * worn;\n' + ('float lw = looseOf(held); if (lw > 0.01) { vec3 blown = looseTo(lw, vec3(sin(iPosYaw.w), 0.0, cos(iPosYaw.w)), uBreeze, floor(iWear.x * 0.5) / 63.0, iPosYaw.x * 0.7 + iPosYaw.z * 0.9, capeOf(held)); transformed += blown; ' + (depth ? '' : 'wasAt.xyz += blown; ') + '} }'));
    if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 crowdM = crowdMat(); vec3 turned = position; ' + (far ? '' : 'openMouth(turned, objectNormal, iTintSkin.w, tintMask.y); ') + 'faceAbout(turned, objectNormal);\nobjectNormal = normalize(mat3(crowdM) * objectNormal);');
  };
  const key = mat.customProgramCacheKey?.() ?? mat.type;
  mat.customProgramCacheKey = () => key + ':crowd' + (far ? 'F' : 'N');
  return mat;
}

export function simplified(geometry, ratio, w = 0.6) {
  if (ratio >= 1) return geometry.index;
  const src = geometry.index.array, pos = geometry.attributes.position.array;
  const target = Math.floor((src.length * ratio) / 3) * 3;
  const index = src instanceof Uint32Array ? src : new Uint32Array(src), uv = geometry.attributes.uv.array.map((x, i, a) => (a[i - (i % 2)] < -0.5 ? 0 : x)); // (what hair keeps there, see locks.js, is no place on the texture)
  let [dst] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, uv, 2, [w, w], null, target, 0.05, []); // (minding the texture, or patterns smear where they fold)
  if (dst.length > target * 1.25) [dst] = MeshoptSimplifier.simplify(index, pos, 3, target, 0.05, []); // far off, the count matters more
  return new THREE.BufferAttribute(dst, 1);
}

export class Crowd {
  /**
   * @param rig   from loadRig
   * @param maps  from loadSoldierMaps
   * @param bake  from bakeAnimations
   * @param types { name: capacity } for soldier types, or { name: { capacity, geometry, hide } } for anything else on the same texture (hide: coloured as a horse, or as an elephant if it says so; big: how many times farther off than a man it is still drawn as finely, squared)
   */
  constructor(rig, maps, bake, types) {
    this.group = new THREE.Group();
    this.bake = bake;
    const neck = new THREE.Vector3().setFromMatrixPosition(rig.boneMat.neck_01);
    const staff = shieldMatrix(rig);
    this.uniforms = { uStaff: { value: staff }, uStaffInv: { value: staff.clone().invert() }, animTex: { value: bake.texture }, uHead: { value: new THREE.Vector4(rig.boneIndex.Head, rig.boneIndex.neck_01, neck.y, neck.z) } };
    this.sets = {};
    this.camPos = new THREE.Vector3();
    this.queue = []; this.n = 0;
    this.who = -1; this.turn = 0; this.past = new Float32Array(4096 * 7); this.seen = new Int32Array(4096).fill(-9); this.pace = new Float32Array(4096); this.look = 0; this.lid = 0; this.mouth = 0; this.dt = 0; // place and pose of each man and horse a frame ago
    const depthNear = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, false, true);
    const depthFar = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, true, true);
    const matNear = patchSkinning(makeSoldierMaterial(maps, { instanced: true }), this.uniforms, false);
    const matFar = patchSkinning(makeSoldierMaterial(maps, { instanced: true }), this.uniforms, true);
    this.materials = [matNear, matFar];
    this.hides = [false, true].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, hide: true }), this.uniforms, far));
    this.make = (type, spec) => {
      if (spec.hide === 'elephant') this.beasts ||= [false, true].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, hide: 'elephant' }), this.uniforms, far));
      const capacity = spec.capacity ?? spec, base = spec.geometry || buildSoldierGeometry(rig, type);
      if (!base.attributes.held) base.setAttribute('held', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count), 1));
      const lods = LOD_RATIO.map((ratio, li) => {
        const g = new THREE.InstancedBufferGeometry();
        for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'tintMask', 'color', 'held']) g.setAttribute(k, base.attributes[k]);
        g.setIndex(base.userData.lods?.[li] || simplified(base, ratio));
        const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
        const a = { posYaw: attr('iPosYaw', 4), anim: attr('iAnim', 4), cloth: attr('iTintCloth', 3), accent: attr('iTintAccent', 3), skin: attr('iTintSkin', 4), wear: attr('iWear', 4), was: attr('iWas', 4), wasAnim: attr('iWasAnim', 4) }; // skin colour, and which face
        g.instanceCount = 0;
        const far = li === 2;
        const mesh = new THREE.Mesh(g, spec.hide === 'elephant' ? this.beasts[+far] : spec.hide ? this.hides[+far] : far ? matFar : matNear);
        mesh.customDepthMaterial = far ? depthFar : depthNear;
        mesh.frustumCulled = false;
        mesh.castShadow = true; mesh.receiveShadow = li < 2;
        this.group.add(mesh);
        return { g, a, mesh, n: 0 };
      });
      this.sets[type] = { big: spec.big || 1, lods, capacity, tris: lods.map((l) => l.g.index.count / 3) };
    };
    this.near = LOD_DIST; this.stretch = 1; // where the detail levels change over, and how many units of the scene go to a metre of its men
    for (const type in types) this.make(type, types[type]);
  }

  static async ready() { await MeshoptSimplifier.ready; }

  /** time: the battle's clock, by which cloth and hair blow about. */
  begin(camera, time = 0) {
    this.dt = Math.max(0, Math.min(0.1, time - BREEZE.value.z)); BREEZE.value.z = time;
    camera.getWorldPosition(this.camPos).divideScalar(this.stretch);
    this.n = 0; this.turn++; this.who = -1;
  }

  /** Queues one soldier for this frame. Set `who` first to a number of his own (0 to 4095), by which he is known from one frame to the next. tint: { cloth, accent, skin } as [r,g,b] linear, and face: which of the faces (0 if left out). Set `look` first to turn his head, in radians to his left, `lid` to close his eyes (0 to 1) and `mouth` to open it: they last for the one call. stow: what he has put away. */
  add(type, x, y, z, yaw, rowA, rowB, blend, scale, tint, stow = 0, dirt = 0, blood = 0, roll = 0, pitch = 0) {
    const dx = x - this.camPos.x, dz = z - this.camPos.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.8 && Math.abs(y + 1 - this.camPos.y) < 1.6 && scale > 0.6) return; // a man the camera is standing inside would only block the view
    const i = this.n++;
    if (i >= this.queue.length) this.queue.push({});
    const q = this.queue[i];
    q.type = type; q.x = x; q.y = y; q.z = z; q.yaw = yaw; q.rowA = rowA; q.rowB = rowB; q.blend = blend; q.scale = scale; q.stow = stow; q.tint = tint; q.d2 = d2 / this.sets[type].big; q.dirt = dirt; q.blood = blood; q.roll = roll; q.pitch = pitch; q.who = this.who; q.look = this.look; q.lid = this.lid; q.mouth = this.mouth; this.look = this.lid = this.mouth = 0;
  }

  /** Sorts the queue by distance and hands out detail levels: a budget for each level as well as a range. */
  end() {
    const list = this.queue.slice(0, this.n).sort((p, q) => p.d2 - q.d2);
    for (const s of Object.values(this.sets)) for (const l of s.lods) l.n = 0;
    if (this.dt > 0) for (const q of list) if (q.who >= 0) { // how fast each is going, eased, so that his cloth takes a moment to stream out and to fall
      const h = q.who * 7, P = this.past, go = this.seen[q.who] === this.turn - 1 ? Math.min(1, Math.hypot(q.x - P[h], q.z - P[h + 2]) / this.dt / PACE) : 0;
      this.pace[q.who] += (go - this.pace[q.who]) * Math.min(1, this.dt * 3);
    }
    const near2 = this.near[0] ** 2, mid2 = this.near[1] ** 2;
    let tris = 0;
    for (let r = 0; r < list.length; r++) {
      const q = list[r], set = this.sets[q.type];
      const li = r < LOD_BUDGET[0] && q.d2 < near2 ? 0 : r < LOD_BUDGET[1] && q.d2 < mid2 ? 1 : 2;
      const l = set.lods[li];
      if (l.n >= set.capacity) continue;
      const i = l.n++, a = l.a, t = q.tint;
      let o = i * 4;
      a.posYaw.array[o] = q.x; a.posYaw.array[o + 1] = q.y; a.posYaw.array[o + 2] = q.z; a.posYaw.array[o + 3] = q.yaw;
      a.anim.array[o] = q.rowA; a.anim.array[o + 1] = q.rowB; a.anim.array[o + 2] = q.blend; a.anim.array[o + 3] = q.scale + q.stow * 4;
      a.wear.array[o] = q.dirt + 2 * Math.round(63 * (q.who >= 0 ? this.pace[q.who] : 0)); a.wear.array[o + 1] = q.blood + 2 * Math.max(0, Math.min(62, 31 + Math.round(q.look * 25))); a.wear.array[o + 2] = q.roll; a.wear.array[o + 3] = q.pitch;
      const h = q.who * 7, known = q.who >= 0 && this.seen[q.who] === this.turn - 1, P = this.past, w = a.was.array, wa = a.wasAnim.array;
      if (known) { w[o] = P[h]; w[o + 1] = P[h + 1]; w[o + 2] = P[h + 2]; w[o + 3] = P[h + 3]; wa[o] = P[h + 4]; wa[o + 1] = P[h + 5]; wa[o + 2] = P[h + 6]; wa[o + 3] = li === 0 ? 1 : 0; }
      else { w[o] = q.x; w[o + 1] = q.y; w[o + 2] = q.z; w[o + 3] = q.yaw; wa[o + 3] = 0; }
      o = i * 3;
      a.cloth.array[o] = t.cloth[0]; a.cloth.array[o + 1] = t.cloth[1]; a.cloth.array[o + 2] = t.cloth[2];
      a.accent.array[o] = t.accent[0]; a.accent.array[o + 1] = t.accent[1]; a.accent.array[o + 2] = t.accent[2];
      o = i * 4;
      a.skin.array[o] = t.skin[0]; a.skin.array[o + 1] = t.skin[1]; a.skin.array[o + 2] = t.skin[2]; a.skin.array[o + 3] = li < 2 && (q.lid > 0 || q.mouth > 0) ? lidded(t.face || 0, q.lid, q.mouth) : t.face || 0;
      tris += set.tris[li];
    }
    for (const q of list) if (q.who >= 0) { const h = q.who * 7, P = this.past; P[h] = q.x; P[h + 1] = q.y; P[h + 2] = q.z; P[h + 3] = q.yaw; P[h + 4] = q.rowA; P[h + 5] = q.rowB; P[h + 6] = q.blend; this.seen[q.who] = this.turn; }
    for (const s of Object.values(this.sets)) for (const l of s.lods) {
      l.g.instanceCount = l.n; l.mesh.visible = l.n > 0;
      for (const k in l.a) { const at = l.a[k]; at.clearUpdateRanges?.(); at.addUpdateRange?.(0, l.n * at.itemSize); at.needsUpdate = true; }
    }
    this.tris = tris;
  }
}
