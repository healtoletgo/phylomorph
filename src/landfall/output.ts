// The output transform: the one function every final shader ends with (ground, blades, rocks, sky).
// Exposure (the eye's adaptation, from the frame block's sun.w), a soft shoulder above a knee (noon snow keeps
// its form, nothing clips), true sRGB, and a dither of one 8-bit step (no bands). Targets stay 8-bit, no extra pass.
export const GLOW_SEEN = /* glsl */ `
// the night's glow as the sky itself shows it, behind its stars: what the land's haze and the water's mirror see too
vec3 glowSeen(vec3 glow) { return 0.014 * glow; }
`;
/** a fragment stage's alone: its dither reads the pixel */
export const OUTPUT = /* glsl */ `${GLOW_SEEN}vec3 output_(vec3 c, float exposure) {
  c = max(c * exposure, 0.0);
  const float K = 0.6;
  vec3 x = max(c - K, 0.0);
  c = min(c, vec3(K)) + (1.0 - K) * x / (x + (1.0 - K));
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return c + (n - 0.5) / 255.0;
}
`;
