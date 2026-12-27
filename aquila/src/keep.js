// Where saved games are kept besides this browser. Played as a claude.ai artifact, each save is also written to the
// artifact's own store, private to whoever is playing, so it outlives the browser's storage and turns up on another
// computer. Anywhere else (the single file, a dev server) there is no such store, and all this does nothing.
// Also: packing the saves into a line of text and back, to carry them from one copy of the game to another.
export const SAVE = 'aquila.campaign.v1', LIFE = 'aquila.career.v1'; // (a career and a campaign are saved side by side)
const NAMES = { [SAVE]: 'campaign', [LIFE]: 'career' }, STAMPS = 'aquila.kept', MARK = 'AQUILA1.';

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
const stamps = () => { try { return JSON.parse(get(STAMPS)) || {}; } catch { return {}; } };
const stamp = (key, at) => put(STAMPS, JSON.stringify({ ...stamps(), [NAMES[key]]: at }));

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function pack(text) { const b = await through(new TextEncoder().encode(text), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }
async function unpack(s) { return new TextDecoder().decode(await through(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream('gzip'))); }

let shelf = null; // the player's own documents, once the store has answered
const waiting = new Set(); let busy = false;
/** Write what is waiting, one document at a time. A save that will not go is tried again with the next one. */
async function flush() {
  if (!shelf || busy) return;
  busy = true;
  try {
    while (waiting.size) {
      const key = waiting.values().next().value; waiting.delete(key);
      const text = get(key), at = stamps()[NAMES[key]] || Date.now();
      try { await shelf(NAMES[key]).set({ at, save: text ? await pack(text) : null }); } catch (e) { waiting.add(key); console.warn('save not kept', e?.code || e); break; }
    }
  } finally { busy = false; }
}
/** A save has been written or cleared in this browser. */
export function changed(key) { stamp(key, Date.now()); waiting.add(key); flush(); }

const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), ms))]);
/** Find the store and bring the newer of each save to this browser. idle(): whether the menu is still up, so that a save may be changed under it. Resolves to 'kept', or null where there is no store. */
export async function open(idle) {
  if (!window.claude?.use) return null;
  try {
    const [db, user] = await within(20000, Promise.all([window.claude.use('db'), window.claude.use('user')])), id = await user?.id();
    if (!db || !id) return null;
    const doc = (name) => db.doc(`data/users/${id}/${name}`);
    for (const key of [SAVE, LIFE]) {
      let snap = await within(15000, doc(NAMES[key]).get());
      if (snap.metadata.fromCache) { await new Promise((r) => setTimeout(r, 1500)); snap = await within(15000, doc(NAMES[key]).get()); }
      const kept = snap.exists ? snap.data() : null, mine = stamps()[NAMES[key]] || 0;
      if (kept && kept.at > mine) {
        if (idle()) { const text = kept.save ? await unpack(kept.save) : null; if (idle() && put(key, text)) stamp(key, kept.at); }
        else await doc(`${NAMES[key]}-earlier`).set({ ...kept }); // a game was begun before the answer came: put the other one by
      } else if (get(key) ? !kept || mine > kept.at : kept?.save && mine > kept.at) waiting.add(key);
    }
    shelf = doc; flush();
    return 'kept';
  } catch (e) { console.warn('no store for saves', e?.code || e); return null; }
}

/** Every saved game as one line of text, or null if there is none. */
export async function wrap() {
  const all = {}; for (const key of [SAVE, LIFE]) if (get(key)) all[NAMES[key]] = get(key);
  return Object.keys(all).length ? MARK + await pack(JSON.stringify(all)) : null;
}
/** The saved games in such a line: { campaign?, career? } as text, or null if it is not one. */
export async function unwrap(line) {
  try {
    const s = line.replace(/\s+/g, ''); if (!s.startsWith(MARK)) return null;
    const all = JSON.parse(await unpack(s.slice(MARK.length))), out = {};
    for (const key of [SAVE, LIFE]) { const t = all[NAMES[key]]; if (typeof t === 'string' && Array.isArray(JSON.parse(t).towns)) out[key] = t; }
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}
/** Put saved games from such a line in place of the ones here. */
export function take(saves) { for (const key in saves) if (put(key, saves[key])) changed(key); }
