// One step of the water's surface: a heightfield wave equation on a window of texels (the state: height h, velocity v, and the surface's slope gx, gz), after Evan Wallace's WebGL Water
// (https://github.com/evanw/webgl-water, MIT, (c) 2011 Evan Wallace): there, each texel's velocity moves toward its neighbours' average height, is damped a little, and carries the height along.
// Here the pull toward each neighbour is the wave speed squared at their face, c^2 = g depth (capped), which is the shallow-water equation: waves slow and bend where the water is shallow, and a face
// to land has no pull at all: the bank is a wall, the waves reflect from it and cross. The current carries the surface (semi-Lagrangian, a cubic read, so the ripples keep their sharpness). The one wind
// forces it: random drops in the window, denser and stronger in its gusts, and a push downwind; rain adds its own small drops. Every number it draws is a hash of the step and the drop: the same steps, the same water.
// Needs the frame block and wind.glsl (windGust) before it.
uniform highp sampler2D uS; // the last state: h, v, gx, gz
uniform highp sampler2D uGround; // the ground: depth, current x, z (sim.terrain.glsl)
uniform ivec2 uShift; // the window's move since the last step, texels
uniform float uTexel, uDt; // a texel (m); a step (s)
uniform vec2 uWin; // the window's corner, metres
uniform int uN, uStep; // texels a side; the step's number (from the clock)
uniform bool uFlow;
out vec4 o;

const float G = 9.81, CMAX = 3.0, WALL = 0.03;
const int NDROP = 18;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uint a, uint b) { return float(pcg(a * 2654435761u ^ pcg(b + 0x9e3779b9u))) * (1.0 / 4294967296.0); }

ivec2 clampT(ivec2 p) { return clamp(p, ivec2(0), ivec2(uN - 1)); }
vec4 S(ivec2 p) { // the last state, in the window as it was; nothing beyond it
  ivec2 q = p + uShift;
  return (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, ivec2(uN)))) ? vec4(0.0) : texelFetch(uS, q, 0);
}
vec4 T(ivec2 p) { return texelFetch(uGround, clampT(p), 0); }
float c2(float depth) { return depth < WALL ? 0.0 : min(G * depth, CMAX * CMAX); }

