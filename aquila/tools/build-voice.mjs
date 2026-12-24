// Packs the reader's voice: assets-src/hf2/voice/<n>.audio holds about three minutes each, <n>.json says where every paragraph begins and
// ends in it. Each paragraph is levelled, faded and made a small WebM of its own, and they are laid end to end in src/assets/voice.bin, with
// voice.json saying which is where: { key: [first byte, bytes, seconds] }. Needs ffmpeg. Run: node tools/build-voice.mjs
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const IN = new URL('../assets-src/hf2/voice/', import.meta.url).pathname, OUT = new URL('../src/assets/', import.meta.url).pathname, RATE = 24000, LOUD = -21;
const encode = (x) => new Promise((res, rej) => { const p = spawn('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', '-', '-c:a', 'libopus', '-b:a', '18k', '-application', 'voip', '-frame_duration', '60', '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'webm', '-']), out = []; p.stdout.on('data', (d) => out.push(d)); p.on('error', rej); p.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res(Buffer.concat(out)))); p.stdin.on('error', () => {}); p.stdin.end(Buffer.from(x.buffer, x.byteOffset, x.byteLength)); });
const jobs = [];
for (let i = 0; existsSync(`${IN}${i}.json`); i++) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${IN}${i}.audio`, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }), pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  for (const o of JSON.parse(readFileSync(`${IN}${i}.json`))) {
    if (o.a === undefined) { console.log('no place for', i, o.k); continue; } const x = pcm.slice(Math.round(o.a * RATE), Math.round(o.b * RATE)), f = []; for (let k = 0; k + 480 <= x.length; k += 480) { let s = 0; for (let j = k; j < k + 480; j++) s += x[j] * x[j]; f.push(s / 480); }
    f.sort((p, q) => q - p); const top = f.slice(0, Math.max(1, Math.round(f.length * 0.6))), rms = Math.sqrt(top.reduce((s, v) => s + v, 0) / top.length); let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
    const g = Math.min(10 ** (LOUD / 20) / (rms + 1e-9), 0.89 / (peak + 1e-9)), n = x.length, fade = 0.03 * RATE; for (let k = 0; k < n; k++) x[k] *= g * Math.min(1, k / (fade / 3), (n - 1 - k) / fade); jobs.push([o.k, x]);
  }
}
const done = new Array(jobs.length); let next = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (next < jobs.length) { const i = next++; done[i] = await encode(jobs[i][1]); } }));
const at = {}, parts = []; let pos = 0, secs = 0; for (const [i, [k, x]] of jobs.entries()) { if (at[k]) continue; const s = x.length / RATE; at[k] = [pos, done[i].length, +s.toFixed(1)]; pos += done[i].length; secs += s; parts.push(done[i]); }
writeFileSync(OUT + 'voice.bin', Buffer.concat(parts)); writeFileSync(OUT + 'voice.json', JSON.stringify(at)); console.log(Object.keys(at).length, 'paragraphs,', Math.round(secs / 60), 'minutes,', Math.round(pos / 1024), 'KB');
