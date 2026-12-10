// The bench: a fixed tour of views, run on the device it is opened on (Debug, in the settings sheet), recording what each costs. Per stop: each pass's GPU ms where the device
// has a timer query, the frame interval always (a display holds it near 16.7 ms, so it shows a miss, not headroom), and the bake times. The result goes into Messages (`lines`) and the copied report.

import { type PassTimes, type Spread, spread } from './passes.ts';
import { note } from './problems.ts';

export type Stop = {
  name: string;
  /** puts the page in this view (the world may rebuild) */
  set: () => void;
  /** each frame of the stop, `i` of `n`, before it is drawn */
  each?: (i: number, n: number) => void;
};
/** what the bench reads of the renderer */
export type Bench = {
  tier: (pin?: number | null) => number;
  passes: { start: () => void; stop: () => Promise<PassTimes>; timer: boolean };
  waiting: () => string[];
  invalidate: () => void;
  shadeMs: () => number;
  mem: () => Record<string, number>;
};
export type StopResult = PassTimes & { name: string; interval: Spread; shadeMs: number; bakes: [string, number][] };
export type BenchResult = {
  at: string;
  tier: number;
  timer: boolean;
  dpr: number;
  canvas: [number, number];
  deviceMemory: number | null;
  jsHeapMB: number | null;
  gpuMB: Record<string, number>;
  seconds: number;
  stops: StopResult[];
};

const WARM = 15; // frames drawn and not counted, after a view is set
const FRAMES = 60;
const frames = (n: number, each: (i: number, ms: number) => void) =>
  new Promise<void>((done) => {
    let i = 0;
    const f = (ms: number) => {
      each(i, ms);
      if (++i < n) requestAnimationFrame(f);
      else done();
    };
    requestAnimationFrame(f);
  });
const until = async (waiting: () => string[], what: string) => {
  const t0 = performance.now();
  while (waiting().length) {
    if (performance.now() - t0 > 60000)
      throw new Error(`the bench: ${what} did not settle in 60 s, still waiting for: ${waiting().join(', ')}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

/** one line for Messages: the device, once, and per stop the GPU ms by pass (median), the frame interval (median and p90) and the bakes */
export function lines(b: BenchResult): string[] {
  const ms = (x: number) => String(Number(x.toFixed(1)));
  const head = `bench: tier ${b.tier}, ${b.canvas[0]}x${b.canvas[1]} at ${b.dpr}x, ${b.timer ? 'GPU timer' : 'no GPU timer'}, ${b.seconds} s`;
  return [
    head,
    ...b.stops.map((s) => {
      const gpu = s.timer
        ? `gpu ${ms(s.frame.p50)} (${Object.entries(s.passes)
            .map(([k, v]) => `${k} ${ms(v.p50)}`)
            .join(', ')})`
        : 'no gpu times';
      const bakes = s.bakes.length ? `, bakes ${s.bakes.map(([n, t]) => `${n} ${t}`).join(', ')}` : '';
      return `bench ${s.name}: ${gpu}; frame ${ms(s.interval.p50)}/${ms(s.interval.p90)} ms; shade ${ms(s.shadeMs)}${bakes}`;
    }),
  ];
}

/** runs the tour at the tier the page is on (pinned for its length); `marks` is the page's list of named moments, read for the bake times */
export async function runBench(
  r: Bench,
  canvas: HTMLCanvasElement,
  tour: Stop[],
  marks: () => [string, number][],
): Promise<BenchResult> {
  const t0 = performance.now();
  const tier = r.tier();
  r.tier(tier);
  const stops: StopResult[] = [];
  try {
    for (const s of tour) {
      const m0 = marks().length;
      const began = performance.now();
      s.set();
      await new Promise((ok) => setTimeout(ok, 150)); // a new world is made after a frame is painted (apply)
      await until(r.waiting, s.name);
      await frames(WARM, (i) => {
        s.each?.(i - WARM, WARM);
        r.invalidate();
      });
      const gaps: number[] = [];
      let prev = 0;
      r.passes.start();
      await frames(FRAMES, (i, ms) => {
        s.each?.(i, FRAMES);
        r.invalidate();
        if (prev) gaps.push(ms - prev);
        prev = ms;
      });
      const times = await r.passes.stop();
      stops.push({
        name: s.name,
        ...times,
        interval: spread(gaps),
        shadeMs: r.shadeMs(),
        bakes: marks()
          .slice(m0)
          .map(([n, at]) => [n, Math.round(at - began)]),
      });
    }
  } finally {
    r.tier(null);
  }
  const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const dm = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  if (dm === undefined) note('bench: this browser does not say how much memory the device has');
  return {
    at: new Date().toISOString(),
    tier,
    timer: r.passes.timer,
    dpr: window.devicePixelRatio,
    canvas: [canvas.width, canvas.height],
    deviceMemory: dm ?? null,
    jsHeapMB: memory ? Number((memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
    gpuMB: r.mem(),
    seconds: Number(((performance.now() - t0) / 1000).toFixed(1)),
    stops,
  };
}
