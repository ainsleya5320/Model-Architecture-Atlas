// Films, event paintings, music and the sound of places, made small: from assets-src/hf2/{vid,aff,music,sfx} into src/assets. Needs ffmpeg.
// Run: node tools/build-films.mjs [films|pictures|sound]
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { promisify } from 'node:util';
import sharp from 'sharp';
const run = promisify(execFile), IN = new URL('../assets-src/hf2/', import.meta.url).pathname, OUT = new URL('../src/assets/', import.meta.url).pathname, want = process.argv[2];
const FILMS = 'camp rome masks pass line steps triumph river empty sunset capitol galley arena road burning pyre exile engines civil retreat vote orator wedding alley forest cavalry uproar lictors helmet gate winter'.split(' '), CUT = { burning: 3.9 }, NOT = /^uproar$/; // (that one is not used: a house full of outstretched arms says something else)
const EVENTS = 'veterans corn farmers hired clerk turncoat bandits refugees omens builder'.split(' '), TUNES = 'senate siege grief triumph battle2 summer power'.split(' ');
if (!want || want === 'films') { mkdirSync(OUT + 'films', { recursive: true }); let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < FILMS.length) { const n = i++, name = FILMS[n]; if (NOT.test(name)) continue; const to = `${OUT}films/${name}.webm`, had = `${IN}webm/${n}.webm`; if (existsSync(had)) { copyFileSync(had, to); continue; }
  await run('ffmpeg', ['-v', 'error', '-y', ...(CUT[name] ? ['-t', CUT[name]] : []), '-i', `${IN}vid/${n}.mp4`, '-vf', 'scale=1024:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-crf', '37', '-b:v', '0', '-row-mt', '1', '-threads', '2', '-deadline', 'good', '-cpu-used', '3', '-c:a', 'libopus', '-b:a', '48k', '-ac', '2', to]); } })); }
if (!want || want === 'pictures') { mkdirSync(OUT + 'events', { recursive: true }); for (const [n, name] of EVENTS.entries()) await sharp(`${IN}aff/${n}.png`).resize(1040).webp({ quality: 76 }).toFile(`${OUT}events/${name}.webp`); }
if (!want || want === 'sound') {
  const gain = (f, to) => { const m = execFileSync('sh', ['-c', 'ffmpeg -v info -i "$0" -af loudnorm=print_format=summary -f null - 2>&1', f]).toString(); return to - +/Input Integrated:\s+(-?[\d.]+)/.exec(m)[1]; };
  const mp3 = (f, to, db, rate, more = '') => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-af', `volume=${gain(f, db).toFixed(1)}dB,alimiter=limit=0.89${more}`, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', rate, OUT + to]);
  for (const [n, name] of TUNES.entries()) mp3(`${IN}music/${n}.mp3`, `music_${name}.mp3`, /siege|battle/.test(name) ? -18 : -19.5, '64k');
  for (const name of ['garden', 'street', 'fires']) mp3(`${IN}sfx/${name}.wav`, `room_${name}.mp3`, -28, '48k'); mp3(`${IN}sfx/cheer.wav`, 'cheer.mp3', -20, '56k', ',afade=t=out:st=8.5:d=1.5');
}
