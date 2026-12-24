// The ring of light that runs out from what was touched (attention.js sends it). What is solid is lit by it at each pixel,
// by the picture's own depth; a leaf, which hides nothing and so has no depth there, lights itself (plants-wgsl.js).

/** numbers in its buffer (LayerContext, ring) */
export const RING_NUMBERS = 8;

export const RING = /* wgsl */ `
// from_: where it started, from the Eye; run: how far it has gone, and wide: how wide it is, metres; over: whether it runs
// over a thing, every way there is, or keeps to the land; dark: how dark the day is, 0 to 1
struct Ring { from_: vec3f, run: f32, strong: f32, wide: f32, over: f32, dark: f32 }
/** how much of it is at a place, east, up and north of the Eye */
fn ringAt(place: vec3f, ring: Ring) -> f32 {
  if ring.strong <= 0.0 { return 0.0; }
  let on = place - ring.from_;
  let off = (select(length(on.xz), length(on), ring.over > 0.0) - ring.run) / ring.wide;
  // (steep before it, long behind it)
  return exp(-off * off * select(0.8, 5.0, off > 0.0)) * ring.strong;
}
/** its light, a share of the light that is there */
fn ringLight(much: f32, ring: Ring) -> vec3f {
  return vec3f(1.0, 0.88, 0.66) * much * mix(select(0.55, 1.1, ring.over > 0.0), 2.4, ring.dark);
}`;
