// Men sent out with torches to burn an engine, by the player's garrison and by the enemy's: they form up, go, burn, and come back; the gate is shut behind
// them and is not opened with the enemy on their heels. And men on a wall and behind it do not stand inside one another, nor queue behind one defender.
//   node tools/sortie-test.mjs
import { TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { SORTIE } from '../src/battle/sortie.js';

let bad = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, fury: !!fury, look: { bearer } })) });
function storm({ works = { ram: 1, tower: 1 }, level = 1, seed = 1, attack = true, a = attack ? 4 : 2, d = attack ? 2 : 4 } = {}) {
  const town = { side: attack ? 1 : -1, front: attack ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls: 2, gate: 3.6, half: 108, breach: 0.2, works: { ram: 0, tower: 0, mine: 0, ...works }, defences: { pitch: 0, scorpion: 0 }, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [...Array(a).fill(['legionary', 80]), ['archer', 24], ['cavalry', 16]], 'aquilifer'), theirs: army('Gauls', [...Array(d).fill(['tribesman', 100, true]), ['archer', 24], ['noble', 16]], 'boar'), town, mode: attack ? 'attack' : 'defend', enemyIsRoman: false });
  b.setLevel(level); if (attack) b.order('charge'); b.player.hp = b.player.maxHp = 1e9; return b;
}
const run = (b, secs, each) => { const seen = []; const end = b.time + secs; while (!b.result && b.time < end) { b.step(1 / 30); for (const e of b.events) if (['sortie', 'gate', 'doors', 'alight'].includes(e.type)) seen.push({ ...e, at: b.time }); b.events.length = 0; if (each?.(seen) === false) break; } return seen; };
const near = (b, gap) => () => !b.rampart.engines.some((E) => E.kind === 'ram' && b.rampart.d0 - E.d - E.hl < gap), said = (seen, what) => seen.find((e) => e.type === 'sortie' && e.what === what);
const inside = (b) => b.agents.filter((a) => a.team !== b.home && !a.dead && a.in && b.depth(a.z) > b.rampart.d1 + 1).length;
const chance = SORTIE.chance; SORTIE.chance = [0, 0, 0];

{ // the player's own men, asked for with a key
  const b = storm({ attack: false }); run(b, 60, near(b, 30)); b.input.sortie = true; const S = b.walls.sortie, ram = b.rampart.engines.find((E) => E.kind === 'ram'); let shutBy = null, party = null;
  const seen = run(b, 40, (s) => { party ||= S.party; const out = said(s, 'out'); if (out && shutBy === null && !b.walls.gate.open) shutBy = b.time - out.at; });
  check('asked for, a party forms up', !!said(seen, 'form'), `${said(seen, 'form')?.n} men`); check('it goes out by the gate', !!said(seen, 'out')); check('the gate is shut behind it', shutBy !== null && shutBy < 12, `${shutBy?.toFixed(1)} s`);
  check('the ram burns', ram.burning, `heat ${ram.heat.toFixed(2)}`); check('the enemy did not get in by it', inside(b) < 8, inside(b)); check('it is over in the end', !S.party || S.party.phase === 'home');
}
{ // a whole company, sent from the commander's view: still nobody follows it home
  let worst = 0, burnt = 0; for (const seed of [3, 5]) { const b = storm({ attack: false, seed, a: 2, d: 5 }); run(b, 60, near(b, 30)); b.input.sortie = b.units.filter((u) => u.type === 'legionary').slice(0, 1); run(b, 32); worst = Math.max(worst, inside(b)); burnt += b.rampart.engines.some((E) => E.kind === 'ram' && E.burning); }
  check('a company burns it too', burnt === 2, burnt); check('and is not followed in', worst < 15, worst);
}
{ // refused, and called off
  const b = storm({ attack: false, works: { ram: 0, tower: 0 } }); run(b, 5); b.input.sortie = true; const s = run(b, 1); check('nothing to burn: refused', said(s, 'refused')?.why === 'nothing');
  const c = storm({ attack: false }); run(c, 60, near(c, 30)); c.input.sortie = true; run(c, 1); c.input.sortie = true; check('one party at a time', said(run(c, 1), 'refused')?.why === 'out'); const u = c.units.find((x) => x.sortie); u.order = 'hold'; u.dest = null; c.order?.('follow'); run(c, 1); check('another order takes them off it', !c.units.some((x) => x.sortie && x.order === 'follow'));
}
{ // the player alone, with a torch, beside the ram
  const b = storm({ attack: false }), p = b.player, R = b.rampart; run(b, 60, near(b, 30)); const E = R.engines.find((x) => x.kind === 'ram'); if (p.mounted) { p.mounted = false; } const was = E.heat; let on = 0;
  run(b, 3, () => { p.in = false; p.x = E.x + E.hw + 0.9; p.z = b.town.front + b.town.side * E.d; p.y = 0; p.state = 'idle'; if (p.torching === E) on++; }); check('you can burn one yourself', on > 30 && E.heat > was + 0.1, `heat ${E.heat.toFixed(2)}`);
}
{ // the enemy's: on Normal and Hard he may, on Easy he never does, and not when it is too late
  SORTIE.chance = [1, 1, 1].map((x, i) => (i ? x : chance[0])); const b = storm({ seed: 1 }), seen = run(b, 45); check('the enemy comes out for your ram', !!said(seen, 'out'), said(seen, 'out')?.at.toFixed(0) + ' s'); check('and burns at it', b.rampart.engines.some((E) => E.kind === 'ram' && E.heat > 0.2)); check('your men do not get in by his gate', !seen.some((e) => e.type === 'gate'));
  const e = storm({ level: 0 }); check('not on Easy', !said(run(e, 45), 'form')); const n = storm({}); n.rampart.engines.forEach((E) => { E.d = n.rampart.d0 - E.hl - 10; }); check('nor when you are at the gate already', !said(run(n, 12), 'out')); SORTIE.chance = [0, 0, 0];
}
{ // elbow room on the wall and in the town, and nobody idle behind a friend
  const b = storm({ works: { ram: 1, tower: 1 } }), R = b.rampart; let on = 0, over = 0, tick = 0, streets = 0, crush = 0;
  run(b, 170, () => { if (++tick % 15) return; const men = b.agents.filter((a) => !a.dead && !a.gone && !a.mounted && a.in && a.ladder == null); for (const a of men) { const wall = b.depth(a.z) < R.d1; wall ? on++ : streets++; if (men.some((c) => c !== a && (c.x - a.x) ** 2 + (c.z - a.z) ** 2 < 0.3 ** 2)) wall ? over++ : crush++; } });
  check('men on the wall do not stand in one another', over < on * 0.03, `${over} of ${on}`); check('nor in the town', crush < Math.max(1, streets) * 0.12, `${crush} of ${streets}`);
}
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
