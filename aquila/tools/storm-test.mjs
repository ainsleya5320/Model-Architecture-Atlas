// Headless storm of a town wall, to check that men get up the ladders and that it ends.
// usage: node tools/storm-test.mjs [walls 1|2] [breach 0.2|0.4|0.6] [attack|defend] [seeds] [order]
import { TEAM, TUNE } from '../src/battle/sim.js';
for (const kv of (process.env.TUNE || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); TUNE[k] = +v; }
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';

const walls = +(process.argv[2] || 2), breach = +(process.argv[3] || 0.2), mode = process.argv[4] || 'attack', seeds = +(process.argv[5] || 3), order = process.argv[6] || 'charge';
const army = (name, list, look) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, fury: !!fury, look })) });
const kit = (process.env.WORKS ?? '').split(',').filter(Boolean), works = process.env.WORKS === undefined ? null : { ram: +kit.includes('ram'), tower: kit.filter((k) => k === 'tower').length, mine: +kit.includes('mine') }; // WORKS=ram,tower,tower,mine (or empty: ladders alone)
const ready = (process.env.READY ?? '').split(','), defences = { pitch: +ready.includes('pitch'), scorpion: +ready.includes('scorpion') }; // READY=pitch,scorpion: what the garrison has prepared
const first = +(process.env.SEED || 1);
const N = +(process.env.ATT || 4), M = +(process.env.DEF || 2), LEG = +(process.env.LEG || 80), TRI = +(process.env.TRI || 100);
const romans = (n) => army('Rome', [...Array(n).fill(['legionary', LEG]), ['archer', 24], ['cavalry', 16]], { bearer: 'aquilifer' });
const gauls = (n) => army('Gauls', [...Array(n).fill(['tribesman', TRI, true]), ['archer', 24], ['cavalry', 16]], { bearer: 'standard_gaul' });
for (let s = first; s < first + seeds; s++) {
  const side = mode === 'attack' ? 1 : -1, front = side > 0 ? 60 : -30;
  const town = { side, front, gate: 3.6, walled: true, rampart: makeRampart({ walls, gate: 3.6, half: 108, breach, works, defences, seed: s }) };
  const b = battleFromArmies({ seed: s, heightAt: () => 0, mine: mode === 'attack' ? romans(N) : romans(M), theirs: mode === 'attack' ? gauls(M) : gauls(N), enemyAttacks: mode !== 'attack', moraleBonus: mode === 'attack' ? [0, 8] : [8, 0], town });
  if (process.env.LEVEL) b.setLevel(+process.env.LEVEL); // LEVEL=0|1|2: as hard as the player asked for
  if (mode === 'attack') b.order(order);
  b.player.hp = b.player.maxHp = 1e9;
  let t = 0; const tell = { alight: 0, shoved: 0, pot: 0, hit: 0, bolt: 0 }, log = [], causes = [{}, {}];
  const t0 = Date.now();
  while (!b.result && t < 900) {
    b.step(1 / 30); t += 1 / 30;
    for (const e of b.events) {
      if (e.type in tell) tell[e.type]++; if (e.type === 'pot' && e.hit) tell.hit++;
      if (e.type === 'death') { const c = causes[e.b.team]; c[e.cause] = (c[e.cause] || 0) + 1; }
      if (['rout', 'rallied', 'clash', 'ladder', 'overwall', 'gate', 'engine', 'bridge', 'alight', 'shoved'].includes(e.type)) log.push(`${t.toFixed(0)}s ${e.type}${e.kind && !e.unit ? ' ' + e.kind : ''}${e.broken ? ' broken' : ''}${e.unit ? ' ' + e.unit.name : ''}`);
    }
    b.events.length = 0;
    if (process.env.PEEK && Math.abs(t - +process.env.PEEK) < 1 / 60) {
      console.log(b.units.map((u) => `${u.name}: ${u.alive} ${u.order}${u.routed ? ' routed' : ''} at ${u.cx.toFixed(0)},${u.cz.toFixed(0)} m${u.morale.toFixed(0)}`).join('\n'));
      const R = town.rampart; console.log('load', R.load.join(' '), 'inside', b.inside.n, 'lanes', R.lanes.map((l) => (l.up ? 'U' : '-')).join(''));
      console.log('ladders', b.ladders, R.lanes.map((l) => `${l.x}:${l.placed ? (l.up ? 'up' : l.grip ? 'carried' : 'down') : 'none'}@${l.fx.toFixed(0)},${b.depth(l.fz).toFixed(1)} b${l.b0 ? 1 : 0}${l.b1 ? 1 : 0} t${l.t.toFixed(1)}`).join('  '));
      if (process.env.QUEUE) { const l = R.lanes[0], foot = R.d0 - R.run; console.log(b.agents.filter((a) => a.via === 0 && !a.in && !a.dead && !a.routing).sort((x, y) => (x.q ?? 99) - (y.q ?? 99)).slice(0, 12).map((a) => `q${a.q} dx${(a.x - l.x).toFixed(2)} dd${(b.depth(a.z) - foot).toFixed(2)} v${a.speed.toFixed(1)} ${a.state}${a.ladder != null ? ' L' : ''}${a.bear != null ? ' B' : ''} ${a.unit.name.slice(0, 6)}`).join('\n')); console.log('lane0', JSON.stringify({ was: l.was, wasLow: l.wasLow, n: l.n })); }
      const climbers = b.agents.filter((a) => a.climb > 0 && !a.dead); console.log('climbing', climbers.length, climbers.slice(0, 5).map((a) => `${a.x.toFixed(1)},${b.depth(a.z).toFixed(2)},y${a.y.toFixed(1)}`).join(' '));
    }
    if (b.agents.some((a) => Number.isNaN(a.x) || Number.isNaN(a.y))) { console.log('NaN at', t); break; }
  }
  const dead = (team) => b.agents.filter((a) => a.team === team && a.dead).length, all = (team) => b.agents.filter((a) => a.team === team).length;
  const tally = (team) => b.units.filter((u) => u.team === team).map((u) => `${u.type.slice(0, 3)} ${u.start - u.agents.filter((a) => !a.dead).length}/${u.start}${u.routed ? 'r' : ''}`).join(' ');
  console.log(`seed ${s} walls ${walls} breach ${breach} ${mode}: ${b.result || 'unfinished'} at ${t.toFixed(0)}s  Rome dead ${dead(0)}/${all(0)}  Gaul dead ${dead(1)}/${all(1)}  burnt ${tell.alight} shoved ${tell.shoved} pots ${tell.hit}/${tell.pot} bolts ${tell.bolt} killing ${causes[0].bolt || causes[1].bolt || 0}  (${Date.now() - t0} ms)\n   Rome: ${tally(0)}  lost to ${JSON.stringify(causes[0])}\n   Gaul: ${tally(1)}  lost to ${JSON.stringify(causes[1])}`);
  if (process.env.LOG) console.log('   ' + log.join(' | '));
}
