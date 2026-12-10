// The governor: three tiers, each a set of the page's few knobs. A tier drops when the median frame time over ~1 s is over the budget and rises when
// it has been well under for ~5 s; never while a finger or the mouse is down (the picture must not change under a drag); the last tier is kept per device.
// Frame time is the GPU's (a timer query, where the device has one) or else the interval between frames drawn back to back.
import { note } from './problems.ts';

export type Knobs = { dpr: number; sky: number; fall: number; rays: boolean };
/** the knobs terrain has: the canvas pixel ratio cap, the sky's share of the canvas, the share of the rain and snow particles, the sky's light rays */
export const TIERS: Knobs[] = [
  { dpr: 1.5, sky: 0.55, fall: 1, rays: true },
  { dpr: 1.25, sky: 0.45, fall: 0.5, rays: false },
  { dpr: 1, sky: 0.35, fall: 0.25, rays: false },
];
export const BUDGET_MS = 1000 / 60;
const DROP_MS = 1000; // the window the median is taken over to drop
const RISE_MS = 5000; // and to rise
const RISE_UNDER = 0.6; // of the budget
const SLACK = 1.15; // the frame interval of a display at 60 Hz is the budget itself: only a clear miss counts
const KEY = 'terrain.tier';

const stored = (): number | null => {
  try {
    const s = localStorage.getItem(KEY);
    const v = Number(s);
    return s !== null && v >= 0 && v < TIERS.length ? v : null;
  } catch (e) {
    note(`the saved quality tier could not be read: ${e}`);
    return null;
  }
};

/** the governor's own moves, kept for the bench's report: `at` is seconds since the page opened, `ms` the median frame time (GPU's with a timer, else the frame interval) over the window `n` samples wide */
export type Move = { at: number; from: number; to: number; why: 'start' | 'slow' | 'fast'; ms: number; n: number };
export type Moves = { where: string; timer: boolean; moves: Move[] };

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

export function createGovernor(gl: WebGL2RenderingContext, touch: boolean, change: () => void) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  let tier = stored() ?? (touch ? 1 : 0);
  let ceiling = 0; // the best tier a rise may reach: it moves down after a rise is dropped again within 30 s
  let pinned = false;
  let held = 0;
  let quiet = false; // the bench times the passes itself: a timer query cannot open inside another
  let samples: [number, number][] = []; // [at, ms]
  let lastChange = -1e9;
  let lastRise = -1e9;
  let prev = -1e9;
  const moves: Move[] = [{ at: 0, from: tier, to: tier, why: 'start', ms: 0, n: 0 }];
  let open: WebGLQuery | null = null;
  const waiting: WebGLQuery[] = [];

  const set = (t: number, now: number, why?: Move['why'], ms = 0, n = 0) => {
    if (why)
      moves.push({
        at: Number((now / 1000).toFixed(1)),
        from: tier,
        to: Math.max(0, Math.min(TIERS.length - 1, t)),
        why,
        ms: Number(ms.toFixed(1)),
        n,
      });
    tier = Math.max(0, Math.min(TIERS.length - 1, t));
    samples = [];
    lastChange = now;
    try {
      localStorage.setItem(KEY, String(tier));
    } catch (e) {
      note(`the quality tier could not be saved: ${e}`);
    }
    change();
  };
  const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] as number;
  const push = (now: number, ms: number) => {
    samples.push([now, ms]);
    while (samples.length && (samples[0] as [number, number])[0] < now - RISE_MS) samples.shift();
    if (pinned || held || now - lastChange < DROP_MS) return;
    const within = (span: number) => samples.filter((s) => s[0] > now - span).map((s) => s[1]);
    const budget = BUDGET_MS * (timer ? 1 : SLACK);
    const d = within(DROP_MS);
    if (d.length >= 8 && median(d) > budget && tier < TIERS.length - 1) {
      if (now - lastRise < 30000) ceiling = Math.max(ceiling, tier + 1);
      set(tier + 1, now, 'slow', median(d), d.length);
      return;
    }
    // without a timer the interval cannot show headroom (a display holds it at the budget): rises there wait a minute
    const r = within(RISE_MS);
    if (now - lastChange >= (timer ? RISE_MS : 60000) && r.length >= (timer ? 20 : 120)) {
      if (median(r) < BUDGET_MS * RISE_UNDER && tier > ceiling) {
        lastRise = now;
        set(tier - 1, now, 'fast', median(r), r.length);
      }
    }
  };

  return {
    get tier() {
      return tier;
    },
    get knobs(): Knobs {
      return TIERS[tier] as Knobs;
    },
    /** the moves so far (the page's start tier first) */
    get history(): Moves {
      return { where: 'governor.ts push(), run from gov.end() after every frame drawn', timer: !!timer, moves };
    },
    get pinned() {
      return pinned;
    },
    get timer() {
      return !!timer;
    },
    /** pin a tier (the governor stops), or null to let it run again */
    pin(t: number | null) {
      pinned = t !== null;
      if (t !== null) set(t, performance.now());
      else samples = [];
    },
    /** the bench has the timer: no whole-frame query while it does */
    quiet(on: boolean) {
      quiet = on;
    },
    /** a drag begins or ends: the tier does not change between */
    hold(down: boolean) {
      held = Math.max(0, held + (down ? 1 : -1));
      if (!held) samples = [];
    },
    /** before a frame's draw calls */
    begin() {
      if (timer && !quiet && !open && waiting.length < 8) {
        open = gl.createQuery();
        gl.beginQuery(timer.TIME_ELAPSED_EXT, open as WebGLQuery);
      }
    },
    /** after them; `now` in ms */
    end(now: number) {
      if (timer && open) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        waiting.push(open);
        open = null;
      } else if (!timer) {
        if (now - prev < 50) push(now, now - prev); // frames drawn back to back only
        prev = now;
      }
      // the queries the GPU has finished (a disjoint one is thrown away)
      while (waiting.length && gl.getQueryParameter(waiting[0] as WebGLQuery, gl.QUERY_RESULT_AVAILABLE)) {
        const q = waiting.shift() as WebGLQuery;
        const bad = timer ? gl.getParameter(timer.GPU_DISJOINT_EXT) : false;
        if (!bad) push(now, (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6);
        gl.deleteQuery(q);
      }
    },
  };
}
