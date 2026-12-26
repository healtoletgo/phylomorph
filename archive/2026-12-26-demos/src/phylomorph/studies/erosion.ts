// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not
// distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// The erosion filter ("Fast and Gorgeous Erosion Filter", blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html)
// by Rune Skovbo Johansen, with Phacelle noise and Inigo Quilez's gradient noise. Ported to TypeScript from the Rust CPU
// port in the bevy_erosion_filter crate (docs.rs/crate/bevy_erosion_filter, src/cpu.rs), keeping its names and meanings.

const TAU = Math.PI * 2;
const fract = (v: number): number => v - Math.floor(v);

export type V3 = [number, number, number];

// Inigo Quilez 2D hash: a vector in roughly -1..1 for a lattice point
export function hash2(x: number, y: number): [number, number] {
  const kx = 0.3183099,
    ky = 0.3678794;
  const a = x * kx + ky,
    b = y * ky + kx;
  const s = fract(a * b * (a + b));
  return [-1 + 2 * fract(16 * kx * s), -1 + 2 * fract(16 * ky * s)];
}

// Inigo Quilez gradient noise with analytic derivatives: [value, d/dx, d/dy]
export function noised(px: number, py: number): V3 {
  const ix = Math.floor(px),
    iy = Math.floor(py),
    fx = px - ix,
    fy = py - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1),
    duy = 30 * fy * fy * (fy * (fy - 2) + 1);
  const ga = hash2(ix, iy),
    gb = hash2(ix + 1, iy),
    gc = hash2(ix, iy + 1),
    gd = hash2(ix + 1, iy + 1);
  const va = ga[0] * fx + ga[1] * fy,
    vb = gb[0] * (fx - 1) + gb[1] * fy,
    vc = gc[0] * fx + gc[1] * (fy - 1),
    vd = gd[0] * (fx - 1) + gd[1] * (fy - 1);
  const k = va - vb - vc + vd;
  const value = va + ux * (vb - va) + uy * (vc - va) + ux * uy * k;
  const dx = ga[0] + ux * (gb[0] - ga[0]) + uy * (gc[0] - ga[0]) + ux * uy * (ga[0] - gb[0] - gc[0] + gd[0]);
  const dy = ga[1] + ux * (gb[1] - ga[1]) + uy * (gc[1] - ga[1]) + ux * uy * (ga[1] - gb[1] - gc[1] + gd[1]);
  return [value, dx + dux * (uy * k + vb - va), dy + duy * (ux * k + vc - va)];
}

// standard fBm of noised: [value, d/dx, d/dy]
export function fbm(px: number, py: number, frequency: number, octaves: number, lacunarity: number, gain: number): V3 {
  let v = 0,
    dx = 0,
    dy = 0,
    freq = frequency,
    amp = 1;
  for (let i = 0; i < octaves; i++) {
    const n = noised(px * freq, py * freq);
    v += n[0] * amp;
    dx += n[1] * amp * freq;
    dy += n[2] * amp * freq;
    amp *= gain;
    freq *= lacunarity;
  }
  return [v, dx, dy];
}

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
// 1 - (1 - t)^power
const powInv = (t: number, power: number): number => 1 - (1 - clamp01(t)) ** power;
// 1 - (1 - t)^2
const easeOut = (t: number): number => {
  const v = 1 - clamp01(t);
  return 1 - v * v;
};
// t, with its start rounded off over the range 0..smoothing
const smoothStart = (t: number, smoothing: number): number =>
  t >= smoothing ? t - 0.5 * smoothing : (0.5 * t * t) / smoothing;
const sign = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

// Phacelle noise: [cos wave, sin wave, side direction x, y], the direction scaled by freq * TAU
export function phacelleNoise(
  px: number,
  py: number,
  dirX: number,
  dirY: number,
  freq: number,
  offsetCycles: number,
  normalization: number,
): [number, number, number, number] {
  const sx = dirY * -1 * freq * TAU,
    sy = dirX * freq * TAU;
  const offset = offsetCycles * TAU;
  const ix = Math.floor(px),
    iy = Math.floor(py),
    fx = px - ix,
    fy = py - iy;
  let pdx = 0,
    pdy = 0,
    wsum = 0;
  for (let i = -1; i <= 2; i++)
    for (let j = -1; j <= 2; j++) {
      const h = hash2(ix + i, iy + j);
      const vx = fx - i - h[0] * 0.5,
        vy = fy - j - h[1] * 0.5;
      const w = Math.max(Math.exp(-(vx * vx + vy * vy) * 2) - 0.01111, 0);
      wsum += w;
      const a = vx * sx + vy * sy + offset;
      pdx += Math.cos(a) * w;
      pdy += Math.sin(a) * w;
    }
  const ix2 = pdx / wsum,
    iy2 = pdy / wsum;
  const mag = Math.max(1 - normalization, Math.hypot(ix2, iy2));
  return [ix2 / mag, iy2 / mag, sx, sy];
}

