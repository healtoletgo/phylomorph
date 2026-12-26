// Populations (round 5): grass and rocks, instances placed by world cell and drawn over the ground. Ported from Terrain's grass.ts, grass.vert/frag.glsl, meadow.glsl and rocks.ts,
// rewritten for the frame block and the store: the ground's height anywhere is `groundH` (the store and its tail), a blade's rank is its index and own number over a cell's most blades
// (never the zoom), a blade is seen by its length on screen (whole at 6 pixels, gone at 3) and comes and goes by narrowing to nothing, a rock has no cap (its numbers are in the constants texture).
import { hash3, STREAM } from '../language/hash.ts';

// ---- rocks ----
// ---- the CPU's side: what the draw needs of a rock and a ring ----
/** a number to a seed in [0, 1) */
export const fraction = (n: number): number => (hash3(n | 0, STREAM.ROCK_SHAPE, 0) >>> 8) / 16777216;
export interface Rock {
  x: number;
  z: number;
  height: number;
  width: number;
  number: number;
  /** display-encoded colour */
  color: [number, number, number];
  roughness: number;
}
/** a rock's constants (ROCK_STRIDE): x, z, height, width, noise offsets, turn, colour and roughness */
export function rockConstants(r: Rock): number[] {
  return [
    r.x,
    r.z,
    r.height,
    r.width,
    fraction(r.number) * 50,
    fraction(r.number + 1.7) * 50,
    fraction(r.number + 3.1) * 50,
    fraction(r.number + 5.3) * 6.2832,
    ...r.color,
    r.roughness,
  ];
}

/** an icosphere's unit directions and triangles, each edge split `depth` times */
export function icosphere(depth: number): { dirs: Float32Array; tris: Uint16Array } {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: number[][] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  let f: number[][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  const norm = (p: number[]) => {
    const l = Math.hypot(p[0] as number, p[1] as number, p[2] as number);
    return p.map((x) => x / l);
  };
  v.forEach((p, i) => {
    v[i] = norm(p);
  });
  for (let d = 0; d < depth; d++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const known = cache.get(key);
      if (known !== undefined) return known;
      const p = v[a] as number[];
      const q = v[b] as number[];
      v.push(
        norm([
          (p[0] as number) + (q[0] as number),
          (p[1] as number) + (q[1] as number),
          (p[2] as number) + (q[2] as number),
        ]),
      );
      cache.set(key, v.length - 1);
      return v.length - 1;
    };
    const next: number[][] = [];
    for (const [a, b, c] of f as [number, number, number][]) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = next;
  }
  return { dirs: Float32Array.from(v.flat()), tris: Uint16Array.from(f.flat()) };
}
const PX_REF = 0.00104;
const FAR_PX_M = 0.02; // as meadowCount's: metres a pixel spans where the blades are thinned to a steady number a pixel
export const share = (d: number, px: number): number => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)) / (1 + Math.max(0, f - FAR_PX_M) / FAR_PX_M);
};
