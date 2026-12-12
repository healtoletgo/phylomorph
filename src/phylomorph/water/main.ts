// The water lab at /water/: one WebGL2 canvas, an orbit camera, a painted sky, Terrain's sheet (shell.ts) and time strip, and the things you add to a basin.
// The scene is Terrain's config (land, sea, visibility, flow, sky, time) plus the lab's own words in the same address (#c=): basin, edges, objects, water, direction, mirror.
// Design: meta/design/water-lab.md. The engine is engine.ts; every thing reduces to the bed (Terrain's land language), a wave generator or a vortex in the current.

import { readAddress } from '../terrain/address.ts';
import { type Config, DEFAULT_VISIBILITY } from '../terrain/config.ts';
import { notice } from '../terrain/notice.ts';
import { openPresets, presetRow } from '../terrain/picker.ts';
import { fatal, install, line, log, note, previous, problem } from '../terrain/problems.ts';
import { block, createShell, para } from '../terrain/shell.ts';
import { WEATHER_PRESETS } from '../terrain/skystate.ts';
import { createTimeStrip } from '../terrain/timestrip.ts';
import { chip, clamp, el, lit, slider as makeSlider, row } from '../terrain/ui.ts';
import { dayNumber, heaven, isoOf } from '../terrain/when.ts';
import {
  at,
  BASINS,
  type Basin,
  EDGE_KINDS,
  EDGES,
  type EdgeKind,
  landOf,
  nearestSegment,
  OBJECT_KINDS,
  OBJECTS,
  type Obj,
  type ObjectKind,
} from './basins.ts';
import type { Vortex } from './current.ts';
import { createEngine, type Wave as GenWave, HOME, type Look, type World } from './engine.ts';

declare const __BUILT__: string;

// ---- the things you add to the water: a wave (a point or a line), a vortex (a swirl and an upwelling)
type WaveItem = {
  kind: 'wave';
  preset: 'ripples' | 'wavetrain';
  distance: number;
  angle: number;
  period: number;
  height: number;
  pulse: boolean;
  length: number;
  along: number;
};
type VortexItem = {
  kind: 'vortex';
  preset: 'whirlpool' | 'boil';
  distance: number;
  angle: number;
  circulation: number;
  rate: number;
  radius: number;
};
type WaterItem = WaveItem | VortexItem;
const WATER_NAMES: Record<WaterItem['preset'], { label: string; help: string }> = {
  ripples: { label: 'Ripples', help: 'A point that sends out rings' },
  wavetrain: { label: 'Wave train', help: 'A line that sends out parallel crests' },
  whirlpool: { label: 'Whirlpool', help: 'A swirl that bends the waves' },
  boil: { label: 'Boil', help: 'An upwelling that domes and spreads' },
};
const newWater = (preset: WaterItem['preset'], distance: number, angle: number): WaterItem =>
  preset === 'ripples'
    ? { kind: 'wave', preset, distance, angle, period: 0.9, height: 0.035, pulse: false, length: 0, along: 0 }
    : preset === 'wavetrain'
      ? { kind: 'wave', preset, distance, angle, period: 0.9, height: 0.035, pulse: false, length: 8, along: 90 }
      : preset === 'whirlpool'
        ? { kind: 'vortex', preset, distance, angle, circulation: 10, rate: 0, radius: 1 }
        : { kind: 'vortex', preset, distance, angle, circulation: 1, rate: 6, radius: 1 };
const WAVE_KEYS = ['kind', 'preset', 'distance', 'angle', 'period', 'height', 'pulse', 'length', 'along'];
const VORTEX_KEYS = ['kind', 'preset', 'distance', 'angle', 'circulation', 'rate', 'radius'];
const OBJECT_KEYS = ['kind', 'distance', 'angle', 'size', 'extra'];

