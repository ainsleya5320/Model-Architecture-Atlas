/** How strongly the ground throws light back up, set by the weather: men, horses and trees all use it. */
export const BOUNCE = { value: 1 };
/** How much snow lies on the ground, from none (0) to deep (1): the ground, grass, trees and roofs all use it. */
export const SNOW = { value: 0 };
/** How wet everything is, from dry (0) to streaming (1): water darkens, and shines. */
export const WET = { value: 0 };
/** How much snow has settled on the men and horses while it falls, from none (0) to white on every shoulder (1). */
export const FROST = { value: 0 };
/** The breeze: which way it blows and how hard (x, z), and the seconds gone by, for cloth and hair to move to. */
export const BREEZE = { value: { x: 0.5, y: 0.35, z: 0 } };
