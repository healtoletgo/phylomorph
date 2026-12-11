// The water's current, baked: a world-aligned map of the direction of the nearest course (first point to last) times its fade (full within 120 m of a course, none past 250 m),
// in two layers round the eye like the cloud shadows (sky/shadow.ts): a near one (8 m texels, the river's bends) and a wide one (the rest). waves.glsl flowAt reads it (times the current).
// Made on the CPU when the courses change or the eye leaves the snapped centre, not every frame. A texel is two half floats (RG16F).
import { made } from './gl.ts';
import { problem } from './problems.ts';

/** the texture unit the water reads the map on */
export const FLOW_UNIT = 18;
/** the layers' sides, metres, and the distance their centres are snapped to (so the map is not re-made at every step) */
const EXTENT = [1024, 20480] as const;
const SNAP = [128, 2560] as const;
const SIZE = 512;
const FADE_FROM = 120;
const FADE_TO = 250;

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** a number in -1..1 as a half float's bits, rounded to nearest (under 6e-5 it flushes to 0: far under what the water can show) */
const half = (x: number): number => {
  f32[0] = x;
  const b = u32[0] as number;
  const e = ((b >>> 23) & 0xff) - 112;
  if (e <= 0) return 0;
  return ((b >>> 16) & 0x8000) | ((e << 10) + (((b & 0x7fffff) + 0x1000) >>> 13));
};

type Course = readonly (readonly [number, number])[];

export function createFlow(gl: WebGL2RenderingContext) {
  const tex = made(gl.createTexture(), 'texture');
  gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG16F, SIZE, SIZE, 2);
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
  let centres: ([number, number] | null)[] = [null, null]; // where each layer was made (null: not yet)
  let ms = 0; // the last layer's CPU ms to make (a check reads it)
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

  const bake = (layer: number, cx: number, cz: number, all: number[]) => {
    const side = EXTENT[layer] as number;
    // only the segments that can reach a texel of the map within the fade (a texel farther than that from every course has no flow whatever its nearest tangent)
    const seg: number[] = [];
    const r = side / 2 + FADE_TO;
    for (let k = 0; k < all.length; k += 4) {
      const ax = all[k] as number;
      const az = all[k + 1] as number;
      const bx = ax + (all[k + 2] as number);
      const bz = az + (all[k + 3] as number);
      if (
        Math.max(ax, bx) < cx - r ||
        Math.min(ax, bx) > cx + r ||
        Math.max(az, bz) < cz - r ||
        Math.min(az, bz) > cz + r
      )
        continue;
      seg.push(ax, az, all[k + 2] as number, all[k + 3] as number);
    }
    const px = new Uint16Array(SIZE * SIZE * 2);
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
        px[o] = half((tx / n) * fade);
        px[o + 1] = half((tz / n) * fade);
      }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, SIZE, SIZE, 1, gl.RG, gl.HALF_FLOAT, px);
  };

  return {
    get ms() {
      return ms;
    },
    /** the courses the map is made from (a new set makes it again at the next `update`) */
    set(c: readonly Course[]) {
      if (c === courses) return;
      courses = c;
      centres = [null, null];
    },
    /** binds the map and fills `out` (the near layer's centre x, z, side, then the wide layer's) for the frame; makes the map when it is out of date. Side 0: none */
    update(eye: [number, number, number], out: number[]) {
      out.fill(0);
      gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.activeTexture(gl.TEXTURE0);
      if (failed || !courses?.some((w) => w.length > 1)) return;
      const cs = SNAP.map((s) => [Math.round(eye[0] / s) * s, Math.round(eye[2] / s) * s] as [number, number]);
      let seg: number[] | null = null; // the courses' segments, listed once if any layer is to be made
      gl.activeTexture(gl.TEXTURE0 + FLOW_UNIT);
      cs.forEach((c, i) => {
        if (c[0] === centres[i]?.[0] && c[1] === centres[i]?.[1]) return;
        seg ??= segments();
        const t0 = performance.now();
        bake(i, c[0], c[1], seg);
        ms = performance.now() - t0;
        centres[i] = c;
      });
      gl.activeTexture(gl.TEXTURE0);
      const e = gl.getError();
      if (e !== gl.NO_ERROR) {
        failed = true;
        problem(`flow map: uploading it failed (GL error 0x${e.toString(16)}): the water has no current`);
        return;
      }
      out[0] = (cs[0] as [number, number])[0];
      out[1] = (cs[0] as [number, number])[1];
      out[2] = EXTENT[0];
      out[3] = (cs[1] as [number, number])[0];
      out[4] = (cs[1] as [number, number])[1];
      out[5] = EXTENT[1];
    },
  };
}
