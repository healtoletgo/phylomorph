// The eye grid (design, "One store grid"): log-polar about the eye, radius coordinate u = log(1 + r/r0), angle wrapped.
// Linear near the eye, logarithmic far, one chart and no seam. One grid serves the store (a texel per node)
// and the mesh (every
// second node). Past the grid's edge (u > uMax) the field is evaluated directly;
// the grid reaches the mesh's end, so only a far field would.
// (The name "frame" is kept for the drawn frame: this coordinate system is the grid.)
export const R0 = 2; // metres: where the chart turns from linear to logarithmic
// metres: the store's outer radius; it reaches the mesh's, so no fragment evaluates the field directly (the range's
// scatter and blur cost ~12 ms a frame when 12 km was the reach)
export const REACH = 60_000;
export const NT = 556; // nodes round the eye (even: the mesh takes every second)
export const DU = (2 * Math.PI) / NT; // one step in u and in angle: texels are square at every radius
export const NU = 2 * Math.round(Math.log(1 + REACH / R0) / DU / 2); // radial steps in the store (even)
export const U_MAX = NU * DU;
export const STRIDE = 1; // mesh nodes per store node
export const MESH_COLS = NT / STRIDE;
export const EXT_RADIUS = REACH; // the mesh runs to the store's edge
export const MESH_ROWS = Math.ceil(Math.log(1 + EXT_RADIUS / R0) / (DU * STRIDE)) + 1;
export const MESH_STORE_ROWS = NU / STRIDE + 1; // rows 0 .. NU/2 sit on store nodes

/** Triangles over the mesh (vertex = row * MESH_COLS + col;
  the columns wrap). The vertices carry no attributes: the shader reads gl_VertexID. Laid out column by column,
 * so the columns a view can see are one run of indices (two where it wraps): meshColumns. */
export const COLUMN_INDICES = (MESH_ROWS - 1) * 6;
export function meshIndices(): Uint32Array {
  const idx = new Uint32Array((MESH_ROWS - 1) * MESH_COLS * 6);
  let n = 0;
  for (let c = 0; c < MESH_COLS; c++)
    for (let r = 0; r < MESH_ROWS - 1; r++) {
      const c1 = (c + 1) % MESH_COLS;
      const a = r * MESH_COLS + c;
      const b = r * MESH_COLS + c1;
      const d = (r + 1) * MESH_COLS + c;
      const e = (r + 1) * MESH_COLS + c1;
      idx.set([a, d, b, b, d, e], n);
      n += 6;
    }
  return idx;
}
/**
 * The runs of mesh columns [first, count] a view's wedge holds (its bearings from north through east, as
 * populations.ts wedge gives them; null: all round), with a column's slack each side. A column c spans the angle th
 * from c to c + 1 steps of DU, th measured from east toward south (the grid's atan(z, x))
 */
export function meshColumns(w: [number, number] | null): [number, number][] {
  if (!w || w[1] - w[0] >= 2 * Math.PI) return [[0, MESH_COLS]];
  const SLACK = 2;
  const c0 = Math.floor((w[0] - Math.PI / 2) / (DU * STRIDE)) - SLACK;
  const c1 = Math.ceil((w[1] - Math.PI / 2) / (DU * STRIDE)) + SLACK;
  const n = Math.min(MESH_COLS, c1 - c0);
  const first = ((c0 % MESH_COLS) + MESH_COLS) % MESH_COLS;
  if (first + n <= MESH_COLS) return [[first, n]];
  return [
    [first, MESH_COLS - first],
    [0, first + n - MESH_COLS],
  ];
}

/**
 * The mesh's triangles parted in two: `dry`, the cells with no water to show, then `wet`, the rest; each column by
 * column, column c's being indices [part[c], part[c + 1]) of the one list.
 */
export type CellParts = { index: Uint32Array; dry: Uint32Array; wet: Uint32Array; near: Uint8Array };
/**
 * `over`: how far the ground stands over the water's surface at a node (row, column), metres; a cell is dry when its
 * four nodes stand clear by more than the detail finer than the mesh can dig. `before`: the last parting, given back
 * itself when the water's edge has not crossed a node (most edits of the land).
 */
