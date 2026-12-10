// The land's vertices, placed from gl_VertexID (log-polar rings round the eye; the levels are centred on the eye too).
// BAKE (once per world, into a transform feedback buffer): each vertex's height and normal, read from the level stack by Hat. DRAW (each frame): only places and projects them.
uniform int uN, uNb; // this band: segments round, rings
uniform float uIL, uRs, uQ, uRmax, uFpk; // ring radius: i below uIL, else uRs * uQ^(i-uIL); uFpk: footprint per metre of distance

const float R_EARTH = 6371000.0;
float curve(float d) { return d * d / (2.0 * R_EARTH); } // how far the ground has fallen away at distance d

// the vertex's ring and place: rel is metres from the eye, fp the footprint there, edge 1 on the first and last row
vec2 place(out float r, out float fp, out float edge) {
  int ri = gl_VertexID / uN;
  int j = gl_VertexID - ri * uN;
  float fi = float(clamp(ri - 1, 0, uNb));
  r = min(fi < uIL ? fi : uRs * pow(uQ, fi - uIL), uRmax);
  float a = 6.2831853 * float(j) / float(uN);
  fp = max(1.0, uFpk * r);
  edge = (ri == 0 || ri == uNb + 2) ? 1.0 : 0.0;
  return r * vec2(cos(a), sin(a));
}

#ifdef BAKE
uniform vec2 uOrg; // the levels' centre: the eye
out vec4 bHN; // the normal and the height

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
float Hat(vec2 xz, float fp) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = 9;
  for (int i = 8; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * fp) k = i;
  float h = tap(k, xz);
  if (k < 9) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) h = mix(h, tap(k + 1, xz), w);
  }
  return h;
}

void main() {
  float r, fp, edge;
  vec2 rel = place(r, fp, edge);
  vec2 xz = uOrg + rel;
  float h = Hat(xz, fp);
  float hx = (Hat(xz + vec2(fp, 0.0), fp) - Hat(xz - vec2(fp, 0.0), fp)) / (2.0 * fp) - rel.x / R_EARTH; // the surface as drawn: the curve tilts it away from the eye
  float hz = (Hat(xz + vec2(0.0, fp), fp) - Hat(xz - vec2(0.0, fp), fp)) / (2.0 * fp) - rel.y / R_EARTH;
  bHN = vec4(normalize(vec3(-hx, 1.0, -hz)), h);
  gl_Position = vec4(0.0);
}
#else
uniform float uEyeY; // the eye's height
uniform vec3 uRight, uUp, uFwd; // the view: the camera's axes
uniform vec2 uScale; // 1 / (aspect tan(fov/2)), 1 / tan(fov/2)
uniform float uFc; // log depth: 2 / log2(far + 1)
layout(location = 0) in vec4 aHN; // baked: the normal and the height
out vec3 vN;
out float vH;

void main() {
  float r, fp, edge;
  vec2 rel = place(r, fp, edge);
  float skirt = edge * (0.012 * r + 1.0); // the first and last row hang below the surface, closing the seam with the next band
  vN = aHN.xyz;
  vH = aHN.w;
  vec3 p = vec3(rel.x, aHN.w - curve(r) - skirt - uEyeY, rel.y);
  float w = dot(p, uFwd); // distance along the view
  vec2 c = vec2(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y);
  gl_Position = vec4(c, (log2(max(1e-6, 1.0 + w)) * uFc - 1.0) * w, w); // perspective: the divide by w makes far things small
}
#endif
