// The years are named after their consuls, as Romans named them. c.fasti = { [year number]: { a, b, joke } }.
import { CAST } from './people.js';
import * as M from './men.js';

const FIRST = ['Gaius', 'Lucius', 'Marcus', 'Quintus', 'Titus', 'Aulus', 'Gnaeus', 'Sextus'], LAST = ['Albinus', 'Longus', 'Varro', 'Pansa', 'Flaccus', 'Macer', 'Strabo', 'Tubero', 'Glabrio', 'Merula', 'Philo', 'Barba', 'Dolabella', 'Galba', 'Nepos', 'Scaeva'];
/** Two respectable men whom nobody will remember. The same year always has the same ones. */
const nobody = (seed, year, k) => { let h = (seed * 31 + year * 977 + k * 4099 + 17) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}`; };
const short = (c) => `${c.me.first} ${c.me.last}`;
export const yearNo = (turn) => Math.floor(turn / 4);
/** Who is consul this year; settled the first time that anyone asks. */
export function consuls(state) {
  const c = state.career, y = yearNo(state.turn), all = (c.fasti ??= {}); if (all[y]) return all[y];
  const seats = [], mine = c.post?.rome && c.post.kind === 'consul', own = M.holding(c, 'consul'), seed = c.me.family.length + c.me.last.length * 7 + (c.lives?.length || 0);
  if (c.phase === 'dictator' || mine) seats.push(short(c)); if (mine && c.enemy && c.enemy.heat >= 40 && !c.people[c.enemy.id].dead && c.people[c.enemy.id].rank >= 3) { c.enemy.colleague = y; c.people[c.enemy.id].rank = 5; seats.push(CAST[c.enemy.id].call); }
  if (own) seats.push(own.name.split(' ').filter((_, i, l) => !i || i === l.length - 1).join(' ')); for (const id of c.newConsuls || []) if (!c.people[id].dead) seats.push(CAST[id].call); c.newConsuls = [];
  for (let k = 0; seats.length < 2; k++) { const n = nobody(seed, y, k); if (!seats.includes(n)) seats.push(n); }
  return (all[y] = { a: seats[0], b: seats[1] });
}
export const inYear = (f) => (f ? f.joke || `In the consulship of ${f.a} and ${f.b}` : '');
/** Only years that somebody wrote down. */
export const yearOfTurn = (c, turn) => c.fasti?.[yearNo(turn)] || null;
