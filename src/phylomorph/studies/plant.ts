import {
  bloom,
  type Drop,
  drop,
  type Frame,
  fromRadius,
  hash01,
  hex,
  INK_TRANSLUCENCY,
  lay,
  noise,
  type Point,
  palettes,
  type Rgb,
  type Scene,
  stroke,
  TAU,
} from '../../ink/index.ts';
import { record, SHOPS } from '../growth.ts';
import { airAt, branch, flower, grass, land, plume, ridge } from '../nature.ts';
import { at, mixC, type Part, type Pt, partNo, spine, leaf as studyLeaf, twig } from '../plants.ts';
import { css, skyNow } from '../sky.ts';
import { backdrop, grown, SUN } from './grown.ts';
import { canvas, choice, demo, point, press, pulse, size, slider } from './study.ts';

const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const green = hex('#54754b');
const young = hex('#9eba65');
const straw = hex('#bda767');
const wood = hex('#695342');
const groundInk = hex('#394832');
const plantNumber = 4217;
const clamp = (n: number): number => Math.min(1, Math.max(0, n));
const start = performance.now();
let time = 0.39;
let growth = 0.84;
let sun = 0.64;
let back = true;
let wind = 0.5;
let airKind: 'gusts' | 'steady' | 'breath' = 'gusts';
let seedKind: 'plume' | 'foxtail' | 'wheat' = 'plume';
let leafKind: 'oval' | 'lance' | 'toothed' = 'oval';
let branchKind: 'broadleaf' | 'conifer' = 'broadleaf';
const noWind = () => 0;

function air(f: Frame, x: number, delay = 0): number {
  if (airKind === 'steady' || f.still) return wind * 0.5;
  if (airKind === 'breath') return wind * Math.sin(((f.t - delay * 1000) / 8000) * TAU);
  return airAt({ wind, out: 0.2, t: f.t }, x, f.w, delay);
}

function light(
  s: Scene,
  place: () => Point,
  strength: (f: Frame) => number,
  radius: number,
  depth: () => number,
): void {
  s.add({ at: () => ({ box: place() }), depth, light: (f) => ({ radius: size(f) * radius, strength: strength(f) }) });
}

const sky = el('sky');
const orbit = (t: number): Point => [0.5 - Math.cos(TAU * t) * 0.39, 0.62 - Math.abs(Math.sin(TAU * t)) * 0.46];
const high = () => (time < 0.5 ? orbit(time)[1] : 0.72);
function paint(): void {
  const colour = skyNow(high());
  sky.style.background = `linear-gradient(${css(colour.top)}, ${css(colour.horizon)} 74%)`;
  const p = palettes.gilded;
  landscape.set({
    night: time > 0.5,
    palette: { ...p, day: { ...p.day, ground: colour.horizon }, night: { ...p.night, ground: colour.horizon } },
  });
}
const landscape = demo('landscape-view', (s) => {
  for (let i = 2; i >= 0; i--) {
    s.add({
      depth: -0.34 - i * 0.92,
      material: () => ({ colour: skyNow(high()).hills[2 - i] ?? groundInk, translucency: INK_TRANSLUCENCY }),
      drops: (f) => {
        const rise = 0.1 + (f.still ? 0 : pulse(f, 8000) * (0.014 - i * 0.004));
        return land(ridge(plantNumber, i, f.w, f.h * (0.9 - i * 0.14), f.h * rise), f.w, f.h);
      },
    });
  }
  s.add({
    depth: -3,
    material: { opacity: 0.5, translucency: INK_TRANSLUCENCY },
    drops: (f) =>
      Array.from({ length: 24 }, (_, i) => {
        const [x, y] = orbit((i + 0.5) / 48);
        return drop(x * f.w, y * f.h, (size(f) * 0.0047) ** 2, { warmth: 0.6 });
      }),
  });
  s.add({
    depth: -3.8,
    material: () => ({
      colour: time < 0.5 ? hex('#f8bc63') : hex('#e2e6ce'),
      glow: 0.7,
      translucency: INK_TRANSLUCENCY,
    }),
    drops: (f) => {
      const [x, y] = orbit(time);
      const r = size(f) * 0.064;
      if (time < 0.5) return [drop(x * f.w, y * f.h, r * r, { warmth: 0.44 })];
      const crescent: Drop[] = [];
      for (let i = 0; i < 48; i++) {
        const a = Math.PI * (0.26 + (i / 48) * 1.25);
        const width = r * 0.28 * Math.sin((Math.PI * (i + 1)) / 49);
        crescent.push(drop(x * f.w + Math.cos(a) * r, y * f.h + Math.sin(a) * r, width * width));
      }
      return crescent;
    },
  });
  s.add({
    depth: -4,
    material: { glow: 0.25, translucency: INK_TRANSLUCENCY },
    drops: (f) =>
      time < 0.5
        ? []
        : Array.from({ length: 50 }, (_, i) => {
            const q = plantNumber + i * 404;
            const strength = f.still ? 0.6 : 0.24 + 0.6 * noise(q, i, f.t, 2400);
            return drop(f.w * hash01(q), f.h * 0.59 * hash01(q + 1), (size(f) * (0.002 + 0.004 * hash01(q + 2))) ** 2, {
              weight: strength,
            });
          }),
  });
  light(
    s,
    () => orbit(time),
    () => (time < 0.5 ? 0.55 : 0.37),
    0.58,
    () => -3.7,
  );
  s.add({
    depth: -3.65,
    at: () => ({ box: orbit(time) }),
    light: (f) => bloom(drop(0, 0, (size(f) * 0.11) ** 2), (time * 4) % 1, f),
  });
});
paint();

