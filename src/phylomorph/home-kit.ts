// What the home page's live examples share: a light placed on the page, a key light that circles, a breath.
import {
  breath as breather,
  type Drop,
  type DropOptions,
  divide,
  drop,
  easeIO,
  type Frame,
  hex,
  type Material,
  type Rgb,
  type Scene,
  swell,
  TAU,
} from '../ink/index.ts';
import {
  type BackgroundChoice,
  directionOf,
  groundOf,
  HORIZON_AT,
  heldAt,
  hillsAt,
  type LightChoice,
  lightAt,
  MOON_DISC,
  moonAt,
  referenceOf,
} from './lighting.ts';
import { NIGHT_BELOW } from './sky.ts';
import { demo as plain, point, reduced, size } from './studies/study.ts';

export const gold = { warmth: 0.85 };
export const green = hex('#8fb07c');
/** The page's one breath, from the library's breath mover: 3 s in, 3 s out, the same phase everywhere. */
const page = breather({ inMs: 3000, outMs: 3000 });
/** how full the breath is, 0 to 1 */
/** how far through one whole breath it is, 0 to 1 (the in-breath is the first half) */
export const cycle = (f: Frame): number => (f.still ? 0.25 : page.phase(f.t));
/** how far round its orbit the sun is: one circuit takes two breaths, at constant speed (the same two as Divided's: whole through
 * the first, the day half, apart through the second, the night half) */
const sunPhase = (t: number): number => ((page.count(t) % 2) + page.phase(t)) / 2;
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

