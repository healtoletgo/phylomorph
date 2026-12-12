// The scene's materials: each word of MATERIALS (language.ts) to the core's Material (src/ink/material.ts), its `colour` for now (linear albedo, the same by day and by night; the light and the air do the rest).
// The land stores coverage, never colour (levels.ts: G rock, B snow, A grass, soil the rest), and the fragment shades the sum of coverage times these colours, so a change here needs no rebake.
// Beside the colour, what the ground does to a wave that meets it (the lab's, water-study): `reflection` and `transmission` are the share of a wave's height turned back and let through (coastal engineering's coefficients); `friction`
// is the share lost in the bed; the loss is 1 - reflection - transmission, with no word of its own. Each is weighted by coverage as the colour is.
// Typed over the list, so the table and the list cannot drift apart.

import type { Material, Rgb } from '../../ink/material.ts';
import { MATERIALS, type MaterialName } from './language.ts';

export type WaterTerms = { reflection: number; transmission: number; friction: number };
export const materials: Record<MaterialName, Material & { colour: Rgb } & WaterTerms> = {
  soil: { colour: [0.24, 0.11, 0.06], reflection: 0.15, transmission: 0.1, friction: 0.55 }, // a reddish brown (Shawn, 2026-12-11), about as bright as the grey it replaced
  rock: { colour: [0.15, 0.17, 0.21], reflection: 0.92, transmission: 0, friction: 0.05 }, // a blue grey (Shawn, 2026-12-11), a little lighter than soil
  snow: { colour: [0.8, 0.82, 0.86], reflection: 0.3, transmission: 0.1, friction: 0.3 },
  grass: { colour: [0.165, 0.166, 0.021], reflection: 0.08, transmission: 0.2, friction: 0.75 }, // a yellowish green (Shawn, 2026-12-11), lightened toward the reference photo by its mid-meadow mean over ours, about (2.2, 1.75, 1.4): a meadow's green, seen from far; near the eye its blades (grass.ts) stand on it
};

/** the colours in the order of MATERIALS, flat (the fragment's uMats[3]) */
export const materialColours = (): Float32Array => Float32Array.from(MATERIALS.flatMap((m) => materials[m].colour));

/** the water terms in the order of MATERIALS, as `[reflection, transmission, friction]` each (the lab's uWater[4]) */
export const materialWater = (): Float32Array =>
  Float32Array.from(
    MATERIALS.flatMap((m) => [materials[m].reflection, materials[m].transmission, materials[m].friction]),
  );
