// Instanced army renderer. Every soldier of a troop type shares one geometry; the pose comes from
// the baked animation texture, so a few hundred soldiers cost a handful of draw calls.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { buildSoldierGeometry } from './types.js';
import { makeSoldierMaterial, STOWED } from './material.js';

const LOD_RATIO = [0.7, 0.3, 0.14];
export const LOD_BUDGET = [26, 110]; // how many soldiers may use the best and the middle detail level at once
export const LOD_DIST = [10, 30]; // metres: best detail inside the first, lowest beyond the second

const SKIN_PARS = `
  uniform highp sampler2D animTex;
  attribute vec4 skinIndex; attribute vec4 skinWeight;
  attribute vec4 iPosYaw;   // x, y, z, yaw
  attribute vec4 iAnim;     // row A, row B, blend, height scale + 4 x what he has put away (see STOWED)
  attribute vec2 iTilt;     // roll and pitch about his feet, in radians: a horse leaning into a turn or standing on a slope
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
  mat4 crowdMat() {
    mat4 m = poseMat(iAnim.x);
    #ifndef CROWD_FAR
      if (iAnim.z > 0.003) { mat4 n = poseMat(iAnim.y); m = m * (1.0 - iAnim.z) + n * iAnim.z; }
    #endif
    float c = cos(iPosYaw.w), s = sin(iPosYaw.w), k = mod(iAnim.w, 4.0);
    mat4 inst = mat4(c * k, 0.0, -s * k, 0.0, 0.0, k, 0.0, 0.0, s * k, 0.0, c * k, 0.0, iPosYaw.x, iPosYaw.y, iPosYaw.z, 1.0);
    if (iTilt.x != 0.0 || iTilt.y != 0.0) {
      float cr = cos(iTilt.x), sr = sin(iTilt.x), cp = cos(iTilt.y), sp = sin(iTilt.y);
      inst = inst * mat4(cr, cp * sr, sp * sr, 0.0, -sr, cp * cr, sp * cr, 0.0, 0.0, -sp, cp, 0.0, 0.0, 0.0, 0.0, 1.0);
    }
    return inst * m;
  }
`;

function patchSkinning(mat, uniforms, far, depth = false) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    prev?.(sh, renderer);
    sh.uniforms.animTex = uniforms.animTex;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + (far ? '#define CROWD_FAR\n' : '') + SKIN_PARS)
      .replace('#include <begin_vertex>', (depth ? 'mat4 crowdM = crowdMat();\n' : '') + '#include <begin_vertex>\ntransformed = (crowdM * vec4(transformed, 1.0)).xyz * ' + STOWED('floor(iAnim.w * 0.25)') + ';');
    if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 crowdM = crowdMat();\nobjectNormal = normalize(mat3(crowdM) * objectNormal);');
  };
  const key = mat.customProgramCacheKey?.() ?? mat.type;
  mat.customProgramCacheKey = () => key + ':crowd' + (far ? 'F' : 'N');
  return mat;
}

function simplified(geometry, ratio, w = 0.6) {
  if (ratio >= 1) return geometry.index;
  const src = geometry.index.array, pos = geometry.attributes.position.array;
  const target = Math.floor((src.length * ratio) / 3) * 3;
  const index = src instanceof Uint32Array ? src : new Uint32Array(src), uv = geometry.attributes.uv.array;
  let [dst] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, uv, 2, [w, w], null, target, 0.05, []); // (minding the texture, or patterns smear where they fold)
  if (dst.length > target * 1.25) [dst] = MeshoptSimplifier.simplify(index, pos, 3, target, 0.05, []); // far off, the count matters more
  return new THREE.BufferAttribute(dst, 1);
}

