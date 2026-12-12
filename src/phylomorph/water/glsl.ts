// The water lab's shaders (the pool's, with the painted sky of the lab: its sun and moon and light, the wind's small ripples, the current's surface, Mirror and Clarity). FS_STEP is the wave field: iWave (Tessendorf 2004, written from the paper), a dispersive height field whose vertical-derivative
// operator |k| is a small kernel convolved on the GPU: h'' = -(g/dx) D(depth) (K * h), by Verlet. D is the depth's factor in the dispersion
// (omega^2 = g k tanh(k d)), so a wave slows over a shallow bed (refracts, shoals); a land texel gives back the share of the wave its material reflects.
// FS_SKY and FS_WATER draw the world: sky, the land as a height field raymarched from the compiled bed, and the water over it (reflection, Fresnel,
// the bed seen through it, as part one's water did).

export const GRID = 512; // wave texels a side (about 10 cm each)
export const DOMAIN = 50; // metres a side: the whole world (a disc of DOMAIN / 2 round its middle) is simulated
export const KR = 6; // the kernel's radius, texels
/** the wave field's sources (waves, and drops where there is a current) */
export const GEN_MAX = 16;
/** a whirlpool's own surface: amplitude, wavenumber, turbulence */
const VORTEX_SURFACE: readonly [number, number, number] = [0.05, 0.9, 0.3];
export const COARSE = 128; // the current's grid: GRID / COARSE must be a whole number (4: about 0.39 m a cell)

/** the painted sky dome: a picture on the dome and nothing more. Day gradient and sun, painted clouds, stars and moon by night; uSunDir and uMoonDir (z up), uClouds 0..1 */
const SKY_LIB = `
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
    p = p * 2.03 + vec2(17.1, 9.2);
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
  vec2 uv = rd.xy / (h + 0.28) * 0.42 - uWindDir * uWind * uTime * (0.42 / 100.0); // the clouds drift with the wind, as a layer 100 m up: one uv unit is 100 / 0.42 m there
  float c = fbm(uv) * 0.5 + 0.5;
  float cl = smoothstep(0.66 - 0.36 * uClouds, 0.78 - 0.36 * uClouds, c) * step(0.001, uClouds) * smoothstep(0.0, 0.08, rd.z); // the noise's middle is 0.5: cover 0.6 paints about half the dome
  float lit = clamp(0.5 + 0.9 * (fbm(uv + sd3.xy * 0.12) - fbm(uv)), 0.0, 1.0);
  vec3 cc = mix(vec3(0.34, 0.40, 0.52), vec3(1.15, 1.08, 1.0), lit) * (0.04 + 0.96 * day);
  col = mix(col, cc, cl * 0.9);
  // the sun
  col += vec3(1.0, 0.92, 0.78) * (pow(sdot, 700.0) * 14.0 + pow(sdot, 90.0) * 1.4 + pow(sdot, 14.0) * 0.45) * (1.0 - cl * 0.8) * smoothstep(-0.05, 0.05, sd3.z);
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

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float DOM = ${DOMAIN}.0;
const float WORLD_R = DOM * 0.5; // the world is the disc the simulation covers: land and water both end at its edge
const float GRID = ${GRID}.0;
const int KR = ${KR};
`;

