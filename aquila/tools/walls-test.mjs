// What the player can do with a wall: open and shut its gate, go up a tower and shoot from it, and get down again by a ladder or over the edge.
// Usage: node tools/walls-test.mjs
import { TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart, rampartHeight } from '../src/battle/rampart.js';
import { LEAP } from '../src/battle/walls.js';
import { Bow } from '../src/battle/bow.js';
let failed = 0; const check = (ok, text, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}${more ? `  (${more})` : ''}`); if (!ok) failed++; };
const army = (name, list) => ({ name, colour: '#888', units: list.map(([type, men], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}` })) });
/** A town defended by the player (or, with attack, stormed by him). */
const storm = ({ walls = 2, defences = { scorpion: 1 }, works = { ram: 0, tower: 0, mine: 0 }, mine = [['legionary', 60], ['legionary', 60], ['archer', 24]], theirs = [['tribesman', 60], ['tribesman', 60]], attack = false, seed = 3, far = true } = {}) => {
  const side = attack ? 1 : -1, town = { side, front: attack ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, breach: 0, works, defences, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', mine), theirs: army('Gauls', theirs), enemyAttacks: !attack, town }); b.player.hp = b.player.maxHp = 100; b.archer ??= new Bow(b, b.player);
  if (far) for (const u of b.units) if (u.team === 1 - b.home) u.order = 'hold'; // (left alone, to begin with)
  const S = { b, R: town.rampart, p: b.player, W: b.walls, side, out: side > 0 ? Math.PI : 0, seen: [], Z: (d) => town.front + d * side };
  S.run = (secs, each) => { for (let t = 0; t < secs - 1e-6; t += 1 / 30) { b.step(1 / 30); S.seen.push(...b.events); b.events.length = 0; if (each && each(t)) return t; } return secs; };
  S.put = (x, d) => { const p = b.player; if (p.mounted) b.unhorse(p, 'down'); p.saddling = 0; p.x = x; p.z = S.Z(d); p.vx = p.vz = 0; p.in = d >= town.rampart.d0; p.pd = undefined; p.y = b.surface(p.x, p.z); p.mountWait = 0; p.state = 'idle'; };
  S.press = (k) => { b.input[k] = true; S.run(1 / 30); }; S.look = (yaw) => { b.input.aim = yaw; };
  S.saw = (type, f = () => true) => S.seen.some((e) => e.type === type && f(e));
  return S;
};

{ // up a tower, and staying there
  for (const walls of [2, 1]) {
    const S = storm({ walls }), { b, p, R, W } = S, T = R.towers[1], name = walls === 2 ? 'stone' : 'timber'; if (b.player.horse) b.player.horse.dead = true;
    S.put(T.x + 0.8, T.back); S.look(S.out); check(W.offer(p)?.what === 'up', `${name}: at the back of a gate tower he can go up it`);
    S.press('mount'); let feet = new Set(), high = 0; const took = S.run(12, () => { if (p.rung && p.climb > 0) feet.add(Math.floor((((p.climbT % 1) + 1) % 1) * 4)); high = Math.max(high, p.y); return !!p.perch; });
    check(p.perch === T && !p.aloft && Math.abs(p.y - T.y) < 0.05, `${name}: and is standing on top of it`, `${took.toFixed(1)} s, ${p.y.toFixed(1)} m up`); check(feet.size === 4, `${name}: his legs go through the whole stride on the way`);
    p.x = T.x - T.half; b.input.mz = -1 * S.side; S.run(3); b.input.mz = 0; const front = b.depth(p.z); check(front < T.d - T.half + 0.1 && Math.abs(p.y - T.y) < 0.05, `${name}: he walks about up there, and its parapet stops him`, `depth ${front.toFixed(1)}`);
    b.input.mx = 1; S.run(3); b.input.mx = 0; check(Math.abs(p.x - T.x) < T.half + 0.01, `${name}: on every side`);
    // to the bolt-thrower and away from it again
    p.x = T.x; p.z = S.Z(R.scorpions[1].d + 1.5); check(W.offer(p)?.what === 'gun', `${name}: E by the bolt-thrower mans it`); S.press('mount'); check(p.aloft === R.scorpions[1] && R.scorpions[1].by === p, `${name}: he is at the bolt-thrower`);
    S.run(1); S.press('mount'); check(!p.aloft && p.perch === T && !R.scorpions[1].by, `${name}: leaving it, he is still on the tower`); S.run(1); check(Math.abs(p.y - T.y) < 0.05, `${name}: and stays there`);
    // the bow
    S.press('mount'); S.run(0.6); check(!!p.aloft, `${name}: and can go back to it`); S.press('bow'); check(p.bow && !p.aloft && p.perch === T, `${name}: C takes up his bow straight from it`);
    S.run(0.8);
    // down by the ladder
    p.x = T.x; p.z = S.Z(T.d + T.half - 0.1); S.look(S.out + Math.PI); check(W.offer(p)?.what === 'down', `${name}: at the head of the ladder he can climb down`); S.press('mount'); S.run(12, () => !p.rung); check(!p.rung && !p.perch && Math.abs(p.y - b.surface(p.x, p.z)) < 0.05 && p.y < T.y - 1.5, `${name}: and is back on the wall`, `${p.y.toFixed(1)} m`);
  }
}
{ // shooting from the top of it
  const S = storm({ theirs: [['tribesman', 80], ['tribesman', 80]] }), { b, p, R } = S, T = R.towers[1]; S.run(1); b.takeGun(p, T.gun); S.run(0.5); S.press('bow'); S.run(0.8);
  const foes = b.agents.filter((a) => a.team === TEAM.GAUL && !a.dead), hp0 = foes.reduce((s, a) => s + a.hp, 0);
  for (const a of foes) if (Math.hypot(a.x - p.x, a.z - p.z) > 70) { a.x = T.x + (a.x - T.x) * 0.3; a.z = S.Z(-30 - 6 * a.seed); }
  let shot = 0; for (let i = 0; i < 10; i++) { let e = null, bd = 1e9; for (const a of foes) if (!a.dead && !a.gone) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { bd = d; e = a; } } S.look(Math.atan2(e.x - p.x, e.z - p.z)); b.input.sight = null; b.input.attack = true; S.run(1.5); b.input.attack = false; S.run(1); shot = b.archer.shots; }
  const hurt = hp0 - foes.reduce((s, a) => s + Math.max(0, a.hp), 0); check(p.perch === T && shot >= 9, 'he shoots from the tower', `${shot} arrows, ${b.archer.hits} home, ${hurt.toFixed(0)} harm`); check(b.archer.hits >= 3, 'and hits men below');
}
{ // over the edge
  const S = storm(), { b, p, R, W } = S; S.put(44, R.d0 + 0.8); S.run(0.1); S.look(S.out); const h = p.y, o = W.edge(p); check(o?.what === 'jump', 'at the edge of the wall, looking out, Space jumps', o?.text);
  S.press('bash'); let top = 0; S.run(3, () => { top = Math.max(top, p.y); return !p.leap; }); check(!p.in && b.depth(p.z) < R.d0 - 0.5 && p.y < 0.05, 'and he is down outside the wall', `from ${h.toFixed(1)} m, rose to ${top.toFixed(1)}`);
  const lost = 100 - p.hp; check(lost > 15 && lost < 45, 'the worse for it, but alive', `${lost.toFixed(0)} of 100`); check(Math.abs(lost - W.harm(h)) < 2, 'as much as he was told'); S.run(1.2); b.input.mz = -S.side; const z = p.z; S.run(1); check(Math.abs(p.z - z) > 1, 'and on his feet again'); b.input.mz = 0;
  S.put(44, R.d0 + 0.8); S.look(S.out + Math.PI); check(!W.edge(p), 'looking into the town there is nothing to jump over'); S.look(S.out); S.put(44, R.d0 + 2.6); check(!W.edge(p), 'nor in the middle of the walkway');
  const P = storm({ walls: 1 }); P.put(44, P.R.d0 + 0.45); P.look(P.out); P.run(0.1); P.p.hp = 100; P.press('bash'); P.run(2, () => !P.p.leap); check(!P.p.in && P.p.hp === 100, 'a palisade is low enough to jump from unhurt');
  const Q = storm(); Q.run(0.5); Q.b.takeGun(Q.p, Q.R.scorpions[0]); Q.run(0.6); Q.press('mount'); Q.p.z = Q.Z(Q.R.towers[0].d - Q.R.towers[0].half); Q.p.x = Q.R.towers[0].x + 1.4; Q.look(Q.out); Q.run(0.05); const e = Q.W.edge(Q.p); check(e?.what === 'jump' && e.harm > 55, 'from the tower it is a very long way down', e?.text); Q.p.hp = 40; check(/kill you/.test(Q.W.edge(Q.p).text), 'and he is told if it would kill him'); Q.p.guarded = 1; Q.press('bash'); Q.run(3); check(Q.p.dead, 'which it does');
}
{ // down one of their ladders, and up it again
  const S = storm({ far: false }), { b, p, R, W } = S; p.hp = p.maxHp = 1e6; for (const l of R.lanes) l.has = false; const l = R.lanes[0]; S.run(0.2);
  for (const a of b.agents) if (a.team === TEAM.GAUL) { a.x = 90; a.z = S.Z(-70); a.unit.order = 'hold'; } l.placed = true; l.up = true; l.k = 1; l.fx = l.x; l.fz = S.Z(l.foot);
  S.put(l.x, R.d0 + 0.8); S.look(S.out); S.run(0.05); check(b.ladderBy(p) === l, 'at the head of a ladder E still throws it down'); check(W.edge(p)?.what === 'ladder', 'and Space climbs down it');
  S.press('bash'); const feet = new Set(), t = S.run(12, () => { if (p.climb > 0) feet.add(Math.floor((((p.climbT % 1) + 1) % 1) * 4)); return !p.goDown; }); check(!p.in && p.ladder == null && p.y < 0.1 && l.up, 'he is at the foot of it', `${t.toFixed(1)} s`); check(feet.size === 4, 'climbing all the way');
  S.run(0.5); check(b.taskBy(p)?.climb === 0, 'and can climb back'); S.press('mount'); S.run(16, () => p.in && p.ladder == null); check(p.in && Math.abs(p.y - rampartHeight(R, p.x, b.depth(p.z))) < 0.1 && p.y > 5, 'onto the wall again', `${p.y.toFixed(1)} m`);
}
{ // the gate, by hand and by word of mouth
  const S = storm(), { b, p, R, W } = S, g = R.gaps[0]; S.run(1); S.put(0.6, R.gateAt + 1.6); S.look(S.out); check(W.offer(p)?.what === 'gate', 'standing behind the gate, E opens it', W.offer(p)?.text);
  S.press('mount'); const t = S.run(15, () => g.open); check(g.open && !g.broken && S.saw('doors', (e) => e.open && e.x === 0), 'and it opens', `${t.toFixed(1)} s`); check(p.hauling || t < 15, 'by his own hands and another’s');
  S.run(1); const inside = b.agents.filter((a) => a.team === b.home && !a.in).length; check(inside === 0, 'men told to hold do not wander out by it');
  b.order('charge'); S.run(14); const out = b.agents.filter((a) => a.team === b.home && !a.dead && !a.in).length; check(out > 30, 'told to charge they go out by it', `${out} outside`);
  b.order('follow'); S.put(0, 22); S.run(30); const still = b.agents.filter((a) => a.team === b.home && !a.dead && !a.gone && !a.in).length; check(still < out * 0.5, 'and called back they come in', `${still} still outside`);
  // shut from anywhere
  S.put(30, R.d0 + 1.5); for (const a of b.agents) if (a.team === TEAM.GAUL) a.gone = a.dead ? a.gone : (a.z - S.Z(0)) * S.side > -12; S.press('gate'); check(W.wanted === false, 'the word to shut it can be given from the wall'); const u = S.run(25, () => !g.open); check(!g.open && !b.agents.some((a) => a.porter != null), 'and two men see to it', `${u.toFixed(1)} s`);
}
{ // it cannot be shut in the enemy's face, and one that has been broken cannot be shut at all
  const S = storm({ far: false, theirs: [['tribesman', 90], ['tribesman', 90], ['tribesman', 90]], mine: [['legionary', 60], ['legionary', 60]] }), { b, p, R, W } = S, g = R.gaps[0]; p.hp = p.maxHp = 1e6; S.run(1); S.put(0.6, R.gateAt + 1.6); S.press('gate'); S.run(12, () => g.open); S.put(40, R.d0 + 1.5);
  const came = S.run(60, () => b.agents.some((a) => a.team === TEAM.GAUL && a.in && Math.abs(a.x) < 5)); check(came < 60, 'the enemy comes in by an open gate', `${came.toFixed(0)} s`);
  S.press('gate'); S.run(3); check(g.open && S.saw('doors', (e) => e.refused === 'foes'), 'and it cannot be shut on him');
  g.broken = g.open = true; S.press('gate'); check(S.saw('doors', (e) => e.refused === 'broken'), 'a broken gate cannot be shut');
}
{ // a ram has its work to do again when the gate is shut on it
  const S = storm({ far: false, works: { ram: 1, tower: 0, mine: 0 }, theirs: [['tribesman', 90], ['tribesman', 90], ['tribesman', 90]], mine: [['legionary', 60]] }), { b, p, R } = S, g = R.gaps[0], E = R.engines[0]; p.hp = p.maxHp = 1e6; S.put(60, R.d0 + 1.5); S.run(120, () => E.at && g.hp < g.full * 0.9);
  const hp = g.hp; check(E.at && !g.open, 'the ram is at the gate'); g.want = undefined; g.open = true; g.ours = true; S.run(0.2); check(E.done, 'an open gate leaves it nothing to do'); for (const a of b.agents) if (a.team === TEAM.GAUL && a.in) a.gone = true; g.open = false; g.ram = false; E.done = false; S.run(25); check(g.hp < hp || g.broken, 'and a shut one gives it work again', `${hp.toFixed(0)} to ${g.hp.toFixed(0)}`);
}
{ // the same edges for a man who is storming the wall
  const S = storm({ attack: true, mine: [['legionary', 60]], theirs: [['levy', 20]] }), { b, p, R, W } = S; S.put(44, R.d0 + 0.8); S.look(S.out); S.run(0.05); check(!W.offer(p), 'the gate and the towers are not his'); check(W.edge(p)?.what === 'jump', 'but he can jump off their wall'); S.press('bash'); S.run(3, () => !p.leap); check(!p.in && !p.dead, 'and does');
}
check(LEAP.safe > 2.4, 'a palisade is a harmless drop');
console.log(failed ? `${failed} FAILED` : 'All good.'); process.exit(failed ? 1 : 0);
