// the state the water's surface reads (terrain/sim.ts's four values): the height above the sea, the velocity (none: iWave has no flow), and the water's depth: the depth at rest plus the height
uniform sampler2D uS;
uniform sampler2D uG;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float e = texelFetch(uS, p, 0).r;
  vec4 g = texelFetch(uG, p, 0);
  // the wave's height shown is bounded by the water's depth and dies to nothing at the bank (the bank's reflections, a metre high, were the shards along every shore): the surface stays a smooth surface at its level, and the land cuts its edge per fragment
  float d = max(g.r, 0.0), shown = clamp(e, -0.5 * d, 0.5 * d) * smoothstep(0.0, 0.5, d);
  o = vec4(g.g + shown, 0.0, 0.0, max(g.r + e, 0.0));
}
