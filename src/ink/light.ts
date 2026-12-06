// How a light falls on nearer ink (ink and light, Medium 4 and 5), as pure functions; the shader in gl.ts runs the same.
// The side toward a light is lighter, the side away darker, the edge dark; a light behind thin ink shows through it by its
// thickness, tinted, and nothing behind is seen through. Nearer ink takes light from what is behind it: a soft shadow.
// All of these are less light, never shade (shade is a light's negative sign, meaning unreachable). Every answer is
// continuous in the light's place: there is no switch between lit from the front and from behind.
import { clamp01, mix } from './time.ts';

/** A colour with channels 0..1. */
export type Rgb01 = readonly [number, number, number];
/** Lightness (luma) weights; the shader uses the same. */
export const LUMA = [0.3, 0.59, 0.11] as const;
/** How light a colour is, 0..1. */
export const lightness = (c: Rgb01): number => LUMA[0] * c[0] + LUMA[1] * c[1] + LUMA[2] * c[2];

/** A colour's tint: the same hue at full value, a quarter of the way to white. A glow keeps its thing's hue by it. */
export function tint(c: Rgb01): Rgb01 {
  const m = Math.max(c[0], c[1], c[2], 1e-3);
  return [mix(c[0] / m, 1, 0.25), mix(c[1] / m, 1, 0.25), mix(c[2] / m, 1, 0.25)];
}

export interface Light {
  x: number;
  y: number;
  depth: number;
  /** it fades to nothing here */
  radius: number;
  /** a share of the material's strength */
  strength: number;
  /** −1 for shade: unreachable */
  sign: number;
}

/** A light far enough away to have one direction across the whole scene. Axes: right, up, toward the viewer. */
export interface KeyLight {
  direction: readonly [number, number, number];
  strength?: number;
  /** the light's colour and dimness, channels 0..1 (default white, full): moonlight is cool and dim */
  colour?: Rgb01;
}

/**
 * A light's fade with distance, as a share of its radius: (1 − u)^1.5, about 60% of it at 0.3 and nothing at 1, where
 * it arrives flat, so a light shows no edge and not even a crease (gl.ts's shaders use the same curve).
 */
export function falloff(u: number): number {
  if (u >= 1) return 0;
  return (1 - Math.max(0, u)) ** 1.5;
}

/** Pixels of the picture per unit of depth, for the light's direction toward ink. */
export const DEPTH_PX = 240;

/** The unit direction from ink at (x, y, depth) toward a light. z > 0: the light is nearer than the ink (in front). */
export function toward(l: Light, x: number, y: number, depth: number): [number, number, number] {
  const dx = l.x - x;
  const dy = l.y - y;
  const dz = (l.depth - depth) * DEPTH_PX;
  const n = Math.hypot(dx, dy, dz) || 1;
  return [dx / n, dy / n, dz / n];
}

export const FACING = 1;

/**
 * Depth-based translucency (GPU Gems, ch. 16, "Real-Time Approximations to Subsurface Scattering"): light arrives through
 * matter as exp(-sigma d), d the distance it travelled inside from where it entered (gl.ts marches it; the shader's
 * constants are these). Lengths are shares of the thing's size. SIGMA: how fast light dies inside; THICK: half-thickness of
 * the body where it is thickest; BEHIND: the share of a key light that reaches the body through it when the key is straight behind
 * (a light behind has no front to share with the ambient, so it arrives whole, less what the body's own colour keeps); TAIL: the share of the light that dies as a long diffusion tail, at SIGMA / 4.
 */
export const SSS = {
  SIGMA: 3.2,
  TINT: 0.8,
  THICK: 0.4,
  STEPS: 32,
  REACH: 1.7,
  TAIL: 0.35,
  SPLIT: 0.8,
  GAIN: 1.0,
  GRAZE: 0.06,
  FLOOR: 0.1,
  BACK: 1.5,
  BEHIND: 0.35,
  G: 0.8,
  BOOST: 5,
} as const;

/**
 * Forward scattering: light through translucent matter mostly keeps its direction. The Henyey-Greenstein phase (G: how forward),
 * for c, the cosine of the angle between the view ray and the direction toward the light (1 where the light is straight behind),
 * scaled from 0 where the light is straight in front to 1 where it is straight behind; the transmitted light is multiplied by
 * 1 + BOOST of that. The shader's `fwd` is this.
 */
