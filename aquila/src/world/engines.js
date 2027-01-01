// The besiegers' engines as they stand on the field: a ram under a hide-covered shed, a siege tower
// with ladders inside and a bridge at the top, and a stone-thrower with its single arm. Built from boxes and cylinders in metres, with the
// middle of the engine at the origin, its base on the ground and the wall towards +z.
import * as THREE from 'three';
import { BAR } from '../soldier/labour.js';

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
/** A square beam from one point to another. */
function beam(a, b, t = 0.16) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), v = B.clone().sub(A), len = v.length();
  return new THREE.BoxGeometry(t, len, t).applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1)));
}
/** A flat panel standing on edge between two points of its foot, `h` high and leaning by `lean` (metres in at the top along n). */
const DARK = [0.62, 0.56, 0.5], PALE = [1.08, 0.98, 0.82], IRON = [0.32, 0.32, 0.34];

function wheels(half, xs, zs, r, make) {
  return xs.flatMap((x) => zs.map((z) => {
    const B = make();
    B.add('timber', new THREE.CylinderGeometry(r, r, 0.16, 18).rotateZ(Math.PI / 2), { tint: DARK, grime: 0 });
    for (const a of [0, Math.PI / 2]) B.add('timber', box(0.2, r * 1.7, 0.12, 0, -r * 0.85, 0).rotateX(a), { tint: [0.5, 0.45, 0.4], grime: 0 });
    B.add('timber', new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10).rotateZ(Math.PI / 2), { tint: IRON, grime: 0 });
    const g = B.build(); g.position.set(x, r, z); g.userData.r = r;
    return g;
  }));
}

/** make() gives an empty Builder (see town.js). Returns { group, tick(E) }. */
export function makeRam(E, R, make) {
  const B = make(), hl = E.hl, hw = E.hw, eave = 1.95, ridge = 2.75;
  // sills, posts and ties
  for (const k of [-1, 1]) {
    B.add('timber', box(0.2, 0.22, hl * 2, k * (hw - 0.12), 0.42, 0), { tint: DARK });
    for (const z of [-2.8, -0.95, 0.95, 2.8]) B.add('timber', box(0.17, eave - 0.6, 0.17, k * (hw - 0.12), 0.6, z), { tint: DARK, grime: 0.4 });
    B.add('timber', box(0.16, 0.16, hl * 2 + 0.3, k * (hw - 0.12), eave - 0.08, 0), { tint: DARK, grime: 0 });
  }
  for (const z of [-2.8, -0.95, 0.95, 2.8]) {
    B.add('timber', box(hw * 2, 0.15, 0.15, 0, eave - 0.1, z), { tint: DARK, grime: 0 });
    for (const k of [-1, 1]) B.add('timber', beam([k * (hw + 0.1), eave - 0.02, z], [0, ridge, z], 0.13), { tint: DARK, grime: 0 });
  }
  B.add('timber', box(0.16, 0.16, hl * 2 + 0.3, 0, ridge - 0.1, 0), { tint: DARK, grime: 0 });
  // the roof: raw hides over planks, ragged along the eaves
  const slope = Math.hypot(hw + 0.35, ridge - eave + 0.16), tilt = Math.atan2(ridge - eave + 0.16, hw + 0.35);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -hl + 0.62 + i * 1.19, v = 0.84 + ((i * 7 + (k > 0 ? 3 : 0)) % 5) * 0.07;
      B.add('hide', new THREE.BoxGeometry(slope + (i % 2) * 0.1, 0.07, 1.3).rotateZ(-k * tilt).translate(k * (hw + 0.35) / 2, (ridge + eave - 0.16) / 2 + 0.1 + (i % 2) * 0.025, z), { tint: [v, v * 0.96, v * 0.9], grime: 0 });
    }
    // and hung down the sides at the forward end, where the arrows come from
    B.add('hide', box(0.05, 1.0, 1.9, k * (hw + 0.02), eave - 1.0, 1.85), { tint: [0.86, 0.8, 0.72], grime: 0.5 });
  }
  const group = B.build(), rolling = wheels(hl, [-hw - 0.04, hw + 0.04], [-2.0, 2.0], 0.42, make);
  for (const w of rolling) group.add(w);
  // the ram itself, slung on ropes from the ridge
  const L = make(), lead = 0.15; // (lead: how far forward of the shed's middle it hangs at rest)
  L.add('timber', new THREE.CylinderGeometry(0.2, 0.24, 6.1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.1), { mapping: 'round', su: 1.4, sv: 6.1, tint: PALE, grime: 0 });
  L.add('timber', new THREE.CylinderGeometry(0.2, 0.27, 0.55, 12).rotateX(Math.PI / 2).translate(0, 0, 3.35), { tint: IRON, grime: 0 });
  L.add('timber', new THREE.SphereGeometry(0.2, 12, 8).translate(0, 0, 3.6), { tint: IRON, grime: 0 });
  for (const z of [-2.2, 0, 2.2]) L.add('timber', new THREE.CylinderGeometry(0.265, 0.265, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, z), { tint: IRON, grime: 0 });
  // a bar through it for each pair of the crew to push and swing it by
  for (const [x, z] of E.stations) if (x > 0) L.add('timber', new THREE.CylinderGeometry(0.035, 0.035, 2.16, 8).rotateZ(Math.PI / 2).translate(0, 0, z + BAR.reach - lead), { tint: PALE, grime: 0 });
  const log = L.build(); group.add(log);
  const ropes = [-2.0, 2.0].map((z) => { const r = make(); for (const k of [-0.13, 0.13]) r.add('timber', box(0.045, 1.45, 0.045, k, -1.45, 0), { tint: [1.3, 1.15, 0.85], grime: 0 }); const g = r.build(); g.position.set(0, ridge - 0.1, z); group.add(g); return g; });
  return { group, tick(e) {
    // it hangs 1.45 m below the ridge and swings like the pendulum it is (swing: -1 drawn back, 1 home)
    const s = e.swing * BAR.swing, a = Math.asin(Math.max(-0.6, Math.min(0.6, s / 1.45)));
    log.position.set(0, ridge - 0.1 - 1.45 * Math.cos(a), s + lead);
    for (const r of ropes) r.rotation.x = -a;
    for (const w of rolling) w.rotation.x = e.roll / w.userData.r;
  } };
}

