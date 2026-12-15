// The spine: one field, baked into the eye grid's store, tailed in the fragment, drawn as one log-polar mesh under a sky.
// Two caches count their work: programs by the shape hash, bakes by the value hash (plus the eye). Changing a constant is a bake
// miss and a program hit.

import { BladePool } from './bladepool.ts';
import { Cache } from './cache.ts';
import {
  add,
  cone,
  cyrb53,
  evalField,
  gullies,
  type Lowered,
  lower,
  type Node,
  noise,
  round,
  trenchOf,
  valueHash,
  withoutBalls,
} from './field.ts';
import type { Matter, World } from './form/eval.ts';
import {
  checkError,
  checkFramebuffer,
  FrameBlock,
  lookAlong,
  mul,
  type Prog,
  perspective,
  program,
  Textures,
} from './gl.ts';
import { gpuFree, gpuHold, texBytes } from './gpumem.ts';
import { COLUMN_INDICES, DU, MESH_COLS, MESH_ROWS, meshColumns, meshIndices, NT, NU, R0 } from './grid.ts';
import { info, note, problem } from './log.ts';
import {
  BLADE_LIGHT,
  bladeBakeProgram,
  CELL0,
  type CellFacts,
  D0,
  GRASS_DENSITY,
  GRASS_REACH,
  grassCells,
  grassProgram,
  icosphere,
  MAX_DEPTH,
  MEADOW,
  MEADOW_BEND,
  meadowCoverProgram,
  RINGS,
  type Rock,
  rockConstants,
  rockDepth,
  rockProgram,
  subdivisions,
  TABLE_W,
  TILE_PX,
  TILES,
  tileProgram,
  UNBAKED,
  UNBAKED_W,
  unbakedIndex,
  VOLUME,
  wedge,
} from './populations.ts';
import * as shaders from './shaders.ts';
import { createSky } from './sky/sky.ts';
import { lightAt } from './sky/sun.ts';
import { airOf } from './sky/weather.ts';
import { createTiles, DX as TILE_DX, type Tiles } from './tiles.ts';
import { step } from './trail.ts';
import { waveRows } from './water.ts';
import { gustRows, windRow } from './wind.ts';

/** the eye's height above the ground, metres: the one value (the scene's `groundAtEye` is the ground's height under the eye, not this) */
const EYE_HEIGHT = 1.7;
// the weather is the old v8's own (a few cumulus, a light wind, 300 km of sight) until the scene text carries it
// the wind blows at the speed whose windCurve is 0.3 (the meadow's lean), from 81.5 degrees (north -z, east +x),
// its gusts swinging 75% of the mean
const WEATHER = {
  clouds: { cumulus: 0.12 },
  windSpeed: 33 * 0.3 ** 1.25,
  windFrom: 81.5,
  windGust: 0.75,
  visibility: 300,
};
// the world's number: the wind's and the water's noise are streams of it (hash.ts). One number, here for now; the language backlog's "one world" moves it into the scene text.
const WORLD_NUMBER = 1;
/** The camera's basis from its angles: forward, right, and up (right x forward). */
function basisOf(
  yaw: number,
  pitch: number,
): { fwd: [number, number, number]; right: [number, number, number]; up: [number, number, number] } {
  const cp = Math.cos(pitch);
  const fwd: [number, number, number] = [cp * Math.cos(yaw), Math.sin(pitch), cp * Math.sin(yaw)];
  const right: [number, number, number] = [-Math.sin(yaw), 0, Math.cos(yaw)];
  const up: [number, number, number] = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  return { fwd, right, up };
}
const HORIZON_BINS = 1440; // the grass's horizon: directions round the eye (a quarter degree each)
const HORIZON_STEP = 2; // metres between its samples outward
const HORIZON_MARGIN = 0.003; // a cell counts as hidden only this far (as a tangent) under the nearer ground: the store is coarser than the ground drawn
const CONST_W = 256; // the constants texture's width (K(i) reads texel (i mod 256, i div 256))

export interface Camera {
  yaw: number; // radians, 0 looks along +x
  pitch: number;
}

/** A matter for the shader, in the constants texture: its colour, roughness, transmission, the layer count, then each layer (by: 0 slope, 1 height; at; softness; its colour, roughness, transmission). The layer count is data, so a layer is no recompile. */
export function packMatter(m: Matter): number[] {
  const own = (x: Matter) => [...x.color, x.roughness, x.transmission];
  return [
    ...own(m),
    m.layers.length,
    ...m.layers.flatMap((l) => [l.by === 'slope' ? 0 : 1, l.at, l.softness, ...own(l.matter)]),
  ];
}

