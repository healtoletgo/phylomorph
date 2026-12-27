// The poses a scene's scores give a person, in turn: what their moves are solved for when the scene is built, and
// the only poses a line can give them (meta/design/changes.md).
import type { Leaf, Opening, Part } from './eval.ts';

/** a pose a score gives, and the seconds until the next it gives */
export interface Given {
  pose: string;
  lasts: number;
}
/** the most of one score that is looked at: more would take the build minutes to solve */
const MOST = 100;

/** one time through what goes on forever, or as many times as fit */
const timesOf = (repeat: number | 'forever' | 'fill'): number => (typeof repeat === 'number' ? repeat : 1);
/** how long a leaf is */
function longOf(leaf: Leaf | Part, lengthOf: (leaf: Leaf | Part) => number): number {
  if (!('score' in leaf)) return lengthOf(leaf);
  const { contents, repeat, together } = leaf.score;
  const all = contents.map((part) => longOf(part, lengthOf));
  const once = together ? Math.max(...all) : all.reduce((sum, one) => sum + one, 0);
  return once * timesOf(repeat);
}
/** The poses one leaf gives a person. `lengthOf`: the seconds a leaf that is no score lasts; with it, the leaf is one
 * whose every length is known (arising/score.js, settled). */
export function posesIn(leaf: Leaf | Part, person: number, lengthOf: (leaf: Leaf | Part) => number = () => 0): Given[] {
  const all: Given[] = [];
  const wait = (seconds: number): void => {
    const last = all.at(-1);
    if (last) last.lasts += seconds;
  };
  const play = (one: Leaf | Part): void => {
    if ('change' in one) {
      const pose = one.change.poses?.[person];
      if (pose) all.push({ pose, lasts: 0 });
      wait(lengthOf(one));
    } else if ('score' in one && one.score.together) {
      // (all at once: the part that gives poses, then what is left of the longest)
      const parts = one.score.contents;
      const giver = parts.find((part) => posesIn(part, person).length > 0);
      const longest = Math.max(...parts.map((part) => longOf(part, lengthOf)));
      if (giver) play(giver);
      wait(longest - (giver ? longOf(giver, lengthOf) : 0));
    } else if ('score' in one) {
      const poses = one.score.contents.some((part) => posesIn(part, person).length > 0);
      if (!poses) wait(longOf(one, lengthOf));
      else for (let i = 0; i < timesOf(one.score.repeat) && all.length <= MOST; i++) one.score.contents.forEach(play);
    } else wait(lengthOf(one));
  };
  play(leaf);
  return all;
}

/** What the leaves of a plant that opens do. */
export const leavesOn = ({ shoots }: Opening): Leaf[] => shoots.flatMap(({ touched }) => (touched ? [touched] : []));
/** What the broad leaves of the plants that stand do. */
export const wornBy = (plants: readonly { leaves?: { touched?: Leaf }[] }[]): Leaf[] =>
  plants.flatMap(({ leaves = [] }) => leaves.flatMap(({ touched }) => (touched ? [touched] : [])));
/** Every leaf that can be begun, those on plants that open too. */
export const begunIn = (leaves: readonly Leaf[]): Leaf[] =>
  leaves.flatMap((one) => ('plant' in one ? begunIn(leavesOn(one.plant)) : [one]));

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
