// The bench: a fixed tour of views, run on the device it is opened on (Debug, in the settings sheet), recording what each costs. Per stop: each pass's GPU ms where the device
// has a timer query, the frame interval always (a display holds it near 16.7 ms, so it shows a miss, not headroom), and the bake times. The result goes into Messages (`lines`) and the copied report.

import { BUDGET_MS, type Knobs, type Moves, REFERENCE_TIER, TIERS } from './governor.ts';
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
  governor: () => Moves;
  passes: { start: () => void; stop: () => Promise<PassTimes>; timer: boolean };
  waiting: () => string[];
  invalidate: () => void;
  shadeMs: () => number;
  fenceMs: () => number;
  landMs: () => { vertex: number; full: number; tris: number };
  mem: () => Record<string, number>;
};
export type StopResult = PassTimes & {
  name: string;
  tier: number;
  interval: Spread;
  shadeMs: number;
  /** the land and sea alone, between fences: drawn into a 1x1 viewport (vertex work) and in full */
  land: { vertex: number; full: number; tris: number };
  bakes: [string, number][];
};
/** what a tier costs over the whole tour: its worst stop's synchronous frame (median) against the 60 fps budget */
export type TierResult = Knobs & {
  tier: number;
  /** the canvas ratio the tier gives on this device */
  effectiveDpr: number;
  worstMs: number;
  worst: string;
  holds60: boolean;
  /** the worst of the tour's stops' vertex-only land ms, and the full land draw there */
  landVertexMs: number;
  landFullMs: number;
};
export type BenchResult = {
  at: string;
  /** the tier the page was on when the bench began (the bench pins each tier in turn, then restores this one) */
  tier: number;
  timer: boolean;
  dpr: number;
  canvas: [number, number];
  deviceMemory: number | null;
  jsHeapMB: number | null;
  gpuMB: Record<string, number>;
  seconds: number;
  budgetMs: number;
  /** ms one fence costs alone: each pass estimate carries it once, the whole frame once more */
  fenceMs: number;
  tiers: TierResult[];
  governor: Moves;
  stops: StopResult[];
};

/** the stop's whole frame, synchronous, median (0 if no frame was drawn) */
const wholeMs = (s: StopResult) => (s.sync['frame'] as Spread | undefined)?.p50 ?? 0;
const WARM = 15; // frames drawn and not counted, after a view is set
const FRAMES = 40;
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

/** the lines for Messages: the device, then per stop and tier the synchronous ms by pass (median; estimates, a fence around each pass), the GPU's where the device has a timer, the frame interval, the bakes; then per tier whether it holds 60 fps, and the governor's moves */
export function lines(b: BenchResult): string[] {
  const ms = (x: number) => String(Number(x.toFixed(1)));
  const head = `bench: was tier ${b.tier}, ${b.canvas[0]}x${b.canvas[1]} at ${b.dpr}x, ${b.timer ? 'GPU timer' : 'no GPU timer'}, ${b.seconds} s. ms are synchronous estimates (fence per pass), median of ${FRAMES} frames; a fence alone costs ${ms(b.fenceMs)} ms, in every pass and in the frame`;
  const g = b.governor;
  return [
    head,
    ...b.stops.map((s) => {
      const parts = Object.entries(s.sync)
        .filter(([k]) => k !== 'frame')
        .map(([k, v]) => `${k} ${ms(v.p50)}`)
        .join(' ');
      const gpu = s.timer ? ` gpu ${ms(s.frame.p50)}` : '';
      const bakes = s.bakes.length ? `; bakes ${s.bakes.map(([n, t]) => `${n} ${t}`).join(' ')}` : '';
      const shade = s.shadeMs && s.tier === 0 ? `; shade ${ms(s.shadeMs)}` : '';
      return `bench ${s.name} t${s.tier}: ${ms(wholeMs(s))} (${parts})${gpu}; land vertex-only ${ms(s.land.vertex)} of ${ms(s.land.full)} (${Math.round(s.land.tris / 1000)}k tris); int ${ms(s.interval.p50)}/${ms(s.interval.p90)}${shade}${bakes}`;
    }),
    ...b.tiers.map(
      (t) =>
        `bench tier ${t.tier} (dpr ${t.effectiveDpr}, sky ${t.sky}, fall ${t.fall}, ${t.rays ? 'rays' : 'no rays'}): worst ${ms(t.worstMs)} ms at ${t.worst}; ${t.holds60 ? 'holds' : 'misses'} 60 fps (${ms(b.budgetMs)} ms); land alone worst ${ms(t.landFullMs)} ms, of it vertex-only ${ms(t.landVertexMs)}`,
    ),
    `bench governor (${g.where}; ${g.timer ? 'GPU' : 'interval'} times): ${g.moves
      .map((m) =>
        m.why === 'start' ? `start t${m.to}` : `${m.at}s t${m.from}>t${m.to} ${m.why} ${m.ms} ms over ${m.n}`,
      )
      .join('; ')}`,
  ];
}

/** runs the tour at every tier, each pinned in turn (the page's own tier is restored); `marks` is the page's list of named moments, read for the bake times */
export async function runBench(
  r: Bench,
  canvas: HTMLCanvasElement,
  tour: Stop[],
  marks: () => [string, number][],
): Promise<BenchResult> {
  const t0 = performance.now();
  const tier = r.tier();
  const governor = r.governor(); // read before the bench pins anything
  const governed = { ...governor, moves: [...governor.moves] }; // a copy: the history goes on growing
  const stops: StopResult[] = [];
  try {
    for (const s of tour) {
      const m0 = marks().length;
      const began = performance.now();
      r.tier(REFERENCE_TIER);
      s.set();
      await new Promise((ok) => setTimeout(ok, 150)); // a new world is made after a frame is painted (apply)
      await until(r.waiting, s.name);
      let first = true;
      for (let t = 0; t < TIERS.length; t++) {
        r.tier(t);
        await new Promise((ok) => setTimeout(ok, 50));
        await until(r.waiting, `${s.name} at tier ${t}`);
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
        const land = r.landMs();
        stops.push({
          name: s.name,
          tier: t,
          ...times,
          interval: spread(gaps),
          shadeMs: first ? r.shadeMs() : 0,
          land,
          bakes: first
            ? marks()
                .slice(m0)
                .map(([n, at]) => [n, Math.round(at - began)])
            : [],
        });
        first = false;
      }
    }
  } finally {
    r.tier(tier);
    r.tier(null);
  }
  const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  const dm = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  if (dm === undefined) note('bench: this browser does not say how much memory the device has');
  const tiers = TIERS.map((k, t): TierResult => {
    const mine = stops.filter((s) => s.tier === t);
    let worst = mine[0];
    for (const s of mine) if (wholeMs(s) > (worst ? wholeMs(worst) : 0)) worst = s;
    const worstMs = worst ? wholeMs(worst) : 0;
    const vertex = Math.max(0, ...mine.map((x) => x.land.vertex));
    const full = Math.max(0, ...mine.map((x) => x.land.full));
    return {
      ...k,
      dpr: Math.min(k.dpr, window.devicePixelRatio),
      effectiveDpr: Math.min(k.dpr, window.devicePixelRatio),
      tier: t,
      worstMs,
      worst: worst?.name ?? '',
      holds60: worstMs <= BUDGET_MS,
      landVertexMs: vertex,
      landFullMs: full,
    };
  });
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
    budgetMs: Number(BUDGET_MS.toFixed(2)),
    fenceMs: Number(r.fenceMs().toFixed(2)),
    tiers,
    governor: governed,
    stops,
  };
}
