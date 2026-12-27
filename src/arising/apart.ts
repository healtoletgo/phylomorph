// Whether a body passes through itself: its limbs, trunk and head as rounded bars about the bones, as thick as the skin is
// there, and how deep one is in another (meta/design/grounded.md). Flesh gives a little; bones do not.

import type { Body } from './body.ts';
import type { Flesh } from './flesh.ts';
import { dot, less, long, mix, type V } from './turns.ts';

/** a place told by bones: so much of the way from one to another, and off that by a move the first one carries */
interface Spot {
  from: number;
  to: number;
  share: number;
}
export interface Part {
  name: string;
  ends: [Spot, Spot];
  /** metres of flesh round the bone at each end */
  thick: [number, number];
}
export interface Parts {
  all: Part[];
  /** the parts that may meet, by number: not those that a joint joins */
  pairs: [number, number][];
}
/** the share of two parts' thickness that has to stay between their bones: the rest is flesh that gives */
export const FIRM = 0.7;

const SIDES = ['L', 'R'] as const;
/** name; from and to, each a bone, or two and how far between; the bones whose skin is its own */
type Row = [string, [string, string, number], [string, string, number], string[]];
const ROWS: Row[] = [
  ['hips', ['upperleg01.L', 'upperleg01.R', 0.1], ['upperleg01.L', 'upperleg01.R', 0.9], ['root']],
  ['belly', ['spine05', 'spine03', 0], ['spine02', 'spine01', 0], ['spine05', 'spine04', 'spine03']],
  ['chest', ['spine02', 'spine01', 0.3], ['spine01', 'neck01', 0.5], ['spine02', 'spine01']],
  ['head', ['neck03', 'head', 1], ['neck03', 'head', 3], ['head']],
  ...SIDES.flatMap((s): Row[] => [
    [
      `thigh.${s}`,
      [`upperleg01.${s}`, `lowerleg01.${s}`, 0.15],
      [`lowerleg01.${s}`, `foot.${s}`, 0],
      [`upperleg01.${s}`],
    ],
    [`shin.${s}`, [`lowerleg01.${s}`, `foot.${s}`, 0.05], [`foot.${s}`, `toe3-1.${s}`, 0], [`lowerleg01.${s}`]],
    [`foot.${s}`, [`foot.${s}`, `toe3-1.${s}`, 0.1], [`foot.${s}`, `toe3-1.${s}`, 1.1], [`foot.${s}`]],
    [
      `upperarm.${s}`,
      [`upperarm01.${s}`, `lowerarm01.${s}`, 0.2],
      [`lowerarm01.${s}`, `wrist.${s}`, 0],
      [`upperarm01.${s}`],
    ],
    [
      `forearm.${s}`,
      [`lowerarm01.${s}`, `wrist.${s}`, 0.05],
      [`wrist.${s}`, `finger3-1.${s}`, 0],
      [`lowerarm01.${s}`, `lowerarm02.${s}`],
    ],
    [
      `hand.${s}`,
      [`wrist.${s}`, `finger3-1.${s}`, 0.1],
      [`wrist.${s}`, `finger3-1.${s}`, 1.2],
      [`wrist.${s}`, `metacarpal2.${s}`, `metacarpal3.${s}`],
    ],
  ]),
];
/** what a joint joins, or is folded against by its own nature */
const JOINED = [
  ['hips', 'belly'],
  ['belly', 'chest'],
  ['chest', 'head'],
  ['hips', 'chest'],
  ['hips', 'thigh'],
  ['belly', 'thigh'],
  ['thigh', 'shin'],
  ['shin', 'foot'],
  ['chest', 'upperarm'],
  ['upperarm', 'forearm'],
  ['forearm', 'hand'],
  ['head', 'upperarm'],
];
const joined = (a: string, b: string): boolean => {
  const [[one, left], [two, right]] = [a.split('.'), b.split('.')] as [[string, string?], [string, string?]];
  if (left && right && left !== right) return false;
  return JOINED.some(([p, q]) => (p === one && q === two) || (p === two && q === one));
};

