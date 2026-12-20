// The campaign screen: map, town panel, diplomacy and the prompts around a battle. Plain DOM and SVG.
import mapUrl from '../assets/campaign_map.jpg?url';
import { the, verb, MAP, TOWNS, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, STACK_LIMIT, WIN_TOWNS, PLAYER, REBELS, buildCost, buildTurns, routeBetween } from './data.js';
import * as R from './rules.js';
import { attack, endTurn } from './ai.js';

const SVG = 'http://www.w3.org/2000/svg';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAST = new URLSearchParams(location.search).has('fast');
const plural = (n, word) => `${n.toLocaleString('en')} ${n === 1 ? word : word === 'man' ? 'men' : word + 's'}`;
const orderWord = (o) => (o >= 75 ? 'content' : o >= 50 ? 'calm' : o >= 30 ? 'restless' : 'riotous');
const REL = { war: 'At war', peace: 'At peace', ally: 'Allied' };
const chip = (f) => `<span class="chip" style="--c:${FACTIONS[f].colour}">${FACTIONS[f].name}</span>`;
const men = (units) => units.reduce((s, u) => s + u.men, 0);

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
  const movable = () => (origin >= 0 && state.towns[origin].owner === PLAYER ? state.towns[origin].units.filter((u) => picked.has(u.id) && !u.moved) : []);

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
        el('circle', { r: 13, class: 'reach ' + (o === PLAYER ? 'own' : state.rel[PLAYER][o] === 'war' ? 'foe' : 'neutral') }, g);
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
      if (town.owner === PLAYER && R.townOrder(state, i) < 30) el('text', { x: -12, y: -7, class: 'warn' }, g).textContent = '!';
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
      <span class="coin" title="Income ${l.income} · army upkeep ${l.upkeep}">Treasury <b>${Math.round(state.treasury[PLAYER])}</b> <i class="${l.net < 0 ? 'neg' : ''}">${l.net >= 0 ? '+' : ''}${l.net} a season</i></span>
      <span title="Hold ${WIN_TOWNS} towns to win">Towns <b>${n}</b> / ${WIN_TOWNS}</span>
      <span class="gap"></span>
      <button data-act="diplomacy">Diplomacy</button><button data-act="save">Save</button><button data-act="menu">Menu</button>`;
  }
  const pips = (n, max) => '<span class="pips">' + '●'.repeat(n) + '○'.repeat(max - n) + '</span>';
  const unitRow = (u, pickable) => {
    const k = UNITS[u.kind];
    return `<label class="urow${u.moved ? ' moved' : ''}">${pickable ? `<input type="checkbox" data-unit="${u.id}" ${picked.has(u.id) && !u.moved ? 'checked' : ''} ${u.moved ? 'disabled' : ''}>` : ''}
      <span class="un">${k.name}${u.xp >= 1 ? ` <em title="Seasoned in battle">${'›'.repeat(Math.floor(u.xp))}</em>` : ''}</span>
      <span class="bar"><i style="width:${(u.men / k.men) * 100}%"></i></span><span class="um">${u.men}</span>${u.moved ? '<span class="tag">marched</span>' : ''}</label>`;
  };

  function renderSide() {
    if (sel < 0) {
      const mine = R.townsOf(state, PLAYER);
      side.innerHTML = `<h2>The campaign</h2>
        <p>Hold <b>${WIN_TOWNS}</b> of the ${TOWNS.length} towns and the world is Rome's. Lose your last and it is not.</p>
        <ul class="how">
          <li><b>Click a town</b> to see it. In your own towns you can raise buildings, muster troops and set the tax.</li>
          <li><b>To march</b>, tick the units that should go, then click a neighbouring town and confirm — or right-click it. Each unit marches once a season, along a road or a sea lane.</li>
          <li><b>Marching on an enemy town is an attack.</b> You can lead the battle yourself on the field, or let your officers settle it.</li>
          <li>Taken towns are sullen. Leave a garrison, or they riot and go back to their old masters.</li>
          <li><b>End season</b> when you are done; the other powers then move.</li>
        </ul>
        <h3>Your towns</h3>
        ${mine.map((i) => `<button class="row" data-act="goto" data-i="${i}"><span>${TOWNS[i].name}</span><span>${plural(state.towns[i].units.length, 'unit')} · +${R.townIncome(state, i)}</span></button>`).join('')}`;
      return;
    }
    const t = state.towns[sel], T = TOWNS[sel], own = t.owner === PLAYER, order = R.townOrder(state, sel);
    let h = `<button class="close" data-act="close" title="Close">×</button><h2>${T.name}</h2><p class="blurb">${T.blurb}</p><p>${chip(t.owner)}${own ? '' : ` <span class="rel ${state.rel[PLAYER][t.owner]}">${REL[state.rel[PLAYER][t.owner]]}</span>`}</p>`;
    // marching in from the town chosen before
    const going = movable();
    if (origin >= 0 && origin !== sel && going.length && routeBetween(origin, sel)) {
      const hostile = !own, r = routeBetween(origin, sel);
      h += `<button class="big ${hostile ? 'attack' : ''}" data-act="march" data-to="${sel}">${hostile ? 'Attack' : 'March here'} from ${TOWNS[origin].name} with ${plural(going.length, 'unit')}${r.sea ? ' (by sea)' : ''}</button>`;
    }
    if (own) {
      h += `<div class="stats"><span>Income <b>+${R.townIncome(state, sel)}</b></span><span>People <b>${t.pop.toLocaleString('en')}</b></span><span class="${order < 30 ? 'bad' : ''}" title="Garrison, temples and light taxes calm a town; conquest and heavy taxes anger it.">Order <b>${order}</b> · ${orderWord(order)}</span></div>
        <div class="tax">Tax ${TAXES.map((x, i) => `<button data-act="tax" data-i="${i}" class="${t.tax === i ? 'on' : ''}">${x.name}</button>`).join('')}</div>
        <h3>Works</h3>`;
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
      h += `<h3>Garrison <small>${t.units.length} / ${STACK_LIMIT}</small></h3>`;
      h += t.units.length ? t.units.map((u) => unitRow(u, true)).join('') + '<p class="hint">Tick the units that should march, then pick a neighbouring town.</p>' : '<p class="hint">No troops here. An empty town is an open gate.</p>';
      h += '<h3>Roads from here</h3>' + NEIGHBOURS[sel].map((n) => {
        const o = state.towns[n.to], foe = o.owner !== PLAYER;
        return `<button class="row" data-act="goto" data-i="${n.to}"><span><i class="dotc" style="background:${FACTIONS[o.owner].colour}"></i>${TOWNS[n.to].name}${n.sea ? ' <small>by sea</small>' : ''}</span><span>${foe ? REL[state.rel[PLAYER][o.owner]].toLowerCase() + ' · ' : ''}${plural(o.units.length, 'unit')}</span></button>`;
      }).join('');
    } else {
      h += `<div class="stats"><span>Walls <b>${t.b.walls ? BUILDINGS.walls.levels[t.b.walls - 1].toLowerCase() : 'none'}</b></span><span>Worth <b>+${TOWNS[sel].income}</b></span></div>
        <h3>Garrison <small>${plural(men(t.units), 'man')}</small></h3>${t.units.length ? t.units.map((u) => unitRow(u, false)).join('') : '<p class="hint">Undefended.</p>'}`;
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
  const force = (title, f, units, extra = '') => `<div class="force"><h3>${title}</h3><p>${chip(f)}</p>${units.map((u) => unitRow(u, false)).join('') || '<p class="hint">No one.</p>'}<p class="total">${plural(men(units), 'man')}${extra}</p></div>`;

  // ---------- battles ----------
  let reported = false;
  const hooks = {
    move: animateMove,
    async battle(ctx) {
      if (!ctx.def.length) return R.autoResolve(state, ctx);
      const attacking = ctx.attacker === PLAYER, name = TOWNS[ctx.to].name, o = R.odds(ctx);
      sel = ctx.to; centreOn(ctx.to); render();
      const walls = ctx.walls ? ` and its ${BUILDINGS.walls.levels[ctx.walls - 1].toLowerCase()}` : '';
      const mine = attacking ? o.sa : o.sd, word = mine / (o.sa + o.sd) > 0.62 ? 'The odds favour you.' : mine / (o.sa + o.sd) > 0.45 ? 'It will be close.' : 'The odds are against you.';
      const r = await ask(`<h2>${attacking ? `Assault on ${name}` : `${name} is attacked`}</h2>
        <p class="sub">${attacking ? `Your men stand before ${name}${walls}.` : `${the(ctx.attacker, true)} ${verb(ctx.attacker, ctx.sea ? 'land' : 'march')} against ${name}.`}${ctx.sea ? ' The attackers come off ships, tired and disordered.' : ''}</p>
        <div class="forces">${force('Attacking', ctx.attacker, ctx.att)}${force('Defending', ctx.defender, ctx.def, ctx.walls ? ' · walled' : '')}</div>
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
        <p class="sub">${ctx.def.length ? `The defenders are broken. It cost you ${plural(lost, 'man')}.` : 'The gates stood open.'}</p>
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
      if (!ctx.def.length && !attacking) line = `${name} had no garrison. ${the(ctx.attacker, true)} simply walked in.`;
      else if (attacking) line = `The assault on ${name} is thrown back. The survivors return to ${TOWNS[ctx.from].name}.`;
      else if (won) line = `${name} holds. ${the(ctx.attacker, true)} ${verb(ctx.attacker, 'fall')} back to ${TOWNS[ctx.from].name}.`;
      else line = `${name} is lost to ${the(ctx.attacker)}${res.sack ? ', and put to the sack' : ''}.${res.retreat >= 0 ? ` What is left of the garrison falls back on ${TOWNS[res.retreat].name}.` : ' No one got away.'}`;
      render();
      await ask(`<h2>${won ? 'Victory' : 'Defeat'} at ${name}</h2><p class="sub">${line}</p><p>Your losses: <b>${mineLost}</b> · theirs: <b>${theirLost}</b></p><div class="btns"><button data-r="ok" class="primary">Continue</button></div>`);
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
    busy = true; render();
    if (state.towns[to].owner === PLAYER) {
      await animateMove({ faction: PLAYER, from, to, attack: false });
      R.moveUnits(state, from, to, ids);
      origin = from; sel = from; picked = new Set(state.towns[from].units.filter((u) => !u.moved).map((u) => u.id));
    } else {
      const res = await attack(state, from, to, ids, hooks);
      if (res?.captured) { sel = to; origin = to; picked = new Set(); }
      else { sel = from; origin = from; picked = new Set(state.towns[from].units.filter((u) => !u.moved).map((u) => u.id)); }
    }
    busy = false; save(state); render(); checkOver();
  }

  async function endSeason() {
    if (busy) return;
    busy = true; sel = -1; origin = -1; picked = new Set(); render();
    $('endTurn').textContent = 'The other powers move…';
    await endTurn(state, hooks);
    $('endTurn').textContent = 'End season';
    busy = false; save(state); render(); checkOver();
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
    hooks, march, select, endSeason, get state() { return state; },
  };
}
