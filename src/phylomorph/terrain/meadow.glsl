// The meadow's patches, one field for the blades (grass.vert.glsl) and the land's material (land.frag.glsl), so both agree where it is lush, dry and tall.
// x: lush (0 to 1, tens of metres), y: dry (0 to 1, the straw patches), z: tall (a height multiplier, 0.6 to 1.4).
float mdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mdN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mdH(i), mdH(i + vec2(1, 0)), f.x), mix(mdH(i + vec2(0, 1)), mdH(i + vec2(1)), f.x), f.y); }
vec3 meadowPatch(vec2 xz) {
  return vec3(smoothstep(0.3, 0.7, mdN(xz * 0.031)), smoothstep(0.62, 0.85, mdN(xz * 0.0113 + 7.3)), 0.6 + 0.8 * mdN(xz * 0.07));
}
// the colour of the grass ground for the patches `p` and the scene's grass albedo: two greens and a straw tint
vec3 meadowTone(vec3 p, vec3 grass) {
  vec3 gGreen = mix(grass * vec3(1.0, 1.05, 0.85), grass * vec3(0.8, 1.25, 0.75), p.x);
  return mix(gGreen, grass * vec3(2.0, 1.15, 1.7), 0.4 * p.y);
}
// The blades' two colours (grass.vert.glsl draws them; the land's material is their average, so it takes them from here).
// lightened toward the reference photo (Shawn, 2026-12-11): by its mid-meadow mean over ours, about (2.2, 1.75, 1.4)
const vec3 MD_BASE = vec3(0.154, 0.2, 0.028), MD_TIP = vec3(0.66, 0.665, 0.098);
// how much lighter the tips are than the blades' average colour: what a grazing view sees
const vec3 MD_TIP_LIFT = MD_TIP / mix(MD_BASE, MD_TIP, 0.33);
// The blades' light averaged over their azimuths (grass.vert.glsl: vN = normalize(mix(up, bladeNormal, 0.4)), the blade normal leaning 0.3 up and two-sided, the face turned to the eye), for ground normal `up`, sun `sun`, direction to the eye `v`.
float meadowSun(vec3 up, vec3 sun, vec3 v) {
  vec3 t1 = normalize(cross(up, abs(up.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0))), t2 = cross(up, t1);
  float acc = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = 1.0471976 * float(i);
    vec3 bn = normalize(cos(a) * t1 + sin(a) * t2 + 0.3 * up);
    if (dot(bn, v) < 0.0) bn = -bn;
    acc += max(dot(normalize(mix(up, bn, 0.4)), sun), 0.0);
  }
  return acc / 6.0;
}
// How much of the meadow's blades are drawn as geometry at distance `d` (0 to 1): the share of blades kept (all of them out to 6 m, then it falls as 1 / (1 + (d - 6 m) / 5 m), times the grass knob), run down to nothing at the reach.
// One function for the blades (grass.vert.glsl keeps a blade whose random rank is under it) and the land (land.frag.glsl lets its material be what the blades not drawn would have been).
uniform float uGrassS; // the grass knob as drawn, 0 (none) to 1
float meadowReach() { return 64.0 * (0.5 + 0.5 * uGrassS); }
float meadowShare(float d) { return uGrassS / (1.0 + max(0.0, d - 6.0) / 5.0) * (1.0 - smoothstep(0.5 * meadowReach(), meadowReach(), d)); }
