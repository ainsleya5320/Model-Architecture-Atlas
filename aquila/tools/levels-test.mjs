// What the campaign difficulty is worth: the same AI plays Rome at each level. usage: npm run levels -- [games] [seasons]
import * as R from '../src/campaign/rules.js';
import { endTurn } from '../src/campaign/ai.js';
import { FACTIONS } from '../src/campaign/data.js';
const [games = 12, turns = 60, only] = process.argv.slice(2);
for (const level of only ? [+only] : [0, 1, 2]) {
  let towns = 0, fell = 0, won = 0, first = 0, wars = 0, rival = 0;
  for (let g = 1; g <= +games; g++) {
    const s = R.newCampaign(g * 7919, level); let hit = 0;
    for (let t = 0; t < +turns && !s.over; t++) { await endTurn(s, { move: async () => {}, report: null }, { autoPlayer: true }); if (!hit && [2, 3, 4].some((f) => R.atWar(s, f, 0))) hit = s.turn; }
    const n = R.townsOf(s, 0).length; towns += n; fell += n === 0; won += s.over === 'won' || n >= 14; if (hit) { first += hit; wars++; }
    rival += Math.max(...[1, 2, 3, 4].map((f) => R.townsOf(s, f).length));
  }
  console.log(`${['easy', 'normal', 'hard'][level].padEnd(7)} Rome holds ${(towns / games).toFixed(1)} towns after ${turns} seasons, fell in ${fell} of ${games}, won ${won}; largest rival ${(rival / games).toFixed(1)}; war with a second power by season ${wars ? (first / wars).toFixed(0) : '–'} (${wars} games)`);
}
