// @ts-check
// What each plant is coloured, as the scene says it (things.json, looks): a list the graphics card reads by the number each
// plant has in it. What it holds, and in what order, is said here alone.

/** two colours in linear light, which a plant is somewhere between @typedef {number[][]} Ends */
/** `leaves`: which leaves and bark it has (trees.ts, leavesOf)
 * @typedef {{color: Ends, transmission: Ends}} Matter
 * @typedef {{leaves: number, leafFall: number, foliage: Matter, bark?: Matter, autumn?: Matter, plume?: Matter,
 *   program?: string}} Look `program`: what draws its shape, where a form says it (form/later.ts) */

const MATTERS = /** @type {const} */ (['foliage', 'bark', 'autumn', 'plume']);
const ROW = 4 * (4 * MATTERS.length + 1); // numbers a look
const MOST = Math.floor(65536 / (4 * ROW)); // (what every graphics card lets one block of values hold)
const NONE = [0, 0, 0];

/** how many looks a scene may be given by what lines add to it, beside its file's */
export const MORE_LOOKS = 16;

/** @param {Look[]} looks @param {number} room how many it is to hold */
export function looksIn(looks, room) {
  if (room > MOST)
    throw new Error(
      `The scene's plants look ${looks.length} different ways, and ${MOST - MORE_LOOKS} is the most that can be drawn. ` +
        'Let more of them share their foliage, bark, autumn, plume and leafFall.',
    );
  const values = new Float32Array(ROW * room);
  values.set(
    looks.flatMap((look) => [
      ...MATTERS.flatMap((name) => {
        const { color, transmission } = look[name] ?? { color: [NONE, NONE], transmission: [NONE, NONE] };
        return [...color, ...transmission].flatMap((c) => [...c, 0]);
      }),
      ...[look.leaves, Number(Boolean(look.autumn)), look.leafFall, 0],
    ]),
  );
  return values;
}

/** the list in a program: its binding, and how many looks it has @param {number} binding @param {number} count */
export const LOOKS_WGSL = (binding, count) => /* wgsl */ `
struct Paint { from_: vec3f, to: vec3f, letsFrom: vec3f, letsTo: vec3f }   // its colour and what it lets by, each from one to another
struct Look { ${MATTERS.map((name) => `${name}: Paint`).join(', ')}, leaves: f32, turns: f32, falls: f32 }
@group(1) @binding(${binding}) var<uniform> looks: array<Look, ${count}>;
fn colourOf(paint: Paint, at: f32) -> vec3f { return mix(paint.from_, paint.to, at); }
fn letsOf(paint: Paint, at: f32) -> vec3f { return mix(paint.letsFrom, paint.letsTo, at); }`;
