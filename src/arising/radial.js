const columns = 556;
const rings = 912;
const du = (2 * Math.PI) / columns;
const r0 = 2;
const clearance = 1.7;
const blockSize = 16;
const blocks = Math.ceil(rings / blockSize);
const heightCount = columns * (rings + 1);
const radiusStart = heightCount;
const blockStart = radiusStart + rings + 1;
const sectorStart = blockStart + columns * blocks;
export const gridBytes = (sectorStart + columns) * Float32Array.BYTES_PER_ELEMENT;

export function packGrid(heights) {
  if (heights.length !== heightCount) throw new Error('Unexpected terrain grid dimensions');
  const packed = new Float32Array(gridBytes / Float32Array.BYTES_PER_ELEMENT);
  packed.set(heights);
  for (let i = 0; i <= rings; i++) packed[radiusStart + i] = r0 * Math.expm1(i * du);

  // Both interpolants stay below the largest of the four corner heights.
  // Over each cell, (height - eye) / r takes its maximum at one radial endpoint.
  const eye = packed[0] + clearance;
  for (let j = 0; j < columns; j++) {
    const next = (j + 1) % columns;
    let sector = -Infinity;
    let block = -Infinity;
    let low = Math.max(packed[j], packed[next]);
    for (let i = 0; i < rings; i++) {
      const row = (i + 1) * columns;
      const high = Math.max(packed[row + j], packed[row + next]);
      const rise = Math.max(low, high) - eye;
      const radius = packed[radiusStart + i + Number(rise < 0)];
      block = Math.max(block, radius === 0 ? 3.4e38 : rise / radius);
      low = high;
      if ((i + 1) % blockSize === 0 || i + 1 === rings) {
        sector = Math.max(sector, block);
        packed[blockStart + j * blocks + Math.floor(i / blockSize)] = block;
        block = -Infinity;
      }
    }
    // The outer edge is held flat. Bounding it at both endpoints also covers
    // the below-eye case, where the slope approaches zero farther out.
    const tail = low - eye;
    packed[sectorStart + j] = Math.max(sector, tail / packed[radiusStart + rings], tail / 60000);
  }
  return packed;
}

export const radial = `
@group(0) @binding(1) var<storage, read> grid: array<f32>;

const terrainColumns = ${columns}u;
const terrainRings = ${rings}u;
const terrainDu = ${du};
const terrainR0 = ${r0}.0;
const terrainClearance = ${clearance};
const terrainSea = -13.65;
const terrainNear = 0.3;
const terrainFar = 60000.0;
const terrainBlockSize = ${blockSize}u;
const terrainBlocks = ${blocks}u;
const terrainRadiusStart = ${radiusStart}u;
const terrainBlockStart = ${blockStart}u;
const terrainSectorStart = ${sectorStart}u;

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

fn terrainSurface(r: f32, direction: vec2f, a: TerrainAzimuth, logarithmic: bool) -> vec3f {
  let i = terrainIndex(r);
  let inner = terrainCorners(i, a);
  let h0 = terrainLerp(inner.x, inner.y, a.weight);
  var h = h0;
  var radialSlope = 0.0;
  var angularRise = inner.y - inner.x;
  if (i < terrainRings) {
    let outer = terrainCorners(i + 1u, a);
    let h1 = terrainLerp(outer.x, outer.y, a.weight);
    let radii = vec2f(terrainRadius(i), terrainRadius(i + 1u));
    let t = terrainFraction(r, radii, logarithmic);
    h = terrainLerp(h0, h1, t);
    let spacing = select(radii.y - radii.x, terrainDu * (r + terrainR0), logarithmic);
    radialSlope = (h1 - h0) / spacing;
    angularRise = terrainLerp(angularRise, outer.y - outer.x, t);
  }
  if (h <= terrainSea) { return vec3f(terrainSea, 0, 0); }
  let angularSlope = angularRise / (terrainDu * r);
  return vec3f(h, radialSlope * direction + angularSlope * vec2f(direction.y, -direction.x));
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

fn terrainHit(d: vec3f, logarithmic: bool) -> vec4f {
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
