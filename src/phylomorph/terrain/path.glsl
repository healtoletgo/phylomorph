// path.glsl: our own. A path of land: `height` (m) along a smooth curve through the placed points, falling (smoothly) to 0 at `radius` (m) from it. The curve is centripetal Catmull-Rom through every point;
// the fall takes `falloff` of the radius, as an island's (1: all of it; less: a flat top, then the fall). It wanders sideways by `amplitude` (m), in bends `scale` (m) long, weighted to 0 at every
// point and largest midway between them. Uniforms uV, in params order: the number of points, radius, scale, amplitude, height, falloff; the seed at 10; the points are a texture (BEDS, one row, one texel a point: x, z in m; as many as there are, up to POINT_LIMIT). A found course (uV[11] = 1) is a polyline of up to 64 points, straight between them.
vec2 pathPoint(int i) { return texelFetch(BEDS, ivec2(i, 0), 0).xy; }
// the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline)
vec2 pathCurve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float u) {
  float t1 = sqrt(max(length(p1 - p0), 1e-3)), t2 = t1 + sqrt(max(length(p2 - p1), 1e-3)), t3 = t2 + sqrt(max(length(p3 - p2), 1e-3));
  float t = mix(t1, t2, u);
  vec2 a1 = mix(p0, p1, (t - 0.0) / t1), a2 = mix(p1, p2, (t - t1) / (t2 - t1)), a3 = mix(p2, p3, (t - t2) / (t3 - t2));
  vec2 b1 = mix(a1, a2, (t - 0.0) / t2), b2 = mix(a2, a3, (t - t1) / (t3 - t1));
  return mix(b1, b2, (t - t1) / (t2 - t1));
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  int n = int(uV[0]);
  if (uV[11] > 0.5) {
    // a found course (uV[11] set): the points are its polyline, straight between them
    float bestL = 1e9;
    vec2 pv = pathPoint(0);
    for (int i = 1; i < 64; i++) {
      if (i >= n) break;
      vec2 c = pathPoint(i), d = c - pv, q = p - pv;
      bestL = min(bestL, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));
      pv = c;
    }
    fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], bestL)) * uV[4], 0.0, 0.0, 1.0);
    return;
  }
  float best = 1e9, along = 0.0;
  vec2 prev = pathPoint(0);
  for (int i = 0; i < POINT_LIMIT; i++) {
    if (i >= n - 1) break;
    vec2 p1 = pathPoint(i), p2 = pathPoint(i + 1);
    vec2 p0 = i > 0 ? pathPoint(i - 1) : 2.0 * p1 - p2, p3 = i + 2 < n ? pathPoint(i + 2) : 2.0 * p2 - p1;
    float chord = length(p2 - p1);
    for (int j = 1; j <= PATH_PIECES; j++) {
      float u = float(j) / float(PATH_PIECES);
      vec2 c = pathCurve(p0, p1, p2, p3, u), tg = pathCurve(p0, p1, p2, p3, min(u + 0.02, 1.0)) - pathCurve(p0, p1, p2, p3, max(u - 0.02, 0.0));
      vec2 nrm = normalize(vec2(-tg.y, tg.x) + vec2(1e-6, 0.0));
      float w = sin(3.14159265 * u), s = (along + u * chord) / max(uV[2], 1.0);
      c += nrm * uV[3] * w * (2.0 * vnoiseM(vec2(s, uSeed * 13.0)) - 1.0);
      vec2 d = c - prev, q = p - prev;
      best = min(best, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));
      prev = c;
    }
    along += chord;
  }
  fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], best)) * uV[4], 0.0, 0.0, 1.0);
}