// ---- the state: Terrain's config and the lab's words
install();
const fallback = {
  version: 9,
  land: [],
  sea: 0.5,
  visibility: DEFAULT_VISIBILITY,
  sky: { weather: { cloudCover: 0, windSpeed: 2 } },
  when: { date: '2026-06-21', time: 17, lat: 40 },
};
const start = readAddress(location.hash, fallback);
let config: Config = start.config;
type Lab = {
  basin: string;
  edges: Record<string, EdgeKind>;
  direction: number;
  mirror: number;
  water: WaterItem[];
  objects: Obj[];
};
const lab: Lab = { basin: 'Pool', edges: {}, direction: 0, mirror: 1, water: [], objects: [] };
// the lab makes the land from its basin, edges and objects: an address without `land` is expected, not a fault
const notes = start.notes.filter((n) => !n.startsWith('the config has no land'));
/** the lab's own words from the address's config: each thing read and checked, what cannot be used is said and left out */
function readLab(raw: Record<string, unknown>): void {
  const b = raw['basin'];
  if (b !== undefined) {
    if (BASINS.some((x) => x.name === b)) lab.basin = String(b);
    else
      notes.push(
        `the basin "${String(b)}" is not one of ${BASINS.map((x) => x.name).join(', ')}, so the basin is Pool`,
      );
  }
  const edges = raw['edges'];
  if (edges && typeof edges === 'object')
    for (const [k, v] of Object.entries(edges as Record<string, unknown>)) {
      if (EDGE_KINDS.includes(v as EdgeKind) && /^s\d+$/.test(k)) lab.edges[k] = v as EdgeKind;
      else
        notes.push(
          `the edge ${k}: ${JSON.stringify(v)} is not a segment set to wall, beach or rubble, so it is left as the basin's own`,
        );
    }
  for (const k of ['direction', 'mirror'] as const) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v === 'number' && Number.isFinite(v)) lab[k] = k === 'mirror' ? clamp(v, 0, 1) : v;
    else notes.push(`the ${k} (${JSON.stringify(v)}) is not a number, so it is ${lab[k]}`);
  }
  const water = raw['water'];
  if (water !== undefined && !Array.isArray(water)) notes.push('water is not a list, so there is no water feature');
  else
    (water as unknown[] | undefined)?.forEach((w, i) => {
      const o = (w ?? {}) as Record<string, unknown>;
      const kind = o['kind'];
      if (kind !== 'wave' && kind !== 'vortex') {
        notes.push(
          `water[${i}] has the kind ${JSON.stringify(kind)}, which is not a water kind (wave, vortex), so it is left out`,
        );
        return;
      }
      const preset = (
        kind === 'wave'
          ? o['length']
            ? 'wavetrain'
            : 'ripples'
          : o['rate'] && !o['circulation']
            ? 'boil'
            : 'whirlpool'
      ) as WaterItem['preset'];
      const base = newWater(
        WATER_NAMES[o['preset'] as WaterItem['preset']] ? (o['preset'] as WaterItem['preset']) : preset,
        0,
        0,
      );
      if (base.kind !== kind) {
        notes.push(`water[${i}] says preset ${JSON.stringify(o['preset'])}, which is not a ${kind}, so it is left out`);
        return;
      }
      for (const [k, v] of Object.entries(o)) {
        if (!(kind === 'wave' ? WAVE_KEYS : VORTEX_KEYS).includes(k))
          notes.push(`water[${i}] has the property ${k}, which a ${kind} does not have, so it is ignored`);
        else if (k !== 'kind' && k !== 'preset') {
          if (typeof v === (k === 'pulse' ? 'boolean' : 'number')) (base as Record<string, unknown>)[k] = v;
          else
            notes.push(`water[${i}].${k} (${JSON.stringify(v)}) is not the right kind of value, so it is the default`);
        }
      }
      lab.water.push(base);
    });
  const objects = raw['objects'];
  if (objects !== undefined && !Array.isArray(objects)) notes.push('objects is not a list, so there is no object');
  else
    (objects as unknown[] | undefined)?.forEach((w, i) => {
      const o = (w ?? {}) as Record<string, unknown>;
      const kind = o['kind'] as ObjectKind;
      if (!OBJECT_KINDS.includes(kind)) {
        notes.push(
          `objects[${i}] has the kind ${JSON.stringify(o['kind'])}, which is not one of ${OBJECT_KINDS.join(', ')}, so it is left out`,
        );
        return;
      }
      const d = OBJECTS[kind];
      const ob: Obj = { kind, distance: 0, angle: 0, size: d.size[0], extra: d.extra?.[1] ?? 0 };
      for (const [k, v] of Object.entries(o)) {
        if (!OBJECT_KEYS.includes(k))
          notes.push(`objects[${i}] has the property ${k}, which an object does not have, so it is ignored`);
        else if (k !== 'kind') {
          if (typeof v === 'number' && Number.isFinite(v)) (ob as Record<string, unknown>)[k] = v;
          else notes.push(`objects[${i}].${k} (${JSON.stringify(v)}) is not a number, so it is the default`);
        }
      }
      lab.objects.push(ob);
    });
}
try {
  const m = /^#c=(.*)$/.exec(location.hash);
  if (m?.[1]) readLab(JSON.parse(decodeURIComponent(m[1])) as Record<string, unknown>);
} catch (e) {
  notes.push(`the address's lab words could not be read, so the basin is Pool and holds nothing: ${e}`);
}
const basinOf = (): Basin => BASINS.find((b) => b.name === lab.basin) ?? (BASINS[0] as Basin);
const windOf = (): number => {
  const w = config.sky?.weather;
  const v = w && typeof w === 'object' ? (w as Record<string, unknown>)['windSpeed'] : undefined;
  return typeof v === 'number' ? v : 2;
};
const coverOf = (): number => {
  const w = config.sky?.weather;
  const v =
    typeof w === 'string'
      ? WEATHER_PRESETS[w]?.cloudCover
      : w && typeof w === 'object'
        ? (w as Record<string, unknown>)['cloudCover']
        : 0;
  return typeof v === 'number' ? v : 0;
};
const setWeather = (cloudCover: number, windSpeed: number) => {
  config = { ...config, sky: { ...(config.sky ?? {}), weather: { cloudCover, windSpeed } } };
};
const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const landNow = () => landOf(basinOf(), lab.edges, lab.objects, config.sea);

