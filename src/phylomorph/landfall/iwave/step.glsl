// The near water's step: iWave (Tessendorf 2004) rewritten for Landfall. A height field eta, kept with the one before it (Verlet): eta'' = -(g/dx) D (K * eta), where K is the |k| operator as two Gaussians (the fit of
// water/kernel.ts, scripts/fit-kernel.ts), each separable: pass 0 blurs along x, pass 1 along y and takes the step. Land (the ground above the sea) is a wall: the height there is held at 0. The rapids stir, the calm damps,
// a rock sheds rings. Needs nothing of the frame. Departures from the paper are listed in meta/papers.md.
uniform sampler2D uS; // eta now, eta a step ago
uniform sampler2D uB; // pass 1: the horizontal blurs, one Gaussian each in R and G
uniform sampler2D uG; // the ground: depth at the sea's level (negative: land above it), the course's direction x, z
uniform int uPass, uN;
uniform float uDt, uT, uTexel;
uniform vec2 uWin; // the window's corner, metres
uniform vec3 uRap[4]; // rapids: x, z, radius
uniform vec3 uCalm[4];
uniform int uNRap, uNCalm;
out vec4 o;

const int R = 9;
const vec2 SIG = vec2(0.818, 2.671);
const vec2 B = vec2(-0.82036, 0.81869);
const float G = 9.81;

ivec2 cl(ivec2 p) { return clamp(p, ivec2(0), ivec2(uN - 1)); }
float eta(ivec2 p) { return texelFetch(uS, cl(p), 0).r; }
bool land(ivec2 p) { return texelFetch(uG, cl(p), 0).r <= 0.0; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (uPass == 0) { // along x
    vec2 a = vec2(0.0), w = vec2(0.0);
    for (int i = -R; i <= R; i++) {
      vec2 k = exp(-float(i * i) / (2.0 * SIG * SIG));
      a += k * eta(p + ivec2(i, 0));
      w += k;
    }
    o = vec4(a / w, 0.0, 0.0);
    return;
  }
  vec4 s = texelFetch(uS, p, 0);
  float h = s.r, hp = s.g;
  vec4 g = texelFetch(uG, p, 0);
  if (g.r <= 0.0) { o = vec4(0.0); return; } // land: a wall
  vec2 b = vec2(0.0), w = vec2(0.0);
  for (int j = -R; j <= R; j++) {
    vec2 k = exp(-float(j * j) / (2.0 * SIG * SIG));
    b += k * texelFetch(uB, cl(p + ivec2(0, j)), 0).rg;
    w += k;
  }
  b /= w;
  float K = B.x * (h - b.x) + B.y * (h - b.y);
  float D = clamp(g.r / 1.2, 0.15, 1.0); // shallow water is slower
  vec2 xz = uWin + (vec2(p) + 0.5) * uTexel;
  float damp = 0.012;
  vec2 edge = min(vec2(p), vec2(uN - 1) - vec2(p));
  damp += 0.35 * smoothstep(20.0, 0.0, min(edge.x, edge.y)); // a sponge at the window's edge: waves leave
  damp += 0.4 * smoothstep(0.5, 0.0, g.r); // and in the shallows at the bank
  float stir = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uNRap) break;
    float k = smoothstep(uRap[i].z, 0.4 * uRap[i].z, distance(xz, uRap[i].xy));
    vec2 cell = floor(xz / 1.5);
    float ph = hash(cell) * 6.2832;
    stir += k * (sin(uT * (5.0 + 4.0 * hash(cell + 3.0)) + ph) + 0.6 * sin(uT * 9.0 + 3.0 * ph));
  }
  for (int i = 0; i < 4; i++) {
    if (i >= uNCalm) break;
    damp += 0.6 * smoothstep(uCalm[i].z, 0.4 * uCalm[i].z, distance(xz, uCalm[i].xy));
  }
  // a rock in the water sheds rings: a wet cell beside land is pushed in pulses, in step round one rock (the pulse's rate is the block's)
  float shed = 0.0;
  if (land(p + ivec2(1, 0)) || land(p - ivec2(1, 0)) || land(p + ivec2(0, 1)) || land(p - ivec2(0, 1))) {
    vec2 blk = floor(xz / 7.0);
    float f = 0.45 + 0.3 * hash(blk);
    float c = max(sin(6.2832 * f * uT + 6.0 * hash(blk + 5.0)), 0.0);
    shed = c * c * c;
  }
  float hn = h + (1.0 - damp) * (h - hp) - uDt * uDt * (G / uTexel) * D * K;
  hn += uDt * uDt * (60.0 * stir + 420.0 * shed);
  o = vec4(clamp(hn, -1.5, 1.5), h, 0.0, 0.0);
}
