// sea.glsl: our own. A sea bounded by a coast, a smooth curve whose two ends are on the world's edge (course.ts samples it once into a polyline: BEDS, a texture, one row: x, z). The sea lies to the right of the
// coast's direction. Land side: no change. Sea side: the land is cut by the beach's slope, down to the sea's depth, the floor smoothly level (coast.ts is this, in TypeScript).
// Uniforms uV: 0 = how many vertices, 1 = the depth (m), 2 = the tangent of the beach slope.
float seaward(vec2 p) {
  int n = int(uV[0]);
  if (n < 2) return -1.0;
  vec2 a = texelFetch(BEDS, ivec2(0, 0), 0).xy;
  float best = 1e9, side = 1.0;
  for (int i = 1; i < BED_VERTS; i++) {
    if (i >= n) break;
    vec2 q = texelFetch(BEDS, ivec2(i, 0), 0).xy;
    vec2 d = q - a, r = p - a;
    float t = clamp(dot(r, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
    float e = length(r - d * t);
    if (e < best) { best = e; side = (r.x * d.y - r.y * d.x) > 0.0 ? 1.0 : -1.0; }
    a = q;
  }
  return best * side;
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  float sd = seaward(p);
  float cut = 0.0;
  if (sd > 0.0) {
    float a = sd * uV[2], b = uV[1], k = 0.25 * b;
    cut = min(a, b) - pow(max(k - abs(a - b), 0.0), 2.0) / (4.0 * k);
  }
  fragColor = vec4(-cut, 0.0, 0.0, 1.0);
}
