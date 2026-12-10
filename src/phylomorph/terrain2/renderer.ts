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
  places: { label: string; x: number; z: number }[];
  notes: string[];
};

import { createLevels } from './levels.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createRenderer(canvas: HTMLCanvasElement, mark: (name: string) => void = () => {}) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('WebGL2 is not available');
  let last = null as Config | null;
  let changed: Part[] = [];
  let view: View = { yaw: 0, pitch: 0, fov: 60 };
  const notes: string[] = [];
  const levels = createLevels(gl, mark);
  let eye: [number, number] = [0, 0];

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1); // black until the sky stage
    gl.clear(gl.COLOR_BUFFER_BIT);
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
      if (changed.includes('land') || changed.includes('place')) {
        const a = ((c.angle ?? 0) * Math.PI) / 180;
        eye = [(c.distance ?? 0) * Math.cos(a), (c.distance ?? 0) * Math.sin(a)];
        notes.length = 0;
        notes.push(...levels.bake(config.land, eye).notes);
      }
      draw();
      return changed;
    },
    setView(v: View) {
      view = v;
      draw();
    },
    sample(points: [number, number][]): number[] {
      return levels.sample(points);
    },
    state(): State {
      return { phase: 'ready', eye: [eye[0], 0, eye[1]], places: [], notes };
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
