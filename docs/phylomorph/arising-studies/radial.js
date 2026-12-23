// The terrain's layout is the kernel's (radial.rs terrainLayout): readLayout(terrainLayout()) sets these once the kernel has
// loaded, before any use.
export let columns, rings, du, r0, sea, clearance;
const blockSize = 16;
let blocks, heightCount, radiusStart, blockStart, sectorStart, gradientStart, horizonStart;
export function readLayout(layout) {
  [columns, rings, r0, sea, clearance] = layout;
  du = (2 * Math.PI) / columns;
  blocks = Math.ceil(rings / blockSize);
  heightCount = columns * (rings + 1);
  radiusStart = heightCount;
  blockStart = radiusStart + rings + 1;
  sectorStart = blockStart + columns * blocks;
  // the ground's gradient at every stored point, (radial height per metre, angular height per radian), for the shading slope
  gradientStart = sectorStart + columns;
  horizonStart = gradientStart + 2 * heightCount;
}

const bins = 512;
export function horizonBytes(inverse) {
  return columns * (inverse ? bins : rings) * 4;
}
export function gridBytes(inverse) {
  return 4 * horizonStart + horizonBytes(inverse);
}
// Map all sightline slopes to a finite interval. More bands near level.
// Each band starts at the earliest radial cell that could reach its lower edge.
const thresholds = Float64Array.from({ length: bins }, (_, i) => {
  const x = (2 * i) / bins - 1;
  return (0.25 * x) / (1 - Math.abs(x));
});

// At each bearing, remember the highest slope seen so far from the fixed Eye.
// Bound the whole cell using the higher endpoint and the more favourable
// radius. This covers the log interpolant even when its steepest sightline
// is inside the cell. Interpolating two running maxima gives an upper bound
// on the maximum of the angular interpolation, even across occlusions.
export function packGrid(heights, inverse = false) {
  if (heights.length !== heightCount) throw new Error('Unexpected terrain grid dimensions');
  const packed = new Float32Array(gridBytes(inverse) / Float32Array.BYTES_PER_ELEMENT);
  packed.set(heights);
  for (let i = 0; i <= rings; i++) packed[radiusStart + i] = r0 * Math.expm1(i * du);
  // central differences over the neighbouring rows and columns: the slope between four such points is interpolated, so
  // the shading normal is continuous across the cells' edges (the height itself stays bilinear)
  for (let m = 0; m <= rings; m++) {
    const lo = Math.max(m - 1, 0);
    const hi = Math.min(m + 1, rings);
    const span = packed[radiusStart + hi] - packed[radiusStart + lo];
    for (let c = 0; c < columns; c++) {
      const at = gradientStart + 2 * (m * columns + c);
      packed[at] = (packed[hi * columns + c] - packed[lo * columns + c]) / span;
      packed[at + 1] =
        (packed[m * columns + ((c + 1) % columns)] - packed[m * columns + ((c + columns - 1) % columns)]) / (2 * du);
    }
  }

  // Both interpolants stay below the largest of the four corner heights.
  // Use the nearer radius for a positive rise and the farther one for a drop.
  const eye = packed[0] + clearance;
  function upperSlope(i, height) {
    const rise = height - eye;
    const radius = packed[radiusStart + i + Number(rise < 0)];
    return radius === 0 ? 3.4e38 : rise / radius;
  }
  for (let j = 0; j < columns; j++) {
    const next = (j + 1) % columns;
    let bin = 0;
    const offset = horizonStart + j * bins;
    let horizon = -Infinity;
    let sector = -Infinity;
    let block = -Infinity;
    let low = Math.max(packed[j], packed[next]);
    for (let i = 0; i < rings; i++) {
      const row = (i + 1) * columns;
      const high = Math.max(packed[row + j], packed[row + next]);
      const upper = upperSlope(i, Math.max(low, high));
      if (inverse) {
        while (bin < bins && thresholds[bin] <= upper) packed[offset + bin++] = i;
      } else {
        const top = Math.max(packed[row + j], packed[row + j - columns]);
        horizon = Math.max(horizon, upperSlope(i, top));
        packed[horizonStart + i * columns + j] = horizon;
      }
      block = Math.max(block, upper);
      low = high;
      if ((i + 1) % blockSize === 0 || i + 1 === rings) {
        sector = Math.max(sector, block);
        packed[blockStart + j * blocks + Math.floor(i / blockSize)] = block;
        block = -Infinity;
      }
    }
    if (inverse) packed.fill(rings, offset + bin, offset + bins);
    // The outer edge is held flat. Bounding it at both endpoints also covers
    // the below-eye case, where the slope approaches zero farther out.
    const tail = low - eye;
    packed[sectorStart + j] = Math.max(sector, tail / packed[radiusStart + rings], tail / 60000);
  }
  return packed;
}

