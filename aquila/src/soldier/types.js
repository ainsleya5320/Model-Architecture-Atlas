// Soldier definitions: which parts make up each troop type.
import * as THREE from 'three';
import { MeshBuilder, TINT, HELD } from './meshbuilder.js';
import { addBody, addHead, onBoneBasis } from './parts.js';
import * as kit from './kit.js';
import { bow, quiver, slungBow } from './archery.js';

// Where things sit in the hands (bone-local frames; see tools/inspect-body.mjs for the axes).
const GRIP_R = { pos: [-0.03, 0.085, 0.0], x: [0, 1, 0], y: [0, 0, 1], z: [1, 0, 0] }; // blade along the hand's local +Z (thumb side)
const GRIP_L = { pos: [-0.105, 0.07, 0.0], x: [0, -1, 0], y: [0, 0, 1], z: [-1, 0, 0] }; // shield lies along the forearm, facing out past the back of the hand

const BROWN = [0.2, 0.14, 0.09], BLACK = [0.07, 0.06, 0.055], FAIR = [0.5, 0.38, 0.2], RED = [0.36, 0.15, 0.07];
const LONG = { length: 0.13, hang: 1, color: BROWN, fringe: 0.03 }, LIMED = { length: 0.07, hang: 0.6, lift: 0.012, spikes: 0.022, color: [0.74, 0.58, 0.36], fringe: 0.05 };

export const TYPES = {
  legionary: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial' }, shield: 'scutum', sword: 'gladius' },
  // the commander: a horseman's long sword and flat oval shield. What he wears besides changes as he rises (see campaign/hero.js)
  centurion: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial', crest: 'transverse' }, shield: 'oval', shieldStyle: {}, sword: 'spatha', greaves: true },
  auxiliary: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'oval', sword: 'gladius', spear: true },
  levy: { faction: 'rome', armour: 'tunic', hair: {}, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  heavy: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  tribesman: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, shield: 'oval', sword: 'long' },
  noble: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, shield: 'oval', sword: 'long' },
  // variants of the above, mixed into the ranks so that no two neighbours look alike
  legionary_b: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'scutum', sword: 'gladius' },
  tribesman_b: { faction: 'gaul', armour: 'none', bare: true, hair: LIMED, moustache: FAIR, shield: 'oval', sword: 'long' },
  tribesman_c: { faction: 'gaul', armour: 'tunic', hair: { color: RED }, beard: { color: RED, length: 0.03 }, shield: 'oval', sword: 'long' },
  levy_b: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.012 }, shield: 'round', sword: 'gladius', spear: true, plain: true },
  heavy_b: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BLACK, length: 0.02 }, shield: 'oval', sword: 'gladius', spear: true, plain: true },
  hoplite: { faction: 'rome', armour: 'cuirass', helmet: { style: 'imperial', tile: 'bronze', crest: 'fore-aft', crestColor: [0.82, 0.8, 0.74] }, beard: { color: BLACK, length: 0.016 }, shield: 'round', sword: 'gladius', spear: true, greaves: true, plain: true },
  // the enemy's commander, with a crest to be seen by (see Battle.crown)
  chief_gaul: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze', crest: 'fore-aft', crestColor: [0.5, 0.06, 0.04] }, moustache: FAIR, shield: 'oval', sword: 'long' },
  chief_civ: { faction: 'rome', armour: 'cuirass', helmet: { style: 'imperial', tile: 'bronze', crest: 'transverse', crestColor: [0.86, 0.83, 0.76] }, beard: { color: BLACK, length: 0.02 }, shield: 'round', sword: 'gladius', greaves: true, plain: true },
  // horsemen (the horse is drawn separately)
  eques: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'oval', sword: 'long' },
  horseman: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, shield: 'oval', sword: 'long' },
  horseman_b: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, shield: 'oval', sword: 'long' },
  rider: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.012 }, shield: 'round', sword: 'gladius', plain: true },
  // archers
  archer: { faction: 'rome', armour: 'tunic', helmet: { style: 'montefortino', tile: 'bronze' }, bow: true, sword: 'knife', plain: true },
  archer_gaul: { faction: 'gaul', armour: 'tunic', hair: LONG, moustache: BROWN, bow: true, sword: 'knife' },
  archer_gaul_b: { faction: 'gaul', armour: 'tunic', hair: { color: RED }, beard: { color: RED, length: 0.02 }, bow: true, sword: 'knife' },
  archer_civ: { faction: 'rome', armour: 'tunic', hair: { color: BLACK }, beard: { color: BLACK, length: 0.014 }, bow: true, sword: 'knife', plain: true },
  // standard bearers: one to a unit
  aquilifer: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, standard: 'eagle', sword: 'gladius' },
  standard_gaul: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, moustache: FAIR, standard: 'boar', sword: 'long' },
  standard_civ: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, beard: { color: BLACK, length: 0.02 }, standard: 'disc', sword: 'gladius', plain: true },
};

