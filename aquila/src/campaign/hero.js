// The man the player is on the field: what he has learned, what he carries, and what both are worth. Pure rules, no page and
// no picture. He is his own man whichever army he leads: the generals he rides as may die, but he does not lose what he knows.

/**
 * What he can learn. Each has three ranks, and a new level brings the choice of one. `per` is what every rank adds to his
 * worth (see worth()).
 */
export const SKILLS = {
  sword: { name: 'Swordsmanship', per: { dmg: 0.07, wind: -0.1, draw: 0.2 }, text: ['Your cuts bite deeper, tire you less and gather their weight sooner.'] },
  shield: { name: 'Shield work', per: { guard: -0.14, parry: 0.07, bash: -0.15 }, text: ['Blows on the shield cost you less, a barge is cheaper, and there is longer to turn a cut aside.'] },
  riding: { name: 'Riding', per: { gallop: 0.035, turn: 0.12, charge: 0.12, lance: 0.05 }, text: ['Your horse runs faster and turns tighter, and its speed tells more behind sword and spear.'] },
  javelin: { name: 'The javelin', per: { pila: 1, aim: 0.3, cast: 0.1 }, text: ['One more to throw, a steadier eye and a harder cast.'] },
  body: { name: 'Endurance', per: { hp: 14, breath: 0.12 }, text: ['You can take more before you fall, and get your wind back faster.'] },
  voice: { name: 'Command', per: { rally: -5, voice: 9, calm: 0.08 }, text: ['Your rallying cry carries further, steadies men better, and can be given again sooner.'] },
};
export const RANKS = 3;

/**
 * What he can learn of the bow: a tree, one thing at a time, each open only once he has what it hangs from. A thing learned costs a
 * choice, like any other. row: how far along its branch it is.
 */
export const BRANCHES = { marksman: 'The marksman', hunter: 'The hunter', breaker: 'The besieger', rider: 'The rider' };
export const TREE = {
  hand: { name: 'A steady hand', row: 0, gives: { sight: 0.25, nock: 0.12 }, text: 'You stop snatching at the string. Everything else about the bow begins here.' },
  breath: { name: 'Held breath', branch: 'marksman', row: 1, needs: 'hand', gives: { hold: 1.8, sight: 0.25 }, text: 'You can wait at full draw for the man to do something foolish. He usually does.' },
  skull: { name: 'Under the helmet', branch: 'marksman', row: 2, needs: 'breath', gives: { bowHead: 0.6 }, text: 'You know where a helmet stops.' },
  far: { name: 'The long shot', branch: 'marksman', row: 3, needs: 'skull', gives: { bowFly: 0.16, zoom: 1 }, text: 'A flatter flight, and an eye for a man two hundred paces off.' },
  quick: { name: 'Quick fingers', branch: 'hunter', row: 1, needs: 'hand', gives: { nock: 0.3 }, text: 'The next arrow is on the string before the last has landed.' },
  stalk: { name: 'On the move', branch: 'hunter', row: 2, needs: 'quick', gives: { bowWalk: 0.45, sway: -0.6 }, text: 'You walk with the bow drawn, and it hardly minds.' },
  glean: { name: 'Waste not', branch: 'hunter', row: 3, needs: 'stalk', gives: { arrows: 12, glean: 1 }, text: 'A second sheaf, and you pull arrows out of the ground as you walk over them.' },
  heavy: { name: 'A heavier draw', branch: 'breaker', row: 1, needs: 'hand', gives: { bowDmg: 0.15 }, text: 'Shoulders like a ferryman, from pulling a bow nobody else will borrow.' },
  pitch: { name: 'Fire arrows', branch: 'breaker', row: 2, needs: 'heavy', gives: { pitch: 8 }, text: 'Tow and pitch. They scorch engines and gates, and nobody likes standing beside one.' },
  bodkin: { name: 'Narrow heads', branch: 'breaker', row: 3, needs: 'pitch', gives: { pierce: 0.4 }, text: 'Long thin points that go through mail, and often enough through the shield in front of it.' },
  seat: { name: 'Shoot between strides', branch: 'rider', row: 1, needs: 'hand', gives: { saddle: -0.45 }, text: 'You let go when all four hooves are off the ground.' },
  run: { name: 'From the gallop', branch: 'rider', row: 2, needs: 'seat', gives: { bowRun: 0.35 }, text: 'The horse\'s speed goes with the arrow.' },
  parthian: { name: 'The Parthian shot', branch: 'rider', row: 3, needs: 'run', gives: { parth: 0.35 }, text: 'Backwards, over the tail, at whoever is chasing you. They find it very unfair.' },
};

