// The besiegers' stone-throwers: worked by their crews and by the player; battlements that go and the cover with them; bolt-throwers smashed, the
// gate shaken, nobody's own men thrown at; left when the enemy is on them, and burnt like any other engine. And the campaign's side of it, old saves too.
//   node tools/throwers-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart, merlonAt, stopsAt } from '../src/battle/rampart.js';
import { STONE } from '../src/battle/throwers.js';
import { WORKS, worksOf, breachOf, nextWork } from '../src/campaign/rules.js';

let bad = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, look: { bearer } })) });
function storm({ works = {}, seed = 1, attack = true, walls = 2, a = attack ? 3 : 2, d = attack ? 2 : 3, bolts = 1 } = {}) {
  const town = { side: attack ? 1 : -1, front: attack ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, breach: 0.2, works: { ram: 0, tower: 0, mine: 0, onager: 2, ...works }, defences: { pitch: 0, scorpion: bolts }, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [...Array(attack ? a : d).fill(['legionary', 80]), ['archer', 24], ['cavalry', 16]], 'aquilifer'), theirs: army('Gauls', [...Array(attack ? d : a).fill(['tribesman', 100]), ['archer', 24], ['noble', 16]], 'standard_gaul'), enemyAttacks: !attack, moraleBonus: [0, 8], town });
  b.setLevel(1); b.player.hp = b.player.maxHp = 1e9; return b;
}
const run = (b, secs, each) => { const seen = [], end = b.time + secs; while (!b.result && b.time < end) { each?.(b); b.step(1 / 30); for (const e of b.events) if (['heave', 'rock', 'alight', 'piece', 'gate'].includes(e.type)) seen.push({ ...e, at: b.time }); b.events.length = 0; } return seen; };
const at = (b, T) => b.agents.filter((a) => a.piece === T && !a.dead).length;

