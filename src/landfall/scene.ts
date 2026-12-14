// The spine: one field, baked into the eye grid's store, tailed in the fragment, drawn as one log-polar mesh under a sky.
// Two caches count their work: programs by the shape hash, bakes by the value hash (plus the eye). Changing a constant is a bake
// miss and a program hit.

import { Cache } from './cache.ts';
import {
  add,
  cone,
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
import { DU, MESH_COLS, MESH_ROWS, meshIndices, NT, NU, R0 } from './grid.ts';
import { info, problem } from './log.ts';
import * as shaders from './shaders.ts';
import { createSky } from './sky/sky.ts';
import { lightAt } from './sky/sun.ts';
import { airOf } from './sky/weather.ts';

const EYE_HEIGHT = 1.7; // metres above the ground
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

export class Spine {
  readonly programs = new Cache<Prog>('programs', 16, (p) => p.gl.deleteProgram(p.program));
  readonly bakes: Cache<WebGLTexture>;
  private readonly frame: FrameBlock;
  private readonly textures: Textures;
  private readonly sky: ReturnType<typeof createSky>;
  private light = { dir: [0, 1, 0], sun: [1, 1, 1], beta: 0, cover: 0 };
  private readonly fbo: WebGLFramebuffer;
  private readonly mesh: { vao: WebGLVertexArrayObject; count: number };
  private readonly constants: WebGLTexture;
  private constantsSize = [0, 0] as [number, number];
  private lowered: Lowered | undefined;
  private matterK: number[] = []; // the ground's matter, then the river's, packed after the field's constants (see packMatter)
  private riverAt = -1; // the index of the river's matter in the constants, or -1
  private look: Pick<World, 'sea' | 'ocean' | 'air' | 'horizon' | 'zenith'> | undefined;
  private root: Node | undefined;
  private bakeProg: Prog | undefined;
  private groundProg: Prog | undefined;
  private eye: [number, number] = [0, 0];
  private ground = 0; // height at the eye (the CPU body of the field)
  private frames = 0;
  time = 0;
  fov = (60 * Math.PI) / 180; // vertical, radians
  camera: Camera = { yaw: 0, pitch: 0.02 };

  private readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  constructor(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement) {
    this.gl = gl;
    this.canvas = canvas;
    if (!gl.getExtension('EXT_color_buffer_float'))
      throw new Error('this browser cannot render to float textures (EXT_color_buffer_float), which the store needs');
    this.bakes = new Cache<WebGLTexture>('bakes', 12, (t) => gl.deleteTexture(t));
    this.frame = new FrameBlock(gl);
    this.textures = new Textures(gl);
    // the sky is Terrain's library as it is: the cube, the ambient light and the clouds it draws, for the same day as Landfall's default (Jun 21, 10 am, latitude 49)
    this.sky = createSky(
      gl,
      canvas,
      (ok) => {
        if (!ok)
          problem('compiling the sky library', new Error('the sky library did not link (see the browser console)'));
      },
      () => {},
    );
    // the weather is the old v8's own (a few cumulus, a light wind, 300 km of sight) until the scene text carries it
    this.sky.set({
      sky: { weather: { clouds: { cumulus: 0.12 }, windSpeed: 3, visibility: 300 } },
      hours: 10,
      date: '2026-06-21',
      lat: 49,
    });
    const l = lightAt(this.sky.current);
    const air = airOf(this.sky.current);
    this.light = { dir: l.dir, sun: l.sun, beta: air.beta, cover: air.cover };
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
    gl.bindVertexArray(null);
    this.mesh = { vao, count: idx.length };
    this.textures.set('uConstants', constants);
    checkError(gl, 'setting up the spine');
  }

  /** A new world: its look goes to the frame block (no recompile, no re-bake), its ground height is the field. */
  setWorld(w: World): void {
    this.look = w;
    const ground = packMatter(w.matter);
    this.matterK = w.river ? [...ground, ...packMatter(w.river)] : ground;
    this.riverAt = w.river ? ground.length : -1;
    this.setField(w.height);
  }
  /** A new field: lowered, its program found by the shape hash, its constants uploaded, its store found by the value hash. */
  setField(root: Node): void {
    const l = lower(root);
    this.root = root;
    this.lowered = l;
    this.uploadConstants(this.allConstants(l));
    this.bakeProg = this.programs.get(`bake:${l.shape}`, () => {
      const s = shaders.bake(l);
      return program(this.gl, 'bake', s.vs, s.fs);
    });
    this.groundProg = this.programs.get(`ground:${l.shape}`, () => {
      const s = shaders.ground(l);
      return program(this.gl, 'ground', s.vs, s.fs);
    });
    this.ground = evalField(root, this.eye);
    this.ensureStore();
    info(`field shape ${l.shape.slice(0, 6)} value ${l.value.slice(0, 6)}: ${this.counters()}`);
  }
  setEye(x: number, z: number): void {
    this.eye = [x, z];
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
    const all = new Float32Array(l.constants.length + this.matterK.length);
    all.set(l.constants);
    all.set(this.matterK, l.constants.length);
    return all;
  }

  private uploadConstants(k: Float32Array): void {
    const gl = this.gl;
    const h = Math.max(1, Math.ceil(k.length / CONST_W));
    const data = new Float32Array(CONST_W * h);
    data.set(k);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.constants);
    if (this.constantsSize[0] === CONST_W && this.constantsSize[1] === h)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CONST_W, h, gl.RED, gl.FLOAT, data);
    else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CONST_W, h, 0, gl.RED, gl.FLOAT, data);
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
    this.textures.set(
      'uWater',
      this.bakes.get(`water:${l.value}|${eye}`, () => this.bake(water, 'water')),
    );
    const shade = this.programs.get('shade', () => {
      const sh = shaders.shade();
      return program(this.gl, 'shade', sh.vs, sh.fs);
    });
    this.textures.set(
      'uShade',
      this.bakes.get(`shade:${l.value}|${eye}`, () => this.bake(shade, 'shade', undefined, true)),
    );
  }
  /** Bake a program to a texture: the grid's size, or `size` (a course's samples, a row); `derived`: the slope and cavity, half-float, read bilinear. */
  private bake(p: Prog, what: string, size?: [number, number], derived = false): WebGLTexture {
    const t0 = performance.now();
    const gl = this.gl;
    this.writeFrame(); // the bake reads the grid and the origin from the frame block
    const t = gl.createTexture();
    if (!t) throw new Error('bake: could not create the store texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    const [w, h] = size ?? [NU + 1, NT];
    gl.texStorage2D(gl.TEXTURE_2D, 1, derived ? gl.RGBA16F : gl.R32F, w, h);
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
      info(`baked ${what}: ${(performance.now() - t0).toFixed(0)} ms`);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    return t;
  }

  private writeFrame(): void {
    const f = this.frame;
    const { yaw, pitch } = this.camera;
    const cp = Math.cos(pitch);
    const fwd = [cp * Math.cos(yaw), Math.sin(pitch), cp * Math.sin(yaw)];
    const right = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const [fx = 0, fy = 0, fz = 0] = fwd;
    const [rx = 0, ry = 0, rz = 0] = right;
    const up = [ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx]; // right x forward
    const eye = [this.eye[0], this.ground + EYE_HEIGHT, this.eye[1]];
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const proj = perspective(this.fov, aspect, 0.3, 200_000);
    f.set('viewProj', mul(proj, lookAlong(eye, fwd, right, up)));
    f.set('eye', [...eye, 0]);
    f.set('origin', [this.eye[0], this.eye[1], this.ground, this.time]);
    f.set('sun', [...this.light.dir, 0]);
    f.set('light', [...this.light.sun, this.light.beta]);
    f.set('weather', [this.light.cover, (eye[1] ?? 0) - (this.look?.sea ?? 0), 0, 0]);
    f.set('grid', [R0, DU, NU, NT]);
    f.set('view', [(2 * Math.tan(this.fov / 2)) / this.canvas.height, 1, Math.tan(this.fov / 2), aspect]);
    f.set('camF', [...fwd, 0]);
    f.set('camR', [...right, 0]);
    f.set('camU', [...up, 0]);
    const w = this.look;
    if (w) {
      const base = this.lowered?.constants.length ?? 0;
      f.set('matter', [base, this.matterK[5] ?? 0, this.riverAt < 0 ? -1 : base + this.riverAt, 0]);
      f.set('sea', [w.sea, ...w.ocean.color]);
      f.set('seaFeel', [w.ocean.roughness, w.ocean.transmission, 0, 0]);
      f.set('air', [...w.air.color, 0]);
    }
    f.upload();
  }

  /** One drawn frame: the frame block once, then the passes. */
  draw(): void {
    const gl = this.gl;
    if (!this.groundProg) throw new Error('no field set');
    this.writeFrame();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky: Terrain's library draws it (compass degrees for the view), and its light is read by the ground
    gl.disable(gl.DEPTH_TEST);
    const deg = 180 / Math.PI;
    this.sky.scale = 0.5;
    this.sky.draw(
      { yaw: this.camera.yaw * deg + 90, pitch: this.camera.pitch * deg, fov: this.fov * deg },
      Math.max(1, this.ground + EYE_HEIGHT - (this.look?.sea ?? 0)),
      this.time,
    );
    this.textures.set('uAmb', this.sky.ambient);
    this.textures.set('uCube', this.sky.cube);
    // ground
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    this.textures.use(this.groundProg);
    gl.bindVertexArray(this.mesh.vao);
    gl.drawElements(gl.TRIANGLES, this.mesh.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (this.frames++ < 3) checkError(gl, 'drawing a frame');
  }
  get meshSize(): string {
    return `${MESH_ROWS} x ${MESH_COLS}`;
  }
}
