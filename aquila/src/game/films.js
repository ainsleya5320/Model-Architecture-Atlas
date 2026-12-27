// The films: short pieces shown whole-screen before the great moments, with the voice over them where there is one, and one behind the menu.
// A browser that cannot play them simply goes on without.
import { say } from '../phone.js';
import { settings, onSettings } from '../settings.js';
import { voice } from './voice.js';
import { narrator } from './narrator.js';

const FILES = import.meta.glob('../assets/films/*.webm', { query: '?url', import: 'default', eager: true }), url = (n) => FILES[`../assets/films/${n}.webm`];
const loud = () => (settings.muted ? 0 : Math.min(1, (settings.volume / 0.8) ** 2) * 0.55), OFF = new URLSearchParams(location.search).has('fast');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let on = false;
/** What is read over the longer ones, and the words of it. */
const TEXT = {
  'film:life': 'Rome, in the six hundred and fifty-fourth year of the city. She has beaten everyone worth beating, and has started on herself. The Senate shouts. The legions stand in the rain, waiting to be paid, and have begun to notice who it is that pays them. In a few hundred houses, on a few small hills, they hang their dead on the wall, and expect the living to live up to them. Yours is one of those houses. Nobody has ever heard of you. That can be mended.',
  'film:campaign': 'Before any of it, Rome was two towns and a bad temper. The Gauls had burned her once, and she had been built again crooked, because everybody was in a hurry. To the north, the tribes are coming out of the trees. To the south there are Greeks, with better manners, and better horses. Nobody would put money on her. There are fourteen cities. Take them one at a time.',
  'film:won': 'Fourteen cities. The roads run to one gate now, and it is yours. Nobody remembers what the others wanted. That is what winning is.',
  'tale:town': 'The gate is down. The shouting stops street by street, and then there is only the sweeping up.',
  'tale:march': 'The spring comes, and the roads dry out, and somebody has to be first.',
  'film:lost': 'They came in by the gate, in good order, and were quite polite about it. There will be other cities. There will not be another Rome.',
};
const SHOTS = { 'film:life': ['rome', 'orator', 'line', 'masks', 'helmet'], 'film:campaign': ['burning', 'forest', 'cavalry', 'road', 'gate'], 'film:won': ['road', 'triumph'], 'film:lost': ['gate', 'burning'], 'tale:town': ['gate'], 'tale:march': ['pass'] };
/** The words in sentences, each with the part of the whole at which it begins. */
function lines(text) { const parts = text.match(/[^.]+\./g).map((s) => s.trim()), all = text.length; let n = 0; return parts.map((s) => { const at = n / all; n += s.length + 1; return { s, at }; }); }

export const films = {
  get on() { return on; },
  /** Shows one film (`triumph`) or one of the longer ones (`film:life`). Resolves when it is over or he has clicked it away. */
  async play(name) {
    const shots = SHOTS[name] || [name]; if (OFF || on || !settings.films || !shots.every(url)) return false; on = true;
    const box = document.createElement('div'); box.id = 'film'; box.innerHTML = `<video playsinline></video><p></p><small>${say('Click or press Space to skip', 'Tap to skip')}</small>`; document.body.append(box);
    const v = box.firstChild, words = box.querySelector('p'), said = TEXT[name] ? lines(TEXT[name]) : []; let gone = false, skip; const skipped = new Promise((r) => { skip = () => { gone = true; r(); }; });
    const key = (e) => { e.stopImmediatePropagation(); if (/^(Escape| |Enter)$/.test(e.key)) { e.preventDefault(); if (!e.repeat) skip(); } }, click = (e) => { e.stopPropagation(); skip(); };
    window.addEventListener('keydown', key, true); box.addEventListener('click', click); narrator.stop(); voice.stop(); let shown = false, timer = 0;
    try {
      const talk = said.length ? voice.length(name) || TEXT[name].length / 15 : 0, each = talk / shots.length; let t0 = 0;
      for (const [i, s] of shots.entries()) {
        if (gone) break; v.src = url(s); v.volume = loud(); v.muted = !loud();
        try { await v.play(); } catch { v.muted = true; await v.play(); }
        if (!shown) { shown = true; t0 = performance.now(); requestAnimationFrame(() => box.classList.add('on')); if (said.length) { void voice.say([name]); timer = setInterval(() => { const k = (performance.now() - t0) / 1000 / talk, l = said.filter((x) => x.at <= k).pop(); if (l && words.textContent !== l.s) words.textContent = l.s; }, 120); } }
        // a shot shorter than its share of the words is slowed to fill it; one that is longer is cut
        const long = v.duration || 5; if (each > long) v.playbackRate = Math.max(0.6, long / each);
        const until = i === shots.length - 1 && talk ? talk + 0.9 - (performance.now() - t0) / 1000 : each; await Promise.race([skipped, talk ? sleep(until * 1000) : new Promise((r) => { v.onended = v.onerror = r; setTimeout(r, long * 1000 + 1500); })]);
      }
    } catch (e) { console.info('film', name, String(e)); }
    clearInterval(timer); voice.stop(); box.classList.remove('on'); await sleep(shown ? 420 : 0); window.removeEventListener('keydown', key, true); v.pause(); v.removeAttribute('src'); v.load(); box.remove(); on = false; return shown;
  },
  /** One running silently behind something, over and over. */
  behind(el, name) {
    if (!url(name)) return; const v = document.createElement('video'); v.className = 'behind'; v.muted = v.loop = v.playsInline = true; v.setAttribute('aria-hidden', 'true'); el.prepend(v);
    const go = () => { if (el.hidden || !settings.films) { v.pause(); v.classList.remove('on'); return; } if (!v.src) v.src = url(name); v.play().then(() => v.classList.add('on')).catch(() => {}); };
    new MutationObserver(go).observe(el, { attributes: true, attributeFilter: ['hidden'] }); onSettings(go);
  },
};
