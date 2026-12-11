// Rain and snow: the first terrain page's instanced particles (near, middle and far shells; ring splashes on water), drawn over the land with its depth.
// The amounts are the first terrain page's (0..1 from mm/h; counts as q^1.3 of the tier's maximum); the tones are the first terrain page's, by day.
import { type Frame, frameBlock } from './frame.ts';
import { locations, program } from './gl.ts';
import hat from './hat.glsl';
import landVert from './land.vert.glsl';
import { TOUCH } from './math.ts';
import frag from './particles.frag.glsl';
import vert from './particles.vert.glsl';
import wind from './wind.glsl';

/** the tier's maxima as the first terrain page's top tier (10000 and 1200); a touch device its middle (5000 and 600) */
const PART_MAX = TOUCH ? 5000 : 10000;
const SPLASH_MAX = TOUCH ? 600 : 1200;

export function createParticles(gl: WebGL2RenderingContext, textures: WebGLTexture[], bakeHeader: string) {
  const UNITS = textures.map((_, k) => k);
  const build = (splash: boolean, name: string) => {
    const defs = `#define NOMAIN\n${splash ? '#define SPLASH\n' : ''}`;
    const p = program(
      gl,
      bakeHeader + defs + hat + landVert + wind + vert,
      `#version 300 es\nprecision highp float;\n${splash ? '#define SPLASH\n' : ''}${frag}`,
      name,
    );
    const u = locations(gl, p); // each location is asked of the driver once, and the level units are set once: they never change
    frameBlock(gl).attach(p, name);
    gl.useProgram(p);
    gl.uniform1iv(u('uL[0]'), UNITS);
    return { p, u };
  };
  const part = build(false, 'particles');
  const spl = build(true, 'splashes');
  /** `into` = a mixed with b by k, in place: a frame allocates nothing */
  const mix = (into: Float32Array, a: number[], b: number[], k: number) => {
    for (let i = 0; i < 3; i++) into[i] = (a[i] as number) + ((b[i] as number) - (a[i] as number)) * k;
    return into;
  };
  const SNOW_NIGHT = [0.52, 0.55, 0.62];
  const SNOW_DAY = [0.97, 0.98, 1.0];
  const RAIN_NIGHT = [0.26, 0.29, 0.36];
  const RAIN_DAY = [0.8, 0.84, 0.9];
  const snowTone = new Float32Array(3);
  const rainTone = new Float32Array(3);
  /** a run of `n` drops of one kind: `rain` streaks (else flakes), `far` the distant shells (else the near field), in `tone` */
  const run = ({ p, u }: typeof part, f: Frame, tone: Float32Array, rain: boolean, far: boolean, n: number) => {
    gl.useProgram(p);
    gl.uniform2f(u('uOrg'), f.eye[0], f.eye[2]);
    gl.uniform1f(u('uRainMode'), rain ? 1 : 0);
    gl.uniform1f(u('uFar'), far ? 1 : 0);
    gl.uniform3fv(u('uTone'), tone);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  };
  return {
    /** rain, snow and splashes into the frame that is bound, over its depth */
    draw(f: Frame) {
      if (f.rain <= 0.001 && f.snow <= 0.001) return;
      mix(snowTone, SNOW_NIGHT, SNOW_DAY, f.day);
      mix(rainTone, RAIN_NIGHT, RAIN_DAY, f.day);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (let k = 0; k < textures.length; k++) {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, textures[k] as WebGLTexture);
      }
      gl.bindVertexArray(null);
      if (f.snow > 0.001) {
        const q = Math.min(1, f.snow) ** 1.3;
        run(part, f, snowTone, false, false, Math.round(f.density * PART_MAX * q));
        run(part, f, snowTone, false, true, Math.round(f.density * PART_MAX * 0.4 * q));
      }
      if (f.rain > 0.001) {
        const q = Math.min(1, f.rain) ** 1.3;
        run(part, f, rainTone, true, false, Math.round(f.density * PART_MAX * q));
        run(part, f, rainTone, true, true, Math.round(f.density * PART_MAX * 0.4 * q));
        run(spl, f, rainTone, true, false, Math.round(f.density * SPLASH_MAX * q));
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
