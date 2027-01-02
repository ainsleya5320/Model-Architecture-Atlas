// How a garrison fights for its town: the heads of the ladders are barred, the reserve waits behind a gate that is being rammed, a company
// driven off the wall draws up again in the street (once, and not on Easy, nor with its chief dead), men go up ladders one behind another,
// and a siege tower puts men on the wall faster than ladders do.   node tools/garrison-test.mjs
import { TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { SORTIE } from '../src/battle/sortie.js';

SORTIE.chance = [0, 0, 0]; // (a reserve sent out with torches is not in the street when the gate goes down: tools/sortie-test.mjs has those)

let bad = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, fury: !!fury, look: { bearer } })) });
function storm({ works = {}, level = 1, seed = 1, attack = true }) {
  const a = attack ? 4 : 2, d = attack ? 2 : 4;
  const town = { side: attack ? 1 : -1, front: attack ? 60 : -30, gate: 3.6, walled: true, rampart: makeRampart({ walls: 2, gate: 3.6, half: 108, breach: 0.2, works: { ram: 0, tower: 0, mine: 0, ...works }, defences: { pitch: 0, scorpion: 0 }, seed }) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [...Array(a).fill(['legionary', 80]), ['archer', 24]], 'aquilifer'), theirs: army('Gauls', [...Array(d).fill(['tribesman', 100, true]), ['tribesman', 40], ['tribesman', 40], ['tribesman', 40]], 'standard_gaul'), enemyAttacks: !attack, moraleBonus: attack ? [0, 8] : [8, 0], town });
  b.setLevel(level); if (attack) b.order('charge'); b.player.hp = b.player.maxHp = 1e9; return b;
}
const run = (b, secs, each) => { const seen = {}; const end = b.time + secs; while (!b.result && b.time < end) { b.step(1 / 30); for (const e of b.events) (seen[e.type] ??= []).push({ ...e, at: b.time }); b.events.length = 0; if (each?.(seen) === false) break; } return seen; };

{ // ladders alone
  const b = storm({}), R = b.rampart; let heads = 0, kept = 0, close = 0, pairs = 0, tick = 0;
  run(b, 75, () => { if (++tick % 15) return; for (const l of R.lanes) if (l.up && l.k >= 1) { heads++; if (l.keep?.some((a) => a && !a.dead && Math.hypot(a.x - l.x, b.depth(a.z) - R.d0) < 3)) kept++; const on = b.agents.filter((a) => !a.dead && a.ladder != null && R.lanes[a.ladder] === l).map((a) => a.pd).sort((p, q) => p - q); for (let i = 1; i < on.length; i++) { pairs++; if (on[i] - on[i - 1] < 0.3) close++; } } });
  check('ladders went up', heads > 20, heads); check('their heads are barred', kept > heads * 0.85, `${kept} of ${heads}`); check('men climb one behind another', pairs > 50 && close < pairs * 0.05, `${close} of ${pairs} too close`);
}
{ // told to come away, the men at the ladders come
  const b = storm({ attack: false }), R = b.rampart; run(b, 60); const w = b.agents.find((a) => a.team === TEAM.ROME && a.ward != null && !a.dead); check('the player\'s men bar them too', !!w);
  if (w) { const u = w.unit; u.order = 'follow'; u.auto = false; run(b, 2); check('and leave the wall when they are called away', !u.agents.some((a) => !a.dead && a.ward != null)); }
}
{ // the ram at the gate, and the street behind it: three storms, since any one of them may be over before the wall is lost
  let reserve = 0, gates = 0, there = 0, lanes = 0, ended = 0; const over = { t: 0, l: 0 }, fell = [], stood = [], how = [], SEEDS = [1, 3, 4];
  for (const seed of SEEDS) {
    const b = storm({ works: { ram: 1, tower: 1 }, seed }), R = b.rampart, back = b.units.filter((u) => u.team === TEAM.GAUL && b.depth(u.anchor.z) > R.inside), was = new Map(); let broke = null; reserve += back.length > 0 ? 1 : 0;
    const seen = run(b, 260, (s) => { if (s.gate && broke === null) { broke = b.time; gates++; there += back.reduce((n, u) => n + u.agents.filter((a) => !a.dead && Math.abs(a.x) < 14 && b.depth(a.z) > 0).length, 0); }
      for (const a of b.agents) if (a.team === TEAM.ROME && !a.dead) { if (a.ladder != null) was.set(a, R.lanes[a.ladder].tower ? 't' : 'l'); else if (was.has(a)) { if (a.in) over[was.get(a)]++; was.delete(a); } } });
    lanes += R.lanes.filter((l) => !l.tower).length; fell.push(...(seen.fallback || [])); stood.push(...(seen.laststand || [])); if (b.result) ended++; how.push(`${b.result} at ${b.time.toFixed(0)} s`);
  }
  const n = SEEDS.length; check('there is a reserve in the street', reserve === n, `${reserve} of ${n}`); check('it is behind the gate when that goes down', gates === n && there >= 6 * n, `${(there / n).toFixed(1)} men, in ${gates} storms of ${n}`);
  check('the tower is worth more than a ladder', over.t / n > (over.l / lanes) * 1.5, `${(over.t / n).toFixed(0)} over the bridge, ${(over.l / lanes).toFixed(1)} by each ladder`);
  check('driven off the wall, they draw up in the street', stood.length >= 2, `${fell.length} fell back, ${stood.length} stood`);
  check('nobody does it twice', new Set(stood.map((e) => e.unit)).size === stood.length); check('they had time to get there', stood.every((e) => { const f = fell.find((x) => x.unit === e.unit); return f && e.at - f.at > 3 && e.at - f.at < 16; }));
  check('and the battles ended', ended === n, how.join(', '));
}
{ // not on Easy; and not without their chief
  const easy = storm({ works: { ram: 1, tower: 1 }, level: 0 }), s = run(easy, 260); check('on Easy they do not come back', !s.laststand && !!easy.result, easy.result);
  const b = storm({ works: { ram: 1, tower: 1 } }); b.crown?.('Dumnorix'); const u = b.units.find((x) => x.team === TEAM.GAUL && x.garrison && !x.bow); if (b.chief) { b.chief.dead = true; check('nor with their chief down', b.walls.fallBack(u) === false); b.chief.dead = false; check('though they would for him', b.walls.fallBack(u) === true); }
}
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
