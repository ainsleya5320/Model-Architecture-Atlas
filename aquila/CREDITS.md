# Credits and licences

The code in this folder was written for this project. It uses the following third-party assets.

| Asset | Author | Licence | Used for |
| --- | --- | --- | --- |
| Universal Animation Library and Universal Animation Library 2 | Quaternius | CC0 1.0 | Body rig and all animation clips (`src/assets/soldier.glb`) |
| CMU Graphics Lab Motion Capture Database, ten recordings (in the GLB copy by codepawl on Hugging Face) | Carnegie Mellon University | Offered free to use, with the acknowledgement below; the recordings themselves are not to be resold | How the men drive a blow, cover themselves, flinch, stagger, shift their feet and fall (`src/assets/moves.bin`). Changes: cut, retimed, blended with the clips above, and given a sword and a shield to hold. |
| "Ultimate Animated Animals" (the horse) | Quaternius | CC0 1.0 | Horse model and its gaits (`src/assets/horse.glb`). Changes: recoloured, widened, smoothed, head reshaped; eyes, eyelids, mane, tail, bridle, harness, saddle and cloth added. |
| MakeHuman base body, body shapes, skins and eyes (from the npm package `ara3d-data` 1.4.0) | MakeHuman: Data Collection AB, Joel Palmius, Jonas Hauquier | CC0 1.0 | The soldiers' bodies, hands and feet (`src/assets/body.glb`), their skin (`src/assets/skin_col.jpg`) and the irises in `faces_col.jpg`. Changes: shaped, fitted to the animation library's skeleton, fingers closed, colour matched to the head scan. |
| MakeHuman face shapes, expressions, hair and clothes (from the same package) | MakeHuman community, among them Elvaerwyn, RehmanPolanski and culturalibre | CC0 1.0 | The people of the career: their faces, hair and dress (`src/assets/cast.bin`, `clothes.bin`). Changes: reshaped, re-cut, simplified and re-coloured; folds, wrinkles and pores added by rule (`tools/relief.mjs`). |
| "Infinite, 3D Head Scan" | Lee Perry-Smith (www.triplegangers.com, www.ir-ltd.net) | Creative Commons Attribution 3.0 Unported | Head mesh and face texture (`src/assets/head.glb`, part of `atlas_*.jpg`, and every face in `faces_col.jpg`). Changes: eyes opened (eyeballs and lids are new); mesh decimated, eyes painted open, texture colour-matched and packed into an atlas; see the next row for the other faces. |
| Seven face variants (`src/assets/faces_col.jpg`, all but the first face) | Made for this project by editing the head scan's texture with an image model (Seedream 5.5, through Higgsfield), then warped, colour-evened and blended back onto the scan by `tools/build-faces.mjs` | Derived from the head scan above, so its Creative Commons Attribution 3.0 terms and credit carry over | The different faces of the soldiers. They are generated: none is a likeness of a real person. |
| Kloofendal 48d Partly Cloudy (Pure Sky) HDRI | Poly Haven | CC0 1.0 | Sky and lighting |
| Forrest Ground 01, Brown Mud Dry, Grass Path 2 | Poly Haven | CC0 1.0 | Ground textures |
| Jacaranda Tree, Tree Small 02, Island Tree 02, Searsia Lucida | Poly Haven | CC0 1.0 | Trees and bushes, as pictures taken of the models |
| Boulder 01, Rock 07, Rock Moss Set 01, Dead Tree Trunk, Tree Stump 01 | Poly Haven (Rico Cilliers, Jenelle van Heerden, Kless Gyzen, Rob Tuytel) | CC0 1.0 | Rocks and dead wood on the battlefield, reduced to light models |
| Fern 02, Wild Rooibos Bush, Searsia Burchellii, Nettle Plant | Poly Haven (Rob Tuytel, Rico Cilliers, James Ray Cock, Jenelle van Heerden) | CC0 1.0 | Undergrowth, as pictures taken of the models |
| Sandstone Blocks 05, Clay Roof Tiles 02, Weathered Planks, Thatch Roof Angled, Yellow Plaster | Poly Haven | CC0 1.0 | Walls, roofs, timber and houses of towns, and siege engines |
| Brown Leather, Hessian 230, Dark Wood, Rusty Metal 02 and other material scans | Poly Haven | CC0 1.0 | Source material for the soldier texture atlas |
| "RPG Sound Pack" and "Swishes Sound Pack" (all sound is in `src/assets/sounds.mp3`) | artisticdude (OpenGameArt) | CC0 1.0 | Metal clashes, armour, cloth and drawn swords; sword swings |
| "80 CC0 RPG SFX" | rubberduck (OpenGameArt) | CC0 1.0 | Blade clashes, blows on wood, mail |
| "10 Impact/Shield Blocks" and "Crowd Shouting/Speaking Ambience" | Insaniscape_Micah / starninjas (OpenGameArt) | CC0 1.0 | Shield blocks; the distant roar of the battle |
| "Different steps on wood, stone, leaves, gravel and mud" | TinyWorlds (OpenGameArt) | CC0 1.0 | Footsteps |
| "Male Grunt/Yelling Sounds" | megaboots (OpenGameArt) | CC0 1.0 | Effort, shouts, war cries and grunts of pain |
| "Grunts - Male Death and Pain" | Pompei2 (OpenGameArt) | CC0 1.0 | Death cries |
| "Horse Gallop Loop" (`gallop_01`, from freesound.org/s/403026) | Alan McKinney (alanmcki); loop edit posted to OpenGameArt by AntumDeluge | Creative Commons Attribution 3.0 | Hooves. Changes: levelled and packed into `src/assets/sounds.mp3`. |
| ETOPO1 Global Relief Model (in `src/assets/land_*`) | NOAA National Centers for Environmental Information | Public domain | Heights and sea depths of the campaign map. Changes: projected, exaggerated and smoothed. |
| Natural Earth 1:10m coastlines, lakes and rivers (in `src/assets/land_*`, `src/campaign/rivers.js`) | Natural Earth (naturalearthdata.com) | Public domain | Coasts, lakes and rivers of the campaign map, which is also the menu backdrop. Changes: projected and thinned. |
| Portraits of forty invented people (in `src/assets/cast.bin`, as shapes and skins) | Made for this project with an image model (Nano Banana Pro, through Higgsfield) and fitted to the MakeHuman head by `tools/likeness/` | Made for the project owner under their Higgsfield plan | The faces of the career. They depict nobody. |
| Music (`src/assets/music_*.mp3`) | Made for this project with ElevenLabs Music, through Higgsfield | As above | Menu, house, city, map and battle |
| Spoken lines (`src/assets/narration.mp3`, part of `sounds.mp3`) | Made for this project with ElevenLabs voices, through Higgsfield. They are synthetic voices, not recordings of anybody | As above | Cut scenes, speeches and warnings |
| Read-aloud scenes (`src/assets/voice.bin`) | Made for this project with ElevenLabs voices, through Higgsfield. They are synthetic voices, not recordings of anybody | As above | The career's scenes, debates and trials, and campaign events |
| Films (`src/assets/films/*.webm`) | Made for this project with video models, through Higgsfield. The people in them are invented | As above | Menu, openings and endings, and before great moments |
| Furniture, statues and trophies (`src/assets/pieces/*.glb`) | Made for this project with an image-to-3D model, through Higgsfield; reduced and packed by `tools/build-pieces.mjs` | As above | The house, the Senate, the camp and the court |
| Ten paintings (`src/assets/events/*.webp`) | Made for this project with an image model, through Higgsfield | As above | Event cards on the campaign |
| Garden, street, camp fires, cheering (`src/assets/room_*.mp3`, `cheer.mp3`) | Made for this project with a sound model, through Higgsfield | As above | Under the music |
| Horses' voices and the murmur of a crowd (part of `sounds.mp3`, `murmur.mp3`) | Made for this project with Mirelo, through Higgsfield | As above | Horses; the Senate and the Forum |
| MediaPipe Face Landmarker | Google | Apache 2.0 | A tool only: finds the points of a face in the portraits. Not part of the game |
| Cinzel (`src/assets/cinzel.woff2`) | The Cinzel Project Authors (github.com/NDISCOVER/Cinzel) | SIL Open Font License 1.1 | Names and titles |
| three.js | three.js authors | MIT | Rendering |
| meshoptimizer | Arseny Kapoulkine | MIT | Mesh simplification |

The motion-capture data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The head scan (and with it the faces derived from it) and the gallop recording are licensed CC BY, which requires attribution wherever the
game is distributed; keep this file (or an equivalent credit) with any build you publish.
