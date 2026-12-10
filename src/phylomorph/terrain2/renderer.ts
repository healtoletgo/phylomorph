// The renderer as plain calls in the page (no worker). One vocabulary: eye, view, level, place; metres; -Z north.
import type { Config, View } from './config.ts';

export type Part = 'land' | 'sea' | 'place' | 'sky' | 'time';
export type State = {
  phase: string;
  eye: [number, number, number];
  places: { label: string; x: number; y: number; z: number }[];
  sky: { compileMs: number; k: number; size: number[]; cubeDraws: number; cubePerSecond: number };
  notes: string[];
};

import { createLevels } from './levels.ts';
import { createMesh } from './mesh.ts';
import { lakes, type Place, peak } from './places.ts';
import { limits, problem, problems } from './problems.ts';
import { createShade } from './shade.ts';
import { createSky } from './sky.ts';
import { type Light, lightAt } from './sun.ts';
import { type Weather, type Wx, weatherOf } from './weather.ts';

const EYE = 1.7; // a standing person's eyes above the ground, metres
const MAP_M = 4000; // the survey's width: the land round the middle

/** the share of the canvas the sky is drawn at, as terrain/ (its canvas ratio is capped at 1.5; the governor will own this, stage 10) */
const skyScale = () => 0.55;
/** the canvas's pixel ratio: never above 1.5, as terrain/ (a phone at 3 draws 4 times the pixels for little to see) */
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.5);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const resolve = (w: Config['place'], found: Place[]): { x: number; z: number; name?: string } => {
  if (typeof w === 'string') {
    const p = found.find((q) => q.label === w);
    return { x: p?.x ?? 0, z: p?.z ?? 0, name: w };
  }
  const a = (w.angle * Math.PI) / 180;
  return { x: w.distance * Math.cos(a), z: w.distance * Math.sin(a) };
};

