// The poses a scene's scores give a person, in turn: what their moves are solved for when the scene is built, and
// the only poses a line can give them (meta/design/changes.md).
import type { Leaf, Part } from './eval.ts';

/** a pose a score gives, and the seconds until the next it gives */
export interface Given {
  pose: string;
  lasts: number;
}
/** the most of one score that is looked at: more would take the build minutes to solve */
const MOST = 100;

/** The poses one leaf gives a person, one time through what goes on forever. `lengthOf`: the seconds a leaf that is no
 * score lasts. */
export function posesIn(leaf: Leaf | Part, person: number, lengthOf: (leaf: Leaf | Part) => number = () => 0): Given[] {
  const all: Given[] = [];
  const play = (one: Leaf | Part): void => {
    if ('change' in one) {
      const pose = one.change.poses?.[person];
      if (pose) all.push({ pose, lasts: 0 });
    } else if ('score' in one) {
      const times = one.score.repeat === 'forever' ? 1 : one.score.repeat;
      const before = all.length;
      for (let i = 0; i < times && (i === 0 || all.length > before) && all.length <= MOST; i++)
        one.score.contents.forEach(play);
    } else {
      const last = all.at(-1);
      if (last) last.lasts += lengthOf(one);
    }
  };
  play(leaf);
  return all;
}

/** Every leaf that can be begun, those on shoots too. */
export const begunIn = (leaves: readonly Leaf[]): Leaf[] =>
  leaves.flatMap((one) => ('leaves' in one ? begunIn(one.leaves) : [one]));

/**
 * The round a person goes: the longest that any of these leaves gives them, from the pose they open in. `other` is
 * told of a pose that another gives, and that this one hasn't.
 */
export function roundOf(
  leaves: readonly Leaf[],
  person: number,
  opens: string,
  other: (pose: string, round: readonly string[]) => never,
): string[] {
  const all = begunIn(leaves).map((leaf) => posesIn(leaf, person).map(({ pose }) => pose));
  const longest = all.reduce((a, poses) => (poses.length > a.length ? poses : a), []);
  const first = Math.max(0, longest.indexOf(opens));
  const turned = [opens, ...longest.slice(first), ...longest.slice(0, first)];
  const round = turned.filter((pose, i) => i === 0 || pose !== turned[i - 1]);
  if (round.length > 1 && round.at(-1) === round[0]) round.pop();
  for (const pose of all.flat()) if (!round.includes(pose)) other(pose, round);
  return round;
}
