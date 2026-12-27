// A marching camp: who gets one, what it is worth, and that men can fight over it.
// usage: node tools/camp-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart, ditchAt, gapAt, DITCH } from '../src/battle/rampart.js';
import { TEAM } from '../src/battle/sim.js';
import * as R from '../src/campaign/rules.js';

let bad = 0; const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}${more ? ` (${more})` : ''}`); };

// --- the campaign ---
const s = R.newCampaign(5), foe = { units: [] }, body = (id, f, at) => ({ id, f, at, from: at, units: s.towns.find((t) => t.owner === f).units.slice(0, 1) });
const a = body(900, 0, 3), b = body(901, 1, 4);
const open = R.prepareField(s, a, b), dug = R.prepareField(s, a, { ...b, dug: true });
ok('an army on the march has no camp', !R.inCamp(open) && R.wallFactor(open) === 1);
ok('one that has stood a season has', R.inCamp(dug) && R.wallFactor(dug) === R.CAMP_BONUS);
ok('besiegers have', R.inCamp({ kind: 'sally' }) && R.inCamp({ kind: 'relief' }) && !R.inCamp({ kind: 'storm', dug: true }));

// --- the ground ---
const at = (x, d) => ditchAt(x, d, 3.6, 108, 36), mid = (DITCH.a + DITCH.b) / 2;
ok('there is a ditch before the palisade', at(20, mid) > 1 && at(-60, mid) > 1);
ok('but not in the gateway, nor where it was never finished', at(0, mid) === 0 && at(36, mid) === 0);
ok('nor in front of it or under the stakes', at(20, DITCH.a - 0.1) === 0 && at(20, 0) === 0);

// --- the fight ---
const army = (list, bearer) => ({ name: 'x', colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: type + i, fury: !!fury, look: { bearer } })) });
const rome = () => army([['legionary', 40], ['legionary', 40], ['auxiliary', 40], ['archer', 24], ['cavalry', 16]], 'aquilifer'), gaul = () => army([['tribesman', 46, 1], ['tribesman', 46, 1], ['noble', 36, 1], ['archer', 24], ['horsearcher', 16]], 'standard_gaul');
for (const attack of [true, false]) for (const seed of [1, 2]) {
  const side = attack ? 1 : -1, front = attack ? 60 : -30, rampart = makeRampart({ walls: 1, gate: 3.6, half: 108, seed, camp: true }), short = rampart.gaps[1].x;
  const town = { side, front, gate: 3.6, walled: true, rampart };
  const f = battleFromArmies({ seed, heightAt: (x, z) => -ditchAt(x, (z - front) * side, 3.6, 108, short), mine: rome(), theirs: gaul(), enemyAttacks: !attack, town });
  f.order(attack ? 'charge' : 'hold'); f.player.hp = 1;
  let t = 0, inside = 0, wet = 0, lost = 0; const home = f.home;
  while (!f.result && t < 600) {
    f.step(1 / 30); t += 1 / 30; f.events.length = 0;
    if (Math.round(t * 30) % 30 === 0) for (const m of f.agents) if (!m.dead) { if (Number.isNaN(m.x + m.y + m.z)) lost++; if (m.team !== home) { const d = f.depth(m.z); if (d > 6) inside++; if (d < 0 && ditchAt(m.x, d, 3.6, 108, short) > 0.9) wet++; } }
  }
  const dead = (T) => f.agents.filter((m) => m.team === T && m.dead).length;
  ok(`${attack ? 'attacking' : 'holding'} a camp comes to an end`, !!f.result && !lost, `${f.result} after ${t.toFixed(0)} s, ${dead(TEAM.ROME)} of ours dead and ${dead(TEAM.GAUL)} of theirs`);
  ok('  the attackers get inside, some by way of the ditch', inside > 0 && wet > 0);
  ok('  and nobody is on horseback', f.units.every((u) => !u.mounted));
}
console.log(bad ? `${bad} failed` : 'all well'); process.exit(bad ? 1 : 0);
