// Music under the menu, the house, the plots, the map and the field. One piece at a time: a new one fades in over the old,
// and a piece that is running out fades into its own beginning. Browsers allow no sound before a click or a key, so nothing
// is fetched or played until the first one.
import { MUSIC } from '../assets.js';
import { settings, onSettings } from '../settings.js';

const FADE = 2.6, LAP = 4;                                 // seconds to change pieces, and to run the end of one into its start
const LEVEL = { theme: 0.8, house: 0.62, intrigue: 0.7, march: 0.6, battle: 0.55, battle2: 0.55, siege: 0.55, senate: 0.55, grief: 0.7, triumph: 0.75, summer: 0.6, power: 0.62, murmur: 0.5, garden: 0.7, street: 0.6, fires: 0.7 }, ROOM = /^(murmur|garden|street|fires)$/, FIELD = /^(battle|battle2|siege)$/;
const decks = [];                                          // everything sounding: { name, el, at, want }
let ready = false, piece = null, room = null, hushed = 1, low = 1, ducked = false, last = 0, timer = 0;

const loud = () => (settings.muted ? 0 : Math.min(1, (settings.volume / 0.8) ** 2) * settings.music ** 1.5);
function deck(name) { const el = new Audio(MUSIC[name]); el.preload = 'auto'; el.volume = 0; const d = { name, el, at: 0, want: 1 }; decks.push(d); el.play().catch(() => { d.want = 0; d.at = 0; ready = false; listen(); }); return d; }
function tick() {
  const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now; const on = loud() > 0.001 && !document.hidden;
  for (const want of [piece, room]) {
    if (!want || !on) continue; const mine = decks.filter((d) => d.name === want && d.want);
    if (!mine.length) deck(want); else { const d = mine[mine.length - 1]; if (d.el.duration && d.el.currentTime > d.el.duration - (ROOM.test(want) ? 1.2 : LAP)) { d.want = 0; deck(want); } }
  }
  low += Math.max(-dt * 2, Math.min(dt * 0.8, (ducked ? 0.42 : 1) - low));
  for (const d of [...decks]) {
    if (!on || (d.name !== piece && d.name !== room)) d.want = 0;
    d.at += Math.max(-dt / FADE, Math.min(dt / (ROOM.test(d.name) ? 1.2 : FADE), d.want - d.at));
    if (!d.want && d.at <= 0.001) { d.el.pause(); d.el.removeAttribute('src'); decks.splice(decks.indexOf(d), 1); continue; }
    d.el.volume = Math.max(0, Math.min(1, Math.sin(d.at * Math.PI / 2) * LEVEL[d.name] * loud() * (FIELD.test(d.name) ? hushed : low)));
  }
}
// (a phone lets sound begin when a finger is lifted, not when it is put down)
const SIGNS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
function start(e) { if (ready || (e?.type === 'pointerdown' && e.pointerType === 'touch')) return; ready = true; for (const k of SIGNS) window.removeEventListener(k, start, true); last = performance.now(); if (!timer) timer = setInterval(tick, 60); tick(); }
function listen() { for (const k of SIGNS) window.addEventListener(k, start, true); }

export const music = {
  /** What should be playing now: a piece, and the sound of a room under it. Asking for what is already playing does nothing. */
  play(name, under = null) { piece = name; room = under; },
  /** In a battle the music steps back when men are shouting (0 to 1). */
  step(v) { hushed += (v - hushed) * 0.1; },
  /** The crowd shouts, once. */
  cheer(v = 0.6) { if (!ready || settings.muted) return; const el = new Audio(MUSIC.cheer); el.volume = Math.min(1, (settings.volume / 0.8) ** 2) * v; el.play().catch(() => {}); },
  /** Under a voice it drops, and comes back afterwards. */
  duck(on) { ducked = on; },
  get now() { return decks.filter((d) => d.want).map((d) => d.name); },
};
if (typeof window !== 'undefined') { listen(); onSettings(() => {}); }
