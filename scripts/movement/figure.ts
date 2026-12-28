// The figure beside the body: lines, each from one place to another. Of our own body it is every bone; of a recording or the camera it is
// what was seen, and nothing that was not, with our face's bones where a face was seen.
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { less, plus, type Q, turned, type V } from '../../src/arising/turns.ts';
import { fingersOf, middle, type Points, SIDES } from './points.ts';

/** the ends of lines, two to a line */
export type Figure = V[];

/** the points that are joined to draw what was seen */
const LINES: [string, string][] = [
  ['shoulder.L', 'shoulder.R'],
  ['hip.L', 'hip.R'],
  ['head', 'neck'],
  ['neck', 'shoulder.L'],
  ['neck', 'shoulder.R'],
  ['nose', 'ear.L'],
  ['nose', 'ear.R'],
  ...SIDES.flatMap((s): [string, string][] => [
    [`shoulder.${s}`, `elbow.${s}`],
    [`elbow.${s}`, `wrist.${s}`],
    [`wrist.${s}`, `knuckle.index.${s}`],
    [`wrist.${s}`, `knuckle.little.${s}`],
    [`shoulder.${s}`, `hip.${s}`],
    [`hip.${s}`, `knee.${s}`],
    [`knee.${s}`, `ankle.${s}`],
    [`ankle.${s}`, `toe.${s}`],
    [`ankle.${s}`, `heel.${s}`],
    ...fingersOf(s).flatMap((joints) =>
      joints.map((joint, k): [string, string] => [k ? (joints[k - 1] as string) : `wrist.${s}`, joint]),
    ),
  ]),
];
export function figureOfPoints(points: Points): Figure {
  return LINES.flatMap(([a, b]) => {
    const [p, q] = [points[a as keyof Points], points[b as keyof Points]];
    return p && q ? [p, q] : [];
  });
}
/** a bone of the face, which hangs on the head and not on the bone before it */
const FACE = /^(jaw|oris|levator|eye|orbicularis|oculi|risorius|tongue)/;
/** in this rig these end where another bone does not begin, so each goes to the next one down instead */
const NEXT: Readonly<Record<string, string>> = { root: 'spine05', spine02: 'spine01', spine01: 'neck01' };

/** every bone of our body, from where it begins to where it ends */
export function figureOfBody(body: Body, sk: Skeleton): Figure {
  const { bones, parents } = body.h;
  const at = (i: number): V => sk.wp[i] as V;
  return bones.flatMap((name, i) => {
    const next = NEXT[name];
    if (next) return [at(i), at(bones.indexOf(next))];
    // (the head's own bone ends at one eye: it is drawn to the crown)
    const from = [0, 1, 2].map((k) => body.rest[3 * i + k] as number) as V;
    const to = name === 'head' ? plus(from, [0, 0.17, 0]) : ([0, 1, 2].map((k) => body.tail[3 * i + k] as number) as V);
    const end = plus(at(i), turned(sk.wq[i] as Q, less(to, from)));
    const parent = parents[i] as number;
    // (a limb or a finger that begins away from where its parent does is joined to it)
    const joins = /^(clavicle|upperleg01|metacarpal|finger1-1|toe\d-1|scapula)/.test(name) ? [at(parent), at(i)] : [];
    return [...joins, at(i), end];
  });
}
/** Our face's bones, set where a face was seen: on its nose and ears, or its head. */
export function figureOfFace(body: Body, sk: Skeleton, points: Points): Figure {
  const ears = middle(points, 'ear');
  const head = body.h.bones.indexOf('head');
  const [at, turn] = [sk.wp[head] as V, sk.wq[head] as Q];
  // (our body has no bones at its ears: they are so far from where its head begins)
  const seen = ears ?? points.head;
  const own = ears ? plus(at, turned(turn, [0, 0.04, 0.01])) : at;
  if (!seen) return [];
  const by = less(seen, own);
  const faceBones = body.h.bones.flatMap((name, i) => (FACE.test(name) ? [i] : []));
  return faceBones.flatMap((i) => {
    const ends = [0, 1, 2].map((k) => (body.tail[3 * i + k] as number) - (body.rest[3 * i + k] as number)) as V;
    const from = plus(sk.wp[i] as V, by);
    return [from, plus(from, turned(sk.wq[i] as Q, ends))];
  });
}
