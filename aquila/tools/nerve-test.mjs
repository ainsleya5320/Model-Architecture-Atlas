// How the difficulty shows on the field: how much the enemy stands, and the one time a broken company of his comes back.
//   node tools/nerve-test.mjs
import { standardBattle, LEVELS, TEAM } from '../src/battle/sim.js';

let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const make = (level) => { const b = standardBattle({ seed: 5 }); b.setTown(null); b.setLevel(level); b.order('hold'); for (const u of b.units) if (u.team === TEAM.GAUL) { u.awake = false; u.order = 'hold'; } b.step(1 / 30); return b; };
const foot = (b) => b.units.find((u) => u.team === TEAM.GAUL && u.group === 'foot');
/** Break a company of theirs far from anybody, having lost `share` of it, and see whether it is standing again within `secs`. */
const broken = (level, share, secs, also) => {
  const b = make(level), u = foot(b); b.general = null; let n = 0; for (const a of u.agents) if (n < u.start * share) { a.dead = true; a.state = 'dead'; n++; }
  const run = () => { u.routed = true; u.ranAt = b.time; for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; } }; run(); also?.(b, u);
  let back = null; for (let t = 0; t < secs && back === null; t += 1 / 30) { b.step(1 / 30); if (!u.routed) back = t; } return { b, u, back, run };
};

check(LEVELS.length === 3 && LEVELS[0][0] < LEVELS[1][0] && LEVELS[1][0] < LEVELS[2][0], 'the enemy stands longer at each level');
check(LEVELS[0][1] < LEVELS[1][1] && LEVELS[1][1] < LEVELS[2][1], 'and hits harder');
for (const [n, name] of [[1, 'Normal'], [2, 'Hard']]) {
  const r = broken(n, 0.3, 9); check(r.back !== null && r.back >= 3.5, `${name}: a broken company with men enough comes back (after ${r.back?.toFixed(1)} s)`);
  if (r.back === null) continue; check(r.u.agents.every((a) => a.dead || a.gone || !a.routing), `${name}: all of them, not half`);
  r.run(); let again = false; for (let t = 0; t < 9; t += 1 / 30) { r.b.step(1 / 30); if (!r.u.routed) again = true; } check(!again, `${name}: but only once`);
}
check(broken(0, 0.3, 9).back === null, 'Easy: a broken company is gone for good');
check(broken(1, 0.7, 9).back === null, 'one that has lost most of its men is gone for good');
check(broken(1, 0.3, 9, (b) => { for (const u of b.units) if (u.team === TEAM.GAUL) u.routed = true; }).back === null, 'nobody rallies to an army that has all run');
console.log(bad ? `${bad} FAILED` : 'All good.'); process.exit(bad ? 1 : 0);
