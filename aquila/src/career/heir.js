// What is left of a man: his name, his house, his debts, and whoever has to live in them next. Pure rules.
// A life that has ended can be taken up again by a son, born to him or adopted; the world goes on from where it was, with the Republic back in it.
import * as H from '../campaign/hero.js';
import { CAST, COMPANIONS, OFFICES, BRIDES } from './people.js';
import * as C from './career.js';
import { daughterFace } from './ages.js';
import { giveBack } from './reign.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Old enough to be left a house, and old enough to be sent out from it. */
export const LEAST = 9, READY = 18;
export const ageIn = (state, k) => Math.floor((state.turn - k.born) / 4);
// The faces go in pairs: 0 and 4, 1 and 5, and so on are father and son, and the son's son has his grandfather's face again. A second son takes
// after his mother's people, and an adopted one looks like nobody in the family.
const nextFace = (c, k) => { const own = c.children.filter((x) => x.boy && !x.adopted), nth = Math.max(0, own.findIndex((x) => x.name === k.name && x.born === k.born)); return (c.me.face + (k.adopted ? 7 : nth % 2 ? 6 : 4)) % 8; };
/** The face of one of his children, who grows up; and which of them still live at home. */
export const faceOf = (state, k) => (!k.boy ? daughterFace(state.career, k, ageIn(state, k)) : ageIn(state, k) >= 17 ? 'hero' + nextFace(state.career, k) : 'boy');
export const atHome = (state) => state.career.children.filter((k) => !k.dead && state.turn - k.born > 11 && (!k.wed || k.wed.who === 'nobody, yet')).slice(0, 2);

// ---------- those who come after the great men ----------
// Rome gives its sons their fathers’ names, which is a nuisance to historians and a mercy to us: when a great man is dead, somebody turns up with his name, his nose and his quarrels.
const FIRST = {}; for (const id in CAST) FIRST[id] = { ...CAST[id] };
const NEXT = {
  corvinus: { name: 'Marcus Domitius Corvinus', epithet: 'his father’s son', text: 'He gets up before dawn, as his father did. He has his father’s cloak, his father’s feet and his father’s speeches, and has added footnotes.' },
  crassipes: { name: 'Publius Vibius Crassipes', epithet: 'who inherited it', text: 'His father owned a fire brigade. He has sold the pumps, kept the men, and says it is much more efficient.' },
  felix: { name: 'Sextus Sertorius Felix', epithet: 'the admiral’s son', text: 'Grew up on ships after his father lost everything on land. Some people call him a pirate. He has had it embroidered on a sail.' },
  naso: { name: 'Gaius Rutilius Naso', epithet: 'the friend of the people’s nephew', text: 'His uncle could fill the Forum by noon. He can do it by breakfast, and has a better tailor.' },
  facundus: { name: 'Quintus Annius Facundus', epithet: 'the second-best voice in Rome', text: 'He knows all his father’s speeches by heart. So does everyone else, and they join in.' },
  rufinus: { name: 'Faustus Cornelius Rufinus', epithet: 'the lion’s cub', text: 'He was a child when the lists went up, and says that he remembers nothing. People are always asking him.' },
  claudia: { name: 'Claudia Tertia', epithet: 'who also knows everyone', text: 'All the women of the family are called Claudia. It is the same garden, too, and very much the same evenings.' },
  drusus: { name: 'Marcus Claudius Drusus', epithet: 'of that family', text: 'A cousin of the other one. He would rather that you did not ask about it. Everybody asks about it.' },
};
/** Gives the cast the names they go by in this life. The stage, the faces and the scenes need not know. */
export function nameThem(c) { for (const id in CAST) Object.assign(CAST[id], FIRST[id], c?.next?.[id] ? NEXT[id] : {}); }

