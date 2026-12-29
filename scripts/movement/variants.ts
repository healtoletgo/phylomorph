// Which poses are one pose, a little different: the list shows the one that most people hold, and the others are its variants.
import { type Body, fk } from '../../src/arising/body.ts';
import { type Entry, poseOf } from './library.ts';
import { between, furthest, type Shape, shaper } from './shape.ts';

/** A variant is this near its pose, degrees over the whole body, and no large part of it is turned further than that from the pose's.
 * Looked at in pictures: at 28 and 60, hands at the chest and hands held out were one pose. */
const [NEAR, PART] = [25, 45];
/** and its hips are as high to this, metres: a squat is no variant of standing */
const AS_HIGH = 0.2;

interface Seen {
  shape: Shape;
  high: number;
  /** what is down or touches, but for the feet: a foot that just leaves the floor makes no other pose */
  hands: string;
}
/** where in the list the pose is that another is a variant of, and whether it is nearest to its other side */
export interface VariantAt {
  of: number;
  otherSide: boolean;
}
/** For each entry which it is a variant of, if it is of any. Those that come first lead: the index has those first that most people
 * hold. */
export function findVariants(body: Body, entries: readonly Entry[]): (VariantAt | undefined)[] {
  const shape = shaper(body);
  const seen = entries.map((entry) =>
    [false, true].map((otherSide): Seen => {
      const hands = entry.on.split(', ').filter((what) => what && !what.startsWith('foot.'));
      const swapped = hands.map((what) => what.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L')));
      return {
        shape: shape(fk(body, poseOf(body, entry, otherSide))),
        high: entry.root[1],
        hands: (otherSide ? swapped : hands).sort().join(', '),
      };
    }),
  );
  const nearest = (i: number, poses: readonly number[]): VariantAt | undefined => {
    const mine = seen[i]?.[0] as Seen;
    let [found, least]: [VariantAt | undefined, number] = [undefined, NEAR];
    for (const p of poses)
      seen[p]?.forEach((its, side) => {
        if (its.hands !== mine.hands || Math.abs(its.high - mine.high) > AS_HIGH) return;
        const far = between(mine.shape, its.shape);
        if (far >= least || furthest(mine.shape, its.shape) >= PART) return;
        [found, least] = [{ of: p, otherSide: side === 1 }, far];
      });
    return found;
  };
  const leads: number[] = [];
  entries.forEach((_, i) => {
    if (!nearest(i, leads)) leads.push(i);
  });
  // (of the nearest of all of them, not only of those that came before it)
  const own = new Set(leads);
  return entries.map((_, i) => (own.has(i) ? undefined : nearest(i, leads)));
}
/** each pose with its variants, itself the first and the others in the library's order; asked of any of them */
export function variantsIn(entries: readonly Entry[]): (entry: Entry) => readonly Entry[] {
  const all = new Map<string, Entry[]>();
  for (const one of entries) if (!one.variantOf) all.set(one.name, [one]);
  for (const one of entries) if (one.variantOf) all.get(one.variantOf.pose)?.push(one);
  return (entry) => all.get(entry.variantOf?.pose ?? entry.name) as Entry[];
}
