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
// its colour, what it lets through toward the eye when the light is behind, and the light of its own (1: the screen's white)
struct Painted { tint: vec3f, lets: vec3f, glow: vec3f }
struct Spot { height: f32, upward: f32, chance: f32, formChance: f32, turns: bool, falls: bool,
  around: f32, width: f32, finest: f32,
  place: vec3f }   // on the form as it was made, from its foot, metres: east, up and south
/** the slow breath of the scene, 0 to 1: nine seconds in and out */
fn breathNow() -> f32 { return 0.5 - 0.5 * cos(clock() * 0.6981317); }
/** hash.ts, noiseAt, bit for bit but for the last places of its sums */
fn spotHash(a: i32, b: i32, c: i32) -> f32 {
  var h = (bitcast<u32>(a) * 0x27d4eb2fu) ^ (bitcast<u32>(b) * 0x165667b1u) ^ (bitcast<u32>(c) * 0x9e3779b1u);
  h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u;
  return f32(h >> 8u) / 16777216.0;
}
fn spotNoise(x: f32, y: f32, z: f32, seed: f32) -> f32 {
  let p = vec3f(x, y, z);
  let at = vec3i(floor(p));
  let f = p - floor(p);
  let u = f * f * (3.0 - 2.0 * f);
  let salt = bitcast<i32>(bitcast<u32>(i32(floor(seed * 65536.0))) * 0x85ebca6bu);
  let low = at.z ^ salt;
  let high = (at.z + 1) ^ salt;
  let near = mix(mix(spotHash(at.x, at.y, low), spotHash(at.x + 1, at.y, low), u.x),
    mix(spotHash(at.x, at.y + 1, low), spotHash(at.x + 1, at.y + 1, low), u.x), u.y);
  let far = mix(mix(spotHash(at.x, at.y, high), spotHash(at.x + 1, at.y, high), u.x),
    mix(spotHash(at.x, at.y + 1, high), spotHash(at.x + 1, at.y + 1, high), u.x), u.y);
  return mix(near, far, u.z);
}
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
    default: { return Painted(vec3f(1.0, 0.0, 1.0), vec3f(0.0), vec3f(0.0)); }   // (none has another number: it would show)
  }
}`;

/** The same for a solid form that carries its own colour, in linear light: a rock, or a person's skin. `place` is where a
 * spot is from its foot, metres (east, up, south), `height` how high the whole form is, and `chance` the form's own. */
export const SOLID_PAINTED_WGSL = (programs: readonly string[]) => /* wgsl */ `${PAINTED_WGSL(programs)}
fn solidAt(program: f32, own: vec3f, height: f32, place: vec3f, upward: f32, chance: f32, finest: f32) -> Painted {
  let its = Paint(own, own, vec3f(0.0), vec3f(0.0));
  let spot = Spot(max(place.y, 0.0), upward, 0.0, chance, false, false, 0.0, 0.0, finest, place);
  return paintedBy(u32(program), its, its, height, spot, seasonNow());
}
/** the last step of a fragment with light of its own, over what the eye has set itself to */
fn glowing(colour: vec3f, glow: vec3f) -> vec4f { return vec4f(display(expose_evaluate(colour) + glow), 1.0); }`;
