// What the rocks' and the words' layers are given of a scene's own: the build writes it into things.json, and the page works
// it out in the same way for what a line adds to the scene (added.js). And what a scene says that nothing here draws, so that
// it is refused and never dropped without a word.
import { lightOf, linear } from '../language/colour.ts';
import {
  type Ends,
  type Flower,
  type Grown,
  type Look,
  type Matter,
  type Obj,
  straysIn,
  type World,
} from '../language/eval.ts';
import { boxOf } from '../language/field.ts';
import { Mistake } from './mistake.ts';

/** What the drawing of each of the library's forms uses of a matter besides its colour. A form that isn't here is given its
 * colour alone. What is not used can't be changed from what the form has: it would be said, and nothing would happen. */
const USES: Record<string, { roughness?: true; transmission?: true; layers?: number }> = {
  ground: { layers: 2 },
  river: { roughness: true, transmission: true },
  ocean: { roughness: true, transmission: true },
  rock: { roughness: true },
  words: { roughness: true },
  grass: { transmission: true },
  flower: { transmission: true },
  plant: { transmission: true },
};
/** What a scene says that nothing draws, each with where it is written and what to do. Asked when all that is drawn of its
 * world has been read. */
export function undrawn(scene: Obj): { path: string; line: number; col: number; problem: string; help: string }[] {
  const { unread, matters } = straysIn(scene);
  const told = unread.map(({ path, span, part }) => {
    const at = { path, line: span.line, col: span.col };
    const touch = /^(?:(.*)\.)?touched$/.exec(path);
    if (touch)
      return {
        ...{ ...at, problem: `${touch[1] ?? 'The world'} has no place to be touched.` },
        help: 'Write touched on a form with a place, such as a rock, the river or a hill, or take it out.',
      };
    const help = part ? 'Write it as a part of the world, with its own place, or take it out.' : 'Take it out.';
    return { ...at, problem: `Nothing draws ${path}.`, help };
  });
  const through = (m: Matter): string => {
    const ends = lightOf(m.transmission);
    return new Set(ends.flat()).size > 1 ? JSON.stringify(ends) : `${ends[0][0]}`;
  };
  for (const { path, span, madeFrom, matter, usual } of matters) {
    const uses = USES[madeFrom.find((name) => USES[name]) ?? ''] ?? {};
    const wrong = (problem: string, help: string): void => {
      told.push({ path, line: span.line, col: span.col, problem, help });
    };
    const compare = (m: Matter, had: Matter, of: string): void => {
      if (!uses.roughness && m.roughness !== had.roughness)
        wrong(`Nothing draws the roughness of ${of} yet.`, `Write ${had.roughness} for it, as the form has.`);
      if (!uses.transmission && through(m) !== through(had))
        wrong(`Nothing draws the light ${of} lets through yet.`, `Write ${through(had)} for it, as the form has.`);
    };
    compare(matter, usual, path);
    const most = uses.layers ?? 0;
    if (matter.layers.length > most)
      wrong(
        most
          ? `${path} has ${matter.layers.length} matters lying on it, and ${most} can be drawn there yet.`
          : `${path} has another matter lying on it, and nothing draws that yet.`,
        most ? `Leave ${most}.` : 'Write one matter { ... }.',
      );
    else
      for (const [i, one] of matter.layers.entries())
        compare(one.matter, usual.layers[i]?.matter ?? one.matter, `what lies on ${path}`);
  }
  return told;
}

const five = (ends: Ends) => ends.map((c) => c.map((x) => Number(x.toPrecision(5))));
/** a kind of flower, its colours linear */
export const flowerDrawn = ({ petals, middle, ...shape }: Flower) => ({
  ...shape,
  petals: { color: five(petals.color), transmission: petals.transmission },
  middle: { color: five(middle.color), transmission: middle.transmission },
});
/** a population of flowers or of a grass, and the middle of the ground it is on */
export function bedDrawn({ flower, grass, ...bed }: World['beds'][number]) {
  const [x0, z0, x1, z1] = boxOf(bed.where) as [number, number, number, number];
  const middle = { x: cm(bed.from.x + (x0 + x1) / 2), z: cm(bed.from.z + (z0 + z1) / 2) };
  const color = grass && linear(grass.color).map((x) => Number(x.toPrecision(5)));
  return {
    ...bed,
    ...middle,
    ...(flower && { flower: flowerDrawn(flower) }),
    ...(grass && { grass: { ...grass, color } }),
  };
}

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
        'and nothing draws that yet. Write 0 for its transmission: matter { color = color(...); roughness = 0.7 }.',
    );
  if (matter.layers.length > 0)
    throw new Mistake(
      `A ${rock.radii ? 'round thing' : 'rock'} ${rock.height} m high has another matter lying on its own, and nothing ` +
        'draws that yet. Write one matter { ... } for it.',
    );
  return { ...rounded(rock), colour: matter.color, roughness: matter.roughness };
}

/** A form that answers a touch. What stands of it is told by what is drawn of it, so only the water and land are written. */
export const formDrawn = ({ regions, ...form }: World['forms'][number]) => ({
  ...form,
  regions: regions
    .filter(({ on }) => typeof on !== 'number')
    .map(({ x, z, r, on }) => ({ x: cm(x), z: cm(z), r: cm(r), on })),
});

/** A plant, with how it looks: many share one, and the build and the page number them (plant-looks.ts). */
export function plantDrawn({ look, given, kind: _, trunkWidth, leaves, ...plant }: Grown) {
  const matter = ({ color, transmission }: Look['foliage']) => ({
    ...{ color: five(color), transmission: five(transmission) },
  });
  const { foliage, autumn, matters, ...rest }: Look = look;
  return {
    ...{ ...rounded(plant), ...(leaves && { leaves }) },
    ...{ trunkWidth: Number(trunkWidth.toFixed(4)), ...(Object.keys(given).length > 0 && { given: rounded(given) }) },
    look: {
      ...rest,
      foliage: matter(foliage),
      ...(autumn && { autumn: matter(autumn) }),
      matters: matters.map((one) => ({ ...one, paints: one.paints.map(matter) })),
    },
  };
}
