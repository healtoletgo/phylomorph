// The land's field on the CPU: the GPU's height texture (terrain.ts), read back once each time the world changes, sampled
// bilinearly by (real distance, bearing). There is no second height function: every CPU need (the mesh, colours, the horizon
// map, the eye's height, the trees) reads this.
import { AROUND, FAR, FIRST, GROWTH, MATTER, ROWS, SEA, type Terrain, terrain } from './terrain.ts';

let field: Terrain | undefined;
let data: Float32Array | undefined;

/** the world's land, built and read back; returns the milliseconds it took (target: under 50) */
export function buildField(): number {
  const t0 = performance.now();
  if (!field) {
    const gl = document.createElement('canvas').getContext('webgl2', { preserveDrawingBuffer: true });
    if (!gl) throw new Error('the land needs WebGL2');
    field = terrain(gl);
  }
  field.build();
  data = field.read();
  return performance.now() - t0;
}
export function fieldData(): Float32Array {
  if (!data) buildField();
  return data as unknown as Float32Array;
}
export const eyeHeight = (): number => fieldData()[0] ?? 0;
export function treePlaces(n: number): { x: number; y: number; z: number }[] {
  fieldData();
  return (field as Terrain).treePlaces(n);
}

const rowOf = (R: number): number =>
  R <= FIRST ? R / FIRST : Math.min(ROWS - 1, 1 + Math.log(R / FIRST) / Math.log(GROWTH));
/** a texel channel (0 height, 1 normal x, 2 normal z, 3 meadow) bilinear at real distance R, bearing a */
function sampleAt(R: number, a: number, k: number): number {
  const d = fieldData();
  const r = rowOf(Math.min(R, FAR));
  const i0 = Math.min(ROWS - 2, Math.floor(r));
  const fr = r - i0;
  let c = ((a / (Math.PI * 2)) * AROUND) % AROUND;
  if (c < 0) c += AROUND;
  const j0 = Math.floor(c);
  const fc = c - j0;
  const j1 = (j0 + 1) % AROUND;
  const t = (i: number, j: number): number => d[(i * AROUND + j) * 4 + k] ?? 0;
  const lo = t(i0, j0) * (1 - fc) + t(i0, j1) * fc;
  const hi = t(i0 + 1, j0) * (1 - fc) + t(i0 + 1, j1) * fc;
  return lo * (1 - fr) + hi * fr;
}
/** the land's height (metres above where the person stands) at real (R, a) */
export const readHeight = (R: number, a: number): number => sampleAt(R, a, 0);
/** the slope in degrees at real (R, a), from the stored normal */
export function slopeDeg(R: number, a: number): number {
  const nx = sampleAt(R, a, 1);
  const nz = sampleAt(R, a, 2);
  return (Math.acos(Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz))) * 180) / Math.PI;
}
const step = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** matter shares (snow, rock) from height and slope: the shader's matterAt, on the CPU */
export function matter(R: number, a: number): { snow: number; rock: number } {
  const h = readHeight(R, a);
  // the slope is the face's, not one column's: averaged over a few columns and rings so gullies don't streak the rock
  const da = ((Math.PI * 2) / AROUND) * 2;
  let deg = 0;
  for (const [fa, fr] of [
    [0, 1],
    [-1, 1],
    [1, 1],
    [0, 0.9],
    [0, 1.1],
    [-2, 1],
    [2, 1],
  ] as const)
    deg += slopeDeg(R * fr, a + fa * da) / 7;
  const high = step(MATTER.snowLine - 120, MATTER.snowLine + 320, h);
  const snow = high * (1 - step(MATTER.snowSlope[0], MATTER.snowSlope[1], deg));
  const rock =
    Math.max(step(MATTER.rockSlope[0], MATTER.rockSlope[1], deg), step(MATTER.greenTop[0], MATTER.greenTop[1], h)) *
    (1 - snow);
  return { snow, rock };
}
export { SEA };
