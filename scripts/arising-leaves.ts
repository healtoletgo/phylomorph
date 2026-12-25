// A leaf of the scene as the page gets it: how far one sees in kilometres, as bellstone-estuary.json says it; and every
// score in it tried against its clock, so that one which could never be played stops the build (src/arising/score.js).
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { createFollowing } from '../src/arising/follows.js';
// @ts-expect-error (the same)
import { lengthOf } from '../src/arising/lengths.js';
import type { Stretch } from '../src/arising/playback.ts';
// @ts-expect-error (the same)
import { clockOf } from '../src/arising/score.js';
import type { Leaf, Part } from '../src/landfall/form/eval.ts';
import { begunIn, posesIn } from '../src/landfall/form/rounds.ts';

/** Whether a person has the time to come to each pose a score gives them before it gives the next: a rehearsal of two
 * rounds tells. One who has not would fall further behind with every round. */
export function rehearse(
  leaves: readonly Leaf[],
  person: number,
  round: readonly string[],
  stretches: readonly Stretch[],
) {
  for (const leaf of begunIn(leaves)) {
    const all = posesIn(leaf, person, (one) => (lengthOf(one) === 'beside' ? 0 : lengthOf(one)));
    const body = createFollowing(round, stretches);
    for (const [i, { pose, lasts }] of [...all, ...all].entries()) {
      body.take(pose);
      const needs = body.behind();
      body.go(lasts);
      if (body.behind() > 1e-6 && i < 2 * all.length - 1)
        throw new Error(
          `In "${leaf.name}" they are given ${lasts.toFixed(1)} s for the pose "${pose}", and need ` +
            `${needs.toFixed(1)} s to come to it. Give it a silence of ${Math.ceil(10 * needs) / 10}s or more.`,
        );
    }
  }
}
function inKilometres<T extends Part>(leaf: T): T {
  if ('score' in leaf)
    return { ...leaf, score: { ...leaf.score, contents: leaf.score.contents.map((part) => inKilometres(part)) } };
  if (!('weather' in leaf)) return leaf;
  return { ...leaf, weather: { ...leaf.weather, visibility: leaf.weather.visibility / 1000 } };
}
export function forPage(leaf: Leaf): Leaf {
  if ('leaves' in leaf) return { ...leaf, leaves: leaf.leaves.map(forPage) };
  if ('score' in leaf) clockOf(leaf, lengthOf);
  return inKilometres(leaf);
}
