// flat.glsl: our own. A plain level land. Uniforms uV: level.
void mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(uV[0], 0.0, 0.0, 1.0); }
