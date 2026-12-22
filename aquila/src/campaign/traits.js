// What a general is like: the habits he starts with, those his career gives him, and what they are worth. Numbers and
// small pure functions only; rules.js decides when a trait is earned and where it counts.

/** tone: whether it is good news. against: the trait it cannot live beside. text: what it does, in the words the player reads. */
export const TRAITS = {
  bold: { name: 'Bold', tone: 'good', against: 'careful', text: 'Worth a star more when he attacks in the open.' },
  careful: { name: 'Careful of his men', tone: 'good', against: 'bold', text: 'One in five of those who would have been lost under him come back to the ranks.' },
  stormer: { name: 'Breaker of walls', tone: 'good', text: 'Worth two stars more when he goes at a town.' },
  stubborn: { name: 'Immovable', tone: 'good', text: 'Worth two stars more when he is the one attacked.' },
  hardy: { name: 'Winter soldier', tone: 'good', text: 'His men die half as fast in siege lines and in winter camps.' },
  drill: { name: 'Drillmaster', tone: 'good', text: 'Green units beside him learn their trade without a battle.' },
  loved: { name: 'Loved by the ranks', tone: 'good', against: 'butcher', text: 'His men stay when the pay does not come, and a town is quieter with him in it.' },
  steward: { name: 'Honest steward', tone: 'good', against: 'grasping', text: 'A town he governs yields an eighth more in tax.' },
  grasping: { name: 'Grasping', tone: 'bad', against: 'steward', text: 'A town he governs yields a little more, and hates him for it.' },
  butcher: { name: 'Butcher', tone: 'bad', against: 'loved', text: 'Carries off two fifths more from a town he sacks. No town is easy with him in it.' },
  drinker: { name: 'Fond of his wine', tone: 'bad', text: 'Worth a star less when he is attacked. The townsfolk like him, on the whole.' },
  shaken: { name: 'Shaken', tone: 'bad', text: 'Worth a star less until he wins again.' },
};
export const MOST_TRAITS = 3;
export const has = (g, k) => !!g?.traits?.includes(k);
/** Some men are born with it. */
export const INBORN = ['bold', 'careful', 'steward', 'drill', 'drinker'];

/** Give a general a trait, if there is room in him for it. Returns whether he has changed. */
export function gain(g, k) {
  const l = (g.traits ??= []), T = TRAITS[k];
  if (l.includes(k) || (T.against && l.includes(T.against)) || l.length >= MOST_TRAITS) return false;
  l.push(k); return true;
}
export function lose(g, k) { const i = g.traits ? g.traits.indexOf(k) : -1; if (i >= 0) g.traits.splice(i, 1); return i >= 0; }

/** The stars a general is worth in a fight of this kind, on this side of it. */
export function starsIn(g, kind, attacking) {
  if (!g) return 0;
  const town = kind === 'assault' || kind === 'storm';
  let n = g.cmd;
  if (attacking && !town && has(g, 'bold')) n += 1;
  if (attacking && town && has(g, 'stormer')) n += 2;
  if (!attacking && has(g, 'stubborn')) n += 2;
  if (!attacking && has(g, 'drinker')) n -= 1;
  if (has(g, 'shaken')) n -= 1;
  return Math.max(0, n);
}
/** What he adds to the order of a town he governs, and to its taxes (times), beyond what his stars do. */
export const orderOf = (g) => (has(g, 'loved') ? 6 : 0) + (has(g, 'drinker') ? 4 : 0) - (has(g, 'grasping') ? 8 : 0) - (has(g, 'butcher') ? 8 : 0);
export const taxOf = (g) => 1 + (has(g, 'steward') ? 0.125 : 0) + (has(g, 'grasping') ? 0.08 : 0);