export const VS_FULL = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** a bilinear read of a float texture of n x n texels at p metres (clamped) */
const BIL = `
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

/** the wave step. State: R the height now, G the height one step ago. */
export const FS_STEP = `${HEAD}
uniform sampler2D uState; // GRID x GRID RGBA32F
uniform sampler2D uBed; // GRID x GRID: R bed height, GBA coverage of rock, snow, grass
uniform sampler2D uKernel; // (2KR+1)^2 R32F
uniform sampler2D uVel; // COARSE x COARSE RGBA32F: the current u (m/s)
uniform float uSea;
uniform float uDt;
uniform float uTime;
uniform float uCurrent; // 1 when there is a current
uniform float uK0; // the wavenumber the depth factor is tuned to
uniform float uPump; // how much a current over a slope raises the surface
uniform vec3 uWater[4]; // per material (soil, rock, snow, grass): reflection, transmission, friction
uniform int uNGen;
uniform vec4 uGenA[${GEN_MAX}]; // x, y (m), angle (rad), length (m; 0 a point)
uniform vec4 uGenB[${GEN_MAX}]; // period (s), height (m), pulse (1: a pulse each period, 0: a steady sine)
out vec4 o;
${BIL}
vec3 water(vec3 cov) { // the materials' terms, weighted by coverage; soil is the rest
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  return soil * uWater[0] + cov.x * uWater[1] + cov.y * uWater[2] + cov.z * uWater[3];
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  float dx = DOM / GRID;
  vec4 bed = texelFetch(uBed, ip, 0);
  float d = uSea - bed.x;
  vec4 st = texelFetch(uState, ip, 0);
  bool land = d < 0.01;
  int m = int(GRID) - 1;
  if (land) {
    // a land texel gives back the share of the wave its material reflects: the mean of the water about it, times the reflection
    float s = 0.0;
    float n = 0.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        ivec2 q = clamp(ip + ivec2(i, j), 0, m);
        if (uSea - texelFetch(uBed, q, 0).x >= 0.01) {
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
  if (uCurrent > 0.5) u = bil(uVel, ${COARSE}.0, p).xy;
  float conv = 0.0;
  for (int j = -KR; j <= KR; j++)
    for (int i = -KR; i <= KR; i++)
      conv += texelFetch(uKernel, ivec2(i + KR, j + KR), 0).x * texelFetch(uState, clamp(ip + ivec2(i, j), 0, m), 0).x;
  float D = tanh(uK0 * max(d, 0.0));
  vec3 w = water(bed.yzw);
  float shallow = smoothstep(0.2, 0.0, d);
  float rim = min(min(p.x, DOM - p.x), min(p.y, DOM - p.y));
  float damp = uDt * (0.06 + 7.0 * shallow + 3.0 * w.z * smoothstep(0.4, 0.0, d) + 6.0 * smoothstep(2.5, 0.0, rim)); // a sponge at the field's rim: open water lets the waves leave, not return
  float hn = hc + (1.0 - damp) * (hc - hp) - uDt * uDt * (9.81 / dx) * D * conv;
  if (uCurrent > 0.5 && d > 0.03) {
    vec2 gb = vec2(
      texelFetch(uBed, clamp(ip + ivec2(1, 0), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(1, 0), 0, m), 0).x,
      texelFetch(uBed, clamp(ip + ivec2(0, 1), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(0, 1), 0, m), 0).x) / (2.0 * dx);
    hn += uDt * uDt * uPump * (-dot(u, gb)); // the current over a rising bed lifts the surface (u . grad bed)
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
    float ph = 2.0 * PI * uTime / b.x;
    float v = b.y * ramp * (b.z > 0.5 ? 2.0 * pow(max(sin(ph), 0.0), 6.0) - 0.4 : sin(ph));
    hn = mix(hn, v, env);
  }
  // a wave breaks where it is higher than the water is deep allows (McCowan: 0.78 of the depth, a little more for the crest above the mean): it is cut to that height
  // and loses most of its speed, as broken water does; without it a linear field fed at a corner (a concave shore, a source) grows without bound
  float hb = 0.78 * max(d, 0.0) + 0.05;
  float prev = st.x;
  float brk = st.z * 0.94; // B: where the wave broke lately (white water), fading
  if (abs(hn) > hb) {
    hn = clamp(hn, -hb, hb);
    prev = mix(st.x, hn, 0.6);
    brk = 1.0;
  }
  o = vec4(hn, prev, brk, 1.0);
}`;

/** the current carries the waves: after the step, both heights are moved by the current (semi-Lagrangian), which keeps the step's Verlet pair consistent */
export const FS_ADV = `${HEAD}
uniform sampler2D uState;
uniform sampler2D uBed;
uniform sampler2D uVel;
uniform float uDt;
uniform float uSea;
out vec4 o;
${BIL}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 st = texelFetch(uState, ip, 0);
  float dx = DOM / GRID;
  vec2 p = (vec2(ip) + 0.5) * dx;
  if (uSea - texelFetch(uBed, ip, 0).x < 0.01) {
    o = st;
    return;
  }
  vec2 u = bil(uVel, ${COARSE}.0, p).xy;
  vec4 a = bil(uState, GRID, p - u * uDt);
  o = vec4(a.x, a.y, a.z, 1.0);
}`;

/** the world in common: sky, the land as a height field raymarched, and its shading */
const WORLD = `${SKY_LIB}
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
    if (p.z < -2.0 && rd.z <= 0.0) return -1.0; // the world is a slab 2 m deep under its lowest bed: below it, nothing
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
    t += max(0.035, min(0.5 * g, 0.4));
  }
  return -1.0;
}
vec3 shadeLand(vec3 p, vec3 cov, vec3 n) {
  // plain matte, no mottling (Shawn, 2026-12-12): rock is grey stone, soil is sand (a beach, the bed), the others as their own colours lightened
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  vec3 alb = soil * vec3(0.52, 0.45, 0.33) + cov.x * vec3(0.36) + cov.y * vec3(0.8) + cov.z * vec3(0.3, 0.34, 0.16);
  float lit = max(dot(n, normalize(uLightDir)), 0.0);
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

export const FS_SKY = `${HEAD}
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

/** the river layer (Peytavie et al. 2019, section 6): the items of Water, folded in order, premultiplied (alpha f, alpha s, alpha); the surface is the fold over max(alpha, 1) */
const RIVER = `
uniform int uNRi;
uniform vec4 uRiA[32]; // x, y (m), radius (m), how (0 mean, 1 over)
uniform float uRiC[32]; // stretch (1 round, 4 streaks along the current), for a surface
uniform vec4 uRiB[32]; // kind (0 surface, 1 wave, 2 vortex, 3 cascade), then amplitude m, frequency per m, turbulence | height m, downstream x, y | twist, rate, 0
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
float carried(vec2 p, vec2 u, float k, float seed) {
  const float T = 3.0;
  float t0 = fract(uTime / T);
  float t1 = fract(uTime / T + 0.5);
  float w0 = 1.0 - abs(2.0 * t0 - 1.0);
  return w0 * fbm3((p - u * t0 * T) * k + seed, k) + (1.0 - w0) * fbm3((p - u * t1 * T) * k + seed + 31.7, k);
}
vec3 riverItem(int i, vec2 p, vec2 uHere) {
  vec4 a = uRiA[i];
  // one velocity for the whole item, the current at its centre (the paper's average velocity u: omega^-1(p, t) = p - t u). The current at each point would turn the
  // noise's axes with the flow, and where the flow spreads (from an inflow, round a bend) the noise fans into radial streaks
  vec2 u = bil(uVel, ${COARSE}.0, a.xy).xy;
  vec4 b = uRiB[i];
  vec2 r = p - a.xy;
  float rr = length(r) / a.z;
  if (rr >= 1.0) return vec3(0.0);
  float al = pow(1.0 - rr * rr, 3.0);
  float f = 0.0;
  float s = 0.0;
  bool isVortex = abs(b.x - 2.0) < 0.5;
  if (b.x < 0.5 || isVortex) { // a surface, or a whirlpool's own surface twisted about its centre
    float amp = ${VORTEX_SURFACE[0].toFixed(2)};
    float k = ${VORTEX_SURFACE[1].toFixed(2)};
    float turb = ${VORTEX_SURFACE[2].toFixed(2)};
    vec2 q = p;
    float st = 1.0;
    if (b.x < 0.5) {
      amp = b.y;
      k = b.z;
      turb = b.w;
      st = uRiC[i];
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
    float n = carried(sq, su, k, float(i) * 13.7);
    float rd = clamp(1.0 - 1.3 * (sqrt(n * n + 0.02) - 0.14), -1.0, 1.0); // ridged: broad rounded crests where the noise crosses zero (no cusps: those are needles on the mesh)
    f = amp * mix(n * 1.2, rd * 0.7, turb);
    // white water: whole patches on the highest crests, thresholded on the ridge and on a broad swell; only a rough surface has it
    float broad = carried(sq, su, k * 0.45, float(i) * 13.7 + 5.0);
    s = smoothstep(0.4, 0.7, turb) * smoothstep(0.4, 0.8, rd) * smoothstep(-0.1, 0.1, broad);
    if (isVortex) { // a whirlpool: a bowl, funnel-shaped and deepest in the middle, and a white rim
      f -= 0.2 * a.z * (1.0 - rr * rr) * (1.0 - rr * rr);
      float rim = exp(-pow((rr - 0.55) / 0.2, 2.0));
      s = smoothstep(0.3, 0.75, rim * (0.55 + 0.9 * (0.5 + n)));
    }
  } else {
    float h = b.y;
    float flows = step(0.5, length(b.zw)); // with no current there is no direction to lie across
    float x = dot(r, b.zw);
    float lump = carried(p, u, 1.6, float(i) * 7.3); // the white lies on the top, in patches
    if (b.x < 1.5) { // a wave: a hump of height h across the current, steeper on its downstream side; white on the crest
      float wd = x < 0.0 ? 1.3 : 0.9;
      float hump = exp(-x * x / (wd * wd));
      f = flows * h * (hump - 0.3);
      s = flows * smoothstep(0.7, 0.92, hump + 0.3 * lump) * smoothstep(0.1, 0.3, h);
    } else { // a cascade: a slope of height h down the current, a plunge pool below it, churn and white water along it
      float w = 0.45 * a.z; // the slope spans a third of the disc
      float down = smoothstep(-w, w, x);
      float pc = (x - w - 0.5) / (0.4 + 0.5 * h);
      float ch = carried(p, u, 1.1, float(i) * 7.3 + 3.0);
      f = flows * (h * (0.5 - down) - 0.3 * h * exp(-pc * pc) * down + 0.12 * h * ch * sin(PI * down));
      float steep = sin(PI * down); // the middle of the slope
      float strength = 1.0 - exp(-h / 0.3);
      s = flows * strength * clamp(steep * (0.5 + 0.8 * (0.5 + lump)) + 0.9 * exp(-pc * pc) * down, 0.0, 1.0);
    }
  }
  return al * vec3(f, s, 1.0);
}
// the river layer eases out to the shore: 0 at the waterline, 1 from a quarter metre of depth
float depthFade(float depth) { return smoothstep(0.02, 0.25, depth); }
// (height, white water) of the river layer at p
vec2 river(vec2 p) {
  vec2 u = bil(uVel, ${COARSE}.0, p).xy;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uNRi) break;
    vec3 v = riverItem(i, p, u);
    if (uRiA[i].w > 0.5) acc = v + (1.0 - v.z) * acc; else acc += v;
  }
  return acc.xy / max(acc.z, 1.0);
}
`;

export const VS_WATER = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uState;
uniform sampler2D uBed;
uniform float uSea;
uniform float uGain;
uniform vec4 uMesh; // cell (m), columns, the corner's place (m)
uniform sampler2D uVel; // the current's grid: RG the current, B the surface's own rise (m): a whirlpool's dip, a boil's dome
out vec3 vP;
${SKY_LIB}
${BIL}
${RIVER}
void main() {
  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.y);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = (vec2(float(ix), float(iy)) + corner) * uMesh.x + uMesh.zw;
  float inside = step(0.0, p.x) * step(p.x, DOM) * step(0.0, p.y) * step(p.y, DOM); // the field is only inside the domain; past it the water is level
  float h = bil(uState, GRID, p).x * inside;
  float d = max(uSea - bil(uBed, GRID, p).x, 0.08);
  h *= uGain * clamp(pow(0.5 / d, 0.25), 1.0, 2.0); // Green's law: a wave grows as the water shoals
  h += bil(uVel, ${COARSE}.0, p).z * inside;
  float depth = uSea - bil(uBed, GRID, p).x;
  h += river(p).x * depthFade(depth) * inside; // the river layer's shape, easing out to the shore
  h = max(h, -0.8 * max(depth, 0.0)); // the surface never goes below the bed: a whirlpool's dip is at most 80% of the water's depth
  vP = vec3(p, uSea + h);
  gl_Position = uVP * vec4(vP, 1.0);
}`;

