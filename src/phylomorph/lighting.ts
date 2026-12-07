// The choices of light, time and background, defined once: the light board and the home page choose from the same lists.
import { rgb } from '../studio/sky.ts';
import { ambientAt, css, heightOf, SUN_AT, skyAtHeight } from './sky.ts';

/** Where the light comes from. Moving is the home page's circling sun; each other is a fixed directional light, toward it (z toward the viewer). */
export const LIGHTS = [
  'Moving',
  'Behind',
  'In front',
  'Left',
  'Right',
  'Above',
  'Below',
  'Upper left',
  'Upper right',
] as const;
export type LightChoice = (typeof LIGHTS)[number];
export type Direction = [number, number, number];

// The side lights sit slightly behind the thing (z -0.2), as in the references, so each glows on its own side.
const FIXED: Record<Exclude<LightChoice, 'Moving'>, Direction> = {
  Behind: [0, 0, -1],
  'In front': [0, 0, 1],
  Left: [-0.97, 0, -0.2],
  Right: [0.97, 0, -0.2],
  Above: [0, 0.97, -0.2],
  Below: [0, -0.97, -0.2],
  'Upper left': [-0.69, 0.69, -0.2],
  'Upper right': [0.69, 0.69, -0.2],
};
/** the direction toward a fixed light; none for Moving (the caller's own sun) */
export const directionOf = (light: LightChoice): Direction | undefined =>
  light === 'Moving' ? undefined : FIXED[light];

export const TIMES = ['Day', 'Dusk', 'Night'] as const;
export type TimeChoice = (typeof TIMES)[number];
const AMBIENT: Record<TimeChoice, number> = { Day: 0.55, Dusk: 0.45, Night: 0.34 };
/** the colour and dimness of the key light at a time: Day a warm white sun, Dusk warmer and lower, Night a cool, dim moonlight */
const KEY_COLOUR: Record<TimeChoice, readonly [number, number, number]> = {
  Day: [1, 0.97, 0.92],
  Dusk: [1, 0.82, 0.66],
  Night: [0.4, 0.5, 0.6],
};
export const colourOf = (time: TimeChoice): readonly [number, number, number] => KEY_COLOUR[time];
export const ambientOf = (time: TimeChoice): number => AMBIENT[time];
export const isNight = (time: TimeChoice): boolean => time === 'Night';

/** a fixed light from below the horizon is a sun that has set: no direct light (only where the background has a horizon) */
export const setFixed = (d: Direction | undefined, background: BackgroundChoice): boolean =>
  d !== undefined && horizonOf(background) !== undefined && d[1] < 0;

export const BACKGROUNDS = ['Sky', 'Grey', 'Dark', 'Hills'] as const;
export type BackgroundChoice = (typeof BACKGROUNDS)[number];
const SUN: Record<TimeChoice, number> = { Day: SUN_AT.day, Dusk: SUN_AT.dusk, Night: SUN_AT.night };
type Rgb = readonly [number, number, number];
/** the sky's top and horizon colours at each time: Day blue, Dusk a red-orange (deeper at the top), Night near-black */
const SKY: Record<TimeChoice, { top: Rgb; horizon: Rgb }> = {
  Day: { top: rgb('#3f7cc2'), horizon: rgb('#b8d9f0') },
  Dusk: { top: rgb('#4a1530'), horizon: rgb('#e4572e') },
  Night: { top: rgb('#02040a'), horizon: rgb('#0a0f1e') },
};
/** the sun's height at which the sky is wholly that time's (Moving blends between them as the sun moves) */
const SKY_HEIGHT: Record<TimeChoice, number> = { Day: 0.7, Dusk: 0.12, Night: -0.1 };
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb =>
  [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t) as unknown as Rgb;
const along = (h: number, from: TimeChoice, to: TimeChoice): number => {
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
/** the CSS background for a choice, at a time: Sky is the sky of that time; Grey and Dark are the references' grounds;
 * Hills are that same sky with the ground in front */
export function groundOf(background: BackgroundChoice, time: TimeChoice): string {
  switch (background) {
    case 'Sky':
      return skyAt(SKY_HEIGHT[time]);
    case 'Grey':
      return 'rgb(128 128 128)';
    case 'Dark':
      return 'rgb(11 16 28)';
    case 'Hills':
      return hillsAt(SKY_HEIGHT[time], heightOf(SUN[time]));
  }
}
/** the sky of a sun at a height with the hills in front of it; `ground` is the height the hills are coloured for (default the same) */
export function hillsAt(height: number, ground = height): string {
  const k = skyColoursAt(height);
  const g = skyAtHeight(ground).hills;
  const at = (HORIZON_AT.Hills ?? 0.555) * 100;
  return `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} ${at}%, ${css(g[0])} ${at + 1}%, ${css(g[1])} 78%, ${css(g[2])} 100%)`;
}

/** where a background's horizon is, as a share of the view's height from the top; none for a background without a landscape */
const HORIZON_AT: Record<BackgroundChoice, number | undefined> = {
  Sky: undefined,
  Grey: undefined,
  Dark: undefined,
  Hills: 0.555,
};
export const horizonOf = (background: BackgroundChoice): number | undefined => HORIZON_AT[background];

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