export const forward = (c: number): number => {
  const hg = (x: number) => (1 - SSS.G * SSS.G) / (1 + SSS.G * SSS.G - 2 * SSS.G * x) ** 1.5;
  return 1 + (SSS.BOOST * (hg(c) - hg(-1))) / (hg(1) - hg(-1));
};

/** The share of light left after it has travelled d (in sizes) through matter of absorption sigma. */
export const transport = (sigma: number, d: number): number =>
  (1 - SSS.TAIL) * Math.exp(-sigma * d) + SSS.TAIL * Math.exp(-0.25 * sigma * d);

/**
 * How far light from direction L (z toward the viewer) travels through a slab of thickness t (0..1, a share of the thickest),
 * starting where the light crosses the body: on the midplane where it goes across, and on the face where it comes straight
 * in or goes straight out. In sizes; the in-plane part (a body's margin) is gl.ts's march.
 */
export function pathThrough(Lz: number, t: number): number {
  const h = SSS.THICK * (SSS.FLOOR + clamp01(t));
  return Math.min(SSS.REACH, (h * (1 - Lz)) / Math.hypot(Lz, SSS.GRAZE));
}

/**
 * Ink lit by one light, which only adds light. n: the ink's surface direction (z toward the viewer); L: toward the light;
 * a: the light's strength here (its falloff times its strength); t: thickness. Returns the light it adds to the ambient
 * (the ink shows its colour x (ambient + lit)) and the light that travels through its body (translucency 1, sigma as set).
 */
export function inkLit(
  n: readonly [number, number, number],
  L: readonly [number, number, number],
  a: number,
  t: number,
) {
  const facing = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
  return { lit: FACING * a * Math.max(0, facing), through: a * transport(SSS.SIGMA, pathThrough(L[2], t)) };
}

/** How steep ink's surface is drawn: its height is 1 − 1/√F (a dome over a drop), its slope scaled by this. */
export const SLOPE = 26;
/** How little of the field's slope (per px, as a share of the field) a mound needs to lean: below it, it lies flat (a saddle). */
export const MOUND_FLAT = 0.03;
/** The surface direction of ink from the slope of its height (gx, gy per px), so a drop reads as a bead. */
export function normalOf(gx: number, gy: number, k = SLOPE): [number, number, number] {
  const x = -gx * k;
  const y = -gy * k;
  const n = Math.hypot(x, y, 1);
  return [x / n, y / n, 1 / n];
}

/** How far nearer ink's shadow falls from it, in px, for a light whose direction is L and a gap of depth between them. */
export const shadowShift = (L: readonly [number, number, number], gap: number): [number, number] => {
  const h = Math.max(0.25, Math.abs(L[2]));
  const k = Math.min(28, (5 + 3 * gap) / h);
  return [-L[0] * k, -L[1] * k];
};
/**
 * The gap a shadow falls across is ink's depth above what lies behind it. The page's ground lies this far behind the
 * farthest ink of a scene, so ink that is lifted casts its shadow farther.
 */
export const GROUND_GAP = 3;
/**
 * The ambient shadow (docs/ink/core.html, section 11), the ordinary elevation shadow: lifted ink always shadows the
 * ground just beneath it, whether or not a light is in front. Its strength, its offset down the page (px) and its blur
 * (ink-buffer texels between taps) all grow with the lift, up to a lift of 1. A key light in front moves it away from
 * that light, blended by the key's strength, so the shadow is continuous as a light comes within reach; a lift counts as
 * LIFT_DEPTH units of depth in how far a key's shadow falls.
 */
export const AMBIENT_SHADOW = 0.34;
export const LIFT_DEPTH = 4;
export function ambientShadow(lift: number): { strength: number; offset: number; blur: number } {
  const k = clamp01(lift);
  return { strength: AMBIENT_SHADOW * k, offset: 2 + 9 * k, blur: 2.5 + 3.5 * k };
}
/** The shadow: less light on what is behind, by nearer ink's coverage there, never darker than its share. */
export const SHADOW = 0.16;
