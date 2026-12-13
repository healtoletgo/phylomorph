// The one water's step: the pipe model (virtual pipes: Mei, Decaudin and Hu 2007) on a log-polar grid about the eye, 512 columns round by 256 rows out, from rMin to the horizon.
// A cell holds the water's depth; each face between two cells holds a flux (m3/s: the pipe's flow). A face's flux is pushed by the difference of the two surfaces (bed + depth) over the sill between the beds,
// across the face's width, over the distance between the cell centres (a row's width round is r dtheta, out r d(ln r)); the Manning friction of a river bed slows it. A cell is never drained of more than it has
// (the outflows are scaled together), so the shore is stable. The depth under the flux's sill is capped by the step's limit (a cell's c dt under its size), so one global step serves the finest cell.
// Passes: 0 the new fluxes (to F); 1 the depth and the limited fluxes (to the next state), with the sources: the river's inflow, the rapids' stir, the calm, the swell at the horizon; 2 the state the water's surface reads (to O);
// 3 the state at rest (depth = level - bed, no flux). Words: `level` is the rest surface, `depth` and `velocity` are the state.
uniform sampler2D uS; // depth, flux across the +column face, flux across the +row face
uniform sampler2D uF; // pass 1, 2: the fluxes of pass 0
uniform sampler2D uG; // bed, level (world heights), the sea's height
uniform int uPass;
uniform vec4 uP; // rMin, d(ln r), d(theta), dt
uniform vec4 uT; // time (s), unused, swell amplitude (m), swell angular speed
uniform vec4 uI; // the inflow's column, row, volume rate (m3/s), swell's wavenumber
uniform vec4 uW; // the swell's direction x, z; horizon radius; unused
uniform vec2 uOrg;
uniform vec3 uRap[4];
uniform vec3 uCalm[4];
uniform ivec2 uNs; // rapids, calm
out vec4 o;

const int NI = 512, NJ = 256;
const float G = 9.81;
const float MANNING2 = 0.04 * 0.04;