// h and v, carried back along the current by a cubic (Catmull-Rom) read: a bilinear one smears a ripple of a metre away in seconds
vec2 carried(vec2 pos) {
  vec2 f = fract(pos - 0.5), b = floor(pos - 0.5);
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 acc = vec2(0.0);
  for (int j = 0; j < 4; j++) {
    float wy = j == 0 ? w0.y : j == 1 ? w1.y : j == 2 ? w2.y : w3.y;
    for (int i = 0; i < 4; i++) {
      float wx = i == 0 ? w0.x : i == 1 ? w1.x : i == 2 ? w2.x : w3.x;
      acc += S(ivec2(b) + ivec2(i - 1, j - 1)).xy * (wx * wy);
    }
  }
  return acc;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 t0 = T(p);
  if (t0.x < WALL) { // land: no water, no waves, and no pull from it. A texel of land beside water carries the water's mean height there, for the vertices of the shore to rise and fall with (nothing reads it as water)
    float sum = 0.0, cnt = 0.0;
    ivec2 nb[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 4; i++) if (T(p + nb[i]).x >= WALL) { sum += S(p + nb[i]).x; cnt += 1.0; }
    o = vec4(cnt > 0.0 ? sum / cnt : 0.0, 0.0, 0.0, 0.0);
    return;
  }
  vec4 s0 = S(p);
  float h0 = s0.x;
  // the neighbours: a face to land pulls nothing (a wall), a face to water pulls with the mean wave speed squared there
  ivec2 off[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  float hn[4];
  float pull = 0.0, k = uDt * uDt / (uTexel * uTexel), c0 = c2(t0.x);
  for (int i = 0; i < 4; i++) {
    float d = T(p + off[i]).x, cf = 0.5 * (c0 + c2(d));
    hn[i] = d < WALL ? h0 : S(p + off[i]).x;
    pull += k * cf * (hn[i] - h0);
  }
  vec2 hv = s0.xy;
  if (uFlow) {
    vec2 fl = t0.yz; // m/s; the texel's y is the world's z
    hv = carried(vec2(p) + 0.5 - fl * uDt / uTexel);
  }
  float v = hv.y + pull;

  // the wind: the downwind push (a wave running with the wind gains, one against it loses: the slope along the wind, taken from the neighbours)
  float U = 33.0 * pow(max(uWind, 0.0), 1.25);
  vec2 wd = WIND_DIR;
  float along = ((hn[0] - hn[1]) * wd.x + (hn[2] - hn[3]) * wd.y) / (2.0 * uTexel);
  v -= 0.000024 * U * pow(uDt * 60.0, 2.0) * along;

  // forcing: drops in the window. The wind's gusts make them dense and strong here and none in a lull, rain makes its own small ones everywhere
  vec2 here = uWin + (vec2(p) + 0.5) * uTexel;
  float calm = smoothstep(0.0, 0.12, uWind);
  float extent = float(uN) * uTexel;
  uint st = uint(uStep);
  int nd = int(6.0 + 12.0 * clamp(U / 30.0, 0.0, 1.0)); // a stronger wind throws more drops
  for (int i = 0; i < NDROP; i++) {
    if (i >= nd) break;
    uint id = uint(i) * 8u;
    vec2 c = uWin + extent * vec2(0.04 + 0.92 * rnd(st, id), 0.04 + 0.92 * rnd(st, id + 1u));
    vec2 d = (here - c) / uTexel;
    float rad = (1.6 + 2.6 * rnd(st, id + 2u)) * (0.6 + 0.4 * calm);
    if (dot(d, d) > rad * rad) continue;
    float gust = windGust(c, vec2(0.0));
    float u3 = rnd(st, id + 3u);
    float wind = calm * smoothstep(1.0 - (0.15 + 0.85 * gust), 1.0 - 0.15 * gust, u3) * (0.4 + 1.2 * gust) * (0.009 + 0.0032 * U) * (1.0 + U / 12.0); // (a gale's chop is several times a breeze's)
    float spd = length(T(ivec2((c - uWin) / uTexel)).yz); // a current throws boils and eddies of its own, more the faster it runs
    float boil = uFlow ? smoothstep(0.2, 1.5, spd) * 0.010 * min(spd, 5.0) * (rnd(st, id + 4u) < 0.6 ? 1.0 : 0.0) : 0.0;
    float rain = uRain > 0.0 && u3 < uRain ? 0.008 * uRain : 0.0;
    float a = (wind + rain + boil) * uDt * 60.0 * (0.4 + 0.6 * rnd(st, id + 5u)) * (rnd(st, id + 6u) < 0.5 ? 1.0 : -1.0);
    float q = 1.0 - length(d) / rad;
    v += a * (0.5 - 0.5 * cos(3.14159265 * q));
  }

  // damping: a little everywhere, more in the shallows (friction) and in a band at the window's edge (the waves leave: nothing bounces off the window)
  vec2 e = min(vec2(p), vec2(uN - 1) - vec2(p));
  float edge = 1.0 - smoothstep(0.0, 14.0, min(e.x, e.y));
  float steep = length(vec2(hn[0] - hn[1], hn[2] - hn[3])) / (2.0 * uTexel); // waves that grow steep break: they lose their energy
  v *= (1.0 - 0.15 * smoothstep(0.25, 0.6, steep)) * (0.9972 - 0.03 * (1.0 - smoothstep(0.0, 0.15, t0.x)) - 0.12 * edge);
  v = clamp(v, -0.12, 0.12);
  float h = clamp(hv.x + v, -0.8, 0.8) * (1.0 - 0.1 * edge);
  // the slope of the surface, from the neighbours' heights of this step (one step behind the surface: unseen)
  float gx = (hn[0] - hn[1]) / (2.0 * uTexel), gz = (hn[2] - hn[3]) / (2.0 * uTexel);
  o = vec4(h, v, gx, gz);
}
