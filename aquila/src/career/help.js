// Small things the scenes share.
import * as R from '../campaign/rules.js';
import * as C from './career.js';

export const rel = (c, id) => (c.people[id].dead ? 0 : c.people[id].rel), up = (c, id) => !c.people[id].dead;
export const later = (s, id, n, x) => { s.career.due.push({ id, turn: s.turn + n, x }); };
export const roll = (s, p) => R.rand(s) < p;
export const speech = (s, hard) => R.rand(s) + 0.09 * C.tongue(s.career) + (s.career.rooms.shrine ? 0.04 : 0) > hard;
export const units = (...list) => list.map(([type, men, name, xp = 0, fury = false]) => ({ type, men, name, xp, fury }));
