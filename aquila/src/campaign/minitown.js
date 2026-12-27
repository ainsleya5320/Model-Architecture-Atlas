// A small town as it stands on the campaign map, out of the pieces the battlefield's towns are built of.
import * as THREE from 'three';
import { PIECES } from '../world/town.js';

const OWN = new Map();
/** Gives a model materials of the map's own. The battlefield's would bring its snow, rain, sky and lamplight along to the map after a battle. */
function apart(model) {
  for (const m of model.children) {
    let own = OWN.get(m.material.uuid);
    if (!own) {
      own = m.material.clone(); own.userData = {}; own.envMap = null; own.envMapIntensity = 1.25; OWN.set(m.material.uuid, own);
      // (a blue below nothing marks a door or a shutter with somebody behind it: see lamp() in world/dwellings.js)
      own.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_COLOR\nif (vColor.b < 0.0) diffuseColor.b *= vColor.b < -1.0 ? -(vColor.b + 1.0) / vColor.b : -1.0;\n#endif'); };
    }
    m.material = own;
  }
  return model;
}

/** In metres, about its middle: its walls stand 23, 29 or 35 from there by size (0 to 2). culture: 'roman', 'civilised' or 'barbarian'; walls: none, a palisade or stone (0 to 2). */
export function miniatureTown(culture, size, walls) {
  const { Builder, box, house, temple, mulberry } = PIECES, B = new Builder(), rnd = mulberry(77 + size * 5 + (culture === 'barbarian' ? 100 : culture === 'roman' ? 0 : 50)), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const at = (x, z, yaw = 0, y = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(s, s, s));
  const R = [23, 29, 35][size], gate = 4, spots = [];
  if (culture !== 'barbarian' && size > 0) { temple(B, at(-2, -R * 0.3, -Math.PI / 2 + 0.25, 0, 1.25)); spots.push([-2, -R * 0.3, 15]); }
  for (let n = 0; n < 3000; n++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (R - 6.5), x = Math.cos(a) * r, z = Math.sin(a) * r, gap = culture === 'barbarian' ? 9.4 : 10.8;
    if (Math.abs(x) < 3.6 && z > 2) continue;
    if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < (s[2] || gap))) continue;
    spots.push([x, z]); house(B, rnd, at(x, z, culture === 'barbarian' ? rnd() * 6.28 : Math.round(rnd() * 2) * Math.PI / 2 + 0.15, 0, 1.12), culture);
  }
  const n = 14, pt = (k) => [Math.sin((k / n) * 6.2832 + Math.PI / n) * R, Math.cos((k / n) * 6.2832 + Math.PI / n) * R];
  for (let k = 0; k < n && walls; k++) { // (the side with the gate is the last)
    const [ax, az] = pt(k), [bx, bz] = pt(k + 1), len = Math.hypot(bx - ax, bz - az), yaw = -Math.atan2(bz - az, bx - ax), mx = (ax + bx) / 2, mz = (az + bz) / 2, open = k === n - 1;
    if (walls === 2) {
      const H = 6.4, m = at(mx, mz, yaw);
      for (const [x, w] of open ? [[-(len / 2 + gate / 2) / 2, len / 2 - gate / 2], [(len / 2 + gate / 2) / 2, len / 2 - gate / 2]] : [[0, len]]) { B.add('stone', box(w, H, 2.4, x), { matrix: m, grime: 1 }); for (let c = 0; c < Math.floor(w / 2.2); c++) for (const z of [-0.9, 0.9]) B.add('stone', box(1.2, 1.1, 0.6, x - w / 2 + 1.1 + c * 2.2, H, z), { matrix: m, grime: 0 }); }
      if (open) B.add('stone', box(gate + 0.4, 2.2, 3, 0, 4.6), { matrix: m, grime: 0 });
      if (k % 2 === 0 || open || k === n - 2) { const t = at(ax, az, yaw), w = 5.6, h = 9; B.add('stone', box(w, h, w), { matrix: t, tint: [0.97, 0.97, 0.97] }); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) B.add('stone', box(1.3, 1.1, 1.3, x * (w / 2 - 0.65), h, z * (w / 2 - 0.65)), { matrix: t, grime: 0 }); }
    } else {
      const logs = Math.round(len / 0.85);
      for (let i = 0; i < logs; i++) { const f = (i + 0.5) / logs, x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (open && Math.abs(f - 0.5) * len < gate / 2) continue; const v = 0.75 + rnd() * 0.35; B.add('timber', new THREE.CylinderGeometry(0.36, 0.42, 4.2 + rnd() * 0.6, 6).translate(0, 2.1, 0), { matrix: at(x, z), mapping: 'round', su: 2.4, sv: 4, tint: [v, v, v] }); B.add('timber', new THREE.ConeGeometry(0.36, 0.8, 6).translate(0, 4.7, 0), { matrix: at(x, z), mapping: 'round', su: 2, sv: 1, tint: [v * 1.2, v * 1.15, v], grime: 0 }); }
      if (open) for (const s of [-1, 1]) { const t = at(mx + s * (gate / 2 + 1.6), mz, 0); B.add('timber', box(2.8, 7, 2.8), { matrix: t, tint: [0.8, 0.76, 0.7] }); B.add('thatch', new THREE.ConeGeometry(2.9, 2.4, 4, 1, true).rotateY(Math.PI / 4).translate(0, 8.1, 0), { matrix: t, mapping: 'round', su: 12, sv: 3, grime: 0 }); }
    }
  }
  return apart(B.build());
}

/** A farmstead or a hamlet of the country round a town: two or three roofs, in metres about its middle. */
export function miniatureFarm(culture, seed) {
  const { Builder, house, mulberry } = PIECES, B = new Builder(), rnd = mulberry(900 + seed * 31 + (culture === 'barbarian' ? 7 : 0)), UP = new THREE.Vector3(0, 1, 0), spots = [];
  for (let n = 0; n < 60 && spots.length < 2 + (seed % 3); n++) {
    const a = rnd() * 6.283, r = 3 + rnd() * 11, x = Math.cos(a) * r, z = Math.sin(a) * r; if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 11)) continue;
    spots.push([x, z]); house(B, rnd, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, rnd() * 6.283), new THREE.Vector3(1.2, 1.2, 1.2)), culture);
  }
  return apart(B.build());
}
