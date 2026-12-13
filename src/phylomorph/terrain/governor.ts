// The governor: five tiers, each a set of the page's few knobs, best first. A tier drops when the frames show misses (over the budget), and the governor climbs:
// when a tier has held a few seconds with no miss it probes the next better one, and steps back if misses appear, remembering that probe failed for a while.
// A miss is a frame over the budget (the GPU's time, where the device has a timer) or an interval over about 1.15 x the display's own frame (without one: a display
// caps the interval at its frame, so headroom cannot be seen, only a miss). Never while a finger or the mouse is down (the picture must not change under a drag).
// A saved tier is where a device starts, not a limit. Each move is a note in Messages.
import { note } from './problems.ts';

export type Knobs = {
  dpr: number;
  sky: number;
  fall: number;
  rays: boolean;
  aurora: number;
  grass: number;
  detail: number;
  mirror: number;
};
/** the knobs terrain has: the canvas pixel ratio cap (the canvas never goes past the device's own, so `Infinity` is "the device's"), the sky's share of the canvas, the share of the rain and snow particles, the sky's light rays, the steps the aurora is marched in, the grass's density, the detail bias (a multiplier of the footprint every band of the water is filtered by, 1 as it is, more is coarser), the water's mirror as a share of the canvas's size (0 off) */
export const TIERS: Knobs[] = [
  { dpr: Infinity, sky: 0.75, fall: 1, rays: true, aurora: 32, grass: 1, detail: 1, mirror: 0.35 },
  { dpr: 2, sky: 0.65, fall: 1, rays: true, aurora: 24, grass: 0.85, detail: 1.2, mirror: 0.35 },
  { dpr: 1.5, sky: 0.55, fall: 1, rays: true, aurora: 16, grass: 0.7, detail: 1.4, mirror: 0.35 },
  { dpr: 1.25, sky: 0.45, fall: 0.5, rays: false, aurora: 12, grass: 0.55, detail: 2, mirror: 0.25 },
  { dpr: 1, sky: 0.35, fall: 0.25, rays: false, aurora: 12, grass: 0.4, detail: 3.3, mirror: 0.25 },
];
/** the tier that was tier 0 before the two sharper ones were added: pictures that must not change (terrain-same) pin it */
export const REFERENCE_TIER = 2;
const START_TIER = 2; // a device the governor has not met: the middle, then it climbs or drops
export const BUDGET_MS = 1000 / 60;
const DROP_MS = 1000; // the window the misses are counted over to drop
const HOLD_MS = 4000; // a tier that has held this long without a miss is probed upward
const PROBE_MS = 8000; // after a rise the step back is quick: this many misses in a second
const PROBE_MISSES = 3;
const FAIL_MS = 60000; // a failed probe is not tried again for this long, doubling at each failure up to FAIL_MAX
const FAIL_MAX = 600000;
const SLACK = 1.15; // a frame interval over this many display frames is a miss
const KEY = 'terrain.tiers'; // (a new key: the saved numbers of the three-tier governor mean other tiers)

const stored = (): number | null => {
  try {
    const s = localStorage.getItem(KEY);
    const v = Number(s);
    return s !== null && Number.isInteger(v) && v >= 0 && v < TIERS.length ? v : null;
  } catch (e) {
    note(`the saved quality tier could not be read: ${e}`);
    return null;
  }
};

/** the governor's own moves, kept for the bench's report: `at` is seconds since the page opened, `ms` the median frame time (GPU's with a timer, else the frame interval) over the window `n` samples wide */
export type Move = {
  at: number;
  from: number;
  to: number;
  why: 'start' | 'slow' | 'probe' | 'back';
  ms: number;
  n: number;
};
export type Moves = { where: string; timer: boolean; moves: Move[] };

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

