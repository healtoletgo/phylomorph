// The weather on a surface, one function for land and water: the first terrain page's visibility law (HAZE_GLSL hazeAmt), the haze colour from the sky cube's
// coarse mip in the view direction (so far land is the sky and leaves no band at the horizon), the weather's fog (fogK), and the lightning on the library's clock and hash.
uniform float uVis, uFogK, uT, uThunder, uSeedL; // uSeedL: the seed's lightning stream, as the sky's
uniform float uEyeY; // the eye's height, metres
// the haze lives low: even up to HAZE_TOP metres, thinning above it with a scale height of HAZE_SCALE. A path wholly below HAZE_TOP (every walking
// view) is hazed by its length, as before; a path down from high above (Above) only by the air it crosses.
const float HAZE_TOP = 3000.0, HAZE_SCALE = 1500.0;
float airBelow(float h) { return h < HAZE_TOP ? h : HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)); }
float hazeLength(vec3 vP) {
  float d = length(vP), a = uEyeY, b = uEyeY + vP.y;
  if (abs(a - b) < 1.0) return d * (a < HAZE_TOP ? 1.0 : exp(-(a - HAZE_TOP) / HAZE_SCALE));
  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);
}
uniform samplerCube uCube; // the sky by bearing, display-encoded; mip 4 is the haze's colour
float hazeAmt(float d) { return 1.0 - exp(-3.912 * d / uVis); } // the standard visibility law: 98% of the contrast gone at the visibility
vec3 hazeAt(vec3 d) { d.y = max(d.y, 0.014); d = normalize(d); return pow(textureLod(uCube, vec3(d.x, d.y, -d.z), 4.0).rgb, vec3(2.2)); } // the land's -Z is the library's +Z; just above the horizon: the library's dark ground is not the sky
float hash11w(float n) { return fract(sin(n) * 43758.5453123); }
float flashOf() { float c = floor(uT * 0.55) + uSeedL, ph = fract(uT * 0.55), p1 = hash11w(c); return p1 > mix(1.05, 0.55, uThunder) ? exp(-ph * 9.0) * (0.65 + 0.35 * sin(ph * 70.0 + p1 * 30.0)) : 0.0; }
const vec3 FLASH = vec3(0.85, 0.9, 1.1);
// col: the lit surface; vP: metres from the eye; flashAdd: what a flash adds to this surface (the caller's: it lights land and water differently)
vec3 weathered(vec3 col, vec3 vP, vec3 flashAdd) {
  float d = length(vP);
  vec3 hor = hazeAt(vP);
  col = mix(col, hor, hazeAmt(hazeLength(vP)));
  col += flashAdd;
  return mix(col, hor + FLASH * flashOf() * 0.35, 1.0 - exp(-uFogK * d));
}
