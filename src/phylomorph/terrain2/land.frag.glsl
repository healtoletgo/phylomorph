// Plain lit land: one fixed sun, Lambert, a grey-brown ground; black sky (no colour of its own until the sky stage).
in vec3 vN;
in float vH;
out vec4 o;
void main() {
  vec3 sun = normalize(vec3(0.5, 0.6, -0.45));
  float l = max(dot(normalize(vN), sun), 0.0);
  vec3 ground = vec3(0.40, 0.35, 0.30);
  o = vec4(pow(ground * (0.08 + 0.95 * l), vec3(1.0 / 2.2)), 1.0);
}
