// What goes on behind his back, what he wants for himself, and what he is turning into. Pure rules; the scenes for them are in more.js.
import * as R from '../campaign/rules.js';
import { CAST, ROOMS } from './people.js';
import * as C from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), roll = (s, p) => R.rand(s) < p;

// ---------- plots against him: c.scheme = { by, kind, due, known } ----------
/** The ways to ruin a man. when: is there anything to work with. Each has a scene of its own when it comes off. */
export const PLOTS = {
  slander: { w: 4, when: () => true, whisper: 'songs about you, and paying to have them sung' },
  client: { w: 3, when: (s, c) => c.clients.length > 1, whisper: 'your clients to dinner, one at a time' },
  friend: { w: 3, when: (s, c) => c.retinue.some((m) => m.id !== 'hermes' && m.id !== 'chelidon' && !m.sworn), whisper: 'to one of your own people, and it is about money' },
  papers: { w: 3, when: (s, c) => c.rank >= 2 && !c.suit, whisper: 'to your old clerks in the provinces' },
  debts: { w: 3, when: (s, c) => C.owes(c) > 500, whisper: 'up your debts, very quietly, at a good price' },
  knife: { w: 2, when: (s, c) => c.rank >= 3, whisper: 'men who are not from here, and who do not have a trade' },
};
export const foes = (c) => Object.keys(CAST).filter((id) => !c.people[id].dead && !CAST[id].lady && !CAST[id].young && c.people[id].rel <= -25);
export function plotting(state) {
  const c = state.career; if (c.place !== 'rome' || c.phase !== 'rise') return; // (it keeps until he is home)
  const p = c.scheme;
  if (p) {
    if (c.people[p.by].dead || c.people[p.by].rel > -5) { c.scheme = null; return; }
    if (p.known) return;
    if (state.turn >= p.due) { c.queue.push({ id: 'plot_' + p.kind, x: { by: p.by, ...p.x } }); c.scheme = null; c.lastScheme = state.turn; return; }
    if (roll(state, 0.22 + (C.has(c, 'hermes') ? 0.12 : 0) + (C.has(c, 'chelidon') ? (C.mate(c, 'chelidon').sworn ? 1 : 0.4) : 0) + (c.people.claudia.rel > 30 ? 0.12 : 0))) { p.known = true; c.queue.push({ id: 'warned', x: { by: p.by, kind: p.kind } }); }
    return;
  }
  if (state.turn - (c.lastScheme ?? -9) < 4 || c.queue.length > 1) return;
  const them = foes(c).filter((id) => !c.secrets?.[id] || roll(state, 0.3)); if (!them.length || !roll(state, 0.2 + 0.08 * them.length)) return;
  const by = c.enemy && them.includes(c.enemy.id) && roll(state, 0.5) ? c.enemy.id : R.pick(state, them), open = Object.entries(PLOTS).filter(([, P]) => P.when(state, c)); let n = R.rand(state) * open.reduce((a, [, P]) => a + P.w, 0), kind = open[0][0]; for (const [k, P] of open) if ((n -= P.w) <= 0) { kind = k; break; }
  const x = kind === 'client' ? { kind: R.pick(state, c.clients).kind } : kind === 'friend' ? { who: R.pick(state, c.retinue.filter((m) => m.id !== 'hermes' && m.id !== 'chelidon' && !m.sworn)).id } : {};
  c.scheme = { by, kind, x, due: state.turn + 2 + (roll(state, 0.5) ? 1 : 0), known: false };
}
/** His own turn at it. Returns what is said of it. */
export function against(state, id) {
  const c = state.career, p = c.people[id], n = CAST[id].call, r = R.rand(state) + 0.05 * C.tongue(c) + (C.has(c, 'chelidon') ? 0.2 : 0) + (c.named?.true === -1 ? 0.12 : 0); c.last.scheme = state.turn;
  leanTo(state, { true: -1 });
  if (r > 0.62) { p.auct = Math.max(5, p.auct - 9); p.pop = Math.max(3, p.pop - 9); p.shamed = state.turn; C.fx(state, { auct: 1 }); return R.pick(state, [`By the end of the month there is a song about ${n}. It is a good song. Nobody knows who wrote it, and you find that you know all the words.`, `Somebody has been asking what became of the money for the road at Nola. ${n} has been explaining for a fortnight. Nothing makes a man look guilty like a fortnight of it.`, `A letter of ${n}’s is found in a fish market. It is entirely genuine, which is the beauty of it. It is only that nobody was meant to read it.`]); }
  if (r > 0.34) return `It comes to nothing. Your man was drunk, or honest. ${n} never knows how close it was, and nor, really, do you.`;
  C.fx(state, { auct: -5, rel: { [id]: -22 }, crime: roll(state, 0.4) ? ['Slander, with witnesses', 1] : undefined }); return `Your man is found, and asked, and says your name before anyone has touched him. ${n} does not make a scene. ${n} bows to you across the whole width of the Forum, very low.`;
}

