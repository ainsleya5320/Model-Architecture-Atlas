// Checks what a speech before battle does (src/battle/speech.js). Usage: npm run speech
import { battleFromArmies } from '../src/battle/scenario.js';
import { SPEECHES, PROMISE, STALE } from '../src/battle/speech.js';
import { mend } from '../src/campaign/hero.js';
let bad = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const army = (l) => ({ name: 'x', colour: '#888', units: l.map(([type, men, xp = 0, ref = {}], i) => ({ type, men, xp, ref, name: type + i })) });
const make = (a, d, o = {}) => { const b = battleFromArmies({ seed: 4, mine: army(a), theirs: army(d), ...o }); b.setTown(null); b.setLevel(1); return b; };
const TWO = [['legionary', 40], ['legionary', 40, 3]], HVY = [['heavy', 40], ['heavy', 40]], heart = (b, i) => b.units.filter((u) => u.team === 0 && !u.mates)[i].heart || 0;
{ const b = make(TWO, HVY); ok(b.units.every((u) => !u.heart), 'nothing said, nothing changed'); }
{ const b = make(TWO, HVY); b.speech.give('pride'); ok(heart(b, 0) < 0 && heart(b, 1) >= 6, `an appeal to pride: recruits ${heart(b, 0)}, veterans ${heart(b, 1)}`); ok(b.speech.give('front') === null, 'one speech to a battle'); }
{ const b = make([['legionary', 40], ['auxiliary', 40, 0, { merc: 'Balearic men' }]], HVY); b.speech.give('spoils'); ok(heart(b, 1) > heart(b, 0), 'plunder moves hired men most'); }
{ const b = make(TWO, HVY), c = make(TWO, HVY); b.speech.give('odds'); c.speech.give('odds', true); ok(Math.abs(heart(c, 0) - heart(b, 0) - STALE) < 1e-6, 'the same words twice running are worth less'); }
{ const b = make(TWO, [['heavy', 60], ['heavy', 60]]); ok(b.speech.offers().includes('odds'), 'outnumbered, he can own up to it'); ok(!make(TWO, HVY).speech.offers().includes('odds'), 'and is not offered it when he is not'); ok(make(TWO, HVY).speech.offers().length >= 3 && b.speech.offers().length <= 4, 'three or four to choose from'); }
{ const go = (kills) => { const b = make(TWO, HVY); b.speech.give('front'); const at = heart(b, 0); b.melee = true; b.meleeStart = b.time; b.player.kills += kills; b.player.hp = 1e9; b.player.x = 70; b.player.z = -60; const n = b.time; let ev = []; while (b.time < n + PROMISE.by + 1 && !b.result && !ev.length) { b.step(1 / 30); ev = b.events.filter((e) => e.type === 'vow'); b.events.length = 0; } return [ev[0]?.kept, heart(b, 0) - at]; };
  const [k, up] = go(2), [n, down] = go(0); ok(k === true && up === PROMISE.kept, `the promise kept: +${up}`); ok(n === false && down === PROMISE.broken, `and broken: ${down}`); }
{ const b = make(TWO, HVY, { enemyAttacks: true }); b.crown?.({ name: 'Brennus' }, b.units.find((u) => u.team === 1)); b.speech.give('peace'); ok(b.units.filter((u) => u.team === 1).every((u) => u.heart > 0), 'their commander answers'); }
ok(Object.values(SPEECHES).every((S) => S.says.length === 3 && S.says.every((l) => l.length < 90)), 'every speech is three lines a man could shout');
ok(mend({ said: 'front' }).said === 'front' && mend({}).said === undefined, 'a saved hero remembers what he said');
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
