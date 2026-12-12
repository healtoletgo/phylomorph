// The shallow-water scheme of the water study, in GLSL, from the equations of
//   A. Kurganov and G. Petrova, "A second-order well-balanced positivity preserving central-upwind scheme for the
//   Saint-Venant system", Commun. Math. Sci. 5 (2007) 133-160,
// as laid out for the GPU by A. R. Brodtkorb, M. L. Saetra and T. R. Hagen ("GPU programming strategies and trends in GPU
// computing" and their shallow-water papers). Written from the equations, not from their code.
//
// State per cell (h, hu, hv); the bed B is on cell corners (bilinear), so the face values are the means of two corners and the
// cell value the mean of four. Water level w = h + B is reconstructed piecewise linearly with a minmod limiter (theta 1.3),
// with the paper's correction where it would dip below the bed (positivity); the fluxes are central-upwind (one-sided
// local speeds); the bed slope source is -g h dB/dx with the cell's own h, which makes still water stay still on any bed.
// Velocities are desingularised, u = sqrt2 h hu / sqrt(h^4 + max(h^4, eps)). Time: Heun's RK2. Manning friction is applied
// afterwards, implicitly. Walls on the sides (mirror), free outflow at the end, an inflow of discharge at the start.

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uS;
uniform sampler2D uB;
uniform ivec2 uN;
uniform float uDx;
uniform float uDt;
uniform float uQ;
const float G = 9.81;
const float EPS4 = 8.1e-7;
const float HDRY = 1.0e-3;
const float THETA = 1.3;
const float SLOPE = 0.005;
out vec4 o;
`;

const COMMON = `
vec4 corner(ivec2 k) {
  if (k.x < 0) k.x = -k.x; else if (k.x > uN.x) k.x = 2 * uN.x - k.x;
  if (k.y < 0) k.y = -k.y; else if (k.y > uN.y) k.y = 2 * uN.y - k.y;
  return texelFetch(uB, k, 0);
}
float cellB(ivec2 c) {
  return 0.25 * (corner(c).x + corner(c + ivec2(1, 0)).x + corner(c + ivec2(0, 1)).x + corner(c + ivec2(1, 1)).x);
}
float kf(float h) { float h4 = h * h * h * h; return 1.41421356 * h / sqrt(h4 + max(h4, EPS4)); }

float gSum = 1.0;
float weight(int j) {
  float h = texelFetch(uS, ivec2(0, j), 0).x;
  return pow(h + 0.02 * texelFetch(uB, ivec2(0, j), 0).z, 1.6666667);
}
float sumWeights() { float s = 0.0; for (int j = 0; j < uN.y; j++) s += weight(j); return max(s, 1.0e-9); }

// a cell's (h, hu, hv), with the ghost cells: mirror at the side walls, the free end mirrors the last cells (bed and water, momentum kept), and the start
// is the inflow: the discharge uQ shared by Manning's depth^(5/3), at a depth no less than the normal depth of its share
vec3 cellState(ivec2 c) {
  float fy = 1.0;
  if (c.y < 0) { c.y = -1 - c.y; fy = -1.0; } else if (c.y >= uN.y) { c.y = 2 * uN.y - 1 - c.y; fy = -1.0; }
  bool past = c.x >= uN.x;
  if (past) c.x = 2 * uN.x - 1 - c.x;
  if (c.x < 0) {
    float qm = uQ * weight(c.y) / gSum / uDx;
    float h0 = texelFetch(uS, ivec2(0, c.y), 0).x;
    float hn = qm > 1.0e-6 ? pow(qm * 0.03 / sqrt(SLOPE), 0.6) : 0.0;
    return vec3(max(h0, hn), qm, 0.0);
  }
  vec4 s = texelFetch(uS, c, 0);
  if (past) s.y = max(s.y, 0.0); // the free end lets water leave, not come in
  return vec3(s.x, s.y, s.z * fy);
}

float mm(float a, float b, float c) {
  if (a > 0.0 && b > 0.0 && c > 0.0) return min(min(a, b), c);
  if (a < 0.0 && b < 0.0 && c < 0.0) return max(max(a, b), c);
  return 0.0;
}
vec3 mm3(vec3 a, vec3 b, vec3 c) { return vec3(mm(a.x, b.x, c.x), mm(a.y, b.y, c.y), mm(a.z, b.z, c.z)); }

// the reconstruction in cell c along d: (h, u, v) at its low and high faces and the bed there
void recon(ivec2 c, ivec2 d, out vec3 lo, out vec3 hi, out float Blo, out float Bhi) {
  ivec2 p = ivec2(d.y, d.x);
  Blo = 0.5 * (corner(c).x + corner(c + p).x);
  Bhi = 0.5 * (corner(c + d).x + corner(c + d + p).x);
  vec3 sm = cellState(c - d), s0 = cellState(c), sp = cellState(c + d);
  vec3 um = vec3(sm.x + cellB(c - d), sm.yz);
  vec3 u0 = vec3(s0.x + cellB(c), s0.yz);
  vec3 up = vec3(sp.x + cellB(c + d), sp.yz);
  vec3 s = mm3(THETA * (u0 - um), 0.5 * (up - um), THETA * (up - u0));
  vec3 uE = u0 + 0.5 * s, uW = u0 - 0.5 * s;
  if (uE.x < Bhi) { uE.x = Bhi; uW.x = 2.0 * u0.x - Bhi; }
  else if (uW.x < Blo) { uW.x = Blo; uE.x = 2.0 * u0.x - Blo; }
  // face values as (h, desingularised velocity): the momentum at a face is h times that, so a face with no water carries none
  float hl = max(uW.x - Blo, 0.0), hh = max(uE.x - Bhi, 0.0);
  lo = vec3(hl, uW.yz * kf(hl));
  hi = vec3(hh, uE.yz * kf(hh));
}

