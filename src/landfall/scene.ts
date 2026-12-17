// The spine: one field, baked into the eye grid's store, tailed in the fragment, drawn as one log-polar mesh under a sky.
// Two caches count their work: programs by the shape hash, bakes by the value hash (plus the eye). Changing a constant is a bake
// miss and a program hit.

import { AIRBORNE_POINTS, airborneProgram } from './airborne.ts';
import { barkProgram, makeBark } from './bark.ts';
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
  withoutBalls,
} from './field.ts';
import type { Matter, World } from './form/eval.ts';
import {
  checkError,
  checkFramebuffer,
  compileMs,
  FrameBlock,
  finishProgram,
  lookAlong,
  mul,
  type Prog,
  perspective,
  program,
  programDone,
  type Started,
  startProgram,
  Textures,
} from './gl.ts';
import { gpuFree, gpuHold, texBytes } from './gpumem.ts';
import {
  type CellParts,
  CRAG_SPLIT,
  CRAGS_WIDE,
  cragCells,
  cragTriangles,
  DU,
  MESH_COLS,
  MESH_ROWS,
  meshColumns,
  NT,
  NU,
  partCells,
  R0,
} from './grid.ts';
import { hash3, STREAM, streamSalt } from './hash.ts';
import { LOADING_GOES, type LoadingPicture, loadingProgram } from './loading.ts';
import { info, note, problem } from './log.ts';
import { landSeenProgram, MIRROR, makeMirror, mirrorProgram, mirrorStands } from './mirror.ts';
import {
  BLADE_LIGHT,
  bladeBakeProgram,
  bladeReach,
  CELL0,
  type CellFacts,
  D0,
  FLOWER_CORNERS,
  FLOWER_SHARE,
  FLOWERS,
  flowerProgram,
  GRASS_DENSITY,
  GRASS_REACH,
  type GrassGroup,
  grassCells,
  grassProgram,
  HEAD_CORNERS,
  HEAD_EVERY,
  HEAD_LONG,
  icosphere,
  MAX_DEPTH,
  MEADOW,
  MEADOW_BEND,
  meadowCoverProgram,
  PART_FLOATS,
  RINGS,
  type Ring,
  ROCKS_WIDE,
  type Rock,
  rockConstants,
  rockDepth,
  rockFormProgram,
  rockProgram,
  SEED_STALK,
  subdivisions,
  TABLE_W,
  TILE_PX,
  TILES,
  tileProgram,
  VOLUME,
  wedge,
} from './populations.ts';
import * as shaders from './shaders.ts';
import { ShadowMap } from './shadow.ts';
import { made } from './sky/gl.ts';
import { DEFAULT_MOON_MAGNIFICATION, sunShape } from './sky/sky/celestial.ts';
import { createSky } from './sky/sky.ts';
import { lightAt } from './sky/sun.ts';
import { airOf } from './sky/weather.ts';
import { NO_STONES, placeStones, STONES, Stones, stonesProgram } from './stones.ts';
import {
  GP_ANGLES_DEG,
  GP_LAYERS,
  GP_S0,
  GP_SCALES,
  GP_SIZE,
  GROUND_LAYER,
  groundPictureProgram,
  PIC_H,
  PIC_LAYERS,
  PIC_W,
  PLACE_W,
  pictureProgram,
  placeProgram,
  RING_MAX,
  rings,
  STRIP_OVERLAP,
  stripCount,
  stripProgram,
  stripsSeen,
} from './strips.ts';
import { step } from './trail.ts';
import { type Hidden, type Plant, type Standing, TREES_GROW, Trees, treePictureProgram, treeProgram } from './trees.ts';
import { standingProgram, strokeConstants, swellProgram, swellRow, WATERS, waterProgram } from './waters.ts';
import { Waves } from './waves.ts';
import { gustRows, windRow } from './wind.ts';

/** the eye's height above the ground, metres: the one value (the scene's `groundAtEye` is the ground's height under the eye, not this) */
const EYE_HEIGHT = 1.7;
// the weather is the old v8's own (fair-weather cumulus, enough that a shadow crosses the meadow every minute or two, a light wind, 300 km of sight) until the scene text carries it
// the wind blows at the speed whose windCurve is 0.3 (the meadow's lean), from 81.5 degrees (north -z, east +x),
// its gusts swinging 75% of the mean
const WEATHER = {
  clouds: { cumulus: 0.28 },
  windSpeed: 33 * 0.3 ** 1.25,
  windFrom: 81.5,
  windGust: 0.75,
  visibility: 300,
};
/** the sun looks as large as the moon (Shawn, 2026-12-15) */
const SKY = { weather: WEATHER, magnification: { sun: DEFAULT_MOON_MAGNIFICATION } };
// the world's number: the wind's and the water's noise are streams of it (hash.ts). One number, here for now; the language backlog's "one world" moves it into the scene text.
const WORLD_NUMBER = 1;
const TREE_LINE = 1386; // metres over the sea: no population's tree grows higher (the V8 world's own rule; Form has no word for it)
/** the deepest water a reed stands in, metres */
const REED_DEPTH = 0.5;
/** and how far over the water the ground may be that it stands on */
const REED_OVER = 0.25;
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
const HORIZON_STEP = 2; // metres between its samples outward, as far as the grass goes
const HORIZON_FAR = 1.01; // past it, each so many times as far as the one before, out to the hills with trees on them
const HORIZON_NEAR = Math.ceil(GRASS_REACH / HORIZON_STEP);
/** how far out each of its samples is taken */
const HORIZON_AT = Array.from({ length: HORIZON_NEAR + 140 }, (_, k) =>
  k < HORIZON_NEAR ? (k + 1) * HORIZON_STEP : GRASS_REACH * HORIZON_FAR ** (k + 1 - HORIZON_NEAR),
);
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
/** a draw of the blades, or of the points that bake their rows: n instances from at in the buffer, each running slots, of ring k */
interface GrassDraw {
  k: number;
  parts: number; // of a subcell's 4 or 16 parts, one an instance; 1: whole
  slots: number;
  at: number;
  n: number;
}
/** the blade table's pool: 4M rows (TABLE_W wide, POOL_ROWS tall) */
const POOL_ROWS = 1024;
const CELL_FLOATS = 6; // a listed instance: aCell (4), then the first row of its block, then which part of its subcell
/** what grows: each has one growth */
export type Plants = 'trees' | 'grass' | 'flowers';
/** seconds from nothing to full grown, and back */
const GROWS: Record<Plants, number> = { trees: TREES_GROW, grass: 7, flowers: 8 };
const PLANTS = Object.keys(GROWS) as Plants[];
/** the parts of a frame the benchmark can leave out, to time each: the blades' pixels alone (their vertices still run, each blade drawn with no width) */
export type FramePart =
  | 'blades'
  | 'rocks'
  | 'crags'
  | 'trees'
  | 'volume'
  | 'grass pictures'
  | 'cloud shadows'
  | 'night';
