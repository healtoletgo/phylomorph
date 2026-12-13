// The water's simulated band (round 5, step 2 of meta/design/water-bands.md): a linear wave equation on tiles, advected by the baked `flow`, only where local sources disturb the water.
// THIS IS WHERE IT PLUGS IN. Step 1 made the water `level` plus bands without it: `Sources` (what disturbs the water, in Terrain's x, z, metres from the eye) is what main.ts hands over
// with `r.setWater(world.sources)` beside `setRocks`; the renderer passes it to the mesh's `setWater`, which today only reads the river's levels (for culling) and which step 2 extends to open tiles on
// the sources, step them (`stepsDue`, simcount.ts) and add `resolved(2 dx, footprint) * grad h` to the slope in water.frag.glsl (its `waterBand` stub).

export type Disc = { x: number; z: number; r: number };
/** where the near water is stirred (rapids), stilled (calm): discs on Terrain's ground, metres from the eye */
export type WaterSources = {
  rapids: Disc[];
  calm: Disc[];
  /** rocks standing in the river: the waves meet them as walls */
  obstacles: Disc[];
  /** the river's water: the trench's own vertices, their level the ground's */
  river: { x: number; z: number; level: number; half: number; w: number; depth: number }[];
};

/** how far above the sea the water can stand: the river's highest level (a wedge of the mesh whose lowest vertex is above it has no water) */
export const topOf = (s: WaterSources): number => Math.max(0, ...s.river.map((c) => c.level));
