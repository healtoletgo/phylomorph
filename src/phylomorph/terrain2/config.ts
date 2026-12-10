// The config at the edge: whatever comes in (an older version, the camera's names) is migrated once to the renderer's words.
import { migrateConfig } from '../terrain/migrate.js';

/** where the eye stands: a place by its label (centre, peak, lake, above) or a distance in metres and an angle in degrees from the middle */
export type Where = string | { distance: number; angle: number };
export type Config = { land: unknown; sea: number; place: Where; sky: unknown; time: number };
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
  sky?: unknown;
  camera?: {
    distance?: number;
    angle?: number;
    yaw?: number;
    pitch?: number;
    fov?: number;
    time?: number;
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
  return {
    config: {
      land: c.land,
      sea: c.sea ?? 0,
      place: cam.place ?? { distance: cam.distance ?? 0, angle: cam.angle ?? 0 },
      sky: c.sky,
      time: cam.time ?? 17.5, // terrain/'s default time of day
    },
    view: { yaw: cam.yaw ?? 0, pitch: cam.pitch ?? 0, ...(cam.fov === undefined ? {} : { fov: cam.fov }) },
    notes,
  };
}
