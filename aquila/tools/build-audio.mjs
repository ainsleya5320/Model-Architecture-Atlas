// Builds src/assets/sounds.mp3 (one file holding every sound) and src/assets/sounds.json (where each one sits).
// Sources go in assets-src/audio/ (see CREDITS.md). Needs ffmpeg on the path.
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SRC = new URL('../assets-src/audio/', import.meta.url).pathname, OUT = new URL('../src/assets/', import.meta.url).pathname;
const RATE = 44100;
const decode = (file) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2).slice(); };
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / (x.length || 1));
const db = (v) => 20 * Math.log10(v + 1e-9);

/** Cut silence from both ends (threshold relative to the clip's own peak). */
function trim(x, rel = 0.03, pad = 0.008) {
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const th = peak * rel, win = 256;
  let a = 0, b = x.length;
  for (; a < x.length - win; a += win) { let m = 0; for (let i = 0; i < win; i++) m = Math.max(m, Math.abs(x[a + i])); if (m > th) break; }
  for (; b > a + win; b -= win) { let m = 0; for (let i = 1; i <= win; i++) m = Math.max(m, Math.abs(x[b - i])); if (m > th) break; }
  return x.slice(Math.max(0, a - pad * RATE), Math.min(x.length, b + pad * RATE * 4));
}
/** Scale to a target loudness (measured over the loudest half, so tails do not skew it), keep peaks under -1 dB, fade the ends. */
function level(x, target) {
  const frames = []; for (let i = 0; i + 1024 <= x.length; i += 1024) frames.push(rms(x.subarray(i, i + 1024)));
  frames.sort((p, q) => q - p);
  const loud = frames.length ? Math.sqrt(frames.slice(0, Math.max(1, frames.length >> 1)).reduce((s, v) => s + v * v, 0) / Math.max(1, frames.length >> 1)) : rms(x);
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = Math.min(10 ** (target / 20) / (loud + 1e-9), 0.89 / (peak + 1e-9));
  const out = x.map((v) => v * g), f = Math.min(out.length >> 2, 0.004 * RATE), tail = Math.min(out.length >> 1, 0.03 * RATE);
  for (let i = 0; i < f; i++) out[i] *= i / f;
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail;
  return out;
}
/** Split a long recording into its separate sounds. */
function split(x, minGap = 0.25, min = 0.3, max = 1.8) {
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const th = peak * 0.04, win = 512, parts = []; let start = -1, quiet = 0;
  for (let i = 0; i + win <= x.length; i += win) {
    let m = 0; for (let k = 0; k < win; k++) m = Math.max(m, Math.abs(x[i + k]));
    if (m > th) { if (start < 0) start = i; quiet = 0; }
    else if (start >= 0 && (quiet += win) > minGap * RATE) { parts.push(x.slice(start, i - quiet + win * 4)); start = -1; }
  }
  return parts.filter((p) => p.length > min * RATE && p.length < max * RATE);
}

const ls = (dir, re) => readdirSync(SRC + dir).filter((f) => re.test(f)).sort().map((f) => SRC + dir + '/' + f);
const groups = {};
const add = (name, files, target, max = 99) => { groups[name] = files.slice(0, max).map((f) => level(trim(typeof f === 'string' ? decode(f) : f), target)); };

add('swing', ls('swishes', /swish-(1|3|4|5|6|7|8|9)\.wav$/), -24);
add('clash', [...ls('rpg80', /^(blade|metal)_0\d\.ogg$/), ...ls('rpg', /^metal-(small\d|ringing)\.wav$/)], -20);
add('block', [...ls('impact', /\.ogg$/), ...ls('rpg80', /^wood_0[35]\.ogg$/), ...ls('rpg', /^wood-small\.wav$/)], -19);
add('armour', [...ls('rpg', /^(chainmail\d|armor-light)\.wav$/), ...ls('rpg80', /^chain_0\d\.ogg$/)], -22);
add('cloth', ls('rpg', /^cloth-heavy\.wav$/), -24);
add('draw', ls('rpg', /^sword-unsheathe[2345]?\.wav$/), -22);
add('step', ls('steps', /^(leaves0\d|mud02|gravel)\.ogg$/), -26);
// voices: sorted by how long the voiced part is
const yells = ls('yells', /yell\d+\.wav$/).map((f) => trim(decode(f), 0.05)).filter((x) => x.length > 0.12 * RATE);
const by = (lo, hi) => yells.filter((x) => x.length >= lo * RATE && x.length < hi * RATE);
add('effort', by(0.12, 0.5), -21, 10);
add('shout', by(0.5, 1.0), -21, 12);
add('cry', by(1.0, 2.6), -21, 10);
add('hurt', ls('yells', /grunt\d+\.wav$/), -21);
add('death', split(decode(SRC + 'death_pain_grunts.wav')), -21, 10);