export function partCells(over: (row: number, col: number) => number, before?: CellParts): CellParts {
  const near = new Uint8Array(MESH_ROWS * MESH_COLS); // a node near water
  for (let r = 0; r < MESH_ROWS; r++) {
    const clear = 0.4 + 0.15 * R0 * Math.exp(r * DU * STRIDE) * DU * STRIDE;
    for (let c = 0; c < MESH_COLS; c++)
      if (over(Math.min(r * STRIDE, NU), c * STRIDE) < clear) near[r * MESH_COLS + c] = 1;
  }
  if (before?.near.every((v, i) => v === near[i])) return before;
  const all = meshIndices();
  const index = new Uint32Array(all.length);
  let n = 0;
  const take = (wet: boolean): Uint32Array => {
    const start = new Uint32Array(MESH_COLS + 1);
    for (let c = 0; c < MESH_COLS; c++) {
      start[c] = n;
      const c1 = (c + 1) % MESH_COLS;
      for (let r = 0; r < MESH_ROWS - 1; r++) {
        const a = r * MESH_COLS;
        const b = a + MESH_COLS;
        if (!!(near[a + c] || near[a + c1] || near[b + c] || near[b + c1]) !== wet) continue;
        const at = (c * (MESH_ROWS - 1) + r) * 6;
        for (let k = 0; k < 6; k++) index[n++] = all[at + k] as number;
      }
    }
    start[MESH_COLS] = n;
    return start;
  };
  const dry = take(false);
  return { index, dry, wet: take(true), near };
}

// ---- the crags: a finer mesh over the cliffs near enough for their outline to be read ----
/** how many parts a cell's side is split into */
export const CRAG_SPLIT = 10;
/** metres from the eye the crags reach (they sink into the ground over the last third) */
export const CRAG_REACH = 1000;
/** texels to a row of their table */
export const CRAGS_WIDE = 2048;
/** the cells there is room for, the nearest kept */
const CRAGS_MOST = 8000;
export type Crags = { cells: Int32Array; start: Uint32Array; left: number };
/** one cell's triangles, the same for every cell */
export function cragTriangles(): Uint16Array {
  const side = CRAG_SPLIT + 1;
  const out: number[] = [];
  for (let a = 0; a < CRAG_SPLIT; a++)
    for (let b = 0; b < CRAG_SPLIT; b++) {
      const v = a * side + b;
      out.push(v, v + side, v + 1, v + 1, v + side, v + side + 1);
    }
  return Uint16Array.from(out);
}
/**
 * The cells steeper than `steep` (a tangent) at a corner, from the store's heights (`at`: row, column), and over the
 * sea: [row, column] each, column by column, and where each column's cells start; `left`: how many
 * there was no room for. The eye stays where it is, `eye` metres high, so a cell that nearer ground hides is left out.
 */
export function cragCells(at: (row: number, col: number) => number, steep: number, sea: number, eye: number): Crags {
  const rows = Math.min(NU - 1, Math.floor(Math.log(1 + CRAG_REACH / R0) / DU));
  const isSteep = new Uint8Array((rows + 2) * NT);
  for (let i = 1; i <= rows + 1; i++) {
    const r = R0 * (Math.exp(i * DU) - 1);
    for (let j = 0; j < NT; j++) {
      const out = (at(i + 1, j) - at(i - 1, j)) / (2 * DU) / (r + R0);
      const round = (at(i, (j + 1) % NT) - at(i, (j + NT - 1) % NT)) / (2 * DU) / Math.max(r, 0.2 * R0);
      if (Math.hypot(out, round) > steep && at(i, j) > sea) isSteep[i * NT + j] = 1;
    }
  }
  // a node is seen where a crag on it, some metres high, would stand over all the ground before it
  const CRAG = 4;
  const seen = new Uint8Array((rows + 2) * NT);
  for (let j = 0; j < NT; j++) {
    let over = Number.NEGATIVE_INFINITY;
    for (let i = 1; i <= rows + 1; i++) {
      const r = R0 * (Math.exp(i * DU) - 1);
      if ((at(i, j) + CRAG - eye) / r > over) seen[i * NT + j] = 1;
      over = Math.max(over, (at(i, j) - eye) / r);
    }
  }
  const some = (what: Uint8Array, i: number, j: number, k: number): boolean =>
    !!(what[i * NT + j] || what[i * NT + k] || what[(i + 1) * NT + j] || what[(i + 1) * NT + k]);
  let found: [number, number][] = [];
  for (let i = 1; i <= rows; i++)
    for (let j = 0; j < NT; j++) {
      const k = (j + 1) % NT;
      if (some(isSteep, i, j, k) && some(seen, i, j, k)) found.push([i, j]);
    }
  const left = Math.max(0, found.length - CRAGS_MOST);
  found = found.slice(0, CRAGS_MOST).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const start = new Uint32Array(NT + 1);
  for (const [, j] of found) start[j + 1] = (start[j + 1] as number) + 1;
  for (let j = 0; j < NT; j++) start[j + 1] = (start[j + 1] as number) + (start[j] as number);
  return { cells: Int32Array.from(found.flat()), start, left };
}

/** metres from the eye to the last of the small stones (stones.ts); they grow smaller over the last 8 */
export const STONE_REACH = 44;
