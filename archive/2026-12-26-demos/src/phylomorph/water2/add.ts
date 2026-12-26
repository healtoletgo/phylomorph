// Making a thing: a course, a pool (a course of one place), a breakwater (a course that raises the land), the sea or a water feature of a preset, at a place (metres from the middle).
// The one place that adds to a scene's lists.

import type { BedCourse as Course } from '../terrain/course.ts';
import { MAX_BEDS } from '../terrain/course.ts';
import { WATER_PRESETS, type WaterItemR as WaterItem, type WaterPreset } from '../water/features.ts';
import { aboutOf } from '../water/ranges.ts';
import { newSea, placeAt, relandOf, type Scene, type Sea } from './scene.ts';

export type { WaterPreset };
export const COURSE_START = { width: 6, depth: 1.5, slope: 40, flow: 4 } as const;
export const POOL_START = { width: 14, depth: 1.5, slope: 40 } as const;
/** a breakwater raises the land 4 m (a negative depth) over a bank 3 m across, its sides steep */
export const BREAKWATER_START = { width: 3, depth: -4, slope: 70 } as const;
export type Making = 'course' | 'pool' | 'breakwater' | 'sea';

export function makeThing(s: Scene, what: Making | WaterPreset, x: number, z: number): Course | Sea | WaterItem {
  const p = placeAt(x, z);
  if (what === 'sea') {
    if (s.sea) throw new Error('a world has one sea');
    s.sea = newSea([p]);
    relandOf(s);
    return s.sea;
  }
  if (what === 'course' || what === 'pool' || what === 'breakwater') {
    if (s.courses.length >= MAX_BEDS)
      throw new Error(`a scene holds at most ${MAX_BEDS} courses, pools and breakwaters`);
    const start = what === 'course' ? COURSE_START : what === 'pool' ? POOL_START : BREAKWATER_START;
    const c: Course = { points: [p], ...start };
    s.courses.push(c);
    relandOf(s);
    return c;
  }
  const w = WATER_PRESETS[what].make(Math.round(p.distance * 100) / 100, Math.round(p.angle * 10) / 10);
  // a new thing's numbers of time begin as a range of a fifth either side (drag the thumbs together for the rigid look)
  const made = w as unknown as Record<string, unknown>;
  for (const k of ['period', 'height', 'amplitude', 'frequency'])
    if (typeof made[k] === 'number') made[k] = aboutOf(made[k]);
  s.water.push(w);
  return w;
}
/** remove a course, the sea or a water item from a scene */
export function removeThing(s: Scene, of: Course | Sea | WaterItem): void {
  if (of === s.sea) {
    delete s.sea;
    relandOf(s);
    return;
  }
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
