// Combines the two CC0 Quaternius animation libraries into one trimmed GLB:
// one skeleton (UAL2 bone names), only the clips the game uses, no finger/scale tracks.
import { NodeIO } from '@gltf-transform/core';
import { mergeDocuments, prune, dedup, unpartition } from '@gltf-transform/functions';

const io = new NodeIO();
const base = await io.read('assets-src/ual2.glb');
const extra = await io.read('assets-src/ual1.glb');

const side = (s) => s.toLowerCase();
const rename = (n) =>
  n === 'root'
    ? 'root'
    : n
        .replace('DEF-', '')
        .replace(/^hips$/, 'pelvis')
        .replace(/^spine\.00(\d)$/, 'spine_0$1')
        .replace(/^neck$/, 'neck_01')
        .replace(/^head$/, 'Head')
        .replace(/^shoulder\.(L|R)$/, (m, s) => 'clavicle_' + side(s))
        .replace(/^upper_arm\.(L|R)$/, (m, s) => 'upperarm_' + side(s))
        .replace(/^forearm\.(L|R)$/, (m, s) => 'lowerarm_' + side(s))
        .replace(/^hand\.(L|R)$/, (m, s) => 'hand_' + side(s))
        .replace(/^f_(index|middle|pinky|ring)\.0(\d)\.(L|R)$/, (m, f, i, s) => f + '_0' + i + '_' + side(s))
        .replace(/^thumb\.0(\d)\.(L|R)$/, (m, i, s) => 'thumb_0' + i + '_' + side(s))
        .replace(/^thigh\.(L|R)$/, (m, s) => 'thigh_' + side(s))
        .replace(/^shin\.(L|R)$/, (m, s) => 'calf_' + side(s))
        .replace(/^foot\.(L|R)$/, (m, s) => 'foot_' + side(s))
        .replace(/^toe\.(L|R)$/, (m, s) => 'ball_' + side(s));

const CIVIC = process.argv.includes('--civic'); // how people stand, sit and talk at home, for the career (src/assets/civic.glb)
const KEEP = process.argv.includes('--all')
  ? null
  : CIVIC ? new Set(['Idle_Loop', 'Idle_Talking_Loop', 'Idle_Torch_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Sitting_Enter', 'Sitting_Exit', 'Idle_FoldArms_Loop', 'Idle_No_Loop', 'Yes', 'Walk_Formal_Loop', 'Walk_Loop', 'Walk_Carry_Loop', 'Jog_Fwd_Loop', 'Fixing_Kneeling', 'Interact', 'Consume', 'Death01', 'Spell_Simple_Idle_Loop', 'Idle_Rail_Loop', 'Idle_Rail_Call', 'Hit_Chest', 'Punch_Cross'])
  : new Set([
      // UAL1
      'Idle_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Death01', 'Hit_Chest', 'Hit_Head',
      'Sword_Attack', 'Sword_Idle', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Roll', 'Punch_Jab', 'Punch_Cross', 'Idle_Talking_Loop',
      // UAL2
      'Idle_Shield_Loop', 'Idle_Shield_Break', 'Shield_OneShot', 'Shield_Dash_RM', 'Sword_Block', 'Sword_Dash_RM',
      'Sword_Regular_A', 'Sword_Regular_A_Rec', 'Sword_Regular_B', 'Sword_Regular_B_Rec', 'Sword_Regular_C',
      'Sword_Regular_Combo', 'Hit_Knockback', 'OverhandThrow', 'Melee_Hook', 'Melee_Hook_Rec', 'LayToIdle',
      // (UAL1) off a wall
      'Jump_Start', 'Jump_Loop', 'Jump_Land',
    ]);

const baseNodes = new Map(base.getRoot().listNodes().map((n) => [n.getName(), n]));
const extraAnimNames = new Set(extra.getRoot().listAnimations().map((a) => a.getName()));
const baseAnimNames = new Set(base.getRoot().listAnimations().map((a) => a.getName()));

mergeDocuments(base, extra);
const root = base.getRoot();

// Retarget the merged-in clips onto the base skeleton, then drop the duplicate rig.
for (const anim of root.listAnimations()) {
  for (const ch of anim.listChannels()) {
    const node = ch.getTargetNode();
    if (!node) continue;
    const target = baseNodes.get(rename(node.getName()));
    if (target && target !== node) ch.setTargetNode(target);
  }
}
const seen = new Set();
for (const anim of root.listAnimations()) {
  const name = anim.getName();
  const drop = seen.has(name) || (KEEP && !KEEP.has(name));
  seen.add(name);
  if (drop) {
    for (const ch of anim.listChannels()) ch.dispose();
    for (const s of anim.listSamplers()) s.dispose();
    anim.dispose();
    continue;
  }
  for (const ch of anim.listChannels()) {
    const bone = ch.getTargetNode()?.getName() ?? '';
    const path = ch.getTargetPath();
    // Finger tracks are dropped everywhere except the two clips the game reads its fixed grip poses from.
    const isFinger = /^(index|middle|pinky|ring|thumb)_/.test(bone) && !/leaf/.test(bone);
    const keepGrip = isFinger && path === 'rotation' && ((name === 'Sword_Idle' && /_r$/.test(bone)) || (name === 'Idle_Shield_Loop' && /_l$/.test(bone)));
    const finger = (isFinger || /leaf/.test(bone)) && !keepGrip;
    const keepT = bone === 'root' || bone === 'pelvis';
    if (finger || path === 'scale' || (path === 'translation' && !keepT)) {
      const s = ch.getSampler();
      ch.dispose();
      if (s && s.listParents().length <= 2) s.dispose();
    }
  }
}
// Remove the second scene (UAL1's rig + mesh).
const scenes = root.listScenes();
for (const sc of scenes.slice(1)) {
  sc.listChildren().forEach((c) => c.dispose());
  sc.dispose();
}
for (const n of root.listNodes()) if (!baseNodes.has(n.getName()) || ![...baseNodes.values()].includes(n)) n.dispose();
if (CIVIC) for (const m of root.listMeshes()) m.dispose();
await base.transform(prune({ keepLeaves: CIVIC }), dedup(), unpartition());

const out = process.argv.includes('--all') ? 'assets-src/all-clips.glb' : CIVIC ? 'src/assets/civic.glb' : 'src/assets/soldier.glb';
await io.write(out, base);
const fs = await import('node:fs');
console.log(out, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB', 'clips:', base.getRoot().listAnimations().map((a) => a.getName()).join(' '));
