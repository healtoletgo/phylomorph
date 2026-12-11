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
