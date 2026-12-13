// The config at the edge: whatever comes in (an older version) is migrated once to the renderer's words (version 9: land, sea, flow, surge, seed, sky, place, view, when, journey).
import type { Land, Step } from './language.ts';
import { migrateConfig, type Place } from './migrate.ts';
import { extinctionOf, type SkyConfig } from './skystate.ts';
import { sane } from './when.ts';

/** seed: one number for the whole land, added to every step's own seed (0: the land as written) */
/** the water's visibility as first drawn: 1.7 / (absorption + backscatter) at green, about 16 m */
export const DEFAULT_VISIBILITY = 16;
export type Config = {
  land: Land;
  sea: number;
  /** the river's flow, m3/s (0: none): the volume a second that comes down its course, as a gauge on the bank reads it; the course is a path's, first point to last (route.ts coursesOf) */
  flow: number;
  /** how much the flow comes in swells (0 to 1): 0 steady; 1 it swings between none and twice the flow */
  surge: number;
  /** how far you see into the water, m (a Secchi depth; DEFAULT_VISIBILITY is the clear meadow river the water was drawn with) */
  visibility: number;
  place: Place;
  sky: SkyConfig;
  time: number;
  seed: number;
  lat: number;
  date: string;
  /** where the solar system is on its loop, degrees (0 to 360, 0 the Sun's own place; journey.ts): only the stars beyond move */
  journey: number;
  /** the water lab's own words, read by the lab (Terrain ignores them): what is added to the water, and the mirror */
  water?: unknown;
  mirror?: unknown;
  swell?: unknown;
  inflow?: unknown;
  outflow?: unknown;
  /** the lab's orbit camera (yaw, pitch, dist, target), for pictures */
  orbit?: unknown;
};
/** the land as made: every step's seed moved on by the config's seed */
export function seeded(land: Land, seed: number): Land {
  if (!seed) return land;
  const step = (st: Step): Step => ({
    ...st,
    seed: (st.seed ?? 0) + seed,
    ...(st.with ? { with: st.with.map((l) => l.map(step)) } : {}),
  });
  return land.map(step);
}
export type View = { yaw: number; pitch: number; fov: number };
/** the most the view may zoom in: degrees across the window's shorter side (the zoom's own unit, zoom.ts), decided 2026-12-13 as 5 degrees. Zoom computes nothing: the world is made so that it is right at this zoom, and a pixel at a lesser zoom only filters it (meta/design/engine-audit.md, Decided) */
export const MAX_ZOOM = 5;
/** the finest angle a pixel may span, radians: MAX_ZOOM's degrees over a reference 1000 pixels of the shorter side (a device with more pixels filters finer than the world holds, a device with fewer has them coarser). The world's detail at distance r is `r * MAX_PX_ANGLE` */
export const MAX_PX_ANGLE = (2 * Math.tan((MAX_ZOOM * Math.PI) / 360)) / 1000;
/** the widest the screen's wider side may span, degrees: past it a flat picture of a round world stretches at the edges (the fish eye) */
export const WIDEST = 70;
/** the widest view a screen of this `aspect` (width over height) allows, as the view's fov (its height, degrees) */
export const widestFov = (aspect: number) =>
  aspect <= 1 ? WIDEST : (2 * Math.atan(Math.tan((WIDEST * Math.PI) / 360) / aspect) * 180) / Math.PI;