interface Source {
  name: string;
  key: string;
  far?: boolean;
  make: () => { vs: string; fs: string };
}
/** the river and the sea lie farther from the eye than this (m): short of it the world is whole without its water */
const NEAR_READY = 30;
/** where the opening fog's clearing waits for the water to be made (s): the ground at NEAR_READY is just showing */
const FOG_WAITS = 3;
/** and its pace: so many of clearingAt's seconds a second */
const FOG_PACE = 1.2;
export class Spine {
  /** ms spent giving a field its ground at the eye (the CPU body) and baking its stores, since last read (the page's drag numbers) */
  readonly lap = { eye: 0, store: 0 };
  // Keep the whole plan, including programs used only when an edit rebuilds a store.
  readonly programs = new Cache<Prog>(
    'programs',
    64,
    (p) => {
      this.uniformAt.delete(p.program);
      p.gl.deleteProgram(p.program);
    },
    (p, key) => this.plan.get(p.label)?.key === key,
  );
  readonly bakes: Cache<WebGLTexture>;
  private readonly frame: FrameBlock;
  private readonly textures: Textures;
  private readonly shadows: ShadowMap;
  private readonly sky: ReturnType<typeof createSky>;
  private light = {
    dir: [0, 1, 0],
    sun: [1, 1, 1],
    exposure: 1,
    beta: 0,
    cover: 0,
    wind: 0,
    rain: 0,
    sunVis: 1,
    glow: [0, 0, 0] as [number, number, number],
    night: 0,
  };
  /** the clouds' shadow map this frame: each layer's centre and side, and how much it counts (sky.shadow fills it) */
  private readonly clouds = [0, 0, 0];
  private readonly fbo: WebGLFramebuffer;
  private readonly mesh: { vao: WebGLVertexArrayObject; indices: WebGLBuffer };
  private parts: CellParts | undefined; // the mesh's cells, the dry then the wet (parted with the stores)
  private readonly constants: WebGLTexture;
  private constantsSize = [0, 0] as [number, number];
  private lowered: Lowered | undefined;
  private where: Lowered | undefined; // the meadow's `where`, lowered as W beside the ground's field
  private meadow: World['meadow'];
  private rocks: Rock[] = [];
  private populationK: number[] = []; // after the matter: meadow, rocks, whitewater
  private standAt: [number, number] = [0, 0]; // the rocks' first constant and their count
  private rockKey = '';
  private whitewaterAt: [number, number] = [0, 0];
  private whitewaterKey = '';
  private readonly trees: Trees;
  private treeProg: Prog | undefined;
  private woodKey = ''; // the plants as the scene writes them
  private mirroredTrees = -1; // the growth of the trees the water last had
  private picturedKey = ''; // the trees the water has pictures of
  private matterKey = '';
  private noTilesTex: WebGLTexture | undefined;
  private noMeadow: WebGLTexture | undefined; // the cover store of a world with no meadow: all zero
  private groundStoreKey = '';
  private waterStoreKey = '';
  private meshKey = '';
  private standingKey = '';
  /** the ground store read back once for the world and eye: the look's measuring reads the ground from it (the field's CPU body costs 24 ms a place) */
  private groundStore: Float32Array | undefined;
  private waterStore: Float32Array | undefined;
  private readonly stones: Stones;
  private stonesProg: Prog | undefined;
  private stonesKey = '';
  private grassProg: Prog | undefined;
  private flowerProg: Prog | undefined;
  private airborneProg: Prog | undefined;
  /** the blade table (populations.ts): a pool of blocks of rows, one a listed subcell, baked when a view first lists it and kept while the place lasts */
  private bladeBakeProg: Prog | undefined;
  private bladeTable: WebGLTexture | undefined;
  private readonly bladeFbo: WebGLFramebuffer;
  private readonly bladePool = new BladePool(TABLE_W * POOL_ROWS);
  /** the finest footprint the pool was baked at: a new one (the canvas or the detail changed) bakes the place again */
  private poolPx = 0;
  /** the last listing's wedge (draw's uWedge) */
  private grassWedge: [number, number, number, number] = [0, 0, 4, 2];
  /** rows the last listing baked (the blocks no earlier view had made) */
  grassBaked = 0;
  /** the costliest blade listing since it was last read (main's bench line): ms by part, and the GL calls of its bake */
  grassCost: {
    total: number;
    list: number;
    pool: number;
    upload: number;
    bake: number;
    other: number;
    draws: number;
    calls: number;
    rows: number;
  } | null = null;
  /** the tightest zoom the view allows (radians, vertical): the footprint the blades' ground and cover are read at, so a baked row is right at every zoom */
  finestFov = (5 * Math.PI) / 180;
  private rockProg: Prog | undefined;
  private readonly rockMeshes: {
    vao: WebGLVertexArrayObject;
    inst: WebGLBuffer;
    count: number;
    corners: number;
    n: number;
  }[] = [];
  private crags: { vao: WebGLVertexArrayObject; start: Uint32Array } | undefined;
  private cragKey = '';
  private rockCorners = 0; // all the rocks' together: the rows of their baked forms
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
      (cx * nx + (h - ey) * 2 * e + cz * nz) /
        (Math.sqrt(nx * nx + 4 * e * e + nz * nz) * Math.sqrt(cx * cx + (h - ey) * (h - ey) + cz * cz)),
    );
    const top = h + 1 + Math.abs(nx) + Math.abs(nz);
    const facts = { h, nx, nz, sine, hidden: this.hidden(cx, cz, Math.sqrt(cx * cx + cz * cz), 0.75 * cell, top) };
    byCell.set(key, facts);
    return facts;
  }
  grassCellCount = 0;
  private basis = { fwd: [1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] };
  private readonly uniformAt = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>(); // by program object, so a label can never find another's
  private matterK: number[] = []; // the ground's matter, then the river's, packed after the field's constants (see packMatter)
  private riverMatter: World['river'];
  private riverAt = -1; // the index of the river's matter in the constants, or -1
  private world:
    | Pick<World, 'plants' | 'populations' | 'sea' | 'ocean' | 'air' | 'horizon' | 'zenith' | 'whitewater'>
    | undefined;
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
  private plan = new Map<string, Source>(); // the programs of the world now, by name
  private readonly started = new Map<string, Started>(); // those begun and not yet asked for, by their cache key
  private opening: Generator<'more' | 'waiting'> | undefined; // the steps left of a world opened in steps
  /** how far from the eye the world is ready to be drawn (m): 0 nothing, at first; without end when all of it is */
  reach = 0;
  private clearing = 1.5; // how far the opening fog's clearing has come (s, as clearingAt counts); no end: it is gone
  private fogFrom = [0, 0, 0, 0]; // the loading screen's colour, which the fog begins in
  private loading: (LoadingPicture & { texture: WebGLTexture }) | undefined; // the page's loading words, going
  private fogAge = 0; // seconds it has been seen
  /** how far the plants are grown, 0 (none above the ground) to 1 (full grown), and where that is going */
  private readonly growth: Record<Plants, number> = { trees: 1, grass: 1, flowers: 1 };
  private readonly growing: Record<Plants, number> = { trees: 1, grass: 1, flowers: 1 };
  private mirrored = ''; // the meadow's growth the water's mirror was made at
  private lifting = 0; // how fast the clearing moves now
  private liftedAt = 0;
  private groundProg: Prog | undefined;
  private waterProg: Prog | undefined; // the ground's, for the cells that hold water
  /** the ground's fixed work for the view (shaders.groundCache): four textures a texel a pixel and their depth, made when groundKey changes */
  private groundCacheProg: Prog | undefined;
  private readonly groundFbo: WebGLFramebuffer;
  /** the meadow's volume at half size (shaders.groundVolume): colour and depth textures and a depth of their own, drawn each frame */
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
  private readonly waves: Waves;
  /** the undergrowth drawn as pictures (strips.ts), or (false, or the part 'grass pictures' left out) as the marched volume it replaced: kept to compare the two */
  pictures = true as boolean;
  private get drawsPictures(): boolean {
    return this.pictures && !this.off.has('grass pictures');
  }
  private counting = false as boolean;
  private stripVao: WebGLVertexArrayObject | null = null;
  private stripList: WebGLBuffer | null = null;
  private stripKey = '';
  private stripsListed = 0;
  private tableFull = false as boolean; // said once
  private stripProg: Prog | undefined;
  private placeProg: Prog | undefined;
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
    this.shadows = new ShadowMap(gl, this.textures);
    this.waves = new Waves(gl);
    this.textures.set('uWaves', this.waves.texture);
    this.bakes = new Cache<WebGLTexture>(
      'bakes',
      12,
      (t) => {
        gpuFree(t);
        gl.deleteTexture(t);
      },
      (t) => this.textures.holds(t),
    );
    // the sky is Terrain's library as it is: the cube, the ambient light and the clouds it draws, until the page says what moment it is (setWhen)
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
      sky: SKY,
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
    gl.bindVertexArray(null);
    this.mesh = { vao, indices: ib };
    const gv = gl.createVertexArray();
    const gb = gl.createBuffer();
    if (!gv || !gb) throw new Error('could not create GL objects (context lost?)');
    gl.bindVertexArray(gv);
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribDivisor(2, 1);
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
      gl.vertexAttribIPointer(1, 2, gl.INT, 0, 0);
      gl.vertexAttribDivisor(1, 1);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      this.rockMeshes.push({ vao: rv, inst, count: ico.tris.length, corners: ico.dirs.length / 3, n: 0 });
    }
    this.trees = new Trees(gl);
    this.stones = new Stones(gl);
    this.textures.set('uConstants', constants);
    checkError(gl, 'setting up the spine');
  }

  // ---- hooks for the page's interface (round 8): the time, the ground under a place, the eye, the sky's bodies ----
  private relight(): void {
    const l = lightAt(this.sky.current);
    const air = airOf(this.sky.current);
    this.light = {
      dir: l.dir,
      sun: l.sun,
      exposure: l.exposure,
      glow: l.glow,
      night: l.night,
      beta: air.beta,
      cover: air.cover,
      wind: air.wind,
      rain: air.rain,
      sunVis: air.sunVis,
    };
  }
  /** the hour (local mean solar time), the date and the latitude: the sky is made again and the light read from it */
  setWhen(hours: number, date: string, lat: number): void {
    this.sky.set({ sky: SKY, hours, date, lat });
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
  /** the horizon of nearer ground, per HORIZON_BINS directions and HORIZON_AT distances: [bin * steps + s] is the greatest tangent (height over the eye's, over distance) of the ground from 3 m out to short of distance s */
  private horizonOf(): Float32Array {
    if (this.horizon) return this.horizon;
    const t0 = performance.now();
    const steps = HORIZON_AT.length;
    const out = new Float32Array(HORIZON_BINS * steps);
    const ey = this.ground + EYE_HEIGHT;
    for (let b = 0; b < HORIZON_BINS; b++) {
      const a = ((b + 0.5) / HORIZON_BINS) * 2 * Math.PI;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let most = -Infinity;
      for (let k = 0; k < steps; k++) {
        out[b * steps + k] = most;
        const d = HORIZON_AT[k] as number;
        if (d < 3) continue;
        const tan = (this.storeHeight(this.eye[0] + dx * d, this.eye[1] + dz * d) - ey) / d;
        if (tan > most) most = tan;
      }
    }
    this.horizon = out;
    info(
      `the grass's horizon made: ${HORIZON_BINS} directions to ${(HORIZON_AT[steps - 1] as number).toFixed(0)} m, in ${(performance.now() - t0).toFixed(0)} ms`,
    );
    return out;
  }
  /** a cell hidden behind nearer ground: centred (dx, dz) from the eye at cd, half as wide as r, its grass no higher than top. Its highest tangent from the eye against the
   * horizon just before its nearest point, in every direction it spans, less a margin (the store is coarser than the ground drawn) */
  private hidden(dx: number, dz: number, cd: number, r: number, top: number): boolean {
    const h = this.horizonOf();
    const steps = h.length / HORIZON_BINS;
    const near = cd - r;
    const beyond = Math.floor(Math.log(near / GRASS_REACH) / Math.log(HORIZON_FAR));
    const k = Math.min(steps - 1, near < GRASS_REACH ? Math.floor(near / HORIZON_STEP) - 1 : HORIZON_NEAR - 1 + beyond);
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
  /** of a round thing standing at (x, z) from the eye, its top so far over the eye (trees.ts) */
  private readonly behindLand: Hidden = (x, z, reach, top) =>
    this.hidden(x, z, Math.hypot(x, z), reach, this.ground + EYE_HEIGHT + top);
  /** the ground's height under a place, quickly: the store the land is drawn from, or before its first bake the field's own (slow) body */
  groundAt(x: number, z: number): number {
    return this.groundStore ? this.storeHeight(x, z) : this.heightAt(x, z);
  }
  /** the ground's height at a place, bilinear over the read-back store nodes (log-polar about the eye, as the shaders read it) */
  private storeHeight(x: number, z: number): number {
    return this.storeValue(this.groundStore as Float32Array, x, z);
  }
  /** what a read-back store says at a place (its first channel) */
  private storeValue(s: Float32Array, x: number, z: number): number {
    const dx = x - this.eye[0];
    const dz = z - this.eye[1];
    const u = Math.log(1 + Math.sqrt(dx * dx + dz * dz) / R0);
    let th = Math.atan2(dz, dx);
    if (th < 0) th += 2 * Math.PI;
    const fx = Math.min(u / DU, NU - 1e-6);
    const fy = th / DU;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    const row = (NU + 1) * 4;
    const c0 = Math.min(i, NU) * 4;
    const c1 = Math.min(i + 1, NU) * 4;
    const r0 = (((j % NT) + NT) % NT) * row;
    const r1 = ((((j + 1) % NT) + NT) % NT) * row;
    return (
      ((s[r0 + c0] as number) * (1 - tx) + (s[r0 + c1] as number) * tx) * (1 - ty) +
      ((s[r1 + c0] as number) * (1 - tx) + (s[r1 + c1] as number) * tx) * ty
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

  /** A new world: its look goes to the frame block (no recompile, no re-bake), its ground height is the field.
   * inSteps: what it needs is made by `step`, a little a frame; else all of it now. */
  setWorld(w: World, inSteps = false): void {
    this.world = w;
    const ground = packMatter(w.matter);
    this.matterK = w.river ? [...ground, ...packMatter(w.river)] : ground;
    this.riverAt = w.river ? ground.length : -1;
    this.riverMatter = w.river;
    this.meadow = w.meadow;
    this.rocks = w.rocks.map((r) => ({ ...r, color: r.matter.color, roughness: r.matter.roughness }));
    this.woodKey = cyrb53(JSON.stringify([w.plants, w.populations]));
    this.setField(w.height, inSteps);
  }
  /** A new field: lowered, its program found by the shape hash, its constants uploaded, its store found by the value hash. */
  private setField(root: Node, inSteps: boolean): void {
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
    const strokes = this.world?.whitewater ?? [];
    const whitewaterK = strokes.flatMap(strokeConstants);
    this.whitewaterAt = [this.standAt[0] + rockK.length, strokes.length];
    this.whitewaterKey = cyrb53(whitewaterK.join(','));
    this.populationK = [...whereK, ...rockK, ...whitewaterK];
    this.rockKey = cyrb53(rockK.join(','));
    this.matterKey = cyrb53(this.matterK.join(','));
    this.classifyRocks();
    this.uploadConstants(this.allConstants(l));
    const t0 = performance.now();
    this.ground = evalField(root, this.eye);
    this.lap.eye += performance.now() - t0;
    this.opening = this.build(l, inSteps);
    if (inSteps) return;
    for (const _ of this.opening); // every step now
    this.opening = undefined;
  }
  /**
   * The world's programs and stores, in steps, so that a page can draw between them: every program is started at once
   * (the browser compiles them side by side), then what stands near the eye is made, then the water and what it
   * mirrors, which lie farther off. `reach` says how far the world is ready. inSteps: 'waiting' is given while the
   * browser still compiles; without it, the programs are waited for.
   */
  private *build(l: Lowered, inSteps: boolean): Generator<'more' | 'waiting'> {
    const t0 = performance.now();
    this.plan = new Map(this.sources(l).map((s) => [s.name, s]));
    if (this.plan.size > this.programs.capacity)
      note(`Keeping all ${this.plan.size} active programs beyond the cache limit of ${this.programs.capacity}`);
    for (const s of this.plan.values())
      if (!this.programs.has(s.key) && !this.started.has(s.key)) {
        const { vs, fs } = s.make();
        this.started.set(s.key, startProgram(this.gl, s.name, vs, fs));
      }
    const come = (far: boolean): boolean =>
      [...this.plan.values()].every((s) => {
        const at = this.started.get(s.key);
        return (s.far && !far) || !at || programDone(at);
      });
    const own = [this.waves.started, this.shadows.started, this.shadows.startedTrees];
    if (inSteps) {
      yield 'more';
      while (!(come(false) && own.every(programDone) && this.sky.ready)) yield 'waiting';
    }
    this.groundCacheProg = this.need('ground cache');
    this.volumeProg = this.need('ground volume');
    this.stripProg = this.need('strips');
    this.placeProg = this.need('strip placement');
    this.groundProg = this.need('ground');
    this.bladeBakeProg = this.where ? this.need('blade table') : undefined;
    this.grassProg = this.where ? this.need('grass') : undefined;
    this.flowerProg = this.where ? this.need('flowers') : undefined;
    this.airborneProg = this.where ? this.need('airborne') : undefined;
    this.rockProg = this.rocks.length ? this.need('rocks') : undefined;
    if (this.rockProg) this.need('rock forms');
    this.treeProg = this.need('trees');
    this.stonesProg = this.need('stones');
    this.resetGrass(); // a new program reads a new table
    yield* this.nearStores(l);
    if (inSteps) {
      // each part drawn once, unseen, before the first frame that is: a program's first draw waits on the GPU again
      const held: FramePart[] = ['volume', 'blades', 'rocks', 'trees'].filter(
        (x): x is FramePart => !this.off.has(x as FramePart),
      );
      for (const x of held) this.off.add(x);
      this.draw();
      yield 'more';
      for (const x of held) {
        this.off.delete(x);
        this.draw();
        yield 'more';
      }
    }
    this.reach = Math.max(this.reach, NEAR_READY);
    if (inSteps) while (!come(true)) yield 'waiting';
    yield* this.farStores(l);
    this.waterProg = this.need('water and its banks');
    this.reach = Number.POSITIVE_INFINITY;
    this.lap.store += performance.now() - t0;
    info(
      `field shape ${l.shape.slice(0, 6)} value ${l.value.slice(0, 6)}: ${this.counters()}; ` +
        `${compileMs.toFixed(0)} ms waiting for compiles`,
    );
  }
  /** the opening's next steps, for about so many ms: call it once a frame until `reach` has no end */
  step(ms: number): void {
    const t0 = performance.now();
    while (this.opening && performance.now() - t0 < ms) {
      const at = this.opening.next();
      if (at.done) this.opening = undefined;
      else if (at.value === 'waiting') return;
    }
  }
  /** Every program this world is drawn with. far: only the water, and what it mirrors, needs it. */
  private sources(l: Lowered): Source[] {
    const w = this.where;
    const all: (Source | false)[] = [
      ...l.passes.map((p) => ({
        name: `pass${p.id}`,
        key: `pass:${l.shape}:${p.id}`,
        make: () => (p.course === undefined ? shaders.pass(p.id, p.glsl) : shaders.levels(p.id, p.glsl)),
      })),
      { name: 'store', key: `bake:${l.shape}`, make: () => shaders.bake(l) },
      { name: 'water', key: `water:${l.shape}`, make: () => waterProgram(l) },
      { name: 'shade', key: 'shade', make: () => shaders.shade() },
      { name: 'crags', key: 'crags', make: () => shaders.crags() },
      { name: 'rockcover', key: 'rockcover', make: () => shaders.rockCover() },
      { name: 'ground depth', key: `grounddepth:${l.shape}`, make: () => shaders.groundDepth(l) },
      {
        name: 'ground cache',
        key: `groundcache:${l.shape}`,
        make: () => shaders.groundCache(l, MEADOW_BEND + MEADOW),
      },
      {
        name: 'ground volume',
        key: `volume:${l.shape}`,
        make: () =>
          shaders.groundVolume(MEADOW_BEND + MEADOW + FLOWERS + BLADE_LIGHT + VOLUME + STRIP_OVERLAP + GROUND_LAYER),
      },
      { name: 'strips', key: `strips:${l.shape}`, make: () => stripProgram(l) },
      { name: 'strip placement', key: `place:${l.shape}`, make: () => placeProgram(l) },
      { name: 'ground', key: `ground:${l.shape}`, make: () => shaders.ground(l, STONES) },
      this.rocks.length > 0 && { name: 'rocks', key: 'rocks', make: () => rockProgram() },
      this.rocks.length > 0 && { name: 'rock forms', key: `rockforms:${l.shape}`, make: () => rockFormProgram(l) },
      { name: 'trees', key: 'trees', make: treeProgram },
      { name: 'bark', key: 'bark', make: barkProgram },
      { name: 'tree pictures', key: 'treepictures', make: treePictureProgram },
      { name: 'stones', key: 'stones', make: stonesProgram },
      w && { name: 'meadowcover', key: `meadowcover:${l.shape}:${w.shape}`, make: () => meadowCoverProgram(l, w) },
      w && { name: 'blade table', key: `bladebake:${l.shape}:${w.shape}`, make: () => bladeBakeProgram(l, w, STONES) },
      w && { name: 'grass', key: 'grass', make: () => grassProgram() },
      w && { name: 'flowers', key: 'flowers', make: () => flowerProgram() },
      w && { name: 'airborne', key: 'airborne', make: airborneProgram },
      w && { name: 'bladetile', key: 'bladetile', make: () => tileProgram() },
      w && { name: 'pictures', key: 'pictures', make: () => pictureProgram() },
      w && { name: 'ground pictures', key: 'groundpictures', make: () => groundPictureProgram() },
      { name: 'the opening fog', key: 'fog', make: () => shaders.fog() },
      { name: 'loading', key: 'loading', make: loadingProgram },
      { name: 'the swell', key: 'swell', far: true, make: swellProgram },
      { name: 'the standing waves', key: 'standing', far: true, make: standingProgram },
      { name: 'land seen', key: 'land seen', far: true, make: () => landSeenProgram(MEADOW + FLOWERS) },
      { name: 'water mirror', key: 'water mirror', far: true, make: mirrorProgram },
      {
        name: 'water and its banks',
        key: `water's ground:${l.shape}`,
        far: true,
        make: () => shaders.ground(l, NO_STONES, { waters: WATERS, mirror: MIRROR }),
      },
    ].map((x) => x || false);
    return all.filter((x) => x !== false);
  }
  /** one of `sources`, by its name: waited for if it is still compiling */
  private need(name: string): Prog {
    const s = this.plan.get(name);
    if (!s) throw new Error(`this world has no program "${name}"`);
    return this.programs.get(s.key, () => {
      const at = this.started.get(s.key);
      this.started.delete(s.key);
      if (at) return finishProgram(at);
      const { vs, fs } = s.make();
      return program(this.gl, s.name, vs, fs);
    });
  }
  setEye(x: number, z: number): void {
    this.eye = [x, z];
    this.classifyRocks();
    if (this.root) {
      this.ground = evalField(this.root, this.eye);
      const l = this.lowered;
      if (!l) throw new Error('no field set');
      for (const _ of this.nearStores(l)); // every step now
      for (const _ of this.farStores(l));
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

  /** The stores for this value and eye, a step each: baked on a miss, reused on a hit. Here what the near ground needs */
  private *nearStores(l: Lowered): Generator<'more'> {
    const eye = this.eye.join(',');
    // the passes first, each into a texture of its own (a pass reads the ones before it); then the store, which reads them all
    for (const p of l.passes) {
      const prog = this.need(`pass${p.id}`);
      const course = p.course;
      this.textures.set(
        course === undefined ? `uPass${p.id}` : `uLevel${p.id}`,
        this.bakes.get(`pass${p.id}:${p.value}|${eye}`, () =>
          this.bake(prog, `pass ${p.id}`, course === undefined ? undefined : [course, 1]),
        ),
      );
      yield 'more';
    }
    const store = this.bakes.get(`${l.value}|${eye}`, () => this.bake(this.need('store'), 'store'));
    this.textures.set('uStore', store);
    yield 'more';
    const water = this.need('water');
    const waterStoreKey = `${l.water}|${eye}`;
    const wat = this.bakes.get(`water:${waterStoreKey}|${this.whitewaterKey}`, () =>
      this.bake(water, 'water', undefined, false, true),
    );
    this.textures.set('uWater', wat);
    yield 'more';
    // The CPU only reads the height and water level. Painted foam is a separate channel of the water texture.
    if (waterStoreKey !== this.waterStoreKey) {
      this.last = 'reading the water level back';
      this.waterStore = this.readBack(wat);
      this.waterStoreKey = waterStoreKey;
    }
    const groundStoreKey = `${l.value}|${eye}`;
    if (groundStoreKey !== this.groundStoreKey) {
      this.last = 'reading the ground heights back';
      this.groundStore = this.readBack(store);
      this.horizon = undefined; // made again for this store on the next frame with blades
      this.cells.clear(); // and the cells' facts with it
      this.resetGrass(); // and the listed blades and their rows: the ground they stand on has changed
      this.groundStoreKey = groundStoreKey;
    }
    const ground = this.groundStore;
    const level = this.waterStore;
    if (!ground || !level) throw new Error('the ground and water stores have not been read back');
    const meshKey = `${groundStoreKey}|${waterStoreKey}|${this.sea}`;
    if (meshKey !== this.meshKey) {
      this.partMesh(ground, level);
      this.meshKey = meshKey;
    }
    const standingKey = `${meshKey}|${this.woodKey}`;
    if (standingKey !== this.standingKey) {
      yield* this.plantTrees(level);
      this.standingKey = standingKey;
    }
    yield 'more';
    const shade = this.need('shade');
    this.textures.set(
      'uShade',
      this.bakes.get(`shade:${l.value}|${eye}`, () => this.bake(shade, 'shade', undefined, true)),
    );
    yield 'more';
    this.makeCrags(l);
    // the rocks' coverage store: its own bake, keyed by the rocks and the eye, so moving a rock never re-bakes the ground
    yield 'more';
    const cover = this.need('rockcover');
    this.textures.set(
      'uRockCover',
      this.bakes.get(`rocks:${this.rockKey}|${eye}`, () => this.bake(cover, 'rock coverage', undefined, true)),
    );
    if (this.rocks.length) {
      yield 'more';
      this.textures.set('uRockForms', this.ensureRockForms(l));
    }
    // the meadow's cover store: the share of each node's ground that is meadow, per place (it reads the store, the water, the slope and the rocks' mask)
    const where = this.where;
    if (where) {
      yield 'more';
      const mcover = this.need('meadowcover');
      this.textures.set(
        'uMeadow',
        this.bakes.get(this.meadowCoverKey(), () => this.bake(mcover, 'meadow cover', undefined, true)),
      );
      yield 'more';
      this.ensureBladeTiles();
      yield 'more';
      this.ensurePictures();
      yield 'more';
      this.ensureGroundPictures();
      yield 'more';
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
      this.textures.set('uGP', this.noTiles());
    }
    this.layStones();
  }
  private meadowCoverKey(): string {
    return `meadow:${this.meadow?.number}|${this.where?.value}|${this.standingKey}|${this.matterKey}|${this.rockKey}`;
  }
  /** The small stones on the bare ground near the eye: laid once for the place, after the meadow's cover says where it is bare. */
  private layStones(): void {
    const key = this.meadowCoverKey();
    if (key === this.stonesKey) return;
    const t0 = performance.now();
    this.last = 'laying the stones';
    const water = this.waterStore;
    const cover = this.where && this.meadow ? this.readBack(this.textures.get('uMeadow')) : undefined;
    if (!water) throw new Error('stones: the water has not been read back');
    const laid = placeStones(
      this.eye,
      {
        height: (x, z) => this.storeHeight(x, z),
        water: (x, z) => this.storeValue(water, x, z),
        meadow: (x, z) => (cover ? this.storeValue(cover, x, z) : 1),
      },
      this.rocks,
      this.sea,
      this.meadow?.number ?? 0,
    );
    if (!cover) laid.stones.length = 0; // a land without a meadow is drawn by its matter alone, with no bare ground
    this.stones.lay(laid, this.eye, this.textures);
    this.stonesKey = key;
    this.resetGrass(); // no blade stands where a stone lies
    info(`laid ${laid.stones.length} small stones: ${(performance.now() - t0).toFixed(0)} ms`);
  }
  /** The scene's plants, each on the ground as drawn: its own where it writes them, a population's where the land is dry and not too steep. */
  private *plantTrees(water: Float32Array): Generator<'more'> {
    const w = this.world;
    if (!w) throw new Error('trees: no world set');
    this.last = 'growing the trees';
    const level = (x: number, z: number): number => {
      const [dx, dz] = [x - this.eye[0], z - this.eye[1]];
      const i = Math.min(NU, Math.round(Math.log(1 + Math.hypot(dx, dz) / R0) / DU));
      const j = ((Math.round(Math.atan2(dz, dx) / DU) % NT) + NT) % NT;
      return Math.max(this.sea, water[(j * (NU + 1) + i) * 4] as number);
    };
    const stands = ({ x, z, ...p }: Plant): boolean => {
      const s = Math.max(1, 0.02 * Math.hypot(x - this.eye[0], z - this.eye[1])); // (a texel of the store or so)
      const steep = Math.hypot(
        this.storeHeight(x + s, z) - this.storeHeight(x - s, z),
        this.storeHeight(x, z + s) - this.storeHeight(x, z - s),
      );
      const h = this.storeHeight(x, z);
      if (steep >= 2 * s) return false; // (45 degrees)
      const over = h - level(x, z);
      if (p.kind === 'reed') return over > -REED_DEPTH && over < REED_OVER;
      return p.kind === 'tree' ? over > 0.5 && h < this.sea + TREE_LINE : over > 0.1;
    };
    const up = this.ground + EYE_HEIGHT;
    const rise = (t: Plant, dx: number, dz: number): number =>
      this.storeHeight(t.x + dx, t.z + dz) - this.storeHeight(t.x - dx, t.z - dz);
    // (a reed in the water is drawn from its surface up: the water is drawn first, so what is under it would lie over it)
    const footOf = (t: Plant): number =>
      t.kind === 'reed' ? Math.max(this.storeHeight(t.x, t.z), level(t.x, t.z) - 0.04) : this.storeHeight(t.x, t.z);
    const standing = (t: Plant): Standing => ({
      ...t,
      slope: [rise(t, 1, 0) / 2, rise(t, 0, 1) / 2],
      foot: [t.x - this.eye[0], footOf(t) - up, t.z - this.eye[1]],
    });
    const grown = w.populations.map((p) => p.plants.filter(stands));
    const sunk = w.plants.filter((t) => t.kind === 'reed' && this.storeHeight(t.x, t.z) < level(t.x, t.z) - REED_DEPTH);
    if (sunk.length)
      note(
        `${sunk.length} reeds written one by one stand in more than ${REED_DEPTH} m of water: drawn from its surface up`,
      );
    this.textures.set(
      'uBark',
      this.bakes.get('bark', () => makeBark(this.gl, this.need('bark'), this.fbo)),
    );
    const said = yield* this.trees.set([...w.plants, ...grown.flat()].map(standing), this.textures, this.behindLand);
    if (!said) return;
    info(said);
    const bare = w.populations.filter((_, i) => !grown[i]?.length).map((p) => p.name);
    if (bare.length)
      note(
        `nothing stands in ${bare.join(', ')}: its "where" is nowhere over 0, or all of it is steeper than 45° or too wet, dry or high ` +
          'for them',
      );
  }
  /** and what only the water needs, which stands farther off */
  private *farStores(l: Lowered): Generator<'more'> {
    const eye = this.eye.join(',');
    // the waves each place makes of its own (waters.ts)
    const key = `placed waves:${l.value}|${l.water}|${this.rockKey}|${this.sea}|${eye}`;
    this.textures.set(
      'uPlaced',
      this.bakes.get(key, () => this.layered(['the swell', 'the standing waves'])),
    );
    yield 'more';
    yield* this.mirrorStores();
  }
  /** the land as the water sees it, and the profile each place of the water mirrors (mirror.ts) */
  private *mirrorStores(): Generator<'more'> {
    this.mirrored = this.meadowGrowth;
    const seenKey = [
      this.lowered?.value,
      this.where?.value,
      this.matterKey,
      this.rockKey,
      this.woodKey,
      this.sea,
      this.meadow?.height,
      this.meadow?.number,
      this.eye.join(','),
      this.mirrored,
    ].join('|');
    const seen = this.need('land seen');
    this.textures.set(
      'uLandSeen',
      this.bakes.get(`seen:${seenKey}`, () => this.bake(seen, 'the land as the water sees it', undefined, true)),
    );
    yield 'more';
    if (this.picturedKey !== this.trees.key || !this.picturedKey) {
      info(this.trees.picture(this.need('tree pictures'), this.textures));
      this.picturedKey = this.trees.key;
      yield 'more';
    }
    const mirror = this.need('water mirror');
    this.textures.set(
      'uMirror',
      this.bakes.get(`mirror:${seenKey}`, () => makeMirror(this.gl, this.textures, mirror, this.trees.stands)),
    );
    this.mirroredTrees = -1;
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
      const p = this.need('bladetile');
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
  private partMesh(ground: Float32Array, water: Float32Array): void {
    const gl = this.gl;
    const t0 = performance.now();
    const parts = partCells((row, col) => {
      const at = (col * (NU + 1) + row) * 4;
      return (ground[at] as number) - Math.max(this.sea, water[at] as number);
    }, this.parts);
    if (parts === this.parts) return;
    gl.bindVertexArray(this.mesh.vao); // (the element buffer is the vertex array's)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.mesh.indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, parts.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    checkError(gl, 'uploading the parted mesh');
    gpuHold('other', this.mesh.indices, parts.index.byteLength);
    const wet = (100 * (1 - (parts.wet[0] as number) / parts.index.length)).toFixed(0);
    info(`parted the mesh: ${wet}% of its cells may show water, in ${(performance.now() - t0).toFixed(0)} ms`);
    parts.index = new Uint32Array(0); // the GPU has it
    this.parts = parts;
  }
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
  /** stores worked out alike, each by the program of its name, as the layers of one texture (it takes one unit) */
  private layered(whats: readonly string[]): WebGLTexture {
    const gl = this.gl;
    this.writeFrame();
    const t = gl.createTexture();
    if (!t) throw new Error(`${whats.join(', ')}: could not create their texture`);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, NU + 1, NT, whats.length);
    gpuHold('bakes', t, texBytes('RGBA16F', NU + 1, NT, whats.length));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    try {
      gl.viewport(0, 0, NU + 1, NT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      for (const [layer, what] of whats.entries()) {
        const t0 = performance.now();
        this.last = `baking ${what}`;
        const p = this.need(what);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, layer);
        checkFramebuffer(gl, what);
        this.textures.use(p);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        checkError(gl, what);
        info(`submitted ${what} bake: ${(performance.now() - t0).toFixed(0)} ms`);
      }
    } catch (e) {
      gpuFree(t);
      gl.deleteTexture(t);
      throw e;
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return t;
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
    // `flow`: the water's store, level, current and painted foam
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
      checkError(gl, 'bake');
      const ms = performance.now() - t0;
      info(`submitted ${what} bake: ${ms.toFixed(0)} ms`);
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

  /** the sun and the moon as the water mirrors them: where they stand now and the light of their drawn discs */
  private setBodies(): void {
    const s = this.sky.current;
    const open = 1 - 0.75 * s.cloudCover;
    const at = (elevation: number, bearing: number): [number, number, number] => {
      const b = (bearing * Math.PI) / 180;
      return [Math.cos(elevation) * Math.sin(b), Math.sin(elevation), -Math.cos(elevation) * Math.cos(b)];
    };
    const ramp = (a: number, b: number, x: number): number => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    // the sun's disc as sky/sky/pass/sun.glsl draws it: white by day, an orange one can look at when it is low
    const sun = at(s.sunElevation, s.sunBearing);
    const low = ramp(0.14, -0.02, sun[1]);
    const up = ramp(-0.02, 0.01, sun[1]) * open;
    const ORANGE = [1, 0.147, 0.022];
    this.frame.set('sunAt', [...sun, sunShape(s.sunMagnification)[0] as number]);
    this.frame.set('sunSeen', [...ORANGE.map((c) => 12 * up * (1 - low + low * 0.35 * c)), 0]);
    const moon = at(s.moonElevation, s.moonBearing);
    const lit = (1 - (moon[0] * sun[0] + moon[1] * sun[1] + moon[2] * sun[2])) / 2;
    const shown = 2.6 * lit * ramp(-0.02, 0.02, moon[1]) * open * (1 - Math.min(1, Math.max(0, s.moonEclipse)));
    this.frame.set('moonAt', [...moon, 1.5 / s.moonRadius ** 2]);
    this.frame.set('moonSeen', [shown, 0.97 * shown, 0.9 * shown, 0]);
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
    f.set('sun', [...this.light.dir, this.light.exposure]);
    f.set('glow', this.off.has('night') ? [0, 0, 0, 0] : [...this.light.glow, this.light.night]);
    f.set('light', [...this.light.sun, this.light.beta]);
    const age = this.fogAge;
    f.set('fog', [this.foggy ? 1 : 0, 1 - Math.exp(-age / 1.2), age, this.foggy ? this.clearing : 0]); // (its texture and its colour come in from the loading's)
    f.set('fogFrom', this.fogFrom);
    f.set('weather', [this.light.cover, (eye[1] ?? 0) - this.sea, this.light.wind, this.light.rain]);
    const [cx, cz, share] = this.clouds as [number, number, number];
    // (under a full overcast no pattern, only its dimming)
    f.set('clouds', [cx, cz, share * this.light.sunVis, Math.max(1 - 0.75 * this.light.cover, 0.25)]);
    f.set('wind', windRow(WEATHER.windSpeed, WEATHER.windFrom, WEATHER.windGust));
    // time, in double precision here and exact in the shaders: whole cells and fractions, phases wrapped
    const gust = gustRows(this.time, WEATHER.windSpeed);
    f.set('gustInt', gust.whole);
    f.set('gustFrac', gust.frac);
    this.setBodies();
    f.set('swell', swellRow(this.time));
    f.set('world', [WORLD_NUMBER, 0, 0, 0]);
    f.set('grid', [R0, DU, NU, NT]);
    f.set('view', [this.pxDetail()]);
    f.set('camF', [...fwd, 0]);
    this.basis = { fwd, right, up };
    f.set('stand', [this.standAt[0], this.standAt[1], this.meadow?.height[0] ?? 0, this.meadow?.height[1] ?? 0]);
    f.set('whitewater', this.whitewaterAt);
    f.set('meadow', [
      this.meadow?.number ?? 0,
      this.off.has('volume') ? 1 : 0,
      this.drawsPictures && !this.off.has('volume') ? 1 : 0,
      this.growth.grass,
    ]);
    f.set('flowers', [this.growth.flowers, 0, 0, 0]);
    const w = this.look;
    const base = this.lowered?.constants.length ?? 0;
    f.set('matter', [base, this.riverAt < 0 ? -1 : base + this.riverAt]);
    f.set('sea', [w.sea, ...w.ocean.color]);
    const river = this.riverMatter;
    f.set('seaFeel', [w.ocean.roughness, w.ocean.transmission, river?.transmission ?? 0, this.time % 4096]);
    f.set('river', river ? [...river.color, river.roughness] : [0, 0, 0, 0]);
    f.upload();
  }

  /** wait for the GPU to finish what was drawn (a time that includes it): a pixel read back, as a browser may let gl.finish return early */
  finish(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }
  /** the plants grow toward full grown (1), or shrink into the ground (0), from where they are; `now`: at once */
  grow(to: Partial<Record<Plants, number>>, now = false): void {
    for (const k of PLANTS) {
      const at = to[k];
      if (at === undefined) continue;
      if (!(at >= 0 && at <= 1)) throw new Error(`the ${k} grow to 0 to 1, not ${at}`);
      this.growing[k] = at;
      if (now) this.growth[k] = at;
    }
    if (now) this.trees.setGrowth(this.growth.trees);
  }
  /** what the meadow's growth is, for what is made from it */
  private get meadowGrowth(): string {
    return `${this.growth.grass} ${this.growth.flowers}`;
  }
  private growOn(dt: number): void {
    for (const k of PLANTS) {
      const left = this.growing[k] - this.growth[k];
      this.growth[k] += Math.sign(left) * Math.min(Math.abs(left), dt / GROWS[k]);
      if (Math.abs(this.growing[k] - this.growth[k]) < 1e-6) this.growth[k] = this.growing[k];
    }
    this.trees.setGrowth(this.growth.trees, dt);
    // the water mirrors the meadow as it was until it has settled: made again once, not every frame
    const settled = this.growth.grass === this.growing.grass && this.growth.flowers === this.growing.flowers;
    if (this.reach === Number.POSITIVE_INFINITY && settled)
      if (this.mirrored !== this.meadowGrowth) for (const _ of this.mirrorStores());
  }
  /** The fog the world opens in: it clears from the foreground to the sky (shaders.ts clearingAt), no farther than the
   * world is ready, and then is gone. */
  private lift(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.liftedAt) / 1000); // (a slow frame holds the fog, it does not skip it)
    this.liftedAt = now;
    this.growOn(dt);
    if (!this.foggy || this.reach === 0) return;
    this.fogAge += dt;
    // the clearing moves on at an even pace; while the world past the near ground is still being made it slows to a
    // stop short of it, and then picks up again, with no jolt either way
    const want = this.reach === Number.POSITIVE_INFINITY ? FOG_PACE : Math.max(0, 1 - this.clearing / FOG_WAITS);
    this.lifting += (want - this.lifting) * (1 - Math.exp(-dt / 0.6));
    this.clearing += this.lifting * dt;
    if (this.clearing > shaders.FOG.sky + shaders.FOG.rise + shaders.FOG.fade + shaders.FOG.banks / 2) this.clearAir(); // (it hides nothing now)
  }
  /** takes the page's loading words, to draw them as they go into the fog (from the next frame) */
  dissolve(words: LoadingPicture): void {
    const gl = this.gl;
    const t = gl.createTexture();
    if (!t) throw new Error('could not create the loading words texture (context lost?)');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, words.picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    checkError(gl, 'taking the loading words');
    this.textures.set('uLoading', t);
    this.loading = { ...words, texture: t };
    this.fogFrom = [...words.ground, 1];
  }
  /** the loading words over the frame, as far gone as the fog is old (loading.ts); then they are let go */
  private drawLoading(): void {
    const words = this.loading;
    if (!words) return;
    const gl = this.gl;
    const gone = this.foggy ? this.fogAge / LOADING_GOES : 1;
    if (gone >= 1) {
      gl.deleteTexture(words.texture);
      this.loading = undefined;
      return;
    }
    const p = this.need('loading');
    const on = this.canvas.getBoundingClientRect(); // (the page's controls take some of the window from the picture)
    const k = this.canvas.width / Math.max(1, on.width);
    const left = (words.box[0] - on.left) * k;
    const top = (words.box[1] - on.top) * k;
    const width = words.box[2] * k;
    const height = words.box[3] * k;
    const bottom = this.canvas.height - top - height;
    this.textures.use(p);
    gl.uniform4f(this.loc(p, 'uBox'), left, bottom, width, height);
    gl.uniform4f(this.loc(p, 'uRing'), ...words.ring, words.box[2]);
    gl.uniform1f(this.loc(p, 'uGone'), gone);
    gl.uniform3f(this.loc(p, 'uInk'), ...words.ink);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.floor(left), Math.floor(bottom), Math.ceil(width), Math.ceil(height));
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
  private get foggy(): boolean {
    return this.clearing !== Number.POSITIVE_INFINITY;
  }
  /** no fog: for the benchmark, the pictures and the measurements */
  clearAir(): void {
    this.clearing = Number.POSITIVE_INFINITY;
  }
  /** the fog before the sky: a layer on the land, so straight up there is little of it and toward the horizon no end */
  private drawFog(): void {
    const gl = this.gl;
    const p = this.need('the opening fog');
    const t = Math.tan(this.fov / 2);
    const { fwd, right, up } = this.basis;
    this.textures.use(p);
    gl.uniform3fv(this.loc(p, 'uFwd'), fwd);
    gl.uniform3fv(
      this.loc(p, 'uRight'),
      right.map((x) => (x * t * this.canvas.width) / Math.max(1, this.canvas.height)),
    );
    gl.uniform3fv(
      this.loc(p, 'uUp'),
      up.map((x) => x * t),
    );
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
  /** One drawn frame: the frame block once, then the passes. */
  draw(): void {
    const gl = this.gl;
    if (!this.groundProg) throw new Error('no field set');
    this.lift();
    this.last = 'drawing the frame';
    this.last = "making the clouds' shadow map";
    const eyeY = this.ground + EYE_HEIGHT;
    if (this.off.has('cloud shadows')) this.clouds.fill(0);
    else this.sky.shadow([this.eye[0], eyeY, this.eye[1]], eyeY - this.sea, this.clouds);
    this.textures.set('uCloudShadow', this.sky.cloudShadow);
    this.waves.update(this.time, WEATHER.windSpeed);
    this.writeFrame();
    this.last = 'making the shadow map';
    this.shadows.update(
      `${this.rockKey}|${this.standingKey}|${this.off.has('trees')}|${this.growth.trees}`,
      this.light.dir,
      this.groundWedge(),
      this.off.has('trees') ? undefined : this.trees,
      this.eye,
      EYE_HEIGHT,
    );
    if (!this.off.has('blades') && this.growth.grass + this.growth.flowers > 0) this.listGrass();
    this.cacheGround();
    const halfVolume = !this.off.has('volume') && this.meadow !== undefined;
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
    this.sky.exposure = this.light.exposure;
    this.sky.glow = this.light.glow;
    this.sky.draw(
      { yaw: this.camera.yaw * deg + 90, pitch: this.camera.pitch * deg, fov: this.fov * deg },
      Math.max(1, this.ground + EYE_HEIGHT - this.sea),
      this.time,
    );
    this.textures.set('uAmb', this.sky.ambient);
    this.textures.set('uCube', this.sky.cube);
    if (this.foggy) this.drawFog();
    if (halfVolume) {
      this.drawVolume();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    // the rocks and blades first, then the ground: its shader is then skipped by the depth test wherever they hide it
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.last = 'drawing the rocks';
    if (!this.off.has('rocks')) this.drawRocks();
    if (!this.off.has('rocks') && this.stonesProg) this.stones.draw(this.stonesProg, this.textures);
    this.last = 'drawing the blades';
    if (!this.off.has('blades') && this.growth.grass > 0) this.drawGrass();
    if (!this.off.has('blades') && this.growth.flowers > 0) this.drawFlowers();
    this.last = "drawing the trees' wood";
    if (!this.off.has('trees')) this.drawTrees(true);
    this.last = 'the ground: binding its textures and program';
    gl.disable(gl.BLEND);
    this.textures.use(this.groundProg);
    this.drawCrags(this.groundProg); // before the ground, so the depth test skips what they hide
    this.drawMesh('the dry ground: drawing its mesh', 'dry');
    if (this.waterProg && this.mirroredTrees !== this.growth.trees) {
      this.mirroredTrees = this.growth.trees;
      mirrorStands(gl, this.textures.get('uMirror'), this.trees.stands);
    }
    // (while the water is still being made its bed stands in for it, out of sight in the fog)
    this.textures.use(this.waterProg ?? this.groundProg);
    if (this.waterProg) {
      gl.uniform1i(this.loc(this.waterProg, 'uTreesShown'), this.off.has('trees') ? 0 : 1);
    }
    this.drawMesh('the water and its banks: drawing their mesh', 'wet');
    this.last = 'the ground: after its draw';
    gl.bindVertexArray(null);
    if (!this.off.has('volume') && this.drawsPictures && this.meadow && this.growth.grass > 0) this.drawStrips();
    if (!this.off.has('blades') && this.growth.grass > 0) this.drawAirborne();
    this.last = 'drawing the trees';
    if (!this.off.has('trees')) this.drawTrees(false);
    this.drawLoading();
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
    const key = `${this.viewKey()} ${this.growth.grass} ${this.growth.flowers > 0}`;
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
    // the depth alone first: crags stand before crags and before the ground, and only what is seen is worth shading
    const depth = this.need('ground depth');
    this.textures.use(depth);
    gl.colorMask(false, false, false, false);
    this.drawCrags(depth);
    this.drawMesh('the ground cache: drawing its depth');
    gl.colorMask(true, true, true, true);
    this.textures.use(p);
    this.drawCrags(p);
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
  /** The undergrowth's pictures (strips.ts): each layer a slab of the blade tiles seen from the side, baked once per meadow. */
  private ensurePictures(): void {
    const m = this.meadow;
    if (!m) return;
    const gl = this.gl;
    const tex = this.bakes.get(`pictures:${m.number}|${m.height[0]}|${m.height[1]}`, () => {
      const p = this.need('pictures');
      const t0 = performance.now();
      this.last = 'baking the undergrowth pictures';
      this.writeFrame();
      const tx = gl.createTexture();
      if (!tx) throw new Error('pictures: could not create the texture');
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(PIC_W) + 1, gl.RGBA16F, PIC_W, PIC_H, PIC_LAYERS);
      gpuHold('bakes', tx, texBytes('RGBA16F', PIC_W, PIC_H, PIC_LAYERS, true));
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      try {
        gl.viewport(0, 0, PIC_W, PIC_H);
        gl.disable(gl.DEPTH_TEST);
        this.textures.use(p);
        for (let layer = 0; layer < PIC_LAYERS; layer++) {
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tx, 0, layer);
          checkFramebuffer(gl, 'undergrowth pictures');
          gl.uniform1f(this.loc(p, 'uLayer'), layer);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        checkError(gl, 'undergrowth pictures');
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
      checkError(gl, 'undergrowth picture mips');
      info(`baked undergrowth pictures: ${(performance.now() - t0).toFixed(0)} ms`);
      return tx;
    });
    this.textures.set('uPics', tex);
  }
  /** The ground layer's pictures (strips.ts): the meadow from above at GP_SCALES scales and GP_ANGLES_DEG angles, baked once per meadow. */
  private ensureGroundPictures(): void {
    const m = this.meadow;
    if (!m) return;
    const gl = this.gl;
    const tex = this.bakes.get(`groundpictures:${m.number}|${m.height[0]}|${m.height[1]}`, () => {
      const p = this.need('ground pictures');
      const t0 = performance.now();
      this.last = 'baking the ground layer pictures';
      this.writeFrame();
      const tx = gl.createTexture();
      if (!tx) throw new Error('ground pictures: could not create the texture');
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(GP_SIZE) + 1, gl.RGBA8, GP_SIZE, GP_SIZE, GP_LAYERS);
      gpuHold('bakes', tx, texBytes('RGBA8', GP_SIZE, GP_SIZE, GP_LAYERS, true));
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      try {
        gl.viewport(0, 0, GP_SIZE, GP_SIZE);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        this.textures.use(p);
        for (let si = 0; si < GP_SCALES; si++)
          for (const [ai, deg] of GP_ANGLES_DEG.entries()) {
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tx, 0, si * GP_ANGLES_DEG.length + ai);
            checkFramebuffer(gl, 'ground layer pictures');
            gl.uniform1f(this.loc(p, 'uScale'), GP_S0 * 4 ** si);
            gl.uniform1f(this.loc(p, 'uElev'), (deg * Math.PI) / 180);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
        checkError(gl, 'ground layer pictures');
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
      checkError(gl, 'ground layer picture mips');
      info(`baked ground layer pictures: ${(performance.now() - t0).toFixed(0)} ms`);
      return tx;
    });
    this.textures.set('uGP', tex);
  }
  /** The study's count: after a frame, the strips drawn again over a cleared colour buffer, each fragment adding 1/255 to red: the layers blended per pixel that has any (mean, worst, pixels). */
  countLayers(): { mean: number; worst: number; pixels: number } {
    const gl = this.gl;
    this.draw();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.counting = true;
    try {
      this.drawStrips();
    } finally {
      this.counting = false;
    }
    const w = this.canvas.width;
    const h = this.canvas.height;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    checkError(gl, 'counting the undergrowth layers');
    let sum = 0;
    let worst = 0;
    let pixels = 0;
    for (let i = 0; i < px.length; i += 4) {
      const c = px[i] as number;
      if (c === 0) continue;
      pixels++;
      sum += c;
      if (c > worst) worst = c;
    }
    return { mean: pixels > 0 ? sum / pixels : 0, worst, pixels };
  }
  /** Where every strip stands, the ground under it, its cover and its dropped share: worked out once for the place (the eye is fixed), kept as a texture of four texels a strip. */
  private ensurePlacement(): WebGLTexture {
    const gl = this.gl;
    const p = this.placeProg;
    const m = this.meadow;
    if (!p || !m) throw new Error('strips: no field or meadow set');
    const finePx = this.finestPx();
    return this.bakes.get(`strips:${this.meadowCoverKey()}|${m.height[1]}|${finePx}`, () => {
      const t0 = performance.now();
      const all = rings();
      if (all.length > RING_MAX)
        throw new Error(`strips: ${all.length} rings, more than the ${RING_MAX} the placement holds`);
      const total = stripCount();
      const rows = Math.ceil(total / PLACE_W);
      const tx = gl.createTexture();
      if (!tx) throw new Error('strips: could not create the placement texture');
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PLACE_W * 4, rows);
      gpuHold('bakes', tx, texBytes('RGBA32F', PLACE_W * 4, rows));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      this.last = 'placing the undergrowth strips';
      this.writeFrame();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      try {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
        checkFramebuffer(gl, 'strip placement');
        gl.viewport(0, 0, PLACE_W * 4, rows);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        this.textures.use(p);
        const flat = new Float32Array(RING_MAX * 4);
        for (const [i, r] of all.entries()) flat.set([r.r, r.n, r.first, r.s], i * 4);
        gl.uniform4fv(this.loc(p, 'uRings'), flat);
        gl.uniform1f(this.loc(p, 'uTotal'), total);
        gl.uniform1f(this.loc(p, 'uNr'), all.length);
        gl.uniform1f(this.loc(p, 'uFinePx'), finePx);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        checkError(gl, 'strip placement');
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
      info(`placed ${total} undergrowth strips in ${all.length} rings: ${(performance.now() - t0).toFixed(0)} ms`);
      return tx;
    });
  }
  /** the strips this view can hold, listed when the view changes; how many */
  private listStrips(): number {
    const key = `${this.viewKey()}|${this.meadow?.height[1]}|${this.grassWedge[3]}`;
    if (key === this.stripKey) return this.stripsListed;
    const gl = this.gl;
    const list = stripsSeen(this.groundWedge(), this.pxDetail(), this.meadow?.height[1] ?? 0, this.grassWedge[3]);
    this.stripVao ??= gl.createVertexArray();
    this.stripList ??= gl.createBuffer();
    if (!this.stripVao || !this.stripList) throw new Error('strips: could not create their list (context lost?)');
    gl.bindVertexArray(this.stripVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stripList);
    gl.bufferData(gl.ARRAY_BUFFER, list, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
    this.stripKey = key;
    this.stripsListed = list.length;
    return list.length;
  }
  /** The strips, far to near, over the ground. */
  private drawStrips(): void {
    const gl = this.gl;
    const p = this.stripProg;
    if (!p) throw new Error('no field set');
    this.last = 'the undergrowth pictures';
    if (this.meadow) this.textures.set('uPlace', this.ensurePlacement());
    this.textures.use(p);
    gl.enable(gl.BLEND);
    if (this.counting) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(this.loc(p, 'uCount'), this.counting ? 1 : 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform4f(this.loc(p, 'uWedge'), ...this.grassWedge);
    gl.uniform1f(this.loc(p, 'uFinePx'), this.finestPx());
    const n = this.listStrips();
    gl.bindVertexArray(this.stripVao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  /** The meadow's volume, marched or read from its pictures, once a pixel of a half-size target, at the places the ground's cache holds (the ground's pass reads it back). */
  private drawVolume(): void {
    const gl = this.gl;
    const p = this.volumeProg;
    if (!p) throw new Error('no field set');
    this.last = 'the meadow volume (half size)';
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.volumeFbo);
    gl.viewport(0, 0, Math.ceil(this.canvas.width / 2), Math.ceil(this.canvas.height / 2));
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    this.textures.use(p);
    const tn = Math.tan(this.fov / 2);
    const tx = (tn * this.canvas.width) / Math.max(1, this.canvas.height);
    const along = (name: string, v: readonly number[], by: number): void =>
      gl.uniform3fv(
        this.loc(p, name),
        v.map((x) => x * by),
      );
    along('uFwd', this.basis.fwd, 1);
    along('uAcross', this.basis.right, tx);
    along('uUpward', this.basis.up, tn);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.last = 'drawing the frame';
  }
  /** the bearings of the ground the view sees (null: all round) */
  private groundWedge(): [number, number] | null {
    return wedge({
      eye: [this.eye[0], 0, this.eye[1]],
      fwd: this.basis.fwd,
      right: this.basis.right,
      up: this.basis.up,
      tn: Math.tan(this.fov / 2),
      aspect: this.canvas.width / Math.max(1, this.canvas.height),
    });
  }
  /** The ground mesh, only the columns the view's wedge holds (at 60° about a sixth of them, at 5° a few): the vertices behind the eye are never run */
  /** the mesh's columns the view can see: the cells of one part, or of both */
  private drawMesh(what: string, part?: 'dry' | 'wet'): void {
    const gl = this.gl;
    const w = this.groundWedge();
    gl.bindVertexArray(this.mesh.vao);
    const columns = [...meshColumns(w)];
    this.last = `${what} (${columns.length} column runs, ${columns.reduce((a, [, n]) => a + n, 0)} columns)`; // before the draws that may hang the GPU
    if (!this.parts) throw new Error('the mesh has no cells yet: the stores part them before any draw');
    for (const start of part ? [this.parts[part]] : [this.parts.dry, this.parts.wet])
      for (const [first, n] of columns) {
        const from = start[first] as number;
        const count = (start[first + n] as number) - from;
        if (count) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4);
      }
  }
  /** The near cliffs' crags, over the ground's own mesh and with its program. */
  private drawCrags(p: Prog | undefined): void {
    if (!p || !this.crags || this.off.has('crags')) return;
    const gl = this.gl;
    this.last = 'drawing the crags';
    gl.bindVertexArray(this.crags.vao);
    for (const [first, n] of meshColumns(this.groundWedge())) {
      const from = this.crags.start[first] as number;
      const count = (this.crags.start[first + n] as number) - from;
      if (!count) continue;
      gl.uniform1i(this.loc(p, 'uCrag'), 1 + from);
      gl.drawElementsInstanced(gl.TRIANGLES, 6 * CRAG_SPLIT ** 2, gl.UNSIGNED_SHORT, 0, count);
    }
    gl.uniform1i(this.loc(p, 'uCrag'), 0);
  }
  /** The crags' cells, found in the ground's store, and their table: made once for the place. */
  private makeCrags(l: Lowered): void {
    const gl = this.gl;
    const ground = this.groundStore;
    if (!ground) throw new Error('crags: the ground has not been read back');
    const key = `crags:${l.value}|${this.matterKey}|${this.sea}|${this.eye}|${this.meadow?.number}`;
    if (key === this.cragKey) return;
    const t0 = performance.now();
    this.cragKey = key;
    if (!this.crags) {
      const vao = made(gl.createVertexArray(), "the crags' vertex array");
      const index = cragTriangles();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made(gl.createBuffer(), "the crags' triangles"));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      this.crags = { vao, start: new Uint32Array(NT + 1) };
    }
    // the least slope any of the ground's steep layers begins at
    let steep = Number.POSITIVE_INFINITY;
    for (let at = 6; at < 6 + 8 * (this.matterK[5] as number); at += 8)
      if ((this.matterK[at] as number) < 0.5)
        steep = Math.min(steep, (this.matterK[at + 1] as number) * (1 - (this.matterK[at + 2] as number)));
    const found = cragCells(
      (row, col) => ground[(col * (NU + 1) + row) * 4] as number,
      Number.isFinite(steep) ? Math.tan(steep) : Number.POSITIVE_INFINITY,
      this.sea,
      this.ground + EYE_HEIGHT,
    );
    this.crags.start = found.start;
    const cells = found.cells.length / 2;
    const corners = cells * (CRAG_SPLIT + 1) ** 2;
    this.textures.set(
      'uCrags',
      this.bakes.get(key, () =>
        this.table(
          this.need('crags'),
          "the crags' table",
          CRAGS_WIDE,
          Math.max(1, Math.ceil(corners / CRAGS_WIDE)),
          () => {
            const vao = made(gl.createVertexArray(), "the crags' cells");
            const list = made(gl.createBuffer(), "the crags' cells");
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, list);
            gl.bufferData(gl.ARRAY_BUFFER, found.cells, gl.STREAM_DRAW);
            gl.enableVertexAttribArray(0);
            gl.vertexAttribIPointer(0, 2, gl.INT, 0, 0);
            gl.vertexAttribDivisor(0, 1);
            if (cells) gl.drawArraysInstanced(gl.POINTS, 0, (CRAG_SPLIT + 1) ** 2, cells);
            gl.bindVertexArray(null);
            gl.bindBuffer(gl.ARRAY_BUFFER, null);
            gl.deleteVertexArray(vao);
            gl.deleteBuffer(list);
          },
        ),
      ),
    );
    if (found.left) note(`crags: no room for ${found.left} cells of cliff, the farthest: their outline stays smooth`);
    info(`raised crags on ${cells} cells of cliff, ${corners} corners: ${(performance.now() - t0).toFixed(0)} ms`);
  }
  /** a table of float rows (RGBA32F, read by texel), filled by what `draw` draws with the program */
  private table(p: Prog, what: string, wide: number, rows: number, draw: () => void): WebGLTexture {
    const gl = this.gl;
    const tx = gl.createTexture();
    if (!tx) throw new Error(`${what}: could not create its texture (context lost?)`);
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, wide, rows);
    gpuHold('bakes', tx, texBytes('RGBA32F', wide, rows));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.last = `working out ${what}`;
    this.writeFrame();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    try {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
      checkFramebuffer(gl, what);
      gl.viewport(0, 0, wide, rows);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.textures.use(p);
      gl.uniform1f(this.loc(p, 'uRows'), rows);
      draw();
      checkError(gl, what);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return tx;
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
    let corner = 0;
    this.rockMeshes.forEach((m, d) => {
      const rocks = by[d] as number[];
      const ids = Int32Array.from(rocks.flatMap((i, k) => [i, corner + k * m.corners]));
      corner += rocks.length * m.corners;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.inst);
      gl.bufferData(gl.ARRAY_BUFFER, ids, gl.DYNAMIC_DRAW);
      gpuHold('other', m.inst, ids.byteLength);
      m.n = rocks.length;
    });
    this.rockCorners = corner;
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  /** solid: the wood alone, where it fills its pixels (it hides the ground); else the rest, blended over all that stands behind */
  private drawTrees(solid: boolean): void {
    const gl = this.gl;
    if (!this.treeProg || !this.trees.count) return;
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if (!solid) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    }
    if (this.groundStore) {
      const said = this.trees.hide(this.horizonOf(), this.behindLand);
      if (said) info(said);
    }
    this.trees.draw(this.treeProg, this.textures, this.groundWedge(), solid);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  /** every rock's shape, at its mesh's corners: worked out once for the place and kept */
  private ensureRockForms(l: Lowered): WebGLTexture {
    const gl = this.gl;
    return this.bakes.get(`rock forms:${l.value}|${this.rockKey}|${this.sea}|${this.eye}`, () => {
      const t0 = performance.now();
      const p = this.need('rock forms');
      const rows = Math.ceil(this.rockCorners / ROCKS_WIDE);
      const tx = this.table(p, "the rocks' forms", 2 * ROCKS_WIDE, rows, () => {
        this.rockMeshes.forEach((m, d) => {
          if (m.n === 0) return;
          gl.uniform1f(this.loc(p, 'uEdge'), 1.1 / 2 ** d);
          gl.bindVertexArray(m.vao);
          for (const half of [0, 1]) {
            gl.uniform1i(this.loc(p, 'uHalf'), half);
            gl.drawArraysInstanced(gl.POINTS, 0, m.corners, m.n);
          }
        });
        gl.bindVertexArray(null);
      });
      info(
        `shaped ${this.rocks.length} rocks at ${this.rockCorners} corners: ${(performance.now() - t0).toFixed(0)} ms`,
      );
      return tx;
    });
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
    const tStart = performance.now();
    const w = this.groundWedge();
    const reach = bladeReach(SEED_STALK * this.meadow.height[1], WEATHER.windSpeed);
    const order = (i: number, j: number, sub: number): number =>
      hash3(i, j, streamSalt(this.meadow?.number ?? 0, STREAM.TUFT_PLACE) ^ Math.imul(sub, 0x85ebca6b));
    const lists: { k: number; group: GrassGroup }[] = [];
    for (const k of RINGS.keys()) {
      const ring = ringOf(k);
      if (!ring) break;
      const groups = grassCells(
        [ex, this.ground + EYE_HEIGHT, ez],
        (i, j, cell) => this.cellFacts(i, j, cell),
        order,
        { fwd: this.basis.fwd, up: this.basis.up, tn: Math.tan(this.fov / 2) },
        w,
        ring,
        px,
        reach,
      );
      for (const group of groups) lists.push({ k, group });
    }
    const tListed = performance.now();
    // the blocks: each instance's (ring, i, j, subcell) has one; the pool full, earlier listings' blocks are evicted, least recently asked first; when this listing's own blocks, split
    // among the earlier ones' gaps, still leave no room, all are dropped and this listing's made again (said once)
    // whole: every block must fit (null when not); else those that don't are left out
    const place = (whole: boolean): { draws: GrassDraw[]; all: number[]; bakes: GrassDraw[]; baked: number } | null => {
      this.bladePool.begin();
      const keyAt = (k: number, parts: number, at: number[], c: number): number =>
        blockKey(k, at[c] as number, at[c + 1] as number, at[c + 2] as number, parts, at[c + 4] as number);
      // stamp every block this view uses first, so allocating its new ones never evicts one it still draws
      for (const { k, group } of lists)
        for (let c = 0; c < group.at.length; c += PART_FLOATS) this.bladePool.touch(keyAt(k, group.parts, group.at, c));
      const draws: GrassDraw[] = [];
      const all: number[] = [];
      const fresh = new Map<number, { k: number; parts: number; size: number; at: number[] }>(); // the blocks to bake, by ring, size and parts
      let baked = 0;
      for (const { k, group } of lists) {
        const at = all.length / CELL_FLOATS;
        for (let c = 0; c < group.at.length; c += PART_FLOATS) {
          const [i, j, sub, sine, part, rows] = group.at.slice(c, c + PART_FLOATS) as [
            number,
            number,
            number,
            number,
            number,
            number,
          ];
          const blk = this.bladePool.block(keyAt(k, group.parts, group.at, c), rows);
          if (!blk) {
            if (whole) return null;
            continue;
          }
          all.push(i, j, sub, sine, blk.base, part);
          if (!blk.fresh) continue;
          const bakeKey = (k * 32 + group.parts) * 2 ** 32 + blk.size;
          let f = fresh.get(bakeKey);
          if (!f) {
            f = { k, parts: group.parts, size: blk.size, at: [] };
            fresh.set(bakeKey, f);
          }
          f.at.push(i, j, sub, sine, blk.base, part);
          baked += blk.size;
        }
        draws.push({ k, parts: group.parts, slots: group.tufts * 3, at, n: all.length / CELL_FLOATS - at });
      }
      const bakes: GrassDraw[] = [];
      for (const f of fresh.values()) {
        bakes.push({
          k: f.k,
          parts: f.parts,
          slots: f.size,
          at: all.length / CELL_FLOATS,
          n: f.at.length / CELL_FLOATS,
        });
        for (const v of f.at) all.push(v);
      }
      return { draws, all, bakes, baked };
    };
    let placed = place(true);
    if (!placed) {
      note(
        `the blade table's pool (${this.bladePool.capacity} rows) cannot hold this view's blocks beside its own (the view needs more rows than fit): they are dropped and the view's blades baked again`,
      );
      this.bladePool.reset();
      placed = place(true);
      if (!placed) {
        // never stop for it: draw the blades that fit (the near rings are placed first), and say so
        this.bladePool.reset();
        placed = place(false);
        if (!placed) throw new Error('the blade table took no blocks at all');
        if (!this.tableFull)
          problem(
            'listing the blades (the far ones that did not fit are not drawn)',
            new Error(`the view's blades need more than the blade table's ${this.bladePool.capacity} rows`),
          );
        this.tableFull = true;
      }
    }
    const tPlaced = performance.now();
    const { draws, all, bakes } = placed;
    gl.bindVertexArray(this.grassVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassCells);
    const data = Float32Array.from(all);
    if (data.byteLength > this.grassCellsSize) {
      this.grassCellsSize = 2 * data.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, this.grassCellsSize, gl.DYNAMIC_DRAW);
      gpuHold('blade pool', this.grassCells, this.grassCellsSize);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    this.grassDraws = draws;
    this.grassCellCount = draws.reduce((n, d) => n + d.n, 0);
    this.grassBaked = placed.baked;
    const tUploaded = performance.now();
    this.grassWedge = w
      ? [Math.sin(0.5 * (w[0] + w[1])), -Math.cos(0.5 * (w[0] + w[1])), 0.5 * (w[1] - w[0]), reach]
      : [0, 0, 4, reach];
    let bakeDraws = 0;
    let bakeCalls = 9; // the fixed ones: bind framebuffer, viewport, 2 disables, the table's textures (counted as 1), 2 uniforms, getError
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
      for (const d of bakes) {
        this.grassUniforms(bake, d);
        this.pointAtCells(d.at);
        gl.drawArraysInstanced(gl.POINTS, 0, d.slots, d.n);
        bakeDraws++;
        bakeCalls += 7; // 4 uniform sets, 2 attribute pointers, 1 draw
      }
      // (no getError here: it waits for the GPU, in every frame of a turn. The frame's own check is within a second)
    }
    gl.bindVertexArray(null);
    this.last = 'drawing the frame';
    this.noteGrassCost([tStart, tListed, tPlaced, tUploaded, performance.now()], bakeDraws, bakeCalls, placed.baked);
  }
  /** keeps the costliest listing's parts (ms) for the bench line */
  private noteGrassCost(t: number[], draws: number, calls: number, rows: number): void {
    const [a, b, c, d, e] = t as [number, number, number, number, number];
    if (rows === 0 || (this.grassCost && e - a <= this.grassCost.total)) return;
    this.grassCost = {
      total: e - a,
      list: b - a,
      pool: c - b,
      upload: d - c,
      bake: e - d,
      other: 0,
      draws,
      calls,
      rows,
    };
  }
  /** the cells' attributes from the instance at in the buffer: aCell (the cell, the subcell, the sine) and aBase (its block's first row) */
  private pointAtCells(at: number): void {
    const gl = this.gl;
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, CELL_FLOATS * 4, at * CELL_FLOATS * 4);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, CELL_FLOATS * 4, at * CELL_FLOATS * 4 + 16);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, CELL_FLOATS * 4, at * CELL_FLOATS * 4 + 20);
  }
  /** what a draw of the blades says to the table's bake and to the blades alike: its ring and its band */
  private grassUniforms(p: Prog, d: GrassDraw): void {
    const gl = this.gl;
    const { segs } = RINGS[d.k] as { end: number; segs: number };
    const ring = ringOf(d.k);
    if (!ring) throw new Error(`the grass has no ring ${d.k} within its reach`);
    const { cell, near, far, band } = ring;
    gl.uniform1f(this.loc(p, 'uCell'), cell);
    gl.uniform1f(this.loc(p, 'uSegs'), segs);
    gl.uniform1f(this.loc(p, 'uSub'), subdivisions(cell));
    gl.uniform1f(this.loc(p, 'uParts'), d.parts);
    gl.uniform3f(this.loc(p, 'uRing'), near, far, D0 * GRASS_DENSITY * cell * cell);
    gl.uniform4f(this.loc(p, 'uBand'), ...band);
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
    gl.uniform4f(this.loc(p, 'uWedge'), ...this.grassWedge);
    gl.uniform1i(this.loc(p, 'uHeads'), 0);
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
    // the seed heads, in the rings near enough to show one
    gl.uniform1i(this.loc(p, 'uHeads'), 1);
    for (const d of this.grassDraws) {
      if ((ringOf(d.k)?.near ?? 0) * this.pxDetail() > (1.25 * HEAD_LONG) / 3) continue;
      this.grassUniforms(p, d);
      this.pointAtCells(d.at);
      const heads = Math.ceil(d.slots / 3 / HEAD_EVERY);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, heads * HEAD_CORNERS, d.n);
    }
    gl.bindVertexArray(null);
  }
  /** The wildflowers, from the blades' table: each by the first blade of a tuft, the first tufts by rank. */
  private drawFlowers(): void {
    const gl = this.gl;
    const p = this.flowerProg;
    if (!p || !this.meadow || !this.bladeTable) return;
    this.textures.use(p);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform4f(this.loc(p, 'uWedge'), ...this.grassWedge);
    gl.bindVertexArray(this.grassVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grassCells);
    for (const d of this.grassDraws) {
      const ring = ringOf(d.k);
      const size = 0.1 / ((ring?.near ?? 0) * this.pxDetail() + 1e-9); // pixels across, at the most
      if (!ring || size < 2.1) continue; // (flowerSeen: none is drawn)
      this.grassUniforms(p, d);
      this.pointAtCells(d.at);
      const level = size > 40 ? 0 : size > 6 ? 1 : 2;
      gl.uniform1i(this.loc(p, 'uLevel'), level);
      const tufts = (D0 * GRASS_DENSITY * ring.cell ** 2) / 3 / subdivisions(ring.cell) ** 2 / d.parts;
      const n = Math.min(Math.ceil(FLOWER_SHARE * tufts) + 1, d.slots / 3);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, n * FLOWER_CORNERS[level], d.n);
    }
    gl.bindVertexArray(null);
  }
  /** Seeds and dusk fireflies blend over the ground before the tree crowns. */
  private drawAirborne(): void {
    const p = this.airborneProg;
    if (!p) return;
    const gl = this.gl;
    this.textures.use(p);
    gl.uniform1f(this.loc(p, 'uPixelScale'), this.canvas.height / (2 * Math.tan(this.fov / 2)));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, AIRBORNE_POINTS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  get meshSize(): string {
    return `${MESH_ROWS} x ${MESH_COLS}`;
  }
}

/** ring k of the grass, or undefined past the grass's reach. Its blades come in over the last fifth of the ring before, and go out over its own last fifth, or (the ring the reach cuts) over the
 * reach's last 40%: thinned by rank into the volume beneath, never cut at a line */
const ringOf = (k: number): Ring | undefined => {
  const ring = RINGS[k];
  if (!ring) throw new Error(`the grass has no ring ${k}`);
  const before = RINGS[k - 1]?.end ?? 0;
  const R = GRASS_REACH;
  const near = 0.8 * before;
  if (near >= R) return undefined;
  const last = k === RINGS.length - 1;
  const out = ring.end > R ? [0.6 * R, R] : last ? [0, 0] : [0.8 * ring.end, ring.end];
  return {
    near,
    far: Math.min(ring.end, R),
    cell: CELL0 * 2 ** k,
    band: [near, before, out[0] as number, out[1] as number],
  };
};
/** a block's name in the pool: its ring, the cell's world index, the subcell and which of its 1, 4 or 16 parts (the indices within 2^17 of zero, the subcell under 256, fewer than 16 rings: 53 bits, all a number holds) */
const blockKey = (k: number, i: number, j: number, sub: number, parts: number, part: number): number => {
  const OFF = 131072;
  if (Math.abs(i) >= OFF || Math.abs(j) >= OFF || sub >= 256 || k >= 16)
    throw new Error(`blade cell ${k}/${i}/${j}/${sub} is out of the blade pool's key range`);
  const which = (parts === 1 ? 0 : parts === 4 ? 1 : 5) + part;
  return (((k * 2 * OFF + i + OFF) * 2 * OFF + j + OFF) * 256 + sub) * 32 + which;
};
