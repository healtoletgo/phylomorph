// The library as the body uses it: each entry a pose of our body, any of them found by words, and a way to it from wherever the
// body is. The page and the scene both read it.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import type { V } from '../../src/arising/turns.ts';
import { beside, type Route, type Rules, router } from './route.ts';
import { between, type Shape, shaper } from './shape.ts';

/** one pose of the library */
export interface Entry {
  name: string;
  /** what is down */
  on: string;
  /** how many people were seen to hold it; none: it was made by hand, from photographs */
  people: number;
  holds: number;
  /** seconds, the middle one of how long it was held */
  long: number;
  /** what the recordings it comes from say of themselves, the commonest first */
  seen: string[];
  sources: string[];
  /** how high the root is, metres, and each turned bone's own turn, ten-thousandths */
  root: [number, number, number];
  turns: Record<string, [number, number, number, number]>;
}
export interface Poses {
  format: 'poses 1';
  from: { url: string; licence: string; credit: string }[];
  poses: Entry[];
}
/** an entry's pose on our body, or its other side: left for right */
export function poseOf(body: Body, entry: Entry, mirrored = false): Pose {
  const q = new Float32Array(body.h.bones.length * 4);
  for (let i = 3; i < q.length; i += 4) q[i] = 1;
  for (const [bone, turn] of Object.entries(entry.turns)) {
    const other = bone.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L'));
    const i = body.h.bones.indexOf(mirrored ? other : bone);
    if (i < 0) throw new Error(`The pose "${entry.name}" turns the bone "${bone}", which the body has not.`);
    const size = Math.hypot(...turn);
    // (in a mirror a turn about the axis that points across stays, and one about the others goes the other way)
    q.set(
      [turn[0] / size, ((mirrored ? -1 : 1) * turn[1]) / size, ((mirrored ? -1 : 1) * turn[2]) / size, turn[3] / size],
      4 * i,
    );
  }
  const [x, y, z] = entry.root;
  return { p: [mirrored ? -x : x, y, z], q };
}
/** how far, degrees, one goes in one move: past it people go by way of something, as from standing to lying */
const REACH = 60;
/** what each more pose on the way costs, beside one move as far as that */
const STOP = 0.25;
/** the most moves one after another */
const LINKS = 6;

/** Ways from where the body is to any pose, by way of others where it is far. */
export function traveller(body: Body, rules: Rules, entries: readonly Entry[]) {
  const shape = shaper(body);
  const route = router(body, rules);
  const all = entries.flatMap((entry) => [poseOf(body, entry), poseOf(body, entry, true)]);
  const shapes: Shape[] = all.map((pose) => shape(fk(body, pose)));
  const low = all.map((pose) => fk(body, pose).wp[body.h.parents.indexOf(-1)] as V).map((at) => at[1]);
  // (how hard it is to go straight there: further is worse than in proportion, and up or down is far as well)
  const cost = (a: Shape, b: Shape, up: number): number => (Math.hypot(between(a, b), 60 * up) / REACH) ** 2.2;

  /** which of the library's poses to go by, the last of them where it goes */
  function by(from: Pose, to: number): number[] {
    const sk = fk(body, from);
    const [start, height] = [shape(sk), (sk.wp[body.h.parents.indexOf(-1)] as V)[1]];
    const least = shapes.map((one, i) => cost(start, one, height - (low[i] as number)) + (i === to ? 0 : STOP));
    const before = shapes.map(() => -1);
    const done = new Set<number>();
    while (!done.has(to)) {
      let next = -1;
      for (let i = 0; i < least.length; i++)
        if (!done.has(i) && (next < 0 || (least[i] as number) < (least[next] as number))) next = i;
      done.add(next);
      for (let i = 0; i < least.length; i++) {
        if (done.has(i)) continue;
        const through =
          (least[next] as number) +
          cost(shapes[next] as Shape, shapes[i] as Shape, (low[next] as number) - (low[i] as number)) +
          (i === to ? 0 : STOP);
        if (through < (least[i] as number)) [least[i], before[i]] = [through, next];
      }
    }
    const way = [to];
    while ((before[way[0] as number] as number) >= 0 && way.length < LINKS)
      way.unshift(before[way[0] as number] as number);
    return way;
  }
  return {
    /** the way to an entry, or to its other side */
    to(from: Pose, entry: number, mirrored = false): { seconds: number; by: string[]; at: (seconds: number) => Pose } {
      const way = by(from, 2 * entry + (mirrored ? 1 : 0));
      const legs: Route[] = [];
      let here = from;
      way.forEach((i, k) => {
        const there = beside(body, here, all[i] as Pose);
        legs.push(route(here, there, { from: k > 0, to: k < way.length - 1 }));
        here = there;
      });
      const seconds = legs.reduce((sum, leg) => sum + leg.seconds, 0);
      return {
        seconds,
        by: way.map((i) => `${(entries[i >> 1] as Entry).name}${i % 2 ? ', other side' : ''}`),
        at(time) {
          let left = time;
          for (const leg of legs) {
            if (left <= leg.seconds || leg === legs.at(-1)) return leg.at(left / leg.seconds);
            left -= leg.seconds;
          }
          return here;
        },
      };
    },
  };
}