export class Crowd {
  /**
   * @param rig   from loadRig
   * @param maps  from loadSoldierMaps
   * @param bake  from bakeAnimations
   * @param types { name: capacity } for soldier types, or { name: { capacity, geometry, hide } } for anything else on the same texture (hide: coloured as a horse)
   */
  constructor(rig, maps, bake, types) {
    this.group = new THREE.Group();
    this.bake = bake;
    this.uniforms = { animTex: { value: bake.texture } };
    this.sets = {};
    this.camPos = new THREE.Vector3();
    this.queue = []; this.n = 0;
    const depthNear = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, false, true);
    const depthFar = patchSkinning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.uniforms, true, true);
    const matNear = patchSkinning(makeSoldierMaterial(maps, { instanced: true }), this.uniforms, false);
    const matFar = patchSkinning(makeSoldierMaterial(maps, { instanced: true }), this.uniforms, true);
    this.materials = [matNear, matFar];
    const hide = [false, true].map((far) => patchSkinning(makeSoldierMaterial(maps, { instanced: true, hide: true }), this.uniforms, far));
    for (const [type, spec] of Object.entries(types)) {
      const capacity = spec.capacity ?? spec, base = spec.geometry || buildSoldierGeometry(rig, type);
      if (!base.attributes.held) base.setAttribute('held', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count), 1));
      const lods = LOD_RATIO.map((ratio, li) => {
        const g = new THREE.InstancedBufferGeometry();
        for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'tintMask', 'color', 'held']) g.setAttribute(k, base.attributes[k]);
        g.setIndex(base.userData.lods?.[li] || simplified(base, ratio));
        const attr = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
        const a = { posYaw: attr('iPosYaw', 4), anim: attr('iAnim', 4), cloth: attr('iTintCloth', 3), accent: attr('iTintAccent', 3), skin: attr('iTintSkin', 4), wear: attr('iWear', 2), tilt: attr('iTilt', 2) }; // skin colour, and which face
        g.instanceCount = 0;
        const far = li === 2;
        const mesh = new THREE.Mesh(g, spec.hide ? hide[+far] : far ? matFar : matNear);
        mesh.customDepthMaterial = far ? depthFar : depthNear;
        mesh.frustumCulled = false;
        mesh.castShadow = true; mesh.receiveShadow = li < 2;
        this.group.add(mesh);
        return { g, a, mesh, n: 0 };
      });
      this.sets[type] = { lods, capacity, tris: lods.map((l) => l.g.index.count / 3) };
    }
  }

  static async ready() { await MeshoptSimplifier.ready; }

  begin(camera) {
    camera.getWorldPosition(this.camPos);
    this.n = 0;
  }

  /** Queues one soldier for this frame. tint: { cloth, accent, skin } as [r,g,b] linear, and face: which of the faces (0 if left out). stow: what he has put away. */
  add(type, x, y, z, yaw, rowA, rowB, blend, scale, tint, stow = 0, dirt = 0, blood = 0, roll = 0, pitch = 0) {
    const dx = x - this.camPos.x, dz = z - this.camPos.z, d2 = dx * dx + dz * dz;
    if (d2 < 0.8 && Math.abs(y + 1 - this.camPos.y) < 1.6 && scale > 0.6) return; // a man the camera is standing inside would only block the view
    const i = this.n++;
    if (i >= this.queue.length) this.queue.push({});
    const q = this.queue[i];
    q.type = type; q.x = x; q.y = y; q.z = z; q.yaw = yaw; q.rowA = rowA; q.rowB = rowB; q.blend = blend; q.scale = scale; q.stow = stow; q.tint = tint; q.d2 = d2; q.dirt = dirt; q.blood = blood; q.roll = roll; q.pitch = pitch;
  }

  /** Sorts the queue by distance and hands out detail levels: a budget for each level as well as a range. */
  end() {
    const list = this.queue.slice(0, this.n).sort((p, q) => p.d2 - q.d2);
    for (const s of Object.values(this.sets)) for (const l of s.lods) l.n = 0;
    const near2 = LOD_DIST[0] ** 2, mid2 = LOD_DIST[1] ** 2;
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
      a.wear.array[i * 2] = q.dirt; a.wear.array[i * 2 + 1] = q.blood; a.tilt.array[i * 2] = q.roll; a.tilt.array[i * 2 + 1] = q.pitch;
      o = i * 3;
      a.cloth.array[o] = t.cloth[0]; a.cloth.array[o + 1] = t.cloth[1]; a.cloth.array[o + 2] = t.cloth[2];
      a.accent.array[o] = t.accent[0]; a.accent.array[o + 1] = t.accent[1]; a.accent.array[o + 2] = t.accent[2];
      o = i * 4;
      a.skin.array[o] = t.skin[0]; a.skin.array[o + 1] = t.skin[1]; a.skin.array[o + 2] = t.skin[2]; a.skin.array[o + 3] = t.face || 0;
      tris += set.tris[li];
    }
    for (const s of Object.values(this.sets)) for (const l of s.lods) {
      l.g.instanceCount = l.n; l.mesh.visible = l.n > 0;
      for (const k in l.a) { const at = l.a[k]; at.clearUpdateRanges?.(); at.addUpdateRange?.(0, l.n * at.itemSize); at.needsUpdate = true; }
    }
    this.tris = tris;
  }
}
