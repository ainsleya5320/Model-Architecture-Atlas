// Barricades in the streets: that they are put where they close the way and not inside a house; that a garrison fallen back lines them and fills the
// openings; that they can be hacked to pieces, and that it is an open fight after enough of them have gone; that the people on the roofs throw at the
// besiegers alone; that roofs catch; and that the campaign and the quick battle know of them.
//   node tools/barricade-test.mjs
import { battleFromArmies } from '../src/battle/scenario.js';
import { makeRampart } from '../src/battle/rampart.js';
import { planTown } from '../src/battle/townplan.js';
import { houseMap, outOf } from '../src/battle/houses.js';
import { Ways } from '../src/battle/ways.js';
import { SORTIE } from '../src/battle/sortie.js';
import { folkOf, BAR } from '../src/battle/streets.js';
import { GUARDS as CHOICES, PLAIN, muster } from '../src/battle/muster.js';
import * as R from '../src/campaign/rules.js';

let bad = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more !== '' ? `  (${more})` : ''}`); if (!ok) bad++; };
const placed = (plan, front, side) => plan.lots.map((l) => ({ x: l.x, z: front + side * l.d, y: 0, yaw: l.yaw, hw: l.hw, hd: l.hd, r: l.r, h: l.h, bar: l.bar }));

// ---------- where they are put ----------
for (const culture of ['roman', 'civilised', 'barbarian']) {
  let inside = 0, behind = 0, shut = 0, few = 99, alike = 0, plain = 0;
  for (const side of [1, -1]) for (const seed of [1, 2, 5, 9]) {
    const front = side > 0 ? 60 : -30, o = { side, half: 108, depth: 74, culture, walls: 2, seed, inside: 14 }, plan = planTown({ ...o, barred: true }), all = placed(plan, front, side), bars = all.filter((h) => h.bar), houses = all.filter((h) => !h.bar && h.h > 1.3);
    few = Math.min(few, bars.length); plain += planTown(o).lots.filter((l) => l.bar).length;
    for (const h of bars) for (const u of [-0.9, 0, 0.9]) if (houses.some((k) => outOf(k, h.x + Math.cos(h.yaw) * h.hw * u, h.z - Math.sin(h.yaw) * h.hw * u, -0.1))) inside++;
    for (let i = 1; i < bars.length; i++) if (bars[i].bar === bars[i - 1].bar && bars[i].bar !== true && Math.hypot(bars[i].x - bars[i - 1].x, bars[i].z - bars[i - 1].z) < 4.5) alike++;
    const hz = front + side * plan.heart.d; if (bars.some((h) => side * (h.z - hz) > 9)) behind++;
    const map = houseMap(all), W = new Ways(map, -110, 110, Math.min(front, front + side * 74), Math.max(front, front + side * 74)), at = { x: 0, z: 0 }; let x = 0, z = front + side * 16, n = 0; const gx = plan.heart.x[0], gz = hz + side * 1;
    while (n++ < 60) { if (W.clear(x, z, gx, gz) || Math.hypot(gx - x, gz - z) < 2) break; if (W.next(x, z, gx, gz, true, at) === false) { n = 99; break; } x = at.x; z = at.z; } if (n >= 60) shut++;
  }
  check(`${culture}: lengths of it stand across the way to the middle`, few >= 5 && !inside && !alike, `at least ${few} a town, ${inside} inside a house, ${alike} twins side by side`);
  check(`${culture}: there is still a way in, and none of it stands behind those who are to hold it`, !shut && !behind, `${shut} shut, ${behind} behind`);
  check(`${culture}: none where nobody asked for any`, plain === 0);
}

// ---------- fought over ----------
SORTIE.chance = [0, 0, 0];
const army = (name, list, bearer) => ({ name, colour: '#888', units: list.map(([type, men, fury], i) => ({ type, men, xp: 0, name: `${type} ${i + 1}`, fury: !!fury, look: { bearer } })) });
function storm({ attack = false, seed = 2, a = attack ? 4 : 2, d = attack ? 2 : 4, bars = true, culture = attack ? 'civilised' : 'roman' } = {}) {
  const side = attack ? 1 : -1, front = attack ? 60 : -30, rampart = makeRampart({ walls: 2, gate: 3.6, half: 108, breach: 0.2, works: { ram: 1, tower: 1, mine: 0 }, defences: { pitch: 1, scorpion: 1, barricade: +bars }, seed });
  const plan = planTown({ side, half: 108, depth: 74, culture, walls: 2, seed, inside: rampart.inside, barred: bars }), z = (l) => front + side * l.d;
  const town = { side, front, gate: 3.6, walled: true, rampart, heart: plan.heart, houses: placed(plan, front, side), folk: folkOf(plan, front, side, () => 0), blazes: plan.blazes.map(({ lot: l, at }) => ({ x: l.x, y: 0, z: z(l), yaw: l.yaw, hw: l.hw || 3, hd: l.hd || 3, h: l.h, at })) };
  const b = battleFromArmies({ seed, heightAt: () => 0, mine: army('Rome', [...Array(a).fill(['legionary', 80]), ['archer', 24], ['cavalry', 16]], 'aquilifer'), theirs: army('Gauls', [...Array(d).fill(['tribesman', 100, true]), ['archer', 24], ['cavalry', 16]], 'standard_gaul'), enemyAttacks: !attack, moraleBonus: attack ? [0, 8] : [8, 0], town });
  b.setLevel(1); if (attack) b.order('charge'); b.player.hp = b.player.maxHp = 1e9; return b;
}
{
  const b = storm(), S = b.streets, seen = { hew: 0, bar: 0, tile: 0, catch: 0, barred: 0 }, hit = [0, 0], tiled = S.tiled.bind(S); S.tiled = (m, a) => { hit[a.team]++; return tiled(m, a); };
  let back = 0, lined = 0, plugged = 0, through = 0, open = 0, freed = null, last = 0, hewsAt = {};
  while (!b.result && b.time < 330) {
    b.step(1 / 30); for (const e of b.events) { if (e.type in seen) seen[e.type]++; if (e.type === 'hew') hewsAt[e.a.team] = (hewsAt[e.a.team] || 0) + 1; } b.events.length = 0;
    if (!back && b.inside.n > 9) { back = b.time; b.walls.retire(); }
    if (b.tick % 15) continue;
    for (const a of b.agents) if (!a.dead && !a.gone && a.in && a.state !== 'hit') for (const h of b.houses.by(a.x, a.z)) if (h.bar && !h.down && outOf(h, a.x, a.z, -0.15)) through++;
    if (back && b.time - last > 1) { last = b.time; if (S.held && S.broken < BAR.gone) { lined = Math.max(lined, S.posts.filter((p) => !p.gap && p.man).length); plugged = Math.max(plugged, S.posts.filter((p) => p.gap && !p.row && p.man).length / S.posts.filter((p) => p.gap && !p.row).length); } }
    if (S.broken >= BAR.gone && freed === null) { open = b.time; freed = S.posts.length + b.agents.filter((a) => a.berth).length + +S.held; }
  }
  check('those who fall back line it, and fill the openings', lined >= 10 && plugged > 0.9, `${lined} along it, ${(plugged * 100).toFixed(0)}% of the openings`);
  check('the besiegers hack at it, and nobody else does', seen.hew > 30 && !hewsAt[0], `${seen.hew} blows`);
  check('lengths of it go down', seen.bar >= BAR.gone && S.broken === seen.bar, `${seen.bar} of ${S.bars.length}`);
  check('with enough of it gone it is an open fight', open > back + 20 && freed === 0, `${(open - back).toFixed(0)} s after they fell back`);
  check('nobody walks through what still stands', through === 0, through);
  check('tiles come down on the besiegers and never on their own', seen.tile > 5 && hit[1] > 0 && !hit[0], `${seen.tile} thrown, ${hit[1]} struck`);
  check('a roof or two catches', seen.catch >= 1 && seen.catch <= 2, seen.catch); check('it is announced once', seen.barred === 1);
  check('and it is settled', !!b.result, `${b.result} after ${b.time.toFixed(0)} s`);
}
{
  const b = storm({ attack: true, seed: 1 }), S = b.streets, p = b.player, h = S.bars[2]; b.step(1 / 30);
  p.x = h.x + h.nx * (h.hd + 0.6); p.z = h.z + h.nz * (h.hd + 0.6); p.yaw = Math.atan2(-h.nx, -h.nz); b.input.aim = p.yaw; p.mounted = false; p.kind = 'overhead'; p.charge = 1;
  let n = 0; while (!h.down && n < 60) { n++; if (!S.blow(p)) break; } check('the player can cut his way through by himself', h.down && n > 3 && n < 20, `${n} blows`); check('and the gap is open to walk through', !b.houses.by(h.x, h.z).includes(h));
  const own = b.agents.find((a) => a.team === b.home && a.type === 'tribesman'), k = S.bars[3]; own.x = k.x + k.nx; own.z = k.z + k.nz; own.yaw = Math.atan2(-k.nx, -k.nz); own.kind = 'slash'; check('the garrison does not hack at its own', !S.blow(own) && k.hp === BAR.hp);
  const f = S.folk[0], m = (o) => ({ x: f.x, y: f.y + 1, z: f.z, vx: 30, vy: 0, vz: 0, ...o }); check('there are people on the roofs', S.folk.length >= 3, S.folk.length);
  f.low = 0; check('a stone does not knock them off', !S.pierced(m({ stone: true }), 1 / 30)); check('an arrow finds them', S.pierced(m({ mine: true }), 1 / 30) && f.dead); check('and a dead man stops no more', !S.pierced(m({ mine: true }), 1 / 30));
  for (const u of b.units) if (u.team === b.home) u.routed = true; for (let i = 0; i < 90; i++) { S.seekT -= 1; S.step(1 / 30); } check('they duck down when their own side is beaten', S.folk.every((g) => g.dead || g.low === 1));
}
{
  const b = storm({ bars: false }); for (let i = 0; i < 300; i++) b.step(1 / 30); check('without one there is nothing to hold, and nobody is told off to hold it', !b.streets?.bars.length && !b.agents.some((a) => a.berth));
}

// ---------- the campaign and the quick battle ----------
{
  const siege = { by: 1, turns: 0, works: {} }, made = []; for (let n = 1; n <= 3; n++) { siege.turns = n; delete siege.guards; const g = R.guardsOf(siege, 2); made.push(`${g.pitch}${g.scorpion}${g.barricade}`); }
  check('a garrison sees to its fire pots, then its bolts, then the streets', made.join(' ') === '100 110 111', made.join(' '));
  const old = { by: 1, turns: 4, guards: { pitch: 1, scorpion: 1, countermine: 0 } }; check('an older save has none, and goes on', R.guardsOf(old, 2).barricade === 0 && R.nextGuard(old, 2) === 'barricade');
  const g = { by: 1, turns: 3, works: { ram: 1, tower: 1, mine: 0 }, guards: { pitch: 1, scorpion: 1, barricade: 0, countermine: 0 } }, without = R.breachOf(g, 2); g.guards.barricade = 1; check('they make a storm a little harder', R.breachOf(g, 2) < without || without === 0, `${without.toFixed(2)} to ${R.breachOf(g, 2).toFixed(2)}`);
  const s = R.newCampaign(11), i = s.towns.findIndex((t) => t.owner === 0 && t.units.length), t = s.towns[i]; t.b.walls = 2; t.b.farms = 3; t.units.forEach((u) => { u.men = 60; }); const gaul = s.towns.findIndex((q) => q.owner > 0);
  s.armies.push({ id: 901, f: s.towns[gaul].owner, at: i, units: s.towns[gaul].units.splice(0, 2) }); t.siege = { by: s.towns[gaul].owner, turns: 0 }; for (let n = 0; n < 4 && t.siege; n++) R.beginTurn(s, 0); // (one of them goes on a countermine)
  check('and the player hears of his own', s.log.every((n) => n.text) && s.log.some((n) => /are barricaded/.test(n.text)), t.siege ? '' : 'the siege ended');
  const ready = (guards) => muster({ ...PLAIN, guards }).storm.defences.barricade; check('the quick battle offers them', CHOICES.streets && ready('streets') === 1 && ready('full') === 1 && !ready('all') && !ready('none'));
}
console.log(bad ? `${bad} FAILED` : 'all well'); process.exit(bad ? 1 : 0);
