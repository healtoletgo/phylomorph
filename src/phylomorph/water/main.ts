// The water lab at /water/: one WebGL2 canvas, an orbit camera, a painted sky, Terrain's sheet (shell.ts) and time strip, and the things you add to a basin.
// The scene is Terrain's config, read once by Terrain's address reader (land, sea, visibility, flow, sky, time), plus words of the lab's own in the same address (#c=): water, mirror and swell.
// The land is the state: a basin replaces it, an object is a cone or a path step appended to it, an edge is set on a bank's path. The wind's direction is the sky weather's windDirection.
// Design: meta/design/water-lab.md. The engine is engine.ts; every thing reduces to the bed (Terrain's land language), a wave generator or a vortex in the current.

import { readAddress } from '../terrain/address.ts';
import { createCompass } from '../terrain/compass.ts';
import { type Config, DEFAULT_VISIBILITY } from '../terrain/config.ts';
import { tween } from '../terrain/instrument.ts';
import type { Step } from '../terrain/language.ts';
import { easeOutCubic } from '../terrain/math.ts';
import { notice } from '../terrain/notice.ts';
import { openPresets, presetRow } from '../terrain/picker.ts';
import { fatal, install, line, log, note, previous, problem } from '../terrain/problems.ts';
import { block, createShell, para } from '../terrain/shell.ts';
import { WEATHER_PRESETS } from '../terrain/skystate.ts';
import { createTilt } from '../terrain/tilt.ts';
import { createTimeStrip } from '../terrain/timestrip.ts';
import { chip, clamp, el, lit, slider as makeSlider, row } from '../terrain/ui.ts';
import { dayNumber, heaven, isoOf } from '../terrain/when.ts';
import {
  addChannel,
  addObject,
  at,
  BASINS,
  type Bank,
  type Basin,
  BOWL_LIMITS,
  type Bowl,
  bankLandIn,
  bankOf,
  basinIn,
  basinLand,
  bowlLine,
  CHANNEL_PRESETS,
  type Channel,
  channelAt,
  channelLine,
  channelsIn,
  channelsLand,
  DEFAULT_FILLET,
  filletIn,
  followChannel,
  inBowl,
  isOldLand,
  nearestSegment,
  newObject,
  OBJECT_PRESETS,
  OBJECTS,
  type ObjectPreset,
  objectsIn,
  POOLS,
  pathShape,
  presetOf,
  ROUGH,
  removeChannel,
  removeObject,
  SLOPE,
  setBank,
  setBowl,
  setChannel,
  setFillet,
  setPathEnds,
  setPathShape,
  WIDTH,
} from './basins.ts';
import type { Vortex } from './current.ts';
import { createEngine, type Wave as GenWave, type Look, type River, VORTEX_DISC, type World } from './engine.ts';
import { DOMAIN } from './glsl.ts';

declare const __BUILT__: string;

// ---- the things you add to the water, named as in Peytavie et al. 2019 where the paper has the thing: the river layer's calm, turbulent, ripple, wave, cascade and whirlpool, and our own wavemaker (a point or a line in the wave field) and boil. The catalog's names are presets: an item holds only its kind and numbers
type WaveItem = {
  kind: 'wavemaker';
  distance: number;
  angle: number;
  period: number;
  height: number;
  pulse: boolean;
  length: number;
  along: number;
};
type VortexItem = {
  kind: 'whirlpool' | 'boil';
  distance: number;
  angle: number;
  circulation: number;
  rate: number;
  radius: number;
  how: 'mean' | 'over';
};
/** calm (smooth swells), turbulent (ridged) and ripple (streaks along the current): one function on the GPU, three shapes */
type SurfaceItem = {
  kind: 'turbulent' | 'ripple';
  distance: number;
  angle: number;
  radius: number;
  how: 'mean' | 'over';
  amplitude: number;
  frequency: number;
  /** how fast it changes in place: 1 a 3 s cycle, 0 still (only the current moves it); absent is 1 */
  churn?: number;
};
/** wave (a standing crest across the current) and cascade (a level step with a plunge pool): one blend, a height */
type DropItem = {
  kind: 'wave' | 'cascade';
  distance: number;
  angle: number;
  radius: number;
  how: 'mean' | 'over';
  height: number;
  /** a wave only: degrees (0-360, world) along which its crest line runs; set once at placing, across the current there */
  direction?: number;
};
/** Calm: an explicit calming force, no shape of its own; it damps the water toward still and flat, `damping` 0 to 1 (Shawn: paint calm into agitated water) */
type CalmItem = {
  kind: 'calm';
  distance: number;
  angle: number;
  radius: number;
  how: 'mean' | 'over';
  damping: number;
};
type WaterItem = WaveItem | VortexItem | SurfaceItem | DropItem | CalmItem;
type WaterPreset = 'point' | 'line' | 'whirlpool' | 'boil' | 'calm' | 'turbulent' | 'ripple' | 'wave' | 'cascade';
/** what a surface kind sets in the river layer's function: its ridged share and its stretch along the current */
const SURFACE_SHAPE = { turbulent: [0.8, 1], ripple: [0.4, 4] } as const;
const isSurface = (w: WaterItem): w is SurfaceItem => w.kind === 'turbulent' || w.kind === 'ripple';
const isCalm = (w: WaterItem): w is CalmItem => w.kind === 'calm';
const isDrop = (w: WaterItem): w is DropItem => w.kind === 'wave' || w.kind === 'cascade';
const isVortex = (w: WaterItem): w is VortexItem => w.kind === 'whirlpool' || w.kind === 'boil';
const WATER_PRESETS: Record<
  WaterPreset,
  { label: string; help: string; make: (distance: number, angle: number) => WaterItem }
> = {
  point: {
    label: 'Point wavemaker',
    help: 'A point that sends out rings',
    make: (distance, angle) => ({
      kind: 'wavemaker',
      distance,
      angle,
      period: 0.9,
      height: 0.035,
      pulse: false,
      length: 0,
      along: 0,
    }),
  },
  line: {
    label: 'Line wavemaker',
    help: 'A line that sends out parallel crests',
    make: (distance, angle) => ({
      kind: 'wavemaker',
      distance,
      angle,
      period: 0.9,
      height: 0.035,
      pulse: false,
      length: 8,
      along: 90,
    }),
  },
  whirlpool: {
    label: 'Whirlpool',
    help: 'A funnel that swirls the waves',
    make: (distance, angle) => ({
      kind: 'whirlpool',
      distance,
      angle,
      circulation: 10,
      rate: 0,
      radius: 1,
      how: 'over',
    }),
  },
  boil: {
    label: 'Boil',
    help: 'An upwelling that domes and spreads',
    make: (distance, angle) => ({ kind: 'boil', distance, angle, circulation: 0, rate: 6, radius: 1, how: 'mean' }),
  },
  calm: {
    label: 'Calm',
    help: 'Calms the water: waves and chop die inside it',
    make: (distance, angle) => ({ kind: 'calm', distance, angle, radius: 3, how: 'mean', damping: 0.7 }),
  },
  turbulent: {
    label: 'Turbulent',
    help: 'Rough water, ridged',
    make: (distance, angle) => ({
      kind: 'turbulent',
      distance,
      angle,
      radius: 3,
      how: 'mean',
      amplitude: 0.9,
      frequency: 0.5,
    }),
  },
  ripple: {
    label: 'Ripples',
    help: 'Long streaks along the current',
    make: (distance, angle) => ({
      kind: 'ripple',
      distance,
      angle,
      radius: 3,
      how: 'mean',
      amplitude: 0.12,
      frequency: 0.9,
    }),
  },
  wave: {
    label: 'Wave',
    help: 'A standing crest across the current',
    make: (distance, angle) => ({ kind: 'wave', distance, angle, radius: 3, how: 'mean', height: 0.5, direction: 0 }),
  },
  cascade: {
    label: 'Cascade',
    help: 'A fall in the level, with a plunge pool below',
    make: (distance, angle) => ({ kind: 'cascade', distance, angle, radius: 3, how: 'mean', height: 0.9 }),
  },
};
/** the radius range of a surface, drop or vortex, m */
const RADIUS_MIN = 0.5;
const RADIUS_MAX = DOMAIN / 2; // up to the whole world (Shawn)
const WATER_PRESET_IDS = Object.keys(WATER_PRESETS) as WaterPreset[];
/** which preset an item is: its kind, a wavemaker by its form */
const waterPresetOf = (w: WaterItem): WaterPreset => (w.kind === 'wavemaker' ? (w.length ? 'line' : 'point') : w.kind);
const SURF = ['kind', 'distance', 'angle', 'radius', 'how', 'amplitude', 'frequency', 'churn'];
const DROP = ['kind', 'distance', 'angle', 'radius', 'how', 'height'];
const VORT = ['kind', 'distance', 'angle', 'circulation', 'rate', 'radius', 'how'];
const KEYS: Record<WaterItem['kind'], string[]> = {
  wavemaker: ['kind', 'distance', 'angle', 'period', 'height', 'pulse', 'length', 'along'],
  whirlpool: VORT,
  boil: VORT,
  calm: ['kind', 'distance', 'angle', 'radius', 'how', 'damping'],
  turbulent: SURF,
  ripple: SURF,
  wave: [...DROP, 'direction'],
  cascade: DROP,
};
const KIND_PRESET: Record<WaterItem['kind'], WaterPreset> = {
  wavemaker: 'point',
  whirlpool: 'whirlpool',
  boil: 'boil',
  calm: 'calm',
  turbulent: 'turbulent',
  ripple: 'ripple',
  wave: 'wave',
  cascade: 'cascade',
};

