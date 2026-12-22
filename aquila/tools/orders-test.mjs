// Checks the commander's orders headless: units sent to a place get there formed up and facing, lines are drawn up as
// drawn, and units set on one body of the enemy go for that one. Usage: npm run orders
import { standardBattle, TEAM } from '../src/battle/sim.js';
import { gather, line, widthOf } from '../src/battle/formation.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
let bad = 0;
const check = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${name}${note ? '  ' + note : ''}`); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const make = (seed = 3, quiet = true) => { const b = standardBattle({ seed, heightAt: () => 0 }); if (quiet) for (const u of b.units) if (u.team === TEAM.GAUL) u.wake = 1e9; return b; };
const run = (b, secs) => { for (let t = 0; t < secs; t += 1 / 60) b.step(1 / 60); };
const off = (b, u) => { let s = 0, n = 0; for (const a of u.agents) if (!a.dead) { const q = b.slotPos(u, a.slot, {}); s += Math.hypot(q.x - a.x, q.z - a.z); n++; } return s / n; };
{
  const b = make(), mine = b.units.filter((u) => u.team === TEAM.ROME), foot = mine.filter((u) => u.group === 'foot'), foes = b.units.filter((u) => u.team === TEAM.GAUL);
  b.send(gather([foot[0]], -40, -40, foes)); run(b, 40);
  check('one unit marches to a place and halts', foot[0].order === 'hold' && Math.hypot(foot[0].anchor.x + 40, foot[0].anchor.z + 40) < 1, `${foot[0].order} at ${foot[0].cx.toFixed(0)},${foot[0].cz.toFixed(0)}`);
  check('its men are in their places', off(b, foot[0]) < 0.8, off(b, foot[0]).toFixed(2) + ' m astray');
  const plan = line(mine, { x: 30, z: -30 }, { x: -30, z: -30 });
  check('the line faces the enemy when drawn from left to right', Math.abs(wrap(plan[0].facing)) < 0.01);
  const ft = plan.filter((p) => p.u.group === 'foot'), w = ft.reduce((s, p) => s + widthOf(p.u, p.cols), 5);
  check('the foot fill the line that was drawn', w > 48 && w < 64, w.toFixed(0) + ' m of 60');
  check('bowmen form behind, horse on the wing', plan.filter((p) => p.u.group === 'bows').every((p) => p.z < -35) && plan.filter((p) => p.u.group === 'horse').every((p) => Math.abs(p.x) > 30));
  b.send(plan, true); run(b, 40);
  check('all of them get there', mine.every((u) => u.order === 'hold' && off(b, u) < 1.2), mine.map((u) => `${u.order} ${off(b, u).toFixed(1)}`).join(', '));
}
{
  const b = make(5), mine = b.units.filter((u) => u.team === TEAM.ROME), foes = b.units.filter((u) => u.team === TEAM.GAUL && u.group === 'foot'), u = mine[0], prey = foes[foes.length - 1];
  // (its mark is at the far end of their line, so it has others to pass on the way)
  const share = (told) => { const b = make(5), u = b.units.filter((v) => v.team === TEAM.ROME)[0], prey = b.units.filter((v) => v.team === TEAM.GAUL && v.group === 'foot').pop(); let on = 0, all = 0; if (told) b.setOn([u], prey); else b.order('charge', [u]);
    for (let t = 0; t < 70; t += 1 / 60) { b.step(1 / 60); for (const a of u.agents) if (a.target && !a.dead && Math.hypot(a.x - a.target.x, a.z - a.target.z) < 2) { all++; if (a.target.unit === prey) on++; } } return on / (all || 1); };
  const told = share(true), left = share(false);
  check('a unit set on the farthest warband gets to it', told > 0.35 && told > left + 0.25, `${Math.round(told * 100)}% of its fighting, against ${Math.round(left * 100)}% if simply told to charge`);
  const horse = mine.find((v) => v.group === 'horse'), b2 = make(5), h = b2.units.find((v) => v.team === TEAM.ROME && v.group === 'horse'), bows = b2.units.find((v) => v.team === TEAM.GAUL && v.group === 'bows') || b2.units.find((v) => v.team === TEAM.GAUL);
  b2.setOn([h], bows); let hit = null; for (let t = 0; t < 40 && !hit; t += 1 / 60) { b2.step(1 / 60); for (const e of b2.events) if (e.type === 'cavcharge' && e.unit === h) hit = e.target; b2.events.length = 0; }
  check('cavalry ride at the unit they are given', hit === bows, hit?.name);
  const bw = mine.find((v) => v.group === 'bows'); if (bw) { const b3 = make(5), q = b3.units.find((v) => v.team === TEAM.ROME && v.group === 'bows'), far = b3.units.filter((v) => v.team === TEAM.GAUL && v.group === 'foot').pop(); b3.setOn([q], far); run(b3, 60); check('archers shoot at the unit they are given', q.mark === far || far.alive < far.start, q.mark?.name); }
}
{
  // pulled out of a melee
  const b = make(2, false), mine = b.units.filter((u) => u.team === TEAM.ROME); run(b, 50); const u = mine.find((v) => v.engaged && !v.routed);
  if (u) { b.send([{ u, x: u.cx, z: u.cz - 40, facing: 0, cols: u.cols }], true); run(b, 14); check('a unit can be pulled out of a fight', u.routed || u.anchor.z < -30, `at ${u.cz.toFixed(0)}, ${u.alive} left`); } else check('a unit can be pulled out of a fight', false, 'none was engaged');
}
{
  // horse told to hold looks to the enemy's, and comes back
  const b = make(4), h = b.units.find((u) => u.team === TEAM.ROME && u.mounted), e = b.units.find((u) => u.team === TEAM.GAUL && u.mounted), bows = b.units.find((u) => u.team === TEAM.ROME && u.bow);
  b.order('hold'); b.general = null; const at = { x: h.anchor.x, z: h.anchor.z };
  run(b, 3); check('horse told to hold stays where it is while nobody comes', h.order === 'hold' && !h.guard);
  b.setOn([e], bows, true); let met = null, back = false; for (let t = 0; t < 90 && !back; t += 1 / 60) { b.step(1 / 60); for (const v of b.events) if (v.type === 'counter' && v.unit === h) met = v.target; b.events.length = 0; if (met && t > 5 && !e.routed && h.engaged) { for (const a of e.agents) if (!a.dead && b.rand() < 0.02) b.kill(a, h.agents[0], 'front'); } back = !!met && h.order === 'hold' && Math.hypot(h.cx - at.x, h.cz - at.z) < 6; }
  check('it rides out when their horse comes for the line', met === e, met?.name); check('and goes back to its place when that is done', back, `${h.order} at ${h.cx.toFixed(0)},${h.cz.toFixed(0)}, from ${at.x.toFixed(0)},${at.z.toFixed(0)}`);
}
for (const walls of [1, 2]) {
  // the garrison of a wall sent about it
  const army = (l) => ({ name: 'x', colour: '#888', units: l.map(([type, men], i) => ({ type, men, xp: 0, name: type + i })) }), what = walls > 1 ? 'stone wall' : 'palisade';
  const post = (i, x, d) => {
    const town = { side: -1, front: -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, works: { ram: 0, tower: 0, mine: 0 }, seed: 1 }) }, R = town.rampart;
    const b = battleFromArmies({ seed: 1, heightAt: () => 0, mine: army([['legionary', 80], ['legionary', 80], ['legionary', 60], ['archer', 24]]), theirs: army([['tribesman', 90]]), enemyAttacks: true, town });
    b.general = null; for (const u of b.units) if (u.team === TEAM.GAUL) { u.wake = 1e9; u.led = false; u.anchor.z += 60; for (const a of u.agents) a.z += 60; }
    const mine = b.units.filter((u) => u.garrison), n = b.post([mine[i]], x, d < 0 ? d : d > 1 ? R.inside + d : d); run(b, 45);
    return { n, u: mine[i], all: mine.every((u) => off(b, u) < 0.8 && u.agents.every((a) => b.depth(a.z) > R.d0 - 0.3)), y: mine[i].agents.reduce((s, a) => s + a.y, 0) / mine[i].agents.length, H: R.H };
  };
  let r = post(0, -45, 1); check(`${what}: a unit goes along the wall, past the gate`, r.all && r.u.cx < -35 && r.y > r.H * 0.9, `at ${r.u.cx.toFixed(0)}, ${r.y.toFixed(1)} m up`);
  r = post(0, -20, 1); check(`${what}: sent to a stretch that is held, it changes places`, r.all && r.u.cx < -15);
  r = post(1, 5, 8); check(`${what}: it comes down into the street`, r.all && r.y < 0.2);
  r = post(0, 20, -9); check(`${what}: it will not go outside`, r.n === 0 && r.all);
}
{
  // told to keep their arrows, bowmen keep them; told again, they shoot. (No enemy archers, or they shoot ours off the field first)
  const make = () => { const army = (l) => ({ name: 'x', colour: 0, units: l.map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i}`, look: null })) }); const b = battleFromArmies({ seed: 4, heightAt: () => 0, mine: army([['archer', 24], ['legionary', 40]]), theirs: army([['tribesman', 40]]), enemyAttacks: false }); b.general = null; for (const u of b.units) if (u.team === TEAM.GAUL) { u.wake = 1e9; u.led = false; } return b; };
  const b = make(), mine = b.units.find((u) => u.bow && u.team === TEAM.ROME), foe = b.units.find((u) => u.team === TEAM.GAUL && !u.bow), left = (u) => u.agents.reduce((s, a) => s + a.arrows, 0), pila = () => b.units.find((u) => u.type === 'legionary' && u.team === TEAM.ROME).agents.reduce((s, a) => s + (a.isPlayer ? 0 : a.ammo), 0);
  const at = b.bowRange * 0.6; for (const u of [mine]) { const dx = foe.cx - u.cx, dz = foe.cz - at - u.cz; u.anchor.x += dx; u.anchor.z += dz; for (const a of u.agents) { a.x += dx; a.z += dz; } }
  const r = b.keepFire(), full = left(mine), spears = pila(); run(b, 15);
  check('told to hold their fire, archers keep their arrows', r.on && r.n === 2 && left(mine) === full && pila() === spears, `${left(mine)} of ${full}`);
  const r2 = b.keepFire(null, 'bows'); run(b, 15);
  check('told again, they shoot', !r2.on && r2.n === 1 && left(mine) < full - 20, `${left(mine)} of ${full}`);
}
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