function controls(
  range: string,
  button: string,
  period: number,
  read: () => number,
  write: (v: number) => void,
  running: string,
  idle: string,
  loop: boolean,
): void {
  let task = 0;
  const set = (v: number): void => {
    (el(range) as HTMLInputElement).valueAsNumber = v;
    write(v);
  };
  const stop = (): void => {
    cancelAnimationFrame(task);
    task = 0;
    el(button).textContent = idle;
    el(button).setAttribute('aria-pressed', 'false');
  };
  slider(range, (v) => {
    stop();
    set(v);
  });
  press(button, () => {
    if (task) {
      stop();
      return;
    }
    const when = performance.now() - (read() === 1 ? 0 : read()) * period;
    const step = (now: number): void => {
      const v = (now - when) / period;
      set(loop ? v % 1 : Math.min(1, v));
      if (loop || v < 1) task = requestAnimationFrame(step);
      else stop();
    };
    el(button).textContent = running;
    el(button).setAttribute('aria-pressed', 'true');
    task = requestAnimationFrame(step);
  });
}
controls(
  'land-time',
  'land-play',
  26000,
  () => time,
  (v) => {
    time = v;
    paint();
  },
  'Pause',
  'Play',
  true,
);

// Light through a leaf: the vegetation study's view, its rules carried over (plants.ts) and drawn through the ink core.
// The sun is ahead of you, behind the leaves; it is where the study put it, and the slider moves it across.
const DAY = { top: hex('#4a84c4'), hor: hex('#d2e4ee'), sun: hex('#fff3d4'), amb: 0.6, lit: 1.08, ink: hex('#141c10') };
const heroLeaf = (shape: string) => {
  const parts = (w: number, h: number) => {
    const M = Math.min(w, h);
    const TW = spine(w * 1.02, M * 0.12, w * 0.3, 10, (s) => Math.PI - 0.3 + 0.35 * s * s);
    const q1 = at(TW, 0.45);
    const q2 = at(TW, 0.75);
    const q3 = TW[TW.length - 1] as Pt;
    return [
      ...studyLeaf(q1.x, q1.y, Math.PI * 0.62, {
        len: M * 0.33,
        shape,
        z: 0.78,
        droop: 0.35,
        pet: M * 0.03,
        petW: 1.1,
        n: partNo(4127, 'leaf:1'),
      }),
      ...studyLeaf(q2.x, q2.y, Math.PI * 0.42, {
        len: M * 0.27,
        shape,
        z: 0.82,
        droop: 0.3,
        pet: M * 0.025,
        petW: 1.1,
        n: partNo(4127, 'leaf:2'),
      }),
      ...twig(TW, M, 0.9),
      ...studyLeaf(q3.x, q3.y, Math.PI * 0.78, {
        len: M * 0.46,
        shape,
        z: 0.96,
        droop: 0.28,
        pet: M * 0.035,
        petW: 1.4,
        n: partNo(4127, 'leaf:3'),
      }),
    ];
  };
  return parts;
};
const sunlight = demo(
  'backlight',
  (s) => {
    const canvasEl = s.canvas;
    canvasEl.style.background = `linear-gradient(rgb(${DAY.top.join(' ')}), rgb(${DAY.hor.join(' ')}) 80%)`;
    const p = palettes.gilded;
    s.set({
      night: false,
      palette: { ...p, day: { ...p.day, ground: DAY.hor, light: DAY.sun, ink: DAY.ink } },
    });
    // the sun: its disc, and its light, behind everything
    s.add({
      depth: -2.2,
      material: { colour: DAY.sun, glow: 0.9, translucency: INK_TRANSLUCENCY },
      drops: (f) => [drop(f.w * sun, f.h * 0.34, (size(f) * 0.026 + 2) ** 2, { warmth: 0.8 })],
    });
    s.add({
      at: () => ({ box: [sun, 0.34] }),
      depth: () => (back ? -2 : 3),
      light: (f) => ({ radius: 0.55 * Math.max(f.w, f.h), strength: 1 }),
    });
    // the study's horizon: two pale hills in haze, and the ground, with a far row of grass along it
    const HILL = [hex('#a6bdb0'), hex('#86a37e')];
    for (let i = 0; i < 2; i++)
      s.add({
        depth: -1.6 + i * 0.5,
        material: { colour: HILL[i] as Rgb, opacity: 0.8, translucency: INK_TRANSLUCENCY },
        drops: (f) => land(ridge(4127, i + 7, f.w, f.h * (0.75 + i * 0.03), f.h * (0.05 - i * 0.02)), f.w, f.h),
      });
    s.add({
      depth: 0,
      material: { colour: hex('#4f6a3a'), translucency: INK_TRANSLUCENCY },
      drops: (f) => land(() => f.h * 0.8, f.w, f.h),
    });
    s.add({
      depth: -0.7,
      material: { colour: hex('#6f8a68'), opacity: 0.75, translucency: 0.6 },
      drops: (f) =>
        Array.from({ length: 11 }, (_, i) =>
          grass(
            4127,
            `far:${i}`,
            [f.w * (0.08 + i * 0.087 + 0.02 * Math.sin(i * 7)), f.h * 0.81],
            size(f) * 0.09,
            5,
            noWind,
          ),
        ).flat(),
    });
    s.add({
      depth: 0.6,
      material: { colour: hex('#5b7a45'), translucency: 0.7 },
      drops: (f) => [
        ...grass(4127, 'near:l', [f.w * 0.17, f.h * 1.0], size(f) * 0.5, 9, noWind),
        ...grass(4127, 'near:r', [f.w * 0.87, f.h * 1.0], size(f) * 0.5, 7, noWind),
      ],
    });
    s.add({
      depth: 0.7,
      material: { colour: straw, translucency: 1, opacity: 0.85 },
      drops: (f) => [
        ...plume(4127, 'hero:1', [f.w * 0.88, f.h * 1.02], size(f) * 0.62, noWind),
        ...plume(4127, 'hero:2', [f.w * 0.9, f.h * 1.02], size(f) * 0.55, noWind),
      ],
    });
    // the leaves, each part a thing of its own material: tissue lets light through, veins are drawn on it
    const skyBlue = [DAY.top[0] / 255, DAY.top[1] / 255, DAY.top[2] / 255];
    const front = (c: readonly number[]): Rgb =>
      [0, 1, 2].map((i) =>
        Math.min(255, (c[i] ?? 0) * DAY.amb * (1 + ((skyBlue[i] ?? 1) - 1) * 0.22)),
      ) as unknown as Rgb;
    let kept: { k: string; v: Part[] } | null = null;
    const partsAt = (f: Frame): Part[] => {
      const k = `${f.w}x${f.h}|${leafKind}`;
      if (!kept || kept.k !== k) kept = { k, v: heroLeaf(leafKind)(f.w, f.h) };
      return kept.v;
    };
    for (let i = 0; i < 72; i++)
      s.add({
        depth: (f) => partsAt(f)[i]?.z ?? 0,
        material: (f) => {
          const pt = partsAt(f)[i];
          if (!pt) return {};
          const T: Rgb = [pt.T[0] * 255, pt.T[1] * 255, pt.T[2] * 255];
          if (pt.kind === 'tissue') return { colour: front(pt.colour), merge: 0, translucency: pt.through, tint: T };
          // veins: darker than the glowing tissue against the sun behind (the study's ink at .45)
          return {
            colour: front(mixC(pt.colour, DAY.ink, 0.45)),
            merge: 0,
            translucency: 0.05,
            opacity: pt.kind === 'midrib' ? 0.45 : 0.3,
          };
        },
        drops: (f) => {
          const pt = partsAt(f)[i];
          return pt
            ? stroke(pt.path, {
                left: pt.right,
                right: pt.left,
                ...(pt.section ? { crossSection: pt.section } : {}),
              })
            : [];
        },
      });
  },
  { live: false },
);
slider('light-place', (v) => {
  sun = v;
  sunlight.draw();
});
choice<'front' | 'back'>('light-side', (v) => {
  back = v === 'back';
  sunlight.draw();
});

