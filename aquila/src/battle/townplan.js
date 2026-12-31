// Where everything in a town stands: its streets, its lots and the square before its temple. Worked out here without three.js, so that the
// rules can be tried over the same ground (tools/town-test.mjs) that src/world/town.js draws. x runs along the wall, d is the depth into the
// town from the wall line, `side` the way along z that the town lies in from there.
//
// A lot is { kind, x, d, yaw, hw, hd | r, h, ... }: a footprint nobody can walk through, and what is to be built on it.
const mulberry = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Half the width of the street that runs in from the gate, between the fronts of the houses. */
export const HIGH_STREET = 5;

/**
 * `inside`: how deep the bank behind a wall under storm goes; null when the town is not being stormed. The plan's `heart` is the open ground in
 * the middle of the place, the square or the green before the chief's hall: { name, d, x: where companies can be drawn up across it }.
 */
export function planTown({ side, half, depth, culture, walls = 0, seed = 1, inside = null }) {
  const rnd = mulberry(1000 + seed * 31), plan = { lots: [], streets: [], trees: [], blazes: [], heart: null }, stormed = inside !== null;
  const yaws = { 'x+': Math.PI / 2, 'x-': -Math.PI / 2, 'd+': side > 0 ? 0 : Math.PI, 'd-': side > 0 ? Math.PI : 0 }; // (turns a house's front, its local +z, that way)
  const near = stormed ? inside + 13 : walls ? 9 : 3, far = depth - 4; // (a stormed town keeps the ground behind its wall clear for the garrison)
  (culture === 'barbarian' ? village : city)(rnd, plan, { yaws, half, near, far, culture, stormed });
  if (stormed) {
    // what stands ready behind a wall that is being stormed: heaps of stones, javelins, a fire to light things at
    for (const k of [-1, 1]) for (const [x, kind, r] of [[12, 'brazier', 0.4], [19, 'stones', 0.9], [27, 'javelins', 0.7], [36, 'stones', 0.9], [50, 'javelins', 0.7], [62, 'stones', 0.9]]) plan.lots.push({ kind, x: k * (x + rnd() * 3), d: inside + 1.8 + rnd() * 0.5, yaw: rnd() * 0.5 - 0.25, r, h: 1, look: rnd() });
    // and the roofs that the besiegers' fire has found, one before the assault and others as it goes on
    const roofs = plan.lots.filter((l) => /house|round|long/.test(l.kind) && l.d > near + 4 && Math.abs(l.x) > 14 && Math.abs(l.x) < 80);
    for (const at of [-60, 25, 80]) { const l = roofs.splice(Math.floor(rnd() * roofs.length), 1)[0]; if (l) plan.blazes.push({ lot: l, at }); }
  }
  return plan;
}

/** Blocks of houses two deep, their fronts on the streets, with alleys between; the temple stands back from a square on the high street. */
function city(rnd, plan, { yaws, half, near, far, culture, stormed }) {
  const { lots, streets, trees } = plan, cross = near + (far - near) * (0.46 + rnd() * 0.08), gap = 2.6, rows = [[near, cross - gap], [cross + gap, far]], own = rnd() < 0.5 ? -1 : 1, edge = half - 7, wild = culture === 'roman' ? 0 : 0.38;
  streets.push({ x0: 0, d0: stormed ? -3 : -6, x1: 0, d1: far, half: HIGH_STREET - 1.7, main: true }, { x0: -edge, d0: cross, x1: edge, d1: cross, half: gap - 0.8 });
  /** A line of houses along the depth, side by side, their fronts to one street. */
  const terrace = (cx, deep, face, high, [a, b]) => {
    let d = a + rnd() * 1.2;
    while (d < b - 5.5) {
      let w = 6.6 + rnd() * 4.4; if (b - d - w < 5.5) w = Math.min(12.5, b - d);
      const storeys = rnd() < (high ? 0.62 : 0.3) ? 2 : 1, back = rnd() * (high ? 0.35 : 0.8);
      lots.push({ kind: 'house', x: cx + (face === 'x+' ? -back : back), d: d + w / 2, yaw: yaws[face] + (rnd() - 0.5) * 0.03, hw: w / 2, hd: deep / 2, h: storeys * 2.9 + 0.3, storeys, flat: rnd() < wild, shop: rnd() < (high ? 0.72 : 0.12), look: rnd() });
      d += w + (rnd() < 0.42 ? 0.05 : 1.7 + rnd() * 1.1);
    }
  };
  for (const s of [-1, 1]) for (const [row, span] of rows.entries()) {
    let x = HIGH_STREET; const [a, b] = span;
    if (s === own && row === 0) {
      const mid = (a + b) / 2, hd = (b - a) / 2, hw = 10, cx = s * (x + hw), back = s * (x + 2 * hw + 9.5);
      streets.push({ x0: s * (HIGH_STREET - 3), d0: mid, x1: s * (x + 2 * hw + 0.8), d1: mid, half: hd + 1, square: true });
      lots.push({ kind: 'temple', x: back, d: mid, yaw: s > 0 ? Math.PI : 0, hw: 8.5, hd: 4.75, h: 7.4 }, { kind: 'fountain', x: cx + s * 1.5, d: mid, yaw: 0, r: 1.75, h: 1.2 });
      plan.heart = { name: 'square', d: mid - 2.4, x: [s * 10.2, 0, s * 21] }; // (before the fountain, across the street, and at the temple's steps)
      for (const [dx, k, face] of [[-5, -1, 'd+'], [1.5, -1, 'd+'], [-4, 1, 'd-'], [3, 1, 'd-']]) if (rnd() < 0.8) lots.push({ kind: 'stall', x: cx + dx * s + rnd() - 0.5, d: mid + k * (hd - 1.8), yaw: yaws[face] + (rnd() - 0.5) * 0.16, hw: 1.5, hd: 0.7, h: 1.1, look: rnd() });
      for (const k of [-1, 1]) trees.push({ x: back - s * 5 + rnd(), d: mid + k * (hd - 1.2), kind: 'tall' }, { x: back + s * 4 + rnd(), d: mid + k * (hd - 1.2), kind: 'tall' });
      x += 2 * hw + 20;
    }
    while (x < edge - 7) {
      const deep = 6 + rnd() * 1.6, deep2 = 6 + rnd() * 1.6, yard = 2 + rnd() * 2.4, two = x + deep + yard + deep2 < edge;
      terrace(s * (x + deep / 2), deep, s > 0 ? 'x-' : 'x+', x === HIGH_STREET, span);
      if (two) { terrace(s * (x + deep + yard + deep2 / 2), deep2, s > 0 ? 'x+' : 'x-', false, span); if (yard > 3.2) trees.push({ x: s * (x + deep + yard / 2), d: a + (b - a) * (0.25 + rnd() * 0.5), kind: 'yard' }); }
      x += (two ? deep + yard + deep2 : deep) + 4.2 + rnd();
    }
  }
}

