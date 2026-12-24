// The player's settings, kept in this browser, and the panel that changes them (from the menu or a paused battle).
const KEY = 'aquila.settings.v1';
export const LEVELS = ['Easy', 'Normal', 'Hard'];
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

export const settings = {
  battle: 1, mouse: 1, invert: false, volume: 0.8, music: 0.6, muted: read('aquila.mute') === '1', blood: read('aquila.blood') !== '0', quality: 'high', blur: true, reader: true, films: true, tips: true, tipsSeen: '',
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
  { key: 'mouse', name: 'Mouse speed', range: [0.3, 2.5, 0.1], show: (v) => `${Math.round(v * 100)}%` },
  { key: 'invert', name: 'Look up and down', options: [[false, 'As usual'], [true, 'Inverted']] },
  { key: 'volume', name: 'Volume', range: [0, 1, 0.05], show: (v) => `${Math.round(v * 100)}%` },
  { key: 'music', name: 'Music', range: [0, 1, 0.05], show: (v) => (v ? `${Math.round(v * 100)}%` : 'Off') },
  { key: 'muted', name: 'Sound', options: [[false, 'On'], [true, 'Off']] },
  { key: 'reader', name: 'Read aloud', options: [[true, 'On'], [false, 'Off']], say: () => 'The scenes of a life, and what comes before you on a campaign, are read to you.' },
  { key: 'films', name: 'Films', options: [[true, 'On'], [false, 'Off']], say: () => 'Short films before the great moments, and behind the menu.' },
  { key: 'blood', name: 'Blood', options: [[true, 'Shown'], [false, 'Hidden']] },
  { key: 'quality', name: 'Graphics', options: [['high', 'Full'], ['low', 'Lighter']], say: () => 'Full has shade in the corners, glowing highlights and steadier edges. Lighter leaves those out, with less grass and softer shadows, for slower machines. Reload the page after changing it.' },
  { key: 'blur', name: 'Motion blur', options: [[true, 'On'], [false, 'Off']], say: () => 'Fast blades and horses blur a little. Only with Full graphics.' },
];

/** Open the panel over whatever is on screen. */
export function openSettings() {
  if (document.getElementById('settings')) return;
  const el = document.createElement('div'); el.id = 'settings';
  el.innerHTML = `<div class="card" role="dialog" aria-label="Settings"><h2>Settings</h2>${ROWS.map((r) => `<div class="row" data-key="${r.key}"><span>${r.name}</span><div>${r.range
    ? `<input type="range" aria-label="${r.name}" min="${r.range[0]}" max="${r.range[1]}" step="${r.range[2]}"><output></output>` : r.options.map((o, i) => `<button data-i="${i}">${o[1]}</button>`).join('')}</div>${r.say ? '<p></p>' : ''}</div>`).join('')}<button class="done">Done</button></div>`;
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
  document.body.append(el); draw(); el.querySelector('.done').focus();
}
