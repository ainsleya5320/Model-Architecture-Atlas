// The kinds of day a battle is fought on. This file is only numbers, so the battle rules can use it without the 3D view.
//   look:  sun (strength), sunCol, low (height of the sun, 0 the horizon to 1 overhead; missing: where the photograph has it),
//          clouds (how dark the shadows of clouds are, that cross the field), sky (strength of the light from all round), bounce (light thrown up from the ground onto men and trees),
//          haze (colour of the distance), fog (times the field's own), tint and grey (what is done to the sky picture), veil
//          (how far the sky is lost in haze), glow (how the haze lights up towards the sun), low_lying (how fast it thins with
//          height, per metre), rain and snow (0 to 1), wind (loudness)
//   rules: range (of a bow, times), spread (of arrows, times), fire (how well things burn, times)
export const WEATHER = {
  fair: { label: 'a fair day', sun: 4.5, sunCol: 0xffe9c8, sky: 1.05, bounce: 0.6, clouds: 0.55, haze: 0x9db0c4, fog: 0.72, tint: [1, 1, 1], grey: 0, veil: 0, rain: 0, glow: 0.3, wind: 1, range: 1, spread: 1, fire: 1 },
  evening: { label: 'late in the day', sun: 4.3, sunCol: 0xffa862, low: 0.24, sky: 0.9, bounce: 0.42, clouds: 0.35, haze: 0xb89c84, fog: 0.95, tint: [1.02, 0.84, 0.7], grey: 0.1, veil: 0.1, rain: 0, glow: 0.85, wind: 0.8, range: 1, spread: 1, fire: 1 },
  overcast: { label: 'under a grey sky', sun: 1.25, sunCol: 0xe6ecf2, low: 0.7, sky: 2.3, bounce: 0.6, clouds: 0.4, haze: 0x929ba4, fog: 1.2, tint: [0.78, 0.8, 0.83], grey: 0.8, veil: 0.35, rain: 0, wind: 1.3, range: 1, spread: 1, fire: 1 },
  mist: { label: 'in a morning mist', sun: 1.6, sunCol: 0xffe9cc, low: 0.34, sky: 2.0, bounce: 0.65, haze: 0xa9aca9, fog: 5.2, tint: [0.9, 0.9, 0.88], grey: 0.75, veil: 0.94, rain: 0, glow: 0.4, low_lying: 0.03, wind: 0.5, range: 0.8, spread: 1.1, fire: 0.85, says: 'Mist: the bows cannot see as far as they can shoot, which favours whoever goes forward.' },
  rain: { label: 'in the rain', sun: 0.85, sunCol: 0xd6e0ea, low: 0.7, sky: 1.75, bounce: 0.6, haze: 0x767d84, fog: 2.9, tint: [0.56, 0.59, 0.63], grey: 0.92, veil: 0.6, rain: 1, wind: 1.9, range: 0.85, spread: 1.5, fire: 0.4, says: 'Rain: arrows stray and fire is slow to take, so do not count on your archers to hold anybody off. The ground is heavy, and a charge comes on slower.' },
  snow: { label: 'in falling snow', sun: 1.3, sunCol: 0xe4ecf6, low: 0.5, sky: 2.0, bounce: 0.8, haze: 0x98a0aa, fog: 3.6, tint: [0.66, 0.7, 0.76], grey: 0.94, veil: 0.8, rain: 0, snow: 1, wind: 1.1, range: 0.8, spread: 1.3, fire: 0.6, says: 'Snow: the bows cannot see as far as they can shoot, and arrows stray. Nobody runs far in it, and a horse least of all.' },
};
// how often each comes, spring to winter
const ODDS = [{ fair: 5, evening: 2, overcast: 2, mist: 2, rain: 3 }, { fair: 8, evening: 3, overcast: 1, mist: 0, rain: 1 }, { fair: 3, evening: 3, overcast: 3, mist: 3, rain: 3 }, { fair: 2, evening: 2, overcast: 5, mist: 3, rain: 3 }];
/** The weather for a battle in this season (0 spring to 3 winter), from a number between 0 and 1. */
export function weatherFor(season, r) {
  const o = ODDS[season], all = Object.values(o).reduce((a, b) => a + b, 0);
  let k = r * all; for (const w in o) if ((k -= o[w]) < 0) return w;
  return 'fair';
}
/**
 * Snow on the ground at a place, 0 to 1. Only in winter; the further north and the higher the deeper, and not the same
 * every year. lat: degrees north; hills: whether it is high country; r: a number between 0 and 1 for the year.
 */
export function snowAt(season, lat, hills, r) {
  if (season !== 3) return 0;
  const n = (lat - 41.5) / 7 + (hills ? 0.45 : 0) + (r - 0.5) * 0.5;
  return n < 0.2 ? 0 : Math.min(1, n);
}
/** The day's weather where there is snow about: what would have been rain falls as snow, and some grey days turn to it. */
export const winterDay = (kind, lying, r) => (lying > 0.3 && (kind === 'rain' || (kind === 'overcast' && r < 0.4)) ? 'snow' : kind);
