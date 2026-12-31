// What the plants' pieces are of, as the scene says it (things.json, looks): one list of matters that the graphics card
// reads. A plant in its table has the place of its first, its foliage, and a piece which one after that it is of. What
// the list holds, and in what order, is said here alone.

import type { Look, PlantMatter } from '../language/eval.ts';
import { PAINTED_WGSL, programAt, programsIn } from './painted.ts';

/** numbers a plant in the table: its foot, height, crown, stem, and what its number gives it (plant-pieces.ts, ownOf) */
export const PLANT = 16;

// The rough shape of a tree (plant-rough.ts, and paper.js, which shows it):
/** a crown's heights, and the ways round it, at each of which it reaches so far */
export const [HEIGHTS, WAYS] = [20, 24];
/** the picture of which way a crown faces the Eye: so many across and up */
export const [FACES, FACES_UP] = [16, 24];
/** places along a trunk or a limb */
export const PLACES = 8;

type Matter = PlantMatter & { turns: boolean; falls: number };

const ROW = 4 * (2 * 4 + 1); // numbers a matter
const MOST = Math.floor(65536 / (4 * ROW)); // (what every graphics card lets one block of values hold)

/** how many matters a scene may be given by what lines add to it, beside its file's */
export const MORE_MATTERS = 64;

/** Every matter of these looks, one look's after another's, and where each look's begin: those that are of the same have
 * one place. (A look more changes nothing of those before it.) */
export function placed(looks: readonly Look[]): { all: Matter[]; first: number[] } {
  const all: Matter[] = [];
  const places = new Map<string, number>();
  const first = looks.map(({ matters, autumn, leafFall }) => {
    const own = matters.map((one) => ({ ...one, turns: Boolean(autumn), falls: leafFall }));
    const said = JSON.stringify(own);
    const at = places.get(said) ?? all.length;
    if (!places.has(said)) all.push(...own);
    places.set(said, at);
    return at;
  });
  return { all, first };
}
export const mattersOf = (looks: readonly Look[]): Matter[] => placed(looks).all;
/** Each program they have, once. */
export const programsOf = (looks: readonly Look[]): string[] => programsIn(mattersOf(looks));

/** The list as the graphics card has it, with room for so many matters. `programs`: those there are. */
export function mattersIn(
  looks: readonly Look[],
  room: number,
  programs: readonly string[],
): Float32Array<ArrayBuffer> {
  if (room > MOST)
    throw new Error(
      `The scene's plants are of ${room - MORE_MATTERS} matters, and ${MOST - MORE_MATTERS} is the most that can be ` +
        'drawn. Let more of them share their matters, their leafFall and their plain numbers.',
    );
  const values = new Float32Array(ROW * room);
  values.set(
    mattersOf(looks).flatMap(({ program, paints, turns, falls }) => {
      return [
        ...paints.flatMap(({ color, transmission }) => [...color, ...transmission].flatMap((c) => [...c, 0])),
        ...[Number(turns), falls, programAt(programs, program), 0],
      ];
    }),
  );
  return values;
}

/** The list in a program, and `paintedAt`: what a shoot or a strand is of at a spot, as its plant's form says it.
 * `count`: how many it holds. */
export const MATTERS_WGSL = (
  binding: number,
  count: number,
  programs: readonly string[],
) => /* wgsl */ `${PAINTED_WGSL(programs)}
struct Matter { foliage: Paint, autumn: Paint, turns: f32, falls: f32, program: f32 }   // (a plain one's own colours stand as its foliage)
@group(1) @binding(${binding}) var<uniform> matters: array<Matter, ${count}>;
fn paintedAt(matter: u32, height: f32, spot: Spot, season: Season) -> Painted {
  return paintedBy(u32(matters[matter].program), matters[matter].foliage, matters[matter].autumn, height, spot, season);
}`;
