// The scene's materials: each word of MATERIALS (language.ts) to the core's Material (src/ink/material.ts), its `colour` for now (linear albedo, the same by day and by night; the light and the air do the rest).
// The land stores coverage, never colour (levels.ts: G rock, B snow, A grass, soil the rest), and the fragment shades the sum of coverage times these colours, so a change here needs no rebake.
// Typed over the list, so the table and the list cannot drift apart.

import type { Material, Rgb } from '../../ink/material.ts';
import { MATERIALS, type MaterialName } from './language.ts';

export const materials: Record<MaterialName, Material & { colour: Rgb }> = {
  soil: { colour: [0.24, 0.11, 0.06] }, // a reddish brown (Shawn, 2026-12-11), about as bright as the grey it replaced
  rock: { colour: [0.15, 0.17, 0.21] }, // a blue grey (Shawn, 2026-12-11), a little lighter than soil
  snow: { colour: [0.8, 0.82, 0.86] },
  grass: { colour: [0.165, 0.166, 0.021] }, // a yellowish green (Shawn, 2026-12-11), lightened toward the reference photo by its mid-meadow mean over ours, about (2.2, 1.75, 1.4): a meadow's green, seen from far; near the eye its blades (grass.ts) stand on it
};

/** the colours in the order of MATERIALS, flat (the fragment's uMats[3]) */
export const materialColours = (): Float32Array => Float32Array.from(MATERIALS.flatMap((m) => materials[m].colour));
