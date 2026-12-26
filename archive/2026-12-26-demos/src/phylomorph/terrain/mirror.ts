// The water's mirror: a planar reflection. The sea is flat at its level, so the land as the water shows it is the land seen from the eye's image below the sea (the camera mirrored about the sea's plane),
// drawn once a frame into a target a fraction of the screen's size, wider than the screen by MIRROR_MARGIN so a ripple's bend can look past its edge. The land draws as it always does (the water covers what is under
// the sea, the sky is not drawn: the target's alpha says where there is land, and the water reads the sky's cube where there is none). Only the rows below the sea's horizon can be water: the rest is clipped.
import type { Frame } from './frame.ts';
import { note, problem } from './problems.ts';

/** the texture unit the water reads the mirror by (past the simulation's two) */
export const MIRROR_UNIT = 20;
/** the mirror view's projection is the screen's scaled by this (a wider view): the share of the picture's half-extent the screen covers in it */
export const MIRROR_MARGIN = 0.9;
/** the mirror lies a little above the horizon line too: the water's waves and the curve lift the far water a hair past it (share of the half height) */
const HORIZON_SLACK = 0.04;

type V3 = [number, number, number];

/** the camera's image below the sea: the eye and the view's up and forward turned over (the right is level, so it stays), the projection wider; written into `out`, which keeps its own vectors */
export function mirrored(f: Frame, out: Frame): Frame {
  Object.assign(out, f, { eye: out.eye, right: out.right, up: out.up, fwd: out.fwd, scale: out.scale });
  out.eye[0] = f.eye[0];
  out.eye[1] = 2 * f.sea - f.eye[1];
  out.eye[2] = f.eye[2];
  for (const [to, from, flip] of [
    [out.right, f.right, 1],
    [out.up, f.up, -1],
    [out.fwd, f.fwd, -1],
  ] as [V3, V3, number][]) {
    to[0] = from[0];
    to[1] = from[1] * flip;
    to[2] = from[2];
  }
  out.scale[0] = f.scale[0] * MIRROR_MARGIN;
  out.scale[1] = f.scale[1] * MIRROR_MARGIN;
  out.px = f.px / MIRROR_MARGIN;
  return out;
}

/** the screen rows (0 bottom .. 1 top, in the mirror's own picture) where the sea can show: from the bottom up to the sea's horizon (which is level: its height in the picture is the same across it) */
export function waterRows(f: Frame): number {
  // a level ray's picture height is -tan(pitch) times the scale (pitch from the forward's slope)
  const flat = Math.hypot(f.fwd[0], f.fwd[2]);
  if (flat < 1e-6) return 1; // looking straight down or up: down, all water; up, none (the caller sees the eye above the sea)
  const y = (-f.fwd[1] / flat) * f.scale[1] * MIRROR_MARGIN; // ndc height of the horizon in the mirror's picture
  return Math.min(1, Math.max(0, 0.5 + 0.5 * (y + HORIZON_SLACK)));
}

/** `linear`: the target holds linear colour in half floats (the water lab's: lit land can pass 1), else 8 bits (Terrain's) */
export function createMirror(gl: WebGL2RenderingContext, linear = false) {
  let tex: WebGLTexture | null = null;
  let fbo: WebGLFramebuffer | null = null;
  let depth: WebGLRenderbuffer | null = null;
  let w = 0;
  let h = 0;
  let ok = true; // false: the target cannot be made here (said once); the water reads the sky alone
  const free = () => {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    if (depth) gl.deleteRenderbuffer(depth);
    tex = fbo = depth = null;
  };
  const size = (nw: number, nh: number): boolean => {
    if (tex && nw === w && nh === h) return true;
    free();
    w = nw;
    h = nh;
    tex = gl.createTexture();
    fbo = gl.createFramebuffer();
    depth = gl.createRenderbuffer();
    if (!tex || !fbo || !depth) {
      problem('water mirror: could not make its target (the graphics context may be lost)');
      ok = false;
      free();
      return false;
    }
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, levels, linear ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) {
      problem(`water mirror: its target cannot be drawn to (framebuffer status 0x${s.toString(16)}, ${w}x${h})`);
      note('water mirror: off, the water reflects the sky alone');
      ok = false;
      free();
      return false;
    }
    return true;
  };
  return {
    /** true when the mirror can be made on this device */
    get ok() {
      return ok;
    },
    get texture(): WebGLTexture | null {
      return tex;
    },
    /** the target in bytes (colour with its mips, and depth) */
    bytes: () => (tex ? w * h * 4 * (4 / 3) + w * h * 3 : 0),
    /** binds the target for a picture `sw` by `sh` pixels at the knob's share, cleared (colour to nothing, depth) over the rows up to `rows` (0..1 of the height); false: no mirror this frame */
    begin(sw: number, sh: number, share: number, rows: number): boolean {
      if (!ok || share <= 0) return false;
      if (!size(Math.max(1, Math.round(sw * share)), Math.max(1, Math.round(sh * share)))) return false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, w, Math.min(h, Math.ceil(rows * h)));
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      return true;
    },
    /** the picture is drawn: its mips (the water reads a rough surface's reflection from them) */
    end() {
      gl.disable(gl.SCISSOR_TEST);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
}
