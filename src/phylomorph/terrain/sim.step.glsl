// One step of the water's surface: the shallow-water equations on a window of texels, staggered as Chentanez and Muller's large-water scheme is (2010, "Real-time simulation of large bodies of water with
// small scale details"; written here from its idea): the texel (i, j) holds the height eta of the water's surface above the sea at the cell's centre (the bed's own height where the cell is dry), the velocity u across
// the cell's east face and the velocity w across its north face (m/s, depth-averaged; w runs along the world's z). The water's depth is eta + d, d the ground's depth at the sea's level (sim.terrain.glsl:
// negative where the land stands above the sea). A step is two passes, as the scheme is forward-backward:
//   pass 0, the velocities: carried by themselves (semi-Lagrangian, with a MacCormack correction held between the neighbours' range, so an eddy stays sharp and cannot overshoot), pushed down the surface's slope
//     (gravity), slowed by the bed (Manning, rougher where the water is thin: a sheet over grass) and by a wall beside them, kept turning by vorticity confinement, and eased
//     where the flow converges (it breaks: a shock's viscosity and loss; no loss for a steep surface alone: a steady flood has one at its head, and a loss there heaps the water against the edge it comes in at). A face is open when the water on one side stands above the higher bed of the two (wetting and drying); else the water cannot cross it;
//   pass 1, the heights: from the divergence of the flow's depth times velocity, the depth taken upwind from the higher bed of the two (hydrostatic reconstruction), the outflow of a nearly dry cell clamped;
//   pass 2 starts the water: level, at the flow the river would nominally have.
// The window's edge: where the river's course comes in, a ghost cell beyond the edge brings the water in at the flow (uVin: the flow's volume a second over the cross-section of the edge cells, as the gauge
// on the bank reads it); anywhere else the water leaves freely (the ghost cell is a copy of the edge: nothing bounces back). No other water is made: no wind, no body force, no boils. Deterministic by
// construction: nothing is drawn at random; the same steps, the same water. The state's fourth value is the water's depth (the mesh reads it: where there is none the surface hangs under the land). Needs the frame block before it.
uniform highp sampler2D uS; // the last state: eta, u, w
uniform highp sampler2D uGround; // the ground: depth at sea level, the course's direction x, z (sim.terrain.glsl)
uniform ivec2 uShift; // the window's move since the last step, texels (pass 0)
uniform float uTexel, uDt; // a texel (m); a step (s)
uniform int uN, uPass; // texels a side; which pass
uniform float uSlope; // the river's own fall along its course (m per m): the window's ground is level at the sea, the river's long profile is not; the body force that keeps a flood running as it would
uniform float uStage, uC; // the river at the edge: its level above the sea (m) and the coefficient of its speed c h^(2/3) (sim.ts rating)
uniform float uVin; // the nominal speed of the inflow, m/s: the flow now (m3/s, with the surge) over the cross-section of the edge where the course comes in
out vec4 o;

const float G = 9.81, EPS = 0.01, THIN = 0.03, HMAX = 9.0, MANND = 0.022, MANNS = 0.06, VMAX = 14.0;

