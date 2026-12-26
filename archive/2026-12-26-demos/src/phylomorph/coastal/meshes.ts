// The symbolic meshes of V8's renderer (render_phylomorph_v8.py: ringmesh, ellipsoid, tree_parts, rock_parts, grass_parts), ported
// as they are: unit-space parts (x, y in widths, z in heights), each a set of triangles of one base colour.

export type Part = { v: number[][]; f: number[][]; color: [number, number, number] };

function ringmesh(rings: [number, number][], n = 10, phase = 0): { v: number[][]; f: number[][] } {
  const v: number[][] = [];
  const f: number[][] = [];
  for (const [z, r] of rings)
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n + phase;
      v.push([r * Math.cos(a), r * Math.sin(a), z]);
    }
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      const c = b + n;
      const d = a + n;
      f.push([a, b, c], [a, c, d]);
    }
  return { v, f };
}

function ellipsoid(lo: number, hi: number, rx = 0.5, ry = 0.5, off: [number, number] = [0, 0], n = 12) {
  const rings: [number, number][] = [];
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + (Math.PI * k) / 8;
    rings.push([(lo + hi) / 2 + ((hi - lo) / 2) * Math.sin(a), Math.cos(a)]);
  }
  const m = ringmesh(rings, n);
  for (const p of m.v) {
    p[0] = (p[0] ?? 0) * rx + off[0];
    p[1] = (p[1] ?? 0) * ry + off[1];
  }
  return m;
}

/** a tree whose crown starts at `cb` (a fraction of its height): the full mesh, or below 9 px the simple trunk and cone */
export function treeParts(cb: number, deciduous: boolean, simple: boolean): Part[] {
  if (simple)
    return [
      {
        ...ringmesh(
          [
            [0, 0.06],
            [cb, 0.04],
          ],
          4,
        ),
        color: [116, 80, 49],
      },
      {
        ...ringmesh(
          [
            [cb, 0.5],
            [1, 0],
          ],
          5,
        ),
        color: [53, 107, 50],
      },
    ];
  const out: Part[] = [
    {
      ...ringmesh(
        [
          [0, 0.07],
          [cb, 0.045],
          [Math.min(0.94, cb + 0.2), 0.018],
        ],
        9,
      ),
      color: [116, 80, 49],
    },
  ];
  if (deciduous) {
    out.push({ ...ellipsoid(cb, 1, 0.5, 0.45), color: [49, 103, 49] });
    const lobes: [[number, number], number, number, number][] = [
      [[-0.23, 0.02], 0.24, cb + 0.04 * (1 - cb), cb + 0.76 * (1 - cb)],
      [[0.23, -0.06], 0.24, cb + 0.12 * (1 - cb), cb + 0.81 * (1 - cb)],
    ];
    for (const [off, rx, lo, hi] of lobes) out.push({ ...ellipsoid(lo, hi, rx, 0.28, off), color: [62, 119, 54] });
  } else {
    const layers: [number, number, number][] = [
      [0, 0.61, 0.5],
      [0.2, 0.82, 0.39],
      [0.45, 1, 0.28],
    ];
    layers.forEach(([l, h, rad], i) => {
      const lo = cb + (1 - cb) * l;
      const hi = cb + (1 - cb) * h;
      out.push({
        ...ringmesh(
          [
            [lo, rad * 0.83],
            [lo + 0.09 * (hi - lo), rad],
            [hi, 0],
          ],
          11,
          i * 0.22,
        ),
        color: [44 + 7 * i, 96 + 8 * i, 47 + 5 * i],
      });
    });
  }
  return out;
}

export function rockParts(): Part[] {
  const m = ringmesh(
    [
      [0, 0.42],
      [0.23, 0.5],
      [0.72, 0.38],
      [1, 0.1],
    ],
    7,
    0.3,
  );
  const bump = [0, 0.06, -0.04, 0.08, -0.03, 0, 0.04];
  bump.forEach((b, k) => {
    const p = m.v[7 + k];
    if (p) p[2] = (p[2] ?? 0) + b;
  });
  return [{ ...m, color: [143, 136, 124] }];
}

export function grassParts(): Part[] {
  const v: number[][] = [];
  const f: number[][] = [];
  for (let j = 0; j < 7; j++) {
    const a = j * 2.399963;
    const u = [Math.cos(a), Math.sin(a)] as [number, number];
    const n = [-u[1], u[0]] as [number, number];
    const at = (s: number, t: number) => [s * u[0] + t * n[0], s * u[1] + t * n[1]];
    const i = v.length;
    const tip = 0.7 + (0.3 * (j % 3)) / 2;
    v.push(
      [...at(0.09, -0.05), 0],
      [...at(0.09, 0.05), 0],
      [...at(0.28, 0.035), 0.49],
      [...at(0.28, -0.035), 0.49],
      [...at(0.48, 0), tip],
    );
    f.push([i, i + 1, i + 2], [i, i + 2, i + 3], [i + 2, i + 4, i + 3]);
  }
  return [{ v, f, color: [102, 139, 65] }];
}

/** a part list as the vertex buffer the object shader reads: per vertex the three corners of its triangle (so that it can find the face normal after scaling), the base colour 0..1, and which corner it is (13 floats) */
export function flatten(parts: Part[]): Float32Array {
  const out: number[] = [];
  for (const p of parts)
    for (const tri of p.f)
      for (let k = 0; k < 3; k++) {
        for (let c = 0; c < 3; c++) out.push(...(p.v[tri[c] as number] as number[]));
        out.push(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255, k);
      }
  return new Float32Array(out);
}
