// The voice over the cut scenes: one recording with every line in it, and where each begins and how long it runs.
import url from '../assets/narration.mp3?url';
import AT from '../assets/narration.json';
import { settings } from '../settings.js';
import { music } from './music.js';

let el = null, turn = 0;
const loud = () => (settings.muted ? 0 : Math.min(1, (settings.volume / 0.8) ** 2));
export const narrator = {
  /** How long line `i` of a cut scene runs, in seconds; 0 if nobody speaks it. */
  length: (cut, i) => AT[cut]?.[i]?.[1] || 0,
  /** Says it. Resolves when the voice has begun, or at once if there is none to hear. */
  async say(cut, i) {
    this.stop(); const l = AT[cut]?.[i], mine = turn; if (!l || !loud()) return;
    if (!el) { el = new Audio(url); el.preload = 'auto'; }
    try { el.volume = loud(); el.currentTime = l[0]; await el.play(); if (mine !== turn) { el.pause(); return; } music.duck(true); setTimeout(() => { if (mine === turn) this.stop(); }, (l[1] + 0.12) * 1000); } catch { /* no sound allowed yet: the words are on the screen */ }
  },
  stop() { turn++; if (el && !el.paused) el.pause(); music.duck(false); },
  get speaking() { return !!el && !el.paused; },
};
