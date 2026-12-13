// The water simulation read in its log-polar grid (landfall/water: 512 columns round the eye, 256 rows out, from uSimPol.z metres to e^uSimPol.w times that), bilinear on the cells: (height above the sea, velocity x, z, depth).
// Read when uSimOn is 2 (the grid; 1 is Terrain's own square window).
uniform highp sampler2D uSim;
uniform vec4 uSimPol; // the grid's centre x, z; its inner radius; ln(outer / inner)
const float SP_TAU = 6.2831853;
// the state at xz; `share` is how much of the grid shows there: 0 within the inner radius, 1 beyond a half again of it
vec4 simPolar(vec2 xz, out float share) {
  vec2 rel = xz - uSimPol.xy;
  float r = length(rel);
  share = smoothstep(uSimPol.z, 1.6 * uSimPol.z, r);
  float fi = atan(rel.y, rel.x) / SP_TAU * 512.0 - 0.5;
  float fj = clamp(log(max(r, 1e-3) / uSimPol.z) / uSimPol.w * 256.0 - 0.5, 0.0, 255.0);
  float i0 = floor(fi), j0 = floor(fj);
  vec2 f = vec2(fi - i0, fj - j0);
  int a = int(i0), b = a + 1, j = int(j0), k = min(j + 1, 255);
  a = a - 512 * int(floor(float(a) / 512.0));
  b = b - 512 * int(floor(float(b) / 512.0));
  vec4 s00 = texelFetch(uSim, ivec2(a, j), 0), s10 = texelFetch(uSim, ivec2(b, j), 0);
  vec4 s01 = texelFetch(uSim, ivec2(a, k), 0), s11 = texelFetch(uSim, ivec2(b, k), 0);
  return mix(mix(s00, s10, f.x), mix(s01, s11, f.x), f.y);
}
// a cell's size at xz, metres (the geometric mean of its two sides)
float simCell(vec2 xz) {
  float r = max(length(xz - uSimPol.xy), uSimPol.z);
  return r * sqrt(SP_TAU / 512.0 * uSimPol.w / 256.0);
}
// the surface's slope at xz: central differences of the height over a cell
vec2 simSlopePolar(vec2 xz) {
  float h = simCell(xz), s;
  return vec2(simPolar(xz + vec2(h, 0.0), s).x - simPolar(xz - vec2(h, 0.0), s).x, simPolar(xz + vec2(0.0, h), s).x - simPolar(xz - vec2(0.0, h), s).x) / (2.0 * h);
}
