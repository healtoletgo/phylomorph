// The renderer as plain calls in the page (no worker). One vocabulary: eye, view, level, place; metres; -Z north.
import { type Config, DEFAULT_VISIBILITY, seeded, type View, widestFov } from './config.ts';

export type Part = 'land' | 'sea' | 'seed' | 'place' | 'sky' | 'time' | 'journey';
export type State = {
  eye: [number, number, number];
  places: { label: string; x: number; y: number; z: number }[];
  tier: {
    n: number;
    pinned: boolean;
    timer: boolean;
    dpr: number;
    sky: number;
    fall: number;
    rays: boolean;
  };
  frames: number;
  busyMs: number;
  sky: { compileMs: number; k: number; size: number[]; cubeDraws: number; cubeStepMs: number; cubePerSecond: number };
  notes: string[];
};

import { aim, breathe, createFrame, frameBlock, R_MAX } from './frame.ts';
import { createGovernor, type Moves } from './governor.ts';
import { createGrass } from './grass.ts';
import { compileLand, createLevels } from './levels.ts';
import { TOUCH } from './math.ts';
import { createMesh, header } from './mesh.ts';
import { createMirror, MIRROR_MARGIN, mirrored, waterRows } from './mirror.ts';
import { createMsaa } from './msaa.ts';
import { createOverlay } from './overlay.ts';
import { createParticles } from './particles.ts';
import { createPasses } from './passes.ts';
import { lakes, peak, type Spot } from './places.ts';
import { bad, fatal, limits, note, problem, problems } from './problems.ts';
import { resolveRoutes } from './route.ts';
import { createShade } from './shade.ts';
import type { SimMaker } from './simtype.ts';
import { createSky } from './sky.ts';
import { WEATHER_PRESETS } from './skystate.ts';
import { lightAt } from './sun.ts';
import { createVeil } from './veil.ts';
import { airOf } from './weather.ts';

const EYE = 1.7; // a standing person's eyes above the ground, metres
const MAP_M = 4000; // the survey's width: the land round the middle

/** while only clouds (or the sea) drift and nothing else moves, a frame is drawn this often: a cloud crosses a pixel in seconds, so 15 a second reads as smooth drift at a quarter of 60 fps's cost */
const DRIFT_FPS = 15;

/** the same place: a name, or a distance and angle (a new world is a cost; a new object of the same place is not one) */
const samePlace = (a: Config['place'], b: Config['place'] | undefined) =>
  typeof a === 'string' || typeof b !== 'object' ? a === b : a.distance === b.distance && a.angle === b.angle;

/** the seeded land and its text, made once for a land and seed (a config edit that leaves them alone costs no more) */
let landFor: { land: Config['land']; seed: number; seeded: Config['land']; key: string } | null = null;
const landOf = (c: Config) => {
  if (!landFor || landFor.land !== c.land || landFor.seed !== c.seed) {
    const sd = seeded(c.land, c.seed);
    landFor = { land: c.land, seed: c.seed, seeded: sd, key: JSON.stringify(sd) };
  }
  return landFor;
};

const placeOf = (w: Config['place'], landmarks: Spot[]): { x: number; z: number; name?: string } => {
  if (typeof w === 'string') {
    const p = landmarks.find((q) => q.label === w);
    if (!p && w !== 'centre' && w !== 'above') note(`there is no "${w}" on this land: the eye stays at the centre`);
    return { x: p?.x ?? 0, z: p?.z ?? 0, name: w };
  }
  const a = (w.angle * Math.PI) / 180;
  return { x: w.distance * Math.cos(a), z: w.distance * Math.sin(a) };
};

