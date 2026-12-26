// The player's cavalry spear: who it reaches, what it does at each pace, when it is no use, how it breaks and is changed.
//   node tools/lance-test.mjs
import { Battle, TEAM, standardBattle } from '../src/battle/sim.js';
import { LANCE } from '../src/battle/lance.js';
import { newHero, worth, GEAR, SLOTS, mend } from '../src/campaign/hero.js';
let bad = 0; const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? `  (${note})` : ''}`); if (!ok) bad++; };
const DT = 1 / 60;
/** One rider, and one man standing twenty paces in front of him (a few more far off, so that the battle is not over at once). */
function meet({ seed = 1, pace = 9.4, type = 'tribesman', facing = Math.PI, hold = true, tier = 0, off = 0, arms = 'spear', dist = 22, secs = 4.5, order = 'hold', aim = 0, dir = 'thrust', count = 4, chase = false } = {}) {
  const b = new Battle({ seed }), p = b.addPlayer(0, 0, 0), h = newHero(); h.gear.spear = tier; b.equip(worth(h)); if (arms !== 'none') b.arm(arms === 'spear');
  b.addUnit({ team: TEAM.GAUL, name: 'x', type, count, cols: 1, x: off, z: dist, facing, order }); b.addUnit({ team: TEAM.GAUL, name: 'far', type, count: 8, cols: 8, x: 0, z: 130, facing: Math.PI, order: 'hold' }); b.addUnit({ team: TEAM.ROME, name: 'ours', type: 'legionary', count: 8, cols: 8, x: 0, z: -90, facing: 0, order: 'hold' });
  for (const u of b.units) u.baseMorale = 1e5; // (nobody runs away)
  const m = b.units[0].agents[0], got = { events: [], m, b, p }, I = b.input; p.rein = p.speed = pace; m.order = order;
  for (let t = 0; t < secs; t += DT) {
    if (chase) p.yaw = Math.atan2(m.x - p.x, m.z - p.z); // (steered at him)
    I.fwd = p.rein < pace - 0.3 ? 1 : 0; I.aim = p.yaw + aim; I.attackDir = dir; I.attack = hold === true ? true : (t % 1.1) < 0.35;
    b.step(DT); for (const e of b.events) got.events.push({ ...e, at: t, d: e.b ? Math.hypot(e.b.x - p.x, e.b.z - p.z) : 0 }); b.events.length = 0; if (hold === true && got.events.some((e) => e.type === 'lance' && (e.what === 'home' || e.what === 'held'))) { for (let k = 0; k < 6; k++) b.step(DT); break; }
  }
  return got;
}
const many = (o, n = 40) => { let home = 0, held = 0, killed = 0, broke = 0, d = 0; for (let s = 1; s <= n; s++) { const g = meet({ seed: s, ...o }), e = g.events.find((x) => x.type === 'lance' && (x.what === 'home' || x.what === 'held')); if (e) { e.what === 'home' ? home++ : held++; d = Math.max(d, e.d); } if ((e?.b || g.m).dead) killed++; if (g.events.some((x) => x.what === 'snapped')) broke++; } return { home, held, killed, broke, d, n }; };

const g = many(), back = many({ facing: 0 }), slow = many({ pace: 5.2, secs: 7 }), walk = many({ pace: 3 }), wide = many({ off: 2.2, dist: 22 });
check('at the gallop it finds its man', g.home + g.held === g.n, `${g.home} home, ${g.held} on the shield, ${g.killed} killed of ${g.n}`);
check('and usually kills him if it goes home', g.killed >= g.home * 0.85);
check('it reaches him well before the horse does', g.d > 2.1 && g.d < 3.5, g.d.toFixed(2) + ' m');
check('from behind there is no stopping it', back.held === 0 && back.killed === back.n, `${back.killed} killed`);
check('at a slow canter it does far less', slow.killed < g.killed * 0.5, `${slow.killed} killed`);
check('and at a walk it does not come down at all', walk.home + walk.held === 0);
check('a man well to one side is passed by', wide.home + wide.held <= wide.n * 0.25, `${wide.home + wide.held}`);
const leg = many({ type: 'legionary' }), wall = many({ type: 'legionary', order: 'wall' }), horse = many({ type: 'cavalry', order: 'charge', dist: 40, chase: true });
check('men in a shield wall turn it more often', wall.held > leg.held, `${leg.held} and ${wall.held} of 40`);
check('and it is good against horsemen', horse.killed > 12, `${horse.killed} killed of 40`);
check('shafts break, but not every time', g.broke > 1 && g.broke < g.n * 0.45, `${g.broke} of ${g.n}`);
const best = many({ tier: 3 }, 60), plain = many({}, 60); check('the best of them breaks less', best.broke < plain.broke, `${best.broke} against ${plain.broke}`);

{ // by hand, standing still
  const b = new Battle({ seed: 1 }), p = b.addPlayer(0, 0, 0); b.equip(worth(newHero())); b.arm(); const worthAt = (z, mounted) => b.lance.prod({ x: 0, z, mounted });
  check('it is a poor thing against a man who is inside it, and better against a horseman', worthAt(1) < worthAt(2.5) * 0.5 && worthAt(3, true) > worthAt(3) * 1.2);
  const poke = (d, n = 40) => { let hits = 0; for (let s = 1; s <= n; s++) { const r = meet({ seed: s, pace: 0, dist: d, hold: 'tap', secs: 2.2, facing: 0 }), e = r.events.find((x) => x.type === 'wound' && x.a === r.p); if (e) { hits++; far = Math.max(far, e.d); } } return { hits, far }; }; let far = 0;
  const r = poke(2.6); check('by hand it reaches a man a sword would not', r.hits > 25 && r.far < 3.6, `${r.hits} of 40 at 2.6 m, the furthest at ${r.far.toFixed(1)}`);
}
{ // changing over, getting down, running out
  const b = standardBattle({ seed: 3 }), p = b.player, I = b.input, run = (s) => { for (let t = 0; t < s; t += DT) b.step(DT); }; b.arm(); check('he begins with it in his hand', p.lance === true && b.lance.left === LANCE.shafts);
  I.swap = true; run(0.1); check('X draws the sword', !p.lance); I.attack = true; I.attackDir = 'slash'; run(0.1); check('and he cannot strike while he changes', p.state === 'idle'); run(0.6); check('but can a moment later', p.kind === 'slash' && p.state !== 'idle'); I.attack = false; run(1.8);
  I.swap = true; run(0.8); check('and X again takes the spear', p.lance); I.mount = true; run(0.05); check('on foot he has his sword', !p.mounted && !p.lance); run(1); I.swap = true; b.events.length = 0; run(0.05); check('and is told so if he asks for the spear', !p.lance && b.events.some((e) => e.type === 'lance' && e.what === 'foot'));
  run(1.2); I.mount = true; run(1.7); check('back in the saddle he takes it up again', p.mounted && p.lance);
  b.lance.strain(1e9); check('a broken one leaves him his sword', !p.lance && b.lance.left === 1); run(0.7); I.swap = true; run(0.7); b.lance.strain(1e9); run(0.7); I.swap = true; run(0.05); check('and when they are gone they are gone', !p.lance && b.lance.left === 0);
}
{ // a battle without one is the battle it always was
  const run = (arm) => { const b = standardBattle({ seed: 5 }); if (arm) b.arm(false); for (let t = 0; t < 40; t += DT) b.step(DT); return b.agents.map((a) => `${a.x.toFixed(4)},${a.hp.toFixed(2)}`).join(); }; check('left by the saddle, it changes nothing', run(false) === run(true));
  const old = mend({ level: 4, gear: { sword: 1, shield: 0, armour: 0, helmet: 0, horse: 2 }, skills: {} }); check('a hero from an older save has the plain one', old.gear.spear === 0 && SLOTS.includes('spear') && GEAR.spear.tiers.length === 4);
}
{ // the other side's horsemen have spears of their own
  const pass = ({ seed, guard, facing = Math.PI, pace = 9.4, type = 'cavalry' }) => {
    const b = new Battle({ seed }), p = b.addPlayer(0, 0, 0); b.equip(worth(newHero())); b.addUnit({ team: TEAM.GAUL, name: 'x', type, count: 4, cols: 1, x: 0.7, z: 40, facing: Math.PI, order: 'charge' }); b.addUnit({ team: TEAM.GAUL, name: 'far', type: 'tribesman', count: 8, cols: 8, x: 0, z: 130, facing: Math.PI, order: 'hold' });
    for (const u of b.units) u.baseMorale = 1e5; const m = b.units[0].agents[0]; p.rein = p.speed = pace; let got = null, hurt = 0;
    for (let t = 0; t < 7 && !got; t += DT) { m.yaw = Math.atan2(p.x - m.x, p.z - m.z); m.speed = Math.max(m.speed, 8); b.input.fwd = 0; b.input.block = !!guard; b.input.aim = p.yaw; const was = p.hp + p.horse.hp; b.step(DT); hurt = was - p.hp - p.horse.hp; got = b.events.find((e) => e.type === 'lance' && e.b === p) || null; b.events.length = 0; }
    return { what: got && got.what, hurt, p };
  };
  const run = (o, n = 20) => { const r = { struck: 0, turned: 0, none: 0, hurt: 0 }; for (let s = 1; s <= n; s++) { const g = pass({ seed: s, ...o }); r[g.what || 'none']++; r.hurt = Math.max(r.hurt, g.hurt); } return r; };
  const open = run({}), shut = run({ guard: true }), light = run({ type: 'lighthorse' });
  check('a trooper with a spear is a danger to a rider who does nothing about him', open.struck >= 14 && open.hurt > 15 && open.hurt < 75, JSON.stringify(open));
  check('and a shield raised to him in time takes it', shut.struck === 0 && shut.turned >= 14, JSON.stringify(shut));
  check('light horse have none', light.struck + light.turned === 0);
}

{ // X pressed in the middle of a blow
  const b = new Battle({ seed: 1 }), p = b.addPlayer(0, 0, 0); b.equip(worth(newHero())); b.arm(); b.addUnit({ team: TEAM.GAUL, name: 'far', type: 'tribesman', count: 8, cols: 8, x: 0, z: 130, facing: Math.PI, order: 'hold' });
  let changes = 0, asked = false; for (let t = 0; t < 4; t += DT) { b.input.aim = 0; b.input.attackDir = 'thrust'; b.input.attack = t > 0.2 && t < 0.5; if (!asked && p.state === 'attack') { asked = true; b.input.swap = true; } b.step(DT); changes += b.events.filter((e) => e.type === 'lance' && e.what === 'sword').length; b.events.length = 0; }
  check('asked for in the middle of a blow, the change comes after it, once', asked && changes === 1 && !p.lance, `${changes}`);
}

console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
