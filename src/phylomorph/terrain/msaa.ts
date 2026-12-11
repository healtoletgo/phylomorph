// 4x multisampling for the scene (land, grass, sea, fall): the canvas is made without it (renderer.ts: `antialias: false`), so the frame is drawn into a multisample
// renderbuffer pair (colour and depth) and resolved by blit. The sky is already in the canvas when this begins: it is copied to a texture and laid down as the first thing in the multisample target.
// The depth: the veil reads a depth texture (veil.ts), so a resolve to the veil's target takes the depth too (blit of the depth buffer: sample 0 of each pixel, which is what a texture read of it should see).
// A device or size that cannot make the target says so (a problem, and a note that the frame is drawn without) and the scene is drawn straight into its target as before.
import { FULLSCREEN, locations, program } from './gl.ts';
import { note, problem } from './problems.ts';

const WANT = 4;
const COPY = `#version 300 es
precision highp float; uniform sampler2D uT; out vec4 o;
void main() { o = texelFetch(uT, ivec2(gl_FragCoord.xy), 0); }`;

export function createMsaa(gl: WebGL2RenderingContext) {
  const samples = Math.min(WANT, gl.getParameter(gl.MAX_SAMPLES) as number);
  const prog = program(gl, FULLSCREEN, COPY, 'msaa copy');
  const u = locations(gl, prog);
  const vao = gl.createVertexArray();
  const fb = gl.createFramebuffer();
  const rbColour = gl.createRenderbuffer();
  const rbDepth = gl.createRenderbuffer();
  const copyFb = gl.createFramebuffer();
  const copyTex = gl.createTexture();
  let sw = 0;
  let sh = 0;
  let ok = samples >= 2;
  if (!ok) note(`multisampling is off: this device offers ${samples} samples (MAX_SAMPLES)`);
  const size = (w: number, h: number) => {
    if (w === sw && h === sh) return;
    sw = w;
    sh = h;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbColour);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rbColour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbDepth);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) {
      problem(`multisample framebuffer incomplete (0x${s.toString(16)}, ${samples} samples, ${w}x${h})`);
      note('multisampling is off: the scene is drawn without it');
      ok = false;
    }
    gl.bindTexture(gl.TEXTURE_2D, copyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, copyFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, copyTex, 0);
    const c = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (c !== gl.FRAMEBUFFER_COMPLETE) {
      problem(`multisample copy framebuffer incomplete (0x${c.toString(16)}, ${w}x${h})`);
      note('multisampling is off: the scene is drawn without it');
      ok = false;
    }
  };
  return {
    /** the samples a pixel */
    samples: () => (ok ? samples : 1),
    /** the target size in bytes (colour and depth multisampled, and the copy of the sky) */
    bytes: () => (ok ? sw * sh * (8 * samples + 4) : 0),
    /** true when the scene is drawn through the multisample target this frame (begin sized it, and it is complete) */
    get on(): boolean {
      return ok;
    },
    /** binds the multisample target holding the picture so far (the sky in the canvas) as its colour, depth to be cleared by the land; false when multisampling is off (nothing is bound) */
    begin(w: number, h: number): boolean {
      if (samples < 2) return false;
      size(w, h);
      if (!ok) return false;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyFb);
      gl.disable(gl.SCISSOR_TEST);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.colorMask(true, true, true, true);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, copyTex);
      gl.uniform1i(u('uT'), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      return true;
    },
    /** resolves the multisample target into `into` (null: the canvas; else a single-sample framebuffer, taking its depth too when `depth`) and leaves the canvas bound */
    end(w: number, h: number, into: WebGLFramebuffer | null, depth: boolean) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
      gl.disable(gl.SCISSOR_TEST);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | (depth ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    },
  };
}
