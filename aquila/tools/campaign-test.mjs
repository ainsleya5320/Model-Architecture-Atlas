// Headless campaign soak test: every power, Rome included, is run by the AI.
// usage: node tools/campaign-test.mjs [games] [turns]
import { FACTIONS, TOWNS, UNITS, STACK_LIMIT, NODE_COUNT, isTown, nodeName, speedOf } from '../src/campaign/data.js';
import * as R from '../src/campaign/rules.js';
import { endTurn } from '../src/campaign/ai.js';

const games = +(process.argv[2] || 4), turns = +(process.argv[3] || 150);
const EDGE = +(process.argv[4] || 0); // >1: Rome's battles are settled as if a capable player led them
let bad = 0;
const stats = { generals: 0, sieging: 0, armies: 0, onRoads: 0 };
const check = (state, where) => {
  const fail = (m) => { bad++; console.log(`  !! ${where}: ${m}`); };
  const ids = new Set(), names = new Set();
  const unit = (u) => {
    if (ids.has(u.id)) fail(`unit ${u.id} in two places`); ids.add(u.id);
    if (!(u.men > 0) || u.men > UNITS[u.kind].men) fail(`unit ${u.id} has ${u.men} men`);
    if (!(u.mp >= 0 && u.mp <= speedOf(u.kind)) || 'moved' in u) fail(`unit ${u.id} has ${u.mp} marches`);
    if (u.gen) { if (!(u.gen.cmd >= 1 && u.gen.cmd <= 5) || !u.gen.name) fail(`general ${JSON.stringify(u.gen)}`); if (names.has(u.gen)) fail(`general ${u.gen.name} rides with two units`); names.add(u.gen); stats.generals++; }
  };
  state.towns.forEach((t, i) => {
    if (t.units.length > STACK_LIMIT) fail(`${TOWNS[i].name} holds ${t.units.length} units`);
    if (!Number.isFinite(t.pop) || t.pop < 0) fail(`${TOWNS[i].name} pop ${t.pop}`);
    t.units.forEach(unit);
    const s = t.siege;
    if (s) {
      stats.sieging++;
      if (!R.besiegers(state, i)) fail(`${TOWNS[i].name}: a siege with no army before it`);
      if ('units' in s) fail(`${TOWNS[i].name}: siege still carries units`);
      if (s.by === t.owner || !state.alive[s.by] || state.rel[s.by][t.owner] !== 'war') fail(`${TOWNS[i].name}: besieged by ${FACTIONS[s.by].name}, ${state.rel[s.by][t.owner]} with its owner`);
      if (!t.units.length) fail(`${TOWNS[i].name}: an empty town under siege`);
    }
    for (const k in t.b) if (t.b[k] < 0) fail(`${TOWNS[i].name} ${k} ${t.b[k]}`);
  });
  const stands = new Set();
  for (const a of state.armies) {
    stats.armies++; if (!isTown(a.at)) stats.onRoads++;
    const where = `${FACTIONS[a.f].name}'s army at ${nodeName(a.at)}`;
    if (!a.units.length || a.units.length > STACK_LIMIT) fail(`${where} has ${a.units.length} units`);
    if (!(a.at >= 0 && a.at < NODE_COUNT)) fail(`${where}: no such place`);
    if (!state.alive[a.f]) fail(`${where}: its power is dead`);
    if (stands.has(a.f + ':' + a.at)) fail(`${where}: two armies of one power in one place`); stands.add(a.f + ':' + a.at);
    a.units.forEach(unit);
    if (isTown(a.at)) {
      const t = state.towns[a.at];
      if (state.rel[a.f][t.owner] === 'ally') continue; // (a guest at an ally's gates)
      if (t.owner !== a.f && state.rel[a.f][t.owner] !== 'war') fail(`${where}: standing before a town it is not at war with`);
      if (t.owner !== a.f && t.units.length && !t.siege) fail(`${where}: before a garrisoned enemy town without besieging it`);
      if (t.owner !== a.f && !t.units.length) fail(`${where}: before an empty enemy town it has not walked into`);
      if (t.owner === a.f && t.siege) fail(`${where}: outside its own besieged town`);
    }
  }
  for (const x of state.treaties) {
    const who = `${x.kind} between ${FACTIONS[x.a].name} and ${FACTIONS[x.b].name}`;
    if (!state.alive[x.a] || !state.alive[x.b]) fail(`${who}: one of them is dead`);
    if (state.rel[x.a][x.b] === 'war') fail(`${who}, who are at war`);
    if (x.kind === 'tribute' && !(x.n > 0 && x.left > 0)) fail(`${who}: ${JSON.stringify(x)}`);
    if (x.kind === 'march' && !(TOWNS[x.i] && x.left > 0)) fail(`${who}: ${JSON.stringify(x)}`);
    if (state.treaties.some((y) => y !== x && y.kind === x.kind && y.a === x.a && y.b === x.b)) fail(`${who}: sworn twice`);
  }
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) if (a !== b && (state.rel[a][b] !== state.rel[b][a] || !(Math.abs(state.standing[a][b]) <= 100) || !(state.truce[a][b] >= 0) || (state.truce[a][b] > 0 && state.rel[a][b] === 'war'))) fail(`${FACTIONS[a].name} and ${FACTIONS[b].name}: ${state.rel[a][b]}/${state.rel[b][a]}, standing ${state.standing[a][b]}, truce ${state.truce[a][b]}`);
  for (const [f, plans] of Object.entries(state.plans || {})) {
    if (plans.length > 3) fail(`${FACTIONS[f].name} has ${plans.length} plans`);
    if (new Set(plans.map((p) => p.target)).size < plans.length) fail(`${FACTIONS[f].name} plans the same thing twice`);
    for (const p of plans) if (!TOWNS[p.target] || !TOWNS[p.muster] || !(p.since <= state.turn)) fail(`${FACTIONS[f].name}: plan ${JSON.stringify(p)}`);
    const sent = plans.map((p) => p.army).filter((x) => x !== null && R.armyById(state, x)); if (new Set(sent).size < sent.length) fail(`${FACTIONS[f].name}: one army on two plans`);
  }
  state.treasury.forEach((v, f) => { if (!Number.isFinite(v)) fail(`${FACTIONS[f].name} treasury ${v}`); });
  const m = state.mission;
  if (m && (!(m.reward > 0) || !Number.isFinite(m.due) || (m.kind !== 'muster' && !TOWNS[m.town]))) fail(`mission ${JSON.stringify(m)}`);
  JSON.parse(JSON.stringify(state)); // must stay saveable
};

for (let g = 1; g <= games; g++) {
  const state = R.newCampaign(g * 7919);
  let battles = 0, captures = 0, field = 0;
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
      else if (/ beats? an army of /.test(l.text)) field++;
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
  console.log(`  field battles won ${field}; armies in the field now ${state.armies.length} (${state.armies.filter((a) => !isTown(a.at)).length} on the roads)`);
  console.log(`  sieges laid ${count.laid}, broken ${count.broken}, raised ${count.raised}, starved out ${count.starved}; Senate: ${count.missionsSet} set, ${state.missions} met; Rome's generals: ${R.generalsOf(state, 0).map((u) => `${u.gen.name} ${u.gen.cmd}*`).join(', ') || 'none'}; all generals ${[0, 1, 2, 3, 4].map((f) => R.generalsOf(state, f).length).join('/')}; noted deaths ${count.generalsDead}, promotions ${count.promoted}, events ${count.events}`);
  if (g === 1) console.log(state.log.slice(-14).map((l) => `    [${l.turn}] ${l.text}`).join('\n'));
}
console.log(bad ? `${bad} problems` : 'no invariant violations');
process.exit(bad ? 1 : 0);
