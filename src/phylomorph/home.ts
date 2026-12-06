// The home page's live examples: each canvas is drawn by the ink library, gently moving (docs/phylomorph/index.html).
import {
  type Drop,
  type DropOptions,
  drop,
  type Frame,
  fromRadius,
  hex,
  type Material,
  type Scene,
  stroke,
} from '../ink/index.ts';
import './home-forms.ts';
import { breathe, breathing, circling, crossing, gold, green, parting, rainbow, sunBehind } from './home-kit.ts';
import { demo, point, size } from './studies/study.ts';

const ball = (f: Frame, r: number, options: DropOptions = gold): Drop =>
  breathe(drop(f.w / 2, f.h / 2, (size(f) * r) ** 2, options), f);

// Every look, on every thing: a drop
demo('g-plain', (s) =>
  s.add({
    material: (f) => ({ colour: rainbow(f), glow: 0, lit: 0 }),
    drops: (f) => [ball(f, 0.2, {})],
  }),
);

demo('g-glow', (s) =>
  s.add({
    material: (f) => ({ colour: rainbow(f), lit: 0, glow: 0.3 + 0.7 * breathing(f) }),
    drops: (f) => [ball(f, 0.2, {})],
  }),
);

demo('g-lit', (s) => {
  sunBehind(s, crossing());
  s.add({
    depth: 0,
    material: (f) => ({ colour: rainbow(f), tint: rainbow(f, 0.5), lit: 0, translucency: 1 }),
    drops: (f) => [ball(f, 0.24, {})],
  });
});

demo('g-shade', (s) => {
  s.add({ material: (f) => ({ colour: rainbow(f), lit: 1 }), drops: (f) => [ball(f, 0.26, {})] });
  circling(s);
});

demo('g-parts', (s) =>
  s.add({
    material: (f) => ({ colour: rainbow(f), lit: 0, glow: 0 }),
    drops: (f) => parting(f).drops,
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
      material: (f) => ({ colour: green, lit: 0, ...material(f, breathing(f)) }),
      drops: (f) => [breathe(drop(f.w / 2, f.h / 2, (size(f) * radius) ** 2, {}), f)],
    });
    setup?.(s);
  });
};
swatch('m-colour', (f) => ({ colour: rainbow(f) }));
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
    material: (f) => ({ colour: green, opacity: 1 - 0.85 * breathing(f) }),
    drops: (f) => [breathe(drop(f.w / 2, f.h / 2, (size(f) * 0.32) ** 2, {}), f)],
  });
});
swatch(
  'm-translucency',
  (f, b) => ({ colour: rainbow(f), tint: rainbow(f, 0.5), translucency: b }),
  (s) => sunBehind(s, crossing()),
  0.26,
);
swatch('m-glow', (_f, b) => ({ glow: b }), undefined, 0.17);
swatch('m-outline', (_f, b) => ({ outline: b }));
swatch(
  'm-lit',
  (_f, b) => ({ lit: b }),
  (s) => circling(s),
);