/** one draw of the blades: a ring's subcells that need the same slots, at in the cells' buffer, n of them */
interface GrassDraw {
  k: number;
  near: number;
  far: number;
  before: number;
  cut: boolean;
  slots: number;
  at: number;
  n: number;
  bakeAt: number; // the instances of it that were given new blocks this listing: where they stand in the buffer (after the draws'), and how many
  bakeN: number;
}
/** the blade table's pool: 8M rows (the tightest view's working set is ~5M: a view's blocks must all stay) (TABLE_W wide, POOL_ROWS tall) */
const POOL_ROWS = 2048;
const CELL_FLOATS = 5; // a listed instance: aCell (4), then the first row of its block
/** the parts of a frame the benchmark can leave out, to time each: the water tiles' steps, and the blades' pixels alone (their vertices still run, each blade drawn with no width) */
export type FramePart = 'blades' | 'blade pixels' | 'rocks' | 'volume' | 'water';
export class Spine {
  /** ms spent giving a field its ground at the eye (the CPU body) and baking its stores, since last read (the page's drag numbers) */
  readonly lap = { eye: 0, store: 0 };
  // a program the scene still holds (to draw with) is never deleted, however old; a deleted one forgets its uniform locations
  readonly programs = new Cache<Prog>(
    'programs',
    20,
    (p) => {
      this.uniformAt.delete(p.program);
      p.gl.deleteProgram(p.program);
    },
    (p) =>
      [
        this.bakeProg,
        this.groundCacheProg,
        this.groundProg,
        this.volumeProg,
        this.bladeBakeProg,
        this.grassProg,
        this.rockProg,
      ].includes(p),
  );
  readonly bakes: Cache<WebGLTexture>;
  private readonly frame: FrameBlock;
  private readonly textures: Textures;
  private readonly sky: ReturnType<typeof createSky>;
  private light = { dir: [0, 1, 0], sun: [1, 1, 1], beta: 0, cover: 0, wind: 0, rain: 0 };
  private readonly fbo: WebGLFramebuffer;
  private readonly mesh: { vao: WebGLVertexArrayObject; count: number };
  private readonly constants: WebGLTexture;
  private constantsSize = [0, 0] as [number, number];
  private lowered: Lowered | undefined;
  private where: Lowered | undefined; // the meadow's `where`, lowered as W beside the ground's field
  private meadow: World['meadow'];
  private rocks: Rock[] = [];
  private populationK: number[] = []; // after the matter: the meadow's `where` constants, then the rocks' (twelve each)
  private standAt: [number, number] = [0, 0]; // the rocks' first constant and their count
  private rockKey = '';
  private matterKey = '';
  private noTilesTex: WebGLTexture | undefined;
  private noMeadow: WebGLTexture | undefined; // the cover store of a world with no meadow: all zero
  private tiles: Tiles | undefined; // the water's simulated tiles, made once for this world and eye
  private tilesKey = '';
  /** the ground store read back once for the world and eye: the look's measuring reads the ground from it (the field's CPU body costs 24 ms a place) */
  private groundStore: Float32Array | undefined;
  private grassProg: Prog | undefined;
  /** the blade table (populations.ts): a pool of blocks of rows, one a listed subcell, baked when a view first lists it and kept while the place lasts */
  private bladeBakeProg: Prog | undefined;
  private bladeTable: WebGLTexture | undefined;
  private readonly bladeFbo: WebGLFramebuffer;
  private readonly bladePool = new BladePool(TABLE_W * POOL_ROWS);
  /** the flags of the subcells whose blades are listed but not yet baked (the volume stands in for them): the table's texels, those set now, and whether the texture lags them */
  private readonly unbaked = new Uint8Array(UNBAKED_W * UNBAKED_W);
  private unbakedSet: number[] = [];
  private unbakedTex: WebGLTexture | undefined;
  /** the finest footprint the pool was baked at: a new one (the canvas or the detail changed) bakes the place again */
  private poolPx = 0;
  /** the last listing's wedge (draw's uWedge) */
  private grassWedge: [number, number, number] = [0, 0, 4];
  /** rows the last listing baked (the blocks no earlier view had made) */
  grassBaked = 0;
  /** the tightest zoom the view allows (radians, vertical): the footprint the blades' ground and cover are read at, so a baked row is right at every zoom */
  finestFov = (5 * Math.PI) / 180;
  private rockProg: Prog | undefined;
  private readonly rockMeshes: { vao: WebGLVertexArrayObject; inst: WebGLBuffer; count: number; n: number }[] = [];
  /** the blades' cells: one (i, j) a draw instance, listed each frame by grassCells */
  private readonly grassVao: WebGLVertexArrayObject;
  private readonly grassCells: WebGLBuffer;
  private grassCellsSize = 0;
  /** the blade slots the last frame ran (vertex invocations are 3 a slot for the far blades), and the cells they stood in: the benchmark reports them */
  grassSlots = 0;
  /** the last view's listed draws and the view they were listed for (grassKey): a still view draws them again */
  private grassDraws: GrassDraw[] = [];
  private grassKey = '';
  /** per direction from the eye, the steepest rise of the ground nearer than each distance (as a tangent): a far cell whose grass tops lie under it is hidden. Made once a place (the eye only turns and zooms) */
  private horizon: Float32Array | undefined;
  /** each (sub)cell's facts for this place's eye (CellFacts), by cell size and index: made the first frame a cell is listed */
  private readonly cells = new Map<number, Map<number, CellFacts>>();
  private cellFacts(i: number, j: number, cell: number): CellFacts {
    let byCell = this.cells.get(cell);
    if (!byCell) {
      byCell = new Map();
      this.cells.set(cell, byCell);
    }
    const key = (i + 32768) * 65536 + (j + 32768);
    const known = byCell.get(key);
    if (known) return known;
    // the store read back once a place (it is there before the meadow is): the height mid-cell and its fall across it, how squarely the eye sees it, and the horizon
    const gx = (i + 0.5) * cell;
    const gz = (j + 0.5) * cell;
    const e = 0.5 * cell;
    const h = this.storeHeight(gx, gz);
    const nx = this.storeHeight(gx - e, gz) - this.storeHeight(gx + e, gz);
    const nz = this.storeHeight(gx, gz - e) - this.storeHeight(gx, gz + e);
    const ey = this.ground + EYE_HEIGHT;
    const cx = gx - this.eye[0];
    const cz = gz - this.eye[1];
    const sine = Math.abs(
      (cx * nx + (h - ey) * 2 * e + cz * nz) / (Math.hypot(nx, 2 * e, nz) * Math.hypot(cx, h - ey, cz)),
    );
    const top = h + 1 + Math.abs(nx) + Math.abs(nz);
    const facts = { h, nx, nz, sine, hidden: this.hidden(cx, cz, Math.hypot(cx, cz), 0.75 * cell, top) };
    byCell.set(key, facts);
    return facts;
  }
  grassCellCount = 0;
  private basis = { fwd: [1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] };
  private readonly uniformAt = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>(); // by program object, so a label can never find another's
  private matterK: number[] = []; // the ground's matter, then the river's, packed after the field's constants (see packMatter)
  private riverAt = -1; // the index of the river's matter in the constants, or -1
  private world: Pick<World, 'sea' | 'ocean' | 'air' | 'horizon' | 'zenith'> | undefined;
  /** the sea level: the one value, the scene's ocean level, read everywhere */
  private get sea(): number {
    return this.look.sea;
  }
  /** the world's look: it exists once setWorld has run, and a frame, a bake or a measure before that is a mistake in the caller */
  private get look(): Pick<World, 'sea' | 'ocean' | 'air' | 'horizon' | 'zenith'> {
    if (!this.world) throw new Error('the scene has no world yet: setWorld comes before any frame, bake or measure');
    return this.world;
  }
  private root: Node | undefined;
  private bakeProg: Prog | undefined;
  private groundProg: Prog | undefined;
  /** the ground's fixed work for the view (shaders.groundCache): four textures a texel a pixel and their depth, made when groundKey changes */
  private groundCacheProg: Prog | undefined;
  private readonly groundFbo: WebGLFramebuffer;
  /** the meadow's volume at half size (shaders.groundVolume): colour and depth textures and a depth of their own, drawn each frame when volume is 'half' */
  private volumeProg: Prog | undefined;
  private readonly volumeFbo: WebGLFramebuffer;
  private volumeTex: WebGLTexture[] = [];
  private volumeDepth: WebGLRenderbuffer | undefined;
  private groundTex: WebGLTexture[] = [];
  private groundDepth: WebGLRenderbuffer | undefined;
  private groundSize = '';
  private groundKey = '';
  private eye: [number, number] = [0, 0];
  private ground = 0; // height at the eye (the CPU body of the field)
  private frames = 0;
  time = 0;
  private lastTime: number | null = null;
  /** what the frame was doing last (the watchdog says it when a frame runs over a second) */
  private lastStep = '';
  get last(): string {
    return this.lastStep;
  }
  set last(what: string) {
    this.lastStep = what;
    step(what); // the trail: written before the step runs, so a hang in it is named on the next load
  }
  /** parts of the frame left out, to time what each costs (the benchmark's stages): the geometry blades, the rocks, the meadow's volume */
  off = new Set<FramePart>();
  /** where the meadow's volume is marched: 'half' in its own pass at half the ground's size each way, read back by depth (a third of the cost); 'full' in the ground's own pass, a march a pixel */
  volume: 'half' | 'full' = 'half';
  fov = (60 * Math.PI) / 180; // vertical, radians
  /** the density detail is chosen at, as a share of the canvas's (Shawn, 2026-12-15: the grass chosen at 2x always): a phone's sharp 3x canvas at rest draws the same blades,
   * bands and fades as its 2x canvas while moving, only with finer pixels, so coming to rest changes no colour. 1: the canvas's own */
  detailScale = 1;
  /** radians a pixel spans, at the density detail is chosen at (fr_view.x, the footprints and the blades' thinning) */
  private pxDetail(): number {
    return (2 * Math.tan(this.fov / 2)) / Math.max(1, this.canvas.height * this.detailScale);
  }
  camera: Camera = { yaw: 0, pitch: 0.02 };