/** the renderer's config, and the view the config asked for */
export function toConfig(raw: unknown): {
  config: Config;
  view: Pick<View, 'yaw' | 'pitch'> & { zoom?: number | 'life' };
  notes: string[];
} {
  const notes: string[] = [];
  const c = migrateConfig(raw, notes);
  // the steps themselves are not checked here: an op that is no op is noted by compile and passed through (the audit's 3.4 makes this boundary the one validator)
  if (!Array.isArray(c.land)) notes.push('the config has no land (a list of steps), so the land is flat');
  const land = Array.isArray(c.land) ? (c.land as Land) : [];
  if (c.sky !== undefined && (c.sky === null || typeof c.sky !== 'object' || Array.isArray(c.sky)))
    notes.push(`the sky (${JSON.stringify(c.sky)}) is not an object of weather and celestial: the sky is the default`);
  let sky = c.sky !== null && typeof c.sky === 'object' && !Array.isArray(c.sky) ? (c.sky as SkyConfig) : undefined;
  if (sky?.magnification !== undefined) {
    // how many times its true size the sun and the moon are drawn: a number from 1; the default stands for what is not
    const m = sky.magnification as unknown;
    const own = m !== null && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
    if (own !== m)
      notes.push(
        `the sky's magnification (${JSON.stringify(m)}) is not an object of sun and moon: both are the default`,
      );
    const kept: { sun?: number; moon?: number } = {};
    for (const k of ['sun', 'moon'] as const) {
      const v = own[k];
      if (v === undefined) continue;
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1) kept[k] = v;
      else notes.push(`the sky's ${k} magnification (${JSON.stringify(v)}) is not a number from 1: the default`);
    }
    sky = { ...sky, magnification: kept };
  }
  const weather = sky?.weather;
  if (weather !== null && typeof weather === 'object' && !Array.isArray(weather) && 'visibility' in weather) {
    // how far one sees: kilometres above 0, or the word infinity; anything else is dropped (the sky then sees forever)
    const v = (weather as Record<string, unknown>)['visibility'];
    try {
      extinctionOf(v);
    } catch (e) {
      notes.push(`${(e as Error).message}: the weather sees forever`);
      const rest = { ...(weather as Record<string, unknown>) };
      delete rest['visibility'];
      sky = { ...sky, weather: rest };
    }
  }
  const journey = Number(c.journey);
  if (c.journey !== undefined && !Number.isFinite(journey))
    notes.push(`the journey (${JSON.stringify(c.journey)}) is not a number: back home (0)`);
  const flow = Number(c.flow ?? 0);
  if (c.flow !== undefined && !(Number.isFinite(flow) && flow >= 0))
    notes.push(`the flow (${JSON.stringify(c.flow)}) is not a number of m3/s from 0: no flow (0)`);
  const surge = Number(c.surge ?? 0);
  if (c.surge !== undefined && !(Number.isFinite(surge) && surge >= 0 && surge <= 1))
    notes.push(`the surge (${JSON.stringify(c.surge)}) is not a number from 0 to 1: no surge (0)`);
  const visibility = Number(c.visibility ?? DEFAULT_VISIBILITY);
  const visible = Number.isFinite(visibility) && visibility >= 0.2 && visibility <= 30;
  if (c.visibility !== undefined && !visible)
    notes.push(
      `the water's visibility (${JSON.stringify(c.visibility)}) is not a number of metres from 0.2 to 30: used ${DEFAULT_VISIBILITY}`,
    );
  const seed = Math.max(0, Math.floor(Number(c.seed ?? 0)) || 0);
  if (c.seed !== undefined && seed !== c.seed)
    notes.push(`the seed (${JSON.stringify(c.seed)}) is not a whole number from 0: used ${seed}`);
  const w = c.when ?? {};
  const where = sane(w.date, w.lat);
  if (w.date !== undefined && where.date !== w.date)
    notes.push(`the date (${JSON.stringify(w.date)}) is not a date (YYYY-MM-DD): used ${where.date}`);
  if (w.lat !== undefined && where.lat !== Number(w.lat))
    notes.push(`the latitude (${JSON.stringify(w.lat)}) is not a number from -90 to 90: used ${where.lat}`);
  const v = c.view ?? {};
  return {
    config: {
      land,
      sea: c.sea ?? 0,
      flow: Number.isFinite(flow) && flow >= 0 ? flow : 0,
      surge: Number.isFinite(surge) && surge >= 0 && surge <= 1 ? surge : 0,
      visibility: visible ? visibility : DEFAULT_VISIBILITY,
      place: c.place ?? { distance: 0, angle: 0 },
      sky,
      time: w.time ?? 17.5, // the first terrain page's default time of day
      seed,
      ...where,
      journey: Number.isFinite(journey) ? ((journey % 360) + 360) % 360 : 0,
      ...(c.water === undefined ? {} : { water: c.water }),
      ...(c.mirror === undefined ? {} : { mirror: c.mirror }),
      ...(c.swell === undefined ? {} : { swell: c.swell }),
      ...(c.inflow === undefined ? {} : { inflow: c.inflow }),
      ...(c.outflow === undefined ? {} : { outflow: c.outflow }),
      ...(c.orbit === undefined ? {} : { orbit: c.orbit }),
    },
    view: { yaw: v.yaw ?? 0, pitch: v.pitch ?? 0, ...(v.zoom === undefined ? {} : { zoom: v.zoom }) },
    notes,
  };
}

/** what a preset (or a snapshot) holds, as the page applies it: only the parts it states (land, sea, sky, when, view), the rest left as they are */
export function scenePatch(raw: Record<string, unknown>): {
  patch: Partial<Config>;
  view?: Pick<View, 'yaw' | 'pitch'>;
  notes: string[];
} {
  // toConfig fills what is missing; a scene without a land is not a flat land, so it is given an empty one to read, and the land is taken only when held
  const { config: c, view, notes } = toConfig({ land: [], ...raw });
  const patch: Partial<Config> = {};
  if ('land' in raw) patch.land = c.land;
  if ('sea' in raw) patch.sea = c.sea;
  if ('flow' in raw) patch.flow = c.flow;
  if ('surge' in raw) patch.surge = c.surge;
  if ('visibility' in raw) patch.visibility = c.visibility;
  if ('sky' in raw) patch.sky = c.sky;
  const when = raw['when'] !== null && typeof raw['when'] === 'object' ? (raw['when'] as Record<string, unknown>) : {};
  if ('time' in when) patch.time = c.time;
  if ('date' in when) patch.date = c.date;
  if ('lat' in when) patch.lat = c.lat;
  return { patch, ...('view' in raw ? { view: { yaw: view.yaw, pitch: view.pitch } } : {}), notes };
}
