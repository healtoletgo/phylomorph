// What the water's simulation needs to know of the ground, baked into its window (sim.ts) whenever the window moves or the land changes: for each texel, the depth of the water
// (the sea's level less the land's height: negative where the land stands above it, which the simulation takes for a wall) and the current there (m/s).
// Needs hat.glsl (Hat) and the frame block (uSea) before it.
uniform vec2 uWin; // the world place of the window's corner, metres
uniform float uTexel; // a texel, metres
uniform float uCurrent; // the water's speed along the courses, m/s (0: still)
uniform int uCourseN; // the points of the courses (mesh.ts setCurrent): x, z, and z = 1 where a course begins
uniform vec3 uCourse[100];
out vec4 o;

// The water's velocity at p (m/s): along the nearest course, first point to last, at the scene's current; fading out beyond a couple of hundred metres of any course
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
  return normalize(tg) * uCurrent * (1.0 - smoothstep(120.0, 250.0, best));
}

void main() {
  vec2 xz = uWin + gl_FragCoord.xy * uTexel; // gl_FragCoord is the texel's centre (x + 0.5)
  float depth = uSea - Hat(xz, uTexel);
  vec2 fv = vec2(0.0); // (the direction averaged over 12 m: the nearest course flips at a seam, and a flow that flips in a texel is a shock the water heaps up at)
  if (uCurrent > 0.0) { for (int i = 0; i < 8; i++) { float a = 0.785398 * float(i); fv += flowAt(xz + 6.0 * vec2(cos(a), sin(a))); } fv = fv / 8.0; }
  float prof = 0.15 + 0.85 * (1.0 - pow(1.0 - clamp(depth / 1.5, 0.0, 1.0), 2.0)); // slow where it is shallow (the bank holds the water back), fastest in the deep middle
  o = vec4(depth, fv * prof, 1.0);
}
