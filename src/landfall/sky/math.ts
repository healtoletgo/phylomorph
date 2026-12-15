// Vendored from Terrain's math.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The small numbers the page's parts share: one seeded generator, angles, easings, the Earth's radius, the touch test,
// a time stamp.

/** the Earth's radius, metres (the ground falls away by d * d / (2 * R_EARTH) at distance d) */
export const R_EARTH = 6371000;

/** a coarse pointer (a finger): decided once at load */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** a small seeded generator (the same numbers the first terrain page drew from, so a ranged land is the same land) */
export const rngOf = (seed: number) => {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** the shorter way round a turn of `period` (-period/2 to period/2) */
export const wrapBy = (d: number, period: number) => ((((d + period / 2) % period) + period) % period) - period / 2;
/** the shorter way round a turn in degrees */
export const wrapDeg = (d: number) => wrapBy(d, 360);

/** ease out: fast, then slow (k 0..1) */
export const easeOutCubic = (k: number) => 1 - (1 - k) ** 3;
/** ease in and out (t 0..1) */
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** 0 below `a`, 1 above `b`, smooth between */
export const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** "Dec 10 4:23pm" */
export const stamp = (ms: number): string => {
  const d = new Date(ms);
  const h = d.getHours();
  return `${d.toLocaleString('en-US', {
    month: 'short',
  })} ${d.getDate()} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};

/**
 * the share (0 to 1) of a feature of `size` metres that a sample `footprint` metres wide shows:
 * whole while the feature is two footprints across, none at one, smooth between (the twin of resolved.glsl)
 */
export const resolved = (size: number, footprint: number) => {
  const t = Math.min(1, Math.max(0, (footprint / size - 0.5) / 0.5));
  return 1 - t * t * (3 - 2 * t);
};

/**
 * the footprint of a pixel on the ground, metres, at distance `r` metres from the eye,
 * for a pixel `pxAngle` radians wide (the twin of footprint() in footprint.glsl,
 * which reads it from the screen's own derivatives)
 */
export const footprintAt = (r: number, pxAngle: number) => r * pxAngle;
