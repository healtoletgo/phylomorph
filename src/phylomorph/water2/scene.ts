// The scene of the water lab at /water2/: Terrain's config (a ground with a path of river beds, the one `sea`, the sky and the time) plus the water features and the lab's two words
// (mirror, swell). The address is the scene (#c=), written and read here, with no translation of old addresses: one that cannot be read opens the default scene, with one note naming
// what it could not read. The courses are the path's own course objects, edited in place: nothing is parsed back from a compiled land. Pure (no page), so a test can feed it any address.

import { coastOf, rimMask, SEA_DEFAULTS, type SeaValues } from '../terrain/coast.ts';
import { type Config, DEFAULT_VISIBILITY, toConfig } from '../terrain/config.ts';
import { bedsOf, type BedCourse as Course, isBed, MAX_BEDS, SNAP, xzOf } from '../terrain/course.ts';
import type { Land, Point, Step } from '../terrain/language.ts';
import type { FlowEnd } from '../water/current.ts';
import type { SwellLook, World } from '../water/engine.ts';
import { generatorsOf, KEYS, KIND_PRESET, WATER_PRESETS, type WaterItemR as WaterItem } from '../water/features.ts';
import {
  checkedRange,
  isRanged,
  levelOf,
  midOf,
  partsOf,
  type Ranged,
  type Signal,
  signalAt,
  signalOf,
  type TideParts,
  tideLevel,
  tideOf,
} from '../water/ranges.ts';

/** the ground's height above the datum (m); the beds are cut into it, the sea stands below it */
export const GROUND = 1.5;
export const SEA = 0.5;
/** the world is a disc of this radius round its middle (m); an end of a course past it runs off the world */
export const WORLD_R = 25;
/** where an end that runs off the world is put (m from the middle) */
export const EDGE = 40;
export const MAX_PLACES = 8;
/** the sea's swell and tide ranges, for the sliders */
export const SWELL = { height: [0, 1.5], period: [2, 12], direction: [-180, 180] } as const;
export const TIDE = { range: [0, 2], period: [6, 120] } as const;

/** where the camera looks: heading and pitch (degrees), distance (m), and the place on the water it looks at (m from the middle) */
export type View = { yaw: number; pitch: number; dist: number; at: [number, number] };
/** the sea of a scene: the land's `sea` step itself (its coast, depth, beach slope, tide and swell), edited in place */
export type Sea = SeaValues & {
  op: 'sea';
  depth: number;
  slope: number;
  /** the tide's and the swell's numbers: each one value or a range (two thumbs), drawn into components (ranges.ts) */
  tideRange: Ranged;
  tidePeriod: Ranged;
  swellHeight: Ranged;
  swellPeriod: Ranged;
  swellDirection: Ranged;
};
/** a sea with the given coast, and the sea's own defaults */
export const newSea = (points: Point[], own: Partial<Sea> = {}): Sea => ({
  op: 'sea',
  points,
  ...SEA_DEFAULTS,
  ...own,
});
export type Scene = {
  /** Terrain's config: its land is made from `courses` by `landOf` */
  config: Config;
  /** the path's courses, the same objects the land holds */
  courses: Course[];
  /** the one sea of the world, if any */
  sea?: Sea;
  mirror: number;
  water: WaterItem[];
};
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
/** a place from metres x, z (as Terrain's `place`) */
export const placeAt = (x: number, z: number): Point => ({
  distance: round(Math.hypot(x, z), 3),
  angle: round(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360, 3),
});

/** the land of a scene: the ground, with the path of the courses' beds summed into it (the beds are the cut, below 0), then the sea's step summed in (its beach and floor are a cut too); the courses and the sea are the steps' own. A sea still being drawn (fewer than two places) is not in it */
export function landOf(courses: Course[], sea?: Sea): Land {
  const flat = { op: 'flat', level: GROUND } as unknown as Step;
  const summed = (st: unknown) => ({ op: 'union', how: 'sum', softness: 0, with: [[st as Step]] }) as unknown as Step;
  return [
    flat,
    ...(courses.length ? [summed({ op: 'path', points: courses })] : []),
    ...(sea && sea.points.length >= 2 ? [summed(sea)] : []),
  ];
}
const SKY = { weather: { cloudCover: 0, windSpeed: 2, windDirection: 0 } };

