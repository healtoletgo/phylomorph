// The water simulation's counting, apart from the GPU (landfall/water): the window, the steps due from a clock, the shape a governor knob gives. Pure, so it is tested alone (tests/terrain-sim.test.ts).

/** the window: a side in metres (the same at every tier: what the water shows of itself) */
export const SIM_EXTENT = 256;
/** the most steps a frame catches up (a long frame, a tab that was hidden): the rest of the lag is dropped, not run */
export const MAX_CATCH_UP = 30;

/** the sim's shape for the governor's water knob (governor.ts): texels a side (of 256 m: a texel of 0.5, 0.67, 1 or 1.33 m) and steps a second. The forward-backward scheme holds while (c + v) dt / dx stays under about 0.7: the water's
 * wave speed c is 6 m/s at 4 m deep, a flood's speed v up to 10, so the steps are 60, 40, 30 and 30 a second */
export function simShape(water: number): { n: number; hz: number } {
  if (water >= 0.85) return { n: 512, hz: 60 };
  if (water >= 0.7) return { n: 384, hz: 40 };
  if (water >= 0.45) return { n: 256, hz: 30 };
  return { n: 192, hz: 30 }; // (a phone: a texel of 1.33 m, courant (6 + 10) / 30 / 1.33 = 0.4)
}

/** the surge's factor on the flow at clock `t` (seconds): 1 with no surge; with surge s (0 to 1) the flow swings about its mean as 1 + s a sin(2 pi x), x running 0 to 1 over each swell of its own length (3 to 20 s,
 * from the seed and the swell's number) and its own height a (0.5 to 1): a swell, then a trough, each ending at the mean, so the mean flow is the flow, and at the full surge the flow is between 0 and twice it.
 * Pure: the same seed and clock, the same swells (the lab's frames and a reload agree) */
const swells: Map<number, number[]> = new Map(); // seed -> the clocks the swells begin at (grown as the clock goes past)
function hash01(a: number, b: number): number {
  let x = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b + 0x7f4a7c15) | 0, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}
export function surgeAt(t: number, seed: number, surge: number): number {
  if (!(surge > 0) || !(t >= 0)) return 1;
  let starts = swells.get(seed);
  if (!starts) {
    starts = [0];
    swells.set(seed, starts);
  }
  while ((starts[starts.length - 1] as number) <= t) {
    const k = starts.length - 1;
    starts.push((starts[k] as number) + 3 + 17 * hash01(seed, 2 * k));
  }
  // the swell t is in (a binary search of the starts)
  let lo = 0;
  let hi = starts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((starts[mid] as number) <= t) lo = mid;
    else hi = mid;
  }
  const a = 0.5 + 0.5 * hash01(seed, 2 * lo + 1);
  const x = (t - (starts[lo] as number)) / ((starts[lo + 1] as number) - (starts[lo] as number));
  return 1 + Math.min(1, surge) * a * Math.sin(2 * Math.PI * x);
}

/** the steps to run to reach clock `t` (seconds) from `done` steps: how many, and the count after; a clock that went back (a pinned one set earlier) or a long gap resyncs without running them */
export function stepsDue(t: number, hz: number, done: number | null): { run: number; done: number; dropped: number } {
  const target = Math.floor(t * hz);
  if (done === null || target < done) return { run: 0, done: target, dropped: 0 };
  const due = target - done;
  if (due > 2 * hz) return { run: 0, done: target, dropped: 0 }; // two seconds or more: the water was not looked at (or the page paused), so it resyncs, which is no fault
  if (due > MAX_CATCH_UP) return { run: MAX_CATCH_UP, done: target, dropped: due - MAX_CATCH_UP };
  return { run: due, done: target, dropped: 0 };
}

/** the window's corner in the lattice of texels: the cell of the texel under `centre` and the corner it puts the window at (metres) */
export function windowAt(centre: [number, number], n: number, texel: number) {
  const cx = Math.floor(centre[0] / texel);
  const cz = Math.floor(centre[1] / texel);
  return { cx, cz, x: (cx - n / 2) * texel, z: (cz - n / 2) * texel };
}