/** The models that stand in the ranks for each troop type (picked per man), and who carries each culture's standard. */
export const MODELS = { cavalry: ['eques'], lighthorse: ['rider'], archer: ['archer'], legionary: ['legionary', 'legionary', 'legionary_b'], tribesman: ['tribesman', 'tribesman_b', 'tribesman_c', 'tribesman'], heavy: ['heavy', 'heavy_b'], levy: ['levy'] };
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

  const arms = def.bare ? { from: 0.15, thick: 0.075 } : { from: sleeve - 0.05, thick: 0.062 };
  // Skin that is always hidden under clothing is dropped (saves overdraw and avoids poke-through).
  // That includes the shoulders under a garment's yoke and sleeve heads, which otherwise show through when the arms swing.
  // The arms have one smooth skin from sleeve to wrist (see elbows), and a bare trunk likewise, so what is beneath those goes too.
  const covered = (bone, x, y) => bone === 'Head' || (/^(spine_0[123]|pelvis)$/.test(bone) && y > (def.bare ? 1.02 : 0.9) && y < 1.44) || (/^(spine_03|clavicle)/.test(bone) && y > 1.3 && Math.abs(x) < 0.2)
    || (/^(upperarm|lowerarm)/.test(bone) && ((!def.bare && Math.abs(x) < sleeve - 0.035) || (Math.abs(x) > arms.from + 0.04 && Math.abs(x) < 0.53))) || bone === 'neck_01' || (def.greaves && /^calf/.test(bone) && y > 0.15) || (rome ? /^(thigh|pelvis|calf)/.test(bone) && y > 0.44 : /^(thigh|pelvis|calf)/.test(bone) && y > 0.17); // (the last: down to the hem of the breeches)
  addBody(mb, covered);
  addHead(mb, rig.head);
  kit.elbows(mb, arms);
  if (def.bare) kit.bareTrunk(mb);

  if (rome) {
    // under mail only the ends of the tunic show; the rest is left out, or it pushes through when he moves
    const mailed = def.armour === 'mail';
    kit.tunicSkirt(mb, mailed ? { top: 0.88 } : {});
    kit.sleeves(mb, mailed ? { from: 0.25 } : {});
    kit.scarf(mb);
    if (def.armour === 'segmentata') kit.segmentata(mb);
    else if (def.armour === 'cuirass') { kit.cuirass(mb, def.gilt); mb.wash = def.gilt || null; kit.yoke(mb, { tile: 'bronze', uv: [1.5, 0.6], under: 0.026 }); mb.wash = null; }
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth, under: 0.016 }); }
    else { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2], under: 0.024 }); }
    kit.belt(mb, { apron: !def.plain });
    kit.breeches(mb, def.greaves ? { to: 0.36 } : {});
    kit.shoes(mb);
    if (def.greaves) kit.greaves(mb);
    kit.scabbard(mb, { side: -1, sword: def.sword, kept: def.spear, style: def.swordStyle, length: def.sword === 'spatha' ? 0.74 : def.sword === 'knife' ? kit.KNIFE : 0.5 });
  } else {
    kit.trousers(mb);
    if (def.armour === 'mail') { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2], under: 0.024 }); kit.scarf(mb); }
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth, under: 0.016 }); kit.scarf(mb); kit.sleeves(mb, { from: 0.1, to: 0.36 }); kit.tunicSkirt(mb, { hem: 0.8, flare: 0.02 }); }
    else kit.torc(mb);
    kit.belt(mb, { y: 1.03 });
    kit.shoes(mb, { height: 0.2 });
    kit.scabbard(mb, { side: 1, length: def.sword === 'knife' ? kit.KNIFE : 0.8, sword: def.sword });
  }
  if (def.helmet) kit.helmet(mb, def.helmet); else if (def.hair) kit.hair(mb, def.hair);
  if (def.beard) kit.beard(mb, def.beard);
  if (def.moustache) kit.moustache(mb, { color: def.moustache });

  const sm = onBoneBasis(rig, 'hand_l', s.pos, s.x, s.y, s.z);
  if (def.bow) { // in his hand, or over his shoulder when it has come to knives
    quiver(mb);
    mb.hold = HELD.shield; bow(mb);
    mb.hold = HELD.slung; slungBow(mb);
  } else if (def.standard) kit.standard(mb, sm, 'hand_l', def.standard);
  else {
    // the shield twice over: on the arm, and slung across the back for when he needs both hands
    const shield = (m, bone) => { if (def.shield === 'scutum') kit.scutum(mb, m, bone); else kit.ovalShield(mb, m, bone, def.shield === 'round' ? { h: 0.9, w: 0.9 } : { style: def.shieldStyle }); };
    mb.hold = HELD.shield; shield(sm, 'hand_l');
    mb.hold = HELD.slung; shield(kit.place([0, 1.13, -0.25], [0.06, Math.PI, def.shield === 'scutum' ? 0 : 0.35]), 'spine_02');
  }
  mb.hold = HELD.sword;
  if (def.spear) { kit.spear(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r'); mb.hold = HELD.second; } // (and the sword for when it breaks)
  kit.sword(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r', def.sword, def.swordStyle);
  mb.hold = 0;
  return mb.toGeometry();
}
