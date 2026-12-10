// The config at the edge: whatever comes in (an older version, the camera's names) is migrated once to the renderer's words.
import type { Land, Step } from './language.ts';
import { migrateConfig, type Where } from './migrate.ts';
import { sane } from './when.ts';

/** seed: one number for the whole land, added to every step's own seed (0: the land as written) */
export type Config = {
  land: Land;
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
/** the land as made: every step's seed moved on by the config's seed */
export function seeded(land: Land, seed: number): Land {
  if (!seed) return land;
  const step = (st: Step): Step => ({
    ...st,
    seed: (st.seed ?? 0) + seed,
    ...(st.with ? { with: st.with.map(step) } : {}),
    ...(st.lands ? { lands: st.lands.map((l) => l.map(step)) } : {}),
  });
  return land.map(step);
}
export type View = { yaw: number; pitch: number; fov: number };
/** the widest the screen's wider side may span, degrees: past it a flat picture of a round world stretches at the edges (the fish eye) */
export const WIDEST = 70;
/** the widest view a screen of this `aspect` (width over height) allows, as the view's fov (its height, degrees) */
export const widestFov = (aspect: number) =>
  aspect <= 1 ? WIDEST : (2 * Math.atan(Math.tan((WIDEST * Math.PI) / 360) / aspect) * 180) / Math.PI;

/** the renderer's config, and the view the config asked for */
export function toConfig(raw: unknown): {
  config: Config;
  view: Pick<View, 'yaw' | 'pitch'> & Partial<Pick<View, 'fov'>>;
  notes: string[];
} {
  const notes: string[] = [];
  const c = migrateConfig(raw, notes);
  const cam = c.camera ?? {};
  // the steps themselves are not checked here: an op that is no op is noted by compile and passed through (the audit's 3.4 makes this boundary the one validator)
  if (!Array.isArray(c.land)) notes.push('the config has no land (a list of steps), so the land is flat');
  const land = Array.isArray(c.land) ? (c.land as Land) : [];
  // before version 7 the journey was light years along one straight way; it is degrees round a loop now, and an old distance means nothing there: home
  const journey = (c.version ?? 0) < 7 ? 0 : Number(cam.journey);
  if ((c.version ?? 0) < 7 && cam.journey !== undefined && Number(cam.journey) !== 0)
    notes.push(
      `the journey (${JSON.stringify(cam.journey)}) was a distance before version 7 and means nothing now: back home (0)`,
    );
  else if (cam.journey !== undefined && !Number.isFinite(journey))
    notes.push(`the journey (${JSON.stringify(cam.journey)}) is not a number: back home (0)`);
  const seed = Math.max(0, Math.floor(Number(c.seed ?? 0)) || 0);
  if (c.seed !== undefined && seed !== c.seed)
    notes.push(`the seed (${JSON.stringify(c.seed)}) is not a whole number from 0: used ${seed}`);
  const where = sane(cam.date, cam.lat);
  if (cam.date !== undefined && where.date !== cam.date)
    notes.push(`the date (${JSON.stringify(cam.date)}) is not a date (YYYY-MM-DD): used ${where.date}`);
  if (cam.lat !== undefined && where.lat !== Number(cam.lat))
    notes.push(`the latitude (${JSON.stringify(cam.lat)}) is not a number from -90 to 90: used ${where.lat}`);
  return {
    config: {
      land,
      sea: c.sea ?? 0,
      place: cam.place ?? { distance: cam.distance ?? 0, angle: cam.angle ?? 0 },
      sky: c.sky,
      time: cam.time ?? 17.5, // the first terrain page's default time of day
      seed,
      ...where,
      journey: Number.isFinite(journey) ? ((journey % 360) + 360) % 360 : 0,
    },
    view: { yaw: cam.yaw ?? 0, pitch: cam.pitch ?? 0, ...(cam.fov === undefined ? {} : { fov: cam.fov }) },
    notes,
  };
}
