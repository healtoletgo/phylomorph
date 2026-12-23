import { clearance, columns, du, r0 as radiusScale, rings, sea } from './radial.js?v=1fdb0990';

let radiiOf;
const radii = () => (radiiOf ??= Array.from({ length: rings + 1 }, (_, i) => radiusScale * Math.expm1(i * du)));

function shoreline(lo, hi, h0, h1, logarithmic) {
  const fraction = (sea - h0) / (h1 - h0);
  return logarithmic ? lo + (lo + radiusScale) * Math.expm1(du * fraction) : lo + (hi - lo) * fraction;
}

function peakSlope(lo, start, end, h0, h1, eye, endHeight, logarithmic) {
  const endRise = endHeight - eye;
  const endSlope = endRise / end;
  if (!logarithmic || h1 <= h0) return endSlope;

  // s(r) = (h(r) - eye) / r. The sign of s' is the sign of
  // r * h'(r) - (h(r) - eye). For rising log terrain this decreases
  // monotonically, so there is at most one interior slope maximum.
  const scale = (h1 - h0) / du;
  const rise = (r) => h0 - eye + scale * Math.log1p((r - lo) / (lo + radiusScale));
  const numerator = (r) => (scale * r) / (r + radiusScale) - rise(r);
  if (numerator(start) <= 0 || (scale * end) / (end + radiusScale) >= endRise) return endSlope;
  let left = start;
  let right = end;
  for (let step = 0; step < 32; step++) {
    const middle = (left + right) / 2;
    if (numerator(middle) > 0) left = middle;
    else right = middle;
  }
  const peak = (left + right) / 2;
  return Math.max(endSlope, rise(peak) / peak);
}

function countBearing(heights, bearing, eye, logarithmic) {
  if (eye <= Math.max(sea, heights[bearing])) return 0;
  let horizon = -Infinity;
  let count = 0;
  let h0 = heights[bearing];
  const edges = radii();
  for (let i = 0; i < rings; i++) {
    const h1 = heights[(i + 1) * columns + bearing];
    const lo = edges[i];
    const hi = edges[i + 1];
    if (h0 > sea || h1 > sea) {
      const start = h0 < sea ? shoreline(lo, hi, h0, h1, logarithmic) : lo;
      const end = h1 < sea ? shoreline(lo, hi, h0, h1, logarithmic) : hi;
      if (start > lo) horizon = Math.max(horizon, (sea - eye) / start);
      const peak = peakSlope(lo, start, end, h0, h1, eye, Math.max(h1, sea), logarithmic);
      if (peak > horizon) {
        count++;
        horizon = peak;
      }
    }
    if (h1 <= sea) horizon = Math.max(horizon, (sea - eye) / hi);
    h0 = h1;
  }
  return count;
}

function summarize(counts) {
  const sorted = [...counts].sort((a, b) => a - b);
  const middle = columns / 2;
  return {
    median: (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.ceil(columns * 0.95) - 1],
    min: sorted[0],
    max: sorted[columns - 1],
    total: counts.reduce((total, count) => total + count, 0),
    counts,
  };
}

// Count authored radial cells that own a positive-width elevation-angle
// interval. The running maximum sightline slope includes sea as an occluder.
// This is a continuous profile sweep at the authored bearings in double
// precision, with no camera clipping, flat outer extension or bearings
// interpolated between columns. The counts describe sampled terrain.
export function analyze(heights) {
  if (heights.length !== columns * (rings + 1)) throw new Error('Unexpected terrain grid dimensions');
  const eye = heights[0] + clearance;
  return {
    log: summarize(Array.from({ length: columns }, (_, bearing) => countBearing(heights, bearing, eye, true))),
    physical: summarize(Array.from({ length: columns }, (_, bearing) => countBearing(heights, bearing, eye, false))),
  };
}
