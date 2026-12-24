// The estuary's spatial operations, ported from Landfall field.ts and evaluated on the Bedrock grid.
// The fixture holds authored controls and numeric inputs. Each neighbourhood operation reads
// a complete previous grid. Blur reads the continuous cone field within its radius. Gullies
// read 20 m out, and each spherical morphology pass reads up to its own radius.
export const shaping = /* wgsl */ `
@group(0) @binding(0) var<storage, read> control: array<f32>;
@group(0) @binding(1) var<storage, read_write> grid: array<f32>;
@group(0) @binding(2) var<uniform> liftMetres: f32;
@group(0) @binding(3) var<storage, read_write> scratch: array<f32>;

const GRID = COLUMNS * ROWS;
override operation: u32 = 0u;
override rangeIndex: u32 = 0u;
override sourceSlot: u32 = 0u;
override destinationSlot: u32 = 0u;

fn node(slot: u32, row: u32, col: i32) -> f32 {
  let wrap = u32(((col % i32(COLUMNS)) + i32(COLUMNS)) % i32(COLUMNS));
  let i = row * COLUMNS + wrap;
  if (slot == 0u) { return scratch[i]; }
  return grid[(slot - 1u) * GRID + i];
}

fn reconstructed(slot: u32, p: vec2f) -> f32 {
  // The radius and angle interpolate in the reference logarithmic chart.
  let u = min(log(1.0 + length(p) / R0), f32(ROWS - 1u) * DU) / DU;
  var angle = 0.0;
  if (any(p != vec2f(0.0))) { angle = atan2(p.y, p.x); }
  let v = angle / DU;
  let row0 = min(u32(floor(u)), ROWS - 1u);
  let row1 = min(row0 + 1u, ROWS - 1u);
  let col = i32(floor(v));
  let a = mix(node(slot, row0, col), node(slot, row1, col), fract(u));
  let b = mix(node(slot, row0, col + 1), node(slot, row1, col + 1), fract(u));
  return mix(a, b, fract(v));
}

fn coord(n: u32) -> vec3f {
  let u = f32(n / COLUMNS) * DU;
  let angle = f32(n % COLUMNS) * DU;
  let r = R0 * (exp(u) - 1.0);
  return vec3f(r * vec2f(cos(angle), sin(angle)), R0 * exp(u) * DU);
}

fn pair(at: u32) -> vec2f {
  return vec2f(control[at], control[at + 1u]);
}

fn ease(x: f32) -> f32 {
  let v = clamp(x, 0.0, 1.0);
  return v * v * (3.0 - 2.0 * v);
}

fn conicalMasses(p: vec2f) -> f32 {
  let first = CONES[rangeIndex];
  let end = first + 4u * CONE_COUNT[rangeIndex];
  var height = 0.0;
  for (var at = first; at < end; at += 4u) {
    let radius = control[at + 3u];
    let d = p - pair(at);
    let r2 = dot(d, d);
    if (r2 < radius * radius) {
      height = max(height, control[at + 2u] * max(0.0, 1.0 - sqrt(r2) / radius));
    }
  }
  return height;
}

fn blur(p: vec2f) -> f32 {
  let r = length(p);
  if (r < MASS_NEAR[rangeIndex] || r > MASS_FAR[rangeIndex]) { return 0.0; }
  var total = 0.0;
  let radius = BLUR[rangeIndex];
  for (var i = 0; i < 24; i += 1) {
    let r = radius * sqrt((f32(i) + 0.5) / 24.0);
    let a = f32(i) * 2.399963;
    total += conicalMasses(p + r * vec2f(cos(a), sin(a)));
  }
  return total / 24.0;
}

fn curved(p: vec2f) -> f32 {
  let c = CURVE[rangeIndex];
  let h = reconstructed(sourceSlot, p);
  return (0.5 + (pow(max(h / c.z, 0.0), c.x) - 0.5) * c.y) * c.z;
}

fn gullyJitter(c: vec2i, seed: i32, octave: i32) -> vec2f {
  var h = (u32(c.x) * 374761393u) ^ (u32(c.y) * 668265263u) ^ (u32(seed + 1) * 1442695041u) ^ (u32(octave + 1) * 2246822519u);
  h = (h ^ (h >> 13u)) * 1274126177u;
  h ^= h >> 16u;
  var k = h * 2654435761u;
  k = (k ^ (k >> 15u)) * 2246822519u;
  k ^= k >> 13u;
  return vec2f(f32(h), f32(k)) / 4294967296.0;
}

fn gullies(p: vec2f, spacing: f32) -> f32 {
  let first = GULLY_WAVE[rangeIndex];
  let second = GULLY_FORM[rangeIndex];
  let angle = radians(second.z);
  let seed = i32(second.w);
  let heightScale = 396.0;
  let reachScale = 1500.0;
  let epsilon = 20.0;
  let h = curved(p) / heightScale;
  if (first.x <= spacing) { return h * heightScale; }
  let dx = vec2f(epsilon, 0.0);
  let dz = vec2f(0.0, epsilon);
  let baseSlope = vec2f(curved(p + dx) - curved(p - dx), curved(p + dz) - curved(p - dz))
    / (2.0 * epsilon) * (reachScale / heightScale);
  let branchLength = 0.7 * max(length(baseSlope), 0.5);
  var sum = 0.0;
  var amplitude = first.w / heightScale;
  var frequency = 1.0 / first.x;
  var addedSlope = vec2f(0.0);
  var mask = 1.0;
  var previous = clamp((h - 0.35) / 0.35, -1.0, 1.0);
  for (var i = 0; i < min(8, i32(first.y)); i += 1) {
    let weight = clamp(1.0 / frequency / spacing - 1.0, 0.0, 1.0);
    if (weight <= 0.0) { break; }
    let fall = baseSlope + addedSlope * (1.0 + 2.0 * second.y);
    let grade = length(baseSlope + addedSlope) * heightScale / reachScale;
    var gate = 1.0;
    if (second.z > 0.0) {
      gate = smoothstep(angle - radians(8.0), angle + radians(8.0), atan(grade));
    } else if (i == 0) {
      gate = smoothstep(0.0, 0.05, grade);
    }
    mask *= gate;
    let fallLength = length(fall);
    var dir = vec2f(1.0, 0.0);
    if (fallLength > 1e-6) { dir = fall / fallLength; }
    let perp = vec2f(-dir.y, dir.x);
    let q = p * frequency;
    let cell = vec2i(floor(q));
    var waveSum = 0.0;
    var slopeSum = 0.0;
    var weightSum = 0.0;
    var phaseSum = vec2f(0.0);
    for (var j = -1; j <= 2; j += 1) {
      for (var k = -1; k <= 2; k += 1) {
        let c = cell + vec2i(k, j);
        let d = q - (vec2f(c) + gullyJitter(c, seed, i));
        let w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0);
        let x = dot(d, perp);
        let phase = 6.283185307 * x;
        let wave = vec2f(cos(phase), sin(phase));
        let fraction = fract(x + 0.5) - 0.5;
        waveSum += w * mix(wave.x, 1.0 - 4.0 * abs(fraction), second.x);
        slopeSum += w * mix(-wave.y * 6.283185307, -4.0 * sign(fraction), second.x) * frequency * reachScale;
        weightSum += w;
        phaseSum += w * wave;
      }
    }
    weightSum = max(weightSum, 1e-6);
    let normalization = 1.0 / mix(1.0, max(length(phaseSum) / weightSum, 0.3), 0.6);
    let wave = waveSum / weightSum * normalization;
    let slope = slopeSum / weightSum * normalization;
    previous = mix(previous, wave, mix(1.0, mask, second.x));
    sum += amplitude * previous * weight;
    addedSlope += mask * amplitude * slope * perp + second.y * branchLength * sign(slope) * perp;
    frequency *= 2.0;
    amplitude *= first.z;
  }
  return (h + sum) * heightScale;
}

// Use a sign to share the spherical minimum and maximum on the same 17x17 lattice.
fn roundBall(p: vec2f, spacing: f32, radius: f32, direction: f32) -> f32 {
  if (radius < 0.5 * spacing) { return reconstructed(sourceSlot, p); }
  let step = radius / 8.0;
  var best = -1e9;
  for (var j = -8; j <= 8; j += 1) {
    for (var i = -8; i <= 8; i += 1) {
      let d = vec2f(f32(i), f32(j)) * step;
      let r2 = dot(d, d);
      if (r2 > radius * radius) { continue; }
      let cap = sqrt(radius * radius - r2) - radius;
      best = max(best, direction * reconstructed(sourceSlot, p + d) + cap);
    }
  }
  return best * direction;
}

@compute @workgroup_size(64)
fn rangePass(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= GRID) { return; }
  let pos = coord(id.x);
  var height = 0.0;
  switch operation {
    case 0u: { height = blur(pos.xy); }
    case 1u: { height = gullies(pos.xy, pos.z); }
    case 2u: { height = roundBall(pos.xy, pos.z, EROSION[rangeIndex], -1.0); }
    default: { height = roundBall(pos.xy, pos.z, DILATION[rangeIndex], 1.0); }
  }
  if (destinationSlot == 0u) { scratch[id.x] = height; }
  else { grid[(destinationSlot - 1u) * GRID + id.x] = height; }
}

fn wrapDegrees(angle: f32) -> f32 {
  return angle - 360.0 * floor(angle / 360.0);
}

fn sector(p: vec2f, i: u32) -> f32 {
  let bounds = SECTOR[i];
  let r = length(p);
  if (r < bounds.z || r > bounds.w) { return 0.0; }
  var span = wrapDegrees(bounds.y - bounds.x + 360.0);
  if (span == 0.0) { span = 360.0; }
  let bearing = wrapDegrees(degrees(atan2(p.x, -p.y)) + 360.0 - bounds.x + 360.0);
  let inner = select(-min(bearing - span, 360.0 - bearing), min(bearing, span - bearing), bearing <= span);
  let arc = select(radians(inner) * r, 1e9, span >= 360.0);
  return ease(min(arc, min(r - bounds.z, bounds.w - r)) / max(SECTOR_EDGE[i], 1e-3));
}

struct CourseHit {
  segment: u32,
  fraction: f32,
  distance: f32,
  side: f32,
  along: f32,
}

fn nearestCourse(p: vec2f, first: u32, count: u32, closed: bool) -> CourseHit {
  var hit = CourseHit(0u, 0.0, 1e30, 1.0, 0.0);
  let segments = select(count - 1u, count, closed);
  for (var j = 0u; j < segments; j += 1u) {
    let at = first + 3u * j;
    let a = pair(at);
    let ab = pair(first + 3u * ((j + 1u) % count)) - a;
    let ap = p - a;
    let ab2 = dot(ab, ab);
    let t = clamp(dot(ap, ab) / max(ab2, 1e-6), 0.0, 1.0);
    let d = length(ap - t * ab);
    if (d < hit.distance) {
      hit = CourseHit(j, t, d, select(-1.0, 1.0, ab.x * ap.y - ab.y * ap.x < 0.0),
        control[at + 2u] + t * sqrt(ab2));
    }
  }
  return hit;
}

fn crest(p: vec2f, i: u32) -> f32 {
  let distance = nearestCourse(p, CREST[i], CREST_COUNT[i], false).distance;
  let a = CREST_FORM[i];
  let weight = 1.0 - ease((distance - a.x * (1.0 - a.z)) / max(a.x * a.z, 1e-6));
  return a.y * weight;
}

fn rangeHeight(p: vec2f, i: u32, slot: u32) -> f32 {
  let weight = sector(p, i);
  var rounded = 0.0;
  if (weight > 0.0) { rounded = reconstructed(slot, p) * weight; }
  return max(rounded, crest(p, i));
}

fn lattice(c: vec2i, salt: u32) -> f32 {
  var hash = (u32(c.x) * 0x27d4eb2fu) ^ (u32(c.y) * 0x165667b1u) ^ (salt * 0x9e3779b1u);
  hash ^= hash >> 15u;
  hash *= 0x85ebca6bu;
  hash ^= hash >> 13u;
  hash *= 0xc2b2ae35u;
  hash ^= hash >> 16u;
  return f32(hash >> 8u) / 8388608.0 - 1.0;
}

fn valueBand(q: vec2f, salt: u32) -> f32 {
  let cell = vec2i(floor(q));
  let f = fract(q);
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = mix(lattice(cell, salt), lattice(cell + vec2i(1, 0), salt), w.x);
  let b = mix(lattice(cell + vec2i(0, 1), salt), lattice(cell + vec2i(1, 1), salt), w.x);
  return mix(a, b, w.y);
}

fn displacement(p: vec2f, spacing: f32) -> f32 {
  var height = 0.0;
  for (var i = 0u; i < DETAIL_OCTAVES; i += 1u) {
    let octave = exp2(-f32(i));
    let wavelength = DETAIL_WAVELENGTH * octave;
    let weight = clamp(wavelength / spacing - 2.0, 0.0, 1.0);
    if (weight <= 0.0) { break; }
    height += (DETAIL_HEIGHT * octave) * weight * valueBand(p / wavelength, DETAIL_SEED * 64u + i);
  }
  return height;
}

fn pins(p: vec2f) -> f32 {
  var weight = 0.0;
  var height = 0.0;
  var near = 0.0;
  for (var i = 0u; i < PIN_COUNT; i += 1u) {
    let at = PIN_OFFSET + 4u * i;
    let radius = control[at + 3u];
    let r = length(p - pair(at));
    if (r >= radius) { continue; }
    let w = pow(1.0 / max(r, 1e-3) - 1.0 / radius, 2.0);
    let edit = select(0.0, liftMetres, i == PRIMARY_SUMMIT);
    weight += w;
    height += w * (control[at + 2u] + edit);
    near = max(near, 1.0 - r / radius);
  }
  if (weight <= 0.0) { return 0.0; }
  return height / weight * ease(near / 0.5);
}

fn shore(p: vec2f, h: f32) -> f32 {
  let c = nearestCourse(p, COAST, COAST_COUNT, COAST_CLOSED);
  if (c.side > 0.0) {
    return SEA - (min(LIP, c.distance * 1.7320508) + min(OCEAN_DEPTH, c.distance * BEACH));
  }
  return min(h, SEA + (h - SEA) * ease(c.distance / BANK));
}

fn untrenched(p: vec2f, spacing: f32) -> f32 {
  let mass = max(rangeHeight(p, 0u, 2u), rangeHeight(p, 1u, 1u));
  let ground = displacement(p, spacing) + max(GROUND_AT_EYE, SEA + mass);
  return pins(p) + shore(p, ground);
}

// One ordered pass over the entire course. A changed pin can affect every
// downstream sample until another section supplies a lower level.
@compute @workgroup_size(1)
fn levels() {
  var minimum = 1e30;
  for (var i = 0u; i < RIVER_COUNT; i += 1u) {
    let h = untrenched(pair(RIVER + 3u * i), 0.001);
    minimum = min(minimum, h);
    grid[LEVELS + i] = select(control[RIVER_SECTION + 4u * i + 3u], minimum, RIVER_IMPLICIT);
    grid[LEVELS + RIVER_COUNT + i] = h;
  }
}

fn trench(p: vec2f, h: f32) -> f32 {
  let c = nearestCourse(p, RIVER, RIVER_COUNT, false);
  let a = RIVER_SECTION + 4u * c.segment;
  let b = a + 4u;
  let valley = mix(control[a + 2u], control[b + 2u], c.fraction);
  let e = c.distance;
  if (e >= valley) { return h; }
  let halfWidth = mix(control[a], control[b], c.fraction);
  let level = mix(grid[LEVELS + c.segment], grid[LEVELS + c.segment + 1u], c.fraction);
  if (e < halfWidth) {
    let depth = mix(control[a + 1u], control[b + 1u], c.fraction);
    return min(h, level - depth * (1.0 - e * e / max(halfWidth * halfWidth, 1e-6)));
  }
  return min(h, level + (h - level) * ease((e - halfWidth) / max(valley - halfWidth, 1e-3)));
}

@compute @workgroup_size(64)
fn land(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= GRID) { return; }
  let q = coord(id.x);
  scratch[id.x] = trench(q.xy, untrenched(q.xy, q.z));
}
`;
