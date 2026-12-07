// The choices of light, time and background, defined once: the light board and the home page choose from the same lists.
import { rgb } from '../studio/sky.ts';
import { ambientAt, css, skyAtHeight } from './sky.ts';

/** The background behind the thing: Land is the sky of the moment with the hills in front, Space is dark with no horizon, Studio is
 * the grey ground of the reference boards. */
export const BACKGROUNDS = ['Land', 'Space', 'Studio'] as const;
export type BackgroundChoice = (typeof BACKGROUNDS)[number];
/** Where the sun is held on Land: a place in its one arc (a phase of `sunWay`), the same arc Moving travels; at Night the sun is down and the moon, opposite it, is high */
const LAND_AT = { Day: 0.2, Dusk: 0.49, Night: 0.8 } as const;
/** The directions of a light on Space and Studio, toward it (z toward the viewer). The side lights sit slightly behind the thing
 * (z -0.2), as in the references, so each glows on its own side. */
const FIXED = {
  Behind: [0, 0, -1],
  'In front': [0, 0, 1],
  Left: [-0.97, 0, -0.2],
  Right: [0.97, 0, -0.2],
  Above: [0, 0.97, -0.2],
  Below: [0, -0.97, -0.2],
  'Upper left': [-0.69, 0.69, -0.2],
  'Upper right': [0.69, 0.69, -0.2],
} as const;
export type Direction = [number, number, number];
export type LightChoice = 'Moving' | keyof typeof LAND_AT | keyof typeof FIXED;
/** the eight fixed directions, as the light board's columns */
export const DIRECTIONS = Object.keys(FIXED) as (keyof typeof FIXED)[];
/** The choices of Light for each background; the first is its default. */
export const LIGHTS: Record<BackgroundChoice, readonly LightChoice[]> = {
  Land: ['Moving', 'Day', 'Dusk', 'Night'],
  Space: ['Moving', ...DIRECTIONS],
  Studio: ['Moving', ...DIRECTIONS],
};
/** the direction toward a fixed light on Space or Studio; none for Moving, and none on Land (there the sun is held, see `heldAt`) */
export const directionOf = (light: LightChoice): Direction | undefined =>
  light in FIXED ? [...FIXED[light as keyof typeof FIXED]] : undefined;
/** where a held sun stands in its arc (a phase of the sun's way) on Land; none for Moving */
export const heldAt = (light: LightChoice): number | undefined => LAND_AT[light as keyof typeof LAND_AT];

type Time = keyof typeof LAND_AT;
/** The sun's light on a background without a sky: daylight, wherever it shines. Studio is lit as the day board (ambient 0.55);
 * Space has no sky to scatter light, so almost none (0.08). */
const SUNLIGHT: readonly [number, number, number] = [1, 0.97, 0.92];
const REFERENCE = {
  Space: { colour: SUNLIGHT, ambient: 0.08, night: false },
  Studio: { colour: SUNLIGHT, ambient: 0.55, night: false },
} as const;
/** the fixed light of a background without a sky: its key colour, its ambient, and whether the ink is drawn for night */
export const referenceOf = (background: 'Space' | 'Studio') => REFERENCE[background];
/** The moon's light, on Land at night: the night references' cool, dim blue-white, with the night board's ambient. */
export const moonlight = { colour: [0.4, 0.5, 0.6] as [number, number, number], ambient: 0.34, night: true };
/** the moon's disc, pale */
export const MOON_DISC = '#dfe8ff';
/** The moon's light for a sun at a height: the moon is opposite the sun on its arc, so it is up when the sun is down. `direct`
 * fades in over the same short twilight as the sun's fades out. */
export function moonAt(sunHeight: number): { direct: number; colour: [number, number, number] } {
  const t = Math.min(1, Math.max(0, (-sunHeight - 0.04) / 0.2));
  return { direct: t * t * (3 - 2 * t), colour: moonlight.colour };
}
/** the fixed ground of a background without a sky */
export const groundOf = (background: 'Space' | 'Studio'): string =>
  background === 'Space' ? 'rgb(11 16 28)' : 'rgb(128 128 128)';

type Rgb = readonly [number, number, number];
/** the sky's top and horizon colours at each time: Day blue, Dusk a red-orange (deeper at the top), Night near-black */
const SKY: Record<Time, { top: Rgb; horizon: Rgb }> = {
  Day: { top: rgb('#3f7cc2'), horizon: rgb('#b8d9f0') },
  Dusk: { top: rgb('#4a1530'), horizon: rgb('#e4572e') },
  Night: { top: rgb('#02040a'), horizon: rgb('#0a0f1e') },
};
/** the sun's height at which the sky is wholly that time's (Moving blends between them as the sun moves) */
const SKY_HEIGHT: Record<Time, number> = { Day: 0.7, Dusk: 0.12, Night: -0.1 };
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb =>
  [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t) as unknown as Rgb;
const along = (h: number, from: Time, to: Time): number => {
  const [a, b] = [SKY_HEIGHT[from], SKY_HEIGHT[to]];
  return Math.min(1, Math.max(0, (h - a) / (b - a)));
};
/** the sky for a sun at a height: blue at noon, reddening toward the horizon, black once the sun is well below it */
export function skyColoursAt(h: number): { top: Rgb; horizon: Rgb } {
  const up = h > SKY_HEIGHT.Dusk;
  const t = up ? along(h, 'Dusk', 'Day') : along(h, 'Night', 'Dusk');
  const [a, b] = up ? [SKY.Dusk, SKY.Day] : [SKY.Night, SKY.Dusk];
  return { top: mixRgb(a.top, b.top, t), horizon: mixRgb(a.horizon, b.horizon, t) };
}
/** the sky alone, as a CSS background: the sky's gradient down to the horizon line (a share of the height), then its horizon colour */
export function skyAt(height: number, horizon = 0.555): string {
  const k = skyColoursAt(height);
  return `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} ${horizon * 100}%, ${css(k.horizon)} 100%)`;
}
/** the sky of a sun at a height with the hills in front of it; `ground` is the height the hills are coloured for (default the same) */
export function hillsAt(height: number, ground = height): string {
  const k = skyColoursAt(height);
  const g = skyAtHeight(ground).hills;
  const at = HORIZON_AT * 100;
  return `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} ${at}%, ${css(g[0])} ${at + 1}%, ${css(g[1])} 78%, ${css(g[2])} 100%)`;
}

/** where the hills' horizon is, as a share of the view's height from the top */
export const HORIZON_AT = 0.555;

/** The light of a sun at a height (-1 to 1, 0 on the horizon), for a background with a horizon: `direct` fades from 0 to 1 over
 * a short twilight, so the direct light is gone below the horizon; the colour and the ambient follow the height. */
export function lightAt(height: number): { direct: number; colour: [number, number, number]; ambient: number } {
  const t = Math.min(1, Math.max(0, (height + 0.04) / 0.2));
  const sun = skyAtHeight(height).sun;
  return {
    direct: t * t * (3 - 2 * t),
    colour: [sun[0] / 255, sun[1] / 255, sun[2] / 255],
    ambient: ambientAt(height),
  };
}