// ---- the state: Terrain's config (the land is the state) and the lab's two words
install();
const fallback = {
  version: 9,
  land: basinLand(BASINS[0] as Basin),
  sea: 0.5,
  visibility: DEFAULT_VISIBILITY,
  sky: { weather: { cloudCover: 0, windSpeed: 2, windDirection: 0 } },
  when: { date: '2026-06-21', time: 17, lat: 40 },
};
const start = readAddress(location.hash, fallback);
let config: Config = start.config;
type Lab = {
  swell: { height: number; period: number; direction: number };
  mirror: number;
  water: WaterItem[];
  inflow: number;
  outflow: number;
};
const lab: Lab = { swell: { height: 0, period: 8, direction: 0 }, mirror: 0.5, water: [], inflow: 0, outflow: 1 }; // 0.5: water's own reflection (Fresnel); 1 a perfect mirror
const notes = [...start.notes];
/** the lab's two words from the config: each thing read and checked, what cannot be used is said and left out */
/** waves read from an old address with a `skew`: converted to a `direction` once the current is known (in `changed`) */
const oldSkews: { w: DropItem; skew: number }[] = [];
function readLab(raw: Config): void {
  const m = raw.mirror;
  if (m !== undefined) {
    if (typeof m === 'number' && Number.isFinite(m)) lab.mirror = clamp(m, 0, 1);
    else notes.push(`the mirror (${JSON.stringify(m)}) is not a number, so it is ${lab.mirror}`);
  }
  const sw = raw.swell;
  if (sw !== undefined) {
    if (typeof sw !== 'object' || sw === null || Array.isArray(sw))
      notes.push(`the swell (${JSON.stringify(sw)}) is not {height, period, direction}, so there is no swell`);
    else
      for (const [k, lo, hi] of [
        ['height', 0, 1.5],
        ['period', 2, 12],
        ['direction', -180, 180],
      ] as const) {
        const v = (sw as Record<string, unknown>)[k];
        if (v === undefined) continue;
        if (typeof v === 'number' && Number.isFinite(v)) lab.swell[k] = clamp(v, lo, hi);
        else notes.push(`the swell's ${k} (${JSON.stringify(v)}) is not a number, so it is ${lab.swell[k]}`);
      }
  }
  for (const k of ['inflow', 'outflow'] as const) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) lab[k] = v;
    else notes.push(`the ${k} channel (${JSON.stringify(v)}) is not a channel number, so it is ${lab[k] + 1}`);
  }
  const water = raw.water;
  if (water !== undefined && !Array.isArray(water)) notes.push('water is not a list, so there is no water feature');
  else
    (water as unknown[] | undefined)?.forEach((w, i) => {
      let o = (w ?? {}) as Record<string, unknown>;
      let kind = o['kind'] as WaterItem['kind'] | 'vortex' | 'surface' | 'drop';
      // the old names (before the paper's): each is translated, with a note
      const old = (to: WaterItem['kind'], why: string, drop: string[] = []) => {
        notes.push(`water[${i}] has the old kind ${JSON.stringify(kind)}, which is now ${to} (${why})`);
        o = Object.fromEntries(Object.entries(o).filter(([k]) => !drop.includes(k)));
        kind = to;
      };
      const num = (k: string) => (typeof o[k] === 'number' ? (o[k] as number) : 0);
      if (kind === 'wave' && ('period' in o || 'pulse' in o || 'length' in o))
        old('wavemaker', 'a point or a line in the wave field');
      else if (kind === 'surface')
        old(num('turbulence') > 0.5 ? 'turbulent' : 'calm', 'turbulence over 0.5 is turbulent', [
          'turbulence',
          'stretch',
        ]);
      else if (kind === 'drop') old(num('height') > 0.4 ? 'cascade' : 'wave', 'a height over 0.4 m is a cascade');
      else if (kind === 'vortex')
        old(num('rate') > num('circulation') ? 'boil' : 'whirlpool', 'a rate over the circulation is a boil');
      if (!(kind in KIND_PRESET)) {
        notes.push(
          `water[${i}] has the kind ${JSON.stringify(kind)}, which is not a water kind (${Object.keys(KIND_PRESET).join(', ')}), so it is left out`,
        );
        return;
      }
      const kindOf = kind as WaterItem['kind'];
      const base = WATER_PRESETS[KIND_PRESET[kindOf]].make(0, 0);
      for (const [k, v] of Object.entries(o)) {
        if (kindOf === 'wave' && k === 'skew' && typeof v === 'number') oldSkews.push({ w: base as DropItem, skew: v });
        else if (!KEYS[kindOf].includes(k))
          notes.push(`water[${i}] has the property ${k}, which a ${kindOf} does not have, so it is ignored`);
        else if (k === 'how') {
          if (v === 'mean' || v === 'over') (base as { how: string }).how = v;
          else
            notes.push(
              `water[${i}].how (${JSON.stringify(v)}) is not mean or over, so it is ${(base as { how: string }).how}`,
            );
        } else if (k !== 'kind') {
          if (typeof v === (k === 'pulse' ? 'boolean' : 'number')) (base as Record<string, unknown>)[k] = v;
          else
            notes.push(`water[${i}].${k} (${JSON.stringify(v)}) is not the right kind of value, so it is the default`);
        }
      }
      lab.water.push(base);
    });
}
readLab(config);
/** the basin the land is (read from its banks), if it is one */
const basinNow = (): Basin | undefined => basinIn(config.land);
if (!basinNow() && isOldLand(config.land))
  notes.push(
    'this land is an old basin (the Channel, the Harbour, or channels with a pool in the middle): it still draws, as land, but is not a basin now. Choose a Basin again (Channels has a Harbour and a Straight preset).',
  );
/** which channels are In and Out of `n` (two or more): the lab's choice where it is a channel, else the first and the second, never the same */
const flowPair = (n: number): [number, number] => {
  const i = lab.inflow < n ? lab.inflow : 0;
  const o = lab.outflow < n && lab.outflow !== i ? lab.outflow : (i + 1) % n;
  return [i, o];
};
/** where the flow enters and leaves: the end of the inflow channel and of the outflow channel, none with fewer than two channels */
const courseNow = (): [number, number][] | undefined => {
  const cs = basinNow()?.channels;
  if (!cs || cs.length < 2) return undefined;
  const [i, o] = flowPair(cs.length);
  return [at(23, (cs[i] as { angle: number }).angle), at(23, (cs[o] as { angle: number }).angle)];
};
/** the flows' courses: a basin of separate pools has one for each, any other the flow In to Out */
const coursesNow = (): [number, number][][] => {
  const own = basinNow()?.courses;
  if (own) return own;
  const c = courseNow();
  return c ? [c] : [];
};
const said = new Set<string>();
/** a fallback said once in the messages, with what was used instead */
const saidOnce = (text: string): void => {
  if (said.has(text)) return;
  said.add(text);
  note(text);
};
/** the sky weather as an object: a named weather is its preset */
const weatherOf = (): Record<string, unknown> => {
  const w = config.sky?.weather;
  if (typeof w === 'string') {
    const p = WEATHER_PRESETS[w] as Record<string, unknown> | undefined;
    if (p) return p;
    saidOnce(
      `the weather ${JSON.stringify(w)} is not a named weather, so it has no wind or cloud: the wind is 2 m/s and the sky clear`,
    );
    return {};
  }
  return w && typeof w === 'object' ? (w as Record<string, unknown>) : {};
};
const windOf = (): number => {
  const v = weatherOf()['windSpeed'];
  if (typeof v === 'number') return v;
  saidOnce('the sky weather has no windSpeed, so the wind is 2 m/s');
  return 2;
};
const windDirOf = (): number => {
  const v = weatherOf()['windDirection'];
  return typeof v === 'number' ? v : 0;
};
const coverOf = (): number => {
  const v = weatherOf()['cloudCover'];
  if (typeof v === 'number') return v;
  saidOnce('the sky weather has no cloudCover, so the sky is clear (0)');
  return 0;
};
const setWeather = (cloudCover: number, windSpeed: number, windDirection = windDirOf()) => {
  config = { ...config, sky: { ...(config.sky ?? {}), weather: { cloudCover, windSpeed, windDirection } } };
};
const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