// Growing from nothing: the vegetation study's six workshops, their growth rules carried over verbatim (growth.ts).
// The page's one Growth slider is how far through each workshop's own growing time it is.
const garden = [
  ['grass-seeds', 'Grass tuft to seed heads', 'grass'],
  ['seedling', 'Seedling from a seed', 'seedling'],
  ['shrub', 'Branching plant', 'shrub'],
  ['spring', 'A branch in spring', 'branch'],
  ['flower', 'A flower opens', 'flower'],
  ['seedhead', 'A seed head ripens', 'head'],
] as const;
const growers: Scene[] = [];
garden.forEach(([key, label, shopId], index) => {
  canvas(el('growth-grid'), key, label);
  const shop = SHOPS.find((x) => x.id === shopId) as (typeof SHOPS)[number];
  const no = 4127 + index * 11;
  const params = (): Record<string, unknown> => {
    const p: Record<string, unknown> = { ...shop.params };
    if (shopId === 'head') p['kind'] = seedKind;
    if ('shape' in p) p['shape'] = leafKind;
    if (shopId === 'branch') p['type'] = branchKind === 'conifer' ? 'conifer' : 'deciduous';
    return p;
  };
  growers.push(
    demo(
      key,
      (s) => {
        backdrop(s, shop.ground, Boolean((shop as { soil?: boolean }).soil));
        grown(s, (f) =>
          record((E: unknown) => shop.draw(E, f.w, f.h, growth * shop.dur, params(), no), f.w * SUN.u, f.w),
        );
      },
      { live: false },
    ),
  );
});
const redrawGrowth = (): void => {
  for (const s of growers) s.draw();
};
controls(
  'growth',
  'grow-play',
  12000,
  () => growth,
  (v) => {
    growth = v;
    redrawGrowth();
  },
  'Pause growth',
  'Play growth',
  false,
);
choice<typeof seedKind>('seed-kind', (v) => {
  seedKind = v;
  redrawGrowth();
});
choice<typeof leafKind>('leaf-kind', (v) => {
  leafKind = v;
  redrawGrowth();
});
choice<typeof branchKind>('branch-kind', (v) => {
  branchKind = v;
  redrawGrowth();
});

