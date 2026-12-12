// The sheet of /water2/: the scene picker at the top of its first page, the sky and the water's settings, the lists of courses and water features, and the page of one thing, made from a
// schema of language.ts's own numbers (`num`, `metres`) rather than written row by row. What a page changes it changes in the scene (the course's own values, the item's numbers) and says so.

import { type Course, metres, type Num, num } from '../terrain/language.ts';
import { openPresets, presetRow } from '../terrain/picker.ts';
import { note } from '../terrain/problems.ts';
import type { createShell } from '../terrain/shell.ts';
import { para } from '../terrain/shell.ts';
import { WEATHER_PRESETS } from '../terrain/skystate.ts';
import { chip, el, lit, row, slider } from '../terrain/ui.ts';
import {
  isVortex,
  VORTEX_DISC,
  WATER_PRESET_IDS,
  WATER_PRESETS,
  type WaterItem,
  waterPresetOf,
} from '../water/features.ts';
import { DOMAIN } from '../water/glsl.ts';
import { removeThing } from './add.ts';
import type { createPick, What } from './pick.ts';
import { carriedOf, type Scene, type Sea, SWELL, TIDE } from './scene.ts';
import { SCENE_DEFS } from './scenes.ts';
import { isBreakwater, type Thing } from './shape.ts';

export type Ctx = {
  shell: ReturnType<typeof createShell>;
  pick: ReturnType<typeof createPick>;
  scene: () => Scene;
  changed: (parts: string[], what?: What) => void;
  /** open a scene of the picker: replaces the scene and frames the camera on it */
  openScene: (id: string) => void;
  /** the Still the water button */
  still: () => void;
  skyName: () => 'Clear' | 'Clouds' | 'Night';
  setSky: (id: string) => void;
};

/** a row of a thing's page: a language.ts number, how it is read from the thing and written to it, and what it makes anew (`land`: the bed, the current) */
type Param = { num: Num; get: () => number; set: (v: number) => void; show?: (v: number) => string; land?: boolean };
const RADIUS_TOP = DOMAIN / 2;
const showOf = (n: Num) => (v: number) =>
  n.length ? `${v.toFixed(v < 10 ? 2 : 1)} m` : v.toFixed(n.step < 0.1 ? 2 : 1);

/** the numbers of a course (a pool has its bed only); a bed's width and depth are one number, or the two ends of the course */
function courseParams(c: Course): Param[] {
  const pair = (k: 'width' | 'depth', dflt: number): [number, number] => {
    const v = c[k];
    return v === undefined ? [dflt, dflt] : typeof v === 'number' ? [v, v] : [v[0], v[1]];
  };
  const put = (k: 'width' | 'depth', dflt: number, i: 0 | 1, v: number) => {
    const p = pair(k, dflt);
    p[i] = v;
    c[k] = p[0] === p[1] ? p[0] : p;
  };
  const pool = c.points.length === 1;
  const own = <K extends 'slope' | 'flow' | 'amplitude' | 'scale'>(k: K, dflt: number) => ({
    get: () => c[k] ?? dflt,
    set: (v: number) => {
      c[k] = v;
    },
  });
  return [
    {
      num: metres('width', pool ? 'Width (m)' : 'Width, first end (m)', 6, 1, 40, 0.5),
      get: () => pair('width', 6)[0],
      set: (v) => put('width', 6, 0, v),
      land: true,
    },
    ...(pool
      ? []
      : [
          {
            num: metres('widthEnd', 'Width, last end (m)', 6, 1, 40, 0.5),
            get: () => pair('width', 6)[1],
            set: (v: number) => put('width', 6, 1, v),
            land: true,
          },
        ]),
    {
      num: metres('depth', pool ? 'Depth (m)' : 'Depth, first end (m)', 1.5, 0.2, 4, 0.1),
      get: () => pair('depth', 1.5)[0],
      set: (v) => put('depth', 1.5, 0, v),
      land: true,
    },
    ...(pool
      ? []
      : [
          {
            num: metres('depthEnd', 'Depth, last end (m)', 1.5, 0.2, 4, 0.1),
            get: () => pair('depth', 1.5)[1],
            set: (v: number) => put('depth', 1.5, 1, v),
            land: true,
          },
        ]),
    { num: num('slope', 'Bank slope (degrees)', 40, 3, 89, 1), ...own('slope', 40), land: true },
    ...(pool
      ? []
      : [
          { num: num('flow', 'Adds at its first end (m3/s)', 0, 0, 40, 0.5), ...own('flow', 0), land: true },
          { num: metres('amplitude', 'Wander (m)', 0, 0, 6, 0.1), ...own('amplitude', 0), land: true },
          { num: metres('scale', 'scale (m)', 30, 5, 80, 1), ...own('scale', 30), land: true },
        ]),
  ];
}

