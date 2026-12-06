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
import { demo as plain, point, reduced, size } from './studies/study.ts';

export const gold = { warmth: 0.85 };
export const green = hex('#8fb07c');
/** The page's one breath, from the library's breath mover: 3 s in, 3 s out, the same phase everywhere. */
const page = breather({ inMs: 3000, outMs: 3000 });
/** how full the breath is, 0 to 1 */
/** how far through one whole breath it is, 0 to 1 (the in-breath is the first half) */
export const cycle = (f: Frame): number => (f.still ? 0.25 : page.phase(f.t));
/** the breath's turns: whole breaths begun, and how far the out-breath has gone (an eased 0 to 1) */
const outward = (f: Frame): number => (f.still ? 0 : page.count(f.t) + easeIO(page.exhale(f.t)));
/** how far the ink is parted, over a cycle of two breaths: whole through the first, dividing in the last second of its
 * out-breath, apart through the second, gathering (the reverse) in the last second of its out-breath */
export const parted = (f: Frame): number => {
  if (f.still) return 0.5;
  const q = easeIO(Math.max(0, Math.min(1, (page.phase(f.t) * page.periodMs - (page.periodMs - 1000)) / 1000)));
  return page.count(f.t) % 2 === 0 ? q : 1 - q;
};
export const breathing = (f: Frame): number => (f.still ? 0.6 : page.expansion(f.t));
/** a drop a little fuller on the in-breath, by the library's swell verb */
export const breathe = (d: Drop, f: Frame): Drop => swell([d], breathing(f), 0.15, [d.x, d.y], f)[0] as Drop;

export function light(
  s: Scene,
  at: (f: Frame) => [number, number],
  radius: number,
  strength: number,
  depth: number | ((f: Frame) => number),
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
  const reach = size(f) * 0.36;
  return Array.from({ length: 5 }, (_, i) => {
    const a = (TAU * i) / 5 + 0.3;
    return [centre[0] + Math.sin(a) * reach, centre[1] - Math.cos(a) * reach];
  });
};

/**
 * One drop parting into five beads, holding apart, and gathering back, on one timing for every "Parts into drops"
 * cell. `apart` is how far they have gone, 0 to 1.
 */
export function parting(f: Frame, ink = (size(f) * 0.2) ** 2): { drops: Drop[]; apart: number } {
  const u = parted(f);
  const centre = point(f, 0.5, 0.5);
  const spots = beadSpots(f);
  const whole = drop(centre[0], centre[1], ink, {});
  if (u <= 0) return { drops: [whole], apart: 0 };
  const at = (v: number): [number, number][] =>
    spots.map(([x, y]) => [centre[0] + (x - centre[0]) * v, centre[1] + (y - centre[1]) * v]);
  return { drops: divide(whole, at(Math.max(0.05, u)), 1, f), apart: u };
}

/** How far the camera is in front of the thing, in the light's depth units: a light past it is behind the camera. */
const CAMERA = 8;
/** A light's orb, placed by perspective from its 3-D place (x, y as fractions of the view; z in depth, the thing at 0): the
 * nearer the camera the farther out and the larger it is, off the view as it nears the camera plane, and not drawn
 * once it is behind it. Its light falls from wherever it is. */
export function sunBehind(s: Scene, at: (f: Frame) => number[], radius = 0.07, reach = 1.6): void {
  const z = (f: Frame): number => at(f)[2] ?? -1;
  const k = (f: Frame): number => (z(f) < CAMERA * 0.9 ? CAMERA / (CAMERA - z(f)) : 0);
  const seen = (f: Frame): [number, number] => {
    const [x = 0.5, y = 0.5] = at(f);
    return [0.5 + (x - 0.5) * k(f), 0.5 + (y - 0.5) * k(f)];
  };
  // one thing: the glowing orb you see, and the light it casts, both at the orbit's place
  s.add({
    at: (f) => ({ box: seen(f) }),
    depth: z,
    material: { glow: 1, colour: hex('#fff3c8') },
    drops: (f) => (k(f) > 0 ? [drop(0, 0, (size(f) * radius * k(f)) ** 2, {})] : []),
    light: (f) => ({ radius: size(f) * reach * Math.max(1, k(f)), strength: 0.6 }),
  });
}
/** The light's orbit, once per breath, in 3-D: from behind the camera, out past the thing at the upper right, behind it, back
 * past it at the lower left, and round again. A smooth closed curve: x, y, then depth (3 in front, -3 behind, in front of the camera at 8, so true perspective stays gentle; the orb leaves the view before it comes round in front). Its angle is linear in the breath's phase: one steady circuit, not eased. */
export const crossing =
  (from = 0.1, to = 0.9) =>
  (f: Frame): [number, number, number] => {
    if (f.still) return [0.5, 0.45, -1];
    const a = TAU * cycle(f);
    const r = (to - from) / 2;
    const near = (1 + Math.cos(a)) / 2; // 1 at the camera, 0 behind the thing
    return [(from + to) / 2 + r * Math.sin(a) + 0.45 * near, 0.5 - 0.3 * Math.sin(a) + 0.4 * near, 3 * Math.cos(a)];
  };

/** a live example of the home page: drawn by the library, with the one light that orbits it once a breath */
export function demo(id: string, build: (s: Scene) => void, options?: Parameters<typeof plain>[2]): Scene {
  return plain(
    id,
    (s) => {
      build(s);
      sunBehind(s, crossing());
    },
    { ambient: 0.55, ...options },
  );
}
