// What the women wear at the ear, at the throat and in the hair.
import * as THREE from 'three';

const TAU = Math.PI * 2, GOLD = { color: '#c9973f', metalness: 0.95, roughness: 0.3 }, STONE = { pearl: { color: '#efe6d6', roughness: 0.28, metalness: 0 }, garnet: { color: '#5e0f14', roughness: 0.12, metalness: 0.1 }, green: { color: '#1f5a44', roughness: 0.14, metalness: 0.1 }, glass: { color: '#2c4d74', roughness: 0.12, metalness: 0.1 }, gold: GOLD };
/** ear: 'hoop' or 'drop'; stone; neck: beads round the throat; every: how many gold beads between stones. */
export const JEWELS = {
  claudia: { ear: 'drop', stone: 'garnet', neck: 1, every: 4 }, cornelia: { ear: 'drop', stone: 'pearl', neck: 1, every: 0 }, vibia: { ear: 'drop', stone: 'green', neck: 1, every: 2 }, aelia: { ear: 'hoop', stone: 'glass', neck: 1, every: 3 },
  chelidon: { ear: 'drop', stone: 'gold', neck: 1, every: 0, big: 1.35 }, mother: { ear: 'hoop', stone: 'pearl' }, woman1: { ear: 'hoop', stone: 'gold' }, woman3: { ear: 'drop', stone: 'glass' }, woman2: { ear: 'hoop', stone: 'gold' },
};
/** P: her skin's points in metres; eye: where her eyes are. Returns { head, neck }: groups to hang on those bones. */
export function jewels(kind, P, eye) {
  const J = JEWELS[kind]; if (!J) return null; const head = new THREE.Group(), neck = new THREE.Group(), gold = new THREE.MeshStandardMaterial(GOLD), stone = new THREE.MeshStandardMaterial(STONE[J.stone]), k = J.big || 1, put = (g, m, p, to) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  for (const s of [1, -1]) { // the lobe: what stands out furthest just above where the ear ends
    let low = 9; for (let i = 0; i < P.length; i += 3) if (P[i] * s > 0.062 && P[i + 2] < eye[2] - 0.045 && P[i + 2] > eye[2] - 0.12 && P[i + 1] > eye[1] - 0.07 && P[i + 1] < eye[1]) low = Math.min(low, P[i + 1]);
    let b = null, m = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] > low - 0.002 && P[i + 1] < low + 0.009 && P[i + 2] < eye[2] - 0.045 && P[i + 2] > eye[2] - 0.12 && P[i] * s > m) { m = P[i] * s; b = [P[i], P[i + 1], P[i + 2]]; } if (!b) continue;
    const [x, y, z] = [b[0] + s * 0.0008, b[1] - 0.001, b[2]];
    if (J.ear === 'hoop') put(new THREE.TorusGeometry(0.0062, 0.0008, 6, 24), gold, [x, y - 0.006, z], head).rotation.y = Math.PI / 2 - s * 0.35;
    else { put(new THREE.SphereGeometry(0.0021 * k, 10, 8), gold, [x, y, z], head); put(new THREE.CylinderGeometry(0.0005, 0.0005, 0.008 * k, 5), gold, [x + s * 0.0006, y - 0.0055 * k, z], head); put(new THREE.SphereGeometry(0.0034 * k, 12, 10).scale(1, 1.35, 1), stone, [x + s * 0.0006, y - 0.0135 * k, z], head); put(new THREE.SphereGeometry(0.0012 * k, 8, 6), gold, [x + s * 0.0006, y - 0.019 * k, z], head); }
  }
  if (J.neck) { // beads lying on her skin all the way round, lower in front
    const n = 74, zc = 0.012, path = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, y = 1.497 - 0.033 * Math.max(0, Math.cos(a)) ** 1.4 + 0.012 * Math.max(0, -Math.cos(a)); let r = 0, s = 1e-9; for (let j = 0; j < P.length; j += 3) { if (Math.abs(P[j + 1] - y) > 0.02 || Math.abs(P[j]) > 0.12) continue; const X = P[j], Z = P[j + 2] - zc, h = Math.hypot(X, Z); const c = 1 - Math.cos(Math.atan2(X, Z) - a); if (c < 0.05) { const w = Math.exp(-(((P[j + 1] - y) / 0.005) ** 2) - c / 0.004); r += h * w; s += w; } } path.push([s > 1e-6 ? r / s : 0.06, y, a]); }
    for (let t = 0; t < 6; t++) { const o = path.map((p) => p[0]); path.forEach((p, i) => { p[0] = Math.max(o[i], (o[(i + n - 1) % n] + o[i] * 2 + o[(i + 1) % n]) / 4); }); }
    const at = new THREE.Matrix4(), q = new THREE.Quaternion(), g = new THREE.SphereGeometry(1, 9, 7), stones = [], small = []; path.forEach(([r, y, a], i) => ((J.every ? i % (J.every + 1) === 0 : true) ? stones : small).push([Math.sin(a) * (r + 0.0018), y, Math.cos(a) * (r + 0.0018) + zc]));
    for (const [list, m, w] of [[stones, stone, 0.0031 * (J.every ? 1.15 : 0.88)], [small, gold, 0.0021]]) { if (!list.length) continue; const o = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => o.setMatrixAt(i, at.compose(new THREE.Vector3(...p), q, new THREE.Vector3(w, w, w)))); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; neck.add(o); }
  }
  return { head, neck };
}
/** A ribbon bound round the foot of the knot, twice. */
export function ribbon({ knot, axis, size, ribbon: color }) { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis)); for (const [r, z] of [[0.80, -0.10], [0.76, 0.12]]) { const o = new THREE.Mesh(new THREE.TorusGeometry(size * r, 0.0042, 5, 40).scale(1, 1, 1.3), m); o.position.set(...knot).addScaledVector(new THREE.Vector3(...axis), size * z); o.quaternion.copy(q); o.castShadow = true; g.add(o); } return g; }
