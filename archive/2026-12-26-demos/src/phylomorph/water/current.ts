// The lab's current, one velocity field (COARSE x COARSE cells, DOMAIN / COARSE m each): the potential flow of an inflow (Div(depth grad phi) = source: the flow at the course's first
// place, a sink at its last; a face passes flow only where both its cells are water, so a wall has none; successive over-relaxation) plus the stream function of the
// vortices. A vortex is a swirl (`circulation`, m2/s) and an upwelling (`rate`, m2/s); its flow is u = curl(psi) with psi = circulation / (4 pi) ln(r2 + core2) for the swirl, and
// radial for the rate. B of each cell is the surface's own rise: a swirl's dip, v2 / 2g, and an upwelling's dome.
// The swirl's dip is drawn once, here (the wave field has no bowl of its own).

import { COARSE, DOMAIN, GRID } from './glsl.ts';

export type Vortex = { distance: number; angle: number; circulation: number; rate: number; radius: number };
export type Current = {
  on: boolean;
  data: Float32Array;
  notes: string[];
  /** the solved potential, to start the next solve from (absent when there was no inflow current) */
  phi?: Float32Array;
};

const G = 9.81;
/** a place where the flow enters (q > 0) or leaves (q < 0), m3/s, at (x, z) m from the middle; `within` m: it is spread over the water within that of the place, not over all the water further out (an end inside the world, a pool) */
export type FlowEnd = { at: [number, number]; q: number; within?: number };
export type WorldPart = {
  sea: number;
  flow: number;
  courses: [number, number][][];
  vortices: Vortex[];
  /** the flow's ends, when the page states them (/water2/: each course's own flow, carried down to where it leaves); else each course is a source at its first place and a sink at its last, `flow` each */
  ends?: FlowEnd[];
};

