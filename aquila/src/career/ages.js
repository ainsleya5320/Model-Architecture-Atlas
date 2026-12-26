// How many years have gone over each face: 0 as they were when the story began, then a step for about every nine years, to 3. Read by the stage (cast.js) and by the
// portraits on the pages (pictures.js), so that a man is as grey in the one as in the other.
import { BRIDES } from './people.js';
import { bornOf } from './career.js';

export const STEPS_OLD = 3;
const step = (years) => Math.max(0, Math.min(STEPS_OLD, Math.floor(years) || 0));
/** From an age: fresh until thirty-four, and past help at fifty-two. */
export const stepAt = (age) => step((age - 25) / 9);
/** The same face in other hands: { id, opts, dress }. A daughter has the face of one of the women her father did not marry, and her own hair. */
export const ALSO = {
  girl2: { id: 'girl', opts: { hair: '#1f1511', style: 'plain' } }, girl3: { id: 'girl', opts: { hair: '#8a5a2c', style: 'waves' } },
  maid_cornelia: { id: 'cornelia', opts: { hair: '#5a3218', style: 'tail', bare: true } }, maid_vibia: { id: 'vibia', opts: { hair: '#4a2a18', style: 'high', bare: true } }, maid_aelia: { id: 'aelia', opts: { hair: '#2a1a12', style: 'plain', bare: true } },
};
/** The face of a daughter of his, by her place among them and how old she is. */
export function daughterFace(c, k, age) {
  const girls = c.children.filter((x) => !x.boy), n = Math.max(0, girls.findIndex((x) => x === k || (x.name === k.name && x.born === k.born)));
  if (age < 14) return ['girl', 'girl2', 'girl3'][n % 3];
  const open = Object.keys(BRIDES).filter((id) => id !== (c.wife?.id || 'cornelia')); return 'maid_' + open[n % open.length];
}
/** Who was how old at the start of a life, for those whose looks do not simply go by the calendar. */
const HARD = { rufinus: 0.4, philon: 0.4, old1: 0, old2: 0, boy: 0, girl: 0, girl2: 0, girl3: 0 };
/** How old this face is to look today. */
export function oldOf(state, id) {
  const c = state?.career; if (!c) return 0; const face = /^hero(\d)/.exec(id);
  if (face) { if (+face[1] === c.me.face) return stepAt((state.turn - bornOf(c)) / 4); const m = (c.men || []).find((x) => x.face === +face[1]); return m ? stepAt(24 + (state.turn - m.since) / 4) : 0; }
  if (id.startsWith('maid_') || /^(man|woman)\d/.test(id)) return 0;
  if (BRIDES[id]) return step((state.turn - (c.wife?.id === id ? c.wife.since : state.turn)) / 4 / 9);
  return step((state.turn - (c.since || 0)) / 4 / 9 * (HARD[id] ?? 1));
}
/** Whoever is playing sets this: a face's name to its step. */
export const AGE = { of: () => 0 };
