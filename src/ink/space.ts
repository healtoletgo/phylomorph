// One space (ink and light, Medium 3 and One space). Depth is a number on a thing, nearer larger, any real number. Nearer
// passes in front; depth only orders and fades: ink farther than the camera's focal depth fades toward the horizon and
// softens.
// The camera's one move is a zoom toward a thing: nearer things grow more than far ones, and the page is never zoomed.
import type { Vec3 } from './camera.ts';
import type { Point } from './drops.ts';
import { clamp01, mix } from './time.ts';

/** How depth cues grow with distance behind the focal depth, and in front of it. */
export const CUES = { fade: 0.35, softFar: 0.05, softNear: 0.18, near: 2 };

/** At depth z, with the camera's focal depth at f: how far ink has faded toward the horizon, and how soft its edge is. */
export function cue(z: number, focal = 0): { fade: number; soft: number } {
  const behind = Math.max(0, focal - z);
  const front = Math.max(0, z - focal - CUES.near);
  return { fade: 1 - Math.exp(-behind * CUES.fade), soft: behind * CUES.softFar + front * CUES.softNear };
}

/**
 * A zoom: toward a target (a place on the page, at a depth), by k from 0 (none) to 1 (the target at the centre, Z times
 * larger). Ink at the target's depth grows Z^k; nearer ink more, farther less, by how far it is in depth.
 */
export interface Zoom {
  target: Point;
  depth: number;
  centre: Point;
  Z: number;
  k: number;
}
export const NO_ZOOM: Zoom = { target: [0, 0], depth: 0, centre: [0, 0], Z: 1, k: 0 };
export const PARALLAX = 0.3;
/**
 * A lift (a depth offset δ, from interaction states) is drawn at rest a little larger, by 1 + LIFT·δ. This size is the
 * lift's own cue, not depth's: a thing placed at a greater depth is not larger at rest (docs/ink/core.html, section 11).
 */
export const LIFT = 0.2;
export const liftScale = (delta: number): number => 1 + LIFT * delta;

/** How much ink at depth z is scaled by a zoom. */
export const scaleAt = (zm: Zoom, z: number): number => zm.Z ** (zm.k * Math.exp((z - zm.depth) * PARALLAX));

/** Where a point at depth z on the unzoomed page is drawn under a zoom. */
export function project(zm: Zoom, p: Point, z: number): Point {
  if (zm.k <= 0 || zm.Z === 1) return p;
  const s = scaleAt(zm, z);
  const k = clamp01(zm.k);
  const cx = mix(zm.target[0], zm.centre[0], k);
  const cy = mix(zm.target[1], zm.centre[1], k);
  return [cx + (p[0] - zm.target[0]) * s, cy + (p[1] - zm.target[1]) * s];
}

/** The compression's scale K, in metres: near the centre the map is the identity, past it each tenfold of distance gets the same drawn length. */
export const COMPRESSION_SCALE = 10;
/** The horizon's real distance R_max, in metres: the farthest the scene shows. */
export const HORIZON = 20000;
/** The scene's radius A, in metres drawn, derived: K ln(1 + R_max / K), about 76 m (docs/phylomorph/design.html, Land). */
export const COMPRESSION_RADIUS = COMPRESSION_SCALE * Math.log1p(HORIZON / COMPRESSION_SCALE);
/** The eye: where the world is perceived from. `at` is a place in the world, in metres; `up` is the planet's up there (a unit vector). Compression, the air and the light all start here. It is not the camera: a camera is where the drawing looks from. */
export interface Eye {
  at: Vec3;
  up: Vec3;
}
/** The eye of a person 1.98 m tall, standing at the scene's centre. */
export const DEFAULT_EYE: Eye = { at: [0, 1.87, 0], up: [0, 1, 0] };
/** The eye's height above the planet's surface, in metres: its place along its up. */
export const eyeHeight = (eye: Eye): number => eye.at[0] * eye.up[0] + eye.at[1] * eye.up[1] + eye.at[2] * eye.up[2];
/** The compression's factor at real horizontal distance R from the centre: r / R, where r = K ln(1 + R / K) is the drawn distance.
 * One for what is here; r reaches A at R = R_max, the horizon, and past it the drawn distance stays A.
 * (`scaleAt`, above, is the camera's zoom: another map.) */
export const compressionAt = (R: number, A = COMPRESSION_RADIUS): number => {
  if (R < 1e-6) return 1;
  const K = COMPRESSION_SCALE;
  return Math.min(A, K * Math.log1p(R / K)) / R;
};
/** The scene's radius when only the fraction t of the compression is applied: r_t = R^(1-t) A^t at the horizon R; the real land at 0, A at 1. */
export const radiusAt = (t: number): number => HORIZON ** (1 - t) * COMPRESSION_RADIUS ** t;
/** A real point (x, z across the ground, y up) moved toward the eye by the compression: every form uses this one map. With t, each drawn distance is the geometric blend r_t = R^(1-t) r^t, on the same line of sight to the eye (scale (r/R)^t). */
export function compress(
  x: number,
  y: number,
  z: number,
  A = COMPRESSION_RADIUS,
  t = 1,
  eye: Eye = DEFAULT_EYE,
): [number, number, number] {
  const [ex, ey, ez] = eye.at;
  const dx = x - ex;
  const dz = z - ez;
  const s = compressionAt(Math.hypot(dx, dz), A) ** t;
  return [ex + dx * s, ey + (y - ey) * s, ez + dz * s];
}
