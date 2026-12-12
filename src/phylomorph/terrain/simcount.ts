// The water simulation's counting, apart from the GPU (sim.ts): the window, the steps due from a clock, the shape a governor knob gives. Pure, so it is tested alone (tests/terrain-sim.test.ts).

/** the window: a side in metres (the same at every tier: what the water shows of itself) */
export const SIM_EXTENT = 96;
/** the most steps a frame catches up (a long frame, a tab that was hidden): the rest of the lag is dropped, not run */
export const MAX_CATCH_UP = 30;

/** the sim's shape for the governor's water knob (governor.ts): texels a side and steps a second */
export function simShape(water: number): { n: number; hz: number } {
  if (water >= 0.7) return { n: 256, hz: 60 };
  if (water >= 0.45) return { n: 192, hz: 30 };
  return { n: 128, hz: 20 }; // (a texel of 0.75 m, a wave speed of at most 3.1 m/s and a current of 5: a step of 1/20 s keeps (c + v) dt / dx under 0.55, where the forward-backward scheme holds; a phone does 20 two-pass steps a second with ease)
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
