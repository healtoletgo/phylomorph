// The round-1 world: rolling hills (noise) with three peaks (cones), as a field DAG built in TypeScript. The Form evaluator of round 2
// replaces this file's job; the settings are what a page hook changes to show a re-bake without a recompile.
import { add, cone, type Node, noise } from './field.ts';

export interface Settings {
  hillAmp: number; // metres
  hillScale: number; // metres: wavelength of the first octave
  peak: number; // metres: the tallest cone
}
export const defaults: Settings = { hillAmp: 60, hillScale: 5000, peak: 900 };

export function world(s: Settings): Node {
  return add(
    noise({ scale: s.hillScale, amp: s.hillAmp, octaves: 18, seed: 3 }),
    cone({ x: 7000, z: -1500, height: s.peak, radius: 6000 }),
    cone({ x: 4000, z: 3000, height: s.peak / 3, radius: 2500 }),
    cone({ x: -3000, z: -2000, height: s.peak / 2, radius: 3500 }),
  );
}
