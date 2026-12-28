// The voices of elephants, and the weight of their feet. There was no recording of one free for anybody to use, so they are made here,
// out of sums: a trumpet is a stack of harmonics forced up through a long tube, tearing at the edges; a rumble is mostly too low to hear.
const TAU = Math.PI * 2;
function voice(ctx, long, { pitch, loud, bright = 1, tear = 0.4, breath = 0.12, parts = 16 }) {
  const rate = ctx.sampleRate, n = Math.floor(rate * long), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0), ph = new Float64Array(parts).map(() => Math.random() * TAU); let v = 0, rough = 0, last = 0, wob = 0, top = 1e-6;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / rate; wob = wob * 0.9994 + (Math.random() - 0.5) * 0.0024; const f = pitch(u) * (1 + 0.012 * Math.sin(TAU * 6.3 * t) + wob * 3), L = loud(u); let s = 0;
    for (let k = 0; k < parts; k++) { const h = f * (k + 1); if (h > rate * 0.45) break; ph[k] += (TAU * h) / rate; const form = 0.35 + Math.exp(-(((h - 1150 * bright) / 700) ** 2)) + 0.7 * Math.exp(-(((h - 2700 * bright) / 900) ** 2)); s += (Math.sin(ph[k]) * form) / (k + 1) ** 0.55; }
    rough = rough * 0.992 + (Math.random() - 0.5) * 0.09; const torn = 1 - tear * (0.5 + 0.5 * Math.sin(TAU * (f / 7) * t)) * Math.min(1, 0.4 + Math.abs(rough) * 4);
    v = v * 0.55 + (Math.random() - 0.5) * 0.9; const x = Math.tanh((s * torn * 0.8 + v * breath) * L * 1.6); last = last * 0.25 + x * 0.75; d[i] = last; top = Math.max(top, Math.abs(last));
  }
  for (let i = 0; i < n; i++) d[i] *= (0.8 / top) * Math.min(1, i / 300, (n - i) / 1500); return b;
}
const rise = (u, a, b) => Math.min(1, u / a) * Math.min(1, Math.max(0, (1 - u) / b));
export function elephantVoices(ctx) {
  const vary = () => 0.9 + Math.random() * 0.2;
  const trumpet = [0, 1, 2].map((i) => { const k = vary(), peak = [0.18, 0.3, 0.12][i]; return voice(ctx, [1.5, 1.9, 1.1][i], { pitch: (u) => k * (u < peak ? 300 + 270 * (u / peak) : 570 - 60 * Math.sin((u - peak) * 9) - 190 * Math.max(0, (u - 0.72) / 0.28) ** 1.5), loud: (u) => rise(u, 0.07, 0.25), tear: 0.45 }); });
  const bellow = [0, 1].map((i) => { const k = vary(); return voice(ctx, [2.4, 1.9][i], { pitch: (u) => k * (190 + 60 * Math.sin(Math.min(1, u * 3) * 1.57) - 150 * u), loud: (u) => rise(u, 0.06, 0.55), bright: 0.55, tear: 0.75, breath: 0.25, parts: 20 }); });
  const rumble = [0, 1].map(() => { const k = vary(); return voice(ctx, 2.2, { pitch: (u) => k * (31 + 7 * Math.sin(u * 3.1)), loud: (u) => rise(u, 0.25, 0.4), bright: 0.13, tear: 0.6, breath: 0.03, parts: 9 }); });
  const stomp = [0, 1, 2, 3].map(() => {
    const rate = ctx.sampleRate, n = Math.floor(rate * 0.42), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0), k = vary(); let p = 0, v = 0;
    for (let i = 0; i < n; i++) { const t = i / rate; p += (TAU * k * (38 + 46 * Math.exp(-t * 26))) / rate; v = v * 0.93 + (Math.random() - 0.5) * 0.3; d[i] = (Math.sin(p) * Math.exp(-t * 11) * 0.85 + v * 0.8 * Math.exp(-t * 19)) * Math.min(1, i / 60) * Math.min(1, (n - i) / 900); }
    return b;
  });
  return { trumpet, bellow, rumble, stomp };
}