// ---- the engine
const canvas = document.getElementById('c') as HTMLCanvasElement;
let engine: ReturnType<typeof createEngine>;
try {
  engine = createEngine(canvas);
} catch (e) {
  fatal(`the water lab cannot start: ${e instanceof Error ? e.message : String(e)}`);
  throw e;
}
const worldNow = (): World => ({
  land: landNow(),
  sea: config.sea,
  waves: lab.water.flatMap((w): GenWave[] =>
    w.kind === 'wave'
      ? [
          {
            distance: w.distance,
            angle: w.angle,
            period: w.period,
            height: w.height,
            pulse: w.pulse,
            ...(w.length ? { length: w.length, along: w.along } : {}),
          },
        ]
      : [],
  ),
  vortices: lab.water.flatMap((w): Vortex[] =>
    w.kind === 'vortex'
      ? [{ distance: w.distance, angle: w.angle, circulation: w.circulation, rate: w.rate, radius: w.radius }]
      : [],
  ),
  flow: basinOf().course ? config.flow : 0,
  course: basinOf().course,
});
type What = { land?: boolean; current?: boolean; reset?: boolean };
let shell: ReturnType<typeof createShell>;
const writeAddress = () => {
  const c = {
    version: 9,
    land: landNow(),
    sea: config.sea,
    ...(config.flow ? { flow: config.flow } : {}),
    ...(config.visibility !== DEFAULT_VISIBILITY ? { visibility: config.visibility } : {}),
    sky: config.sky,
    when: { date: config.date, time: round(config.time), lat: round(config.lat, 2) },
    basin: lab.basin,
    ...(Object.keys(lab.edges).length ? { edges: lab.edges } : {}),
    direction: lab.direction,
    mirror: lab.mirror,
    water: lab.water,
    objects: lab.objects,
  };
  history.replaceState(null, '', `#c=${encodeURIComponent(JSON.stringify(c))}`);
};
let pending: What | null = null;
/** something changed: the world is told (the land bakes when it changed, the current when it did), the address is written, the rows read again */
function changed(parts: string[], what: What = {}): void {
  pending = { ...(pending ?? {}), ...what };
  engine.setWorld(worldNow(), pending);
  pending = null;
  writeAddress();
  shell?.refresh(parts);
}

