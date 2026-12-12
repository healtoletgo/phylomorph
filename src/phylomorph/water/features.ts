// The things you add to the water, shared by the water lab (/water/) and /water2/: their kinds, presets, which numbers each holds, and how a list of them becomes what the engine
// reads (the wave field's sources, the vortices of the current, the river layer). Moved out of water/main.ts unchanged.

import type { Vortex } from './current.ts';
import type { Wave as GenWave, River } from './engine.ts';
import { DOMAIN } from './glsl.ts';
import { checkedRange, levelOf, midOf, partsOf, type Range } from './ranges.ts';

// ---- the things you add to the water, named as in Peytavie et al. 2019 where the paper has the thing: the river layer's calm, turbulent, ripple, wave, cascade and whirlpool, and our own wavemaker (a point or a line in the wave field) and boil. The catalog's names are presets: an item holds only its kind and numbers
export type WaveItem = {
  kind: 'wavemaker';
  distance: number;
  angle: number;
  period: number;
  height: number;
  pulse: boolean;
  length: number;
  along: number;
};
export type VortexItem = {
  kind: 'whirlpool' | 'boil';
  distance: number;
  angle: number;
  circulation: number;
  rate: number;
  radius: number;
  how: 'mean' | 'over';
};
/** calm (smooth swells), turbulent (ridged) and ripple (streaks along the current): one function on the GPU, three shapes */
export type SurfaceItem = {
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
export type DropItem = {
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
export type CalmItem = {
  kind: 'calm';
  distance: number;
  angle: number;
  radius: number;
  how: 'mean' | 'over';
  damping: number;
};
export type WaterItem = WaveItem | VortexItem | SurfaceItem | DropItem | CalmItem;
export type WaterPreset =
  | 'point'
  | 'line'
  | 'whirlpool'
  | 'boil'
  | 'calm'
  | 'turbulent'
  | 'ripple'
  | 'wave'
  | 'cascade';
/** what a surface kind sets in the river layer's function: its ridged share and its stretch along the current */
export const SURFACE_SHAPE = { turbulent: [0.8, 1], ripple: [0.4, 4] } as const;
export const isSurface = <T extends { kind: string }>(w: T): w is Extract<T, { kind: 'turbulent' | 'ripple' }> =>
  w.kind === 'turbulent' || w.kind === 'ripple';
export const isCalm = <T extends { kind: string }>(w: T): w is Extract<T, { kind: 'calm' }> => w.kind === 'calm';
export const isDrop = <T extends { kind: string }>(w: T): w is Extract<T, { kind: 'wave' | 'cascade' }> =>
  w.kind === 'wave' || w.kind === 'cascade';
export const isVortex = <T extends { kind: string }>(w: T): w is Extract<T, { kind: 'whirlpool' | 'boil' }> =>
  w.kind === 'whirlpool' || w.kind === 'boil';
export const WATER_PRESETS: Record<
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
/** a vortex's disc is this many radii */
export const VORTEX_DISC = 3;
export const RADIUS_MIN = 0.5;
export const RADIUS_MAX = DOMAIN / 2; // up to the whole world (Shawn)
export const WATER_PRESET_IDS = Object.keys(WATER_PRESETS) as WaterPreset[];
/** which preset an item is: its kind, a wavemaker by its form */
export const waterPresetOf = (w: { kind: WaterItem['kind']; length?: number }): WaterPreset =>
  w.kind === 'wavemaker' ? (w.length ? 'line' : 'point') : w.kind;
export const SURF = ['kind', 'distance', 'angle', 'radius', 'how', 'amplitude', 'frequency', 'churn'];
export const DROP = ['kind', 'distance', 'angle', 'radius', 'how', 'height'];
export const VORT = ['kind', 'distance', 'angle', 'circulation', 'rate', 'radius', 'how'];
export const KEYS: Record<WaterItem['kind'], string[]> = {
  wavemaker: ['kind', 'distance', 'angle', 'period', 'height', 'pulse', 'length', 'along'],
  whirlpool: VORT,
  boil: VORT,
  calm: ['kind', 'distance', 'angle', 'radius', 'how', 'damping'],
  turbulent: SURF,
  ripple: SURF,
  wave: [...DROP, 'direction'],
  cascade: DROP,
};
export const KIND_PRESET: Record<WaterItem['kind'], WaterPreset> = {
  wavemaker: 'point',
  whirlpool: 'whirlpool',
  boil: 'boil',
  calm: 'calm',
  turbulent: 'turbulent',
  ripple: 'ripple',
  wave: 'wave',
  cascade: 'cascade',
};

/** an item whose numbers of time may each be a range (ranges.ts): a wave's period and height, a surface's amplitude and frequency, a drop's height; a range is drawn into components by the item's place in the list */
type Wide<T> = { [K in keyof T]: K extends 'period' | 'height' | 'amplitude' | 'frequency' ? T[K] | Range : T[K] };
export type WaterItemR = Wide<WaterItem>;

const throwing = (m: string): never => {
  throw new Error(m);
};
/** a list of water items as the engine's three inputs; a number that is a range is drawn by the item's index (`say` is told of one with its thumbs the wrong way round, or that is no number) */
export function generatorsOf(
  items: readonly WaterItemR[],
  say: (m: string) => void = throwing,
): { waves: GenWave[]; vortices: Vortex[]; river: River[] } {
  const waves: GenWave[] = [];
  const vortices: Vortex[] = [];
  const river: River[] = [];
  items.forEach((w, i) => {
    const label = `${WATER_PRESETS[waterPresetOf(w as WaterItem)].label} ${i + 1}`;
    const at = (k: string, v: unknown, dflt: number) => checkedRange(v, `${label} ${k}`, dflt, say);
    const b = { label, distance: w.distance, angle: w.angle };
    if (w.kind === 'wavemaker') {
      const period = at('period', w.period, 0.9);
      const height = levelOf(at('height', w.height, 0.035), i, 'height');
      const parts = partsOf({ period }, i);
      waves.push({
        label,
        distance: w.distance,
        angle: w.angle,
        period: midOf(period),
        height: height.value,
        pulse: w.pulse,
        ...(w.length ? { length: w.length, along: w.along } : {}),
        ...(parts.n > 1
          ? { parts: { period: parts.of['period'] as number[], phase: parts.phase, weight: parts.weight } }
          : {}),
        ...(height.signal ? { heightSignal: height.signal } : {}),
      });
    } else if (w.kind === 'whirlpool' || w.kind === 'boil') {
      vortices.push({
        distance: w.distance,
        angle: w.angle,
        circulation: w.circulation,
        rate: w.rate,
        radius: w.radius,
      });
      river.push({ ...b, kind: 'vortex', radius: w.radius, how: w.how, circulation: w.circulation });
    } else if (w.kind === 'calm') {
      river.push({ ...b, kind: 'calm', radius: w.radius, how: w.how, damping: w.damping });
    } else if (w.kind === 'turbulent' || w.kind === 'ripple') {
      const [turbulence, stretch] = SURFACE_SHAPE[w.kind];
      const amplitude = levelOf(at('amplitude', w.amplitude, 0.5), i, 'amplitude');
      const frequency = levelOf(at('frequency', w.frequency, 0.5), i, 'frequency');
      river.push({
        ...b,
        kind: 'surface',
        radius: w.radius,
        how: w.how,
        amplitude: amplitude.value,
        frequency: frequency.value,
        turbulence,
        stretch,
        churn: w.churn ?? 1,
        ...(amplitude.signal || frequency.signal
          ? {
              signals: {
                ...(amplitude.signal ? { amplitude: amplitude.signal } : {}),
                ...(frequency.signal ? { frequency: frequency.signal } : {}),
              },
            }
          : {}),
      });
    } else if (w.kind === 'wave' || w.kind === 'cascade') {
      const height = levelOf(at('height', w.height, 0.5), i, 'height');
      river.push({
        ...b,
        kind: 'drop',
        radius: w.radius,
        how: w.how,
        height: height.value,
        shape: w.kind,
        direction: w.kind === 'wave' ? (w.direction ?? 0) : 0,
        ...(height.signal ? { signals: { height: height.signal } } : {}),
      });
    }
  });
  return { waves, vortices, river };
}
