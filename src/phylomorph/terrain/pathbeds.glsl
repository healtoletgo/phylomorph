// pathbeds.glsl: our own. A path whose courses carry a width and a depth at each end (course.ts samples each course's curve once into a polyline: BEDS, a texture, one row a course, one texel a vertex: x, z, width, depth).
// This shader measures the distance to each polyline and applies the profile: inside the bed (negative e) the cut is the depth there, falling to 0 over the bank's fall width. Between JOINED courses only (an end of one at a place of
// the other), the banks meet in a polynomial smooth minimum whose radius is the narrower of the two half widths there, and their depths and falls blend by the same weight: the rounding comes from the widths.
// Uniforms uV: the seed at 10, uV[12] = how many courses; course c is a block of 8 from 16 + 8 c: vertices, fall (in depths), joined (a bit mask), flow (m3/s, not read here).
void bedBank(int c, vec2 p, out float e, out float hw, out float dp) {
  int n = int(uV[16 + 8 * c]);
  vec4 a = texelFetch(BEDS, ivec2(0, c), 0);
  e = 1e9; hw = 0.0; dp = 0.0;
  for (int i = 1; i < BED_VERTS; i++) {
    if (i >= n) break;
    vec4 q = texelFetch(BEDS, ivec2(i, c), 0);
    vec2 d = q.xy - a.xy, r = p - a.xy;
    float t = clamp(dot(r, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
    float h = 0.5 * mix(a.z, q.z, t), ed = length(r - d * t) - h;
    if (ed < e) { e = ed; hw = h; dp = mix(a.w, q.w, t); }
    a = q;
  }
}
float bedCut(float e, float depth, float fall) { return depth * (1.0 - smoothstep(0.0, max(abs(depth) * fall, 1e-3), e)); } // a negative depth is a raised bank (a breakwater)
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  int nc = int(uV[12]);
  float es[MAX_BEDS], hws[MAX_BEDS], dps[MAX_BEDS], hmax = 0.0, hmin = 0.0;
  for (int c = 0; c < MAX_BEDS; c++) {
    if (c >= nc) break;
    bedBank(c, p, es[c], hws[c], dps[c]);
    float cc = bedCut(es[c], dps[c], uV[17 + 8 * c]);
    hmax = max(hmax, cc); hmin = min(hmin, cc);
  }
  for (int c = 0; c < MAX_BEDS; c++) {
    if (c >= nc) break;
    int mask = int(uV[18 + 8 * c]);
    for (int j = c + 1; j < MAX_BEDS; j++) {
      if (j >= nc) break;
      if (((mask >> j) & 1) == 0) continue;
      float k = max(min(hws[c], hws[j]), 1e-4);
      float w = clamp(0.5 + 0.5 * (es[j] - es[c]) / k, 0.0, 1.0);
      float e = mix(es[j], es[c], w) - k * w * (1.0 - w);
      float cj = bedCut(e, mix(dps[j], dps[c], w), mix(uV[17 + 8 * j], uV[17 + 8 * c], w));
      hmax = max(hmax, cj); hmin = min(hmin, cj);
    }
  }
  fragColor = vec4(-(hmax + hmin), 0.0, 0.0, 1.0);
}