export type SceneParts = {
  courses: Course[];
  sea?: Sea;
  water?: WaterItem[];
  seaLevel?: number;
  time?: number;
  mirror?: number;
  weather?: { cloudCover?: number; windSpeed?: number; windDirection?: number };
};
/** a scene from its parts (a preset's, or a read address's) */
export function newScene(p: SceneParts): { scene: Scene; notes: string[] } {
  const raw = {
    version: 9,
    land: landOf(p.courses, p.sea),
    sea: p.seaLevel ?? SEA,
    sky: { weather: { ...SKY.weather, ...(p.weather ?? {}) } },
    when: { date: '2026-06-21', time: p.time ?? 17, lat: 40 },
  };
  const { config, notes } = toConfig(raw);
  return {
    scene: {
      config,
      courses: p.courses,
      ...(p.sea ? { sea: p.sea } : {}),
      mirror: p.mirror ?? 0.5,
      water: p.water ?? [],
    },
    notes,
  };
}
export const cloneScene = (s: Scene): Scene => {
  const water = structuredClone(s.water);
  const courses = structuredClone(s.courses);
  const sea = s.sea ? structuredClone(s.sea) : undefined;
  const config = { ...structuredClone({ ...s.config, land: [] }), land: landOf(courses, sea) };
  return { config, courses, ...(sea ? { sea } : {}), mirror: s.mirror, water };
};
/** after the courses changed in number: the land is made again from the same course objects */
export const relandOf = (s: Scene): void => {
  s.config = { ...s.config, land: landOf(s.courses, s.sea) };
};

// ---- the address
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);
/** what is wrong with a course, in words, or undefined */
function courseProblem(c: unknown, i: number): string | undefined {
  const at = `course ${i + 1}`;
  if (!isObj(c)) return `${at} is not an object`;
  const pts = c['points'];
  if (!Array.isArray(pts) || pts.length < 1 || pts.length > MAX_PLACES)
    return `${at} has no list of 1 to ${MAX_PLACES} places`;
  for (const [k, p] of pts.entries())
    if (!isObj(p) || !isNum(p['distance']) || !isNum(p['angle']))
      return `place ${k + 1} of ${at} is not {distance, angle}`;
  for (const k of ['width', 'depth'] as const) {
    const v = c[k];
    if (v !== undefined && !isNum(v) && !(Array.isArray(v) && v.length === 2 && v.every(isNum)))
      return `the ${k} of ${at} is not a number or [first, last]`;
  }
  if (c['flow'] !== undefined && !isNum(c['flow']) && !(isRanged(c['flow']) && c['flow'].every(Number.isFinite)))
    return `the flow of ${at} is not a number or a range [low, high]`;
  for (const k of ['slope', 'amplitude', 'scale', 'seed'] as const)
    if (c[k] !== undefined && !isNum(c[k])) return `the ${k} of ${at} is not a number`;
  if (!isBed(c as unknown as Course)) return `${at} says no width, depth, slope or flow, so it is not a river bed`;
  return undefined;
}
/** what is wrong with a sea step, in words, or undefined */
function seaProblem(c: unknown): string | undefined {
  if (!isObj(c)) return 'its sea is not an object';
  const pts = c['points'];
  if (!Array.isArray(pts) || pts.length < 2 || pts.length > 8) return 'its sea has no coast of 2 to 8 places';
  for (const [k, p] of pts.entries())
    if (!isObj(p) || !isNum(p['distance']) || !isNum(p['angle']))
      return `place ${k + 1} of its sea's coast is not {distance, angle}`;
  for (const k of Object.keys(SEA_DEFAULTS)) {
    const ranges = ['tideRange', 'tidePeriod', 'swellHeight', 'swellPeriod', 'swellDirection'].includes(k);
    if (c[k] !== undefined && !isNum(c[k]) && !(ranges && isRanged(c[k])))
      return `the ${k} of its sea is not a number${ranges ? ' or a range [low, high]' : ''}`;
  }
  return undefined;
}
/** the courses and the sea of a land of this page's shape (the ground, then optionally a union that sums one path of river beds into it, then optionally one that sums a sea in), or what is wrong with it */
export function partsIn(land: unknown): { courses: Course[]; sea?: Sea } | string {
  if (!Array.isArray(land)) return 'its land is not a list of steps';
  const [flat, ...rest] = land as Record<string, unknown>[];
  const shape = 'its land is not a ground with one path of river beds and one sea';
  if (!isObj(flat) || flat['op'] !== 'flat' || rest.length > 2) return shape;
  let courses: Course[] = [];
  let sea: Sea | undefined;
  for (const [n, union] of rest.entries()) {
    const path =
      isObj(union) && union['op'] === 'union' && union['how'] === 'sum' ? (union['with'] as unknown) : undefined;
    const step =
      Array.isArray(path) && path.length === 1 && Array.isArray(path[0]) && path[0].length === 1
        ? path[0][0]
        : undefined;
    if (!isObj(step)) return shape;
    if (step['op'] === 'path' && n === 0 && Array.isArray(step['points'])) {
      const cs = step['points'] as unknown[];
      if (!cs.length || cs.length > MAX_BEDS) return `its path has ${cs.length} courses, not 1 to ${MAX_BEDS}`;
      for (const [i, c] of cs.entries()) {
        const bad = courseProblem(c, i);
        if (bad) return bad;
      }
      courses = cs as Course[];
    } else if (step['op'] === 'sea' && !sea) {
      const bad = seaProblem(step);
      if (bad) return bad;
      sea = { op: 'sea', points: step['points'], ...SEA_DEFAULTS, ...(step as object) } as Sea;
    } else return shape;
  }
  return { courses, ...(sea ? { sea } : {}) };
}
/** the water items of an address, each complete (what it leaves out is its preset's), or what is wrong with them */
export function waterIn(raw: unknown): WaterItem[] | string {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return 'its water is not a list';
  const out: WaterItem[] = [];
  for (const [i, w] of raw.entries()) {
    const kind = isObj(w) ? w['kind'] : undefined;
    if (typeof kind !== 'string' || !(kind in KIND_PRESET))
      return `water[${i}] has the kind ${JSON.stringify(kind)}, which is not a water kind (${Object.keys(KIND_PRESET).join(', ')})`;
    const o = w as Record<string, unknown>;
    const base = WATER_PRESETS[KIND_PRESET[kind as WaterItem['kind']]].make(0, 0) as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(o)) {
      if (!KEYS[kind as WaterItem['kind']].includes(k)) return `water[${i}] (${kind}) has no property ${k}`;
      if (k === 'kind') continue;
      const ranges = ['period', 'height', 'amplitude', 'frequency'].includes(k);
      const ok =
        k === 'how'
          ? v === 'mean' || v === 'over'
          : k === 'pulse'
            ? typeof v === 'boolean'
            : isNum(v) || (ranges && isRanged(v) && v.every(Number.isFinite));
      if (!ok) return `water[${i}].${k} (${JSON.stringify(v)}) is not the right kind of value`;
      base[k] = v;
    }
    out.push(base as unknown as WaterItem);
  }
  return out;
}

