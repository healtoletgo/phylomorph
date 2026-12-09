// cone.glsl: our own. A cone of land: height 1 at its centre, falling straight to 0 at `radius`. The centre is `distance` from the middle of the land (0..1, in L, the land's radius) at `angle`
// (degrees, 0 along +x, increasing toward +z); radius is in L. Uniforms uV: distance, angle, radius, height.
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));
  fragColor = vec4(max(1.0 - length(p - c) / uV[2], 0.0) * (uV[3] > 0.0 ? uV[3] : 1.0), 0.0, 0.0, 1.0);
}
