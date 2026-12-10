// The config at the edge: whatever comes in (an older version, the camera's names) is migrated once to the renderer's words.
import { migrateConfig } from './migrate.js';
import { sane } from './when.ts';

/** where the eye stands: a place by its label (centre, peak, lake, above) or a distance in metres and an angle in degrees from the middle */
export type Where = string | { distance: number; angle: number };
/** seed: one number for the whole land, added to every step's own seed (0: the land as written) */
export type Config = {
  land: unknown;
  sea: number;
  place: Where;
  sky: unknown;
  time: number;
  seed: number;
  lat: number;
  date: string;
  /** where the solar system is on its loop, degrees (0 to 360, 0 the Sun's own place; journey.ts): only the stars beyond move */
  journey: number;
};
type Step = { seed?: number; with?: Step[]; lands?: Step[][]; [k: string]: unknown };
/** the land as made: every step's seed moved on by the config's seed */
export function seeded(land: unknown, seed: number): unknown {
  if (!seed || !Array.isArray(land)) return land;
  const step = (st: Step): Step => ({
    ...st,
    seed: (st.seed ?? 0) + seed,
    ...(st.with ? { with: st.with.map(step) } : {}),
    ...(st.lands ? { lands: st.lands.map((l) => l.map(step)) } : {}),
  });
  return (land as Step[]).map(step);
}
export type View = { yaw: number; pitch: number; fov: number };
/** the widest the screen's wider side may span, degrees: past it a flat picture of a round world stretches at the edges (the fish eye) */
export const WIDEST = 70;
/** the widest view a screen of this `aspect` (width over height) allows, as the view's fov (its height, degrees) */
export const widestFov = (aspect: number) =>
  aspect <= 1 ? WIDEST : (2 * Math.atan(Math.tan((WIDEST * Math.PI) / 360) / aspect) * 180) / Math.PI;

type Raw = {
  version?: number;
  land?: unknown;
  sea?: number;
  seed?: number;
  sky?: unknown;
  camera?: {
    distance?: number;
    angle?: number;
    yaw?: number;
    pitch?: number;
    fov?: number;
    time?: number;
    lat?: number;
    date?: string;
    journey?: number;
    place?: Where;
  };
};

/** the renderer's config, and the view the config asked for */
export function toConfig(raw: Raw): {
  config: Config;
  view: Pick<View, 'yaw' | 'pitch'> & Partial<Pick<View, 'fov'>>;
  notes: string[];
} {
  const notes: string[] = [];
  const c = raw.version === undefined || raw.version < 6 ? (migrateConfig(raw, notes) as Raw) : raw;
  const cam = c.camera ?? {};
  // before version 7 the journey was light years along one straight way; it is degrees round a loop now, and an old distance means nothing there: home
  const journey = raw.version === undefined || raw.version < 7 ? 0 : Number(cam.journey);
  return {
    config: {
      land: c.land,
      sea: c.sea ?? 0,
      place: cam.place ?? { distance: cam.distance ?? 0, angle: cam.angle ?? 0 },
      sky: c.sky,
      time: cam.time ?? 17.5, // the first terrain page's default time of day
      seed: Math.max(0, Math.floor(Number(c.seed ?? 0)) || 0),
      ...sane(cam.date, cam.lat),
      journey: Number.isFinite(journey) ? ((journey % 360) + 360) % 360 : 0,
    },
    view: { yaw: cam.yaw ?? 0, pitch: cam.pitch ?? 0, ...(cam.fov === undefined ? {} : { fov: cam.fov }) },
    notes,
  };
}
