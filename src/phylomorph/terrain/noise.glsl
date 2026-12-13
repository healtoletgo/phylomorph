// noise.glsl: our own. One parameterised height noise for the page's `noise` op. Uniforms (uV, in the op's order): type (0 value, 1 gradient),
// scale (size of the first feature, in L: the land's radius), octaves, gain (each octave's height relative to the one below: roughness), ridge (0 rounded .. 1 sharp
// crests: a blend of the plain noise and 1-|noise|, squared), damping (Elevated's slope damping: an octave is divided by 1 + damping * |slope
// below|^2), warp (domain warp), peaks (Musgrave's detail on peaks: an octave is weighted by the ridge below it). uSeed shifts the hash.
uint nhash(int ix, int iy, int seed) {
  uint h = uint(ix) * 374761393u ^ uint(iy) * 668265263u ^ uint(seed + 1) * 1442695041u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
vec2 ngrad(int cx, int cy, int seed) {
  float a = float(nhash(cx, cy, seed)) / 4294967296.0 * 6.283185307;
  return vec2(cos(a), sin(a));
}
float nval(int cx, int cy, int seed) { return float(nhash(cx, cy, seed)) / 4294967296.0 * 2.0 - 1.0; }
// (value, d/dx, d/dy) of the noise at p; the value runs about -1..1
vec3 noiseD(vec2 p, int seed, bool grad) {
  vec2 ip = floor(p), f = p - ip;
  int ix = int(ip.x), iy = int(ip.y);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 d = 30.0 * f * f * (f - 1.0) * (f - 1.0);
  if (!grad) {
    float a = nval(ix, iy, seed), b = nval(ix + 1, iy, seed), c = nval(ix, iy + 1, seed), e = nval(ix + 1, iy + 1, seed);
    float k = a - b - c + e;
    return vec3(a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * k, d.x * ((b - a) + k * u.y), d.y * ((c - a) + k * u.x));
  }
  vec2 ga = ngrad(ix, iy, seed), gb = ngrad(ix + 1, iy, seed), gc = ngrad(ix, iy + 1, seed), gd = ngrad(ix + 1, iy + 1, seed);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  float k = va - vb - vc + vd;
  const float S = 1.41;
  return S * vec3(
    va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,
    ga.x + u.x * (gb.x - ga.x) + u.y * (gc.x - ga.x) + u.x * u.y * (ga.x - gb.x - gc.x + gd.x) + d.x * (u.y * k + vb - va),
    ga.y + u.x * (gb.y - ga.y) + u.y * (gc.y - ga.y) + u.x * u.y * (ga.y - gb.y - gc.y + gd.y) + d.y * (u.x * k + vc - va));
}
vec2 nrot(vec2 p) { return vec2(2.0 * (0.8 * p.x - 0.6 * p.y), 2.0 * (0.6 * p.x + 0.8 * p.y)); }

// relief: the slope variance of the octaves a sample `fine` metres wide leaves out (those not whole at it), in closed form: octave o is a wave of height amp * gain^o every scale / 2^o metres,
// so its slope is about ROUGHNESS_K * height / size, and the variances add (the loop stops being noise: a few multiply-adds)
float noiseRoughness(float fine) {
  int oct = int(uV[2]);
  float v = 0.0, a = uV[8];
  for (int o = 0; o < 10; o++) {
    if (o >= oct) break;
    float size = uV[1] / exp2(float(o));
    if (resolved(size, fine) < 1.0) { float s = ROUGHNESS_K * a / size; dropped(v, s * s, 0.0); }
    a *= uV[3];
  }
  return v;
}
// The octaves of the noise a sample `fine` metres wide shows (whole: at least two footprints across) and a sample `coarse` metres wide did not; coarse <= 0: every octave the fine one shows
// (that is the land at a level: noiseLand). The octaves below the band are stepped over, and evaluated only where the next octave reads their slope or ridge (damping, peaks).
float noiseOctaves(vec2 uv, float fine, float coarse) {
  bool grad = uV[0] > 0.5;
  int oct = int(uV[2]);
  float scale = uV[1], gain = uV[3], ridge = uV[4], damping = uV[5], warp = uV[6], peaks = uV[7];
  int sd = int(uSeed) * 10;
  vec2 p = uv / scale + vec2(uSeed * 17.31, uSeed * 9.17);
  if (warp > 0.0) p += warp * 1.2 * vec2(noiseD(p * 0.6 + 3.1, 97, true).x, noiseD(p * 0.6 - 5.7, 98, true).x);
  float sum = 0.0, amp = 1.0, wt = 1.0, extra = 0.0;
  vec2 s = vec2(0.0);
  for (int o = 0; o < 10; o++) {
    if (o >= oct) break;
    float size = scale / exp2(float(o));
    if (resolved(size, fine) < 1.0) break; // an octave not whole at this footprint (finer than two of them) is left out, not aliased
    bool shown = coarse <= 0.0 || resolved(size, coarse) < 1.0;
    // the pixel's own filter (gPix, 0 in a bake): an octave shows by the share its footprint resolves, and what it hides is roughness (the world is the same at every zoom; a pixel averages it)
    float w = resolved(size, gPix);
    if (shown && w <= 0.0) shown = false;
    if (shown) { if (gMax <= 0) shown = false; else gMax--; } // a fragment adds at most gMax octaves
    if (shown && w < 1.0) { float sl = ROUGHNESS_K * uV[8] * amp / size; dropped(extra, sl * sl, w); }
    if (shown || damping > 0.0 || peaks > 0.0) {
      vec3 n = noiseD(p, sd + o, grad);
      s += n.yz;
      float r = 1.0 - abs(n.x);
      r *= r;
      if (shown) sum += w * mix(n.x, r, ridge) * amp * mix(1.0, wt, peaks) / (1.0 + damping * dot(s, s));
      wt = clamp(r * 2.0, 0.0, 1.0);
    }
    amp *= gain;
    p = nrot(p);
  }
  gRough = noiseRoughness(fine);
  gPixRough += extra;
  return sum;
}
float noiseLand(vec2 uv) { return noiseOctaves(uv, footprint, 0.0); }
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  fragColor = vec4(noiseLand((fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff) * uV[8], 0.0, 0.0, 1.0); // metres: uV[8] is the first octave's height; // land-centred, in L
}
