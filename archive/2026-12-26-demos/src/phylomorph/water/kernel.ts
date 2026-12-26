// The wave step's operator: iWave's |k| (Tessendorf 2004) as a kernel on the wave field, in two forms. `iwaveKernel` is the original, a (2KR+1)^2 table (169 taps).
// `GAUSSIANS` is its replacement: K(k) = sum_m b_m (1 - G_m(kx) G_m(ky)), two Gaussians, each separable (a horizontal pass, then a vertical one), 19 taps a pass, 38 in all (the table's 169, each with a table fetch of its own).
// The b_m are fitted (scripts/fit-kernel.ts) to the table's own spectrum, with each term 1 - G >= 0, so no mode has a negative omega^2 and a flat surface stays flat.
// Both are judged on dispersion (tests/water-kernel.test.ts): phase speed against wavenumber, k in radians per texel.

export const KR = 6; // the table's radius, texels
const N = 64;
const SIGMA = 0.6;

/** the table: |k| e^(-sigma k^2) as its inverse DFT, (2KR+1)^2 values, its mean taken out so a flat surface stays flat, and a discrete Laplacian of 0.006 added: the truncated table answers a little below zero at the checkerboard mode (a negative omega^2: it grows) */
export function iwaveKernel(): Float32Array {
  const n = 2 * KR + 1;
  const K = new Float32Array(n * n);
  for (let j = -KR; j <= KR; j++)
    for (let i = -KR; i <= KR; i++) {
      let s = 0;
      for (let a = -N / 2; a < N / 2; a++)
        for (let b = -N / 2; b < N / 2; b++) {
          const kx = (2 * Math.PI * a) / N;
          const ky = (2 * Math.PI * b) / N;
          const k = Math.hypot(kx, ky);
          s += k * Math.exp(-SIGMA * k * k) * Math.cos(kx * i + ky * j);
        }
      K[(j + KR) * n + (i + KR)] = s / (N * N);
    }
  const mean = K.reduce((a, b) => a + b, 0) / K.length;
  const out = K.map((v) => v - mean);
  const idx = (i: number, j: number) => (j + KR) * n + (i + KR);
  const eps = 0.006;
  out[idx(0, 0)] = (out[idx(0, 0)] as number) + 4 * eps;
  for (const [i, j] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    out[idx(i, j)] = (out[idx(i, j)] as number) - eps;
  return out;
}

/** the table's spectrum at (kx, ky) rad per texel */
export function spectrumOf(table: ArrayLike<number>, kx: number, ky: number): number {
  const n = 2 * KR + 1;
  let s = 0;
  for (let j = -KR; j <= KR; j++)
    for (let i = -KR; i <= KR; i++) s += (table[(j + KR) * n + i + KR] as number) * Math.cos(kx * i + ky * j);
  return s;
}

/** one Gaussian of the sum: its standard deviation and radius (texels) and its weight b */
export type Gauss = { sigma: number; radius: number; weight: number };
/** the fitted sum (scripts/fit-kernel.ts writes these) */
export const GAUSSIANS: readonly Gauss[] = [
  { sigma: 0.818, radius: 9, weight: -0.82036 },
  { sigma: 2.671, radius: 9, weight: 0.81869 },
];

/** a Gaussian's taps, offsets -radius..radius, summing to 1 */
export function taps(g: Pick<Gauss, 'sigma' | 'radius'>): number[] {
  const t: number[] = [];
  for (let i = -g.radius; i <= g.radius; i++) t.push(Math.exp((-i * i) / (2 * g.sigma * g.sigma)));
  const s = t.reduce((a, b) => a + b, 0);
  return t.map((v) => v / s);
}
const gHat = (t: number[], r: number, k: number): number => t.reduce((s, v, i) => s + v * Math.cos(k * (i - r)), 0);

/** the sum's spectrum at (kx, ky) */
export function spectrumGauss(gs: readonly Gauss[], kx: number, ky: number): number {
  let s = 0;
  for (const g of gs) {
    const t = taps(g);
    s += g.weight * (1 - gHat(t, g.radius, kx) * gHat(t, g.radius, ky));
  }
  return s;
}
