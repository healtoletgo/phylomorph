// What a form is of at a spot, as the scene's language says it (language/eval.ts, lookOf): each way is a program that the
// graphics card runs, and what draws a form asks `paintedBy` for it. A plain matter is one of them, for every form alike.

/** Each program these have, once. */
export const programsIn = (all: readonly { program: string }[]): string[] => [
  ...new Set(all.map((one) => one.program)),
];

/** These programs, and after them those that are new: the same list if none is. A program's number never changes, as what
 * is drawn already has it, so none is taken out. */
export function withMore(programs: readonly string[], all: readonly { program: string }[]): readonly string[] {
  const more = programsIn(all).filter((one) => !programs.includes(one));
  return more.length > 0 ? [...programs, ...more] : programs;
}

/** The number a program has among those there are. */
export function programAt(programs: readonly string[], program: string): number {
  const which = programs.indexOf(program);
  if (which < 0) throw new Error(`No program draws this matter: ${program}`);
  return which;
}

/** What a form gives to be painted: its own colours, and what they turn to. A spot says what its form has: the rest is 0. */
export const PAINTED_WGSL = (programs: readonly string[]) => /* wgsl */ `
struct Paint { from_: vec3f, to: vec3f, letsFrom: vec3f, letsTo: vec3f }   // its colour and what it lets by, each from one to another
struct Painted { tint: vec3f, lets: vec3f }   // its colour, and what it lets through toward the eye when the light is behind
struct Spot { height: f32, upward: f32, chance: f32, formChance: f32, turns: bool, falls: bool,
  around: f32, width: f32, finest: f32 }
${programs
  .map(
    (lines, i) => `fn painted${i}(foliage: Paint, autumn: Paint, height: f32, spot: Spot, season: Season) -> Painted {
${lines}
}`,
  )
  .join('\n')}
fn paintedBy(program: u32, foliage: Paint, autumn: Paint, height: f32, spot: Spot, season: Season) -> Painted {
  switch program {
${programs.map((_, i) => `    case ${i}u: { return painted${i}(foliage, autumn, height, spot, season); }`).join('\n')}
    default: { return Painted(vec3f(1.0, 0.0, 1.0), vec3f(0.0)); }   // (none has another number: it would show)
  }
}`;

/** The same for a solid form that carries its own colour, in linear light: a rock, or a person's skin. `over` is how far a
 * spot is over its foot, metres, `height` how high the whole form is, and `chance` the form's own. */
export const SOLID_PAINTED_WGSL = (programs: readonly string[]) => /* wgsl */ `${PAINTED_WGSL(programs)}
fn solidAt(program: f32, own: vec3f, height: f32, over: f32, upward: f32, chance: f32, finest: f32) -> vec3f {
  let its = Paint(own, own, vec3f(0.0), vec3f(0.0));
  let spot = Spot(max(over, 0.0), upward, 0.0, chance, false, false, 0.0, 0.0, finest);
  return paintedBy(u32(program), its, its, height, spot, seasonNow()).tint;
}`;