// what is said on the field, line by line (each group holds one clip per line, in order), and the player's own horse
const VOICE = new URL('../assets-src/voice/', import.meta.url).pathname, MUSIC = new URL('../assets-src/music/', import.meta.url).pathname;
for (const id of ['front', 'pride', 'odds', 'spoils', 'crown', 'ground', 'peace']) add('say_' + id, [0, 1, 2].map((i) => `${VOICE}${id}-${i}.mp3`), -17);
for (const k of ['hold', 'advance', 'charge', 'wall', 'follow']) add('say_' + k, [`${VOICE}order-${k}.mp3`], -17);
for (const k of ['rally', 'dare']) add('say_' + k, [`${VOICE}${k}.mp3`], -17);
for (const k of ['arrows', 'javelins', 'horse', 'left', 'right', 'back', 'again', 'run']) add('say_' + k, [`${VOICE}warn-${k}.mp3`], -18);
add('neigh', [MUSIC + 'neigh.wav'], -20); add('snort', [MUSIC + 'snort.wav'], -24);

// the crowd bed: a stretch from the middle, its end folded into its start so it loops
{
  const x = decode(SRC + 'crowd_shouting.ogg'), len = 11 * RATE, fade = 1.5 * RATE, from = 6 * RATE;
  const loop = new Float32Array(len);
  for (let i = 0; i < len; i++) { const w = i < fade ? i / fade : 1; loop[i] = x[from + fade + i] * w + (i < fade ? x[from + fade + len + i] * (1 - w) : 0); }
  // shift so the blend sits at the start: sample i<fade mixes the stretch just past the end back in
  groups.crowd = [level(loop, -22).map((v, i, a) => v)];
}

// horses at the gallop: already a loop, so only levelled (no trim, no fades)
{
  const x = decode(SRC + 'gallop/gallop_01.ogg'), target = 10 ** (-21 / 20) / (rms(x) + 1e-9);
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  groups.gallop = [x.map((v) => v * Math.min(target, 0.89 / peak))];
}

const gap = Math.round(0.09 * RATE), index = {}; let total = gap;
for (const g in groups) for (const c of groups[g]) total += c.length + gap;
const sprite = new Float32Array(total); let at = gap;
for (const g in groups) { index[g] = []; for (const c of groups[g]) { sprite.set(c, at); index[g].push([+(at / RATE).toFixed(4), +(c.length / RATE).toFixed(4)]); at += c.length + gap; } }
const raw = join(mkdtempSync(join(tmpdir(), 'aq-')), 'sprite.f32');
writeFileSync(raw, Buffer.from(sprite.buffer));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-q:a', '5', OUT + 'sounds.mp3']);
writeFileSync(OUT + 'sounds.json', JSON.stringify(index));
for (const g in groups) console.log(g.padEnd(7), String(groups[g].length).padStart(2), 'clips ', groups[g].map((c) => `${(c.length / RATE).toFixed(2)}s/${db(rms(c)).toFixed(0)}dB`).join(' '));
console.log(`sprite ${(total / RATE).toFixed(1)} s`);

// the voice over the cut scenes: a sheet of its own, fetched only for a life
{
  const CUT = { prologue: 4, oath: 3, triumph: 3, rubicon: 3, victory: 3, ides: 4 }, at = {}, parts = []; let t = 0;
  for (const [k, n] of Object.entries(CUT)) { at[k] = []; for (let i = 0; i < n; i++) { const x = level(trim(decode(`${VOICE}cut-${k}-${i}.mp3`)), -17); at[k].push([+(t / RATE).toFixed(3), +(x.length / RATE).toFixed(3)]); parts.push(x, new Float32Array(Math.round(0.3 * RATE))); t += x.length + Math.round(0.3 * RATE); } }
  const all = new Float32Array(t); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const f = join(mkdtempSync(join(tmpdir(), 'aq-')), 'n.f32'); writeFileSync(f, Buffer.from(all.buffer));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', f, '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '56k', OUT + 'narration.mp3']); writeFileSync(OUT + 'narration.json', JSON.stringify(at));
}

// music, all brought to one loudness, and the murmur of a full house
if (process.argv.includes('music')) for (const [name, rate, lufs] of [['theme', 80, -18], ['villa', 72, -19], ['intrigue', 72, -20], ['map', 72, -19], ['battle', 80, -18]]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', MUSIC + name + '.mp3', '-af', `loudnorm=I=${lufs}:TP=-1.5:LRA=11`, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', rate + 'k', '-joint_stereo', '1', `${OUT}music_${name}.mp3`]);
if (process.argv.includes('music')) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', MUSIC + 'murmur.wav', '-af', 'loudnorm=I=-26:TP=-3', '-ar', '32000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', OUT + 'murmur.mp3']);