demo(
  'air-view',
  (s) => {
    light(
      s,
      () => [0.75, 0.13],
      () => 0.68,
      0.88,
      () => -1.1,
    );
    const b = (f: Frame) =>
      branch(plantNumber, 'wind', point(f, 0, 0.16), 0.15, Math.min(f.w * 0.54, size(f) * 1.16), (lag) =>
        air(f, 0, lag + 0.45),
      );
    s.add({ material: { colour: wood, translucency: INK_TRANSLUCENCY }, drops: (f) => b(f).wood });
    s.add({ depth: 0.1, material: { colour: young, translucency: 0.85 }, drops: (f) => b(f).leaves });
    for (let i = 0; i < 3; i++) {
      const x = 0.13 + 0.21 * i;
      s.add({
        depth: i * 0.1,
        material: { colour: green, translucency: 0.7 },
        drops: (f) =>
          grass(plantNumber, String(i), point(f, x, 0.97), size(f) * (0.44 - i * 0.05), 11, (lag) =>
            air(f, f.w * x, lag),
          ),
      });
    }
    s.add({
      depth: 0.4,
      material: { colour: straw, translucency: 1 },
      drops: (f) =>
        plume(plantNumber, 'wind', point(f, 0.87, 0.95), size(f) * 0.78, (lag) => air(f, f.w * 0.87, lag + 0.25)),
    });
    const bloomForm = (f: Frame) =>
      flower(plantNumber, point(f, 0.66, 0.9), size(f) * 0.65, (lag) => air(f, f.w * 0.66, lag), 0.7);
    s.add({
      depth: 0.41,
      material: { colour: green, translucency: 0.8 },
      drops: (f) => {
        const p = bloomForm(f);
        return [...p.stem, ...p.leaves];
      },
    });
    s.add({
      depth: 0.42,
      material: { colour: hex('#de9b56'), translucency: 1 },
      drops: (f) => bloomForm(f).petals,
    });
  },
  { clock: () => performance.now() - start },
);
slider('wind', (v) => {
  wind = v;
});
choice<typeof airKind>('air-kind', (v) => {
  airKind = v;
});
demo(
  'trace',
  (s) => {
    const lines = ['#9aa39a', '#84a863', '#cfaa5e', '#c58f72'];
    for (let i = 0; i < lines.length; i++) {
      s.add({
        material: { colour: hex(lines[i] ?? '#aaaaaa'), translucency: INK_TRANSLUCENCY },
        drops: (f) => {
          const path = Array.from({ length: 32 }, (_, j): Point => {
            const x = j / 31;
            const q = { ...f, t: f.t - (1 - x) * 4000 };
            return [f.w * x, f.h * (0.18 + 0.21 * i - 0.14 * air(q, f.w * x, i * 0.27))];
          });
          return stroke(
            path,
            fromRadius(() => Math.max(0.55, size(f) * 0.004)),
          );
        },
      });
    }
  },
  { clock: () => performance.now() - start },
);

