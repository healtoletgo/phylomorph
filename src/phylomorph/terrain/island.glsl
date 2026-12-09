// island.glsl: our own. A round plateau in the middle of the land that falls smoothly to 0 toward its edge. Uniforms uV: radius (fraction of the disc where it reaches 0), falloff (how much of that radius the fall takes).
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float d = length(fragCoord / iResolution.xy / uSize - 0.5) * 2.0;
  fragColor = vec4(1.0 - smoothstep(uV[0] * (1.0 - uV[1]), uV[0], d), 0.0, 0.0, 1.0);
}
