/**
 * How shut in each point of a surface is, 0 open to 1 enclosed (the share of ambient light taken away), worked out once from the mesh's own 3-D shape (not
 * from what the ink buffer shows): for every vertex, the nearby vertices that stand above its tangent plane enclose it.
 * A crease between fingers or a palm line is enclosed; a flat or convex place is not. The reach is a fraction of the
 * mesh's own size, so it scales with the thing. Never black: at most `depth` of the ambient is taken away.
 * pos is x, y, z a vertex; nrm the same, in the same axes (pass the normals as the positions are oriented).
 */
export function occlusionOf(
  pos: Float32Array,
  nrm: Float32Array,
  tri: ArrayLike<number>,
  options: { radius?: number; depth?: number } = {},
): Float32Array {
  const n = pos.length / 3;
  const used = new Uint8Array(n);
  for (const v of Array.from(tri)) used[v] = 1;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++)
    if (used[v])
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a] ?? 0, pos[v * 3 + a] ?? 0);
        hi[a] = Math.max(hi[a] ?? 0, pos[v * 3 + a] ?? 0);
      }
  const diag = Math.hypot((hi[0] ?? 0) - (lo[0] ?? 0), (hi[1] ?? 0) - (lo[1] ?? 0), (hi[2] ?? 0) - (lo[2] ?? 0));
  const R = (options.radius ?? 0.05) * diag;
  const depth = Math.min(options.depth ?? 0.25, 0.25);
  const cell = new Map<number, number[]>();
  const key = (x: number, y: number, z: number): number => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  const at = (v: number, a: number): number => Math.floor(((pos[v * 3 + a] ?? 0) - (lo[a] ?? 0)) / R);
  for (let v = 0; v < n; v++)
    if (used[v]) {
      const k = key(at(v, 0), at(v, 1), at(v, 2));
      const c = cell.get(k);
      if (c) c.push(v);
      else cell.set(k, [v]);
    }
  const out = new Float32Array(n).fill(0);
  for (let v = 0; v < n; v++) {
    if (!used[v]) continue;
    const [px, py, pz] = [pos[v * 3] ?? 0, pos[v * 3 + 1] ?? 0, pos[v * 3 + 2] ?? 0];
    const [nx, ny, nz] = [nrm[v * 3] ?? 0, nrm[v * 3 + 1] ?? 0, nrm[v * 3 + 2] ?? 0];
    let shut = 0;
    let all = 0;
    const [cx, cy, cz] = [at(v, 0), at(v, 1), at(v, 2)];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const u of cell.get(key(cx + i, cy + j, cz + k)) ?? []) {
            if (u === v) continue;
            const [dx, dy, dz] = [(pos[u * 3] ?? 0) - px, (pos[u * 3 + 1] ?? 0) - py, (pos[u * 3 + 2] ?? 0) - pz];
            const len = Math.hypot(dx, dy, dz);
            if (len >= R || len < 1e-9) continue;
            const w = 1 - len / R;
            all += w;
            // how far above the tangent plane it stands (sine of the angle): a slope's own neighbours sit near 0
            const up = (dx * nx + dy * ny + dz * nz) / len;
            shut += w * Math.max(0, Math.min(1, (up - 0.2) / 0.5));
          }
    if (all > 0) out[v] = depth * Math.max(0, Math.min(1, ((2 * shut) / all - 0.35) / 0.65)) ** 2;
  }
  return out;
}
