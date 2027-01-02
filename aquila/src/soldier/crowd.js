// Instanced army renderer. Every soldier of a troop type shares one geometry; the pose comes from
// the baked animation texture, so a few hundred soldiers cost a handful of draw calls.
import * as THREE from 'three';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { buildSoldierGeometry, shieldMatrix } from './types.js';
import { glide } from './anim.js';
import { makeSoldierMaterial, STOWED, LOOSE_CLOTH, JAW, lidded } from './material.js';
import { BREEZE } from '../world/bounce.js';

const LOD_RATIO = [0.6, 0.255, 0.12];
export const LOD_BUDGET = [26, 110]; // how many soldiers may use the best and the middle detail level at once
const PACE = 9; // metres a second at which cloth streams straight out
const GLIDES = [45 ** 2, 26 ** 2, 12 ** 2]; // metres, squared: nearer than this a man glides from one stored pose to the next, which costs reading two (less on a machine that cannot keep up)
export const LOD_DIST = [10, 30]; // metres: best detail inside the first, lowest of the three beyond the second
// Farther off still a man is a few dozen dots high, and has a body to match: at so many metres, and of so many triangles.
const THIN_DIST = [42, 78], THIN_TRIS = [1050, 420];
const CAST = [[12, 1], [26, 2], [1e9, 3]]; // his shadow, too: out to so many metres, thrown by the body of such a level
const WIDE = 30, NARROW = 12; // numbers that go to the graphics card for each man, and for each man's shadow

