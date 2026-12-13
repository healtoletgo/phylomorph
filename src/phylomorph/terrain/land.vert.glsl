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
out float vAcross; // the ribbon: signed distance across the course, m (0 elsewhere)
out float vHalf; // the ribbon: the bed's half width, m
out float vLvl; // the river's surface above the sea here, away from the simulation's window (0: the sea)
#endif
#ifdef WATER
uniform highp sampler2D uSim; // the water simulation's state (sim.ts): the surface's height above the sea, the velocities, the depth
uniform vec4 uSimWin; // its window: the corner x, z, the side (metres) and the texels a side
uniform float uSimOn;
const float SIM_RISE = 1.0; // the simulation's height as the water's surface shows it (metres a metre)
// the simulated surface's height above the sea at xz (bilinear), the water's depth there, and the share of it that shows (0 beyond the window, 1 within): the water is wherever the simulation has depth, above the sea
// too (a flood over the meadow); a texel without water carries the bed's own height
float simRise(vec2 xz, out float share, out float depth) {
  share = 0.0;
  depth = 0.0;
  if (uSimOn < 0.5) return 0.0;
  float side = uSimWin.z, n = uSimWin.w, texel = side / n;
  vec2 q = (xz - uSimWin.xy) / texel - 0.5, f = fract(q);
  ivec2 b = ivec2(floor(q)), hi = ivec2(int(n) - 1);
  float h00 = texelFetch(uSim, clamp(b, ivec2(0), hi), 0).x, h10 = texelFetch(uSim, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).x;
  float h01 = texelFetch(uSim, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).x, h11 = texelFetch(uSim, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).x;
  float d00 = texelFetch(uSim, clamp(b, ivec2(0), hi), 0).w, d10 = texelFetch(uSim, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).w;
  float d01 = texelFetch(uSim, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).w, d11 = texelFetch(uSim, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).w;
  vec2 c = (xz - uSimWin.xy) / side;
  share = smoothstep(0.02, 0.1, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y)));
  depth = mix(mix(d00, d10, f.x), mix(d01, d11, f.x), f.y);
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y) * SIM_RISE;
}
#endif

void main() {
  float r, footprint, edge;
  vec2 rel = place(r, footprint, edge);
  float skirt = edge * (0.012 * r + 1.0); // the first and last row hang below the surface, closing the seam with the next band
  vXZ = uOrg + rel;
  float aHv = aH;
#ifdef WATER
  vLvl = 0.0; vAcross = 0.0; vHalf = 0.0;
  if (uStrip > 0) { // the river's ribbon: two vertices a section (its two banks), at the reach's level; the surface is flat, the banks are the land's
    int si = min(gl_VertexID / 2, uRivN - 1);
    float side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
    vec4 s0 = texelFetch(uRivT, ivec2(si, 0), 0), s1 = texelFetch(uRivT, ivec2(si, 1), 0); // x, z, width, depth; level, radius
    vec2 tang = texelFetch(uRivT, ivec2(min(si + 1, uRivN - 1), 0), 0).xy - texelFetch(uRivT, ivec2(max(si - 1, 0), 0), 0).xy;
    tang = normalize(tang + 1e-6);
    vec2 xz0 = s0.xy + vec2(-tang.y, tang.x) * side * (s0.z + 6.0);
    rel = xz0 - uOrg;
    vXZ = xz0;
    aHv = uSea - max(s0.w, 0.3);
    vLvl = s1.x; vAcross = side * (s0.z + 6.0); vHalf = s0.z;
    skirt = 0.0; // the ribbon is not a band: its vertex ids are not rows, so place()'s edge (and its skirt drop) does not apply
  }
#endif
#ifdef WATER
  // the sea is the same rings at its level, lowered by the same curve and raised by the long waves near the eye (waves.glsl): the water line moves
  float share, wet;
  float rise = simRise(vXZ, share, wet);
  float h = uSea + (uStrip > 0 ? vLvl : mix(waterRise(vXZ, 0.035 * r, uSea - aHv), rise, share));
  // (a dry texel keeps the level its water rests at, so the surface runs on under the bank as one smooth surface; the water's edge is cut per fragment, by the land: water.frag.glsl)
#else
  float h = aH;
#endif
  vA = aHv - uSea;
  vec2 q = rel + (uOrg - uEyeXZ); // metres from the eye, across
  vec3 p = vec3(q.x, h - curve(length(q)) - skirt - uEyeY, q.y);
  vP = p;
  float w = dot(p, uFwd); // distance along the view
  vec2 c = vec2(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y);
  gl_Position = vec4(c, (log2(max(1e-6, 1.0 + w)) * uFc - 1.0) * w, w); // perspective: the divide by w makes far things small
}
#endif
