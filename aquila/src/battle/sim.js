// Battle simulation: every soldier is an agent. No rendering in here, so it can run headless.
//
// Rules carried over from the first prototype: stamina-backed guard, timed parry that opens a
// riposte, guard breaks, morale and routing, rally, and the hold / follow / advance / charge /
// shield-wall orders. New here: units that keep formation, facing-dependent defence (front, flank,
// rear), directional attacks and blocks, javelins, archers, and cavalry that charges home, fights,
// pulls out and comes again.

import { Lance, LANCE, TILT, tilt } from './lance.js';
import { harry, place } from './harry.js';
import { Bow, ARCHER } from './bow.js';
import { Ground, GROUND } from './ground.js';
import { Challenge } from './challenge.js';
import { Breather } from './breather.js';
import { Pursuit } from './pursuit.js';
import { Speech } from './speech.js';
import { WEATHER } from '../world/weather.js';
import { General } from './general.js';
import { PLAIN } from '../campaign/hero.js';
import { rampartHeight, gapAt, ladderHeight, climbTime, merlonAt, stopsAt, engineAt, RAM_BEAT, ditchAt, DITCH } from './rampart.js';
import { houseMap, outOf } from './houses.js';
import { Ways } from './ways.js';
import { Beasts, BEAST } from './beasts.js';
import { Whirl } from './whirl.js';
import { Fronts, FRONT } from './fronts.js';
import { Walls, GATE } from './walls.js';
import { SORTIE } from './sortie.js';
import { Throwers } from './throwers.js';
import { Standards, STANDARD } from './standards.js';
import { Streets, BAR } from './streets.js';

export const TEAM = { ROME: 0, GAUL: 1 };
export const ORDERS = ['hold', 'follow', 'advance', 'charge', 'wall'];
export const KINDS = ['thrust', 'slash', 'overhead', 'backhand'];
// The direction a defender must cover to meet each kind of attack cleanly.
export const BLOCK_FOR = { thrust: 'down', slash: 'left', backhand: 'right', overhead: 'up' };

/** Clip timings (seconds). Overridden with the real clip data when a renderer is attached. */
export const TIMING = {
  thrust: { duration: 1.0, chamber: 0.15, hit: 0.24 },
  slash: { duration: 1.53, chamber: 0.3, hit: 0.42 },
  overhead: { duration: 1.07, chamber: 0.2, hit: 0.27 },
  backhand: { duration: 1.13, chamber: 0.2, hit: 0.27 },
  throw: { duration: 1.3, chamber: 0.3, hit: 0.55 }, shoot: { duration: 2.2, hit: 1.25 },
  bash: { duration: 1.1, hit: 0.13 }, block: { duration: 0.83 }, hit: { duration: 0.33 }, hitHead: { duration: 0.43 }, stagger: { duration: 1.07 },
  death: { duration: 2.4 }, deathBack: { duration: 0.83 },
  walk: { speed: 1.25 }, jog: { speed: 2.9 }, sprint: { speed: 4.6 }, creep: { speed: 0.8 },
  hWalk: { speed: 1.7 }, hTrot: { speed: 3.7 }, hCanter: { speed: 5.6 }, hGallop: { speed: 8.2 }, hDeath: { duration: 1.0 }, hHit: { duration: 0.8 },
  eIdle: { duration: 7.2 }, eWalk: { duration: 1.36, speed: 1.4 }, eRun: { duration: 0.7, speed: 5 }, eGore: { duration: 1.5 }, eTrumpet: { duration: 2.6 }, eRear: { duration: 2.3 }, eHit: { duration: 0.8 }, eDeath: { duration: 2.9 },
};

export const STATS = {
  legionary: { hp: 100, armour: 0.45, guard: 0.62, damage: 34, reach: 1.5, morale: 72, speed: 4.1, mix: [0.62, 0.26, 0.12] },
  centurion: { hp: 135, armour: 0.5, guard: 0.7, damage: 38, reach: 1.62, morale: 88, speed: 4.2, mix: [0.55, 0.3, 0.15] },
  auxiliary: { hp: 90, armour: 0.3, guard: 0.54, damage: 33, reach: 1.9, morale: 62, speed: 4.3, mix: [0.8, 0, 0.2], spear: true },
  tribesman: { hp: 85, armour: 0.08, guard: 0.4, damage: 36, reach: 1.72, morale: 60, speed: 4.6, mix: [0.18, 0.52, 0.3] },
  levy: { hp: 82, armour: 0.1, guard: 0.5, damage: 32, reach: 1.9, morale: 56, speed: 4.4, mix: [0.8, 0, 0.2], spear: true },
  heavy: { hp: 105, armour: 0.4, guard: 0.62, damage: 35, reach: 1.9, morale: 72, speed: 4.1, mix: [0.8, 0, 0.2], spear: true },
  noble: { hp: 112, armour: 0.33, guard: 0.55, damage: 42, reach: 1.72, morale: 76, speed: 4.4, mix: [0.2, 0.5, 0.3] },
  // hired men (see COMPANIES in campaign/data.js). skirmish: throws and falls back, and will not wait to be caught. cleave: a hooked blade that
  // comes over the rim of a shield and through mail
  skirmisher: { hp: 82, armour: 0.06, guard: 0.44, damage: 29, reach: 1.5, morale: 58, speed: 5.3, mix: [0.6, 0.25, 0.15], skirmish: true },
  falxman: { hp: 100, armour: 0.14, guard: 0.34, damage: 41, reach: 1.8, morale: 74, speed: 4.5, mix: [0, 0.45, 0.55], cleave: true },
  // horse and rider are one target; speed is the gallop
  cavalry: { hp: 150, armour: 0.35, guard: 0.5, damage: 40, reach: 1.95, morale: 76, speed: 9.4, mix: [0.15, 0.6, 0.25], mounted: true, lancer: true },
  lighthorse: { hp: 125, armour: 0.1, guard: 0.42, damage: 35, reach: 1.95, morale: 64, speed: 10.2, mix: [0.2, 0.6, 0.2], mounted: true, harry: true },
  // rides round and shoots (see harry.js); no shield, and a knife when it comes to it
  horsearcher: { hp: 112, armour: 0.06, guard: 0.2, damage: 24, reach: 1.7, morale: 62, speed: 10.4, mix: [0.3, 0.5, 0.2], mounted: true, harry: true, shoots: true },
  cataphract: { hp: 188, armour: 0.55, guard: 0.54, damage: 43, reach: 1.95, morale: 84, speed: 8.3, mix: [0.15, 0.55, 0.3], mounted: true, lancer: true },
  // an animal, its driver and the two men in its tower (see beasts.js)
  elephant: { hp: 1150, armour: 0.3, guard: 0, damage: 60, reach: 2.2, morale: 80, speed: 5, mix: [1, 0, 0], mounted: true, beast: true },
  // whirls a lead shot as far as a bowman shoots and further, wet or dry; a helmet is not much help against it, a shield is. He needs elbow room
  slinger: { hp: 68, armour: 0.04, guard: 0.2, damage: 18, reach: 1.3, morale: 52, speed: 4.9, mix: [1, 0, 0], bow: true, sling: true },
  archer: { hp: 70, armour: 0.05, guard: 0.2, damage: 20, reach: 1.35, morale: 52, speed: 4.6, mix: [1, 0, 0], bow: true },
};
// Spears. close: nearer than this (m) the point is past his man, and the blow is worth `cramped` of itself. horse: what it is worth against a
// horse or its rider. A horse ridden at the front of a formed body of them runs on to the points: how often, how hard, and what is left of its own blow.
export const SPEAR = { sword: 1.55, side: 0.9, crack: 0.045, shiver: 0.6, close: 1.15, cramped: 0.5, horse: 1.5, set: 0.8, wound: 3.6, blunt: 0.5 };
// The room a man on foot takes up, from his middle: more before and behind than to the side, for he fights with one foot forward. foe: how much
// more he keeps from an enemy, for the two shields between them. queue: how far behind a comrade he waits when there is no getting past him.
export const BODY = { deep: 0.42, wide: 0.34, foe: 1.15, queue: 1.05, firm: 9 };
/** Which way he faces, as a sine and a cosine: asked for many times over at every step, so worked out only when he has turned. */
const turned = (a) => { if (a.yawWas !== a.yaw) { a.yawWas = a.yaw; a.sinYaw = Math.sin(a.yaw); a.cosYaw = Math.cos(a.yaw); } };
/** How far a man's body reaches from his middle in the direction (ux, uz). */
const girth = (a, ux, uz) => { turned(a); const s = a.sinYaw, c = a.cosYaw; return Math.hypot(BODY.deep * (s * ux + c * uz), BODY.wide * (c * ux - s * uz)); };
// A horse is a long body: a line down its back from `tail` to `nose` (metres from the saddle), and so much to either side of it, rider's knees and all.
export const STEED = { tail: -0.75, nose: 0.85, wide: 0.38, yield: 0.15, wait: 2.7, beside: 1.15, berth: 0.6, shy: 0.42 };
/** The way from a horse's body to the point (x, z): out = { d, x, z }, the distance from the line of its back and the direction. */
const fromHorse = (h, x, z, out) => { turned(h); const s = h.sinYaw, c = h.cosYaw, dx = x - h.x, dz = z - h.z, f = clamp(dx * s + dz * c, STEED.tail, STEED.nose), rx = dx - s * f, rz = dz - c * f, d = Math.hypot(rx, rz) || 1e-3; out.d = d; out.x = rx / d; out.z = rz / d; return out; };
const _h = { d: 0, x: 0, z: 0 }, BACK = [STEED.nose, 0.05, STEED.tail];
export const GROUPS = ['all', 'foot', 'bows', 'horse'];
/** How each arm is drawn up: files across, and room per man (or horse). */
export const ARRAY = { archer: { cols: 12, spacing: 1.3, rankSpacing: 1.5 }, slinger: { cols: 12, spacing: 2, rankSpacing: 2.2 }, cavalry: { cols: 7, spacing: 2.0, rankSpacing: 3.4 }, lighthorse: { cols: 7, spacing: 2.3, rankSpacing: 3.6 }, horsearcher: { cols: 7, spacing: 2.3, rankSpacing: 3.6 }, cataphract: { cols: 7, spacing: 2.0, rankSpacing: 3.4 }, skirmisher: { cols: 14, spacing: 1.7, rankSpacing: 2 }, elephant: { cols: 5, spacing: 7.5, rankSpacing: 9 } };
/** Skirmishers: how near they like to be to throw, how near is too near, how far they fall back at a time; what a falx leaves of a man's guard, and of his armour. */
export const LOOSE = { stand: 23, near: 15.5, back: 13, wait: 3.4, arm: 1.6 }, CLEAVE = { guard: 0.72, armour: 0.45 };
const MOUNT_REACH = 3;
const SADDLE = { up: 1, down: 0.85 }; // seconds the player needs to get up or down, with his hands full (see vault.js)
const HORSE = { hp: 130, walk: 2.2, canter: 6.2, gallop: 9.4, reach: 0.5, share: 0.38 }; // the player's own mount; share = how many blows aimed at him land on it
const CONTACT = new Set(['wound', 'death', 'block', 'parry', 'impact']);
const groupOf = (type) => (STATS[type].mounted ? 'horse' : STATS[type].bow ? 'bows' : 'foot');
// javelins each man carries (the legionary's are the heavy pilum; spearmen have none)
const JAVELINS = { legionary: 2, centurion: 2, auxiliary: 0, tribesman: 1, levy: 0, heavy: 0, noble: 0, cavalry: 0, lighthorse: 5, horsearcher: 0, archer: 0, slinger: 0, skirmisher: 7, falxman: 0, cataphract: 0, elephant: 0 };
/** The enemy's commander: how much tougher than his men, how far they see him, what seeing him is worth, and what losing him costs. */
const CHIEF = { hp: 1.8, near: 24, heart: 2, loss: 9 };
/** Fire on an engine: what an arrow and a pot add to it (1 and it is lost), how fast it dies down by itself and for each man at hand to beat it out, and the seconds between pots. */
export const FIRE = { arrow: 0.007, pot: 0.18, dies: 0.004, beaten: 0.0018, every: 3.4 };
/** Where the player takes hold of an engine, from its middle: behind the ram, or in place of one of a tower's crew. */
const HAND = { ram: { x: 0, d: -3.45 }, tower: { x: -0.45, d: -2.75, post: 2 } };
const BOW = { speed: 42, range: 78, min: 12, arrows: 24 };
// Over their friends' heads, into the back of a fight: how far from any friend a man must be to be shot at, how many such there must be, and how much wilder the shooting is.
export const OVER = { clear: 4.2, least: 5, wild: 1.3 };
const OPEN = { file: 2.1, rank: 1.8, cols: 0.72, shut: 28 };
const SLING = { speed: 52, range: 92, shot: 28, spread: 1.4, weather: 0.35 /* how much of what rain does to a bowstring it does to a sling */, through: 0.15 /* of a man's armour, what counts against lead */, harm: 0.8 };
const MISSILE = { speed: 21, range: 27, min: 8, gravity: 9.8 };
// Under a wall with men on it a soldier holds his shield over his head. near, tight: how far out from the wall he begins to (tight: a unit
// in shield-wall order, all but its front rank); stops: how often it stops an arrow or javelin; stone: how often a stone, and what that takes out of him;
// every: seconds between the stones pitched down on the men about the ladders.
export const ROOF = { near: 13, tight: 48, stops: 0.8, stone: 0.68, drain: 20, pace: 2.6, every: 1.5 };
const THROWN = { bear: 20, each: 1, rest: 0.15 }; // ladders thrown down: how many the stormers shrug off, what each one after that costs them in heart; and with how few of them left standing the enemy gives it up
const RAISE = 1.7; // seconds for two men to walk a ladder up
const BOLT = 42, GUN_FOOT = 2.4; // how fast a bolt flies (m/s, level); how far behind the wall line men gather to go up a gate tower
const KIND_DAMAGE = { thrust: 1.0, slash: 0.9, overhead: 1.3, backhand: 0.9 };
// Overall deadliness of a landed blow; lower means longer battles.
export const TUNE = { file: 1.25, row: 1.35 /* metres between men waiting behind a ladder, across and along */, shove: 6 /* seconds two men take to heave a ladder off, unhindered */, lethality: 0.4, shockPerDeath: 1.4, lossWeight: 95, friends: 6 /* what a warband of our own running does to the rest */, fright: 3 /* how fast a unit's nerve can go, points a second */, stood: 6 /* an enemy who stands to be attacked in the open is this much less steady */, pace: 1.5, melee: 0.5 /* the same between men on foot, of whom only the front rank can reach; at a wall it is few against few, and the old one */, guardBonus: 0.18, missile: 0.7, standardShock: 8, arrow: 1, impact: 1, ladderGuard: 0.5, ladderHurt: 1.15, ladderBlow: 0.7, keep: 3 /* men of the garrison told off to bar the head of a ladder, and of each file up a siege tower */, keepTower: 2, relief: 8 /* seconds */, back: 0.8 /* how far from the edge they stand */, backTower: 0.8, fan: 4 /* how many of those who have got in go for one man before the next looks farther along the wall */, elbow: 0.3 /* how much of his full room a man takes on top of a wall */, bridge: 1.2, rungs: 0.4 /* how hard a man pushes on into the fight at the top (metres a second): over a bridge, and off a ladder */, queue: 5, reserve: 14 /* attackers inside before the men kept back in the street leave it */ };
// Standing orders in a fight. hold, wall: how far a man goes from his place to get at somebody; in a line at grips the rear
// ranks step up. A shield wall stops a blow for a share of the usual effort (cost) and strikes from behind cover (cover:
// how much of his guard a man keeps while he does). steady: what keeping their ranks, holding or advancing, adds to men's guard to the front.
// guard: how near the enemy's horse may come to our own, told to hold, before it goes out to meet them. run: what a run at the enemy takes out of a man, a second.
export const STAND = { hold: 2.6, holdEngaged: 5, wall: 1.7, wallEngaged: 2.6, cost: 0.85, cover: 0.5, run: 5, blown: 20, volley: 25, steady: 0.06, guard: 60 };
// The player's own blows: how soon after one lands (or is stopped, or meets nothing) the next blow or a guard can follow; how
// long a click is remembered; and the barge with the shield.
const FOLLOW = { wound: 0.3, block: 0.42, miss: 0.38 }, CLICK = 0.4;
const BASH = { reach: 1.75, arc: 0.75, cost: 22, damage: 5, shove: 3.4, again: 0.5, patience: 2.2 /* seconds behind his shield before a foe barges the player */ };
// The same from the saddle: the horse is put at whoever is in front, and its shoulder does the rest. (At speed it needs no asking: see rideDown.)
const SURGE = { time: 0.5, pace: 4.1, gain: 24, reach: 1.9, arc: 0.7, men: 2, shove: 7, damage: 9, again: 1.6 };
/** What the difficulty asked for changes about the enemy: nerve, arm, how long between tries at the player, second wind. */
export const LEVELS = [[-4, 0.76, 1.1, false], [13, 0.84, 0.8, true], [16, 0.86, 0.65, true]], MEND = { after: 4, clear: 16, left: 0.4, still: 0.3, rally: 34 }; // (MEND: seconds they have been running, how far from any foe, what must be left of them, and of the army still standing)
const FILE = 0.5; // how close behind one another men go up a ladder, and stand on the upper floor of a tower (metres in towards the wall)
const HOMEARM = [0.88, 1.2, 1.28]; // the same, for a garrison on its own wall
const STORMARM = [0.76, 0.98, 1.1]; // and for those who come over ours
const KIND_GUARD_COST = { thrust: 13, slash: 18, overhead: 26, backhand: 18 };

const CELL = 2, GRID = 160, HALF = (GRID * CELL) / 2;
const TAU = Math.PI * 2;
const WAY = { x: 0, z: 0, near: 0.5, run: false }; // (where a man on an errand is going: see standards.js)
const wrap = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const GOING = new Set(['stand', 'ready', 'guard', 'walk', 'jog', 'sprint', 'creep', 'crouch']); // (movements that go on for as long as he likes, and can be taken up again anywhere)
export class Battle {
  constructor({ seed = 1, heightAt = () => 0, timing = {} } = {}) {
    this.rand = rng(seed);
    this.heightAt = heightAt;
    this.T = { ...TIMING };
    for (const k in timing) this.T[k] = { ...this.T[k], ...timing[k] };
    this.agents = []; this.units = [];
    this.time = 0; this.events = [];
    this.player = null;
    this.cellHead = new Int32Array(GRID * GRID); this.next = new Int32Array(0);
    this.weather = WEATHER.fair; this.bowRange = BOW.range; this.heavy = { foot: 1, horse: 1, deep: 0 };
    this.town = null; // { side, front, gate, walled } when the battle is fought before a town
    this.ground = null; // its slopes and its water, when there is anything to them
    this.rampart = null; // and its wall, when the town is being stormed (see rampart.js)
    this.home = -1; // the team whose town it is
    this.result = null; // 'victory' | 'defeat'
    this.endedAt = 0;
    this.melee = false; // set once the lines first meet
    this.input = { mx: 0, mz: 0, fwd: 0, turn: 0, sprint: false, aim: 0, attack: false, attackDir: 'slash', block: false, blockDir: 'down', rally: false, mount: false, call: false, gate: false /* the gate to be opened, or shut */, sortie: false /* men to go out and burn an engine: true, or which units */, strike: 0 /* seconds a click is still remembered for */, bash: false };
    this.rallyCooldown = 0;
    this.breather = new Breather(this); // spells of fighting, and the pauses between them (see breather.js)
    this.whirl = new Whirl(this); this.tick = 0; // horse against horse (see whirl.js)
    this.fronts = new Fronts(this); // which stretch of the enemy each company goes for (see fronts.js)
    this.speech = new Speech(this); this.pursuit = new Pursuit(this); // what the player says to them first (see speech.js)
    this.standards = new Standards(this); // what becomes of them when their bearers are killed (see standards.js)
    this.duel = new Challenge(this); // single combat between the lines (see challenge.js)
    this.missiles = []; // javelins in the air
    this.stuck = []; // and those that found only the ground
  }

  /** The town on the field, if any; with a rampart, the battle is a storm of its wall. */
  setTown(town) {
    this.town = town || null;
    this.rampart = town?.rampart || null; this.walls = this.rampart ? new Walls(this) : null; this.throwers = this.rampart?.throwers.length ? new Throwers(this) : null;
    this.houses = town?.houses?.length ? houseMap(town.houses) : null; if (this.rampart) this.ground = null;
    this.ways = this.houses && this.rampart ? new Ways(this.houses, -110, 110, Math.min(town.front, town.front + town.side * 78), Math.max(town.front, town.front + town.side * 78)) : null;
    this.home = town ? (town.side > 0 ? TEAM.GAUL : TEAM.ROME) : -1; this.streets = null;
    if (this.ways && this.walls && (town.folk?.length || town.houses.some((h) => h.bar) || town.blazes?.some((f) => f.at === Infinity))) this.streets = new Streets(this);
    const R = this.rampart;
    if (!R) return;
    R.load = new Array(R.lanes.length + R.gaps.length).fill(0);
    this.thrown = 0; this.inside = { n: 0, x: 0, d: 0 }; this.stormT = 0; this.gateT = 0;
    for (const a of this.agents) { a.in = this.depth(a.z) >= R.d0; a.y = this.surface(a.x, a.z); }
  }
  /** From here on the slopes and the water of the field count (see ground.js). water: { depth(x, z) } or null. */
  setGround(water) {
    for (const a of this.agents) if (!a.aloft) a.y = this.surface(a.x, a.z); const h = this.player?.horse; if (h) h.y = this.surface(h.x, h.z); // (they stand on it before the first step is taken)
    this.ground = this.rampart ? null : new Ground(this, water); if (this.ground) { this.ground.step(1); this.general?.takeGround(); }
  }
  /** How far into the town a point lies, measured from the wall line (negative: outside). */
  depth(z) { return (z - this.town.front) * this.town.side; }
  /** The height a man stands at: the ground, or the walkway of a rampart. */
  surface(x, z) {
    const R = this.rampart;
    return this.heightAt(x, z) + (R ? rampartHeight(R, x, this.depth(z)) : 0);
  }

  // ---------- setup ----------
  addUnit({ team, name, type, count, cols, x, z, facing, spacing = 0.95, rankSpacing = 1.1, order = 'hold', mix = null, loose = 0, quality = 1, fury = false, look = null, ref = null, each = 0 }) {
    const unit = { id: this.units.length, team, name, type, cols, spacing, rankSpacing, loose, order, anchor: { x, z }, facing, agents: [], start: count, baseMorale: STATS[type].morale * (0.9 + 0.1 * quality) + (quality - 1) * 30, fury, look, ref, quality, morale: STATS[type].morale, shock: 0, rally: 0, routed: false, wavering: false, engaged: false, speed: 1.5, cx: x, cz: z, alive: count, awake: team === TEAM.ROME, mounted: !!STATS[type].mounted, bow: !!STATS[type].bow, spears: !!STATS[type].spear, skirmish: !!STATS[type].skirmish, harry: !!STATS[type].harry, group: groupOf(type) };
    if (STATS[type].beast) { unit.beasts = true; unit.each = each || BEAST.men; unit.mounted = false; this.herd ||= new Beasts(this); this.hasMounted = true; } // (they go with the foot, not with the horse)
    if (unit.mounted) this.hasMounted = true;
    this.units.push(unit);
    for (let i = 0; i < count; i++) {
      const t = mix && this.rand() < mix.chance ? mix.type : type;
      const a = this.spawn(t, team, 0, 0, facing, quality);
      a.unit = unit; a.slot = i; unit.agents.push(a);
      const s = this.slotPos(unit, i);
      a.x = s.x + (this.rand() - 0.5) * loose; a.z = s.z + (this.rand() - 0.5) * loose;
      a.jx = (this.rand() - 0.5) * loose; a.jz = (this.rand() - 0.5) * loose;
    }
    // one man in the middle of the second rank carries the unit's standard
    if (count >= 12 && !unit.bow) { const b = unit.agents[Math.min(count - 1, cols + Math.floor(cols / 2))]; b.bearer = true; b.ammo = 0; unit.bearer = b; }
    return unit;
  }

  spawn(type, team, x, z, yaw, quality = 1) {
    // quality (1 = ordinary, about 1.3 = veteran) scales toughness and guard
    const base = STATS[type], st = quality === 1 ? base : { ...base, hp: base.hp * quality, guard: Math.min(0.85, base.guard * (0.7 + 0.3 * quality)), damage: base.damage * (0.8 + 0.2 * quality) };
    const a = {
      id: this.agents.length, type, team, x, z, y: 0, yaw, vx: 0, vz: 0, speed: 0,
      hp: st.hp, maxHp: st.hp, stamina: 100, st,
      state: 'idle', stateT: 0, kind: 'thrust', rate: 1, struck: false, cooldown: 0.5 + this.rand() * 2,
      target: null, think: this.rand() * 0.4, unit: null, slot: 0, jx: 0, jz: 0,
      anim: 'stand', animT: this.rand() * 3, prevAnim: 'stand', prevT: 0, blend: 0,
      dead: false, gone: false, routing: false, isPlayer: false, lastHitBy: null, flanked: 0,
      scale: 0.94 + this.rand() * 0.12, seed: this.rand(), blockDir: 'down', blockT: 0, held: false, kills: 0, harried: 0, ammo: JAVELINS[type] ?? 0,
      mounted: !!st.mounted, r: st.mounted ? 0.8 : 0.36, arrows: st.sling ? SLING.shot : st.bow || st.shoots ? BOW.arrows : 0, hAnim: 'hIdle', hT: this.rand() * 3, hPrev: 'hIdle', hPrevT: 0, hBlend: 0, bumped: -9,
      // What only some ever come to have. It is all written down here, unset, so that every man has the same things in the same order: the browser then runs
      // the rules a good deal faster than when each has gathered his own.
      in: undefined, claims: undefined, waits: undefined, roof: undefined, carry: undefined, gx: undefined, gz: undefined, via: undefined, viaT: undefined, qd: undefined,
      q: undefined, pd: undefined, throwAt: undefined, throwFoe: undefined, aim: undefined, turned: undefined, stopped: undefined, victim: undefined,
      perch: undefined, rung: undefined, leap: undefined, landT: undefined, landH: undefined, goDown: undefined, porter: undefined, ward: null, hauling: undefined, haulYaw: undefined,
      deathClip: undefined, bear: undefined, bearer: undefined, raise: undefined, foots: undefined, ladder: undefined, span: undefined, climb: undefined,
      climbT: undefined, wallYaw: undefined, heave: undefined, heaveT: undefined, heaveX: undefined, tips: undefined, descend: undefined, sword: undefined,
      tilted: undefined, jousted: undefined, pass: undefined, sx: undefined, sz: undefined, hop: undefined, drop: undefined, fallT: undefined, aloft: undefined,
      rise: undefined, toGun: undefined, work: undefined, crew: undefined, station: undefined, yielded: undefined, barged: undefined, pressed: undefined, mark: undefined,
      charge: undefined, couched: undefined, lance: undefined, bow: undefined, post: undefined, beast: undefined, champion: undefined, mate: undefined, name: undefined,
      horse: undefined, rein: undefined, getDown: undefined, saddling: undefined, hitch: undefined, bashWait: undefined, landed: undefined, worth: undefined,
      mountWait: undefined, spur: undefined, forward: undefined, hurtAt: undefined, hFlinch: undefined, snagT: undefined, snagX: undefined, snagZ: undefined,
      surge: undefined, mad: undefined, _s: undefined, colours: null, seeks: null, stoops: null, // (the standard he has, the one he has been sent for, and the one the player is pulling up: see standards.js)
      yawWas: NaN, sinYaw: 0.5, cosYaw: 0.5, // (see turned())
    };
    this.agents.push(a); if (st.beast) (this.herd ||= new Beasts(this)).add(a);
    return a;
  }

  addPlayer(x, z, yaw, type = 'centurion', afoot = null) {
    const p = this.spawn(type, TEAM.ROME, x, z, yaw);
    p.isPlayer = true; p.hp = p.maxHp = 160; p.scale = 1.0;
    this.player = p;
    // the commander's horse: ridden at the start. It keeps its own place, pace and stride, so that it can be left, called and ridden again
    p.horse = { x, z, yaw, speed: 0, hp: HORSE.hp, maxHp: HORSE.hp, dead: false, called: false, hAnim: 'hIdle', hT: 0, hPrev: 'hIdle', hPrevT: 0, hBlend: 0, seed: 0.37, r: 0.8, mounted: true, team: p.team };
    p.rein = 0; p.getDown = false; p.saddling = 0; p.hitch = 0; p.bashWait = 0; p.landed = null; p.worth = PLAIN;
    p.mounted = true; p.r = 0.8; p.mountWait = 0;
    this.hasMounted = true;
    // afoot = { x, z }: he starts on his feet, with the horse waiting there
    if (afoot) { const h = p.horse; h.x = afoot.x; h.z = afoot.z; h.yaw = yaw; p.mounted = false; p.r = 0.36; }
    return p;
  }

  /** The player gets down (how = 'down'), is thrown as his horse is killed ('thrown'), or falls from it dead ('fell'). */
  unhorse(p, how) {
    const h = p.horse, side = how === 'down' ? 1.15 : 1.3;
    h.x = p.x; h.z = p.z; h.yaw = p.yaw; h.called = false;
    if (how === 'thrown') { h.dead = true; h.speed = 0; h.hAnim = 'hDeath'; h.hT = 0; h.hBlend = 0; }
    else { h.speed = Math.max(0, p.speed); h.hAnim = p.hAnim; h.hT = p.hT; h.hPrev = p.hPrev; h.hPrevT = p.hPrevT; h.hBlend = p.hBlend; } // a horse that loses its rider at speed runs on a little
    if (this.lance) this.lance.off = true; p.lance = p.couched = false;
    p.mounted = false; p.r = 0.36; p.speed = 0; p.vx = p.vz = 0; p.mountWait = 0.7; p.rein = 0; p.getDown = false; p.saddling = 0;
    if (how === 'down') { p.saddling = SADDLE.down; p.mountWait = SADDLE.down; this.events.push({ type: 'dismount' }); }
    p.x += Math.cos(p.yaw) * side; p.z -= Math.sin(p.yaw) * side; // to the near (left) side
    if (how === 'thrown') {
      p.hp = Math.max(1, p.hp - 14); p.state = 'stagger'; p.stateT = 0; this.setAnim(p, 'stagger', 0);
      this.events.push({ type: 'unhorsed', b: p });
    }
  }
  /** A blow or a missile meant for the mounted player that finds his horse instead. */
  /** What the player has learned and carries, as campaign/hero.js adds it up. Given once, before the battle begins. */
  equip(worth) {
    const p = this.player; if (!p) return;
    p.worth = { ...PLAIN, ...worth };
    p.hp = p.maxHp += p.worth.hp; p.st = { ...p.st, armour: Math.min(0.75, p.st.armour + p.worth.armour) };
    p.horse.hp = p.horse.maxHp += p.worth.horseHp; p.ammo += p.worth.pila;
  }
  hurtHorse(p, dmg, by) {
    const h = p.horse;
    h.hp -= dmg; p.hFlinch = this.T.hHit.duration;
    this.events.push({ type: 'horsehit', a: by, b: p, dmg });
    if (h.hp <= 0) { h.hp = 0; this.unhorse(p, 'thrown'); }
  }