const SKIN_PARS = LOOSE_CLOTH + JAW + `
  uniform vec3 uBreeze;
  uniform highp sampler2D animTex; uniform int uWide; // (the poses, in lengths of 2048 rows side by side, each so many texels wide: see bakeAnimations in anim.js)
  attribute vec4 skinIndex; attribute vec4 skinWeight;
  attribute vec4 iPosYaw;   // x, y, z, yaw
  attribute vec4 iAnim;     // row A, row B, blend, height scale + 4 x what he has put away (see STOWED)
  attribute vec4 iWear;       // dirt + 2 x how fast he goes (in 63rds), blood + 2 x how far his head is turned (31 for not at all, in steps of 0.04), then roll and pitch about his feet, in radians: a horse leaning into a turn or standing on a slope
  #ifndef CROWD_DEPTH
    attribute vec4 iWas, iWasAnim; // place and pose a frame ago (row A, row B, blend, and whether the pose is worth working out)
  #endif
  attribute float held;
  mat4 boneMat(float bone, float row) {
    int y = int(row), x = int(bone) * 3 + (y >> 11) * uWide; y &= 2047;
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
    sh.uniforms.animTex = uniforms.animTex; sh.uniforms.uWide = uniforms.uWide; sh.uniforms.uBreeze = BREEZE; sh.uniforms.uHead = uniforms.uHead; sh.uniforms.uStaff = uniforms.uStaff; sh.uniforms.uStaffInv = uniforms.uStaffInv;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + (far ? '#define CROWD_FAR\n' : '') + (depth ? '#define CROWD_DEPTH\n' : '') + SKIN_PARS)
      .replace('#include <begin_vertex>', (depth ? 'mat4 crowdM = crowdMat(); vec3 facing = vec3(0.0);\n' : '') + '#include <begin_vertex>\n{ ' + (depth ? 'faceAbout(transformed, facing);' : 'transformed = turned;') + ' float rate = floor(iWear.x * 0.5), up = step(63.5, rate); rate -= 64.0 * up; { vec3 g = gathered(' + (depth ? 'transformed' : 'turned') + ', held, up); if (capeOf(held) > 0.5 && up < 0.5) g += billow(' + (depth ? 'transformed' : 'turned') + ', looseOf(held), uBreeze.z, rate / 63.0, iPosYaw.x * 0.7 + iPosYaw.z * 0.9); transformed += g;' + (depth ? '' : ' turned += g;') + ' } float worn = ' + STOWED('floor(iAnim.w * 0.25)') + '; ' + (depth ? '' : 'wasAt = vec4(crowdWas(turned).xyz * worn, 1.0); ') + 'transformed = (crowdM * vec4(transformed, 1.0)).xyz * worn;\n' + ('float lw = looseOf(held); if (lw > 0.01) { vec3 blown = looseTo(lw, vec3(sin(iPosYaw.w), 0.0, cos(iPosYaw.w)), uBreeze, rate / 63.0 * (1.0 - up), iPosYaw.x * 0.7 + iPosYaw.z * 0.9, capeOf(held)); transformed += blown; ' + (depth ? '' : 'wasAt.xyz += blown; ') + '} }'));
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

const KEEP = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'tintMask', 'color', 'held'];
/** A body with corners of its own, in the order they are wanted, from some of another's triangles. */
function cutDown(base, index) {
  const idx = new Uint32Array(index), [remap, n] = MeshoptEncoder.reorderMesh(idx, true, false), out = {};
  for (const k of KEEP) { const a = base.attributes[k], size = a.itemSize, to = new a.array.constructor(n * size); for (let v = 0; v < a.count; v++) { const r = remap[v]; if (r < n) for (let c = 0; c < size; c++) to[r * size + c] = a.array[v * size + c]; } out[k] = new THREE.BufferAttribute(to, size, a.normalized); }
  return { index: new THREE.BufferAttribute(n < 65536 ? new Uint16Array(idx) : idx, 1), attributes: out, tris: idx.length / 3 };
}
/** So few triangles that only his outline and his colours are left. */
function thinned(base, index, tris) {
  const pos = base.attributes.position.array, target = tris * 3; let idx = new Uint32Array(index);
  for (const error of [0.05, 0.12]) if (idx.length > target * 1.2) [idx] = MeshoptSimplifier.simplify(idx, pos, 3, target, error, ['Prune']);
  return idx;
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
    this.uniforms = { uStaff: { value: staff }, uStaffInv: { value: staff.clone().invert() }, animTex: { value: bake.texture }, uWide: { value: bake.wide }, uHead: { value: new THREE.Vector4(bake.col[rig.boneIndex.Head], bake.col[rig.boneIndex.neck_01], neck.y, neck.z) } };
    this.sets = {};
    this.camPos = new THREE.Vector3();
    this.queue = []; this.n = 0;
    this.who = -1; this.turn = 0; this.past = new Float32Array(4096 * 7); this.seen = new Int32Array(4096).fill(-9); this.pace = new Float32Array(4096); this.look = 0; this.lid = 0; this.up = false /* the next man to be drawn is on a ladder */; this.mouth = 0; this.dt = 0; // place and pose of each man and horse a frame ago
    const depthNear = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, false, true);
    const depthFar = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, true, true);
    const matNear = patchSkinning(makeSoldierMaterial(maps, { instanced: true }), this.uniforms, false);
    const [matFar, matDim] = [1, 2].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, far }), this.uniforms, true));
    this.materials = [matNear, matFar, matDim];
    this.hides = [false, true].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, hide: true, far: +far }), this.uniforms, far));
    this.make = (type, spec) => {
      if (spec.hide === 'elephant') this.beasts ||= [false, true].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, hide: 'elephant', far: +far }), this.uniforms, far));
      const capacity = spec.capacity ?? spec, base = spec.geometry || buildSoldierGeometry(rig, type);
      if (!base.attributes.held) base.setAttribute('held', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count), 1));
      const cuts = LOD_RATIO.map((ratio, li) => (base.userData.lods?.[li] || simplified(base, ratio)).array); { const more = spec.hide === 'elephant' ? 2 : 1; cuts.push(thinned(base, cuts[2], THIN_TRIS[0] * more)); cuts.push(thinned(base, cuts[3], THIN_TRIS[1] * more)); }
      const shapes = cuts.map((index) => cutDown(base, index)), col = bake.cols.get(spec.geometry) || bake.col, beast = spec.hide === 'elephant';
      for (const s of shapes) { const I = s.attributes.skinIndex.array, W = s.attributes.skinWeight.array; for (let i = 0; i < I.length; i++) { if (W[i] > 0 && !bake.kept(col, I[i])) throw new Error(`${type}: bone ${I[i]} is not baked`); I[i] = col[I[i]]; } } // (by the bones that were baked)
      const lods = shapes.map((shape, li) => { const far = li > 1; return this.level(shape, capacity, WIDE, beast ? this.beasts[+far] : spec.hide ? this.hides[+far] : li > 2 ? matDim : far ? matFar : matNear, !far); });
      for (const [li, l] of lods.entries()) { l.mesh.customDepthMaterial = li > 1 ? depthFar : depthNear; l.mesh.castShadow = !this.lights; this.group.add(l.mesh); }
      const set = this.sets[type] = { big: spec.big || 1, wide: beast ? 4.2 : spec.hide ? 2.4 : 2.3, tall: beast ? 4.6 : spec.hide ? 2.4 : 2.1, lods, casts: [[], []], capacity, tris: shapes.map((l) => l.tris) };
      /** The body of a level, as it throws a shadow on one of the two maps. */
      set.cast = (which, li) => { let l = set.casts[which][li]; if (!l) { l = set.casts[which][li] = this.level(shapes[li], capacity, NARROW, this.unseen, false); l.mesh.castShadow = true; l.mesh.customDepthMaterial = li > 1 ? depthFar : depthNear; this.casters[which].add(l.mesh); } return l; };
    };
    this.unseen = new THREE.MeshBasicMaterial(); this.casters = [new THREE.Group(), new THREE.Group()]; for (const g of this.casters) { g.visible = false; this.group.add(g); }
    this.lights = null; this.thin = THIN_DIST; this.thrift = 0; this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere(); this.m = new THREE.Matrix4(); this.sunX = new THREE.Vector3(); this.sunY = new THREE.Vector3(); this.sunZ = new THREE.Vector3();
    this.near = LOD_DIST; this.stretch = 1; // where the detail levels change over, and how many units of the scene go to a metre of its men
    for (const type in types) this.make(type, types[type]);
  }

  static async ready() { await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]); }

  /** One detail level of one kind of man: what is told of each man lies together in one buffer (made when the first of them is wanted), which goes over in one piece. */
  level(shape, capacity, stride, material, shaded) {
    const g = new THREE.InstancedBufferGeometry(); for (const k of KEEP) g.setAttribute(k, shape.attributes[k]); g.setIndex(shape.index); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = shaded;
    const l = { g, mesh, n: 0, data: null, buffer: null };
    l.open = () => {
      l.data = new Float32Array(capacity * stride); l.buffer = new THREE.InstancedInterleavedBuffer(l.data, stride, 1).setUsage(THREE.DynamicDrawUsage); let at = 0;
      for (const [name, size] of [['iPosYaw', 4], ['iAnim', 4], ['iWear', 4], ...(stride === WIDE ? [['iWas', 4], ['iWasAnim', 4], ['iTintCloth', 3], ['iTintAccent', 3], ['iTintSkin', 4]] : [])]) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(l.buffer, size, at)); at += size; }
    };
    return l;
  }

  /**
   * From now on the men's shadows are drawn on their own, each with a lighter body, and only where it can be seen (see end()). near, far: the lights
   * that throw them, the second for what lies beyond the first (see render/chunks.js), or none.
   */
  shadows(renderer, near, far = null) {
    this.lights = [near, far]; for (const s of Object.values(this.sets)) for (const l of s.lods) l.mesh.castShadow = false;
    const map = renderer.shadowMap, draw = map.render;
    map.render = (lights, scene, camera) => { for (const l of lights) { this.casters.forEach((g, i) => { g.visible = this.lights[i] === l; }); draw.call(map, [l], scene, camera); } for (const g of this.casters) g.visible = false; };
  }

  /** time: the battle's clock, by which cloth and hair blow about. */
  begin(camera, time = 0) {
    this.dt = Math.max(0, Math.min(0.1, time - BREEZE.value.z)); BREEZE.value.z = time;
    camera.getWorldPosition(this.camPos).divideScalar(this.stretch); this.camera = camera;
    this.n = 0; this.turn++; this.who = -1;
  }

  /** Queues one soldier for this frame. Set `who` first to a number of his own (0 to 4095), by which he is known from one frame to the next. tint: { cloth, accent, skin } as [r,g,b] linear, and face: which of the faces (0 if left out). Set `look` first to turn his head, in radians to his left, `lid` to close his eyes (0 to 1) and `mouth` to open it: they last for the one call. stow: what he has put away. */
  add(type, x, y, z, yaw, rowA, rowB, blend, scale, tint, stow = 0, dirt = 0, blood = 0, roll = 0, pitch = 0) {
    const dx = x - this.camPos.x, dz = z - this.camPos.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.8 && Math.abs(y + 1 - this.camPos.y) < 1.6 && scale > 0.6) return; // a man the camera is standing inside would only block the view
    ({ a: rowA, b: rowB, w: blend } = glide(rowA, rowB, blend, d2 < GLIDES[this.thrift || 0]));
    const i = this.n++;
    if (i >= this.queue.length) this.queue.push({});
    const q = this.queue[i];
    q.type = type; q.x = x; q.y = y; q.z = z; q.yaw = yaw; q.rowA = rowA; q.rowB = rowB; q.blend = blend; q.scale = scale; q.stow = stow; q.tint = tint; q.d2 = d2 / this.sets[type].big; q.dirt = dirt; q.blood = blood; q.roll = roll; q.pitch = pitch; q.who = this.who; q.up = this.up; this.up = false; q.look = this.look; q.lid = this.lid; q.mouth = this.mouth; this.look = this.lid = this.mouth = 0;
  }

  /** Sorts the queue by distance and hands out detail levels: a budget for each level as well as a range. Whoever is out of view is left out. */
  end() {
    const list = this.queue.slice(0, this.n).sort((p, q) => p.d2 - q.d2), sets = Object.values(this.sets);
    for (const s of sets) { for (const l of s.lods) l.n = 0; for (const c of s.casts) for (const l of c) if (l) l.n = 0; }
    if (this.dt > 0) for (const q of list) if (q.who >= 0) { // how fast each is going, eased, so that his cloth takes a moment to stream out and to fall
      const h = q.who * 7, P = this.past, go = this.seen[q.who] === this.turn - 1 ? Math.min(1, Math.hypot(q.x - P[h], q.z - P[h + 2]) / this.dt / PACE) : 0;
      this.pace[q.who] += (go - this.pace[q.who]) * Math.min(1, this.dt * 3);
    }
    // through a long lens, a man far off is as big as one near by; and on a machine that cannot keep up the lighter bodies begin sooner
    const lens = Math.tan(this.camera.fov * Math.PI / 360) / 0.554, less = [1, 0.75, 0.55][this.thrift], reach = (d) => (d * less / Math.min(1.25, lens)) ** 2;
    const near2 = this.near[0] ** 2, mid2 = this.lights ? reach(this.near[1]) : this.near[1] ** 2, thin1 = this.thin ? reach(this.thin[0]) : 1e12, thin2 = this.thin ? reach(this.thin[1]) : 1e12, [most, more] = this.thrift > 1 ? [12, 50] : this.thrift ? [18, 80] : LOD_BUDGET;
    const F = this.frustum, B = this.ball, L = this.lights, S = this.sunZ, X = this.sunX, Y = this.sunY; let T = null, R = 0, T2 = null, R2 = 0, fall = 0, wide = false;
    if (L) {
      const c = this.camera; c.updateMatrixWorld(); F.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
      const [a, b] = L; T = a.target.position; R = a.shadow.camera.right; S.copy(a.position).sub(T).normalize(); X.set(0, 1, 0).cross(S).normalize(); Y.copy(S).cross(X); fall = Math.hypot(S.x, S.z) / Math.max(0.15, S.y);
      if (b && b.shadow.needsUpdate) { wide = true; T2 = b.target.position; R2 = b.shadow.camera.right; }
    }
    let tris = 0;
    for (let r = 0; r < list.length; r++) {
      const q = list[r], set = this.sets[q.type], k = q.scale > 1.3 || q.scale < 0.7 ? 1 : q.scale;
      const pace = 2 * (Math.round(63 * (q.who >= 0 ? this.pace[q.who] : 0)) + (q.up ? 64 : 0)), look = 2 * Math.max(0, Math.min(62, 31 + Math.round(q.look * 25)));
      if (L) {
        // his shadow: on the near map or the far one, or both, if he stands where that map is looked at, and if it falls where it can be seen
        const long = Math.min(24, set.tall * k * fall) / 2; B.center.set(q.x - S.x / (fall * S.y || 1) * long, q.y + set.tall * 0.4, q.z - S.z / (fall * S.y || 1) * long); B.radius = long + set.wide * k;
        if (F.intersectsSphere(B)) for (let m = 0; m < (wide ? 2 : 1); m++) {
          const at = m ? T2 : T, dx = q.x - at.x, dy = q.y - at.y, dz = q.z - at.z, u = Math.abs(dx * X.x + dy * X.y + dz * X.z), v = Math.abs(dx * Y.x + dy * Y.y + dz * Y.z), rim = (m ? R2 : R) + set.wide; if (u > rim || v > rim) continue;
          if (m) { const ex = q.x - T.x, ey = q.y - T.y, ez = q.z - T.z, in1 = R * 0.84 - set.wide - 2.5; if (Math.abs(ex * X.x + ey * X.y + ez * X.z) < in1 && Math.abs(ex * Y.x + ey * Y.y + ez * Y.z) < in1) continue; } // (there the near map is the one that counts)
          let li = m ? 4 : 0; if (!m) for (const [d, l] of CAST) { li = l + (this.thrift > 1); if (q.d2 < d * d * less) break; }
          const c = set.cast(m, Math.min(li, set.lods.length - 1)); if (c.n >= set.capacity) continue; if (!c.data) c.open();
          const o = c.n++ * NARROW, A = c.data; A[o] = q.x; A[o + 1] = q.y; A[o + 2] = q.z; A[o + 3] = q.yaw; A[o + 4] = q.rowA; A[o + 5] = q.rowB; A[o + 6] = q.blend; A[o + 7] = q.scale + q.stow * 4; A[o + 8] = pace; A[o + 9] = look; A[o + 10] = q.roll; A[o + 11] = q.pitch;
        }
        B.center.set(q.x, q.y + set.tall * 0.5, q.z); B.radius = set.wide * k; if (!F.intersectsSphere(B)) continue;
      }
      const li = r < most && q.d2 < near2 ? 0 : r < more && q.d2 < mid2 ? 1 : q.d2 < thin1 ? 2 : q.d2 < thin2 ? 3 : 4;
      const l = set.lods[Math.min(li, set.lods.length - 1)];
      if (l.n >= set.capacity) continue; if (!l.data) l.open();
      const o = l.n++ * WIDE, A = l.data, t = q.tint;
      A[o] = q.x; A[o + 1] = q.y; A[o + 2] = q.z; A[o + 3] = q.yaw;
      A[o + 4] = q.rowA; A[o + 5] = q.rowB; A[o + 6] = q.blend; A[o + 7] = q.scale + q.stow * 4;
      A[o + 8] = q.dirt + pace; A[o + 9] = q.blood + look; A[o + 10] = q.roll; A[o + 11] = q.pitch;
      const h = q.who * 7, known = q.who >= 0 && this.seen[q.who] === this.turn - 1, P = this.past;
      if (known) { A[o + 12] = P[h]; A[o + 13] = P[h + 1]; A[o + 14] = P[h + 2]; A[o + 15] = P[h + 3]; A[o + 16] = P[h + 4]; A[o + 17] = P[h + 5]; A[o + 18] = P[h + 6]; A[o + 19] = li === 0 ? 1 : 0; }
      else { A[o + 12] = q.x; A[o + 13] = q.y; A[o + 14] = q.z; A[o + 15] = q.yaw; A[o + 19] = 0; }
      A[o + 20] = t.cloth[0]; A[o + 21] = t.cloth[1]; A[o + 22] = t.cloth[2]; A[o + 23] = t.accent[0]; A[o + 24] = t.accent[1]; A[o + 25] = t.accent[2];
      A[o + 26] = t.skin[0]; A[o + 27] = t.skin[1]; A[o + 28] = t.skin[2]; A[o + 29] = li < 2 && (q.lid > 0 || q.mouth > 0) ? lidded(t.face || 0, q.lid, q.mouth) : t.face || 0;
      tris += set.tris[Math.min(li, set.lods.length - 1)];
    }
    for (const q of list) if (q.who >= 0) { const h = q.who * 7, P = this.past; P[h] = q.x; P[h + 1] = q.y; P[h + 2] = q.z; P[h + 3] = q.yaw; P[h + 4] = q.rowA; P[h + 5] = q.rowB; P[h + 6] = q.blend; this.seen[q.who] = this.turn; }
    const send = (l, stride) => { l.g.instanceCount = l.n; l.mesh.visible = l.n > 0; if (l.n) { l.buffer.clearUpdateRanges(); l.buffer.addUpdateRange(0, l.n * stride); l.buffer.needsUpdate = true; } };
    for (const s of sets) { for (const l of s.lods) send(l, WIDE); for (const c of s.casts) for (const l of c) if (l) send(l, NARROW); }
    this.tris = tris;
  }
}
