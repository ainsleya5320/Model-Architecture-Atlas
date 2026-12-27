// Is this played with a finger? Settled once, when the page loads: a phone or a tablet gets buttons on the screen, roomier
// pages and a lighter picture; a computer (one with a touch screen too) is left as it was. ?touch=1 and ?touch=0 in the address decide it by hand.
const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('touch');
export const PHONE = typeof window === 'undefined' || !window.matchMedia ? false : asked !== null ? asked !== '0' : window.matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
if (PHONE) document.documentElement.classList.add('phone');

/** Is the screen held upright? */
export const upright = () => window.innerHeight > window.innerWidth;
/** `s` as it should read here: one wording for a mouse and keys, one for a finger. */
export const say = (keys, touch) => (PHONE ? touch : keys);
/** How many points of the picture to one of the page: sharp enough for a small screen held close, and no more than `most` in all. */
export const sharpness = (w, h, most = 1.15e6) => Math.min(window.devicePixelRatio || 1, 2, Math.max(0.75, Math.sqrt(most / (w * h))));

if (PHONE) {
  // a second tap in the same place is a second tap, and two fingers belong to the game, not to the page
  for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
}

// A phone that runs short of memory takes the picture away. Nothing that was saved is lost, so say so, and offer to begin again from there.
if (PHONE) window.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); if (document.getElementById('shortof')) return; const d = document.createElement('div'); d.id = 'shortof';
  d.innerHTML = '<div class="card"><h2>The picture has gone</h2><p>Your phone ran short of memory, and took it back. Everything up to your last save is safe. Closing other apps or tabs helps.</p><button>Start again from the last save</button></div>';
  d.querySelector('button').onclick = () => location.reload(); document.body.append(d);
}, true);