/**
 * What he can carry, plainest first. need: the level before a smith will sell it to him. cost: in silver. The first of each
 * is what he starts with, and adds nothing. look: how it is made (see kit.js and figure.js).
 */
export const GEAR = {
  sword: { name: 'Sword', tiers: [
    { name: 'Cavalry spatha', text: 'A long, plain blade, made to reach a man from the saddle.' },
    { name: 'Noric spatha', need: 2, cost: 150, gives: { dmg: 0.07 }, text: 'Good steel from beyond the Alps. It keeps its edge.' },
    { name: 'Officer\'s spatha', need: 5, cost: 400, gives: { dmg: 0.14, wind: -0.06 }, text: 'Silvered at the hilt and better balanced than anything a trooper owns.' },
    { name: 'Eagle-hilted spatha', need: 9, cost: 900, gives: { dmg: 0.22, wind: -0.12 }, text: 'A gilded hilt and the best blade in Italy. People will want to be hit by it.' },
  ] },
  shield: { name: 'Shield', tiers: [
    { name: 'Cavalry shield', text: 'A flat oval of planks and hide, light enough to manage with reins.' },
    { name: 'Bronze-bound shield', need: 2, cost: 100, gives: { guard: -0.08 }, text: 'Bound at the rim, so that swords skid off it.' },
    { name: 'Thunderbolt shield', need: 5, cost: 250, gives: { guard: -0.16, bash: -0.08 }, text: 'Laminated boards and a heavy boss, with Jupiter\'s bolts across the face.' },
    { name: 'Gilded shield', need: 9, cost: 600, gives: { guard: -0.24, bash: -0.15 }, text: 'Faced with gilt bronze. The enemy will see you coming, which may be the point.' },
  ] },
  armour: { name: 'Armour', tiers: [
    { name: 'Mail shirt', text: 'Ordinary mail over a padded coat.' },
    { name: 'Banded armour', need: 2, cost: 200, gives: { armour: 0.04, hp: 4 }, text: 'Steel bands that turn a cut better than rings do.' },
    { name: 'Bronze cuirass', need: 5, cost: 500, gives: { armour: 0.08, hp: 8 }, text: 'Cast to the shape of a man in better condition than most.' },
    { name: 'Gilded cuirass', need: 9, cost: 1100, gives: { armour: 0.12, hp: 14 }, text: 'Thick bronze, washed with gold, and fitted to you alone.' },
  ] },
  helmet: { name: 'Helmet', tiers: [
    { name: 'Crested helmet', text: 'Steel, with a red crest so that your men can find you.' },
    { name: 'Bronze helmet', need: 2, cost: 100, gives: { armour: 0.015, hp: 4 }, text: 'Heavier in the bowl, with the crest running fore and aft.' },
    { name: 'White-plumed helmet', need: 5, cost: 250, gives: { armour: 0.03, hp: 8, voice: 4 }, text: 'Your men can see it from the far end of the line.' },
    { name: 'Gilded helmet', need: 9, cost: 600, gives: { armour: 0.045, hp: 14, voice: 8 }, text: 'Gold and purple. Subtlety was never going to win this war.' },
  ] },
  horse: { name: 'Horse', tiers: [
    { name: 'Grey remount', text: 'Sound, sensible, and property of the army.' },
    { name: 'Gaulish charger', need: 2, cost: 200, gives: { horseHp: 25 }, text: 'Bigger in the bone, and used to shouting.' },
    { name: 'Thessalian bay', need: 5, cost: 500, gives: { horseHp: 45, gallop: 0.03, turn: 0.06 }, text: 'From the plains where they have bred horses since before they could write.' },
    { name: 'Black Iberian', need: 9, cost: 1000, gives: { horseHp: 70, gallop: 0.05, turn: 0.12 }, text: 'Kings have asked to buy it. It bit one of them.' },
  ] },
  spear: { name: 'Spear', tiers: [
    { name: 'Cavalry spear', text: 'Ash, iron, and nearly twice your height. For use from the saddle.' },
    { name: 'Cornel spear', need: 2, cost: 120, gives: { lance: 0.08, shaft: -0.25 }, text: 'Cornel wood, which bends when ash would break.' },
    { name: 'Winged spear', need: 5, cost: 300, gives: { lance: 0.16, shaft: -0.35, shafts: 1 }, text: 'Bronze lugs below the head, so that you get it back out again.' },
    { name: 'Gilded lance', need: 9, cost: 750, gives: { lance: 0.25, shaft: -0.5, shafts: 1 }, text: 'Gilt at the socket, with a pennon. It does look better before the battle than after.' },
  ] },
  bow: { name: 'Bow', tiers: [
    { name: 'Hunting bow', text: 'Yew, plain, and meant for deer. Deer do not wear mail.' },
    { name: 'Cretan bow', need: 2, cost: 120, gives: { bowDmg: 0.08, arrows: 4 }, text: 'Horn and sinew, from the island that hires out its archers to everybody.' },
    { name: 'Scythian bow', need: 5, cost: 320, gives: { bowDmg: 0.16, bowFly: 0.08, arrows: 6 }, text: 'Short, curved like a lip, and far stronger than it looks.' },
    { name: 'Gilded Parthian bow', need: 9, cost: 800, gives: { bowDmg: 0.26, bowFly: 0.12, nock: 0.1, arrows: 8 }, text: 'Made for a satrap, who was persuaded to part with it.' },
  ] },
};
export const SLOTS = Object.keys(GEAR);

