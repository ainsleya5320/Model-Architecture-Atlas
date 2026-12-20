# Aquila

An ancient-warfare strategy game in two layers, in the spirit of the classics of the genre: a
turn-based **campaign** over a map of Europe and the Mediterranean, and third-person **battles** in
which you fight in the line as a centurion while giving orders to your cohorts.

It is a rebuild of an earlier single-file prototype. The painted campaign map, the town list and the
road network come from that prototype; everything else was rewritten.

## The campaign

You are Rome in 280 BC, with two towns. Hold fourteen of the twenty-four to win.

- **Towns** pay tax and trade, grow, and can riot. Each has five works to build (farms, market, drill
  ground, walls, temple), a tax level, and a muster queue.
- **Armies** are the units quartered in a town, up to eight. Each unit marches once a season along a
  road or a sea lane. Marching on a hostile town is an attack.
- **Battles** can be led in person on the 3D field or settled by your officers. Leading in person
  uses the units actually present, at their real strength and experience, and the survivors are
  written back to the campaign. The ground matches the country (meadow, downland, hillside, woodland
  clearing or heath) and the town stands behind its defenders: an open village, a palisade or a stone
  wall, according to what has been built. There are no siege works: the fight is before the gate, walls
  make the defenders steadier, and beaten defenders run for the gate.
- **Four rival powers** (Celtic tribes, Carthage, the Greek cities, the frontier tribes) build, muster,
  march, make war and peace with each other and with you. Taken towns are sullen and may go back to
  their old masters if left ungarrisoned.
- **Diplomacy**: war, peace, alliance, gifts. Powers that share an enemy with you warm to you; oath
  breakers are remembered by everyone.

The campaign saves in the browser (localStorage) at the end of every season.

## Run it

```bash
npm install
npm run dev
```

Then open the printed address. Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Static site in `dist/` |
| `npm run build:single` | One self-contained `dist-single/index.html` (about 10 MB) that runs when double-clicked |
| `npm run sim` | Runs the battle headless and prints the outcome (used to balance it) |
| `npm run campaign` | Plays whole campaigns headless, every power run by the AI, and checks the state stays sane |
| `npm run assets` | Rebuilds the models and textures in `src/assets/` from the downloaded sources (see below) |
| `npm run audio` | Rebuilds the sound sprite (`src/assets/sounds.mp3` and its index) from the downloaded recordings |

Add `?q=low` to the address on a weak GPU (fewer grass tufts, smaller shadow map, no supersampling).

## Battle controls

| Input | Action |
| --- | --- |
| W A S D, Shift | Move, run |
| Left mouse | Hold to draw the sword back, release to strike. Holding longer hits harder. |
| Right mouse | Raise the shield |
| Mouse flick while pressing | Chooses the direction: right or left for a cut, up for an overhead blow, down for a thrust. The same flick aims a block. |
| F | Throw a pilum at whoever you are looking at (you carry two) |
| 1 – 5 | Orders: hold, follow me, advance, charge, shield wall |
| R | Rally nearby men (30 s cooldown) |
| M | Sound on or off |
| Esc | Pause |

A shield stops a blow from any side in front of you, at a cost in stamina. Meeting the blow from the
matching direction costs much less, and doing it just before it lands turns the blow aside and
staggers the attacker. The red marker near the crosshair shows where the next blow is coming from.

Both sides throw javelins as the lines close: legionaries two pila each, most others one. A raised
shield stops most of them. Every unit of a dozen men or more carries a standard; losing its bearer
shakes the unit.

## How it is put together

| Path | Contents |
| --- | --- |
| `src/campaign/` | `data.js` is the map, powers, troops and buildings; `rules.js` is every rule that changes the campaign (economy, orders, movement, battles, diplomacy) with no DOM, so it runs in Node; `ai.js` is the rival powers and the turn runner; `ui.js` is the map screen. |
| `src/main.js` | Menu, and the hand-off between campaign and battlefield. |
| `src/battle/scenario.js`, `stage.js` | Turn two campaign armies into a battle and its result back into casualties; the 3D battlefield as a stage that is loaded once and handed one battle at a time. |
| `src/battle/sim.js` | The battle rules: units, formations, orders, morale and routing, strikes, blocks, parries, javelins, standards, and the town's wall and gate. No rendering, so it runs in Node. |
| `src/soldier/` | Soldier construction. `kit.js` builds armour, clothing, hair, beards, shields, swords and standards around the rigged body at real dimensions; `types.js` lists the sixteen soldier models and which of them each troop type draws on; `anim.js` maps animation clips to actions and bakes them into a texture; `crowd.js` draws the armies with GPU instancing and three detail levels. |
| `src/world/world.js` | Terrain (five kinds, rebuilt for each battle), ground-texture blending, sky, sun and shadows, grass, trees. |
| `src/world/town.js` | The town behind the defenders: houses, temple, and an open edge, log palisade or stone wall with a gate. |
| `src/game/` | Input, the player's layered animation, the HUD, and `audio.js` (battle sound from one sprite of recordings). |
| `tools/` | Asset pipeline and test scripts. `tools/lineup.html` (open it through the dev server) shows the soldier models close up. |
| `dev/` | Preview pages for a single figure, the crowd renderer, and the world. |

## Rebuilding the assets

`src/assets/` is committed, so this is only needed to change the art. The sources (about 70 MB) are
not in the repository. Put them in `assets-src/`:

- `ual1.glb`, `ual2.glb`: the two Universal Animation Library packs by Quaternius (Godot/Unreal-Godot GLB from each download).
- `head/LeePerrySmith.glb`, `head/Map-COL.jpg`, `head/Infinite-Level_02_Tangent_SmoothUV.jpg`: from the three.js examples (`examples/models/gltf/LeePerrySmith/`).
- `polyhaven/`: fetched by `node tools/fetch-polyhaven.mjs` (see the top of that file for the texture and HDRI ids).

Then run `npm run assets`.

The sound sprite is built by `npm run audio` from recordings in `assets-src/audio/`; the packs are
listed in `CREDITS.md`. It expects `rpg/`, `swishes/`, `rpg80/`, `impact/`, `steps/` and `yells/`
folders plus `death_pain_grunts.wav` and `crowd_shouting.ogg`, and needs ffmpeg.

## Known limits

- No cavalry, archers or slingers; the only missiles are thrown javelins.
- Bodies are a neutral rig dressed in generated kit, with one scanned face shared by everyone; hair,
  beards and moustaches are the only variety above the neck. A set of proper body meshes on the same
  rig (Quaternius "Universal Base Characters") would be a drop-in upgrade.
- Men throw with the sword still in hand; there is no javelin in the fist before the release.
- A town's wall and gate are solid, but its houses are scenery: nothing stops a man walking through one.
- No music, and the sound has not been mixed by ear.
- Trees are simple.

See `CREDITS.md` for asset licences.