export function createRenderer(canvas: HTMLCanvasElement, mark: (name: string) => void = () => {}) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) {
    problem('WebGL2 is not available');
    throw new Error('WebGL2 is not available');
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    problem('the graphics context was lost');
  });
  let last = null as Config | null;
  let changed: Part[] = [];
  let view: View = { yaw: 0, pitch: 0, fov: 60 };
  const notes: string[] = [];
  const levels = createLevels(gl, mark);
  const shade = createShade(gl, levels.textures);
  const mesh = createMesh(gl, levels.textures, shade.textures);
  const sky = createSky(gl, canvas, (ok) => {
    if (!ok) problem('the sky could not be compiled on this device');
    draw();
  });
  let light: Light = lightAt(0);
  let weather: Weather = weatherOf(undefined, 12);
  let baked = ''; // the sun the shade was last baked for
  let lastBake = -1e9;
  let timer = 0;
  let eye: [number, number, number] = [0, 0, 0];
  let places: State['places'] = [];
  let svKey = '';
  let sv: ReturnType<typeof levels.survey> | null = null;

  /** the shade for the current sun, if it is not the one baked; a moving sun bakes at most 5 times a second, and once more when it stops */
  const relight = (force = false) => {
    const key = `${light.dir.map((x) => x.toFixed(4))}`;
    if (!force && key === baked) return;
    const wait = lastBake + 200 - performance.now();
    if (!force && wait > 0) {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0;
          relight();
          draw();
        }, wait);
      return;
    }
    shade.bake(light.dir);
    baked = key;
    lastBake = performance.now();
  };

  /** a new world: survey, then the eye, then the stack (levels round the eye, the mesh baked from them); a place is a world, so moving is a new one */
  const world = (config: Config) => {
    const sea = config.sea;
    const k = JSON.stringify(config.land);
    if (!sv || k !== svKey) {
      sv = levels.survey(config.land, MAP_M);
      svKey = k;
    }
    const found = [peak(sv, sea), ...lakes(sv, sea)].filter((p) => p !== null);
    const at = resolve(config.place, found);
    notes.length = 0;
    notes.push(...sv.notes, ...levels.bake(config.land, [at.x, at.z]).notes);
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
      const top = found.find((p) => p.label === 'peak');
      if (top) [top.x, top.z] = [at.x, at.z];
      levels.bake(config.land, [at.x, at.z]);
    }
    const spots = [{ label: 'centre', x: 0, z: 0 }, ...found, { label: 'above', x: 0, z: 0 }];
    const ground = levels.sample([...spots.map((p) => [p.x, p.z] as [number, number]), [at.x, at.z]]);
    const stand = (i: number) => Math.max(ground[i] as number, sea) + EYE;
    const lake = (p: Place) => p.label.startsWith('lake');
    places = spots.map((p, i) => ({
      ...p,
      y: p.label === 'above' ? Math.max(ground[0] as number, sea) + 2 * MAP_M : lake(p) ? sea + EYE : stand(i),
    }));
    const named = places.find((p) => p.label === at.name);
    eye = [at.x, named ? named.y : stand(spots.length), at.z];
    mesh.bake([at.x, at.z]);
    light = lightAt(config.time, config.sky as never);
    relight(true);
  };

  let clock = 0; // seconds: the loop's, the sky's and the land's one clock
  const draw = (t = clock) => {
    clock = t;
    const dpr = pixelRatio();
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    sky.scale = skyScale();
    sky.set(last?.sky as never, last?.time ?? 12);
    sky.draw(view, eye[1] - Math.max(0, last?.sea ?? 0), t);
    const wx = {
      ...sky.water(),
      t: t % 4096, // the library's clock, so a flash on the land is the sky's
      vis: weather.vis,
      fogK: weather.fogK,
      thunder: weather.thunder,
      pRain: weather.rain,
      pSnow: weather.snow,
    } as Wx;
    mesh.draw(eye[1], [eye[0], eye[2]], light, view, w, h, sky, last?.sea ?? 0, wx);
  };

  /** keeps the last config and records what changed against it */
  const setConfig = (config: Config): Part[] => {
    const next: [Part, unknown, unknown][] = [
      ['land', config.land, last?.land],
      ['sea', config.sea, last?.sea],
      ['place', config.place, last?.place],
      ['sky', config.sky, last?.sky],
      ['time', config.time, last?.time],
    ];
    changed = next.filter(([, a, b]) => !last || !same(a, b)).map(([n]) => n);
    last = config;
    if (changed.includes('sky') || changed.includes('time')) weather = weatherOf(config.sky as never, config.time);
    if (changed.includes('land') || changed.includes('place')) world(config);
    else if (changed.includes('time') || changed.includes('sky')) {
      light = lightAt(config.time, config.sky as never);
      relight();
    }
    draw();
    return changed;
  };

  return {
    setConfig,
    setView(v: View) {
      view = v;
      draw();
    },
    /** a place by its label is a new world: the same config with that place */
    go(label: string) {
      if (last) setConfig({ ...last, place: label });
    },
    tris: mesh.tris,
    sample(points: [number, number][]): number[] {
      return levels.sample(points);
    },
    setTime(hours: number) {
      if (last) setConfig({ ...last, time: hours });
    },
    /** ms to bake every level's shade, the GPU finished */
    shadeMs(): number {
      const px = new Uint8Array(4);
      const a = performance.now();
      shade.bake(light.dir);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return Number((performance.now() - a).toFixed(1));
    },
    state(): State {
      return {
        phase: 'ready',
        eye: [eye[0], eye[1], eye[2]],
        places,
        notes: [...notes, ...limits, ...problems],
        sky: sky.state(),
      };
    },
    changed: () => changed,
    view: () => view,
    draw,
    /** ms per frame, median of n, each read back so the GPU has finished */
    perf(n = 30): { draw: number; sky: number; cube: number } {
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
      // the sky pass alone: the same frame with only the sky drawn
      const only = med(() => {
        sky.scale = skyScale();
        sky.set(last?.sky as never, last?.time ?? 12);
        sky.draw(view, eye[1] - Math.max(0, last?.sea ?? 0));
      });
      return { draw: all, sky: only, cube: sky.cubeCost() };
    },
    /** estimate of GPU memory (MB): the canvas's colour buffer for now */
    mem(): { total: number } {
      return {
        total: Number(((canvas.width * canvas.height * 4 * 2 + levels.bytes() + shade.bytes()) / 1048576).toFixed(1)),
      };
    },
  };
}
