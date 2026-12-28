// The player's settings, kept in this browser, and the panel that changes them (from the menu or a paused battle).
import { PHONE, say } from './phone.js';

const KEY = 'aquila.settings.v1';
export const LEVELS = ['Easy', 'Normal', 'Hard'];
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export const settings = {
  battle: 1, mouse: 1, invert: false, volume: 0.8, music: 0.6, muted: read('aquila.mute') === '1', blood: read('aquila.blood') !== '0', quality: PHONE ? 'low' : 'high', blur: true, sway: true, slow: true, openings: true, reader: true, films: true, tips: true, pace: 'smooth', meter: false, tipsSeen: '',
};
try { const kept = JSON.parse(read(KEY)); for (const k in settings) if (typeof kept?.[k] === typeof settings[k]) settings[k] = kept[k]; } catch { /* start from the defaults */ }

const listeners = [];
/** Call fn now and after every change. */
export function onSettings(fn) { listeners.push(fn); fn(settings); }
export function change(values) {
  Object.assign(settings, values);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not stored */ }
  for (const fn of listeners) fn(settings);
}

const ROWS = [
  { key: 'battle', name: 'Battles', options: LEVELS.map((label, i) => [i, label]), say: (s) => ['The enemy comes straight at you, his nerve is weaker, and you can take half as much punishment again.', 'The enemy has a general, who will go round you, hold men back or stand off and shoot as he thinks best.', 'As normal, but his men are steadier and you are easier to kill.'][s.battle] + ' Takes effect from the next battle.' },
  { key: 'tips', name: 'Tips in battle', options: [[true, 'On'], [false, 'Off']], say: () => 'Each is shown once. Press On to see them all again.' },
  { key: 'mouse', name: say('Mouse speed', 'Look speed'), range: [0.3, 2.5, 0.1], show: (v) => `${Math.round(v * 100)}%` },
  { key: 'invert', name: 'Look up and down', options: [[false, 'As usual'], [true, 'Inverted']] },
  { key: 'volume', name: 'Volume', range: [0, 1, 0.05], show: (v) => `${Math.round(v * 100)}%` },
  { key: 'music', name: 'Music', range: [0, 1, 0.05], show: (v) => (v ? `${Math.round(v * 100)}%` : 'Off') },
  { key: 'muted', name: 'Sound', options: [[false, 'On'], [true, 'Off']] },
  { key: 'reader', name: 'Read aloud', options: [[true, 'On'], [false, 'Off']], say: () => 'The scenes of a life, and what comes before you on a campaign, are read to you.' },
  { key: 'films', name: 'Films', options: [[true, 'On'], [false, 'Off']], say: () => 'Short films before the great moments, and behind the menu.' },
  { key: 'blood', name: 'Blood', options: [[true, 'Shown'], [false, 'Hidden']] },
  { key: 'quality', name: 'Graphics', options: [['high', 'Full'], ['low', 'Lighter']], say: () => 'Full has shade in the corners, glowing highlights and steadier edges. Lighter leaves those out, with less grass and softer shadows, for slower machines. Reload the page after changing it.' },
  { key: 'pace', name: 'If a battle runs slowly', options: [['smooth', 'Keep it smooth'], ['sharp', 'Keep it sharp']], say: (s) => (s.pace === 'smooth' ? 'The picture gives up a little detail as soon as the frames begin to drag, and takes it back when there is time to spare.' : 'The picture gives up less, and only when a battle can hardly be played.') },
  { key: 'meter', name: 'Frame rate', options: [[false, 'Hidden'], [true, 'Shown']], say: () => 'Shows the frames a second in a corner of the battle.' },
  { key: 'sway', name: 'Camera movement', options: [[true, 'Lively'], [false, 'Steady']], say: () => 'Lively lags, rolls and jolts with you and your horse. Steady hardly moves, if the other makes you queasy.' },
  { key: 'slow', name: 'Slow moments', options: [[true, 'On'], [false, 'Off']], say: () => 'Time drags for a moment when you kill a man, fall, or bring down their general.' },
  { key: 'openings', name: 'Before a battle', options: [[true, 'Show the field'], [false, 'Straight in']], say: () => 'A short look at the ground and the two armies before you take your place. Any key or click cuts it short.' },
  { key: 'blur', name: 'Motion blur', options: [[true, 'On'], [false, 'Off']], say: () => 'Fast blades and horses blur a little. Only with Full graphics.' },
];

const CARRY = `<div class="row carry"><span>Carry a save across</span><div><button data-do="copy">Copy my saves</button><button data-do="paste">Paste them in</button></div><p role="status">To go on with your game in another copy of this one: copy here, then paste there.</p>
  <textarea hidden rows="4" spellcheck="false" aria-label="Your saves, as text"></textarea><div class="sure" hidden><button data-do="take">Use these saves</button></div></div>`;
