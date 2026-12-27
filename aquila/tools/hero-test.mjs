// Checks the player's own character headless: experience, skills, gear, spoils, old saves, and what it all does on the field.
// usage: npm run hero -- [battles=5] [only this level]          the last lines are a scripted fighter let loose in the same battles as a new man, half way up, and at the top
import * as H from '../src/campaign/hero.js';
import * as R from '../src/campaign/rules.js';
import { SHEETS, gearOf } from '../src/campaign/thumbs.js';
import { standardBattle } from '../src/battle/sim.js';
let bad = 0;
const check = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${name}${note === '' ? '' : '  ' + note}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- rules ----------
{
  const h = H.newHero();
  check('a new man is worth exactly what the player was before', same(H.worth(h), H.PLAIN));
  check('nothing can be learned without a point', !H.learn(h, 'sword'));
  check('a hundred brings the second level and one thing to learn', H.earn(h, 100) === 1 && h.level === 2 && h.points === 1 && h.xp === 0);
  check('a great deal at once brings several levels', H.earn(h, 400) === 2 && h.level === 4 && h.points === 3);
  for (let i = 0; i < 5; i++) H.learn(h, 'sword');
  check('no skill goes past its last rank', h.skills.sword === H.RANKS && h.points === 0);
  H.earn(h, 1e6); check('there is a top level', h.level === H.MOST && h.xp === 0 && h.points === H.MOST - 4, `level ${h.level}, ${H.MOST - 1} points for ${Object.keys(H.SKILLS).length * H.RANKS} ranks`);
}
{
  const h = H.newHero();
  check('a smith will not serve a man nobody has heard of', H.mayBuy(h, 'sword', 9999) === 'level' && H.buy(h, 'sword', 9999) === 0);
  h.level = 2; check('nor one without the silver', H.mayBuy(h, 'sword', 149) === 'silver');
  check('otherwise he pays and has it', H.buy(h, 'sword', 150) === 150 && h.gear.sword === 1);
  h.level = H.MOST; let spent = 150; for (const s of H.SLOTS) for (let c; (c = H.buy(h, s, 1e6)); ) spent += c;
  check('the best of everything, and then no more', H.SLOTS.every((s) => H.mayBuy(h, s, 1e6) === 'best'), `${spent} silver in all`);
  check('and no enemy has better', H.spoil(h, 0.5) === null);
  let up = true; for (const s of H.SLOTS) H.GEAR[s].tiers.forEach((t, i, l) => { if (i && !(t.cost > (l[i - 1].cost || 0) && t.need > (l[i - 1].need || 0))) up = false; if (gearOf(s, i) < 0) up = false; });
  check('each piece costs more than the last, and has its picture', up && SHEETS.gear.shots.length === H.SLOTS.length * 4);
  const t = H.newHero(), got = []; for (let i = 0; i < 16; i++) got.push(H.spoil(t, (i * 0.37) % 1)); check('spoils go to what he is worst off for, and stop short of the best', got.filter(Boolean).length === 14 && H.SLOTS.every((s) => t.gear[s] === 2));
}
{
  const l = (b) => H.lessonsOf({ won: true, kills: 0, edge: 1, ...b }).total;
  check('kills, victories and dead commanders teach', l({ kills: 5 }) > l({}) && l({ chiefFell: true }) > l({}) && l({ chiefFell: true, ownChief: true }) > l({ chiefFell: true }));
  check('an even fight teaches more than a walkover', l({ edge: 1.2 }) > l({ edge: 0.3 }));
  check('to be carried off costs half', Math.abs(l({ kills: 6, fell: true }) - l({ kills: 6 }) / 2) <= 1);
  check('to run away at once teaches nothing', l({ won: false, withdrawn: true }) === 0);
}
// ---------- the campaign ----------
{
  const s = R.newCampaign(3), i = s.towns.findIndex((t) => t.owner === 0), e = s.towns.findIndex((t) => t.owner === 1);
  const ctx = { kind: 'field', attacker: 0, defender: 1, att: s.towns[i].units, def: s.towns[e].units, to: e, from: i, walls: 0 };
  const got = R.afterFight(s, ctx, { won: true, kills: 12, fell: false, chiefFell: true, ownChief: true, foe: 'Brennus' });
  check('a won battle is written up', got.total > 150 && s.hero.level > 1 && got.up === s.hero.points && s.hero.kills === 12 && s.hero.battles === 1, `${got.total}, level ${s.hero.level}`);
  check('and the beaten commander\'s arms are his', !!got.spoil && s.hero.gear[got.spoil] === 1 && s.log.some((x) => /Brennus/.test(x.text)));
  s.treasury[0] = 500; const slot = H.SLOTS.find((k) => s.hero.gear[k] === 0), cost = H.next(s.hero, slot).cost; check('gear is paid for out of the treasury', R.outfitHero(s, slot) && s.treasury[0] === 500 - cost && !(s.treasury[0] = 0) && !R.outfitHero(s, slot));
  const back = R.migrate(JSON.parse(JSON.stringify(s))); check('he is saved with the campaign', same(back.hero, s.hero));
  delete back.hero; const old = R.migrate(back); check('a save from before he existed gives a new man', same(old.hero, H.newHero()));
  check('a spoilt record is put right', same(H.mend({ level: 'x', gear: { sword: 99, shield: -4 }, skills: { sword: 7 } }).gear, { ...H.newHero().gear, sword: 3 }));
}
// ---------- on the field ----------
const made = (lvl) => { const h = H.newHero(); h.level = lvl; h.points = lvl - 1; for (const k of ['sword', 'body', 'shield', 'voice', 'riding']) while (H.learn(h, k)); for (const s of H.SLOTS) while (H.buy(h, s, 1e6)); return h; };
{
  const b = standardBattle({ seed: 1 }), p = b.player, hp = p.maxHp, st = p.st; b.equip(H.worth(H.newHero()));
  check('a new man goes on to the field as before', p.maxHp === hp && p.st.armour === st.armour && p.ammo === 2);
  const top = made(H.MOST); top.skills.javelin = 3; b.equip(H.worth(top)); check('the best is worth having and no more', p.maxHp > hp + 50 && p.maxHp < hp * 1.6 && p.st.armour < 0.7 && p.ammo === 5 && p.horse.hp > 180, `${p.maxHp} health, ${(p.st.armour * 100).toFixed(1)}% armour, horse ${p.horse.hp}`);
}
/** On foot in the thick of a battle, cutting at whoever is nearest and blocking badly. How long he lasts and what he does there. */
function brawl(hero, seed) {
  const b = standardBattle({ seed }), p = b.player, I = b.input; b.equip(H.worth(hero)); b.setLevel(1); b.unhorse(p, 'down');
  let t = 0;
  while (!b.result && t < 150 && !p.dead) {
    let best = null, bd = 1e9;
    for (const a of b.agents) if (a.team !== p.team && !a.dead && !a.gone) { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } }
    const d = Math.sqrt(bd), ph = (t % 2.4) / 2.4; I.mx = I.mz = 0; I.attack = I.block = false;
    if (best) { const yaw = Math.atan2(best.x - p.x, best.z - p.z); I.aim = yaw; if (d > 1.4) { I.mx = Math.sin(yaw); I.mz = Math.cos(yaw); } I.attack = d < 2.2 && ph < 0.3; I.attackDir = ['slash', 'thrust', 'overhead', 'backhand'][Math.floor(t / 2.4) % 4]; I.block = d < 3 && ph > 0.6; I.blockDir = 'left'; }
    b.step(1 / 60); t += 1 / 60; b.events.length = 0;
  }
  return { t, kills: p.kills, dead: p.dead };
}
const N = +process.argv[2] || 5, only = +process.argv[3], tally = (only ? [only] : [1, 7, 15]).map((l) => { const h = made(l), r = Array.from({ length: N }, (_, i) => brawl(h, i + 1)), avg = (k) => r.reduce((s, x) => s + x[k], 0) / N; const o = { l, kills: avg('kills'), t: avg('t'), dead: r.filter((x) => x.dead).length }; console.log(`    level ${String(l).padStart(2)}: ${o.kills.toFixed(1)} killed, struck down ${o.dead} times in ${N}, after ${o.t.toFixed(0)} s on average`); return o; });
if (!only) check('a better man does better', tally[2].kills > tally[0].kills && tally[2].dead <= tally[0].dead);
console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
