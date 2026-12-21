// The campaign screen: map, town panel, diplomacy and the prompts around a battle. Plain DOM and SVG.
import mapUrl from '../assets/campaign_map.jpg?url';
import { the, verb, MAP, TOWNS, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, STACK_LIMIT, WIN_TOWNS, PLAYER, REBELS, buildCost, buildTurns, routeBetween } from './data.js';
import * as R from './rules.js';
import { attack, engage, endTurn } from './ai.js';

const SVG = 'http://www.w3.org/2000/svg';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAST = new URLSearchParams(location.search).has('fast');
const plural = (n, word) => `${n.toLocaleString('en')} ${n === 1 ? word : word === 'man' ? 'men' : word + 's'}`;
const orderWord = (o) => (o >= 75 ? 'content' : o >= 50 ? 'calm' : o >= 30 ? 'restless' : 'riotous');
const REL = { war: 'At war', peace: 'At peace', ally: 'Allied' };
const chip = (f) => `<span class="chip" style="--c:${FACTIONS[f].colour}">${FACTIONS[f].name}</span>`;
const men = (units) => units.reduce((s, u) => s + u.men, 0);
const stars = (g) => `<span class="stars" title="Command: ${g.cmd} of 5">${'★'.repeat(g.cmd)}</span>`;
const seasons = (n) => (n === 1 ? 'one more season' : `${n} more seasons`);

