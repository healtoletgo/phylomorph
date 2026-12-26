// sector.glsl: our own. A plain factor in a compass sector and a radial band (shapes.ts's `sectorFactor`, in GLSL): `height` (1: a mask) inside the angle range counter-clockwise (0 along +x, toward +z), within the distance range from the origin,
// rising from 0 at its edge over `edge` metres. Uniforms uV: angle low, angle high, distance low, distance high, edge, height (land.ts writes them from the two ranges).
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;
  float r = length(p), a = mod(degrees(atan(p.y, p.x)) + 360.0, 360.0);
  float span = mod(uV[1] - uV[0] + 360.0, 360.0);
  if (span == 0.0) span = 360.0;
  float da = mod(a - uV[0] + 360.0, 360.0);
  float within = da <= span ? min(da, span - da) : -min(da - span, 360.0 - da);
  float edge = span >= 360.0 ? 1e9 : radians(within) * r;
  float d = min(edge, min(r - uV[2], uV[3] - r));
  fragColor = vec4(smoothstep(0.0, max(uV[4], 1e-3), d) * uV[5], 0.0, 0.0, 1.0);
}
