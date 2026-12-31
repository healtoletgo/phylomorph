// What is wrong with a whole way as it would be shown, so that of several ways the soundest can be gone (library.ts).
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { less, long, type Q, type V } from '../../src/arising/turns.ts';
import { type Bar, barsOf, gap, HEAD, TRUNK } from './clear.ts';
import { SIDES } from './points.ts';
import { type Measures, peoples, sortOf } from './review/measures.ts';
import { rolledBy } from './rolls.ts';
import { rollsOf } from './route.ts';
import { unborne, weigher } from './weight.ts';

/** looks a second, and at least so many */
const [LOOKS, LEAST] = [12, 10];
/** What is looked for here, of all that is measured (review/measures.ts), each against what all but 3 in 100 recorded moves of its sort stay
 * under. */
type Wrong = Pick<Measures, 'through' | 'falls' | 'leans' | 'strays' | 'round' | 'bobs' | 'fast' | 'spin'>;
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

/** Nobody goes over the head onto the shoulders, or off them over it: a way that is a whole turn out of how far it is to roll back has so much
 * wrong, more than a way that a model generated is let have (`LIKED` in library.ts). */
const TUMBLES = 5;

/** at every so many looks, sparser first; the last is all of them */
const SPARSELY = [4, 2, 1];
interface Look {
  /** where the joints are whose speed is seen, and how the bones are turned */
  joints: V[];
  turns: Q[];
  /** and the hips in the world */
  hips: Q;
  seconds: number;
  deep: number[];
  bent: number[];
  high: number;
  lean: number;
  out: number;
}
/** degrees from one turn to another */
const turnedBy = (a: Q, b: Q): number =>
  2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * (180 / Math.PI);
/** the most that something goes in a second, from one look to the next */
const quickest = (looks: readonly Look[], far: (one: Look, was: Look) => number): number =>
  looks.slice(1).reduce((sum, one, i) => {
    const was = looks[i] as Look;
    return Math.max(sum, far(one, was) / (one.seconds - was.seconds));
  }, 0);
/** how far the hips, the head and the hands go, all told, against how far off they end; where they hardly do it says little (`round`) */
const [ENDS, OFF] = [4, 0.3];
/** what is wrong in some looks at a way, in their order */
function found(looks: readonly Look[], first: Look, last: Look, travels: number): Wrong {
  const most = (of: (one: Look) => number): number => looks.reduce((sum, one) => Math.max(sum, of(one)), 0);
  const gone = (one: Look, was: Look): number =>
    one.joints.slice(0, ENDS).reduce((sum, p, k) => sum + long(less(p, was.joints[k] as V)), 0);
  return {
    round:
      looks.slice(1).reduce((sum, one, i) => sum + gone(one, looks[i] as Look), 0) / Math.max(OFF, gone(last, first)),
    through: most((one) =>
      Math.max(...one.deep.map((d, k) => d - Math.max(first.deep[k] as number, last.deep[k] as number))),
    ),
    falls: unborne(looks.map((one) => one.out)),
    leans: most((one) => one.lean) - Math.max(first.lean, last.lean),
    bobs: looks.slice(1).reduce((sum, one, i) => sum + Math.abs(one.high - (looks[i] as Look).high), 0) - travels,
    fast: quickest(looks, (one, was) => Math.max(...one.joints.map((p, k) => long(less(p, was.joints[k] as V))))),
    spin: quickest(looks, (one, was) => Math.max(...one.turns.map((q, k) => turnedBy(q, was.turns[k] as Q)))),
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
function amount(wrong: Wrong, rises: number, all: boolean): number {
  const people = peoples(sortOf({ rises }));
  return (Object.keys(wrong) as (keyof Wrong)[]).reduce((so, key) => {
    const share = wrong[key] / people[key][2];
    if (share < NEARLY || (key === 'falls' && !all)) return so;
    return so + ANY + Math.max(0, Math.min(MOST, share - 1));
  }, 0);
}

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
  const joints = [
    // (the first of them are the ENDS)
    ...['root', 'head', ...SIDES.map((s) => `wrist.${s}`)],
    ...SIDES.flatMap((s) => [`lowerarm01.${s}`, `lowerleg01.${s}`, `foot.${s}`]),
  ].map(bone);
  const turning = body.h.bones.flatMap((name, i) =>
    /^(root|spine|neck|head|clavicle|upper|lower|wrist|foot)/.test(name) ? [i] : [],
  );
  const look = (pose: Pose, seconds: number): Look => {
    const { wp, ...rest } = fk(body, pose);
    const at = (i: number): V => wp[i] as V;
    return {
      seconds,
      joints: joints.map(at),
      turns: turning.map((i) => [...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q),
      hips: [...pose.q.subarray(4 * root, 4 * root + 4)] as unknown as Q,
      deep: pairs.map(([a, b, c, d, thick]) => Math.max(0, thick - gap(at(a), at(b), at(c), at(d)))),
      bent: bends.map(([a, b, c]) => angle(less(at(a), at(b)), less(at(c), at(b)))),
      high: at(root)[1],
      lean: angle(less(at(neck), at(root)), [0, 1, 0]),
      out: weight({ wp, ...rest }) ?? 0.3,
    };
  };
  const rolls = rollsOf(body);
  const tumbles = (looks: readonly Look[], ends: readonly [Pose, Pose]): number => {
    const back = rolls.between(fk(body, ends[0]), fk(body, ends[1]));
    if (back === null) return 0;
    const gone = looks.slice(1).reduce((sum, one, i) => sum + rolledBy((looks[i] as Look).hips, one.hips), 0);
    return Math.abs(gone - back) > 180 ? TUMBLES : 0;
  };
  return (at, seconds, enough = Infinity) => {
    const count = Math.max(LEAST, Math.round(seconds * LOOKS));
    const looks: Look[] = [];
    const see = (i: number): void => {
      const time = (seconds * i) / count;
      looks[i] ??= look(at(time), time);
    };
    see(0);
    see(count);
    const [first, last] = [looks[0], looks[count]] as [Look, Look];
    const travels = rolls.travels(fk(body, at(0)), fk(body, at(seconds)));
    // (sparsely first: all but the weight can only be worse the more is looked at, so that a bad way is soon given up)
    for (const every of SPARSELY) {
      for (let i = 0; i < count; i += every) see(i);
      const wrong = amount(found(Object.values(looks), first, last, travels), last.high - first.high, every === 1);
      if (every === 1) return wrong + tumbles(looks, [at(0), at(seconds)]);
      if (wrong >= enough) return wrong;
    }
    throw new Error('A way was never looked at in full (SPARSELY in troubles.ts must end with 1).');
  };
}