// ---- the sky: the sun and the moon from the date and the hour; the light is the sun's by day and the moon's by night
type Sky = {
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  sunUp: number;
  light: [number, number, number];
  lightCol: [number, number, number];
};
let skyKey = '';
let skyVal: Sky | null = null;
const dirOf = (elev: number, bearing: number): [number, number, number] => {
  const b = (bearing * Math.PI) / 180;
  return [Math.sin(b) * Math.cos(elev), Math.cos(b) * Math.cos(elev), Math.sin(elev)];
};
function skyNow(): Sky {
  const key = `${config.date}|${config.time}|${config.lat}`;
  if (key === skyKey && skyVal) return skyVal;
  const h = heaven(config.date, config.time, config.lat);
  const sunDir = dirOf(h.sun.elevation, h.sun.bearing);
  const moonDir = dirOf(h.moon.elevation, h.moon.bearing);
  const e = Math.sin(h.sun.elevation);
  const day = clamp((e + 0.05) / 0.3, 0, 1);
  const low = 1 - clamp(e / 0.5, 0, 1); // a low sun is redder
  const sunCol: [number, number, number] = [1.5 * day, (1.25 - 0.5 * low) * day, (1.0 - 0.7 * low) * day];
  const moonK = clamp(Math.sin(h.moon.elevation) * 4, 0, 1) * (0.25 + 0.75 * h.moon.phase) * (1 - day);
  const light = day > 0.01 ? sunDir : moonDir;
  const lc: [number, number, number] = day > 0.01 ? sunCol : [0.35 * moonK, 0.42 * moonK, 0.6 * moonK];
  skyKey = key;
  skyVal = {
    sunDir,
    moonDir,
    sunUp: h.sun.elevation,
    light: [light[0], light[1], Math.max(light[2], 0.03)],
    lightCol: [lc[0] + 0.0, lc[1], lc[2]],
  };
  return skyVal;
}
const lookNow = (): Look => {
  const s = skyNow();
  return {
    gain: 3,
    wind: windOf(),
    windDir: lab.direction,
    mirror: lab.mirror,
    visibility: config.visibility,
    sunDir: s.sunDir,
    moonDir: s.moonDir,
    clouds: Math.min(1, coverOf() * 1.6),
    lightDir: s.light,
    lightCol: s.lightCol,
  };
};

// ---- the sheet
const page = {
  built: __BUILT__,
  messages: () => {
    for (const n of notes.splice(0)) note(n);
    return { log, previous };
  },
  report: () => ({
    built: __BUILT__,
    config,
    lab,
    camera: engine.cam,
    messages: log.map(line),
    previous: previous.map(line),
    userAgent: navigator.userAgent,
    window: [innerWidth, innerHeight, devicePixelRatio],
  }),
};
shell = createShell({ page, widthKey: 'terrain.sheetWidth', messageParts: ['basin', 'water', 'objects'] });
const { presets, more, refresher, refreshAll, pane } = shell;

const undoNotice = (text: string, was: { lab: string; config: Config }) =>
  notice('question', text, {
    buttons: [
      [
        'Undo',
        () => {
          const w = JSON.parse(was.lab) as Lab;
          Object.assign(lab, w);
          config = was.config;
          changed(['basin', 'water', 'objects', 'sky'], { land: true, current: true, reset: true });
          refreshAll();
        },
      ],
    ],
    ms: 9000,
  });
const snapshotNow = () => ({ lab: JSON.stringify(lab), config });

/** a slider row: its label, the value as text; `get` reads it back when the sheet reads again */
function sliderRow(
  into: HTMLElement,
  label: string,
  lo: number,
  hi: number,
  step: number,
  get: () => number,
  set: (v: number) => void,
  show: (v: number) => string,
  parts: string[] | null,
): () => void {
  const out = el('output');
  const s = makeSlider({
    label,
    min: lo,
    max: hi,
    step,
    value: 0,
    input: ([v]) => {
      out.textContent = show(v ?? 0);
      set(v ?? 0);
    },
  });
  const r = row(label, ...s.inputs, out);
  r.classList.add('slide');
  const sync = () => {
    s.write(get());
    out.textContent = show(get());
  };
  sync();
  if (parts !== undefined) refresher(parts, sync);
  into.append(r);
  return sync;
}
const metres = (v: number) => `${v.toFixed(v < 10 ? 1 : 0)} m`;

// Basin
const basinPage = pane('Basin');
const basinRow = presetRow(() => {
  const was = snapshotNow();
  openPresets({
    title: 'Basin',
    tabs: [['Basins', BASINS.map((b) => ({ id: b.name, name: b.name, help: b.help }))]],
    current: lab.basin,
    preview: (id) => {
      if (id === lab.basin) return;
      const had = lab.water.length + lab.objects.length + Object.keys(lab.edges).length;
      lab.basin = id;
      lab.edges = {};
      lab.water = [];
      lab.objects = [];
      changed(['basin', 'water', 'objects'], { land: true, current: true, reset: true });
      if (had) undoNotice(`Basin ${id}: what you had added is cleared`, was);
    },
    restore: () => {},
    keep: () => {},
    done: refreshAll,
  });
}, 'Basin');
presets.append(more('Basin', basinPage, basinRow.row));
refresher(['basin'], () => basinRow.show(lab.basin));
sliderRow(
  basinPage,
  'Flow',
  0,
  3,
  0.05,
  () => config.flow,
  (v) => {
    config = { ...config, flow: v };
    changed(['basin'], { current: true });
  },
  (v) => (v ? `${v.toFixed(2)} m³/s` : 'off'),
  ['basin'],
);
basinPage.append(
  para('Flow drives the current in a basin with an inflow (Channel, Y). Edges: Add, Edges, then click a bank.'),
);

