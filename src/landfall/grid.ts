// The eye grid (design, "One store grid"): log-polar about the eye, radius coordinate u = log(1 + r/r0), angle wrapped.
// Linear near the eye, logarithmic far, one chart and no seam. One grid serves the store (a texel per node) and the mesh (every
// second node). Past the grid's edge (u > uMax) the field is evaluated directly; the grid reaches the mesh's end, so only a far field would.
// (The name "frame" is kept for the drawn frame: this coordinate system is the grid.)
export const R0 = 2; // metres: where the chart turns from linear to logarithmic
export const REACH = 60_000; // metres: the store's outer radius; it reaches the mesh's, so no fragment evaluates the field directly (the range's scatter and blur cost ~12 ms a frame when 12 km was the reach)
export const NT = 556; // nodes round the eye (even: the mesh takes every second)
export const DU = (2 * Math.PI) / NT; // one step in u and in angle: texels are square at every radius
export const NU = 2 * Math.round(Math.log(1 + REACH / R0) / DU / 2); // radial steps in the store (even)
export const U_MAX = NU * DU;
export const STRIDE = 1; // mesh nodes per store node
export const MESH_COLS = NT / STRIDE;
export const EXT_RADIUS = REACH; // the mesh runs to the store's edge
export const MESH_ROWS = Math.ceil(Math.log(1 + EXT_RADIUS / R0) / (DU * STRIDE)) + 1;
export const MESH_STORE_ROWS = NU / STRIDE + 1; // rows 0 .. NU/2 sit on store nodes

/** Triangles over the mesh (vertex = row * MESH_COLS + col; the columns wrap). The vertices carry no attributes: the shader reads gl_VertexID. */
export function meshIndices(): Uint32Array {
  const idx = new Uint32Array((MESH_ROWS - 1) * MESH_COLS * 6);
  let n = 0;
  for (let r = 0; r < MESH_ROWS - 1; r++)
    for (let c = 0; c < MESH_COLS; c++) {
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
