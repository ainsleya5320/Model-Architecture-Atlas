// Saves kept in the artifact's store: whichever copy is newer wins, nothing is lost, and a save survives being carried as text.
const fail = []; const ok = (c, m) => { if (!c) fail.push(m); };
const box = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const remote = new Map(), tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const claude = { use: async (n) => (n === 'user' ? { id: async () => 'u1' } : { doc: (p) => ({ get: async () => ({ exists: remote.has(p), data: () => remote.get(p), metadata: { fromCache: false } }), set: async (d) => { remote.set(p, JSON.parse(JSON.stringify(d))); } }) }) };
globalThis.window = {}; let n = 0;
/** A browser of its own, with what it has stored. */
const browser = async (store, withClaude = true) => { globalThis.localStorage = store; globalThis.window.claude = withClaude ? claude : undefined; return import(`../src/keep.js?${n++}`); };
const game = (turn) => JSON.stringify({ v: 4, turn, towns: [1, 2], name: 'Æmilius “the Elder”' }), C = 'data/users/u1/campaign';

const A = box({ 'aquila.campaign.v1': game(3) }); let k = await browser(A);
ok(await k.open(() => true) === 'kept', 'store found'); await tick(); ok(remote.has(C), 'a save from before there was a store is put in it');
A.setItem(k.SAVE, game(4)); k.changed(k.SAVE); await tick();
const B = box(); k = await browser(B); await k.open(() => true); ok(B.getItem(k.SAVE) === game(4), 'an empty browser gets the save back');
B.setItem(k.SAVE, game(9)); k.changed(k.SAVE); await tick();
k = await browser(A); await k.open(() => true); ok(A.getItem(k.SAVE) === game(9), 'the newer save, made elsewhere, wins');
globalThis.localStorage = B; k = await browser(B); await tick(5); B.setItem(k.SAVE, game(12)); k.changed(k.SAVE); await k.open(() => true); await tick(); // played on before the store answered
k = await browser(A); await k.open(() => false); ok(A.getItem(k.SAVE) === game(9), 'a save is never changed under a game in progress'); ok(remote.has(`${C}-earlier`), 'and the other one is put by');
k = await browser(A); await k.open(() => true); ok(A.getItem(k.SAVE) === game(12), 'and is there at the next visit');
A.removeItem(k.SAVE); k.changed(k.SAVE); await tick(); k = await browser(B); await k.open(() => true); ok(B.getItem(k.SAVE) === null, 'a lost campaign stays lost');
const D = box({ 'aquila.campaign.v1': game(5), 'aquila.career.v1': game(6) }); k = await browser(D, false); ok(await k.open(() => true) === null, 'no store, no harm');
const line = await k.wrap(), E = box(); k = await browser(E, false); const got = await k.unwrap(line.replace(/(.{60})/g, '$1\n ')); ok(got && got[k.SAVE] === game(5) && got[k.LIFE] === game(6), 'a line of text, folded by an e-mail, still opens');
k.take(got); ok(E.getItem(k.LIFE) === game(6), 'and is taken in'); ok(await k.unwrap(line.slice(0, -40)) === null && await k.unwrap('hello') === null, 'half a line, or nonsense, is refused');
for (const m of fail) console.log('FAIL', m); console.log(fail.length ? `${fail.length} faults` : 'all well'); process.exit(fail.length ? 1 : 0);
