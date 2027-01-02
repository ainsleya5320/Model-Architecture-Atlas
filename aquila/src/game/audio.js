// Battle sound. One packed file of short recordings (see tools/build-audio.mjs), played back
// positioned around the camera: quieter, duller and panned with distance and bearing.
import { ASSETS } from '../assets.js';
import { elephantVoices } from './trumpet.js';
import index from '../assets/sounds.json';
import { settings, change, onSettings } from '../settings.js';

const MAX_VOICES = 28;
const LEVEL = 1.5; // master gain; a limiter follows it
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const vary = (amount) => 1 + (Math.random() - 0.5) * amount;

export class BattleAudio {
  constructor() {
    this.ctx = null; this.ready = false; this.failed = false;
    this.clips = {}; this.voices = 0; this.last = {};
    this.lx = 0; this.lz = 0; this.lyaw = 0;
    this.stepDist = 0; this.unitClock = new Map(); this.prevState = 'idle';
    onSettings((s) => { this.muted = s.muted; if (this.master) this.master.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.05); });
  }

  /** Loudness wanted now: the old fixed level is 80% on the slider, and the slider is squared, as ears hear it. */
  get level() { return this.muted ? 0 : LEVEL * (settings.volume / 0.8) ** 2; }

  /** Must be called from a click or key press: browsers only start audio on a user gesture. */
  async unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.failed = true; return; }
    try {
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain(); this.master.gain.value = this.level;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp).connect(ctx.destination);
      const data = await (await fetch(ASSETS.sounds)).arrayBuffer();
      const sprite = await new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
      const src = sprite.getChannelData(0), rate = sprite.sampleRate;
      for (const group in index) {
        if (group === 'crowd' || group === 'gallop') continue; // looped beds, cut exactly below
        this.clips[group] = index[group].map(([at, dur]) => {
          const a = Math.max(0, Math.round((at - 0.02) * rate)), n = Math.min(src.length - a, Math.round((dur + 0.05) * rate));
          const buf = ctx.createBuffer(1, n, rate); buf.getChannelData(0).set(src.subarray(a, a + n)); return buf;
        });
      }
      // the crowd bed loops exactly, so it is cut without the safety margin
      const [cAt, cDur] = index.crowd[0], ca = Math.round(cAt * rate), cn = Math.round(cDur * rate);
      const crowd = ctx.createBuffer(1, cn, rate); crowd.getChannelData(0).set(src.subarray(ca, ca + cn));
      this.crowd = this.bed(crowd, 1100);
      const [gAt, gDur] = index.gallop[0], ga = Math.round(gAt * rate), gn = Math.round(gDur * rate);
      const gallop = ctx.createBuffer(1, gn, rate); gallop.getChannelData(0).set(src.subarray(ga, ga + gn));
      this.hooves = this.bed(gallop, 3200);
      // wind: a couple of seconds of smoothed noise
      const wind = ctx.createBuffer(1, rate * 3, rate), w = wind.getChannelData(0); let v = 0;
      for (let i = 0; i < w.length; i++) { v = v * 0.96 + (Math.random() - 0.5) * 0.08; w[i] = v; }
      for (let i = 0; i < 2000; i++) { const t = i / 2000; w[i] = w[i] * t + w[w.length - 2000 + i] * (1 - t); }
      const windLoop = ctx.createBuffer(1, w.length - 2000, rate); windLoop.getChannelData(0).set(w.subarray(0, w.length - 2000));
      this.wind = this.bed(windLoop, 650);
      // fire: the same noise as a low roar, with sharp crackles through it. Synthesised.
      const blaze = ctx.createBuffer(1, rate * 4, rate), bz = blaze.getChannelData(0); v = 0;
      for (let i = 0; i < bz.length; i++) { v = v * 0.985 + (Math.random() - 0.5) * 0.06; bz[i] = v * 0.8; }
      for (let n = 0; n < 90; n++) { const at = Math.floor(Math.random() * (bz.length - 1200)), len = 60 + Math.random() * 500, lvl = 0.1 + 0.45 * Math.random() ** 3; for (let i = 0; i < len; i++) bz[at + i] += (Math.random() - 0.5) * lvl * (1 - i / len) ** 2; }
      this.blaze = this.bed(blaze, 5200);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; // no rumble
      // rain: a bright hiss, with nearer drops pattering through it. Synthesised.
      const rain = ctx.createBuffer(1, rate * 3, rate), rn = rain.getChannelData(0);
      for (let i = 0; i < rn.length; i++) rn[i] = (Math.random() - 0.5) * 0.16;
      for (let n = 0; n < 900; n++) { const at = Math.floor(Math.random() * (rn.length - 300)), lvl = 0.05 + 0.3 * Math.random() ** 4; for (let i = 0; i < 220; i++) rn[at + i] += (Math.random() - 0.5) * lvl * (1 - i / 220) ** 2; }
      this.rain = this.bed(rain, 6000);
      // a stream: a soft rush, and bubbles that ring as they break, each a short falling note. Synthesised, and so is a footfall in it.
      const brook = ctx.createBuffer(1, rate * 5, rate), bk = brook.getChannelData(0); v = 0;
      for (let i = 0; i < bk.length; i++) { v = v * 0.8 + (Math.random() - 0.5) * 0.11; bk[i] = v * (0.75 + 0.25 * Math.sin((i / bk.length) * Math.PI * 14)); }
      for (let n = 0; n < 210; n++) { const at = Math.floor(Math.random() * (bk.length - 4000)), len = 500 + Math.random() * 2600, f = 320 + 900 * Math.random() ** 2, lvl = 0.015 + 0.05 * Math.random() ** 2; for (let i = 0; i < len; i++) { const t = i / len; bk[at + i] += Math.sin((i / rate) * 6.283 * f * (1 + 0.5 * t)) * lvl * Math.sin(Math.PI * t) ** 2; } }
      for (let i = 0; i < 3000; i++) { const t = i / 3000; bk[i] = bk[i] * t + bk[bk.length - 3000 + i] * (1 - t); }
      this.brook = this.bed(brook, 3800); this.brook.src.loopEnd = (bk.length - 3000) / rate;
      this.clips.splash = [0, 1, 2, 3].map(() => { const len = Math.floor(rate * (0.28 + Math.random() * 0.16)), b = ctx.createBuffer(1, len, rate), d = b.getChannelData(0); let w = 0; for (let i = 0; i < len; i++) { const t = i / len, k = 0.45 + 0.4 * t; w = w * k + (Math.random() - 0.5) * (1 - k); d[i] = w * 1.5 * Math.min(1, t * 25) * (1 - t) ** 2.2; } for (let n = 0; n < 5; n++) { const at = Math.floor(len * (0.25 + 0.45 * Math.random())), l = 500 + Math.random() * 900, f = 500 + Math.random() * 900; for (let i = 0; i < l && at + i < len; i++) d[at + i] += Math.sin((i / rate) * 6.283 * f * (1 + 0.6 * i / l)) * 0.07 * Math.sin(Math.PI * i / l); } return b; });
      this.wind.lp.disconnect(); this.wind.lp.connect(hp).connect(this.wind.gain);
      this.ready = true;
    } catch (err) { console.warn('sound unavailable', err); this.failed = true; }
  }

  bed(buffer, cutoff) {
    const ctx = this.ctx, src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = cutoff; gain.gain.value = 0;
    src.connect(lp).connect(gain).connect(this.master); src.start();
    return { src, lp, gain };
  }

  toggleMute() {
    change({ muted: !settings.muted });
    return this.muted;
  }

  /** A unit starting on its shields, or on the other side's mothers. */
  bluster(u, shields) { for (let i = 0; i < (shields ? 2 : 6); i++) this.play(i % 2 ? 'shout' : 'cry', u.cx + (Math.random() - 0.5) * 14, u.cz + (Math.random() - 0.5) * 4, 1, { rate: 0.8 + Math.random() * 0.25, delay: i * 0.28 + Math.random() * 0.2 }); }
  /** One blow of all their weapons on all their shields: a few of them near enough together to sound like a great many. */
  shields(u, k) { for (let i = 0; i < 4; i++) this.play('block', u.cx + (i - 1.5) * 4, u.cz, 0.75 * k, { rate: 0.62 + i * 0.07, delay: i * 0.018 + Math.random() * 0.012, gapMs: 0 }); }
  splash(x, z, k) { this.play('splash', x, z, 0.5 * k, { rate: 1.15 - 0.3 * k, gapMs: 45 }); }
  /** Play one clip of a group at a place on the field (or, with no place, in the listener's ear). */
  play(group, x, z, gain = 1, { rate = 1, delay = 0, gapMs = 30, must = false } = {}) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime;
    let pan = 0, cutoff = 0;
    if (x !== undefined) {
      const dx = x - this.lx, dz = z - this.lz, d = Math.hypot(dx, dz);
      gain *= 7 / (7 + d);
      if (gain < 0.02) return;
      const right = dx * Math.cos(this.lyaw) - dz * Math.sin(this.lyaw);
      pan = Math.max(-0.85, Math.min(0.85, right / (d + 3)));
      if (d > 10) cutoff = Math.max(700, 16000 / (1 + (d - 10) / 12));
    }
    if (!must) {
      if (this.voices >= MAX_VOICES || (this.voices > MAX_VOICES * 0.7 && gain < 0.12)) return;
      if (now * 1000 - (this.last[group] || 0) < gapMs) return;
    }
    this.last[group] = now * 1000;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = pick(this.clips[group]); src.playbackRate.value = rate * vary(0.12);
    g.gain.value = Math.min(1.2, gain) * vary(0.2);
    let node = src;
    if (cutoff) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; node.connect(lp); node = lp; }
    node.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.master); } else g.connect(this.master);
    this.voices++; src.onended = () => { this.voices--; };
    src.start(now + delay);
  }

  /** What an elephant has to say. */
  beast(e) {
    if (!this.clips.trumpet) return; const { x, z } = e.a, say = (n, gain, o) => this.play(n, x, z, gain, { must: true, ...o });
    if (e.what === 'charge') { say('trumpet', 1.5); say('trumpet', 1.1, { rate: 0.86, delay: 0.7 }); } else if (e.what === 'gore') { if (Math.random() < 0.3) this.play('trumpet', x, z, 0.8, { rate: 1.2, gapMs: 1500 }); else this.play('rumble', x, z, 1.1, { rate: 1.3, gapMs: 900 }); }
    else if (e.what === 'mad') { say('trumpet', 1.6, { rate: 1.28 }); say('trumpet', 1.3, { rate: 1.12, delay: 0.9 }); for (let i = 0; i < 3; i++) this.play('cry', x + (Math.random() - 0.5) * 6, z, 0.9, { delay: 0.4 + i * 0.25, must: true }); }
    else if (e.what === 'dead' || e.what === 'slain') say('bellow', 1.6); else if (e.what === 'driver') say('death', 1); else if (e.what === 'shy') this.play('neigh', undefined, undefined, 0.9, { rate: 1.1, must: true });
  }
  /** Somebody says something in words: line i of a group. Nobody talks over himself (`who`), and a warning is not repeated at once. */
  say(group, { i = 0, x, z, gain = 1, who = 'player', rest = 0 } = {}) {
    if (!this.ready || this.muted) return 0;
    const ctx = this.ctx, now = ctx.currentTime, buf = this.clips['say_' + group]?.[i]; if (!buf) return 0;
    const T = (this.spoken ||= {}); if (now < (T[who]?.until || 0) + 0.15 && who !== 'player') return 0;
    if (rest && now - (T[group] ?? -1e9) < rest) return 0; T[group] = now;
    if (who === 'player') try { T.player?.g.gain.setTargetAtTime(0, now, 0.04); } catch { /* he had finished */ }
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; let pan = 0, node = src;
    if (x !== undefined) { const dx = x - this.lx, dz = z - this.lz, d = Math.hypot(dx, dz); gain *= 14 / (14 + d); pan = Math.max(-0.7, Math.min(0.7, (dx * Math.cos(this.lyaw) - dz * Math.sin(this.lyaw)) / (d + 4))); if (d > 14) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1400, 16000 / (1 + (d - 14) / 14)); node = node.connect(lp); } }
    g.gain.value = gain; node = node.connect(g); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); } node.connect(this.master);
    // (a shout across a field comes back off the hillside)
    const slap = ctx.createDelay(0.5), low = ctx.createBiquadFilter(), back = ctx.createGain(); slap.delayTime.value = 0.19; low.type = 'lowpass'; low.frequency.value = 1500; back.gain.value = 0.16; node.connect(slap).connect(low).connect(back).connect(this.master);
    src.start(now); T[who] = { until: now + buf.duration, g }; return buf.duration;
  }
  /** How long a line takes to say. */
  length(group, i = 0) { return this.clips['say_' + group]?.[i]?.duration || 0; }

  /** A brass call: two or three held notes. Synthesised, since no free recording of a cornu was to be had. */
  horn(notes, gain = 0.1) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + 0.05;
    for (const [freq, at, dur] of notes) {
      const lp = ctx.createBiquadFilter(), g = ctx.createGain(), a = t0 + at;
      lp.type = 'lowpass'; lp.Q.value = 1.5; lp.frequency.setValueAtTime(260, a); lp.frequency.linearRampToValueAtTime(1500, a + 0.12); lp.frequency.linearRampToValueAtTime(950, a + dur);
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(gain, a + 0.07); g.gain.setValueAtTime(gain * 0.85, a + dur - 0.12); g.gain.linearRampToValueAtTime(0, a + dur + 0.1);
      for (const [mul, type, lvl] of [[1, 'sawtooth', 1], [1.006, 'sawtooth', 0.7], [0.5, 'square', 0.25]]) {
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = freq * mul; og.gain.value = lvl;
        o.connect(og).connect(lp); o.start(a); o.stop(a + dur + 0.15);
      }
      lp.connect(g).connect(this.master);
    }
  }

  /** Two rising notes whistled through the teeth, to call a horse. Synthesised. */
  whistle(gain = 0.045) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.03, o = ctx.createOscillator(), g = ctx.createGain(), wob = ctx.createOscillator(), depth = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(2250, t + 0.17); o.frequency.setValueAtTime(2250, t + 0.29);
    o.frequency.exponentialRampToValueAtTime(1750, t + 0.35); o.frequency.exponentialRampToValueAtTime(2850, t + 0.64);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.setValueAtTime(gain, t + 0.25); g.gain.linearRampToValueAtTime(gain * 0.08, t + 0.31);
    g.gain.linearRampToValueAtTime(gain * 1.1, t + 0.38); g.gain.setValueAtTime(gain * 1.1, t + 0.62); g.gain.linearRampToValueAtTime(0, t + 0.72);
    wob.frequency.value = 27; depth.gain.value = 16; wob.connect(depth).connect(o.frequency); // breath: a slight flutter in the pitch
    o.connect(g).connect(this.master);
    o.start(t); wob.start(t); o.stop(t + 0.76); wob.stop(t + 0.76);
  }

  /** A centurion calls out: the one nearest to you who has anything left to shout with. */
  warn(what, battle, rest, at) {
    const p = battle.player; let best = null, near = 60; for (const u of battle.units) { if (u.team !== 0 || u.routed || !u.alive || u.mates) continue; const d = Math.hypot(u.cx - p.x, u.cz - p.z); if (d < near) { near = d; best = u; } }
    if (best) this.say(what, { x: at?.x ?? best.cx, z: at?.z ?? best.cz, who: 'centurion', rest, gain: 1.15 });
  }

  event(e, battle) {
    if (!this.ready) return;
    const p = battle.player, mine = (a) => a === p;
    switch (e.type) {
      case 'swing': if (!mine(e.a)) { this.play('swing', e.a.x, e.a.z, 0.5, { gapMs: 60 }); if (Math.random() < 0.14) this.play('effort', e.a.x, e.a.z, 0.5, { gapMs: 160 }); } break;
      case 'throw': if (mine(e.a)) { this.play('swing', undefined, undefined, 0.7, { rate: 0.8, delay: 0.45 - (e.lead || 0), must: true }); this.play('effort', undefined, undefined, 0.5, { delay: 0.4 - (e.lead || 0), must: true }); } else this.play('swing', e.a.x, e.a.z, 0.6, { rate: 0.8, delay: 0.5, gapMs: 25 }); break;
      case 'shiver': this.play('block', e.a.x, e.a.z, 0.8, { rate: 1.75, gapMs: 90 }); break; // a shaft snapping
      case 'lance': // his own spear
        if (e.what === 'struck' || e.what === 'turned') { this.play('block', e.b.x, e.b.z, 1, { rate: 0.6, gapMs: 60, must: mine(e.b) }); break; }
        if (e.what === 'home' || e.what === 'held') { this.play('block', undefined, undefined, 1.1, { rate: 0.5, must: true }); this.play('armour', undefined, undefined, 0.8, { rate: 0.8, delay: 0.03, must: true }); this.play('effort', undefined, undefined, 0.6, { must: true }); }
        else if (e.what === 'snapped') { this.play('block', undefined, undefined, 1, { rate: 1.75, delay: 0.04, must: true }); this.play('block', undefined, undefined, 0.6, { rate: 2.2, delay: 0.09, must: true }); }
        else if (e.what === 'spear') this.play('cloth', undefined, undefined, 0.6, { rate: 1.1, must: true }); else if (e.what === 'couched') this.play('armour', undefined, undefined, 0.45, { rate: 1.15, must: true });
        break;
      case 'loose': if (mine(e.a)) { this.play('swing', undefined, undefined, 0.75, { rate: 1.9, must: true }); this.play('block', undefined, undefined, 0.28, { rate: 2.3, must: true }); break; } if (e.a.st.sling) this.play('swing', e.a.x, e.a.z, 0.6, { rate: 1.15, gapMs: 45 }); else this.play('swing', e.a.x, e.a.z, 0.45, { rate: 1.7, gapMs: 45 }); break; // (a sling cracks lower than a bowstring sings)
      case 'lead': this.play('step', e.x, e.z, 0.4, { rate: 1.5, gapMs: 70 }); break;
      case 'impact':
        this.play('block', e.b.x, e.b.z, 0.7 + e.power * 0.5, { rate: 0.5, gapMs: 70, must: mine(e.b) });
        if (e.b.st.armour > 0.25) this.play('armour', e.b.x, e.b.z, 0.7, { gapMs: 70 });
        if (mine(e.b) || Math.random() < 0.5) this.play('hurt', e.b.x, e.b.z, 0.8, { delay: 0.08, gapMs: 150, must: mine(e.b) });
        break;
      case 'unhorsed': this.play('neigh', undefined, undefined, 0.9, { rate: 0.9, must: true }); this.play('block', undefined, undefined, 1, { rate: 0.5, must: true }); this.play('hurt', undefined, undefined, 0.9, { delay: 0.1, must: true }); this.play('cloth', undefined, undefined, 0.8, { delay: 0.35, rate: 0.8, must: true }); break;
      case 'call': if (!e.refused) { this.whistle(); const h = p.horse; if (h && !h.dead) this.play('neigh', h.x, h.z, 1.1, { delay: 0.95, must: true }); } break;
      case 'horsehit': if (p.horse && Math.random() < 0.5) this.play('neigh', undefined, undefined, 0.5, { rate: 1.12, gapMs: 4000 }); break;
      case 'mount': if (!e.refused && !e.reining) this.play('snort', undefined, undefined, 0.8, { delay: 0.5, must: true }); break;
      case 'volley': if (e.team !== 0) this.warn(e.arrows ? 'arrows' : 'javelins', battle, 45); break;
      case 'flanking': this.warn(/left/.test(e.side) ? 'left' : 'right', battle, 30); break;
      // a ladder thumps against the wall; a gate's bar is thrown down and the leaves groan open
      case 'ladder': this.play('block', e.x, e.z, 0.9, { rate: 0.55, delay: 0.9, must: true }); this.play('effort', e.x, e.z, 0.7, { delay: 0.2 }); break;
      case 'retire': if (e.n) { this.play('shout', undefined, undefined, 0.9, { must: true }); this.horn([[294, 0.15, 0.4], [220, 0.6, 0.5], [165, 1.15, 0.9]]); } break;
      case 'laststand': for (let i = 0; i < 4; i++) this.play('cry', e.unit.cx + (Math.random() - 0.5) * 8, e.unit.cz, 0.9, { delay: 0.3 + i * 0.2, must: true }); break;
      case 'overwall': for (let i = 0; i < 3; i++) this.play('cry', e.x + (Math.random() - 0.5) * 6, e.z, 0.9, { delay: i * 0.22, must: true }); break;
      case 'engine': this.play('effort', e.x, e.z, 0.9, { must: true }); this.play('effort', e.x + 2, e.z, 0.7, { delay: 0.35 }); break;
      case 'ram': this.play('block', e.x, e.z, 1.3, { rate: 0.3, must: true }); this.play('block', e.x, e.z, 0.7, { rate: 0.55, must: true }); this.play('effort', e.x, e.z, 0.6, { delay: 0.5 }); break;
      case 'bridge': this.play('block', e.x, e.z, 1.2, { rate: 0.38, delay: 0.75, must: true }); for (let i = 0; i < 3; i++) this.play('cry', e.x + (Math.random() - 0.5) * 4, e.z, 1, { delay: 0.95 + i * 0.2, must: true }); break;
      case 'pot': this.play('block', e.x, e.z, 0.8, { rate: 1.6, must: true }); this.play('swing', e.x, e.z, 1.1, { rate: 0.4, delay: 0.03, must: true }); break;
      case 'alight': for (let i = 0; i < 4; i++) this.play(i % 2 ? 'cry' : 'hurt', e.x + (Math.random() - 0.5) * 6, e.z, 1, { delay: i * 0.2, must: true }); break;
      case 'burnt': this.play('block', e.x, e.z, 1.2, { rate: 0.35, must: true }); this.play('block', e.x, e.z, 0.9, { rate: 0.5, delay: 0.3, must: true }); break;
      case 'sortie': if (e.what === 'out') { for (let i = 0; i < 5; i++) this.play('cry', e.x + (Math.random() - 0.5) * 6, e.z, 1, { delay: 0.25 + i * 0.18, must: true }); } else if (e.what === 'form' && !e.team) this.play('shout', undefined, undefined, 0.8, { must: true }); else if (e.what === 'lit') this.play('swing', e.x, e.z, 1.1, { rate: 0.4, must: true }); break;
      case 'doors': if (e.refused || e.word) { if (e.word) { this.play('shout', undefined, undefined, 0.8, { must: true }); this.play('effort', 0, e.z, 0.6, { delay: 0.7 }); } break; }
        this.play('block', e.x, e.z, 1.2, { rate: 0.4, must: true }); this.play('block', e.x, e.z, 0.9, { rate: e.open ? 0.62 : 0.34, delay: 0.35, must: true }); break; // the bar, and the leaves home
      case 'rung': case 'perch': this.play('step', undefined, undefined, 0.6, { rate: 0.8, must: true }); this.play('armour', undefined, undefined, 0.3, { must: true }); break;
      case 'leap': this.play('effort', undefined, undefined, 0.6, { must: true }); this.play('cloth', undefined, undefined, 0.6, { must: true }); break;
      case 'land': this.play('step', undefined, undefined, 1, { rate: 0.6, must: true }); this.play('armour', undefined, undefined, 0.8, { rate: 0.85, delay: 0.02, must: true }); if (e.harm > 0) { this.play('block', undefined, undefined, 0.8, { rate: 0.45, must: true }); this.play('hurt', undefined, undefined, 0.9, { delay: 0.08, must: true }); } break;
      case 'work': this.play('effort', undefined, undefined, 0.6, { must: true }); break;
      case 'shove': if (!e.refused) this.play('effort', undefined, undefined, 0.7, { must: true }); break;
      case 'shoved': this.play('effort', e.x, e.z, 1, { must: true }); this.play('hurt', e.x, e.z, 0.9, { delay: 0.3, must: true }); this.play('block', e.x, e.z, 1.1, { rate: 0.5, delay: 0.75, must: true }); break;
      case 'bolt': this.play('block', e.x, e.z, 1, { rate: 0.85, must: true }); this.play('swing', e.x, e.z, 1, { rate: 1.3, delay: 0.03, must: true }); break;
      case 'heave': this.play('swing', e.x, e.z, 1.2, { rate: 0.55, must: true }); this.play('block', e.x, e.z, 1.2, { rate: 0.5, delay: 0.12, must: true }); this.play('effort', e.x, e.z, 0.5); break;
      case 'rock': { const soft = e.what === 'ground'; this.play('block', e.x, e.z, soft ? 1 : 1.4, { rate: soft ? 0.34 : 0.3, must: true }); if (!soft) this.play('block', e.x, e.z, 1, { rate: 0.46, delay: 0.07, must: true }); if (e.what !== 'ground' && e.what !== 'gate') for (let i = 0; i < 3; i++) this.play('block', e.x + i - 1, e.z, 0.35, { rate: 0.7 + 0.2 * Math.random(), delay: 0.5 + i * 0.17 }); break; }
      case 'hew': this.play('block', e.x, e.z, 0.7, { rate: 0.5 + 0.14 * Math.random() }); break;
      case 'bar': for (let i = 0; i < 4; i++) this.play('block', e.x + i * 0.5 - 1, e.z, 1.1 - 0.15 * i, { rate: 0.34 + 0.13 * i, delay: i * 0.11, must: i < 2 }); break;
      case 'roofman': this.play('cry', e.x, e.z, 0.9); break;
      case 'stone': this.play('block', e.x, e.z, 0.6, { rate: 0.7 }); break;
      case 'gate': this.play('block', e.x, e.z, 1.2, { rate: 0.42, must: true }); this.play('block', e.x, e.z, 1.0, { rate: 0.36, delay: 0.5, must: true }); for (let i = 0; i < 3; i++) this.play('cry', e.x + (Math.random() - 0.5) * 6, e.z, 1, { delay: 0.7 + i * 0.2, must: true }); break;
      case 'mount': if (!e.refused && !e.reining) { this.play('cloth', undefined, undefined, 0.6, { must: true }); this.play('armour', undefined, undefined, 0.3, { delay: 0.72, must: true }); } break;
      case 'dismount': this.play('cloth', undefined, undefined, 0.5, { must: true }); this.play('step', undefined, undefined, 0.5, { delay: 0.62, must: true }); break;
      case 'horsehit': this.play('block', undefined, undefined, 0.6, { rate: 0.62, gapMs: 80 }); break;
      case 'surge': this.play('effort', undefined, undefined, 0.7, { must: true }); this.play('step', undefined, undefined, 0.8, { rate: 0.6, delay: 0.08, must: true }); break;
      case 'cavcharge': for (let i = 0; i < 3; i++) this.play('cry', e.unit.cx + (Math.random() - 0.5) * 10, e.unit.cz, 0.9, { delay: i * 0.2 + Math.random() * 0.1, must: true }); break;
      case 'volley': if (!e.arrows) for (let i = 0; i < 3; i++) this.play('effort', e.unit.cx + (Math.random() - 0.5) * 9, e.unit.cz, 0.9, { delay: 0.3 + i * 0.25, must: true }); break;
      case 'bash': this.play('block', e.b.x, e.b.z, 1.25, { rate: 0.55, must: true }); this.play('armour', e.b.x, e.b.z, 0.7, { delay: 0.04, must: true }); this.play('effort', e.a.x, e.a.z, 0.7, { must: true }); if (!e.held) this.play('hurt', e.b.x, e.b.z, 0.6, { delay: 0.12, gapMs: 150 }); break;
      case 'block':
        if (e.arrow) { this.play('block', e.b.x, e.b.z, mine(e.b) ? 0.9 : 0.5, { rate: e.lead ? 1.75 : 1.35, gapMs: 40, must: mine(e.b) }); break; } // an arrow in a shield: a short knock
        this.play('block', e.b.x, e.b.z, mine(e.b) || mine(e.a) ? 1.1 : 0.8, { must: mine(e.b) || mine(e.a) }); if (Math.random() < 0.4) this.play('clash', e.b.x, e.b.z, 0.6, { delay: 0.02 }); break;
      case 'parry': this.play('clash', e.b.x, e.b.z, 1.1, { must: mine(e.b) }); break;
      case 'spared': this.play('block', e.b.x, e.b.z, 1.3, { rate: 0.66 }); this.play('clash', e.b.x, e.b.z, 1); break;
      case 'guardbreak': this.play('block', e.b.x, e.b.z, 1.1, { rate: 0.72 }); this.play('clash', e.b.x, e.b.z, 0.7); break;
      case 'beast': this.beast(e); break;
      case 'wound': {
        if (e.b.beast) { this.play('block', e.b.x, e.b.z, 0.8, { rate: 0.42, gapMs: 60, must: mine(e.a) }); if (Math.random() < 0.12) this.play('trumpet', e.b.x, e.b.z, 0.55, { rate: 1.35, gapMs: 1700 }); break; }
        const close = mine(e.a) || mine(e.b);
        this.play('block', e.b.x, e.b.z, close ? 1 : 0.7, { rate: 0.62, must: close });
        if (e.b.st.armour > 0.25 && Math.random() < 0.5) this.play('clash', e.b.x, e.b.z, 0.55, { gapMs: 50 });
        if (e.b.st.armour > 0.25) this.play('armour', e.b.x, e.b.z, 0.6, { gapMs: 70 });
        if (mine(e.b) || Math.random() < 0.3) this.play('hurt', e.b.x, e.b.z, mine(e.b) ? 0.9 : 0.6, { delay: 0.05, gapMs: 180, must: mine(e.b) });
        break;
      }
      case 'death':
        if (e.b.beast) { this.play('stomp', e.b.x, e.b.z, 1.6, { rate: 0.8, delay: 2.0, must: true }); this.play('block', e.b.x, e.b.z, 1, { rate: 0.4, delay: 1.9, must: true }); break; }
        if (mine(e.b) || Math.random() < 0.55) this.play('death', e.b.x, e.b.z, 0.75, { gapMs: 260, must: mine(e.b) });
        this.play('cloth', e.b.x, e.b.z, 0.7, { delay: 0.55, rate: 0.8, gapMs: 90 });
        break;
      case 'clash': {
        const f = battle.units.find((u) => u.engaged) || battle.units[0];
        for (let i = 0; i < 7; i++) this.play(i % 2 ? 'block' : 'cry', f.cx + (Math.random() - 0.5) * 14, f.cz, 0.9, { delay: i * 0.09, must: true });
        break;
      }
      case 'line': if (!this.say(e.id, { i: e.i, gain: 1.1 })) this.play('shout', p.x, p.z, 0.55, { rate: 0.86 + 0.05 * (e.i % 2), must: true }); break;
      case 'hush': try { this.spoken?.player?.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06); } catch { /* he had finished */ } break;
      case 'speech': case 'vow': { if (e.type === 'vow' && !e.kept) break; const n = e.type === 'vow' ? 6 : e.mean > 4 ? 14 : e.mean > 1.5 ? 9 : e.mean > 0 ? 3 : 0; for (let i = 0; i < n; i++) this.play(i % 3 ? 'shout' : 'cry', p.x + (Math.random() - 0.5) * 40, p.z - 4 - Math.random() * 8, 1, { delay: 0.1 + i * 0.12, must: true }); if (n > 5) for (let i = 0; i < 6; i++) this.play('block', p.x + (Math.random() - 0.5) * 30, p.z - 5, 0.7, { delay: 0.5 + Math.floor(i / 2) * 0.55 + (i % 2) * 0.05, must: true }); break; }
      case 'lull': this.warn('back', battle, 40, e); for (let i = 0; i < 3; i++) this.play('shout', e.x + (Math.random() - 0.5) * 16, e.z, 0.7, { delay: 0.3 + i * 0.35, must: true }); break;
      case 'weigh': for (let i = 0; i < 10; i++) { const U = i % 2 ? e.ours : e.theirs, u = U[i % U.length]; this.play(i % 3 ? 'shout' : 'cry', u.cx + (Math.random() - 0.5) * 16, u.cz, 0.7, { delay: i * 0.42 + Math.random() * 0.3, must: true }); } break;
      case 'again': case 'press': { if (e.type === 'again' || e.team === 0) this.warn('again', battle, 25, e.unit ? { x: e.unit.cx, z: e.unit.cz } : e); const x = e.unit ? e.unit.cx : e.x, z = e.unit ? e.unit.cz : e.z; for (let i = 0; i < 6; i++) this.play('cry', x + (Math.random() - 0.5) * 14, z, 1, { delay: i * 0.12 + Math.random() * 0.1, must: true }); if (e.type === 'press' && e.team === 0) this.horn([[196, 0.1, 0.35], [294, 0.45, 0.8]]); break; }
      case 'dared': for (let i = 0; i < 7; i++) this.play('shout', e.x + (Math.random() - 0.5) * 20, e.z - 6, 1, { delay: 0.25 + i * 0.13, must: true }); break;
      case 'charge': if (e.team !== 0 && e.unit.mounted) this.warn('horse', battle, 40); for (let i = 0; i < 4; i++) this.play('cry', e.unit.cx + (Math.random() - 0.5) * 10, e.unit.cz, 1, { delay: i * 0.17 + Math.random() * 0.1, must: true }); break;
      case 'order': if (!this.say(e.name, { gain: 0.95 })) this.play('shout', undefined, undefined, 0.55, { must: true }); if (e.name === 'charge') this.horn([[196, 0.15, 0.45], [294, 0.62, 1.0]]); else if (e.name === 'advance') this.horn([[220, 0.15, 0.7]], 0.07); break;
      case 'duel': {
        if (e.what === 'dare' || e.what === 'refused' || e.what === 'accepted') this.say('dare', { gain: 1.05 });
        const C = e.a, side = (n, team, group = 'cry') => { const U = battle.units.filter((u) => u.team === team && u.alive > 0 && !u.routed); if (U.length) for (let i = 0; i < n; i++) { const u = U[i % U.length]; this.play(group, u.cx + (Math.random() - 0.5) * 12, u.cz, 1, { delay: 0.2 + i * 0.13 + Math.random() * 0.1, must: true }); } };
        if (e.what === 'called') { this.horn([[165, 0.1, 0.6], [196, 0.8, 0.9]]); this.play('shout', C.x, C.z, 1, { delay: 1.3, must: true }); side(5, C.team); }
        else if (e.what === 'accepted' || e.what === 'taken') { this.horn([[196, 0.1, 0.4], [294, 0.55, 0.9]]); side(4, 0, 'shout'); side(4, C.team); }
        else if (e.what === 'refused') { this.play('shout', undefined, undefined, 0.8, { must: true }); side(6, 0, 'shout'); }
        else if (e.what === 'begin') { side(4, 0); side(4, C.team); }
        else if (e.what === 'won') { side(9, 0); this.horn([[196, 0.5, 0.3], [247, 0.85, 0.3], [294, 1.2, 1.1]]); } else if (e.what === 'lost' || e.what === 'fled' || e.what === 'ignored') side(8, C.team); else if (e.what === 'parted') { side(5, 0, 'shout'); side(5, C.team); }
        break;
      }
      case 'rally': if (!this.say('rally', { gain: 1.05 })) this.play('shout', undefined, undefined, 0.8, { must: true }); for (let i = 0; i < 4; i++) this.play('shout', p.x + (Math.random() - 0.5) * 12, p.z + (Math.random() - 0.5) * 12, 0.9, { delay: 0.5 + i * 0.14, must: true }); break;
      case 'standard': this.play('cry', e.unit.cx, e.unit.cz, 1.0, { must: true }); this.play('hurt', e.unit.cx, e.unit.cz, 0.8, { delay: 0.3, must: true }); break;
      case 'raised': case 'handed': case 'wonback': case 'taken': {
        const A = e.a, glad = e.type === 'taken' ? 1 - e.team : e.team; this.play('effort', A.x, A.z, 0.7, { must: true }); this.play('cloth', A.x, A.z, 0.8, { must: true });
        const n = A.isPlayer ? 6 : e.type === 'raised' ? 2 : 4; for (let i = 0; i < n; i++) this.play(i % 2 ? 'cry' : 'shout', A.x + (Math.random() - 0.5) * 12, A.z + (Math.random() - 0.5) * 12, glad === 0 ? 0.9 : 0.75, { delay: 0.25 + i * 0.13, must: true }); break; }
      case 'yield': this.play('hurt', e.a.x, e.a.z, 0.5, { delay: 0.1 }); break;
      case 'rout': if (e.team !== 0) this.warn('run', battle, 50); for (let i = 0; i < 3; i++) this.play('hurt', e.unit.cx + (Math.random() - 0.5) * 8, e.unit.cz, 0.9, { delay: i * 0.2, must: true }); break;
      case 'result':
        if (e.result === 'victory') { for (let i = 0; i < 8; i++) this.play('cry', p.x + (Math.random() - 0.5) * 30, p.z + (Math.random() - 0.5) * 30, 1, { delay: 0.4 + i * 0.22, must: true }); this.horn([[196, 0.3, 0.4], [247, 0.75, 0.4], [294, 1.2, 1.3]]); }
        else this.horn([[196, 0.3, 0.9], [165, 1.3, 1.6]], 0.07);
        break;
    }
  }

  /** Once a frame: where the listener is, the beds, marching columns and the player's own feet and sword arm. */
  frame(battle, camera, yaw, dt, playing) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime, p = battle.player;
    this.lx = camera.position.x; this.lz = camera.position.z; this.lyaw = yaw;
    // how much fighting there is, and how near
    let engaged = 0, ex = 0, ez = 0;
    for (const u of battle.units) if (u.engaged && !u.routed) { engaged += u.alive; ex += u.cx * u.alive; ez += u.cz * u.alive; }
    const d = engaged ? Math.hypot(ex / engaged - this.lx, ez / engaged - this.lz) : 0;
    const roar = playing && engaged ? Math.min(1, Math.sqrt(engaged / 160)) * (22 / (22 + d)) * 0.42 : 0;
    this.crowd.gain.gain.setTargetAtTime(roar, now, 0.6);
    this.rain.gain.gain.setTargetAtTime(battle.weather.rain * (playing ? 0.3 : 0.14), now, 0.8);
    const S = battle.ground?.water?.at; this.brook.gain.gain.setTargetAtTime(S ? (playing ? 0.34 : 0.2) * (9 / (9 + Math.abs(this.lz - S.z))) : 0, now, 0.6);
    this.wind.gain.gain.setTargetAtTime(battle.weather.wind * (playing ? 0.16 : 0.08) * (1 + 0.5 * Math.sin(now * 0.37) * Math.sin(now * 0.11)), now, 0.5);
    let burn = 0;
    for (const b of (playing && battle.town?.blazes) || []) if (battle.time > b.at) burn += 0.5 * Math.min(1, (battle.time - b.at) / 28) * (14 / (14 + Math.hypot(b.x - battle.player.x, b.z - battle.player.z)));
    if (playing && battle.rampart) for (const E of battle.rampart.engines) if (E.burning) burn += Math.max(0.15, E.burnt ? 1 - (E.burn - 14) * 0.05 : Math.min(1, E.burn / 3)) * (14 / (14 + Math.hypot(E.x - this.lx, battle.town.front + battle.town.side * E.d - this.lz)));
    this.blaze.gain.gain.setTargetAtTime(Math.min(0.8, burn), now, 0.5);
    // horses at speed: one loop, as loud as the nearest of them makes it
    let hoof = 0, fast = 0, riders = 0;
    if (playing && battle.hasMounted) for (const a of battle.agents) {
      if (!a.mounted || a.beast || a.dead || a.gone || a.speed < (a === p ? 4.6 : 3)) continue;
      const dh = Math.hypot(a.x - this.lx, a.z - this.lz);
      hoof += (a.speed / 9) * (12 / (12 + dh)) ** 2; fast += a.speed; riders++;
    }
    const lh = p.horse; // the player's own horse, coming to his whistle
    if (playing && lh && !p.mounted && !lh.dead && lh.speed >= 3) { hoof += (lh.speed / 9) * (12 / (12 + Math.hypot(lh.x - this.lx, lh.z - this.lz))) ** 2; fast += lh.speed; riders++; }
    this.hooves.gain.gain.setTargetAtTime(Math.min(0.5, Math.sqrt(hoof) * 0.24), now, 0.25);
    if (riders) this.hooves.src.playbackRate.setTargetAtTime(0.85 + Math.min(0.3, (fast / riders / 9) * 0.3), now, 0.4);
    if (!playing) return;
    // units on the move: the rattle of kit, more of it for bigger units
    for (const u of battle.units) {
      if (u.routed || u.alive === 0 || u.engaged) continue;
      let c = this.unitClock.get(u);
      if (!c) this.unitClock.set(u, (c = { t: Math.random() * 0.6, x: u.cx, z: u.cz, span: 0.6 }));
      if ((c.t -= dt) > 0) continue;
      const speed = Math.hypot(u.cx - c.x, u.cz - c.z) / c.span; // over the whole interval, so men shuffling in place do not count
      c.x = u.cx; c.z = u.cz; c.t = c.span = 0.45 + Math.random() * 0.35;
      if (speed > 0.7) this.play(Math.random() < 0.6 ? 'armour' : 'step', u.cx + (Math.random() - 0.5) * 8, u.cz, 0.35 + Math.sqrt(u.alive) * 0.08, { rate: 0.85, gapMs: 20 });
    }
    // the player's own feet, kit and sword arm
    if (!p.dead) {
      // at a walk the horse's feet fall one at a time, at a trot two by two; faster than that the gallop loop above takes over
      const v = Math.abs(p.speed), trots = p.hAnim === 'hTrot';
      this.hoofDist = (this.hoofDist || 0) + (p.mounted && v < 4.6 ? v * dt : 0);
      if (this.hoofDist > (trots ? 1.33 : 0.62)) { this.hoofDist = 0; this.play('step', undefined, undefined, trots ? 0.36 : 0.24, { rate: 0.72, must: true }); }
      this.stepDist += p.mounted ? 0 : p.speed * dt;
      const stride = p.speed > 3.5 ? 1.25 : 0.78;
      if (this.stepDist > stride) { this.stepDist = 0; this.play('step', undefined, undefined, 0.32, { must: true }); if (Math.random() < 0.5) this.play('armour', undefined, undefined, 0.14, { must: true }); }
      if (p.state === 'attack' && this.prevState !== 'attack') { this.play('swing', undefined, undefined, 0.75, { must: true }); if (Math.random() < 0.6) this.play('effort', undefined, undefined, 0.45, { must: true }); }
      if (p.state === 'guard' && this.prevState !== 'guard') this.play('cloth', undefined, undefined, 0.3, { must: true });
      this.prevState = p.state;
    }
  }

  /** Battle start: swords out along the line. */
  begin(battle) {
    this.unitClock.clear(); this.prevState = 'idle';
    if (!this.ready) return;
    if (battle.herd && !this.clips.trumpet) Object.assign(this.clips, elephantVoices(this.ctx)); // (only when they are wanted: they take a moment)
    const p = battle.player;
    for (let i = 0; i < 5; i++) this.play('draw', p.x + (Math.random() - 0.5) * 16, p.z - 2 - Math.random() * 3, 0.9, { delay: 0.2 + i * 0.13, must: true });
  }

  /** Fade the beds out when the field is left. */
  quiet() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this.crowd.gain.gain.setTargetAtTime(0, now, 0.3); this.hooves.gain.gain.setTargetAtTime(0, now, 0.3); this.wind.gain.gain.setTargetAtTime(0, now, 0.3); this.rain.gain.gain.setTargetAtTime(0, now, 0.3); this.brook.gain.gain.setTargetAtTime(0, now, 0.3);
  }
}