/** the numbers of a breakwater: a curve with a width, raising the land by its height; its sides' slope */
function breakwaterParams(c: Course): Param[] {
  return [
    {
      num: metres('width', 'Width (m)', 3, 1, 20, 0.5),
      get: () => (typeof c.width === 'number' ? c.width : (c.width?.[0] ?? 3)),
      set: (v) => {
        c.width = v;
      },
      land: true,
    },
    {
      num: metres('height', 'Height (m)', 4, 0.5, 8, 0.1),
      get: () => -(typeof c.depth === 'number' ? c.depth : (c.depth?.[0] ?? -4)),
      set: (v) => {
        c.depth = -v;
      },
      land: true,
    },
    {
      num: num('slope', 'Side slope (degrees)', 70, 3, 89, 1),
      get: () => c.slope ?? 70,
      set: (v) => {
        c.slope = v;
      },
      land: true,
    },
  ];
}
/** the numbers of the sea: its depth and beach slope (the land), its tide and its swell (the water); the coast's places are its grips */
function seaParams(sea: Sea): Param[] {
  const own = (k: keyof typeof SEA_KEYS, n: Num, land = false): Param => ({
    num: n,
    get: () => sea[k],
    set: (v) => {
      sea[k] = v;
    },
    ...(land ? { land: true } : {}),
  });
  return [
    own('depth', metres('depth', 'Depth (m below the coast)', 3, 0.5, 8, 0.1), true),
    own('slope', num('slope', 'Beach slope (degrees)', 10, 2, 40, 1), true),
    own('tideRange', metres('tideRange', 'Tide range (m)', 0, TIDE.range[0], TIDE.range[1], 0.05)),
    own('tidePeriod', num('tidePeriod', 'Tide period (s)', 30, TIDE.period[0], TIDE.period[1], 1)),
    own('swellHeight', metres('swellHeight', 'Swell height (m)', 0, SWELL.height[0], SWELL.height[1], 0.05)),
    own('swellPeriod', num('swellPeriod', 'Swell period (s)', 6, SWELL.period[0], SWELL.period[1], 0.5)),
    own(
      'swellDirection',
      num('swellDirection', 'Swell direction (degrees)', 0, SWELL.direction[0], SWELL.direction[1], 1),
    ),
  ];
}
const SEA_KEYS = { depth: 0, slope: 0, tideRange: 0, tidePeriod: 0, swellHeight: 0, swellPeriod: 0, swellDirection: 0 };

