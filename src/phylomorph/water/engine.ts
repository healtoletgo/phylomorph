// The water lab's engine: the wave field (iWave, glsl.ts) over a bed compiled from Terrain's land language (land.ts), with the materials' reflection and
// friction, the depth's slowing of the waves, and a current (the potential flow of an inflow plus the whirlpools' and boils' stream function, current.ts)
// that carries the waves. One WebGL2 canvas, an orbit camera, and the picture: the painted sky, the banks raymarched, the water with Fresnel and reflections.

import { RIM_SAMPLES, tideAt } from '../terrain/coast.ts';
import type { Land } from '../terrain/language.ts';
import { materialColours, materialWater } from '../terrain/materials.ts';
import { createMirror } from '../terrain/mirror.ts';
import { complete, note, problem } from '../terrain/problems.ts';
import { type Current, currentOf, type FlowEnd, type Vortex } from './current.ts';
import type { CurrentJob, CurrentReply } from './currentWorker.ts';
import { VORTEX_DISC } from './features.ts';
import {
  COARSE,
  DOMAIN,
  FS_ADV,
  FS_BACK,
  FS_BLUR,
  FS_LAND,
  FS_PERSON,
  FS_PERSON_MESH,
  FS_SHADOW,
  FS_SKY,
  FS_STAMP,
  FS_STEP,
  FS_STEP_FAST,
  FS_WALL,
  FS_WATER,
  FS_WATER_MESH,
  GEN_COMP,
  GEN_MAX,
  GRID,
  SWELL_COMP,
  VS_BACK,
  VS_FULL,
  VS_LAND,
  VS_PERSON,
  VS_SHADOW,
  VS_STAMP,
  VS_WALL,
  VS_WATER,
  VS_WATER_TILES,
  WALL_SEGS,
} from './glsl.ts';
import { GAUSSIANS, iwaveKernel, taps } from './kernel.ts';
import { bedBaker, makeProgram } from './land.ts';
import personBin from './person.bin';
import { type Signal, signalAt, type TideParts, tideLevel } from './ranges.ts';
import { createTiles } from './tiles.ts';

/** a source of waves: a point (no `length`) or a line (`length` m along `along` degrees), by Terrain's place (distance, angle from the middle) */
export type Wave = {
  label?: string;
  distance: number;
  angle: number;
  period: number;
  height: number;
  length?: number;
  along?: number;
  pulse?: boolean;
  /** a range of periods drawn into components (ranges.ts): the wave is their sum; absent, the one `period`, phase 0 */
  parts?: { period: number[]; phase: number[]; weight: number };
  /** a range of heights: the height wanders between its thumbs; absent, `height` */
  heightSignal?: Signal;
};
/** an item of the river layer, in the order of the Water rows: how it folds in (`mean`: added to what is above it; `over`: set over it), its disc (place and `radius`) and its own numbers */
type RiverBase = {
  label: string;
  distance: number;
  angle: number;
  radius: number;
  how: 'mean' | 'over';
  /** the numbers that are ranges wander between their thumbs over time (/water2/): by the number's name (amplitude, frequency, height) */
  signals?: Partial<Record<'amplitude' | 'frequency' | 'height', Signal>>;
};
export type River =
  | (RiverBase & {
      kind: 'surface';
      amplitude: number;
      frequency: number;
      turbulence: number;
      stretch: number;
      churn: number;
    })
  | (RiverBase & { kind: 'drop'; height: number; shape: 'wave' | 'cascade'; direction: number })
  | (RiverBase & { kind: 'vortex'; circulation: number })
  /** Calm: no shape; it damps the water toward still and flat, `damping` 0 to 1 */
  | (RiverBase & { kind: 'calm'; damping: number });
const RIVER_MAX = 32;

/** a vortex's numbers, all from it: its disc is this many radii, and its twist (about its centre, in space and in time) grows with the size of its circulation */
export { VORTEX_DISC };

const VORTEX_TWIST = [0.08, 0.03] as const;
export type World = {
  land: Land;
  sea: number;
  waves: Wave[];
  vortices: Vortex[];
  river: River[];
  /** m3/s along a course (metres from the middle), 0 for none */
  flow: number;
  courses: [number, number][][];
  /** the flow's ends when the page states them (see current.ts) */
  ends?: FlowEnd[];
  /** the sea's tide: its level rises and falls by `range` (m) in `period` (s) about `sea`, so beaches wet and dry */
  tide?: { range: number; period: number; parts?: TideParts };
  /** the current's gain over time (1 is the solved current): a course's flow that is a range surges between its thumbs; the vortices keep their strength */
  surge?: (t: number) => number;
  /** where the swell may enter: 1 on the stretch of the world's edge in the sea, 0 elsewhere (coast.ts, rimMask); absent: it enters wherever the edge faces it */
  rim?: Float32Array;
};
/** the swell: its height (m), period (s) and direction (degrees), each the middle of its range, and the range drawn (ranges.ts): `parts` the components of period and direction, `heightSignal` the height wandering */
export type SwellLook = {
  height: number;
  period: number;
  direction: number;
  parts?: { period: number[]; direction: number[]; phase: number[]; weight: number };
  heightSignal?: Signal;
};
/** what the picture reads of the sky, the light and the water's own look */
export type Look = {
  gain: number;
  wind: number;
  windDir: number; // degrees
  mirror: number;
  swell: SwellLook; // a plane wave entering at the world's edge that faces it; direction in degrees, the way it travels
  visibility: number;
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  clouds: number;
  lightDir: [number, number, number];
  lightCol: [number, number, number];
};
export type Cam = { yaw: number; pitch: number; dist: number; target: [number, number, number] };
export const HOME: Cam = { yaw: 0, pitch: 20, dist: 24, target: [DOMAIN / 2, DOMAIN / 2 - 0.5, 0.3] };