/** Round houses and long ones about the paths that their people have worn, a chief's hall facing the gate, pens, granaries on posts, stacks. */
function village(rnd, plan, { yaws, half, near, far, stormed }) {
  const { lots, trees } = plan, hall = Math.min(far - 6, near + 24), clear = (x, d, r) => lots.every((l) => Math.hypot(l.x - x, l.d - d) > r + (l.r ?? Math.hypot(l.hw, l.hd) * 0.92) + (l.eaves || 0)) && !(Math.abs(x) < 4.2 + r && d < hall) && !(Math.hypot(x, d - hall + 11) < 7 + r) && !(Math.abs(x) < 14.5 + r && Math.abs(d - hall + 8.6) < 2.6 + r); // (room before the hall for a crowd to stand in)
  lots.push({ kind: 'hall', x: 0, d: hall, yaw: yaws['d-'], hw: 8, hd: 4.2, h: 3.6, eaves: 0.9, look: rnd() });
  for (let tries = 0; tries < 5000 && lots.length < 74; tries++) {
    const x = (rnd() * 2 - 1) * (half - 9), d = near + rnd() * (far - near), q = rnd(), look = rnd();
    // (a door looks towards the middle of the village, more or less)
    const home = Math.atan2(-x, (hall - 11 - d) * (yaws['d+'] ? -1 : 1)) + (rnd() - 0.5) * 0.9;
    if (lots.length < 48) {
      if (q < 0.66) { const r = 2.5 + rnd() * 1.8; if (clear(x, d, r + 1.6)) lots.push({ kind: 'round', x, d, yaw: home, r, h: 1.7 + r * 0.5, eaves: 0.7, look }); }
      else { const hw = 4 + rnd() * 2.4, hd = 2.3 + rnd() * 0.7; if (clear(x, d, Math.hypot(hw, hd) + 1)) lots.push({ kind: 'long', x, d, yaw: home, hw, hd, h: 2.9, eaves: 0.6, look }); }
    } else if (q < 0.3) { if (clear(x, d, 2.4)) lots.push({ kind: 'granary', x, d, yaw: home, hw: 1.5, hd: 1.5, h: 3.2, eaves: 0.4, look }); }
    else if (q < 0.62) { if (clear(x, d, 1.9)) lots.push({ kind: 'stack', x, d, yaw: 0, r: 1.25, h: 2.6, look }); }
    else if (q < 0.86) { if (clear(x, d, 3.2)) lots.push({ kind: 'pen', x, d, yaw: home, hw: 2.4, hd: 1.8, h: 1.1, look }); }
    else if (clear(x, d, 2.4)) { lots.push({ kind: 'cart', x, d, yaw: rnd() * 6.28, hw: 1, hd: 1.4, h: 1.2, look }); }
  }
  lots.push({ kind: 'hearth', x: 0, d: hall - 11, yaw: 0, r: 0.6, h: 0.4 }); plan.heart = { name: 'hall', d: hall - 8.4, x: [0, -9.5, 9.5] };
  for (let i = 0; i < 40 && trees.length < 7; i++) { const x = (rnd() * 2 - 1) * (half - 9), d = near + rnd() * (far - near); if (clear(x, d, 1.6)) trees.push({ x, d, kind: 'yard' }); }
}