ivec2 clampT(ivec2 p) { return clamp(p, ivec2(0), ivec2(uN - 1)); }
vec4 T(ivec2 p) { return texelFetch(uGround, clampT(p), 0); }
bool inside(ivec2 q) { return all(greaterThanEqual(q, ivec2(0))) && all(lessThan(q, ivec2(uN))); }
// the water as the river nominally runs: at the course's direction and the nominal speed, slower where it is shallow; level
vec4 nominal(ivec2 p) {
  vec4 g = T(p);
  vec2 v = g.yz * min(uVin, 4.0) * smoothstep(0.05, 1.0, g.x);
  return vec4(max(0.0, -g.x), v, max(g.x, 0.0));
}
// the state as it was, in the window as it was (pass 0 reads it shifted); a cell the window has just taken in starts at the nominal flow
vec4 Sin(ivec2 p) {
  ivec2 q = p + uShift;
  if (!inside(q)) return nominal(p);
  vec4 s = texelFetch(uS, q, 0);
  float b = -T(p).x;
  if (abs(s.x - s.w - b) > 0.3) return nominal(p); // the ground under this water is not the ground it was made over (a finer level, a new land): the water here starts again, level
  s.x = b + s.w; // the surface is the bed's (as the ground is now) and the water's depth, which is what the state keeps
  return s;
}
// a ghost cell beyond the edge where the course comes in: the surface as the edge cell has it (never below the sea), the water arriving at the flow: its depth times its velocity is the nominal's, whatever
// the surface stands at (so the flow is the same through a flooded section as a still one). w < 0: this is no inflow.
vec4 inflow(ivec2 p) {
  ivec2 c = clampT(p), d = p - c;
  if (d == ivec2(0) || (d.x != 0 && d.y != 0)) return vec4(0.0, 0.0, 0.0, -1.0);
  vec4 g = T(c);
  float h = uStage + g.x;
  if (h > 0.02 && -dot(g.yz, vec2(d)) > 0.2) return vec4(uStage, min(uC * pow(h, 0.66667) * g.yz, vec2(VMAX)), 1.0);
  return vec4(0.0, 0.0, 0.0, -1.0);
}
vec4 S(ivec2 p) {
  if (inside(p)) return Sin(p);
  vec4 g = inflow(p);
  return g.w >= 0.0 ? vec4(g.xyz, max(g.x + T(p).x, 0.0)) : Sin(clampT(p));
}
float bed(ivec2 p) { return -T(p).x; }
float depth(ivec2 p) { return max(S(p).x - bed(p), 0.0); }
bool dry(ivec2 p) { return depth(p) < THIN; }

// the depth of the water that can cross the face between cells a and b: what stands above the higher bed of the two, on either side
vec2 faceDepths(ivec2 a, ivec2 b) {
  float zf = max(bed(a), bed(b));
  return vec2(max(S(a).x - zf, 0.0), max(S(b).x - zf, 0.0));
}

