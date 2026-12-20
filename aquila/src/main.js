// App shell: main menu, the campaign, and the hand-off to the 3D battlefield and back.
import { FACTIONS, UNITS, LOOKS, TOWNS, BUILDINGS, PLAYER, the } from './campaign/data.js';
import * as R from './campaign/rules.js';
import { attack } from './campaign/ai.js';
import { createCampaignUI } from './campaign/ui.js';
import mapUrl from './assets/campaign_map.jpg?url';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const SAVE = 'aquila.campaign.v1';
const NUMERAL = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const store = {
  load() { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.v === 1 ? s : null; } catch { return null; } },
  save(state) { try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch { /* private mode: play on without saving */ } },
  clear() { try { localStorage.removeItem(SAVE); } catch { /* nothing to clear */ } },
};

// ---------- the battlefield, loaded the first time it is needed ----------
let stage = null;
async function getStage() {
  if (!stage) stage = await (await import('./battle/stage.js')).createStage();
  return stage;
}

/** The kind of ground a town's battles are fought on, from where it lies. */
const terrainOf = (t) => (/Mountain|Upland|plateau/.test(t.blurb) ? 'hillside' : /Germania|Danube|Britannia|Gaul ·|Dalmatia/.test(t.blurb) ? 'woodland' : /Africa|Numidia|Baetica|Hispania|Attica|Sicilia|Apulia|Lusitania/.test(t.blurb) ? 'heath' : /valley|plain|Vale|Latium/.test(t.blurb) ? 'meadow' : 'downs');

/** Fight a campaign battle on the field. Returns the outcome in campaign terms, or null if the field cannot be shown. */
async function fight(ctx) {
  const attacking = ctx.attacker === PLAYER;
  const side = (units, f) => {
    const seen = {};
    return { name: FACTIONS[f].name, colour: FACTIONS[f].colour, units: units.map((u) => { const k = UNITS[u.kind], n = (seen[u.kind] = (seen[u.kind] || 0) + 1); return { ref: u, type: k.type, men: u.men, xp: u.xp, name: `${k.short} ${NUMERAL[n - 1] || n}`, look: LOOKS[f], fury: !!k.fury }; }) };
  };
  const mine = side(attacking ? ctx.att : ctx.def, PLAYER), theirs = side(attacking ? ctx.def : ctx.att, attacking ? ctx.defender : ctx.attacker);
  const walls = 3 + 5 * ctx.walls, tired = ctx.sea ? -4 : 0;
  campaign.show(false);
  let battle;
  try {
    const s = await getStage();
    const { battleFromArmies, battleOutcome } = await import('./battle/scenario.js');
    const town = TOWNS[ctx.to], name = town.name, terrain = terrainOf(town);
    battle = await s.run({
      field: { terrain, seed: ctx.to + 1, defender: attacking ? 1 : -1, town: { culture: FACTIONS[town.owner].culture, walls: ctx.walls } },
      build: (o) => battleFromArmies({ ...o, mine, theirs, enemyAttacks: !attacking, moraleBonus: attacking ? [tired, walls] : [walls, tired] }),
      intro: {
        sub: attacking ? `The assault on ${name}` : `The defence of ${name}`,
        fine: attacking ? `The enemy ${ctx.walls ? `has come out from the ${BUILDINGS.walls.levels[ctx.walls - 1].toLowerCase()} to meet you` : 'is drawn up before the town'}, and will hold that ground until you close.` : `${the(ctx.attacker, true)} ${ctx.sea ? 'came ashore this morning' : 'came up the road this morning'}. Your men are drawn up before the town.`,
      },
      exit: 'Return to the campaign', withdraw: attacking ? 'Sound the retreat' : 'Abandon the field',
    });
    campaign.show(true);
    const out = battleOutcome(battle), left = (list) => list.map((x) => x.men);
    return attacking ? { attackerWon: out.won, att: left(out.mine), def: left(out.theirs) } : { attackerWon: !out.won, att: left(out.theirs), def: left(out.mine) };
  } catch (err) {
    console.error(err);
    $('overlay').hidden = true; $('view').hidden = true; $('hud').hidden = true;
    campaign.show(true);
    return null;
  }
}

// ---------- screens ----------
const menu = $('menu');
menu.style.setProperty('--map', `url("${mapUrl}")`);
const campaign = createCampaignUI({ root: $('campaign'), fight, save: store.save, onMenu: (lost) => { if (lost) store.clear(); campaign.show(false); showMenu(); } });

function showMenu() {
  menu.hidden = false;
  const saved = store.load();
  $('continue').hidden = !saved;
  if (saved) $('continue').firstElementChild.textContent = `${R.dateOf(saved.turn)} · ${R.townsOf(saved, PLAYER).length} towns`;
  $('new').dataset.armed = '';
  $('new').firstChild.textContent = 'New campaign';
}
function startCampaign(state) { menu.hidden = true; campaign.start(state); store.save(state); }
$('new').addEventListener('click', () => {
  const b = $('new');
  if (store.load() && !b.dataset.armed) { b.dataset.armed = '1'; b.firstChild.textContent = 'Start over? The saved campaign will be lost'; return; }
  startCampaign(R.newCampaign(+(params.get('seed') || 0) || (Date.now() % 1e9)));
});
$('continue').addEventListener('click', () => { const s = store.load(); if (s) startCampaign(s); });
$('quick').addEventListener('click', quickBattle);

async function quickBattle() {
  menu.hidden = true;
  try {
    const s = await getStage();
    const { standardBattle } = await import('./battle/sim.js');
    const kinds = Object.keys(s.terrains), terrain = params.get('terrain') || kinds[params.has('seed') ? +params.get('seed') % kinds.length : Math.floor(Math.random() * kinds.length)];
    await s.run({ build: (o) => standardBattle(o), field: { terrain }, intro: { sub: 'A field battle in Gaul', fine: `Three centuries are drawn up on ${s.terrains[terrain].label}, with archers behind them and allied horse on the right. Four warbands are coming on, with hunters and noble horse of their own.` }, exit: 'Back to the menu', withdraw: 'Quit the field' });
  } catch (err) {
    console.error(err);
    $('overlay').hidden = true; $('view').hidden = true;
    $('menuNote').textContent = 'The battlefield needs WebGL 2, which this browser or machine would not provide.';
  }
  showMenu();
}

// test and deep-link entry points
window.__app = { campaign, store, R, attack };
if (params.has('auto') && !params.has('campaign')) quickBattle();
else if (params.get('campaign') === 'new') startCampaign(R.newCampaign(+(params.get('seed') || 1)));
else if (params.get('campaign') === 'continue' && store.load()) startCampaign(store.load());
else showMenu();