export type ErosionParams = {
  scale: number; // size of the largest gullies, in land units
  strength: number; // how deep the gullies cut
  gullyWeight: number; // how much each octave counts toward height
  detail: number; // how fast detail fades in on steep ground
  rounding: [number, number, number, number]; // ridge, crease, initial-slope, per-octave rounding
  onset: [number, number, number, number]; // slope at which erosion starts: initial, octaves, ridge map initial, octaves
  assumedSlope: [number, number]; // slope gullies assume, and how much of it replaces the real slope
  cellScale: number;
  normalization: number;
  octaves: number;
  lacunarity: number;
  gain: number;
};
export const defaultParams = (): ErosionParams => ({
  scale: 0.15,
  strength: 0.22,
  gullyWeight: 0.5,
  detail: 1.5,
  rounding: [0.1, 0, 0.1, 2],
  onset: [1.25, 1.25, 2.8, 1.5],
  assumedSlope: [0.7, 1],
  cellScale: 0.7,
  normalization: 0.5,
  octaves: 5,
  lacunarity: 2,
  gain: 0.5,
});

// the erosion filter: the change [height, d/dx, d/dy] to make to a base height and slope at a point
export function erosionFilter(px: number, py: number, base: V3, fadeTargetIn: number, q: ErosionParams): V3 {
  let strength = q.strength * q.scale;
  let fadeTarget = Math.min(1, Math.max(-1, fadeTargetIn));
  let h = base[0],
    hx = base[1],
    hy = base[2];
  let freq = 1 / (q.scale * q.cellScale);
  const sl = Math.max(Math.hypot(base[1], base[2]), 1e-10);
  let roundingMult = 1;
  const roundingForInput = mix(q.rounding[1], q.rounding[0], clamp01(fadeTarget + 0.5)) * q.rounding[2];
  let combiMask = easeOut(smoothStart(sl * q.onset[0], roundingForInput * q.onset[0]));
  // the gully direction: the slope, pulled toward the assumed slope
  let gx = mix(base[1], (base[1] / sl) * q.assumedSlope[0], q.assumedSlope[1]),
    gy = mix(base[2], (base[2] / sl) * q.assumedSlope[0], q.assumedSlope[1]);
  for (let o = 0; o < q.octaves; o++) {
    const gl = Math.hypot(gx, gy);
    const nx = gl > 1e-10 ? gx / gl : gx,
      ny = gl > 1e-10 ? gy / gl : gy;
    const ph = phacelleNoise(px * freq, py * freq, nx, ny, q.cellScale, 0.25, q.normalization);
    const pzx = ph[2] * -freq,
      pzy = ph[3] * -freq;
    const sloping = Math.abs(ph[1]);
    const sg = sign(ph[1]);
    gx += sg * pzx * strength * q.gullyWeight;
    gy += sg * pzy * strength * q.gullyWeight;
    const oh = ph[0],
      ohx = ph[1] * pzx,
      ohy = ph[1] * pzy;
    const fh = mix(fadeTarget, oh * q.gullyWeight, combiMask),
      fhx = ohx * q.gullyWeight * combiMask,
      fhy = ohy * q.gullyWeight * combiMask;
    h += fh * strength;
    hx += fhx * strength;
    hy += fhy * strength;
    fadeTarget = fh;
    const roundingForOctave = mix(q.rounding[1], q.rounding[0], clamp01(ph[0] + 0.5)) * roundingMult;
    const newMask = easeOut(smoothStart(sloping * q.onset[1], roundingForOctave * q.onset[1]));
    combiMask = powInv(combiMask, q.detail) * newMask;
    strength *= q.gain;
    freq *= q.lacunarity;
    roundingMult *= q.rounding[3];
  }
  return [h - base[0], hx - base[1], hy - base[2]];
}
