// What the home page's live examples share: a light placed on the page, a key light that circles, a breath.
import {
  breath as breather,
  type Drop,
  divide,
  drop,
  easeIO,
  type Frame,
  hex,
  type Rgb,
  type Scene,
  swell,
  TAU,
} from '../ink/index.ts';
import { point, reduced, size } from './studies/study.ts';

export const gold = { warmth: 0.85 };
export const green = hex('#8fb07c');
/** The page's one breath, from the library's breath mover: 3 s in, 3 s out, the same phase everywhere. */
const page = breather({ inMs: 3000, outMs: 3000 });
/** how full the breath is, 0 to 1 */
/** how far through one whole breath it is, 0 to 1 (the in-breath is the first half) */
export const cycle = (f: Frame): number => (f.still ? 0.25 : page.phase(f.t));
/** the breath's turns: whole breaths begun, and how far the out-breath has gone (an eased 0 to 1) */
const outward = (f: Frame): number => (f.still ? 0 : page.count(f.t) + easeIO(page.exhale(f.t)));
/** how far the ink is parted: it divides on the out-breath and gathers on the in-breath */
export const parted = (f: Frame): number => {
  if (f.still) return 0.5;
  const i = page.inhale(f.t);
  return i < 1 ? 1 - easeIO(i) : easeIO(page.exhale(f.t));
};
export const breathing = (f: Frame): number => (f.still ? 0.6 : page.expansion(f.t));
/** a drop a little fuller on the in-breath, by the library's swell verb */
export const breathe = (d: Drop, f: Frame): Drop => swell([d], breathing(f), 0.15, [d.x, d.y], f)[0] as Drop;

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

/** A key light going round once a breath, strong and low enough that a lit form shows light to dark. */
export function circling(s: Scene): void {
  const aim = (t: number) => {
    const a = TAU * page.phase(t);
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

/** One turn round the hue wheel in ten breaths, the same for every cell: starts at gold, passes through green. */
export const rainbow = (f: Frame, lightness = 0.62): Rgb => {
  const h = f.still ? 45 : (45 + 36 * outward(f)) % 360; // a tenth of the wheel each out-breath, held on the in-breath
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

/** the five places the beads of "Parts into drops" travel to: the same in every cell */
export const beadSpots = (f: Frame): [number, number][] => {
  const centre = point(f, 0.5, 0.5);
  const reach = size(f) * 0.3;
  return Array.from({ length: 5 }, (_, i) => {
    const a = (TAU * i) / 5 + 0.3;
    return [centre[0] + Math.sin(a) * reach, centre[1] - Math.cos(a) * reach];
  });
};

/**
 * One drop parting into five beads, holding apart, and gathering back, on one timing for every "Parts into drops"
 * cell. `apart` is how far they have gone, 0 to 1.
 */
export function parting(f: Frame): { drops: Drop[]; apart: number } {
  const u = parted(f);
  const centre = point(f, 0.5, 0.5);
  const spots = beadSpots(f);
  const whole = breathe(drop(centre[0], centre[1], (size(f) * 0.2) ** 2, {}), f);
  if (u <= 0) return { drops: [whole], apart: 0 };
  const at = (v: number): [number, number][] =>
    spots.map(([x, y]) => [centre[0] + (x - centre[0]) * v, centre[1] + (y - centre[1]) * v]);
  return { drops: divide(whole, at(Math.max(0.05, u)), 1, f), apart: u };
}

/** a sun behind everything: a glowing source, and its light */
export function sunBehind(s: Scene, at: (f: Frame) => [number, number], radius = 0.07, reach = 0.6): void {
  s.add({
    at: (f) => ({ box: at(f) }),
    depth: -1,
    material: { glow: 1, colour: hex('#fff3c8') },
    drops: (f) => [drop(0, 0, (size(f) * radius) ** 2, {})],
  });
  light(s, at, reach, 1, -1);
}
/** one smooth ellipse per breath, passing behind the thing along its upper edge and out in front of the light's way round */
export const crossing =
  (from = 0.1, to = 0.9) =>
  (f: Frame): [number, number] => {
    const a = TAU * cycle(f) + Math.PI;
    return [
      f.still ? 0.5 : (from + to) / 2 + ((to - from) / 2) * Math.cos(a),
      f.still ? 0.45 : 0.62 + 0.22 * Math.sin(a),
    ];
  };
