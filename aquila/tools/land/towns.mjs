// Prints where the towns are, for tools/build-land.py: [[x, y, chief city or not]].
import { TOWNS } from '../../src/campaign/data.js';
console.log(JSON.stringify(TOWNS.map((t) => [t.x, t.y, t.chief])));
