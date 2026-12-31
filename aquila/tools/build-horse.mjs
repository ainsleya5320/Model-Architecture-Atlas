// Trims the CC0 Quaternius horse (Ultimate Animated Animals) to the clips the game uses and writes
// src/assets/horse.glb. Source: assets-src/horse/Horse.gltf (see CREDITS.md).
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample, unpartition } from '@gltf-transform/functions';
import fs from 'node:fs';

const KEEP = new Set(['Idle', 'Idle_2', 'Walk', 'Gallop', 'Death', 'Idle_HitReact1', 'Attack_Kick', 'Eating']);
const io = new NodeIO();
const doc = await io.read('assets-src/horse/Horse.gltf');
for (const anim of doc.getRoot().listAnimations()) {
  if (KEEP.has(anim.getName())) continue;
  for (const ch of anim.listChannels()) ch.dispose();
  for (const s of anim.listSamplers()) s.dispose();
  anim.dispose();
}
await doc.transform(resample(), prune(), dedup(), unpartition());
const out = 'src/assets/horse.glb';
await io.write(out, doc);
console.log(out, (fs.statSync(out).size / 1e3).toFixed(0) + ' kB', 'clips:', doc.getRoot().listAnimations().map((a) => a.getName()).join(' '));
