import { airOf, type When } from './air.ts';
import type { Bedrock } from './bedrock.js';

export const NO_SKY = 1;
export const REFERENCE_TERRAIN = 8;
export const SOLID = 16;
export const PANORAMA = 32;
export const DIRECT_TERRAIN = 64;
export const FALLBACK_TERRAIN = 128;
export const RESOLVED_TERRAIN = 256;
export const RESPONSE_TERRAIN = 512;
export const NO_STARS = 1024;
export const NO_MOON = 2048;
export const NO_MILKY_WAY = 4096;

/** Local mean solar time for the moving-light comparisons. */
export const summerLight = (time: number): When => ({ time, date: '2026-06-21', lat: 40 });

type View = Readonly<{ yaw: number; pitch: number; fov: number }>;
export type Footprint = Readonly<{ w: number; h: number }>;

/** Update when daily rotation would move the light by half a device pixel at the edge of the view. */
export function clockLight(
  start: When,
  elapsedMs: number,
  previousMs: number,
  rate: number,
  fov: number,
  { w, h }: Footprint,
): { when: When; sampledMs: number; nextMs: number } {
  const vertical = Math.tan(fov / 2);
  const horizontal = (vertical * w) / h;
  const radians = vertical / (h * (1 + vertical ** 2 + horizontal ** 2));
  const stepMs = (radians * 86_400_000) / (2 * Math.PI * rate);
  const sampledMs = elapsedMs >= previousMs + stepMs ? elapsedMs : previousMs;
  const hours = start.time + (sampledMs * rate) / 3_600_000;
  const days = Math.floor(hours / 24);
  const date =
    days === 0 ? start.date : new Date(Date.parse(start.date) + days * 86_400_000).toISOString().slice(0, 10);
  return { when: { ...start, time: hours % 24, date }, sampledMs, nextMs: sampledMs + stepMs };
}

/** The scene seen from the fixed eye, with angles in radians and a footprint in device pixels. */
export type SceneRequest = Readonly<{ view: View; footprint: Footprint; when: Readonly<When> }>;

/** The eye owns its air and display settings. Rust tracks the last submitted view. Returns whether a frame is owed. */
export function sceneEvaluator(bedrock: Bedrock, canvas: HTMLCanvasElement) {
  let lit: Readonly<When> | undefined;
  let appliedMask = 0;
  return ({ view, footprint, when }: SceneRequest, mask: number): boolean => {
    const { w, h } = footprint;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      bedrock.resize(w, h);
    }
    if (!lit || lit.time !== when.time || lit.date !== when.date || lit.lat !== when.lat) {
      const air = airOf(when);
      bedrock.set_air(air.sun, air.rows);
      lit = when;
    }
    if (appliedMask !== mask) {
      bedrock.set_skip(mask);
      appliedMask = mask;
    }
    // Stars follow scene time too. Revisiting a direction gives the same sky.
    bedrock.frame(when.time * 3600, view.yaw, view.pitch, view.fov);
    return bedrock.wants_frame();
  };
}
