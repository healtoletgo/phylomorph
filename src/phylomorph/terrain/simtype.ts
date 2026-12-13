// What the mesh asks of the water's simulation, and the texture unit it is read from. The one simulation is Landfall's (landfall/water/water.ts); a page with none (Terrain, retired)
// gets `dryWater`: no simulation, the sea made by the analytic waves alone.

/** the texture unit the simulation's output is read by (past the shadow's 17; the device combines 32) */
export const SIM_UNIT = 18;

export type Sim = {
  ok: boolean;
  /** the river's highest level in the scene: the water stands that far above the sea */
  top: number;
  /** the log-polar grid: the eye's x, z, the inner radius, ln(outer/inner); null when there is no simulation to read */
  polar(): number[] | null;
  texture: WebGLTexture | null;
  steps: number;
  stats(): Record<string, unknown> | null;
  invalidate(): void;
  setFlow(v: number, course: Float32Array, n: number): void;
  setSurge(surge: number, seed: number): void;
  advance(t: number, centre: [number, number], knob: number, focus: [number, number]): void;
};

/** what makes the water's simulation */
export type SimMaker = (gl: WebGL2RenderingContext, levels: WebGLTexture[], terrainHead: string) => Sim;

/** no simulation: the sea is the analytic waves (the retired Terrain page) */
export const dryWater: SimMaker = () => ({
  ok: true,
  top: 0,
  polar: () => null,
  texture: null,
  steps: 0,
  stats: () => null,
  invalidate() {},
  setFlow() {},
  setSurge() {},
  advance() {},
});
