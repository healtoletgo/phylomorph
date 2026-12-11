// The passes' GPU time, where the device has a timer query: the frame's parts (sky, land, fall, veil) each timed on its own, for the bench (bench.ts).
// Off, `time` only calls its function. The governor's whole-frame query cannot be open at the same time (timer queries do not nest), so it stands aside while this is on.
import { note } from './problems.ts';

type Ext = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
export type Spread = { p50: number; p90: number; n: number };
export type PassTimes = {
  timer: boolean;
  passes: Record<string, Spread>;
  /** each pass and the whole frame ('frame') timed on the CPU clock around a sync fence: an estimate, with no GPU timer needed */
  sync: Record<string, Spread>;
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
  let syncBy = new Map<string, number[]>();
  let frameAt = 0;
  const px = new Uint8Array(16);
  const px32 = new Float32Array(4);
  const px16 = new Uint16Array(4);
  /** waits for the GPU to finish what is queued: gl.finish, and a 1-pixel read of what is bound (WebKit may treat finish as a flush only) */
  const fence = () => {
    gl.finish();
    if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return;
    if (gl.getParameter(gl.SAMPLES) > 0) return; // a multisample target cannot be read (the finish above is the wait)
    const bound = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const f = bound ? (gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) as number) : gl.RGBA;
    const t = bound ? (gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) as number) : gl.UNSIGNED_BYTE;
    if (f !== gl.RGBA) return;
    if (t === gl.UNSIGNED_BYTE) gl.readPixels(0, 0, 1, 1, f, t, px);
    else if (t === gl.FLOAT) gl.readPixels(0, 0, 1, 1, f, t, px32);
    else if (t === gl.HALF_FLOAT) gl.readPixels(0, 0, 1, 1, f, t, px16);
  };
  const addSync = (name: string, ms: number) => {
    const l = syncBy.get(name) ?? [];
    l.push(ms);
    syncBy.set(name, l);
  };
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
      if (on) {
        fence();
        frameAt = performance.now();
      }
    },
    /** the frame's draw calls are done: its synchronous total */
    done() {
      if (!on) return;
      fence();
      addSync('frame', performance.now() - frameAt);
    },
    /** the median of `n` runs of `f`, each between fences (the CPU clock; with no timer needed), whether or not the passes are on */
    median(f: () => void, n: number): number {
      const out: number[] = [];
      for (let i = -1; i < n; i++) {
        fence();
        const t0 = performance.now();
        f();
        fence();
        if (i >= 0) out.push(performance.now() - t0); // the first run is a warm-up
      }
      return spread(out).p50;
    },
    /** runs `f`, timed as `name` while on */
    time<T>(name: string, f: () => T): T {
      if (!on) return f();
      if (!ext) {
        fence();
        const t0 = performance.now();
        try {
          return f();
        } finally {
          fence();
          addSync(name, performance.now() - t0);
        }
      }
      fence();
      const t0 = performance.now();
      const q = gl.createQuery() as WebGLQuery;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      try {
        return f();
      } finally {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        fence();
        addSync(name, performance.now() - t0);
        waiting.push({ name, q, draw });
        poll();
      }
    },
    /** runs `f`, timed as `name` between fences while on, on the CPU clock only (a part of a pass that is itself timed: queries do not nest) */
    part<T>(name: string, f: () => T): T {
      if (!on) return f();
      fence();
      const t0 = performance.now();
      try {
        return f();
      } finally {
        fence();
        addSync(name, performance.now() - t0);
      }
    },
    start() {
      on = true;
      waiting = [];
      by = new Map();
      syncBy = new Map();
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
      const sync: Record<string, Spread> = {};
      for (const [k, v] of syncBy) sync[k] = spread(v);
      return { timer: !!ext, passes, sync, frame: spread([...whole.values()]), disjoint, unread };
    },
  };
}
