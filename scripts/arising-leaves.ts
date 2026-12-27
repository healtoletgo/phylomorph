// The scene's leaves tried before the page gets them: every score against its clock, so that one which could never
// be played stops the build (src/arising/score.js), and every pose against the time it is given.
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { createFollowing } from '../src/arising/follows.js';
// @ts-expect-error (the same)
import { lengthOf } from '../src/arising/lengths.js';
import type { Stretch } from '../src/arising/playback.ts';
// @ts-expect-error (the same)
import { clockOf } from '../src/arising/score.js';
// @ts-expect-error (the same)
import { settled } from '../src/arising/score-laid.js';
import type { Leaf } from '../src/language/eval.ts';
import { begunIn, leavesOn, posesIn } from '../src/language/rounds.ts';

/** Whether a person has the time to come to each pose a score gives them before it gives the next: a rehearsal of two
 * rounds tells. One who has not would fall further behind with every round. */
export function rehearse(
  leaves: readonly Leaf[],
  person: number,
  round: readonly string[],
  stretches: readonly Stretch[],
) {
  // (with what is drawn by chance at its shortest, and at its longest, when what fills is at its shortest)
  for (const [leaf, chance] of begunIn(leaves).flatMap((one) => [0, 1].map((u) => [one, u] as const))) {
    const all = posesIn(settled(leaf, lengthOf, chance), person, (one) =>
      lengthOf(one) === 'beside' ? 0 : lengthOf(one),
    );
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
/** A leaf as it is, once all that is in it is known to play. */
export function forPage(leaf: Leaf): Leaf {
  if ('plant' in leaf) leavesOn(leaf.plant).forEach(forPage);
  else for (const note of clockOf(leaf, lengthOf).notes) process.stderr.write(`In "${leaf.name}": ${note}\n`);
  return leaf;
}
