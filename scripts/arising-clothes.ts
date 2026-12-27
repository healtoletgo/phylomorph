// A person's clothes as soft cloth, made once when the scene is compiled. The body's file has them as its own skin
// lifted 3 mm, so they show the muscles under them and end in nothing. Here they hang a little free, are drawn over the
// hollows of the body, have a few broad folds where a seated body gathers them, and an edge as thick as cloth is.
import type { Body } from '../src/arising/body.ts';
import { dot, less, long, plus, times, unit, type V } from '../src/arising/turns.ts';
import { facings } from './arising-facings.ts';

/** metres the cloth stands off the skin: where it is drawn tight, and where it hangs free */
const TIGHT = 0.004;
const FREE = 0.011;
/** how often the cloth is drawn even, which takes it straight over a hollow */
const EVEN = 10;
/** metres an edge is thick, and how far its inside is seen */
const THICK = 0.007;
const INSIDE = 0.018;

/** A fold: a crease from one place to another on the body at rest (its left; the right has its own like it), how wide
 * and how deep, metres. */
interface Fold {
  from: V;
  to: V;
  wide: number;
  deep: number;
}
const FOLDS: Fold[] = [
  // from the armpit over the chest and the back, and round the sleeve
  { from: [0.165, 1.27, 0.09], to: [0.07, 1.2, 0.15], wide: 0.022, deep: 0.0102 },
  { from: [0.165, 1.24, -0.05], to: [0.08, 1.15, -0.09], wide: 0.024, deep: 0.0102 },
  { from: [0.2, 1.3, 0.09], to: [0.265, 1.24, 0.06], wide: 0.02, deep: 0.0085 },
  // the shirt gathers over the waist and the lap of someone seated
  { from: [0.15, 1.075, 0.06], to: [0.0, 1.05, 0.13], wide: 0.024, deep: 0.0075 },
  { from: [0.165, 1.0, 0.04], to: [0.03, 0.985, 0.13], wide: 0.024, deep: 0.0084 },
  { from: [0.14, 1.12, -0.06], to: [0.02, 1.09, -0.07], wide: 0.024, deep: 0.0047 },
  // the trousers from the hip down the thigh, behind the knee, and over the ankle
  { from: [0.17, 0.88, 0.09], to: [0.08, 0.76, 0.12], wide: 0.026, deep: 0.0136 },
  { from: [0.2, 0.82, 0.05], to: [0.13, 0.68, 0.11], wide: 0.026, deep: 0.0102 },
  { from: [0.21, 0.52, 0.02], to: [0.1, 0.47, 0.08], wide: 0.024, deep: 0.0119 },
  { from: [0.2, 0.46, 0.0], to: [0.1, 0.42, 0.06], wide: 0.024, deep: 0.0102 },
  { from: [0.23, 0.18, 0.04], to: [0.14, 0.15, 0.08], wide: 0.022, deep: 0.0102 },
  { from: [0.23, 0.13, -0.02], to: [0.15, 0.115, 0.07], wide: 0.02, deep: 0.0085 },
];

/** metres from a place to the line between two, and how near the line's middle, 0 at its ends to 1 */
function toLine(p: V, a: V, b: V): [number, number] {
  const way = less(b, a);
  const t = Math.min(1, Math.max(0, dot(less(p, a), way) / dot(way, way)));
  return [long(less(p, plus(a, way, t))), Math.sin(Math.PI * (0.15 + 0.7 * t)) ** 0.7];
}
const three = (from: ArrayLike<number>, v: number): V => [
  from[3 * v] as number,
  from[3 * v + 1] as number,
  from[3 * v + 2] as number,
];

/** how far out a fold has the cloth, metres, and how far down in its crease it is, 0 to 1 */
function foldedAt(p: V): [number, number] {
  let [out, crease] = [0, 0];
  for (const { from, to, wide, deep } of FOLDS)
    for (const side of [1, -1]) {
      // (the right side's are a little lower and shallower)
      const mirrored = (x: V): V => [side * x[0], x[1] - (side < 0 ? 0.012 : 0), x[2]];
      const [far, near] = toLine(p, mirrored(from), mirrored(to));
      const down = Math.exp(-((far / wide) ** 2)) * near * (side < 0 ? 0.8 : 1);
      const beside = Math.exp(-(((far - 1.7 * wide) / wide) ** 2)) * near;
      out += deep * (0.8 * beside - down);
      crease = Math.max(crease, down);
    }
  return [out, crease];
}

/** each corner's neighbours, and the edges of the cloth: from corner to corner as their one triangle goes round */
function woven(triangles: Uint16Array, count: number): { beside: Set<number>[]; edges: [number, number][] } {
  const beside = Array.from({ length: count }, () => new Set<number>());
  const edges = new Map<string, [number, number]>();
  for (let t = 0; t < triangles.length; t += 3)
    for (const k of [0, 1, 2]) {
      const [a, b] = [triangles[t + k], triangles[t + ((k + 1) % 3)]] as [number, number];
      beside[a]?.add(b);
      beside[b]?.add(a);
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (!edges.delete(key)) edges.set(key, [a, b]);
    }
  return { beside, edges: [...edges.values()] };
}