// Sky: a preset of the painted dome
type SkyId = 'Clear' | 'Clouds' | 'Night';
const skyName = (): SkyId => (skyNow().sunUp < -0.05 ? 'Night' : coverOf() > 0.2 ? 'Clouds' : 'Clear');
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
    current: skyName(),
    preview: (id) => {
      const wind = windOf();
      if (id === 'Night') {
        setWeather(0, wind);
        if (skyNow().sunUp >= -0.05) config = { ...config, time: 1 };
      } else {
        setWeather(id === 'Clouds' ? 0.38 : 0, wind);
        if (skyNow().sunUp < 0.1) config = { ...config, time: 17 };
      }
      changed(['sky', 'time']);
    },
    restore: () => {},
    keep: () => {},
    done: refreshAll,
  });
}, 'Sky');
presets.append(skyRow.row);
refresher(['sky', 'time'], () => skyRow.show(skyName()));

// Water: the settings of all the water, then the added phenomena
const waterPage = pane('Water');
const waterSum = el('span', 'built');
const waterRow = more('Water', waterPage, row('Water', waterSum));
presets.append(waterRow);
sliderRow(
  waterPage,
  'Wind',
  0,
  20,
  0.5,
  windOf,
  (v) => {
    setWeather(coverOf(), v);
    changed(['sky']);
  },
  (v) => (v ? `${v.toFixed(v % 1 ? 1 : 0)} m/s` : 'off'),
  ['sky'],
);
sliderRow(
  waterPage,
  'Direction',
  -180,
  180,
  1,
  () => lab.direction,
  (v) => {
    lab.direction = v;
    changed([]);
  },
  (v) => `${Math.round(v)}°`,
  ['sky'],
);
sliderRow(
  waterPage,
  'Mirror',
  0,
  1,
  0.01,
  () => lab.mirror,
  (v) => {
    lab.mirror = v;
    changed([]);
  },
  (v) => `${Math.round(v * 100)}%`,
  ['sky'],
);
sliderRow(
  waterPage,
  'Visibility',
  0.2,
  30,
  0.1,
  () => config.visibility,
  (v) => {
    config = { ...config, visibility: v };
    changed([]);
  },
  metres,
  ['sky'],
);
sliderRow(
  waterPage,
  'Sea',
  0.2,
  0.9,
  0.01,
  () => config.sea,
  (v) => {
    config = { ...config, sea: v };
    changed(['land'], { land: true, current: true });
  },
  (v) => `${v.toFixed(2)} m`,
  ['sky'],
);
const waterList = el('div', 'items');
waterPage.append(waterList);

// Objects
const objectsPage = pane('Objects');
const objectsSum = el('span', 'built');
presets.append(more('Objects', objectsPage, row('Objects', objectsSum)));
const objectList = el('div', 'items');
objectsPage.append(objectList);

// ---- the pages of one thing: its sliders, Place and Remove
type Thing = { w: WaterItem } | { o: Obj };
let armed: Thing | null = null; // Place pressed: a drag on the canvas sets the place
let openSync: (() => void) | null = null;
const placeOf = (t: Thing) => ('w' in t ? t.w : t.o);
const nameOf = (t: Thing, i: number) =>
  'w' in t ? `${WATER_NAMES[t.w.preset].label} ${i + 1}` : `${OBJECTS[t.o.kind].label} ${i + 1}`;
const stateParts = (t: Thing) => ('w' in t ? ['water'] : ['objects', 'land']) as string[];
const touch = (t: Thing, geometry: boolean) =>
  changed(stateParts(t), 'w' in t ? { current: t.w.kind === 'vortex' } : geometry ? { land: true, current: true } : {});
