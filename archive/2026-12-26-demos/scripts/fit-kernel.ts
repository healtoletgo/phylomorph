// @ts-nocheck (a one-off fit: dense matrix indexing)
// Fits the wave step's separable Gaussians (src/phylomorph/water/kernel.ts GAUSSIANS) to iWave's table:
// node scripts/fit-kernel.ts
// For a choice of the Gaussians' widths the weights are the least squares of the RELATIVE error in the spectrum (so in
// phase speed) over k = 0.15..2 rad per texel along three directions; the widths are searched by random restarts.
import { type Gauss, iwaveKernel, spectrumGauss, spectrumOf } from '../src/phylomorph/water/kernel.ts';

const table = iwaveKernel();
const ks: [number, number][] = [];
for (const a of [0, Math.PI / 8, Math.PI / 4])
  for (let k = 0.15; k <= 2.0; k += 0.05) ks.push([k * Math.cos(a), k * Math.sin(a)]);
const target = ks.map(([x, y]) => spectrumOf(table, x, y));
const radiusOf = (s: number) => Math.min(9, Math.ceil(3 * s));
// no mode may have a negative omega^2: the spectrum stays above zero over the whole Brillouin zone (but the flat mode)
const positive = (gs: Gauss[]): boolean => {
  if (gs.some((g) => Math.abs(g.weight) > 4)) return false; // huge weights cancelling each other lose float precision
  // near-equal widths are a derivative, badly conditioned
  for (let i = 1; i < gs.length; i++) if ((gs[i] as Gauss).sigma < 1.35 * (gs[i - 1] as Gauss).sigma) return false;
  for (let a = 0; a <= 16; a++)
    for (let b = 0; b <= a; b++) {
      if (a === 0) continue;
      if (spectrumGauss(gs, (a * Math.PI) / 16, (b * Math.PI) / 16) < 0.002) return false;
    }
  return true;
};
function weights(sig: number[]): { gs: Gauss[]; err: number } {
  const unit = sig.map((s) => ({ sigma: s, radius: radiusOf(s), weight: 1 }));
  const cols = unit.map((g) => ks.map(([x, y]) => spectrumGauss([g], x, y)));
  // NNLS over every subset of the columns: least squares on the subset (weights may be negative:
  // a decaying spectrum needs band-pass differences), kept if the spectrum stays positive
  let best: { w: number[]; err: number } = { w: sig.map(() => 0), err: Infinity };
  for (let mask = 1; mask < 1 << sig.length; mask++) {
    const idx = sig.map((_, i) => i).filter((i) => mask & (1 << i));
    const n = idx.length;
    const A = Array.from({ length: n }, () => new Array(n).fill(0));
    const B = new Array(n).fill(0);
    ks.forEach((_, r) => {
      const wt = 1 / (target[r] as number) ** 2;
      idx.forEach((i, a) => {
        B[a] += wt * (cols[i]?.[r] as number) * (target[r] as number);
        idx.forEach((j, b) => {
          A[a][b] += wt * (cols[i]?.[r] as number) * (cols[j]?.[r] as number);
        });
      });
    });
    // Gaussian elimination
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      [B[c], B[p]] = [B[p], B[c]];
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        for (let q = c; q < n; q++) A[r][q] -= f * A[c][q];
        B[r] -= f * B[c];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = B[r];
      for (let q = r + 1; q < n; q++) s -= A[r][q] * x[q];
      x[r] = s / A[r][r];
    }
    const w = sig.map(() => 0);
    idx.forEach((i, a) => {
      w[i] = x[a];
    });
    const err = ks.reduce((s, _, r) => {
      const v = w.reduce((t, wi, i) => t + wi * (cols[i]?.[r] as number), 0);
      return s + (Math.sqrt(Math.max(v, 1e-12) / (target[r] as number)) - 1) ** 2;
    }, 0);
    if (err < best.err && positive(unit.map((g, i) => ({ ...g, weight: w[i] as number })))) best = { w, err };
  }
  return { gs: unit.map((g, i) => ({ ...g, weight: best.w[i] as number })), err: best.err };
}
const M = Number(process.argv[2] ?? 3);
let best = { gs: [] as Gauss[], err: Infinity };
let seed = 1;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
for (let t = 0; t < 4000; t++) {
  const sig = Array.from({ length: M }, () => 0.5 + 2.8 * rnd()).sort((a, b) => a - b);
  const r = weights(sig);
  if (r.err < best.err) best = r;
}
// polish
for (let it = 0; it < 3000; it++) {
  const sig = best.gs.map((g) => Math.max(0.4, Math.min(3.3, g.sigma + (rnd() - 0.5) * 0.1)));
  const r = weights(sig);
  if (r.err < best.err) best = r;
}
process.stdout.write(`rms phase-speed error ${Math.sqrt(best.err / ks.length).toFixed(4)}\n`);
process.stdout.write(
  `${JSON.stringify(
    best.gs.map((g) => ({
      sigma: +g.sigma.toFixed(3),
      radius: g.radius,
      weight: +g.weight.toFixed(5),
    })),
  )}\n`,
);
