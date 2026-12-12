// pathcourses.glsl: our own. A path whose `points` are a list of courses (path.glsl draws one course): each course is its own curve (path.glsl's, centripetal Catmull-Rom with its own wander), with its own radius, height, falloff and flare.
// Uniforms uV, in params order for the first 12 (the seed at 10), uV[12] = the number of courses (up to MAX_COURSES), uV[6] = the fillet (the 7th value, in params order) (m); course c is a block of 28 from 16 + 28 c (see below).
// the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline)
vec2 pathCurve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float u) {
  float t1 = sqrt(max(length(p1 - p0), 1e-3)), t2 = t1 + sqrt(max(length(p2 - p1), 1e-3)), t3 = t2 + sqrt(max(length(p3 - p2), 1e-3));
  float t = mix(t1, t2, u);
  vec2 a1 = mix(p0, p1, (t - 0.0) / t1), a2 = mix(p1, p2, (t - t1) / (t2 - t1)), a3 = mix(p2, p3, (t - t2) / (t3 - t2));
  vec2 b1 = mix(a1, a2, (t - 0.0) / t2), b2 = mix(a2, a3, (t - t1) / (t3 - t1));
  return mix(b1, b2, (t - t1) / (t2 - t1));
}
// ---- courses: uV[12] = how many (up to MAX_COURSES), uV[6] = the fillet (the 7th value, in params order) (m). Course c is a block of 28 from 16 + 28 c: n, radius, scale, amplitude, height, falloff, seed, flare (radians), flareFrom (m), then its points (x, z) from 12.
// Each has its own bank distance e (m, negative inside its bed, 0 at the edge of the bed), and path.glsl's profile, smoothstep(R(1-f), R, dist), is smoothstep(0, fall width, e). A single course is exactly path.glsl.
vec2 coursePoint(int b, int i) { return vec2(uV[b + 12 + 2 * i], uV[b + 13 + 2 * i]); }
float segDist(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)); }
// the distance (m) from (a, y), a metres along the course and y across it, to the edge of a bed `hw` m half wide that flares from `ff` m by `fl` radians (the edge at that angle to the course; 90 degrees: a half plane past ff;
// negative: it narrows, to 0.3 m or its own width if less); negative inside. Exact for a straight course, in arc length for a bent one.
float flareEdge(float a, float y, float hw, float ff, float fl) {
  vec2 cs = vec2(cos(fl), sin(fl));
  float lo = min(hw, 0.3);
  vec2 corner = vec2(ff, hw);
  bool inside;
  float d = 1e9, dm = 1e9;
  for (int m = 0; m < 2; m++) {
    vec2 q = vec2(a, m == 0 ? y : -y);
    float e = segDist(q, vec2(-1e4, hw), corner);
    if (fl >= 0.0) e = min(e, segDist(q, corner, corner + cs * 1e4));
    else {
      float len = hw > lo ? (hw - lo) / -cs.y : 0.0;
      vec2 knee = corner + cs * len;
      e = min(e, min(segDist(q, corner, knee), segDist(q, knee, vec2(1e4, knee.y))));
    }
    if (m == 0) d = e; else dm = e;
  }
  if (a <= ff) inside = y < hw;
  else if (fl >= 0.0) inside = (y - hw) * cs.x < (a - ff) * cs.y;
  else inside = y < max(lo, hw + (a - ff) * cs.y / cs.x);
  return inside ? -min(d, dm) : d;
}
// one course: its bank distance e (m), its bed's half width hw, its fall width and its height
void courseBank(int c, vec2 p, out float e, out float hw, out float fw, out float ht) {
  int b = 16 + 28 * c, n = int(uV[b]);
  float R = uV[b + 1], scale = uV[b + 2], amp = uV[b + 3], f = uV[b + 5], seed = uV[b + 6];
  hw = R * (1.0 - f); fw = R * f; ht = uV[b + 4];
  float best = 1e9, along = 0.0, sBest = 0.0;
  vec2 prev = coursePoint(b, 0);
  for (int i = 0; i < 7; i++) {
    if (i >= n - 1) break;
    vec2 p1 = coursePoint(b, i), p2 = coursePoint(b, i + 1);
    vec2 p0 = i > 0 ? coursePoint(b, i - 1) : 2.0 * p1 - p2, p3 = i + 2 < n ? coursePoint(b, i + 2) : 2.0 * p2 - p1;
    float chord = length(p2 - p1);
    for (int j = 1; j <= PATH_PIECES; j++) {
      float u = float(j) / float(PATH_PIECES);
      vec2 c1 = pathCurve(p0, p1, p2, p3, u), tg = pathCurve(p0, p1, p2, p3, min(u + 0.02, 1.0)) - pathCurve(p0, p1, p2, p3, max(u - 0.02, 0.0));
      vec2 nrm = normalize(vec2(-tg.y, tg.x) + vec2(1e-6, 0.0));
      float w = sin(3.14159265 * u), s = (along + u * chord) / max(scale, 1.0);
      c1 += nrm * amp * w * (2.0 * vnoiseM(vec2(s, seed * 13.0)) - 1.0);
      vec2 d = c1 - prev, q = p - prev;
      float t = clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
      float dist = length(q - d * t);
      if (dist < best) { best = dist; sBest = along + (u - (1.0 - t) / float(PATH_PIECES)) * chord; }
      prev = c1;
    }
    along += chord;
  }
  float fl = uV[b + 7];
  e = fl == 0.0 ? best - hw : flareEdge(sBest, best, hw, uV[b + 8], fl);
}
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  int n = int(uV[0]);
  if (uV[12] > 0.5) {
    float k = uV[6], emin = 1e9, e2 = 1e9, hmax = 0.0;
    float es[MAX_COURSES], hws[MAX_COURSES], fws[MAX_COURSES], hts[MAX_COURSES];
    int nc = int(uV[12]), imin = 0, i2 = 0;
    for (int c = 0; c < MAX_COURSES; c++) {
      if (c >= nc) break;
      courseBank(c, p, es[c], hws[c], fws[c], hts[c]);
      // path.glsl's profile, in metres from the edge of the bed: full height inside, falling to 0 over the fall width
      hmax = max(hmax, (1.0 - smoothstep(0.0, fws[c], es[c])) * hts[c]);
      if (es[c] < emin) { emin = es[c]; imin = c; }
    }
    // the fillet: a polynomial smooth minimum of the two nearest banks (sorted, so order-free); where only one is near, its own bank alone. The same mix factor h
    // blends their bed width, fall width and height, so the profile is applied once. Fillet 0 is the union of the courses: each one's own carve, the highest.
    for (int c = 0; c < MAX_COURSES; c++) {
      if (c >= nc) break;
      if (c != imin && es[c] < e2) { e2 = es[c]; i2 = c; }
    }
    if (k <= 1e-4 || nc < 2) { fragColor = vec4(hmax, 0.0, 0.0, 1.0); return; }
    float h = clamp(0.5 + 0.5 * (e2 - emin) / k, 0.0, 1.0);
    float e = mix(e2, emin, h) - k * h * (1.0 - h);
    float fw = mix(fws[i2], fws[imin], h), ht = mix(hts[i2], hts[imin], h);
    // never less than the union: a course's own carve stays where another's bank is the nearer
    fragColor = vec4(max(hmax, (1.0 - smoothstep(0.0, fw, e)) * ht), 0.0, 0.0, 1.0);
    return;
  }
}
