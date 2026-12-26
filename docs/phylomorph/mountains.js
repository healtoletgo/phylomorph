"use strict";
(() => {
  // src/engine/math.ts
  var LN1000 = Math.log(1e3);

  // src/ink/time.ts
  var TAU = Math.PI * 2;

  // src/ink/space.ts
  var COMPRESSION_SCALE = 10;
  var HORIZON = 2e4;
  var COMPRESSION_RADIUS = COMPRESSION_SCALE * Math.log1p(HORIZON / COMPRESSION_SCALE);

  // src/phylomorph/terrain.ts
  var FAR = HORIZON;
  var AROUND = 720;
  var GROWTH = 1.025;
  var FIRST = 0.06;
  var SEA = -90;
  function radii() {
    const r = [0];
    for (let R = FIRST; R < FAR; R *= GROWTH) r.push(R);
    r.push(FAR);
    return r;
  }
  var ROWS = radii().length;
  var MATTER = { snowLine: 1750, rockSlope: [44, 56], snowSlope: [34, 48], greenTop: [300, 750] };
  var GLSL_TERRAIN = (
    /* glsl */
    `
uniform float uLand;
// the shape's tuning values: constants (1.0 = as designed; spread 1, gully detail 200 m) unless a page defines SHAPE_UNIFORMS
#ifdef SHAPE_UNIFORMS
uniform float uHeight, uDistance, uConcave, uSpread, uGullies, uDetail, uSpurs;
#else
const float uHeight = 1.0, uDistance = 1.0, uConcave = 2.4, uSpread = 1.0, uGullies = 1.0, uDetail = 200.0, uSpurs = 1.0;
#endif
const float SEA = ${SEA.toFixed(1)};
const float GROWTH = ${GROWTH.toFixed(4)};
const float FIRST = ${FIRST.toFixed(4)};
const float FARR = ${FAR.toFixed(1)};
const float AROUND = ${AROUND.toFixed(1)};
uint uhash(uvec2 q) {
  q = q * 1664525u + 1013904223u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  return q.x ^ q.y;
}
vec2 grad(vec2 i, uint st) {
  uint h = uhash(uvec2(ivec2(i)) + uvec2(st * 7919u, uint(uLand)));
  float a = float(h >> 8u) * (6.2831853 / 16777216.0);
  return vec2(cos(a), sin(a));
}
// gradient noise (-0.7..0.7) and its derivative, in cells
vec3 gn(vec2 p, uint st) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = grad(i, st), gb = grad(i + vec2(1, 0), st), gc = grad(i + vec2(0, 1), st), gd = grad(i + vec2(1, 1), st);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  float k = va - vb - vc + vd;
  float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
  vec2 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va);
  return vec3(v, d);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
// rounded swells: octaves of gradient noise
float swells(vec2 p, uint st, int octaves) {
  float s = 0.0, a = 1.0;
  for (int k = 0; k < 4; k++) {
    if (k >= octaves) break;
    s += a * gn(p, st + uint(k)).x;
    p = TURN * p * 2.03 + 17.0; a *= 0.5;
  }
  return s;
}
// the land is placed forms, one per cell, chosen by the cell's number (hash of cell and land stream, like grad)
float rnd(ivec2 c, uint st, uint k) { return float(uhash(uvec2(c) + uvec2(st * 7919u + k * 104729u, uint(uLand) + k * 31u)) >> 8u) / 16777216.0; }
float smaxK(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25 * clamp(min(a, b) / (0.3 * k), 0.0, 1.0);
}
float coast(vec2 p);
float knollAt(float R, float inland);
// one peak: n planar faces, each at its own reach (0.6 to 1.6), the point bent by a slow arc so ridges curve; the sides fall in concave sweeps (power p)
float pyr(vec2 q, float H, float r, float rot, int n, float sd) {
  q += r * 0.22 * vec2(sin(q.y / r * 1.7 + sd), sin(q.x / r * 1.3 + sd * 1.7));
  float f = -1e9;
  for (int k = 0; k < 5; k++) {
    if (k >= n) break;
    float a = rot + 6.2831853 * float(k) / float(n);
    float reach = 0.6 + uSpread * fract(sin(sd * 12.9898 + float(k) * 78.233) * 43758.5453);
    f = max(f, dot(q, vec2(cos(a), sin(a))) / reach);
  }
  return H * pow(max(1.0 - f / r, 0.0), uConcave);
}
// a spur: a ridge running down a face from the summit in a long arc (bend), a crease between two planes with concave fall-off,
// its two sides unequal (asym), so one reads lit and the other shaded. a is its direction, L its length, w its half-width
float spur(vec2 q, float H, float L, float a, float bend, float w, float asym) {
  vec2 d = vec2(cos(a), sin(a));
  float along = dot(q, d);
  float t = along / L;
  if (t <= 0.0 || t >= 1.0) return 0.0;
  float u = dot(q, vec2(-d.y, d.x)) - bend * L * t * t;
  float wt = w * (1.0 - 0.3 * t);
  float k = max(1.0 - abs(u) / (u > 0.0 ? wt * asym : wt / asym), 0.0);
  return uSpurs * H * pow(1.0 - t, 1.5) * k * k;
}
// peaks: one massif per cell, as in the guide: a dominant peak (1.0), three secondaries (0.6 to 0.75) staggered around it, and two front ridges
// (0.35 to 0.5) toward the eye; max() of faces keeps ridgelines sharp. One band of the ring.
float peaks(vec2 p, float cell, uint st, float r0, float r1, float h0, float hs, float eMin, inout float best, inout float top) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.7 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float rc = length(ctr);
    float env = smoothstep(r0 * uDistance, r0 * uDistance + 1500.0, rc) * (1.0 - smoothstep(r1 * uDistance - 1500.0, r1 * uDistance, rc));
    env *= step(eMin, rnd(c, st, 9u));
    if (env <= 0.0) continue;
    float H = uHeight * (h0 + hs * rnd(c, st, 3u)) * (0.5 + 0.5 * env);
    float r = H * (1.7 + 0.3 * rnd(c, st, 4u));
    vec2 q = p - ctr;
    if (dot(q, q) > 6.0 * r * r) continue;
    float rot = 6.2831853 * rnd(c, st, 6u);
    float sd = 10.0 * rnd(c, st, 7u);
    float h = pyr(q, H, r, rot, 4, sd);
    for (int k = 0; k < 4; k++) {
      uint kk = 60u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.4 * (rnd(c, st, kk) - 0.5)) / 4.0 + 0.6;
      h = max(h, spur(q, H * (0.8 + 0.15 * rnd(c, st, kk + 1u)), 1.8 * r, a, (rnd(c, st, kk + 2u) - 0.5) * 0.8, 0.45 * H, 1.3));
    }
    vec2 toEye = -ctr / rc;
    float ae = atan(toEye.y, toEye.x);
    for (int k = 0; k < 3; k++) {
      uint kk = 20u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.3 * rnd(c, st, kk)) / 3.0;
      float Hs = H * (0.6 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (0.8 + 0.4 * rnd(c, st, kk + 2u));
      vec2 qs = q - d * vec2(cos(a), sin(a));
      h = max(h, pyr(qs, Hs, Hs * 1.7, rot + 1.7 * float(k), 3, sd + 1.0 + float(k)));
      for (int m = 0; m < 2; m++)
        h = max(h, spur(qs, Hs * 0.9, 2.2 * Hs, a + (float(m) - 0.5) * 2.4 + 0.5 * rnd(c, st, kk + 3u), (rnd(c, st, kk + 3u) - 0.5) * 0.6, 0.45 * Hs, 1.3));
    }
    for (int k = 0; k < 2; k++) {
      uint kk = 40u + uint(k) * 4u;
      float a = ae + (float(k) - 0.5) * 1.1 + 0.4 * (rnd(c, st, kk) - 0.5);
      float Hf = H * (0.35 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (1.4 + 0.5 * rnd(c, st, kk + 2u));
      h = max(h, pyr(q - d * vec2(cos(a), sin(a)), Hf, Hf * 2.2, rot + 0.9 * float(k), 3, sd + 5.0 + float(k)));
    }
    if (h > best) { best = h; top = H; }
  }
  return best;
}
float allPeaks(vec2 p, out float top) {
  float best = 0.0; top = 1.0;
  // three ranges in depth: the nearer lower and fewer, the farther taller; dominant peaks stand about 18 to 25 degrees up, the front ridges 6 to 9
  peaks(p, 3600.0, 110u, 4200.0, 7500.0, 550.0, 200.0, 0.1, best, top);
  peaks(p, 4800.0, 120u, 6500.0, 10500.0, 1100.0, 500.0, 0.08, best, top);
  peaks(p, 6200.0, 100u, 9500.0, 14500.0, 2300.0, 800.0, 0.1, best, top);
  return best;
}
// erosion gullies: per octave, scattered points each carry a sharp-crested stripe across the local slope (so crests run downhill); each octave's own
// slope adds to the one the next sees, so the gullies branch. Returns (height, d/dx, d/dz) for one octave, height in -1..1
vec3 gullyOct(vec2 p, vec2 slope, float wl, uint st) {
  float len = length(slope);
  vec2 perp = len > 1e-4 ? vec2(-slope.y, slope.x) / len : vec2(1.0, 0.0);
  float cs = 2.0 * wl, freq = 6.2831853 / wl;
  ivec2 ic = ivec2(floor(p / cs));
  float sv = 0.0, sw = 0.0; vec2 sd = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 pt = (vec2(c) + 0.5 + 0.8 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cs;
    vec2 q = p - pt;
    float w = exp(-dot(q, q) / (0.45 * cs * cs));
    float ph = dot(q, perp) * freq + 6.2831853 * rnd(c, st, 3u);
    float s = sin(ph);
    sv += w * (1.0 - 2.0 * abs(s));
    sd += w * (-2.0 * sign(s) * cos(ph) * freq) * perp;
    sw += w;
  }
  return vec3(sv, sd) / max(sw, 1e-4);
}
// three octaves (900, 420, 200 m), the finest dropped where the land's grid (rows 2.5% of the distance apart) could not show it
float gullies(vec2 p, vec2 slope, float R) {
  float h = 0.0;
  float wl = 900.0;
  for (int k = 0; k < 3; k++) {
    float fade = smoothstep(R * 0.04, R * 0.08, wl);
    float amp = 0.11 * uGullies * wl * fade;
    vec3 o = gullyOct(p, slope, wl, 200u + uint(k));
    h += amp * o.x;
    slope += amp * o.yz;
    wl *= sqrt(uDetail / 900.0);
  }
  return h;
}
// hills: one dome per cell, stretched along a random turn, 0.12 to 0.2 of its radius high, smooth-maxed with its neighbours
float hills(vec2 p, float cell, uint st) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  float acc = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.6 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float r = cell * (0.6 + 0.4 * rnd(c, st, 3u));
    float H = r * (0.15 + 0.1 * rnd(c, st, 4u));
    // seen from the eye a crest lies below the horizon by an angle that shrinks with distance: near swells under the view, far ones stacking up
    float Rc = length(ctr);
    float room = Rc * mix(-0.02, 0.045, smoothstep(0.0, 6000.0, Rc)) - knollAt(Rc, 1.0);
    H = min(H, max(room, 0.0)) * smoothstep(100.0, 250.0, Rc);
    float a = 3.14159 * rnd(c, st, 5u);
    vec2 q = p - ctr;
    q = vec2(dot(q, vec2(cos(a), sin(a))) / 1.25, dot(q, vec2(-sin(a), cos(a))) * 1.25);
    float d2 = dot(q, q) / (r * r);
    if (d2 >= 1.0 || H <= 0.0) continue;
    float t = 1.0 - d2;
    acc = smaxK(acc, H * t * t, 0.3 * H);
  }
  return acc;
}
// how far past the shore p lies (metres, negative on land): a broad tilt (low toward the north-east, high toward the range)
// bent by continental noise at three scales: the one coast, bays and headlands, and the sea is where this is above zero
float coast(vec2 p) {
  // no sea for now: the land is a plain ringed with mountains (the bay below is kept for when the sea comes back)
  return -1e4;
  float tilt = 0.95 * p.x - 380.0 - p.y * p.y / 3200.0;
  return tilt + 1400.0 * gn(p / 5200.0 + 5.0, 70u).x + 420.0 * gn(p / 1700.0, 71u).x + 90.0 * gn(p / 520.0, 72u).x;
}
// the crown: the ground falls from the eye's spot at once, convex: grade about 2% at 10 m, 10 to 12% by 100 to 200 m, then eases to a bowl
float knollAt(float R, float inland) {
  inland = min(1.0, inland * 8.0);
  float fall = 0.12 * (R - 55.0 * (1.0 - exp(-R / 55.0)));
  return -45.0 * (1.0 - exp(-fall / 45.0)) * inland;
}
float rawLand(vec2 p, float R, float inland) {
  float tame = (0.3 + 0.7 * inland) * (1.0 - 0.85 * smoothstep(0.0, 700.0, p.x));
  float lift = 36.0 * inland - 320.0 * smoothstep(30.0, 800.0, p.x);
  float knoll = knollAt(R, inland);
  // hills: cells grow with distance (300 m near, 900 m, 2.2 km by the foothills), each scale fading in and out
  float wA = 1.0 - smoothstep(500.0, 1400.0, R);
  float wB = smoothstep(400.0, 1000.0, R) * (1.0 - smoothstep(3000.0, 6000.0, R));
  float wC = smoothstep(2500.0, 5000.0, R);
  float hl = 0.0;
  if (wA > 0.0) hl += wA * hills(p, 520.0, 11u) * smoothstep(30.0, 300.0, R);
  if (wB > 0.0) hl += wB * hills(p, 1300.0, 12u);
  if (wC > 0.0) hl += wC * hills(p, 3000.0, 13u) * (1.0 + 0.4 * smoothstep(3000.0, 9000.0, p.y));
  hl *= tame * min(1.0, inland * 8.0);
  // peaks: coarse cells over the range's envelope, with a little gully detail fading toward the summit
  float top;
  float pk = allPeaks(p, top);
  float range = max(pk, 0.0) * inland;
  // gullies on the faces: the slope of the massifs, none on the flat plain, fading to clean summits
  if (pk > 20.0) {
    vec2 e = vec2(40.0, 0.0);
    float tp = 1.0;
    vec2 g = vec2(allPeaks(p + e.xy, tp) - allPeaks(p - e.xy, tp), allPeaks(p + e.yx, tp) - allPeaks(p - e.yx, tp)) / 80.0;
    float steep = smoothstep(0.08, 0.5, length(g));
    float clean = 1.0 - smoothstep(0.78, 0.98, pk / top);
    range += gullies(p, g, R) * steep * clean * smoothstep(20.0, 200.0, pk) * inland;
  }
  // for now the plain is flat and the mountains alone stand on it (the knoll, hills and tilt above are kept, unused)
  return range + 0.0 * (knoll + hl + lift);
}
float kept(float x, float f) { return 0.5 * (x + f + sqrt((x - f) * (x - f) + 100.0)); }
float terrainHeight(vec2 p) {
  float R = length(p);
  float d = coast(p);
  float inland = smoothstep(0.0, 1500.0, -d);
  float homeIn = smoothstep(0.0, 1500.0, -coast(vec2(0.0)));
  float home = rawLand(vec2(0.0), 0.0, homeIn);
  float land = rawLand(p, R, inland) - home;
  // no pools inland: the hollows are smoothly kept above the sea
  land = kept(land, SEA + 1.0 + 7.0 * inland) - kept(0.0, SEA + 1.0 + 7.0 * homeIn);
  float shore = smoothstep(-260.0, -8.0, d);
  float bed = SEA + 0.8 - 60.0 * (1.0 - exp(-max(d, 0.0) / 2000.0));
  return mix(land, bed, shore);
}
// matter from height and slope: (snow, rock, meadow) shares
vec3 matterAt(float h, float ny, vec2 p) {
  float deg = degrees(acos(clamp(ny, 0.0, 1.0)));
  float line = ${MATTER.snowLine.toFixed(1)} + 380.0 * gn(p / 1700.0, 60u).x;
  float high = smoothstep(line - 120.0, line + 320.0, h);
  float snow = high * (1.0 - smoothstep(${MATTER.snowSlope[0].toFixed(1)}, ${MATTER.snowSlope[1].toFixed(1)}, deg));
  float rock = max(smoothstep(${MATTER.rockSlope[0].toFixed(1)}, ${MATTER.rockSlope[1].toFixed(1)}, deg), smoothstep(${MATTER.greenTop[0].toFixed(1)}, ${MATTER.greenTop[1].toFixed(1)}, h)) * (1.0 - snow);
  // for now no snow, and rock is simply what stands above the plain (the mountains' shape is worked on alone)
  snow = 0.0; rock = smoothstep(20.0, 80.0, h);
  return vec3(snow, rock, max(0.0, 1.0 - snow - rock));
}
float radiusOfRow(float i) { return i < 0.5 ? 0.0 : min(FARR, FIRST * pow(GROWTH, i - 1.0)); }
float rowOfRadius(float R) { return R <= FIRST ? R / FIRST * 1.0 : min(1.0 + log(R / FIRST) / log(GROWTH), float(${ROWS - 1})); }
`
  );
  var FS = `#version 300 es
precision highp float; precision highp int;
${GLSL_TERRAIN}
out vec4 o;
void main() {
  float i = floor(gl_FragCoord.y), j = floor(gl_FragCoord.x);
  float R = radiusOfRow(i), a = j / AROUND * 6.2831853;
  vec2 p = R * vec2(cos(a), sin(a));
  float e = max(0.03, R * 0.0125);
  float h = terrainHeight(p);
  float hx = terrainHeight(p + vec2(e, 0.0)) - terrainHeight(p - vec2(e, 0.0));
  float hz = terrainHeight(p + vec2(0.0, e)) - terrainHeight(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e, -hz));
  o = vec4(h, n.x, n.z, matterAt(h, n.y, p).z);
}`;
  function compile(gl2, vs, fs) {
    const make = (type, src) => {
      const s = gl2.createShader(type);
      gl2.shaderSource(s, src);
      gl2.compileShader(s);
      if (!gl2.getShaderParameter(s, gl2.COMPILE_STATUS)) throw new Error(`terrain shader: ${gl2.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl2.createProgram();
    gl2.attachShader(p, make(gl2.VERTEX_SHADER, vs));
    gl2.attachShader(p, make(gl2.FRAGMENT_SHADER, fs));
    gl2.linkProgram(p);
    if (!gl2.getProgramParameter(p, gl2.LINK_STATUS)) throw new Error(`terrain link: ${gl2.getProgramInfoLog(p)}`);
    return p;
  }

  // src/phylomorph/studies/erosion.ts
  var TAU2 = Math.PI * 2;
  var fract = (v) => v - Math.floor(v);
  function hash2(x, y) {
    const kx = 0.3183099, ky = 0.3678794;
    const a = x * kx + ky, b = y * ky + kx;
    const s = fract(a * b * (a + b));
    return [-1 + 2 * fract(16 * kx * s), -1 + 2 * fract(16 * ky * s)];
  }
  function noised(px, py) {
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1);
    const ga = hash2(ix, iy), gb = hash2(ix + 1, iy), gc = hash2(ix, iy + 1), gd = hash2(ix + 1, iy + 1);
    const va = ga[0] * fx + ga[1] * fy, vb = gb[0] * (fx - 1) + gb[1] * fy, vc = gc[0] * fx + gc[1] * (fy - 1), vd = gd[0] * (fx - 1) + gd[1] * (fy - 1);
    const k = va - vb - vc + vd;
    const value = va + ux * (vb - va) + uy * (vc - va) + ux * uy * k;
    const dx = ga[0] + ux * (gb[0] - ga[0]) + uy * (gc[0] - ga[0]) + ux * uy * (ga[0] - gb[0] - gc[0] + gd[0]);
    const dy = ga[1] + ux * (gb[1] - ga[1]) + uy * (gc[1] - ga[1]) + ux * uy * (ga[1] - gb[1] - gc[1] + gd[1]);
    return [value, dx + dux * (uy * k + vb - va), dy + duy * (ux * k + vc - va)];
  }
  function fbm(px, py, frequency, octaves, lacunarity, gain) {
    let v = 0, dx = 0, dy = 0, freq = frequency, amp = 1;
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
  var clamp012 = (t) => Math.min(1, Math.max(0, t));
  var mix2 = (a, b, t) => a + (b - a) * t;
  var powInv = (t, power) => 1 - (1 - clamp012(t)) ** power;
  var easeOut = (t) => {
    const v = 1 - clamp012(t);
    return 1 - v * v;
  };
  var smoothStart = (t, smoothing) => t >= smoothing ? t - 0.5 * smoothing : 0.5 * t * t / smoothing;
  var sign = (v) => v > 0 ? 1 : v < 0 ? -1 : 0;
  function phacelleNoise(px, py, dirX, dirY, freq, offsetCycles, normalization) {
    const sx = dirY * -1 * freq * TAU2, sy = dirX * freq * TAU2;
    const offset = offsetCycles * TAU2;
    const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    let pdx = 0, pdy = 0, wsum = 0;
    for (let i = -1; i <= 2; i++)
      for (let j = -1; j <= 2; j++) {
        const h = hash2(ix + i, iy + j);
        const vx = fx - i - h[0] * 0.5, vy = fy - j - h[1] * 0.5;
        const w = Math.max(Math.exp(-(vx * vx + vy * vy) * 2) - 0.01111, 0);
        wsum += w;
        const a = vx * sx + vy * sy + offset;
        pdx += Math.cos(a) * w;
        pdy += Math.sin(a) * w;
      }
    const ix2 = pdx / wsum, iy2 = pdy / wsum;
    const mag = Math.max(1 - normalization, Math.hypot(ix2, iy2));
    return [ix2 / mag, iy2 / mag, sx, sy];
  }
  var defaultParams = () => ({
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
    gain: 0.5
  });
  function erosionFilter(px, py, base, fadeTargetIn, q) {
    let strength = q.strength * q.scale;
    let fadeTarget = Math.min(1, Math.max(-1, fadeTargetIn));
    let h = base[0], hx = base[1], hy = base[2];
    let freq = 1 / (q.scale * q.cellScale);
    const sl = Math.max(Math.hypot(base[1], base[2]), 1e-10);
    let roundingMult = 1;
    const roundingForInput = mix2(q.rounding[1], q.rounding[0], clamp012(fadeTarget + 0.5)) * q.rounding[2];
    let combiMask = easeOut(smoothStart(sl * q.onset[0], roundingForInput * q.onset[0]));
    let gx = mix2(base[1], base[1] / sl * q.assumedSlope[0], q.assumedSlope[1]), gy = mix2(base[2], base[2] / sl * q.assumedSlope[0], q.assumedSlope[1]);
    for (let o = 0; o < q.octaves; o++) {
      const gl2 = Math.hypot(gx, gy);
      const nx = gl2 > 1e-10 ? gx / gl2 : gx, ny = gl2 > 1e-10 ? gy / gl2 : gy;
      const ph = phacelleNoise(px * freq, py * freq, nx, ny, q.cellScale, 0.25, q.normalization);
      const pzx = ph[2] * -freq, pzy = ph[3] * -freq;
      const sloping = Math.abs(ph[1]);
      const sg = sign(ph[1]);
      gx += sg * pzx * strength * q.gullyWeight;
      gy += sg * pzy * strength * q.gullyWeight;
      const oh = ph[0], ohx = ph[1] * pzx, ohy = ph[1] * pzy;
      const fh = mix2(fadeTarget, oh * q.gullyWeight, combiMask), fhx = ohx * q.gullyWeight * combiMask, fhy = ohy * q.gullyWeight * combiMask;
      h += fh * strength;
      hx += fhx * strength;
      hy += fhy * strength;
      fadeTarget = fh;
      const roundingForOctave = mix2(q.rounding[1], q.rounding[0], clamp012(ph[0] + 0.5)) * roundingMult;
      const newMask = easeOut(smoothStart(sloping * q.onset[1], roundingForOctave * q.onset[1]));
      combiMask = powInv(combiMask, q.detail) * newMask;
      strength *= q.gain;
      freq *= q.lacunarity;
      roundingMult *= q.rounding[3];
    }
    return [h - base[0], hx - base[1], hy - base[2]];
  }

  // src/phylomorph/studies/mountain-shapes.ts
  var METHODS = ["range", "filter", "elevated", "ridged", "droplets", "uplift"];
  function hashI(ix, iy, seed) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 1442695041);
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return (h ^ h >>> 16) >>> 0;
  }
  function noiseD(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const dx = 30 * fx * fx * (fx - 1) * (fx - 1), dy = 30 * fy * fy * (fy - 1) * (fy - 1);
    const g = (cx, cy) => {
      const a = hashI(cx, cy, seed) / 4294967296 * 6.283185307;
      return [Math.cos(a), Math.sin(a)];
    };
    const ga = g(ix, iy), gb = g(ix + 1, iy), gc = g(ix, iy + 1), gd = g(ix + 1, iy + 1);
    const va = ga[0] * fx + ga[1] * fy, vb = gb[0] * (fx - 1) + gb[1] * fy, vc = gc[0] * fx + gc[1] * (fy - 1), vd = gd[0] * (fx - 1) + gd[1] * (fy - 1);
    const k = va - vb - vc + vd;
    const S = 1.41;
    return [
      S * (va + ux * (vb - va) + uy * (vc - va) + ux * uy * k),
      S * (ga[0] + ux * (gb[0] - ga[0]) + uy * (gc[0] - ga[0]) + ux * uy * (ga[0] - gb[0] - gc[0] + gd[0]) + dx * (uy * k + vb - va)),
      S * (ga[1] + ux * (gb[1] - ga[1]) + uy * (gc[1] - ga[1]) + ux * uy * (ga[1] - gb[1] - gc[1] + gd[1]) + dy * (ux * k + vc - va))
    ];
  }
  var rot = (x, y) => [2 * (0.8 * x - 0.6 * y), 2 * (0.6 * x + 0.8 * y)];
  function fbm2(x, y, seed, oct, gain) {
    let a = 0, b = 1, px = x, py = y;
    for (let i = 0; i < oct; i++) {
      a += b * noiseD(px, py, seed + i * 31)[0];
      b *= gain;
      [px, py] = rot(px, py);
    }
    return a;
  }
  function elevated(p) {
    const { N: N2 } = p;
    const H2 = new Float32Array(N2 * N2);
    const oct = Math.min(p.detail + 1, 7);
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N2; i++) {
        let px = i / (N2 - 1) * p.scale * 0.8 + p.seed * 17.3, py = j / (N2 - 1) * p.scale * 0.8 + p.seed * 9.7;
        let a = 0, b = 0.5, sx = 0, sy = 0;
        for (let o = 0; o < oct; o++) {
          const [n, nx, ny] = noiseD(px, py, p.seed * 5 + o);
          sx += nx;
          sy += ny;
          a += b * n / (1 + 1 * (sx * sx + sy * sy));
          b *= 0.5;
          [px, py] = rot(px, py);
        }
        H2[j * N2 + i] = a;
      }
    return H2;
  }
  function ridged(p) {
    const { N: N2 } = p;
    const H2 = new Float32Array(N2 * N2);
    const oct = Math.min(p.detail, 5);
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N2; i++) {
        let x = i / (N2 - 1) * p.scale + p.seed * 17.3, y = j / (N2 - 1) * p.scale + p.seed * 9.7;
        const wx = noiseD(x * 0.5 + 11.1, y * 0.5 + 3.3, p.seed + 101)[0], wy = noiseD(x * 0.5 + 7.7, y * 0.5 + 19.1, p.seed + 202)[0];
        x = x + 0.55 * (wx ?? 0);
        y = y + 0.55 * (wy ?? 0);
        let sum = 0, amp = 1, w = 1;
        const offset = 1, gain = 2.2;
        for (let o = 0; o < oct; o++) {
          let s = offset - Math.abs(noiseD(x, y, p.seed * 3 + o)[0]);
          s *= s;
          s *= w;
          w = Math.min(1, Math.max(0, s * gain));
          sum += s * amp;
          amp *= 0.42;
          [x, y] = rot(x, y);
        }
        H2[j * N2 + i] = sum;
      }
    return H2;
  }
  function droplets(p) {
    const { N: N2 } = p;
    const HS = N2 * 0.3;
    const h = ridged({ ...p, detail: 3 });
    {
      const srt = Float32Array.from(h).sort();
      const lo = srt[0], hi = srt[srt.length - 1];
      for (let k = 0; k < h.length; k++) h[k] = (h[k] - lo) / (hi - lo) * HS * 0.6;
    }
    const floor = Float32Array.from(h, (v) => v * 0.2);
    let rs = p.seed * 2654435761 + 12345 >>> 0;
    const rnd = () => {
      rs = Math.imul(rs, 1664525) + 1013904223 >>> 0;
      return rs / 4294967296;
    };
    const inertia = 0.05, capK = 4, minCap = 0.02, depK = 0.3, eroK = 0.25 * Math.min(1.5, p.erosion + 0.4), evap = 0.012, grav = 4, life = 50, R = 3;
    const bo = [], bw = [];
    let ws = 0;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy);
        if (d < R) {
          bo.push(dy * N2 + dx);
          bw.push(R - d);
          ws += R - d;
        }
      }
    for (let k = 0; k < bw.length; k++) bw[k] = bw[k] / ws;
    const n = Math.round(N2 * N2 * 4);
    const gradAt = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, c = yi * N2 + xi;
      const a = h[c], b = h[c + 1], cc = h[c + N2], d = h[c + N2 + 1];
      return [
        (b - a) * (1 - v) + (d - cc) * v,
        (cc - a) * (1 - u) + (d - b) * u,
        a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v
      ];
    };
    const border = R + 2;
    for (let it = 0; it < n; it++) {
      let x = border + rnd() * (N2 - 2 * border - 1), y = border + rnd() * (N2 - 2 * border - 1), dx = 0, dy = 0, sp = 1, water = 1, sed = 0;
      for (let l = 0; l < life; l++) {
        const xi = Math.floor(x), yi = Math.floor(y);
        const [gx, gy, hc] = gradAt(x, y);
        dx = dx * inertia - gx * (1 - inertia);
        dy = dy * inertia - gy * (1 - inertia);
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) break;
        dx /= len;
        dy /= len;
        const nx = x + dx, ny = y + dy;
        if (nx < border || nx >= N2 - border - 1 || ny < border || ny >= N2 - border - 1) break;
        const dh = gradAt(nx, ny)[2] - hc;
        const cap = Math.max(-dh, minCap) * sp * water * capK;
        if (sed > cap || dh > 0) {
          const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depK;
          sed -= dep;
          const u = x - xi, v = y - yi, c = yi * N2 + xi;
          h[c] = h[c] + dep * (1 - u) * (1 - v);
          h[c + 1] = h[c + 1] + dep * u * (1 - v);
          h[c + N2] = h[c + N2] + dep * (1 - u) * v;
          h[c + N2 + 1] = h[c + N2 + 1] + dep * u * v;
        } else {
          const amt = Math.min((cap - sed) * eroK, -dh);
          const c = yi * N2 + xi;
          for (let k = 0; k < bo.length; k++) {
            const q = c + bo[k];
            const take = Math.min(amt * bw[k], Math.max(0, h[q] - floor[q]));
            h[q] = h[q] - take;
          }
          sed += amt;
        }
        sp = Math.min(3, Math.sqrt(Math.max(0, sp * sp - dh * grav)));
        water *= 1 - evap;
        x = nx;
        y = ny;
      }
    }
    return h;
  }
  function uplift(p) {
    const M = Math.min(p.N, 256);
    const d = 1 / (M - 1);
    const U2 = new Float32Array(M * M), h = new Float32Array(M * M);
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        const x = i / (M - 1) * p.scale * 0.9 + p.seed * 17.3, y = j / (M - 1) * p.scale * 0.9 + p.seed * 9.7;
        const wx = 0.5 * noiseD(x * 0.8 + 3, y * 0.8 + 9, p.seed + 7)[0], wy = 0.5 * noiseD(x * 0.8 + 8, y * 0.8 + 2, p.seed + 8)[0];
        const f = 0.5 + 0.55 * fbm2(x + wx, y + wy, p.seed + 60, 3, 0.5);
        const u = Math.max(0.15, f);
        U2[j * M + i] = u;
        h[j * M + i] = U2[j * M + i] * 10 + 0.5 * fbm2(x * 6, y * 6, p.seed, 3, 0.5);
      }
    const nb = [
      [-1, 0, 1],
      [1, 0, 1],
      [0, -1, 1],
      [0, 1, 1],
      [-1, -1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [1, 1, Math.SQRT2]
    ];
    const order = new Int32Array(M * M), recv = new Int32Array(M * M), area = new Float32Array(M * M), heap = new Int32Array(M * M + 8);
    const seen = new Uint8Array(M * M);
    const K = 1, dt = 1, iters = 40;
    for (let it = 0; it < iters; it++) {
      seen.fill(0);
      let hs = 0;
      const push = (c) => {
        let k = hs++;
        heap[k] = c;
        while (k > 0) {
          const pa = k - 1 >> 1;
          if (h[heap[pa]] <= h[c]) break;
          heap[k] = heap[pa];
          k = pa;
        }
        heap[k] = c;
      };
      const pop = () => {
        const top = heap[0];
        const last2 = heap[--hs];
        let k = 0;
        for (; ; ) {
          let c = 2 * k + 1;
          if (c >= hs) break;
          if (c + 1 < hs && h[heap[c + 1]] < h[heap[c]]) c++;
          if (h[heap[c]] >= h[last2]) break;
          heap[k] = heap[c];
          k = c;
        }
        heap[k] = last2;
        return top;
      };
      for (let j = 0; j < M; j++)
        for (let i = 0; i < M; i++)
          if (i === 0 || j === 0 || i === M - 1 || j === M - 1) {
            const c = j * M + i;
            h[c] = 0;
            recv[c] = c;
            seen[c] = 1;
            push(c);
          }
      let cnt = 0;
      while (hs > 0) {
        const c = pop();
        order[cnt++] = c;
        const ci = c % M, cj = c / M | 0;
        for (const [ox, oy] of nb) {
          const ni = ci + ox, nj = cj + oy;
          if (ni < 0 || nj < 0 || ni >= M || nj >= M) continue;
          const q = nj * M + ni;
          if (seen[q]) continue;
          seen[q] = 1;
          recv[q] = c;
          if (h[q] <= h[c]) h[q] = h[c] + 1e-6;
          push(q);
        }
      }
      area.fill(d * d);
      for (let k = cnt - 1; k > 0; k--) {
        const c = order[k];
        const r = recv[c];
        if (r !== c) area[r] = area[r] + area[c];
      }
      for (let k = 0; k < cnt; k++) {
        const c = order[k];
        const r = recv[c];
        if (r === c) continue;
        const dist = Math.hypot((c % M - r % M) * d, ((c / M | 0) - (r / M | 0)) * d);
        const f = dt * K * Math.sqrt(area[c]) / dist;
        h[c] = (h[c] + dt * U2[c] + f * h[r]) / (1 + f);
      }
      if (it % 2 === 0 && it < iters - 4) {
        const t = h.slice();
        for (let j = 1; j < M - 1; j++)
          for (let i = 1; i < M - 1; i++) {
            const c = j * M + i;
            h[c] = t[c] + 0.01 * (t[c - 1] + t[c + 1] + t[c - M] + t[c + M] - 4 * t[c]);
          }
      }
    }
    const { N: N2 } = p;
    const out = new Float32Array(N2 * N2);
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N2; i++) {
        const fx = i / (N2 - 1) * (M - 1), fy = j / (N2 - 1) * (M - 1);
        const xi = Math.min(M - 2, Math.floor(fx)), yi = Math.min(M - 2, Math.floor(fy)), u = fx - xi, v = fy - yi, c = yi * M + xi;
        const a = h[c], b = h[c + 1], cc = h[c + M], dd = h[c + M + 1];
        const hv = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + dd * u * v;
        const sl = Math.hypot(b - a, cc - a) * (M - 1);
        const x = i / (N2 - 1) * 40 + p.seed, y = j / (N2 - 1) * 40 + p.seed;
        out[j * N2 + i] = hv + 0 * sl + 0.012 * hv * fbm2(x, y, p.seed + 5, 3, 0.5) * 0 + 4e-3 * Math.min(1, sl * 0.3) * fbm2(x, y, p.seed + 5, 3, 0.5);
      }
    return out;
  }
  function range(p) {
    const { N: N2 } = p;
    const sharp = p.sharp ?? 0.8, soft = 1 - sharp;
    const step = 1 / (N2 - 1);
    const ox = p.seed * 17.31 + 5.3, oy = p.seed * 9.77 + 2.9;
    const base = new Float32Array(N2 * N2);
    const el = elevated({ ...p, detail: Math.max(p.detail, 4) });
    const f = 1.5 * (p.scale / 3);
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N2; i++) {
        const x = i * step * f + p.seed * 7.1 + 3.3, y = j * step * f + p.seed * 4.3 + 1.7;
        const wx = 0.6 * noiseD(x * 0.7 + 5, y * 0.7 + 9, p.seed + 11)[0], wy = 0.6 * noiseD(x * 0.7 + 2, y * 0.7 + 1, p.seed + 12)[0];
        const c1 = 1 - Math.abs(noiseD(x + wx, y + wy, p.seed + 21)[0]);
        const c2 = 1 - Math.abs(noiseD(2.1 * (x + wx) + 9, 2.1 * (y + wy) + 4, p.seed + 22)[0]);
        const crest = c1 * c1 * (0.75 + 0.25 * c2);
        const sw = 0.5 + 0.5 * noiseD(x * 0.45 + 40, y * 0.45 + 40, p.seed + 31)[0];
        const r = Math.hypot(i * step - 0.5, j * step - 0.5);
        const rim = Math.min(1, Math.max(0, (r - 0.06) / 0.4));
        const mass = Math.min(1, Math.max(0, crest * (0.55 + 0.6 * sw) - 0.15)) ** 1.35 * (rim * rim * (3 - 2 * rim));
        const e = el[j * N2 + i] + 0.35;
        base[j * N2 + i] = 0.1 * Math.max(0, e) + mass * (0.35 + 0.65 * Math.max(0, e));
      }
    const out = new Float32Array(N2 * N2);
    const q = defaultParams();
    q.scale = 0.2;
    q.strength = 0.22 * 2 * p.erosion * 1.3;
    q.octaves = Math.max(1, Math.min(4, Math.round(p.detail) - 1));
    q.rounding = [0.1 + 1.6 * soft, 0.9 * soft, 0.1 + 1.2 * soft, 2];
    q.gullyWeight = 0.3 + 0.3 * sharp;
    q.onset = [1.25 - 0.7 * soft, 1.25 - 0.7 * soft, 2.8, 1.5];
    q.detail = 2.5;
    const b = (i, j) => base[Math.min(N2 - 1, Math.max(0, j)) * N2 + Math.min(N2 - 1, Math.max(0, i))];
    for (let j = 0; j < N2; j++)
      for (let i = 0; i < N2; i++) {
        const h = b(i, j);
        const dx = (b(i + 1, j) - b(i - 1, j)) / (2 * step), dy = (b(i, j + 1) - b(i, j - 1)) / (2 * step);
        const fade = Math.min(1, Math.max(-1, (h - 0.35) / 0.3));
        const d = erosionFilter(i * step + ox, j * step + oy, [h, dx, dy], fade, q);
        out[j * N2 + i] = h + d[0];
      }
    return out;
  }
  function shapeHeights(method, p) {
    const H2 = method === "range" ? range(p) : method === "elevated" ? elevated(p) : method === "ridged" ? ridged(p) : method === "droplets" ? droplets(p) : uplift(p);
    const s = Float32Array.from(H2).sort();
    const lo = s[Math.floor(s.length * 0.01)], hi = s[Math.floor(s.length * 0.995)];
    const pw = method === "elevated" ? 1.4 : 1;
    const relief = method === "range" ? 0.7 : 1;
    for (let k = 0; k < H2.length; k++) {
      const v = Math.min(1.12, Math.max(0, (H2[k] - lo) / (hi - lo)));
      H2[k] = (v ** pw - 0.35) * 0.4 * p.height * relief;
    }
    return H2;
  }

  // src/phylomorph/studies/mountains.ts
  var num = (k, d) => {
    const v = Number(new URLSearchParams(location.hash.slice(1)).get(k) ?? Number.NaN);
    return Number.isNaN(v) ? d : v;
  };
  var methodName = () => {
    const v = new URLSearchParams(location.hash.slice(1)).get("method");
    return v && METHODS.includes(v) ? v : "elevated";
  };
  var builtAt = () => {
    const d = true ? /* @__PURE__ */ new Date("2026-12-26T14:13:56.379Z") : null;
    if (!d || Number.isNaN(d.getTime())) return "?";
    const mon = d.toLocaleString("en-US", { month: "short" });
    const h = d.getHours() % 12 || 12;
    return `${mon} ${d.getDate()} ${h}:${String(d.getMinutes()).padStart(2, "0")}${d.getHours() < 12 ? "am" : "pm"}`;
  };
  var canvas = document.getElementById("view");
  var gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  var N = 256;
  var H = new Float32Array(0);
  var count = 0;
  var at = (i, j) => H[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))] ?? 0;
  var vao = gl.createVertexArray();
  var vbo = gl.createBuffer();
  var ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  function makeLand() {
    const t0 = performance.now();
    N = Math.max(32, Math.min(512, Math.round(num("grid", 256))));
    const scale = num("scale", 3);
    const seed = Math.round(num("seed", 0));
    const height = num("height", 1);
    const sharp = Math.min(1, Math.max(0, num("sharpness", 0.8)));
    const q = defaultParams();
    q.strength = 0.22 * 2 * num("erosion", 0.6);
    q.octaves = Math.max(1, Math.round(num("detail", 6)));
    const soft = 1 - sharp;
    q.rounding = [0.1 + 1.6 * soft, 0.9 * soft, 0.1 + 1.2 * soft, 2];
    q.gullyWeight = 0.3 + 0.3 * sharp;
    q.onset = [1.25 - 0.7 * soft, 1.25 - 0.7 * soft, 2.8, 1.5];
    const ox = seed * 17.31 + 5.3, oy = seed * 9.77 + 2.9;
    H = new Float32Array(N * N);
    const method = methodName();
    if (method !== "filter")
      H = shapeHeights(method, { N, scale, seed, height, detail: q.octaves, erosion: num("erosion", 0.6), sharp });
    else
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const x = i / (N - 1) + ox, y = j / (N - 1) + oy;
          const b = fbm(x, y, scale, 4, 2, 0.45);
          const A = 0.25;
          const base = [0.5 + A * b[0], A * b[1], A * b[2]];
          const fade = Math.min(1, Math.max(-1, (base[0] - 0.5) / (A * 0.6)));
          const d = erosionFilter(x, y, base, fade, q);
          H[j * N + i] = (base[0] + d[0] - 0.5) * height;
        }
    const verts = new Float32Array(N * N * 6);
    const step = 1 / (N - 1);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), ny = 2 * step;
        const l = Math.hypot(nx, ny, nz);
        verts.set([i * step - 0.5, at(i, j), j * step - 0.5, nx / l, ny / l, nz / l], (j * N + i) * 6);
      }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6);
    let q2 = 0;
    for (let j = 0; j < N - 1; j++)
      for (let i = 0; i < N - 1; i++) {
        const v = j * N + i;
        idx.set([v, v + N, v + 1, v + 1, v + N, v + N + 1], q2);
        q2 += 6;
      }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    count = idx.length;
    window.__landMs = performance.now() - t0;
  }
  var VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
uniform mat4 uView, uProj; out vec3 vPos, vNor;
void main() { vPos = aPos; vNor = aNor; gl_Position = uProj * uView * vec4(aPos, 1.0); }`;
  var FS2 = `#version 300 es
precision highp float;
in vec3 vPos, vNor; uniform vec3 uEye, uSun; uniform float uHaze; out vec4 o;
void main() {
  vec3 n = normalize(vNor);
  float steep = 1.0 - n.y;
  vec3 alb = vec3(0.2); // one grey: the study is about shape
  float sun = max(dot(n, uSun), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 col = alb * (vec3(1.0, 0.95, 0.85) * 1.5 * sun + vec3(0.35, 0.45, 0.6) * 0.55 * sky);
  float d = length(vPos - uEye);
  vec3 hor = vec3(0.45, 0.55, 0.70);
  col = mix(col, hor, 1.0 - exp(-max(d - 0.15, 0.0) * 1.1 * uHaze));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
  var prog = compile(gl, VS, FS2);
  var U = (k) => gl.getUniformLocation(prog, k);
  var state = { turn: num("turn", 0), tilt: num("tilt", 6), fov: num("fov", 50) };
  var LAND = ["height", "scale", "seed", "sharpness", "erosion", "detail", "grid"];
  var landKey = "";
  var apply = (only) => {
    const key = LAND.map((k) => num(k, Number.NaN)).join(";") + methodName();
    if (key !== landKey) {
      landKey = key;
      makeLand();
    }
    for (const k of ["turn", "tilt", "fov"]) if (!only || only === k) state[k] = num(k, state[k]);
    draw();
  };
  addEventListener("hashchange", () => apply());
  {
    const panel = document.getElementById("panel");
    let pending = "";
    const put = (k, v) => {
      const qs = new URLSearchParams(location.hash.slice(1));
      qs.set(k, v);
      history.replaceState(null, "", `#${qs.toString()}`);
      if (pending) return;
      pending = k;
      requestAnimationFrame(() => {
        const only = pending;
        pending = "";
        apply(only);
      });
    };
    const box = panel?.parentElement;
    const closer = document.createElement("button");
    closer.textContent = "×";
    closer.setAttribute("aria-label", "Close parameters");
    closer.style.cssText = "font:20px/1 system-ui;color:#fff;background:none;border:0;padding:0 2px 4px 8px;cursor:pointer";
    closer.addEventListener("click", () => box?.removeAttribute("open"));
    const ver = document.createElement("div");
    ver.textContent = `built ${builtAt()} · ${true ? "50229f5" : "?"}`;
    ver.style.cssText = "opacity:0.7";
    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin:0 0 4px";
    head.append(ver, closer);
    panel?.append(head);
    document.addEventListener("pointerdown", (e) => {
      if (box?.open && !box.contains(e.target)) box.removeAttribute("open");
    });
    const sel = document.createElement("select");
    sel.setAttribute("aria-label", "method");
    for (const m of METHODS) sel.append(new Option(m, m, false, m === methodName()));
    sel.addEventListener("change", () => put("method", sel.value));
    panel?.append(sel);
    const rows = [
      // key, label, default, min, max, step
      ["height", "height", 1, 0, 3, 0.05],
      ["scale", "scale", 3, 1, 12, 0.25],
      ["seed", "seed", 0, 0, 99, 1],
      ["sharpness", "sharpness", 0.8, 0, 1, 0.01],
      ["erosion", "erosion", 0.6, 0, 1.5, 0.01],
      ["detail", "detail", 6, 1, 8, 1],
      ["sun", "sun", 0.3, 0, 1, 0.01],
      ["haze", "haze", 1, 0, 4, 0.05],
      ["lift", "lift", 1, 0, 4, 0.05],
      ["grid", "grid", 256, 32, 512, 32],
      ["turn", "turn", 0, -360, 360, 1],
      ["tilt", "tilt", 6, -30, 60, 1],
      ["fov", "fov", 50, 20, 120, 1]
    ];
    for (const [k, label, d, min, max, inc] of rows) {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:6px;margin:2px 0";
      const name = document.createElement("span");
      name.textContent = label;
      name.style.cssText = "width:9.5em";
      const el = document.createElement("input");
      el.type = "range";
      el.setAttribute("aria-label", label);
      Object.assign(el, { min: String(min), max: String(max), step: String(inc), value: String(num(k, d)) });
      const out = document.createElement("span");
      out.style.cssText = "width:5em";
      out.textContent = el.value;
      el.addEventListener("input", () => {
        out.textContent = el.value;
        put(k, el.value);
      });
      row.append(name, el, out);
      panel?.append(row);
    }
  }
  function frame() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.55, 0.68, 0.85, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const a = state.turn * Math.PI / 180;
    const ex = 0, ez = 0;
    const ey = Math.max(at(Math.round((ex + 0.5) * (N - 1)), Math.round((ez + 0.5) * (N - 1))) + 0.025, 0.07) * num("lift", 1);
    const t = state.tilt * Math.PI / 180;
    const fx = -Math.sin(a) * Math.cos(t), fy = -Math.sin(t), fz = -Math.cos(a) * Math.cos(t);
    const rx = -fz, rz = fx, rl = Math.hypot(rx, rz);
    const r = [rx / rl, 0, rz / rl];
    const u = [r[1] * fz - r[2] * fy, r[2] * fx - r[0] * fz, r[0] * fy - r[1] * fx];
    const e = [ex, ey, ez], f = [fx, fy, fz];
    const dot = (p, s) => (p[0] ?? 0) * (s[0] ?? 0) + (p[1] ?? 0) * (s[1] ?? 0) + (p[2] ?? 0) * (s[2] ?? 0);
    const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1];
    const ft = 1 / Math.tan(state.fov * Math.PI / 360), asp = w / h, nr = 2e-3, fr = 3;
    const proj = [ft / asp, 0, 0, 0, 0, ft, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, 2 * fr * nr / (nr - fr), 0];
    gl.useProgram(prog);
    gl.uniformMatrix4fv(U("uView"), false, view);
    gl.uniformMatrix4fv(U("uProj"), false, proj);
    gl.uniform3f(U("uEye"), ex, ey, ez);
    const sa = num("sun", 0.3) * Math.PI * 2, se = 0.45;
    gl.uniform3f(U("uSun"), Math.sin(sa) * Math.cos(se), Math.sin(se), Math.cos(sa) * Math.cos(se));
    gl.uniform1f(U("uHaze"), num("haze", 1));
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
  }
  var queued = false;
  var draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      frame();
    });
  };
  addEventListener("resize", draw);
  apply();
  var last = null;
  canvas.addEventListener("pointerdown", (e) => {
    last = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    state.turn -= (e.clientX - last[0]) * 0.15;
    state.tilt = Math.max(-30, Math.min(60, state.tilt + (e.clientY - last[1]) * 0.12));
    last = [e.clientX, e.clientY];
    draw();
  });
  canvas.addEventListener("pointerup", () => {
    last = null;
  });
  requestAnimationFrame(
    () => requestAnimationFrame(() => {
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) frame();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const ms = (performance.now() - t0) / 10;
      document.title = `frame ${ms.toFixed(1)} ms`;
      window.__frameMs = ms;
    })
  );
})();
//# sourceMappingURL=mountains.js.map
