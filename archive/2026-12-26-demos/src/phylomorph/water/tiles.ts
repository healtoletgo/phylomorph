// The land and the water as tiles (/water2/): the 50 m world is 16 x 16 tiles of 32 bed texels (3.125 m); each is drawn as an indexed grid of 32, 16, 8 or 4 cells a side by its distance from the eye
// (its level of detail), and not at all when it is outside the view (or, for the water, has none: its lowest ground is above the sea). The vertices are put by their index in the vertex shader (glsl.ts, TILE_VERTEX):
// nothing is stored per vertex; the index buffers (one per level) are shared by every tile.
import { DOMAIN, GRID } from './glsl.ts';

const TEXELS = 32; // bed texels a tile's side
export const TILES = GRID / TEXELS; // tiles a side
const SIDE = DOMAIN / TILES; // metres a tile's side
/** cells a tile's side at each level, and the eye's distance (m) to the tile out to which it holds */
const LEVELS = [
  { n: 32, to: 5 },
  { n: 16, to: 10 },
  { n: 8, to: 20 },
  { n: 4, to: Number.POSITIVE_INFINITY },
];
/** the water's waves and tide rise above the sea by up to this (m): a tile with ground higher than that over the sea has no water */
const WATER_RISE = 1.2;
const SLAB = -10;
const MID = DOMAIN / 2;
const WORLD_R = DOMAIN / 2;

type Tile = { x0: number; y0: number; lo: number; hi: number; rim: boolean; level: number };

export function createTiles(gl: WebGL2RenderingContext) {
  // one vertex array per level, holding its index buffer (no attributes: the vertex shader reads gl_VertexID)
  const vaos = LEVELS.map(({ n }) => {
    const w = n + 3;
    const idx = new Uint16Array((w - 1) * (w - 1) * 6);
    let k = 0;
    for (let j = 0; j < w - 1; j++)
      for (let i = 0; i < w - 1; i++) {
        const a = j * w + i;
        idx.set([a, a + 1, a + w, a + w, a + 1, a + w + 1], k);
        k += 6;
      }
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    if (!vao || !buf)
      throw new Error('water tiles: could not make a vertex array or a buffer (the graphics context may be lost)');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idx.length, verts: w * w };
  });
  const tiles: Tile[] = [];
  for (let ty = 0; ty < TILES; ty++)
    for (let tx = 0; tx < TILES; tx++) {
      const x0 = tx * SIDE;
      const y0 = ty * SIDE;
      // the tile reaches the wall of the world when any of its corners is past the disc
      const rim = [0, SIDE].some((dx) => [0, SIDE].some((dy) => Math.hypot(x0 + dx - MID, y0 + dy - MID) > WORLD_R));
      // wholly outside the disc: nothing (the wall is drawn from the tiles inside, one cell past)
      const nx = Math.min(Math.max(MID, x0), x0 + SIDE);
      const ny = Math.min(Math.max(MID, y0), y0 + SIDE);
      if (Math.hypot(nx - MID, ny - MID) > WORLD_R) continue;
      tiles.push({ x0, y0, lo: 0, hi: 0, rim, level: 0 });
    }
  /** the heights of each tile's ground (the bed's R channel, GRID squared texels, row j from z = 0): called with every bake */
  function setBed(data: Float32Array): void {
    for (const t of tiles) {
      const i0 = Math.round((t.x0 / DOMAIN) * GRID);
      const j0 = Math.round((t.y0 / DOMAIN) * GRID);
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      // one texel past the tile each way: the vertices on its edge read the bed's bilinear
      for (let j = Math.max(0, j0 - 1); j <= Math.min(GRID - 1, j0 + TEXELS); j++)
        for (let i = Math.max(0, i0 - 1); i <= Math.min(GRID - 1, i0 + TEXELS); i++) {
          const h = data[(j * GRID + i) * 4] as number;
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
      t.lo = t.rim ? SLAB : lo - 0.4; // the skirt drops 0.3 m
      t.hi = hi;
    }
  }
  /** the level of each tile for an eye at `eye` (the distance to the tile's box) */
  function levelsFor(eye: number[]): void {
    for (const t of tiles) {
      const dx = Math.max(t.x0 - (eye[0] as number), 0, (eye[0] as number) - (t.x0 + SIDE));
      const dy = Math.max(t.y0 - (eye[1] as number), 0, (eye[1] as number) - (t.y0 + SIDE));
      const dz = Math.max(t.lo - (eye[2] as number), 0, (eye[2] as number) - t.hi);
      const d = Math.hypot(dx, dy, dz);
      // a tile at the wall of the world is never coarser than 20 cm cells: the wall's edge is made of the cells' own corners, and 80 cm ones cut it in steps
      t.level = Math.min(
        LEVELS.findIndex((l) => d < l.to),
        t.rim ? 1 : LEVELS.length,
      );
    }
  }
  /** true when the tile's box (to `hi` metres up) is wholly outside the view of `vp` (column-major, world to clip) */
  function outside(t: Tile, vp: Float32Array, hi: number): boolean {
    let mask = 63; // a bit per clip plane: set while every corner so far is outside it
    for (let c = 0; c < 8; c++) {
      const x = t.x0 + (c & 1 ? SIDE : 0);
      const y = t.y0 + (c & 2 ? SIDE : 0);
      const z = c & 4 ? hi : t.lo;
      const cx = (vp[0] as number) * x + (vp[4] as number) * y + (vp[8] as number) * z + (vp[12] as number);
      const cy = (vp[1] as number) * x + (vp[5] as number) * y + (vp[9] as number) * z + (vp[13] as number);
      const cz = (vp[2] as number) * x + (vp[6] as number) * y + (vp[10] as number) * z + (vp[14] as number);
      const cw = (vp[3] as number) * x + (vp[7] as number) * y + (vp[11] as number) * z + (vp[15] as number);
      let m = 0;
      if (cx > cw) m |= 1;
      if (cx < -cw) m |= 2;
      if (cy > cw) m |= 4;
      if (cy < -cw) m |= 8;
      if (cz > cw) m |= 16;
      if (cz < -cw) m |= 32;
      mask &= m;
      if (!mask) return false;
    }
    return true;
  }
  let drawnVerts = 0;
  let drawnTiles = 0;
  /** draws the tiles in view of `vp`, setting the tile uniform `uTile` of the program in use; `water`: only those with water (ground under `sea` + the waves' rise), to that height; returns the vertices drawn */
  function draw(uTile: WebGLUniformLocation | null, vp: Float32Array, water: number | null): number {
    let verts = 0;
    let count = 0;
    for (const t of tiles) {
      if (water !== null && t.lo >= water + WATER_RISE) continue;
      if (outside(t, vp, water !== null ? Math.max(t.hi, water + WATER_RISE) : t.hi)) continue;
      const l = LEVELS[t.level] as (typeof LEVELS)[number];
      const v = vaos[t.level] as (typeof vaos)[number];
      gl.uniform4f(uTile, t.x0, t.y0, SIDE / l.n, l.n);
      gl.bindVertexArray(v.vao);
      gl.drawElements(gl.TRIANGLES, v.count, gl.UNSIGNED_SHORT, 0);
      verts += v.verts;
      count++;
    }
    drawnVerts = verts;
    drawnTiles = count;
    return verts;
  }
  return {
    setBed,
    levelsFor,
    draw,
    /** the last draw's vertices and tiles (for the cost script) */
    stats: () => ({ verts: drawnVerts, tiles: drawnTiles, of: tiles.length }),
  };
}