{ // what stands there to begin with
  const with2 = makeRampart({ walls: 2, gate: 3.6, half: 108, works: { onager: 2 }, seed: 4 }), none = makeRampart({ walls: 2, gate: 3.6, half: 108, works: { ram: 1 }, seed: 4 }), camp = makeRampart({ walls: 1, gate: 3.6, half: 108, works: { onager: 2 }, seed: 4, camp: true });
  check('two stone-throwers, one each side', with2.throwers.length === 2 && with2.throwers[0].x * with2.throwers[1].x < 0); check('their work on the wall shows already', with2.fallen > 3 && with2.scars.length > 10, `${with2.fallen} battlements down, ${with2.scars.length} marks`);
  check('a wall nobody has thrown at is whole', none.throwers.length === 0 && none.fallen === 0 && !none.scars.length && none.merlons.length > 60, `${none.merlons.length} battlements`); check('a camp has none of it', camp.throwers.length === 0);
  const m = with2.merlons.find((q) => q.down), up = with2.merlons.find((q) => !q.down); check('where a battlement is gone the wall stops less', stopsAt(with2, m.x) < stopsAt(with2, up.x) - 0.3 && merlonAt(with2, m.x) === m, `${stopsAt(with2, m.x).toFixed(1)} m against ${stopsAt(with2, up.x).toFixed(1)}`);
}
{ // their crews at work, and the man who would be hit by his own side
  let own = 0, shots = 0, rocks = [], guns = 0, down = 0, crew = 0, drag = 0; for (const seed of [1, 2, 3]) {
    const b = storm({ seed }), R = b.rampart, was = R.fallen; b.order('hold'); b.step(1 / 30); crew += R.throwers.reduce((n, T) => n + at(b, T), 0); for (const u of b.units) if (u.team === 0 && !u.mounted) drag = Math.max(drag, Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) - 12);
    const loose = b.throwers.loose.bind(b.throwers); b.throwers.loose = (T, to, mine) => { if (!b.throwers.clear(to.x, to.z, STONE.safe)) own++; return loose(T, to, mine); };
    const seen = run(b, 75); shots += seen.filter((e) => e.type === 'heave').length; rocks.push(...seen.filter((e) => e.type === 'rock')); guns += R.scorpions.filter((s) => s.broken).length; down += R.fallen - was;
    check(`nothing has gone to pieces (${seed})`, b.agents.every((a) => Number.isFinite(a.x + a.y + a.z + a.hp)));
  }
  const kinds = {}; for (const e of rocks) kinds[e.what] = (kinds[e.what] || 0) + 1;
  check('three men at each from the start', crew === 18, crew); check('their company does not go by where they stand', drag < 4, drag.toFixed(1)); check('they keep throwing', shots >= 14, `${shots} stones in three fights of 75 s: ${JSON.stringify(kinds)}`); check('never where their own men are', own === 0);
  check('battlements go', down > 0, `${down}, and ${guns} of 6 bolt-throwers smashed`);
}
{ // what one stone does, thrown by hand from straight above the mark
  const drop = (b, x, y, z) => { b.missiles.length = 0; b.missiles.push({ rock: true, x, y: y + 6, z, vx: 0, vy: -4, vz: 0.01 * b.town.side, t: 3, T: 4, by: null, team: b.throwers.side, spin: 1, skips: 2 }); };
  const b = storm({ bolts: 1 }), R = b.rampart, g = R.scorpions[0]; b.order('hold'); run(b, 1);
  let tries = 0; while (!g.broken && tries++ < 12) { b.throwers.loose(R.throwers[g.x < 0 === R.throwers[0].x < 0 ? 0 : 1], { gun: g, x: g.x, z: b.throwers.Z(g.d), y: b.heightAt(0, 0) + g.y + 0.4 }, true); run(b, 6); } check('a stone that finds a bolt-thrower smashes it', g.broken, `${tries} thrown`);
  const c = storm({ seed: 2 }), p = c.player; c.order('hold'); run(c, 1); if (p.mounted) c.unhorse(p, 'down'); run(c, 2); let hurt = 0; const hp = p.hp;
  for (let k = 0; k < 14; k++) { const a = k * 0.45; drop(c, p.x + Math.cos(a) * (0.3 + k * 0.14), p.y, p.z + Math.sin(a) * (0.3 + k * 0.14)); run(c, 1.6); if (p.state !== 'idle') hurt++; } check('a stone that lands by the player knocks him about, and he gets over it', p.hp < hp, `${(hp - p.hp).toFixed(0)} harm from fourteen`); run(c, 3); check('and he is on his feet again', p.state === 'idle', p.state);
}
{ // the player at one
  const b = storm({ works: { onager: 1 } }), p = b.player, T = b.throwers.list[0], R = b.rampart; b.order('hold'); b.step(1 / 30);
  if (p.mounted) b.unhorse(p, 'down'); p.x = T.x - 2; p.z = b.throwers.Z(T.d) - 1; run(b, 1.5); p.x = T.x - 2; p.z = b.throwers.Z(T.d) - 1; const o = b.walls.offer(p); check('beside it on foot he may take it', o?.what === 'piece', o?.text); b.walls.take(p, o); check('and has it', p.piece === T);
  b.input.mark = { x: 24, y: 5, z: 60 + R.face }; b.input.strike = 0; T.t = 0; const idle = run(b, 5, () => { b.input.mark = { x: 24, y: 5, z: 60 + R.face }; b.input.strike = 0; }); check('it waits for him', !idle.some((e) => e.type === 'heave'));
  const miss = []; for (let i = 0; i < 4; i++) { T.t = Math.min(T.t, 0.1); const seen = run(b, 6, () => { b.input.mark = { x: 24, y: 3, z: 60 + R.face }; b.input.strike = T.loosed > 1 && T.t <= 0 && !b.missiles.some((m) => m.rock) ? 0.4 : 0; }), e = seen.find((q) => q.type === 'rock' && q.mine); if (e) miss.push(Math.hypot(e.x - 24, e.y - 3)); }
  check('his stones go where he looks', miss.length >= 3 && Math.max(...miss) < 1.8, miss.map((v) => v.toFixed(1)).join(', ')); const scars = R.marred; check('and leave their mark', scars >= 3, scars);
  const g = R.gaps[0], hp = g.hp; run(b, 7, () => { T.t = Math.min(T.t, 0.1); b.input.mark = { x: 0, y: 2, z: 60 + R.face }; b.input.strike = 0.4; }); check('the gate feels them', g.hp < hp, `${hp} to ${g.hp}`);
  b.input.strike = 0; b.input.mount = true; p.mountWait = 0; b.step(1 / 30); check('he can leave it', !p.piece);
}
{ // burnt by the other side, and deserted
  const b = storm({ attack: false, bolts: 0 }), T = b.throwers.list[0]; run(b, 2); const had = at(b, T); b.scorch(T, 5); b.step(1 / 30); check('it burns like any other', T.burning && had === 3); run(b, 2); check('and nobody stays by it', at(b, T) === 0); const n = T.stones; run(b, 25); check('nor throws from it', T.stones === n);
  const c = storm({ attack: false, seed: 2, bolts: 0 }), S = c.throwers.list[0]; run(c, 2); const p = c.player; if (p.mounted) c.unhorse(p, 'down'); p.in = false; p.climb = 0; p.x = S.x + 2; p.z = c.throwers.Z(S.d) + 2; run(c, 1.5, () => { p.x = S.x + 2; p.z = c.throwers.Z(S.d) + 2; }); check('with an enemy on them they leave it and fight', at(c, S) === 0, at(c, S));
}
{ // the campaign
  const s = { turns: 0 }, seen = []; worksOf(s, 2); check('a siege begins with none', s.works.onager === 0); s.works.ram = s.works.tower = s.works.mine = 1; check('they are built in their turn', nextWork(s, 2) === 'onager'); const was = breachOf(s, 2); s.works.onager = 1; check('and are worth something', breachOf(s, 2) >= was && WORKS.onager.worth[2] > 0);
  const old = { turns: 3, works: { ram: 1, tower: 1, mine: 0 }, guards: { pitch: 1, scorpion: 1, countermine: 0 } }; check('a siege from an older save goes on', Number.isFinite(breachOf(old, 2)) && old.works.onager === 0 && !!nextWork(old, 2), breachOf(old, 2));
}
console.log(bad ? `${bad} wrong` : 'all well'); process.exit(bad ? 1 : 0);
