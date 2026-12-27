// What the messages call a company of men: "the enemy Gallic hunters break and run", "Cohort II rallies".
const COMMON = /^(Town|Auxiliary|Legionary|Warband|Sworn|Allied|Hunters|Riders|Noble|Bowmen|Archers|Light|Heavy|Citizen|Spearmen|Levy|Armoured|Recalled|Veterans|Javelinmen|Skirmishers|Falxmen|Slingers|Horse|Garrison|Militia)\b/;

/** The verb to go with a unit's name: `one` for a warband, `many` for hunters or bowmen. */
export const does = (unit, one, many) => (/(men|[^s]s)$/i.test(unit.name) ? many : one);
/** A unit's name in the middle of a sentence: small letters, but not for a people or a place. */
export const theirs = (unit) => (COMMON.test(unit.name) ? unit.name[0].toLowerCase() + unit.name.slice(1) : unit.name);
