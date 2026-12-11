// The frame: the one record a frame reads, made in place (no allocation a frame). The camera part is written once a frame (`aim`), the air part
// when the sky changes (`breathe`): the land, the water, the falling rain and snow and the veil all read this and nothing else.
import { made } from './gl.ts';
import { problem } from './problems.ts';
import type { Light } from './sun.ts';
import type { Air } from './weather.ts';

type V3 = [number, number, number];

export const R_MAX = 300000; // the visible radius, metres: fixed
/** the farthest a depth reaches: the disc's edge seen from Above (some 900 km up on a tall narrow screen) */
export const FAR = R_MAX * 4;
/** the log depth's constant */
export const FC = 2 / Math.log2(FAR + 1);
/** the library's clock wraps here, so a flash on the land is the sky's */
const CLOCK_WRAP = 4096;

export type Frame = Air & {
  t: number; // the one clock, seconds, wrapped
  eye: V3; // x, height above the datum, z
  sea: number; // the sea's level, metres
  w: number; // the picture's size, pixels
  h: number;
  fov: number; // the view's height, degrees
  right: V3;
  up: V3;
  fwd: V3;
  tn: number; // tan(fov / 2)
  aspect: number; // width over height
  scale: [number, number]; // the projection's x and y scale
  px: number; // radians per pixel
  density: number; // the governor's share of the rain and snow maxima, 0..1
  light: Light;
  shadow: number[]; // the clouds' shadow map's near and far layers (centre x, z, side, strength; centre x, z, side, 0), set a frame by sky.shadow
};

export const createFrame = (light: Light, air: Air): Frame => ({
  ...air,
  t: 0,
  eye: [0, 0, 0],
  sea: 0,
  w: 1,
  h: 1,
  fov: 60,
  right: [1, 0, 0],
  up: [0, 1, 0],
  fwd: [0, 0, -1],
  tn: 1,
  aspect: 1,
  scale: [1, 1],
  px: 0,
  density: 1,
  light,
  shadow: [0, 0, 1, 0, 0, 0, 1, 0],
});

/** the camera and clock of this frame: the view (degrees) from the eye, at `t` seconds, on a picture `w` by `h` pixels */
export function aim(
  f: Frame,
  view: { yaw: number; pitch: number; fov: number },
  eye: V3,
  w: number,
  h: number,
  t: number,
  sea: number,
  density: number,
) {
  const yaw = (view.yaw * Math.PI) / 180;
  const pit = (view.pitch * Math.PI) / 180;
  const cp = Math.cos(pit);
  f.fwd[0] = Math.sin(yaw) * cp;
  f.fwd[1] = Math.sin(pit);
  f.fwd[2] = -Math.cos(yaw) * cp;
  f.right[0] = Math.cos(yaw);
  f.right[1] = 0;
  f.right[2] = Math.sin(yaw);
  f.up[0] = f.right[1] * f.fwd[2] - f.right[2] * f.fwd[1];
  f.up[1] = f.right[2] * f.fwd[0] - f.right[0] * f.fwd[2];
  f.up[2] = f.right[0] * f.fwd[1] - f.right[1] * f.fwd[0];
  f.tn = Math.tan((view.fov * Math.PI) / 360);
  f.fov = view.fov;
  f.aspect = w / h;
  f.scale[0] = h / w / f.tn;
  f.scale[1] = 1 / f.tn;
  f.px = (view.fov * Math.PI) / 180 / h;
  f.eye[0] = eye[0];
  f.eye[1] = eye[1];
  f.eye[2] = eye[2];
  f.w = w;
  f.h = h;
  f.t = t % CLOCK_WRAP;
  f.sea = sea;
  f.density = density;
}

/** the sky's air and light for this frame (call when the sky changed) */
export const breathe = (f: Frame, light: Light, air: Air) => {
  Object.assign(f, air);
  f.light = light;
};

