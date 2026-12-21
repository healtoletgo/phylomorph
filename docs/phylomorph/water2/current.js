// src/phylomorph/terrain/coast.ts
var RIM_SAMPLES = 128;

// src/phylomorph/water/kernel.ts
var KR = 6;
var GAUSSIANS = [
  { sigma: 0.818, radius: 9, weight: -0.82036 },
  { sigma: 2.671, radius: 9, weight: 0.81869 }
];

// src/phylomorph/water/glsl.ts
var GRID = 512;
var DOMAIN = 50;
var GEN_MAX = 16;
var GEN_COMP = 6;
var SWELL_COMP = 6;
var VORTEX_SURFACE = [0.05, 0.9, 0.3];
var COARSE = 128;
var SKY_LIB = `
uniform float uTime;
uniform float uWind; // m/s
uniform vec2 uWindDir; // the way the wind blows
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uClouds;
uniform vec3 uLightDir;
uniform vec3 uLightCol;
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x) * 2.0 - 1.0;
}
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 noised(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  float k1 = b - a;
  float k2 = c - a;
  float k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * noised(p).x;
    p = mat2(0.7986, 0.6018, -0.6018, 0.7986) * p * 2.03 + vec2(17.1, 9.2); // turned 37.0 degrees (irrational to the lattice) as well as scaled: no octave lines up with another's cells
    a *= 0.5;
  }
  return s;
}
vec3 sky(vec3 rd) {
  vec3 sd3 = normalize(uSunDir);
  float day = smoothstep(-0.12, 0.2, sd3.z); // 1 in daylight, 0 when the sun is well down
  float h = max(rd.z, 0.0);
  float sdot = max(dot(rd, sd3), 0.0);
  vec3 dayCol = mix(vec3(0.50, 0.70, 0.95), vec3(0.03, 0.17, 0.66), pow(h, 0.4)); // blue from the horizon up: the water mirrors it
  vec3 duskCol = mix(vec3(1.0, 0.55, 0.3), vec3(0.08, 0.1, 0.3), pow(h, 0.4));
  vec3 nightCol = mix(vec3(0.02, 0.03, 0.07), vec3(0.003, 0.006, 0.022), pow(h, 0.4));
  float twi = 1.0 - smoothstep(0.0, 0.35, abs(sd3.z - 0.02)); // warm near the horizon at sunrise and sunset
  vec3 col = mix(nightCol, mix(dayCol, duskCol, twi * 0.8), day);
  col += vec3(1.0, 0.5, 0.2) * pow(sdot, 6.0) * twi * 0.5 * day;
  // stars: points on the dome, only where it is dark
  float dark = 1.0 - smoothstep(-0.2, 0.05, sd3.z);
  vec3 sp = rd * 140.0;
  float st = hash3(floor(sp));
  float sb = smoothstep(0.985, 1.0, st) * (0.4 + 0.6 * hash3(floor(sp) + 7.0));
  vec3 fp = fract(sp) - 0.5;
  col += vec3(0.9, 0.93, 1.0) * sb * (1.0 - smoothstep(0.1, 0.5, length(fp))) * dark * step(0.0, rd.z) * 1.5;
  // painted clouds, lit from the sun by day and dim by night
  // the clouds: small ones with blue between (Shawn: one giant cloud hid the reflections), so the pattern is 2.5x finer than it was; they drift with the wind as a
  // layer 100 m up, one uv unit being 100 / CLOUD_K m there
  const float CLOUD_K = 1.05;
  vec2 uv = rd.xy / (h + 0.28) * CLOUD_K - uWindDir * uWind * uTime * (CLOUD_K / 100.0);
  float c = fbm(uv) * 0.5 + 0.5;
  float cl = smoothstep(0.7 - 0.28 * uClouds, 0.8 - 0.28 * uClouds, c) * step(0.001, uClouds) * smoothstep(0.0, 0.08, rd.z); // the noise's middle is 0.5: the Clouds preset (0.6) paints about a third of the dome, full cover most of it
  float lit = clamp(0.5 + 0.9 * (fbm(uv + sd3.xy * 0.12) - fbm(uv)), 0.0, 1.0);
  vec3 cc = mix(vec3(0.34, 0.40, 0.52), vec3(1.15, 1.08, 1.0), lit) * (0.04 + 0.96 * day);
  col = mix(col, cc, cl * 0.9);
  // the sun
  // its disc is 3x the true sun (0.8 degrees in radius, as Terrain's default: Shawn), a soft-edged disc, with a tight halo (about 2 degrees) and a faint wide glow, so the disc reads as a small sun
  const float SUN_R = 0.8 * 3.14159265 / 180.0;
  float sunDisc = smoothstep(cos(SUN_R * 1.15), cos(SUN_R * 0.85), sdot);
  col += vec3(1.0, 0.92, 0.78) * (sunDisc * 14.0 + pow(sdot, 1500.0) * 1.2 + pow(sdot, 40.0) * 0.25) * (1.0 - cl * 0.8) * smoothstep(-0.05, 0.05, sd3.z);
  // the moon, a disc with a few dim seas, over the dark
  vec3 md = normalize(uMoonDir);
  float mc = dot(rd, md);
  float disc = smoothstep(0.99925, 0.9993, mc);
  vec2 mq = vec2(dot(rd, normalize(cross(md, vec3(0.0, 0.0, 1.0)))), dot(rd, cross(normalize(cross(md, vec3(0.0, 0.0, 1.0))), md))) * 22.0;
  float face = 0.8 - 0.25 * smoothstep(0.1, 0.9, fbm(mq * 4.0 + 3.0) * 0.5 + 0.5);
  col += vec3(0.95, 0.96, 1.0) * disc * face * 1.6 * smoothstep(-0.02, 0.05, md.z) * (1.0 - cl * 0.7);
  col += vec3(0.5, 0.6, 0.9) * pow(max(mc, 0.0), 160.0) * 0.18 * smoothstep(-0.02, 0.05, md.z);
  return col;
}
`;
var HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float DOM = ${DOMAIN}.0;
const float WORLD_R = DOM * 0.5; // the world is the disc the simulation covers: land and water both end at its edge
const float GRID = ${GRID}.0; // the bed's texels a side
const int KR = ${KR};
#define SN float(textureSize(uState, 0).x) // the wave field's texels a side (GRID, or 256 for the fast step on a phone)
`;
var VS_FULL = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
var BIL = `
vec4 bil(sampler2D s, float n, vec2 p) {
  vec2 t = p / DOM * n - 0.5;
  vec2 fl = floor(t);
  ivec2 i = ivec2(fl);
  vec2 f = t - fl;
  int m = int(n) - 1;
  vec4 a = texelFetch(s, clamp(i, 0, m), 0);
  vec4 b = texelFetch(s, clamp(i + ivec2(1, 0), 0, m), 0);
  vec4 c = texelFetch(s, clamp(i + ivec2(0, 1), 0, m), 0);
  vec4 d = texelFetch(s, clamp(i + ivec2(1, 1), 0, m), 0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;
var STAMP_PULL = 0.1;
var CALM_PULL = 0.25;
var WIND_FORCE = 4e-4;
var WIND_N = 6;
var RIVER_ITEM = `
const float STAMP_PULL = ${STAMP_PULL.toFixed(3)};
const float CALM_PULL = ${CALM_PULL.toFixed(3)};
const float WIND_FORCE = ${WIND_FORCE.toExponential(3)};
// k: the first octave's frequency per m. An octave the 12.5 cm mesh cannot show (under 4 cells a wavelength, beyond 2 per m) fades out: it would be needles, not water
float fbm3(vec2 p, float k) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * noised(p).x * (1.0 - smoothstep(1.2, 2.4, k));
    k *= 2.03;
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s * 1.6;
}
// noise carried by the current u: two copies a phase apart, each moved along u only for its own period and faded in and out, so long times do not smear it
// each copy, when it restarts, starts from a fresh patch of noise (an offset from its cycle's number), so the pattern never repeats; with the same patch it looped every T
float carried(vec2 p, vec2 u, float k, float seed, float churn) {
  float T = 3.0 / max(churn, 1e-3); // the cycle: the faster the churn, the sooner each copy gives way to a fresh one
  float c0 = floor(uTime / T);
  float c1 = floor(uTime / T + 0.5);
  float t0 = uTime / T - c0;
  float t1 = uTime / T + 0.5 - c1;
  vec2 o0 = 97.0 * vec2(hash(vec2(c0, seed)), hash(vec2(seed, c0 + 0.5)));
  vec2 o1 = 97.0 * vec2(hash(vec2(c1 + 0.25, seed)), hash(vec2(seed, c1 + 0.75)));
  float w0 = 1.0 - abs(2.0 * t0 - 1.0);
  // variance-preserving blend: a plain mix of two independent copies has less variance mid-fade (the surface would calm and swell every cycle), so it is divided by the weights' root of squares
  float w1 = 1.0 - w0;
  return (w0 * fbm3((p - u * t0 * T) * k + seed + o0, k) + w1 * fbm3((p - u * t1 * T) * k + seed + 31.7 + o1, k)) / sqrt(w0 * w0 + w1 * w1);
}
// one item at p: a = x, y (m), radius (m), how (0 mean, 1 over); b = kind (0 surface, 1 wave, 2 vortex, 3 cascade), then amplitude m, frequency per m, turbulence | height m, downstream x, y | twist, rate, 0;
// c = a surface's stretch (1 round, 4 streaks along the current) and churn (how fast it changes in place: 1 a 3 s cycle, 0 still); n: the item's number, its noise's seed
vec2 riverItemOf(vec4 a, vec4 b, vec2 c, float n, vec2 p) {
  // one velocity for the whole item, the current at its centre (the paper's average velocity u: omega^-1(p, t) = p - t u). The current at each point would turn the
  // noise's axes with the flow, and where the flow spreads (from an inflow, round a bend) the noise fans into radial streaks
  vec2 u = bil(uVel, ${COARSE}.0, a.xy).xy;
  vec2 r = p - a.xy;
  float rr = length(r) / a.z;
  if (rr >= 1.0) return vec2(0.0);
  float al = pow(1.0 - rr * rr, 3.0);
  float f = 0.0;
  bool isVortex = abs(b.x - 2.0) < 0.5;
  if (b.x < 0.5 || isVortex) { // a surface, or a whirlpool's own surface twisted about its centre
    float amp = ${VORTEX_SURFACE[0].toFixed(2)};
    float k = ${VORTEX_SURFACE[1].toFixed(2)};
    float turb = ${VORTEX_SURFACE[2].toFixed(2)};
    vec2 q = p;
    float st = 1.0;
    float churn = 1.0;
    if (b.x < 0.5) {
      amp = b.y;
      k = b.z;
      turb = b.w;
      st = c.x;
      churn = c.y;
    } else {
      float psi = b.y * rr + b.z * uTime;
      float c = cos(psi);
      float sn = sin(psi);
      q = a.xy + vec2(c * r.x + sn * r.y, -sn * r.x + c * r.y);
    }
    // stretched along the current: coordinates along and across it, the along one longer by st
    vec2 dir = length(u) > 0.03 ? normalize(u) : vec2(1.0, 0.0);
    vec2 sq = vec2(dot(q, dir) / st, dot(q, vec2(-dir.y, dir.x)));
    vec2 su = vec2(dot(u, dir) / st, dot(u, vec2(-dir.y, dir.x)));
    float n = carried(sq, su, k, n * 13.7, churn);
    float rd = clamp(1.0 - 1.3 * (sqrt(n * n + 0.02) - 0.14), -1.0, 1.0); // ridged: broad rounded crests where the noise crosses zero (no cusps: those are needles on the mesh)
    f = amp * mix(n * 1.2, rd * 0.7, turb);
  } else {
    float h = b.y;
    float flows = step(0.5, length(b.zw)); // with no current there is no direction to lie across
    float x = dot(r, b.zw);
    if (b.x < 1.5) { // a wave: a hump of height h across the current, steeper on its downstream side
      float wd = x < 0.0 ? 1.3 : 0.9;
      float hump = exp(-x * x / (wd * wd));
      f = flows * h * (hump - 0.3);
    } else { // a cascade: a slope of height h down the current, a plunge pool below it, churn along it
      float w = 0.45 * a.z; // the slope spans a third of the disc
      float down = smoothstep(-w, w, x);
      float pc = (x - w - 0.5) / (0.4 + 0.5 * h);
      float ch = carried(p, u, 1.1, n * 7.3 + 3.0, 1.0);
      f = flows * (h * (0.5 - down) - 0.3 * h * exp(-pc * pc) * down + 0.12 * h * ch * sin(PI * down));
    }
  }
  return al * vec2(f, 1.0);
}
// the river layer eases out to the shore: 0 at the waterline, 1 from a quarter metre of depth
float depthFade(float depth) { return smoothstep(0.02, 0.25, depth); }
`;
var RIVER = `${RIVER_ITEM}
uniform int uNRi;
uniform vec4 uRiA[32]; // x, y (m), radius (m), how (0 mean, 1 over)
uniform vec2 uRiC[32];
uniform vec4 uRiB[32];
vec2 riverItem(int i, vec2 p) { return riverItemOf(uRiA[i], uRiB[i], uRiC[i], float(i), p); }
// the river layer at p: (height, coverage); it shapes the water through the wave step, it does not colour it (Shawn, 2026-12-12)
vec2 riverFold(vec2 p) {
  vec2 acc = vec2(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uNRi) break;
    if (abs(uRiB[i].x - 4.0) < 0.5) continue; // a Calm shapes nothing: it damps (calmAt)
    vec2 v = riverItem(i, p);
    if (uRiA[i].w > 0.5) acc = v + (1.0 - v.y) * acc; else acc += v;
  }
  return vec2(acc.x / max(acc.y, 1.0), acc.y);
}
// how calmed the water is at p (0 to 1): the strongest Calm there, its damping weighted by its disc's falloff
float calmAt(vec2 p) {
  float c = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= uNRi) break;
    if (abs(uRiB[i].x - 4.0) > 0.5) continue;
    float rr = length(p - uRiA[i].xy) / uRiA[i].z;
    if (rr < 1.0) c = max(c, pow(1.0 - rr * rr, 3.0) * uRiB[i].y);
  }
  return c;
}
`;
var BEDF = `
vec4 bedF(ivec2 q) {
  ivec2 r = textureSize(uBed, 0) / textureSize(uState, 0);
  return texelFetch(uBed, q * r + r / 2, 0);
}`;
var STAMP_READER = `
const float STAMP_PULL = ${STAMP_PULL.toFixed(3)};
const float CALM_PULL = ${CALM_PULL.toFixed(3)};
const float WIND_FORCE = ${WIND_FORCE.toExponential(3)};
float depthFade(float depth) { return smoothstep(0.02, 0.25, depth); }`;
var GAUSSIANS_R = Math.max(...GAUSSIANS.map((g) => g.radius));
var stepSource = (fast) => `${HEAD}
${SKY_LIB}
uniform sampler2D uState; // N x N: R the height now, G a step ago (RGBA32F; the fast step's RG32F)
uniform sampler2D uBed; // GRID x GRID: R bed height, GBA coverage of rock, snow, grass
${fast ? `uniform sampler2D uBlur; // N x N RG32F: the horizontal Gaussians (each weighted b)
uniform sampler2D uStamp; // N x N RGBA16F: R the stamps' summed height, A their summed coverage (Over composited), B the strongest Calm
uniform vec2 uTap[${2 * GAUSSIANS_R + 1}]; // the Gaussians' taps by offset
uniform float uBSum;` : "uniform sampler2D uKernel; // (2KR+1)^2 R32F"}
uniform sampler2D uVel; // COARSE x COARSE RGBA32F: the current u (m/s)
uniform float uSea;
uniform float uSeaPrev; // the sea's level a step ago: a texel that was land then and is water now is newly wet
uniform sampler2D uRim; // where the swell may enter: 1 on the stretch of the world's edge in the sea (4 edges: x = 0, x = DOM, y = 0, y = DOM, ${RIM_SAMPLES} samples each)
uniform float uRimOn; // 0: the swell enters wherever the edge faces it
uniform float uDt;
uniform float uGain; // the drawn gain: a stamp's target is divided by it (and by Green's law) so the surface shows the stamp's own height
uniform float uCurrent; // 1 when there is a current
uniform float uK0; // the wavenumber the depth factor is tuned to
uniform float uPump; // how much a current over a slope raises the surface
uniform vec4 uSwell; // the swell's height (m), period (s), and the way it travels (unit x, y)
uniform vec3 uWater[4]; // per material (soil, rock, snow, grass): reflection, transmission, friction
uniform int uNGen;
uniform vec4 uGenA[${GEN_MAX}]; // x, y (m), angle (rad), length (m; 0 a point)
uniform vec4 uGenB[${GEN_MAX}]; // period (s), height (m), pulse (1: a pulse each period, 0: a steady sine), the number of components
uniform vec4 uGenC[${GEN_MAX * GEN_COMP}]; // a source's components (${GEN_COMP} each): period (s), phase (rad), weight
uniform int uSwellN; // the swell's components: uSwellC period (s), the way it travels (unit x, y), phase (rad); each of weight uSwellW
uniform float uSwellW;
uniform vec4 uSwellC[${SWELL_COMP}];
out vec4 o;
${BIL}
${fast ? STAMP_READER : RIVER}
${BEDF}
vec3 water(vec3 cov) { // the materials' terms, weighted by coverage; soil is the rest
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  return soil * uWater[0] + cov.x * uWater[1] + cov.y * uWater[2] + cov.z * uWater[3];
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  float dx = DOM / SN;
  vec4 bed = bedF(ip);
  float d = uSea - bed.x;
  vec4 st = texelFetch(uState, ip, 0);
  bool land = d < 0.01;
  int m = int(SN) - 1;
  if (land) {
    // a land texel gives back the share of the wave its material reflects: the mean of the water about it, times the reflection
    float s = 0.0;
    float n = 0.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        ivec2 q = clamp(ip + ivec2(i, j), 0, m);
        if (uSea - bedF(q).x >= 0.01) {
          s += texelFetch(uState, q, 0).x;
          n += 1.0;
        }
      }
    vec3 w = water(bed.yzw);
    float keep = clamp(w.x, 0.0, 1.0);
    o = vec4(n > 0.0 ? keep * s / n : 0.0, st.x, 0.0, 1.0);
    return;
  }
  vec2 p = (vec2(ip) + 0.5) * dx;
  vec2 u = vec2(0.0);
  float hc = st.x;
  float hp = st.y;
  bool newlyWet = uSeaPrev - bed.x < 0.01; // the tide has just wet this texel: it starts as still water, so nothing of the dry texel's state (a reflection of its neighbours) enters as a spike
  if (newlyWet) {
    hc = 0.0;
    hp = 0.0;
  }
  if (uCurrent > 0.5) u = bil(uVel, ${COARSE}.0, p).xy;
${fast ? `  // the Gaussians' vertical pass over the horizontal one (uBlur), less the sum of their weights times the height: sum_m b_m (h - G_m h)
  float conv = uBSum * st.x;
  for (int j = -${GAUSSIANS_R}; j <= ${GAUSSIANS_R}; j++)
    conv -= dot(uTap[j + ${GAUSSIANS_R}], texelFetch(uBlur, ivec2(ip.x, clamp(ip.y + j, 0, m)), 0).rg);` : `  float conv = 0.0;
  for (int j = -KR; j <= KR; j++)
    for (int i = -KR; i <= KR; i++)
      conv += texelFetch(uKernel, ivec2(i + KR, j + KR), 0).x * texelFetch(uState, clamp(ip + ivec2(i, j), 0, m), 0).x;`}
  float D = tanh(uK0 * max(d, 0.0));
  vec3 w = water(bed.yzw);
  float shallow = smoothstep(0.2, 0.0, d);
  float rim = min(min(p.x, DOM - p.x), min(p.y, DOM - p.y));
  // the swell: where the world's edge faces it (the inward normal of the nearest edge has a positive dot with its travel) the rim relaxes the field toward the
  // incoming plane wave instead of absorbing, so the swell enters and outgoing waves still leave (the relaxation is the sponge, toward the wave); elsewhere the rim absorbs
  float swellIn = 0.0;
  if (uSwell.x > 0.0) {
    vec2 en = p.x <= DOM - p.x ? vec2(1.0, 0.0) : vec2(-1.0, 0.0);
    float ex = min(p.x, DOM - p.x);
    float ey = min(p.y, DOM - p.y);
    if (ey < ex) en = p.y <= DOM - p.y ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
    swellIn = smoothstep(0.0, 0.3, dot(en, uSwell.zw)) * smoothstep(2.5, 0.0, rim);
    if (uRimOn > 0.5) { // only across the sea's stretch of the edge: the rest of the rim, and the rivers' mouths in it, absorb
      float e = en.x > 0.5 ? 0.0 : en.x < -0.5 ? 1.0 : en.y > 0.5 ? 2.0 : 3.0;
      float u = en.x != 0.0 ? p.y : p.x;
      swellIn *= texelFetch(uRim, ivec2(int(e) * ${RIM_SAMPLES} + clamp(int(u / DOM * ${RIM_SAMPLES}.0), 0, ${RIM_SAMPLES - 1}), 0), 0).x;
    }
  }
  float damp = uDt * (0.06 + 7.0 * shallow + 3.0 * w.z * smoothstep(0.4, 0.0, d) + 6.0 * smoothstep(2.5, 0.0, rim) * (1.0 - min(swellIn * 2.0, 1.0))); // a sponge at the field's rim: open water lets the waves leave, not return
  float hn = hc + (1.0 - damp) * (hc - hp) - uDt * uDt * (9.81 / dx) * D * conv;
  if (uCurrent > 0.5 && d > 0.03) {
    vec2 gb = vec2(
      bedF(clamp(ip + ivec2(1, 0), 0, m)).x - bedF(clamp(ip - ivec2(1, 0), 0, m)).x,
      bedF(clamp(ip + ivec2(0, 1), 0, m)).x - bedF(clamp(ip - ivec2(0, 1), 0, m)).x) / (2.0 * dx);
    hn += uDt * uDt * uPump * (-dot(u, gb)); // the current over a rising bed lifts the surface (u . grad bed)
  }
  // the stamps drive the water: the field relaxes toward the river layer's fold where an item stands, so a stamp holds its shape while waves leave it (and
  // Calm, a fold of small amplitude, damps what enters it). The previous height is left alone: the relaxation is a velocity the next step carries away as waves
  ${fast ? "vec4 sm = texelFetch(uStamp, ip, 0);\n  vec2 rf = vec2(sm.r / max(sm.a, 1.0), sm.a);" : "vec2 rf = riverFold(p);"}
  if (rf.y > 0.0) {
    float green = clamp(pow(0.5 / max(d, 0.08), 0.25), 1.0, 2.0);
    hn = mix(hn, rf.x / (uGain * green), min(rf.y, 1.0) * depthFade(d) * STAMP_PULL);
  }
  if (uWind > 0.5) {
    // wind: a surface pressure on every water texel (stamps too), a sum of travelling components. Each runs along uWindDir (within 30 degrees) at the phase speed of its own wavelength
    // (omega^2 = g k tanh(k d)), so it resonates and grows waves of that length (Phillips); the wavelength grows with the wind. Fixed phases and directions, so the sea is short-crested
    float U = uWind;
    float lam0 = clamp(0.5 + (U - 3.0) * (3.5 / 17.0), 0.35, 4.0);
    float wdir = atan(uWindDir.y, uWindDir.x);
    float F = 0.0;
    for (int c = 0; c < ${WIND_N}; c++) {
      float fc = float(c);
      float lam = lam0 * (0.65 + 0.9 * fract(fc * 0.618 + 0.13));
      float k = 2.0 * PI / lam;
      float om = sqrt(9.81 * k * tanh(k * max(d, 0.02)));
      float a = wdir + (fract(fc * 0.381 + 0.37) * 2.0 - 1.0) * 0.5236; // +-30 degrees
      vec2 kd = vec2(cos(a), sin(a));
      float ph = k * dot(p, kd) - om * uTime + fc * 2.4;
      F += cos(ph + 0.8 * sin(0.37 * k * dot(p, vec2(-kd.y, kd.x)) + fc)); // the crest bends across: no ruled lines
    }
    // gusts (cat's paws): a slow patchy strength, carried downwind at about half the wind
    vec2 wd = normalize(uWindDir + vec2(1e-4, 0.0));
    float gust = 0.55 + 0.45 * noised(vec2(dot(p, wd) / 9.0 - 0.5 * U * uTime / 9.0, dot(p, vec2(-wd.y, wd.x)) / 6.0)).x;
    float shoal = smoothstep(0.03, 0.4, d); // no wind forcing on a shoal: depth-limited waves are damped there already
    hn += uDt * uDt * WIND_FORCE * U * U * F * gust * shoal;
  }
  for (int g = 0; g < ${GEN_MAX}; g++) {
    if (g >= uNGen) break;
    vec4 a = uGenA[g];
    vec4 b = uGenB[g];
    vec2 r = p - a.xy;
    vec2 dir = vec2(cos(a.z), sin(a.z));
    float env;
    if (a.w > 0.0) { // a line, along the angle
      float al = dot(r, dir) / (0.5 * a.w);
      float cr = dot(r, vec2(-dir.y, dir.x));
      env = exp(-pow(al, 6.0)) * exp(-cr * cr / (2.0 * 0.15 * 0.15));
    } else {
      env = exp(-dot(r, r) / (2.0 * 0.2 * 0.2));
    }
    float ramp = smoothstep(0.0, 2.0, uTime);
    float wv = 0.0;
    for (int c = 0; c < ${GEN_COMP}; c++) {
      if (c >= int(b.w)) break;
      vec4 cp = uGenC[g * ${GEN_COMP} + c];
      float ph = 2.0 * PI * uTime / cp.x + cp.y;
      wv += cp.z * (b.z > 0.5 ? 2.0 * pow(max(sin(ph), 0.0), 6.0) - 0.4 : sin(ph));
    }
    float v = b.y * ramp * wv;
    hn = mix(hn, v, env);
  }
  if (swellIn > 0.0 && d > 0.05) {
    float tgt = 0.0;
    for (int c = 0; c < ${SWELL_COMP}; c++) {
      if (c >= uSwellN) break;
      vec4 sc = uSwellC[c];
      float om = 2.0 * PI / sc.x;
      float k = om * om / 9.81; // the dispersion relation w^2 = g k tanh(k d) at the local depth, by Newton from the deep-water k
      for (int it = 0; it < 4; it++) {
        float th = tanh(k * d);
        float f = 9.81 * k * th - om * om;
        float df = 9.81 * (th + k * d * (1.0 - th * th));
        k = max(k - f / df, 1e-3);
      }
      tgt += uSwellW * sin(k * dot(p, sc.yz) - om * uTime + sc.w);
    }
    tgt *= uSwell.x * smoothstep(0.0, 2.0, uTime);
    hn = mix(hn, tgt, min(uDt * 12.0 * swellIn, 0.6));
  }
  // a wave breaks where it is higher than the water is deep allows (McCowan: 0.78 of the depth, a little more for the crest above the mean): it is cut to that height
  // and loses most of its speed, as broken water does; without it a linear field fed at a corner (a concave shore, a source) grows without bound
  // Calm: an explicit calming force, applied last so it calms what the stamps, the wind and the wavemakers put in. It drains the step's motion (toward the
  // height now) and lowers the height toward the sea, so a calmed patch goes still and flat and waves entering it die (Shawn: paint calm into agitated water)
  float cm = ${fast ? "sm.b" : "calmAt(p)"};
  if (cm > 0.0) hn = mix(hn, 0.7 * hc, cm * CALM_PULL);
  float hb = 0.78 * max(d, 0.0) + 0.05;
  float prev = st.x;
  if (abs(hn) > hb) {
    hn = clamp(hn, -hb, hb);
    prev = mix(st.x, hn, 0.6);
  }
  if (newlyWet) {
    hn = 0.0;
    prev = 0.0;
  }
  o = vec4(hn, prev, 0.0, 1.0);
}`;
var FS_STEP = stepSource(false);
var FS_STEP_FAST = stepSource(true);
var VS_STAMP = `${HEAD}
uniform vec4 uItemA; // x, y (m), radius (m), how
uniform float uPad; // metres past the disc, so its edge is whole
out vec2 vP;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vP = uItemA.xy + c * (uItemA.z + uPad);
  gl_Position = vec4(vP / DOM * 2.0 - 1.0, 0.0, 1.0);
}`;
var FS_STAMP = `${HEAD}
${SKY_LIB}
uniform sampler2D uVel;
uniform vec4 uItemA;
uniform vec4 uItemB;
uniform vec2 uItemC;
uniform float uItemN; // the item's number: its noise's seed
uniform float uCalm; // 1 draws a Calm's strength, 0 an item's height
in vec2 vP;
out vec4 o;
${BIL}
${RIVER_ITEM}
void main() {
  if (uCalm > 0.5) {
    float rr = length(vP - uItemA.xy) / uItemA.z;
    o = vec4(0.0, 0.0, rr < 1.0 ? pow(1.0 - rr * rr, 3.0) * uItemB.y : 0.0, 0.0);
    return;
  }
  vec2 v = riverItemOf(uItemA, uItemB, uItemC, uItemN, vP);
  o = vec4(v.x, 0.0, 0.0, v.y);
}`;
var FS_BLUR = `${HEAD}
uniform sampler2D uState;
uniform vec2 uTap[${2 * GAUSSIANS_R + 1}];
uniform vec2 uB;
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int m = int(SN) - 1;
  vec2 a = vec2(0.0);
  for (int i = -${GAUSSIANS_R}; i <= ${GAUSSIANS_R}; i++)
    a += uTap[i + ${GAUSSIANS_R}] * texelFetch(uState, ivec2(clamp(ip.x + i, 0, m), ip.y), 0).x;
  o = vec4(uB * a, 0.0, 1.0);
}`;
var FS_ADV = `${HEAD}
uniform sampler2D uState;
uniform sampler2D uBed;
uniform sampler2D uVel;
uniform float uDt;
uniform float uSea;
out vec4 o;
${BIL}
${BEDF}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 st = texelFetch(uState, ip, 0);
  float dx = DOM / SN;
  vec2 p = (vec2(ip) + 0.5) * dx;
  if (uSea - bedF(ip).x < 0.01) {
    o = st;
    return;
  }
  vec2 u = bil(uVel, ${COARSE}.0, p).xy;
  vec4 a = bil(uState, SN, p - u * uDt);
  o = vec4(a.x, a.y, a.z, 1.0);
}`;
var WORLD = `${SKY_LIB}
${BIL}
uniform sampler2D uBed;
uniform sampler2D uState;
uniform float uSea;
uniform vec3 uColours[4]; // soil, rock, snow, grass
vec4 bedAt(vec2 p) { return bil(uBed, GRID, p); }
// the nearest hit of a ray on the land (the bed's height field, continued past the pool's edge as its edge): t, the coverage there, the normal; -1 for none
float hitBed(vec3 ro, vec3 rd, float tmax, out vec3 cov, out vec3 n) {
  cov = vec3(0.0);
  n = vec3(0.0, 0.0, 1.0);
  float t = 0.0;
  if (ro.z > 1.65) { // above the highest land: start where the ray comes down to it (none, when it climbs)
    if (rd.z >= 0.0) return -1.0;
    t = (ro.z - 1.65) / -rd.z;
  }
  float pt = t;
  for (int i = 0; i < 400; i++) {
    vec3 p = ro + rd * t;
    if (t > tmax || (p.z > 1.65 && rd.z > 0.0)) return -1.0;
    if (p.z < -10.0 && rd.z <= 0.0) return -1.0; // the world is a slab down to 10 m, under its deepest bed (a harbour's bed is at -4.5 m): below it, nothing
    vec2 fromMid = p.xy - DOM * 0.5;
    if (dot(fromMid, fromMid) > WORLD_R * WORLD_R && dot(fromMid, rd.xy) > 0.0) return -1.0; // past the world's edge, going out
    vec4 b = bedAt(p.xy);
    float g = p.z - b.x;
    if (dot(fromMid, fromMid) > WORLD_R * WORLD_R) g = max(g, 0.4); // outside the world there is no land: a ray coming in passes over it
    if (g < 0.0) {
      float lo = pt;
      float hi = t;
      for (int k = 0; k < 6; k++) {
        float mid = 0.5 * (lo + hi);
        vec3 q = ro + rd * mid;
        if (q.z - bedAt(q.xy).x < 0.0) hi = mid; else lo = mid;
      }
      vec3 q = ro + rd * hi;
      vec4 bq = bedAt(q.xy);
      cov = bq.yzw;
      float e = 0.2; // two texels and more: a wall slanting across the grid has a smooth normal, not one that steps with the texels
      n = normalize(vec3(bedAt(q.xy - vec2(e, 0.0)).x - bedAt(q.xy + vec2(e, 0.0)).x, bedAt(q.xy - vec2(0.0, e)).x - bedAt(q.xy + vec2(0.0, e)).x, 2.0 * e));
      return hi;
    }
    pt = t;
    // at most 12 cm near the eye, growing with distance: a post is about half a metre across, and steps of 40 cm leapt over it, hitting it only now and then (a
    // stack of discs); far off a post is a few pixels, and longer steps let the march reach the far land within its count
    t += max(0.035, min(0.5 * g, 0.12 + 0.015 * t));
  }
  return -1.0;
}
uniform float uShadowOn; // 1 when the figure stands and its shadow map is drawn, else 0
uniform mat4 uShadowVP; // world to the light's box (orthographic, looking down -uLightDir) around the figure
uniform highp sampler2DShadow uShadow; // the figure's depth seen from the light
// the figure's shadow, looked up in its shadow map: 3 x 3 taps (each a hardware bilinear compare) about 8 mm apart for a soft edge, a bias that grows with the slope; none on faces turned from the light
float personShadow(vec3 p, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  float nl = dot(n, normalize(uLightDir));
  if (nl <= 0.0) return 1.0;
  vec3 q = (uShadowVP * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  float slope = min(sqrt(1.0 - nl * nl) / nl, 10.0);
  q.z -= (0.004 + 0.012 * slope) / 120.0; // metres over the 120 m depth of the box
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float s = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) s += texture(uShadow, vec3(q.xy + vec2(float(i), float(j)) * (3.0 / 1024.0), q.z));
  return s / 9.0;
}
vec3 shadeLand(vec3 p, vec3 cov, vec3 n) {
  // plain matte, no mottling (Shawn, 2026-12-12): rock is grey stone, soil is sand (a beach, the bed), the others as their own colours lightened
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  vec3 alb = soil * vec3(0.52, 0.45, 0.33) + cov.x * vec3(0.36) + cov.y * vec3(0.8) + cov.z * vec3(0.3, 0.34, 0.16);
  float lit = max(dot(n, normalize(uLightDir)), 0.0) * personShadow(p, n);
  vec3 c = alb * (lit * uLightCol + 0.35 * sky(n) + 0.02);
  float wet = 1.0 - smoothstep(0.0, 0.12, p.z - uSea);
  return c * (1.0 - 0.4 * wet);
}
vec3 world(vec3 ro, vec3 rd, float tmax) {
  vec3 cov;
  vec3 n;
  float t = hitBed(ro, rd, tmax, cov, n);
  if (t < 0.0) return sky(rd);
  return shadeLand(ro + rd * t, cov, n);
}
`;
var FS_SKY = `${HEAD}
uniform vec3 uEye;
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${WORLD}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  // a ray that misses the pool's box starts at the box's edge: the field is continued as its edge there
  vec3 c = world(uEye, rd, 120.0);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
var TILE_UNIFORM = `uniform vec4 uTile; // the tile's corner (m), its cell (m), its cells a side`;
var TILE_VERTEX = `
${TILE_UNIFORM}
const float SKIRT = 0.3;
const float SLAB = -10.0;
/** the vertex's place on the plane (xy), its skirt drop (z: 0 or SKIRT), and 1 in w when it is past the world's edge (to be set to the edge, at the slab's foot) */
vec4 tileVertex() {
  int n = int(uTile.w);
  int w = n + 3;
  int j = gl_VertexID / w;
  int i = gl_VertexID - j * w;
  float skirt = (i == 0 || j == 0 || i == w - 1 || j == w - 1) ? SKIRT : 0.0;
  vec2 p = uTile.xy + vec2(clamp(ivec2(i, j) - 1, 0, n)) * uTile.z;
  vec2 m = p - DOM * 0.5;
  float r = length(m);
  if (r > WORLD_R) return vec4(DOM * 0.5 + m / r * WORLD_R, skirt, 1.0);
  return vec4(p, skirt, 0.0);
}
`;
var WATER_RISE = `
uniform sampler2D uState;
uniform sampler2D uBed;
uniform float uSea;
uniform float uGain;
uniform sampler2D uVel; // the current's grid: RG the current, B the surface's own rise (m): a whirlpool's dip, a boil's dome
float waterRise(vec2 p) {
  float inside = step(0.0, p.x) * step(p.x, DOM) * step(0.0, p.y) * step(p.y, DOM); // the field is only inside the domain; past it the water is level
  float h = bil(uState, SN, p).x * inside;
  float d = max(uSea - bil(uBed, GRID, p).x, 0.08);
  h *= uGain * clamp(pow(0.5 / d, 0.25), 1.0, 2.0); // Green's law: a wave grows as the water shoals
  h += bil(uVel, ${COARSE}.0, p).z * inside;
  float depth = uSea - bil(uBed, GRID, p).x;
  return max(h, -0.8 * max(depth, 0.0)); // the surface never goes below the bed: a whirlpool's dip is at most 80% of the water's depth
}
`;
var waterVertex = (tiles) => `${HEAD}
uniform mat4 uVP;
${tiles ? "" : "uniform vec4 uMesh; // cell (m), columns, the corner's place (m)"}
out vec3 vP;
${SKY_LIB}
${BIL}
${WATER_RISE}
${tiles ? TILE_VERTEX : ""}
void main() {
${tiles ? "  vec4 tv = tileVertex();\n  vec2 p = tv.xy;\n  float drop = tv.z;" : `  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.y);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = (vec2(float(ix), float(iy)) + corner) * uMesh.x + uMesh.zw;
  float drop = 0.0;`}
  vP = vec3(p, uSea + waterRise(p) - drop);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
var VS_WATER = waterVertex(false);
var VS_WATER_TILES = waterVertex(true);
var waterSource = (mesh) => `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform float uGain;
uniform sampler2D uVel;
uniform float uMirror; // 0..1: 0 no reflection, 0.5 water's own (Fresnel), 1 a perfect mirror at every angle
uniform float uVis; // how far one sees into the water, m
uniform vec2 uRes; // the screen's size, pixels
${mesh ? `uniform sampler2D uMirrorTex; // the land and the figure mirrored about the sea, as the camera sees it: premultiplied linear colour, coverage in alpha
uniform mat4 uVP;
uniform float uMirrorOn; // 0 when the eye is under the sea (no mirror to read)` : `uniform sampler2D uFigure; // the figure mirrored about the sea, as the camera sees it: premultiplied linear colour, coverage in alpha (half the screen's size)
uniform vec3 uR; // the camera's right and up, to turn the surface normal into a shift on the screen
uniform vec3 uU;
uniform float uFigureOn;`}
out vec4 o;
${WORLD}
void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  vec2 pp = P.xy;
  if (length(pp - DOM * 0.5) > WORLD_R) discard; // past the world's edge
  if (uSea - bedAt(pp).x < 0.004) discard; // land
  vec3 cv;
  vec3 nv;
${mesh ? "" : "  if (hitBed(uEye, rd, dist - 0.1, cv, nv) >= 0.0) discard; // the land between the eye and this water hides it"}
  float ins = step(0.0, pp.x) * step(pp.x, DOM) * step(0.0, pp.y) * step(pp.y, DOM);
  float e = 0.06;
  float hx = (bil(uState, SN, pp + vec2(e, 0.0)).x - bil(uState, SN, pp - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (bil(uState, SN, pp + vec2(0.0, e)).x - bil(uState, SN, pp - vec2(0.0, e)).x) / (2.0 * e);
  float sx = (bil(uVel, ${COARSE}.0, pp + vec2(e, 0.0)).z - bil(uVel, ${COARSE}.0, pp - vec2(e, 0.0)).z) / (2.0 * e);
  float sy = (bil(uVel, ${COARSE}.0, pp + vec2(0.0, e)).z - bil(uVel, ${COARSE}.0, pp - vec2(0.0, e)).z) / (2.0 * e);
  vec3 N = normalize(vec3((-hx * uGain * 1.4 - sx) * ins, (-hy * uGain * 1.4 - sy) * ins, 1.0));
  // stones in a current: a disturbed wake behind land the flow passes (land just upstream), in the normal; made by the land and the current, with no item
  vec2 uc = bil(uVel, ${COARSE}.0, pp).xy;
  float sp = length(uc);
  vec2 fd = uc / max(sp, 1e-3);
  float run = smoothstep(0.25, 0.7, sp);
  float lee = 0.0;
  for (int k = 1; k <= 6; k++) lee = max(lee, step(uSea - 0.02, bedAt(pp - fd * 0.3 * float(k)).x) * (1.0 - float(k - 1) / 6.0));
  vec3 wn3 = noised(pp * 3.2 - uc * uTime * 0.6);
  N = normalize(N + vec3(wn3.yz * 0.1 * lee * run, 0.0));
  // a pixel's footprint on the water (m): detail finer than it is filtered out, as a texture's mip levels are. Unfiltered, far or grazing water picked one random
  // ripple per pixel, and neighbours reflected sky and bank by turns: white static (Shawn). The field's own slope (10 cm cells) eases toward flat as the
  // footprint passes a few cells; each wind layer fades as the footprint passes a quarter of its wavelength
  float foot = max(length(dFdx(pp)), length(dFdy(pp)));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), 0.85 * smoothstep(0.15, 0.8, foot)));
  // the wind: a micro layer of small ripples, stretched across the wind and carried along it (capillary ripples), stronger as the wind is
  float wk = clamp(uWind / 12.0, 0.0, 1.0);
  vec2 wd = normalize(uWindDir + vec2(1e-4, 0.0));
  vec2 wp = vec2(dot(pp, wd), dot(pp, vec2(-wd.y, wd.x)));
  vec3 w1 = noised(vec2(wp.x * 5.0 - uTime * (0.6 + 0.15 * uWind), wp.y * 12.0));
  vec3 w2 = noised(vec2(wp.x * 11.0 - uTime * (1.1 + 0.3 * uWind), wp.y * 26.0 + 4.0));
  float f1 = 1.0 - smoothstep(0.06, 0.15, foot); // w1: about 0.5 m across the wind
  float f2 = 1.0 - smoothstep(0.03, 0.07, foot); // w2: about 0.24 m
  vec2 wn = (w1.yz * vec2(5.0, 12.0) * 0.35 * f1 + w2.yz * vec2(11.0, 26.0) * 0.15 * f2) * (0.002 + 0.012 * wk) * smoothstep(0.0, 1.0, wk * 6.0);
  N = normalize(N + vec3((wd * wn.x - vec2(-wd.y, wd.x) * wn.y), 0.0));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.02);
  rl = normalize(rl);
