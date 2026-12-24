// Which of the scene's plants stand on this land, and where their feet are: the plants' shapes and the meadow both read it.
import type { Plant, Standing } from '../landfall/trees.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json; Ground below is what is used)
import { sea } from './radial.js';

/** The land's own rules for where a plant stands (src/landfall/scene.ts, plantTrees). */
const TREE_LINE = 1386; // metres over the sea
export interface Ground {
  eye: number;
  height: (east: number, north: number) => number;
  hides: (east: number, north: number, reach: number, top: number) => boolean;
}

export function standing(plants: readonly Plant[], land: Ground): Standing[] {
  // (Landfall's z runs south)
  const height = (x: number, z: number): number => land.height(x, -z);
  const out: Standing[] = [];
  for (const p of plants) {
    const { x, z } = p;
    const s = Math.max(1, 0.02 * Math.hypot(x, z));
    const steep = Math.hypot(height(x + s, z) - height(x - s, z), height(x, z + s) - height(x, z - s));
    if (steep >= 2 * s) continue; // (45 degrees)
    const h = height(x, z);
    const over = h - sea;
    if (p.kind === 'tree' ? over <= 0.5 || over >= TREE_LINE : over <= 0.1) continue;
    out.push({
      ...p,
      foot: [x, h - land.eye, z],
      slope: [(height(x + 1, z) - height(x - 1, z)) / 2, (height(x, z + 1) - height(x, z - 1)) / 2],
    });
  }
  return out;
}
