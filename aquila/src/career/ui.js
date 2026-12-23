// The pages of a career: the city and what a man does there, the Senate, his house, his people, the vote; the scenes that happen to him,
// and the cut scenes. All of it is laid over a live stage (theatre.js). The rules are in career.js.
import * as F from './floor.js';
import { AIMS, NATURES, namesOf } from './intrigue.js';
import { PLAYER, FACTIONS, TOWNS, UNITS } from '../campaign/data.js';
import * as R from '../campaign/rules.js';
import * as H from '../campaign/hero.js';
import * as C from './career.js';
import * as S from './scenes.js';
import { STOCKS, FORENAMES, FAMILIES, SURNAMES, OFFICES, rankOf, BLOCS, WEIGHTS, CAST, COMPANIONS, BRIDES, ROOMS, RETINUE_MOST } from './people.js';
import { BACK, CUTS, WEAR, IN_TOWN, settingOf, clientFace } from './backdrops.js';
import { faceStyle, viewStyle } from './pictures.js';
import './career.css';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), FAST = new URLSearchParams(location.search).has('fast');
const num = (n) => Math.round(n).toLocaleString('en'), sign = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))}`, plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'], ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const pic = (id, cls = '') => `<span class="cface ${cls}" style="${faceStyle(id)}"></span>`, view = (id, cls = '') => `<span class="cview ${cls}" style="${viewStyle(id)}"></span>`;
const chipsOf = (list = []) => (list.length ? `<div class="chips">${list.map((c) => `<span class="${c.good ? 'up' : 'down'}">${c.good ? '▲' : '▼'} ${c.name}${c.n ? ` ${sign(c.n)}` : ''}</span>`).join('')}</div>` : '');
const meter = (name, v, title = '', cls = '') => `<div class="cmeter ${cls}" title="${title}"><span>${name}</span><i><b style="width:${Math.max(0, Math.min(100, v))}%"></b></i><em>${Math.round(v)}</em></div>`;
const heroFace = (c, armed = false) => `hero${c.me.face}${armed ? 'a' : ''}`;
const moodOf = (rel) => (rel <= -50 ? 'Your enemy' : rel < -18 ? 'Cold' : rel < 18 ? 'Civil' : rel < 50 ? 'Friendly' : 'Your friend');

/** What he wears today. */
export function dressFor(c, where = c.place) { if (where === 'province') return 'officer'; if (c.phase === 'dictator') return { base: 'praetexta', wreath: '#4f6b36' }; if (c.race) return 'candida'; return rankOf(C.inOffice(c) || 'none') >= rankOf('aedile') ? 'praetexta' : 'toga'; }
/** What stands in his house. */
export function houseOf(c) { return { has: { ...c.rooms }, trophies: c.trophies, rich: Math.min(2, Math.floor(Object.keys(c.rooms).length / 2) + (c.rank >= 4 ? 1 : 0)), statue: c.rooms.statue ? heroFace(c) : null }; }
const houseKey = (c) => 'villa ' + JSON.stringify([Object.keys(c.rooms).sort(), c.trophies.length, c.rank >= 4, c.me.face]);

export function createCareerUI({ root, save, onMenu, endSeason, toMap, skirmish, self }) {
  root.innerHTML = `<canvas class="stage"></canvas><div class="bars"><i></i><i></i></div><div class="black"></div><div class="caption"></div>
    <header></header><nav></nav><main></main><div class="hint-walk" hidden></div><section class="scene" hidden></section><div class="load"><span>One moment…</span></div>`;
  const $ = (q) => root.querySelector(q), canvas = $('canvas'), head = $('header'), nav = $('nav'), main = $('main'), box = $('.scene'), black = $('.black'), caption = $('.caption'), load = $('.load');
  let state = null, page = 'city', theatre = null, loading = null, failed = false, choice = null, result = null, busy = false, setting = '', token = 0, walker = null, click = null;
  const c = () => state.career;

  // ---------- the stage ----------
  async function stage() { if (failed) return null; loading ??= import('./theatre.js').then((m) => m.createTheatre(canvas)).then((t) => (theatre = t)).catch((e) => { console.warn('no stage', e); failed = true; canvas.hidden = true; return null; }); return theatre || loading; }
  let line = Promise.resolve(); const inTurn = (f) => (line = line.then(f, f)); // (one change of scenery at a time)
  /** Sets a place behind the page. mode: 'page' leaves the left clear, 'scene' the foot. */
  async function setBack(name, mode = 'page', { who = null, mood = null, extra = null, force = false, light = null, face = null, spot = null } = {}) {
    const key = [name, mode, who, mood, JSON.stringify(extra || 0), JSON.stringify(dressFor(c())), houseKey(c()), light, spot ? 1 : 0].join('|'); if (key === setting && !force) return; setting = key; const mine = ++token;
    if (!theatre) load.classList.add('on'); else fade(true); await inTurn(async () => { const t = await stage(); if (!t || mine !== token) return; const b = spot ? { ...BACK[name], ...spot, extra: [], hero: { ...BACK[name].hero, ...spot.hero }, who: { ...BACK[name].who, ...spot.who } } : BACK[name], home = b.at[0] === 'villa', opts = home ? houseOf(c()) : b.at[1];
    try {
      if (theatre) await sleep(FAST ? 0 : 160); await t.set(b.at[0], opts, home ? houseKey(c()) : b.at[2] || b.at[0]); if (mine !== token) return; t.setLight(light || b.light, b.over); t.walk = null; const cast = [];
      const civil = !/^(camp|river)$/.test(name), h = { id: heroFace(c()), name: 'hero', dress: b.hero?.dress || (civil ? dressFor(c(), 'rome') : 'officer'), ...b.hero, ...(who ? { look: who } : {}), ...(face ? { mood: face } : {}) };
      if (!b.none) cast.push(h); if (who && b.who && (WEAR[who] || who.startsWith('hero'))) cast.push({ id: who, dress: b.who.dress || (civil && IN_TOWN[who]) || WEAR[who], ...b.who, look: 'hero', mood }); for (const e of b.extra || []) if (e.id !== who) cast.push(e); for (const e of extra || []) cast.push(e);
      await t.cast(cast); if (mine !== token) return; const cam = { ...b[mode] }; if (mode === 'scene') cam.eye = cam.eye.map((v, i) => v + (cam.at[i] - v) * 0.27); t.frame({ ...cam, side: mode === 'page' ? 0.34 : 0, to: { eye: cam.eye.map((v, i) => v + (cam.at[i] - v) * 0.06 + (i === 0 ? 0.12 : 0)), at: cam.at }, t: 26 }); t.start();
    } catch (e) { console.error('stage', e); }
    if (mine !== token) return; load.classList.remove('on'); fade(false); if (who && mode === 'scene') t.person(who)?.say(3.2); });
  }
  const fade = (on) => { black.classList.toggle('on', on); };

  // ---------- cut scenes ----------
  let skip = null;
  async function cut(name, x = {}) {
    const t = await stage(); if (!t) return; busy = true; setting = ''; token++; await line; const Hh = { id: heroFace(c()), name: 'hero' }, o = x.office ? OFFICES[rankOf(x.office)] : null, shots = CUTS[name](Hh, c(), { ...x, name: o?.name || '', rank: o ? rankOf(o.key) : 0, dress: o && rankOf(o.key) >= 3 ? 'praetexta' : 'toga' }); let over = false;
    root.classList.add('film'); main.innerHTML = ''; box.hidden = true; fade(true); caption.innerHTML = ''; const stop = () => { skip?.(); }, end = (e) => { if (e.key === 'Escape') over = true; if (/^(Escape| |Enter)$/.test(e.key)) { e.preventDefault(); stop(); } }; canvas.addEventListener('click', stop); window.addEventListener('keydown', end, true);
    await sleep(FAST ? 0 : 500);
    for (const s of shots) {
      if (over) break; try {
        const home = s.place[0] === 'villa'; await t.set(s.place[0], home ? houseOf(c()) : s.place[1], home ? houseKey(c()) : s.place[2]); t.setLight(s.light, s.over); t.walk = null; await t.cast((s.cast || []).map((a) => ({ ...a, dress: a.dress || WEAR[a.id] || 'toga', look: a.look === Hh.id ? 'hero' : a.look })));
        for (const [i, a] of (s.cast || []).entries()) if (a.talk) t.people[i].say(s.t - 1); t.frame(s); if (s.march) t.onFrame = (dt) => { for (const p of t.people) if (/Walk/.test(p.info.clip || '')) { p.root.position.x += Math.sin(p.root.rotation.y) * s.march[1] * dt; p.root.position.z += Math.cos(p.root.rotation.y) * s.march[1] * dt; } }; else t.onFrame = null; t.start(); load.classList.remove('on');
      } catch (e) { console.error('cut', e); }
      caption.innerHTML = `<p>${s.text}</p>`; fade(false); await Promise.race([sleep(FAST ? 500 : s.t * 1000), new Promise((r) => { skip = r; })]); skip = null; fade(true); await sleep(FAST ? 60 : 420); t.onFrame = null;
    }
    canvas.removeEventListener('click', stop); window.removeEventListener('keydown', end, true); caption.innerHTML = ''; root.classList.remove('film'); busy = false; t.clearPeople();
  }

  // ---------- scenes ----------
  /** Shows a scene and waits until he has chosen, and read what came of it. */
  async function play(item) {
    if (item.id === 'election') return election(); if (item.id === 'debate') return debate(item.x.law);
    const set = S.stage(state, item); if (!set) return; root.classList.add('scening'); main.innerHTML = ''; result = null;
    if (set.cut && CUTS[set.cut]) await cut(set.cut, item.x || {});
    const where = settingOf(set.pic, c().place === 'rome'), who = set.who && (WEAR[set.who] || /^hero/.test(set.who)) ? set.who : null; setBack(where, 'scene', { who, force: true, light: set.pic === 'night' && where === 'camp' ? 'night' : null });
    const name = who ? CAST[who]?.call || COMPANIONS[who]?.name || BRIDES[who]?.name || (who === 'mother' ? 'Your mother' : '') : '';
    const pick = await show(`<h2>${set.title}</h2>${name ? `<p class="speaker">${name}</p>` : ''}${paras(set.text)}<div class="choices">${set.options.map((o, k) => `<button data-k="${k}"${o.no ? ' disabled' : ''} class="${o.grave ? 'grave' : ''}"><b>${o.label}</b><small>${o.no || o.hint || ''}</small></button>`).join('')}</div>`);
    const o = set.options[+pick]; let r = S.choose(state, set, +pick); if (o.face) theatre?.person('hero')?.face({ [o.face]: 0.9 });
    if (r.battle) { await show(`<h2>${r.battle.title || set.title}</h2>${paras(r.text)}<div class="choices"><button data-k="0" class="grave"><b>Draw your sword</b><small>This is fought on the field</small></button></div>`); const out = await fightScene(r.battle); r = S.fought(state, r.battle, out); setBack(where, 'scene', { who, force: true }); }
    if (r.text) await show(`<h2>${set.title}</h2>${paras(r.text)}${chipsOf(r.chips)}<div class="choices one"><button data-k="0"><b>Go on</b></button></div>`, true);
    root.classList.remove('scening'); box.hidden = true; save(state);
  }
  async function fightScene(b) {
    theatre?.stop(); root.hidden = true; const out = await skirmish(b); root.hidden = false; return out;
  }
  const paras = (t) => String(t).split(/\n+/).filter(Boolean).map((p) => `<p>${p}</p>`).join('');
  function show(html, quick = false) { box.innerHTML = `<div class="in">${html}</div>`; box.hidden = false; box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); void quick; return new Promise((res) => { click = (e) => { const k = e.target.closest?.('[data-k]') || e.k; if (!k || k.disabled) return; click = null; res(k.dataset.k); }; }); }
  box.addEventListener('click', (e) => click?.(e));
  window.addEventListener('keydown', (e) => { if (root.hidden || busy) return; if (!box.hidden && click) { const n = +e.key - 1, b = box.querySelectorAll('[data-k]'); if (b[n] && !b[n].disabled) { e.preventDefault(); click({ target: b[n] }); } else if ((e.key === 'Enter' || e.key === ' ') && b.length === 1) { e.preventDefault(); click({ target: b[0] }); } return; } if (walker && e.key === 'Escape') { e.preventDefault(); leaveHouse(); } });
  async function drain() { while (c().queue.length) { const it = c().queue.shift(); await play(it); if (c().phase === 'over') { c().queue = []; break; } } save(state); }

  // ---------- the floor of the Senate ----------
  /** A law is debated: he takes a side, speaks, is answered, and the house divides. */
  async function debate(id) {
    const L = F.LAWS[id]; if (!L) return; const k = c(), G = F.SIDES, near = [-0.85, -2.7], far = [1.35, -3.5]; root.classList.add('scening'); box.hidden = true; main.className = 'floor'; main.innerHTML = ''; result = null;
    const foe = F.against(k, F.rise(structuredClone(state), id, 1))[0], first = L.by && !k.people[L.by].dead ? L.by : foe || 'corvinus'; let set = null;
    // whoever has the floor is brought to the middle of it, and the camera goes to him
    const look = (who) => { if (!theatre?.running) return; const me = who === 'hero', at = me ? near : far; theatre.frame({ eye: me ? [0.75, 1.62, 0.1] : [-0.55, 1.62, -0.75], at: [at[0] + (me ? 0.15 : 0), 1.42, at[1]], fov: 33, side: 0.36, keySide: me ? 1 : -1, to: { eye: me ? [0.6, 1.6, -0.35] : [-0.4, 1.6, -1.15], at: [at[0] + (me ? 0.15 : 0), 1.44, at[1]] }, t: 16 }); theatre.person(who)?.say(4.5); };
    const bring = async (who) => { if (set !== who) { set = who; await setBack('senate', 'page', { who, force: true, spot: { hero: { at: near, turn: 0.55 }, who: { at: far, turn: -0.35, clip: 'Idle_Talking_Loop' } } }); } look(who); };
    void bring(first);
    const side = (h) => `${pic(h)}`, bars = (D) => { const t = F.tally(D); return `<div class="house"><b>${t.yes}</b><i><b style="width:${(t.yes / F.HOUSE) * 100}%"></b><u></u></i><b>${t.no}</b></div><div class="housekey"><span>For the law</span><span>${F.MOST} carries it</span><span>Against</span></div><div class="benches">${Object.entries(G).map(([g, S]) => `<div>${S.head && !k.people[S.head].dead ? side(S.head) : '<span class="cface none"></span>'}<span>${S.name}</span><i title="${t.by[g]} of ${S.seats} for the law"><b style="width:${(t.by[g] / S.seats) * 100}%"></b></i><em>${t.by[g]}<small> of ${S.seats}</small></em></div>`).join('')}</div>`; };
    const pick = (html) => { main.innerHTML = html; main.scrollTop = 0; return new Promise((res) => { main.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b || b.disabled) return; e.stopPropagation(); main.onclick = null; res(b.dataset.f); }; }); };
    const head = `<small class="over">The Senate is sitting</small><h2>${L.name}</h2>`, C0 = C.chips(); void C0;
    const D0 = F.rise(structuredClone(state), id, 0), stand = await pick(`${head}${paras(L.text)}<h3>How the house stands <small>before anyone has spoken</small></h3>${bars(D0)}<div class="pleas three"><button data-f="1"><b>Speak for it</b><small>${Object.entries(L.mind).filter(([g, v]) => v >= 0.3 && G[g].head && !k.people[G[g].head].dead).map(([g]) => CAST[G[g].head].call).join(' and ') || 'Nobody of any weight'} will thank you</small></button><button data-f="-1"><b>Speak against it</b><small>${Object.entries(L.mind).filter(([g, v]) => v <= -0.3 && G[g].head && !k.people[G[g].head].dead).map(([g]) => CAST[G[g].head].call).join(' and ') || 'Nobody of any weight'} will thank you</small></button><button data-f="0"><b>Have a cold</b><small>Stay at home. It will be noticed, a little</small></button></div>`);
    let out;
    if (stand === '0') out = F.stayAway(state, id);
    else {
      const D = F.rise(state, id, +stand), own = D.side > 0 ? L.pro : L.con; let told = `<p class="said">You rise. Three hundred men look at you, some of them awake.</p>`, sun = false; const wait = bring(F.against(k, D)[0] || first); void wait;
      while (D.round < F.ROUNDS && !sun) {
        const friends = F.mayAsk(k, D), last = D.round === F.ROUNDS - 1;
        const key = await pick(`${head}<p class="sub">You are speaking ${D.side > 0 ? 'for' : 'against'} it. ${last ? 'You may speak once more before they divide.' : `You may speak ${['', 'once', 'twice', 'three times'][F.ROUNDS - D.round]} before they divide.`}</p>${bars(D)}<div class="told">${told}</div><div class="pleas">${Object.entries(F.PLEAS).map(([p, P]) => { const like = Object.keys(G).filter((g) => P.likes[g] >= 0.4).map((g) => G[g].name.replace(/^(The|Friends of) /, '').toLowerCase().replace('crassipes', 'Crassipes').replace('felix', 'Felix')); return `<button data-f="${p}" class="${own[p] ? 'apt' : ''} ${D.used.includes(p) ? 'used' : ''}"><b>${P.name}</b><small>${D.used.includes(p) ? 'You have used this' : own[p] ? 'You have something good for this' : P.hint}</small><em>Sways ${like.join(', ')}</em></button>`; }).join('')}</div><div class="asides">${friends.map((h) => `<button data-f="ask:${h}">Look at ${CAST[h].call}<small>He will bring his friends round. He will remember it</small></button>`).join('')}${F.maySun(k, D) ? '<button data-f="sun">Talk until sunset<small>The law dies tonight. Nobody will love you for it</small></button>' : ''}</div>`);
        if (key === 'sun') { sun = true; break; }
        if (key.startsWith('ask:')) { const who = key.slice(4), t = F.ask(state, D, who); await bring(who); told = `<p>${t}</p>${chipsOf(C.chips())}`; continue; }
        const r = F.speak(state, D, key); look('hero'); const swing = (r.answer ? r.after.yes : r.after.yes) - r.before.yes, mine = swing * D.side; void mine;
        const moved = Object.entries(r.moved).filter(([, v]) => Math.abs(v) > 3).sort((a, b) => b[1] - a[1]).map(([g, v]) => `<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'} ${G[g].name}</span>`).join('');
        told = `<p class="said">${r.said}</p><div class="chips">${moved}</div>`;
        if (r.answer) { await pick(`${head}<p class="sub">You are speaking ${D.side > 0 ? 'for' : 'against'} it.</p>${bars({ ...D, lean: Object.fromEntries(Object.keys(D.lean).map((g) => [g, D.lean[g] + r.answer.moved[g] * -D.side])) })}<div class="told">${told}</div><div class="pleas one"><button data-f="on"><b>${CAST[r.answer.who].call} is getting up</b><small>Let him answer</small></button></div>`); await Promise.race([bring(r.answer.who), sleep(FAST ? 50 : 1500)]); const back = Object.entries(r.answer.moved).filter(([, v]) => Math.abs(v) > 3).map(([g, v]) => `<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'} ${G[g].name}</span>`).join(''); told = `<p>${r.answer.text}</p><div class="chips">${back}</div>`; }
      }
      if (!sun) await pick(`${head}<p class="sub">The consul calls for the vote. Those in favour are to cross to the right of the house, and those against to the left.</p>${bars(D)}<div class="told">${told}</div><div class="pleas one"><button data-f="on"><b>Watch them cross</b><small>It is done in silence. It always is</small></button></div>`);
      C.chips(); out = F.divide(state, D, sun);
    }
    const chips = C.chips(), me = theatre?.person('hero'); look('hero'); if (stand !== '0') me?.face(out.won ? { smile: 0.8 } : { grief: 0.6 });
    await pick(`${head}<div class="house big"><b>${out.yes}</b><i><b style="width:${(out.yes / F.HOUSE) * 100}%"></b><u></u></i><b>${out.no}</b></div><div class="housekey"><span>For the law</span><span></span><span>Against</span></div><h3>${out.sun ? 'The sun goes down, and the law with it' : out.passed ? 'It is carried' : 'It is lost'}${stand === '0' ? '' : out.won ? ', and you have won' : ', and you have lost'}</h3>${paras(out.text)}${chipsOf(chips)}<div class="pleas one"><button data-f="on"><b>Go out into the light</b></button></div>`);
    main.className = ''; main.innerHTML = ''; root.classList.remove('scening'); setting = ''; save(state);
  }

  // ---------- the vote ----------
  async function election() {
    root.classList.add('scening'); setBack('forum', 'page', { force: true }); const w = WEIGHTS[c().race.office], V = C.vote(state), keys = Object.keys(BLOCS).sort((a, b) => w[a] - w[b]), men = [...V.men].sort(() => 0), so = men.map(() => 0), most = Math.max(...men.map((m) => m.total)); root.classList.remove('scening'); box.hidden = true; main.className = 'vote';
    const row = (m, i) => `<div class="cand ${m.me ? 'me' : ''}" data-i="${i}">${m.me ? pic(heroFace(c())) : m.id ? pic(m.id) : '<span class="cface none"></span>'}<span class="cn">${m.name}</span><i><b style="width:0"></b></i><em>0</em></div>`;
    main.innerHTML = `<h2>The vote for ${V.name.toLowerCase()}</h2><p class="sub">${plural(men.length, 'candidate')} for ${V.seats} ${V.seats === 1 ? 'place' : 'places'}. The tribes and the centuries are called one after another, and the heralds read out what they said.</p><p class="called">The crowd settles.</p><div class="cands">${men.map(row).join('')}</div><div class="end"></div>`;
    const els = [...main.querySelectorAll('.cand')], list = main.querySelector('.cands'), H0 = 46; list.style.height = men.length * H0 + 'px'; const order = () => { const o = men.map((_, i) => i).sort((a, b) => so[b] - so[a]); o.forEach((i, p) => { els[i].style.transform = `translateY(${p * H0}px)`; els[i].classList.toggle('in', p < V.seats); }); }; order();
    for (const [n, b] of keys.entries()) { await sleep(FAST ? 80 : n ? 1900 : 1400); men.forEach((m, i) => { so[i] += w[b] * m.by[b]; els[i].querySelector('b').style.width = (so[i] / most) * 100 + '%'; els[i].querySelector('em').textContent = (so[i] * 100).toFixed(1); }); const top = men.reduce((a, m) => (m.by[b] > a.by[b] ? m : a)), mine = men.find((m) => m.me); main.querySelector('.called').innerHTML = `<b>${BLOCS[b].name}</b> are for ${top.me ? 'you' : top.name}.${top.me ? '' : ` They gave you ${Math.round(mine.by[b] * 100)} in the hundred.`}`; await sleep(FAST ? 20 : 500); order(); }
    await sleep(FAST ? 50 : 1300); const me = theatre?.person('hero'); me?.face(V.won ? { smile: 0.9 } : { grief: 0.7 });
    main.querySelector('.end').innerHTML = `<h3>${V.won ? (V.first ? `Elected ${V.name.toLowerCase()}, at the head of the poll` : `Elected ${V.name.toLowerCase()}`) : `Not elected. You came ${['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'last'][V.place]}`}</h3><p>${V.won ? 'They shout your name until it stops being a word. You take office in the spring.' : 'You congratulate the winners, one after another, by name. Corvinus says it is good for a man to lose once. He would know.'}</p>${chipsOf(V.chips)}<button class="go" data-k="0">Go home</button>`;
    await new Promise((r) => { main.querySelector('.go').onclick = r; }); main.className = ''; save(state);
  }

  // ---------- the frame about the pages ----------
  const PAGES = () => (c().place === 'rome' ? [['city', 'The city'], ['ladder', 'The ladder'], ['senate', 'The great'], ['house', 'Your house'], ['clients', 'Clients'], ['people', 'Your people'], ['story', 'Your life']] : [['duty', 'Your command'], ['ladder', 'The ladder'], ['senate', 'The great'], ['people', 'Your people'], ['clients', 'Clients'], ['house', 'Your house'], ['story', 'Your life']]);
  function frame() {
    const k = c(), f = C.purseFlow(k), debt = C.owes(k), off = k.phase === 'dictator' ? 'Dictator' : k.post ? (k.post.rome ? OFFICES[rankOf(k.post.kind)].name : `${C.POST_NAME[k.post.kind]}, ${C.THEATRES[k.post.where].name}`) : k.phase === 'war' ? 'Outlaw' : k.held.length ? `Formerly ${k.held[k.held.length - 1]}` : 'Private citizen';
    head.innerHTML = `${pic(heroFace(k, k.place === 'province'), 'big')}<div class="id"><b>${C.fullName(k)}</b><small>${off} · aged ${C.ageOf(state)} · ${SEASONS[state.turn % 4]}, ${100 - Math.floor(state.turn / 4)} BC</small></div>
      <div class="meters">${meter('Auctoritas', k.auct, 'What the Senate thinks your word is worth')}${meter('Popularity', k.pop, 'What the people of Rome think of you')}${meter('Army', k.love, 'What the soldiers would do for you')}</div>
      <div class="purse" title="${f.rows.map((r) => `${r[0]} ${sign(r[1])}`).join(' · ')}"><b>${num(k.purse)}</b> silver <small class="${f.net < 0 ? 'bad' : ''}">${sign(f.net)} a season</small>${debt ? `<small class="bad">owes ${num(debt)}</small>` : ''}</div>
      <div class="days" title="What you can still do this season">${'<i class="on"></i>'.repeat(k.days)}${'<i></i>'.repeat(Math.max(0, C.daysOf(k) - k.days))}<small>${k.days === 1 ? '1 day left' : `${k.days} days left`}</small></div>`;
    const note = { ladder: k.race ? '•' : '', clients: k.favours.length || '', people: '' };
    nav.innerHTML = `${PAGES().map(([id, name]) => `<button data-page="${id}" class="${page === id ? 'on' : ''}">${name}${note[id] ? ` <small>${note[id]}</small>` : ''}</button>`).join('')}<span></span><button data-do="self">Arms and skills${state.hero.points ? ` <small>${state.hero.points}</small>` : ''}</button><button data-do="map">${k.place === 'rome' ? 'See the world' : 'To the map'}</button><button data-do="menu">Menu</button><button data-do="end" class="end">End season</button>`;
  }
  function open(p = page) {
    const ok = PAGES().map((x) => x[0]); page = ok.includes(p) ? p : ok[0]; root.hidden = false; box.hidden = true; main.className = 'p-' + page; frame(); main.innerHTML = VIEW[page]() + (result && result.page === page ? `<div class="came">${paras(result.text)}${chipsOf(result.chips)}</div>` : ''); if (choice) main.querySelector('.asking')?.scrollIntoView({ block: 'nearest' }); if (result?.page === page) main.querySelector('.came')?.scrollIntoView({ block: 'nearest' });
    const k = c(), rome = k.place === 'rome'; if (page === 'house') { const kids = k.children.filter((x) => state.turn - x.born > 11).slice(0, 2).map((x, i) => ({ id: x.boy ? 'boy' : 'girl', dress: WEAR[x.boy ? 'boy' : 'girl'], at: [1.6 + i * 0.7, -2.5 + i * 0.3], turn: -0.6, name: 'kid' + i, look: 'hero' })); setBack(rome ? 'atrium' : 'camp', 'page', { who: rome ? (k.wife?.id || (k.mother ? 'mother' : null)) : null, extra: rome ? kids : null }); }
    else if (page === 'clients') setBack(rome ? 'atrium' : 'camp', 'page', { light: rome ? 'dawn' : null, extra: rome ? k.clients.slice(0, 5).map((x, i) => { const [id, dress] = clientFace(x.kind, k.me.face); return { id, dress, name: 'client' + i, at: [[0.75, -3.0], [1.5, -3.7], [0.2, -4.1], [2.2, -3.0], [1.0, -4.6]][i], turn: -0.7 + i * 0.12, look: 'hero' }; }) : null });
    else if (page === 'people') setBack(rome ? 'garden' : 'camp', 'page', { extra: k.retinue.filter((m) => WEAR[m.id]).slice(0, 5).map((m, i) => ({ id: m.id, dress: WEAR[m.id], name: m.id, at: (rome ? [[0.7, -15.8], [1.6, -16.4], [-1.9, -16.4], [0.1, -16.9], [2.4, -15.7]] : [[0.75, -3.2], [1.7, -3.7], [-1.9, -3.5], [0.1, -4.6], [2.5, -3.1]])[i], turn: [-0.4, -0.7, 0.6, 0.1, -0.9][i], look: 'hero' })) });
    else setBack({ city: 'square', duty: 'camp', ladder: rome ? 'forum' : 'camp', senate: rome ? 'senate' : 'camp', story: rome ? 'garden' : 'river' }[page], 'page', page === 'senate' && rome ? { who: C.living(k).includes('corvinus') ? 'corvinus' : null } : {});
  }

  // ---------- the pages ----------
  const actCard = (key) => { const A = C.ACTS[key], no = key === 'games' ? (c().days < 1 ? 'There are no days left this season.' : null) : C.whyNot(state, key), cost = A.cost?.(state); return `<button class="act ${choice?.key === key ? 'on' : ''}" data-actk="${key}"${no ? ' disabled' : ''}>${view(settingPic(key, A.pic))}<b>${A.name}</b><small>${no || A.text}</small>${cost && !no ? `<em>${cost} silver</em>` : ''}</button>`; };
  const settingPic = (key, p) => ({ night: 'study', seek: 'senate' }[p] || p);
  function asking() {
    if (!choice) return ''; const A = C.ACTS[choice.key], k = c(), one = (arg, face, name, sub, no) => `<button data-arg="${arg}"${no ? ' disabled' : ''}>${face}<span><b>${name}</b><small>${no || sub}</small></span></button>`; let list = '';
    if (A.ask === 'person' || A.ask === 'rival') list = C.living(k).filter((id) => (A.ask === 'person' ? true : !CAST[id].lady && !CAST[id].young)).map((id) => one(id, pic(id), CAST[id].call, `${moodOf(k.people[id].rel)} · ${CAST[id].epithet}`)).join('');
    else if (A.ask === 'bloc') { const w = WEIGHTS[k.race.office]; list = Object.keys(BLOCS).map((b) => one(b, `<span class="wt">${Math.round(w[b] * 100)}<small>in 100</small></span>`, BLOCS[b].name, BLOCS[b].text)).join(''); }
    else if (A.ask === 'size') list = Object.entries(C.GAMES).map(([g, G]) => one(g, '', G.name, `${G.cost} silver`, G.cost > k.purse ? `${G.cost} silver, which you do not have` : null)).join('');
    return `<div class="asking"><h3>${A.name}: ${{ person: 'whom?', rival: 'whom?', bloc: 'among whom?', size: 'on what scale?' }[A.ask]}</h3><div class="args">${list}</div><button class="quiet" data-do="never">Never mind</button></div>`;
  }
  const cards = (list) => `<div class="acts">${list.map((x) => actCard(x)).join('')}</div>${choice ? asking() : ''}`;
  const raceNote = () => { const k = c(); if (k.elect) return `<p class="notice">You are ${OFFICES[rankOf(k.elect.office)].name.toLowerCase()} elect. You take office in ${SEASONS[k.elect.from % 4].toLowerCase()}.</p>`; if (!k.race) return ''; const o = OFFICES[rankOf(k.race.office)], left = k.race.vote - state.turn, men = C.count(state), me = men.find((m) => m.me); return `<p class="notice"><b>You are standing for ${o.name.toLowerCase()}.</b> The vote is ${left <= 0 ? 'at the end of this season' : left === 1 ? 'next season' : `in ${left} seasons`}. If it were today you would come ${ROMAN[me.place] ? ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'][me.place] : 'well down the list'}, with ${o.seats} to be elected.</p>`; };
  const suitNote = () => (c().suit ? `<p class="notice bad"><b>You are to be prosecuted.</b> ${c().suit.what || ''}</p>` : '');
  const aimNote = () => { const k = c(), a = k.aim && AIMS[k.aim.id]; return a ? `<p class="notice aim"><b>What you want: ${a.name.charAt(0).toLowerCase()}${a.name.slice(1)}.</b> ${a.text}, by ${100 - Math.floor(k.aim.by / 4)} BC. <em>${a.now(state, k)}</em></p>` : ''; };
  const natureNote = () => { const k = c(), n = namesOf(k), m = k.mark || {}; const row = Object.entries(NATURES).map(([id, N]) => { const v = m[id] || 0; return `<div class="nature"><span class="${v < -2 ? 'on' : ''}">${N.word[1]}</span><i><b style="left:${50 + v / 12 * 50}%"></b></i><span class="${v > 2 ? 'on' : ''}">${N.word[0]}</span></div>`; }).join(''); return `<h3>What you are turning into</h3>${n.length ? `<p>Rome calls you ${n.map((x) => `<b>${x.name}</b>`).join(' and ')}. <span class="hint">${n.map((x) => x.does).join('. ')}.</span></p>` : '<p class="hint">Rome has not made up its mind about you. It goes by what you do.</p>'}${row}`; };
  const VIEW = {
    city: () => `<h2>The city</h2><p class="sub">A season in Rome is a few good days and a great many dinners. Choose what to do with yours.</p>${raceNote()}${suitNote()}${aimNote()}${cards([...(c().race ? ['canvass', 'bribe'] : []), 'speak', 'court', 'dinner', 'games', 'accuse', 'scheme', 'friend', 'home', ...(c().race || c().elect || c().post ? [] : ['seek'])])}`,
    duty: () => {
      const k = c(), p = k.post, did = p ? C.sofar(state) : null, t = p?.task;
      return `<h2>${k.phase === 'war' ? 'The civil war' : p ? C.THEATRES[p.where].name : 'The war'}</h2><p class="sub">${k.phase === 'war' ? 'There is no province any more, only the towns that have opened their gates to you and the ones that have not. Take Rome.' : p ? C.THEATRES[p.where].text : ''}</p>
      ${p && k.phase !== 'war' ? `<div class="facts"><div><b>${Math.max(0, p.until - state.turn)}</b><small>${p.until - state.turn === 1 ? 'season left' : 'seasons left'}</small></div><div><b>${did.won}</b><small>battles won</small></div><div><b>${num(did.killed)}</b><small>enemy dead</small></div><div><b>${did.taken}</b><small>towns taken</small></div></div>` : ''}
      ${t ? `<div class="task"><small>The Senate’s orders</small><b>${C.taskText(state)}</b><small>by ${SEASONS[t.due % 4].toLowerCase()} ${100 - Math.floor(t.due / 4)} BC · worth ${t.auct} auctoritas and ${t.purse} silver</small></div>` : ''}
      ${p && ['praetor', 'consul'].includes(p.kind) && k.phase !== 'war' ? `<p class="hint">${C.triumphant(state) ? 'You have done enough to ask for a triumph when you go home.' : `For a triumph: ${did.taken ? '160 enemy dead in this command, now that you have taken a town' : '160 enemy dead in this command and a town taken, or 300 dead without one'} (${num(did.killed)} so far).`}</p>` : ''}
      <button class="wide" data-do="map">Open the map and command your army</button><h3>Between marches</h3>${cards(['report', 'letters', 'gift', 'fair', 'skim', ...(k.race ? ['bribe'] : [])].filter((x) => C.ACTS[x].where !== 'rome'))}`; },
    ladder: () => {
      const k = c(), nx = C.nextOffice(state), rungs = OFFICES.slice(1).reverse().map((o) => { const held = k.held.includes(o.key) || (o.key === 'tribune'), now = C.inOffice(k) === o.key || (o.key === 'tribune' && k.post?.kind === 'tribune'), no = held || o.key === 'tribune' ? null : C.mayStand(state, o.key), can = !held && !no; return `<div class="rung ${held ? 'held' : ''} ${now ? 'now' : ''} ${o === nx && !held ? 'next' : ''}"><i></i><div><b>${o.name}</b><small>${o.text}</small><small class="law">${now ? 'You hold it now.' : held ? 'Held.' : k.race?.office === o.key ? 'You are standing for it.' : no || `${plural(o.seats, 'place')}, ${o.field} candidates. The vote is in autumn.`}</small></div>${can ? `<button data-stand="${o.key}">Stand</button>` : ''}</div>`; }).join('');
      let race = ''; if (k.race) { const men = C.count(state), w = WEIGHTS[k.race.office], o = OFFICES[rankOf(k.race.office)], me = men.find((m) => m.me), most = men[0].total; race = `${raceNote()}<h3>How it stands <small>share of the whole vote, in the hundred</small></h3><div class="poll">${men.map((m, i) => `<div class="cand ${m.me ? 'me' : ''} ${i < o.seats ? 'in' : ''}">${m.me ? pic(heroFace(k)) : m.id ? pic(m.id) : '<span class="cface none"></span>'}<span class="cn">${m.name}</span><i title="${Object.keys(BLOCS).map((b) => `${BLOCS[b].name}: ${Math.round(m.by[b] * 100)}`).join(' · ')}"><b style="width:${(m.total / most) * 100}%"></b></i><em>${(m.total * 100).toFixed(1)}</em></div>${i === o.seats - 1 ? '<hr title="Those above this line are elected">' : ''}`).join('')}</div>
        <h3>Who is for you <small>and how much each counts</small></h3><table class="blocs"><tr><th>Voters</th><th>Weight</th><th>For you</th><th>Best rival</th></tr>${Object.keys(BLOCS).map((b) => { const best = men.filter((m) => !m.me).reduce((a, m) => (m.by[b] > a.by[b] ? m : a)); return `<tr title="${BLOCS[b].text}"><td>${BLOCS[b].name}</td><td>${Math.round(w[b] * 100)}</td><td class="${me.by[b] >= best.by[b] ? 'up' : ''}">${Math.round(me.by[b] * 100)}</td><td>${Math.round(best.by[b] * 100)} <small>${best.id ? CAST[best.id].call : best.name.split(' ').pop()}</small></td></tr>`; }).join('')}</table>${k.place === 'rome' ? `<h3>Win them over</h3>${cards(['canvass', 'bribe', 'games', 'dinner'])}` : ''}`; }
      return `<h2>The ladder</h2><p class="sub">The Romans call it the course of honours. One climbs it in order, in public, and at one’s own expense.</p>${race}<div class="ladder">${k.phase === 'dictator' ? '<div class="rung now"><i></i><div><b>Dictator</b><small>There is no rung above this one. There was not supposed to be this one.</small></div></div>' : ''}${rungs}</div>`; },
    senate: () => `<h2>The great</h2><p class="sub">Eight people whose opinion of you matters. You cannot please them all, and two of them would think less of you if you did.</p><div class="greats">${Object.keys(CAST).map((id) => { const p = c().people[id], q = CAST[id]; if (p.dead) return `<div class="great dead">${pic(id)}<div><b>${q.name}</b> <small>Dead</small></div></div>`; const r = p.rel; return `<div class="great">${pic(id)}<div><b>${q.name}</b> <small class="ep">${q.epithet}</small><p>${q.text}</p><div class="rel" title="How he regards you, from an enemy to a friend"><i><b class="${r < 0 ? 'neg' : ''}" style="left:${r < 0 ? 50 + r / 2 : 50}%;width:${Math.abs(r) / 2}%"></b></i><em>${moodOf(r)}</em></div><small>${q.lady ? 'Stands for' : `${OFFICES[p.rank].name === 'Private citizen' ? 'Holds no office yet' : `Has been ${OFFICES[p.rank].name.toLowerCase()}`} · stands for`} ${q.mind}</small></div></div>`; }).join('')}</div>${c().place === 'rome' ? `<h3>Win them, or ruin them</h3>${cards(['dinner', 'accuse'])}` : `<h3>From here</h3>${cards(['letters'])}`}`,
    house: () => {
      const k = c(), w = k.wife, f = C.purseFlow(k), can = C.canBorrow(k), debt = C.owes(k);
      return `<h2>Your house</h2><p class="sub">${Object.keys(k.rooms).length > 4 ? 'On the Palatine, on the good side. People bring their cousins to look at it.' : Object.keys(k.rooms).length ? 'It is beginning to look like the house of somebody.' : 'It was a fine house in your grandfather’s day. The roof has opinions about rain.'}</p>
      ${k.place === 'rome' ? '<button class="wide walk" data-do="walk">Walk through it</button>' : ''}
      <h3>The family</h3><div class="family">${w ? `<div>${pic(w.id)}<b>${w.name}</b><small>${BRIDES[w.id].of}</small>${meter('Affection', w.love)}</div>` : ''}${k.mother ? `<div>${pic('mother')}<b>Your mother</b><small>She keeps the masks dusted</small></div>` : ''}${k.children.map((x) => `<div>${pic(x.boy ? 'boy' : 'girl')}<b>${x.name}</b><small>${Math.floor((state.turn - x.born) / 4) < 1 ? 'an infant' : `aged ${Math.floor((state.turn - x.born) / 4)}`}</small></div>`).join('')}${!w ? '<p class="hint">You are not married. Someone will raise the matter. Someone always does.</p>' : ''}</div>
      <h3>The purse <small>your own, not the army’s</small></h3><table class="purse-rows">${f.rows.map((r) => `<tr><td>${r[0]}</td><td class="${r[1] < 0 ? 'bad' : ''}">${sign(r[1])}</td></tr>`).join('')}<tr class="sum"><td>Each season</td><td class="${f.net < 0 ? 'bad' : ''}">${sign(f.net)}</td></tr></table>
      <div class="debts"><p>${debt ? `You owe ${num(debt)}: ${k.debts.map((d) => `${num(d.n)} to ${d.to === 'crassipes' ? 'Crassipes' : 'the bankers'}`).join(', ')}.` : 'You owe nobody anything, which in Rome is considered odd.'}</p><button data-do="borrow"${can < 50 ? ' disabled' : ''}>Borrow ${num(Math.min(500, can))}</button><button data-do="repay"${!debt || k.purse < 1 ? ' disabled' : ''}>Pay back ${num(Math.min(500, debt, k.purse))}</button></div>
      <h3>The rooms</h3><div class="rooms">${Object.entries(ROOMS).map(([id, r]) => `<div class="room ${k.rooms[id] ? 'has' : ''}">${view('r_' + id)}<div><b>${r.name}</b><p>${r.text}</p><small>${r.does}</small></div>${k.rooms[id] ? '<em>Yours</em>' : `<button data-room="${id}"${k.purse < r.cost ? ' disabled' : ''}>${r.cost} silver</button>`}</div>`).join('')}</div>
      ${k.trophies.length ? `<h3>What you brought home</h3><ul class="spoils">${[...k.trophies].reverse().map((t) => `<li><b>${t.name}</b><small>${t.text}, ${100 - Math.floor(t.turn / 4)} BC</small></li>`).join('')}</ul>` : ''}`; },
    clients: () => {
      const k = c(), G = (x) => { const d = C.clientOf(x), v = Object.entries(d.vote).map(([b, n]) => `${BLOCS[b].name.replace('The ', '').toLowerCase()} +${n}`).join(', '); return `<div class="client">${pic(clientFace(x.kind, k.me.face)[0])}<div><b>${d.name}</b><small>${d.what}</small>${meter('Loyalty', x.bond, 'Below 30 he stops being useful. At nothing he finds another patron.')}<small>${d.gives.purse ? `${sign(d.gives.purse)} silver a season · ` : ''}at the polls: ${v}</small></div></div>`; };
      const fav = k.favours.map((f, i) => { const x = k.clients.find((y) => y.kind === f.kind); if (!x) return ''; const F = f.f, poor = F.cost.purse && k.purse < -F.cost.purse, late = F.day > k.days; return `<div class="favour">${pic(clientFace(f.kind, k.me.face)[0])}<div><b>${C.clientOf(x).name}</b><p>${F.ask}</p><div class="yn"><button data-yes="${i}"${poor || late ? ' disabled' : ''}>Grant it<small>${[F.cost.purse && `${-F.cost.purse} silver`, F.cost.auct && `${F.cost.auct} auctoritas`.replace('-', '−'), F.cost.pop && `${F.cost.pop} popularity`.replace('-', '−'), F.day && 'a day of your time', F.gives?.purse && `and ${F.gives.purse} silver for you`].filter(Boolean).join(', ') || 'It costs you nothing'}</small></button><button data-no="${i}">Send him away</button></div></div></div>`; }).join('');
      return `<h2>The morning levee</h2><p class="sub">Before it is light they are at the door, in their good togas: the people who depend on you, and on whom you depend rather more than you let them see.</p>${fav ? `<h3>They ask</h3>${fav}` : k.place === 'rome' ? '<p class="hint">Nobody wants anything this morning. Enjoy it.</p>' : '<p class="hint">They will ask when you are home.</p>'}<h3>Your clients <small>${k.clients.length} of 9</small></h3>${k.clients.map(G).join('') || '<p class="hint">You have none. Defend a man in court and you may acquire one.</p>'}${k.place === 'rome' ? cards(['court']) : ''}`.replace('${k.clients.length}', k.clients.length); },
    people: () => {
      const k = c(), units = k.place === 'province' ? [...state.towns.filter((t) => t.owner === PLAYER).map((t) => [t.units, TOWNS[state.towns.indexOf(t)].name]), ...state.armies.filter((a) => a.f === PLAYER).map((a) => [a.units, 'the field'])].flatMap(([l, w]) => l.filter((u) => !u.gen).map((u) => [u, w])) : [];
      return `<h2>Your people</h2><p class="sub">Not Rome’s. Yours. Those who fight will be beside you in any battle you lead, and some of them may not come back from it.</p>${k.retinue.map((m) => { const d = COMPANIONS[m.id]; return `<div class="mate">${pic(m.id)}<div><b>${d.name}</b> <small class="ep">${d.role}</small><p>${d.text}</p><small class="does">${d.does}</small>${meter('Loyalty', m.loyal, 'Below 50, he will not follow you against Rome')}<small>${[d.fights && (m.battles ? `${plural(m.battles, 'battle')} at your side, ${m.kills} killed` : 'Not yet tried at your side'), m.hurt && 'wounded, and in a bad temper', `${d.wage} silver a season`].filter(Boolean).join(' · ')}</small>${d.commands && k.place === 'province' ? (m.leads ? `<button data-recall="${m.id}">Call him back to your side</button>` : units.length ? `<select data-send="${m.id}"><option value="">Give him a command…</option>${units.slice(0, 12).map(([u, w]) => `<option value="${u.id}">${UNITS[u.kind].name}, ${u.men} men, ${w}</option>`).join('')}</select>` : '') : ''}</div></div>`; }).join('')}<p class="hint">${k.retinue.length} of ${RETINUE_MOST}.${k.place === 'rome' ? '' : ' There are more to be found in Rome.'}</p>${k.dead?.length ? `<h3>The dead</h3><p class="hint">${k.dead.map((d) => d.name).join(', ')}.</p>` : ''}${k.place === 'rome' ? cards(['friend']) : ''}`; },
    story: () => { const k = c(); return `<h2>Your life so far</h2><p class="sub">${plural(k.rec.won, 'battle')} won, ${k.rec.lost} lost, ${plural(k.rec.towns, 'town')} taken, ${plural(k.rec.triumphs, 'triumph')}, ${k.rec.duels ? plural(k.rec.duels, 'commander') + ' killed in single combat, ' : ''}${plural(k.rec.elections, 'election')} won and ${k.rec.defeats} lost${k.floor?.won ? `, and the Senate carried ${k.floor.won === 1 ? 'once' : k.floor.won === 2 ? 'twice' : `${k.floor.won} times`}` : ''}.</p>${aimNote()}${natureNote()}<h3>The years</h3><ol class="life">${[...k.story].reverse().map(([t, x, tone]) => `<li class="${tone}"><small>${SEASONS[t % 4]} ${100 - Math.floor(t / 4)} BC</small>${x}</li>`).join('')}</ol>`; },
  };

  // ---------- clicks ----------
  root.addEventListener('click', async (e) => {
    if (!state) return; // (still choosing who to be)
    const b = e.target.closest('button'); if (!b || busy || b.disabled || b.dataset.k !== undefined) return; const d = b.dataset, k = c();
    if (d.page) { choice = null; result = null; open(d.page); main.scrollTop = 0; }
    else if (d.actk) { result = null; if (C.ACTS[d.actk].ask) { choice = choice?.key === d.actk ? null : { key: d.actk }; open(); } else await doIt(d.actk); }
    else if (d.arg) await doIt(choice.key, d.arg);
    else if (d.stand) { if (C.stand(state, d.stand)) { save(state); result = { page: 'ladder', text: 'You put on the whitened toga. It weighs exactly as much as the other one, and everybody who sees it wants something.', chips: [] }; open(); } }
    else if (d.room) { if (C.furnish(state, d.room)) { save(state); result = { page: 'house', text: `${ROOMS[d.room].name}: the workmen are in before breakfast and out before anyone can ask about the bill. Walk through and see it.`, chips: [] }; open(); } }
    else if (d.yes !== undefined || d.no !== undefined) { const r = C.favour(state, +(d.yes ?? d.no), d.yes !== undefined); save(state); result = { page: 'clients', text: r?.left ? `${r.left} bows, and goes, and does not come back.` : d.yes !== undefined ? 'He kisses your hand. It is a disgusting custom, and you have come to rely on it.' : 'He understands. They always understand. They also remember.', chips: r?.chips }; open(); }
    else if (d.recall) { C.sendMate(state, d.recall, null); save(state); open(); }
    else if (d.do === 'never') { choice = null; open(); } else if (d.do === 'borrow') { C.borrow(state, Math.min(500, C.canBorrow(k))); save(state); open(); } else if (d.do === 'repay') { C.repay(state, 500); C.chips(); save(state); open(); }
    else if (d.do === 'walk') enterHouse(); else if (d.do === 'self') { await self(); open(); } else if (d.do === 'map') { close(); toMap(); } else if (d.do === 'menu') { save(state); close(); onMenu(); } else if (d.do === 'end') { result = choice = null; close(); endSeason(); }
  });
  root.addEventListener('change', (e) => { const id = e.target.dataset.send; if (id && e.target.value) { C.sendMate(state, id, +e.target.value); save(state); open(); } });
  /** Spends a day on something, and shows where it happened. */
  async function doIt(key, arg) {
    const A = C.ACTS[key], r = C.act(state, key, arg); choice = null; if (!r) return open(); const from = page; if (A.where !== 'province' || A.pic !== 'camp') { const who = A.ask === 'person' && WEAR[arg] ? arg : null, where = settingOf(A.pic, c().place === 'rome'); main.innerHTML = ''; root.classList.add('scening'); setBack(where, 'scene', { who, force: true, mood: null }); await show(`<h2>${A.name}</h2>${paras(r.text)}${chipsOf(r.chips)}<div class="choices one"><button data-k="0"><b>Go on</b></button></div>`); root.classList.remove('scening'); box.hidden = true; }
    else result = { page: from, ...r };
    save(state); await drain(); if (c().phase === 'over') return ending(); open(from);
  }

  // ---------- walking about at home ----------
  async function enterHouse() {
    const t = await stage(); if (!t) return; busy = true; fade(true); await sleep(200); const { createWalk } = await import('./walk.js'); setting = ''; token++; await line; main.innerHTML = ''; root.classList.add('walking'); await t.set('villa', houseOf(c()), houseKey(c())); walker = await createWalk(t, { state, c: c(), canvas, hint: $('.hint-walk'), face: heroFace(c()), dress: dressFor(c()) === 'toga' ? 'robe' : dressFor(c()), leave: leaveHouse, page: (p) => { leaveHouse(p); } }); busy = false; fade(false);
  }
  function leaveHouse(p) { if (!walker) return; walker.stop(); walker = null; root.classList.remove('walking'); if (theatre) { theatre.walk = null; } setting = ''; open(typeof p === 'string' ? p : 'house'); }

  // ---------- the end ----------
  async function ending() {
    const k = c(), E = S.ENDS[k.end] || S.ENDS.statesman; if (k.end === 'ides') await cut('ides'); k.queue = []; save(state); root.classList.add('ended'); setBack(k.end === 'fallen' || k.end === 'pardoned' ? 'river' : k.end === 'laid' || k.end === 'statesman' ? 'garden' : 'senate', 'page', { force: true });
    main.className = 'finis'; head.innerHTML = nav.innerHTML = ''; main.innerHTML = `<small class="over">${C.fullName(k)}, ${100} BC to ${100 - Math.floor(state.turn / 4)} BC</small><h2>${E.name}</h2><p class="big">${E.text}</p>${namesOf(k).length ? `<p>They called him ${namesOf(k).map((x) => x.name).join(' and ')}.</p>` : ''}<div class="facts"><div><b>${k.rec.won}</b><small>battles won</small></div><div><b>${num(k.rec.killed)}</b><small>enemy dead</small></div><div><b>${k.rec.towns}</b><small>towns taken</small></div><div><b>${k.rec.triumphs}</b><small>triumphs</small></div></div><ol class="life">${k.story.map(([t, x, tone]) => `<li class="${tone}"><small>${SEASONS[t % 4]} ${100 - Math.floor(t / 4)} BC</small>${x}</li>`).join('')}</ol><button class="wide" data-end="1">Back to the menu</button>`; main.querySelector('[data-end]').onclick = () => { root.classList.remove('ended'); close(); onMenu(true); };
  }
  function close() { theatre?.stop(); root.hidden = true; }

  // ---------- who he is ----------
  /** The first page of all. Resolves to what newCareer wants, or null if he thinks better of it. */
  async function create(seed) {
    root.hidden = false; root.classList.add('making'); head.innerHTML = nav.innerHTML = ''; box.hidden = true; load.classList.add('on'); const any = (l) => l[Math.floor(Math.random() * l.length)], me = { first: 'Gaius', family: any(FAMILIES), last: any(SURNAMES), stock: 'old', face: 0, level: 1, seed };
    const t = await stage(); const seat = () => t && inTurn(async () => { await t.set('villa', { has: {}, trophies: [], rich: 0 }, 'villa bare'); t.setLight('day'); await t.cast([{ id: 'hero' + me.face, dress: me.stock === 'soldier' ? 'officer' : 'toga', at: [0, -3.1], turn: 0.1, look: 'camera' }]); t.frame({ eye: [0.15, 1.56, -0.85], at: [0, 1.36, -3.1], fov: 31, side: 0.4, keySide: 1, key: 1.35 }); t.start(); });
    await seat(); load.classList.remove('on'); fade(false); main.className = 'make';
    const opt = (list, v) => list.map((x) => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('');
    const draw = () => { main.innerHTML = `<h2>Who are you?</h2><p class="sub">Rome, 100 BC. You are twenty-three, and nobody has ever heard of you.</p><h3>Your face</h3><div class="faces">${[0, 1, 2, 3].map((i) => `<button data-face="${i}" class="${me.face === i ? 'on' : ''}">${pic('hero' + i)}</button>`).join('')}</div><h3>Your name</h3><div class="names"><select data-n="first">${opt(FORENAMES, me.first)}</select><select data-n="family">${opt(FAMILIES, me.family)}</select><select data-n="last">${opt(SURNAMES, me.last)}</select><button data-dice="1" title="Another name">Another</button></div><h3>Where you come from</h3><div class="stocks">${Object.entries(STOCKS).map(([k, s]) => `<button data-stock="${k}" class="${me.stock === k ? 'on' : ''}"><b>${s.name}</b><p>${s.text}</p><small>Auctoritas ${s.gives.auct} · popularity ${s.gives.pop} · ${num(s.gives.purse)} silver${s.gives.debt ? ` · owes ${num(s.gives.debt)}` : ''}${s.gives.sword ? ' · handy with a sword, and with a centurion at his side' : ''}</small></button>`).join('')}</div><h3>The wars</h3><div class="hard">${['Easy', 'Normal', 'Hard'].map((n, i) => `<button data-lev="${i}" class="${me.level === i ? 'on' : ''}">${n}</button>`).join('')}</div><div class="row"><button class="quiet" data-back="1">Back</button><button class="go" data-go="1">Begin</button></div>`; }; draw();
    return new Promise((res) => {
      const done = (v) => { main.onclick = main.onchange = null; root.classList.remove('making'); res(v); };
      main.onchange = (e) => { const n = e.target.dataset.n; if (n) me[n] = e.target.value; };
      main.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, at = main.scrollTop; if (d.face) { me.face = +d.face; seat(); } else if (d.stock) { const was = me.stock; me.stock = d.stock; if ((was === 'soldier') !== (d.stock === 'soldier')) seat(); } else if (d.lev) me.level = +d.lev; else if (d.dice) { me.first = any(FORENAMES); me.family = any(FAMILIES); me.last = any(SURNAMES); } else if (d.back) { close(); return done(null); } else if (d.go) return done(me); draw(); main.scrollTop = at; };
    });
  }

  return {
    create, open, close, drain, cut, play, get theatre() { return theatre; }, get walker() { return walker; }, get busy() { return busy || !box.hidden; }, get page() { return page; },
    /** Takes up a career, new or saved. Shows whatever is waiting to be shown. */
    async start(s) { state = s; setting = ''; choice = result = null; root.classList.remove('ended', 'walking', 'film', 'scening'); page = c().place === 'rome' ? 'city' : 'duty'; root.hidden = false; await stage(); if (c().phase === 'over') return ending(); if (c().queue.length) await drain(); if (c().phase === 'over') return ending(); open(page); },
    /** The season has turned: what has happened to him. */
    async turned() { root.hidden = false; const was = c().place; C.season(state, S.pickScene); save(state); if (!c().queue.length && c().place === 'province') { root.hidden = true; return false; } head.innerHTML = nav.innerHTML = main.innerHTML = ''; await drain(); if (c().phase === 'over') { await ending(); return true; } if (c().place === 'province') { if (was !== 'province') { page = 'duty'; open('duty'); return true; } close(); return false; } page = 'city'; open('city'); return true; },
    async shown() { if (c().queue.length) { root.hidden = false; head.innerHTML = nav.innerHTML = main.innerHTML = ''; await drain(); close(); } },
    ended: ending,
  };
}
void FACTIONS; void H; void R;
