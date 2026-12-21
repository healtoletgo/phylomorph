// cells.glsl: our own, from Worley's cellular noise (1996) and Quilez's smooth Voronoi article. One feature point per lattice cell, moved by `jitter`.
// Uniforms uV (the op's order): mode (0 F1, 1 F2-F1, 2 smooth), scale (cell size, in L: the land's radius; the grid is land-centred), jitter (0 a plain grid .. 1 free), sharpness (0..1). uSeed shifts the points.
// F1 (distance to the nearest point) makes basins ringed by ridges; F2-F1 is 0 on the border between two cells, so its inverse gives sharp ridgelines
// with a little height per cell; smooth blends each cell's own random height with weights exp(-k d^2), which gives flat plateaus and soft cliffs.
vec2 chash2(vec2 c, float seed) {
  uvec2 q = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u) ^ uvec2(uint(seed * 7.0 + 3.0) * 2654435761u, 374761393u);
  q = (q.x ^ q.y) * uvec2(1103515245u, 134775813u) ^ q.yx;
  q = (q ^ (q >> 15)) * uvec2(2246822519u, 3266489917u);
  q ^= q >> 13;
  return vec2(q) / 4294967296.0;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float mode = uV[0], scale = uV[1], jit = uV[2], sharp = uV[3];
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5 + 0.5 * uOff) * 2.0 / scale + vec2(uSeed * 13.7, uSeed * 5.3);
  vec2 ip = floor(p), f = p - ip;
  float f1 = 8.0, f2 = 8.0, hc = 0.0, num = 0.0, den = 0.0;
  float k = mix(6.0, 80.0, sharp);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = vec2(float(i), float(j)), h = chash2(ip + g, uSeed);
    vec2 o = g + 0.5 + jit * (h - 0.5);
    float d = length(o - f), cellH = chash2(ip + g + 91.0, uSeed + 3.0).x;
    if (d < f1) { f2 = f1; f1 = d; hc = cellH; } else if (d < f2) f2 = d;
    float w = exp(-k * d * d);
    num += w * cellH; den += w;
  }
  float r;
  if (mode < 0.5) r = pow(clamp(f1 / 0.8, 0.0, 1.5), mix(2.2, 0.6, sharp));
  else if (mode < 1.5) { float w = mix(0.5, 0.06, sharp); r = pow(1.0 - clamp((f2 - f1) / w, 0.0, 1.0), 1.0 + sharp) + 0.3 * hc; }
  else if (mode < 2.5) r = num / max(den, 1e-6);
  else r = max(1.0 - f1 / 0.75, 0.0) * (0.3 + 0.7 * hc); // peak: one cone per cell, a random height each
  fragColor = vec4(r * uV[5], 0.0, 0.0, 1.0); // metres: uV[5] is height
}
