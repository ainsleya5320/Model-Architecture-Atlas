// The campaign screen: map, town panel, diplomacy and the prompts around a battle. Plain DOM and SVG.
import { PHONE, say, upright } from '../phone.js';
import { voice } from '../game/voice.js';
import { films } from '../game/films.js';
const herded = (units) => units.some((u) => UNITS[u.kind].role === 'beasts');
const PAINTED = import.meta.glob('../assets/events/*.webp', { query: '?url', import: 'default', eager: true });
import { describe, settle } from './affairs.js';
import mapUrl from '../assets/land_ground.webp?url';
import { settings } from '../settings.js';
import { QUIRKS, the, verb, MAP, TOWNS, NEIGHBOURS, FACTIONS, UNITS, BUILDINGS, TAXES, STACK_LIMIT, WIN_CITIES, TOWNS_OF, mostOf, PLAYER, REBELS, WAYPOINTS, NODE_COUNT, buildCost, buildTurns, routeBetween, isTown, waypoint, nodeXY, nodeName, linkPath, PROVINCES, WILDS } from './data.js';
import { pic, loadPics } from './pics.js';
import { cardOf, faceOf, townOf, workOf, gearOf, sizeOf } from './thumbs.js';
import { loadTerritory, provinceAt, tint } from './territory.js';
import { createMapView, outline } from './mapview.js';
import * as R from './rules.js';
import { weigh, inShort } from './orders.js';
import * as C from '../career/career.js';
import * as H from './hero.js';
import * as T from './treaty.js';
import { TRAITS, starsIn } from './traits.js';
import { march as marchArmy, marchToward, attackHere, engage, endTurn } from './ai.js';

const SVG = 'http://www.w3.org/2000/svg';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FAST = new URLSearchParams(location.search).has('fast');
const plural = (n, word) => `${n.toLocaleString('en')} ${n === 1 ? word : word === 'man' ? 'men' : word === 'march' ? 'marches' : word + 's'}`;
const orderWord = (o) => (o >= 75 ? 'content' : o >= 50 ? 'calm' : o >= 30 ? 'restless' : 'riotous');
const REL = { war: 'At war', peace: 'At peace', ally: 'Allied' };
const chip = (f) => `<span class="chip" style="--c:${FACTIONS[f].colour}">${FACTIONS[f].name}</span>`;
const men = (units) => units.reduce((s, u) => s + u.men, 0);
const stars = (g) => `<span class="stars" title="Command: ${g.cmd} of 5">${'★'.repeat(g.cmd)}</span>`;
/** A small picture: a commander's face, a town as it stands, a building. */
const face = (g, f, big = '') => `<img class="face ${big}" style="--c:${FACTIONS[f].colour}" src="${pic('portraits', faceOf(g, f))}" alt="">`;
const townPic = (t, i) => pic('towns', townOf(FACTIONS[t.origin ?? TOWNS[i].owner].culture, sizeOf(t.pop), t.b.walls));
const workPic = (t, i, key) => `<img class="wpic" src="${pic('works', workOf(key, FACTIONS[t.origin ?? TOWNS[i].owner].culture))}" alt="">`;
const troopPic = (kind, f) => `<img class="tpic" style="--c:${FACTIONS[f].colour}" src="${pic('cards', cardOf(kind, f))}" alt="">`;
/** The ways of looking at the map. */
const MODES = { land: ['Land', 'The lie of the land, with a light wash of each power’s colour'], powers: ['Powers', 'Who holds what'], relations: ['Relations', 'Yours in gold, allies green, enemies red, the rest grey'] };
/** A general's traits, as small labels that say what they do. */
const traits = (g) => (g.traits || []).map((k) => `<span class="trait ${TRAITS[k].tone}" title="${TRAITS[k].text}">${TRAITS[k].name}</span>`).join('');
const seasons = (n) => (n === 1 ? 'one more season' : `${n} more seasons`);
const inSeasons = (n) => (n <= 1 ? 'this season' : n === 2 ? 'next season' : `in ${n - 1} seasons' time`);
const placeName = (n) => (isTown(n) ? TOWNS[n].name : nodeName(n));
const atPlace = (n) => (isTown(n) ? `before ${TOWNS[n].name}` : `on ${nodeName(n)}`);
/** What a marching order to a place is called, by what entering it means; and which of them mean a fight. */
const ORDER = { move: 'March', home: 'March', guest: 'March', join: 'Reinforce', field: 'Attack', relief: 'Relieve', take: 'Take', assault: 'Attack', invest: 'Besiege', peace: 'War…', help: 'Join', near: 'Stand by' };
const LONG = { move: 'March here', home: 'March here', guest: 'Camp by your ally\'s walls', join: 'Reinforce the siege', field: 'Attack this army', relief: 'Break the siege', take: 'Walk in', assault: 'Attack', invest: 'Lay siege', peace: 'Declare war and march', help: 'Join your ally\'s siege', near: 'Camp nearby and wait' };
const FRIENDLY = { help: true, near: true, guest: true, move: true, home: true, join: true };
/** How many marches a road or sea lane between two towns takes. */
const stages = (a, b) => { const r = routeBetween(a, b); return r.sea ? 2 : 1 + WAYPOINTS.filter((w) => w.a === r.a && w.b === r.b).length; };