const CREDITS = `<details><summary>Credits</summary><p>Head scan: “Infinite, 3D Head Scan” by Lee Perry-Smith (ir-ltd.net), CC BY 3.0, reshaped, retextured and varied for the soldiers’ faces. Galloping hooves: “Horse Gallop Loop” by Alan McKinney, CC BY 3.0, levelled.</p>
  <p>Bodies, animations and the horse: Quaternius and the MakeHuman community. Sky, ground, trees and building materials: Poly Haven. Sounds: artisticdude, rubberduck, Insaniscape_Micah, starninjas, TinyWorlds, megaboots and Pompei2, by way of OpenGameArt. All CC0. Map: NOAA ETOPO1 and Natural Earth, public domain.</p>
  <p>Drawn with three.js. Voices, music, films, paintings and furniture were made for this game with AI models; the voices are nobody’s, and the people are invented.</p></details>`;
/** The part of the panel that turns the saves into a line of text and back. */
function carrying(el, carry) {
  const row = el.querySelector('.carry'), say = row.querySelector('p'), box = row.querySelector('textarea'), sure = row.querySelector('.sure'); let found = null;
  const read = async () => {
    found = null; sure.hidden = true; if (!box.value.trim()) return;
    found = await carry.unwrap(box.value); sure.hidden = !found;
    say.textContent = found ? `There is ${carry.say(found)} in this.${carry.clash(found) ? ' It will take the place of the one saved here.' : ''}` : 'That is not a save from this game, or some of it is missing.';
  };
  box.addEventListener('input', () => { if (!box.readOnly) read(); });
  row.addEventListener('click', async (e) => {
    const what = e.target.dataset.do;
    if (what === 'copy') {
      const line = await carry.wrap(); sure.hidden = true;
      if (!line) { box.hidden = true; say.textContent = 'There is nothing saved here yet.'; return; }
      box.hidden = false; box.readOnly = true; box.value = line; box.select();
      try { await navigator.clipboard.writeText(line); say.textContent = 'Copied. Open the other copy of the game, and choose Settings, then “Paste them in”.'; } catch { say.textContent = 'Copy all of the text below, then paste it into the other copy of the game.'; }
    } else if (what === 'paste') { box.hidden = false; box.readOnly = false; box.value = ''; sure.hidden = true; say.textContent = 'Paste the text you copied into the box.'; box.focus(); }
    else if (what === 'take' && found) { carry.take(found); found = null; box.hidden = true; box.value = ''; sure.hidden = true; say.textContent = 'Done. Your game is on the menu.'; }
  });
}

/** Open the panel over whatever is on screen. */
export function openSettings({ carry = null } = {}) {
  if (document.getElementById('settings')) return;
  const el = document.createElement('div'); el.id = 'settings';
  el.innerHTML = `<div class="card" role="dialog" aria-label="Settings"><h2>Settings</h2>${ROWS.map((r) => `<div class="row" data-key="${r.key}"><span>${r.name}</span><div>${r.range
    ? `<input type="range" aria-label="${r.name}" min="${r.range[0]}" max="${r.range[1]}" step="${r.range[2]}"><output></output>` : r.options.map((o, i) => `<button data-i="${i}">${o[1]}</button>`).join('')}</div>${r.say ? '<p></p>' : ''}</div>`).join('')}${carry ? CARRY + CREDITS : ''}<button class="done">Done</button></div>`;
  const draw = () => { for (const r of ROWS) {
    const row = el.querySelector(`[data-key="${r.key}"]`), v = settings[r.key];
    if (r.range) { row.querySelector('input').value = v; row.querySelector('output').textContent = r.show(v); } else row.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', r.options[i][0] === v); b.setAttribute('aria-pressed', r.options[i][0] === v); });
    if (r.say) row.querySelector('p').textContent = r.say(settings);
  } };
  const close = () => { el.remove(); document.removeEventListener('keydown', key, true); }, key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); close(); } };
  el.addEventListener('input', (e) => { const r = ROWS.find((x) => x.key === e.target.closest('.row')?.dataset.key); if (r) { change({ [r.key]: +e.target.value }); draw(); } });
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.classList.contains('done')) return close();
    const r = ROWS.find((x) => x.key === e.target.closest('.row')?.dataset.key), i = e.target.dataset.i;
    if (r && i !== undefined) { change({ [r.key]: r.options[i][0], ...(r.key === 'tips' ? { tipsSeen: '' } : {}) }); draw(); }
  });
  document.addEventListener('keydown', key, true);
  document.body.append(el); draw(); if (carry) carrying(el, carry); el.querySelector('.done').focus();
}
