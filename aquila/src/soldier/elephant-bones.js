// The elephant's skeleton: name, the bone it hangs from, and where it is when the animal stands square (metres, facing +z).
// Shared by the tool that sculpts it (tools/build-elephant.mjs) and the game.
export const BONES = [
  ['Root', null, [0, 0, 0]],
  ['Spine', 'Root', [0, 2.05, -0.25]], ['Pelvis', 'Spine', [0, 2.1, -0.8]], ['Chest', 'Spine', [0, 2.1, 0.35]],
  ['Neck', 'Chest', [0, 2.3, 1.05]], ['Head', 'Neck', [0, 2.42, 1.5]], ['Jaw', 'Head', [0, 2.16, 1.66]],
  ['Trunk1', 'Head', [0, 2.36, 2.04]], ['Trunk2', 'Trunk1', [0, 2.06, 2.22]], ['Trunk3', 'Trunk2', [0, 1.72, 2.3]], ['Trunk4', 'Trunk3', [0, 1.36, 2.3]], ['Trunk5', 'Trunk4', [0, 1.0, 2.27]], ['Trunk6', 'Trunk5', [0, 0.66, 2.29]], ['Trunk7', 'Trunk6', [0, 0.42, 2.38]],
  ['EarL', 'Head', [0.34, 2.62, 1.62]], ['EarLOut', 'EarL', [0.66, 2.5, 1.42]], ['EarR', 'Head', [-0.34, 2.62, 1.62]], ['EarROut', 'EarR', [-0.66, 2.5, 1.42]],
  ['Tail1', 'Pelvis', [0, 2.34, -1.44]], ['Tail2', 'Tail1', [0, 2.02, -1.62]], ['Tail3', 'Tail2', [0, 1.52, -1.66]],
  ...['L', 'R'].flatMap((s) => { const x = s === 'L' ? 1 : -1; return [
    ['FrontUp' + s, 'Chest', [0.4 * x, 1.98, 0.76]], ['FrontLow' + s, 'FrontUp' + s, [0.4 * x, 0.72, 0.83]], ['FrontFoot' + s, 'FrontLow' + s, [0.4 * x, 0.25, 0.8]],
    ['HindUp' + s, 'Pelvis', [0.37 * x, 1.9, -0.92]], ['HindLow' + s, 'HindUp' + s, [0.38 * x, 1.0, -0.73]], ['HindFoot' + s, 'HindLow' + s, [0.38 * x, 0.27, -0.95]],
  ]; }),
];