export function createRenderer(
  canvas: HTMLCanvasElement,
  mark: (name: string) => void = () => {},
  options: { sim?: SimMaker; simReach?: number } = {},
) {
  let why = '';
  canvas.addEventListener('webglcontextcreationerror', (e) => {
    why = (e as WebGLContextEvent).statusMessage;
  });
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) {
    fatal(`WebGL2 is not available${why ? `: ${why}` : ''}`);
    throw new Error('WebGL2 is not available');
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fatal('the graphics context was lost');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    fatal('the graphics context was restored, but the land and sky are not rebuilt: reload if the picture is wrong');
  });
  let errorAt = 0;
  const GL_ERRORS: Record<number, string> = {
    1280: 'INVALID_ENUM',
    1281: 'INVALID_VALUE',
    1282: 'INVALID_OPERATION',
    1285: 'OUT_OF_MEMORY',
    1286: 'INVALID_FRAMEBUFFER_OPERATION',
    37442: 'CONTEXT_LOST_WEBGL',
  };
  /** about once a second: the GL errors raised since the last look, each named, with the frame */
  const glErrors = (ms: number) => {
    if (ms - errorAt < 1000) return;
    errorAt = ms;
    for (let i = 0; i < 8; i++) {
      const e = gl.getError();
      if (e === gl.NO_ERROR) break;
      problem(`GL error ${GL_ERRORS[e] ?? `0x${e.toString(16)}`} (frame ${frames})`);
    }
  };
  let last = null as Config | null;
  let landKey = ''; // the last config's seeded land, as text
  let changed: Part[] = [];
  let view: View = { yaw: 0, pitch: 0, fov: 60 };
  const notes: string[] = [];
  const levels = createLevels(gl, mark);
  const shade = createShade(gl, levels.textures);
  const mesh = createMesh(gl, levels.textures, shade.textures, shade.far, levels.material, options.sim);
  const fall = createParticles(gl, levels.textures, header({ stage: 'bake' }));
  const grass = createGrass(gl, levels.textures, header({ stage: 'bake' }), levels.material);
  let grassOn = false; // the land names `material: 'grass'` somewhere
  const veil = createVeil(gl);
  const msaa = createMsaa(gl);
  const overlay = createOverlay(gl);
  const mirror = createMirror(gl);
  const passes = createPasses(gl);
  const gov = createGovernor(gl, TOUCH, () => {
    applySky();
    dirty = true;
  });
  const sky = createSky(
    gl,
    canvas,
    (ok) => {
      if (!ok) problem('the sky could not be compiled on this device');
      draw();
    },
    () => {
      dirty = true; // the catalogue has arrived
    },
    passes.part,
  );
  const frame = createFrame(lightAt(sky.current), airOf(sky.current)); // what a frame reads: the camera each frame, the light and air when the sky is set (applySky)
  const image = createFrame(lightAt(sky.current), airOf(sky.current)); // the same, from the eye's image below the sea (the water's mirror)
  let skyMoves = false; // the sky moves by itself
  let baked = ''; // the sun the shade was last baked for
  let lastBake = -1e9;
  let timer = 0;
  let eye: [number, number, number] = [0, 0, 0];
  let places: State['places'] = [];
  let dirty = true; // something changed since the last frame
  let frames = 0; // frames drawn
  let busyMs = 0; // JS time spent in draw
  let lastAt = -1e9; // the loop's time of the last frame, ms
  let mirrorShare: number | null = null; // a check's own share for the mirror (null: the governor's)
  let mirrorOn = true; // the water's mirror is made (a read for checks switches it off: its cost is the frame's with it less the frame's without)
  let seaShows = true; // the water is above some of the land: it ripples
  let svKey = '';
  let previewed = false; // the levels were last baked as a preview
  let sv: ReturnType<typeof levels.survey> | null = null;

  const sunKey = () => `${frame.light.dir.map((x) => x.toFixed(4))}`;
  /** the shade for the current sun, baked now */
  const rebake = () => {
    shade.bake(frame.light.dir);
    baked = sunKey();
    lastBake = performance.now();
  };
  /** the shade for the current sun, if it is not the one baked; a moving sun bakes at most 5 times a second, and once more when it stops */
  const relight = () => {
    const key = sunKey();
    if (key === baked) return;
    const wait = lastBake + 200 - performance.now();
    if (wait > 0) {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0;
          relight();
          draw();
        }, wait);
      return;
    }
    rebake();
  };

  /** a new world: survey, then the eye, then the stack (levels round the eye, the mesh baked from them); a place is a world, so moving is a new one */
  const world = (config: Config, preview = false) => {
    const sea = config.sea;
    const { seeded: land, key: k } = landOf(config);
    const routed = resolveRoutes(land, (l, ext) => levels.survey(compileLand(l), ext)); // before the survey: the courses of the paths that follow low ground
    if (!sv || (k !== svKey && !preview)) {
      // a preview keeps the last survey (the landmarks and the eye's ground are read from it): the exact one comes with the exact bake
      sv = levels.survey(compileLand(land), MAP_M);
      svKey = k;
    }
    let low = Infinity;
    for (const v of sv.h) if (v < low) low = v;
    seaShows = sea > low;
    const landmarks = [peak(sv, sea), ...lakes(sv, sea)].filter((p) => p !== null);
    const at = placeOf(config.place, landmarks);
    notes.length = 0;
    if (routed.found)
      notes.push(`routes: ${routed.found} course${routed.found === 1 ? '' : 's'} found in ${routed.ms.toFixed(0)} ms`);
    grassOn = JSON.stringify(land).includes('"material":"grass"');
    notes.push(...levels.bake(compileLand(land), [at.x, at.z], { preview }).notes); // the bake's notes are the survey's, and the levels' own
    if (at.name === 'peak') {
      // the drawn summit: the highest texel of the finest level within ~30 m, now that the levels are baked round the peak
      const pts: [number, number][] = [];
      for (let dx = -30; dx <= 30; dx++) for (let dz = -30; dz <= 30; dz++) pts.push([at.x + dx, at.z + dz]);
      const hs = levels.sample(pts);
      let j = 0;
      hs.forEach((v, i) => {
        if (v > (hs[j] as number)) j = i;
      });
      [at.x, at.z] = pts[j] as [number, number];
      const top = landmarks.find((p) => p.label === 'peak');
      if (top) [top.x, top.z] = [at.x, at.z];
      levels.bake(compileLand(land), [at.x, at.z], { preview });
    }
    const stops = [{ label: 'centre', x: 0, z: 0 }, ...landmarks, { label: 'above', x: 0, z: 0 }];
    // the ground the eye clears: the highest point within 12 m of it (on a steep slope the rising ground ahead would otherwise pass the eye)
    const ring: [number, number][] = [[0, 0]];
    for (const r of [6, 12])
      for (let a = 0; a < 8; a++) ring.push([r * Math.cos(a * 0.785398), r * Math.sin(a * 0.785398)]);
    const around = [...stops.map((p) => [p.x, p.z] as [number, number]), [at.x, at.z] as [number, number]];
    const hs = levels.sample(around.flatMap(([x, z]) => ring.map(([dx, dz]) => [x + dx, z + dz] as [number, number])));
    const ground = around.map((_, i) => Math.max(...hs.slice(i * ring.length, (i + 1) * ring.length)));
    const stand = (i: number) => Math.max(ground[i] as number, sea) + EYE;
    const lake = (p: Spot) => p.label.startsWith('lake');
    places = stops.map((p, i) => ({
      ...p,
      y: p.label === 'above' ? Math.max(ground[0] as number, sea) + aboveHeight() : lake(p) ? sea + EYE : stand(i),
    }));
    const named = places.find((p) => p.label === at.name);
    eye = [at.x, named ? named.y : stand(stops.length), at.z];
    const compiled = compileLand(land);
    mesh.setTail(compiled.fine.frag, compiled.uniforms);
    mesh.bake([at.x, at.z]);
    rebake();
  };

  const aboveHeight = () => {
    // Above: straight over the middle, high enough that the whole disc fits the narrower side of the widest view, looking down
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const t = Math.tan((widestFov(aspect) * Math.PI) / 360);
    return R_MAX / (t * Math.min(1, aspect));
  };

  /** the land from the eye's image below the sea into the mirror's target (false: no target here); the frame block is the camera's again after */
  const drawMirror = (w: number, h: number, share: number, rows: number): boolean => {
    if (!mirror.begin(w, h, share, rows)) return false;
    const m = mirrored(frame, image);
    frameBlock(gl).upload(m);
    mesh.drawLand(m, sky, true);
    mirror.end();
    frameBlock(gl).upload(frame);
    return true;
  };

  let clock = 0; // seconds: the loop's, the sky's and the land's one clock
  // The simulation's window (96 m) sits where the water in view is, not under the eye: from a hill the lake is a hundred metres off. Its centre is where the view's middle ray meets the sea (at most 70 m
  // ahead of the eye), on a lattice of 12 m (32 texels, so the window moves by whole texels) and held until the view asks for a place more than 18 m from it, so turning does not make it jump about.
  const SIM_REACH = options.simReach ?? 70;
  let focus: [number, number] | null = null;
  const simFocus = (): [number, number] => {
    const down = -frame.fwd[1];
    const flat = Math.hypot(frame.fwd[0], frame.fwd[2]);
    const reach = down > 0.01 && flat > 1e-6 ? Math.min(SIM_REACH, ((frame.eye[1] - frame.sea) / down) * flat) : 0;
    const wx = frame.eye[0] + (frame.fwd[0] / (flat || 1)) * reach;
    const wz = frame.eye[2] + (frame.fwd[2] / (flat || 1)) * reach;
    const snap = (v: number) => Math.round(v / 12) * 12;
    if (!focus || Math.abs(wx - focus[0]) > 18 || Math.abs(wz - focus[1]) > 18) focus = [snap(wx), snap(wz)];
    return focus;
  };
  const draw = (t = clock) => {
    clock = t;
    const a = performance.now();
    gov.begin();
    dirty = false;
    frames++;
    const dpr = Math.min(window.devicePixelRatio || 1, gov.knobs.dpr);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    sky.scale = gov.knobs.sky;
    const above = last?.place === 'above';
    // from Above the sky is black behind the land, as from space: only its light is made (the cube), and the stars the water reads
    passes.frame();
    passes.time('sky', () => sky.draw(view, eye[1] - Math.max(0, last?.sea ?? 0), t, !above));
    if (above) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    const sea = last?.sea ?? 0;
    aim(frame, view, eye, w, h, t, sea, gov.knobs.fall);
    passes.time('shadow', () => sky.shadow(eye, eye[1] - Math.max(0, sea), frame.shadow)); // the clouds' shadows, before the block that carries their place
    frameBlock(gl).upload(frame); // the one block land, water, fall and veil read
    // with rain or snow the land goes to a target first, then to the canvas with the veil over it
    mesh.setDetail(gov.knobs.detail);
    mesh.setVisibility(last?.visibility ?? DEFAULT_VISIBILITY);
    mesh.setFlow(last?.flow ?? 0, last?.land ?? []);
    mesh.setSurge(last?.surge ?? 0, last?.seed ?? 0);
    if (seaShows && !above) passes.time('sim', () => mesh.simulate(t, 1 / gov.knobs.detail, simFocus())); // the water's surface, to this clock (its own targets: before the frame's is bound)
    const gs = grassOn ? grass.ease(1, t) : 0;
    mesh.setGrass(gs);
    // the water's mirror: the land from the eye's image below the sea, where the sea shows and the eye is above it
    let share = 0;
    if (seaShows && !above && mesh.water && frame.eye[1] > sea) {
      const rows = waterRows(frame);
      share = rows > 0.01 && mirrorOn ? (mirrorShare ?? gov.knobs.mirror) : 0;
      if (share > 0 && !passes.time('mirror', () => drawMirror(w, h, share, rows))) share = 0;
    }
    mesh.setMirror(share > 0 ? mirror.texture : null, 1 / (MIRROR_MARGIN * Math.max(share, 1e-6)));
    const wet = frame.rain > 0.001 || frame.snow > 0.001;
    const through = passes.time('msaa', () => msaa.begin(w, h)); // the scene into a multisample target, resolved after the fall
    if (!through) {
      if (wet) veil.begin(w, h);
      else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, w, h);
      }
    }
    passes.time('land', () => {
      mesh.drawLand(frame, sky);
    });
    passes.time('water', () => mesh.drawWater(frame, sky));
    if (grassOn)
      passes.time('grass', () => grass.draw(mesh.centre, gs, gov.knobs.detail, frame, sky.ambient, sky.cube));
    passes.time('fall', () => fall.draw(frame));
    if (overlay.on)
      passes.time('overlay', () =>
        overlay.draw(w, h, w / Math.max(1, canvas.clientWidth), (i) => mesh.drawRockMask(i, sky)),
      );
    if (through) passes.time('msaa', () => msaa.end(w, h, wet ? veil.target(w, h) : null, wet));
    if (wet) passes.time('veil', () => veil.end(frame));
    passes.done();
    gov.end(a);
    busyMs += performance.now() - a;
  };

  /** the sky for the config and the tier: the library's rays are the tier's to switch off */
  const applySky = () => {
    const c = last?.sky;
    const name = c?.weather;
    if (typeof name === 'string' && !Object.hasOwn(WEATHER_PRESETS, name))
      note(`there is no weather called "${name}": the sky is drawn as clear`);
    sky.set({
      sky: gov.knobs.rays ? c : { ...c, rays: 0 },
      auroraSteps: gov.knobs.aurora,
      hours: last?.time ?? 12,
      seed: last?.seed ?? 0,
      date: last?.date,
      lat: last?.lat,
      journey: last?.journey,
    });
    // what the frame reads of the sky changes only here: worked out once
    breathe(frame, lightAt(sky.current), airOf(sky.current));
    const s = sky.current;
    const night = frame.starF > 0.01;
    skyMoves =
      s.cloudCover > 0.01 ||
      s.contrails > 0.001 ||
      Object.values(s.clouds).some((v) => v > 0.001) ||
      (['anvil', 'velum', 'lenticular'] as const).some((k) => s.features[k] > 0.001) ||
      (night && (s.celestial.aurora > 0.001 || s.celestial.meteors > 0));
  };

  /** whether anything on the page moves by itself: the sea, or a sky with clouds, contrails, and at night meteors or aurora (stars are fixed points); rain, snow and lightning are frame-by-frame */
  const drifting = () => seaShows || skyMoves;
  const falling = () => frame.rain > 0.001 || frame.snow > 0.001 || frame.thunder > 0.001;
  const swaying = () => grassOn && grass.invocations > 0; // the last frame drew blades: they move in the wind every frame (at the drift rate they would stutter)

  /** keeps the last config and records what changed against it */
  /** `preview`: the wide levels are baked coarser (a drag's rebuild); the next call without it bakes them exactly, even if the land is the same */
  const setConfig = (config: Config, opts?: { preview?: boolean }): Part[] => {
    const preview = opts?.preview === true;
    // parts differ by reference or by value (the page makes a new object only for what it changes), never by text
    const l = last;
    const key = landOf(config).key;
    changed = (
      [
        ['land', key !== landKey],
        [
          'sea',
          config.sea !== l?.sea ||
            config.flow !== l?.flow ||
            config.surge !== l?.surge ||
            config.visibility !== l?.visibility,
        ],
        ['seed', config.seed !== l?.seed],
        ['place', !samePlace(config.place, l?.place)],
        ['sky', config.sky !== l?.sky],
        ['time', config.time !== l?.time || config.date !== l?.date || config.lat !== l?.lat],
        ['journey', config.journey !== l?.journey], // alone: it drifts every frame, and only the stars' eye moves
      ] as [Part, boolean][]
    )
      .filter(([, differs]) => !l || differs)
      .map(([n]) => n);
    const prevSeed = last?.seed;
    last = config;
    landKey = key;
    if (changed.includes('sky') || changed.includes('time') || last.seed !== prevSeed) applySky(); // the seed's sky streams too
    if (changed.includes('journey') && !changed.includes('sky') && !changed.includes('time'))
      sky.setJourney(config.journey);
    const exact = !preview && previewed;
    previewed = preview;
    if (changed.includes('land') || changed.includes('place') || exact) world(config, preview);
    else if (changed.includes('time')) relight();
    dirty = true; // the page loop draws it, once, in its next frame
    return changed;
  };

  return {
    setConfig,
    setView(v: View) {
      if (bad(v, 'the view')) return;
      view = v;
      dirty = true;
    },
    /** from Above only: the eye moved, round the ground it looks at (the land seems to tilt); null puts it back over the middle */
    move(to: [number, number, number] | null) {
      if (to && bad(to, 'the eye')) return;
      const home = places.find((p) => p.label === 'above');
      eye = to ? [to[0], to[1], to[2]] : home ? [home.x, home.y, home.z] : eye;
      dirty = true;
    },
    /** from Above: the levels and the rings again, centred where the view looks (`x`, `z` metres); the eye stays */
    focus(x: number, z: number) {
      if (!last) return;
      levels.bake(compileLand(seeded(last.land, last.seed)), [x, z]);
      mesh.bake([x, z]);
      rebake();
      dirty = true;
    },
    /** the water simulation's window and steps run (a read for checks) */
    sim: () => mesh.sim(),
    /** the trenches that took the ground's level (levels.ts) */
    groundBeds: () => levels.groundBeds(),
    /** the rocks the land stands, drawn after it (Landfall's boulders and stones: too small for the rings) */
    setRocks(list: import('./rocks.ts').Rock[]) {
      mesh.setRocks(list);
      grass.setStones(list);
      dirty = true;
    },
    /** world-anchored strokes drawn after the scene against its depth (overlay.ts: segments in Terrain's world), or none */
    setOverlay(segments: Float32Array | null, outline: number | null = null) {
      overlay.set(segments);
      overlay.outline(outline);
      dirty = true;
    },
    /** draws the sea or not (a read for checks: the water's cost is the frame's with it less the frame's without) */
    seaDrawn(on: boolean) {
      mesh.water = on;
    },
    /** makes the water's mirror or not (a read for checks) */
    mirrorMade(on: boolean, share?: number) {
      mirrorOn = on;
      mirrorShare = share ?? null;
      dirty = true;
    },
    /** the passes' timer, for the bench: while it runs the governor's whole-frame query stands aside */
    passes: {
      start() {
        gov.quiet(true);
        passes.start();
      },
      async stop() {
        const out = await passes.stop();
        gov.quiet(false);
        return out;
      },
      get timer() {
        return passes.timer;
      },
    },
    /** what a picture taken now would still be missing: a frame to draw, the shade's bake, a program or catalogue arriving. Empty: it is the final picture for this view (the checks wait for that, not for a time) */
    waiting(): string[] {
      const out: string[] = [];
      if (dirty) out.push('a frame to draw');
      if (timer) out.push('the shade waits to be baked');
      if (sky.pending) out.push('the sky is still compiling or loading');
      if (sky.busy) out.push("the sky's light is still being drawn");
      return out;
    },
    /** ms of one draw of the land and sea into a 1x1 viewport (their vertex work: nearly every fragment is outside it) and in full, ten between fences, median of `n`; the canvas is left as it was drawn */
    landMs(n = 7): { vertex: number; full: number; tris: number } {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const w = canvas.width;
      const h = canvas.height;
      const REPEAT = 10; // the fence costs about a millisecond alone: ten draws between fences, divided
      const run = () => {
        for (let i = 0; i < REPEAT; i++) {
          mesh.drawLand(frame, sky);
          mesh.drawWater(frame, sky);
        }
      };
      gl.viewport(0, 0, 1, 1);
      const vertex = passes.median(run, n) / REPEAT;
      gl.viewport(0, 0, w, h);
      const full = passes.median(run, n) / REPEAT;
      return { vertex, full, tris: mesh.drawn };
    },
    /** ms of the water's mirror pass at the knob's (or a given) share and of the land pass, ten of each between fences, median of `n`: the mirror's cost against the land's, taken together */
    mirrorMs(n = 9, share = gov.knobs.mirror): { mirror: number; land: number; mirrorTris: number; landTris: number } {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const w = canvas.width;
      const h = canvas.height;
      const REPEAT = 10;
      const rows = waterRows(frame);
      const mirrorRun = () => {
        for (let i = 0; i < REPEAT; i++) drawMirror(w, h, share, rows); // (its own target stays bound: the fence reads it, so the work has to finish)
      };
      const landRun = () => {
        for (let i = 0; i < REPEAT; i++) mesh.drawLand(frame, sky);
      };
      const out = { mirror: 0, land: 0, mirrorTris: 0, landTris: 0 };
      const a: number[] = [];
      const b: number[] = [];
      for (let i = 0; i < n; i++) {
        a.push(passes.median(mirrorRun, 1) / REPEAT);
        b.push(passes.median(landRun, 1) / REPEAT);
      }
      const med = (x: number[]) => Number((x.sort((p, q) => p - q)[x.length >> 1] ?? 0).toFixed(2));
      drawMirror(w, h, share, rows);
      out.mirrorTris = mesh.drawn;
      mesh.drawLand(frame, sky);
      out.landTris = mesh.drawn;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      out.mirror = med(a);
      out.land = med(b);
      return out;
    },
    /** ms a fence alone costs on this device (every synchronous pass estimate carries it once) */
    fenceMs(): number {
      return passes.median(() => {}, 15);
    },
    /** something changed that the renderer cannot see (a resize): the next tick draws */
    invalidate() {
      dirty = true;
    },
    /** the page loop, every animation frame (ms): draws only when something changed, every frame while rain, snow, lightning or an easing weather last or blades are in view, else at the drift rate */
    tick(ms: number) {
      glErrors(ms);
      if (dirty || sky.busy || falling() || swaying() || (ms - lastAt >= 1000 / DRIFT_FPS - 2 && drifting())) {
        lastAt = ms;
        draw(ms / 1000);
      }
    },
    /** every tier the governor chose on its own this session: when, from which to which, and the frame times behind it */
    governor(): Moves {
      return gov.history;
    },
    /** the tier: read, or pin one (null lets the governor run again) */
    tier(pin?: number | null) {
      if (pin !== undefined) gov.pin(pin);
      return gov.tier;
    },
    /** a drag starts or ends: the tier does not change while one is down */
    hold(down: boolean) {
      gov.hold(down);
    },
    tris: mesh.tris,
    sample(points: [number, number][]): number[] {
      return levels.sample(points);
    },
    /** ms to bake every level's shade, the GPU finished */
    shadeMs(): number {
      const px = new Uint8Array(4);
      const a = performance.now();
      shade.bake(frame.light.dir);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return Number((performance.now() - a).toFixed(1));
    },
    state(): State {
      return {
        eye: [eye[0], eye[1], eye[2]],
        places,
        notes: [...notes, ...limits, ...problems],
        sky: sky.state(),
        tier: { n: gov.tier, pinned: gov.pinned, timer: gov.timer, ...gov.knobs },
        frames,
        busyMs: Number(busyMs.toFixed(1)),
      };
    },
    /** the sky's state now (the sun's and moon's bearings and heights) */
    skyNow: () => sky.current,
    /** the clouds' shadow map's layer (0 near, 1 far) as bytes (a read for checks only) */
    shadowMap: (k: number) => Array.from(sky.shadowMap(k)),
    /** the land's three ambient colours, linear: sky, ground, horizon (a read for checks only) */
    ambient: () => sky.ambientColours(),
    /** ms per frame, median of n, each read back so the GPU has finished */
    perf(n = 30): { draw: number; sky: number; water: number; cube: number; shadow: number; grassVertices: number } {
      const px = new Uint8Array(4);
      const med = (f: () => void) => {
        const t: number[] = [];
        for (let i = 0; i < n; i++) {
          const a = performance.now();
          f();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          t.push(performance.now() - a);
        }
        t.sort((x, y) => x - y);
        return Number((t[t.length >> 1] ?? 0).toFixed(1));
      };
      const all = med(draw);
      // the water alone: the frame minus the same frame with the sea not drawn (each median of n, read back)
      mesh.water = false;
      const dry = med(draw);
      mesh.water = true;
      // the sky pass alone: the same frame with only the sky drawn
      const only = med(() => {
        sky.scale = gov.knobs.sky;
        sky.draw(view, eye[1] - Math.max(0, last?.sea ?? 0));
      });
      return {
        draw: all,
        water: Number((all - dry).toFixed(2)),
        sky: only,
        cube: sky.cubeCost(),
        shadow: sky.shadowCost(eye, eye[1] - Math.max(0, last?.sea ?? 0)),
        grassVertices: grass.invocations,
      };
    },
    /** GPU memory in MB by part (what we allocate: the default framebuffer's colour and depth, the levels, the shade, the mesh's vertex and index buffers and the veil's target, the sky's target and cube); the survey is CPU memory; particles are drawn from instance ids and hold none */
    mem(): Record<string, number> {
      const mb = (b: number) => Number((b / 1048576).toFixed(2));
      const [sw, sh] = sky.state().size as [number, number];
      const cube = 128 * 128 * 4 * (6 * (4 / 3) + 1); // the cube with its mips and the face it is drawn on
      const parts = {
        canvas: mb(canvas.width * canvas.height * 8),
        levels: mb(levels.bytes()),
        shade: mb(shade.bytes()),
        material: mb(levels.materialBytes()),
        mesh: mb(mesh.bytes() + veil.bytes() + msaa.bytes() + mirror.bytes()),
        sky: mb(sw * sh * 4),
        cube: mb(cube),
        particles: 0,
      };
      return {
        total: Number(
          Object.values(parts)
            .reduce((x, y) => x + y, 0)
            .toFixed(1),
        ),
        ...parts,
        survey: mb(sv?.h.byteLength ?? 0),
      };
    },
  };
}
