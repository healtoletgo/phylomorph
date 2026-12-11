// The land's vertices, placed from gl_VertexID (log-polar rings round the eye; the levels are centred on the eye too).
// BAKE (once per world, into a transform feedback buffer): each vertex's height, read from the level stack by Hat. DRAW (each frame): only places and projects them.
uniform int uN, uNb; // this band: segments round, rings
uniform vec2 uOrg; // the levels' centre: the eye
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

float tap(int k, vec2 xz) { // bilinear on texel centres
  float r = RES[k];
  vec2 t = (xz - uOrg) / EXT[k] * r + 0.5 * r - 0.5;
  vec2 b = floor(t), f = t - b;
  ivec2 i = ivec2(b);
  int m = int(r) - 1;
  float a = texel(k, clamp(i, 0, m)), c = texel(k, clamp(i + ivec2(1, 0), 0, m));
  float d = texel(k, clamp(i + ivec2(0, 1), 0, m)), e = texel(k, clamp(i + ivec2(1, 1), 0, m));
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
// the height at a world position: the finest level that covers it and is no finer than the footprint, blended into the next near its edge
float Hat(vec2 xz, float footprint) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * footprint) k = i;
  float h = tap(k, xz);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) h = mix(h, tap(k + 1, xz), w);
  }
  return h;
}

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

void main() {
  float r, footprint, edge;
  vec2 rel = place(r, footprint, edge);
  float skirt = edge * (0.012 * r + 1.0); // the first and last row hang below the surface, closing the seam with the next band
  vXZ = uOrg + rel;
#ifdef WATER
  // the sea is the same rings at its level, lowered by the same curve and raised by the long waves near the eye (waves.glsl): the water line moves
  float h = uSea + waterRise(vXZ, 0.035 * r, uSea - aH);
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
