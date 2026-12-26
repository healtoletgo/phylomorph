// @ts-check
// What each plant is coloured, as the scene says it (things.json, looks): a list the graphics card reads by the number each
// plant has in it. What it holds, and in what order, is said here alone.

/** two colours in linear light, which a plant is somewhere between @typedef {number[][]} Ends */
/** `more`: what else its strands are of, and how its other shoots look; the rest is trees.ts, Kin
 * @typedef {{color: Ends, transmission: Ends}} Matter
 * @typedef {{leafFall: number, foliage: Matter, autumn?: Matter, matter: string, more: (Matter | string)[], name: string, program: string,
 *   given: Record<string, number>, aboveWater: number[], crownTaper: number, needleLitter: number}} Look */

const MATTERS = 4; // its foliage, what that turns to, and two more (form/eval.ts, MORE)
const ROW = 4 * (4 * MATTERS + 2); // numbers a look
const MOST = Math.floor(65536 / (4 * ROW)); // (what every graphics card lets one block of values hold)
const NONE = [0, 0, 0];

/** how many looks a scene may be given by what lines add to it, beside its file's */
export const MORE_LOOKS = 16;

/** How a look's shoots do, by which of its matters they are of: as lines of a program (language/eval.ts, lookOf).
 * @param {Look} look @returns {(string | undefined)[]} */
const shootsOf = ({ matter, more }) => [
  matter,
  undefined,
  ...more.map((one) => (typeof one === 'string' ? one : undefined)),
];
/** Each way that shoots look, once. @param {Look[]} looks @returns {string[]} */
export const leavesIn = (looks) => [...new Set(looks.flatMap(shootsOf).filter((one) => one !== undefined))];

/** @param {Look[]} looks @param {number} room how many it is to hold @param {string[]} leaves the ways its program has */
export function looksIn(looks, room, leaves) {
  if (room > MOST)
    throw new Error(
      `The scene's plants look ${looks.length} different ways, and ${MOST - MORE_LOOKS} is the most that can be drawn. ` +
        'Let more of them share their matters, their leafFall and their plain numbers.',
    );
  const values = new Float32Array(ROW * room);
  values.set(
    looks.flatMap((look) => [
      ...Array.from(
        { length: MATTERS },
        (_, i) => [look.foliage, look.autumn ?? look.foliage, ...look.more][i],
      ).flatMap((matter) => {
        const { color, transmission } =
          typeof matter === 'object' ? matter : { color: [NONE, NONE], transmission: [NONE, NONE] };
        return [...color, ...transmission].flatMap((c) => [...c, 0]);
      }),
      ...[Number(Boolean(look.autumn)), look.leafFall, 0, 0],
      ...Array.from({ length: MATTERS }, (_, i) => leaves.indexOf(shootsOf(look)[i] ?? '')),
    ]),
  );
  return values;
}

/** the list in a program: its binding, and how many looks it has @param {number} binding @param {number} count */
export const LOOKS_WGSL = (binding, count) => /* wgsl */ `
struct Paint { from_: vec3f, to: vec3f, letsFrom: vec3f, letsTo: vec3f }   // its colour and what it lets by, each from one to another
struct Look { paints: array<Paint, ${MATTERS}>, turns: f32, falls: f32, shoots: vec4f }
@group(1) @binding(${binding}) var<uniform> looks: array<Look, ${count}>;
fn colourOf(paint: Paint, at: f32) -> vec3f { return mix(paint.from_, paint.to, at); }
fn letsOf(paint: Paint, at: f32) -> vec3f { return mix(paint.letsFrom, paint.letsTo, at); }`;

/** How a shoot looks, as each plant's form says it: `shootOf`. @param {string[]} leaves each way, as lines of a program */
export const LEAVES_WGSL = (leaves) => /* wgsl */ `
struct Shoot { tint: vec3f, lets: vec3f }   // its colour, and what it lets through toward the eye when the light is behind
struct Spot { height: f32, upward: f32, chance: f32, plantChance: f32, turns: bool, falls: bool }
${leaves
  .map(
    (lines, i) => `fn shoot${i}(foliage: Paint, autumn: Paint, height: f32, spot: Spot, season: Season) -> Shoot {
${lines}
}`,
  )
  .join('\n')}
/** A shoot now: its phase, its plant's chance, how far up the plant it is and how tall that is, how much it faces up. */
fn shootOf(look: u32, matter: u32, shoot: f32, own: f32, up: f32, height: f32, faces: f32, season: Season) -> Shoot {
  let first = looks[look].paints[0];
  let then = looks[look].paints[1];
  let turns = looks[look].turns > 0.0 && matter == 0u;
  let spot = Spot(up, faces, shoot, own, turns, sheds(look, matter, shoot));
  switch i32(looks[look].shoots[matter]) {
${leaves.map((_, i) => `    case ${i}: { return shoot${i}(first, then, height, spot, season); }`).join('\n')}
    default: { return Shoot(vec3f(1.0, 0.0, 1.0), vec3f(0.0)); }   // (none has another number: it would show)
  }
}`;
