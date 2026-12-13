// the state the water's surface reads (terrain/sim.ts's four values): the height above the sea, the velocity (none: iWave has no flow), and the water's depth: the depth at rest plus the height
uniform sampler2D uS;
uniform sampler2D uG;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float e = texelFetch(uS, p, 0).r;
  vec4 g = texelFetch(uG, p, 0);
  o = vec4(g.g + (g.r > 0.0 ? e : 0.0), 0.0, 0.0, max(g.r + e, 0.0)); // a dry texel keeps the level its water rests at (the surface runs on under the bank: the shore is cut per fragment, by the land)
}
