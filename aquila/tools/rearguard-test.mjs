// What happens when the player loses: his men are ridden down unless he stands in the road (src/battle/pursuit.js), and heavy ground
// slows everybody. Usage: npm run rearguard
import { battleFromArmies, battleOutcome } from '../src/battle/scenario.js';
import { WEATHER } from '../src/world/weather.js';
const FULL = { legionary: 40, archer: 24, cavalry: 16, tribesman: 46, noble: 36 };
const army = (list, k = 1) => ({ name: 'x', colour: '#888', units: list.map((type, i) => ({ type, men: Math.round(FULL[type] * k), xp: 0, name: type + i, fury: type === 'tribesman' })) });
let bad = 0; const check = (ok, what, say = '') => { console.log(`${ok ? 'ok ' : 'BAD'} ${what}${say !== '' ? `: ${say}` : ''}`); if (!ok) bad++; };
const DT = 1 / 30, mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1), SEEDS = [1, 2, 3, 4, 5, 6];
const step = (b) => { b.step(DT); const e = b.events.slice(); b.events.length = 0; return e; };
/** A battle he loses, standing well behind his line and out of harm. */
function lost(seed) {
  const b = battleFromArmies({ seed, mine: army(['legionary', 'legionary', 'archer', 'cavalry'], 0.8), theirs: army(['tribesman', 'tribesman', 'tribesman', 'noble', 'noble', 'cavalry', 'cavalry']), enemyAttacks: true });
  b.setTown(null); b.setLevel(1); b.order('charge'); const p = b.player; let said = null; const hp = p.hp;
  for (let t = 0; !b.result && t < 400; t += DT) { p.hp = hp; for (const e of step(b)) if (e.type === 'pursuit') said = e; } p.hp = hp; return { b, said };
}
/** One man against the pursuit: he gets down, goes at the nearest of them and cuts. */
function stand(b) {
  const p = b.player, I = b.input; I.mount = p.mounted && b.time % 1 < 0.1; if (p.mounted) { I.fwd = -1; I.attack = false; return; } const f = b.agents.filter((a) => a.team === 1 && !a.dead && !a.routing && a.unit.hunting).sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z))[0]; if (!f) return;
  const yaw = Math.atan2(f.x - p.x, f.z - p.z), d = Math.hypot(f.x - p.x, f.z - p.z); I.aim = yaw; I.mx = d > 1.6 ? Math.sin(yaw) : 0; I.mz = d > 1.6 ? Math.cos(yaw) : 0; I.sprint = d > 4; const w = b.time % 1.8, cut = d < 2.3 && w < 0.9; I.attackDir = b.time % 3.6 < 1.8 ? 'slash' : 'thrust'; I.attack = cut && w < 0.35; I.block = d < 3.5 && !cut; I.blockDir = 'down';
}
const go = (b, who) => { let t = 0; for (; b.pursuit.on && !b.pursuit.over && t < 90; t += DT) { if (who) stand(b); step(b); } return t; };
const home = (b) => battleOutcome(b).mine.reduce((n, u) => n + u.men, 0);
const watch = SEEDS.map((s) => { const { b, said } = lost(s), on = b.pursuit.on, n = b.pursuit.runners.length, t = go(b, false); return { b, said, on, n, t, home: home(b) }; });
const fight = SEEDS.map((s) => { const { b } = lost(s); b.player.hp = b.player.maxHp = 1e6; const t = go(b, true); return { b, t, home: home(b) }; });
const leave = SEEDS.map((s) => { const { b } = lost(s); b.pursuit.end(true); return { b, home: home(b) }; });
check(watch.every((r) => r.b.result === 'defeat'), 'he loses'); check(watch.filter((r) => r.on).length >= 5 && watch.every((r) => !r.on || r.said?.lost), 'and they come after his men', `${mean(watch.map((r) => r.n)).toFixed(0)} running`);
check(watch.every((r) => r.t < 46), 'it ends by itself', `${mean(watch.map((r) => r.t)).toFixed(0)} s`);
check(((k) => k > 0.12 && k < 0.6)(mean(watch.map((r) => r.b.pursuit.taken[0])) / mean(watch.map((r) => r.n))), 'some are caught, and not all', `${mean(watch.map((r) => r.b.pursuit.taken[0])).toFixed(1)}`);
check(mean(fight.map((r) => r.home)) > mean(watch.map((r) => r.home)), 'standing in the road brings more of them home', `of ${mean(watch.map((r) => r.n)).toFixed(0)}, ${mean(fight.map((r) => r.home)).toFixed(1)} against ${mean(watch.map((r) => r.home)).toFixed(1)}`);
check(mean(leave.map((r) => r.home)) < mean(fight.map((r) => r.home)) * 0.97, 'and leaving them to it is no way to save them', `${mean(leave.map((r) => r.home)).toFixed(1)}`);
{ const { b } = lost(2), p = b.player, on = () => b.agents.filter((a) => a.team === 1 && !a.dead && a.unit.hunting && !(a.minds > b.time)).length, n = on(), foe = b.agents.find((a) => a.team === 1 && !a.dead && a.unit.hunting && !(a.minds > b.time)); b.kill(foe, p, 'front'); step(b); step(b); check(b.pursuit.stopped === 1 && on() <= n - 3, 'each one he cuts down sends others home', `${n}, then ${on()}`); }
{ const { b } = lost(1); b.player.hp = 1; b.kill ? b.kill(b.player, null) : (b.player.dead = true); for (let i = 0; i < 30; i++) step(b); check(!b.pursuit.on || b.pursuit.over, 'it is over when he falls'); }
{ // heavy ground
const far = (type, w, snow) => { const b = battleFromArmies({ seed: 3, mine: army([type]), theirs: army(['tribesman']) }); b.setTown(null); b.setWeather(WEATHER[w], snow); b.order('charge'); let most = 0; for (let i = 0; i < 200; i++) { step(b); const l = b.agents.filter((a) => a.team === 0 && !a.isPlayer && !a.dead); most = Math.max(most, mean(l.map((a) => a.speed))); } return most; };
  for (const type of ['legionary', 'cavalry']) { const a = far(type, 'fair', 0), r = far(type, 'rain', 0), s = far(type, 'snow', 1); check(a > r && r > s && s > a * 0.6, `${type}: slower in the wet, slower still in snow`, `${a.toFixed(1)}, ${r.toFixed(1)}, ${s.toFixed(1)} m/s`); } }
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