export function createGovernor(gl: WebGL2RenderingContext, _touch: boolean, change: () => void) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  let tier = stored() ?? START_TIER; // phones and desktops start alike: the middle, then the governor climbs or drops
  let pinned = false;
  let held = 0;
  let quiet = false; // the bench times the passes itself: a timer query cannot open inside another
  let samples: [number, number][] = []; // [at, ms]
  const recent: number[] = []; // the last intervals, for the display's own frame
  let lastChange = -1e9;
  let lastRise = -1e9;
  let prev = -1e9;
  const failed = new Map<number, { until: number; wait: number }>(); // a tier a probe failed at: not tried again until, and how long the next failure waits
  const moves: Move[] = [{ at: 0, from: tier, to: tier, why: 'start', ms: 0, n: 0 }];
  let open: WebGLQuery | null = null;
  const waiting: WebGLQuery[] = [];

  const set = (t: number, now: number, why?: Move['why'], ms = 0, n = 0) => {
    const to = Math.max(0, Math.min(TIERS.length - 1, t));
    if (why) {
      moves.push({ at: Number((now / 1000).toFixed(1)), from: tier, to, why, ms: Number(ms.toFixed(1)), n });
      note(
        `quality: tier ${tier} to ${to} (${why}, ${ms.toFixed(1)} ms over ${n} frames; ${timer ? 'GPU times' : 'frame intervals'})`,
      );
    }
    tier = to;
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
  /** the display's own frame, ms: a low quantile of the recent intervals (a display holds its rate, misses are longer) */
  const frame = () => {
    if (recent.length < 20) return BUDGET_MS;
    const s = [...recent].sort((x, y) => x - y);
    return Math.max(4, Math.min(34, s[Math.floor(s.length * 0.1)] as number));
  };
  const push = (now: number, ms: number) => {
    samples.push([now, ms]);
    while (samples.length && (samples[0] as [number, number])[0] < now - HOLD_MS) samples.shift();
    if (pinned || held || now - lastChange < DROP_MS) return;
    // never asked to be faster than 60 frames a second: on a 120 Hz display (an iPhone) the display's own frame is 8.3 ms, and steady 60 fps read as misses walked the page down to the lowest tier
    const miss = timer ? BUDGET_MS : Math.max(frame(), BUDGET_MS) * SLACK;
    const d = samples.filter((s) => s[0] > now - DROP_MS).map((s) => s[1]);
    const misses = d.filter((v) => v > miss).length;
    const probing = now - lastRise < PROBE_MS;
    if (
      d.length >= 8 &&
      tier < TIERS.length - 1 &&
      (misses >= (probing ? PROBE_MISSES : d.length / 4) || median(d) > miss)
    ) {
      if (now - lastRise < 30000) {
        // the probe failed: the tier above is not tried again for a while, longer each time
        const wait = Math.min(FAIL_MAX, (failed.get(tier)?.wait ?? FAIL_MS / 2) * 2);
        failed.set(tier, { until: now + wait, wait });
        lastRise = -1e9;
      }
      set(tier + 1, now, probing ? 'back' : 'slow', median(d), d.length);
      return;
    }
    // a tier that has held with no miss for HOLD_MS is probed upward, unless a probe of the tier above failed lately
    const r = samples.map((s) => s[1]);
    if (
      tier > 0 &&
      now - (samples[0]?.[0] ?? now) >= HOLD_MS * 0.9 &&
      now - lastChange >= HOLD_MS * 0.9 &&
      r.length >= (timer ? 20 : 100) &&
      // the odd hiccup (a collection, a touch: one frame in a hundred or so) is not a reason to stay low; a quarter of misses drops a tier
      r.filter((v) => v > miss).length <= r.length * 0.02
    ) {
      if (now < (failed.get(tier - 1)?.until ?? 0)) return;
      lastRise = now;
      set(tier - 1, now, 'probe', median(r), r.length);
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
        if (now - prev < 50) {
          // frames drawn back to back only
          recent.push(now - prev);
          if (recent.length > 300) recent.shift();
          push(now, now - prev);
        }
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
