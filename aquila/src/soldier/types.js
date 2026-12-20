// Soldier definitions: which parts make up each troop type.
import * as THREE from 'three';
import { MeshBuilder, TINT } from './meshbuilder.js';
import { addBody, addHead, onBoneBasis } from './parts.js';
import * as kit from './kit.js';

// Where things sit in the hands (bone-local frames; see tools/inspect-body.mjs for the axes).
const GRIP_R = { pos: [-0.03, 0.085, 0.0], x: [0, 1, 0], y: [0, 0, 1], z: [1, 0, 0] }; // blade along the hand's local +Z (thumb side)
const GRIP_L = { pos: [-0.06, 0.07, 0.0], x: [0, -1, 0], y: [0, 0, 1], z: [-1, 0, 0] }; // shield lies along the forearm, facing out past the back of the hand

export const TYPES = {
  legionary: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial' }, shield: 'scutum', sword: 'gladius' },
  centurion: { faction: 'rome', armour: 'segmentata', helmet: { style: 'imperial', crest: 'transverse' }, shield: 'scutum', sword: 'gladius', greaves: true },
  auxiliary: { faction: 'rome', armour: 'mail', helmet: { style: 'imperial' }, shield: 'oval', sword: 'gladius' },
  levy: { faction: 'rome', armour: 'tunic', hair: true, shield: 'oval', sword: 'gladius', plain: true },
  heavy: { faction: 'rome', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, shield: 'oval', sword: 'gladius', plain: true },
  tribesman: { faction: 'gaul', armour: 'tunic', hair: true, shield: 'oval', sword: 'long' },
  noble: { faction: 'gaul', armour: 'mail', helmet: { style: 'montefortino', tile: 'bronze' }, shield: 'oval', sword: 'long' },
};

export function buildSoldierGeometry(rig, type = 'legionary', opts = {}) {
  const def = { ...TYPES[type], ...opts.def };
  const mb = new MeshBuilder(rig);
  const g = { ...GRIP_R, ...opts.gripR }, s = { ...GRIP_L, ...opts.gripL };
  const rome = def.faction === 'rome';

  // Skin that is always hidden under clothing is dropped (saves overdraw and avoids poke-through).
  const covered = (bone, x, y) => bone === 'Head' || (!def.bare && /^(spine_0[123]|pelvis)$/.test(bone) && y > 0.9 && y < 1.44) || (rome && /^(thigh|pelvis)/.test(bone) && y > 0.7);
  addBody(mb, covered);
  addHead(mb, rig.head);
  kit.elbows(mb);

  if (rome) {
    kit.tunicSkirt(mb);
    kit.sleeves(mb);
    kit.scarf(mb);
    if (def.armour === 'segmentata') kit.segmentata(mb);
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth }); }
    else { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2] }); }
    kit.belt(mb, { apron: !def.plain });
    kit.breeches(mb);
    kit.shoes(mb);
    if (def.greaves) kit.legWraps(mb, { tile: 'bronze' });
    kit.scabbard(mb, { side: -1 });
  } else {
    kit.trousers(mb);
    if (def.armour === 'mail') { kit.mail(mb); kit.yoke(mb, { tile: 'mail', uv: [4, 2] }); kit.scarf(mb); }
    else if (def.armour === 'tunic') { kit.tunicBody(mb); kit.yoke(mb, { tile: 'cloth', tint: TINT.cloth }); kit.scarf(mb); kit.sleeves(mb, { to: 0.36 }); kit.tunicSkirt(mb, { hem: 0.8, flare: 0.02 }); }
    kit.belt(mb, { y: 1.03 });
    kit.shoes(mb, { height: 0.2 });
    kit.scabbard(mb, { side: 1, length: 0.8 });
  }
  if (def.helmet) kit.helmet(mb, def.helmet); else if (def.hair) kit.hair(mb);

  const sm = onBoneBasis(rig, 'hand_l', s.pos, s.x, s.y, s.z);
  if (def.shield === 'scutum') kit.scutum(mb, sm, 'hand_l'); else kit.ovalShield(mb, sm, 'hand_l');
  kit.sword(mb, onBoneBasis(rig, 'hand_r', g.pos, g.x, g.y, g.z), 'hand_r', def.sword);
  return mb.toGeometry();
}
