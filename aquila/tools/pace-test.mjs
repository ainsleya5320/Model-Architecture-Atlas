// The watcher that keeps battles smooth (src/game/pace.js), tried on machines that exist only here: each has a card that needs so long for the best
// picture, a script that needs so long for a frame, and a screen that shows a new frame so many times a second.
import assert from 'node:assert/strict';
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
const { Pace } = await import('../src/game/pace.js');
const RUNGS = [1, 0.77, 0.59, 0.45, 0.31, 0.21, 0.19];

function play({ card, script = 5, screen = 60, tells = true, lies = 1, seconds = 60, sharp = false, first = 1, keep = false, heavier = null }) {
  if (!keep) localStorage.d = {};
  let gpu = 0; const moves = [], pace = new Pace({ rungs: RUNGS, first, about: 'x', set: (i) => moves.push(i), clock: tells ? { begin() {}, end() {}, read: () => gpu * lies } : null }); pace.sharp = sharp;
  let now = 1000, done = 1000, slow = 0, n = 0; const tick = 1000 / screen, tail = [];
  while (now < 1000 + seconds * 1000) {
    const t = (now - 1000) / 1000, c = heavier && t > heavier.from && t < heavier.to ? heavier.card : card, need = c * (0.25 + 0.75 * RUNGS[pace.at]); gpu += (need - gpu) * 0.12;
    done = Math.max(done, now - tick) + Math.max(need, script); const shown = Math.max(tick, Math.ceil((done - now) / tick - 1e-6) * tick); // (the card works ahead by a frame, and the screen shows each at its next turn)
    now += shown; pace.frame(now); n++; if (t > seconds - 10) tail.push(shown); if (shown > 25) slow++;
  }
  return { at: pace.at, moves, ms: tail.reduce((a, b) => a + b, 0) / tail.length, slow: slow / n, pace };
}
const rough = (r) => `rung ${r.at}, ${(1000 / r.ms).toFixed(0)} a second, ${r.moves.length} moves`;
for (const tells of [true, false]) {
  const fast = play({ card: 6, tells }); assert.equal(fast.at, 0, 'a fast card gets the best picture'); assert.ok(fast.ms < 17.5);
  const fair = play({ card: 24, tells }); assert.ok(fair.ms < 18.5 && fair.at > 0 && fair.at < 5, `a fair card: ${rough(fair)}`); assert.ok(fair.moves.length < 12, `it settles: ${fair.moves}`);
  const weak = play({ card: 45, tells }); assert.ok(weak.ms < 21, `a weak card: ${rough(weak)}`);
  const poor = play({ card: 110, tells }); assert.equal(poor.at, RUNGS.length - 1, `a poor card gives up all it can: ${rough(poor)}`);
  const bound = play({ card: 5, script: 30, tells }); assert.ok(bound.at <= 1, `where the script is slow a plainer picture is no help: ${rough(bound)}`);
  const swift = play({ card: 5, screen: 144, tells }); assert.equal(swift.at, 0); assert.ok(swift.ms < 8);
  const saver = play({ card: 5, screen: 30, tells }); assert.ok(saver.at <= 1, `a phone that saves its battery shows 30 a second whatever is drawn: ${rough(saver)}`);
  const charge = play({ card: 12, tells, seconds: 90, heavier: { from: 20, to: 45, card: 30 } }); assert.ok(charge.at <= 1, `after the press the better picture comes back: ${rough(charge)}`); assert.ok(charge.slow < 0.16, `and it dragged for little of the time: ${charge.slow} ${charge.moves}`);
  const sharp = play({ card: 34, tells, sharp: true }); assert.ok(RUNGS[sharp.at] >= 0.45, `who wants it sharp keeps it so: ${rough(sharp)}`);
  play({ card: 45, tells }); const again = play({ card: 45, tells, keep: true, seconds: 12 }); assert.ok(again.moves[0] >= 3, 'what was found out is remembered');
  console.log('moves in the charge', charge.moves.join(' '), charge.slow.toFixed(3));
  console.log(tells ? 'the card tells how long it takes' : 'it does not', '|', [fast, fair, weak, poor, bound, swift, saver, charge, sharp].map(rough).join(' | '));
}
// a card that counts wrongly: a third of the truth, and twice the truth
const low = play({ card: 34, lies: 0.33 }), high = play({ card: 12, lies: 2 }); console.log('cards that lie |', [low, high].map(rough).join(' | '));
assert.ok(low.ms < 20, `one that says it is idle: ${rough(low)}`); assert.ok(low.moves.length < 16, `without going up and down for ever: ${low.moves}`); assert.ok(high.ms < 18 && high.at <= 1, `one that says it is overworked: ${rough(high)}`);
// the bow: more dots while he aims, on whatever can stand it, and back to what it was a moment after
function shoot({ card, screen = 60, tells = true }) {
  localStorage.d = {}; let gpu = 0, dots = 1; const pace = new Pace({ rungs: RUNGS, first: 1, about: 'x', set: (i, more = 1) => { dots = Math.min(1, RUNGS[i] * more * more); }, clock: tells ? { begin() {}, end() {}, read: () => gpu } : null });
  let now = 1000, done = 1000; const tick = 1000 / screen, held = [], loose = [];
  while (now < 76000) {
    const t = (now - 1000) / 1000, aims = t > 40 && t < 70 && t % 5 < 3, need = card * (0.25 + 0.75 * dots); gpu += (need - gpu) * 0.12; done = Math.max(done, now - tick) + Math.max(need, 5);
    const shown = Math.max(tick, Math.ceil((done - now) / tick - 1e-6) * tick); now += shown; pace.aim(aims, shown / 1000); pace.frame(now); if (t > 35 && t < 40) loose.push(dots, shown); if (aims && t > 41) held.push([dots, shown]);
  }
  const mid = (l, i) => l.reduce((a, b) => a + b[i], 0) / l.length; return { before: loose[0], held: mid(held, 0), ms: mid(held, 1), after: dots, up: pace.up, most: pace.most };
}
for (const tells of [true, false]) {
  const fast = shoot({ card: 6, tells }), fair = shoot({ card: 26, tells }), weak = shoot({ card: 60, tells }), poor = shoot({ card: 110, tells }); console.log('the bow drawn |', [fast, fair, weak, poor].map((r) => `${r.before.toFixed(2)} -> ${r.held.toFixed(2)} of the dots, ${(1000 / r.ms).toFixed(0)} a second`).join(' | '));
  assert.ok(fast.held === 1, 'a fast card has nothing to add'); assert.ok(fair.held > fair.before * 1.25, 'a fair one adds'); assert.ok(fair.ms < 30 && weak.ms < 42, 'and none is dragged down by it');
  for (const r of [fast, fair, weak, poor]) assert.equal(r.up, 0, 'and it is given back'); assert.ok(poor.held <= poor.before * 1.05, 'a poor one is left alone');
}
console.log('ok: battles keep their pace');
