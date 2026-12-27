// The player's bow: that it hits what he looks at, what drawing and settling are worth, the saddle, sieges, and each thing in its tree.
//   node tools/bow-test.mjs
import { Battle, TEAM, standardBattle } from '../src/battle/sim.js';
import { ARCHER, loft, sight } from '../src/battle/bow.js';
import { makeRampart } from '../src/battle/rampart.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import * as H from '../src/campaign/hero.js';
let bad = 0; const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? `  (${note})` : ''}`); if (!ok) bad++; };
const DT = 1 / 60;
const hero = (know = [], tier = 0) => { const h = H.newHero(); for (const k of know) h.bow[k] = 1; h.gear.bow = tier; return h; };
/** One man at the bow, and one standing in front of him. */
function range({ seed = 1, know = [], tier = 0, dist = 30, type = 'tribesman', wait = 1.7, shots = 1, pace = 0, mounted = pace > 0, side = 0, order = 'hold', facing = Math.PI, high = 1.15, lit = false, walk = 0 } = {}) {
  const b = new Battle({ seed }), p = b.addPlayer(0, 0, 0, 'centurion', mounted ? null : { x: -200, z: -200 }); b.equip(H.worth(hero(know, tier))); b.arm(); b.armBow();
  if (!mounted) { p.mounted = false; p.r = 0.36; }
  b.addUnit({ team: TEAM.GAUL, name: 'x', type, count: 2, cols: 2, x: Math.sin(side) * dist, z: Math.cos(side) * dist, facing: side ? side + Math.PI : facing, order }); b.addUnit({ team: TEAM.GAUL, name: 'far', type, count: 8, cols: 8, x: 0, z: -300, facing: 0, order: 'hold' }); b.addUnit({ team: TEAM.ROME, name: 'ours', type: 'legionary', count: 8, cols: 8, x: 0, z: -340, facing: 0, order: 'hold' });
  for (const u of b.units) u.baseMorale = 1e5;

  const [m, other] = b.units[0].agents, ev = [], I = b.input; I.bow = true; for (let t = 0; t < 0.6; t += DT) b.step(DT); if (lit) { I.throw = true; b.step(DT); I.throw = false; }
  let t0 = 0, n = 0; p.rein = p.speed = pace;
  for (let t = 0; t < 4 + shots * (wait + 1.5) && n < 9e9; t += DT) {
    const d = Math.hypot(m.x - p.x, m.z - p.z); I.aim = Math.atan2(m.x - p.x, m.z - p.z); I.sight = { x: m.x, y: m.y + high, z: m.z, foe: m, d, high }; I.fwd = 0; I.mx = walk; if (pace) p.speed = pace;
    if (p.bow && p.state === 'idle' && n < shots) I.attack = true; if (b.archer.drawing && p.stateT >= wait) { I.attack = false; if (p.stateT > wait + 0.02) t0 = t; }
  b.step(DT); for (const e of b.events) { ev.push({ ...e, at: t }); if (e.type === 'loose' && e.a === p) { n++; I.attack = false; } } b.events.length = 0; if (m.dead && shots === 1) break;
  }
  return { b, p, m, ev, hurt: 90 - m.hp, dead: m.dead, hits: b.archer.hits, shots: b.archer.shots };
}
const many = (o, n = 60) => { let hits = 0, shots = 0, dead = 0, harm = 0, head = 0; for (let s = 1; s <= n; s++) { const g = range({ seed: s, ...o }); hits += g.hits; shots += g.shots; dead += g.dead; for (const e of g.ev) if (e.type === 'wound' && e.b === g.m) { harm += e.dmg; head += !!e.head; } } return { hits, shots, dead, harm, head, n, rate: hits / Math.max(1, shots) }; };

{ const l = loft(60, 0, 50, 9.8), a = Math.atan(l.slope), t = 60 / (Math.cos(a) * 50); check('an arrow is lofted to come down where it should', Math.abs(Math.sin(a) * 50 * t - 4.9 * t * t) < 0.01 && loft(400, 0, 50, 9.8).far); }
const near = many({ dist: 20 }), mid = many({ dist: 45 }), far = many({ dist: 80 }), snap = many({ dist: 45, wait: 0.5 });
check('it finds a man at twenty paces', near.rate > 0.85, near.rate.toFixed(2)); check('oftener than not at forty-five', mid.rate > 0.45 && mid.rate < 0.95, mid.rate.toFixed(2)); check('and seldom enough at eighty', far.rate < mid.rate, far.rate.toFixed(2));
check('a snatched shot goes wide', snap.rate < mid.rate * 0.75, snap.rate.toFixed(2));
const body = many({ dist: 20, type: 'legionary' }), head = many({ dist: 20, type: 'legionary', high: 1.72 }), back = many({ dist: 20, type: 'legionary', facing: 0 });
check('a head is worth the trouble', head.head > 8 && head.harm > body.harm * 1.7, `${head.head} heads; ${Math.round(head.harm)} against ${Math.round(body.harm)}`); check('and so is a back', back.harm > body.harm * 1.2, `${Math.round(back.harm)} against ${Math.round(body.harm)}`);
{ const g = range({ dist: 30, wait: 9, know: [] }), s = g.p.stamina; check('holding it tires him', g.ev.every((e) => e.type !== 'loose') || s < 90, `wind ${Math.round(s)}`); }
{ // what the tree is worth
  const gun = (know, o, n) => many({ know, ...o }, n), r = (x) => x.rate.toFixed(2);
  const a = gun([], { dist: 60, wait: 1.35 }), b = gun(['hand', 'breath'], { dist: 60, wait: 1.35 }); check('a steady hand and held breath tell at a distance', b.rate > a.rate, `${r(a)} to ${r(b)}`);
  const c = gun([], { dist: 75, walk: 1, wait: 1.6 }, 90), d = gun(['hand', 'quick', 'stalk'], { dist: 75, walk: 1, wait: 1.6 }, 90); check('so does learning to shoot on the move', d.rate > c.rate, `${r(c)} to ${r(d)}`);
  const e = gun([], { dist: 30, type: 'legionary' }), f = gun(['hand', 'heavy', 'pitch', 'bodkin'], { dist: 30, type: 'legionary' }); check('narrow heads go through mail', f.harm > e.harm * 1.3, `${Math.round(e.harm)} to ${Math.round(f.harm)}`);
  const g = gun([], { dist: 40, pace: 8, side: 1.2 }), h = gun(['hand', 'seat', 'run'], { dist: 40, pace: 8, side: 1.2 }); check('and a horseman learns to hit from the gallop', h.harm > g.harm * 1.15 && g.shots > 30, `${r(g)} to ${r(h)}`);
  const q = gun([], { dist: 15, pace: 8, side: Math.PI }), w = gun(['hand', 'seat', 'run', 'parthian'], { dist: 15, pace: 8, side: Math.PI }); check('even backwards', w.harm > q.harm * 1.2 && w.shots > 30, `${Math.round(q.harm)} to ${Math.round(w.harm)}`);
  const slow = range({ shots: 6, wait: 0.8, dist: 60 }), fast = range({ shots: 6, wait: 0.5, know: ['hand', 'quick'], dist: 60 }); const last = (x) => x.ev.filter((v) => v.type === 'loose').at(-1).at; check('quick fingers get more arrows away', last(fast) < last(slow), `${last(slow).toFixed(1)} s to ${last(fast).toFixed(1)} s for six`);
  const right = range({ pace: 5, side: -1.6, dist: 30 }); check('a rider cannot shoot to his right', right.shots === 0 && right.ev.some((v) => v.type === 'bow' && v.what === 'side'));
}
{ // taking it up and putting it away
  const b = standardBattle({ seed: 3 }), p = b.player, I = b.input, run = (s) => { for (let t = 0; t < s; t += DT) b.step(DT); }; b.equip(H.worth(hero())); b.arm(); b.armBow(); check('he begins without it', !p.bow && p.lance);
  I.bow = true; run(0.7); check('C takes it up in place of the spear', p.bow && !p.lance); I.bow = true; run(0.7); check('and puts it back for the spear', !p.bow && p.lance);
  I.bow = true; run(0.7); I.attack = true; run(0.6); check('he draws', b.archer.drawing); I.block = true; run(0.05); check('the right button eases it off', p.bow && p.state !== 'chamber' && b.archer.left === b.archer.most); I.attack = false; run(0.2); check('and does not put it away', p.bow); I.block = false; run(0.1); I.block = true; run(0.1); check('pressed by itself, up comes the shield', !p.bow && p.state === 'guard'); I.block = false;
  run(0.6); I.bow = true; run(0.7); I.swap = true; run(0.1); check('X is the sword or spear again', !p.bow); run(0.6); I.mount = true; run(1.5); I.bow = true; run(0.7); check('it serves on foot as well', p.bow && !p.mounted);
  b.archer.left = 0; run(0.1); check('with nothing left to shoot he puts it by', !p.bow); run(0.6); I.bow = true; run(0.1); check('and is told so', !p.bow && b.events.some((e) => e.type === 'bow' && e.what === 'none'));
}
{ // a storm: what he sees from under a wall, the men on top of it, the gate and the engines
  const army = (list) => ({ name: 'x', colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i}` })) });
  const siege = ({ mode = 'attack', seed = 1, works = { ram: 1, tower: 0, mine: 0 }, walls = 2, know = ['hand', 'heavy', 'pitch'] } = {}) => {
    const side = mode === 'attack' ? 1 : -1, front = side > 0 ? 60 : -30, town = { side, front, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, breach: 0.2, works, seed }) };
    const b = battleFromArmies({ seed, heightAt: () => 0, mine: army([['legionary', 60], ['legionary', 60]]), theirs: army([['tribesman', 60], ['tribesman', 60]]), enemyAttacks: mode !== 'attack', town });
    b.equip(H.worth(hero(know))); b.arm(); b.armBow(); b.player.hp = b.player.maxHp = 1e9; for (const u of b.units) u.baseMorale = 1e5; return b;
  };
  /** Looks from behind his shoulder at a point, and takes up the bow and shoots at whatever that turns out to be. */
  const shoot = (b, at, n, lit) => {
    const p = b.player, I = b.input, got = { hits: 0, said: [], seen: null }; if (!p.bow) { I.bow = true; for (let t = 0; t < 0.6; t += DT) b.step(DT); } if (lit && !b.archer.lit) { I.throw = true; b.step(DT); I.throw = false; }
    for (let k = 0; k < n; k++) for (let t = 0, up = false; t < 4; t += DT) {
      const T = at(), yaw = Math.atan2(T.x - p.x, T.z - p.z), ex = p.x - Math.sin(yaw) * 2.4, ez = p.z - Math.cos(yaw) * 2.4, ey = p.y + 2.1, l = Math.hypot(T.x - ex, T.y - ey, T.z - ez); I.aim = yaw; I.sight = sight(b, ex, ey, ez, (T.x - ex) / l, (T.y - ey) / l, (T.z - ez) / l, 2.6); got.seen = I.sight; if (T.see) return got;
      I.attack = !up; if (b.archer.drawing && p.stateT > 1.4) { up = true; I.attack = false; } b.step(DT); for (const e of b.events) { if (e.type === 'bow') got.said.push(e.what); if (e.type === 'gate') got.said.push('open'); } b.events.length = 0;
    }
    got.hits = b.archer.hits; return got;
  };
  { const b = siege(), p = b.player; p.mounted = false; p.r = 0.36; p.x = 0; p.z = 30; const gate = b.rampart.gaps[0], full = gate.hp;
    check('he can mark the gate', shoot(b, () => ({ x: 0.5, y: 2, z: 60, see: true }), 1).seen.gate); check('and the wall either side of it is only wall', !shoot(b, () => ({ x: 30, y: 2, z: 60, see: true }), 1).seen.gate);
    const g = shoot(b, () => ({ x: 0, y: 2.2, z: 60 }), 4, true); check('burning arrows char the gate', gate.hp < full - ARCHER.gate * 2 && g.said.includes('gate'), `${Math.round(full)} to ${Math.round(gate.hp)}`); }
  { const rate = []; for (let seed = 1; seed <= 6; seed++) { const b = siege({ seed }), p = b.player; p.mounted = false; p.r = 0.36; p.x = 0; p.z = 34; for (let t = 0; t < 3; t += DT) b.step(DT); p.x = 0; p.z = 34; const man = () => b.agents.filter((a) => a.team !== p.team && !a.dead && a.in && a.y > 2).sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z))[0]; if (!man()) { rate.push(-1); continue; } const g = shoot(b, () => { const m = man(); return { x: m.x, y: m.y + 1.4, z: m.z }; }, 5); rate.push(g.hits); } check('men on the wall can be shot off it', rate.filter((x) => x > 0).length >= 5, rate.join(' ') + ' of 5'); }
  { const b = siege({ mode: 'defend' }), p = b.player, E = b.rampart.engines[0]; p.mounted = false; p.r = 0.36; const Z = () => b.town.front + b.town.side * E.d; p.x = E.x + 14; p.z = Z() - 2; const heat = E.heat; const g = shoot(b, () => ({ x: E.x, y: 1.6, z: Z() }), 4, true); check('and burning arrows go for an engine', E.heat > heat + ARCHER.engine * 1.5, `heat ${E.heat.toFixed(2)}`); check('eight of them and no more', b.archer.pitch < 8, `${b.archer.pitch} left`); void g; }
}
{ // a battle in which he leaves it alone is the battle it always was
  const run = (arm) => { const b = standardBattle({ seed: 5 }); if (arm) b.armBow(); for (let t = 0; t < 30; t += DT) b.step(DT); return b.agents.map((a) => `${a.x.toFixed(4)},${a.hp.toFixed(2)}`).join(); }; check('left on his back, it changes nothing', run(false) === run(true));
}
{ // the tree itself
  const h = H.newHero(); check('nothing is open without a point', H.mayStudy(h, 'hand') === 'points' && !H.study(h, 'hand')); h.points = 3; check('nor before what it hangs from', H.mayStudy(h, 'quick') === 'shut' && !H.study(h, 'quick'));
  check('then one after another', H.study(h, 'hand') && H.study(h, 'quick') && H.study(h, 'stalk') && h.points === 0); const T = H.TREE; check('every branch is three deep and hangs together', Object.keys(H.BRANCHES).every((br) => [1, 2, 3].every((r) => Object.values(T).filter((t) => t.branch === br && t.row === r).length === 1)) && Object.values(T).every((t) => !t.needs || T[t.needs].row === t.row - 1));
  check('everything in it does something', Object.keys(T).every((k) => { const a = H.newHero(); a.bow[k] = 1; return JSON.stringify(H.worth(a)) !== JSON.stringify(H.PLAIN) && H.says(T[k].gives).length > 4; }));
  const old = H.mend({ level: 4, points: 2, gear: { sword: 1 }, skills: { sword: 1 }, bow: { far: 1 } }); check('an older hero gets a bow and an empty tree', old.gear.bow === 0 && old.bow.hand === 0 && old.bow.far === 0 && old.points === 2);
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
