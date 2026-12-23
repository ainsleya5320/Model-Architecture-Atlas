// Headless checks of single combat between the lines (src/battle/challenge.js). usage: node tools/challenge-test.mjs
import { Battle, TEAM } from '../src/battle/sim.js';
import { battleFromArmies } from '../src/battle/scenario.js';
const DT = 1 / 60; let bad = 0; const ok = (c, what) => { console.log(`  ${c ? 'ok ' : 'BAD'} ${what}`); if (!c) bad++; };
const army = (name, list, leader) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i}`, fury, look: {}, leader: i ? null : leader })) });
export function field(seed, foe = 'tribes', opts = {}) {
  const theirs = { tribes: [['noble', 16, true], ['tribesman', 16, true]], horse: [['cavalry', 12], ['tribesman', 16, true]], line: [['heavy', 16], ['heavy', 16]] }[foe];
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [['legionary', 16], ['archer', 12]]), theirs: army('Foe', theirs, 'Brennus'), ...opts }); b.setLevel(1); return b;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), BLOCK = { thrust: 'down', slash: 'left', overhead: 'up', backhand: 'right' };
/** Plays the player: goes to his man, guards when he is struck at (so often, 0 to 1), and strikes when he can. */
export function fighter(b, skill) {
  let wait = 0, mind = 0, sees = false;
  return () => {
    const p = b.player, C = b.chief, I = b.input, dx = C.x - p.x, dz = C.z - p.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz); wait -= DT;
    I.aim = yaw; I.sprint = d > 8; I.attack = I.block = false;
    if (p.mounted) { const off = wrap(yaw - p.yaw); I.turn = Math.max(-1, Math.min(1, -off * 2)); const pace = d > 14 ? 9 : d > 2.4 ? 4 : 0; I.fwd = p.rein < pace - 0.4 ? 1 : p.rein > pace + 0.4 ? -1 : 0; }
    else { I.mx = d > 1.5 ? Math.sin(yaw) : 0; I.mz = d > 1.5 ? Math.cos(yaw) : 0; }
    const coming = C.state === 'attack' && !C.struck && C.victim === p; if (coming && !mind) sees = b.rand() < skill; mind = coming;
    if (coming && sees) { I.block = true; I.blockDir = 'down'; } else if (d < 2.4 && wait <= 0) { I.strike = 0.3; I.attackDir = ['slash', 'thrust', 'overhead', 'backhand'][Math.floor(b.rand() * 4)]; wait = 1.1 + (1 - skill) * 1.2; }
  };
}
function play(seed, foe, { afoot = false, skill = 0.7, call = true, secs = 230, each } = {}) {
  const b = field(seed, foe), log = [], act = fighter(b, skill); if (afoot) { b.input.mount = true; }
  for (let i = 0; i < secs / DT; i++) {
    if (call && b.time > 2.5 && !b.duel.phase && !b.duel.done) b.duel.call(); if (b.duel.on) act(); each?.(b);
    b.step(DT); for (const e of b.events) log.push({ ...e, at: b.time }); b.events.length = 0; if (b.duel.done && b.time > 3) break;
  }
  return { b, log, what: (k) => log.find((e) => e.type === 'duel' && e.what === k) };
}
const only = process.argv[2], kinds = process.argv[3] ? [process.argv[3]] : ['tribes', 'line', 'horse'];
if (!only || only === 'fight') for (const foe of kinds) for (const afoot of [false, true]) for (const skill of [0.85, 0.3]) {
  const c = {}; let T = 0, n = 0, hp = 0, clash = 0; for (let s = 1; s <= 20; s++) { const r = play(s, foe, { afoot, skill }), o = r.b.duel.outcome; c[o] = (c[o] || 0) + 1; if (r.what('begin') && r.b.duel.done) { T += r.b.time - r.what('begin').at; n++; hp += Math.max(0, r.b.player.hp / r.b.player.maxHp); } if (r.b.melee || r.log.some((e) => e.type === 'clash' || (e.type === 'volley' && r.what('accepted') && e.at > r.what('accepted').at + 0.1))) clash++; if (!r.b.duel.done) c.never = (c.never || 0) + 1; }
  console.log(`  ${foe.padEnd(7)} ${afoot ? 'on foot ' : 'mounted '} ${skill > 0.5 ? 'able  ' : 'clumsy'} ${JSON.stringify(c)}  ${n ? (T / n).toFixed(0) : '-'} s, left with ${(100 * hp / (n || 1)).toFixed(0)}% of his health`); ok(!c.never && !clash, 'it always ends, and nobody else joins in');
}
if (!only || only === 'rules') {
  { let r, s = 0; do r = play(++s, 'tribes', { skill: 0.9 }); while (r.b.duel.outcome !== 'won' && s < 40); const b = r.b, G = b.units.filter((u) => u.team === TEAM.GAUL); ok(b.chief.dead && b.chief.slayer === b.player && G.every((u) => u.heart < 0) && b.units[0].heart > 0, 'killed: his side loses heart and ours gains it'); b.duel; const n = b.units[0].order; b.order('charge'); ok(b.units[0].order !== n, 'and our men take orders again'); for (let i = 0; i < 60 * 90 && !b.melee; i++) { b.step(DT); b.events.length = 0; } ok(b.melee, 'and the battle goes on'); }
  { const b = field(2); b.rand = () => 0.99; b.time = 3; b.duel.call(); ok(b.duel.outcome === 'refused' && !b.duel.phase && !b.duel.open(), 'he may refuse, and is not asked twice'); }
  { const b = field(3); b.rand = () => 0.05; b.heralds = true; for (let i = 0; i < 60 * 6; i++) b.step(DT); ok(b.duel.phase === 'called', 'he may call the player out'); const at = b.chief.z; for (let i = 0; i < 60 * 34; i++) b.step(DT); ok(b.duel.outcome === 'ignored' && b.units[0].heart < 0, `unanswered, our men think the less of us (he had come ${Math.abs(at - b.chief.z).toFixed(0)} m)`); }
  { const b = field(4); b.rand = () => 0.05; b.time = 3; b.duel.call(); b.order('charge'); ok(b.units[0].order === 'hold' && b.events.some((e) => e.what === 'barred'), 'no orders are heard meanwhile'); b.duel.call(); ok(b.duel.outcome === 'fled', 'and calling again breaks it off'); }
  { const b = field(5); for (let i = 0; i < 60 * 40; i++) b.step(DT); ok(!b.duel.phase && !b.duel.done && b.units.every((u) => !u.heart), 'where nobody calls, nothing of the sort happens'); }
}
console.log(bad ? `${bad} BAD` : 'single combat holds'); process.exit(bad ? 1 : 0);
