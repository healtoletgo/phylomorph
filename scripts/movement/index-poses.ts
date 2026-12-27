// Find the poses that recordings share. A hold is a moment at which a whole body is nearly still, or turns back or on, as a slow
// form does without stopping. Holds of one shape, on the same ground, are one pose (meta/design/movement-library.md).
import { type Points, SIDES } from './points.ts';
import { between, type Shape } from './shape.ts';

/** degrees a second, over all parts: slower than this at its slowest is a hold */
const STILL = 28;
/** seconds about a moment in which it must be the slowest */
const ABOUT = 0.4;
/** how near, degrees, a hold must be to a pose's own example to be of that pose */
export const SAME = 17;

export interface Hold {
  take: string;
  source: string;
  person: string;
  says: string;
  /** seconds into the take, and how long it stays as near as this */
  at: number;
  long: number;
  frame: number;
  shape: Shape;
  /** what is down, in one word for comparing: `foot.L, hand.R` */
  on: string;
}
/** what a pose stands on, by where our body's points are: a foot or hand this near the floor is down, metres */
const DOWN = { foot: 0.055, hand: 0.09 };
export function onWhat(points: Points, together: boolean): string {
  const on = SIDES.flatMap((side) => [
    ...((points[`toe.${side}`]?.[1] ?? 1) < DOWN.foot ? [`foot.${side}`] : []),
    ...((points[`knuckle.index.${side}`]?.[1] ?? 1) < DOWN.hand ? [`hand.${side}`] : []),
  ]);
  return [...on, ...(together ? ['hands together'] : [])].sort().join(', ');
}

/** the holds in one take */
export function holdsIn(
  about: Pick<Hold, 'take' | 'source' | 'person' | 'says'>,
  times: readonly number[],
  seen: readonly boolean[],
  shapes: readonly Shape[],
  on: readonly string[],
): Hold[] {
  const speed = shapes.map((_, i) => {
    const [a, b] = [Math.max(0, i - 3), Math.min(shapes.length - 1, i + 3)];
    for (let j = a; j <= b; j++) if (!seen[j]) return Infinity;
    return (
      between(shapes[a] as Shape, shapes[b] as Shape) / Math.max(1e-6, (times[b] as number) - (times[a] as number))
    );
  });
  const out: Hold[] = [];
  speed.forEach((v, i) => {
    if (v >= STILL) return;
    const t = times[i] as number;
    for (const way of [-1, 1])
      for (let j = i + way; j >= 0 && j < speed.length && Math.abs((times[j] as number) - t) <= ABOUT; j += way) {
        const other = speed[j] as number;
        if (other < v || (other === v && way < 0)) return;
      }
    // (one long hold is one, not one for every tremble in it)
    const last = out.at(-1);
    const shape = shapes[i] as Shape;
    if (last && last.on === on[i] && between(last.shape, shape) < SAME / 3) {
      last.long = t - last.at;
      return;
    }
    out.push({ ...about, at: t, long: 0, frame: i, shape, on: on[i] as string });
  });
  return out;
}
export interface Group {
  example: Hold;
  holds: Hold[];
  people: number;
  sources: number;
}
/** Group holds into poses: each is of the nearest example within reach that stands on the same things. The examples are chosen
 * anew, as the hold nearest to its group's others, till they stay. */
export function grouped(holds: readonly Hold[]): Group[] {
  const by = new Map<string, Hold[]>();
  for (const hold of holds) by.set(hold.on, [...(by.get(hold.on) ?? []), hold]);
  return [...by.values()]
    .flatMap((all) => groupedOn(all))
    .sort((a, b) => b.people - a.people || b.holds.length - a.holds.length);
}
function groupedOn(all: readonly Hold[]): Group[] {
  let examples: Hold[] = [];
  for (const hold of all) if (!examples.some((one) => between(one.shape, hold.shape) < SAME)) examples.push(hold);
  let groups = new Map<Hold, Hold[]>();
  for (let pass = 0; pass < 6; pass++) {
    groups = new Map(examples.map((one) => [one, []]));
    const left: Hold[] = [];
    for (const hold of all) {
      let [best, near]: [Hold | null, number] = [null, SAME];
      for (const one of examples) {
        const far = between(one.shape, hold.shape);
        if (far < near) [best, near] = [one, far];
      }
      if (best) groups.get(best)?.push(hold);
      else left.push(hold);
    }
    const next = [...groups.values()].filter((list) => list.length).map(central);
    for (const hold of left) if (!next.some((one) => between(one.shape, hold.shape) < SAME)) next.push(hold);
    const same = next.length === examples.length && next.every((one) => examples.includes(one));
    examples = next;
    if (same) break;
  }
  return [...groups]
    .filter(([, list]) => list.length)
    .map(([example, list]) => ({
      ...{ example, holds: list },
      people: new Set(list.map((one) => one.person)).size,
      sources: new Set(list.map((one) => one.source)).size,
    }));
}
/** the hold nearest to all the others, each person counting once however often they held it */
function central(list: Hold[]): Hold {
  const counts = new Map<string, number>();
  for (const one of list) counts.set(one.person, (counts.get(one.person) ?? 0) + 1);
  // (of very many, some stand for all: every so many, the same ones each time)
  const every = Math.ceil(list.length / 150);
  const some = list.filter((_, i) => i % every === 0);
  let [best, least] = [list[0] as Hold, Infinity];
  for (const one of some) {
    const sum = some.reduce(
      (total, other) => total + between(one.shape, other.shape) ** 2 / (counts.get(other.person) as number),
      0,
    );
    if (sum < least) [best, least] = [one, sum];
  }
  return best;
}
