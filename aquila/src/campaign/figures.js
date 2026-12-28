// The armies on the campaign map: the battlefield's own soldiers, a handful to an army, standing or on the march. In the browser only.
import * as THREE from 'three';
import { loadRig } from '../soldier/body.js';
import { loadSoldierMaps } from '../soldier/material.js';
import { buildActionClips, bakeAnimations, plainClips, clipRow, clipFrame } from '../soldier/anim.js';
import { loadHorse, HORSE_ACTIONS, HORSE_SCALE, COATS, seatOffset } from '../soldier/horse.js';
import { loadElephant, elephantClips } from '../soldier/elephant.js';
import { HerdArt, NO_PINS, dressed, posed } from '../battle/herdart.js';
import { TYPES, MODELS } from '../soldier/types.js';
import { Crowd } from '../soldier/crowd.js';
import { FACTIONS, LOOKS } from './data.js';

const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; }, SKIN = [0xf6dfca, 0xeed2b8, 0xe2c0a2, 0xf0d6be].map(lin);
const first = (type, f) => (LOOKS[f].models?.[type] || MODELS[type] || [type])[0];
const cast = (f) => { const c = FACTIONS[f].culture; return { chief: c === 'roman' ? 'centurion' : c === 'barbarian' ? 'chief_gaul' : 'chief_civ', bearer: LOOKS[f].bearer, man: first(c === 'roman' ? 'legionary' : c === 'barbarian' ? 'tribesman' : 'heavy', f) }; };

/** tick: waited for between the heavy pieces of work, so that the page stays alive while the men are got ready. */
export async function loadFigures(tick) {
  const [rig, maps, horse, elephant] = await Promise.all([loadRig(), loadSoldierMaps(), loadHorse(), loadElephant(), Crowd.ready()]);
  await tick(); const clips = buildActionClips(rig); await tick();
  const bake = bakeAnimations(rig, clips, [{ rig: horse, clips: plainClips(horse, HORSE_ACTIONS) }, { rig: elephant, clips: elephantClips() }]), C = bake.clips; await tick();
  const crowd = new Crowd(rig, maps, bake, { horse: { capacity: 80, geometry: horse.geometry, hide: true }, elephant: { capacity: 24, geometry: elephant.geometry, hide: 'elephant', big: 5 } }); crowd.near = [3, 74]; crowd.thin = null;
  const herd = new HerdArt({ crowd, bake, beast: elephant, pins: NO_PINS, ground: () => 0 }); let crews = false;
  const have = new Set(), group = new THREE.Group(); group.add(crowd.group);
  const row = (name, t) => clipRow(C[name], t), o = {};
  const man = (type, f, i, x, y, z, yaw, clip, t, stow = 0) => {
    const L = LOOKS[f], faces = L.faces || [0], r = row(C[clip] ? clip : 'stand', t);
    crowd.add(type, x, y, z, yaw, r, r, 0, 1, { cloth: lin(L.cloth[i % L.cloth.length]), accent: lin(L.accent[0]), skin: SKIN[i % 4], face: faces[(i * 3 + 1) % faces.length] }, stow);
  };
  return {
    group,
    /** Gets ready the men that these powers need. */
    async muster(powers) { for (const f of powers) for (const t of Object.values(cast(f))) if (!have.has(t)) { have.add(t); crowd.make(t, 90); await tick(); } },
    /** list: { id, f, led, n (how many units), beasts (whether there are elephants), x, z, yaw, walk }; scale: units of the map to a metre; ground(x, z): how high it is there; time in seconds. */
    draw(list, scale, ground, time, camera) {
      if (!crews && list.some((a) => a.beasts)) { crews = true; crowd.make('mahout', 24); crowd.make('crewman', 48); }
      crowd.stretch = scale; group.scale.setScalar(scale); crowd.begin(camera, time);
      for (const a of list) {
        const w = cast(a.f); if (!have.has(w.man)) continue;
        const s = Math.sin(a.yaw), c = Math.cos(a.yaw), own = (a.id * 0.77) % 3, spot = (right, ahead) => { const x = a.x / scale + c * right + s * ahead, z = a.z / scale - s * right + c * ahead; return [x, ground(x * scale, z * scale) / scale, z]; };
        const step = a.walk ? 'walk' : 'stand', t = time * (a.walk ? 1.25 : 0.8) + own;
        if (a.led) {
          const p = spot(0.35, 0.3), clip = a.walk ? 'hWalk' : 'hIdle', ht = time * (a.walk ? 1.5 : 0.8) + own, hr = row(clip, ht), L = LOOKS[a.f], [coat, mane] = COATS[(a.id * 3 + a.f) % COATS.length];
          crowd.add('horse', p[0], p[1], p[2], a.yaw, hr, hr, 0, HORSE_SCALE, { cloth: lin(L.accent[0]), accent: lin(mane), skin: lin(coat) });
          seatOffset(C, clip, clipFrame(C[clip], ht), a.yaw, HORSE_SCALE, 1, o); man(w.chief, a.f, a.id, p[0] + o.x, p[1] + o.y, p[2] + o.z, a.yaw, 'm_stand', time + own);
          man(w.bearer, a.f, 1, ...spot(-1.05, -0.5), a.yaw, step, t);
        } else { man(w.bearer, a.f, 1, ...spot(-0.5, 0.1), a.yaw, step, t); if (a.n > 0) man(w.man, a.f, a.id, ...spot(0.6, 0.45), a.yaw, a.walk ? step : 'ready', t + 0.4); }
        if (a.beasts && crews) { const [x, y, z] = spot(a.led ? -2.6 : -2.2, -1.9), clip = a.walk ? 'eWalk' : 'eIdle'; posed(herd, { id: 200 + (a.id % 700), x, y, z, yaw: a.yaw, clip, t: time * (a.walk ? 1.1 : 0.9) + own, time, scale: 0.78, coat: dressed(LOOKS[a.f], a.id % 97, lin) }); }
        const more = a.led ? [[1.7, -0.9], [0.3, -1.9]] : [[0.35, -1.0], [-1.1, -1.2]]; // the more of them there are, the more are seen
        more.slice(0, a.n >= 10 ? 2 : a.n >= 5 ? 1 : 0).forEach(([r, h], i) => man(w.man, a.f, a.id + i + 2, ...spot(r, h), a.yaw, step, t + 0.3 + i * 0.7));
      }
      crowd.end();
    },
  };
}
