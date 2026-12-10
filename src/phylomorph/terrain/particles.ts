// Rain and snow: the first terrain page's instanced particles (near, middle and far shells; ring splashes on water), drawn over the land with its depth.
// The amounts are the first terrain page's (0..1 from mm/h; counts as q^1.3 of the tier's maximum); the tones are the first terrain page's, by day.
import { locations, program } from './gl.ts';
import landVert from './land.vert.glsl';
import { TOUCH } from './math.ts';
import frag from './particles.frag.glsl';
import vert from './particles.vert.glsl';

type V3 = [number, number, number];
export type Fall = {
  org: [number, number];
  eyeY: number;
  right: V3;
  up: V3;
  fwd: V3;
  scale: [number, number];
  fc: number;
  px: number; // radians per pixel
  sea: number;
  wind: number;
  day: number;
  rain: number;
  snow: number;
  fogK: number;
  t: number; // the frame's clock, seconds
  density: number; // the governor share of the maxima, 0..1
};

/** the tier's maxima as the first terrain page's top tier (10000 and 1200); a touch device its middle (5000 and 600) */
const PART_MAX = TOUCH ? 5000 : 10000;
const SPLASH_MAX = TOUCH ? 600 : 1200;

export function createParticles(gl: WebGL2RenderingContext, textures: WebGLTexture[], bakeHeader: string) {
  const UNITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const build = (splash: boolean, name: string) => {
    const defs = `#define NOMAIN\n${splash ? '#define SPLASH\n' : ''}`;
    const p = program(
      gl,
      bakeHeader + defs + landVert + vert,
      `#version 300 es\nprecision highp float;\n${splash ? '#define SPLASH\n' : ''}${frag}`,
      name,
    );
    const u = locations(gl, p); // each location is asked of the driver once, and the level units are set once: they never change
    gl.useProgram(p);
    gl.uniform1iv(u('uL[0]'), UNITS);
    return { p, u };
  };
  const part = build(false, 'particles');
  const spl = build(true, 'splashes');
  const mix = (a: number[], b: number[], k: number) => a.map((x, i) => x + ((b[i] as number) - x) * k);
  const run = ({ p, u }: typeof part, f: Fall, n: number, tone: number[], rainMode: number, far: number) => {
    gl.useProgram(p);
    gl.uniform2f(u('uOrg'), f.org[0], f.org[1]);
    gl.uniform1f(u('uEyeY'), f.eyeY);
    gl.uniform3fv(u('uRight'), f.right);
    gl.uniform3fv(u('uUp'), f.up);
    gl.uniform3fv(u('uFwd'), f.fwd);
    gl.uniform2f(u('uScale'), f.scale[0], f.scale[1]);
    gl.uniform1f(u('uFc'), f.fc);
    gl.uniform1f(u('uTm'), f.t % 4096);
    gl.uniform1f(u('uWater'), f.sea);
    gl.uniform1f(u('uWind'), f.wind);
    gl.uniform1f(u('uPx'), f.px);
    gl.uniform1f(u('uRainMode'), rainMode);
    gl.uniform1f(u('uFar'), far);
    gl.uniform1f(u('uFogK'), f.fogK);
    gl.uniform3fv(u('uTone'), tone);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  };
  return {
    /** rain, snow and splashes into the frame that is bound, over its depth */
    draw(f: Fall) {
      if (f.rain <= 0.001 && f.snow <= 0.001) return;
      const snowTone = mix([0.52, 0.55, 0.62], [0.97, 0.98, 1.0], f.day);
      const rainTone = mix([0.26, 0.29, 0.36], [0.8, 0.84, 0.9], f.day);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.bindVertexArray(null);
      if (f.snow > 0.001) {
        const q = Math.min(1, f.snow) ** 1.3;
        run(part, f, Math.round(f.density * PART_MAX * q), snowTone, 0, 0);
        run(part, f, Math.round(f.density * PART_MAX * 0.4 * q), snowTone, 0, 1);
      }
      if (f.rain > 0.001) {
        const q = Math.min(1, f.rain) ** 1.3;
        run(part, f, Math.round(f.density * PART_MAX * q), rainTone, 1, 0);
        run(part, f, Math.round(f.density * PART_MAX * 0.4 * q), rainTone, 1, 1);
        run(spl, f, Math.round(f.density * SPLASH_MAX * q), rainTone, 1, 0);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
