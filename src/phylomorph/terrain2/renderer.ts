// The renderer as plain calls in the page (no worker). One vocabulary: eye, view, level, place; metres; -Z north.
export type Config = {
  version?: number;
  land?: unknown;
  sea?: number;
  sky?: unknown;
  camera?: {
    mode?: string;
    distance?: number;
    angle?: number;
    x?: number;
    z?: number;
    yaw?: number;
    pitch?: number;
    time?: number;
  };
  [k: string]: unknown;
};
export type View = { yaw: number; pitch: number; fov: number };
export type Part = 'land' | 'sea' | 'place' | 'sky' | 'time';
export type State = {
  phase: string;
  eye: [number, number, number];
  places: { label: string; x: number; y: number; z: number }[];
  notes: string[];
};

import { createLevels } from './levels.ts';
import { createMesh } from './mesh.ts';
import { lakes, peak } from './places.ts';

const EYE = 1.7; // a standing person's eyes above the ground, metres
const MAP_M = 4000; // the survey's width: the land round the middle

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createRenderer(canvas: HTMLCanvasElement, mark: (name: string) => void = () => {}) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('WebGL2 is not available');
  let last = null as Config | null;
  let changed: Part[] = [];
  let view: View = { yaw: 0, pitch: 0, fov: 60 };
  const notes: string[] = [];
  const levels = createLevels(gl, mark);
  const mesh = createMesh(gl, levels.textures);
  let eye: [number, number, number] = [0, 0, 0];
  let places: State['places'] = [];

  /** a new world: survey, then the eye, then the stack (levels round the eye); the eye and the places stand on the finest ground */
  const world = (config: Config) => {
    const c = config.camera ?? {};
    const sea = config.sea ?? 0;
    const sv = levels.survey(config.land, MAP_M);
    const found = [peak(sv, sea), ...lakes(sv, sea)].filter((p) => p !== null);
    const a = ((c.angle ?? 0) * Math.PI) / 180;
    const ex = (c.distance ?? 0) * Math.cos(a);
    const ez = (c.distance ?? 0) * Math.sin(a);
    notes.length = 0;
    notes.push(...sv.notes, ...levels.bake(config.land, [ex, ez]).notes);
    const stand = (x: number, z: number) => Math.max(levels.sample([[x, z]])[0] as number, sea) + EYE;
    const top = found.find((p) => p.label === 'peak');
    if (top) {
      // the drawn summit: the highest texel of the finest level within ~30 m
      const pts: [number, number][] = [];
      for (let dx = -30; dx <= 30; dx++) for (let dz = -30; dz <= 30; dz++) pts.push([top.x + dx, top.z + dz]);
      const hs = levels.sample(pts);
      let k = 0;
      hs.forEach((v, i) => {
        if (v > (hs[k] as number)) k = i;
      });
      [top.x, top.z] = pts[k] as [number, number];
    }
    const at = (label: string, x: number, z: number, y = stand(x, z)) => ({ label, x, z, y });
    const ground = levels.sample([[0, 0]])[0] as number;
    places = [
      at('centre', 0, 0),
      ...found.map((p) => (p.label === 'peak' ? at(p.label, p.x, p.z) : at(p.label, p.x, p.z, sea + EYE))),
      at('above', 0, 0, Math.max(ground, sea) + 2 * MAP_M),
    ];
    eye = [ex, stand(ex, ez), ez];
  };

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.clearColor(0, 0, 0, 1); // black until the sky stage
    mesh.draw(eye, view, levels.org(), w, h);
  };

  return {
    /** keeps the last config and records what changed against it */
    setConfig(config: Config): Part[] {
      const c = config.camera ?? {};
      const p = last?.camera ?? {};
      const next: [Part, unknown, unknown][] = [
        ['land', config.land, last?.land],
        ['sea', config.sea, last?.sea],
        ['place', [c.mode, c.distance, c.angle], [p.mode, p.distance, p.angle]],
        ['sky', config.sky, last?.sky],
        ['time', c.time, p.time],
      ];
      changed = next.filter(([, a, b]) => !last || !same(a, b)).map(([k]) => k);
      last = config;
      if (changed.includes('land') || changed.includes('place')) world(config);
      draw();
      return changed;
    },
    setView(v: View) {
      view = v;
      draw();
    },
    /** moves the eye to a place by its label (the levels stay where they were baked) */
    go(label: string) {
      const p = places.find((q) => q.label === label);
      if (p) eye = [p.x, p.y, p.z];
      draw();
    },
    tris: mesh.tris,
    sample(points: [number, number][]): number[] {
      return levels.sample(points);
    },
    state(): State {
      return { phase: 'ready', eye: [eye[0], eye[1], eye[2]], places, notes };
    },
    changed: () => changed,
    view: () => view,
    draw,
    /** ms per frame, median of n, each read back so the GPU has finished */
    perf(n = 30): { draw: number } {
      const px = new Uint8Array(4);
      const t: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = performance.now();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        t.push(performance.now() - a);
      }
      t.sort((x, y) => x - y);
      return { draw: Number((t[t.length >> 1] ?? 0).toFixed(1)) };
    },
    /** estimate of GPU memory (MB): the canvas's colour buffer for now */
    mem(): { total: number } {
      return { total: Number(((canvas.width * canvas.height * 4 * 2 + levels.bytes()) / 1048576).toFixed(1)) };
    },
  };
}
