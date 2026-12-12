// flat.glsl: our own. A plain level land, tilted by `slope` (degrees) to rise toward `angle` (degrees, 0 along +x, increasing toward +z) from the middle. Uniforms uV: level, slope, angle.
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  fragColor = vec4(uV[0] + tan(radians(uV[1])) * dot(p, vec2(cos(radians(uV[2])), sin(radians(uV[2])))), 0.0, 0.0, 1.0);
}