function formOf(t: Thing): HTMLElement {
  const f = el('section', 'psec');
  const syncs: (() => void)[] = [];
  const add = (
    label: string,
    lo: number,
    hi: number,
    st: number,
    get: () => number,
    set: (v: number) => void,
    show: (v: number) => string,
    geometry = true,
  ) =>
    syncs.push(
      sliderRow(
        f,
        label,
        lo,
        hi,
        st,
        get,
        (v) => {
          set(v);
          touch(t, geometry);
        },
        show,
        undefined as unknown as string[],
      ),
    );
  if ('w' in t) {
    const w = t.w;
    f.append(para(WATER_NAMES[w.preset].help));
    if (w.kind === 'wave') {
      add(
        'Period',
        0.4,
        2,
        0.05,
        () => w.period,
        (v) => (w.period = v),
        (v) => `${v.toFixed(2)} s`,
      );
      add(
        'Strength',
        0.005,
        0.08,
        0.005,
        () => w.height,
        (v) => (w.height = v),
        (v) => `${(v * 100).toFixed(1)} cm`,
      );
      const pulse = chip('Pulse', () => {
        w.pulse = !w.pulse;
        lit(pulse, w.pulse);
        touch(t, false);
      });
      lit(pulse, w.pulse);
      f.append(
        row(
          'Form',
          pulse,
          chip('Steady', () => {
            w.pulse = false;
            lit(pulse, false);
            touch(t, false);
          }),
        ),
      );
      if (w.length) {
        add(
          'Length',
          1,
          16,
          0.5,
          () => w.length,
          (v) => (w.length = v),
          metres,
        );
        add(
          'Direction',
          -180,
          180,
          1,
          () => w.along - 90,
          (v) => (w.along = v + 90),
          (v) => `${Math.round(v)}°`,
        );
      }
    } else {
      add(
        'Strength',
        0,
        20,
        0.5,
        () => Math.abs(w.circulation),
        (v) => (w.circulation = Math.sign(w.circulation || 1) * v),
        (v) => v.toFixed(1),
      );
      const spin = [chip('Anticlockwise', () => setSpin(1)), chip('Clockwise', () => setSpin(-1))];
      const setSpin = (s: number) => {
        w.circulation = s * Math.abs(w.circulation);
        for (const [i, b] of spin.entries()) lit(b, (i === 0) === s > 0);
        touch(t, true);
      };
      for (const [i, b] of spin.entries()) lit(b, (i === 0) === w.circulation >= 0);
      f.append(row('Spin', ...spin));
      add(
        'Upwelling',
        0,
        12,
        0.25,
        () => w.rate,
        (v) => (w.rate = v),
        (v) => v.toFixed(1),
      );
      add(
        'Radius',
        0.4,
        3,
        0.1,
        () => w.radius,
        (v) => (w.radius = v),
        metres,
      );
    }
  } else {
    const o = t.o;
    const d = OBJECTS[o.kind];
    f.append(para(d.help));
    add(
      o.kind === 'breakwater' ? 'Length' : 'Size',
      d.size[1],
      d.size[2],
      0.05,
      () => o.size,
      (v) => (o.size = v),
      (v) => `${v.toFixed(2)} m`,
    );
    if (d.extra)
      add(
        d.extra[0],
        d.extra[2],
        d.extra[3],
        0.01,
        () => o.extra,
        (v) => (o.extra = v),
        (v) => (o.kind === 'breakwater' ? `${Math.round(v)}°` : `${v.toFixed(2)} m`),
      );
  }
  const p = placeOf(t);
  add(
    'Distance',
    0,
    10,
    0.1,
    () => p.distance,
    (v) => (p.distance = v),
    metres,
  );
  add(
    'Angle',
    -180,
    180,
    1,
    () => ((p.angle + 540) % 360) - 180,
    (v) => (p.angle = (v + 360) % 360),
    (v) => `${Math.round(v)}°`,
  );
  const placeBtn = el('button', 'btn', 'Place');
  placeBtn.type = 'button';
  placeBtn.onclick = () => {
    armed = armed === t ? null : t;
    lit(placeBtn, armed === t);
    if (armed === t) {
      shell.shut();
      notice('hint', 'Drag on the water to place it', { ms: 4000 });
    }
  };
  const remove = el('button', 'btn', 'Remove');
  remove.type = 'button';
  remove.onclick = () => {
    if ('w' in t) lab.water = lab.water.filter((x) => x !== t.w);
    else lab.objects = lab.objects.filter((x) => x !== t.o);
    armed = null;
    shell.up();
    changed(['water', 'objects'], { land: 'o' in t, current: true });
    lists();
  };
  f.append(row('Place', placeBtn, remove));
  const sync = () => {
    for (const s of syncs) s();
  };
  (f as HTMLElement & { sync?: () => void }).sync = sync;
  return f;
}
function lists(): void {
  const fill = (into: HTMLElement, things: Thing[], none: string, sum: HTMLElement) => {
    into.replaceChildren(
      ...(things.length
        ? things.map((t, i) => {
            const form = formOf(t);
            const r = more(nameOf(t, i), form, row(nameOf(t, i)));
            r.querySelector('.ico.more')?.addEventListener('click', () => {
              openSync = (form as HTMLElement & { sync?: () => void }).sync ?? null;
            });
            return r;
          })
        : [para(none)]),
    );
    sum.textContent = things.length ? String(things.length) : 'none';
  };
  fill(
    waterList,
    lab.water.map((w) => ({ w })),
    'Nothing added to the water: Add, Water.',
    waterSum,
  );
  fill(
    objectList,
    lab.objects.map((o) => ({ o })),
    'No object: Add, Objects.',
    objectsSum,
  );
}
lists();

