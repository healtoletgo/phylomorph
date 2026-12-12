// The scene of the water lab at /water2/: Terrain's config (a ground with a path of river beds, the one `sea`, the sky and the time) plus the water features and the lab's two words
// (mirror, swell). The address is the scene (#c=), written and read here, with no translation of old addresses: one that cannot be read opens the default scene, with one note naming
// what it could not read. The courses are the path's own course objects, edited in place: nothing is parsed back from a compiled land. Pure (no page), so a test can feed it any address.

import { type Config, DEFAULT_VISIBILITY, toConfig } from '../terrain/config.ts';
import { bedsOf, MAX_BEDS, SNAP, xzOf } from '../terrain/course.ts';
import { type Course, isBed, type Land, type Point, type Step } from '../terrain/language.ts';
import type { FlowEnd } from '../water/current.ts';
import type { World } from '../water/engine.ts';
import { generatorsOf, KEYS, KIND_PRESET, WATER_PRESETS, type WaterItem } from '../water/features.ts';

/** the ground's height above the datum (m); the beds are cut into it, the sea stands below it */
export const GROUND = 1.5;
export const SEA = 0.5;
/** the world is a disc of this radius round its middle (m); an end of a course past it runs off the world */
export const WORLD_R = 25;
/** where an end that runs off the world is put (m from the middle) */
export const EDGE = 40;
export const MAX_PLACES = 8;
export const SWELL = { height: [0, 1.5], period: [2, 12], direction: [-180, 180] } as const;

/** where the camera looks: heading and pitch (degrees), distance (m), and the place on the water it looks at (m from the middle) */
export type View = { yaw: number; pitch: number; dist: number; at: [number, number] };
export type Swell = { height: number; period: number; direction: number };
export type Scene = {
  /** Terrain's config: its land is made from `courses` by `landOf` */
  config: Config;
  /** the path's courses, the same objects the land holds */
  courses: Course[];
  mirror: number;
  swell: Swell;
  water: WaterItem[];
};
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
/** a place from metres x, z (as Terrain's `place`) */
export const placeAt = (x: number, z: number): Point => ({
  distance: round(Math.hypot(x, z), 3),
  angle: round(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360, 3),
});

/** the land of a scene: the ground, with the path of the courses' beds summed into it (the beds are the cut, below 0); the courses are the path's own */
export function landOf(courses: Course[]): Land {
  const flat = { op: 'flat', level: GROUND } as unknown as Step;
  if (!courses.length) return [flat];
  return [
    flat,
    {
      op: 'union',
      how: 'sum',
      softness: 0,
      with: [[{ op: 'path', points: courses } as unknown as Step]],
    } as unknown as Step,
  ];
}
const SKY = { weather: { cloudCover: 0, windSpeed: 2, windDirection: 0 } };

export type SceneParts = {
  courses: Course[];
  water?: WaterItem[];
  sea?: number;
  time?: number;
  mirror?: number;
  swell?: Partial<Swell>;
  weather?: { cloudCover?: number; windSpeed?: number; windDirection?: number };
};
/** a scene from its parts (a preset's, or a read address's) */
export function newScene(p: SceneParts): { scene: Scene; notes: string[] } {
  const raw = {
    version: 9,
    land: landOf(p.courses),
    sea: p.sea ?? SEA,
    sky: { weather: { ...SKY.weather, ...(p.weather ?? {}) } },
    when: { date: '2026-06-21', time: p.time ?? 17, lat: 40 },
  };
  const { config, notes } = toConfig(raw);
  return {
    scene: {
      config,
      courses: p.courses,
      mirror: p.mirror ?? 0.5,
      swell: { height: 0, period: 8, direction: 0, ...(p.swell ?? {}) },
      water: p.water ?? [],
    },
    notes,
  };
}
export const cloneScene = (s: Scene): Scene => {
  const water = structuredClone(s.water);
  const courses = structuredClone(s.courses);
  const config = { ...structuredClone({ ...s.config, land: [] }), land: landOf(courses) };
  return { config, courses, mirror: s.mirror, swell: { ...s.swell }, water };
};
/** after the courses changed in number: the land is made again from the same course objects */
export const relandOf = (s: Scene): void => {
  s.config = { ...s.config, land: landOf(s.courses) };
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
  for (const k of ['slope', 'flow', 'amplitude', 'scale', 'seed'] as const)
    if (c[k] !== undefined && !isNum(c[k])) return `the ${k} of ${at} is not a number`;
  if (!isBed(c as unknown as Course)) return `${at} says no width, depth, slope or flow, so it is not a river bed`;
  return undefined;
}
/** the courses of a land of this page's shape (the ground, and a union that sums one path of beds into it), or what is wrong with it */
export function coursesIn(land: unknown): Course[] | string {
  if (!Array.isArray(land)) return 'its land is not a list of steps';
  const [flat, union, ...rest] = land as Record<string, unknown>[];
  if (!isObj(flat) || flat['op'] !== 'flat' || rest.length || land.length > 2)
    return 'its land is not a ground with one path of river beds';
  if (union === undefined) return [];
  const path =
    isObj(union) && union['op'] === 'union' && union['how'] === 'sum' ? (union['with'] as unknown) : undefined;
  const step =
    Array.isArray(path) && path.length === 1 && Array.isArray(path[0]) && path[0].length === 1 ? path[0][0] : undefined;
  if (!isObj(step) || step['op'] !== 'path' || !Array.isArray(step['points']))
    return 'its land is not a ground with one path of river beds';
  const cs = step['points'] as unknown[];
  if (!cs.length || cs.length > MAX_BEDS) return `its path has ${cs.length} courses, not 1 to ${MAX_BEDS}`;
  for (const [i, c] of cs.entries()) {
    const bad = courseProblem(c, i);
    if (bad) return bad;
  }
  return cs as Course[];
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
      const ok = k === 'how' ? v === 'mean' || v === 'over' : k === 'pulse' ? typeof v === 'boolean' : isNum(v);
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
    ...(s.swell.height > 0 ? { swell: s.swell } : {}),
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
  const courses = coursesIn(raw['land']);
  if (typeof courses === 'string') return unread(courses);
  const water = waterIn(raw['water']);
  if (typeof water === 'string') return unread(water);
  const sw = raw['swell'];
  const swell: Partial<Swell> = {};
  if (sw !== undefined) {
    if (!isObj(sw)) return unread('its swell is not {height, period, direction}');
    for (const k of ['height', 'period', 'direction'] as const) {
      const v = sw[k];
      if (v === undefined) continue;
      if (!isNum(v)) return unread(`its swell's ${k} (${JSON.stringify(v)}) is not a number`);
      swell[k] = Math.min(SWELL[k][1], Math.max(SWELL[k][0], v));
    }
  }
  const mirror = raw['mirror'];
  if (mirror !== undefined && !isNum(mirror)) return unread(`its mirror (${JSON.stringify(mirror)}) is not a number`);
  const { config, notes } = toConfig({ ...raw, land: landOf(courses) });
  const scene: Scene = {
    config,
    courses,
    mirror: mirror === undefined ? 0.5 : Math.min(1, Math.max(0, mirror as number)),
    swell: { height: 0, period: 8, direction: 0, ...swell },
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
  return ends;
}

/** the engine's world of a scene */
export function worldOf(s: Scene, say: (what: string) => void): World {
  const ends = flowEnds(s.courses, say);
  return {
    land: s.config.land,
    sea: s.config.sea,
    ...generatorsOf(s.water),
    flow: ends.reduce((a, e) => a + Math.max(e.q, 0), 0),
    courses: [],
    ends,
  };
}
