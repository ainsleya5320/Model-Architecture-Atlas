// Headless campaign soak test: every power, Rome included, is run by the AI.
// usage: node tools/campaign-test.mjs [games] [turns]
import { FACTIONS, TOWNS, UNITS, STACK_LIMIT } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { endTurn } from '../src/campaign/ai.js';

const games = +(process.argv[2] || 4), turns = +(process.argv[3] || 150);
const EDGE = +(process.argv[4] || 0); // >1: Rome's battles are settled as if a capable player led them
let bad = 0;
const check = (state, where) => {
  const fail = (m) => { bad++; console.log(`  !! ${where}: ${m}`); };
  const ids = new Set();
  state.towns.forEach((t, i) => {
    if (t.units.length > STACK_LIMIT) fail(`${TOWNS[i].name} holds ${t.units.length} units`);
    if (!Number.isFinite(t.pop) || t.pop < 0) fail(`${TOWNS[i].name} pop ${t.pop}`);
    for (const u of t.units) {
      if (ids.has(u.id)) fail(`unit ${u.id} in two places`); ids.add(u.id);
      if (!(u.men > 0) || u.men > UNITS[u.kind].men) fail(`unit ${u.id} has ${u.men} men`);
    }
    for (const k in t.b) if (t.b[k] < 0) fail(`${TOWNS[i].name} ${k} ${t.b[k]}`);
  });
  state.treasury.forEach((v, f) => { if (!Number.isFinite(v)) fail(`${FACTIONS[f].name} treasury ${v}`); });
  JSON.parse(JSON.stringify(state)); // must stay saveable
};

for (let g = 1; g <= games; g++) {
  const state = R.newCampaign(g * 7919);
  let battles = 0, captures = 0;
  const hooks = { move: async () => {}, report: null, battle: EDGE ? (ctx) => { const side = ctx.attacker === 0 ? ctx.att : ctx.def, real = side.map((u) => u.men); side.forEach((u) => { u.men *= EDGE; }); const o = R.autoResolve(state, ctx); side.forEach((u, i) => { u.men = real[i]; }); const left = ctx.attacker === 0 ? o.att : o.def; left.forEach((m, i) => { left[i] = Math.min(real[i], m); }); return o; } : null, capture: null, proposal: async () => R.rand(state) < 0.5 };
  const seen = state.log.length;
  let t = 0;
  for (; t < turns && !state.over; t++) {
    const before = state.log.length;
    await endTurn(state, hooks, { autoPlayer: true });
    check(state, `game ${g} turn ${t}`);
    if ([10, 20, 40, 80].includes(t)) console.log(`   t${t}: ` + FACTIONS.slice(0, 5).map((f, i) => `${f.name.split(' ')[0]} ${R.townsOf(state, i).length}t ${Math.round(R.factionStrength(state, i))}s ${Math.round(state.treasury[i])}d (${R.ledger(state, i).net}/turn)`).join(' | '));
    captures += state.log.slice(Math.max(0, state.log.length - 80)).filter((l) => l.turn === state.turn - 1 && / takes? | sacks? /.test(l.text)).length;
  }
  const line = FACTIONS.map((f, i) => `${f.name} ${R.townsOf(state, i).length}t/${Math.round(R.factionStrength(state, i))}s/${Math.round(state.treasury[i])}d`).join('  ');
  console.log(`game ${g}: ${t} turns (${R.dateOf(state.turn)}) ${state.over || 'ongoing'}, ~${captures} towns changed hands\n  ${line}`);
  const wars = []; for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) if (state.rel[a][b] !== 'peace') wars.push(`${FACTIONS[a].name}–${FACTIONS[b].name}: ${state.rel[a][b]}`);
  console.log('  ' + wars.join('; '));
  if (g === 1) console.log(state.log.slice(-14).map((l) => `    [${l.turn}] ${l.text}`).join('\n'));
}
console.log(bad ? `${bad} problems` : 'no invariant violations');
process.exit(bad ? 1 : 0);
