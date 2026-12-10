// The passes' GPU time, where the device has a timer query: the frame's parts (sky, land, fall, veil) each timed on its own, for the bench (bench.ts).
// Off, `time` only calls its function. The governor's whole-frame query cannot be open at the same time (timer queries do not nest), so it stands aside while this is on.
import { note } from './problems.ts';

type Ext = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
export type Spread = { p50: number; p90: number; n: number };
export type PassTimes = {
  timer: boolean;
  passes: Record<string, Spread>;
  frame: Spread;
  disjoint: number;
  unread: number;
};

export const spread = (a: number[]): Spread => {
  const s = [...a].sort((x, y) => x - y);
  const at = (p: number) => Number((s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0).toFixed(2));
  return { p50: at(0.5), p90: at(0.9), n: s.length };
};

export function createPasses(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Ext | null;
  let on = false;
  let draw = 0; // which frame the next passes belong to
  let disjoint = 0;
  let waiting: { name: string; q: WebGLQuery; draw: number }[] = [];
  let by = new Map<string, number[]>();
  let whole = new Map<number, number>(); // a frame's passes summed
  /** the queries the GPU has finished (a disjoint one is thrown away) */
  const poll = () => {
    while (waiting.length && gl.getQueryParameter((waiting[0] as { q: WebGLQuery }).q, gl.QUERY_RESULT_AVAILABLE)) {
      const { name, q, draw: d } = waiting.shift() as (typeof waiting)[number];
      if (ext && gl.getParameter(ext.GPU_DISJOINT_EXT)) disjoint++;
      else {
        const ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
        const l = by.get(name) ?? [];
        l.push(ms);
        by.set(name, l);
        whole.set(d, (whole.get(d) ?? 0) + ms);
      }
      gl.deleteQuery(q);
    }
  };
  return {
    get timer(): boolean {
      return !!ext;
    },
    get on(): boolean {
      return on;
    },
    /** a frame begins: its passes are summed together */
    frame() {
      draw++;
    },
    /** runs `f`, timed as `name` while on */
    time<T>(name: string, f: () => T): T {
      if (!on || !ext) return f();
      const q = gl.createQuery() as WebGLQuery;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      try {
        return f();
      } finally {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        waiting.push({ name, q, draw });
        poll();
      }
    },
    start() {
      on = true;
      waiting = [];
      by = new Map();
      whole = new Map();
      disjoint = 0;
    },
    /** stops, waits (up to 3 s) for the GPU's last answers, and gives the spreads */
    async stop(): Promise<PassTimes> {
      on = false;
      const t0 = performance.now();
      while (waiting.length && performance.now() - t0 < 3000) {
        poll();
        await new Promise((r) => setTimeout(r, 30));
      }
      const unread = waiting.length;
      if (unread) note(`bench: ${unread} timer queries were not answered in 3 s and are left out`);
      for (const w of waiting) gl.deleteQuery(w.q);
      const passes: Record<string, Spread> = {};
      for (const [k, v] of by) passes[k] = spread(v);
      return { timer: !!ext, passes, frame: spread([...whole.values()]), disjoint, unread };
    },
  };
}
