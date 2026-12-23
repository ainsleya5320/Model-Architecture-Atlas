// Atlas layout: 2048² with 512px tiles (4x4). The head scan fills the top-left 2x2 tiles.
// Keep in sync with tools/build-textures.mjs
export const TILES = {
  skin: [2, 0], cloth: [3, 0], bands: [2, 1], steel: [3, 1],
  bronze: [0, 2], mail: [1, 2], leather: [2, 2], wood: [3, 2],
  hair: [0, 3], plaid: [1, 3], scutum: [2, 3], gshield: [3, 3],
};
const MARGIN = 6 / 512;
const fold = (x) => { x = Math.abs(x) % 2; return x > 1 ? 2 - x : x; }; // triangle wave: seamless "repeat" inside one tile

/** Map tile-local (u,v) to atlas UVs. v runs top→bottom of the tile image. Values outside 0..1 mirror-repeat. */
export function tileUV(tile, u, v, out = [0, 0]) {
  const [c, r] = TILES[tile];
  const fu = MARGIN + fold(u) * (1 - 2 * MARGIN), fv = MARGIN + fold(v) * (1 - 2 * MARGIN);
  out[0] = (c + fu) / 4;
  out[1] = 1 - (r + fv) / 4;
  return out;
}
/** How many faces src/assets/faces_col.jpg holds (4 across, 1024² each): the scan's own, then the variants. See tools/build-faces.mjs */
export const FACES = 8;
/** Head scan UVs (authored for a flipY texture) → the top-left 2x2 tiles of the atlas. */
export function headUV(u, v, out = [0, 0]) {
  out[0] = u * 0.5;
  out[1] = 0.5 + v * 0.5;
  return out;
}
/** The body's own UVs, which lie on a picture of his whole skin (skin_col.jpg): set two to the right, where no tile of the atlas is, so that the shader can tell. */
export function skinUV(u, v, out = [0, 0]) { out[0] = u + 2; out[1] = v; return out; }