/** a scene's address, as `#c=` and its JSON */
export function addressOf(s: Scene, view?: View): string {
  const c = s.config;
  const body = {
    version: 9,
    land: c.land,
    sea: c.sea,
    ...(c.visibility !== DEFAULT_VISIBILITY ? { visibility: c.visibility } : {}),
    sky: c.sky,
    when: { date: c.date, time: round(c.time, 3), lat: round(c.lat, 2) },
    mirror: s.mirror,
    ...(s.water.length ? { water: s.water } : {}),
    ...(view ? { orbit: view } : {}),
  };
  return `#c=${encodeURIComponent(JSON.stringify(body))}`;
}

/** the scene of an address's hash, or `fallback` when the hash is empty (no note) or cannot be read (one note, naming what could not be) */
export function readScene(hash: string, fallback: () => Scene): { scene: Scene; notes: string[]; orbit?: unknown } {
  const m = /^#c=(.*)$/.exec(hash);
  if (!m?.[1]) return { scene: fallback(), notes: [] };
  const unread = (why: string) => ({
    scene: fallback(),
    notes: [`this address is not a scene of this page (${why}), so the default scene is open`],
  });
  let raw: unknown;
  try {
    raw = JSON.parse(decodeURIComponent(m[1]));
  } catch (e) {
    return unread(`it is not JSON: ${e}`);
  }
  if (!isObj(raw)) return unread('it is not an object');
  if (raw['sea'] !== undefined && !isNum(raw['sea']))
    return unread(`its sea (${JSON.stringify(raw['sea'])}) is not a number`);
  const parts = partsIn(raw['land']);
  if (typeof parts === 'string') return unread(parts);
  if (raw['swell'] !== undefined)
    return unread('its swell belongs to the sea now (its swellHeight, swellPeriod and swellDirection)');
  const water = waterIn(raw['water']);
  if (typeof water === 'string') return unread(water);
  const mirror = raw['mirror'];
  if (mirror !== undefined && !isNum(mirror)) return unread(`its mirror (${JSON.stringify(mirror)}) is not a number`);
  const { config, notes } = toConfig({ ...raw, land: landOf(parts.courses, parts.sea) });
  const scene: Scene = {
    config,
    courses: parts.courses,
    ...(parts.sea ? { sea: parts.sea } : {}),
    mirror: mirror === undefined ? 0.5 : Math.min(1, Math.max(0, mirror as number)),
    water,
  };
  return { scene, notes, ...(raw['orbit'] === undefined ? {} : { orbit: raw['orbit'] }) };
}