export function createCampaignUI({ root, fight, save, onMenu }) {
  root.innerHTML = `
    <div id="map"><div id="mapInner"><img src="${mapUrl}" alt="" draggable="false"><svg id="mapSvg" viewBox="0 0 ${MAP.w} ${MAP.h}"></svg></div></div>
    <div id="topbar"></div>
    <div id="side"></div>
    <div id="log"></div>
    <div id="toast"></div>
    <button id="endTurn">End season</button>
    <div id="modal" hidden></div>`;
  const $ = (id) => root.querySelector('#' + id);
  const mapEl = $('map'), inner = $('mapInner'), svg = $('mapSvg'), side = $('side'), modalEl = $('modal');
  let state = null, sel = -1, origin = -1, picked = new Set(), busy = false, view = { x: 0, y: 0, k: 1 };

  // ---------- map view ----------
  function clampView() {
    const W = mapEl.clientWidth, H = mapEl.clientHeight, min = Math.max(W / MAP.w, H / MAP.h);
    view.k = Math.max(min, Math.min(Math.max(min * 3.2, 3), view.k));
    view.x = Math.min(0, Math.max(W - MAP.w * view.k, view.x)); view.y = Math.min(0, Math.max(H - MAP.h * view.k, view.y));
    inner.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`;
  }
  function centreOn(i, k = view.k) {
    const W = mapEl.clientWidth - 360, H = mapEl.clientHeight;
    view.k = k; view.x = W / 2 - TOWNS[i].x * k; view.y = H / 2 - TOWNS[i].y * k; clampView();
  }
  let drag = null;
  mapEl.addEventListener('pointerdown', (e) => { if (e.button === 0) { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; mapEl.setPointerCapture(e.pointerId); } });
  mapEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
    if (drag.moved) { view.x = drag.vx + dx; view.y = drag.vy + dy; clampView(); }
  });
  const townAt = (e) => { const g = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-town]'); return g ? +g.dataset.town : -1; };
  mapEl.addEventListener('pointerup', (e) => {
    const d = drag; drag = null;
    if (!d || d.moved || busy) return;
    select(townAt(e));
  });
  mapEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const i = townAt(e);
    if (i >= 0 && origin >= 0 && i !== origin && !busy) march(origin, i);
  });
  mapEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = mapEl.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k0 = view.k;
    view.k *= e.deltaY < 0 ? 1.15 : 1 / 1.15; clampView();
    view.x = mx - ((mx - view.x) / k0) * view.k; view.y = my - ((my - view.y) / k0) * view.k; clampView();
  }, { passive: false });
  window.addEventListener('resize', () => { if (!root.hidden) clampView(); });

  const el = (name, attrs, parent = svg) => { const n = document.createElementNS(SVG, name); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
  const movable = () => (origin >= 0 && state.towns[origin].owner === PLAYER && !state.towns[origin].siege ? state.towns[origin].units.filter((u) => picked.has(u.id) && !u.moved) : []);

  function renderMap() {
    svg.textContent = '';
    const going = movable();
    if (origin >= 0) for (const n of NEIGHBOURS[origin]) {
      const a = TOWNS[origin], b = TOWNS[n.to];
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'route' + (n.sea ? ' sea' : '') + (going.length ? ' live' : '') });
    }
    TOWNS.forEach((t, i) => {
      const town = state.towns[i], f = FACTIONS[town.owner], g = el('g', { 'data-town': i, class: 'town' + (i === sel ? ' sel' : ''), transform: `translate(${t.x},${t.y})` });
      if (origin >= 0 && i !== origin && going.length && routeBetween(origin, i)) {
        const o = town.owner;
        el('circle', { r: 13, class: 'reach ' + (o === PLAYER && !town.siege ? 'own' : o === PLAYER || state.rel[PLAYER][o] === 'war' ? 'foe' : 'neutral') }, g);
      }
      if (i === sel) el('circle', { r: 11.5, class: 'ring' }, g);
      if (f.capital === i && town.owner === TOWNS[i].owner) el('circle', { r: 8.6, class: 'capital' }, g);
      el('circle', { r: 6.2, fill: f.colour, class: 'dot' }, g);
      el('circle', { r: 2, class: 'pip' }, g);
      el('text', { y: 18.5, class: 'name' }, g).textContent = t.name;
      if (town.units.length) {
        const b = el('g', { class: 'banner', transform: 'translate(7,-16)' }, g);
        el('line', { x1: 0, y1: 0, x2: 0, y2: 13 }, b);
        el('rect', { x: 0, y: 0, width: 12, height: 8.5, fill: f.colour }, b);
        el('text', { x: 6, y: 6.9 }, b).textContent = town.units.length;
      }
      if (town.siege) {
        // siege lines: a broken ring in the besiegers' colour, and their banner on the other side of the town
        const c = FACTIONS[town.siege.by].colour, b = el('g', { class: 'banner', transform: 'translate(-19,-16)' }, g);
        el('circle', { r: 10.2, class: 'siege', stroke: c }, g);
        el('line', { x1: 12, y1: 0, x2: 12, y2: 13 }, b);
        el('rect', { x: 0, y: 0, width: 12, height: 8.5, fill: c }, b);
        el('text', { x: 6, y: 6.9 }, b).textContent = town.siege.units.length;
      }
      if (town.owner === PLAYER && (town.siege || R.townOrder(state, i) < 30)) el('text', { x: -12, y: 12, class: 'warn' }, g).textContent = '!';
      el('circle', { r: 15, class: 'hit' }, g);
    });
  }

  async function animateMove({ faction, from, to, attack: isAttack }) {
    if (root.hidden || FAST) return;
    renderMap();
    const a = TOWNS[from], b = TOWNS[to], g = el('g', { class: 'marcher' });
    el('circle', { r: 5, fill: FACTIONS[faction].colour }, g);
    if (isAttack) el('circle', { r: 8.5, class: 'spear' }, g);
    const ms = isAttack ? 520 : 300, t0 = performance.now();
    await new Promise((done) => {
      const tick = () => {
        const t = Math.min(1, (performance.now() - t0) / ms), e = t * t * (3 - 2 * t), reach = isAttack ? 0.82 : 1;
        g.setAttribute('transform', `translate(${a.x + (b.x - a.x) * e * reach},${a.y + (b.y - a.y) * e * reach})`);
        if (t < 1) requestAnimationFrame(tick); else done();
      };
      tick();
    });
    g.remove();
  }

  // ---------- panels ----------
  function renderTop() {
    const l = R.ledger(state, PLAYER), n = R.townsOf(state, PLAYER).length;
    $('topbar').innerHTML = `
      <span class="who">${chip(PLAYER)}</span>
      <span class="date">${R.dateOf(state.turn)}</span>
      <span class="coin" title="Income ${l.income}${l.admin ? ` · lost to governors and tax farmers ${l.admin}` : ''} · army upkeep ${l.upkeep}">Treasury <b>${Math.round(state.treasury[PLAYER])}</b> <i class="${l.net < 0 ? 'neg' : ''}">${l.net >= 0 ? '+' : ''}${l.net} a season</i></span>
      <span title="Hold ${WIN_TOWNS} towns to win">Towns <b>${n}</b> / ${WIN_TOWNS}</span>
      ${state.mission ? `<span class="senate" title="Worth ${state.mission.reward} to the war chest">Senate <b>${R.missionText(state)}</b> <i>by ${R.dateOf(state.mission.due)}</i></span>` : ''}
      <span class="gap"></span>
      <button data-act="diplomacy">Diplomacy</button><button data-act="save">Save</button><button data-act="menu">Menu</button>`;
  }
  const pips = (n, max) => '<span class="pips">' + '●'.repeat(n) + '○'.repeat(max - n) + '</span>';
  const unitRow = (u, pickable, tag = true) => {
    const k = UNITS[u.kind];
    return `<label class="urow${u.moved && tag ? ' moved' : ''}">${pickable ? `<input type="checkbox" data-unit="${u.id}" ${picked.has(u.id) && !u.moved ? 'checked' : ''} ${u.moved ? 'disabled' : ''}>` : ''}
      <span class="un">${k.name}${u.xp >= 1 ? ` <em title="Seasoned in battle">${'›'.repeat(Math.floor(u.xp))}</em>` : ''}${u.gen ? `<small class="gen">${stars(u.gen)} ${u.gen.name}</small>` : ''}</span>
      <span class="bar"><i style="width:${(u.men / k.men) * 100}%"></i></span><span class="um">${u.men}</span>${u.moved && tag ? '<span class="tag">marched</span>' : ''}</label>`;
  };

  function renderSide() {
    if (sel < 0) {
      const mine = R.townsOf(state, PLAYER), m = state.mission, leaders = [];
      state.towns.forEach((t, i) => {
        if (t.owner === PLAYER) for (const u of t.units) if (u.gen) leaders.push({ g: u.gen, i, where: TOWNS[i].name });
        if (t.siege && t.siege.by === PLAYER) for (const u of t.siege.units) if (u.gen) leaders.push({ g: u.gen, i, where: `before ${TOWNS[i].name}` });
      });
      side.innerHTML = `<h2>The campaign</h2>
        <p>Hold <b>${WIN_TOWNS}</b> of the ${TOWNS.length} towns and the world is Rome's. Lose your last and it is not.</p>
        <h3>The Senate's instruction</h3>
        ${m ? `<p class="mission"><b>${R.missionText(state)}</b> by ${R.dateOf(m.due)}. It is worth ${m.reward} to your war chest.</p>${m.town !== undefined ? `<button class="row" data-act="goto" data-i="${m.town}"><span>Show ${TOWNS[m.town].name}</span><span>${plural(Math.max(0, m.due - state.turn), 'season')} left</span></button>` : ''}` : '<p class="hint">The Senate has nothing to ask of you this season.</p>'}
        <h3>Your commanders</h3>
        ${leaders.map((l) => `<button class="row" data-act="goto" data-i="${l.i}"><span>${stars(l.g)} ${l.g.name}</span><span>${l.where} · aged ${R.ageOf(state, l.g)}</span></button>`).join('') || '<p class="hint">No general is with your armies. A captain who wins a hard fight may be raised to one.</p>'}
        <h3>Your towns</h3>
        ${mine.map((i) => `<button class="row" data-act="goto" data-i="${i}"><span>${TOWNS[i].name}${state.towns[i].siege ? ' <small>under siege</small>' : ''}</span><span>${plural(state.towns[i].units.length, 'unit')} · +${R.townIncome(state, i)}</span></button>`).join('')}
        <h3>How to play</h3>
        <ul class="how">
          <li><b>Click a town</b> to see it. In your own towns you can raise buildings, muster troops, set the tax and hold games.</li>
          <li><b>To march</b>, tick the units that should go, then use the buttons under "Roads from here" — or right-click a neighbouring town on the map. Each unit marches once a season, along a road or a sea lane.</li>
          <li><b>Marching on an enemy town is an attack.</b> A walled town can be assaulted at once or besieged: the garrison starves, the walls count for less each season, and it yields when its stores are gone — if no one breaks your lines first.</li>
          <li><b>A general</b> rides with one unit and steadies every unit beside him, on the field and off it. In a town he governs it. He can be killed.</li>
          <li>You can lead any battle yourself on the field, or let your officers settle it.</li>
          <li>Taken towns are sullen. Leave a garrison, or they riot and go back to their old masters.</li>
          <li><b>End season</b> when you are done; the other powers then move.</li>
        </ul>`;
      return;
    }
    const t = state.towns[sel], T = TOWNS[sel], own = t.owner === PLAYER, order = R.townOrder(state, sel);
    let h = `<button class="close" data-act="close" title="Close">×</button><h2>${T.name}</h2><p class="blurb">${T.blurb}</p><p>${chip(t.owner)}${own ? '' : ` <span class="rel ${state.rel[PLAYER][t.owner]}">${REL[state.rel[PLAYER][t.owner]]}</span>`}</p>`;
    // marching in from the town chosen before
    const going = movable();
    if (origin >= 0 && origin !== sel && going.length && routeBetween(origin, sel)) {
      const kind = R.marchKind(state, origin, sel), r = routeBetween(origin, sel);
      const what = { move: 'March here', join: 'Reinforce the siege', relief: 'Break the siege', attack: 'Attack' }[kind];
      h += `<button class="big ${kind === 'attack' || kind === 'relief' ? 'attack' : ''}" data-act="march" data-to="${sel}">${what} from ${TOWNS[origin].name} with ${plural(going.length, 'unit')}${r.sea ? ' (by sea)' : ''}</button>`;
    }
    const s = t.siege;
    if (s) {
      const left = R.siegeHold(state, sel) - s.turns, mineLines = s.by === PLAYER;
      h += `<div class="siegebox"><h3>${mineLines ? 'Your siege lines' : `Besieged by ${the(s.by)}`} <small>${s.turns ? `${plural(s.turns, 'season')} so far` : 'just begun'}</small></h3>
        <p>${left <= 0 ? 'The stores are gone. The garrison will yield before the season is out.' : own ? `The stores will last ${seasons(left)}. After that the garrison must yield.` : `The town's stores will last ${seasons(left)}.`}${s.turns ? ` The siege works have cancelled ${Math.round(R.breachOf(s) * 100)}% of what the walls are worth.` : ''}</p>
        ${s.units.map((u) => unitRow(u, false, mineLines)).join('')}`;
      if (mineLines) h += `<div class="pair"><button class="big attack" data-act="storm" ${R.canStorm(state, sel) ? '' : 'disabled title="The ladders and rams are not ready. Give the works a season"'}>Storm the walls</button><button class="big" data-act="lift">Raise the siege</button></div>`;
      else if (own) h += `<button class="big attack" data-act="sally" ${R.canSally(state, sel) ? '' : 'disabled title="The garrison has already fought this season"'}>Sally out against them</button><p class="hint">Or march to its relief from a neighbouring town: that army and the garrison will fall on the besiegers together.</p>`;
      h += '</div>';
    }
    if (own) {
      const gov = R.generalIn(t.units), noGames = R.canHoldGames(state, sel);
      h += `<div class="stats"><span>Income <b>+${R.townIncome(state, sel)}</b></span><span>People <b>${t.pop.toLocaleString('en')}</b></span><span class="${order < 30 ? 'bad' : ''}" title="Garrison, temples, a governor, games and light taxes calm a town; conquest and heavy taxes anger it.">Order <b>${order}</b> · ${orderWord(order)}</span>${gov ? `<span title="A general in a town keeps order and sees the taxes are paid">Governor <b>${gov.gen.name}</b> ${stars(gov.gen)}</span>` : ''}</div>
        <div class="tax">Tax ${TAXES.map((x, i) => `<button data-act="tax" data-i="${i}" class="${t.tax === i ? 'on' : ''}">${x.name}</button>`).join('')}<button data-act="games" class="games" ${noGames ? `disabled title="${noGames}"` : 'title="Hold games and hand out grain: the town is easier to hold for a season or two"'}>Games · ${R.gamesCost(state, sel)}</button></div>
        `;
      h += `<h3>Garrison <small>${t.units.length} / ${STACK_LIMIT}</small></h3>`;
      h += t.units.length ? t.units.map((u) => unitRow(u, !s)).join('') + (s ? '' : '<p class="hint">Tick the units that should march, then send them down one of the roads below, or right-click a neighbouring town on the map.</p>') : '<p class="hint">No troops here. An empty town is an open gate.</p>';
      h += '<h3>Roads from here</h3>' + NEIGHBOURS[sel].map((n) => {
        const o = state.towns[n.to], foe = o.owner !== PLAYER;
        const go = s ? '' : `<button data-act="march" data-to="${n.to}" title="Send the ticked units there">${{ move: 'March', join: 'Reinforce', relief: 'Relieve', attack: 'Attack' }[R.marchKind(state, sel, n.to)]}</button>`;
        return `<div class="road"><button class="row" data-act="goto" data-i="${n.to}"><span><i class="dotc" style="background:${FACTIONS[o.owner].colour}"></i>${TOWNS[n.to].name}${n.sea ? ' <small>by sea</small>' : ''}${o.siege ? ' <small>besieged</small>' : ''}</span><span>${foe ? REL[state.rel[PLAYER][o.owner]].toLowerCase() + ' · ' : ''}${plural(o.units.length, 'unit')}</span></button>${go}</div>`;
      }).join('');
      h += '<h3>Works</h3>';
      for (const key in BUILDINGS) {
        const b = BUILDINGS[key], lv = t.b[key], doing = t.build?.key === key;
        const why = R.canBuild(state, sel, key);
        h += `<div class="work" title="${b.effect}"><span class="wn">${lv ? b.levels[lv - 1] : b.name}</span>${pips(lv, b.max)}${doing ? `<span class="doing">${plural(t.build.left, 'season')} <button data-act="cancelBuild" title="Stop work and refund">×</button></span>` : lv >= b.max ? '<span class="doing">complete</span>' : `<button data-act="build" data-k="${key}" ${why ? `disabled title="${why}"` : ''}>${b.levels[lv]} · ${buildCost(key, lv)}<small> · ${buildTurns(key, lv)} seasons</small></button>`}</div>`;
      }
      h += '<h3>Muster</h3><div class="muster">';
      for (const kind of R.recruitable(state, sel)) {
        const k = UNITS[kind], why = R.canRecruit(state, sel, kind);
        h += `<button data-act="recruit" data-k="${kind}" ${why ? `disabled title="${why}"` : `title="${k.men} men · upkeep ${k.upkeep} a season"`}><b>${k.name}</b><span>${k.cost} · ${plural(k.turns, 'season')}</span>${why && t.b.barracks < k.barracks ? `<small>${why}</small>` : ''}</button>`;
      }
      h += '</div>' + t.queue.map((q, n) => `<div class="queued">${UNITS[q.kind].name} — ready in ${plural(q.left, 'season')} <button data-act="cancelRecruit" data-i="${n}" title="Dismiss and refund">×</button></div>`).join('');
    } else {
      const lead = R.generalIn(t.units);
      h += `<div class="stats"><span>Walls <b>${t.b.walls ? BUILDINGS.walls.levels[t.b.walls - 1].toLowerCase() : 'none'}</b></span><span>Worth <b>+${TOWNS[sel].income}</b></span>${lead ? `<span>Commander <b>${lead.gen.name}</b> ${stars(lead.gen)}</span>` : ''}</div>
        <h3>Garrison <small>${plural(men(t.units), 'man')}</small></h3>${t.units.length ? t.units.map((u) => unitRow(u, false, false)).join('') : '<p class="hint">Undefended.</p>'}`;
      const near = NEIGHBOURS[sel].filter((n) => state.towns[n.to].owner === PLAYER);
      h += near.length ? '<h3>Your towns in reach</h3>' + near.map((n) => `<button class="row" data-act="goto" data-i="${n.to}"><span>${TOWNS[n.to].name}${n.sea ? ' <small>by sea</small>' : ''}</span><span>${plural(state.towns[n.to].units.length, 'unit')}</span></button>`).join('') : '<p class="hint">None of your towns has a road or sea lane to this place.</p>';
    }
    side.innerHTML = h;
  }

  function renderLog() {
    const recent = state.log.slice(-7);
    $('log').innerHTML = recent.map((l) => `<p class="${l.tone}${l.turn >= state.turn - 1 ? ' new' : ''}" ${l.town >= 0 ? `data-act="goto" data-i="${l.town}"` : ''}>${l.text}</p>`).join('');
  }
  function render() { renderTop(); renderMap(); renderSide(); renderLog(); $('endTurn').disabled = busy; }
  let toastT = 0;
  function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  function select(i) {
    sel = i;
    if (i >= 0 && state.towns[i].owner === PLAYER) { origin = i; picked = new Set(state.towns[i].units.filter((u) => !u.moved).map((u) => u.id)); }
    else if (i < 0 || !(origin >= 0 && routeBetween(origin, i))) { origin = -1; picked = new Set(); }
    render();
  }

  // ---------- modal ----------
  function ask(html, wide = false) {
    return new Promise((resolve) => {
      modalEl.innerHTML = `<div class="card${wide ? ' wide' : ''}">${html}</div>`; modalEl.hidden = false;
      modalEl.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b && !b.disabled) { modalEl.hidden = true; modalEl.onclick = null; resolve(b.dataset.r); } };
    });
  }
  const force = (title, f, units, extra = '') => `<div class="force"><h3>${title}</h3><p>${chip(f)}</p>${units.map((u) => unitRow(u, false, false)).join('') || '<p class="hint">No one.</p>'}<p class="total">${plural(men(units), 'man')}${extra}</p></div>`;

  // ---------- battles ----------
  let reported = false;
  const hooks = {
    move: animateMove,
    async battle(ctx) {
      if (!ctx.def.length) return R.autoResolve(state, ctx);
      const attacking = ctx.attacker === PLAYER, name = TOWNS[ctx.to].name, o = R.odds(ctx), foe = attacking ? ctx.defender : ctx.attacker;
      sel = ctx.to; centreOn(ctx.to); render();
      const walls = ctx.walls ? ` and its ${BUILDINGS.walls.levels[ctx.walls - 1].toLowerCase()}` : '';
      const worn = ctx.breach ? ` After ${plural(Math.round(ctx.breach * 5), 'season')} of siege works the walls count for ${ctx.breach >= 0.6 ? 'less than half' : 'less'}.` : '';
      const text = {
        assault: attacking ? [`Assault on ${name}`, `Your men stand before ${name}${walls}.`] : [`${name} is attacked`, `${the(foe, true)} ${verb(foe, ctx.sea ? 'land' : 'march')} against ${name}.`],
        storm: attacking ? [`The storming of ${name}`, `Ladders up. Your men go at ${name}${walls}.${worn}`] : [`${name} is stormed`, `${the(foe, true)} ${verb(foe, 'come')} out of ${FACTIONS[foe].plural ? 'their' : 'its'} lines and at the walls.${worn}`],
        sally: attacking ? [`Sally from ${name}`, `The gates open and your garrison goes out against the siege lines of ${the(foe)}.`] : [`A sally from ${name}`, `The gates open and the garrison comes out against your siege lines.`],
        relief: attacking ? [`The relief of ${name}`, `Your army from ${TOWNS[ctx.from].name} and the garrison of ${name} fall on the besiegers together.`] : [`A relieving army before ${name}`, `${the(foe, true)} ${verb(foe, 'march')} from ${TOWNS[ctx.from].name} to break your siege, and the garrison comes out to join them.`],
      }[ctx.kind || 'assault'];
      const camp = ctx.kind === 'sally' || ctx.kind === 'relief';
      const mine = attacking ? o.sa : o.sd, word = mine / (o.sa + o.sd) > 0.62 ? 'The odds favour you.' : mine / (o.sa + o.sd) > 0.45 ? 'It will be close.' : 'The odds are against you.';
      const r = await ask(`<h2>${text[0]}</h2>
        <p class="sub">${text[1]}${ctx.sea ? ' The attackers come off ships, tired and disordered.' : ''}</p>
        <div class="forces">${force('Attacking', ctx.attacker, ctx.att)}${force('Defending', ctx.defender, ctx.def, camp ? ' · behind a ditch' : ctx.walls ? ' · walled' : '')}</div>
        <div class="odds"><i style="width:${o.ratio * 100}%;background:${FACTIONS[ctx.attacker].colour}"></i><b style="background:${FACTIONS[ctx.defender].colour}"></b></div>
        <p class="sub">${word}</p>
        <div class="btns"><button data-r="fight" class="primary">Lead them yourself</button><button data-r="auto">Let your officers settle it</button>${attacking ? '<button data-r="off">Call it off</button>' : ''}</div>`, true);
      if (r === 'off') return null;
      if (r === 'fight') { const out = await fight(ctx); if (out) return out; toast('The field could not be shown on this machine. Your officers settled it.'); }
      return R.autoResolve(state, ctx);
    },
    async capture(ctx, outcome) {
      const name = TOWNS[ctx.to].name, lost = men(ctx.att) - outcome.att.reduce((s, n, i) => s + Math.min(n, ctx.att[i].men), 0);
      reported = true;
      const r = await ask(`<h2>${name} has fallen</h2>
        <p class="sub">${ctx.def.length ? `${ctx.kind === 'storm' ? 'Your men are over the walls and the garrison is cut down.' : 'The defenders are broken.'} It cost you ${plural(lost, 'man')}.` : 'The gates stood open.'}</p>
        <p>The town is yours to dispose of.</p>
        <div class="btns"><button data-r="occupy" class="primary">Occupy it<small>Take ${Math.round(TOWNS[ctx.to].income * 1.5)} in tribute. The people will be sullen for a while.</small></button>
        <button data-r="sack">Sack it<small>Carry off ${Math.round(TOWNS[ctx.to].income * 4.5)}. A third of the people die or flee, something burns, and they will hate you longer.</small></button></div>`);
      return r;
    },
    async report(ctx, res) {
      if (reported) { reported = false; return; }
      const attacking = ctx.attacker === PLAYER, won = attacking === res.attackerWon, name = TOWNS[ctx.to].name;
      const mineLost = attacking ? res.attLost : res.defLost, theirLost = attacking ? res.defLost : res.attLost;
      let line = '';
      const fled = res.retreat >= 0 ? `What is left of the besiegers falls back on ${TOWNS[res.retreat].name}.` : 'Those of the besiegers who live scatter.';
      if (ctx.kind === 'sally' || ctx.kind === 'relief') {
        const relief = ctx.kind === 'relief';
        if (res.fell) line = attacking ? `The ${relief ? 'relief fails' : 'sally is cut to pieces'}, and no one is left to man the walls. ${name} is lost to ${the(ctx.defender)}.` : `The garrison dies outside its own walls. ${name} is yours.`;
        else if (attacking) line = won ? `The siege lines are overrun and ${name} is free. ${fled}` : `${relief ? `The relieving army is thrown back on ${TOWNS[ctx.from].name}, and the garrison` : 'The sally is beaten, and the garrison'} goes back inside the walls. The siege goes on.`;
        else line = won ? `${relief ? 'The relieving army is beaten off and the' : 'The'} garrison is driven back inside ${name}. Your siege goes on.` : `Your siege lines before ${name} are broken. ${res.retreat >= 0 ? `Your men fall back on ${TOWNS[res.retreat].name}.` : 'There was nowhere to fall back to, and the army is gone.'}`;
      } else if (ctx.kind === 'storm' && res.fell) line = attacking ? `The storm is thrown back, but the last of the garrison died doing it. ${name} is yours.` : `The storm is thrown back, but no one is left to man the walls. ${name} is lost.`;
      else if (ctx.kind === 'storm' && attacking) line = res.lifted ? `The storm of ${name} fails, and too few are left to hold the lines. The siege is over.` : `The storm of ${name} is thrown back. Your men return to their lines, and the siege goes on.`;
      else if (ctx.kind === 'storm' && won) line = `${name} holds. ${the(ctx.attacker, true)} ${verb(ctx.attacker, 'go')} back to ${FACTIONS[ctx.attacker].plural ? 'their' : 'its'} lines${res.lifted ? ', and then away' : ''}.`;
      else if (!ctx.def.length && !attacking) line = `${name} had no garrison. ${the(ctx.attacker, true)} simply walked in.`;
      else if (attacking) line = `The assault on ${name} is thrown back. The survivors return to ${TOWNS[ctx.from].name}.`;
      else if (won) line = `${name} holds. ${the(ctx.attacker, true)} ${verb(ctx.attacker, 'fall')} back to ${TOWNS[ctx.from].name}.`;
      else line = `${name} is lost to ${the(ctx.attacker)}${res.sack ? ', and put to the sack' : ''}.${res.retreat >= 0 ? ` What is left of the garrison falls back on ${TOWNS[res.retreat].name}.` : ' No one got away.'}`;
      render();
      await ask(`<h2>${(res.fell ? state.towns[ctx.to].owner === PLAYER : won) ? 'Victory' : 'Defeat'} at ${name}</h2><p class="sub">${line}</p><p>Your losses: <b>${mineLost}</b> · theirs: <b>${theirLost}</b></p><div class="btns"><button data-r="ok" class="primary">Continue</button></div>`);
    },
    proposal({ from, kind }) {
      return ask(`<h2>Envoys from ${the(from)}</h2><p class="sub">${kind === 'peace' ? 'They are tired of this war, and offer peace with things as they stand.' : 'They propose an alliance: neither will march on the other, and trade between you will flourish.'}</p>
        <div class="btns"><button data-r="yes" class="primary">Accept</button><button data-r="no">Send them away</button></div>`).then((r) => r === 'yes');
    },
  };

  async function march(from, to) {
    if (busy) return;
    const ids = state.towns[from].units.filter((u) => picked.has(u.id) && !u.moved).map((u) => u.id);
    let problem = R.moveProblem(state, from, to, ids);
    if (problem === 'peace') {
      const o = state.towns[to].owner, ally = state.rel[PLAYER][o] === 'ally', truce = state.truce[PLAYER][o] > 0;
      const r = await ask(`<h2>This means war</h2><p class="sub">${TOWNS[to].name} belongs to ${the(o)}. ${ally ? 'They are your allies; every power will remember the betrayal.' : truce ? 'The ink on your peace is barely dry; others will take note.' : 'You are at peace with them.'}</p>
        <div class="btns"><button data-r="yes" class="primary">Declare war and march</button><button data-r="no">Stay your hand</button></div>`);
      if (r !== 'yes') return;
      R.declareWar(state, PLAYER, o); problem = R.moveProblem(state, from, to, ids);
    }
    if (problem) { toast(problem); render(); return; }
    const kind = R.marchKind(state, from, to), b = state.towns[to], name = TOWNS[to].name;
    busy = true; render();
    const stay = () => { sel = from; origin = from; picked = new Set(state.towns[from].units.filter((u) => !u.moved).map((u) => u.id)); };
    if (kind === 'move' || kind === 'join') {
      await animateMove({ faction: PLAYER, from, to, attack: false });
      R.moveUnits(state, from, to, ids);
      stay();
    } else {
      let how = 'assault';
      if (kind === 'attack' && b.b.walls && b.units.length) {
        const hold = R.siegeHold(state, to);
        sel = to; centreOn(to); render();
        how = await ask(`<h2>The walls of ${name}</h2>
          <p class="sub">${name} has ${b.b.walls === 1 ? 'a palisade' : 'stone walls'} and a garrison of ${plural(men(b.units), 'man')}.</p>
          <p>You can go at it now, or draw lines round it and let hunger do the work. Its stores will last ${plural(hold, 'season')}; every season of siege thins the garrison and makes the walls count for less, and you may storm them whenever you judge the moment has come.</p>
          <p class="hint">A besieging army camps in the open. The garrison may sally, and its friends may march to break your lines.</p>
          <div class="btns"><button data-r="assault" class="primary">Assault now</button><button data-r="siege">Lay siege</button><button data-r="off">Call it off</button></div>`);
      }
      if (how === 'off') stay();
      else if (how === 'siege') {
        await animateMove({ faction: PLAYER, from, to, attack: true });
        R.laySiege(state, from, to, ids);
        sel = to; origin = -1; picked = new Set();
      } else {
        const res = await attack(state, from, to, ids, hooks);
        if (res?.captured) { sel = to; origin = to; picked = new Set(); }
        else stay();
      }
    }
    done();
  }
  /** After anything the player does: the Senate looks at it, the campaign is saved, the screen redrawn. */
  function done() {
    busy = false;
    if (R.checkMission(state) === 'done') toast('The Senate is pleased, and has voted you money.');
    save(state); render(); checkOver();
  }
  /** Storm the walls from the player's siege lines, raise the siege, or sally from a besieged town of the player's. */
  async function siegeAct(act, to) {
    if (busy || !state.towns[to].siege) return;
    const name = TOWNS[to].name;
    if (act === 'lift') {
      const r = await ask(`<h2>Raise the siege of ${name}?</h2><p class="sub">Your men will march back to the nearest of your towns, and ${name} will be free to gather food and men again.</p><div class="btns"><button data-r="yes" class="primary">Raise the siege</button><button data-r="no">Stay before the walls</button></div>`);
      if (r !== 'yes') return;
      const home = R.liftSiege(state, to);
      if (home >= 0) { sel = home; origin = home; picked = new Set(); }
      return done();
    }
    busy = true; render();
    const res = await engage(state, act === 'storm' ? R.prepareStorm(state, to) : R.prepareSally(state, to), hooks);
    sel = to; origin = state.towns[to].owner === PLAYER && !state.towns[to].siege ? to : -1; picked = new Set();
    done();
  }

  async function endSeason() {
    if (busy) return;
    busy = true; sel = -1; origin = -1; picked = new Set(); render();
    $('endTurn').textContent = 'The other powers move…';
    await endTurn(state, hooks);
    $('endTurn').textContent = 'End season';
    done();
  }

  let overShown = false;
  async function checkOver() {
    if (!state.over || overShown) return;
    overShown = true;
    if (state.over === 'won') {
      const r = await ask(`<h2>Rome is mistress of the world</h2><p class="sub">${WIN_TOWNS} towns answer to the Senate, by ${R.dateOf(state.turn)}. The rest will follow, or they will not; either way the thing is decided.</p>
        <div class="btns"><button data-r="on" class="primary">Keep campaigning</button><button data-r="menu">Back to the menu</button></div>`);
      if (r === 'menu') onMenu();
    } else {
      await ask(`<h2>Rome has fallen</h2><p class="sub">Your last town is gone, in ${R.dateOf(state.turn)}. Someone else will write the histories.</p><div class="btns"><button data-r="menu" class="primary">Back to the menu</button></div>`);
      onMenu(true);
    }
  }

  // ---------- diplomacy ----------
  async function diplomacy() {
    let said = '';
    for (;;) {
      const mine = R.factionStrength(state, PLAYER);
      const rows = FACTIONS.map((f, i) => i).filter((i) => i !== PLAYER && i !== REBELS).map((i) => {
        if (!state.alive[i]) return `<tr class="gone"><td>${chip(i)}</td><td colspan="4">destroyed</td></tr>`;
        const rel = state.rel[PLAYER][i], s = R.factionStrength(state, i), might = s > mine * 1.5 ? 'far stronger than you' : s > mine * 1.1 ? 'stronger than you' : s > mine * 0.75 ? 'your equal' : 'weaker than you';
        const acts = rel === 'war' ? `<button data-r="peace:${i}">Offer peace</button>` : `${rel === 'peace' ? `<button data-r="ally:${i}">Propose alliance</button>` : ''}<button data-r="war:${i}">Declare war</button>`;
        return `<tr><td>${chip(i)}</td><td>${plural(R.townsOf(state, i).length, 'town')}<small>${might}</small></td><td class="rel ${rel}">${REL[rel]}${state.truce[PLAYER][i] > 0 && rel !== 'war' ? `<small>truce, ${plural(state.truce[PLAYER][i], 'season')}</small>` : ''}</td><td>${R.mood(state, PLAYER, i)}</td><td class="acts">${acts}<button data-r="gift:${i}" ${state.treasury[PLAYER] < R.GIFT ? 'disabled' : ''} title="Improves how they see you">Send ${R.GIFT}</button></td></tr>`;
      }).join('');
      const r = await ask(`<h2>Diplomacy</h2><table class="diplo"><tr><th>Power</th><th>Holds</th><th>Standing</th><th>Mood</th><th></th></tr>${rows}</table><p class="said">${said || 'Allies do not attack you, and trade with them pays half as much again. A power at war with your enemy warms to you over time.'}</p><div class="btns"><button data-r="close" class="primary">Done</button></div>`, true);
      if (r === 'close') break;
      const [act, n] = r.split(':'), i = +n, name = the(i, true), they = (v) => `${name} ${verb(i, v)}`;
      if (act === 'war') { R.declareWar(state, PLAYER, i); said = `You are at war with ${the(i)}.`; }
      else if (act === 'gift') { R.gift(state, PLAYER, i); said = `${they('accept')} your gift with every sign of pleasure.`; }
      else if (act === 'peace') { if (R.peaceScore(state, PLAYER, i) > 0) { R.makePeace(state, PLAYER, i); said = `${they('agree')} to peace.`; } else said = `${they('refuse')}. ${state.warTurns[i][PLAYER] < 4 ? 'The war is young, and over there it still looks winnable.' : 'Over there, the war still looks winnable.'}`; }
      else if (act === 'ally') { if (R.allianceScore(state, PLAYER, i) > 0) { R.makeAlliance(state, PLAYER, i); said = `${they('swear')} friendship.`; } else said = `${they('decline')}: you are not yet well enough thought of there${FACTIONS.some((_, c) => c !== REBELS && R.atWar(state, PLAYER, c) && R.atWar(state, i, c)) ? '' : ', and you share no enemy'}.`; }
      save(state); render();
    }
  }

  // ---------- clicks ----------
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || busy || modalEl.contains(b)) return;
    const act = b.dataset.act, i = +b.dataset.i, k = b.dataset.k;
    if (act === 'goto') { select(i); centreOn(i); }
    else if (act === 'close') select(-1);
    else if (act === 'march') march(origin, +b.dataset.to);
    else if (act === 'tax') { state.towns[sel].tax = i; render(); }
    else if (act === 'games') { R.holdGames(state, sel); render(); }
    else if (act === 'storm' || act === 'lift' || act === 'sally') siegeAct(act, sel);
    else if (act === 'build') { R.startBuild(state, sel, k); render(); }
    else if (act === 'cancelBuild') { R.cancelBuild(state, sel); render(); }
    else if (act === 'recruit') { R.recruit(state, sel, k); render(); }
    else if (act === 'cancelRecruit') { R.cancelRecruit(state, sel, i); render(); }
    else if (act === 'diplomacy') diplomacy();
    else if (act === 'save') { save(state); toast('Campaign saved.'); }
    else if (act === 'menu') { save(state); onMenu(); }
  });
  side.addEventListener('change', (e) => {
    const id = +e.target.dataset.unit; if (!id) return;
    if (e.target.checked) picked.add(id); else picked.delete(id);
    renderMap();
  });
  $('endTurn').addEventListener('click', endSeason);

  return {
    start(s) {
      state = s; sel = -1; origin = -1; picked = new Set(); busy = false; overShown = false; modalEl.hidden = true;
      root.hidden = false;
      const min = Math.max(mapEl.clientWidth / MAP.w, mapEl.clientHeight / MAP.h);
      const home = R.townsOf(state, PLAYER)[0] ?? 0;
      centreOn(home, min * 1.7);
      render(); checkOver();
    },
    show(on) { root.hidden = !on; if (on) { clampView(); render(); } },
    hooks, march, siegeAct, select, endSeason, get state() { return state; },
  };
}
