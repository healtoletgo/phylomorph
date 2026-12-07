// The home page's live examples: each canvas is drawn by the ink library, gently moving (docs/phylomorph/index.html).
import {
  type Drop,
  type DropOptions,
  drop,
  type Frame,
  fromRadius,
  hex,
  INK_TRANSLUCENCY,
  type Material,
  type Scene,
  stroke,
} from '../ink/index.ts';
import './home-forms.ts';
import { branchInk } from './home-branch.ts';
import {
  breathe,
  breathing,
  COLOURINGS,
  circling,
  colouring,
  demo,
  gold,
  green,
  INK_GOLD,
  inkOf,
  looks,
  matterOf,
  parting,
  rainbow,
  stage,
} from './home-kit.ts';
import { BACKGROUNDS, type BackgroundChoice, LIGHTS, type LightChoice } from './lighting.ts';
import './home-hand.ts';
import { point, size } from './studies/study.ts';

const ball = (f: Frame, r: number, options: DropOptions = gold): Drop =>
  breathe(drop(f.w / 2, f.h / 2, (size(f) * r) ** 2, options), f);

// Every look, on every thing: a drop, from the pressed set
demo('g-live', (s) =>
  s.add({
    material: (f) => matterOf(f, 0, { colour: INK_GOLD }),
    drops: (f) => (looks.divided ? parting(f, branchInk(f)).drops : [ball(f, 0.2, inkOf())]),
  }),
);

// the row of buttons: each toggles one look for all three scenes
for (const b of document.querySelectorAll<HTMLButtonElement>('#every [data-look]')) {
  const key = b.dataset['look'] as keyof typeof looks;
  b.setAttribute('aria-pressed', String(looks[key]));
  b.addEventListener('click', () => {
    looks[key] = !looks[key];
    b.setAttribute('aria-pressed', String(looks[key]));
  });
}

// Matter and Form open small panels; Background and Light are menus. All apply to the three scenes at once.
const PANELS = [
  { btn: 'matter-btn', panel: 'matter-panel', name: 'Matter' },
  { btn: 'form-btn', panel: 'form-panel', name: 'Form' },
].map((p) => ({
  ...p,
  b: document.getElementById(p.btn) as HTMLButtonElement,
  p: document.getElementById(p.panel) as HTMLElement,
}));
const closeAll = (): void => {
  for (const x of PANELS) {
    x.p.hidden = true;
    x.b.setAttribute('aria-expanded', 'false');
  }
};
const labels = (): void => {
  for (const x of PANELS) {
    const on = [...x.p.querySelectorAll<HTMLElement>('[data-look]')].filter(
      (e) => e.getAttribute('aria-pressed') === 'true',
    ).length;
    x.b.textContent = `${x.name}${on ? ` · ${on}` : ''} ▾`;
  }
};
for (const x of PANELS) {
  x.b.addEventListener('click', () => {
    const open = x.p.hidden;
    closeAll();
    if (!open) return;
    x.p.hidden = false;
    x.p.style.left = `${x.b.offsetLeft - (x.b.parentElement?.scrollLeft ?? 0)}px`;
    x.b.setAttribute('aria-expanded', 'true');
  });
  x.p.addEventListener('click', labels);
}
document.addEventListener('click', (e) => {
  if (
    !(e.target instanceof Node) ||
    PANELS.some((x) => x.b.contains(e.target as Node) || x.p.contains(e.target as Node))
  )
    return;
  closeAll();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAll();
});
labels();

const fill = (id: string, list: readonly string[]): HTMLSelectElement => {
  const sel = document.getElementById(id) as HTMLSelectElement;
  for (const v of list) sel.add(new Option(v, v));
  return sel;
};
const colourPick = fill('colour-pick', COLOURINGS);
const colourWell = document.getElementById('colour-well') as HTMLInputElement;
const colourChanged = (): void => {
  colouring.mode = colourPick.value as (typeof COLOURINGS)[number];
  colouring.custom = hex(colourWell.value);
  colourWell.hidden = colouring.mode !== 'Custom';
  for (const s of stage.scenes) s.draw();
};
for (const e of [colourPick, colourWell]) e.addEventListener('input', colourChanged);
colourChanged();
const groundPick = fill('ground-pick', BACKGROUNDS);
const lightPick = fill('light-pick', []);
// Light's choices depend on the background; switching keeps Moving if it was chosen, else resets to the background's first
const listLights = (): void => {
  const was = lightPick.value;
  const list = LIGHTS[groundPick.value as BackgroundChoice];
  lightPick.replaceChildren(...list.map((v) => new Option(v, v)));
  lightPick.value = was === 'Moving' ? was : (list[0] ?? 'Moving');
};
const apply = (): void => {
  stage.light = lightPick.value as LightChoice;
  stage.ground = groundPick.value as BackgroundChoice;
  for (const aim of stage.aims) aim();
  for (const s of stage.scenes) s.draw();
};
listLights();
groundPick.addEventListener('change', () => {
  listLights();
  apply();
});
lightPick.addEventListener('change', apply);

// Every thing is matter: the same drop, one property breathing between none and full
const swatch = (
  id: string,
  material: (f: Frame, b: number) => Material,
  setup?: (s: Scene) => void,
  radius = 0.32,
): void => {
  demo(id, (s) => {
    s.add({
      material: (f) => ({ colour: green, ...material(f, breathing(f)) }),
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
swatch('m-translucency', (f, b) => ({ colour: rainbow(f), tint: rainbow(f, 0.5), translucency: b }), undefined, 0.26);
swatch('m-glow', (_f, b) => ({ glow: b }), undefined, 0.17);
swatch('m-outline', (_f, b) => ({ outline: b }));
swatch('m-sheen', (_f, b) => ({ sheen: b }));
swatch('m-relief', (_f, b) => ({ relief: b }));
swatch('m-pattern', (_f, b) => ({
  pattern: [{ source: 'rest', curve: 'band', at: 0.1, width: 0.032, period: 0.2, axis: 'colour', amount: 0.8 * b }],
}));
// thickness: ink's own translucency, so only its thin rim lets the orbiting light through
demo('m-thickness', (s) => {
  s.add({
    material: (f) => ({ colour: rainbow(f), tint: rainbow(f, 0.5), translucency: INK_TRANSLUCENCY }),
    drops: (f) => [breathe(drop(f.w / 2, f.h / 2, (size(f) * 0.36) ** 2, {}), f)],
  });
  circling(s);
});
