// The town's houses as the rules and the camera see them: footprints that men, horses and missiles cannot pass through.
// A house is { x, z, y, h } with either r (round) or yaw, hw, hd (half its width along its own x, half its depth along z).

/** A quick way to the few houses near a point: the map is cut into squares, each knowing which houses reach into it. */
export function houseMap(houses) {
  const CELL = 8, map = new Map();
  for (const b of houses) {
    const R = (b.r ?? Math.hypot(b.hw, b.hd)) + 1.5;
    for (let i = Math.floor((b.x - R) / CELL); i <= Math.floor((b.x + R) / CELL); i++) for (let j = Math.floor((b.z - R) / CELL); j <= Math.floor((b.z + R) / CELL); j++) { const k = i * 4096 + j; if (!map.has(k)) map.set(k, []); map.get(k).push(b); }
  }
  const none = [];
  const out = (l, b) => { const i = l.indexOf(b); if (i >= 0) l.splice(i, 1); };
  return {
    list: houses, by: (x, z) => map.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || none,
    /** One of them is no longer there (a barricade, broken up). */
    drop: (b) => { for (const l of map.values()) out(l, b); out(houses, b); },
  };
}

/**
 * How to get a body of radius `r` at (x, z) out of house `b`: null if he is clear of it, otherwise { x, z, nx, nz }, the
 * nearest clear point and the way the wall faces there.
 */
export function outOf(b, x, z, r = 0) {
  const dx = x - b.x, dz = z - b.z;
  if (b.r) {
    const d = Math.hypot(dx, dz), R = b.r + r; if (d >= R) return null;
    const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
    return { x: b.x + nx * R, z: b.z + nz * R, nx, nz };
  }
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = dx * c - dz * s, v = dx * s + dz * c, W = b.hw + r, D = b.hd + r; // into the house's own axes
  if (Math.abs(u) >= W || Math.abs(v) >= D) return null;
  let nu = 0, nv = 0, pu = u, pv = v;
  if (W - Math.abs(u) < D - Math.abs(v)) { nu = u < 0 ? -1 : 1; pu = nu * W; } else { nv = v < 0 ? -1 : 1; pv = nv * D; }
  return { x: b.x + pu * c + pv * s, z: b.z - pu * s + pv * c, nx: nu * c + nv * s, nz: -nu * s + nv * c };
}