/**
 * A bolt-thrower on its stand: two arms sprung in twisted cord, a slider between them and a bolt in the groove. The top
 * turns to its mark. s = { yaw, pitch, kick, t } from the battle rules; the muzzle is a metre above the platform, towards +z.
 */
export function makeScorpion(make) {
  const S = make();
  for (const [x, z] of [[-0.5, -0.45], [0.5, -0.45], [0, 0.6]]) S.add('timber', beam([x, 0, z], [0, 0.82, 0], 0.09), { tint: DARK, grime: 0 });
  S.add('timber', box(0.14, 0.24, 0.14, 0, 0.72, 0), { tint: IRON, grime: 0 });
  const group = S.build(), T = make();
  T.add('timber', box(0.16, 0.13, 1.7, 0, -0.06, -0.35), { tint: PALE, grime: 0 });
  T.add('timber', box(0.95, 0.09, 0.2, 0, -0.27, 0.35), { tint: DARK, grime: 0 }); T.add('timber', box(0.95, 0.09, 0.2, 0, 0.24, 0.35), { tint: DARK, grime: 0 });
  for (const k of [-1, 1]) {
    T.add('timber', new THREE.CylinderGeometry(0.09, 0.09, 0.44, 10).translate(k * 0.3, 0.02, 0.35), { tint: [1.35, 1.2, 0.9], grime: 0 });
    T.add('timber', box(0.05, 0.5, 0.22, k * 0.45, -0.24, 0.35), { tint: IRON, grime: 0 });
    T.add('timber', beam([k * 0.3, 0.02, 0.35], [k * 0.86, 0.02, 0.02], 0.06), { tint: DARK, grime: 0 });
  }
  T.add('timber', new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8).rotateZ(Math.PI / 2).translate(0, 0, -1.12), { tint: DARK, grime: 0 });
  const top = T.build(); top.position.y = 1; top.rotation.order = 'YXZ'; group.add(top);
  const cords = [-1, 1].map((k) => { const c = make(); c.add('timber', box(0.025, 0.025, 1, 0, 0, 0.5), { tint: [1.3, 1.2, 0.95], grime: 0 }); const g = c.build(); g.position.set(k * 0.86, 0.06, 0.02); top.add(g); return { k, g }; });
  const D = make();
  D.add('timber', box(0.035, 0.035, 0.85, 0, 0.08, 0), { tint: PALE, grime: 0 }); D.add('timber', new THREE.ConeGeometry(0.04, 0.18, 6).rotateX(Math.PI / 2).translate(0, 0.1, 0.5), { tint: IRON, grime: 0 });
  const bolt = D.build(); top.add(bolt);
  let yaw = null, pitch = 0;
  return { group, tick(s, side, dt) {
    const to = s.aimed ? s.yaw : side > 0 ? Math.PI : 0; // (until the rules have begun, it points straight out)
    if (yaw === null) yaw = to;
    yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * Math.min(1, dt * 8); pitch += (s.pitch - pitch) * Math.min(1, dt * 8);
    top.rotation.y = yaw; top.rotation.x = pitch - s.kick * 0.05;
    // wound back over the last seconds before it is ready, and let go
    const drawn = Math.max(0, Math.min(1, 1 - (s.t - 0.8) / 5)), z = -0.05 - 0.75 * drawn;
    for (const { k, g } of cords) { const dx = -k * 0.86, dz = z - 0.02; g.rotation.y = Math.atan2(dx, dz); g.scale.z = Math.hypot(dx, dz); }
    bolt.visible = drawn > 0.95 && s.bolts > 0; bolt.position.z = z + 0.42;
  } };
}

