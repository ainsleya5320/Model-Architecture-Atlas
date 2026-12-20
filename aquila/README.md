# Aquila — field battle

A third-person battle in the spirit of the classic ancient-warfare strategy games: you fight in the
line as a centurion while giving orders to three centuries facing four Gallic warbands. About 290
soldiers, each simulated individually.

This is the first slice of a rebuild of an earlier single-file prototype. The goal of this slice was
the **look and feel of the battle**; the campaign layer is not here yet.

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
| `npm run assets` | Rebuilds `src/assets/` from the downloaded sources (see below) |

Add `?q=low` to the address on a weak GPU (fewer grass tufts, smaller shadow map, no supersampling).

## Controls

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
