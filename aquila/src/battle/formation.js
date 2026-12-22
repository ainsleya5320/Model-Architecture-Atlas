// Where each of several units should stand when they are sent somewhere together, or told to form along a line
// drawn on the ground. No drawing here, and nothing about time: the commander's view shows the plan, sim.js marches it.

const GAP = 2.5, HORSE_GAP = 6, BEHIND = 9;
/** The width of a unit drawn up in this many files. */
export const widthOf = (u, cols) => Math.max(1, cols) * u.spacing;
const least = (u) => Math.max(3, Math.min(u.alive, u.mounted ? 3 : 4)), most = (u) => Math.max(least(u), Math.ceil(u.alive / (u.alive > 5 ? 2 : 1)));
const colsFor = (u, w) => Math.max(least(u), Math.min(most(u), Math.round(w / u.spacing)));

/** The nearest of the enemy to a point, as a direction to face; or `otherwise` if there are none about. */
export function facingFrom(x, z, foes, otherwise) {
  let best = null, bd = 160 ** 2;
  for (const e of foes) { if (e.routed || e.alive === 0) continue; const d = (e.cx - x) ** 2 + (e.cz - z) ** 2; if (d < bd && d > 1) { bd = d; best = e; } }
  return best ? Math.atan2(best.cx - x, best.cz - z) : otherwise;
}

/** Send units to a point: they keep their places with regard to one another, and face the enemy when they get there. */
export function gather(units, x, z, foes) {
  let n = 0, mx = 0, mz = 0;
  for (const u of units) { n += u.alive; mx += u.cx * u.alive; mz += u.cz * u.alive; }
  if (!n) return [];
  mx /= n; mz /= n;
  const facing = facingFrom(x, z, foes, Math.atan2(x - mx, z - mz));
  // however far apart they have drifted, they come together to something like a line
  let far = 0; for (const u of units) far = Math.max(far, Math.hypot(u.cx - mx, u.cz - mz));
  const k = far > 45 ? 45 / far : 1;
  return units.map((u) => ({ u, x: x + (u.cx - mx) * k, z: z + (u.cz - mz) * k, facing, cols: u.cols }));
}

/**
 * Form up along a line from a to b, facing so that a is the left of the line. The foot take the line itself, in the
 * order they already stand; bowmen form behind them, horse on the wings. The longer the line, the thinner they stand.
 */
export function line(units, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, rx = dx / len, rz = dz / len, facing = Math.atan2(rz, -rx), fx = Math.sin(facing), fz = Math.cos(facing);
  const along = (u) => (u.cx - a.x) * rx + (u.cz - a.z) * rz, sorted = [...units].sort((p, q) => along(p) - along(q));
  let front = sorted.filter((u) => !u.mounted && !u.bow), bows = sorted.filter((u) => u.bow), horse = sorted.filter((u) => u.mounted);
  if (!front.length) { front = bows.length ? bows : horse; if (front === bows) bows = []; else horse = []; }
  const out = [];
  const row = (list, back) => {
    const gaps = GAP * (list.length - 1), men = list.reduce((s, u) => s + u.alive * u.spacing, 0) || 1;
    const cols = list.map((u) => colsFor(u, Math.max(1, len - gaps) * (u.alive * u.spacing) / men)), span = list.reduce((s, u, i) => s + widthOf(u, cols[i]), gaps);
    let at = (len - span) / 2;
    list.forEach((u, i) => { const w = widthOf(u, cols[i]), m = at + w / 2; out.push({ u, x: a.x + rx * m - fx * back, z: a.z + rz * m - fz * back, facing, cols: cols[i] }); at += w + GAP; });
    return span;
  };
  const span = row(front, 0), ranks = Math.max(...front.map((u, i) => Math.ceil(u.alive / out[i].cols)));
  if (bows.length) row(bows, ranks * 1.1 + BEHIND - 4);
  const edge = [(len + span) / 2 + HORSE_GAP, (len - span) / 2 - HORSE_GAP];
  horse.forEach((u, i) => {
    // whichever wing he is nearer, unless the other has none
    const right = horse.length > 1 ? i >= horse.length / 2 : along(u) > len / 2, w = widthOf(u, u.cols), m = right ? edge[0] + w / 2 : edge[1] - w / 2;
    if (right) edge[0] += w + GAP; else edge[1] -= w + GAP;
    out.push({ u, x: a.x + rx * m - fx * 3, z: a.z + rz * m - fz * 3, facing, cols: u.cols });
  });
  return out;
}