  private readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  constructor(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) {
    this.gl = gl;
    this.canvas = canvas;
    if (!gl.getExtension('EXT_color_buffer_float'))
      throw new Error('this browser cannot render to float textures (EXT_color_buffer_float), which the store needs');
    this.frame = new FrameBlock(gl);
    this.textures = new Textures(gl);
    this.bakes = new Cache<WebGLTexture>(
      'bakes',
      12,
      (t) => {
        gpuFree(t);
        gl.deleteTexture(t);
      },
      (t) => this.textures.holds(t),
    );
    // the sky is Terrain's library as it is: the cube, the ambient light and the clouds it draws, for the same day as Landfall's default (Jun 21, 10 am, latitude 49)
    this.sky = createSky(
      gl,
      canvas,
      (ok) => {
        if (!ok)
          problem('compiling the sky library', new Error('the sky library did not link (see the browser console)'));
      },
      () => {}, // (Landfall draws a frame every animation frame, so nothing arriving later needs asking for one)
    );
    this.sky.set({
      sky: { weather: WEATHER },
      hours: 10,
      date: '2026-06-21',
      lat: 49,
    });
    this.relight();
    const fbo = gl.createFramebuffer();
    const constants = gl.createTexture();
    const vao = gl.createVertexArray();
    const ib = gl.createBuffer();
    if (!fbo || !constants || !vao || !ib) throw new Error('could not create GL objects (context lost?)');
    this.fbo = fbo;
    this.constants = constants;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    const idx = meshIndices();
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gpuHold('other', ib, idx.byteLength);
    gl.bindVertexArray(null);
    this.mesh = { vao, count: idx.length };
    const gv = gl.createVertexArray();
    const gb = gl.createBuffer();
    if (!gv || !gb) throw new Error('could not create GL objects (context lost?)');
    gl.bindVertexArray(gv);
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    this.grassVao = gv;
    this.grassCells = gb;
    const gf = gl.createFramebuffer();
    if (!gf) throw new Error('could not create the ground cache framebuffer (context lost?)');
    this.groundFbo = gf;
    const vf = gl.createFramebuffer();
    if (!vf) throw new Error('could not create the volume framebuffer (context lost?)');
    this.volumeFbo = vf;
    const bf = gl.createFramebuffer();
    if (!bf) throw new Error('could not create the blade table framebuffer (context lost?)');
    this.bladeFbo = bf;
    const ut = gl.createTexture();
    if (!ut) throw new Error('could not create the unbaked-subcell table (context lost?)');
    gl.bindTexture(gl.TEXTURE_2D, ut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, UNBAKED_W, UNBAKED_W, 0, gl.RED, gl.UNSIGNED_BYTE, this.unbaked);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    checkError(gl, 'making the unbaked-subcell table');
    gpuHold('blade pool', ut, UNBAKED_W * UNBAKED_W);
    this.unbakedTex = ut;
    this.textures.set('uUnbaked', ut);
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const ico = icosphere(d);
      const rv = gl.createVertexArray();
      const vb = gl.createBuffer();
      const rib = gl.createBuffer();
      const inst = gl.createBuffer();
      if (!rv || !vb || !rib || !inst) throw new Error('could not create GL objects (context lost?)');
      gl.bindVertexArray(rv);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, ico.dirs, gl.STATIC_DRAW);
      gpuHold('other', vb, ico.dirs.byteLength);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ico.tris, gl.STATIC_DRAW);
      gpuHold('other', rib, ico.tris.byteLength);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribIPointer(1, 1, gl.INT, 0, 0);
      gl.vertexAttribDivisor(1, 1);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      this.rockMeshes.push({ vao: rv, inst, count: ico.tris.length, n: 0 });
    }
    this.textures.set('uConstants', constants);
    checkError(gl, 'setting up the spine');
  }

  // ---- hooks for the page's interface (round 8): the time, the ground under a place, the eye, the sky's bodies ----
  private relight(): void {
    const l = lightAt(this.sky.current);
    const air = airOf(this.sky.current);
    this.light = { dir: l.dir, sun: l.sun, beta: air.beta, cover: air.cover, wind: air.wind, rain: air.rain };
  }
  /** the hour (local mean solar time), the date and the latitude: the sky is made again and the light read from it */
  setWhen(hours: number, date: string, lat: number): void {
    this.sky.set({ sky: { weather: WEATHER }, hours, date, lat });
    this.relight();
  }
  /** the sun and the moon: bearing (degrees clockwise from north) and elevation (degrees) */
  bodies(): { sun: [number, number]; moon: [number, number] } {
    const s = this.sky.current;
    const deg = 180 / Math.PI;
    return { sun: [s.sunBearing, s.sunElevation * deg], moon: [s.moonBearing, s.moonElevation * deg] };
  }
  /** the ground's height under a place (the field's CPU body) */
  heightAt(x: number, z: number): number {
    if (!this.root) throw new Error('no field set');
    return evalField(this.root, [x, z]);
  }
  /** the ground's height at a place, bilinear over the read-back store nodes (log-polar about the eye, as the shaders read it) */
  /** the horizon of nearer ground, per HORIZON_BINS directions and HORIZON_STEP metres: [bin * steps + s] is the greatest tangent (height over the eye's, over distance) of the ground from 3 m out to s steps */
  private horizonOf(): Float32Array {
    if (this.horizon) return this.horizon;
    const t0 = performance.now();
    const steps = Math.ceil(GRASS_REACH / HORIZON_STEP);
    const out = new Float32Array(HORIZON_BINS * steps);
    const ey = this.ground + EYE_HEIGHT;
    for (let b = 0; b < HORIZON_BINS; b++) {
      const a = ((b + 0.5) / HORIZON_BINS) * 2 * Math.PI;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let most = -Infinity;
      for (let k = 0; k < steps; k++) {
        out[b * steps + k] = most;
        const d = (k + 1) * HORIZON_STEP;
        if (d < 3) continue;
        const tan = (this.storeHeight(this.eye[0] + dx * d, this.eye[1] + dz * d) - ey) / d;
        if (tan > most) most = tan;
      }
    }
    this.horizon = out;
    info(
      `the grass's horizon made: ${HORIZON_BINS} directions to ${GRASS_REACH} m, in ${(performance.now() - t0).toFixed(0)} ms`,
    );
    return out;
  }
  /** a cell hidden behind nearer ground: centred (dx, dz) from the eye at cd, half as wide as r, its grass no higher than top. Its highest tangent from the eye against the
   * horizon just before its nearest point, in every direction it spans, less a margin (the store is coarser than the ground drawn) */
  private hidden(dx: number, dz: number, cd: number, r: number, top: number): boolean {
    const h = this.horizonOf();
    const steps = h.length / HORIZON_BINS;
    const near = cd - r;
    const k = Math.min(steps - 1, Math.floor(near / HORIZON_STEP) - 1);
    if (k < 1) return false;
    const ey = this.ground + EYE_HEIGHT;
    const tan = Math.max((top - ey) / Math.max(near, 1), (top - ey) / (cd + r));
    const a = Math.atan2(dz, dx);
    const spanBins = Math.ceil(r / cd / ((2 * Math.PI) / HORIZON_BINS)) + 1;
    const b0 = Math.floor(((a / (2 * Math.PI)) * HORIZON_BINS + HORIZON_BINS) % HORIZON_BINS);
    for (let o = -spanBins; o <= spanBins; o++) {
      const b = (((b0 + o) % HORIZON_BINS) + HORIZON_BINS) % HORIZON_BINS;
      if (tan >= (h[b * steps + k] as number) - HORIZON_MARGIN) return false;
    }
    return true;
  }
  private storeHeight(x: number, z: number): number {
    const s = this.groundStore as Float32Array;
    const dx = x - this.eye[0];
    const dz = z - this.eye[1];
    const u = Math.log(1 + Math.hypot(dx, dz) / R0);
    const th = (Math.atan2(dz, dx) + 2 * Math.PI) % (2 * Math.PI);
    const fx = Math.min(u / DU, NU - 1e-6);
    const fy = th / DU;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    const at = (a: number, b: number): number =>
      s[(((b % NT) + NT) % NT) * (NU + 1) * 4 + Math.min(a, NU) * 4] as number;
    return (
      (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty
    );
  }
  /** the screen rows (canvas pixels, down from the top) where the ground lies at each horizontal distance from the eye, along the view's direction through canvas column `col`; the field's CPU body, so it needs no frame (the look's measuring, never drawn) */
  groundRows(col: number, distances: number[]): number[] {
    if (!this.root || !this.groundStore)
      throw new Error('groundRows: the ground store is not baked yet (draw a frame first)');
    const { fwd, right, up } = basisOf(this.camera.yaw, this.camera.pitch);
    const w = this.canvas.width;
    const h = this.canvas.height;
    const tn = Math.tan(this.fov / 2);
    const nx = ((col + 0.5) / w) * 2 - 1;
    const ex = this.eye[0];
    const ez = this.eye[1];
    const ey = this.ground + EYE_HEIGHT;
    // the horizontal direction of the ray through the column, on the view's own height line
    let dx = fwd[0] + right[0] * nx * tn * (w / h);
    let dz = fwd[2] + right[2] * nx * tn * (w / h);
    const dl = Math.hypot(dx, dz);
    dx /= dl;
    dz /= dl;
    // sweep the ground outwards on a log grid: a place is seen when its row is above every nearer one's (the horizon sweep); a distance asked for takes the nearest seen place
    const seen: { d: number; row: number }[] = [];
    let top = Infinity;
    for (let d = 0.5; d < 9000; d *= 1.004) {
      const x = ex + dx * d;
      const z = ez + dz * d;
      const v = [x - ex, this.storeHeight(x, z) - ey, z - ez] as const;
      const dot = (a: readonly [number, number, number]) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
      const row = ((1 - dot(up) / dot(fwd) / tn) / 2) * h;
      if (row < top) {
        top = row;
        seen.push({ d, row });
      }
    }
    return distances.map((d) => {
      let best = seen[0];
      for (const s of seen) if (Math.abs(Math.log(s.d / d)) < Math.abs(Math.log((best?.d ?? 1) / d))) best = s;
      return best?.row ?? NaN;
    });
  }
  /** where the camera is: x, y (the eye's height above the sea datum), z */
  eyePosition(): [number, number, number] {
    return [this.eye[0], this.ground + EYE_HEIGHT, this.eye[1]];
  }

  /** A new world: its look goes to the frame block (no recompile, no re-bake), its ground height is the field. */
  setWorld(w: World): void {
    this.world = w;
    const ground = packMatter(w.matter);
    this.matterK = w.river ? [...ground, ...packMatter(w.river)] : ground;
    this.riverAt = w.river ? ground.length : -1;
    this.meadow = w.meadow;
    this.rocks = w.rocks.map((r) => ({ ...r, color: r.matter.color }));
    this.setField(w.height);
  }
  /** A new field: lowered, its program found by the shape hash, its constants uploaded, its store found by the value hash. */
  private setField(root: Node): void {
    const l = lower(root);
    this.root = root;
    this.lowered = l;
    // the populations: the meadow's `where` is a field lowered beside the ground's (its constants come after the matter's), the rocks are constants too (no cap)
    const at = l.constants.length + this.matterK.length;
    this.where = this.meadow ? lower(this.meadow.where, false, { name: 'W', id0: 5000, k0: at }) : undefined;
    if (this.where?.passes.length)
      throw new Error(
        "the meadow's where reads neighbours (a blur or the like); it can only be a pointwise field for now",
      );
    const whereK = this.where ? Array.from(this.where.constants) : [];
    this.standAt = [at + whereK.length, this.rocks.length];
    const rockK = this.rocks.flatMap(rockConstants);
    this.populationK = [...whereK, ...rockK];
    this.rockKey = cyrb53(rockK.join(','));
    this.matterKey = cyrb53(this.matterK.join(','));
    this.classifyRocks();
    this.uploadConstants(this.allConstants(l));
    this.bakeProg = this.programs.get(`bake:${l.shape}`, () => {
      const s = shaders.bake(l);
      return program(this.gl, 'bake', s.vs, s.fs);
    });
    this.groundCacheProg = this.programs.get(`groundcache:${l.shape}`, () => {
      const s = shaders.groundCache(l, MEADOW_BEND + MEADOW);
      return program(this.gl, 'ground cache', s.vs, s.fs);
    });
    this.volumeProg = this.programs.get(`volume:${l.shape}`, () => {
      const s = shaders.groundVolume(l, MEADOW_BEND + MEADOW + BLADE_LIGHT + UNBAKED + VOLUME);
      return program(this.gl, 'ground volume', s.vs, s.fs);
    });
    this.groundProg = this.programs.get(`ground:${l.shape}`, () => {
      const s = shaders.ground(l, MEADOW_BEND + MEADOW + BLADE_LIGHT + UNBAKED + VOLUME);
      return program(this.gl, 'ground', s.vs, s.fs);
    });
    this.bladeBakeProg = this.where
      ? this.programs.get(`bladebake:${l.shape}:${this.where.shape}`, () => {
          const sh = bladeBakeProgram(l, this.where as Lowered);
          return program(this.gl, 'blade table', sh.vs, sh.fs);
        })
      : undefined;
    this.grassProg = this.where
      ? this.programs.get('grass', () => {
          const sh = grassProgram();
          return program(this.gl, 'grass', sh.vs, sh.fs);
        })
      : undefined;
    this.resetGrass(); // a new program reads a new table
    this.rockProg = this.rocks.length
      ? this.programs.get(`rocks:${l.shape}`, () => {
          const sh = rockProgram(l);
          return program(this.gl, 'rocks', sh.vs, sh.fs);
        })
      : undefined;
    const t0 = performance.now();
    this.ground = evalField(root, this.eye);
    const t1 = performance.now();
    this.ensureStore();
    this.lap.eye += t1 - t0;
    this.lap.store += performance.now() - t1;
    info(`field shape ${l.shape.slice(0, 6)} value ${l.value.slice(0, 6)}: ${this.counters()}`);
  }
  setEye(x: number, z: number): void {
    this.eye = [x, z];
    this.classifyRocks();
    if (this.root) {
      this.ground = evalField(this.root, this.eye);
      this.ensureStore();
    }
  }
  counters(): string {
    return `${this.programs.summary()}; ${this.bakes.summary()}`;
  }
  counts(): { programs: [number, number]; bakes: [number, number] } {
    return {
      programs: [this.programs.misses, this.programs.hits],
      bakes: [this.bakes.misses, this.bakes.hits],
    };
  }

  /**
   * CPU against GPU: the field at 16 fixed places, evaluated by the CPU body and by the lowered GLSL, read back. The page hook and the smoke.
   * Exact, a pass costs the square of its lattice at every place, so the ground's gullies and round are checked on a small field of their own.
   */
  probe(): { n: number; maxDiff: number; worst: string } {
    const root = this.root;
    if (!root || !this.lowered) throw new Error('probe: no field set');
    const places = Array.from({ length: 16 }, (_, i): [number, number] => [
      ((i * 2654435761) % 16001) - 8000,
      ((i * 40503 + 977) % 16001) - 8000,
    ]);
    // the places that matter most: the cones' peaks and the origin
    places[0] = [7000, -1500];
    places[1] = [0, 0];
    // a pass inside a pass costs the square of the lattice per place: the gullies and the ball are each checked on a cheap field of their own
    const base = add(
      noise({ scale: 400, amp: 150, octaves: 4, seed: 3 }),
      cone({ x: 50, z: 20, height: 300, radius: 500 }),
    );
    const gully = gullies(base, {
      scale: 200,
      octaves: 4,
      gain: 0.5,
      depth: 40,
      sharpness: 0.9,
      branching: 0.6,
      slope: 3,
      seed: 0,
    });
    const ball = round(base, 40);
    const small: [number, number][] = [
      [0, 0],
      [120, -80],
      [-300, 210],
      [75, 310],
    ];
    // the trench, on the same cheap field: a bed with the ground's levels (the running minimum, found exactly here) and a bed with written ones
    const reach = (x: number, z: number, level?: number) => ({ x, z, width: 12, depth: 2, valleyWidth: 80, level });
    const bed = (levels: number | undefined) => [
      reach(-250, 10, levels),
      reach(-80, -20, levels === undefined ? undefined : levels - 10),
      reach(60, 15, levels === undefined ? undefined : levels - 20),
      reach(220, -5, levels === undefined ? undefined : levels - 30),
    ];
    const onBed: [number, number][] = [
      [-120, -8],
      [-20, -5],
      [60, 18],
      [140, 30],
    ];
    const low = trenchOf(base, bed(undefined));
    const writ = trenchOf(base, bed(120));
    const a = this.probeField(withoutBalls(root), places);
    const b = this.probeField(gully, small);
    const c = this.probeField(ball, small);
    const d = this.probeField(low, onBed);
    const e = this.probeField(writ, onBed);
    const worse = [a, b, c, d, e].reduce((x, y) => (y.maxDiff > x.maxDiff ? y : x));
    const label = new Map([
      [b, 'gullies: '],
      [c, 'round: '],
      [d, "trench (the ground's levels): "],
      [e, 'trench (written levels): '],
    ]);
    return {
      n: a.n + b.n + c.n + d.n + e.n,
      maxDiff: worse.maxDiff,
      worst: `${label.get(worse) ?? ''}${worse.worst}`,
    };
  }
  private probeField(root: Node, places: [number, number][]): { n: number; maxDiff: number; worst: string } {
    const gl = this.gl;
    const exact = lower(root, true); // passes computed at the place, no store behind them
    this.uploadConstants(exact.constants);
    const prog = this.programs.get(`probe:${exact.shape}`, () => {
      const s = shaders.probe(exact);
      return program(gl, 'probe', s.vs, s.fs);
    });
    const t = gl.createTexture();
    if (!t) throw new Error('probe: could not create a texture');
    try {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 16, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      checkFramebuffer(gl, 'probe');
      gl.viewport(0, 0, 16, 1);
      gl.disable(gl.DEPTH_TEST);
      this.textures.use(prog);
      const at =
        places.length === 16
          ? places
          : [...places, ...Array.from({ length: 16 - places.length }, () => places[0] as [number, number])];
      gl.uniform2fv(gl.getUniformLocation(prog.program, 'uP'), at.flat());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = new Float32Array(64);
      gl.readPixels(0, 0, 16, 1, gl.RGBA, gl.FLOAT, out);
      checkError(gl, 'probe');
      let maxDiff = 0;
      let worst = '';
      places.forEach((p, i) => {
        const cpu = evalField(root, p);
        const d = Math.abs(cpu - (out[i * 4] as number));
        if (d > maxDiff || Number.isNaN(d)) {
          maxDiff = Number.isNaN(d) ? Number.POSITIVE_INFINITY : d;
          worst = `at (${p.join(', ')}) cpu ${cpu} gpu ${out[i * 4]}`;
        }
      });
      return { n: places.length, maxDiff, worst };
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteTexture(t);
      if (this.lowered) this.uploadConstants(this.allConstants(this.lowered)); // the page's own constants back
    }
  }
  private allConstants(l: Lowered): Float32Array {
    const all = new Float32Array(l.constants.length + this.matterK.length + this.populationK.length);
    all.set(l.constants);
    all.set(this.matterK, l.constants.length);
    all.set(this.populationK, l.constants.length + this.matterK.length);
    return all;
  }

  private uploadConstants(k: Float32Array): void {
    const gl = this.gl;
    this.groundKey = ''; // the matter and the field's numbers are in them: the ground's cache made again
    const h = Math.max(1, Math.ceil(k.length / CONST_W));
    const data = new Float32Array(CONST_W * h);
    data.set(k);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.constants);
    if (this.constantsSize[0] === CONST_W && this.constantsSize[1] === h)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CONST_W, h, gl.RED, gl.FLOAT, data);
    else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CONST_W, h, 0, gl.RED, gl.FLOAT, data);
      gpuHold('other', this.constants, texBytes('R32F', CONST_W, h));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.constantsSize = [CONST_W, h];
    }
    checkError(gl, 'uploading the constants');
  }

  /** The store for this value and eye: baked on a miss, reused on a hit. */
  private ensureStore(): void {
    const l = this.lowered;
    if (!l || !this.bakeProg) throw new Error('no field set');
    const eye = this.eye.join(',');
    // the passes first, each into a texture of its own (a pass reads the ones before it); then the store, which reads them all
    for (const p of l.passes) {
      const prog = this.programs.get(`pass:${l.shape}:${p.id}`, () => {
        const sh = p.course === undefined ? shaders.pass(p.id, p.glsl) : shaders.levels(p.id, p.glsl);
        return program(this.gl, `pass${p.id}`, sh.vs, sh.fs);
      });
      const course = p.course;
      this.textures.set(
        course === undefined ? `uPass${p.id}` : `uLevel${p.id}`,
        this.bakes.get(`pass${p.id}:${valueHash(p.node)}|${eye}`, () =>
          this.bake(prog, `pass ${p.id}`, course === undefined ? undefined : [course, 1]),
        ),
      );
    }
    const store = this.bakes.get(`${l.value}|${eye}`, () => this.bake(this.bakeProg as Prog, 'store'));
    this.textures.set('uStore', store);
    const water = this.programs.get(`water:${l.shape}`, () => {
      const s = shaders.water(l);
      return program(this.gl, 'water', s.vs, s.fs);
    });
    const wat = this.bakes.get(`water:${l.value}|${eye}`, () => this.bake(water, 'water', undefined, false, true));
    this.textures.set('uWater', wat);
    // the simulated tiles: made once for this world, rocks and eye, from what the two stores say (read back once)
    const key = `${l.value}|${this.rockKey}|${this.sea}|${eye}`;
    if (key !== this.tilesKey) {
      this.last = 'making the water tiles';
      this.tiles?.dispose();
      const stores = { water: this.readBack(wat), ground: this.readBack(store) };
      this.groundStore = stores.ground;
      this.horizon = undefined; // made again for this store on the next frame with blades
      this.cells.clear(); // and the cells' facts with it
      this.resetGrass(); // and the listed blades and their rows: the ground they stand on has changed
      const tiles = createTiles(
        this.gl,
        this.eye,
        stores,
        this.sea,
        this.rocks.map((r) => ({ x: r.x, z: r.z, width: r.width })),
        WORLD_NUMBER,
      );
      this.tiles = tiles;
      this.tilesKey = key;
    }
    if (this.tiles) this.textures.set('uSimTiles', this.tiles.table);
    const shade = this.programs.get('shade', () => {
      const sh = shaders.shade();
      return program(this.gl, 'shade', sh.vs, sh.fs);
    });
    this.textures.set(
      'uShade',
      this.bakes.get(`shade:${l.value}|${eye}`, () => this.bake(shade, 'shade', undefined, true)),
    );
    // the rocks' coverage store: its own bake, keyed by the rocks and the eye, so moving a rock never re-bakes the ground
    const cover = this.programs.get('rockcover', () => {
      const sh = shaders.rockCover();
      return program(this.gl, 'rockcover', sh.vs, sh.fs);
    });
    this.textures.set(
      'uRockCover',
      this.bakes.get(`rocks:${this.rockKey}|${eye}`, () => this.bake(cover, 'rock coverage', undefined, true)),
    );
    // the meadow's cover store: the share of each node's ground that is meadow, per place (it reads the store, the water, the slope and the rocks' mask)
    const where = this.where;
    if (where) {
      const mcover = this.programs.get(`meadowcover:${l.shape}:${where.shape}`, () => {
        const sh = meadowCoverProgram(l, where);
        return program(this.gl, 'meadowcover', sh.vs, sh.fs);
      });
      this.textures.set(
        'uMeadow',
        this.bakes.get(`meadow:${l.value}|${where.value}|${this.matterKey}|${this.rockKey}|${this.sea}|${eye}`, () =>
          this.bake(mcover, 'meadow cover', undefined, true),
        ),
      );
      this.ensureBladeTiles();
    } else {
      if (!this.noMeadow) {
        const gl = this.gl;
        const t = gl.createTexture();
        if (!t) throw new Error('could not create the empty meadow texture');
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        checkError(gl, 'the empty meadow texture');
        this.noMeadow = t;
        gpuHold('other', t, 4);
      }
      this.textures.set('uMeadow', this.noMeadow);
      this.textures.set('uTiles', this.noTiles());
    }
  }
  /** The tiles of a world with no meadow: one empty texel (the ground never reads it). */
  private noTiles(): WebGLTexture {
    if (this.noTilesTex) return this.noTilesTex;
    const gl = this.gl;
    const t = gl.createTexture();
    if (!t) throw new Error('could not create the empty tiles texture');
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    checkError(gl, 'the empty tiles texture');
    this.noTilesTex = t;
    gpuHold('other', t, 4);
    return t;
  }
  /** The blades' tiles (the meadow's own blades seen from above, with mips; one array texture, a layer a tile): baked once per meadow number and blade heights, never per place or frame. */
  private ensureBladeTiles(): void {
    const m = this.meadow;
    if (!m) return;
    const gl = this.gl;
    const tex = this.bakes.get(`tiles:${m.number}|${m.height[0]}|${m.height[1]}`, () => {
      const p = this.programs.get('bladetile', () => {
        const sh = tileProgram();
        return program(gl, 'bladetile', sh.vs, sh.fs);
      });
      const t0 = performance.now();
      this.last = 'baking the blade tiles';
      this.writeFrame(); // the meadow's number is in the frame block
      const tx = gl.createTexture();
      if (!tx) throw new Error('blade tiles: could not create the texture');
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(TILE_PX) + 1, gl.RGBA16F, TILE_PX, TILE_PX, TILES.length);
      gpuHold('bakes', tx, texBytes('RGBA16F', TILE_PX, TILE_PX, TILES.length, true));
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      try {
        gl.viewport(0, 0, TILE_PX, TILE_PX);
        gl.disable(gl.DEPTH_TEST);
        this.textures.use(p);
        for (const [layer, t] of TILES.entries()) {
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tx, 0, layer);
          checkFramebuffer(gl, 'blade tiles');
          gl.uniform1f(this.loc(p, 'uSize'), t.size);
          gl.uniform1f(this.loc(p, 'uCells'), t.cells);
          gl.uniform1f(this.loc(p, 'uTufts'), t.tufts);
          gl.uniform1f(this.loc(p, 'uSeed'), t.seed);
          gl.uniform2f(this.loc(p, 'uHeights'), m.height[0], m.height[1]);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.finish();
        checkError(gl, 'blade tiles');
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso)
        gl.texParameterf(
          gl.TEXTURE_2D_ARRAY,
          aniso.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number),
        );
      else
        note(
          'no anisotropic filtering (EXT_texture_filter_anisotropic): the far meadow reads blurrier, its blades lose their strokes',
        );
      checkError(gl, 'blade tile mips');
      const ms = performance.now() - t0;
      info(`baked blade tiles: ${ms.toFixed(0)} ms`);
      if (ms > 1000) problem(`baking the blade tiles took ${ms.toFixed(0)} ms`, new Error('a bake over 1 s'));
      return tx;
    });
    this.textures.set('uTiles', tex);
  }
  /** A store's nodes as floats (RGBA, a node a texel), once: the tiles' sources are found from them. */
  private readBack(t: WebGLTexture): Float32Array {
    const gl = this.gl;
    const out = new Float32Array((NU + 1) * NT * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    try {
      checkFramebuffer(gl, 'reading a store back');
      gl.readPixels(0, 0, NU + 1, NT, gl.RGBA, gl.FLOAT, out);
      checkError(gl, 'reading a store back');
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return out;
  }
  /** Bake a program to a texture: the grid's size, or `size` (a course's samples, a row); `derived`: the slope and cavity, half-float, read bilinear. */
  private bake(p: Prog, what: string, size?: [number, number], derived = false, flow = false): WebGLTexture {
    const t0 = performance.now();
    this.last = `baking ${what}`;
    const gl = this.gl;
    this.writeFrame(); // the bake reads the grid and the origin from the frame block
    const t = gl.createTexture();
    if (!t) throw new Error('bake: could not create the store texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    const [w, h] = size ?? [NU + 1, NT];
    gl.texStorage2D(gl.TEXTURE_2D, 1, derived ? gl.RGBA16F : flow ? gl.RGBA32F : gl.R32F, w, h);
    gpuHold(what === 'store' ? 'store' : 'bakes', t, texBytes(derived ? 'RGBA16F' : flow ? 'RGBA32F' : 'R32F', w, h));
    // `flow`: the water's store, level then current
    const filter = derived ? gl.LINEAR : gl.NEAREST; // the derived slope and cavity are read bilinear, the angle wrapped
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    try {
      checkFramebuffer(gl, 'bake');
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST);
      this.textures.use(p);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.finish(); // the time is the bake's own, not the next frame's
      checkError(gl, 'bake');
      const ms = performance.now() - t0;
      info(`baked ${what}: ${ms.toFixed(0)} ms`);
      if (ms > 1000)
        problem(
          `baking ${what} took ${ms.toFixed(0)} ms (the page was frozen that long)`,
          new Error('a bake over 1 s'),
        );
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return t;
  }

  private writeFrame(): void {
    const f = this.frame;
    const { fwd, right, up } = basisOf(this.camera.yaw, this.camera.pitch);
    const eye = [this.eye[0], this.ground + EYE_HEIGHT, this.eye[1]];
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const proj = perspective(this.fov, aspect, 0.3, 200_000);
    f.set('viewProj', mul(proj, lookAlong(eye, fwd, right, up)));
    f.set('eye', [...eye, 0]);
    f.set('origin', [this.eye[0], this.eye[1], this.ground, this.time]);
    f.set('sun', [...this.light.dir, 0]);
    f.set('light', [...this.light.sun, this.light.beta]);
    f.set('weather', [this.light.cover, (eye[1] ?? 0) - this.sea, this.light.wind, this.light.rain]);
    f.set('wind', windRow(WEATHER.windSpeed, WEATHER.windFrom, WEATHER.windGust));
    // time, in double precision here and exact in the shaders: whole cells and fractions, phases wrapped
    const gust = gustRows(this.time, WEATHER.windSpeed);
    f.set('gustInt', gust.whole);
    f.set('gustFrac', gust.frac);
    const waves = waveRows(this.time);
    f.set('wavePhA', waves.phases.slice(0, 4));
    f.set('wavePhB', waves.phases.slice(4));
    f.set('drift', waves.drift);
    f.set('world', [WORLD_NUMBER, 0, 0, 0]);
    f.set('grid', [R0, DU, NU, NT]);
    f.set('view', [this.pxDetail()]);
    f.set('camF', [...fwd, 0]);
    this.basis = { fwd, right, up };
    f.set('stand', [this.standAt[0], this.standAt[1], this.meadow?.height[0] ?? 0, this.meadow?.height[1] ?? 0]);
    f.set('meadow', [this.meadow?.number ?? 0, this.off.has('volume') ? 1 : 0]);
    const w = this.look;
    const base = this.lowered?.constants.length ?? 0;
    f.set('matter', [base, this.riverAt < 0 ? -1 : base + this.riverAt]);
    f.set('sea', [w.sea, ...w.ocean.color]);
    f.set('seaFeel', [w.ocean.roughness, w.ocean.transmission, 0, 0]);
    f.upload();
  }

  /** wait for the GPU to finish what was drawn (a time that includes it) */
  finish(): void {
    this.gl.finish();
  }
  /** One drawn frame: the frame block once, then the passes. */
  draw(): void {
    const gl = this.gl;
    if (!this.groundProg) throw new Error('no field set');
    this.last = 'drawing the frame';
    if (this.tiles && !this.off.has('water')) {
      this.last = 'stepping the water tiles';
      // the water's tiles advance (their own passes, before the frame's): by the real time since the last frame, and only the tiles near the view
      const dt = this.lastTime === null ? 0 : this.time - this.lastTime;
      this.lastTime = this.time;
      const half = Math.atan(Math.tan(this.fov / 2) * (this.canvas.width / Math.max(1, this.canvas.height)));
      this.tiles.step(dt, (x, z, r) => {
        const dx = x - this.eye[0];
        const dz = z - this.eye[1];
        const d = Math.hypot(dx, dz);
        if (d < r) return true;
        // past this distance a tile's smallest wave (two cells) is under a pixel at this fov: stepping it changes nothing seen
        if (d - r > (2 * TILE_DX) / this.pxDetail()) return false;
        const off = Math.abs(
          Math.atan2(Math.sin(Math.atan2(dz, dx) - this.camera.yaw), Math.cos(Math.atan2(dz, dx) - this.camera.yaw)),
        );
        return off < half + Math.asin(Math.min(1, r / d));
      });
      this.textures.set('uSimH', this.tiles.h());
      this.last = 'drawing the frame';
    }
    this.writeFrame();
    if (!this.off.has('blades')) this.listGrass();
    this.cacheGround();
    const halfVolume = this.volume === 'half' && !this.off.has('volume') && this.meadow !== undefined;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky: Terrain's library draws it (compass degrees for the view), and its light is read by the ground
    gl.disable(gl.DEPTH_TEST);
    this.last = 'drawing the sky';
    const deg = 180 / Math.PI;
    this.sky.scale = 0.5;
    this.sky.draw(
      { yaw: this.camera.yaw * deg + 90, pitch: this.camera.pitch * deg, fov: this.fov * deg },
      Math.max(1, this.ground + EYE_HEIGHT - this.sea),
      this.time,
    );
    this.textures.set('uAmb', this.sky.ambient);
    this.textures.set('uCube', this.sky.cube);
    if (halfVolume) {
      this.drawVolume();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    // the rocks and blades first, then the ground: its shader (the blades' volume, the dearest per pixel) is then skipped by the depth test wherever they hide it
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.last = 'drawing the rocks';
    if (!this.off.has('rocks')) this.drawRocks();
    this.last = 'drawing the blades';
    if (!this.off.has('blades')) this.drawGrass();
    this.last = 'the ground: binding its textures and program';
    gl.disable(gl.BLEND);
    this.textures.use(this.groundProg);
    gl.uniform1f(this.loc(this.groundProg, 'uVolHalf'), halfVolume ? 1 : 0);
    this.drawMesh('the ground: drawing its mesh');
    this.last = 'the ground: after its draw';
    gl.bindVertexArray(null);
    // the first frames, then once a second's frames: an error later is named within a second, and getError (a wait on the GPU) is not paid every frame
    if (this.frames++ < 3 || this.frames % 60 === 0) checkError(gl, `drawing a frame (frame ${this.frames})`);
  }
  /** What the ground's cache and the blades' list depend on: the place's eye, the camera's angles and zoom, the canvas and the detail scale. */
  private viewKey(): string {
    return [
      this.camera.yaw,
      this.camera.pitch,
      this.fov,
      this.canvas.width,
      this.canvas.height,
      this.detailScale,
      this.eye[0],
      this.eye[1],
      this.ground,
    ].join(' ');
  }
  /** The ground's fixed work, made again when the view or the world changed (groundKey): the mesh drawn by groundCache into four float textures and a depth of their own. */
  private cacheGround(): void {
    const gl = this.gl;
    const p = this.groundCacheProg;
    if (!p) throw new Error('no field set');
    const w = this.canvas.width;
    const h = this.canvas.height;
    const size = `${w}x${h}`;
    if (size !== this.groundSize) {
      this.last = 'making the ground cache';
      for (const t of this.groundTex) {
        gpuFree(t);
        gl.deleteTexture(t);
      }
      if (this.groundDepth) {
        gpuFree(this.groundDepth);
        gl.deleteRenderbuffer(this.groundDepth);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFbo);
      this.groundTex = [0, 1, 2, 3].map((i) => {
        const t = gl.createTexture();
        if (!t) throw new Error('could not create a ground cache texture (context lost?)');
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gpuHold('ground cache', t, texBytes('RGBA16F', w, h));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
        this.textures.set(`uG${i}`, t);
        return t;
      });
      const d = gl.createRenderbuffer();
      if (!d) throw new Error('could not create the ground cache depth (context lost?)');
      gl.bindRenderbuffer(gl.RENDERBUFFER, d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      this.groundDepth = d;
      gpuHold('ground cache', d, texBytes('DEPTH24', w, h));
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
      checkFramebuffer(gl, `the ground cache (${size})`);
      checkError(gl, `making the ground cache (${size})`);
      this.makeVolumeTargets(w, h);
      this.groundSize = size;
      this.groundKey = '';
    }
    const key = this.viewKey();
    if (key === this.groundKey) return;
    this.groundKey = key;
    this.last = 'caching the ground';
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.textures.use(p);
    this.drawMesh('the ground cache: drawing its mesh');
    gl.bindVertexArray(null);
    this.last = 'drawing the frame';
  }
  /** The volume's half-size targets for a ground cache of w by h: colour (RGBA16F) and the depth it was marched at (R32F), with a depth buffer of their own. */
  private makeVolumeTargets(w: number, h: number): void {
    const gl = this.gl;
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    for (const t of this.volumeTex) {
      gpuFree(t);
      gl.deleteTexture(t);
    }
    if (this.volumeDepth) {
      gpuFree(this.volumeDepth);
      gl.deleteRenderbuffer(this.volumeDepth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.volumeFbo);
    this.volumeTex = [
      ['uVolC', gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, 'RGBA16F'] as const,
      ['uVolD', gl.R32F, gl.RED, gl.FLOAT, 'R32F'] as const,
    ].map(([name, internal, format, type, label], i) => {
      const t = gl.createTexture();
      if (!t) throw new Error('could not create a volume texture (context lost?)');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, hw, hh, 0, format, type, null);
      gpuHold('ground cache', t, texBytes(label, hw, hh));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      this.textures.set(name, t);
      return t;
    });
    const d = gl.createRenderbuffer();
    if (!d) throw new Error('could not create the volume depth (context lost?)');
    gl.bindRenderbuffer(gl.RENDERBUFFER, d);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, hw, hh);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.volumeDepth = d;
    gpuHold('ground cache', d, texBytes('DEPTH24', hw, hh));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    checkFramebuffer(gl, `the volume's half-size target (${hw}x${hh})`);
    checkError(gl, `making the volume's half-size target (${hw}x${hh})`);
  }
  /** The meadow's volume, marched once per pixel of a half-size target over the ground mesh (the ground's pass reads it back). */
  private drawVolume(): void {
    const gl = this.gl;
    const p = this.volumeProg;
    if (!p) throw new Error('no field set');
    this.last = 'the meadow volume (half size)';
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.volumeFbo);
    gl.viewport(0, 0, Math.ceil(this.canvas.width / 2), Math.ceil(this.canvas.height / 2));
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.textures.use(p);
    this.drawMesh('the meadow volume: drawing the mesh');
    gl.bindVertexArray(null);
    this.last = 'drawing the frame';
  }
  /** The ground mesh, only the columns the view's wedge holds (at 60° about a sixth of them, at 5° a few): the vertices behind the eye are never run */
  private drawMesh(what: string): void {
    const gl = this.gl;
    const w = wedge({
      eye: [this.eye[0], 0, this.eye[1]],
      fwd: this.basis.fwd,
      right: this.basis.right,
      up: this.basis.up,
      tn: Math.tan(this.fov / 2),
      aspect: this.canvas.width / Math.max(1, this.canvas.height),
    });
    gl.bindVertexArray(this.mesh.vao);
    const columns = [...meshColumns(w)];
    this.last = `${what} (${columns.length} column runs, ${columns.reduce((a, [, n]) => a + n, 0)} columns)`; // before the draws that may hang the GPU
    for (const [first, n] of columns)
      gl.drawElements(gl.TRIANGLES, n * COLUMN_INDICES, gl.UNSIGNED_INT, first * COLUMN_INDICES * 4);
  }
  private loc(p: Prog, name: string): WebGLUniformLocation | null {
    let at = this.uniformAt.get(p.program);
    if (!at) {
      at = new Map();
      this.uniformAt.set(p.program, at);
    }
    if (!at.has(name)) at.set(name, this.gl.getUniformLocation(p.program, name));
    return at.get(name) ?? null;
  }
  /** The rocks sorted into mesh depths by their distance from the eye (a rock's depth is fixed by the footprint at the most zoom). */
  private classifyRocks(): void {
    const gl = this.gl;
    const by: number[][] = this.rockMeshes.map(() => []);
    this.rocks.forEach((r, i) => {
      (by[rockDepth(r, this.eye)] as number[]).push(i);
    });
    this.rockMeshes.forEach((m, d) => {
      const ids = Int32Array.from(by[d] as number[]);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, ids, gl.DYNAMIC_DRAW);
      gpuHold('other', m.inst, ids.byteLength);
      m.n = ids.length;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  private drawRocks(): void {
    const gl = this.gl;
    if (!this.rockProg) return;
    this.textures.use(this.rockProg);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    for (const m of this.rockMeshes) {
      if (m.n === 0) continue;
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, m.n);
    }
    gl.bindVertexArray(null);
  }
  /** Forget the listed blades and every block of the pool (the place or the program changed). */
  private resetGrass(): void {
    this.grassKey = '';
    this.bladePool.reset();
  }
  /** radians a pixel spans at the place's tightest zoom (as pxDetail, at finestFov) */
  private finestPx(): number {
    return (2 * Math.tan(this.finestFov / 2)) / Math.max(1, this.canvas.height * this.detailScale);
  }
  /** The blades' cells, listed for the view, and the blocks of rows the table has not yet got baked: rings of world cells, each blade the same blade at every zoom (its cell and number are the
   * world's); the view's wedge bounds the cells drawn. A subcell's block of rows is made the first time a view lists it and kept while the place lasts (a later view that asks more slots makes a
   * bigger one), so a turn or a zoom bakes only what it newly shows, and every frame's blades read their rows (the wind is the draw's). Before the frame's own pass: it draws into the table. */
  private listGrass(): void {
    const gl = this.gl;
    const t00 = performance.now();
    const bake = this.bladeBakeProg;
    if (!bake || !this.grassProg || !this.meadow) return;
    const px = this.pxDetail();
    const [ex, ez] = this.eye;
    const key = `${this.viewKey()} ${this.cells.size}`;
    if (key === this.grassKey) return;
    this.grassKey = key;
    const fine = this.finestPx();
    if (Math.abs(fine - this.poolPx) > 1e-9 * fine) {
      this.bladePool.reset(); // the rows were read at another footprint
      this.poolPx = fine;
    }
    this.last = 'listing the blades';
    const w = wedge({
      eye: [ex, 0, ez],
      fwd: this.basis.fwd,
      right: this.basis.right,
      up: this.basis.up,
      tn: Math.tan(this.fov / 2),
      aspect: this.canvas.width / Math.max(1, this.canvas.height),
    });
    const R = GRASS_REACH;
    const lists: { k: number; near: number; far: number; before: number; cut: boolean; slots: number; ij: number[] }[] =
      [];
    let before = 0;
    for (const [k, ring] of RINGS.entries()) {
      const near = 0.8 * before;
      if (near >= R) break;
      const far = Math.min(ring.end, R);
      const groups = grassCells(
        [ex, this.ground + EYE_HEIGHT, ez],
        (i, j, cell) => this.cellFacts(i, j, cell),
        { fwd: this.basis.fwd, up: this.basis.up, tn: Math.tan(this.fov / 2) },
        w,
        near,
        far,
        CELL0 * 2 ** k,
        px,
      );
      // the most slots first: a ring's nearer cells have the more blades (nearest first again)
      for (const [slots, ij] of [...groups].sort((x, y) => y[0] - x[0]))
        lists.push({ k, near, far, before, cut: far < ring.end, slots, ij });
      before = ring.end;
    }
    // the blocks: each instance's (ring, i, j, subcell) has one; the pool full, earlier listings' blocks are evicted, least recently asked first; when this listing's own blocks, split
    // among the earlier ones' gaps, still leave no room, all are dropped and this listing's made again (said once)
    let deferred = 0;
    const lagging: number[] = [];
    const place = (): { draws: GrassDraw[]; all: number[]; fresh: number[]; baked: number } | null => {
      this.bladePool.begin();
      const draws: GrassDraw[] = [];
      const all: number[] = [];
      const fresh: number[] = [];
      let baked = 0;
      deferred = 0;
      lagging.length = 0;
      for (const l of lists) {
        const at = all.length / CELL_FLOATS;
        const cellsIn = l.ij.length / 4;
        const own: number[] = [];
        for (let c = 0; c < cellsIn; c++) {
          const i = l.ij[4 * c] as number;
          const j = l.ij[4 * c + 1] as number;
          const sub = l.ij[4 * c + 2] as number;
          const sine = l.ij[4 * c + 3] as number;
          const bkey = blockKey(l.k, i, j, sub);
          const blk = this.bladePool.block(bkey, l.slots);
          if (!blk) return null;
          if (blk.fresh && baked > 0 && baked + blk.size > BAKE_ROWS_PER_FRAME) {
            // over this frame's budget: not baked, not drawn (the volume stands in); the next frame lists the view again
            this.bladePool.discard(bkey);
            deferred++;
            const S = subdivisions(CELL0 * 2 ** l.k);
            lagging.push(unbakedIndex(l.k, i * S + (sub % S), j * S + Math.floor(sub / S)));
            continue;
          }
          all.push(i, j, sub, sine, blk.base);
          if (blk.fresh) {
            own.push(i, j, sub, sine, blk.base);
            baked += blk.size;
          }
        }
        draws.push({
          ...l,
          at,
          n: all.length / CELL_FLOATS - at,
          bakeAt: fresh.length / CELL_FLOATS,
          bakeN: own.length / CELL_FLOATS,
        });
        for (const v of own) fresh.push(v);
      }
      return { draws, all, fresh, baked };
    };
    let placed = place();
    if (!placed) {
      note(
        `the blade table's pool (${this.bladePool.capacity} rows) is full of this view's own blocks: they are dropped and the view's blades baked again`,
      );
      this.bladePool.reset();
      placed = place();
      if (!placed)
        throw new Error(`the view's blades need more than the blade table's ${this.bladePool.capacity} rows`);
    }
    const { draws, all, fresh } = placed;
    this.setUnbaked(lagging);
    gl.bindVertexArray(this.grassVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassCells);
    const drawn = all.length;
    const data = new Float32Array(drawn + fresh.length);
    data.set(all, 0);
    data.set(fresh, drawn);
    if (data.byteLength > this.grassCellsSize) {
      this.grassCellsSize = 2 * data.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, this.grassCellsSize, gl.DYNAMIC_DRAW);
      gpuHold('blade pool', this.grassCells, this.grassCellsSize);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    for (const d of draws) d.bakeAt += drawn / CELL_FLOATS;
    this.grassDraws = draws;
    this.grassCellCount = drawn / CELL_FLOATS;
    this.grassBaked = placed.baked;
    if (deferred > 0) this.grassKey = ''; // rows are still to bake: list again next frame (from the then view: an old view's remainder is never kept)
    this.grassWedge = w
      ? [Math.sin(0.5 * (w[0] + w[1])), -Math.cos(0.5 * (w[0] + w[1])), 0.5 * (w[1] - w[0])]
      : [0, 0, 4];
    if (placed.baked > 0) {
      this.last = 'baking the blade table';
      if (!this.bladeTable) {
        const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        if (POOL_ROWS > most || TABLE_W > most)
          throw new Error(`the blade table needs ${TABLE_W} x ${POOL_ROWS}; this GPU's textures hold ${most}`);
        const t = gl.createTexture();
        if (!t) throw new Error('could not create the blade table (context lost?)');
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, TABLE_W, POOL_ROWS, 0, gl.RG, gl.FLOAT, null);
        gpuHold('blade pool', t, texBytes('RG32F', TABLE_W, POOL_ROWS));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bladeFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        checkFramebuffer(gl, 'the blade table');
        this.bladeTable = t;
        this.textures.set('uBlades', t);
        checkError(gl, 'making the blade table');
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bladeFbo);
      gl.viewport(0, 0, TABLE_W, POOL_ROWS);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.textures.use(bake);
      gl.uniform1f(this.loc(bake, 'uTableRows'), POOL_ROWS);
      gl.uniform1f(this.loc(bake, 'uFinePx'), fine);
      for (const d of draws) {
        if (d.bakeN === 0) continue;
        this.grassUniforms(bake, d);
        this.pointAtCells(d.bakeAt);
        gl.drawArraysInstanced(gl.POINTS, 0, d.slots, d.bakeN);
      }
      checkError(gl, `baking the blade table (${placed.baked} rows)`);
    }
    gl.bindVertexArray(null);
    this.last = 'drawing the frame';
    this.noteBake(placed.baked, deferred, performance.now() - t00);
  }
  /** the subcells whose blades wait for their rows (the volume draws all of theirs): the table's texels set to these, the texture sent when they changed */
  private setUnbaked(now: number[]): void {
    if (now.length === 0 && this.unbakedSet.length === 0) return;
    for (const at of this.unbakedSet) this.unbaked[at] = 0;
    for (const at of now) this.unbaked[at] = 255;
    this.unbakedSet = [...new Set(now)];
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.unbakedTex as WebGLTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, UNBAKED_W, UNBAKED_W, gl.RED, gl.UNSIGNED_BYTE, this.unbaked);
    checkError(gl, 'sending the unbaked-subcell table');
  }
  /** the once-a-view line: rows baked, frames taken, the worst frame's CPU time */
  private noteBake(baked: number, deferred: number, ms: number): void {
    if (baked > 0 || this.bakeStat.frames > 0) {
      this.bakeStat.rows += baked;
      this.bakeStat.frames++;
      this.bakeStat.worst = Math.max(this.bakeStat.worst, ms);
      this.bladeRowsTotal += baked;
      // one line a view at rest, and never more than one a second: a turn lists the view every frame, its rows are added to the next line
      const now = performance.now();
      if (deferred === 0 && now - this.bakeNoted >= 1000) {
        const b = this.bakeStat;
        this.bakeNoted = now;
        note(
          `blade rows: ${b.rows} baked over ${b.frames} frames, worst frame ${b.worst.toFixed(1)} ms (CPU side of the listing and bake calls); the pool holds ${this.bladePool.used} of ${this.bladePool.capacity} rows`,
        );
        this.bakeStat = { rows: 0, frames: 0, worst: 0 };
      }
    }
  }
  private bakeStat = { rows: 0, frames: 0, worst: 0 };
  private bakeNoted = -1e9;
  /** rows baked since the scene began (the benchmark reads the difference) */
  bladeRowsTotal = 0;
  get bladePoolUsed(): number {
    return this.bladePool.used;
  }
  get bladePoolCapacity(): number {
    return this.bladePool.capacity;
  }
  /** the cells' attributes from the instance at in the buffer: aCell (the cell, the subcell, the sine) and aBase (its block's first row) */
  private pointAtCells(at: number): void {
    const gl = this.gl;
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, CELL_FLOATS * 4, at * CELL_FLOATS * 4);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, CELL_FLOATS * 4, at * CELL_FLOATS * 4 + 16);
  }
  /** what a draw of the blades says to the table's bake and to the blades alike: its ring and its band */
  private grassUniforms(p: Prog, d: GrassDraw): void {
    const gl = this.gl;
    const ring = RINGS[d.k] as { end: number; segs: number };
    const cell = CELL0 * 2 ** d.k;
    const last = d.k === RINGS.length - 1;
    const R = GRASS_REACH;
    gl.uniform1f(this.loc(p, 'uCell'), cell);
    gl.uniform1f(this.loc(p, 'uSegs'), ring.segs);
    gl.uniform1f(this.loc(p, 'uSub'), subdivisions(cell));
    gl.uniform3f(this.loc(p, 'uRing'), d.near, d.far, D0 * GRASS_DENSITY * cell * cell);
    // the blades go out over the ring's own last fifth, or (the ring the reach cuts) over the reach's last 40%: thinned by rank into the volume beneath, never cut at a line
    gl.uniform4f(
      this.loc(p, 'uBand'),
      d.near,
      d.before,
      d.cut ? 0.6 * R : last ? 0 : 0.8 * ring.end,
      d.cut ? R : last ? 0 : ring.end,
    );
  }
  /** The blades, each reading its row of the table listGrass baked. */
  private drawGrass(): void {
    const gl = this.gl;
    const p = this.grassProg;
    if (!p || !this.meadow || !this.bladeTable) return;
    this.textures.use(p);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(this.loc(p, 'uNoPixels'), this.off.has('blade pixels') ? 1 : 0);
    gl.uniform3f(this.loc(p, 'uWedge'), ...this.grassWedge);
    gl.bindVertexArray(this.grassVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassCells);
    this.grassSlots = 0;
    for (const d of this.grassDraws) {
      const ring = RINGS[d.k] as { end: number; segs: number };
      this.grassUniforms(p, d);
      this.pointAtCells(d.at);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, d.slots * (2 * ring.segs - 1) * 3, d.n);
      this.grassSlots += d.slots * d.n;
    }
    gl.bindVertexArray(null);
  }
  get meshSize(): string {
    return `${MESH_ROWS} x ${MESH_COLS}`;
  }
}

/** rows of the blade table baked in one frame: ~65k is under ~8 ms on the phone's measure (129 ms for 1.3M rows), so a view's rows arrive over frames, nearest first */
const BAKE_ROWS_PER_FRAME = 65536;

/** a subcell's name in the pool: its ring, the cell's world index and the subcell (the indices within 2^18 of zero, the subcell under 256, fewer than 16 rings) */
const blockKey = (k: number, i: number, j: number, sub: number): number => {
  const OFF = 262144;
  if (Math.abs(i) >= OFF || Math.abs(j) >= OFF || sub >= 256 || k >= 16)
    throw new Error(`blade cell ${k}/${i}/${j}/${sub} is out of the blade pool's key range`);
  return ((k * 2 * OFF + i + OFF) * 2 * OFF + j + OFF) * 256 + sub;
};