/** A key light going round once in two breaths, strong and low enough that a lit form shows light to dark. */
export function circling(s: Scene): void {
  const aim = (t: number) => {
    const a = TAU * sunPhase(t);
    s.set({
      key: {
        direction: [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.2],
        strength: 1,
        colour: referenceOf('Studio').colour,
      },
    });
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
/** The pressed buttons of "Every look, on every thing": read afresh every frame by the three scenes. */
export const looks: Record<'glow' | 'translucent' | 'transparent' | 'glossy' | 'divided' | 'growing', boolean> = {
  glow: false,
  translucent: false,
  transparent: false,
  glossy: false,
  divided: false,
  growing: false,
};
/** Colour is a choice: each part's own colours, white, one colour for everything, or the rainbow over time */
export const COLOURINGS = ['Natural', 'White', 'Custom', 'Cycle'] as const;
export const colouring: { mode: (typeof COLOURINGS)[number]; custom: Rgb } = {
  mode: 'Natural',
  custom: [201, 162, 39],
};
/** the ink study's own gold ink, for a drop whose colour is its natural one */
export const inkOf = (): DropOptions => ({});
/** the ink's own gold, as a real colour, so light and every look of matter apply to it (uncoloured ink is never lit) */
export const INK_GOLD: Rgb = [217, 166, 74];
const WHITE: Rgb = [242, 242, 240];
/** the colour a part shows under the colouring chosen: `own` is its natural one (none: the ink's own) */
export const toned = (f: Frame, own?: Rgb, lightness = 0.62): Rgb | undefined =>
  colouring.mode === 'Natural'
    ? own
    : colouring.mode === 'White'
      ? WHITE
      : colouring.mode === 'Custom'
        ? colouring.custom
        : rainbow(f, lightness);
/** how grown the form is, 0 to 1: over two breaths from nothing to full and back (full when Growing is not pressed) */
export const ageOf = (f: Frame): number => {
  if (!looks.growing || f.still) return 1;
  const a = ((page.count(f.t) % 2) + page.phase(f.t)) / 2;
  return 0.5 - 0.5 * Math.cos(TAU * a);
};
/** The matter the pressed set asks for: each pressed look adds its values, none overrides another. */
export const matterOf = (f: Frame, paleness = 0, own: { colour?: Rgb; tint?: Rgb } = {}): Material => {
  const colour = toned(f, own.colour, 0.62);
  const m: Material = { glow: 0 };
  if (colour) m.colour = paleness ? paler(colour, paleness) : colour;
  if (looks.glow) m.glow = 0.3 + 0.7 * breathing(f);
  if (looks.translucent) {
    m.translucency = 1;
    const tint = toned(f, own.tint, 0.5);
    if (tint) m.tint = tint;
  }
  if (looks.transparent) m.opacity = 0.45;
  if (looks.glossy) m.sheen = 1;
  return m;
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
  const whole = drop(centre[0], centre[1], ink, inkOf());
  if (u <= 0) return { drops: [whole], apart: 0 };
  const at = (v: number): [number, number][] =>
    spots.map(([x, y]) => [centre[0] + (x - centre[0]) * v, centre[1] + (y - centre[1]) * v]);
  return { drops: divide(whole, at(Math.max(0.05, u)), 1, f), apart: u };
}

/** The light the three live scenes share: Moving is the circling sun, else a fixed direction. `ground` is the background: with a
 * horizon (Hills) the sun is a day and the hills hide it. `aims` re-aim every scene's light now. */
export const stage: {
  light: LightChoice;
  ground: BackgroundChoice;
  scenes: Scene[];
  aims: (() => void)[];
} = {
  light: 'Moving',
  ground: 'Land',
  scenes: [],
  aims: [],
};
const LIVE = ['g-live', 'l-live', 'h-live'];
const fixed = (s: Scene) =>
  LIVE.includes(s.canvas.id) && stage.ground !== 'Land' ? directionOf(stage.light) : undefined;
/** how high the sun is on Land (0 on the horizon, 1 near the top of its arc; below 0 set): its elevation, scaled so the arc's noon is 1 */
const heightOver = (dir: [number, number, number]): number => dir[1] / NOON_UP;
/** the sun's noon elevation on Land: high, not overhead, so the light still models the thing */
const NOON_UP = Math.sin((70 * Math.PI) / 180);
const NOON_TILT = Math.cos((70 * Math.PI) / 180);
/** The sun's direction toward it (z toward the viewer). On Land a great circle, constant speed, once in two breaths: it rises on
 * the horizon behind the camera and a little right, climbs to near overhead at a quarter, and sets on the horizon in front and to
 * the left, then is below the ground. On Space and Studio the sun keeps its older circling around the thing. */
export const sunWay = (phase: number): [number, number, number] => {
  const a = TAU * phase;
  if (stage.ground !== 'Land') return [0.9 * Math.sin(a), 0.55 * Math.sin(a), Math.cos(a)];
  const [c, n] = [Math.cos(a), Math.sin(a)];
  // from sunrise S = (0.6, 0, 0.8) toward the noon vector, tilted up to 70 degrees
  return [0.6 * c + 0.8 * NOON_TILT * n, NOON_UP * n, 0.8 * c - 0.6 * NOON_TILT * n];
};
const FOV_TAN = Math.tan((30 * Math.PI) / 180);
const PITCH = Math.atan((2 * HORIZON_AT - 1) * FOV_TAN);
/** where a direction appears through the Land camera (vertical field of view 60 degrees, pitched so elevation 0 falls on the
 * hills' horizon line): a place in the frame, or nothing when it is behind the camera or well out of frame */
const seen = (dir: [number, number, number], f: Frame): [number, number] | undefined => {
  const depth = dir[1] * Math.sin(PITCH) - dir[2] * Math.cos(PITCH);
  if (depth < 0.05) return undefined;
  const x = dir[0] / (depth * FOV_TAN * (f.w / f.h));
  const y = (dir[1] * Math.cos(PITCH) + dir[2] * Math.sin(PITCH)) / (depth * FOV_TAN);
  return Math.abs(x) > 1.15 || Math.abs(y) > 1.15 ? undefined : [0.5 + 0.5 * x, 0.5 - 0.5 * y];
};
/** where a sun or moon direction's disc sits in the frame, if it shows */
const discAt = (dir: [number, number, number], f: Frame): [number, number] | undefined =>
  stage.ground === 'Land' ? seen(dir, f) : dir[2] >= 0 ? undefined : [0.5 + 0.5 * dir[0], 0.5 - 0.5 * dir[1] * 1.6];
/** the moon's direction: opposite the sun's on its arc */
const moonWay = (way: [number, number, number]): [number, number, number] => [-way[0], -way[1], -way[2]];
/** a live scene's background goes on its frame, so the sun's disc (its own canvas, between) can sit behind the hills */
const paint = (s: Scene, css: string): void => {
  const live = LIVE.includes(s.canvas.id);
  (live && s.canvas.parentElement ? s.canvas.parentElement : s.canvas).style.background = css;
  const back = document.getElementById(`${s.canvas.id}-sun`);
  if (back) {
    const h = stage.ground === 'Land' ? HORIZON_AT : undefined;
    back.style.maskImage =
      h === undefined ? 'none' : `linear-gradient(180deg, #000 ${h * 100}%, transparent ${h * 100}%)`;
  }
};
/** The sun as a distant key light, aimed afresh every frame; its disc (see `sunDisc`) shows where the direction falls. */
export function sun(s: Scene): void {
  let last = 0.25;
  const aim = (phase: number) => {
    last = phase;
    const f = fixed(s);
    if (stage.ground === 'Land') {
      // Moving is the sun's one arc over a breath; Day, Dusk and Night hold it at a place in that arc
      const dir = sunWay(heldAt(stage.light) ?? phase);
      const h = heightOver(dir);
      const d = lightAt(h);
      // once the sun is down the moon, opposite it on the same arc, is the key light
      const m = moonAt(h);
      const key =
        d.direct > 0
          ? { direction: dir, strength: d.direct, colour: d.colour }
          : { direction: moonWay(dir), strength: m.direct, colour: m.colour };
      s.set({
        key,
        night: heightNight(h),
        ambient: d.ambient,
      });
      paint(s, hillsAt(h));
    } else {
      const r = referenceOf(stage.ground);
      s.set({
        key: { direction: f ?? sunWay(phase), strength: 1, colour: r.colour },
        night: r.night,
        ambient: r.ambient,
      });
      paint(s, groundOf(stage.ground));
    }
  };
  aim(0.25);
  if (LIVE.includes(s.canvas.id)) stage.aims.push(() => aim(last));
  if (reduced.matches) return;
  const tick = (t: number) => {
    aim(sunPhase(t));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
/** the phase of the sun's way a frame shows: held on Land at Day, Dusk or Night, else the moving sun's */
const heldNow = (f: Frame): number =>
  (stage.ground === 'Land' ? heldAt(stage.light) : undefined) ?? (f.still ? 0.25 : sunPhase(f.t));
const heightNight = (h: number): boolean => h < NIGHT_BELOW * 0.5;
/** The sun's disc: a glowing orb of constant size (it is far away) where the direction falls in the view, far behind the
 * thing so the thing hides it, and not drawn while the direction points from behind the camera. With a horizon the hills hide
 * it: it is not drawn once it has sunk to the horizon line. */
export function sunDisc(s: Scene, radius = 0.07, owner: Scene = s): void {
  s.add({
    at: (f) => {
      return { box: discAt(sunWay(heldNow(f)), f) ?? [0.5, 0.5] };
    },
    depth: -3,
    material: { glow: 1, colour: hex('#fff3c8') },
    drops: (f) => {
      if (fixed(owner)) return [];
      if (!discAt(sunWay(heldNow(f)), f)) return [];
      return [drop(0, 0, (size(f) * radius * 0.45) ** 2, {})];
    },
  });
  // the moon, a pale disc opposite the sun, on Land only; the hills hide it as they hide the sun
  s.add({
    at: (f) => {
      return { box: discAt(moonWay(sunWay(heldNow(f))), f) ?? [0.5, 0.5] };
    },
    depth: -3,
    material: { glow: 1, colour: hex(MOON_DISC) },
    drops: (f) => {
      if (stage.ground !== 'Land') return [];
      if (!discAt(moonWay(sunWay(heldNow(f))), f)) return [];
      return [drop(0, 0, (size(f) * radius * 0.4) ** 2, {})];
    },
  });
}

/** a live scene's sun disc on a canvas of its own under the scene: the frame's hills show over it (masked at the horizon line) */
function liveDisc(id: string): void {
  const main = document.getElementById(id) as HTMLCanvasElement;
  const frame = main.parentElement;
  if (!frame) return;
  frame.style.position = 'relative';
  const back = document.createElement('canvas');
  back.id = `${id}-sun`;
  back.setAttribute('aria-hidden', 'true');
  back.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;background:transparent';
  frame.insertBefore(back, main);
  main.style.position = 'relative';
  main.style.background = 'transparent';
  const owner = main as unknown as { id: string };
  plain(back.id, (b) => sunDisc(b, 0.07, { canvas: owner } as unknown as Scene), { ambient: 0.55 });
}

/** a live example of the home page: drawn by the library, with the one light that orbits it once a breath (`sun: false`: no
 * orbit and no disc, the light is the caller's). A page shows the examples it has a canvas for. */
export function demo(
  id: string,
  build: (s: Scene) => void,
  options?: Parameters<typeof plain>[2] & { sun?: boolean },
): Scene | undefined {
  if (!document.getElementById(id)) return undefined;
  const { sun: orbits = true, ...rest } = options ?? {};
  const made = plain(
    id,
    (s) => {
      build(s);
      if (!orbits) return;
      if (LIVE.includes(id)) liveDisc(id);
      else sunDisc(s);
      sun(s);
    },
    { ambient: 0.55, ...rest },
  );
  if (LIVE.includes(id)) stage.scenes.push(made);
  return made;
}
