// cells.glsl: our own, from Worley's cellular noise (1996) and Quilez's smooth Voronoi article. One feature point per lattice cell, moved by `jitter`.
// Uniforms uV (the op's order): mode (0 F1, 1 F2-F1, 2 smooth, 3 peak, 4 blocks), scale (cell size, m; the grid is land-centred), jitter (0 a plain grid .. 1 free), sharpness (0..1), branching (not read), height (m), octaves, gain (each octave's height relative to the one below). uSeed shifts the points.
// F1 (distance to the nearest point) makes basins ringed by ridges; F2-F1 is 0 on the border between two cells, so its inverse gives sharp ridgelines
// with a little height per cell; smooth blends each cell's own random height with weights exp(-k d^2), which gives flat plateaus and soft cliffs.
vec2 chash2(vec2 c, float seed) {
  uvec2 q = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u) ^ uvec2(uint(seed * 7.0 + 3.0) * 2654435761u, 374761393u);
  q = (q.x ^ q.y) * uvec2(1103515245u, 134775813u) ^ q.yx;
  q = (q ^ (q >> 15)) * uvec2(2246822519u, 3266489917u);
  q ^= q >> 13;
  return vec2(q) / 4294967296.0;
}
// blocks: each cell a flat face with its own height and tilt; sharpness rounds the edge (0 wide and soft, 1 sharp); a crack where F2-F1 is near 0 (granite and gneiss, weathered blocks).
// One octave, in cell units (p already holds the seed's and the octave's shift); the result is about -1..1 of the height.
float cellsOne(vec2 p, float mode, float jit, float sharp, float fp) {
  vec2 ip = floor(p), f = p - ip;
  float f1 = 8.0, f2 = 8.0, hc = 0.0, num = 0.0, den = 0.0;
  vec2 oc = vec2(0.0), tc = vec2(0.5), oc2 = vec2(0.0), tc2 = vec2(0.5), ot = vec2(0.5);
  float hc2 = 0.0;
  float k = mix(6.0, 80.0, sharp);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = vec2(float(i), float(j)), h = chash2(ip + g, uSeed);
    vec2 o = g + 0.5 + jit * (h - 0.5);
    float d = length(o - f), cellH = chash2(ip + g + 91.0, uSeed + 3.0).x;
    if (mode > 3.5) ot = chash2(ip + g + 53.0, uSeed + 7.0);
    if (d < f1) { f2 = f1; hc2 = hc; oc2 = oc; tc2 = tc; f1 = d; hc = cellH; oc = o; tc = ot; } else if (d < f2) { f2 = d; hc2 = cellH; oc2 = o; tc2 = ot; }
    float w = exp(-k * d * d);
    num += w * cellH; den += w;
  }
  float r;
  if (mode < 0.5) r = pow(clamp(f1 / 0.8, 0.0, 1.5), mix(2.2, 0.6, sharp));
  else if (mode < 1.5) { float w = mix(0.5, 0.06, sharp); r = pow(1.0 - clamp((f2 - f1) / w, 0.0, 1.0), 1.0 + sharp) + 0.3 * hc; }
  else if (mode < 2.5) r = num / max(den, 1e-6);
  else if (mode < 3.5) r = max(1.0 - f1 / 0.75, 0.0) * (0.3 + 0.7 * hc); // peak: one cone per cell, a random height each
  else {
    // a plane per cell; across a border the two planes meet at their midpoint, over at least two footprints (fp, in cell units), so the step is resolved, not aliased on the sample grid
    // the edge rounds only in a band near the border (F2-F1 small), the band narrower as sharpness grows; one even groove (0.08 cell wide, 0.12 of the height deep, neither under two footprints) along every border
    float d = f2 - f1, band = mix(0.35, 0.06, sharp), w = max(band, 2.0 * fp), gw = max(0.08, 2.0 * fp);
    float p1 = (hc - 0.5) + dot((tc - 0.5) * 0.8, f - oc), p2 = (hc2 - 0.5) + dot((tc2 - 0.5) * 0.8, f - oc2);
    float round_ = 1.0 - smoothstep(0.0, band, d), groove = 1.0 - smoothstep(0.0, gw, d);
    r = mix(p2, p1, 0.5 + 0.5 * smoothstep(0.0, w, d)) - 0.1 * round_ * round_ - 0.12 * groove;
  }
  return r;
}
// The octaves a sample `fine` metres wide shows (an octave whole: at least two footprints across) and one `coarse` metres wide did not; coarse <= 0: every octave the fine one shows.
// The first octave is the plain land (one octave: what cells always was). Octaves left out for being finer go nowhere yet.
// Octaves left out are not lost: cellsRoughness(fine) is their slope variance (the relief), set in gRough.
float cellsRoughness(float fine) {
  float scale = uV[1], gain = uV[7];
  int oct = int(uV[6]);
  float v = 0.0, a = uV[5];
  for (int o = 0; o < 8; o++) {
    if (o >= oct) break;
    float size = scale / exp2(float(o));
    if (resolved(size, fine) < 1.0) { float s = ROUGHNESS_K * a / size; dropped(v, s * s, 0.0); }
    a *= gain;
  }
  return v;
}
float cellsOctaves(vec2 uv, float fine, float coarse) {
  float mode = uV[0], scale = uV[1], jit = uV[2], sharp = uV[3], gain = uV[7];
  int oct = int(uV[6]);
  float sum = 0.0, amp = 1.0, extra = 0.0;
  for (int o = 0; o < 8; o++) {
    if (o >= oct) break;
    float size = scale / exp2(float(o));
    if (resolved(size, fine) < 1.0) break;
    float w = resolved(size, gPix); // the pixel's own filter (gPix, 0 in a bake), as in noise.glsl
    if (w <= 0.0) { amp *= gain; continue; }
    if (w < 1.0 && (coarse <= 0.0 || resolved(size, coarse) < 1.0)) { float sl = ROUGHNESS_K * uV[5] * amp / size; dropped(extra, sl * sl, w); }
    vec2 sh = vec2(uSeed * 13.7, uSeed * 5.3) + float(o) * vec2(31.7, 17.3);
    if ((coarse <= 0.0 || resolved(size, coarse) < 1.0) && gMax > 0) {
      gMax--;
      sum += w * amp * cellsOne(uv / size + sh, mode, jit, sharp, fine / size);
    } else if (mode > 3.5 && coarse > 0.0 && gUp.z > 0.0 && size < 64.0 * coarse && gMax > 0) {
      // blocks have edges and grooves far finer than the cell, and the level above holds this octave smoothed by its interpolation: add the exact function less that interpolation
      // (the exact function at the level above's texel centres round the sample, blended by the weights that level is read with), so this level carries the edges it can show
      gMax--;
      vec2 t = (uv - gUp.xy) / gUp.z * gUp.w + 0.5 * gUp.w - 0.5, b = floor(t);
      vec4 wx = crWeights(t.x - b.x), wy = crWeights(t.y - b.y);
      float interp = 0.0;
      for (int j = 0; j < 4; j++) for (int k = 0; k < 4; k++) {
        vec2 c = clamp(b + vec2(float(k - 1), float(j - 1)), 0.0, gUp.w - 1.0);
        vec2 at = gUp.xy + (c + 0.5 - 0.5 * gUp.w) * (gUp.z / gUp.w);
        interp += wx[k] * wy[j] * cellsOne(at / size + sh, mode, jit, sharp, fine / size);
      }
      sum += w * amp * (cellsOne(uv / size + sh, mode, jit, sharp, fine / size) - interp);
    }
    amp *= gain;
  }
  gRough = cellsRoughness(fine);
  gPixRough += extra;
  return sum * uV[5]; // metres: uV[5] is height
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  fragColor = vec4(cellsOctaves((fragCoord / iResolution.xy / uSize - 0.5 + 0.5 * uOff) * 2.0, footprint, 0.0), 0.0, 0.0, 1.0);
}