/**
 * A stone-thrower on its four small wheels: an arm set in a thick hank of twisted cord, wound down behind by hand and stopped by a padded
 * beam when it is let go. T = { t, loosed, stones, yaw, x } from the battle rules. The group is turned to T.yaw by whoever places it.
 */
export const ONAGER = { arm: 2.15, rest: 0.14, wound: -1.2, pivot: 0.66, drum: -2.16, wind: 14 };
export function makeOnager(make) {
  const B = make(), O = ONAGER;
  for (const k of [-1, 1]) {
    B.add('timber', box(0.24, 0.27, 4.0, k * 0.74, 0.34, -0.25), { tint: DARK, grime: 0.3 });
    B.add('timber', box(0.2, 0.5, 0.62, k * 0.74, 0.55, 0), { tint: PALE, grime: 0 });
    B.add('timber', new THREE.CylinderGeometry(0.25, 0.25, 0.08, 14).rotateZ(Math.PI / 2).translate(k * 0.9, O.pivot, 0), { tint: IRON, grime: 0 });
    B.add('timber', new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8).rotateZ(Math.PI / 2).translate(k * 0.97, O.pivot, 0), { tint: [0.2, 0.2, 0.21], grime: 0 });
    B.add('timber', beam([k * 0.66, 0.55, 0.42], [k * 0.58, 2.42, 0.62], 0.17), { tint: DARK, grime: 0 }); B.add('timber', beam([k * 0.7, 0.55, 1.62], [k * 0.58, 2.2, 0.68], 0.14), { tint: DARK, grime: 0 });
    B.add('timber', beam([k * 0.66, 0.55, O.drum], [k * 0.66, 1.08, O.drum], 0.14), { tint: DARK, grime: 0 });
  }
  for (const z of [-1.9, -0.95, 0.75, 1.55]) B.add('timber', box(1.7, 0.18, 0.2, 0, 0.36, z), { tint: DARK, grime: 0 });
  // the cords, and the beam that stops the arm with a sack of chaff lashed to it
  B.add('timber', new THREE.CylinderGeometry(0.19, 0.19, 1.5, 14, 6).rotateZ(Math.PI / 2).translate(0, O.pivot, 0), { mapping: 'round', su: 3, sv: 0.4, tint: [1.35, 1.18, 0.86], grime: 0 });
  B.add('timber', box(1.5, 0.2, 0.2, 0, 2.2, 0.66), { tint: DARK, grime: 0 });
  B.add('hide', new THREE.SphereGeometry(0.3, 14, 10).scale(1.25, 0.92, 0.62).translate(0, 2.27, 0.47), { mapping: 'round', tint: [1.15, 1.02, 0.8], grime: 0 }); for (const x of [-0.2, 0.2]) B.add('timber', box(0.05, 0.5, 0.62, x, 2.03, 0.55), { tint: [1.3, 1.15, 0.85], grime: 0 });
  const group = B.build(), rolling = wheels(0, [-1.0, 1.0], [-1.5, 1.25], 0.34, make); for (const w of rolling) group.add(w);
  const A = make(); A.add('timber', box(0.17, O.arm - 0.2, 0.2, 0, 0, 0), { tint: PALE, grime: 0 }); A.add('timber', box(0.13, 0.4, 0.15, 0, O.arm - 0.25, 0), { tint: PALE, grime: 0 });
  for (const y of [0.3, 0.95, 1.6]) A.add('timber', box(0.2, 0.09, 0.23, 0, y, 0), { tint: [1.3, 1.15, 0.85], grime: 0 }); // (bound with cord, or it would split)
  A.add('hide', new THREE.SphereGeometry(0.27, 12, 6, 0, 6.2832, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.1, 0.7).rotateX(Math.PI).translate(0, O.arm + 0.12, -0.1), { mapping: 'round', tint: [0.85, 0.78, 0.68], grime: 0 });
  const arm = A.build(); arm.position.set(0, O.pivot, 0); group.add(arm);
  const S = make(); S.add('stone', new THREE.IcosahedronGeometry(0.25, 1), { mapping: 'round', grime: 0 }); const ball = S.build(); ball.position.set(0, O.arm + 0.13, 0.05); arm.add(ball);
  const D = make(); D.add('timber', new THREE.CylinderGeometry(0.11, 0.11, 1.5, 10).rotateZ(Math.PI / 2), { tint: DARK, grime: 0 }); for (const x of [-0.5, 0.5]) for (const a of [0, Math.PI / 2]) D.add('timber', box(0.05, 0.84, 0.05, x, -0.42, 0).rotateX(a), { tint: PALE, grime: 0 });
  const drum = D.build(); drum.position.set(0, 1.0, O.drum); group.add(drum);
  const C = make(); C.add('timber', box(0.045, 0.045, 1, 0, 0, 0.5), { tint: [1.3, 1.2, 0.95], grime: 0 }); const rope = C.build(); rope.position.set(0, 1.0, O.drum); group.add(rope);
  const tip = new THREE.Vector3(), from = new THREE.Vector3(0, 1.0, O.drum);
  return { group, tick(T) {
    const w = Math.max(0, Math.min(1, 1 - (T.t - 0.6) / O.wind)), up = Math.min(1, T.loosed / 0.13), swing = T.loosed < 0.9;
    // let go it is at the beam before the eye can follow, and shudders there; then it is wound down again, tooth by tooth
    const a = swing ? O.wound + (O.rest - O.wound) * up * up - (T.loosed > 0.13 ? 0.22 * Math.exp(-(T.loosed - 0.13) * 6) * Math.abs(Math.sin((T.loosed - 0.13) * 17)) : 0) : O.rest + (O.wound - O.rest) * w ** 0.85;
    arm.rotation.x = a; ball.visible = !swing && T.t < 2.2 && T.stones > 0; drum.rotation.x = -a * 9;
    tip.set(0, O.pivot + Math.cos(a) * (O.arm - 0.25), Math.sin(a) * (O.arm - 0.25)).sub(from); const far = tip.length(); rope.scale.z = far; rope.rotation.set(-Math.asin(tip.y / far), Math.atan2(tip.x, tip.z), 0, 'YXZ'); rope.visible = !swing || up >= 1;
    group.rotation.x = T.loosed < 1 ? 0.045 * Math.exp(-T.loosed * 4) * Math.sin(T.loosed * 15) : 0; group.position.y = T.loosed < 0.5 ? 0.07 * Math.sin(Math.min(1, T.loosed / 0.5) * Math.PI) : 0; // (it kicks like a mule, which is what the soldiers call it after)
  } };
}