// ---------- what he wants: c.aim = { id, from, by, base } ----------
const kids = (c) => c.children.filter((k) => !k.dead).length;
export const AIMS = {
  rich: { name: 'Money, and none of it owed', text: 'Have 3,000 silver in your own purse, and no debts', now: (s, c) => (C.owes(c) > 0 ? `You still owe ${Math.round(C.owes(c))}` : `${Math.floor(c.purse)} of 3,000`), met: (s, c) => c.purse >= 3000 && C.owes(c) < 1, years: 7, gives: { auct: 5, rel: { crassipes: 15 } }, won: 'Crassipes comes to dinner and prices the silver. When he gets to the end he looks, for the first time since you have known him, thoughtful.' },
  loved: { name: 'To be known by name in every street', text: 'Reach 70 popularity', now: (s, c) => `${Math.round(c.pop)} of 70`, met: (s, c) => c.pop >= 70, open: (s, c) => c.pop < 60, years: 6, gives: { auct: 4, rel: { naso: 12 } }, won: 'A child you have never seen before says your name to another child, and points. You had wanted this for so long that you had not thought about what one does next.' },
  sword: { name: 'To be the best soldier of your age', text: 'Win five more battles', now: (s, c) => `${Math.max(0, c.rec.won - c.aim.base)} of 5`, base: (c) => c.rec.won, met: (s, c) => c.rec.won - c.aim.base >= 5, years: 9, gives: { love: 15, auct: 6, xp: 200 }, won: 'The men have a way of saying your name now that has nothing to do with you. It is a word for what happens when you arrive.' },
  spoils: { name: 'To kill a general with your own hand', text: 'Kill an enemy commander in single combat', now: (s, c) => ((c.rec.duels || 0) > c.aim.base ? 'Done' : 'Not yet'), base: (c) => c.rec.duels || 0, met: (s, c) => (c.rec.duels || 0) > c.aim.base, years: 10, gives: { auct: 10, pop: 8, love: 8 }, won: 'Three men have done it since the city was founded, and one of those was Romulus. You hang the armour up yourself, and it is heavier than you remember.' },
  stone: { name: 'A house that will outlast you', text: 'Finish five rooms of your house', now: (s, c) => `${Object.keys(c.rooms).length} of 5`, met: (s, c) => Object.keys(c.rooms).length >= 5, open: (s, c) => Object.keys(c.rooms).length < 4 && Object.keys(ROOMS).length >= 5, years: 8, gives: { auct: 6, wife: 15 }, won: 'The last of the workmen goes. You walk through it in the evening, with nobody there. In one of the doorways someone, a long time ago, marked off how tall you were.' },
  line: { name: 'A name that goes on', text: 'Have two children, and a wife who is fond of you', now: (s, c) => `${kids(c)} of 2 children${c.wife ? `, ${c.wife.name}’s affection ${Math.round(c.wife.love)} of 60` : ', and no wife'}`, met: (s, c) => kids(c) >= 2 && c.wife && c.wife.love >= 60, open: (s, c) => kids(c) < 2, years: 9, gives: { auct: 4, wife: 10 }, won: 'There is a row going on in the garden about a wooden horse. You stand and listen to it for some time before you go out to be consul, or whatever it is today.' },
  judge: { name: 'To hear Corvinus say something kind', text: 'Bring Corvinus’s opinion of you to 35', now: (s, c) => `It stands at ${String(Math.round(c.people.corvinus.rel)).replace('-', '−')}`, met: (s, c) => !c.people.corvinus.dead && c.people.corvinus.rel >= 35, open: (s, c) => !c.people.corvinus.dead && c.people.corvinus.rel < 20, years: 8, gives: { auct: 9 }, won: 'He stops in front of you on the Sacred Way. “You are,” he says, and looks for the word, and is seen by several people not to find a worse one, “adequate.” You are unable to speak.' },
  law: { name: 'To rule the Senate with your voice', text: 'Carry the Senate three more times', now: (s, c) => `${(c.floor?.won || 0) - c.aim.base} of 3`, base: (c) => c.floor?.won || 0, met: (s, c) => (c.floor?.won || 0) - c.aim.base >= 3, open: (s, c) => c.rank >= 2, years: 9, gives: { auct: 9, rel: { facundus: 12 } }, won: 'You get up to speak, and three hundred men stop talking. Facundus, who knows precisely what that is worth, lays down his pen.' },
};
AIMS.avenge = { name: 'To see the last of the men who killed your father', text: 'Settle with all three who are left, one way or the other', now: (s, c) => `${3 - (c.flags.killers || 0)} of 3`, met: (s, c) => c.flags.killers === 0, open: (s, c) => c.flags.killers > 0, years: 22, gives: { auct: 8, love: 10 }, won: 'You go and tell him. It is a stone, in a garden that belongs to everyone now, and children are playing round it. You find that you have not got very much to say, and that it is a pleasant afternoon.' };
export const aimsFor = (state) => { const c = state.career, done = c.aimsDone || {}; const open = Object.keys(AIMS).filter((k) => !done[k] && (!AIMS[k].open || AIMS[k].open(state, c)) && !(AIMS[k].met(state, { ...c, aim: { base: AIMS[k].base?.(c) || 0 } }))), k = state.turn % Math.max(1, open.length); return [...open.slice(k), ...open.slice(0, k)].slice(0, 4); };
export function aimAt(state, id) { const c = state.career, A = AIMS[id]; c.aim = { id, from: state.turn, by: state.turn + A.years * 4, base: A.base ? A.base(c) : 0 }; }
function wanting(state) {
  const c = state.career; if (c.phase !== 'rise') return;
  if (c.aim) {
    const A = AIMS[c.aim.id]; if (!A) { c.aim = null; return; }
    if (A.met(state, c)) { const id = c.aim.id; (c.aimsDone ||= {})[id] = state.turn; c.aim = null; c.aimed = state.turn; c.queue.push({ id: 'aimed', x: { id } }); }
    else if (state.turn >= c.aim.by) { const id = c.aim.id; (c.aimsDone ||= {})[id] = -1; c.aim = null; c.aimed = state.turn; c.queue.push({ id: 'aimlost', x: { id } }); }
  } else if (c.place === 'rome' && state.turn >= 6 && state.turn - (c.aimed ?? -9) >= 3 && c.queue.length < 2 && state.turn - (c.seen.aims ?? -9) >= 8 && aimsFor(state).length > 1) c.queue.push({ id: 'aims' });
}