export const FS_WATER = `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform float uGain;
uniform sampler2D uVel;
uniform float uMirror; // 0..1: 0 no reflection, 0.5 water's own (Fresnel), 1 a perfect mirror at every angle
uniform float uVis; // how far one sees into the water, m
out vec4 o;
${WORLD}
${RIVER}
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
  if (hitBed(uEye, rd, dist - 0.1, cv, nv) >= 0.0) discard; // the land between the eye and this water hides it
  float ins = step(0.0, pp.x) * step(pp.x, DOM) * step(0.0, pp.y) * step(pp.y, DOM);
  float e = 0.06;
  float hx = (bil(uState, GRID, pp + vec2(e, 0.0)).x - bil(uState, GRID, pp - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (bil(uState, GRID, pp + vec2(0.0, e)).x - bil(uState, GRID, pp - vec2(0.0, e)).x) / (2.0 * e);
  float sx = (bil(uVel, ${COARSE}.0, pp + vec2(e, 0.0)).z - bil(uVel, ${COARSE}.0, pp - vec2(e, 0.0)).z) / (2.0 * e);
  float sy = (bil(uVel, ${COARSE}.0, pp + vec2(0.0, e)).z - bil(uVel, ${COARSE}.0, pp - vec2(0.0, e)).z) / (2.0 * e);
  // the river layer: its slope, and its white water (the items' s, or where the wave field broke), broken by noise the current carries
  float fade = depthFade(uSea - bedAt(pp).x);
  vec2 rv = river(pp);
  float rgx = (river(pp + vec2(e, 0.0)).x - rv.x) / e * fade;
  float rgy = (river(pp + vec2(0.0, e)).x - rv.x) / e * fade;
  vec3 N = normalize(vec3((-hx * uGain * 1.4 - sx - rgx) * ins, (-hy * uGain * 1.4 - sy - rgy) * ins, 1.0));
  float S = max(rv.y * fade, bil(uState, GRID, pp).z * ins);
  // stones in a current: white water where the flow meets land (a pillow, with land just downstream) and a disturbed wake behind it (land just upstream); made by the land and the current, with no item
  vec2 uc = bil(uVel, ${COARSE}.0, pp).xy;
  float sp = length(uc);
  vec2 fd = uc / max(sp, 1e-3);
  float run = smoothstep(0.25, 0.7, sp);
  float pillow = 0.0;
  float lee = 0.0;
  for (int k = 1; k <= 6; k++) {
    float fk = float(k);
    if (k <= 3) pillow = max(pillow, step(uSea - 0.02, bedAt(pp + fd * 0.16 * fk).x) * (1.0 - 0.25 * (fk - 1.0)));
    lee = max(lee, step(uSea - 0.02, bedAt(pp - fd * 0.3 * fk).x) * (1.0 - (fk - 1.0) / 6.0));
  }
  vec3 wn3 = noised(pp * 3.2 - uc * uTime * 0.6);
  N = normalize(N + vec3(wn3.yz * 0.1 * lee * run, 0.0));
  S = max(S, run * max(pillow * 0.95, lee * 0.9 * smoothstep(0.05, 0.3, wn3.x + 0.15)));
  float breakup = carried(pp, bil(uVel, ${COARSE}.0, pp).xy, 6.0, 91.0) * 0.9 + 0.5;
  N = normalize(N + vec3(noised(pp * 4.5 - uc * uTime * 0.5).yz * 0.06 * clamp(S, 0.0, 1.0), 0.0)); // the white water's own fine relief, in the normal only
  float foam = smoothstep(0.1, 0.55, S * 1.3 + 0.35 * breakup - 0.35);
  // the wind: a micro layer of small ripples, stretched across the wind and carried along it (capillary ripples), stronger as the wind is
  float wk = clamp(uWind / 12.0, 0.0, 1.0);
  vec2 wd = normalize(uWindDir + vec2(1e-4, 0.0));
  vec2 wp = vec2(dot(pp, wd), dot(pp, vec2(-wd.y, wd.x)));
  vec3 w1 = noised(vec2(wp.x * 5.0 - uTime * (0.6 + 0.15 * uWind), wp.y * 12.0));
  vec3 w2 = noised(vec2(wp.x * 11.0 - uTime * (1.1 + 0.3 * uWind), wp.y * 26.0 + 4.0));
  vec2 wn = (w1.yz * vec2(5.0, 12.0) * 0.35 + w2.yz * vec2(11.0, 26.0) * 0.15) * (0.0035 + 0.035 * wk) * smoothstep(0.0, 1.0, wk * 6.0);
  N = normalize(N + vec3((wd * wn.x - vec2(-wd.y, wd.x) * wn.y), 0.0));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), smoothstep(40.0, 120.0, dist)));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.02);
  rl = normalize(rl);
  vec3 refl = world(P + N * 0.03, rl, 80.0);
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  vec3 cov;
  vec3 nb;
  float t2 = hitBed(P - N * 0.02, rf, 5.0, cov, nb);
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * max(t2, 0.0) * (16.0 / max(uVis, 0.2)));
  vec3 lightC = uLightCol * max(dot(N, normalize(uLightDir)), 0.0);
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
  vec3 c = mix(refr, refl, R * (1.0 - 0.9 * foam));
  vec3 hv = normalize(normalize(uLightDir) - rd);
  vec3 fc = vec3(0.93, 0.96, 1.0) * (1.1 * lightC + 0.3 * sky(N) + 0.04) * (0.8 + 0.35 * breakup) + uLightCol * 0.15 * pow(max(dot(N, hv), 0.0), 40.0); // white water: near white with a faint blue, the water's own diffuse and specular on the same normal
  c = mix(c, fc, foam * 0.92);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
