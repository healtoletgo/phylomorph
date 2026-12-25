// What the rocks' and the words' layers are given of a scene's own: the build writes it into things.json, and the page works
// it out in the same way for what a line adds to the scene (added.js).
import type { Ends, Grown, Look, World } from '../landfall/form/eval.ts';
import { leavesOf } from '../landfall/trees.ts';
import { Mistake } from './mistake.ts';

/** to the centimetre */
export const cm = (n: number): number => Math.round(n * 100) / 100;
export const rounded = (thing: object): Record<string, unknown> =>
  Object.fromEntries(Object.entries(thing).map(([key, value]) => [key, typeof value === 'number' ? cm(value) : value]));

export const wordsDrawn = ({ matter, ...one }: World['words'][number]) => ({
  ...{ ...rounded(one), colour: matter.color, roughness: matter.roughness },
});
export function rockDrawn({ matter, ...rock }: World['rocks'][number]) {
  // (its look is a rock's, which lets no light through: said here, and not left out without a word)
  if (matter.transmission > 0)
    throw new Mistake(
      `A ${rock.radii ? 'round thing' : 'rock'} ${rock.height} m high is made of matter that lets light through, ` +
        'and nothing draws that yet. Write 0 for its transmission: matter(color(...), 0.7, 0).',
    );
  return { ...rounded(rock), colour: matter.color, roughness: matter.roughness };
}

/** A plant, with how it looks: many share one, and the build and the page number them (plant-looks.js). */
export function plantDrawn({ look, ...whole }: Grown) {
  // (its program is said once for all that share it, with their look)
  const { program, ...plant } = 'program' in whole ? whole : { ...whole, program: undefined };
  const five = (ends: Ends) => ends.map((c) => c.map((x) => Number(x.toPrecision(5))));
  const { leafFall, ...matters } = look;
  const each = Object.entries(matters satisfies Omit<Look, 'leafFall'>).map(([name, { color, transmission }]) => [
    name,
    { color: five(color), transmission: five(transmission) },
  ]);
  return { ...rounded(plant), look: { leaves: leavesOf(whole), leafFall, program, ...Object.fromEntries(each) } };
}
