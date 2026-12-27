// The same battle in every kind of weather. usage: npm run weather
import { standardBattle } from '../src/battle/sim.js';
import { WEATHER, weatherFor, byNight } from '../src/world/weather.js';
let bad = 0;
for (const k in WEATHER) {
  let win = 0, time = 0, shot = 0, rome = 0, gaul = 0; const N = 6;
  for (let seed = 1; seed <= N; seed++) {
    const b = standardBattle({ seed }); b.setTown(null); b.setWeather(WEATHER[k]); b.setLevel(1); b.order('hold');
    let t = 0; while (!b.result && t < 420) { b.step(1 / 30); t += 1 / 30; for (const e of b.events) if (e.type === 'loose') shot++; b.events.length = 0; }
    if (!b.result) { bad++; console.log(`BAD ${k} ${seed}: never ended`); }
    win += b.result === 'victory'; time += t / N; for (const a of b.agents) if (a.dead) a.team ? gaul++ : rome++;
  }
  console.log(`${k.padEnd(9)} Rome won ${win}/${N}, ${time.toFixed(0)} s, ${Math.round(shot / N)} arrows, dead ${Math.round(rome / N)} and ${Math.round(gaul / N)}`);
}
const n = {}; for (let s = 0; s < 4; s++) for (let r = 0; r < 1; r += 0.01) { const w = weatherFor(s, r); if (!WEATHER[w]) { bad++; console.log('BAD weather ' + w); } n[w] = (n[w] || 0) + 1; }
{ let c = 0, o = 0; for (let r = 0; r < 1; r += 0.01) { c += byNight('fair', true, r) === 'night'; o += byNight('evening', false, r) === 'night'; if (byNight('rain', true, r) !== 'rain') { bad++; console.log('BAD night in the rain'); } } console.log(`by night: ${c} in 100 assaults, ${o} in 100 fights in the open`); if (!(c > o && o > 0)) bad++; }
console.log('of 400 days through the year:', n); console.log(bad ? `${bad} BAD` : 'all well'); process.exit(bad ? 1 : 0);
