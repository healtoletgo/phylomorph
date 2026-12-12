// The pool's shaders. FS_STEP is the wave field: iWave (Tessendorf 2004, written from the paper), a dispersive height field whose vertical-derivative
// operator |k| is a small kernel convolved on the GPU: h'' = -(g/dx) D(depth) (K * h), by Verlet. D is the depth's factor in the dispersion
// (omega^2 = g k tanh(k d)), so a wave slows over a shallow bed (refracts, shoals); a land texel gives back the share of the wave its material reflects.
// FS_SKY and FS_WATER draw the world: sky, the land as a height field raymarched from the compiled bed, and the water over it (reflection, Fresnel,
// the bed seen through it, as part one's water did).
import { SKY_LIB } from './water-glsl.ts';

export const GRID = 400; // wave texels a side
export const DOMAIN = 20; // metres a side
export const KR = 6; // the kernel's radius, texels
export const COARSE = 100; // the current's grid

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float DOM = ${DOMAIN}.0;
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
uniform vec4 uGenA[4]; // x, y (m), angle (rad), length (m; 0 a point)
uniform vec4 uGenB[4]; // period (s), height (m)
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
  float damp = uDt * (0.06 + 7.0 * shallow + 3.0 * w.z * smoothstep(0.4, 0.0, d));
  float hn = hc + (1.0 - damp) * (hc - hp) - uDt * uDt * (9.81 / dx) * D * conv;
  if (uCurrent > 0.5 && d > 0.03) {
    vec2 gb = vec2(
      texelFetch(uBed, clamp(ip + ivec2(1, 0), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(1, 0), 0, m), 0).x,
      texelFetch(uBed, clamp(ip + ivec2(0, 1), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(0, 1), 0, m), 0).x) / (2.0 * dx);
    hn += uDt * uDt * uPump * (-dot(u, gb)); // the current over a rising bed lifts the surface (u . grad bed)
  }
  for (int g = 0; g < 4; g++) {
    if (g >= uNGen) break;
    vec4 a = uGenA[g];
    vec4 b = uGenB[g];
    vec2 r = p - a.xy;
    vec2 dir = vec2(cos(a.z), sin(a.z));
    float env;
    if (a.w > 0.0) { // a line, along the angle
      float al = dot(r, dir) / (0.5 * a.w);
      float cr = dot(r, vec2(-dir.y, dir.x));
      env = exp(-pow(al, 6.0)) * exp(-cr * cr / (2.0 * 0.12 * 0.12));
    } else {
      env = exp(-dot(r, r) / (2.0 * 0.16 * 0.16));
    }
    float ramp = smoothstep(0.0, 2.0, uTime);
    float v = b.y * ramp * sin(2.0 * PI * uTime / b.x);
    hn = mix(hn, v, env);
  }
  o = vec4(hn, st.x, 0.0, 1.0);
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
  o = vec4(a.x, a.y, 0.0, 1.0);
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
  float pt = 0.0;
  for (int i = 0; i < 220; i++) {
    vec3 p = ro + rd * t;
    if (t > tmax || (p.z > 1.65 && rd.z > 0.0)) return -1.0;
    vec4 b = bedAt(p.xy);
    float g = p.z - b.x;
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
      float e = 0.05;
      n = normalize(vec3(bedAt(q.xy - vec2(e, 0.0)).x - bedAt(q.xy + vec2(e, 0.0)).x, bedAt(q.xy - vec2(0.0, e)).x - bedAt(q.xy + vec2(0.0, e)).x, 2.0 * e));
      return hi;
    }
    pt = t;
    t += max(0.035, min(0.5 * g, 0.4));
  }
  return -1.0;
}
vec3 shadeLand(vec3 p, vec3 cov, vec3 n) {
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  vec3 alb = soil * uColours[0] + cov.x * uColours[1] + cov.y * uColours[2] + cov.z * uColours[3];
  alb *= 0.8 + 0.4 * (0.5 + 0.5 * noised(p.xy * 6.0).x);
  alb = pow(alb, vec3(0.8)) * 1.7; // the terrain's linear albedos are dark; a lab wants to see them
  float lit = 0.25 + 0.75 * max(dot(n, normalize(SUN)), 0.0);
  vec3 c = alb * (lit * vec3(1.0, 0.97, 0.93) + 0.35 * sky(n));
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

export const VS_WATER = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uState;
uniform sampler2D uBed;
uniform float uSea;
uniform float uGain;
uniform vec4 uMesh; // cell (m), columns
out vec3 vP;
${BIL}
void main() {
  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.y);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = (vec2(float(ix), float(iy)) + corner) * uMesh.x;
  float h = bil(uState, GRID, p).x;
  float d = max(uSea - bil(uBed, GRID, p).x, 0.08);
  h *= uGain * clamp(pow(0.5 / d, 0.25), 1.0, 2.0); // Green's law: a wave grows as the water shoals
  vP = vec3(p, uSea + h);
  gl_Position = uVP * vec4(vP, 1.0);
}`;

export const FS_WATER = `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform float uGain;
out vec4 o;
${WORLD}
void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  vec2 pp = P.xy;
  if (uSea - bedAt(pp).x < 0.004) discard; // land
  float e = 0.06;
  float hx = (bil(uState, GRID, pp + vec2(e, 0.0)).x - bil(uState, GRID, pp - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (bil(uState, GRID, pp + vec2(0.0, e)).x - bil(uState, GRID, pp - vec2(0.0, e)).x) / (2.0 * e);
  vec3 N = normalize(vec3(-hx * uGain * 1.4, -hy * uGain * 1.4, 1.0));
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
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * max(t2, 0.0));
  vec3 deep = vec3(0.004, 0.028, 0.034);
  vec3 refr;
  if (t2 < 0.0) {
    refr = deep;
  } else {
    vec3 bedc = shadeLand(P + rf * t2, cov, nb);
    refr = bedc * 1.5 * absorb + deep * (1.0 - absorb) * 1.6;
  }
  vec3 c = mix(refr, refl, clamp(fres * 1.15 + 0.03, 0.0, 1.0));
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
