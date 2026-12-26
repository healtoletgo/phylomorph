// Which of the scene's plants stand on this land, and where their feet are: the plants' shapes and the meadow both read it.
import type { Look } from '../language/eval.ts';
import { placed } from './plant-looks.ts';
import type { Plant, Standing } from './plant-shapes.ts';

/** `written`: the scene places it itself, so it stands there whatever the ground; the others only where the ground suits */
export type Given = Plant & { written?: boolean };
/** a plant as the page has it: `look` is its number in the list of looks (plant-looks.ts) */
export type Shown = Omit<Given, 'look' | 'given'> & { look: number; given?: Given['given'] };
/** Plants with what those of their form share, and the place of its first matter in the list of them all. */
export function withLooks(plants: readonly Shown[], looks: readonly Look[]): (Given & { matters: number })[] {
  const { first } = placed(looks);
  return plants.map((one) => ({
    ...{ ...one, given: one.given ?? {}, look: looks[one.look] as Look, matters: first[one.look] as number },
  }));
}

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
  return over > p.look.aboveWater[0] && over < p.look.aboveWater[1];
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
    // one in the water is drawn from its surface up: what is under it would lie over it
    const foot = p.look.aboveWater[0] < 0 ? Math.max(h, level - 0.04) : h;
    out.push({
      ...p,
      foot: [x, foot - land.eye, z],
      slope: [(height(x + 1, z) - height(x - 1, z)) / 2, (height(x, z + 1) - height(x, z - 1)) / 2],
    });
  }
  return out;
}
