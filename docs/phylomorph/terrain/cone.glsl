// cone.glsl: our own. A cone of land: height 1 at (x, z), falling straight to 0 at `radius`. x, z and radius are fractions of the land's width. Uniforms uV: radius, x, z, height.
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 t = fragCoord / iResolution.xy / uSize - 0.5;
  fragColor = vec4(max(1.0 - length(t - vec2(uV[1], uV[2])) / uV[0], 0.0) * (uV[3] > 0.0 ? uV[3] : 1.0), 0.0, 0.0, 1.0);
}
