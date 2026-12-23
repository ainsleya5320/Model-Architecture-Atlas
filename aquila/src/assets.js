// Every binary asset goes through here so the bundler can fingerprint it (or inline it for the
// single-file build).
import soldier from './assets/soldier.glb?url';
import body from './assets/body.glb?url';
import skinCol from './assets/skin_col.jpg?url';
import head from './assets/head.glb?url';
import horse from './assets/horse.glb?url';
import atlasCol from './assets/atlas_col.jpg?url';
import atlasNor from './assets/atlas_nor.jpg?url';
import facesCol from './assets/faces_col.jpg?url';
import atlasOrm from './assets/atlas_orm.jpg?url';
import sky from './assets/sky.jpg?url';
import skyHdr from './assets/sky_1k.hdr?url';
import grassCol from './assets/terrain_grass_col.jpg?url';
import grassNor from './assets/terrain_grass_nor.jpg?url';
import dirtCol from './assets/terrain_dirt_col.jpg?url';
import dirtNor from './assets/terrain_dirt_nor.jpg?url';
import dryCol from './assets/terrain_dry_col.jpg?url';
import dryNor from './assets/terrain_dry_nor.jpg?url';
import groundRough from './assets/terrain_rough.jpg?url';
import treesCol from './assets/trees_col.webp?url';
import treesNor from './assets/trees_nor.webp?url';
import cast from './assets/cast.bin?url';
import clothes from './assets/clothes.bin?url';
import civic from './assets/civic.glb?url';
import sounds from './assets/sounds.mp3?url';
import stoneCol from './assets/town_stone_col.webp?url';
import stoneNor from './assets/town_stone_nor.webp?url';
import tileCol from './assets/town_tile_col.webp?url';
import tileNor from './assets/town_tile_nor.webp?url';
import timberCol from './assets/town_timber_col.webp?url';
import timberNor from './assets/town_timber_nor.webp?url';
import thatchCol from './assets/town_thatch_col.webp?url';
import thatchNor from './assets/town_thatch_nor.webp?url';
import plasterCol from './assets/town_plaster_col.webp?url';
import plasterNor from './assets/town_plaster_nor.webp?url';

export const ASSETS = { stoneCol, stoneNor, tileCol, tileNor, timberCol, timberNor, thatchCol, thatchNor, plasterCol, plasterNor, earthCol: dryCol, earthNor: dryNor, soldier, body, skinCol, head, horse, atlasCol, atlasNor, atlasOrm, facesCol, sky, skyHdr, grassCol, grassNor, dirtCol, dirtNor, dryCol, dryNor, groundRough, treesCol, treesNor, sounds, cast, clothes, civic };
