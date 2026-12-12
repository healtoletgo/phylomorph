// Making a thing: a course, a pool (a course of one place) or a water feature of a preset, at a place (metres from the middle). The one place that adds to a scene's lists.

import { MAX_BEDS } from '../terrain/course.ts';
import type { Course } from '../terrain/language.ts';
import { WATER_PRESETS, type WaterItem, type WaterPreset } from '../water/features.ts';
import { placeAt, relandOf, type Scene } from './scene.ts';

export type { WaterPreset };
export const COURSE_START = { width: 6, depth: 1.5, slope: 40, flow: 4 } as const;
export const POOL_START = { width: 14, depth: 1.5, slope: 40 } as const;

export function makeThing(s: Scene, what: 'course' | 'pool' | WaterPreset, x: number, z: number): Course | WaterItem {
  const p = placeAt(x, z);
  if (what === 'course' || what === 'pool') {
    if (s.courses.length >= MAX_BEDS) throw new Error(`a scene holds at most ${MAX_BEDS} courses and pools`);
    const c: Course = { points: [p], ...(what === 'course' ? COURSE_START : POOL_START) };
    s.courses.push(c);
    relandOf(s);
    return c;
  }
  const w = WATER_PRESETS[what].make(Math.round(p.distance * 100) / 100, Math.round(p.angle * 10) / 10);
  s.water.push(w);
  return w;
}
/** remove a course or a water item from a scene */
export function removeThing(s: Scene, of: Course | WaterItem): void {
  const c = s.courses.indexOf(of as Course);
  if (c >= 0) {
    s.courses.splice(c, 1);
    relandOf(s);
    return;
  }
  const w = s.water.indexOf(of as WaterItem);
  if (w < 0) throw new Error('that thing is not in the scene');
  s.water.splice(w, 1);
}
