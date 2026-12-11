// The water's current, baked: a world-aligned map of the direction of the nearest course (first point to last) times its fade (full within 120 m of a course, none past 250 m),
// in two layers round the eye like the cloud shadows (sky/shadow.ts): a near one (8 m texels, the river's bends) and a wide one (the rest). waves.glsl flowAt reads it (times the current).
// Made on the CPU when the courses change or the eye leaves the snapped centre, not every frame. A texel is two signed bytes (-127..127 is -1..1; zero is exact).
import { made } from './gl.ts';
import { problem } from './problems.ts';

/** the texture unit the water reads the map on */
export const FLOW_UNIT = 18;
/** the layers' sides, metres, and the distance their centres are snapped to (so the map is not re-made at every step) */
const EXTENT = [2048, 20480] as const;
const SNAP = [256, 2560] as const;
const SIZE = 256;
const FADE_FROM = 120;
const FADE_TO = 250;

type Course = readonly (readonly [number, number])[];

export function createFlow(gl: WebGL2RenderingContext) {
  const tex = made(gl.createTexture(), 'texture');
  gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG8_SNORM, SIZE, SIZE, 2);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const err = gl.getError();
  if (err !== gl.NO_ERROR)
    problem(`flow map: its texture could not be made (GL error 0x${err.toString(16)}): the water has no current`);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  gl.activeTexture(gl.TEXTURE0);

  let courses: readonly Course[] | null = null;
  let centres: [number, number][] = [];
  let have = false;
  let failed = err !== gl.NO_ERROR;

  /** the segments (first point to last) of the courses: start, direction */
  const segments = (): number[] => {
    const out: number[] = [];
    for (const way of courses ?? [])
      for (let i = 1; i < way.length; i++) {
        const [x0, z0] = way[i - 1] as [number, number];
        const [x1, z1] = way[i] as [number, number];
        out.push(x0, z0, x1 - x0, z1 - z0);
      }
    return out;
  };

  const bake = (layer: number, cx: number, cz: number, seg: number[]) => {
    const side = EXTENT[layer] as number;
    const px = new Int8Array(SIZE * SIZE * 2);
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++) {
        const x = cx + ((i + 0.5) / SIZE - 0.5) * side;
        const z = cz + ((j + 0.5) / SIZE - 0.5) * side;
        let best = 1e18;
        let tx = 1;
        let tz = 0;
        for (let k = 0; k < seg.length; k += 4) {
          const ax = seg[k] as number;
          const az = seg[k + 1] as number;
          const dx = seg[k + 2] as number;
          const dz = seg[k + 3] as number;
          const qx = x - ax;
          const qz = z - az;
          const t = Math.min(1, Math.max(0, (qx * dx + qz * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
          const ex = qx - dx * t;
          const ez = qz - dz * t;
          const l = ex * ex + ez * ez;
          if (l < best) {
            best = l;
            tx = dx;
            tz = dz;
          }
        }
        const d = Math.sqrt(best);
        const u = Math.min(1, Math.max(0, (d - FADE_FROM) / (FADE_TO - FADE_FROM)));
        const fade = 1 - u * u * (3 - 2 * u);
        const n = Math.hypot(tx, tz) || 1;
        const o = 2 * (j * SIZE + i);
        px[o] = Math.round((tx / n) * fade * 127);
        px[o + 1] = Math.round((tz / n) * fade * 127);
      }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, SIZE, SIZE, 1, gl.RG, gl.BYTE, px);
  };

  return {
    /** the courses the map is made from (a new set makes it again at the next `update`) */
    set(c: readonly Course[]) {
      if (c === courses) return;
      courses = c;
      centres = [];
      have = false;
    },
    /** binds the map and fills `out` (the near layer's centre x, z, side, then the wide layer's) for the frame; makes the map when it is out of date. Side 0: none */
    update(eye: [number, number, number], out: number[]) {
      out.fill(0);
      gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.activeTexture(gl.TEXTURE0);
      if (failed || !courses?.some((w) => w.length > 1)) return;
      const cs = SNAP.map((s) => [Math.round(eye[0] / s) * s, Math.round(eye[2] / s) * s] as [number, number]);
      if (!have || cs.some((c, i) => c[0] !== centres[i]?.[0] || c[1] !== centres[i]?.[1])) {
        gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
        const seg = segments();
        cs.forEach((c, i) => {
          bake(i, c[0], c[1], seg);
        });
        gl.activeTexture(gl.TEXTURE0);
        const e = gl.getError();
        if (e !== gl.NO_ERROR) {
          failed = true;
          problem(`flow map: uploading it failed (GL error 0x${e.toString(16)}): the water has no current`);
          return;
        }
        centres = cs;
        have = true;
      }
      out[0] = (centres[0] as [number, number])[0];
      out[1] = (centres[0] as [number, number])[1];
      out[2] = EXTENT[0];
      out[3] = (centres[1] as [number, number])[0];
      out[4] = (centres[1] as [number, number])[1];
      out[5] = EXTENT[1];
    },
  };
}
