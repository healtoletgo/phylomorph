// The frame: the one record a frame reads, made in place (no allocation a frame). The camera part is written once a frame (`aim`), the air part
// when the sky changes (`breathe`): the land, the water, the falling rain and snow and the veil all read this and nothing else.
import type { Light } from './sun.ts';
import type { Air } from './weather.ts';

type V3 = [number, number, number];

export const R_MAX = 300000; // the visible radius, metres: fixed
/** the farthest a depth reaches: the disc's edge seen from Above (some 900 km up on a tall narrow screen) */
export const FAR = R_MAX * 4;
/** the log depth's constant */
export const FC = 2 / Math.log2(FAR + 1);
/** the library's clock wraps here, so a flash on the land is the sky's */
const CLOCK_WRAP = 4096;

export type Frame = Air & {
  t: number; // the one clock, seconds, wrapped
  eye: V3; // x, height above the datum, z
  sea: number; // the sea's level, metres
  w: number; // the picture's size, pixels
  h: number;
  fov: number; // the view's height, degrees
  right: V3;
  up: V3;
  fwd: V3;
  tn: number; // tan(fov / 2)
  aspect: number; // width over height
  scale: [number, number]; // the projection's x and y scale
  px: number; // radians per pixel
  density: number; // the governor's share of the rain and snow maxima, 0..1
  light: Light;
};

export const createFrame = (light: Light, air: Air): Frame => ({
  ...air,
  t: 0,
  eye: [0, 0, 0],
  sea: 0,
  w: 1,
  h: 1,
  fov: 60,
  right: [1, 0, 0],
  up: [0, 1, 0],
  fwd: [0, 0, -1],
  tn: 1,
  aspect: 1,
  scale: [1, 1],
  px: 0,
  density: 1,
  light,
});

/** the camera and clock of this frame: the view (degrees) from the eye, at `t` seconds, on a picture `w` by `h` pixels */
export function aim(
  f: Frame,
  view: { yaw: number; pitch: number; fov: number },
  eye: V3,
  w: number,
  h: number,
  t: number,
  sea: number,
  density: number,
) {
  const yaw = (view.yaw * Math.PI) / 180;
  const pit = (view.pitch * Math.PI) / 180;
  const cp = Math.cos(pit);
  f.fwd[0] = Math.sin(yaw) * cp;
  f.fwd[1] = Math.sin(pit);
  f.fwd[2] = -Math.cos(yaw) * cp;
  f.right[0] = Math.cos(yaw);
  f.right[1] = 0;
  f.right[2] = Math.sin(yaw);
  f.up[0] = f.right[1] * f.fwd[2] - f.right[2] * f.fwd[1];
  f.up[1] = f.right[2] * f.fwd[0] - f.right[0] * f.fwd[2];
  f.up[2] = f.right[0] * f.fwd[1] - f.right[1] * f.fwd[0];
  f.tn = Math.tan((view.fov * Math.PI) / 360);
  f.fov = view.fov;
  f.aspect = w / h;
  f.scale[0] = h / w / f.tn;
  f.scale[1] = 1 / f.tn;
  f.px = (view.fov * Math.PI) / 180 / h;
  f.eye[0] = eye[0];
  f.eye[1] = eye[1];
  f.eye[2] = eye[2];
  f.w = w;
  f.h = h;
  f.t = t % CLOCK_WRAP;
  f.sea = sea;
  f.density = density;
}

/** the sky's air and light for this frame (call when the sky changed) */
export const breathe = (f: Frame, light: Light, air: Air) => {
  Object.assign(f, air);
  f.light = light;
};
