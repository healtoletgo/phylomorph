// island.glsl: our own. A round plateau that falls smoothly to 0 toward its edge. Put like a cone: `distance` (in L) from the middle at `angle` (degrees); radius is where it reaches 0
// (in L); falloff is how much of that radius the fall takes. Uniforms uV: distance, angle, radius, falloff, height (m).
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));
  fragColor = vec4(1.0 - smoothstep(uV[2] * (1.0 - uV[3]), uV[2], length(p - c)) * uV[4], 0.0, 0.0, 1.0);
}