export interface Dressed {
  body: Body;
  /** how deep in a crease each corner of the clothes is, 0 to 1 */
  creased: Float32Array;
}
/** the body in clothes of cloth */
export function dressed(body: Body): Dressed {
  const { clothes, skin, clothTriangles } = body;
  const count = clothes.pos.length / 3;
  const { beside, edges } = woven(clothTriangles, count);
  const hem = new Set(edges.flat());
  const outward = facings(skin.pos, body.triangles);
  const was = facings(clothes.pos, clothTriangles);
  // the skin under each corner: the nearest that faces the same way
  const under = Array.from({ length: count }, (_, v) => {
    const [p, n] = [three(clothes.pos, v), three(was, v)];
    let [best, at] = [Infinity, 0];
    for (let s = 0; s < skin.pos.length / 3; s++) {
      const [dx, dy, dz] = [
        (skin.pos[3 * s] as number) - p[0],
        (skin.pos[3 * s + 1] as number) - p[1],
        (skin.pos[3 * s + 2] as number) - p[2],
      ];
      const far = dx * dx + dy * dy + dz * dz;
      if (far < best && dot(three(outward, s), n) > 0.3) [best, at] = [far, s];
    }
    return at;
  });
  let at = Array.from({ length: count }, (_, v) => three(clothes.pos, v));
  const off = (p: V, v: number, least: number): V => {
    const s = under[v] as number;
    const n = three(outward, s);
    return plus(p, n, Math.max(0, least - dot(less(p, three(skin.pos, s)), n)));
  };
  for (let pass = 0; pass < EVEN; pass++)
    at = at.map((p, v) => {
      const near = [...(beside[v] as Set<number>)];
      if (hem.has(v)) return p;
      const middle = times(
        near.reduce((sum, b) => plus(sum, at[b] as V), [0, 0, 0] as V),
        1 / near.length,
      );
      return off(plus(p, less(middle, p), 0.5), v, TIGHT);
    });
  const flat = Float32Array.from(at.flat());
  const faces = facings(flat, clothTriangles);
  const creases = at.map((p) => foldedAt(p));
  const hangs = at.map((p, v) => {
    // (it lies on the shoulders, and hangs from them)
    const lies = Math.max(0, (faces[3 * v + 1] as number) - 0.3) / 0.7;
    const free = FREE * (1 - 0.7 * lies) * (hem.has(v) ? 0.8 : 1);
    return off(plus(p, three(faces, v), free - TIGHT + (creases[v]?.[0] ?? 0)), v, TIGHT);
  });

  // an edge turns in, as thick as the cloth, and its inside is seen for a little way
  const lip = [...hem];
  const place = new Map(lip.map((v, i) => [v, i]));
  const inward = lip.map((v) => {
    const middle = [...(beside[v] as Set<number>)].filter((b) => !hem.has(b));
    const back = middle.reduce((sum, b) => plus(sum, less(hangs[b] as V, hangs[v] as V)), [0, 0, 0] as V);
    return plus(plus(hangs[v] as V, three(faces, v), -THICK), unit(back), INSIDE);
  });
  const edge = lip.map((v, i) =>
    plus(plus(hangs[v] as V, three(faces, v), -THICK), less(inward[i] as V, hangs[v] as V), 0.1),
  );
  const [first, second] = [count, count + lip.length];
  const strip: number[] = [];
  for (const [a, b] of edges) {
    const [i, j] = [place.get(a) as number, place.get(b) as number];
    strip.push(b, a, first + i, b, first + i, first + j);
    strip.push(first + j, first + i, second + i, first + j, second + i, second + j);
  }
  const all = [...hangs, ...edge, ...inward];
  const source = [...Array(count).keys(), ...lip, ...lip];
  const like = <T extends Uint8Array | Int16Array | Float32Array>(a: T, wide: number): T => {
    const out = new (a.constructor as new (n: number) => T)(wide * source.length);
    source.forEach((v, i) => {
      out.set(a.subarray(wide * v, wide * (v + 1)), wide * i);
    });
    return out;
  };

  const fits = new Map([...body.fits.clothes].map(([pose, fit]) => [pose, like(fit, 3)]));
  const mesh = {
    ...clothes,
    pos: Float32Array.from(all.flat()),
    skinI: like(clothes.skinI, 4),
    skinW: like(clothes.skinW, 4),
    region: like(clothes.region, 1),
    size: like(clothes.size, 1),
    ...(clothes.breath ? { breath: like(clothes.breath, 3) } : {}),
  };
  return {
    body: {
      ...body,
      clothes: mesh,
      clothTriangles: Uint16Array.from([...clothTriangles, ...strip]),
      fits: { ...body.fits, clothes: fits },
    },
    // (the inside of an edge is in the shade of the cloth)
    creased: Float32Array.from(source, (v, i) => (i >= second ? 1 : (creases[v]?.[1] ?? 0))),
  };
}