export const MOST = 20; // his highest level
/** What he has to earn to get from this level to the next. */
export const toNext = (level) => 60 + 40 * level;
const STANDING = [[1, 'Untried'], [3, 'Known to the ranks'], [6, 'A name in the legions'], [9, 'Feared by the enemy'], [12, 'Spoken of in the Forum'], [15, 'A legend, and aware of it']];
export const standing = (h) => STANDING.filter(([l]) => h.level >= l).pop()[1];

const zero = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, 0]));
export const newHero = () => ({ level: 1, xp: 0, points: 0, skills: zero(SKILLS), bow: zero(TREE), gear: zero(GEAR), battles: 0, kills: 0 });
/** The hero of a saved campaign. One from before he existed starts afresh; anything missing or out of range is put right. */
export function mend(h) {
  const n = newHero(), whole = (v, lo, hi, or) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : or);
  if (!h || typeof h !== 'object') return n;
  for (const k in SKILLS) n.skills[k] = whole(h.skills?.[k], 0, RANKS, 0);
  for (const k in TREE) n.bow[k] = h.bow?.[k] && (!TREE[k].needs || n.bow[TREE[k].needs]) ? 1 : 0;
  if (!h.bow) n.points = Math.min(MOST, n.points + Math.floor(n.level / 3)); // (somebody who rose before there was a bow has something to spend on it)
  for (const k in GEAR) n.gear[k] = whole(h.gear?.[k], 0, GEAR[k].tiers.length - 1, 0);
  n.level = whole(h.level, 1, MOST, 1); n.xp = whole(h.xp, 0, 1e6, 0); n.points = whole(h.points, 0, MOST, 0); n.battles = whole(h.battles, 0, 1e6, 0); n.kills = whole(h.kills, 0, 1e6, 0);
  if (typeof h.said === 'string') n.said = h.said; // what he told his men last time (see battle/speech.js)
  return n;
}