// ---- Add: the catalog (Terrain's picker), then a click on the water places the thing
type Adding =
  | { group: 'water'; preset: WaterItem['preset'] }
  | { group: 'edge'; kind: EdgeKind }
  | { group: 'object'; kind: ObjectKind };
let adding: Adding | null = null;
const openAdd = () => {
  openPresets({
    title: 'Add',
    tabs: [
      [
        'Water',
        (Object.keys(WATER_NAMES) as WaterItem['preset'][]).map((id) => ({
          id: `water:${id}`,
          name: WATER_NAMES[id].label,
          help: WATER_NAMES[id].help,
        })),
      ],
      ['Edges', EDGE_KINDS.map((k) => ({ id: `edge:${k}`, name: EDGES[k].label, help: EDGES[k].help }))],
      ['Objects', OBJECT_KINDS.map((k) => ({ id: `object:${k}`, name: OBJECTS[k].label, help: OBJECTS[k].help }))],
    ],
    preview: (id) => {
      const [group, what] = id.split(':') as [string, string];
      adding = { group, ...(group === 'water' ? { preset: what } : { kind: what }) } as Adding;
      armed = null;
      shell.shut();
      notice(
        'hint',
        group === 'edge'
          ? `Click a bank to make it a ${EDGES[what as EdgeKind].label.toLowerCase()}`
          : 'Click the water to place it',
        { ms: 5000 },
      );
    },
    restore: () => {},
    keep: () => {},
  });
};
const addRow = row(
  'Add',
  (() => {
    const b = el('button', 'btn name', 'Add…');
    b.type = 'button';
    b.onclick = openAdd;
    return b;
  })(),
);
presets.append(addRow);
const addBtn = el('button', 'btn glass', '+ Add');
addBtn.id = 'addbtn';
addBtn.type = 'button';
addBtn.onclick = openAdd;
document.body.append(addBtn);
const viewBtn = el('button', 'btn name', 'Reset view');
viewBtn.type = 'button';
const resetView = () => {
  Object.assign(engine.cam, { ...HOME, target: [...HOME.target] });
};
viewBtn.onclick = resetView;
presets.append(row('View', viewBtn));

/** a click on the water with something chosen to add */
function place(x: number, z: number): void {
  const a = adding;
  if (!a) return;
  adding = null;
  if (a.group === 'edge') {
    const i = nearestSegment(basinOf(), x, z);
    lab.edges[`s${i}`] = a.kind;
    changed(['basin', 'land'], { land: true, current: true, reset: true });
    notice('hint', `Segment ${i + 1} is now a ${EDGES[a.kind].label.toLowerCase()}`, { ms: 3000 });
    return;
  }
  const distance = Math.min(10, round(Math.hypot(x, z), 2));
  const angle = round(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360, 1);
  let t: Thing;
  if (a.group === 'water') {
    const w = newWater(a.preset, distance, angle);
    lab.water.push(w);
    t = { w };
  } else {
    const d = OBJECTS[a.kind];
    const o: Obj = { kind: a.kind, distance, angle, size: d.size[0], extra: d.extra?.[1] ?? 0 };
    lab.objects.push(o);
    t = { o };
  }
  changed(['water', 'objects', 'land'], { land: 'o' in t, current: true });
  lists();
  const list = 'w' in t ? waterList : objectList;
  const mores = list.querySelectorAll<HTMLButtonElement>('.ico.more');
  shell.open();
  mores[mores.length - 1]?.click();
}

