// One step of the water's surface: the shallow-water equations on a window of texels, staggered as Chentanez and Muller's large-water scheme is (2010, "Real-time simulation of large bodies of water with
// small scale details"; written here from its idea): the texel (i, j) holds the height h of the water's surface above the sea at the cell's centre, the velocity u across the cell's east face and the velocity w
// across its north face (m/s, depth-averaged; w runs along the world's z). A step is two passes, as the scheme is forward-backward:
//   pass 0, the velocities: carried by themselves (semi-Lagrangian, with a MacCormack correction held between the neighbours' range, so an eddy stays sharp and cannot overshoot), pushed down the height's
//     slope (gravity), relaxed toward the current the ground bakes (sim.terrain.glsl: a target, not the velocity: the banks, bends and shallows make the flow's own structure of it), slowed by the bed
//     (Manning) and by a wall beside them, pushed by the wind's stress (its gusts), thrown outward by the boils, and eased where a wave grows steep (it breaks);
//   pass 1, the heights: from the divergence of the flow's depth times velocity, less the same of the target flow (so the target is a state of rest), the depth taken upwind and limited, the outflow of a
//     nearly dry cell clamped; the wind's chop, the rain and the boils bump it. A face to land carries nothing. Land holds the mean height of the water beside it (for the shore's vertices);
//   pass 2 starts the water: the current as it would flow, the surface level.
// The window's edge is open: beyond it the water is at the current's own velocity and level, the relaxation grows stiff there and the height is damped, so nothing bounces back off the window. Every number
// drawn is a hash of the step and the drop: the same steps, the same water. Needs the frame block and wind.glsl (windGust, uWind) before it.
uniform highp sampler2D uS; // the last state: h, u, w
uniform highp sampler2D uGround; // the ground: depth, current x, z (sim.terrain.glsl)
uniform ivec2 uShift; // the window's move since the last step, texels (pass 0)
uniform float uTexel, uDt; // a texel (m); a step (s)
uniform vec2 uWin; // the window's corner, metres
uniform int uN, uStep, uPass; // texels a side; the step's number (from the clock); which pass
uniform float uCurrent; // the current's speed, m/s (the boils' share of the drops)
out vec4 o;

const float G = 9.81, DMAX = 2.5, WALL = 0.03, MANN = 0.035, MANND = 0.022, VMAX = 9.0; // (the bed drags less than the body force assumes: the flow runs past the current setting, rough)
const int NDROP = 32;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uint a, uint b) { return float(pcg(a * 2654435761u ^ pcg(b + 0x9e3779b9u))) * (1.0 / 4294967296.0); }

ivec2 clampT(ivec2 p) { return clamp(p, ivec2(0), ivec2(uN - 1)); }
vec4 T(ivec2 p) { return texelFetch(uGround, clampT(p), 0); }
bool inside(ivec2 q) { return all(greaterThanEqual(q, ivec2(0))) && all(lessThan(q, ivec2(uN))); }
// the state as it was, in the window as it was (pass 0 reads it shifted); beyond the window the water runs at the current's velocity, level
vec4 S(ivec2 p) {
  ivec2 q = p + uShift;
  return inside(q) ? texelFetch(uS, q, 0) : vec4(0.0, T(p).yz, 0.0);
}
float D(ivec2 p) { return T(p).x; }
bool dry(ivec2 p) { return D(p) < WALL; }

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