const norm = (v: number[]) => {
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  return v.map((x) => x / l);
};
const cross = (a: number[], b: number[]) => [
  (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
  (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
  (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
];
const dot = (a: number[], b: number[]) =>
  (a[0] as number) * (b[0] as number) + (a[1] as number) * (b[1] as number) + (a[2] as number) * (b[2] as number);

const SPEED = 2; // steps a frame
const DT = 0.03; // seconds of the wave field a step moves it
/** the mirror's size, as a share of the screen's (the figure's reflection was half: faint and blocky at its edge) */
const MIRROR_SHARE = 1;
const MESH = { cell: 0.125, cols: Math.round(DOMAIN / 0.125) };

/** `currentWorker`: the address of the module Worker that solves the current (/water2/); without it the solve runs on the page's thread, in the call (/water/).
 * `fast` (/water2/): the stamps are drawn as quads into a texture the step reads once (no cap on their number), the kernel is two separable Gaussians (kernel.ts), the state is RG32F;
 * `mesh` (/water2/): the land is drawn as tiles into the depth buffer (the sky pass and the water's occlusion march go), the water reflects a planar mirror pass (the land, the figure) and not a march, and the water is tiles too (tiles.ts);
 * `grid`: the wave field's texels a side (512 by default; 256 for a phone: 20 cm texels, a quarter of the work), `fast` only. Without `fast` the step is the old one, unchanged. */
export function createEngine(
  canvas: HTMLCanvasElement,
  opts: { currentWorker?: string; fast?: boolean; grid?: number; mesh?: boolean } = {},
) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: false });
  if (!gl) throw new Error('this browser has no WebGL2');
  const GL = gl;
  if (!GL.getExtension('EXT_color_buffer_float'))
    throw new Error('EXT_color_buffer_float is not available: the wave field cannot be rendered in float');
  const glCheck = (what: string) => {
    const e = GL.getError();
    if (e) problem(`WebGL error ${e} after ${what}`);
  };
  const locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  const loc = (p: WebGLProgram, n: string) => {
    let m = locs.get(p);
    if (!m) {
      m = new Map();
      locs.set(p, m);
    }
    if (!m.has(n)) m.set(n, GL.getUniformLocation(p, n));
    return m.get(n) ?? null;
  };
  const f1 = (p: WebGLProgram, n: string, v: number) => GL.uniform1f(loc(p, n), v);
  const i1 = (p: WebGLProgram, n: string, v: number) => GL.uniform1i(loc(p, n), v);
  const f4 = (p: WebGLProgram, n: string, a: number, b: number, c: number, d: number) =>
    GL.uniform4f(loc(p, n), a, b, c, d);
  const f2 = (p: WebGLProgram, n: string, a: number, b: number) => GL.uniform2f(loc(p, n), a, b);
  const f3 = (p: WebGLProgram, n: string, v: number[]) =>
    GL.uniform3f(loc(p, n), v[0] as number, v[1] as number, v[2] as number);
  const texture = (
    w: number,
    h: number,
    internal: number,
    format: number,
    type: number,
    data: ArrayBufferView | null = null,
  ) => {
    const tex = GL.createTexture() as WebGLTexture;
    GL.bindTexture(GL.TEXTURE_2D, tex);
    GL.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    for (const [k, v] of [
      [GL.TEXTURE_MIN_FILTER, GL.NEAREST],
      [GL.TEXTURE_MAG_FILTER, GL.NEAREST],
      [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
      [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE],
    ] as const)
      GL.texParameteri(GL.TEXTURE_2D, k, v);
    return tex;
  };
  const target = (tex: WebGLTexture, what: string) => {
    const fb = GL.createFramebuffer() as WebGLFramebuffer;
    GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
    complete(GL, what);
    return fb;
  };
  const build = (vs: string, fs: string, name: string) => {
    try {
      return makeProgram(GL, vs, fs, name);
    } catch (e) {
      problem(
        `shader ${name}: ${e instanceof Error ? e.message : String(e)}`,
        e instanceof Error ? e.stack : undefined,
      );
      throw e;
    }
  };
  // the fast step needs to render and blend into RGBA16F (the stamps), and says so when it cannot
  let fast = !!opts.fast;
  let stampInternal: number = GL.RGBA16F;
  const stampCheck = (): string => {
    // a 16F target needs EXT_color_buffer_float (it is required above) or EXT_color_buffer_half_float; its status is the proof
    const t = GL.createTexture() as WebGLTexture;
    GL.bindTexture(GL.TEXTURE_2D, t);
    GL.texImage2D(
      GL.TEXTURE_2D,
      0,
      stampInternal,
      4,
      4,
      0,
      GL.RGBA,
      stampInternal === GL.RGBA16F ? GL.HALF_FLOAT : GL.FLOAT,
      null,
    );
    const fb = GL.createFramebuffer() as WebGLFramebuffer;
    GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, t, 0);
    const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
    GL.bindFramebuffer(GL.FRAMEBUFFER, null);
    GL.deleteFramebuffer(fb);
    GL.deleteTexture(t);
    return st === GL.FRAMEBUFFER_COMPLETE ? '' : `framebuffer status 0x${st.toString(16)}`;
  };
  if (fast) {
    const why16 = stampCheck();
    if (why16) {
      if (GL.getExtension('EXT_float_blend')) {
        note(
          `the stamps cannot be drawn in RGBA16F here (${why16}); they are drawn in RGBA32F instead (twice the memory)`,
        );
        stampInternal = GL.RGBA32F;
      } else {
        note(
          `the fast wave step cannot run here: the stamps cannot be drawn in RGBA16F (${why16}) nor blended in RGBA32F (no EXT_float_blend); the old step runs instead`,
        );
        fast = false;
      }
    }
  }
  const SIM = fast ? (opts.grid ?? GRID) : GRID; // the wave field's texels a side
  if (GRID % SIM !== 0) throw new Error(`the wave field (${SIM}) must divide the bed's grid (${GRID})`);
  const pStep = build(VS_FULL, fast ? FS_STEP_FAST : FS_STEP, 'wave step');
  const pBlur = fast ? build(VS_FULL, FS_BLUR, 'wave kernel') : undefined;
  const pStamp = fast ? build(VS_STAMP, FS_STAMP, 'stamps') : undefined;
  const pAdv = build(VS_FULL, FS_ADV, 'current');
  const pSky = build(VS_FULL, FS_SKY, 'world');
  const pWater = build(VS_WATER, FS_WATER, 'water');
  const pPerson = build(VS_PERSON, FS_PERSON, 'person');
  const pShadow = build(VS_SHADOW, FS_SHADOW, 'figure shadow');
  // the mesh path (/water2/): the land, the sky behind it, the water and the figure as tiles and a mirror pass
  const mesh = !!opts.mesh;
  const pLand = mesh ? build(VS_LAND, FS_LAND, 'land') : undefined;
  const pBack = mesh ? build(VS_BACK, FS_BACK, 'sky') : undefined;
  const pWaterT = mesh ? build(VS_WATER_TILES, FS_WATER_MESH, 'water tiles') : undefined;
  const pWall = mesh ? build(VS_WALL, FS_WALL, 'water wall') : undefined;
  const pPersonT = mesh ? build(VS_PERSON, FS_PERSON_MESH, 'figure') : undefined;
  const tiles = createTiles(GL);
  const mirror = createMirror(GL, true);
  // the figure's shadow map: its depth seen from the light, in a box round it
  const SHADOW = 1024;
  const shadowTex = GL.createTexture() as WebGLTexture;
  GL.bindTexture(GL.TEXTURE_2D, shadowTex);
  GL.texImage2D(GL.TEXTURE_2D, 0, GL.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, GL.DEPTH_COMPONENT, GL.UNSIGNED_INT, null);
  for (const [k, v] of [
    [GL.TEXTURE_MIN_FILTER, GL.LINEAR],
    [GL.TEXTURE_MAG_FILTER, GL.LINEAR],
    [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
    [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE],
    [GL.TEXTURE_COMPARE_MODE, GL.COMPARE_REF_TO_TEXTURE],
    [GL.TEXTURE_COMPARE_FUNC, GL.LEQUAL],
  ] as const)
    GL.texParameteri(GL.TEXTURE_2D, k, v);
  const shadowFbo = GL.createFramebuffer() as WebGLFramebuffer;
  GL.bindFramebuffer(GL.FRAMEBUFFER, shadowFbo);
  GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.TEXTURE_2D, shadowTex, 0);
  GL.drawBuffers([GL.NONE]);
  GL.readBuffer(GL.NONE);
  complete(GL, 'figure shadow map');
  // the figure mirrored about the sea, as the camera sees it, at half the screen's size: the water's reflection of it
  const figTex = GL.createTexture() as WebGLTexture;
  const figDepth = GL.createRenderbuffer() as WebGLRenderbuffer;
  const figFbo = GL.createFramebuffer() as WebGLFramebuffer;
  let figW = 0;
  let figH = 0;
  function sizeFigure(w: number, h: number): void {
    if (w === figW && h === figH) return;
    figW = w;
    figH = h;
    GL.bindTexture(GL.TEXTURE_2D, figTex);
    GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA16F, w, h, 0, GL.RGBA, GL.HALF_FLOAT, null);
    for (const [k, v] of [
      [GL.TEXTURE_MIN_FILTER, GL.LINEAR],
      [GL.TEXTURE_MAG_FILTER, GL.LINEAR],
      [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
      [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE],
    ] as const)
      GL.texParameteri(GL.TEXTURE_2D, k, v);
    GL.bindRenderbuffer(GL.RENDERBUFFER, figDepth);
    GL.renderbufferStorage(GL.RENDERBUFFER, GL.DEPTH_COMPONENT16, w, h);
    GL.bindFramebuffer(GL.FRAMEBUFFER, figFbo);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, figTex, 0);
    GL.framebufferRenderbuffer(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.RENDERBUFFER, figDepth);
    complete(GL, 'figure reflection');
    GL.bindFramebuffer(GL.FRAMEBUFFER, null);
  }
  sizeFigure(2, 2); // a complete texture from the start, for the water's sampler when no figure stands
  const shadowVP = new Float32Array(16);
  let shadowKey = '';
  const vaoMain = GL.createVertexArray();
  GL.bindVertexArray(vaoMain);

  // the scale figure (person.bin, baked by scripts/water-person.ts): 'PRSN', counts, f32 positions, f32 normals, u16 indices
  const vaoPerson = GL.createVertexArray();
  const personCount = (() => {
    const bytes = personBin.slice(); // a copy, so the typed views below are aligned
    const dv = new DataView(bytes.buffer);
    if (dv.getUint32(0, true) !== 0x4e535250) throw new Error('person.bin is not a baked figure (no PRSN header)');
    const nv = dv.getUint32(4, true);
    const ni = dv.getUint32(8, true);
    const at = 16;
    GL.bindVertexArray(vaoPerson);
    const buf = (kind: number, data: ArrayBufferView) => {
      GL.bindBuffer(kind, GL.createBuffer());
      GL.bufferData(kind, data, GL.STATIC_DRAW);
    };
    buf(GL.ARRAY_BUFFER, new Float32Array(bytes.buffer, at, nv * 3));
    GL.enableVertexAttribArray(0);
    GL.vertexAttribPointer(0, 3, GL.FLOAT, false, 0, 0);
    buf(GL.ARRAY_BUFFER, new Float32Array(bytes.buffer, at + nv * 12, nv * 3));
    GL.enableVertexAttribArray(1);
    GL.vertexAttribPointer(1, 3, GL.FLOAT, false, 0, 0);
    buf(GL.ELEMENT_ARRAY_BUFFER, new Uint16Array(bytes.buffer, at + nv * 24, ni));
    GL.bindVertexArray(vaoMain);
    return ni;
  })();
  let personOn = true;
  let personAt: { x: number; y: number; z: number; yaw: number } | null = null;
  let personSaid = '';
  /** where the figure stands: the shore point (a land cell whose ground is 3 to 30 cm above the sea, with water within 30 cm) nearest bearing 200 degrees (clockwise from +y) at 12 m
      from the middle; it faces the nearest water. Recomputed whenever the world is set (land or sea changed). */
  function placePerson(): void {
    const T = DOMAIN / GRID;
    const sea = world.sea;
    // the highest the tide stands: the sea and the tide's full rise; the figure starts above it, and the watcher (watchFigure) moves it when the waves reach it
    const tide = world.tide;
    const tideRise = tide
      ? tide.parts
        ? tide.parts.range.reduce((a, r) => a + 0.5 * r, 0) * tide.parts.weight
        : 0.5 * tide.range
      : 0;
    const line = sea + Math.max(tideRise, 0);
    surfMax = sea;
    runTo = null;
    const b = (200 * Math.PI) / 180;
    const tx = DOMAIN / 2 + 12 * Math.sin(b);
    const ty = DOMAIN / 2 + 12 * Math.cos(b);
    let best = Infinity;
    let bi = -1;
    let bj = -1;
    let said = '';
    // pass 0: a beach (ground 3 to 30 cm above the sea, water within 30 cm); pass 1, when the land has none (a bank that drops sheer into the water): the bank's top, level ground within 3 m of ground below the highest tide
    for (let pass = 0; pass < 2 && bi < 0; pass++) {
      const reach = pass === 0 ? 3 : 30;
      for (let j = 10; j < GRID - 10; j++) {
        for (let i = 10; i < GRID - 10; i++) {
          const g = groundAt(i, j) - line;
          if (g < 0.03 || (pass === 0 && g > 0.3)) continue;
          const x = (i + 0.5) * T;
          const y = (j + 0.5) * T;
          if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5) continue;
          const d = Math.hypot(x - tx, y - ty);
          if (d >= best) continue;
          let wet = false;
          for (let k = 0; k < 16 && !wet; k++) {
            const a = (k * Math.PI) / 8;
            for (let m = 1; m <= 3 && !wet; m++) {
              const r = (reach * m) / 3;
              const lo = groundAt(i + Math.round(r * Math.cos(a)), j + Math.round(r * Math.sin(a)));
              wet = pass === 0 ? sea - lo > 0.05 : lo < line;
            }
          }
          if (!wet || !levelCell(i, j)) continue;
          best = d;
          bi = i;
          bj = j;
        }
      }
      if (pass === 1 && bi >= 0)
        said = 'the figure stands on the first level ground above the highest tide: the land has no beach at the water';
    }
    let onWater = false;
    if (bi < 0) {
      // no land above the highest water: the figure stands on the water at sea level, in the water nearest the bearing point
      let wd = Infinity;
      for (let j = 10; j < GRID - 10; j++)
        for (let i = 10; i < GRID - 10; i++) {
          const x = (i + 0.5) * T;
          const y = (j + 0.5) * T;
          if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5 || sea - groundAt(i, j) < 0.3) continue;
          const d = Math.hypot(x - tx, y - ty);
          if (d < wd) {
            wd = d;
            bi = i;
            bj = j;
          }
        }
      if (bi < 0) {
        personAt = null;
        said = 'the figure has no shore to stand on and no water to stand in, so it is not drawn';
      } else {
        onWater = true;
        personAt = { x: (bi + 0.5) * T, y: (bj + 0.5) * T, z: sea, yaw: 0 };
        said = 'the figure stands on the water: there is no dry land above the highest tide';
      }
    }
    if (said !== personSaid && said) note(said);
    personSaid = said;
    if (bi < 0 || onWater) return;
    personAt = { x: (bi + 0.5) * T, y: (bj + 0.5) * T, z: groundAt(bi, bj), yaw: faceWater(bi, bj) };
  }
  const groundAt = (i: number, j: number) =>
    bedData[(Math.min(Math.max(j, 0), GRID - 1) * GRID + Math.min(Math.max(i, 0), GRID - 1)) * 4] as number;
  /** level ground: the ground 0.2 m round the cell is within 10 cm of its own */
  const levelCell = (i: number, j: number) => {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (Math.abs(groundAt(i + Math.round(2 * Math.cos(a)), j + Math.round(2 * Math.sin(a))) - groundAt(i, j)) > 0.1)
        return false;
    }
    return true;
  };
  /** the yaw that faces the nearest water cell (within 4 m of the cell), searched over a box; 0 when there is none */
  function faceWater(bi: number, bj: number): number {
    const sea = world.sea;
    let fx = 0;
    let fy = 1;
    let near = Infinity;
    for (let dj = -40; dj <= 40; dj++)
      for (let di = -40; di <= 40; di++) {
        const i = bi + di;
        const j = bj + dj;
        if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
        const d = Math.hypot(di, dj);
        if (d < near && sea - groundAt(i, j) > 0.05) {
          near = d;
          fx = di;
          fy = dj;
        }
      }
    return Math.atan2(-fx, fy);
  }

  // the figure's watch on the water: every 0.2 s a window of the wave state round it is read back (a pixel pack buffer and a fence: never a stall),
  // turned into the water's surface height as waterRise() does (sea now + height * gain * Green's law; the current's own rise, uVel.z, is left out: a whirlpool or a boil does not reach the shore),
  // and when the surface is at its feet the figure runs landward to ground above the highest surface seen
  const WATCH = 16; // the window's texels a side
  const watchBuf = GL.createBuffer();
  let watchSync: WebGLSync | null = null;
  let watchAt = 0; // performance.now() of the last request
  let watchOrigin = { i: 0, j: 0 };
  let watchRun = 0; // performance.now() of the last frame's move
  const watchData = new Float32Array(WATCH * WATCH * 4);
  let surfMax = 0; // the highest surface seen round the figure since it was placed
  let runTo: { x: number; y: number } | null = null;
  const RUN = 3; // m/s
  function surfaceAt(texel: number, bedI: number, bedJ: number, sea: number): number {
    const d = Math.max(sea - groundAt(bedI, bedJ), 0.08);
    const rise = (watchData[texel * 4] as number) * looks.gain * Math.min(Math.max((0.5 / d) ** 0.25, 1), 2);
    return sea + Math.max(rise, -0.8 * Math.max(sea - groundAt(bedI, bedJ), 0));
  }
  function watchFigure(): void {
    if (!personAt) return;
    const now = performance.now();
    const T = DOMAIN / GRID;
    const sea = levelAt(simT);
    if (watchSync) {
      const r = GL.clientWaitSync(watchSync, 0, 0);
      if (r === GL.WAIT_FAILED) {
        problem('the figure could not read the waves back: clientWaitSync failed');
        GL.deleteSync(watchSync);
        watchSync = null;
      } else if (r !== GL.TIMEOUT_EXPIRED) {
        GL.deleteSync(watchSync);
        watchSync = null;
        GL.bindBuffer(GL.PIXEL_PACK_BUFFER, watchBuf);
        GL.getBufferSubData(GL.PIXEL_PACK_BUFFER, 0, watchData);
        GL.bindBuffer(GL.PIXEL_PACK_BUFFER, null);
        glCheck('reading the waves round the figure');
        // the surface at the feet (the highest within 0.3 m) and the highest in the window
        let feet = -Infinity;
        let top = -Infinity;
        const fx = personAt.x;
        const fy = personAt.y;
        for (let n = 0; n < WATCH * WATCH; n++) {
          const ti = watchOrigin.i + (n % WATCH);
          const tj = watchOrigin.j + Math.floor(n / WATCH);
          const x = ((ti + 0.5) / SIM) * DOMAIN;
          const y = ((tj + 0.5) / SIM) * DOMAIN;
          const s = surfaceAt(n, Math.floor(x / T), Math.floor(y / T), sea);
          top = Math.max(top, s);
          if (Math.hypot(x - fx, y - fy) <= 0.3) feet = Math.max(feet, s);
        }
        if (feet > -Infinity) {
          surfMax = Math.max(surfMax, top);
          const bi = Math.floor(fx / T);
          const bj = Math.floor(fy / T);
          const ground = groundAt(bi, bj);
          if (ground < world.sea - 0.3 && !runTo) {
            // no land here: the figure stands on the water, following its surface
            personAt = { ...personAt, z: feet };
          } else if (!runTo && feet > ground - 0.02) runTo = chooseSpot(bi, bj);
        }
      }
    }
    if (!watchSync && now - watchAt >= 200) {
      watchAt = now;
      const ci = Math.floor((personAt.x / DOMAIN) * SIM);
      const cj = Math.floor((personAt.y / DOMAIN) * SIM);
      watchOrigin = {
        i: Math.min(Math.max(ci - WATCH / 2, 0), SIM - WATCH),
        j: Math.min(Math.max(cj - WATCH / 2, 0), SIM - WATCH),
      };
      GL.bindFramebuffer(GL.READ_FRAMEBUFFER, stateFbo[cur] as WebGLFramebuffer);
      GL.bindBuffer(GL.PIXEL_PACK_BUFFER, watchBuf);
      GL.bufferData(GL.PIXEL_PACK_BUFFER, watchData.byteLength, GL.STREAM_READ);
      GL.readPixels(watchOrigin.i, watchOrigin.j, WATCH, WATCH, GL.RGBA, GL.FLOAT, 0);
      GL.bindBuffer(GL.PIXEL_PACK_BUFFER, null);
      GL.bindFramebuffer(GL.READ_FRAMEBUFFER, null);
      glCheck('asking for the waves round the figure');
      watchSync = GL.fenceSync(GL.SYNC_GPU_COMMANDS_COMPLETE, 0);
      GL.flush();
    }
    // running
    if (runTo) {
      const dt = Math.min((now - (watchRun || now)) / 1000, 0.1);
      const dx = runTo.x - personAt.x;
      const dy = runTo.y - personAt.y;
      const dist = Math.hypot(dx, dy);
      const stepLen = RUN * dt;
      if (dist <= stepLen) {
        const bi = Math.floor(runTo.x / T);
        const bj = Math.floor(runTo.y / T);
        personAt = { x: runTo.x, y: runTo.y, z: groundAt(bi, bj), yaw: faceWater(bi, bj) };
        runTo = null;
      } else {
        const nx = personAt.x + (dx / dist) * stepLen;
        const ny = personAt.y + (dy / dist) * stepLen;
        personAt = { x: nx, y: ny, z: groundAt(Math.floor(nx / T), Math.floor(ny / T)), yaw: Math.atan2(-dx, dy) };
      }
    }
    watchRun = runTo ? now : 0;
  }
  /** where to run: the nearest level cell landward (ground above the figure's own) whose ground is 0.3 m above the highest surface seen; else the highest level ground round it */
  function chooseSpot(bi: number, bj: number): { x: number; y: number } | null {
    const T = DOMAIN / GRID;
    const R = 120; // cells: 12 m
    const need = surfMax + 0.3;
    const here = groundAt(bi, bj);
    let best: { i: number; j: number } | null = null;
    let bd = Infinity;
    let hi: { i: number; j: number } | null = null;
    let hg = here;
    for (let j = Math.max(bj - R, 10); j < Math.min(bj + R, GRID - 10); j++)
      for (let i = Math.max(bi - R, 10); i < Math.min(bi + R, GRID - 10); i++) {
        const g = groundAt(i, j);
        if (g <= here) continue;
        const x = (i + 0.5) * T;
        const y = (j + 0.5) * T;
        if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5 || !levelCell(i, j)) continue;
        const d = Math.hypot(i - bi, j - bj);
        if (g >= need && d < bd) {
          bd = d;
          best = { i, j };
        }
        if (g > hg) {
          hg = g;
          hi = { i, j };
        }
      }
    const c = best ?? hi;
    if (!c) {
      note('the water has reached the figure and there is higher level ground nowhere near: it stays');
      return null;
    }
    if (!best) note('the figure runs to the highest level ground near it: none is 0.3 m above the water');
    return { x: (c.i + 0.5) * T, y: (c.j + 0.5) * T };
  }

  // the wave field: two states ping-ponged (R the height now, G one step ago)
  // (the fast step keeps only the two heights: RG32F, half the bytes. Half precision is not enough for them: tests/water-precision.test.ts, a millimetre ripple under a 5 cm swell loses 70% of itself)
  const stateTex = [0, 1].map(() =>
    fast ? texture(SIM, SIM, GL.RG32F, GL.RG, GL.FLOAT) : texture(GRID, GRID, GL.RGBA32F, GL.RGBA, GL.FLOAT),
  );
  const stateFbo = stateTex.map((t, i) => target(t, `wave state ${i}`));
  let cur = 0;
  const kernelTex = fast ? undefined : texture(13, 13, GL.R32F, GL.RED, GL.FLOAT, iwaveKernel()); // iWave's table (kernel.ts)
  // the fast step: the horizontal Gaussians (RG32F), the stamps (R height, A coverage, B calm), each with its framebuffer
  const blurTex = fast ? texture(SIM, SIM, GL.RG32F, GL.RG, GL.FLOAT) : undefined;
  const blurFbo = blurTex ? target(blurTex, 'wave kernel') : undefined;
  const stampTex = fast
    ? texture(SIM, SIM, stampInternal, GL.RGBA, stampInternal === GL.RGBA16F ? GL.HALF_FLOAT : GL.FLOAT)
    : undefined;
  const stampFbo = stampTex ? target(stampTex, 'stamps') : undefined;
  const tapR = Math.max(...GAUSSIANS.map((g) => g.radius));
  const tapW = new Float32Array((2 * tapR + 1) * 2); // per offset, each Gaussian's tap (0 past its radius)
  {
    const ts = GAUSSIANS.map((g) => taps(g));
    for (let o = -tapR; o <= tapR; o++)
      GAUSSIANS.forEach((g, m) => {
        tapW[(o + tapR) * 2 + m] = Math.abs(o) <= g.radius ? ((ts[m] as number[])[o + g.radius] as number) : 0;
      });
  }
  const velTex = texture(COARSE, COARSE, GL.RGBA32F, GL.RGBA, GL.FLOAT, new Float32Array(COARSE * COARSE * 4));
  const rimTex = texture(4 * RIM_SAMPLES, 1, GL.R32F, GL.RED, GL.FLOAT, new Float32Array(4 * RIM_SAMPLES).fill(1)); // where the swell may enter
  const baker = bedBaker(GL, GRID, DOMAIN, (m) => note(m));
  const bedFbo = GL.createFramebuffer() as WebGLFramebuffer;
  GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
  GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, baker.texture, 0);
  const bedData = new Float32Array(GRID * GRID * 4);

  let world: World = { land: [], sea: 0.5, waves: [], vortices: [], river: [], flow: 0, courses: [] };
  let riverA = new Float32Array(RIVER_MAX * 4);
  let riverB = new Float32Array(RIVER_MAX * 4);
  let riverC = new Float32Array(RIVER_MAX * 2); // a surface's stretch, and its churn
  let riverN = 0;
  let curData: Float32Array = new Float32Array(COARSE * COARSE * 4);
  const saidRiver = new Set<string>();
  const GENS = 'gens:';
  let currentOn = false;
  let simT = 0;
  /** the sea's level at a time: the world's `sea`, and the tide on it */
  const levelAt = (t: number): number =>
    world.sea +
    (world.tide
      ? world.tide.parts
        ? tideLevel(world.tide.parts, t)
        : tideAt(world.tide.range, world.tide.period, t)
      : 0);
  let bedValid = false;
  let bedVersion = 0;
  const look0: Look = {
    gain: 3,
    wind: 2,
    windDir: 0,
    mirror: 1,
    swell: { height: 0, period: 8, direction: 0 },
    visibility: 16,
    sunDir: [0.3, 0.3, 0.9],
    moonDir: [0, 1, -0.5],
    clouds: 0,
    lightDir: [0.3, 0.3, 0.9],
    lightCol: [1, 0.97, 0.9],
  };
  let looks: Look = look0;
  const cam: Cam = { ...HOME, target: [...HOME.target] };

  /** the bed from the land (when it changed): baked and read back, for the current's solve and the pictures of the bed */
  function bake(land: Land): boolean {
    try {
      baker.bake(land);
      GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
      GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, bedData);
      tiles.setBed(bedData);
      bedValid = true;
      bedVersion++;
      glCheck('baking the land');
      return true;
    } catch (e) {
      problem(
        `the land could not be baked, so the previous one stays: ${e instanceof Error ? e.message : String(e)}`,
        e instanceof Error ? e.stack : undefined,
      );
      return false;
    }
  }
  /** the current of the world: uploaded to its texture (the flow's and the vortices' velocity, and the surface's own rise) */
  function setCurrent(): void {
    if (opts.currentWorker) return void solveAway();
    useCurrent(currentOf(bedData, world));
  }
  function useCurrent(c: Current): void {
    currentOn = c.on;
    curData = c.data;
    vortexPart = undefined;
    lastGain = 1;
    GL.bindTexture(GL.TEXTURE_2D, velTex);
    GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, c.data);
    for (const m of c.notes) note(m);
  }
  // the solve in a Worker: one job at a time, the latest world waits its turn; the picture keeps the last field until the new one is posted back
  let worker: Worker | undefined;
  let busy = 0;
  let again = false;
  let jobs = 0;
  let lastPhi: Float32Array | undefined;
  function solveAway(): void {
    if (busy) {
      again = true;
      return;
    }
    if (!worker) {
      worker = new Worker(opts.currentWorker as string, { type: 'module' });
      worker.onerror = (e) => {
        busy = 0;
        problem(`the current's worker failed: ${e.message || 'no message'} (${e.filename}:${e.lineno})`);
      };
      worker.onmessageerror = () => {
        busy = 0;
        problem("the current's worker sent a message that could not be read");
      };
      worker.onmessage = (e: MessageEvent<CurrentReply>) => {
        const r = e.data;
        busy = 0;
        if ('error' in r) problem(`the current could not be solved: ${r.error}`, r.stack);
        else {
          if (r.phi) lastPhi = r.phi;
          useCurrent({
            on: r.on,
            data: r.data,
            notes: [...r.notes, `the current was solved in ${r.ms.toFixed(0)} ms, off the page's thread`],
          });
        }
        if (again) {
          again = false;
          solveAway();
        }
      };
    }
    const { vortices, flow, courses, ends, sea } = world;
    busy = ++jobs;
    const job: CurrentJob = {
      id: busy,
      bed: bedData.slice(),
      world: { sea, flow, courses, vortices, ...(ends ? { ends } : {}) },
      ...(lastPhi ? { warm: lastPhi } : {}),
    };
    worker.postMessage(job);
  }
  /** a world: the land bakes only when it changed (`landChanged`), the current again when the land, the flow or a vortex changed */
  function setWorld(w: World, what: { land?: boolean; current?: boolean; reset?: boolean }): void {
    const prior = world;
    const first = !bedValid; // the first world has a current too
    world = w;
    GL.bindTexture(GL.TEXTURE_2D, rimTex as WebGLTexture);
    GL.texSubImage2D(
      GL.TEXTURE_2D,
      0,
      0,
      0,
      4 * RIM_SAMPLES,
      1,
      GL.RED,
      GL.FLOAT,
      w.rim ?? new Float32Array(4 * RIM_SAMPLES).fill(1),
    );
    if (what.land || first) {
      if (!bake(w.land)) {
        world = prior;
        return;
      }
    }
    if (what.land || what.current || what.reset || first) setCurrent();
    placePerson();
    packRiver();
    if (what.reset) reset();
  }
  /** the current at a place (m from the corner), the nearest cell's */
  function currentAt(x: number, y: number): [number, number] {
    const i = Math.min(COARSE - 1, Math.max(0, Math.floor((x / DOMAIN) * COARSE)));
    const j = Math.min(COARSE - 1, Math.max(0, Math.floor((y / DOMAIN) * COARSE)));
    return [curData[(j * COARSE + i) * 4] as number, curData[(j * COARSE + i) * 4 + 1] as number];
  }
  /** the river layer's items to their uniforms; a drop reads its downstream from the current at its centre (its own direction when there is none), and drives the wave field as a line along its crest */
  function packRiver(): void {
    const cap = fast ? world.river.length : RIVER_MAX; // the stamps drawn one by one have no cap
    if (riverA.length < cap * 4) {
      riverA = new Float32Array(cap * 4);
      riverB = new Float32Array(cap * 4);
      riverC = new Float32Array(cap * 2);
    }
    const items = world.river.slice(0, cap);
    const left = world.river.slice(cap).map((r) => r.label);
    if (left.length) {
      const m = `the river layer holds ${RIVER_MAX} items; these are left out: ${left.join(', ')}`;
      if (!saidRiver.has(m)) {
        saidRiver.add(m);
        note(m);
      }
    }
    riverN = items.length;
    items.forEach((r, i) => {
      const ang = (r.angle * Math.PI) / 180;
      const x = DOMAIN / 2 + r.distance * Math.cos(ang);
      const y = DOMAIN / 2 + r.distance * Math.sin(ang);
      riverA.set([x, y, r.kind === 'vortex' ? VORTEX_DISC * r.radius : r.radius, r.how === 'over' ? 1 : 0], i * 4);
      riverC.set(r.kind === 'surface' ? [r.stretch, r.churn] : [1, 1], i * 2);
      if (r.kind === 'surface') riverB.set([0, r.amplitude, r.frequency, r.turbulence], i * 4);
      else if (r.kind === 'calm') riverB.set([4, r.damping, 0, 0], i * 4);
      else if (r.kind === 'vortex') {
        riverB.set([2, VORTEX_TWIST[0] * r.circulation, VORTEX_TWIST[1] * r.circulation, 0], i * 4);
      } else {
        let a: number;
        if (r.shape === 'wave')
          a = ((r.direction - 90) * Math.PI) / 180; // a wave's own direction (its crest, in world degrees) turned -90: its downstream side
        else {
          const [ux, uy] = currentAt(x, y);
          const flows = Math.hypot(ux, uy) > 0.03;
          a = flows ? Math.atan2(uy, ux) : 0;
          const m = `${r.label} has no current to fall along: set Flow, or add a whirlpool`;
          if (flows) saidRiver.delete(m);
          else if (!saidRiver.has(m)) {
            saidRiver.add(m);
            note(m);
          }
        }
        riverB.set([r.shape === 'cascade' ? 3 : 1, r.height, Math.cos(a), Math.sin(a)], i * 4);
      }
    });
  }
  function reset(): void {
    simT = 0;
    for (const fb of stateFbo) {
      GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
      GL.clearColor(0, 0, 0, 1);
      GL.clear(GL.COLOR_BUFFER_BIT);
    }
  }
  /** the stamps, one quad each over its disc, blended in the GPU: a mean adds, an Over is (1, 1 - alpha) in row order (R height, A coverage); a Calm takes the maximum in B */
  function drawStamps(): void {
    const sp = pStamp as WebGLProgram;
    GL.bindFramebuffer(GL.FRAMEBUFFER, stampFbo as WebGLFramebuffer);
    GL.viewport(0, 0, SIM, SIM);
    GL.colorMask(true, true, true, true);
    GL.clearColor(0, 0, 0, 0);
    GL.clear(GL.COLOR_BUFFER_BIT);
    GL.useProgram(sp);
    GL.activeTexture(GL.TEXTURE0);
    GL.bindTexture(GL.TEXTURE_2D, velTex);
    i1(sp, 'uVel', 0);
    f1(sp, 'uTime', simT);
    f1(sp, 'uPad', DOMAIN / SIM);
    GL.enable(GL.BLEND);
    for (const calm of [true, false]) {
      if (calm) {
        GL.colorMask(false, false, true, false);
        GL.blendEquation(GL.MAX);
      } else {
        GL.colorMask(true, false, false, true);
        GL.blendEquation(GL.FUNC_ADD);
      }
      f1(sp, 'uCalm', calm ? 1 : 0);
      for (let i = 0; i < riverN; i++) {
        const b = i * 4;
        if ((riverB[b] === 4) !== calm) continue;
        f4(
          sp,
          'uItemA',
          riverA[b] as number,
          riverA[b + 1] as number,
          riverA[b + 2] as number,
          riverA[b + 3] as number,
        );
        f4(
          sp,
          'uItemB',
          riverB[b] as number,
          riverB[b + 1] as number,
          riverB[b + 2] as number,
          riverB[b + 3] as number,
        );
        f2(sp, 'uItemC', riverC[i * 2] as number, riverC[i * 2 + 1] as number);
        f1(sp, 'uItemN', i);
        if (!calm) GL.blendFunc(GL.ONE, riverA[b + 3] === 1 ? GL.ONE_MINUS_SRC_ALPHA : GL.ONE);
        GL.drawArrays(GL.TRIANGLE_STRIP, 0, 4);
      }
    }
    GL.disable(GL.BLEND);
    GL.colorMask(true, true, true, true);
  }
  /** the kernel's horizontal pass: each Gaussian along x, weighted b, from the height now */
  function drawBlur(): void {
    const bp = pBlur as WebGLProgram;
    GL.bindFramebuffer(GL.FRAMEBUFFER, blurFbo as WebGLFramebuffer);
    GL.viewport(0, 0, SIM, SIM);
    GL.useProgram(bp);
    GL.activeTexture(GL.TEXTURE0);
    GL.bindTexture(GL.TEXTURE_2D, stateTex[cur] as WebGLTexture);
    i1(bp, 'uState', 0);
    GL.uniform2fv(loc(bp, 'uTap'), tapW);
    f2(bp, 'uB', GAUSSIANS[0]?.weight as number, GAUSSIANS[1]?.weight as number);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
  }
  /** the river layer's ranged numbers, as they are at this time (a stamp reads them from riverB as it is drawn) */
  function wander(): void {
    world.river.slice(0, riverN).forEach((r, i) => {
      const g = r.signals;
      if (!g) return;
      if (r.kind === 'surface') {
        if (g.amplitude) riverB[i * 4 + 1] = signalAt(g.amplitude, r.amplitude, simT);
        if (g.frequency) riverB[i * 4 + 2] = signalAt(g.frequency, r.frequency, simT);
      } else if (r.kind === 'drop' && g.height) riverB[i * 4 + 1] = signalAt(g.height, r.height, simT);
    });
  }
  /** the current at this time: the solved current's flow part times the world's surge, the vortices' part as solved; uploaded when the gain changed */
  let lastGain = 1;
  let vortexPart: Float32Array | undefined;
  function surge(): void {
    if (!world.surge || !currentOn) return;
    const g = world.surge(simT);
    if (g === lastGain) return;
    lastGain = g;
    vortexPart ??= currentOf(bedData, {
      sea: world.sea,
      flow: 0,
      courses: [],
      vortices: world.vortices,
      ends: [],
    }).data;
    const v = new Float32Array(curData.length);
    for (let i = 0; i < v.length; i += 4) {
      for (let k = 0; k < 2; k++) {
        const own = vortexPart[i + k] as number;
        v[i + k] = own + g * ((curData[i + k] as number) - own);
      }
      v[i + 2] = curData[i + 2] as number;
      v[i + 3] = curData[i + 3] as number;
    }
    GL.bindTexture(GL.TEXTURE_2D, velTex);
    GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, v);
  }
  function step(): void {
    GL.disable(GL.DEPTH_TEST);
    surge();
    if (fast) {
      wander();
      drawStamps();
      drawBlur();
    }
    GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[1 - cur] as WebGLFramebuffer);
    GL.viewport(0, 0, SIM, SIM);
    GL.useProgram(pStep);
    if (fast) {
      GL.uniform2fv(loc(pStep, 'uTap'), tapW);
      f1(
        pStep,
        'uBSum',
        GAUSSIANS.reduce((sum, g) => sum + g.weight, 0),
      );
    }
    const binds: [number, WebGLTexture | undefined, string][] = [
      [0, stateTex[cur], 'uState'],
      [1, baker.texture, 'uBed'],
      fast ? [2, blurTex, 'uBlur'] : [2, kernelTex, 'uKernel'],
      [3, velTex, 'uVel'],
      [4, rimTex, 'uRim'],
      ...(fast ? ([[5, stampTex, 'uStamp']] as [number, WebGLTexture | undefined, string][]) : []),
    ];
    for (const [unit, tex, name] of binds) {
      GL.activeTexture(GL.TEXTURE0 + unit);
      GL.bindTexture(GL.TEXTURE_2D, tex as WebGLTexture);
      i1(pStep, name, unit);
    }
    f1(pStep, 'uRimOn', world.rim ? 1 : 0);
    f1(pStep, 'uSea', levelAt(simT));
    f1(pStep, 'uSeaPrev', levelAt(simT - DT));
    f1(pStep, 'uDt', DT);
    f1(pStep, 'uTime', simT);
    f1(pStep, 'uCurrent', currentOn ? 1 : 0);
    f1(pStep, 'uK0', 6.5);
    f1(pStep, 'uPump', 1.5);
    f1(pStep, 'uGain', looks.gain);
    f1(pStep, 'uWind', looks.wind);
    f2(pStep, 'uWindDir', Math.cos((looks.windDir * Math.PI) / 180), Math.sin((looks.windDir * Math.PI) / 180));
    const sw = looks.swell;
    f4(
      pStep,
      'uSwell',
      signalAt(sw.heightSignal, sw.height, simT),
      sw.period,
      Math.cos((sw.direction * Math.PI) / 180),
      Math.sin((sw.direction * Math.PI) / 180),
    );
    // the swell's components: period, the way it travels (unit x, y), phase; one of phase 0 and weight 1 when it is not a range
    const sc = new Float32Array(SWELL_COMP * 4);
    const sp = sw.parts ?? { period: [sw.period], direction: [sw.direction], phase: [0], weight: 1 };
    const nsw = Math.min(sp.period.length, SWELL_COMP);
    for (let i = 0; i < nsw; i++) {
      const dr = ((sp.direction[i] as number) * Math.PI) / 180;
      sc.set([sp.period[i] as number, Math.cos(dr), Math.sin(dr), sp.phase[i] as number], i * 4);
    }
    i1(pStep, 'uSwellN', nsw);
    f1(pStep, 'uSwellW', sp.weight);
    GL.uniform4fv(loc(pStep, 'uSwellC'), sc);
    if (!fast) {
      i1(pStep, 'uNRi', riverN);
      GL.uniform4fv(loc(pStep, 'uRiA'), riverA);
      GL.uniform4fv(loc(pStep, 'uRiB'), riverB);
      GL.uniform2fv(loc(pStep, 'uRiC'), riverC);
    }
    GL.uniform3fv(loc(pStep, 'uWater'), materialWater());
    const all = world.waves;
    const out = all.slice(GEN_MAX).map((w) => w.label ?? 'a wave');
    for (const k of [...saidRiver].filter((s) => s.startsWith(GENS)))
      if (k !== GENS + out.join(', ')) saidRiver.delete(k);
    if (out.length && !saidRiver.has(GENS + out.join(', '))) {
      saidRiver.add(GENS + out.join(', '));
      note(`the wave field has ${GEN_MAX} sources; these waves and drops are left out: ${out.join(', ')}`);
    }
    const ws = all.slice(0, GEN_MAX);
    i1(pStep, 'uNGen', ws.length);
    const a = new Float32Array(GEN_MAX * 4);
    const b = new Float32Array(GEN_MAX * 4);
    const cc = new Float32Array(GEN_MAX * GEN_COMP * 4);
    ws.forEach((w, i) => {
      const ang = (w.angle * Math.PI) / 180;
      a.set(
        [
          DOMAIN / 2 + w.distance * Math.cos(ang),
          DOMAIN / 2 + w.distance * Math.sin(ang),
          ((w.along ?? 0) * Math.PI) / 180,
          w.length ?? 0,
        ],
        i * 4,
      );
      const parts = w.parts ?? { period: [w.period], phase: [0], weight: 1 };
      const nc = Math.min(parts.period.length, GEN_COMP);
      b.set([w.period, signalAt(w.heightSignal, w.height, simT), w.pulse ? 1 : 0, nc], i * 4);
      for (let c = 0; c < nc; c++)
        cc.set([parts.period[c] as number, parts.phase[c] as number, parts.weight, 0], (i * GEN_COMP + c) * 4);
    });
    GL.uniform4fv(loc(pStep, 'uGenA'), a);
    GL.uniform4fv(loc(pStep, 'uGenB'), b);
    GL.uniform4fv(loc(pStep, 'uGenC'), cc);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
    if (currentOn) {
      // the current carries the waves: the new state is moved by it, back into the buffer it came from
      GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur] as WebGLFramebuffer);
      GL.useProgram(pAdv);
      for (const [unit, tex, name] of [
        [0, stateTex[1 - cur], 'uState'],
        [1, baker.texture, 'uBed'],
        [2, velTex, 'uVel'],
      ] as const) {
        GL.activeTexture(GL.TEXTURE0 + unit);
        GL.bindTexture(GL.TEXTURE_2D, tex as WebGLTexture);
        i1(pAdv, name, unit);
      }
      f1(pAdv, 'uDt', DT);
      f1(pAdv, 'uSea', levelAt(simT));
      GL.drawArrays(GL.TRIANGLES, 0, 3);
    } else cur = 1 - cur;
    simT += DT;
  }

  /** the camera now: the eye looks at `target` from `dist` m, `pitch` degrees above the water, turned `yaw` degrees */
  function camera(aspect: number) {
    const p = (cam.pitch * Math.PI) / 180;
    const yaw = (cam.yaw * Math.PI) / 180;
    const F = [Math.sin(yaw) * Math.cos(p), Math.cos(yaw) * Math.cos(p), -Math.sin(p)];
    const R = norm([Math.cos(yaw), -Math.sin(yaw), 0]);
    const U = cross(R, F);
    const ty = Math.max(Math.tan((21 * Math.PI) / 180), Math.tan((29 * Math.PI) / 180) / aspect);
    const tx = ty * aspect;
    const aim = cam.target;
    const eye = [
      aim[0] - (F[0] as number) * cam.dist,
      aim[1] - (F[1] as number) * cam.dist,
      aim[2] - (F[2] as number) * cam.dist,
    ];
    const n = 0.1;
    const f = 800;
    const vp = new Float32Array([
      (R[0] as number) / tx,
      (U[0] as number) / ty,
      0,
      F[0] as number,
      (R[1] as number) / tx,
      (U[1] as number) / ty,
      0,
      F[1] as number,
      (R[2] as number) / tx,
      (U[2] as number) / ty,
      0,
      F[2] as number,
      -dot(R, eye) / tx,
      -dot(U, eye) / ty,
      0,
      -dot(F, eye),
    ]);
    const k = (f + n) / (f - n);
    vp[2] = k * (F[0] as number);
    vp[6] = k * (F[1] as number);
    vp[10] = k * (F[2] as number);
    vp[14] = -k * dot(F, eye) - (2 * f * n) / (f - n);
    return { vp, eye, F, R, U, tx, ty };
  }
  const dprCap = Math.min(window.devicePixelRatio || 1, 2);
  /** draws the figure's depth from the light (orthographic, a 2.6 m box round it, 120 m deep) when the light or the figure moved; false when there is no figure to shadow */
  function drawShadow(L: number[]): boolean {
    if (!personOn || !personAt || (L[2] as number) <= 0.01) return false;
    const key = `${L.join(',')}|${personAt.x},${personAt.y},${personAt.z},${personAt.yaw}`;
    if (key === shadowKey) return true;
    const Ln = norm(L);
    const up = Math.abs(Ln[2] as number) > 0.99 ? [1, 0, 0] : [0, 0, 1];
    const u = norm(cross(Ln, up));
    const v = cross(Ln, u);
    const ctr = [personAt.x, personAt.y, personAt.z + 0.9];
    const H = 1.3;
    const R = 60;
    const col = (a: number[], k: number, scale: number) => {
      shadowVP[k] = (a[0] as number) * scale;
      shadowVP[k + 4] = (a[1] as number) * scale;
      shadowVP[k + 8] = (a[2] as number) * scale;
      shadowVP[k + 12] = -dot(a, ctr) * scale;
    };
    col(u, 0, 1 / H);
    col(v, 1, 1 / H);
    col(Ln, 2, -1 / R);
    shadowVP[3] = 0;
    shadowVP[7] = 0;
    shadowVP[11] = 0;
    shadowVP[15] = 1;
    GL.bindFramebuffer(GL.FRAMEBUFFER, shadowFbo);
    GL.viewport(0, 0, SHADOW, SHADOW);
    GL.enable(GL.DEPTH_TEST);
    GL.depthFunc(GL.LEQUAL);
    GL.depthMask(true);
    GL.clearDepth(1);
    GL.clear(GL.DEPTH_BUFFER_BIT);
    GL.useProgram(pShadow);
    GL.uniformMatrix4fv(loc(pShadow, 'uVP'), false, shadowVP);
    f3(pShadow, 'uPlace', [personAt.x, personAt.y, personAt.z]);
    f1(pShadow, 'uYaw', personAt.yaw);
    GL.bindVertexArray(vaoPerson);
    GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
    GL.bindVertexArray(vaoMain);
    GL.bindFramebuffer(GL.FRAMEBUFFER, null);
    glCheck('figure shadow');
    shadowKey = key;
    return true;
  }
  /** a phase of the frame begins (the cost script sets globalThis.phyWaterPhase to time them apart) */
  const phase = (name: string): void => (globalThis as { phyWaterPhase?: (n: string) => void }).phyWaterPhase?.(name);
  /** the frame, the mesh path: the mirror pass (the land and the figure seen from the eye's image under the sea), then the land, the sky where the land leaves it open, the water (which reads the mirror) and the figure */
  function drawMesh(
    l: Look,
    w: number,
    h: number,
    c: ReturnType<typeof camera>,
    common: (p: WebGLProgram) => void,
    figOn: boolean,
  ): void {
    const land = pLand as WebGLProgram;
    const back = pBack as WebGLProgram;
    const water = pWaterT as WebGLProgram;
    const person = pPersonT as WebGLProgram;
    const sea = levelAt(simT);
    tiles.levelsFor(c.eye);
    const flat = Math.hypot(c.F[0] as number, c.F[1] as number);
    // the mirror's rows: the screen up to the sea's horizon (a level ray's height on the screen is tan(pitch) over the half-height), a little past it for the waves
    const rows = flat < 1e-6 ? 1 : Math.min(1, Math.max(0, 0.5 + 0.5 * (-(c.F[2] as number) / flat / c.ty + 0.04)));
    // the camera's image under the sea: the matrix puts every point where its mirror image is, the land's own shading is kept
    const vpm = new Float32Array(c.vp);
    for (let r = 0; r < 4; r++) {
      vpm[8 + r] = -(c.vp[8 + r] as number);
      vpm[12 + r] = (c.vp[12 + r] as number) + 2 * sea * (c.vp[8 + r] as number);
    }
    const mirrorOn = (c.eye[2] as number) > sea + 0.02 && mirror.begin(w, h, MIRROR_SHARE, rows);
    phase('mirror');
    if (mirrorOn) {
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.depthMask(true);
      GL.useProgram(land);
      common(land);
      GL.uniformMatrix4fv(loc(land, 'uVP'), false, vpm);
      f1(land, 'uClipBelow', sea);
      f1(land, 'uLinear', 1);
      tiles.draw(loc(land, 'uTile'), vpm, null);
      if (figOn && personAt) {
        GL.useProgram(person);
        common(person);
        GL.uniformMatrix4fv(loc(person, 'uVP'), false, c.vp);
        f3(person, 'uEye', c.eye);
        f3(person, 'uPlace', [personAt.x, personAt.y, personAt.z]);
        f1(person, 'uYaw', personAt.yaw);
        f1(person, 'uMirrorSea', sea + 1000);
        GL.bindVertexArray(vaoPerson);
        GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
      }
      GL.bindVertexArray(vaoMain);
      mirror.end();
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
      GL.viewport(0, 0, w, h);
    }
    phase('land');
    GL.enable(GL.DEPTH_TEST);
    GL.depthFunc(GL.LEQUAL);
    GL.depthMask(true);
    GL.enable(GL.POLYGON_OFFSET_FILL);
    GL.polygonOffset(1, 1); // the land lies a hair behind: where it meets the water (a shore the mesh cuts a little high), the water wins
    GL.useProgram(land);
    common(land);
    GL.uniformMatrix4fv(loc(land, 'uVP'), false, c.vp);
    f1(land, 'uClipBelow', -100);
    f1(land, 'uLinear', 0);
    tiles.draw(loc(land, 'uTile'), c.vp, null);
    GL.disable(GL.POLYGON_OFFSET_FILL);
    GL.bindVertexArray(vaoMain);
    phase('sky');
    GL.useProgram(back);
    common(back);
    f3(back, 'uF', c.F);
    f3(back, 'uR', c.R);
    f3(back, 'uU', c.U);
    f2(back, 'uTan', c.tx, c.ty);
    f2(back, 'uRes', w, h);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
    phase('water');
    GL.useProgram(water);
    common(water);
    GL.uniformMatrix4fv(loc(water, 'uVP'), false, c.vp);
    f3(water, 'uEye', c.eye);
    f1(water, 'uMirror', l.mirror);
    f1(water, 'uMirrorOn', mirrorOn ? 1 : 0);
    f2(water, 'uRes', w, h);
    f1(water, 'uVis', l.visibility);
    GL.activeTexture(GL.TEXTURE4);
    GL.bindTexture(GL.TEXTURE_2D, mirror.texture ?? figTex);
    i1(water, 'uMirrorTex', 4);
    GL.activeTexture(GL.TEXTURE0);
    tiles.draw(loc(water, 'uTile'), c.vp, sea);
    GL.bindVertexArray(vaoMain);
    // the world's wall of water, flush with the water's edge and the land's wall
    const wall = pWall as WebGLProgram;
    GL.useProgram(wall);
    common(wall);
    GL.uniformMatrix4fv(loc(wall, 'uVP'), false, c.vp);
    f1(wall, 'uVis', l.visibility);
    GL.drawArrays(GL.TRIANGLE_STRIP, 0, (WALL_SEGS + 1) * 2);
    phase('figure');
    if (personOn && personAt) {
      GL.useProgram(person);
      common(person);
      GL.uniformMatrix4fv(loc(person, 'uVP'), false, c.vp);
      f3(person, 'uEye', c.eye);
      f3(person, 'uPlace', [personAt.x, personAt.y, personAt.z]);
      f1(person, 'uYaw', personAt.yaw);
      f1(person, 'uMirrorSea', 0);
      GL.bindVertexArray(vaoPerson);
      GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
      GL.bindVertexArray(vaoMain);
    }
    phase('end');
  }
  function draw(l: Look): void {
    looks = l;
    watchFigure();
    const w = Math.max(2, Math.round(canvas.clientWidth * dprCap));
    const h = Math.max(2, Math.round(canvas.clientHeight * dprCap));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const shadowOn = drawShadow(l.lightDir);
    GL.bindFramebuffer(GL.FRAMEBUFFER, null);
    GL.viewport(0, 0, w, h);
    GL.clearColor(0, 0, 0, 1);
    GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
    const c = camera(w / h);
    const common = (p: WebGLProgram) => {
      GL.activeTexture(GL.TEXTURE0);
      GL.bindTexture(GL.TEXTURE_2D, stateTex[cur] as WebGLTexture);
      i1(p, 'uState', 0);
      GL.activeTexture(GL.TEXTURE1);
      GL.bindTexture(GL.TEXTURE_2D, baker.texture);
      i1(p, 'uBed', 1);
      GL.activeTexture(GL.TEXTURE2);
      GL.bindTexture(GL.TEXTURE_2D, velTex);
      i1(p, 'uVel', 2);
      f1(p, 'uSea', levelAt(simT));
      f1(p, 'uTime', simT);
      GL.uniform3fv(loc(p, 'uColours'), materialColours());
      f1(p, 'uGain', l.gain);
      f3(p, 'uSunDir', l.sunDir);
      f3(p, 'uMoonDir', l.moonDir);
      f1(p, 'uClouds', l.clouds);
      f1(p, 'uWind', l.wind);
      f2(p, 'uWindDir', Math.cos((l.windDir * Math.PI) / 180), Math.sin((l.windDir * Math.PI) / 180));
      f3(p, 'uLightDir', l.lightDir);
      f3(p, 'uLightCol', l.lightCol);
      f1(p, 'uShadowOn', shadowOn ? 1 : 0);
      GL.uniformMatrix4fv(loc(p, 'uShadowVP'), false, shadowVP);
      GL.activeTexture(GL.TEXTURE3);
      GL.bindTexture(GL.TEXTURE_2D, shadowTex);
      i1(p, 'uShadow', 3);
      GL.activeTexture(GL.TEXTURE0);
    };
    const figOn = personOn && personAt !== null;
    if (!mesh && figOn && personAt) {
      sizeFigure(Math.max(2, w >> 1), Math.max(2, h >> 1));
      GL.bindFramebuffer(GL.FRAMEBUFFER, figFbo);
      GL.viewport(0, 0, figW, figH);
      GL.clearColor(0, 0, 0, 0);
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.depthMask(true);
      GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
      GL.useProgram(pPerson);
      common(pPerson);
      GL.uniformMatrix4fv(loc(pPerson, 'uVP'), false, c.vp);
      f3(pPerson, 'uEye', c.eye);
      f3(pPerson, 'uPlace', [personAt.x, personAt.y, personAt.z]);
      f1(pPerson, 'uYaw', personAt.yaw);
      f1(pPerson, 'uMirrorSea', world.sea + 1000);
      GL.bindVertexArray(vaoPerson);
      GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
      GL.bindVertexArray(vaoMain);
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
      GL.viewport(0, 0, w, h);
      glCheck('figure reflection');
    }
    if (mesh) {
      drawMesh(l, w, h, c, common, figOn);
      glCheck('draw');
      return;
    }
    GL.disable(GL.DEPTH_TEST);
    GL.useProgram(pSky);
    common(pSky);
    f3(pSky, 'uEye', c.eye);
    f3(pSky, 'uF', c.F);
    f3(pSky, 'uR', c.R);
    f3(pSky, 'uU', c.U);
    f2(pSky, 'uTan', c.tx, c.ty);
    f2(pSky, 'uRes', w, h);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
    GL.enable(GL.DEPTH_TEST);
    GL.depthFunc(GL.LEQUAL);
    GL.useProgram(pWater);
    common(pWater);
    GL.uniformMatrix4fv(loc(pWater, 'uVP'), false, c.vp);
    f3(pWater, 'uEye', c.eye);
    GL.uniform4f(loc(pWater, 'uMesh'), MESH.cell, MESH.cols, 0, 0);
    f1(pWater, 'uMirror', l.mirror);
    f1(pWater, 'uFigureOn', figOn ? 1 : 0);
    f2(pWater, 'uRes', w, h);
    f3(pWater, 'uR', c.R);
    f3(pWater, 'uU', c.U);
    GL.activeTexture(GL.TEXTURE4);
    GL.bindTexture(GL.TEXTURE_2D, figTex);
    i1(pWater, 'uFigure', 4);
    GL.activeTexture(GL.TEXTURE0);
    f1(pWater, 'uVis', l.visibility);
    GL.drawArrays(GL.TRIANGLES, 0, MESH.cols * MESH.cols * 6);
    if (personOn && personAt) {
      GL.useProgram(pPerson);
      common(pPerson);
      GL.uniformMatrix4fv(loc(pPerson, 'uVP'), false, c.vp);
      f3(pPerson, 'uEye', c.eye);
      f3(pPerson, 'uPlace', [personAt.x, personAt.y, personAt.z]);
      f1(pPerson, 'uYaw', personAt.yaw);
      f1(pPerson, 'uMirrorSea', 0);
      GL.bindVertexArray(vaoPerson);
      GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
      GL.bindVertexArray(vaoMain);
    }
    glCheck('draw');
  }
  /** the point of the water plane under a screen position (client pixels), metres from the middle of the world; null when the ray misses the water */
  function hit(clientX: number, clientY: number): [number, number] | null {
    const r = canvas.getBoundingClientRect();
    const c = camera(r.width / r.height);
    const qx = ((clientX - r.left) / r.width) * 2 - 1;
    const qy = 1 - ((clientY - r.top) / r.height) * 2;
    const rd = norm(
      [0, 1, 2].map((i) => (c.F[i] as number) + (c.R[i] as number) * qx * c.tx + (c.U[i] as number) * qy * c.ty),
    );
    if ((rd[2] as number) >= -1e-4) return null;
    const t = (levelAt(simT) - (c.eye[2] as number)) / (rd[2] as number);
    return [
      (c.eye[0] as number) + (rd[0] as number) * t - DOMAIN / 2,
      (c.eye[1] as number) + (rd[1] as number) * t - DOMAIN / 2,
    ];
  }
  /** where a point of the water plane (metres from the middle) is on the screen (client pixels); null when it is behind the eye */
  function screenOf(x: number, z: number): [number, number] | null {
    const r = canvas.getBoundingClientRect();
    const c = camera(r.width / r.height);
    const v = [
      x + DOMAIN / 2 - (c.eye[0] as number),
      z + DOMAIN / 2 - (c.eye[1] as number),
      levelAt(simT) - (c.eye[2] as number),
    ];
    const d = dot(c.F, v);
    if (d < 0.05) return null;
    const qx = dot(c.R, v) / d / c.tx;
    const qy = dot(c.U, v) / d / c.ty;
    return [r.left + ((qx + 1) / 2) * r.width, r.top + ((1 - qy) / 2) * r.height];
  }
  /** pictures: the field from rest, run to T seconds of its own time, then drawn */
  function clockTo(T: number): number {
    reset();
    while (simT < T) step();
    draw(looks);
    GL.finish();
    return simT;
  }
  return {
    cam,
    setWorld,
    reset,
    step: () => {
      for (let i = 0; i < SPEED; i++) step();
    },
    draw,
    /** the scale figure on or off */
    person: (on: boolean) => {
      personOn = on;
    },
    hit,
    /** the baked bed: heights in R (GRID x GRID texels over DOMAIN m, row j from z = 0), the sea level, and a count that changes when the land is baked again */
    bed: () => ({ data: bedData, grid: GRID, extent: DOMAIN, sea: levelAt(simT), version: bedVersion }),
    screenOf,
    clockTo,
    currentAt,
    time: () => simT,
    /** the last frame's vertices and tiles (the mesh path) */
    meshStats: () => tiles.stats(),
    size: () => [canvas.width, canvas.height] as const,
  };
}
