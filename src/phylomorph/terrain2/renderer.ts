// The renderer as plain calls in the page (no worker). One vocabulary: eye, view, level, place; metres; -Z north.
export type Config = {
  version?: number;
  land?: unknown;
  sea?: number;
  sky?: unknown;
  camera?: { mode?: string; x?: number; z?: number; yaw?: number; pitch?: number; time?: number };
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

const SKY: [number, number, number] = [0.45, 0.62, 0.85];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) throw new Error('WebGL2 is not available');
  let last = null as Config | null;
  let changed: Part[] = [];
  let view: View = { yaw: 0, pitch: 0, fov: 60 };
  const notes: string[] = [];

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(SKY[0], SKY[1], SKY[2], 1);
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
        ['place', [c.mode, c.x, c.z], [p.mode, p.x, p.z]],
        ['sky', config.sky, last?.sky],
        ['time', c.time, p.time],
      ];
      changed = next.filter(([, a, b]) => !last || !same(a, b)).map(([k]) => k);
      last = config;
      draw();
      return changed;
    },
    setView(v: View) {
      view = v;
      draw();
    },
    sample(points: [number, number][]): number[] {
      return points.map(() => 0);
    },
    state(): State {
      return { phase: 'ready', eye: [0, 0, 0], places: [], notes };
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
      return { total: Number(((canvas.width * canvas.height * 4 * 2) / 1048576).toFixed(1)) };
    },
  };
}
