// Soldier definitions: which parts make up each troop type.
import * as THREE from 'three';
import { MeshBuilder, TINT, HELD } from './meshbuilder.js';
import { addBody, addHead, onBoneBasis } from './parts.js';
import * as kit from './kit.js';
import { hair, beard, moustache } from './locks.js';
import { bow, quiver, slungBow } from './archery.js';
import { sling, bag } from './sling.js';

// Where things sit in the hands (bone-local frames; see tools/inspect-body.mjs for the axes).
const GRIP_R = { pos: [-0.03, 0.085, 0.0], x: [0, 1, 0], y: [0, 0, 1], z: [1, 0, 0] }; // blade along the hand's local +Z (thumb side)
const GRIP_L = { pos: [-0.105, 0.07, 0.0], x: [0, -1, 0], y: [0, 0, 1], z: [-1, 0, 0] }; // shield lies along the forearm, facing out past the back of the hand

const BROWN = [0.335, 0.24, 0.165], DARK = [0.25, 0.185, 0.14], BLACK = [0.175, 0.148, 0.13], FAIR = [0.58, 0.45, 0.29], RED = [0.46, 0.27, 0.155], LIME = [0.66, 0.545, 0.365];
const LONG = { cut: 'back', color: BROWN };

export const TYPES = {
  legionary: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial' }, shield: 'scutum', sword: 'gladius' },
  // the commander: a horseman's long sword and flat oval shield. What he wears besides changes as he rises (see campaign/hero.js)
  centurion: { cloak: { color: [0.5, 0.06, 0.045], long: 0.5 }, faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial', crest: 'transverse' }, shield: 'oval', shieldStyle: {}, sword: 'spatha', greaves: true },
  auxiliary: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'oval', sword: 'gladius', spear: true },
  levy: { faction: 'rome', armour: 'tunic', hair: { color: DARK }, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  heavy: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  tribesman: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, shield: 'oval', sword: 'long' },
  noble: { cloak: { color: [0.3, 0.36, 0.2], tile: 'plaid', long: 0.62 }, faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, shield: 'oval', sword: 'long' },
  tribesman_d: { cloak: { color: [0.42, 0.34, 0.22], tile: 'plaid', long: 0.66 }, faction: 'gaul', armour: 'tunic', hair: { cut: 'parted', color: DARK }, moustache: BLACK, shield: 'oval', sword: 'long' },
  // variants of the above, mixed into the ranks so that no two neighbours look alike
  legionary_b: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'scutum', sword: 'gladius' },
  tribesman_b: { faction: 'gaul', armour: 'none', bare: true, hair: { cut: 'limed', color: LIME }, moustache: FAIR, shield: 'oval', sword: 'long' },
  tribesman_c: { faction: 'gaul', armour: 'tunic', hair: { cut: 'shag', color: RED }, beard: { color: RED, length: 0.03 }, shield: 'oval', sword: 'long' },
  levy_b: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.012 }, shield: 'round', sword: 'gladius', spear: true, plain: true },
  heavy_b: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BLACK, length: 0.02 }, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  hoplite: { faction: 'rome', armour: 'cuirass', helmet: { style: 'imperial', tile: 'bronze', crest: 'fore-aft', crestColor: [0.82, 0.8, 0.74] }, beard: { color: BLACK, length: 0.016 }, shield: 'round', sword: 'gladius', spear: true, greaves: true, plain: true },
  // the enemy's commander, with a crest to be seen by (see Battle.crown)
  chief_gaul: { cloak: { color: [0.52, 0.1, 0.07], tile: 'plaid', long: 0.5 }, faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze', crest: 'fore-aft', crestColor: [0.5, 0.06, 0.04] }, moustache: FAIR, shield: 'oval', sword: 'long' },
  chief_civ: { cloak: { color: [0.62, 0.58, 0.5], long: 0.5 }, faction: 'rome', armour: 'cuirass', helmet: { style: 'imperial', tile: 'bronze', crest: 'transverse', crestColor: [0.86, 0.83, 0.76] }, beard: { color: BLACK, length: 0.02 }, shield: 'round', sword: 'gladius', greaves: true, plain: true },
  // horsemen (the horse is drawn separately)
  eques: { cloak: { color: [0.4, 0.09, 0.06], long: 0.62, seated: true }, faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'oval', sword: 'long', lance: { pennon: [0.46, 0.05, 0.035] } },
  horseman: { cloak: { color: [0.36, 0.33, 0.22], tile: 'plaid', long: 0.62, seated: true }, faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, shield: 'oval', sword: 'long', lance: {} },
  horseman_b: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, shield: 'oval', sword: 'long', lance: { wood: [0.78, 0.66, 0.5] } },
  rider: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.012 }, shield: 'round', sword: 'gladius', plain: true },
  rider_bow: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BLACK, bow: true, sword: 'knife' },
  rider_bow_b: { faction: 'gaul', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.02 }, bow: true, sword: 'knife' },
  // archers
  archer: { faction: 'rome', armour: 'tunic', helmet: { style: 'montefortino', tile: 'bronze' }, bow: true, sword: 'knife', plain: true },
  archer_gaul: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, bow: true, sword: 'knife' },
  archer_gaul_b: { faction: 'gaul', armour: 'tunic', hair: { cut: 'knot', color: RED }, beard: { color: RED, length: 0.02 }, bow: true, sword: 'knife' },
  // slingers, out of the islands: a bag of shot, a knife, and nothing else to carry
  slinger: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.01 }, sling: true, sword: 'knife', plain: true },
  slinger_b: { faction: 'rome', armour: 'tunic', hair: { color: BROWN }, sling: true, sword: 'knife', plain: true },
  archer_civ: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.014 }, bow: true, sword: 'knife', plain: true },
  // standard bearers: one to a unit
  // legionaries who have been through it all before
  veteran: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial', crest: 'fore-aft' }, shield: 'scutum', sword: 'gladius', greaves: true },
  veteran_b: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial', tile: 'bronze', crest: 'fore-aft', crestColor: [0.09, 0.08, 0.08] }, beard: { color: BLACK, length: 0.012 }, shield: 'scutum', sword: 'gladius', greaves: true },

  // hired men: light javelinmen in caps and little shields, falxmen with their hooked blades, and horsemen in iron
  skirmisher: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.014 }, shield: 'small', sword: 'gladius', plain: true },
  skirmisher_b: { faction: 'rome', armour: 'tunic', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BROWN, length: 0.012 }, shield: 'small', sword: 'gladius', plain: true },
  // an elephant's people: the one on its neck, and those in the tower
  mahout: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.012 }, unshielded: true, sword: 'knife', plain: true },
  crewman: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BLACK, length: 0.022 }, unshielded: true, sword: 'knife', plain: true },
  falxman: { faction: 'gaul', armour: 'tunic', hair: { cut: 'knot', color: DARK }, beard: { color: BROWN, length: 0.03 }, shield: 'oval', sword: 'falx' },
  falxman_b: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze', crest: 'fore-aft', crestColor: [0.3, 0.07, 0.04] }, beard: { color: RED, length: 0.03 }, shield: 'oval', sword: 'falx' },
  cataphract: { cloak: { color: [0.24, 0.2, 0.3], long: 0.6, seated: true }, faction: 'rome', armour: 'mail', helmet: { style: 'imperial', tile: 'bronze', crest: 'fore-aft', crestColor: [0.16, 0.13, 0.12] }, beard: { color: BLACK, length: 0.018 }, shield: 'round', sword: 'long', greaves: true, plain: true, lance: { wood: [0.6, 0.46, 0.34] } },

  aquilifer: { cloak: { color: [0.42, 0.31, 0.21], tile: 'hair', long: 0.86, pelt: true }, faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, standard: 'eagle', sword: 'gladius' },
  standard_gaul: { cloak: { color: [0.4, 0.3, 0.2], tile: 'plaid', long: 0.6 }, faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, standard: 'boar', sword: 'long' },
  standard_civ: { cloak: { color: [0.45, 0.4, 0.32], long: 0.6 }, faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BLACK, length: 0.02 }, standard: 'disc', sword: 'gladius', plain: true },
};

