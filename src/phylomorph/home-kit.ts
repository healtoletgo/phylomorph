// What the home page's live examples share: a light placed on the page, a key light that circles, a breath.
import { type Frame, hex, type Rgb, type Scene, TAU } from '../ink/index.ts';
import { pulse, reduced, size } from './studies/study.ts';

export const gold = { warmth: 0.85 };
export const green = hex('#8fb07c');
export const breath = (f: Frame, ms = 6000): number => (f.still ? 0.6 : pulse(f, ms));

export function light(
  s: Scene,
  at: (f: Frame) => [number, number],
  radius: number,
  strength: number,
  depth: number,
): void {
  s.add({
    at: (f) => ({ box: [at(f)[0], at(f)[1]] }),
    depth,
    light: (f) => ({ radius: size(f) * radius, strength }),
  });
}

/** A key light going round once in ms, strong and low enough that a lit form shows light to dark. */
export function circling(s: Scene, ms: number): void {
  const aim = (t: number) => {
    const a = TAU * ((t % ms) / ms);
    s.set({ key: { direction: [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.2], strength: 1 } });
  };
  aim(0);
  if (reduced.matches) return;
  const tick = (t: number) => {
    aim(t);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** One slow turn round the hue wheel (40 s), the same for every cell: starts at gold, passes through green. */
export const rainbow = (f: Frame, lightness = 0.62): Rgb => {
  const h = f.still ? 45 : (45 + 360 * ((f.t % 40000) / 40000)) % 360;
  const s = 0.6;
  const c = (1 - Math.abs(2 * lightness - 1)) * s;
  const k = (n: number) => {
    const m = (n + h / 30) % 12;
    return Math.round(255 * (lightness - (c / 2) * Math.max(-1, Math.min(m - 3, 9 - m, 1))));
  };
  return [k(0), k(8), k(4)];
};
/** a colour moved towards white by u */
export const paler = (c: Rgb, u: number): Rgb => c.map((v) => Math.round(v + (255 - v) * u)) as unknown as Rgb;