// a bilinear read of one component of the state at a position of the lattice of that component's samples; the least and greatest of the four come out (the MacCormack bound)
float bil(vec2 q, int comp, out float lo, out float hi) {
  vec2 b = floor(q), f = q - b;
  ivec2 i0 = ivec2(b);
  float a = S(i0)[comp], c = S(i0 + ivec2(1, 0))[comp], d = S(i0 + ivec2(0, 1))[comp], e = S(i0 + ivec2(1, 1))[comp];
  lo = min(min(a, c), min(d, e));
  hi = max(max(a, c), max(d, e));
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
// the curl of the flow at a cell's centre (1/s), from the faces' velocities about it
vec2 cellVel(ivec2 p) { return vec2(0.5 * (S(p - ivec2(1, 0)).y + S(p).y), 0.5 * (S(p - ivec2(0, 1)).z + S(p).z)); }
float omega(ivec2 p) { return (cellVel(p + ivec2(1, 0)).y - cellVel(p - ivec2(1, 0)).y - cellVel(p + ivec2(0, 1)).x + cellVel(p - ivec2(0, 1)).x) / (2.0 * uTexel); }
// positions are in texels from the window's corner: a cell's centre is at (i + 0.5, j + 0.5), its east face at (i + 1, j + 0.5), its north face at (i + 0.5, j + 1)
float bilU(vec2 pos, out float lo, out float hi) { return bil(pos - vec2(1.0, 0.5), 1, lo, hi); }
float bilW(vec2 pos, out float lo, out float hi) { return bil(pos - vec2(0.5, 1.0), 2, lo, hi); }
vec2 velAt(vec2 pos) { float a, b; return vec2(bilU(pos, a, b), bilW(pos, a, b)); }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 ex = ivec2(1, 0), ey = ivec2(0, 1);

  if (uPass == 2) { // the water starts level, at the nominal flow in the channel
    vec4 a = nominal(p);
    float fu = (T(p).x > 0.05 && T(p + ex).x > 0.05) ? 1.0 : 0.0, fw = (T(p).x > 0.05 && T(p + ey).x > 0.05) ? 1.0 : 0.0;
    o = vec4(a.x, 0.5 * (a.y + nominal(p + ex).y) * fu, 0.5 * (a.z + nominal(p + ey).z) * fw, max(a.x + T(p).x, 0.0));
    return;
  }

  if (uPass == 0) {
    vec4 s0 = S(p);
    float k = uDt / uTexel;
    float u = 0.0, w = 0.0;
    float cmp = max(-((S(p).y - S(p - ex).y) + (S(p).z - S(p - ey).z)) / uTexel - 1.2, 0.0); // how fast the flow converges here (1/s; only a real compression)
    float av = min(0.5, 16.0 * uDt * cmp);
    // vorticity confinement (Fedkiw et al.): the curl's strength is pushed back toward its own peaks, so an eddy keeps spinning and a shear layer rolls up
    vec2 fc = vec2(0.0);
    {
      float wc = omega(p), wxp = abs(omega(p + ex)), wxm = abs(omega(p - ex)), wyp = abs(omega(p + ey)), wym = abs(omega(p - ey));
      vec2 gr = 0.5 * vec2(wxp - wxm, wyp - wym);
      float gl = length(gr);
      if (gl > 1e-4) { vec2 Nn = gr / gl; fc = 6.0 * uTexel * wc * vec2(Nn.y, -Nn.x); }
    }
    vec2 uv4 = vec2(0.25 * (s0.z + S(p + ex).z + S(p - ey).z + S(p + ex - ey).z), 0.25 * (s0.y + S(p - ex).y + S(p + ey).y + S(p - ex + ey).y)); // the cross velocity at the east face, at the north face
    // the two faces of the cell, east (0) and north (1): the same law
    for (int f = 0; f < 2; f++) {
      ivec2 b = f == 0 ? p + ex : p + ey;
      ivec2 sd = f == 0 ? ey : ex; // along the face
      vec2 hd = faceDepths(p, b);
      float hf = max(hd.x, hd.y);
      float v = 0.0;
      if (hf > EPS) {
        vec2 vel = f == 0 ? vec2(s0.y, uv4.x) : vec2(uv4.y, s0.z);
        vec2 pos = f == 0 ? vec2(p) + vec2(1.0, 0.5) : vec2(p) + vec2(0.5, 1.0);
        float own = f == 0 ? s0.y : s0.z;
        float lo, hi, lo2, hi2, a, c;
        // carried by the flow there, corrected by going forward and back (MacCormack), held to what the four it came from allow
        vec2 x2 = pos + vel * k;
        if (f == 0) { a = bilU(pos - vel * k, lo, hi); c = bilU(x2 - velAt(x2) * k, lo2, hi2); }
        else { a = bilW(pos - vel * k, lo, hi); c = bilW(x2 - velAt(x2) * k, lo2, hi2); }
        v = clamp(a + 0.5 * (own - c), lo, hi);
        // gravity: down the surface's slope
        v -= uDt * G * (S(b).x - s0.x) / uTexel;
        v += uDt * (f == 0 ? fc.x : fc.y) * smoothstep(0.1, 0.5, hf);
        vec2 cd = 0.5 * (T(p).yz + T(b).yz);
        v += uDt * G * uSlope * (f == 0 ? cd.x : cd.y) * smoothstep(0.1, 0.5, hf);
        // the bed (Manning: rougher where the water is thin, a sheet over grass) and a wall's side (the flow slows beside it, which is the shear that sheds its eddies)
        float hm = max(0.5 * (hd.x + hd.y), 0.05);
        float n = mix(MANNS, MANND, smoothstep(0.1, 0.7, hm));
        vec2 vv = f == 0 ? vec2(v, uv4.x) : vec2(uv4.y, v);
        v /= 1.0 + uDt * G * n * n * length(vv) / pow(hm, 1.3333);
        float side = (dry(p + sd) ? 1.0 : 0.0) + (dry(p - sd) ? 1.0 : 0.0) + (dry(b + sd) ? 1.0 : 0.0) + (dry(b - sd) ? 1.0 : 0.0);
        v *= exp(-uDt * (0.01 + 0.1 * side));
        // a shock: where the flow converges the water is smoothed over a few texels (von Neumann and Richtmyer's artificial viscosity, nu = texel^2 |div|), so a hydraulic jump stands as a smooth front
        // and not a one-texel cliff; nothing where the flow spreads. And the breaking loss: a compressing front sheds its energy
        float mid = f == 0 ? S(p + ex).y + S(p - ex).y + S(p + ey).y + S(p - ey).y : S(p + ex).z + S(p - ex).z + S(p + ey).z + S(p - ey).z;
        v += av * (0.25 * mid - own);
        v /= 1.0 + uDt * 1.5 * cmp;
        float cap = min(3.0 * sqrt(G * hf) + 0.3, VMAX); // a front over dry ground runs at about twice the wave speed at most
        v = clamp(v, -cap, cap);
      }
      // the window's edge where the river comes in: the water arrives at the flow (the ghost cell's velocity)
      // and where it does not, the water leaves as the water beside the edge goes (never back in): the edge is open, a zero gradient of the velocity as of the surface
      if (f == 0 && p.x == uN - 1) { vec4 g = inflow(p + ex); v = g.w >= 0.0 ? g.y : (hf > EPS ? max(S(p - ex).y, 0.0) : 0.0); }
      if (f == 1 && p.y == uN - 1) { vec4 g = inflow(p + ey); v = g.w >= 0.0 ? g.z : (hf > EPS ? max(S(p - ey).z, 0.0) : 0.0); }
      if (f == 0) u = v; else w = v;
    }
    o = vec4(s0.x, u, w, s0.w);
    return;
  }

  // pass 1: the heights, from the velocities pass 0 made
  vec4 s = texelFetch(uS, p, 0);
  float bC = bed(p);
  ivec2 pw = p - ex, ps = p - ey;
  float uE = s.y, wN = s.z;
  float uW = inside(pw) ? texelFetch(uS, pw, 0).y : (inflow(pw).w >= 0.0 ? S(pw).y : min(S(pw).y, 0.0));
  float wS = inside(ps) ? texelFetch(uS, ps, 0).z : (inflow(ps).w >= 0.0 ? S(ps).z : min(S(ps).z, 0.0));
  // a face's flux: the flow's velocity times the water's depth above the higher bed, taken upwind
  vec2 hE = faceDepths(p, p + ex), hW = faceDepths(pw, p), hN = faceDepths(p, p + ey), hS = faceDepths(ps, p);
  float FE = uE * (uE > 0.0 ? hE.x : hE.y);
  float FW = uW * (uW > 0.0 ? hW.x : hW.y);
  float FN = wN * (wN > 0.0 ? hN.x : hN.y);
  float FS = wS * (wS > 0.0 ? hS.x : hS.y);
  float dC = s.w;
  float k = uDt / uTexel;
  float out_ = max(FE, 0.0) + max(-FW, 0.0) + max(FN, 0.0) + max(-FS, 0.0); // the outflow, which cannot take more than the cell holds
  float scale = out_ > 0.0 ? min(1.0, dC * uTexel / (out_ * uDt + 1e-6)) : 1.0;
  float net = (FE - FW + FN - FS);
  float d = dC - k * (net < 0.0 ? net : net * scale);
  // the same smoothing on the surface where the flow converges (the jump's front spreads over a few texels)
  float cmp = max(-((uE - uW) + (wN - wS)) / uTexel - 1.2, 0.0);
  float av = min(0.6, 24.0 * uDt * cmp);
  float hs = max(S(p + ex).x - bC, 0.0) + max(S(p - ex).x - bC, 0.0) + max(S(p + ey).x - bC, 0.0) + max(S(p - ey).x - bC, 0.0);
  d += av * (0.25 * hs - dC) * smoothstep(0.0, 0.2, dC);
  d = clamp(d, 0.0, HMAX);
  o = vec4(bC + d, s.y, s.z, d);
}
