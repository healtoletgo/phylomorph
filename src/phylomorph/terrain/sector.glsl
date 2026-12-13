// sector.glsl: our own. A plain factor in a compass sector and a radial band (shapes.ts's `sectorFactor`, in GLSL): `height` (1: a mask) inside the sector from `from` to `to` degrees counter-clockwise (0 along +x, toward +z), between `near` and `far` metres from the origin,
// rising from 0 at its edge over `softness` metres. Uniforms uV, in params order: from, to, near, far, softness, height.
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