// A drop: a bump of the surface at a random place and step. `chop` is the wind's and the rain's (signed), `boil` an upwelling of the current (a dome and an outward velocity), `q` the raised cosine's weight at `here`
// (texels), `dir` the way outward. False beyond the drop's reach.
bool drop(int i, vec2 here, int nd, float U, out float q, out float chop, out float boil, out vec2 dir) {
  uint st = uint(uStep), id = uint(i) * 8u;
  float extent = float(uN);
  vec2 c = extent * vec2(0.04 + 0.92 * rnd(st, id), 0.04 + 0.92 * rnd(st, id + 1u));
  vec2 d = here - c;
  float calm = smoothstep(0.0, 0.12, uWind);
  float rad = (1.6 + 2.6 * rnd(st, id + 2u)) * (0.6 + 0.4 * calm) * (0.375 / uTexel + 0.0) + 0.0;
  rad = max(rad, 1.6);
  float r2 = dot(d, d);
  q = 0.0; chop = 0.0; boil = 0.0; dir = vec2(0.0);
  if (r2 > rad * rad) return false;
  vec2 cw = uWin + c * uTexel;
  float gust = windGust(cw, vec2(0.0));
  float u3 = rnd(st, id + 3u);
  float k = uDt * 60.0, amp = 0.4 + 0.6 * rnd(st, id + 5u), sg = rnd(st, id + 6u) < 0.5 ? 1.0 : -1.0;
  float hamp = 0.003 + 0.03 * pow(clamp(U / 33.0, 0.0, 1.3), 1.6); // a gale's chop is several times a breeze's
  float wind = calm * smoothstep(1.0 - (0.15 + 0.85 * gust), 1.0 - 0.15 * gust, u3) * (0.4 + 1.2 * gust) * hamp;
  float rain = uRain > 0.0 && u3 < uRain ? 0.012 * uRain : 0.0;
  chop = (wind + rain) * k * amp * sg;
  float spd = length(T(ivec2(c)).yz); // a current throws boils of its own, more the faster it runs
  boil = smoothstep(0.1, 0.9, spd) * min(spd, 6.0) / 3.0 * (rnd(st, id + 4u) < 0.8 ? 1.0 : 0.0) * (0.5 + 0.8 * rnd(st, id + 7u)) * k;
  float l = sqrt(r2);
  q = 0.5 + 0.5 * cos(3.14159265 * l / rad); // 1 at the centre, 0 at the rim
  dir = l > 1e-4 ? d / l : vec2(0.0);
  return true;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 ex = ivec2(1, 0), ey = ivec2(0, 1);
  float dC = D(p);
  float U = 33.0 * pow(max(uWind, 0.0), 1.25);
  int nd = int(6.0 + 12.0 * clamp(U / 30.0, 0.0, 1.0) + 14.0 * clamp(uCurrent / 5.0, 0.0, 1.0));
  vec2 e = min(vec2(p), vec2(uN - 1) - vec2(p));
  float edge = 1.0 - smoothstep(0.0, 14.0, min(e.x, e.y)); // the window's edge band

  if (uPass == 2) { // the water starts at the current's own flow, level
    if (dC < WALL) { o = vec4(0.0); return; }
    o = vec4(0.0, dry(p + ex) ? 0.0 : 0.5 * (T(p).y + T(p + ex).y), dry(p + ey) ? 0.0 : 0.5 * (T(p).z + T(p + ey).z), 0.0);
    return;
  }

  if (uPass == 0) {
    vec4 s0 = S(p);
    if (dC < WALL) { o = vec4(s0.x, 0.0, 0.0, 0.0); return; }
    float k = uDt / uTexel;
    float dE = D(p + ex), dN = D(p + ey);
    float hC = s0.x;
    float hE = dE < WALL ? hC : S(p + ex).x, hN = dN < WALL ? hC : S(p + ey).x;
    vec2 posU = vec2(p) + vec2(1.0, 0.5), posW = vec2(p) + vec2(0.5, 1.0);
    float u = 0.0, w = 0.0;
    if (dE >= WALL) { // the east face: carried by the flow there, corrected by going forward and back (MacCormack), held to what the four it came from allow
      vec2 vel = vec2(s0.y, 0.25 * (s0.z + S(p + ex).z + S(p - ey).z + S(p + ex - ey).z));
      float lo, hi, lo2, hi2;
      float a = bilU(posU - vel * k, lo, hi);
      vec2 x2 = posU + vel * k;
      float b = bilU(x2 - velAt(x2) * k, lo2, hi2);
      u = clamp(a + 0.5 * (s0.y - b), lo, hi);
    }
    if (dN >= WALL) {
      vec2 vel = vec2(0.25 * (s0.y + S(p - ex).y + S(p + ey).y + S(p - ex + ey).y), s0.z);
      float lo, hi, lo2, hi2;
      float a = bilW(posW - vel * k, lo, hi);
      vec2 x2 = posW + vel * k;
      float b = bilW(x2 - velAt(x2) * k, lo2, hi2);
      w = clamp(a + 0.5 * (s0.z - b), lo, hi);
    }
    // gravity: down the surface's slope
    u -= uDt * G * (hE - hC) / uTexel;
    w -= uDt * G * (hN - hC) / uTexel;
    // the river: a body force along the course, g times the bed's slope S, chosen so that Manning's balance at a mean depth gives the scene's current (v = R^(2/3) sqrt(S) / n); the flow finds its own
    // speed against the bed's drag (fast in the deep middle, slow in the shallows, thrown wide at a bend, shedding eddies at a bank). Only in the window's edge band is the water held to the target (the inflow).
    vec2 tU = 0.5 * (T(p).yz + T(p + ex).yz), tW = 0.5 * (T(p).yz + T(p + ey).yz);
    float cur = max(uCurrent, 1e-3);
    float sl = pow(cur * MANN / pow(1.5, 0.66667), 2.0);
    float lu = length(tU), lw = length(tW);
    vec2 fU = lu > 1e-4 ? tU / lu * smoothstep(0.0, 0.1 * cur, lu) : vec2(0.0);
    vec2 fW = lw > 1e-4 ? tW / lw * smoothstep(0.0, 0.1 * cur, lw) : vec2(0.0);
    u += uDt * G * sl * fU.x;
    w += uDt * G * sl * fW.y;
    float rel = 1.0 - exp(-uDt * 4.0 * edge);
    u += (tU.x - u) * rel;
    w += (tW.y - w) * rel;
    // vorticity confinement (Fedkiw et al.): the curl's strength is pushed back toward its own peaks, so an eddy keeps spinning and a shear layer rolls up
    {
      float wc = omega(p), wxp = abs(omega(p + ex)), wxm = abs(omega(p - ex)), wyp = abs(omega(p + ey)), wym = abs(omega(p - ey));
      vec2 gr = 0.5 * vec2(wxp - wxm, wyp - wym);
      float gl = length(gr);
      if (gl > 1e-4) {
        vec2 Nn = gr / gl;
        vec2 fc = 6.0 * uTexel * wc * vec2(Nn.y, -Nn.x);
        u += uDt * fc.x;
        w += uDt * fc.y;
      }
    }
    // the wind's stress: downwind, in its gusts
    vec2 here = uWin + (vec2(p) + 0.5) * uTexel;
    float gust = windGust(here, vec2(0.0));
    float acc = 0.2 * pow(clamp(U / 33.0, 0.0, 1.3), 2.0) * (0.15 + 1.4 * gust);
    u += uDt * acc * WIND_DIR.x;
    w += uDt * acc * WIND_DIR.y;
    // the boils: an upwelling throws the water out
    for (int i = 0; i < NDROP; i++) {
      if (i >= nd) break;
      float q, chop, boil; vec2 dir;
      if (drop(i, posU, nd, U, q, chop, boil, dir)) u += 0.09 * boil * q * dir.x;
      if (drop(i, posW, nd, U, q, chop, boil, dir)) w += 0.09 * boil * q * dir.y;
    }
    // the bed (Manning, n = 0.03: the shallows hold the water back) and a wall's side (the flow slows beside it, which is the shear that sheds its eddies)
    float dU = max(0.5 * (dC + dE), 0.1), dW = max(0.5 * (dC + dN), 0.1);
    float speed = length(vec2(u, w));
    u /= 1.0 + uDt * 9.81 * MANND * MANND * speed / pow(dU, 1.3333);
    w /= 1.0 + uDt * 9.81 * MANND * MANND * speed / pow(dW, 1.3333);
    float sideU = (dry(p + ey) ? 1.0 : 0.0) + (dry(p - ey) ? 1.0 : 0.0) + (dry(p + ex + ey) ? 1.0 : 0.0) + (dry(p + ex - ey) ? 1.0 : 0.0);
    float sideW = (dry(p + ex) ? 1.0 : 0.0) + (dry(p - ex) ? 1.0 : 0.0) + (dry(p + ex + ey) ? 1.0 : 0.0) + (dry(p - ex + ey) ? 1.0 : 0.0);
    u *= exp(-uDt * (0.01 + 0.1 * sideU));
    w *= exp(-uDt * (0.01 + 0.1 * sideW));
    // a shock: where the flow converges (-div > 0) the water is smoothed over a few texels (von Neumann and Richtmyer's artificial viscosity, nu = texel^2 |div|), so a hydraulic jump stands as a smooth front
    // and not a one-texel cliff; nothing where the flow spreads
    float cmp = max(-((S(p).y - S(p - ex).y) + (S(p).z - S(p - ey).z)) / uTexel - 1.2, 0.0); // (only a real compression)
    float av = min(0.5, 16.0 * uDt * cmp);
    vec2 uN4 = vec2(S(p + ex).y + S(p - ex).y + S(p + ey).y + S(p - ey).y, S(p + ex).z + S(p - ex).z + S(p + ey).z + S(p - ey).z);
    u += av * (0.25 * uN4.x - s0.y) * (dE >= WALL ? 1.0 : 0.0);
    w += av * (0.25 * uN4.y - s0.z) * (dN >= WALL ? 1.0 : 0.0);
    // and the breaking loss: a compressing front sheds its energy
    u /= 1.0 + uDt * 1.5 * cmp;
    w /= 1.0 + uDt * 1.5 * cmp;
    // a wave that grows steep breaks and loses its energy
    float gx = abs(hE - hC) / uTexel, gz = abs(hN - hC) / uTexel;
    u *= 1.0 - 0.15 * smoothstep(0.45, 0.9, gx) * (uDt * 60.0);
    w *= 1.0 - 0.15 * smoothstep(0.45, 0.9, gz) * (uDt * 60.0);
    o = vec4(hC, clamp(u, -VMAX, VMAX), clamp(w, -VMAX, VMAX), 0.0);
    return;
  }

  // pass 1: the heights, from the velocities pass 0 made
  vec4 s = texelFetch(uS, p, 0);
  if (dC < WALL) { // land: the mean height of the water beside it
    float sum = -9.0, cnt = 0.0;
    ivec2 nb[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 4; i++) if (!dry(p + nb[i]) && inside(p + nb[i])) { sum = max(sum, texelFetch(uS, p + nb[i], 0).x); cnt += 1.0; }
    o = vec4(cnt > 0.0 ? sum : 0.0, 0.0, 0.0, 0.0); // (the crest beside it: the water line runs up on a bank)
    return;
  }
  float hC = s.x;
  ivec2 pw = p - ex, ps = p - ey;
  float uE = s.y, wN = s.z;
  float uW = inside(pw) ? texelFetch(uS, pw, 0).y : 0.5 * (T(pw).y + T(p).y);
  float wS = inside(ps) ? texelFetch(uS, ps, 0).z : 0.5 * (T(ps).z + T(p).z);
  // a face's flux: the flow's depth times its velocity, the depth taken upwind (limited)
  float dE = D(p + ex), dN = D(p + ey), dWt = D(pw), dSt = D(ps);
  float hE = inside(p + ex) ? texelFetch(uS, p + ex, 0).x : 0.0, hN = inside(p + ey) ? texelFetch(uS, p + ey, 0).x : 0.0;
  float hWt = inside(pw) ? texelFetch(uS, pw, 0).x : 0.0, hSt = inside(ps) ? texelFetch(uS, ps, 0).x : 0.0;
  float FE = 0.0, FW = 0.0, FN = 0.0, FS = 0.0;
  if (dE >= WALL) { float d = uE > 0.0 ? dC : dE, h = uE > 0.0 ? hC : hE; FE = uE * clamp(d + h, 0.0, DMAX); }
  if (dWt >= WALL) { float d = uW > 0.0 ? dWt : dC, h = uW > 0.0 ? hWt : hC; FW = uW * clamp(d + h, 0.0, DMAX); }
  if (dN >= WALL) { float d = wN > 0.0 ? dC : dN, h = wN > 0.0 ? hC : hN; FN = wN * clamp(d + h, 0.0, DMAX); }
  if (dSt >= WALL) { float d = wS > 0.0 ? dSt : dC, h = wS > 0.0 ? hSt : hC; FS = wS * clamp(d + h, 0.0, DMAX); }
  float k = uDt / uTexel;
  float out_ = max(FE, 0.0) + max(-FW, 0.0) + max(FN, 0.0) + max(-FS, 0.0); // the outflow, which cannot take more than the cell holds
  float scale = out_ > 0.0 ? min(1.0, max(dC + hC, 0.0) * uTexel / (out_ * uDt + 1e-6)) : 1.0;
  float net = (FE - FW + FN - FS);
  float h = hC - k * (net < 0.0 ? net : net * scale);
  // the bumps: chop, rain and boils
  vec2 here = vec2(p) + 0.5;
  for (int i = 0; i < NDROP; i++) {
    if (i >= nd) break;
    float q, chop, boil; vec2 dir;
    if (drop(i, here, nd, U, q, chop, boil, dir)) h += q * (chop + 0.012 * boil);
  }
  h *= exp(-uDt * 1.1) * (1.0 - 0.08 * edge * uDt * 60.0); // the waves die away (the flow does not) and leave at the window's edge
  // the same smoothing on the surface where the flow converges (the jump's front spreads over a few texels)
  float cmp = max(-((uE - uW) + (wN - wS)) / uTexel - 1.2, 0.0);
  float av = min(0.6, 24.0 * uDt * cmp);
  float hs = (dE >= WALL ? hE : hC) + (dWt >= WALL ? hWt : hC) + (dN >= WALL ? hN : hC) + (dSt >= WALL ? hSt : hC);
  h += av * (0.25 * hs - hC);
  float lim = 0.45 + 0.5 * min(dC, 1.0);
  h = clamp(h, -0.7 * min(dC, DMAX), lim);
  o = vec4(h, s.y, s.z, h >= lim - 1e-4 ? 1.0 : 0.0);
}