export function makeTower(E, R, make) {
  const B = make(), H = R.H, hl = E.hl, hw = E.hw, top = H + 1.15, inset = 0.0;
  const post = 0.2, zs = [-hl + 0.1, 0.0, hl - 0.1];
  for (const k of [-1, 1]) for (const z of zs) B.add('timber', box(post, top - 0.2, post, k * (hw - 0.1), 0.35, z), { tint: DARK, grime: 0.6 });
  // sills and a girt at each stage, braced crosswise on the open back
  for (const y of [0.35, 2.2, 4.0, H - 0.18]) {
    for (const k of [-1, 1]) B.add('timber', box(0.18, 0.18, hl * 2, k * (hw - 0.1), y, 0), { tint: DARK, grime: 0 });
    if (y > 2.4 || y < 1) B.add('timber', box(hw * 2, 0.18, 0.18, 0, y, -hl + 0.1), { tint: DARK, grime: 0 });
    B.add('timber', box(hw * 2, 0.18, 0.18, 0, y, hl - 0.1), { tint: DARK, grime: 0 });
  }
  for (const k of [-1, 1]) B.add('timber', beam([k * (hw - 0.1), 2.3, -hl + 0.08], [k * 0.25, 4.0, -hl + 0.08], 0.12), { tint: DARK, grime: 0 });
  // planked sides and front, with raw hides nailed over them against fire
  const planks = (side, z0, z1, y0, y1) => {
    const n = Math.round((y1 - y0) / 0.32);
    for (let i = 0; i < n; i++) { const v = 0.78 + ((i * 5 + (side > 0 ? 2 : 0)) % 7) * 0.05; B.add('timber', box(0.06, 0.3, z1 - z0, side * hw, y0 + i * 0.32, (z0 + z1) / 2), { tint: [v, v * 0.93, v * 0.82], grime: 0.2 }); }
  };
  for (const k of [-1, 1]) planks(k, -hl, hl, 0.55, top);
  for (let i = 0; i < Math.round((H - 0.7) / 0.32); i++) { const v = 0.8 + ((i * 3) % 5) * 0.06; B.add('timber', box(hw * 2, 0.3, 0.06, 0, 0.55 + i * 0.32, hl), { tint: [v, v * 0.93, v * 0.82], grime: 0.2 }); }
  const hides = [[0.9, 1.7, 1.9], [2.7, 1.9, 1.8], [4.4, 1.5, 1.9]];
  hides.forEach(([y, h, w], i) => {
    for (const k of [-1, 1]) for (const z of [-1.05, 1.05]) { const v = 0.8 + ((i * 3 + (z > 0 ? 1 : 0) + (k > 0 ? 2 : 0)) % 5) * 0.08; B.add('hide', box(0.05, h, w + 0.2, k * (hw + 0.055 + (i % 2) * 0.02), y, z), { tint: [v, v * 0.96, v * 0.9], grime: 0 }); }
    for (const x of [-0.95, 0.95]) { const v = 0.8 + ((i * 4 + (x > 0 ? 2 : 0)) % 5) * 0.08; if (y + h < H) B.add('hide', box(w, h, 0.05, x, y, hl + 0.055 + (i % 2) * 0.02), { tint: [v, v * 0.96, v * 0.9], grime: 0 }); }
  });
  // floors: a low deck forward for the men who push, and the fighting floor with the well the ladders come up through
  B.add('timber', box(hw * 2 - 0.1, 0.1, 1.45, 0, H - 0.1, hl - 0.72), { tint: PALE, grime: 0 });
  for (const k of [-1, 1]) B.add('timber', box(0.45, 0.1, hl * 2 - 1.4, k * (hw - 0.3), H - 0.1, -0.72), { tint: PALE, grime: 0 });
  // the ladders, side by side, at the slope the men climb
  const foot = E.stop === undefined ? 0 : (R.lanes.find((l) => l.tower === E).foot - E.stop);
  for (const x of [-0.65, 0.65]) {
    for (const k of [-0.26, 0.26]) B.add('timber', beam([x + k, 0.05, foot], [x + k, H + 0.75, foot + R.run * (1 + 0.75 / H)], 0.075), { tint: PALE, grime: 0 });
    for (let y = 0.33; y < H + 0.1; y += 0.32) B.add('timber', box(0.54, 0.05, 0.05, x, y - 0.025, foot + (y / H) * R.run), { tint: PALE, grime: 0 });
  }
  // the bars the crew push at, taken away once it is at the wall
  const P = make();
  for (const z of [...new Set(E.stations.map((s) => s[1]))]) P.add('timber', box(hw * 2 - 0.3, 0.09, 0.09, 0, BAR.height - 0.045, z + BAR.reach), { tint: PALE, grime: 0 });
  const bars = P.build();
  const group = B.build(), rolling = wheels(hl, [-hw - 0.16, hw + 0.16], [-hl + 0.6, hl - 0.6], 0.55, make);
  for (const w of rolling) group.add(w);
  // the bridge: hinged at the sill of the upper floor, a shield for the men behind it until it drops
  const D = make(), len = 2.05;
  for (let i = 0; i < 9; i++) { const v = 0.85 + ((i * 5) % 7) * 0.05; D.add('timber', box(hw * 2 - 0.45, 0.22, 0.09, 0, i * 0.228, 0), { tint: [v, v * 0.93, v * 0.82], grime: 0 }); }
  for (const x of [-1.2, 1.2]) D.add('timber', box(0.14, len, 0.1, x, 0, -0.08), { tint: DARK, grime: 0 });
  for (const x of [-0.85, 0.85]) D.add('hide', box(1.6, 1.6, 0.04, x * 0.92, 0.25, 0.07), { tint: [0.9, 0.86, 0.8], grime: 0 });
  const door = D.build(); door.position.set(0, H + 0.02, hl - 0.05); group.add(door); group.add(bars);
  return { group, tick(e) {
    bars.visible = !e.at;
    const k = e.bridge, drop = k * k * (1 + 0.0 * k);
    door.rotation.x = drop * (Math.PI / 2 - 0.02);
    for (const w of rolling) w.rotation.x = e.roll / w.userData.r;
  } };
}