/** The models that stand in the ranks for each troop type (picked per man), and who carries each culture's standard. */
export const MODELS = { cavalry: ['eques'], lighthorse: ['rider'], horsearcher: ['rider_bow', 'rider_bow_b'], archer: ['archer'], slinger: ['slinger', 'slinger_b'], legionary: ['legionary', 'legionary', 'legionary_b'], tribesman: ['tribesman', 'tribesman_b', 'tribesman_c', 'tribesman_d'], heavy: ['heavy', 'heavy_b'], levy: ['levy'], skirmisher: ['skirmisher', 'skirmisher', 'skirmisher_b'], falxman: ['falxman', 'falxman', 'falxman_b'], cataphract: ['cataphract'] };
export const BEARERS = { roman: 'aquilifer', barbarian: 'standard_gaul', civilised: 'standard_civ' };

/** Where a type's shield is with the man at rest (its face looks along the matrix's +z). */
export function shieldMatrix(rig) { const s = GRIP_L; return onBoneBasis(rig, 'hand_l', s.pos, s.x, s.y, s.z); }
/** Where whatever a man holds in his right hand is with him at rest. */
export function gripMatrix(rig) { const g = GRIP_R; return onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z); }

export function buildSoldierGeometry(rig, type = 'legionary', opts = {}) {
  const def = { ...TYPES[type], ...opts.def };
  const mb = new MeshBuilder(rig);
  const g = { ...GRIP_R, ...opts.gripR }, s = { ...GRIP_L, ...opts.gripL };
  const rome = def.faction === 'rome';
  const sleeve = rome ? 0.33 : def.armour === 'tunic' ? 0.36 : 0.29; // how far down the arm the sleeves reach

  // Skin that is always hidden under clothing is dropped (saves overdraw and avoids poke-through).
  // That includes the shoulders under a garment's yoke and sleeve heads, which otherwise show through when the arms swing.
  const hem = rome ? (def.greaves ? 0.15 : 0.44) : 0.17; // how low the breeches, trousers or greaves come
  const covered = (bone, x, y) => (/^(thigh|calf|pelvis)/.test(bone) && y > hem && y < (def.bare ? 1.0 : 9))
    || (!rome && y < 0.12)
    || (def.bare ? /^spine/.test(bone) && y < 1.0 : (/^(spine_0[123]|pelvis|neck_01)$/.test(bone) || (/^(clavicle|upperarm)/.test(bone) && Math.abs(x) < sleeve - 0.035)));
  addBody(mb, covered, { bowHand: def.bow, both: !!def.ownBow, bare: !!def.bare && !opts.headless });
  if (!opts.headless) addHead(mb, rig.head, { bare: !!def.bare }); // (the people of the career bring heads of their own)

  if (rome) {
    // under mail only the ends of the tunic show; the rest is left out, or it pushes through when he moves
    const mailed = def.armour === 'mail';
    kit.tunicSkirt(mb, mailed ? { top: 0.88 } : {});
    kit.sleeves(mb, mailed ? { from: 0.25 } : {});
    kit.scarf(mb);
    if (def.armour === 'segmentata') kit.segmentata(mb);
    else if (def.armour === 'cuirass') { kit.cuirass(mb, def.gilt); mb.wash = def.gilt || null; kit.yoke(mb, { tile: 'bronze', uv: [1.5, 0.6], under: 0.026 }); mb.wash = null; }
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth, under: 0.016, uv: [8, 3] }); }
    else { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2], under: 0.024 }); }
    kit.belt(mb, { apron: !def.plain, over: def.armour === 'segmentata' ? 0.041 : def.armour === 'tunic' ? 0.027 : 0.036 });
    kit.breeches(mb, def.greaves ? { to: 0.47 } : {});
    kit.caligae(mb);
    if (def.greaves) kit.greaves(mb);
    kit.scabbard(mb, { side: -1, sword: def.sword, kept: def.spear, style: def.swordStyle, length: def.sword === 'spatha' ? 0.74 : def.sword === 'knife' ? kit.KNIFE : 0.5 });
  } else {
    kit.trousers(mb);
    if (def.armour === 'mail') { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2], under: 0.024 }); kit.scarf(mb); }
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth, under: 0.016, uv: [8, 3] }); kit.scarf(mb); kit.sleeves(mb, { from: 0.1, to: 0.36 }); kit.tunicSkirt(mb, { hem: 0.8, flare: 0.03, follow: 0.2 }); }
    else kit.torc(mb);
    kit.belt(mb, { y: 1.03, over: def.armour === 'mail' ? 0.038 : def.armour === 'tunic' ? 0.03 : 0.029, weights: def.bare ? 'pelvis' : undefined }); // (on a bare man it holds his trousers up, and goes with them)
    kit.shoes(mb);
    kit.scabbard(mb, { side: 1, length: def.sword === 'knife' ? kit.KNIFE : 0.8, sword: def.sword });
  }
  if (def.helmet) kit.helmet(mb, def.helmet); else if (def.hair && !opts.headless) hair(mb, def.hair);
  if (def.helmet && !opts.headless) hair(mb, { cut: rome ? 'nape' : 'under', color: def.beard?.color || def.moustache || (rome ? DARK : BROWN) });
  if (def.beard && !opts.headless) beard(mb, def.beard);
  if (def.moustache && !opts.headless) moustache(mb, { color: def.moustache });

  if (def.cloak) kit.cloak(mb, { over: def.armour === 'segmentata' ? 0.034 : def.armour === 'tunic' ? 0.018 : 0.034, ...def.cloak });
  const sm = onBoneBasis(rig, 'hand_l', s.pos, s.x, s.y, s.z);
  if (def.bow) { // in his hand, or over his shoulder when it has come to knives
    quiver(mb);
    mb.hold = HELD.shield; bow(mb);
    mb.hold = HELD.slung; slungBow(mb);
  } else if (def.sling) { bag(mb); mb.hold = HELD.shield; sling(mb); }
  else if (def.standard) { mb.hold = HELD.staff; kit.standard(mb, sm, 'hand_l', def.standard); mb.hold = 0; }
  else if (!def.unshielded) {
    // the shield twice over: on the arm, and slung across the back for when he needs both hands
    const shield = (m, bone) => { if (def.shield === 'scutum') kit.scutum(mb, m, bone); else kit.ovalShield(mb, m, bone, def.shield === 'round' ? { h: 0.9, w: 0.9 } : def.shield === 'small' ? { h: 0.62, w: 0.62 } : { style: def.shieldStyle }); };
    mb.hold = HELD.shield; shield(sm, 'hand_l');
    mb.hold = HELD.slung; shield(kit.place([0, 1.13, def.shield === 'scutum' ? -0.29 : -0.25], [0.06, Math.PI, def.shield === 'scutum' ? 0 : 0.35]), 'spine_02');
  }
  mb.hold = HELD.sword;
  if (def.spear) { kit.spear(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r'); mb.hold = HELD.second; } // (and the sword for when it breaks)
  kit.sword(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r', def.sword, def.swordStyle);
  if (def.lance) { mb.hold = HELD.lance; kit.lance(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r', def.lance); }
  if (def.ownBow) { mb.hold = 0; quiver(mb); mb.hold = HELD.bow; bow(mb, def.ownBow); mb.hold = HELD.back; slungBow(mb, def.ownBow); }
  mb.hold = 0;
  return mb.shade().toGeometry();
}