${mesh ? `  vec3 refl = sky(rl);
  if (uMirrorOn > 0.5) {
    // the mirror picture is the land seen from the eye's image under the sea; the ray this ripple reflects, mirrored, goes down from P: its point a few metres on is where the picture shows what the ray meets.
    // The level water's own pixel is the screen's (the lean is zero); the lean moves it as the ripple bends the ray. The mip level is the flat water's: the lean's jitter must not blur it
    vec4 q = uVP * vec4(P + vec3(rl.xy, -rl.z) * (3.0 + 0.3 * dist), 1.0);
    vec2 uv0 = gl_FragCoord.xy / uRes;
    vec2 uv = q.w > 0.05 ? q.xy / q.w * 0.5 + 0.5 : uv0;
    vec4 m = textureGrad(uMirrorTex, uv, dFdx(uv0), dFdy(uv0));
    refl = refl * (1.0 - m.a) + m.rgb;
  }` : `  vec3 refl = world(P + N * 0.03, rl, 80.0);
  if (uFigureOn > 0.5) {
    vec3 dn = N - vec3(0.0, 0.0, 1.0); // the ripple's lean breaks the figure up as it does the sky
    vec4 fig = texture(uFigure, gl_FragCoord.xy / uRes + 0.4 * vec2(dot(dn, uR), dot(dn, uU)));
    refl = refl * (1.0 - fig.a) + fig.rgb;
  }`}
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  vec3 cov;
  vec3 nb;
  float t2 = hitBed(P - N * 0.02, rf, 5.0, cov, nb);
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * max(t2, 0.0) * (16.0 / max(uVis, 0.2)));
  vec3 lightC = uLightCol * max(dot(N, normalize(uLightDir)), 0.0) * personShadow(P, N);
  vec3 body = vec3(0.14, 0.28, 0.42) * (1.5 * lightC + 0.22 * sky(N) + 0.03); // the water's own diffuse: light scattered in it, lit by the same normal
  vec3 deep = vec3(0.004, 0.028, 0.034) + body;
  vec3 refr;
  if (t2 < 0.0) {
    refr = deep;
  } else {
    vec3 bedc = shadeLand(P + rf * t2, cov, nb);
    refr = bedc * 1.5 * absorb + deep * (1.0 - absorb) * 1.6;
  }
  float F = clamp(fres * 1.15 + 0.03, 0.0, 1.0);
  float R = uMirror < 0.5 ? F * uMirror * 2.0 : mix(F, 1.0, (uMirror - 0.5) * 2.0);
  vec3 c = mix(refr, refl, R);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