// ---- the flow: each course adds its `flow` at its first end; a course that ends at a place of another one feeds it (split evenly among those it ends at); where one leaves the world or ends free, the flow leaves
type V2 = [number, number];
/** the end of a course's polyline that the flow is put at: the end itself, or where the curve crosses the world's rim (a little inside) when the end is outside it */
function endOf(verts: readonly { x: number; z: number }[], first: boolean): V2 {
  const v = first ? verts : [...verts].reverse();
  const a = v[0] as { x: number; z: number };
  const rim = WORLD_R - 2;
  if (Math.hypot(a.x, a.z) <= rim) return [a.x, a.z];
  for (let i = 1; i < v.length; i++) {
    const p = v[i - 1] as { x: number; z: number };
    const q = v[i] as { x: number; z: number };
    if (Math.hypot(q.x, q.z) <= rim) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const t = (lo + hi) / 2;
        if (Math.hypot(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t) > rim) lo = t;
        else hi = t;
      }
      return [p.x + (q.x - p.x) * hi, p.z + (q.z - p.z) * hi];
    }
  }
  return [a.x, a.z];
}
/** the flow's ends of a list of courses: sources (+) and sinks (-), m3/s */
export function flowEnds(courses: readonly Course[], say: (what: string) => void): FlowEnd[] {
  return routeOf(courses, say).ends;
}
/** what each course carries at its last end (m3/s): what it adds at its first end plus what the courses that end at it carry (derived, never set) */
export function carriedOf(courses: readonly Course[], say: (what: string) => void): number[] {
  return routeOf(courses, say).carried;
}
function routeOf(courses: readonly Course[], say: (what: string) => void): { ends: FlowEnd[]; carried: number[] } {
  const beds = bedsOf(courses, undefined, say);
  const places = courses.slice(0, MAX_BEDS).map((c) => c.points.map(xzOf));
  const own = beds.map((b) => b.flow);
  /** the courses whose last end is at one of this course's places, other than its own last (a pool's only place counts) */
  const feeds = (j: number): number[] =>
    places
      .map((_, u) => u)
      .filter((u) => {
        if (u === j) return false;
        const tip = (places[u] as V2[])[(places[u] as V2[]).length - 1] as V2;
        const pj = places[j] as V2[];
        return pj.some(
          (q, k) => (k < pj.length - 1 || pj.length === 1) && Math.hypot(q[0] - tip[0], q[1] - tip[1]) <= SNAP,
        );
      });
  const into = places.map((_, j) => feeds(j));
  const outdeg = places.map((_, u) => into.filter((f) => f.includes(u)).length);
  let carried = [...own];
  for (let it = 0; it < MAX_BEDS; it++)
    carried = own.map(
      (q, j) => q + (into[j] as number[]).reduce((a, u) => a + (carried[u] as number) / (outdeg[u] as number), 0),
    );
  const ends: FlowEnd[] = [];
  beds.forEach((b, j) => {
    const pj = places[j] as V2[];
    const wide = Math.max(...b.verts.map((v) => v.w));
    const first = endOf(b.verts, true);
    if (pj.length === 1) {
      const net = (own[j] as number) - (carried[j] as number);
      if (net !== 0) ends.push({ at: first, q: net, within: wide / 2 + 1.5 });
      return;
    }
    if ((own[j] as number) !== 0)
      ends.push({
        at: first,
        q: own[j] as number,
        ...(Math.hypot(...first) < WORLD_R - 3 ? { within: wide + 1.5 } : {}),
      });
    if (outdeg[j] === 0 && (carried[j] as number) !== 0) {
      const last = endOf(b.verts, false);
      ends.push({
        at: last,
        q: -(carried[j] as number),
        ...(Math.hypot(...last) < WORLD_R - 3 ? { within: wide + 1.5 } : {}),
      });
    }
  });
  return { ends, carried };
}

