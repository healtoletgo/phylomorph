// A leaf of the scene as the page gets it: how far one sees in kilometres, as bellstone-estuary.json says it; and every
// score in it tried against its clock, so that one which could never be played stops the build (src/arising/score.js).
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { lengthOf } from '../src/arising/lengths.js';
// @ts-expect-error (the same)
import { clockOf } from '../src/arising/score.js';
import type { Leaf, Part } from '../src/landfall/form/eval.ts';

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