ivec2 wrap(ivec2 p) { return ivec2(p.x - NI * int(floor(float(p.x) / float(NI))), clamp(p.y, 0, NJ - 1)); }
vec4 S(ivec2 p) { return texelFetch(uS, wrap(p), 0); }
vec4 F(ivec2 p) { return texelFetch(uF, wrap(p), 0); }
vec4 Gd(ivec2 p) { return texelFetch(uG, wrap(p), 0); }
float rEdge(int j) { return uP.x * exp(float(j) * uP.y); }
float rCell(int j) { return uP.x * exp((float(j) + 0.5) * uP.y); }
float area(int j) { float a = rEdge(j), b = rEdge(j + 1); return 0.5 * uP.z * (b * b - a * a); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 world(ivec2 c) { float r = rCell(c.y), a = (float(c.x) + 0.5) * uP.z; return uOrg + r * vec2(cos(a), sin(a)); }
// the depth over the sill under which a face's flux is driven, capped so that (c dt) stays under the cell's size
float dcap(int j) { float r = rCell(j); float ax = 1.0 / (r * uP.z), ar = 1.0 / (r * uP.y); return 0.5 / (G * uP.w * uP.w * (ax * ax + ar * ar)); }
float swell(ivec2 c) {
  float a = (float(c.x) + 0.5) * uP.z;
  float ph = uT.w * uT.x - uI.w * uW.z * dot(vec2(cos(a), sin(a)), uW.xy);
  return uT.z * sin(ph);
}
float flux(ivec2 c, ivec2 n, float old, float width, float dist) {
  float dc = S(c).x, dn = S(n).x;
  vec2 gc = Gd(c).xy, gn = Gd(n).xy;
  float ec = gc.x + dc, en = gn.x + dn;
  float dface = clamp(max(ec, en) - max(gc.x, gn.x), 0.0, dcap(c.y));
  if (dface <= 0.0) return 0.0;
  float f = old + uP.w * G * width * dface * (ec - en) / dist;
  float v = f / (width * max(dface, 0.02));
  float cf = 1.0 + uP.w * (G * MANNING2 * abs(v) / pow(max(dface, 0.05), 4.0 / 3.0) + 0.02);
  return f / cf;
}
// the share of its outflows that a cell may send: all it has over the step
float K(ivec2 c) {
  float d = S(c).x;
  float e = F(c).x, w = F(c - ivec2(1, 0)).x;
  float n = c.y == NJ - 1 ? 0.0 : F(c).y, s = c.y == 0 ? 0.0 : F(c - ivec2(0, 1)).y;
  float out_ = max(e, 0.0) + max(-w, 0.0) + max(n, 0.0) + max(-s, 0.0);
  return out_ * uP.w > d * area(c.y) ? d * area(c.y) / (out_ * uP.w) : 1.0;
}
float limited(float f, ivec2 a, ivec2 b) { return f > 0.0 ? f * K(a) : f * K(b); }

void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  int j = c.y;
  vec4 s = S(c);
  if (uPass == 3) { o = vec4(max(Gd(c).y - Gd(c).x, 0.0), 0.0, 0.0, 1.0); return; }
  if (uPass == 0) {
    float r = rCell(j);
    float fe = flux(c, c + ivec2(1, 0), s.y, rEdge(j + 1) - rEdge(j), r * uP.z);
    float fn = j == NJ - 1 ? 0.0 : flux(c, c + ivec2(0, 1), s.z, rEdge(j + 1) * uP.z, rCell(j + 1) - r);
    // the calm damps
    vec2 xz = world(c);
    for (int i = 0; i < 4; i++) {
      if (i >= uNs.y) break;
      float k = smoothstep(uCalm[i].z, 0.4 * uCalm[i].z, distance(xz, uCalm[i].xy));
      fe /= 1.0 + 40.0 * uP.w * k;
      fn /= 1.0 + 40.0 * uP.w * k;
    }
    o = vec4(fe, fn, 0.0, 1.0);
    return;
  }
  ivec2 cw = c - ivec2(1, 0), cs = c - ivec2(0, 1), ce = c + ivec2(1, 0), cn = c + ivec2(0, 1);
  float fe = limited(F(c).x, c, ce);
  float fw = limited(F(cw).x, cw, c);
  float fn = j == NJ - 1 ? 0.0 : limited(F(c).y, c, cn);
  float fs = j == 0 ? 0.0 : limited(F(cs).y, cs, c);
  float A = area(j);
  vec3 g = Gd(c).xyz;
  if (uPass == 1) {
    float d = s.x - uP.w * (fe - fw + fn - fs) / A;
    if (c == ivec2(int(uI.x), int(uI.y))) d += uP.w * uI.z / A; // the river's head
    vec2 xz = world(c);
    float stir = 0.0;
    for (int i = 0; i < 4; i++) {
      if (i >= uNs.x) break;
      float k = smoothstep(uRap[i].z, 0.4 * uRap[i].z, distance(xz, uRap[i].xy));
      vec2 cell = floor(xz / 1.5);
      float ph = hash(cell) * 6.2832;
      stir += k * (sin(uT.x * (5.0 + 4.0 * hash(cell + 3.0)) + ph) + 0.6 * sin(uT.x * 9.0 + 3.0 * ph));
    }
    d += uP.w * 0.3 * stir;
    // what the baked level keeps: the river stands near its level, the sea very nearly at its own (the water is not lost or gained by the step's drift)
    float rest = max(g.y - g.x, 0.0);
    d += uP.w * (g.y - g.z > 0.05 ? 0.05 : 0.003) * (rest - d);
    d = max(d, 0.0);
    if (j == NJ - 1) d = max(g.z + swell(c) - g.x, 0.0); // the horizon: the sea at its level with the swell driven
    o = vec4(d, fe, fn, 1.0);
    return;
  }
  // pass 2: the surface's state, in the world's frame: height above the sea, velocity x, z, depth
  float d = s.x;
  float eta = d > 0.02 ? g.x + d - g.z : g.y - g.z;
  float r = rCell(j);
  float a = (float(c.x) + 0.5) * uP.z;
  float dd = max(d, 0.05);
  float vt = 0.5 * (s.y + S(cw).y) / ((rEdge(j + 1) - rEdge(j)) * dd);
  float vr = 0.5 * (s.z + (j == 0 ? 0.0 : S(cs).z)) / (0.5 * (rEdge(j + 1) + rEdge(j)) * uP.z * dd);
  if (d < 0.02) { vt = 0.0; vr = 0.0; }
  vec2 v = vr * vec2(cos(a), sin(a)) + vt * vec2(-sin(a), cos(a));
  o = vec4(eta, v, d);
}