const spotAt = ({ from, to, share }: Spot, wp: readonly V[]): V => mix(wp[from] as V, wp[to] as V, share);
export const endsOf = (part: Part, wp: readonly V[]): [V, V] => [spotAt(part.ends[0], wp), spotAt(part.ends[1], wp)];

/** how far along each of two bars they are nearest, 0 to 1 */
export function nearest([a, b]: [V, V], [c, d]: [V, V]): [number, number] {
  const [u, v, w] = [less(b, a), less(d, c), less(a, c)];
  const [uu, uv, vv, uw, vw] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)];
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const den = uu * vv - uv * uv;
  let s = den > 1e-9 ? clamp((uv * vw - vv * uw) / den) : 0;
  const t = clamp((uv * s + vw) / (vv || 1e-9));
  s = clamp((uv * t - uw) / (uu || 1e-9));
  return [s, t];
}
/** the parts of a body, as thick as its skin is at rest */
export function partsOf(body: Body, flesh: Flesh): Parts {
  const { bones } = body.h;
  const at = (name: string): number => {
    const found = bones.indexOf(name);
    if (found < 0) throw new Error(`The body has no bone "${name}", which tells whether it passes through itself.`);
    return found;
  };
  const rest = bones.map((_, i): V => [...body.rest.subarray(3 * i, 3 * i + 3)] as unknown as V);
  const all = ROWS.map(([name, from, to, own]): Part => {
    const ends = [from, to].map(([one, other, share]) => ({ from: at(one), to: at(other), share })) as [Spot, Spot];
    const part: Part = { name, ends, thick: [0, 0] };
    const [a, b] = endsOf(part, rest);
    const whose = new Set(own.map(at));
    const near: [number[], number[]] = [[], []];
    for (let v = 0; v < flesh.pos.length / 3; v++) {
      const shares = flesh.skinW.subarray(4 * v, 4 * v + 4);
      if (!whose.has(flesh.skinI[4 * v + shares.indexOf(Math.max(...shares))] as number)) continue;
      const p = [...flesh.pos.subarray(3 * v, 3 * v + 3)] as unknown as V;
      const along = dot(less(p, a), less(b, a)) / dot(less(b, a), less(b, a));
      const t = Math.min(1, Math.max(0, along));
      if (along > -0.2 && along < 1.2) near[t < 0.5 ? 0 : 1].push(long(less(p, mix(a, b, t))));
    }
    part.thick = near.map((far) => {
      if (!far.length) throw new Error(`No skin was found about the body's ${name}.`);
      return far.sort((x, y) => x - y)[far.length >> 1] as number;
    }) as [number, number];
    return part;
  });
  const pairs = all.flatMap((a, i) =>
    all.flatMap((b, j): [number, number][] => (j > i && !joined(a.name, b.name) ? [[i, j]] : [])),
  );
  return { all, pairs };
}
export interface Meeting {
  /** the two parts, by number, how far along each, and the way from the second to the first */
  a: number;
  b: number;
  s: number;
  t: number;
  way: V;
  /** metres they are deeper in each other than flesh gives */
  deep: number;
}
/** the parts of a body that are deeper in each other than flesh gives */
export function meetings({ all, pairs }: Parts, wp: readonly V[], firm = FIRM): Meeting[] {
  const bars = all.map((part) => endsOf(part, wp));
  return pairs.flatMap(([a, b]) => {
    const [one, two] = [bars[a], bars[b]] as [[V, V], [V, V]];
    const [s, t] = nearest(one, two);
    const way = less(mix(...one, s), mix(...two, t));
    const [p, q] = [all[a], all[b]] as [Part, Part];
    const thick = p.thick[0] * (1 - s) + p.thick[1] * s + q.thick[0] * (1 - t) + q.thick[1] * t;
    const deep = firm * thick - long(way);
    return deep > 0 ? [{ a, b, s, t, way, deep }] : [];
  });
}
