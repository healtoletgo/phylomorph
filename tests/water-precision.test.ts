// Does a millimetre ripple survive the wave state in half precision (RGBA16F: 10 bits of fraction, a step of 2^-11 of the value)? The step's own update, run in float32 and with every stored height rounded to half (the state's R and G, as the GPU writes them),
// on a 6.4 m periodic strip of 64 texels (10 cm): a 1 mm ripple of 0.8 m wavelength, with and without a 0.3 m swell under it. The error is the half run against the float run, in mm, after 6 s.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAUSSIANS, taps } from '../src/phylomorph/water/kernel.ts';

/** x rounded to the nearest half-precision float (normal range; the subnormals' spacing below 6e-5) */
export function half(x: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  const e = Math.max(Math.floor(Math.log2(Math.abs(x))), -14);
  const q = 2 ** (e - 10);
  return Math.round(x / q) * q;
}
const n = 64;
const DT = 0.03;
const DX = 0.1;
function run(swell: number, ripple: number, rounding: (x: number) => number, steps: number): Float64Array {
  const gt = GAUSSIANS.map((g) => ({ w: g.weight, t: taps(g), r: g.radius }));
  const bsum = GAUSSIANS.reduce((s, g) => s + g.weight, 0);
  let hc = new Float64Array(n);
  for (let i = 0; i < n; i++)
    hc[i] = swell * Math.sin((2 * Math.PI * i) / n) + ripple * Math.sin((2 * Math.PI * 8 * i) / n);
  hc = hc.map(rounding);
  let hp = Float64Array.from(hc); // at rest: the ripple and the swell start standing
  for (let s = 0; s < steps; s++) {
    const hn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      // 1-D: the strip is uniform across, so K's 2-D Gaussians reduce to their 1-D taps along the strip times the 1 across (the sum is the same operator on a plane wave)
      let conv = bsum * (hc[i] as number);
      for (const g of gt) {
        let a = 0;
        for (let o = -g.r; o <= g.r; o++) a += (g.t[o + g.r] as number) * (hc[(i + o + n * 4) % n] as number);
        conv -= g.w * a;
      }
      hn[i] = rounding(
        (hc[i] as number) + (1 - DT * 0.06) * ((hc[i] as number) - (hp[i] as number)) - DT * DT * (9.81 / DX) * conv,
      );
    }
    hp = hc.map(rounding);
    hc = hn;
  }
  return hc;
}
const rmsErr = (a: Float64Array, b: Float64Array) =>
  Math.sqrt(a.reduce((s, v, i) => s + (v - (b[i] as number)) ** 2, 0) / a.length);

for (const swell of [0, 0.05, 0.3]) {
  test(`half precision, a 1 mm ripple under a ${swell} m swell`, () => {
    const ref = run(swell, 0.001, (x) => x, 200);
    const h16 = run(swell, 0.001, half, 200);
    const err = rmsErr(ref, h16);
    process.stdout.write(`half vs float, 1 mm ripple, swell ${swell} m: rms error ${(err * 1000).toFixed(3)} mm\n`);
    // the decision these numbers make: the state stays float32 (the engine's RG32F). In calm water half would do (under 5% of the ripple); under even a 5 cm swell it loses most of it
    if (swell === 0) assert.ok(err < 0.05 * 0.001, `calm: ${err} m`);
    else
      assert.ok(
        err > 0.3 * 0.001,
        `under a ${swell} m swell half precision no longer loses the ripple: ${err} m (revisit the decision)`,
      );
  });
}
