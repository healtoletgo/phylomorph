// The choices of light, time and background, defined once: the light board and the home page choose from the same lists.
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
/** the CSS background for a choice, at a time: Sky is the home page's blue gradient; Grey and Dark are the references' grounds;
 * Hills are the scene's own sky and hills at that time */
export function groundOf(background: BackgroundChoice, time: TimeChoice): string {
  switch (background) {
    case 'Sky':
      return 'linear-gradient(180deg, #5f93c9 0%, #8fb6dd 70%, #b5cfe8 100%)';
    case 'Grey':
      return 'rgb(128 128 128)';
    case 'Dark':
      return 'rgb(11 16 28)';
    case 'Hills':
      return hillsAt(heightOf(SUN[time]));
  }
}
/** the scene's own sky and hills for a sun at a height */
export function hillsAt(height: number): string {
  const k = skyAtHeight(height);
  return `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} 55%, ${css(k.hills[0])} 56%, ${css(k.hills[1])} 78%, ${css(k.hills[2])} 100%)`;
}

/** where a background's horizon is, as a share of the view's height from the top; none for a background without a landscape */
const HORIZON_AT: Record<BackgroundChoice, number | undefined> = {
  Sky: undefined,
  Grey: undefined,
  Dark: undefined,
  Hills: 0.555,
};
export const horizonOf = (background: BackgroundChoice): number | undefined => HORIZON_AT[background];

/** The sun of a day, for a background with a horizon: at constant angular speed it rises on the left (phase 0), arcs behind the
 * thing, sets on the right and goes round under the ground. `height` is -1 to 1 (0 on the horizon); `direct` fades from 0 to 1 over
 * a short twilight, so the direct light is gone below the horizon. */
export function dayAt(phase: number): {
  direction: Direction;
  height: number;
  direct: number;
  colour: [number, number, number];
  ambient: number;
} {
  const a = 2 * Math.PI * phase;
  const height = Math.sin(a);
  const t = Math.min(1, Math.max(0, (height + 0.04) / 0.2));
  const sun = skyAtHeight(height).sun;
  return {
    direction: [-0.9 * Math.cos(a), 0.9 * height, -0.3],
    height,
    direct: t * t * (3 - 2 * t),
    colour: [sun[0] / 255, sun[1] / 255, sun[2] / 255],
    ambient: ambientAt(height),
  };
}