export function radial(inverse) {
  return `
@group(0) @binding(1) var<storage, read> grid: array<f32>;

const terrainColumns = ${columns}u;
const terrainRings = ${rings}u;
const terrainDu = ${du};
const terrainR0 = ${r0}.0;
const terrainClearance = ${clearance};
const terrainSea = ${sea};
const terrainNear = 0.3;
const terrainFar = 60000.0;
const terrainBlockSize = ${blockSize}u;
const terrainBlocks = ${blocks}u;
const terrainRadiusStart = ${radiusStart}u;
const terrainBlockStart = ${blockStart}u;
const terrainSectorStart = ${sectorStart}u;
const terrainGradientStart = ${gradientStart}u;

struct TerrainAzimuth { first: u32, next: u32, weight: f32 }

fn terrainAzimuth(direction: vec2f) -> TerrainAzimuth {
  let column = atan2(-direction.y, direction.x) / terrainDu;
  let k = i32(floor(column));
  let first = u32((k + i32(terrainColumns)) % i32(terrainColumns));
  return TerrainAzimuth(first, (first + 1u) % terrainColumns, fract(column));
}

fn terrainCorners(i: u32, a: TerrainAzimuth) -> vec2f {
  let row = i * terrainColumns;
  return vec2f(grid[row + a.first], grid[row + a.next]);
}

fn terrainLerp(a: f32, b: f32, t: f32) -> f32 {
  return fma(b - a, t, a);
}

fn terrainRing(i: u32, a: TerrainAzimuth) -> f32 {
  let h = terrainCorners(i, a);
  return terrainLerp(h.x, h.y, a.weight);
}

fn terrainRadius(i: u32) -> f32 {
  return grid[terrainRadiusStart + i];
}

fn terrainIndex(r: f32) -> u32 {
  let i = min(u32(log(1.0 + r / terrainR0) / terrainDu), terrainRings);
  // Correct the ring index if the logarithm rounded across a stored boundary.
  if (r < terrainRadius(i)) { return i - 1u; }
  if (i < terrainRings && r >= terrainRadius(i + 1u)) { return i + 1u; }
  return i;
}

fn terrainFraction(r: f32, radii: vec2f, logarithmic: bool) -> f32 {
  if (r <= radii.x) { return 0.0; }
  if (r >= radii.y) { return 1.0; }
  if (logarithmic) {
    return clamp(log((r + terrainR0) / (radii.x + terrainR0)) / terrainDu, 0.0, 1.0);
  }
  return (r - radii.x) / (radii.y - radii.x);
}

// The ground's gradient at a stored point (ring m, column c), made once by packGrid.
fn terrainNode(m: u32, c: u32) -> vec2f {
  let at = terrainGradientStart + 2u * (m * terrainColumns + c);
  return vec2f(grid[at], grid[at + 1u]);
}

fn terrainSurface(r: f32, direction: vec2f, a: TerrainAzimuth, logarithmic: bool) -> vec3f {
  let i = terrainIndex(r);
  let inner = terrainCorners(i, a);
  let h0 = terrainLerp(inner.x, inner.y, a.weight);
  var h = h0;
  var t = 0.0;
  var outerRow = i;
  if (i < terrainRings) {
    let outer = terrainCorners(i + 1u, a);
    let h1 = terrainLerp(outer.x, outer.y, a.weight);
    t = terrainFraction(r, vec2f(terrainRadius(i), terrainRadius(i + 1u)), logarithmic);
    h = terrainLerp(h0, h1, t);
    outerRow = i + 1u;
  }
  if (h <= terrainSea) { return vec3f(terrainSea, 0, 0); }
  let g0 = mix(terrainNode(i, a.first), terrainNode(i, a.next), a.weight);
  let g1 = mix(terrainNode(outerRow, a.first), terrainNode(outerRow, a.next), a.weight);
  let g = mix(g0, g1, t);
  return vec3f(h, g.x * direction + (g.y / max(r, 1.0e-3)) * vec2f(direction.y, -direction.x));
}

fn terrainHeight(p: vec2f, logarithmic: bool) -> f32 {
  let r = length(p);
  if (r == 0.0) { return max(grid[0], terrainSea); }
  return terrainSurface(r, p / r, terrainAzimuth(p), logarithmic).x;
}

fn terrainFlat(eye: f32, slope: f32, h: f32, lo: f32, hi: f32) -> f32 {
  if (fma(slope, lo, eye - h) <= 0.0) { return lo; }
  if (slope < 0.0) {
    let r = (h - eye) / slope;
    if (r <= hi) { return r; }
  }
  return -1.0;
}

fn terrainGap(line: vec2f, r: f32, radii: vec2f, h: vec2f, logarithmic: bool) -> f32 {
  return fma(line.y, r, fma(h.x - h.y, terrainFraction(r, radii, logarithmic), line.x - h.x));
}

fn terrainCell(line: vec2f, radii: vec2f, h: vec2f, start: f32, end: f32,
               logarithmic: bool) -> f32 {
  let gap0 = terrainGap(line, start, radii, h, logarithmic);
  if (gap0 <= 0.0) { return start; }
  let gap1 = terrainGap(line, end, radii, h, logarithmic);
  if (!logarithmic) {
    if (gap1 <= 0.0) { return terrainLerp(start, end, gap0 / (gap0 - gap1)); }
    return -1.0;
  }

  var hi = end;
  if (gap1 > 0.0) {
    let rise = h.y - h.x;
    if (rise <= 0.0 || line.y <= 0.0) { return -1.0; }
    hi = rise / (terrainDu * line.y) - terrainR0;
    if (hi <= start || hi >= end || terrainGap(line, hi, radii, h, true) > 0.0) { return -1.0; }
  }
  var lo = start;
  for (var i = 0u; i < 16u; i++) {
    let middle = 0.5 * (lo + hi);
    if (terrainGap(line, middle, radii, h, true) <= 0.0) { hi = middle; } else { lo = middle; }
  }
  return hi;
}

fn terrainRecord(distance: f32, surface: vec3f) -> vec4f {
  return vec4f(select(distance, -distance, surface.x > terrainSea), surface);
}

fn firstPossible(a: TerrainAzimuth, bound: f32) -> u32 {
${
  inverse
    ? `
  let x = bound / (0.25 + abs(bound));
  let bin = min(u32((1. + x)*${bins / 2}.0 - 0.001),${bins - 1}u);
  return u32(grid[${horizonStart}u + a.first*${bins}u + bin]);`
    : `
  var lo = 0u;
  var hi = terrainRings;
  while (lo < hi) {
    let mid = (lo + hi) / 2u;
    let row = ${horizonStart}u + mid * terrainColumns;
    let horizon = terrainLerp(grid[row + a.first], grid[row + a.next], a.weight);
    if (horizon < bound) { lo = mid + 1u; } else { hi = mid; }
  }
  return lo;`
}

}

fn terrainHit(d: vec3f, logarithmic: bool, indexed: bool) -> vec4f {
  let norm = length(d);
  if (norm == 0.0) { return vec4f(0); }
  let ray = d / norm;
  let eye = grid[0] + terrainClearance;
  let horizontal = length(ray.xz);
  if (horizontal == 0.0) {
    let h = max(grid[0], terrainSea);
    let t = terrainFlat(eye, ray.y, h, terrainNear, terrainFar);
    if (t >= 0.0) { return terrainRecord(t, vec3f(h, 0, 0)); }
    return vec4f(0);
  }

  let direction = ray.xz / horizontal;
  let a = terrainAzimuth(direction);
  let slope = ray.y / horizontal;
  let near = terrainNear * horizontal;
  let far = terrainFar * horizontal;
  let water = terrainFlat(eye, slope, terrainSea, near, far);
  let limit = select(far, water, water >= 0.0);
  let bound = slope - max(abs(slope) * 2.0e-6, 2.0e-6);
  if (grid[terrainSectorStart + a.first] >= bound) {
    var base = terrainIndex(near);
    if (indexed) { base = max(base, firstPossible(a, bound)); }
    let line = vec2f(eye, slope);
    while (base < terrainRings) {
      let block = base / terrainBlockSize;
      let end = min((block + 1u) * terrainBlockSize, terrainRings);
      if (grid[terrainBlockStart + a.first * terrainBlocks + block] >= bound) {
        var r0 = terrainRadius(base);
        var h0 = terrainRing(base, a);
        for (var i = base; i < end; i++) {
          if (r0 > limit) { break; }
          let r1 = terrainRadius(i + 1u);
          let h1 = terrainRing(i + 1u, a);
          let r = terrainCell(line, vec2f(r0, r1), vec2f(h0, h1), max(near, r0), min(limit, r1), logarithmic);
          if (r >= 0.0) { return terrainRecord(r / horizontal, terrainSurface(r, direction, a, logarithmic)); }
          r0 = r1;
          h0 = h1;
        }
      }
      base = end;
      if (terrainRadius(base) > limit) { break; }
    }

    let edge = max(near, terrainRadius(terrainRings));
    if (edge <= limit) {
      let r = terrainFlat(eye, slope, terrainRing(terrainRings, a), edge, limit);
      if (r >= 0.0) { return terrainRecord(r / horizontal, terrainSurface(r, direction, a, logarithmic)); }
    }
  }
  if (water >= 0.0) { return vec4f(water / horizontal, terrainSea, 0, 0); }
  return vec4f(0);
}
`;
}
