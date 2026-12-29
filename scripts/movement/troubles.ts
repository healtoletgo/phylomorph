// What is wrong with a whole way as it would be shown, so that of several ways the soundest can be gone (library.ts).
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { less, long, type V } from '../../src/arising/turns.ts';
import { type Bar, barsOf, gap, HEAD, TRUNK } from './clear.ts';
import { SIDES } from './points.ts';
import { weigher } from './weight.ts';

/** looks a second, and at least so many */
const [LOOKS, LEAST] = [12, 10];
/** What all but 3 in 100 recorded moves stay under (review/people.json): a limb in another part of the body, metres deeper than at either
 * end; the weight outside what bears it, metres further than at the ends; the trunk leant, and a knee or elbow bent, further than at them,
 * degrees; and the hips up and down more than they had to, metres. */
const PEOPLE = { through: 0.021, falls: 0.226, leans: 22.4, strays: 100, bobs: 0.436 };
/** Anything wrong at all counts for so much, and for more the worse it is, up to so much more, or the worst would hide the rest. */
const [ANY, MOST] = [0.5, 4];
/** what is this near to wrong, as a share, counts as it: fewer looks are taken than it is judged by */
const NEARLY = 0.92;

const [L, R] = [barsOf('L'), barsOf('R')];
const APART: readonly (readonly [Bar, Bar])[] = [
  ...[L, R].flatMap((one) =>
    [one.fore, one.hand].flatMap((arm) =>
      [TRUNK, HEAD, L.thigh, R.thigh, L.shin, R.shin].map((part) => [arm, part] as const),
    ),
  ),
  ...[L.fore, L.hand].flatMap((a) => [R.fore, R.hand].map((b) => [a, b] as const)),
  ...([
    [L.shin, R.shin],
    [L.shin, R.thigh],
    [L.thigh, R.shin],
  ] as const),
];
const angle = (a: V, b: V): number =>
  Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (long(a) * long(b))))) *
  (180 / Math.PI);

/** at every so many looks, sparser first; the last is all of them */
const SPARSELY = [4, 2, 1];
interface Look {
  deep: number[];
  bent: number[];
  high: number;
  lean: number;
  out: number;
}
/** what is wrong in some looks at a way, in their order */
function found(looks: readonly Look[], first: Look, last: Look): Record<keyof typeof PEOPLE, number> {
  const most = (of: (one: Look) => number): number => looks.reduce((sum, one) => Math.max(sum, of(one)), 0);
  const outs = looks.map((one) => one.out).sort((a, b) => b - a);
  return {
    through: most((one) =>
      Math.max(...one.deep.map((d, k) => d - Math.max(first.deep[k] as number, last.deep[k] as number))),
    ),
    falls: (outs[Math.floor((looks.length - 1) * 0.1)] as number) - Math.max(first.out, last.out),
    leans: most((one) => one.lean) - Math.max(first.lean, last.lean),
    bobs:
      looks.slice(1).reduce((sum, one, i) => sum + Math.abs(one.high - (looks[i] as Look).high), 0) -
      Math.abs(last.high - first.high),
    strays: most((one) =>
      Math.max(
        ...one.bent.map((d, k) => {
          const [a, b] = [first.bent[k], last.bent[k]] as [number, number];
          return Math.max(d - Math.max(a, b), Math.min(a, b) - d);
        }),
      ),
    ),
  };
}
const amount = (wrong: Record<keyof typeof PEOPLE, number>, all: boolean): number =>
  (Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]).reduce((so, key) => {
    const share = wrong[key] / PEOPLE[key];
    if (share < NEARLY || (key === 'falls' && !all)) return so;
    return so + ANY + Math.max(0, Math.min(MOST, share - 1));
  }, 0);

/** how much is wrong with a way: 0 where nothing is worse than in people's own moves.
 * With `enough` it stops once so much is found, and says at least that. */
export function troubling(body: Body): (at: (seconds: number) => Pose, seconds: number, enough?: number) => number {
  const weight = weigher(body);
  const bone = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which its way is judged by.`);
    return i;
  };
  const pairs = APART.map(([a, b]) => [bone(a[0]), bone(a[1]), bone(b[0]), bone(b[1]), a[2] + b[2]] as const);
  const bends = SIDES.flatMap((side) => [
    [`upperarm01.${side}`, `lowerarm01.${side}`, `wrist.${side}`].map(bone),
    [`upperleg01.${side}`, `lowerleg01.${side}`, `foot.${side}`].map(bone),
  ]) as [number, number, number][];
  const [root, neck] = [bone('root'), bone('neck01')];
  const look = ({ wp, ...rest }: Skeleton): Look => {
    const at = (i: number): V => wp[i] as V;
    return {
      deep: pairs.map(([a, b, c, d, thick]) => Math.max(0, thick - gap(at(a), at(b), at(c), at(d)))),
      bent: bends.map(([a, b, c]) => angle(less(at(a), at(b)), less(at(c), at(b)))),
      high: at(root)[1],
      lean: angle(less(at(neck), at(root)), [0, 1, 0]),
      out: weight({ wp, ...rest }) ?? 0.3,
    };
  };
  return (at, seconds, enough = Infinity) => {
    const count = Math.max(LEAST, Math.round(seconds * LOOKS));
    const looks: Look[] = [];
    const see = (i: number): void => {
      looks[i] ??= look(fk(body, at((seconds * i) / count)));
    };
    see(0);
    see(count);
    const [first, last] = [looks[0], looks[count]] as [Look, Look];
    // (sparsely first: all but the weight can only be worse the more is looked at, so that a bad way is soon given up)
    for (const every of SPARSELY) {
      for (let i = 0; i < count; i += every) see(i);
      const wrong = amount(found(Object.values(looks), first, last), every === 1);
      if (every === 1 || wrong >= enough) return wrong;
    }
    throw new Error('A way was never looked at in full (SPARSELY in troubles.ts must end with 1).');
  };
}
