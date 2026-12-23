// The head scan's eyes are shut. build-head.mjs opens them: it presses the shut lids back and sets a curved ball with lids round
// it in their place, and that ball wears the eye painted here. The irises are MakeHuman's (public domain).
// Shared by build-head.mjs, build-textures.mjs (the atlas head) and build-faces.mjs (the face variants).
import sharp from 'sharp';
export const EYES = [446, 586]; // where the eyeballs sit in the 1024² head texture
export const EYE_Y = 293, HALF = 29; // the row they lie on, and half the width of an open eye
/** The edges of the lids, in pixels below EYE_Y, at t: -1 the outer corner, 1 the one by the nose. */
export const upper = (t) => 0.5 + 1.25 * (t + 1) - 13 * (1 - Math.abs(t + 0.05) ** 2.3) * Math.min(1, (1 - Math.abs(t)) * 8), lower = (t) => 0.5 + 1.25 * (t + 1) + 8 * (1 - Math.abs(t - 0.05) ** 2.2) * Math.min(1, (1 - Math.abs(t)) * 8);
const Y = EYE_Y, K = 4, R = 12.2; // K: drawn this many times larger, then brought down
const IRIS = 'assets-src/npm/ara/x/package/assets/textures/eyes_lightblue.png';

/** A 1024² see-through picture with both eyes on it, to lay over the face. */
export async function eyesPng(iris = '#4b3725', duct = 0) {
  const c = [1, 3, 5].map((i) => parseInt(iris.slice(i, i + 2), 16)), n = 256;
  const src = await sharp(IRIS).ensureAlpha().extract({ left: 178, top: 600, width: 236, height: 236 }).resize(n, n).removeAlpha().greyscale().raw().toBuffer(), px = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { // its threads of light and dark, in the colour asked for
    const i = y * n + x, r = Math.hypot(x - n / 2, y - n / 2) / (n / 2), v = src[i] / 150, pupil = r < 0.36, rim = 1 - 0.75 * Math.max(0, Math.min(1, (r - 0.8) / 0.18));
    for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(255, pupil ? 8 : (c[k] * (0.55 + 0.85 * v) + 10 * v) * rim); px[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (0.99 - r) / 0.09));
  }
  const ball = (await sharp(px, { raw: { width: n, height: n, channels: 4 } }).png().toBuffer()).toString('base64');
  const eye = (cx, side) => { // side: which way the nose is
    const x = cx * K, y = Y * K, w = HALF * K, up = 13 * K, lo = 8.2 * K, inn = x + side * w, ts = Array.from({ length: 33 }, (_, i) => 1 - i / 16);
    const line = (f, from) => from.map((t) => `${(x + side * w * t).toFixed(1)} ${(y + f(t) * K).toFixed(1)}`).join(' L'), top = 'M' + line(upper, ts), low = 'L' + line(lower, [...ts].reverse()), id = 'e' + cx;
    return `<clipPath id="${id}"><path d="${top} ${low} Z"/></clipPath>
      <ellipse cx="${inn - side * 8 * K}" cy="${y + 14 * K}" rx="${7 * K}" ry="${6 * K}" fill="#b98672" fill-opacity="${duct}" filter="url(#soft)"/>
      <g clip-path="url(#${id})">
        <rect x="${x - w - 9}" y="${y - up - 9}" width="${2 * w + 18}" height="${up + lo + 40}" fill="url(#white${cx})"/>
        <ellipse cx="${inn - side * 2.2 * K}" cy="${y + 2.8 * K}" rx="${4.2 * K}" ry="${2.8 * K}" fill="#b0685c" filter="url(#fine)"/>
        <image href="data:image/png;base64,${ball}" x="${x - R * K}" y="${y - 1.6 * K - R * K}" width="${2 * R * K}" height="${2 * R * K}"/>
        <path d="${top}" transform="translate(0 ${1.6 * K})" stroke="#1c100c" stroke-opacity="0.62" stroke-width="${7 * K}" fill="none" filter="url(#shade)"/>
        <circle cx="${x - 4 * K}" cy="${y - 5.6 * K}" r="${1.35 * K}" fill="#fff" fill-opacity="0.85" filter="url(#fine)"/>
      </g>
      <path d="${top}" stroke="#2b1a13" stroke-opacity="0.85" stroke-width="${1.9 * K}" stroke-linecap="round" fill="none" filter="url(#lash)"/>
      <path d="M${low.slice(1)}" stroke="#8a5a4c" stroke-opacity="0.8" stroke-width="${1.5 * K}" fill="none" filter="url(#fine)"/>`;
  };
  const white = (cx) => `<radialGradient id="white${cx}" gradientUnits="userSpaceOnUse" cx="${cx * K}" cy="${Y * K}" r="${29 * K}"><stop offset="0.35" stop-color="#cfc3b8"/><stop offset="0.75" stop-color="#bda79a"/><stop offset="1" stop-color="#94695c"/></radialGradient>`;
  const blur = (id, d) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${d * K}"/></filter>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${1024 * K}" height="${1024 * K}"><defs>${blur('fine', 0.35)}${blur('lash', 0.6)}${blur('shade', 1.7)}${blur('soft', 1.5)}${EYES.map(white).join('')}</defs>${eye(EYES[0], 1)}${eye(EYES[1], -1)}</svg>`;
  return sharp(Buffer.from(svg), { limitInputPixels: false }).resize(1024, 1024).png().toBuffer();
}

/** The shape of both eyes in one colour, `grow` pixels larger all round. */
export async function eyesMask(color, grow = 0) {
  const ts = Array.from({ length: 33 }, (_, i) => 1 - i / 16), k = (HALF + grow) / HALF;
  const eye = (cx, side) => `<path fill="${color}" d="M${[...ts.map((t) => [t, upper(t) - grow]), ...ts.toReversed().map((t) => [t, lower(t) + grow])].map(([t, y]) => `${cx + side * HALF * t * k} ${Y + y}`).join(' L')} Z"/>`;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${eye(EYES[0], 1)}${eye(EYES[1], -1)}</svg>`)).blur(grow > 0 ? 2.5 : 0.6).png().toBuffer();
}