/** the numbers of a water feature, by kind; a feature's place and size are the shape kernel's (its grips), these are what it does */
function itemParams(w: WaterItem): Param[] {
  const radius = (lo: number, hi: number): Param => ({
    num: metres('radius', 'Radius (m)', 3, lo, hi, 0.1),
    get: () => (w as { radius: number }).radius,
    set: (v) => ((w as { radius: number }).radius = v),
  });
  const height = (lo: number, hi: number, step: number, key: 'height' | 'amplitude'): Param => ({
    num: metres(key, 'Height (m)', 0.5, lo, hi, step),
    get: () => (w as unknown as Record<string, number>)[key] as number,
    set: (v) => ((w as unknown as Record<string, number>)[key] = v),
  });
  switch (w.kind) {
    case 'wavemaker':
      return [
        { num: num('period', 'Period (s)', 0.9, 0.4, 12, 0.05), get: () => w.period, set: (v) => (w.period = v) },
        height(0.001, 1.5, 0.001, 'height'),
      ];
    case 'whirlpool':
      return [
        {
          num: num('swirl', 'Swirl (m2/s)', 10, -100, 100, 0.1),
          get: () => w.circulation,
          set: (v) => (w.circulation = v),
          land: false,
        },
        radius(0.4, RADIUS_TOP / VORTEX_DISC),
      ];
    case 'boil':
      return [
        { num: num('upwelling', 'Upwelling (m2/s)', 6, 0, 60, 0.1), get: () => w.rate, set: (v) => (w.rate = v) },
        radius(0.4, RADIUS_TOP / VORTEX_DISC),
      ];
    case 'calm':
      return [
        {
          num: num('damping', 'Damping', 0.7, 0, 1, 0.01),
          get: () => w.damping,
          set: (v) => (w.damping = v),
          show: (v) => `${Math.round(v * 100)}%`,
        },
        radius(0.5, RADIUS_TOP),
      ];
    case 'turbulent':
    case 'ripple':
      return [
        height(0.005, 1.5, 0.005, 'amplitude'),
        {
          num: metres('scale', 'scale (m)', 2, 0.2, 10, 0.1),
          get: () => 1 / w.frequency,
          set: (v) => (w.frequency = 1 / v),
        },
        {
          num: num('churn', 'Churn', 1, 0, 4, 0.1),
          get: () => w.churn ?? 1,
          set: (v) => (w.churn = v),
          show: (v) => (v === 0 ? 'still' : `${v.toFixed(1)}x`),
        },
        radius(0.5, RADIUS_TOP),
      ];
    case 'wave':
      return [
        height(0.02, 1.5, 0.01, 'height'),
        {
          num: num('direction', 'Crest direction (degrees)', 0, 0, 360, 1),
          get: () => w.direction ?? 0,
          set: (v) => (w.direction = v),
          show: (v) => `${Math.round(v)}°`,
        },
        radius(0.5, RADIUS_TOP),
      ];
    case 'cascade':
      return [height(0.02, 1.5, 0.01, 'height'), radius(0.5, RADIUS_TOP)];
  }
}