export function createCampaignUI({ root, fight, save, onMenu, life = () => null }) {
  root.innerHTML = `
    <div id="map"><canvas id="land"></canvas><svg id="mapSvg"></svg><p id="unrolling">Unrolling the map…</p></div>
    <div id="topbar"></div>
    <div id="side"></div>
    <div id="mini"><p class="where"></p><div class="frame"><canvas width="440" height="320"></canvas><i></i></div><div class="modes"></div></div>
    <div id="log"></div>
    <div id="way" hidden></div>
    <div id="toast"></div>
    <button id="endTurn">End season</button>
    ${PHONE ? '<div id="dock"><button data-act="dock" data-k="mini">Map</button><button data-act="dock" data-k="log">News</button></div><button id="tuck" data-act="tuck" aria-label="Open or close the panel"></button>' : ''}
    <div id="modal" hidden></div>`;
  const $ = (id) => root.querySelector('#' + id);
  const mapEl = $('map'), svg = $('mapSvg'), side = $('side'), modalEl = $('modal'), miniEl = $('mini'), powersEl = document.createElement('canvas'), small = new Image(); small.src = mapUrl;
  let mode = 'land', tinted = '', over = -1; // how the map is looked at, what its colours were last made from, the territory under the pointer
  try { if (MODES[localStorage.getItem('aquila.map')]) mode = localStorage.getItem('aquila.map'); } catch { /* no storage: the land it is */ }
  // sel: the town in the side panel; armySel: the army in it (one or the other). src: whose units the marching orders are for,
  // { town } or { army }; picked: which of its units are ticked; ways: where those units can get to this season.
  // far: the places beyond this season's reach that the ticked units could still march to, each with its plan.
  // threats: for each of the player's towns, who could be at its gates within a season.
  let state = null, sel = -1, armySel = -1, src = null, picked = new Set(), ways = new Map(), far = new Map(), threats = new Map(), busy = false;
  // tab: what the panel of a town of the player's shows; fresh: the news that came in when the season last turned, and what the treasury held before; folded: whether the news is rolled up
  // aim: the place under the pointer that the ticked units could march to; plan: what going there (or to the town in the panel) would mean
  let aim = -1, plan = null, shut = null, wayPins = [];
  let tab = 'troops', fresh = null, folded = false;

  // ---------- on a phone: the panel slides away, and the small map and the news are behind buttons ----------
  let shut0 = false; // the panel is out of the way
  /** What of the map lies under the panel: so much on the right, or (upright) at the foot. */
  const gutter = () => (!PHONE ? { r: 348, b: 0 } : shut0 ? { r: 0, b: 0 } : upright() ? { r: 0, b: Math.round(root.clientHeight * 0.46) } : { r: Math.min(312, Math.round(root.clientWidth * 0.42)), b: 0 });
  /** The place on the map to look at so that a point of it stands in the middle of what can be seen. */
  const clear = (x, z, k) => { const g = gutter(); return [x + g.r / 2 / k, z + g.b / 2 / k]; };
  function tuck(on) { if (!PHONE) return; shut0 = on; fit(); }
  function fit() { if (!PHONE) return; const g = gutter(); const bar = root.querySelector('#topbar'); if (bar && !bar.classList.contains('open')) root.style.setProperty('--th', `${bar.offsetHeight}px`); root.style.setProperty('--gr', `${g.r}px`); root.style.setProperty('--gb', `${g.b}px`); root.classList.toggle('shut', shut0); if (view) { view.foot = Math.max(240, g.b); if (state) layout(); } }
  function dock(k) { if (PHONE) root.dataset.dock = k && root.dataset.dock !== k ? k : ''; }

  // ---------- map view ----------
  // The land itself is drawn by mapview.js; what is written on it (names, numbers) lies over it and is moved along with it.
  let view = null, wish = null, marks = [], people = [];
  const showing = () => !root.hidden && !document.hidden;
  function centreOn(i, k) {
    const p = nodeXY(i); if (!view) { wish = { x: p.x, z: p.y, k }; return; }
    k ??= Math.max(view.view.k, view.least); view.set(...clear(p.x, p.y, k), k); // (clear of the panel)
  }
  const glide = (i) => { // to a place not far off the map slides, so that one sees which way it lies
    if (!view || FAST) return centreOn(i);
    const k = view.view.k, p = nodeXY(i), x0 = view.view.x, z0 = view.view.z, [x1, z1] = clear(p.x, p.y, k), far = Math.hypot(x1 - x0, z1 - z0) * k; if (far > 2600 || far < 4) return centreOn(i);
    const t0 = performance.now(), ms = 260 + far * 0.18, mine = (gliding = {}); const step = () => { if (mine !== gliding) return; const t = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - t) ** 3; view.set(x0 + (x1 - x0) * e, z0 + (z1 - z0) * e); if (t < 1) requestAnimationFrame(step); }; step();
  };
  let gliding = null, drag = null, pinch = null; const fingers = new Map();
  const spotOf = (e) => { const b = mapEl.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const span = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };
  if (PHONE) { // two fingers: nearer and farther, about the point between them
    mapEl.addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, spotOf(e)); if (fingers.size === 2 && view) { const s = span(); drag = null; pinch = { p: view.flat(s.x, s.y), d: s.d, k: view.view.k }; } });
    mapEl.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, spotOf(e)); if (pinch && fingers.size === 2) { const s = span(); view.hold(pinch.p, s.x, s.y, (pinch.k * s.d) / pinch.d); pinch.p = view.flat(s.x, s.y); } });
    const off = (e) => { if (!fingers.delete(e.pointerId) || !pinch) return; if (fingers.size === 1) { const [[x, y]] = fingers.values(), b = mapEl.getBoundingClientRect(); drag = { x: x + b.left, y: y + b.top, p: view.flat(x, y), moved: true }; } if (fingers.size < 2) pinch = null; };
    for (const k of ['pointerup', 'pointercancel']) mapEl.addEventListener(k, (e) => { if (k === 'pointercancel') drag = null; setTimeout(off, 0, e); });
  }
  mapEl.addEventListener('pointerdown', (e) => { gliding = null; if (fingers.size > 1) return; if (e.button === 0 && view) { const [x, y] = spotOf(e); drag = { x: e.clientX, y: e.clientY, p: view.flat(x, y), moved: false }; mapEl.setPointerCapture(e.pointerId); } });
  mapEl.addEventListener('pointermove', (e) => {
    if (PHONE && (pinch || !drag)) return;
    if (!drag) return hover(e);
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > (PHONE ? 11 : 5)) drag.moved = true;
    if (drag.moved) { const [x, y] = spotOf(e); view.hold(drag.p, x, y); drag.p = view.flat(x, y); }
  });
  // ---------- territories and the small map ----------
  const groundAt = (e) => { if (!view) return -1; const p = view.pick(...spotOf(e)); return provinceAt(p.x, p.z); };
  function hover(e) {
    if (!state) return;
    const t = e ? groundAt(e) : -1, h = e && src && !busy ? hitAt(e).node : -1, n = h >= 0 ? h : t < WILDS ? t : -1, to = src && !busy && (ways.has(n) || far.has(n)) ? n : -1;
    if (to !== aim) { aim = to; findPlan(); if (t === over) { drawSigns(); layout(); } }
    if (t === over) return;
    over = t; drawSigns(); caption(); layout();
  }
  mapEl.addEventListener('pointerleave', () => { if (!drag && !PHONE) hover(null); });
  /** The line over the small map: the territory under the pointer, or else the one being looked at. */
  function caption() {
    const t = over >= 0 ? over : sel, w = miniEl.querySelector('.where');
    w.innerHTML = t < 0 ? say('Click any land to open its town', 'Tap any land to open its town') : t === WILDS ? 'Beyond the known world' : `<i class="dotc" style="background:${FACTIONS[state.towns[t].owner].colour}"></i><b>${TOWNS[t].name}</b> ${PROVINCES[TOWNS[t].prov]}`;
  }
  function renderMini() {
    const g = miniEl.querySelector('canvas').getContext('2d'), k = 440 / MAP.w;
    g.clearRect(0, 0, 440, 320); if (small.complete && small.naturalWidth) g.drawImage(small, 0, 0, 440, 320);
    g.fillStyle = 'rgba(12, 14, 16, 0.42)'; g.fillRect(0, 0, 440, 320);
    if (powersEl.width) g.drawImage(powersEl, 0, 0, 440, 320);
    const dot = (x, y, r, fill, edge = '#15110c') => { g.beginPath(); g.arc(x * k, y * k, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.6; g.strokeStyle = edge; g.stroke(); };
    TOWNS.forEach((t, i) => dot(t.x, t.y, i === sel ? 7 : t.chief ? 4 : 2.2, i === sel ? '#ffe6a6' : '#efe6cf'));
    for (const a of state.armies) { const p = nodeXY(a.at), x = p.x * k + (isTown(a.at) ? -9 : 0), y = p.y * k; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y + 4); g.lineTo(x - 6, y + 4); g.closePath(); g.fillStyle = FACTIONS[a.f].colour; g.fill(); g.lineWidth = 2; g.strokeStyle = a.f === PLAYER ? '#ffe6a6' : '#f4ecd8'; g.stroke(); }
    miniEl.querySelector('.modes').innerHTML = Object.entries(MODES).map(([m, [name, text]]) => `<button data-act="mode" data-k="${m}" class="${m === mode ? 'on' : ''}" title="${text} (M for the next)">${name}</button>`).join('');
    caption();
  }
  small.decode?.().then(() => { if (state && !root.hidden) renderMini(); }).catch(() => {});
  /** Colours the land again, if anything its colours go by has changed. */
  function renderTint() {
    const key = mode + state.towns.map((t) => t.owner).join('') + JSON.stringify(state.rel) + state.armies.filter((a) => a.f === PLAYER).map((a) => a.at).join();
    root.dataset.map = mode;
    if (key === tinted || !view) return;
    if (tint(powersEl, state, 'powers')) { tinted = key; view.paint(state, mode); }
  }
  function setMode(m) { mode = m; try { localStorage.setItem('aquila.map', m); } catch { /* it will be forgotten, no more */ } renderMap(); }
  { // a click or a drag on the small map moves the large one
    const frame = miniEl.querySelector('.frame'), go = (e) => { if (!view) return; gliding = null; const b = frame.getBoundingClientRect(); view.set(...clear(((e.clientX - b.left) / b.width) * MAP.w, ((e.clientY - b.top) / b.height) * MAP.h, view.view.k)); };
    frame.addEventListener('pointerdown', (e) => { frame.setPointerCapture(e.pointerId); go(e); }); frame.addEventListener('pointermove', (e) => { if (e.buttons & 1) go(e); });
  }
  // the land takes a moment to get ready; until then the rest of the screen can be used
  let making = null;
  const make = () => (making ??= Promise.all([loadTerritory(), createMapView({ canvas: $('land'), low: (new URLSearchParams(location.search).get('q') || settings.quality) === 'low', fast: FAST, onView: () => layout() })]).then(([, v]) => {
    view = v; root.dataset.land = 'in'; v.resize(); if (wish) { v.set(wish.x, wish.z, wish.k ? wish.k * v.least : v.view.k); wish = null; const k = v.view.k; v.set(...clear(v.view.x, v.view.z, k), k); fit(); }
    v.ready.then(() => { root.dataset.men = 'in'; if (!root.hidden) layout(); });
    if (state && !root.hidden) render(); wake();
  }).catch((e) => { console.error('the map could not be drawn', e); $('unrolling').textContent = 'This computer could not draw the map. The panel on the right and the small map still work.'; }));
  const wake = () => { if (!root.hidden) make(); if (!view) return; if (showing()) view.start(); else view.stop(); };
  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['hidden'] }); document.addEventListener('visibilitychange', wake);
  loadPics().then(() => { root.dataset.pics = 'in'; if (state && !root.hidden) render(); });

  const hitAt = (e) => {
    let t = document.elementFromPoint(e.clientX, e.clientY);
    if (PHONE && !t?.closest?.('[data-army], [data-node]')) for (let i = 0; i < 16; i++) { // a finger is broad: what is nearly under it will do
      const r = i < 8 ? 11 : 20, q = document.elementFromPoint(e.clientX + r * Math.cos(i * Math.PI / 4), e.clientY + r * Math.sin(i * Math.PI / 4)); if (q?.closest?.('[data-army], [data-node]')) { t = q; break; }
    }
    const a = t?.closest?.('[data-army]'), g = t?.closest?.('[data-node]');
    const army = a ? +a.dataset.army : -1;
    return { army, node: g ? +g.dataset.node : army >= 0 ? R.armyById(state, army)?.at ?? -1 : -1 };
  };
  mapEl.addEventListener('pointerup', (e) => {
    const d = drag; drag = null;
    if (!d || d.moved || busy) return;
    const h = hitAt(e); if (PHONE) dock(null);
    if (PHONE && h.army < 0 && h.node >= 0 && !isTown(h.node) && h.node !== aim) { if (ways.has(h.node) || far.has(h.node)) { aim = h.node; findPlan(); drawSigns(); layout(); } return; } // (the first tap shows what the march would mean, the second gives the order)
    if (h.army >= 0) selectArmy(h.army);
    else if (h.node >= 0 && !isTown(h.node)) { if (ways.has(h.node)) marchTo(h.node); else if (far.has(h.node)) marchFar(h.node); }
    else if (h.node >= 0) select(h.node);
    else { const t = groundAt(e); select(t < WILDS ? t : -1); } // the ground of a territory stands for its town
    if (PHONE && view) { const n = sel >= 0 ? sel : armySel >= 0 ? R.armyById(state, armySel)?.at ?? -1 : -1; if (n >= 0) { const p = nodeXY(n), q = view.project(p.x, p.y), g = gutter(); if (q.x > view.width - g.r - 40 || q.y > view.height - g.b - 50 || q.x < 30 || q.y < 80) glide(n); } } // (the panel must not come down on what it is about)
  });
  mapEl.addEventListener('contextmenu', (e) => {
    e.preventDefault(); if (busy || !state) return;
    const h = hitAt(e), t = h.node < 0 ? groundAt(e) : -1, n = h.node >= 0 ? h.node : t < WILDS ? t : -1;
    if (n < 0) return;
    if (ways.has(n)) marchTo(n); else if (far.has(n)) marchFar(n);
  });
  mapEl.addEventListener('wheel', (e) => {
    e.preventDefault(); if (!view) return; gliding = null;
    const [x, y] = spotOf(e), p = view.flat(x, y); view.hold(p, x, y, view.view.k * Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.0016));
  }, { passive: false });
  window.addEventListener('resize', () => { if (!root.hidden) { view?.resize(); fit(); } });

  const el = (name, attrs, parent = svg) => { const n = document.createElementNS(SVG, name); for (const k in attrs) n.setAttribute(k, attrs[k]); parent.appendChild(n); return n; };
  // ---------- whose orders ----------
  const srcAt = () => (src.town !== undefined ? src.town : R.armyById(state, src.army)?.at ?? -1);
  /** The ticked units that can still march: from a free garrison of the player's, or from one of the player's armies. */
  function movers() {
    if (!src) return [];
    const town = src.town !== undefined ? state.towns[src.town] : null, army = town ? null : R.armyById(state, src.army);
    if (town ? town.owner !== PLAYER || town.siege : !army || army.f !== PLAYER) return [];
    return (town || army).units.filter((u) => picked.has(u.id) && u.mp > 0);
  }
  function findWays() {
    const m = movers(), at = m.length ? srcAt() : -1;
    ways = m.length ? R.reach(state, PLAYER, at, R.marchesLeft(m), m.length) : new Map();
    far = new Map();
    if (m.length) for (let n = 0; n < NODE_COUNT; n++) {
      if (n === at || ways.has(n)) continue;
      const plan = R.marchPlan(state, PLAYER, m, at, n);
      if (plan && !(plan.hostile && plan.route.path.length < 2)) far.set(n, plan);
    }
    threats = new Map();
    state.towns.forEach((t, i) => { if (t.owner === PLAYER) { const th = R.threatsTo(state, i); if (th.length) threats.set(i, th); } });
  }
  /** What marching to the place under the pointer would mean, or else to the town or army in the panel. */
  function findPlan() {
    const shown = sel >= 0 ? sel : armySel >= 0 ? R.armyById(state, armySel)?.at ?? -1 : -1, n = aim >= 0 ? aim : shown, m = movers(), way = ways.get(n) || far.get(n);
    plan = m.length && way && n !== srcAt() ? { to: n, ...weigh(state, src, m, n, way) } : null;
    for (const p of wayPins) p.g.remove(); wayPins = [];
    const strip = $('way'); strip.hidden = !(plan && aim >= 0 && aim !== sel);
    shut = !plan && m.length && aim < 0 && sel >= 0 && sel !== srcAt() ? R.barrier(state, PLAYER, srcAt(), sel) : null;
    if (!plan) return;
    // a number at each halt: the season they would be there
    for (const x of plan.stops) { const p = nodeXY(x.n), g = el('g', { class: 'stage' + (x.n === plan.to && plan.hostile ? ' war' : '') }); el('circle', { r: 9 }, g); el('text', { y: 3.8 }, g).textContent = x.season; wayPins.push({ g, x: p.x, z: p.y, up: isTown(x.n) ? view?.townRadius(x.n, sizeAt(x.n)) || 0 : 0 }); }
    if (!strip.hidden) strip.innerHTML = `<p><b>${ORDER[plan.kind] === 'March' ? 'To' : ORDER[plan.kind].replace('…', '') + ':'} ${placeName(plan.to)}</b> · ${when(plan)}</p>${inShort(plan).map((t) => `<p class="${plan.gives.concat(plan.finds).find((x) => x.text === t)?.bad ? 'bad' : ''}">${t}.</p>`).join('')}<p class="hint">${PHONE ? '' : isTown(plan.to) ? 'Click to weigh it up · right-click to march' : 'Click to march'}</p>${PHONE ? `<div class="btns"><button data-act="goAim" class="primary">${ORDER[plan.kind]}</button><button data-act="noAim">Not there</button></div>` : ''}`;
  }
  const when = (w) => `${w.seasons === 1 ? (w.hostile && w.stops.every((x) => x.n !== w.to) ? 'at its gates this season' : 'this season') : `${w.hostile ? 'at its gates' : 'there'} in ${plural(w.seasons, 'season')}, ${R.dateOf(w.arrives)}`}`;
  /** The road an army will take from where it stands, as points on the map. */
  const planLine = (from, path) => { const pts = []; let p = from; for (const n of path) { pts.push(...linkPath(p, n)); p = n; } return pts; };

  const flatten = (pts) => pts.flatMap((p) => [p.x, p.y]);
  const sizeAt = (i) => (TOWNS[i].chief ? sizeOf(state.towns[i].pop) : 0);
  /** What is drawn upon the ground: orders, reach, siege lines, the territory looked at. */
  function drawSigns() {
    if (!view || !state) return;
    const own = [1, 0.72, 0.28], foe = [0.95, 0.16, 0.07], cold = [0.75, 0.75, 0.72], hue = (kind) => (FRIENDLY[kind] ? own : kind === 'peace' ? cold : foe), lin = (f, a) => { const c = parseInt(FACTIONS[f].colour.slice(1), 16); return [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((v) => Math.min(1, v ** 2.2 * 1.4)).concat(a); };
    view.setSigns((s) => {
      if (over >= 0 && over < WILDS && over !== sel) outline(s, state, over, [1, 0.94, 0.78, 0.4], 4);
      if (sel >= 0) outline(s, state, sel, [1, 0.70, 0.26, 0.95], 9);
      // brighter, the stages a march could cover this season
      const live = new Set(), at = ways.size ? srcAt() : -1; for (const w of ways.values()) { let p = at; for (const n of w.path) { live.add(p < n ? p + ':' + n : n + ':' + p); p = n; } }
      for (const k of live) { const [a, b] = k.split(':').map(Number); const pts = flatten(linkPath(a, b)); s.add(pts, [0.05, 0.03, 0.01, 0.6], 3.2); s.add(pts, [...own, 0.95], 1.7); }
      // the standing orders of the player's armies: the road still ahead of each
      for (const a of state.armies) {
        if (a.f !== PLAYER || a.goal === undefined) continue;
        const route = R.routeTo(state, PLAYER, a.at, a.goal); if (!route?.path.length) continue;
        s.add(flatten(planLine(a.at, route.path)), [1, 0.88, 0.55, a.id === armySel ? 1 : 0.7], a.id === armySel ? 2.4 : 1.7, { style: 'march' });
      }
      // the way to the place being weighed up, over everything else; or the road there that is shut, and by whom
      if (shut?.blocks.length) { s.add(flatten(planLine(srcAt(), shut.path)), [0.1, 0.08, 0.07, 0.9], 3.4); s.add(flatten(planLine(srcAt(), shut.path)), [0.75, 0.7, 0.62, 0.9], 1.8, { style: 'dash' }); for (const b of shut.blocks) { const p = nodeXY(b.n); s.ring(p.x, p.y, isTown(b.n) ? view.townRadius(b.n, sizeAt(b.n)) + 1.6 : 3, b.kind === 'peace' ? [...cold, 0.95] : [...foe, 0.95], 6, { style: 'glow' }); } }
      if (plan) { const pts = flatten(planLine(plan.from, plan.path)), hot = plan.hostile ? [1, 0.36, 0.16, 1] : [1, 0.93, 0.62, 1]; s.add(pts, [0.03, 0.02, 0.01, 0.85], 5.2); s.add(pts, hot, 3.2, { style: 'march' }); for (const x of plan.stops) { const p = nodeXY(x.n); if (!isTown(x.n)) s.ring(p.x, p.y, 2.8, hot, 2); } }
      for (const w of WAYPOINTS) { const way = ways.get(w.id); if (way) { s.ring(w.x, w.y, 2.6, [...hue(way.kind), 0.9], 5, { style: 'glow' }); } else if (far.has(w.id)) s.ring(w.x, w.y, 1.5, [1, 0.8, 0.45, 0.65], 1.1); }
      TOWNS.forEach((t, i) => {
        const rad = view.townRadius(i, sizeAt(i)), siege = state.towns[i].siege;
        if (ways.has(i)) s.ring(t.x, t.y, rad + 1.6, [...hue(ways.get(i).kind), 0.95], 7, { style: 'glow' });
        else if (i === sel) s.ring(t.x, t.y, rad + 1.3, [1, 0.82, 0.45, 0.9], 5, { style: 'glow' });
        if (siege) { s.ring(t.x, t.y, rad + 2.4, [0.03, 0.02, 0.01, 0.8], 3.4, { style: 'dash' }); s.ring(t.x, t.y, rad + 2.4, lin(siege.by, 1), 2.2, { style: 'dash' }); }
      });
      for (const a of state.armies) if (a.id === armySel) { const p = place(a); s.ring(p.x, p.z, view.figureScale() * 1.9, [1, 0.8, 0.4, 1], 4.5, { style: 'glow' }); }
      for (const a of state.armies) { const p = place(a); s.ring(p.x, p.z, view.figureScale() * 1.5, lin(a.f, 0.9), 2.2); }
    }, !!plan || ways.size > 0 || sel >= 0 || armySel >= 0 || state.armies.some((a) => a.f === PLAYER && a.goal !== undefined));
  }
  /** Where an army's men stand: on the road, or beside the town they are before, on whichever side is dry. */
  const DRY = [[-1, 0.25], [1, 0.25], [-0.6, 0.85], [0.6, 0.85], [-0.75, -0.65], [0.75, -0.65]];
  function place(a) {
    const p = nodeXY(a.at), S = view.figureScale(), k = state.armies.filter((b) => b.at === a.at && b.id < a.id).length;
    if (!isTown(a.at)) return { x: p.x + k * S * 3.4, z: p.y };
    const d = view.townRadius(a.at, sizeAt(a.at)) + S * 2.3; let left = k;
    for (const pass of [true, false]) for (const [u, v] of DRY) { const x = p.x + u * d, z = p.y + v * d; if (pass && provinceAt(x, z) < 0) continue; if (left-- <= 0) return { x, z }; }
    return { x: p.x - d, z: p.y };
  }
  let zoomed = 0;
  /** Everything written on the map is put where the land beneath it now is; names that would run into each other give way, the lesser to the greater. */
  function layout() {
    if (!view || !state || root.hidden) return;
    const G = gutter(), k = view.view.k, ls = Math.max(0.92, Math.min(1.3, 0.86 + k * 0.045)), W2 = view.width, H2 = view.height, used = [];
    if (Math.abs(k - zoomed) > 0.05 * k) { zoomed = k; drawSigns(); sendMen(); } // (rings and men keep their size on the screen)
    const squash = Math.sin(view.camera.rotation.x * -1), take = (x, y, w, h) => { const b = [x - w / 2, y, x + w / 2, y + h]; if (used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) return false; used.push(b); return true; };
    for (const m of people) { if (afield.length && afoot(m.a)) { m.g.style.display = 'none'; continue; } const p = m.at(), q = view.project(p.x, p.z), S = view.figureScale() * k, on = q.x > -60 && q.x < W2 - G.r + 8 && q.y > -80 && q.y < H2 - G.b + 80; m.g.style.display = on ? '' : 'none'; if (!on) continue; m.g.setAttribute('transform', `translate(${q.x.toFixed(1)},${q.y.toFixed(1)})`); m.hit.setAttribute('x', -S * 1.5); m.hit.setAttribute('width', S * 3); m.hit.setAttribute('y', -S * 2.7); m.hit.setAttribute('height', S * 3.4); m.tag.setAttribute('transform', `translate(0,${(S * 0.95 + 4).toFixed(1)}) scale(${ls})`); take(q.x, q.y + S * 0.9, 34 * ls, 18 * ls); }
    for (const m of marks) {
      const q = view.project(m.x, m.z), on = q.x > -90 && q.x < W2 - G.r + 18 && q.y > -60 && q.y < H2 - G.b + 60; m.g.style.display = on ? '' : 'none'; if (!on) continue;
      m.g.setAttribute('transform', `translate(${q.x.toFixed(1)},${q.y.toFixed(1)})`);
      if (m.halt) continue;
      const rad = view.townRadius(m.i, m.size) * k, ry = rad * squash, y = ry + 5; m.hit.setAttribute('rx', rad + 3); m.hit.setAttribute('ry', ry + 4); m.above?.setAttribute('transform', `translate(0,${(-ry - 12).toFixed(1)}) scale(${ls})`);
      const s = ls * (m.chief ? 1 : 0.88), must = m.i === sel || m.i === over || m.vital, free = take(q.x, q.y + y, m.wide * s + 4, 19 * s); m.tag.style.display = m.i === over || free || (must && m.i === sel) ? '' : 'none'; m.tag.setAttribute('transform', `translate(0,${y.toFixed(1)}) scale(${s})`);
    }
    for (const p of wayPins) { const q = view.project(p.x, p.z); p.g.setAttribute('transform', `translate(${q.x.toFixed(1)},${(q.y - (p.up ? p.up * k * squash + 14 : 0)).toFixed(1)}) scale(${ls})`); }
    // what part of the map is in sight, on the small one
    const c = 220 / MAP.w, a = view.flat(0, H2 - G.b), b = view.flat(W2 - G.r, 0), box = miniEl.querySelector('.frame i').style, x0 = view.view.x - W2 / 2 / k; box.left = x0 * c + 'px'; box.top = b.z * c + 'px'; box.width = ((W2 - G.r) / k) * c + 'px'; box.height = (a.z - b.z) * c + 'px';
  }
  let afield = []; // armies on the march, while they are shown
  const afoot = (a) => afield.some((m) => m.from === a.id || (a.f === m.f && a.at === m.to && !m.there.has(a.id))); // shown on its way, and so not yet where it is going
  const YAW = 0.35;
  /** Tells the map which men to stand where. */
  function sendMen() {
    if (!view || !state) return;
    const list = []; for (const a of state.armies) { if (afoot(a)) continue; const p = place(a); list.push({ id: a.id, f: a.f, led: !!R.generalIn(a.units), n: a.units.length, beasts: herded(a.units), x: p.x, z: p.z, yaw: p.x > nodeXY(a.at).x ? -YAW : YAW, camp: isTown(a.at) && state.towns[a.at].siege?.by === a.f ? TOWNS[a.at] : null }); }
    list.push(...afield); view.setArmies(list);
  }

  function renderMap() {
    renderTint(); renderMini(); if (!view) return;
    svg.textContent = ''; marks = []; people = []; view.season(state.turn % 4);
    view.setTowns(state.towns.map((t, i) => ({ i, culture: FACTIONS[t.origin ?? TOWNS[i].owner].culture, size: sizeAt(i), walls: t.b.walls })));
    for (const w of WAYPOINTS) {
      const way = ways.get(w.id), plan = way ? null : far.get(w.id); if (!way && !plan) continue;
      const g = el('g', { 'data-node': w.id, class: 'halt' + (way ? ' open' : ' far') }); el('circle', { r: 15, class: 'hit' }, g);
      if (plan) el('title', {}, g).textContent = `March here: ${plural(plan.seasons, 'season')}`;
      marks.push({ g, x: w.x, z: w.y, halt: true });
    }
    // the places the player's armies are bound for
    for (const a of state.armies) if (a.f === PLAYER && a.goal !== undefined) { const p = nodeXY(a.goal), g = el('g', { class: 'goal' }); el('path', { d: 'M0,0 V-26 M0,-26 l14,5 l-14,5' }, g); marks.push({ g, x: p.x, z: p.y, halt: true }); }
    // chief cities are written first, so that where there is not room for all the lesser towns go without
    const order = TOWNS.map((_, i) => i).sort((a, b) => (b === sel) - (a === sel) || (state.towns[b].owner === PLAYER) - (state.towns[a].owner === PLAYER) || TOWNS[b].chief - TOWNS[a].chief), groups = [];
    for (const i of order) {
      const t = TOWNS[i], town = state.towns[i], f = FACTIONS[town.owner], th = threats.get(i), size = sizeAt(i), capital = f.capital === i && town.owner === t.owner;
      const g = document.createElementNS(SVG, 'g'); g.setAttribute('data-town', i); g.setAttribute('data-node', i); g.setAttribute('class', 'town' + (i === sel ? ' sel' : '') + (t.chief ? ' chief' : '')); groups.push(g);
      const hit = el('ellipse', { rx: 20, ry: 14, class: 'hit' }, g), n = town.units.length, name = (capital ? '★ ' : '') + t.name, w = name.length * (t.chief ? 7.3 : 6.7) + 14, flag = 19, wide = w + flag;
      // the plate: whose it is and how many units hold it, then its name
      const tag = el('g', { class: 'plate', transform: 'translate(0,20)' }, g), x0 = -wide / 2;
      el('rect', { x: x0, y: 0, width: wide, height: 17, rx: 1.5, class: 'back' }, tag); el('path', { d: `M${x0},0 h${flag} v17 h${-flag} Z`, fill: f.colour, class: 'flag' }, tag);
      el('text', { x: x0 + flag / 2, y: 12.4, class: 'num' }, tag).textContent = n || '–'; el('text', { x: x0 + flag + w / 2, y: 12.2, class: 'name' + (t.chief ? ' great' : '') }, tag).textContent = name;
      el('rect', { x: x0, y: 0, width: wide, height: 17, class: 'grab' }, tag);
      const alarm = town.owner === PLAYER && (town.siege || R.townOrder(state, i) < 30), above = alarm || (th && !town.siege) ? el('g', {}, g) : null;
      if (alarm) el('text', { x: 0, y: 6, class: 'warn' }, above).textContent = '!';
      else if (above) el('path', { d: 'M-8,-6 L8,8 M8,-6 L-8,8 M-7.6,4.4 l4,4 M7.6,4.4 l-4,4', class: 'threat' }, above); // crossed swords
      const plan = far.get(i);
      el('title', {}, g).textContent = `${t.name}, ${PROVINCES[t.prov]} · ${f.name} · ${n ? plural(n, 'unit') + ', ' + plural(men(town.units), 'man') : 'no garrison'}${town.siege ? ' · under siege' : ''}${th && !town.siege ? ` · ${th.length === 1 ? 'an enemy force' : th.length + ' enemy forces'} within a season's march` : ''}${plan ? ` · ${plural(plan.seasons, 'season')}' march${plan.hostile ? ' to its gates' : ''}` : ''}`;
      marks.push({ g, i, x: t.x, z: t.y, size, chief: t.chief, hit, tag, above, wide, vital: town.owner === PLAYER });
    }
    groups.reverse().forEach((g) => svg.appendChild(g)); // (and those written first lie uppermost)
    for (const a of state.armies) {
      const mine = a.f === PLAYER, led = R.generalIn(a.units), full = a.units.reduce((s, u) => s + UNITS[u.kind].men, 0);
      const g = el('g', { 'data-army': a.id, class: 'army' + (a.id === armySel ? ' sel' : '') + (mine && R.marchesLeft(a.units) < 1 ? ' spent' : '') }), hit = el('rect', { class: 'hit' }, g), tag = el('g', { class: 'tag' }, g);
      // how many units, a star if a general leads them, and how nearly up to strength they are
      el('rect', { x: -15, y: 0, width: 30, height: 13, fill: FACTIONS[a.f].colour, class: 'flag' }, tag); el('text', { x: 0, y: 10.4, class: 'count' }, tag).textContent = (led ? '★' : '') + a.units.length;
      el('rect', { x: -15, y: 13, width: 30, height: 3.4, class: 'strength' }, tag); el('rect', { x: -15, y: 13.6, width: (30 * men(a.units)) / full, height: 2.2, class: 'strength on' }, tag);
      el('title', {}, g).textContent = `${led ? (mine ? `The army of ${led.gen.name}` : `${FACTIONS[a.f].name}: the army of ${led.gen.name}`) : mine ? 'Your army' : a.band ? a.band.name : `An army of ${the(a.f)}`} · ${plural(a.units.length, 'unit')}, ${plural(men(a.units), 'man')}${mine ? ` · ${R.marchesLeft(a.units) < 1 ? 'has marched this season' : plural(R.marchesLeft(a.units), 'march') + ' left'}${a.goal !== undefined ? ` · bound for ${placeName(a.goal)}` : ''}` : ''}`;
      people.push({ g, hit, tag, a, at: () => place(a) });
    }
    findPlan();
    view.setSieges(TOWNS.map((_, i) => i).filter((i) => state.towns[i].siege)); drawSigns(); sendMen(); layout();
  }

  /** March men along a path of places. An attack stops short of the last of them. The player's own marches, and those that end at his door, are watched to the end;
   * of the others only those in view are shown, several at a time, and nobody waits for them. */
  async function animateMove({ faction, path, attack: isAttack }) {
    if (root.hidden || FAST || !path || path.length < 2 || !view) return;
    const to = path[path.length - 1], mine = faction === PLAYER || (isTown(to) ? state.towns[to].owner === PLAYER : state.armies.some((a) => a.f === PLAYER && a.at === to));
    const seen = (n) => { const p = nodeXY(n), q = view.project(p.x, p.y); return q.x > -40 && q.x < view.width - 320 && q.y > 20 && q.y < view.height + 40; };
    if (!mine && !path.some(seen)) return;
    const from = state.armies.find((a) => a.f === faction && a.at === path[0]), pts = planLine(path[0], path.slice(1)), at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const len = at[at.length - 1], go = len - (isAttack ? Math.min(len * 0.4, 9) : 0), ms = Math.min(2600, Math.max(420, go * (faction === PLAYER ? 15 : 11)));
    const m = { id: from?.id ?? 900 + faction, from: from?.id ?? -1, to, there: new Set(state.armies.filter((a) => a.at === to).map((a) => a.id)), f: faction, led: !!(from && R.generalIn(from.units)), n: from ? from.units.length : 6, beasts: !!from && herded(from.units), x: pts[0].x, z: pts[0].y, yaw: 0, walk: true };
    afield.push(m); renderMap();
    const t0 = performance.now(), now = state, march = new Promise((done) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / ms), d = go * (t < 0.5 ? 0.12 * t + 1.76 * t * t : 1 - 0.12 * (1 - t) - 1.76 * (1 - t) * (1 - t)); let i = 1; while (i < pts.length - 1 && at[i] < d) i++;
        const f = Math.max(0, Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1))), a = pts[i - 1], b = pts[i], yaw = Math.atan2(b.x - a.x, b.y - a.y); m.x = a.x + (b.x - a.x) * f; m.z = a.y + (b.y - a.y) * f;
        m.yaw = t ? m.yaw + Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)) * 0.2 : yaw;
        if (t < 1 && !root.hidden && state === now) requestAnimationFrame(step); else done();
      }; step();
    }).then(() => { afield = afield.filter((o) => o !== m); if (state === now && !root.hidden) { sendMen(); layout(); } });
    if (mine) await march; else await new Promise((done) => setTimeout(done, 130));
  }

  // ---------- panels ----------
  /** The top of the page in a career: his command, and the way back to his own affairs. */
  function careerTop(l, n, idleA, idleT) {
    const c = state.career, p = c.post && !c.post.rome ? c.post : null, left = p && c.phase === 'rise' ? Math.max(0, p.until - state.turn) : -1;
    $('topbar').innerHTML = `<span class="who">${n || c.place === 'province' ? chip(PLAYER) : C.fullName(c)}</span>
      <span class="date">${R.dateOf(state.turn)}</span>
      ${n ? `<span class="coin" title="The army’s money, voted by the Senate and raised in your towns. Your own purse is another matter. Income ${l.income} · army upkeep ${l.upkeep}">War chest <b>${Math.round(state.treasury[PLAYER])}</b> <i class="${l.net < 0 ? 'neg' : ''}">${l.net >= 0 ? '+' : ''}${l.net} a season</i></span>` : ''}
      ${left >= 0 ? `<span title="Then you go home">Command <b>${left}</b> ${left === 1 ? 'season' : 'seasons'} left</span>` : c.phase === 'war' ? '<span class="senate"><b>Take Rome</b></span>' : ''}
      ${p?.task && c.phase === 'rise' ? `<span class="senate" title="Worth ${p.task.auct} auctoritas and ${p.task.purse} silver">Orders <b>${C.taskText(state)}</b> <i>by ${R.dateOf(p.task.due)}</i></span>` : ''}
      <span class="gap"></span>
      ${idleT ? `<button data-act="nextWork" class="nudge">Idle town <small>${idleT}</small></button>` : ''}${n ? `<button data-act="next" ${idleA ? 'class="nudge" ' : ''}title="Go to the next army without orders (Tab)">Next army${idleA ? ` <small>${idleA}</small>` : ''}</button>` : ''}<button data-act="life" class="nudge" title="Your own affairs (L)">${c.place === 'rome' ? 'Back to Rome' : 'Your career'}</button><button data-act="realm" title="All your towns on one page (R)">Towns</button>${c.phase === 'rise' ? '' : '<button data-act="diplomacy">Diplomacy</button>'}<button data-act="menu">Menu</button>${PHONE ? '<button data-act="more" class="more">More</button>' : ''}`;
  }
  function renderTop() {
    const idleT = busy ? 0 : R.idleTowns(state, PLAYER).length, idleA = busy ? 0 : idleArmies().length;
    const l = R.ledger(state, PLAYER), n = R.townsOf(state, PLAYER).length;
    if (state.career) return careerTop(l, n, idleA, idleT);
    $('topbar').innerHTML = `
      <span class="who">${chip(PLAYER)}</span>
      <span class="date" title="${R.isWinter(state) ? 'Winter: an army left in the open, away from your towns, will lose men before spring, and the sea is full of storms.' : 'A year has four seasons. Winter is hard on armies in the open.'}">${R.dateOf(state.turn)}</span>
      <span class="coin" title="Income ${l.income}${l.admin ? ` · lost to governors and tax farmers ${l.admin}` : ''}${l.waste ? ` · melts away from so large a hoard ${l.waste}` : ''} · army upkeep ${l.upkeep}${l.tribute ? ` · tribute ${l.tribute > 0 ? 'coming in' : 'going out'} ${Math.abs(l.tribute)}` : ''}">Treasury <b>${Math.round(state.treasury[PLAYER])}</b> <i class="${l.net < 0 ? 'neg' : ''}">${l.net >= 0 ? '+' : ''}${l.net} a season</i></span>
      <span title="Hold ${WIN_CITIES} of the ${TOWNS_OF.length} chief cities, one to a province, to win. You hold ${plural(n, 'town')} in all.">Cities <b>${R.citiesOf(state, PLAYER)}</b> / ${WIN_CITIES} <i class="all">${plural(n, 'town')}</i></span>
      ${state.mission ? `<span class="senate" title="Worth ${state.mission.reward} to the war chest">Senate <b>${R.missionText(state)}</b> <i>by ${R.dateOf(state.mission.due)}</i></span>` : ''}
      <span class="gap"></span>
      ${idleT ? `<button data-act="nextWork" class="nudge" title="${plural(idleT, 'town')} building nothing: go to the next">Idle town <small>${idleT}</small></button>` : ''}<button data-act="next" ${idleA ? 'class="nudge" ' : ''}title="Go to the next army without orders (Tab)">Next army${idleA ? ` <small>${idleA}</small>` : ''}</button><button data-act="me" ${state.hero.points ? 'class="nudge" ' : ''}title="${state.hero.points ? 'You have something to learn' : 'What you have learned, and what you carry'} (H)">Yourself${state.hero.points ? ` <small>${state.hero.points}</small>` : ''}</button><button data-act="realm" title="All your towns on one page (R)">Your realm</button><button data-act="diplomacy" title="Treat with the other powers (D)">Diplomacy</button><button data-act="save">Save</button><button data-act="menu">Menu</button>${PHONE ? '<button data-act="more" class="more">More</button>' : ''}`;
  }
  const pips = (n, max) => '<span class="pips">' + '●'.repeat(n) + '○'.repeat(max - n) + '</span>';
  /** One unit as a card: its picture, how many men are left of it, what it has been through. A ticked card is lit. */
  const unitCard = (u, f, pickable, tag = true, lead = null) => {
    const k = UNITS[u.kind], spent = u.mp < 1, on = picked.has(u.id) && !spent, seen = Math.floor(u.xp || 0);
    const tip = [u.merc ? `${u.merc}: ${k.name.toLowerCase()} serving for pay${u.captain ? ` under ${u.captain}. ${QUIRKS[u.quirk].text.replace(/\.$/, '')}` : ''}. Dear to keep, and their losses are not made good` : u.called ? `${u.called}: ${k.name.toLowerCase()}` : k.name, `${u.men} of ${k.men} men`, seen && 'seasoned in battle', u.honours?.length && `honours: ${u.honours.join(', ')}`, u.bare && `lost its standard at ${u.bare}: less heart until it has won again`, u.gen && `${u.gen.name} rides with them`, spent && tag && 'has marched this season'].filter(Boolean).join(' · ');
    return `<label class="urow${spent && tag ? ' moved' : ''}${pickable && !spent ? ' can' : ''}${u.gen ? ' led' : ''}" style="--c:${FACTIONS[f].colour}" title="${tip}">${pickable ? `<input type="checkbox" data-unit="${u.id}" ${on ? 'checked' : ''} ${spent ? 'disabled' : ''}>` : ''}
      <img src="${pic('cards', cardOf(u.kind, f))}" alt=""><span class="marks">${seen ? `<em>${'›'.repeat(seen)}</em>` : ''}${u.honours?.length ? '<em class="honour">✦</em>' : ''}${u.merc ? '<em class="merc">hired</em>' : ''}</span>
      ${u.gen ? `<img class="rides" src="${pic('portraits', faceOf(u.gen, f))}" alt=""><span class="gen">${stars(u.gen)}</span>` : lead ? `<button class="lead" data-act="command" data-i="${u.id}" title="Have ${lead.gen.name} ride with this unit">★</button>` : ''}
      <span class="um">${u.men}</span><span class="bar"><i style="width:${(u.men / k.men) * 100}%"></i></span><span class="un">${k.short}</span></label>`;
  };
  const cards = (units, ...how) => `<div class="cards">${units.map((u) => unitCard(u, ...how)).join('')}</div>`;
  /** A place as a marching order names it, seen from where the marchers stand. */
  function whereLabel(n, from) {
    if (isTown(n)) return TOWNS[n].name;
    const w = waypoint(n), far = from === w.a ? w.b : from === w.b ? w.a : -1;
    if (far < 0) return `Road, ${TOWNS[w.a].name} – ${TOWNS[w.b].name}${w.n > 1 && w.k * 2 !== w.n + 1 ? ` <small>nearer ${TOWNS[w.k * 2 < w.n + 1 ? w.a : w.b].name}</small>` : ''}`;
    return `Road to ${TOWNS[far].name}${w.n > 1 ? ` <small>${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][(from === w.a ? w.k : w.n + 1 - w.k) - 1]} halt</small>` : ''}`;
  }
  /** Everywhere the ticked units can go this season, each with the order that sends them. */
  function ordersHtml() {
    const m = movers();
    if (!m.length) return '';
    const at = srcAt();
    const rows = [...ways].sort((a, b) => a[1].cost - b[1].cost || a[0] - b[0]).map(([n, w]) => {
      const t = isTown(n) ? state.towns[n] : null, lead = t ? FACTIONS[t.owner].colour : '';
      const there = R.armiesAt(state, n).map((a) => `<i class="dotc" style="background:${FACTIONS[a.f].colour}"></i>${a.units.length} in the field`);
      if (t && t.owner !== PLAYER) there.push(`${plural(t.units.length, 'unit')}`);
      return `<div class="road"><button class="row" data-act="look" data-i="${n}"><span>${t ? `<i class="dotc" style="background:${lead}"></i>` : ''}${whereLabel(n, at)}${w.sea ? (R.isWinter(state) ? ' <small class="cold" title="Nearly half of all winter crossings meet storms, and men drown">by winter sea</small>' : ' <small>by sea</small>') : ''}</span><span>${there.length ? there.join(' · ') + ' · ' : ''}${plural(w.cost, 'march')}</span></button><button data-act="march" data-to="${n}" class="${FRIENDLY[w.kind] ? '' : 'attack'}">${ORDER[w.kind]}</button></div>`;
    }).join('');
    return `<h3>Marching orders <small>${plural(m.length, 'unit')} · ${plural(R.marchesLeft(m), 'march')} left</small></h3>${rows || '<p class="hint">There is nowhere these units can go this season.</p>'}${far.size ? `<p class="hint">Further off: ${say('click', 'tap')} any other halt on the map, or open a town and order the march from its panel. The army will keep marching each season until it is there.</p>` : ''}`;
  }
  /** The button that sends the ticked units to the place now in the panel. */
  const marchIn = (n) => {
    const w = ways.get(n), plan = w ? null : far.get(n), m = movers(); if (!m.length || n === srcAt()) return ''; if (!w && !plan) return shutRoad(n);
    const x = weigh(state, src, m, n, w || plan), rows = (l) => l.map((y) => `<li class="${y.bad ? 'bad' : ''}">${y.text}.</li>`).join(''), towns = x.path.filter((q) => isTown(q) && q !== n).map((q) => TOWNS[q].name);
    return `<div class="weigh"><h3>The march <small>${when(x)}</small></h3><p>From ${placeName(x.from)}${towns.length ? ` by ${towns.join(', ')}` : ''}. ${x.seasons > 1 ? 'The numbers on the map show where they halt each season.' : ''}</p>${x.gives.length ? `<h4>What you give up</h4><ul>${rows(x.gives)}</ul>` : ''}${x.finds.length ? `<h4>What they will find</h4><ul>${rows(x.finds)}</ul>` : ''}${marchBtn(n, w, plan)}</div>`;
  };
  /** There is no open road: say what is in the way. */
  const shutRoad = (n) => {
    const b = R.barrier(state, PLAYER, srcAt(), n); if (!b?.blocks.length) return '';
    const rows = b.blocks.slice(0, 4).map(({ n: q, kind }) => { const foe = R.hostileAt(state, PLAYER, q), o = isTown(q) ? state.towns[q].owner : foe?.f; return `<button class="row" data-act="look" data-i="${q}"><span><i class="dotc" style="background:${FACTIONS[o].colour}"></i>${placeName(q)}</span><span>${kind === 'peace' ? `${FACTIONS[o].name}, at peace with you` : kind === 'field' ? `an army of ${the(foe.f)}` : `${FACTIONS[o].name}, hostile`}</span></button>`; }).join('');
    return `<div class="weigh"><h3>No open road</h3><p>To reach ${placeName(n)} from ${placeName(srcAt())} your men would have to get past:</p>${rows}<p class="hint">${b.blocks[0].kind === 'peace' ? 'An alliance would let them through, or a war.' : `Deal with ${placeName(b.blocks[0].n)} first.`}</p></div>`;
  };
  const marchBtn = (n, w, plan) => {
    if (w) return `<button class="big ${FRIENDLY[w.kind] ? '' : 'attack'}" data-act="march" data-to="${n}">${LONG[w.kind]} with ${plural(movers().length, 'unit')}${w.sea ? ' (by sea)' : ''}</button>`;
    return plan ? `<button class="big${plan.hostile ? ' attack' : ''}" data-act="marchFar" data-to="${n}">${plan.hostile ? (R.entering(state, PLAYER, n) === 'peace' ? 'March to its borders' : 'March on this place') : 'March here'} with ${plural(movers().length, 'unit')}<small>${plural(plan.seasons, 'season')}${plan.hostile ? ' to its gates' : ''}, by ${plan.route.path.filter(isTown).slice(0, -1).map((i) => TOWNS[i].name).join(', ') || 'the direct road'}</small></button>` : '';
  };
  /** The tools for a garrison or an army of the player's: merge its depleted units. */
  const mergeBtn = (where) => { const g = R.mergeGain(state, where); return g < 0 ? '' : `<button class="row tool" data-act="merge" title="Pool the men of understrength units of the same kind, filling the general's and the most seasoned first"><span>Merge depleted units</span><span>${g ? `${plural(g, 'unit')} struck off` : 'none struck off'}</span></button>`; };
  /** What threatens a town of the player's, as rows for its panel. */
  function threatRows(i) {
    const th = threats.get(i);
    if (!th || state.towns[i].siege) return '';
    return `<div class="threatbox"><h3>Within a season's march</h3>${th.map((x) => `<button class="row" data-act="${x.army >= 0 ? 'army' : 'goto'}" data-i="${x.army >= 0 ? x.army : x.at}"><span><i class="dotc" style="background:${FACTIONS[x.f].colour}"></i>${x.army >= 0 ? `An army of ${the(x.f)} ${isTown(x.at) ? 'before ' + TOWNS[x.at].name : 'on the road'}` : `The garrison of ${TOWNS[x.at].name}`}</span><span>${plural(x.units.length, 'unit')} · ${plural(men(x.units), 'man')}</span></button>`).join('')}</div>`;
  }
  /** What the besiegers have built; the player's own engineers take their orders here. */
  function worksBox(i, t, s, mineLines) {
    const w = R.worksOf(s, t.b.walls), kinds = Object.keys(R.WORKS).filter((k) => R.WORKS[k].max[t.b.walls]), next = R.nextWork(s, t.b.walls), pc = Math.round(R.breachOf(s, t.b.walls) * 100);
    const have = kinds.filter((k) => w[k]).map((k) => ({ ram: 'a ram', tower: w.tower > 1 ? 'two siege towers' : 'a siege tower', mine: 'a breach in the wall', onager: w.onager > 1 ? 'two stone-throwers' : 'a stone-thrower' })[k]);
    const worth = `<p>${have.length ? `Ladders${have.length > 1 ? ', ' + have.slice(0, -1).join(', ') : ''} and ${have[have.length - 1]}: ${mineLines ? 'your' : 'their'} works cancel ${pc}% of what the walls are worth.` : s.turns ? 'Only the ladders are ready.' : mineLines ? 'The ladders will be ready next season, with whatever your engineers build.' : ''}</p>`;
    const g = R.guardsOf(s, t.b.walls), ready = [g.pitch && 'fire pots', g.scorpion && 'bolt-throwers', g.barricade && 'barricades', g.countermine && 'a countermine'].filter(Boolean), listed = ready.length > 1 ? `${ready.slice(0, -1).join(', ')} and ${ready[ready.length - 1]}` : ready[0];
    if (!mineLines) {
      if (t.owner !== PLAYER) return worth;
      const on = R.nextGuard(s, t.b.walls);
      return worth + `${ready.length ? `<p>Your garrison has ${listed} ready.</p>` : ''}` + (on ? `<h4>Your garrison is preparing</h4><div class="works">${Object.keys(R.GUARDS).map((k) => {
        const late = k === 'countermine' && w.mine, shut = g[k] || late;
        return `<button data-act="guard" data-i="${i}" data-k="${k}" aria-pressed="${k === on}" class="${k === on ? 'on' : ''}" title="${R.GUARDS[k].text}" ${shut ? 'disabled' : ''}><b>${R.GUARDS[k].name}</b><span>${g[k] ? 'ready' : late ? 'too late' : '1 season'}</span></button>`;
      }).join('')}</div><p class="hint">${R.GUARDS[on].text}</p>` : '<p class="hint">The garrison has done all it can to make ready.</p>');
    }
    return worth + (ready.length ? `<p>The garrison has ${listed} ready.</p>` : '') + (next ? `<h4>Your engineers are building</h4><div class="works">${kinds.map((k) => {
      const full = w[k] >= R.WORKS[k].max[t.b.walls], left = R.workTurns(s, k, t.b.walls) - (s.done?.[k] || 0), text = k === 'mine' && t.b.walls === 1 ? 'Cuts and burns a gap in the palisade before the storm begins.' : R.WORKS[k].text;
      return `<button data-act="work" data-i="${i}" data-k="${k}" aria-pressed="${k === next}" class="${k === next ? 'on' : ''}" title="${text}" ${full ? 'disabled' : ''}><b>${R.WORKS[k].name}</b><span>${full ? 'built' : plural(left, 'season')}</span></button>`;
    }).join('')}</div><p class="hint">${next === 'mine' && t.b.walls === 1 ? 'Cuts and burns a gap in the palisade before the storm begins.' : R.WORKS[next].text}</p>` : '<p class="hint">Everything your engineers can build is ready.</p>');
  }
  /** A siege, as the side panel shows it for the town or for the army before it. */
  function siegeBox(i, rows = true) {
    const t = state.towns[i], s = t.siege, own = t.owner === PLAYER, lines = R.besiegers(state, i), mineLines = s.by === PLAYER, left = R.siegeHold(state, i) - s.turns;
    const crowd = R.helpers(state, i), us = crowd.find((a) => a.f === PLAYER), others = crowd.filter((a) => a.f !== PLAYER);
    let h = `<div class="siegebox"><h3>${mineLines ? 'Your siege lines' : us ? `You and ${the(s.by)}` : `Besieged by ${the(s.by)}`} <small>${s.turns ? `${plural(s.turns, 'season')} so far` : 'just begun'}</small></h3>
      <p>${left <= 0 ? 'The stores are gone. The garrison will yield before the season is out.' : own ? `The stores will last ${seasons(left)}. After that the garrison must yield.` : `The town's stores will last ${seasons(left)}.`}</p>${t.b.walls ? worksBox(i, t, s, mineLines) : ''}
      ${rows && lines ? cards(lines.units, s.by, false, mineLines) : ''}`;
    if (others.length) h += `<p>${others.map((a) => `${the(a.f, true)} ${verb(a.f, 'have')} ${plural(a.units.length, 'unit')} in the lines too`).join('. ')}${mineLines ? '. They will come over the walls with you' : ''}.</p>`;
    if (us) h += `<p>Your ${plural(us.units.length, 'unit')} help with the works, which go up twice as fast. The town will belong to ${the(s.by)}; you share the plunder and the credit.</p><button class="big attack" data-act="storm" data-i="${i}" ${R.canLead(state, i) ? '' : `disabled title="${s.turns < 1 && t.b.walls ? 'The ladders are not ready. Give the works a season' : 'There are men in the lines who have done their marching and fighting for the season'}"`}>Lead everyone over the ${t.b.walls ? 'walls' : 'ditch'}</button><p class="hint">Leave it to them, and they will ask you to come along when they think the time is right.</p>`;
    else if (mineLines) h += `<div class="pair"><button class="big attack" data-act="storm" data-i="${i}" ${R.canStorm(state, i) ? '' : `disabled title="${s.turns < 1 && t.b.walls ? 'The ladders are not ready. Give the works a season' : 'These men have done their marching and fighting for the season'}"`}>Storm the ${t.b.walls ? 'walls' : 'town'}</button>${rows && lines ? `<button class="big" data-act="army" data-i="${lines.id}">Orders for the army</button>` : `<button class="big" data-act="goto" data-i="${i}">Show ${TOWNS[i].name}</button>`}</div><p class="hint">To raise the siege, march the army away.</p>`;
    else if (own) h += `<button class="big attack" data-act="sally" data-i="${i}" ${R.canSally(state, i) ? '' : 'disabled title="The garrison has already fought this season"'}>Sally out against them</button><p class="hint">Or march an army to its relief: that army and the garrison will fall on the besiegers together.</p>`;
    return h + '</div>';
  }
  function armyPanel(a) {
    const mine = a.f === PLAYER, lead = R.generalIn(a.units), town = isTown(a.at) ? state.towns[a.at] : null, lines = !!town && !!town.siege && (town.siege.by === a.f || R.helping(state, a));
    let h = `<button class="close" data-act="close" title="Close">×</button><h2>${a.band ? a.band.name : lead ? `The army of ${lead.gen.name}` : mine ? 'Your army in the field' : `An army of ${the(a.f)}`}</h2>
      <p class="blurb">${lines ? `In siege lines before ${TOWNS[a.at].name}` : town ? `Camped outside the walls of ${TOWNS[a.at].name}` : `On ${nodeName(a.at)}`}.</p>
      <p>${chip(a.f)}${mine ? '' : ` <span class="rel ${state.rel[PLAYER][a.f]}">${REL[state.rel[PLAYER][a.f]]}</span>`}</p>${lead ? `<div class="leader">${face(lead.gen, a.f, 'mid')}<p>${stars(lead.gen)} ${lead.gen.name}<br>${traits(lead.gen)}</p></div>` : ''}`;
    if (a.band && state.towns[a.band.town].owner === PLAYER) { const left = a.band.until - state.turn; h += `<p class="hint">They are living off the farms of ${TOWNS[a.band.town].name}, and helping themselves to your war chest. ${left > 1 ? `They will go home with it in ${plural(left, 'season')} unless you stop them.` : 'Next season they go home with it, unless you stop them.'}</p>`; }
    if (!mine && a.dug && !lines) h += '<p class="hint">They have stood here a season and are dug in: attack them, and you must break into their camp.</p>';
    if (!mine) h += marchIn(a.at);
    if (lines) h += siegeBox(a.at, false);
    if (mine && a.goal !== undefined) {
      const plan = R.marchPlan(state, PLAYER, a.units, a.at, a.goal);
      h += `<div class="orderbox"><p><b>Marching ${plan && plan.hostile ? 'on' : 'to'} ${placeName(a.goal)}.</b> ${plan ? `It will be ${plan.hostile ? 'at the gates' : 'there'} ${inSeasons(plan.seasons)}.` : 'The way is closed for now.'}</p><button data-act="haltArmy">Halt here</button></div>`;
    }
    h += `<h3>${mine ? 'Units' : 'Strength'} <small>${plural(men(a.units), 'man')}</small></h3>${cards(a.units, a.f, mine, mine, mine ? lead : null)}`;
    if (mine) {
      h += mergeBtn({ army: a.id });
      if (!lines && a.units.some((u) => u.men < UNITS[u.kind].men)) {
        const home = R.supplyTown(state, a);
        h += `<p class="hint">${home >= 0 ? `${TOWNS[home].name} sends up to ${R.fieldDraft(state, home)} men a season to each understrength unit while the army stays within a march of it.` : 'No town of yours is within a march, so no replacements reach this army.'}</p>`;
      }
      if (a.dug && !(isTown(a.at) && state.towns[a.at].siege)) h += '<p class="hint">Dug in: they have stood here a season, and whoever attacks them must break into their camp.</p>';
      if (state.turn % 4 >= 2 && R.winterless(state, a)) h += `<p class="hint coldhint">${R.isWinter(state) ? 'It is winter' : 'Winter is coming'}, and no town of yours is near enough to feed these men. If they are still in the open when spring comes, about one in eight will not be.</p>`;
      const foe = R.hostileAt(state, PLAYER, a.at), going = movers().length;
      if (foe) h += `<button class="big attack" data-act="attackHere">Attack the army of ${the(foe.f)} standing here</button>`;
      if (town && town.owner === PLAYER && !town.siege) h += `<button class="big" data-act="enter" ${town.units.length >= STACK_LIMIT ? 'disabled title="The town can hold no more"' : going ? '' : 'disabled'}>Take the ticked units inside ${TOWNS[a.at].name}</button>`;
      h += ordersHtml() || `<p class="hint">${a.units.some((u) => u.mp > 0) ? 'Tick the units that should march.' : 'This army has marched as far as it can this season.'}</p>`;
      h += '<p class="hint">Foot cover two stages of road in a season and horse three; a sea crossing takes two. An army moves at the pace of its slowest unit. Tick only some units to split it.</p>';
    }
    if (town) h += `<button class="row" data-act="goto" data-i="${a.at}"><span>Show ${TOWNS[a.at].name}</span><span>${chip(town.owner)}</span></button>`;
    return h;
  }

  /** What the builders of a town are at, what they do next, and what else could be asked of them. */
  function worksTab(i) {
    const t = state.towns[i], silver = state.treasury[PLAYER], free = !t.build && !t.plan?.length;
    let h = '<h3>In hand</h3>';
    h += t.build ? `<div class="queued now"><span>${BUILDINGS[t.build.key].levels[t.b[t.build.key]]}<small>ready in ${plural(t.build.left, 'season')}</small></span><button data-act="cancelBuild" title="Stop work and refund">×</button></div>` : `<p class="hint">${t.siege ? 'Nobody builds under siege.' : t.plan?.length ? 'The builders are waiting for the money.' : 'The builders are idle.'}</p>`;
    const seen = {};
    h += (t.plan || []).map((key, n) => { const lv = t.b[key] + (t.build?.key === key ? 1 : 0) + (seen[key] = (seen[key] || 0) + 1) - 1, c = buildCost(key, lv); return `<div class="queued"><span>then ${BUILDINGS[key].levels[lv].toLowerCase()}<small>${c} when it begins</small></span><button data-act="cancelPlan" data-i="${n}" title="Strike it off">×</button></div>`; }).join('');
    h += `<h3>${free ? 'Build' : 'Add to the list'}</h3>`;
    for (const key in BUILDINGS) {
      const b = BUILDINGS[key], lv = t.b[key], next = R.planned(t, key), c = buildCost(key, next), most = mostOf(i, key), why = next >= most ? null : R.canPlan(state, i, key);
      h += `<div class="workrow">${workPic(t, i, key)}<div><span class="wn">${lv ? b.levels[lv - 1] : `No ${b.name.toLowerCase()}`}</span>${pips(lv, most)}<small>${b.effect}</small></div>${next >= most ? `<span class="doing">${lv >= most ? 'complete' : 'ordered'}</span>` : `<button data-act="build" data-k="${key}" ${why ? `disabled title="${why}"` : ''}>${b.levels[next]}<small class="${c > silver ? 'bad' : ''}">${c} · ${plural(buildTurns(key, next), 'season')}</small></button>`}</div>`;
    }
    return h;
  }
  /** Troops to be raised here, troops being raised, and companies in the market that could be had at once. */
  function musterTab(i) {
    const t = state.towns[i], market = R.companiesAt(state, i);
    let h = t.queue.length ? '<h3>Mustering</h3>' + t.queue.map((q, n) => `<div class="queued"><span>${UNITS[q.kind].name}<small>ready in ${plural(q.left, 'season')}</small></span><button data-act="cancelRecruit" data-i="${n}" title="Dismiss and refund">×</button></div>`).join('') : '';
    h += '<h3>Raise</h3><div class="muster">';
    for (const kind of R.recruitable(state, i)) {
      const k = UNITS[kind], why = R.canRecruit(state, i, kind);
      h += `<button data-act="recruit" data-k="${kind}" ${why ? `disabled title="${why}"` : ''}>${troopPic(kind, PLAYER)}<b>${k.name}</b><span>${k.cost} · ${plural(k.turns, 'season')}</span><small>${why && t.b.barracks < k.barracks ? why : `${k.men} men · upkeep ${k.upkeep} a season`}</small></button>`;
    }
    h += '</div><h3>For hire</h3>';
    h += market.length ? `<div class="muster">${market.map((c) => { const k = UNITS[c.kind], why = R.canHire(state, i, c); return `<button data-act="hire" data-i="${c.id}" ${why ? `disabled title="${why}"` : ''}>${troopPic(c.kind, PLAYER)}<b>${c.name}</b><span>${R.hireCost(c)} · at once</span><small>${k.men} ${k.name.toLowerCase()}, seasoned · upkeep ${Math.ceil(k.upkeep * R.HIRE.upkeep)} a season${k.says ? `<br>They ${/^(throw|ride|shoot)/.test(k.says) ? k.says : `have ${k.says.startsWith('slower') ? 'horses ' : ''}${k.says}`}.` : ''}${c.quirk ? `<br><i>${c.captain}, ${QUIRKS[c.quirk].name.toLowerCase()}. ${QUIRKS[c.quirk].text}</i>` : ''}</small></button>`; }).join('')}</div><p class="hint">They take the field next season. They cost more to keep than your own men, their losses are not made good, and they are the first to leave if they are not paid.</p>` : '<p class="hint">No company is looking for work here this season.</p>';
    const other = (state.companies || []).filter((c) => c.at !== i && state.towns[c.at].owner === PLAYER);
    return h + other.map((c) => `<button class="row" data-act="goto" data-i="${c.at}"><span>${c.name} <small>at ${TOWNS[c.at].name}</small></span><span>${R.hireCost(c)}</span></button>`).join('');
  }

  function renderSide() {
    const shown = armySel >= 0 ? R.armyById(state, armySel) : null;
    if (shown) { side.innerHTML = armyPanel(shown); return; }
    if (sel < 0) {
      const mine = R.townsOf(state, PLAYER), m = state.mission, leaders = [], field = state.armies.filter((a) => a.f === PLAYER);
      state.towns.forEach((t, i) => { if (t.owner === PLAYER) for (const u of t.units) if (u.gen) leaders.push({ g: u.gen, act: 'goto', i, where: TOWNS[i].name }); });
      for (const a of field) for (const u of a.units) if (u.gen) leaders.push({ g: u.gen, act: 'army', i: a.id, where: isTown(a.at) ? `before ${TOWNS[a.at].name}` : 'on the road' });
      const camp = (a) => (isTown(a.at) ? (state.towns[a.at].siege ? `Besieging ${TOWNS[a.at].name}` : `Outside ${TOWNS[a.at].name}`) : whereLabel(a.at, -1));
      const k = state.career, orders = k?.post?.task;
      if (k && k.place === 'rome' && k.phase === 'rise') { side.innerHTML = `<h2>The world</h2><p>From here it is a map on a table. Somebody else’s legions are out there this year, making somebody else’s name.</p><p class="hint">${say('Click', 'Tap')} a province to see who holds it. When you are given a command of your own, it will be one of these.</p><button class="big" data-act="life">Back to Rome</button>`; return; }
      side.innerHTML = `${k ? `<h2>${k.phase === 'war' ? 'The civil war' : k.phase === 'dictator' ? 'Your Rome' : 'Your command'}</h2><p>${k.phase === 'war' ? 'Take <b>Rome</b>, and break the army the Senate has raised against you. The towns and the legions are watching to see who wins.' : k.phase === 'dictator' ? 'It all answers to you, for as long as you care to hold it.' : `Everything here goes home with your name on it. ${orders ? '' : 'The Senate has no particular orders for you.'}`}</p>${orders && k.phase === 'rise' ? `<h3>The Senate’s orders</h3><p class="mission"><b>${C.taskText(state)}</b> by ${R.dateOf(orders.due)}.</p>` : ''}` : `<h2>The campaign</h2>
        <p>Hold <b>${WIN_CITIES}</b> of the ${TOWNS_OF.length} chief cities and the world is Rome's. Lose your last town and it is not.</p>
        <h3>The Senate's instruction</h3>
        ${m ? `<p class="mission"><b>${R.missionText(state)}</b> by ${R.dateOf(m.due)}. It is worth ${m.reward} to your war chest.</p>${m.town !== undefined ? `<button class="row" data-act="goto" data-i="${m.town}"><span>Show ${TOWNS[m.town].name}</span><span>${plural(Math.max(0, m.due - state.turn), 'season')} left</span></button>` : ''}` : '<p class="hint">The Senate has nothing to ask of you this season.</p>'}`}
        <h3>Your commanders <small><button class="more" data-act="officers" title="Everything about them (G)">All about them</button></small></h3>
        ${leaders.map((l) => `<button class="row man" data-act="${l.act}" data-i="${l.i}">${face(l.g, PLAYER)}<span>${stars(l.g)} ${l.g.name}${l.g.traits?.length ? `<small class="habits">${l.g.traits.map((k) => TRAITS[k].name.toLowerCase()).join(', ')}</small>` : ''}</span><span>${l.where} · aged ${R.ageOf(state, l.g)}</span></button>`).join('') || '<p class="hint">No general is with your armies. A captain who wins a hard fight may be raised to one.</p>'}
        ${field.length ? `<h3>Your armies in the field</h3>${field.map((a) => `<button class="row" data-act="army" data-i="${a.id}"><span>${camp(a)}${a.goal !== undefined ? ` <small>bound for ${placeName(a.goal)}</small>` : ''}</span><span>${plural(a.units.length, 'unit')} · ${plural(men(a.units), 'man')}</span></button>`).join('')}` : ''}
        <h3>Your towns</h3>
        ${mine.map((i) => `<button class="row" data-act="goto" data-i="${i}"><span>${TOWNS[i].name}${state.towns[i].siege ? ' <small>under siege</small>' : ''}</span><span>${plural(state.towns[i].units.length, 'unit')} · +${R.townIncome(state, i)}</span></button>`).join('')}
        <h3>How to play</h3>
        <ul class="how">
          <li><b>${say('Click', 'Tap')} a town</b> to see it. In your own towns you can raise buildings, muster troops, set the tax and hold games. <b>Your realm</b>${say(' (R)', '')} has all of them on one page.</li>
          <li><b>The land is divided into provinces</b>, most of two or three towns under one chief city. Hold every town of one and all of them pay a tenth more and are quieter. ${say('A click on any land opens its town; the buttons under the small map (or <b>M</b>)', 'A tap on any land opens its town; the buttons under the small map')} change how the map is coloured.</li>
          <li><b>To march</b>, ${say('tick units in a garrison (click their cards) and give them one of the "Marching orders" — or right-click any glowing place on the map.', 'pick units in a garrison (tap their cards) and give them one of the "Marching orders", or tap any glowing place on the map.')} They leave the walls as an <b>army</b>: a standard on the map that you ${say('click', 'tap')} to command.</li>
          <li><b>To march further than a season allows</b>, ${say('click', 'tap')} any halt or town beyond the glow. The army keeps to its road season after season, and stops a march short of anything it would have to fight.</li>
          <li><b>An army can halt on the road</b>, hold it against all comers, and be attacked there. Foot cover two stages of road a season, horse three; a sea crossing takes two and cannot be broken.</li>
          <li><b>Marching onto an enemy army is a battle in the open.</b> An open town can be assaulted at once. A walled one must be besieged: the garrison starves, the walls count for less each season, you may storm after the first, and it yields when its stores are gone — if no one breaks your lines first.</li>
          <li><b>Winter</b> kills. An army that spends it in the open, with no town of yours within a march, loses about one man in eight, and ships that sail in it may not arrive.</li>
          <li><b>Companies for hire</b> turn up in your towns. They are ready at once and dear to keep. Silver beyond a few thousand leaks away, so spend it.</li>
          <li><b>A general</b> rides with one unit and steadies every unit beside him, on the field and off it. In a town he governs it. What he does makes him what he is: storm a wall, winter in the snow or sit over a rich town and he picks up habits, good and bad. <b>G</b> shows them all. He can be killed.</li>
          <li>You can lead any battle yourself on the field, or let your officers settle it. Only the battles you lead teach you anything: <b>Yourself</b> (H) is where you spend what you learn, and buy better arms.</li>
          <li>Taken towns are sullen. Leave a garrison, or they riot and go back to their old masters.</li>
          <li><b>Diplomacy</b> is a bargain: put terms on the table (silver, yearly tribute, towns, open markets, a war fought together) and see what they make of it before you sign.</li>
          <li><b>End season</b> when you are done; the other powers then move.</li>
        </ul>`;
      return;
    }
    const t = state.towns[sel], T = TOWNS[sel], own = t.owner === PLAYER, order = R.townOrder(state, sel);
    let h = `<button class="close" data-act="close" title="Close">×</button><h2>${T.name}${own && R.townsOf(state, PLAYER).length > 1 ? '<span class="step"><button data-act="step" data-i="-1" title="The town before (,)">‹</button><button data-act="step" data-i="1" title="The next town (.)">›</button></span>' : ''}</h2><p class="blurb">${T.blurb}</p><div class="scene" style="--c:${FACTIONS[t.owner].colour};background-image:url(${mapUrl});background-position:${158 - T.x * 3.4}px ${62 - T.y * 3.4}px"><img src="${townPic(t, sel)}" alt=""></div><p>${chip(t.owner)}${own ? '' : ` <span class="rel ${state.rel[PLAYER][t.owner]}">${REL[state.rel[PLAYER][t.owner]]}</span>${t.owner !== REBELS ? ` <button class="talk" data-act="treat" data-i="${t.owner}">Treat with them</button>` : ''}`}</p>`;
    h += provinceBox(sel);
    // marching in from the garrison or army chosen before
    if (src && src.town !== sel) h += marchIn(sel);
    const s = t.siege;
    if (s) h += siegeBox(sel);
    for (const a of R.armiesAt(state, sel)) if (!(s && a.f === s.by)) h += `<button class="row camp" data-act="army" data-i="${a.id}"><span><i class="dotc" style="background:${FACTIONS[a.f].colour}"></i>${a.f === PLAYER ? 'Your army' : `An army of ${the(a.f)}`}, camped outside the walls</span><span>${plural(a.units.length, 'unit')}</span></button>`;
    if (own) {
      const gov = R.generalIn(t.units), noGames = R.canHoldGames(state, sel);
      h += `<div class="stats"><span>Income <b>+${R.townIncome(state, sel)}</b></span><span>People <b>${t.pop.toLocaleString('en')}</b></span><span class="${order < 30 ? 'bad' : ''}" title="Garrison, temples, a governor, games and light taxes calm a town; conquest and heavy taxes anger it.">Order <b>${order}</b> · ${orderWord(order)}</span>${gov ? `<span title="A general in a town keeps order and sees the taxes are paid">Governor <b>${gov.gen.name}</b> ${stars(gov.gen)}</span>${gov.gen.traits?.length ? `<span>${traits(gov.gen)}</span>` : ''}` : ''}</div>
        <div class="tax">Tax ${TAXES.map((x, i) => `<button data-act="tax" data-i="${i}" class="${t.tax === i ? 'on' : ''}">${x.name}</button>`).join('')}<button data-act="games" class="games" ${noGames ? `disabled title="${noGames}"` : 'title="Hold games and hand out grain: the town is easier to hold for a season or two"'}>Games · ${R.gamesCost(state, sel)}</button></div>
        `;
      const market = R.companiesAt(state, sel), busyWork = (t.build ? 1 : 0) + (t.plan?.length || 0);
      const tabs = [['troops', 'Troops', t.units.length], ['works', 'Works', busyWork || (R.idleTowns(state, PLAYER).includes(sel) ? 'idle' : '')], ['muster', 'Muster', t.queue.length ? t.queue.length : market.length ? 'for hire' : '']];
      h += `<div class="tabs">${tabs.map(([k, name, n]) => `<button data-act="tab" data-k="${k}" class="${tab === k ? 'on' : ''}">${name}${n ? `<small>${n}</small>` : ''}</button>`).join('')}</div>`;
      if (tab === 'troops') {
        h += `<h3>Garrison <small>${t.units.length} / ${STACK_LIMIT}</small></h3>`;
        h += t.units.length ? cards(t.units, PLAYER, !s, true, gov) : '<p class="hint">No troops here. An empty town is an open gate.</p>';
        h += mergeBtn({ town: sel }) + threatRows(sel);
        if (!s && t.units.length) h += ordersHtml() || `<p class="hint">${t.units.some((u) => u.mp > 0) ? 'Tick the units that should march.' : 'The garrison has done its marching for the season.'}</p>`;
        h += '<h3>Roads from here</h3>' + NEIGHBOURS[sel].map((n) => {
          const o = state.towns[n.to], foe = o.owner !== PLAYER;
          return `<button class="row" data-act="goto" data-i="${n.to}"><span><i class="dotc" style="background:${FACTIONS[o.owner].colour}"></i>${TOWNS[n.to].name} <small>${n.sea ? 'by sea' : plural(stages(sel, n.to), 'march')}</small>${o.siege ? ' <small>besieged</small>' : ''}</span><span>${foe ? REL[state.rel[PLAYER][o.owner]].toLowerCase() + ' · ' : ''}${plural(o.units.length, 'unit')}</span></button>`;
        }).join('');
      } else if (tab === 'works') h += worksTab(sel); else h += musterTab(sel);
    } else {
      const lead = R.generalIn(t.units);
      h += `<div class="stats"><span>Walls <b>${t.b.walls ? BUILDINGS.walls.levels[t.b.walls - 1].toLowerCase() : 'none'}</b></span><span>Worth <b>+${TOWNS[sel].income}</b></span>${lead ? `<span>Commander <b>${lead.gen.name}</b> ${stars(lead.gen)}</span>${traits(lead.gen)}` : ''}</div>
        <h3>Garrison <small>${plural(men(t.units), 'man')}</small></h3>${t.units.length ? cards(t.units, t.owner, false, false) : '<p class="hint">Undefended.</p>'}`;
      const near = NEIGHBOURS[sel].filter((n) => state.towns[n.to].owner === PLAYER);
      h += near.length ? '<h3>Your towns nearby</h3>' + near.map((n) => `<button class="row" data-act="goto" data-i="${n.to}"><span>${TOWNS[n.to].name} <small>${n.sea ? 'by sea' : plural(stages(sel, n.to), 'march')}</small></span><span>${plural(state.towns[n.to].units.length, 'unit')}</span></button>`).join('') : '<p class="hint">No town of yours is next to this one.</p>';
    }
    side.innerHTML = h;
  }

  /** The towns of a province side by side, whose each is, and what holding them all is worth. */
  function provinceBox(i) {
    const all = TOWNS_OF[TOWNS[i].prov], all1 = R.whole(state, i), mine = all.filter((n) => state.towns[n].owner === PLAYER).length;
    if (all.length < 2) return `<p class="provhead">The one town of <b>${PROVINCES[TOWNS[i].prov]}</b></p>`;
    return `<p class="provhead"><b>${PROVINCES[TOWNS[i].prov]}</b>${all1 ? ` <span class="good" title="Every town of it is in one hand: each pays ${Math.round(R.WHOLE.tax * 100)}% more tax and has ${R.WHOLE.order} more order">whole</span>` : mine ? ` <span title="Hold them all, and each pays ${Math.round(R.WHOLE.tax * 100)}% more tax and has ${R.WHOLE.order} more order">${mine} of ${all.length} yours</span>` : ''}</p><div class="prov">${all.map((n) => { const t = state.towns[n], f = FACTIONS[t.owner]; return `<button data-act="goto" data-i="${n}" class="${n === i ? 'on' : ''}" style="--c:${f.colour}" title="${TOWNS[n].name}: ${f.name}${TOWNS[n].chief ? ', the chief city' : ''}"><img src="${townPic(t, n)}" alt=""><span>${TOWNS[n].name}</span><small>${TOWNS[n].chief ? 'chief city' : 'town'} · ${plural(t.units.length, 'unit')}</small></button>`; }).join('')}</div>`;
  }
  /** News first of what went badly for Rome, then of what went well, then of everybody else. */
  const RANK = { bad: 0, good: 1, '': 2 };
  const newsRow = (l) => `<p class="${l.tone}" ${l.town >= 0 ? `data-act="goto" data-i="${l.town}"` : ''}>${l.text}</p>`;
  function renderLog() {
    const news = fresh ? state.log.filter((l) => !fresh.old.has(l)) : state.log.filter((l) => l.turn >= state.turn - 1), list = news.map((l, i) => ({ l, i })).sort((a, b) => RANK[a.l.tone] - RANK[b.l.tone] || a.i - b.i).map((x) => x.l), at = $('log').querySelector('.news')?.scrollTop || 0;
    const now = Math.round(state.treasury[PLAYER]), coin = fresh && fresh.turn === state.turn && fresh.silver !== fresh.after ? `<span class="${fresh.after < fresh.silver ? 'bad' : ''}" title="What the season did to your treasury">${fresh.after > fresh.silver ? '+' : '−'}${Math.abs(fresh.after - fresh.silver)} silver</span>` : '';
    $('log').innerHTML = `<div class="head"><button data-act="fold" title="${folded ? 'Open' : 'Roll up'}">${PHONE ? '' : folded ? '▸ ' : '▾ '}Dispatches${folded && list.length ? ` (${list.length})` : ''}</button>${coin}<button data-act="chronicle" title="Everything that has happened (C)">Chronicle</button></div>${folded ? '' : `<div class="news">${list.map(newsRow).join('') || '<p>A quiet season. Nobody of any importance has died.</p>'}</div>`}`;
    const box = $('log').querySelector('.news'); if (box) box.scrollTop = at;
    if (PHONE) { const b = $('dock').lastChild, bad = list.filter((l) => l.tone === 'bad').length; b.textContent = list.length ? `News ${list.length}` : 'News'; b.classList.toggle('bad', bad > 0); }
  }
  /** What has been given nothing to do: builders with money to spend, and armies standing in the field. */
  const idleArmies = () => state.armies.filter((a) => a.f === PLAYER && a.goal === undefined && R.marchesLeft(a.units) > 0 && !(isTown(a.at) && state.towns[a.at].siege));
  function render() { if (armySel >= 0 && !R.armyById(state, armySel)) armySel = -1; findWays(); renderTop(); renderMap(); renderSide(); renderLog(); root.dataset.season = state.turn % 4; $('endTurn').disabled = busy; }
  let toastT = 0;
  function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

  const pickAll = (units) => { picked = new Set(units.filter((u) => u.mp > 0).map((u) => u.id)); };
  /** Show a town. One of the player's own becomes the source of marching orders; another keeps the source if it can be marched on. */
  function select(i) {
    sel = i; armySel = -1; if (PHONE) { aim = -1; tuck(i < 0); }
    if (i >= 0 && state.towns[i].owner === PLAYER) { src = { town: i }; pickAll(state.towns[i].units); }
    else if (i < 0) { src = null; picked = new Set(); }
    render();
  }
  function selectArmy(id) {
    const a = R.armyById(state, id);
    if (!a) return select(-1);
    sel = -1; armySel = id; if (PHONE) { aim = -1; tuck(false); }
    if (a.f === PLAYER) { src = { army: id }; pickAll(a.units); }
    else if (!(ways.has(a.at) || far.has(a.at))) { src = null; picked = new Set(); }
    render();
  }
  /** After an order: show wherever the units that were given it have ended up. */
  function follow(ids, fallback = -1) {
    const army = state.armies.find((a) => a.f === PLAYER && a.units.some((u) => ids.includes(u.id)));
    if (army) return selectArmy(army.id);
    const i = state.towns.findIndex((t) => t.owner === PLAYER && t.units.some((u) => ids.includes(u.id)));
    select(i >= 0 ? i : fallback);
  }
  /** Put a place in view without changing whose orders are being given. */
  function lookAt(n) { sel = isTown(n) ? n : -1; armySel = -1; glide(n); render(); }

  // ---------- modal ----------
  function ask(html, wide = false, keep = false) {
    return new Promise((resolve) => {
      const at = keep ? modalEl.querySelector('.card')?.scrollTop || 0 : 0; // (a card redrawn after a click stays where it was scrolled to)
      modalEl.innerHTML = `<div class="card${wide ? ` wide${wide === true ? '' : ' ' + wide}` : ''}">${html}</div>`; modalEl.hidden = false;
      if (at) modalEl.firstChild.scrollTop = at;
      modalEl.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b && !b.disabled) { modalEl.hidden = true; modalEl.onclick = null; voice.stop(); resolve(b.dataset.r); } };
    });
  }
  const leads = (units, kind, attacking, f) => {
    const g = R.generalIn(units)?.gen; if (!g) return '<p class="hint leads">No general</p>';
    const n = starsIn(g, kind, attacking) - g.cmd;
    return `<p class="leads">${face(g, f)}${stars(g)} ${g.name}${n ? ` <b class="${n > 0 ? 'good' : 'bad'}" title="What he is like tells in this sort of fight">${n > 0 ? '+' : '−'}${Math.abs(n)}</b>` : ''}<br>${traits(g)}</p>`;
  };
  const force = (title, f, units, extra = '', kind = 'field', attacking = true, beside = []) => `<div class="force"><h3>${title}</h3><p>${[f, ...beside].map((x) => chip(x)).join(' ')}</p>${leads(units, kind, attacking, f)}${units.length ? cards(units, f, false, false) : '<p class="hint">No one.</p>'}<p class="total">${plural(men(units), 'man')}${extra}</p></div>`;

  /** The other powers whose men stand on one side of a battle. */
  const beside = (f, main, also) => [...new Set([main, ...(also || [])])].filter((x) => x !== undefined && x !== null && x !== f);

  // ---------- battles ----------
  /** After a won battle: what becomes of the prisoners. */
  async function captives(res) {
    if (!res.prisoners) return;
    const { from, n } = res.prisoners, t = R.prisonerTerms(state, res.prisoners), them = the(from);
    render();
    const r = await ask(`<h2>${n} prisoners</h2><p class="sub">They threw down their arms, and now they have to be fed. What is to be done with them?</p>
      <div class="btns"><button data-r="sell" class="primary">Sell them<small>The slave dealers will give ${t.sell}.${t.thanks ? ` ${the(from, true)} will not thank you for it.` : ''}</small></button>
      ${t.thanks ? `<button data-r="ransom"${t.payer ? '' : ' disabled'}>Ransom them<small>${t.payer ? `${the(from, true)} will pay ${t.ransom}, and have the men back in the ranks.` : `${the(from, true)} cannot raise the ${t.ransom}.`}</small></button>
      <button data-r="free">Let them go<small>For nothing. They will fight again, but ${them} will remember it when you want peace.</small></button>` : ''}</div>`);
    const got = R.settlePrisoners(state, res.prisoners, r);
    R.note(state, r === 'free' ? `You let ${n} prisoners go home.` : r === 'ransom' ? `${the(from, true)} ${verb(from, 'pay')} ${got} for ${n} prisoners.` : `${n} prisoners are sold for ${got}.`, 'good');
    save(state); render();
  }
  let reported = false;
  /** What a battle has done for his name, in a career. */
  async function fame(ctx, res) {
    if (!state.career) return; const r = C.afterBattle(state, ctx, res, lastYou); lastYou = null; if (!r?.chips?.length) return;
    await ask(`<h2>What they will say of it in Rome</h2><div class="chips">${r.chips.map((c) => `<span class="${c.good ? 'up' : 'down'}">${c.good ? '▲' : '▼'} ${c.name}${c.n ? ` ${c.n > 0 ? '+' : '−'}${Math.abs(c.n)}` : ''}</span>`).join('')}</div><div class="btns"><button data-r="ok" class="primary">Continue</button></div>`); render();
  }
  let lastYou = null;
  const hooks = {
    move: animateMove,
    async battle(ctx) {
      const attacking = ctx.attacker === PLAYER, name = placeName(ctx.to), where = atPlace(ctx.to), o = R.odds(ctx), foe = attacking ? ctx.defender : ctx.attacker;
      lookAt(ctx.to);
      const walls = ctx.walls ? ` and its ${BUILDINGS.walls.levels[ctx.walls - 1].toLowerCase()}` : '';
      const kit = ctx.works ? [ctx.works.ram && 'a ram', ctx.works.tower && (ctx.works.tower > 1 ? 'two siege towers' : 'a siege tower'), ctx.works.onager && (ctx.works.onager > 1 ? 'two stone-throwers' : 'a stone-thrower'), ctx.works.mine && 'a breach already made'].filter(Boolean) : [];
      const allies = attacking ? ctx.attMain !== undefined && ctx.attMain !== PLAYER ? ctx.attMain : null : ctx.defMain !== undefined && ctx.defMain !== PLAYER ? ctx.defMain : null, joined = allies !== null ? ` You fight beside ${the(allies)}${attacking ? ', and the town will be theirs' : ', whose lines these are'}.` : (attacking ? ctx.attAlso : ctx.defAlso)?.length ? ` ${the((attacking ? ctx.attAlso : ctx.defAlso)[0].f, true)} fight beside you.` : '';
      const worn = kit.length ? ` ${attacking ? 'You have' : 'They have'} ladders${kit.length > 1 ? ', ' + kit.slice(0, -1).join(', ') : ''} and ${kit[kit.length - 1]}.` : '', pots = ctx.guards?.pitch && (ctx.works?.ram || ctx.works?.tower), bolts = ctx.guards?.scorpion;
      const made = [pots && 'fire pots', bolts && 'bolt-throwers', ctx.guards?.barricade && 'barricades in the streets'].filter(Boolean), met = made.length ? ` ${attacking ? 'The garrison has' : 'Your garrison has'} ${made.length > 1 ? `${made.slice(0, -1).join(', ')} and ` : ''}${made[made.length - 1]} ready.` : '';
      const camp = R.inCamp(ctx);
      const text = {
        assault: attacking ? [`Assault on ${name}`, `Your men stand before ${name}${walls}.`] : [`${name} is attacked`, `${R.sideName(ctx, foe, true)} ${verb(foe, ctx.sea ? 'land' : 'march')} against ${name}.`],
        storm: attacking ? [`The storming of ${name}`, ctx.walls ? `Ladders up. Your men go at ${name}${walls}.${worn}${met}` : `Your men leave their camp and go at ${name}.`] : [`${name} is stormed`, `${R.sideName(ctx, foe, true)} ${verb(foe, 'come')} out of ${FACTIONS[foe].plural ? 'their' : 'its'} lines and at the walls.${worn}${met}`],
        sally: attacking ? [`Sally from ${name}`, `The gates open and your garrison goes out against the siege lines of ${R.sideName(ctx, foe)}.`] : [`A sally from ${name}`, `The gates open and the garrison comes out against your siege lines.`],
        relief: attacking ? [`The relief of ${name}`, `Your army and the garrison of ${name} fall on the besiegers together.`] : [`A relieving army before ${name}`, `${R.sideName(ctx, foe, true)} ${verb(foe, 'march')} to break your siege, and the garrison comes out to join them.`],
        field: attacking ? [`Battle ${where}`, `Your army comes up with ${R.sideName(ctx, foe)} ${where}. ${camp ? 'They have been here a season, and have a ditch and a palisade round them.' : 'There are no walls here: it is one line against another.'}`] : [`Battle ${where}`, `${R.sideName(ctx, foe, true)} ${verb(foe, 'fall')} on your army ${where}.${camp ? ' Your men have been here a season, and have a ditch and a palisade to stand behind.' : ''}`],
      }[ctx.kind || 'assault'];
      const mine = attacking ? o.sa : o.sd, word = mine / (o.sa + o.sd) > 0.62 ? 'The odds favour you.' : mine / (o.sa + o.sd) > 0.45 ? 'It will be close.' : 'The odds are against you.';
      const r = await ask(`<h2>${text[0]}</h2>
        <p class="sub">${text[1]}${joined}${ctx.sea ? ' The attackers come off ships, tired and disordered.' : ''}</p>
        <div class="forces">${force('Attacking', ctx.attacker, ctx.att, '', ctx.kind, true, beside(ctx.attacker, ctx.attMain, ctx.attAlso))}${force('Defending', ctx.defender, ctx.def, camp ? ' · behind a ditch' : ctx.walls ? ' · walled' : '', ctx.kind, false, beside(ctx.defender, ctx.defMain, ctx.defAlso))}</div>
        <div class="odds"><i style="width:${o.ratio * 100}%;background:${FACTIONS[ctx.attacker].colour}"></i><b style="background:${FACTIONS[ctx.defender].colour}"></b></div>
        <p class="sub">${word}</p>
        <div class="btns"><button data-r="fight" class="primary">Lead them yourself</button><button data-r="auto">Let your officers settle it</button>${attacking ? `<button data-r="off">${allies !== null ? 'Keep your men back' : 'Call it off'}</button>` : ''}</div>`, true);
      if (r === 'off') return null;
      if (r === 'fight' && ctx.kind === 'storm' && !state.films?.engines && await films.play('engines')) (state.films ??= {}).engines = 1;
      if (r === 'fight') { const out = await fight(ctx); if (out) { lastYou = out.you; await learned(ctx, out.you); return out; } toast('The field could not be shown on this machine. Your officers settled it.'); }
      return R.autoResolve(state, ctx);
    },
    async capture(ctx, outcome) {
      const name = TOWNS[ctx.to].name, lost = men(ctx.att) - outcome.att.reduce((s, n, i) => s + Math.min(n, ctx.att[i].men), 0);
      reported = true; if (!state.films?.town && await films.play('tale:town')) (state.films ??= {}).town = 1;
      const r = await ask(`<h2>${name} has fallen</h2>
        <p class="sub">${ctx.def.length ? `${ctx.kind === 'storm' ? 'Your men are over the walls and the garrison is cut down.' : 'The defenders are broken.'} It cost you ${plural(lost, 'man')}.` : 'The gates stood open.'}</p>
        <p>The town is yours to dispose of.</p>
        <div class="btns"><button data-r="occupy" class="primary">Occupy it<small>Take ${Math.round(TOWNS[ctx.to].income * 1.5)} in tribute. The people will be sullen for a while.</small></button>
        <button data-r="sack">Sack it<small>Carry off ${Math.round(TOWNS[ctx.to].income * 4.5)}. A third of the people die or flee, something burns, and they will hate you longer.</small></button></div>`);
      return r;
    },
    async report(ctx, res) {
      if (reported) { reported = false; await captives(res); await fame(ctx, res); return; }
      const attacking = ctx.attacker === PLAYER, won = attacking === res.attackerWon, name = placeName(ctx.to), where = atPlace(ctx.to);
      const mineLost = attacking ? res.attLost : res.defLost, theirLost = attacking ? res.defLost : res.attLost;
      let line = ''; const theirs = res.captured && res.to !== undefined && res.to !== PLAYER && attacking;
      const back = res.retreat >= 0 ? (res.retreat === ctx.to ? `inside ${name}` : `to ${placeName(res.retreat)}`) : '';
      const fled = back ? `What is left of the besiegers falls back ${back}.` : 'Those of the besiegers who live scatter.';
      if (theirs) line = `${name} has fallen. It belongs to ${the(res.to)} now, as was agreed; your share of the plunder is ${res.share || 0}.`;
      else if (ctx.kind === 'field') {
        const after = res.captured ? ` ${name} had no garrison, and is yours.` : isTown(ctx.to) && state.towns[ctx.to].siege?.by === ctx.attacker && res.attackerWon ? (attacking ? ` Your army sits down before ${name}.` : ` ${R.sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'sit')} down before ${name}.`) : '';
        if (attacking) line = won ? `The enemy is broken ${where}. ${back ? `What is left of them falls back ${back}.` : res.destroyed ? 'None of them get away.' : 'They have nowhere to go, and scatter.'}${after}` : `Your attack ${where} is beaten off, and your men fall back to ${placeName(ctx.from)}.`;
        else line = won ? `Your army holds its ground ${where}. ${R.sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'draw')} off.` : `Your army is beaten ${where}. ${back ? `The survivors get away ${back}.` : res.destroyed ? 'It is cut to pieces where it stands.' : 'There was nowhere to fall back to, and it is gone.'}${after}`;
      } else if (ctx.kind === 'sally' || ctx.kind === 'relief') {
        const relief = ctx.kind === 'relief';
        if (res.fell) line = attacking ? `The ${relief ? 'relief fails' : 'sally is cut to pieces'}, and no one is left to man the walls. ${name} is lost to ${R.sideName(ctx, ctx.defender)}.` : `The garrison dies outside its own walls. ${name} is yours.`;
        else if (attacking) line = won ? `The siege lines are overrun and ${name} is free. ${fled}` : `${relief ? 'The relieving army is thrown back, and the garrison' : 'The sally is beaten, and the garrison'} goes back inside the walls. The siege goes on.`;
        else line = won ? `${relief ? 'The relieving army is beaten off and the' : 'The'} garrison is driven back inside ${name}. Your siege goes on.` : `Your siege lines before ${name} are broken. ${back ? `Your men fall back ${back}.` : 'There was nowhere to fall back to, and the army is gone.'}`;
      } else if (ctx.kind === 'storm' && res.fell) line = attacking ? `The storm is thrown back, but the last of the garrison died doing it. ${name} is yours.` : `The storm is thrown back, but no one is left to man the walls. ${name} is lost.`;
      else if (ctx.kind === 'storm' && attacking) line = res.lifted ? `The storm of ${name} fails, and too few are left to hold the lines. The siege is over.` : `The storm of ${name} is thrown back. Your men return to their lines, and the siege goes on.`;
      else if (ctx.kind === 'storm' && won) line = `${name} holds. ${R.sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'go')} back to ${FACTIONS[ctx.attacker].plural ? 'their' : 'its'} lines${res.lifted ? ', and then away' : ''}.`;
      else if (!ctx.def.length && !attacking) line = `${name} had no garrison. ${R.sideName(ctx, ctx.attacker, true)} simply walked in.`;
      else if (attacking) line = `The assault on ${name} is thrown back. The survivors fall back to ${placeName(ctx.from)}.`;
      else if (won) line = `${name} holds. ${R.sideName(ctx, ctx.attacker, true)} ${verb(ctx.attacker, 'fall')} back.`;
      else line = `${name} is lost to ${R.sideName(ctx, ctx.attacker)}${res.sack ? ', and put to the sack' : ''}.${back ? ` What is left of the garrison falls back ${back}.` : ' No one got away.'}`;
      render();
      await ask(`<h2>${(res.fell ? state.towns[ctx.to].owner === PLAYER : won) ? 'Victory' : 'Defeat'} ${isTown(ctx.to) ? `at ${name}` : 'on the road'}</h2><p class="sub">${line}</p><p>Your losses: <b>${mineLost}</b> · theirs: <b>${theirLost}</b></p><div class="btns"><button data-r="ok" class="primary">Continue</button></div>`);
      await captives(res); await fame(ctx, res);
    },
    /** Envoys with an offer. Resolves to whether it is accepted, or 'dealt' if other terms were agreed at the table. */
    async proposal({ offer, why }) {
      const f = offer.a, list = (terms) => terms.map((t) => `<li>${capital(T.termText(t))}</li>`).join('');
      const text = {
        peace: offer.ask.length ? 'They would let this war drop, at a price.' : offer.give.length ? 'They are losing this war and know it. They will pay to be out of it.' : 'They are tired of this war, and offer peace with things as they stand.',
        trade: 'Their merchants have been at them. They propose that each opens its markets to the other.',
        alliance: 'They propose an alliance.',
        pact: `They have been counting your legions. They ask that each side swear to leave the other alone.`,
        march: offer.ask.some((t) => t.kind === 'march' && state.towns[t.i].owner === f) ? 'One of their towns is under siege, and they ask for your help.' : 'They are fighting the same enemy as you, and would like the blows to fall together.',
        tribute: 'They have been counting your legions, and were not impressed. They will keep the peace, they say, if they are paid to keep it.',
        war: state.rel[PLAYER][f] === 'ally' ? 'Your allies are at war, and ask you to join them.' : 'They are at war, and would make it worth your while to join them.',
      }[why] || 'They bring an offer.';
      const r = await ask(`<h2>Envoys from ${the(f)}</h2><p class="sub">${text}</p>
        <dl class="terms">${offer.both.length ? `<dt>Both sides swear</dt><dd><ul>${offer.both.map((k) => `<li>${T.BOTH[k].name}<small>${T.BOTH[k].text}</small></li>`).join('')}</ul></dd>` : ''}
        ${offer.give.length ? `<dt>They give</dt><dd><ul>${list(offer.give)}</ul></dd>` : ''}${offer.ask.length ? `<dt>They ask</dt><dd><ul>${list(offer.ask)}</ul></dd>` : ''}</dl>
        ${money(offer)}
        <div class="btns"><button data-r="yes" class="primary">Accept</button><button data-r="talk">Bargain</button><button data-r="no">Send them away</button></div>`);
      if (r === 'talk') return (await treat(f, { a: PLAYER, b: f, both: [...offer.both], give: offer.ask.map((t) => ({ ...t })), ask: offer.give.map((t) => ({ ...t })) }, true)) ? 'dealt' : false;
      return r === 'yes';
    },
    /** Something has come up that wants a decision (see affairs.js). */
    async decide(matter) {
      const d = describe(state, matter);
      render(); if (matter.x.i !== undefined) centreOn(matter.x.i);
      const art = PAINTED[`../assets/events/${matter.id}.webp`]; void voice.say(['affair:' + matter.id]);
      const r = await ask(`${art ? `<img class="painting" src="${art}" alt="">` : ''}<h2>${d.title}</h2><p class="sub">${d.text}</p><p class="hint">Treasury: ${Math.round(state.treasury[PLAYER])}</p>
        <div class="btns">${d.options.map((o, k) => `<button data-r="${k}"${k ? '' : ' class="primary"'}${o.off ? ' disabled' : ''}>${o.label}${o.cost ? ` · ${o.cost}` : o.gain ? ` · +${o.gain}` : ''}<small>${o.off ? 'There is not enough in the treasury.' : o.small}</small></button>`).join('')}</div>`, d.options.length > 2);
      const text = settle(state, matter, +r);
      if (text) await ask(`<h2>${d.title}</h2><p class="sub">${text}</p><div class="btns"><button data-r="ok" class="primary">Continue</button></div>`);
    },
    /** An ally has been attacked. Resolves to whether Rome marches with them. */
    async call({ from, against }) {
      const r = await ask(`<h2>${the(from, true)} ${verb(from, 'call')} on you</h2><p class="sub">${the(against, true)} ${verb(against, 'have')} declared war on your ally. ${FACTIONS[from].plural ? 'They hold' : 'It holds'} you to your oath.</p>
        <p>Stay at home, and the alliance is over; every one of them will remember who did not come.</p>
        <div class="btns"><button data-r="yes" class="primary">March with them<small>You will be at war with ${the(against)}.</small></button><button data-r="no">Stay at home<small>The alliance ends.</small></button></div>`);
      return r === 'yes';
    },
  };

  /** Send the ticked units to a place they can reach this season, with whatever arriving there means. */
  async function marchTo(dest) {
    if (busy || !src) return;
    const units = movers();
    if (!units.length) { toast('Tick the units that should march.'); return; }
    const ids = units.map((u) => u.id), from = { ...src };
    let way = ways.get(dest);
    if (!way) { toast('That is too far to march this season.'); return; }
    if (!(await leaveCheck(from, ids, dest))) { follow(ids, from.town ?? -1); return; }
    if (way.kind === 'peace') {
      const o = state.towns[dest].owner, ally = state.rel[PLAYER][o] === 'ally', truce = state.truce[PLAYER][o] > 0;
      const r = await ask(`<h2>This means war</h2><p class="sub">${TOWNS[dest].name} belongs to ${the(o)}. ${ally ? 'They are your allies; every power will remember the betrayal.' : truce ? 'The ink on your peace is barely dry; others will take note.' : 'You are at peace with them.'}</p>
        <div class="btns"><button data-r="yes" class="primary">Declare war and march</button><button data-r="no">Stay your hand</button></div>`);
      if (r !== 'yes') return;
      R.declareWar(state, PLAYER, o); findWays(); way = ways.get(dest);
      if (!way || way.kind === 'peace') { save(state); render(); return; }
    }
    const how = {};
    if (way.kind === 'assault' || way.kind === 'invest') {
      const b = state.towns[dest], name = TOWNS[dest].name, hold = R.siegeHold(state, dest), walled = way.kind === 'invest';
      lookAt(dest);
      const r = await ask(walled ? `<h2>The walls of ${name}</h2>
          <p class="sub">${name} has ${b.b.walls === 1 ? 'a palisade' : 'stone walls'} and a garrison of ${plural(men(b.units), 'man')}.</p>
          <p>There is no rushing a wall. Your army will draw lines round the town and set to work on rams and ladders; after a season you may storm it whenever you judge the moment has come. Its stores will last ${plural(hold, 'season')}, and every season of siege thins the garrison and makes the walls count for less.</p>
          <p class="hint">A besieging army camps in the open. The garrison may sally, and its friends may march to break your lines.</p>
          <div class="btns"><button data-r="siege" class="primary">Lay siege</button><button data-r="off">Call it off</button></div>`
        : `<h2>Before ${name}</h2>
          <p class="sub">${name} has no walls, and a garrison of ${plural(men(b.units), 'man')}.</p>
          <p>You can go straight at it, or camp before it and let hunger do the work: its stores will last ${plural(hold, 'season')}, and you may attack from your camp whenever you choose.</p>
          <div class="btns"><button data-r="assault" class="primary">Assault now</button><button data-r="siege">Lay siege</button><button data-r="off">Call it off</button></div>`);
      if (r === 'off') { follow(ids); return; }
      if (r === 'siege') how.open = 'invest';
    }
    if (from.army !== undefined) { const a = R.armyById(state, from.army); if (a && ids.length === a.units.length) delete a.goal; } // (a new order replaces a standing one)
    busy = true; render();
    await marchArmy(state, from, ids, dest, hooks, how);
    follow(ids, isTown(dest) ? dest : -1);
    done();
    emptied(from, dest);
  }
  /** An emptied town is an open gate. If someone could be at it within the season, ask first. */
  async function leaveCheck(from, ids, dest) {
    const t = from.town !== undefined ? state.towns[from.town] : null, a = t ? null : R.armyById(state, from.army), s = a && isTown(a.at) ? state.towns[a.at].siege : null;
    if (s && s.by === PLAYER && s.turns > 0 && a.units.every((u) => ids.includes(u.id)) && dest !== a.at) {
      const name = TOWNS[a.at].name; return (await ask(`<h2>Raise the siege of ${name}?</h2><p class="sub">${plural(s.turns, 'season')} of work ${s.turns === 1 ? 'is' : 'are'} lost if this army marches away. The garrison had food for ${plural(Math.max(1, R.siegeHold(state, a.at) - s.turns), 'season')} more.</p>
        <div class="btns"><button data-r="go" class="primary">March away</button><button data-r="stay">Keep the siege</button></div>`)) === 'go';
    }
    if (!t || t.units.some((u) => !ids.includes(u.id))) return true;
    const th = threats.get(from.town);
    if (!th) return true;
    const who = [...new Set(th.map((x) => (x.army >= 0 && R.armyById(state, x.army)?.band && `the ${R.armyById(state, x.army).band.name}`) || the(x.f)))].join(' and '), r = await ask(`<h2>${TOWNS[from.town].name} would stand empty</h2>
      <p class="sub">These are the last units in ${TOWNS[from.town].name}, and ${who} could be at its gates within the season.</p>
      <div class="btns"><button data-r="go" class="primary">March anyway</button><button data-r="stay">Stay your hand</button></div>`);
    return r === 'go';
  }
  function emptied(from, dest) {
    const left = from.town !== undefined ? state.towns[from.town] : null;
    if (left && left.owner === PLAYER && !left.units.length && dest !== from.town) toast(`${TOWNS[from.town].name} is left without a garrison.`);
  }
  /** Send the ticked units to a place more than a season off. They go as far as they can now and keep the order. */
  async function marchFar(dest) {
    if (busy || !src) return;
    const units = movers(), plan = far.get(dest);
    if (!units.length) { toast('Tick the units that should march.'); return; }
    if (!plan) { toast(isTown(dest) && state.rel[PLAYER][state.towns[dest].owner] !== 'war' && state.towns[dest].owner !== PLAYER ? 'You are at peace with them. Declare war first.' : 'There is no open road there.'); return; }
    const ids = units.map((u) => u.id), from = { ...src }, start = srcAt();
    if (!(await leaveCheck(from, ids, dest))) { follow(ids, from.town ?? -1); return; }
    busy = true; render();
    const out = await marchToward(state, from, ids, dest, hooks);
    follow(ids, from.town ?? -1);
    done();
    if (out) toast(`${out.army && out.army.at === start ? 'They set out next season' : 'On the march'} for ${placeName(dest)}: ${plural(plan.seasons, 'season')}${plan.hostile ? ' to its gates' : ''}.`);
    else emptied(from, dest);
  }
  /** The next of the player's armies or garrisons that has not been given anything to do this season. */
  function nextIdle() {
    const list = idleArmies().map((a) => ({ army: a.id }));
    if (!list.length) { toast('Every army in the field has its orders.'); return; }
    const k = list.findIndex((x) => x.army === armySel), pick = list[(k + 1) % list.length], a = R.armyById(state, pick.army);
    selectArmy(pick.army); glide(a.at);
  }
  /** After anything the player does: the Senate looks at it, the campaign is saved, the screen redrawn. */
  function done() {
    busy = false;
    if (R.checkMission(state) === 'done') toast('The Senate is pleased, and has voted you money.');
    save(state); render(); checkOver();
  }
  /** Storm a town from the player's siege lines, or sally from a besieged town of the player's. */
  async function siegeAct(act, to) {
    if (busy || !state.towns[to].siege) return;
    busy = true; render();
    await engage(state, act === 'storm' ? R.prepareStorm(state, to) : R.prepareSally(state, to), hooks);
    select(to);
    done();
  }
  /** Orders that an army in the panel takes where it stands: fight the enemy sharing its ground, or go inside the walls. */
  async function armyAct(act) {
    const a = R.armyById(state, armySel);
    if (busy || !a || a.f !== PLAYER) return;
    const ids = a.units.map((u) => u.id);
    if (act === 'enter') { R.enterTown(state, a, movers().map((u) => u.id)); follow(ids, a.at); return done(); }
    if (act === 'haltArmy') { delete a.goal; return done(); }
    busy = true; render();
    await attackHere(state, a, hooks);
    follow(ids);
    done();
  }

  async function endSeason() {
    if (busy) return; const own = state.career;
    busy = true; sel = -1; armySel = -1; src = null; picked = new Set(); render();
    fresh = { old: new Set(state.log), silver: Math.round(state.treasury[PLAYER]), after: 0, turn: state.turn + 1 }; fresh.after = fresh.silver;
    $('endTurn').textContent = 'The other powers move…';
    await endTurn(state, { ...hooks, ...(own?.phase === 'rise' ? { proposal: null, call: null } : {}), begun() { fresh.after = Math.round(state.treasury[PLAYER]); } });
    $('endTurn').textContent = 'End season';
    if (!own && !state.over && state.turn % 4 === 0 && !state.films?.march && await films.play('tale:march')) (state.films ??= {}).march = 1;
    if (own) { const now = state; busy = true; render(); const stay = await life().turned(); if (state !== now) return; busy = false; if (!stay && !root.hidden) { root.hidden = false; renderTop(); } }
    done();
  }

  let overShown = false;
  async function checkOver() {
    if (!state.over || overShown || state.career) return;
    overShown = true; await films.play(state.over === 'won' ? 'film:won' : 'film:lost');
    if (state.over === 'won') {
      const r = await ask(`<h2>Rome is mistress of the world</h2><p class="sub">${WIN_CITIES} great cities answer to the Senate, by ${R.dateOf(state.turn)}. The rest will follow, or they will not; either way the thing is decided.</p>${account()}
        <div class="btns"><button data-r="on" class="primary">Keep campaigning</button><button data-r="menu">Back to the menu</button></div>`);
      if (r === 'menu') onMenu();
    } else {
      await ask(`<h2>Rome has fallen</h2><p class="sub">Your last town is gone, in ${R.dateOf(state.turn)}. Someone else will write the histories.</p>${account()}<div class="btns"><button data-r="menu" class="primary">Back to the menu</button></div>`);
      onMenu(true);
    }
  }

  // ---------- the realm, and the chronicle ----------
  /** Every town of the player's on one page, with the orders that are given most often. */
  async function realm() {
    let r = '';
    for (;;) {
      const l = R.ledger(state, PLAYER), mine = R.townsOf(state, PLAYER), line = (name, n, why = '') => (n ? `<span title="${why}">${name} <b class="${n < 0 ? 'bad' : ''}">${n < 0 ? '−' : '+'}${Math.abs(n)}</b></span>` : '');
      const rows = mine.map((i) => {
        const t = state.towns[i], o = R.townOrder(state, i), why = R.canHoldGames(state, i);
        const cells = Object.keys(BUILDINGS).map((key) => {
          const b = BUILDINGS[key], next = R.planned(t, key), most = mostOf(i, key), full = next >= most, no = full ? null : R.canPlan(state, i, key), c = full ? 0 : buildCost(key, next), going = next - t.b[key];
          return `<td class="bcell"><button data-r="build:${i}:${key}" ${full || no ? 'disabled' : ''} title="${full ? (going ? 'Ordered' : 'Complete') : no || `${b.levels[next]}: ${c}, ${plural(buildTurns(key, next), 'season')}. ${b.effect}.`}"><span class="pips">${'●'.repeat(t.b[key])}<i>${'◐'.repeat(going)}</i>${'○'.repeat(b.max - next)}</span><small class="${c > state.treasury[PLAYER] ? 'bad' : ''}">${full ? (going ? 'ordered' : 'full') : c}</small></button></td>`;
        }).join('');
        const work = t.siege ? '<span class="bad">under siege</span>' : t.build ? `${BUILDINGS[t.build.key].levels[t.b[t.build.key]].toLowerCase()}, ${plural(t.build.left, 'season')}${t.plan?.length ? ` <small>then ${t.plan.length} more</small>` : ''}` : t.plan?.length ? 'waiting for money' : '<span class="dim">idle</span>';
        return `<tr><td><button class="link" data-r="go:${i}">${TOWNS[i].name}</button><small>${plural(t.units.length, 'unit')}${t.queue.length ? ` + ${t.queue.length}` : ''}${R.companiesAt(state, i).length ? ' · men for hire' : ''}</small></td><td>+${R.townIncome(state, i)}</td><td class="${o < 30 ? 'bad' : o < 50 ? 'warnish' : ''}">${o}<small>${orderWord(o)}</small></td><td><button data-r="tax:${i}" title="Tax: click to change">${TAXES[t.tax].name}</button></td><td><button data-r="games:${i}" ${why ? `disabled title="${why}"` : 'title="Hold games: the town is easier to hold for a season or two"'}>${R.gamesCost(state, i)}</button></td>${cells}<td class="dowhat">${work}</td></tr>`;
      }).join('');
      r = await ask(`<h2>Your realm</h2><p class="sub">Treasury <b>${Math.round(state.treasury[PLAYER])}</b>, <b class="${l.net < 0 ? 'bad' : ''}">${l.net >= 0 ? '+' : '−'}${Math.abs(l.net)}</b> a season</p>
        <div class="sums">${line('Towns', l.income)}${line('Governors and tax farmers', -l.admin, 'More towns, more hands in the purse')}${line('Lost from the hoard', -l.waste, `So much of anything over ${R.HOARD.over} goes missing each season. Spend it.`)}${line('Pay and bread for the army', -l.upkeep)}${line('Tribute', l.tribute)}</div>
        <table class="diplo realm"><tr><th>Town</th><th>Income</th><th>Order</th><th>Tax</th><th>Games</th>${Object.values(BUILDINGS).map((b) => `<th title="${b.effect}">${b.name.split(' ')[0]}</th>`).join('')}<th>Builders</th></tr>${rows}</table>
        <p class="hint">${say('Click', 'Tap')} a building to order its next level. Orders beyond the first wait their turn, and are paid for when work begins.</p><div class="btns"><button data-r="close" class="primary">Close</button></div>`, 'realmcard', true);
      const [act, a, key] = r.split(':'), i = +a;
      if (act === 'build') R.orderBuild(state, i, key);
      else if (act === 'tax') state.towns[i].tax = (state.towns[i].tax + 1) % TAXES.length;
      else if (act === 'games') R.holdGames(state, i);
      else { save(state); render(); if (act === 'go') { select(i); glide(i); } return; }
      renderTop();
    }
  }
  /** Everything the log remembers, season by season, the latest first. */
  async function chronicle() {
    let all = false;
    for (;;) {
      const bySeason = new Map();
      for (const l of state.log) if (all || l.tone) { if (!bySeason.has(l.turn)) bySeason.set(l.turn, []); bySeason.get(l.turn).push(l); }
      const r = await ask(`<h2>The chronicle</h2><div class="picks"><button data-r="mine" class="term${all ? '' : ' on'}">Rome's affairs</button><button data-r="all" class="term${all ? ' on' : ''}">All the world</button></div>
        <div class="chron">${[...bySeason.entries()].sort((a, b) => b[0] - a[0]).map(([turn, list]) => `<h3>${R.dateOf(turn)}</h3>${list.map((l) => `<p class="${l.tone}">${l.town >= 0 ? `<button class="link" data-r="go:${l.town}">${l.text}</button>` : l.text}</p>`).join('')}`).join('') || '<p class="hint">Nothing worth writing down yet.</p>'}</div>
        <div class="btns"><button data-r="close" class="primary">Close</button></div>`, true);
      if (r === 'all' || r === 'mine') { all = r === 'all'; continue; }
      if (r.startsWith('go:')) { select(+r.slice(3)); glide(+r.slice(3)); }
      return;
    }
  }
  /** How far he is towards the next level, as a bar; `was` marks where he stood before. */
  const rising = (h) => (h.level >= H.MOST ? '<p class="hint">There is nothing left that a battle can teach you.</p>' : `<div class="xp" title="${h.xp} of ${H.toNext(h.level)}"><i style="width:${(h.xp / H.toNext(h.level)) * 100}%"></i></div><p class="hint">${H.toNext(h.level) - h.xp} more to level ${h.level + 1}</p>`);
  /** What a battle he led has done for the player. */
  async function learned(ctx, you) {
    if (!you) return;
    const got = R.afterFight(state, ctx, you), h = state.hero;
    render();
    const r = await ask(`<h2>${got.up ? `You are now level ${h.level}` : 'What it taught you'}</h2><p class="sub">${got.up ? `${H.standing(h)}. ${got.up > 1 ? `There are ${got.up} things` : 'There is something'} to learn.` : 'Whatever else a battle is, it is instruction.'}</p>
      <table class="account">${got.lines.map(([what, n]) => `<tr><td>${what}</td><td class="${n < 0 ? 'bad' : ''}">${n < 0 ? '−' : '+'}${Math.abs(n)}</td></tr>`).join('') || '<tr><td>You did nothing worth remembering</td><td>0</td></tr>'}</table>
      ${rising(h)}
      ${got.spoil ? `<div class="prize"><img src="${pic('gear', gearOf(got.spoil, h.gear[got.spoil]))}" alt=""><p>From the body of ${got.from || 'their commander'} you take a prize: <b>${H.wears(h, got.spoil).name}</b>.<br><small>${H.says(H.wears(h, got.spoil).gives)}</small></p></div>` : ''}
      <div class="btns">${h.points ? '<button data-r="me" class="primary">Choose what to learn</button><button data-r="ok">Later</button>' : '<button data-r="ok" class="primary">Continue</button>'}</div>`);
    if (r === 'me') await me();
  }
  let fitting = null, fitter = null;
  /** The player himself: what he has learned, what he carries, and what he could have instead. */
  async function me() {
    const h = state.hero;
    // his figure takes a moment to load the first time, and the page does not wait for it
    fitter ??= import('./fitting.js').then((m) => m.createFitting()).then((f) => { fitting = f; hang(); }).catch((e) => { console.warn('no figure', e); modalEl.querySelector('.stand')?.remove(); fitting = false; });
    const hang = () => { const at = modalEl.querySelector('.stand'); if (!at || modalEl.hidden) return; if (fitting) { at.replaceChildren(fitting.canvas); fitting.wear(h); } else if (fitting === false) at.remove(); };
    for (let again = false; ; again = true) {
      const silver = Math.floor(state.career ? state.career.purse : state.treasury[PLAYER]);
      const skills = Object.entries(H.SKILLS).map(([k, s]) => `<div class="skill"><div><b>${s.name}</b> ${pips(h.skills[k], H.RANKS)}<p>${s.text}</p><p class="hint">Each rank: ${H.says(s.per)}</p></div>${h.points && h.skills[k] < H.RANKS ? `<button data-r="learn:${k}">Learn</button>` : ''}</div>`).join('');
      const knot = (k) => { const t = H.TREE[k], may = H.mayStudy(h, k); return `<${may === 'yes' ? `button data-r="study:${k}"` : 'div'} class="knot ${may}"><b>${t.name}</b><span class="hint">${H.says(t.gives)}</span><small>${t.text}</small><em>${may === 'has' ? 'Learned' : may === 'yes' ? 'Learn' : may === 'shut' ? `After ${H.TREE[t.needs].name.toLowerCase()}` : 'Next level'}</em></${may === 'yes' ? 'button' : 'div'}>`; };
      const tree = `<div class="tree"><div class="root">${knot('hand')}</div><div class="branches">${Object.entries(H.BRANCHES).map(([br, name]) => `<div class="branch"><h4>${name}</h4>${Object.keys(H.TREE).filter((k) => H.TREE[k].branch === br).sort((x, y) => H.TREE[x].row - H.TREE[y].row).map(knot).join('')}</div>`).join('')}</div></div>`;
      const gear = H.SLOTS.map((s) => {
        const on = H.wears(h, s), n = H.next(h, s), may = H.mayBuy(h, s, silver);
        const cell = (t, tier, cls) => `<div class="piece ${cls}"><img src="${pic('gear', gearOf(s, tier))}" alt=""><div><b>${t.name}</b><p>${t.text}</p><p class="hint">${H.says(t.gives) || 'What you started with'}</p></div></div>`;
        return `<div class="slot"><h4>${H.GEAR[s].name}</h4>${cell(on, h.gear[s], 'on')}${n ? `${cell(n, h.gear[s] + 1, may === 'yes' ? '' : 'far')}<button data-r="buy:${s}"${may === 'yes' ? '' : ' disabled'}>${may === 'level' ? `From level ${n.need}` : `${n.cost} silver`}</button>` : '<p class="hint best">There is no better to be had.</p>'}</div>`;
      }).join('');
      const p = ask(`<h2>Yourself <small>level ${h.level} · ${H.standing(h).toLowerCase()}</small></h2><p class="sub">${h.battles ? `${plural(h.battles, 'battle')} led in person, ${h.kills} killed by your own hand.` : 'You have yet to lead a battle in person. Those your officers settle teach you nothing.'}</p>
        <div class="self"><div class="stand"><p class="hint">Finding your armour…</p></div><div class="learn">${rising(h)}<h3>What you know${h.points ? ` <em>${plural(h.points, 'thing')} to learn</em>` : ''}</h3><div class="skills">${skills}</div></div></div>
        <h3>The bow${h.points ? ` <em>${plural(h.points, 'thing')} to learn</em>` : ''} <small>C takes it up in battle, on foot, on a wall or in the saddle</small></h3>${tree}
        <h3>What you carry <small>${state.career ? 'Your purse' : 'Treasury'}: ${silver}</small></h3><div class="gear">${gear}</div>
        <div class="btns"><button data-r="close" class="primary">Close</button></div>`, 'mine', again);
      hang();
      const [act, k] = (await p).split(':');
      if (act === 'learn') H.learn(h, k); else if (act === 'study') H.study(h, k); else if (act === 'buy') { if (state.career ? C.outfit(state, k) : R.outfitHero(state, k)) toast(`${H.wears(h, k).name}: yours.`); } else break;
      renderTop();
    }
    if (!busy) save(state);
    render();
  }
  /** The player's commanders and what is known of the enemy's: who they are, what they have done, and what they are worth. */
  async function officers() {
    const record = (g) => { const r = g.rec || { won: 0, lost: 0, towns: 0 }; return r.won + r.lost + r.towns ? [r.won + r.lost && `${r.won} won, ${r.lost} lost`, r.towns && `${plural(r.towns, 'town')} taken`].filter(Boolean).join(' · ') : 'He has yet to fight'; };
    const placed = (f) => [
      ...R.townsOf(state, f).flatMap((i) => state.towns[i].units.filter((u) => u.gen).map((u) => ({ g: u.gen, u, act: `go:${i}`, best: R.generalIn(state.towns[i].units) === u, where: `at ${TOWNS[i].name}`, governs: true, n: state.towns[i].units.length }))),
      ...state.armies.filter((a) => a.f === f).flatMap((a) => a.units.filter((u) => u.gen).map((u) => ({ g: u.gen, u, act: `army:${a.id}`, best: R.generalIn(a.units) === u, where: atPlace(a.at), n: a.units.length }))),
    ].sort((a, b) => b.g.cmd - a.g.cmd);
    const mine = placed(PLAYER).map(({ g, u, act, best, where, governs, n }) => `<div class="officer">${face(g, PLAYER, 'big')}<div class="who"><h3>${g.name} ${stars(g)}</h3>
        <p class="sub">Aged ${R.ageOf(state, g)}. ${governs ? (best ? `Governs ${where.slice(3)}` : `Serves ${where}`) : `In the field ${where}`}, riding with the ${(u.merc || UNITS[u.kind].name).toLowerCase()}${best && !governs ? `, ${plural(n, 'unit')} under him` : ''}.</p>
        <p class="hint">${record(g)}${g.cmd < 5 ? ` · ${plural(g.cmd + 1 - (g.wins || 0), 'more hard-won victory').replace('victorys', 'victories')} to his next star` : ''}</p></div>
        <div class="marks">${(g.traits || []).map((k) => `<p><span class="trait ${TRAITS[k].tone}">${TRAITS[k].name}</span> ${TRAITS[k].text}</p>`).join('') || '<p class="hint">Nobody has anything to say about him yet, good or bad.</p>'}
        ${g.deeds?.length ? `<ul class="deeds">${g.deeds.slice(-4).reverse().map(([t, x]) => `<li>${x}, ${R.dateOf(t)}</li>`).join('')}</ul>` : ''}</div><button data-r="${act}">Show</button></div>`).join('');
    const foes = FACTIONS.map((_, f) => f).filter((f) => f !== REBELS && f !== PLAYER && state.alive[f] && R.atWar(state, PLAYER, f)).flatMap((f) => placed(f).map((x) => ({ ...x, f })));
    const r = await ask(`<h2>Your commanders</h2>${mine || '<p class="hint">You have none. A captain who wins a hard fight may be raised to a command, and the Senate sends a young man now and then.</p>'}
      ${foes.length ? `<h3>Those you are fighting</h3><table class="diplo foes">${foes.map(({ g, f, act, where }) => `<tr><td>${face(g, f)}</td><td>${chip(f)}</td><td><button class="link" data-r="${act}">${g.name}</button> ${stars(g)}</td><td>${where}</td><td>${traits(g)}</td></tr>`).join('')}</table>` : ''}
      ${state.fallen?.length ? `<h3>The dead</h3><p class="dead">${state.fallen.slice().reverse().map((d) => `<b>${d.name}</b>, aged ${d.age}, ${d.how}, ${R.dateOf(d.turn)}`).join('<br>')}</p>` : ''}
      <div class="btns"><button data-r="close" class="primary">Close</button></div>`, 'officers');
    const [act, id] = r.split(':');
    if (act === 'go') { select(+id); glide(+id); } else if (act === 'army') { const a = R.armyById(state, +id); if (a) { if (a.f === PLAYER) selectArmy(a.id); centreOn(a.at); } }
  }
  /** The account of the war, for the end of it: { rows of figures, the best of the commanders }. */
  function account() {
    const y = R.tally(state), years = Math.max(1, Math.round(state.turn / 4)), best = [...R.generalsOf(state, PLAYER).map((u) => u.gen), ...(state.fallen || [])].filter((g) => g.rec?.won).sort((a, b) => b.rec.won - a.rec.won || b.cmd - a.cmd)[0];
    const row = (k, v) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`;
    return `<table class="account">${row('Years of war', years)}${row('Battles won and lost', `${y.won} and ${y.lost}`)}${row('Towns taken', `${y.taken}${y.sacked ? `, ${y.sacked} of them sacked` : ''}`)}${y.gone ? row('Towns lost', y.gone) : ''}${row('Romans who did not come home', y.dead.toLocaleString('en'))}${row('Others who did not', y.killed.toLocaleString('en'))}
      ${y.most ? row('The day that will be remembered', `${y.most.where}, ${R.dateOf(y.most.turn)}: ${y.most.n} of ${the(y.most.foe)}`) : ''}${best ? row('The name on the arch', `${best.name}, ${best.rec.won} won`) : ''}</table>`;
  }
  /** Step through the player's towns: the next in order, or the next with idle builders. */
  function stepTown(by, list = R.townsOf(state, PLAYER)) {
    if (!list.length) return;
    const k = list.indexOf(sel), i = k < 0 ? (list.find((j) => j > sel) ?? list[0]) : list[(k + by + list.length) % list.length];
    select(i); glide(i);
  }

  // ---------- diplomacy ----------
  const capital = (t) => t[0].toUpperCase() + t.slice(1);
  /** What a treaty would do to the player's purse, if it would do anything. */
  function money(o) {
    const p = T.purse(state, PLAYER, o), sign = (n) => (n < 0 ? '−' : '+') + Math.abs(Math.round(n));
    if (!p.now && p.season === p.before) return '';
    return `<p class="purse${p.short !== null ? ' bad' : ''}">Your treasury: ${Math.round(state.treasury[PLAYER] + p.now)}${p.season !== p.before ? `, and ${sign(p.season)} a season instead of ${sign(p.before)}` : ` after this, and ${sign(p.season)} a season`}.${p.short !== null ? ` You would run out of money ${p.short ? `in ${plural(p.short, 'season')}` : 'at once'}, and the treaty would break.` : ''}</p>`;
  }
  /** What stands between a power and the player besides war or peace, in a few words each. */
  function dealings(i) {
    const out = [], own = state.treaties.filter((x) => x.kind === 'tribute');
    if (R.treatyOf(state, 'trade', PLAYER, i)) out.push('markets open');
    if (state.truce[PLAYER][i] > 0 && state.rel[PLAYER][i] === 'peace') out.push(`peace sworn for ${plural(state.truce[PLAYER][i], 'season')}`);
    for (const x of own) { if (x.a === i && x.b === PLAYER) out.push(`pays you ${x.n} a season, ${x.left} left`); if (x.a === PLAYER && x.b === i) out.push(`you pay ${x.n} a season, ${x.left} left`); }
    for (const x of state.treaties) if (x.kind === 'march' && (x.a === i ? x.b === PLAYER : x.a === PLAYER && x.b === i)) out.push(`${x.a === PLAYER ? 'you have' : 'they have'} promised to march to ${TOWNS[x.i].name}, ${plural(x.left, 'season')} left`);
    const plan = state.rel[PLAYER][i] === 'ally' && (state.plans?.[i] || []).find((p) => R.armyById(state, p.army));
    if (plan) out.push(`their army is bound for ${TOWNS[plan.target].name}`);
    return out;
  }
  /** Who a power is at war with and allied to, leaving out the player. */
  function abroad(i) {
    const with_ = (rel) => FACTIONS.map((_, c) => c).filter((c) => c !== PLAYER && c !== REBELS && c !== i && state.alive[c] && state.rel[i][c] === rel).map((c) => FACTIONS[c].name), w = with_('war'), a = with_('ally');
    return [w.length && `<span class="war">at war with ${w.join(' and ')}</span>`, a.length && `<span class="ally">allied to ${a.join(' and ')}</span>`].filter(Boolean).join('; ') || 'at peace with the rest';
  }
  const might = (i) => { const s = R.factionStrength(state, i) / (R.factionStrength(state, PLAYER) || 1); return s > 1.5 ? 'far stronger than you' : s > 1.1 ? 'stronger than you' : s > 0.75 ? 'your equal' : 'weaker than you'; };
  async function diplomacy() {
    for (;;) {
      const rows = FACTIONS.map((f, i) => i).filter((i) => i !== PLAYER && i !== REBELS).map((i) => {
        if (!state.alive[i]) return `<tr class="gone"><td>${chip(i)}</td><td colspan="4">destroyed</td></tr>`;
        const rel = state.rel[PLAYER][i];
        return `<tr><td>${face(FACTIONS[i], i)}${chip(i)}</td><td>${plural(R.townsOf(state, i).length, 'town')}<small>${might(i)}</small></td><td class="rel ${rel}">${REL[rel]}${dealings(i).map((x) => `<small>${x}</small>`).join('')}</td><td>${capital(R.mood(state, PLAYER, i))}<small>${abroad(i)}</small></td><td class="acts"><button data-r="treat:${i}">Treat with them</button></td></tr>`;
      }).join('');
      const r = await ask(`<h2>Diplomacy</h2><table class="diplo"><tr><th>Power</th><th>Holds</th><th>With you</th><th>Mood, and the others</th><th></th></tr>${rows}</table><p class="said">A power at war with your enemy warms to you over time, and so does one that trades with you. Oath-breakers are remembered by everyone.</p><div class="btns"><button data-r="close" class="primary">Done</button></div>`, true);
      if (r === 'close') break;
      await treat(+r.split(':')[1]);
    }
  }
  /**
   * The table where terms are made with one power. `start` = an offer to begin from; `once` = they came to you, and one signature ends it.
   * Resolves to whether anything was signed.
   */
  async function treat(b, start = null, once = false) {
    const fresh = () => ({ a: PLAYER, b, both: R.atWar(state, PLAYER, b) ? ['peace'] : [], give: [], ask: [] });
    let o = start || fresh(), said = '', signed = false;
    const sum = (side, kind) => o[side].find((t) => t.kind === kind)?.n || 0, has = (side, kind, key, v) => o[side].some((t) => t.kind === kind && t[key] === v);
    while (state.alive[b]) {
      T.tidyOffer(state, o);
      const rel = state.rel[PLAYER][b], open = T.openTerms(state, PLAYER, b), ally = o.both.includes('alliance');
      const w = T.answer(state, o), nothing = !o.both.length && !o.give.length && !o.ask.length, yes = !nothing && !w.no && w.score >= 0;
      const tick = (on, r, name, title = '', off = false) => `<button data-r="${r}" class="term${on ? ' on' : ''}" ${off ? 'disabled' : ''} title="${title}">${name}</button>`;
      const both = Object.keys(T.BOTH).filter((k) => open[k]).map((k) => tick(o.both.includes(k), `both:${k}`, T.BOTH[k].name, T.BOTH[k].text, ally && (k === 'pact' || k === 'trade'))).join('');
      const side = (key, who, other) => {
        const step = (kind, label, small, big) => { const n = sum(key, kind), paying = kind === 'tribute' && state.treaties.some((x) => x.kind === 'tribute' && x.a === who && x.b === other); return paying ? '' : `<div class="step"><span>${label}</span><button data-r="${key}:${kind}:-${big}" ${n ? '' : 'disabled'}>−${big}</button><button data-r="${key}:${kind}:-${small}" ${n ? '' : 'disabled'}>−${small}</button><b>${n}</b><button data-r="${key}:${kind}:${small}">+${small}</button><button data-r="${key}:${kind}:${big}">+${big}</button></div>`; };
        const towns = T.townsToCede(state, who).map((i) => tick(has(key, 'town', 'i', i), `${key}:town:${i}`, TOWNS[i].name, `Worth about ${TOWNS[i].income} a season`)).join(''), marches = T.marchesToAsk(state, who, other).map((i) => tick(has(key, 'march', 'i', i), `${key}:march:${i}`, state.towns[i].owner === other ? `Relieve ${TOWNS[i].name}` : TOWNS[i].name, `${the(state.towns[i].owner, true)} ${verb(state.towns[i].owner, 'hold')} it. The army must be there within two years.`)).join(''), wars = T.warsToJoin(state, who, other).map((c) => tick(has(key, 'war', 'c', c), `${key}:war:${c}`, `War on ${the(c)}`)).join('');
        return `${step('gold', 'Silver, now', 10, 100)}${step('tribute', 'A season, 3 years', 10, 50)}${towns ? `<p class="lab">Towns</p><div class="picks">${towns}</div>` : ''}${marches ? `<p class="lab">March on</p><div class="picks">${marches}</div>` : ''}${wars ? `<p class="lab">Join a war</p><div class="picks">${wars}</div>` : ''}`;
      };
      const verdict = nothing ? ['', 'Nothing is on the table yet.'] : yes ? ['good', 'They would sign this.'] : w.no ? ['bad', `They will not hear of it. ${w.no}.`] : ['bad', w.score > -80 ? 'They are close to signing, but want a little more.' : w.score > -400 ? 'They want a good deal more than this.' : 'They are a long way from signing this.'];
      const why = nothing ? '' : w.parts.slice(0, 5).map((p) => `<li class="${p.v > 0 ? 'good' : 'bad'}"><i>${p.v > 0 ? '+' : '−'}${Math.abs(p.v)}</i>${p.why}</li>`).join('');
      const feel = T.feelings(state, b).slice(0, 4).map((x) => `<li class="${x.v > 0 ? 'good' : 'bad'}"><i>${x.now ? (x.v > 0 ? 'rising' : 'falling') : (x.v > 0 ? '+' : '−') + Math.abs(x.v)}</i>“${x.why}”</li>`).join(''), st = Math.round(state.standing[b][PLAYER]);
      const r = await ask(`<h2>Treating with ${the(b)}</h2>
        <p class="sub"><span class="rel ${rel}">${REL[rel]}</span>${dealings(b).length ? ` · ${dealings(b).join(' · ')}` : ''} · ${plural(R.townsOf(state, b).length, 'town')}, ${might(b)} · ${abroad(b)}</p>
        <div class="regard"><span>Their regard for you: ${R.mood(state, PLAYER, b)}</span><div class="scale"><i style="left:${50 + st / 2}%"></i></div></div>${feel ? `<ul class="why">${feel}</ul>` : ''}
        ${both ? `<h3>Both sides swear</h3><div class="picks">${both}</div>` : ''}
        <div class="forces"><div><h3>You give</h3>${side('give', PLAYER, b)}</div><div><h3>You ask</h3>${side('ask', b, PLAYER)}</div></div>
        ${money(o)}
        <h3>Their answer</h3><p class="verdict ${verdict[0]}">${verdict[1]}</p>${why ? `<ul class="why">${why}</ul>` : ''}${said ? `<p class="said">${said}</p>` : ''}
        <div class="btns"><button data-r="sign" class="primary" ${yes ? '' : 'disabled'}>Sign it</button><button data-r="price" ${nothing || yes || w.no ? 'disabled' : ''}>What would it take?</button><button data-r="back">${once ? 'Leave the table' : 'Back'}</button></div>
        ${once ? '' : `<div class="btns minor">${rel === 'ally' ? '<button data-r="end">End the alliance</button>' : ''}${rel === 'war' ? '' : '<button data-r="war">Declare war</button>'}</div>`}`, true, true);
      said = '';
      const [act, kind, v] = r.split(':');
      if (act === 'back') break;
      if (act === 'sign') {
        T.strike(state, o); save(state); render(); signed = true;
        if (once || state.over) break;
        o = fresh(); said = 'It is sworn, and written down twice.';
      } else if (act === 'price') {
        const t = T.sweeten(state, o);
        if (t) { o = t; said = 'Your envoys come back with a figure.'; } else said = 'Your envoys come back shaking their heads. There is not enough silver in Rome for it.';
      } else if (act === 'both') { if (o.both.includes(kind)) o.both = o.both.filter((k) => k !== kind); else o.both.push(kind); }
      else if (act === 'give' || act === 'ask') {
        const list = o[act], key = kind === 'town' || kind === 'march' ? 'i' : kind === 'war' ? 'c' : 'n', old = list.find((t) => t.kind === kind && (key === 'n' || t[key] === +v));
        if (key !== 'n') { if (old) list.splice(list.indexOf(old), 1); else list.push({ kind, [key]: +v }); }
        else { const most = kind === 'gold' ? Math.floor(Math.max(0, state.treasury[act === 'give' ? PLAYER : b]) / 10) * 10 : 500, n = Math.max(0, Math.min(most, (old?.n || 0) + +v)); if (old) old.n = n; else if (n) list.push({ kind, n }); }
      } else if (act === 'end') {
        if (await ask(`<h2>End the alliance?</h2><p class="sub">${the(b, true)} will take it badly, though not so badly as a betrayal. There will be a year's truce.</p><div class="btns"><button data-r="yes" class="primary">End it</button><button data-r="no">Let it stand</button></div>`) === 'yes') { R.endAlliance(state, PLAYER, b); save(state); render(); o = fresh(); }
      } else if (act === 'war') {
        const truce = state.truce[PLAYER][b] > 0, friends = FACTIONS.map((_, c) => c).filter((c) => c !== PLAYER && c !== b && c !== REBELS && state.alive[c] && state.rel[b][c] === 'ally').map((c) => the(c));
        const q = await ask(`<h2>War with ${the(b)}?</h2><p class="sub">${rel === 'ally' ? 'They are your allies; every power will remember the betrayal.' : truce ? 'You have sworn to keep the peace; every power will take note.' : 'You are at peace with them.'}${friends.length ? ` ${capital(friends.join(' and '))} may come to their help.` : ''}</p><div class="btns"><button data-r="yes" class="primary">Declare war</button><button data-r="no">Stay your hand</button></div>`);
        if (q === 'yes') { R.declareWar(state, PLAYER, b); save(state); render(); o = { ...fresh(), both: [] }; said = `You are at war with ${the(b)}.`; }
      }
    }
    return signed;
  }

  // ---------- clicks ----------
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b || busy || modalEl.contains(b)) return;
    const act = b.dataset.act, i = +b.dataset.i, k = b.dataset.k;
    if (act === 'goto') { select(i); glide(i); }
    else if (act === 'army') { selectArmy(i); const a = R.armyById(state, i); if (a) glide(a.at); }
    else if (act === 'look') { if (isTown(i)) select(i); glide(i); }
    else if (act === 'close') select(-1);
    else if (act === 'tuck') tuck(!shut0);
    else if (act === 'dock') { dock(k); if (root.dataset.dock && upright()) tuck(true); }
    else if (act === 'more') $('topbar').classList.toggle('open');
    else if (act === 'goAim') { const n = aim; aim = -1; $('way').hidden = true; if (ways.has(n)) marchTo(n); else if (far.has(n)) marchFar(n); }
    else if (act === 'noAim') { aim = -1; findPlan(); drawSigns(); layout(); }
    else if (act === 'march') marchTo(+b.dataset.to);
    else if (act === 'marchFar') marchFar(+b.dataset.to);
    else if (act === 'attackHere' || act === 'enter' || act === 'haltArmy') armyAct(act);
    else if (act === 'merge') { const n = R.mergeUnits(state, src); toast(n ? `${plural(n, 'unit')} struck off the rolls; the rest are nearer full strength.` : 'The men are shared out among fewer, fuller ranks.'); picked = new Set([...picked].filter((id) => (src.town !== undefined ? state.towns[src.town].units : R.armyById(state, src.army)?.units || []).some((u) => u.id === id))); done(); }
    else if (act === 'command') { e.preventDefault(); if (R.giveCommand(state, src, i)) done(); }
    else if (act === 'next') nextIdle();
    else if (act === 'tax') { state.towns[sel].tax = i; render(); }
    else if (act === 'games') { R.holdGames(state, sel); render(); }
    else if (act === 'storm' || act === 'sally') siegeAct(act, i);
    else if (act === 'guard') { if (R.setGuard(state, i, k)) render(); }
    else if (act === 'work') { if (R.setWork(state, i, k)) render(); }
    else if (act === 'build') { R.orderBuild(state, sel, k); render(); }
    else if (act === 'cancelPlan') { R.cancelPlan(state, sel, i); render(); }
    else if (act === 'tab') { tab = k; render(); side.scrollTop = 0; }
    else if (act === 'step') stepTown(i);
    else if (act === 'nextWork') { tab = 'works'; stepTown(1, R.idleTowns(state, PLAYER)); }
    else if (act === 'hire') { const u = R.hire(state, sel, i); if (u) { toast(`${u.merc} ${/s$/.test(u.merc) || /foot|horse|bowmen|slingers|hire|Gaesatae/i.test(u.merc) ? 'take' : 'takes'} your silver.`); save(state); render(); } }
    else if (act === 'mode') setMode(k);
    else if (act === 'fold') { folded = !folded; renderLog(); }
    else if (act === 'realm') realm();
    else if (act === 'chronicle') chronicle();
    else if (act === 'officers') officers();
    else if (act === 'me') me();
    else if (act === 'cancelBuild') { R.cancelBuild(state, sel); render(); }
    else if (act === 'recruit') { R.recruit(state, sel, k); render(); }
    else if (act === 'cancelRecruit') { R.cancelRecruit(state, sel, i); render(); }
    else if (act === 'diplomacy') diplomacy();
    else if (act === 'treat') treat(i);
    else if (act === 'life') { if (!busy) { save(state); root.hidden = true; life().open(); } }
    else if (act === 'save') { save(state); toast('Campaign saved.'); }
    else if (act === 'menu') { save(state); onMenu(); }
  });
  side.addEventListener('change', (e) => {
    const id = +e.target.dataset.unit; if (!id) return;
    if (e.target.checked) picked.add(id); else picked.delete(id);
    render();
  });
  $('endTurn').addEventListener('click', endSeason);
  if (PHONE) root.addEventListener('click', (e) => { const b = e.target.closest('button'), t = e.target.closest('[title]'); if (b?.closest('#topbar') && b.dataset.act !== 'more') $('topbar').classList.remove('open'); if (t && !b && !t.closest('label') && t.title) toast(t.title); }); // (what a mouse would be told by resting on a thing)
  window.addEventListener('keydown', (e) => {
    if (root.hidden || busy || !state || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#settings')) return;
    if (!modalEl.hidden) { if (e.key === 'Escape') modalEl.querySelector('[data-r="close"]')?.click(); return; }
    const key = e.key.toLowerCase(), act = { tab: nextIdle, r: realm, c: chronicle, g: officers, h: me, l: () => { if (state.career) { save(state); root.hidden = true; life().open(); } }, d: () => { if (state.career?.phase !== 'rise') diplomacy(); }, m: () => { const l = Object.keys(MODES); setMode(l[(l.indexOf(mode) + 1) % l.length]); }, ',': () => stepTown(-1), '.': () => stepTown(1), escape: () => select(-1) }[key];
    if (act) { e.preventDefault(); act(); }
  });

  return {
    start(s) {
      state = s; sel = -1; armySel = -1; src = null; picked = new Set(); ways = new Map(); busy = false; overShown = false; fresh = null; tab = 'troops'; tinted = ''; over = -1; afield = []; modalEl.hidden = true;
      root.hidden = false; queueMicrotask(wake); view?.resize(); if (PHONE) { shut0 = false; root.dataset.dock = ''; fit(); }
      const home = R.townsOf(state, PLAYER)[0] ?? 0;
      if (view) centreOn(home, view.least * 2.6); else centreOn(home, 2.6);
      render(); if (!s.career) checkOver();
    },
    show(on) { root.hidden = !on; if (on) { view?.resize(); fit(); render(); } }, me,
    /** The player leaves the campaign for the menu: nothing more is to be shown of it. */
    get busy() { return busy; },
    hooks, get view() { return view; }, get land() { return making; }, march: marchTo, marchFar, siegeAct, select, selectArmy, endSeason, get state() { return state; },
  };
}
