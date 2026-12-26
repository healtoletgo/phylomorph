// The wave step's kernel judged on measured dispersion (not tap count): iWave's 13x13 table against the two separable Gaussians that replace it.
// Phase speed c(k) = sqrt(K(k)) / k (the step's omega^2 = g/dx D K(k), so c in texels per step scales with sqrt(K)/k): the ratio new/old is sqrt(K_new / K_old). k is radians per texel (a wavelength of 2 pi / k texels: 0.4 m at k = 1.5 and 10 cm texels, 3.1 m at k = 0.2).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAUSSIANS, iwaveKernel, spectrumGauss, spectrumOf } from '../src/phylomorph/water/kernel.ts';

const table = iwaveKernel();
const BAND: [number, number] = [0.2, 1.5]; // the band that matters: wavelengths of 4 to 31 texels
const ANGLES = [0, Math.PI / 8, Math.PI / 4]; // along an axis, between, and along the diagonal
function ratios(): { k: number; a: number; r: number }[] {
  const out: { k: number; a: number; r: number }[] = [];
  for (const a of ANGLES)
    for (let k = BAND[0]; k <= BAND[1] + 1e-9; k += 0.05) {
      const x = k * Math.cos(a);
      const y = k * Math.sin(a);
      out.push({ k, a, r: Math.sqrt(spectrumGauss(GAUSSIANS, x, y) / spectrumOf(table, x, y)) });
    }
  return out;
}

test("the Gaussians keep the table's phase speed within 3% over k 0.2..1.5 in every direction tested", () => {
  const rs = ratios();
  const worst = rs.reduce((m, v) => (Math.abs(v.r - 1) > Math.abs(m.r - 1) ? v : m));
  const rms = Math.sqrt(rs.reduce((s, v) => s + (v.r - 1) ** 2, 0) / rs.length);
  process.stdout.write(
    `dispersion new/old: worst ${((worst.r - 1) * 100).toFixed(2)}% at k ${worst.k.toFixed(2)} (angle ${((worst.a * 180) / Math.PI).toFixed(1)} deg), rms ${(rms * 100).toFixed(2)}%\n`,
  );
  assert.ok(Math.abs(worst.r - 1) < 0.03, `worst ratio ${worst.r} at k ${worst.k}`);
});

test('no mode has a negative omega^2: the new spectrum is positive over the whole zone but the flat mode', () => {
  let min = Infinity;
  for (let a = 0; a <= 32; a++)
    for (let b = 0; b <= 32; b++) {
      if (a === 0 && b === 0) continue;
      min = Math.min(min, spectrumGauss(GAUSSIANS, (a * Math.PI) / 32, (b * Math.PI) / 32));
    }
  assert.ok(min > 0, `the smallest value ${min}`);
  assert.ok(Math.abs(spectrumGauss(GAUSSIANS, 0, 0)) < 1e-12, 'a flat surface stays flat');
});

test('the Gaussians stay isotropic: the axis and the diagonal agree at equal k to 3%', () => {
  for (let k = BAND[0]; k <= BAND[1]; k += 0.1) {
    const ax = spectrumGauss(GAUSSIANS, k, 0);
    const dg = spectrumGauss(GAUSSIANS, k / Math.SQRT2, k / Math.SQRT2);
    assert.ok(Math.abs(Math.sqrt(ax / dg) - 1) < 0.03, `k ${k}: ${ax} vs ${dg}`);
  }
});