// ---- the engine
const canvas = document.getElementById('c') as HTMLCanvasElement;
let engine: ReturnType<typeof createEngine>;
try {
  engine = createEngine(canvas);
} catch (e) {
  fatal(`the water lab cannot start: ${e instanceof Error ? e.message : String(e)}`);
  throw e;
}
{
  const v = (config as Record<string, unknown>)['orbit'] as Record<string, unknown> | undefined;
  if (v) Object.assign(engine.cam, v); // a camera given in the address (yaw, pitch, dist, target): for pictures
}
let preview: Thing | null = null; // the thing being placed, shown at the pointer: in the world, never in the address
const waterNow = (): WaterItem[] => (preview && 'w' in preview ? [...lab.water, preview.w] : lab.water);
const worldNow = (): World => ({
  land: config.land,
  sea: config.sea,
  waves: waterNow().flatMap((w, i): GenWave[] =>
    w.kind === 'wavemaker'
      ? [
          {
            label: `${WATER_PRESETS[waterPresetOf(w)].label} ${i + 1}`,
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
  vortices: waterNow().flatMap((w): Vortex[] =>
    isVortex(w)
      ? [{ distance: w.distance, angle: w.angle, circulation: w.circulation, rate: w.rate, radius: w.radius }]
      : [],
  ),
  river: waterNow().flatMap((w, i): River[] => {
    const label = `${WATER_PRESETS[waterPresetOf(w)].label} ${i + 1}`;
    const b = { label, distance: w.distance, angle: w.angle };
    if (isCalm(w)) return [{ ...b, kind: 'calm', radius: w.radius, how: w.how, damping: w.damping }];
    if (isSurface(w)) {
      const [turbulence, stretch] = SURFACE_SHAPE[w.kind];
      return [
        {
          ...b,
          kind: 'surface',
          radius: w.radius,
          how: w.how,
          amplitude: w.amplitude,
          frequency: w.frequency,
          turbulence,
          stretch,
          churn: w.churn ?? 1,
        },
      ];
    }
    if (isDrop(w))
      return [
        {
          ...b,
          kind: 'drop',
          radius: w.radius,
          how: w.how,
          height: w.height,
          shape: w.kind,
          direction: w.kind === 'wave' ? (w.direction ?? 0) : 0,
        },
      ];
    if (isVortex(w)) return [{ ...b, kind: 'vortex', radius: w.radius, how: w.how, circulation: w.circulation }];
    return [];
  }),
  flow: coursesNow().length ? config.flow : 0,
  courses: coursesNow(),
});
type What = { land?: boolean; current?: boolean; reset?: boolean };
let shell: ReturnType<typeof createShell>;
const writeAddress = () => {
  const c = {
    version: 9,
    land: config.land,
    sea: config.sea,
    ...(config.flow ? { flow: config.flow } : {}),
    ...(config.visibility !== DEFAULT_VISIBILITY ? { visibility: config.visibility } : {}),
    sky: config.sky,
    when: { date: config.date, time: round(config.time), lat: round(config.lat, 2) },
    mirror: lab.mirror,
    ...(lab.swell.height > 0 ? { swell: lab.swell } : {}),
    inflow: lab.inflow,
    outflow: lab.outflow,
    water: lab.water,
  };
  history.replaceState(null, '', `#c=${encodeURIComponent(JSON.stringify(c))}`);
};
let pending: What | null = null;
/** something changed: the world is told (the land bakes when it changed, the current when it did), the address is written, the rows read again */
function changed(parts: string[], what: What = {}): void {
  pending = { ...(pending ?? {}), ...what };
  engine.setWorld(worldNow(), pending);
  pending = null;
  if (oldSkews.length) {
    // an old address: direction = the current's crossing where the wave stands + its skew, once
    for (const { w, skew } of oldSkews.splice(0)) {
      const [x, z] = at(w.distance, w.angle);
      w.direction = (((crossingAt(x, z) + skew) % 360) + 360) % 360;
      note(
        `a wave had a skew of ${skew} degrees from the current, which is now its own direction, ${w.direction} degrees`,
      );
    }
    engine.setWorld(worldNow(), {});
  }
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
    lightCol: lc,
  };
  return skyVal;
}
const lookNow = (): Look => {
  const s = skyNow();
  return {
    gain: 3,
    wind: windOf(),
    windDir: windDirOf(),
    mirror: lab.mirror,
    swell: lab.swell,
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
shell = createShell({
  page,
  widthKey: 'terrain.sheetWidth',
  messageParts: ['basin', 'water', 'objects'],
  onUp: () => select(null),
});
const { presets, more, refresher, refreshAll, pane } = shell;

const undoNotice = (text: string, was: { lab: Lab; config: Config }) =>
  notice('question', text, {
    buttons: [
      [
        'Undo',
        () => {
          Object.assign(lab, was.lab);
          config = was.config;
          changed(['basin', 'water', 'objects', 'sky'], { land: true, current: true, reset: true });
          refreshAll();
        },
      ],
    ],
    ms: 9000,
  });
const snapshotNow = () => structuredClone({ lab, config });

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
/** the slide of Primitives: one item in each pool (calm, turbulent, cascade over wave, whirlpool, ripples), a current along +x, the camera 30 degrees down, a high sun */
function slideOf(b: Basin): void {
  const kinds: WaterPreset[] = ['calm', 'turbulent', 'cascade', 'wave', 'whirlpool', 'ripple'];
  lab.water = kinds.map((k, i) => {
    const [x, z] = POOLS[i] as [number, number];
    const it = WATER_PRESETS[k].make(Math.hypot(x, z), (Math.atan2(z, x) * 180) / Math.PI);
    if (it.kind === 'wave') it.direction = 90; // the slide's current runs along +x, so a crest across it runs along z
    return 'radius' in it && it.kind !== 'whirlpool' ? { ...it, radius: 3 } : it;
  });
  config = {
    ...config,
    sea: b.sea ?? config.sea,
    flow: 3,
    time: 9.5,
    sky: { ...config.sky, weather: { cloudCover: 0, windSpeed: 3, windDirection: 0 } },
  };
  Object.assign(engine.cam, { yaw: 0, pitch: 30, dist: 27, target: [25, 25, 1.3] });
}
const basinRow = presetRow(() => {
  const was = snapshotNow();
  openPresets({
    title: 'Basin',
    tabs: [
      ['Basins', BASINS.map((b) => ({ id: b.name, name: b.name, help: b.help }))],
      ['Channels', CHANNEL_PRESETS.map((p) => ({ id: p.name, name: p.name, help: p.help }))],
    ],
    current: basinNow()?.name,
    preview: (id) => {
      const b = BASINS.find((x) => x.name === id);
      const p = CHANNEL_PRESETS.find((x) => x.name === id);
      if (!(b || p) || id === basinNow()?.name) return;
      const had = lab.water.length + objectsIn(config.land, basinNow()).length;
      config = {
        ...config,
        land: p
          ? channelsLand(p.channels, basinNow()?.channels ? filletIn(config.land) : DEFAULT_FILLET)
          : basinLand(b as Basin),
      };
      lab.water = [];
      lab.inflow = 0;
      lab.outflow = 1;
      if (b?.name === 'Primitives') slideOf(b);
      changed(['basin', 'water', 'objects', 'sky'], { land: true, current: true, reset: true });
      if (had) undoNotice(`Basin ${id}: what you had added is cleared`, was);
    },
    restore: () => {},
    keep: () => {},
    done: refreshAll,
  });
}, 'Basin');
const basinMore = more('Basin', basinPage, basinRow.row);
const basinBtn = basinMore.querySelector('.ico.more') as HTMLButtonElement;
presets.append(basinMore);
refresher(['basin'], () => basinRow.show(basinNow()?.name ?? 'Custom land'));
/** the most water a second the basin's flow can bring: 60 m3/s runs a 6 m channel 1.5 m deep at about 6 m/s, a torrent (Shawn: 3 was lazy) */
const FLOW_MAX = 60;
sliderRow(
  basinPage,
  'Flow',
  0,
  FLOW_MAX,
  0.1,
  () => config.flow,
  (v) => {
    config = { ...config, flow: v };
    changed(['basin'], { current: true });
  },
  (v) => (v ? `${v < 10 ? v.toFixed(1) : v.toFixed(0)} m³/s` : 'off'),
  ['basin'],
);
const flowWhy = para('');
refresher(['basin'], () => {
  const n = basinNow()?.channels?.length ?? 0;
  flowWhy.textContent =
    n >= 2
      ? 'Flow runs in at the channel marked In and out at the one marked Out.'
      : n === 1
        ? 'Flow is off: one channel has no outlet. Add a second channel.'
        : 'Flow is off: it needs a Channels basin, with one channel In and another Out.';
});
basinPage.append(flowWhy);
sliderRow(
  basinPage,
  'Fillet (m)',
  0,
  12,
  0.5,
  () => filletIn(config.land),
  (v) => {
    if (!basinNow()?.channels) return;
    setFillet(config.land, v);
    changed(['basin'], { land: true, current: true, reset: true });
  },
  (v) => (v ? `${v.toFixed(1)} m` : 'sharp'),
  ['basin'],
);
const roundRow = basinPage.lastElementChild as HTMLElement;
// roughness is one warp for all the land's banks: here once, above the channels (a channel's section has its slope)
const roughOf = () => basinNow()?.channels?.[0];
const putRough = (b: { roughness?: number; size?: number }) => {
  const c = roughOf();
  if (!c) return;
  setChannel(config.land, 0, { ...c, ...b });
  changed(['basin'], { land: true, current: true, reset: true });
};
const roughSyncs = [
  sliderRow(
    basinPage,
    'Roughness',
    0,
    ROUGH.max,
    0.05,
    () => roughOf()?.roughness ?? 0,
    (v) => putRough({ roughness: v }),
    metres,
    ['basin'],
  ),
  sliderRow(
    basinPage,
    'Roughness size',
    ROUGH.size.min,
    ROUGH.size.max,
    0.1,
    () => roughOf()?.size ?? ROUGH.size.default,
    (v) => putRough({ size: v }),
    metres,
    ['basin'],
  ),
];
const roughRows = [...basinPage.children].slice(-2) as HTMLElement[];
refresher(['basin'], () => {
  for (const r of roughRows) r.hidden = !basinNow()?.channels;
});
void roughSyncs;
refresher(['basin'], () => {
  roundRow.hidden = !basinNow()?.channels;
});
// Basin's Bowl section: the hole's radius, how oval it is and its turn, and its one bank (the values are read back from the land)
const bowlBox = el('div');
const bowlBlock = block('Bowl', bowlBox);
basinPage.append(bowlBlock);
const bowlNow = (): Bowl | undefined => basinNow()?.bowl;
const putBowl = (v: Partial<Bowl>) => {
  const b = bowlNow();
  if (!b) return;
  setBowl(config.land, { ...b, ...v });
  changed(['basin'], { land: true, current: true, reset: true });
};
const bowlFallback: Bowl = {
  radius: 7,
  oval: 1,
  turn: 0,
  slope: SLOPE.default,
  roughness: 0,
  size: ROUGH.size.default,
};
const bowlSyncs = [
  sliderRow(
    bowlBox,
    'Radius',
    BOWL_LIMITS.radius.min,
    BOWL_LIMITS.radius.max,
    0.5,
    () => (bowlNow() ?? bowlFallback).radius,
    (v) => putBowl({ radius: v }),
    metres,
    null,
  ),
  sliderRow(
    bowlBox,
    'Oval',
    BOWL_LIMITS.oval.min,
    BOWL_LIMITS.oval.max,
    0.05,
    () => (bowlNow() ?? bowlFallback).oval,
    (v) => putBowl({ oval: v }),
    (v) => v.toFixed(2),
    null,
  ),
  sliderRow(
    bowlBox,
    'Turn',
    BOWL_LIMITS.turn.min,
    BOWL_LIMITS.turn.max,
    1,
    () => (bowlNow() ?? bowlFallback).turn,
    (v) => putBowl({ turn: v }),
    (v) => `${Math.round(v)}\u00b0`,
    null,
  ),
  ...bankSliders(
    bowlBox,
    () => bowlNow() ?? bowlFallback,
    (v) => putBowl(v),
  ),
];
refresher(['basin'], () => {
  bowlBlock.hidden = !bowlNow();
  for (const sync of bowlSyncs) sync();
});
bowlBlock.hidden = !bowlNow();
// Basin's Channels section: each channel's angle and width, which is In and which Out, and Add and Remove
const channelsBox = el('div');
const channelsBlock = block('Channels', channelsBox);
basinPage.append(channelsBlock);
let channelsKey = '';
let channelSyncs: (() => void)[] = [];
/** what lies in channel `i` of `before` moves with it into `next`: each water item and object, by its place on the old land (the moves are returned, to run once the channel is set) */
function followers(before: Channel[], i: number, next: Channel): (() => void)[] {
  const junction = filletIn(config.land);
  const go: (() => void)[] = [];
  const to = (x: number, z: number) => followChannel(before, i, next, junction, x, z);
  const spotOf = (p: Spot) => {
    const [x, z] = at(p.distance, p.angle);
    const q = to(x, z);
    if (q)
      go.push(() => {
        setSpot2(p, q[0], q[1]);
        const w = p as Partial<DropItem>;
        if (w.kind === 'wave') w.direction = ((Math.round((w.direction ?? 0) + q[2]) % 360) + 360) % 360; // its direction turns with the channel
      });
  };
  for (const w of lab.water) spotOf(w);
  for (const o of objectsNow()) {
    if (o.op === 'path') {
      const pts = (o as unknown as { points: { distance: number; angle: number }[] }).points;
      const moved = pts.map((p) => to(...at(p.distance, p.angle)));
      if (moved.some((q) => q))
        go.push(() => {
          const now = pts.map((p) => at(p.distance, p.angle));
          const out = pts.map((_, k) => moved[k] ?? now[k]) as [number, number][];
          setPathEnds(
            o,
            out[0]?.[0] ?? 0,
            out[0]?.[1] ?? 0,
            out[out.length - 1]?.[0] ?? 0,
            out[out.length - 1]?.[1] ?? 0,
          );
        });
    } else spotOf(o as unknown as Spot);
  }
  return go;
}
const setSpot2 = (p: Spot, x: number, z: number) => {
  p.distance = round(Math.hypot(x, z), 3);
  p.angle = round((deg(Math.atan2(z, x)) + 360) % 360, 3);
};
/** a bank's three sliders: Slope (10 degrees a beach to 90 a wall; soil under 30, rock above), Roughness (m) and Roughness size (m) */
function bankSliders(
  g: HTMLElement,
  now: () => Bank,
  put: (b: Partial<Bank>) => void,
  withRough = true,
): (() => void)[] {
  const all = [
    sliderRow(
      g,
      'Slope',
      SLOPE.min,
      SLOPE.max,
      1,
      () => now().slope,
      (v) => put({ slope: v }),
      (v) => `${Math.round(v)}\u00b0`,
      null,
    ),
    sliderRow(
      g,
      'Roughness',
      0,
      ROUGH.max,
      0.05,
      () => now().roughness,
      (v) => put({ roughness: v }),
      metres,
      null,
    ),
    sliderRow(
      g,
      'Roughness size',
      ROUGH.size.min,
      ROUGH.size.max,
      0.1,
      () => now().size,
      (v) => put({ size: v }),
      metres,
      null,
    ),
  ];
  return withRough ? all : all.slice(0, 1);
}
const channelsChanged = () => changed(['basin'], { land: true, current: true, reset: true });
function channelsView(): void {
  const cs = basinNow()?.channels;
  channelsBlock.hidden = !cs;
  if (!cs) {
    channelsKey = '';
    return;
  }
  const key = `${cs.length}|${lab.inflow}|${lab.outflow}`;
  if (key === channelsKey) {
    for (const sync of channelSyncs) sync();
    return;
  }
  channelsKey = key;
  channelSyncs = [];
  const kids: HTMLElement[] = cs.map((_, i) => {
    const g = el('div');
    const now = (): Channel => basinNow()?.channels?.[i] ?? { angle: 0, width: WIDTH.default };
    const put = (c: Partial<Channel>) => {
      const before = basinNow()?.channels ?? [];
      const next = { ...now(), ...c };
      const moves = followers(before, i, next);
      setChannel(config.land, i, next);
      for (const go of moves) go();
      channelsChanged();
    };
    channelSyncs.push(
      sliderRow(
        g,
        'Angle',
        0,
        359,
        1,
        () => (Math.round(now().angle) + 360) % 360,
        (v) => put({ angle: v }),
        (v) => `${Math.round(v)}°`,
        null,
      ),
      sliderRow(
        g,
        'Width',
        WIDTH.min,
        WIDTH.max,
        0.5,
        () => now().width,
        (v) => put({ width: v }),
        metres,
        null,
      ),
      sliderRow(
        g,
        'Flare',
        -90,
        90,
        1,
        () => now().flare ?? 0,
        (v) => put({ flare: v }),
        (v) => `${Math.round(v)}°`,
        null,
      ),
      sliderRow(
        g,
        'Flare from',
        0,
        40,
        0.5,
        () => now().flareFrom ?? 0,
        (v) => put({ flareFrom: v }),
        metres,
        null,
      ),
      sliderRow(
        g,
        'Turns',
        0,
        6,
        1,
        () => now().turns ?? 0,
        (v) => put({ turns: v }),
        (v) => String(Math.round(v)),
        null,
      ),
      sliderRow(
        g,
        'Strength',
        0,
        8,
        0.5,
        () => now().strength ?? 0,
        (v) => put({ strength: v }),
        metres,
        null,
      ),
      sliderRow(
        g,
        'Randomness',
        0,
        99,
        1,
        () => now().seed ?? 0,
        (v) => put({ seed: v }),
        (v) => String(Math.round(v)),
        null,
      ),
    );
    channelSyncs.push(
      ...bankSliders(
        g,
        () => ({
          slope: now().slope ?? SLOPE.default,
          roughness: now().roughness ?? 0,
          size: now().size ?? ROUGH.size.default,
        }),
        put,
        false,
      ),
    );
    g.append(
      row(
        '',
        chip('Shuffle', () => put({ seed: Math.floor(Math.random() * 100) })),
      ),
    );
    const [fi, fo] = cs.length >= 2 ? flowPair(cs.length) : [-1, -1];
    const isIn = i === fi;
    const isOut = i === fo;
    const inChip = chip('In', () => {
      if (isIn) return;
      lab.outflow = isOut ? fi : fo; // the In and the Out swap when In is put on the Out
      lab.inflow = i;
      channelsChanged();
    });
    const outChip = chip('Out', () => {
      if (isOut) return;
      lab.inflow = isIn ? fo : fi;
      lab.outflow = i;
      channelsChanged();
    });
    lit(inChip, isIn);
    lit(outChip, isOut);
    const flowChips = cs.length >= 2 ? [inChip, outChip] : [];
    const remove =
      cs.length > 1
        ? [
            chip('Remove', () => {
              removeChannel(config.land, i);
              if (lab.inflow > i) lab.inflow--;
              if (lab.outflow > i) lab.outflow--;
              channelsChanged();
            }),
          ]
        : [];
    const head = row(`Channel ${i + 1}`, ...flowChips, ...remove);
    const wrap = el('div');
    wrap.append(head, g);
    return wrap;
  });
  kids.push(
    row(
      '',
      chip('Add channel', () => {
        const angles = cs.map((c) => (c.angle + 360) % 360).sort((x, y) => x - y);
        let at0 = 0;
        let gap = -1;
        angles.forEach((x, k) => {
          const next = k + 1 < angles.length ? (angles[k + 1] as number) : (angles[0] as number) + 360;
          if (next - x > gap) {
            gap = next - x;
            at0 = x + (next - x) / 2;
          }
        });
        addChannel(config.land, { angle: Math.round(at0) % 360, width: WIDTH.default });
        channelsChanged();
      }),
    ),
  );
  channelsBox.replaceChildren(...kids);
}
refresher(['basin'], channelsView);
channelsView();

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
// Still the water: the simulation's water is set flat and at rest at once (the land, the things and the settings stay), and everything that drives it starts again
// from calm: for churn left by something just removed or moved (Shawn)
waterPage.append(
  row(
    'Reset',
    chip('Still the water', () => {
      engine.reset();
      notice('hint', 'The water is still; what drives it starts again', { ms: 2500 });
    }),
  ),
);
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
  windDirOf,
  (v) => {
    setWeather(coverOf(), windOf(), v);
    changed([]);
  },
  (v) => `${Math.round(v)}°`,
  ['sky'],
);
sliderRow(
  waterPage,
  'Swell height',
  0,
  1.5,
  0.05,
  () => lab.swell.height,
  (v) => {
    lab.swell.height = v;
    changed([]);
  },
  (v) => (v ? `${v.toFixed(2)} m` : 'off'),
  ['sky'],
);
sliderRow(
  waterPage,
  'Swell period',
  2,
  12,
  0.5,
  () => lab.swell.period,
  (v) => {
    lab.swell.period = v;
    changed([]);
  },
  (v) => `${v} s`,
  ['sky'],
);
sliderRow(
  waterPage,
  'Swell direction',
  -180,
  180,
  1,
  () => lab.swell.direction,
  (v) => {
    lab.swell.direction = v;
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
waterPage.append(
  para(
    'The rows are folded in order, top first. The order matters only around Over rows, which are set over what is above them.',
  ),
  waterList,
);

// Objects
const objectsPage = pane('Objects');
const objectsSum = el('span', 'built');
presets.append(more('Objects', objectsPage, row('Objects', objectsSum)));
const objectList = el('div', 'items');
objectsPage.append(objectList);

// ---- the pages of one thing: its sliders, Place and Remove
type Thing = { w: WaterItem } | { o: Step };
type Handle = { x: number; z: number; round?: boolean; drag: (x: number, z: number) => void };
let selected: Thing | null = null; // its detail page is open: it is drawn and has grips
let selectedBank = -1;
let hovered: Pick | null = null;
/** when the pointer came onto the pick it is on now (ms): the preselection pulses from then (preselectAlpha) */
let hoverSince = 0;
let dragging: Handle | null = null;
const rows: { t: Thing; btn: HTMLButtonElement }[] = [];
type Spot = { distance: number; angle: number };
/** a path wall's place is its middle, read from and written to its points */
const pathSpot = (st: Step): Spot => ({
  get distance() {
    return pathShape(st).distance;
  },
  set distance(v) {
    const p = pathShape(st);
    setPathShape(st, v, p.angle, p.length, p.turn);
  },
  get angle() {
    return pathShape(st).angle;
  },
  set angle(v) {
    const p = pathShape(st);
    setPathShape(st, p.distance, v, p.length, p.turn);
  },
});
const objectsNow = (): Step[] => objectsIn(config.land, basinNow());
let armed: Thing | null = null; // Place pressed: a drag on the canvas sets the place
let openSync: (() => void) | null = null;
const placeOf = (t: Thing): Spot => ('w' in t ? t.w : t.o.op === 'path' ? pathSpot(t.o) : (t.o as unknown as Spot));
const nameOf = (t: Thing, i: number) =>
  'w' in t
    ? `${WATER_PRESETS[waterPresetOf(t.w)].label} ${i + 1}`
    : `${OBJECTS[presetOf(t.o, config.sea)].label} ${i + 1}`;
const stateParts = (t: Thing) => ('w' in t ? ['water'] : ['objects', 'land']) as string[];
const touch = (t: Thing, geometry: boolean) =>
  changed(stateParts(t), 'w' in t ? { current: isVortex(t.w) } : geometry ? { land: true, current: true } : {});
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
    f.append(para(WATER_PRESETS[waterPresetOf(w)].help));
    if (w.kind === 'wavemaker') {
      add(
        'Period',
        0.4,
        12,
        0.05,
        () => w.period,
        (v) => (w.period = v),
        (v) => `${v.toFixed(2)} s`,
      );
      add(
        'Strength',
        0.001,
        1.5,
        0.001,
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
          50,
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
    } else if (isCalm(w)) {
      add(
        'Damping',
        0,
        1,
        0.01,
        () => w.damping,
        (v) => (w.damping = v),
        (v) => `${Math.round(v * 100)}%`,
        false,
      );
    } else if (isSurface(w)) {
      add(
        'Amplitude',
        0.005,
        1.5,
        0.005,
        () => w.amplitude,
        (v) => (w.amplitude = v),
        (v) => `${(v * 100).toFixed(1)} cm`,
        false,
      );
      add(
        'Frequency',
        0.1,
        5,
        0.1,
        () => w.frequency,
        (v) => (w.frequency = v),
        (v) => `${v.toFixed(1)} /m`,
        false,
      );
      add(
        'Churn',
        0,
        4,
        0.1,
        () => w.churn ?? 1,
        (v) => (w.churn = v),
        (v) => (v === 0 ? 'still' : `${v.toFixed(1)}x`),
        false,
      );
    } else if (isDrop(w)) {
      add(
        'Height',
        0.02,
        1.5,
        0.01,
        () => w.height,
        (v) => (w.height = v),
        (v) => `${v.toFixed(2)} m`,
        false,
      );
      if (w.kind === 'wave')
        add(
          'Direction',
          0,
          360,
          1,
          () => w.direction ?? 0,
          (v) => (w.direction = v),
          (v) => `${v.toFixed(0)}\u00b0`,
          false,
        );
    } else {
      if (w.kind === 'whirlpool') {
        add(
          'Strength',
          0.1,
          100,
          0.1,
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
      } else
        add(
          'Upwelling',
          0,
          60,
          0.1,
          () => w.rate,
          (v) => (w.rate = v),
          (v) => v.toFixed(1),
        );
      add(
        'Radius',
        0.4,
        RADIUS_MAX / VORTEX_DISC, // its disc (VORTEX_DISC x the radius) up to the whole world
        0.1,
        () => w.radius,
        (v) => (w.radius = v),
        metres,
      );
    }
    if (isSurface(w) || isDrop(w) || isCalm(w))
      add(
        'Radius',
        RADIUS_MIN,
        RADIUS_MAX,
        0.1,
        () => w.radius,
        (v) => (w.radius = v),
        metres,
        false,
      );
    if (w.kind !== 'wavemaker') {
      const how = [chip('Mean', () => setHow('mean')), chip('Over', () => setHow('over'))];
      const setHow = (h: 'mean' | 'over') => {
        w.how = h;
        for (const [i, b] of how.entries()) lit(b, (i === 0) === (h === 'mean'));
        touch(t, false);
      };
      for (const [i, b] of how.entries()) lit(b, (i === 0) === (w.how === 'mean'));
      f.append(row('How', ...how));
    }
    const move = (by: number) => () => {
      const i = lab.water.indexOf(w);
      const j = i + by;
      if (j < 0 || j >= lab.water.length) return;
      lab.water[i] = lab.water[j] as WaterItem;
      lab.water[j] = w;
      shell.up();
      changed(['water']);
      lists();
    };
    f.append(row('Order', chip('Earlier', move(-1)), chip('Later', move(1))));
  } else {
    const o = t.o;
    f.append(para(OBJECTS[presetOf(o, config.sea)].help));
    if (o.op === 'path') {
      add(
        'Length',
        1,
        12,
        0.05,
        () => pathShape(o).length,
        (v) => {
          const p = pathShape(o);
          setPathShape(o, p.distance, p.angle, v, p.turn);
        },
        (v) => `${v.toFixed(2)} m`,
      );
      add(
        'Angle',
        -90,
        90,
        1,
        () => pathShape(o).turn,
        (v) => {
          const p = pathShape(o);
          setPathShape(o, p.distance, p.angle, p.length, v);
        },
        (v) => `${Math.round(v)}°`,
      );
    } else {
      const own = o as unknown as { radius: number; height: number };
      add(
        'Size',
        0.1,
        5,
        0.05,
        () => own.radius,
        (v) => (own.radius = v),
        (v) => `${v.toFixed(2)} m`,
      );
      add(
        'Height',
        0.05,
        3,
        0.01,
        () => own.height,
        (v) => (own.height = v),
        (v) => `${v.toFixed(2)} m`,
      );
    }
  }
  const p = placeOf(t);
  add(
    'Distance',
    0,
    DOMAIN / 2,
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
    else removeObject(config.land, t.o);
    armed = null;
    shell.up();
    changed(['water', 'objects'], { land: 'o' in t, current: true });
    lists();
  };
  const dup = el('button', 'btn', 'Duplicate');
  dup.type = 'button';
  dup.onclick = () => {
    // a new placement of an identical copy: it follows the pointer and a click puts it down, as Add does
    cancelAdd();
    select(null);
    openSync = null;
    armed = null;
    adding = { group: 'copy', of: t };
    shell.shut();
    notice('hint', 'Click the water to place the copy', { ms: 4000 });
  };
  f.append(row('Place', placeBtn, dup, remove));
  const sync = () => {
    for (const s of syncs) s();
  };
  (f as HTMLElement & { sync?: () => void }).sync = sync;
  return f;
}
function lists(): void {
  rows.length = 0;
  const fill = (into: HTMLElement, things: Thing[], none: string, sum: HTMLElement) => {
    into.replaceChildren(
      ...(things.length
        ? things.map((t, i) => {
            const form = formOf(t);
            const r = more(nameOf(t, i), form, row(nameOf(t, i)));
            const mb = r.querySelector<HTMLButtonElement>('.ico.more');
            if (mb) rows.push({ t, btn: mb });
            mb?.addEventListener('click', () => {
              openSync = (form as HTMLElement & { sync?: () => void }).sync ?? null;
              select(t);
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
    objectsNow().map((o) => ({ o })),
    'No object: Add, Objects.',
    objectsSum,
  );
}
lists();

// ---- Add: the catalog (Terrain's picker), then a click on the water places the thing
/** what a placement makes: a new preset from Add, or a copy of a thing (Duplicate on its page) */
type Adding =
  | { group: 'water'; preset: WaterPreset }
  | { group: 'object'; kind: ObjectPreset }
  | { group: 'copy'; of: Thing };
let adding: Adding | null = null;
const openAdd = () => {
  openPresets({
    title: 'Add',
    tabs: [
      [
        'Water',
        WATER_PRESET_IDS.map((id) => ({
          id: `water:${id}`,
          name: WATER_PRESETS[id].label,
          help: WATER_PRESETS[id].help,
        })),
      ],
      ['Objects', OBJECT_PRESETS.map((k) => ({ id: `object:${k}`, name: OBJECTS[k].label, help: OBJECTS[k].help }))],
    ],
    preview: (id) => {
      const [group, what] = id.split(':') as [string, string];
      cancelAdd();
      select(null);
      openSync = null;
      adding = { group, ...(group === 'water' ? { preset: what } : { kind: what }) } as Adding;
      armed = null;
      shell.shut();
      notice('hint', 'Click the water to place it', { ms: 5000 });
    },
    restore: cancelAdd,
    keep: () => {},
  });
};
const addBtn = el('button', 'btn glass', '+');
addBtn.id = 'addbtn';
addBtn.title = 'Add';
addBtn.setAttribute('aria-label', 'Add');
addBtn.type = 'button';
addBtn.onclick = openAdd;
document.body.append(addBtn);
/** the thing being added, as it would be at a place of the water (not yet in the lab) */
function made(a: Adding, x: number, z: number): Thing {
  if (a.group === 'copy') {
    // an identical copy (every number, a wave's direction too), moved to the place
    const t: Thing = 'w' in a.of ? { w: structuredClone(a.of.w) } : { o: structuredClone(a.of.o) };
    setSpot(t, x, z);
    return t;
  }
  const distance = Math.min(DOMAIN / 2, round(Math.hypot(x, z), 2));
  const angle = round(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360, 1);
  if (a.group === 'water') {
    const w = WATER_PRESETS[a.preset].make(distance, angle);
    if (w.kind === 'wave') w.direction = crossingAt(x, z); // set once, here: across the current at this spot
    return { w };
  }
  return { o: newObject(a.kind, config.sea, distance, angle) };
}
/** the pointer is over the water while adding: the preview follows it */
function showPreview(x: number, z: number): void {
  if (!adding) return;
  if (preview) setSpot(preview, x, z);
  else preview = made(adding, x, z);
  if ('w' in preview) changed(['water'], { current: isVortex(preview.w) });
}
/** Escape or another entry: the adding is dropped with its preview */
function cancelAdd(): void {
  const had = preview && 'w' in preview;
  adding = null;
  preview = null;
  if (had) changed(['water'], { current: true });
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && adding) cancelAdd();
});
/** a click on the water with something chosen to add */
function place(x: number, z: number): void {
  const a = adding;
  if (!a) return;
  const t = made(a, x, z);
  cancelAdd();
  if ('w' in t) lab.water.push(t.w);
  else config = { ...config, land: addObject(config.land, t.o) };
  changed(['water', 'objects', 'land'], { land: 'o' in t, current: true });
  lists();
  const list = 'w' in t ? waterList : objectList;
  const mores = list.querySelectorAll<HTMLButtonElement>('.ico.more');
  shell.open();
  mores[mores.length - 1]?.click();
}

// ---- selection, hover and handles: one pick function (a point of the water plane to a thing or a bank), used by hover, click and the grips
type Pick = { t: Thing; h?: Handle } | { bank: number };
const same = (a: Thing, b: Thing) => ('w' in a && 'w' in b ? a.w === b.w : 'o' in a && 'o' in b && a.o === b.o);
/** the direction (degrees, 0-360, world) of a crest square across the current at (x, z), m from the middle; 0 where there is no current. A function declaration, so it is defined from the start */
function crossingAt(x: number, z: number): number {
  const [ux, uz] = engine.currentAt(x + DOMAIN / 2, z + DOMAIN / 2);
  if (Math.hypot(ux, uz) <= 0.03) return 0;
  return Math.round((deg(Math.atan2(uz, ux)) + 450) % 360);
}
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const allThings = (): Thing[] => [...lab.water.map((w) => ({ w })), ...objectsNow().map((o) => ({ o }))];
const select = (t: Thing | null) => {
  selected = t;
  selectedBank = -1;
  if (!t) hovered = null;
};
const turnOf = (a: number) => ((((a + 90) % 180) + 180) % 180) - 90;
/** a thing's centre, x and z in metres from the middle. A function declaration, so it is defined from the start: a detail page built on load calls it */
function centreOf(t: Thing): [number, number] {
  const p = placeOf(t);
  return at(p.distance, p.angle);
}
const setSpot = (t: Thing, x: number, z: number) => {
  const d = round(Math.min(DOMAIN / 2, Math.hypot(x, z)), 2);
  const a = round((deg(Math.atan2(z, x)) + 360) % 360, 1);
  if ('o' in t && t.o.op === 'path') {
    const p = pathShape(t.o);
    setPathShape(t.o, d, a, p.length, p.turn);
  } else {
    const p = placeOf(t);
    p.distance = d;
    p.angle = a;
  }
};
/** a thing as drawn and grabbed: a ring (cone, vortex, point wave) or a line (breakwater, line wave), and its grips */
function shapeOf(t: Thing): {
  ring?: [number, number, number];
  line?: [[number, number], [number, number]];
  /** a grip along the whole line: dragging it moves the thing by the pointer's travel */
  grab?: Handle;
  handles: Handle[];
} {
  const [cx, cz] = centreOf(t);
  const handles: Handle[] = [{ x: cx, z: cz, drag: (x, z) => setSpot(t, x, z) }];
  if ('w' in t) {
    const w = t.w;
    if (isSurface(w) || isDrop(w) || isCalm(w)) {
      handles.push({
        x: cx + w.radius,
        z: cz,
        drag: (x, z) => (w.radius = clamp(Math.hypot(x - cx, z - cz), RADIUS_MIN, RADIUS_MAX)),
      });
      let crest: [[number, number], [number, number]] | undefined;
      let grab: Handle | undefined;
      if (w.kind === 'wave') {
        const cr = rad(w.direction ?? 0); // the crest line's own direction, in the world
        const a = cr - Math.PI / 2; // its downstream side
        const r = w.radius + 0.5;
        crest = [
          [cx - w.radius * Math.cos(cr), cz - w.radius * Math.sin(cr)],
          [cx + w.radius * Math.cos(cr), cz + w.radius * Math.sin(cr)],
        ];
        let off: [number, number] | undefined;
        grab = {
          x: cx,
          z: cz,
          drag: (x, z) => {
            off ??= [x - cx, z - cz];
            setSpot(t, x - off[0], z - off[1]);
          },
        };
        handles.push({
          x: cx + r * Math.cos(a),
          z: cz + r * Math.sin(a),
          round: true,
          drag: (x, z) => {
            w.direction = Math.round((deg(Math.atan2(z - cz, x - cx)) + 450) % 360); // the grip sits on the downstream side: direction = its angle + 90
          },
        });
      }
      return { ring: [cx, cz, w.radius], ...(crest ? { line: crest } : {}), ...(grab ? { grab } : {}), handles };
    }
    if (isVortex(w)) {
      handles.push({ x: cx + w.radius, z: cz, drag: (x, z) => (w.radius = clamp(Math.hypot(x - cx, z - cz), 0.4, 3)) });
      return { ring: [cx, cz, w.radius], handles };
    }
    if (!w.length) return { ring: [cx, cz, 0.45], handles };
    const hx = (Math.cos(rad(w.along)) * w.length) / 2;
    const hz = (Math.sin(rad(w.along)) * w.length) / 2;
    const end = (sign: number): Handle => ({
      x: cx + sign * hx,
      z: cz + sign * hz,
      drag: (x, z) => {
        w.along = (deg(Math.atan2((z - cz) * sign, (x - cx) * sign)) + 360) % 360;
        w.length = clamp(2 * Math.hypot(x - cx, z - cz), 1, 16);
      },
    });
    handles.push(end(1), end(-1), {
      x: cx + 2 * Math.cos(rad(w.along - 90)),
      z: cz + 2 * Math.sin(rad(w.along - 90)),
      round: true,
      drag: (x, z) => (w.along = (deg(Math.atan2(z - cz, x - cx)) + 450) % 360),
    });
    return {
      line: [
        [cx - hx, cz - hz],
        [cx + hx, cz + hz],
      ],
      handles,
    };
  }
  const o = t.o;
  if (o.op === 'path') {
    const pts = (o as unknown as { points: { distance: number; angle: number }[] }).points;
    const a = at(pts[0]?.distance ?? 0, pts[0]?.angle ?? 0);
    const b = at(pts[pts.length - 1]?.distance ?? 0, pts[pts.length - 1]?.angle ?? 0);
    const turn = pathShape(o).turn;
    handles.push(
      { x: a[0], z: a[1], drag: (x, z) => setPathEnds(o, x, z, b[0], b[1]) },
      { x: b[0], z: b[1], drag: (x, z) => setPathEnds(o, a[0], a[1], x, z) },
      {
        x: cx + 1.6 * Math.cos(rad(turn)),
        z: cz + 1.6 * Math.sin(rad(turn)),
        round: true,
        drag: (x, z) => {
          const p = pathShape(o);
          setPathShape(o, p.distance, p.angle, p.length, turnOf(deg(Math.atan2(z - cz, x - cx))));
        },
      },
    );
    return { line: [a, b], handles };
  }
  const own = o as unknown as { radius: number };
  handles.push({ x: cx + own.radius, z: cz, drag: (x, z) => (own.radius = clamp(Math.hypot(x - cx, z - cz), 0.1, 5)) });
  return { ring: [cx, cz, own.radius], handles };
}
const sameGrip = (a: Handle, b: Handle) => a.x === b.x && a.z === b.z;
/** the same pick: the same thing and grip, or the same bank */
function samePick(a: Pick | null, b: Pick | null): boolean {
  if (!a || !b) return a === b;
  if ('bank' in a || 'bank' in b) return 'bank' in a && 'bank' in b && a.bank === b.bank;
  return same(a.t, b.t) && (a.h && b.h ? sameGrip(a.h, b.h) : a.h === b.h);
}
/** a preselection's opacity: on hover it rises to full (1) in 0.15 s, then settles to 0.55 over 0.6 s, and stays there (always visible). Shawn: 0.8 was not enough */
function preselectAlpha(now: number): number {
  const t = (now - hoverSince) / 1000;
  return t < 0.15 ? 0.55 + 0.45 * (t / 0.15) : t < 0.75 ? 1 - 0.45 * ((t - 0.15) / 0.6) : 0.55;
}
/** the handles' colour: Terrain's gold (ui.ts GOLD, #f2c46d) */
const HANDLE_RGB = '242,196,109';
const toSegment = (x: number, z: number, a: [number, number], b: [number, number]) => {
  const ex = b[0] - a[0];
  const ez = b[1] - a[1];
  const k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  return Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k);
};
/** the one pick, for hover, click and drag: the most specific thing under the pointer wins. 1 a grip or a grip line (a ring or a wall's edge) of any thing, within a few pixels, the nearest; 2 a thing whose area holds the pointer, the smallest; 3 a bank; 4 open space */
function pickAt(px: number, py: number): Pick | null {
  const toLine = (pts: [number, number][]) => {
    const q = pts.map(([qx, qz]) => engine.screenOf(qx, qz));
    let d = Infinity;
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1];
      const b = q[i];
      if (a && b) d = Math.min(d, toSegment(px, py, a as [number, number], b as [number, number]));
    }
    return d;
  };
  let near: { t: Thing; h?: Handle } | null = null;
  let nd = Infinity;
  let chosenBank = -1;
  for (const t of allThings()) {
    const s = shapeOf(t);
    // the selection's grips win a near tie (6 px): only they drag, so a grab beside the selection should reach them, not a hovered neighbour's
    const lead = selected && same(selected, t) ? 6 : 0;
    for (const h of s.handles) {
      const q = engine.screenOf(h.x, h.z);
      const raw = q ? Math.hypot(q[0] - px, q[1] - py) : Infinity;
      const d = raw - lead;
      if (raw < 12 && d < nd) {
        nd = d;
        near = { t, h };
      }
    }
    const ring = s.ring;
    const edge = ring
      ? toLine(
          Array.from({ length: 49 }, (_, n): [number, number] => [
            ring[0] + ring[2] * Math.cos((n / 48) * 2 * Math.PI),
            ring[1] + ring[2] * Math.sin((n / 48) * 2 * Math.PI),
          ]),
        )
      : Infinity;
    const lineD = s.line ? toLine(s.line) : Infinity;
    if (edge < 6 && edge + 3 < nd) {
      nd = edge + 3; // a grip beats an edge that is as near
      near = { t };
    }
    if (lineD < 6 && lineD + 3 < nd) {
      nd = lineD + 3;
      near = s.grab ? { t, h: s.grab } : { t };
    }
  }
  // a channel's centre line is a grab line too, with the handles: on it, the channel is picked even where water features cover it (Shawn)
  const lines = channelsIn(config.land);
  if (lines)
    lines.forEach((c, j) => {
      const d = toLine(channelLine(c));
      if (d < 6 && d + 3 < nd) {
        nd = d + 3;
        near = null;
        chosenBank = j;
      }
    });
  if (chosenBank >= 0 && !near) return { bank: chosenBank };
  if (near) return near;
  const hit = engine.hit(px, py);
  if (!hit) return null;
  const [wx, wz] = hit;
  let best: Thing | null = null;
  let area = Infinity;
  for (const t of allThings()) {
    const s = shapeOf(t);
    const a = s.ring
      ? Math.hypot(wx - s.ring[0], wz - s.ring[1]) <= s.ring[2]
        ? Math.PI * s.ring[2] ** 2
        : Infinity
      : s.line && toSegment(wx, wz, s.line[0], s.line[1]) <= 0.4
        ? Math.hypot(s.line[1][0] - s.line[0][0], s.line[1][1] - s.line[0][1]) * 0.8 + 0.5
        : Infinity;
    if (a < area) {
      area = a;
      best = t;
    }
  }
  if (best) return { t: best };
  const b = basinNow();
  if (!b) return null;
  // a channel is picked anywhere in its water or within 1.5 m of its bank, with its bends and flare as drawn; other basins by their nearest bank face
  const chs = channelsIn(config.land);
  if (chs) {
    const j = channelAt(chs, wx, wz, 1.5);
    return j === undefined ? null : { bank: j };
  }
  if (b.bowl) return inBowl(b.bowl, wx, wz, 1.5) ? { bank: 0 } : null;
  const k = nearestSegment(b, wx, wz);
  const sg = b.segments[k];
  return sg && toSegment(wx, wz, sg.a, sg.b) <= 1.5 ? { bank: k } : null;
}
/** the shoreline: the bed at the sea level, marching squares on every second texel, as segments (x1, z1, x2, z2; m from the middle). Cached per baked land and sea level. */
let shore: { key: string; segs: Float32Array } | undefined;
function shoreline(): Float32Array {
  const bed = engine.bed();
  const key = `${bed.version}|${bed.sea}`;
  if (shore?.key === key) return shore.segs;
  const N = bed.grid;
  const T = bed.extent / N;
  const S = 2;
  const out: number[] = [];
  const hAt = (i: number, j: number) => (bed.data[(j * N + i) * 4] as number) - bed.sea;
  const X = (i: number) => (i + 0.5) * T - bed.extent / 2;
  for (let j = 0; j + S < N; j += S)
    for (let i = 0; i + S < N; i += S) {
      const c = [hAt(i, j), hAt(i + S, j), hAt(i + S, j + S), hAt(i, j + S)];
      const px = [i, i + S, i + S, i];
      const py = [j, j, j + S, j + S];
      const pts: number[] = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k] as number;
        const b = c[(k + 1) % 4] as number;
        if (a < 0 === b < 0) continue;
        const f = a / (a - b);
        const x0 = px[k] as number;
        const y0 = py[k] as number;
        const x1 = px[(k + 1) % 4] as number;
        const y1 = py[(k + 1) % 4] as number;
        pts.push(X(x0 + (x1 - x0) * f), X(y0 + (y1 - y0) * f));
      }
      if (pts.length === 4) out.push(...pts);
      else if (pts.length === 8) {
        // a saddle: two short segments, joined by the centre's side
        const mid = ((c[0] as number) + (c[1] as number) + (c[2] as number) + (c[3] as number)) / 4 < 0;
        const lo = (c[0] as number) < 0;
        const joinFirst = mid === lo;
        if (joinFirst)
          out.push(
            pts[0] as number,
            pts[1] as number,
            pts[6] as number,
            pts[7] as number,
            pts[2] as number,
            pts[3] as number,
            pts[4] as number,
            pts[5] as number,
          );
        else
          out.push(
            pts[0] as number,
            pts[1] as number,
            pts[2] as number,
            pts[3] as number,
            pts[4] as number,
            pts[5] as number,
            pts[6] as number,
            pts[7] as number,
          );
      }
    }
  shore = { key, segs: Float32Array.from(out) };
  return shore.segs;
}
/** the shoreline of a bank: for a channel the segments in its water, for a bowl its whole shore, for any other basin those within 3 m of the bank's face; undefined when the land has no shore there */
let bankShore: { key: string; segs: number[] } | undefined;
function bankShoreline(k: number): number[] | undefined {
  const all = shoreline();
  const bed = engine.bed();
  const chs = channelsIn(config.land);
  const bw = basinNow()?.bowl;
  const sg = basinNow()?.segments[k];
  const key = `${bed.version}|${bed.sea}|${k}|${chs ? 'c' : bw ? 'b' : 's'}`;
  if (bankShore?.key === key) return bankShore.segs.length ? bankShore.segs : undefined;
  const segs: number[] = [];
  for (let n = 0; n < all.length; n += 4) {
    const a = [all[n] as number, all[n + 1] as number] as [number, number];
    const b = [all[n + 2] as number, all[n + 3] as number] as [number, number];
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    const own = chs
      ? channelAt(chs, mx, mz, 2) === k
      : bw
        ? inBowl(bw, mx, mz, 3)
        : !!sg && toSegment(mx, mz, sg.a, sg.b) <= 3;
    if (own) segs.push(a[0], a[1], b[0], b[1]);
  }
  bankShore = { key, segs };
  return segs.length ? segs : undefined;
}
/** a bank's line to draw: a channel's centre line as it runs (bends included), or another basin's bank face */
function bankLine(k: number): [number, number][] | undefined {
  const chs = channelsIn(config.land);
  const c = chs?.[k];
  if (c) return channelLine(c);
  const bw = basinNow()?.bowl;
  if (bw) return k === 0 ? bowlLine(bw) : undefined;
  const s = basinNow()?.segments[k];
  return s ? [s.a, s.b] : undefined;
}
/** click on a pick: its detail page opens (a thing is selected and gets its grips; a bank shows its section in Basin) */
function openPick(p: Pick): void {
  if ('t' in p) {
    const found = rows.find((r) => same(r.t, p.t));
    if (!found) return;
    shell.open();
    found.btn.click();
  } else {
    shell.open();
    selectedBank = p.bank;
    banksView(p.bank);
    shell.drill('Basin', basinPage, basinBtn);
    const sec = basinNow()?.bowl
      ? bowlBlock
      : basinNow()?.channels
        ? channelsBox.children[p.bank]
        : banksBox.children[p.bank];
    sec?.scrollIntoView({ block: 'nearest' });
  }
}
const ov = document.createElement('canvas');
ov.style.cssText = 'position:fixed;pointer-events:none;z-index:3';
document.body.append(ov);
function drawSelection(): void {
  const r = canvas.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  const w = Math.round(r.width * dpr);
  const h = Math.round(r.height * dpr);
  if (ov.width !== w || ov.height !== h) {
    ov.width = w;
    ov.height = h;
  }
  Object.assign(ov.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  const g = ov.getContext('2d');
  if (!g) throw new Error('the selection overlay has no 2d context');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  const P = (x: number, z: number) => {
    const s = engine.screenOf(x, z);
    return s ? ([s[0] - r.left, s[1] - r.top] as const) : null;
  };
  const stroke = (poly: [number, number][], alpha: number, wide: number) => {
    const pts = poly.map(([x, z]) => P(x, z));
    if (pts.some((p) => !p)) return;
    g.beginPath();
    for (const [i, p] of pts.entries()) {
      const q = p as readonly number[];
      if (i) g.lineTo(q[0] as number, q[1] as number);
      else g.moveTo(q[0] as number, q[1] as number);
    }
    g.lineWidth = wide;
    g.strokeStyle = `rgba(${HANDLE_RGB},${alpha})`;
    g.shadowColor = `rgba(${HANDLE_RGB},${alpha})`;
    g.shadowBlur = wide * 2;
    g.stroke();
  };
  const strokeSegs = (segs: number[], alpha: number, wide: number) => {
    g.beginPath();
    for (let n = 0; n < segs.length; n += 4) {
      const p = P(segs[n] as number, segs[n + 1] as number);
      const q = P(segs[n + 2] as number, segs[n + 3] as number);
      if (!p || !q) continue;
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
    }
    g.lineWidth = wide;
    g.strokeStyle = `rgba(${HANDLE_RGB},${alpha})`;
    g.shadowColor = `rgba(${HANDLE_RGB},${alpha})`;
    g.shadowBlur = wide * 2;
    g.stroke();
  };
  /** a bank's outline: its shoreline as the water has it (a channel's also with its centre line, thinner; a bowl's with a dot in its middle); its drawn line where the land has no shore */
  const bankOutline = (k: number, alpha: number, wide: number) => {
    const sh = bankShoreline(k);
    if (!sh) {
      const bl = bankLine(k);
      if (bl) stroke(bl, alpha, wide);
      return;
    }
    strokeSegs(sh, alpha, wide);
    const bl = bankLine(k);
    if (channelsIn(config.land) && bl) stroke(bl, alpha, wide * 0.5);
    if (basinNow()?.bowl) {
      const p = P(0, 0);
      if (p) {
        g.shadowBlur = 0;
        g.beginPath();
        g.arc(p[0], p[1], wide * 1.6 + 2, 0, 2 * Math.PI);
        g.fillStyle = `rgba(${HANDLE_RGB},${alpha})`;
        g.fill();
        g.lineWidth = 1.5;
        g.strokeStyle = `rgba(0,0,0,${0.6 * alpha})`;
        g.stroke();
      }
    }
  };
  const outline = (s: ReturnType<typeof shapeOf>, alpha: number, wide: number) => {
    if (s.ring) {
      const [cx, cz, rr] = s.ring;
      stroke(
        Array.from(
          { length: 49 },
          (_, i) =>
            [cx + rr * Math.cos((i / 48) * 2 * Math.PI), cz + rr * Math.sin((i / 48) * 2 * Math.PI)] as [
              number,
              number,
            ],
        ),
        alpha,
        wide,
      );
    }
    if (s.line) stroke(s.line, alpha, wide);
  };
  /** a grip: full when it is the selection's, faint when it is a preselection, brighter and larger when the pointer is on it */
  const dot = (hd: Handle, alpha: number, weight: number, on = false) => {
    const p = P(hd.x, hd.z);
    if (!p) return;
    g.shadowBlur = 0;
    g.beginPath();
    g.arc(p[0], p[1], (hd.round ? 6 : 7) * weight + (on ? 2 : 0), 0, 2 * Math.PI);
    g.fillStyle = hd.round ? `rgba(255,232,180,${on ? 1 : alpha})` : `rgba(${HANDLE_RGB},${on ? 1 : alpha})`; // a turning grip a paler gold
    g.fill();
    g.lineWidth = 1.5 * weight;
    g.strokeStyle = `rgba(0,0,0,${on ? 0.8 : 0.6 * alpha})`;
    g.stroke();
  };
  if (hovered && !(selected && 't' in hovered && same(hovered.t, selected))) {
    if ('t' in hovered) {
      // the pulse swells as well as brightens: at its peak the lines are three times as thick (with their glow) and the grips 1.7 times the size (Shawn: opacity alone was too subtle)
      const a = preselectAlpha(performance.now());
      const swell = (a - 0.55) / 0.45;
      const s = shapeOf(hovered.t);
      outline(s, a, 1.5 * (1 + 2 * swell));
      for (const hd of s.handles) dot(hd, a, 0.8 * (1 + 0.7 * swell), !!hovered.h && sameGrip(hd, hovered.h));
    } else {
      const a = preselectAlpha(performance.now());
      bankOutline(hovered.bank, a, 3 * (1 + 2 * ((a - 0.55) / 0.45)));
    }
  }
  if (selectedBank >= 0) {
    bankOutline(selectedBank, 0.9, 3);
  }
  const shown = selected ?? preview;
  if (shown) {
    const s = shapeOf(shown);
    outline(s, 0.9, 2);
    for (const hd of s.handles)
      dot(hd, 0.95, 1, !!hovered && 't' in hovered && !!hovered.h && same(hovered.t, shown) && sameGrip(hd, hovered.h));
  }
}

// Basin's banks: a section for each bank segment of a basin that is not Channels (a channel's banks are in its own section), set by slope and roughness; the segment clicked is shown
const banksBox = el('div');
const banksBlock = block('Banks', banksBox);
basinPage.append(banksBlock);
let banksKey = '';
let bankSyncs: (() => void)[] = [];
function banksView(show = -1): void {
  const b = basinNow();
  selectedBank = b && show < b.segments.length ? show : -1;
  banksBlock.hidden = !b || !!b.channels || !!b.bowl;
  if (!b || b.channels || b.bowl) {
    banksKey = '';
    return;
  }
  const key = `${b.name}|${b.segments.length}`;
  if (key === banksKey) {
    for (const sync of bankSyncs) sync();
  } else {
    banksKey = key;
    bankSyncs = [];
    banksBox.replaceChildren(
      ...b.segments.map((_, i) => {
        const g = el('div');
        const now = (): Bank => {
          const own = bankLandIn(config.land, b, i);
          return own ? bankOf(own) : { slope: SLOPE.default, roughness: 0, size: ROUGH.size.default };
        };
        bankSyncs.push(
          ...bankSliders(g, now, (v) => {
            setBank(config.land, b, i, v);
            changed(['basin'], { land: true, current: true, reset: true });
          }),
        );
        const wrap = el('div');
        wrap.append(row(`Bank ${i + 1}`), g);
        return wrap;
      }),
    );
  }
  for (const [i, c] of [...banksBox.children].entries()) c.classList.toggle('on', i === selectedBank);
}
refresher(['basin'], () => banksView(selectedBank));
banksView(-1);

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
  if (pointers.size === 1 && !adding) {
    // only the selection's handles drag it: a handle of a thing that is only preselected (hovered) does not select it or move it, the drag turns the
    // camera as anywhere else, and a click selects it first (Shawn)
    const g = pickAt(e.clientX, e.clientY);
    if (g && 't' in g && g.h && selected && same(selected, g.t)) {
      dragging = g.h;
      return;
    }
  }
  if (armed && pointers.size === 1) dragPlace(e);
});
function dragPlace(e: PointerEvent): void {
  if (!armed) return;
  const h = engine.hit(e.clientX, e.clientY);
  if (!h) return;
  const p = placeOf(armed);
  p.distance = round(Math.min(DOMAIN / 2, Math.hypot(h[0], h[1])), 2);
  p.angle = round(((Math.atan2(h[1], h[0]) * 180) / Math.PI + 360) % 360, 1);
  touch(armed, true);
  openSync?.();
}
canvas.addEventListener('pointermove', (e) => {
  const was = pointers.get(e.pointerId);
  if (!was) {
    if (e.pointerType === 'mouse') {
      const h = engine.hit(e.clientX, e.clientY);
      if (adding) {
        if (h) showPreview(h[0], h[1]);
        return;
      }
      const next = pickAt(e.clientX, e.clientY);
      if (!samePick(next, hovered)) hoverSince = performance.now();
      hovered = next;
      canvas.style.cursor = hovered ? 'pointer' : '';
    }
    return;
  }
  const dx = e.clientX - was.x;
  const dy = e.clientY - was.y;
  moved += Math.abs(dx) + Math.abs(dy);
  const cam = engine.cam;
  if (dragging && selected && pointers.size === 1) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const h = engine.hit(e.clientX, e.clientY);
    if (h) {
      dragging.drag(h[0], h[1]);
      touch(selected, true);
      openSync?.();
    }
    return;
  }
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
    cam.yaw += dx * 0.4;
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
  if (dragging) {
    dragging = null;
    return;
  }
  if (armed) {
    armed = null;
    return;
  }
  if (e.type === 'pointerup' && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) {
    const h = engine.hit(e.clientX, e.clientY);
    if (h) {
      if (adding) place(h[0], h[1]);
      else {
        const p = pickAt(e.clientX, e.clientY);
        if (p) openPick(p);
        else if (selected || selectedBank >= 0) {
          select(null);
          shell.up(); // the detail page closes; with none open the sheet stays where it was
        }
      }
    } else if (adding) note('that click did not reach the water, so nothing was placed: click on the water');
  }
};
canvas.addEventListener('pointerleave', () => (hovered = null));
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

// ---- the view: Terrain's compass, tilt and zoom, over the orbit camera (yaw is the heading, pitch the eye's height angle, zoom the distance)
const REACH = 3; // m: the distance at which the view is 90 degrees high
const fovOf = (dist: number) => (2 * Math.atan(REACH / dist) * 180) / Math.PI;
const distOf = (fov: number) => REACH / Math.tan((fov * Math.PI) / 360);
const compass = createCompass({
  yaw: () => engine.cam.yaw,
  turn: (d) => (engine.cam.yaw = d),
  marks: () => {
    const h = heaven(config.date, config.time, config.lat);
    return [
      { kind: 'sun', bearing: h.sun.bearing, elevation: (h.sun.elevation * 180) / Math.PI },
      { kind: 'moon', bearing: h.moon.bearing, elevation: (h.moon.elevation * 180) / Math.PI },
    ];
  },
});
let stopGlide = () => {};
const tilt = createTilt({
  pitch: () => -engine.cam.pitch,
  fov: () => fovOf(engine.cam.dist),
  range: () => [fovOf(60), fovOf(3)],
  hour: () => config.time,
  set: (pitch, fov) => {
    engine.cam.pitch = clamp(-pitch, 6, 88);
    engine.cam.dist = clamp(distOf(fov), 3, 60);
  },
  points: () => [],
  glideTo: (fov) => {
    stopGlide();
    const from = engine.cam.dist;
    const to = clamp(distOf(fov), 3, 60);
    stopGlide = tween(400, easeOutCubic, (e) => (engine.cam.dist = e === 1 ? to : from + (to - from) * e));
  },
});

// ---- About
// the scale figure (a 1.75 m person on the shore): on or off, remembered on this device, not in the address
const PERSON_KEY = 'water.person';
let personOn = true;
try {
  personOn = localStorage.getItem(PERSON_KEY) !== 'off';
} catch (e) {
  note(`the saved choice of the scale figure could not be read, so it is on: ${e}`);
}
engine.person(personOn);
const personChip = chip('', () => {
  personOn = !personOn;
  engine.person(personOn);
  showPerson();
  try {
    localStorage.setItem(PERSON_KEY, personOn ? 'on' : 'off');
  } catch (e) {
    note(`the choice of the scale figure could not be saved: ${e}`);
  }
});
function showPerson(): void {
  personChip.textContent = personOn ? 'On' : 'Off';
  lit(personChip, personOn);
}
showPerson();
shell.finish({
  intro: [
    para(
      'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve.',
    ),
    para('This page is its water lab.'),
    row('Person', personChip),
    para('A blue person, 1.75 m tall, stands on the shore as a reference for size.'),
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
win['__cam'] = engine.cam;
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
    drawSelection();
    compass.update();
    strip.update();
    tilt.update();
  } catch (e) {
    problem(`a frame failed: ${e instanceof Error ? e.message : String(e)}`, e instanceof Error ? e.stack : undefined);
  }
};
requestAnimationFrame(frame);
