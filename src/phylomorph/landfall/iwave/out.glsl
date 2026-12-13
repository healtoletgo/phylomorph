// the state the water's surface reads (terrain/sim.ts's four values): the height above the sea, the velocity (none: iWave has no flow), and the water's depth: the depth at rest plus the height
uniform sampler2D uS;
uniform sampler2D uG;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float e = texelFetch(uS, p, 0).r;
  vec4 g = texelFetch(uG, p, 0);
  o = vec4(g.r > 0.0 ? g.g + e : 0.0, 0.0, 0.0, max(g.r + e, 0.0));
}