// ---------- who it could be ----------
/** Everyone who could carry on, whoever he has named first. Each: { name, born, boy, adopted?, taught?, from }. */
export function heirs(state) {
  const c = state.career, all = [...c.children.filter((k) => k.boy && !k.dead), ...(c.adopted ? [{ ...c.adopted, boy: true, adopted: true }] : [])].filter((k) => ageIn(state, k) >= LEAST);
  return all.sort((a, b) => (b.name === c.heir) - (a.name === c.heir) || (!!a.adopted) - (!!b.adopted) || a.born - b.born);
}
/** What he is likely to be like, by how he was brought up. */
export const makings = (k) => ({ greek: 'Taught by a Greek: he speaks well', soldier: 'Taught by an old soldier: he rides, swears and fights well', you: 'Taught by his father: people listen to him' }[k.taught] || (k.adopted ? 'Thin, patient, and never seen to blink' : 'Nobody thought to have him taught anything')) + (k.blooded === 'brave' ? '. He has been in a battle, at the front of it' : k.blooded ? '. He has seen a battle' : '');

// ---------- taking it up ----------
const HOW = { ides: 'murdered', first: 'natural', laid: 'natural', statesman: 'natural', evening: 'natural', treaty: 'natural', pardoned: 'ruined', fallen: 'ruined' };
/** The next life. k: one of heirs(). The years until he is grown go by at once. Returns the state, ready to be played. */
export function succeed(state, k) {
  const old = state.career, how = HOW[old.end] || 'natural'; giveBack(state);
  const wait = Math.max(0, READY - ageIn(state, k)) * 4; state.turn += wait; state.turn += (4 - state.turn % 4) % 4;
  const born = Math.min(k.born, state.turn - READY * 4), father = { ...old.me, name: C.fullName(old), end: old.end, how, face: old.me.face, stock: old.me.stock, wife: old.wife?.id || null };
  const lives = [...(old.lives || []), { name: C.fullName(old), born: C.bornOf(old), died: state.turn - wait, end: old.end, rec: { ...old.rec }, rank: old.rank, held: [...old.held], dictator: ['ides', 'first', 'laid'].includes(old.end), names: { ...(old.named || {}) }, works: old.works || [], face: old.me.face, story: old.story.slice(-40) }];
  // who is still about, and who has been replaced by somebody of the same name
  const people = {}, next = { ...(old.next || {}) }, rel = how === 'murdered' ? { corvinus: -30, facundus: -15, claudia: -10, crassipes: 5, felix: 5, naso: 20, rufinus: 0 } : how === 'ruined' ? { corvinus: -5, facundus: 5, claudia: 5 } : {};
  for (const id in CAST) {
    const p = old.people[id], gone = id !== 'drusus' || how !== 'murdered' ? p.dead || state.turn - (old.since || 0) > 88 : false; if (gone) next[id] = true;
    const F = FIRST[id]; people[id] = gone ? { rel: clamp(Math.round(p.rel * 0.35 + (rel[id] || 0)), -60, 60), rank: Math.min(F.rank, 2), auct: Math.round(F.auct * 0.75), pop: Math.round(F.pop * 0.8), dead: false } : { ...p, rel: clamp(Math.round(p.rel * 0.5 + (rel[id] || 0)), -80, 70), dead: false };
  }
  if (how === 'murdered') people.drusus.rel = -90;
  const works = (old.works || []).length, fame = Math.min(26, 5 + old.rank * 2 + old.rec.triumphs * 3 + works * 2);
  const taught = k.taught, T = { greek: { voice: 1 }, soldier: { love: 14 }, you: { auct: 6, voice: 1 } }[taught] || {};
  const c = state.career = {
    v: 1, me: { first: k.name.split(' ')[0], family: old.me.family, last: old.me.last, stock: 'heir', face: nextFace(old, k), born }, since: state.turn,
    auct: (how === 'ruined' ? 4 : fame) + (T.auct || 0), pop: how === 'murdered' ? 30 : how === 'ruined' ? 8 : 10 + works * 2, love: clamp((how === 'murdered' ? 34 : 14) + (T.love || 0) + (k.blooded === 'brave' ? 12 : k.blooded ? 5 : 0), 0, 70),
    purse: Math.round(how === 'ruined' ? 180 : Math.max(250, old.purse * 0.6)), debts: how === 'ruined' ? [] : old.debts.map((d) => ({ ...d })), voice: clamp(2 + (T.voice || 0), 1, 6),
    rank: 1, held: [], place: 'rome', post: null, race: null, elect: null, days: 3, people, next, clients: how === 'ruined' ? old.clients.slice(0, 1) : old.clients, favours: [], retinue: [], wife: null, children: [], mother: true, adopted: null,
    rooms: how === 'ruined' ? {} : old.rooms, trophies: how === 'ruined' ? old.trophies.slice(-2) : old.trophies, crimes: [], suit: null, flags: {}, due: [], queue: [], seen: {}, last: {}, phase: 'rise', split: false, end: null, story: [],
    rec: { won: 0, lost: 0, killed: 0, towns: 0, triumphs: 0, elections: 0, defeats: 0 }, father, lives, floor: { last: state.turn, won: 0, lost: 0, done: {} },
  };
  for (const f of ['calendar', 'grain', 'nobribes', 'allies', 'colonies', 'veterans', 'italians', 'accounts', 'gazette']) if (old.flags[f]) c.flags[f] = old.flags[f]; delete c.flags.veterans;
  for (const id of ['grain', 'bribes', 'allies', 'dinners']) if (old.floor?.done?.[id] !== undefined) c.floor.done[id] = old.floor.done[id]; // (what the father settled is settled)
  for (const x of c.clients) x.bond = clamp(x.bond - 15, 20, 100);
  // two or three of the old household stay, if they were ever really his
  const dead = new Set((old.dead || []).map((d) => Object.keys(COMPANIONS).find((id) => COMPANIONS[id].name === d.name))); for (const id of dead) if (id) c.flags['gone_' + id] = true;
  for (const m of old.retinue.filter((x) => x.loyal >= 60).sort((a, b) => (b.id === 'hermes') - (a.id === 'hermes') || !!b.sworn - !!a.sworn || b.loyal - a.loyal).slice(0, how === 'ruined' ? 1 : 3)) { C.join(c, m.id); const x = C.mate(c, m.id); if (x) { x.loyal = clamp(m.loyal - 10, m.sworn ? 70 : 45, 100); x.skill = m.skill; for (const k of ['tale', 'close', 'asked', 'answer', 'sworn']) if (m[k] !== undefined) x[k] = m[k]; } }
  if (father.wife && BRIDES[father.wife]) c.flags.mum = father.wife;
  const gear = how === 'ruined' ? {} : state.hero.gear; state.hero = H.newHero(); for (const s of H.SLOTS) state.hero.gear[s] = Math.min(2, gear[s] || 0); // (his father’s arms, those that fit)
  if (taught === 'soldier') { state.hero.skills.sword = 1; state.hero.points = 1; }
  if (how === 'murdered') { c.flags.killers = 3; }
  c.fasti = old.fasti; c.secrets = old.secrets; c.enemyPast = old.enemyPast; if (old.enemy && !people[old.enemy.id].dead) { c.enemy = { ...old.enemy, heat: Math.round(old.enemy.heat * 0.6), last: state.turn, inherited: true }; } // (one inherits those too)
  C.record(state, `${C.fullName(c)}, ${k.adopted ? 'adopted son' : 'son'} of ${father.name}, takes up his father’s name at ${C.ageOf(state)}.`);
  c.queue = [{ id: how === 'murdered' ? 'thewill' : how === 'ruined' ? 'emptyhouse' : 'procession' }, { id: 'north' }]; nameThem(c); return state;
}
/** How the line has gone, for the last page and the page of his life. */
export const lineOf = (state) => (state.career.lives || []).map((l) => ({ ...l, top: l.dictator ? 'Dictator' : l.held.length ? OFFICES.find((o) => o.key === l.held.at(-1))?.name || 'Tribune' : 'Military tribune' }));