// central-upwind flux through a face with normal d, from the states (h, u, v) left (L) and right (R) of it
vec3 kp(vec3 L, vec3 R, ivec2 d) {
  vec2 df = vec2(d);
  vec2 vL = L.yz, vR = R.yz;
  float unL = dot(vL, df), unR = dot(vR, df);
  float cL = sqrt(G * L.x), cR = sqrt(G * R.x);
  float ap = max(max(unL + cL, unR + cR), 0.0), am = min(min(unL - cL, unR - cR), 0.0);
  if (ap - am < 1.0e-6) return vec3(0.0);
  vec2 qL = L.x * vL, qR = R.x * vR;
  vec3 FL = vec3(L.x * unL, qL * unL + df * (0.5 * G * L.x * L.x));
  vec3 FR = vec3(R.x * unR, qR * unR + df * (0.5 * G * R.x * R.x));
  vec3 dU = vec3(R.x - L.x, qR - qL);
  return (ap * FL - am * FR) / (ap - am) + (ap * am / (ap - am)) * dU;
}

// dU/dt of cell c
vec3 rhs(ivec2 c) {
  vec3 loC, hiC, loM, hiM, loP, hiP;
  float b0, b1, b2, b3;
  ivec2 ex = ivec2(1, 0), ey = ivec2(0, 1);
  vec3 fx, fy;
  float bxl, bxh, byl, byh;
  recon(c - ex, ex, loM, hiM, b0, b1);
  recon(c, ex, loC, hiC, bxl, bxh);
  recon(c + ex, ex, loP, hiP, b2, b3);
  fx = kp(hiC, loP, ex) - kp(hiM, loC, ex);
  recon(c - ey, ey, loM, hiM, b0, b1);
  recon(c, ey, loC, hiC, byl, byh);
  recon(c + ey, ey, loP, hiP, b2, b3);
  fy = kp(hiC, loP, ey) - kp(hiM, loC, ey);
  float h = cellState(c).x;
  vec3 src = vec3(0.0, -G * h * (bxh - bxl) / uDx, -G * h * (byh - byl) / uDx);
  return -(fx + fy) / uDx + src;
}
`;

const MAIN1 = `
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (c.x < 2) gSum = sumWeights();
  vec3 s = texelFetch(uS, c, 0).xyz;
  vec3 n = s + uDt * rhs(c);
  n.x = max(n.x, 0.0);
  o = vec4(n, 0.0);
}
`;

const MAIN2 = `
uniform sampler2D uS0;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  if (c.x < 2) gSum = sumWeights();
  vec3 s1 = texelFetch(uS, c, 0).xyz;
  vec3 s0 = texelFetch(uS0, c, 0).xyz;
  vec3 n = 0.5 * (s0 + s1 + uDt * rhs(c));
  n.x = max(n.x, 0.0);
  if (n.x < HDRY) {
    n.yz = vec2(0.0);
  } else {
    vec2 v = n.yz * kf(n.x);
    float nm = 0.25 * (corner(c).y + corner(c + ivec2(1, 0)).y + corner(c + ivec2(0, 1)).y + corner(c + ivec2(1, 1)).y);
    float f = 1.0 + uDt * G * nm * nm * length(v) / pow(max(n.x, 0.05), 1.3333333);
    n.yz /= f;
    float sp = length(n.yz) / n.x;
    if (sp > 40.0) n.yz *= 40.0 / sp;
  }
  o = vec4(n, 0.0);
}
`;

export const FS_STAGE1 = HEAD + COMMON + MAIN1;
export const FS_STAGE2 = HEAD + COMMON + MAIN2;

// the diagnostics: per block of 8 x 8 the greatest wave speed |u|+c, the greatest speed, the wet cells
export const FS_REDUCE = `${HEAD}${COMMON}
uniform sampler2D uR;
uniform ivec2 uSrc;
uniform int uFirst;
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * 8;
  vec4 r = vec4(0.0);
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
    ivec2 c = b + ivec2(i, j);
    if (c.x >= uSrc.x || c.y >= uSrc.y) continue;
    if (uFirst == 1) {
      vec3 s = texelFetch(uS, c, 0).xyz;
      vec2 v = s.yz * kf(s.x);
      r.x = max(r.x, max(abs(v.x), abs(v.y)) + sqrt(G * s.x));
      r.y = max(r.y, length(v));
      r.z += s.x > 0.02 ? 1.0 : 0.0;
      r.w += s.x;
    } else {
      vec4 t = texelFetch(uR, c, 0);
      r = vec4(max(r.x, t.x), max(r.y, t.y), r.z + t.z, r.w + t.w);
    }
  }
  o = r;
}
`;

// the water surface on cell corners: level, depth, velocity (from the wet cells around the corner)
export const FS_SURFACE = `${HEAD}${COMMON}
void main() {
  ivec2 k = ivec2(gl_FragCoord.xy);
  float B = texelFetch(uB, k, 0).x;
  float ws = 0.0, n = 0.0; vec2 v = vec2(0.0);
  for (int j = -1; j <= 0; j++) for (int i = -1; i <= 0; i++) {
    ivec2 c = k + ivec2(i, j);
    if (c.x < 0 || c.y < 0 || c.x >= uN.x || c.y >= uN.y) continue;
    vec3 s = texelFetch(uS, c, 0).xyz;
    if (s.x < 0.01) continue;
    ws += s.x + cellB(c); n += 1.0; v += s.yz * kf(s.x);
  }
  if (n < 0.5) { o = vec4(B, 0.0, 0.0, 0.0); return; }
  float L = ws / n;
  o = vec4(max(L, B), max(L - B, 0.0), v / n);
}
`;

export const VS_FULL = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
