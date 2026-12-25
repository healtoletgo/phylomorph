// @ts-check
// What each plant is coloured, as the scene says it (things.json, looks): a list the graphics card reads by the number each
// plant has in it. What it holds, and in what order, is said here alone.

/** two colours in linear light, which a plant is somewhere between @typedef {number[][]} Ends */
/** `more`: what its strands and shoots are of beside its foliage; the rest is trees.ts, Kin
 * @typedef {{color: Ends, transmission: Ends}} Matter
 * @typedef {{leafFall: number, foliage: Matter, autumn?: Matter, more: Matter[], name: string, program: string,
 *   given: Record<string, number>, aboveWater: number[], crownTaper: number, needleLitter: number}} Look */

const MATTERS = 4; // its foliage, what that turns to, and two more (form/eval.ts, MORE)
const ROW = 4 * (4 * MATTERS + 1); // numbers a look
const MOST = Math.floor(65536 / (4 * ROW)); // (what every graphics card lets one block of values hold)
const NONE = [0, 0, 0];

/** how many looks a scene may be given by what lines add to it, beside its file's */
export const MORE_LOOKS = 16;

/** @param {Look[]} looks @param {number} room how many it is to hold */
export function looksIn(looks, room) {
  if (room > MOST)
    throw new Error(
      `The scene's plants look ${looks.length} different ways, and ${MOST - MORE_LOOKS} is the most that can be drawn. ` +
        'Let more of them share their matters, their leafFall and their plain numbers.',
    );
  const values = new Float32Array(ROW * room);
  values.set(
    looks.flatMap((look) => [
      ...Array.from({ length: MATTERS }, (_, i) => [look.foliage, look.autumn, ...look.more][i]).flatMap((matter) => {
        const { color, transmission } = matter ?? { color: [NONE, NONE], transmission: [NONE, NONE] };
        return [...color, ...transmission].flatMap((c) => [...c, 0]);
      }),
      ...[Number(Boolean(look.autumn)), look.leafFall, 0, 0],
    ]),
  );
  return values;
}

/** the list in a program: its binding, and how many looks it has @param {number} binding @param {number} count */
export const LOOKS_WGSL = (binding, count) => /* wgsl */ `
struct Paint { from_: vec3f, to: vec3f, letsFrom: vec3f, letsTo: vec3f }   // its colour and what it lets by, each from one to another
struct Look { paints: array<Paint, ${MATTERS}>, turns: f32, falls: f32 }
@group(1) @binding(${binding}) var<uniform> looks: array<Look, ${count}>;
fn colourOf(paint: Paint, at: f32) -> vec3f { return mix(paint.from_, paint.to, at); }
fn letsOf(paint: Paint, at: f32) -> vec3f { return mix(paint.letsFrom, paint.letsTo, at); }`;
