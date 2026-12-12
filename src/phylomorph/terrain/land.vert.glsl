// The land's vertices, placed from gl_VertexID (log-polar rings round the eye; the levels are centred on the eye too).
// BAKE (once per world, into a transform feedback buffer): each vertex's height, read from the level stack by Hat. DRAW (each frame): only places and projects them.
uniform int uN, uNb; // this band: segments round, rings
uniform float uIL, uRs, uQ, uRmax, uFpk; // ring radius: i below uIL, else uRs * uQ^(i-uIL); uFpk: footprint per metre of distance

const float R_EARTH = 6371000.0;
float curve(float d) { return d * d / (2.0 * R_EARTH); } // how far the ground has fallen away at distance d

// the vertex's ring and place: rel is metres from the eye, footprint the footprint there, edge 1 on the first and last row
vec2 place(out float r, out float footprint, out float edge) {
  int ri = gl_VertexID / uN;
  int j = gl_VertexID - ri * uN;
  float fi = float(clamp(ri - 1, 0, uNb));
  r = min(fi < uIL ? fi : uRs * pow(uQ, fi - uIL), uRmax);
  float a = 6.2831853 * float(j) / float(uN);
  footprint = uFpk * r;
  edge = (ri == 0 || ri == uNb + 2) ? 1.0 : 0.0;
  return r * vec2(cos(a), sin(a));
}

#ifdef BAKE
out float bH; // the height

#ifndef NOMAIN
void main() {
  float r, footprint, edge;
  vec2 rel = place(r, footprint, edge);
  vec2 xz = uOrg + rel;
  float h = Hat(xz, footprint);
  bH = h;
  gl_Position = vec4(0.0);
}
#endif
#else
// the view (uRight, uUp, uFwd, uScale, uFc, uEyeY, uSea, uEyeXZ) is the frame block; the rings and levels are centred on uOrg, which is under the eye but from Above
layout(location = 0) in float aH; // baked: the height
out vec2 vXZ;
out float vA; // the height above the sea: the land is not drawn where it is negative (the water covers it)
out vec3 vP; // metres from the eye
#ifdef WATER
uniform highp sampler2D uSim; // the water simulation's state (sim.ts): h, v, slope x, z
uniform vec4 uSimWin; // its window: the corner x, z, the side (metres) and the texels a side
uniform float uSimOn;
const float SIM_RISE = 1.0; // the simulation's height as the water's surface shows it (metres a metre)
// the simulated surface's height at xz (bilinear), and its share that shows: the shore texels carry the water's height too, so the water line rises and falls on a bank
float simRise(vec2 xz, out float share) {
  share = 0.0;
  if (uSimOn < 0.5) return 0.0;
  float side = uSimWin.z, n = uSimWin.w, texel = side / n;
  vec2 q = (xz - uSimWin.xy) / texel - 0.5, f = fract(q);
  ivec2 b = ivec2(floor(q)), hi = ivec2(int(n) - 1);
  float h00 = texelFetch(uSim, clamp(b, ivec2(0), hi), 0).x, h10 = texelFetch(uSim, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).x;
  float h01 = texelFetch(uSim, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).x, h11 = texelFetch(uSim, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).x;
  vec2 c = (xz - uSimWin.xy) / side;
  share = smoothstep(0.02, 0.1, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y)));
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y) * SIM_RISE;
}
#endif

void main() {
  float r, footprint, edge;
  vec2 rel = place(r, footprint, edge);
  float skirt = edge * (0.012 * r + 1.0); // the first and last row hang below the surface, closing the seam with the next band
  vXZ = uOrg + rel;
#ifdef WATER
  // the sea is the same rings at its level, lowered by the same curve and raised by the long waves near the eye (waves.glsl): the water line moves
  float share;
  float rise = simRise(vXZ, share);
  rise *= 1.0 + 3.0 * (1.0 - smoothstep(0.05, 0.6, abs(aH - uSea))); // at a bank the water line runs up and drains back, several times the wave's height
  float h = uSea + mix(waterRise(vXZ, 0.035 * r, uSea - aH), rise, share);
#else
  float h = aH;
#endif
  vA = aH - uSea;
  vec2 q = rel + (uOrg - uEyeXZ); // metres from the eye, across
  vec3 p = vec3(q.x, h - curve(length(q)) - skirt - uEyeY, q.y);
  vP = p;
  float w = dot(p, uFwd); // distance along the view
  vec2 c = vec2(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y);
  gl_Position = vec4(c, (log2(max(1e-6, 1.0 + w)) * uFc - 1.0) * w, w); // perspective: the divide by w makes far things small
}
#endif
