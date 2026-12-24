// Which of the scene's plants stand on this land, and where their feet are: the plants' shapes and the meadow both read it.
import type { Plant, Standing } from '../landfall/trees.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json; Ground below is what is used)
import { sea } from './radial.js';

/** The land's own rules for where a plant stands (src/landfall/scene.ts, plantTrees). */
const TREE_LINE = 1386; // metres over the sea
const REED_DEPTH = 0.5; // reeds stand in no deeper water
const REED_OVER = 0.25; // nor so far over it
/** `written`: the scene places it itself, so it stands there whatever the ground; the others only where the ground suits */
export type Given = Plant & { written?: boolean };
export interface Ground {
  eye: number;
  height: (east: number, north: number) => number;
  water: (east: number, north: number) => number;
  hides: (east: number, north: number, reach: number, top: number) => boolean;
}

/** Whether the ground suits a plant: not too steep, and as wet or as dry as its kind bears. */
function suits(p: Plant, h: number, level: number, height: (x: number, z: number) => number): boolean {
  const { x, z } = p;
  const s = Math.max(1, 0.02 * Math.hypot(x, z));
  const steep = Math.hypot(height(x + s, z) - height(x - s, z), height(x, z + s) - height(x, z - s));
  if (steep >= 2 * s) return false; // (45 degrees)
  const over = h - level;
  if (p.kind === 'reed') return over > -REED_DEPTH && over < REED_OVER;
  return p.kind === 'tree' ? over > 0.5 && h < sea + TREE_LINE : over > 0.1;
}

export function standing(plants: readonly Given[], land: Ground): Standing[] {
  // (Landfall's z runs south)
  const height = (x: number, z: number): number => land.height(x, -z);
  const out: Standing[] = [];
  for (const p of plants) {
    const { x, z } = p;
    const h = height(x, z);
    const level = land.water(x, -z);
    if (!p.written && !suits(p, h, level, height)) continue;
    // a reed in the water is drawn from its surface up: what is under it would lie over it
    const foot = p.kind === 'reed' ? Math.max(h, level - 0.04) : h;
    out.push({
      ...p,
      foot: [x, foot - land.eye, z],
      slope: [(height(x + 1, z) - height(x - 1, z)) / 2, (height(x, z + 1) - height(x, z - 1)) / 2],
    });
  }
  return out;
}
