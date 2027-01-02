// Standards: they fall with their bearers, go up again, are carried off, won back, and count for something afterwards.
import { battleFromArmies, battleOutcome } from '../src/battle/scenario.js';
import { STANDARD } from '../src/battle/standards.js';
import * as R from '../src/campaign/rules.js';
import * as H from '../src/campaign/hero.js';

let bad = 0; const check = (what, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more !== '' ? ` (${more})` : ''}`); if (!ok) bad++; };
const army = (name, types, bearer, refs = []) => ({ name, colour: '#888', units: types.map((type, i) => ({ type, men: type === 'cavalry' ? 16 : type === 'archer' ? 24 : 40, xp: 0, name: `${type} ${i + 1}`, look: { bearer }, ref: refs[i] })) });
const field = (seed = 3, ours = ['legionary', 'auxiliary'], theirs = ['tribesman', 'tribesman'], refs) => { const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', ours, 'aquilifer', refs), theirs: army('Gauls', theirs, 'standard_gaul'), enemyAttacks: false, moraleBonus: [0, 0] }); b.player.hp = b.player.maxHp = 1e9; return b; };
const run = (b, secs, each) => { const seen = []; for (let t = 0; t < secs; t += 1 / 30) { b.step(1 / 30); for (const e of b.events) if (['standard', 'raised', 'taken', 'wonback', 'dropped', 'handed'].includes(e.type)) seen.push(e); b.events.length = 0; if (each?.()) break; } return seen; };
const mine = (b) => b.units.find((u) => u.team === 0 && u.bearer && !u.mounted && !u.mates), foe = (b) => b.units.find((u) => u.team === 1 && u.bearer);
const park = (b, far = 90) => { for (const u of b.units) if (u.team === 1) { u.order = 'hold'; u.anchor.z += far - 54; for (const a of u.agents) a.z += far - 54; } b.general = null; };

{ // the next man has it up
  const b = field(); park(b); const u = mine(b), was = u.bearer, heart = () => b.standards.heart(u); b.kill(was, foe(b).agents[0]);
  const S = b.standards.list[0]; check('it stands where its bearer fell', S && S.state === 'down' && Math.hypot(S.x - was.x, S.z - was.z) < 0.8 && heart() === -STANDARD.down);
  const seen = run(b, 6, () => S.state === 'up'); check('the next man has it up', S.state === 'up' && u.bearer !== was && u.bearer.bearer && u.bearer.colours === S && seen.some((e) => e.type === 'raised'), `${S.t.toFixed(1)} s`);
  check('and the company is the better for it', u.rally >= STANDARD.raised - 1 && heart() === 0);
  const second = u.bearer; b.kill(second, foe(b).agents[0]); check('and if he falls too, it is down again', S.state === 'down' && S.falls === 2 && !second.colours); }

{ // the enemy gets it, and is caught
  const b = field(); park(b); const u = mine(b), v = foe(b); b.kill(u.bearer, v.agents[0]); const S = b.standards.list[0]; for (const a of u.agents) if (!a.dead) a.x += 60; u.anchor.x += 60;
  const thief = v.agents.find((a) => !a.bearer); thief.x = S.x + 2; thief.z = S.z + 2; v.order = 'charge'; v.prey = null; const shock = u.shock;
  const seen = run(b, 8, () => S.state === 'taken'); check('an enemy who gets to it first has it', S.state === 'taken' && S.by.team === 1 && seen.some((e) => e.type === 'taken'));
  check('which hits that company hardest and everybody a little', u.shock > shock && b.standards.heart(u) < b.standards.heart(b.units.find((w) => w.team === 0 && w !== u && !w.mates)) && b.standards.heart(v) > 0);
  const t = S.by, was = [t.x, t.z]; v.order = 'hold'; run(b, 2.5); check('and makes off with it, towards his own side', t.dead || Math.hypot(t.x - was[0], t.z - was[1]) > 3 && t.z > was[1], `${Math.hypot(t.x - was[0], t.z - was[1]).toFixed(1)} m`);
  if (!t.dead) b.kill(t, b.player); check('cut him down and it is there for the taking', S.state === 'down' && S.lost);
  for (const a of u.agents) if (!a.dead) a.x -= 60; u.anchor.x = S.x; u.anchor.z = S.z; const a = u.agents.find((o) => !o.dead); a.x = S.x + 1; a.z = S.z; for (const o of v.agents) o.x += 50; v.anchor.x += 50;
  const more = run(b, 8, () => S.state === 'up'); check('and is won back', S.state === 'up' && more.some((e) => e.type === 'wonback') && b.standards.heart(u) === 0); }

{ // the player
  const b = field(); park(b); const v = foe(b), p = b.player; b.kill(v.bearer, p); const S = b.standards.list[0]; for (const a of v.agents) if (!a.dead) a.x += 60; v.anchor.x += 60;
  p.mounted = false; p.r = 0.36; p.x = S.x + 1.2; p.z = S.z; check('he may take theirs', b.standards.by(p) === S); b.input.mount = true; const seen = run(b, 2, () => p.colours);
  check('with one pull', p.colours === S && S.mine && seen.some((e) => e.type === 'taken' && e.a === p), `${S.state}`);
  const o = b.standards.tally(true); check('and take it home', o.mine.length === 1 && o.mine[0].hand && o.lost.length === 0);
  const held = b.standards.by(p); check('one at a time', held === null);
  p.dead = false; b.kill(p, v.agents.find((a) => !a.dead)); check('but not if he falls', S.state === 'down' && b.standards.tally(false).mine.length === 0); }
{ // his own men's, given back; and from the saddle
  const b = field(); park(b); const u = mine(b), p = b.player; for (const a of u.agents) if (a !== u.bearer) a.x += 40; u.anchor.x += 40; b.kill(u.bearer, foe(b).agents[0]); const S = b.standards.list[0]; p.x = S.x; p.z = S.z + 2; p.speed = 0; b.input.mount = true;
  run(b, 1.5, () => p.colours); check('he takes up his own from the saddle, and stays in it', p.colours === S && p.mounted);
  const a = u.agents.find((o) => !o.dead && o !== u.bearer); p.x = a.x + 1.5; p.z = a.z; const seen = run(b, 3, () => !p.colours); check('and gives it to the first of them he comes to', !p.colours && S.state === 'up' && u.bearer.team === 0 && !u.bearer.isPlayer && seen.some((e) => e.type === 'handed')); }

{ // whole battles: nobody is left with a standard he has not got, and every one is somewhere
  let falls = 0, moved = 0, wrong = ''; for (const seed of [5, 6, 7]) { const b = field(seed, ['legionary', 'legionary', 'auxiliary', 'archer', 'cavalry'], ['tribesman', 'tribesman', 'tribesman', 'tribesman', 'archer', 'cavalry']); b.setLevel(2); b.order('charge'); b.player.hp = 1;
    while (!b.result && b.time < 150) { const seen = run(b, 0.5); falls += seen.filter((e) => e.type === 'standard').length; moved += seen.filter((e) => e.type !== 'standard').length;
      for (const S of b.standards.list) { if (S.by && (S.by.dead || S.by.colours !== S)) wrong = `${S.state} by a man who has not got it`; if (S.state === 'down' && S.by) wrong = 'down, and held'; if (!Number.isFinite(S.x + S.z + S.y)) wrong = 'nowhere'; } for (const a of b.agents) if (a.colours && a.colours.by !== a) wrong = 'two hands on one'; }
    const o = battleOutcome(b); if (!o.poles || o.poles.mine.length + o.poles.lost.length > b.standards.list.length) wrong = 'more at the end than there were'; }
  check('whole battles keep their standards straight', !wrong && falls > 2 && moved > 2, wrong || `${falls} fell, ${moved} times they changed hands or went up`); }

{ // afterwards
  const L = (b) => H.lessonsOf({ won: true, kills: 0, edge: 1, ...b }).total; check('it teaches him something', L({ poles: { mine: [{ hand: true }], lost: [] } }) > L({ poles: { mine: [{ hand: false }], lost: [] } }) && L({ poles: { mine: [{ hand: false }], lost: [] } }) > L({})); }
{ const s = R.newCampaign(5), cap = s.towns.findIndex((t) => t.owner === 1 && t.units.length > 3), mk = (f, kind) => ({ id: s.nextId++, f, at: cap, from: cap, units: Array.from({ length: 4 }, () => R.makeUnit(s, kind)) }), A = mk(0, 'legion'), E = mk(1, s.towns[cap].units[0].kind); s.armies.push(A, E);
  const meet = (won, poles) => { const a = A.units, d = E.units; R.applyBattle(s, { kind: 'field', from: cap, to: cap, attacker: 0, defender: 1, att: a, def: d, attArmy: A.id, defArmy: E.id, walls: 0 }, { attackerWon: won, att: a.map((x) => x.men), def: d.map((x) => x.men), poles }); if (!s.armies.includes(A)) s.armies.push(A); if (!s.armies.includes(E)) s.armies.push(E); A.at = E.at = cap; };
  const u = A.units[0], other = A.units[1]; u.xp = other.xp = 1; meet(false, { mine: [{ name: 'x', hand: true }], lost: [{ id: u.id, name: 'y' }] });
  check('a company that has lost its standard is ashamed of it', !!u.bare && !other.bare && u.xp < other.xp, u.bare); check('the log says so', s.log.some((l) => /lost its standard/.test(l.text ?? l.t ?? JSON.stringify(l))) && s.log.some((l) => /by your own hand/.test(JSON.stringify(l))));
  if (!A.units.includes(u)) A.units.push(u); meet(true, { mine: [], lost: [] });
  check('until it has won again', !u.bare); }
console.log(bad ? `${bad} wrong` : 'all well'); process.exit(bad ? 1 : 0);