  slotPos(unit, i, out = {}) {
    if (unit.mates && !unit.garrison) { const k = (Math.floor(i / 2) + 1) * (unit.mounted ? 2.7 : 1.5) * (i % 2 ? -1 : 1), b = Math.floor(i / 2) * 0.9, sn = Math.sin(unit.facing), cs = Math.cos(unit.facing); out.x = unit.anchor.x + cs * k - sn * b; out.z = unit.anchor.z - sn * k - cs * b; return out; } // (either side of him, turn about)
    const col = i % unit.cols, rank = Math.floor(i / unit.cols);
    const rowCount = Math.min(unit.cols, unit.alive - rank * unit.cols);
    const lx = (col - (Math.max(1, rowCount) - 1) / 2) * unit.spacing * (unit.order === 'wall' ? 0.78 : 1), lz = -rank * unit.rankSpacing * (unit.order === 'wall' ? 0.85 : 1);
    const s = Math.sin(unit.facing), c = Math.cos(unit.facing);
    out.x = unit.anchor.x + lx * c + lz * s; out.z = unit.anchor.z - lx * s + lz * c;
    return out;
  }

  // ---------- spatial grid ----------
  rebuildGrid() {
    const n = this.agents.length;
    if (this.next.length < n) this.next = new Int32Array(n);
    this.cellHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const a = this.agents[i];
      a.claims = 0;
      if (a.dead || a.gone) continue;
      const cx = clamp(Math.floor((a.x + HALF) / CELL), 0, GRID - 1), cz = clamp(Math.floor((a.z + HALF) / CELL), 0, GRID - 1);
      const k = cz * GRID + cx;
      this.next[i] = this.cellHead[k]; this.cellHead[k] = i;
    }
    for (const a of this.agents) if (!a.dead && !a.gone && a.target && !a.mounted) a.target.claims++; // how many have marked each man
  }
  /** Calls fn(agent, dist2) for living agents within r of (x, z). */
  near(x, z, r, fn) {
    const x0 = clamp(Math.floor((x - r + HALF) / CELL), 0, GRID - 1), x1 = clamp(Math.floor((x + r + HALF) / CELL), 0, GRID - 1);
    const z0 = clamp(Math.floor((z - r + HALF) / CELL), 0, GRID - 1), z1 = clamp(Math.floor((z + r + HALF) / CELL), 0, GRID - 1), r2 = r * r;
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      for (let i = this.cellHead[cz * GRID + cx]; i >= 0; i = this.next[i]) {
        const a = this.agents[i], dx = a.x - x, dz = a.z - z, d2 = dx * dx + dz * dz;
        if (d2 <= r2) fn(a, d2);
      }
    }
  }

  // ---------- orders ----------
  order(name, units = null, group = 'all') {
    if (this.duel.on) return this.barred();
    for (const u of units || this.units.filter((u) => u.team === TEAM.ROME && !u.mates && (group === 'all' || u.group === group))) {
      if (u.routed) continue;
      let o = name;
      u.prey = u.dest = u.guard = null; u.posted = false;
      if (o === 'wall' && u.group !== 'foot') o = 'hold'; // only infantry can lock shields
      // "Everyone charge" is not taken literally by those it would get killed: the archers close to
      // bowshot, and the horse keep pace with the foot until it is at grips, then go in.
      u.escort = false; u.auto = false;
      if (o === 'charge' && group === 'all' && u.bow) o = 'advance';
      if (o === 'charge' && group === 'all' && u.mounted && !this.melee && this.footStillFar(u.team, 34)) { o = 'advance'; u.escort = true; }
      u.cav = null;
      if (o === 'hold' || o === 'wall') {
        // halt where the unit stands, facing the enemy
        u.anchor.x = u.cx; u.anchor.z = u.cz;
        const e = this.nearestEnemyUnit(u);
        if (e) u.facing = Math.atan2(e.cx - u.cx, e.cz - u.cz);
        this.frontToCentre(u);
      }
      u.order = o;
    }
    this.pursuit.told(name, units || this.units.filter((u) => u.team === TEAM.ROME && !u.mates && !u.routed && (group === 'all' || u.group === group)));
    this.breather.told(units || this.units.filter((u) => u.team === TEAM.ROME && (group === 'all' || u.group === group)), name);
    this.events.push({ type: 'order', name, group });
  }
  /** Tells men with something to throw or shoot to keep it (or, if they all are keeping it, to use it again). Returns how many units heard, and which it was. */
  keepFire(units = null, group = 'all') {
    if (this.duel.on) { this.barred(); return { n: -1, on: true }; }
    const list = (units || this.units.filter((u) => u.team === TEAM.ROME && !u.mates && (group === 'all' || u.group === group))).filter((u) => !u.routed && u.agents.some((a) => !a.dead && !a.isPlayer && (a.arrows > 0 || a.ammo > 0)));
    const on = list.some((u) => !u.kept);
    for (const u of list) { u.kept = on; u.markWait = 0; if (!on && u.volleyWait > 1.5) u.volleyWait = 0.5 + this.rand(); }
    return { n: list.length, on };
  }
  /**
   * Opens the ranks of foot (or, if all of them are open, closes them). In open order most of what is thrown or shot falls between the men; but
   * there are fewer of them to a yard of front, so they close up by themselves for a charge, a shield wall, or anybody who comes near enough to hit them.
   */
  openRanks(units = null, group = 'all') {
    if (this.duel.on) { this.barred(); return { n: -1, on: true }; }
    const list = (units || this.units.filter((u) => u.team === TEAM.ROME && !u.mates && (group === 'all' || u.group === group))).filter((u) => this.canOpen(u));
    const on = list.some((u) => !u.open); let n = 0, near = 0;
    for (const u of list) { if (on && !u.open && this.pressed(u, OPEN.shut + 4)) { near++; continue; } if (!!u.open !== on) { if (on && (u.order === 'charge' || u.order === 'wall')) { this.order('hold', [u]); } this.setOpen(u, on); } n++; }
    return { n, on, near };
  }
  canOpen(u) { return !u.routed && u.alive > 5 && u.group === 'foot' && !u.garrison && !STATS[u.type].skirmish; }
  /** Is there anybody within r of them who would be glad to find them scattered? */
  pressed(u, r) { return (u.engaged && !this.herd?.only(u)) || this.units.some((e) => e.team !== u.team && !e.routed && e.alive > 0 && !e.bow && !(e.harry && !e.dry && e.order !== 'charge') && !e.beasts && Math.hypot(e.cx - u.cx, e.cz - u.cz) < r); }
  setOpen(u, on) {
    const k = on ? 1 : -1; u.open = on; u.spacing *= OPEN.file ** k; u.rankSpacing *= OPEN.rank ** k; u.cols = Math.max(4, Math.round(u.cols * OPEN.cols ** k));
    this.events.push({ type: 'ranks', unit: u, team: u.team, on });
  }
  /**
   * March units to the places given: plan = [{ u, x, z, facing, cols }] (see formation.js). They form up there and hold.
   * Men on a wall keep to it, and nobody is marched through one: a storming party goes no nearer than its foot.
   */
  /** While the two commanders fight, nobody else stirs. */
  barred() { this.events.push({ type: 'duel', what: 'barred' }); return 0; }
  send(plan, run = false, quiet = false) {
    if (this.duel.on) return this.barred();
    let n = 0;
    for (const { u, x, z, facing, cols } of plan) {
      if (u.routed || u.alive === 0 || u.garrison) continue;
      if (u.order === 'charge' || Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) > 9) { u.anchor.x = u.cx; u.anchor.z = u.cz; this.frontToCentre(u); }
      u.prey = null; u.cav = null; u.guard = null; u.escort = false; u.auto = false;
      u.cols = Math.max(1, cols || u.cols); u.order = 'go';
      const d = u.dest = { x: clamp(x, -130, 130), z: clamp(z, -130, 130), facing, run };
      if (this.rampart) { const R = this.rampart, lim = R.face - 6; if (this.depth(d.z) > lim) d.z = this.town.front + this.town.side * lim; }
      n++;
    }
    if (n && !quiet) this.events.push({ type: 'order', name: 'go', group: 'all' });
    return n;
  }
  /** How far forward the player's men may be drawn up before a battle (null: they hold a wall, and their places are fixed). */
  get deployLine() {
    if (this.rampart) return this.home === TEAM.ROME ? null : this.town.front - 78;
    return -16;
  }
  /** A plan moved, where it has to be, so that nobody stands over that line or off the back or sides of the field. */
  fit(plan) {
    const lim = this.deployLine, s = {};
    return plan.filter(({ u }) => lim !== null && !u.garrison && u.team === TEAM.ROME).map(({ u, x, z, facing, cols }) => {
      const g = { cols: Math.max(1, cols || u.cols), alive: u.alive, spacing: u.spacing, rankSpacing: u.rankSpacing, order: 'hold', facing, anchor: { x, z } };
      let x0 = 1e9, x1 = -1e9, lo = 1e9, hi = -1e9; // (his men always face up the field, towards +z)
      for (let i = 0; i < u.alive; i++) { this.slotPos(g, i, s); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); lo = Math.min(lo, s.z); hi = Math.max(hi, s.z); }
      return { u, x: x + (x0 < -76 ? -76 - x0 : x1 > 76 ? 76 - x1 : 0), z: z + (hi > lim ? lim - hi : lo < lim - 62 ? lim - 62 - lo : 0), facing, cols: g.cols };
    });
  }
  /** Before the first blow: units stand where the plan puts them, at once. */
  place(plan) {
    const s = {}, fitted = this.fit(plan);
    for (const { u, x, z, facing, cols } of fitted) {
      u.cols = cols; u.facing = facing; u.order = 'hold'; u.prey = u.dest = u.cav = null; u.anchor.x = x; u.anchor.z = z; u.cx = u.cz = 0;
      u.agents.forEach((a, i) => { this.slotPos(u, i, s); a.x = s.x + a.jx; a.z = s.z + a.jz; a.y = this.surface(a.x, a.z); a.yaw = facing; a.vx = a.vz = a.speed = 0; u.cx += a.x / u.agents.length; u.cz += a.z / u.agents.length; });
    }
    this.rebuildGrid();
    return fitted.length;
  }
  /** Set units on one body of the enemy and no other. When it is broken they halt, unless there is more fighting at hand. */
  /**
   * Post units of a garrison somewhere along their wall, or in the street behind it, side by side about x.
   * depth: how far in from the wall the place is. Men already there change places with them. Returns how many went; none will go outside.
   */
  post(units, x, depth) {
    const R = this.rampart, t = this.town, list = units.filter((u) => u.garrison && !u.routed && u.alive > 0).sort((a, b) => a.cx - b.cx);
    if (!R || !list.length || depth < R.d0 - 1.5) return 0;
    const up = depth < R.d1 + 1.2, width = (u) => (u.cols - 1) * u.spacing + 1.2;
    for (const u of list) {
      const n = u.alive, len = R.berths[0].len;
      u.cols = up ? Math.max(4, Math.min(Math.floor(len / u.spacing), Math.ceil(n / 2))) : Math.max(4, Math.min(10, Math.ceil(n / 4)));
    }
    let at = x - list.reduce((w, u) => w + width(u), 0) / 2;
    // no room: at the towers, and where the walkway comes down to a gateway or a breach
    const taken = [...R.blocks.map((k) => [k.x - k.hw - 0.4, k.x + k.hw + 0.4]), ...R.gaps.map((g) => [g.x - g.half - R.Rx * 0.6, g.x + g.half + R.Rx * 0.6])];
    for (const u of list) {
      let w = width(u), mx = at + w / 2; at += w;
      if (up) {
        const edges = [[-1e9, -R.half + 1], ...taken, [R.half - 1, 1e9]].sort((a, b) => a[0] - b[0]);
        let far = 1e9, spot = mx, room = w, from = -1e9;
        for (const [a, b] of edges) {
          if (a - from > 5) { const fit = Math.min(w, a - from), c = clamp(mx, from + fit / 2, a - fit / 2), d = Math.abs(c - mx) + (w - fit) * 1.5; if (d < far) { far = d; spot = c; room = fit; } }
          from = Math.max(from, b);
        }
        mx = spot; if (room < w) { u.cols = Math.max(4, Math.floor((room - 1.2) / u.spacing) + 1); w = room; }
        taken.push([mx - w / 2, mx + w / 2]);
        // whoever holds that stretch already is relieved, and takes the place these men leave
        const held = this.units.find((v) => v.garrison && v.team === u.team && !v.routed && v.alive > 0 && !list.includes(v) && this.depth(v.anchor.z) < R.d1 + 1.2 && Math.abs(v.anchor.x - mx) < (w + width(v)) * 0.35);
        if (held) { held.anchor.x = u.anchor.x; held.anchor.z = u.anchor.z; held.order = 'hold'; held.prey = null; held.posted = true; }
      }
      u.order = 'hold'; u.prey = u.dest = u.cav = null; u.escort = false; u.auto = true; u.posted = true;
      u.facing = t.side > 0 ? Math.PI : 0;
      u.anchor.x = clamp(mx, -R.half + w / 2 + 1, R.half - w / 2 - 1);
      u.anchor.z = t.front + t.side * (up ? R.d0 + (R.stone ? 0.95 : 0.6) : Math.max(R.inside + 4, Math.min(depth, R.inside + 26)));
    }
    this.events.push({ type: 'order', name: 'go', group: 'all' });
    return list.length;
  }
  setOn(units, prey, quiet = false) {
    if (this.duel.on) return this.barred();
    let n = 0;
    for (const u of units) {
      if (u.routed || u.alive === 0) continue;
      u.dest = null; u.cav = null; u.guard = null; u.escort = false; u.auto = false; u.prey = prey;
      if (u.garrison) { u.order = u.bow ? 'hold' : 'charge'; if (!u.bow) u.prey = null; }
      else u.order = u.mounted ? 'charge' : 'advance';
      n++;
    }
    if (n && !quiet) this.events.push({ type: 'order', name: 'charge', group: 'all' });
    return n;
  }
  /** The anchor is the front-rank centre; after a halt, put it ahead of the unit's centre of mass. */
  frontToCentre(u) {
    const depth = (Math.ceil(u.alive / u.cols) - 1) * u.rankSpacing * 0.5;
    u.anchor.x += Math.sin(u.facing) * depth; u.anchor.z += Math.cos(u.facing) * depth;
  }
  nearestEnemyUnit(u) {
    if (u.prey) { if (u.prey.alive > 0 && !u.prey.routed) return u.prey; this.preyGone(u); }
    let best = null, bd = Infinity;
    for (const e of this.units) {
      if (e.team === u.team || e.alive === 0) continue;
      const d = (e.cx - u.cx) ** 2 + (e.cz - u.cz) ** 2 + (e.routed ? 1e5 : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  preyGone(u) {
    u.prey = null; u.cav = null;
    if (u.led && !u.mounted) { u.order = 'advance'; return; }
    const e = this.nearestEnemyUnit(u);
    if (!e || Math.hypot(e.cx - u.cx, e.cz - u.cz) > 22) { u.order = 'hold'; u.anchor.x = u.cx; u.anchor.z = u.cz; if (e) u.facing = Math.atan2(e.cx - u.cx, e.cz - u.cz); this.frontToCentre(u); }
  }

  /** Give the enemy a general with a mind of his own (not in a storm: a wall leaves him little to decide). */
  lead() { if (!this.rampart) { this.general = new General(this, TEAM.GAUL); if (this.ground) this.general.takeGround(); } }
  /** How hard a fight the player asked for: 0 easy, 1 normal, 2 hard. Call before the first step. */
  /** The day's weather, as far as it matters to a fight: `range` and `spread` of bows, `fire`. See world/weather.js. */
  setWeather(w, lying = 0) { // (and wet ground or snow, which is heavy going: worst for horses and for a man running)
    this.weather = w; this.bowRange = BOW.range * w.range; const deep = Math.max(w.rain ? 0.55 : 0, Math.min(1, lying)); this.heavy = { foot: 1 - 0.20 * deep, horse: 1 - 0.28 * deep, deep }; }
  /** The pace a man or a horse can keep up on ground like this: nothing is lost at a walk. */
  inDitch(x, z) { return ditchAt(x, this.depth(z), this.town.gate, this.rampart.half, this.rampart.gaps[1].x) > 0.25; }
  going(v, horse) { const walk = horse ? 2.5 : 1.8; return v <= walk ? v : walk + (v - walk) * (horse ? this.heavy.horse : this.heavy.foot); }
  /**
   * Put the enemy's commander on the field, in the rear rank of this unit (or of the best they have). He is harder to
   * kill than the men about him; they stand the firmer for seeing him, and the whole army feels it if he falls.
   */
  /**
   * The player's own companions: list of { id, name, skill }. They keep beside him, go at whoever comes near him, take no orders
   * and do not run. On horseback with him in the open; on foot in a storm (behind the gate, if it is his wall).
   */
  addMates(list) {
    const p = this.player, R = this.rampart, home = R && this.home === TEAM.ROME, foot = !!R, kind = (m) => (foot ? { dagomar: 'noble', bostar: 'auxiliary', varenus: 'legionary' }[m.id] || 'centurion' : m.id === 'bostar' ? 'lighthorse' : 'cavalry');
    const x = home ? 4 : p.x, z = home ? this.town.front - (R.inside + 9) : p.z - 0.8, u = this.addUnit({ team: TEAM.ROME, name: 'Your companions', type: foot ? 'centurion' : 'cavalry', count: 0, cols: Math.max(2, Math.min(4, list.length)), x, z, facing: p.yaw, spacing: foot ? 1.4 : 2.4, rankSpacing: foot ? 1.5 : 3.4, order: home ? 'hold' : 'follow' });
    u.mates = true; u.group = 'mates'; u.start = u.alive = list.length; if (home) { u.garrison = true; u.auto = true; }
    list.forEach((m, i) => { const a = this.spawn(kind(m), TEAM.ROME, 0, 0, p.yaw, 1 + 0.08 * (m.skill || 1)), s = this.slotPos(u, i); a.unit = u; a.slot = i; a.mate = m.id; a.name = m.name; a.sworn = !!m.guard; a.jx = a.jz = 0; a.hp = a.maxHp = Math.round(a.maxHp * 1.6); a.x = s.x; a.z = s.z; u.agents.push(a); });
    return u;
  }
  /** What the companions do from moment to moment: stay by him, and take on whatever threatens him. */
  heel(u) {
    const p = this.player; u.shock = 0; if (u.garrison || this.duel.on) return; if (!p || p.dead) { if (u.order === 'follow') u.order = 'charge'; return; }
    if (this.rampart) { u.order = this.depth(u.cz) > -30 || p.climb > 0 ? 'charge' : 'follow'; return; }
    u.order = 'follow'; u.cav = null; // (in the open they fight round him, and never go off on a charge of their own)
  }
  crown(name, unit = null) {
    const U = unit || this.units.filter((u) => u.team === TEAM.GAUL && !u.bow).sort((p, q) => q.start * q.baseMorale * (q.mounted ? 2.5 : 1) - p.start * p.baseMorale * (p.mounted ? 2.5 : 1))[0];
    const rear = U && Math.floor((U.agents.length - 1) / U.cols) * U.cols, mid = rear + Math.floor((U?.agents.length - 1 - rear) / 2), a = U?.agents[mid]?.bearer ? U.agents[mid - 1] || U.agents[mid + 1] : U?.agents[mid];
    if (!a) return null;
    a.chief = true; a.name = name; a.ammo = 0; a.hp = a.maxHp = Math.round(a.maxHp * CHIEF.hp); a.scale = 1.05;
    a.st = { ...a.st, guard: Math.min(0.85, a.st.guard + 0.06) };
    return (this.chief = a);
  }
  setLevel(n) {
    this.level = n;
    const p = this.player, k = [1.5, 1, 0.8][n];
    if (p) p.hp = p.maxHp = Math.round(p.maxHp * k);
    // how long the enemy stands to it, how hard his men hit ours, how soon the next of them has a go at the player, and whether he
    // can get a broken company back once (what all that is worth in a fair fight: see fair-test.mjs)
    [this.levelNerve, this.levelArm, this.levelPress, this.levelMend] = LEVELS[n]; if (this.rampart && this.home === TEAM.GAUL) this.levelArm = TUNE.home || HOMEARM[n]; else if (this.rampart && !this.rampart.camp) this.levelArm = TUNE.storm || STORMARM[n]; // (behind his own wall he hits harder)
    if (n > 0) this.lead();
  }

  // ---------- main step ----------
  step(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.rebuildGrid();
    if (this.rampart) { this.stormStep(dt); this.walls.gateStep(dt); this.walls.sortie.step(dt); this.throwers?.step(dt); this.streets?.step(dt); }
    this.duel.step(dt); this.standards.step(dt);
    this.breather.step(dt); this.ground?.step(dt);
    this.speech.step();
    this.pursuit.step(dt);
    if (this.general && !this.duel.phase) this.general.step(dt);
    this.tick++; this.fronts.step(dt);
    for (const u of this.units) this.updateUnit(u, dt);
    const ph = this.player && this.player.horse;
    if (ph) { const p = this.player; if (p.mounted) { ph.x = p.x; ph.z = p.z; ph.yaw = p.yaw; ph.speed = Math.abs(p.speed); ph.hAnim = p.hAnim; ph.hT = p.hT; ph.hPrev = p.hPrev; ph.hPrevT = p.hPrevT; ph.hBlend = p.hBlend; } else this.looseHorse(p, ph, dt); }
    for (const a of this.agents) {
      if (a.gone) continue;
      if (a.dead) {
        a.stateT += dt; a.animT = a.stateT; if (a.mounted) a.hT = a.stateT; if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.15);
        if (a.tips) { // on the edge of a wall: back over it, or in from it, so that nobody lies half in the air
          a.z += this.town.side * a.tips * dt; const d = this.depth(a.z);
          if (a.tips < 0) { if (d < -0.5) { a.tips = 0; a.stateT = Math.min(a.stateT, 0.3); a.drop = a.y - this.heightAt(a.x, a.z); } } else { a.y = this.surface(a.x, a.z); if (d > 1.1) a.tips = 0; }
        } else if (a.drop > 0) { a.drop = Math.max(0, a.drop - (3 + 14 * a.stateT) * dt); a.y = this.heightAt(a.x, a.z) + a.drop; } // off the ladder
        else if (a.sx !== undefined && a.stateT < 1.2 && !this.town) { // a man ridden down is flung, and a horse killed at the gallop does not stop dead
          a.x += a.sx * dt; a.z += a.sz * dt; const f = Math.max(0, 1 - 3.4 * dt); a.sx *= f; a.sz *= f;
          const u = Math.min(1, a.stateT / 0.42); a.y = this.surface(a.x, a.z) + (a.hop || 0) * 4 * u * (1 - u);
        }
        continue;
      }
      if (a.yielded) { a.animT += dt; a.stateT += dt; a.y = this.surface(a.x, a.z); if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.18); continue; } // (on his knees, and out of it)
      if (a.isPlayer) this.playerTurn(a, dt); else if (a === this.chief && this.duel.phase && !a.routing) this.duel.move(a, dt); else if (a.beast) this.herd.update(a, dt); else if (a.mounted) this.updateRider(a, dt); else this.updateSoldier(a, dt);
      if (a.isPlayer && this.walls?.hold(a)) { if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.18); continue; }
      if (a.aloft) { a.y = a.rise < 1 && !a.isPlayer ? this.gunFoot(a.aloft) + (this.heightAt(a.aloft.x, a.aloft.z) + a.aloft.y - this.gunFoot(a.aloft)) * a.rise : this.heightAt(a.aloft.x, a.aloft.z) + a.aloft.y; if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.18); continue; }
      if (this.town) this.townEdge(a, dt);
      if (this.streets?.held && a.in) this.streets.hold(a, dt);
      if (this.houses) this.houseEdge(a, dt);
      a.y = a.climb > 0 ? this.heightAt(a.x, a.z) + a.climb : this.surface(a.x, a.z);
      if (a.drop > 0) { a.fallT = (a.fallT || 0) + dt; a.drop = Math.max(0, a.drop - (3 + 14 * a.fallT) * dt); a.y += a.drop; } // thrown off a ladder, and alive
      if (a.blend > 0) a.blend = Math.max(0, a.blend - dt / 0.18);
    }
    if (ph) ph.y = this.surface(ph.x, ph.z);
    this.updateMissiles(dt);
    this.rallyCooldown = Math.max(0, this.rallyCooldown - dt);
    this.checkResult();
  }

  setAnim(a, name, t = 0) {
    if (a.anim === name) return;
    // caught half way from one movement to the next: back the way he came, or on to the third from whichever of the two he mostly is
    if (a.blend > 0 && a.prevAnim === name && GOING.has(name) && GOING.has(a.anim)) { a.prevAnim = a.anim; a.anim = name; const was = a.animT; a.animT = a.prevT; a.prevT = was; a.blend = 1 - a.blend; return; }
    if (a.blend <= 0.5) { a.prevAnim = a.anim; a.prevT = a.animT; a.blend = 1; }
    a.anim = name; a.animT = t;
  }

  // ---------- units ----------
  updateUnit(u, dt) {
    let n = 0, m = 0, sx = 0, sz = 0;
    for (const a of u.agents) if (!a.dead && !a.gone && !a.yielded && !a.mad) { n++; if (a.piece) continue; m++; sx += a.x; sz += a.z; } // (those lent to a stone-thrower are not where the company is)
    u.alive = n;
    if (!n) { u.routed = true; return; }
    if (m) { u.cx = sx / m; u.cz = sz / m; }
    u.shock = Math.max(0, u.shock - dt * 1.1);
    u.rally = Math.max(0, u.rally - dt * 1.2);

    // Keep ranks filled: every couple of seconds survivors close up towards the front.
    u.tidy = (u.tidy || 0) - dt;
    if (u.tidy <= 0) {
      u.tidy = 2;
      const live = u.agents.filter((a) => !a.dead && !a.gone && !a.yielded && !a.mad).sort((p, q) => p.slot - q.slot);
      live.forEach((a, i) => { a.slot = i; });
      this.updateMorale(u);
    }
    if (u.routed) return;
    if (u.mates) this.heel(u);

    const C = u.course, enemy = C && u.order === 'charge' && C.e.alive > 0 && !C.e.routed ? C.e : this.nearestEnemyUnit(u);
    const dist = enemy ? Math.hypot(enemy.cx - u.cx, enemy.cz - u.cz) : 1e9;
    u.enemyDist = dist;
    this.volley(u, enemy, dist, dt);
    if (u.ring) u.ring.on = false;
    if (u.pelt) u.pelt = u.pelt < 0.05 ? 0 : u.pelt * (1 - dt / 9);
    if (u.open && (u.order === 'charge' || u.order === 'wall' || this.pressed(u, OPEN.shut))) this.setOpen(u, false);
    if (u.lull) return; // (standing off to get their breath: see breather.js)
    if (u.bow) this.pickMark(u, dt);

    const R = this.rampart;
    if (R && u.team !== this.home && !u.bow && u.order === 'advance' && this.depth(u.cz) > -30) { u.order = 'charge'; if (u.team === TEAM.GAUL) this.events.push({ type: 'charge', team: u.team, unit: u }); } // at the wall, "advance" means go up it
    if (u.garrison) { /* the garrison keeps its wall; see stormStep for when it turns on men who have got in */ }
    else if (u.team === TEAM.GAUL) {
      // The enemy waits, comes on at a walk, then breaks into a charge. A defending enemy stands
      // its ground until the player's line comes close (or patience runs out).
      const wake = this.enemyDefends ? (dist < 48 || this.time > 80 ? 0 : 1e9) : (u.wake ?? 6);
      if (u.led) { if (u.order === 'advance' && dist < 38 && !u.bow && !u.mounted && !(u.skirmish && !u.caught)) { u.order = 'charge'; this.events.push({ type: 'charge', team: u.team, unit: u }); } } // (see general.js)
      else if (!u.awake) { if (this.time > wake) { u.awake = true; u.order = 'advance'; u.wokeAt = this.time; } }
      else if (u.mounted) {
        // horsemen hang back until the foot are nearly at grips, then go for a flank
        if (u.order === 'advance' && !(u.harry && !u.dry) && (this.melee || this.time > u.wokeAt + 28 || !this.footStillFar(u.team, 34))) { u.order = 'charge'; this.events.push({ type: 'charge', team: u.team, unit: u, mounted: true }); }
      } else if (u.bow) { /* archers come within bowshot and stay there */ }
      else if (u.order === 'advance' && dist < 38 && !(u.skirmish && !u.caught)) { u.order = 'charge'; this.events.push({ type: 'charge', team: u.team, unit: u }); }
    } else if (u.escort && u.order === 'advance' && !(u.harry && !u.dry) && (this.melee || !this.footStillFar(u.team, 34))) { u.escort = false; u.order = 'charge'; }
    else if (u.prey && !u.bow && !u.mounted && !u.skirmish && u.order === 'advance' && dist < 38) u.order = 'charge';
    if (u.mounted && !u.led && !u.garrison && (u.guard || u.order === 'hold')) this.guardFlank(u);
    if (u.harry && !u.garrison && u.awake && (u.order === 'advance' || (u.order === 'charge' && u.led)) && harry(this, u, dt)) return;
    if (u.beasts && u.order === 'charge') return this.herd.drive(u, dt);
    if (u.mounted && u.order === 'charge') return this.updateCavalry(u, dt);
    if (u.course && this.fronts.fit(u) && !u.course.e.routed && u.course.e.alive > 0) return this.fronts.move(u, dt);
    const p = this.player;
    if (u.order === 'follow' && p && !p.dead) {
      const idx = this.units.filter((x) => x.team === u.team).indexOf(u), row = u.mates ? 0 : (idx - 1) * 11;
      u.facing = p.yaw;
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      const back = u.mates ? 0.8 : 4, tx = p.x - s * back + c * row, tz = p.z - c * back - s * row;
      this.moveAnchor(u, tx, tz, u.mates && u.mounted ? 11 : 4.2, dt);
    } else if (u.order === 'go') {
      // on the march they face the way they are going; close to, or falling back a little way, they keep their front
      const g = u.dest, dx = g.x - u.anchor.x, dz = g.z - u.anchor.z, d = Math.hypot(dx, dz), want = d > 14 ? Math.atan2(dx, dz) : g.facing;
      u.facing += clamp(wrap(want - u.facing), -1.3 * dt, 1.3 * dt);
      // (the front waits for the rest, so that they arrive as a body)
      const lag = Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) > 9 + u.cols * u.spacing * 0.4 ? 0.35 : 1;
      this.moveAnchor(u, g.x, g.z, (u.mounted ? (g.run ? 7.5 : 4.2) : g.run ? 3.7 : 2) * lag, dt);
      if (d < 0.3 && Math.abs(wrap(g.facing - u.facing)) < 0.05) { u.order = 'hold'; u.facing = g.facing; u.dest = null; }
    } else if (u.skirmish && enemy && !u.garrison && (u.order === 'advance' || (u.order === 'charge' && u.led)) && this.skirmish(u, enemy, dt)) { /* seen to */
    } else if (u.order === 'advance' && enemy && !u.garrison) {
      const want = Math.atan2(enemy.cx - u.cx, enemy.cz - u.cz);
      u.facing += clamp(wrap(want - u.facing), -0.4 * dt, 0.4 * dt);
      // archers stop at a comfortable bowshot; horsemen waiting their moment keep behind the foot
      const stop = u.bow ? dist < this.shot(STATS[u.type]) - 16 : u.mounted && (u.team === TEAM.GAUL || u.escort) ? dist < 60 : u.engaged;
      if (!stop) this.moveAnchor(u, enemy.cx, enemy.cz, u.mounted && !u.escort ? 1.7 : 1.45, dt);
    }
  }
  /** Horse told to hold keeps an eye on the enemy's: when he comes for our line it goes out to meet him, and then back to its place. */
  guardFlank(u) {
    const live = (e) => e && !e.routed && e.alive > 0, G = u.guard;
    if (!G) {
      if (u.team !== TEAM.ROME) return; // (the enemy's horse wait to be told: see general.js)
      const e = this.units.find((e) => e.team !== u.team && e.mounted && live(e) && e.order === 'charge' && Math.hypot(e.cx - u.cx, e.cz - u.cz) < STAND.guard);
      if (!e) return;
      u.guard = { x: u.anchor.x, z: u.anchor.z, facing: u.facing }; u.prey = e; u.cav = null; u.order = 'charge';
      this.events.push({ type: 'counter', unit: u, team: u.team, target: e });
    } else if (!live(u.prey) || Math.hypot(u.prey.cx - G.x, u.prey.cz - G.z) > STAND.guard * 1.7) {
      const at = { u, x: G.x, z: G.z, facing: G.facing, cols: u.cols };
      this.send([at], true, true);
    }
  }
  /** True while this team has infantry in the field and none of it is yet within `gap` metres of the enemy. */
  footStillFar(team, gap) {
    let any = false;
    for (const u of this.units) if (u.team === team && !u.mounted && !u.bow && !u.routed && u.alive > 0) { any = true; if ((u.enemyDist ?? 1e9) < gap) return false; }
    return any;
  }
  /**
   * Light javelinmen: up to a cast of the enemy, throw, and away again as he comes on; round and round, until the javelins are gone or somebody
   * catches them. Returns false when that is over, and they must fight like anyone else.
   */
  skirmish(u, enemy, dt) {
    if (u.caught || this.rampart) return false;
    if (u.led) u.order = 'advance';
    u.left = u.agents.reduce((n, a) => n + (a.dead ? 0 : a.ammo), 0);
    const dx = enemy.cx - u.cx, dz = enemy.cz - u.cz, d = Math.hypot(dx, dz) || 1, edge = Math.max(Math.abs(u.cx), Math.abs(u.cz)) > 122;
    u.gripped = u.engaged ? (u.gripped || 0) + dt : 0;
    if (u.gripped > 3.5 || (edge && d < LOOSE.near) || u.left < u.alive * 0.4) { u.caught = true; if (u.left < u.alive * 0.4) { if (u.team === TEAM.ROME) { u.order = 'hold'; this.events.push({ type: 'spent', unit: u }); } else u.order = this.melee ? 'charge' : 'hold'; } return false; }
    if (!u.away && !enemy.engaged && d < LOOSE.near + (enemy.mounted ? 8 : 0)) u.away = { x: u.cx - (dx / d) * LOOSE.back, z: u.cz - (dz / d) * LOOSE.back };
    if (u.away) { // turn and run; and round again once there is room
      const a = u.away, far = Math.hypot(u.anchor.x - a.x, u.anchor.z - a.z); u.facing += clamp(wrap(Math.atan2(-dx, -dz) - u.facing), -5 * dt, 5 * dt);
      this.moveAnchor(u, a.x, a.z, STATS.skirmisher.speed + 0.3, dt); if (far < 0.4) { u.away = null; u.volleyWait = Math.min(u.volleyWait ?? 1, 0.8); }
      return true;
    }
    u.facing += clamp(wrap(Math.atan2(dx, dz) - u.facing), -3.5 * dt, 3.5 * dt);
    if (d > LOOSE.stand) this.moveAnchor(u, enemy.cx, enemy.cz, d > 40 ? 3.2 : 1.9, dt);
    if (u.volleyWait > LOOSE.wait && u.volleyWait < 100) u.volleyWait = LOOSE.wait; // (they throw as fast as they can pick the next one out)
    return true;
  }
  moveAnchor(u, tx, tz, speed, dt) {
    const dx = tx - u.anchor.x, dz = tz - u.anchor.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    if (u.beasts) speed = Math.min(speed * 0.9, BEAST.run * 0.9);
    if (this.ground) speed = this.ground.pace(u.anchor.x, u.anchor.z, dx / d, dz / d, speed, u.mounted);
    const k = Math.min(d, speed * dt) / d;
    u.anchor.x += dx * k; u.anchor.z += dz * k;
  }

  updateMorale(u) {
    if (u.mates) { u.morale = 95; u.engaged = u.agents.some((a) => !a.dead && a.target && !a.target.dead); u.wavering = false; return; }
    const base = u.baseMorale + (this.moraleBonus?.[u.team] || 0) + (u.team === TEAM.GAUL ? (this.levelNerve || 0) - (this.enemyDefends && !this.rampart ? TUNE.stood : 0) : 0);
    const lost = 1 - u.alive / u.start;
    let allies = 0, foes = 0, engaged = 0;
    this.near(u.cx, u.cz, 16, (a) => { if (a.routing) return; if (a.team === u.team) allies++; else foes++; });
    if (!this.duel.phase) for (const a of u.agents) if (!a.dead && a.target && !a.target.dead && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 9) engaged++;
    u.engaged = engaged > 0;
    if (u.engaged && !this.melee) { this.melee = true; this.meleeStart = this.time; this.events.push({ type: 'clash' }); }
    let m = base - TUNE.lossWeight * lost - u.shock;
    m -= 8 * clamp((foes - allies) / Math.max(4, allies), 0, 1.5);
    let routedFriends = 0, routedFoes = 0;
    // a broken warband counts for more than a broken handful of archers
    // (each unit counts by its share of its own army, so that a big army does not fold because two small units ran)
    if (!this.weight) { this.weight = [0, 0]; for (const o of this.units) this.weight[o.team] += o.start * (o.beasts ? BEAST.men : o.mounted ? 2 : 1); }
    for (const o of this.units) { if (o === u || !o.routed) continue; const w = Math.min(1, (4 * o.start * (o.beasts ? BEAST.men : o.mounted ? 2 : 1)) / this.weight[o.team]); if (o.team === u.team) routedFriends += w; else routedFoes += w; }
    m += 9 * routedFoes - TUNE.friends * routedFriends;
    if (u.team === TEAM.ROME) {
      const p = this.player;
      if (p && p.dead) m -= 14; else if (p && (p.x - u.cx) ** 2 + (p.z - u.cz) ** 2 < 45 * 45) m += 7;
      if (u.order === 'wall') m += 6;
    }
    const C = this.chief;
    if (C && u.team === C.team) { if (C.dead) m -= CHIEF.loss; else if (!C.routing && !C.gone && (C.x - u.cx) ** 2 + (C.z - u.cz) ** 2 < CHIEF.near ** 2) m += CHIEF.heart; }
    if (u.fury && this.melee && this.time - this.meleeStart < 25) m += 10; // the fury of the first rush
    if (this.herd) m -= this.herd.dread(u);
    m += u.rally + (u.heart || 0) + this.standards.heart(u); if (this.ground) m += this.ground.heart(u); if (this.walls) m += this.walls.hearth(u);
    if (this.rampart && u.team !== this.home) {
      m -= THROWN.each * Math.max(0, this.thrown - THROWN.bear);
      if (u.team === TEAM.GAUL && !u.routed) { let left = 0, all = 0; for (const o of this.units) if (o.team === u.team) { all += o.start; if (!o.routed) left += o.alive; } if (left < all * THROWN.rest) m = 0; } // (the last few do not go on alone)
    }
    m = clamp(m, 0, 100); u.morale = m < u.morale ? Math.max(m, u.morale - TUNE.fright * 2) : m; // (nerve does not go all at once: there is time to see it going)
    u.wavering = u.morale < 34;
    // a unit breaks when its nerve goes, or when there is next to nothing left of it
    if (!u.routed && (u.morale < 20 || u.alive <= Math.max(1, Math.floor(u.start * 0.15)))) {
      u.routed = true; u.ranAt = this.time;
      for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; }
      if (!this.walls?.fallBack(u)) this.events.push({ type: 'rout', team: u.team, unit: u });
    } else if (u.refuge) { this.walls.drawUp(u); /* off the wall, and drawing up again in the town */
    } else if (this.mend(u)) { /* their captain has got hold of them: they come back, once */
    } else if (u.routed && !u.mended && !u.stood && u.alive > 4 && u.morale > 42 && u.rally > 5) {
      u.routed = false; u.order = 'hold'; u.anchor.x = u.cx; u.anchor.z = u.cz;
      for (const a of u.agents) a.routing = false;
      this.events.push({ type: 'rallied', team: u.team, unit: u });
    }
  }

  /** A broken company of the enemy's that has got clear, with enough men left and an army still standing to come back to, is got back into line by its captain: once. */
  mend(u) {
    if (!this.levelMend || !u.routed || u.mended || u.team !== TEAM.GAUL || this.rampart || this.result || this.withdrawn || u.beasts || u.bow || this.time - (u.ranAt ?? 0) < MEND.after) return false;
    const men = u.agents.filter((a) => !a.dead && !a.gone && !a.yielded); if (men.length < u.start * MEND.left || this.chief?.dead) return false;
    let left = 0, all = 0; for (const o of this.units) if (o.team === u.team) { all += o.start; if (!o.routed) left += o.alive; } if (left < all * MEND.still) return false;
    let x = 0, z = 0; for (const a of men) { x += a.x; z += a.z; } x /= men.length; z /= men.length; if (Math.max(Math.abs(x), Math.abs(z)) > 125) return false;
    let foe = false; this.near(x, z, MEND.clear, (a) => { if (a.team !== u.team && !a.dead && !a.gone && !a.routing) foe = true; }); if (foe) return false;
    u.mended = true; u.routed = false; u.rally = MEND.rally; u.shock *= 0.35; u.morale = 50; u.cx = x; u.cz = z; u.anchor.x = x; u.anchor.z = z; u.prey = u.dest = null; u.cav = null; u.order = 'hold'; u.awake = true; const e = this.general?.nearest(u); if (e) u.facing = Math.atan2(e.cx - x, e.cz - z);
    u.alive = men.length; for (const a of men) a.routing = false; this.frontToCentre(u);
    this.events.push({ type: 'rallied', team: u.team, unit: u, foe: true }); return true;
  }
  rallyCall() {
    const p = this.player;
    if (!p || p.dead || this.rallyCooldown > 0) return false;
    const w = p.worth;
    this.rallyCooldown = 30 + w.rally;
    for (const u of this.units) if (u.team === TEAM.ROME && (u.cx - p.x) ** 2 + (u.cz - p.z) ** 2 < (40 + w.voice) ** 2) { u.rally = 30; u.shock *= Math.max(0, 0.4 - w.calm); u.tidy = 0; }
    this.events.push({ type: 'rally' });
    return true;
  }

  // ---------- soldiers ----------
  /** The day is won and this man has seen it: he lets the beaten run and stands where he is. */
  content(a) { return !!this.result && !a.unit.stirred && !this.withdrawn && !(a.climb > 0) && a.team === (this.result === 'victory' ? TEAM.ROME : TEAM.GAUL) && this.time > this.endedAt + 0.5 + a.seed * 1.3; }

  updateSoldier(a, dt) {
    const u = a.unit, st = a.st, L = u.lull, order = L ? 'breathe' : u.order, C = order === 'charge' ? u.course : null;
    a.stateT += dt; a.cooldown -= dt; a.think -= dt; a.flanked = Math.max(0, a.flanked - dt);
    if (a.state === 'idle') a.stamina = a.speed > 3.5 ? Math.max(Math.min(a.stamina, STAND.blown), a.stamina - STAND.run * (this.ground ? this.ground.toil(a) : 1) * dt) : Math.min(100, a.stamina + 7 * dt);

    if (a.routing) return this.flee(a, dt);
    if (a.aloft) return this.tendGun(a, dt);
    if (a.piece && this.throwers.tend(a, dt)) return;

    const slot = this.slotPos(u, a.slot, a._s || (a._s = {})), slotX = slot.x, slotZ = slot.z; // his place in the ranks
    // --- perception ---
    if (a.think <= 0) {
      a.think = 0.3 + this.rand() * 0.2;
      const range = a.seeks || (a.colours && a.colours.team !== a.team) ? STANDARD.calm + 0.2 : L ? 3.2 : a.bearer && !this.rampart ? 2.2 : C ? (C.far ? 5 : FRONT.sight) : u.order === 'charge' ? 60 : u.order === 'advance' || u.garrison ? 9 : u.engaged && u.order !== 'wall' ? 7 : 4.5;
      const behind = !!this.rampart && a.in && a.ward == null && !this.rampart.camp && this.depth(a.z) > this.rampart.d1 + 1; // he is down behind the wall
      const below = !!this.rampart && a.in === false && a.ladder == null && !(a.climb > 0);
      let best = null, bd = Infinity; a.fan = 0;
      const r = Math.min(range, 14), r2 = r * r, ax = a.x, az = a.z, men = this.agents, next = this.next, head = this.cellHead;
      const x0 = clamp(Math.floor((ax - r + HALF) / CELL), 0, GRID - 1), x1 = clamp(Math.floor((ax + r + HALF) / CELL), 0, GRID - 1), z0 = clamp(Math.floor((az - r + HALF) / CELL), 0, GRID - 1), z1 = clamp(Math.floor((az + r + HALF) / CELL), 0, GRID - 1);
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) for (let i = head[cz * GRID + cx]; i >= 0; i = next[i]) { // (as in near(), but this one is asked too often to be called back for every man)
        const b = men[i]; if (b.team === a.team) continue; const bx = b.x - ax, bz = b.z - az, d2 = bx * bx + bz * bz; if (d2 > r2) continue;
        if (b.yielded || Math.abs(b.y - a.y) > 1.9 || (below && b.in && b.y - a.y > 0.8)) continue; // a man up on the wall is out of reach of one at its foot (even a palisade: he gets in his place behind a ladder, and does not stand there hacking at the stakes)
        if (b.routing && u.enemyDist < 90 && (b.x - u.cx) ** 2 + (b.z - u.cz) ** 2 > 400) continue; // runaways are not chased off the field while there are others still to beat
        if (L && b.unit?.lull && d2 > (L.P.t < 1.2 ? 2.2 : 1)) continue; // they have let go of each other
        if (behind && d2 > 6 && b.claims - (b === a.target ? 1 : 0) >= TUNE.fan) continue; // there are enough at that one: he goes along and finds another
        if (u.prey && b.unit !== u.prey && d2 > 5) continue; // set on somebody else: only a man in his way will do
        const wide = C && !C.far ? Math.abs((b.x - slotX) * C.nz - (b.z - slotZ) * C.nx) - FRONT.wide : 0; // (men keep to their own part of the line, if there is anybody there)
        const score = d2 + (wide > 0 ? wide * 5 : 0) + (b.routing ? 40 : 0) + (b === a.target ? -1.5 : 0) + (this.rampart ? 0 : Math.max(0, b.claims - (b === a.target ? 2 : 1)) * 1.6) - (b.colours !== null && b.colours.team === a.team ? 9 : 0); // (rather a man nobody is seeing to; but at a wall he takes whom he can reach)
        if (score < bd) { bd = score; best = b; }
      }
      if (!best && range > 14 && u.awake) {
        // nobody close: head for the nearest enemy unit and pick someone when we get there
        const e = this.nearestEnemyUnit(u);
        if (e) { a.gx = e.cx; a.gz = e.cz; if (behind) a.fan = Math.max(4, ((e.cols - 1) * e.spacing) / 2 + 1); }
      }
      a.target = u.hunting ? this.pursuit.quarry(a) : best;
    }
    let t = a.target;
    const content = this.content(a);
    if (t && (t.dead || t.gone || t.yielded || content)) t = a.target = null;

    // --- where to stand ---
    let gx, gz, face = u.facing, maxSpeed = 1.5, engaging = false, lean = 0; a.waits = false;
    slot.x += a.jx; slot.z += a.jz;
    if (t) {
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
      face = Math.atan2(dx, dz);
      const leash = L ? 2.4 : C ? FRONT.leash : u.order === 'charge' ? 1e9 : u.order === 'advance' ? 7 : u.order === 'wall' ? (u.engaged ? STAND.wallEngaged : STAND.wall) : u.garrison ? 6 : u.engaged ? STAND.holdEngaged : STAND.hold;
      const fromSlot = Math.hypot(slot.x - t.x, slot.z - t.z);
      const bar = this.streets ? this.streets.over(a, t) : undefined; // (a barricade between them: he fights over it, or stays behind it)
      if (bar !== null && !u.away && fromSlot < leash + this.reach(a)) {
        engaging = true;
        const stand = this.reach(a) * 0.82;
        if (t.beast) { const w = this.herd.gap(t, a.x, a.z) - stand; face = this.herd.bearing(t, a); gx = a.x + Math.sin(face) * w; gz = a.z + Math.cos(face) * w; } // (to its nearest side, wherever its middle is)
        else { gx = t.x - (dx / d) * stand; gz = t.z - (dz / d) * stand; }
        // in formation, do not step further from the slot than the leash allows
        if (order !== 'charge' || C) { const ox = gx - slot.x, oz = gz - slot.z, od = Math.hypot(ox, oz); if (od > leash) { gx = slot.x + (ox / od) * leash; gz = slot.z + (oz / od) * leash; } }
        if (bar) { gx = bar.x; gz = bar.z; lean = BAR.lean; }
        maxSpeed = order === 'charge' ? (d > 5 ? st.speed : 2.6) : 2.2;
        if (u.hunting) maxSpeed = st.speed * 1.05;
        else if (d < 6 && d > stand + 0.3 && (!this.rampart || (a.in && a.ward == null && t.claims > (t.berth ? 1 : this.rampart.few)))) { /* (on a wall and behind it the first few press in on a man, and the rest hang back) */ const w = this.waitBehind(a, t, dx / d, dz / d); if (w) { a.waits = d > 3.3; gx = w.x; gz = w.z; maxSpeed = Math.min(maxSpeed, 1.7); } }
      }
    }
    const way = !engaging && (a.seeks !== null || a.colours !== null) ? this.standards.errand(a, WAY) : null;
    if (way) { // after a standard, or away with one
      gx = way.x; gz = way.z; const d = Math.hypot(gx - a.x, gz - a.z); maxSpeed = way.run ? st.speed : d > way.near ? 1.8 : 0; if (d > way.near) face = Math.atan2(gx - a.x, gz - a.z);
    } else if (!engaging && a.bearer && !this.rampart && !L && !C?.far && (u.order === 'charge' || u.engaged) && u.alive > 5 && !u.routed) {
      // the standard goes with the middle of them, a little to the rear, and leaves the front rank to others
      const e = this.nearestEnemyUnit(u), dx = (e ? e.cx : u.cx + Math.sin(u.facing)) - u.cx, dz = (e ? e.cz : u.cz + Math.cos(u.facing)) - u.cz, d = Math.hypot(dx, dz) || 1;
      gx = u.cx - (dx / d) * 0.9; gz = u.cz - (dz / d) * 0.9; face = Math.atan2(dx, dz); maxSpeed = Math.hypot(gx - a.x, gz - a.z) > 2.5 ? st.speed : 1.6;
    } else if (!engaging) {
      if (C) { // in his place in the ranks, going at whatever pace they are going
        gx = slot.x; gz = slot.z; const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz);
        maxSpeed = C.phase === 'form' ? (d > 3 ? 3.4 : 2.2) : Math.min(st.speed * 1.05, C.v + d * 1.4); if (d > 1.4 || C.v > 2) face = C.v > 2 && d < 1.4 ? u.facing : Math.atan2(dx, dz);
      } else if (order === 'charge' && a.gx !== undefined && !t) { gx = a.gx + (a.seed - 0.5) * 14; gz = a.gz + (a.jx) * 6; maxSpeed = st.speed;
        if (a.fan) { // along behind the wall first, each to a place of his own, and then up the bank: they come at the men on it all along, and not in a heap by the gate
          const R = this.rampart; gx = clamp(a.gx + (a.seed - 0.5) * 2 * a.fan, -R.half + 2, R.half - 2); gz = a.gz;
          if (Math.abs(gx - a.x) > 3 && this.depth(gz) < R.inside) gz = this.town.front + this.town.side * (R.inside + 0.6 + (a.id % 4) * 0.9);
        }
        face = Math.atan2(gx - a.x, gz - a.z); }
      else {
        gx = slot.x; gz = slot.z;
        const d = Math.hypot(gx - a.x, gz - a.z);
        maxSpeed = u.order === 'wall' ? 1.0 : u.order === 'follow' || (u.order === 'go' && u.dest.run) ? (d > 3 ? 4.2 : 2.4) : u.skirmish && u.order === 'advance' && !u.caught ? (d > 0.8 ? st.speed : 2) : d > 6 ? 3.4 : d > 1.5 ? 2.2 : 1.5;
        if (L) maxSpeed = L.P.t < 5 ? 1.75 : 1.5; // backwards, with their shields to the enemy
        else if (d > 1.2) face = Math.atan2(gx - a.x, gz - a.z);
      }
    }

    if (content) { gx = a.x; gz = a.z; face = a.yaw; }
    if (a.state === 'attack' && (a.kind === 'throw' || a.kind === 'shoot') && a.aim) face = Math.atan2(a.aim.x - a.x, a.aim.z - a.z);
    else if (!engaging && u.mark && a.arrows > 0 && a.speed < 0.8) face = Math.atan2(u.mark.cx - a.x, u.mark.cz - a.z);

    // --- act ---
    const busy = a.state !== 'idle';
    if (busy) this.advanceState(a, dt);
    if (a.dead) return;
    if (a.state !== 'idle') maxSpeed *= a.state === 'attack' ? 0.25 : 0.1;

    const axe = a.hacks ? this.streets.hew(a, t) : null; // (breaking up a barricade)
    if (axe && a.state === 'attack') { /* (he is at it) */ }
    else if (!busy && a.throwAt !== undefined && this.time >= a.throwAt) {
      const foe = a.throwFoe; a.throwAt = undefined;
      if (!engaging && a.ammo > 0 && foe && foe.alive > 0) this.startThrow(a, foe);
    } else if (!busy && !engaging && u.mark && a.arrows > 0 && a.cooldown <= 0 && a.speed < 0.8) {
      this.startShot(a, u.mark);
    } else if (!busy && t && engaging) {
      const dx = t.x - a.x, dz = t.z - a.z, dy = t.y - a.y, d = t.beast ? this.away(a, t) + 0.35 : Math.hypot(dx, dz, dy * dy > 0.09 ? dy : 0);
      const off = Math.abs(wrap((t.beast ? this.herd.bearing(t, a) : Math.atan2(dx, dz)) - a.yaw));
      // no more than two men press one opponent at a time; the rest wait for an opening
      if (d - (t.mounted ? 0.35 : 0) < this.reach(a) + 0.15 + lean && off < 0.6 && a.cooldown <= 0) { const held = t.berth && !t.routing; if (t.isPlayer ? t.harried <= 0 : held && this.time < t.berth.next ? false : this.pressing(t) < ((t.climb > 0 && !t.span) || held ? 1 : 2)) { if (held) t.berth.next = this.time + BAR.turns[0] + this.rand() * BAR.turns[1]; this.startAttack(a, t); } /* (only one man can get at the head of a ladder, or at somebody with a barricade on either side of him) */ else a.cooldown = 0.4 + this.rand() * 0.8; }
    }

    if (axe) { gx = axe.x; gz = axe.z; const d = Math.hypot(gx - a.x, gz - a.z); engaging = false; maxSpeed = a.state !== 'idle' ? 0.5 : d > 1.5 ? 3.2 : 1.6; face = d > 1 ? Math.atan2(gx - a.x, gz - a.z) : Math.atan2(-a.hacks.nx, -a.hacks.nz); }
    if (a.porter != null && !(t && engaging && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < 9)) { // called to the gate, to open it or shut it
      const w = this.walls.post(a.porter); gx = w.x; gz = w.z; engaging = false; const d = Math.hypot(gx - a.x, gz - a.z); maxSpeed = d > 2 ? 4.2 : 1.8; face = d > 0.7 ? Math.atan2(gx - a.x, gz - a.z) : this.walls.out;
    }
    const pyre = u.sortie ? this.walls.sortie.bound(a) : null;
    if (pyre && !(t && engaging && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < SORTIE.free ** 2)) { // out of the gate with a torch: round the engine with the rest of them, and he fights only whoever is on top of him
      const w = this.walls.sortie.post(a, pyre); gx = w.x; gz = w.z; engaging = false; const d = Math.hypot(gx - a.x, gz - a.z); maxSpeed = d > 1.2 ? st.speed : 1.6; face = d > 0.8 ? Math.atan2(gx - a.x, gz - a.z) : Math.atan2(pyre.x - a.x, this.town.front + this.town.side * pyre.d - a.z);
    }
    if (a.ward != null && !(t && t.in && this.depth(t.z) > this.depth(a.z) + 0.3 && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < 6)) { // told off to bar the head of a ladder: he fights from there, giving no ground, unless one of them has got past him
      const w = this.walls.head(a.ward), d = Math.hypot(w.x - a.x, w.z - a.z); gx = w.x; gz = w.z; if (d > 0.9) { engaging = false; maxSpeed = 3.8; face = Math.atan2(gx - a.x, gz - a.z); } else { maxSpeed = 2.4; if (!engaging) face = this.walls.out; }
    }
    const berth = a.berth; let lined = false; // told off to line a barricade, or to stand in a way through it
    if (berth && !a.routing && !(t && t.in && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < 6.5 && this.streets.past(t, berth))) { const d = Math.hypot(berth.x - a.x, berth.z - a.z); gx = berth.x; gz = berth.z; lined = d < 2; if (d > 0.9) { engaging = false; maxSpeed = 3.8; face = Math.atan2(gx - a.x, gz - a.z); } else { maxSpeed = 2.2; if (!engaging) face = berth.yaw; } }
    if (this.rampart) {
      // the wall is in the way: make for a ladder, the gate or a breach
      const R = this.rampart, g = this.route(a, gx, gz);
      if (a.toGun) {
        // on his way to a bolt-thrower that has lost a man: round behind the tower, and up
        const s = a.toGun; gx = s.x; gz = this.town.front + this.town.side * GUN_FOOT; maxSpeed = 3.4; engaging = false; face = Math.atan2(gx - a.x, gz - a.z);
        if (Math.hypot(gx - a.x, gz - a.z) < 1.1) { a.toGun = null; a.aloft = s; a.rise = 0; a.slot = 900 + a.post; a.target = null; return; }
      } else if (a.heaveT > this.time && !engaging) { gx = R.lanes[a.heave].x + a.heaveX; gz = this.town.front + this.town.side * (R.d0 + (R.stone ? 0.85 : 0.5)); maxSpeed = 2; face = this.town.side > 0 ? Math.PI : 0; }
      if (a.toGun || a.heaveT > this.time) { /* (he is where he should be: on the wall) */ }
      else if (g.via) { gx = g.x; gz = g.z; if (!engaging) { face = Math.atan2(gx - a.x, gz - a.z); if (u.order !== 'charge') maxSpeed = Math.max(maxSpeed, 3.4); } }
      else gz = g.z;
      if (a.ladder != null && engaging && !a.descend) { const l = R.lanes[a.ladder], v = l.tower ? TUNE.bridge : TUNE.rungs; if (v) { gx = l.x; gz = this.town.front + this.town.side * (R.d0 + 1.8); maxSpeed = v; } } // (with men behind him on the rungs he does not stop to fight at the top: he fights his way off it)
    }
    if (this.ways && a.in && !a.crew && a.ladder == null && !(this.streets && (axe || lined || (engaging && (gx - a.x) ** 2 + (gz - a.z) ** 2 < 2.3)))) { const w = this.street(a, gx, gz); if (w) { gx = w.x; gz = w.z; if (!engaging || Math.hypot(t.x - a.x, t.z - a.z) > 3) face = Math.atan2(gx - a.x, gz - a.z); if (order === 'charge') maxSpeed = Math.max(maxSpeed, st.speed * 0.9); } } // (round the houses)
    if (this.streets && a.in && a.team !== this.home && a.ladder == null && !axe) maxSpeed = this.streets.file(a, gx, gz, maxSpeed);
    a.roof = !!this.rampart && !engaging && this.roofed(a, u.order === 'wall' && a.slot >= u.cols);
    if (a.roof) maxSpeed = Math.min(maxSpeed, this.rampart.stone ? ROOF.pace : ROOF.pace * 1.4);
    // walking a ladder up: hands on its rails, in towards its foot as it rises
    if (a.raise != null) { const w = this.raiseAt(a); gx = w.x; gz = w.z; maxSpeed = 3.6; face = this.town.side > 0 ? 0 : Math.PI; }
    // a man with a ladder on his arm keeps in line with it
    a.carry = false;
    if (a.bear != null) { const l = this.rampart.lanes[a.bear], back = l.b0 === a ? 0 : this.rampart.ladder * 0.55; if (l.grip && Math.hypot(l.fx - Math.sin(l.yaw) * back - a.x, l.fz - Math.cos(l.yaw) * back - a.z) < 1.2) { a.carry = true; face = l.yaw; } }
    if (a.bear != null) maxSpeed = Math.min(maxSpeed, 3.2); // a ladder is not run with
    if (a.crew && a.station) face = this.town.side > 0 ? 0 : Math.PI; // shoulder to the engine
    if (a.climb > 0) face = this.town.side > 0 ? 0 : Math.PI; // a man on a ladder faces it, going up or coming down
    this.move(a, gx, gz, maxSpeed, face, dt, engaging ? 0.25 : 0.12);
    // hands on the bar: he goes exactly with the engine
    let atBar = false;
    if (a.crew && a.station) { const dx = gx - a.x, dz = gz - a.z; if (dx * dx + dz * dz < 0.36) { atBar = true; const k = Math.min(1, dt * 9); a.x += dx * k; a.z += dz * k; } }

    if (a.raise != null) { const dx = gx - a.x, dz = gz - a.z; if (dx * dx + dz * dz < 1.4) { const k = Math.min(1, dt * 6); a.x += dx * k; a.z += dz * k; } }

    // --- animation ---
    if (a.state === 'idle') {
      const v = a.speed;
      if (atBar) {
        const E = a.crew, go = E.v > 0.12;
        this.setAnim(a, go ? 'push' : 'swing', go ? a.seed * 1.2 : 0.5);
        a.animT = go ? a.animT + (dt * E.v) / 1.25 : (E.swing + 1) / 2;
        return;
      }
      if (a.raise != null) { this.setAnim(a, a.foots ? 'heave' : 'raise', a.animT); a.animT += dt * (a.foots ? 0.5 : clamp(v / 1.2, 0.2, 1.6)); return; }
      if (a.heaveT > this.time && v < 0.6) { this.setAnim(a, 'heave', a.seed * 0.2); a.animT += dt; return; }
      if (a.porter != null && v < 0.7 && Math.cos(a.yaw - this.walls.out) > 0.6) { this.setAnim(a, 'heave', a.seed * 0.2); a.animT += dt; return; }
      if (a.roof && v < 3) this.setAnim(a, v > 0.3 ? 'roofWalk' : 'roof', a.animT);
      else if (u.order === 'wall' && !engaging) this.setAnim(a, v > 0.25 ? 'creep' : 'crouch', a.animT);
      else if (a.climb > 0 && !a.span) this.setAnim(a, 'climb', a.climbT);
      else if (v > (a.anim === 'sprint' ? 3.4 : 3.8)) this.setAnim(a, 'sprint', a.animT); // (once he has broken into a run, or stood still, it takes a little more to change his mind)
      else if (v > (a.anim === 'jog' || a.anim === 'sprint' ? 1.7 : 2)) this.setAnim(a, 'jog', a.animT);
      else if (v > (a.anim === 'walk' || a.anim === 'jog' ? 0.2 : 0.42)) this.setAnim(a, 'walk', a.animT);
      else this.setAnim(a, st.bow && !(t && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < 14) ? 'stand' : t || (u.enemyDist < 30 && a.slot < u.cols * 2) ? 'guard' : a.slot < u.cols ? 'ready' : 'stand', a.animT);
      const info = this.T[a.anim], back = L && a.anim === 'walk' && a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw) < -0.15;
      if (back) { a.animT -= dt * clamp(v / info.speed, 0.5, 1.5); if (a.animT < 0) a.animT += info.duration || 1; }
      else if (a.anim === 'climb') a.animT = a.climbT; // hand over hand: the stride follows the height
      else a.animT += dt * (info && info.speed ? clamp(v / info.speed, 0.5, 1.5) : 1);
    }
  }

  flee(a, dt) {
    // away from the enemy, towards the side the unit came from
    const dir = a.team === TEAM.ROME ? -1 : 1;
    if (this.pursuit.yields(a, dt)) return;
    if (a.state !== 'idle') { this.advanceState(a, dt); if (a.dead) return; }
    let gx = a.x + (a.seed - 0.5) * 30, gz = a.z + dir * 40;
    // men running for a walled town make for its gate
    const t = this.town, home = a.unit?.refuge;
    if (home) { // off the wall, to where they are to make a stand; and there he turns about and gets his breath
      const near = Math.hypot(home.x - a.x, home.z - a.z) < 3.5 + 3 * a.seed; if (near) { this.move(a, a.x, a.z, 1, this.walls.out, dt, 0.2); if (a.state === 'idle') { this.setAnim(a, 'guard', a.animT); a.animT += dt; } return; }
      gx = home.x + (a.seed - 0.5) * 7; gz = home.z + ((a.seed * 7.13) % 1 - 0.5) * 4;
    }
    if (this.rampart) {
      const g = this.route(a, gx, gz); gx = g.x; gz = g.z;
      if (a.team === this.home && !a.in && a.via < 0) { gx = a.x + (a.x < 0 ? -40 : 40); gz = a.z; } // the gate has been shut on him: along the wall, and away
      else if (this.ways && a.in) { if (a.team === this.home && !home) { gx = clamp(a.flight ??= a.x * 0.8 + (a.seed - 0.5) * 34, -96, 96); gz = t.front + t.side * 80; } const w = this.street(a, gx, gz); if (w) { gx = w.x; gz = w.z; } } // and off through the streets
    }
    else if (t && t.walled && t.side === dir && (t.front - a.z) * dir > -6) { gx = clamp(a.x, -t.gate + 1.3, t.gate - 1.3); gz = t.front + dir * 8; }
    if (a.mounted) { this.ride(a, gx, gz, a.st.speed, a.yaw, dt, 0.5); this.gait(a, dt); if (a.state === 'idle') this.setAnim(a, 'stand', a.animT); }
    else {
      this.move(a, gx, gz, a.st.speed * (1.02 - Math.min(1, (a.ranFor || 0) / 14) * 0.26 * ((a.seed * 7.13) % 1)), /* (some have more wind left than others) */ Math.atan2(gx - a.x, gz - a.z), dt, 0.1);
      if (a.state === 'idle') { this.setAnim(a, 'sprint', a.animT); a.animT += dt * clamp(a.speed / this.T.sprint.speed, 0.5, 1.5); }
    }
    if (Math.abs(a.z) > 150 || Math.abs(a.x) > 150) a.gone = true;
  }

  /** The next place for him to make for on his way to (gx, gz) through the streets of the town, or null if there is nothing between. */
  street(a, gx, gz) {
    const W = this.ways, o = a.way || (a.way = { x: 0, z: 0, gx: 0, gz: 0, t: 0, on: false });
    if (this.time < o.t && (gx - o.gx) ** 2 + (gz - o.gz) ** 2 < 4 && !(o.on && (o.x - a.x) ** 2 + (o.z - a.z) ** 2 < 0.8)) return o.on ? o : null;
    if (this.wayAt !== this.tick) { this.wayAt = this.tick; this.wayLeft = 2; } // (working out the way to a new place takes a while: no more than two in one step)
    const made = W.made, r = W.next(a.x, a.z, gx, gz, this.wayLeft > 0, o); this.wayLeft -= W.made - made;
    o.on = r === true; o.gx = gx; o.gz = gz; o.t = this.time + (r === null ? 0.05 : 0.35 + 0.3 * a.seed); return o.on ? o : null;
  }
  /** Nobody walks through a house. A man who runs up against one goes along its wall, towards whichever end is nearer his way. */
  houseEdge(a, dt = 0) {
    if (a.climb > 0 || a.gone) return;
    for (const b of this.houses.by(a.x, a.z)) {
      const o = outOf(b, a.x, a.z, a.mounted || a.r === undefined ? 0.75 : a.r); if (!o) continue;
      a.x = o.x; a.z = o.z;
      const horse = a.mounted || a.r === undefined, vx = horse ? Math.sin(a.yaw) * a.speed : a.vx, vz = horse ? Math.cos(a.yaw) * a.speed : a.vz, vn = vx * o.nx + vz * o.nz;
      if (vn >= 0) continue;
      if (!horse) { a.vx -= vn * o.nx; a.vz -= vn * o.nz; }
      if (a.isPlayer) { if (horse && -vn > Math.abs(a.speed) * 0.5) a.speed *= Math.max(0, 1 - 4 * dt); continue; }
      if (b.bar && !horse && !a.routing && this.streets?.held) continue; // (up against a barricade with men behind it he stays where he is, and does not shove along it through the rest)
      // square on to a wall he would stand and tread the ground: he picks an end of it, and keeps to that until he is round
      const tx = -o.nz, tz = o.nx, along = vx * tx + vz * tz;
      if (a.skirt !== b) { a.skirt = b; const w = Math.abs(along) > 0.8 ? along : (a.x - b.x) * tx + (a.z - b.z) * tz; a.skirtDir = w >= 0 ? 1 : -1; a.snagT = 0; a.snagX = a.x; a.snagZ = a.z; }
      // somebody is standing in the way: if he has got nowhere for a while he tries the other end
      if ((a.snagT += dt) > 1.5) { if (Math.hypot(a.x - a.snagX, a.z - a.snagZ) < 0.6) a.skirtDir = -a.skirtDir; a.snagT = 0; a.snagX = a.x; a.snagZ = a.z; }
      if (horse) { a.yaw = wrap(a.yaw + clamp(wrap(Math.atan2(tx * a.skirtDir, tz * a.skirtDir) - a.yaw), -5 * dt, 5 * dt)); }
      const more = Math.max(0, 2.6 - along * a.skirtDir) * dt;
      a.x += tx * a.skirtDir * more; a.z += tz * a.skirtDir * more;
    }
  }

  /** A town's wall stops everyone except at the gate; its own men are safe once they are inside. */
  townEdge(a, dt = 0) {
    const t = this.town, d = (a.z - t.front) * t.side, R = this.rampart;
    if (R) return this.wallEdge(a, d, dt);
    if (a.routing && !a.isPlayer && d > (t.walled ? 4 : 12) && a.team === (t.side > 0 ? TEAM.GAUL : TEAM.ROME)) { a.gone = true; return; }
    if (t.walled && d > -0.9 && d < 2 && Math.abs(a.x) > t.gate - 0.4) { a.z = t.front - t.side * 0.9; a.vz = 0; }
  }

  /**
   * A wall under storm. Its outer face stops everyone, in either direction, except where it is open
   * (a broken gate, a breach) and where the attackers have a ladder up; a man on a ladder goes up
   * or down it at a climbing pace and cannot step off sideways. Towers have to be gone round.
   */
  wallEdge(a, d, dt) {
    const t = this.town, R = this.rampart, lip = R.d0 + (R.stone ? 0.75 : 0.4);
    if (a.in === undefined) a.in = d >= R.d0;
    if (a.routing && !a.isPlayer && a.team === this.home && d > (this.ways ? 66 : R.inside + 4) && !a.unit?.refuge) { a.gone = true; return; }
    const was = a.in;
    if (R.engines.length && a.ladder == null) d = this.engineEdge(a, d, dt);
    if (a.ladder != null) {
      const l = R.lanes[a.ladder], foot = l.foot, pace = l.tower && a.span ? 1.7 : l.pace; // (level going, once he is on a tower's upper floor)
      l.n++; if (!a.in && d - foot < l.low) l.low = d - foot; if (!a.in && d - foot > l.high) l.high = d - foot;
      a.x = clamp(a.x, l.x - 0.25, l.x + 0.25);
      if (a.pd !== undefined && dt) d = clamp(d, a.pd - pace * dt, a.pd + pace * dt);
      const down = (o) => o.routing || (o.descend && o.pd < R.d0 - 0.05); // (on his way back down, and not merely in two minds at the top)
      if (!down(a) && !a.isPlayer) for (const o of l.men) if (o !== a && !down(o)) { if (o.pd > a.pd && d > o.pd - FILE) d = Math.max(a.pd, o.pd - FILE); else if (o.pd < a.pd && d < a.pd && d < o.pd + FILE) d = Math.min(a.pd, o.pd + FILE); } // (up behind the man in front, not through him; nor driven back down through the one behind)
      l.next.push(a);
      a.span = !!l.tower && d > foot + l.run;
      if (d <= foot) { a.ladder = null; a.climb = 0; a.in = false; }
      else if (d >= lip) { a.ladder = null; a.climb = 0; a.in = true; a.span = false; }
      else { a.in = d >= R.d0; a.climb = a.in ? 0 : ladderHeight(R, l, d); a.climbT = climbTime(R, a.climb); if (a.climb > 0 && a.st.spear && !a.bearer) a.sword = true; /* (nobody climbs with a spear in his fist) */ a.wallYaw = t.side > 0 ? 0 : Math.PI; const v = Math.hypot(a.vx, a.vz); if (v > pace * 2.5) { a.vx *= (pace * 2.5) / v; a.vz *= (pace * 2.5) / v; } a.speed = Math.min(a.speed, 1.1); }
    } else if (gapAt(R, a.x, a.r * 0.5)) { a.in = d >= R.d0; a.climb = 0; }
    else {
      a.climb = 0;
      // may he get onto a ladder here? From its foot going up; from the wall top, only when he means to go down
      let on = -1;
      if (!a.mounted && (a.team !== this.home || a.isPlayer)) for (let i = 0; i < R.lanes.length; i++) { const l = R.lanes[i]; if (l.up && Math.abs(a.x - l.x) < (l.tower ? 0.66 : 0.5)) on = i; }
      // (a ladder takes only so many at once, and nobody starts up on the heels of the man in front)
      const room = on >= 0 && (a.isPlayer || (R.lanes[on].was < R.lanes[on].cap && R.lanes[on].wasLow > 0.6)), foot = on >= 0 ? R.lanes[on].foot : 0;
      if (room && !a.in && !a.goDown && d >= foot - 0.05 && d < foot + 0.45) { a.ladder = on; R.lanes[on].was++; R.lanes[on].wasLow = 0; }
      else if (room && a.in && d < lip + 0.05 && (a.isPlayer ? a.team !== this.home || a.goDown : a.descend)) { a.ladder = on; R.lanes[on].was++; }
      else if (!a.in && d > R.d0 - a.r - 0.15) { d = R.d0 - a.r - 0.15; if (a.vz * t.side > 0) a.vz = 0; }
      else if (a.in && d < lip) { d = lip; if (a.vz * t.side < 0) a.vz = 0; }
    }
    if (a.in !== was) a.via = undefined;
    if (a.in || a.climb > 0 || a.ladder != null) a.roof = false;
    // a tower stands across the walkway: round the back of it
    if (a.in) for (const b of R.blocks) { const ax = Math.abs(a.x - b.x); if (ax < b.hw && d < b.d) { if (b.d - d < b.hw - ax || a.ladder != null) d = b.d; else a.x = b.x + (a.x < b.x ? -b.hw : b.hw); } }
    a.pd = d; a.z = t.front + d * t.side;
  }

  /** Nobody walks through a ram or a siege tower, except its own crew, and those going in at the back of a tower that has reached the wall. */
  engineEdge(a, d, dt) {
    const E = engineAt(this.rampart, a.x, d, a.r);
    if (!E || a.crew === E || a.work?.E === E || a.piece) return d;
    const back = E.d - E.hl - a.r, ax = Math.abs(a.x - E.x);
    if (E.kind === 'tower' && E.done && !E.burning && ax < 1.7 && d > E.d - E.hl + 0.4) { a.x = E.x + (a.x < E.x ? -1.29 : 1.29); return d; } // inside it, its walls keep him in
    const front = E.d + E.hl + a.r, sign = a.x < E.x ? -1 : 1;
    if (ax < E.hw && (d - back < 0.7 || front - d < 0.7)) {
      // stopped by its back or its front: along that to the nearer corner and round it
      const fore = front - d < 0.7;
      if ((fore ? -a.vz : a.vz) * this.town.side > 0) a.vz = 0;
      if (E.kind === 'ram' || !E.done) a.x += sign * dt * 1.6;
      return fore ? front : back;
    }
    a.x += sign * Math.min(E.hw + a.r - ax, dt ? dt * 4 : 9); // shouldered aside
    return d;
  }

  /**
   * Where a man must go next to reach (gx, gz) when the wall lies between: the foot of a ladder
   * and up it, or through an opening. The garrison does not leave its wall. Returns { x, z, via }.
   */
  route(a, gx, gz) {
    const R = this.rampart, t = this.town, o = this._route || (this._route = { x: 0, z: 0, via: false });
    o.x = gx; o.z = gz; o.via = false; a.descend = false;
    const Z = (d) => t.front + d * t.side;
    const gin = this.depth(gz) >= R.d0, ain = !!a.in, da = this.depth(a.z);
    if (a.crew && !a.routing) {
      // his place at the engine, a little ahead of where it is so that he leans into it as it goes
      const E = a.crew, s = E.stations[a.post], x = E.x + s[0], d = Math.min(E.d + s[1], R.d0 - a.r - 0.2);
      a.station = Math.hypot(a.x - x, da - d) < 1.5;
      o.via = true; o.x = x; o.z = Z(d);
      return o;
    }
    if (a.bear != null && !ain && R.lanes[a.bear].b0?.isPlayer) { const l = R.lanes[a.bear], back = R.ladder * 0.55; o.via = true; o.x = l.fx - Math.sin(l.yaw) * back; o.z = l.fz - Math.cos(l.yaw) * back; return o; }
    if (gin === ain) {
      // along the wall, a tower is gone round by the back
      if (ain) for (const k of R.blocks) {
        const way = Math.sign(gx - a.x) || 1, near = (k.x - a.x) * way - k.hw; // how far off its side is
        if (Math.abs(gx - a.x) < 0.8 || near > 2.2 || near < -2 * k.hw - 0.4 || (gx - k.x) * way < -k.hw - 0.3) continue;
        const clear = k.d + a.r + 0.35;
        if (da < clear) { o.via = true; o.z = Z(clear + 0.4); o.x = near > -0.2 ? a.x + way * Math.max(0, near - a.r - 0.2) : gx; }
        else if (this.depth(gz) < clear) { o.via = true; o.z = Z(clear + 0.4); }
      }
      return o;
    }
    if (a.team === this.home && ain && !(this.walls.sally && GATE.SALLY.has(a.unit?.order))) { o.z = Z(R.d0 + 0.8); return o; } // (unless the gate has been opened for them, and they have been told to go)
    const nL = R.lanes.length;
    if (a.bear != null) {
      // carrying a ladder: its foot end goes to the mark below the wall, the man at the other end keeps his place along it
      const l = R.lanes[a.bear], lead = l.b0 === a, back = lead ? 0 : R.ladder * 0.55;
      o.via = true; a.via = a.bear;
      if (lead && l.grip) { o.x = l.x; o.z = Z(R.d0 - R.run - 0.6); }
      else { o.x = l.fx - Math.sin(l.yaw) * back; o.z = l.fz - Math.cos(l.yaw) * back; }
      return o;
    }
    if (a.via === undefined || this.time > a.viaT) {
      let best = -1, bc = 1e9; const ajar = R.gaps[0].open && !R.camp; // (with the gate down, few care to wait their turn at a ladder)
      if (!a.mounted && a.team !== this.home) for (let i = 0; i < nL; i++) {
        const l = R.lanes[i];
        if (!l.has || (ain && !l.up)) continue;
        const c = Math.abs(a.x - l.x) + 0.4 * Math.abs(gx - l.x) + (l.up ? 0 : 5) + R.load[i] * (l.tower ? 1.1 : ajar ? TUNE.queue : 1.6) - (l.tower ? 8 : 0) - (a.via === i ? 4 : 0);
        if (c < bc) { bc = c; best = i; }
      }
      for (let j = 0; j < R.gaps.length; j++) {
        const g = R.gaps[j];
        if (!g.open) continue;
        const c = Math.abs(a.x - g.x) + 0.4 * Math.abs(gx - g.x) + R.load[nL + j] * 0.25 - 4 - (a.via === nL + j ? 4 : 0);
        if (c < bc) { bc = c; best = nL + j; }
      }
      a.via = best; a.viaT = this.time + 2.5 + a.seed * 2;
    }
    o.via = true;
    if (a.via < 0) { o.x = a.x; o.z = a.z; return o; } // no way across: stay put
    if (a.via < nL) {
      const l = R.lanes[a.via], foot = l.foot, dx = Math.abs(a.x - l.x);
      o.x = l.x;
      if (!ain) {
        // the next man up goes to the foot and on; the rest wait their turn behind him
        const k = a.isPlayer ? 0 : (a.q ?? 8) + (l.up ? 0 : 1);
        if (a.ladder != null) o.z = Z(R.d0 + 1.6); // on it: up and over
        else if (k === 0) o.z = l.up && dx < 0.5 && da > foot - 1.3 ? Z(foot + 0.2) : Z(foot - 0.6); // onto the bottom rung when there is room (not on past it, under the ladder)
        else if (l.tower) { const s = R.lanes.some((q) => q.tower && q !== l && Math.abs(q.x - l.x) < 2 && q.x < l.x) ? 1 : -1; o.x = l.x + s * ((k - 1) % 2) * 1.05; o.z = Z(foot - 0.75 - Math.min(16, Math.ceil(k / 2)) * 1.05); } // (two ladders stand side by side in it, each with a file of its own)
        else if (k <= 4) { o.x = l.x + (k % 2 ? -0.5 : 0.5); o.z = Z(foot - 0.75 - Math.ceil(k / 2) * 0.95); }
        else { const j = k - 5, row = Math.floor(j / 4), q = (a.seed * 9.7) % 1; o.x = l.x + ((j % 4) - 1.5) * TUNE.file + (row % 2) * 0.55 + (q - 0.5) * 0.5; o.z = Z(foot - 3.9 - Math.min(12, row) * TUNE.row - a.seed * 0.5); } // farther back they stand four abreast, with room to lift a shield
      }
      else { a.descend = true; o.z = dx < 0.35 && da < R.d0 + 1.4 ? Z(foot - 3) : Z(R.d0 + 0.9); }
    } else {
      const g = R.gaps[a.via - nL];
      let x = g.x + clamp(a.x - g.x, -(g.half - 1), g.half - 1);
      if (g.gate && g.ram) x = g.x + (a.x < g.x ? -1 : 1) * clamp(Math.abs(a.x - g.x), 2.2, 2.7); // past the ram, which stands where it broke through
      o.x = x;
      if (Math.abs(a.x - x) < 0.8) o.z = Z(ain ? R.d0 - 5 : R.inside + 1); else o.z = Z(ain ? R.d0 + 2.5 : R.d0 - 2.5);
    }
    return o;
  }

  /** Is he outside a wall that has men on it, near enough to want his shield over his head, with a hand free to hold it there? */
  roofed(a, tight = false) {
    if (!this.manned || a.in || a.climb > 0 || a.ladder != null || a.mounted || a.team === this.home || a.st.bow || a.bearer || a.routing || a.bear != null || a.crew || a.raise != null || a.work) return false;
    const d = this.rampart.d0 - this.depth(a.z);
    return d >= 0 && d < (tight ? ROOF.tight : ROOF.near);
  }
  /** Where a man raising a ladder should be: at its foot, holding it down, or under it where it is as high as his hands, walking it up. */
  raiseAt(a) {
    const o = this._raise || (this._raise = { x: 0, z: 0 }), R = this.rampart, l = R.lanes[a.raise], e = l.k * l.k * (3 - 2 * l.k), flat = 0.04 - Math.PI / 2, up = Math.PI / 2 + flat + (Math.atan2(R.run, R.H) - flat) * e;
    const back = up > 1.35 ? 0.5 : clamp(1.95 / Math.tan(up), 0.5, R.ladder * 0.62);
    o.x = l.fx + (a.foots ? 0.5 : -0.62 * (1 - clamp((back - 0.5) / 1.6, 0, 1))); o.z = l.fz - this.town.side * (a.foots ? 0.35 : back); return o;
  }
  /** The storm as a whole: ladders carried up and raised, who has got in, the garrison turning on them, the gate opened from within. */
  stormStep(dt) {
    const R = this.rampart, t = this.town, foot = R.d0 - R.run, L = R.ladder, wallYaw = t.side > 0 ? 0 : Math.PI;
    const Z = (d) => t.front + d * t.side;
    if (R.engines.length) this.engineStep(dt);
    if (R.scorpions.length) this.scorpionStep(dt);
    for (let i = 0; i < R.lanes.length; i++) {
      const l = R.lanes[i];
      const men = l.men; l.men = l.next; l.next = men; men.length = 0;
      l.was = l.n; l.wasLow = l.low; l.wasHigh = l.high || 0; l.n = 0; l.low = 9; l.high = 0; // who was on it a moment ago
      if (l.tower) continue;
      if (l.up) {
        // planted: its foot settles on the mark and it swings square to the wall as it goes up
        const e = Math.min(1, dt * 6);
        l.k = Math.min(1, l.k + dt / (R.stone ? RAISE : RAISE * 0.65)); if (l.k >= 1 && l.r) { for (const b of l.r) if (b && b.raise === i) b.raise = null; l.r = null; } l.fx += (l.x - l.fx) * e; l.fz += (Z(foot) - l.fz) * e; l.yaw += wrap(wallYaw - l.yaw) * e; l.lift = Math.max(0, l.lift - dt * 3);
        this.shoveStep(l, i, dt);
        continue;
      }
      if (l.r) { for (const b of l.r) if (b && b.raise === i) b.raise = null; l.r = null; }
      if (l.k > 0) { l.k = Math.max(0, l.k - dt / 0.8); continue; } // going over backwards
      if (l.rest > 0) { l.rest -= dt; continue; } // it takes them a while to sort themselves out and get hold of it again
      if (!l.placed) continue;
      const ok = (a) => a && !a.dead && !a.gone && !a.routing && !a.in && a.bear === i;
      if (!ok(l.b1)) { if (l.b1 && l.b1.bear === i) l.b1.bear = null; l.b1 = null; }
      if (!ok(l.b0)) { if (l.b0 && l.b0.bear === i) l.b0.bear = null; l.b0 = l.b1; l.b1 = null; l.grip = false; } // the other man must come forward and take it up
      const a = l.b0;
      if (a) {
        if (!l.grip && Math.hypot(a.x - l.fx, a.z - l.fz) < 1.1) l.grip = true;
        if (l.grip) {
          // the foot end goes with the leading man and the rest trails after him
          const rx = l.fx - Math.sin(l.yaw) * L, rz = l.fz - Math.cos(l.yaw) * L, dx = a.x - rx, dz = a.z - rz;
          l.fx = a.x; l.fz = a.z;
          if (dx * dx + dz * dz > 0.04) l.yaw = Math.atan2(dx, dz);
        }
      }
      l.lift += clamp((l.grip ? 1 : 0) - l.lift, -dt * 2.5, dt * 2.5);
      // at the mark, with a second man there to help, it goes up
      let n = 0;
      if (l.grip && Math.hypot(l.fx - l.x, l.fz - Z(foot - 0.6)) < 1.4) this.near(l.x, Z(foot - 0.8), 2.8, (b) => { if (b.team !== this.home && !b.mounted && !b.routing && !b.dead) n++; });
      if (n >= 2 || (n && a?.isPlayer)) {
        l.t += n >= 2 ? dt : dt * 0.5;
        if (l.t > 1.6) { l.up = true; l.r = [l.b0, l.b1].map((b, k) => { if (!b) return null; b.bear = null; if (b.isPlayer) return null; b.raise = i; b.foots = k === 0; return b; }); l.b0 = l.b1 = null; this.events.push({ type: 'ladder', lane: l, x: l.x, z: Z(foot), team: this.home === TEAM.GAUL ? TEAM.ROME : TEAM.GAUL }); }
      } else l.t = Math.max(0, l.t - dt * 0.5);
    }
    this.stormT -= dt;
    if (this.stormT > 0) return;
    this.stormT = 0.4;
    const I = this.inside; I.n = 0; I.x = 0; I.d = 0;
    let atGate = 0, guard = 0, manned = 0;
    R.load.fill(0);
    const free = [], lines = this._lines || (this._lines = R.lanes.map(() => []));
    for (const q of lines) q.length = 0;
    for (const a of this.agents) {
      if (a.dead || a.gone || a.routing) continue;
      const d = this.depth(a.z);
      if (a.team === this.home) { if (d >= R.d0 && d < R.d1 + 1) manned++; if (Math.abs(a.x) < 10 && d > R.d0 && d < R.inside + 8) guard++; continue; }
      if (a.via >= 0 && !a.in) R.load[a.via]++;
      if (a.in) { I.n++; I.x += a.x; I.d += d; if (Math.abs(a.x) < 10 && d < R.inside + 8) atGate++; }
      else if (!a.mounted && !a.isPlayer && a.ladder == null) {
        if (a.crew) continue;
        if (a.bear == null && !a.st.bow && !a.bearer) free.push(a);
        if (a.via >= 0 && a.via < R.lanes.length && a.bear == null) { a.qd = Math.hypot(a.x - R.lanes[a.via].x, d - R.lanes[a.via].foot) - (a.q === 0 ? 1.2 : 0); lines[a.via].push(a); }
      }
    }
    this.manned = manned; this.pitchStep(lines); this.walls?.keepHeads();
    // the file at each ladder's foot: nearest first, and the man at its head keeps his place
    for (const q of lines) { q.sort((a, b) => a.qd - b.qd); for (let k = 0; k < q.length; k++) q[k].q = k; }
    // hands for the engines first, then ladders: one for every seven or so of the foot, the lanes nearest the gate first; and hands to carry each
    if (this.ladders === undefined && free.length) { this.ladders = clamp(Math.floor(free.length / 7), 2, R.ladders); for (const E of R.engines) E.want = clamp(Math.floor(free.length * 0.16), 4, E.need); }
    const nearest = (x, z, within, calm = false) => { let best = null, bd = within * within; for (const a of free) { if (a.bear != null || a.crew || (calm && a.target && !a.target.in && (a.target.x - a.x) ** 2 + (a.target.z - a.z) ** 2 < 30)) continue; const d2 = (a.x - x) ** 2 + (a.z - z) ** 2; if (d2 < bd) { bd = d2; best = a; } } return best; };
    for (const E of R.engines) {
      if (E.done) continue;
      for (let k = 0; k < E.want; k++) {
        if (E.crew[k] || (E.mate && E.kind === 'tower' && k === HAND.tower.post)) continue;
        const s = E.stations[k], a = nearest(E.x + s[0], Z(E.d + s[1]), 70, true);
        if (!a) break;
        // (men told to hold where they are do not go and push; the engine waits for the order to go in)
        if (!E.mate && a.unit.order !== 'advance' && a.unit.order !== 'charge') break;
        a.crew = E; a.post = k; a.station = false; E.crew[k] = a;
      }
    }
    for (let i = 0; i < (this.ladders || 0); i++) {
      const l = R.lanes[i];
      if (l.up) continue;
      l.has = true;
      if (!l.placed) {
        // it starts in the hands of the men who will be first to its mark
        const a = nearest(l.x, Z(foot), 400);
        if (!a) continue;
        l.placed = true; l.grip = true; l.fx = a.x; l.fz = a.z; l.yaw = wallYaw; l.lift = 1; l.b0 = a; a.bear = i;
      }
      if (!l.b0) { const a = nearest(l.fx, l.fz, 60); if (a) { l.b0 = a; a.bear = i; l.grip = false; } }
      if (l.b0 && !l.b1) { const a = nearest(l.fx - Math.sin(l.yaw) * L * 0.55, l.fz - Math.cos(l.yaw) * L * 0.55, 30); if (a) { l.b1 = a; a.bear = i; } }
    }
    if (I.n) { I.x /= I.n; I.d /= I.n; }
    if (I.n && !this.overWall) { this.overWall = true; this.events.push({ type: 'overwall', team: this.home, x: I.x, z: Z(I.d) }); }
    // the garrison's reserves, and the men on the wall nearest to it, go for whoever has got in; and the longer he has been in, the
    // further off they come from, until nobody is left standing on a stretch that no one is attacking while the town falls
    if (I.n >= 5) this.inSince ??= this.time; else this.inSince = null;
    this.walls?.settle();
    const call = 46 + 2.2 * Math.max(0, this.time - (this.inSince ?? this.time) - 15);
    const ram = I.n >= 5 && !R.gaps[0].ours && R.engines.some((E) => E.kind === 'ram' && !E.burnt && (E.at || E.done));
    if (I.n >= 5) for (const u of this.units) {
      if (u.team !== this.home || !u.garrison || u.routed || u.bow || u.order === 'charge' || !u.auto) continue;
      if (this.depth(u.anchor.z) > R.inside && (ram ? atGate < 4 && I.n < TUNE.reserve * 4 : I.n < TUNE.reserve)) continue; // (those kept back in the street stay there: with a ram at the gate, for whoever comes in by it)
      if (Math.hypot(u.cx - I.x, this.depth(u.cz) - I.d) < call) u.order = 'charge';
    }
    // attackers who hold the gateway from inside throw the gate open
    const gate = R.gaps[0];
    if (!gate.open) {
      this.gateT = atGate >= 4 && guard <= 1 ? this.gateT + 1 : 0;
      if (this.gateT >= 8) { gate.open = gate.want = true; gate.turn = 0; gate.ours = false; this.shed(); this.events.push({ type: 'gate', team: this.home, x: 0, z: Z(0) }); }
    }
  }

  /** The engines: pushed as fast as the hands on them allow; the ram beats on the gate, the tower drops its bridge. */
  engineStep(dt) {
    const R = this.rampart, t = this.town, Z = (d) => t.front + d * t.side, att = this.home === TEAM.GAUL ? TEAM.ROME : TEAM.GAUL;
    for (const E of R.engines) {
      if (E.burning) {
        E.burn += dt; E.v = 0; E.swing *= Math.max(0, 1 - dt * 2);
        if (E.burn > 14 && !E.burnt) { E.burnt = true; this.events.push({ type: 'burnt', kind: E.kind, team: att, x: E.x, z: Z(E.d) }); }
        continue;
      }
      // its crew beat out what fire they can
      if (E.heat > 0) E.heat = Math.max(0, E.heat - dt * (FIRE.dies + FIRE.beaten * E.hands));
      if (R.pots > 0 && (E.kind === 'tower' || !E.done) && E.d + E.hl > R.d0 - 11) {
        E.potT -= dt;
        if (E.potT <= 0) {
          E.potT = FIRE.every * (0.7 + 0.6 * this.rand());
          const up = this.agents.filter((a) => a.team === this.home && !a.dead && !a.gone && !a.routing && !a.isPlayer && a.in && !a.aloft && a.state === 'idle' && Math.abs(a.x - E.x) < 16 && a.y - this.heightAt(a.x, a.z) > 1);
          if (up.length) this.throwPot(up[Math.floor(this.rand() * up.length)], E);
        }
      }
      if (E.done) { if (E.kind === 'tower') E.bridge = Math.min(1, E.bridge + dt / 0.9); E.v = 0; E.swing *= Math.max(0, 1 - dt * 2); continue; }
      E.hands = 0;
      for (let k = 0; k < E.crew.length; k++) {
        const a = E.crew[k];
        if (!a) continue;
        const t = a.target, at = t && !t.in && !t.dead && (t.x - a.x) ** 2 + (t.z - a.z) ** 2 < SORTIE.lets ** 2; // (there is somebody at him with a sword: he lets go of the bar)
        if (at || a.dead || a.gone || a.routing || a.in || (!E.mate && a.unit.order !== 'advance' && a.unit.order !== 'charge')) { a.crew = null; a.station = false; E.crew[k] = null; }
        else if (a.station) E.hands++;
      }
      // the player at it is worth three: enough to start it by himself, and men come to help him whatever their orders are
      if (E.mate && E.mate.dead) this.leaveWork(E.mate);
      if (E.mate && E.mate.work?.E !== E) E.mate = null;
      if (E.mate && E.mate.station) E.hands = Math.min(E.want || E.need, E.hands + 3);
      const share = E.hands >= 3 ? Math.min(1, E.hands / (E.want || E.need)) : 0;
      const pace = E.at ? 0 : E.pace * share;
      E.v += clamp(pace - E.v, -dt * 1.5, dt * 0.6);
      if (!E.at) {
        if (E.v > 0.05 && !E.moved) { E.moved = true; this.events.push({ type: 'engine', kind: E.kind, team: att, x: E.x, z: Z(E.d) }); }
        E.d += E.v * dt; E.roll += E.v * dt;
        if (E.d >= E.stop) { E.d = E.stop; E.v = 0; E.at = true; E.t = 0; }
        continue;
      }
      if (E.kind === 'tower') {
        E.t += dt;
        if (E.t < 1.2) continue;
        for (const l of R.lanes) if (l.tower === E) { l.up = true; l.has = true; l.k = 1; }
        this.standDown(E);
        this.events.push({ type: 'bridge', team: att, x: E.x, z: Z(R.d0) });
        continue;
      }
      // the ram: drawn back slowly, let go, and home at the end of each beat
      const gate = R.gaps[0], was = E.t % 1;
      if (gate.open) { E.done = true; gate.ram = true; this.standDown(E); continue; } // (thrown open from inside in the meantime)
      if (share) E.t += (dt / RAM_BEAT) * (0.4 + 0.6 * share);
      const f = E.t % 1;
      E.swing = f < 0.72 ? -(f / 0.72) * (2 - f / 0.72) : -1 + 2 * ((f - 0.72) / 0.28) ** 2;
      if (f < was) {
        gate.hp -= E.hands * (0.85 + this.rand() * 0.3); this.lastContact = this.time;
        this.events.push({ type: 'ram', team: att, x: 0, z: Z(R.gateAt), left: Math.max(0, gate.hp) });
        if (gate.hp <= 0) {
          gate.open = gate.broken = gate.ram = true; this.shed(); this.standDown(E);
          this.events.push({ type: 'gate', team: this.home, broken: true, x: 0, z: Z(R.gateAt) });
        }
      }
      // whoever of the garrison is near the gate pitches stones down on it
      E.stoneT -= dt;
      if (E.stoneT <= 0) {
        E.stoneT = 0.8 + this.rand() * 1.0;
        const up = this.agents.filter((a) => a.team === this.home && !a.dead && !a.gone && !a.routing && !a.isPlayer && a.in && Math.abs(a.x) < 17 && a.y - this.heightAt(a.x, a.z) > 1);
        if (up.length) {
          const by = up[Math.floor(this.rand() * up.length)], x = (this.rand() - 0.5) * 4, d = R.d0 - 0.4 - this.rand() * 3.6, x0 = (this.rand() < 0.5 ? -1 : 1) * (R.gate + 0.6), T = Math.sqrt((2 * (R.H + 1.5)) / MISSILE.gravity);
          this.missiles.push({ stone: true, out: false, x: x0, y: this.heightAt(x0, Z(R.d0)) + R.H + 2, z: Z(R.d0 - 0.2), vx: (x - x0) / T, vy: 0.5, vz: ((d - R.d0 + 0.2) / T) * t.side, t: 0, T: T * 0.96, by, team: by.team, spin: this.rand() * 6 });
        }
      }
    }
  }
  /** Stones for the men about the ladders, from whoever stands idle above them. */
  pitchStep(lines) {
    if (this.time < (this.pitchT || 0)) return;
    this.pitchT = this.time + ROOF.every * (this.rampart.stone ? 1 : 4) * (0.6 + 0.8 * this.rand()); // (from a palisade there is hardly a drop to give them weight)
    const R = this.rampart, t = this.town, busy = R.lanes.filter((l, i) => !l.tower && l.placed && lines[i] && lines[i].length > 2);
    if (!busy.length) return;
    const l = busy[Math.floor(this.rand() * busy.length)]; let by = null, bd = 1e9;
    this.near(l.x, t.front + t.side * (R.d0 + 0.8), 3.4, (a, d2) => { if (a.team === this.home && a.in && !a.dead && !a.gone && !a.routing && !a.isPlayer && !a.aloft && !a.bearer && !a.st.bow && a.state === 'idle' && a.y - this.heightAt(a.x, a.z) > 1 && d2 < bd) { bd = d2; by = a; } });
    if (!by) return;
    const T = Math.sqrt((2 * (R.H + 1.2)) / MISSILE.gravity), z0 = t.front + t.side * (R.d0 - 0.2), x = l.x + (this.rand() - 0.5) * 2.4, out = R.run + 0.4 + this.rand() * 2.6;
    this.missiles.push({ stone: true, out: false, x: by.x, y: this.heightAt(by.x, z0) + R.H + 1.7, z: z0, vx: (x - by.x) / T, vy: 0.5, vz: (-(out - 0.2) / T) * t.side, t: 0, T: T * 0.96, by, team: by.team, spin: this.rand() * 6 });
    if (R.stone || this.rand() < 0.6) { by.heave = R.lanes.indexOf(l); by.heaveT = this.time + 0.35; by.heaveX = by.x - l.x; }
  }
  /** A pot of burning pitch, lobbed at an engine; not every one lands on it. */
  throwPot(a, E) {
    const R = this.rampart, t = this.town, miss = 0.8;
    R.pots--;
    a.aim = { pot: E, x: E.x + (this.rand() - 0.5) * 2 * (E.hw + miss), z: t.front + t.side * (E.d + (this.rand() - 0.5) * 2 * (E.hl + miss)), vx: 0, vz: 0 };
    a.state = 'attack'; a.kind = 'throw'; a.stateT = 0; a.struck = a.stopped = false; a.rate = 1; a.victim = null;
    this.setAnim(a, 'throw', 0);
  }
  /** Fire takes hold on an engine a little at a time; past a point nothing will put it out. */
  scorch(E, k) {
    if (E.burning) return;
    E.heat += k * this.weather.fire;
    if (E.heat < 1) return;
    const R = this.rampart, t = this.town, att = this.home === TEAM.GAUL ? TEAM.ROME : TEAM.GAUL;
    E.burning = true; E.heat = 1;
    if (E.kind === 'onager') { this.throwers.desert(E); this.events.push({ type: 'alight', kind: E.kind, team: att, x: E.x, z: E.z }); return; }
    this.standDown(E);
    if (E.kind === 'ram' && E.at) R.gaps[0].ram = true; // it stands burning in the gateway
    for (let i = 0; i < R.lanes.length; i++) {
      const l = R.lanes[i];
      if (l.tower !== E) continue;
      l.up = l.has = false; l.k = 0;
      for (const a of this.agents) if (!a.dead && !a.gone) { if (a.ladder === i) this.fall(a, a.climb, null); if (a.via === i) a.via = undefined; }
    }
    this.events.push({ type: 'alight', kind: E.kind, team: att, x: E.x, z: t.front + t.side * E.d });
  }
  /** A man comes off a ladder at height h. */
  fall(a, h, by) {
    a.ladder = null; a.climb = 0; a.span = false; a.via = undefined; a.in = false;
    if (h < 1) return;
    const dmg = (h / 5.6) * (45 + this.rand() * 80) * (a.isPlayer ? 0.6 : 1);
    a.hp -= dmg; if (a.unit) a.unit.shock += 0.4;
    if (a.hp <= 0) { a.climb = h; this.kill(a, by, 'rear', 'fall'); return; }
    a.drop = h; a.fallT = 0; a.state = 'hit'; a.stateT = 0; this.setAnim(a, 'hit', 0);
  }
  /**
   * Men at the head of a ladder put their hands to it and heave it off the wall, unless someone is near enough the top
   * to stop them, or has got over. The player does it alone, and faster, with E.
   */
  shoveStep(l, i, dt) {
    const R = this.rampart, t = this.town, p = this.player;
    if (l.k < 1) return;
    const pair = this._pair || (this._pair = []);
    let hands = 0, held = l.wasHigh > l.run * 0.72 || (!!p && !p.dead && p.team === this.home && p.ladder === i); // (or the player is going down it)
    if (!held) this.near(l.x, t.front + t.side * (R.d0 + 0.9), 1.9, (b) => { if (b.dead || b.gone || b.routing || !b.in) return; if (b.team !== this.home) held = true; else if (!b.isPlayer && !b.aloft && b.state !== 'hit' && b.state !== 'stagger') { if (hands < 2) pair[hands] = b; hands++; } });
    const mine = p && p.shove === l;
    if (mine && (held || p.dead || Math.abs(p.x - l.x) > 1.8)) { p.shove = null; if (held) this.events.push({ type: 'shove', refused: true }); }
    const rate = held ? 0 : (hands >= 2 ? 1 / (TUNE.shove * (R.stone ? 0.75 : 4)) : 0) * (p && !p.dead && p.team !== this.home && (p.ladder === i || p.work?.climb === i) ? 0.35 : 1) + (mine ? 1 / 1.1 : 0);
    // two of them put their shoulders to it
    if (!held && hands >= 2 && l.push > 0) { const f = pair[0].x <= pair[1].x ? -1 : 1; pair.forEach((b, k) => { b.heave = i; b.heaveT = this.time + 0.3; b.heaveX = 0.33 * (k ? -f : f); }); }
    l.push = rate ? (l.push || 0) + rate * dt : Math.max(0, (l.push || 0) - dt * 0.08);
    if (l.push < 1) return;
    l.push = 0; l.up = false; l.t = 0; l.grip = false; l.rest = 9 + this.rand() * 5;
    if (mine) p.shove = null;
    for (const a of this.agents) if (!a.dead && !a.gone && a.ladder === i) this.fall(a, a.climb, mine ? p : null);
    if (++this.thrown === THROWN.bear + 8) this.events.push({ type: 'weary', team: 1 - this.home });
    this.events.push({ type: 'shoved', team: this.home, mine, x: l.x, z: t.front + t.side * (R.d0 - R.run) });
  }
  /** The bolt-throwers on the gate towers: slow to wind, and a bolt goes through more than one man. */
  scorpionStep(dt) {
    const R = this.rampart, t = this.town, I = this.input, p = this.player;
    for (const s of R.scorpions) {
      s.kick = Math.max(0, s.kick - dt * 3);
      if (!s.crew) { s.crew = [null, null]; s.fill = 0; s.z = t.front + t.side * s.d; s.yaw = t.side > 0 ? Math.PI : 0; s.aimed = true; }
      const mine = s.by === p && p && !p.dead;
      let hands = mine ? 1 : 0;
      for (let k = 0; k < 2; k++) {
        const a = s.crew[k];
        if (a && (a.dead || a.gone || a.routing)) { if (a.routing && !a.dead) a.gone = true; a.aloft = a.toGun = null; s.crew[k] = null; s.fill = 9; } // (he has gone down the back of the tower and off through the streets)
        else if (a && a.aloft && !(a.rise < 1)) hands++;
      }
      if (s.fill > 0) s.fill -= dt; else if (!s.crew[0] || !s.crew[1]) this.manGun(s);
      if (!hands || s.bolts <= 0) { s.mark = null; continue; }
      s.t = Math.max(-1, s.t - dt * (hands > 1 ? 1 : 0.6));
      const y = this.heightAt(s.x, s.z) + s.y + 1;
      let tx, ty, tz, spread = 1.6;
      if (mine) {
        if (!I.mark) continue;
        tx = I.mark.x; tz = I.mark.z; ty = I.mark.y + 0.4; spread = 0.4; s.mark = null;
      } else {
        // the crew pick a mark while they wind: the thickest knot of men they can see
        if (s.mark && (s.mark.dead || s.mark.gone || s.mark.in)) s.mark = null;
        if (!s.mark && s.t < 1.5 && this.time > (s.look || 0)) {
          s.look = this.time + 0.5;
          let bs = 0;
          for (let k = 0; k < 14; k++) {
            const a = this.agents[Math.floor(this.rand() * this.agents.length)];
            if (a.team === this.home || a.dead || a.gone || a.routing || a.in || a.climb > 0 || (a.crew && a.crew.kind === 'ram')) continue;
            const d = Math.hypot(a.x - s.x, a.z - s.z);
            if (d < 15 || d > 78) continue;
            let n = 1; this.near(a.x, a.z, 1.8, (b) => { if (b.team !== this.home && !b.dead) n++; });
            if (n > bs) { bs = n; s.mark = a; }
          }
        }
        if (!s.mark) continue;
        const T = Math.hypot(s.mark.x - s.x, s.mark.z - s.z) / BOLT;
        tx = s.mark.x + (s.mark.vx || 0) * T; tz = s.mark.z + (s.mark.vz || 0) * T; ty = this.heightAt(tx, tz) + 1;
      }
      // it is swung round to its mark, and loosed when it bears
      const out = t.side > 0 ? Math.PI : 0, off = clamp(wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw), -1.7 * dt, 1.7 * dt);
      s.yaw = wrap(out + clamp(wrap(s.yaw + off - out), -1.5, 1.5));
      const far = Math.max(4, Math.hypot(tx - s.x, tz - s.z)), T0 = far / BOLT;
      s.pitch = Math.atan2(-(ty - y + 0.5 * MISSILE.gravity * T0 * T0) / T0, BOLT);
      const bears = Math.abs(wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw)) < 0.05;
      if (s.t > 0 || !bears || (mine && !I.attack)) continue;
      const sx = tx + (this.rand() - 0.5) * spread, sz = tz + (this.rand() - 0.5) * spread, T = Math.max(4, Math.hypot(sx - s.x, sz - s.z)) / BOLT;
      this.missiles.push({ bolt: true, struck: [], out: false, x: s.x, y, z: s.z, vx: (sx - s.x) / T, vy: (ty - y + 0.5 * MISSILE.gravity * T * T) / T, vz: (sz - s.z) / T, t: 0, T, by: mine ? p : null, team: this.home });
      s.kick = 1; s.bolts--; s.mark = null; s.t = mine ? 6 : 12 + this.rand() * 4;
      this.events.push({ type: 'bolt', team: this.home, mine, x: s.x, z: s.z });
    }
  }

  /** Finds men for the empty places at a bolt-thrower: at the start they are up there already, later they come from the wall by way of the back of the tower. */
  manGun(s) {
    const early = this.time < 1, z = this.town.front + this.town.side * GUN_FOOT;
    for (let k = 0; k < 2; k++) {
      if (s.crew[k]) continue;
      let best = null, bd = early ? 1e9 : 30 * 30, left = 0;
      for (const a of this.agents) {
        if (a.team !== this.home || a.dead || a.gone || a.routing || a.isPlayer || a.mounted || a.bearer || a.aloft || a.toGun || !a.in) continue;
        left++;
        if (a.st.bow || (!early && (a.target || a.state !== 'idle'))) continue;
        const d2 = (a.x - s.x) ** 2 + (a.z - z) ** 2;
        if (d2 < bd) { bd = d2; best = a; }
      }
      if (!best || left < 6) { s.fill = 3; return; }
      s.crew[k] = best; best.post = k;
      if (early) { best.aloft = s; best.slot = 900 + k; const w = this.gunPost(s, k); best.x = w.x; best.z = w.z; } else best.toGun = s;
    }
  }
  /** Where a bolt-thrower's men stand: 0 behind it at the windlass, 1 and 2 on either side of it. */
  gunPost(s, k) {
    const o = this._gun || (this._gun = { x: 0, z: 0 }), sn = Math.sin(s.yaw), c = Math.cos(s.yaw), back = k ? 0.75 : 1.57, side = k === 1 ? 1.0 : k === 2 ? -1.0 : 0;
    o.x = s.x - sn * back + c * side; o.z = s.z - c * back - sn * side;
    return o;
  }
  /** How high the ground is where the way up the back of a gate tower begins. */
  gunFoot(s) { const z = this.town.front + this.town.side * s.tower.back; return this.surface(s.x, z); }
  /** A man up on a gate tower with a bolt-thrower: he keeps his place about it as it turns, and works it. */
  tendGun(a, dt) {
    if (a.rise < 1 && !a.isPlayer) { // on the ladder at the back of the tower, facing it
      const s = a.aloft, h = this.heightAt(s.x, s.z) + s.y - this.gunFoot(s); a.rise += (dt * 1.15) / h;
      a.x = s.x; a.z = this.town.front + this.town.side * s.tower.back; a.vx = a.vz = 0; a.speed = 0; a.in = true; a.climb = 0; a.yaw = this.town.side > 0 ? Math.PI : 0;
      if (a.state !== 'idle') { this.advanceState(a, dt); return; }
      this.setAnim(a, 'climb', 0); a.animT = climbTime(this.rampart, Math.max(0, a.rise * h)); return;
    }
    const s = a.aloft, me = this.player, taken = !!me && !me.dead && (s.by === me || (me.perch === s.tower && !me.rung)), k = a.isPlayer || (a.post === 0 && !taken) ? 0 : a.post === 0 ? 2 : 1, w = this.gunPost(s, k);
    const dx = w.x - a.x, dz = w.z - a.z, d = Math.hypot(dx, dz), go = Math.min(1, (3 * dt) / (d || 1));
    a.x += dx * go; a.z += dz * go; a.vx = a.vz = 0; a.speed = 0; a.in = true; a.climb = 0;
    a.yaw = wrap(a.yaw + clamp(wrap(s.yaw - a.yaw), -5 * dt, 5 * dt));
    if (a.isPlayer) return;
    if (a.state !== 'idle') { this.advanceState(a, dt); return; }
    if (d > 0.3) { this.setAnim(a, 'walk', a.animT); a.animT += dt; }
    else if (k === 0) { this.setAnim(a, 'serve', 0); a.animT = s.t > 0.3 && s.bolts > 0 ? a.animT + dt : 0; }
    else { this.setAnim(a, 'guard', a.animT); a.animT += dt; }
  }
  /** To the bolt-thrower on the tower he is on, or away from it: he is still up there. */
  takeGun(p, s) {
    if (s) { p.perch = s.tower; p.rung = null; p.aloft = s; s.by = p; s.t = Math.min(s.t, 6); p.state = 'idle'; p.stateT = 0; p.shove = null; p.ladder = null; p.climb = 0; this.archer?.away(); const w = this.gunPost(s, 0); p.x = w.x; p.z = w.z; p.yaw = s.yaw; }
    else { p.aloft.by = null; p.aloft = null; p.vx = p.vz = 0; }
    p.mountWait = 0.4; this.events.push({ type: 'gun', up: !!s });
  }
  /** Burning pitch bursts: on an engine, or on the ground and whoever is by it. */
  burst(m, E) {
    if (E) this.scorch(E, FIRE.pot);
    this.events.push({ type: 'pot', x: m.x, y: m.y, z: m.z, hit: !!E });
    this.near(m.x, m.z, 1.6, (b) => {
      if (b.dead || b.team === m.team || b.in || ((b.crew || b.work?.E)?.kind === 'ram')) return;
      const dmg = (18 + this.rand() * 28) * (b.isPlayer ? 0.5 : 1);
      b.hp -= dmg; b.lastHitBy = m.by; if (b.unit) b.unit.shock += 0.35;
      this.events.push({ type: 'wound', a: m.by, b, dmg, side: 'front', kind: 'throw', missile: true });
      if (b.hp <= 0) this.kill(b, m.by, 'front', 'fire');
      else if (b.state !== 'attack' || b.isPlayer) { b.state = 'hit'; b.stateT = 0; this.setAnim(b, 'hit', 0); }
    });
  }
  /** Whatever stuck in the leaves of the gate goes when they do. */
  shed() { const R = this.rampart; this.stuck = this.stuck.filter((m) => Math.abs(m.x) > R.gate || Math.abs(this.depth(m.z) - R.face) > 0.5 || m.y < this.heightAt(m.x, m.z) + 0.3); }
  /** An engine has done its work: its crew take up their arms again. */
  standDown(E) {
    E.done = true;
    for (const a of E.crew) if (a) { a.crew = null; a.station = false; a.via = undefined; }
    E.crew = [];
    if (E.mate) { E.mate.work = null; E.mate.station = false; E.mate = null; }
  }

  move(a, gx, gz, maxSpeed, face, dt, arrive) {
    if (this.heavy.deep && !a.in) maxSpeed = this.going(maxSpeed, false);
    if (this.rampart?.ditch && !a.in && !(a.climb > 0) && this.inDitch(a.x, a.z)) maxSpeed *= DITCH.slow;
    let dx = gx - a.x, dz = gz - a.z;
    const d = Math.hypot(dx, dz);
    let wantX = 0, wantZ = 0;
    if (this.ground && d > arrive) maxSpeed = this.ground.pace(a.x, a.z, dx / d, dz / d, maxSpeed, false);
    if (d > arrive) { const sp = Math.min(maxSpeed, d * 3); wantX = (dx / d) * sp; wantZ = (dz / d) * sp; }
    // keep clear of neighbours
    const push = this.crowding(a);
    wantX += push.x * 3.2; wantZ += push.z * 3.2;
    const acc = 9 * dt;
    a.vx += clamp(wantX - a.vx, -acc, acc); a.vz += clamp(wantZ - a.vz, -acc, acc);
    a.x += a.vx * dt; a.z += a.vz * dt;
    if (!(a.climb > 0) && !a.crew && a.bear == null && !a.work?.E) this.solid(a, push, dt);
    a.speed = Math.hypot(a.vx, a.vz);
    const turn = (a.state === 'attack' ? 2.5 : 7) * dt;
    a.yaw = wrap(a.yaw + clamp(wrap(face - a.yaw), -turn, turn));
  }

  /** How much of his full room a man takes near a wall: none in the crush about it, all of it well clear on either side. */
  elbowRoom(a) {
    const R = this.rampart, d = this.depth(a.z); if (a.climb > 0) return 0;
    if (a.in && a.y > 0.8) { for (const l of R.lanes) if (l.up && Math.abs(a.x - l.x) < 1.3 && d < R.d0 + 1.9) return 0; return TUNE.elbow; } // (where a ladder comes up nobody gives anybody room)
    return clamp((Math.max(R.d0 - R.run - d, d - R.d1) - 1.5) / 2, 0, 1);
  }

  /** How hard the neighbours are shouldering this one aside (each body has a radius; a horse's is larger). */
  crowding(a, out = this._push || (this._push = { x: 0, z: 0, cx: 0, cz: 0 })) {
    let px = 0, pz = 0, cx = 0, cz = 0, room = -1; const R = this.rampart;
    // (this is asked of every man at every step, so the search of the grid is written out here and not left to near())
    if (a.beast) { out.x = out.z = out.cx = out.cz = 0; return this.herd.press(a, out); } // (it makes way for nothing smaller than itself)
    const x = a.x, z = a.z, r = a.mounted ? 2.4 : this.hasMounted ? 1.65 : a.r + 0.64, r2 = r * r, men = this.agents, next = this.next, head = this.cellHead;
    const x0 = clamp(Math.floor((x - r + HALF) / CELL), 0, GRID - 1), x1 = clamp(Math.floor((x + r + HALF) / CELL), 0, GRID - 1), z0 = clamp(Math.floor((z - r + HALF) / CELL), 0, GRID - 1), z1 = clamp(Math.floor((z + r + HALF) / CELL), 0, GRID - 1);
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) for (let i = head[gz * GRID + gx]; i >= 0; i = next[i]) {
      const b = men[i], bx = b.x - x, bz = b.z - z, d2 = bx * bx + bz * bz;
      if (d2 > r2 || b === a || b.beast || Math.abs(b.y - a.y) > 1.5) continue; // (on a ladder, or on the wall above)
      if (a.mounted || b.mounted) {
        // where the two bodies come nearest: a man against a horse's back line, or one horse's nose, saddle and tail against the other's
        const o = _h, wide = STEED.wide + (a.mounted && b.mounted ? STEED.wide : BODY.wide);
        const berth = a.mounted && b.mounted && !this.rampart && a.speed > 2 && !a.isPlayer ? STEED.berth : 0; let m = -berth, ux = 0, uz = 0; // (moving, two horses like some air between them)
        if (!a.mounted) { fromHorse(b, a.x, a.z, o); m = wide - o.d; ux = o.x; uz = o.z; }
        else if (!b.mounted) { fromHorse(a, b.x, b.z, o); m = wide - o.d; ux = -o.x; uz = -o.z; }
        else {
          for (const q of BACK) { fromHorse(b, a.x + Math.sin(a.yaw) * q, a.z + Math.cos(a.yaw) * q, o); if (wide - o.d > m) { m = wide - o.d; ux = o.x; uz = o.z; } }
          for (const q of BACK) { fromHorse(a, b.x + Math.sin(b.yaw) * q, b.z + Math.cos(b.yaw) * q, o); if (wide - o.d > m) { m = wide - o.d; ux = -o.x; uz = -o.z; } }
        }
        if (m <= 0) { if (berth && (ux || uz)) { const k = (m + berth) / berth * STEED.shy; px += ux * k; pz += uz * k; } continue; }
        if (m > wide * 0.7 && a.mounted && b.mounted) { const dd = Math.sqrt(d2); if (dd > 0.05) { ux = (a.x - b.x) / dd; uz = (a.z - b.z) / dd; } else { ux = Math.cos(a.seed * 6.3); uz = Math.sin(a.seed * 6.3); } } // (one across the other: apart, by the shortest way from saddle to saddle)
        const share = a.mounted === b.mounted ? 0.5 : a.mounted ? STEED.yield : 1 - STEED.yield, k = (m / wide) * (b.mounted && !a.mounted ? 1.8 : 1); // a man gives way to a horse
        cx += ux * m * share; cz += uz * m * share; px += ux * k; pz += uz * k;
        continue;
      }
      const near = Math.max((a.r + b.r) * 1.18, 2 * BODY.deep * BODY.foe); if (d2 >= near * near) continue; // (too far apart to touch, however they stand)
      const dd = Math.sqrt(d2), afoot = dd > 1e-3, ux = afoot ? (a.x - b.x) / dd : 0, uz = afoot ? (a.z - b.z) / dd : 0;
      const foe = b.team !== a.team, slim = (a.r + b.r) * (foe ? 1.18 : 1), k0 = !R || !afoot ? 1 : room < 0 ? (room = this.elbowRoom(a)) : room; // (they squeeze up at the foot of a wall and on top of it, or nobody would ever get over)
      const min = !afoot || k0 <= 0 ? slim : slim + ((girth(a, ux, uz) + girth(b, ux, uz)) * (foe ? BODY.foe : 1) - slim) * k0;
      if (dd >= min) continue;
      if (afoot) { const m = (min - dd) * (b.isPlayer ? 0.8 : a.isPlayer ? 0.2 : 0.5); cx += ux * m; cz += uz * m; }
      const k = (min - dd) / min;
      if (dd < 1e-3) { px += a.seed - 0.5; pz += 0.5 - a.seed; } else { px += ((a.x - b.x) / dd) * k; pz += ((a.z - b.z) / dd) * k; }
    }
    out.x = px; out.z = pz; out.cx = cx; out.cz = cz;
    return this.herd ? this.herd.press(a, out) : out;
  }

  /** Is there one of his own side's horses standing in this rider's way? */
  horseAhead(a, ux, uz) {
    let hit = false;
    this.near(a.x, a.z, STEED.wait + 0.3, (b) => { if (hit || b === a || !b.mounted || b.team !== a.team || b.speed > 2.5) return; const rx = b.x - a.x, rz = b.z - a.z, on = rx * ux + rz * uz; if (on > 0.5 && on < STEED.wait && Math.abs(rx * uz - rz * ux) < 0.75) hit = true; });
    return hit;
  }

  /** Where a man stands whose way to his enemy is barred by his own side: behind whoever is in front, or at a gap beside him if there is one. */
  waitBehind(a, t, ux, uz) {
    let first = null, fd = 1e9, left = 0, right = 0;
    this.near(a.x, a.z, 1.7, (b) => {
      if (b === a || b.team !== a.team || b.mounted || Math.abs(b.y - a.y) > 1.2) return;
      const rx = b.x - a.x, rz = b.z - a.z, on = rx * ux + rz * uz, side = rx * uz - rz * ux;
      if (on < 0.2) return;
      if (Math.abs(side) < 0.5) { if (on < fd) { fd = on; first = b; } } else if (side > 0 && side < 1.25) right++; else if (side < 0 && side > -1.25) left++;
    });
    if (!first || fd > BODY.queue + 0.5) return null;
    const w = this._wait || (this._wait = { x: 0, z: 0 }), go = !right && (left || a.seed > 0.5) ? 1 : !left ? -1 : 0, back = fd - BODY.queue;
    w.x = a.x + ux * back + uz * go * 0.9; w.z = a.z + uz * back - ux * go * 0.9;
    return w;
  }

  pressing(t) {
    let n = 0; if (t.beast) { this.near(t.x, t.z, 4.6, (b) => { if (b.state === 'attack' && b.victim === t) n += 0.22; }); return n; } // (there is room for eight or nine of them about it)
    this.near(t.x, t.z, 2.4, (b) => { if (b.state === 'attack' && b.victim === t) n++; });
    return n;
  }

  /** How far off he is, as a weapon counts it: to the nearest of him, if he is horse or bigger. */
  away(a, t) { return t.beast ? this.herd.gap(t, a.x, a.z) : Math.hypot(t.x - a.x, t.z - a.z) - (t.mounted ? 0.45 : 0); }

  // ---------- combat ----------
  startAttack(a, target) {
    const r = this.rand(), m = a.sword ? STATS.legionary.mix : a.st.mix;
    a.kind = r < m[0] ? 'thrust' : r < m[0] + m[1] ? 'slash' : 'overhead';
    if (a.unit && a.unit.order === 'wall') a.kind = 'thrust';
    a.state = 'attack'; a.stateT = 0; a.struck = false; a.victim = target;
    // Against the player blows come one at a time and a little slower, so each can be read and answered.
    if (target.isPlayer && a.champion) { const again = !a.pressed && this.rand() < a.champion.again; a.pressed = again; a.rate = 0.68; target.harried = again ? 0.9 : 1.25 + this.rand() * 0.7; }
    else if (target.isPlayer) { a.rate = 0.6; target.harried = (1.5 + this.rand() * 0.6) * (this.levelPress || 1); } else a.rate = 0.9 + this.rand() * 0.2;
    a.stamina = Math.max(0, a.stamina - 9);
    // a man who only ever hides behind his shield gets barged out of it
    if (target.isPlayer && target.state === 'guard' && !target.mounted && !a.mounted && !a.st.bow && target.stateT > BASH.patience && this.rand() < 0.45) { a.kind = 'bash'; a.rate = 0.25; }
    a.stopped = false;
    if (a.anim === a.kind) { a.prevAnim = a.anim; a.prevT = a.animT; a.blend = 1; a.animT = 0; } else this.setAnim(a, a.kind, 0); // (a second blow of the same sort follows out of the first)
    this.events.push({ type: 'swing', a });
  }

  /** The shield goes home: whoever is in front is knocked back off his guard. */
  resolveBash(a) {
    a.stateT = this.T.bash.hit; a.rate = 1; // (a foe winds up slowly, so that it can be seen coming)
    let best = null, bs = 1e9;
    this.near(a.x, a.z, BASH.reach + 0.4, (b, d2) => {
      if (b.team === a.team || b.dead || b.aloft || Math.abs(b.y - a.y) > 1.2) return;
      const off = Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw)), d = Math.sqrt(d2) - (b.mounted ? 0.45 : 0);
      if (d < BASH.reach && off < BASH.arc && d + off < bs) { bs = d + off; best = b; }
    });
    if (!best) { if (a.isPlayer) { a.landed = 'miss'; this.events.push({ type: 'miss' }); } return; }
    const b = best;
    if (a.isPlayer && !b.mounted && !['attack', 'chamber', 'hit', 'stagger'].includes(b.state)) {
      // a man on his guard who sees it coming may set his feet, and one who has been barged before generally does; catch him in his swing and he cannot
      const seen = Math.abs(wrap(Math.atan2(a.x - b.x, a.z - b.z) - b.yaw)) < 0.9, chance = seen && !b.routing ? Math.min(0.85, 0.25 + 0.3 * (b.barged || 0)) : 0;
      b.barged = (b.barged || 0) + 1;
      if (this.rand() < chance) {
        a.landed = 'block'; this.events.push({ type: 'bash', a, b, held: true, braced: true });
        this.shoveBack(b, a, BASH.shove * 0.4); this.shoveBack(a, b, BASH.shove * 0.4); b.stamina = Math.max(0, b.stamina - 25);
        return;
      }
    }
    a.landed = 'wound';
    this.events.push({ type: 'bash', a, b, held: b.mounted });
    if (b.mounted) return; // a horse does not mind it
    this.shoveBack(b, a, BASH.shove);
    b.hp -= BASH.damage; b.lastHitBy = a; b.stamina = Math.max(0, b.stamina - 25);
    if (b.hp <= 0) return this.kill(b, a, 'front');
    b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0);
  }

  /** Knocks a man on his feet back from `by`, at so many metres a second (his footing takes it up again at once). */
  shoveBack(b, by, v) {
    if (b.mounted || b.climb > 0 || b.aloft || b.crew || b.dead) return;
    const dx = b.x - by.x, dz = b.z - by.z, d = Math.hypot(dx, dz) || 1;
    b.vx += (dx / d) * v; b.vz += (dz / d) * v;
  }

  advanceState(a, dt) {
    const T = this.T;
    if (a.state === 'attack') {
      const t = a.stateT * a.rate, info = T[a.kind];
      if (!a.stopped) a.animT = t;
      else if (a.isPlayer || a.anim === a.kind) {
        // the blade springs back off the shield it met, and he comes on guard again
        a.animT = Math.max(info.hit - (t - info.hit) * 0.7, info.chamber ?? 0);
        if (t > info.hit + 0.2 && !a.isPlayer) this.setAnim(a, 'guard', 0);
      } else a.animT += dt;
      if (!a.struck && t >= info.hit) {
        a.struck = true;
        if (a.kind === 'throw' || a.kind === 'shoot') this.release(a); else if (a.kind === 'bash') this.resolveBash(a); else this.resolveStrike(a);
        if (a.state !== 'attack') return;
      }
      if (t >= info.duration * 0.92) { a.state = 'idle'; a.cooldown = a.isPlayer ? 0 : a.hacks && !a.victim ? BAR.rest[0] + this.rand() * BAR.rest[1] : a.kind === 'shoot' ? 0.4 + this.rand() * 1.6 : (2.2 + this.rand() * 4.5) * (a.victim?.isPlayer || this.rampart || (a.mounted && !a.victim?.mounted) ? TUNE.pace : TUNE.melee) * (a.berth ? BAR.brisk : 1); }
    } else if (a.state === 'block') {
      a.animT = Math.min(a.stateT + 0.12, T.block.duration);
      if (a.stateT > 0.5) a.state = 'idle';
    } else if (a.state === 'hit') {
      a.animT = a.stateT;
      if (a.stateT > T[a.anim].duration) a.state = 'idle';
    } else if (a.state === 'stagger') {
      a.animT = a.stateT;
      if (a.stateT > T.stagger.duration * 0.9) a.state = 'idle';
    }
  }

  /** Which way a man's shield and sword are turned: his heading, except for the mounted player, who turns in the saddle to look. */
  look(b) { return b.isPlayer && b.mounted ? b.yaw + clamp(wrap(this.input.aim - b.yaw), -2.3, 2.3) : b.yaw; }

  /** The blade lands: who is in the way and do they stop it? */
  resolveStrike(a) {
    if (a.hacks && !a.victim && this.streets.blow(a)) return; // (he was swinging at the barricade, not at whoever is behind it)
    const reach = this.reach(a) + (a.kind === 'thrust' ? 0.25 : 0.1) + (a.isPlayer && a.mounted ? HORSE.reach : 0) + (a.lance ? LANCE.thrust : 0);
    const arc = a.kind === 'slash' || a.kind === 'backhand' ? 0.95 : a.lance ? LANCE.arc : 0.5;
    const max = a.isPlayer && (a.kind === 'slash' || a.kind === 'backhand') ? 2 : 1;
    const hits = [];
    // a rider leans out and cuts to either side: his blow goes where his man is, not where the horse points
    // (the player, mounted, cuts wherever he is looking, short of straight behind him)
    const v = a.victim, aim = a.isPlayer ? this.look(a) : a.mounted && v && !v.dead ? Math.atan2(v.x - a.x, v.z - a.z) : a.yaw;
    this.near(a.x, a.z, reach + 0.4 + (this.herd ? 2.6 : this.hasMounted ? 0.5 : 0), (b, d2) => {
      if (b.team === a.team || b === a || Math.abs(b.y - a.y) > 1.9) return;
      const dy = b.y - a.y, d = b.beast ? this.away(a, b) : (dy * dy > 0.09 ? Math.sqrt(d2 + dy * dy) : Math.sqrt(d2)) - (b.mounted ? 0.45 : 0); // (up or down a ladder, the reach is measured along the slope)
      if (d > reach + 0.35) return;
      const off = Math.abs(wrap((b.beast ? this.herd.bearing(b, a) : Math.atan2(b.x - a.x, b.z - a.z)) - aim));
      if (off > arc) return;
      hits.push([b, off + d * 0.3 + (b === a.victim ? -1 : 0)]);
    });
    hits.sort((p, q) => p[1] - q[1]);
    // a man on his knees is left alone: only the player can do it, and only if there is nobody else in front of him
    if (hits.some((h) => h[0].yielded)) { const up = hits.filter((h) => !h[0].yielded); if (!a.isPlayer || up.length) { hits.length = 0; hits.push(...up); } }
    if (!hits.length) { if (this.streets?.blow(a)) return; if (a.isPlayer) { a.landed = 'miss'; this.events.push({ type: 'miss' }); } return; }
    for (let i = 0; i < Math.min(max, hits.length); i++) this.strike(a, hits[i][0], i > 0 ? 0.7 : 1);
  }

  strike(a, b, scale) {
    // angle of the attack relative to where the defender is looking: 0 = from the front
    const from = Math.abs(wrap(Math.atan2(a.x - b.x, a.z - b.z) - this.look(b)));
    let side = from < 1.25 ? 'front' : from < 2.3 ? 'flank' : 'rear';
    // Men standing in formation cover each other's sides; only a blow from behind gets past that.
    if (side === 'flank' && b.unit && !b.beast && !b.unit.routed && b.unit.order !== 'charge' && !b.isPlayer) side = 'front';
    let blocked = false, parried = false, cost = KIND_GUARD_COST[a.kind];
    const charge = a.isPlayer ? a.charge ?? 1 : 1;
    const above = this.ground ? this.ground.above(a, b) : 0, slip = this.ground ? this.ground.wet(b) : 0; // who has the better of the ground

    if (b.isPlayer) {
      if (b.state === 'guard' && side !== 'rear' && (side === 'front' || from < 1.6)) {
        blocked = true;
        const right = b.blockDir === BLOCK_FOR[a.kind];
        // A shield stops a blow from any side; meeting it from the right direction costs far less,
        // and doing so at the last moment turns it aside altogether.
        if (right && b.stateT < 0.4 + b.worth.parry) parried = true;
        else cost *= (right ? 0.25 : 0.6) * b.worth.guard * (1 + 0.25 * above);
      }
    } else if (!b.beast && !b.routing && b.state !== 'stagger') {
      let chance = (b.st.guard + TUNE.guardBonus) * (0.5 + 0.5 * (b.stamina / 100));
      if (b.climb > 0 && !b.span) chance *= Math.min(1, TUNE.ladderGuard * this.rampart.guard); // a man on a ladder has only half a hand for his shield
      if (side === 'flank') chance *= 0.45; else if (side === 'rear') chance = 0;
      if (b.state === 'attack') chance *= b.unit?.order === 'wall' ? STAND.cover : 0.35; else if (b.state === 'hit') chance *= 0.5;
      if (b.unit && side === 'front') { const o = b.unit.order; if (o === 'wall') chance = Math.min(0.93, chance + 0.3); else if (!b.mounted && (o === 'hold' || o === 'advance')) chance = Math.min(0.9, chance + STAND.steady); }
      if (a.isPlayer) {
        // a man who has just met this blow is ready for the same again; one from another side finds him slower
        chance *= ((b.champion ? b.champion.guard : 0.62) / charge) * (b.read === a.kind ? 1.45 : b.read ? 0.85 : 1);
        a.stale = b.read === a.kind; b.read = a.kind;
      }
      if (a.kind === 'overhead') chance *= 0.9;
      if (above || slip) chance = clamp(chance * (1 - GROUND.slip * slip) - GROUND.guard * above, 0, 0.95);
      if (a.st.cleave && a.kind !== 'bash') chance *= CLEAVE.guard;
      blocked = this.rand() < chance;
      if (blocked && this.rand() < 0.1) parried = true;
    }

    if (a.isPlayer) { a.landed = blocked ? 'block' : 'wound'; a.hitch = blocked ? 0.05 : 0.07; }
    if (a.kind !== 'bash') this.shiver(a, blocked ? SPEAR.crack : SPEAR.crack * 0.6);
    if (a.lance && a.kind !== 'bash') this.lance.strain(LANCE.prods);
    if (blocked) {
      a.stopped = true;
      if (parried) {
        a.state = 'stagger'; a.stateT = 0; this.setAnim(a, 'stagger', 0);
        this.events.push({ type: 'parry', a, b });
        if (!b.isPlayer) { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); b.cooldown = 0; }
        return;
      }
      b.stamina -= cost * (a.isPlayer ? charge : side === 'front' && b.unit?.order === 'wall' ? STAND.cost : 1);
      if (b.stamina <= 0) {
        b.stamina = 12; b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0);
        this.events.push({ type: 'guardbreak', a, b });
      } else {
        if (!b.isPlayer) { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); }
        this.events.push({ type: 'block', a, b, stale: a.isPlayer && a.stale });
      }
      return;
    }

    let dmg = a.st.damage * KIND_DAMAGE[a.kind] * (0.8 + this.rand() * 0.4) * scale * charge * TUNE.lethality * (b.team === this.home && !b.isPlayer && this.streets?.between(a, b) ? BAR.cover : 1);
    dmg *= 1 - b.st.armour * (a.kind === 'thrust' ? 0.8 : 1) * (a.st.cleave ? CLEAVE.armour : 1);
    if (side === 'rear') dmg *= 1.5; else if (side === 'flank') dmg *= 1.2;
    if (a.sword) dmg *= SPEAR.side; else if (a.st.spear && !a.bearer && a.kind !== 'bash') { if (b.mounted) dmg *= SPEAR.horse; else if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < SPEAR.close ** 2) dmg *= SPEAR.cramped; }
    if (b.routing) dmg *= 1.4;
    if (this.ground) dmg *= (1 + GROUND.blow * above) * (1 - GROUND.splash * this.ground.wet(a));
    if (a.mounted && a.unit?.dash) dmg *= 1 + a.unit.dash; // (horse with somebody very good at the head of them)
    if (b.climb > 0 && !b.span && !b.isPlayer) dmg *= TUNE.ladderHurt; else if (a.climb > 0 && !a.span && !a.isPlayer) dmg *= TUNE.ladderBlow; // the man above has the best of it
    if (this.levelArm && a.team === TEAM.GAUL && !b.isPlayer) dmg *= this.levelArm;
    if (b.champion) dmg *= b.champion.hurt; else if (a.champion) dmg *= a.champion.deals;
    if (a.isPlayer) dmg *= 2.6 * (a.lance ? this.lance.prod(b) : a.worth.dmg); // the player's blows are worth two or three of anyone else's
    if (a.isPlayer && a.mounted) dmg *= 1 + 0.7 * a.worth.charge * clamp(a.speed / HORSE.gallop, 0, 1); // and the horse's speed is behind them
    if (b.isPlayer && b.mounted && this.rand() < HORSE.share) return this.hurtHorse(b, dmg, a);
    if (b.beast) { this.events.push({ type: 'wound', a, b, dmg, side, kind: a.kind }); return this.herd.hurt(b, a, dmg, side, null); }
    b.hp -= dmg; b.lastHitBy = a;
    if (side !== 'front' && b.unit) { b.flanked = 4; b.unit.shock += 0.25; }
    this.events.push({ type: 'wound', a, b, dmg, side, kind: a.kind });
    if (b.hp <= 0) return this.kill(b, a, side);
    if (a.isPlayer) this.shoveBack(b, a, 1.6); else if (b.isPlayer) this.shoveBack(b, a, 1.1);
    if (b.state !== 'attack' || dmg > 18 || b.isPlayer) {
      b.state = 'hit'; b.stateT = 0;
      this.setAnim(b, a.kind === 'overhead' ? 'hitHead' : 'hit', 0);
    }
  }

  /** A sworn bodyguard close enough to do it takes the blow that would have finished the player: once in a battle, and never in a duel. */
  spared(p, by) {
    if (this.guarded || this.duel.on) return false; const g = this.agents.find((a) => a.sworn && !a.dead && !a.gone && a.state !== 'stagger' && (a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 14 * 14); if (!g) return false;
    this.guarded = true; p.hp = p.maxHp * 0.4; p.stamina = Math.max(p.stamina, 60); p.bumped = this.time; g.hp = Math.max(10, g.hp - g.maxHp * 0.45); g.lastHitBy = by;
    this.near(p.x, p.z, 3.2, (b) => { if (b.team !== p.team && !b.dead && !b.mounted && !b.yielded) { b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0); } }); // (and for a breath there is nobody else on him)
    this.events.push({ type: 'spared', a: g, b: p }); return true;
  }
  kill(b, by, side, cause = by && by.mounted ? 'horseman' : 'blade') {
    if (b.isPlayer && cause !== 'fall' && this.spared(b, by)) return;
    b.dead = true; b.state = 'dead'; b.stateT = 0; b.hp = 0; b.target = null;
    if (b.climb > 0) { b.drop = b.climb; b.climb = 0; b.ladder = null; b.span = false; } // he falls from the ladder
    else if (this.rampart && !b.mounted && !b.aloft && !b.perch && b.y - this.heightAt(b.x, b.z) > this.rampart.H * 0.8) { const d = this.depth(b.z); if (d < 1.1) b.tips = b.team !== this.home && d < 0.95 && !b.isPlayer ? -2.6 : 1.3; }
    b.deathClip = b.mounted || (side === 'front' && this.rand() < 0.4) ? 'deathBack' : 'death';
    if (b.isPlayer) { if (b.mounted) this.unhorse(b, 'fell'); } // his horse lives on
    else if (b.beast) this.herd.fall(b);
    else if (b.mounted) { b.sx = Math.sin(b.yaw) * b.speed * 0.55; b.sz = Math.cos(b.yaw) * b.speed * 0.55; b.hLast = b.hAnim; b.hLastT = b.hT; b.hAnim = 'hDeath'; b.hT = 0; b.hBlend = 0; b.speed = 0; }
    this.setAnim(b, b.deathClip, 0);
    if (by?.isPlayer && b.unit?.lull) this.breather.dared(b);
    if (b.yielded) { this.pursuit.butchered(b); b.yielded = 0; }
    if (by) { by.kills++; if (by.unit && by.team !== b.team) by.unit.kills = (by.unit.kills || 0) + 1; }
    if (b.unit) { b.unit.shock += TUNE.shockPerDeath; if (!b.mad) b.unit.alive--; }
    if (b.bearer && b.unit && !b.unit.routed) { b.unit.shock += TUNE.standardShock * this.standards.blow(b); this.events.push({ type: 'standard', unit: b.unit, team: b.team }); }
    if (b.bearer || b.colours) this.standards.drop(b);
    if (b.mate) this.events.push({ type: 'mate', a: b, by });
    if (b.chief) { b.slayer = by; this.events.push({ type: 'chief', a: b, by }); }
    this.events.push({ type: 'death', a: by, b, cause });
  }

  // ---------- javelins ----------
  /** A unit that comes within a cast of the enemy lets fly together, front to back over a second or so. */
  volley(u, enemy, dist, dt) {
    u.volleyWait = (u.volleyWait ?? 1 + this.rand() * 2) - dt;
    if (u.kept || u.away || u.ring?.on || u.volleyWait > 0 || !enemy || enemy.routed || u.engaged || !u.awake || u.order === 'follow' || (u.order === 'go' && u.dest.run)) return;
    // men standing to receive a charge hold their throw until it can hardly miss
    const rush = (u.order === 'hold' || u.order === 'wall') && enemy.order === 'charge';
    if (dist > (rush ? STAND.volley : MISSILE.range + 4 + (this.ground?.reach({ x: u.cx, z: u.cz }, enemy.cx, enemy.cz) || 0)) || dist < MISSILE.min + (rush ? 0 : 3)) return;
    let any = false;
    for (const a of u.agents) if (!a.dead && !a.routing && a.ammo > 0 && a.state === 'idle') { a.throwAt = this.time + this.rand() * 1.1; a.throwFoe = enemy; any = true; }
    u.volleyWait = any ? 4.5 + this.rand() : 1e9;
    if (any) this.events.push({ type: 'volley', unit: u, team: u.team });
  }

  startThrow(a, foe) {
    // pick a man in the enemy unit, the nearer ones more likely
    let aim = null, bd = 1e9;
    for (let i = 0; i < 4; i++) { const b = foe.agents[Math.floor(this.rand() * foe.agents.length)]; if (b.dead || b.gone) continue; const d = (b.x - a.x) ** 2 + (b.z - a.z) ** 2; if (d < bd) { bd = d; aim = b; } }
    if (!aim || bd > (MISSILE.range + 2 + (this.ground?.reach(a, aim.x, aim.z) || 0)) ** 2 || bd < MISSILE.min ** 2) return;
    a.aim = aim; a.ammo--; a.turned = a.mounted ? wrap(Math.atan2(aim.x - a.x, aim.z - a.z) - a.yaw) : 0;
    a.state = 'attack'; a.kind = 'throw'; a.stateT = 0; a.struck = a.stopped = false; a.rate = 0.95 + this.rand() * 0.15; a.victim = null;
    this.setAnim(a, 'throw', 0);
    this.events.push({ type: 'throw', a });
  }

  /** The javelin leaves the hand: a lobbed flight to where the target will be, give or take. */
  release(a) {
    if (a.isPlayer && a.kind === 'shoot') return this.archer.loose();
    const t = a.aim; a.aim = null;
    if (!t) return;
    const arrow = a.kind === 'shoot', lead = arrow && !!a.st.sling;
    let tx = t.x, tz = t.z;
    if (t.pot) {
      const T = Math.max(0.55, Math.hypot(tx - a.x, tz - a.z) / 12 + 0.25), y0 = a.y + 1.9, y1 = this.heightAt(tx, tz) + (t.pot.kind === 'ram' ? 2.2 : this.rampart.H * 0.7);
      this.missiles.push({ pot: true, fire: true, out: false, x: a.x, y: y0, z: a.z, vx: (tx - a.x) / T, vz: (tz - a.z) / T, vy: (y1 - y0 + 0.5 * MISSILE.gravity * T * T) / T, t: 0, T, by: a, team: a.team, spin: this.rand() * 6 });
      return;
    }
    const d0 = Math.hypot(tx - a.x, tz - a.z), T = arrow ? Math.max(0.5, d0 / (lead ? SLING.speed : BOW.speed) + 0.25 + d0 * 0.008) : Math.max(0.45, d0 / MISSILE.speed + 0.2);
    const spread = arrow ? (0.5 + d0 * 0.028) * (lead ? SLING.spread * (1 + (this.weather.spread - 1) * SLING.weather) : this.weather.spread) * (a.unit?.over ? OVER.wild : 1) : a.isPlayer ? (0.4 + d0 * 0.055) * (a.steady ?? 1) : 1.6;
    tx += (t.vx || 0) * T * 0.8 + (this.rand() - 0.5) * 2 * spread; tz += (t.vz || 0) * T * 0.8 + (this.rand() - 0.5) * 2 * spread;
    const y0 = a.y + 1.85, y1 = this.surface(tx, tz) + (t.fire ? 1.9 : 1.0);
    this.missiles.push({ fire: !!t.fire, out: !a.in, x: a.x, y: y0, z: a.z, vx: (tx - a.x) / T, vz: (tz - a.z) / T, vy: (y1 - y0 + 0.5 * MISSILE.gravity * T * T) / T, t: 0, T, by: a, team: a.team, heavy: a.type === 'legionary' || a.type === 'centurion', arrow, lead });
    if (arrow) this.events.push({ type: 'loose', a });
  }

  // ---------- archers ----------
  /** How far a man (or a company of them) shoots today. */
  shot(st) { return st.sling ? SLING.range * (1 - (1 - this.weather.range) * SLING.weather) : this.bowRange; }

  /** The men at the back of a unit that is fighting our own: those with none of ours near enough to be hit in their place. */
  behind(e, team) {
    const out = [];
    for (const b of e.agents) {
      if (b.dead || b.gone || b.yielded || b.routing) continue;
      let clear = true; this.near(b.x, b.z, OVER.clear, (f) => { if (f.team === team && !f.dead) clear = false; });
      if (clear) out.push(b);
    }
    return out;
  }
  /** Which enemy unit a company of archers shoots at: the nearest in bowshot; or, when all are at grips with their friends, the back ranks of one that is. */
  pickMark(u, dt) {
    u.markWait = (u.markWait ?? 0) - dt;
    if (u.markWait > 0) return;
    u.markWait = 0.7;
    let best = null, bd = 1e9;
    if (!u.kept && !u.engaged && u.order !== 'charge' && u.order !== 'follow' && u.order !== 'go') for (const e of this.units) {
      if (e.team === u.team || e.routed || e.alive === 0) continue;
      const d = Math.hypot(e.cx - u.cx, e.cz - u.cz);
      if (d > this.shot(STATS[u.type]) + (this.ground?.reach({ x: u.cx, z: u.cz }, e.cx, e.cz, true) || 0) || d < BOW.min) continue;
      const score = d + (e.engaged ? 200 : 0) - (e === u.prey ? 1000 : 0);
      if (score < bd) { bd = score; best = e; }
    }
    // an engaged unit is only shot at while it is still clear of friends
    u.over = null;
    if (best && best.engaged) {
      let clear = true; this.near(best.cx, best.cz, 9, (b) => { if (b.team === u.team) clear = false; });
      if (!clear) {
        // (every company of his in bowshot is at grips, or this would not be the best: take the one with most men standing clear)
        best = null; let most = OVER.least - 1;
        if (!this.rampart) for (const e of this.units) {
          if (e.team === u.team || e.routed || e.alive === 0) continue;
          const d = Math.hypot(e.cx - u.cx, e.cz - u.cz); if (d > this.shot(STATS[u.type]) || d < BOW.min) continue;
          const men = this.behind(e, u.team); if (men.length + (e === u.prey ? 1000 : 0) > most) { most = men.length + (e === u.prey ? 1000 : 0); best = men.length >= OVER.least ? e : best; u.over = men.length >= OVER.least ? men : u.over; }
        }
      }
    }
    if (best && !u.mark) this.events.push({ type: 'volley', unit: u, team: u.team, arrows: true, over: !!u.over });
    u.mark = best;
  }

  startShot(a, foe) {
    let aim = null;
    for (let i = 0; i < 3 && !aim; i++) { const list = a.unit?.over || foe.agents, b = list[Math.floor(this.rand() * list.length)]; if (!b.dead && !b.gone) aim = b; }
    // the garrison's bowmen send every other arrow or so burning at an engine, while there is one to stop
    if (this.rampart && a.team === this.home && !a.st.sling && this.rand() < 0.45) {
      const E = this.rampart.engines.find((e) => !e.done && !e.burning && Math.hypot(e.x - a.x, this.town.front + this.town.side * e.d - a.z) < this.bowRange);
      if (E) aim = { fire: true, x: E.x, z: this.town.front + this.town.side * E.d, vx: 0, vz: E.v * this.town.side };
    }
    if (!aim) { a.cooldown = 0.5; return; }
    const d2 = (aim.x - a.x) ** 2 + (aim.z - a.z) ** 2;
    if (d2 > (this.shot(a.st) + 6 + (this.ground?.reach(a, aim.x, aim.z, true) || 0)) ** 2 || d2 < BOW.min ** 2) { a.cooldown = 0.5; return; }
    a.turned = a.mounted ? wrap(Math.atan2(aim.x - a.x, aim.z - a.z) - a.yaw) : 0;
    if (a.turned < -0.6 && a.turned > -2.5) { a.cooldown = 0.3; return; } // (a bow is no use to a rider on his right hand)
    a.aim = aim; a.arrows--;
    a.state = 'attack'; a.kind = 'shoot'; a.stateT = 0; a.struck = a.stopped = false; a.rate = 0.9 + this.rand() * 0.25; a.victim = null;
    this.setAnim(a, 'shoot', 0);
  }

  updateMissiles(dt) {
    const list = this.missiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      m.t += dt; m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt; m.vy -= MISSILE.gravity * dt;
      if (m.rock) { if (this.throwers.fly(m, dt)) list.splice(i, 1); continue; }
      if (this.streets?.folk.length && m.team !== this.home && this.streets.pierced(m, dt)) { list.splice(i, 1); continue; }
      const ground = this.surface(m.x, m.z);
      if (this.houses && m.y < ground + 9) {
        const b = this.houses.by(m.x, m.z).find((h) => m.y < h.y + h.h && outOf(h, m.x, m.z));
        if (b) { // into a wall or a roof
          list.splice(i, 1); if (m.pot) this.burst(m, null);
          else if (!m.stone && !m.lead && !m.tile) { const k = 0.5 * dt; this.stuck.push({ x: m.x - m.vx * k, y: m.y - m.vy * k, z: m.z - m.vz * k, yaw: Math.atan2(m.vx, m.vz), pitch: Math.atan2(-m.vy, Math.hypot(m.vx, m.vz)), arrow: m.arrow }); if (this.stuck.length > 600) this.stuck.shift(); }
          continue;
        }
      }
      if (this.rampart) {
        // the wall stops what does not clear it (a shut gate too); it sticks where it strikes
        const R = this.rampart, d = this.depth(m.z), was = m.pd; m.pd = d;
        // so do the hides and planks of an engine (a stone breaks through a ram's roof often enough to be worth throwing)
        if (R.engines.length && !m.stone) {
          const E = R.engines.find((e) => Math.abs(m.x - e.x) < e.hw && Math.abs(d - e.d) < e.hl), under = !!E && m.y < this.heightAt(E.x, m.z) + (E.kind === 'ram' ? 2.5 : R.H + 1.1);
          if (under && was !== undefined && !m.within) { list.splice(i, 1); if (m.pot) this.burst(m, E); else if (m.mine) this.archer.burns(m, E); else if (m.fire) this.scorch(E, FIRE.arrow); continue; }
          m.within = under; // (thrown from inside a tower, it flies clear)
        }
        if (!m.stone && !m.pot && was !== undefined && (was - R.face) * (d - R.face) < 0 && !gapAt(R, m.x, 0) && m.y < this.heightAt(m.x, m.z) + stopsAt(R, m.x)) {
          list.splice(i, 1); if (m.lead) continue;
          if (m.mine && m.fire && Math.abs(m.x) < R.gate + 0.3) this.charGate();
          const f = (R.face - was) / (d - was), back = (1 - f) * dt;
          this.stuck.push({ x: m.x - m.vx * back, y: m.y - m.vy * back, z: m.z - m.vz * back, yaw: Math.atan2(m.vx, m.vz), pitch: Math.atan2(-m.vy, Math.hypot(m.vx, m.vz)), arrow: m.arrow });
          if (this.stuck.length > 600) this.stuck.shift();
          continue;
        }
      }
      if (m.mine) { if (this.archer.fly(m, dt)) { list.splice(i, 1); continue; } }
      else if (m.bolt) {
        this.near(m.x, m.z, 0.85, (b) => {
          if (b.team === m.team || b.dead || b.yielded || m.struck.length >= 3 || m.struck.includes(b) || Math.abs(b.y + 1 - m.y) > 1.1 || ((b.crew || b.work?.E)?.kind === 'ram')) return;
          m.struck.push(b);
          const dmg = (62 + this.rand() * 60) * (1 - b.st.armour * 0.3) * (b.isPlayer ? 0.5 : 1) * (1 - 0.2 * (m.struck.length - 1));
          b.hp -= dmg; if (b.unit) b.unit.shock += 0.5;
          b.lastHitBy = m.by; this.events.push({ type: 'wound', a: m.by, b, dmg, side: 'front', kind: 'throw', missile: true, dx: m.vx, dz: m.vz });
          if (b.beast) { b.hp += dmg; this.herd.hurt(b, m.by, dmg * 1.6, 'front', 'bolt'); }
          else if (b.hp <= 0) this.kill(b, m.by, 'front', 'bolt');
          else if (b.state !== 'attack' || b.isPlayer) { b.state = 'hit'; b.stateT = 0; this.setAnim(b, 'hit', 0); }
        });
        if (m.struck.length >= 3) { list.splice(i, 1); continue; }
      } else if (m.t >= m.T - 0.06 && !m.spent && !m.pot) {
        // coming down at body height: does it find anyone?
        let hit = null, hd = 1e9;
        this.near(m.x, m.z, this.herd ? 2.4 : 1.3, (b, d2) => { const r = b.beast ? 1.7 : b.mounted ? 1.1 : 0.75; if (b.team !== m.team && !b.dead && !b.yielded && d2 < r * r && d2 < hd && Math.abs(b.y + 1 - m.y) < (b.beast ? 3.6 : 2.6)) { hd = d2; hit = b; } });
        // (a volley is judged once, a pace short of its mark, and its deadliness is set with that in mind; the player's own cast is followed all the way in)
        m.spent = !(m.by && m.by.isPlayer) || m.t > m.T + 0.09;
        if (hit) { this.missileHit(m, hit); list.splice(i, 1); continue; }
      }
      if (m.y <= ground + 0.25) {
        list.splice(i, 1);
        if (m.stone || m.tile) { this.events.push({ type: 'stone', x: m.x, z: m.z, tile: m.tile }); continue; }
        if (m.pot) { this.burst(m, null); continue; }
        if (m.lead) { this.events.push({ type: 'lead', x: m.x, z: m.z }); continue; }
        this.stuck.push({ x: m.x, y: ground, z: m.z, yaw: Math.atan2(m.vx, m.vz), pitch: Math.atan2(-m.vy, Math.hypot(m.vx, m.vz)), arrow: m.arrow });
        if (this.stuck.length > 600) this.stuck.shift();
      }
    }
  }

  /** A burning arrow of the player's in the leaves of the gate: they do not catch, but they are the weaker for it. */
  charGate(k = 0) {
    const R = this.rampart, gate = R.gaps[0]; if (gate.open || (!k && this.player.team === this.home)) return;
    gate.hp -= k || ARCHER.gate * this.weather.fire; if (!k) this.archer.say('gate', { left: Math.max(0, gate.hp / gate.full) });
    if (gate.hp <= 0) { gate.open = gate.broken = true; this.shed(); this.events.push({ type: 'gate', team: this.home, broken: true, x: 0, z: this.town.front + this.town.side * R.gateAt }); }
  }
  missileHit(m, b) {
    if (m.tile) return this.streets.tiled(m, b);
    if (b.unit) b.unit.pelt = (b.unit.pelt || 0) + 1;
    if (m.stone) {
      // no guarding against that; under the ram's roof he has better than even chances
      this.events.push({ type: 'stone', x: m.x, z: m.z });
      if (b.crew && this.rand() < 0.45) return;
      if (b.isPlayer ? b.state === 'guard' && b.roof : b.roof && b.state === 'idle' && this.rand() < ROOF.stone) {
        b.stamina -= b.isPlayer ? ROOF.drain * 1.4 * b.worth.guard : ROOF.drain; this.events.push({ type: 'block', a: m.by, b, missile: true, arrow: true, stone: true });
        if (b.stamina > 4) return;
        b.stamina = 12; b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0); return;
      }
      const dmg = (45 + this.rand() * 40) * (b.isPlayer ? 0.5 : 1);
      b.hp -= dmg; b.lastHitBy = m.by; if (b.unit) b.unit.shock += 0.4;
      this.events.push({ type: 'wound', a: m.by, b, dmg, side: 'front', kind: 'overhead', missile: true });
      if (b.hp <= 0) return this.kill(b, m.by, 'front', 'stone');
      if (b.state !== 'attack' || b.isPlayer) { b.state = 'hit'; b.stateT = 0; this.setAnim(b, 'hit', 0); }
      return;
    }
    // shot at from below, a man on the wall has its parapet for cover
    if (this.rampart && m.out && b.in && !m.head && b.y - this.heightAt(b.x, b.z) > 1.4 && this.rand() < (this.rampart.stone ? 0.5 : 0.35) * (m.mine ? 0.7 : 1) * (this.rampart.fallen && merlonAt(this.rampart, b.x)?.down ? 0.55 : 1)) return;
    const by = m.by, from = Math.abs(wrap(Math.atan2(-m.vx, -m.vz) - this.look(b))), front = from < 1.3;
    let blocked;
    if (b.isPlayer) blocked = b.state === 'guard' && (front || b.roof);
    else if (b.roof && b.state === 'idle') blocked = this.rand() < ROOF.stops; // (from whatever side it comes)
    else {
      let chance = front && !b.routing ? 0.5 + (b.st.guard - 0.5) * 0.5 + (b.unit && b.unit.order === 'wall' ? 0.36 : 0) : 0.04;
      if (b.st.bow || b.st.shoots || b.beast) chance = 0; // no shield
      if (m.mine) chance *= (m.head ? 0.45 : 0.85) * (1 - m.pierce); // (he picks his spot)
      if (b.state === 'attack') chance *= 0.5; else if (b.speed > 3.5 && !b.mounted) chance *= 0.65; // at a run the shield is anywhere
      blocked = this.rand() < chance;
    }
    if (blocked) {
      // a pilum in the shield drags the arm down
      b.stamina = Math.max(5, b.stamina - (m.mine ? 10 : m.lead ? 5 : m.arrow ? 3 : m.heavy ? 18 : 9) * (b.isPlayer ? b.worth.guard : 1));
      if (!b.isPlayer && b.state === 'idle' && !b.roof) { b.state = 'block'; b.stateT = 0; this.setAnim(b, 'block', 0); }
      this.events.push({ type: 'block', a: by, b, missile: true, arrow: m.arrow, lead: m.lead });
      return;
    }
    let dmg = m.lead ? (27 + this.rand() * 14) * SLING.harm * (1 - b.st.armour * SLING.through) * TUNE.arrow : m.arrow ? (27 + this.rand() * 14) * (1 - b.st.armour * 0.9) * TUNE.arrow : (26 + this.rand() * 14) * (m.heavy ? 1.25 : 1) * (1 - b.st.armour * 0.75) * TUNE.missile;
    if (m.mine) { dmg = m.harm * (0.86 + this.rand() * 0.28) * (1 - b.st.armour * 0.85 * (1 - m.pierce)) * (m.head ? m.skull : 1) * (m.fire ? ARCHER.fire : 1); if (m.fire && b.unit) b.unit.shock += 0.7; }
    else if (by.isPlayer) dmg *= 2.4 * by.worth.cast; else if (by.st.skirmish || (by.st.harry && !m.arrow)) dmg *= LOOSE.arm; // (they do nothing else all day)
    if (b.beast) { if (!m.lead) this.events.push({ type: 'wound', a: by, b, dmg, side: front ? 'front' : 'rear', kind: 'throw', missile: true, arrow: m.arrow, head: m.head }); return this.herd.struck(m, b, by, dmg, front); }
    if (b.isPlayer && b.mounted && this.rand() < HORSE.share) return this.hurtHorse(b, dmg, by);
    b.hp -= dmg; b.lastHitBy = by;
    if (b.unit) b.unit.shock += m.arrow ? 0.22 : 0.3;
    this.events.push({ type: 'wound', a: by, b, dmg, side: front ? 'front' : 'rear', kind: 'throw', missile: true, arrow: m.arrow, lead: m.lead, head: m.head });
    if (b.hp <= 0) return this.kill(b, by, 'front', m.lead ? 'shot' : m.arrow ? 'arrow' : 'javelin');
    if (b.state !== 'attack' || b.isPlayer) { b.state = 'hit'; b.stateT = 0; this.setAnim(b, 'hit', 0); }
  }

  // ---------- cavalry ----------
  /**
   * Horse ordered to charge work in passes: choose a victim (for preference one already fighting, or
   * archers), swing round to a flank if it is formed and facing them, ride through it, fight for a
   * few seconds while the shock lasts, then pull out, re-form and come again.
   */
  updateCavalry(u, dt) {
    const c = u.cav || (u.cav = { phase: 'pick', t: 0 });
    c.t += dt; if (u.hunting) { c.phase = 'pick'; return; }
    const tg = c.target, F = this.rampart ? null : this.fronts;
    if (c.phase !== 'pick' && (!tg || tg.routed || tg.alive === 0)) { c.phase = 'pick'; c.t = 0; }
    if (c.phase === 'pick') {
      let best = null, bd = 1e9;
      for (const e of this.units) {
        if (e.team === u.team || e.alive === 0 || e.routed || (u.prey && !u.prey.routed && u.prey.alive > 0 && e !== u.prey)) continue;
        const d = Math.hypot(e.cx - u.cx, e.cz - u.cz) - (e.engaged ? 30 : 0) - (e.bow ? 22 : 0) + (e.order === 'wall' ? 25 : 0) + (e.spears && !e.engaged ? 20 : 0) + (e.beasts ? 70 : 0) + (F && F.barred(u, u.cx, u.cz, e.cx, e.cz, 4) ? 12 : 0) + this.whirl.taken(u, e);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) return;
      c.target = best; c.t = 0;
      // a formed body facing us is not ridden at head on: go round
      const bearing = Math.atan2(u.cx - best.cx, u.cz - best.cz), frontal = Math.abs(wrap(bearing - best.facing)) < 1.0;
      const through = F && F.barred(u, u.cx, u.cz, best.cx, best.cz, 4); // (nor is anybody, over the backs of our own men)
      if (through || (frontal && !best.mounted && !best.bow && !best.engaged)) { c.phase = 'flank'; c.round = null; c.side = wrap(bearing - best.facing) >= 0 ? 1 : -1; if (u.id % 2 && !through) c.side = -c.side; if (!through) c.side = this.whirl.end(u, best, c.side); }
      else this.launch(u, c);
      return;
    }
    if (c.phase === 'flank') {
      // a point off the victim's shoulder and a little behind it
      const f = tg.facing, wx = tg.cx + Math.cos(f) * c.side * 30 - Math.sin(f) * 14, wz = tg.cz - Math.sin(f) * c.side * 30 - Math.cos(f) * 14;
      const d = Math.hypot(wx - u.anchor.x, wz - u.anchor.z), by = F && F.round(u, u.anchor.x, u.anchor.z, wx, wz, null, c, true, 5), mx = by ? by.x : wx, mz = by ? by.z : wz;
      u.facing += clamp(wrap(Math.atan2(mx - u.cx, mz - u.cz) - u.facing), -1.2 * dt, 1.2 * dt);
      this.moveAnchor(u, mx, mz, 7.5, dt);
      if (d < 5 || c.t > 18 || (tg.engaged && !(F && F.barred(u, u.cx, u.cz, tg.cx, tg.cz, 4)))) this.launch(u, c);
    } else if (c.phase === 'charge') {
      const along = (u.cx - tg.cx) * c.dx + (u.cz - tg.cz) * c.dz;
      let v = 0; for (const a of u.agents) if (!a.dead && !a.gone) v += a.speed;
      if (along > Math.min(5, c.on - 1) || c.t > 10 || (c.t > 2.5 && v / u.alive < 2.6)) { c.phase = 'melee'; c.t = 0; if (tg.mounted) this.whirl.carry(u, c); }
    } else if (c.phase === 'melee') {
      // the two sides have drifted apart: form up and go in again
      if (tg.mounted) { c.lost = u.agents.some((a) => a.target && !a.dead && !a.gone) ? 0 : (c.lost || 0) + dt; if (c.lost > 2) { c.lost = 0; c.phase = 'pick'; c.t = 0; return; } }
      if (c.t > 7 && !tg.mounted) {
        // out the way we came, or straight on if we are already through
        let ax = u.cx - tg.cx, az = u.cz - tg.cz; const d = Math.hypot(ax, az) || 1; ax /= d; az /= d;
        if (F && F.barred(u, u.cx, u.cz, u.cx + ax * 30, u.cz + az * 30)) { const w = [[-ax, -az], [az, -ax], [-az, ax]].find(([x, z]) => !F.barred(u, u.cx, u.cz, u.cx + x * 30, u.cz + z * 30)); if (w) [ax, az] = w; } // (not over our own men)
        u.anchor.x = clamp(u.cx + ax * 34, -135, 135); u.anchor.z = clamp(u.cz + az * 34, -135, 135);
        u.facing = Math.atan2(-ax, -az);
        c.phase = 'withdraw'; c.t = 0;
      }
    } else if (c.phase === 'withdraw') {
      if (Math.hypot(u.cx - u.anchor.x, u.cz - u.anchor.z) < 7 || c.t > 8) { c.phase = 'pick'; c.t = 0; }
    }
  }
  launch(u, c) {
    const tg = c.target, d = Math.hypot(tg.cx - u.cx, tg.cz - u.cz) || 1;
    c.dx = (tg.cx - u.cx) / d; c.dz = (tg.cz - u.cz) / d;
    let on = 16; // straight through him and out beyond, unless our own men are at the other side of him
    if (!this.rampart) for (const v of this.units) if (v.team === u.team && !v.mounted && !v.mates && v.alive > 0 && !v.routed) { const rx = v.cx - tg.cx, rz = v.cz - tg.cz, far = rx * c.dx + rz * c.dz; if (far > 0 && far < 26 && Math.abs(rx * c.dz - rz * c.dx) < this.fronts.reach(v, c.dz, -c.dx) + 4) on = Math.min(on, Math.max(2, far - this.fronts.reach(v, c.dx, c.dz) - 3)); }
    c.gx = tg.cx + c.dx * on; c.gz = tg.cz + c.dz * on; c.on = on;
    u.facing = Math.atan2(c.dx, c.dz); u.anchor.x = u.cx; u.anchor.z = u.cz; this.frontToCentre(u);
    c.phase = 'charge'; c.t = 0;
    this.events.push({ type: 'cavcharge', unit: u, team: u.team, target: tg });
  }

  updateRider(a, dt) {
    const u = a.unit, st = a.st, c = u.order === 'charge' ? u.cav : null, phase = c ? c.phase : 'form';
    a.stateT += dt; a.cooldown -= dt; a.think -= dt; a.flanked = Math.max(0, a.flanked - dt);
    if (a.state === 'idle') a.stamina = Math.min(100, a.stamina + 7 * dt);
    if (a.routing) return this.flee(a, dt);

    const ring = u.ring?.on ? place(a, u, this._ring || (this._ring = {})) : null;
    if (a.think <= 0) {
      a.think = 0.25 + this.rand() * 0.15;
      const range = ring ? 2.6 : phase === 'flank' || phase === 'withdraw' ? 0 : phase === 'charge' ? 3.2 : phase === 'melee' ? 9 : u.mates ? 10 : u.order === 'advance' ? 9 : 5;
      let best = null, bd = Infinity;
      if (range) this.near(a.x, a.z, range, (b, d2) => { if (b.team === a.team || b.yielded || b.beast) return; const sc = d2 + (b === a.target ? -2 : b.claims > 1 ? 14 : 0); if (sc < bd) { bd = sc; best = b; } });
      a.target = u.hunting ? this.pursuit.quarry(a) : best;
      if (phase === 'melee' && c.target?.mounted && (!best || best.mounted) && this.whirl.on(a, best)) a.target = this.whirl.pick(a, c.target) || best;
    }
    let t = a.target;
    const content = this.content(a);
    if (t && (t.dead || t.gone || t.yielded || content)) t = a.target = null;

    const slot = this.slotPos(u, a.slot, a._s || (a._s = {}));
    let gx = slot.x, gz = slot.z, max, face = u.facing, arrive = 0.5, whirl = null;
    const ds = Math.hypot(gx - a.x, gz - a.z);
    if (u.hunting && t) { // straight at him, and through him if he will not stop
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
      gx = t.x + (dx / d) * 2; gz = t.z + (dz / d) * 2; max = d > 8 ? st.speed : Math.min(st.speed, 7); arrive = 0.5; face = Math.atan2(dx, dz);
    } else if (a.colours !== null && a.colours.team !== a.team && this.standards.errand(a, WAY)) { gx = WAY.x; gz = WAY.z; max = WAY.run ? st.speed * 0.8 : 3; arrive = 2; face = Math.atan2(gx - a.x, gz - a.z);
    } else if (ring) { gx = ring.x; gz = ring.z; max = ring.pace; arrive = 0.2;
    } else if (phase === 'charge') {
      // every rider holds his place in the line and rides for a point beyond the enemy
      const wide = this.whirl.opens(u, c.target), ox = slot.x - u.anchor.x, oz = slot.z - u.anchor.z, off = (ox * c.dz - oz * c.dx) * (wide - 1);
      gx = c.gx + ox + c.dz * off; gz = c.gz + oz - c.dx * off; max = st.speed; arrive = 2;
    } else if (phase === 'flank' || phase === 'withdraw') max = ds > 3 ? st.speed : 6;
    else if (phase === 'melee' && a.bearer && c.target?.mounted && !this.rampart && !u.mates) { const g = this.whirl.bear(a, u, c.target); gx = g.x; gz = g.z; max = g.max; arrive = g.arrive;
    }else if (phase === 'melee' && c.target?.mounted && this.whirl.on(a, t) && (whirl = this.whirl.step(a, t, dt))) { gx = whirl.x; gz = whirl.z; max = whirl.max; arrive = whirl.arrive;
    } else if (t && (phase === 'melee' || Math.hypot(slot.x - t.x, slot.z - t.z) < (u.mates ? 9 : u.order === 'advance' ? 8 : 4))) {
      const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1e-3, stand = st.reach * 0.8 + (t.mounted ? 0.5 : 0);
      gx = t.x - (dx / d) * stand; gz = t.z - (dz / d) * stand; max = d > 6 ? st.speed * 0.7 : 3.4; arrive = 0.35; face = Math.atan2(dx, dz);
      if (t.mounted) {
        // horse against horse: not nose to nose, where neither can reach, but up alongside, his man on the sword side if he can have him there
        const side = a.pass || (a.pass = a.seed < 0.75 ? 1 : -1); // (his own right is -cos, +sin of the way he is going)
        gx = t.x + (dz / d) * STEED.beside * side + (dx / d) * 0.6; gz = t.z - (dx / d) * STEED.beside * side + (dz / d) * 0.6;
        if (d < 2) { face = a.yaw; if (Math.abs(wrap(Math.atan2(dx, dz) - a.yaw)) > 0.9) { gx = a.x; gz = a.z; } }
      }
      if (d < 9 && d > stand + 0.4 && this.horseAhead(a, dx / d, dz / d)) max = 0; // (no room: he sits his horse behind the others until there is)
    } else max = u.order === 'follow' ? (u.mates && ds > 5 ? st.speed + 1 : ds > 4 ? 7 : 3) : u.order === 'go' ? (u.dest.run ? (ds > 2 ? st.speed : 6) : ds > 3 ? 6 : 3.4) : ds > 9 ? st.speed * 0.8 : ds > 2.5 ? 4 : 1.7;
    if (content) { gx = a.x; gz = a.z; max = 0; face = a.yaw; }

    const busy = a.state !== 'idle';
    if (busy) this.advanceState(a, dt);
    if (a.dead) return;
    if (a.state === 'hit' || a.state === 'stagger') max *= 0.5;

    if (!busy && ring?.loose && a.cooldown <= 0 && (a.ammo > 0 || a.arrows > 0) && u.ring.tg.alive > 0) {
      if (a.st.shoots) this.startShot(a, u.ring.tg); else this.startThrow(a, u.ring.tg);
    } else if (!busy && a.throwAt !== undefined && this.time >= a.throwAt) {
      const foe = a.throwFoe; a.throwAt = undefined;
      if (a.ammo > 0 && foe && foe.alive > 0) this.startThrow(a, foe);
    } else if (!busy && t && a.cooldown <= 0) {
      const d = Math.hypot(t.x - a.x, t.z - a.z) - (t.mounted ? 0.45 : 0);
      if ((whirl ? this.whirl.finds(a, t, st.reach + 0.1, 0.3) : d < st.reach + 0.2) && (t.isPlayer ? t.harried <= 0 : this.pressing(t) < 2)) { this.startAttack(a, t); a.cooldown = -1; }
    }
    this.ride(a, gx, gz, max, face, dt, arrive);
    if (st.lancer && a.speed > TILT.pace && a.state === 'idle' && !a.bearer) tilt(this, a);
    if (a.speed > 4.2) this.rideDown(a);
    this.gait(a, dt);
    if (a.state === 'idle') { this.setAnim(a, t ? 'guard' : 'stand', a.animT); a.animT += dt; }
  }

  /** A horse goes where it is pointed: it turns through an arc, gathers and loses speed gradually, and cannot sidestep. */
  ride(a, gx, gz, maxSpeed, face, dt, arrive) {
    if (this.heavy.deep) maxSpeed = this.going(maxSpeed, true);
    if (this.ways && a.in) { const w = this.street(a, gx, gz); if (w) { gx = w.x; gz = w.z; } }
    const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz);
    let want = 0, heading = face;
    if (this.ground) maxSpeed = this.ground.pace(a.x, a.z, Math.sin(a.yaw), Math.cos(a.yaw), maxSpeed, true);
    if (d > arrive) { heading = Math.atan2(dx, dz); want = Math.min(maxSpeed, Math.max(1.4, d * 1.1)); }
    if (this.herd) { const f = this.herd.shy(a, heading); if (f) { heading += f.turn; want *= f.pace; } } // (no horse will go up to an elephant)
    if (this.hasMounted && !this.rampart) heading += this.whirl.bend(a);
    const off = wrap(heading - a.yaw);
    if (Math.abs(off) > 0.8) want = Math.min(want, 3.2); // collect before a tight turn
    const turn = (a.speed > 6 ? 1.25 : a.speed > 2.5 ? 2.2 : 3) * dt;
    a.yaw = wrap(a.yaw + clamp(off, -turn, turn));
    const acc = (want > a.speed ? 4.2 : 8.5) * dt;
    a.speed = Math.max(0, a.speed + clamp(want - a.speed, -acc, acc));
    const push = this.crowding(a);
    a.vx = Math.sin(a.yaw) * a.speed + push.x * 2.6; a.vz = Math.cos(a.yaw) * a.speed + push.z * 2.6;
    a.x += a.vx * dt; a.z += a.vz * dt; this.solid(a, push, dt);
  }
  /** Bodies are solid: whatever the crowd wants, two of them are not left standing in the same place. */
  solid(a, push, dt) { const k = Math.min(0.5, dt * (a.mounted ? 14 : BODY.firm)), cap = a.mounted ? 0.12 : 0.06; a.x += clamp(push.cx * k, -cap, cap); a.z += clamp(push.cz * k, -cap, cap); }

  /** The horse's own animation: its gait follows its speed. */
  /** How far his weapon carries: a spearman's, until he has only his sword. */
  reach(a) { return a.sword ? SPEAR.sword : a.st.reach; }
  /** The shaft goes, and he must make do with his sword. */
  shiver(a, chance) {
    if (!a.st.spear || a.sword || a.bearer || a.dead || this.rand() >= chance) return;
    a.sword = true; a.cooldown = Math.max(a.cooldown, 0.7); this.events.push({ type: 'shiver', a });
  }
  gait(a, dt, dir = 1) {
    const T = this.T, v = a.speed, was = a.hAnim;
    const rate = (g) => (g === 'hGallop' ? clamp(v / T.hGallop.speed, 0.7, 1.35) : g === 'hCanter' ? clamp(v / T.hCanter.speed, 0.75, 1.3) : g === 'hTrot' ? clamp(v / T.hTrot.speed, 0.7, 1.35) : g === 'hWalk' ? clamp(v / T.hWalk.speed, 0.6, 1.7) : 1);
    // standing or walking, a horse that is struck throws its head and flinches
    if (a.hFlinch > 0) a.hFlinch -= dt;
    const next = a.hFlinch > 0 && v < 1.2 ? 'hHit' : v > (was === 'hGallop' ? 6.6 : 7.2) && dir > 0 ? 'hGallop' : v > (was === 'hGallop' || was === 'hCanter' ? 4.1 : 4.7) && dir > 0 ? 'hCanter' : v > (was === 'hWalk' || was === 'hIdle' ? 2.6 : 2.2) && dir > 0 ? 'hTrot' : v > 0.3 ? 'hWalk' : 'hIdle';
    if (next !== was) {
      // one stride is blended into the next; a change of mind half way goes back the way it came
      if (a.hBlend > 0 && next === a.hPrev) { const t = a.hT; a.hT = a.hPrevT; a.hPrevT = t; a.hBlend = 1 - a.hBlend; }
      else { a.hPrevT = a.hT; a.hBlend = 1; if (next === 'hIdle') a.hT = a.seed * 3; else if (next === 'hHit') a.hT = 0; }
      a.hPrev = was; a.hAnim = next;
    }
    a.hT += dt * dir * rate(next);
    if (a.hBlend > 0) { a.hBlend = Math.max(0, a.hBlend - dt / 0.3); a.hPrevT += dt * dir * rate(a.hPrev); }
  }

  /** The player's horse with nobody on its back: it stands where it was left, and comes when it is called. */
  looseHorse(p, h, dt) {
    if (h.dead) { h.hT += dt; return; }
    let want = 0;
    if (h.called) {
      const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz);
      if (p.dead || d < 2.4) h.called = false;
      else {
        const off = wrap(Math.atan2(dx, dz) - h.yaw), turn = (h.speed > 5 ? 1.9 : 3) * dt;
        h.yaw = wrap(h.yaw + clamp(off, -turn, turn));
        want = Math.abs(off) > 1 ? 1.8 : clamp((d - 1.4) * 1.5, 1.6, 8.8); // turn first, then come on, easing up on arrival
      }
    }
    const acc = (want > h.speed ? 5 : 8) * dt;
    h.speed += clamp(want - h.speed, -acc, acc);
    if (h.speed > 0.02) {
      const push = this.crowding(h);
      // it shoulders its way through a press of men where a ridden horse would be held up
      h.x = clamp(h.x + (Math.sin(h.yaw) * h.speed + push.x * 1.3) * dt, -140, 140);
      h.z = clamp(h.z + (Math.cos(h.yaw) * h.speed + push.z * 1.3) * dt, -140, 140);
      if (this.town) this.townEdge(h);
      if (this.houses) this.houseEdge(h, dt);
    }
    this.gait(h, dt);
  }

  /** A horse at speed bowls over whoever is in front of it, unless they are braced to receive it. */
  rideDown(a) {
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), power = clamp(a.speed / 9, 0.4, 1.15) * (this.ground ? this.ground.weight(a) : 1);
    this.near(a.x + fx * 1.15, a.z + fz * 1.15, 1.0, (b) => {
      if (b.team === a.team || b.dead || b.yielded || this.time - b.bumped < (b.isPlayer ? 3.6 : 1.2) || a.speed < 4.2) return; // (the player is given the time to get up and look round)
      b.bumped = this.time; const pace = a.speed;
      const ub = b.unit;
      if (b.beast) { a.speed *= 0.2; return; }
      if (b.mounted) { a.speed *= 0.5; b.speed *= 0.6; this.events.push({ type: 'impact', a, b, power: power * 0.5 }); return; }
      // men standing in formation with their faces to the horse take it on their shields, and may get a blade into it
      const facing = Math.abs(wrap(Math.atan2(a.x - b.x, a.z - b.z) - b.yaw)) < 1.1;
      let brace = 1;
      if (b.isPlayer) brace = b.state === 'guard' && facing ? 0.3 : 1;
      else if (ub && !ub.routed && facing && !b.routing && b.state !== 'stagger') brace = ub.order === 'wall' ? 0.3 : ub.order === 'hold' || ub.order === 'advance' ? 0.6 : 0.9;
      if (b.routing) brace = 1.4;
      const set = b.st.spear && !b.sword && !b.bearer && ub && !ub.routed && facing && !b.routing && brace <= 0.6; // points down, and the ranks behind them
      if (set) brace *= SPEAR.blunt;
      const dmg = (20 + this.rand() * 16) * power * brace * (1 - b.st.armour * 0.5) * TUNE.impact * (1 + (a.unit?.dash || 0));
      a.speed *= set ? 0.15 : brace < 0.5 ? 0.3 : brace < 0.8 ? 0.5 : 0.68;
      if (ub) { const rear = Math.abs(wrap(Math.atan2(a.x - ub.cx, a.z - ub.cz) - ub.facing)) > 1.7; ub.shock += (0.4 + (rear ? 0.45 : 0)) * power * brace; }
      b.hp -= dmg; b.lastHitBy = a;
      b.vx += fx * a.speed * 0.5; b.vz += fz * a.speed * 0.5;
      this.events.push({ type: 'impact', a, b, power: power * brace });
      if (b.hp <= 0) { this.kill(b, a, facing ? 'front' : 'rear', 'impact'); b.sx = fx * pace * 0.5; b.sz = fz * pace * 0.5; b.hop = 0.12 + 0.3 * power; }
      else if (b.isPlayer && brace < 0.5 && b.stamina > 12) b.stamina = Math.max(4, b.stamina - 34); // he had his shield up and his feet set: it costs him his wind, and the horse has stopped in front of him
      else if (brace > 0.5 || b.isPlayer) { b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0); }
      else { b.stamina = Math.max(5, b.stamina - 22); b.state = 'block'; b.stateT = 0; if (!b.isPlayer) this.setAnim(b, 'block', 0); }
      if (brace < 0.8 && !b.isPlayer && this.rand() < (set ? SPEAR.set : 0.3)) {
        const deep = set ? SPEAR.wound * power : 1;
        if (set) { this.events.push({ type: 'spitted', a, b }); this.shiver(b, SPEAR.shiver); }
        if (a.isPlayer) { this.hurtHorse(a, (22 + this.rand() * 16) * TUNE.lethality * 2 * deep, b); return; }
        a.hp -= (22 + this.rand() * 16) * TUNE.lethality * 2 * deep * (1 - a.st.armour * 0.5); a.lastHitBy = b;
        if (a.unit) a.unit.shock += set ? 0.8 : 0.4;
        if (a.hp <= 0) this.kill(a, b, 'front'); else { a.state = 'hit'; a.stateT = 0; this.setAnim(a, 'hit', 0); }
      }
    });
  }

  // ---------- player ----------
  /** Gives the player a cavalry spear, in his hand or not. (Call it after equip.) */
  arm(inHand = true) { if (this.player) this.lance = new Lance(this, this.player, inHand); }
  /** Gives him a bow and arrows. (After equip and arm.) */
  armBow() { if (this.player) this.archer = new Bow(this, this.player); }
  playerTurn(p, dt) {
    if (this.archer) { if (this.input.swap && p.bow) { this.archer.away(true); this.input.swap = false; } this.archer.step(dt); } this.input.bow = false;
    if (this.lance) { if (this.input.swap) this.lance.swap(); this.lance.step(dt); } this.input.swap = false;
    if (!(p.saddling > 0)) return this.updatePlayer(p, dt);
    // getting up or down he can do nothing else, unless a blow puts an end to it
    const I = this.input; p.saddling = p.state === 'hit' || p.state === 'stagger' ? 0 : p.saddling - dt;
    I.mount = I.throw = I.bash = false; I.strike = 0;
    this.input = { ...I, mx: 0, mz: 0, fwd: p.mounted && p.speed > 0.4 ? -1 : 0, turn: 0, sprint: false, attack: false, block: false, poise: false, rally: false, call: false };
    this.updatePlayer(p, dt); this.input = I;
  }
  updatePlayer(p, dt) {
    const I = this.input, T = this.T, w = p.worth;
    if (p.hitch > 0) p.hitch -= dt; else p.stateT += dt; // (the blade drags for an instant in whatever it met)
    p.harried -= dt; p.bashWait -= dt; I.strike = Math.max(0, I.strike - dt);
    const bash = I.bash; I.bash = false;
    if (p.mounted && bash) this.spurAt(p);
    if (I.rally) { I.rally = false; this.rallyCall(); }
    if (this.walls && this.walls.turn(p, dt, bash)) return;
    if (p.piece) return this.throwers.turn(p, dt);
    if (p.aloft) {
      // up at a bolt-thrower: it follows his eye and is loosed by the attack button (see scorpionStep); E leaves it, and him on the tower
      const down = I.mount && p.mountWait <= 0; p.mountWait -= dt; I.mount = I.call = I.throw = false;
      if (p.state === 'hit' || p.state === 'stagger') this.advanceState(p, dt); else p.state = 'idle';
      p.stamina = Math.min(100, p.stamina + 11 * w.breath * dt);
      if (down) return this.takeGun(p, null);
      return this.tendGun(p, dt);
    }

    p.roof = !!this.rampart && !p.target && this.roofed(p) && !this.agents.some((b) => b.team !== p.team && !b.dead && !b.gone && !b.in && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 25);
    if (p.state === 'attack' || p.state === 'hit' || p.state === 'stagger') {
      this.advanceState(p, dt);
      // once a blow has done its work the next can follow, or the shield come up, without waiting out the swing
      if (p.state === 'attack' && p.struck && (p.kind !== 'throw') && (p.stateT - T[p.kind].hit) * p.rate > (FOLLOW[p.landed] ?? 0.4) + (p.lance ? LANCE.after : 0)) {
        if (I.block) this.playerGuard(p); else if ((I.attack || I.strike > 0) && p.stamina > 8) this.playerDraw(p); else if (p.stopped) p.state = 'idle';
      }
    } else if (p.state === 'chamber' && p.kind === 'throw') {
      // a javelin up and ready: the longer he looks along it, the truer it goes. It leaves when the key is let go
      const back = T.throw.chamber;
      p.animT = Math.min(p.stateT, back); p.steady = 1 - 0.85 * clamp(((p.stateT - back) * w.aim) / 0.9, 0, 1); // (how much of a hasty throw's waywardness is left)
      p.cast = this.castAt(p);
      if (I.block) this.playerGuard(p); // thought better of it
      else if (!I.poise && p.stateT >= back) {
        p.aim = p.cast.at; p.state = 'attack'; p.rate = 1; p.struck = p.stopped = false; p.victim = null; p.stateT = back; p.ammo--; p.stamina = Math.max(0, p.stamina - 10);
        this.events.push({ type: 'throw', a: p, lead: back });
      }
    } else if (p.state === 'chamber' && p.kind === 'shoot') this.archer.drawn(dt);
    else if (p.state === 'chamber') {
      // weapon drawn back; holding longer adds weight to the blow, up to a point
      const info = T[p.kind];
      p.animT = Math.min(p.stateT, info.chamber);
      p.charge = 0.85 + 0.45 * clamp(((p.stateT - info.chamber) * w.draw) / 0.7, 0, 1);
      if (I.block) this.playerGuard(p);
      else if (!I.attack && p.stateT >= info.chamber) {
        p.state = 'attack'; p.rate = 1; p.struck = p.stopped = false; p.landed = null; p.victim = null;
        p.stateT = info.chamber; p.stamina = Math.max(0, p.stamina - 12 * w.wind);
      } else if (p.stateT > 3.5 && !p.couched) p.state = 'idle';
    } else if (p.state === 'guard') {
      p.stamina = Math.min(100, p.stamina + 5 * w.breath * dt);
      if (bash) this.playerBash(p); else if (!I.block) p.state = 'idle';
    } else {
      p.stamina = Math.min(100, p.stamina + (I.sprint && p.speed > 3 ? -9 * (this.ground ? this.ground.toil(p) : 1) : 11 * w.breath) * dt);
      if (bash && this.playerBash(p)) { /* (he is on his way) */ }
      else if (I.block) this.playerGuard(p);
      else if (I.throw && p.bow && !this.potMark(p, I.aim) && p.worth.pitch) this.archer.light();
      else if (I.throw && this.potMark(p, I.aim)) this.throwPot(p, this.potMark(p, I.aim));
      else if (I.throw && p.ammo > 0) {
        this.archer?.away();
        p.state = 'chamber'; p.kind = 'throw'; p.stateT = 0; p.charge = 1; p.cast = null;
      }
      else if ((I.attack || I.strike > 0) && p.stamina > 8) this.playerDraw(p);
      I.throw = false;
    }

    // getting up and down
    p.mountWait -= dt;
    const h = p.horse, wants = I.mount, call = I.call; I.mount = I.call = false;
    if (call && h && !p.mounted) { if (!h.dead) h.called = true; this.events.push({ type: 'call', refused: h.dead ? 'dead' : null }); }
    const fallen = wants && p.mountWait <= 0 && !p.getDown && this.standards.by(p);
    if (fallen) { p.mountWait = 0.4; this.standards.stoop(p, fallen); return p.mounted ? this.ridePlayer(p, dt) : undefined; }
    const task = wants && (p.work ? null : p.mountWait <= 0 && this.taskBy(p));
    if (wants && p.work) { this.leaveWork(p); p.mountWait = 0.3; return; }
    if (task) { p.mountWait = 0.4; this.takeWork(p, task); return; }
    const lad = wants && this.ladderBy(p);
    if (lad) { p.shove = lad; p.shoveYaw = this.town.side > 0 ? Math.PI : 0; this.events.push({ type: 'shove' }); }
    else if (wants && h && p.mountWait <= 0 && (p.state === 'idle' || p.state === 'guard')) {
      if (p.mounted) { if (Math.abs(p.speed) < 3) this.unhorse(p, 'down'); else { p.getDown = true; this.events.push({ type: 'mount', reining: true }); } }
      else if (!h.dead && (h.x - p.x) ** 2 + (h.z - p.z) ** 2 < MOUNT_REACH * MOUNT_REACH) {
        p.mounted = true; p.r = 0.8; p.x = h.x; p.z = h.z; p.yaw = h.yaw; p.speed = Math.min(h.speed, 2); p.rein = 0; p.getDown = false; p.vx = p.vz = 0; p.mountWait = SADDLE.up; p.saddling = SADDLE.up; p.state = 'idle'; p.stateT = 0;
        p.hAnim = h.hAnim; p.hT = h.hT; p.hPrev = h.hPrev; p.hPrevT = h.hPrevT; p.hBlend = h.hBlend; h.called = false;
        this.events.push({ type: 'mount' });
      } else this.events.push({ type: 'mount', refused: h.dead ? 'dead' : 'far' });
    }
    if (p.mounted) return this.ridePlayer(p, dt);
    if (p.work && this.workStep(p, dt)) return;

    const moving = Math.hypot(I.mx, I.mz) > 0.05;
    let max = I.sprint && p.stamina > 5 && p.state === 'idle' ? 5.0 : 3.1; if (this.heavy.deep && !p.in) max = this.going(max, false);
    if (this.rampart?.ditch && !p.in && !(p.climb > 0) && this.inDitch(p.x, p.z)) max *= DITCH.slow;
    if (p.state === 'guard' || p.state === 'chamber') max = p.bow ? 1.5 * w.bowWalk : 1.8; else if (p.state === 'attack') max = p.kind === 'bash' && !p.struck ? 4.2 : 1.5; else if (p.state === 'hit' || p.state === 'stagger') max = 0.5; else if (p.stoops) max = 0.9;
    const gx = p.x + I.mx * 4, gz = p.z + I.mz * 4;
    const fighting = p.state !== 'idle';
    const face = fighting || !moving ? I.aim : Math.atan2(I.mx, I.mz);
    // forward = +1 when moving the way the body faces; lets the view play the stride backwards when backing off
    p.forward = moving ? Math.cos(wrap(Math.atan2(I.mx, I.mz) - p.yaw)) : 1;
    this.move(p, moving ? gx : p.x, moving ? gz : p.z, max, moving || fighting ? face : p.yaw, dt, 0.01);
    if (fighting) p.yaw = wrap(p.yaw + clamp(wrap(I.aim - p.yaw), -10 * dt, 10 * dt));
    p.x = clamp(p.x, -140, 140); p.z = clamp(p.z, -140, 140);
  }

  /**
   * What a javelin the player has ready would be thrown at: the man under his eye, or failing him the ground there. Before
   * he has taken aim (a quick tap of the key) it is the nearest enemy anywhere in that direction. { at, d, foe, far }
   */
  castAt(p) {
    const I = this.input, most = MISSILE.range + 4, quick = !I.mark || p.stateT < 0.45, reach = I.mark ? Math.hypot(I.mark.x - p.x, I.mark.z - p.z) : 20;
    let best = null, bs = 1e9, bd = 0, past = false;
    for (const b of this.agents) {
      if (b.team === p.team || b.dead || b.gone) continue;
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), off = Math.abs(wrap(Math.atan2(dx, dz) - I.aim));
      if (d <= 5 || off > 0.3) continue;
      const under = d * Math.sin(off) < (b.mounted ? 1.3 : 0.9) && d < reach + 3;
      if (d >= most) { past ||= under; continue; }
      const score = under ? Math.abs(reach - d) - 1000 : quick ? d + off * 60 : 1e9;
      if (score < bs) { bs = score; best = b; bd = d; }
    }
    if (best) return { at: best, d: bd, foe: best, far: false };
    const d = clamp(I.mark ? reach : 20, 6, most);
    return { at: { x: p.x + Math.sin(I.aim) * d, z: p.z + Math.cos(I.aim) * d, vx: 0, vz: 0, y: null }, d, foe: null, far: past || reach > most };
  }

  playerGuard(p) { if (p.bow) { if (this.archer.eased) return; this.archer.away(); } p.state = 'guard'; p.stateT = 0; p.blockDir = this.input.blockDir; }
  playerDraw(p) { if (p.bow) return this.archer.nock(); if (this.lance?.swapT > 0 || this.archer?.swapT > 0) return; p.state = 'chamber'; p.stateT = 0; p.kind = p.lance ? (this.input.attackDir === 'overhead' ? 'overhead' : 'thrust') : this.input.attackDir; p.charge = 1; this.input.strike = 0; }
  /** The player drives his horse at the man in front, from a halt or a walk. */
  spurAt(p) {
    if (p.bashWait > 0 || p.stamina < BASH.cost * p.worth.bash || p.speed > SURGE.pace || p.speed < -0.2 || p.state === 'hit' || p.state === 'stagger') return;
    p.surge = SURGE.time; p.bashWait = SURGE.again; p.stamina -= BASH.cost * p.worth.bash; p.getDown = false;
    this.events.push({ type: 'surge', a: p });
  }
  /** The horse's shoulder meets them: they are thrown aside, but for men with locked shields, who may stand. */
  shoulder(p) {
    const hit = [];
    this.near(p.x, p.z, SURGE.reach + 0.6, (b, d2) => {
      if (b.team === p.team || b.dead || b.yielded || b.aloft || Math.abs(b.y - p.y) > 1.2) return;
      const off = Math.abs(wrap(Math.atan2(b.x - p.x, b.z - p.z) - p.yaw)), d = Math.sqrt(d2) - (b.mounted ? 0.6 : 0);
      if (d < SURGE.reach && off < SURGE.arc) hit.push([d + off, b]);
    });
    if (!hit.length) return;
    p.surge = 0; p.speed = 1.2;
    hit.sort((a, b) => a[0] - b[0]);
    for (const [, b] of hit.slice(0, SURGE.men)) {
      const braced = !b.mounted && b.unit?.order === 'wall' && b.state !== 'stagger' && !b.routing && Math.abs(wrap(Math.atan2(p.x - b.x, p.z - b.z) - b.yaw)) < 0.9 && this.rand() < 0.5;
      this.events.push({ type: 'bash', a: p, b, held: b.mounted || braced, braced });
      if (b.mounted) continue; // a horse does not mind it
      this.shoveBack(b, p, SURGE.shove * (braced ? 0.4 : 1)); b.stamina = Math.max(0, b.stamina - 25);
      if (braced) continue;
      b.hp -= SURGE.damage; b.lastHitBy = p;
      if (b.hp <= 0) this.kill(b, p, 'front', 'impact'); else { b.state = 'stagger'; b.stateT = 0; this.setAnim(b, 'stagger', 0); }
    }
  }
  /** The player puts his shoulder behind his shield and goes in. On foot only, and not from a ladder. */
  playerBash(p) {
    if (p.mounted || p.climb > 0 || p.bashWait > 0 || p.stamina < BASH.cost * p.worth.bash) return false;
    this.archer?.away();
    p.state = 'attack'; p.kind = 'bash'; p.stateT = 0; p.rate = 1; p.struck = p.stopped = false; p.landed = null; p.victim = null;
    p.stamina -= BASH.cost * p.worth.bash; p.bashWait = BASH.again + this.T.bash.hit;
    p.vx += Math.sin(p.yaw) * 2.5; p.vz += Math.cos(p.yaw) * 2.5;
    return true;
  }

  /** The ladder whose head the player, holding the wall, could heave away from where he stands. */
  ladderBy(p) {
    const R = this.rampart;
    if (!R || p.mounted || p.perch || p.rung || p.leap || p.goDown || p.team !== this.home || !p.in || this.depth(p.z) > R.d0 + 2.6 || p.y - this.heightAt(p.x, p.z) < 1) return null;
    return R.lanes.find((l) => l.up && !l.tower && Math.abs(l.x - p.x) < 1.5) || null;
  }
  /**
   * What the player, storming a wall on foot, could put his hands to here with E: { E } an engine, to push it with its
   * crew; { climb } a ladder that is up; { bear } one on its way to the wall or lying where it fell.
   */
  taskBy(p) {
    const R = this.rampart;
    if (!R || p.mounted || p.aloft || p.piece || p.dead || p.in || p.ladder != null || p.leap || (p.state !== 'idle' && p.state !== 'guard')) return null;
    const d = this.depth(p.z);
    for (let i = 0, best = null, bd = 9; i <= R.lanes.length; i++) {
      const l = R.lanes[i]; if (!l) { if (best) return best; break; }
      const dx = Math.abs(p.x - l.x);
      if (l.up && dx < (l.tower ? 2 : 3) && dx < bd && d > l.foot - (l.tower ? 4 : 5) && d < l.foot + 1.2) { best = { climb: i }; bd = dx; }
    }
    if (p.team === this.home) return null; // (a man of the garrison who is outside can come back up by one of their ladders, and no more)
    for (const E of R.engines) if (!E.done && !E.burning && Math.hypot(Math.max(0, Math.abs(p.x - E.x) - E.hw), Math.max(0, Math.abs(d - E.d) - E.hl)) < 2.2) return { E };
    for (let i = 0; i < R.lanes.length; i++) {
      const l = R.lanes[i]; if (l.tower || !l.placed || l.up || l.k > 0) continue;
      const s = Math.sin(l.yaw), c = Math.cos(l.yaw), along = clamp((l.fx - p.x) * s + (l.fz - p.z) * c, 0, R.ladder);
      if (Math.hypot(l.fx - s * along - p.x, l.fz - c * along - p.z) < 1.6) return { bear: i };
    }
    return null;
  }
  takeWork(p, task) {
    const R = this.rampart; p.work = task; p.station = false; p.state = 'idle'; p.stateT = 0;
    if (task.E) task.E.mate = p;
    else if (task.bear != null) {
      const l = R.lanes[task.bear], had = l.b0; if (l.b1) l.b1.bear = null;
      l.rest = 0; l.b1 = had || null; l.b0 = p; // (thrown down, others take a while to get hold of it again; not he)
       p.bear = task.bear; l.grip = false;
    }
    this.events.push({ type: 'work', kind: task.E ? task.E.kind : task.climb != null ? 'climb' : 'ladder' });
  }
  leaveWork(p) { p.work = null; p.station = false; p.bear = null; }
  /** Pushing, carrying or climbing, he needs only be left to it: stepping back, or raising sword or shield, lets go. True while he is at it. */
  workStep(p, dt) {
    const R = this.rampart, t = this.town, I = this.input, w = p.work, Z = (d) => t.front + d * t.side, inward = t.side > 0 ? 0 : Math.PI, d = this.depth(p.z);
    const l = w.climb != null ? R.lanes[w.climb] : w.bear != null ? R.lanes[w.bear] : null;
    const back = I.mz * t.side < -0.5, busy = w.climb == null && (I.attack || I.block || I.strike > 0 || p.state === 'attack' || p.state === 'chamber' || p.state === 'guard');
    const over = w.E ? w.E.done || w.E.burning : w.climb != null ? !l.up || p.in : l.up || l.b0 !== p;
    if (p.dead || back || busy || over || p.state === 'stagger') { this.leaveWork(p); return false; }
    let gx, gz, max = 3.4, face = inward;
    if (w.E) {
      const h = HAND[w.E.kind]; gx = w.E.x + h.x; gz = Z(w.E.d + h.d);
      p.station = Math.hypot(gx - p.x, gz - p.z) < 1.2;
    } else if (w.climb != null) {
      const dx = Math.abs(p.x - l.x); gx = l.x;
      gz = p.ladder != null ? Z(R.d0 + 1.6) : dx < 0.4 && d > l.foot - 1.6 && l.k >= 1 ? Z(l.foot + 0.3) : Z(l.foot - 0.9);
    } else if (l.grip) { gx = l.x; gz = Z(R.d0 - R.run - 0.6); max = 3; face = l.yaw; }
    else { gx = l.fx; gz = l.fz; face = Math.atan2(gx - p.x, gz - p.z); }
    p.forward = 1;
    this.move(p, gx, gz, p.state === 'hit' ? 0.5 : max, face, dt, 0.05);
    if (p.station) { const k = Math.min(1, dt * 9); p.x += (gx - p.x) * k; p.z += (gz - p.z) * k; }
    p.carry = w.bear != null && l.grip;
    return true;
  }
  /** The engine the player, on the wall with fire pots to hand, would throw one at. */
  potMark(p, aim) {
    const R = this.rampart;
    if (!R || !(R.pots > 0) || p.mounted || p.aloft || p.team !== this.home || !p.in || p.y - this.heightAt(p.x, p.z) < 1) return null;
    return R.engines.find((E) => { const dx = E.x - p.x, dz = this.town.front + this.town.side * E.d - p.z; return !E.burning && (E.kind === 'tower' || !E.done) && Math.hypot(dx, dz) < 19 && Math.abs(wrap(Math.atan2(dx, dz) - aim)) < 0.8; }) || null;
  }

  /**
   * The player on horseback. W asks for a canter (a gallop with Shift), S reins in and then backs;
   * A and D turn the horse, which like any horse turns wider the faster it goes. The sword arm is
   * free of all that: blows go where the player is looking.
   */
  /**
   * In the saddle the horse keeps the pace it was last given: W lets it out a little more for as long as it is held,
   * S reins it in and then backs it, A and D turn it. The rider's hands are free for the fight.
   */
  ridePlayer(p, dt) {
    const I = this.input, stunned = p.state === 'hit' || p.state === 'stagger';
    p.spur = I.fwd > 0 ? (p.spur || 0) + dt : 0;
    if (I.fwd > 0) { p.rein = Math.min(HORSE.gallop * p.worth.gallop, Math.max(p.rein, HORSE.walk) + (p.spur > 0.2 ? 6 * dt : 0)); p.getDown = false; } // a touch of the heel is a walk
    else if (I.fwd < 0) p.rein = p.rein > 0.05 ? Math.max(0, p.rein - 10 * dt) : p.speed < 0.3 ? -1.3 : 0;
    else if (p.rein < 0) p.rein = 0;
    if (p.getDown) {
      // asked to get down at speed: pull up first
      p.rein = 0;
      if (Math.abs(p.speed) < 1.5 && (p.state === 'idle' || p.state === 'guard')) return this.unhorse(p, 'down');
    }
    let to = p.rein > 0 ? this.going(p.rein, true) : p.rein; if (this.rampart?.ditch && to > 0 && this.inDitch(p.x, p.z)) to = Math.min(to * DITCH.slow, 3.4); if (this.ground && to > 0) to = this.ground.pace(p.x, p.z, Math.sin(p.yaw), Math.cos(p.yaw), to, true);
    if (this.herd && to > 0) { const f = this.herd.shy(p, p.yaw); if (f) { to = Math.min(to, 9.4 * f.pace); p.yaw = wrap(p.yaw + f.turn * 0.55 * dt); if (f.pace < 0.6 && this.time - (p.shied ?? -99) > 14) { p.shied = this.time; this.events.push({ type: 'beast', what: 'shy', a: f.h, team: f.h.team }); } } }
    const want = stunned ? Math.min(p.rein, 3) : to, hard = I.fwd < 0 || p.getDown;
    const turn = (Math.abs(p.speed) > 7 ? 1.35 : Math.abs(p.speed) > 3 ? 2.1 : 2.8) * p.worth.turn * dt;
    p.yaw = wrap(p.yaw - I.turn * turn * (p.speed < -0.1 ? -1 : 1));
    const acc = (want > p.speed ? (p.speed < 0 ? 6 : 4.6) : hard ? 8.5 : 6) * dt;
    p.speed += clamp(want - p.speed, -acc, acc);
    if (p.surge > 0) { p.surge -= dt; p.speed = Math.max(p.speed, Math.min(SURGE.pace, p.speed + SURGE.gain * dt)); this.shoulder(p); }
    const push = this.crowding(p);
    p.vx = Math.sin(p.yaw) * p.speed + push.x * 2.6; p.vz = Math.cos(p.yaw) * p.speed + push.z * 2.6;
    p.x = clamp(p.x + p.vx * dt, -140, 140); p.z = clamp(p.z + p.vz * dt, -140, 140); this.solid(p, push, dt);
    const before = p.speed;
    if (p.speed > 4.2) this.rideDown(p);
    if (!p.mounted) return; // the horse was killed in the collision
    if (p.speed < before * 0.55) p.rein = Math.min(p.rein, 3); // checked by men who stood their ground: it must be put at them again
    // gait() reads speed as a magnitude
    const v = p.speed; p.speed = Math.abs(v); this.gait(p, dt, v < 0 ? -1 : 1); p.speed = v;
    p.forward = 1;
    p.stamina = Math.min(100, p.stamina + (p.state === 'idle' ? 9 * p.worth.breath : 0) * dt);
  }

  // ---------- outcome ----------
  /** The player's side quits the field. */
  withdraw() { if (!this.result) { this.result = 'defeat'; this.withdrawn = true; this.events.push({ type: 'result', result: 'defeat' }); } }

  checkResult() {
    if (this.result) return;
    // A battle must end. If the fighting has died away with both sides still on the field, the enemy
    // is sent in; if even that brings no contact, the side with fewer men left gives up the ground.
    for (const e of this.events) if (CONTACT.has(e.type)) { this.lastContact = this.time; break; }
    if (this.melee && this.time - Math.max(this.lastContact || 0, this.meleeStart) > 35) {
      const lull = this.time - Math.max(this.lastContact || 0, this.meleeStart), men = [0, 0];
      for (const u of this.units) if (!u.routed) { men[u.team] += u.alive * (u.beasts ? BEAST.men : 1); if (u.team === TEAM.GAUL && u.awake && u.order !== 'charge' && !u.garrison && !u.bow) u.order = 'charge'; }
      // (a storm that has stalled has failed: it is the attackers who give it up)
      const quits = this.rampart ? (this.home === TEAM.ROME ? TEAM.GAUL : TEAM.ROME) : men[TEAM.ROME] >= men[TEAM.GAUL] ? TEAM.GAUL : TEAM.ROME;
      if (lull > 95) for (const u of this.units) if (!u.routed && u.alive > 0 && u.team === quits) {
        u.routed = true; for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; }
        this.events.push({ type: 'rout', team: u.team, unit: u });
      }
    }
    // bowmen with nobody beside them and nothing left to shoot have no business on the field
    if (!this.rampart) for (const team of [TEAM.ROME, TEAM.GAUL]) {
      const left = this.units.filter((u) => u.team === team && !u.routed && u.alive > 0);
      if (left.length && left.every((u) => u.bow && !u.engaged && u.agents.every((a) => a.dead || a.arrows <= 0)) && (team === TEAM.GAUL || this.player?.dead)) for (const u of left) {
        u.routed = true; for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; }
        this.events.push({ type: 'rout', team, unit: u });
      }
    }
    if (this.rampart) {
      // archers do not storm a wall by themselves: once the attackers' foot has all gone, so do they
      const att = this.home === TEAM.ROME ? TEAM.GAUL : TEAM.ROME;
      if (!this.units.some((u) => u.team === att && !u.bow && !u.routed && u.alive > 0)) for (const u of this.units) if (u.team === att && !u.routed && u.alive > 0) {
        u.routed = true; for (const a of u.agents) if (!a.dead) { a.routing = true; a.target = null; }
        this.events.push({ type: 'rout', team: u.team, unit: u });
      }
    }
    let rome = 0, gaul = 0;
    for (const u of this.units) if ((!u.routed || u.refuge) && u.alive > 0 && !u.mates) { if (u.team === TEAM.ROME) rome++; else gaul++; }
    if (gaul === 0) { this.endedAt = this.time; this.result = 'victory'; this.events.push({ type: 'result', result: 'victory' }); this.pursuit.begin(); }
    else if (rome === 0) { this.endedAt = this.time; this.result = 'defeat'; this.events.push({ type: 'result', result: 'defeat' }); this.pursuit.begin(); }
  }

  count(team) {
    let n = 0, start = 0, morale = 0, units = 0;
    for (const u of this.units) if (u.team === team && !u.mates) { start += u.start; if (!u.routed) { n += u.alive; morale += u.morale; units++; } }
    return { alive: n, start, morale: units ? morale / units : 0 };
  }
}

