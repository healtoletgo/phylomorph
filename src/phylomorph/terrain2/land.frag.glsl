// The land's colour: terrain/'s TERRAIN_FS formulas (albedo, sun, cast shadow, cavity, sky/ground/horizon light, fill), reading the baked
// shade (normal x, z, shadow, cavity) of the finest level that covers the pixel, blended into the next near its edge. The ambient light is the sky's own (its cube's mips). No haze or weather yet.
in vec2 vXZ;
in float vA;
in vec3 vP;
uniform vec2 uOrg;
uniform vec3 uSun, uSunCol;
uniform sampler2D uAmb; // the sky's light, 3x1 linear: sky, ground, horizon (from the sky cube's coarse mips)
uniform samplerCube uCube; // the sky by bearing, display-encoded; mip 4 is the haze's colour
vec3 hazeAt(vec3 d) { return pow(textureLod(uCube, vec3(d.x, max(d.y, 0.0), -d.z), 4.0).rgb, vec3(2.2)); } // the land's -Z is the library's +Z (stage 9)
out vec4 o;

vec4 grab(int k, vec2 xz, float fw) {
  return lv(k, (xz - uOrg) / EXT[k] + 0.5, max(0.0, log2(fw * RES[k] / EXT[k])));
}
void main() {
  if (vA < 0.0) discard; // under the water's surface (lowered by the same curve): the water covers it
  float fw = length(fwidth(vXZ));
  vec2 d = abs(vXZ - uOrg);
  float m = max(d.x, d.y);
  int k = 9;
  for (int i = 8; i >= 0; i--) if (m <= 0.45 * EXT[i]) k = i;
  vec4 s = grab(k, vXZ, fw);
  if (k < 9) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) s = mix(s, grab(k + 1, vXZ, fw), w);
  }
  vec3 n = vec3(s.x, sqrt(max(0.0, 1.0 - s.x * s.x - s.y * s.y)), s.y);
  n = normalize(n);
  vec3 alb = vec3(0.14);
  float sun = max(dot(n, uSun), 0.0) * s.z, cav = s.w;
  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav;
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