export function createPages(c: Ctx) {
  const { shell } = c;
  const { presets, more, refresher, refreshAll, pane } = shell;

  /** a slider for a schema number: `get` is read again when the sheet reads; `set` writes the thing */
  const sliderOf = (into: HTMLElement, p: Param, after: () => void): void => {
    const show = p.show ?? showOf(p.num);
    const out = el('output');
    const s = slider({
      label: p.num.label,
      min: p.num.min,
      max: p.num.max,
      step: p.num.step,
      value: p.num.min,
      input: ([v]) => {
        if (v === undefined) throw new Error(`the slider ${p.num.label} gave no value`);
        out.textContent = show(v);
        p.set(v);
        after();
      },
    });
    const r = row(p.num.label, ...s.inputs, out);
    r.classList.add('slide');
    s.write(p.get());
    out.textContent = show(p.get());
    into.append(r);
  };
  /** a slider on the settings pages: `parts` say what makes it read again */
  const setting = (
    into: HTMLElement,
    label: string,
    lo: number,
    hi: number,
    step: number,
    get: () => number,
    set: (v: number) => void,
    show: (v: number) => string,
    parts: string[],
    what: What = {},
  ): void => {
    const out = el('output');
    const s = slider({
      label,
      min: lo,
      max: hi,
      step,
      value: lo,
      input: ([v]) => {
        if (v === undefined) throw new Error(`the slider ${label} gave no value`);
        out.textContent = show(v);
        set(v);
        c.changed([], what);
      },
    });
    const r = row(label, ...s.inputs, out);
    r.classList.add('slide');
    const sync = () => {
      s.write(get());
      out.textContent = show(get());
    };
    sync();
    refresher(parts, sync);
    into.append(r);
  };

  // ---- the first page: the scenes, the sky, the water, the courses
  const grid = el('div', 'scenes');
  const buttons = SCENE_DEFS.map((d) => {
    const b = el('button', 'btn scene');
    b.type = 'button';
    b.append(el('span', 'sname', d.name), el('span', 'shelp', d.help));
    b.onclick = () => c.openScene(d.id);
    grid.append(b);
    return b;
  });
  void buttons;
  presets.append(el('h3', 'scenes-title', 'Scenes'), grid);

  const skyRow = presetRow(() => {
    openPresets({
      title: 'Sky',
      tabs: [
        [
          'Skies',
          [
            { id: 'Clear', name: 'Clear', help: 'Blue sky with the sun' },
            { id: 'Clouds', name: 'Clouds', help: 'Painted clouds with the sun' },
            { id: 'Night', name: 'Night', help: 'Stars with the moon' },
          ],
        ],
      ],
      current: c.skyName(),
      preview: (id) => c.setSky(id),
      restore: () => {},
      keep: () => {},
      done: refreshAll,
    });
  }, 'Sky');
  presets.append(skyRow.row);
  refresher(['sky', 'time'], () => skyRow.show(c.skyName()));

  // the water: its settings, then the features
  const waterPage = pane('Water');
  const waterSum = el('span', 'built');
  presets.append(more('Water', waterPage, row('Water', waterSum)));
  waterPage.append(row('Reset', chip('Still the water', c.still)));
  const sc = () => c.scene();
  const sky = (): Record<string, unknown> => {
    const w = sc().config.sky?.weather;
    if (typeof w === 'string') {
      const p = WEATHER_PRESETS[w] as Record<string, unknown> | undefined;
      if (!p) throw new Error(`the weather ${JSON.stringify(w)} is not a named weather`);
      return p;
    }
    return w && typeof w === 'object' ? (w as Record<string, unknown>) : {};
  };
  const weatherNum = (k: string, dflt: number) => {
    const v = sky()[k];
    return typeof v === 'number' ? v : dflt;
  };
  const putWeather = (k: string, v: number) => {
    const s = sc();
    s.config = {
      ...s.config,
      sky: {
        ...(s.config.sky ?? {}),
        weather: {
          cloudCover: weatherNum('cloudCover', 0),
          windSpeed: weatherNum('windSpeed', 2),
          windDirection: weatherNum('windDirection', 0),
          [k]: v,
        },
      },
    };
  };
  const deg = (v: number) => `${Math.round(v)}°`;
  setting(
    waterPage,
    'Wind',
    0,
    20,
    0.5,
    () => weatherNum('windSpeed', 2),
    (v) => putWeather('windSpeed', v),
    (v) => (v ? `${v.toFixed(v % 1 ? 1 : 0)} m/s` : 'off'),
    ['sky', 'scene'],
  );
  setting(
    waterPage,
    'Direction',
    -180,
    180,
    1,
    () => weatherNum('windDirection', 0),
    (v) => putWeather('windDirection', v),
    deg,
    ['sky', 'scene'],
  );
  setting(
    waterPage,
    'Mirror',
    0,
    1,
    0.01,
    () => sc().mirror,
    (v) => (sc().mirror = v),
    (v) => `${Math.round(v * 100)}%`,
    ['scene'],
  );
  setting(
    waterPage,
    'Visibility',
    0.2,
    30,
    0.1,
    () => sc().config.visibility,
    (v) => (sc().config = { ...sc().config, visibility: v }),
    (v) => `${v.toFixed(v < 10 ? 1 : 0)} m`,
    ['scene'],
  );
  setting(
    waterPage,
    'Sea level',
    0.2,
    0.9,
    0.01,
    () => sc().config.sea,
    (v) => (sc().config = { ...sc().config, sea: v }),
    (v) => `${v.toFixed(2)} m`,
    ['scene'],
    { land: true, current: true },
  );
  const waterList = el('div', 'items');
  waterPage.append(
    para(
      'The features are folded in order, top first. The order matters only around Over rows, which are set over what is above them.',
    ),
    waterList,
  );

  const coursesPage = pane('Courses');
  const coursesSum = el('span', 'built');
  presets.append(more('Courses', coursesPage, row('Courses', coursesSum)));
  const courseList = el('div', 'items');
  coursesPage.append(
    para(
      'A course is a river bed drawn as a smooth curve through its places. An end of one at a place of another joins them, and an end inside the sea is an outlet. Pools are courses of one place. A breakwater is a curve with a width that raises the land. The sea lies to the right of its coast, whose two ends are on the world’s edge.',
    ),
    courseList,
  );

  // ---- the lists
  const itemRow = (t: Thing, into: HTMLElement) => {
    const b = el('button', 'btn item', t.name);
    b.type = 'button';
    b.onclick = () => c.pick.select(t);
    into.append(b);
  };
  const lists = () => {
    const s = c.scene();
    const things = thingsFor(s);
    courseList.replaceChildren();
    waterList.replaceChildren();
    for (const t of things.courses) itemRow(t, courseList);
    for (const t of things.water) itemRow(t, waterList);
    coursesSum.textContent = `${s.courses.length + (s.sea ? 1 : 0)}`;
    waterSum.textContent = `${s.water.length}`;
    if (!s.courses.length && !s.sea) courseList.append(para('No course: click + to draw one.'));
    if (!s.water.length) waterList.append(para('No water feature: click + to add one.'));
  };
  const thingsFor = (s: Scene) => {
    const all = c.pick.things();
    const k = s.courses.length + (s.sea ? 1 : 0);
    return { courses: all.slice(0, k), water: all.slice(k) };
  };
  refresher(['courses', 'water', 'scene'], lists);

  // ---- the page of one thing
  let open = false;
  function formOf(t: Thing): HTMLElement {
    const f = el('section', 'psec');
    const s = c.scene();
    const isSea = t.of === s.sea;
    const isCourse = isSea || s.courses.includes(t.of as Course);
    /** what a river bed carries at its last end: its own flow plus what joins it, derived and read-only */
    let carries: HTMLElement | undefined;
    const showCarries = () => {
      const at = s.courses.indexOf(t.of as Course);
      if (carries && at >= 0) carries.textContent = `${(carriedOf(s.courses, note)[at] ?? 0).toFixed(1)} m3/s`;
    };
    const touch = (land: boolean) => {
      showCarries();
      c.changed(
        isCourse ? ['courses'] : ['water'],
        isCourse ? { land: true, current: true } : { current: land || isVortex(t.of as WaterItem) },
      );
    };
    if (isSea) {
      f.append(
        para(
          'The sea lies to the right of its coast’s direction (the line beside the coast is on the sea’s side). Drag a place to bend the coast; its two ends snap to the edge of the world. The swell comes in across the sea’s stretch of the edge, travelling in its direction, and the tide wets and dries the beach.',
        ),
      );
      for (const p of seaParams(t.of as Sea)) sliderOf(f, p, () => touch(!!p.land));
    } else if (isCourse && isBreakwater(t.of as Course)) {
      f.append(para('A breakwater: a curve with a width that raises the land. Drag a place to move it'));
      for (const p of breakwaterParams(t.of as Course)) sliderOf(f, p, () => touch(true));
    } else if (isCourse) {
      const course = t.of as Course;
      f.append(
        para(
          course.points.length === 1
            ? 'A round pool: a course of one place'
            : 'A river bed: a smooth curve through its places. Drag a place to move it; drop an end on a place of another course to join them, or past the edge of the world to run off it',
        ),
      );
      for (const p of courseParams(course)) sliderOf(f, p, () => touch(true));
      if (course.points.length > 1) {
        carries = el('output');
        f.append(row('Carries', carries));
        showCarries();
      }
    } else {
      const w = t.of as WaterItem;
      f.append(para(WATER_PRESETS[waterPresetOf(w)].help));
      for (const p of itemParams(w)) sliderOf(f, p, () => touch(!!p.land));
      if (w.kind === 'wavemaker') {
        const pulse = chip('Pulse', () => {
          w.pulse = !w.pulse;
          lit(pulse, w.pulse);
          touch(false);
        });
        lit(pulse, w.pulse);
        f.append(row('Form', pulse));
      }
      if ('how' in w) {
        const mean = chip('Mean', () => setHow('mean'));
        const over = chip('Over', () => setHow('over'));
        const setHow = (v: 'mean' | 'over') => {
          w.how = v;
          lit(mean, v === 'mean');
          lit(over, v === 'over');
          touch(false);
        };
        lit(mean, w.how === 'mean');
        lit(over, w.how === 'over');
        f.append(row('Blend', mean, over));
      }
      const move = (by: number) => {
        const i = s.water.indexOf(w);
        const j = i + by;
        if (j < 0 || j >= s.water.length) return;
        s.water.splice(i, 1);
        s.water.splice(j, 0, w);
        c.changed(['water'], {});
        c.pick.reselect();
        c.pick.select(c.pick.things().find((x) => x.of === w) ?? null);
      };
      f.append(
        row(
          'Order',
          chip('Earlier', () => move(-1)),
          chip('Later', () => move(1)),
        ),
      );
    }
    f.append(
      row(
        'Remove',
        chip('Remove', () => {
          c.pick.select(null);
          removeThing(s, t.of as Course | Sea | WaterItem);
          c.changed(['courses', 'water'], { land: true, current: true, reset: true });
        }),
      ),
    );
    return f;
  }
  const onSelected = (t: Thing | null): void => {
    if (!t) {
      if (open) {
        open = false;
        shell.up();
      }
      return;
    }
    open = true;
    shell.drill(t.name, formOf(t), presets);
  };

  // ---- Add
  const openAdd = () =>
    openPresets({
      title: 'Add',
      tabs: [
        [
          'Land',
          [
            { id: 'course', name: 'Course', help: 'A river bed: click its places on the water' },
            { id: 'pool', name: 'Pool', help: 'A round pool: a course of one place' },
            {
              id: 'breakwater',
              name: 'Breakwater',
              help: 'A curve with a width that raises the land: click its places',
            },
            {
              id: 'sea',
              name: 'Sea',
              help: 'The sea lies to the right of its coast: click the places of a coast from edge to edge',
            },
          ],
        ],
        [
          'Water',
          WATER_PRESET_IDS.map((id) => ({
            id: `water:${id}`,
            name: WATER_PRESETS[id].label,
            help: WATER_PRESETS[id].help,
          })),
        ],
      ],
      preview: (id) => {
        const [g, k] = id.split(':') as [string, string | undefined];
        if (g === 'course' || g === 'pool' || g === 'breakwater' || g === 'sea') c.pick.startAdd({ what: g });
        else if (g === 'water' && k) c.pick.startAdd({ what: 'water', preset: k as (typeof WATER_PRESET_IDS)[number] });
        else throw new Error(`the Add list gave ${id}, which is neither a course, a pool nor a water feature`);
        shell.shut();
      },
      restore: () => c.pick.endAdd(),
      keep: () => {},
    });
  const addBtn = el('button', 'btn glass', '+');
  addBtn.id = 'addbtn';
  addBtn.title = 'Add';
  addBtn.setAttribute('aria-label', 'Add');
  addBtn.type = 'button';
  addBtn.onclick = openAdd;
  document.body.append(addBtn);
  return { onSelected, lists };
}
