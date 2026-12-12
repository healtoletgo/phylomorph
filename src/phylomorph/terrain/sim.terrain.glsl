// What the water's simulation needs to know of the ground, baked into its window (sim.ts) whenever the window moves or the land changes: for each texel, the depth of the water at the sea's level
// (the sea's level less the land's height: negative where the land stands above it, which the water floods only when it rises) and the direction of the river's course there (unit length along the course,
// fading out beyond a couple of hundred metres of it): where the water enters the window, and the way it nominally runs.
// Needs hat.glsl (Hat) and the frame block (uSea) before it.
uniform vec2 uWin; // the world place of the window's corner, metres
uniform float uTexel; // a texel, metres
uniform int uCourseN; // the points of the courses (mesh.ts setFlow): x, z, and z = 1 where a course begins
uniform vec3 uCourse[100];
out vec4 o;

// The course's direction at p: along the nearest course, first point to last; fading out beyond a couple of hundred metres of any course
vec2 flowAt(vec2 p) {
  float best = 1e9;
  vec2 tg = vec2(1.0, 0.0);
  for (int i = 1; i < 100; i++) {
    if (i >= uCourseN) break;
    if (uCourse[i].z > 0.5) continue;
    vec2 a = uCourse[i - 1].xy, d = uCourse[i].xy - a, q = p - a;
    float l = length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0));
    if (l < best) { best = l; tg = d; }
  }
  return normalize(tg) * (1.0 - smoothstep(120.0, 250.0, best));
}

void main() {
  vec2 xz = uWin + gl_FragCoord.xy * uTexel; // gl_FragCoord is the texel's centre (x + 0.5)
  float depth = uSea - Hat(xz, uTexel);
  vec2 fv = vec2(0.0); // (the direction averaged over 12 m: the nearest course flips at a seam, and a flow that flips in a texel is a shock the water heaps up at)
  if (uCourseN > 0) { for (int i = 0; i < 8; i++) { float a = 0.785398 * float(i); fv += flowAt(xz + 6.0 * vec2(cos(a), sin(a))); } fv = fv / 8.0; }
  o = vec4(depth, fv, 1.0);
}
