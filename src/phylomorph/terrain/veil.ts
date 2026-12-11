// The veil: the first terrain page's full-screen precipitation layer (far streaks and flakes across the sky and in front of distant land), one pass after the land.
// With rain or snow the land is drawn into a target (colour, copied from the sky already in the canvas, and a depth texture), and this pass reads both
// and writes the finished picture to the canvas. Without precipitation nothing here runs.
import { type Frame, frameBlock, withFrame } from './frame.ts';
import { FULLSCREEN, locations, program } from './gl.ts';
import frag from './veil.frag.glsl';

export function createVeil(gl: WebGL2RenderingContext) {
  const prog = program(gl, FULLSCREEN, withFrame(frag, 'veil'), 'veil');
  frameBlock(gl).attach(prog, 'veil');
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
    /** sizes the target and gives its framebuffer (colour and depth textures), for a multisample resolve to fill (msaa.ts) */
    target(w: number, h: number): WebGLFramebuffer {
      size(w, h);
      return fb as WebGLFramebuffer;
    },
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
    end(v: Frame) {
      run += Math.hypot(3.4 * Math.min(Math.max(v.wind, 0), 1) ** 1.3, 1) * Math.min(0.2, Math.max(0, v.t - before));
      before = v.t; // the frame's clock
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
      gl.uniform3f(u('uK'), v.tn * v.aspect, v.tn, 0);
      gl.uniform1f(u('uPxAng'), v.px / 0.55); // a pixel of the sky the library draws, in radians
      gl.uniform1f(u('uSnowRun'), run);
      gl.uniform3f(u('uSnowVel'), -3.4 * Math.min(Math.max(v.wind, 0), 1) ** 1.3, -1, 0);
      const m = Math.max(...v.light.sun, 1e-4);
      gl.uniform3f(u('uSunTone'), v.light.sun[0] / m, v.light.sun[1] / m, v.light.sun[2] / m);
      gl.uniform1f(u('vT'), v.t);
      gl.uniform1f(u('vRain'), v.rain);
      gl.uniform1f(u('vSnow'), v.snow);
      gl.uniform1f(u('vWind'), v.wind);
      gl.uniform1f(u('vDay'), v.day);
      gl.uniform1f(u('vSunVis'), v.sunVis);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
  };
}
