// Headless campaign soak test: every power, Rome included, is run by the AI.
// usage: node tools/campaign-test.mjs [games] [turns]
import { FACTIONS, TOWNS, UNITS, STACK_LIMIT } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { endTurn } from '../src/campaign/ai.js';

const games = +(process.argv[2] || 4), turns = +(process.argv[3] || 150);
const EDGE = +(process.argv[4] || 0); // >1: Rome's battles are settled as if a capable player led them
let bad = 0;
const stats = { generals: 0, sieging: 0 };
const check = (state, where) => {
  const fail = (m) => { bad++; console.log(`  !! ${where}: ${m}`); };
  const ids = new Set(), names = new Set();
  const unit = (u) => {
    if (ids.has(u.id)) fail(`unit ${u.id} in two places`); ids.add(u.id);
    if (!(u.men > 0) || u.men > UNITS[u.kind].men) fail(`unit ${u.id} has ${u.men} men`);
    if (u.gen) { if (!(u.gen.cmd >= 1 && u.gen.cmd <= 5) || !u.gen.name) fail(`general ${JSON.stringify(u.gen)}`); if (names.has(u.gen)) fail(`general ${u.gen.name} rides with two units`); names.add(u.gen); stats.generals++; }
  };
  state.towns.forEach((t, i) => {
    if (t.units.length > STACK_LIMIT) fail(`${TOWNS[i].name} holds ${t.units.length} units`);
    if (!Number.isFinite(t.pop) || t.pop < 0) fail(`${TOWNS[i].name} pop ${t.pop}`);
    t.units.forEach(unit);
    const s = t.siege;
    if (s) {
      stats.sieging++;
      if (!s.units.length || s.units.length > STACK_LIMIT) fail(`${TOWNS[i].name}: ${s.units.length} units in the siege lines`);
      if (s.by === t.owner || !state.alive[s.by] || state.rel[s.by][t.owner] !== 'war') fail(`${TOWNS[i].name}: besieged by ${FACTIONS[s.by].name}, ${state.rel[s.by][t.owner]} with its owner`);
      if (!t.units.length) fail(`${TOWNS[i].name}: an empty town under siege`);
      s.units.forEach(unit);
    }
    for (const k in t.b) if (t.b[k] < 0) fail(`${TOWNS[i].name} ${k} ${t.b[k]}`);
  });
  state.treasury.forEach((v, f) => { if (!Number.isFinite(v)) fail(`${FACTIONS[f].name} treasury ${v}`); });
  const m = state.mission;
  if (m && (!(m.reward > 0) || !Number.isFinite(m.due) || (m.kind !== 'muster' && !TOWNS[m.town]))) fail(`mission ${JSON.stringify(m)}`);
  JSON.parse(JSON.stringify(state)); // must stay saveable
};

for (let g = 1; g <= games; g++) {
  const state = R.newCampaign(g * 7919);
  let battles = 0, captures = 0;
  const count = { laid: 0, broken: 0, raised: 0, starved: 0, stormedOrTaken: 0, missionsSet: 0, generalsDead: 0, promoted: 0, events: 0 };
  let read = state.log.length; const seenLog = new Set(state.log);
  const hooks = { move: async () => {}, report: null, battle: EDGE ? (ctx) => { const side = ctx.attacker === 0 ? ctx.att : ctx.def, real = side.map((u) => u.men); side.forEach((u) => { u.men *= EDGE; }); const o = R.autoResolve(state, ctx); side.forEach((u, i) => { u.men = real[i]; }); const left = ctx.attacker === 0 ? o.att : o.def; left.forEach((m, i) => { left[i] = Math.min(real[i], m); }); return o; } : null, capture: null, proposal: async () => R.rand(state) < 0.5 };
  const seen = state.log.length;
  let t = 0;
  for (; t < turns && !state.over; t++) {
    const before = state.log.length;
    await endTurn(state, hooks, { autoPlayer: true });
    check(state, `game ${g} turn ${t}`);
    if ([10, 20, 40, 80].includes(t)) console.log(`   t${t}: ` + FACTIONS.slice(0, 5).map((f, i) => `${f.name.split(' ')[0]} ${R.townsOf(state, i).length}t ${Math.round(R.factionStrength(state, i))}s ${Math.round(state.treasury[i])}d (${R.ledger(state, i).net}/turn)`).join(' | '));
    captures += state.log.slice(Math.max(0, state.log.length - 80)).filter((l) => l.turn === state.turn - 1 && / takes? | sacks? /.test(l.text)).length;
    for (const l of state.log) {
      if (seenLog.has(l)) continue; seenLog.add(l);
      if (/ lays? siege to /.test(l.text)) count.laid++;
      else if (/^The siege of .* is broken/.test(l.text)) count.broken++;
      else if (/ raises? the siege /.test(l.text)) count.raised++;
      else if (/^Starved out/.test(l.text)) count.starved++;
      else if (/^The Senate instructs/.test(l.text)) count.missionsSet++;
      else if (/has fallen at|is dead|has died/.test(l.text)) count.generalsDead++;
      else if (/first command|general's command/.test(l.text)) count.promoted++;
      else if (/harvest|Fever|Fire in|silver seam|hard drill/.test(l.text)) count.events++;
    }
  }
  const line = FACTIONS.map((f, i) => `${f.name} ${R.townsOf(state, i).length}t/${Math.round(R.factionStrength(state, i))}s/${Math.round(state.treasury[i])}d`).join('  ');
  console.log(`game ${g}: ${t} turns (${R.dateOf(state.turn)}) ${state.over || 'ongoing'}, ~${captures} towns changed hands\n  ${line}`);
  const wars = []; for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) if (state.rel[a][b] !== 'peace') wars.push(`${FACTIONS[a].name}–${FACTIONS[b].name}: ${state.rel[a][b]}`);
  console.log('  ' + wars.join('; '));
  console.log(`  sieges laid ${count.laid}, broken ${count.broken}, raised ${count.raised}, starved out ${count.starved}; Senate: ${count.missionsSet} set, ${state.missions} met; Rome's generals: ${R.generalsOf(state, 0).map((u) => `${u.gen.name} ${u.gen.cmd}*`).join(', ') || 'none'}; all generals ${[0, 1, 2, 3, 4].map((f) => R.generalsOf(state, f).length).join('/')}; noted deaths ${count.generalsDead}, promotions ${count.promoted}, events ${count.events}`);
  if (g === 1) console.log(state.log.slice(-14).map((l) => `    [${l.turn}] ${l.text}`).join('\n'));
}
console.log(bad ? `${bad} problems` : 'no invariant violations');
process.exit(bad ? 1 : 0);