// ---------- learning ----------
const EARNS = { kill: 8, most: 160, won: 45, lost: 15, chief: 30, own: 30, pole: 25, poles: 8 };
/**
 * What a battle he led himself teaches him. b: { won, kills, fell (he was struck down), chiefFell, ownChief (by his own hand), poles (standards taken and lost: see standards.js),
 * edge (how strong the enemy was against his own side: 1 is even), withdrawn }. Returns { lines: [[what, how much]], total }.
 */
export function lessonsOf(b) {
  const lines = [], hard = Math.max(0.25, Math.min(1.6, b.edge ?? 1));
  if (b.kills) lines.push([`${b.kills} killed by your own hand`, Math.min(EARNS.most, b.kills * EARNS.kill)]);
  if (b.won) lines.push([hard < 0.6 ? 'A victory nobody doubted' : hard > 1.15 ? 'A victory against the odds' : 'The victory', Math.round(EARNS.won * hard)]);
  else if (!b.withdrawn) lines.push(['What defeat has to teach', Math.round(EARNS.lost * Math.min(1, hard))]);
  if (b.chiefFell) lines.push([b.ownChief ? 'Their commander, dead at your feet' : 'Their commander dead', EARNS.chief + (b.ownChief ? EARNS.own : 0)]);
  const own = b.poles?.mine.filter((x) => x.hand).length || 0, men = (b.poles?.mine.length || 0) - own; // standards
  if (own) lines.push([own > 1 ? `${own} standards, taken with your own hand` : 'A standard, taken with your own hand', own * EARNS.pole]);
  if (men) lines.push([men > 1 ? `${men} standards taken by your men` : 'A standard taken by your men', Math.min(3, men) * EARNS.poles]);
  if (b.duel === 'won') lines.push(['Single combat, with both armies watching', b.fair ? 30 : 12]);
  let total = lines.reduce((s, l) => s + l[1], 0);
  if (b.fell && total) { const cost = -Math.floor(total / 2); lines.push(['You were carried from the field', cost]); total += cost; }
  return { lines, total };
}
/** Adds experience. Returns how many levels he gains by it. */
export function earn(h, xp) {
  let up = 0;
  h.xp += Math.max(0, Math.round(xp));
  while (h.level < MOST && h.xp >= toNext(h.level)) { h.xp -= toNext(h.level); h.level++; h.points++; up++; }
  if (h.level >= MOST) h.xp = 0;
  return up;
}
export const canLearn = (h, k) => h.points > 0 && h.skills[k] < RANKS;
export function learn(h, k) { if (!SKILLS[k] || !canLearn(h, k)) return false; h.points--; h.skills[k]++; return true; }

/** Whether a thing in the bow's tree may be had: 'has', 'yes', 'shut' (something comes first) or 'points'. */
export const mayStudy = (h, k) => (h.bow[k] ? 'has' : TREE[k].needs && !h.bow[TREE[k].needs] ? 'shut' : h.points > 0 ? 'yes' : 'points');
export function study(h, k) { if (!TREE[k] || mayStudy(h, k) !== 'yes') return false; h.points--; h.bow[k] = 1; return true; }

// ---------- arms ----------
export const wears = (h, slot) => GEAR[slot].tiers[h.gear[slot]];
export const next = (h, slot) => GEAR[slot].tiers[h.gear[slot] + 1] || null;
/** Whether he may have the next better one: 'yes', 'best' (he has it), 'level' or 'silver' (what is wanting). */
export function mayBuy(h, slot, silver) { const n = next(h, slot); return !n ? 'best' : h.level < n.need ? 'level' : silver < n.cost ? 'silver' : 'yes'; }
/** Buys the next better one. Returns what it cost, or 0 if he may not have it. */
export function buy(h, slot, silver) { if (mayBuy(h, slot, silver) !== 'yes') return 0; const n = next(h, slot); h.gear[slot]++; return n.cost; }
/**
 * What he takes from an enemy commander beaten and killed: the next better piece of something, chosen by r (0 to 1), of the
 * things he is worst off for. A dead man does not ask what level he is, but neither does he own the best there is.
 * Returns the slot, or null.
 */