/** the sea's own seed, for its swell and tide (a scene has one sea) */
const SEA_SEED = 7;
/** a sea's number, checked (a bad range is said, with what was used instead) */
const seaNumber = (
  sea: Sea,
  k: 'tideRange' | 'tidePeriod' | 'swellHeight' | 'swellPeriod' | 'swellDirection',
  say: (m: string) => void,
): Ranged => checkedRange(sea[k], `the sea's ${k}`, SEA_DEFAULTS[k], say);
/** the swell of a scene's sea (height 0 when there is none): its period and direction drawn into components, its height a signal between its thumbs */
export function swellOf(s: Scene, say: (m: string) => void = throwing): SwellLook {
  if (!s.sea) return { height: 0, period: 6, direction: 0 };
  const sea = s.sea;
  const height = levelOf(seaNumber(sea, 'swellHeight', say), SEA_SEED, 'swell');
  const period = seaNumber(sea, 'swellPeriod', say);
  const direction = seaNumber(sea, 'swellDirection', say);
  const parts = partsOf({ period, direction }, SEA_SEED);
  return {
    height: height.value,
    period: midOf(period),
    direction: midOf(direction),
    ...(parts.n > 1
      ? {
          parts: {
            period: parts.of['period'] as number[],
            direction: parts.of['direction'] as number[],
            phase: parts.phase,
            weight: parts.weight,
          },
        }
      : {}),
    ...(height.signal ? { heightSignal: height.signal } : {}),
  };
}
const throwing = (m: string): never => {
  throw new Error(m);
};
/** the tide of a scene's sea: its range and period drawn into components */
export const tideParts = (s: Scene, say: (m: string) => void = throwing): TideParts | undefined =>
  s.sea ? tideOf(seaNumber(s.sea, 'tideRange', say), seaNumber(s.sea, 'tidePeriod', say), SEA_SEED) : undefined;
/** the flow's gain over time (1 at the solved current): each course's flow that is a range surges between its thumbs, its own signal; the current is the sum of the courses' (the solve is of their middles) */
export function surgeOf(courses: readonly Course[], say: (m: string) => void): ((t: number) => number) | undefined {
  const sigs: { mid: number; signal: Signal | undefined }[] = courses.map((c, i) => {
    const f = checkedRange(c.flow ?? 0, `course ${i + 1} flow`, 0, say);
    return { mid: midOf(f), signal: signalOf(f, i, 'flow') };
  });
  if (!sigs.some((x) => x.signal)) return undefined;
  const total = sigs.reduce((a, x) => a + x.mid, 0);
  if (total <= 0) return undefined;
  return (t) => sigs.reduce((a, x) => a + signalAt(x.signal, x.mid, t), 0) / total;
}
/** the engine's world of a scene: its land (with the sea in it), its flow's ends, the sea's tide, and where the swell may enter (the stretch of the world's edge that is in the sea) */
export function worldOf(s: Scene, say: (what: string) => void): World {
  const ends = flowEnds(s.courses, say);
  const coast = s.sea ? coastOf(s.sea, say) : undefined;
  const surge = surgeOf(s.courses, say);
  const tide = tideParts(s, say);
  return {
    land: s.config.land,
    sea: s.config.sea,
    ...generatorsOf(s.water, say),
    flow: ends.reduce((a, e) => a + Math.max(e.q, 0), 0),
    courses: [],
    ends,
    ...(s.sea && tide ? { tide: { range: midOf(s.sea.tideRange), period: midOf(s.sea.tidePeriod), parts: tide } } : {}),
    ...(surge ? { surge } : {}),
    rim: rimMask(coast, WORLD_R),
  };
}
/** the sea's level (m) at a time (s): the land's `sea` plus the tide */
export const levelAt = (s: Scene, t: number): number => {
  const tide = tideParts(s);
  return s.config.sea + (tide ? tideLevel(tide, t) : 0);
};
