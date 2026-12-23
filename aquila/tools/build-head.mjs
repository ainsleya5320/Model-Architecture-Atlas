// Thins the CC-BY head scan (Lee Perry-Smith / Infinite-Realities) for use on every soldier, and opens its eyes.
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { weld, simplify, prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { EYES, EYE_Y, HALF, upper, lower } from './eyes.mjs';
const io = new NodeIO(), MM = 52; // one unit of the scan is 52 mm on the soldier
const read = () => io.read('assets-src/head/LeePerrySmith.glb'), prims = (d) => d.getRoot().listMeshes()[0].listPrimitives()[0];
const doc = await read(), whole = prims(await read());
await MeshoptSimplifier.ready;
const ratio = +(process.argv[2] || 0.26);
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }), prune({ keepAttributes: true }), dedup());

// ---------- the eyes. In millimetres, x to his left, y up, z forward, from the scan's own middle ----------
const scan = new THREE.BufferGeometry(); scan.setAttribute('position', new THREE.BufferAttribute(whole.getAttribute('POSITION').getArray().slice(), 3)); scan.setAttribute('uv', new THREE.BufferAttribute(whole.getAttribute('TEXCOORD_0').getArray().slice(), 2)); scan.setIndex([...whole.getIndices().getArray()]); scan.scale(MM, MM, MM);
const skin = new THREE.Mesh(scan, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), V = (...a) => new THREE.Vector3(...a);
const front = (x, y) => { ray.set(V(x, y, 500), V(0, 0, -1)); const h = ray.intersectObject(skin)[0]; return { z: h.point.z, u: h.uv.x, v: h.uv.y }; };
const PX = 2, AT = [-31.8, 30.2], MID = 87.5, WIDE = (out) => (out ? 22.5 : 18.5), HIGH = 11.5, DEEP = 9.5, BALL = 12.4, COLS = 14; // PX: pixels of the picture to the millimetre
const prim = prims(doc), pos = [...prim.getAttribute('POSITION').getArray()], nor = [...prim.getAttribute('NORMAL').getArray()], uvs = [...prim.getAttribute('TEXCOORD_0').getArray()], idx = [...prim.getIndices().getArray()];
const bed = pos.length / 3, set = [];
AT.forEach((X, e) => {
  const side = Math.sign(-X), ball = V(X, MID, front(X, MID + 2).z - 2.6 - BALL), base = pos.length / 3;
  const onBall = (x, y) => ball.z + Math.sqrt(Math.max(9, BALL * BALL - (x - X) ** 2 * 0.62 - (y - MID) ** 2)); // rather flat from side to side, as an eye in its lids looks
  const rows = [[], [], [], [], [], [], [], [], [], []], spot = (t, f, d = 0) => ({ x: X + side * HALF / PX * t, y: MID - (f(t) + d) / PX, u: (EYES[e] + side * HALF * t) / 1024, v: 1 - (EYE_Y + f(t) + d) / 1024 });
  for (let i = 0; i <= COLS; i++) {
    const a = -Math.cos((i / COLS) * Math.PI), t = a, round = Math.sqrt(Math.max(0, 1 - a * a)), end = 1 - round ** 2;
    const rim = (k) => { const x = X + side * WIDE(a < 0) * a, y = MID - (upper(t) + lower(t)) / 2 / PX * end + k * round, f = front(x, y); // (its place in the picture stays clear of the painted eye and its lashes)
      const px = f.u * 1024 - EYES[e], row = (1 - f.v) * 1024 - EYE_Y, clear = HALF * 0.98 * Math.abs(a) + 6 * end;
      return { x, y, z: f.z + 0.5, u: (EYES[e] + (Math.abs(a) > 0.5 ? Math.sign(px) * Math.max(Math.abs(px), clear) : px)) / 1024, v: 1 - (EYE_Y + (k > 0 ? Math.min(row, upper(t) - 5 * round) : Math.max(row, lower(t) + 7 * round))) / 1024 }; };
    const edge = (f, d, out) => { const s = spot(t, f, d), skinZ = front(X + side * WIDE(a < 0) * a, s.y).z; return { ...s, z: Math.max(onBall(s.x, s.y) + out, skinZ * end + (onBall(s.x, s.y) + out) * (1 - end)) }; };
    const T = rim(HIGH), L = rim(-DEEP), te = edge(upper, -1.6, 1.9), le = edge(lower, 1.6, 1.4), mix = (p, q, k, lift) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k + lift * round, u: p.u + (q.u - p.u) * k, v: p.v + (q.v - p.v) * k });
    const inTop = { ...spot(t, upper, 1.2) }, inLow = { ...spot(t, lower, -0.8) }; for (const q of [inTop, inLow]) q.z = Math.min(onBall(q.x, q.y), te.z - 0.5);
    const inner = [0.33, 0.67].map((k) => { const q = mix(inTop, inLow, k, 0); q.z = Math.min(onBall(q.x, q.y), Math.max(te.z, le.z) - 0.5 + 2 * round); return q; });
    [T, mix(T, te, 0.35, -1.2), mix(T, te, 0.62, 1.1), te, inTop, ...inner, inLow, le, mix(le, L, 0.5, 0.5)].forEach((p, k) => rows[k].push(p)); (rows[10] ??= []).push(L);
  }
  // each strip of skin and the ball get normals of their own, so that the edge of the lid is an edge
  for (const [from, to] of [[0, 3], [3, 4], [4, 7], [7, 8], [8, 10]]) {
    const first = pos.length / 3, P = rows.slice(from, to + 1).map((r) => r.map((p) => V(p.x, p.y, p.z)));
    for (let j = 0; j < P.length; j++) for (let i = 0; i <= COLS; i++) {
      const p = rows[from + j][i], across = V().subVectors(P[j][Math.min(COLS, i + 1)], P[j][Math.max(0, i - 1)]).multiplyScalar(side), down = V().subVectors(P[Math.min(P.length - 1, j + 1)][i], P[Math.max(0, j - 1)][i]);
      let n = V().crossVectors(down, across).normalize(); if (from === 4) n = V(p.x - X, p.y - MID, BALL).normalize(); if (!(n.lengthSq() > 0.5) || n.z < 0) n = V(0, 0, 1);
      pos.push(p.x / MM, p.y / MM, p.z / MM); nor.push(n.x, n.y, n.z); uvs.push(p.u, p.v);
      if (i < COLS && j < P.length - 1) { const a = first + j * (COLS + 1) + i, b = a + 1, c = a + COLS + 1, d = c + 1; idx.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
    }
  }
  set.push([X, base]);
  for (let i = 0; i < bed; i++) { // the shut lid beneath goes back out of the way
    const x = pos[i * 3] * MM, y = pos[i * 3 + 1] * MM, z = pos[i * 3 + 2] * MM, k = Math.hypot((x - X) / WIDE((x - X) * side < 0), y > MID ? (y - MID) / HIGH : (y - MID) / DEEP);
    if (k < 0.95 && z > 50) pos[i * 3 + 2] -= (14 * Math.min(1, (0.95 - k) * 5)) / MM;
  }
});
const buffer = prim.getAttribute('POSITION').getBuffer(), put = (name, type, a) => prim.setAttribute(name, doc.createAccessor().setType(type).setArray(new Float32Array(a)).setBuffer(buffer));
put('POSITION', 'VEC3', pos); put('NORMAL', 'VEC3', nor); put('TEXCOORD_0', 'VEC2', uvs); prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buffer));
await doc.transform(prune({ keepAttributes: true }));
await io.write('src/assets/head.glb', doc);
console.log(pos.length / 3, 'points', idx.length / 3, 'triangles', set);