var FS_WATER = waterSource(false);
var FS_WATER_MESH = waterSource(true);
var VS_PERSON = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
uniform mat4 uVP;
uniform vec3 uPlace;
uniform float uYaw;
uniform float uMirrorSea; // 0 draws the figure; else the sea level + 1000: it is drawn mirrored about the sea plane, for the water's reflection
out vec3 vP;
out vec3 vN;
out float vZ; // the height the point has before it is mirrored
void main() {
  float c = cos(uYaw);
  float s = sin(uYaw);
  vec3 p = vec3(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c, aPos.z) + uPlace;
  vN = vec3(aNor.x * c - aNor.y * s, aNor.x * s + aNor.y * c, aNor.z);
  vZ = p.z;
  if (uMirrorSea > 0.0) {
    p.z = 2.0 * (uMirrorSea - 1000.0) - p.z;
    vN.z = -vN.z;
  }
  vP = p;
  gl_Position = uVP * vec4(p, 1.0);
}`;
var personSource = (mesh) => `${HEAD}
in vec3 vP;
in vec3 vN;
in float vZ;
uniform vec3 uEye;
uniform float uMirrorSea;
out vec4 o;
${WORLD}
void main() {
  if (uMirrorSea > 0.0) {
    if (vZ < uMirrorSea - 1000.0) discard; // below the sea there is nothing to reflect
  }${mesh ? "" : ` else {
    vec3 V = vP - uEye;
    float dist = length(V);
    vec3 cv;
    vec3 nv;
    if (hitBed(uEye, V / dist, dist - 0.12, cv, nv) >= 0.0) discard; // the land between the eye and the figure hides it
  }`}
  vec3 n = normalize(vN);
  vec3 alb = pow(vec3(0.0, 146.0, 214.0) / 255.0, vec3(2.2)); // Smurf blue
  float lit = max(dot(n, normalize(uLightDir)), 0.0);
  vec3 c = alb * (lit * uLightCol + 0.35 * sky(n) + 0.02);
  o = uMirrorSea > 0.0 ? vec4(c, 1.0) : vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
var FS_PERSON = personSource(false);
var FS_PERSON_MESH = personSource(true);
var VS_SHADOW = `${HEAD}
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
uniform vec3 uPlace;
uniform float uYaw;
void main() {
  float c = cos(uYaw);
  float s = sin(uYaw);
  vec3 p = vec3(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c, aPos.z) + uPlace;
  gl_Position = uVP * vec4(p, 1.0);
}`;
var FS_SHADOW = `${HEAD}
out vec4 o;
void main() {
  o = vec4(0.0);
}`;
var VS_LAND = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uBed;
out vec3 vP;
${BIL}
${TILE_VERTEX}
void main() {
  vec4 tv = tileVertex();
  float z = tv.w > 0.5 ? SLAB : bil(uBed, GRID, tv.xy).x - tv.z;
  vP = vec3(tv.xy, z);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
var FS_LAND = `${HEAD}
in vec3 vP;
uniform float uClipBelow;
uniform float uLinear;
out vec4 o;
${WORLD}
void main() {
  if (vP.z < uClipBelow) discard;
  vec4 b = bedAt(vP.xy);
  float e = 0.2; // two texels and more: a wall slanting across the grid has a smooth normal, not one that steps with the texels
  vec3 n = normalize(vec3(bedAt(vP.xy - vec2(e, 0.0)).x - bedAt(vP.xy + vec2(e, 0.0)).x, bedAt(vP.xy - vec2(0.0, e)).x - bedAt(vP.xy + vec2(0.0, e)).x, 2.0 * e));
  vec3 c = shadeLand(vP, b.yzw, n);
  o = uLinear > 0.5 ? vec4(c, 1.0) : vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
var VS_BACK = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;
var FS_BACK = `${HEAD}
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${SKY_LIB}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  vec3 c = sky(rd);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
var WALL_SEGS = 512;
var VS_WALL = `${HEAD}
uniform mat4 uVP;
out vec3 vP;
out float vDepth; // m below the surface
${SKY_LIB}
${BIL}
${WATER_RISE}
void main() {
  int seg = gl_VertexID / 2;
  bool top = (gl_VertexID - seg * 2) == 1;
  float a = float(seg) * ${2 * Math.PI / WALL_SEGS};
  vec2 p = DOM * 0.5 + WORLD_R * vec2(cos(a), sin(a));
  float bed = bil(uBed, GRID, p).x;
  float wet = step(0.004, uSea - bed);
  float surface = max(uSea + waterRise(p), bed);
  float z0 = bed - 0.05 * wet;
  float z1 = mix(z0, surface, wet);
  vDepth = surface - (top ? z1 : z0);
  vP = vec3(p, top ? z1 : z0);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
var FS_WALL = `${HEAD}
in vec3 vP;
in float vDepth;
uniform float uVis;
out vec4 o;
${WORLD}
void main() {
  vec3 N = vec3(normalize(vP.xy - DOM * 0.5), 0.0);
  vec3 lightC = uLightCol * max(dot(N, normalize(uLightDir)), 0.0);
  vec3 body = vec3(0.14, 0.28, 0.42) * (1.5 * lightC + 0.22 * sky(N) + 0.03);
  vec3 deep = vec3(0.004, 0.028, 0.034) + body;
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * vDepth * (16.0 / max(uVis, 0.2)));
  vec3 c = deep * (0.3 + 0.7 * absorb) * 1.6;
  float line = 1.0 - smoothstep(0.0, 0.04, vDepth);
  c = mix(c, 0.5 * sky(vec3(0.0, 0.0, 1.0)) + 0.5 * body * 1.6, 0.6 * line);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

// src/phylomorph/water/current.ts
var G = 9.81;
var SWEEPS = 1800;
var SETTLED = 1e-4;
function currentOf(bed, w, warm) {
  const N = COARSE;
  const B = GRID / N;
  if (!Number.isInteger(B))
    throw new Error(`the current's grid (${N}) does not divide the wave field's (${GRID}): ${B} texels a cell`);
  const h = DOMAIN / N;
  const out = new Float32Array(N * N * 4);
  const notes = [];
  let solved;
  const middle = DOMAIN / 2;
  let on = false;
  const courses = w.courses.filter((c) => c.length >= 2);
  if (w.ends ? w.ends.length > 0 : w.flow > 0 && courses.length) {
    const depth = new Float32Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        let sum = 0;
        let landN = 0;
        for (let b = 0; b < B; b++)
          for (let a = 0; a < B; a++) {
            const d = w.sea - bed[((j * B + b) * GRID + (i * B + a)) * 4];
            if (d < 0.01) landN++;
            else sum += d;
          }
        depth[j * N + i] = landN > 0.3 * B * B ? 0 : sum / (B * B - landN);
      }
    const S = new Float32Array(N * N);
    let ok = true;
    const ends = w.ends ?? courses.flatMap((c) => [
      { at: c[0], q: w.flow },
      { at: c[c.length - 1], q: -w.flow }
    ]);
    for (const {
      at: [px, pz],
      q,
      within
    } of ends) {
      const x = middle + px;
      const y = middle + pz;
      const wgt = new Float32Array(N * N);
      let tot = 0;
      const rOf = (c) => Math.hypot((c % N + 0.5) * h - middle, (Math.floor(c / N) + 0.5) * h - middle);
      let seed = -1;
      let sd = Infinity;
      for (let c = 0; c < N * N; c++) {
        if (depth[c] <= 0) continue;
        const d = Math.hypot((c % N + 0.5) * h - x, (Math.floor(c / N) + 0.5) * h - y);
        if (d < sd) {
          sd = d;
          seed = c;
        }
      }
      if (seed >= 0 && sd < 3) {
        const inner = Math.min(rOf(seed), middle - 0.5) - 1.5;
        const stack = [seed];
        wgt[seed] = 1;
        while (stack.length) {
          const c = stack.pop();
          tot += h * h;
          const ci = c % N;
          for (const o of [ci > 0 ? c - 1 : -1, ci < N - 1 ? c + 1 : -1, c - N, c + N]) {
            if (o < 0 || o >= N * N || wgt[o] || depth[o] <= 0) continue;
            if (within === void 0 ? rOf(o) < inner : Math.hypot((o % N + 0.5) * h - x, (Math.floor(o / N) + 0.5) * h - y) > within)
              continue;
            wgt[o] = 1;
            stack.push(o);
          }
        }
      }
      if (tot < 1e-6) {
        notes.push(
          `the flow's course starts or ends at (${px.toFixed(1)}, ${pz.toFixed(1)}) m, which is not in the water, so there is no inflow current`
        );
        ok = false;
        break;
      }
      for (let k = 0; k < N * N; k++) S[k] = S[k] + q * wgt[k] / tot;
    }
    if (ok) {
      const phi = warm && warm.length === N * N ? Float32Array.from(warm) : new Float32Array(N * N);
      solved = phi;
      const om = 1.9;
      const kf = (a, b) => Math.min(depth[a], depth[b]);
      let sweeps = 0;
      for (let it = 0; it < SWEEPS; it++) {
        sweeps++;
        let change = 0;
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const c = j * N + i;
            if (depth[c] <= 0) continue;
            let kk = 0;
            let acc = 0;
            if (i > 0) {
              const k = kf(c, c - 1);
              kk += k;
              acc += k * phi[c - 1];
            }
            if (i < N - 1) {
              const k = kf(c, c + 1);
              kk += k;
              acc += k * phi[c + 1];
            }
            if (j > 0) {
              const k = kf(c, c - N);
              kk += k;
              acc += k * phi[c - N];
            }
            if (j < N - 1) {
              const k = kf(c, c + N);
              kk += k;
              acc += k * phi[c + N];
            }
            if (kk <= 0) continue;
            const g = (acc - S[c] * h * h) / kk;
            const step = om * (g - phi[c]);
            phi[c] = phi[c] + step;
            if (Math.abs(step) > change) change = Math.abs(step);
          }
        if (change < SETTLED) break;
      }
      let peak = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = j * N + i;
          if (depth[c] <= 0) continue;
          const face = (o) => kf(c, o) > 0 ? (phi[o] - phi[c]) / h : 0;
          const ux = 0.5 * ((i < N - 1 ? face(c + 1) : 0) - (i > 0 ? face(c - 1) : 0));
          const uy = 0.5 * ((j < N - 1 ? face(c + N) : 0) - (j > 0 ? face(c - N) : 0));
          out[c * 4] = ux;
          out[c * 4 + 1] = uy;
          peak = Math.max(peak, Math.hypot(ux, uy));
        }
      notes.push(
        `current: ${w.ends ? ends.reduce((a, e) => a + Math.max(e.q, 0), 0) : w.flow} m3/s, fastest ${peak.toFixed(2)} m/s (${sweeps} sweeps)`
      );
      on = true;
    }
  }
  for (const v of w.vortices) {
    on = true;
    const vx = middle + v.distance * Math.cos(v.angle * Math.PI / 180);
    const vy = middle + v.distance * Math.sin(v.angle * Math.PI / 180);
    const core2 = v.radius * v.radius;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const dx = (i + 0.5) * h - vx;
        const dy = (j + 0.5) * h - vy;
        const r2 = dx * dx + dy * dy;
        if (r2 > 100 * core2) continue;
        const k = 1 / (2 * Math.PI * (r2 + core2));
        const c = (j * N + i) * 4;
        const ut = v.circulation * k;
        const ur = v.rate * k;
        const ux = -dy * ut + dx * ur;
        const uy = dx * ut + dy * ur;
        out[c] = out[c] + ux;
        out[c + 1] = out[c + 1] + uy;
        const speed2 = (ut * ut + ur * ur) * r2;
        out[c + 2] = out[c + 2] - speed2 / (2 * G) + 0.012 * v.rate * Math.exp(-r2 / (2 * 1.7 * 1.7 * core2));
      }
  }
  return { on, data: out, notes, ...solved ? { phi: solved } : {} };
}

// src/phylomorph/water/currentWorker.ts
self.onmessage = (e) => {
  const { id, bed, world, warm } = e.data;
  try {
    const t0 = performance.now();
    const c = currentOf(bed, world, warm);
    const reply = {
      id,
      on: c.on,
      data: c.data,
      notes: c.notes,
      ...c.phi ? { phi: c.phi } : {},
      ms: performance.now() - t0
    };
    self.postMessage(reply, [c.data.buffer, ...c.phi ? [c.phi.buffer] : []]);
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
      ...err instanceof Error && err.stack ? { stack: err.stack } : {}
    });
  }
};
