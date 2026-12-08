// The scatter: a field of Things drawn from one number per world cell. A cell's stream (`cell:i:j` of the world's number)
// gives the count and then, per Thing, its place, kind, yaw and size, so the same Thing stands at the same world place
// whichever eye sees it. Far off a cell is drawn by the cheap form of the same Thing (the caller's level by size); the
// number is the same, so the shape never depends on distance. The Land's tufts and the far rows are this form.
export type Stream = () => number;
/** a cell's stream: the world's number and the cell's address (`rng` of growth.ts) */
export type Streams = (no: number, key: string) => Stream;

/** the things in every metre cell between `near` and `reach` of the eye (x, z): `density(d)` is the expected count in a cell at distance d;
 * `make(r, x, z)` takes the rest of the cell's stream and returns the Thing, or nothing where it does not stand */
export function scatter<T>(
  stream: Streams,
  no: number,
  eye: [number, number],
  near: number,
  reach: number,
  density: (d: number) => number,
  make: (r: Stream, x: number, z: number) => T | undefined,
): T[] {
  const out: T[] = [];
  const [ex, ez] = eye;
  for (let i = Math.floor(ex - reach); i < ex + reach; i++)
    for (let j = Math.floor(ez - reach); j < ez + reach; j++) {
      const d = Math.hypot(i + 0.5 - ex, j + 0.5 - ez);
      if (d < near || d > reach) continue;
      const r = stream(no, `cell:${i}:${j}`);
      for (let n = Math.floor(density(d) + r()); n > 0; n--) {
        const t = make(r, i + r(), j + r());
        if (t) out.push(t);
      }
    }
  return out;
}

/** the same form along a line: `n` cells across [x0, x1] (0..1), each with its own stream `${key}:${i}:place` */
export function scatterRow<T>(
  stream: Streams,
  no: number,
  key: string,
  n: number,
  x0: number,
  x1: number,
  make: (i: number, u: number, r: Stream) => T,
): T[] {
  return Array.from({ length: n }, (_, i) => {
    const r = stream(no, `${key}:${i}:place`);
    return make(i, x0 + (x1 - x0) * ((i + 0.5 + (r() - 0.5) * 0.6) / n), r);
  });
}