/** the frame as the shaders read it: one std140 block, the same text in every program that reads it (land, water, falling rain and snow, veil), so each member is declared once */
export const FRAME_GLSL = `layout(std140) uniform Frame {
  vec3 uRight; float uEyeY; // the camera's axes; the eye's height
  vec3 uUp; float uSea; // the sea's level
  vec3 uFwd; float uT; // the one clock
  vec3 uSun; float uBeta; // the key light's direction; the air's extinction a metre (3.912 over the visibility; 0 for infinity)
  vec3 uSunCol; float uFc; // its colour; the log depth's constant
  vec2 uScale; float uPx; float uThunder; // the projection's scale; radians a pixel
  vec2 uEyeXZ; float uSeedL; float uWind; // where the eye is over the land
  float uCover, uBortle, uMilkyWay, uStarF;
  float uDay, uSunVis, uRain, uSnow;
  vec4 uShadowN; // the clouds' shadow map (sky/shadow.ts), its near layer: centre x, z (world), side, and the strength 0..1 (0: none)
  vec4 uShadowF; // and its far layer: centre x, z, side
};
`;

/** a shader's source with the block put where its `//#frame` line is */
export function withFrame(src: string, name: string): string {
  if (!src.includes('//#frame')) throw new Error(`${name}: no //#frame line for the frame block`);
  return src.replace('//#frame', FRAME_GLSL);
}

const FLOATS = 44; // 11 vec4s, std140
const BINDING = 0;

type FrameBlock = { upload: (f: Frame) => void; attach: (p: WebGLProgram, name: string) => void };
const blocks = new WeakMap<WebGL2RenderingContext, FrameBlock>();

/** the buffer behind the block: one a context, written once a frame, bound for every program that names the block */
export function frameBlock(gl: WebGL2RenderingContext): FrameBlock {
  const b = blocks.get(gl);
  if (b) return b;
  const buf = made(gl.createBuffer(), 'buffer');
  const data = new Float32Array(FLOATS);
  gl.bindBuffer(gl.UNIFORM_BUFFER, buf);
  gl.bufferData(gl.UNIFORM_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, BINDING, buf);
  const made1: FrameBlock = {
    /** the frame into the buffer (once a frame, after `aim` and `breathe`) */
    upload(f: Frame) {
      const d = data;
      d.set(f.right, 0);
      d[3] = f.eye[1];
      d.set(f.up, 4);
      d[7] = f.sea;
      d.set(f.fwd, 8);
      d[11] = f.t;
      d.set(f.light.dir, 12);
      d[15] = f.beta;
      d.set(f.light.sun, 16);
      d[19] = FC;
      d[20] = f.scale[0];
      d[21] = f.scale[1];
      d[22] = f.px;
      d[23] = f.thunder;
      d[24] = f.eye[0];
      d[25] = f.eye[2];
      d[26] = f.seedLight;
      d[27] = f.wind;
      d[28] = f.cover;
      d[29] = f.bortle;
      d[30] = f.milkyWay;
      d[31] = f.starF;
      d[32] = f.day;
      d[33] = f.sunVis;
      d[34] = f.rain;
      d[35] = f.snow;
      d.set(f.shadow, 36);
      gl.bindBuffer(gl.UNIFORM_BUFFER, buf);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    },
    /** a program that declares the block reads this buffer; one that does not is a fault, said */
    attach(p: WebGLProgram, name: string) {
      const i = gl.getUniformBlockIndex(p, 'Frame');
      if (i === gl.INVALID_INDEX) {
        problem(
          `program ${name}: no uniform block Frame (it reads none of the frame: nothing of the camera, clock or weather reaches it)`,
        );
        return;
      }
      const need = gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_DATA_SIZE) as number;
      if (need > data.byteLength)
        problem(`program ${name}: its Frame block is ${need} bytes, the buffer holds ${data.byteLength}`);
      gl.uniformBlockBinding(p, i, BINDING);
    },
  };
  blocks.set(gl, made1);
  return made1;
}
