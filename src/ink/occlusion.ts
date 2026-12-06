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

/**
 * How thick each point of a closed surface is, 0 thin to 1 thick, worked out once from the mesh's own 3-D shape: for every
 * vertex, the distance through the mesh along its inward normal to the surface on the far side (a ray cast against its
 * triangles), as a share of `full` times the mesh's own size. A fingertip or a web is thin, a palm or wrist thick.
 * pos and nrm as for occlusionOf (normals pointing out).
 */
export function thicknessOf(
  pos: Float32Array,
  nrm: Float32Array,
  tri: ArrayLike<number>,
  options: { full?: number } = {},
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
  const full = (options.full ?? 0.1) * diag;
  const P = (v: number, a: number): number => pos[v * 3 + a] ?? 0;
  const T = Array.from(tri);
  const out = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    if (!used[v]) continue;
    const o = [P(v, 0), P(v, 1), P(v, 2)] as const;
    const d = [-(nrm[v * 3] ?? 0), -(nrm[v * 3 + 1] ?? 0), -(nrm[v * 3 + 2] ?? 0)] as const;
    let best = Infinity;
    for (let i = 0; i + 2 < T.length; i += 3) {
      const [a, b, c] = [T[i] ?? 0, T[i + 1] ?? 0, T[i + 2] ?? 0];
      if (a === v || b === v || c === v) continue;
      const e1 = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)] as const;
      const e2 = [P(c, 0) - P(a, 0), P(c, 1) - P(a, 1), P(c, 2) - P(a, 2)] as const;
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]] as const;
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (Math.abs(det) < 1e-12) continue;
      const s = [o[0] - P(a, 0), o[1] - P(a, 1), o[2] - P(a, 2)] as const;
      const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
      if (u < 0 || u > 1) continue;
      const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]] as const;
      const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
      if (w < 0 || u + w > 1) continue;
      const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      if (t > 1e-6 * diag && t < best) best = t;
    }
    out[v] = Number.isFinite(best) ? Math.min(1, best / full) : 0.5;
  }
  return out;
}