// ---- the camera: orbit, pan and zoom with a mouse or a touch; a click (no drag) is a place
const pointers = new Map<number, { x: number; y: number }>();
let moved = 0;
let downAt = 0;
let panMode = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    moved = 0;
    downAt = performance.now();
    panMode = e.button === 2 || e.shiftKey;
  }
  if (armed && pointers.size === 1) dragPlace(e);
});
function dragPlace(e: PointerEvent): void {
  if (!armed) return;
  const h = engine.hit(e.clientX, e.clientY);
  if (!h) return;
  const p = placeOf(armed);
  p.distance = round(Math.min(10, Math.hypot(h[0], h[1])), 2);
  p.angle = round(((Math.atan2(h[1], h[0]) * 180) / Math.PI + 360) % 360, 1);
  touch(armed, true);
  openSync?.();
}
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was) return;
  const dx = e.clientX - was.x;
  const dy = e.clientY - was.y;
  moved += Math.abs(dx) + Math.abs(dy);
  const cam = engine.cam;
  if (armed && pointers.size === 1) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragPlace(e);
    return;
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const o = pointers.get(e.pointerId) as { x: number; y: number };
    const other = a === o ? b : a;
    const before = Math.hypot(o.x - other.x, o.y - other.y);
    const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (before > 0 && after > 0) cam.dist = clamp(cam.dist * (before / after), 3, 60);
    pan(dx / 2, dy / 2);
  } else if (panMode) pan(dx, dy);
  else {
    cam.yaw -= dx * 0.4;
    cam.pitch = clamp(cam.pitch + dy * 0.3, 6, 88);
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
function pan(dx: number, dy: number): void {
  const cam = engine.cam;
  const k = (cam.dist / canvas.clientHeight) * 1.2;
  const yaw = (cam.yaw * Math.PI) / 180;
  cam.target = [
    clamp(cam.target[0] - (Math.cos(yaw) * dx - Math.sin(yaw) * dy) * k, 0, 20),
    clamp(cam.target[1] + (Math.sin(yaw) * dx + Math.cos(yaw) * dy) * k, 0, 20),
    cam.target[2],
  ];
}
const up = (e: PointerEvent) => {
  if (!pointers.delete(e.pointerId)) return;
  if (armed) {
    armed = null;
    return;
  }
  if (e.type === 'pointerup' && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) {
    const h = engine.hit(e.clientX, e.clientY);
    if (h) place(h[0], h[1]);
    else if (adding) note('that click did not reach the water, so nothing was placed: click on the water');
  }
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    engine.cam.dist = clamp(engine.cam.dist * Math.exp(e.deltaY * 0.0015), 3, 60);
  },
  { passive: false },
);

// ---- the time strip: the time of day moves the sun, or the moon, and the light with it
const strip = createTimeStrip({
  time: () => config.time,
  set: (h) => {
    config = { ...config, time: h };
    changed(['time', 'sky']);
  },
  day: () => dayNumber(config.date) ?? 0,
  setDay: (d) => {
    config = { ...config, date: isoOf(d) };
    changed(['time', 'sky']);
  },
  lat: () => config.lat,
  journey: () => 0,
  setJourney: () => {},
});
void strip;

// ---- About
shell.finish({
  intro: [
    para(
      'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve.',
    ),
    para('This page is its water lab.'),
  ],
  licence: [
    para('Phylomorph is offered under the Peer Production License.'),
    para('The wave field follows iWave (Tessendorf, 2004), written from the paper.'),
  ],
  debug: block(
    'Debug',
    row('Report', shell.copyBtn),
    para('Copies the build, the device, the config and its messages to the clipboard.'),
  ),
});
refreshAll();
changed([], { land: true, current: true, reset: true });

// ---- the frame
const win = window as unknown as Record<string, unknown>;
win['__messages'] = log;
win['__ready'] = 'ready';
win['__clock'] = (T: number) => engine.clockTo(T);
win['__waiting'] = () => [];
let paused = false;
win['__pause'] = (p: boolean) => (paused = p);
const frame = () => {
  requestAnimationFrame(frame);
  if (paused) return;
  try {
    engine.step();
    engine.draw(lookNow());
  } catch (e) {
    problem(`a frame failed: ${e instanceof Error ? e.message : String(e)}`, e instanceof Error ? e.stack : undefined);
  }
};
requestAnimationFrame(frame);
void at;
