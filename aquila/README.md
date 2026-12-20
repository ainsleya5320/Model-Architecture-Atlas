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
  written back to the campaign. There are no siege works: an assault is fought before the town, and
  walls show up as steadier defenders.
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
| `npm run assets` | Rebuilds `src/assets/` from the downloaded sources (see below) |

Add `?q=low` to the address on a weak GPU (fewer grass tufts, smaller shadow map, no supersampling).

## Battle controls

| Input | Action |
| --- | --- |
| W A S D, Shift | Move, run |
| Left mouse | Hold to draw the sword back, release to strike. Holding longer hits harder. |
| Right mouse | Raise the shield |
| Mouse flick while pressing | Chooses the direction: right or left for a cut, up for an overhead blow, down for a thrust. The same flick aims a block. |
| 1 – 5 | Orders: hold, follow me, advance, charge, shield wall |
| R | Rally nearby men (30 s cooldown) |
| Esc | Pause |

A shield stops a blow from any side in front of you, at a cost in stamina. Meeting the blow from the
matching direction costs much less, and doing it just before it lands turns the blow aside and
staggers the attacker. The red marker near the crosshair shows where the next blow is coming from.

## How it is put together

| Path | Contents |
| --- | --- |
| `src/campaign/` | `data.js` is the map, powers, troops and buildings; `rules.js` is every rule that changes the campaign (economy, orders, movement, battles, diplomacy) with no DOM, so it runs in Node; `ai.js` is the rival powers and the turn runner; `ui.js` is the map screen. |
| `src/main.js` | Menu, and the hand-off between campaign and battlefield. |
| `src/battle/scenario.js`, `stage.js` | Turn two campaign armies into a battle and its result back into casualties; the 3D battlefield as a stage that is loaded once and handed one battle at a time. |
| `src/battle/sim.js` | The battle rules: units, formations, orders, morale and routing, strikes, blocks, parries. No rendering, so it runs in Node. |
| `src/soldier/` | Soldier construction. `kit.js` builds armour, clothing, shields and swords around the rigged body at real dimensions; `anim.js` maps animation clips to actions and bakes them into a texture; `crowd.js` draws the armies with GPU instancing and three detail levels. |
| `src/world/world.js` | Terrain, ground-texture blending, sky, sun and shadows, grass, tree line. |
| `src/game/` | Input, the player's layered animation, and the HUD. |
| `tools/` | Asset pipeline and test scripts. |
| `dev/` | Preview pages for a single figure, the crowd renderer, and the world. |

## Rebuilding the assets

`src/assets/` is committed, so this is only needed to change the art. The sources (about 70 MB) are
not in the repository. Put them in `assets-src/`:

- `ual1.glb`, `ual2.glb`: the two Universal Animation Library packs by Quaternius (Godot/Unreal-Godot GLB from each download).
- `head/LeePerrySmith.glb`, `head/Map-COL.jpg`, `head/Infinite-Level_02_Tangent_SmoothUV.jpg`: from the three.js examples (`examples/models/gltf/LeePerrySmith/`).
- `polyhaven/`: fetched by `node tools/fetch-polyhaven.mjs` (see the top of that file for the texture and HDRI ids).

Then run `npm run assets`.

## Known limits

- No sound, cavalry, missiles or campaign map yet.
- Bodies are a neutral rig dressed in generated kit, with one scanned face shared by everyone. A set of
  proper body meshes on the same rig (Quaternius "Universal Base Characters") would be a drop-in upgrade.
- Hair and trees are simple.

See `CREDITS.md` for asset licences.
