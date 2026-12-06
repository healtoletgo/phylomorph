// The home page's live examples: each canvas is drawn by the ink library, gently moving (docs/phylomorph/index.html).
import {
  coloursOf,
  type Drop,
  type DropOptions,
  divide,
  drop,
  easeIO,
  type Frame,
  fromRadius,
  gather,
  hex,
  type Material,
  palettes,
  type Rgb,
  type Scene,
  stroke,
  TAU,
} from '../ink/index.ts';
import { demo, phase, point, pulse, reduced, size } from './studies/study.ts';

const gold = { warmth: 0.85 };
const breath = (f: Frame, ms = 6000): number => (f.still ? 0.6 : pulse(f, ms));
const ball = (f: Frame, r: number, options: DropOptions = gold): Drop =>
  drop(f.w / 2, f.h / 2, (size(f) * r) ** 2, options);
const green = hex('#8fb07c');

function light(s: Scene, at: (f: Frame) => [number, number], radius: number, strength: number, depth: number): void {
  s.add({
    at: (f) => ({ box: [at(f)[0], at(f)[1]] }),
    depth,
    light: (f) => ({ radius: size(f) * radius, strength }),
  });
}

function circling(s: Scene, ms: number): void {
  const aim = (t: number) => {
    const a = TAU * ((t % ms) / ms);
    s.set({ key: { direction: [Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.5] } });
  };
  aim(0);
  if (reduced.matches) return;
  const tick = (t: number) => {
    aim(t);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Every look, on every thing: a drop
demo('g-glow', (s) =>
  s.add({
    material: (f) => ({ glow: 0.15 + 0.75 * breath(f) }),
    drops: (f) => [ball(f, 0.2 + 0.03 * breath(f))],
  }),
);

demo('g-lit', (s) => {
  const sun = (f: Frame) => (f.still ? 0.5 : 0.12 + 0.76 * easeIO(pulse(f, 9000)));
  s.add({
    at: (f) => ({ box: [sun(f), 0.5] }),
    depth: -1,
    material: { glow: 1, colour: hex('#fff3c8') },
    drops: (f) => [drop(0, 0, (size(f) * 0.07) ** 2, {})],
  });
  light(s, (f) => [sun(f), 0.5], 0.6, 1, -1);
  s.add({ depth: 0, material: { colour: green, translucency: 1 }, drops: (f) => [ball(f, 0.24, {})] });
});

demo('g-shade', (s) => {
  s.add({ material: { colour: green, lit: 1 }, drops: (f) => [ball(f, 0.26, {})] });
  circling(s, 8000);
});

demo('g-parts', (s) =>
  s.add({
    drops: (f) => {
      const k = f.still ? 0.5 : phase(f, 8000);
      const centre = point(f, 0.5, 0.5);
      const reach = size(f) * 0.19;
      const spot = (i: number, u: number): [number, number] => {
        const a = (TAU * i) / 5 + 0.3;
        return [centre[0] + Math.sin(a) * reach * u, centre[1] - Math.cos(a) * reach * u];
      };
      const whole = ball(f, 0.2);
      const out = (u: number) => Array.from({ length: 5 }, (_, i) => spot(i, u));
      const beads = (u: number) => divide(whole, out(u), 1, f);
      if (k < 0.1) return [whole];
      if (k < 0.5) return beads(0.05 + 0.95 * easeIO((k - 0.1) / 0.4));
      if (k < 0.6) return beads(1);
      if (k < 0.95) return gather(beads(1), centre, easeIO((k - 0.6) / 0.35), f);
      return [whole];
    },
  }),
);

// Every thing is matter: the same drop, one property breathing between none and full
const swatch = (
  id: string,
  material: (f: Frame, b: number) => Material,
  setup?: (s: Scene) => void,
  radius = 0.32,
): void => {
  demo(id, (s) => {
    s.add({
      material: (f) => ({ colour: green, ...material(f, breath(f, 5000)) }),
      drops: (f) => [drop(f.w / 2, f.h / 2, (size(f) * radius) ** 2, {})],
    });
    setup?.(s);
  });
};
const stops: Rgb[] = [palettes.gilded, palettes.water, palettes.ember].map((p) => coloursOf(p, true).gold);
swatch('m-colour', (f) => {
  const u = f.still ? 0 : (f.t % 12000) / 12000;
  const i = Math.floor(u * stops.length);
  const a = stops[i] as Rgb;
  const b = stops[(i + 1) % stops.length] as Rgb;
  const k = u * stops.length - i;
  return { colour: a.map((v, j) => Math.round(v + ((b[j] as number) - v) * k)) as unknown as Rgb };
});
demo('m-opacity', (s) => {
  s.add({
    depth: -1,
    material: { colour: hex('#ece7db') },
    drops: (f) =>
      stroke(
        [point(f, 0.12, 0.5), point(f, 0.88, 0.5)],
        fromRadius(() => size(f) * 0.07),
      ),
  });
  s.add({
    material: (f) => ({ colour: green, opacity: 1 - 0.85 * breath(f, 5000) }),
    drops: (f) => [drop(f.w / 2, f.h / 2, (size(f) * 0.32) ** 2, {})],
  });
});
swatch(
  'm-translucency',
  (_f, b) => ({ translucency: b }),
  (s) => {
    const sun = (f: Frame) => (f.still ? 0.5 : 0.15 + 0.7 * easeIO(pulse(f, 5000)));
    s.add({
      at: (f) => ({ box: [sun(f), 0.5] }),
      depth: -1,
      material: { glow: 1, colour: hex('#fff3c8') },
      drops: (f) => [drop(0, 0, (size(f) * 0.1) ** 2, {})],
    });
    light(s, (f) => [sun(f), 0.5], 0.7, 1, -1);
  },
  0.26,
);
swatch('m-glow', (_f, b) => ({ glow: b }), undefined, 0.17);
swatch('m-outline', (_f, b) => ({ outline: b }));
swatch(
  'm-lit',
  (_f, b) => ({ lit: b }),
  (s) => circling(s, 6000),
);