export function spoil(h, r) {
  const open = SLOTS.filter((s) => h.gear[s] < 2), low = Math.min(...open.map((s) => h.gear[s])), list = open.filter((s) => h.gear[s] === low);
  if (!list.length) return null;
  const s = list[Math.floor(r * list.length) % list.length];
  h.gear[s]++; return s;
}

// ---------- worth ----------
/** An ordinary man's: nothing better and nothing worse. The battle rules read these off the player (see sim.js, equip). */
export const PLAIN = { hp: 0, armour: 0, dmg: 1, wind: 1, draw: 1, guard: 1, parry: 0, bash: 1, horseHp: 0, gallop: 1, turn: 1, charge: 1, pila: 0, aim: 1, cast: 1, breath: 1, rally: 0, voice: 0, calm: 0, lance: 1, shaft: 1, shafts: 0, bowDmg: 1, bowFly: 1, bowHead: 0, bowWalk: 1, bowRun: 0, nock: 1, sight: 1, hold: 0, sway: 1, saddle: 1, arrows: 0, glean: 0, pierce: 0, pitch: 0, parth: 0, zoom: 0 };
/** Everything he has learned and carries, added up. */
export function worth(h) {
  const w = { ...PLAIN };
  const add = (gives, n = 1) => { for (const k in gives) w[k] += gives[k] * n; };
  for (const k in SKILLS) add(SKILLS[k].per, h.skills[k]);
  for (const k in TREE) if (h.bow?.[k]) add(TREE[k].gives);
  for (const s of SLOTS) add(wears(h, s).gives || {});
  return w;
}

const pc = (v) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`, n = (v) => `${v > 0 ? '+' : '−'}${Math.abs(v)}`;
const SAY = {
  bowDmg: (v) => `${pc(v)} harm with the bow`, bowFly: (v) => `arrows fly ${Math.round(v * 100)}% faster`, bowHead: (v) => `${pc(v)} harm to the head`, bowWalk: (v) => `walk ${Math.round(v * 100)}% faster with it drawn`, bowRun: (v) => `up to ${pc(v)} harm at the gallop`, nock: (v) => `draws ${Math.round(v * 100)}% faster`, sight: (v) => `aim ${Math.round(v * 100)}% steadier`, hold: (v) => `${n(v)} s before your arm tires`,
  sway: (v) => `walking spoils your aim ${Math.round(-v * 100)}% less`, saddle: (v) => `riding spoils your aim ${Math.round(-v * 100)}% less`, arrows: (v) => `${n(v)} arrows`, glean: () => 'gathers spent arrows', pierce: (v) => `ignores ${Math.round(v * 100)}% of armour and shield`, pitch: (v) => `${v} fire arrows a battle`, parth: (v) => `${pc(v)} harm behind you, and truer`, zoom: () => 'sees further',
  dmg: (v) => `${pc(v)} harm`, lance: (v) => `${pc(v)} harm with the spear`, shaft: (v) => `breaks ${Math.round(-v * 100)}% less`, shafts: (v) => `${n(v)} to spare`, wind: (v) => `cuts tire you ${Math.round(-v * 100)}% less`, draw: (v) => `weight gathers ${Math.round(v * 100)}% faster`, guard: (v) => `blocking costs ${Math.round(-v * 100)}% less`, parry: (v) => `${v.toFixed(2)} s longer to turn a cut`,
  bash: (v) => `barging costs ${Math.round(-v * 100)}% less`, gallop: (v) => `${pc(v)} speed`, turn: (v) => `${pc(v)} turning`, charge: (v) => `${pc(v)} from the horse's speed`, pila: (v) => `${n(v)} javelin`, aim: (v) => `aim steadies ${Math.round(v * 100)}% faster`,
  cast: (v) => `${pc(v)} javelin harm`, hp: (v) => `${n(v)} health`, breath: (v) => `breath returns ${Math.round(v * 100)}% faster`, rally: (v) => `${-v} s sooner`, voice: (v) => `carries ${v} m further`, calm: (v) => `steadies men ${Math.round(v * 100)}% more`, armour: (v) => `turns ${+(v * 100).toFixed(1)}% more of a blow`, horseHp: (v) => `${n(v)} horse's health`,
};
/** What a set of gifts does, in words. */
export const says = (gives) => Object.entries(gives || {}).map(([k, v]) => SAY[k](v)).join(' · ');