/** The opening scenario: three centuries against four warbands across a shallow dip, each side with archers behind and horse on a wing. */
export function standardBattle(opts = {}) {
  const b = new Battle(opts);
  const R = TEAM.ROME, G = TEAM.GAUL;
  const names = ['I Century', 'II Century', 'III Century'];
  for (let i = 0; i < 3; i++) b.addUnit({ team: R, name: names[i], type: 'legionary', count: 40, cols: 10, x: (i - 1) * 12.5, z: -26, facing: 0 });
  b.addPlayer(0, -22.5, 0);
  const bands = ['Arverni warband', 'Aedui warband', 'Sequani warband', 'Helvetii warband'];
  for (let i = 0; i < 4; i++) {
    const u = b.addUnit({ team: G, name: bands[i], type: 'tribesman', fury: true, count: 42, cols: 11, x: (i - 1.5) * 14, z: 52 + (i % 2) * 3, facing: Math.PI, spacing: 1.15, rankSpacing: 1.35, loose: 0.7, mix: { type: 'noble', chance: 0.14 } });
    u.wake = 7 + i * 0.8;
  }
  if (!opts.plain) {
    b.addUnit({ team: R, name: 'Cretan archers', type: 'archer', count: 20, ...ARRAY.archer, cols: 10, x: 0, z: -37, facing: 0 });
    b.addUnit({ team: R, name: 'Allied horse', type: 'cavalry', count: 12, ...ARRAY.cavalry, cols: 6, x: 34, z: -30, facing: 0 });
    b.addUnit({ team: G, name: 'Gallic hunters', type: 'archer', count: 20, ...ARRAY.archer, cols: 10, x: 4, z: 66, facing: Math.PI, loose: 0.6 }).wake = 8;
    b.addUnit({ team: G, name: 'Noble horse', type: 'cavalry', count: 12, ...ARRAY.cavalry, cols: 6, x: -40, z: 60, facing: Math.PI, loose: 0.5 }).wake = 8;
  }
  return b;
}
