// The near water's ground, baked into its window when the land changes: for each texel, the depth of the water at rest there (negative: land above it), the level its surface rests at above the sea, and the course's direction.
// The sea rests at the sea's level; the river rests at the level of its sections (interpolated along the nearest span), within a bank's reach of the course: the trench the land cuts to that level is full to it.
// Needs hat.glsl (Hat) and the frame block (uSea) before it.
uniform vec2 uWin;
uniform float uTexel;
uniform int uN; // the sections
uniform vec4 uRiver[24]; // x, z, level, half width
out vec4 o;
void main() {
  vec2 xz = uWin + gl_FragCoord.xy * uTexel;
  float bed = Hat(xz, uTexel);
  float level = uSea, best = 1e9;
  for (int i = 1; i < 24; i++) {
    if (i >= uN) break;
    vec2 a = uRiver[i - 1].xy, d = uRiver[i].xy - a, q = xz - a;
    float t = clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
    float l = length(q - d * t);
    float reach = mix(uRiver[i - 1].w, uRiver[i].w, t);
    if (l < reach && l < best) { best = l; level = max(uSea, mix(uRiver[i - 1].z, uRiver[i].z, t)); }
  }
  o = vec4(level - bed, level - uSea, 0.0, 1.0);
}
