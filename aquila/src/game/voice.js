// Reads the pages of a life aloud. Every paragraph that was recorded lies end to end in one file (voice.bin); voice.json says where each begins.
// A paragraph nobody recorded, or one just read on the page before, is passed over.
import { PHONE } from '../phone.js';
import url from '../assets/voice.bin?url';
import AT from '../assets/voice.json';
import { keyOf } from '../career/spoken.js';
import { settings, onSettings } from '../settings.js';
import { music } from './music.js';

const loud = () => (settings.muted || !settings.reader ? 0 : Math.min(1, (settings.volume / 0.8) ** 2)), GAP = 380;
let file = null, el = null, turn = 0, wait = 0, before = [];
const bytes = () => (file ??= fetch(url).then((r) => r.blob()).catch(() => { file = null; return null; }));
/** Plays one recording to its end. Resolves false if it could not be heard, or something else began. */
async function one(key, mine) {
  const [from, size] = AT[key], b = await bytes(); if (!b || mine !== turn) return false;
  const src = URL.createObjectURL(b.slice(from, from + size, 'audio/webm; codecs=opus')); el ??= new Audio();
  try { el.src = src; el.volume = loud(); await el.play(); if (mine !== turn) { return false; } music.duck(true); await new Promise((r) => { el.onended = el.onpause = el.onerror = r; }); return mine === turn; } catch { return false; } finally { URL.revokeObjectURL(src); }
}
export const voice = {
  /** How long a recording runs, in seconds; 0 if there is none or it would not be heard. */
  length: (key) => (loud() ? AT[key]?.[2] || 0 : 0),
  /** Reads these recordings one after another. */
  async say(keys) {
    this.stop(); const list = keys.filter((k) => AT[k]), mine = turn; if (!list.length || !loud()) return;
    for (const k of list) { if (!await one(k, mine)) break; await new Promise((r) => { wait = setTimeout(r, GAP); }); if (mine !== turn) return; }
    if (mine === turn) music.duck(false);
  },
  /** Reads the paragraphs of a page that has just been put up. */
  read(page) { const keys = [...page.querySelectorAll('p')].map((p) => keyOf(p.innerHTML)).filter((k) => AT[k]), fresh = keys.filter((k) => !before.includes(k)); before = keys; if (fresh.length) return this.say(fresh); return this.stop(); },
  stop() { turn++; clearTimeout(wait); if (el && !el.paused) el.pause(); music.duck(false); },
  /** A new life, or the menu: whatever was read last may be read again. */
  forget() { before = []; this.stop(); },
  get speaking() { return !!el && !el.paused; },
};
onSettings(() => { if (el) el.volume = loud(); if (!loud() && voice.speaking) voice.stop(); });
// A phone lets a sound start by itself only from something that a finger has started before: the first touch plays it a moment of nothing.
if (PHONE) { const first = () => { if (el) return; el = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='); el.play().catch(() => {}); for (const k of ['pointerup', 'touchend']) window.removeEventListener(k, first, true); }; for (const k of ['pointerup', 'touchend']) window.addEventListener(k, first, true); }
