// Vendored from Terrain's sky/shadow.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// The clouds' shadows: a world-aligned map of the sunlight the sky's own clouds let through (shadow.glsl reads the same cloud functions
// and the same drift the sky draws with), in two layers round the eye: a near one (the meadow's shadows, sharp) and a far one (the range).
// The land, the water and the blades read it (haze.glsl, cloudSun) and dim only their direct sunlight. Made when the sun has
// moved at all, or the clouds or the eye enough. A failure is a problem() and the scene draws without shadows.
import { build, linked, locations, made } from '../gl.ts';
import { note, problem } from '../problems.ts';
import type { SkyState } from '../skystate.ts';
import { SHADOW_FRAGMENT, VERT } from './shader.ts';

/** the texture unit the land, the water and the blades read the map on */
export const SHADOW_UNIT = 17; // past the land's sixteen and the blades' seventeenth (levels, sky light, cube, material): the device combines 32
/** the two layers' sides, metres, and their size in texels */
export const SHADOW_EXTENT = [4000, 60000] as const;
const SIZE = 256;
/** the sun's sine under which the shadows fade out (a low sun's are long and offset; under the horizon there are none) */
const SUN_FROM = 0.03;
const SUN_TO = 0.1;
/** metres the cumulus's shadows move for one unit of the clouds' drift (shadow.glsl: planeAt at H_CU, CU_ALT, u_windOff / CU_L) */
const SLIDE = 1500 / ((0.95 * 2.5) / 2) / 2;
/** the eye's height over the sea above which the map is not made (Above) */
const EYE_MAX = 6000;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createCloudShadow(gl: WebGL2RenderingContext, noise: WebGLTexture) {
  const b = build(gl, VERT, SHADOW_FRAGMENT, 'cloud shadow');
  let u: ReturnType<typeof locations> | null = null;
  let failed = false;
  const tex = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, SIZE, SIZE, 2);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = made(gl.createFramebuffer(), 'framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  for (let k = 0; k < 2; k++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE && !failed) {
      failed = true;
      problem(`cloud shadow: framebuffer incomplete (0x${s.toString(16)}): the land draws without cloud shadows`);
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);

  let key = '';
  let madeAt = 0; // the clouds' drift when the map was made
  let ms = 0; // CPU ms of the last make (the GPU's is in the passes' timer: 'shadow')
  let made_ = 0;

  /** the strength 0..1 the map is read with this frame; 0 when no cloud, no sun, or the eye too high */
  const wanted = (s: SkyState, above: number): number => {
    const c = s.clouds;
    const any = c.stratus + c.stratocumulus + c.cumulus + c.nimbostratus + c.altostratus + c.altocumulus;
    if (any < 0.02) return 0;
    return smooth(SUN_FROM, SUN_TO, Math.sin(s.sunElevation)) * (1 - smooth(EYE_MAX * 0.6, EYE_MAX, above));
  };

  return {
    texture: tex,
    /** the map's layer `k` as it is, SIZE x SIZE bytes, 255 the sun let through whole (a read for checks only) */
    read(k: number): Uint8Array {
      const rgba = new Uint8Array(SIZE * SIZE * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k);
      gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return rgba.filter((_, i) => i % 4 === 0);
    },
    /** ms to make the map once, the GPU finished (median of `n`; leaves the map as made now): 0 when none is wanted */
    cost(s: SkyState, windOff: number, evo: number, eye: [number, number, number], above: number, n = 15): number {
      const out = [0, 0, 1, 0, 0, 0, 1, 0];
      const px = new Uint8Array(4);
      const t: number[] = [];
      for (let i = 0; i < n; i++) {
        key = '';
        const a = performance.now();
        this.update(s, windOff, evo, eye, above, out);
        if (out[3] === 0) return 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        t.push(performance.now() - a);
      }
      t.sort((x, y) => x - y);
      return Number((t[t.length >> 1] ?? 0).toFixed(2));
    },
    get made() {
      return made_;
    },
    get ms() {
      return ms;
    },
    /**
     * Fills `out` (the frame's 8 numbers: the near layer's centre x, z, side and the strength, then the far layer's) and, if the clouds, the sun or
     * the eye have moved enough since the map was made, makes it again. `eye` is where the eye is over the land, `above` its height over the sea.
     * Leaves the map bound on SHADOW_UNIT.
     */
    update(s: SkyState, windOff: number, evo: number, eye: [number, number, number], above: number, out: number[]) {
      gl.activeTexture(gl.TEXTURE0 + SHADOW_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.activeTexture(gl.TEXTURE0);
      const k = failed || b.state === 'failed' ? 0 : wanted(s, above);
      out.fill(0);
      if (k <= 0) return;
      if (b.state === 'building') {
        const ok = linked(gl, b);
        if (ok === null) return; // still compiling: no shadows yet
        if (!ok) {
          failed = true; // (the problem is recorded by the build)
          note('cloud shadow: its shader did not link: the land draws without cloud shadows');
          return;
        }
      }
      u ??= locations(gl, b.prog);
      // the layers' centres: snapped to their own texels, so a moving eye does not make the shadows swim
      const cs = SHADOW_EXTENT.map((e) => {
        const t = e / SIZE;
        return [Math.round(eye[0] / t) * t, Math.round(eye[2] / t) * t] as const;
      });
      out[0] = cs[0]?.[0] ?? 0;
      out[1] = cs[0]?.[1] ?? 0;
      out[2] = SHADOW_EXTENT[0];
      out[3] = k;
      out[4] = cs[1]?.[0] ?? 0;
      out[5] = cs[1]?.[1] ?? 0;
      out[6] = SHADOW_EXTENT[1];
      const c = s.clouds;
      const now = [
        Math.round(windOff / 0.01),
        Math.round(evo / 0.03),
        s.sunElevation, // exactly: the shadows move with the sun the frame shows, never a step behind it
        s.sunBearing,
        Math.round(s.wind * 50),
        Math.round(eye[0] / 4),
        Math.round(eye[2] / 4),
        out[0],
        out[1],
        out[4],
        out[5],
        ...[c.stratus, c.stratocumulus, c.cumulus, c.cumulonimbus, c.altostratus, c.altocumulus, c.nimbostratus].map(
          (x) => Math.round(x * 100),
        ),
      ].join(' ');
      // between makes the map slides with the clouds' drift, so a shadow moves every frame, not a step a second
      const slide = (): void => {
        const by = (windOff - madeAt) * SLIDE;
        for (const i of [0, 4]) {
          out[i] = (out[i] as number) - by;
          out[i + 1] = (out[i + 1] as number) + 0.15 * by; // (the sky's z runs the other way)
        }
      };
      if (now === key) return slide();
      key = now;
      madeAt = windOff;
      const t0 = performance.now();
      gl.useProgram(b.prog);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(false);
      gl.colorMask(true, true, true, true);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.uniform4f(u('u_frame'), 0, 0, SIZE, SIZE);
      gl.uniform2f(u('u_sun'), s.sunElevation, (s.sunBearing * Math.PI) / 180);
      gl.uniform3f(u('u_mid'), c.altostratus, c.altocumulus, c.nimbostratus);
      gl.uniform4f(u('u_low'), c.stratus, c.stratocumulus, c.cumulus, c.cumulonimbus);
      gl.uniform1f(u('u_wind'), s.wind);
      gl.uniform1f(u('u_windOff'), windOff);
      gl.uniform1f(u('u_evo'), evo);
      for (let i = 0; i < 2; i++) {
        const side = SHADOW_EXTENT[i] as number;
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i);
        gl.uniform4f(
          u('u_map'),
          (out[i * 4] as number) - eye[0],
          (out[i * 4 + 1] as number) - eye[2],
          side,
          side / SIZE,
        );
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.depthMask(true);
      made_++;
      ms = performance.now() - t0;
    },
  };
}