// ---------- what he is turning into: c.mark = { mercy, gen, true }, and once Rome has noticed, c.named = { mercy: 1 or -1 } ----------
export const NATURES = {
  mercy: { up: { name: 'the Merciful', does: 'The city and the country towns vote for you more readily' }, down: { name: 'the Hard', does: 'The old families and the soldiers vote for you more readily' }, word: ['merciful', 'hard'] },
  gen: { up: { name: 'the Open-Handed', does: 'Your clients stay loyal longer, and the city votes for you more readily' }, down: { name: 'the Careful', does: '25 silver more each season' }, word: ['open-handed', 'careful'] },
  true: { up: { name: 'the Straight', does: 'The Senate listens to you more readily, and the old families vote for you' }, down: { name: 'the Subtle', does: 'Your own plots come off more often, and the men of business vote for you' }, word: ['straight', 'subtle'] },
};
export const NAMED_AT = 6;
/** Moves him a little one way or the other, quietly. */
export function leanTo(state, d) { const c = state.career; c.mark ||= { mercy: 0, gen: 0, true: 0 }; for (const k in d) if (NATURES[k]) c.mark[k] = clamp((c.mark[k] || 0) + d[k], -12, 12); }
function noticing(state) { const c = state.career; if (!c.mark || c.phase !== 'rise' || c.queue.length > 1) return; for (const k in NATURES) if (Math.abs(c.mark[k] || 0) >= NAMED_AT && !c.named?.[k] && !c.queue.some((q) => q.id === 'byname')) { c.queue.push({ id: 'byname', x: { k, way: Math.sign(c.mark[k]) } }); return; } }
export const namesOf = (c) => Object.entries(c.named || {}).map(([k, w]) => ({ k, way: w, ...NATURES[k][w > 0 ? 'up' : 'down'] }));
/** What the choices in the older scenes say about a man, by the words on the button. */
const TELLS = {
  '“I will come back with the men who went.”': { gen: 1 }, '“How much do we owe?”': { gen: -1 }, 'Swear it, and mean it': { true: 1 }, 'Take the blame': { true: 2 }, 'Blame the supply': { true: -2 }, 'Throw silver to the crowd': { gen: 2 }, 'Go first to the soldiers’ families': { gen: 1, mercy: 1 },
  'Bury him with your own hands': { mercy: 1 }, 'Put up a stone in Rome': { gen: 1 }, 'Stand by her, and laugh with them': { mercy: 1, gen: 1 }, 'Divorce her: “My wife must be above suspicion”': { mercy: -2 }, 'Hide him in your cellar': { mercy: 2 }, 'Speak to Rufinus for him': { mercy: 1, true: 1 }, 'Buy the house, when it comes up for sale': { mercy: -2, gen: -1 }, 'Walk into his house and ask why': { true: 2 }, 'Refuse': { true: 2 },
  'Put it away: “It is a private matter”': { mercy: 1 }, 'Pay half of it': { true: 1 }, 'Vote against it': { true: 1 }, 'Vote for it': { true: -1 }, 'Offer to withdraw, for a price': { true: -2, gen: -1 }, 'Vote for the better man': { true: 2 }, 'Speak against it: “No Roman dies unheard”': { mercy: 3 }, 'Vote for death': { mercy: -3 }, 'Say something about the lateness of the hour': { true: -1 }, 'Tell Corvinus what they are planning': { true: 1 }, '“Nothing happens in Rome that displeases any of us”': { true: -2 },
  'Take the buckets off them, and start a line': { gen: 2 }, 'Buy the building yourself, for a fair price': { gen: 1 }, 'Watch how he does it': { gen: -2 }, 'Open your own granary': { gen: 3 }, 'Find out who is hoarding': { mercy: -1, true: 1 }, 'Give a speech about patience': { gen: -2 }, '“It is for me.”': { true: -1 }, '“It is a comet.”': { true: 1 }, 'Defend yourself': { true: 1 }, 'Cut him loose': { mercy: 2 }, 'Sell him': { mercy: -2, gen: -1 },
  'Pay them out of your own purse': { gen: 3 }, 'Every tenth man': { mercy: -4 }, 'Keep him for your triumph': { mercy: -2 }, 'Give him back his sword': { mercy: 3 }, 'Hold the elders, and attack': { true: -3, mercy: -2 }, 'Give them the truce': { true: 2, mercy: 1 }, 'Take the box': { true: -3 }, 'Put him on trial': { true: 2 }, 'Decorate them both': { gen: 1 }, 'Flog them both for leaving the line': { mercy: -2 }, 'Give him your own arm-ring, in front of everyone': { gen: 1 }, 'Find for the village': { mercy: 1, true: 1 }, 'Find for the landowner': { true: -1, gen: -1 }, 'Leave Rome before the verdict': { true: -2 },
};
export function telling(state, label) { const d = /^Buy the jury/.test(label) ? { true: -3 } : TELLS[label]; if (d) leanTo(state, d); }

/** Everything here, once a season. */
export function turn(state) {
  const c = state.career; if (c.phase === 'over') return;
  plotting(state); wanting(state); noticing(state);
  if (c.named?.gen === 1 && state.turn % 2) for (const x of c.clients) x.bond = clamp(x.bond + 1, 0, 100);
}
