// Vendored from Terrain's sky/shadow.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// The clouds' shadows: a world-aligned map of the sunlight the sky's own clouds let through (shadow.glsl reads the same cloud functions
// and the same drift the sky draws with), round the eye. A second layer is the first as the whole disc of the drawn sun sees it, and is
// what everything reads: the disc is drawn some six degrees wide, so a small cloud covers a part of it and dims the land a little, where
// a point of a sun would go out and come back.
// The land, the water and the blades read it (haze.glsl, cloudSun) and dim only their direct sunlight. Made when the sun has
// moved at all, or the clouds or the eye enough. A failure is a problem() and the scene draws without shadows.
import { build, linked, locations, made } from '../gl.ts';
import { CLOUDS_SIDE } from '../math.ts';
import { note, problem } from '../problems.ts';
import type { SkyState } from '../skystate.ts';
import { sunShape } from './celestial.ts';
import { DISC_FRAGMENT, SHADOW_FRAGMENT, VERT } from './shader.ts';

/** the texture unit the land, the water and the blades read the map on */
export const SHADOW_UNIT = 17; // past the land's sixteen and the blades' seventeenth (levels, sky light, cube, material): the device combines 32
/** the layers' size in texels, over CLOUDS_SIDE metres */
const SIZE = 256;
/** the side, in texels, of the light over the drawn sun's disc, before it is spread over its layer */
const DISC_SIZE = 128;
/** the clouds' height that the disc is seen through (shadow.glsl: H_CU) */
const CLOUD_HEIGHT = 1500;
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

/** the map's second layer: the first over the whole disc of the drawn sun */
function overDisc(gl: WebGL2RenderingContext) {
  const b = build(gl, VERT, DISC_FRAGMENT, "the clouds over the sun's disc");
  let u: ReturnType<typeof locations> | null = null;
  let failed = false;
  // (a texture cannot be read and drawn into at once, so the light is drawn here and copied into its layer)
  const tex = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, DISC_SIZE, DISC_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const fbo = made(gl.createFramebuffer(), 'framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) {
    failed = true;
    problem(`the clouds over the sun's disc: framebuffer incomplete (0x${s.toString(16)}): no cloud shadows`);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    ready(): boolean {
      if (failed || b.state === 'failed') return false;
      if (u) return true;
      const ok = linked(gl, b);
      if (ok === null) return false;
      if (!ok) {
        failed = true; // (the problem is recorded by the build)
        note("the clouds over the sun's disc: the shader did not link: the land draws without cloud shadows");
        return false;
      }
      u = locations(gl, b.prog);
      return true;
    },
    /** `map`: the shadow map, its first layer made; `into`: its framebuffer */
    draw(sky: SkyState, map: WebGLTexture, into: WebGLFramebuffer): void {
      if (!u) return;
      // an ellipse of the cloud layer, the longer the lower the sun; the disc as wide as the water's own image of it
      const sin = Math.max(Math.sin(sky.sunElevation), 0.05);
      const [falloff] = sunShape(sky.sunMagnification) as [number];
      const wide = (1.5 * Math.sqrt(Math.log(2.2) / falloff) * CLOUD_HEIGHT) / sin / CLOUDS_SIDE;
      const bearing = (sky.sunBearing * Math.PI) / 180;
      const [east, south] = [Math.sin(bearing) * wide, -Math.cos(bearing) * wide];
      gl.useProgram(b.prog);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, DISC_SIZE, DISC_SIZE);
      gl.uniform1i(u('u_light'), 0);
      gl.uniform1f(u('u_side'), DISC_SIZE);
      gl.uniform4f(u('u_disc'), east / sin, south / sin, -south, east);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
      gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, map, 0, 1);
      gl.blitFramebuffer(0, 0, DISC_SIZE, DISC_SIZE, 0, 0, SIZE, SIZE, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    },
  };
}

export function createCloudShadow(gl: WebGL2RenderingContext, noise: WebGLTexture) {
  const b = build(gl, VERT, SHADOW_FRAGMENT, 'cloud shadow');
  const disc = overDisc(gl);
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
      const out = [0, 0, 0];
      const px = new Uint8Array(4);
      const t: number[] = [];
      for (let i = 0; i < n; i++) {
        key = '';
        const a = performance.now();
        this.update(s, windOff, evo, eye, above, out);
        if (out[2] === 0) return 0;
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
     * Fills `out` (the frame's 3 numbers: the map's centre x, z, and its strength) and, if the clouds, the sun or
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
      if (!disc.ready()) return; // (its program is still compiling, or failed and said so)
      u ??= locations(gl, b.prog);
      // the centre: snapped to the map's own texels, so a moving eye does not make the shadows swim
      const texel = CLOUDS_SIDE / SIZE;
      const cx = Math.round(eye[0] / texel) * texel;
      const cz = Math.round(eye[2] / texel) * texel;
      out[0] = cx;
      out[1] = cz;
      out[2] = k;
      const c = s.clouds;
      const now = [
        Math.round(windOff / 0.01),
        Math.round(evo / 0.03),
        s.sunElevation, // exactly: the shadows move with the sun the frame shows, never a step behind it
        s.sunBearing,
        Math.round(s.wind * 50),
        Math.round(eye[0] / 4),
        Math.round(eye[2] / 4),
        cx,
        cz,
        ...[c.stratus, c.stratocumulus, c.cumulus, c.cumulonimbus, c.altostratus, c.altocumulus, c.nimbostratus].map(
          (x) => Math.round(x * 100),
        ),
      ].join(' ');
      // between makes the map slides with the clouds' drift, so a shadow moves every frame, not a step a second
      const slide = (): void => {
        const by = (windOff - madeAt) * SLIDE;
        out[0] = cx - by;
        out[1] = cz + 0.15 * by; // (the sky's z runs the other way)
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
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, 0);
      gl.uniform4f(u('u_map'), cx - eye[0], cz - eye[2], CLOUDS_SIDE, texel);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      disc.draw(s, tex, fbo);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.depthMask(true);
      made_++;
      ms = performance.now() - t0;
    },
  };
}