// ---------- looks ----------
const GILT = [1.3, 1.14, 0.62], SILVER = [0.95, 0.95, 0.92];
const LOOKS = {
  sword: [{}, { hilt: 'bronze' }, { hilt: 'steel', color: SILVER, grip: 'wood' }, { hilt: 'bronze', color: GILT, grip: 'ivory', eagle: true }],
  shield: [
    { paint: 0x7d2a22 }, { paint: 0x7d2a22, rim: 'bronze', boss: 'bronze' }, { paint: 0x5e1a16, rim: 'bronze', boss: 'bronze', bolts: [0.98, 0.84, 0.5] }, { paint: 0x6a4a86, face: 'bronze', faceColor: GILT, rim: 'bronze', boss: 'bronze', color: GILT, bolts: [0.5, 0.14, 0.12] },
  ],
  armour: [{ armour: 'mail' }, { armour: 'segmentata' }, { armour: 'cuirass' }, { armour: 'cuirass', gilt: GILT }],
  helmet: [
    { style: 'imperial', crest: 'transverse' }, { style: 'imperial', tile: 'bronze', crest: 'fore-aft' }, { style: 'imperial', tile: 'bronze', crest: 'fore-aft', crestColor: [0.92, 0.9, 0.84] }, { style: 'imperial', tile: 'bronze', color: GILT, crest: 'fore-aft', crestColor: [0.4, 0.13, 0.42] },
  ],
  spear: [{}, { wood: [0.82, 0.62, 0.48] }, { wood: [0.62, 0.42, 0.34], lugs: true }, { wood: [0.5, 0.36, 0.3], lugs: true, color: GILT, pennon: [0.55, 0.08, 0.07] }],
  bow: [{ wood: [0.9, 0.8, 0.62] }, { wood: [0.95, 0.6, 0.36], bend: 0.5 }, { wood: [0.62, 0.42, 0.3], bend: 1, bind: [0.7, 0.12, 0.09] }, { wood: [0.66, 0.24, 0.15], bend: 1, bind: GILT }],
  // coat, mane, saddle cloth, white socks and blaze (see the coats in stage.js)
  horse: [{ coat: 0xb4aea4, mane: 0x5a5652, cloth: 0x8f2a20 }, { coat: 0x7c4522, mane: 0x5e3318, cloth: 0x8f2a20 }, { coat: 0x5a2a15, mane: 0x110e0c, cloth: 0xc9bfa6 }, { coat: 0x1d1917, mane: 0x0b0a09, cloth: 0x5b2a60 }],
};
/** How the figure is to be made for what he has on: { def, accent, cloth, horse } (see types.js and stage.js). */
export function outfit(h) {
  const g = h.gear, S = LOOKS.shield[g.shield];
  return { key: SLOTS.map((s) => g[s]).join(''), def: { ...LOOKS.armour[g.armour], helmet: LOOKS.helmet[g.helmet], shieldStyle: S, swordStyle: LOOKS.sword[g.sword], lance: LOOKS.spear[g.spear], ownBow: LOOKS.bow[g.bow || 0] }, accent: S.paint, cloth: 0x8f2a20, horse: LOOKS.horse[g.horse] };
}
export const lookOf = (slot, tier) => LOOKS[slot][tier];
