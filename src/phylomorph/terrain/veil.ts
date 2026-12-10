// The veil: the first terrain page's full-screen precipitation layer (far streaks and flakes across the sky and in front of distant land), one pass after the land.
// With rain or snow the land is drawn into a target (colour, copied from the sky already in the canvas, and a depth texture), and this pass reads both
// and writes the finished picture to the canvas. Without precipitation nothing here runs.
import { locations, program } from './gl.ts';
import frag from './veil.frag.glsl';

type V3 = [number, number, number];
export type Veil = {
  right: V3;
  up: V3;
  fwd: V3;
  tn: number; // tan(fov/2)
  aspect: number; // width / height
  fc: number; // the log depth's constant
  px: number; // radians per pixel of the picture; the library's sky is drawn at 0.55 of it
  t: number; // the weather's clock, seconds
  wind: number;
  day: number;
  sunVis: number;
  rain: number;
  snow: number;
  sunDir: V3;
  sunCol: V3;
};

const VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export function createVeil(gl: WebGL2RenderingContext) {
  const prog = program(gl, VS, frag, 'veil');
  const u = locations(gl, prog);
  const vao = gl.createVertexArray();
  const col = gl.createTexture();
  const dep = gl.createTexture();
  const fb = gl.createFramebuffer();
  let sw = 0;
  let sh = 0;
  let run = 0; // how far the snow has come, along the library's snow velocity
  let before = 0;
  const size = (w: number, h: number) => {
    if (w === sw && h === sh) return;
    sw = w;
    sh = h;
    const tex = (t: WebGLTexture | null, inner: number, fmt: number, type: number) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    };
    tex(col, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    tex(dep, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, col, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dep, 0);
  };
  return {
    /** the target size in bytes (colour and depth, 4 each a pixel) */
    bytes: () => sw * sh * 8,
    /** binds the target, holding the picture so far (the sky) as its colour; the land is drawn into it next */
    begin(w: number, h: number) {
      size(w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, w, h);
    },
    /** the target laid over with the veil, to the canvas */
    end(v: Veil) {
      const now = performance.now();
      run += Math.hypot(3.4 * Math.min(Math.max(v.wind, 0), 1) ** 1.3, 1) * Math.min(0.2, (now - before) / 1000);
      before = now;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, sw, sh);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, col);
      gl.uniform1i(u('uCol'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, dep);
      gl.uniform1i(u('uDep'), 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u('uRes'), sw, sh);
      gl.uniform3fv(u('uS'), v.right);
      gl.uniform3fv(u('uU'), v.up);
      gl.uniform3fv(u('uF'), v.fwd);
      gl.uniform3f(u('uK'), v.tn * v.aspect, v.tn, 0);
      gl.uniform1f(u('uFc'), v.fc);
      gl.uniform1f(u('uPxAng'), v.px / 0.55); // a pixel of the sky the library draws, in radians
      gl.uniform1f(u('uT'), v.t);
      gl.uniform1f(u('uRain'), v.rain);
      gl.uniform1f(u('uSnow'), v.snow);
      gl.uniform1f(u('uWind'), v.wind);
      gl.uniform1f(u('uSnowRun'), run);
      gl.uniform3f(u('uSnowVel'), -3.4 * Math.min(Math.max(v.wind, 0), 1) ** 1.3, -1, 0);
      gl.uniform1f(u('uDay'), v.day);
      gl.uniform1f(u('uSunVis'), v.sunVis);
      gl.uniform3fv(u('uSunDir'), v.sunDir);
      const m = Math.max(...v.sunCol, 1e-4);
      gl.uniform3f(u('uSunCol'), v.sunCol[0] / m, v.sunCol[1] / m, v.sunCol[2] / m);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
  };
}
