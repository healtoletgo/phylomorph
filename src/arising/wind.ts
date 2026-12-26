// The one wind: a velocity (m/s) at a place, for everything the air moves (the grass, the water, later the clouds).
// Its numbers come from the frame block's `wind` row (set from the weather by `windRow`), never from GLSL constants:
//   x the mean speed (m/s); y, z the direction it blows toward (a unit vector in world x, z);
//   w the gust amount, 0 to 1: the share of the mean speed the gusts swing, so the speed runs from
//   (1 - w) to (1 + w) times the mean.
// A gust is frozen turbulence carried by the wind: noise sampled at xz - U t, so it travels downwind at the
// wind's speed.
// Each octave is as far as the footprint resolves it; `unresolved` is the share of the gusts' swing it dropped (0 all
// resolved, 1 none), for a reader to add to its roughness or its volume. A reader's response (a lean, a catspaw
// threshold, a fetch) stays in the reader; this function knows no reader.
// The hash is hash.ts's: the gusts and the veer each draw from their own stream of the world's number (`fr_world.x`).
// Time stays exact for hours: the gusts' carry (the wind's speed times t, in each octave's cells) and the veer's
// drift come from the CPU in double precision as a whole number of cells and a
// fraction (`gustRows`), the whole cells shifting the lattice, so a gust's place never loses bits as t grows and
// nothing jumps.

export function windRow(speed: number, fromDeg: number, gust: number): [number, number, number, number] {
  if (!(speed >= 0) || !Number.isFinite(speed)) throw new Error(`wind: the speed must be 0 or more m/s, got ${speed}`);
  if (!(gust >= 0 && gust <= 1)) throw new Error(`wind: the gust amount must be 0 to 1, got ${gust}`);
  const b = (fromDeg * Math.PI) / 180;
  return [speed, -Math.sin(b), Math.cos(b), gust];
}
