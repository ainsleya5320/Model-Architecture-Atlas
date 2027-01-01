// The quick battle page: what kind of fight, how many of them, how many of you, and what each side has made ready.
import { settings, change, LEVELS } from './settings.js';
import { FACTIONS } from './campaign/data.js';
import { KINDS, FOES, WORKS, GUARDS, HERDS, LEAST, MOST, settle, odds } from './battle/muster.js';

const KEPT = 'aquila.quick.v1';
const SKIES = [['any', 'Any'], ['fair', 'Fair'], ['evening', 'Evening'], ['night', 'Night'], ['overcast', 'Grey'], ['mist', 'Mist'], ['rain', 'Rain'], ['snow', 'Snow']];
const LANDS = [['any', 'Any'], ['meadow', 'Meadow'], ['downs', 'Downs'], ['hillside', 'Hillside'], ['woodland', 'Woodland'], ['heath', 'Heath'], ['ridge', 'Ridge'], ['stream', 'Stream']];
const SAY = {
  hold: 'You are on the wall beside the gate when they come. Kill the men carrying ladders, shove ladders off, and do not let the gate fall.',
  storm: 'The wall is theirs. Your men bring ladders and whatever else you choose; order the foot forward and they will use it.',
  field: 'Two armies and nothing between them but grass.',
};

function recall() { try { return JSON.parse(localStorage.getItem(KEPT)) || {}; } catch { return {}; } }

/** Opens the page over the menu. Calls start(choice) when the player is ready; start may be called again after the battle. */
export function openQuick({ start, phone = false }) {
  if (document.getElementById('quickpage')) return;
  const most = phone ? MOST.phone : MOST.desk;
  let c = settle(recall(), most);
  const el = document.createElement('div'); el.id = 'quickpage'; el.className = 'sheet';
  const pick = (key, list) => `<div class="pick" data-key="${key}" role="group">${list.map(([v, name]) => `<button data-v="${v}">${name}</button>`).join('')}</div>`;
  const row = (name, body, key, say = '') => `<div class="row" data-row="${key}"><span>${name}</span><div>${body}</div>${say}</div>`;
  const count = (key, name, max) => `<button data-by="-10" data-of="${key}" aria-label="Fewer">−</button><input type="range" data-n="${key}" aria-label="${name}" min="${LEAST[key]}" max="${max}" step="10"><button data-by="10" data-of="${key}" aria-label="More">+</button><output></output>`;
  el.innerHTML = `<div class="card" role="dialog" aria-label="Quick battle"><h2>Quick battle</h2>
    <div class="kinds" data-key="kind">${Object.entries(KINDS).map(([k, v]) => `<button data-v="${k}">${v.name}</button>`).join('')}</div><p class="about"></p>
    ${row('Enemy', pick('foe', FOES.map((f) => [f, FACTIONS[f].name])), 'foe')}
    ${row('How many of them', count('foes', 'How many of them', most - LEAST.men), 'foes')}
    ${row('Your men', count('men', 'Your men', most - LEAST.foes), 'men', '<p class="odds"></p>')}
    ${row('Elephants', pick('beasts', Object.entries(HERDS).map(([k, v]) => [k, v.name])), 'beasts')}
    ${row('The wall', pick('walls', [[1, 'Palisade'], [2, 'Stone']]), 'walls')}
    ${row('<i class="who"></i>', pick('works', Object.entries(WORKS).map(([k, v]) => [k, v.name])), 'works')}
    ${row('<i class="whose"></i>', pick('guards', Object.entries(GUARDS).map(([k, v]) => [k, v.name])), 'guards')}
    ${row('Country', pick('terrain', LANDS), 'terrain')}
    ${row('Weather', pick('weather', SKIES), 'weather')}
    ${row('Difficulty', pick('battle', LEVELS.map((l, i) => [i, l])), 'battle')}
    <div class="foot"><button class="back">Back</button><button class="go">To battle</button></div></div>`;
  const draw = () => {
    const walls = KINDS[c.kind].walls;
    el.querySelectorAll('[data-key]').forEach((g) => { const now = g.dataset.key === 'battle' ? settings.battle : c[g.dataset.key]; g.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === String(now); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); });
    for (const key of ['walls', 'works', 'guards']) el.querySelector(`[data-row="${key}"]`).hidden = !walls;
    el.querySelector('[data-row="beasts"]').hidden = walls;
    for (const v of ['tower', 'all']) el.querySelector(`[data-key="works"] [data-v="${v}"]`).disabled = c.walls < 2; el.querySelector('[data-key="guards"] [data-v="pots"]').disabled = !WORKS[c.works].engine;
    for (const t of ['ridge', 'stream']) el.querySelector(`[data-key="terrain"] [data-v="${t}"]`).disabled = walls;
    el.querySelector('.who').textContent = c.kind === 'hold' ? 'They bring' : 'You bring'; el.querySelector('.whose').textContent = c.kind === 'hold' ? 'You have ready' : 'They have ready';
    el.querySelector('.about').textContent = SAY[c.kind];
    for (const key of ['foes', 'men']) { const r = el.querySelector(`[data-row="${key}"]`); r.querySelector('input').value = c[key]; r.querySelector('output').textContent = c[key]; }
    const all = c.foes + c.men, full = all >= most; const o = el.querySelector('.odds'); o.classList.toggle('full', full);
    o.textContent = `${odds(c)} ${full ? `That is ${most} men in all, the most ${phone ? 'a phone' : 'one field'} can hold: to add more of one side, take some from the other.` : `${all} men in all; ${phone ? 'a phone' : 'the field'} holds ${most}.`}`;
  };
  const set = (key, v) => {
    if (key === 'battle') change({ battle: +v });
    else if (key === 'foes' || key === 'men') { const other = key === 'foes' ? 'men' : 'foes'; c = settle({ ...c, [key]: Math.min(+v, most - c[other]) }, most); } // (the slider stops where the field is full, and leaves the other side alone)
    else c = settle({ ...c, [key]: v }, most);
    try { localStorage.setItem(KEPT, JSON.stringify(c)); } catch { /* nothing to be done about it */ }
    draw();
  };
  const close = () => { el.remove(); document.removeEventListener('keydown', key, true); }, key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); close(); } };
  el.addEventListener('input', (e) => { if (e.target.dataset.n) set(e.target.dataset.n, e.target.value); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (e.target === el || b?.classList.contains('back')) return close(); if (!b || b.disabled) return;
    if (b.classList.contains('go')) { close(); return start(c); }
    if (b.dataset.of) return set(b.dataset.of, c[b.dataset.of] + +b.dataset.by);
    const g = b.closest('[data-key]'); if (g) set(g.dataset.key, b.dataset.v);
  });
  document.addEventListener('keydown', key, true);
  document.body.append(el); draw(); el.querySelector('.go').focus({ preventScroll: true });
}