let selected = -1;
let born = -Infinity;
const labels = ['sit', 'breathe', 'listen'];
const flowers = demo('choices', (s) => {
  function tip(f: Frame, i: number): Point {
    const offset = f.still ? 0 : Math.sin(f.t / 1800) * 0.012;
    return point(f, 0.5 + (i - 1) * 0.22 + offset, i === 1 ? 0.28 : 0.47);
  }
  s.add({
    material: { colour: green, translucency: INK_TRANSLUCENCY },
    drops: (f) => {
      const root = point(f, 0.5, 0.97);
      const base = point(f, 0.5, 0.61);
      return [
        ...stroke(
          [root, base],
          fromRadius(() => size(f) * 0.014),
        ),
        ...labels.flatMap((_, i) =>
          stroke(
            [base, tip(f, i)],
            fromRadius(() => size(f) * 0.009),
          ),
        ),
      ];
    },
  });
  labels.forEach((id, i) => {
    const t = s.add({
      depth: 1,
      material: { colour: hex(['#657347', '#7a6036', '#805448'][i] ?? '#657347'), translucency: 0.68 },
      drops: (f) => {
        const p = tip(f, i);
        const u = size(f) * (selected === i ? 0.16 : 0.14);
        return [
          drop(p[0], p[1], u * u, { warmth: 0.16 }),
          ...stroke(
            [
              [p[0] - u * 0.6, p[1]],
              [p[0] + u * 0.6, p[1]],
            ],
            fromRadius(() => u * 0.4),
            { warmth: 0.17 },
          ),
        ];
      },
    });
    const btn = el(id);
    btn.setAttribute('aria-pressed', 'false');
    s.sit(btn, t, { box: [0.5, 0.5] });
    press(id, () => {
      selected = i;
      born = performance.now();
      labels.forEach((key, j) => {
        el(key).setAttribute('aria-pressed', String(i === j));
      });
      el('choice-status').textContent = `${btn.textContent} opened`;
      s.draw();
    });
  });
  s.add({
    depth: 0.9,
    material: { colour: hex('#d8aa64'), glow: 0.48, translucency: INK_TRANSLUCENCY },
    drops: (f) => {
      if (selected < 0) return [];
      const p = tip(f, selected);
      const u = size(f);
      const k = f.still ? 1 : clamp((performance.now() - born) / 1200);
      const root: Point = [p[0] + u * 0.19, p[1] - u * 0.023];
      const b = flower(plantNumber, root, u * 0.43, noWind, k, k);
      return [
        ...lay(
          stroke(
            [p, root],
            fromRadius(() => u * 0.008),
          ),
          k,
        ),
        ...b.stem,
        ...b.leaves,
        ...b.petals,
      ];
    },
  });
  light(
    s,
    () => [0.64, 0.1],
    () => 0.6,
    0.76,
    () => 3,
  );
});
press('choice-back', () => {
  selected = -1;
  for (const id of labels) el(id).setAttribute('aria-pressed', 'false');
  el('choice-status').textContent = 'Choose a petal';
  flowers.draw();
});
