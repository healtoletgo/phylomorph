// A river's course as the water reads it away from the simulation's window (Landfall): its sections' places (x, z, the level its surface stands at above the sea, half its width) and depth,
// joined by straight reaches. riverAt gives, for a place: the surface's level there (from the nearest reach), the distance to the course, the half width and the depth.
uniform vec4 uRiv[24];
uniform float uRivD[24];
uniform int uRivN;
vec4 riverAt(vec2 p) {
  vec4 best = vec4(0.0, 1e9, 0.0, 0.0);
  for (int i = 0; i < 23; i++) {
    if (i + 1 >= uRivN) break;
    vec4 a = uRiv[i], b = uRiv[i + 1];
    vec2 ab = b.xy - a.xy;
    float t = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float d = length(p - a.xy - ab * t);
    if (d < best.y) best = vec4(mix(a.z, b.z, t), d, mix(a.w, b.w, t), mix(uRivD[i], uRivD[i + 1], t));
  }
  return best;
}