/** the sweeps at most, and the change of one sweep (m2/s) under which the solve has settled */
const SWEEPS = 1800;
const SETTLED = 1e-4;
/** `warm`: the potential of the last solve, a better start than rest (the solve then settles in a few sweeps when little changed) */
export function currentOf(bed: Float32Array, w: WorldPart, warm?: Float32Array): Current {
  const N = COARSE;
  const B = GRID / N;
  if (!Number.isInteger(B))
    throw new Error(`the current's grid (${N}) does not divide the wave field's (${GRID}): ${B} texels a cell`);
  const h = DOMAIN / N;
  const out = new Float32Array(N * N * 4);
  const notes: string[] = [];
  let solved: Float32Array | undefined;
  const middle = DOMAIN / 2;
  let on = false;
  const courses = w.courses.filter((c) => c.length >= 2);
  if (w.ends ? w.ends.length > 0 : w.flow > 0 && courses.length) {
    const depth = new Float32Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        let sum = 0;
        let landN = 0;
        for (let b = 0; b < B; b++)
          for (let a = 0; a < B; a++) {
            const d = w.sea - (bed[((j * B + b) * GRID + (i * B + a)) * 4] as number);
            if (d < 0.01) landN++;
            else sum += d;
          }
        depth[j * N + i] = landN > 0.3 * B * B ? 0 : sum / (B * B - landN);
      }
    const S = new Float32Array(N * N);
    let ok = true;
    // each course is a source at its first place and a sink at its last, a pool of its own when the courses are apart
    const ends: FlowEnd[] =
      w.ends ??
      courses.flatMap((c): FlowEnd[] => [
        { at: c[0] as [number, number], q: w.flow },
        { at: c[c.length - 1] as [number, number], q: -w.flow },
      ]);
    for (const {
      at: [px, pz],
      q,
      within,
    } of ends) {
      const x = middle + px;
      const y = middle + pz;
      // the flow comes in or goes out across the whole mouth, not at a point: the water cells at least as far out as the end (less 1.5 m), joined to the
      // water nearest the end. A point source or sink drew the surface, which the current carries, into one fixed spot (Shawn, 2026-12-12)
      const wgt = new Float32Array(N * N);
      let tot = 0;
      const rOf = (c: number) => Math.hypot(((c % N) + 0.5) * h - middle, (Math.floor(c / N) + 0.5) * h - middle);
      let seed = -1;
      let sd = Infinity;
      for (let c = 0; c < N * N; c++) {
        if ((depth[c] as number) <= 0) continue;
        const d = Math.hypot(((c % N) + 0.5) * h - x, (Math.floor(c / N) + 0.5) * h - y);
        if (d < sd) {
          sd = d;
          seed = c;
        }
      }
      if (seed >= 0 && sd < 3) {
        const inner = Math.min(rOf(seed), middle - 0.5) - 1.5;
        const stack = [seed];
        wgt[seed] = 1;
        while (stack.length) {
          const c = stack.pop() as number;
          tot += h * h;
          const ci = c % N;
          for (const o of [ci > 0 ? c - 1 : -1, ci < N - 1 ? c + 1 : -1, c - N, c + N]) {
            if (o < 0 || o >= N * N || wgt[o] || (depth[o] as number) <= 0) continue;
            if (
              within === undefined
                ? rOf(o) < inner
                : Math.hypot(((o % N) + 0.5) * h - x, (Math.floor(o / N) + 0.5) * h - y) > within
            )
              continue;
            wgt[o] = 1;
            stack.push(o);
          }
        }
      }
      if (tot < 1e-6) {
        notes.push(
          `the flow's course starts or ends at (${px.toFixed(1)}, ${pz.toFixed(1)}) m, which is not in the water, so there is no inflow current`,
        );
        ok = false;
        break;
      }
      for (let k = 0; k < N * N; k++) S[k] = (S[k] as number) + (q * (wgt[k] as number)) / tot;
    }
    if (ok) {
      const phi = warm && warm.length === N * N ? Float32Array.from(warm) : new Float32Array(N * N);
      solved = phi;
      const om = 1.9;
      const kf = (a: number, b: number) => Math.min(depth[a] as number, depth[b] as number);
      let sweeps = 0;
      for (let it = 0; it < SWEEPS; it++) {
        sweeps++;
        let change = 0;
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const c = j * N + i;
            if ((depth[c] as number) <= 0) continue;
            let kk = 0;
            let acc = 0;
            if (i > 0) {
              const k = kf(c, c - 1);
              kk += k;
              acc += k * (phi[c - 1] as number);
            }
            if (i < N - 1) {
              const k = kf(c, c + 1);
              kk += k;
              acc += k * (phi[c + 1] as number);
            }
            if (j > 0) {
              const k = kf(c, c - N);
              kk += k;
              acc += k * (phi[c - N] as number);
            }
            if (j < N - 1) {
              const k = kf(c, c + N);
              kk += k;
              acc += k * (phi[c + N] as number);
            }
            if (kk <= 0) continue;
            const g = (acc - (S[c] as number) * h * h) / kk;
            const step = om * (g - (phi[c] as number));
            phi[c] = (phi[c] as number) + step;
            if (Math.abs(step) > change) change = Math.abs(step);
          }
        if (change < SETTLED) break;
      }
      let peak = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = j * N + i;
          if ((depth[c] as number) <= 0) continue;
          const face = (o: number) => (kf(c, o) > 0 ? ((phi[o] as number) - (phi[c] as number)) / h : 0);
          const ux = 0.5 * ((i < N - 1 ? face(c + 1) : 0) - (i > 0 ? face(c - 1) : 0));
          const uy = 0.5 * ((j < N - 1 ? face(c + N) : 0) - (j > 0 ? face(c - N) : 0));
          out[c * 4] = ux;
          out[c * 4 + 1] = uy;
          peak = Math.max(peak, Math.hypot(ux, uy));
        }
      notes.push(
        `current: ${w.ends ? ends.reduce((a, e) => a + Math.max(e.q, 0), 0) : w.flow} m3/s, fastest ${peak.toFixed(2)} m/s (${sweeps} sweeps)`,
      );
      on = true;
    }
  }
  for (const v of w.vortices) {
    on = true;
    const vx = middle + v.distance * Math.cos((v.angle * Math.PI) / 180);
    const vy = middle + v.distance * Math.sin((v.angle * Math.PI) / 180);
    const core2 = v.radius * v.radius;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const dx = (i + 0.5) * h - vx;
        const dy = (j + 0.5) * h - vy;
        const r2 = dx * dx + dy * dy;
        if (r2 > 100 * core2) continue;
        const k = 1 / (2 * Math.PI * (r2 + core2)); // the Lamb-Oseen-like smooth core: u_t = circulation r / (2 pi (r2 + core2))
        const c = (j * N + i) * 4;
        const ut = v.circulation * k;
        const ur = v.rate * k;
        const ux = -dy * ut + dx * ur;
        const uy = dx * ut + dy * ur;
        out[c] = (out[c] as number) + ux;
        out[c + 1] = (out[c + 1] as number) + uy;
        // the surface: a swirl dips by v2 / 2g where it spins, an upwelling domes where it rises
        const speed2 = (ut * ut + ur * ur) * r2;
        out[c + 2] =
          (out[c + 2] as number) - speed2 / (2 * G) + 0.012 * v.rate * Math.exp(-r2 / (2 * 1.7 * 1.7 * core2));
      }
  }
  return { on, data: out, notes, ...(solved ? { phi: solved } : {}) };
}
